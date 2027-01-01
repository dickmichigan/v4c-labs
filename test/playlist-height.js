/*
 * Lets the playlist on desktop be as tall as the page, and adds a thin bar under it with - 10, + 10
 * and Reset.
 *
 * - At first the playlist ends where the page does: level with the polls and scratch pad beside it, or
 *   at the bottom of the window, whichever is lower. It is never shorter than it was before this file,
 *   which is CyTube's 500px, or what resize.js gives it while the video's height is changed.
 * - + 10 and - 10 show 10 more or fewer videos, down to 5. The page gets taller or shorter with it, and
 *   scrolls along, so the buttons stay under the mouse. + 10 is off while every video is in view.
 * - Reset goes back to following the page.
 *
 * The number of videos is saved in each viewer's browser. The list never has empty space at the end, so
 * a short playlist is only as tall as its videos.
 *
 * It is part of Handsome Playlist (handsome-playlist.js), and off on narrow windows, where CyTube stacks
 * the columns, and in the HD and chat-only layouts. The look is in the PLAYLIST HEIGHT section of room.css.
 *
 * To remove it, delete the line in room.js that loads this file.
 */
(function () {
  if (window.RoomPlaylistHeight) return;
  window.RoomPlaylistHeight = true;

  var STEP = 10;
  var LEAST = 5; // videos
  var NORMAL = 500; // px, CyTube's own limit
  var SAMPLE = 9; // how many videos to measure for the height of one
  var KEY = CHANNEL.name + "_playlistSize";

  var root = document.documentElement;
  var body = document.body;
  var desktop = window.matchMedia("(min-width: 992px)"); // CyTube stacks the columns below this
  var queue = document.getElementById("queue");
  var meta = document.getElementById("plmeta");
  var right = document.getElementById("rightpane");
  var left = document.getElementById("leftpane");
  if (!queue || !meta || !right || !left) return;

  var saved = Number(getOrDefault(KEY, 0));
  var size = saved >= LEAST ? Math.round(saved) : 0; // videos to show, 0 to follow the page
  var shown = 0; // videos in view now
  var limit = -1;
  var frame = 0;
  var watched = [];

  /* --- The bar --- */

  var bar = document.createElement("div");
  bar.id = "v4c-playlist-size";
  bar.hidden = true;

  function button(text, title, onClick) {
    var el = document.createElement("button");
    el.type = "button";
    el.textContent = text;
    el.title = title;
    el.addEventListener("click", function () {
      var before = bar.getBoundingClientRect().top;
      onClick();
      if (size) setOpt(KEY, size);
      else localStorage.removeItem(KEY);
      update();
      window.scrollBy(0, bar.getBoundingClientRect().top - before);
    });
    bar.appendChild(el);
    return el;
  }

  var fewer = button("- " + STEP, "Show " + STEP + " fewer videos", function () { size = Math.max(LEAST, shown - STEP); });
  var more = button("+ " + STEP, "Show " + STEP + " more videos", function () { size = shown + STEP; });
  var reset = button("Reset", "Fit the playlist to the page", function () { size = 0; });
  meta.after(bar);

  /* --- The height --- */

  function usable() {
    return desktop.matches && !root.classList.contains("v4c-old-playlist") &&
      !body.classList.contains("hd") && !body.classList.contains("chatOnly") && queue.offsetParent !== null;
  }

  // The usual height of a video, which a few with open buttons or in the middle of moving don't change
  function rowHeight(rows) {
    var heights = rows.map(function (row) { return row.getBoundingClientRect().height; })
      .filter(Boolean).sort(function (a, b) { return a - b; });
    return heights.length ? heights[Math.floor(heights.length / 2)] : 0;
  }

  // What the list can have for the playlist to end where the page does
  function pageLimit() {
    var footer = document.getElementById("footer");
    var main = document.getElementById("mainpage");
    var end = right.getBoundingClientRect().bottom;
    var under = main.getBoundingClientRect().bottom - document.getElementById("playlistrow").getBoundingClientRect().bottom;
    var windowEnd = root.clientHeight - window.scrollY - (footer ? footer.offsetHeight : 0) - under;
    return queue.clientHeight + Math.max(left.getBoundingClientRect().bottom, windowEnd) - end;
  }

  function normalLimit() {
    return body.classList.contains("v4c-rz-y") && parseFloat(root.style.getPropertyValue("--v4c-rz-queue")) || NORMAL;
  }

  function setDisabled(el, off) { if (el.disabled !== off) el.disabled = off; }

  function update() {
    cancelAnimationFrame(frame);
    frame = 0;
    var on = usable();
    if (bar.hidden === on) bar.hidden = !on;
    if (!on) {
      limit = -1;
      root.classList.remove("v4c-playlist-sized");
      watch([]);
      return;
    }

    var rows = Array.prototype.slice.call(queue.children, 0, SAMPLE);
    watch(rows);
    var row = rowHeight(rows);
    function tall(count) { return count * row - 1; } // the first one has no line above it
    var next = Math.floor(size && row ? tall(size) : Math.max(pageLimit(), normalLimit(), tall(LEAST)));
    if (next !== limit) {
      limit = next;
      root.style.setProperty("--v4c-playlist-height", limit + "px");
      root.classList.add("v4c-playlist-sized");
    }

    shown = row ? Math.round(queue.clientHeight / row) : 0;
    setDisabled(more, queue.scrollHeight <= queue.clientHeight + 1);
    setDisabled(fewer, shown <= LEAST);
    setDisabled(reset, !size);
  }

  function schedule() { if (!frame) frame = requestAnimationFrame(update); }

  /* --- Keeping up with the page --- */

  var onResize = new ResizeObserver(schedule);
  ["mainpage", "main", "controlsrow", "playlistrow", "leftpane", "rightpane", "queue", "footer"].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) onResize.observe(el);
  });

  // The videos that are measured
  function watch(rows) {
    watched.forEach(function (row) { if (rows.indexOf(row) < 0) onResize.unobserve(row); });
    rows.forEach(function (row) { if (watched.indexOf(row) < 0) onResize.observe(row); });
    watched = rows;
  }

  new MutationObserver(schedule).observe(queue, { childList: true });
  new MutationObserver(schedule).observe(body, { attributes: true, attributeFilter: ["class"] });
  window.addEventListener("resize", schedule);
  document.addEventListener("v4c-playlist-option", update);
  update();
})();
