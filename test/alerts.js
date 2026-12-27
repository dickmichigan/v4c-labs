/*
 * Annoying Alerts, an experimental option in the Feature Toggles menu. It starts turned off.
 *
 * While it is on, the notice of a new poll slides in at the top of the messages instead of being
 * added at the bottom. It is the same orange box, with space around it. It leaves after 5 seconds
 * or when its x is clicked, and clicking the box itself goes to the poll. It stays while the mouse
 * is over it, and for 3 seconds after. A new poll also pulses a yellow outline around the chat.
 * polls.js asks for that, at most once every 2 minutes, which is also its limit for the poll sound.
 *
 * Every other notice, such as people joining and leaving, stays in chat. A poll that opens while
 * the page is out of sight waits until the viewer returns.
 *
 * While it is off, polls appear in chat too, as usual. The choice is saved in the viewer's
 * browser. The styles are in the ANNOYING ALERTS section of room.css.
 *
 * To remove it, delete the line in room.js that loads this file.
 */
(function () {
  var chat = document.getElementById("messagebuffer");
  if (!chat || window.RoomAlerts) return;

  var SHOW_FOR = 5000; // ms
  var AFTER_HOVER = 3000; // ms that it stays, at least, after the mouse leaves it
  var LEAVE = 300; // ms, a little longer than the animation in room.css
  var KEY = CHANNEL.name + "_annoyingAlerts";

  var wrap = document.getElementById("chatwrap");
  var on = getOrDefault(KEY, false) === true;
  var pollAlert = null;
  var waitingPoll = null; // a poll's notice that came while the page was hidden
  var waitingPulse = false;

  /* --- The alert --- */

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

  // The box is see-through, so this puts the chat's own background behind it, whatever the theme
  function background() {
    var layers = [];
    for (var el = chat; el; el = el.parentElement) {
      var color = getComputedStyle(el).backgroundColor;
      if (color === "transparent" || /, 0\)$/.test(color)) continue;
      layers.push("linear-gradient(" + color + ", " + color + ")");
      if (color.indexOf("rgba") < 0) break;
    }
    return layers.concat("#111").join(", ");
  }

  function close(alert) {
    if (alert.leaving) return;
    alert.leaving = true;
    clearTimeout(alert.timer);
    if (alert === pollAlert) pollAlert = null;
    alert.el.classList.add("v4c-leaving");
    setTimeout(function () { alert.el.remove(); }, LEAVE);
  }

  // line is the notice from chat. The alert uses it as it is, so it has the same styles.
  function show(line) {
    place();
    if (pollAlert) close(pollAlert);
    var alert = pollAlert = { el: document.createElement("div"), leaving: false, timer: 0 };
    alert.el.className = "v4c-alert";
    alert.el.innerHTML = '<div><div class="v4c-alert-box">' +
      '<button type="button" class="v4c-alert-close" title="Close" aria-label="Close">&times;</button></div></div>';
    alert.el.v4cAlert = alert;

    function open() {
      close(alert);
      goToPoll();
    }
    line.title = "Go to the poll";
    line.tabIndex = 0;
    line.setAttribute("role", "button");
    line.addEventListener("click", open);
    line.addEventListener("keydown", function (e) {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      open();
    });

    var box = alert.el.querySelector(".v4c-alert-box");
    box.style.background = background();
    // Keeps a phone's keyboard as it is
    box.addEventListener("mousedown", function (e) { e.preventDefault(); });
    box.querySelector(".v4c-alert-close").addEventListener("click", function () { close(alert); });
    box.prepend(line);
    stack.prepend(alert.el);

    var until = performance.now() + SHOW_FOR;
    function wait() {
      clearTimeout(alert.timer);
      if (!alert.leaving) alert.timer = setTimeout(function () { close(alert); }, until - performance.now());
    }
    box.addEventListener("pointerenter", function (e) {
      if (e.pointerType !== "touch") clearTimeout(alert.timer);
    });
    box.addEventListener("pointerleave", function (e) {
      if (e.pointerType === "touch") return;
      until = Math.max(until, performance.now() + AFTER_HOVER);
      wait();
    });
    wait();
  }

  function take(line) {
    line.remove();
    if (document.hidden) waitingPoll = line;
    else show(line);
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

  /* --- Taking the notice out of chat --- */

  // This runs before the browser draws the new line, so it is never seen in chat
  var watcher = new MutationObserver(function (records) {
    records.forEach(function (record) {
      record.addedNodes.forEach(function (node) {
        if (node.nodeType === 1 && node.parentNode === chat && node.matches(".poll-notify")) take(node);
      });
    });
  });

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
    if (!last) return;
    last.innerHTML = last.innerHTML.replace(/^(.+?) opened a poll: /, "Old poll by $1 is open: ");
    take(last);
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) return;
    if (waitingPoll) show(waitingPoll);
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
  whenReady(addOption);
  if (on) {
    takeFirst();
    start();
  }
})();
