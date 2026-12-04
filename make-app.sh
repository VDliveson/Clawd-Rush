#!/bin/bash
# Builds "Claude Rush.app": a double-click Mac app with the game bundled inside (works offline, can be moved anywhere).
# Opening it starts the local game server (this Mac only) and opens the game in its own window; quitting it stops the server.
# Re-run after editing the game to refresh the copy inside the app.
set -euo pipefail
cd "$(dirname "$0")"
APP="Claude Rush.app"
rm -rf "$APP"

osacompile -s -o "$APP" <<'EOF'
property serverPid : ""
property gameURL : "http://localhost:8765/clawd-3d.html"

on serverUp()
	try
		do shell script "curl -fs -o /dev/null " & gameURL
		return true
	on error
		return false
	end try
end serverUp

on run
	if not serverUp() then
		try
			do shell script "command -v python3 >/dev/null && python3 -c 'import http.server'"
		on error
			display dialog "Claude Rush needs Python 3. Install Apple's command line tools (Terminal: xcode-select --install), then open the app again." buttons {"OK"} default button 1 with icon caution
			quit
			return
		end try
		set gameDir to POSIX path of (path to me) & "Contents/Resources/game"
		set serverPid to do shell script "cd " & quoted form of gameDir & "; nohup python3 serve.py </dev/null >/dev/null 2>&1 & echo $!" -- not "cd && ...&": that backgrounds a subshell that holds the pipe open (applet hangs, pid is wrong)
		repeat 50 times
			if serverUp() then exit repeat
			delay 0.1
		end repeat
	end if
	-- own window in Chrome (app mode) if installed, else the default browser
	try
		do shell script "open -na 'Google Chrome' --args --app=" & gameURL
	on error
		open location gameURL
	end try
end run

on reopen
	run
end reopen

on quit
	if serverPid is not "" then do shell script "kill " & serverPid & " 2>/dev/null || true"
	continue quit
end quit
EOF

GAME="$APP/Contents/Resources/game"
mkdir -p "$GAME"
cp -R clawd-3d.html serve.py rush vendor "$GAME/"
/usr/libexec/PlistBuddy -c "Set :CFBundleName Claude Rush" "$APP/Contents/Info.plist"
VERSION=$(sed -n "s/^const VERSION = '\([^']*\)'.*/\1/p" clawd-3d.html) # one source of truth: the game's VERSION
/usr/libexec/PlistBuddy -c "Add :CFBundleShortVersionString string $VERSION" -c "Add :CFBundleVersion string $VERSION" "$APP/Contents/Info.plist" 2>/dev/null ||
  /usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $VERSION" -c "Set :CFBundleVersion $VERSION" "$APP/Contents/Info.plist"

# custom icon: icon.svg -> PNG (QuickLook renders SVG) -> .icns; drop the applet's asset-catalog icon so ours wins
TMP=$(mktemp -d); SET="$TMP/icon.iconset"; mkdir "$SET"
qlmanage -t -s 1024 -o "$TMP" icon.svg >/dev/null 2>&1
for s in 16 32 128 256 512; do
  sips -z $s $s "$TMP/icon.svg.png" --out "$SET/icon_${s}x${s}.png" >/dev/null
  sips -z $((s*2)) $((s*2)) "$TMP/icon.svg.png" --out "$SET/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$SET" -o "$APP/Contents/Resources/applet.icns"
rm -rf "$TMP" "$APP/Contents/Resources/Assets.car"
/usr/libexec/PlistBuddy -c "Delete :CFBundleIconName" "$APP/Contents/Info.plist"
touch "$APP" # nudge Finder to refresh the icon
codesign --force --deep -s - "$APP" 2>/dev/null || true # ad-hoc signature after the edits above
echo "Built $APP (v$VERSION)"
