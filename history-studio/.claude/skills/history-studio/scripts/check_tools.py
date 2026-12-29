#!/usr/bin/env python3
"""Prove that each History Studio tool works on this computer. Prints a PASS / FAIL / MISSING table.

  python check_tools.py          quick (about 20 seconds)
  python check_tools.py --render also renders a one-second HyperFrames film (a minute or two)

Exit code 1 if anything a video needs does not work. Works on Windows, macOS and Linux. Installs nothing.
"""
import argparse, json, os, re, shutil, subprocess, sys, tempfile, urllib.request
from pathlib import Path

ROWS = []


def row(name, state, note, needed=True):
    ROWS.append((name, state, note, needed))


def run(cmd, timeout=60, **k):
    exe = shutil.which(cmd[0])
    if not exe:
        return None
    try:
        return subprocess.run([exe, *cmd[1:]], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout, **k)
    except (subprocess.TimeoutExpired, OSError) as e:
        return subprocess.CompletedProcess(cmd, 1, "", str(e))


def ffmpeg(tmp):
    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        return row("FFmpeg", "MISSING", "install FFmpeg and put it on PATH")
    out = str(Path(tmp) / "t.mp4")
    r = run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=270x480:d=1", "-f", "lavfi", "-i", "sine=d=1", "-filter_complex",
             "[1:a]asplit[a][b];[a][b]sidechaincompress,loudnorm=I=-14[o]", "-map", "0:v", "-map", "[o]", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", out])
    p = run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_name", "-of", "csv=p=0", out])
    ok = r.returncode == 0 and "h264" in p.stdout and "aac" in p.stdout
    row("FFmpeg", "PASS" if ok else "FAIL", "made a test video with ducking and loudness" if ok else (r.stderr.strip()[-160:] or "no video came out"))


def node():
    r = run(["node", "--version"])
    if not r:
        return row("Node.js", "MISSING", "install Node.js 24 LTS from nodejs.org")
    v = tuple(int(x) for x in re.findall(r"\d+", r.stdout)[:2])
    row("Node.js", "PASS" if v >= (22, 19) else "FAIL", r.stdout.strip() + ("" if v >= (22, 19) else ", HyperFrames needs 22.19 or newer"))


def hyperframes(tmp, render):
    env = dict(os.environ, HYPERFRAMES_NO_TELEMETRY="1")
    base = ["hyperframes"] if shutil.which("hyperframes") else ["npx", "--no-install", "hyperframes"]
    r = run([*base, "doctor", "--json"], 90, env=env, cwd=tmp)
    if not r or r.returncode and "{" not in r.stdout:
        return row("HyperFrames", "MISSING", "run: npm install -g hyperframes")
    try:
        d = json.loads(r.stdout[r.stdout.index("{"):])
    except ValueError:
        return row("HyperFrames", "FAIL", "its doctor command gave no readable answer")
    if not d.get("renderReady", d.get("ok")):
        return row("HyperFrames", "FAIL", "installed, not ready to render: run hyperframes doctor")
    if not render:
        return row("HyperFrames", "PASS", "its own doctor says it can render (use --render to prove it)")
    p = Path(tmp) / "film"
    p.mkdir()
    (p / "index.html").write_text('<!doctype html><html><head><meta charset="UTF-8"><style>body{margin:0;background:#e2452c}</style></head><body><div id="root" data-composition-id="main" data-start="0" '
                                  'data-duration="1" data-width="270" data-height="480" data-fps="30"><canvas id="c" width="270" height="480"></canvas></div><script>const c=document.getElementById("c").getContext("2d");'
                                  'const d=t=>{c.fillStyle="#e2452c";c.fillRect(0,0,270,480);c.fillStyle="#fff";c.fillRect(20+t*180,200,50,50)};window.addEventListener("hf-seek",e=>d(e.detail.time));d(0)</script></body></html>', encoding="utf-8")
    r = run([*base, "render", "--quality", "draft", "--output", str(Path(tmp) / "film.mp4")], 240, env=env, cwd=p)
    ok = r.returncode == 0 and (Path(tmp) / "film.mp4").exists()
    row("HyperFrames", "PASS" if ok else "FAIL", "rendered a one-second film" if ok else "render failed: " + (r.stderr or r.stdout).strip()[-160:])


def skills():
    here = Path(__file__).resolve().parents[2]
    roots = [here, Path.home() / ".claude" / "skills", Path.cwd() / ".claude" / "skills"]
    plug = Path.home() / ".claude" / "plugins"
    found = {p.parent.name for r in roots if r.exists() for p in r.glob("*/SKILL.md")}
    found |= {p.parent.name for p in plug.rglob("SKILL.md")} if plug.exists() else set()
    for name, how in (("history-story", ""), ("history-director", ""), ("history-voice", ""), ("history-ffmpeg", ""),
                      ("hyperframes", "npx hyperframes skills update"), ("ffmpeg-skill", "npx ffmpeg-skill@5.6.0 setup --no-ffmpeg")):
        row("Skill " + name, "PASS" if name in found else "MISSING", "installed" if name in found else "run: " + (how or "python install.py"))


def voicebox():
    base = os.environ.get("VOICEBOX_URL", "http://127.0.0.1:17493")
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        opener.open(base + "/health", timeout=5).read()
        profiles = json.loads(opener.open(base + "/profiles", timeout=10).read())
    except (OSError, ValueError):
        return row("Voicebox", "FAIL", f"not answering at {base}: open the Voicebox app")
    profiles = profiles if isinstance(profiles, list) else profiles.get("profiles", [])
    kok = [p.get("name", "?") for p in profiles if "kokoro" in (str(p.get("default_engine")) + str(p.get("preset_engine"))).lower()]
    if not profiles:
        return row("Voicebox", "FAIL", "running, but it has no voice profile yet: make one in the app")
    row("Voicebox", "PASS", f"running, {len(profiles)} voice(s)" + (f"; set to Kokoro, change these: {', '.join(kok)}" if kok else ""))


def extras():
    exe = shutil.which("blender") or next((str(p) for g in ("C:/Program Files/Blender Foundation/*/blender.exe", "/Applications/Blender.app/Contents/MacOS/Blender")
                                           for p in Path(Path(g).anchor or "/").glob(str(Path(g).relative_to(Path(g).anchor)))), None)
    row("Blender", "PASS" if exe else "MISSING", exe or "only needed for 3D scenes", False)
    g = run(["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader"])
    row("NVIDIA GPU", "PASS" if g and g.returncode == 0 else "MISSING", g.stdout.strip() if g and g.returncode == 0 else "voices and 3D will be slower without one", False)
    free = shutil.disk_usage(Path.home()).free / 1e9
    row("Disk space", "PASS" if free > 10 else "FAIL", f"{free:.0f} GB free", False)


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--render", action="store_true")
    o = a.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        ffmpeg(tmp); node(); hyperframes(tmp, o.render)
    skills(); voicebox(); extras()
    w = max(len(r[0]) for r in ROWS)
    for name, state, note, needed in ROWS:
        print(f"{state:<8}{name:<{w + 2}}{note}{'' if needed else '  (optional)'}")
    bad = [r[0] for r in ROWS if r[3] and r[1] != "PASS"]
    print("\nReady to make a video." if not bad else "\nNot ready. Fix first: " + ", ".join(bad))
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
