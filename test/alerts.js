/*
 * Two things about the room's notices in chat.
 *
 * For everyone: an x that closes the notice right away, on new polls, on people joining and
 * leaving, and on the connection being lost and restored. Clicking the rest of a poll's notice
 * goes to the poll. If the poll has a picture, its notice has it as the background, once the
 * picture has loaded. On phones, joining and leaving have no x, and a tap clears them. Apart from
 * that they are as CyTube and the v4c script make them.
 *
 * Annoying Alerts, an option in the labs menu (labs-menu.js) that starts turned on: a new
 * poll pulses a yellow outline around the chat. polls.js asks for that, at most once every 2
 * minutes, which is also its limit for the poll sound. A poll that opens while the page is out of
 * sight pulses when the viewer returns. The choice is saved in the viewer's browser.
 *
 * The styles are in the CHAT NOTICES section of room.css. To remove all this, delete the line in
 * room.js that loads this file.
 */
(function () {
  var chat = document.getElementById("messagebuffer");
  if (!chat || window.RoomAlerts) return;

  var START_ON = true; // for anyone who hasn't chosen
  var KEY = CHANNEL.name + "_annoyingAlerts";

  var wrap = document.getElementById("chatwrap");
  var on = getOrDefault(KEY, START_ON) === true;
  var waitingPulse = false;
  var pollNotice = null; // the newest poll's
  var pictureFrom = null; // the picture in the poll that was last used

  /* --- The notices --- */

  var BOXES = ".poll-notify, .server-msg-reconnect, .server-msg-disconnect";

  // "Dana joined" and "Dana disconnected". CyTube adds more after that for moderators.
  function isComingOrGoing(line) {
    var text = line.querySelector("span.server-whisper:not(.timestamp):not(.msg-botpm)");
    return line.classList.contains("chat-msg-\\$server\\$") && !!text &&
      /^\s*\S+ (joined|left|disconnected)\b/.test(text.textContent);
  }

  // The x goes last, because the v4c script changes how the text of a poll's notice starts. Its
  // sign is in room.css, so that it isn't copied along with the text.
  function addClose(line) {
    if (line.nodeType !== 1 || line.querySelector(".v4c-notice-close")) return;
    if (!line.matches(BOXES) && !isComingOrGoing(line)) return;
    line.classList.add("v4c-notice");
    line.insertAdjacentHTML("beforeend",
      '<button type="button" class="v4c-notice-close" title="Close" aria-label="Close"></button>');
    if (line.matches(".poll-notify")) line.title = "Go to the poll";
  }

  // On phones, the lines for people joining and leaving have no x, and a tap on one clears it.
  // Tapping its time still switches between clocks and text.
  function isTapToClear(target) {
    var line = target.closest(".v4c-notice");
    return !!line && !line.matches(BOXES) && !target.closest(".timestamp") &&
      window.matchMedia("(hover: none)").matches;
  }

  // On the chat and not on each notice, because the v4c script can rewrite them
  chat.addEventListener("click", function (e) {
    var line = e.target.closest(".v4c-notice");
    if (!line) return;
    if (e.target.closest(".v4c-notice-close") || isTapToClear(e.target)) line.remove();
    else if (line.matches(".poll-notify") && !e.target.closest("a")) goToPoll();
  });
  chat.addEventListener("mousedown", function (e) { // keeps a phone's keyboard as it is
    if (e.target.closest(".v4c-notice-close") || isTapToClear(e.target)) e.preventDefault();
  });

  // This runs before the browser draws the new line
  new MutationObserver(function (records) {
    records.forEach(function (record) { record.addedNodes.forEach(addLine); });
    showPicture();
  }).observe(chat, { childList: true });
  Array.prototype.forEach.call(chat.children, addLine);

  function addLine(line) {
    addClose(line);
    // The v4c script has a joke notice that looks like a poll's, so this checks the text too
    if (line.nodeType === 1 && line.matches(".poll-notify") &&
        /opened a poll:|^Old poll by /.test(line.textContent)) pollNotice = line;
  }

  // The v4c script takes the picture out of the notice, but shows it in the poll itself. For a poll
  // that was already open when the page loaded, that can happen after its notice is made.
  function showPicture() {
    var img = pollNotice && !pollNotice.classList.contains("v4c-poll-picture") &&
      document.querySelector("#pollwrap > .well.active > h3 .poll-img");
    if (!img || img === pictureFrom) return;
    pictureFrom = img;
    var notice = pollNotice;
    var picture = new Image();
    picture.onload = function () { // a broken link leaves the notice as it was
      notice.style.setProperty("--v4c-poll-picture", "url(" + JSON.stringify(picture.src) + ")");
      notice.classList.add("v4c-poll-picture");
    };
    picture.src = img.src;
  }

  var polls = document.getElementById("pollwrap");
  if (polls) new MutationObserver(showPicture).observe(polls, { childList: true, subtree: true });
  showPicture();

  function goToPoll() {
    var tries = 0;
    if (document.body.classList.contains("v4c-typing")) document.activeElement.blur();
    (function go() {
      // While typing on a phone, mobile.js hides the polls until the keyboard has closed
      if (document.body.classList.contains("v4c-typing") && ++tries < 20) return setTimeout(go, 100);
      setTimeout(function () {
        var polls = document.getElementById("pollwrap");
        if (!polls) return;
        polls.scrollTop = 0; // the open poll is always first
        (polls.querySelector(".well.active") || polls).scrollIntoView({
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
          block: "start" // room.css keeps it clear of the top bar
        });
      }, tries ? 300 : 0);
    })();
  }

  /* --- The yellow outline --- */

  // Returns whether it is turned on, so that polls.js only counts the ones that were shown
  function pulse() {
    if (!on) return false;
    if (document.hidden) waitingPulse = true;
    else drawPulse();
    return true;
  }

  function drawPulse() {
    // Around the header, user list, messages and chat box. Cinema mode moves the chat box away
    // from the rest, so this measures them all.
    var edge = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    ["chatheader", "userlist", "messagebuffer", "chatline", "guestlogin"].forEach(function (id) {
      var el = document.getElementById(id);
      var box = el && el.getBoundingClientRect();
      if (!box || !box.width || !box.height) return;
      edge.left = Math.min(edge.left, box.left);
      edge.top = Math.min(edge.top, box.top);
      edge.right = Math.max(edge.right, box.right);
      edge.bottom = Math.max(edge.bottom, box.bottom);
    });
    if (edge.left === Infinity) return;

    var from = wrap.getBoundingClientRect();
    var outline = document.getElementById("v4c-chat-pulse");
    if (outline) outline.remove();
    outline = document.createElement("div");
    outline.id = "v4c-chat-pulse";
    outline.style.left = edge.left - from.left - wrap.clientLeft + "px";
    outline.style.top = edge.top - from.top - wrap.clientTop + "px";
    outline.style.width = edge.right - edge.left + "px";
    outline.style.height = edge.bottom - edge.top + "px";
    outline.addEventListener("animationend", function () { outline.remove(); });
    wrap.appendChild(outline);
  }

  /* --- Turning it on and off --- */

  function set(value) {
    if (value === on) return;
    on = value;
    setOpt(KEY, on);
    if (on) return;
    waitingPulse = false;
    var outline = document.getElementById("v4c-chat-pulse");
    if (outline) outline.remove();
  }

  function addOption() {
    if (!window.RoomLabsMenu) return false;
    RoomLabsMenu.add("annoyingAlerts", "Annoying Alerts",
      function (option) { set(option.value); }, on);
    return true;
  }

  // The menu can still be loading
  function whenReady(run) {
    var tries = 0;
    (function attempt() {
      if (!run() && ++tries < 240) setTimeout(attempt, 250);
    })();
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) return;
    if (waitingPulse) drawPulse();
    waitingPulse = false;
  });
  socket.on("closePoll", function () { waitingPulse = false; });

  window.RoomAlerts = { pulse: pulse };
  whenReady(addOption);
})();
