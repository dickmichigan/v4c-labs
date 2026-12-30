/*
 * Makes temporary copies of YouTube videos for roitest2 and v4c: age-restricted ones, because
 * YouTube doesn't let them play on other sites, and ones that are blocked in a major region. Also
 * of videos from the sites in SITES, which CyTube can't play. It runs on Fly.io as its own app, apart
 * from the bots.
 * test/restricted.js is the part that runs in the room.
 *
 *   POST /prepare          { "id": YouTube video ID } starts a copy, or finds one that exists.
 *                          Or { "tiktok": link }, and the same for the other SITES. Then the
 *                          answer has the ID that this server uses for the video.
 *   GET  /prepare/ID       How far along it is.
 *   POST /playlist         { "room": name, "links": [] } from a room's bot, with BOT_KEY: the copies
 *                          that are in its playlist now.
 *   GET  /v/TOKEN.mp4      The copy itself. TOKEN starts with the video's ID, so that the room can
 *                          link to the original. Browsers that open this as a page go there too.
 *
 * Only those videos are copied, YouTube ones of up to 2 hours and the others of up to 10 minutes.
 * That is checked here, with yt-dlp. A video that is blocked where this server runs, in the US,
 * can't be copied. MAX_WAITING and MAX_DISK are for videos from all sites together.
 * A copy is deleted 10 minutes after it has left the playlists. The rooms' bots tell when that is,
 * with bot-restricted.cjs.
 *
 * The Origin check stops other websites from using this, but not a program that pretends to be
 * the room. MAX_WAITING and MAX_DISK limit what one could do.
 *
 * These sites often change, which breaks older versions of yt-dlp. If every video from one
 * of them starts to fail, raise its version in the Dockerfile and deploy again.
 */

import { execFile, spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { pipeline } from "node:stream";

const env = process.env;
const ROOM_ORIGIN = env.ROOM_ORIGIN || "https://cytu.be";
const PUBLIC_URL = env.PUBLIC_URL || `https://${env.FLY_APP_NAME}.fly.dev`;
const DATA = env.DATA_DIR || "/data";
const COOKIES = env.COOKIES_FILE || "/run/cookies.txt"; // the Fly secret, if there is one
const BOT_KEY = env.BOT_KEY; // a Fly secret that the bots have too
const YTDLP = env.YTDLP || "yt-dlp";

const MAX_LENGTH = 2 * 60 * 60; // seconds
const MAX_SHORT = 10 * 60; // seconds, for the SITES
const REGIONS = ["US", "CA", "GB", "AU", "DE", "JP", "RU"]; // the same as in test/restricted.js
const KEEP = Number(env.KEEP_MS) || 10 * 60 * 1000; // after it's cleared
const BLIND = 3 * 60 * 60 * 1000; // how long a bot's last list counts if it goes quiet
const IDLE = Number(env.IDLE_MS) || 5 * 60 * 1000; // stops the server when there's nothing to do
const TICK = Number(env.TICK_MS) || 10 * 1000;
const MAX_WAITING = 20; // videos being prepared at one time. They download one by one.
const BUSY = "Too many videos are being prepared. Try again in a few minutes.";
const MAX_DISK = Number(env.MAX_DISK) || 4.6e9; // bytes, below the size of the Fly volume
const MAX_FILE = 2e9; // bytes
// H.264 and AAC in an MP4 file play in every browser, and YouTube has them ready, so nothing
// needs converting, only joining
const FORMAT = "bv*[vcodec^=avc1][height<=720]+ba[acodec^=mp4a]/b[vcodec^=avc1][height<=720]";
const CHECK_TIME = 90 * 1000;
const DOWNLOAD_TIME = 30 * 60 * 1000;

const VIDEOS = path.join(DATA, "videos");
const WORK = path.join(DATA, "work");
const LIST = path.join(DATA, "copies.json");

/* --- The copies --- */

// video ID -> { token, title, size, free }
//   free   when it was last known to be out of the playlists, or null while it is in one
const copies = new Map();
// Videos that have no copy yet: video ID -> { state, size, percent, reason, message }
//   state  "checking", "processing" or "refused"
//   size   an estimate while it is processing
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
    // Older versions also listed copies that weren't ready
    if ((copy.state ?? "ready") !== "ready" || !fs.existsSync(fileOf(copy))) continue;
    copies.set(id, { ...copy, free: Date.now() }); // the bots say if it's still in a playlist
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
  for (const { size = 0 } of [...copies.values(), ...jobs.values()]) total += size;
  return total;
}

/* --- The other sites --- */

// The smaller side is at most 720, if there is such a version. Some of these sites don't say what a
// file has in it, so finish() checks that.
const SMALL = ["-S", "res:720"];
const ANY_FORMAT = ["-f", "b[vcodec^=avc1]/b[vcodec^=h264]/bv*[vcodec^=avc1]+ba/bv*[vcodec^=avc1]/b", ...SMALL];

// Every video from these can be copied.
//   id       what this server uses for the video. YouTube's own IDs have 11 characters.
//   page     the original, from the ID
//   video    a link to a post, with what find() makes the ID from
//   short    links that lead to a post. This server only ever opens addresses that match these.
//   only     the one part of yt-dlp that may be used, so that it can't follow links to other sites
const SITES = {
  tiktok: {
    name: "TikTok",
    id: /^\d{15,20}$/,
    page: (id) => `https://www.tiktok.com/@_/video/${id}`, // it works with any user name
    video: /^https:\/\/(?:www\.|m\.)?tiktok\.com\/(?:[^?#]*\/)?(video|v|photo)\/(\d{15,20})(?=[/.?#]|$)/,
    find([, kind, id]) {
      if (kind === "photo") throw new Refusal("photo", "It is a photo post, not a video.");
      return id;
    },
    // From the Share button in the app or on the site
    short: /^https:\/\/(?:v[mt]\.tiktok\.com|(?:www\.)?tiktok\.com\/t)\/[\w-]+\/?(?=[?#]|$)/,
    agent: "facebookexternalhit/1.1",
    format: ["-f", "b[vcodec^=h264]/b[vcodec^=avc1]", ...SMALL], // picture and sound in one file
    explain: explainTikTok,
  },
  twitter: {
    name: "Twitter",
    id: /^x\.\d{1,20}$/,
    page: (id) => `https://x.com/i/status/${id.slice(2)}`,
    video: /^https:\/\/(?:(?:www|m|mobile)\.)?(?:twitter|x)\.com\/(?:i\/web|[^/?#]+)\/status(?:es)?\/(\d{1,20})(?=[/?#]|$)/,
    find: ([, number]) => `x.${number}`,
    short: /^https:\/\/t\.co\/\w+(?=[?#]|$)/,
    only: "twitter",
  },
  instagram: {
    name: "Instagram",
    id: /^ig\.[\w-]{5,60}$/,
    page: (id) => `https://www.instagram.com/p/${id.slice(3)}/`, // works for reels too
    video: /^https:\/\/(?:www\.)?instagram\.com\/(?:(?!share\/)[^/?#]+\/)?(?:p|tv|reels?(?!\/audio\/))\/([\w-]{5,60})(?=[/?#]|$)/,
    find: ([, code]) => `ig.${code}`,
    short: /^https:\/\/(?:www\.)?instagram\.com\/share\/(?:(?:p|reel)\/)?[\w-]+\/?(?=[?#]|$)/,
    only: "Instagram",
  },
  bluesky: {
    name: "Bluesky",
    // bsky.POST.USER, where USER is a name such as someone.bsky.social, or did:plc:... with _ for :
    id: /^bsky\.\w{5,20}\.[\w.-]{3,100}$/,
    page(id) {
      const [, post, user] = /^bsky\.(\w+)\.(.+)$/.exec(id);
      return `https://bsky.app/profile/${user.replace(/^did_([a-z]+)_/, "did:$1:")}/post/${post}`;
    },
    video: /^https:\/\/(?:www\.)?bsky\.app\/profile\/((?:did(?::|%3A)[a-z]+(?::|%3A))?[a-z0-9.-]+)\/post\/(\w{5,20})(?=[/?#]|$)/i,
    find: ([, user, post]) => `bsky.${post}.${user.replace(/:|%3A/gi, "_")}`.toLowerCase(),
    only: "Bluesky",
  },
};

const YOUTUBE_ID = /^[\w-]{11}$/;

// YouTube has none, because it works differently
function siteOf(id) { return Object.values(SITES).find((site) => site.id.test(id)); }

function isID(id) { return YOUTUBE_ID.test(id) || Boolean(siteOf(id)); }

function pageOf(id) { return siteOf(id)?.page(id) ?? `https://www.youtube.com/watch?v=${id}`; }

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

function siteArgs(id) {
  const site = siteOf(id);
  return site ? site.format ?? ANY_FORMAT : [...cookieArgs(), "-f", FORMAT];
}

function checkArgs(id) {
  const site = siteOf(id);
  if (!site) return ["--write-pages"];
  // A post can have several pictures and videos. The errors are for the ones without a video.
  return site.only ? ["--use-extractors", site.only, "--ignore-errors", "--playlist-items", "1:20"] : [];
}

// The first video, if the post has several
function firstVideo(info) {
  if (info?._type !== "playlist") return info;
  const video = info.entries?.find((entry) => entry && entry._type !== "playlist");
  const { description, uploader, uploader_id, channel } = info;
  return video && { description, uploader, uploader_id, channel, ...video };
}

function readInfo(id, folder) {
  const args = ["--ignore-config", "--js-runtimes", "node", "--no-playlist", "--no-warnings",
    ...siteArgs(id), ...checkArgs(id), "-J", pageOf(id)];
  return new Promise((resolve, reject) => {
    const options = { cwd: folder, timeout: CHECK_TIME, maxBuffer: 50e6 };
    execFile(YTDLP, args, options, (error, stdout, stderr) => {
      const site = siteOf(id);
      let info = null;
      try {
        info = firstVideo(JSON.parse(stdout));
      } catch { /* there is an error too, or it is refused below */ }
      if (info && (!error || site?.only)) return resolve(info);
      console.error(`check ${id}:`, stderr || error?.message);
      reject(new Refusal("site", !site ? explain(stderr)
        : site.explain?.(stderr) ?? explainPost(stderr, site.name)));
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

function explainTikTok(text) {
  if (/log.?in|comfortable for some/i.test(text)) return "TikTok only shows it to people who sign in.";
  // Such as photo posts with music. This error also has "not available" in it.
  if (/requested format|no video formats/i.test(text)) return "It has no video that browsers can play.";
  // TikTok also says that the address is blocked when a video doesn't exist
  if (/ip address is blocked|not available|unavailable|private|removed|status code/i.test(text)) {
    return "The video is private, deleted or not available in the server's country.";
  }
  return "TikTok did not let the server open this video. Try again.";
}

// For Twitter, Instagram and Bluesky
function explainPost(text, name) {
  // The one about extractors is for posts that only link to a video on another site
  if (/no video (could be )?found|no video formats|no video in this|requested format|no suitable extractor/i.test(text)) {
    return "The post has no video of its own, or was deleted.";
  }
  if (/empty media response/i.test(text)) {
    return "The post is private or deleted, or needs a sign-in.";
  }
  if (/error 429|rate.?limit/i.test(text)) return `${name} is refusing the server right now. Try again later.`;
  if (/authentication|log.?in|logged.in|registered users|not authorized/i.test(text)) {
    return `${name} only shows it to people who sign in.`;
  }
  if (/error 40[04]|not found|unavailable|suspended|no longer|deleted|private/i.test(text)) {
    return "The post is private or deleted.";
  }
  return `${name} did not let the server open this video. Try again.`;
}

// Some sites don't say how long a video is. finish() measures those.
function checkSite(info, site) {
  if (info.is_live || info.live_status === "is_upcoming") {
    throw new Refusal("live", "Live streams can't be copied.");
  }
  checkLength(info.duration ?? 0, site);
}

function checkLength(seconds, site) {
  if (Math.floor(seconds) > MAX_SHORT) {
    throw new Refusal("long", `Cannot add ${site.name} videos longer than 10 minutes.`);
  }
}

// The text of the post, because these have no title. yt-dlp's own title cuts it short.
function titleOf(id, info) {
  const site = siteOf(id);
  if (!site) return info.title;
  const text = (info.description ?? "").replace(/https:\/\/t\.co\/\w+/g, "").replace(/\s+/g, " ").trim();
  // yt-dlp has the user name in different places
  const user = site === SITES.tiktok ? info.uploader : site === SITES.instagram ? info.channel
    : info.uploader_id;
  const letters = [...(text || `${site.name} video${user ? ` by @${user}` : ""}`)];
  return letters.length > 100 ? letters.slice(0, 97).join("").trimEnd() + "..." : letters.join("");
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
function download(id, infoFile, target, job) {
  const args = ["--ignore-config", "--js-runtimes", "node", "--no-playlist", "--no-warnings",
    ...siteArgs(id), "--load-info-json", infoFile,
    "--merge-output-format", "mp4", "--ppa", "Merger+ffmpeg_o:-movflags +faststart",
    "--max-filesize", String(MAX_FILE), "--newline",
    "--progress-template", "download:%(progress._percent_str)s", "-o", target];
  return new Promise((resolve, reject) => {
    const child = spawn(YTDLP, args, { stdio: ["ignore", "pipe", "pipe"], timeout: DOWNLOAD_TIME });
    let errors = "";
    child.stdout.on("data", (text) => {
      // The sound comes after the picture and counts from 0 again, so only going up counts
      for (const [, percent] of String(text).matchAll(/([\d.]+)%/g)) {
        job.percent = Math.max(job.percent, Math.min(99, Math.floor(percent)));
      }
    });
    child.stderr.on("data", (text) => { errors = (errors + text).slice(-4000); });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0 && fs.existsSync(target)) return resolve();
      console.error(`download ${id}: code ${code}`, errors);
      reject(new Refusal("download", "The video could not be downloaded."));
    });
  });
}

function run(program, args) {
  return new Promise((resolve, reject) => {
    execFile(program, args, { timeout: CHECK_TIME }, (error, stdout, stderr) => {
      if (error) reject(new Error(`${program}: ${stderr || error.message}`));
      else resolve(stdout);
    });
  });
}

// Checks what is really in the file, because the sites don't always say. The faststart that yt-dlp
// adds is only for files that it joins.
async function finish(file, target, site) {
  const probe = JSON.parse(await run("ffprobe", ["-v", "error", "-select_streams", "v:0",
    "-show_entries", "stream=codec_name,pix_fmt:format=duration", "-of", "json", file]));
  const picture = probe.streams?.[0];
  if (picture?.codec_name !== "h264" || !/^yuvj?420p$/.test(picture.pix_fmt)) {
    throw new Refusal("format", "It has no video that browsers can play.");
  }
  const seconds = Number(probe.format?.duration);
  if (!(seconds > 0)) throw new Refusal("length", "The video's length could not be read.");
  checkLength(seconds, site);
  await run("ffmpeg", ["-v", "error", "-i", file, "-map", "0:v:0", "-map", "0:a:0?", "-c", "copy",
    "-map_metadata", "-1", "-movflags", "+faststart", target]);
}

// Checks run one at a time, and so do downloads, but a check doesn't wait for a download
let checks = Promise.resolve();
let downloads = Promise.resolve();

function prepare(id) {
  const folder = fs.mkdtempSync(path.join(WORK, "job-"));
  const infoFile = path.join(folder, "info.json");
  const job = jobs.get(id);
  checks = checks.then(async () => {
    try {
      const info = await readInfo(id, folder);
      const site = siteOf(id);
      if (site) checkSite(info, site);
      else check(info, readCountries(folder));
      // Joining the picture and sound briefly takes twice the space
      const size = info.filesize || info.filesize_approx ||
        (info.duration || MAX_SHORT) * 300e3; // a high guess
      if (used() + 2 * size > MAX_DISK) {
        throw new Refusal("full", "Too many copies are in use. Try again later.");
      }
      fs.writeFileSync(infoFile, JSON.stringify(info));
      Object.assign(job, { state: "processing", size, percent: 0 });
      downloads = downloads.then(() => fetchCopy(id, titleOf(id, info), folder, infoFile));
    } catch (error) {
      refuse(id, error, folder);
    }
  });
}

async function fetchCopy(id, title, folder, infoFile) {
  try {
    const file = path.join(folder, "video.mp4");
    const site = siteOf(id);
    const target = site ? path.join(folder, "finished.mp4") : file;
    await download(id, infoFile, file, jobs.get(id));
    if (site) await finish(file, target, site);
    const { size } = fs.statSync(target);
    const copy = {
      token: `${id}-${randomBytes(16).toString("hex")}`, title, size, free: Date.now(),
    };
    fs.renameSync(target, fileOf(copy));
    copies.set(id, copy);
    jobs.delete(id);
    save();
    fs.rmSync(folder, { recursive: true, force: true });
    console.log(`ready ${id}, ${Math.round(size / 1e6)} MB`);
  } catch (error) {
    refuse(id, error, folder);
  }
}

function refuse(id, error, folder) {
  fs.rmSync(folder, { recursive: true, force: true });
  let { reason, message } = error;
  if (!(error instanceof Refusal)) {
    console.error(`prepare ${id}:`, error);
    reason = "server";
    message = "The server had a problem.";
  }
  jobs.set(id, { state: "refused", reason, message, at: Date.now() });
}

function isBusy(job) { return job?.state === "checking" || job?.state === "processing"; }

function request(id) {
  const copy = copies.get(id);
  if (copy) {
    if (copy.free !== null) copy.free = Date.now(); // time to add it to the playlist again
    return;
  }
  if (isBusy(jobs.get(id))) return;
  if ([...jobs.values()].filter(isBusy).length >= MAX_WAITING) {
    jobs.set(id, { state: "refused", reason: "busy", message: BUSY, at: Date.now() });
    return;
  }
  jobs.set(id, { state: "checking" });
  prepare(id);
}

function status(id) {
  const copy = copies.get(id);
  if (copy) return { state: "ready", url: linkOf(copy), title: copy.title };
  const job = jobs.get(id);
  if (!job) return { state: "none" };
  const { state, percent, reason, message } = job;
  return { state, percent, reason, message };
}

/* --- Links to the other sites --- */

const MAX_HOPS = 4;
let opening = 0;

async function readLink(link, site) {
  for (let hop = 0; hop < MAX_HOPS; hop++) {
    const video = site.video.exec(link);
    if (video) {
      const id = site.find(video);
      if (site.id.test(id)) return id;
      break;
    }
    const short = site.short?.exec(link);
    if (!short) break;
    const response = await fetch(short[0], {
      redirect: "manual", headers: { "User-Agent": site.agent ?? "curl/8.5.0" },
      signal: AbortSignal.timeout(10000),
    }).catch(() => { throw new Refusal("site", `${site.name} did not answer. Try again.`); });
    response.body?.cancel().catch(() => {});
    const next = response.headers.get("location");
    if (!next) break;
    link = new URL(next, short[0]).href;
  }
  throw new Refusal("link", `The link doesn't lead to a ${site.name} video.`);
}

async function requestLink(link, site) {
  if (opening >= MAX_WAITING) return { state: "refused", reason: "busy", message: BUSY };
  opening++;
  try {
    const id = await readLink(link, site);
    request(id);
    return { id, ...status(id) };
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    return { state: "refused", reason: error.reason, message: error.message };
  } finally {
    opening--;
  }
}

/* --- The playlists --- */

const lists = new Map(); // room -> { links, at }, the last thing its bot said

// Marks which copies are in a playlist, and deletes the ones that have been out for long enough
function sweep() {
  const now = Date.now();
  const used = new Set();
  for (const { links, at } of lists.values()) {
    if (now - at < BLIND) for (const link of links) used.add(link);
  }
  for (const [id, copy] of copies) {
    if (used.has(linkOf(copy))) copy.free = null;
    else if (copy.free === null) copy.free = now;
    else if (now - copy.free >= KEEP) remove(id);
  }
}

function tick() {
  sweep();
  for (const [id, job] of jobs) {
    if (job.state === "refused" && Date.now() - job.at > 60 * 1000) jobs.delete(id);
  }
  // Fly starts it again with the next request, so an empty server costs almost nothing
  if (!copies.size && ![...jobs.values()].some(isBusy) && Date.now() - lastUse > IDLE) {
    console.log("nothing to do, stopping");
    process.exit(0);
  }
}

/* --- Requests --- */

function sendFile(req, res, token) {
  // Only when it is opened as a page, not by a video player or CyTube. Also for deleted copies.
  if (req.headers["sec-fetch-dest"] === "document" && token.length > 32) {
    res.writeHead(302, {
      Location: pageOf(token.slice(0, -33)),
      "Cache-Control": "no-store", Vary: "Sec-Fetch-Dest",
    });
    return res.end();
  }
  const copy = [...copies.values()].find((c) => c.token === token);
  if (!copy) return answer(res, 404, { error: "This copy has been deleted" });
  const headers = {
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "private, max-age=600",
    "X-Robots-Tag": "noindex",
    Vary: "Sec-Fetch-Dest",
  };
  const fd = fs.openSync(fileOf(copy));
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
    if (text.length > 20000) return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function handle(req, res) {
  const { pathname } = new URL(req.url, "http://localhost");
  const file = /^\/v\/((?:([\w.-]+)-)?[0-9a-f]{32})\.mp4$/.exec(pathname);
  if (file && (!file[2] || isID(file[2])) && (req.method === "GET" || req.method === "HEAD")) {
    return sendFile(req, res, file[1]);
  }
  if (req.method === "OPTIONS") return answer(res, 200, {});
  if (req.method === "POST" && pathname === "/playlist") {
    if (!BOT_KEY || req.headers.authorization !== `Bearer ${BOT_KEY}`) {
      return answer(res, 403, { error: "Only for the bots" });
    }
    const { room, links } = (await readBody(req)) ?? {};
    if (typeof room !== "string" || !Array.isArray(links)) return answer(res, 400, { error: "Bad list" });
    console.log(`${room}: ${links.length} in the playlist`);
    lists.set(room, { links, at: Date.now() });
    sweep();
    return answer(res, 200, {});
  }
  if (!pathname.startsWith("/prepare")) return answer(res, 404, { error: "Not found" });
  if (req.headers.origin !== ROOM_ORIGIN) return answer(res, 403, { error: "Only for the room" });
  if (req.method === "POST" && pathname === "/prepare") {
    const body = (await readBody(req)) ?? {};
    for (const [key, site] of Object.entries(SITES)) {
      if (typeof body[key] !== "string") continue;
      lastUse = Date.now();
      return answer(res, 200, await requestLink(body[key], site));
    }
    const { id } = body;
    if (typeof id !== "string" || !isID(id)) return answer(res, 400, { error: "Bad video ID" });
    lastUse = Date.now();
    request(id);
    return answer(res, 200, status(id));
  }
  const id = pathname.slice("/prepare/".length);
  if (req.method === "GET" && isID(id)) return answer(res, 200, status(id));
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
