/*
 * Makes the eye button also mute the video on phones and tablets.
 *
 * The v4c script's eye only covers the video. This turns the sound off with it, keeps it off
 * when the next video starts, and brings it back when the eye is tapped again, unless it was
 * already muted before. The volume buttons still work while the video is covered.
 *
 * The viewer's own volume stays saved, so refreshing the page while the video is covered
 * brings both the video and the sound back.
 *
 * To remove it, delete the line in room.js that loads this file.
 */
(function () {
  if (window.V4CEye) window.V4CEye.destroy();

  var PHONES = "(max-width: 767px), (hover: none) and (pointer: coarse)";
  var CHECK_EVERY = 500; // ms

  var held = null; // the volume to bring back, while this keeps the sound off
  var timer = null;

  /* --- Muting --- */

  function rawVideo(player) {
    var el = player.player && player.player.el && player.player.el();
    return el && el.querySelector("video");
  }

  // iPhones ignore the volume of a video, but not whether it is muted. Players other than
  // YouTube and raw videos only get the volume.
  function setMuted(muted) {
    var player = window.PLAYER;
    if (!player) return;
    var bunny = window.V4CBunny && V4CBunny.kindOf(player); // bunny.js
    if (bunny) {
      if (bunny.muted(player) === muted) return;
      if (muted) bunny.mute(player);
      else bunny.unmute(player);
    } else if (window.YouTubePlayer && player instanceof YouTubePlayer) {
      if (!player.yt || !player.yt.ready || player.yt.isMuted() === muted) return;
      if (muted) player.yt.mute();
      else player.yt.unMute();
    } else if (window.VideoJSPlayer && player instanceof VideoJSPlayer) {
      var video = rawVideo(player);
      if (video && video.muted !== muted) video.muted = muted;
    }
  }

  // The v4c script's own handler, which updates the number between the volume buttons
  function updateNumber() { $(document).triggerHandler("visibilitychange.v4cVol"); }

  function setVolume(volume) {
    VOLUME = volume; // what CyTube gives the next video
    if (window.PLAYER) PLAYER.setVolume(volume);
  }

  function volumeNow() {
    var volume = VOLUME;
    if (window.PLAYER) PLAYER.getVolume(function (v) { if (typeof v === "number") volume = v; });
    return volume;
  }

  function hold(volume) {
    if (!(volume > 0)) return; // already muted, so it stays that way afterwards too
    held = volume;
    setVolume(0);
    setMuted(true);
    updateNumber();
    $("#volumeButtonIndicator").data("preMutedVolume", volume); // what tapping it brings back
    clearInterval(timer);
    timer = setInterval(function () { setMuted(true); }, CHECK_EVERY); // for the next video
  }

  function letGo() {
    held = null;
    clearInterval(timer);
    setMuted(false);
  }

  function bringBack() {
    var volume = held;
    letGo();
    setVolume(volume);
    updateNumber();
  }

  /* --- The buttons --- */

  // These run after the v4c script's own click handlers
  function onToggle() {
    var covered = $(".curtainContainer").hasClass("curtainClosed");
    if (!covered) {
      if (held !== null) bringBack();
      return;
    }
    if (held !== null || !window.matchMedia(PHONES).matches) return;
    // Hide Vid has just muted it by itself. Taking over lets either button undo the other.
    var hideVid = $("#plctrlsHideVid");
    var before = hideVid.data("hideMutedByButton") ? hideVid.data("hidePrevVolume") : volumeNow();
    hideVid.removeData("hideMutedByButton").removeData("hidePrevVolume");
    hold(before);
  }

  // Turning the sound up while the video is covered. This runs before the button's own handler.
  function onVolume(e) {
    if (held !== null && $(e.target).closest("#volumeButtonUp, #volumeButtonIndicator").length) letGo();
  }

  /* --- Keeping the viewer's volume saved --- */

  // CyTube has just saved the volume as zero
  function keepSaved() {
    if (held !== null) setOpt("volume", held);
  }

  $(document).on("click.v4cEye", "#curtaintoggle, #plctrlsHideVid", onToggle);
  document.addEventListener("click", onVolume, true);
  socket.on("changeMedia", keepSaved);
  window.addEventListener("pagehide", keepSaved);

  window.V4CEye = {
    muting: function () { return held !== null; },
    destroy: function () {
      if (held !== null) bringBack();
      $(document).off("click.v4cEye");
      document.removeEventListener("click", onVolume, true);
      socket.removeListener("changeMedia", keepSaved);
      window.removeEventListener("pagehide", keepSaved);
      delete window.V4CEye;
    }
  };
})();
