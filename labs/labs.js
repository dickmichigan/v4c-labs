/* The labs version of the room, for links ending in ?labs. The LABS SWITCH at the top of
   test/room.js runs this instead of the rest of that file. For now it is the normal test
   room plus the LABS label. */

(function () {
  var SITE = "https://dickmichigan.github.io/v4c-labs/";

  /* === SEPARATE SETTINGS === */
  /* The room's scripts save layout choices, bells and so on in the browser under names that
     start with the room's name. This gives those names a "labs_" prefix, so nothing changed
     here shows up on the normal link. CyTube's own options are shared by all rooms and are
     left alone. The v4c script uses both localStorage.getItem(name) and localStorage[name], so
     this stands in for the whole of localStorage. It has to run before the room's scripts. */
  var ROOM = CHANNEL.name + "_";
  function labsName(name) {
    return typeof name === "string" && name.indexOf(ROOM) === 0 ? "labs_" + name : name;
  }
  var storage = new Proxy(window.localStorage, {
    get: function (real, name) {
      var value = real[labsName(name)];
      if (typeof value !== "function") return value;
      return function () { // getItem, setItem, removeItem and so on
        var args = Array.prototype.slice.call(arguments);
        if (args.length) args[0] = labsName(args[0]);
        return value.apply(real, args);
      };
    },
    set: function (real, name, value) { real[labsName(name)] = value; return true; },
    has: function (real, name) { return labsName(name) in real; },
    deleteProperty: function (real, name) { delete real[labsName(name)]; return true; }
  });
  Object.defineProperty(window, "localStorage", { configurable: true, get: function () { return storage; } });

  /* === LABS LABEL === */
  $("<link/>", { rel: "stylesheet", href: SITE + "labs/labs.css?_=" + Date.now() }).appendTo("head");

  /* === THE ROOM ITSELF === */
  $.getScript(SITE + "test/room.js");
})();
