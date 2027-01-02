/*
 * The names of who added each video in the playlist.
 *
 * - With the mouse over a video, the time till it plays, or the time left, shows to the left of the
 *   name. The v4c script puts it between the name and the length, which pushes the name away. On
 *   phones it shows for the video that was tapped.
 * - A click on a name highlights everything that person added in faint green. A click on the same
 *   name, on any other control or outside the playlist takes it away, and a click on another name
 *   moves it to that person. Clicking an empty part of the playlist, scrolling and dragging don't.
 * - Meanwhile, a line of text says how many videos they have in the playlist and how long those are
 *   together. It is to the right of the playlist buttons under the video. On phones, which don't have
 *   those, and where there is no room for it, it is right above the first video.
 *
 * Only the viewer sees it, and nothing is saved.
 *
 * The look is in the PLAYLIST NAMES section of room.css. To remove it, delete that section and the
 * line in room.js that loads this file.
 */
(function () {
  var queue = document.getElementById("queue");
  if (window.RoomPlaylistNames || !queue) return;
  window.RoomPlaylistNames = true;

  // Off while Handsome Playlist is (handsome-playlist.js)
  function on() { return !document.documentElement.classList.contains("v4c-old-playlist"); }

  var ROW = "#queue > .queue_entry";
  var NAME = "#queue > .queue_entry > .qe_blame";

  /* --- The time --- */

  var TITLE_MIN = 80; // px that a title keeps when it has to make room
  var time = document.createElement("span");
  time.className = "v4c-time-till";
  var timed = null; // the row it is in

  function title() { return timed.querySelector(".qe_title"); }

  // The v4c script works the time out for every row, and saves it on the length as "Time till: 1:23 | "
  function read() {
    var length = timed.querySelector(".qe_time");
    return ((length && length.dataset.timeleft) || "").replace(/[\s|]+$/, "");
  }

  // Shortens a title that is on the same line, so that the row never gets taller. Thin rows don't
  // need it, but it doesn't change them either.
  function fit() {
    var name = timed.querySelector(".qe_blame");
    var link = title();
    if (!link) return;
    link.style.maxWidth = "";
    time.style.display = "none";
    var nameBox = name.getBoundingClientRect();
    var linkBox = link.getBoundingClientRect();
    time.style.display = "";
    if (getComputedStyle(timed).display === "flex" || nameBox.top >= linkBox.bottom - 4) return;
    var room = Math.floor(nameBox.left - linkBox.left - time.offsetWidth - 16);
    if (linkBox.width > room && room >= TITLE_MIN) link.style.maxWidth = room + "px";
  }

  function hideTime() {
    if (!timed) return;
    if (title()) title().style.maxWidth = "";
    time.remove();
    timed = null;
  }

  function showTime(row) {
    if (row === timed) return;
    hideTime();
    var name = on() && row && row.querySelector(".qe_blame");
    if (!name) return;
    timed = row;
    time.textContent = read();
    if (!time.textContent) { timed = null; return; } // not known yet
    name.after(time);
    fit();
  }

  function rowOf(target) { return target.closest ? target.closest(ROW) : null; }

  // Goes by what is being used and not by the kind of device, because phones and tablets can have a
  // mouse too. pointerover comes before the mouseover in titles.js, so that measures a title after it
  // has made room.
  var touch = false;
  document.addEventListener("pointerover", function (e) {
    touch = e.pointerType === "touch";
    if (!touch) showTime(rowOf(e.target));
  }, true);
  document.documentElement.addEventListener("mouseleave", function () {
    if (!touch) hideTime();
  });
  document.addEventListener("click", function (e) {
    if (touch && e.isTrusted) showTime(rowOf(e.target));
  }, true);

  socket.on("mediaUpdate", function () {
    setTimeout(function () { // after the v4c script
      if (!timed) return;
      var now = read();
      if (!now) return hideTime();
      var resized = now.length !== time.textContent.length;
      time.textContent = now;
      if (resized) fit();
    }, 0);
  });

  /* --- The highlight --- */

  var chosen = null; // a name

  function nameOf(row) {
    var name = row.querySelector(".qe_blame");
    return $(row).data("blame") || (name ? name.textContent.split("|")[0].trim() : "");
  }

  function mark() {
    Array.prototype.forEach.call(queue.children, function (row) {
      row.classList.toggle("v4c-same-user", chosen !== null && nameOf(row) === chosen);
    });
  }

  /* --- The line with their total --- */

  var SPACE_LEFT = 26; // px between the playlist buttons and the line
  var SPACE_RIGHT = 12; // at least this much before the buttons on the right
  var NAME_MAX = 15; // letters of a name that show
  var NAME_FADE = 12; // where a longer one starts to fade
  var line = document.createElement("div");
  line.id = "v4c-user-total";
  var row = document.getElementById("rightcontrols");
  var left = document.getElementById("plcontrol");
  var right = document.getElementById("videocontrols");

  function clock(seconds) {
    function two(n) { return (n < 10 ? "0" : "") + n; }
    var hours = Math.floor(seconds / 3600);
    var minutes = Math.floor(seconds / 60) % 60;
    return (hours ? hours + ":" + two(minutes) : minutes) + ":" + two(Math.floor(seconds) % 60);
  }

  function bold(text) {
    var b = document.createElement("b");
    b.textContent = text;
    return b;
  }

  // A name that is too long is cut off, with its last letters fading out
  function shortName(name) {
    if (name.length <= NAME_MAX) return bold(name);
    var b = bold(name.slice(0, NAME_FADE));
    var end = document.createElement("span");
    end.className = "v4c-name-end";
    end.textContent = name.slice(NAME_FADE, NAME_MAX);
    b.appendChild(end);
    return b;
  }

  // Puts the line beside the buttons, if they are on the page and all of it fits
  function placeInRow() {
    if (!row || !left || !left.offsetWidth) return false;
    row.appendChild(line);
    line.className = "v4c-in-row";
    var box = row.getBoundingClientRect();
    var from = left.getBoundingClientRect();
    var to = right && right.offsetWidth ? right.getBoundingClientRect() : null;
    var end = to && to.top < from.bottom && to.left >= from.right ? to.left : box.right;
    line.style.left = from.right - box.left - row.clientLeft + SPACE_LEFT + "px";
    line.style.top = from.bottom - box.top - row.clientTop - line.offsetHeight + "px";
    return line.offsetWidth <= end - from.right - SPACE_LEFT - SPACE_RIGHT;
  }

  function place() {
    if (chosen === null || placeInRow()) return;
    queue.parentNode.insertBefore(line, queue);
    line.className = "";
    line.style.left = queue.offsetLeft + 6 + "px";
    // In the gap above the playlist, so that nothing moves. room.css gives it its own space while
    // the filter's label is in that gap.
    line.style.top = queue.offsetTop - line.offsetHeight + "px";
  }

  function total() {
    var theirs = queue.querySelectorAll(".v4c-same-user");
    if (chosen === null || !theirs.length) return line.remove();
    var seconds = 0;
    Array.prototype.forEach.call(theirs, function (item) {
      var media = $(item).data("media");
      seconds += (media && Number(media.seconds)) || 0; // livestreams have no length
    });
    line.textContent = "";
    line.append(shortName(chosen), " ~ ", bold(theirs.length), theirs.length === 1 ? " Video, " : " Videos, ",
      bold(clock(seconds)), " Playlist Time");
    place();
  }

  window.addEventListener("resize", place);
  if (window.ResizeObserver && row) { // dragging the gap beside the video, or the buttons changing
    var sizes = new ResizeObserver(place);
    [row, left, right].forEach(function (el) { if (el) sizes.observe(el); });
  }

  function update() {
    mark();
    total();
  }

  // Videos that are added, removed or sent again while someone is chosen
  var watch = new MutationObserver(update);

  function choose(name) {
    if (name === chosen) return;
    chosen = name;
    watch.disconnect();
    if (name !== null) watch.observe(queue, { childList: true });
    update();
  }

  // Letting go after a drag doesn't get here, because playlist-drag.js stops that click
  queue.addEventListener("click", function (e) {
    var name = e.target.closest(NAME);
    if (!name || !on()) return;
    var user = nameOf(name.parentNode);
    choose(user && user !== chosen ? user : null);
  });

  // On the way down, because some controls stop their clicks from getting any further
  document.addEventListener("click", function (e) {
    if (chosen === null || !e.isTrusted) return; // scripts click on things too
    var target = e.target;
    if (target.closest && target.closest(NAME)) return;
    if (queue.contains(target) && !target.closest("a, button, .btn, input, select, textarea")) return;
    choose(null);
  }, true);

  // A click inside an embedded player only shows as the page losing focus to it
  window.addEventListener("blur", function () {
    setTimeout(function () {
      var active = document.activeElement;
      if (active && active.tagName === "IFRAME") choose(null);
    }, 0);
  });

  /* --- Switching --- */

  function arrange() {
    queue.classList.toggle("v4c-names", on()); // turns off the v4c script's own time
    if (on()) return;
    hideTime();
    choose(null);
  }
  document.addEventListener("v4c-playlist-option", arrange);
  arrange();
})();
