# v4c-labs

CSS and JavaScript for the v4c.fun CyTube room, served by GitHub Pages.

- `test/` is loaded by the private test room. It starts as an exact copy of the main room's CSS and JavaScript, taken on 2026-12-26.
- `test/resize.js` is the drag-to-resize layout, including the user list. `test/room.js` loads it with one line, so deleting that line turns it off.
- `test/polls.js` plays the poll sound for new polls, at most once every 2 minutes, in place of the v4c script's own check, which skipped some.
- `test/alerts.js` puts an x on the notices in chat, makes a poll's notice go to the poll, and has the Annoying Alerts option in the labs menu, on until a viewer turns it off, which pulses the chat's outline for new polls. `test/polls.js` decides when to pulse.
- `test/themes.js` splits the theme part of Options into two cards: Legacy Themes, with CyTube's theme and layout lists, and this room's own themes, with a choice of which side the video is on. Pregorian has v4c's layout and look on desktop, with Dark Room Theme on or off, and a version of Gregorian's look, with smaller corners, on phones and other narrow windows. Selectors in `test/room.css` with `:where(:not(.v4c-pregorian))` are the changes it skips on desktop, and its own tweaks go in the PREGORIAN section. Gregorian is shelved, so nobody can choose it, and `test/themes.js` says how to bring it back along with its editor, `test/editor.js`. It is Slate, the fluid layout and Dark Room Theme, plus its own rounded boxes and button lines from the GREGORIAN section. Pregorian with the video on the left is the default for anyone who has not chosen. The new choices are saved for this room only, so the theme CyTube uses in other rooms doesn't change.
- `test/info.js` is the Info button in Pregorian's top bar, which opens and closes the bar with the rules, Discord and Steam links. On phones it is a menu with the same links.
- `test/labs-menu.js` is the beaker in the top bar, which opens a menu with the options that this version of the room adds. Feature Toggles has only the v4c script's own.
- `test/christmas.js` is the Christmas Theme option in the labs menu, on until a viewer turns it off. To start it off for everyone who hasn't chosen, set `START_ON` in it to `false`. The look is in the CHRISTMAS section of `test/room.css`.
- `test/complete.js` is the New Autocomplete option in the labs menu, on until a viewer turns it off. It completes names and emotes with Tab, showing the rest of the word in faded letters and a small list of matches above the chat box. Holding Tab fills in the letters and completes the word, and a completed word pulses once. It also offers the roitest2 bot's commands, from a fixed list in the file.
<<<<<<< HEAD
- `test/reuse.js` types an emote's code in the chat box when the emote is double-clicked in chat, or tapped twice on phones. `test/complete.js` draws the pulse on it, whether New Autocomplete is on or off.
- The Send button on phones, in `test/room.js`, sends the viewer's last message again when it is tapped twice or held while the chat box is empty. It uses the v4c script's own Ctrl+Enter, which does the same on a keyboard.
=======
- `test/reuse.js` types an emote's code in the chat box when the emote is double-clicked in chat, or tapped twice on phones. On phones it also types a name that is tapped in chat, while holding the name opens the user's box from `test/users.js`. `test/complete.js` draws the pulse on it, whether New Autocomplete is on or off.
>>>>>>> origin/main
- `test/connection.js` is the Hide Connection Interruptions option in the labs menu, on until a viewer turns it off. When someone's connection drops for less than 10 seconds, their video plays on, nothing that is unchanged reloads or alerts again, and chat doesn't mention it, for them or for others. Refreshing or closing the page still shows to everyone, because the page sends a hidden signal as it goes. It can't prevent the drops, which happen between the viewer and CyTube. It also adds Connection Details, off until a viewer turns it on, which lists when and why their connection dropped.
- `test/expire.js` gives raw videos longer than 1 hour a stand-in link that stops working 6 hours after the video starts playing, or after 7 days if it never plays. The links come from a Supabase Edge Function, `supabase/functions/go/index.ts`, with its table in `table.sql`. Changes to those two have to be deployed to Supabase separately. It is shelved, and so is `test/links.js`, which hides raw video links from regular viewers: `test/room.js` has the lines that load them, turned off. The Supabase function still runs for videos that were already added with its links.
- `labs/` is the labs version, seen only by opening a room with `?labs` at the end of its address. The LABS SWITCH in `labs/drop-in.js` loads it. The switch goes at the top of the main room's JavaScript box, and is also at the top of `test/room.js`.
- `labs/room/` is the copy of `test/` that everyone using `?labs` gets, including in the main room. Changes to `test/` don't reach it until someone runs `labs/publish.sh`, which also saves each published version in `backups/labs/` and can put one back. Don't edit `labs/room/` by hand.
- `backups/` holds restore points for the test room.

The room loads these files through Channel Settings > Admin Settings > External CSS and External Javascript.
Everything here is public, so never commit passwords or keys.

Files change only when the owner asks for or approves the change. No scheduled or automatic edits.
