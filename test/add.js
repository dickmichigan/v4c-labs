/*
 * Keeps the "add video" box open under the chat box on phones.
 *
 * It moves CyTube's own box there, with a Paste button and one Add button in place of the
 * usual ones. Add works like "Queue last". Paste only fills the box in, so the link can be
 * checked first. Messages about videos that couldn't be added move there too. On wider
 * screens everything goes back to where it was.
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
  var phone = window.matchMedia("(max-width: 767px)");
  var placeholder = input.placeholder;
  var hintTimer = 0;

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
  var paste = makeButton("v4c-paste", "", onPaste);
  paste.title = "Paste";
  paste.setAttribute("aria-label", "Paste");
  var add = makeButton("v4c-add-video", "Add", onAdd);

  function makeButton(id, text, onClick) {
    var button = document.createElement("button");
    button.id = id;
    button.type = "button";
    button.className = "btn btn-default";
    button.textContent = text;
    button.addEventListener("click", onClick);
    buttons.appendChild(button);
    return button;
  }

  /* --- The buttons --- */

  function onAdd() {
    if (input.value.trim()) $("#queue_end").triggerHandler("click");
    else input.focus();
  }

  function onPaste() {
    if (!navigator.clipboard || !navigator.clipboard.readText) {
      pasteByHand();
      return;
    }
    navigator.clipboard.readText().then(function (text) {
      text = text.trim();
      if (!text) {
        hint("Nothing to paste");
        return;
      }
      input.value = text;
      // CyTube checks the link when a key is released, and asks for a title for raw files
      $(input).trigger($.Event("keyup", { keyCode: 0 }));
    }).catch(pasteByHand); // the browser or the viewer said no
  }

  function pasteByHand() {
    input.focus();
    hint("Hold here to paste");
  }

  function hint(text) {
    clearTimeout(hintTimer);
    input.placeholder = text;
    hintTimer = setTimeout(function () { input.placeholder = placeholder; }, HINT_TIME);
  }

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

  phone.addEventListener("change", place);
  place();

  window.V4CAdd = {
    destroy: function () {
      phone.removeEventListener("change", place);
      strays.disconnect();
      permission.disconnect();
      clearTimeout(hintTimer);
      input.placeholder = placeholder;
      goHome();
      panelHome.remove();
      messagesHome.remove();
      delete window.V4CAdd;
    }
  };
})();
