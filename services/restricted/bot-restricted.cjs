"use strict";

/*
  Tells the video server which copies of restricted videos are in the playlist, so that it can delete
  them 10 minutes after they leave. For the bots of roitest2 and v4c. It goes in the bot as
  lib/restricted.js, and this line at the end of its socket handlers, in lib/eventhandlers.js, starts
  it, with the name of the room as the bot's config has it:

    require("./restricted").watch(socket, ROOM);

  The bot needs the same secret as the server, as BOT_KEY. It only listens to the playlist. It never
  chats or changes anything in the room, and errors in here can't stop the bot. To turn it off,
  delete that line and restart the bot.
*/

const SERVICE = process.env.VIDEO_SERVICE || "https://roitest2-videos-4d8b8c.fly.dev";
const RETRY = 30 * 1000; // ms, if the server couldn't be reached
const REPEAT = 4 * 60 * 1000; // ms, while there are copies, in case the server restarted

let current = null; // the socket. The bot makes a new one if CyTube moves the room.
let timer = null;

function watch(socket, room) {
  if (!process.env.BOT_KEY) return console.error("[restricted] BOT_KEY is missing");
  const playlist = new Map(); // item number -> link
  let told = null; // the last list that the server got
  current = socket;
  clearTimeout(timer);

  const links = () => [...new Set(playlist.values())].sort();

  // Doesn't call the server again when nothing changed, because that would keep it running
  function update() {
    if (links().join() !== told) tell();
  }

  let telling = false;
  async function tell() {
    if (telling || socket !== current) return;
    telling = true;
    clearTimeout(timer);
    const list = links();
    let worked = false;
    try {
      const response = await fetch(`${SERVICE}/playlist`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json", Authorization: `Bearer ${process.env.BOT_KEY}`,
        },
        body: JSON.stringify({ room, links: list }),
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw new Error(`status ${response.status}`);
      told = list.join();
      worked = true;
    } catch (error) {
      console.error(`[restricted] could not tell the video server: ${error.message}`);
    }
    telling = false;
    if (socket !== current) return;
    if (!worked) timer = setTimeout(tell, RETRY);
    else if (links().join() !== told) tell();
    else if (list.length) timer = setTimeout(tell, REPEAT);
  }

  function listen(event, handle) {
    socket.on(event, (data) => {
      if (socket !== current) return;
      try {
        handle(data);
        update();
      } catch (error) {
        console.error(`[restricted] ${event}: ${error.message}`);
      }
    });
  }

  function add({ uid, media }) {
    if (String(media.id).startsWith(`${SERVICE}/v/`)) playlist.set(uid, media.id);
  }

  listen("playlist", (items) => {
    playlist.clear();
    items.forEach(add);
  });
  listen("queue", ({ item }) => add(item));
  listen("delete", ({ uid }) => playlist.delete(uid));
}

module.exports = { watch };
