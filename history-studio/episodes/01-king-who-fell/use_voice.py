#!/usr/bin/env python3
"""Fit the film to a new voice:  python use_voice.py voice/timing.json

Moves every shot and caption to the times in timing.json, then rebuilds effects and music to match.
"""
import json, re, shutil, subprocess, sys
from pathlib import Path

if len(sys.argv) != 2:
    sys.exit(__doc__)
FILM = Path(__file__).resolve().parent / "film"
voice = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
script = {l["id"]: l for l in json.loads((FILM / "script.json").read_text(encoding="utf-8"))["lines"]}
if [l["id"] for l in voice["lines"]] != list(script):
    sys.exit("timing.json and film/script.json do not have the same lines")
lines = [{"id": l["id"], "start": l["start"], "end": l["end"], "text": re.sub(r"\s*\[[^\]]+\]", "", script[l["id"]].get("caption", script[l["id"]]["text"])),
          "key": script[l["id"]].get("key", []), "king": script[l["id"]].get("speaker") == "King"} for l in voice["lines"]]
(FILM / "lib" / "timing.js").write_text("window.TIMING=" + json.dumps({"duration": voice["duration"], "lines": lines}, indent=1, ensure_ascii=False) + ";\n", encoding="utf-8")
page = FILM / "index.html"
page.write_text(re.sub(r'(data-start="0" data-duration=")[\d.]+', rf'\g<1>{voice["duration"]}', page.read_text(encoding="utf-8"), count=1), encoding="utf-8")
node = shutil.which("node") or sys.exit("Node.js is not installed")
for cmd in ([node, str(FILM / "cues.cjs")], [sys.executable, str(FILM / "build_sound.py")]):
    if subprocess.run(cmd).returncode:
        sys.exit("stopped: " + " ".join(cmd))
print("Film, captions, effects and music now follow the new voice. Render the film folder next.")
