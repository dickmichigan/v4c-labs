/*
 * The messages of a $drink round pulse together until the round is over.
 *
 * The bot opens a round with "NAME is having a sippy, type $drink to join in." and closes it with
 * how many people drank. In between, the opening message, the $drink that started it and every other
 * $drink glow in time with each other, also those that come in later. A $drink outside of a round,
 * such as during the wait after one, doesn't glow.
 *
 * It goes by the bot's wording, so if commands/drink.js of the bot gets other messages, change OPENED
 * and CLOSED too. If the closing message never comes, the pulse stops by itself. It only changes how
 * the messages look, not the messages or the bot. To remove it, delete the line in room.js that
 * loads it, and the DRINKS section of room.css.
 */
(function () {
  var chat = document.getElementById("messagebuffer");
  if (window.RoomDrink || !chat) return;
  window.RoomDrink = true;

  var DRINK = /^\s*\$drink(?!\S)/i;
  var OPENED = /^\s*(\S+) is having a sippy, type \$drink to join in\./;
  var CLOSED = /\d+ \S+ (?:got sloshed|became alcohol abusers?|got good n' tipsy|took a sippy|took a drink)/;
  var PULSE = 1200; // ms, the same as in room.css
  var ANSWER = 5000; // ms within which the bot answers the $drink that starts a round
  var QUIET = 13000; // ms without a new $drink after which a round is over, a bit over the bot's 10 s

  var round = null; // the open one: { start, lines, timer }
  var waiting = []; // the $drinks from just before: { name, line, at }

  // Chat turns some _ and * into italics and bold, so names are compared without them
  function key(name) { return name.toLowerCase().replace(/[_*]/g, ""); }

  function nameOf(line) {
    var found = /(?:^|\s)chat-msg-(\S+)/.exec(line.className);
    return found ? found[1] : "";
  }

  function glow(line) {
    line.classList.add("v4c-drink");
    round.lines.push(line);
    // As if they had all started at the same moment
    line.getAnimations({ subtree: true }).forEach(function (animation) {
      if (animation.animationName === "v4c-drink") animation.startTime = round.start;
    });
    clearTimeout(round.timer);
    round.timer = setTimeout(close, QUIET);
  }

  function close() {
    if (!round) return;
    var over = round;
    round = null;
    clearTimeout(over.timer);
    // At the end of a pulse, so that the glow doesn't break off
    setTimeout(function () {
      over.lines.forEach(function (line) { line.classList.remove("v4c-drink"); });
    }, PULSE - (document.timeline.currentTime - over.start) % PULSE);
  }

  function onLine(line) {
    var name = nameOf(line);
    var body = line.querySelector(":scope > span:last-of-type");
    if (!name || !body) return;
    var text = body.textContent;

    if (/^gregore$/i.test(name)) {
      var opened = OPENED.exec(text);
      if (opened) {
        close();
        round = { start: document.timeline.currentTime, lines: [] };
        // From the $drink that started it on
        var recent = waiting.filter(function (each) { return Date.now() - each.at < ANSWER; });
        var names = recent.map(function (each) { return key(each.name); });
        var first = names.indexOf(key(opened[1]));
        if (first >= 0) recent.slice(first).forEach(function (each) { glow(each.line); });
        waiting = [];
        glow(line);
      } else if (CLOSED.test(text)) close();
    } else if (DRINK.test(text)) {
      if (round) glow(line);
      else waiting = waiting.slice(-19).concat({ name: name, line: line, at: Date.now() });
    }
  }

  new MutationObserver(function (records) {
    records.forEach(function (record) {
      record.addedNodes.forEach(function (node) { if (node.nodeType === 1) onLine(node); });
    });
  }).observe(chat, { childList: true });
})();
