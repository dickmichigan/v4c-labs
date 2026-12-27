/*
 * Gregorian, a theme in Options > General > Theme.
 *
 * It is the Slate theme and the Synchtube + Fluid layout, with the looks of Dark Room Theme and
 * Roundslop built in. Those two options are hidden from Feature Toggles while it is chosen.
 *
 * CyTube saves one theme and layout for every room the viewer opens. So the choice of Gregorian
 * is saved separately, for this room only, and the saved theme and layout stay as they were.
 * Other rooms never hear of it.
 *
 * The look comes from html.lightsout in the v4c script's styles and the ROUNDSLOP section of
 * room.css. While the theme is on, the body also has the v4c-gregorian class, for styles that
 * belong to Gregorian alone.
 *
 * To remove it, delete the line in room.js that loads this file. Everyone who chose it goes back
 * to the theme and layout they had before.
 */
(function () {
  if (window.RoomGregorian) return;
  window.RoomGregorian = true;

  var KEY = CHANNEL.name + "_gregorian";
  var NAME = "gregorian"; // its value in the Theme list
  var SLATE = "/css/themes/slate.css";
  var LAYOUT = "synchtube-fluid";
  var on = getOrDefault(KEY, false) === true;

  var html = document.documentElement;
  var body = document.body;
  var themes = $("#us-theme");
  var layouts = $("#us-layout");

  // What the viewer has saved for all rooms
  function savedTheme() { return getOrDefault("theme", DEFAULT_THEME); }
  function savedLayout() { return getOrDefault("layout", "fluid"); }

  function useOwn() {
    USEROPTS.theme = SLATE;
    USEROPTS.layout = LAYOUT;
  }

  /* --- The look --- */

  // Dark Room Theme, Roundslop and the v4c script's classic theme each set their own classes,
  // some of them after this file has run. This puts Gregorian's back.
  function hold() {
    if (!on) return;
    if (!html.classList.contains("lightsout")) html.classList.add("lightsout");
    if (!body.classList.contains("v4c-roundslop")) body.classList.add("v4c-roundslop");
    if (body.classList.contains("classicv4c")) {
      body.classList.remove("classicv4c");
      fluidLayout();
    }
  }
  var classes = new MutationObserver(hold);
  classes.observe(html, { attributes: true, attributeFilter: ["class"] });
  classes.observe(body, { attributes: true, attributeFilter: ["class"] });

  function draw() {
    body.classList.toggle("v4c-gregorian", on);
    if (on) {
      hold();
    } else {
      html.classList.toggle("lightsout", window.LIGHTSOUT === true && savedTheme() === SLATE);
      body.classList.toggle("v4c-roundslop", getOrDefault(CHANNEL.name + "_roundslop", false) === true);
    }
    showOptions();
  }

  // The v4c script, which makes the menu, can still be loading
  var tries = 0;
  function showOptions() {
    var options = window.v4cScript && v4cScript.chatOptions && v4cScript.chatOptions.options;
    var both = options && options.lightsOut && options.roundslop;
    ["lightsOut", "roundslop"].forEach(function (name) {
      if (options && options[name]) options[name].element.toggle(!on);
    });
    if (!both && ++tries < 240) setTimeout(showOptions, 250);
  }

  /* --- The Options window --- */

  $("<option>").val(NAME).text("Gregorian").appendTo(themes);

  // Gregorian has its own layout, so the list shows that one and can't be changed
  var otherLayout = null;
  function matchLayout() {
    var chosen = themes.val() === NAME;
    if (chosen && otherLayout === null) {
      otherLayout = layouts.val();
      layouts.val(LAYOUT);
    } else if (!chosen && otherLayout !== null) {
      layouts.val(otherLayout);
      otherLayout = null;
    }
    layouts.prop("disabled", chosen);
  }
  themes.on("change", matchLayout);

  var siteShow = window.showUserOptions;
  window.showUserOptions = function () {
    siteShow();
    otherLayout = null;
    layouts.val(savedLayout());
    themes.val(on ? NAME : savedTheme());
    matchLayout();
  };

  var siteSave = window.saveUserOptions;
  window.saveUserOptions = function () {
    var was = on;
    on = themes.val() === NAME;
    if (on) { // CyTube saves whatever the lists show, for all rooms
      themes.val(savedTheme());
      layouts.val(savedLayout());
    }
    setOpt(KEY, on);
    // CyTube doesn't undo the flipped layout when going from it to Fluid
    if (was && !on) compactLayout();
    siteSave();
    if (was !== on) draw();
  };

  var siteStore = window.storeOpts;
  window.storeOpts = function () {
    if (!on) return siteStore();
    USEROPTS.theme = savedTheme();
    USEROPTS.layout = savedLayout();
    try {
      siteStore();
    } finally {
      useOwn();
    }
  };

  var siteApply = window.applyOpts;
  window.applyOpts = function () {
    if (on) useOwn();
    siteApply();
  };

  if (on) {
    applyOpts();
    handleVideoResize();
  }
  draw();
})();
