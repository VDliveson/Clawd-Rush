#!/bin/bash
# Installs Claude Rush on this Mac and opens it.
# Run in Terminal from the unzipped game folder:   bash install.sh
# The app is built here (not downloaded), so macOS doesn't block it with "Apple could not verify".
# It lands in ~/Applications (no admin password needed); open it from Launchpad or Spotlight afterwards.
set -euo pipefail
cd "$(dirname "$0")"

command -v python3 >/dev/null || { echo "Claude Rush needs Python 3. Run:  xcode-select --install   then run this again."; exit 1; }

bash make-app.sh
mkdir -p ~/Applications
rm -rf ~/Applications/"Claude Rush.app"
cp -R "Claude Rush.app" ~/Applications/
xattr -dr com.apple.quarantine ~/Applications/"Claude Rush.app" # this copy was built here; drop the "downloaded" flag its files inherited from the zip
echo "Installed to ~/Applications/Claude Rush.app"
open ~/Applications/"Claude Rush.app"
