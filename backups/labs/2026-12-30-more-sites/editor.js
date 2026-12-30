/*
 * The theme editor: a palette button in the top bar, to the left of the clocks, that opens a menu
 * under the bar. Every color and size in it starts as Gregorian has it, and changes show at once.
 *
 * Changes are saved as profiles, in this browser and for this room only. Options > General lists
 * them under Themes. "Copy" turns a profile into text, and "Paste a profile" reads one back.
 *
 * A profile holds only what differs from Gregorian, as names and values from SETTINGS below.
 * Anything else in a pasted profile is ignored, so it can't add styles or code of its own.
 *
 * To add a setting, add it to SETTINGS. If Gregorian itself changes in room.css, change the
 * value here too. It is only what the menu shows for a setting that nobody has touched.
 *
 * To remove all this, delete the line in room.js that loads this file, and the THEME EDITOR
 * section of room.css. Everyone goes back to plain Gregorian.
 */
(function () {
  if (window.RoomThemeEditor || !window.RoomThemes || !RoomThemes.use) return;
  window.RoomThemeEditor = true;

  var PROFILES_KEY = CHANNEL.name + "_themeProfiles"; // { id: { name, settings } }
  var STATE_KEY = CHANNEL.name + "_themeEditor";      // { profile: id or "", drafts: { id: settings } }
  var MAX_PROFILES = 50;
  var MAX_NAME = 40;

  /* --- The settings --- */

  // Wins over every other style, including ones with !important. The ids don't exist.
  var TOP = "html:not(#v4c#v4c#v4c#v4c#v4c) body.v4c-gregorian:not(.v4c-no-profile)";

  // One rule for everything in the list of selectors. "after" is for ::before and the like.
  function rule(selectors, styles, after) {
    return TOP + " :is(" + selectors + ")" + (after || "") + " { " + styles.replace(/;/g, " !important;") + " }\n";
  }
  function onBody(styles) { return TOP + " { " + styles + " }\n"; }
  function background(selectors, after) {
    return function (v) { return rule(selectors, "background-color: " + v + ";", after); };
  }
  function color(selectors, after) {
    return function (v) { return rule(selectors, "color: " + v + ";", after); };
  }
  function variable(name, unit) {
    return function (v) { return onBody(name + ": " + v + (unit || "") + ";"); };
  }

  // People whose names have their own colors in room.css or the v4c styles
  var OWN_COLOR = ["Bogdabot", "Metal___bulzeye", "BloodFalcon", "BONE_", "Karmabot", "Derptastic",
    "hungdude4u", "Grinsly", "thegrinchly"];
  var NOT_OWN = ":not(" + OWN_COLOR.map(function (name) {
    return ".userlist-" + name + ", .chat-msg-" + name + " *";
  }).join(", ") + ")";
  function rank(name) {
    return color("#userlist ." + name + NOT_OWN + ", #messagebuffer ." + name + NOT_OWN +
      ", #messagebuffer ." + name + " .username" + NOT_OWN);
  }

  var ROWS = "#mainpage #leftcontrols, #mainpage #rightcontrols";
  var ON = ":is(:hover, :focus, :active, .active)";
  var PHONE_BUTTONS = "#v4c-add-buttons .btn, #v4c-add-extras .btn, #v4c-emotes-bar > .btn, #v4c-tab, #v4c-send";
  var TEXT_BOXES = 'input.form-control:not([type="checkbox"], [type="radio"]), textarea.form-control';
  var FONTS = {
    "": "Room default",
    "system-ui, sans-serif": "System",
    "Verdana, Geneva, sans-serif": "Verdana",
    "'Trebuchet MS', sans-serif": "Trebuchet",
    "Tahoma, Geneva, sans-serif": "Tahoma",
    "Georgia, serif": "Georgia",
    "'Courier New', monospace": "Courier",
    "'Comic Sans MS', 'Comic Sans', cursive": "Comic Sans"
  };

  // Colors are #rrggbb. Ones with "clear" can be see-through too, as #rrggbbaa.
  function shade(key, label, normal, css) { return { key: key, label: label, normal: normal, css: css, type: "color" }; }
  function clear(key, label, normal, css) { return $.extend(shade(key, label, normal, css), { clear: true }); }
  function size(key, label, normal, min, max, unit, css) {
    return { key: key, label: label, normal: normal, min: min, max: max, unit: unit, css: css, type: "size" };
  }

  var GROUPS = [
    { name: "Page", settings: [
      shade("page", "Page background", "#0d0e10", variable("--v4c-page")),
      shade("text", "Text", "#c8c8c8", function (v) {
        return onBody("color: " + v + " !important;") + rule(".well:not(#pollwrap > .well)", "color: " + v + ";");
      }),
      shade("title", "Video title", "#c8c8c8", color("#currenttitle, #currentblame")),
      shade("counts", "User count", "#999999", color("#usercount, #afkCount, #afkCount *")),
      shade("box", "Boxes", "#222222", background("#mainpage .well:not(#pollwrap > .well)")),
      shade("footer", "Footer", "#161616", background("#footer")),
      size("round", "Corner roundness", 5, 0, 20, "px", variable("--v4c-round", "px")),
      { key: "font", label: "Font", normal: "", type: "font", css: function (v) {
        return onBody("font-family: " + v + " !important;") +
          rule("#mainpage :not(.fa, .fas, .far, .fab, .glyphicon, .video-js, .video-js *), .navbar :is(a, .clock), .modal :is(p, label, h4, a, button, input, select, td, th)", "font-family: " + v + ";");
      } }
    ] },
    { name: "Top bar", settings: [
      clear("bar", "Background", "#0000004d", function (v) {
        return "@media (min-width: 768px) { " + rule("#wrap > nav.navbar", "background: " + v + ";") + "}\n" +
          "@media (max-width: 767px) { " + rule("#nav-collapsible", "background: " + v + ";") + "}\n";
      }),
      shade("barText", "Text", "#cccccc", color(".navbar-nav > li > a, .navbar .clock")),
      shade("barHover", "Under the mouse", "#111111", function (v) {
        return rule(".navbar-nav > li > a:hover, .navbar-nav > .open > a", "background: " + v + ";");
      }),
      clear("barLine", "Lines", "#000000", function (v) {
        return rule("#wrap > nav.navbar", "border-bottom-color: " + v + ";") +
          rule(".navbar-nav > li > a", "border-left-color: " + v + "; border-right-color: " + v + ";");
      })
    ] },
    { name: "Chat", settings: [
      clear("chat", "Background", "#111111", background("#messagebuffer")),
      shade("chatText", "Text", "#c8c8c8", color("#messagebuffer")),
      shade("chatName", "Names", "#c8c8c8",
        color("#messagebuffer :not(.userlist_op, .userlist_owner, .userlist_siteadmin, .userlist_guest) > .username" + NOT_OWN)),
      shade("chatLink", "Links", "#ffffff", color("#messagebuffer a")),
      shade("green", "Greentext", "#789922", color("#messagebuffer .greentext")),
      shade("clock", "Clock icons and times", "#444444", color("#messagebuffer .timestamp")),
      clear("mention", "Messages that mention you", "#ea4e8059", background("#messagebuffer .nick-highlight")),
      clear("chatLine", "Line beside the user list", "#000000", function (v) {
        return rule("#messagebuffer", "border-left-color: " + v + "; border-right-color: " + v + ";");
      }),
      clear("chatBox", "Text box", "#161616", background("#chatline, #guestname")),
      shade("chatBoxText", "Text box text", "#c8c8c8", color("#chatline, #guestname")),
      size("chatSize", "Text size", 14, 10, 22, "px", function (v) {
        return rule("#messagebuffer", "font-size: " + v + "px; line-height: 1.42857;");
      })
    ] },
    { name: "Users", settings: [
      clear("users", "Background", "#111111", background("#userlist")),
      shade("userName", "Regular users", "#c8c8c8",
        color("#userlist .userlist_item > span:nth-child(2):not(.userlist_op, .userlist_owner, .userlist_siteadmin, .userlist_guest)" + NOT_OWN)),
      shade("userGuest", "Guests", "#888888", rank("userlist_guest")),
      shade("userMod", "Moderators", "#4aa825", rank("userlist_op")),
      shade("userOwner", "Admins and owners", "#bf40ff", rank("userlist_owner")),
      clear("userHover", "Under the mouse", "#371c50", background("#userlist .userlist_item:hover")),
      size("userSize", "Text size", 12, 9, 20, "px", function (v) {
        return "@media (min-width: 768px) { " + rule("#userlist .userlist_item, #userlist .userlist_item > span",
          "font-size: " + v + "px; line-height: " + Math.round(v * 4 / 3) + "px;") + "}\n";
      })
    ] },
    { name: "Buttons", settings: [
      clear("row", "Button rows", "#1a1c1f", variable("--v4c-row")),
      shade("buttonText", "Text and icons", "#dddddd", function (v) {
        return color(".btn-default:not(#v4c-editor *):not(" + ON + ", .v4c-voted), #v4c-tab, #v4c-send")(v);
      }),
      clear("buttonOn", "Under the mouse", "#333333", function (v) {
        return background(".btn-default" + ON + ":not(.v4c-voted)")(v) + background(":is(" + PHONE_BUTTONS + "):active")(v);
      }),
      clear("divider", "Lines between buttons", "#ffffff3d", variable("--v4c-button-line")),
      size("dividerGap", "Space above and below lines", 20, 0, 45, "%", variable("--v4c-button-line-gap", "%")),
      shade("voted", "Your skip vote", "#2f7d3a", background("#voteskip.v4c-voted")),
      clear("button", "Other buttons", "#222222", background(
        "#queue .btn-default:not(" + ON + "), #pollwrap .btn-default:not(" + ON + "), .ChatOptions .btn:not(" + ON + "), .modal .btn-default:not(" + ON + ")")),
      clear("outline", "Outlines on phones", "#4b4f55", function (v) {
        return "@media (max-width: 767px) { " +
          rule("#chatwrap #chatline, #mediaurl, #v4c-emotes-bar > .form-control, #v4c-emotes-grid", "border-color: " + v + ";") +
          rule(ROWS, "border-color: " + v + ";", "::before") +
          rule(PHONE_BUTTONS, "border-top-color: " + v + "; border-bottom-color: " + v + ";") +
          rule("#v4c-send, #v4c-add-video, #v4c-emotes-bar > .btn:last-child", "border-right-color: " + v + ";") +
          rule("#v4c-tab, #v4c-paste", "border-left-color: " + v + ";") + "}\n";
      })
    ] },
    { name: "Playlist", settings: [
      clear("listTint", "Tint over the picture", "#14161aa6", function (v) {
        return rule("#rightpane #queue", "box-shadow: inset 0 0 0 9999px " + v + ";");
      }),
      clear("item", "Videos", "#161616e9", background("#queue > .queue_entry:not(.queue_active, .my_queued_media)")),
      clear("itemNow", "Playing now", "#444444e9", background("#queue > .queue_active:not(.my_queued_media)")),
      clear("itemMine", "Videos you added", "#38235a", background("#queue > .my_queued_media:not(.queue_active)")),
      clear("itemMineNow", "Yours, playing now", "#593c8a", background("#queue > .my_queued_media.queue_active")),
      clear("number", "Number column", "#222428cf", background("#rightpane #queue > li", "::before")),
      shade("numberText", "Numbers", "#cccccc", color("#rightpane #queue > li", "::before")),
      shade("itemTitle", "Titles", "#ffffff", color("#rightpane .qe_title")),
      shade("itemBy", "Who added it", "#bbbbbb", color("#rightpane .qe_blame")),
      shade("itemTime", "Length", "#c8c8c8", color("#rightpane .qe_time")),
      clear("itemLine", "Lines", "#4b4f55", function (v) {
        return rule("#rightpane #queue > li + li", "border-top-color: " + v + ";") +
          rule("#rightpane #queue > li + li", "border-top-color: " + v + ";", "::before") +
          rule("#rightpane #plmeta", "border-top-color: " + v + ";");
      }),
      clear("total", "Bar with the total", "#222428ed", background("#rightpane #plmeta"))
    ] },
    { name: "Polls", settings: [
      clear("poll", "Background", "#222222", background("#pollwrap > .well")),
      shade("pollText", "Text", "#eeeeee", color("#pollwrap > .well, #pollwrap > .well h3")),
      clear("pollButton", "Vote buttons", "#222222", background("#pollwrap .option .btn-default:not(" + ON + ")")),
      shade("pollButtonText", "Votes", "#dddddd", color("#pollwrap .option .btn-default"))
    ] },
    { name: "Menus", settings: [
      shade("menu", "Menus", "#1a1a1a", background(".dropdown-menu")),
      shade("menuText", "Menu text", "#c8c8c8", color(".dropdown-menu, .dropdown-menu > li > a")),
      shade("menuHover", "Menu, under the mouse", "#000000", background(".dropdown-menu > li > a:hover")),
      shade("window", "Windows", "#0a0a0a", background(".modal-content")),
      shade("windowText", "Window text", "#c8c8c8", color(".modal-content, .modal-content :is(label, h4, p, td, th)")),
      shade("field", "Text boxes", "#161616", background(":is(.modal, #rightpane, #v4c-add, #v4c-emotes-bar) :is(" + TEXT_BOXES + ")")),
      shade("fieldText", "Text box text", "#c8c8c8", color(":is(.modal, #rightpane, #v4c-add, #v4c-emotes-bar) :is(" + TEXT_BOXES + ")")),
      shade("select", "Lists to choose from", "#ffffff", background(".modal select.form-control")),
      shade("selectText", "Lists to choose from, text", "#272b30", color(".modal select.form-control")),
      clear("card", "User card", "#111316e0", background("#v4c-user")),
      shade("complete", "Tab completion list", "#222428", background("#v4c-complete-list"))
    ] },
    { name: "Raw video", settings: [
      clear("player", "Control bar", "#2b333fb3", background(".video-js .vjs-control-bar")),
      shade("playerIcons", "Icons and time", "#ffffff", color(".video-js .vjs-control-bar")),
      shade("played", "Seek and volume bars", "#ffffff", background(".video-js .vjs-play-progress, .video-js .vjs-volume-level"))
    ] }
  ];

  var SETTINGS = {};
  GROUPS.forEach(function (group) {
    group.settings.forEach(function (setting) { SETTINGS[setting.key] = setting; });
  });

  /* --- Checking values --- */

  function has(object, key) { return Object.prototype.hasOwnProperty.call(object, key); }

  // Returns the value in its usual form, or undefined if the setting can't have it
  function check(setting, value) {
    if (setting.type === "size") {
      return typeof value === "number" && value >= setting.min && value <= setting.max ? Math.round(value) : undefined;
    }
    if (typeof value !== "string") return undefined;
    if (setting.type === "font") return has(FONTS, value) ? value : undefined;
    var hex = /^#?([\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.exec(value.trim());
    if (!hex) return undefined;
    hex = hex[1].toLowerCase();
    if (hex.length === 3) hex = hex.replace(/./g, "$&$&");
    if (hex.length === 8 && (!setting.clear || hex.slice(6) === "ff")) hex = hex.slice(0, 6);
    return "#" + hex;
  }

  // Only known settings with good values that differ from Gregorian. Adds to "skipped", if given.
  function clean(settings, skipped) {
    var good = {};
    if (!settings || typeof settings !== "object") return good;
    Object.keys(settings).forEach(function (key) {
      var value = has(SETTINGS, key) ? check(SETTINGS[key], settings[key]) : undefined;
      if (value === undefined) { if (skipped) skipped.push(key); }
      else if (value !== SETTINGS[key].normal) good[key] = value;
    });
    return good;
  }
  function cleanName(name) {
    return typeof name === "string" ? name.replace(/\s+/g, " ").trim().slice(0, MAX_NAME) : "";
  }
  function same(a, b) {
    var keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(function (key) { return a[key] === b[key]; });
  }

  /* --- What is saved --- */

  function read(key) {
    try {
      var value = JSON.parse(localStorage.getItem(key));
      return value && typeof value === "object" ? value : {};
    } catch (e) { return {}; }
  }
  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      say("This browser didn't let the room save that. Copy the profile to keep it.", true);
      return false;
    }
  }

  var profiles = {};
  function readProfiles() { // again before each change, because another tab can have changed them
    var saved = read(PROFILES_KEY);
    profiles = {};
    Object.keys(saved).forEach(function (id) {
      var name = saved[id] && cleanName(saved[id].name);
      if (/^p\w+$/.test(id) && name) profiles[id] = { name: name, settings: clean(saved[id].settings) };
    });
  }
  readProfiles();

  // Changes that aren't saved in the profile yet. They survive a refresh. "" is Gregorian.
  var state = read(STATE_KEY);
  var active = has(profiles, state.profile) ? state.profile : "";
  var drafts = {};
  Object.keys(state.drafts || {}).forEach(function (id) {
    if (!id || has(profiles, id)) drafts[id] = clean(state.drafts[id]);
  });

  function saved() { return active ? profiles[active].settings : {}; }
  function current() { return drafts[active] || saved(); }
  function edited(id) { return !!drafts[id]; }

  var stateTimer;
  function saveState() {
    clearTimeout(stateTimer);
    stateTimer = 0;
    write(STATE_KEY, { profile: active, drafts: drafts });
  }
  window.addEventListener("pagehide", function () { if (stateTimer) saveState(); });

  /* --- The look --- */

  var sheet = document.createElement("style");
  sheet.id = "v4c-profile-styles";
  document.head.appendChild(sheet);
  function draw() {
    var settings = current();
    sheet.textContent = Object.keys(SETTINGS).map(function (key) { // in the order of SETTINGS
      return has(settings, key) ? SETTINGS[key].css(settings[key]) : "";
    }).join("");
  }
  var frame = 0;
  function drawSoon() {
    if (!frame) frame = requestAnimationFrame(function () { frame = 0; draw(); });
  }

  function change(key, value) {
    var settings = $.extend({}, current());
    if (value === SETTINGS[key].normal) delete settings[key];
    else settings[key] = value;
    if (same(settings, saved())) delete drafts[active];
    else drafts[active] = settings;
    drawSoon();
    clearTimeout(stateTimer);
    stateTimer = setTimeout(saveState, 300);
    showBar();
  }

  function choose(id) {
    active = has(profiles, id) ? id : "";
    saveState();
    draw();
    showAll();
  }

  /* --- The menu --- */

  function button(label, title, onClick) {
    return $('<button type="button">').text(label).attr("title", title).on("click", onClick);
  }

  var panel = $('<section id="v4c-editor" aria-label="Theme editor">').hide();
  var list = $('<select aria-label="Profile">').on("change", function () { choose(this.value); });
  var name = $('<input type="text" placeholder="Name" aria-label="Profile name">').attr("maxlength", MAX_NAME)
    .on("input", showBar)
    .on("keydown", function (e) {
      if (e.which !== 13) return;
      e.preventDefault();
      (active ? save : saveNew).trigger("click");
    });

  function newId() { return "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function freeName(wanted, except) { // adds a number if another profile has the name
    var taken = Object.keys(profiles).filter(function (id) { return id !== except; })
      .map(function (id) { return profiles[id].name.toLowerCase(); });
    var free = wanted;
    for (var n = 2; taken.indexOf(free.toLowerCase()) >= 0; n++) {
      free = wanted.slice(0, MAX_NAME - 5) + " (" + n + ")";
    }
    return free;
  }
  function add(profile) { // returns its id, or "" if it couldn't be saved
    readProfiles();
    if (Object.keys(profiles).length >= MAX_PROFILES) {
      say("There are already " + MAX_PROFILES + " profiles. Delete one first.", true);
      return "";
    }
    var id = newId();
    profiles[id] = { name: freeName(profile.name), settings: profile.settings };
    if (write(PROFILES_KEY, profiles)) return id;
    delete profiles[id];
    return "";
  }

  var save = button("Save", "Save the changes and the name in this profile", function () {
    var settings = current();
    var old = profiles[active];
    readProfiles();
    profiles[active] = { name: freeName(cleanName(name.val()) || old.name, active), settings: settings };
    if (!write(PROFILES_KEY, profiles)) { profiles[active] = old; return; }
    delete drafts[active];
    choose(active);
    say("Saved " + profiles[active].name + ".");
  });
  var saveNew = button("Save as new", "Save this look as another profile", function () {
    var typed = cleanName(name.val());
    if (!typed || active && typed === profiles[active].name) typed = active ? profiles[active].name : "My theme";
    var id = add({ name: typed, settings: current() });
    if (!id) return;
    delete drafts[active]; // the changes are in the new one now
    choose(id);
    say("Saved " + profiles[id].name + " as a new profile.");
  });
  var undo = button("Undo changes", "Go back to the profile as it was saved", function () {
    delete drafts[active];
    choose(active);
    say("The changes are gone.");
  });
  var sure = 0;
  var remove = button("Delete", "Delete this profile", function () {
    if (!sure) { // a second click within 4 seconds deletes it
      remove.text("Really delete?");
      sure = setTimeout(calm, 4000);
      return;
    }
    calm();
    var gone = profiles[active].name;
    readProfiles();
    delete profiles[active];
    delete drafts[active];
    write(PROFILES_KEY, profiles);
    choose("");
    say("Deleted " + gone + ".");
  });
  function calm() {
    clearTimeout(sure);
    sure = 0;
    remove.text("Delete");
  }

  /* Copying and pasting */

  function asText() {
    return JSON.stringify({
      v4cTheme: 1,
      name: cleanName(name.val()) || (active ? profiles[active].name : "My theme"),
      base: "gregorian",
      settings: current()
    }, null, 2);
  }
  var copy = button("Copy", "Copy this look as text, to send to someone", function () {
    var text = asText();
    function byHand() { // shows it, already selected
      openPaste("Copy this text:", text);
      box.trigger("select");
      say(document.execCommand("copy") ? "Copied. Paste it into a message." : "Copy the selected text.");
    }
    if (!navigator.clipboard) return byHand();
    navigator.clipboard.writeText(text).then(function () {
      say("Copied. Paste it into a message.");
    }, byHand);
  });

  var paste = button("Paste a profile", "Add a profile that someone copied", function () {
    if (pasteBox.is(":visible") && addPasted.is(":visible")) return pasteBox.hide();
    openPaste("Paste the profile's text here:", "");
    box.trigger("focus");
  });
  var pasteLabel = $("<label>").attr("for", "v4c-editor-text");
  var box = $('<textarea id="v4c-editor-text" rows="5" spellcheck="false">');
  var addPasted = button("Add profile", "Save it as a new profile and use it", function () {
    var text = box.val();
    var found;
    try {
      // Whatever is around it, such as the rest of a message, is ignored
      found = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    } catch (e) {}
    if (!found || typeof found !== "object" || !found.settings || typeof found.settings !== "object" || Array.isArray(found.settings)) {
      say("That isn't a theme profile. Copy all of its text, from { to }.", true);
      return;
    }
    var skipped = [];
    var settings = clean(found.settings, skipped);
    var id = add({ name: cleanName(found.name) || "Pasted theme", settings: settings });
    if (!id) return;
    pasteBox.hide();
    choose(id);
    say("Added " + profiles[id].name + "." + (skipped.length ? " Skipped " + skipped.length +
      (skipped.length === 1 ? " setting" : " settings") + " that the editor doesn't have, or with values it can't use." : ""));
  });
  var pasteBox = $('<div class="v4c-editor-paste">').hide().append(pasteLabel, box,
    $("<div>").append(addPasted, button("Close", "Close this box", function () { pasteBox.hide(); })));
  function openPaste(label, text) {
    pasteLabel.text(label);
    box.val(text).prop("readonly", !!text);
    addPasted.toggle(!text);
    pasteBox.show();
  }

  var status = $('<p class="v4c-editor-status" role="status">');
  var statusTimer;
  function say(text, bad) {
    clearTimeout(statusTimer);
    status.text(text).toggleClass("v4c-bad", !!bad);
    statusTimer = setTimeout(function () { status.text(""); }, 8000);
  }

  /* The settings */

  var tabs = $('<div class="v4c-editor-tabs" role="group" aria-label="Parts of the room">');
  var fields = $('<div class="v4c-editor-fields">');
  var shown = GROUPS[0];
  GROUPS.forEach(function (group) {
    group.tab = button(group.name, "", function () {
      shown = group;
      showFields();
    }).removeAttr("title").appendTo(tabs);
  });

  // Makes the controls for one setting. "show" puts a value in them.
  function field(setting) {
    var id = "v4c-set-" + setting.key;
    var row = $('<div class="v4c-field">');
    var reset = button("\u21BA", "Back to Gregorian's " + setting.label.toLowerCase(), function () {
      set(setting.normal);
      show(setting.normal);
    }).attr("aria-label", "Reset " + setting.label);
    var label = $("<label>").attr("for", id).text(setting.label);
    var show;

    function value() { return has(current(), setting.key) ? current()[setting.key] : setting.normal; }
    function set(v) {
      change(setting.key, v);
      mark();
    }
    function mark() { reset.css("visibility", value() === setting.normal ? "hidden" : "visible"); }

    if (setting.type === "color") {
      var picker = $('<input type="color">').attr("id", id);
      var hex = $('<input type="text" class="v4c-hex" maxlength="9" spellcheck="false">').attr("aria-label", setting.label + ", as a code");
      var solid = setting.clear && $('<input type="number" class="v4c-solid" min="0" max="100">')
        .attr({ "aria-label": setting.label + ", percent solid", title: "How solid it is, in percent. 0 is invisible." });
      // The color with how solid it is now, unless the code has its own
      var withSolid = function (v) {
        if (!solid || v.length > 7) return v;
        var percent = Math.min(100, Math.max(0, parseInt(solid.val(), 10) || 0));
        // The same percent keeps the exact value
        var now = value();
        var end = percent === percentOf(now) ? now.slice(7) || "ff" : ("0" + Math.round(percent * 2.55).toString(16)).slice(-2);
        return check(setting, v + end);
      };
      var percentOf = function (v) { return v.length > 7 ? Math.round(parseInt(v.slice(7), 16) / 2.55) : 100; };
      show = function (v, from) {
        if (from !== picker) picker.val(v.slice(0, 7));
        if (from !== hex) hex.val(v.slice(0, 7)).removeClass("v4c-bad");
        if (solid && from !== solid) solid.val(percentOf(v));
      };
      picker.on("input change", function () {
        var v = withSolid(this.value);
        set(v);
        show(v, picker);
      });
      hex.on("input", function () {
        var v = check(setting, this.value);
        hex.toggleClass("v4c-bad", !v);
        if (!v) return;
        v = withSolid(v);
        set(v);
        show(v, hex);
      }).on("blur", function () { show(value()); });
      row.append(picker, label, hex);
      if (solid) {
        solid.on("input", function () {
          if (this.value === "") return;
          var v = withSolid(value().slice(0, 7));
          set(v);
          show(v, solid);
        }).on("blur", function () { show(value()); });
        row.append(solid, '<span aria-hidden="true">%</span>');
      }
    } else if (setting.type === "size") {
      var slider = $('<input type="range">').attr({ id: id, min: setting.min, max: setting.max });
      var number = $('<output>').attr("for", id);
      show = function (v) {
        slider.val(v);
        number.text(v + setting.unit);
      };
      slider.on("input", function () {
        set(+this.value);
        show(+this.value);
      });
      row.append(label, slider, number);
    } else {
      var choices = $("<select>").attr("id", id);
      Object.keys(FONTS).forEach(function (font) { $("<option>").val(font).text(FONTS[font]).appendTo(choices); });
      show = function (v) { choices.val(v); };
      choices.on("change", function () { set(this.value); });
      row.append(label, choices);
    }
    show(value());
    mark();
    return row.append(reset);
  }

  function showFields() {
    fields.empty().append(shown.settings.map(field));
    showTabs();
  }
  function showTabs() { // a dot marks the parts with changes from Gregorian
    var settings = current();
    GROUPS.forEach(function (group) {
      group.tab.attr("aria-pressed", String(group === shown))
        .toggleClass("v4c-changed", group.settings.some(function (setting) { return has(settings, setting.key); }));
    });
  }
  function showBar() {
    var named = cleanName(name.val());
    save.prop("disabled", !active || !edited(active) && (!named || named === profiles[active].name));
    undo.prop("disabled", !edited(active));
    remove.prop("disabled", !active);
    list.children().each(function () {
      this.textContent = (this.value ? profiles[this.value].name : "Gregorian") + (edited(this.value) ? " (edited)" : "");
    });
    showTabs();
  }
  function showAll() {
    calm();
    list.empty().append([""].concat(sorted()).map(function (id) { return $("<option>").val(id)[0]; })).val(active);
    name.val(active ? profiles[active].name : "");
    showBar();
    showFields();
  }
  function sorted() {
    return Object.keys(profiles).sort(function (a, b) { return profiles[a].name.localeCompare(profiles[b].name); });
  }

  // Shown instead of the rest while another theme is in use
  var other = $("<p>");
  var legacy = $('<div class="v4c-editor-legacy">').append(
    other,
    button("Switch to Gregorian", "", function () {
      RoomThemes.use("gregorian");
      showKind();
    }).removeAttr("title"));
  var editor = $("<div>").append(
    $('<div class="v4c-editor-bar">').append(
      list, name, save, saveNew, undo, remove, '<span class="v4c-editor-gap"></span>', copy, paste),
    pasteBox, tabs, fields);
  function showKind() {
    var own = RoomThemes.current() === "gregorian";
    editor.toggle(own);
    legacy.toggle(!own);
    other.text("The editor changes the Gregorian theme, and you're using " + (RoomThemes.label() || "a legacy theme") + ".");
  }

  var close = button("\u00D7", "Close", function () { toggle(false); opener.trigger("focus"); })
    .addClass("v4c-editor-close").attr("aria-label", "Close the theme editor");
  panel.append(close, legacy, editor, status);

  /* --- The button in the top bar --- */

  var opener = $('<button type="button" id="v4c-editor-open" title="Theme editor" aria-label="Theme editor" aria-expanded="false" aria-controls="v4c-editor">' +
    '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#fff" d="M12 3a9 9 0 0 0 0 18c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16a5 5 0 0 0 5-5c0-4.42-4.03-8-9-8zm-5.5 9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3-4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm5 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3 4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z"/></svg></button>')
    .on("click", function () { toggle(!opened); });

  var opened = false;
  function toggle(open) {
    opened = open;
    opener.attr("aria-expanded", String(open));
    if (open) {
      showKind();
      showAll();
      var menu = $("#nav-collapsible");
      if (menu.hasClass("in") && $(".navbar-toggle").is(":visible")) menu.collapse("hide"); // on phones
    }
    panel.stop(true, true)[open ? "slideDown" : "slideUp"](150, function () {
      window.dispatchEvent(new Event("resize")); // for what is placed over the chat and video
    });
  }

  // The v4c script adds the clocks once it has loaded, which can be after this file has
  var tries = 0;
  (function place() {
    var bar = $("#nav-collapsible");
    var clocks = bar.children(".clock");
    if (!clocks.length && ++tries < 1200) return void setTimeout(place, 250); // 5 minutes, for slow phones
    // They float to the right, so the last one is the furthest left
    if (clocks.length) opener.insertAfter(clocks.last());
    else opener.appendTo(bar);
    panel.insertAfter(bar.closest("nav"));
  })();

  /* --- Options > General --- */

  RoomThemes.profiles = {
    list: function () { return sorted().map(function (id) { return { id: id, name: profiles[id].name }; }); },
    chosen: function () { return active; },
    choose: function (id) {
      if (id !== active) choose(id);
      if (opened) showKind();
    }
  };

  // Another tab saved, renamed or deleted a profile
  window.addEventListener("storage", function (e) {
    if (e.key !== PROFILES_KEY) return;
    readProfiles();
    Object.keys(drafts).forEach(function (id) { if (id && !has(profiles, id)) delete drafts[id]; });
    if (active && !has(profiles, active)) active = "";
    draw();
    if (opened) showAll();
  });

  draw();
})();
