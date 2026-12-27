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
 * The theme editor (editor.js) adds its saved profiles to the list, and uses window.RoomThemes.
 *
 * Every theme here is built on Slate and the Fluid layout. To add one, add it to THEMES.
 *
 * To remove all this, delete the line in room.js that loads this file. Everyone who chose a new
 * theme goes back to the legacy one they had before.
 */
(function () {
  if (window.RoomThemes) return;
  window.RoomThemes = {}; // filled in at the end

  // html and body are the classes that a theme puts on those two elements
  var THEMES = {
    // lightsout is the v4c script's Dark Room Theme, and v4c-gregorian is styled by room.css
    gregorian: { label: "Gregorian", html: ["lightsout"], body: ["v4c-gregorian"] }
  };

  var DEFAULT = "gregorian"; // "" would be the legacy themes
  var THEME_KEY = CHANNEL.name + "_theme"; // a name from THEMES, or "" for the legacy ones
  var SIDE_KEY = CHANNEL.name + "_videoSide";
  var SLATE = "/css/themes/slate.css";

  // Left over from the Roundslop option, whose look is now part of Gregorian
  try { localStorage.removeItem(CHANNEL.name + "_roundslop"); } catch (e) {}

  var html = document.documentElement;
  var body = document.body;

  function known(name) { return Object.prototype.hasOwnProperty.call(THEMES, name) ? name : ""; }
  var current = known(getOrDefault(THEME_KEY, DEFAULT)); // DEFAULT is for anyone who hasn't chosen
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

  function add(el, names) {
    names.forEach(function (name) {
      if (!el.classList.contains(name)) el.classList.add(name);
    });
  }

  // Dark Room Theme and the classic theme set their own classes, some of them after this file has
  // run. This puts the theme's back.
  function hold() {
    if (!current) return;
    add(html, THEMES[current].html);
    add(body, THEMES[current].body);
    if (body.classList.contains("classicv4c")) {
      body.classList.remove("classicv4c");
      applyOpts();
    }
  }
  var classes = new MutationObserver(hold);
  classes.observe(html, { attributes: true, attributeFilter: ["class"] });
  classes.observe(body, { attributes: true, attributeFilter: ["class"] });

  function draw(old) {
    if (old) {
      html.classList.remove.apply(html.classList, THEMES[old].html);
      body.classList.remove.apply(body.classList, THEMES[old].body);
    }
    if (current) {
      hold();
    } else if (old) { // back to what Dark Room Theme says
      html.classList.toggle("lightsout", window.LIGHTSOUT === true && savedTheme() === SLATE);
    }
    body.classList.toggle("v4c-new-theme", !!current);
  }

  // Dark Room Theme only works with the legacy themes. This marks it in the Feature Toggles menu,
  // and room.css hides it while the body has v4c-new-theme. The v4c script, which makes that menu,
  // can still be loading.
  var tries = 0;
  (function markOption() {
    var options = window.v4cScript && v4cScript.chatOptions && v4cScript.chatOptions.options;
    if (options && options.lightsOut) options.lightsOut.element.addClass("v4c-legacy-option");
    else if (++tries < 1200) setTimeout(markOption, 250); // 5 minutes, for slow phones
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
    Object.keys(THEMES).forEach(function (name) {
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
