/*
 * The messages of a $drink round pulse in time with each other, in gold. Those of a $smoke round do
 * the same in green. The two are separate, so both can go on at once. What follows is about $drink,
 * and $smoke works the same way.
 *
 * The bot opens a round with "NAME is having a sippy, type $drink to join in." and closes it with
 * how many people drank. The opening message pulses once when it appears, along with the $drink that
 * started the round. Every other $drink during the round makes all of the round's messages pulse once,
 * together. When the closing message comes, it pulses first, and then the others do one after another
 * from the newest to the oldest, like a wave going up the chat. A $drink outside of a round, such as
 * during the wait after one, doesn't pulse.
 *
 * It goes by the bot's wording, so if commands/drink.js or commands/smoke.js of the bot gets other
 * messages, change "opened" and "closed" in GAMES too. If the closing message never comes, the round ends by itself. It only changes how
 * the messages look, not the messages or the bot. To remove it, delete the line in room.js that
 * loads it.
 */
(function () {
  var chat = document.getElementById("messagebuffer");
  if (window.RoomDrink || !chat) return;
  window.RoomDrink = true;

  var GAMES = [
    {
      command: /^\s*\$drink(?!\S)/i,
      opened: /^\s*(\S+) is having a sippy, type \$drink to join in\./,
      closed: /\d+ \S+ (?:got sloshed|became alcohol abusers?|got good n' tipsy|took a sippy|took a drink)/,
      glow: { color: "#ffc64d", textShadow: "0 0 7px rgba(255, 176, 32, 0.8)" } // the color of beer
    },
    {
      command: /^\s*\$smoke(?!\S)/i,
      opened: /^\s*(\S+) is soaking up a fat blunt, type \$smoke to join in\./,
      closed: /\d+ \S+ (?:took a pull for|passed the blunt|soaked some|engaged in the|can't remember where|toked up)/,
      glow: { color: "#98e35a", textShadow: "0 0 7px rgba(130, 205, 45, 0.8)" } // a slightly yellow green
    }
  ];
  var PULSE = 1300; // ms
  var STEP = 160; // ms from one message to the next in the closing wave
  var WAVE = 2400; // ms that all those steps can take together, so many messages go quicker
  var ANSWER = 5000; // ms within which the bot answers the $drink that starts a round
  var QUIET = 15000; // ms without a new $drink after which a round is over, more than the bot's 13 s

  GAMES.forEach(function (game) {
    game.round = null; // the open one: { lines, timer }
    game.waiting = []; // the $drinks from just before: { name, line, at }
  });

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
  function pulse(line, glow, delay) {
    var body = bodyOf(line);
    if (!line.isConnected || !body) return; // old messages are taken out of the chat
    [body].concat(Array.from(body.querySelectorAll("*"))).forEach(function (part) {
      part.animate([Object.assign({ offset: 0.5 }, glow)],
        { duration: PULSE, delay: delay || 0, easing: "ease-in-out" });
    });
  }

  function together(game) {
    game.round.lines.forEach(function (line) { pulse(line, game.glow); });
    clearTimeout(game.round.timer);
    game.round.timer = setTimeout(function () { game.round = null; }, QUIET);
  }

  function close(game, line) {
    var lines = game.round.lines.reverse();
    clearTimeout(game.round.timer);
    game.round = null;
    var step = Math.min(STEP, WAVE / lines.length);
    pulse(line, game.glow);
    lines.forEach(function (each, i) { pulse(each, game.glow, (i + 1) * step); });
  }

  function onBot(game, line, text) {
    var opened = game.opened.exec(text);
    if (opened) {
      // From the $drink that started it on
      var recent = game.waiting.filter(function (each) { return Date.now() - each.at < ANSWER; });
      var names = recent.map(function (each) { return key(each.name); });
      var first = names.lastIndexOf(key(opened[1])); // an earlier one was too early for a round
      var lines = first < 0 ? [] : recent.slice(first).map(function (each) { return each.line; });
      if (game.round) clearTimeout(game.round.timer);
      game.round = { lines: lines.concat(line) };
      game.waiting = [];
      together(game);
    } else if (game.round && game.closed.test(text)) close(game, line);
  }

  function onLine(line) {
    var name = nameOf(line);
    var body = bodyOf(line);
    if (!name || !body) return;
    var text = body.textContent;
    var isBot = /^gregore$/i.test(name);

    GAMES.forEach(function (game) {
      if (isBot) onBot(game, line, text);
      else if (game.command.test(text)) {
        if (game.round) {
          game.round.lines.push(line);
          together(game);
        } else game.waiting = game.waiting.slice(-19).concat({ name: name, line: line, at: Date.now() });
      }
    });
  }

  new MutationObserver(function (records) {
    records.forEach(function (record) {
      record.addedNodes.forEach(function (node) { if (node.nodeType === 1) onLine(node); });
    });
  }).observe(chat, { childList: true });
})();
