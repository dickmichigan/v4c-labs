/*
 * The labs button in the top bar: a small beaker to the left of the clocks, with an arrow. It opens
 * a menu like Feature Toggles, with only the options that this version of the room adds.
 *
 * The files with those options add them with RoomLabsMenu.add. ORDER below lists them all.
 *
 * The styles are in the LABS MENU section of room.css. To remove the button, delete that section and
 * the line in room.js that loads this file. The options then stay as each viewer last had them.
 */
(function () {
  if (window.RoomLabsMenu) return;

  // The menu's order, by when each option was added, with the oldest at the top. The files can load
  // in any order, so put a new option's key at the end here. One that is missing goes to the bottom.
  var ORDER = [
    "annoyingAlerts",    // Annoying Alerts, alerts.js
    "christmas",         // Christmas Theme, christmas.js
    "tabComplete",       // New Autocomplete, complete.js
    "hideInterruptions", // Hide Connection Interruptions, connection.js
    "textSize",          // Chat Text Size Buttons, text-size.js
    "freep",             // Freep Mode, freep.js
    "compactBar",        // Compact Control Bar, compact-bar.js
    "handsomePlaylist",  // Handsome Playlist, handsome-playlist.js
    "cleanerMenus",      // Cleaner Menus, cleaner-menus.js
    "bettererPolls",     // Betterer Polls, betterer-polls.js
    "claimFlair",        // Claim Flair, claim-flair.js
    "smartUserInfo"      // Smart User Info, users.js
  ];

  var options = {}; // by key: { value, onToggle, item }

  function rank(key) {
    var i = ORDER.indexOf(key);
    return i < 0 ? ORDER.length : i;
  }

  var list = $('<ul class="dropdown-menu dropdown-menu-right">');
  var menu = $('<div id="v4c-labs" class="dropdown">').append(
    '<button type="button" class="dropdown-toggle" data-toggle="dropdown" title="Labs options" aria-label="Labs options" aria-haspopup="true" aria-expanded="false">' +
    '<b class="caret"></b>' +
    '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">' +
    '<path d="M6.5 14h11v4.5a1.5 1.5 0 0 1-1.5 1.5H8a1.5 1.5 0 0 1-1.5-1.5z" fill="#fff"/>' +
    '<path d="M4 3.5h16M6 3.5V18a2.5 2.5 0 0 0 2.5 2.5h7A2.5 2.5 0 0 0 18 18V3.5M14.5 7.5H18M14.5 10.5H18" ' +
    'fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>',
    list);

  function draw(option) {
    option.item.find("i").attr("class", "fa toggle-state fa-toggle-" + (option.value ? "on text-success" : "off"));
    option.item.find("a").attr("aria-checked", String(option.value));
  }

  window.RoomLabsMenu = {
    // Works like the v4c script's addToggleOption: onToggle gets { value: true or false }. Adding a
    // key again replaces what it does.
    add: function (key, label, onToggle, value) {
      var option = options[key];
      if (!option) {
        option = options[key] = { item: $('<li><a href="#" role="menuitemcheckbox"><i></i></a></li>') };
        option.item.find("a").append(document.createTextNode("\u00A0" + label));
        option.item.on("click", function (e) {
          e.preventDefault();
          e.stopPropagation(); // keeps the menu open, as in Feature Toggles
          option.value = !option.value;
          draw(option);
          option.onToggle({ value: option.value });
        });
        option.item.data("rank", rank(key));
        var after = list.children().filter(function () { return $(this).data("rank") > rank(key); }).first();
        if (after.length) option.item.insertBefore(after);
        else option.item.appendTo(list);
      }
      option.onToggle = onToggle;
      option.value = value;
      draw(option);
    }
  };

  // The v4c script adds the clocks once it has loaded, and only for people who are signed in. For
  // guests the button stays at the end of the bar.
  menu.appendTo("#nav-collapsible");
  var tries = 0;
  (function place() {
    var clocks = $("#nav-collapsible").children(".clock");
    // They float to the right, so the last one is the furthest left
    if (clocks.length) menu.insertAfter(clocks.last());
    else if (++tries < 1200) setTimeout(place, 250); // 5 minutes, for slow phones
  })();
})();
