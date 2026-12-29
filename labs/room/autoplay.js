/*
 * Starts the room's video by itself on phones and tablets.
 *
 * Phone browsers block videos that start with sound before the page is touched. When
 * that happens, this starts the video muted, shows a "Tap for Sound" button, and turns
 * the sound on at the viewer's first tap. The button's crossed out speaker then turns into a
 * regular one, and the button fades out. If even muted playback is blocked, such as in
 * an iPhone's Low Power Mode, the first tap starts the video instead.
 *
 * It only starts videos that have not played yet, so it never resumes one that someone
 * paused. CyTube still does the syncing. It covers YouTube and raw videos.
 *
 * To remove it, delete the line in room.js that loads this file.
 */
(function () {
  if (window.V4CAutoplay) window.V4CAutoplay.destroy();

  // Phones and tablets, but not laptops with touchscreens
  if (!window.matchMedia("(hover: none) and (pointer: coarse)").matches) return;

  var CHECK_EVERY = 1000; // ms
  var PATIENCE = 6; // checks before acting on a video that neither starts nor reports why
  var SOUND_CHECK = 800; // ms for a browser to pause a video that it won't allow sound on
  var FADE = 300; // ms, the same as in room.css
  var IS_IPHONE = /iPhone|iPod/.test(navigator.userAgent);
  var TAPS = ["click", "touchend", "keydown"];

  var current = null; // the video being watched over
  var confirming = null; // the video whose sound was just turned on, until the button is gone
  var roomPaused = false;
  var destroyed = false;

  var button = document.createElement("button");
  button.id = "v4c-autoplay";
  button.type = "button";

  function touched() {
    return !!(navigator.userActivation && navigator.userActivation.hasBeenActive);
  }

  // True while the viewer has the sound off: with the mute button (mute.js), or with eye.js, which
  // does that when they cover the video
  function hushed() {
    return (!!window.RoomMute && RoomMute.muted()) || (!!window.V4CEye && V4CEye.muting());
  }

  /* --- The two kinds of player --- */

  function rawVideo(player) {
    var el = player.player && player.player.el && player.player.el();
    return el && el.querySelector("video");
  }

  var raw = {
    ready: function (player) {
      var video = rawVideo(player);
      if (!video) return false;
      // Without this, iPhones only play video in their own fullscreen player
      video.setAttribute("playsinline", "");
      // CyTube doesn't autoplay DASH videos, which break if started before they load
      var source = player.sources && player.sources[0];
      if (source && source.type === "application/dash+xml") return video.readyState > 0;
      return !!(video.currentSrc || video.src);
    },
    started: function (player) {
      var video = rawVideo(player);
      return !video.paused || video.played.length > 0;
    },
    playing: function (player) { return !rawVideo(player).paused; },
    muted: function (player) { return rawVideo(player).muted; },
    mute: function (player) { rawVideo(player).muted = true; },
    unmute: function (player) { rawVideo(player).muted = false; },
    // Calls blocked() only when the browser refuses, not when loading was interrupted
    play: function (player, blocked) {
      var promise = rawVideo(player).play();
      if (promise) promise.catch(function (e) { if (e.name === "NotAllowedError") blocked(); });
    }
  };

  var youtube = {
    ready: function (player) { return !!(player.yt && player.yt.ready); },
    // -1 is unstarted and 5 is cued
    started: function (player) {
      var state = player.yt.getPlayerState();
      return state !== -1 && state !== 5;
    },
    playing: function (player) {
      var state = player.yt.getPlayerState();
      return state === 1 || state === 3;
    },
    muted: function (player) { return player.yt.isMuted(); },
    mute: function (player) { player.yt.mute(); },
    unmute: function (player) { player.yt.unMute(); },
    play: function (player) { player.yt.playVideo(); } // a refusal arrives as an event
  };

  function kindOf(player) {
    if (window.YouTubePlayer && player instanceof YouTubePlayer) return youtube;
    if (window.VideoJSPlayer && player instanceof VideoJSPlayer) return raw;
    return null;
  }

  /* --- Starting the video --- */

  // stage: "sound" (trying with sound), "muted" (trying without) or "blocked" (needs a tap)
  function watch(player, kind) {
    var video = { player: player, id: player.mediaId, kind: kind, stage: "sound",
      asked: false, checks: 0, quiet: false, soundRefused: false };
    // YouTube reuses its player for the next video, which stays muted. Raw videos start afresh.
    if (current && current.player === player && current.quiet && kind.muted(player)) {
      video.quiet = true;
      video.stage = "muted";
      video.soundRefused = current.soundRefused;
    } else if (current) {
      restoreVolume(current);
    }
    current = video;
    showButton();
  }

  function onBlocked(video) {
    if (destroyed || video !== current || roomPaused || video.kind.playing(video.player)) return;
    if (video.stage === "sound") {
      video.stage = "muted";
      goQuiet(video);
      start(video);
    } else if (video.stage === "muted") {
      video.stage = "blocked";
      showButton();
    }
  }

  function start(video) {
    video.asked = true;
    video.checks = 0;
    video.kind.play(video.player, function () { onBlocked(video); });
  }

  function goQuiet(video) {
    video.quiet = true;
    video.kind.mute(video.player);
    // CyTube saves the volume between videos, and would save this as zero
    video.player.getVolume = function (cb) { cb(VOLUME); };
  }

  function restoreVolume(video) {
    video.quiet = false;
    delete video.player.getVolume;
  }

  function onYoutubeBlocked() {
    if (current && current.kind === youtube) onBlocked(current);
  }

  function check() {
    var player = window.PLAYER;
    var kind = player && kindOf(player);
    if (!kind) {
      if (current) restoreVolume(current);
      current = null;
      showButton();
      return;
    }
    if (document.hidden || !kind.ready(player)) return;

    if (!current || current.player !== player || current.id !== player.mediaId) {
      watch(player, kind);
      if (kind === youtube && player.v4cAutoplay !== onYoutubeBlocked) {
        player.v4cAutoplay = onYoutubeBlocked;
        player.yt.addEventListener("onAutoplayBlocked", onYoutubeBlocked);
      }
    }

    var video = current;
    if (kind.started(player)) {
      // Started from its own play button
      if (video.stage === "blocked" && kind.playing(player)) video.stage = "sound";
      // The sound was turned on in the player's own controls
      if (video.quiet && kind.playing(player) && !kind.muted(player)) restoreVolume(video);
    } else if (!roomPaused && video.stage !== "blocked") {
      if (!video.asked) {
        start(video);
      } else if (++video.checks >= PATIENCE) {
        // Loading was interrupted, or YouTube didn't report a refusal. A YouTube ad looks
        // the same, but one with sound can't be playing before the page is touched.
        if (kind === raw) start(video);
        else if (!touched()) onBlocked(video);
      }
    }
    showButton();
  }

  /* --- The button and the first tap --- */

  function showButton() {
    if (confirming && confirming === current) return; // it shows the regular speaker
    var box = document.querySelector("#videowrap .embed-responsive");
    var text = "";
    if (current && current.stage === "blocked") {
      text = roomPaused ? "" : "Tap to Play";
    } else if (current && current.quiet && !hushed() && current.kind.playing(current.player)) {
      text = "Tap for Sound";
    }
    if (!box || !text) {
      if (button.parentNode) button.parentNode.removeChild(button);
      return;
    }
    if (button.textContent !== text) button.textContent = text;
    button.className = text === "Tap for Sound" ? "v4c-muted" : ""; // adds the icon
    if (button.parentNode !== box) box.appendChild(button);
  }

  function turnSoundOn(video) {
    var player = video.player;
    var kind = video.kind;
    kind.unmute(player);
    if (confirming === video) return; // one tap can arrive as two events
    confirming = video;
    button.className = "v4c-sound-on";
    setTimeout(function () {
      if (destroyed || confirming !== video) return;
      var refused = video.quiet && !kind.playing(player) && !roomPaused;
      if (video !== current || kind.muted(player) || refused) {
        confirming = null;
        if (video === current && refused && !kind.muted(player)) {
          // The browser stopped it instead. Carry on muted, and only retry from the button.
          video.soundRefused = true;
          kind.mute(player);
          kind.play(player, function () {});
        }
        showButton();
        return;
      }
      if (video.quiet) restoreVolume(video);
      button.classList.add("v4c-fading");
      setTimeout(function () {
        if (confirming !== video) return;
        confirming = null;
        if (!destroyed) showButton();
      }, FADE);
    }, SOUND_CHECK);
  }

  function onTap(e) {
    var video = current;
    var onButton = e.target === button || $(e.target).closest("#v4c-mute").length > 0;
    if (!video || !e.isTrusted) return;
    // Scrolling also ends in a touchend, but browsers don't count it as a tap
    if (navigator.userActivation && !navigator.userActivation.isActive) return;

    if (video.stage === "blocked") {
      if (roomPaused || video.kind.playing(video.player)) return;
      // The tap allows sound, so begin again from the top
      video.stage = "sound";
      if (!hushed()) video.kind.unmute(video.player);
      restoreVolume(video);
      start(video);
      showButton();
    } else if (hushed() || (window.V4CEye && $(e.target).closest("#curtaintoggle").length)) {
      return; // those buttons turn the sound off and on by themselves
    } else if ($(e.target).closest("#v4c-remove-video").length) {
      return; // curtain.js is about to take the video away
    } else if (video.quiet && video.kind.playing(video.player) &&
        (onButton || !video.soundRefused)) {
      turnSoundOn(video);
    }
  }

  // Pressing the button must not take the focus from the chat box and close the keyboard
  function keepFocus(e) { e.preventDefault(); }

  /* --- Following the room --- */

  function onUpdate(data) {
    // A negative time is the short wait before a video begins
    roomPaused = !!data.paused || data.currentTime < 0;
  }

  /* --- iPhones --- */

  // YouTube on an iPhone opens fullscreen unless its player was made with this setting
  var SitePlayer = null;
  function InlinePlayer(target, options) {
    options.playerVars = options.playerVars || {};
    options.playerVars.playsinline = 1;
    return new SitePlayer(target, options);
  }

  function playInline() {
    if (!IS_IPHONE || !window.YT || !YT.Player || YT.Player === InlinePlayer) return;
    SitePlayer = YT.Player;
    InlinePlayer.prototype = SitePlayer.prototype;
    YT.Player = InlinePlayer;

    // The first video may have loaded before this file did
    var player = window.PLAYER;
    var frame = player && kindOf(player) === youtube && player.yt && player.yt.getIframe &&
      player.yt.getIframe();
    if (frame && !/[?&]playsinline=1/.test(frame.src)) {
      loadMediaPlayer({ id: player.mediaId, type: player.mediaType,
        seconds: player.mediaLength, currentTime: 0, meta: {} });
    }
  }

  function tick() {
    playInline();
    check();
  }

  socket.on("mediaUpdate", onUpdate);
  socket.on("changeMedia", onUpdate);
  TAPS.forEach(function (name) { document.addEventListener(name, onTap, true); });
  button.addEventListener("mousedown", keepFocus);
  var timer = setInterval(tick, CHECK_EVERY);
  tick();

  window.V4CAutoplay = {
    // True while the video plays without sound, or waits to, until the viewer's first tap
    quiet: function () {
      return !!current && current.quiet && current.player === window.PLAYER && current.kind.muted(current.player);
    },
    destroy: function () {
      destroyed = true;
      clearInterval(timer);
      socket.removeListener("mediaUpdate", onUpdate);
      socket.removeListener("changeMedia", onUpdate);
      TAPS.forEach(function (name) { document.removeEventListener(name, onTap, true); });
      if (current) restoreVolume(current);
      if (button.parentNode) button.parentNode.removeChild(button);
      if (SitePlayer) YT.Player = SitePlayer;
      delete window.V4CAutoplay;
    }
  };
})();
