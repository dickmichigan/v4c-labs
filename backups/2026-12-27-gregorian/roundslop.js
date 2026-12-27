/*
 * Roundslop, an experimental option in the Feature Toggles menu. It starts turned off.
 *
 * While it is on, the room's big boxes get slightly rounded corners, and the buttons in the
 * rows under the video and chat get faint lines between them. This file only adds the option
 * and the v4c-roundslop class on the body. The look itself is in the ROUNDSLOP section of
 * room.css. The choice is saved in the viewer's browser.
 *
 * To remove it, delete the line in room.js that loads this file.
 */
(function () {
  if (window.RoomRoundslop) return;
  window.RoomRoundslop = true;

  var KEY = CHANNEL.name + "_roundslop";
  var on = getOrDefault(KEY, false) === true;

  function draw() { document.body.classList.toggle("v4c-roundslop", on); }

  function set(value) {
    if (value === on) return;
    on = value;
    setOpt(KEY, on);
    draw();
  }

  // The v4c script, which makes the menu, can still be loading
  var tries = 0;
  function addOption() {
    if (window.v4cScript && v4cScript.chatOptions) {
      v4cScript.chatOptions.addToggleOption("roundslop", "Roundslop",
        function (option) { set(option.value); }, on);
    } else if (++tries < 240) {
      setTimeout(addOption, 250);
    }
  }

  draw();
  addOption();
})();
