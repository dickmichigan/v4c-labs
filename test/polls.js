/*
 * Plays the poll sound for new polls, at most once every 2 minutes.
 *
 * The v4c script skips the sound in two cases, and this replaces that check:
 *   - for 6 minutes after the last poll sound. Here that limit is 2 minutes (LIMIT below)
 *   - when the viewer's clock is 20 seconds or more ahead of CyTube's, which silenced every poll
 *
 * The same new polls, with the same limit, pulse the chat's outline unless the viewer has turned
 * off Annoying Alerts (alerts.js). The pulse doesn't depend on the viewer's sound settings.
 *
 * It still uses the sound, volume and on/off button that the viewer picked for polls. A poll that
 * was already open when they joined or reconnected stays silent, unless it had only just opened.
 *
 * Browsers can block all sound until the page has been clicked or typed in once. This can't
 * change that.
 *
 * To go back to the v4c script's own check, delete the line in room.js that loads this file.
 */
(function () {
  if (window.RoomPolls) return;
  window.RoomPolls = true;

  var LIMIT = 2 * 60 * 1000; // ms after a poll sound in which other new polls stay silent
  var JOINING = 15000; // ms after connecting in which CyTube may send a poll that was already open
  var JUST_OPENED = 20000; // ms, the v4c script's own limit

  // This clock only counts up, so a computer correcting its time doesn't matter
  var connected = performance.now();
  // The open poll's time, which CyTube also uses as its label. A poll that is sent again keeps it.
  var last = $("#pollwrap .well.active .label").data("timestamp");

  var played = -LIMIT; // when the sound last played
  var pulsed = -LIMIT; // when the chat's outline last pulsed

  socket.on("connect", function () { connected = performance.now(); });

  function onPoll(poll) {
    var notice = window[CHANNEL.name].audioNotice.Poll;
    if (poll.timestamp === last) return;
    last = poll.timestamp;
    // Only here is the viewer's clock needed, to tell a new poll from one that was already open
    if (performance.now() - connected < JOINING &&
        Math.abs(Date.now() - poll.timestamp) >= JUST_OPENED) return;

    if (window.RoomAlerts && performance.now() - pulsed >= LIMIT && RoomAlerts.pulse()) {
      pulsed = performance.now();
    }

    if (!notice.toggleState || !hasPermission("pollvote")) return;
    var before = played;
    if (performance.now() - before < LIMIT) return;
    played = performance.now();

    var audio = notice.audio[0];
    // If the sound failed to download when the page opened, this tries again
    if (audio.error || audio.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) audio.load();
    var playing = audio.play();
    if (playing) playing.catch(function (e) {
      played = before; // nothing was heard, so it doesn't count towards the limit
      console.warn("The poll sound could not play", e);
    });
  }

  // The v4c script looks this up for each new poll, so replacing it is enough
  var tries = 0;
  (function replace() {
    var room = window[CHANNEL.name];
    if (room && room.audioNotice && room.audioNotice.handler) room.audioNotice.handler.Poll = onPoll;
    else if (++tries < 240) setTimeout(replace, 250); // it is still loading
  })();
})();
