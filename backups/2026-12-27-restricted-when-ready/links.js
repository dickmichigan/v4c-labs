/*
 * Hides the links of raw videos, to stop casual copying.
 *
 * Always, and from everyone: the temporary copies of restricted YouTube videos (restricted.js).
 * Shelved for now, because LONG_VIDEOS is false: long raw videos, from regular viewers.
 *
 * This is not protection. CyTube still sends every link to every browser, because that is
 * how the video plays, so browser tools and bots can still find it.
 *
 * Long raw videos are those of 10 minutes or longer, and ones with no known length, such as live
 * streams. Mods (rank 2 and up) see every link, and people see the links of videos that they
 * added themselves. For hidden links:
 *   - titles in the playlist, library search and recent videos can't be clicked or copied as links
 *   - CyTube's "Retrieve playlist links" window leaves those videos out
 *   - the browser's right-click menu, with "Save video as", doesn't open on the video
 *   - a title that is itself a link shows as "Raw video"
 *
 * room.css has the matching HIDDEN VIDEO LINKS section. To turn this off, delete the line in
 * room.js that loads this file.
 */
(function () {
  if (window.RoomLinks) return;
  window.RoomLinks = true;

  var LONG_VIDEOS = false; // set to true to hide those too
  var COPIES = "https://roitest2-videos-4d8b8c.fly.dev/v/"; // the same as in restricted.js
  var MIN_SECONDS = 10 * 60;
  var RAW = ["fi", "hl", "cm", "rt"]; // files, HLS streams, custom manifests and RTMP streams
  var lists = document.getElementById("rightpane");

  /* --- Which videos to hide --- */

  function isHidden(media, addedBy) {
    if (media && String(media.id).indexOf(COPIES) === 0) return true;
    if (!LONG_VIDEOS || !media || RAW.indexOf(media.type) === -1) return false;
    if (media.seconds > 0 && media.seconds < MIN_SECONDS) return false;
    if (CLIENT.rank >= 2) return false;
    return !(CLIENT.name && addedBy === CLIENT.name);
  }

  function addedBy(item) {
    // The v4c script saves the name on the item. Before it loads, only the hover text has it.
    var name = item.data("blame");
    if (name) return name;
    var text = item.attr("title") || item.attr("data-original-title") || "";
    return text.replace(/^Added by: /, "");
  }

  // Recent videos only keep the link, the length as text, and the name
  function recentMedia(item, link) {
    var seconds = item.find(".qe_time").text().split(":").reduce(function (total, part) {
      return total * 60 + Number(part);
    }, 0);
    var type = null;
    try { type = parseMediaLink(link).type; } catch (e) {}
    return { id: link, type: type, seconds: seconds || 0 };
  }

  /* --- Titles in the lists --- */

  function draw(title) {
    var item = $(title).closest("li");
    var link = title.getAttribute("href") || $(title).data("v4cLink");
    if (!link) return;
    var recent = item.hasClass("recent_entry");
    var hide = recent
      ? isHidden(recentMedia(item, link), item.find(".qe_blame").text().split(" ")[0])
      : isHidden(item.data("media"), addedBy(item));

    if (hide && title.hasAttribute("href")) {
      // Kept out of the page itself, for if the viewer signs in or becomes a mod
      $(title).data({ v4cLink: link, v4cTitle: title.innerHTML });
      title.removeAttribute("href");
      if (isLink(title.textContent)) title.textContent = "Raw video";
      // The v4c script's YouTube pictures read the link on hover, and fail without one
      $(title).addClass("has_thumbnail").off("mouseenter");
    } else if (!hide && !title.hasAttribute("href")) {
      title.setAttribute("href", link);
      if (title.textContent === "Raw video") title.innerHTML = $(title).data("v4cTitle");
    }
  }

  function isLink(text) { return /[a-z]+:\/\//i.test(text); }

  function drawAll() {
    if (lists) $(lists).find("li .qe_title").each(function () { draw(this); });
    drawPlaying();
  }

  if (lists) {
    new MutationObserver(function (records) {
      records.forEach(function (record) {
        $(record.addedNodes).each(function () {
          if (this.nodeType === 1) $(this).find(".qe_title").addBack(".qe_title").each(function () { draw(this); });
        });
      });
    }).observe(lists, { childList: true, subtree: true });
  }

  /* --- The video that is playing --- */

  var current = document.getElementById("currenttitle");

  function isPlayingHidden() {
    var item = $("#queue > .queue_active");
    return isHidden(item.data("media"), addedBy(item));
  }

  function drawPlaying() {
    if (!current || !isLink(current.textContent) || !isPlayingHidden()) return;
    current.textContent = "Raw video";
    // The browser tab has the title too. CyTube puts PAGETITLE back there after a chat alert.
    var title = $("#queue > .queue_active").data("media").title;
    PAGETITLE = PAGETITLE.replace(title, function () { return "Raw video"; });
    document.title = document.title.replace(title, function () { return "Raw video"; });
  }

  if (current) new MutationObserver(drawPlaying).observe(current, { childList: true });

  // On the way down, so that it runs before the player's own code. Mobile browsers open the
  // same menu with a long press.
  document.addEventListener("contextmenu", function (e) {
    if (e.target.closest("#videowrap video, #videowrap .video-js") && isPlayingHidden()) e.preventDefault();
  }, true);

  /* --- "Retrieve playlist links" --- */

  $("#getplaylist").on("click", function () {
    // CyTube's own click handler ran just before this one, so its window is open by the time
    // this gets the same playlist
    socket.once("playlist", function (items) {
      var links = items.filter(function (item) {
        return !isHidden(item.media, item.queueby);
      }).map(function (item) { return formatURL(item.media); });
      $(".modal h3").filter(function () { return $(this).text() === "Playlist URLs"; })
        .closest(".modal-content").find(".modal-body input").val(links.join(","));
    });
  });

  /* --- Start --- */

  // Signing in or changing rank changes which links the viewer can see
  socket.on("rank", drawAll);
  socket.on("login", drawAll);
  drawAll();
})();
