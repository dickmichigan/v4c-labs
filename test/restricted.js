/*
 * Adds age-restricted YouTube videos, which CyTube refuses because YouTube doesn't let them play
 * on other sites. When CyTube refuses one, this asks the service in services/restricted/server.js
 * for a temporary copy, shows how far along it is, and then adds the copy as a raw video with
 * the same title, in the place that was chosen. A copy that still exists is added right away.
 *
 * Only for moderators and up, who also need to be allowed to add raw videos. For everyone else
 * the video is refused as before. This is only checked here, because the service can't tell who
 * is asking. Videos longer than 2 hours get CyTube's usual warning, changed to say so.
 *
 * The video is added by the viewer's own page, so it isn't added if they leave before it is
 * ready, or close the message. To turn this off, delete the line in room.js that loads this file.
 */
(function () {
  if (window.RoomRestricted) return;
  // Only the test room. The service only watches that room's playlist, and would delete copies
  // that are used in another one.
  if (CHANNEL.name.toLowerCase() !== "roitest2") return;
  window.RoomRestricted = true;

  var MIN_RANK = 2; // moderator
  var SERVICE = "https://roitest2-videos-4d8b8c.fly.dev";
  var CHECK_EVERY = 2000; // ms
  var ANSWER_TIME = 30000; // ms, because the server may have to start first
  var MISSES = 5; // checks in a row that can fail before giving up
  var REFUSED = /^Cannot add age.restricted videos/i;
  var TOO_LONG = "Cannot add age restricted videos longer than 2 hours.";

  var asked = {}; // video ID -> how it was added
  var busy = {}; // video IDs being prepared

  // CyTube's refusal doesn't say where the video should have gone
  var send = socket.emit;
  socket.emit = function (name, video) {
    if (name === "queue" && video && video.type === "yt") {
      asked[video.id] = { pos: video.pos, temp: video.temp };
    }
    return send.apply(socket, arguments);
  };

  function isAllowed() {
    return CLIENT.rank >= MIN_RANK && hasPermission("playlistaddrawfile");
  }

  var refuse = Callbacks.queueFail;
  Callbacks.queueFail = function (data) {
    var video = data && asked[data.id];
    if (!video || !REFUSED.test(data.msg) || !isAllowed()) {
      return refuse.apply(this, arguments);
    }
    stopQueueSpinner(data);
    if (!busy[data.id]) prepare(data, video);
  };

  function prepare(data, video) {
    var id = data.id;
    var misses = 0;
    var timer = 0;
    var notice = makeAlert("Age restricted video", "", "alert-info").addClass("linewrap");
    var text = $("<span>").appendTo(notice.find(".alert"));
    busy[id] = true;
    show("Preparing it for the room.");
    notice.prependTo("#queuefail");
    notice.find(".close").on("click", finish); // closing it cancels adding the video
    ask("POST", "/prepare", { id: id }).then(next, missed);

    function show(message) { text.text(message + " Keep this page open."); }

    function finish() {
      clearTimeout(timer);
      delete busy[id];
    }

    function fail(message) {
      if (!busy[id]) return;
      finish();
      notice.remove();
      refuse.call(Callbacks, { id: id, link: data.link, msg: message });
    }

    function later() {
      timer = setTimeout(function () {
        ask("GET", "/prepare/" + id).then(next, missed);
      }, CHECK_EVERY);
    }

    function missed() {
      if (!busy[id]) return;
      if (++misses < MISSES) later();
      else fail(data.msg);
    }

    function next(answer) {
      if (!busy[id]) return;
      misses = 0;
      if (answer.state === "ready") {
        finish();
        notice.remove();
        socket.emit("queue", {
          id: answer.url, type: "fi", title: answer.title, pos: video.pos, temp: video.temp
        });
      } else if (answer.state === "refused") {
        fail(answer.reason === "long" ? TOO_LONG
          : "Could not add this age restricted video. " + answer.message);
      } else if (answer.state === "none") { // the server restarted
        fail("Could not add this age restricted video. Try again.");
      } else {
        var name = answer.title ? "\u201c" + answer.title + "\u201d" : "it";
        show("Preparing " + name + " for the room" +
          (answer.percent ? ": " + answer.percent + "%." : "."));
        later();
      }
    }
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
})();
