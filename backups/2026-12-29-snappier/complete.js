/*
 * Completes names and emotes in the chat box with the Tab key, or the Tab button on phones.
 *
 * The first Tab opens a small list of the matches above the chat box, and the chat box shows the
 * chosen one in full. The letters typed so far are only seen in the list, where the rest of each
 * match is faded. While the list is open:
 *
 *   Tab, Up        shows the next match, going up the list
 *   Shift+Tab,
 *   Down           goes back down
 *   Holding Tab    completes the word shown, without a space. Its faded letters in the list fill
 *                  in from the left meanwhile, and empty again if Tab is let go too early.
 *   Tab twice,
 *   quickly        completes the word that was shown before the first of the two, without a space
 *   Space          completes the word, with a space after it
 *   Enter, Send    sends the message with the word completed
 *   Tapping a row
 *   of the list    completes that word instead, with a space after it. So does clicking it.
 *   Swiping the
 *   list           scrolls through the matches, and so does the mouse wheel. The match shown in
 *                  the chat box stays the same.
 *   Typing         narrows the matches down
 *   Backspace      deletes the last typed letter, which finds more matches. With no letters left,
 *                  the word is gone and the list closes.
 *   Escape         goes back to only the typed letters
 *
 * Anything else, such as the Left key or a click elsewhere, completes the word without a space.
 * With the list closed, Up and Down go through sent messages as usual. A completed word
 * pulses brighter once.
 *
 * Tab shows the next match as soon as it is pressed. If it turns out to be held, the list goes back
 * to the match from before, which is the one that a hold completes. Tab twice does the same.
 *
 * It offers the people in the room, with a colon after a name that starts the message, and
 * emotes and bot commands for words that start with a symbol, such as "/" or "$". The list
 * shows a small picture beside each emote. Bot commands are in COMMANDS below, a fixed list
 * that has to be changed by hand when the bot's commands change.
 *
 * Until then the chat box really only holds what was typed, so that typing and deleting letters
 * works as usual, also with a phone's keyboard. Its own text and cursor are made invisible, and a
 * copy with the full word, and a cursor after it, is drawn over them.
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
  var ROW = 22; // px, the height of a row in room.css
  var AHEAD = 3; // rows to fill in before they are in view, so that they and their pictures are ready
  var NEARBY = 60; // rows to make on both sides of the ones in view. Further ones are blank space.
  var PICTURES = 100; // the most to keep for the next word
  var TAP = 200; // ms. Letting go of Tab later than this is a hold.
  var FILL = 220; // ms after that until the word is complete. The fill in room.css takes as long.

  var DOUBLE = 200; // ms between the starts of two quick taps, at most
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
  var hold = null; // while Tab is down: { from: the index before it, filling, timer }
  var lastTap = null; // of Tab: { time, step, matches, index: of the word shown before it, run }
  var tapped = false; // whether the Tab button's next click has been handled already
  var pictures = new Map(); // by link, so that they don't load again
  var listed = null; // the matches that the rows of the list are for
  var rows = []; // the ones that are made, by index
  var made = { from: 0, to: 0 }; // the indexes that they cover, up to and without "to"
  var chosenRow = null;
  var aheadTimer = 0;
  var blink = null; // the cursor's animation

  var list = document.createElement("div");
  list.id = "v4c-complete-list";
  var copy = document.createElement("div");
  copy.id = "v4c-complete-copy";
  copy.setAttribute("aria-hidden", "true");
  var line = document.createElement("span");
  var lead = document.createElement("span"); // up to the end of the word
  var cursor = document.createElement("i");
  var tail = document.createElement("span");
  line.append(lead, cursor, tail);
  copy.append(line);
  // Changing the text of these is faster than replacing it. The browser answers every element or text
  // that is added to the page by restyling the whole playlist, because of rules in the v4c script's
  // styles. So the list and the copy also stay on the page, hidden, while they aren't in use.
  var leadText = lead.appendChild(document.createTextNode(""));
  var tailText = tail.appendChild(document.createTextNode(""));
  // Blank space in place of the rows that aren't made
  var above = document.createElement("p");
  var below = document.createElement("p");
  list.append(above, below);
  list.hidden = copy.hidden = true;
  document.body.append(copy, list);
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

  function commands() {
    var found = [];
    Object.keys(COMMANDS).forEach(function (rank) {
      if (CLIENT.rank < rank) return;
      COMMANDS[rank].forEach(function (name) { found.push({ text: TRIGGER + name, rank: +rank }); });
    });
    return found;
  }

  function sorted(words) {
    words.forEach(function (word) { word.lower = word.text.toLowerCase(); });
    return words.sort(function (a, b) { return a.lower < b.lower ? -1 : a.lower > b.lower ? 1 : 0; });
  }

  // Emotes and commands, sorted. Kept until one of the room's emotes or the viewer's rank changes,
  // because there can be thousands.
  var symbols = { names: [], images: [], rank: null, words: [] };
  function findSymbols() {
    var emotes = CHANNEL.emotes || [];
    var same = symbols.rank === CLIENT.rank && symbols.names.length === emotes.length &&
      emotes.every(function (emote, i) {
        return emote.name === symbols.names[i] && emote.image === symbols.images[i];
      });
    if (!same) {
      symbols = {
        names: emotes.map(function (emote) { return emote.name; }),
        images: emotes.map(function (emote) { return emote.image; }),
        rank: CLIENT.rank,
        words: sorted(emotes.filter(function (emote) { return /^\W/.test(emote.name); })
          .map(function (emote) { return { text: emote.name, image: emote.image }; }).concat(commands()))
      };
    }
    return symbols.words;
  }

  function findMatches(before, typed, after) {
    var start = typed.toLowerCase();
    var room = chat.maxLength > 0 ? chat.maxLength - before.length - after.length : Infinity;
    var colon = before.trim() ? "" : ":";
    var words = /^\w/.test(typed) || /^-[\w-]*$/.test(typed) ? sorted(names(colon)) : findSymbols();
    return words.filter(function (match) {
      return match.text.length <= room && match.lower.startsWith(start);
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

  // With a space after it, unless there is one already or no room for it
  function acceptWithSpace() {
    var full = chat.maxLength > 0 &&
      (word.before + choice() + word.after).length >= chat.maxLength;
    accept(full || /^\s/.test(word.after) ? "" : " ");
  }

  /* --- Holding Tab --- */

  function press(step, time) {
    stopHold();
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
    var from = word.index;
    lastTap = { time: time, step: step, matches: word.matches, index: from, run: since < RUN };
    if (!opened) move(step);
    hold = { from: from, filling: false, timer: setTimeout(fill, TAP) };
  }

  function fill() {
    goBack();
    hold = { from: word.index, filling: true, timer: setTimeout(accept, FILL, "") };
    list.classList.add("v4c-complete-filling");
  }

  // To the match from before this press
  function goBack() {
    var from = hold.from;
    stopHold();
    if (word.index === from) return;
    word.index = from;
    draw();
  }

  // The browser took over the touch, so it wasn't a tap
  function cancelPress() {
    if (hold && !hold.filling) goBack();
    else stopHold();
  }

  function stopHold() {
    if (!hold) return;
    clearTimeout(hold.timer);
    hold = null;
    list.classList.remove("v4c-complete-filling");
  }

  /* --- Drawing --- */

  // When only the page around it moved, the list keeps its rows and how far it is scrolled.
  // This measures everything first and changes the page after that, because measuring in between
  // makes the browser lay out the page again each time.
  function draw(onlyMoved) {
    stopHold(); // what it was filling in has changed
    if (!word) {
      chat.classList.remove("v4c-completing");
      list.hidden = copy.hidden = true;
      if (pictures.size > PICTURES) pictures.clear();
      return;
    }
    var place = measure();
    var box = chat.getBoundingClientRect();
    var messages = document.getElementById("messagebuffer").getBoundingClientRect();
    var scrolled = chat.scrollLeft;
    var focused = document.activeElement === chat;

    chat.classList.add("v4c-completing");
    list.hidden = copy.hidden = false;
    cover(copy, place);
    leadText.data = word.before + choice();
    tailText.data = word.after;
    copy.classList.toggle("v4c-complete-focus", focused);
    placeList(box, messages);
    if (!onlyMoved) fillList();

    // In a long message, moves the text left until the end of the word is in view
    var end = lead.getBoundingClientRect().width + 2; // and the cursor
    line.style.transform = "translateX(" + -Math.max(scrolled, Math.ceil(end - place.width)) + "px)";
    // Starts the blinking over, so that the cursor is visible while it moves
    if (!blink || blink.playState !== "running") blink = cursor.getAnimations()[0];
    if (blink) blink.currentTime = 0;
  }

  // Where the text of the chat box is, and its looks
  function measure() {
    var style = getComputedStyle(chat);
    var box = chat.getBoundingClientRect();
    var left = parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft);
    var right = parseFloat(style.borderRightWidth) + parseFloat(style.paddingRight);
    var place = { width: box.width - left - right, css: {
      left: box.left + left + "px",
      top: box.top + "px",
      width: box.width - left - right + "px",
      height: box.height + "px",
      paddingTop: parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop) + "px",
      paddingBottom: parseFloat(style.borderBottomWidth) + parseFloat(style.paddingBottom) + "px"
    } };
    ["fontFamily", "fontSize", "fontWeight", "fontStyle", "letterSpacing", "color"].forEach(function (name) {
      place.css[name] = style[name];
    });
    return place;
  }

  // Puts an element exactly over the text of the chat box
  function cover(element, place) { Object.assign(element.style, place.css); }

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
      cover(mine, measure());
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
    var picture = pictures.get(match.image);
    // Two emotes can have the same picture, and one element can't be in two rows
    if (!picture || (picture.parentNode && list.contains(picture))) {
      picture = document.createElement("img");
      picture.alt = "";
      picture.onerror = function () { this.style.visibility = "hidden"; }; // no broken picture icon
      picture.src = match.image;
      pictures.set(match.image, picture);
    }
    return picture;
  }

  // Makes the rows near the one with this index. The first match is at the bottom.
  function makeRows(index) {
    var count = listed.length;
    var from = Math.max(0, index - NEARBY);
    var to = Math.min(count, index + NEARBY);
    var old = rows;
    rows = [];
    var shown = [];
    for (var i = to - 1; i >= from; i--) {
      var row = old[i];
      if (!row) {
        row = document.createElement("div");
        row.dataset.index = i;
      }
      rows[i] = row;
      shown.push(row);
    }
    made = { from: from, to: to };
    above.style.height = (count - to) * ROW + "px";
    below.style.height = from * ROW + "px";
    list.replaceChildren.apply(list, [above].concat(shown, below));
  }

  // Rows stay empty until they are about to be in view, so that a long list opens quickly, only
  // loads the pictures it needs, and is only as wide as the rows in view.
  function fillList() {
    var count = word.matches.length;
    // The match before the chosen one stays in view under it, until the top of the list
    var first = Math.max(0, Math.min(word.index - 1, count - ROWS));
    if (listed !== word.matches) { // otherwise only another one is chosen
      listed = word.matches;
      rows = [];
      list.style.minWidth = "";
      list.replaceChildren(); // so that the pictures in it can be used again
      makeRows(first);
      list.classList.toggle("v4c-complete-scrolls", count > ROWS);
    }
    var top = Math.max(0, count - ROWS - first);
    showRows(top);
    if (chosenRow) chosenRow.classList.remove("v4c-complete-chosen");
    chosenRow = rows[word.index];
    chosenRow.classList.add("v4c-complete-chosen");
    list.scrollTop = top * ROW;
  }

  function onScroll() {
    if (word && listed === word.matches) showRows(Math.max(0, list.scrollTop / ROW));
  }

  // Fills in the rows in view, and soon after that a few around them. With more matches further up, the top two are
  // faded. "top" is how many rows are out of view above it.
  function showRows(top) {
    var count = listed.length;
    var lowest = Math.max(0, count - Math.ceil(top + ROWS)); // the indexes in view
    var highest = Math.min(count - 1, count - 1 - Math.floor(top));
    if (lowest - AHEAD < made.from && made.from > 0 || highest + AHEAD >= made.to && made.to < count) {
      list.style.minWidth = list.offsetWidth + "px"; // stays as wide without the rows that go
      makeRows(lowest);
    }
    for (var i = lowest; i <= highest; i++) {
      var row = rows[i];
      if (!row.firstChild) fillRow(row);
      row.classList.remove("v4c-complete-ahead");
      var place = Math.max(0, count - 1 - i - top); // 0 at the top
      var faded = place < 1 ? 0.7 - 0.3 * place : Math.max(0, 0.4 * (2 - place));
      row.style.opacity = 1 - faded * Math.min(1, top);
    }
    clearTimeout(aheadTimer);
    aheadTimer = setTimeout(fillAhead, 30, lowest - AHEAD, highest + AHEAD); // after these are drawn
  }

  function fillAhead(from, to) {
    if (!word || listed !== word.matches) return;
    for (var i = Math.max(0, from); i <= Math.min(listed.length - 1, to); i++) {
      if (rows[i].firstChild) continue;
      rows[i].classList.add("v4c-complete-ahead");
      fillRow(rows[i]);
    }
  }

  function placeList(box, messages) {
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
    if (e.key === "Tab") stopHold();
  }

  // The Tab button on phones, which can be held too
  function onPointerDown(e) {
    tapped = on && e.isPrimary && e.button === 0 && !!e.target.closest && !!e.target.closest("#v4c-tab");
    if (tapped) press(1, e.timeStamp);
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
    if (!typed || /\s/.test(typed)) return cancel();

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
    acceptWithSpace();
  }

  // Keeps the cursor in the chat box, and a phone's keyboard as it is
  function onListPress(e) { e.preventDefault(); }

  function onBlur() { accept(""); }

  // Sorts the emotes before they are needed
  function onFocus() { setTimeout(findSymbols, 300); }

  function onMove() { if (word) draw(true); }

  document.addEventListener("keydown", onKey, true);
  document.addEventListener("keyup", onKeyUp, true);
  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("pointerup", stopHold, true);
  document.addEventListener("pointercancel", cancelPress, true);
  document.addEventListener("click", onClick, true);
  document.addEventListener("contextmenu", onClick, true); // on a name, the v4c script types it
  list.addEventListener("mousedown", onListPress);
  list.addEventListener("scroll", onScroll);
  chat.addEventListener("input", onInput);
  chat.addEventListener("blur", onBlur);
  chat.addEventListener("focus", onFocus);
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
      list.remove();
      copy.remove();
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("keyup", onKeyUp, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointerup", stopHold, true);
      document.removeEventListener("pointercancel", cancelPress, true);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("contextmenu", onClick, true);
      chat.removeEventListener("input", onInput);
      chat.removeEventListener("blur", onBlur);
      chat.removeEventListener("focus", onFocus);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove);
      delete window.V4CComplete;
    }
  };
  addOption();
})();
