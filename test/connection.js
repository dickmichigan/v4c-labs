/*
 * Makes short connection drops go unnoticed, and records why they happen.
 *
 * CyTube's page reconnects by itself within a second or two of losing the server. This can't stop
 * the drops, which happen between the viewer and CyTube's server, but it takes out what they cost:
 *   - "Disconnected from server." and "Connected" only show if it takes longer than QUIET_FOR
 *   - a message sent during a drop waits until the viewer is back in the room. CyTube sends it
 *     before the viewer has rejoined, so the server ignores it and it is lost
 *
 * Connection Details, an option in the labs menu (labs-menu.js) that starts turned off, lists the
 * latest drops in chat, with the time and cause of each, and adds a line for every new one. Only
 * this viewer sees them. The list is kept in the viewer's browser and is never sent anywhere.
 *
 * It leaves being kicked, and tabs that left the room on purpose (share.js), as they were.
 *
 * To remove it, delete the line in room.js that loads this file.
 */
(function () {
  if (window.RoomConnection || !window.socket) return;

  var QUIET_FOR = 10000; // ms without a connection before chat says so
  var SEND_WITHIN = 60000; // ms a message can wait before it is too old to send
  var REJOIN_WAIT = 15000; // ms for the server to let the viewer back in
  var KEEP = 50; // drops to remember
  var LIST = 10; // drops to list when the option is turned on
  var BEAT = 10000; // ms
  var ASLEEP = 90000; // ms without a beat. Browsers slow hidden pages to one a minute

  var KEY = CHANNEL.name + "_connectionDetails";
  var LOG_KEY = CHANNEL.name + "_connectionLog";

  var CAUSES = {
    "transport close": "the server or the network closed the connection",
    "transport error": "the network failed",
    "ping timeout": "nothing arrived from the server for over 2 minutes",
    "io server disconnect": "the server ended the connection",
    "io client disconnect": "this page ended the connection"
  };

  var details = getOrDefault(KEY, false) === true;
  var drop = null; // the current one, or null while connected
  var since = Date.now(); // when this connection started, or when this file loaded
  var told = false; // whether chat has said that the connection is lost
  var quietTimer = 0;

  function gone() { return window.KICKED || window.RoomLeft === true; }

  /* --- The record --- */

  function read() {
    try {
      var saved = JSON.parse(localStorage.getItem(LOG_KEY));
      return Array.isArray(saved) ? saved : [];
    } catch (e) { return []; }
  }

  function save(entry) {
    var list = read().filter(function (old) { return old.at !== entry.at; }); // another tab may have added some
    list.push(entry);
    try { localStorage.setItem(LOG_KEY, JSON.stringify(list.slice(-KEEP))); } catch (e) { /* full or blocked */ }
  }

  // A page that the browser or computer put to sleep misses beats
  var beat = Date.now();
  var slept = null; // the last long gap: { until, ms }
  function onBeat() {
    var now = Date.now();
    if (now - beat > ASLEEP) slept = { until: now, ms: now - beat };
    beat = now;
  }
  setInterval(onBeat, BEAT);

  function length(ms) {
    var s = Math.round(ms / 1000);
    if (s < 60) return s + "s";
    var m = Math.round(s / 60);
    return m < 60 ? m + "m" : Math.floor(m / 60) + "h " + m % 60 + "m";
  }

  function describe(entry) {
    var parts = [CAUSES[entry.reason] || entry.reason || "unknown cause"];
    if (entry.asleep) parts.push("this page had been asleep for " + length(entry.asleep));
    else if (entry.hidden) parts.push("this page was in the background");
    if (entry.offline) parts.push("this device was offline");
    parts.push("connected for " + length(entry.up) + " before that");
    parts.push(entry.down === null ? "not back yet when last recorded" : "back after " + length(entry.down));
    return new Date(entry.at).toLocaleString() + ": " + parts.join(", ") + ".";
  }

  function say(text) {
    $("<div/>").addClass("server-msg-reconnect").text(text).appendTo("#messagebuffer");
    scrollChat();
  }

  /* --- Losing the connection and getting it back --- */

  var siteDisconnect = Callbacks.disconnect;
  var siteConnect = Callbacks.connect;

  function tellLost() {
    clearTimeout(quietTimer);
    if (told || gone()) return;
    told = true;
    siteDisconnect();
  }

  // CyTube looks these two up each time, so replacing them is enough
  Callbacks.disconnect = function (reason) {
    if (gone()) return siteDisconnect.apply(this, arguments);
    onBeat();
    var now = Date.now();
    drop = {
      at: now,
      reason: String(reason || ""),
      up: now - since,
      down: null,
      hidden: document.hidden,
      offline: navigator.onLine === false,
      asleep: slept && now - slept.until < 5000 ? slept.ms : 0
    };
    save(drop);
    told = false;
    clearTimeout(quietTimer);
    quietTimer = setTimeout(tellLost, QUIET_FOR);
    // After this one the page doesn't reconnect by itself, so there is nothing to wait for
    if (reason === "io server disconnect") tellLost();
  };

  Callbacks.connect = function () {
    clearTimeout(quietTimer);
    var chat = document.getElementById("messagebuffer");
    var last = chat && chat.lastElementChild;
    var result = siteConnect.apply(this, arguments);
    var line = chat && chat.lastElementChild;
    if (drop && !told && line !== last && line.matches(".server-msg-reconnect")) line.remove();

    since = Date.now();
    if (drop) {
      drop.down = since - drop.at;
      save(drop);
      if (details) say("Connection lost " + describe(drop));
    }
    drop = null;
    told = false;
    if (held.length) sendWhenBack();
    return result;
  };

  /* --- Messages sent during a drop --- */

  var held = []; // { at, args }
  var backTimer = 0;
  var rejoined = false; // the server sends the user list once it has let the viewer in

  socket.on("disconnect", function () { rejoined = false; clearTimeout(backTimer); });
  socket.on("userlist", function () { rejoined = true; });

  // Rejoining clears AFK, so a late /afk would switch it on instead of off
  function canWait(name, message) {
    return (name === "chatMsg" || name === "pm") && !(message && /^\/afk\b/i.test(message.msg));
  }

  var send = socket.emit;
  socket.emit = function (name, message) {
    if (canWait(name, message) && !gone() && (!socket.connected || held.length)) {
      held.push({ at: Date.now(), args: arguments });
      if (socket.connected) sendWhenBack();
      return socket;
    }
    return send.apply(socket, arguments);
  };

  function isBack() {
    return rejoined && CLIENT.logged_in && !!findUserlistItem(CLIENT.name);
  }

  function sendWhenBack() {
    clearTimeout(backTimer);
    var started = Date.now();
    (function check() {
      if (!socket.connected) return; // the next connection starts this again
      var back = isBack();
      if (!back && Date.now() - started < REJOIN_WAIT) {
        backTimer = setTimeout(check, 250);
        return;
      }
      var lost = [];
      held.splice(0).forEach(function (message) {
        if (back && Date.now() - message.at < SEND_WITHIN) send.apply(socket, message.args);
        else lost.push(message.args[1] && message.args[1].msg);
      });
      if (lost.length) say("Not sent, because the connection was lost: " + lost.join(" / "));
    })();
  }

  /* --- The option --- */

  function set(value) {
    details = value;
    setOpt(KEY, details);
    if (!details) return;
    var list = read().slice(-LIST);
    if (!list.length) return say("Connection Details is on. No drops recorded in this browser yet.");
    say("Latest connection drops in this browser:");
    list.forEach(function (entry) { say(describe(entry)); });
  }

  var tries = 0;
  (function addOption() {
    if (window.RoomLabsMenu) {
      RoomLabsMenu.add("connectionDetails", "Connection Details",
        function (option) { set(option.value); }, details);
    } else if (++tries < 240) setTimeout(addOption, 250); // the menu is still loading
  })();

  window.RoomConnection = { drops: read };
})();
