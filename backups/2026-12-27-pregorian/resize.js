/*
 * Drag-to-resize layout for a CyTube room.
 *
 * - Drag the vertical gap to change how wide the video and chat columns are.
 *   Which side the video is on stays up to the viewer's CyTube layout setting.
 * - Drag the gap under the button rows to change how tall the video and chat are.
 * - Drag the corner, where the two gaps cross, to do both.
 * - Drag the edge between the user list and the messages to change how wide the
 *   list is. Long names fade out. Dragged all the way in, each name becomes a dot
 *   in that name's color.
 * - In cinema mode, drag the edge between the chat and the video to change how wide
 *   the chat is. This is saved separately from the normal layout. The user list's
 *   edge works there too.
 * - Double-click a line or the corner to put it back to normal.
 *
 * Each viewer's layout is saved in their own browser. It is off on narrow
 * windows, where CyTube stacks the columns, and in the HD and chat-only layouts.
 *
 * To remove it, delete the line in room.js that loads this file.
 */
(function () {
  if (window.V4CResize) window.V4CResize.destroy();

  var KEY = CHANNEL.name + "_layoutSplit";
  var DESKTOP = "(min-width: 992px)"; // CyTube stacks the columns below this
  var MIN_CHAT_PX = 260;
  var MIN_VIDEO_PX = 320;
  var MIN_HEIGHT = 160;
  var QUEUE_HEIGHT = 500; // CyTube's normal playlist height limit
  var POLL_HEIGHT = 1000; // the v4c script's normal poll height limit
  var MIN_BOTTOM = 150;
  var USERS_WIDTH = 120; // CyTube's normal user list width
  var USERS_MAX = 300;
  var USERS_SNAP = 44; // narrower than this, the names turn into dots
  var USERS_DOTS = 20;
  var MIN_MESSAGES_PX = 140;
  var CINEMA_WIDTH = 500; // the v4c script's normal chat width in cinema mode

  var CSS = `
    body.v4c-rz-x #chatwrap, body.v4c-rz-x #leftcontrols, body.v4c-rz-x #leftpane {
      width: calc(100% - var(--v4c-rz-video));
    }
    body.v4c-rz-x #videowrap, body.v4c-rz-x #rightcontrols, body.v4c-rz-x #rightpane {
      width: var(--v4c-rz-video);
    }
    body.v4c-rz-y #videowrap .embed-responsive:not(:fullscreen) {
      height: var(--v4c-rz-height);
      padding-bottom: 0;
    }
    body.v4c-rz-y #queue { max-height: var(--v4c-rz-queue); }
    body.v4c-rz-y div#pollwrap.col-lg-12.col-md-12 { max-height: var(--v4c-rz-poll) !important; }

    /* User list. The names take the rest of the row, so only long ones reach the fade. */
    body.v4c-rz-users #chatwrap #userlist { width: var(--v4c-rz-users); }
    body.v4c-rz-users #userlist .userlist_item { display: flex; }
    body.v4c-rz-users #userlist .userlist_item > span:first-child { flex: none; }
    body.v4c-rz-users #userlist .userlist_item > span:nth-child(2) {
      flex: 1 1 0;
      min-width: 0;
      overflow: hidden;
      white-space: nowrap;
      -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 2em), transparent);
      mask-image: linear-gradient(to right, #000 calc(100% - 2em), transparent);
    }
    /* Keeps a user's menu just under the name, and beside a list on the right */
    body.v4c-rz-users #userlist .user-dropdown { margin-top: 17px; }
    body.v4c-rz-users.synchtube #userlist .userlist_item .user-dropdown {
      right: calc(var(--v4c-rz-users) + 16px);
    }
    /* No line between the dots and the messages. The drag line still shows on hover. */
    body.v4c-rz-dots:not(.synchtube) #chatwrap #userlist,
    body.v4c-rz-dots.synchtube #chatwrap #messagebuffer { border-right-color: transparent !important; }
    body.v4c-rz-dots:not(.synchtube) #chatwrap #messagebuffer,
    body.v4c-rz-dots.synchtube #chatwrap #userlist { border-left-color: transparent !important; }
    body.v4c-rz-dots #chatwrap #userlist { scrollbar-width: none; }
    body.v4c-rz-dots #chatwrap #userlist::-webkit-scrollbar { display: none; }
    body.v4c-rz-dots #userlist .userlist_item > span:first-child { display: none; }
    body.v4c-rz-dots #userlist .userlist_item > span:nth-child(2) {
      height: 17px;
      font-size: 0;
      -webkit-mask-image: none;
      mask-image: none;
    }
    body.v4c-rz-dots #userlist .userlist_item > span:nth-child(2)::before { content: none; }
    body.v4c-rz-dots #userlist .userlist_item > span:nth-child(2)::after {
      content: "";
      display: block;
      width: 8px;
      height: 8px;
      margin: 5px auto 0;
      border-radius: 50% !important; /* room.css squares off every corner */
      background: currentColor; /* whatever color the name has */
    }
    body.v4c-rz-dots:not(.synchtube) #userlist .user-dropdown { margin: 0 0 0 20px; }

    #v4c-rz { position: absolute; top: 0; left: 0; width: 0; height: 0; z-index: 20; }
    body.fw #v4c-rz { z-index: 1000; } /* in front of the cinema mode chat */
    #v4c-rz[hidden] { display: none; }
    #v4c-rz div[hidden] { display: none; }
    #v4c-rz div { position: absolute; touch-action: none; user-select: none; }
    #v4c-rz .rz-x, #v4c-rz .rz-u { cursor: col-resize; }
    #v4c-rz .rz-y { cursor: row-resize; }
    #v4c-rz .rz-xy { cursor: move; }
    #v4c-rz .rz-line {
      pointer-events: none;
      border-radius: 4px;
      background: rgba(255, 255, 255, 0.28);
      box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.25);
      opacity: 0;
      transition: opacity 0.12s;
    }
    #v4c-rz .rz-line.rz-show { opacity: 1; }
    #v4c-rz.rz-drag .rz-line.rz-show { background: rgba(255, 255, 255, 0.5); }
    body.v4c-rz-dragging iframe, body.v4c-rz-dragging video { pointer-events: none; }
  `;

  var body = document.body;
  var root = document.documentElement;
  var state = load();
  var drag = null;
  var frame = 0;
  var active = ""; // "page" for the normal layout, "cinema" for cinema mode, "" when off

  function $id(id) { return document.getElementById(id); }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function box(el) { return el.getBoundingClientRect(); }

  /* The part of the row that the columns share, without the row's own padding */
  function mainRow() {
    var row = $id("main");
    var css = getComputedStyle(row);
    var left = box(row).left + parseFloat(css.paddingLeft);
    return { left: left, width: box(row).right - parseFloat(css.paddingRight) - left };
  }

  /* state.video: the video column's share of the width (null = CyTube's own width)
     state.height: video height as a share of the window height (null = 16:9)
     state.users: the user list's width in pixels (null = CyTube's own width)
     state.cinema: the chat's width in cinema mode in pixels (null = the v4c script's own width) */
  function load() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    s = s || {};
    return {
      video: s.video > 0 && s.video < 1 ? s.video : null,
      height: s.height > 0 && s.height < 5 ? s.height : null,
      users: s.users >= USERS_DOTS && s.users <= USERS_MAX ? s.users : null,
      cinema: s.cinema >= MIN_CHAT_PX && s.cinema < 10000 ? s.cinema : null
    };
  }

  function save() {
    try {
      if (state.video || state.height || state.users || state.cinema) localStorage.setItem(KEY, JSON.stringify(state));
      else localStorage.removeItem(KEY);
    } catch (e) {}
  }

  /* Which layout can be dragged now. See `active`. */
  function usable() {
    if (!window.matchMedia(DESKTOP).matches || body.classList.contains("chatOnly")) return "";
    if (body.classList.contains("fw")) { // the class the v4c script uses for cinema mode
      return document.querySelector(".fw-chat-panel #chatwrap") ? "cinema" : "";
    }
    return !body.classList.contains("hd") &&
      $id("controlsrow") && $id("leftpane") && $id("rightpane") &&
      document.querySelector("#main > #chatwrap") &&
      document.querySelector("#main > #videowrap .embed-responsive") ? "page" : "";
  }

  function setClass(name, on) {
    // Only touch the class when it changes, because the observer below watches it
    if (body.classList.contains(name) !== !!on) body.classList.toggle(name, !!on);
  }

  /* Keeps both columns wide enough to use */
  function limitShare(share, rowWidth) {
    return clamp(share, MIN_VIDEO_PX / rowWidth, 1 - MIN_CHAT_PX / rowWidth);
  }

  function limitCinema(width) {
    return Math.round(clamp(width, MIN_CHAT_PX, root.clientWidth - MIN_VIDEO_PX));
  }

  /* The user list's width, or the dot width once it is too narrow for names */
  function limitUsers(width) {
    var chat = box($id("chatwrap").querySelector("form")).width;
    width = Math.min(width, USERS_MAX, chat - MIN_MESSAGES_PX);
    return width < USERS_SNAP ? USERS_DOTS : Math.round(width);
  }

  function maxHeight() { return Math.max(MIN_HEIGHT, window.innerHeight - 110); }

  function apply() {
    active = usable();
    var x = active === "page" && !!state.video;
    var y = active === "page" && !!state.height;
    if (active === "cinema") {
      root.style.setProperty("--v4c-cinema-chat", limitCinema(state.cinema || CINEMA_WIDTH) + "px");
    } else {
      root.style.removeProperty("--v4c-cinema-chat");
    }
    if (x) {
      var share = limitShare(state.video, mainRow().width);
      root.style.setProperty("--v4c-rz-video", (share * 100).toFixed(3) + "%");
    }
    setClass("v4c-rz-x", x);
    if (y) {
      var embed = document.querySelector("#videowrap .embed-responsive");
      var h = Math.round(clamp(state.height * window.innerHeight, MIN_HEIGHT, maxHeight()));
      // What the video gains, the playlist and polls give up, and the other way round
      var given = Math.round(box(embed).width * 9 / 16) - h;
      root.style.setProperty("--v4c-rz-height", h + "px");
      root.style.setProperty("--v4c-rz-queue", Math.max(MIN_BOTTOM, QUEUE_HEIGHT + given) + "px");
      root.style.setProperty("--v4c-rz-poll", Math.max(MIN_BOTTOM, POLL_HEIGHT + given) + "px");
    }
    setClass("v4c-rz-y", y);
    var users = active ? limitUsers(state.users || USERS_WIDTH) : 0;
    if (active) root.style.setProperty("--v4c-rz-users", users + "px");
    // Until the list is dragged, Pregorian leaves it as it is in v4c, where long names wrap
    setClass("v4c-rz-users", !!active && (!!state.users || !body.classList.contains("v4c-pregorian")));
    setClass("v4c-rz-dots", users === USERS_DOTS);
    place();
  }

  /* Apply, then let CyTube match the chat height and player size to the video */
  function refresh() {
    var chat = $id("messagebuffer");
    var atBottom = chat && chat.scrollHeight - chat.scrollTop - chat.clientHeight < 30;
    apply();
    if (active && typeof window.handleVideoResize === "function") window.handleVideoResize();
    if (chat && atBottom) chat.scrollTop = chat.scrollHeight;
    place();
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(function () { frame = 0; refresh(); });
  }

  /* ---- drag lines ---- */

  var style = document.createElement("style");
  style.id = "v4c-rz-style";
  style.textContent = CSS;
  document.head.appendChild(style);

  var layer = document.createElement("div");
  layer.id = "v4c-rz";
  layer.hidden = true;

  function add(cls) {
    var el = document.createElement("div");
    el.className = cls;
    layer.appendChild(el);
    return el;
  }

  var lineX = add("rz-line");
  var lineY = add("rz-line"); // between the button rows and the playlist and polls
  var lineU = add("rz-line"); // between the user list and the messages
  var gripU = add("rz-u");
  var gripX = add("rz-x");
  var gripY = add("rz-y");
  var gripXY = add("rz-xy");
  body.appendChild(layer);

  function put(el, left, top, width, height) {
    el.style.left = left + "px";
    el.style.top = top + "px";
    el.style.width = Math.max(0, width) + "px";
    el.style.height = Math.max(0, height) + "px";
  }

  function lowestEdge(row) {
    var bottom = box(row).top;
    row.querySelectorAll("button, .btn, input").forEach(function (el) {
      var b = box(el);
      if (b.height) bottom = Math.max(bottom, b.bottom);
    });
    return bottom;
  }

  /* A gap as [start, size], at least `min` thick */
  function gap(from, to, min) {
    var size = to - from;
    return size >= min ? [from, size] : [(from + to - min) / 2, min];
  }

  function place() {
    if (layer.hidden !== !active) layer.hidden = !active;
    if (!active) return;
    var o = box(layer);
    var cinema = active === "cinema";
    var chatShown = !cinema || body.classList.contains("fw-chat-open");
    gripX.hidden = lineX.hidden = !chatShown;
    // The video fills the height of the window in cinema mode, so nothing drags up or down
    gripY.hidden = gripXY.hidden = lineY.hidden = cinema;
    if (cinema) placeCinema(o);
    else placePage(o);

    var users = box($id("userlist")); // no size while it is hidden
    var edge = usersOnRight() ? users.left : users.right;
    gripU.hidden = lineU.hidden = !users.width || !chatShown;
    // Mostly right of the edge, because the scrollbar of the box on the left ends there
    put(gripU, edge - 2 - o.left, users.top - o.top, 8, users.height);
    put(lineU, edge - 1 - o.left, users.top - o.top, 6, users.height);
  }

  function placeCinema(o) {
    var panel = box(document.querySelector(".fw-chat-panel"));
    var edge = cinemaOnRight() ? panel.left : panel.right;
    put(gripX, edge - 5 - o.left, panel.top - o.top, 10, panel.height);
    put(lineX, edge - 3 - o.left, panel.top - o.top, 6, panel.height);
  }

  function placePage(o) {
    var video = box(document.querySelector("#videowrap .embed-responsive"));
    var chat = box($id("chatheader"));
    var form = box(document.querySelector("#chatwrap form"));
    var bottom = box($id("playlistrow"));
    var top = Math.min(chat.top, box($id("videowrap")).top);

    var x = video.left < chat.left ? gap(video.right, chat.left, 10) : gap(chat.right, video.left, 10);
    var mainEnd = Math.max(video.bottom, form.bottom);
    // Lets each button row touch the box above it when one column ends higher up
    root.style.setProperty("--v4c-lift-video", (mainEnd - video.bottom).toFixed(2) + "px");
    root.style.setProperty("--v4c-lift-chat", (mainEnd - form.bottom).toFixed(2) + "px");
    var y = gap(lowestEdge($id("controlsrow")), bottom.top, 10);
    var end = Math.max(bottom.bottom, y[0] + y[1]);
    var left = Math.min(video.left, chat.left);
    var width = Math.max(video.right, chat.right) - left;

    put(gripX, x[0] - o.left, top - o.top, x[1], end - top);
    put(lineX, x[0] + x[1] / 2 - 3 - o.left, top - o.top, 6, end - top);
    put(gripY, left - o.left, y[0] - o.top, width, y[1]);
    put(lineY, left - o.left, y[0] + y[1] / 2 - 3 - o.top, width, 6);
    put(gripXY, x[0] - 4 - o.left, y[0] - o.top, x[1] + 8, y[1]);
  }

  function cinemaOnRight() { return body.classList.contains("fw-chat-right"); }

  function usersOnRight() {
    return box($id("userlist")).left > box($id("messagebuffer")).left;
  }

  function show(line, on) { line.classList.toggle("rz-show", on); }

  /* `line` is the horizontal line or the user list's line. The vertical one is shared. */
  function grip(el, line, doX, doY, doUsers) {
    function highlight(on) {
      if (doX) show(lineX, on);
      if (doY || doUsers) show(line, on);
    }

    el.addEventListener("pointerenter", function () { if (!drag) { place(); highlight(true); } });
    el.addEventListener("pointerleave", function () { if (!drag) highlight(false); });

    // Keeps the cursor in the chat box while dragging
    el.addEventListener("mousedown", function (e) { e.preventDefault(); });

    el.addEventListener("pointerdown", function (e) {
      if (e.button !== 0 || drag || !active) return;
      var main = mainRow();
      var chat = box($id("chatwrap"));
      var video = box($id("videowrap"));
      drag = {
        id: e.pointerId,
        startX: e.pageX,
        startY: e.pageY,
        moved: false,
        edge: Math.min(chat.right, video.right) - main.left,
        videoOnLeft: video.left < chat.left,
        height: box(document.querySelector("#videowrap .embed-responsive")).height,
        chat: chat.width,
        users: box($id("userlist")).width,
        usersOnRight: usersOnRight()
      };
      el.setPointerCapture(e.pointerId);
      layer.classList.add("rz-drag");
      body.classList.add("v4c-rz-dragging");
      highlight(true);
    });

    el.addEventListener("pointermove", function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.pageX - drag.startX;
      var dy = e.pageY - drag.startY;
      // Ignore the small jitter of a click, so a double-click doesn't also drag
      if (!drag.moved && Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
      drag.moved = true;
      if (doX && active === "cinema") {
        state.cinema = limitCinema(drag.chat + (cinemaOnRight() ? -dx : dx));
      } else if (doX) {
        var width = mainRow().width;
        var at = (drag.edge + dx) / width;
        state.video = limitShare(drag.videoOnLeft ? at : 1 - at, width);
      }
      if (doY) {
        state.height = clamp(drag.height + dy, MIN_HEIGHT, maxHeight()) / window.innerHeight;
      }
      if (doUsers) state.users = limitUsers(drag.users + (drag.usersOnRight ? -dx : dx));
      schedule();
    });

    function stop(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var moved = drag.moved;
      drag = null;
      layer.classList.remove("rz-drag");
      body.classList.remove("v4c-rz-dragging");
      highlight(el.matches(":hover"));
      if (moved) { refresh(); save(); }
    }
    el.addEventListener("pointerup", stop);
    el.addEventListener("pointercancel", stop);
    el.addEventListener("lostpointercapture", stop);

    el.addEventListener("dblclick", function () {
      if (doX && active === "cinema") state.cinema = null;
      else if (doX) state.video = null;
      if (doY) state.height = null;
      if (doUsers) state.users = null;
      refresh();
      save();
    });
  }

  grip(gripU, lineU, false, false, true);
  grip(gripX, null, true, false);
  grip(gripY, lineY, false, true);
  grip(gripXY, lineY, true, true);

  /* ---- keep up with the rest of the page ---- */

  window.addEventListener("resize", schedule);

  // The + and - above the video, which only Pregorian shows, change CyTube's own column widths.
  // A dragged width would hide that, so it goes first.
  function onSizeButton(e) {
    if (!state.video || !e.target.closest("#resize-video-smaller, #resize-video-larger")) return;
    state.video = null;
    refresh();
    save();
  }
  document.addEventListener("click", onSizeButton, true);

  // The body's classes, without the ones that never move the columns: users.js adds one each
  // time its box opens or closes, and the v4c-rz ones are this file's own
  function layoutClasses() {
    return body.className.split(/\s+/).filter(function (name) {
      return name !== "v4c-user-shown" && name.indexOf("v4c-rz-") !== 0;
    }).sort().join(" ");
  }
  var lastClasses = layoutClasses();

  // Layout switches, fullscreen chat, and removing or restoring the video
  var onChange = new MutationObserver(function (records) {
    var classes = layoutClasses();
    var moved = classes !== lastClasses ||
      records.some(function (record) { return record.target !== body; });
    lastClasses = classes;
    if (usable() !== active) refresh(); // straight away, so no wrong frame is drawn
    else if (moved && !drag) schedule();
  });
  onChange.observe(body, { attributes: true, attributeFilter: ["class"] });
  if ($id("main")) onChange.observe($id("main"), { childList: true });
  if ($id("videowrap")) onChange.observe($id("videowrap"), { attributes: true, attributeFilter: ["id", "class"] });

  // Anything that moves the gaps, such as the MOTD, a new poll or the search box
  var onMove = new ResizeObserver(function () { if (!drag) place(); });
  ["mainpage", "main", "controlsrow", "playlistrow", "chatwrap", "userlist"].forEach(function (id) {
    if ($id(id)) onMove.observe($id(id));
  });

  window.V4CResize = {
    reset: function () {
      state = { video: null, height: null, users: null, cinema: null };
      refresh();
      save();
    },
    destroy: function () {
      cancelAnimationFrame(frame);
      onChange.disconnect();
      onMove.disconnect();
      window.removeEventListener("resize", schedule);
      document.removeEventListener("click", onSizeButton, true);
      layer.remove();
      style.remove();
      root.style.removeProperty("--v4c-lift-video");
      root.style.removeProperty("--v4c-lift-chat");
      root.style.removeProperty("--v4c-rz-users");
      root.style.removeProperty("--v4c-cinema-chat");
      body.classList.remove("v4c-rz-x", "v4c-rz-y", "v4c-rz-users", "v4c-rz-dots", "v4c-rz-dragging");
      delete window.V4CResize;
      if (typeof window.handleVideoResize === "function") window.handleVideoResize();
    }
  };

  refresh();
})();
