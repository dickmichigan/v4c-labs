/*
 * The achievements button in the top bar: a white medal, to the right of the suggestion button. It
 * opens a box with the viewer's level, their XP, and every achievement. The ones they haven't earned
 * are faded. Pointing at one, or tapping it, shows what it is for.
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

  var SERVICE = "https://fpwzedjhwlpdnjwottwm.supabase.co/rest/v1/rpc/achievements_of";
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

  var TIP = "Level and achievements";

  var earned = {}; // when each was earned, by code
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
    '<p class="v4c-achieve-note" role="status"></p>' +
    '<div class="v4c-achieve-head"><strong>Achievements</strong><span></span></div>' +
    '<div class="v4c-achieve-grid"></div></div>').appendTo("body");

  var tip = $('<div id="v4c-achieve-tip" role="tooltip" hidden>').appendTo("body");
  var scroller = box.find(".v4c-achieve-scroll");
  var note = box.find(".v4c-achieve-note");

  LIST.forEach(function (each) {
    each.item = $('<button type="button" class="v4c-achieve-item">').append(
      $('<span class="v4c-achieve-portrait">')
        // An empty portrait looks better than the browser's icon for a broken picture
        .append($('<img alt="" hidden>').toggleClass("v4c-achieve-photo", !!each.photo)
          .on("error", function () { this.hidden = true; })),
      $("<span>").text(each.name)
    ).on("mouseenter focus click", function () { showTip(each); })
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

  function load() {
    var name = CLIENT.name;
    var turn = ++asked;
    if (whose !== name) {
      whose = null;
      earned = {};
    }
    fetch(SERVICE, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: KEY },
      body: JSON.stringify({ name: name })
    }).then(function (response) {
      if (!response.ok) throw new Error("achievements: " + response.status);
      return response.json();
    }).then(function (rows) {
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

  function showTip(each) {
    tip.empty().append(
      $("<strong>").text(each.name), $("<b>").text(each.xp + " XP"),
      $("<p>").text(each.about), $("<small>").text(state(each).replace(/^./, function (c) { return c.toUpperCase(); }))
    ).prop("hidden", false);
    var at = each.item[0].getBoundingClientRect();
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
