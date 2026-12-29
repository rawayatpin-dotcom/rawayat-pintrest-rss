# The King Who Fell Off His Horse

42.6 seconds, 1080x1920. Korea, 1404. Finished 29 December 2026.

| Folder | What is in it |
|---|---|
| `film/` | the animation. `lib/ink.js` is the pen, `lib/cast.js` the characters, `lib/film.js` the shots, `lib/timing.js` the voice timing, `script.json` the script |
| `voice/` | the finished narration, each line on its own, all 53 takes, and `pick.json` with the chosen ones |
| `board/` | character sheet, one frame per second, and the loop point |
| `workshop/` | the scripts that recorded, judged and timed the voice, and the still-frame tool |
| `FACTS.md`, `CREDITS.md` | sources, invented jokes, licences |

## Render it again
From this folder. Needs FFmpeg, HyperFrames and `pip install numpy scipy`.

```
python film/build_sound.py
cd film && hyperframes render --quality high --output ../picture.mp4 && cd ..
python ../../.claude/skills/history-ffmpeg/scripts/mix.py --video picture.mp4 --voice voice/voice-track.wav --music film/music.wav --ambience film/ambience.wav --sfx film/sfx.wav --music-db -12 --ambience-db -20 --sfx-db -6 --out final.mp4
python ../../.claude/skills/history-ffmpeg/scripts/qa.py final.mp4
```

## Give it your own Voicebox voice
Open Voicebox first. `film/script.json` expects two voices called `Narrator` and `King`; change the names if yours differ.

```
python ../../.claude/skills/history-voice/scripts/voicebox_say.py film/script.json --out my-voice
python use_voice.py my-voice/timing.json
```

`use_voice.py` moves every shot and caption to the new voice and rebuilds effects and music. Then render and mix as above, with `--voice my-voice/voice-track.wav`.

## How the voice was made
Run from this folder, with the Chatterbox Turbo files in `cbt/` and Whisper base.en in `whisper/`: `workshop/takes.py 0`, `takes.py 1` (narrator), `takes.py 2` (the king's voice), `king.py`, `judge.py`, `assemble.py`, `words.py`, then `hear.py final.mp4` to check that every line is understood in the mix.

The king's chosen take, `l11_9`, is take 0 slowed to 86%.
