#!/bin/bash
# Double-click to play Claude Rush. Starts the local game server (reachable from this Mac only)
# and opens the game in your default browser. Works offline: three.js is bundled in vendor/.
# Close this Terminal window (or press Ctrl+C) to stop the server.
cd "$(dirname "$0")" || exit 1
URL="http://localhost:8765/clawd-3d.html"

# Already running (e.g. a second double-click): just open the game.
if curl -fs -o /dev/null "$URL"; then
  open "$URL"
  exit 0
fi

if ! command -v python3 >/dev/null; then
  echo "python3 is needed to run the game server. Install it with: xcode-select --install"
  read -r -p "Press Return to close."
  exit 1
fi

# Open the browser as soon as the server answers (gives up after ~5 s).
(for _ in $(seq 1 50); do
  if curl -fs -o /dev/null "$URL"; then open "$URL"; exit 0; fi
  sleep 0.1
done) &

echo "Claude Rush is running at $URL"
echo "Leave this window open while you play. Close it (or press Ctrl+C) to stop."
exec python3 serve.py
