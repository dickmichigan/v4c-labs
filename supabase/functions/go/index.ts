/*
 * Gives long raw videos in roitest2 and v4c a stand-in link that stops working 6 hours after the
 * video starts playing, or after 24 hours if it never plays.
 * It runs as a Supabase Edge Function. test/expire.js is the part that runs in the room.
 *
 *   POST /go               { "type": "fi" or "cm", "url": the real link } saves the link and
 *                          returns the stand-in, or a reason to use the real link as it is.
 *   GET  /go/ID.mp4        Sends the browser, or CyTube's server, on to the real video.
 *   GET  /go/ID.json       A copy of a custom video's info file, with stand-ins for its links.
 *   GET  /go/ID/2.vtt      One of the links from that info file.
 *
 * The 6 hours start when a browser first loads the link into a video player, which CyTube does
 * when the video's turn comes. The browser itself says what a request is for, so this works for
 * viewers without the room's script too. CyTube's own check when a video is added doesn't count,
 * and neither does opening the link in a tab.
 *
 * This slows down copying and doesn't prevent it. Anything that opens a stand-in in time learns
 * the real link, which never expires. The Origin check stops other websites from making
 * stand-ins, but not a program that pretends to be the room.
 *
 * The real links are in the temp_links table (table.sql), which only this function can read.
 * Expired ones are deleted the next time someone adds a video.
 */

const ROOM_ORIGIN = "https://cytu.be";
const LIFETIME = 6 * 60 * 60; // seconds from when it starts playing
const WAIT = 24 * 60 * 60; // seconds that an unplayed link lasts
const LONG = 60 * 60; // seconds, the same limit as in expire.js
const MAX_LINKS = 1000; // working links at one time, in case someone floods it
const MAX_INFO = 100 * 1024; // bytes, CyTube's own limit for an info file
const MAX_URL = 2000;

type Row = {
  id: string;
  links: string[];
  info: unknown;
  started_at: string | null; // when it first played
  expires_at: string;
};

class Refusal extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/* --- The table --- */

async function table(method: string, query: string, body?: unknown): Promise<Response> {
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const response = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/temp_links${query}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Prefer: method === "GET" ? "count=exact" : "return=minimal",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`table ${method}: ${response.status} ${await response.text()}`);
  return response;
}

async function save(id: string, links: string[], info: unknown): Promise<void> {
  const now = new Date().toISOString();
  await (await table("DELETE", `?expires_at=lt.${now}`)).body?.cancel();
  const live = await table("GET", "?select=id&limit=1");
  await live.body?.cancel();
  if (Number(live.headers.get("content-range")?.split("/")[1]) >= MAX_LINKS) {
    throw new Refusal(503, "Too many temporary links are in use. Try again later.");
  }
  const expires_at = new Date(Date.now() + WAIT * 1000).toISOString();
  await (await table("POST", "", { id, links, info, expires_at })).body?.cancel();
}

async function find(id: string): Promise<Row> {
  const now = new Date().toISOString();
  const rows: Row[] = await (await table("GET", `?id=eq.${id}&expires_at=gt.${now}`)).json();
  if (!rows.length) throw new Refusal(410, "This link has expired");
  return rows[0];
}

// Only the first player starts the clock, even if several open the link at once
async function start(id: string): Promise<void> {
  const now = Date.now();
  await (await table("PATCH", `?id=eq.${id}&started_at=is.null`, {
    started_at: new Date(now).toISOString(),
    expires_at: new Date(now + LIFETIME * 1000).toISOString(),
  })).body?.cancel();
}

/* --- Making a stand-in --- */

function realLink(value: unknown): URL {
  const text = typeof value === "string" ? value.trim() : "";
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new Refusal(400, "That is not a link");
  }
  if (url.protocol !== "https:" || text.length > MAX_URL) {
    throw new Refusal(400, "The link must start with https:// and be under 2000 letters");
  }
  return url;
}

// Info files are read from here, so only from named public sites
function isPublicSite(url: URL): boolean {
  const host = url.hostname;
  return host.includes(".") && !/^[\d.]+$/.test(host) && !host.startsWith("[") &&
    !/\.(local|internal|localhost)$/.test(host) && !url.port;
}

function ending(url: URL, fallback: string): string {
  return /\.([a-z0-9]{2,4})$/i.exec(url.pathname)?.[1].toLowerCase() ?? fallback;
}

function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function address(path: string): string {
  return `${Deno.env.get("SUPABASE_URL")}/functions/v1/go/${path}`;
}

async function readInfo(url: URL) {
  if (!isPublicSite(url)) throw new Refusal(400, "That site can't be used for an info file");
  let text: string;
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      redirect: "error", // CyTube doesn't follow redirects for these either
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(String(response.status));
    text = await response.text();
    if (text.length > MAX_INFO) throw new Error("too long");
    return JSON.parse(text);
  } catch (error) {
    console.error("info file:", error);
    throw new Refusal(400, "The video's info file could not be read");
  }
}

async function make(request: Request): Promise<unknown> {
  if (request.headers.get("Origin") !== ROOM_ORIGIN) throw new Refusal(403, "Only for the room");
  const body = await request.json().catch(() => null);
  const url = realLink(body?.url);
  const id = newId();

  if (body.type === "fi") {
    await save(id, [url.href], null);
    return { url: address(`${id}.${ending(url, "mp4")}`) };
  }
  if (body.type !== "cm") throw new Refusal(400, "Only raw and custom videos can be used");

  const info = await readInfo(url);
  const sources = Array.isArray(info?.sources) ? info.sources : [];
  if (info?.duration > 0 && info.duration <= LONG) return { keep: "short" };
  // A stream's file points to its parts by where it is, so it can't be opened from elsewhere
  // deno-lint-ignore no-explicit-any
  if (!sources.length || !sources.every((s: any) => /^(video|audio)\//.test(s?.contentType))) {
    return { keep: "stream" };
  }

  const links: string[] = [];
  const standIn = (value: unknown, fallback: string) => {
    const real = realLink(value);
    links.push(real.href);
    return address(`${id}/${links.length - 1}.${ending(real, fallback)}`);
  };
  for (const source of sources) source.url = standIn(source.url, "mp4");
  for (const track of info.audioTracks ?? []) track.url = standIn(track.url, "m4a");
  for (const track of info.textTracks ?? []) track.url = standIn(track.url, "vtt");
  // CyTube only reads these, so nothing else in the file can give the link away
  const { title, duration, live, audioTracks, textTracks } = info;
  const thumbnail = info.thumbnail ? standIn(info.thumbnail, "jpg") : undefined;
  await save(id, links, { title, duration, live, thumbnail, sources, audioTracks, textTracks });
  return { url: address(`${id}.json`) };
}

/* --- Requests --- */

const PATH = /\/go\/([0-9a-f]{32})(?:\/(\d{1,3}))?\.([a-z0-9]{2,4})$/;

// Whether a page's video player is loading this. Programs can fake it, but that only makes the
// link expire sooner.
function isPlayer(request: Request): boolean {
  if (request.method !== "GET") return false;
  const use = request.headers.get("Sec-Fetch-Dest");
  if (use) {
    const isMedia = use === "video" || use === "audio";
    // "same-origin" is the video in a tab of its own
    return isMedia && request.headers.get("Sec-Fetch-Site") !== "same-origin";
  }
  // Browsers from before 2023
  return (request.headers.get("Referer") ?? "").startsWith(ROOM_ORIGIN + "/");
}

async function open(request: Request, path: RegExpExecArray): Promise<Response> {
  const [, id, number, type] = path;
  const row = await find(id);
  const headers = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" };
  if (row.info && number === undefined) {
    if (type !== "json") throw new Refusal(404, "Not found");
    return new Response(JSON.stringify(row.info), {
      headers: { ...headers, "Content-Type": "application/json" },
    });
  }
  const link = row.links[Number(number ?? 0)];
  if (!link) throw new Refusal(404, "Not found");
  if (!row.started_at && isPlayer(request)) {
    // The video should still play if this fails. The next viewer's player tries again.
    await start(id).catch((error) => console.error("start:", error));
  }
  return new Response(null, {
    status: 302,
    headers: { ...headers, Location: link, "Referrer-Policy": "no-referrer" },
  });
}

export async function handle(request: Request): Promise<Response> {
  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": request.method === "POST" ? ROOM_ORIGIN : "*",
    "Access-Control-Allow-Headers": "content-type, range",
    "Access-Control-Allow-Methods": "GET, HEAD, POST, OPTIONS",
  };
  const answer = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers });

  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  const { pathname } = new URL(request.url);
  try {
    if (request.method === "POST" && /\/go\/?$/.test(pathname)) {
      return answer(200, await make(request));
    }
    const path = PATH.exec(pathname);
    if (path && (request.method === "GET" || request.method === "HEAD")) {
      return await open(request, path);
    }
    return answer(404, { error: "Not found" });
  } catch (error) {
    if (error instanceof Refusal) return answer(error.status, { error: error.message });
    console.error(error);
    return answer(500, { error: "The link service had a problem. Try again in a minute." });
  }
}

Deno.serve(handle);
