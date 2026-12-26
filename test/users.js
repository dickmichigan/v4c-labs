/*
 * The user list on phones: a narrow strip that widens when tapped, and one box over the
 * chat with a user's picture, bio and options.
 *
 * The first tap on the list widens it. Tapping a name then opens that user's box, and so
 * does tapping a name in the chat. While a box is open, a tap anywhere else only closes it.
 * Otherwise, a tap outside the list narrows it again.
 *
 * The box replaces two popups that overlapped on phones: CyTube's menu and its profile card
 * for a mouse pointer. Its buttons run the menu's own buttons, so the options are the same.
 *
 * The widths and looks are in the USER LIST ON MOBILE section of room.css, which hides those
 * two popups on phones. To remove this, delete that section and the line in room.js that
 * loads this file.
 */
(function () {
  if (window.V4CUsers) window.V4CUsers.destroy();

  var list = document.getElementById("userlist");
  var chat = document.getElementById("chatwrap");
  var messages = document.getElementById("messagebuffer");
  if (!list || !chat || !messages) return;

  var WIDE = "v4c-users-open"; // on the body while the list is widened
  var phone = window.matchMedia("(max-width: 767px)");
  var box = null; // the open user box
  var user = null; // { entry, name, menu, options, expanded } for the open box

  function isWide() { return document.body.classList.contains(WIDE); }

  function make(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  /* --- What goes in the box --- */

  function buildHeader(entry) {
    var header = make("div", "v4c-user-header");
    var profile = entry.data("profile") || {};
    var meta = entry.data("meta") || {};
    var image = (profile.image || "").replace(/^http:/i, "https:");

    // The v4c script only allows pictures from certain sites
    if (image && (!window.trustAvatar || trustAvatar(image))) {
      var picture = make("img");
      picture.alt = "";
      picture.onerror = function () { $(picture).remove(); };
      picture.src = image;
      header.appendChild(picture);
    }

    var about = make("div");
    var name = make("strong", entry.children()[1].className, user.name); // keeps its color
    about.appendChild(name);
    // CyTube only sends these two to people allowed to see them
    if (meta.ip) about.appendChild(make("em", "", meta.ip));
    if (meta.aliases) about.appendChild(make("em", "", "aliases: " + meta.aliases.join(", ")));
    header.appendChild(about);
    return header;
  }

  function buildBio(entry) {
    var text = (entry.data("profile") || {}).text;
    if (!text) return null;
    var bio = make("div", "v4c-user-bio");
    // The v4c script puts a copy with working links in the menu
    var linked = $(user.menu).children("div").not(".actions, .btn-group-vertical, .pfp-image");
    if (linked.length) $(bio).append(linked.first().contents().clone());
    else bio.textContent = text;
    bio.addEventListener("click", function (e) {
      if (e.target.closest("a")) return;
      user.expanded = !user.expanded;
      fitBio();
    });
    return bio;
  }

  function buildOptions() {
    var options = make("div", "v4c-user-options");
    $(user.menu).find("button").each(function () {
      var original = this;
      if (original.style.display === "none") return; // such as Unmute for someone not muted
      var button = make("button", "", original.textContent);
      button.type = "button";
      if (original.classList.contains("btn-success")) button.className = "v4c-green";
      if (original.classList.contains("btn-warning")) button.className = "v4c-orange";
      button.addEventListener("click", function () {
        $(original).triggerHandler("click");
        if (original.textContent === "Private Message") closeBox();
        else if (box) refresh(); // the label may have changed
      });
      options.appendChild(button);
    });
    return options;
  }

  function optionLabels(menu) {
    return $(menu).find("button").map(function () {
      return this.textContent + this.style.display;
    }).get().join("|");
  }

  function fill() {
    var entry = user.entry;
    user.menu = entry.find(".user-dropdown")[0];
    user.options = optionLabels(user.menu);
    box.textContent = "";
    box.appendChild(buildHeader(entry));
    var bio = buildBio(entry);
    if (bio) box.appendChild(bio);
    box.appendChild(buildOptions());
    fitBio();
  }

  function fitBio() {
    var bio = box.querySelector(".v4c-user-bio");
    if (!bio) return;
    bio.classList.remove("v4c-short", "v4c-cut");
    if (user.expanded) return;
    bio.classList.add("v4c-short");
    if (bio.scrollHeight > bio.clientHeight + 2) bio.classList.add("v4c-cut");
  }

  // Keeps the box current when the user's status changes or the list is rebuilt
  function refresh() {
    if (!box) return;
    if (!list.contains(user.entry[0])) {
      var entry = findUserlistItem(user.name);
      if (!entry) { closeBox(); return; } // they left
      user.entry = entry;
    }
    var menu = user.entry.find(".user-dropdown")[0];
    if (menu === user.menu && optionLabels(menu) === user.options) return;
    var scrolled = box.scrollTop;
    fill();
    box.scrollTop = scrolled;
  }

  /* --- Opening and closing --- */

  // Covers the messages exactly, up to the edge of the list
  function place() {
    if (!box) return;
    var area = messages.getBoundingClientRect();
    var users = list.getBoundingClientRect();
    var from = chat.getBoundingClientRect();
    var left = area.left;
    var right = area.right;
    if (users.width) {
      if (users.left > area.left) right = Math.min(right, users.left);
      else left = Math.max(left, users.right);
    }
    box.style.left = left - from.left + "px";
    box.style.top = area.top - from.top + "px";
    box.style.width = right - left + "px";
    box.style.height = area.height + "px";
    fitBio();
  }

  function openBox(entry) {
    closeBox();
    user = { entry: entry, name: entry.data("name"), expanded: false };
    box = make("div");
    box.id = "v4c-user";
    box.addEventListener("touchmove", onSwipe, { passive: false });
    chat.appendChild(box);
    document.body.classList.add("v4c-user-shown");
    fill();
    place();
  }

  function closeBox() {
    if (!box) return;
    $(box).remove();
    box = null;
    user = null;
    document.body.classList.remove("v4c-user-shown");
  }

  function closeAll() {
    closeBox();
    document.body.classList.remove(WIDE);
  }

  /* --- Taps --- */

  function swallow(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  function onTap(e) {
    if (!phone.matches || !e.isTrusted) return;
    var target = e.target;
    if (box) {
      if (box.contains(target)) return;
      swallow(e);
      closeBox();
      return;
    }
    if (list.contains(target)) {
      swallow(e); // keeps CyTube's own menu closed
      if (!isWide()) {
        document.body.classList.add(WIDE);
        return;
      }
      var item = target.closest(".userlist_item");
      if (item) openBox($(item));
      return;
    }
    // A long press on a name in the chat mentions them, so only a tap opens the box
    if (e.type === "click" && messages.contains(target) && target.closest(".user-link")) {
      var entry = findUserlistItem(target.closest(".user-link").textContent);
      if (!entry) return;
      swallow(e);
      openBox(entry);
    }
  }

  // Stops the tap that closes the box from also putting the cursor in the chat box
  function onPress(e) {
    if (box && phone.matches && !box.contains(e.target)) e.preventDefault();
  }

  function onTouch(e) {
    if (!box && isWide() && !list.contains(e.target)) closeAll();
  }

  // When everything in the list or box already fits, a swipe would scroll the page instead
  function onSwipe(e) {
    var area = e.currentTarget;
    if (area === list && !isWide()) return;
    if (area.scrollHeight <= area.clientHeight && e.cancelable) e.preventDefault();
  }

  function onScreenChange() { if (!phone.matches) closeAll(); }

  var listChanges = new MutationObserver(refresh);
  listChanges.observe(list, { childList: true, subtree: true });
  var sizes = new ResizeObserver(place);
  [chat, messages, list].forEach(function (el) { sizes.observe(el); });

  document.addEventListener("click", onTap, true);
  document.addEventListener("contextmenu", onTap, true);
  document.addEventListener("mousedown", onPress, true);
  document.addEventListener("pointerdown", onTouch, true);
  list.addEventListener("touchmove", onSwipe, { passive: false });
  window.addEventListener("blur", closeAll); // tapping the video leaves the page for its player
  phone.addEventListener("change", onScreenChange);

  window.V4CUsers = {
    destroy: function () {
      closeAll();
      listChanges.disconnect();
      sizes.disconnect();
      document.removeEventListener("click", onTap, true);
      document.removeEventListener("contextmenu", onTap, true);
      document.removeEventListener("mousedown", onPress, true);
      document.removeEventListener("pointerdown", onTouch, true);
      list.removeEventListener("touchmove", onSwipe);
      window.removeEventListener("blur", closeAll);
      phone.removeEventListener("change", onScreenChange);
      delete window.V4CUsers;
    }
  };
})();
