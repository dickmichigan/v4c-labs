/*
 * Puts a stand-in link in the playlist for long raw videos, in place of the real one. It sends
 * viewers on to the real video, and stops working 6 hours after the video starts playing, or
 * after 24 hours if it never plays. The service keeps the time, so it doesn't matter which viewers
 * have this script.
 *
 * It covers raw files and custom videos (.json info files) longer than 1 hour, and ones whose
 * length can't be read. links.js hides links from 10 minutes, which is a separate limit. The
 * real link goes to the service in supabase/functions/go/index.ts before the video is added, so
 * CyTube never gets it. If the service can't be reached, the video isn't added, and a message
 * says why.
 *
 * Not covered:
 *   - videos added by someone without this script, such as before allowing the room's JavaScript
 *   - copies of restricted videos (restricted.js), whose links are already temporary
 *   - live streams and other .m3u8 links, which can't be opened through a stand-in
 *   - anything that opens a stand-in while it works, which then learns the real link
 *
 * Once a stand-in has expired, adding the video again from the library or recent videos won't
 * work. It has to be added from its original link. To turn this off, delete the line in room.js
 * that loads this file. Videos that were already added keep their stand-ins.
 */
(function () {
  if (window.RoomExpire) return;
  // In v4c, only people using ?labs load this, so only the videos that they add get stand-ins
  if (["roitest2", "v4c"].indexOf(CHANNEL.name.toLowerCase()) < 0) return;
  window.RoomExpire = true;

  var SERVICE = "https://fpwzedjhwlpdnjwottwm.supabase.co/functions/v1/go";
  var COPIES = "https://roitest2-videos-4d8b8c.fly.dev/v/"; // the same as in restricted.js
  var LONG = 60 * 60; // seconds, the same limit as in the service
  var LENGTH_TIME = 8000; // ms to wait for a video's length
  var SERVICE_TIME = 20000; // ms

  var send = socket.emit;
  var waiting = 0;
  var last = Promise.resolve();

  function isCovered(video) {
    return video && (video.type === "fi" || video.type === "cm") &&
      typeof video.id === "string" && video.id.indexOf(SERVICE + "/") !== 0 &&
      video.id.indexOf(COPIES) !== 0;
  }

  // Every way of adding a video goes through here: the box, the library and recent videos
  socket.emit = function (name, video) {
    if (name !== "queue" || (!waiting && !isCovered(video))) return send.apply(socket, arguments);
    var args = Array.prototype.slice.call(arguments);
    waiting++;
    // One at a time, so that several videos stay in order
    last = last.then(function () {
      return isCovered(video) ? standIn(video) : video;
    }).then(function (ready) {
      args[1] = ready;
      send.apply(socket, args);
    }).catch(function (e) {
      Callbacks.queueFail({ id: video.id, link: video.id, msg: "Not added. " + e.message });
    }).then(function () { waiting--; });
    return socket;
  };

  function standIn(video) {
    return (video.type === "fi" ? isShort(video.id) : Promise.resolve(false)).then(function (short) {
      return short ? null : ask(video);
    }).then(function (url) {
      if (!url) return video;
      // CyTube's progress bar goes away when a video with this link is added
      var progress = $("#queueprogress");
      if (progress.data("queue-id") === video.id) progress.data("queue-id", url);
      var added = Object.assign({}, video, { id: url });
      if (video.type === "fi" && !(video.title && video.title.trim())) added.title = fileName(video.id);
      return added;
    });
  }

  // The v4c script uses the file name as the title when there is none. It may only see the
  // stand-in, whose name is random, so this does the same with the real link first.
  function fileName(link) {
    var name = new URL(link).pathname.split("/").pop();
    try { name = decodeURIComponent(name); } catch (e) {}
    return name.replace(/(.)\.[^.]*$/, "$1");
  }

  // Reads the length from the start of the file. Unknown lengths count as long.
  function isShort(link) {
    return new Promise(function (resolve) {
      var probe = document.createElement("video");
      var timer = setTimeout(done, LENGTH_TIME);
      function done() {
        clearTimeout(timer);
        probe.onloadedmetadata = probe.onerror = null;
        var short = probe.duration > 0 && probe.duration <= LONG;
        probe.removeAttribute("src");
        probe.load(); // stops the download
        resolve(short);
      }
      probe.preload = "metadata";
      probe.muted = true;
      probe.onloadedmetadata = probe.onerror = done;
      probe.src = link;
    });
  }

  // The stand-in, or null if the service says to use the real link
  function ask(video) {
    var stop = new AbortController();
    var timer = setTimeout(function () { stop.abort(); }, SERVICE_TIME);
    return fetch(SERVICE, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: video.type, url: video.id }),
      signal: stop.signal
    }).catch(function () {
      throw new Error("The temporary link service can't be reached.");
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (body) {
        if (!response.ok) throw new Error(body.error || "The temporary link service had a problem.");
        return body.url || null;
      });
    }).finally(function () { clearTimeout(timer); });
  }
})();
