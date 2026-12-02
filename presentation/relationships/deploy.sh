#!/bin/bash
# Rebuild and publish SourceView Relationships to https://sourceview-relationships.vercel.app (index.html plus the lazily loaded words.js, runs.js and the Play soundtrack in music/).
set -e
cd "$(dirname "$0")"
python3 build.py
mkdir -p dist
python3 -c "p='index.html';s=open(p).read();open('dist/index.html','w').write(s.replace('<meta charset=\"utf-8\">','<meta charset=\"utf-8\">\n<meta name=\"robots\" content=\"noindex, nofollow\">',1))"
cp words.js dist/words.js
cp runs.js dist/runs.js
mkdir -p dist/icons && cp icons/*.png dist/icons/ && cp manifest.webmanifest dist/   # the nebula home-screen icon
./tools/fetch_music.sh >/dev/null   # library tracks (kept out of git)
mkdir -p dist/music/library && cp music/*.mp3 dist/music/ && cp music/library/*.mp3 dist/music/library/
printf '{"cleanUrls":true,"headers":[{"source":"/(.*)","headers":[{"key":"X-Robots-Tag","value":"noindex, nofollow"}]}]}\n' > dist/vercel.json
printf ".env*\n.vercel\n" > dist/.vercelignore
cd dist && vercel deploy --prod --yes
