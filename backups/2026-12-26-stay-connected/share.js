/*
 * Lets a phone's share menu send a video to the room.
 *
 * The phone opens the room with the shared link at the end of the address:
 *   https://cytu.be/r/roitest2?add=LINK      or, for labs,      ?labs&add=LINK
 * This puts the link in the add video box and takes it back out of the address, so that a
 * refresh doesn't bring it back. It never adds the video by itself.
 *
 * Each share opens a new tab, and CyTube allows one connection per account. So a tab opened by
 * a share asks any room tab that was already open in this browser to leave. That tab closes if
 * the browser allows it. If not, it leaves the room and shows left.html in place of the video.
 *
 * To remove it, delete the line in room.js that loads this file.
 */
(function () {
  if (window.V4CShare) window.V4CShare.destroy();

  var LEFT_PAGE = "https://dickmichigan.github.io/v4c-labs/test/left.html";
  var CLOSE_WAIT = 300; // ms for the browser to close the tab
  // Not under the room's own name, so that a labs tab and a normal one can see each other
  var KEY = "v4c_shared_tab_" + CHANNEL.name;
  // When this tab opened. Kept on the page because saving the room's settings runs this again.
  window.RoomTabOpened = window.RoomTabOpened || performance.timeOrigin || Date.now();

  /* --- The shared link --- */

  // Takes the shared text out of the address, or returns null if there isn't any
  function takeShared() {
    var query = location.search + location.hash;
    var found = /[?&]add=(.*)$/.exec(query);
    if (!found) return null;
    var text = found[1];
    var rest = "";
    // A link that wasn't encoded can have & and # of its own, so all of it is the link
    if (text.indexOf("://") < 0) {
      var end = text.search(/[&#]/);
      if (end >= 0) {
        rest = text.slice(end);
        text = text.slice(0, end);
      }
      try { text = decodeURIComponent(text.replace(/\+/g, " ")); } catch (e) {}
    }
    var before = query.slice(0, found.index);
    if (!before && rest.charAt(0) === "&") rest = "?" + rest.slice(1);
    history.replaceState(history.state, "", location.pathname + before + rest);
    return text.trim();
  }

  // Apps can share a title along with the link
  function findLink(text) {
    var found = /https?:\/\/\S+/i.exec(text);
    if (!found) return "";
    var link = found[0];
    if (link !== text) link = link.replace(/[.,!?)\]>"']+$/, "");
    return tidyYoutube(link);
  }

  // CyTube doesn't know YouTube's live, phone and music addresses
  function tidyYoutube(link) {
    var url;
    try { url = new URL(link); } catch (e) { return link; }
    if (!/^((www|m|music)\.)?youtube\.com$/.test(url.hostname)) return link;
    var path = /^\/(?:live|shorts)\/([\w-]+)/.exec(url.pathname);
    var id = path ? path[1] : url.pathname === "/watch" && url.searchParams.get("v");
    if (id) return "https://youtu.be/" + id;
    url.hostname = "www.youtube.com";
    return url.href;
  }

  function fillBox(link) {
    var input = document.getElementById("mediaurl");
    if (!input) return;
    // add.js keeps the box open on phones. Wider screens have it behind the + button.
    if (!window.matchMedia("(max-width: 767px)").matches && !$("#addfromurl").hasClass("in")) {
      $("#showmediaurl").trigger("click");
    }
    input.value = link;
    // CyTube checks the link when a key is released, and asks for a title for raw files
    $(input).trigger($.Event("keyup", { keyCode: 0 }));
  }

  /* --- Leaving when a newer tab takes over --- */

  function replaced() {
    try {
      return Number(localStorage.getItem(KEY)) > window.RoomTabOpened;
    } catch (e) {
      return false;
    }
  }

  function takeOver() {
    window.RoomTabOpened = Date.now();
    try { localStorage.setItem(KEY, String(window.RoomTabOpened)); } catch (e) {}
  }

  function leaveIfReplaced() {
    if (window.RoomLeft || !replaced()) return;
    window.RoomLeft = true; // background.js reads this, and won't reconnect or play the video
    if (window.socket) socket.disconnect(); // also stops CyTube from reconnecting
    $("#videowrap").remove();
    window.close(); // browsers ignore this for tabs that have been to other pages
    setTimeout(function () {
      location.replace(LEFT_PAGE + "#" + encodeURIComponent(CHANNEL.name) +
        (window.RoomLabs ? "?labs" : ""));
    }, CLOSE_WAIT);
  }

  function onStorage(e) {
    if (e.key === KEY) leaveIfReplaced();
  }

  // A phone can put a tab to sleep before it hears about the new one, so look again when it
  // wakes. These run before anything on the page itself that would reconnect.
  var WAKES = ["visibilitychange", "pageshow", "focus", "online"];
  WAKES.forEach(function (type) { window.addEventListener(type, leaveIfReplaced, true); });
  window.addEventListener("storage", onStorage);

  window.V4CShare = {
    destroy: function () {
      WAKES.forEach(function (type) { window.removeEventListener(type, leaveIfReplaced, true); });
      window.removeEventListener("storage", onStorage);
      delete window.V4CShare;
    }
  };

  var shared = takeShared();
  if (shared === null) {
    leaveIfReplaced();
    return;
  }
  takeOver();
  var link = findLink(shared);
  if (link) fillBox(link);
})();
