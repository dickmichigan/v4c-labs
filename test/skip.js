/*
 * Lets a second click on Skip Vid take the vote back, on phones and desktop.
 *
 * CyTube has no way to withdraw a skip vote, and turns the button off once you have voted. But
 * it does drop the vote of anyone who goes AFK. So the second click sends the chat command
 * "/afk" twice: the first drops the vote, and the second makes you active again. Commands don't
 * show in chat. The server handles the two one after the other, so you are AFK for a moment.
 *
 * While your vote is in, the button has the class "v4c-voted", which room.css colors green. It
 * goes back to normal when CyTube says that the vote is gone: you took it back, you went AFK,
 * or the video changed. A vote that skips the video right away can't be taken back.
 *
 * To remove it, delete the line in room.js that loads this file.
 */
(function () {
  var button = document.getElementById("voteskip");
  if (!button) return;
  if (window.RoomSkip) window.RoomSkip.destroy();

  var WAIT = 3000; // ms for the server to answer, before another click can try again

  var voted = false;
  var undoing = false; // from the second click until the server answers
  var undoTimer = 0;
  var watchUntil = 0; // when to stop looking out for the flood limit
  var retryTimer = 0;
  var titleBefore = button.title;
  var playing = window.PLAYER ? PLAYER.mediaType + ":" + PLAYER.mediaId : "";

  function setVoted(on) {
    voted = on;
    if (!on) stopUndoing();
    button.classList.toggle("v4c-voted", on);
    button.setAttribute("aria-pressed", String(on));
    button.title = on ? "Take back your skip vote" : titleBefore;
  }

  /* --- Taking the vote back --- */

  // The commands go through chat, so they need the same rights as chatting
  function canUndo() { return CLIENT.logged_in && hasPermission("chat"); }

  function isAfk() {
    var me = findUserlistItem(CLIENT.name);
    var meta = me && me.data("meta");
    return !!(meta && meta.afk);
  }

  function toggleAfk() { socket.emit("chatMsg", { msg: "/afk", meta: {} }); }

  function waitForServer(time) {
    watchUntil = Date.now() + time;
    undoing = true;
    clearTimeout(undoTimer);
    undoTimer = setTimeout(stopUndoing, time);
  }

  function stopUndoing() {
    undoing = false;
    clearTimeout(undoTimer);
  }

  function undo() {
    if (undoing) return;
    waitForServer(WAIT);
    if (isAfk()) toggleAfk(); // the next two have to start from active
    toggleAfk();
    toggleAfk();
  }

  // Runs before CyTube's own click handler, which would vote again. Only for real clicks, because
  // a script that presses the button can make a second click event for the same press.
  function onClickFirst(e) {
    if (!voted || !e.isTrusted || !e.target.closest || !e.target.closest("#voteskip")) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    undo();
  }

  // Runs after CyTube's handler has voted and turned the button off. A keyboard's next-track key
  // presses the button too, and turns it off again if the vote was already in.
  function onVote() {
    if (!canUndo()) return;
    if (!voted) setVoted(true);
    button.disabled = false;
  }

  // Cinema mode has its own Vote Skip button beside the video, which votes and then removes itself
  function onCinemaClick(e) {
    if (e.target.closest && e.target.closest(".fw-aux-controls .skip")) setTimeout(onVote, 0);
  }

  /* --- What the server says --- */

  function onCleared() { setVoted(false); }

  function onCount(data) {
    if (voted && !data.count) setVoted(false); // nobody's vote is in, such as after a skip
  }

  // The reload button sends the same video again, which keeps the votes
  function onMedia(data) {
    var id = data.type + ":" + data.id;
    if (id !== playing) setVoted(false);
    playing = id;
  }

  // Chat's flood limit dropped a message. If it was the second "/afk", that would leave the
  // viewer AFK, so this sends it again once the limit is over.
  function onCooldown(time) {
    if (Date.now() > watchUntil && !retryTimer) return;
    clearTimeout(retryTimer);
    retryTimer = setTimeout(function () {
      retryTimer = 0;
      if (!isAfk()) return;
      waitForServer(WAIT); // in case this one is dropped too
      toggleAfk();
    }, time + 300);
  }

  var events = {
    clearVoteskipVote: onCleared,
    voteskip: onCount,
    changeMedia: onMedia,
    cooldown: onCooldown,
    disconnect: onCleared // leaving the room drops the vote
  };

  document.addEventListener("click", onClickFirst, true);
  document.addEventListener("click", onCinemaClick, true);
  $(button).on("click.v4cSkip", onVote);
  Object.keys(events).forEach(function (name) { socket.on(name, events[name]); });
  setVoted(false);

  window.RoomSkip = {
    destroy: function () {
      setVoted(false);
      clearTimeout(retryTimer);
      document.removeEventListener("click", onClickFirst, true);
      document.removeEventListener("click", onCinemaClick, true);
      $(button).off("click.v4cSkip");
      Object.keys(events).forEach(function (name) { socket.removeListener(name, events[name]); });
      button.removeAttribute("aria-pressed");
      delete window.RoomSkip;
    }
  };
})();
