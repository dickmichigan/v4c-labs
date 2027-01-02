/*
 * The Info button in the top bar, next to Settings. It is a menu with the links to Channel Info &
 * Rules, Discord and Steam, and the second bar that the v4c script puts them in is gone. That is
 * part of Cleaner Menus (cleaner-menus.js), and is the same in every theme.
 *
 * With Cleaner Menus off, the second bar is back. In Pregorian the button opens and closes it there,
 * starting open, and each viewer's choice is remembered for this room. Other themes don't have the
 * button then, and always have the bar. On phones the v4c script hides the bar, so there the button
 * is the menu either way.
 *
 * room.css hides the bar and the button, in the INFO BUTTON section. To remove the button and bring
 * the bar back, delete that section and the line in room.js that loads this file.
 */
(function () {
  if (window.RoomInfo) return;
  window.RoomInfo = true;

  var KEY = CHANNEL.name + "_infoBar"; // "0" while closed
  var phone = window.matchMedia("(max-width: 768px)"); // where the v4c script hides the bar

  function add(nav, bar, settings) {
    var button = $('<a href="#"><span class="glyphicon glyphicon-info-sign"></span> Info <b class="caret"></b></a>');
    var menu = $('<ul class="dropdown-menu">');
    $('<li id="v4c-info" class="dropdown">').append(button, menu).insertAfter(settings);

    // Copies of the links in the bar. Pressing one that isn't a real link presses the original.
    bar.find("li > a").each(function () {
      var link = this;
      var copy = $(link).clone();
      copy.contents().each(function () {
        if (this.nodeType === 3) this.nodeValue = this.nodeValue.trim(); // room.css spaces them evenly
      });
      if (copy.attr("href") === "#") {
        copy.on("click", function (e) {
          e.preventDefault();
          link.click();
        });
      }
      $("<li>").append(copy).appendTo(menu);
    });

    function isMenu() {
      return phone.matches || !document.documentElement.classList.contains("v4c-old-menus");
    }

    var open = true;
    try { open = localStorage.getItem(KEY) !== "0"; } catch (e) {} // storage is blocked

    function show() {
      nav.toggleClass("v4c-info-closed", !open);
      // CyTube's menus open by themselves with this attribute
      if (isMenu()) {
        button.attr("data-toggle", "dropdown").removeAttr("aria-expanded");
      } else {
        button.removeAttr("data-toggle").attr("aria-expanded", String(open)).parent().removeClass("open");
      }
    }

    button.on("click", function (e) {
      e.preventDefault();
      if (isMenu()) return;
      open = !open;
      nav.addClass("v4c-info-moving"); // slides only when clicked, not while the page loads
      show();
      try { localStorage.setItem(KEY, open ? "1" : "0"); } catch (err) {}
    });

    if (phone.addEventListener) phone.addEventListener("change", show);
    else phone.addListener(show); // older Safari
    document.addEventListener("v4c-menus-option", show);
    show();
  }

  // The v4c script makes the second bar, which can be after this runs
  var tries = 0;
  (function wait() {
    var nav = $("#wrap > nav.navbar");
    var bar = nav.children(".navbar.lower");
    var settings = nav.find("#nav-collapsible > ul > li").has("> a > .glyphicon-cog").first();
    if (bar.find("li > a").length && settings.length) add(nav, bar, settings);
    else if (++tries < 240) setTimeout(wait, 250);
  })();
})();
