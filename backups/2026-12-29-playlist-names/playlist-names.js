/*
 * The names of who added each video in the playlist.
 *
 * - With the mouse over a video, the time till it plays, or the time left, shows to the left of the
 *   name. The v4c script puts it between the name and the length, which pushes the name away. On
 *   phones it shows for the video that was tapped.
 * - A click on a name highlights everything that person added in faint green. A click on the same
 *   name, on any other control or outside the playlist takes it away, and a click on another name
 *   moves it to that person. Clicking an empty part of the playlist, scrolling and dragging don't.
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
  queue.classList.add("v4c-names"); // turns off the v4c script's own time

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
    var name = row && row.querySelector(".qe_blame");
    if (!name) return;
    timed = row;
    time.textContent = read();
    if (!time.textContent) { timed = null; return; } // not known yet
    name.after(time);
    fit();
  }

  function rowOf(target) { return target.closest ? target.closest(ROW) : null; }

  // First in line, so that titles.js measures a title after it has made room
  var hovers = window.matchMedia("(hover: hover)");
  document.addEventListener("mouseover", function (e) {
    if (hovers.matches) showTime(rowOf(e.target));
  }, true);
  document.documentElement.addEventListener("mouseleave", function () {
    if (hovers.matches) hideTime();
  });
  document.addEventListener("click", function (e) {
    if (!hovers.matches && e.isTrusted) showTime(rowOf(e.target));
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

  // Videos that are added, or sent again, while someone is chosen
  var watch = new MutationObserver(mark);

  function choose(name) {
    if (name === chosen) return;
    chosen = name;
    watch.disconnect();
    if (name !== null) watch.observe(queue, { childList: true });
    mark();
  }

  // Letting go after a drag doesn't get here, because playlist-drag.js stops that click
  queue.addEventListener("click", function (e) {
    var name = e.target.closest(NAME);
    if (!name) return;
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
})();
