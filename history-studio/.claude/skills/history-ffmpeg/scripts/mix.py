#!/usr/bin/env python3
"""Mix voice + music + ambience + effects, duck the beds under the voice, hit a loudness target.

Usage:
  python mix.py --video picture.mp4 --voice voice.wav --out final.mp4 \
      [--music music.mp3] [--ambience amb.wav] [--sfx sfx.wav] \
      [--music-db -18] [--ambience-db -24] [--sfx-db -6] [--duck gentle|strong] \
      [--lufs -14] [--tp -1.5]

Works on Windows, macOS and Linux. Needs only ffmpeg on PATH.
Every input is padded or trimmed to the picture length, so beds never drop out early.
"""
import argparse, json, re, subprocess, sys

DUCK = {  # gentle keeps the bed close to its level between lines (no "sound drops away" gaps)
    "gentle": "threshold=0.05:ratio=3:attack=60:release=500",
    "strong": "threshold=0.03:ratio=8:attack=20:release=350",
}


def run(cmd):
    p = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if p.returncode:
        sys.exit("ffmpeg failed:\n" + p.stderr[-1500:])
    return p.stderr


def duration(path):
    p = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of",
                        "default=nw=1:nk=1", path], capture_output=True, text=True)
    if p.returncode:
        sys.exit(f"cannot read {path}: {p.stderr.strip()}")
    return float(p.stdout.strip())


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--video", required=True)
    a.add_argument("--voice", required=True)
    a.add_argument("--out", required=True)
    for bed in ("music", "ambience", "sfx"):
        a.add_argument("--" + bed)
    a.add_argument("--music-db", type=float, default=-18)
    a.add_argument("--ambience-db", type=float, default=-24)
    a.add_argument("--sfx-db", type=float, default=-6)
    a.add_argument("--duck", choices=DUCK, default="gentle")
    a.add_argument("--lufs", type=float, default=-14)
    a.add_argument("--tp", type=float, default=-1.5)
    o = a.parse_args()
    length = duration(o.video)

    inputs, graph, mixed = ["-i", o.video, "-i", o.voice], [], ["[vox]"]
    beds = [(n, getattr(o, n), getattr(o, n + "_db")) for n in ("music", "ambience", "sfx") if getattr(o, n)]
    ducked = [b for b in beds if b[0] != "sfx"]
    base = "aresample=48000,aformat=channel_layouts=stereo"
    fit = f"apad=whole_dur={length:.3f},atrim=0:{length:.3f}"
    keys = "".join(f"[key{i}]" for i in range(len(ducked)))
    graph.append(f"[1:a]{base},{fit},asplit={1 + len(ducked)}[vox]{keys}")
    k = 0
    for i, (name, path, db) in enumerate(beds):
        inputs += (["-stream_loop", "-1"] if name == "ambience" else []) + ["-i", path]
        graph.append(f"[{i + 2}:a]{base},volume={db}dB,{fit}[{name}0]")
        if name == "sfx":
            mixed.append("[sfx0]")
        else:
            graph.append(f"[{name}0][key{k}]sidechaincompress={DUCK[o.duck]}[{name}1]")
            mixed.append(f"[{name}1]")
            k += 1
    graph.append(f"{''.join(mixed)}amix=inputs={len(mixed)}:normalize=0:duration=longest[mix]")
    g = ";".join(graph)
    target = f"loudnorm=I={o.lufs}:TP={o.tp}:LRA=11"

    # pass 1 measures, pass 2 applies the measured values
    log = run(["ffmpeg", "-hide_banner", "-nostats", *inputs, "-filter_complex",
               g + f";[mix]{target}:print_format=json[o]", "-map", "[o]", "-f", "null", "-"])
    m = json.loads(re.findall(r"\{[^{}]+\}", log)[-1])
    second = (f"{target}:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}"
              f":measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true,aresample=48000")
    run(["ffmpeg", "-y", "-hide_banner", *inputs, "-filter_complex", g + f";[mix]{second}[o]",
         "-map", "0:v", "-map", "[o]", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k",
         "-t", f"{length:.3f}", "-movflags", "+faststart", o.out])
    print(f"wrote {o.out} ({length:.2f}s, target {o.lufs} LUFS / {o.tp} dBTP)")


if __name__ == "__main__":
    main()
