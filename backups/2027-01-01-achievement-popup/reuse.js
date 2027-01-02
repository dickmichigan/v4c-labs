/*
 * Double-clicking an emote in chat, or tapping it twice on phones, types its code in the chat box.
 * On phones, tapping a name in chat types the name.
 *
 * The code goes after anything already typed, with spaces around it, and pulses once like a
 * completed word. With a mouse, the cursor moves to the chat box, ready to send. On phones the
 * keyboard stays as it was, open or closed.
 *
 * A click on some emotes plays a sound or swaps the emote for another one, which is the v4c
 * script's own doing. To keep a double-click from doing that too, a click only reaches that
 * script after DOUBLE, once no second click has followed. Emotes that do nothing when clicked
 * wait as well, which can't be noticed.
 *
 * For moderators, double-clicking /bumppls sends "$bump NAME" in chat instead, as them, where NAME
 * is whoever posted it. It is the same message as the one from the $bump button in the v4c script's
 * profile card. To undo only this, delete bumpFor and the line that uses it.
 *
 * The emote that the bot calls in a $highnoon duel does nothing when double-clicked, because the
 * first to type it wins. Only the one in the bot's own message is blocked. To undo only this, delete
 * isNoonDraw and the line that uses it.
 *
 * A name goes in the way Tab completes it: after anything already typed, and with a colon if it
 * starts the message. The keyboard opens for the rest of the message. Holding a name opens that
 * person's box instead, which users.js does. With a mouse on a wide page, names work as before.
 *
 * complete.js draws the pulse, whether New Autocomplete is on or off. The EMOTES AND NAMES IN CHAT
 * section of room.css keeps two taps from zooming the page. To remove this, delete that section
 * and the line in room.js that loads this file.
 */
(function () {
  if (window.V4CReuse) window.V4CReuse.destroy();

  var DOUBLE = 350; // ms between the two clicks, at most, and the wait after a single click
  var BOT = "gregore"; // both rooms' bots have this name

  var touch = window.matchMedia("(pointer: coarse)");
  var phone = window.matchMedia("(max-width: 767px)"); // the same as in users.js
  var messages = document.getElementById("messagebuffer");
  var chat = document.getElementById("chatline");
  if (!messages || !chat) return;

  // The clicks so far on one emote, while another can still follow: { emote, count, timer }
  var clicks = null;

  function emoteAt(e) {
    return e.target.closest(".channel-emote");
  }

  function nameAt(e) {
    return phone.matches ? e.target.closest(".user-link") : null;
  }

  // Returns whether it fit
  function type(name) {
    if (chat.disabled || !chat.offsetWidth) return false; // hidden until you have a name
    var before = chat.value;
    if (before && !/\s$/.test(before)) before += " ";
    var text = before + name;
    if (chat.maxLength > 0 && text.length > chat.maxLength) return false; // it would be cut off
    chat.value = text + " "; // so that words typed after it don't join on to it
    if (!touch.matches) chat.focus();
    chat.setSelectionRange(chat.value.length, chat.value.length);
    chat.scrollLeft = chat.scrollWidth; // shows the end of a long message
    if (window.V4CComplete) V4CComplete.pulse(before, name);
    return true;
  }

  function mention(name) {
    if (!type(name + (chat.value.trim() ? "" : ":"))) return;
    if (document.activeElement === chat) return;
    chat.focus();
    if (window.V4CTyping) V4CTyping.opening(); // makes room for the keyboard
  }

  // Who posted the message that the emote is in. Messages that follow another one from the same person
  // don't show the name, but every message has it in a class, with \$ in place of accented letters.
  function posterOf(emote) {
    var message = emote.closest("[class*='chat-msg-']");
    var found = message && /(?:^|\s)chat-msg-(\S+)/.exec(message.className);
    if (!found) return null;
    if (/^[\w-]+$/.test(found[1])) return found[1];
    for (var each = message; each; each = each.previousElementSibling) {
      var name = each.classList.contains("chat-msg-" + found[1]) && each.querySelector(".username");
      if (name) return name.textContent.replace(/:\s*$/, "");
    }
    return null;
  }

  // Returns whether this was a moderator's double-click on /bumppls
  function bumpFor(emote) {
    if (emote.title !== "/bumppls" || CLIENT.rank < 2) return false;
    var name = posterOf(emote);
    if (!name) return false;
    // Only the second click sends it, so that extra clicks don't bump twice
    if (clicks.count === 2) socket.emit("chatMsg", { msg: "$bump " + name, meta: { modflair: CLIENT.rank } });
    return true;
  }

  // Whether this is the emote in the bot's "DRAW!!! ---> emote", from highnoon.js in the bot's commands
  function isNoonDraw(emote) {
    if (String(posterOf(emote)).toLowerCase() !== BOT) return false;
    return emote.closest("[class*='chat-msg-']").textContent.indexOf("DRAW!!!") !== -1;
  }

  // No more clicks came. A single one goes on to the v4c script.
  function finish() {
    if (!clicks) return;
    var done = clicks;
    clicks = null;
    clearTimeout(done.timer);
    if (done.count === 1) done.emote.click();
  }

  // Counts the clicks itself, because not every phone browser reports a double tap. Runs before
  // the v4c script's own handler.
  function onClick(e) {
    // Clicks made by scripts go straight on: the one in finish, and the v4c script's own, which
    // play the sounds of new emotes
    if (!e.isTrusted) return;
    var name = nameAt(e);
    if (name) {
      e.preventDefault();
      e.stopImmediatePropagation(); // or the v4c script opens its profile card
      mention(name.textContent);
      return;
    }
    var emote = emoteAt(e);
    if (!emote) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!clicks || clicks.emote !== emote) {
      finish(); // the clicks on another emote
      clicks = { emote: emote, count: 0 };
    }
    clearTimeout(clicks.timer);
    clicks.timer = setTimeout(finish, DOUBLE);
    if (++clicks.count % 2) return;
    if (bumpFor(emote) || isNoonDraw(emote)) return;
    type(emote.title); // four quick clicks type it twice
  }

  // Keeps a double-click from selecting the emote. On phones, also keeps the first tap from
  // closing the keyboard, which would move the emote away from the second one. The same goes for
  // names, so that the keyboard doesn't close and open again.
  function onPress(e) {
    if (!emoteAt(e) && !nameAt(e)) return;
    if (e.detail > 1 || (touch.matches && document.activeElement === chat)) e.preventDefault();
  }

  messages.addEventListener("click", onClick, true);
  messages.addEventListener("mousedown", onPress);

  window.V4CReuse = {
    type: type, // also for achievements.js
    destroy: function () {
      finish();
      messages.removeEventListener("click", onClick, true);
      messages.removeEventListener("mousedown", onPress);
      delete window.V4CReuse;
    }
  };
})();
