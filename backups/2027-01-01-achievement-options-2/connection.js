/*
 * Makes short connection drops go unnoticed.
 *
 * CyTube's page reconnects by itself within a second or two of losing the server. This can't stop
 * the drops, which happen between the viewer and CyTube's server, but it hides what follows them.
 *
 * For the viewer whose connection dropped:
 *   - "Disconnected from server." and "Connected" only show if it takes longer than QUIET_FOR
 *   - the video plays on, and is only moved if it ended up out of sync
 *   - CyTube sends the whole room again. The parts that haven't changed are skipped: the poll, the
 *     playlist, the video, the channel info, the emotes and the chat already on the screen.
 *     So there is no "now playing" alert or bell for a video that was already on. Anything that
 *     did change during the drop comes through as usual, alerts included
 *   - a chat message sent during the drop, a poll vote and a skip vote are sent again, because
 *     the server forgets them
 *
 * For everyone else, a person who is back within QUIET_FOR never leaves the user list, and chat
 * doesn't say that they disconnected and joined. When someone really leaves, both happen that
 * much later.
 *
 * Refreshing or closing the page isn't a drop, so chat shows it to everyone right away. Others can't
 * see the difference by themselves, so the page sends "/afk" as it goes, and someone who turns AFK
 * (or stops being AFK) just before they leave is taken to have left on purpose. Nothing else shows
 * that: the command isn't in chat, and the name is off the user list a moment later. This only
 * works for people who run this file. For everyone else a quick refresh looks like a drop.
 *
 * All of that but the "/afk" is Hide Connection Interruptions, an option in the labs menu (labs-menu.js) that
 * starts turned on. Turned off, everything is as CyTube and the v4c script make it. The choice is
 * saved in the viewer's browser.
 *
 * Being kicked, first opening the room, longer drops and tabs that left the room on purpose
 * (share.js) look as they always did.
 *
 * RoomConnection.refresh drops the connection and makes a new one on purpose, for the button in
 * chat-refresh.js. What follows is skipped and sent again as after a short drop, whether the option
 * is on or off.
 *
 * To remove it, delete the line in room.js that loads this file, and the one for chat-refresh.js.
 */
(function () {
  if (window.RoomConnection || !window.socket) return;

  var QUIET_FOR = 10000; // ms without a connection before chat says so
  var SEND_WITHIN = 60000; // ms a message can wait before it is too old to send
  var REJOIN_WAIT = 15000; // ms for the server to let the viewer back in

  var START_ON = true; // hiding, for anyone who hasn't chosen
  var HIDE_KEY = CHANNEL.name + "_hideInterruptions";

  var hide = getOrDefault(HIDE_KEY, START_ON) === true;
  var dropped = false; // whether the connection is down
  var told = false; // whether chat has said that the connection is lost
  var quietTimer = 0;
  var refreshing = false; // from the viewer's own refresh until they are back in the room

  function gone() { return window.KICKED || window.RoomLeft === true; }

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
    dropped = true;
    lastChat = Math.max(lastChat, LASTCHAT.time);
    skipVote = $("#voteskip").attr("aria-pressed") === "true" ? PL_CURRENT : null; // see skip.js
    told = false;
    clearTimeout(quietTimer);
    quietTimer = setTimeout(tellLost, QUIET_FOR);
    // After this one the page doesn't reconnect by itself, so there is nothing to wait for
    if ((!hide && !refreshing) || reason === "io server disconnect") tellLost();
  };

  Callbacks.connect = function () {
    clearTimeout(quietTimer);
    var chat = document.getElementById("messagebuffer");
    var last = chat && chat.lastElementChild;
    var result = siteConnect.apply(this, arguments);
    var line = chat && chat.lastElementChild;
    if (dropped && !told && line !== last && line.matches(".server-msg-reconnect")) line.remove();

    if (dropped && (hide || refreshing)) startResync();
    dropped = false;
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
    return (hide || refreshing) && (name === "chatMsg" || name === "pm") && !(message && /^\/afk\b/i.test(message.msg));
  }

  var send = socket.emit;
  socket.emit = function (name, message) {
    if (name === "requestPlaylist") playlistWanted = true;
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

  /* --- Refreshing on purpose --- */

  // Calls done with whether the viewer got back into the room
  function refresh(done) {
    if (refreshing || window.RoomLeft === true) return;
    refreshing = true;
    if (window.KICKED) { // the same as coming back by refreshing the page
      window.KICKED = false;
      dropped = true;
      told = true; // chat already says they were kicked, so let it say that they are back
      lastChat = Math.max(lastChat, LASTCHAT.time);
    }
    rejoined = false;
    socket.disconnect(); // runs Callbacks.disconnect if the connection was up
    socket.connect();

    var started = Date.now();
    (function check() {
      if (!rejoined && !gone() && Date.now() - started < REJOIN_WAIT) {
        setTimeout(check, 100);
        return;
      }
      refreshing = false;
      // Without a connection, chat already says so, and CyTube keeps trying
      if (!rejoined && !gone() && socket.connected) say("The room didn't answer. Try again, or refresh the page.");
      done(rejoined);
    })();
  }

  /* --- What the server sends again after a drop --- */

  var RESYNC = 15000; // ms after reconnecting in which repeats are skipped
  var resyncUntil = 0;
  var lastChat = 0; // the time of the newest chat message before the drop
  var skipVote = null; // the playlist item that the viewer had voted to skip
  var pollSent = false; // whether the server has sent a poll since reconnecting
  var skipsSent = false; // whether the server has sent the number of skip votes since reconnecting
  var playlistNew = false; // the playlist was redrawn, so the current item needs marking again
  var playlistWanted = false; // the viewer asked for it ("Retrieve playlist links")
  // Kept apart from the page, because a viewer can close the poll's box
  var pollOpen = $("#pollwrap .well.active .label").data("timestamp");

  function startResync() {
    resyncUntil = Date.now() + RESYNC;
    pollSent = false;
    skipsSent = false;
    playlistNew = false;
    playlistWanted = false;
  }

  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  function samePlaylist(items) {
    var shown = $("#queue").children(".queue_entry");
    return shown.length === items.length && items.every(function (item, i) {
      var li = shown.eq(i);
      return li.data("uid") === item.uid && !!li.data("temp") === !!item.temp;
    });
  }

  function sameEmotes(list) {
    var mine = CHANNEL.emotes || [];
    return mine.length === list.length && list.every(function (emote, i) {
      return emote.name === mine[i].name && emote.image === mine[i].image;
    });
  }

  function mediaKey(data) { return data.type + ":" + data.id; }
  // What the room is playing, also while there is no player. It may have started before this loaded.
  var playing = $("#queue .queue_active").data("media");
  var lastMedia = playing ? mediaKey(playing) : "";

  function sameVideo(data) {
    var player = window.PLAYER;
    return !!player && !!player.mediaId && player.mediaId === data.id && player.mediaType === data.type;
  }

  // Each returns true to skip what the server sent, or something to handle in its place
  var repeats = {
    newPoll: function (poll) {
      pollSent = true;
      if (poll.timestamp !== pollOpen) return false;
      sendVotesAgain();
      return ["updatePoll", poll];
    },
    playlist: function (items) {
      if (playlistWanted) return false;
      if (samePlaylist(items)) return true;
      playlistNew = true;
      return false;
    },
    setCurrent: function (uid) {
      if (uid !== PL_CURRENT || playlistNew) { playlistNew = false; return false; }
      return true;
    },
    changeMedia: function (data) {
      if (mediaKey(data) !== lastMedia) {
        skipVote = null;
        // The votes on the button are for a video that ended during the drop
        if (!skipsSent) Callbacks.voteskip({ count: 0, need: 0 });
      }
      if (CHANNEL.opts.allow_voteskip) $("#voteskip").attr("disabled", false); // the server has forgotten the vote
      if (skipVote !== null && skipVote === PL_CURRENT) setTimeout(voteSkipAgain, 1000);
      skipVote = null;
      if (!sameVideo(data)) return false; // it changed, or the player was still loading
      return ["mediaUpdate", { currentTime: data.currentTime, paused: data.paused }];
    },
    voteskip: function () { skipsSent = true; return false; },
    chatMsg: function (data) { return data.time <= lastChat; },
    setMotd: function (motd) { return motd === CHANNEL.motd; },
    channelOpts: function (opts) { return same(opts, CHANNEL.opts); },
    emoteList: sameEmotes
  };

  function voteSkipAgain() {
    if (socket.connected && !$("#voteskip").prop("disabled")) $("#voteskip").trigger("click");
  }

  function sendVotesAgain() {
    setTimeout(function () { // once the server knows who this is
      var option = $("#pollwrap .well.active .option").index($("#pollwrap .well.active .option-selected"));
      if (option >= 0 && socket.connected) send.call(socket, "vote", { option: option });
    }, 1000);
  }

  /* --- Leaving on purpose --- */

  // Firefox closes the connection before "pagehide", the others after it
  var FIREFOX = /Firefox\//.test(navigator.userAgent);
  var STILL_HERE = 1500; // ms after which a page that was about to go has stayed after all

  function toggleAfk() { send.call(socket, "chatMsg", { msg: "/afk", meta: {} }); }

  function onLeavePage() {
    if (gone() || !socket.connected || !CLIENT.logged_in || !hasPermission("chat")) return;
    toggleAfk();
    // The viewer can cancel leaving, and a download counts as leaving at first
    setTimeout(function () { if (socket.connected) toggleAfk(); }, STILL_HERE);
  }

  window.addEventListener(FIREFOX ? "beforeunload" : "pagehide", onLeavePage);

  /* --- Other people's short drops --- */

  var ON_PURPOSE = 3000; // ms between turning AFK and leaving
  var afkChanged = {}; // by name: when they last turned AFK or stopped being AFK

  function noteAfk(data) {
    var item = findUserlistItem(data.name);
    var before = item && item.data("meta");
    if (before && !!before.afk !== !!data.meta.afk) afkChanged[data.name] = Date.now();
  }

  // Asked only as someone leaves, so the note has done its work
  function leftOnPurpose(name) {
    var recent = Date.now() - afkChanged[name] < ON_PURPOSE;
    delete afkChanged[name];
    return recent;
  }

  var leaving = {}; // by name: { timer, waiting: [what to handle if they don't come back] }
  var returned = {}; // by name: when they came back

  function finish(name, packets) {
    if (leaving[name]) clearTimeout(leaving[name].timer);
    delete leaving[name];
    packets.forEach(function (data) {
      // CyTube skips chat that is older than the newest line
      if (data[0] === "chatMsg") data[1].time = Math.max(data[1].time, LASTCHAT.time);
      receive.call(socket, { data: data });
    });
  }

  function holdLeave(name, data) {
    var entry = leaving[name];
    if (!entry) {
      entry = leaving[name] = { waiting: [] };
      entry.timer = setTimeout(function () { finish(name, entry.waiting); }, QUIET_FOR);
    }
    entry.waiting.push(data);
    return true;
  }

  function isMyReturn(name) {
    return name === CLIENT.name && Date.now() < resyncUntil && !!findUserlistItem(name);
  }

  // Returns true if this is part of someone leaving, or of coming straight back
  function isShortTrip(event, data) {
    var name, line;
    if (event === "setUserMeta") noteAfk(data);
    if (event === "userLeave") return !leftOnPurpose(data.name) && holdLeave(data.name, [event, data]);
    if (event === "addUser" && (leaving[data.name] || isMyReturn(data.name))) {
      finish(data.name, []);
      returned[data.name] = Date.now();
      Callbacks.addUser(data); // refreshes their place in the list, without the v4c script's "joined"
      return true;
    }
    if (event === "userlist") { // the whole list is new, so only the lines in chat are left
      for (name in leaving) {
        finish(name, leaving[name].waiting.filter(function (item) { return item[0] === "chatMsg"; }));
      }
    } else if (event === "chatMsg" && data.username === "[server]") {
      line = /^(\S+) (joined|left|disconnected)\b/.exec(data.msg);
      if (!line) return false;
      if (line[2] !== "joined") return holdLeave(line[1], [event, data]);
      if (Date.now() - returned[line[1]] < 3000) {
        delete returned[line[1]];
        return true;
      }
    }
    return false;
  }

  /* --- Everything the server sends comes through here first --- */

  var receive = socket.onevent;
  if (typeof receive === "function") {
    socket.onevent = function (packet) {
      var event = packet.data && packet.data[0];
      var data = packet.data && packet.data[1];
      try {
        if (Date.now() < resyncUntil) {
          if (event === "userlist" && !pollSent && $("#pollwrap .well.active").length) {
            receive.call(socket, { data: ["closePoll"] }); // it was closed during the drop
          }
          if (event === "userlist") pollSent = true; // it comes after the poll, so only look once
          var instead = repeats.hasOwnProperty(event) && repeats[event](data);
          if (instead === true) return;
          if (instead) packet = Object.assign({}, packet, { data: instead });
        }
        if (event === "changeMedia") lastMedia = mediaKey(data);
        if (event === "newPoll") pollOpen = data.timestamp;
        if (event === "playlist") playlistWanted = false;
        if (hide && isShortTrip(event, data)) return;
      } catch (e) {
        console.error("connection.js", e); // carry on as CyTube would
      }
      return receive.call(socket, packet);
    };
  }

  /* --- The option --- */

  function setHide(value) {
    hide = value;
    setOpt(HIDE_KEY, hide);
    if (hide) return;
    resyncUntil = 0;
    if (dropped) tellLost();
    Object.keys(leaving).forEach(function (name) { finish(name, leaving[name].waiting); });
  }

  var tries = 0;
  (function addOption() {
    if (window.RoomLabsMenu) {
      RoomLabsMenu.add("hideInterruptions", "Hide Connection Interruptions",
        function (option) { setHide(option.value); }, hide);
    } else if (++tries < 240) setTimeout(addOption, 250); // the menu is still loading
  })();

  window.RoomConnection = { refresh: refresh };
})();
