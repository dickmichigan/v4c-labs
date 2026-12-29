/*
 * Compact Control Bar, an option in the labs menu (labs-menu.js). It starts turned on.
 *
 * It is the row of buttons under the video, on desktop only. While it is on:
 *   - the box that removes the video is to the left of the eye, and both are lit while in use (curtain.js)
 *   - the mute button with the volume (mute.js) is to the right of the eye, followed by a plain - and +
 *   - the playlist links button is in the row on the left, after Manage playlists
 *   - there is no fullscreen button, and the icons are closer together
 * While it is off, the row is the v4c script's own: the eye, the volume buttons with the number between
 * them, reload, fullscreen, playlist links and Hide Vid. Switching brings back a hidden video. The sound
 * stays as it is. If it was off, a click on the number turns it on.
 *
 * Phones, and windows as narrow as one, always have the same row, whatever the option says.
 *
 * This puts the buttons in their places. For the rest, the page has the class "v4c-classic-bar"
 * while the older row shows, which the HIDE AND REMOVE VIDEO, MUTE BUTTON and
 * COMPACT CONTROL BAR sections of room.css use.
 *
 * To remove the option and keep the compact row, make "on" always true and take out addOption. To go
 * back to the older row, see the MUTE BUTTON and COMPACT CONTROL BAR sections of room.js.
 */
(function () {
  if (window.RoomCompactBar) return;

  var KEY = CHANNEL.name + "_compactBar";
  var on = getOrDefault(KEY, true) !== false;
  var phone = window.matchMedia("(max-width: 767px)"); // the same width as in room.css
  var icons = {}; // the v4c script's own, by button

  function sign(path) {
    return '<svg viewBox="0 0 10 10" width="10" height="10" fill="none" stroke="currentColor" ' +
      'stroke-width="1.3" stroke-linecap="round" aria-hidden="true"><path d="' + path + '"/></svg>';
  }

  function setIcon(button, compact, path) {
    if (!button.length) return;
    var id = button[0].id;
    if (!(id in icons)) icons[id] = button.html();
    button.html(compact ? sign(path) : icons[id]);
  }

  function arrange() {
    var compact = on || phone.matches;
    document.documentElement.classList.toggle("v4c-classic-bar", !compact);
    $("#getplaylist").insertAfter(compact ? "#showplaylistmanager" : "#fullscreenbtn");

    if (window.RoomCurtain) RoomCurtain.setClassic(!compact); // curtain.js also calls this again

    var mute = $("#v4c-mute"); // mute.js calls this again once it is there
    if (!mute.length) return;
    var down = $("#volumeButtonDown");
    var up = $("#volumeButtonUp");
    setIcon(down, compact, "M2 5h6");
    setIcon(up, compact, "M1 5h8M5 1v8");
    // In the compact row, the v4c script's number is hidden, and its place doesn't matter
    mute.after(down, $("#volumeButtonIndicator"), up);
  }

  window.RoomCompactBar = { arrange: arrange };
  arrange();
  if (phone.addEventListener) phone.addEventListener("change", arrange);
  else phone.addListener(arrange); // older Safari

  // The menu can still be loading
  var tries = 0;
  (function addOption() {
    if (window.RoomLabsMenu) {
      RoomLabsMenu.add("compactBar", "Compact Control Bar", function (option) {
        on = option.value;
        setOpt(KEY, on);
        arrange();
      }, on);
    } else if (++tries < 240) {
      setTimeout(addOption, 250);
    }
  })();
})();
