#!/bin/sh
# Moves the test room's files to ?labs, which the main room uses. Run it by hand, and only when
# the owner asks for it. Nothing is live until the result is merged into main.
#
#   labs/publish.sh NAME            copies test/ to labs/room/, and saves that version as NAME
#   labs/publish.sh --restore NAME  puts a saved version back in labs/room/
#
# The achievements and the Market are only for the test room for now, so they are left out, along with
# their sections in room.js and room.css. To publish them, once the owner asks for that, take out the HELD BACK part.
#
# Saved versions are in backups/labs/. Start their names with the date.
set -e
cd "$(dirname "$0")/.."
restore=
if [ "$1" = "--restore" ]; then restore=1; shift; fi
case "$1" in ""|-*|*/*|.*) echo "Give the version a name, such as 2026-12-27-launch" >&2; exit 1;; esac
saved="backups/labs/$1"
if [ -n "$restore" ]; then
  [ -d "$saved" ] || { echo "There is no $saved" >&2; exit 1; }
else
  [ ! -e "$saved" ] || { echo "$saved already exists" >&2; exit 1; }
  mkdir -p backups/labs
  cp -r test "$saved"
  # HELD BACK: from the ACHIEVEMENTS and MARKET headings up to the next heading
  rm -f "$saved/achievements.js" "$saved/market.js"
  for file in room.js room.css; do
    awk '/^\/\* === /{ skip = /^\/\* === (ACHIEVEMENTS|MARKET) === / } !skip' "test/$file" > "$saved/$file"
  done
  if grep -rqiE "achieve|market" "$saved"; then
    echo "Stopped: the achievements or the Market are still mentioned in these files of $saved:" >&2
    grep -rliE "achieve|market" "$saved" >&2
    rm -rf "$saved"
    exit 1
  fi
  # END OF HELD BACK
  # The copy loads its own files, not the test room's
  sed -i 's#v4c-labs/test/#v4c-labs/labs/room/#g' "$saved"/*
fi
rm -rf labs/room
cp -r "$saved" labs/room
