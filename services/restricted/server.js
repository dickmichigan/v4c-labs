/*
 * Makes temporary copies of YouTube videos for roitest2: age-restricted ones, because YouTube
 * doesn't let them play on other sites, and ones that are blocked in a major region. It runs on Fly.io as its own app, apart from the bots.
 * test/restricted.js is the part that runs in the room.
 *
 *   POST /prepare          { "id": YouTube video ID } starts a copy, or finds one that exists.
 *   GET  /prepare/ID       How far along it is.
 *   GET  /processing       The copies that aren't ready, for the room to mark in the playlist.
 *   GET  /v/TOKEN.mp4      The copy itself, or a stand-in until it is ready.
 *
 * The link works a few seconds after the request, so that the video can join the playlist before
 * it has downloaded. Until then the link has a black stand-in of the same length, because CyTube
 * reads the length from the file when the video is added.
 *
 * Only those videos, of up to 2 hours, are copied. That is checked here, with yt-dlp. A video that
 * is blocked where this server runs, in the US, can't be copied.
 * A copy is deleted 10 minutes after its last item leaves the playlist. To know when that is,
 * the service joins the room as a guest named GUEST, only while it has copies, because the room
 * doesn't let anonymous viewers in. It never chats or changes anything there. The room's bot keeps
 * videos that aren't ready from playing, with bot-restricted.cjs.
 *
 * The Origin check stops other websites from using this, but not a program that pretends to be
 * the room. MAX_WAITING and MAX_DISK limit what one could do.
 *
 * YouTube often changes, which breaks older versions of yt-dlp. If every video starts to fail,
 * raise its version in the Dockerfile and deploy again.
 */

import { execFile, spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { pipeline } from "node:stream";
import { io } from "socket.io-client";

const env = process.env;
const ROOM = env.ROOM || "roitest2";
const GUEST = env.GUEST || "VideoCopies";
const ROOM_ORIGIN = env.ROOM_ORIGIN || "https://cytu.be";
const PUBLIC_URL = env.PUBLIC_URL || `https://${env.FLY_APP_NAME}.fly.dev`;
const DATA = env.DATA_DIR || "/data";
const COOKIES = env.COOKIES_FILE || "/run/cookies.txt"; // the Fly secret, if there is one
const YTDLP = env.YTDLP || "yt-dlp";

const MAX_LENGTH = 2 * 60 * 60; // seconds
const REGIONS = ["US", "CA", "GB", "AU", "DE", "JP"]; // the same as in test/restricted.js
const KEEP = Number(env.KEEP_MS) || 10 * 60 * 1000; // after it's cleared
const LOGIN_WAIT = Number(env.LOGIN_WAIT_MS) || 65 * 1000; // CyTube allows one guest login a minute
const BLIND = 3 * 60 * 60 * 1000; // deletes copies if the playlist can't be seen for this long
const IDLE = Number(env.IDLE_MS) || 5 * 60 * 1000; // stops the server when there's nothing to do
const TICK = Number(env.TICK_MS) || 10 * 1000;
const MAX_WAITING = 20; // videos being prepared at one time. They download one by one.
const MAX_DISK = Number(env.MAX_DISK) || 4.6e9; // bytes, below the size of the Fly volume
const MAX_FILE = 2e9; // bytes
// H.264 and AAC in an MP4 file play in every browser, and YouTube has them ready, so nothing
// needs converting, only joining
const FORMAT = "bv*[vcodec^=avc1][height<=720]+ba[acodec^=mp4a]/b[vcodec^=avc1][height<=720]";
const CHECK_TIME = 90 * 1000;
const STAND_IN_TIME = 60 * 1000;
const DOWNLOAD_TIME = 30 * 60 * 1000;

const VIDEOS = path.join(DATA, "videos");
const WORK = path.join(DATA, "work");
const LIST = path.join(DATA, "copies.json");

/* --- The copies --- */

// YouTube ID -> { token, title, length, size, state, percent, message, free }
//   state  "processing" (the link has the stand-in), "ready" or "failed"
//   size   an estimate while processing
//   free   when it was last known to be out of the playlist, or null while it is in there
const copies = new Map();
// Videos that have no copy yet: YouTube ID -> { state: "checking" or "refused", reason, message }
const jobs = new Map();
let lastUse = Date.now();

function load() {
  fs.mkdirSync(VIDEOS, { recursive: true });
  fs.rmSync(WORK, { recursive: true, force: true }); // left over from a restart
  fs.mkdirSync(WORK);
  let saved = {};
  try {
    saved = JSON.parse(fs.readFileSync(LIST, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") console.error("list of copies:", error);
  }
  for (const [id, copy] of Object.entries(saved)) {
    if (!fs.existsSync(fileOf(copy))) continue;
    copies.set(id, { ...copy, free: Date.now() }); // the room says if it's still in the playlist
    if (copy.state === "processing") prepare(id); // was stopped halfway
  }
  const known = new Set([...copies.values()].map((copy) => copy.token + ".mp4"));
  for (const file of fs.readdirSync(VIDEOS)) {
    if (!known.has(file)) fs.rmSync(path.join(VIDEOS, file), { force: true });
  }
}

function save() {
  fs.writeFileSync(LIST + ".new", JSON.stringify(Object.fromEntries(copies)));
  fs.renameSync(LIST + ".new", LIST);
}

function fileOf(copy) { return path.join(VIDEOS, copy.token + ".mp4"); }

function linkOf(copy) { return `${PUBLIC_URL}/v/${copy.token}.mp4`; }

function remove(id) {
  const copy = copies.get(id);
  copies.delete(id);
  save();
  fs.rmSync(fileOf(copy), { force: true });
  console.log(`deleted ${id}`);
}

function used() {
  let total = 0;
  for (const copy of copies.values()) total += copy.size;
  return total;
}

/* --- Preparing a video --- */

class Refusal extends Error {
  constructor(reason, message) {
    super(message);
    this.reason = reason;
  }
}

// yt-dlp updates the cookies as it goes, so it works on a copy that lasts between restarts.
// A new secret replaces that copy.
function cookieArgs() {
  if (!fs.existsSync(COOKIES)) return [];
  const own = path.join(DATA, "cookies.txt");
  const mark = path.join(DATA, "cookies.sha256");
  const text = fs.readFileSync(COOKIES);
  const hash = createHash("sha256").update(text).digest("hex");
  if (!fs.existsSync(own) || !fs.existsSync(mark) || fs.readFileSync(mark, "utf8") !== hash) {
    fs.writeFileSync(own, text, { mode: 0o600 });
    fs.writeFileSync(mark, hash);
  }
  return ["--cookies", own];
}

// yt-dlp doesn't pass on where a video can be watched, so this looks in the pages it saved
function readCountries(folder) {
  for (const file of fs.readdirSync(folder)) {
    if (!file.endsWith(".dump")) continue;
    const page = fs.readFileSync(path.join(folder, file), "utf8");
    const list = /"availableCountries":\[([^\]]*)\]/.exec(page) ??
      /itemprop="regionsAllowed" content="([^"]*)"/.exec(page);
    const countries = list?.[1].match(/\b[A-Z]{2}\b/g);
    if (countries) return countries;
  }
  return null;
}

function readInfo(id, folder) {
  const args = ["--ignore-config", "--js-runtimes", "node", "--no-playlist", "--no-warnings",
    ...cookieArgs(), "--write-pages", "-f", FORMAT, "-J", `https://www.youtube.com/watch?v=${id}`];
  return new Promise((resolve, reject) => {
    const options = { cwd: folder, timeout: CHECK_TIME, maxBuffer: 50e6 };
    execFile(YTDLP, args, options, (error, stdout, stderr) => {
      if (error) {
        console.error(`check ${id}:`, stderr || error.message);
        return reject(new Refusal("youtube", explain(stderr)));
      }
      try {
        resolve(JSON.parse(stdout));
      } catch {
        reject(new Refusal("youtube", "YouTube's answer could not be read."));
      }
    });
  });
}

function explain(text) {
  if (/not a bot/i.test(text)) return "YouTube is blocking the server right now.";
  if (/confirm your age|age.?restricted|cookies/i.test(text)) {
    return "YouTube did not accept the server's account for this video.";
  }
  if (/in your country/i.test(text)) return "The video is blocked in the server's country too.";
  if (/private|unavailable|removed|not available/i.test(text)) return "The video is not available.";
  return "YouTube did not let the server open this video.";
}

function check(info, countries) {
  const blocked = countries && REGIONS.some((region) => !countries.includes(region));
  if (!(info.age_limit >= 18) && !blocked) {
    throw new Refusal("open", "Only age restricted or region blocked videos can be prepared.");
  }
  if (info.is_live || info.live_status === "is_upcoming") {
    throw new Refusal("live", "Live streams can't be copied.");
  }
  if (!(info.duration > 0)) throw new Refusal("youtube", "The video's length could not be read.");
  if (info.duration > MAX_LENGTH) {
    throw new Refusal("long", "Cannot add age restricted videos longer than 2 hours.");
  }
}

// +faststart lets the video start before it has all loaded.
function download(id, infoFile, target, copy) {
  const args = ["--ignore-config", "--js-runtimes", "node", "--no-playlist", "--no-warnings",
    ...cookieArgs(), "--load-info-json", infoFile,
    "-f", FORMAT,
    "--merge-output-format", "mp4", "--ppa", "Merger+ffmpeg_o:-movflags +faststart",
    "--max-filesize", String(MAX_FILE), "--newline",
    "--progress-template", "download:%(progress._percent_str)s", "-o", target];
  return new Promise((resolve, reject) => {
    const run = spawn(YTDLP, args, { stdio: ["ignore", "pipe", "pipe"], timeout: DOWNLOAD_TIME });
    let errors = "";
    run.stdout.on("data", (text) => {
      // The sound comes after the picture and counts from 0 again, so only going up counts
      for (const [, percent] of String(text).matchAll(/([\d.]+)%/g)) {
        copy.percent = Math.max(copy.percent, Math.min(99, Math.floor(percent)));
      }
    });
    run.stderr.on("data", (text) => { errors = (errors + text).slice(-4000); });
    run.on("error", reject);
    run.on("close", (code) => {
      if (code === 0 && fs.existsSync(target)) return resolve();
      console.error(`download ${id}: code ${code}`, errors);
      reject(new Refusal("youtube", "The video could not be downloaded."));
    });
  });
}

// A black picture with one frame per second. It is a few hundred KB even for 2 hours.
function makeStandIn(length, target) {
  const args = ["-loglevel", "error", "-f", "lavfi", "-i", "color=black:s=320x180:r=1",
    "-t", String(length), "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p",
    "-movflags", "+faststart", target];
  return new Promise((resolve, reject) => {
    execFile("ffmpeg", args, { timeout: STAND_IN_TIME }, (error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

// Checks run one at a time, and so do downloads, but a check doesn't wait for a download
let checks = Promise.resolve();
let downloads = Promise.resolve();

// Also carries on with a copy that a restart stopped halfway
function prepare(id) {
  const folder = fs.mkdtempSync(path.join(WORK, "job-"));
  const infoFile = path.join(folder, "info.json");
  checks = checks.then(async () => {
    try {
      const info = await readInfo(id, folder);
      check(info, readCountries(folder));
      fs.writeFileSync(infoFile, JSON.stringify(info));
      if (!copies.has(id)) await start(id, info, folder);
      downloads = downloads.then(() => fetchCopy(id, folder, infoFile));
    } catch (error) {
      fs.rmSync(folder, { recursive: true, force: true });
      const { reason, message } = describe(id, error);
      if (copies.has(id)) fail(id, message);
      else jobs.set(id, { state: "refused", reason, message, at: Date.now() });
    }
  });
}

async function start(id, info, folder) {
  // Joining the picture and sound briefly takes twice the space
  const size = info.filesize || info.filesize_approx || info.duration * 300e3; // a high guess
  if (used() + 2 * size > MAX_DISK) {
    throw new Refusal("full", "Too many copies are in use. Try again later.");
  }
  const copy = {
    token: randomBytes(16).toString("hex"),
    title: info.title, length: info.duration, size, state: "processing", percent: 0,
    free: Date.now(),
  };
  const standIn = path.join(folder, "stand-in.mp4");
  await makeStandIn(info.duration, standIn);
  fs.renameSync(standIn, fileOf(copy));
  copies.set(id, copy);
  jobs.delete(id);
  save();
}

async function fetchCopy(id, folder, infoFile) {
  const copy = copies.get(id);
  try {
    const target = path.join(folder, "video.mp4");
    await download(id, infoFile, target, copy);
    copy.size = fs.statSync(target).size;
    fs.renameSync(target, fileOf(copy)); // the stand-in is gone from here on
    copy.state = "ready";
    if (copy.free !== null) copy.free = Date.now();
    save();
    console.log(`ready ${id}, ${Math.round(copy.size / 1e6)} MB`);
  } catch (error) {
    fail(id, describe(id, error).message);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

function describe(id, error) {
  if (error instanceof Refusal) return error;
  console.error(`prepare ${id}:`, error);
  return { reason: "server", message: "The server had a problem." };
}

// The room takes it out of the playlist, and then it is deleted like any other
function fail(id, message) {
  const copy = copies.get(id);
  copy.state = "failed";
  copy.message = message;
  copy.size = fs.statSync(fileOf(copy)).size;
  save();
}

function isWorking() {
  return [...jobs.values()].some((job) => job.state === "checking") ||
    [...copies.values()].some((copy) => copy.state === "processing");
}

function request(id) {
  const copy = copies.get(id);
  if (copy?.state === "failed") {
    remove(id); // and try again
  } else if (copy) {
    if (copy.free !== null) copy.free = Date.now(); // time to add it to the playlist again
    return;
  }
  if (jobs.get(id)?.state === "checking") return;
  const waiting = [...jobs.values()].filter((job) => job.state === "checking").length +
    [...copies.values()].filter((other) => other.state === "processing").length;
  if (waiting >= MAX_WAITING) {
    jobs.set(id, {
      state: "refused", reason: "busy", at: Date.now(),
      message: "Too many videos are being prepared. Try again in a few minutes.",
    });
    return;
  }
  jobs.set(id, { state: "checking" });
  prepare(id);
}

function status(id) {
  const copy = copies.get(id);
  if (copy) return { state: copy.state, url: linkOf(copy), title: copy.title, message: copy.message };
  const job = jobs.get(id);
  return job ? { state: job.state, reason: job.reason, message: job.message } : { state: "none" };
}

function processing() {
  const list = {};
  for (const { token, state, percent, message } of copies.values()) {
    if (state !== "ready") list[token] = { state, percent, message };
  }
  return list;
}

/* --- Watching the playlist --- */

let socket = null;
let joining = false;
let playlist = null; // item number -> link, or null while it can't be seen
let lastSeen = Date.now();

async function join() {
  joining = true;
  try {
    const response = await fetch(`${ROOM_ORIGIN}/socketconfig/${ROOM}.json`,
      { signal: AbortSignal.timeout(10000) });
    const { servers } = await response.json();
    const server = servers.find((s) => s.secure) ?? servers[0];
    socket = io(server.url, { transports: ["websocket"], reconnectionDelayMax: 30000 });
    const own = socket;
    let names = 0; // that were taken
    // Another name if this one is taken, such as by a connection that just dropped
    const logIn = () => own.emit("login", { name: names ? GUEST + (names + 1) : GUEST });
    own.on("connect", () => {
      names = 0;
      own.emit("joinChannel", { name: ROOM });
      logIn();
    });
    own.on("login", ({ success, error }) => {
      if (success) return;
      console.error("guest login:", error);
      if (!/restricted to one/i.test(error)) names = (names + 1) % 5;
      setTimeout(() => { if (own.connected) logIn(); }, LOGIN_WAIT);
    });
    own.on("connect_error", (error) => console.error("connection to the room:", error.message));
    own.on("errorMsg", ({ msg }) => console.log("the room says:", msg));
    socket.on("disconnect", () => { playlist = null; });
    socket.on("playlist", (items) => {
      if (!playlist) console.log(`sees the playlist, ${items.length} videos`);
      playlist = new Map(items.map((item) => [item.uid, item.media.id]));
      sweep();
    });
    socket.on("queue", ({ item }) => {
      playlist?.set(item.uid, item.media.id);
      sweep();
    });
    socket.on("delete", ({ uid }) => {
      playlist?.delete(uid);
      sweep();
    });
    socket.on("needPassword", () => console.error("the room has a password"));
    socket.on("kick", ({ reason }) => console.error("kicked from the room:", reason));
  } catch (error) {
    console.error("join:", error.message);
  } finally {
    joining = false;
  }
}

function leave() {
  socket?.disconnect();
  socket = null;
  playlist = null;
}

// Marks which copies are in the playlist, and deletes the ones that have been out for long enough
function sweep() {
  const now = Date.now();
  if (playlist) lastSeen = now;
  const blind = !playlist && now - lastSeen > BLIND;
  const links = playlist && new Set(playlist.values());
  let changed = false;
  for (const [id, copy] of copies) {
    if (links?.has(linkOf(copy))) {
      if (copy.free !== null) changed = true;
      copy.free = null;
    } else if (links && copy.free === null) {
      copy.free = now;
      changed = true;
    } else if (blind || (links && now - copy.free >= KEEP)) {
      if (copy.state !== "processing") remove(id); // it isn't stopped halfway
    }
  }
  if (changed) save();
}

function tick() {
  sweep();
  for (const [id, job] of jobs) {
    if (job.state === "refused" && Date.now() - job.at > 60 * 1000) jobs.delete(id);
  }
  if (copies.size) {
    if (!socket && !joining) join();
  } else {
    if (socket) leave();
    lastSeen = Date.now();
    // Fly starts it again with the next request, so an empty server costs almost nothing
    if (!isWorking() && Date.now() - lastUse > IDLE) {
      console.log("nothing to do, stopping");
      process.exit(0);
    }
  }
}

/* --- Requests --- */

function sendFile(req, res, token) {
  const copy = [...copies.values()].find((c) => c.token === token);
  if (!copy) return answer(res, 404, { error: "This copy has been deleted" });
  const headers = {
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
    "Access-Control-Allow-Origin": "*",
    // The stand-in must not be kept, because the real video gets the same link
    "Cache-Control": copy.state === "ready" ? "private, max-age=600" : "no-store",
    "X-Robots-Tag": "noindex",
  };
  const fd = fs.openSync(fileOf(copy)); // stays the same file if the real video arrives meanwhile
  const { size } = fs.fstatSync(fd);
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
  let start = 0;
  let end = size - 1;
  let code = 200;
  if (range && (range[1] || range[2])) {
    if (range[1]) {
      start = Number(range[1]);
      if (range[2]) end = Math.min(end, Number(range[2]));
    } else {
      start = Math.max(0, size - Number(range[2])); // the last bytes
    }
    if (start > end) {
      fs.closeSync(fd);
      res.writeHead(416, { ...headers, "Content-Range": `bytes */${size}` });
      return res.end();
    }
    code = 206;
    headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
  }
  headers["Content-Length"] = end - start + 1;
  res.writeHead(code, headers);
  if (req.method === "HEAD") {
    fs.closeSync(fd);
    return res.end();
  }
  pipeline(fs.createReadStream(null, { fd, start, end }), res, () => {}); // viewers seek away
}

function answer(res, code, body) {
  res.writeHead(code, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": ROOM_ORIGIN,
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  });
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  let text = "";
  for await (const part of req) {
    text += part;
    if (text.length > 1000) return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const ID = /^[\w-]{11}$/;

async function handle(req, res) {
  const { pathname } = new URL(req.url, "http://localhost");
  const file = /^\/v\/([0-9a-f]{32})\.mp4$/.exec(pathname);
  if (file && (req.method === "GET" || req.method === "HEAD")) return sendFile(req, res, file[1]);
  if (req.method === "OPTIONS") return answer(res, 200, {});
  if (!/^\/(prepare|processing)/.test(pathname)) return answer(res, 404, { error: "Not found" });
  if (req.headers.origin !== ROOM_ORIGIN) return answer(res, 403, { error: "Only for the room" });
  if (req.method === "POST" && pathname === "/prepare") {
    const id = (await readBody(req))?.id;
    if (typeof id !== "string" || !ID.test(id)) return answer(res, 400, { error: "Bad video ID" });
    lastUse = Date.now();
    request(id);
    return answer(res, 200, status(id));
  }
  if (req.method === "GET" && pathname === "/processing") return answer(res, 200, processing());
  const id = pathname.slice("/prepare/".length);
  if (req.method === "GET" && ID.test(id)) return answer(res, 200, status(id));
  return answer(res, 404, { error: "Not found" });
}

load();
setInterval(tick, TICK);
tick();
http.createServer((req, res) => {
  handle(req, res).catch((error) => {
    console.error(error);
    if (!res.headersSent) answer(res, 500, { error: "The server had a problem" });
  });
}).listen(Number(env.PORT) || 8080);
for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => process.exit(0));
