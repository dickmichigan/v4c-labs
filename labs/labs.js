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

  /* === LABS BEAKER === */
  /* A small beaker in the top bar, to the left of the clocks, that marks the labs version. The
     styles are in labs.css. */
  $("<link/>", { rel: "stylesheet", href: SITE + "labs/labs.css?_=" + Date.now() }).appendTo("head");
  var beaker = $('<span id="v4c-labs-beaker" role="img" title="Labs version" aria-label="Labs version">' +
    '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">' +
    '<path d="M6.5 14h11v4.5a1.5 1.5 0 0 1-1.5 1.5H8a1.5 1.5 0 0 1-1.5-1.5z" fill="#fff"/>' +
    '<path d="M4 3.5h16M6 3.5V18a2.5 2.5 0 0 0 2.5 2.5h7A2.5 2.5 0 0 0 18 18V3.5M14.5 7.5H18M14.5 10.5H18" ' +
    'fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>');

  // The v4c script adds the clocks once it has loaded, and only for people who are signed in. For
  // guests the beaker stays at the end of the bar.
  beaker.appendTo("#nav-collapsible");
  var tries = 0;
  (function place() {
    var clocks = $("#nav-collapsible").children(".clock");
    // They float to the right, so the last one is the furthest left
    if (clocks.length) beaker.insertAfter(clocks.last());
    else if (++tries < 1200) setTimeout(place, 250); // 5 minutes, for slow phones
  })();

  /* === THE ROOM ITSELF === */
  window.RoomLabsLoading = true; // lets this one load past the LABS SWITCH in room.js
  $.getScript(SITE + "labs/room/room.js").always(function () { window.RoomLabsLoading = false; });
})();
