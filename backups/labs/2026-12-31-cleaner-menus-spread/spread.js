/*
 * One line in chat for a whole $spreaduser, in place of a purple "moved" line for every video.
 *
 * The bot moves the videos one at a time, and the v4c script writes a line for each move in every
 * viewer's own chat. After someone sends "$spreaduser NAME", this replaces the lines for NAME's
 * videos with "NAME is being spread, 11/24 videos moving now...". The bot doesn't say how many it
 * will move, so the total is how many videos NAME has in the playlist when the command is sent,
 * without the one that is playing. The bot can leave some where they are, so once the moves stop,
 * the line changes to "NAME was spread, 22 videos moved". It goes away a minute after the last move,
 * like the ones it replaces.
 *
 * All other moves keep their own line, also during a spread. So does the first video until a second
 * one follows, so a command that the bot refuses changes nothing. Nothing shows for viewers who
 * turned off "Show Moved Video Messages". It only changes what the viewer sees, not the bot or the
 * playlist.
 *
 * It has to see the command in chat, so a spread that was started by private message, or before the
 * page was opened, still shows every line. To remove it, delete the line in room.js that loads it.
 */
(function () {
  var chat = document.getElementById("messagebuffer");
  if (window.RoomSpread || !chat) return;
  window.RoomSpread = true;

  var START_WITHIN = 30000; // ms from the command to the first move
  var QUIET = 15000; // ms without a move after which the spread is over
  var KEEP = 60000; // ms that the line stays after the last move, as in the v4c script

  var spreads = {}; // by name, see key: { until, total, moved: { uid: true }, first, line, timer }
  var newest = 0; // the time of the newest chat message

  // Chat turns some _ and * into italics and bold, so names are compared without them
  function key(name) { return name.toLowerCase().replace(/[_*]/g, ""); }

  function textOf(html) {
    return new DOMParser().parseFromString(html, "text/html").body.textContent;
  }

  function onChat(data) {
    // The server sends old messages again after a reconnection
    if (!data || !(data.time > newest)) return;
    newest = data.time;
    var found = /^\s*\$spreaduser\s+@?([^\s:,]+)/i.exec(textOf(String(data.msg)));
    if (!found) return;
    var name = key(found[1]);
    spreads[name] = { until: Date.now() + START_WITHIN, total: countOf(name), moved: {} };
    // Goes last again, so that the v4c script has written its line when onMove runs
    socket.off("moveVideo", onMove);
    socket.on("moveVideo", onMove);
  }

  function ownerOf(uid) {
    var name = document.querySelector("#queue .pluid-" + uid + " .qe_blame");
    return name ? name.textContent.split("|")[0].trim() : "";
  }

  function countOf(wanted) {
    return Array.prototype.filter.call(document.querySelectorAll("#queue > .queue_entry"), function (row) {
      var name = row.querySelector(".qe_blame");
      return name && key(name.textContent.split("|")[0].trim()) === wanted &&
        $(row).data("uid") !== PL_CURRENT;
    }).length;
  }

  // The brighter purple is what the v4c script gives titles and numbers
  function write(spread, name, before, number, after) {
    spread.line.querySelector(".mv").innerHTML = '<span class="mv-title"></span>' + before +
      '<span class="mv-to">' + number + "</span>" + after;
    spread.line.querySelector(".mv-title").textContent = name;
  }

  function onMove(data) {
    var name = ownerOf(data.from);
    var spread = name && spreads[key(name)];
    if (!spread) return;
    if (Date.now() > spread.until) { delete spreads[key(name)]; return; }

    // Not there if the viewer has these lines turned off
    var line = chat.lastElementChild;
    if (!line || !line.matches(".chat-movevideo:not(.v4c-spread)") || line === spread.first) return;

    spread.until = Date.now() + QUIET;
    spread.moved[data.from] = true; // a video that moves twice counts once
    var count = Object.keys(spread.moved).length;
    if (!spread.first) { spread.first = line; return; }
    if (!spread.line) {
      // A copy, because the v4c script removes its own line a minute after writing it
      spread.line = spread.first.cloneNode(true);
      spread.line.classList.add("v4c-spread");
      if (spread.first.isConnected) spread.first.replaceWith(spread.line);
      else line.before(spread.line);
    }
    line.remove();
    write(spread, name, " is being spread, ", count + "/" + Math.max(count, spread.total),
      " videos moving now...");
    clearTimeout(spread.timer);
    spread.timer = setTimeout(function () {
      write(spread, name, " was spread, ", count, count === 1 ? " video moved" : " videos moved");
      spread.timer = setTimeout(function () { spread.line.remove(); }, KEEP - QUIET);
    }, QUIET);
  }

  socket.on("chatMsg", onChat);
})();
