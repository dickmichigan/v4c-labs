/*
 * The Market: the button to the right of the medal (achievements.js). It opens a box with what people
 * unlock by levelling up, one card for each of TIERS. The outline of a card is its progress bar, which
 * fills up from the left. Only the first tier that isn't unlocked yet has progress: the viewer's XP out
 * of what its level takes. Clicking an unlocked card opens what is in it, inside the card.
 * The ones without an open() are under construction. People can unlock them already, but not open them.
 *
 * A tier stays unlocked once someone has reached its level, whatever happens to levels and XP later. The
 * database saves that, with market_for in supabase/market/table.sql, which works the level out itself.
 * If it can't be reached, the level in achievements.js counts.
 *
 * When a tier unlocks, the button pulses gold and stays gold until the box is opened, like the medal for
 * a new level. That code is goldFor in achievements.js. The same speech bubble as for a new achievement
 * also shows the tier (say in achievements.js), and clicking it opens the box there. See THE SPEECH
 * BUBBLE below. What moderators get early doesn't count.
 *
 * What the tiers do:
 *   videos   lets people who aren't moderators add age-restricted YouTube videos, and videos from TikTok,
 *            Instagram, Twitter and Bluesky, through V4CCopyAccess in restricted.js. Moderators always
 *            could, so for them it shows as unlocked at any level (moderators: true). That isn't
 *            saved, so it ends with their rank unless they have reached the level.
 * Like the rest of restricted.js, this is only checked on the viewer's page.
 *
 * Only people who are signed in to a CyTube account have the button. The labs option Achievements, which is
 * in achievements.js, hides it too. What they unlocked keeps working then. The styles are in the MARKET
 * section of room.css. To remove all of it, delete that section and the line in room.js that loads this.
 */
(function () {
  if (window.RoomMarket) return;
  window.RoomMarket = true;

  var SERVICE = "https://fpwzedjhwlpdnjwottwm.supabase.co/rest/v1/rpc/market_for";
  var KEY = "sb_publishable_SOI2ih6qGkN3uUiEPX7ncw_JB2Nv0lQ"; // meant to be public
  var MODERATOR = 2;
  var SOON = "Under Construction";

  // The codes and levels are also in supabase/market/table.sql
  var TIERS = [
    { code: "videos", level: 5, name: "Advanced Video Adding", open: fillVideos, moderators: true,
      about: "Add age-restricted YouTube videos and videos from TikTok/Instagram/Twitter/Bluesky" },
    { code: "masks", level: 10, name: "Happy Mask Shop", about: SOON },
    { code: "cards", level: 15, name: "Custom Profile Cards", about: SOON },
    { code: "morshu", level: 25, name: "Morshu's Item Shop", about: SOON },
    { code: "prestige", level: 50, name: "Prestige", about: SOON }
  ];

  // A bazaar tent with a flag
  var ICON = '<path d="M11.3 1h.9l4 1.4-3.1 1.3v1.2C14.7 8 18.2 10.3 22.5 11.500v1.300H1.500v-1.300C5.8 10.3 9.7 8 11.3 4.900z"/><path d="M3 14h18v8h-5.200c-.4-3-1.7-5.2-3.8-6.6-2.1 1.4-3.4 3.6-3.8 6.600H3z"/>';

  // The purple icons that these videos have in the playlist (RESTRICTED VIDEOS in room.css)
  var SITES = {
    youtube: '<path d="M9 6.500v11l9.5-5.500z"/>',
    tiktok: '<path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/>',
    instagram: '<path d="M12 0C8.74 0 8.333.015 7.053.072 5.775.132 4.905.333 4.14.63c-.789.306-1.459.717-2.126 1.384S.935 3.35.63 4.14C.333 4.905.131 5.775.072 7.053.012 8.333 0 8.74 0 12s.015 3.667.072 4.947c.06 1.277.261 2.148.558 2.913.306.788.717 1.459 1.384 2.126.667.666 1.336 1.079 2.126 1.384.766.296 1.636.499 2.913.558C8.333 23.988 8.74 24 12 24s3.667-.015 4.947-.072c1.277-.06 2.148-.262 2.913-.558.788-.306 1.459-.718 2.126-1.384.666-.667 1.079-1.335 1.384-2.126.296-.765.499-1.636.558-2.913.06-1.28.072-1.687.072-4.947s-.015-3.667-.072-4.947c-.06-1.277-.262-2.149-.558-2.913-.306-.789-.718-1.459-1.384-2.126C21.319 1.347 20.651.935 19.86.63c-.765-.297-1.636-.499-2.913-.558C15.667.012 15.26 0 12 0zm0 2.16c3.203 0 3.585.016 4.85.071 1.17.055 1.805.249 2.227.415.562.217.96.477 1.382.896.419.42.679.819.896 1.381.164.422.36 1.057.413 2.227.057 1.266.07 1.646.07 4.85s-.015 3.585-.074 4.85c-.061 1.17-.256 1.805-.421 2.227-.224.562-.479.96-.899 1.382-.419.419-.824.679-1.38.896-.42.164-1.065.36-2.235.413-1.274.057-1.649.07-4.859.07-3.211 0-3.586-.015-4.859-.074-1.171-.061-1.816-.256-2.236-.421-.569-.224-.96-.479-1.379-.899-.421-.419-.69-.824-.9-1.38-.165-.42-.359-1.065-.42-2.235-.045-1.26-.061-1.649-.061-4.844 0-3.196.016-3.586.061-4.861.061-1.17.255-1.814.42-2.234.21-.57.479-.96.9-1.381.419-.419.81-.689 1.379-.898.42-.166 1.051-.361 2.221-.421 1.275-.045 1.65-.06 4.859-.06l.045.03zm0 3.678c-3.405 0-6.162 2.76-6.162 6.162 0 3.405 2.76 6.162 6.162 6.162 3.405 0 6.162-2.76 6.162-6.162 0-3.405-2.76-6.162-6.162-6.162zM12 16c-2.21 0-4-1.79-4-4s1.79-4 4-4 4 1.79 4 4-1.79 4-4 4zm7.846-10.405c0 .795-.646 1.44-1.44 1.44-.795 0-1.44-.646-1.44-1.44 0-.794.646-1.439 1.44-1.439.793-.001 1.44.645 1.44 1.439z"/>',
    twitter: '<path d="M21.543 7.104c.015.211.015.423.015.636 0 6.507-4.954 14.01-14.01 14.01v-.003A13.94 13.94 0 0 1 0 19.539a9.88 9.88 0 0 0 7.287-2.041 4.93 4.93 0 0 1-4.6-3.42 4.916 4.916 0 0 0 2.223-.084A4.926 4.926 0 0 1 .96 9.167v-.062a4.887 4.887 0 0 0 2.235.616A4.928 4.928 0 0 1 1.67 3.148 13.98 13.98 0 0 0 11.82 8.292a4.929 4.929 0 0 1 8.39-4.49 9.868 9.868 0 0 0 3.128-1.196 4.941 4.941 0 0 1-2.165 2.724A9.828 9.828 0 0 0 24 4.555a10.019 10.019 0 0 1-2.457 2.549z"/>',
    bluesky: '<path d="M12 10.8c-1.087-2.114-4.046-6.053-6.798-7.995C2.566.944 1.561 1.266.902 1.565.139 1.908 0 3.08 0 3.768c0 .69.378 5.65.624 6.479.815 2.736 3.713 3.66 6.383 3.364.136-.02.275-.039.415-.056-.138.022-.276.04-.415.056-3.912.58-7.387 2.005-2.83 7.078 5.013 5.19 6.87-1.113 7.823-4.308.953 3.195 2.05 9.271 7.733 4.308 4.267-4.308 1.172-6.498-2.74-7.078a8.741 8.741 0 0 1-.415-.056c.14.017.279.036.415.056 2.67.297 5.568-.628 6.383-3.364.246-.828.624-5.79.624-6.478 0-.69-.139-1.861-.902-2.206-.659-.298-1.664-.62-4.3 1.24C16.046 4.748 13.087 8.687 12 10.8Z"/>'
  };

  // 32 by 32
  function siteIcon(site) {
    return '<rect x="2" y="2" width="28" height="28" rx="5" fill="#9533eb"/><path d="M2 25v-3h28v3a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5z" fill="#872ed4"/>' +
      '<g transform="translate(6.4 6) scale(.8)" fill="#fff">' + SITES[site] + "</g>";
  }

  /* --- The pictures on the cards, 312 by 75 --- */

  function picture(inside) {
    return '<svg class="v4c-market-art" viewBox="0 0 312 75" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + inside + "</svg>";
  }

  function drawUploads() {
    // x, y, size, turn
    var arrows = [[22, 40, 1.1, -8], [88, 8, 0.8, 6], [128, 46, 1.2, 4], [186, 4, 1, -6], [232, 40, 1.3, 8], [286, 6, 0.9, -4]].map(function (at) {
      return '<path transform="translate(' + at[0] + " " + at[1] + ") rotate(" + at[3] + ") scale(" + at[2] + ')" d="M10 0 20 10h-6v9H6v-9H0zM2 22h16v3H2z"/>';
    }).join("");
    var icons = [["youtube", 50, 30, 1, -10], ["instagram", 110, 2, 0.85, 8], ["bluesky", 160, 36, 1.05, -7], ["tiktok", 208, 6, 0.95, 9], ["twitter", 262, 36, 1.1, -8]].map(function (at) {
      return '<g transform="translate(' + at[1] + " " + at[2] + ") rotate(" + at[4] + " 16 16) scale(" + at[3] + ')">' + siteIcon(at[0]) + "</g>";
    }).join("");
    return picture('<defs><linearGradient id="v4c-market-sky" x2="1" y2="1"><stop stop-color="#2a1745"/><stop offset="1" stop-color="#5b2a8f"/></linearGradient></defs>' +
      '<rect width="312" height="75" fill="url(#v4c-market-sky)"/><g fill="#b98af0" opacity=".75">' + arrows + "</g>" + icons);
  }

  // The same for every tier that isn't built yet: a barrier and a cone, in white with the darker parts in
  // a softer white. They stay right of the longest name and under the XP
  function drawConstruction() {
    return picture('<rect width="312" height="75" fill="#33363c"/><g transform="translate(234 30)" fill="#fff">' +
      // The barrier's legs and boards, and then its stripes
      '<path opacity=".4" d="M6 0h4v36H6zM34 0h4v36h-4zM0 4h44v11H0zM0 20h44v8H0z"/>' +
      '<path d="M7 4h9L9 15H0zM25 4h9l-7 11h-9zM43 4h1v11h-8zM5.5 20h9l-5 8h-9zM23.5 20h9l-5 8h-9zM41.5 20H44v8h-7.5z"/>' +
      // The cone, with its bands and foot
      '<path d="M57 4h5l2 8h-9zM53.5 18h12l2 8h-16z"/><path opacity=".4" d="M55 12h9l1.5 6h-12zM51.5 26h16l1.5 6h-19zM47 32h25v4H47z"/></g>');
  }

  /* --- The button and the box --- */

  var button = $('<button type="button" id="v4c-market-open" title="Market" aria-label="Market" aria-haspopup="dialog" aria-expanded="false">')
    .html('<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="#fff">' + ICON + "</svg>");
  var box = $('<div id="v4c-market" role="dialog" aria-label="Market" tabindex="-1" hidden>')
    .html('<div class="v4c-market-scroll"><p class="v4c-market-note" role="status"></p></div>').appendTo("body");
  var scroller = box.children();
  var note = box.find(".v4c-market-note");

  TIERS.forEach(function (tier) {
    var id = "v4c-market-" + tier.code;
    tier.head = $('<button type="button" class="v4c-market-head">')
      .html((tier.open ? drawUploads() : drawConstruction()) +
        '<span class="v4c-market-top"><span></span><span class="v4c-market-state"></span></span><strong></strong><span></span>')
      .on("click", function () { expand(tier.card.hasClass("v4c-open") ? null : tier); });
    tier.head.find(".v4c-market-top > span").first().text("Level " + tier.level);
    tier.head.children("strong").text(tier.name);
    tier.head.children("span").last().text(tier.about);
    tier.card = $('<div class="v4c-market-card">').append(tier.head).appendTo(scroller);
    if (!tier.open) return;
    tier.head.attr({ "aria-expanded": "false", "aria-controls": id });
    var body = $('<div class="v4c-market-body" role="region">').attr("aria-label", tier.name);
    tier.open(body);
    tier.card.append($('<div class="v4c-market-more">').attr("id", id).append($("<div>").append(body)));
  });

  function fillVideos(body) {
    [["youtube", "YouTube", "age-restricted", "up to 2 hours"], ["tiktok", "TikTok"], ["instagram", "Instagram"], ["twitter", "Twitter"], ["bluesky", "Bluesky"]].forEach(function (site) {
      $('<div class="v4c-market-site">').html('<svg viewBox="0 0 32 32" aria-hidden="true">' + siteIcon(site[0]) + "</svg>")
        .append($("<span>").append($("<b>").text(site[1]), site[2] ? " " + site[2] : ""), $("<small>").text(site[3] || "up to 10 minutes"))
        .appendTo(body);
    });
    body.append($("<p>").text("Paste the link where you add any other video. Keep this page open until it joins the playlist, which can take a moment."));
  }

  /* --- What is unlocked --- */

  var saved = {}; // the tiers that the database has for `whose`, by code
  var whose = null;
  var asked = 0; // counts requests, so that a slow one can't replace a newer one
  var waitUntil = 0; // after a failed request
  var RETRY = 5 * 60 * 1000; // ms

  function mayUse() { return CLIENT.logged_in && !CLIENT.guest; }
  function isOpen() { return !box.prop("hidden"); }

  // The viewer's XP, or null until achievements.js knows it
  function total() { return window.V4CLevel ? V4CLevel.total() : null; }

  // The XP that someone has in total when they reach a level
  function xpFor(level) {
    var xp = 0;
    while (V4CLevel.levelFor(xp).level < level) xp += V4CLevel.levelFor(xp).needed;
    return xp;
  }

  function hasLevel(tier) { return total() !== null && total() >= xpFor(tier.level); }
  function isSaved(tier) { return whose === CLIENT.name && !!saved[tier.code]; }
  function isUnlocked(tier) {
    return mayUse() && (isSaved(tier) || hasLevel(tier) || !!tier.moderators && CLIENT.rank >= MODERATOR);
  }
  function canOpen(tier) { return !!tier.open && isUnlocked(tier); }

  function load() {
    var name = CLIENT.name;
    var turn = ++asked;
    return fetch(SERVICE, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: KEY },
      body: JSON.stringify({ in_room: CHANNEL.name, name: name })
    }).then(function (response) {
      if (!response.ok) throw new Error("market_for: " + response.status);
      return response.json();
    }).then(function (rows) {
      if (turn !== asked) return;
      saved = {};
      rows.forEach(function (row) { saved[row.tier] = row.unlocked_at; });
      whose = name;
      draw();
    }).catch(function (e) {
      waitUntil = Date.now() + RETRY;
      console.warn("Could not load the Market's unlocks", e); // the level still counts
    });
  }

  var gold = null; // from achievements.js, which can load after this

  // What someone got from their level, without what moderators get early
  function hasEarned(tier) { return isSaved(tier) || hasLevel(tier); }

  // Waits for the database, because someone can have tiers that are above their level
  function drawGold() {
    if (!window.V4CLevel || whose !== CLIENT.name || total() === null) return;
    gold = gold || V4CLevel.goldFor(button, "marketSeen", "Market", "you unlocked something new!", isOpen);
    if (V4CLevel.shown()) gold.show(TIERS.reduce(function (most, tier) { return hasEarned(tier) ? tier.level : most; }, 0));
    sayNew();
  }

  /* --- The speech bubble --- */

  // This browser remembers the tiers that the viewer knows about, like achievements.js does for
  // achievements. The first time, everything that they have counts as known
  var known = {}; // by key, for a browser that doesn't allow saving
  var waiting = {}; // the tiers that are in line for a bubble, by key and code
  function knownKey() { return CHANNEL.name + "_marketKnown_" + CLIENT.name; }
  function readKnown() {
    try { return JSON.parse(localStorage.getItem(knownKey())) || known[knownKey()]; } catch (e) { return known[knownKey()]; }
  }
  function saveKnown(codes) {
    known[knownKey()] = codes;
    try { localStorage.setItem(knownKey(), JSON.stringify(codes)); } catch (e) {}
  }

  function sayNew() {
    var codes = readKnown();
    var earned = TIERS.filter(hasEarned);
    // With the box open, they can see them
    if (!codes || isOpen()) return saveKnown(earned.map(function (tier) { return tier.code; }).concat(codes || []).filter(function (code, i, all) { return all.indexOf(code) === i; }));
    earned.forEach(function (tier) {
      var key = knownKey();
      var id = key + "|" + tier.code;
      if (codes.indexOf(tier.code) >= 0 || waiting[id]) return;
      waiting[id] = true;
      V4CLevel.say({
        button: button,
        label: "Market tier unlocked: " + tier.name + ", level " + tier.level,
        worth: "Level " + tier.level, name: tier.name,
        about: tier.open ? "Unlocked in the Market. Click to see what it does." : "Unlocked in the Market. It is still under construction.",
        color: "#e3bd66",
        face: $('<svg viewBox="0 0 24 24" aria-hidden="true" fill="#ffd23f">' + ICON + "</svg>"),
        show: function () {
          delete waiting[id];
          var now = readKnown() || [];
          if (key !== knownKey() || now.indexOf(tier.code) >= 0) return false; // someone else, or another tab showed it
          saveKnown(now.concat(tier.code));
          return true;
        },
        open: function () { V4CLevel.whenVisible(button, function () { reveal(tier); }); }
      });
    });
  }

  // Opens the box at a tier, which pulses
  function reveal(tier) {
    open();
    if (!isOpen()) return;
    if (canOpen(tier)) expand(tier);
    var at = tier.card[0].getBoundingClientRect();
    scroller[0].scrollTop += at.top - scroller[0].getBoundingClientRect().top - 12;
    tier.card.addClass("v4c-market-pulse").one("animationend", function () { tier.card.removeClass("v4c-market-pulse"); });
  }

  // For restricted.js
  window.V4CCopyAccess = {
    allows: function () { return isUnlocked(TIERS[0]); },
    refusal: function (kind) {
      if (!mayUse()) return kind + " videos are only for registered users who unlocked them in the Market.";
      if (total() === null && whose !== CLIENT.name) return "Your level hasn't loaded yet. Try again in a moment.";
      return kind + " videos unlock at level " + TIERS[0].level + ". See " + TIERS[0].name + " in the Market.";
    }
  };

  /* --- Drawing --- */

  function draw() {
    var xp = total();
    var next = null; // the one with progress
    drawGold();
    note.text(xp === null ? "Your level hasn't loaded yet." : "");
    TIERS.forEach(function (tier) {
      var unlocked = isUnlocked(tier);
      var done = unlocked ? 100 : 0;
      var state = unlocked ? "Unlocked" : "Locked";
      if (!unlocked && !next && xp !== null) {
        next = tier;
        var needed = xpFor(tier.level);
        done = Math.min(1, xp / needed) * 100;
        state = xp.toLocaleString() + " / " + needed.toLocaleString() + " XP";
      }
      tier.card.toggleClass("v4c-unlocked", unlocked)[0].style.setProperty("--v4c-market-done", done + "%");
      tier.head.prop("disabled", !canOpen(tier)).find(".v4c-market-state").text(state);
      tier.head.attr("aria-label", "Level " + tier.level + ", " + tier.name + ", " + state + ". " + tier.about);
      if (!canOpen(tier) && tier.card.hasClass("v4c-open")) expand(null);
    });
  }

  function expand(which) {
    TIERS.forEach(function (tier) {
      tier.card.toggleClass("v4c-open", tier === which);
      if (tier.open) tier.head.attr("aria-expanded", String(tier === which));
    });
  }

  /* --- Opening and closing --- */

  // Under the button, or over it when there is more space there, such as in the phone menu
  function place() {
    if (!isOpen()) return;
    var at = button[0].getBoundingClientRect();
    if (!at.width) return close(); // the phone menu was closed
    scroller.css("max-height", Math.max(120, Math.max(at.top, document.documentElement.clientHeight - at.bottom) - 20));
    V4CLevel.putBy(box, at);
  }

  function open() {
    if (!mayUse() || !window.V4CLevel) return;
    if (gold) gold.seen();
    load();
    draw();
    box.prop("hidden", false);
    button.attr("aria-expanded", "true");
    place();
    box[0].focus({ preventScroll: true });
  }

  function close() {
    if (!isOpen()) return;
    box.prop("hidden", true);
    button.attr("aria-expanded", "false");
    expand(null);
  }

  button.on("click", function () { if (isOpen()) close(); else open(); });
  box.on("keydown", function (e) {
    if (e.key !== "Escape") return;
    close();
    button.trigger("focus");
  });
  document.addEventListener("mousedown", function (e) {
    if (isOpen() && !box[0].contains(e.target) && !button[0].contains(e.target)) close();
  });
  window.addEventListener("resize", place);
  window.addEventListener("scroll", place, { passive: true });

  /* --- Where the button goes --- */

  // achievements.js looks for news every 30 seconds. The database is only asked when it can have some
  function update() {
    var hidden = !mayUse() || !window.V4CLevel || !V4CLevel.shown();
    button.prop("hidden", hidden);
    if (hidden) {
      close();
      if (gold) gold.hide();
    }
    if (!mayUse()) return;
    draw();
    var news = whose !== CLIENT.name || TIERS.some(function (tier) { return hasLevel(tier) && !isSaved(tier); });
    if (news && Date.now() >= waitUntil) load();
  }

  // Everything in this bar floats to the right, so what comes first is furthest right
  var bar = document.getElementById("nav-collapsible");
  function follow() {
    var medal = document.getElementById("v4c-achieve-open");
    if (medal && medal.parentNode === bar && medal.previousElementSibling !== button[0]) button.insertBefore(medal);
  }
  if (bar) {
    new MutationObserver(follow).observe(bar, { childList: true });
    follow();
  }
  update();
  window.addEventListener("v4c-level", update);
  // After CyTube's own handler, which saves who it is
  socket.on("login", function () { setTimeout(update, 0); });
})();
