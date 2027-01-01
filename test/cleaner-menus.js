/*
 * Cleaner Menus, an option in the labs menu (labs-menu.js). It starts turned on, and each viewer's
 * choice is saved in their browser. All changes to the room's menus and settings go under it.
 *
 * While it is on:
 *   - Audio & Misc Settings and Hide Options are tabs in Client Settings (settings-tabs.js)
 *   - The Info button is a menu with the links from the second bar, which is gone (info.js)
 * While it is off, the menus are as they were before all of that.
 *
 * Turned off, the page has the class "v4c-old-menus", which the files above go by. They hear about a
 * change from the "v4c-menus-option" event, so the files can load in any order.
 *
 * To remove the option and keep the menus as they are while on, delete the line in room.js that loads
 * this file.
 */
(function () {
  if (window.RoomCleanerMenus) return;
  window.RoomCleanerMenus = true;

  var KEY = CHANNEL.name + "_cleanerMenus";

  function apply(on) {
    document.documentElement.classList.toggle("v4c-old-menus", !on);
    document.dispatchEvent(new Event("v4c-menus-option"));
  }

  var on = getOrDefault(KEY, true) !== false;
  if (!on) apply(on);

  // The menu can still be loading
  var tries = 0;
  (function addOption() {
    if (window.RoomLabsMenu) {
      RoomLabsMenu.add("cleanerMenus", "Cleaner Menus", function (option) {
        on = option.value;
        setOpt(KEY, on);
        apply(on);
      }, on);
    } else if (++tries < 240) {
      setTimeout(addOption, 250);
    }
  })();
})();
