/*
 * Betterer Polls, an option in the labs menu (labs-menu.js). It starts turned on, and each viewer's
 * choice is saved in their browser. All changes to polls go under it.
 *
 * While it is on:
 *   - old polls are under the Poll History bar, with Copy buttons (poll-history.js)
 *   - the box for making a poll has an image button and a list of timeouts (new-poll.js)
 *   - polls have even spacing, with outlined buttons at the top right and the label in the corner, and
 *     stay see-through under the mouse (POLL SPACING, MODERATOR POLL BUTTONS and POLL BANNER in room.css)
 * While it is off, polls are as they were before all of that. The browser still helps to save closed
 * polls for the others. The banner's fade and the notices in chat (alerts.js) don't go by this option.
 *
 * Turned off, the page has the class "v4c-old-polls", which room.css and the two files above go by.
 * They hear about a change from the "v4c-polls-option" event, so the files can load in any order.
 *
 * To remove the option and keep the polls as they are while on, delete the line in room.js that loads
 * this file.
 */
(function () {
  if (window.RoomBettererPolls) return;
  window.RoomBettererPolls = true;

  var KEY = CHANNEL.name + "_bettererPolls";

  function apply(on) {
    document.documentElement.classList.toggle("v4c-old-polls", !on);
    document.dispatchEvent(new Event("v4c-polls-option"));
  }

  var on = getOrDefault(KEY, true) !== false;
  if (!on) apply(on);

  // The menu can still be loading
  var tries = 0;
  (function addOption() {
    if (window.RoomLabsMenu) {
      RoomLabsMenu.add("bettererPolls", "Betterer Polls", function (option) {
        on = option.value;
        setOpt(KEY, on);
        apply(on);
      }, on);
    } else if (++tries < 240) {
      setTimeout(addOption, 250);
    }
  })();
})();
