# v4c-labs

CSS and JavaScript for the v4c.fun CyTube room, served by GitHub Pages.

- `test/` is loaded by the private test room. It starts as an exact copy of the main room's CSS and JavaScript, taken on 2026-12-26.
- `test/resize.js` is the drag-to-resize layout, including the user list. `test/room.js` loads it with one line, so deleting that line turns it off.
- `test/polls.js` plays the poll sound for new polls, at most once every 2 minutes, in place of the v4c script's own check, which skipped some.
- `test/alerts.js` puts an x on the notices in chat, makes a poll's notice go to the poll, and has the experimental Annoying Alerts option in Feature Toggles, off until a viewer turns it on, which pulses the chat's outline for new polls. `test/polls.js` decides when to pulse.
- `test/themes.js` splits the theme part of Options into two cards: Legacy Themes, with CyTube's theme and layout lists, and this room's own themes, with a choice of which side the video is on. Pregorian has v4c's layout and look on desktop, with Dark Room Theme on or off, and a version of Gregorian's look, with smaller corners, on phones and other narrow windows. Selectors in `test/room.css` with `:where(:not(.v4c-pregorian))` are the changes it skips on desktop, and its own tweaks go in the PREGORIAN section. Gregorian is Slate, the fluid layout and Dark Room Theme, plus its own rounded boxes and button lines from the GREGORIAN section. Pregorian with the video on the left is the default for anyone who has not chosen. The new choices are saved for this room only, so the theme CyTube uses in other rooms doesn't change.
- `test/info.js` is the Info button in Pregorian's top bar, which opens and closes the bar with the rules, Discord and Steam links. On phones it is a menu with the same links.
- `test/christmas.js` is the Christmas Theme option in Feature Toggles, off until a viewer turns it on. To start it on for everyone who hasn't chosen, set `START_ON` in it to `true`. The look is in the CHRISTMAS section of `test/room.css`.
- `test/complete.js` completes names and emotes with Tab, showing the rest of the word in faded letters and a small list of matches above the chat box. It also offers the roitest2 bot's commands, from a fixed list in the file.
- `test/expire.js` gives raw videos longer than 1 hour a stand-in link that stops working after 6 hours. The links come from a Supabase Edge Function, `supabase/functions/go/index.ts`, with its table in `table.sql`. Changes to those two have to be deployed to Supabase separately.
- `labs/` is the temporary labs version of the test room, seen only by opening the room with `?labs` at the end of its address. The LABS SWITCH in `labs/drop-in.js`, also at the top of `test/room.js`, loads it.
- `backups/` holds restore points for the test room.

The room loads these files through Channel Settings > Admin Settings > External CSS and External Javascript.
Everything here is public, so never commit passwords or keys.

Files change only when the owner asks for or approves the change. No scheduled or automatic edits.
