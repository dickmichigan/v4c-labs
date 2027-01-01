/*
 * One box with a user's picture, bio and options, and the narrow user list on phones.
 *
 * On desktop, pointing at a name in the user list shows the box beside it, and it stays
 * while the mouse is on or near the list or the box. Clicking the name locks the box there
 * until a click outside it.
 *
 * The small arrow in the box's corner moves it into the user list, one name below, and back
 * over the chat. The choice is saved in the viewer's browser. In the list, the box is as wide
 * as the list, up to its normal width. While the list is narrower than DOCK_MIN, the box shows
 * over the chat, without the arrow, whatever the choice is.
 *
 * All of that is Smart User Info, an option in the labs menu (labs-menu.js) that starts turned on.
 * While it is off, desktop has CyTube's own two popups instead: the card that shows while pointing at
 * a name, and the menu that opens with a click. Phones always have this box.
 *
 * On phones the list is a narrow strip. The first tap widens it, and tapping a name then
 * opens that user's box over the messages. So does holding a name in the chat, while a tap on
 * one types it in the chat box, which reuse.js does. While a box
 * is open, tapping another name in the list switches to it, and a tap anywhere else only
 * closes it. Otherwise, a tap outside the list, or on the empty space in it, narrows it.
 * While typing, the strip is a column of dots instead, and none of these taps closes the
 * keyboard.
 *
 * The box replaces two popups that overlapped: CyTube's menu and its profile card. Its
 * buttons run the menu's own buttons, so the options are the same.
 *
 * The widths and looks are in the USER BOX and USER LIST ON MOBILE sections of room.css, and
 * the dots are in TYPING ON MOBILE. To remove this, delete those sections and the line in
 * room.js that loads this file.
 */
(function () {
  if (window.V4CUsers) window.V4CUsers.destroy();

  // Without its styles the box would land below the chat, with CyTube's popups still showing.
  // So CyTube's own popups stay until a room.css that has the USER BOX section is in use.
  var checks = 0;
  var waiting = setInterval(startWhenStyled, 250);
  window.V4CUsers = { destroy: function () { clearInterval(waiting); } };
  startWhenStyled();

  function startWhenStyled() {
    var styled = getComputedStyle(document.documentElement).getPropertyValue("--v4c-user-box");
    if (!styled && ++checks < 120) return;
    clearInterval(waiting);
    if (styled) start();
  }

  function start() {
    var list = document.getElementById("userlist");
    var chat = document.getElementById("chatwrap");
    var messages = document.getElementById("messagebuffer");
    if (!list || !chat || !messages) return;

    var WIDE = "v4c-users-open"; // on the body while the list is widened
    var READY = "v4c-users"; // on the body so that room.css hides the two old popups
    var OLD_POPUPS = "v4c-old-popups"; // with that one, while desktop keeps them
    var phone = window.matchMedia("(max-width: 767px)");
    var COLUMN = 110; // desktop width of one column of options
    var MIN_COLUMN = 96;
    var MAX_COLUMNS = 4;
    var SMART_KEY = CHANNEL.name + "_smartUserInfo";
    var DOCK_KEY = CHANNEL.name + "_userBoxInList"; // saved as "1" while the choice is the list
    var DOCK_MIN = 90; // px, the narrowest list that the box goes in
    var SLIM = 110; // px, a box in the list narrower than this has less space inside its edges
    var DOCK_DELAY = 120; // ms the mouse rests on a name before the box covers the ones below it
    var CROSS_DELAY = 200; // the same for the name between the box and its own, where the mouse passes
    var GRACE = 16; // px around the list and the box where the mouse still keeps it open
    var RETURN_DELAY = 150; // ms before names switch again after moving from the box to the list
    var HOLD_TIME = 450; // ms that a name in the chat is held on phones to open the box
    var HOLD_SLOP = 10; // px the finger can move meanwhile
    var NAME_MIDDLE = 18; // from the top of the box to the middle of the name in it
    var box = null; // the open user box
    var returning = 0; // timer, while that delay runs
    var broken = {}; // links of pictures that didn't load, so they aren't tried again
    var pointed = null; // the name under the mouse
    var fromBox = false; // the mouse was last in the box, not the list
    var keepKeyboard = false; // the current tap shouldn't close the phone's keyboard
    var hold = null; // while a name in the chat is held: { name, x, y, timer }
    var held = false; // the box was just opened by holding, so letting go shouldn't press anything
    var smart = getOrDefault(SMART_KEY, true) !== false; // Smart User Info
    var inList = loadChoice(); // the viewer's choice, even while the list is too narrow for it
    var moved = null; // where the mouse was when the arrow was clicked: { x, y }
    var user = null; // { entry, name, menu, options, expanded, locked, top } for the open box

    function isWide() { return document.body.classList.contains(WIDE); }

    // mobile.js adds this class while the phone's keyboard is open for the chat box
    function isTyping() { return document.body.classList.contains("v4c-typing"); }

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
      if (image && !broken[image] && (!window.trustAvatar || trustAvatar(image))) {
        var picture = make("img");
        picture.alt = "";
        picture.onerror = function () {
          broken[image] = true;
          $(picture).remove();
          place();
        };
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
        place();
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
          if (original.textContent === "Private Message") {
            closeBox();
            // The message window is hidden while typing in the chat box
            if (isTyping()) document.activeElement.blur();
          }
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
      box.appendChild(buildArrow());
      var bio = buildBio(entry);
      if (bio) box.appendChild(bio);
      box.appendChild(buildOptions());
    }

    /* --- In the user list or over the chat --- */

    function loadChoice() {
      try { return localStorage.getItem(DOCK_KEY) === "1"; } catch (e) { return false; }
    }

    function saveChoice() {
      try {
        if (inList) localStorage.setItem(DOCK_KEY, "1");
        else localStorage.removeItem(DOCK_KEY);
      } catch (e) {}
    }

    function canDock() { return !phone.matches && list.offsetWidth >= DOCK_MIN; }

    function buildArrow() {
      var arrow = make("button", "v4c-user-arrow");
      arrow.type = "button";
      arrow.addEventListener("mousedown", function (e) { e.preventDefault(); }); // keeps the cursor in the chat box
      arrow.addEventListener("click", function (e) {
        inList = !inList;
        saveChoice();
        moved = { x: e.clientX, y: e.clientY };
        user.top = levelWith(user.entry[0]);
        box.scrollTop = 0;
        place();
      });
      return arrow;
    }

    // The top of a box over the chat whose name is level with this one in the list
    function levelWith(item) {
      var row = item.getBoundingClientRect();
      return row.top + row.height / 2 - NAME_MIDDLE - chat.getBoundingClientRect().top;
    }

    // The arrow is at the edge between the list and the chat, and points across it
    function placeArrow(docked, listOnRight) {
      var shown = canDock();
      var arrow = box.querySelector(".v4c-user-arrow");
      arrow.title = docked ? "Show over the chat" : "Show in the user list";
      box.classList.toggle("v4c-docked", docked);
      box.classList.remove("v4c-slim");
      box.classList.toggle("v4c-arrow-left", shown && docked === listOnRight);
      box.classList.toggle("v4c-arrow-right", shown && docked !== listOnRight);
    }

    function onListScroll() {
      if (box && inList && canDock()) place();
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
      if (menu === user.menu && optionLabels(menu) === user.options) {
        onListScroll(); // the name may have moved
        return;
      }
      var scrolled = box.scrollTop;
      fill();
      place();
      box.scrollTop = scrolled;
    }

    /* --- Opening and closing --- */

    function place() {
      if (!box) return;
      var area = messages.getBoundingClientRect();
      var users = list.getBoundingClientRect();
      var from = chat.getBoundingClientRect();
      var left = area.left;
      var right = area.right;
      var listOnRight = users.left > area.left;
      if (users.width) {
        if (listOnRight) right = Math.min(right, users.left);
        else left = Math.max(left, users.right);
      }
      var docked = inList && canDock();
      placeArrow(docked, listOnRight);
      if (docked) {
        // Under the name, or above it if there is only room there, with one more name showing in
        // between. The box scrolls if there is room in neither place.
        var row = user.entry[0].getBoundingClientRect();
        var listTop = users.top + list.clientTop;
        var listBottom = listTop + list.clientHeight;
        if (row.bottom <= listTop || row.top >= listBottom) { // scrolled out of sight
          closeBox();
          return;
        }
        var inside = Math.min(list.clientWidth, 2 * COLUMN + 20);
        box.classList.toggle("v4c-slim", inside < SLIM);
        var gap = row.height;
        setBox(users.left + list.clientLeft, row.bottom + gap, inside, "auto",
          inside >= 2 * MIN_COLUMN + 20 ? 2 : 1);
        var below = listBottom - row.bottom - gap;
        var above = row.top - gap - listTop;
        var under = box.offsetHeight <= below || below >= above;
        box.style.maxHeight = (under ? below : above) + "px";
        user.between = user.entry[under ? "next" : "prev"]()[0];
        if (!under) box.style.top = row.top - gap - box.offsetHeight - from.top - chat.clientTop + "px";
      } else if (phone.matches) {
        // Covers the messages exactly, up to the edge of the list
        setBox(left, area.top, right - left, area.height + "px", 2);
      } else {
        // Beside the list, level with the name. If the options don't all fit in the height of
        // the chat, they get more columns. The box only scrolls if that isn't enough.
        var columns = 2;
        var width;
        do {
          width = Math.min(right - left, columns * COLUMN + 20);
          setBox(listOnRight ? right - width : left, area.top, width, "auto", columns);
        } while (box.offsetHeight > area.height && ++columns <= MAX_COLUMNS &&
          columns * MIN_COLUMN + 20 <= right - left);
        box.style.maxHeight = area.height + "px";
        var lowest = area.bottom - from.top - box.offsetHeight;
        box.style.top = Math.max(area.top - from.top, Math.min(user.top, lowest)) + "px";
      }

      function setBox(x, y, w, h, columns) {
        box.style.left = x - from.left - chat.clientLeft + "px";
        box.style.top = y - from.top - chat.clientTop + "px";
        box.style.width = w + "px";
        box.style.height = h;
        box.style.maxHeight = "";
        box.style.setProperty("--v4c-columns", columns);
        box.classList.toggle("v4c-pairs", columns === 2);
        fitBio();
      }
    }

    function openBox(entry, locked) {
      // Before closing the last one, or the browser has to lay out the page twice
      var top = levelWith(entry[0]);
      closeBox();
      user = { entry: entry, name: entry.data("name"), expanded: false, top: top };
      box = make("div");
      box.id = "v4c-user";
      box.addEventListener("touchmove", onSwipe, { passive: false });
      chat.appendChild(box);
      document.body.classList.add("v4c-user-shown");
      fill();
      place();
      if (locked) lockBox();
    }

    // Until it is locked, the box only shows while the mouse is on or near it or the list
    function lockBox() {
      user.locked = true;
      box.classList.add("v4c-locked");
    }

    function closeBox() {
      if (!box) return;
      $(box).remove();
      box = null;
      user = null;
      moved = null;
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
      if (!e.isTrusted) return;
      var target = e.target;
      if (held) {
        if (e.type === "click") held = false;
        swallow(e);
        return;
      }
      if (!phone.matches) {
        onDesktopClick(e);
        return;
      }
      if (box) {
        if (box.contains(target)) return;
        swallow(e);
        // Another name in the open list goes straight to that person's box
        var other = isWide() && list.contains(target) && target.closest(".userlist_item");
        if (other && other !== user.entry[0]) openBox($(other), true);
        else closeBox();
        return;
      }
      if (list.contains(target)) {
        swallow(e); // keeps CyTube's own menu closed
        if (!isWide()) {
          document.body.classList.add(WIDE);
          return;
        }
        var item = target.closest(".userlist_item");
        if (item) openBox($(item), true);
        else if (e.type === "click" && isBelowNames(e)) closeAll();
        return;
      }
      // Android reports a long press itself, maybe before HOLD_TIME. The v4c script would type
      // the name.
      if (e.type === "contextmenu" && nameInChat(target)) {
        swallow(e);
        if (hold) finishHold();
        else openByName(nameInChat(target)); // a right click, or a keyboard's menu key
      }
    }

    /* --- Holding a name in the chat, on phones --- */

    function nameInChat(target) {
      var link = messages.contains(target) && target.closest(".user-link");
      return link ? link.textContent : "";
    }

    function openByName(name) {
      var entry = findUserlistItem(name);
      if (entry) openBox(entry, true); // or else they left
    }

    function startHold(e) {
      stopHold();
      held = false;
      var name = !box && e.isPrimary && e.button === 0 && nameInChat(e.target);
      if (name) hold = { name: name, x: e.clientX, y: e.clientY, timer: setTimeout(finishHold, HOLD_TIME) };
    }

    function finishHold() {
      var name = hold.name;
      stopHold();
      held = true;
      openByName(name);
    }

    function stopHold() {
      if (hold) clearTimeout(hold.timer);
      hold = null;
    }

    function onHoldMove(e) {
      if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > HOLD_SLOP) stopHold();
    }

    // The thin gaps between names don't count as empty space, so a tap that just misses a name
    // doesn't narrow the list
    function isBelowNames(e) {
      var last = list.lastElementChild;
      return !last || e.clientY > last.getBoundingClientRect().bottom + 2;
    }

    function onDesktopClick(e) {
      if (!smart) return; // CyTube's own menu opens
      if (box && box.contains(e.target)) return;
      if (box && e.target.closest("#v4c-rz")) return; // dragging the edge of the list
      var item = list.contains(e.target) && e.target.closest(".userlist_item");
      // Holding Shift gets the browser's own menu, as it does in CyTube
      if (!item || e.shiftKey) {
        closeBox();
        return;
      }
      stopReturn();
      swallow(e); // keeps CyTube's own menu closed
      var same = box && user.entry[0] === item;
      if (same && user.locked) closeBox();
      else if (same) lockBox();
      else openBox($(item), true);
    }

    // Desktop: shows the box for the name under the mouse, unless one is locked. It switches
    // names at once, except for a moment after the mouse comes back from the box.
    function onHover(e) {
      if (!smart || phone.matches || e.pointerType !== "mouse" || e.buttons || (box && user.locked)) return;
      // Moving the box with its arrow can leave the mouse on someone else's name
      if (moved && Math.hypot(e.clientX - moved.x, e.clientY - moved.y) < HOLD_SLOP) return;
      moved = null;
      pointed = e.target.closest(".userlist_item");
      var docked = inList && canDock();
      if (docked || (box && fromBox)) {
        showAfter(docked && isBetween() ? CROSS_DELAY : box && fromBox ? RETURN_DELAY : DOCK_DELAY);
      }
      fromBox = false;
      if (!returning) showPointed();
    }

    function showAfter(delay) {
      stopReturn();
      returning = setTimeout(function () {
        returning = 0;
        showPointed();
      }, delay);
    }

    // On the way to a box in the list, the mouse crosses the name in between. That name's own box
    // only shows once the mouse stops there.
    function isBetween() {
      return !!box && inList && canDock() && !!pointed && pointed === user.between;
    }

    function onListMove() {
      if (returning && isBetween()) showAfter(CROSS_DELAY);
    }

    function showPointed() {
      if (!pointed || !list.contains(pointed) || (box && user.locked)) return;
      if (!box || user.entry[0] !== pointed) openBox($(pointed));
    }

    function isNear(el, e) {
      var area = el.getBoundingClientRect();
      return e.clientX >= area.left - GRACE && e.clientX <= area.right + GRACE &&
        e.clientY >= area.top - GRACE && e.clientY <= area.bottom + GRACE;
    }

    // Keeps the box open while the mouse is on or near the list or the box. The page can't
    // follow the mouse inside a video player's frame, so entering one closes the box.
    function followMouse(e) {
      if (!box || user.locked || phone.matches || e.pointerType !== "mouse" || e.buttons) return;
      if (box.contains(e.target)) fromBox = true;
      if (e.target.tagName === "IFRAME" || !(isNear(list, e) || isNear(box, e))) endHover();
    }

    function stopReturn() {
      clearTimeout(returning);
      returning = 0;
    }

    function endHover() {
      stopReturn();
      if (box && !user.locked) closeBox();
    }

    // Clicking the video leaves the page for its player. On desktop, so does switching
    // windows, which shouldn't close a locked box.
    function onLeave() {
      if (phone.matches) {
        closeAll();
        return;
      }
      endHover();
      setTimeout(function () {
        if (document.activeElement && document.activeElement.tagName === "IFRAME") closeBox();
      });
    }

    // Stops the tap that closes the box from also putting the cursor in the chat box, and
    // taps on the list or box from closing the keyboard
    function onPress(e) {
      if (!phone.matches) return;
      if (keepKeyboard || (box && !box.contains(e.target))) e.preventDefault();
    }

    function onTouch(e) {
      if (!phone.matches) {
        held = false;
        return;
      }
      startHold(e);
      // Also covers the tap outside the list that narrows it
      keepKeyboard = isTyping() && e.target.id !== "chatline" &&
        (!!box || isWide() || list.contains(e.target));
      if (!box && isWide() && !list.contains(e.target)) closeAll();
    }

    // When everything in the list or box already fits, a swipe would scroll the page instead
    function onSwipe(e) {
      var area = e.currentTarget;
      if (area === list && !isWide() && !isTyping()) return;
      if (area.scrollHeight <= area.clientHeight && e.cancelable) e.preventDefault();
    }


    function onArrow() {
      if (document.body.classList.contains("v4c-pregorian")) toggleUserlist();
    }

    // The menu can still be loading
    var tries = 0;
    var menuWait = 0; // timer, stopped below so that a replaced copy of this file can't take the option over
    (function addOption() {
      if (window.RoomLabsMenu) {
        RoomLabsMenu.add("smartUserInfo", "Smart User Info", function (option) {
          // Whatever is open closes before the change
          stopReturn();
          closeBox();
          $(list).find(".user-dropdown").hide();
          $(list).find(".profile-box").remove();
          smart = option.value;
          setOpt(SMART_KEY, smart);
          document.body.classList.toggle(OLD_POPUPS, !smart);
        }, smart);
      } else if (++tries < 240) {
        menuWait = setTimeout(addOption, 250);
      }
    })();

    var listChanges = new MutationObserver(refresh);
    listChanges.observe(list, { childList: true, subtree: true });
    var sizes = new ResizeObserver(place);
    [chat, messages, list].forEach(function (el) { sizes.observe(el); });

    document.addEventListener("click", onTap, true);
    document.addEventListener("contextmenu", onTap, true);
    document.addEventListener("mousedown", onPress, true);
    document.addEventListener("pointerdown", onTouch, true);
    document.addEventListener("pointermove", onHoldMove, true);
    document.addEventListener("pointerup", stopHold, true);
    document.addEventListener("pointercancel", stopHold, true); // the messages are being scrolled
    list.addEventListener("touchmove", onSwipe, { passive: false });
    list.addEventListener("scroll", onListScroll);
    list.addEventListener("pointerover", onHover);
    list.addEventListener("pointermove", onListMove);
    list.addEventListener("pointerleave", stopReturn);
    document.addEventListener("pointermove", followMouse, true);
    document.addEventListener("pointerover", followMouse, true);
    document.documentElement.addEventListener("pointerleave", endHover); // out of the window
    window.addEventListener("blur", onLeave);
    phone.addEventListener("change", closeAll);
    document.body.classList.add(READY);
    document.body.classList.toggle(OLD_POPUPS, !smart);

    // Only Pregorian has the arrow above the list, so nothing may hide the list in other themes.
    // Clicking the user count did, and so does the v4c script's "Userlist Autohider" setting, by
    // clicking the arrow.
    var toggles = $("#userlisttoggle, #usercount");
    if (window.toggleUserlist) toggles.off("click", toggleUserlist).on("click", onArrow);
    $(list).show();

    window.V4CUsers = {
      destroy: function () {
        clearTimeout(menuWait);
        stopHold();
        closeAll();
        listChanges.disconnect();
        sizes.disconnect();
        document.removeEventListener("click", onTap, true);
        document.removeEventListener("contextmenu", onTap, true);
        document.removeEventListener("mousedown", onPress, true);
        document.removeEventListener("pointerdown", onTouch, true);
        document.removeEventListener("pointermove", onHoldMove, true);
        document.removeEventListener("pointerup", stopHold, true);
        document.removeEventListener("pointercancel", stopHold, true);
        list.removeEventListener("touchmove", onSwipe);
        list.removeEventListener("scroll", onListScroll);
        list.removeEventListener("pointerover", onHover);
        list.removeEventListener("pointermove", onListMove);
        list.removeEventListener("pointerleave", stopReturn);
        document.removeEventListener("pointermove", followMouse, true);
        document.removeEventListener("pointerover", followMouse, true);
        document.documentElement.removeEventListener("pointerleave", endHover);
        window.removeEventListener("blur", onLeave);
        phone.removeEventListener("change", closeAll);
        document.body.classList.remove(READY, OLD_POPUPS);
        if (window.toggleUserlist) toggles.off("click", onArrow).on("click", toggleUserlist);
        delete window.V4CUsers;
      }
    };
  }
})();
