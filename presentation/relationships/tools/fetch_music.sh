#!/bin/bash
# Fetch the Play soundtrack's library tracks into music/library/ (kept out of git; ~68 MB).
# All by Kevin MacLeod (incompetech.com), licensed under Creative Commons: By Attribution 4.0
# (https://creativecommons.org/licenses/by/4.0/). The credits show in the page's About panel and the Play cog.
# The list here must match the library entries in src/play-music.js.
set -e
cd "$(dirname "$0")/.."
mkdir -p music/library
BASE="https://incompetech.com/music/royalty-free/mp3-royaltyfree"
while IFS='|' read -r file title; do
  [ -z "$file" ] && continue
  if [ ! -s "music/library/$file" ]; then
    url="$BASE/$(python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1]))' "$title").mp3"
    echo "fetching $title"
    curl -sSfL -o "music/library/$file" "$url"
  fi
done <<'LIST'
five-armies.mp3|Five Armies
heroic-age.mp3|Heroic Age
majestic-hills.mp3|Majestic Hills
clash-defiant.mp3|Clash Defiant
long-road-ahead.mp3|Long Road Ahead
ancient-rite.mp3|Ancient Rite
lost-time.mp3|Lost Time
eternal-hope.mp3|Eternal Hope
meditation-impromptu-02.mp3|Meditation Impromptu 02
LIST
ls -la music/library
