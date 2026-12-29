/*
 * Moving a video in the playlist by typing its new number.
 *
 * - A click on a video's number, or holding it on phones, turns it into a text box. It takes up to 3
 *   digits and nothing else.
 * - Enter moves the video to that number, and the videos in between shift by one, as with dragging.
 *   A number past the end of the list moves it to the bottom. It pulses green twice when it lands.
 * - A click anywhere else, a right click on the number or Escape cancels.
 * - On phones, the page scrolls so that the box is comfortably above the keyboard.
 *
 * It is for people who are allowed to move videos, also with "Allow Playlist Drag" turned off, since
 * that is only for moving them by accident. The number is still drawn by room.css, so a click on it
 * is a click on the row to the left of where the row starts.
 *
 * The look is in the PLAYLIST NUMBERS section of room.css. To remove it, delete that section and the
 * line in room.js that loads this file.
 */
(function () {
  var queue = document.getElementById("queue");
  if (window.RoomPlaylistNumber || !queue || !window.socket) return;
  window.RoomPlaylistNumber = true;

  var DIGITS = 3;
  var HOLD_TIME = 450; // ms, as for names in the chat (users.js)
  var HOLD_SLOP = 10; // px the finger can move meanwhile
  var MOVE_WAIT = 10000; // ms for the server to move the video. Later moves are someone else's.
  var KEYBOARD_WAIT = 1500; // ms after opening in which the page follows the keyboard
  var ROOM_BELOW = 0.25; // of the height above the keyboard that stays free under the box...
  var ROOM_MOST = 120; // ...up to this many px
  // The number pad on iPhones has no Enter. This type gets their keyboard with numbers and Enter.
  var IS_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  var edit = null; // while a number is a text box: { row, box, touch, ready, since, chat, spacer }
  var moving = null; // { uid, since } from Enter until the video lands
  var hold = null; // while a finger is on a number: { id, x, y, row, timer }
  var lastPointer = "mouse";

  // Off while Handsome Playlist is (handsome-playlist.js)
  function on() { return !document.documentElement.classList.contains("v4c-old-playlist"); }
  document.addEventListener("v4c-playlist-option", function () {
    if (on()) return;
    close();
    queue.classList.remove("v4c-can-number");
  });

  function allowed() { return on() && hasPermission("playlistmove"); }
  // Not only the list's children, because CyTube wraps a row while it folds
  function rows() { return Array.prototype.slice.call(queue.querySelectorAll(".queue_entry")); }

  // The row whose number is at this point, if any
  function numberAt(e) {
    var row = e.target;
    if (!row.matches || !row.matches("#queue > .queue_entry")) return null;
    return e.clientX < row.getBoundingClientRect().left ? row : null;
  }

  /* --- The text box --- */

  function open(row, touch) {
    close();
    var box = document.createElement("input");
    box.type = touch && IS_IOS ? "number" : "text";
    box.inputMode = "numeric";
    box.enterKeyHint = "go";
    box.maxLength = DIGITS;
    box.autocomplete = "off";
    box.className = "v4c-number-box";
    box.value = rows().indexOf(row) + 1;
    box.setAttribute("aria-label", "Move to this number in the playlist");

    box.addEventListener("beforeinput", function (e) {
      if (e.data && /[^0-9]/.test(e.data) && e.inputType !== "insertFromPaste") e.preventDefault();
    });
    box.addEventListener("input", function () {
      var clean = box.value.replace(/[^0-9]/g, "").slice(0, DIGITS);
      if (clean !== box.value) box.value = clean;
    });
    box.addEventListener("keydown", function (e) {
      e.stopPropagation(); // the v4c script has shortcuts for text boxes
      if (e.key === "Enter") {
        e.preventDefault();
        submit();
      } else if (e.key === "Escape") {
        e.preventDefault();
        close(true);
      }
    });
    box.addEventListener("blur", function () {
      setTimeout(function () { // the cursor can come straight back, and stays when only the window loses it
        if (edit && edit.box === box && document.activeElement !== box) close();
      }, 0);
    });

    edit = { row: row, box: box, touch: touch, ready: false, since: 0, spacer: null,
      chat: !touch && document.activeElement && document.activeElement.id === "chatline" };
    row.appendChild(box);
    gone.observe(queue, { childList: true });
    if (!touch) focus();
  }

  function focus() {
    edit.ready = true;
    edit.since = Date.now();
    edit.box.focus({ preventScroll: true });
    edit.box.select();
    if (!edit.touch) return;
    reveal();
    [300, 600, 1000].forEach(function (wait) { setTimeout(reveal, wait); });
  }

  // With "back", the cursor returns to the chat box if it was there
  function close(back) {
    if (!edit) return;
    var ended = edit;
    edit = null;
    gone.disconnect();
    ended.box.remove();
    if (ended.spacer) ended.spacer.remove();
    if (back && ended.chat) document.getElementById("chatline").focus({ preventScroll: true });
  }

  function submit() {
    var number = parseInt(edit.box.value, 10);
    var row = edit.row;
    close(true);
    if (isNaN(number) || !allowed()) return;
    var all = rows();
    var others = all.filter(function (other) { return other !== row; });
    var above = Math.max(0, Math.min(others.length, number - 1)); // how many videos end up above it
    if (all.indexOf(row) === above) return; // it is already there
    var from = $(row).data("uid");
    moving = { uid: from, since: Date.now() };
    var after = above ? $(others[above - 1]).data("uid") : "prepend";
    if (window.RoomPlaylistDrag && RoomPlaylistDrag.move) RoomPlaylistDrag.move(row, after, function () { land(from); });
    else socket.emit("moveMedia", { from: from, after: after });
  }

  // The video was removed, or the whole list was sent again
  var gone = new MutationObserver(function () {
    if (edit && !edit.box.isConnected) close();
  });

  /* --- Above the keyboard on phones --- */

  function reveal() {
    if (!edit || !edit.touch || !edit.ready || Date.now() - edit.since > KEYBOARD_WAIT) return;
    var view = window.visualViewport;
    var top = view ? view.offsetTop : 0;
    var height = view ? view.height : window.innerHeight;
    var bar = document.querySelector(".navbar-fixed-top");
    var bottom = top + height;
    if (bar) top = Math.max(top, bar.getBoundingClientRect().bottom);
    var box = edit.box.getBoundingClientRect();
    var lowest = bottom - Math.min(ROOM_MOST, height * ROOM_BELOW);
    var move = box.bottom > lowest ? box.bottom - lowest : box.top < top + 8 ? box.top - top - 8 : 0;
    if (Math.abs(move) < 1) return;

    // Near the end of the page there may be too little left to scroll, so this adds some for now
    var page = document.scrollingElement || document.documentElement;
    var target = window.pageYOffset + move;
    var missing = Math.ceil(target - (page.scrollHeight - document.documentElement.clientHeight));
    if (missing > 0) {
      if (!edit.spacer) {
        edit.spacer = document.createElement("div");
        document.body.appendChild(edit.spacer);
      }
      edit.spacer.style.height = edit.spacer.offsetHeight + missing + "px";
    }
    window.scrollTo({ top: target,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  if (window.visualViewport) visualViewport.addEventListener("resize", reveal);

  /* --- Opening it --- */

  queue.addEventListener("click", function (e) {
    if (lastPointer === "touch" || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
    var row = numberAt(e);
    if (row && allowed()) open(row, false);
  });

  // Text cursor over the numbers
  queue.addEventListener("mouseenter", function () { queue.classList.toggle("v4c-can-number", allowed()); });

  function stopHold() {
    if (hold) clearTimeout(hold.timer);
    hold = null;
  }

  function finishHold() {
    var row = hold.row;
    stopHold();
    if (row.isConnected) open(row, true);
  }

  // iPhones only open the keyboard for something the finger does, so the box waits for it to lift
  queue.addEventListener("touchend", function (e) {
    stopHold();
    if (!edit || !edit.touch || edit.ready) return;
    e.preventDefault(); // or the tap that follows would take the cursor away
    focus();
  }, { passive: false });

  /* --- Closing it --- */

  document.addEventListener("pointerdown", function (e) {
    lastPointer = e.pointerType;
    stopHold();
    if (edit && e.pointerType !== "touch" && e.button !== 2 && e.target !== edit.box) close();
    if (e.pointerType !== "touch" || !e.isPrimary || edit) return;
    var row = numberAt(e);
    if (row && allowed()) hold = { id: e.pointerId, x: e.clientX, y: e.clientY, row: row, timer: setTimeout(finishHold, HOLD_TIME) };
  }, true);

  document.addEventListener("pointermove", function (e) {
    if (hold && e.pointerId === hold.id && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > HOLD_SLOP) stopHold();
  }, true);

  // A tap elsewhere closes it, while scrolling with a finger doesn't, because that ends in a cancel
  document.addEventListener("pointerup", function (e) {
    if (edit && edit.ready && e.pointerType === "touch" && e.target !== edit.box) close();
  }, true);

  document.addEventListener("pointercancel", function () {
    stopHold();
    if (edit && !edit.ready) close();
  }, true);

  // Before CyTube's own right click, which shows the video's buttons. Android also reports a hold here.
  document.addEventListener("contextmenu", function (e) {
    var mine = edit && (e.target === edit.box || numberAt(e) === edit.row);
    if (hold || mine) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (hold) finishHold();
    else if (edit && lastPointer !== "touch") close();
  }, true);

  /* --- Landing --- */

  function land(uid) {
    if (!moving || moving.uid !== uid) return;
    var ours = Date.now() - moving.since < MOVE_WAIT;
    moving = null;
    if (ours) pulse(uid);
  }

  // PLAYLIST NUMBERS in room.css has the pulse
  function pulse(uid) {
    var row = queue.querySelector(".pluid-" + uid);
    if (!row) return;
    row.classList.remove("v4c-landed");
    void row.offsetWidth; // starts it over, if it was still going
    row.classList.add("v4c-landed");
    row.addEventListener("animationend", function end(e) {
      if (e.target !== row || e.animationName !== "v4c-landed" || e.pseudoElement) return;
      row.removeEventListener("animationend", end);
      row.classList.remove("v4c-landed");
    });
  }

  // For moves that playlist-drag.js leaves to CyTube. The two files can load in either order.
  var siteMove = window.playlistMove;
  window.playlistMove = function (from, after, done) {
    return siteMove.call(this, from, after, function () {
      done.apply(this, arguments);
      land(from);
    });
  };

  /* --- What the site does --- */

  // CyTube scrolls to the next video when it starts, which would pull the box away
  var siteScroll = window.scrollQueue;
  window.scrollQueue = function () {
    if (!edit) return siteScroll.apply(this, arguments);
  };
})();
