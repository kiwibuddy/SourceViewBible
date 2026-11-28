#!/bin/bash
# Double-click to present: serves this folder on http://localhost:8431 so the
# phone videos and David's YouTube teaching play inside the deck. Keep this window open.
cd "$(dirname "$0")"
PORT=8431
( sleep 1; open "http://localhost:$PORT/index.html" ) &
echo "Serving the SourceView × YouVersion deck on http://localhost:$PORT  (Ctrl+C to stop)"
python3 -m http.server "$PORT" --bind 127.0.0.1
