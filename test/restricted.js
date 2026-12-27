/*
 * Adds YouTube videos that are age-restricted, or blocked in a major region (REGIONS), as
 * temporary raw copies with the same title. The copies come from services/restricted/server.js.
 *
 * Adding one: CyTube refuses age-restricted videos, because YouTube doesn't let them play on other
 * sites. When it does, this asks the service for a copy. Its link is ready after a few seconds,
 * before the video itself, so it goes in the playlist right away, in the place that was chosen.
 * CyTube adds region-blocked videos with a warning, so there the copy takes the video's place.
 *
 * While it downloads: everyone who runs this file sees the title half see-through with a clock,
 * from the VIDEOS STILL PROCESSING section of room.css. If its turn comes before it is ready, the
 * next video that is ready plays, and it goes right after that one. If there is no other video,
 * it stays on, black, and starts over once it is ready. If the download fails, it is removed.
 *
 * CyTube only takes those changes from people who are allowed to make them, so the page of one
 * moderator in the room makes them. If that page doesn't, the next moderator's does a moment
 * later. Without any moderator there, a video that isn't ready shows black until it is.
 *
 * Only for moderators and up, who also need to be allowed to add raw videos. For everyone else
 * CyTube does what it always did. This is only checked here, because the service can't tell who
 * is asking.
 *
 * Age-restricted videos longer than 2 hours get CyTube's usual warning, changed to say so. If a
 * region-blocked video can't be copied, such as when it is too long or also blocked in the US,
 * where the service runs, the YouTube video stays, with CyTube's warning. CyTube only warns about
 * videos with a list of blocked countries. It says nothing about ones with a list of the only
 * countries that are allowed, so those are added as usual.
 *
 * To turn this off, delete the line in room.js that loads this file.
 */
(function () {
  if (window.RoomRestricted) return;
  // Only the test room. The service only watches that room's playlist, and would delete copies
  // that are used in another one.
  if (CHANNEL.name.toLowerCase() !== "roitest2") return;
  window.RoomRestricted = true;

  var SERVICE = "https://roitest2-videos-4d8b8c.fly.dev";
  var MIN_RANK = 2; // moderator
  var REGIONS = ["US", "CA", "GB", "AU", "DE", "JP"]; // the same as in the service
  var ASK_EVERY = 1000; // ms, until the link is ready
  var LOOK_EVERY = 3000; // ms, while a video in the playlist is processing
  var ANSWER_TIME = 30000; // ms, because the server may have to start first
  var MISSES = 5; // answers in a row that can fail before giving up
  var TURN = 1500; // ms that each moderator's page gets before the next one's steps in
  var ADD_TIME = 5000; // ms after the warning in which the video shows up in the playlist
  var REFUSED = /^Cannot add age.restricted videos/i;
  var BLOCKED = /^Video is blocked in the following countries: (.*)/i;
  var TOO_LONG = "Cannot add age restricted videos longer than 2 hours.";

  function isAllowed() {
    return CLIENT.rank >= MIN_RANK && hasPermission("playlistaddrawfile");
  }

  function ask(method, path, body) {
    var stop = new AbortController();
    var timer = setTimeout(function () { stop.abort(); }, ANSWER_TIME);
    return fetch(SERVICE + path, {
      method: method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body && JSON.stringify(body),
      signal: stop.signal
    }).then(function (response) {
      if (!response.ok) throw new Error("restricted videos: " + response.status);
      return response.json();
    }).finally(function () { clearTimeout(timer); });
  }

  /* --- Adding a video --- */

  var asked = {}; // YouTube ID -> how it was added
  var busy = {}; // YouTube IDs that are waiting for a link
  var blocked = {}; // YouTube ID -> its number in the playlist, or 0 until it is there
  var mine = {}; // token -> true for copies that were added from this page
  var replaces = {}; // link of a copy -> number of the playlist item that it replaces

  // CyTube's answers don't say where the video should go
  var send = socket.emit;
  socket.emit = function (name, video) {
    if (name === "queue" && video && video.type === "yt") {
      asked[video.id] = { pos: video.pos, temp: video.temp };
    }
    return send.apply(socket, arguments);
  };

  var refuse = Callbacks.queueFail;
  Callbacks.queueFail = function (data) {
    if (!data || !asked[data.id] || !REFUSED.test(data.msg) || !isAllowed()) {
      return refuse.apply(this, arguments);
    }
    // CyTube's progress bar stays until the copy is in the playlist
    getCopy(data.id, function (reason, message) {
      refuse.call(Callbacks, {
        id: data.id,
        link: data.link,
        msg: !reason ? data.msg : reason === "long" ? TOO_LONG
          : "Could not add this age restricted video. " + message
      });
    });
  };

  // This comes just before the video is added, and has its link but not its ID
  var warn = Callbacks.queueWarn;
  Callbacks.queueWarn = function (data) {
    var countries = data && BLOCKED.exec(data.msg);
    var id = countries && Object.keys(asked).find(function (key) {
      return String(data.link).indexOf(key) >= 0;
    });
    var major = countries && countries[1].split(/[\s,]+/).some(function (country) {
      return REGIONS.indexOf(country) >= 0;
    });
    if (!id || !major || !isAllowed() || !hasPermission("playlistdelete")) {
      return warn.apply(this, arguments);
    }
    blocked[id] = 0;
    setTimeout(function () { if (blocked[id] === 0) delete blocked[id]; }, ADD_TIME);
    getCopy(id, function () {
      delete blocked[id];
      warn.call(Callbacks, data);
    });
  };

  // failed(reason, message) runs if there is no copy, without a reason if the service didn't answer
  function getCopy(id, failed) {
    if (busy[id]) return;
    busy[id] = true;
    var misses = 0;
    ask("POST", "/prepare", { id: id }).then(next, missed);

    function later() {
      setTimeout(function () { ask("GET", "/prepare/" + id).then(next, missed); }, ASK_EVERY);
    }

    function missed() {
      if (++misses < MISSES) return later();
      delete busy[id];
      failed();
    }

    function next(answer) {
      misses = 0;
      if (answer.state === "checking") return later();
      delete busy[id];
      if (answer.state === "processing" || answer.state === "ready") add(id, answer);
      else failed(answer.reason || "server", answer.message || "Try again.");
    }
  }

  function add(id, copy) {
    mine[tokenOf(copy.url)] = true;
    if (copy.state === "processing") states[tokenOf(copy.url)] = { state: "processing" };
    if (blocked[id]) replaces[copy.url] = blocked[id];
    delete blocked[id];
    var progress = $("#queueprogress");
    if (progress.data("queue-id") === id) progress.data("queue-id", copy.url);
    socket.emit("queue", {
      id: copy.url, type: "fi", title: copy.title, pos: asked[id].pos, temp: asked[id].temp
    });
  }

  socket.on("queue", function (data) {
    var media = data.item.media;
    if (data.item.queueby !== CLIENT.name) return;
    if (media.type === "yt" && blocked[media.id] === 0) blocked[media.id] = data.item.uid;
    if (replaces[media.id]) {
      socket.emit("delete", replaces[media.id]);
      delete replaces[media.id];
    }
  });

  /* --- Videos in the playlist --- */

  var queue = document.getElementById("queue");
  var states = {}; // token -> what the service said last, or { state: "ready" }
  var looking = false;
  var lookTimer = 0;
  var turns = {}; // changes that are waiting for this page's turn
  var played = 0; // when a video last started

  function tokenOf(link) {
    var start = SERVICE + "/v/";
    return typeof link === "string" && link.indexOf(start) === 0
      ? link.slice(start.length).replace(".mp4", "") : "";
  }

  function rows() {
    return $(queue).children(".queue_entry").get().map(function (li) {
      var row = $(li);
      return {
        li: row, uid: row.data("uid"), temp: row.data("temp"),
        token: tokenOf((row.data("media") || {}).id)
      };
    });
  }

  function stateOf(row) { return row.token ? (states[row.token] || {}).state : "ready"; }

  function rowOf(uid) {
    return rows().find(function (row) { return row.uid === uid; });
  }

  function draw() {
    var waiting = false;
    rows().forEach(function (row) {
      var state = stateOf(row);
      if (state !== "ready") waiting = true;
      var on = state === "processing";
      row.li.toggleClass("v4c-processing", on);
      if (row.token) {
        var percent = on && states[row.token].percent;
        row.li.children(".qe_title").attr("title", on ? "Processing" + (percent ? ": " + percent + "%" : "") : null);
      }
      if (state === "failed") inTurn("remove " + row.uid, isFailed, removeFailed, row.uid);
    });
    if (isStuck(PL_CURRENT)) inTurn("skip " + PL_CURRENT, isStuck, skip, PL_CURRENT);
    clearTimeout(lookTimer);
    if (waiting) lookTimer = setTimeout(look, LOOK_EVERY);
  }

  // Asks about them until they are all ready. The service leaves out the ones that are.
  function look() {
    clearTimeout(lookTimer);
    var tokens = rows().map(function (row) { return row.token; }).filter(function (token) {
      return token && (states[token] || {}).state !== "ready";
    });
    if (looking || !tokens.length) return;
    looking = true;
    ask("GET", "/processing").then(function (list) {
      tokens.forEach(function (token) {
        var before = (states[token] || {}).state;
        states[token] = list[token] || { state: "ready" };
        var row = rowOf(PL_CURRENT);
        if (before === "processing" && !list[token] && row && row.token === token) onReadyNow(row.uid);
      });
    }).catch(function () {}).then(function () {
      looking = false;
      draw();
    });
  }

  /* --- Changes that one moderator's page makes for everyone --- */

  function moderators() {
    return $("#userlist .userlist_item").get().filter(function (item) {
      return $(item).data("rank") >= MIN_RANK &&
        (CHANNEL.bots || []).concat("Gregore").indexOf($(item).data("name")) < 0;
    }).map(function (item) { return $(item).data("name"); }).sort();
  }

  // Runs change(uid) when this page's turn comes, if check(uid) still holds by then
  function inTurn(name, check, change, uid) {
    if (turns[name] || CLIENT.rank < MIN_RANK) return;
    var place = Math.max(0, moderators().indexOf(CLIENT.name));
    turns[name] = true;
    setTimeout(function () {
      delete turns[name];
      if (check(uid)) change(uid);
    }, place * TURN);
  }

  function isFailed(uid) {
    var row = rowOf(uid);
    return !!row && stateOf(row) === "failed";
  }

  function removeFailed(uid) { socket.emit("delete", uid); }

  // The next video after it that is ready, going around like CyTube does at the end of the list
  function nextReady(uid) {
    var all = rows();
    var place = all.findIndex(function (row) { return row.uid === uid; });
    if (place < 0) return null;
    return all.slice(place + 1).concat(all.slice(0, place)).find(function (row) {
      return stateOf(row) === "ready";
    });
  }

  function isStuck(uid) {
    var row = rowOf(uid);
    return !!row && uid === PL_CURRENT && stateOf(row) === "processing" && !!nextReady(uid);
  }

  function skip(uid) {
    if (!["playlistjump", "playlistmove"].every(hasPermission)) return;
    var row = rowOf(uid);
    var next = nextReady(uid);
    // CyTube deletes a temporary item when something else plays
    if (row.temp && !hasPermission("settemp")) return;
    if (row.temp) socket.emit("setTemp", { uid: uid, temp: false });
    socket.emit("jumpTo", next.uid);
    socket.emit("moveMedia", { from: uid, after: next.uid });
    if (row.temp) socket.emit("setTemp", { uid: uid, temp: true });
  }

  // It was on as a black picture, so it starts over for everyone, from the start
  function onReadyNow(uid) {
    var since = played;
    function isBlack() { return uid === PL_CURRENT && played === since; }
    inTurn("restart " + uid, isBlack, function () { socket.emit("jumpTo", uid); }, uid);
    // Without a moderator, this page only loads the real video for itself
    setTimeout(function () { if (isBlack()) $("#mediarefresh").trigger("click"); }, 4 * TURN);
  }

  /* --- */

  // The page that added it says why it is gone
  socket.on("delete", function (data) {
    var row = rowOf(data.uid);
    if (!row || stateOf(row) !== "failed" || !mine[row.token]) return;
    delete mine[row.token];
    refuse.call(Callbacks, {
      link: null,
      msg: "Removed \u201c" + $("<i>").text(row.li.children(".qe_title").text()).html() +
        "\u201d. " + states[row.token].message
    });
  });

  socket.on("changeMedia", function () { played = Date.now(); });
  // After CyTube's own code for it
  socket.on("setCurrent", function () { setTimeout(draw, 0); });
  // The list changes after a short animation, and is filled again when it is reloaded
  new MutationObserver(function () {
    draw();
    look();
  }).observe(queue, { childList: true });
  draw();
  look();
})();
