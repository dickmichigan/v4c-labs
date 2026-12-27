/* The labs version of the room, for links with ?labs. The LABS SWITCH (labs/drop-in.js), which is
   pasted at the top of the main room's JavaScript box and is also at the top of test/room.js, runs
   this instead of the room's own script.

   It loads the files in labs/room/, a published copy of test/. Changes to test/ don't reach anyone
   using ?labs until they are copied there. README.md says how. */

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

  /* === STYLES === */
  /* Takes out the CSS from the room's settings and uses the labs file instead */
  var STYLES = SITE + "labs/room/room.css";
  $("#chancss").remove();
  if ($("#chanexternalcss").attr("href") !== STYLES) {
    $("#chanexternalcss").remove();
    $("<link/>", { rel: "stylesheet", href: STYLES, id: "chanexternalcss" })
      .on("load", function () { handleVideoResize(); })
      .appendTo("head");
  }

  /* === THE ROOM ITSELF === */
  window.RoomLabsLoading = true; // lets this one load past the LABS SWITCH in room.js
  $.getScript(SITE + "labs/room/room.js").always(function () { window.RoomLabsLoading = false; });
})();
