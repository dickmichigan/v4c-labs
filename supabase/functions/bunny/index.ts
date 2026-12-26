/*
 * Lets roitest2 play videos from the owner's bunny.net library without giving out a lasting link.
 * It runs as a Supabase Edge Function. test/bunny.js is the part that runs in the room.
 *
 *   GET  /bunny/VIDEO.json   What CyTube's server reads when the video is added: its title and
 *                            length. It holds no link to the video.
 *   POST /bunny/link         { "id": VIDEO } returns a signed player address that expires.
 *
 * The keys are kept in Supabase under Edge Functions > Secrets. Never write them in this file,
 * because it is in a public repository:
 *   BUNNY_LIBRARY_ID   the number of the video library
 *   BUNNY_API_KEY      reads titles and lengths
 *   BUNNY_TOKEN_KEY    signs the player addresses
 *
 * The Origin check stops other websites from asking for links. It can't stop a program that
 * pretends to be the room and knows a video's id.
 */

const ROOM_ORIGIN = "https://cytu.be";
// CyTube needs a video in the manifest. Only viewers without the room's JavaScript see this one.
const NOTICE = "https://dickmichigan.github.io/v4c-labs/test/bunny-notice.mp4";
const EXTRA_TIME = 30 * 60; // seconds that a link outlasts its video
const REMEMBER = 60 * 1000; // ms to reuse a video's details
const VIDEO_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const PLAYABLE = [4, 8]; // bunny.net's status numbers for finished, and ready to prepare on demand

type Details = { title: string; length: number };
type Settings = { library: string; apiKey: string; tokenKey: string };

const remembered = new Map<string, { until: number; details: Details }>();

class Refusal extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function settings(): Settings {
  const read = (name: string) => (Deno.env.get(name) ?? "").trim();
  const found = {
    library: read("BUNNY_LIBRARY_ID"),
    apiKey: read("BUNNY_API_KEY"),
    tokenKey: read("BUNNY_TOKEN_KEY"),
  };
  if (!found.library || !found.apiKey || !found.tokenKey) {
    throw new Refusal(503, "The bunny.net keys have not been added yet");
  }
  return found;
}

async function lookUp(id: string, { library, apiKey }: Settings): Promise<Details> {
  const saved = remembered.get(id);
  if (saved && saved.until > Date.now()) return saved.details;

  const response = await fetch(`https://video.bunnycdn.com/library/${library}/videos/${id}`, {
    headers: { AccessKey: apiKey, Accept: "application/json" },
    signal: AbortSignal.timeout(8000), // CyTube gives up after 10 seconds
  });
  if (response.status === 404) throw new Refusal(404, "That video is not in the library");
  if (!response.ok) {
    console.error("bunny.net answered", response.status);
    throw new Refusal(502, "bunny.net did not accept the request");
  }
  const video = await response.json();
  if (!PLAYABLE.includes(video.status) || !(video.length > 0)) {
    throw new Refusal(409, "bunny.net is still preparing that video");
  }
  const title = String(video.title ?? "").replace(/\.(mp4|mkv|mov|webm|avi|m4v)$/i, "").trim();
  const details = { title: title.slice(0, 100) || "Untitled video", length: video.length };
  if (remembered.size > 500) remembered.clear();
  remembered.set(id, { until: Date.now() + REMEMBER, details });
  return details;
}

async function sign(id: string, expires: number, tokenKey: string): Promise<string> {
  const bytes = new TextEncoder().encode(tokenKey + id + expires);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function manifest(id: string): Promise<unknown> {
  const { title, length } = await lookUp(id, settings());
  return {
    title,
    duration: length,
    sources: [{ url: NOTICE, contentType: "video/mp4", quality: 720 }],
  };
}

async function link(request: Request): Promise<unknown> {
  if (request.headers.get("Origin") !== ROOM_ORIGIN) throw new Refusal(403, "Only for the room");
  const body = await request.json().catch(() => null);
  const id = String(body?.id ?? "").toLowerCase();
  if (!VIDEO_ID.test(id)) throw new Refusal(400, "Not a video id");
  const keys = settings();
  const { length } = await lookUp(id, keys);
  const expires = Math.floor(Date.now() / 1000) + length + EXTRA_TIME;
  const token = await sign(id, expires, keys.tokenKey);
  return {
    url: `https://player.mediadelivery.net/embed/${keys.library}/${id}?token=${token}&expires=${expires}`,
  };
}

export async function handle(request: Request): Promise<Response> {
  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": ROOM_ORIGIN,
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin",
  };
  const answer = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers });

  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  const path = new URL(request.url).pathname.split("/").pop() ?? "";
  try {
    if (request.method === "POST" && path === "link") return answer(200, await link(request));
    const id = path.replace(/\.json$/, "");
    if (request.method === "GET" && id !== path && VIDEO_ID.test(id)) {
      return answer(200, await manifest(id));
    }
    return answer(404, { error: "Not found" });
  } catch (error) {
    if (error instanceof Refusal) return answer(error.status, { error: error.message });
    console.error(error);
    return answer(502, { error: "Could not reach bunny.net" });
  }
}

Deno.serve(handle);
