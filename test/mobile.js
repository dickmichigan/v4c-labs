/*
 * Keeps the video and chat onscreen while typing on a phone or tablet.
 *
 * While the on-screen keyboard is open for the chat box, the body gets the
 * class "v4c-typing". The TYPING ON MOBILE section of room.css then shows only
 * the title, video, messages and chat box, sized to the space above the keyboard.
 *
 * Browsers don't report the keyboard itself, so this compares the visible height
 * with the tallest it has been at the same width.
 *
 * The view only moves when the keyboard opens, closes or changes size, and never
 * during a touch, so scrolling the messages can't shake it.
 *
 * To remove it, delete the line in room.js that loads this file.
 */
(function () {
  if (window.V4CTyping) window.V4CTyping.destroy();

  var view = window.visualViewport;
  if (!view) return;

  var STACKED = "(max-width: 991px)"; // CyTube stacks the columns at this width
  var TOUCH = "(any-pointer: coarse)";
  var MIN_KEYBOARD = 150; // taller than a browser's address bar, shorter than a keyboard
  var body = document.body;
  var root = document.documentElement;
  var tallest = {}; // tallest visible height seen at each page width
  var typing = false;
  var scrollBefore = 0;
  var blurTimer = 0;
  var settleTimer = 0;
  var touching = false;
  var lastSize = "";

  // Asks Android browsers to shrink the page for the keyboard instead of sliding the
  // page around behind it. iPhones ignore this.
  var viewport = document.querySelector('meta[name="viewport"]');
  var viewportBefore = viewport && viewport.content;
  if (viewport && window.matchMedia(TOUCH).matches && !/interactive-widget/.test(viewportBefore)) {
    viewport.content = viewportBefore + ", interactive-widget=resizes-content";
  }

  function visibleHeight() { return Math.round(view.height * view.scale); }

  function inChatBox() {
    var el = document.activeElement;
    return !!el && el.id === "chatline";
  }

  function keyboardOpen() {
    var width = root.clientWidth;
    var height = visibleHeight();
    var known = tallest[width];
    // Turned sideways while typing: this width hasn't been seen without the keyboard
    if (!known && inChatBox()) {
      var sides = [screen.width, screen.height].sort(function (a, b) { return a - b; });
      known = (width > sides[0] ? sides[0] : sides[1]) * 0.85;
    }
    tallest[width] = Math.max(known || 0, root.clientHeight, height);
    return tallest[width] - height > MIN_KEYBOARD;
  }

  function usable() {
    return window.matchMedia(STACKED).matches && window.matchMedia(TOUCH).matches &&
      !/(^|\s)(fw|chatOnly)(\s|$)/.test(body.className) &&
      !!document.querySelector("#mainpage #chatwrap");
  }

  /* The shape of a raw video, so its box has no black bars. YouTube doesn't say. */
  function videoRatio() {
    var video = document.querySelector("#videowrap video");
    var ratio = video && video.videoHeight ? video.videoWidth / video.videoHeight : 16 / 9;
    return Math.max(1, Math.min(3, ratio)).toFixed(4);
  }

  function chatAtBottom() {
    var chat = document.getElementById("messagebuffer");
    return !chat || chat.scrollHeight - chat.scrollTop - chat.clientHeight < 30;
  }

  function update() {
    var open = keyboardOpen(); // always measured, so the full height stays known
    var on = open && inChatBox() && usable();
    if (!on && !typing) return;

    var height = visibleHeight();
    var ratio = videoRatio();
    var size = on ? root.clientWidth + "x" + height + "@" + ratio : "";
    var atBottom = chatAtBottom();

    if (on) {
      root.style.setProperty("--v4c-typing-top", Math.round(view.offsetTop) + "px");
      root.style.setProperty("--v4c-typing-height", height + "px");
      root.style.setProperty("--v4c-typing-ratio", ratio);
      // Too short to stack, such as a phone on its side: put the chat beside the video
      body.classList.toggle("v4c-typing-side", height < 300 && root.clientWidth > height * 1.5);
    } else {
      body.classList.remove("v4c-typing-side");
    }
    if (on !== typing) {
      typing = on;
      body.classList.toggle("v4c-typing", on);
    }

    if (size === lastSize) return; // only moved, not resized
    lastSize = size;
    if (typeof window.handleVideoResize === "function") window.handleVideoResize();
    var chat = document.getElementById("messagebuffer");
    if (chat && atBottom) chat.scrollTop = chat.scrollHeight;
    if (!on) window.scrollTo(0, scrollBefore); // last, once the page is full height again
  }

  function onFocus(e) {
    if (e.target.id !== "chatline") return;
    clearTimeout(blurTimer);
    if (!typing) scrollBefore = window.pageYOffset;
    update();
  }

  // Waits a moment, because some buttons take the focus and give it straight back
  function onBlur(e) {
    if (e.target.id !== "chatline") return;
    clearTimeout(blurTimer);
    blurTimer = setTimeout(update, 100);
  }

  function onResize() {
    if (!touching) update(); // otherwise onTouch catches up when the finger lifts
  }

  // The page can slide under the view, mostly on iPhones. Follow it once it has stopped.
  function settle() {
    clearTimeout(settleTimer);
    if (!touching) settleTimer = setTimeout(update, 150);
  }

  function onTouch(e) {
    touching = e.touches.length > 0;
    if (touching) clearTimeout(settleTimer);
    else if (typing) settle();
  }

  var passive = { passive: true, capture: true };
  ["touchstart", "touchend", "touchcancel"].forEach(function (type) {
    document.addEventListener(type, onTouch, passive);
  });
  document.addEventListener("focusin", onFocus);
  document.addEventListener("focusout", onBlur);
  document.addEventListener("loadedmetadata", onResize, true); // the next raw video
  view.addEventListener("resize", onResize);
  view.addEventListener("scroll", settle);
  window.addEventListener("resize", onResize);

  window.V4CTyping = {
    destroy: function () {
      clearTimeout(blurTimer);
      clearTimeout(settleTimer);
      if (viewport) viewport.content = viewportBefore;
      ["touchstart", "touchend", "touchcancel"].forEach(function (type) {
        document.removeEventListener(type, onTouch, passive);
      });
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onBlur);
      document.removeEventListener("loadedmetadata", onResize, true);
      view.removeEventListener("resize", onResize);
      view.removeEventListener("scroll", settle);
      window.removeEventListener("resize", onResize);
      body.classList.remove("v4c-typing", "v4c-typing-side");
      root.style.removeProperty("--v4c-typing-top");
      root.style.removeProperty("--v4c-typing-height");
      root.style.removeProperty("--v4c-typing-ratio");
      delete window.V4CTyping;
      if (typing && typeof window.handleVideoResize === "function") window.handleVideoResize();
    }
  };

  update();
})();
