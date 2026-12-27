/*
 * Annoying Alerts, an experimental option in the Feature Toggles menu. It starts turned off.
 *
 * While it is on, the notices that the room adds to chat slide in from the top of the messages
 * instead, and leave after 5 seconds or when their x is clicked. These are new polls, people
 * joining and leaving, added and moved videos, lost connections and other [server] lines.
 * Messages that people or the bot write stay in chat, including the bot's private replies.
 *
 *   - Clicking a poll alert goes to the poll. The other alerts do nothing when clicked.
 *   - A new poll also pulses a yellow outline around the chat. polls.js asks for that, at most
 *     once every 2 minutes, which is also its limit for the poll sound.
 *   - "Disconnected" and "Kicked" stay until the connection is back or they are closed, because
 *     nothing else on the page says so.
 *   - A poll that opens while the page is out of sight waits until the viewer returns.
 *
 * While it is off, every notice appears in chat as usual. The choice is saved in the viewer's
 * browser. The styles are in the ANNOYING ALERTS section of room.css.
 *
 * To remove it, delete the line in room.js that loads this file.
 */
(function () {
  var chat = document.getElementById("messagebuffer");
  if (!chat || window.RoomAlerts) return;

  var SHOW_FOR = 5000; // ms
  var MOST = 3; // other alerts at once, besides the poll's. The oldest makes room for a new one
  var LEAVE = 300; // ms, a little longer than the animation in room.css
  var KEY = CHANNEL.name + "_annoyingAlerts";
  var NOTICES = ".poll-notify, .server-msg-reconnect, .server-msg-disconnect, .chat-addvideo, .chat-movevideo";

  var wrap = document.getElementById("chatwrap");
  var on = getOrDefault(KEY, false) === true;
  var pollAlert = null;
  var waitingPoll = null; // the contents of a poll alert that opened while the page was hidden
  var waitingPulse = false;

  /* --- The alerts --- */

  var stack = document.createElement("div");
  stack.id = "v4c-alerts";
  stack.setAttribute("role", "status");

  // Covers the messages, wherever the layout has put them
  function place() {
    if (stack.parentNode !== wrap) wrap.appendChild(stack);
    stack.style.top = chat.offsetTop + "px";
    stack.style.left = chat.offsetLeft + "px";
    stack.style.width = chat.offsetWidth + "px";
    stack.style.height = chat.offsetHeight + "px";
  }

  function button(className) {
    var el = document.createElement("button");
    el.type = "button";
    el.className = className;
    // Keeps a phone's keyboard as it is
    el.addEventListener("mousedown", function (e) { e.preventDefault(); });
    return el;
  }

  function close(alert) {
    if (alert.leaving) return;
    alert.leaving = true;
    clearTimeout(alert.timer);
    if (alert === pollAlert) pollAlert = null;
    alert.el.classList.add("v4c-leaving");
    setTimeout(function () { alert.el.remove(); }, LEAVE);
  }

  // kind is "poll", "lost" for a lost connection, or "" for the rest
  function show(contents, kind) {
    place();
    var alert = { el: document.createElement("div"), leaving: false, timer: 0 };
    alert.el.className = "v4c-alert" + (kind ? " v4c-alert-" + kind : "");

    var box = document.createElement("div");
    var text = kind === "poll" ? button("v4c-alert-text") : document.createElement("div");
    text.className = "v4c-alert-text";
    text.appendChild(contents);
    var x = button("v4c-alert-close");
    x.textContent = "\u00d7";
    x.title = "Close";
    x.setAttribute("aria-label", "Close");
    x.addEventListener("click", function () { close(alert); });
    box.appendChild(text);
    box.appendChild(x);
    alert.el.appendChild(box);
    alert.el.v4cAlert = alert;

    if (kind === "poll") {
      if (pollAlert) close(pollAlert);
      pollAlert = alert;
      text.title = "Go to the poll";
      text.addEventListener("click", function () {
        close(alert);
        goToPoll();
      });
      stack.prepend(alert.el);
    } else {
      // Below the poll's, so that it doesn't move away from a click
      if (pollAlert) pollAlert.el.after(alert.el);
      else stack.prepend(alert.el);
      var others = Array.prototype.filter.call(stack.children, function (el) {
        return el.v4cAlert !== pollAlert && !el.v4cAlert.leaving;
      });
      others.slice(MOST).forEach(function (el) { close(el.v4cAlert); });
    }

    alert.timer = setTimeout(function expire() {
      if (kind === "lost" && (KICKED || socket.connected === false)) alert.timer = setTimeout(expire, 1000);
      else close(alert);
    }, SHOW_FOR);
  }

  function showPoll(contents) {
    if (document.hidden) waitingPoll = contents;
    else show(contents, "poll");
  }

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

  /* --- Taking the notices out of chat --- */

  function contentsOf(line) {
    var copy = line.cloneNode(true);
    // Server lines start with a time and the name [server]
    copy.querySelectorAll(".timestamp, .username").forEach(function (el) { el.remove(); });
    var contents = document.createDocumentFragment();
    while (copy.firstChild) contents.appendChild(copy.firstChild);
    return contents;
  }

  function isServerLine(line) {
    return line.classList.contains("chat-msg-\\$server\\$") &&
      !!line.querySelector(".server-whisper") && !line.querySelector(".msg-botpm");
  }

  // "Show Server Messages" is off in the Feature Toggles menu
  function serverLinesHidden() { return chat.classList.contains("hide-servmsg"); }

  function take(line) {
    var server = isServerLine(line);
    if (!server && !line.matches(NOTICES)) return;
    var contents = contentsOf(line);
    line.remove();
    if (line.matches(".poll-notify")) showPoll(contents);
    else if (line.matches(".server-msg-disconnect")) show(contents, "lost");
    else if (!server || !serverLinesHidden()) show(contents, "");
  }

  // This runs before the browser draws the new line, so it is never seen in chat
  var watcher = new MutationObserver(function (records) {
    records.forEach(function (record) {
      record.addedNodes.forEach(function (node) {
        if (node.nodeType === 1 && node.parentNode === chat) take(node);
      });
    });
  });

  // Joining, leaving and the v4c script's own notices all go through this function. Taking them
  // here, before they reach chat, stops them from pushing out older messages and from setting
  // off "New Messages Below".
  function takeWhispers() {
    var room = window[CHANNEL.name];
    if (!room || !room.VirtualWhisper) return false;
    var original = room.VirtualWhisper;
    room.VirtualWhisper = function (message, fromBot) {
      if (!on || fromBot) return original.apply(this, arguments);
      if (!serverLinesHidden()) show(document.createTextNode(message), "");
    };
    return true;
  }

  /* --- Turning it on and off --- */

  function set(value) {
    if (value === on) return;
    on = value;
    setOpt(KEY, on);
    if (on) start();
    else stop();
  }

  function start() { watcher.observe(chat, { childList: true }); }

  function stop() {
    watcher.disconnect();
    waitingPoll = null;
    waitingPulse = false;
    pollAlert = null;
    Array.prototype.slice.call(stack.children).forEach(function (el) {
      clearTimeout(el.v4cAlert.timer);
      el.remove();
    });
    var outline = document.getElementById("v4c-chat-pulse");
    if (outline) outline.remove();
  }

  function addOption() {
    if (!window.v4cScript || !v4cScript.chatOptions) return false;
    v4cScript.chatOptions.addToggleOption("annoyingAlerts", "Annoying Alerts",
      function (option) { set(option.value); }, on);
    return true;
  }

  // The v4c script is still loading
  function whenReady(run) {
    var tries = 0;
    (function attempt() {
      if (!run() && ++tries < 240) setTimeout(attempt, 250);
    })();
  }

  // The chat already says so if a poll was open when the page loaded
  function takeFirst() {
    var polls = chat.querySelectorAll(".poll-notify");
    var last = polls[polls.length - 1];
    chat.querySelectorAll(".poll-notify, .server-msg-reconnect").forEach(function (line) { line.remove(); });
    if (!last) return;
    last.innerHTML = last.innerHTML.replace(/^(.+?) opened a poll: /, "Old poll by $1 is open: ");
    showPoll(contentsOf(last));
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) return;
    if (waitingPoll) show(waitingPoll, "poll");
    waitingPoll = null;
    if (waitingPulse) drawPulse();
    waitingPulse = false;
  });
  socket.on("closePoll", function () {
    waitingPoll = null;
    waitingPulse = false;
    if (pollAlert) close(pollAlert);
  });
  if (window.ResizeObserver) new ResizeObserver(function () {
    if (stack.firstChild) place();
  }).observe(chat);

  window.RoomAlerts = { pulse: pulse };
  whenReady(takeWhispers);
  whenReady(addOption);
  if (on) {
    takeFirst();
    start();
  }
})();
