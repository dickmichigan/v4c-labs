/*
 * Handsome Playlist, an option in the labs menu (labs-menu.js). It starts turned on, and each viewer's
 * choice is saved in their browser.
 *
 * While it is on:
 *   - the playlist on desktop looks like the one on phones, with fainter lines, thin rows while the
 *     buttons are hidden, and fainter purple on the viewer's own videos (room.css)
 *   - the time till a video plays is beside the name, and a click on a name highlights everything from
 *     that person (playlist-names.js)
 *   - dragging has a green line where the video would land (playlist-drag.js)
 *   - a click on a video's number, or holding it on phones, lets you type where to move it
 *     (playlist-number.js)
 *   - on desktop it is as tall as the page, with + 10, - 10 and Reset under it (playlist-height.js)
 * While it is off, the playlist is as it was before all of that, on desktop and phones.
 *
 * Turned off, the page has the class "v4c-old-playlist", which room.css and those files go by.
 * They hear about a change from the "v4c-playlist-option" event, so the files can load in any order.
 *
 * To remove the option and keep the playlist as it is while on, delete the line in room.js that loads
 * this file.
 */
(function () {
  if (window.RoomHandsomePlaylist) return;
  window.RoomHandsomePlaylist = true;

  var KEY = CHANNEL.name + "_handsomePlaylist";

  function apply(on) {
    document.documentElement.classList.toggle("v4c-old-playlist", !on);
    document.dispatchEvent(new Event("v4c-playlist-option"));
  }

  var on = getOrDefault(KEY, true) !== false;
  if (!on) apply(on);

  // The menu can still be loading
  var tries = 0;
  (function addOption() {
    if (window.RoomLabsMenu) {
      RoomLabsMenu.add("handsomePlaylist", "Handsome Playlist", function (option) {
        on = option.value;
        setOpt(KEY, on);
        apply(on);
      }, on);
    } else if (++tries < 240) {
      setTimeout(addOption, 250);
    }
  })();
})();
