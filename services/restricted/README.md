# Restricted videos

Makes temporary copies of YouTube videos of up to 2 hours that are age-restricted, or blocked in a major region but not in the US, for roitest2. `server.js` says how it works. `test/restricted.js` is the part in the room. It is its own Fly.io app, apart from the bots.

`bot-restricted.cjs` is for the roitest2 bot. It keeps videos from playing before their copy is ready, without a moderator in the room. It says how to install it.

The disk is 5 GB, so only a few long films fit at once. While there are copies, the server is in the room as a guest named `VideoCopies`, because it can't see the playlist otherwise.

## Setup

The app is `roitest2-videos-4d8b8c`. To set it up again under another name, change it in `fly.toml` and in `SERVICE` in `test/restricted.js`.

1. `fly apps create NAME`
2. The YouTube sign-in is a cookies file from a spare account, stored only as a Fly secret. Never commit it. Export it from a Firefox profile that is used for nothing else and is closed: `yt-dlp --cookies-from-browser "firefox:PATH OF THE PROFILE" --cookies cookies.txt --skip-download URL`
3. Save it, base64 encoded, as the secret `YT_COOKIES`, with `fly secrets import --stage`, and delete the file.
4. `fly deploy --ha=false`, so there is only one machine and one disk.

## If it stops working

- Every video fails: raise the version of yt-dlp in the `Dockerfile`, and deploy again.
- "YouTube did not accept the server's account": export the cookies again and replace the secret.
- "YouTube is blocking the server": YouTube refuses this server's address. A new sign-in may help.

## Undo

Delete the RESTRICTED VIDEOS section in `test/room.js`, and CyTube treats these videos as before. In the bot, delete the line that starts `lib/restricted.js`, and deploy it again. `fly apps destroy NAME` deletes the server, its copies and the sign-in, and ends its cost.
