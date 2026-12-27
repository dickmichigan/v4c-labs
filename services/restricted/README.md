# Age-restricted videos

Makes temporary copies of age-restricted YouTube videos of up to 2 hours for roitest2. `server.js` says how it works. `test/restricted.js` is the part in the room. It is its own Fly.io app, apart from the bots.

## Setup

1. Pick an app name. Put it in `fly.toml`, and in `SERVICE` in `test/restricted.js`.
2. `fly apps create NAME`, then `fly deploy --ha=false`, so there is only one machine and one disk.
3. The YouTube sign-in is a cookies file from a spare account, stored only as a Fly secret. Never commit it.
   - Export it from a Firefox profile that is used for nothing else and is closed: `yt-dlp --cookies-from-browser "firefox:PATH OF THE PROFILE" --cookies cookies.txt --skip-download URL`
   - Save it, base64 encoded, as the secret `YT_COOKIES`, and delete the file.
   - Add this to `fly.toml` and deploy again:

         [[files]]
           guest_path = "/run/cookies.txt"
           secret_name = "YT_COOKIES"

## If it stops working

- Every video fails: raise the version of yt-dlp in the `Dockerfile`, and deploy again.
- "YouTube did not accept the server's account": export the cookies again and replace the secret.
- "YouTube is blocking the server": YouTube refuses this server's address. A new sign-in may help.

## Undo

Delete the AGE-RESTRICTED VIDEOS section in `test/room.js`, and the videos are refused as before. `fly apps destroy NAME` deletes the server, its copies and the sign-in, and ends its cost.
