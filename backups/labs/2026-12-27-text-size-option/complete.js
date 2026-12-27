/*
 * Completes names and emotes in the chat box with the Tab key, or the Tab button on phones.
 *
 * The first Tab shows the rest of the first match in faded letters, and a small list of the
 * matches above the chat box. While the faded letters are there:
 *
 *   Tab, Up        shows the next match, going up the list
 *   Shift+Tab,
 *   Down           goes back down
 *   Holding Tab    completes the word shown, without a space. The faded letters fill in from
 *                  the left meanwhile, and empty again if Tab is let go too early.
 *   Tab twice,
 *   quickly        completes the word that was shown before the first of the two, without a space
 *   Space          completes the word
 *   Enter, Send    sends the message with the word completed
 *   Tapping a row
 *   of the list    completes that word instead, with a space after it. So does clicking it.
 *   Swiping the
 *   list           scrolls through the matches, and so does the mouse wheel. The match shown in
 *                  the chat box stays the same.
 *   Typing         narrows the matches down
 *   Backspace      removes the faded letters and leaves what was typed. Escape does the same.
 *
 * Anything else, such as the Left key or a click elsewhere, completes the word without a space.
 * With no faded letters, Up and Down go through sent messages as usual. A completed word
 * pulses brighter once.
 *
 * Because Tab can be held, it shows the next match when it is let go, not when it is pressed.
 *
 * It offers the people in the room, with a colon after a name that starts the message, and
 * emotes and bot commands for words that start with a symbol, such as "/" or "$". The list
 * shows a small picture beside each emote. Bot commands are in COMMANDS below, a fixed list
 * that has to be changed by hand when the bot's commands change.
 *
 * Until then the chat box only holds what was typed. A text box can't have letters in two
 * colors, so its own text is made invisible and a copy with the faded letters is drawn over it.
 *
 * It is the New Autocomplete option in the labs menu (labs-menu.js), which starts turned on. While it is off,
 * Tab does the v4c script's own completion. The choice is saved in the viewer's browser.
 *
 * The looks are in the TAB COMPLETION section of room.css. To go back to the v4c script's own
 * completion for everyone, delete that section and the line in room.js that loads this file.
 */
(function () {
  if (window.V4CComplete) window.V4CComplete.destroy();

  var START_ON = true; // for anyone who hasn't chosen
  var KEY = CHANNEL.name + "_tabComplete";
  var on = getOrDefault(KEY, START_ON) === true;

  var ROWS = 4; // matches in view at once. The height of the list in room.css has to fit them.
  var TAP = 200; // ms. Letting go of Tab sooner than this shows the next match.
  var FILL = 220; // ms after that until the word is complete. The fill in room.css takes as long.

  var DOUBLE = 150; // ms between the starts of two quick taps, at most
  var RUN = 400; // ms. A tap this soon after another one can't start a double tap, so that going
  // through the list quickly doesn't complete a word.

  // The roitest2 bot's own commands, by the rank that can use them. Only people with that rank
  // see them. ChozoBot's built-in commands are left out.
  var TRIGGER = "$";
  var COMMANDS = {
    1: ["a", "b", "c", "d", "true", "false", "trivia", "triviascore", "goodvideo", "badvideo",
      "vidscore", "userscore", "top5users", "top5vids", "bottom5users", "bottom5vids", "emotetrap",
      "highnoon", "noonaccept", "noondecline", "noonscore", "gregorehelp"],
    2: ["cleartrap", "gregoremute", "gregoreunmute", "roomactivity"], // moderators
    3: ["resettrap", "linkuser", "confirmlink", "denylink", "unlink", "syncstatus"] // admins
  };

  var chat = document.getElementById("chatline");
  if (!chat) return;

  // { before, typed, after: the text of the chat box, around the word being completed
  //   matches: what it could be, each { text, image: of an emote, rank: of a bot command }
  //   index: the one that is shown }
  var word = null;
  var hold = null; // while Tab is down: { step, filling, timer }, with a step of 0 if it opened the list
  var lastTap = null; // of Tab: { time, step, matches, index: of the word shown before it, run }
  var tapped = false; // whether the Tab button's next click has been handled already
  var paddingBefore = null; // the chat box's own right padding, while it is changed
  var pictures = {}; // by emote name, kept until the word is done so that they don't load again
  var listed = null; // the matches that the rows of the list are for

  var list = document.createElement("div");
  list.id = "v4c-complete-list";
  var copy = document.createElement("div");
  copy.id = "v4c-complete-copy";
  copy.setAttribute("aria-hidden", "true");
  var line = document.createElement("span");
  var lead = document.createElement("span");
  var rest = makeRest("");
  var tail = document.createElement("span");
  line.append(lead, rest, tail);
  copy.append(line);
  var pulse = null; // drawn over a word that was just completed

  function makeRest(text) {
    var span = document.createElement("span");
    span.className = "v4c-complete-rest";
    span.textContent = text;
    return span;
  }

  /* --- Finding matches --- */

  function names(colon) {
    return Array.from(document.querySelectorAll("#userlist > .userlist_item"), function (item) {
      return { text: item.children[1].textContent + colon };
    });
  }

  function emotes() {
    return (CHANNEL.emotes || []).filter(function (emote) { return /^\W/.test(emote.name); })
      .map(function (emote) { return { text: emote.name, image: emote.image }; });
  }

  function commands() {
    var found = [];
    Object.keys(COMMANDS).forEach(function (rank) {
      if (CLIENT.rank < rank) return;
      COMMANDS[rank].forEach(function (name) { found.push({ text: TRIGGER + name, rank: +rank }); });
    });
    return found;
  }

  function findMatches(before, typed, after) {
    var start = typed.toLowerCase();
    var room = chat.maxLength > 0 ? chat.maxLength - before.length - after.length : Infinity;
    var colon = before.trim() ? "" : ":";
    var words = /^\w/.test(typed) || /^-[\w-]*$/.test(typed) ?
      names(colon) : emotes().concat(commands());
    return words.filter(function (match) {
      return match.text.length <= room && match.text.toLowerCase().indexOf(start) === 0;
    }).sort(function (a, b) {
      a = a.text.toLowerCase();
      b = b.text.toLowerCase();
      return a < b ? -1 : a > b ? 1 : 0;
    });
  }

  /* --- Starting, moving and ending --- */

  function choice() { return word.matches[word.index].text; }

  function textIsOurs() { return chat.value === word.before + word.typed + word.after; }

  function start() {
    var caret = chat.selectionEnd;
    var before = chat.value.slice(0, caret);
    var typed = /\S*$/.exec(before)[0];
    if (!typed) return;
    before = before.slice(0, caret - typed.length);
    var after = chat.value.slice(caret);
    var matches = findMatches(before, typed, after);
    if (!matches.length) return;
    chat.setSelectionRange(caret, caret);
    word = { before: before, typed: typed, after: after, matches: matches, index: 0 };
    draw();
  }

  function move(step) {
    if (word && !textIsOurs()) cancel(); // another script changed the text
    if (!word) return start();
    var count = word.matches.length;
    word.index = (word.index + step + count) % count;
    draw();
  }

  // Back to normal typing, with only what was typed
  function cancel() {
    if (!word) return;
    word = null;
    draw();
  }

  function accept(space) {
    if (!word) return;
    var before = word.before;
    var done = textIsOurs() ? choice() : "";
    if (done) {
      var text = before + done + space;
      chat.value = text + word.after;
      chat.setSelectionRange(text.length, text.length);
    }
    cancel();
    if (chat.selectionEnd === chat.value.length) chat.scrollLeft = chat.scrollWidth;
    if (done) startPulse(before, done);
  }

  /* --- Holding Tab --- */

  function press(step, time) {
    release();
    if (word && !textIsOurs()) cancel(); // another script changed the text
    var opened = !word;
    if (opened) start();
    if (!word) return;
    var last = lastTap;
    var since = last ? time - last.time : Infinity;
    if (since < DOUBLE && !last.run && last.step === step && last.matches === word.matches) {
      lastTap = null;
      word.index = last.index; // the first tap has moved on from it
      return accept("");
    }
    lastTap = { time: time, step: step, matches: word.matches, index: word.index, run: since < RUN };
    hold = { step: opened ? 0 : step, filling: false, timer: setTimeout(fill, TAP) };
  }

  function fill() {
    hold.filling = true;
    hold.timer = setTimeout(accept, FILL, "");
    copy.classList.add("v4c-complete-filling");
    list.classList.add("v4c-complete-filling");
  }

  function release() {
    if (!hold) return;
    var held = hold;
    stopHold();
    if (!held.filling && held.step) move(held.step);
  }

  function stopHold() {
    if (!hold) return;
    clearTimeout(hold.timer);
    hold = null;
    copy.classList.remove("v4c-complete-filling");
    list.classList.remove("v4c-complete-filling");
  }

  /* --- Drawing --- */

  // When only the page around it moved, the list keeps its rows and how far it is scrolled
  function draw(onlyMoved) {
    stopHold(); // what it was filling in has changed
    chat.classList.toggle("v4c-completing", !!word);
    if (paddingBefore !== null) {
      chat.style.removeProperty("padding-right");
      paddingBefore = null;
    }
    if (!word) {
      pictures = {};
      listed = null;
      list.remove();
      copy.remove();
      return;
    }
    if (!list.isConnected) document.body.append(copy, list);
    drawCopy();
    if (!onlyMoved) fillList();
    placeList();
  }

  // Puts an element exactly over the text of the chat box, and returns its width
  function cover(element) {
    var style = getComputedStyle(chat);
    var box = chat.getBoundingClientRect();
    var left = parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft);
    var right = parseFloat(style.borderRightWidth) + parseFloat(style.paddingRight);
    var width = box.width - left - right;
    ["fontFamily", "fontSize", "fontWeight", "fontStyle", "letterSpacing", "color"].forEach(function (name) {
      element.style[name] = style[name];
    });
    element.style.left = box.left + left + "px";
    element.style.top = box.top + "px";
    element.style.width = width + "px";
    element.style.height = box.height + "px";
    element.style.paddingTop = parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop) + "px";
    element.style.paddingBottom = parseFloat(style.borderBottomWidth) + parseFloat(style.paddingBottom) + "px";
    return width;
  }

  function drawCopy() {
    var width = cover(copy);
    lead.textContent = word.before + word.typed;
    var old = rest;
    rest = makeRest(choice().slice(word.typed.length)); // a new one, so that it starts unfilled
    old.replaceWith(rest);
    tail.textContent = word.after;

    // In a long message, moves the text left to make room for the faded letters. The cursor is
    // the chat box's own, so the chat box has to scroll as well, which takes extra padding.
    var typedEnd = lead.getBoundingClientRect().width;
    var extra = Math.min(rest.getBoundingClientRect().width + 2, width * 0.7);
    if (typedEnd + extra - chat.scrollLeft > width) {
      paddingBefore = parseFloat(getComputedStyle(chat).paddingRight);
      chat.style.setProperty("padding-right", paddingBefore + extra + "px", "important");
      chat.scrollLeft = Math.ceil(typedEnd + extra - width);
    }
    line.style.transform = "translateX(" + -chat.scrollLeft + "px)";
  }

  // A brighter copy of the word fades in and out over it. The chat box has the real text, so
  // typing can go on meanwhile.
  function startPulse(before, done) {
    stopPulse();
    var mine = pulse = document.createElement("div");
    mine.className = "v4c-complete-pulse";
    mine.setAttribute("aria-hidden", "true");
    var text = document.createElement("span");
    var space = document.createElement("span");
    space.textContent = before;
    space.style.visibility = "hidden";
    var bright = document.createElement("b");
    bright.textContent = done;
    text.append(space, bright);
    mine.append(text);
    bright.addEventListener("animationend", function () { if (pulse === mine) stopPulse(); });

    // Starts a moment later, because the message may be about to be sent
    requestAnimationFrame(function follow() {
      if (pulse !== mine) return;
      if (chat.value.indexOf(before + done) !== 0) return stopPulse();
      cover(mine);
      text.style.transform = "translateX(" + -chat.scrollLeft + "px)";
      if (!mine.isConnected) document.body.append(mine);
      requestAnimationFrame(follow);
    });
  }

  function stopPulse() {
    if (pulse) pulse.remove();
    pulse = null;
  }

  function fillRow(row) {
    var match = word.matches[row.dataset.index];
    row.classList.toggle("v4c-complete-command", !!match.rank);
    row.classList.toggle("v4c-complete-staff", match.rank > 1);
    var text = document.createElement("span");
    text.append(match.text.slice(0, word.typed.length), makeRest(match.text.slice(word.typed.length)));
    row.append(text);
    if (match.image && !USEROPTS.no_emotes) row.append(makePicture(match));
  }

  function makePicture(match) {
    var picture = pictures[match.text];
    if (!picture) {
      picture = pictures[match.text] = document.createElement("img");
      picture.alt = "";
      picture.onerror = function () { this.style.visibility = "hidden"; }; // no broken picture icon
      picture.src = match.image;
    }
    return picture;
  }

  // The first match is at the bottom. Rows stay empty until they are in view, so that a long list
  // opens quickly, only loads the pictures it shows, and is only as wide as those rows need.
  function fillList() {
    var count = word.matches.length;
    if (listed !== word.matches) { // otherwise only another one is chosen
      listed = word.matches;
      list.replaceChildren.apply(list, listed.map(function (match, i) {
        var row = document.createElement("div");
        row.dataset.index = i;
        return row;
      }).reverse());
      list.classList.toggle("v4c-complete-scrolls", count > ROWS);
    }
    var old = list.querySelector(".v4c-complete-chosen");
    if (old) old.classList.remove("v4c-complete-chosen");
    list.children[count - 1 - word.index].classList.add("v4c-complete-chosen");
    // The match before the chosen one stays in view under it, until the top of the list
    var first = Math.max(0, Math.min(word.index - 1, count - ROWS));
    list.scrollTop = Math.max(0, count - ROWS - first) * list.firstChild.offsetHeight;
    onScroll();
  }

  // Fills in the rows in view. With more matches further up, the top two are faded.
  function onScroll() {
    if (!word) return;
    var above = Math.max(0, list.scrollTop / list.firstChild.offsetHeight); // rows out of view
    var last = Math.min(list.children.length, Math.ceil(above + ROWS));
    for (var i = Math.floor(above); i < last; i++) {
      var row = list.children[i];
      if (!row.firstChild) fillRow(row);
      var place = Math.max(0, i - above); // 0 at the top
      var faded = place < 1 ? 0.7 - 0.3 * place : Math.max(0, 0.4 * (2 - place));
      row.style.opacity = 1 - faded * Math.min(1, above);
    }
  }

  function placeList() {
    var box = chat.getBoundingClientRect();
    var messages = document.getElementById("messagebuffer").getBoundingClientRect();
    // The messages can be hidden, or slid out of view in cinema mode
    var left = messages.width && messages.right > 0 && messages.left < window.innerWidth ?
      messages.left : box.left;
    list.style.left = left + "px";
    list.style.top = box.top + "px"; // room.css moves it up by its own height
    list.style.maxWidth = Math.min(260, box.right - left) + "px";
  }

  /* --- Keys and typing --- */

  // Before the v4c script's own handler, which then sends the completed text on Enter
  function onKey(e) {
    if (!on || e.target !== chat) return; // when off, nothing else here has anything to do
    var shortcut = e.ctrlKey || e.metaKey || e.altKey;
    if (e.key === "Tab" && !shortcut) {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) press(e.shiftKey ? -1 : 1, e.timeStamp);
    } else if (!word) {
      return;
    } else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !shortcut) {
      e.preventDefault();
      e.stopPropagation(); // or the v4c script puts an earlier message in the chat box
      move(e.key === "ArrowUp" ? 1 : -1);
    } else if (e.key === "Escape") {
      cancel();
    } else if (e.key === "ArrowRight") {
      e.preventDefault(); // the cursor is already past the word
      accept("");
    } else if (/^(Enter|Arrow.*|Home|End|Page.*)$/.test(e.key) ||
      // AltGr types letters on some keyboards
      shortcut && e.key.length === 1 && !e.getModifierState("AltGraph")) {
      accept("");
    }
  }

  function onKeyUp(e) {
    if (e.key === "Tab") release();
  }

  // The Tab button on phones, which can be held too
  function onPointerDown(e) {
    tapped = on && e.isPrimary && e.button === 0 && !!e.target.closest && !!e.target.closest("#v4c-tab");
    if (tapped) press(1, e.timeStamp);
  }

  function onBeforeInput(e) {
    if (!word || e.inputType !== "deleteContentBackward") return;
    // Some phone keyboards don't allow this, and delete a typed letter too
    if (choice().length > word.typed.length) e.preventDefault();
    cancel();
  }

  function onInput() {
    if (!word) return;
    var value = chat.value;
    var end = value.length - word.after.length;
    var typed = value.slice(word.before.length, end);
    if (value.slice(0, word.before.length) !== word.before || value.slice(end) !== word.after ||
      chat.selectionEnd !== end) return cancel();

    // A phone's keyboard can also correct the word when space is pressed. The choice wins.
    if (/^\S+\s$/.test(typed)) {
      word.typed = typed;
      return accept(" ");
    }
    if (typed.length <= word.typed.length || /\s/.test(typed)) return cancel();

    var chosen = choice();
    word.typed = typed;
    word.matches = findMatches(word.before, typed, word.after);
    if (!word.matches.length) return cancel();
    word.index = Math.max(0, word.matches.findIndex(function (match) {
      return match.text === chosen; // stays on it while it still fits
    }));
    draw();
  }

  /* --- Turning it on and off --- */

  function set(value) {
    if (value === on) return;
    on = value;
    setOpt(KEY, on);
    if (!on) {
      cancel();
      stopPulse();
    }
  }

  // The menu can still be loading
  var tries = 0;
  function addOption() {
    if (window.V4CComplete !== api) return; // a newer copy of this file is running
    if (window.RoomLabsMenu) {
      RoomLabsMenu.add("tabComplete", "New Autocomplete", function (option) { set(option.value); }, on);
    } else if (++tries < 240) {
      setTimeout(addOption, 250);
    }
  }

  /* --- Everything else --- */

  function onClick(e) {
    if (list.contains(e.target)) return onRow(e);
    if (!e.target.closest || !e.target.closest("#v4c-tab")) accept("");
  }

  // A tap or click on the list, which goes no further than that
  function onRow(e) {
    e.preventDefault();
    e.stopPropagation();
    var row = e.target.closest("[data-index]");
    if (e.type !== "click" || !row || !word) return; // holding a row does nothing
    word.index = +row.dataset.index;
    var full = chat.maxLength > 0 &&
      (word.before + choice() + word.after).length >= chat.maxLength;
    accept(full || /^\s/.test(word.after) ? "" : " ");
  }

  // Keeps the cursor in the chat box, and a phone's keyboard as it is
  function onListPress(e) { e.preventDefault(); }

  function onBlur() { accept(""); }

  function onMove() { if (word) draw(true); }

  document.addEventListener("keydown", onKey, true);
  document.addEventListener("keyup", onKeyUp, true);
  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("pointerup", release, true);
  document.addEventListener("pointercancel", stopHold, true);
  document.addEventListener("click", onClick, true);
  document.addEventListener("contextmenu", onClick, true); // on a name, the v4c script types it
  list.addEventListener("mousedown", onListPress);
  list.addEventListener("scroll", onScroll);
  chat.addEventListener("beforeinput", onBeforeInput);
  chat.addEventListener("input", onInput);
  chat.addEventListener("blur", onBlur);
  window.addEventListener("resize", onMove);
  window.addEventListener("scroll", onMove);

  var api = window.V4CComplete = {
    // For a click on the Tab button on phones. Returns whether it is turned on.
    next: function () {
      if (on && !tapped) move(1); // such as from a screen reader, which doesn't press it first
      tapped = false;
      return on;
    },
    // For a word that another script typed (reuse.js), given the text before it. Works while
    // this is turned off too.
    pulse: startPulse,
    destroy: function () {
      cancel();
      stopPulse();
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("keyup", onKeyUp, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointerup", release, true);
      document.removeEventListener("pointercancel", stopHold, true);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("contextmenu", onClick, true);
      chat.removeEventListener("beforeinput", onBeforeInput);
      chat.removeEventListener("input", onInput);
      chat.removeEventListener("blur", onBlur);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove);
      delete window.V4CComplete;
    }
  };
  addOption();
})();
