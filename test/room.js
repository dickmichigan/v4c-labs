/* === LABS SWITCH === */
/* With ?labs at the end of the address, runs the hosted labs version and skips everything below.
   The normal link is not affected. Goes at the very top. Delete this section to undo it. */
if (/[?&]labs(?:[=&]|$)/.test(location.search) && !window.RoomLabsLoading) {
  if (!window.RoomLabs) {
    window.RoomLabs = true;
    $.getScript('https://dickmichigan.github.io/v4c-labs/labs/labs.js').fail(function () {
      location.replace(location.pathname); // labs can't be reached, so open the normal room
    });
  }
  throw new Error('Labs mode: skipped the normal room script. This message is expected.');
}
/* === END OF LABS SWITCH === */

(function () {
  // Theater mode button
  $('#rt-theater').remove();
  $('<button id="rt-theater" class="btn btn-sm btn-default">Theater</button>')
    .prependTo('#videocontrols')
    .on('click', function () {
      $('body').toggleClass('rt-theater');
      $(this).toggleClass('active');
      if (window.handleVideoResize) handleVideoResize();
    });

  // Runs once for each new raw video player
  clearInterval(window.rtTimer);
  window.rtTimer = setInterval(function () {
    var p = window.PLAYER && PLAYER.player;
    if (!p || !p.controlBar || p._rtReady) return;
    p._rtReady = true;
    p.ready(function () {
      p.textTrackSettings.setValues({ fontPercent: 1.25 });
      p.textTrackSettings.updateDisplay();
    });
  }, 500);
})();
