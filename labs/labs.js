/* The labs version of the room, for links ending in ?labs. The LABS SWITCH at the top of
   test/room.js runs this instead of the rest of that file. For now it is the normal test
   room plus the LABS label. */

(function () {
  var SITE = "https://dickmichigan.github.io/v4c-labs/";

  /* === SEPARATE SETTINGS === */
  /* The room's scripts save layout choices, bells and so on in the browser under names that
     start with the room's name. This gives those names a "labs_" prefix, so nothing changed
     here shows up on the normal link. CyTube's own options are shared by all rooms and are
     left alone. This has to run before the room's scripts. */
  var ROOM = CHANNEL.name + "_";
  ["getItem", "setItem", "removeItem"].forEach(function (method) {
    var original = Storage.prototype[method];
    Storage.prototype[method] = function (key) {
      var args = Array.prototype.slice.call(arguments);
      if (this === window.localStorage && String(key).indexOf(ROOM) === 0) args[0] = "labs_" + key;
      return original.apply(this, args);
    };
  });

  /* === LABS LABEL === */
  $("<link/>", { rel: "stylesheet", href: SITE + "labs/labs.css?_=" + Date.now() }).appendTo("head");

  /* === THE ROOM ITSELF === */
  $.getScript(SITE + "test/room.js");
})();
