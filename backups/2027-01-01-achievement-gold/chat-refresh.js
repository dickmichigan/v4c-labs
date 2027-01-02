/*
 * The button to the right of Self Clear, with the same icon as the video's reload button. It refreshes
 * the connection to the room without refreshing the page, so the video plays on.
 *
 * CyTube has one connection for everything, so this also brings the user list, the poll, skip votes,
 * the playlist and the video's time up to date, and adds the chat messages that were missed. The
 * viewer's own poll vote and skip vote are sent again, because the server forgets them. That part is
 * in connection.js, which this needs.
 *
 * The icon turns until the viewer is back in the room. CyTube refuses people who connect too often,
 * and guests who log in again within a minute, so the button waits between clicks.
 *
 * The look is in the CHAT REFRESH BUTTON section of room.css. To remove it, delete the line in
 * room.js that loads this file.
 */
(function () {
  if (window.RoomChatRefresh || !window.socket) return;
  window.RoomChatRefresh = true;

  var TITLE = "Refresh the chat connection";
  var WAIT = 5000; // ms between clicks
  var GUEST_WAIT = 61000; // ms after a guest's last login
  var TURN = 800; // ms, one turn of the icon in room.css

  var guestLogin = 0;
  var readyAt = 0;
  var busy = false;

  // A guest who was logged in before this loaded counts from now, which is never too early
  if (CLIENT.logged_in && CLIENT.guest) guestLogin = Date.now();
  socket.on("login", function (data) { if (data.success && data.guest) guestLogin = Date.now(); });

  function note(text) {
    $("#v4c-refresh-note").remove(); // only the newest one
    $("<div/>").attr("id", "v4c-refresh-note").addClass("server-msg-reconnect").text(text)
      .appendTo("#messagebuffer");
    scrollChat();
  }

  function onClick() {
    if (busy) return;
    var button = $(this);
    var now = Date.now();
    if (now < readyAt) return;
    var guestWait = CLIENT.guest && CLIENT.name ? guestLogin + GUEST_WAIT - now : 0;
    if (guestWait > 0) {
      note("Guests can only reconnect once a minute. Try again in " + Math.ceil(guestWait / 1000) + " seconds.");
      return;
    }

    busy = true;
    button.addClass("v4c-refreshing").attr("title", "Refreshing the chat connection");
    RoomConnection.refresh(function () {
      var spent = Date.now() - now;
      setTimeout(function () { // the turn that it is in
        button.removeClass("v4c-refreshing").attr("title", TITLE);
        busy = false;
        readyAt = now + WAIT;
      }, Math.ceil(spent / TURN) * TURN - spent);
    });
  }

  // The v4c script adds Self Clear, and connection.js can still be loading
  var tries = 0;
  (function addButton() {
    var before = $("#selfClearbtn");
    if (before.length && window.RoomConnection) {
      $("<button/>", { id: "v4c-chat-refresh", type: "button", "class": "btn btn-sm btn-default", title: TITLE })
        .attr("aria-label", TITLE)
        .append('<span class="glyphicon glyphicon-retweet"></span>')
        .on("click", onClick)
        .insertAfter(before);
    } else if (++tries < 240) setTimeout(addButton, 250);
  })();
})();
