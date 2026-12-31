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
 * The keyboard takes several steps to open, and the page would be drawn at a wrong size in
 * between. So this remembers the size it ended up with last time, and uses that from the
 * moment the chat box is tapped. The real size takes over once it has settled. If the page is
 * about to go fullscreen, it uses the size it had there, so that the chat box moves only once.
 *
 * On Android it also goes fullscreen while typing, the only way a page can hide
 * the address bar. To turn off just that, set HIDE_ADDRESS_BAR to false.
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
  var HIDE_ADDRESS_BAR = true;
  // iPhones have no page fullscreen, and iPads may leave it when something is typed
  var CAN_HIDE = HIDE_ADDRESS_BAR && /Android/.test(navigator.userAgent) &&
    !!document.documentElement.requestFullscreen;
  var FULLSCREEN_SETTLE = 800; // ms for the keyboard and page to resize around it
  // In fullscreen, Firefox for Android reports about 21px more room above the keyboard
  // than there is, probably the phone's navigation strip. This much is always left free.
  var FIREFOX_SPARE = 24;
  var IS_FIREFOX = /Firefox\//.test(navigator.userAgent);
  var SAVED = "v4c_typingSizes"; // in the browser's storage
  var KEYBOARD_WAIT = 700; // ms for the keyboard to open
  var STEADY = 200; // ms without a change that count as settled
  var CLOSE_ENOUGH = 2; // px that the real size can differ by without moving the chat box
  var body = document.body;
  var root = document.documentElement;
  var tallest = {}; // tallest visible height seen at each page width, in and out of fullscreen
  var fullscreen = { ours: false, since: 0, failed: false, declined: false, refused: false, timer: 0,
    keyboardTop: 0, heightBefore: 0, spare: 0 };
  var sizes = readSizes(); // the height used last time, by width, in and out of fullscreen
  var expected = null; // { height, width, hold, ahead } while waiting for the real size
  var expectTimer = 0;
  var steadyTimer = 0;
  var saveTimer = 0;
  var saving = ""; // the size waiting to be saved
  var keyboardSeen = false; // since typing began
  var typing = false;
  var scrollBefore = 0;
  var blurTimer = 0;
  var settleTimer = 0;
  var touching = false;
  var lastSize = "";
  var lastHeight = 0;
  var lastWidth = 0;

  // Asks Android browsers to shrink the page for the keyboard instead of sliding the
  // page around behind it. iPhones ignore this.
  var viewport = document.querySelector('meta[name="viewport"]');
  var viewportBefore = viewport && viewport.content;
  if (viewport && window.matchMedia(TOUCH).matches && !/interactive-widget/.test(viewportBefore)) {
    viewport.content = viewportBefore + ", interactive-widget=resizes-content";
  }

  function readSizes() {
    try {
      return JSON.parse(localStorage.getItem(SAVED)) || {};
    } catch (e) {
      return {};
    }
  }

  function saveSizes() {
    try { localStorage.setItem(SAVED, JSON.stringify(sizes)); } catch (e) { /* storage is off */ }
  }

  function sizeKey() {
    return root.clientWidth + (document.fullscreenElement === root ? " fullscreen" : "");
  }

  function visibleHeight() { return Math.round(view.height * view.scale); }

  function inChatBox() {
    var el = document.activeElement;
    return !!el && el.id === "chatline";
  }

  function keyboardOpen() {
    var width = root.clientWidth;
    var height = visibleHeight();
    var full = document.fullscreenElement === root;
    var key = sizeKey();
    var known = tallest[key];
    // Turned sideways while typing: this width hasn't been seen without the keyboard
    if (!known && inChatBox()) {
      var sides = [screen.width, screen.height].sort(function (a, b) { return a - b; });
      known = (width > sides[0] ? sides[0] : sides[1]) * (full ? 1 : 0.85);
    }
    // While the bars slide away for fullscreen, the page is taller than it can normally be
    if (known && expected && expected.hold) return known - height > MIN_KEYBOARD;
    tallest[key] = Math.max(known || 0, root.clientHeight, height);
    return tallest[key] - height > MIN_KEYBOARD;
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

  /* ---- the size to use until the keyboard and page have settled ---- */

  /* With hold, keeps that size whatever happens, until the next call or the time is up */
  function expect(height, time, hold) {
    clearTimeout(expectTimer);
    clearTimeout(steadyTimer);
    expected = height ? { height: height, width: root.clientWidth, hold: !!hold } : null;
    if (expected) expectTimer = setTimeout(stopExpecting, time);
  }

  function stopExpecting() {
    if (!expected) return;
    // The keyboard never came, such as with a real one attached, so don't count on it next time
    if (!keyboardSeen && !keyboardOpen()) {
      delete sizes[sizeKey()];
      saveSizes();
    }
    expect(null);
    update();
  }

  /* Ends the wait early, once the real size matches or has stopped changing */
  function checkExpected(open, height) {
    if (!expected) return;
    if (expected.width !== root.clientWidth || !inChatBox()) {
      expect(null);
    } else if (open && !expected.hold && !expected.ahead) {
      clearTimeout(steadyTimer);
      if (Math.abs(height - expected.height) <= 1) expect(null);
      else steadyTimer = setTimeout(stopExpecting, STEADY);
    }
  }

  function rememberSize(height) {
    var key = sizeKey();
    if (saving === key + height) return;
    saving = key + height;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      saving = "";
      if (!typing || expected || key !== sizeKey() || !keyboardOpen()) return;
      sizes[key] = height;
      if (fullscreen.ours) {
        sizes.spare = fullscreen.spare;
        sizes[root.clientWidth] = sizeBeforeFullscreen();
      }
      saveSizes();
    }, 600);
  }

  /* Fullscreen starts before the first size has settled, and the keyboard may still have been
     opening. If so, work it out from the height of the keyboard. */
  function sizeBeforeFullscreen() {
    var width = root.clientWidth;
    var keyboard = tallest[width + " fullscreen"] - visibleHeight();
    var worked = tallest[width] - keyboard;
    var seen = fullscreen.heightBefore;
    return !worked || Math.abs(seen - worked) <= 64 ? seen : worked;
  }

  /* The size to use from the tap on. The page goes fullscreen a moment later, and fits
     exactly then. Until that is done, the chat box can be behind the keyboard. */
  function sizeToExpect() {
    var goesFullscreen = CAN_HIDE && !document.fullscreenElement && !fullscreen.failed &&
      !fullscreen.declined && !fullscreen.refused;
    var now = sizes[sizeKey()];
    return now && goesFullscreen && sizes[root.clientWidth + " fullscreen"] || now;
  }

  /* ---- fullscreen, to hide the address bar ---- */

  /* Where the keyboard starts on the phone's screen. Only Firefox lets a page work it out. */
  function keyboardTop() {
    return typeof window.mozInnerScreenY === "number" ? window.mozInnerScreenY + visibleHeight() : 0;
  }

  /* The keyboard doesn't move when the page goes fullscreen, so if Firefox now says it
     starts lower than before, the difference is hidden behind it. */
  function measureSpare() {
    if (!IS_FIREFOX || !fullscreen.ours) return;
    var hidden = fullscreen.keyboardTop ? Math.ceil(keyboardTop() - fullscreen.keyboardTop) : 0;
    // More than 64px is taller than any navigation strip, so it's a bad reading
    fullscreen.spare = hidden <= 64 ? Math.max(FIREFOX_SPARE, hidden) : FIREFOX_SPARE;
  }

  function hideAddressBar() {
    if (!CAN_HIDE || !typing || !keyboardSeen || document.fullscreenElement) return;
    if (fullscreen.failed || fullscreen.declined) return;
    fullscreen.keyboardTop = keyboardTop();
    var request = root.requestFullscreen({ navigationUI: "hide" });
    // One change of size when it's done, instead of following the bars as they slide away
    fullscreen.heightBefore = visibleHeight();
    expect(expected ? expected.height : visibleHeight(), FULLSCREEN_SETTLE, true);
    // Refused when the tap was too long ago. The next tap in the chat box tries again.
    if (request && request.catch) request.catch(function () {
      fullscreen.refused = true;
      expect(null);
      update();
    });
  }

  function showAddressBar() {
    if (!fullscreen.ours) return;
    fullscreen.ours = false;
    if (document.fullscreenElement === root) document.exitFullscreen().catch(function () {});
  }

  function onFullscreen() {
    if (document.fullscreenElement === root && typing) {
      fullscreen.ours = true;
      fullscreen.refused = false;
      fullscreen.since = Date.now();
      fullscreen.spare = IS_FIREFOX ? sizes.spare || FIREFOX_SPARE : 0;
      // Held until then, because the sizes on the way there can pass the right one
      expect(sizes[sizeKey()] || lastHeight, FULLSCREEN_SETTLE + 150, true);
      // Measure again once the bars have finished sliding away
      setTimeout(update, 300);
      setTimeout(function () { measureSpare(); update(); }, FULLSCREEN_SETTLE + 100);
    } else if (fullscreen.ours && !document.fullscreenElement) {
      fullscreen.ours = false;
      fullscreen.declined = true; // the viewer left it, so wait for the next time they type
      expect(null);
    }
    update();
  }

  function onTap(e) {
    if (e.target.id !== "chatline") return;
    if (typing) hideAddressBar();
    else if (e.isTrusted) opening();
  }

  // The keyboard is about to open, so change to the size it left room for last time
  function opening() {
    if (!typing && inChatBox() && usable() && sizes[sizeKey()]) {
      scrollBefore = window.pageYOffset;
      expect(sizeToExpect(), KEYBOARD_WAIT);
      expected.ahead = expected.height !== sizes[sizeKey()]; // fits only once fullscreen
      update();
    }
  }

  function update() {
    var open = keyboardOpen(); // always measured, so the full height stays known
    var height = visibleHeight() - (document.fullscreenElement === root ? fullscreen.spare : 0);
    checkExpected(open, height);
    var on = (open || !!expected) && inChatBox() && usable();
    if (!on && !typing) return;

    if (!on && fullscreen.ours && inChatBox()) {
      // Sizes jump around for a moment after going fullscreen
      var wait = fullscreen.since + FULLSCREEN_SETTLE - Date.now();
      if (wait > 0) {
        clearTimeout(fullscreen.timer);
        fullscreen.timer = setTimeout(function () {
          // Still no keyboard: this browser closes or hides it in fullscreen, so stop trying
          if (fullscreen.ours && inChatBox() && !keyboardOpen()) fullscreen.failed = true;
          update();
        }, wait + 20);
        return;
      }
    }

    if (expected) height = expected.height;
    else if (on && typing && lastWidth === root.clientWidth &&
      Math.abs(height - lastHeight) <= CLOSE_ENOUGH) height = lastHeight;
    if (on) {
      lastHeight = height;
      lastWidth = root.clientWidth;
    }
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
      if (!on) {
        keyboardSeen = false;
        fullscreen.declined = false;
        // Lost the chat box right after going fullscreen: the browser did it, so stop trying
        if (fullscreen.ours && Date.now() - fullscreen.since < FULLSCREEN_SETTLE + 300) fullscreen.failed = true;
        showAddressBar();
      }
    }
    if (on && open && !keyboardSeen) {
      keyboardSeen = true;
      hideAddressBar();
    }
    if (on && open && !expected) rememberSize(height);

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
  document.addEventListener("fullscreenchange", onFullscreen);
  document.addEventListener("click", onTap);
  document.addEventListener("focusin", onFocus);
  document.addEventListener("focusout", onBlur);
  document.addEventListener("loadedmetadata", onResize, true); // the next raw video
  view.addEventListener("resize", onResize);
  view.addEventListener("scroll", settle);
  window.addEventListener("resize", onResize);

  window.V4CTyping = {
    // For another script that put the cursor in the chat box after a tap (reuse.js)
    opening: opening,
    destroy: function () {
      clearTimeout(blurTimer);
      clearTimeout(settleTimer);
      clearTimeout(saveTimer);
      expect(null);
      if (viewport) viewport.content = viewportBefore;
      ["touchstart", "touchend", "touchcancel"].forEach(function (type) {
        document.removeEventListener(type, onTouch, passive);
      });
      clearTimeout(fullscreen.timer);
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("click", onTap);
      showAddressBar();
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
