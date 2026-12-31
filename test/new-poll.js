/*
 * The box for making a new poll, which opens from the Poll button or from a poll's Copy button.
 *
 * It opens with 5 empty options instead of CyTube's 2. Options left empty are not sent, and Add
 * Option still adds more. On phones and other narrow windows, where the box opens far below the
 * button, the page also moves down to it.
 *
 * Add Image, under the title, opens a box for a Discord image link. The v4c script shows a picture
 * for [img](link) in a poll's title, so that is added to the end of the title when the poll is sent.
 * The link rules are the v4c script's own. A link it would not show is refused before the poll is
 * sent, and so is a title that is too long for CyTube with the link, because CyTube closes the open
 * poll before it checks the new one. Copying a poll with a picture puts its link back in the box.
 *
 * The timeout is a list of times instead of a text box. 0:00 is no timeout, and is chosen at first.
 *
 * The look is in the NEW POLL BOX section of room.css. To remove it all, delete that section and the
 * line in room.js that loads this file.
 */
(function () {
  if (window.RoomNewPoll) return;
  window.RoomNewPoll = true;

  var OPTIONS = 5;
  var STACKED = "(max-width: 991px)"; // CyTube stacks the columns at this width
  var MAX_TITLE = 255; // characters, CyTube's limit, which the link counts towards
  var LONGEST = 10 * 60; // seconds
  var STEP = 30;
  var RECOMMENDED = 3 * 60; // green in the list
  var TIMEOUT_TEXT = "Adjust time until the poll closes automatically. Recommended 3:00 minutes for movie polls.";

  // What the v4c script shows. It leaves out .webp, and links with anything else after the "?".
  var PICTURE = /^https:\/\/(?:cdn\.discordapp\.com|media\.discordapp\.net)\/attachments\/\d+\/\d+\/[^\s\0\\\/:*?"<>|]+\.(?:jpe?g|gif|png)(?:\?[\w&=]*)?$/i;
  var IN_TITLE = /\s*\[img\]\((https:\/\/[^\s)]+)\)\s*/i;

  // Discord's links only need these to work. The rest, such as the size, would use up the title's limit.
  function shorten(link) {
    var parts = link.split("?");
    var needed = (parts[1] || "").split("&").filter(function (part) { return /^(?:ex|is|hm)=/.test(part); });
    return parts[0] + (needed.length ? "?" + needed.join("&") : "");
  }

  function addImage(menu, title) {
    var button = $('<button type="button" class="btn btn-sm btn-default v4c-poll-image-button" aria-expanded="false">');
    // Not an <input>, because the v4c script's Copy counts those to find the options
    var link = $('<textarea class="form-control v4c-poll-image" rows="1" spellcheck="false" aria-label="Image link" placeholder="Paste a Discord image link">');
    var error = $('<p class="text-danger v4c-poll-image-error" role="alert">').hide();
    title.after(button, link.hide(), error);

    function open(isOpen) {
      button.text(isOpen ? "Remove Image" : "Add Image").attr("aria-expanded", String(isOpen));
      link.toggle(isOpen);
      if (!isOpen) link.val("");
      error.hide();
    }

    function url() { return shorten(link.val().trim()); }

    function fullTitle() {
      var text = title.val().trim();
      return url() ? (text ? text + " " : "") + "[img](" + url() + ")" : title.val();
    }

    function problem() {
      if (!url()) return "";
      if (!PICTURE.test(url())) {
        return "This link won't show as an image. Use a link to a .png, .jpg or .gif that was posted on Discord.";
      }
      var over = fullTitle().length - MAX_TITLE;
      if (over > 0) return "With this image, the title is " + over + (over === 1 ? " character" : " characters") + " too long.";
      return "";
    }

    function check() {
      var text = problem();
      error.text(text).toggle(!!text);
      return !text;
    }

    button.on("click", function () {
      open(link.is(":hidden"));
      if (link.is(":visible")) link.trigger("focus");
    });
    link.on("input", check).on("keydown", function (e) { if (e.key === "Enter") e.preventDefault(); })
      .on("blur", function () { this.scrollLeft = 0; }); // back to the start of a long link
    title.on("input", check);
    open(false);

    var copied = title.val().match(IN_TITLE);
    if (copied && PICTURE.test(shorten(copied[1]))) {
      title.val(title.val().replace(IN_TITLE, " ").trim());
      open(true);
      link.val(copied[1]);
      check();
    }

    // CyTube's own click handler reads the title. The link is only in it for that moment.
    var typed = null;
    var send = menu.children(".btn-block")[0]; // Open Poll
    menu[0].addEventListener("click", function (e) {
      if (!send.contains(e.target)) return;
      if (!check()) {
        e.stopPropagation();
        link.trigger("focus");
        return;
      }
      typed = title.val();
      title.val(fullTitle());
    }, true);
    menu[0].addEventListener("click", function () {
      if (typed !== null) title.val(typed);
      typed = null;
    });
  }

  function addTimes(timeout, title) {
    var list = $('<select class="form-control v4c-poll-timeout" aria-label="Timeout">');
    for (var time = 0; time <= LONGEST; time += STEP) {
      var text = Math.floor(time / 60) + ":" + ("0" + time % 60).slice(-2);
      $("<option>").val(time ? text : "").text(text) // empty is no timeout
        .toggleClass("v4c-poll-recommended", time === RECOMMENDED).appendTo(list);
    }
    // Some themes leave lists white, so it takes the colors of the title's box
    var look = getComputedStyle(title[0]);
    list.css({ backgroundColor: look.backgroundColor, color: look.color, borderColor: look.borderTopColor });
    // CyTube's text box stays, hidden, because CyTube reads the time from it and Copy counts it
    list.on("change", function () { timeout.val(list.val()); });
    timeout.val("").hide().after(list);
    timeout.prev("p").text(TIMEOUT_TEXT);
  }

  function improve(menu) {
    var boxes = menu.children("input.form-control:not(.poll-menu-option)");
    if (boxes.length !== 2 || menu.children(".v4c-poll-timeout").length) return; // not as expected, or done
    addImage(menu, boxes.eq(0));
    addTimes(boxes.eq(1), boxes.eq(0));
  }

  // Copy opens the box without the Poll button. This runs once it has filled the box in.
  var polls = document.getElementById("pollwrap");
  new MutationObserver(function () {
    var menu = $(polls).children(".poll-menu");
    if (menu.length) improve(menu);
  }).observe(polls, { childList: true });

  // CyTube's own click handler was added first, so the box is already there when this runs
  $("#newpollbtn").on("click", function () {
    var menu = $("#pollwrap > .poll-menu");
    if (!menu.length) return;

    var options = menu.find(".poll-menu-option");
    var add = options.last().next("button"); // Add Option
    for (var i = options.length; i < OPTIONS; i++) add.trigger("click");

    if (!matchMedia(STACKED).matches) return;
    polls.scrollTop = 0; // the new box is always first
    polls.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start" // CHAT NOTICES in room.css keeps it clear of the top bar
    });
  });
})();
