/*
 * The suggestion button in the top bar: a notepad with a lightbulb, to the right of the labs button.
 * It opens a small box where a viewer can send the room's owner a suggestion, bug or complaint of
 * up to 500 characters. Ctrl+V in the box attaches a screenshot, which is made smaller first.
 *
 * Only people who are signed in to a CyTube account have the button. CyTube doesn't tell the service
 * who has an account, so it can't check that.
 *
 * Each person can send one every 5 minutes. Until then the button is faint, with a clock in place
 * of the lightbulb. The service in supabase/functions/suggest/index.ts keeps the time as well, and
 * saves the message, name, time and screenshot in the database.
 *
 * The styles are in the SUGGESTION BOX section of room.css. To remove the button, delete that
 * section and the line in room.js that loads this file.
 */
(function () {
  if (window.RoomSuggest) return;
  window.RoomSuggest = true;

  var SERVICE = "https://fpwzedjhwlpdnjwottwm.supabase.co/functions/v1/suggest";
  var WAIT = 5; // minutes. The service has its own, in index.ts and table.sql
  var MOST = 500; // characters, the same as in the service
  var SIDE = 1600; // px, the longest side of a screenshot
  var SIZE = 900000; // bytes, at most, after shrinking
  var EMOTE = "/pointer"; // at the end of the description
  var KEY = CHANNEL.name + "_suggestWait"; // when the next one can be sent

  var TIP = "Send a suggestion, bug or complaint";
  var WAIT_TIP = "You have to wait " + WAIT + " minutes to send another suggestion";

  var picture = null; // the screenshot: { data: in base64, url: to show it }
  var pasted = 0; // counts pastes, so that a slow one can't replace a newer one
  var sending = false;
  var timer = 0;

  /* --- The button and the box --- */

  // The parts under the lightbulb or clock are cut out of the notepad
  var button = $('<button type="button" id="v4c-suggest-open" aria-haspopup="dialog" aria-expanded="false">').html(
    '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">' +
    '<mask id="v4c-suggest-cut"><path d="M0 0h24v24H0z" fill="#fff"/><circle cx="17.5" cy="16" r="6.6" fill="#000"/></mask>' +
    '<g mask="url(#v4c-suggest-cut)" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    '<rect x="3" y="4" width="15" height="17" rx="2"/><path d="M7 2.2v3.4M10.5 2.2v3.4M14 2.2v3.4M6.5 10h8M6.5 13.5h5M6.5 17h4"/></g>' +
    '<g class="v4c-bulb"><path d="M17.5 10.8a4.3 4.3 0 0 0-2.4 7.9v1.2h4.8v-1.2a4.3 4.3 0 0 0-2.4-7.9z" fill="#fff"/>' +
    '<path d="M15.6 21.4h3.8M16.5 23h2" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/></g>' +
    '<g class="v4c-clock" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
    '<circle cx="17.5" cy="16" r="4.8"/><path d="M17.5 13.4V16l1.8 1.2"/></g></svg>');

  var box = $('<form id="v4c-suggest" role="dialog" aria-labelledby="v4c-suggest-title" hidden>').html(
    '<div class="v4c-suggest-head"><strong id="v4c-suggest-title">Suggestion box</strong>' +
    '<button type="button" class="v4c-suggest-close" title="Close" aria-label="Close">&times;</button></div>' +
    '<p>Share your suggestions, bugs and complaints, and I will get to them if they make sense. ' +
    'Your username is attached to these so if you abuse it, I\'ll know. <img class="v4c-suggest-emote" alt="/pointer" title="/pointer"></p>' +
    '<textarea class="form-control" rows="5" aria-label="Your message" placeholder="What is on your mind?"></textarea>' +
    '<div class="v4c-suggest-picture" hidden><img alt="Your screenshot">' +
    '<button type="button">Remove screenshot</button></div>' +
    '<div class="v4c-suggest-foot"><span class="v4c-suggest-hint">Ctrl+V to attach a screenshot</span>' +
    '<span class="v4c-suggest-count"></span>' +
    '<button type="submit" class="btn btn-sm btn-primary">Send</button></div>' +
    '<p class="v4c-suggest-note" role="status"></p>').appendTo("body");

  // Only for people signed in to a CyTube account, which is known once the room has connected
  function mayUse() { return CLIENT.logged_in && !CLIENT.guest; }
  function drawAccess() {
    button.prop("hidden", !mayUse());
    if (!mayUse()) close();
  }

  var text = box.find("textarea").attr("maxlength", MOST);
  var note = box.find(".v4c-suggest-note");
  var submit = box.find("[type=submit]");
  var shown = box.find(".v4c-suggest-picture");

  function say(message) { note.text(message || ""); }
  function isOpen() { return !box.prop("hidden"); }

  function match() {
    box.find(".v4c-suggest-count").text(text.val().length + " / " + MOST);
    submit.prop("disabled", sending || !text.val().trim()).text(sending ? "Sending..." : "Send");
    shown.prop("hidden", !picture);
    if (picture) shown.find("img").attr("src", picture.url);
  }

  // Under the button, or across the top of a phone
  function place() {
    if (!isOpen()) return;
    var at = button[0].getBoundingClientRect();
    var width = box.outerWidth();
    var right = document.documentElement.clientWidth;
    var left = Math.max(10, Math.min(at.left + at.width / 2 - width / 2, right - width - 10));
    box.css({ left: left, top: right < 768 ? 10 : Math.max(10, at.bottom) });
  }

  // The room's own /pointer, once its emotes have loaded
  function drawEmote() {
    var emote = (CHANNEL.emotes || []).filter(function (each) { return each.name === EMOTE; })[0];
    box.find(".v4c-suggest-emote").prop("hidden", !emote).attr("src", emote ? emote.image.trim() : null);
  }

  function open() {
    if (!mayUse() || secondsLeft() > 0) return;
    drawEmote();
    box.prop("hidden", false);
    button.attr("aria-expanded", "true");
    say("");
    match();
    place();
    text.trigger("focus");
  }

  function close() {
    if (!isOpen()) return;
    box.prop("hidden", true); // keeps what was typed
    button.attr("aria-expanded", "false");
  }

  /* --- The wait --- */

  function secondsLeft() {
    var until = Number(getOrDefault(KEY, 0)) || 0;
    // Never longer than the wait, even if the computer's clock was changed
    return Math.min(WAIT * 60, Math.ceil((until - Date.now()) / 1000));
  }

  function drawWait() {
    clearTimeout(timer);
    var left = secondsLeft();
    var waiting = left > 0;
    button.toggleClass("v4c-waiting", waiting)
      .attr({ title: waiting ? WAIT_TIP : TIP, "aria-label": waiting ? WAIT_TIP : TIP, "aria-disabled": String(waiting) });
    if (waiting) timer = setTimeout(drawWait, Math.min(left, 30) * 1000);
  }

  function startWait(seconds) {
    setOpt(KEY, Date.now() + seconds * 1000);
    drawWait();
  }

  /* --- Screenshots --- */

  function toBlob(canvas, quality) {
    return new Promise(function (done) { canvas.toBlob(done, "image/jpeg", quality); });
  }

  function shrink(file) {
    var url = URL.createObjectURL(file);
    var img = new Image();
    return new Promise(function (done, fail) {
      img.onload = done;
      img.onerror = fail;
      img.src = url;
    }).then(function () {
      var scale = Math.min(1, SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      function attempt(quality) {
        var canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        var draw = canvas.getContext("2d");
        draw.fillStyle = "#fff"; // JPEG has no see-through parts
        draw.fillRect(0, 0, canvas.width, canvas.height);
        draw.drawImage(img, 0, 0, canvas.width, canvas.height);
        return toBlob(canvas, quality).then(function (blob) {
          if (!blob) throw new Error("no picture");
          if (blob.size <= SIZE) return blob;
          if (quality > 0.6) return attempt(quality - 0.15);
          scale *= 0.75;
          return attempt(quality);
        });
      }
      return attempt(0.85);
    }).then(function (blob) {
      return new Promise(function (done, fail) {
        var reader = new FileReader();
        reader.onload = function () {
          done({ url: reader.result, data: reader.result.slice(reader.result.indexOf(",") + 1) });
        };
        reader.onerror = fail;
        reader.readAsDataURL(blob);
      });
    }).finally(function () { URL.revokeObjectURL(url); });
  }

  box.on("paste", function (e) {
    var data = e.originalEvent.clipboardData;
    var file = Array.prototype.filter.call((data && data.files) || [], function (each) {
      return each.type.indexOf("image/") === 0;
    })[0];
    if (!file || sending) return; // text goes in as usual
    e.preventDefault();
    var turn = ++pasted;
    say("Adding the screenshot...");
    shrink(file).then(function (ready) {
      if (turn !== pasted) return;
      picture = ready;
      say("");
    }, function () {
      if (turn === pasted) say("That picture could not be read.");
    }).then(function () {
      match();
      place();
    });
  });

  shown.find("button").on("click", function () {
    pasted++;
    picture = null;
    match();
    text.trigger("focus");
  });

  /* --- Sending --- */

  box.on("submit", function (e) {
    e.preventDefault();
    var message = text.val().trim();
    if (sending || !message) return;
    if (!mayUse()) return say("Sign in to your account first.");
    sending = true;
    say("");
    match();
    fetch(SERVICE, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: CLIENT.name, message: message, screenshot: picture ? picture.data : undefined })
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (answer) {
        if (response.ok) {
          text.val("");
          picture = null;
          pasted++;
          close();
          startWait(answer.wait || WAIT * 60);
        } else if (response.status === 429 && answer.wait) {
          startWait(answer.wait);
          say("Not sent yet. You can send one every " + WAIT + " minutes, so try again in " +
            Math.ceil(answer.wait / 60) + " min.");
        } else {
          say(answer.error || "It could not be sent. Try again in a minute.");
        }
      });
    }).catch(function () {
      say("It could not be sent. Check your connection and try again.");
    }).then(function () {
      sending = false;
      match();
    });
  });

  /* --- Opening and closing --- */

  button.on("click", function () { if (isOpen()) close(); else open(); });
  box.find(".v4c-suggest-close").on("click", function () {
    close();
    button.trigger("focus");
  });
  text.on("input", match);
  // The room's own keyboard and paste shortcuts stay out of the box
  box.on("keydown keyup keypress paste", function (e) {
    e.stopPropagation();
    if (e.type === "keydown" && e.key === "Escape") {
      close();
      button.trigger("focus");
    }
  });
  document.addEventListener("mousedown", function (e) {
    if (isOpen() && !box[0].contains(e.target) && !button[0].contains(e.target)) close();
  });
  window.addEventListener("resize", place);
  window.addEventListener("scroll", place, { passive: true });
  window.addEventListener("storage", drawWait); // sent from another tab

  // Everything in this bar floats to the right, so what comes first is furthest right. labs-menu.js
  // moves its button once the clocks are there.
  var bar = document.getElementById("nav-collapsible");
  function follow() {
    var labs = document.getElementById("v4c-labs");
    if (labs && labs.parentNode === bar) {
      if (labs.previousElementSibling !== button[0]) button.insertBefore(labs);
    } else if (!button[0].isConnected) {
      button.appendTo(bar);
    }
  }
  if (bar) new MutationObserver(follow).observe(bar, { childList: true });
  if (bar) follow();
  drawWait();
  drawAccess();
  // After CyTube's own handler, which saves who it is
  socket.on("login", function () { setTimeout(drawAccess, 0); });
})();
