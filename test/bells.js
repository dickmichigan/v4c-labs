/*
 * A bell on every playlist item. Click it to be pinged when that video starts.
 *
 * The ping is the room's own "Queued Video" one: the sound and volume that the viewer
 * picked there, plus a notice in chat that only they see. A bell pings even if that
 * notice is turned off or has just played, because the viewer asked for this video.
 *
 * Bells are saved in the viewer's browser, so they survive a refresh and nobody else sees
 * them. A bell turns itself off once it has pinged, or when its video leaves the playlist.
 * The video that is playing has no bell, because there is nothing left to wait for.
 *
 * room.css has the matching PLAYLIST BELLS section. To remove the bells, delete the line
 * in room.js that loads this file.
 */
(function () {
  if (window.RoomBells) return;
  window.RoomBells = true;

  var KEY = CHANNEL.name + "_playlist_bells";
  var queue = document.getElementById("queue");
  if (!queue) return;

  // As wide as it is tall, and drawn on whole pixels at 14px so it stays sharp
  var ICON = '<svg viewBox="0 0 14 14" width="14" height="14" fill="currentColor" aria-hidden="true">' +
    '<path d="M7 0C4 0 2 2.2 2 5v2.6C2 8.7 0 9.4 0 10.8 0 11.5.5 12 1.2 12h11.6c.7 0 1.2-.5 1.2-1.2' +
    'C14 9.4 12 8.7 12 7.6V5c0-2.8-2-5-5-5zM5 12.8h4C9 13.5 8.1 14 7 14s-2-.5-2-1.2z"/></svg>';

  // A video's own id, because CyTube renumbers the playlist when the room restarts
  function idOf(media) { return media ? media.type + ":" + media.id : ""; }

  /* --- Saved bells --- */

  // Always read fresh, so that several open tabs agree
  function load() {
    var saved = getOrDefault(KEY, []);
    return Array.isArray(saved) ? saved : [];
  }

  function save(ids) {
    setOpt(KEY, ids);
    drawAll();
  }

  function isOn(id) { return load().indexOf(id) !== -1; }

  function turnOff(id) {
    save(load().filter(function (other) { return other !== id; }));
  }

  /* --- The buttons --- */

  function draw(item, ids) {
    var media = $(item).data("media");
    if (!media) return;
    var bell = item.querySelector(".v4c-bell");
    if (!bell) {
      bell = document.createElement("button");
      bell.type = "button";
      bell.className = "v4c-bell";
      bell.innerHTML = ICON;
      bell.addEventListener("click", function () {
        var id = idOf($(item).data("media"));
        if (isOn(id)) turnOff(id);
        else save(load().concat(id));
      });
      // Before the item's own buttons, so that they share a row
      $(bell).insertAfter($(item).children(".qe_clear"));
    }
    var on = ids.indexOf(idOf(media)) !== -1;
    if (bell.getAttribute("aria-pressed") === String(on)) return; // already drawn that way
    var label = on ? "You'll be pinged when this plays. Click to cancel." : "Ping me when this plays";
    bell.setAttribute("aria-pressed", on);
    bell.setAttribute("aria-label", label);
    bell.title = label;
  }

  function drawAll() {
    var ids = load();
    $(queue).children(".queue_entry").each(function () { draw(this, ids); });
  }

  /* --- The ping --- */

  function ping(media, triesLeft) {
    var room = window[CHANNEL.name];
    var notice = room && room.audioNotice && room.audioNotice.Video;
    if (!notice || !notice.audio || !room.VirtualWhisper) {
      // The v4c script is still loading
      if (triesLeft) setTimeout(function () { ping(media, triesLeft - 1); }, 1000);
      return;
    }
    var playing = notice.audio[0].play();
    if (playing) playing.catch(function () {}); // the browser blocked it, but the notice still shows
    var title = $("<span/>").text(media.title).html();
    room.VirtualWhisper("Video Notification: " + title + " is now playing!");
  }

  function onPlaying(item) {
    var media = item.data("media");
    var id = idOf(media);
    if (!id || !isOn(id)) return;
    turnOff(id);

    // On the viewer's own video, stop the room's own notice from playing on top of this one
    var room = window[CHANNEL.name];
    if (room && room.audioNotice && room.audioNotice.Video && item.data("blame") === CLIENT.name) {
      room.audioNotice.Video.timeSinceLast = Date.now();
    }
    ping(media, 20);
  }

  // Comes just before changeMedia, which sets off the room's own notice
  socket.on("setCurrent", function (uid) { onPlaying($(queue).children(".pluid-" + uid)); });

  /* --- Forgetting videos that have left the playlist --- */

  socket.on("playlist", function (items) {
    if (!items.length) return; // it can be empty for a moment while the room restarts
    var here = items.map(function (item) { return idOf(item.media); });
    var ids = load();
    var kept = ids.filter(function (id) { return here.indexOf(id) !== -1; });
    if (kept.length !== ids.length) save(kept);
  });

  socket.on("delete", function (data) {
    var id = idOf($(queue).children(".pluid-" + data.uid).data("media"));
    if (id && isOn(id)) turnOff(id);
  });

  /* --- Start --- */

  new MutationObserver(drawAll).observe(queue, { childList: true });
  window.addEventListener("storage", function (e) { if (e.key === KEY) drawAll(); });
  drawAll();

  // The video may have started while this page was loading
  onPlaying($(queue).children(".queue_active"));
})();
