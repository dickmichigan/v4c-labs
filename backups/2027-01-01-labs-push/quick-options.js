/*
 * Fades out the two bars of round buttons in cinema mode when the mouse hasn't moved over the video
 * for 2 seconds. Moving it over the video brings them back. The chat doesn't count, even when it is on
 * top of the video. They stay while the mouse is on one of them.
 *
 * The page can't see the mouse move inside an embedded player such as YouTube's, only that it went in.
 * While the bars are hidden there, a clear strip at each side of the video notices the mouse instead. A
 * strip lets everything through again as soon as the mouse moves on it. The rest of the player is never
 * covered, so its clicks always work.
 *
 * The styles are in the CINEMA QUICK OPTIONS section of room.css. To undo it, delete the line in room.js
 * that loads this file. The bars then stay faintly visible, as before.
 */
(function () {
  if (window.RoomQuickOptions) return;
  window.RoomQuickOptions = true;

  var WAIT = 2000; // ms
  var BARS = ".fw-chat-controls, .fw-aux-controls";
  var root = document.documentElement;
  var body = document.body;
  var hasMouse = window.matchMedia("(hover: hover)"); // a tap can leave a bar "hovered" on phones
  var last = 0; // when the mouse last moved over the video
  var timer = 0;
  var x = null, y = null;

  function onBar() {
    return hasMouse.matches && Array.prototype.some.call(document.querySelectorAll(BARS), function (bar) {
      return bar.matches(":hover");
    });
  }

  function check() {
    if (onBar()) last = Date.now();
    var left = last + WAIT - Date.now();
    timer = left > 0 ? setTimeout(check, left) : 0;
    if (!timer) root.setAttribute("data-v4c-idle", "");
  }

  function wake() {
    last = Date.now();
    if (timer) return;
    root.removeAttribute("data-v4c-idle");
    timer = setTimeout(check, WAIT);
  }

  function onMouse(e) {
    // Browsers also send these when something under a still mouse changes
    if (e.screenX === x && e.screenY === y) return;
    x = e.screenX;
    y = e.screenY;
    if (!body.classList.contains("fw") || !e.target.closest) return;
    if (e.target.closest(".embed-responsive") && !e.target.closest(".fw-chat-panel")) wake();
  }
  document.addEventListener("mousemove", onMouse, { capture: true, passive: true });
  document.addEventListener("mouseover", onMouse, { capture: true, passive: true }); // going into an embedded player

  $("#videowrap .embed-responsive").append('<div class="v4c-strip"></div><div class="v4c-strip v4c-strip-chat"></div>');

  // They show for a moment when cinema mode starts
  var cinema = false;
  function follow() {
    var now = body.classList.contains("fw");
    if (now && !cinema) wake();
    cinema = now;
  }
  new MutationObserver(follow).observe(body, { attributes: true, attributeFilter: ["class"] });
  follow();
})();
