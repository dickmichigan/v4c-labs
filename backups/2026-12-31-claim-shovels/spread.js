/*
 * One line in chat for a whole $spreaduser, in place of a purple "moved" line for every video.
 *
 * The bot moves the videos one at a time, and the v4c script writes a line for each move in every
 * viewer's own chat. After someone sends "$spreaduser NAME", this replaces all of those lines with
 * "NAME is being spread, 11 videos moving now...", until no video has moved for a while. Then the
 * line changes to "NAME was spread, 24 videos moved" and softly pulses twice. It goes away a minute after the last move, like
 * the ones it replaces.
 *
 * The bot doesn't say what it will move, and it also makes room by moving other people's videos up. So
 * any video that moves right after the command counts, also one that a moderator moves by hand. While
 * only NAME's own videos have moved, the line has a total too, as in "11/24": how many videos NAME had
 * in the playlist when the command was sent, without the one that is playing.
 *
 * The first video keeps its own line until a second one follows, so a command that the bot refuses
 * changes nothing. Nothing shows for viewers who turned off "Show Moved Video Messages". It only
 * changes what the viewer sees, not the bot or the playlist.
 *
 * It has to see the command in chat, so a spread that was started by private message, or before the
 * page was opened, still shows every line. To remove it, delete the line in room.js that loads it,
 * and the SPREADING A USER'S VIDEOS section of room.css.
 */
(function () {
  var chat = document.getElementById("messagebuffer");
  if (window.RoomSpread || !chat) return;
  window.RoomSpread = true;

  var START_WITHIN = 30000; // ms from the command to the first move
  var QUIET = 15000; // ms without a move after which the spread is over
  var KEEP = 60000; // ms that the line stays after the last move, as in the v4c script

  // The newest one: { name, until, total, others: whether someone else's video moved, count, first,
  // line, timer }
  var spread = null;
  var newest = 0; // the time of the newest chat message

  // Chat turns some _ and * into italics and bold, so names are compared without them
  function key(name) { return name.toLowerCase().replace(/[_*]/g, ""); }

  function textOf(html) {
    return new DOMParser().parseFromString(html, "text/html").body.textContent;
  }

  function ownerOf(row) {
    var name = row && row.querySelector(".qe_blame");
    return name ? name.textContent.split("|")[0].trim() : "";
  }

  // The full name for what was typed, which can be only a part of it
  function fullName(typed, owners) {
    var wanted = key(typed);
    var names = owners.filter(function (name, i) { return name && owners.indexOf(name) === i; });
    var tests = [
      function (name) { return key(name) === wanted; },
      function (name) { return key(name).indexOf(wanted) === 0; },
      function (name) { return key(name).indexOf(wanted) > 0; }
    ];
    for (var i = 0; i < tests.length; i++) {
      var found = names.filter(tests[i]);
      if (found.length) return found.length === 1 ? found[0] : typed;
    }
    return typed;
  }

  function onChat(data) {
    // Notices about people leaving can have a later time than they were sent at (connection.js)
    if (!data || data.username === "[server]") return;
    // The server sends old messages again after a reconnection
    if (data.time < newest) return;
    newest = data.time;
    var found = /^\s*\$spreaduser\s+@?([^\s:,]+)/i.exec(textOf(String(data.msg)));
    if (!found) return;
    var owners = $("#queue > .queue_entry").toArray()
      .filter(function (row) { return $(row).data("uid") !== PL_CURRENT; }).map(ownerOf);
    var name = fullName(found[1], owners);
    spread = {
      name: name,
      until: Date.now() + START_WITHIN,
      total: owners.filter(function (owner) { return owner === name; }).length,
      others: false,
      count: 0
    };
  }

  function onMove(data) {
    if (!spread || Date.now() > spread.until) return;
    var owner = ownerOf(document.querySelector("#queue .pluid-" + data.from));
    if (owner && owner !== spread.name) spread.others = true;
  }

  // The brighter purple is what the v4c script gives titles and numbers
  function write(of, before, number, after) {
    of.line.querySelector(".mv").innerHTML = '<span class="mv-title"></span>' + before +
      '<span class="mv-to">' + number + "</span>" + after;
    of.line.querySelector(".mv-title").textContent = of.name;
  }

  function onLine(line) {
    if (!spread || Date.now() > spread.until) return;
    var now = spread; // a new command starts another one, while the timers go on for this one
    now.until = Date.now() + QUIET;
    now.count++;
    if (now.count === 1) { now.first = line; return; }
    if (!now.line) {
      // A copy, because the v4c script removes its own line a minute after writing it
      now.line = now.first.cloneNode(true);
      now.line.classList.add("v4c-spread");
      if (now.first.isConnected) now.first.replaceWith(now.line);
      else line.before(now.line);
    }
    line.remove();
    write(now, " is being spread, ",
      now.count + (now.others || now.total < now.count ? "" : "/" + now.total), " videos moving now...");
    clearTimeout(now.timer);
    now.timer = setTimeout(function () {
      write(now, " was spread, ", now.count, " videos moved");
      now.line.classList.add("v4c-spread-done"); // pulses twice, see room.css
      now.timer = setTimeout(function () { now.line.remove(); }, KEEP - QUIET);
    }, QUIET);
  }

  // This runs before the browser draws the new lines, and after onMove
  new MutationObserver(function (records) {
    records.forEach(function (record) {
      record.addedNodes.forEach(function (node) {
        if (node.nodeType === 1 && node.matches(".chat-movevideo:not(.v4c-spread)")) onLine(node);
      });
    });
  }).observe(chat, { childList: true });

  socket.on("chatMsg", onChat);
  socket.on("moveVideo", onMove);
})();
