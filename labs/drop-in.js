/* === LABS SWITCH === */
/* With ?labs at the end of the address, runs the hosted labs version and skips everything below.
   The normal link is not affected. Goes at the very top. Delete this section to undo it. */
if (/[?&]labs(?:[=&]|$)/.test(location.search) && !window.RoomLabsLoading) {
  if (!window.RoomLabs) {
    window.RoomLabs = true;
    document.head.appendChild(Object.assign(document.createElement('script'), {
      src: 'https://dickmichigan.github.io/v4c-labs/labs/labs.js?_=' + Date.now(),
      onerror: function () { location.replace(location.pathname); } // can't be reached, so open the normal room
    }));
  }
  throw new Error('Labs mode: skipped the normal room script. This message is expected.');
}
/* === END OF LABS SWITCH === */

