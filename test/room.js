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
