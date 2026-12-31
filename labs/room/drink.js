/*
 * The messages of a $drink round pulse in time with each other.
 *
 * The bot opens a round with "NAME is having a sippy, type $drink to join in." and closes it with
 * how many people drank. The opening message pulses once when it appears, along with the $drink that
 * started the round. Every other $drink during the round makes all of the round's messages pulse once,
 * together. When the closing message comes, it pulses first, and then the others do one after another
 * from the newest to the oldest, like a wave going up the chat. A $drink outside of a round, such as
 * during the wait after one, doesn't pulse.
 *
 * It goes by the bot's wording, so if commands/drink.js of the bot gets other messages, change OPENED
 * and CLOSED too. If the closing message never comes, the round ends by itself. It only changes how
 * the messages look, not the messages or the bot. To remove it, delete the line in room.js that
 * loads it.
 */
(function () {
  var chat = document.getElementById("messagebuffer");
  if (window.RoomDrink || !chat) return;
  window.RoomDrink = true;

  var DRINK = /^\s*\$drink(?!\S)/i;
  var OPENED = /^\s*(\S+) is having a sippy, type \$drink to join in\./;
  var CLOSED = /\d+ \S+ (?:got sloshed|became alcohol abusers?|got good n' tipsy|took a sippy|took a drink)/;
  var PULSE = 1300; // ms
  var STEP = 160; // ms from one message to the next in the closing wave
  var WAVE = 2400; // ms that all those steps can take together, so many messages go quicker
  var GLOW = { color: "#ffc64d", textShadow: "0 0 7px rgba(255, 176, 32, 0.8)" }; // the color of beer
  var ANSWER = 5000; // ms within which the bot answers the $drink that starts a round
  var QUIET = 15000; // ms without a new $drink after which a round is over, more than the bot's 13 s

  var round = null; // the open one: { lines, timer }
  var waiting = []; // the $drinks from just before: { name, line, at }

  // Chat turns some _ and * into italics and bold, so names are compared without them
  function key(name) { return name.toLowerCase().replace(/[_*]/g, ""); }

  function nameOf(line) {
    var found = /(?:^|\s)chat-msg-(\S+)/.exec(line.className);
    return found ? found[1] : "";
  }

  function bodyOf(line) { return line.querySelector(":scope > span:last-of-type"); }

  // One pulse, from the colors that the message has at that moment and back, so a pulse that starts
  // during another one goes on smoothly. A chat filter puts messages that start with $ in a span with
  // its own color, so everything inside the message has to be animated too.
  function pulse(line, delay) {
    var body = bodyOf(line);
    if (!line.isConnected || !body) return; // old messages are taken out of the chat
    [body].concat(Array.from(body.querySelectorAll("*"))).forEach(function (part) {
      part.animate([Object.assign({ offset: 0.5 }, GLOW)],
        { duration: PULSE, delay: delay || 0, easing: "ease-in-out" });
    });
  }

  function together() {
    round.lines.forEach(function (line) { pulse(line); });
    clearTimeout(round.timer);
    round.timer = setTimeout(function () { round = null; }, QUIET);
  }

  function close(line) {
    var lines = round.lines.reverse();
    clearTimeout(round.timer);
    round = null;
    var step = Math.min(STEP, WAVE / lines.length);
    pulse(line);
    lines.forEach(function (each, i) { pulse(each, (i + 1) * step); });
  }

  function onLine(line) {
    var name = nameOf(line);
    var body = bodyOf(line);
    if (!name || !body) return;
    var text = body.textContent;

    if (/^gregore$/i.test(name)) {
      var opened = OPENED.exec(text);
      if (opened) {
        // From the $drink that started it on
        var recent = waiting.filter(function (each) { return Date.now() - each.at < ANSWER; });
        var names = recent.map(function (each) { return key(each.name); });
        var first = names.lastIndexOf(key(opened[1])); // an earlier one was too early for a round
        var lines = first < 0 ? [] : recent.slice(first).map(function (each) { return each.line; });
        if (round) clearTimeout(round.timer);
        round = { lines: lines.concat(line) };
        waiting = [];
        together();
      } else if (round && CLOSED.test(text)) close(line);
    } else if (DRINK.test(text)) {
      if (round) {
        round.lines.push(line);
        together();
      } else waiting = waiting.slice(-19).concat({ name: name, line: line, at: Date.now() });
    }
  }

  new MutationObserver(function (records) {
    records.forEach(function (record) {
      record.addedNodes.forEach(function (node) { if (node.nodeType === 1) onLine(node); });
    });
  }).observe(chat, { childList: true });
})();
