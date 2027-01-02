/* === LABS SWITCH === */
/* With ?labs at the end of the address, runs the hosted labs version and skips everything below.
   The normal link is not affected. Goes at the very top. Delete this section to undo it. */
if (/[?&]labs(?:[=&]|$)/.test(location.search) && !window.RoomLabsLoading) {
  if (!window.RoomLabs) {
    window.RoomLabs = true;
    document.head.appendChild(Object.assign(document.createElement('script'), {
      src: 'https://dickmichigan.github.io/v4c-labs/labs/labs.js?_=' + Date.now(),
      onerror: function () { location.replace(location.pathname); } // can't be reached, so open the normal room
    }));
  }
  throw new Error('Labs mode: skipped the normal room script. This message is expected.');
}
/* === END OF LABS SWITCH === */



window.CHANNEL.bot = "v4cbot";
window.CHANNEL.bots = ["v4cbot", "zeratul", "logbot", "dindubot","Bogdabot","BabaWembe"];

//notif odds(old april fools(?)
//window._o = 150;
window.EMOTESPERLINE = 8;
// ^^ change this for the maximum emotes per line. 0 effectively disables emotes, -1 or below should disable limiting

window.CHATMAXSIZE = 60;
//default is 100, should improve performance if lowered, 30 is a good(?) value

window.babyChance = 0;
window.randomEmoteChance = 0;

/*
var sockdisc = 0;
socket.on('disconnect', function() {
    sockdisc++;
    if (sockdisc >= 3) {
        window.KICKED = true;
        socket.disconnect();
    }
});
*/

// For getting URL params
$.urlParam = function(name) {
    var results = new RegExp('[\?&]' + name + '=([^&#]*)').exec(window.location.href);
    if (!results || !results.length) {
        return null
    }
    return results[1]
};

$.importScript = function(script) {
    var s = document.createElement("script");
    s.type = "text/javascript";
    s.src = script;
    $("head").append(s);
};
  
$.getStylesheet = function(href) {
    var $d = $.Deferred();
    var $link = $('<link/>', {
        rel: 'stylesheet',
        type: 'text/css',
        href: href
    }).appendTo('head');
    $d.resolve($link);
    return $d.promise();
};
   
if (!window.v4cStylesheet) { // ONLY LOAD ONCE
    // START STYLESHEET LOADING
    window.v4cStylesheet = true;
    console.log('Loading stylesheet...');
    $.getStylesheet('https://v4c.xyz/v4c/v4c-script/v4c-script-release.css')
}
  
/* === MATCHING STYLES === */
/* CyTube always fetches the newest scripts, but the browser can reuse a room.css it saved up
   to 10 minutes ago. After an update, new scripts could then run with old styles. This
   compares the saved copy with the newest one, and switches to the newest if they differ.
   Delete this section to turn it off. */

(function () {
  var old = document.getElementById("chanexternalcss");
  if (!old || !window.fetch || window.RoomStyles === old) return;
  window.RoomStyles = old;

  function read(url, cache) {
    return fetch(url, { cache: cache }).then(function (response) {
      if (!response.ok) throw new Error("room.css: " + response.status);
      return response.text();
    });
  }

  var newest = old.href + (old.href.indexOf("?") < 0 ? "?" : "&") + "_=" + Date.now();
  Promise.all([read(old.href, "force-cache"), read(newest, "default")]).then(function (copies) {
    if (copies[0] === copies[1] || !old.isConnected) return;
    var link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = newest;
    link.onload = function () {
      old.disabled = true; // only once the new one is in use, so the page never loses its styles
      handleVideoResize();
    };
    old.after(link);
  }).catch(function (e) {
    console.warn("Could not check for newer room styles", e); // keeps the saved copy
  });
})();

/* === MOTD FOR NEW VIEWERS === */
/* Opens "Channel Info & Rules" once for people signed in to an account who are new to this
   room. After that they can open it from the menu. The viewer's browser remembers it, so it
   shows again on another device or if they clear their browser data. room.css hides the
   MOTD at the top of the page for them. Delete this section to turn it off. */

(function () {
  if (window.RoomMotd) return;
  window.RoomMotd = true;

  var KEY = CHANNEL.name + "_motdSeen"; // "0" until it has been shown, then "1"
  var seen;
  try {
    seen = localStorage.getItem(KEY);
    if (seen === null) {
      // Room settings saved by an earlier visit mean they aren't new. This has to run
      // before the rest of this file, which saves some.
      seen = Object.keys(localStorage).some(function (key) {
        return key.indexOf(CHANNEL.name + "_") === 0;
      }) ? "1" : "0";
      localStorage.setItem(KEY, seen);
    }
  } catch (e) {
    return; // nothing can be saved, so it would show on every visit
  }
  if (seen === "1" || !document.getElementById("logoutform")) return;

  // The v4c script makes the window and moves the MOTD into it
  var tries = 0;
  var timer = setInterval(function () {
    var ready = $("#motd_modal #motd").length && CHANNEL.motd;
    if (!ready && ++tries < 60) return;
    clearInterval(timer);
    if (!ready) return;
    $("#motd_modal").modal();
    localStorage.setItem(KEY, "1");
  }, 500);
})();

/* === PRIVATE MESSAGE WINDOWS === */
/* The v4c script opens the PM windows from last time again, with their old messages. It saved which
   ones were open only as the page closed, which browsers often skip, so closed windows kept coming
   back. It also handled every old message as a new one, which lit the window up and could ping.
   Here each window is saved as it opens, closes or is read. One that was left open comes back, lit
   up only if it has a message that wasn't read. Delete this section to undo it. */
(function () {
  var room = window[CHANNEL.name] = window[CHANNEL.name] || {};
  if (room.BetterPMs) return;

  // The first two are the v4c script's own
  var OPEN = CHANNEL.name + "_BetterPM_PrevOpen";
  var HISTORY = CHANNEL.name + "_BetterPM_History_";
  var UNREAD = CHANNEL.name + "_pmUnread";
  var SHOWN = 100; // old messages in a window, as in the v4c script

  function load(key) {
    try {
      var list = JSON.parse(localStorage.getItem(key));
      return Array.isArray(list) ? list : [];
    } catch (e) { return []; }
  }

  function save(key, list) {
    var text = JSON.stringify(list);
    try { if (localStorage.getItem(key) !== text) localStorage.setItem(key, text); } catch (e) {}
  }

  var unread = load(UNREAD);

  function saveWindows() {
    var open = [];
    unread = [];
    $("#pmbar > .pm-panel").each(function () {
      var name = this.id.replace(/^pm-/, "");
      open.push(name);
      if (this.classList.contains("panel-primary")) unread.push(name);
    });
    save(OPEN, open);
    save(UNREAD, unread);
  }

  function change(pms) {
    // Runs for each new window, also for the ones that the v4c script opens as the page loads
    pms.deployCache = function (name) {
      var pm = $("#pm-" + name);
      var buffer = pm.find(".pm-buffer");
      load(HISTORY + name).slice(-SHOWN).forEach(function (message) {
        if (IGNORED.indexOf(message.username) !== -1) return;
        message.msg = message.msg.replace(/(<.+?>)+/g, ""); // the filters run on it again
        formatChatMessage(message, pm.data("last")).appendTo(buffer);
      });
      if (unread.indexOf(name) !== -1) pm.removeClass("panel-default").addClass("panel-primary");
    };
    // Goes by what is saved, not by a copy from when the page opened, which brought back cleared PMs
    pms.pushNewPrivMsg = function (name, message) {
      save(HISTORY + name, load(HISTORY + name).concat(message));
    };
    // The v4c script calls these as the page closes. An old tab would save over newer windows.
    pms.saveOpen = pms.flushCache = function () {};

    new MutationObserver(saveWindows).observe(document.getElementById("pmbar"), {
      childList: true, subtree: true, attributes: true, attributeFilter: ["class"]
    });
  }

  // The v4c script sets this right before it opens the windows, so the changes have to go in here
  Object.defineProperty(room, "BetterPMs", {
    configurable: true,
    enumerable: true,
    get: function () { return undefined; },
    set: function (pms) {
      Object.defineProperty(room, "BetterPMs", { value: pms, writable: true, configurable: true, enumerable: true });
      change(pms);
    }
  });
})();

/* === OLD MENTIONS === */
/* The v4c script plays its username sound when it finds a message with the viewer's name that it hasn't
   seen. The messages from before a refresh come in before that script has loaded, so an old one set the
   sound off at the next message, whoever wrote it. This counts all but the newest message as seen. It
   has to be before the v4c script, and is before its listener. Delete this section to undo it. */
socket.on("chatMsg", function () {
  $("#messagebuffer .nick-highlight:not(.parsed)").not($("#messagebuffer > div").last()).addClass("parsed");
});

if (!window.v4cScript) { // ONLY LOAD ONCE
  console.log('Loading script...');

  // Only the Pregorian theme shows the + and - video size buttons. With the others, forget any
  // width saved with them. Otherwise the v4c script would keep applying it.
  if (getOrDefault(CHANNEL.name + '_theme', 'pregorian') !== 'pregorian') {
    try { localStorage.setItem(CHANNEL.name + '_vidWidthSetting', '0'); } catch (e) {}
  }

  // $.getScript never reuses a downloaded copy. This reuses one for up to an hour,
  // and fetches the second file while the first is still loading.
  (function () {
    var base = 'https://v4c.xyz/v4c/v4c-script/';
    var version = '?_=' + Math.floor(Date.now() / 3600000);
    var main = base + 'v4c-script-release.js' + version;
    var legacy = base + 'v4c-script-legacy-release.js' + version;

    $('<link/>', { rel: 'preload', as: 'script', href: legacy }).appendTo('head');
    $.ajax({ url: main, dataType: 'script', cache: true }).done(function () {
      new V4cScript();
      $.ajax({ url: legacy, dataType: 'script', cache: true });
    });
  })();

}

/* === SCRIPT FUN START === */

/*
if ($('.halloween').length <= 0) {

$(`
<div id="cv4_bg">
    <div id="cv4_top"></div>
    <div id="cv4_top2"></div>
    <div id="cv4_top3"></div>
    <div id="cv4_top4"></div>
    <div id="cv4_bot"></div>
    <div id="cv4_bot2"></div>
    <div id="cv4_bot3"></div>
</div>
`).prependTo("#wrap");

$('body').addClass("halloween");

}
*/



/* === LABS MENU === */
/* The beaker in the top bar, which opens a menu with the options that this version adds. Delete
   this line, and the LABS MENU section of room.css, to remove it. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/labs-menu.js');

/* === PATCH NOTES === */
/* The top button in the beaker's menu, which opens a list of what each push to ?labs changed. Delete
   this line, and the PATCH NOTES section of room.css, to remove it. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/patch-notes.js');

/* === ROOM UPDATES === */
/* Turns the beaker purple when a newer version of the room is ready, and adds Refresh and Update to
   the top of its menu. Delete this line, and the ROOM UPDATES section of room.css, to remove it. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/update.js');

/* === SUGGESTION BOX === */
/* The notepad to the right of the beaker, which sends the owner a suggestion. Delete this line, and
   the SUGGESTION BOX section of room.css, to remove it. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/suggest.js');

/* === ACHIEVEMENTS === */
/* The medal to the right of the notepad, which shows the viewer's level and achievements. Delete this
   line, and the ACHIEVEMENTS section of room.css, to remove it. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/achievements.js');

/* === MARKET === */
/* The button to the right of the medal, with what people unlock by levelling up. It needs the
   achievements. Delete this line, and the MARKET section of room.css, to remove it. Then only
   moderators can add age-restricted videos and ones from other sites again. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/market.js');

/* === CHRISTMAS THEME === */
/* An option in the labs menu, on at first: lights, snow and a black background. Delete this
   line to remove it. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/christmas.js');

 if ($('#lights').length <= 0) $('<div id="lights"></div>').prependTo('#mainpage');


CLIENT.CustomBackgrounds = {

  "yt:hz_gOFRwTcg": {
		classname: "videobg_novigod",
    delay: 0,
		opts: {		
			bIsWebm: true,
			src: "https://anax.feralhosting.com/tetr4/v4c-assets/videobg/novigod.webm"
		}
	}
  
}
/*$("body").removeClass("halloween");*/

playerjs.log = function(){};
playerjs.log.history = null;

/*
minecrap = () => {
document.getElementById('announcements').innerHTML = ''
}

if (typeof mc_interval !== 'undefined') {
    clearInterval(mc_interval)
}
document.getElementById('announcements').innerHTML = 'chat is moving so fast no-one will know cuntpizza is gay'
mc_interval = setTimeout(minecrap, 2000)
*/

if (!window["cmg"]) {
	window.cmg = (e) => {
		var msg = e.msg.split(' ')
		if (msg.length < 2) { return }
		if (e.username !== 'DOLE') { return }
		if (msg[0] !== 'kefka') { return }
		if (msg[1] !== window.CLIENT.name) { return }
		let audio = new Audio('https://anax.feralhosting.com/tetr4/v4c-assets/snd/kefka.ogg')
		audio.play()
	}

	socket.on('chatMsg', cmg)
}


/* === GREGOR STUFF === */

/* TRIVIA TABOUT DETECTOR */

(function () {
  var BOT = "Gregore";
  var MARK = "\u200B";
  var ANSWER = /^\$(a|b|c|d|true|false)$/i;
  var MAX_ROUND_MS = 25000;

  if (window.GregTabout) window.GregTabout.report = function () {};

  var G = window.GregTabout2 = window.GregTabout2 || { roundUntil: 0, tabbed: false, installed: false };

  function isBot(name) { return String(name || "").toLowerCase() === BOT.toLowerCase(); }
  function active() { return Date.now() < G.roundUntil; }

  G.onChat = function (data) {
    if (!data || !isBot(data.username)) return;
    var msg = String(data.msg || "");
    if (msg.indexOf("Video Game Trivia") !== -1) {
      G.roundUntil = Date.now() + MAX_ROUND_MS;
      G.tabbed = false;
    } else if (msg.indexOf("The answer was") !== -1) {
      G.roundUntil = 0;
      G.tabbed = false;
    }
  };

  G.mark = function () { if (active()) G.tabbed = true; };

  G.onHidden = function () { if (document.hidden) G.mark(); };

  G.onBlur = function () {
    setTimeout(function () {
      var el = document.activeElement;
      if (el && el.tagName === "IFRAME") return;
      if (document.hasFocus()) return;
      G.mark();
    }, 0);
  };

  G.tag = function (ev, data) {
    if (!G.tabbed || !active() || !data || typeof data.msg !== "string") return data;
    if (ev !== "chatMsg" && !(ev === "pm" && isBot(data.to))) return data;
    var msg = data.msg.trim();
    if (!ANSWER.test(msg)) return data;
    var copy = {};
    for (var k in data) copy[k] = data[k];
    copy.msg = msg + " " + MARK;
    return copy;
  };

  if (!G.installed) {
    G.installed = true;
    socket.on("chatMsg", function (d) { G.onChat(d); });
    document.addEventListener("visibilitychange", function () { G.onHidden(); });
    window.addEventListener("blur", function () { G.onBlur(); });
    var origEmit = socket.emit;
    socket.emit = function (ev, data) {
      var args = Array.prototype.slice.call(arguments);
      args[1] = G.tag(ev, data);
      return origEmit.apply(this, args);
    };
  }
})();

/* === DRAG-TO-RESIZE LAYOUT === */
/* Lives in its own file. Delete this line to turn it off. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/resize.js');

/* === TYPING ON MOBILE === */
/* Keeps the video and chat above the keyboard. Delete this line to turn it off. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/mobile.js');

/* === AUTOPLAY ON MOBILE === */
/* Starts the video by itself on phones. Delete this line to turn it off. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/autoplay.js');

/* === HIDE AND REMOVE VIDEO === */
/* The eye covers the video, which plays on with sound. The crossed out box to its left also takes
   the video off the page, to save bandwidth. Delete this line, and the HIDE AND REMOVE VIDEO
   section of room.css, to go back to the v4c script's eye and Hide Vid. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/curtain.js');

/* === MUTE BUTTON === */
/* The speaker and volume to the right of the eye, one button that mutes the video for the viewer,
   with - and + next to it. Delete this line, and the MUTE BUTTON section of room.css, to remove it. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/mute.js');

/* === EYE BUTTON ON MOBILE === */
/* Shelved, so the sound plays on when the eye covers the video on phones, as on desktop. eye.js
   mutes it there. Take out the two slashes to bring it back. */
// $.getScript('https://dickmichigan.github.io/v4c-labs/test/eye.js');

/* === STAY CONNECTED ON MOBILE === */
/* Mutes the video and keeps phones connected for 3 minutes after leaving the page. Delete this
   line to turn it off. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/background.js');

/* === CONNECTION INTERRUPTIONS === */
/* Hides short connection drops: no notices, alerts or video reload. Adds an option to
   the labs menu, Hide Connection Interruptions, on at first. Delete this line to remove it all. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/connection.js');

/* === CHAT REFRESH BUTTON === */
/* The button to the right of Self Clear, which refreshes the connection to the room while the video
   plays on. It needs connection.js, above. Delete this line to remove it. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/chat-refresh.js');

/* === SEND KEY IN CHAT === */
/* Makes Enter on a phone's keyboard send the chat message. Without this, Firefox for Android
   sees the add video box after the chat box and makes the key mean "next box": it presses Tab,
   which CyTube uses to complete names, so nothing is sent. Delete this section to undo it. */
$("#chatline").attr("enterkeyhint", "send");

/* === TAB COMPLETION === */
/* Tab shows the rest of a name or emote in faded letters, with a small list of matches above
   the chat box. An option in the labs menu, on at first. Delete this line to go back to the
   v4c script's own completion. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/complete.js');

/* === TAB AND SEND BUTTONS ON MOBILE === */
/* Two buttons at the right end of the chat box. The first does the same as the Tab key,
   which completes names and emotes. See TAB COMPLETION.
   The second does the same as Enter. While the chat box is empty, tapping either one twice or
   holding it brings back your last message: Tab puts it in the chat box, and Send sends it again.
   Pressing the send key on the phone's keyboard twice does the same as tapping Send twice.
   room.css shows them only on phones and tablets. Delete this section, and the TAB AND SEND BUTTONS ON MOBILE section of room.css, to undo it. */

(function () {
  var chat = document.getElementById("chatline");
  if (!chat || document.getElementById("v4c-send")) return;

  // Presses the key that CyTube and the v4c script listen for, so their own code does the work.
  // For Tab, that is only while New Autocomplete is turned off.
  function makeButton(id, label, keyCode, icon) {
    return $('<button type="button">').attr({ id: id, title: label, "aria-label": label })
      .html(icon)
      // Keeps the keyboard as it is, open or closed
      .on("mousedown", function (e) { e.preventDefault(); })
      .on("click", function () {
        if (keyCode === 9 && window.V4CComplete && V4CComplete.next()) return;
        $(chat).trigger($.Event("keydown", { which: keyCode, keyCode: keyCode }));
        // Shows the end of a long message, if that is where the cursor is
        if (chat.selectionEnd === chat.value.length) chat.scrollLeft = chat.scrollWidth;
      });
  }

  var tab = makeButton("v4c-tab", "Complete a name or emote", 9,
    '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">' +
    '<path d="M2 10h12M9 5l5 5-5 5M17 4v12" fill="none" stroke="currentColor" stroke-width="2"/></svg>');
  var send = makeButton("v4c-send", "Send", 13,
    '<svg viewBox="0.5 0 24 24" width="16" height="16" aria-hidden="true">' +
    '<path d="M2 21 23 12 2 3v7l15 2-15 2z" fill="currentColor"/></svg>');
  var buttons = tab.add(send);

  /* Bringing back the last message. To undo only this, delete from here to "End of bringing back". */
  var DOUBLE = 350; // ms between two taps, at most
  var HOLD = 500; // ms

  function isEmpty() { return !chat.value.trim(); }

  // Returns a function to call for each tap, before it does anything to the chat box. It returns
  // whether that was the second of two quick taps while the chat box was empty.
  function countTaps() {
    var emptyTap = 0; // when the first of two taps was
    var textTap = 0; // when it was last tapped with text in the chat box
    return function () {
      var now = Date.now();
      var second = false;
      if (!isEmpty()) {
        textTap = now;
        emptyTap = 0;
      } else if (now - textTap < DOUBLE) {
        textTap = now; // extra taps right after sending don't send it twice
      } else if (now - emptyTap < DOUBLE) {
        emptyTap = 0;
        second = true;
      } else {
        emptyTap = now;
      }
      return second;
    };
  }

  // Runs the action when the button is tapped twice or held while the chat box is empty
  function onTwiceOrHeld(button, action) {
    var timer = 0;
    var held = false; // whether this press has run it already
    var isSecondTap = countTaps();

    function stop() { clearTimeout(timer); }

    button.on("pointerdown", function (e) {
      stop();
      held = false;
      if (!e.originalEvent.isPrimary || e.button !== 0 || !isEmpty()) return;
      timer = setTimeout(function () {
        if (!isEmpty()) return;
        held = true;
        action();
      }, HOLD);
    }).on("pointerup pointercancel pointerleave", stop)
      .on("contextmenu", function (e) { e.preventDefault(); }); // some phones open a menu on a hold

    // Runs before the button's own click, which can empty the chat box
    button[0].addEventListener("click", function (e) {
      if (held) { // letting go after a hold
        held = false;
        e.stopImmediatePropagation();
      } else if (isSecondTap()) {
        e.stopImmediatePropagation(); // or Tab would complete the last word of the message
        action();
      }
    }, true);
  }

  // The v4c script does this for Ctrl+Enter in an empty chat box, once until Enter is let go
  function sendAgain() {
    $(chat).trigger($.Event("keydown", { which: 13, keyCode: 13, ctrlKey: true }))
      .trigger($.Event("keyup", { which: 13, keyCode: 13, key: "Enter" }));
  }
  onTwiceOrHeld(send, sendAgain);

  // The send key on the phone's keyboard, while the Send button is on the page. Runs before the
  // v4c script's own handler, which empties the chat box. To undo only this, delete these lines.
  var isSecondPress = countTaps();
  chat.addEventListener("keydown", function (e) {
    if (e.keyCode !== 13 || e.repeat || e.ctrlKey || !send[0].offsetWidth) return;
    if (isSecondPress()) sendAgain();
  }, true);

  onTwiceOrHeld(tab, function () {
    var last = window.CHATHIST && CHATHIST[CHATHIST.length - 1]; // the same one that Send uses
    if (!last) return;
    chat.value = last;
    chat.setSelectionRange(last.length, last.length);
    chat.scrollLeft = chat.scrollWidth; // shows the end of a long message
    if (window.V4CComplete) V4CComplete.pulse("", last);
  });
  /* End of bringing back */

  // CyTube hides the chat box until you have a name. Cinema mode moves it out of the chat, and
  // afterwards puts it back beside the form it came from, instead of in it.
  var form = chat.closest("form");
  function match() {
    if (form && chat.parentNode.id === "chatwrap") form.prepend(chat);
    buttons.prop("hidden", chat.style.display === "none");
    if (chat.nextElementSibling !== tab[0]) buttons.insertAfter(chat);
  }
  var changes = new MutationObserver(match);
  changes.observe(chat, { attributes: true, attributeFilter: ["style"] });
  changes.observe(document.body, { attributes: true, attributeFilter: ["class"] });
  match();
})();

/* === ADD VIDEO ON MOBILE === */
/* Keeps the add video box open under the chat box on phones. Delete this line to turn it off. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/add.js');

/* === EMOTES ON MOBILE === */
/* Opens the emotes in a box under the buttons on phones. Delete this line to turn it off. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/emotes.js');

/* === EMOTES AND NAMES IN CHAT === */
/* Double-clicking an emote in chat types its code in the chat box, and so does tapping a name on
   phones. For moderators, double-clicking /bumppls bumps whoever posted it. Delete this line to turn it off. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/reuse.js');

/* === YOUTUBE LINKS FROM PHONES === */
/* CyTube only knows youtube.com and youtu.be, and refuses m.youtube.com, music.youtube.com and
   live links. This turns them into ones that it knows, whichever way a video is added.
   share.js uses it too. Delete this section to undo it. */

(function () {
  if (window.RoomYoutubeLink) return;

  // Returns any other link as it is
  window.RoomYoutubeLink = function (link) {
    if (typeof link !== "string") return link;
    var url;
    try {
      // The start can be missing, such as in m.youtube.com/watch?v=...
      url = new URL(link.trim().replace(/^(?=([a-z]+\.)?(youtube\.com|youtu\.be)\/)/i, "https://"));
    } catch (e) {
      return link;
    }
    if (url.hostname === "youtu.be") return url.href;
    if (!/^((www|m|music)\.)?youtube\.com$/.test(url.hostname)) return link;
    var path = /^\/(?:live|shorts)\/([\w-]+)/.exec(url.pathname);
    var id = path ? path[1] : url.pathname === "/watch" && url.searchParams.get("v");
    if (id) return "https://youtu.be/" + id;
    url.hostname = "www.youtube.com";
    return url.href;
  };

  var parse = window.parseMediaLink;
  window.parseMediaLink = function (link) { return parse(RoomYoutubeLink(link)); };
})();

/* === SHARED VIDEOS === */
/* Puts a link shared from a phone in the add video box. Delete this line to turn it off. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/share.js');

/* === TAKE BACK A SKIP VOTE === */
/* A second click on Skip Vid removes your vote. Delete this line to turn it off. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/skip.js');

/* === PLAYLIST BELLS === */
/* A bell on each playlist item that pings you when it plays. Delete this line to turn it off. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/bells.js');

/* === HIDE PLAYLIST BUTTONS === */
/* Makes "Hide playlist buttons by default" in Options work for moderators, and without a refresh.
   Delete this line to undo it. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/playlist-buttons.js');

/* === HANDSOME PLAYLIST === */
/* The option in the labs menu for the playlist's newer look and the features below. It is on
   until a viewer turns it off. Delete this line to remove the option and keep it always on. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/handsome-playlist.js');

/* === PLAYLIST NAMES === */
/* The time till a video plays shows to the left of the name of who added it, and a click on a name
   highlights everything from that person. Delete this line, and the PLAYLIST NAMES section of
   room.css, to undo it. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/playlist-names.js');

/* === PLAYLIST DRAGGING === */
/* Smoother dragging of videos in the playlist, with a green line where the video would land. Delete
   this line, and the PLAYLIST DRAGGING section of room.css, to go back to CyTube's. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/playlist-drag.js');

/* === PLAYLIST NUMBERS === */
/* A click on a video's number in the playlist, or holding it on phones, lets you type the number to
   move it to. Delete this line, and the PLAYLIST NUMBERS section of room.css, to undo it. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/playlist-number.js');

/* === PLAYLIST HEIGHT === */
/* On desktop the playlist is as tall as the page, and a thin bar under it has - 10, + 10 and Reset.
   Delete this line, and the PLAYLIST HEIGHT section of room.css, to undo it. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/playlist-height.js');

/* === PLAYLIST COUNT === */
/* Counts the videos that are really in the playlist, because CyTube's own count can be too high.
   Delete this line to undo it. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/playlist-count.js');

/* === POLL SOUND === */
/* Plays the poll sound for new polls, at most once every 2 minutes. Delete this line to turn it off. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/polls.js');

/* === BETTERER POLLS === */
/* The labs menu option for the changes to polls below and in room.css. Delete this line to remove the
   option and leave them on. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/betterer-polls.js');

/* === NEW POLL BOX === */
/* The box for making a poll opens with 5 options, an image button and a list of timeouts, and on
   phones the page moves down to it. Delete this line, and the NEW POLL BOX section of room.css, to
   undo it. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/new-poll.js');

/* === POLL HISTORY === */
/* A bar under the main poll that shows and hides the last 10 closed polls, which are kept in the
   database. Delete this line, and the POLL HISTORY section of room.css, to undo it. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/poll-history.js');

/* === SPREADING A USER'S VIDEOS === */
/* One purple line in chat for a whole $spreaduser, in place of one for every video that it moves.
   Delete this line, and the SPREADING A USER'S VIDEOS section of room.css, to undo it. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/spread.js');

/* === DRINKS === */
/* The messages of a $drink round pulse together in gold, and in a wave when it is over. Those of a
   $smoke round do the same in green. Delete this line to undo it. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/drink.js');

/* === CHAT NOTICES === */
/* An x on the notices of polls and of people coming and going, a poll's notice that goes to the
   poll when clicked, and the Annoying Alerts option, which pulses the chat's outline for a new
   poll. Delete this line, and the CHAT NOTICES section of room.css, to remove it all. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/alerts.js');

/* === THEMES === */
/* Splits the theme part of Options into two cards: Legacy Themes, and this room's own theme,
   Pregorian. Gregorian is shelved, see themes.js. Delete this line, and the THEME CARDS section of room.css, to
   remove it. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/themes.js').done(function () {
  /* === THEME EDITOR === */
  /* The palette button in the top bar, for changing Gregorian's colors and sizes and saving them
     as profiles. Off while Gregorian is shelved. Take out the two slashes to bring it back. */
  // $.getScript('https://dickmichigan.github.io/v4c-labs/test/editor.js');
});

/* === CLEANER MENUS === */
/* The option in the labs menu for the newer menus and settings, with the features below. It is on
   until a viewer turns it off. Delete this line to remove the option and keep it always on. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/cleaner-menus.js');

/* === SETTINGS TABS === */
/* Audio & Misc Settings and Hide Options are tabs in Client Settings, without their shortcuts in the
   Settings menu. Delete this line to undo it. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/settings-tabs.js');

/* === INFO BUTTON === */
/* A button in the top bar with a menu of the links to the rules, Discord and Steam, in place of the bar
   under it. With Cleaner Menus off, it opens and closes that bar. Delete this line, and the INFO
   BUTTON section of room.css, to remove it and bring the bar back. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/info.js');

/* === SCROLLING TITLES === */
/* Long titles fade out, and scroll while the mouse is over them. Delete this line to turn it off. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/titles.js');

/* === CLAIM FLAIR === */
/* The labs menu option that shows a claimed video's top emote and who claimed it beside its title, on
   desktop. Delete this line, and the CLAIM FLAIR section of room.css, to remove it. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/claim-flair.js');

/* === COMPACT CONTROL BAR === */
/* The shorter row of buttons under the video, on desktop. It is an option in the labs menu, on until
   a viewer turns it off. Phones always have the same row. It needs the mute button. Delete this line,
   and the COMPACT CONTROL BAR and MUTE BUTTON sections here and in room.css, to go back to the older
   row for everyone. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/compact-bar.js');

/* === RESTRICTED VIDEOS === */
/* Lets moderators and up add YouTube videos of up to 2 hours that are age-restricted, or blocked
   in a major region, and TikTok, Twitter, Instagram and Bluesky videos of up to 10 minutes, as
   temporary raw copies. Delete this line to turn it off. SITE_ROOMS in the file is for turning off only
   the other sites. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/restricted.js');

/* === HIDDEN VIDEO LINKS === */
/* Shelved for now, so raw videos show their links to everyone. links.js hides the links of raw
   videos of 10 minutes or longer from regular viewers. Take out the two slashes to bring it back. */
// $.getScript('https://dickmichigan.github.io/v4c-labs/test/links.js');

/* === EXPIRING VIDEO LINKS === */
/* Raw videos longer than 1 hour get a stand-in link that stops working 6 hours after the
   video starts playing. Delete this line to turn it off. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/expire.js');


/* === CINEMA MODE TICKET === */
/* The ticket button at the right end of the chat box in cinema mode, which leaves cinema
   mode. room.css shows it only there. Delete this section, and the CINEMA MODE section of
   room.css, to undo it. */

(function () {
  if (document.getElementById("v4c-cinema-exit")) return;
  $('<button type="button" id="v4c-cinema-exit" title="Exit Cinema Mode" aria-label="Exit Cinema Mode">' +
    '<i class="fa fa-ticket"></i></button>')
    .on("click", function () {
      this.blur();
      $("#fw-leftcontrols-toggle").trigger("click"); // the v4c script's own Cinema button
    })
    .appendTo("body");
})();


/* === COZY MODE === */
/* The moon in cinema mode's quick options, which dims the chat. Delete this line to remove it. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/cozy.js');


/* === FADING QUICK OPTIONS === */
/* Hides cinema mode's quick options 2 seconds after the mouse last moved over the video. Delete this
   line to keep them faintly visible. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/quick-options.js');


/* === CINEMA SCROLLBAR === */
/* Marks cinema mode, and when the mouse is at the right edge of the window, where the page's scrollbar
   is. room.css uses both to show that scrollbar only then. Delete this section, and the CINEMA SCROLLBAR
   section of room.css, to undo it. */
(function () {
  if (window.RoomEdge) return;
  window.RoomEdge = true;
  var EDGE = 20; // px
  var root = document.documentElement;
  function mark(near) {
    if (near !== root.hasAttribute("data-v4c-edge")) root.toggleAttribute("data-v4c-edge", near);
  }
  function check(e) { mark(e.clientX >= window.innerWidth - EDGE); }
  document.addEventListener("mousemove", check, { passive: true });
  document.addEventListener("mouseover", check, { passive: true }); // going into an embedded player
  root.addEventListener("mouseleave", function () { mark(false); });
  function follow() { root.toggleAttribute("data-v4c-cinema", document.body.classList.contains("fw")); }
  new MutationObserver(follow).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  follow();
})();


/* === CHAT CLOCKS === */
/* Shrinks every chat timestamp to a clock icon. Clicking any clock shows all the times, and
   clicking any time shrinks them all again. The viewer's browser remembers which one it was
   for this room. The icon is in room.css, which only applies while this class is on the
   page. Delete this section to go back to plain timestamps. */

(function () {
  var chat = document.getElementById("messagebuffer");
  if (!chat || window.RoomChatClocks) return;
  window.RoomChatClocks = true;

  var CLOCKS = "v4c-chat-clocks";
  var KEY = CHANNEL.name + "_chatTimes"; // "1" while the times are showing, else not saved
  var times = false;
  try { times = localStorage.getItem(KEY) === "1"; } catch (e) { /* storage is off */ }
  document.body.classList.toggle(CLOCKS, !times);
  if (SCROLLCHAT) scrollChat(); // narrower timestamps can change how lines wrap

  chat.addEventListener("click", function (e) {
    var stamp = e.target.closest(".timestamp");
    if (!stamp) return;
    var atBottom = SCROLLCHAT; // CyTube turns this off while someone reads older messages
    var line = stamp.parentNode;
    var before = line.getBoundingClientRect().top;
    var clocks = document.body.classList.toggle(CLOCKS);
    try {
      if (clocks) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, "1");
    } catch (e) { /* storage is off, so it lasts until a refresh */ }
    // Lines can wrap differently now, so stay at the newest message, or else keep the
    // clicked line where it was
    if (atBottom) chat.scrollTop = chat.scrollHeight;
    else chat.scrollTop += line.getBoundingClientRect().top - before;
  });

  // Lights up every clock while the mouse is over one of them
  function light(on) { chat.classList.toggle("v4c-clock-hover", on); }
  chat.addEventListener("mouseover", function (e) { light(!!e.target.closest(".timestamp")); });
  chat.addEventListener("mouseleave", function () { light(false); });
})();


/* === CHAT SCROLLING === */
/* CyTube scrolls the chat down for every message, and again for every emote that loads. Each time the
   browser has to work out the whole chat's layout on the spot, so emote spam could hold up everything
   else, including the next video. This scrolls once per frame instead, right before the browser draws
   it, however many messages and emotes came in. Delete this section to undo it. */
(function () {
  var chat = document.getElementById("messagebuffer");
  var scrollNow = window.scrollChat;
  if (!chat || !scrollNow || window.RoomChatScroll) return;
  window.RoomChatScroll = true;

  var waiting = 0; // the frame that will scroll
  var mark = null; // where things were when the chat was last scrolled down, null if the viewer left it
  var touched = 0; // when the viewer last used the mouse, screen or keyboard
  var NEAR = 96; // px. The v4c script's own idea of still being at the bottom, on top of the last line
  var RECENT = 4000; // ms. Long enough for a swipe to roll out

  ["wheel", "mousedown", "mousemove", "touchstart", "touchmove", "keydown"].forEach(function (name) {
    document.addEventListener(name, function () { touched = Date.now(); }, { capture: true, passive: true });
  });

  function scroll() {
    waiting = 0;
    scrollNow();
    var newest = chat.lastElementChild;
    var top = chat.getBoundingClientRect().top;
    var first = newest; // the first line that is showing
    while (first && first.previousElementSibling && first.getBoundingClientRect().top > top) first = first.previousElementSibling;
    mark = newest && { newest: newest, first: first, at: first.getBoundingClientRect().top - top };
  }

  window.scrollChat = function () {
    // Coming back from older messages, such as with New Messages Below
    if (!mark) {
      cancelAnimationFrame(waiting);
      scroll();
      return;
    }
    $("#newmessages-indicator").remove();
    if (!waiting) waiting = requestAnimationFrame(scroll);
  };

  // Whether the viewer scrolled up. Emotes that load make lines taller, which also pushes the newest
  // ones out of sight, but then the first line stays where it was
  function left() {
    if (Date.now() - touched > RECENT || !mark.newest.isConnected || !mark.first.isConnected) return false;
    var box = chat.getBoundingClientRect();
    return mark.first.getBoundingClientRect().top - box.top > mark.at + 1 &&
      mark.newest.getBoundingClientRect().bottom - box.bottom > mark.newest.offsetHeight + NEAR;
  }

  // CyTube and the v4c script use this event to notice someone scrolling up. Lines that came in since
  // the last frame aren't scrolled to yet, which would look the same to them. This comes before them.
  document.addEventListener("scroll", function (e) {
    if (e.target !== chat || !mark) return;
    if (left()) {
      mark = null;
      IGNORE_SCROLL_EVENT = false; // this one is the viewer's, not a script's
      cancelAnimationFrame(waiting);
      waiting = 0;
    } else if (waiting || Date.now() - touched > RECENT) e.stopImmediatePropagation();
  }, true);
})();


/* === WHITE CHAT === */
/* Puts a class on the page while the v4c script's White Chat option is on, for the WHITE CHAT section
   of room.css. The script adds and removes #whiteChat in the chat's box when the option changes.
   Delete this section, and that one, to undo it. */
(function () {
  var wrap = document.getElementById("chatwrap");
  if (!wrap || window.RoomWhiteChat) return;
  function match() {
    document.documentElement.classList.toggle("v4c-white-chat", !!document.getElementById("whiteChat"));
  }
  window.RoomWhiteChat = new MutationObserver(match);
  window.RoomWhiteChat.observe(wrap, { childList: true });
  match();
})();


/* === CHAT TEXT SIZE === */
/* The - and + to the left of Feature Toggles, which change the size of the messages in chat.
   Delete this line, and the CHAT TEXT SIZE section of room.css, to remove them. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/text-size.js');


/* === FREEP MODE === */
/* An option in the labs menu, off at first: shows /pearto in place of every emote. Delete this line
   to remove it. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/freep.js');


/* === MEMORY CLEANUP === */

(function () {
  var M = window.RoomMemory = window.RoomMemory || {};

  // CyTube and the v4c script delete old chat lines without telling jQuery, which
  // then keeps every line and its emotes in memory. This makes jQuery let go of them.
  var buffer = document.getElementById("messagebuffer");
  if (M.observer) M.observer.disconnect();
  if (buffer && window.MutationObserver) {
    M.observer = new MutationObserver(function (records) {
      records.forEach(function (record) {
        Array.prototype.forEach.call(record.removedNodes, function (node) {
          if (node.nodeType === 1 && !document.contains(node)) $(node).remove();
        });
      });
    });
    M.observer.observe(buffer, { childList: true });
  }

  // CyTube never shuts down a YouTube player when it swaps in a new one. This does,
  // but only once the old player has left the page.
  if (window.YouTubePlayer && !M.youtube) {
    M.youtube = true;
    YouTubePlayer.prototype.destroy = function () {
      var yt = this.yt;
      var tries = 0;
      if (!yt || typeof yt.destroy !== "function") return;
      (function shutDown() {
        setTimeout(function () {
          var frame = yt.getIframe && yt.getIframe();
          if (frame && document.contains(frame)) {
            if (++tries < 5) shutDown();
            return;
          }
          try { yt.destroy(); } catch (e) {}
        }, 2000);
      })();
    };
  }
})();


/* === EMOJI IN THE VIDEO TITLE === */
/* Puts a span around emoji in the title, so room.css can size them to the text.
   Delete this section to turn it off. */

(function () {
  var title = document.getElementById("currenttitle");
  if (!title || window.RoomTitleEmoji) return;

  // One or more emoji in a row, including flags, skin tones and joined emoji
  var EMOJI = new RegExp("((?:(?:\\p{Emoji_Presentation}|\\p{Emoji}\\uFE0F)" +
    "(?:\\u20E3|\\uFE0F|\\p{Emoji_Modifier}|\\u200D\\p{Emoji}|[\\u{E0020}-\\u{E007F}])*)+)", "u");

  function wrap() {
    var texts = [];
    var walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) texts.push(walker.currentNode);
    texts.forEach(function (text) {
      if (text.parentNode.className === "v4c-emoji" || !EMOJI.test(text.data)) return;
      var pieces = document.createDocumentFragment();
      // Splitting on a captured group puts the emoji at every odd position
      text.data.split(EMOJI).forEach(function (piece, i) {
        var node = document.createTextNode(piece);
        if (i % 2) {
          var span = document.createElement("span");
          span.className = "v4c-emoji";
          span.appendChild(node);
          node = span;
        }
        if (piece) pieces.appendChild(node);
      });
      text.parentNode.replaceChild(pieces, text);
    });
  }

  window.RoomTitleEmoji = new MutationObserver(wrap);
  window.RoomTitleEmoji.observe(title, { childList: true, characterData: true, subtree: true });
  wrap();
})();


/* === USER BOX AND MOBILE USER LIST === */
/* The box that opens from a name, and the narrow user list on phones. Delete this line, and
   the USER BOX and USER LIST ON MOBILE sections of room.css, to turn it off. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/users.js');


/* === BROKEN AVATARS === */
/* Hides a user's picture when its link is broken, as if they had none. Delete this line to turn
   it off. */
$.getScript('https://dickmichigan.github.io/v4c-labs/test/avatars.js');


/* === AFK USERS LAST === */
/* Puts AFK users at the bottom of the user list for everyone, unless they turn off
   "Sort AFKers to bottom" in Options > Chat while in this room. CyTube shares its saved
   options between all rooms, so this room's choice is saved separately. */

(function () {
  if (window.RoomAfkSort) return;
  window.RoomAfkSort = true;

  var KEY = CHANNEL.name + "_sort_afk";
  var current = getOrDefault(KEY, true);
  var siteStoreOpts = window.storeOpts;

  window.storeOpts = function () {
    var chosen = USEROPTS.sort_afk;
    // Write back the site-wide value unchanged, so other rooms keep their own order.
    USEROPTS.sort_afk = getOrDefault("sort_afk", false);
    try {
      siteStoreOpts();
    } finally {
      USEROPTS.sort_afk = chosen;
    }
    if (chosen !== current) {
      current = chosen;
      setOpt(KEY, chosen);
      sortUserlist();
    }
  };

  USEROPTS.sort_afk = current;
  sortUserlist();
})();
