/*
 * Christmas Theme, an option in the Feature Toggles menu. It starts turned on.
 *
 * While it is on, the room has the string of lights at the top, falling snow behind the page
 * and in the chat box, and a black background. From December 24 to 26 the v4c script also puts
 * Santa hats on emotes, which only happens here while the option is on.
 *
 * The look is in the CHRISTMAS section of room.css, and applies while the body has the
 * christmas class. The choice is saved in the viewer's browser.
 *
 * To have it off for everyone who hasn't chosen, such as after the holidays, set START_ON to false.
 * To remove it, delete the line in room.js that loads this file.
 */
(function () {
  if (window.RoomChristmas) return;
  window.RoomChristmas = true;

  var START_ON = true;
  var KEY = CHANNEL.name + "_christmas";
  var on = getOrDefault(KEY, START_ON) === true;

  var snow = document.createElement("div");
  snow.id = "xmas_bg";

  function draw() {
    document.body.classList.toggle("christmas", on);
    if (on) $("#wrap").prepend(snow);
    else snow.remove();
  }

  function set(value) {
    if (value === on) return;
    on = value;
    setOpt(KEY, on);
    draw();
  }

  // The v4c script's clock keeps setting XMAS from the date, and its emotes read it for the hats
  var hatDay = window.XMAS === true;
  Object.defineProperty(window, "XMAS", {
    configurable: true,
    get: function () { return on && hatDay; },
    set: function (value) { hatDay = value; }
  });

  // The v4c script, which makes the menu, can still be loading
  var tries = 0;
  function addOption() {
    if (window.v4cScript && v4cScript.chatOptions) {
      v4cScript.chatOptions.addToggleOption("christmas", "Christmas Theme",
        function (option) { set(option.value); }, on);
    } else if (++tries < 240) {
      setTimeout(addOption, 250);
    }
  }

  draw();
  addOption();
})();
