#!/bin/bash
# Rebuild the deck and publish it to https://sourceview-youversion.vercel.app (only index.html + the film).
set -e
cd "$(dirname "$0")"
python3 build.py
mkdir -p dist/media/video
cp index.html dist/index.html
cp media/video/ColourAd.mp4 dist/media/video/ 2>/dev/null || true
python3 -c "p='dist/index.html';s=open(p).read();open(p,'w').write(s.replace('<meta charset=\"utf-8\">','<meta charset=\"utf-8\">\n<meta name=\"robots\" content=\"noindex, nofollow\">',1))"
cd dist && vercel deploy --prod --yes
