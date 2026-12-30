# Restricted videos

Makes temporary copies of YouTube videos of up to 2 hours that are age-restricted, or blocked in a major region but not in the US, for roitest2 and v4c. Also of TikTok, Twitter, Instagram and Bluesky videos of up to 10 minutes, which only roitest2 asks for so far. Up to 20 videos can be waiting at one time, from all sites together. `server.js` says how it works. `test/restricted.js` is the part in the room. It is its own Fly.io app, apart from the bots.

`bot-restricted.cjs` goes in the bot of each room. It tells the server when copies leave the playlist, and says how to install it. A room whose bot doesn't have it can't use this, because its copies would be deleted after 10 minutes.

The disk is 5 GB, so only a few long films fit at once.

## Setup

The app is `roitest2-videos-4d8b8c`. To set it up again under another name, change it in `fly.toml` and in `SERVICE` in `test/restricted.js`.

1. `fly apps create NAME`
2. The YouTube sign-in is a cookies file from a spare account, stored only as a Fly secret. Never commit it. Export it from a Firefox profile that is used for nothing else and is closed: `yt-dlp --cookies-from-browser "firefox:PATH OF THE PROFILE" --cookies cookies.txt --skip-download URL`
3. Save it, base64 encoded, as the secret `YT_COOKIES`, with `fly secrets import --stage`, and delete the file.
4. Save a long random text as the secret `BOT_KEY` here and in the app of each bot.
5. `fly deploy --ha=false`, so there is only one machine and one disk.

## If it stops working

- Every video fails: raise the version of yt-dlp in the `Dockerfile`, and deploy again.
- Only videos from one other site fail: also raise the version of yt-dlp. None of them has a sign-in here, so the site may have started to ask for one. yt-dlp's `curl-cffi` part, in the `Dockerfile`, makes it look like a browser to them.
- "YouTube did not accept the server's account": export the cookies again and replace the secret.
- "YouTube is blocking the server": YouTube refuses this server's address. A new sign-in may help.

Vimeo was tried on 2026-12-30 and dropped, because it refuses this server. The code is in the branch `claude/vimeo-shelved`.

## Undo

Delete the RESTRICTED VIDEOS section in `test/room.js`, and CyTube treats these videos as before. In each bot, delete the line that starts `lib/restricted.js`, and deploy it again. `fly apps destroy NAME` deletes the server, its copies and the sign-in, and ends its cost.
