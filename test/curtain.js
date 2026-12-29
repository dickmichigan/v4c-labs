/*
 * The two buttons that hide the video: the eye, and a crossed out box to its left.
 *
 *   Eye (Hide Video)     closes the v4c script's curtain over the video, which plays on with sound
 *   Box (Remove Video)   closes the curtain, then takes the player off the page, so that nothing
 *                        more is downloaded. If the curtain is closed already, it does so right away
 *
 * While the video is removed, either button brings it back and opens the curtain. It comes back at
 * the point where the room is, with the volume it had. A button is lit (the class "v4c-on") while
 * what it does is in effect, so both are lit while the video is removed.
 *
 * Both only last for the video that is playing. When the next one starts, the curtain opens and it
 * plays as usual. Reloading the player or a short connection drop doesn't count as the next one.
 *
 * An empty player stands in for the removed one. It keeps the video's place on the page, and
 * keeps track of the time and volume for the scripts that ask for them.
 *
 * Refreshing the page brings the video back.
 *
 * On desktop, viewers can turn off Compact Control Bar (compact-bar.js) for the older row of buttons.
 * The box is then gone, Hide Vid is back, and the eye only moves the curtain, as in the v4c script.
 * Switching between the two always brings the video back.
 *
 * To remove it, delete the line in room.js that loads this file, and the HIDE AND REMOVE VIDEO
 * section of room.css. The eye then only moves the curtain, and Hide Vid comes back.
 */
(function () {
  if (window.RoomCurtain || !window.Player || !window.socket) return;

  var ICON = '<svg viewBox="0 0 20 16" width="16.25" height="13" aria-hidden="true">' +
    '<path d="M5 1h10a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4H5a4 4 0 0 1-4-4V5a4 4 0 0 1 4-4zM7 5l6 6M13 5l-6 6" ' +
    'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

  var eye, box, curtain;
  var classic = false; // the older row of buttons, without the box
  var eyeTitle = ""; // from the v4c script
  var closed = false; // the curtain
  var closedAt = 0;
  var wanted = false; // whether the video should be removed, which waits for the curtain
  var removed = false; // whether it has been
  var timer = 0;
  var placeholder = null; // the empty element where the player was

  /* --- The player that stands in --- */

  function makeStandIn(old) {
    var player = new Player({ id: old.mediaId, type: old.mediaType, seconds: old.mediaLength });
    var time = 0; // at the moment of "since"
    var since = Date.now();
    var ended = false;

    function now() { return player.paused ? time : time + (Date.now() - since) / 1000; }

    player.follow = function (data) {
      if (typeof data.currentTime === "number") time = data.currentTime;
      since = Date.now();
      player.paused = !!data.paused;
    };
    // A viewer who is the leader sends this time to the room, and starts the next video
    player.getTime = function (cb) {
      if (CLIENT.leader && !ended && player.mediaLength > 0 && now() >= player.mediaLength) {
        ended = true;
        socket.emit("playNext");
      }
      cb(Math.max(0, now()));
    };
    player.setVolume = function (volume) { VOLUME = volume; }; // what CyTube gives the next video
    return player;
  }

  /* --- Following the room --- */

  var playing = window.PLAYER ? PLAYER.mediaType + ":" + PLAYER.mediaId : "";
  var hiddenVideo = ""; // the one that was playing when the curtain closed
  var hiddenItem = -1; // and its place in the playlist, for the same video twice in a row

  // The server sends the same video again after a reload, but only a video that is about to start
  // has a time below zero
  function isNext(data) {
    return playing !== hiddenVideo || PL_CURRENT !== hiddenItem || data.currentTime < 0;
  }

  // Before CyTube loads a video. Returns whether it has to be loaded into a new player.
  function onVideo(data) {
    playing = data.type + ":" + data.id;
    if (!closed || !isNext(data)) return false;
    var hadStandIn = removed;
    reset();
    if (removed) stopRemoving();
    show();
    return hadStandIn;
  }

  // CyTube calls these two for every video and every sync
  var siteLoad = window.loadMediaPlayer;
  var siteUpdate = window.handleMediaUpdate;
  window.loadMediaPlayer = function (data) {
    onVideo(data);
    if (!removed) return siteLoad.apply(this, arguments);
    PLAYER.follow(data);
    return PLAYER;
  };
  window.handleMediaUpdate = function (data) {
    if (data.id && onVideo(data)) return siteLoad(data);
    if (!removed) return siteUpdate.apply(this, arguments);
    PLAYER.follow(data);
  };

  /* --- Removing the video and bringing it back --- */

  function shutDown(player) {
    try { if (player) player.destroy(); } catch (e) { console.error("curtain.js", e); }
  }

  // A player that was still loading can put itself on the page after it was removed, and the v4c
  // script's Local Skip Video empties the place. This puts the empty element back.
  var leaving = null; // the real player
  var changes = new MutationObserver(function () {
    if (!removed) return;
    var others = curtain.parent().find("#ytapiplayer").addBack("#ytapiplayer").not(placeholder);
    if (others.length) shutDown(leaving);
    // The one that is shutting down may have replaced it with another element
    curtain.parent().find("#ytapiplayer").not(placeholder).remove();
    if (!placeholder.isConnected) curtain.parent().append(placeholder);
  });

  function remove() {
    var player = window.PLAYER || {};
    var paused = !!player.paused;
    var seconds = 0;
    leaving = player;
    if (player.getVolume) {
      player.getVolume(function (v) { if (v >= 0 && v <= 1) VOLUME = v; });
      player.getTime(function (t) { if (t > 0) seconds = t; });
    }
    shutDown(window.PLAYER);
    // A video element without a video, because the v4c script adds a frame if it finds no player
    placeholder = $("<video>").addClass("embed-responsive-item")[0];
    removeOld($(placeholder));
    window.PLAYER = makeStandIn(player);
    PLAYER.follow({ currentTime: seconds, paused: paused });
    removed = true;
    changes.observe(curtain.parent()[0], { childList: true });
  }

  function stopRemoving() {
    removed = false;
    changes.disconnect();
    leaving = null;
  }

  function bringBack() {
    stopRemoving();
    // The same as the reload button: the server answers with the video and its current time
    PLAYER.mediaType = "";
    PLAYER.mediaId = "";
    socket.emit("playerReady");
  }

  /* --- The curtain and the buttons --- */

  function light(button, on, offTitle, onTitle) {
    button.toggleClass("v4c-on", on).attr({
      title: on ? onTitle : offTitle,
      "aria-label": on ? onTitle : offTitle
    });
  }

  function show() {
    curtain.toggleClass("curtainClosed", closed);
    light(eye, closed, "Hide Video", "Show Video");
    light(box, wanted, "Remove Video", "Restore Video");
  }

  function close() {
    if (closed) return;
    closed = true;
    closedAt = Date.now();
    hiddenVideo = playing;
    hiddenItem = PL_CURRENT;
  }

  function reset() {
    clearTimeout(timer);
    closed = false;
    wanted = false;
  }

  function open() {
    reset();
    if (removed) bringBack();
  }

  // How much longer the curtain takes to close
  function closingFor() {
    var takes = parseFloat(getComputedStyle(curtain.children()[0]).transitionDuration) * 1000 || 0;
    return Math.max(0, closedAt + takes + 50 - Date.now());
  }

  function onEye() {
    if (classic) return curtain.toggleClass("curtainClosed");
    if (closed) open();
    else close();
    show();
  }

  function onBox() {
    if (wanted) {
      open();
    } else {
      close();
      wanted = true;
    }
    show();
    if (!wanted) return;
    var wait = closingFor();
    if (wait) timer = setTimeout(remove, wait);
    else remove();
  }

  // Brings the video back first, so that it never stays hidden by a button that is gone
  function setClassic(value) {
    if (!box || value === classic) return; // setUp calls this again
    if (classic) {
      // Hide Vid also turns the sound off. Another click turns it on again.
      var hideVid = $("#plctrlsHideVid");
      if (hideVid.data("hideMutedByButton")) {
        curtain.addClass("curtainClosed"); // the eye may have opened it since
        hideVid.trigger("click");
      }
    } else {
      open();
    }
    classic = value;
    show();
    if (classic) {
      box.detach(); // not just hidden, so that the eye gets the row's round corner
      eye.attr("title", eyeTitle).removeAttr("aria-label");
    } else {
      box.insertBefore(eye);
    }
  }

  window.RoomCurtain = { removed: function () { return removed; }, setClassic: setClassic };

  // The v4c script adds the eye and the curtain once it has loaded
  var tries = 0;
  (function setUp() {
    eye = $("#curtaintoggle");
    curtain = $(".curtainContainer");
    if (!eye.length || !curtain.length) {
      if (++tries < 1200) setTimeout(setUp, 250); // 5 minutes, for slow phones
      return;
    }
    closed = curtain.hasClass("curtainClosed");
    eyeTitle = eye.attr("title");
    box = $('<button type="button" id="v4c-remove-video" class="btn btn-sm btn-default">')
      .html(ICON).on("click", onBox).insertBefore(eye);
    eye.off("click").on("click", onEye); // in place of the v4c script's own, which only moves the curtain
    show();
    if (window.RoomCompactBar) RoomCompactBar.arrange(); // or it does so when it loads
  })();
})();
