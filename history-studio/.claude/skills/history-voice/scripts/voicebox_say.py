#!/usr/bin/env python3
"""Voice a script with Voicebox, line by line, and build one timed voice track.

  python voicebox_say.py --check                 is Voicebox running, and which voices exist
  python voicebox_say.py script.json --out voice  make voice/<id>.wav, voice/voice-track.wav, voice/timing.json

Kokoro is refused on purpose. If Voicebox is not running this stops with an error;
it never falls back to another voice. API checked against Voicebox v0.7.3 source.

script.json:
{ "profile": "Narrator", "engine": "chatterbox_turbo", "language": "en",
  "lines": [ {"id": "l01", "text": "He had one job. [sigh]", "pause_after": 0.35},
             {"id": "l02", "text": "...", "profile": "King", "instruct": "whisper", "engine": "qwen"} ] }
"""
import argparse, json, re, subprocess, sys, time, urllib.error, urllib.request
from pathlib import Path

BANNED = {"kokoro": "the owner rejected this voice",
          "omnivoice": "its weights are non-commercial, so it cannot go in a monetized video"}
TAG = re.compile(r"\[(laugh|chuckle|gasp|cough|sigh|groan|sniff|shush|clear throat)\]", re.I)
INSTRUCT_OK = {"qwen", "qwen_custom_voice"}


def call(base, path, body=None, raw=False, timeout=60):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(base + path, data=data, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            blob = r.read()
            return blob if raw else json.loads(blob)
    except urllib.error.HTTPError as e:
        sys.exit(f"Voicebox refused {path}: HTTP {e.code} {e.read().decode(errors='replace')[:400]}")
    except (urllib.error.URLError, OSError) as e:
        sys.exit(f"STOP: Voicebox is not answering at {base} ({e}).\n"
                 "Open the Voicebox app and try again. Do not switch to Kokoro or any other voice.")


def wait_done(base, gid, limit):
    """The status route is a server-sent event stream; read it until it says completed or failed."""
    end = time.time() + limit
    while time.time() < end:
        try:
            with urllib.request.urlopen(f"{base}/generate/{gid}/status", timeout=limit) as r:
                for row in r:
                    row = row.decode(errors="replace").strip()
                    if not row.startswith("data:"):
                        continue
                    s = json.loads(row[5:])
                    if s.get("status") == "completed":
                        return
                    if s.get("status") in ("failed", "not_found"):
                        sys.exit(f"Voicebox could not make this line: {s.get('error') or s['status']}")
                    if time.time() > end:
                        break
        except (urllib.error.URLError, OSError):
            pass
        time.sleep(1)
    sys.exit(f"Voicebox took longer than {limit}s on one line. Check the app, then rerun; finished lines are kept.")


def seconds(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of",
                          "default=nw=1:nk=1", str(path)], capture_output=True, text=True)
    return float(out.stdout.strip() or 0)


def main():
    a = argparse.ArgumentParser()
    a.add_argument("script", nargs="?")
    a.add_argument("--out", default="voice")
    a.add_argument("--base", default="http://127.0.0.1:17493")
    a.add_argument("--check", action="store_true")
    a.add_argument("--timeout", type=int, default=600)
    a.add_argument("--redo", default="", help="comma-separated line ids to make again")
    o = a.parse_args()

    h = call(o.base, "/health")
    profiles = call(o.base, "/profiles")
    engine_of = lambda p: p.get("default_engine") or p.get("preset_engine") or "not set"
    print(f"Voicebox: {h.get('status')}, GPU: {h.get('gpu_type') or 'none (slower)'}, {len(profiles)} voices")
    if o.check or not o.script:
        for p in profiles:
            e = engine_of(p)
            print(f"  {p['name']}  engine={e}" + ("   <-- BANNED, pick another" if e in BANNED else ""))
        if not profiles:
            sys.exit("No voices yet. Make one in Voicebox first (clone your own voice, or design one).")
        return

    spec = json.loads(Path(o.script).read_text(encoding="utf-8"))
    by_name = {p["name"].lower(): p for p in profiles} | {p["id"].lower(): p for p in profiles}
    plan, seen = [], set()
    for ln in spec["lines"]:  # check every line before making any
        if ln["id"] in seen or not re.fullmatch(r"[\w-]+", ln["id"]):
            sys.exit(f"line id '{ln['id']}' is repeated or has odd characters")
        seen.add(ln["id"])
        name = ln.get("profile") or spec.get("profile") or ""
        prof = by_name.get(name.lower())
        if not prof:
            sys.exit(f"line {ln['id']}: no Voicebox voice called '{name}'. Voices: {[p['name'] for p in profiles]}")
        eng = ln.get("engine") or spec.get("engine") or engine_of(prof)
        if eng in BANNED or prof.get("preset_engine") in BANNED:
            bad = eng if eng in BANNED else prof["preset_engine"]
            sys.exit(f"line {ln['id']}: {bad} is banned: {BANNED[bad]}. Choose another voice.")
        if eng == "not set":
            sys.exit(f"line {ln['id']}: say which engine to use; '{name}' has no default.")
        if TAG.search(ln["text"]) and eng != "chatterbox_turbo":
            sys.exit(f"line {ln['id']}: tags like [sigh] are read aloud by {eng}. Use chatterbox_turbo or remove the tag.")
        if ln.get("instruct") and eng not in INSTRUCT_OK:
            sys.exit(f"line {ln['id']}: {eng} ignores or refuses 'instruct'. Use a Qwen engine.")
        plan.append((ln, prof, eng))

    out = Path(o.out)
    out.mkdir(parents=True, exist_ok=True)
    redo, t, timing, parts = set(filter(None, o.redo.split(","))), 0.0, [], []
    for ln, prof, eng in plan:
        wav, tag = out / f"{ln['id']}.wav", out / f"{ln['id']}.json"
        want = {"text": ln["text"], "voice": prof["name"], "engine": eng, "instruct": ln.get("instruct"),
                "seed": ln.get("seed")}
        fresh = wav.exists() and tag.exists() and json.loads(tag.read_text(encoding="utf-8")) == want
        if not fresh or ln["id"] in redo:
            body = {"profile_id": prof["id"], "text": ln["text"], "engine": eng,
                    "language": ln.get("language") or spec.get("language", "en")}
            body.update({k: ln[k] for k in ("instruct", "seed") if ln.get(k) is not None})
            gid = call(o.base, "/generate", body)["id"]
            wait_done(o.base, gid, o.timeout)
            tmp = out / f"{ln['id']}.src"
            tmp.write_bytes(call(o.base, f"/audio/{gid}", raw=True, timeout=120))
            r = subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(tmp), "-ar", "48000", "-ac", "1", str(wav)],
                               capture_output=True, text=True)
            tmp.unlink()
            if r.returncode or seconds(wav) < 0.15:
                sys.exit(f"line {ln['id']}: Voicebox returned no usable audio. {r.stderr[:200]}")
            tag.write_text(json.dumps(want, ensure_ascii=False), encoding="utf-8")
        d, gap = seconds(wav), float(ln.get("pause_after", 0.25))
        words = len(TAG.sub("", ln["text"]).split())
        timing.append({"id": ln["id"], "start": round(t, 3), "end": round(t + d, 3), "pause_after": gap,
                       "voice": prof["name"], "engine": eng, "wpm": round(words / d * 60), "text": ln["text"]})
        parts.append((wav, gap))
        t += d + gap
        print(f"  {ln['id']}  {d:5.2f}s  {timing[-1]['wpm']:>3} wpm  {eng}")

    inputs = [x for w, _ in parts for x in ("-i", str(w))]
    graph = "".join(f"[{i}:a]apad=pad_dur={g}[a{i}];" for i, (_, g) in enumerate(parts))
    graph += "".join(f"[a{i}]" for i in range(len(parts))) + f"concat=n={len(parts)}:v=0:a=1[o]"
    r = subprocess.run(["ffmpeg", "-v", "error", "-y", *inputs, "-filter_complex", graph, "-map", "[o]",
                        str(out / "voice-track.wav")], capture_output=True, text=True)
    if r.returncode:
        sys.exit(r.stderr)
    (out / "timing.json").write_text(json.dumps({"duration": round(t, 3), "lines": timing}, indent=1,
                                                ensure_ascii=False), encoding="utf-8")
    print(f"made {out / 'voice-track.wav'} ({t:.2f}s). Listen to it before animating anything.")


if __name__ == "__main__":
    main()
