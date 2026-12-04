#!/bin/bash
# Cuts a release: sets the version everywhere, then rebuilds the Mac app and the shareable zip.
#   bash release.sh 1.1.0
# The version lives in clawd-3d.html (const VERSION, shown in the menu/settings and sent with leaderboard scores);
# this copies it into the iOS project (MARKETING_VERSION) and bumps the iOS build number. Rebuild the iPhone app in Xcode afterwards.
set -euo pipefail
cd "$(dirname "$0")"
V=${1:?usage: bash release.sh 1.2.3}
[[ $V =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "version must look like 1.2.3"; exit 1; }

sed -i '' "s/^const VERSION = '[^']*'/const VERSION = '$V'/" clawd-3d.html
P=ios/ClaudeRush.xcodeproj/project.pbxproj
BUILD=$(( $(sed -n 's/.*CURRENT_PROJECT_VERSION = \([0-9]*\);/\1/p' $P | head -1) + 1 ))
sed -i '' -e "s/MARKETING_VERSION = [^;]*;/MARKETING_VERSION = $V;/" -e "s/CURRENT_PROJECT_VERSION = [0-9]*;/CURRENT_PROJECT_VERSION = $BUILD;/" $P

bash make-app.sh
(cd .. && rm -f clawd-jump/Claude-Rush.zip && zip -qr clawd-jump/Claude-Rush.zip clawd-jump/{clawd-3d.html,serve.py,rush,vendor,icon.svg,make-app.sh,install.sh,"Claude Rush.command"} -x '*.DS_Store')
echo "Released v$V (iOS build $BUILD). Zip: Claude-Rush.zip"
