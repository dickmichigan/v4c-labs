/*
 * Cozy Mode: the moon in cinema mode's quick options, between Change Chat Side and Exit Full Window.
 * It dims everything in the chat, with its text, emotes and pictures, to 60% of its brightness. The
 * video keeps its own.
 *
 * It starts turned off, and only applies in cinema mode. The choice is saved in the viewer's browser,
 * for this room only.
 *
 * The look, and the 60%, are in the CINEMA QUICK OPTIONS section of room.css. To remove the button,
 * delete the line in room.js that loads this file.
 */
(function () {
  if (window.RoomCozy) return;
  window.RoomCozy = true;

  var KEY = CHANNEL.name + "_cozyMode";
  var on = getOrDefault(KEY, false) === true;

  // Drawn here in the text color, like the icons beside it
  var button = $('<a class="button v4c-cozy-toggle" role="button">' +
    '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">' +
    '<path d="M20.5 14.6A9 9 0 0 1 9.4 3.5a9 9 0 1 0 11.1 11.1z" fill="currentColor"/></svg> ' +
    '<span class="button-label">Cozy&nbsp;Mode</span></a>');

  function draw() {
    document.body.classList.toggle("v4c-cozy", on);
    button.toggleClass("selected", on).attr("aria-pressed", String(on));
  }

  button.on("click", function () {
    on = !on;
    setOpt(KEY, on);
    draw();
  });
  draw();

  // The v4c script makes the quick options, which can be after this runs
  var tries = 0;
  (function place() {
    var close = $(".fw-chat-controls > .fw-close");
    if (close.length) button.insertBefore(close.first());
    else if (++tries < 1200) setTimeout(place, 250); // 5 minutes, for slow phones
  })();
})();
