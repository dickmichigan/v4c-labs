/*
 * The Info button in the top bar, next to Settings. It opens and closes the second bar, which
 * has the links to Channel Info & Rules, Discord and Steam. The bar starts open, and each
 * viewer's choice is remembered for this room.
 *
 * On phones the v4c script hides that bar, so there the button is a menu with the same links.
 *
 * room.css shows the button in Pregorian only, in the INFO BUTTON section. Other themes always
 * have the second bar. To remove the button, delete that section and the line in room.js that
 * loads this file.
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
      if (copy.attr("href") === "#") {
        copy.on("click", function (e) {
          e.preventDefault();
          link.click();
        });
      }
      $("<li>").append(copy).appendTo(menu);
    });

    var open = true;
    try { open = localStorage.getItem(KEY) !== "0"; } catch (e) {} // storage is blocked

    function show() {
      nav.toggleClass("v4c-info-closed", !open);
      // CyTube's menus open by themselves with this attribute
      if (phone.matches) {
        button.attr("data-toggle", "dropdown").removeAttr("aria-expanded");
      } else {
        button.removeAttr("data-toggle").attr("aria-expanded", String(open)).parent().removeClass("open");
      }
    }

    button.on("click", function (e) {
      e.preventDefault();
      if (phone.matches) return;
      open = !open;
      nav.addClass("v4c-info-moving"); // slides only when clicked, not while the page loads
      show();
      try { localStorage.setItem(KEY, open ? "1" : "0"); } catch (err) {}
    });

    if (phone.addEventListener) phone.addEventListener("change", show);
    else phone.addListener(show); // older Safari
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
