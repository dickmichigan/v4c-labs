/*
 * The achievements button in the top bar: a white medal, to the right of the suggestion button. It
 * opens a box with the viewer's level, their XP, and every achievement. The ones they haven't earned
 * are faded. Pointing at one, or tapping it, shows what it is for.
 *
 * Under the level are the viewer's scores from the bot: $goodvideo, IQ and noon. The bot copies them to
 * the database every 5 minutes, and supabase/achievements/scores.sql lets this read them. The bot isn't
 * changed or sent anything.
 *
 * Only people who are signed in to a CyTube account have the button.
 *
 * LIST below has every achievement. Who has earned them is in the database, under the same codes, and
 * supabase/achievements/table.sql says how that works and how to give someone one by hand. XP isn't
 * saved: it is the total of what someone has earned, so changing an amount below changes it for
 * everyone who has that achievement.
 *
 * The styles are in the ACHIEVEMENTS section of room.css. To remove the button, delete that section
 * and the line in room.js that loads this file.
 */
(function () {
  if (window.RoomAchievements) return;
  window.RoomAchievements = true;

  var SERVICE = "https://fpwzedjhwlpdnjwottwm.supabase.co/rest/v1/rpc/";
  var KEY = "sb_publishable_SOI2ih6qGkN3uUiEPX7ncw_JB2Nv0lQ"; // meant to be public

  // XP from level 1 to 2, and how much more each level after that takes: 100, 150, 200...
  var FIRST = 100;
  var MORE = 50;

  // The emote has to be one of the room's. The color matches the emote: it is the outline of the
  // portrait, and a dark, greyer version is its background. photo: true crops a picture with a
  // background of its own, so that it fills the portrait. zoom and drop are for an emote with empty
  // space around it: drop moves it down to the bottom, by a part of the portrait's height.
  // Placeholders can't be earned yet, because nothing gives them out.
  var LIST = [
    { code: "bug-chaser", name: "Bug Chaser", emote: "/roach", zoom: 1.15, drop: "9%", color: "#c0703f", xp: 50, about: "Report your first bug with the suggestion box." },
    { code: "first-words", name: "First Words", emote: "/cheers", color: "#5a9a12", xp: 10, placeholder: true, about: "Send your first message in chat." },
    { code: "now-showing", name: "Now Showing", emote: "/cinema", photo: true, color: "#9a9a9a", xp: 25, placeholder: true, about: "Add your first video to the playlist." },
    { code: "snack-bar", name: "Snack Bar", emote: "/popcorn", photo: true, color: "#b0482f", xp: 25, placeholder: true, about: "Watch a whole movie with the room." },
    { code: "night-owl", name: "Night Owl", emote: "/sleepycat", color: "#d66766", xp: 50, placeholder: true, about: "Still be here at 4 in the morning." },
    { code: "side-quest", name: "Side Quest", emote: "/quest", drop: "3.5%", color: "#6f8fdc", xp: 50, placeholder: true, about: "Win a round of trivia." },
    { code: "ballot-box", name: "Ballot Box", emote: "/thinking", color: "#d9a62e", xp: 25, placeholder: true, about: "Vote in 10 polls." },
    { code: "life-of-the-party", name: "Life of the Party", emote: "/disco", color: "#d99a84", xp: 75, placeholder: true, about: "Use 100 different emotes." },
    { code: "regular", name: "Regular", emote: "/coollad", color: "#5f9a3f", xp: 100, placeholder: true, about: "Visit on 30 different days." },
    { code: "critic", name: "Critic", emote: "/kino", color: "#b08a5c", xp: 75, placeholder: true, about: "Have 10 of your videos played to the end." },
    { code: "holiday-spirit", name: "Holiday Spirit", emote: "/xmasdance", color: "#4f9a2f", xp: 50, placeholder: true, about: "Visit on Christmas Day." },
    { code: "perfect-score", name: "Perfect Score", emote: "/100", color: "#c9233f", xp: 150, placeholder: true, about: "Earn every other achievement." }
  ];

  // The codes are the ones in scores.sql. The icons are Phosphor Icons (MIT license)
  var STATS = [
    { code: "video", name: "Good Video", color: "#6fcf6f", about: "Votes on the videos you added: +1 for each $goodvideo, and -1 for each $badvideo.", icon: "M234,80.12A24,24,0,0,0,216,72H160V56a40,40,0,0,0-40-40,8,8,0,0,0-7.16,4.42L75.06,96H32a16,16,0," +
      "0,0-16,16v88a16,16,0,0,0,16,16H204a24,24,0,0,0,23.82-21l12-96A24,24,0,0,0,234,80.12ZM32,112H72v" +
      "88H32Z" },
    { code: "iq", name: "IQ", color: "#f59ac0", about: "Right answers in $trivia minus wrong ones, plus bonuses and losses from other games.", icon: "M212,76V72a44,44,0,0,0-74.86-31.31,3.93,3.93,0,0,0-1.14,2.8v88.72a4,4,0,0,0,6.2,3.33A47.67,47.6" +
      "7,0,0,1,167.68,128a8.18,8.18,0,0,1,8.31,7.58,8,8,0,0,1-8,8.42,32,32,0,0,0-32,32v33.88a4,4,0,0,0" +
      ",1.49,3.12,47.92,47.92,0,0,0,74.21-17.16,4,4,0,0,0-4.49-5.56A68.06,68.06,0,0,1,192,192h-7.73a8." +
      "18,8.18,0,0,1-8.25-7.47,8,8,0,0,1,8-8.53h8a51.6,51.6,0,0,0,24-5.88v0A52,52,0,0,0,212,76Zm-12,36" +
      "h-4a36,36,0,0,1-36-36V72a8,8,0,0,1,16,0v4a20,20,0,0,0,20,20h4a8,8,0,0,1,0,16ZM88,28A44.05,44.05" +
      ",0,0,0,44,72v4a52,52,0,0,0-4,94.12h0A51.6,51.6,0,0,0,64,176h7.73A8.18,8.18,0,0,1,80,183.47,8,8," +
      "0,0,1,72,192H64a67.48,67.48,0,0,1-15.21-1.73,4,4,0,0,0-4.5,5.55A47.93,47.93,0,0,0,118.51,213a4," +
      "4,0,0,0,1.49-3.12V176a32,32,0,0,0-32-32,8,8,0,0,1-8-8.42A8.18,8.18,0,0,1,88.32,128a47.67,47.67," +
      "0,0,1,25.48,7.54,4,4,0,0,0,6.2-3.33V43.49a4,4,0,0,0-1.14-2.81A43.85,43.85,0,0,0,88,28Zm8,48a36," +
      "36,0,0,1-36,36H56a8,8,0,0,1,0-16h4A20,20,0,0,0,80,76V72a8,8,0,0,1,16,0Z" },
    { code: "noon", name: "Noon Score", color: "#e0a458", about: "Duels you won with $highnoon minus the ones you lost.", icon: "M216,120a8,8,0,0,0-6.78,3.76A179.9,179.9,0,0,1,195.41,143l-1.63-8.57v0L178.32,53.07a16,16,0,0,0" +
      "-25.72-9.55l-.13.1L128,64,103.53,43.62l-.13-.1a16,16,0,0,0-25.72,9.53L62.23,134.38v0L60.59,143a" +
      "179.27,179.27,0,0,1-13.81-19.25A8,8,0,0,0,40,120a40,40,0,0,0,0,80H216a40,40,0,0,0,0-80ZM76.68,1" +
      "44H179.31l2.54,13.35a113.28,113.28,0,0,1-27.35,19C139.1,183.77,128.06,184,128,184c-.33,0-25.49-" +
      ".4-53.86-26.6Z" }
  ];

  var TIP = "Level and achievements";

  var earned = {}; // when each was earned, by code
  var scores = null; // { score, rank } by code, or null until they have loaded
  var whose = null; // the name that `earned` is for, or null until it has loaded
  var asked = 0; // counts requests, so that a slow one can't replace a newer one

  /* --- The button and the box --- */

  var button = $('<button type="button" id="v4c-achieve-open" aria-haspopup="dialog" aria-expanded="false">')
    .attr({ title: TIP, "aria-label": TIP })
    .html('<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="#fff">' +
      '<path d="M5 1.5h4.6l2.4 4.4 2.4-4.4H19l-4 7.3a7.4 7.4 0 0 0-6 0z"/>' +
      // The star is cut out of the medal
      '<path fill-rule="evenodd" d="M12 9.3a6.6 6.6 0 1 0 0 13.2 6.6 6.6 0 0 0 0-13.2z' +
      'm0 2.5 1.25 2.55 2.8.4-2.02 1.98.47 2.8L12 18.2l-2.5 1.33.47-2.8-2.02-1.98 2.8-.4z"/></svg>');

  var box = $('<div id="v4c-achieve" role="dialog" aria-label="Level and achievements" tabindex="-1" hidden>').html(
    '<div class="v4c-achieve-scroll">' +
    '<div class="v4c-achieve-card"><div class="v4c-achieve-level"><small>Level</small><b></b></div>' +
    '<div class="v4c-achieve-progress"><strong></strong>' +
    '<div class="v4c-achieve-bar" role="progressbar" aria-label="XP to the next level" aria-valuemin="0"><i></i></div>' +
    '<div class="v4c-achieve-xp"><span></span><span></span></div></div></div>' +
    '<div class="v4c-achieve-card v4c-achieve-stats"></div>' +
    '<p class="v4c-achieve-note" role="status"></p>' +
    '<div class="v4c-achieve-head"><strong>Achievements</strong><span></span></div>' +
    '<div class="v4c-achieve-grid"></div></div>').appendTo("body");

  var tip = $('<div id="v4c-achieve-tip" role="tooltip" hidden>').appendTo("body");
  var scroller = box.find(".v4c-achieve-scroll");
  var note = box.find(".v4c-achieve-note");

  STATS.forEach(function (each) {
    each.item = $('<button type="button" class="v4c-achieve-stat">').html(
      '<span><svg viewBox="0 0 256 256" width="20" height="20" aria-hidden="true"><path fill="' + each.color + '" d="' + each.icon + '"/></svg>' +
      "<b></b></span><span></span><small></small>"
    ).on("mouseenter focus click", function () { showTip(each.item, each.name, "", each.about, rankOf(each)); })
      .on("mouseleave blur", hideTip)
      .appendTo(box.find(".v4c-achieve-stats"));
    each.item.children("span").last().text(each.name);
  });

  LIST.forEach(function (each) {
    each.item = $('<button type="button" class="v4c-achieve-item">').append(
      $('<span class="v4c-achieve-portrait">')
        // An empty portrait looks better than the browser's icon for a broken picture
        .append($('<img alt="" hidden>').toggleClass("v4c-achieve-photo", !!each.photo)
          .on("error", function () { this.hidden = true; })),
      $("<span>").text(each.name)
    ).on("mouseenter focus click", function () { showTip(each.item, each.name, each.xp + " XP", each.about, state(each)); })
      .on("mouseleave blur", hideTip)
      .appendTo(box.find(".v4c-achieve-grid"));
    each.item[0].style.setProperty("--v4c-achieve-color", each.color);
    if (each.zoom) each.item[0].style.setProperty("--v4c-achieve-zoom", each.zoom);
    if (each.drop) each.item[0].style.setProperty("--v4c-achieve-drop", each.drop);
  });

  // Only for people signed in to a CyTube account, which is known once the room has connected
  function mayUse() { return CLIENT.logged_in && !CLIENT.guest; }
  function isOpen() { return !box.prop("hidden"); }

  /* --- Levels --- */

  // Returns the level, the XP earned since it began, and the XP that the whole level takes
  function levelFor(xp) {
    var level = 1;
    var needed = FIRST;
    while (xp >= needed) {
      xp -= needed;
      needed += MORE;
      level++;
    }
    return { level: level, xp: xp, needed: needed };
  }

  /* --- Drawing --- */

  function draw() {
    var ready = whose !== null;
    var has = LIST.filter(function (each) { return earned[each.code]; });
    var total = has.reduce(function (sum, each) { return sum + each.xp; }, 0);
    var at = levelFor(total);
    box.find(".v4c-achieve-level b").text(ready ? at.level : "?");
    box.find(".v4c-achieve-progress strong").text(CLIENT.name);
    box.find(".v4c-achieve-bar").attr({ "aria-valuemax": at.needed, "aria-valuenow": at.xp })
      .find("i").css("width", at.xp / at.needed * 100 + "%");
    var texts = box.find(".v4c-achieve-xp span");
    texts.eq(0).text(ready ? at.xp + " / " + at.needed + " XP" : "");
    texts.eq(1).text(ready ? at.needed - at.xp + " XP to level " + (at.level + 1) : "");
    box.find(".v4c-achieve-head span").text(ready ? has.length + " / " + LIST.length : "");
    LIST.forEach(function (each) {
      each.item.toggleClass("v4c-earned", !!earned[each.code])
        .attr("aria-label", each.name + ", " + each.xp + " XP, " + state(each) + ". " + each.about);
    });
  }

  function drawScores() {
    STATS.forEach(function (each) {
      var has = scores && scores[each.code];
      var score = scores ? String(has ? has.score : 0) : "-";
      each.item.find("b").text(score);
      each.item.find("small").text(has ? "#" + has.rank : scores ? "Unranked" : "");
      each.item.attr("aria-label", each.name + ": " + score + ". " + rankOf(each) + ". " + each.about);
    });
  }

  function rankOf(each) {
    if (!scores) return "Not loaded";
    return scores[each.code] ? "Rank #" + scores[each.code].rank + " in the room" : "Unranked";
  }

  function state(each) {
    if (earned[each.code]) return "earned " + new Date(earned[each.code]).toLocaleDateString();
    return each.placeholder ? "placeholder, can't be earned yet" : "not earned yet";
  }

  // The room's own emotes, once they have loaded
  function drawEmotes() {
    var images = {};
    (CHANNEL.emotes || []).forEach(function (emote) { images[emote.name] = emote.image.trim(); });
    LIST.forEach(function (each) {
      var img = each.item.find("img");
      var image = images[each.emote];
      img.prop("hidden", !image);
      if (image && img.attr("src") !== image) img.attr("src", image);
    });
  }

  function ask(what, about) {
    return fetch(SERVICE + what, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: KEY },
      body: JSON.stringify(about)
    }).then(function (response) {
      if (!response.ok) throw new Error(what + ": " + response.status);
      return response.json();
    });
  }

  function load() {
    var name = CLIENT.name;
    var turn = ++asked;
    if (whose !== name) {
      whose = null;
      earned = {};
      scores = null;
    }
    ask("scores_of", { in_room: CHANNEL.name, name: name }).then(function (rows) {
      if (turn !== asked) return;
      scores = {};
      rows.forEach(function (row) { scores[row.stat] = row; });
    }).catch(function (e) {
      console.warn("Could not load the scores", e); // they show as - until the next try
    }).then(function () {
      if (turn === asked) drawScores();
    });
    ask("achievements_of", { name: name }).then(function (rows) {
      if (turn !== asked) return;
      earned = {};
      rows.forEach(function (row) { earned[row.code] = row.earned_at; });
      whose = name;
      note.text("");
    }).catch(function (e) {
      if (turn !== asked) return;
      console.warn("Could not load the achievements", e);
      note.text("Your achievements could not be loaded. Close this and open it again to retry.");
    }).then(function () {
      if (turn !== asked) return;
      draw();
      place();
    });
  }

  /* --- Tooltips --- */

  function showTip(item, name, worth, about, state) {
    tip.empty().append(
      $("<strong>").text(name), $("<b>").text(worth),
      $("<p>").text(about), $("<small>").text(state.replace(/^./, function (c) { return c.toUpperCase(); }))
    ).prop("hidden", false);
    var at = item[0].getBoundingClientRect();
    var width = tip.outerWidth();
    var height = tip.outerHeight();
    var most = document.documentElement.clientWidth - width - 8;
    tip.css({
      left: Math.max(8, Math.min(at.left + at.width / 2 - width / 2, most)),
      top: at.top - height - 6 >= 4 ? at.top - height - 6 : at.bottom + 6
    });
  }
  function hideTip() { tip.prop("hidden", true); }

  /* --- Opening and closing --- */

  // Under the medal, or over it when there is more space there, such as in the phone menu
  function place() {
    if (!isOpen()) return;
    var at = button[0].getBoundingClientRect();
    if (!at.width) return close(); // the phone menu was closed
    hideTip();
    var page = document.documentElement;
    var below = page.clientHeight - at.bottom;
    var above = at.top > below;
    var middle = at.left + at.width / 2 - 4; // of the medal, which has more space on its right
    var width = box.outerWidth();
    var left = Math.max(10, Math.min(middle - width / 2, page.clientWidth - width - 10));
    scroller.css("max-height", Math.max(120, (above ? at.top : below) - 20));
    box.toggleClass("v4c-above", above).css({
      left: left,
      top: above ? "auto" : at.bottom + 4,
      bottom: above ? page.clientHeight - at.top + 4 : "auto"
    });
    box[0].style.setProperty("--v4c-arrow", Math.max(16, Math.min(middle - left, width - 16)) + "px");
  }

  function open() {
    if (!mayUse()) return;
    drawEmotes();
    load();
    draw();
    drawScores();
    box.prop("hidden", false);
    button.attr("aria-expanded", "true");
    place();
    box[0].focus({ preventScroll: true });
  }

  function close() {
    if (!isOpen()) return;
    hideTip();
    box.prop("hidden", true);
    button.attr("aria-expanded", "false");
  }

  button.on("click", function () { if (isOpen()) close(); else open(); });
  box.on("keydown", function (e) {
    if (e.key !== "Escape") return;
    close();
    button.trigger("focus");
  });
  scroller.on("scroll", hideTip);
  document.addEventListener("mousedown", function (e) {
    if (isOpen() && !box[0].contains(e.target) && !button[0].contains(e.target)) close();
  });
  window.addEventListener("resize", place);
  window.addEventListener("scroll", place, { passive: true });

  /* --- Where the button goes --- */

  function drawAccess() {
    button.prop("hidden", !mayUse());
    if (!mayUse()) close();
  }

  // Everything in this bar floats to the right, so what comes first is furthest right. suggest.js
  // and labs-menu.js move their buttons too, once the clocks are there.
  var bar = document.getElementById("nav-collapsible");
  function follow() {
    var next = document.getElementById("v4c-suggest-open") || document.getElementById("v4c-labs");
    if (next && next.parentNode === bar) {
      if (next.previousElementSibling !== button[0]) button.insertBefore(next);
    } else if (!button[0].isConnected) {
      button.appendTo(bar);
    }
  }
  if (bar) {
    new MutationObserver(follow).observe(bar, { childList: true });
    follow();
  }
  drawAccess();
  // After CyTube's own handler, which saves who it is
  socket.on("login", function () { setTimeout(drawAccess, 0); });
})();
