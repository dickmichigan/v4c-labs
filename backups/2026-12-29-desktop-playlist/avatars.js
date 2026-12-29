/*
 * Hides a user's picture when its link is broken, as if they had none.
 *
 * In the top bar, your name gets the same icon that people without a picture have. In the menu
 * that the v4c script opens from a name in chat, and on CyTube's profile card, the picture is
 * removed with the space around it. users.js does the same for its own box.
 *
 * To remove this, delete the line in room.js that loads this file.
 */
(function () {
  if (window.RoomAvatars) return;
  window.RoomAvatars = true;

  var PICTURES = ".profile-button > a > img, .pfp-image > img, .profile-box > .profile-image";

  function hide(picture) {
    var button = picture.closest(".profile-button");
    if (button) {
      $(picture).replaceWith('<span class="glyphicon glyphicon-user"></span>');
      button.classList.remove("profile-button"); // the v4c script's spacing for a picture
    } else {
      $(picture.closest(".pfp-image") || picture).remove();
    }
  }

  // An image's error event doesn't bubble, but it can be caught on the way down
  document.addEventListener("error", function (e) {
    if (e.target instanceof Element && e.target.matches(PICTURES)) hide(e.target);
  }, true);

  // Any that failed before this file loaded
  $(PICTURES).each(function () {
    if (this.complete && !this.naturalWidth) hide(this);
  });
})();
