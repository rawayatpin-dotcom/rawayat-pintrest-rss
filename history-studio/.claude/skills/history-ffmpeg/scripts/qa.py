#!/usr/bin/env python3
"""Measure a finished video and print PASS / FAIL for each gate. Writes a contact sheet to look at.

Usage: python qa.py final.mp4 [--size 1080x1920] [--sheet sheet.jpg] [--max-freeze 2.0] [--max-gap 1.2]
Exit code 1 when any gate fails. Measuring is not hearing: a person still listens before upload.
"""
import argparse, json, re, subprocess, sys


def ff(args):
    return subprocess.run(["ffmpeg", "-hide_banner", "-nostats", *args], capture_output=True,
                          text=True, encoding="utf-8", errors="replace").stderr


def main():
    a = argparse.ArgumentParser()
    a.add_argument("video")
    a.add_argument("--size", default="1080x1920")
    a.add_argument("--sheet", default="contact-sheet.jpg")
    a.add_argument("--max-freeze", type=float, default=2.0)
    a.add_argument("--max-gap", type=float, default=1.2)
    o = a.parse_args()
    p = subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", o.video],
                       capture_output=True, text=True)
    if p.returncode:
        sys.exit(p.stderr)
    info = json.loads(p.stdout)
    v = next((s for s in info["streams"] if s["codec_type"] == "video"), None)
    au = next((s for s in info["streams"] if s["codec_type"] == "audio"), None)
    if not v:
        sys.exit("no video stream")
    dur = float(info["format"]["duration"])
    rows = [("size", f"{v['width']}x{v['height']}", f"{v['width']}x{v['height']}" == o.size)]
    rows.append(("has sound", "yes" if au else "no", bool(au)))
    if au:
        log = ff(["-i", o.video, "-af", "ebur128=peak=true", "-f", "null", "-"])
        s = log[log.rfind("Summary:"):]
        lufs = float(re.search(r"I:\s+(-?[\d.]+|-inf) LUFS", s).group(1))
        peak = float(re.search(r"Peak:\s+(-?[\d.]+|-inf) dBFS", s).group(1))
        rows += [("loudness", f"{lufs} LUFS", -16 <= lufs <= -13), ("true peak", f"{peak} dBTP", peak <= -1)]
        gaps = re.findall(r"silence_duration: ([\d.]+)", ff(["-i", o.video, "-af", "silencedetect=n=-45dB:d=0.3", "-f", "null", "-"]))
        g = max(map(float, gaps), default=0)
        rows.append(("longest silence", f"{g:.2f}s", g <= o.max_gap))
    pic = ff(["-i", o.video, "-vf", f"blackdetect=d=0.2:pix_th=0.08,freezedetect=n=-60dB:d={o.max_freeze}", "-an", "-f", "null", "-"])
    blacks = [float(x) for x in re.findall(r"black_start:([\d.]+)", pic)]
    freezes = [float(x) for x in re.findall(r"freeze_start: ([\d.]+)", pic)]
    rows.append(("first frame not black", "ok" if 0.0 not in blacks else "black", 0.0 not in blacks))
    rows.append(("frozen picture", f"at {freezes}" if freezes else "none", not freezes))
    n = 20
    ff(["-y", "-i", o.video, "-vf", f"fps={n / dur:.6f},scale=270:-2,tile=5x4:padding=6", "-frames:v", "1", "-q:v", "3", o.sheet])
    print(f"{o.video}  {dur:.2f}s")
    for name, val, ok in rows:
        print(f"  {'PASS' if ok else 'FAIL'}  {name}: {val}")
    print(f"  contact sheet: {o.sheet}  (open it and look)")
    sys.exit(0 if all(r[2] for r in rows) else 1)


if __name__ == "__main__":
    main()
