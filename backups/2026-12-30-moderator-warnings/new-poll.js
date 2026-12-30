/*
 * The box for making a new poll, which opens from the Poll button.
 *
 * It opens with 5 empty options instead of CyTube's 2. Options left empty are not sent, and Add
 * Option still adds more. On phones and other narrow windows, where the box opens far below the
 * button, the page also moves down to it.
 *
 * To remove it, delete the line in room.js that loads this file.
 */
(function () {
  if (window.RoomNewPoll) return;
  window.RoomNewPoll = true;

  var OPTIONS = 5;
  var STACKED = "(max-width: 991px)"; // CyTube stacks the columns at this width

  // CyTube's own click handler was added first, so the box is already there when this runs
  $("#newpollbtn").on("click", function () {
    var menu = $("#pollwrap > .poll-menu");
    if (!menu.length) return;

    var options = menu.find(".poll-menu-option");
    var add = options.last().next("button"); // Add Option
    for (var i = options.length; i < OPTIONS; i++) add.trigger("click");

    if (!matchMedia(STACKED).matches) return;
    var polls = document.getElementById("pollwrap");
    polls.scrollTop = 0; // the new box is always first
    polls.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start" // CHAT NOTICES in room.css keeps it clear of the top bar
    });
  });
})();
