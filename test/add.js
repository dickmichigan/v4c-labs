/*
 * Keeps the "add video" box open under the chat box on phones.
 *
 * It moves CyTube's own box there, with a Paste button and one Add button in place of the
 * usual ones. Add works like "Queue last". Paste only fills the box in, so the link can be
 * checked first. Holding Add opens a row above the box with Add Next and Add to 5, for people
 * allowed to use them. These press CyTube's "Queue next" and the v4c script's "Add to 5", so
 * they do the same. Tapping or holding Add again closes the row. Messages about videos that
 * couldn't be added move there too. On wider screens everything goes back to where it was.
 *
 * The looks are in the ADD VIDEO ON MOBILE section of room.css. To remove this, delete that
 * section and the line in room.js that loads this file.
 */
(function () {
  if (window.V4CAdd) window.V4CAdd.destroy();

  var panel = document.getElementById("addfromurl");
  var messages = document.getElementById("queuefail");
  var input = document.getElementById("mediaurl");
  var controls = document.getElementById("controlsrow");
  var opener = document.getElementById("showmediaurl"); // the + button
  if (!panel || !messages || !input || !controls || !opener) return;

  var HINT_TIME = 4000; // ms
  var HOLD_TIME = 450; // ms
  var TOO_FAST = 700; // ms for a viewer to refuse a paste
  var SETTLE = 400; // ms for the page and keyboard to stop moving
  var STILL = 10; // px a finger can move and still count as a tap or hold
  var phone = window.matchMedia("(max-width: 767px)");
  var placeholder = input.placeholder;
  var hintTimer = 0;
  var holdTimer = 0;
  var held = false; // the row was just opened, so letting go shouldn't press anything
  var press = null; // where the finger went down

  var bar = document.createElement("div");
  bar.id = "v4c-add";
  // These hold the two places in the page while their contents are in the bar
  var panelHome = document.createComment("addfromurl");
  var messagesHome = document.createComment("queuefail");
  panel.before(panelHome);
  messages.before(messagesHome);

  var buttons = document.createElement("span");
  buttons.id = "v4c-add-buttons";
  buttons.className = "input-group-btn";
  var paste = makeButton(buttons, "v4c-paste", "", onPaste);
  paste.title = "Paste";
  paste.setAttribute("aria-label", "Paste");
  var add = makeButton(buttons, "v4c-add-video", "Add", onAdd);

  var extras = document.createElement("div");
  extras.id = "v4c-add-extras";
  var addNext = makeButton(extras, "v4c-add-next", "Add Next", function () { addWith("queue_next"); });
  var addFive = makeButton(extras, "v4c-add-five", "Add to 5", function () { addWith("queue_five"); });
  bar.append(extras);

  function makeButton(row, id, text, onClick) {
    var button = document.createElement("button");
    button.id = id;
    button.type = "button";
    button.className = "btn btn-default";
    button.textContent = text;
    button.addEventListener("click", onClick);
    row.appendChild(button);
    return button;
  }

  /* --- The buttons --- */

  function onAdd() {
    var wasOpen = extras.classList.contains("v4c-open");
    closeExtras();
    if (input.value.trim()) $("#queue_end").triggerHandler("click");
    else if (!wasOpen) input.focus(); // otherwise the tap was only to close the row
  }

  // A real click, because the v4c script listens for these on the whole page
  function addWith(id) {
    var button = document.getElementById(id);
    if (!input.value.trim()) {
      input.focus();
      return;
    }
    if (button) button.click();
    closeExtras();
  }

  function onPaste() {
    if (!navigator.clipboard || !navigator.clipboard.readText) {
      pasteByHand();
      return;
    }
    readClipboard(true);
  }

  // Firefox shows its own small "Paste" button to confirm, and other browsers may ask too.
  // Anything that moves on the page can make Firefox drop that button, so a refusal that comes
  // too fast to be the viewer's gets one more try, once the page has settled.
  function readClipboard(retry) {
    var start = Date.now();
    var asking = setTimeout(function () { hint("Confirm to paste"); }, 300);
    navigator.clipboard.readText().then(function (text) {
      clearTimeout(asking);
      text = text.trim();
      hint(text ? "" : "Nothing to paste");
      if (!text) return;
      input.value = text;
      // CyTube checks the link when a key is released, and asks for a title for raw files
      $(input).trigger($.Event("keyup", { keyCode: 0 }));
    }).catch(function () {
      clearTimeout(asking);
      if (retry && Date.now() - start < TOO_FAST) {
        setTimeout(function () { readClipboard(false); }, SETTLE);
      } else {
        pasteByHand();
      }
    });
  }

  function pasteByHand() { hint("Hold here to paste"); }

  // Keeps the keyboard as it is. If it closed, the page would move, and Firefox would drop its
  // "Paste" button before it could be tapped.
  function keepFocus(e) { e.preventDefault(); }

  function hint(text) {
    clearTimeout(hintTimer);
    input.placeholder = text || placeholder;
    hintTimer = setTimeout(function () { input.placeholder = placeholder; }, HINT_TIME);
  }

  /* --- Holding Add --- */

  // "Queue next" is disabled without permission, and "Add to 5" is only there for moderators
  function checkExtras() {
    var next = document.getElementById("queue_next");
    addNext.hidden = !next || next.disabled;
    addFive.hidden = !document.getElementById("queue_five");
    var any = !addNext.hidden || !addFive.hidden;
    add.classList.toggle("v4c-has-extras", any); // adds the triangle
    return any;
  }

  // Holding it again closes the row, without adding the video
  function onHold() {
    if (!checkExtras()) return;
    held = true;
    if (extras.classList.contains("v4c-open")) closeExtras();
    else openExtras();
  }

  function openExtras() {
    var chat = document.getElementById("messagebuffer");
    var atBottom = chat && chat.scrollHeight - chat.scrollTop - chat.clientHeight < 30;
    var top = panel.getBoundingClientRect().top;
    extras.classList.add("v4c-open");
    // The messages and user list give up the row's height, so the box stays under the finger
    var row = panel.getBoundingClientRect().top - top;
    shrinking().forEach(function (el) { el.style.maxHeight = el.offsetHeight - row + "px"; });
    if (atBottom) chat.scrollTop = chat.scrollHeight;
  }

  function shrinking() { return $("#messagebuffer, #userlist").get(); }

  function closeExtras() {
    if (!extras.classList.contains("v4c-open")) return;
    extras.classList.remove("v4c-open");
    shrinking().forEach(function (el) { el.style.maxHeight = ""; });
  }

  function moved(e) {
    return Math.abs(e.clientX - press.x) > STILL || Math.abs(e.clientY - press.y) > STILL;
  }

  function onDown(e) {
    clearTimeout(holdTimer);
    held = false;
    press = e.isPrimary ? { x: e.clientX, y: e.clientY, target: e.target } : null;
    if (press && e.target === add) holdTimer = setTimeout(onHold, HOLD_TIME);
  }

  function onMove(e) {
    if (press && moved(e)) clearTimeout(holdTimer);
  }

  // Closes the row after a tap elsewhere, but not after a scroll
  function onUp(e) {
    clearTimeout(holdTimer);
    if (!press || moved(e)) return;
    var target = press.target;
    if (target === add || target === input || extras.contains(target)) return;
    if (target.closest("#addfromurl-title")) return;
    setTimeout(closeExtras, 50); // so the page doesn't move before the tap has landed
  }

  function onCancel() {
    clearTimeout(holdTimer);
    press = null;
  }

  // Letting go after the hold also counts as a click
  function onClick(e) {
    if (!held || !e.isTrusted) return;
    held = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  function onMenu(e) { e.preventDefault(); } // the browser's own menu for a long press

  /* --- Moving between the two places --- */

  function place() {
    if (phone.matches) {
      if (bar.isConnected) return;
      bar.append(panel, messages);
      panel.querySelector(".input-group").appendChild(buttons);
      controls.prepend(bar);
      document.body.classList.add("v4c-add-open");
    } else {
      goHome();
    }
  }

  function goHome() {
    if (!bar.isConnected) return;
    closeExtras();
    buttons.remove();
    panelHome.after(panel);
    messagesHome.after(messages);
    bar.remove();
    document.body.classList.remove("v4c-add-open");
  }

  // The v4c script puts its playlist filter right after the add video box. If it does that
  // while the box is here, the filter goes back to the playlist.
  var strays = new MutationObserver(function () {
    Array.from(bar.children).forEach(function (el) {
      if (el !== panel && el.classList.contains("plcontrol-collapse")) panelHome.after(el);
    });
  });
  strays.observe(bar, { childList: true });

  // CyTube hides the + button from people who can't add videos, so hide the box from them too
  function checkPermission() {
    bar.classList.toggle("v4c-cannot-add", opener.style.display === "none");
  }
  var permission = new MutationObserver(checkPermission);
  permission.observe(opener, { attributes: true, attributeFilter: ["style"] });
  checkPermission();
  // Permissions can change, and the v4c script adds its button after this file loads
  var extrasAllowed = new MutationObserver(checkExtras);
  extrasAllowed.observe(panel.querySelector(".input-group"),
    { subtree: true, childList: true, attributes: true, attributeFilter: ["disabled"] });
  checkExtras();

  paste.addEventListener("mousedown", keepFocus);
  // Nor does letting go after a hold close it
  add.addEventListener("mousedown", function (e) { if (held) keepFocus(e); });
  add.addEventListener("contextmenu", onMenu);
  document.addEventListener("pointerdown", onDown, true);
  document.addEventListener("pointermove", onMove, true);
  document.addEventListener("pointerup", onUp, true);
  document.addEventListener("pointercancel", onCancel, true);
  document.addEventListener("click", onClick, true);
  window.addEventListener("blur", closeExtras); // such as a tap on the YouTube player
  phone.addEventListener("change", place);
  place();

  window.V4CAdd = {
    destroy: function () {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointermove", onMove, true);
      document.removeEventListener("pointerup", onUp, true);
      document.removeEventListener("pointercancel", onCancel, true);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("blur", closeExtras);
      phone.removeEventListener("change", place);
      strays.disconnect();
      permission.disconnect();
      extrasAllowed.disconnect();
      clearTimeout(hintTimer);
      clearTimeout(holdTimer);
      input.placeholder = placeholder;
      goHome();
      panelHome.remove();
      messagesHome.remove();
      delete window.V4CAdd;
    }
  };
})();
