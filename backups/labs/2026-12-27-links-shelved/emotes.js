/*
 * Opens the emotes in a box under the button rows on phones.
 *
 * The Emotes button opens and closes it, and the playlist moves down to make room. It shows 16
 * emotes at a time, oldest to newest, with a search box and arrows for the other pages. It opens
 * on the last page, where the newest are, and a search starts on its last page too. Tapping an
 * emote types it in the chat box without opening the keyboard, with spaces around it, so several
 * can be tapped in a row. Wider screens, the HD layout and cinema mode still use CyTube's own
 * emote window.
 *
 * CyTube doesn't save when an emote was added, but it puts new ones at the end of its list, so
 * this keeps the list's own order. Changing an emote's name or picture keeps its place.
 * Importing a list replaces the order with the imported one.
 *
 * The looks are in the EMOTES ON MOBILE section of room.css. To remove this, delete that
 * section and the line in room.js that loads this file.
 */
(function () {
  if (window.V4CEmotes) window.V4CEmotes.destroy();

  var PER_PAGE = 16; // 4 rows of 4, which room.css lays out
  var CHANGES = ["emoteList", "updateEmote", "renameEmote", "removeEmote"];
  var phone = window.matchMedia("(max-width: 767px)");
  var view = window.visualViewport;
  var FIT_TIME = 1500; // ms for the keyboard to open
  var ROW = 78; // px, a row of emotes and its lines in room.css
  var EDGE = 4; // px between that row and the keyboard
  var scrollBefore = 0;
  var fitting = false;
  var fitTimer = 0;
  var fitEnd = 0;
  var button = document.getElementById("emotelistbtn");
  var controls = document.getElementById("controlsrow");
  if (!button || !controls) return;

  var LAST = Infinity; // show() turns this into the number of the last page
  var page = LAST;
  var shown = ""; // the emotes on the page now, so that the same ones aren't loaded again

  var box = document.createElement("div");
  box.id = "v4c-emotes";
  box.hidden = true;

  var bar = document.createElement("div");
  bar.id = "v4c-emotes-bar";
  var search = document.createElement("input");
  search.type = "text";
  search.className = "form-control";
  search.placeholder = "Search emotes";
  search.setAttribute("aria-label", "Search emotes");
  search.autocomplete = "off";
  search.setAttribute("autocapitalize", "none");
  search.spellcheck = false;
  search.enterKeyHint = "search";
  bar.append(search);
  var previous = makeArrow("left", "Previous emotes", -1);
  var next = makeArrow("right", "Next emotes", 1);

  var grid = document.createElement("div");
  grid.id = "v4c-emotes-grid";
  box.append(bar, grid);

  function makeArrow(side, label, step) {
    var arrow = document.createElement("button");
    arrow.type = "button";
    arrow.className = "btn btn-default";
    arrow.setAttribute("aria-label", label);
    arrow.innerHTML = '<span class="glyphicon glyphicon-chevron-' + side + '"></span>';
    arrow.addEventListener("click", function () {
      page += step;
      show();
    });
    bar.append(arrow);
    return arrow;
  }

  /* --- The emotes --- */

  function matching() {
    var text = search.value.trim().toLowerCase();
    return (CHANNEL.emotes || []).filter(function (emote) {
      return emote.name.toLowerCase().indexOf(text) >= 0;
    });
  }

  function show() {
    if (box.hidden) return;
    var emotes = matching();
    var last = Math.max(0, Math.ceil(emotes.length / PER_PAGE) - 1);
    page = Math.max(0, Math.min(page, last));
    previous.disabled = page === 0;
    next.disabled = page === last;

    var here = emotes.slice(page * PER_PAGE, (page + 1) * PER_PAGE);
    var key = JSON.stringify(here.map(function (emote) { return [emote.name, emote.image]; }));
    if (key === shown) return;
    shown = key;
    // New pictures each time, or the old ones would stay until the next ones have loaded
    grid.replaceChildren.apply(grid, here.map(makeEmote));
    if (!here.length) {
      var none = document.createElement("p");
      none.textContent = "No emotes found";
      grid.append(none);
    }
  }

  function makeEmote(emote) {
    var cell = document.createElement("button");
    cell.type = "button";
    cell.title = emote.name;
    var img = document.createElement("img");
    img.alt = emote.name;
    img.src = emote.image;
    cell.append(img);
    cell.addEventListener("click", function () { type(emote.name); });
    return cell;
  }

  // CyTube's own version also moves to the chat box, which opens the keyboard
  function type(name) {
    var chat = document.getElementById("chatline");
    var text = chat.value;
    if (text && !/\s$/.test(text)) text += " ";
    text += name;
    if (chat.maxLength > 0 && text.length > chat.maxLength) return; // it would be cut off
    chat.value = text + " "; // so that words typed after it don't join on to it
    chat.scrollLeft = chat.scrollWidth; // shows the end of a long message
  }

  /* --- Opening and closing --- */

  function usable() {
    return phone.matches && !/(^|\s)(fw|hd|chatOnly)(\s|$)/.test(document.body.className);
  }

  function setOpen(open) {
    box.hidden = !open;
    button.classList.toggle("active", open);
    button.setAttribute("aria-expanded", open);
    if (!open) return;
    page = LAST;
    search.value = "";
    show();
    // Only moves the page if part of the box is below the screen
    box.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  // Runs before CyTube's own click handler, and keeps its window from opening
  function onClick(e) {
    if (!button.contains(e.target) || !usable()) return;
    e.preventDefault();
    e.stopPropagation();
    setOpen(box.hidden);
  }

  function onSearch() {
    page = LAST;
    show();
  }

  function onKey(e) {
    if (e.key === "Enter") search.blur(); // closes the keyboard to show the results
  }

  /* --- Searching with the keyboard open --- */

  // By itself, the browser only makes sure that the search box is above the keyboard. This moves
  // the page just far enough to show the first row of emotes too. The keyboard opens in steps,
  // so it waits for them, and stops at the first touch so it never fights a scroll.
  function onFocus() {
    fitting = true;
    scrollBefore = window.pageYOffset;
    clearTimeout(fitEnd);
    fitEnd = setTimeout(stopFitting, FIT_TIME);
    fitSoon();
  }

  function stopFitting() {
    fitting = false;
    clearTimeout(fitTimer);
    clearTimeout(fitEnd);
  }

  function fitSoon() {
    clearTimeout(fitTimer);
    if (fitting) fitTimer = setTimeout(fit, 150);
  }

  function fit() {
    if (box.hidden || document.activeElement !== search) return;
    var top = view ? view.offsetTop : 0;
    var bottom = top + (view ? view.height : window.innerHeight);
    var rowEnd = grid.getBoundingClientRect().top + ROW + EDGE;
    var y = window.pageYOffset;
    // Never further up than the page already was, nor so far down that the search box is hidden
    var target = Math.max(scrollBefore, y + rowEnd - bottom);
    target = Math.min(target, y + box.getBoundingClientRect().top - top);
    if (Math.abs(target - y) >= 1) window.scrollTo(0, target);
  }

  function onWidth() {
    if (!phone.matches && !box.hidden) setOpen(false);
  }

  search.addEventListener("input", onSearch);
  search.addEventListener("keydown", onKey);
  search.addEventListener("focus", onFocus);
  search.addEventListener("blur", stopFitting);
  if (view) view.addEventListener("resize", fitSoon);
  document.addEventListener("touchstart", stopFitting, { passive: true, capture: true });
  document.addEventListener("click", onClick, true);
  phone.addEventListener("change", onWidth);
  CHANGES.forEach(function (name) { socket.on(name, show); });
  controls.append(box);

  window.V4CEmotes = {
    destroy: function () {
      setOpen(false);
      stopFitting();
      if (view) view.removeEventListener("resize", fitSoon);
      document.removeEventListener("touchstart", stopFitting, true);
      document.removeEventListener("click", onClick, true);
      phone.removeEventListener("change", onWidth);
      CHANGES.forEach(function (name) { socket.removeListener(name, show); });
      button.removeAttribute("aria-expanded");
      box.remove();
      delete window.V4CEmotes;
    }
  };
})();
