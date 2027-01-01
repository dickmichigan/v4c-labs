/*
 * Claim Flair, an option in the labs menu (labs-menu.js). It starts turned on, and each viewer's choice
 * is saved in their browser. It is only for desktop, on windows wide enough for two columns.
 *
 * For a video that somebody claimed with the bot's $goodvideo or $badvideo, it shows the video's most
 * used emote to the left of its title, and a small shovel with the name of who claimed it to the right. Pointing at the title
 * or the claim shows the scores and ranks of the video and of who claimed it.
 *
 * - The emote only shows if the video was claimed before it started, so it never comes in partway.
 * - A claim while the video plays shows right away, with one pulse and a green shine. The page reads that
 *   from the bot's own message in chat.
 * - Everything else comes from the database, set up by supabase/claims/function.sql. The bot copies its
 *   scores there every 5 minutes. The bot isn't changed or sent anything.
 *
 * The bot's messages in chat also get the shovel, before the word "claim" in all its forms, on phones too.
 * That is only drawn on the page. The messages themselves stay the same.
 *
 * The look is in the CLAIM FLAIR section of room.css. To remove it, delete that section and the line in
 * room.js that loads this file.
 */
(function () {
  var title = document.getElementById("currenttitle");
  if (window.RoomClaimFlair || !title || !window.socket) return;
  window.RoomClaimFlair = true;

  var SERVICE = "https://fpwzedjhwlpdnjwottwm.supabase.co/rest/v1/rpc/video_claim";
  var KEY = "sb_publishable_SOI2ih6qGkN3uUiEPX7ncw_JB2Nv0lQ"; // meant to be public
  var OPTION = CHANNEL.name + "_claimFlair";
  var BOT = "gregore"; // both rooms' bots have this name
  var COPIED_BY = 6.5 * 60000; // ms after which a claim is in the database for sure
  var WAIT_FOR_TIME = 6000; // ms to wait for CyTube to say how far in the video is, after opening the page

  var header = title.parentNode;
  var wide = window.matchMedia("(min-width: 992px)"); // the same width as in room.css
  var on = getOrDefault(OPTION, true) !== false;
  // The playing video: { key, started: when, asked, claim: { claimer, emote, score, rank, user_score,
  // user_rank, claimed_ago }, early: whether it was claimed before it started, live: whether the claim
  // or a vote was seen in chat, timer }
  var play = null;
  var newest = 0; // the time of the newest chat message
  var connected = 0;

  /* --- The bot's name for a video, the same as videoKey and canonicalId in its shared/videoscore.js --- */

  var SIGNING = /^(x-amz-.*|x-goog-.*|expires|signature|key-pair-id|policy|utm_.*)$/i;

  function keyOf(media) {
    var id = String(media.id);
    var url;
    if (!/^https?:\/\//i.test(id)) return media.type + ":" + id;
    try { url = new URL(id); } catch (e) { return media.type + ":" + id; }
    var host = url.hostname.toLowerCase().replace(/^www\./, "");
    var path = url.pathname;
    var query = "";
    if (host === "cdn.discordapp.com" || host === "media.discordapp.net") {
      host = "cdn.discordapp.com";
    } else {
      var archive = /^(?:ia|dn)\d+\.(?:us\.)?archive\.org$/.test(host) && /^\/\d+\/items\/(.+)$/.exec(path);
      if (archive) {
        host = "archive.org";
        path = "/download/" + archive[1];
      }
      var params = [];
      url.searchParams.forEach(function (value, name) { if (!SIGNING.test(name)) params.push([name, value]); });
      params.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
      if (params.length) query = "?" + new URLSearchParams(params).toString();
    }
    return media.type + ":https://" + host + (url.port ? ":" + url.port : "") + path + query;
  }

  /* --- Showing it --- */

  // Cropped to the shovel itself, so that room.css can make it as tall as the letters
  var SHOVEL = '<svg class="v4c-shovel" viewBox="6 1 12 22.3" aria-hidden="true"><path d="M8 2.2h8M12 2.2v11" ' +
    'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path fill="currentColor" ' +
    'd="M7.8 12.5h8.4v4.4c0 2.9-1.9 4.9-4.2 6.4-2.3-1.5-4.2-3.5-4.2-6.4z"/></svg>';

  var emote = null;
  var claim = document.createElement("span");
  claim.id = "v4c-claim";
  claim.setAttribute("role", "note");
  claim.innerHTML = SHOVEL + "<span></span>";
  var claimer = claim.lastChild;

  function clear() {
    if (emote) emote.remove();
    emote = null;
    claim.remove();
    claim.classList.remove("v4c-claim-new");
    header.classList.remove("v4c-claimed", "v4c-claim-cut");
    title.removeAttribute("title");
  }

  function scores(name, score, rank) {
    if (typeof score !== "number") return "";
    return name + ": Score " + score + (rank ? ", Rank #" + rank : "");
  }

  function draw(shine) {
    var info = play && play.claim;
    if (!on || !wide.matches || !info) return clear();

    var picture = play.early && info.emote &&
      (CHANNEL.emotes || []).filter(function (each) { return each.name === info.emote; })[0];
    if (emote) emote.remove();
    emote = picture ? emoteToImg(picture) : null;
    if (emote) {
      emote.id = "v4c-claim-emote";
      title.before(emote);
    }

    claimer.textContent = info.claimer;
    claim.setAttribute("aria-label", "Claimed by " + info.claimer);
    if (!claim.isConnected) title.after(claim);
    if (shine) {
      claim.classList.remove("v4c-claim-new");
      void claim.offsetWidth; // starts it again if it was still going
      claim.classList.add("v4c-claim-new");
    }
    claim.title = title.title = [
      scores("Video", info.score, info.rank), scores("Claimed by " + info.claimer, info.user_score, info.user_rank)
    ].filter(Boolean).join("\n");
    header.classList.add("v4c-claimed");
    measure();
  }

  claim.addEventListener("animationend", function (e) {
    if (e.animationName !== "v4c-claim-shine") return; // the pulse is shorter
    claim.classList.remove("v4c-claim-new");
  });

  // Only a title that is cut off gets the fade. Without a claim the title is plain text in the line,
  // which has no width of its own to measure, and it is never cut off on desktop.
  function measure() {
    header.classList.toggle("v4c-claim-cut", header.classList.contains("v4c-claimed") &&
      title.scrollWidth > title.clientWidth + 1);
  }
  if (window.ResizeObserver) new ResizeObserver(measure).observe(title);
  new MutationObserver(measure).observe(title, { childList: true, characterData: true, subtree: true });

  /* --- Asking the database --- */

  function ask() {
    var asking = play;
    if (!on || !wide.matches || !asking || asking.asked || asking.started === null) return;
    asking.asked = true;
    fetch(SERVICE, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: KEY },
      body: JSON.stringify({ in_room: CHANNEL.name.toLowerCase(), in_key: asking.key })
    }).then(function (response) {
      if (!response.ok) throw new Error("video_claim: " + response.status);
      return response.json();
    }).then(function (rows) {
      var found = rows[0];
      if (play !== asking || !found) return;
      if (!asking.live) {
        asking.claim = found;
        asking.early = found.claimed_ago === null || found.claimed_ago > Date.now() - asking.started;
      } else if (asking.claim && asking.claim.claimer === found.claimer) {
        // What chat said is newer, but it never has the video's rank
        asking.claim.rank = found.rank;
      } else {
        return;
      }
      draw();
    }).catch(function (e) {
      console.warn("Could not read the video's claim", e); // the title stays as it is
    });
  }

  // For what the database didn't have yet
  function askLater() {
    var asking = play;
    clearTimeout(asking.timer);
    asking.timer = setTimeout(function () {
      if (play !== asking) return;
      asking.asked = false;
      ask();
    }, COPIED_BY);
  }

  /* --- The playing video --- */

  function start(media, seconds) {
    if (play) clearTimeout(play.timer);
    play = {
      key: keyOf(media), started: seconds === null ? null : Date.now() - Math.max(0, seconds) * 1000,
      asked: false, claim: null, early: false, live: false, timer: 0
    };
    clear();
    // It can have been claimed just before this page was opened
    if (seconds === null || seconds > 10) askLater();
    ask();
  }

  socket.on("changeMedia", function (media) {
    // The server sends the same one again after a reconnection
    if (play && play.key === keyOf(media) && media.currentTime > 10) return;
    start(media, Number(media.currentTime) || 0);
  });

  function setStarted(seconds) {
    if (!play || play.started !== null) return;
    play.started = Date.now() - Math.max(0, seconds) * 1000;
    ask();
  }

  // The one that was already playing when this file loaded
  var first = $("#queue > .queue_active").data("media");
  if (first) {
    start(first, null);
    // CyTube sends the time every few seconds, except for live streams
    socket.on("mediaUpdate", function (data) { setStarted(Number(data.currentTime) || 0); });
    setTimeout(function () { setStarted(0); }, WAIT_FOR_TIME);
  }

  /* --- The bot's messages --- */

  function textOf(html) {
    return new DOMParser().parseFromString(html, "text/html").body.textContent;
  }

  function onChat(data) {
    if (!data || data.username === "[server]" || data.time < newest) return;
    newest = data.time;
    if (!play || String(data.username).toLowerCase() !== BOT) return;
    // Messages from while the connection was gone can be about an earlier video
    if (Date.now() - connected < 3000) return;

    // "... Alice gets +1 Point and claims the video! | Vid Score: 1 - User Score: 5 - Rank: #3", and
    // "... +1 Point! | Vid Score: 2 - ..." for the votes after it. $vidscore has "| Score:" instead.
    var text = textOf(String(data.msg));
    var tally = /\|\s*Vid Score:\s*(-?\d+)\s*-\s*User Score:\s*(-?\d+)\s*-\s*Rank:\s*#(\d+)/.exec(text);
    if (!tally) return;
    var claimed = /(\S+) gets [+-]\d+ Points?(?: and claims|, but gets to claim) the video!/.exec(text);
    if (claimed) {
      play.claim = { claimer: claimed[1], emote: play.early ? play.claim.emote : null, score: 0, rank: null };
      askLater(); // for the rank
    }
    var info = play.claim;
    if (!info) return;
    play.live = true;
    info.score = Number(tally[1]);
    // The user in the message is whoever added the video this time
    var adder = $("#queue > .queue_active").find(".qe_blame").text().split("|")[0].trim();
    if (claimed || String(adder).toLowerCase() === info.claimer.toLowerCase()) {
      info.user_score = Number(tally[2]);
      info.user_rank = Number(tally[3]);
    }
    draw(!!claimed);
  }

  socket.on("connect", function () { connected = Date.now(); });
  socket.on("chatMsg", onChat);

  /* --- The shovel in the bot's messages --- */

  // The bot's own wordings, so that a video's title with "claim" in it is left alone. In a vote's
  // message the word is alone in its bold tag.
  var WORDS = /^claims?$|claim(?:s|ing)? the video|Claimed(?= by |:)|Claim(?=:)/;
  var chat = document.getElementById("messagebuffer");

  function dig(line) {
    if (line.nodeType !== 1 || !/(?:^|\s)chat-msg-gregore(?:\s|$)/i.test(line.className) ||
        line.querySelector(".v4c-shovel")) return;
    var texts = [];
    var walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) texts.push(walker.currentNode);
    texts.forEach(function (text) {
      if ($(text).closest(".username, .timestamp").length) return;
      var found;
      while ((found = WORDS.exec(text.data))) { // $userscore can have two
        if (found.index) text = text.splitText(found.index);
        $(SHOVEL).insertBefore(text);
        if (found[0].length === text.length) return;
        text = text.splitText(found[0].length);
      }
    });
  }

  if (chat) {
    new MutationObserver(function (records) {
      records.forEach(function (record) { record.addedNodes.forEach(dig); });
    }).observe(chat, { childList: true });
    Array.prototype.forEach.call(chat.children, dig);
  }

  /* --- The option --- */

  function update() {
    if (chat) chat.classList.toggle("v4c-no-shovels", !on);
    draw();
    ask();
  }
  update();

  if (wide.addEventListener) wide.addEventListener("change", update);

  // The menu can still be loading
  var tries = 0;
  (function addOption() {
    if (window.RoomLabsMenu) {
      RoomLabsMenu.add("claimFlair", "Claim Flair", function (option) {
        on = option.value;
        setOpt(OPTION, on);
        update();
      }, on);
    } else if (++tries < 240) {
      setTimeout(addOption, 250);
    }
  })();
})();
