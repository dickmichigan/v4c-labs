/*
 * The room's own themes, chosen in Options > General.
 *
 * The theme part of that window is two cards, and only one of them is in use at a time:
 * - Legacy Themes holds CyTube's Theme and Layout lists and the v4c script's classic theme.
 * - Themes lists this room's own themes, and which side the video is on.
 *
 * CyTube saves one theme and layout for every room the viewer opens. The choices in the Themes
 * card are saved separately, for this room only, and the legacy ones stay as they were. Other
 * rooms never hear of them.
 *
 * Anyone who hasn't chosen gets DEFAULT, with the video on the left.
 *
 * Pregorian is how v4c looks where there is room for two columns, and the same as Gregorian on
 * phones and other narrow windows. Dark Room Theme in Feature Toggles works with it. Until someone
 * uses that switch in this room, it starts as they have it in other rooms, and on on phones.
 *
 * Gregorian is shelved: nobody can choose it, and anyone who had it gets DEFAULT. To bring it back,
 * delete "shelved: true" below and turn the THEME EDITOR line in room.js back on. The editor
 * (editor.js) only changes Gregorian. It adds its saved profiles to the list, and uses
 * window.RoomThemes. Gregorian is always dark.
 *
 * Every theme here is built on Slate and the Fluid layout. To add one, add it to THEMES.
 *
 * To remove all this, delete the line in room.js that loads this file. Everyone who chose a new
 * theme goes back to the legacy one they had before.
 */
(function () {
  if (window.RoomThemes) return;
  window.RoomThemes = {}; // filled in at the end

  // wide and narrow are the classes that a theme puts on the body, styled by room.css. narrow is for
  // windows where CyTube stacks the columns. darkOption is for themes that work with the v4c script's
  // Dark Room Theme on and off. The others always have it on.
  var THEMES = {
    // v4c-no-profile keeps the editor's changes to Gregorian out of this one
    pregorian: { label: "Pregorian", wide: ["v4c-pregorian"], narrow: ["v4c-gregorian", "v4c-no-profile"], darkOption: true },
    gregorian: { label: "Gregorian", wide: ["v4c-gregorian"], narrow: ["v4c-gregorian"], shelved: true }
  };

  var DEFAULT = "pregorian"; // "" would be the legacy themes. room.js has this name too
  var THEME_KEY = CHANNEL.name + "_theme"; // a name from THEMES, or "" for the legacy ones
  var SIDE_KEY = CHANNEL.name + "_videoSide";
  var DARK_KEY = CHANNEL.name + "_dark"; // true or false once someone uses the switch in this room
  var SLATE = "/css/themes/slate.css";

  // Left over from the Roundslop option, whose look is now part of Gregorian
  try { localStorage.removeItem(CHANNEL.name + "_roundslop"); } catch (e) {}

  var html = document.documentElement;
  var body = document.body;

  function known(name) {
    return Object.prototype.hasOwnProperty.call(THEMES, name) && !THEMES[name].shelved ? name : "";
  }
  var chosen = getOrDefault(THEME_KEY, DEFAULT); // DEFAULT is for anyone who hasn't chosen
  if (chosen && !known(chosen)) { // a shelved theme
    chosen = DEFAULT;
    setOpt(THEME_KEY, chosen);
  }
  var current = known(chosen);
  var side = getOrDefault(SIDE_KEY, "left") === "right" ? "right" : "left";

  // The legacy choices, which are for all rooms
  function savedTheme() { return getOrDefault("theme", DEFAULT_THEME); }
  function savedLayout() { return getOrDefault("layout", "fluid"); }

  // What CyTube works with on this page while a new theme is in use
  function useOwn() {
    USEROPTS.theme = SLATE;
    USEROPTS.layout = side === "left" ? "synchtube-fluid" : "fluid";
  }

  /* --- The look --- */

  var wide = window.matchMedia("(min-width: 992px)"); // CyTube stacks the columns below this
  var dark = getOrDefault(DARK_KEY, null);

  function setClass(el, name, on) { // only when it changes, because the observer below watches them
    if (el.classList.contains(name) !== on) el.classList.toggle(name, on);
  }
  function isDark() {
    if (!THEMES[current].darkOption) return true;
    if (dark !== null) return dark;
    return !wide.matches || getOrDefault("useLightsOut", false) === true; // the choice for all rooms
  }

  // Every class that any theme here uses, and whether the one in use has it now
  var v4cLook = false;
  function setBodyClasses() {
    var on = current ? THEMES[current][wide.matches ? "wide" : "narrow"] : [];
    // Chat times start as clocks (CHAT CLOCKS in room.js), except in Pregorian, which starts with
    // text as v4c does. After that, clicking one switches them all in every theme.
    if (v4cLook !== (on.indexOf("v4c-pregorian") >= 0)) {
      v4cLook = !v4cLook;
      setClass(body, "v4c-chat-clocks", !v4cLook);
    }
    Object.keys(THEMES).forEach(function (name) {
      THEMES[name].wide.concat(THEMES[name].narrow).forEach(function (each) {
        setClass(body, each, on.indexOf(each) >= 0);
      });
    });
  }

  // Dark Room Theme and the classic theme set their own classes, some of them after this file has
  // run. This puts the theme's back.
  function hold() {
    if (!current) return;
    setClass(html, "lightsout", isDark());
    setBodyClasses();
    if (body.classList.contains("classicv4c")) {
      body.classList.remove("classicv4c");
      applyOpts();
    }
  }
  var classes = new MutationObserver(hold);
  classes.observe(html, { attributes: true, attributeFilter: ["class"] });
  classes.observe(body, { attributes: true, attributeFilter: ["class"] });

  function draw(old) {
    if (current) {
      hold();
    } else if (old) { // back to what Dark Room Theme says
      setBodyClasses();
      html.classList.toggle("lightsout", window.LIGHTSOUT === true && savedTheme() === SLATE);
    }
    setClass(body, "v4c-always-dark", !!current && !THEMES[current].darkOption);
    // Only Pregorian has the arrow that brings a hidden user list back
    var list = document.getElementById("userlist");
    if (list && list.style.display === "none" && !body.classList.contains("v4c-pregorian")) toggleUserlist();
    showSwitch();
    if (SCROLLCHAT) scrollChat(); // lines can wrap differently
  }
  wide.addEventListener("change", function () { if (current) draw(current); });

  // Dark Room Theme in the Feature Toggles menu. With Pregorian it is saved for this room only, and
  // works whichever legacy theme someone has. room.css hides it while the body has v4c-always-dark.
  // The v4c script, which makes that menu, can still be loading.
  var menu = null;
  function showSwitch() {
    if (!menu) return;
    var on = current ? isDark() : window.LIGHTSOUT === true;
    menu.setToggleOption("lightsOut", on, false); // false only changes how the switch looks
  }
  var tries = 0;
  (function findOption() {
    var found = window.v4cScript && v4cScript.chatOptions;
    var option = found && found.options && found.options.lightsOut;
    if (!option) {
      if (++tries < 1200) setTimeout(findOption, 250); // 5 minutes, for slow phones
      return;
    }
    menu = found;
    option.element.addClass("v4c-legacy-option");
    var siteToggle = option.onToggle;
    option.onToggle = function (e) {
      if (!current || !THEMES[current].darkOption) return siteToggle.apply(this, arguments);
      dark = !!e.value;
      setOpt(DARK_KEY, dark);
      hold();
    };
    showSwitch();
  })();

  /* --- The two cards --- */

  var themes = $("#us-theme");
  var layouts = $("#us-layout");

  function makeCard(value, label) {
    var radio = $('<input type="radio" name="v4c-theme-kind">').val(value);
    var card = $('<div class="v4c-theme-card clearfix">').attr("id", "v4c-themes-" + value)
      .append($('<label class="v4c-theme-kind">').append(radio, document.createTextNode(" " + label)));
    // Using anything in a card also ticks it
    card.on("click change", function () { tick(value); });
    return card;
  }
  function tick(value) {
    $(".v4c-theme-card").each(function () {
      var chosen = this.id === "v4c-themes-" + value;
      $(this).toggleClass("v4c-chosen", chosen).find("[name=v4c-theme-kind]").prop("checked", chosen);
    });
  }
  function ticked() { return $("[name=v4c-theme-kind]:checked").val(); }

  var legacy = makeCard("legacy", "Legacy Themes");
  var own = makeCard("new", "Themes");

  // The lists, and CyTube's note about layouts under them
  var firstRow = themes.closest(".form-group");
  legacy.insertBefore(firstRow);
  legacy.append(firstRow, firstRow.nextUntil(":has(#us-no-channelcss)"));
  own.insertAfter(legacy);

  function row(label, id, field) {
    return $('<div class="form-group">').append(
      $('<label class="control-label col-sm-4">').attr("for", id).text(label),
      $('<div class="col-sm-8">').append(field));
  }
  var names = $('<select class="form-control" id="v4c-theme">');
  // The editor's profiles are variants of Gregorian, listed as "gregorian:" and their id
  function fillNames() {
    var profiles = RoomThemes.profiles;
    names.empty();
    Object.keys(THEMES).filter(known).forEach(function (name) {
      $("<option>").val(name).text(THEMES[name].label).appendTo(names);
    });
    var saved = profiles ? profiles.list() : [];
    if (saved.length) {
      $('<optgroup label="Your profiles">').append(saved.map(function (profile) {
        return $("<option>").val("gregorian:" + profile.id).text(profile.name)[0];
      })).appendTo(names);
    }
    var id = current === "gregorian" && profiles && profiles.chosen();
    names.val((current || Object.keys(THEMES)[0]) + (id ? ":" + id : ""));
  }
  var sides = $('<select class="form-control" id="v4c-video-side">' +
    '<option value="left">Left</option><option value="right">Right</option></select>');
  own.append(row("Theme", "v4c-theme", names), row("Video side", "v4c-video-side", sides));

  /* --- CyTube's own functions --- */

  var siteShow = window.showUserOptions;
  window.showUserOptions = function () {
    // The v4c script adds its classic theme to the window once it has loaded
    var classic = $("#us-use-old-v4c").closest(".form-group");
    if (classic.length && !legacy.has(classic[0]).length) legacy.append(classic, classic.nextUntil(".clear"));

    siteShow();
    themes.val(savedTheme());
    layouts.val(savedLayout());
    fillNames();
    sides.val(side);
    tick(current ? "new" : "legacy");
  };

  var siteSave = window.saveUserOptions;
  window.saveUserOptions = function () {
    var old = current;
    var picked = String(names.val()).split(":"); // the theme, and a profile's id if it is one
    current = ticked() === "new" ? known(picked[0]) : "";
    if (current) {
      side = sides.val();
      setOpt(SIDE_KEY, side);
      // CyTube saves whatever its lists show, for all rooms
      themes.val(savedTheme());
      layouts.val(savedLayout());
    }
    setOpt(THEME_KEY, current);
    // CyTube doesn't undo the flipped layout when going from it to Fluid
    if (old && !current) compactLayout();
    siteSave();
    draw(old);
    var profiles = RoomThemes.profiles; // a legacy theme leaves the chosen profile as it was
    if (profiles) profiles.choose(current === "gregorian" ? picked[1] || "" : profiles.chosen());
  };

  var siteStore = window.storeOpts;
  window.storeOpts = function () {
    if (!current) return siteStore();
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
    if (current) {
      useOwn();
      if (side === "right" && body.classList.contains("synchtube")) compactLayout();
    }
    siteApply();
  };

  RoomThemes.current = function () { return current; };
  RoomThemes.label = function () { return current ? THEMES[current].label : ""; };
  // Switches to one of THEMES without the Options window
  RoomThemes.use = function (name) {
    var old = current;
    current = known(name) || current;
    if (current === old) return;
    setOpt(THEME_KEY, current);
    applyOpts();
    handleVideoResize();
    draw(old);
  };

  if (current) {
    applyOpts();
    handleVideoResize();
  }
  draw("");
})();
