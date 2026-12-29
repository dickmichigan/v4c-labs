/*
 * Moving videos in the playlist by dragging them, in place of CyTube's version.
 *
 * - The list holds still. The video being moved fades, its name follows the mouse, and a green line
 *   shows where it would land, with how long until it would play there. That counts from the video
 *   that is playing and goes around at the end of the list, like the times the v4c script shows when
 *   the mouse is over a video. The playing video itself has no time.
 * - Near the top or bottom of the list, it scrolls for as long as the mouse stays there, faster
 *   closer to the edge and fastest past it. CyTube's only scrolled while the mouse was moving.
 * - The video goes straight to its new place, without the second or so of folding and unfolding.
 *   Videos that other people move still have that.
 * - Escape cancels.
 *
 * Who can drag is still up to CyTube and the v4c script's "Allow Playlist Drag": this only looks at
 * the queue_sortable class that they set. Dragging needs a mouse, as before, so touch still scrolls.
 *
 * The look is in the PLAYLIST DRAGGING section of room.css. To go back to CyTube's version, delete
 * that section and the line in room.js that loads this file.
 */
(function () {
  var queue = document.getElementById("queue");
  if (window.RoomPlaylistDrag || !queue || !window.socket) return;
  window.RoomPlaylistDrag = { move: move }; // for playlist-number.js

  var START_AFTER = 4; // px the mouse moves before a click becomes a drag
  var EDGE = 56; // px from the top and bottom of the list where it scrolls, less in a short list
  var SLOWEST = 90; // px per second at the inner end of that
  var FASTEST = 900; // at the edge of the list
  var PAST_EDGE = 2000; // 100px or more past it
  var REPLY_WAIT = 3000; // ms for the server to confirm a move

  var press = null; // { id, x, y, row } from the mouse going down
  var drag = null; // while a video is being moved
  var sent = null; // { from, after, row, timer } until the server confirms it

  // Off while Handsome Playlist is (handsome-playlist.js), and then CyTube's own dragging works
  function on() { return !document.documentElement.classList.contains("v4c-old-playlist"); }

  // "*" makes CyTube's own dragging ignore every press, while it can still be turned on and off
  var siteCancel = $(queue).sortable("option", "cancel");
  function arrange() {
    if (!on()) stop();
    $(queue).sortable("option", "cancel", on() ? "*" : siteCancel);
  }
  document.addEventListener("v4c-playlist-option", arrange);
  arrange();

  function clamp(n, low, high) { return Math.max(low, Math.min(high, n)); }
  function uidOf(row) { return $(row).data("uid"); }
  function allowed() { return on() && queue.classList.contains("queue_sortable"); }

  /* --- Measuring --- */

  // The part of the list that is on the screen, without its borders
  function view() {
    var box = queue.getBoundingClientRect();
    var bar = document.querySelector(".navbar-fixed-top");
    var top = box.top + queue.clientTop;
    var bottom = top + queue.clientHeight;
    var screenTop = bar ? Math.max(0, bar.getBoundingClientRect().bottom) : 0;
    return {
      left: box.left + queue.clientLeft,
      width: queue.clientWidth,
      top: Math.max(top, screenTop),
      bottom: Math.min(bottom, window.innerHeight),
      cutTop: top < screenTop, // whether the page has to scroll to show the rest
      cutBottom: bottom > window.innerHeight
    };
  }

  // The filter in the v4c script hides videos by making them 0px tall
  function readRows() {
    drag.rows = Array.prototype.filter.call(queue.children, function (row) {
      return row.classList.contains("queue_entry") && row.offsetHeight > 0;
    });
    drag.stale = false;
  }

  // How many videos are above a height on the screen, counting one from its middle on
  function rowsAbove(y) {
    var low = 0;
    var high = drag.rows.length;
    while (low < high) {
      var mid = (low + high) >> 1;
      var box = drag.rows[mid].getBoundingClientRect();
      if (box.top + box.height / 2 < y) low = mid + 1;
      else high = mid;
    }
    return low;
  }

  /* --- Time until --- */

  function secondsOf(row) {
    var media = $(row).data("media");
    return media && media.seconds > 0 ? media.seconds : 0; // live streams have no length
  }

  // Seconds until a video dropped above "next" (or at the end) would play, or -1 for no time
  function secondsUntil(next) {
    var active = queue.querySelector(".queue_active");
    if (!active || active === drag.row) return -1;
    var meta = document.getElementById("plmeta");
    var played = meta && meta.dataset.playtime > 0 ? +meta.dataset.playtime : 0; // from the v4c script
    var above = 0; // all the videos above the line
    var upToActive = 0; // from the top through the one playing
    var total = 0;
    var passed = false;
    Array.prototype.forEach.call(queue.children, function (row) {
      if (row === next) { above = total; passed = true; }
      if (row !== drag.row) total += secondsOf(row);
      if (row === active) upToActive = total;
    });
    if (!passed) above = total;
    var left = Math.max(0, secondsOf(active) - played);
    // Above the playing video, it has to wait for the rest of the list and start over from the top
    var underActive = !next || !!(active.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING);
    return left + above - upToActive + (underActive ? 0 : total);
  }

  function clock(seconds) {
    var h = Math.floor(seconds / 3600);
    var m = Math.floor(seconds / 60) % 60;
    var s = Math.floor(seconds) % 60;
    return (h ? h + ":" + (m < 10 ? "0" : "") : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }

  function drawTime(next) {
    var seconds = secondsUntil(next);
    var text = seconds < 0 ? "" : "Time Until: " + clock(seconds);
    if (drag.time.textContent !== text) drag.time.textContent = text;
  }

  // Hides the grey line above this video, where the green one is
  function markNext(next) {
    if (drag.next === next) return;
    if (drag.next) drag.next.classList.remove("v4c-drop-here");
    if (next) next.classList.add("v4c-drop-here");
    drag.next = next;
  }

  /* --- Scrolling --- */

  function speed(distance, edge) { // distance from the edge of the list, negative past it
    if (distance >= edge) return 0;
    if (distance < 0) return FASTEST + (PAST_EDGE - FASTEST) * Math.min(1, -distance / 100);
    var near = 1 - distance / edge;
    return SLOWEST + (FASTEST - SLOWEST) * near * near;
  }

  function scroll(area, seconds) {
    var edge = Math.min(EDGE, (area.bottom - area.top) / 4);
    var above = drag.y - area.top;
    var below = area.bottom - drag.y;
    // Picking up a video that is already near an edge doesn't scroll until the mouse goes that way
    if (above >= edge || drag.y < drag.startY - START_AFTER) drag.canUp = true;
    if (below >= edge || drag.y > drag.startY + START_AFTER) drag.canDown = true;
    var up = drag.canUp ? speed(above, edge) : 0;
    var down = drag.canDown ? speed(below, edge) : 0;
    if (!up && !down) { drag.rest = 0; return; }

    // Whole pixels, keeping what is left over for the next frame
    drag.rest += (up > down ? -up : down) * seconds;
    var step = Math.trunc(drag.rest);
    if (!step) return;
    drag.rest -= step;
    var before = queue.scrollTop;
    queue.scrollTop = before + step;
    if (queue.scrollTop === before && (step < 0 ? area.cutTop : area.cutBottom)) window.scrollBy(0, step);
  }

  /* --- Dragging --- */

  function start() {
    settle();
    var row = press.row;
    drag = { id: press.id, uid: uidOf(row), row: row, startY: press.y, x: press.x, y: press.y,
      rows: [], stale: true, slot: 0, rest: 0, canUp: false, canDown: false, last: performance.now() };
    press = null;

    var label = document.createElement("div");
    label.id = "v4c-drag-label";
    var media = $(row).data("media");
    label.textContent = $(row).children(".qe_title").text() || (media ? media.title : "");
    var line = document.createElement("div");
    line.id = "v4c-drag-line";
    var time = document.createElement("span");
    line.append(time);
    document.body.append(line, label);
    drag.time = time;
    drag.label = label;
    drag.line = line;

    row.classList.add("v4c-dragged");
    document.body.classList.add("v4c-dragging");
    drag.watch = new MutationObserver(function () { if (drag) drag.stale = true; });
    drag.watch.observe(queue, { childList: true });
    // Keeps the mouse with the list over embedded players, and outside the window
    try { queue.setPointerCapture(drag.id); } catch (e) { /* it was just let go */ }
    drag.frame = requestAnimationFrame(frame);
  }

  function draw() {
    if (drag.stale) {
      if (!drag.row.isConnected) { // removed, or the whole list was sent again
        drag.row = queue.querySelector(".pluid-" + drag.uid);
        if (!drag.row) return stop();
        drag.row.classList.add("v4c-dragged");
      }
      readRows();
    }
    var area = view();
    drag.slot = rowsAbove(clamp(drag.y, area.top, area.bottom));
    var next = drag.rows[drag.slot];
    var last = drag.rows[drag.rows.length - 1];
    var y = next ? next.getBoundingClientRect().top : last ? last.getBoundingClientRect().bottom : area.top;
    drawTime(next);
    markNext(next);
    drag.line.style.width = area.width + "px";
    // The line is 3px tall and stays inside the list
    y = clamp(Math.round(y) - 1, area.top, Math.max(area.top, area.bottom - 3));
    drag.line.style.transform = "translate(" + area.left + "px, " + y + "px)";
    var x = clamp(drag.x + 14, 0, Math.max(0, document.documentElement.clientWidth - drag.label.offsetWidth - 4));
    var labelY = drag.y + 12;
    // Under the time, when the mouse is near the middle of the line
    var time = drag.time.getBoundingClientRect();
    if (time.width && x < time.right + 4 && x + drag.label.offsetWidth > time.left - 4 &&
      labelY < time.bottom + 3) labelY = time.bottom + 3;
    drag.label.style.transform = "translate(" + x + "px, " + labelY + "px)";
  }

  function frame(now) {
    if (!drag) return;
    var seconds = clamp(now - drag.last, 0, 50) / 1000;
    drag.last = now;
    scroll(view(), seconds);
    draw();
    if (drag) drag.frame = requestAnimationFrame(frame);
  }

  function stop() {
    if (!drag) return;
    var ended = drag;
    drag = null;
    cancelAnimationFrame(ended.frame);
    ended.watch.disconnect();
    ended.label.remove();
    ended.line.remove();
    if (ended.next) ended.next.classList.remove("v4c-drop-here");
    if (ended.row) ended.row.classList.remove("v4c-dragged");
    document.body.classList.remove("v4c-dragging");
    if (queue.hasPointerCapture(ended.id)) queue.releasePointerCapture(ended.id);
  }

  function drop() {
    draw(); // where the mouse is now, not at the last frame
    if (!drag) return;
    var next = drag.rows[drag.slot];
    var before = drag.slot ? drag.rows[drag.slot - 1] : next ? next.previousElementSibling : null;
    var row = drag.row;
    stop();
    if (!allowed() || next === row || before === row) return; // it stays where it is
    move(row, before ? uidOf(before) : "prepend");
  }

  // Asks the server to put a video under the one with the uid "after", or on top with "prepend".
  // "landed" runs once it is there, unless the server took too long and CyTube moved it.
  function move(row, after, landed) {
    settle();
    var uid = uidOf(row);
    sent = { from: uid, after: after, row: row, landed: landed, timer: setTimeout(settle, REPLY_WAIT) };
    row.classList.add("v4c-dragged"); // until it moves
    socket.emit("moveMedia", { from: uid, after: after });
  }

  function settle() {
    if (!sent) return;
    clearTimeout(sent.timer);
    sent.row.classList.remove("v4c-dragged");
    sent = null;
  }

  /* --- The mouse --- */

  queue.addEventListener("pointerdown", function (e) {
    press = null;
    if (drag || e.button !== 0 || e.pointerType === "touch" || !allowed()) return;
    if (e.ctrlKey || e.metaKey || e.shiftKey) return; // for opening links
    if (e.target.closest("button, input, textarea, select, option, .btn")) return;
    var row = e.target.closest("#queue > .queue_entry");
    if (row) press = { id: e.pointerId, x: e.clientX, y: e.clientY, row: row };
  });

  // Keeps the cursor in the chat box, and the browser from dragging the title's link
  queue.addEventListener("mousedown", function (e) { if (press) e.preventDefault(); });

  document.addEventListener("pointermove", function (e) {
    if (press && e.pointerId === press.id) {
      if (!(e.buttons & 1)) press = null; // let go outside the window
      else if (Math.hypot(e.clientX - press.x, e.clientY - press.y) >= START_AFTER) start();
    }
    if (!drag || e.pointerId !== drag.id) return;
    if (!(e.buttons & 1)) return stop();
    drag.x = e.clientX;
    drag.y = e.clientY;
  });

  document.addEventListener("pointerup", function (e) {
    press = null;
    if (!drag || e.pointerId !== drag.id) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    // Letting go over the title that was picked up would open its link
    document.addEventListener("click", noClick, true);
    setTimeout(function () { document.removeEventListener("click", noClick, true); }, 0);
    drop();
  });

  function noClick(e) {
    e.preventDefault();
    e.stopPropagation();
  }

  document.addEventListener("pointercancel", function (e) {
    press = null;
    if (drag && e.pointerId === drag.id) stop();
  });

  document.addEventListener("keydown", function (e) {
    if (!drag || e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    stop();
  }, true);

  /* --- What the site does --- */

  // The viewer's own move, once the server has confirmed it
  function moveNow(row, after) {
    var other = after === "prepend" ? null : queue.querySelector(".pluid-" + after);
    if (after !== "prepend" && !other) return false;
    // The videos on the screen stay put when the one that leaves was above them
    var shift = row.getBoundingClientRect().bottom <= view().top ? row.offsetHeight : 0;
    var top = queue.scrollTop;
    if (other) other.after(row);
    else queue.prepend(row);
    queue.scrollTop = top - shift;
    return true;
  }

  var siteMove = window.playlistMove;
  window.playlistMove = function (from, after, done) {
    if (sent && sent.from === from && sent.after === after) {
      var landed = sent.landed;
      settle();
      var row = queue.querySelector(".pluid-" + from);
      if (row && moveNow(row, after)) {
        done();
        if (landed) landed();
        return;
      }
    }
    return siteMove.apply(this, arguments);
  };

  // CyTube scrolls to the next video when it starts, which would pull the list away mid-drag
  var siteScroll = window.scrollQueue;
  window.scrollQueue = function () {
    if (!drag) return siteScroll.apply(this, arguments);
  };
})();
