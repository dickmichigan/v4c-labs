/*
 * Plays videos from the owner's bunny.net library in bunny.net's own encrypted player, in
 * sync with the room and without CyTube's "Untrusted Content" prompt.
 *
 * Paste a video's bunny.net play or embed link in the add video box:
 *   https://player.mediadelivery.net/play/LIBRARY/VIDEO
 * Direct links to files and streams, such as on b-cdn.net, still play as normal raw videos.
 * A play link goes in the playlist as the address of a small info file with only the title
 * and length. When it plays, each viewer's browser asks the signing service for its own address for the
 * player, which expires. The service is supabase/functions/bunny/index.ts, and it alone holds
 * the bunny.net keys. All other links are left alone.
 *
 * CyTube sees these as custom videos ("cm") and gives them to VideoJSPlayer, its player for raw
 * videos. This steps in there, so the player object is still a VideoJSPlayer but holds no
 * <video>. autoplay.js, eye.js and background.js use window.V4CBunny to control it instead.
 *
 * Subtitles are drawn inside bunny.net's player, so their look is set in the library's player
 * settings and not in room.css.
 *
 * To remove it, delete the line in room.js that loads this file.
 */
(function () {
  if (window.V4CBunny || !window.VideoJSPlayer) return;

  // The only room that uses this. v4c's playlist is shared with people who don't have the labs
  // version, and they couldn't play these videos, so nobody there should be able to add one.
  if (CHANNEL.name !== "roitest2") return;

  var SERVICE = "https://fpwzedjhwlpdnjwottwm.supabase.co/functions/v1/bunny/";
  var ID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
  var HOSTS = /^(player|iframe)\.mediadelivery\.net$/;
  var CHECK_EVERY = 1000; // ms between looks at the player's own volume buttons
  var RETRY_AFTER = 60 * 1000; // ms before a broken video may be loaded again by itself
  var BLOCKED = 5; // the player's error number for a play() that the browser refused

  /* --- Links --- */

  // The video's id, if this is one of our info files
  function videoOf(mediaId) {
    if (typeof mediaId !== "string" || mediaId.indexOf(SERVICE) !== 0) return null;
    var found = new RegExp("^(" + ID + ")\\.json$").exec(mediaId.slice(SERVICE.length));
    return found && found[1];
  }

  function infoFile(link) {
    var url;
    try { url = new URL(link.trim()); } catch (e) { return null; }
    if (!HOSTS.test(url.hostname)) return null;
    var found = new RegExp("^/(?:play|embed)/\\d+/(" + ID + ")/?$", "i").exec(url.pathname);
    return found && SERVICE + found[1].toLowerCase() + ".json";
  }

  var siteParse = window.parseMediaLink;
  window.parseMediaLink = function (link) {
    return siteParse((typeof link === "string" && infoFile(link)) || link);
  };

  /* --- One video in the player --- */

  function Session(owner, video) {
    this.owner = owner; // CyTube's player object
    this.video = video;
    this.ready = false;
    this.closed = false;
    this.playing = false;
    this.started = false;
    this.paused = false; // what the room wants, which can change before the player is ready
    this.volume = VOLUME;
    this.muted = !!owner.v4cMuted; // carries on from the last video, as YouTube's player does
    this.commands = 0; // tells answers from before a change apart from ones after it
    this.onBlocked = null;
    this.lastLoad = 0;
    this.timer = setInterval(this.checkVolume.bind(this), CHECK_EVERY);
    this.open();
  }

  Session.prototype.open = function () {
    var self = this;
    this.ready = this.playing = this.started = false;
    this.frame = null;
    this.api = null;
    this.removeMark();
    this.lastLoad = Date.now();
    removeOld(); // takes the last video off the page while the address is fetched
    fetch(SERVICE + "link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: this.video })
    }).then(function (response) {
      return response.json().then(function (body) {
        if (!response.ok) throw new Error(body.error || response.status);
        return body.url;
      });
    }).then(function (url) {
      if (self.closed) return;
      waitUntilDefined(window, "playerjs", function () { if (!self.closed) self.build(url); });
    }).catch(function (e) {
      console.error("bunny.net video:", e);
      if (!self.closed) self.fail();
    });
  };

  Session.prototype.build = function (url) {
    var self = this;
    var frame = $("<iframe/>").attr({
      src: url + "&autoplay=false&preload=true&playsinline=true&rememberPosition=false" +
        "&showSpeed=false&chromecast=false",
      allow: "autoplay; encrypted-media; picture-in-picture; fullscreen",
      allowfullscreen: "",
      referrerpolicy: "strict-origin-when-cross-origin", // for the library's allowed domains
      title: "Video player"
    }).addClass("embed-responsive-item");
    removeOld(frame);
    this.frame = frame[0];
    this.addMark();
    var api = this.api = new playerjs.Player(this.frame);

    function on(name, handler) {
      api.on(name, function (value) { if (!self.closed && self.api === api) handler(value); });
    }
    on("ready", function () {
      if (self.ready) return;
      self.ready = true;
      self.sendVolume();
      self.sendMuted();
      self.owner.paused = self.paused; // a raw video can still report a pause as it is removed
      if (!self.paused) api.play();
    });
    on("play", function () {
      self.playing = self.started = true;
      self.paused = self.owner.paused = false;
      if (CLIENT.leader) sendVideoUpdate();
    });
    on("pause", function () {
      self.playing = false;
      self.paused = self.owner.paused = true;
      if (CLIENT.leader) sendVideoUpdate();
    });
    on("ended", function () {
      self.playing = false;
      if (CLIENT.leader) socket.emit("playNext");
    });
    on("error", function (error) {
      if (error && error.code === BLOCKED) {
        self.playing = false;
        if (self.onBlocked) self.onBlocked();
      } else if (!error || !error.code) { // the video itself broke, such as after its address expired
        if (Date.now() - self.lastLoad > RETRY_AFTER) self.open();
      }
    });
  };

  // The colored line along the top, and a lock that fades away. It sits over the player without
  // catching taps, and is the same kind of box, so the room's layouts size both alike.
  Session.prototype.addMark = function () {
    this.removeMark();
    this.mark = $("<div/>").addClass("embed-responsive-item v4c-bunny-mark").attr("aria-hidden", "true")
      .append('<span class="v4c-bunny-lock"><svg viewBox="0 0 16 16" width="14" height="14">' +
        '<path fill="currentColor" d="M4 7V5a4 4 0 0 1 8 0v2h1v8H3V7zm2 0h4V5a2 2 0 0 0-4 0z"/></svg>Secure</span>')
      .insertAfter(this.frame);
  };

  Session.prototype.removeMark = function () {
    if (this.mark) this.mark.remove();
    this.mark = null;
  };

  Session.prototype.fail = function () {
    var box = $("<div/>").addClass("embed-responsive-item v4c-bunny-failed");
    $("<p/>").text("This video couldn't be loaded.").appendTo(box);
    var self = this;
    $("<button/>").addClass("btn btn-default").attr("type", "button").text("Try Again")
      .on("click", function () { self.open(); }).appendTo(box);
    removeOld(box);
  };

  Session.prototype.sendVolume = function () {
    this.commands++;
    if (this.ready) this.api.setVolume(Math.round(this.volume * 100));
  };

  Session.prototype.sendMuted = function () {
    this.commands++;
    this.owner.v4cMuted = this.muted;
    if (!this.ready) return;
    if (this.muted) this.api.mute();
    else this.api.unmute();
  };

  Session.prototype.setMuted = function (muted) {
    this.muted = muted;
    this.sendMuted();
  };

  // The viewer can also use the player's own buttons, which it doesn't announce
  Session.prototype.checkVolume = function () {
    if (!this.ready || document.hidden) return;
    var self = this;
    var asked = this.commands;
    function current() { return !self.closed && self.commands === asked; }
    this.api.getVolume(function (volume) {
      if (current() && typeof volume === "number") self.volume = Math.min(1, Math.max(0, volume / 100));
    });
    this.api.getMuted(function (muted) {
      if (current()) self.muted = self.owner.v4cMuted = !!muted;
    });
  };

  // These stand in for the same functions of CyTube's player
  var controls = {
    play: function () {
      this.paused = this.owner.paused = false;
      if (this.ready) this.api.play();
    },
    pause: function () {
      this.paused = this.owner.paused = true;
      if (this.ready) this.api.pause();
    },
    seekTo: function (time) { if (this.ready) this.api.setCurrentTime(time); },
    setVolume: function (volume) {
      this.volume = volume;
      this.sendVolume();
    },
    getTime: function (cb) {
      if (this.ready) this.api.getCurrentTime(cb);
      else cb(0);
    },
    getVolume: function (cb) { cb(this.ready ? (this.muted ? 0 : this.volume) : VOLUME); },
    destroy: function () {
      this.closed = true;
      clearInterval(this.timer);
      this.owner.v4cBunny = null;
      this.removeMark();
      removeOld();
    }
  };

  /* --- Stepping in for CyTube's player --- */

  var site = VideoJSPlayer.prototype;
  Object.keys(controls).forEach(function (name) {
    var original = site[name];
    site[name] = function () {
      if (this.v4cBunny) return controls[name].apply(this.v4cBunny, arguments);
      return original.apply(this, arguments);
    };
  });

  // CyTube has already shut down the last video by the time it calls this
  var siteLoadPlayer = site.loadPlayer;
  site.loadPlayer = function (data) {
    var video = data.type === "cm" && videoOf(data.id);
    if (!video) return siteLoadPlayer.apply(this, arguments);
    this.player = null;
    this.paused = false;
    this.v4cBunny = new Session(this, video);
  };

  /* --- For autoplay.js, eye.js and background.js --- */

  // Between videos there is a moment without one, which looks like a video that isn't ready
  var NONE = { setMuted: function () {} };
  function session(player) { return player.v4cBunny || NONE; }

  var kind = {
    ready: function (player) { return !!session(player).ready; },
    started: function (player) { return !!session(player).started; },
    playing: function (player) { return !!session(player).playing; },
    muted: function (player) { return !!session(player).muted; },
    mute: function (player) { session(player).setMuted(true); },
    unmute: function (player) { session(player).setMuted(false); },
    play: function (player, blocked) {
      if (!session(player).ready) return;
      session(player).onBlocked = blocked;
      session(player).api.play();
    }
  };

  window.V4CBunny = {
    kindOf: function (player) { return player && player.v4cBunny ? kind : null; }
  };

  // The video may have started before this file loaded
  var player = window.PLAYER;
  if (player instanceof VideoJSPlayer && player.mediaType === "cm" && videoOf(player.mediaId)) {
    player.load({ id: player.mediaId, type: "cm", seconds: player.mediaLength, meta: {} });
  }
})();
