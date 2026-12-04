# Claude Rush

A voxel endless runner built with three.js. Jump, slide and collect tokens through five worlds, with an online leaderboard.

<p>
  <img src="docs/screenshots/menu.jpg" width="240" alt="Main menu">
  <img src="docs/screenshots/chase.jpg" width="240" alt="Chase camera, portrait">
</p>
<img src="docs/screenshots/side.jpg" width="490" alt="Side camera, landscape">

## Controls

- **Touch:** swipe up to jump (hold for a higher jump), swipe down to slide.
- **Keyboard:** Space, W or Up to jump. S or Down to slide. C changes the camera, V changes the view, P pauses, M mutes.
- **Mouse:** click to jump.

There are three camera views: side, chase and first person. On iPhone, side view plays in landscape and the other two in portrait.

## Play in a browser

```bash
python3 serve.py
```

Then open http://localhost:8765/clawd-3d.html. The server listens on localhost only.

## Mac app

Download or clone the repo, then in Terminal:

```bash
bash install.sh
```

This builds `Claude Rush.app` on your Mac and puts it in `~/Applications`. It needs Python 3. It opens in Chrome app mode, or in your default browser if Chrome isn't installed.

## iOS app

Open `ios/ClaudeRush.xcodeproj` in Xcode, pick your own signing team, and run it on a simulator or your iPhone.

## Leaderboard

Scores go to a Supabase Edge Function. See [supabase/README.md](supabase/README.md) to run your own.
