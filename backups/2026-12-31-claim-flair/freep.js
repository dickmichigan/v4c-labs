/*
 * Freep Mode, an option in the labs menu (labs-menu.js). It starts turned off.
 *
 * While it is on, the viewer sees /pearto in place of every emote in chat, private messages and
 * video titles. Only the picture changes, and only for them: pointing at one still shows which
 * emote it was, and clicking it does the same as before. The emote lists keep their own pictures,
 * so that emotes can still be chosen. Turning it off brings every emote back.
 *
 * The choice is saved in the viewer's browser. To remove it, delete the line in room.js that loads
 * this file.
 */
(function () {
  if (window.RoomFreep) return;
  window.RoomFreep = true;

  var NAME = "/pearto";
  var USUAL = "https://anax.feralhosting.com/tetr4/v4c-assets/emotes/v4c/pearto.png"; // if the room has no such emote
  var LISTS = ".modal, .popover, #v4c-emotes"; // where emotes are chosen
  var KEY = CHANNEL.name + "_freep";
  var on = getOrDefault(KEY, false) === true;
  var chat = document.getElementById("messagebuffer");

  function pearto() {
    var emote = (CHANNEL.emotes || []).filter(function (each) { return each.name === NAME; })[0];
    return (emote ? emote.image : USUAL).trim();
  }

  // New emotes. CyTube and the v4c script make them all with this, as text, so the emote's own
  // picture is kept in an attribute.
  var make = window.emoteToImg;
  window.emoteToImg = function (emote) {
    if (!on) return make(emote);
    var img = make({ name: emote.name, image: pearto() });
    img.setAttribute("data-freep", emote.image);
    return img;
  };

  // Clicking some emotes swaps them for another one. This keeps /pearto, and remembers the new one.
  function cover(img) {
    var own = img.getAttribute("src");
    var picture = pearto();
    if (own === picture) return;
    img.setAttribute("data-freep", own);
    img.src = picture;
  }
  var swaps = new MutationObserver(function (records) {
    records.forEach(function (record) {
      if (record.target.matches(".channel-emote")) cover(record.target);
    });
  });

  // The emotes that are on the page already
  function draw() {
    var atBottom = SCROLLCHAT; // CyTube turns this off while someone reads older messages
    function follow() { if (atBottom && SCROLLCHAT) scrollChat(); }
    swaps.disconnect();
    document.querySelectorAll(on ? "img.channel-emote" : "img[data-freep]").forEach(function (img) {
      if (img.closest(LISTS)) return;
      if (chat && chat.contains(img)) img.addEventListener("load", follow, { once: true }); // sizes differ
      if (on) {
        cover(img);
      } else {
        img.src = img.getAttribute("data-freep");
        img.removeAttribute("data-freep");
      }
    });
    if (on && chat) swaps.observe(chat, { subtree: true, attributes: true, attributeFilter: ["src"] });
  }

  if (on) draw();

  // The menu can still be loading
  var tries = 0;
  (function addOption() {
    if (window.RoomLabsMenu) {
      RoomLabsMenu.add("freep", "Freep Mode", function (option) {
        on = option.value;
        setOpt(KEY, on);
        draw();
      }, on);
    } else if (++tries < 240) {
      setTimeout(addOption, 250);
    }
  })();
})();
