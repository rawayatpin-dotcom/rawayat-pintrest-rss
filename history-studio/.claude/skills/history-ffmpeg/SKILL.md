---
name: history-ffmpeg
description: Sound effects, music, final mix, loudness and quality checks for History Studio videos with FFmpeg. Use to mix a film, add effects or music, fix loudness, compress for upload, or check a finished file.
---

# Sound, mix and checks

```
python .claude/skills/history-ffmpeg/scripts/mix.py --video picture.mp4 --voice voice/voice-track.wav \
    --music music.wav --ambience ambience.wav --sfx sfx.wav --out final.mp4
python .claude/skills/history-ffmpeg/scripts/qa.py final.mp4 --size 1080x1920
```

`mix.py` lowers music and ambience under the voice and sets the loudness to -14 LUFS. `qa.py` prints PASS or FAIL for size, sound, loudness, peak, long silences, a black first frame and a frozen picture, and saves a contact sheet to look at. For anything else (trim, subtitles, resize) use the `ffmpeg-skill`.

## Designing sound
- List every visible action, then give it a sound: feet, cloth, paper, impact. Missing small sounds make a film feel cheap.
- Each place has its own quiet background sound. Change it on the cut.
- Let the next shot's sound start 6 to 12 frames before the cut.
- Take the music out completely before the twist, leave one small sound (crickets, a pen), then hit.
- Three layers for an impact: low thud, sharp crack, debris.
- Do not put a whoosh on every cut.

## Where sounds come from
Bundled with HyperFrames (Pixabay licence, commercial use allowed), the YouTube Audio Library, Freesound filtered to CC0 or CC BY, or made with code. Keep a `CREDITS.md` with name, link and licence for each. Do not use sounds or music taken from other videos.
