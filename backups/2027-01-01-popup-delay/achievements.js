/*
 * The achievements button in the top bar: a white medal, to the right of the suggestion button. It
 * opens a box with the viewer's level, their XP, and every achievement. The ones they haven't earned
 * are faded. Pointing at one, or tapping it, shows what it is for. Clicking one that they have earned
 * types its emote in the chat box, in the same way as double-clicking an emote in chat (reuse.js).
 *
 * Clicking the level opens a gold box under it, with when the viewer joined, how long they have been in
 * the room, how much of that they weren't AFK, how many videos they have added, and the 5 emotes that they
 * use the most. The bot counts all of it, and supabase/achievements/profile.sql reads it and says what it covers.
 *
 * Under that are the viewer's scores from the bot: $goodvideo, IQ and noon. Clicking one opens a
 * thin box under them with more about it, and who is right above and below the viewer in the ranking.
 * The bot copies the scores to the database every 5 minutes, and supabase/achievements/details.sql lets
 * this read them.
 *
 * When the viewer earns something, a speech bubble with it comes out of the medal for a few seconds.
 * Clicking it opens the box at that achievement. See THE SPEECH BUBBLE below.
 *
 * When the viewer reaches a new level, the medal pulses gold and stays gold until they open the box.
 * The Market's button does the same for a new tier. See THE GOLD ICONS below.
 *
 * Only people who are signed in to a CyTube account have the button.
 *
 * Two options in the labs menu (labs-menu.js) start turned on, and each viewer's choice is saved in
 * their browser. See OPTIONS below:
 *   Achievements               turned off, there is no medal, no Market and no bubble. What the viewer earns
 *                              still counts, and what they unlocked in the Market keeps working
 *   Achievement Notifications  turned off, no bubble shows for achievements or the Market. The medal and the
 *                              Market's icon still pulse and turn gold
 *
 * LIST below has every achievement. The room's bot works out who has earned them (commands/achievements.js
 * in the bot, which says how each one is earned) and the database has the result, under the same codes.
 * supabase/achievements/room.sql reads it, and table.sql says how to give someone one by hand. XP isn't
 * saved: it is the total of what someone has earned, so changing an amount below changes it for
 * everyone who has that achievement. The database needs the same amounts, for what stays unlocked in
 * the Market: supabase/market/table.sql says how to change them there.
 *
 * The bot can't see who votes, or what time it is for someone. So this tells it, in private messages
 * that don't show anywhere, when the viewer votes in a poll or to skip, when a poll ends and their option
 * lost or won, when they are still here at 4 AM, and on Christmas Day. The bot says
 * what the viewer earned in the same way, so that it shows half a second later. See TELLING THE BOT below.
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

  // Achievements that go together are side by side, from the least XP to the most, and the groups with
  // less XP come first. The order here is only the order in the box.
  // The emote has to be one of the room's. The color matches the emote: it is the outline of the
  // portrait, and a dark, greyer version is its background. photo: true crops a picture with a
  // background of its own, so that it fills the portrait. zoom and drop are for an emote with empty
  // space around it: drop moves it down to the bottom, by a part of the portrait's height.
  // center: true puts one in the middle instead of at the bottom.
  var LIST = [
    { code: "first-words", name: "First Words", emote: "/feelsyay", color: "#6aae32", xp: 10, about: "Send your first message in chat." },
    { code: "hello-there", name: "Hello There", emote: "/spede", color: "#5aa53a", xp: 10, about: "Reply to another user." },
    { code: "quotable", name: "Quotable", emote: "/imjap", center: true, color: "#b9bcc6", xp: 10, about: "$quote another user." },
    { code: "left-behind", name: "Left Behind", emote: "/starer", color: "#6a9f3a", xp: 20, about: "Send the first message after an hour of silence." },
    { code: "one-hundred", name: "100", emote: "/100", color: "#e02c55", xp: 10, about: "Be in the room with 100+ people." },
    { code: "sleeper", name: "Sleeper", emote: "/aniki", color: "#c48360", xp: 10, about: "Be AFK in the room for 24 hours total." },
    { code: "night-owl", name: "Night Owl", emote: "/sleepycat", color: "#d66766", xp: 15, about: "Still be here at 4 in the morning." },
    { code: "lil-skipper", name: "Lil' Skipper", emote: "/mysides", color: "#c67b45", xp: 15, about: "Skip your first video." },
    { code: "lil-stinker", name: "Lil' Stinker", emote: "/devil", color: "#d62c2c", xp: 15, about: "Be the last one to skip on a video." },
    { code: "soak-up", name: "Soak Up", emote: "/weed", color: "#b8475a", xp: 15, about: "Get 3+ users to join you for a $smoke." },
    { code: "drink-up", name: "Drink Up", emote: "/toast", color: "#b5382c", xp: 15, about: "Get 3+ users to join you for a $drink." },
    { code: "contrarian", name: "Contrarian", emote: "/wowlad", color: "#3d62d9", xp: 15, about: "Be on the losing side of a poll." },
    { code: "cattle", name: "Cattle", emote: "/cow", zoom: 1.5, drop: "3%", color: "#b4b4b4", xp: 15, about: "Be on the winning side of a poll." },
    { code: "i-voted", name: "I Voted", emote: "/realsmugsoy", color: "#a7b87a", xp: 25, about: "Vote in 10 polls." },
    { code: "tricked", name: "Tricked", emote: "/ateacheese", color: "#b0774a", xp: 15, about: "Get caught in an $emotetrap." },
    { code: "trickster", name: "Trickster", emote: "/cheese", color: "#ee9a2e", xp: 20, about: "Catch someone with $emotetrap." },
    { code: "master-baiter", name: "Master Baiter", emote: "/cheesespin", color: "#dcc75a", xp: 60, about: "Catch 10 users with $emotetrap." },
    { code: "quickdraw", name: "Quickdraw", emote: "/feelsnoon", color: "#c68a45", xp: 30, about: "Win a game of $highnoon." },
    { code: "dueliste", name: "Dueliste", emote: "/pepegun", color: "#62a03a", xp: 30, about: "Win 10 $highnoon duels." },
    { code: "redemption", name: "Redemption", emote: "/unjust", photo: true, color: "#c08a66", xp: 40, about: "Defeat your Rival in a game of $highnoon." },
    { code: "double-feature", name: "Double Feature", emote: "/feelspopcorn", color: "#4a68e6", xp: 25, about: "Watch 2 entire movies in one day." },
    { code: "film-enjoyer", name: "Film Enjoyer in Training", emote: "/popcorn", photo: true, color: "#b0482f", xp: 40, about: "Watch a whole movie with the room." },
    { code: "movie-night", name: "Movie Night", emote: "/cinema", photo: true, color: "#b0b0b0", xp: 50, about: "Watch 3 entire movies in one day." },
    { code: "catlike", name: "Catlike", emote: "/catbleh", color: "#d6b08c", xp: 15, about: "Post 15 different cat emotes." },
    { code: "he-did-it", name: "He Did It, He Did the Thing!", emote: "/leo", color: "#d9a040", xp: 15, about: "Post a video's top emote while it's playing." },
    { code: "join-the-spam", name: "Join the Spam!", emote: "/dancer", color: "#3fa35c", xp: 30, about: "Have 30+ emotes spammed during your video (not from you)." },
    { code: "jinx", name: "Jinx!", emote: "/feelsbehind", color: "#5f9a3c", xp: 60, about: "Type the same exact message within 5 seconds of another user." },
    { code: "emotional", name: "Emotional", emote: "/anime", color: "#dda63f", xp: 75, about: "Use 100 different emotes." },
    { code: "critic", name: "Critic", emote: "/writer", color: "#5a9f46", xp: 30, about: "Rate 50 videos with $goodvideo or $badvideo." },
    { code: "bug-chaser", name: "Bug Chaser", emote: "/roach", zoom: 1.15, drop: "9%", color: "#c0703f", xp: 50, about: "Report your first bug with the suggestion box." },
    { code: "bump-pls", name: "Bump pls", emote: "/bumppls", center: true, color: "#cc2f28", xp: 25, about: "Get your first video bumped." },
    { code: "teachers-pet", name: "Teacher's Pet", emote: "/feelsfresh", color: "#3f7fd6", xp: 25, about: "Have 25 of your videos get bumped." },
    { code: "bump-beggar", name: "Bump Beggar", emote: "/gib", color: "#6aa23f", xp: 75, about: "Have 100 of your videos get bumped." },
    { code: "hotstreak", name: "Hotstreak", emote: "/fire", color: "#e08a2a", xp: 30, about: "Have 5 videos play in a row with zero skips." },
    { code: "quality-poster", name: "Quality Poster", emote: "/impressive", color: "#c6744d", xp: 50, about: "Have 10 videos play in a row with zero skips." },
    { code: "repost", name: "Repost", emote: "/feelshacker", color: "#4fae3c", xp: 40, about: "Have one of your claimed videos replayed 10 times by other users." },
    { code: "watchable", name: "Watchable", emote: "/notbad", color: "#c9776f", xp: 75, about: "Have 10 of your videos played to the end." },
    { code: "claim-jumper", name: "Claim Jumper", emote: "/yeehaw", zoom: 1.15, drop: "10%", color: "#c6633f", xp: 20, about: "Claim your first video." },
    { code: "gold-digger", name: "Gold Digger", emote: "/ameer", color: "#b4b4b4", xp: 40, about: "Claim 25 videos." },
    { code: "monopolist", name: "Monopolist", emote: "/richfag", color: "#c6866d", xp: 100, about: "Claim 100 videos." },
    { code: "weekender", name: "Weekender", emote: "/comfer", color: "#5b63e0", xp: 30, about: "Visit the page 7 days in a row." },
    { code: "holiday-spirit", name: "Holiday Spirit", emote: "/xmasdance", color: "#4f9a2f", xp: 50, about: "Visit on Christmas Day." },
    { code: "regular", name: "Regular", emote: "/drink3", color: "#7f92b8", xp: 100, about: "Visit on 30 different days." },
    { code: "correction", name: "Correction", emote: "/reader", color: "#4c9a3a", xp: 15, about: "$selfremove one of your own videos." },
    { code: "add-videos", name: "ADD VIDEOS", emote: "/pointer", color: "#4fb84c", xp: 50, about: "Add your first video to the playlist." },
    { code: "contributor", name: "Contributor", emote: "/nicer", color: "#2a86cc", xp: 50, about: "Add 30 videos to the playlist on the same day." },
    { code: "certified-video-adder", name: "Certified Video Adder", emote: "/feelsbased", color: "#84b428", xp: 100, about: "Add 50 videos to the playlist on the same day." },
    { code: "playlist-savior", name: "Playlist Savior", emote: "/kneel", color: "#2874c6", xp: 150, about: "Add 1 hour of videos while the playlist is under 1 hour." },
    { code: "poindexter", name: "Poindexter", emote: "/dobermanny", color: "#c9624f", xp: 20, about: "Win a round of $trivia." },
    { code: "fool", name: "Fool", emote: "/brainlet2", color: "#8fb4c8", xp: 25, about: "Reach an IQ of -5." },
    { code: "genius", name: "Genius", emote: "/tosmart", color: "#7f9fcc", xp: 25, about: "Reach an IQ of 10." },
    { code: "galaxy-brain", name: "Galaxy Brain", emote: "/tosmart2", color: "#a9a9ba", xp: 100, about: "Reach an IQ of 50." },
    { code: "bell-curve", name: "Bell Curve", emote: "/tosmart4", color: "#b45fd6", xp: 300, about: "Reach an IQ of 100." },
    { code: "shitposter", name: "Shitposter", emote: "/feelsmysides", color: "#b9744a", xp: 20, about: "Get -5 points on a claimed video." },
    { code: "okay-video", name: "Okay Video", emote: "/nice", color: "#5f8fc4", xp: 25, about: "Get 5 points on a claimed video." },
    { code: "cool-video", name: "Cool Video", emote: "/cool", color: "#aebdd0", xp: 40, about: "Get 10 points on a claimed video." },
    { code: "great-video", name: "Great Video", emote: "/woohlad", color: "#3a78e0", xp: 80, about: "Get 25 points on a claimed video." },
    { code: "kino-video", name: "Kino Video", emote: "/kino", color: "#c4804f", xp: 160, about: "Get 50 points on a claimed video." },
    { code: "classic", name: "C L A S S I C", emote: "/based", photo: true, color: "#7fa3d6", xp: 300, about: "Get 100 points on a claimed video." },
    { code: "shiny", name: "Shiny", emote: "/shiny", center: true, color: "#b9b4b0", xp: 100, about: "Get a Shiny Pokemon in $pokeroll." },
    { code: "dubs", name: "Dubs", emote: "/checkem", color: "#c28a70", xp: 20, about: "Get dubs from a $roll." },
    { code: "trips", name: "Trips", emote: "/5", photo: true, color: "#ded23c", xp: 60, about: "Get trips from a $roll." },
    { code: "quads", name: "Quads", emote: "/gigago", photo: true, color: "#22d3d3", xp: 120, about: "Get quads from a $roll." },
    { code: "quints", name: "Quints", emote: "/abstractfeels", color: "#c2c6c4", xp: 240, about: "Get quints from a $roll." }
  ];

  // The codes are the ones in details.sql. The icons are Phosphor Icons (MIT license)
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

  var ME = { code: "me", name: "Your time here" }; // the level opens and closes like one of STATS
  var TOP = 5; // emotes to show

  var PAGE = 12; // achievements on a page
  var NUMBERS = 5; // page numbers to show at a time

  var TIP = "Level and achievements";

  var earned = {}; // when each was earned, by code
  var scores = null; // { score, rank, above, below, more } by code, or null until they have loaded
  var profile = null; // { joined, room_seconds, active_seconds, videos, emotes }, or null until it has loaded
  var opened = null; // the one of STATS whose details are open, or ME
  var whose = null; // the name that `earned` is for, or null until it has loaded
  var page = 1;
  var showing = null; // the one of LIST that the speech bubble opened the box for, while its tooltip is up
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
    '<div class="v4c-achieve-card v4c-achieve-me" role="button" tabindex="0" aria-expanded="false" aria-controls="v4c-achieve-profile">' +
    '<div class="v4c-achieve-level"><small>Level</small><b></b></div>' +
    '<div class="v4c-achieve-progress"><strong></strong>' +
    '<div class="v4c-achieve-bar"><i></i></div>' +
    '<div class="v4c-achieve-xp"><span></span><span></span></div></div></div>' +
    '<div class="v4c-achieve-more" id="v4c-achieve-profile"><div>' +
    '<div class="v4c-achieve-card" role="region" aria-label="Your time here"><div class="v4c-achieve-times"></div><div class="v4c-achieve-emotes"></div></div></div></div>' +
    '<div class="v4c-achieve-card v4c-achieve-stats"></div>' +
    '<div class="v4c-achieve-more" id="v4c-achieve-more"><div>' +
    '<div class="v4c-achieve-card" role="region"><div class="v4c-achieve-facts"></div><div class="v4c-achieve-reel"></div></div></div></div>' +
    '<p class="v4c-achieve-note" role="status"></p>' +
    '<div class="v4c-achieve-head"><strong>Achievements</strong><span></span></div>' +
    '<div class="v4c-achieve-grid"></div>' +
    '<div class="v4c-achieve-pages" role="group" aria-label="Pages of achievements"></div></div>').appendTo("body");

  var tip = $('<div id="v4c-achieve-tip" role="tooltip" hidden>').appendTo("body");
  var scroller = box.find(".v4c-achieve-scroll");
  var note = box.find(".v4c-achieve-note");
  var details = box.find("#v4c-achieve-more");
  var mine = box.find("#v4c-achieve-profile");

  ME.item = box.find(".v4c-achieve-me")
    .on("click", function () { openDetails(opened === ME ? null : ME); })
    .on("keydown", function (e) {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault(); // Space scrolls
      openDetails(opened === ME ? null : ME);
    });

  STATS.forEach(function (each) {
    each.item = $('<button type="button" class="v4c-achieve-stat">').html(
      '<span><svg viewBox="0 0 256 256" width="20" height="20" aria-hidden="true"><path fill="' + each.color + '" d="' + each.icon + '"/></svg>' +
      "<b></b></span><span></span><small></small>"
    ).attr({ "aria-expanded": "false", "aria-controls": "v4c-achieve-more" })
      .on("mouseenter focus", function () { showTip(each.item, each.name, "", each.about, rankOf(each)); })
      .on("mouseleave blur", hideTip)
      .on("click", function () { openDetails(opened === each ? null : each); })
      .appendTo(box.find(".v4c-achieve-stats"));
    each.item.children("span").last().text(each.name);
  });

  LIST.forEach(function (each) {
    each.item = $('<button type="button" class="v4c-achieve-item">').append(portrait(each), $("<span>").text(each.name)).on("click", function () { typeEmote(each); }) // first, because moving to the chat box hides the tooltip
      .on("mouseenter focus click", function () { showAbout(each); })
      .on("mouseleave blur", hideTip)
      .appendTo(box.find(".v4c-achieve-grid"));
    setStyle(each.item, each);
  });

  function portrait(each) {
    return $('<span class="v4c-achieve-portrait">')
      // An empty portrait looks better than the browser's icon for a broken picture
      .append($('<img alt="" hidden>').toggleClass("v4c-achieve-photo", !!each.photo).toggleClass("v4c-achieve-center", !!each.center)
        .on("error", function () { this.hidden = true; }));
  }
  function setStyle(item, each) { // for the portrait that is in it
    item[0].style.setProperty("--v4c-achieve-color", each.color);
    if (each.zoom) item[0].style.setProperty("--v4c-achieve-zoom", each.zoom);
    if (each.drop) item[0].style.setProperty("--v4c-achieve-drop", each.drop);
  }

  // The choices in the labs menu, see OPTIONS below
  var SHOWN_KEY = CHANNEL.name + "_achievements";
  var NOTIFY_KEY = CHANNEL.name + "_achievementNotifications";
  var shown = getOrDefault(SHOWN_KEY, true) !== false;
  var notify = getOrDefault(NOTIFY_KEY, true) !== false;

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

  // For market.js, which also hears "v4c-level" on the window each time that this has asked the database.
  // total() is the viewer's XP, or null until it is known
  window.V4CLevel = {
    levelFor: levelFor,
    total: function () {
      if (whose === null || whose !== CLIENT.name) return null;
      return LIST.reduce(function (sum, each) { return sum + (earned[each.code] ? each.xp : 0); }, 0);
    },
    putBy: putBy,
    goldFor: goldFor,
    shown: function () { return shown; }, // whether the viewer has the Achievements option on
    say: say,
    whenVisible: whenVisible
  };

  /* --- Drawing --- */

  function draw() {
    var ready = whose !== null;
    var has = LIST.filter(function (each) { return earned[each.code]; });
    var total = has.reduce(function (sum, each) { return sum + each.xp; }, 0);
    var at = levelFor(total);
    box.find(".v4c-achieve-level b").text(ready ? at.level : "?");
    box.find(".v4c-achieve-progress strong").text(CLIENT.name);
    ME.item.attr("aria-label", ready ? "Level " + at.level + ", " + at.xp + " of " + at.needed + " XP. " + ME.name : "Level");
    box.find(".v4c-achieve-bar i").css("width", at.xp / at.needed * 100 + "%");
    var texts = box.find(".v4c-achieve-xp span");
    texts.eq(0).text(ready ? at.xp + " / " + at.needed + " XP" : "");
    texts.eq(1).text(ready ? at.needed - at.xp + " XP to level " + (at.level + 1) : "");
    box.find(".v4c-achieve-head span").text(ready ? "Unlocked " + has.length + "/" + LIST.length : "");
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
    drawDetails();
  }

  /* --- The details under the level and the scores --- */

  function openDetails(stat) {
    hideTip();
    opened = stat;
    STATS.concat(ME).forEach(function (each) { each.item.attr("aria-expanded", String(each === stat)); });
    mine.toggleClass("v4c-open", stat === ME);
    details.toggleClass("v4c-open", !!stat && stat !== ME);
    drawDetails(); // what was open stays in it while it closes
  }

  // Each has a list of lines. A line is its text, or [text, what it says when pointed at]
  var FACTS = {
    video: function (more) {
      var top = more.top;
      if (!top) return ["No claimed videos yet"];
      return [[top.title, "Your top video: " + top.title],
        ["Score " + top.score + " \u00b7 #" + top.rank + " \u00b7 " + count(top.plays || 0, "play"),
          "Its score, its rank among all rated videos, and how often it has played since its first vote"]];
    },
    iq: function (more) {
      return [["Trivia: " + more.right + " won, " + more.wrong + " lost", "Questions you got right and wrong"],
        ["Trapped " + count(more.trapped, "user") + (more.trapped ? " (+" + more.trapped + " IQ)" : ""),
          "Who fell for your $emotetrap, for 1 IQ each"],
        ["Got trapped " + count(more.caught, "time"), "How often you fell for an $emotetrap"],
        ["Defused " + count(more.defused, "trap") + (more.defused ? " (\u2212" + more.defused * 3 + " IQ)" : ""), "Traps you got out of with $defuse, for 3 IQ each"]];
    },
    noon: function (more) {
      var duels = more.wins + more.losses;
      var rival = more.rival;
      return [["K/D: " + more.wins + "/" + more.losses + " (" + (more.wins / (more.losses || 1)).toFixed(2) + ")", "Duels you won and lost"],
        Math.round(100 * more.wins / (duels || 1)) + "% of " + count(duels, "duel") + " won",
        rival ? ["Rival: " + rival.name + " (" + rival.times + ")", rival.name + " has beaten you the most: " + count(rival.times, "time") +
            (more.known < more.losses ? ". Who won is only known for " + more.known + " of your " + more.losses + " losses" : "")] :
          more.losses ? ["Rival: not known yet", "The bot has no record of who beat you"] : "Rival: nobody has beaten you"];
    }
  };

  function count(number, what) { return number + " " + what + (number === 1 ? "" : "s"); }

  function drawDetails() {
    if (!opened) return;
    if (opened === ME) return drawProfile();
    var stat = scores && scores[opened.code];
    var facts = details.find(".v4c-achieve-facts").empty();
    var reel = details.find(".v4c-achieve-reel").empty().prop("hidden", !stat);
    details.find(".v4c-achieve-card").attr("aria-label", opened.name + " details");
    details[0].style.setProperty("--v4c-at", (STATS.indexOf(opened) + 0.5) / STATS.length);
    if (!stat) {
      facts.append($("<span>").text(scores ? "Nothing here yet" : "Not loaded"));
      return;
    }
    var image = opened.code === "video" && stat.more.top && imageOf(stat.more.top.emote);
    if (image) {
      facts.append($('<img alt="">').attr({ src: image, title: stat.more.top.emote }).on("error", function () { this.hidden = true; }));
    }
    var lines = $("<div>").appendTo(facts);
    FACTS[opened.code](stat.more).forEach(function (line) {
      lines.append($("<span>").text([].concat(line)[0]).attr("title", [].concat(line)[1] || null));
    });
    lines.toggleClass("v4c-achieve-video", opened.code === "video" && !!stat.more.top);
    // The places around the viewer's. There is nobody above the first or below the last
    [stat.above, { name: CLIENT.name, score: stat.score, rank: stat.rank }, stat.below].forEach(function (place) {
      var row = $("<div>").appendTo(reel);
      if (place) row.append($("<small>").text("#" + place.rank), $("<span>").text(place.name).attr("title", place.name), $("<b>").text(place.score));
    });
  }

  // 45 seconds is "0m", and a day and a bit "26h 10m"
  function time(seconds) {
    var minutes = Math.floor(seconds / 60);
    return (minutes >= 60 ? Math.floor(minutes / 60).toLocaleString() + "h " : "") + minutes % 60 + "m";
  }

  function drawProfile() {
    var times = mine.find(".v4c-achieve-times").empty();
    var emotes = mine.find(".v4c-achieve-emotes").empty();
    if (!profile) return void times.text("Not loaded");
    // The date has no time zone, so it is spelled out as if it were here
    var day = profile.joined && new Date(profile.joined + "T12:00:00");
    [
      [day ? day.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "Not yet", "Joined",
        "The first day that the bot saw you. Its records begin on December 10, 2026"],
      [time(profile.room_seconds), "Room time", "How long you have been in the room, counted since January 1, 2027"],
      [time(profile.active_seconds), "Active time", "How much of that you weren't AFK"],
      [profile.videos === undefined ? "-" : profile.videos.toLocaleString(), "Videos added", "Every video that you added since December 10, 2026"]
    ].forEach(function (each) {
      times.append($("<div>").attr("title", each[2]).append($("<b>").text(each[0]), $("<small>").text(each[1])));
    });
    var top = profile.emotes.filter(function (each) { return imageOf(each.name); }).slice(0, TOP);
    top.forEach(function (each) {
      emotes.append($("<div>").attr("title", each.name + ": " + count(each.uses, "use") + ". Using it more than once within 5 minutes counts as one")
        .append($("<img>").attr({ src: imageOf(each.name), alt: each.name }), $("<small>").text(each.uses.toLocaleString())));
    });
    if (!top.length) emotes.append($("<small>").text("No emotes used yet"));
  }

  // The picture of one of the room's emotes, if it has it
  function imageOf(name) {
    var emote = (CHANNEL.emotes || []).filter(function (each) { return each.name === name; })[0];
    return emote && emote.image.trim();
  }

  function rankOf(each) {
    if (!scores) return "Not loaded";
    return scores[each.code] ? "Rank #" + scores[each.code].rank + " in the room" : "Unranked";
  }

  function state(each) {
    if (earned[each.code]) return "earned " + new Date(earned[each.code]).toLocaleDateString();
    return "not earned yet";
  }

  // The room's own emotes, once they have loaded
  function drawEmotes() {
    var images = {};
    (CHANNEL.emotes || []).forEach(function (emote) { images[emote.name] = emote.image.trim(); });
    onPage().forEach(function (each) { // the others load once someone goes to their page
      var img = each.item.find("img");
      var image = images[each.emote];
      img.prop("hidden", !image);
      if (image && img.attr("src") !== image) img.attr("src", image);
    });
  }

  // Only if they have earned it, and the room has the emote
  function typeEmote(each) {
    var known = (CHANNEL.emotes || []).some(function (emote) { return emote.name === each.emote; });
    if (earned[each.code] && known && window.V4CReuse) V4CReuse.type(each.emote);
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
      profile = null;
    }
    ask("profile_for", { in_room: CHANNEL.name, name: name }).then(function (rows) {
      if (turn !== asked) return;
      profile = rows[0];
      if (opened === ME) drawProfile();
    }).catch(function (e) {
      console.warn("Could not load the profile", e);
    });
    ask("score_details", { in_room: CHANNEL.name, name: name }).then(function (rows) {
      if (turn !== asked) return;
      scores = {};
      rows.forEach(function (row) { scores[row.stat] = row; });
    }).catch(function (e) {
      console.warn("Could not load the scores", e); // they show as - until the next try
    }).then(function () {
      if (turn === asked) drawScores();
    });
    ask("achievements_for", { in_room: CHANNEL.name, name: name }).then(function (rows) {
      if (turn !== asked) return;
      receiveEarned(name, rows);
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

  // What the bot just told this page, by code, until the database has it too, which takes a few seconds
  var early = {};
  var earlyFor = null; // whose they are

  function receiveEarned(name, rows) {
    earned = {};
    rows.forEach(function (row) {
      earned[row.code] = row.earned_at;
      if (earlyFor === name) delete early[row.code];
    });
    if (earlyFor === name) Object.assign(earned, early);
    whose = name;
    showEarned();
  }

  // The bot says it as soon as it has saved it. See TELLING THE BOT
  function earnNow(codes) {
    if (earlyFor !== CLIENT.name) early = {};
    earlyFor = CLIENT.name;
    codes.forEach(function (code) {
      var known = LIST.some(function (each) { return each.code === code; });
      if (known && !(whose === CLIENT.name && earned[code])) early[code] = new Date().toISOString();
    });
    if (whose !== CLIENT.name) return check(); // nothing has loaded yet
    Object.assign(earned, early);
    showEarned();
    if (isOpen()) draw();
  }

  function showEarned() {
    window.dispatchEvent(new Event("v4c-level")); // for market.js
    if (shown) gold.show(levelFor(V4CLevel.total()).level);
    findNew();
  }

  /* --- The gold icons --- */

  // Makes a button pulse gold when a number goes up, such as the viewer's level, and stay gold until its
  // box is opened. This browser remembers the number that they have seen, so that a refresh keeps the
  // gold and doesn't pulse again. The first time, the number that they have counts as seen. On a phone,
  // the button of the menu that they are in turns gold too.
  //   tip, news   the button's tooltip, and what is added to it while it is gold
  //   isOpen()    whether its box is open, so that there is nothing to tell
  // Call show(number) whenever the number is known, and seen() when the box opens.
  function goldFor(button, key, tip, news, isOpen) {
    var latest = null;
    var memory = {}; // by name, for a browser that doesn't allow saving
    function at() { return CHANNEL.name + "_" + key + "_" + CLIENT.name; }
    function read() {
      try { return JSON.parse(localStorage.getItem(at())) || memory[at()]; } catch (e) { return memory[at()]; }
    }
    function save(seen, pulsed) {
      memory[at()] = { seen: seen, pulsed: pulsed };
      try { localStorage.setItem(at(), JSON.stringify(memory[at()])); } catch (e) {}
    }

    function paint(on, pulse) {
      var label = on ? tip + " - " + news : tip;
      button.toggleClass("v4c-gold", on).attr({ title: label, "aria-label": label });
      var menu = $(MENU).first().toggleClass("v4c-gold", $("#nav-collapsible > .v4c-gold:not([hidden])").length > 0);
      if (!on) button.add(menu).removeClass("v4c-gold-pulse");
      if (pulse) {
        button.add(menu).addClass("v4c-gold-pulse").off("animationend.v4cGold").on("animationend.v4cGold", function (e) {
          if (e.target === this) $(this).removeClass("v4c-gold-pulse");
        });
      }
    }

    return {
      show: function (number) {
        latest = number;
        var was = read();
        if (!was || isOpen()) return this.seen();
        var on = number > was.seen;
        var pulse = on && number > was.pulsed;
        if (pulse) save(was.seen, number);
        paint(on, pulse);
      },
      seen: function () {
        var was = read();
        if (latest !== null) save(Math.max(latest, was ? was.seen : 0), latest);
        paint(false);
      },
      hide: function () { paint(false); } // until the next show, which knows that it pulsed already
    };
  }

  var gold = goldFor(button, "levelSeen", TIP, "you reached a new level!", isOpen);

  /* --- The speech bubble --- */

  var CHECK = 30000; // ms between looks for something new, while the page is showing
  var DELAY = 500; // ms before the viewer sees something new
  var STAY = 10000; // ms that the bubble stays, unless the mouse is on it
  var STAY_MORE = 2000; // ms longer for each row after the first, up to ROWS
  var ROWS = 4; // how many rows fit before the bubble scrolls. Also in room.css
  var ABOUT = 4000; // ms that the tooltip stays after clicking it
  var MENU = ".navbar-toggle"; // on a phone, the medal is in the menu that this opens

  var fresh = []; // what the viewer just earned and hasn't been shown yet
  var others = []; // what other scripts have to say, after those
  var said = null; // the first one in the bubble
  var rows = $(); // where the bubble has them
  var leaving = 0;
  var coming = 0; // the timer for DELAY
  var bubble = $('<div id="v4c-achieve-new" role="status">').appendTo("body");

  // This browser remembers which ones the viewer knows about, so that one earned while they were away
  // still shows, and a reload doesn't repeat any. The first time, everything they have counts as known.
  var known = {}; // by name, for a browser that doesn't allow saving
  function seenBy(name) {
    try { return JSON.parse(localStorage.getItem(seenKey(name))) || known[name]; } catch (e) { return known[name]; }
  }
  function seenKey(name) { return CHANNEL.name + "_achievementsSeen_" + name; }
  function saveSeen(name, codes) {
    known[name] = codes;
    try { localStorage.setItem(seenKey(name), JSON.stringify(codes)); } catch (e) {}
  }

  function findNew() {
    var seen = seenBy(whose);
    if (!seen) return saveSeen(whose, Object.keys(earned));
    if (!shown || !notify) { // without a bubble, these count as known, so that they don't all show later
      fresh = [];
      return saveSeen(whose, seen.concat(Object.keys(earned).filter(function (code) { return seen.indexOf(code) < 0; })));
    }
    fresh = LIST.filter(function (each) { return earned[each.code] && seen.indexOf(each.code) < 0; })
      .sort(function (a, b) { return new Date(earned[a.code]) - new Date(earned[b.code]); });
    sayNext();
  }

  function check() {
    if (!mayUse() || document.hidden || isOpen()) return;
    var name = CLIENT.name;
    var turn = asked;
    ask("achievements_for", { in_room: CHANNEL.name, name: name }).then(function (rows) {
      if (turn === asked && name === CLIENT.name) receiveEarned(name, rows); // otherwise the box has asked since
    }).catch(function (e) {
      console.warn("Could not look for new achievements", e);
    });
  }

  // For market.js, which has a bubble for a new tier:
  //   button                the button that it comes out of
  //   label                 what it says to screen readers
  //   worth, name, about    the gold words on the right, the title and the text
  //   color, face           the color of the portrait, and the picture in it, as a jQuery object
  //   show()                called when it is about to show. It doesn't if this returns false
  //   open()                called when it is clicked
  function say(news) {
    if (!notify || !shown) return news.show(); // so that it counts as shown
    others.push(news);
    sayNext();
  }

  // What the bubble comes out of: its button, or the button of the phone menu that it is in. Nothing
  // while neither is on the screen, and then it waits
  function mouth(each) {
    if (document.fullscreenElement) return null;
    return [(each.button || button)[0], $(MENU)[0]].filter(function (each) {
      var at = each && each.getBoundingClientRect();
      return at && at.width && at.bottom > 0 && at.top < document.documentElement.clientHeight;
    })[0];
  }

  // What came at the same time, or while the bubble is up, is in one bubble, with a row for each. What
  // comes out of another button waits for its turn
  function sayNext() {
    if (!coming && (fresh.length || others.length)) coming = setTimeout(sayNow, DELAY);
  }
  function sayNow() {
    coming = 0;
    if (isOpen() || document.hidden) return;
    while (fresh.length || others.length) {
      var from = mouth(fresh[0] || others[0]);
      if (!from || (said && from !== mouth(said))) return;
      var news = fresh.length ? newsOf(fresh.shift()) : others.shift();
      if (news.show()) addRow(news);
    }
  }

  function addRow(news) {
    if (!said) {
      said = news;
      rows = $('<div class="v4c-achieve-rows">');
      $('<div class="v4c-achieve-say">').append($("<p>"), rows)
        .on("mouseenter focusin", function () { clearTimeout(leaving); })
        .on("mouseleave focusout", leaveSoon)
        .appendTo(bubble.empty());
    }
    var row = $('<button type="button">').attr("aria-label", news.label)
      .append($('<span class="v4c-achieve-portrait">').append(news.face),
        $("<span>").append($("<b>").text(news.worth), $("<strong>").text(news.name), $("<span>").text(news.about)))
      .on("click", function () { stopSaying(); news.open(); });
    setStyle(row, news);
    rows.append(row);
    var count = rows.children().length;
    rows.prev().text(count > ROWS ? count + " unlocked" : ""); // the rest are further down
    placeBubble();
    if (!bubble.find(":hover, :focus").length) leaveSoon();
  }

  function newsOf(each) {
    var face = portrait(each).children();
    var image = imageOf(each.emote);
    if (image) face.attr("src", image).prop("hidden", false);
    return {
      label: "Achievement unlocked: " + each.name + ", " + each.xp + " XP. " + each.about,
      worth: each.xp + " XP", name: each.name, about: each.about,
      color: each.color, zoom: each.zoom, drop: each.drop, face: face,
      show: function () {
        var seen = seenBy(whose) || [];
        if (seen.indexOf(each.code) >= 0) return false; // another tab showed it
        saveSeen(whose, seen.concat(each.code));
        return true;
      },
      open: function () { reveal(each); }
    };
  }

  function leaveSoon() {
    clearTimeout(leaving);
    leaving = setTimeout(function () {
      stopSaying();
      sayNext();
    }, STAY + Math.min(rows.children().length - 1, ROWS) * STAY_MORE);
  }
  function stopSaying() {
    clearTimeout(leaving);
    said = null;
    bubble.empty();
  }
  function placeBubble() {
    var from = said && mouth(said);
    bubble.css("visibility", from ? "" : "hidden");
    if (from) putBy(bubble, from.getBoundingClientRect());
  }

  // Opens the box at an achievement, which pulses while its tooltip shows
  function reveal(each) {
    whenVisible(button, function () { showAt(each); });
  }
  // Right away, unless the button is in the phone menu, which has to open first
  function whenVisible(button, then) {
    if (button[0].getBoundingClientRect().width) return then();
    $("#nav-collapsible").one("shown.bs.collapse", function () { if (button[0].getBoundingClientRect().width) then(); });
    $(MENU).first().trigger("click");
  }
  function showAt(each) {
    open();
    if (!isOpen()) return;
    goTo(Math.floor(LIST.indexOf(each) / PAGE) + 1);
    var at = each.item[0].getBoundingClientRect();
    var around = scroller[0].getBoundingClientRect();
    scroller[0].scrollTop += at.top + at.height / 2 - around.top - around.height / 2;
    each.item.addClass("v4c-achieve-pulse").one("animationend", function () { each.item.removeClass("v4c-achieve-pulse"); });
    showing = each;
    refreshTip();
    setTimeout(function () { if (showing === each) hideTip(); }, ABOUT);
  }

  setInterval(check, CHECK);
  setInterval(function () { // the medal can come and go without an event, such as in cinema mode
    if (said) placeBubble();
    sayNext();
  }, 1000);
  document.addEventListener("visibilitychange", check);

  /* --- Telling the bot --- */

  var BOT = "Gregore";
  var COMMAND = "$achievements ";
  var LOOK = 30000; // ms between looks at the clock
  var SLEPT = 10 * 60 * 1000; // ms without a look after which the device was asleep, so nobody was here

  var video = window.PLAYER ? PLAYER.mediaId : ""; // the one that is playing
  var votedIn = 0; // the time of the last poll that the bot was told about
  var choice = null; // { poll, option, counts }: what the viewer voted for in the poll that is open
  var due = {}; // what the clock says to tell it, once it is in the room
  var lastLook = new Date();
  var festive = false; // whether it knows that the viewer is here for Christmas

  // The bot answers "here" with "$achievements earned CODE CODE" whenever the viewer earns something, so
  // that it shows right away. It only does that for people whose page said so, because that is what hides
  // it. The bot forgets them when they or the bot leave, so this says it again then, and now and then.
  var HERE_AGAIN = 10 * 60 * 1000; // ms
  var here = 0; // when it last said so
  function sayHere() {
    if (Date.now() - here > HERE_AGAIN && socket.connected !== false && tell("here")) here = Date.now();
  }
  function forgetHere() { here = 0; }
  setInterval(sayHere, 1000);
  socket.on("disconnect", forgetHere);
  socket.on("login", forgetHere);
  // Not with socket.on, because connection.js keeps short trips from the other scripts and only calls this
  var addUser = Callbacks.addUser;
  Callbacks.addUser = function (data) {
    if (data && isBot(data.name)) forgetHere();
    return addUser.apply(this, arguments);
  };

  var told = 0; // when something was last sent
  function tell(what) {
    if (!mayUse() || !findUserlistItem(BOT)) return false;
    told = Date.now();
    socket.emit("pm", { to: BOT, msg: COMMAND + what, meta: {} });
    return true;
  }

  // The same as videoCode in the bot, because a link can be too long for a message
  function videoCode(id) {
    var n = 5381;
    for (var i = 0; i < String(id).length; i++) n = (n * 33 + String(id).charCodeAt(i)) >>> 0;
    return n.toString(36);
  }

  // The vote itself goes first. So if it is the last one that a skip needs, the bot hears about it just
  // after the video changed, which is how it knows.
  var send = socket.emit;
  socket.emit = function (event) {
    var skipping = event === "voteskip" && hasPermission("voteskip") && video;
    var result = send.apply(this, arguments);
    if (skipping) tell("skip " + videoCode(skipping));
    if (event === "vote" && hasPermission("pollvote")) {
      var poll = $("#pollwrap .well.active .label").data("timestamp");
      if (poll !== votedIn && tell("vote")) votedIn = poll;
      choice = { poll: poll, option: arguments[1] && arguments[1].option, counts: [] };
    }
    return result;
  };

  // CyTube sends people their own private messages back, which opens a window for them. It writes who they
  // were for in small letters. None of what goes between this and the bot may show, so this also
  // leaves out anything about it from the bot, and the error for when the bot has just left.
  function isBot(name) { return String(name).toLowerCase() === BOT.toLowerCase(); }
  function isOurs(event, data) {
    if (!data) return false;
    if (event === "errorMsg") return Date.now() - told < 5000 && /^PM failed: gregore isn't/i.test(data.msg);
    if (event !== "pm") return false;
    var text = String(data.msg).replace(/<[^>]*>/g, "").trim();
    return data.username === CLIENT.name ? isBot(data.to) && text.indexOf(COMMAND) === 0
      : isBot(data.username) && text.indexOf(COMMAND.trim()) >= 0;
  }

  var receive = socket.onevent;
  socket.onevent = function (packet) {
    var event = packet.data && packet.data[0];
    var data = packet.data && packet.data[1];
    if (event === "changeMedia" && data) video = data.id;
    if (event === "updatePoll" && data && choice) choice.counts = data.counts;
    if (event === "closePoll" || (event === "newPoll" && data && choice && data.timestamp !== choice.poll)) pollEnded();
    if (isOurs(event, data)) {
      var news = event === "pm" && data.username !== CLIENT.name && /\$achievements earned ([a-z -]+)/.exec(data.msg);
      if (news) earnNow(news[1].trim().split(/ +/));
      return;
    }
    return receive.call(this, packet);
  };

  // Until January 1, 2027 they did show, so this takes them out of the saved messages and the window. The
  // keys are the ones in PRIVATE MESSAGE WINDOWS in room.js
  (function cleanUp() {
    function change(key, fn) {
      try {
        var old = JSON.parse(localStorage.getItem(key));
        if (!Array.isArray(old)) return null;
        var kept = old.filter(fn);
        if (kept.length < old.length) localStorage.setItem(key, JSON.stringify(kept));
        return { gone: old.length - kept.length, left: kept.length };
      } catch (e) { return null; }
    }
    [BOT, BOT.toLowerCase()].forEach(function (name) {
      var saved = change(CHANNEL.name + "_BetterPM_History_" + name, function (message) {
        return !message || String(message.msg).replace(/<[^>]*>/g, "").trim().indexOf(COMMAND) !== 0;
      });
      if (!saved || !saved.gone) return;
      var pm = $("#pm-" + name);
      pm.find(".pm-buffer").children().filter(function () { return $(this).text().indexOf(COMMAND) >= 0; }).remove();
      if (saved.left) return;
      ["_BetterPM_PrevOpen", "_pmUnread"].forEach(function (key) {
        change(CHANNEL.name + key, function (open) { return open !== name; });
      });
      pm.find(".close").trigger("click");
    });
  })();

  // Hidden results are "?" until the poll closes, and CyTube sends the real ones just before that
  function pollEnded() {
    if (!choice) return;
    var counts = (choice.counts || []).map(Number);
    var mine = counts[choice.option];
    var others = counts.filter(function (count, option) { return option !== choice.option; });
    var best = Math.max.apply(null, others);
    if (mine < best) tell("lost " + choice.poll);
    // A tie has no winning side, and neither does a poll where nobody else voted
    else if (mine > best && (mine > 1 || best > 0)) tell("won " + choice.poll);
    choice = null;
  }

  function lookAtClock() {
    var now = new Date();
    if (now.getHours() === 4 && lastLook.getHours() === 3 && now - lastLook < SLEPT) due.night = true;
    if (now.getMonth() === 11 && now.getDate() === 25 && !festive) festive = due.xmas = true;
    lastLook = now;
    Object.keys(due).forEach(function (what) { if (tell(what)) delete due[what]; });
  }
  lookAtClock();
  setInterval(lookAtClock, LOOK);

  /* --- Pages --- */

  var pages = Math.ceil(LIST.length / PAGE);
  var grid = box.find(".v4c-achieve-grid");
  var pager = box.find(".v4c-achieve-pages").prop("hidden", pages < 2);

  function onPage() { return LIST.slice((page - 1) * PAGE, page * PAGE); }

  // path is the arrow, or nothing for a page number. to() is the page that it goes to
  function addPageButton(label, path, to) {
    return $('<button type="button">').attr({ title: label, "aria-label": label })
      .html(path ? '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="' + path +
        '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' : "")
      .on("click", function () { goTo(to()); })
      .appendTo(pager);
  }
  var first = addPageButton("First page", "M8 3.5 3.5 8 8 12.5M13 3.5 8.5 8 13 12.5", function () { return 1; });
  var previous = addPageButton("Previous page", "M10.5 3.5 6 8l4.5 4.5", function () { return page - 1; });
  var numbers = [];
  for (var i = 0; i < Math.min(NUMBERS, pages); i++) numbers.push(addNumber());
  var next = addPageButton("Next page", "M5.5 3.5 10 8l-4.5 4.5", function () { return page + 1; });
  var last = addPageButton("Last page", "M8 3.5 12.5 8 8 12.5M3 3.5 7.5 8 3 12.5", function () { return pages; });

  function addNumber() {
    var number = addPageButton("", "", function () { return Number(number.text()); });
    return number;
  }

  function goTo(number) {
    page = Math.max(1, Math.min(number, pages));
    hideTip();
    // Keeps the tallest page's height, so that the buttons stay under the mouse
    grid.css("min-height", Math.max(parseFloat(grid.css("min-height")) || 0, grid.height()));
    drawPage();
    drawEmotes();
    // An arrow that was just turned off can't keep the focus, and Escape wouldn't work without it
    if ($(document.activeElement).is(":disabled")) box[0].focus({ preventScroll: true });
  }

  function drawPage() {
    var visible = onPage();
    LIST.forEach(function (each) { each.item.prop("hidden", visible.indexOf(each) < 0); });
    // The current page is in the middle, except near either end
    var start = Math.max(1, Math.min(page - Math.floor(NUMBERS / 2), pages - numbers.length + 1));
    numbers.forEach(function (number, i) {
      var label = "Page " + (start + i);
      number.text(start + i).attr({ title: label, "aria-label": label, "aria-current": start + i === page ? "page" : null });
    });
    first.add(previous).prop("disabled", page === 1);
    next.add(last).prop("disabled", page === pages);
  }
  drawPage();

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
  function showAbout(each) { showTip(each.item, each.name, each.xp + " XP", each.about, state(each)); }
  function hideTip() {
    showing = null;
    tip.prop("hidden", true);
  }
  // After something moved
  function refreshTip() { if (showing) showAbout(showing); else hideTip(); }

  /* --- Opening and closing --- */

  // Under the medal, or over it when there is more space there, such as in the phone menu
  function place() {
    if (!isOpen()) return;
    var at = button[0].getBoundingClientRect();
    if (!at.width) return close(); // the phone menu was closed
    scroller.css("max-height", Math.max(120, Math.max(at.top, document.documentElement.clientHeight - at.bottom) - 20));
    putBy(box, at);
    refreshTip();
  }

  // at is where the medal is
  function putBy(item, at) {
    var page = document.documentElement;
    var above = at.top > page.clientHeight - at.bottom;
    var middle = at.left + at.width / 2 - 4; // of the medal, which has more space on its right
    var width = item.outerWidth();
    var left = Math.max(10, Math.min(middle - width / 2, page.clientWidth - width - 10));
    item.toggleClass("v4c-above", above).css({
      left: left,
      top: above ? "auto" : at.bottom + 4,
      bottom: above ? page.clientHeight - at.top + 4 : "auto"
    });
    item[0].style.setProperty("--v4c-arrow", Math.max(16, Math.min(middle - left, width - 16)) + "px");
  }

  function open() {
    if (!mayUse()) return;
    stopSaying();
    gold.seen();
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
    LIST.forEach(function (each) { each.item.removeClass("v4c-achieve-pulse"); });
    box.prop("hidden", true);
    button.attr("aria-expanded", "false");
    openDetails(null);
  }

  button.on("click", function () { if (isOpen()) close(); else open(); });
  box.on("keydown", function (e) {
    if (e.key !== "Escape") return;
    close();
    button.trigger("focus");
  });
  scroller.on("scroll", refreshTip).on("wheel touchmove", hideTip);
  document.addEventListener("mousedown", function (e) {
    if (isOpen() && !box[0].contains(e.target) && !button[0].contains(e.target)) close();
  });
  function placeBoth() {
    place();
    placeBubble();
  }
  window.addEventListener("resize", placeBoth);
  window.addEventListener("scroll", placeBoth, { passive: true });

  /* --- Options --- */

  function setShown(on) {
    shown = on;
    setOpt(SHOWN_KEY, on);
    button.prop("hidden", !shown || !mayUse());
    if (!on) {
      close();
      gold.hide();
      stopWaiting();
    }
    window.dispatchEvent(new Event("v4c-level")); // market.js hides or shows its button too
    if (on && V4CLevel.total() !== null) gold.show(levelFor(V4CLevel.total()).level);
  }

  function setNotify(on) {
    notify = on;
    setOpt(NOTIFY_KEY, on);
    if (!on) stopWaiting();
  }

  // Closes the bubble. What was waiting for one counts as known
  function stopWaiting() {
    stopSaying();
    if (whose !== null && whose === CLIENT.name) findNew();
    others.splice(0).forEach(function (news) { news.show(); });
  }

  // The menu can still be loading. Their keys aren't in ORDER in labs-menu.js, because labs/publish.sh
  // leaves the achievements out. So they are at the bottom of the menu, in this order
  var tries = 0;
  (function addOptions() {
    if (window.RoomLabsMenu) {
      RoomLabsMenu.add("achievements", "Achievements", function (option) { setShown(option.value); }, shown);
      RoomLabsMenu.add("achievementNotifications", "Achievement Notifications", function (option) { setNotify(option.value); }, notify);
    } else if (++tries < 240) {
      setTimeout(addOptions, 250);
    }
  })();

  /* --- Where the button goes --- */

  function drawAccess() {
    button.prop("hidden", !shown || !mayUse());
    if (mayUse()) return check();
    close();
    stopSaying();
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
