"use strict";

/*
  Keeps restricted videos from playing before their copy is ready. For the roitest2 bot only. It
  goes in the bot as lib/restricted.js, and this line at the end of its socket handlers, in
  lib/eventhandlers.js, starts it:

    require("./restricted").watch({ on: (e, f) => socket.on(e, f), send: (e, d) => socket.emit(e, d) });

  The copies come from server.js, and test/restricted.js is the part in the room.

  - About 12 seconds before one's turn, the next video that is ready moves in front of it.
  - If its turn comes sooner, such as after a skip, that video plays and the other one goes right
    after it. CyTube deletes temporary videos that stop playing, so then the bot adds it again.
  - If there is no other video, it stays on, black, and starts over once it is ready.
  - If the download failed, it is removed.

  It only acts on the copies' own links, and on the video that goes in front of one. It never chats.
  To turn it off, delete that line and restart the bot.
*/

const SERVICE = "https://roitest2-videos-4d8b8c.fly.dev";
const ORIGIN = "https://cytu.be";
const BEFORE = 12; // seconds before the end of a video. CyTube says every 5 where it is
const LOOK_EVERY = 2000; // ms, only while a copy in the playlist isn't ready
const ONCE = 5000; // ms before asking CyTube for the same change again

let stopLast = () => {};

// "on" listens to CyTube's events and "send" sends one. The bot can call this again with a new
// connection, if CyTube moves the room to another server. That stops the one before it.
function watch({ on, send, service = SERVICE, origin = ORIGIN, lookEvery = LOOK_EVERY }) {
  stopLast();
  let stopped = false;
  const listen = (event, handle) => on(event, (data) => { if (!stopped) handle(data); });

  let playlist = [];
  let current = null; // number of the item that is playing
  let length = 0; // seconds
  let left = Infinity; // seconds
  const states = new Map(); // link -> "processing", "ready" or "failed"
  const sent = new Map(); // what was just asked for
  const returning = new Map(); // link that is being added again -> the item it goes after

  const find = (uid) => playlist.find((item) => item.uid === uid);
  const isCopy = (item) => String(item.media.id).startsWith(`${service}/v/`);
  const stateOf = (item) => (isCopy(item) ? states.get(item.media.id) : "ready");

  // "after" is another item's number, "prepend" or "append"
  function insert(item, after) {
    const place = playlist.findIndex((other) => other.uid === after);
    if (after === "prepend") playlist.unshift(item);
    else if (place < 0) playlist.push(item);
    else playlist.splice(place + 1, 0, item);
  }

  function once(name) {
    const now = Date.now();
    for (const [key, time] of sent) if (now - time >= ONCE) sent.delete(key);
    if (sent.has(name)) return false;
    sent.set(name, now);
    return true;
  }

  // The next one after it that is ready, going around like CyTube does at the end of the list
  function nextReady(item) {
    const place = playlist.indexOf(item);
    return [...playlist.slice(place + 1), ...playlist.slice(0, place)]
      .find((other) => stateOf(other) === "ready");
  }

  function check() {
    if (stopped) return;
    for (const item of playlist) {
      if (stateOf(item) === "failed" && once(`delete ${item.uid}`)) send("delete", item.uid);
    }
    const playing = find(current);
    if (!playing) return;
    if (stateOf(playing) === "processing") {
      const ready = nextReady(playing);
      if (ready && once(`skip ${playing.uid}`)) skip(playing, ready);
      return;
    }
    const next = playlist[playlist.indexOf(playing) + 1];
    if (left > BEFORE || !next || stateOf(next) !== "processing") return;
    const ready = nextReady(next);
    if (ready && ready !== playing && once(`move ${ready.uid}`)) {
      send("moveMedia", { from: ready.uid, after: playing.uid });
    }
  }

  function skip(item, ready) {
    // First to right after this one, so that others that aren't ready stay behind it
    send("moveMedia", { from: ready.uid, after: item.uid });
    send("jumpTo", ready.uid);
    if (item.temp) { // the jump deletes it
      returning.set(item.media.id, ready.uid);
      const { id, title } = item.media;
      send("queue", { id, type: "fi", title, pos: "end", temp: true });
    } else {
      send("moveMedia", { from: item.uid, after: ready.uid });
    }
  }

  let looking = false;
  async function look() {
    const waiting = playlist.filter((item) => isCopy(item) && states.get(item.media.id) !== "ready");
    if (looking || !waiting.length) return;
    looking = true;
    try {
      const response = await fetch(`${service}/processing`, {
        headers: { Origin: origin }, signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error(`status ${response.status}`);
      const list = await response.json(); // only the ones that aren't ready
      if (stopped) return;
      for (const { media: { id } } of waiting) {
        const before = states.get(id);
        const token = id.slice(`${service}/v/`.length).replace(".mp4", "");
        states.set(id, list[token] ? list[token].state : "ready");
        const wasBlack = before === "processing" && !list[token];
        if (wasBlack && find(current)?.media.id === id) send("jumpTo", current);
      }
    } catch (error) {
      console.error(`[restricted] could not ask the video server: ${error.message}`);
    }
    looking = false;
    check();
  }

  listen("playlist", (items) => {
    playlist = items.slice();
    look();
    check();
  });
  listen("queue", ({ item, after }) => {
    insert(item, after);
    const target = returning.get(item.media.id);
    if (target !== undefined) {
      returning.delete(item.media.id);
      send("moveMedia", { from: item.uid, after: target });
    }
    look();
    check();
  });
  listen("delete", ({ uid }) => {
    playlist = playlist.filter((item) => item.uid !== uid);
    check();
  });
  listen("moveVideo", ({ from, after }) => {
    const item = find(from);
    if (!item) return;
    playlist = playlist.filter((other) => other !== item);
    insert(item, after);
    check();
  });
  listen("setTemp", ({ uid, temp }) => {
    const item = find(uid);
    if (item) item.temp = temp;
  });
  listen("setCurrent", (uid) => {
    current = uid;
    left = Infinity;
    check();
  });
  listen("changeMedia", ({ seconds }) => {
    length = seconds;
    left = length || Infinity;
  });
  listen("mediaUpdate", ({ currentTime }) => {
    left = length ? length - currentTime : Infinity;
    check();
  });

  const timer = setInterval(look, lookEvery);
  stopLast = () => {
    stopped = true;
    clearInterval(timer);
  };
}

module.exports = { watch };
