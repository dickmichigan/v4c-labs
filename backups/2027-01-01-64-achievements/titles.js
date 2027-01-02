/*
 * Long titles fade out instead of ending in "...", and scroll while the mouse is over them.
 *
 * This covers every list beside the video (playlist, library search, saved playlists and
 * recent videos), and the title above the video wherever it is cut off, which is on phones.
 * There, a tap starts the scroll and a tap elsewhere stops it.
 *
 * A title scrolls to its end, waits, jumps back to the start and goes again. Titles that
 * fit are left alone. The fade is in the matching SCROLLING TITLES section of room.css.
 * To turn this off, delete the line in room.js that loads this file.
 */
(function () {
  if (window.RoomTitles) return;
  window.RoomTitles = true;

  var LONG = "v4c-long-title";
  var FADE = 3; // width of the fade in room.css. This and the speed are in ems.
  var SPEED = 6; // per second
  var WAIT_START = 500; // milliseconds
  var WAIT_END = 1200;

  // Both widths are rounded, and the fade can change the rounding by 1. So a title that has the fade
  // keeps it until it really fits. Otherwise a title that only just fits, or doesn't, would get it and
  // lose it again without end, which kept phones busy all the time.
  function isCut(title) {
    return title.scrollWidth > title.clientWidth + (title.classList.contains(LONG) ? 0 : 1);
  }

  /* --- Scrolling --- */

  var hovered = null;
  var scroll = null;

  function stop() {
    if (scroll) scroll.cancel();
    hovered = scroll = null;
  }

  function start(title) {
    stop();
    hovered = title;
    if (!isCut(title)) return;
    var style = getComputedStyle(title);
    var em = parseFloat(style.fontSize);
    var width = style.width; // held still, or the title would narrow as its text moves left
    // Goes far enough to bring the last letters out of the fade
    var distance = title.scrollWidth - title.clientWidth + FADE * em;
    var moving = distance / (SPEED * em) * 1000;
    var total = WAIT_START + moving + WAIT_END;
    scroll = title.animate([
      { width: width, textIndent: "0px", offset: 0 },
      { width: width, textIndent: "0px", offset: WAIT_START / total },
      { width: width, textIndent: -distance + "px", offset: (WAIT_START + moving) / total },
      { width: width, textIndent: -distance + "px", offset: 1 }
    ], { duration: total, iterations: Infinity });
  }

  document.addEventListener("mouseover", function (e) {
    var title = e.target.closest(".qe_title, #currenttitle");
    if (title === hovered) return;
    if (title) start(title);
    else stop();
  });
  document.documentElement.addEventListener("mouseleave", stop);

  // The next video can start while the mouse is over the title
  var current = document.getElementById("currenttitle");
  if (current) {
    new MutationObserver(function () {
      if (hovered === current) start(current);
    }).observe(current, { childList: true, characterData: true, subtree: true });
  }

  /* --- Marking the titles in the lists that need a fade --- */

  var lists = document.getElementById("rightpane");
  if (!lists || !window.ResizeObserver) return;

  // Also runs once for each title when it is first watched
  var sizes = new ResizeObserver(function (entries) {
    // Measures them all before changing any, which is much faster on long playlists
    var cut = entries.map(function (entry) { return isCut(entry.target); });
    entries.forEach(function (entry, i) { entry.target.classList.toggle(LONG, cut[i]); });
  });

  function eachTitle(nodes, run) {
    Array.prototype.forEach.call(nodes, function (node) {
      if (node.nodeType !== 1) return;
      if (node.matches(".qe_title")) run(node);
      Array.prototype.forEach.call(node.querySelectorAll(".qe_title"), run);
    });
  }

  new MutationObserver(function (records) {
    records.forEach(function (record) {
      // Reordering takes an item out and puts it back
      eachTitle(record.removedNodes, function (title) {
        if (!lists.contains(title)) sizes.unobserve(title);
      });
      eachTitle(record.addedNodes, function (title) {
        if (lists.contains(title)) sizes.observe(title);
      });
    });
  }).observe(lists, { childList: true, subtree: true });

  eachTitle([lists], function (title) { sizes.observe(title); });
})();
