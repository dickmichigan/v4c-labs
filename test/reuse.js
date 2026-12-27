/*
 * Double-clicking an emote in chat, or tapping it twice on phones, types its code in the chat box.
 *
 * The code goes after anything already typed, with spaces around it, and pulses once like a
 * completed word. With a mouse, the cursor moves to the chat box, ready to send. On phones the
 * keyboard stays as it was, open or closed.
 *
 * A click on some emotes also plays a sound or swaps the emote for another one, which is the v4c
 * script's own doing. The code typed is that of the emote before the first of the two clicks.
 *
 * complete.js draws the pulse, whether New Autocomplete is on or off. The EMOTES IN CHAT section
 * of room.css keeps two taps from zooming the page. To remove this, delete that section and the
 * line in room.js that loads this file.
 */
(function () {
  if (window.V4CReuse) window.V4CReuse.destroy();

  var DOUBLE = 500; // ms between the two clicks, at most

  var touch = window.matchMedia("(pointer: coarse)");
  var messages = document.getElementById("messagebuffer");
  var chat = document.getElementById("chatline");
  if (!messages || !chat) return;

  var first = null; // the last click, if it can be the first of two: { emote, name, time }

  function emoteAt(e) {
    return e.target.closest(".channel-emote");
  }

  function type(name) {
    if (chat.disabled || !chat.offsetWidth) return; // hidden until you have a name
    var before = chat.value;
    if (before && !/\s$/.test(before)) before += " ";
    var text = before + name;
    if (chat.maxLength > 0 && text.length > chat.maxLength) return; // it would be cut off
    chat.value = text + " "; // so that words typed after it don't join on to it
    if (!touch.matches) chat.focus();
    chat.setSelectionRange(chat.value.length, chat.value.length);
    chat.scrollLeft = chat.scrollWidth; // shows the end of a long message
    if (window.V4CComplete) V4CComplete.pulse(before, name);
  }

  // Counts the clicks itself, because not every phone browser reports a double tap. Runs before
  // the v4c script's own handler, which can change the emote's name.
  function onClick(e) {
    var emote = emoteAt(e);
    if (!emote || !e.isTrusted) return; // the v4c script clicks emotes itself to play their sounds
    var now = performance.now();
    if (first && first.emote === emote && now - first.time <= DOUBLE) {
      type(first.name);
      first = null;
    } else {
      first = { emote: emote, name: emote.title, time: now };
    }
  }

  // Keeps a double-click from selecting the emote. On phones, also keeps the first tap from
  // closing the keyboard, which would move the emote away from the second one.
  function onPress(e) {
    if (!emoteAt(e)) return;
    if (e.detail > 1 || (touch.matches && document.activeElement === chat)) e.preventDefault();
  }

  messages.addEventListener("click", onClick, true);
  messages.addEventListener("mousedown", onPress);

  window.V4CReuse = {
    destroy: function () {
      messages.removeEventListener("click", onClick, true);
      messages.removeEventListener("mousedown", onPress);
      delete window.V4CReuse;
    }
  };
})();
