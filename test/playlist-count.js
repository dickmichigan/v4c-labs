/*
 * Shows the real number of videos in the playlist, and their real length, under the playlist.
 *
 * CyTube keeps its own running count. When it loses a video, such as one that is moved behind a video
 * that was just deleted, it keeps counting it until the playlist is cleared or the room is empty for
 * a moment. This counts the videos that are in the list on the page instead. It changes nothing in
 * the room, and only what people with this file see.
 *
 * To remove it, delete the line in room.js that loads this file. CyTube's own count is back after a
 * refresh.
 */
(function () {
  if (window.RoomPlaylistCount) return;
  window.RoomPlaylistCount = true;

  var queue = document.getElementById("queue");
  var waiting = false;

  function count() {
    waiting = false;
    if (!hasPermission("seeplaylist")) return; // there is no list to count
    var rows = queue.querySelectorAll(".queue_entry");
    var seconds = 0;
    Array.prototype.forEach.call(rows, function (row) {
      var media = $(row).data("media");
      if (media && media.seconds > 0) seconds += media.seconds; // live streams have no length
    });
    $("#plcount").text(rows.length + (rows.length === 1 ? " item" : " items"));
    $("#pllength").text(formatTime(seconds));
  }

  // Once for all the changes that come together
  function countSoon() {
    if (waiting) return;
    waiting = true;
    setTimeout(count, 0);
  }

  // CyTube has just written its own count when this runs
  socket.on("setPlaylistMeta", countSoon);
  // The list changes a moment after that, because videos fade in and out
  new MutationObserver(countSoon).observe(queue, { childList: true });
  count();
})();
