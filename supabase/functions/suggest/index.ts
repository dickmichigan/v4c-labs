/*
 * Saves what viewers send with the suggestion box in the top bar. It runs as a Supabase Edge
 * Function. test/suggest.js is the part that runs in the room.
 *
 *   POST /suggest   { "username", "message", "screenshot": a JPEG in base64, or nothing }
 *                   Returns { "wait": seconds until the next one }, also with an error of 429 when
 *                   it is too soon.
 *
 * Each name can send one every 5 minutes, and so can each internet address, so that changing names
 * doesn't get around it. The address itself isn't saved, only a scrambled form of it, until the
 * wait is over.
 *
 * CyTube doesn't tell this service who someone is, so the name is only what their browser says. The
 * Origin check stops other websites from sending, but not a program that pretends to be the room.
 *
 * The messages are in the suggestions table (table.sql), which only this function and the project's
 * owner can read. The screenshots are in the private suggestion-screenshots bucket.
 */

const ROOM_ORIGIN = "https://cytu.be";
const WAIT = 5 * 60; // seconds, the same as in table.sql
const MAX_MESSAGE = 500; // characters
const MAX_SCREENSHOT = 1500000; // bytes. The room shrinks them to well under this
const MAX_BODY = 2100000; // the same in base64, and the rest
const MAX_DAY = 300; // from everyone, in case someone floods it
const LINK = 5 * 365 * 24 * 60 * 60; // seconds that the links to screenshots work
const BUCKET = "suggestion-screenshots";

const SITE = Deno.env.get("SUPABASE_URL") ?? "";
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

class Refusal extends Error {
  constructor(public status: number, message: string, public wait?: number) {
    super(message);
  }
}

async function call(method: string, path: string, body?: unknown, more = {}): Promise<Response> {
  const isFile = body instanceof Uint8Array;
  const response = await fetch(SITE + path, {
    method,
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      "Content-Type": isFile ? "image/jpeg" : "application/json",
      ...more,
    },
    body: body === undefined ? undefined : isFile ? body as BodyInit : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
  return response;
}

async function scramble(address: string): Promise<string> {
  const text = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", text.encode(KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, text.encode(address)));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function readScreenshot(value: unknown): Uint8Array | null {
  if (value === undefined || value === null) return null;
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(String(value)), (letter) => letter.charCodeAt(0));
  } catch {
    throw new Refusal(400, "The screenshot could not be read");
  }
  if (bytes.length > MAX_SCREENSHOT) throw new Refusal(413, "The screenshot is too large");
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    throw new Refusal(400, "The screenshot could not be read");
  }
  return bytes;
}

async function saveScreenshot(bytes: Uint8Array): Promise<string> {
  const name = `${new Date().toISOString().slice(0, 10)}-${crypto.randomUUID()}.jpg`;
  await (await call("POST", `/storage/v1/object/${BUCKET}/${name}`, bytes)).body?.cancel();
  const signed = await (await call("POST", `/storage/v1/object/sign/${BUCKET}/${name}`, { expiresIn: LINK })).json();
  return `${SITE}/storage/v1${signed.signedURL}`;
}

async function save(request: Request): Promise<unknown> {
  if (request.headers.get("Origin") !== ROOM_ORIGIN) throw new Refusal(403, "Only for the room");
  if (Number(request.headers.get("Content-Length")) > MAX_BODY) throw new Refusal(413, "The screenshot is too large");
  const text = await request.text();
  if (text.length > MAX_BODY) throw new Refusal(413, "The screenshot is too large");
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Refusal(400, "That could not be read");
  }

  const username = typeof body?.username === "string" ? body.username : "";
  // The names that CyTube allows
  if (!/^[-\w\u00c0-\u00ff]{1,20}$/.test(username)) throw new Refusal(400, "You need a name in the room first");
  const message = typeof body.message === "string" ? body.message.replace(/\u0000/g, "").trim() : "";
  if (!message) throw new Refusal(400, "Write something first");
  if ([...message].length > MAX_MESSAGE) throw new Refusal(400, `Use at most ${MAX_MESSAGE} characters`);
  const screenshot = readScreenshot(body.screenshot);

  const day = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const recent = await call("GET", `/rest/v1/suggestions?select=id&limit=1&sent_at=gt.${day}`, undefined, { Prefer: "count=exact" });
  await recent.body?.cancel();
  if (Number(recent.headers.get("content-range")?.split("/")[1]) >= MAX_DAY) {
    throw new Refusal(503, "Too many suggestions came in today. Try again tomorrow.");
  }

  // Browsers and programs can't set the first one themselves, unlike the second
  const address = request.headers.get("cf-connecting-ip") ??
    (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  const names = ["name:" + username.toLowerCase()];
  if (address) names.push("address:" + await scramble(address));
  const wait: number = await (await call("POST", "/rest/v1/rpc/claim_suggestion", { names })).json();
  if (wait > 0) throw new Refusal(429, "You can send one suggestion every 5 minutes", wait);

  try {
    const link = screenshot && await saveScreenshot(screenshot);
    await (await call("POST", "/rest/v1/suggestions", { username, message, screenshot: link }, { Prefer: "return=minimal" })).body?.cancel();
  } catch (error) {
    // Nothing was saved, so they can try again right away
    const list = names.map((name) => `"${name}"`).join(",");
    await call("DELETE", `/rest/v1/suggestion_waits?who=in.(${encodeURIComponent(list)})`).catch(console.error);
    throw error;
  }
  return { wait: WAIT };
}

Deno.serve(async (request: Request): Promise<Response> => {
  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": ROOM_ORIGIN,
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
  const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return answer(404, { error: "Not found" });
  try {
    return answer(200, await save(request));
  } catch (error) {
    if (error instanceof Refusal) return answer(error.status, { error: error.message, wait: error.wait });
    console.error(error);
    return answer(500, { error: "It could not be saved. Try again in a minute." });
  }
});
