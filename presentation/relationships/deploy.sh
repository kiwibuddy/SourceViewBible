#!/bin/bash
# Rebuild and publish SourceView Relationships to https://sourceview-relationships.vercel.app (only index.html is uploaded).
set -e
cd "$(dirname "$0")"
python3 build.py
mkdir -p dist
python3 -c "p='index.html';s=open(p).read();open('dist/index.html','w').write(s.replace('<meta charset=\"utf-8\">','<meta charset=\"utf-8\">\n<meta name=\"robots\" content=\"noindex, nofollow\">',1))"
printf '{"cleanUrls":true,"headers":[{"source":"/(.*)","headers":[{"key":"X-Robots-Tag","value":"noindex, nofollow"}]}]}\n' > dist/vercel.json
printf ".env*\n.vercel\n" > dist/.vercelignore
cd dist && vercel deploy --prod --yes
