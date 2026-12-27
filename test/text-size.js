/*
 * Text size buttons for the chat: three small boxes to the left of Feature Toggles. The - and + make
 * the messages 2pt smaller or larger, and the letters between them put back the normal size. The
 * chat box you type in, the user list and private messages keep their size.
 *
 * The size is saved in the viewer's browser, for this room only. It is added to whatever size the
 * chat has with the theme and window in use, so it works with all of them.
 *
 * It is an option in the labs menu (labs-menu.js), Chat Text Size Buttons, on until a viewer turns it
 * off. While it is off the messages have their normal size, and turning it on brings back the
 * viewer's own.
 *
 * The styles are in the CHAT TEXT SIZE section of room.css. To remove the buttons, delete that
 * section and the line in room.js that loads this file.
 */
(function () {
  if (window.RoomTextSize) return;
  window.RoomTextSize = true;

  var STEP = 2; // pt
  var SMALLEST = 8; // px. The - stops before the messages get smaller than this
  var MOST = 8; // times that + can be pressed

  var KEY = CHANNEL.name + "_chatTextSize"; // how many steps from normal, such as -1 or 2
  var SHOW_KEY = CHANNEL.name + "_chatTextSizeButtons";
  var on = getOrDefault(SHOW_KEY, true) === true;
  var chat = document.getElementById("messagebuffer");
  if (!chat) return;
  var steps = Math.round(Number(getOrDefault(KEY, 0))) || 0;
  steps = Math.max(-MOST, Math.min(MOST, steps));

  function button(label, text) {
    return $('<button type="button" class="btn btn-default">').attr({ title: label, "aria-label": label })
      .html(text)
      // Keeps the cursor in the chat box, and a phone's keyboard as it is
      .on("mousedown", function (e) { e.preventDefault(); });
  }
  var smaller = button("Smaller chat text", "&minus;");
  var normal = button("Normal chat text size", "<b>A</b><small>A</small>");
  var larger = button("Larger chat text", "+");
  var group = $('<div id="v4c-text-size" class="btn-group" role="group" aria-label="Chat text size">')
    .append(smaller, normal, larger);

  function canShrink() {
    // The chat's own size doesn't include the steps, which room.css adds to each message
    var next = parseFloat(getComputedStyle(chat).fontSize) + (steps - 1) * STEP * 4 / 3;
    return next >= SMALLEST;
  }

  function draw() {
    chat.classList.toggle("v4c-text-sized", on && steps !== 0);
    group.toggleClass("v4c-off", !on);
    chat.style.setProperty("--v4c-text-add", steps * STEP + "pt");
    larger.prop("disabled", steps >= MOST);
    smaller.prop("disabled", !canShrink());
  }

  // Runs a change to the size without losing the place in the chat
  function keepPlace(change) {
    var atBottom = SCROLLCHAT; // CyTube turns this off while someone reads older messages
    var top = chat.getBoundingClientRect().top;
    var line = !atBottom && Array.prototype.find.call(chat.children, function (each) {
      return each.getBoundingClientRect().bottom > top;
    });
    var before = line && line.getBoundingClientRect().top;
    change();
    draw();
    // Stays at the newest message, or else keeps the top line where it was
    if (atBottom) chat.scrollTop = chat.scrollHeight;
    else if (line) chat.scrollTop += line.getBoundingClientRect().top - before;
  }

  function set(value) {
    if (value === steps) return;
    keepPlace(function () { steps = value; });
    setOpt(KEY, steps);
  }

  smaller.on("click", function () { if (canShrink()) set(steps - 1); });
  normal.on("click", function () { set(0); });
  larger.on("click", function () { if (steps < MOST) set(steps + 1); });

  draw();
  if (on && steps && SCROLLCHAT) scrollChat();

  // The normal size differs between phones and wider windows
  var resizing = 0;
  $(window).on("resize", function () {
    clearTimeout(resizing);
    resizing = setTimeout(draw, 200);
  });

  // The v4c script makes the Feature Toggles button, which can be after this runs
  var tries = 0;
  (function place() {
    var toggles = $("#chatheader > .ChatOptions");
    if (toggles.length) group.insertBefore(toggles);
    else if (++tries < 1200) setTimeout(place, 250); // 5 minutes, for slow phones
  })();

  // The menu can still be loading
  var menuTries = 0;
  (function addOption() {
    if (window.RoomLabsMenu) {
      RoomLabsMenu.add("textSize", "Chat Text Size Buttons", function (option) {
        keepPlace(function () { on = option.value; });
        setOpt(SHOW_KEY, on);
      }, on);
    } else if (++menuTries < 240) {
      setTimeout(addOption, 250);
    }
  })();
})();
