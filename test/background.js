/*
 * Keeps phones and tablets connected to the room for a few minutes after the viewer
 * switches apps or locks the screen.
 *
 * Phones freeze a page soon after it leaves the screen, unless it is playing sound. So while
 * the page is away, this mutes the video and plays a tone that is too low and quiet to
 * hear. After KEEP_FOR it stops both, to save battery and data, and the phone is free to
 * freeze the page. Coming back restores the sound, catches up with the room, and
 * reconnects if the connection was lost.
 *
 * The tone also runs while the video is playing with sound on the screen, because phones
 * may not let a page start playing once it has gone.
 *
 * If another app takes over the phone's sound, this stops early instead of fighting it.
 * It mutes YouTube and raw videos. It does nothing on computers.
 *
 * A tab that should stay out of the room, such as an older one after the room is opened in
 * another, sets window.RoomLeft to true. This then never holds it open or reconnects it.
 *
 * To remove it, delete the line in room.js that loads this file.
 */
(function () {
  if (window.V4CBackground) window.V4CBackground.destroy();

  // Phones and tablets, but not laptops with touchscreens
  if (!window.matchMedia("(hover: none) and (pointer: coarse)").matches) return;

  var KEEP_FOR = 3 * 60 * 1000; // ms to stay connected after leaving
  var CHECK_EVERY = 1000; // ms
  var REPLY_WAIT = 8000; // ms to hear from the server before reconnecting. It usually speaks every 5s
  var TAPS = ["click", "touchend"];

  var away = null; // what to put back when the viewer returns, or null while they are here
  var resting = false; // away for longer than KEEP_FOR, or another app took over the sound
  var restTimer = 0;
  var replyTimer = 0;

  // Kicked, or left on purpose, so don't come back
  function gone() { return KICKED || window.RoomLeft === true; }

  /* --- The tone --- */

  var tone = null;
  var toneWanted = false; // tells our own pauses from the phone's

  // Ten seconds of a 40Hz tone. Browsers ignore true silence, and count anything above
  // about -72dB as sound. This is -60dB, which phone speakers can't play at this pitch.
  function makeTone() {
    var RATE = 8000;
    var count = RATE * 10;
    var data = new DataView(new ArrayBuffer(44 + count * 2));
    function text(at, s) { for (var i = 0; i < s.length; i++) data.setUint8(at + i, s.charCodeAt(i)); }
    text(0, "RIFF");
    data.setUint32(4, 36 + count * 2, true);
    text(8, "WAVEfmt ");
    data.setUint32(16, 16, true);
    data.setUint16(20, 1, true); // plain samples
    data.setUint16(22, 1, true); // one channel
    data.setUint32(24, RATE, true);
    data.setUint32(28, RATE * 2, true);
    data.setUint16(32, 2, true);
    data.setUint16(34, 16, true);
    text(36, "data");
    data.setUint32(40, count * 2, true);
    for (var i = 0; i < count; i++) {
      data.setInt16(44 + i * 2, Math.round(33 * Math.sin(2 * Math.PI * 40 * i / RATE)), true);
    }
    var audio = new Audio(URL.createObjectURL(new Blob([data.buffer], { type: "audio/wav" })));
    audio.loop = true;
    audio.addEventListener("pause", onTonePause);
    audio.addEventListener("play", onTonePlay);
    return audio;
  }

  function startTone() {
    if (!tone) tone = makeTone();
    if (toneWanted && !tone.paused) return;
    toneWanted = true;
    var promise = tone.play();
    if (promise) promise.catch(function (e) {
      if (e.name === "NotAllowedError") toneWanted = false; // the page hasn't been touched yet
    });
  }

  function stopTone() {
    toneWanted = false;
    if (tone) tone.pause();
  }

  // Paused by the phone: another app started playing, or the viewer used the notification
  function onTonePause() {
    if (!toneWanted || !tone.paused) return;
    toneWanted = false;
    if (away) rest();
  }

  // Started again by the phone, such as after a call
  function onTonePlay() {
    if (toneWanted) return;
    if (away && Date.now() < away.until) {
      toneWanted = true;
      resting = false;
    } else {
      stopTone();
    }
  }

  /* --- The two kinds of player --- */

  function rawVideo(player) {
    var el = player.player && player.player.el && player.player.el();
    return el && el.querySelector("video");
  }

  var raw = {
    ready: function (player) { return !!rawVideo(player); },
    playing: function (player) { return !rawVideo(player).paused; },
    muted: function (player) { return rawVideo(player).muted; },
    mute: function (player) { rawVideo(player).muted = true; },
    unmute: function (player) { rawVideo(player).muted = false; }
  };

  var youtube = {
    ready: function (player) { return !!(player.yt && player.yt.ready); },
    playing: function (player) {
      var state = player.yt.getPlayerState();
      return state === 1 || state === 3;
    },
    muted: function (player) { return player.yt.isMuted(); },
    mute: function (player) { player.yt.mute(); },
    unmute: function (player) { player.yt.unMute(); }
  };

  function kindOf(player) {
    if (window.YouTubePlayer && player instanceof YouTubePlayer) return youtube;
    if (window.VideoJSPlayer && player instanceof VideoJSPlayer) return raw;
    return null;
  }

  function volumeOf(player) {
    var volume = VOLUME;
    player.getVolume(function (v) { if (typeof v === "number") volume = v; });
    return volume;
  }

  /* --- Muting --- */

  // Stands in for one of a player's functions until the returned function is called. Other
  // scripts replace these too: autoplay.js and the v4c script's volume buttons.
  function hook(player, name, stand) {
    var own = Object.prototype.hasOwnProperty.call(player, name);
    var before = player[name];
    var active = true;
    function ours() { return (active ? stand : before).apply(player, arguments); }
    player[name] = ours;
    return function () {
      active = false;
      if (player[name] !== ours) return; // wrapped by another script since, so only pass through
      if (own) player[name] = before;
      else delete player[name];
    };
  }

  function hush(player) {
    var kind = player && kindOf(player);
    if (!kind || away.hushed === player) return;
    unhook();
    var volume = away.volume;
    away.hushed = player;
    away.hooks = [
      // CyTube saves the volume between videos, and would save this as zero
      hook(player, "getVolume", function (cb) { cb(volume); }),
      // The volume is set when the next video is ready, which would bring the sound back
      hook(player, "setVolume", function () { if (kind.ready(player)) kind.mute(player); })
    ];
    player.setVolume();
  }

  function unhook() {
    away.hooks.forEach(function (undo) { undo(); });
    away.hooks = [];
    away.hushed = null;
  }

  function touched() {
    return !navigator.userActivation || navigator.userActivation.hasBeenActive;
  }

  // Returns true if the video has to be loaded again
  function bringSoundBack(was) {
    var player = window.PLAYER;
    var kind = player && kindOf(player);
    if (!kind || !kind.ready(player)) return false;
    var same = player === was.player && player.mediaId === was.id;
    // The browser would stop a video that gets sound before the page is touched, so let
    // autoplay.js start it afresh
    if (!touched() && !(same && was.playing)) return true;
    if (same) {
      if (!was.muted) kind.unmute(player);
      return false;
    }
    // autoplay.js had muted it. It carries on within the same player, but not in a new one.
    if (was.muted && was.volume > 0) return player !== was.player;
    player.setVolume(was.volume);
    if (was.volume > 0) kind.unmute(player);
    return false;
  }

  /* --- Leaving, resting and coming back --- */

  function leave() {
    if (away || gone()) return;
    clearTimeout(replyTimer);
    startTone(); // before muting, so that the phone never sees the page go quiet
    var player = window.PLAYER;
    var kind = player && kindOf(player);
    var ready = !!kind && kind.ready(player);
    away = {
      until: Date.now() + KEEP_FOR,
      player: player,
      id: player && player.mediaId,
      volume: ready ? volumeOf(player) : VOLUME,
      muted: ready && kind.muted(player),
      playing: ready && kind.playing(player),
      hushed: null, // the player whose functions are hooked
      hooks: [],
      stopped: null // the player that rest() paused
    };
    hush(player);
    clearTimeout(restTimer);
    restTimer = setTimeout(rest, KEEP_FOR);
  }

  function rest() {
    if (!away) return;
    resting = true;
    stopTone();
    var player = window.PLAYER;
    var kind = player && kindOf(player);
    // A leader's pause would pause the video for the whole room
    if (CLIENT.leader || !kind || !kind.ready(player) || !kind.playing(player)) return;
    away.stopped = player;
    player.pause();
  }

  function comeBack() {
    if (!away) return;
    var was = away;
    var rested = resting || Date.now() >= was.until;
    clearTimeout(restTimer);
    unhook();
    away = null;
    resting = false;

    if (gone()) return;

    var reload = bringSoundBack(was);
    if (reload) {
      // It is still muted, and CyTube reads its volume once more as it is replaced
      PLAYER.getVolume = function (cb) { cb(was.volume); };
      PLAYER.mediaId = PLAYER.mediaType = ""; // as CyTube's own reload button does
    } else if (was.stopped && was.stopped === window.PLAYER) {
      PLAYER.play();
    }
    warmUp();
    reconnect(rested || reload);
  }

  /* Asks for the current video if something may have been missed, and starts a new
     connection if the server has gone quiet, because a dead one can look alive for minutes. */
  function reconnect(ask) {
    clearTimeout(replyTimer);
    if (gone()) return;
    if (!socket.connected) {
      socket.connect(); // joining the room again also sends the current video
      return;
    }
    var engine = socket.io && socket.io.engine;
    if (!engine) return;
    var heard = false;
    function onPacket() { heard = true; }
    engine.on("packet", onPacket);
    if (ask) socket.emit("playerReady");
    replyTimer = setTimeout(function () {
      engine.off("packet", onPacket);
      if (heard || gone() || document.hidden || !socket.connected || socket.io.engine !== engine) return;
      if (!ask) { // it may have had nothing to say, so ask before giving up on it
        reconnect(true);
      } else if (window.PLAYER) { // without a video, the server doesn't answer
        socket.disconnect();
        socket.connect();
      }
    }, REPLY_WAIT);
  }

  /* --- While the page is on the screen --- */

  function warmUp() {
    if (gone()) {
      if (away && !resting) rest();
      else if (toneWanted) stopTone();
      return;
    }
    if (document.hidden || away) return;
    var player = window.PLAYER;
    var kind = player && kindOf(player);
    var sounding = !!kind && kind.ready(player) && kind.playing(player) &&
      !kind.muted(player) && volumeOf(player) > 0;
    if (sounding) startTone();
    else if (toneWanted) stopTone();
  }

  function onVisibility() {
    if (document.hidden) leave();
    else comeBack();
  }

  /* --- Following the room --- */

  // While resting, CyTube would start the video again every few seconds
  function blocked() { return !!away && resting && !CLIENT.leader; }

  var siteUpdate = window.handleMediaUpdate;
  var siteLoad = window.loadMediaPlayer;

  function update() {
    if (!blocked()) return siteUpdate.apply(this, arguments);
  }

  function load() {
    if (blocked()) return;
    var result = siteLoad.apply(this, arguments);
    if (away) hush(window.PLAYER);
    return result;
  }

  window.handleMediaUpdate = update;
  window.loadMediaPlayer = load;
  document.addEventListener("visibilitychange", onVisibility);
  // iPhones only let the tone start during a tap
  TAPS.forEach(function (name) { document.addEventListener(name, warmUp, true); });
  var timer = setInterval(warmUp, CHECK_EVERY);
  onVisibility();

  window.V4CBackground = {
    destroy: function () {
      comeBack();
      clearInterval(timer);
      clearTimeout(replyTimer);
      stopTone();
      if (tone) URL.revokeObjectURL(tone.src);
      if (window.handleMediaUpdate === update) window.handleMediaUpdate = siteUpdate;
      if (window.loadMediaPlayer === load) window.loadMediaPlayer = siteLoad;
      document.removeEventListener("visibilitychange", onVisibility);
      TAPS.forEach(function (name) { document.removeEventListener(name, warmUp, true); });
      delete window.V4CBackground;
    }
  };
})();
