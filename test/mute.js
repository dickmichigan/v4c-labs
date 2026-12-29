/*
 * The speaker to the right of the eye, which mutes the video for this viewer only.
 *
 * While the sound is off, the speaker is crossed out and lit (the class "v4c-on"), like the eye and
 * the box next to it (curtain.js). It stays muted for the next videos and after a refresh, until the
 * sound is turned on again. That brings back the volume from before.
 *
 * It also puts the volume next to it: the number, then - and +. The number is only for reading, with
 * orange text while the sound is off. It copies the v4c script's own number button, which is hidden
 * because that script keeps coloring it. The - and + are the v4c script's volume buttons with other
 * icons.
 *
 * It always shows whether there is sound, whatever turned it off: this button, turning the
 * volume down to zero, or the player's own controls. On phones that also goes for a video that the
 * browser only plays without sound at first (autoplay.js).
 *
 * To remove it, delete the MUTE BUTTON sections of room.js and room.css. Anyone who was muted has to
 * turn the volume up again.
 */
(function () {
  if (window.RoomMute || !window.Player || !window.socket) return;

  var SPEAKER = '<path d="M2 5.5h2.6L9 2v12l-4.4-3.5H2z" fill="currentColor" stroke-linejoin="round"/>' +
    '<path d="M12 5.5a3.6 3.6 0 0 1 0 5M14.4 3a7.1 7.1 0 0 1 0 10"/>';
  function icon(inside) {
    return '<svg viewBox="0 0 20 16" width="16.25" height="13" fill="none" stroke="currentColor" ' +
      'stroke-width="1.8" stroke-linecap="round" aria-hidden="true">' + inside + "</svg>";
  }
  var ON = icon(SPEAKER);
  var OFF = icon('<g opacity=".5">' + SPEAKER + '</g><path d="M3 1.5l13 13M16 1.5l-13 13"/>'); // the cross stands out

  var CHECK_EVERY = 250; // ms
  var SETTLE = 3000; // ms for a player to report its new volume, which YouTube does late
  var KEY = CHANNEL.name + "_volumeBeforeMute";

  // iPhones and iPads ignore the volume of a video, but not whether it is muted
  var probe = document.createElement("video");
  probe.volume = 0.5;
  var FIXED_VOLUME = probe.volume !== 0.5;

  var button = null;
  var number = null;
  var muted = VOLUME === 0;
  var before = VOLUME > 0 ? VOLUME : Number(getOpt(KEY)); // the volume to bring back
  if (!(before > 0 && before <= 1)) before = 0.5;
  setOpt(KEY, before);
  var seen = null; // the player and video at the last check
  var seenId = "";
  var settled = 0; // when to believe the player's own volume again
  var changed = 0; // checks in a row that found it different

  /* --- The players --- */

  function isYoutube(player) { return !!window.YouTubePlayer && player instanceof YouTubePlayer; }

  function rawVideo(player) {
    if (!window.VideoJSPlayer || !(player instanceof VideoJSPlayer)) return null;
    var el = player.player && player.player.el && player.player.el();
    return el && el.querySelector("video");
  }

  function ready(player) {
    if (isYoutube(player)) return !!(player.yt && player.yt.ready);
    if (window.VideoJSPlayer && player instanceof VideoJSPlayer) {
      var video = rawVideo(player);
      return !!video && video.readyState > 0;
    }
    return true;
  }

  function setPlayerMuted(on) {
    var player = window.PLAYER;
    if (!player) return;
    if (isYoutube(player)) {
      if (!player.yt || !player.yt.ready) return;
      if (on) player.yt.mute();
      else player.yt.unMute();
    } else {
      var video = rawVideo(player);
      if (!video) return;
      if (!on) player.player.muted(false); // the mute button in the player's own controls
      video.muted = on;
    }
  }

  function settle() {
    settled = Date.now() + SETTLE;
    changed = 0;
  }

  function remember(volume) {
    if (!(volume > 0 && volume <= 1) || volume === before) return;
    before = volume;
    setOpt(KEY, before);
  }

  /* --- Muting --- */

  function setVolume(volume) {
    VOLUME = volume; // what CyTube gives the next video
    setOpt("volume", volume); // and after a refresh
    if (window.PLAYER) PLAYER.setVolume(volume);
  }

  // The volume number. The v4c script updates it with this handler.
  function updateNumber() {
    $(document).triggerHandler("visibilitychange.v4cVol");
  }

  function setMuted(on) {
    // Just after a change, the player may still report the volume from before it
    if (on && window.PLAYER && Date.now() > settled) PLAYER.getVolume(remember);
    muted = on;
    settle();
    setVolume(on ? 0 : before);
    if (!on || FIXED_VOLUME) setPlayerMuted(on);
    setTimeout(updateNumber, isYoutube(window.PLAYER) ? 600 : 50); // once the player has caught up
    show();
  }

  /* --- The button --- */

  // Playing without sound because the phone's browser insisted, until the first tap
  function waitingForTap() { return !!window.V4CAutoplay && !!V4CAutoplay.quiet && V4CAutoplay.quiet(); }

  function silent() { return muted || waitingForTap(); }

  function show() {
    if (!button) return;
    showNumber();
    var off = silent();
    if (button.data("silent") === off) return;
    number.toggleClass("v4c-silent", off);
    var title = off ? "Unmute" : "Mute";
    button.data("silent", off).html(off ? OFF : ON).toggleClass("v4c-on", off)
      .attr({ title: title, "aria-label": title });
  }

  // autoplay.js turns the sound on at the start of a tap, before the click arrives here
  var tapTurnsOn = false;
  function onPress() { tapTurnsOn = !muted && waitingForTap(); }

  function onClick() {
    var done = tapTurnsOn;
    tapTurnsOn = false;
    if (done) show();
    else setMuted(!muted);
  }

  /* --- When something else changes the volume --- */

  function onVolume(player, volume) {
    if (player !== window.PLAYER || document.hidden || Date.now() < settled) return;
    if ((volume === 0) === muted) {
      changed = 0;
      if (!muted) remember(volume);
    } else if (++changed > 1) {
      changed = 0;
      muted = !muted;
      if (!muted) remember(volume);
      updateNumber();
      VOLUME = volume;
      setOpt("volume", volume);
      show();
    }
  }

  function check() {
    var player = window.PLAYER;
    show();
    if (!player || document.hidden) return; // background.js mutes the video while the page is away
    var isNew = player !== seen || player.mediaId !== seenId;
    if (isNew || !ready(player)) {
      settle();
      if (!ready(player)) return;
      seen = player;
      seenId = player.mediaId;
      if (muted && FIXED_VOLUME) setPlayerMuted(true);
      return;
    }
    // Twitch says zero whenever it is paused
    if (window.TwitchPlayer && player instanceof TwitchPlayer) return;
    try { player.getVolume(function (volume) { onVolume(player, volume); }); } catch (e) {}
  }

  // The volume buttons, whose own handlers have just run
  function onVolumeButton() {
    var state = $("#volumeButtonIndicator").data("mutedState");
    if (!window.PLAYER || typeof state !== "boolean") return;
    settle();
    var volume = state ? 0 : Number($("#volumeButtonIndicator").text());
    remember(volume);
    if (volume >= 0 && volume <= 1) {
      VOLUME = volume;
      setOpt("volume", volume);
    }
    if (state === muted) return;
    muted = state;
    if (!muted) setPlayerMuted(false);
    show();
  }

  // Before a raw video on an iPhone makes a sound
  function onMedia(e) {
    if (muted && FIXED_VOLUME && !e.target.muted && $(e.target).closest("#videowrap").length &&
        (window.PLAYER !== seen || PLAYER.mediaId !== seenId)) e.target.muted = true;
  }

  document.addEventListener("loadstart", onMedia, true);
  document.addEventListener("play", onMedia, true);
  document.addEventListener("visibilitychange", settle);
  $(document).on("click.v4cMute", "#volumeButtonUp, #volumeButtonDown", onVolumeButton);
  setInterval(check, CHECK_EVERY);

  // The v4c script's number is "???" until there is a video. This has the volume that the next video
  // gets, which CyTube remembers, and which is 1 for someone new.
  function showNumber() {
    var from = $("#volumeButtonIndicator")[0];
    var text = from ? from.textContent : "";
    if (!window.PLAYER || !/^[\d.]+$/.test(text)) text = (muted ? 0 : VOLUME >= 0 && VOLUME <= 1 ? VOLUME : 1).toFixed(2);
    if (number.text() !== text) number.text(text);
    // The viewer can hide the volume controls in the v4c script's options
    if (from) number[0].style.display = from.style.display;
  }

  function sign(path) {
    return '<svg viewBox="0 0 10 10" width="10" height="10" fill="none" stroke="currentColor" ' +
      'stroke-width="1.3" stroke-linecap="round" aria-hidden="true"><path d="' + path + '"/></svg>';
  }

  function addVolume() {
    var from = $("#volumeButtonIndicator")[0];
    number = $('<span id="v4c-volume" class="btn btn-sm btn-default">').insertAfter(button);
    if (from) {
      new MutationObserver(showNumber)
        .observe(from, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["style"] });
    }
    showNumber();
    $("#volumeButtonDown").html(sign("M1 5h8")).insertAfter(number);
    $("#volumeButtonUp").html(sign("M1 5h8M5 1v8"))
      .insertAfter($("#volumeButtonDown")[0] || number);
  }

  // The v4c script adds the eye once it has loaded
  var tries = 0;
  (function setUp() {
    var eye = $("#curtaintoggle");
    if (!eye.length) {
      if (++tries < 1200) setTimeout(setUp, 250); // 5 minutes, for slow phones
      return;
    }
    button = $('<button type="button" id="v4c-mute" class="btn btn-sm btn-default">')
      .on("pointerdown", onPress).on("click", onClick).insertAfter(eye);
    addVolume();
    show();
    if (muted) updateNumber();
  })();

  window.RoomMute = { muted: function () { return muted; } };
})();
