# Restore points for the test room

Each folder is a full copy of `test/room.css` and `test/room.js` at one major version.
Never edit a saved folder. Add a new dated one for each major version.

| Folder | What it is |
| --- | --- |
| `2027-01-01-level-details` | The box that opens under the level, with the join date, room time, active time and top 5 emotes (`achievements.js`, `room.css`), plus everything before it. Also needs `supabase/achievements/profile.sql`, and the room time that the test room's bot counts. Not in `labs/` |
| `2027-01-01-achievement-emotes` | Clicking an unlocked achievement types its emote (`achievements.js`, `reuse.js`), with a highlight when pointed at (`room.css`), and `/anime` for Emotional, plus everything before it. Needs the same two things as the ones below. Not in `labs/` |
| `2027-01-01-achievement-centering` | "Unlocked 6/30" in the achievements box, and emotes that can be centered in their portrait (`achievements.js`, `room.css`), plus everything before it. Needs the same two things as the one below. Not in `labs/` |
| `2027-01-01-first-achievements` | The first 30 real achievements in place of the placeholders, and telling the bot about votes (`achievements.js`), plus everything before it. The one below is from just before it. It needs `supabase/achievements/room.sql` and the test room's bot with `commands/achievements.js`, which aren't in this folder. Not in `labs/` |
| `2027-01-01-achievement-gold` | The gold outline and brown background of the open score and its box in the achievements box (`room.css`), plus everything before it. Not in `labs/` |
| `2027-01-01-achievement-details` | The box that opens under a score in the achievements box, with the top video, trivia and traps, or K/D and rival, and the places around the viewer's (`achievements.js`, `room.css`), plus everything before it. The one below is from just before it. It needs `supabase/achievements/details.sql`, which isn't in this folder. Not in `labs/` |
| `2027-01-01-noon-quickdraw` | The emote that the bot calls in `$highnoon` no longer being typed by a double-click (`reuse.js`), plus everything before it. Also in `labs/` under the same name, published as 1/1.4, without the achievements |
| `2027-01-01-pm-windows` | Closed PM windows staying closed, and only unread ones lighting up when you join (`room.js`), plus everything before it. The published `$smoke` version is just before it. Also in `labs/` under the same name, published as part of 1/1.3, without the achievements |
| `2027-01-01-smoke` | The messages of a `$smoke` round pulsing green, like those of `$drink` in gold (`drink.js`), plus everything before it. The one below is from just before it. Also in `labs/` under the same name, published as 1/1.3 with a yellower green, without the achievements |
| `2027-01-01-original-user-popups` | CyTube's own hover card and click menu on desktop while Smart User Info is off (`users.js`, `room.css`), plus everything before it. Also in `labs/` as `2027-01-01-smart-user-info`, published as 1/1.2, without the achievements |
| `2027-01-01-smart-user-info` | Smart User Info, the labs option for docking the user info box in the user list (`users.js`, `labs-menu.js`), plus everything before it. Not in `labs/` yet |
| `2027-01-01-achievement-pages` | Page numbers and arrows under the achievements, with 72 filler ones to try them with (`achievements.js`, `room.css`), plus everything before it. Not in `labs/` |
| `2027-01-01-achievement-stats` | The card with the viewer's Good Video score, IQ and noon score in the achievements box (`achievements.js`, `room.css`), plus everything before it. It needs `supabase/achievements/scores.sql`, which isn't in this folder. Not in `labs/` |
| `2027-01-01-achievement-colors` | Achievement boxes in the color of their emote, with greyer backgrounds, 3px of inner space and 2px corners (`achievements.js`, `room.css`), plus everything before it. Not in `labs/`, which leaves the achievements out |
| `2027-01-01-achievement-outlines` | Achievements with square corners, a 2px colored outline, darker backgrounds and larger emotes on the bottom edge (`achievements.js`, `room.css`), plus everything before it. Not in `labs/`, which leaves the achievements out |
| `2027-01-01-playlist-height` | The playlist as tall as the page, with + 10, - 10 and Reset under it (`playlist-height.js`, `room.css`), the Info dropdown (`info.js`) and the wider limit for polls and the scratch pad (`room.css`), plus everything before it |
| `2026-12-31-tab-order` | Name autocomplete that starts with whoever chatted last, with AFK people last (`complete.js`), plus everything before it |
| `2026-12-31-cinema-raw-video` | Raw videos' subtitles and controls staying beside the chat in cinema mode instead of behind it (`room.css`), and the button that refreshes the chat connection (`chat-refresh.js`), plus everything before it. Only the cinema fix is also in `labs/` under the same name, published without a note or a number, and without the chat refresh button and the achievements |
| `2026-12-31-title-fade-fix` | Titles of unclaimed videos no longer fading out in Firefox (`claim-flair.js`, `room.css`), plus everything before it. Also in `labs/` under the same name, published without a note or a number, and without the achievements |
| `2026-12-31-claim-flair-push` | Claim Flair in its final form, the longer `$drink` pulse (`drink.js`), the playlist collapse fix (`playlist-buttons.js`) and the space after a completed word (`complete.js`), plus everything before it. Also in `labs/` under the same name, published as 12/31.3, without the achievements |
| `2026-12-31-drink-wave` | The messages of a `$drink` round pulsing once together for every `$drink`, and in a wave at the end (`drink.js`), plus everything before it. Only this is also in `labs/` under the same name, published without a note or a number, and without Claim Flair and the achievements. The one below has the looping pulse, which didn't show on people's `$drink` messages |
| `2026-12-31-drink-pulse` | The messages of a `$drink` round pulsing together (`drink.js`, `room.css`), and more space around the claimer's name (`room.css`), plus everything before it. Only the pulse is also in `labs/` under the same name, published without a note or a number, and without Claim Flair and the achievements |
| `2026-12-31-claim-shovels` | The shovel in the bot's messages too, as tall as the letters, and a yellower green for the shine (`claim-flair.js`, `room.css`), plus everything before it |
| `2026-12-31-claim-flair` | Claim Flair, the labs option with a claimed video's top emote and claimer beside its title (`claim-flair.js`, `room.css`), plus everything before it. It needs the `video_claim` function in Supabase. The one below is from just before it |
| `2026-12-31-expiring-links-v4c` | Temporary links for raw videos longer than 1 hour in v4c too (`expire.js`), plus everything before it. Also in `labs/` under the same name, published without a note or a number, and without the achievements |
| `2026-12-31-expiring-links` | Temporary links for raw videos longer than 1 hour turned back on (`expire.js`), which last 24 hours if the video never plays, plus everything before it |
| `2026-12-31-betterer-polls` | Betterer Polls, the labs option that switches all of the 12/31 poll changes on or off (`betterer-polls.js`): Poll History with Copy, the tidier polls and the box for making a poll with images and timeouts. Also the pictures behind poll notices (`alerts.js`) and the fading banner, plus everything before it. Also in `labs/` under the same name, published as 12/31.2, without the achievements |
| `2026-12-31-poll-layout` | Tidier polls, with the x beside the title, the label in the corner, and Copy and End Poll as outlines above it (`room.css`), plus everything before it. The one below is from before it, and has the Poll History bar's first look |
| `2026-12-31-poll-history` | Poll History, the bar with the last 10 closed polls (`poll-history.js`, `room.css`), plus everything before it. The one below is from just before it |
| `2026-12-31-spread-pulse` | The `$spreaduser` line softly pulsing twice when the spread is done (`spread.js`, `room.css`), plus everything before it. The one below is from just before it |
| `2026-12-31-spread-any-owner` | The `$spreaduser` line counting every video that the bot moves, not only the person's own (`spread.js`), plus everything before it. Also in `labs/` under the same name, published without a number, and without the achievements |
| `2026-12-31-spread-total` | The total in that line, such as 11/24, and how many moved once it is over (`spread.js`), plus everything before it. Also in `labs/` as `2026-12-31-cleaner-menus-spread`, published as 12/31.1 with Cleaner Menus, without the achievements |
| `2026-12-31-spread-line` | One purple line in chat for a whole `$spreaduser` (`spread.js`), plus everything before it. The one below is from just before it |
| `2026-12-30-settings-tabs` | Cleaner Menus, the labs option for menu changes (`cleaner-menus.js`), with Audio & Misc Settings and Hide Options as tabs in Client Settings (`settings-tabs.js`), plus everything before it. The one below is from just before it |
| `2026-12-30-moderator-warnings` | Clearer red warnings for people who aren't moderators and add an age-restricted, TikTok, Twitter, Instagram or Bluesky video (`restricted.js`), plus everything before it. Also in `labs/` under the same name, published without a number, and without the achievements |
| `2026-12-30-shorter-titles` | Those titles cut to 30 characters, with the fade from 20 to 23 (`restricted.js`, `room.css`), plus everything before it. Also in `labs/` under the same name, published without a number, and without the achievements |
| `2026-12-30-short-titles` | Titles of TikTok, Twitter, Instagram and Bluesky videos cut to 40 characters, with a fade in the playlist and above the video (`restricted.js`, `room.css`), and those sites turned on in v4c too, plus everything before it. Also in `labs/` as `2026-12-30-more-sites`, published as 12/30.1, without the achievements |
| `2026-12-30-more-sites` | Twitter, Instagram and Bluesky videos of up to 10 minutes as temporary copies, with purple icons (`restricted.js`, `room.css`), plus everything before it. It needs the version of the video server from the same day |
| `2026-12-30-tiktok` | TikTok videos of up to 10 minutes as temporary copies, with a purple TikTok icon (`restricted.js`, `room.css`), plus everything before it. It needs the version of the video server from the same day. The one below is from before it |
| `2026-12-30-docked-user-box-push` | Highlighting a person's messages on hover, the width limit for polls and the scratch pad, and the playlist scrollbar's background (`room.css`), plus everything before it. Also in `labs/` as `2026-12-29-docked-user-box`, published as 12/29.5, without the achievements |
| `2026-12-30-user-box-gap` | One more name showing between a name and its box in the user list (`users.js`), plus everything before it |
| `2026-12-30-user-box-in-list` | The arrow that moves a user's box into the user list and back (`users.js`, `room.css`), plus everything before it. The one below is from just before it |
| `2026-12-30-simpler-tab-box` | Typing or deleting closes the autocomplete list, and holding Tab no longer completes the word (`complete.js`), plus everything before it |
| `2026-12-29-keyboard-send` | Pressing the send key on a phone's keyboard twice, with an empty chat box, sends your last message again (`room.js`), plus everything before it. Also in `labs/` as `2026-12-29-bumppls-send-key`, published as 12/29.4, without the achievements |
| `2026-12-30-bumppls` | A moderator's double-click on /bumppls sending `$bump` for whoever posted it (`reuse.js`), plus everything before it. The one below is from just before it |
| `2026-12-29-playlist-count` | The real number of videos and total length under the playlist (`playlist-count.js`), plus everything before it. Also in `labs/`, added to 12/29.3, without the achievements |
| `2026-12-29-reupload-fix` | Region-blocked YouTube videos no longer getting lost when their copy takes their place, and only one message in chat for them (`restricted.js`), plus everything before it. Also in `labs/`, as 12/29.3, without the achievements |
| `2026-12-29-handsome-playlist` | Handsome Playlist, the labs option that switches all of the 12/29 playlist changes on or off (`handsome-playlist.js`), and the green pulse when a typed move lands, plus everything before it. Also in `labs/`, as 12/29.2, without the achievements |
| `2026-12-29-playlist-number` | Moving a video by typing its new number in the playlist (`playlist-number.js`), and the tinted number boxes of highlighted videos (`room.css`), plus everything before it |
| `2026-12-29-playlist-total-names` | The line with a highlighted person's total in its final form, with bold name and numbers and long names fading out (`playlist-names.js`), plus everything before it |
| `2026-12-29-playlist-user-total` | The line with a highlighted person's number of videos and total time (`playlist-names.js`), the fainter, yellower green and the purple matched to it (`room.css`), plus everything before it |
| `2026-12-29-drag-time-until` | The time until a dragged video would play, on the green line (`playlist-drag.js`), plus everything before it |
| `2026-12-29-playlist-names` | The time till a video plays to the left of the name, and a click on a name highlighting everything from that person (`playlist-names.js`), plus everything before it. The one below is from just before it |
| `2026-12-29-playlist-drag` | Smoother dragging in the playlist, with a green line where the video would land (`playlist-drag.js`), plus everything before it. The one below is from just before it |
| `2026-12-29-thin-rows` | Thin playlist rows while the buttons are hidden (`playlist-buttons.js`), fainter lines, a narrower number box, the bell in the bottom right corner and a clearer playlist background, plus everything before it |
| `2026-12-29-desktop-playlist` | Pregorian's playlist on desktop with the same look as on phones (`room.css`), plus everything before it |
| `2026-12-29-playlist-buttons` | "Hide playlist buttons by default" working for moderators (`playlist-buttons.js`), and double-tapping Tab no longer completing a word (`complete.js`), plus everything before it. Also in `labs/`, as 12/29.1, without the achievements |
| `2026-12-29-snappier` | Tab moving through the autocomplete list when it is pressed instead of let go, a faster list (`complete.js`), and less work for the browser on every message (`room.css`, `room.js`, `titles.js`, `users.js`), plus everything before it |
| `2026-12-29-russia-region` | YouTube videos blocked in Russia get copied like those in the other major regions (`restricted.js` and the video server), plus everything before it. Also in `labs/`, as 12/28.3, along with sending on Enter in autocomplete (`complete.js`), the White Chat fix and the purple arrow (`room.css`) |
| `2026-12-29-fading-options` | The quick options in cinema mode disappearing 2 seconds after the mouse last moved over the video (`quick-options.js`), plus everything before it. Also in `labs/` as `2026-12-28-cozy-mode`, without the achievements |
| `2026-12-29-cozy-black` | Cozy Mode at 70% with a plain black chat box and buttons, and the page's scrollbar hidden in cinema mode until the mouse is at the edge, plus everything before it |
| `2026-12-29-cozy-mode` | Cozy Mode, the moon in cinema mode that dims the chat (`cozy.js`), and the quick options in near-black with soft white icons, plus everything before it |
| `2026-12-29-update-ready` | The beaker turning purple when an update is ready, with Refresh and Update in its menu (`update.js`), and Patch Notes in the same place the rest of the time (`patch-notes.js`), plus everything before it. `labs/` has a slightly newer version, `2026-12-28-update-ready`, without the achievements |
| `2026-12-28-achievements` | The medal beside the notepad, with the viewer's level and achievements (`achievements.js`), plus everything before it. It needs `supabase/achievements`, which isn't in this folder |
| `2026-12-28-full-word` | While the autocomplete list is open, the chat box shows the chosen word in full and the typed letters only show in the list, and Enter completes the word before it sends (`complete.js`), plus everything before it |
| `2026-12-28-remove-video` | The crossed out box that removes the video, and the eye keeping the sound on phones too (`curtain.js`), without Hide Vid and with `eye.js` shelved, plus everything before it |
| `2026-12-27-suggestion-box` | The suggestion box beside the labs button (`suggest.js`), plus everything before it. It needs `supabase/functions/suggest`, which isn't in this folder. Also in `labs/` |
| `2026-12-27-freep-mode` | The Freep Mode option (`freep.js`), and the double tap of Tab back at 0.2 seconds, plus everything before it. Also in `labs/` |
| `2026-12-27-text-size-option` | The text size buttons as an option in the labs menu, see-through until the mouse is near (`text-size.js`), plus everything before it. Also in `labs/` |
| `2026-12-27-chat-text-size` | The - and + that change the text size in chat (`text-size.js`), and the quicker double tap of Tab, plus everything before it |
| `2026-12-27-tab-box-touch` | Tapping and scrolling in the autocomplete list, and tapping Tab twice to complete a word (`complete.js`), plus everything before it |
| `2026-12-27-youtube-links` | Restricted videos link to the original YouTube video instead of having no link (`restricted.js` and the video server), and hiding raw links is shelved again (`links.js`), plus everything before it. Also in `labs/` |
| `2026-12-27-restricted-when-ready` | Restricted videos join the playlist only once they are ready, while the progress bar fills up (`restricted.js`), plus everything before it. The first version with restricted videos in `labs/`. The bots and the video server changed with it, so older versions of `restricted.js` don't work with them |
| `2026-12-27-restricted-videos` | Moderators can add YouTube videos that are age-restricted or blocked in a major region, as temporary copies with a purple icon and hidden links (`restricted.js` and `links.js`, with `services/restricted` and the roitest2 bot), plus everything before it |
| `2026-12-27-last-message` | On phones, tapping Send or Tab twice or holding it, with an empty chat box, sends your last message again or puts it in the box (`room.js`), plus everything before it |
| `2026-12-27-broken-avatars` | Pictures with broken links hidden, as if the user had none (`avatars.js`), plus everything before it |
| `2026-12-27-tap-names` | Tapping a name in chat on phones types it in the chat box, and holding it opens the user's box (`reuse.js` and `users.js`), plus everything before it |
| `2026-12-27-emote-double-click` | Double-clicking an emote in chat types its code, without setting off its sound or swap (`reuse.js`), plus everything before it |
| `2026-12-27-hold-tab` | Holding Tab completes the word with a fill from the left, and completed words pulse once (`complete.js`), plus everything before it |
| `2026-12-27-show-refreshes` | Refreshing or closing the page shows in chat again, while short drops stay hidden (`connection.js`), plus everything before it |
| `2026-12-27-short-drops` | Hide Connection Interruptions, on at first, and Connection Details in the labs menu (`connection.js`), plus everything before it |
| `2026-12-27-links-shelved` | Hidden links and temporary links turned off, with their code kept (`links.js` and `expire.js`), plus everything before it. The copy in `labs/` has only this change since `2026-12-27-labs-menu` |
| `2026-12-27-expire-when-played` | Temporary links that expire 6 hours after the video starts playing instead of after it was added (`expire.js` and the link service), plus everything before it |
| `2026-12-27-labs-menu` | The beaker as a menu with Christmas Theme, Annoying Alerts and New Autocomplete, moved out of Feature Toggles (`labs-menu.js`), plus everything before it. In `labs/`, the versions before this one have no beaker when restored |
| `2026-12-27-autocomplete-toggle` | Tab Autocomplete as an option in Feature Toggles that starts on (`complete.js`), plus everything before it |
| `2026-12-27-clocks-first` | Chat times in Pregorian start as clocks on desktop too, plus everything before it |
| `2026-12-27-labs-launch` | Pregorian as the only room theme with Gregorian and the theme editor shelved, and Christmas Theme and Annoying Alerts on by default, plus everything before it. The first version published to `?labs` for the main room |
| `2026-12-27-info-button` | The Info button that opens and closes the links bar in Pregorian (`info.js`), plus everything before it |
| `2026-12-27-chat-notices` | An x on the poll, join, leave and connection notices in chat, a poll notice that goes to the poll, and Annoying Alerts as only the pulsing outline (`alerts.js`), plus everything before it |
| `2026-12-27-pregorian-playlist` | Pregorian with the playlist background, title emoji sized to the text and no "Add as temporary" checkbox, plus everything before it |
| `2026-12-27-pregorian-features` | Pregorian with roitest2's features back (slim scrollbars, dots for names, clocks on click, cinema mode) and the banner fitted behind the poll, and smaller corners on phones, plus everything before it |
| `2026-12-27-pregorian` | Pregorian, the v4c look on desktop, as the default theme, plus everything before it. The one below is from just before it |
| `2026-12-27-theme-editor` | The palette button and theme editor with saved profiles (`editor.js`), plus everything before it |
| `2026-12-27-gregorian-flush` | Gregorian as the default theme, without the Roundslop option, with flush button rows and a dark grey page, plus everything before it |
| `2026-12-27-gregorian` | The Gregorian theme and the two theme cards in Options (`themes.js`), with Roundslop still a separate option too, plus everything before it |
| `2026-12-27-christmas-toggle` | The Christmas theme as an option that starts off (`christmas.js`), plus everything before it |
| `2026-12-27-tab-complete` | Tab completion with faded letters and a small list above the chat box (`complete.js`), and the Tab and Send buttons on phones, plus everything before it |
| `2026-12-27-roundslop` | The Roundslop option (`roundslop.js`), plus everything before it |
| `2026-12-26-annoying-alerts` | The Annoying Alerts option (`alerts.js`) and the poll sound limited to once every 2 minutes (`polls.js`), plus everything before it |
| `2026-12-26-expiring-links` | Stand-in links that stop working after 6 hours for long raw videos (`expire.js`), plus everything before it |
| `2026-12-26-before-bunny` | The hidden links on long raw videos (`links.js`) and everything before them. A trial of a bunny.net player came next and was removed |
| `2026-12-26-hidden-links` | Links of raw videos of 10 minutes or longer hidden from regular viewers (`links.js`), and the emote row and smaller closed private messages on phones, plus everything before it |
| `2026-12-26-emote-box` | Emotes open in a box under the buttons on phones (`emotes.js`), flat playlist items and taking back a skip vote (`skip.js`), plus everything before it |
| `2026-12-26-before-sharing` | The add video box on phones (`add.js`) and everything before it, just before videos could be shared from phones |
| `2026-12-26-stay-connected` | Phones stay connected and muted for 3 minutes in the background (`background.js`), plus the mobile add video box and the `?labs` switch, plus everything before it |
| `2026-12-26-fast-chat` | Less repeated work on new messages, user boxes and playlist changes, plus everything before it |
| `2026-12-26-cinema-mode` | Cinema mode without the top bar, with a draggable chat edge and a ticket button in the chat box, plus everything before it |
| `2026-12-26-user-box` | One box for a user's picture, bio and options, on hover and click on desktop and over the chat on phones (`users.js`), plus everything before it |
| `2026-12-26-userlist-resize` | Everything up to the narrow mobile user list and the MOTD changes, plus the draggable user list with fading names and dots |
| `2026-12-26-playlist-bells` | Flush playlist with a filled background, square corners, and bells that ping you when an item plays (`bells.js`) |
| `2026-12-26-flat-boxes` | Flat button rows docked to the video and chat, boxed playlist numbers, plus mobile autoplay (`autoplay.js`) |
| `2026-12-26-mobile` | Mobile layout: menu button on the lights, video first, and only the video and chat while typing (`mobile.js`) |
| `2026-12-26-before-mobile` | Everything up to the aligned, see-through poll banner, before the mobile layout changes |
| `2026-12-26-memory-fixes` | Drag-to-resize version plus the chat and YouTube memory fixes and faster script loading |
| `2026-12-26-drag-resize` | Main room's code plus the drag-to-resize layout (`resize.js`) |
| `2026-12-26-v4c-parity` | Exact copy of the main room's CSS and JavaScript |
| `2026-12-26-starter` | First test code: Theater button, pink player bars, larger subtitles |

To restore a version, copy its files over the ones in `test/`. `labs/` is different: it holds the versions published to `?labs`, which `labs/publish.sh --restore NAME` puts back.
`resize.js`, `mobile.js`, `autoplay.js`, `bells.js`, `titles.js`, `users.js`, `add.js`, `skip.js`, `emotes.js`, `links.js`, `expire.js`, `polls.js`, `alerts.js`, `roundslop.js`, `complete.js`, `christmas.js`, `themes.js`, `connection.js`, `reuse.js`, `avatars.js`, `text-size.js`, `freep.js`, `suggest.js`, `curtain.js`, `achievements.js`, `update.js`, `patch-notes.js`, `playlist-buttons.js`, `playlist-drag.js`, `playlist-names.js`, `playlist-number.js`, `poll-history.js`, `betterer-polls.js` and `editor.js` are only used when the restored `room.js` has the lines that load them.

Not included:

- The service behind the stand-in links, in `supabase/functions/go/`, and the one behind the suggestion box, in `supabase/functions/suggest/`. Also who has earned which achievement, and the polls in Poll History, in Supabase.
- Settings kept in CyTube itself: emotes, chat filters, MOTD, permissions and playlist.
- The shared scripts and styles that the room loads from v4c.xyz, and the images from anax.feralhosting.com. A restored version uses whatever those sites serve at the time.
