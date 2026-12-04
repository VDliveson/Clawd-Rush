#!/usr/bin/env python3
"""Generate the story cutscene narration with an AI voice service, as MP3s the game plays (rush/voice/story-N.mp3).

Reads the caption lines from clawd-3d.html (the STORY list), so the voice always matches the on-screen text.
Set ONE of these in your own terminal first (the key is only read from the environment, never printed or saved):
    export OPENAI_API_KEY=...        # OpenAI text-to-speech
    export ELEVENLABS_API_KEY=...    # ElevenLabs
then run:  python3 make-narration.py
Re-run it whenever you change the captions, then rebuild the Mac app with ./make-app.sh.
"""
import json
import os
import pathlib
import re
import sys
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent
OUT = ROOT / "rush" / "voice"
STYLE = "Warm, cinematic storybook narrator. Hushed wonder on the first line, a hint of menace on the second, rising courage on the last. Unhurried but brisk."


def caption_lines():
    html = (ROOT / "clawd-3d.html").read_text()
    block = re.search(r"const STORY = \[(.*?)\n\];", html, re.S)
    if not block:
        sys.exit("Couldn't find the STORY captions in clawd-3d.html")
    return re.findall(r"\[[\d.]+, [\d.]+, '((?:[^'\\]|\\.)*)'\]", block.group(1))


def post(url, headers, body):
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"Content-Type": "application/json", **headers})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.read()
    except urllib.error.HTTPError as e:  # show the service's error message, never the request headers
        sys.exit(f"Voice service error {e.code}: {e.read().decode(errors='replace')[:300]}")


def openai(text, key):
    return post("https://api.openai.com/v1/audio/speech", {"Authorization": f"Bearer {key}"},
                {"model": "gpt-4o-mini-tts", "voice": "fable", "input": text, "instructions": STYLE, "response_format": "mp3"})


def elevenlabs(text, key):
    voice = os.environ.get("ELEVENLABS_VOICE_ID", "JBFqnCBsd6RMkjVDRZzb")  # default: "George", a British narrator voice
    return post(f"https://api.elevenlabs.io/v1/text-to-speech/{voice}?output_format=mp3_44100_128", {"xi-api-key": key},
                {"text": text, "model_id": "eleven_multilingual_v2", "voice_settings": {"stability": 0.45, "similarity_boost": 0.8, "style": 0.35}})


def main():
    if os.environ.get("OPENAI_API_KEY"):
        speak, key, name = openai, os.environ["OPENAI_API_KEY"], "OpenAI"
    elif os.environ.get("ELEVENLABS_API_KEY"):
        speak, key, name = elevenlabs, os.environ["ELEVENLABS_API_KEY"], "ElevenLabs"
    else:
        sys.exit("Set OPENAI_API_KEY or ELEVENLABS_API_KEY in this terminal first (see the top of this file).")
    lines = caption_lines()
    OUT.mkdir(parents=True, exist_ok=True)
    files = []
    for i, text in enumerate(lines, 1):
        path = OUT / f"story-{i}.mp3"
        path.write_bytes(speak(text, key))
        files.append(path.name)
        print(f"{name}: {path.relative_to(ROOT)}  ({text})")
    (OUT / "voice.json").write_text(json.dumps(files))  # the game reads this list
    print("Done. Reload the game; run ./make-app.sh to put the voice in the Mac app too.")


if __name__ == "__main__":
    main()
