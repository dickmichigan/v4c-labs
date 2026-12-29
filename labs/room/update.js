/*
 * Shows when a newer version of the room is ready. The beaker (labs-menu.js) turns purple with a
 * small refresh icon, and its menu gets "Refresh and Update" at the top. The first time, the beaker
 * also pulses twice, and a green glare runs up it with each pulse.
 *
 * Nobody has to mark a new version. Every minute, this asks the site when it was last published.
 * Only if that has changed does it download the room's files again and compare them with the ones
 * from when the page was opened. So publishing something that this page doesn't use shows nothing,
 * and undoing an update takes the purple away again. The test room and ?labs only look at their own
 * files, because publish.sh changes FILES in the copy that ?labs uses.
 *
 * The styles are in the ROOM UPDATES section of room.css. To remove this, delete that section and
 * the line in room.js that loads this file.
 */
(function () {
  if (window.RoomUpdate) return;
  window.RoomUpdate = true;
  if (!window.fetch) return;

  var FILES = "https://dickmichigan.github.io/v4c-labs/labs/room/";
  var EVERY = 60000; // ms between checks
  var MAX_WAIT = 3000; // ms to wait for the new styles before refreshing anyway

  var opened = null; // the files when the page was opened: { name: text }
  var published = null; // when the site was last published, as of the last finished check
  var checking = false;
  var lastCheck = 0;
  var pulsed = false; // only the first update that this page finds pulses

  function get(name, method) {
    // The added time skips copies saved by the browser, the same way CyTube loads the scripts
    // It waits for the page's own downloads, so that it doesn't slow down opening the room
    return fetch(FILES + name + "?_=" + Date.now(), { method: method || "GET", cache: "no-store", priority: "low" });
  }

  // Resolves to { text, time }. A file that has been deleted counts as empty.
  function read(name) {
    return get(name).then(function (response) {
      if (response.status === 404) return { text: "", time: null };
      if (!response.ok) throw new Error(name + ": " + response.status);
      return response.text().then(function (text) {
        return { text: text, time: response.headers.get("Last-Modified") };
      });
    });
  }

  function readAll(names) {
    return Promise.all(names.map(read)).then(function (files) {
      var all = { text: {}, times: [] };
      files.forEach(function (file, i) {
        all.text[names[i]] = file.text;
        if (file.time) all.times.push(file.time);
      });
      return all;
    });
  }

  // The files that room.js loads, without the ones that are turned off with two slashes
  function filesIn(script) {
    var names = [];
    var line = /^[ \t]*\$\.getScript\('([^']+)'/gm;
    var match;
    while ((match = line.exec(script))) {
      if (match[1].indexOf(FILES) === 0) names.push(match[1].slice(FILES.length));
    }
    return names;
  }

  function remember() {
    return read("room.js").then(function (room) {
      return readAll(["room.css"].concat(filesIn(room.text))).then(function (all) {
        all.text["room.js"] = room.text;
        opened = all.text;
        published = room.time;
      });
    });
  }

  function compare() {
    return get("room.js", "HEAD").then(function (response) {
      var time = response.headers.get("Last-Modified");
      if (!response.ok || !time || time === published) return;
      return readAll(Object.keys(opened)).then(function (all) {
        show(Object.keys(opened).some(function (name) { return all.text[name] !== opened[name]; }));
        // For a moment after publishing, some files can still be the old ones. Then look again.
        if (all.times.every(function (t) { return t === time; })) published = time;
      });
    });
  }

  function check() {
    if (checking) return;
    checking = true;
    lastCheck = Date.now();
    (opened ? compare() : remember()).catch(function (e) {
      console.warn("Could not check for a room update", e); // tries again at the next check
    }).then(function () { checking = false; });
  }

  /* The beaker and the menu */

  var ARROWS = '<path d="M20 5v5h-5M4 19v-5h5M5.6 9a7 7 0 0 1 11.6-2.6L20 10M4 14l2.8 3.6A7 7 0 0 0 18.4 15" ' +
    'fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
  // Drawn twice, so that the first one makes a gap between the icon and the beaker
  var badge = $('<svg class="v4c-update-badge" viewBox="0 0 24 24" width="10" height="10" aria-hidden="true">' +
    ARROWS + ARROWS + '</svg>');
  // A thin green band across the beaker, which only shows inside its outline
  var glare = $('<svg viewBox="0 0 24 24"><g class="v4c-update-glare" mask="url(#v4c-update-beaker)">' +
    '<mask id="v4c-update-beaker" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">' +
    '<path d="M4 3.5h16M6 3.5V18a2.5 2.5 0 0 0 2.5 2.5h7A2.5 2.5 0 0 0 18 18V3.5" fill="white" stroke="white" ' +
    'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></mask>' +
    '<linearGradient id="v4c-update-green" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#00c838" stop-opacity="0"/>' +
    '<stop offset="0.5" stop-color="#00c838"/><stop offset="1" stop-color="#00c838" stop-opacity="0"/></linearGradient>' +
    '<g><rect x="-6" y="9" width="36" height="6" transform="rotate(45 12 12)" fill="url(#v4c-update-green)"/></g>' +
    '</g></svg>').children();
  var item = $('<li class="v4c-update"><a href="#" role="menuitem"><i class="fa fa-refresh"></i>' +
    '\u00A0Refresh and Update</a></li>');

  item.on("click", function (e) {
    e.preventDefault();
    e.stopPropagation(); // keeps the menu open until the page refreshes
    if (item.hasClass("v4c-updating")) return;
    item.addClass("v4c-updating").find("i").addClass("fa-spin");
    var done = false;
    function refresh() {
      if (done) return;
      done = true;
      location.reload();
    }
    // The browser can reuse a room.css from up to 10 minutes ago, so this replaces its saved copy.
    // The scripts are always downloaded again.
    fetch(FILES + "room.css", { cache: "reload" }).then(function (r) { return r.text(); }).then(refresh, refresh);
    setTimeout(refresh, MAX_WAIT);
  });

  function show(ready) {
    var menu = $("#v4c-labs");
    if (!menu.length) throw new Error("The labs button isn't there yet");
    var label = ready ? "Labs options, update ready" : "Labs options";
    menu.toggleClass("v4c-update-ready", ready)
      .children("button").attr({ title: label, "aria-label": label });
    if (ready) {
      badge.appendTo(menu.children("button"));
      item.prependTo(menu.children(".dropdown-menu"));
      if (!pulsed) {
        pulsed = true;
        glare.appendTo(menu.find("button > svg").not(badge));
        menu.addClass("v4c-update-pulse");
        // Taken off afterwards, or it would play again each time the phone menu opens
        badge.one("animationend", function () {
          menu.removeClass("v4c-update-pulse");
          glare.remove();
        });
      }
    } else {
      badge.detach();
      item.detach();
    }
  }

  // Not while the tab is in the background. It checks as soon as someone comes back to it.
  setInterval(function () { if (!document.hidden) check(); }, EVERY);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && Date.now() - lastCheck >= EVERY) check();
  });
  check();
})();
