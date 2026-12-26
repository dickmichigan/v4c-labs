/*
 * Drag-to-resize layout for a CyTube room.
 *
 * - Drag the vertical gap to change how wide the video and chat columns are.
 *   Dragging it past the middle swaps the left and right columns.
 * - Drag a horizontal gap to change how tall the video and chat are.
 * - Drag a corner, where the gaps cross, to do both.
 * - Double-click a line or corner to put it back to normal.
 *
 * Each viewer's layout is saved in their own browser. It is off on narrow
 * windows, where CyTube stacks the columns, and in the HD, chat-only and
 * fullscreen-chat layouts.
 *
 * To remove it, delete the line in room.js that loads this file.
 */
(function () {
  if (window.V4CResize) window.V4CResize.destroy();

  var KEY = CHANNEL.name + "_layoutSplit";
  var DESKTOP = "(min-width: 992px)"; // CyTube stacks the columns below this
  var MIN_CHAT_PX = 260;
  var MAX_VIDEO_SHARE = 0.85;
  var MIN_HEIGHT = 160;
  var SWAP_SLACK = 0.015; // stops the columns flickering right at the middle
  var QUEUE_HEIGHT = 500; // CyTube's normal playlist height limit
  var POLL_HEIGHT = 1000; // the v4c script's normal poll height limit
  var MIN_BOTTOM = 150;

  var CSS = `
    body.v4c-rz-x #chatwrap, body.v4c-rz-x #leftcontrols, body.v4c-rz-x #leftpane {
      width: calc(100% - var(--v4c-rz-video));
    }
    body.v4c-rz-x #videowrap, body.v4c-rz-x #rightcontrols, body.v4c-rz-x #rightpane {
      width: var(--v4c-rz-video);
    }
    body.v4c-rz-flip #main > div, body.v4c-rz-flip #controlsrow > div,
    body.v4c-rz-flip #playlistrow > div {
      float: right;
    }
    body.v4c-rz-y #videowrap .embed-responsive:not(:fullscreen) {
      height: var(--v4c-rz-height);
      padding-bottom: 0;
    }
    body.v4c-rz-y #queue { max-height: var(--v4c-rz-queue); }
    body.v4c-rz-y div#pollwrap.col-lg-12.col-md-12 { max-height: var(--v4c-rz-poll) !important; }

    #v4c-rz { position: absolute; top: 0; left: 0; width: 0; height: 0; z-index: 20; }
    #v4c-rz[hidden] { display: none; }
    #v4c-rz div { position: absolute; touch-action: none; user-select: none; }
    #v4c-rz .rz-x { cursor: col-resize; }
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
  var active = false;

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

  /* state.side: "left" or "right", where the video sits (null = CyTube's own layout)
     state.video: the video column's share of the width
     state.height: video height as a share of the window height (null = 16:9) */
  function load() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    s = s || {};
    var okX = (s.side === "left" || s.side === "right") && s.video > 0 && s.video < 1;
    return {
      side: okX ? s.side : null,
      video: okX ? s.video : null,
      height: s.height > 0 && s.height < 5 ? s.height : null
    };
  }

  function save() {
    try {
      if (state.side || state.height) localStorage.setItem(KEY, JSON.stringify(state));
      else localStorage.removeItem(KEY);
    } catch (e) {}
  }

  function usable() {
    return window.matchMedia(DESKTOP).matches &&
      !/(^|\s)(fw|hd|chatOnly)(\s|$)/.test(body.className) &&
      !!$id("controlsrow") && !!$id("leftpane") && !!$id("rightpane") &&
      !!document.querySelector("#main > #chatwrap") &&
      !!document.querySelector("#main > #videowrap .embed-responsive");
  }

  function videoIsFirst() {
    return !!($id("videowrap").compareDocumentPosition($id("chatwrap")) &
      Node.DOCUMENT_POSITION_FOLLOWING);
  }

  function setClass(name, on) {
    // Only touch the class when it changes, because the observer below watches it
    if (body.classList.contains(name) !== !!on) body.classList.toggle(name, !!on);
  }

  function maxShare(rowWidth) {
    return Math.max(0.5, Math.min(MAX_VIDEO_SHARE, 1 - MIN_CHAT_PX / rowWidth));
  }

  function maxHeight() { return Math.max(MIN_HEIGHT, window.innerHeight - 110); }

  function apply() {
    active = usable();
    var x = active && !!state.side;
    var y = active && !!state.height;
    if (x) {
      var share = Math.min(state.video, maxShare(mainRow().width));
      root.style.setProperty("--v4c-rz-video", (share * 100).toFixed(3) + "%");
    }
    setClass("v4c-rz-x", x);
    setClass("v4c-rz-flip", x && (state.side === "left") !== videoIsFirst());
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
  var lines = [add("rz-line"), add("rz-line")]; // above and below the button row
  var gripX = add("rz-x");
  var gripsY = [add("rz-y"), add("rz-y")];
  var gripsXY = [add("rz-xy"), add("rz-xy")];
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
    var video = box(document.querySelector("#videowrap .embed-responsive"));
    var chat = box($id("chatheader"));
    var form = box(document.querySelector("#chatwrap form"));
    var controls = box($id("controlsrow"));
    var bottom = box($id("playlistrow"));
    var top = Math.min(chat.top, box($id("videowrap")).top);

    var x = video.left < chat.left ? gap(video.right, chat.left, 10) : gap(chat.right, video.left, 10);
    var mainEnd = Math.max(video.bottom, form.bottom);
    var ys = [
      gap(mainEnd, Math.max(mainEnd, controls.top), 10),
      gap(lowestEdge($id("controlsrow")), bottom.top, 10)
    ];
    var end = Math.max(bottom.bottom, ys[1][0] + ys[1][1]);
    var left = Math.min(video.left, chat.left);
    var width = Math.max(video.right, chat.right) - left;

    put(gripX, x[0] - o.left, top - o.top, x[1], end - top);
    put(lineX, x[0] + x[1] / 2 - 3 - o.left, top - o.top, 6, end - top);
    ys.forEach(function (y, i) {
      put(gripsY[i], left - o.left, y[0] - o.top, width, y[1]);
      put(lines[i], left - o.left, y[0] + y[1] / 2 - 3 - o.top, width, 6);
      put(gripsXY[i], x[0] - 4 - o.left, y[0] - o.top, x[1] + 8, y[1]);
    });
  }

  function show(line, on) { line.classList.toggle("rz-show", on); }

  function grip(el, line, doX, doY) {
    function highlight(on) {
      if (doX) show(lineX, on);
      if (doY) show(line, on);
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
        side: video.left < chat.left ? "left" : "right",
        height: box(document.querySelector("#videowrap .embed-responsive")).height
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
      if (doX) {
        var width = mainRow().width;
        var at = (drag.edge + dx) / width;
        if (at < 0.5 - SWAP_SLACK) drag.side = "right";
        if (at > 0.5 + SWAP_SLACK) drag.side = "left";
        state.side = drag.side;
        state.video = clamp(drag.side === "left" ? at : 1 - at, 0.5 - SWAP_SLACK, maxShare(width));
      }
      if (doY) {
        state.height = clamp(drag.height + dy, MIN_HEIGHT, maxHeight()) / window.innerHeight;
      }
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
      if (doX) state.side = state.video = null;
      if (doY) state.height = null;
      refresh();
      save();
    });
  }

  grip(gripX, null, true, false);
  gripsY.forEach(function (el, i) { grip(el, lines[i], false, true); });
  gripsXY.forEach(function (el, i) { grip(el, lines[i], true, true); });

  /* ---- keep up with the rest of the page ---- */

  // Once a viewer has dragged the columns, the + and - buttons nudge that width instead
  function onSizeButton(e) {
    var btn = e.target.closest && e.target.closest("#resize-video-larger, #resize-video-smaller");
    if (!btn || !active || !state.side) return;
    e.stopPropagation();
    e.preventDefault();
    var step = btn.id === "resize-video-larger" ? 1 / 12 : -1 / 12;
    state.video = clamp(state.video + step, 0.5, maxShare(mainRow().width));
    refresh();
    save();
  }
  document.addEventListener("click", onSizeButton, true);
  window.addEventListener("resize", schedule);

  // Layout switches, fullscreen chat, and removing or restoring the video
  var onChange = new MutationObserver(function () {
    if (usable() !== active) refresh(); // straight away, so no wrong frame is drawn
    else if (!drag) schedule();
  });
  onChange.observe(body, { attributes: true, attributeFilter: ["class"] });
  if ($id("main")) onChange.observe($id("main"), { childList: true });
  if ($id("videowrap")) onChange.observe($id("videowrap"), { attributes: true, attributeFilter: ["id", "class"] });

  // Anything that moves the gaps, such as the MOTD, a new poll or the search box
  var onMove = new ResizeObserver(function () { if (!drag) place(); });
  ["mainpage", "main", "controlsrow", "playlistrow", "chatwrap"].forEach(function (id) {
    if ($id(id)) onMove.observe($id(id));
  });

  window.V4CResize = {
    reset: function () {
      state = { side: null, video: null, height: null };
      refresh();
      save();
    },
    destroy: function () {
      cancelAnimationFrame(frame);
      onChange.disconnect();
      onMove.disconnect();
      document.removeEventListener("click", onSizeButton, true);
      window.removeEventListener("resize", schedule);
      layer.remove();
      style.remove();
      body.classList.remove("v4c-rz-x", "v4c-rz-y", "v4c-rz-flip", "v4c-rz-dragging");
      delete window.V4CResize;
      if (typeof window.handleVideoResize === "function") window.handleVideoResize();
    }
  };

  refresh();
})();
