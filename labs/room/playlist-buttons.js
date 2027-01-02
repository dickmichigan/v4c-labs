/*
 * Makes "Hide playlist buttons by default" in Options work for moderators and up, and right away.
 *
 * The buttons are the ones under each video in the playlist (Play, Queue Next and so on). Two
 * options decide about them: CyTube's own in Options > Playback, and the v4c script's "Show Playlist
 * Mod Buttons" in Hide Options. For moderators the v4c script always follows its own, which starts
 * on, so CyTube's did nothing. This keeps the two the same: changing either one changes both. If
 * they already disagree when the room opens, the buttons are hidden, because that had to be chosen.
 *
 * CyTube also only follows its own option after a refresh. This redraws the playlist when it is saved.
 *
 * Right-clicking a video still opens its buttons.
 *
 * It also marks the playlist while the v4c script's "Toggle playlist collapse" button has hidden all
 * the buttons, and each video whose own buttons are hidden or missing, for THIN PLAYLIST ROWS in
 * room.css. That section needs this file.
 *
 * And it cleans up after videos that move, which kept the layout they had, tall or thin, when the
 * buttons were later hidden or shown. That garbled the playlist.
 *
 * To remove it, delete the line in room.js that loads this file.
 */
(function () {
  if (window.RoomPlaylistButtons || !window.saveUserOptions) return;
  window.RoomPlaylistButtons = true;

  /* --- Toggle playlist collapse --- */

  // The v4c script adds the button later, and handles the click before it gets here
  var queue = $("#queue");
  function markCollapsed() { queue.toggleClass("v4c-collapsed", queue.data("shrink") === true); }
  $("#plcontrol").on("click", "#shrinkplaylist", markCollapsed);
  markCollapsed();

  /* --- Videos without buttons showing --- */

  // The buttons that open with a right click count as showing while they slide, in jQuery's wrapper
  var SHOWING = ".btn-group:not(.pull-left, [style*='none']), .ui-effects-wrapper";
  function markThin(row) {
    if (row.nodeType !== 1) return;
    row.classList.toggle("v4c-thin", !Array.prototype.some.call(row.children, function (part) {
      return part.matches(SHOWING);
    }));
  }

  // This runs before the browser draws the change
  var list = queue[0];
  if (list) {
    new MutationObserver(function (records) {
      var rows = new Set();
      records.forEach(function (record) {
        if (record.target === list) record.addedNodes.forEach(function (row) { rows.add(row); });
        else if (record.target.parentNode === list) rows.add(record.target);
        else if (record.target.parentNode && record.target.parentNode.parentNode === list) rows.add(record.target.parentNode);
      });
      rows.forEach(markThin);
    }).observe(list, { childList: true, subtree: true, attributes: true, attributeFilter: ["style"] });
    Array.prototype.forEach.call(list.children, markThin);
  }

  /* --- Videos that move --- */

  // CyTube's animation leaves the row's display written on the row itself, which wins over room.css
  var siteMove = window.playlistMove;
  window.playlistMove = function (from, after, done) {
    return siteMove.call(this, from, after, function () {
      $(".pluid-" + from).css("display", "");
      return done.apply(this, arguments);
    });
  };

  /* --- The two options --- */

  var MODERATOR = 2; // the v4c script's option is only for this rank and up
  var KEY = CHANNEL.name + "_displayOpts"; // where the v4c script saves Hide Options
  var ready = false; // whether the two options have been compared

  function hasBoth() { return CLIENT.rank >= MODERATOR && !!CLIENT.displayOptsFns; }

  // Makes the v4c script's option match, in its window too, because it saves what that shows
  function matchHideOptions(hide) {
    if (CLIENT.displayOpts.buttons.modbtns === !hide) return;
    CLIENT.displayOpts.buttons.modbtns = !hide;
    $("#disopt-buttons-modbtns").prop("checked", !hide);
    localStorage.setItem(KEY, JSON.stringify(CLIENT.displayOpts));
  }

  /* --- Saving Options --- */

  var siteSave = window.saveUserOptions;
  window.saveUserOptions = function () {
    var hid = USEROPTS.qbtn_hide;
    var old = USEROPTS.qbtn_idontlikechange;
    siteSave.apply(this, arguments);
    if (hasBoth()) matchHideOptions(USEROPTS.qbtn_hide);
    if (USEROPTS.qbtn_hide !== hid || USEROPTS.qbtn_idontlikechange !== old) rebuildPlaylist();
  };

  /* --- Saving Hide Options, and opening the room --- */

  function start() {
    if (ready || !hasBoth()) return;
    ready = true;

    // The v4c script has already changed CyTube's option on this page, but not the saved one
    var hide = getOrDefault("qbtn_hide", false) === true || CLIENT.displayOpts.buttons.modbtns === false;
    matchHideOptions(hide);
    if (USEROPTS.qbtn_hide !== hide) {
      USEROPTS.qbtn_hide = hide;
      rebuildPlaylist();
    }

    // The v4c script changes CyTube's option and redraws the playlist by itself, but doesn't save
    // CyTube's. Showing the buttons has to be saved, or they would be hidden again next time.
    // Hiding isn't, because CyTube's option is for all rooms and Hide Options is only for this one.
    var hideOptions = CLIENT.displayOptsFns;
    var saveHideOptions = hideOptions.save;
    hideOptions.save = function () {
      var hid = USEROPTS.qbtn_hide;
      saveHideOptions.apply(this, arguments);
      if (hid && !USEROPTS.qbtn_hide) setOpt("qbtn_hide", false);
    };
  }

  var tries = 0;
  (function wait() { // for the v4c script, and for CyTube to say who the viewer is
    start();
    if (!ready && ++tries < 1200) setTimeout(wait, 250); // 5 minutes, for slow phones
  })();
})();
