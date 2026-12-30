/*
 * Adds YouTube videos that are age-restricted, or blocked in a major region (REGIONS), as
 * temporary raw copies with the same title. The copies come from services/restricted/server.js.
 *
 * Adding one: CyTube refuses age-restricted videos, because YouTube doesn't let them play on other
 * sites. When it does, this asks the service for a copy, and adds it once it is ready, in the place
 * that was chosen. Until then CyTube's progress bar fills up. CyTube adds region-blocked videos with
 * a warning, so there the copy takes the video's place, unless that one is already playing or gone.
 * Chat only says once that the video was added. This page has to stay open meanwhile.
 *
 * Copies look like YouTube videos with a purple icon, from the RESTRICTED VIDEOS section of
 * room.css. Everywhere the room shows their link, it is the one of the original YouTube video. For
 * people without this file, the service sends anyone who opens a copy's own link there too.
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
  // Only rooms whose bot has bot-restricted.cjs. In others, copies would be deleted after 10 minutes.
  if (["roitest2", "v4c"].indexOf(CHANNEL.name.toLowerCase()) < 0) return;
  window.RoomRestricted = true;

  var SERVICE = "https://roitest2-videos-4d8b8c.fly.dev";
  var MIN_RANK = 2; // moderator
  var REGIONS = ["US", "CA", "GB", "AU", "DE", "JP", "RU"]; // the service has the same ones
  var ASK_EVERY = 1000; // ms, until the copy is ready
  var ANSWER_TIME = 30000; // ms, because the server may have to start first
  var MISSES = 5; // answers in a row that can fail before giving up
  var ADD_TIME = 5000; // ms after the warning in which the video shows up in the playlist
  var REFUSED = /^Cannot add age.restricted videos/i;
  var BLOCKED = /^Video is blocked in the following countries: (.*)/i;
  var queue = document.getElementById("queue");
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

  var asked = {}; // YouTube ID -> the place that was chosen for it
  var busy = {}; // YouTube IDs that are waiting for a copy
  var blocked = {}; // YouTube ID -> its number in the playlist, or 0 until it is there
  var replaces = {}; // link of a copy -> number of the playlist item that it replaces
  var moving = {}; // number of a copy -> number of the playlist item that it replaces

  // CyTube's answers don't say where the video should go
  var send = socket.emit;
  socket.emit = function (name, video) {
    if (name === "queue" && video && video.type === "yt") {
      asked[video.id] = video.pos;
    }
    return send.apply(socket, arguments);
  };

  var refuse = Callbacks.queueFail;
  Callbacks.queueFail = function (data) {
    if (!data || !(data.id in asked) || !REFUSED.test(data.msg) || !isAllowed()) {
      return refuse.apply(this, arguments);
    }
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
    if (!id || !major || !isAllowed() || !hasPermission("playlistmove") ||
        !hasPermission("playlistdelete")) {
      return warn.apply(this, arguments);
    }
    blocked[id] = 0;
    setTimeout(function () { if (blocked[id] === 0) delete blocked[id]; }, ADD_TIME);
    getCopy(id, function () {
      delete blocked[id];
      stopQueueSpinner({ id: id });
      warn.call(Callbacks, data);
    });
  };

  // failed(reason, message) runs if there is no copy, without a reason if the service didn't answer
  function getCopy(id, failed) {
    if (busy[id]) return;
    busy[id] = true;
    var misses = 0;
    start();

    function start() { ask("POST", "/prepare", { id: id }).then(next, missed); }

    function later() {
      setTimeout(function () { ask("GET", "/prepare/" + id).then(next, missed); }, ASK_EVERY);
    }

    function missed() {
      if (++misses < MISSES) return later();
      delete busy[id];
      failed();
    }

    function next(answer) {
      // It doesn't know the video anymore after a restart
      if (answer.state === "none" && ++misses < MISSES) return start();
      if (answer.state === "checking" || answer.state === "processing") {
        misses = 0;
        // Checking the video comes first, and joining the picture and sound last
        showProgress(id, answer.state === "checking" ? 5 : 10 + 0.85 * (answer.percent || 0));
        return later();
      }
      delete busy[id];
      if (answer.state === "ready") add(id, answer);
      else failed(answer.reason || "server", answer.message || "Try again.");
    }
  }

  // Fills CyTube's striped bar from the left. It stays until the copy is in the playlist. There is
  // only one bar, so with several videos it is for the one that was first.
  function showProgress(id, percent) {
    startQueueSpinner({ id: id, type: "yt" }); // does nothing if there is a bar
    var progress = $("#queueprogress");
    if (progress.data("queue-id") !== id) return;
    var bar = progress.children(".progress-bar");
    if (!progress.data("v4c-filling")) {
      progress.data("v4c-filling", true);
      // It starts full, and would slowly shrink
      bar.css({ transition: "none", width: 0 });
      bar[0].offsetWidth; // applies that before the line below
      bar.css("transition", "");
    }
    bar.css("width", percent + "%").attr("aria-valuenow", Math.round(percent));
  }

  function add(id, copy) {
    if (id in blocked) {
      var uid = blocked[id];
      delete blocked[id];
      if (!canReplace(uid)) return stopQueueSpinner({ id: id });
      replaces[copy.url] = uid;
    }
    var progress = $("#queueprogress");
    if (progress.data("queue-id") === id) {
      showProgress(id, 100);
      progress.data("queue-id", copy.url);
    }
    // Always temporary, so that it leaves the playlist after it plays, and CyTube doesn't keep its
    // link in the room's library
    socket.emit("queue", {
      id: copy.url, type: "fi", title: copy.title, pos: asked[id], temp: true
    });
  }

  function canReplace(uid) {
    var item = $(queue).children(".pluid-" + uid);
    return item.length > 0 && !item.hasClass("queue_active");
  }

  // Puts a copy that was just added in the place of the YouTube video. CyTube loses a video for good,
  // but keeps counting it, if it is moved behind one that is gone. So the YouTube video is only
  // deleted once CyTube says that the move is done, and there is no move if they are side by side.
  function replace(copy, after, uid) {
    if (!canReplace(uid)) return socket.emit("delete", copy);
    var before = $(queue).children(".pluid-" + uid).prevAll(".queue_entry").not(".pluid-" + copy);
    if (after === uid || after === (before.length ? before.first().data("uid") : "prepend")) {
      return socket.emit("delete", uid);
    }
    moving[copy] = uid;
    socket.emit("moveMedia", { from: copy, after: uid });
  }

  socket.on("moveVideo", function (data) {
    if (!(data.from in moving)) return;
    var uid = moving[data.from];
    delete moving[data.from];
    if (data.after === uid) socket.emit("delete", uid);
  });

  socket.on("queue", function (data) {
    var media = data.item.media;
    if (data.item.queueby !== CLIENT.name) return;
    if (media.type === "yt" && blocked[media.id] === 0) blocked[media.id] = data.item.uid;
    if (replaces[media.id]) {
      var uid = replaces[media.id];
      delete replaces[media.id];
      replace(data.item.uid, data.after, uid);
    }
  });

  // On everyone's page. The v4c script already said in chat that the YouTube video was added, and
  // has just said it again for the copy that takes its place.
  socket.on("queue", function (data) {
    var original = originalOf(data.item.media);
    var again = original && $(queue).children(".queue_entry").get().some(function (row) {
      var media = $(row).data("media");
      return media && media.type === "yt" && $(row).data("blame") === data.item.queueby &&
        original.slice(-11) === media.id;
    });
    if (!again) return;
    setTimeout(function () { // in case the v4c script says it after this
      var line = $("#messagebuffer .chat-addvideo").has(".av-title-raw").last();
      if (line.find(".av-queueby").text() === data.item.queueby) line.remove();
    }, 0);
  });

  /* --- Copies in the playlist --- */

  // A copy's link is SERVICE/v/YOUTUBE_ID-TOKEN.mp4
  function originalOf(media) {
    var start = SERVICE + "/v/";
    var id = media && String(media.id).indexOf(start) === 0 &&
      /^([\w-]{11})-[0-9a-f]{32}\.mp4$/.exec(media.id.slice(start.length));
    return id ? "https://www.youtube.com/watch?v=" + id[1] : null;
  }

  // CyTube and the v4c script use this for the titles, "Retrieve playlist links" and recent videos
  var format = window.formatURL;
  window.formatURL = function (media) {
    return originalOf(media) || format.apply(this, arguments);
  };

  function draw() {
    $(queue).children(".queue_entry").each(function () {
      var media = $(this).data("media");
      if (media && String(media.id).indexOf(SERVICE + "/v/") === 0) {
        $(this).addClass("v4c-copy source-yt").removeClass("raw-video");
        // For the ones that were there before this file loaded
        $(this).children(".qe_title").attr("href", formatURL(media));
      }
    });
  }

  // The list changes after a short animation, and is filled again when it is reloaded
  new MutationObserver(draw).observe(queue, { childList: true });

  // The v4c script gives new items the look of raw videos half a second later
  new MutationObserver(function (changes) {
    changes.forEach(function (change) {
      if (change.target.matches(".v4c-copy.raw-video")) change.target.classList.remove("raw-video");
    });
  }).observe(queue, { subtree: true, attributes: true, attributeFilter: ["class"] });
  draw();
})();
