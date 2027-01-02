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
 * Videos of up to 10 minutes from the sites in SITES work the same way, from the links that those
 * sites and their apps give, because CyTube can't play them at all. They are only in the rooms in
 * SITE_ROOMS. These links never go to CyTube, only the finished copy does. The service opens the
 * short ones. Their titles are the text of the post, so they are cut to TITLE_MAX letters, for everyone
 * and for good. The playlist and the title of the playing video only show TITLE_SHOWN of those, and
 * the last ones fade out.
 *
 * Copies look like YouTube videos with a purple icon, or the one of their site, from the RESTRICTED
 * VIDEOS section of room.css. Everywhere the room shows their link, it is the one of the original video.
 * For people without this file, the service sends anyone who opens a copy's own link there too.
 *
 * Only for moderators and up, who also need to be allowed to add raw videos. Everyone else gets a
 * red warning that says so (MODS_ONLY), and CyTube's own one for region-blocked videos. Another file
 * can let more people in with window.V4CCopyAccess: allows() says whether the viewer may, and
 * refusal(kind) is the warning if not. They still can't have region-blocked videos replaced, because
 * that takes a moderator's rights in the playlist. All of this is only checked here, because the
 * service can't tell who is asking.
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

  var SITE_ROOMS = ["roitest2", "v4c"];
  // The service has the same ones. ids and page are for the ID in a copy's link.
  var SITES = {
    tiktok: { name: "TikTok", hosts: ["tiktok.com"], ids: /^\d{15,20}$/, page: function (id) {
      return "https://www.tiktok.com/@_/video/" + id; // works with any user name
    } },
    twitter: { name: "Twitter", hosts: ["twitter.com", "x.com", "t.co"], ids: /^x\./, page: function (id) {
      return "https://x.com/i/status/" + id.slice(2);
    } },
    instagram: { name: "Instagram", hosts: ["instagram.com"], ids: /^ig\./, page: function (id) {
      return "https://www.instagram.com/p/" + id.slice(3) + "/";
    } },
    bluesky: { name: "Bluesky", hosts: ["bsky.app"], ids: /^bsky\./, page: function (id) {
      var parts = /^bsky\.(\w+)\.(.+)$/.exec(id); // the post and the user, with _ for : in did:plc:...
      return "https://bsky.app/profile/" + parts[2].replace(/^did_([a-z]+)_/, "did:$1:") +
        "/post/" + parts[1];
    } }
  };
  var SERVICE = "https://roitest2-videos-4d8b8c.fly.dev";
  var TITLE_MAX = 30; // letters that a copy from SITES is added with, and the "..." is part of them
  var TITLE_FADE = 20; // letters before the fade
  var TITLE_SHOWN = 23; // letters until the end of the fade
  var MIN_RANK = 2; // moderator
  var REGIONS = ["US", "CA", "GB", "AU", "DE", "JP", "RU"]; // the service has the same ones
  var ASK_EVERY = 1000; // ms, until the copy is ready
  var ANSWER_TIME = 30000; // ms, because the server may have to start first
  var MISSES = 5; // answers in a row that can fail before giving up
  var ADD_TIME = 5000; // ms after the warning in which the video shows up in the playlist
  var REFUSED = /^Cannot add age.restricted videos/i;
  var BLOCKED = /^Video is blocked in the following countries: (.*)/i;
  var queue = document.getElementById("queue");
  var MODS_ONLY = " videos are moderator-only while we test this feature."; // after the kind of video
  var TOO_LONG = "Cannot add age restricted videos longer than 2 hours.";

  function hasAccess() {
    return CLIENT.rank >= MIN_RANK || Boolean(window.V4CCopyAccess && V4CCopyAccess.allows());
  }
  function isAllowed() { return hasAccess() && hasPermission("playlistaddrawfile"); }

  // kind is what comes before "videos"
  function refusal(kind) {
    if (hasAccess()) return kind + " videos can't be added, because this room doesn't let you add raw videos.";
    return window.V4CCopyAccess ? V4CCopyAccess.refusal(kind) : kind + MODS_ONLY;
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
    if (name === "queue" && video && SITES.hasOwnProperty(video.type)) {
      setTimeout(function () { addFrom(SITES[video.type], video); }, 0); // after CyTube's progress bar
      return socket;
    }
    if (name === "queue" && video && video.type === "yt") {
      asked[video.id] = video.pos;
    }
    return send.apply(socket, arguments);
  };

  /* --- Links to the other sites --- */

  // Gives them a type of their own, which only this file knows
  if (SITE_ROOMS.indexOf(CHANNEL.name.toLowerCase()) >= 0) {
    var parse = window.parseMediaLink;
    window.parseMediaLink = function (link) {
      return readLink(link) || parse.apply(this, arguments);
    };
  }

  // Leaves out what the sites add to their links for tracking. Null if it isn't one of them.
  function readLink(link) {
    if (typeof link !== "string") return null;
    try {
      link = link.trim();
      var url = new URL(/^[a-z]+:/i.test(link) ? link : "https://" + link);
      if (!/^https?:$/.test(url.protocol)) return null;
      var type = Object.keys(SITES).find(function (key) {
        return SITES[key].hosts.some(function (host) {
          return url.hostname === host || url.hostname.slice(-host.length - 1) === "." + host;
        });
      });
      return type ? { type: type, id: "https://" + url.hostname + url.pathname } : null;
    } catch (e) {
      return null;
    }
  }

  function addFrom(site, video) {
    var id = video.id;
    if (!isAllowed()) return failed("rank", refusal(site.name));
    asked[id] = video.pos;
    getCopy(id, failed, video.type);

    function failed(reason, message) {
      refuse.call(Callbacks, {
        id: id,
        link: id,
        msg: reason === "rank" || reason === "long" ? message
          : "Could not add this " + site.name + " video. " +
            (message || "The video server did not answer.")
      });
    }
  }

  /* --- YouTube videos that CyTube refuses or warns about --- */

  var refuse = Callbacks.queueFail;
  Callbacks.queueFail = function (data) {
    if (!data || !(data.id in asked) || !REFUSED.test(data.msg)) return refuse.apply(this, arguments);
    if (!isAllowed()) {
      return refuse.call(Callbacks, { id: data.id, link: data.link, msg: refusal("Age-restricted") });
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

  /* --- Waiting for the copy --- */

  // id is a YouTube ID, or a link if there is a type, from SITES. failed(reason, message) runs if there
  // is no copy, without a reason if the service didn't answer.
  function getCopy(id, failed, type) {
    if (busy[id]) return;
    busy[id] = true;
    var misses = 0;
    var number = type ? null : id; // the service finds out the ID from a link
    var question = {};
    question[type || "id"] = id;
    start();

    function start() {
      ask("POST", "/prepare", question).then(next, missed);
    }

    function later() {
      setTimeout(function () {
        if (!number) return start();
        ask("GET", "/prepare/" + number).then(next, missed);
      }, ASK_EVERY);
    }

    function missed() {
      if (++misses < MISSES) return later();
      delete busy[id];
      failed();
    }

    function next(answer) {
      number = answer.id || number;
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
      id: copy.url, type: "fi", pos: asked[id], temp: true,
      title: siteOf(idOf({ id: copy.url })) ? shorten(copy.title) : copy.title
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

  // A copy's link is SERVICE/v/ID-TOKEN.mp4. Returns the ID, or null if it isn't one.
  function idOf(media) {
    var start = SERVICE + "/v/";
    var id = media && String(media.id).indexOf(start) === 0 &&
      /^([\w.-]+)-[0-9a-f]{32}\.mp4$/.exec(media.id.slice(start.length));
    return id ? id[1] : null;
  }

  // The name in SITES, or undefined for YouTube
  function siteOf(id) {
    return Object.keys(SITES).find(function (key) { return SITES[key].ids.test(id); });
  }

  function originalOf(media) {
    var id = idOf(media);
    if (!id) return null;
    var site = siteOf(id);
    return site ? SITES[site].page(id) : "https://www.youtube.com/watch?v=" + id;
  }

  // CyTube and the v4c script use this for the titles, "Retrieve playlist links" and recent videos
  var format = window.formatURL;
  window.formatURL = function (media) {
    return originalOf(media) || format.apply(this, arguments);
  };

  /* --- Short titles for the copies from SITES --- */

  // CyTube puts these before the title of the playing video, until the v4c script takes them away
  var WORDS = /^Currently Playing: /;

  // The letters of a text. An emoji can be many characters long, and is one letter.
  function lettersOf(text) {
    if (!window.Intl || !Intl.Segmenter) return Array.from(text);
    return Array.from(new Intl.Segmenter().segment(text), function (part) { return part.segment; });
  }

  // Counts characters and not letters, so that it is never longer than TITLE_MAX anywhere
  function shorten(title) {
    if (title.length <= TITLE_MAX) return title;
    var short = "";
    lettersOf(title).every(function (letter) {
      if (short.length + letter.length > TITLE_MAX - 3) return false;
      short += letter;
      return true;
    });
    return short.trim() + "...";
  }

  // Puts the letters that fade out in one span, and the ones after it in another, which room.css
  // hides. They stay in the page, because other scripts read the titles from there.
  function fade(title) {
    if (!title || title.querySelector(".v4c-title-fade")) return;
    var length = lettersOf(title.textContent.replace(WORDS, "")).length + title.querySelectorAll("img").length;
    if (length <= TITLE_SHOWN) return;
    // Emoji get their own span in the title of the playing video (room.js), and get it again after
    // this. That is why short titles are left alone above, or the two would never stop.
    $(title).find(".v4c-emoji").each(function () { this.replaceWith(this.textContent); });
    title.normalize();
    var parts = []; // [node, letters], where an emote is a picture that counts as one letter
    var walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    while (walker.nextNode()) {
      var node = walker.currentNode;
      if (node.nodeType === 3) {
        var start = WORDS.exec(node.data);
        if (start && !parts.length) {
          node.splitText(start[0].length);
          walker.nextNode();
          node = walker.currentNode;
        }
        parts.push([node, lettersOf(node.data)]);
      } else if (node.tagName === "IMG") {
        parts.push([node, [""]]);
      }
    }
    var from = 0;
    parts.forEach(function (part) {
      var node = part[0];
      var letters = part[1];
      var pieces = [
        ["", 0, TITLE_FADE], ["v4c-title-fade", TITLE_FADE, TITLE_SHOWN], ["v4c-title-rest", TITLE_SHOWN, length]
      ].map(function (piece) {
        var some = letters.slice(Math.max(piece[1] - from, 0), Math.max(piece[2] - from, 0));
        if (!some.length) return "";
        var content = node.nodeType === 3 ? some.join("") : node.cloneNode();
        if (!piece[0]) return content;
        var span = document.createElement("span");
        span.className = piece[0];
        span.append(content);
        return span;
      }).filter(Boolean);
      from += letters.length;
      node.replaceWith.apply(node, pieces);
    });
  }

  var playing = null; // what CyTube last started
  var current = document.getElementById("currenttitle");

  function fadeCurrent() {
    var media = playing || $(queue).children(".queue_active").data("media");
    if (siteOf(idOf(media))) fade(current);
  }

  socket.on("changeMedia", function (media) { playing = media; });
  if (current) new MutationObserver(fadeCurrent).observe(current, { childList: true });

  function draw() {
    $(queue).children(".queue_entry").each(function () {
      var media = $(this).data("media");
      if (media && String(media.id).indexOf(SERVICE + "/v/") === 0) {
        var site = siteOf(idOf(media));
        $(this).addClass("v4c-copy source-yt" + (site ? " v4c-" + site : "")).removeClass("raw-video");
        // For the ones that were there before this file loaded
        $(this).children(".qe_title").attr("href", formatURL(media));
        if (site) fade($(this).children(".qe_title")[0]);
      }
    });
    fadeCurrent();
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
