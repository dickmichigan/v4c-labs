/*
 * Poll History: a thin bar under the main poll that shows and hides the last 10 closed polls.
 *
 * CyTube leaves closed polls on the page, under the open one, until the viewer refreshes. This keeps
 * only the main poll there: the open one, or the one that closed last until a new one opens or the
 * viewer closes its box. The others are under the bar, which starts closed. The viewer's browser
 * remembers whether it was left open.
 *
 * The polls are in the database, so they are still there after a refresh. supabase/polls/table.sql
 * sets that up. When a poll closes, the browser of whoever opened it saves it. The others wait a few
 * seconds, and save it only if it isn't there yet. CyTube gives each poll its own time, down to the
 * millisecond, so the same poll is never saved or shown twice. A poll that closes while nobody
 * with this file is in the room isn't saved.
 *
 * Moderators have a Copy button on each of them, which opens the box for making a poll, filled in.
 *
 * It is part of Betterer Polls (betterer-polls.js). With that off, there is no bar and closed polls stay
 * on the page until a refresh, as CyTube has it. This browser still saves them.
 *
 * The styles are in the POLL HISTORY section of room.css. To remove it, delete that section and the
 * line in room.js that loads this file.
 */
(function () {
  var wrap = document.getElementById("pollwrap");
  if (window.RoomPollHistory || !wrap || !window.socket) return;
  window.RoomPollHistory = true;

  var SERVICE = "https://fpwzedjhwlpdnjwottwm.supabase.co/rest/v1/rpc/";
  var KEY = "sb_publishable_SOI2ih6qGkN3uUiEPX7ncw_JB2Nv0lQ"; // meant to be public
  var KEEP = 10; // the same as in table.sql
  var MAX_TEXT = 500; // characters, the same as in table.sql
  var OPEN_KEY = CHANNEL.name + "_pollHistory";
  // The v4c script only shows pictures from these places
  var PICTURE = /^https:\/\/(?:(?:cdn\.discordapp\.com|media\.discordapp\.net)\/attachments\/\d+\/\d+\/[^\s\0\\\/:*?"<>|]+|v4cup\.b-cdn\.net\/store\/.+|i\.ibb\.co\/[A-Za-z0-9]{1,12}\/[^\s\0\\\/:*?"<>|]+)\.(?:jpe?g|gif|png|webp)/i;

  // Polls look like the database's rows: { opened_at, opener, title, options: [{ text, votes }] }
  var saved = []; // from the database
  var seen = []; // closed while this page was open
  var current = null; // the open one, also when the viewer has closed its box
  var stale = false; // whether votes may have been missed, after losing the connection
  var status = "Loading..."; // under the bar while there are no polls to show
  var isOpen = getOrDefault(OPEN_KEY, false) === true;

  /* --- Reading CyTube's polls --- */

  // CyTube sends titles and options as HTML. A document of its own doesn't load or run any of it.
  function toText(html) {
    var body = new DOMParser().parseFromString(String(html), "text/html").body;
    // Pictures and emotes that the v4c script has already put in go back to how they were typed
    body.querySelectorAll("img.poll-img").forEach(function (img) {
      img.replaceWith("[img](" + img.getAttribute("src") + ")");
    });
    body.querySelectorAll("img.channel-emote").forEach(function (img) { img.replaceWith(img.title); });
    return body.textContent.replace(/\0/g, "").trim().slice(0, MAX_TEXT);
  }

  function votes(count) { return /^\d+$/.test(count) ? Number(count) : String(count); } // "?" while hidden

  function fromServer(data) {
    return {
      opened_at: data.timestamp,
      opener: String(data.initiator),
      title: toText(data.title),
      options: data.options.map(function (option, i) {
        return { text: toText(option), votes: votes(data.counts[i]) };
      })
    };
  }

  function timeOf(box) { return $(box).find(".label").last().data("timestamp"); }

  // For the poll that was already on the page when this file loaded
  function fromPage(box) {
    var label = $(box).find(".label").last();
    return {
      opened_at: timeOf(box),
      // Polls that the v4c script made have the name only in the label's text
      opener: label.data("initiator") || (/^Polled by (\S+) at /.exec(label.text()) || ["", "?"])[1],
      title: toText($(box).children("h3").html()),
      options: $(box).children(".option").get().map(function (option) {
        var text = $(option).clone();
        var count = text.children("button").remove().text();
        return { text: toText(text.html()), votes: votes(count) };
      })
    };
  }

  /* --- The database --- */

  function call(name, body) {
    return fetch(SERVICE + name, {
      method: "POST",
      keepalive: true, // so that it still arrives when the page is closed
      headers: { "Content-Type": "application/json", apikey: KEY },
      body: JSON.stringify(body)
    }).then(function (response) {
      if (!response.ok) throw new Error(name + ": " + response.status);
      return response;
    });
  }

  function load() {
    return call("poll_history", { in_room: CHANNEL.name.toLowerCase() }).then(function (response) {
      return response.json();
    }).then(function (rows) {
      saved = rows;
      status = "No old polls yet";
      draw();
    });
  }

  function has(polls, time) {
    return polls.some(function (poll) { return poll.opened_at === time; });
  }

  function save(poll) {
    return call("save_poll", {
      in_room: CHANNEL.name.toLowerCase(),
      in_opened_at: poll.opened_at,
      in_opener: poll.opener,
      in_title: poll.title,
      in_options: poll.options
    });
  }

  function warn(e) {
    console.warn("Poll History could not reach the database", e);
    if (saved.length) return;
    status = "The old polls could not be loaded";
    draw();
  }

  function finish(poll) {
    if (!has(seen, poll.opened_at)) seen = [poll].concat(seen).slice(0, KEEP);
    draw();
    var complete = !stale && poll.options.every(function (option) { return typeof option.votes === "number"; });
    if (complete && poll.opener === CLIENT.name) {
      save(poll).catch(warn);
      return;
    }
    // Moderators go first, and everyone at a different moment, so that one of them is enough
    var wait = hasPermission("pollctl") ? 1500 + Math.random() * 3000 : 6000 + Math.random() * 10000;
    setTimeout(function () {
      load().then(function () {
        if (complete && !has(saved, poll.opened_at)) return save(poll);
      }).catch(warn);
    }, wait);
  }

  /* --- The bar and the polls under it --- */

  var bar = $('<button type="button" id="v4c-poll-history" class="well" aria-expanded="false">Poll History' +
    '<svg viewBox="0 0 10 6" width="10" height="6" aria-hidden="true"><path d="M0 0h10L5 6z" fill="currentColor"/></svg></button>');

  // Copy, for moderators. It does what the v4c script's Copy does on newer polls: it opens the box for
  // making a poll and fills it in. After that, new-poll.js moves a picture's link to the box's own field.
  function copy(poll) {
    showPollMenu();
    var menu = $(wrap).children(".poll-menu").first();
    var add = menu.find(".poll-menu-option").last().next("button"); // Add Option
    while (menu.find(".poll-menu-option").length < poll.options.length) add.trigger("click");
    menu.children("input.form-control").first().val(poll.title); // the title's box
    menu.find(".poll-menu-option").each(function (i) {
      $(this).val(i < poll.options.length ? poll.options[i].text : "");
    });

    // The new box is above the old polls, so it can be out of sight
    wrap.scrollTop = 0;
    if (wrap.getBoundingClientRect().top >= 70) return; // the top bar
    wrap.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start"
    });
  }

  // Links, emotes and the v4c script's pictures. Everything else stays plain text.
  function fill(element, text) {
    text.split(/(\[img\]\(https:\/\/[^\s)]+\)|https?:\/\/[^\s<>"]+)/).forEach(function (part, i) {
      var url = part.replace(/^\[img\]\(|\)$/g, "");
      if (i % 2 === 0) element.append($("<span>").html(execEmotes($("<span>").text(part).html())).contents());
      else if (part[0] === "[" && PICTURE.test(url)) {
        $('<img class="poll-img" alt="">').on("error", function () { $(this).remove(); }).attr("src", url).appendTo(element);
      } else if (part[0] === "[") element.append(document.createTextNode(part));
      else $('<a target="_blank" rel="noopener noreferrer">').attr("href", part).text(part).appendTo(element);
    });
    return element;
  }

  function when(time) {
    var date = new Date(time);
    var clock = date.toTimeString().split(" ")[0];
    var today = date.toDateString() === new Date().toDateString();
    return today ? clock : (date.getMonth() + 1) + "/" + date.getDate() + " " + clock;
  }

  // The same parts as CyTube's own closed polls, without the x. Copy has the same classes as the v4c
  // script's, which MODERATOR POLL BUTTONS in room.css goes by.
  function box(poll) {
    var well = $('<div class="well muted v4c-old-poll">');
    if (hasPermission("pollctl")) {
      $('<button type="button" class="btn btn-purple btn-sm pull-right copy">').text("Copy")
        .on("click", function () { copy(poll); }).appendTo(well);
    }
    fill($("<h3>"), poll.title).appendTo(well);
    poll.options.forEach(function (option) {
      var row = $('<div class="option">').appendTo(well);
      $('<button type="button" class="btn btn-default btn-sm" disabled>').text(option.votes).appendTo(row);
      fill(row, option.text);
    });
    $('<span class="label label-default pull-right">').text(when(poll.opened_at))
      .attr("title", "Poll opened by " + poll.opener + ", " + new Date(poll.opened_at).toLocaleString()).appendTo(well);
    return well[0];
  }

  var drawn = ""; // what is under the bar now
  var away = []; // CyTube's own closed polls that were taken off the page, newest first

  function draw() {
    // The newest of CyTube's polls is first. The older ones are under the bar instead.
    var own = $(wrap).children(".well:not(.poll-menu, .v4c-old-poll, #v4c-poll-history)");
    if (document.documentElement.classList.contains("v4c-old-polls")) {
      bar.detach();
      $(wrap).children(".v4c-old-poll").remove();
      $(wrap).append(away);
      away = [];
      drawn = "";
      watcher.takeRecords();
      return;
    }
    away = own.slice(1).detach().get().concat(away).slice(0, KEEP);
    if (bar[0].parentNode !== wrap) bar.appendTo(wrap); // CyTube puts everything of its own above it

    var main = own.length ? timeOf(own[0]) : null;
    var list = saved.concat(seen.filter(function (poll) { return !has(saved, poll.opened_at); }))
      .filter(function (poll) { return poll.opened_at !== main && !(current && poll.opened_at === current.opened_at); })
      .sort(function (a, b) { return b.opened_at - a.opened_at; })
      .slice(0, KEEP);

    var now = isOpen ? JSON.stringify(list) + status + hasPermission("pollctl") : "closed";
    if (now !== drawn) {
      drawn = now;
      bar.attr("aria-expanded", String(isOpen));
      $(wrap).children(".v4c-old-poll").remove();
      if (isOpen) {
        bar.after(list.length ? list.map(box) : $('<div class="well muted v4c-old-poll">').text(status));
      }
    }
    watcher.takeRecords(); // these changes were its own
  }

  bar.on("click", function () {
    isOpen = !isOpen;
    setOpt(OPEN_KEY, isOpen);
    draw();
  });

  // A poll's x takes its box off the page, and the poll then belongs under the bar
  var watcher = new MutationObserver(draw);

  // After CyTube's own handlers, which have changed the page by now
  socket.on("newPoll", function (data) {
    var last = current;
    current = fromServer(data);
    if (last && last.opened_at !== current.opened_at) finish(last);
    stale = false;
    draw();
  });
  socket.on("updatePoll", function (data) {
    if (!current) return;
    current.options.forEach(function (option, i) { option.votes = votes(data.counts[i]); });
    stale = false;
  });
  socket.on("closePoll", function () {
    var last = current;
    current = null;
    if (last) finish(last);
    else draw();
  });
  document.addEventListener("v4c-polls-option", draw);
  // Who has Copy, after CyTube has saved the change
  socket.on("rank", draw);
  socket.on("setPermissions", draw);
  socket.on("emoteList", function () {
    drawn = "";
    draw();
  });
  socket.on("disconnect", function () { stale = true; });
  // Polls may have closed in the meantime
  socket.on("connect", function () { load().catch(warn); });

  var active = $(wrap).children(".well.active")[0];
  if (active) current = fromPage(active);
  watcher.observe(wrap, { childList: true });
  draw();
  load().catch(warn);
})();
