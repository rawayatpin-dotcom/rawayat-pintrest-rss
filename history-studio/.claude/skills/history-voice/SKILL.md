---
name: history-voice
description: Make narration and character voices with Voicebox and build the timing file that drives the film. Use for any voiceover, narration, character line or re-take in a History Studio video. Never uses Kokoro.
---

# Voice

Voicebox is a desktop app with a local address, `http://127.0.0.1:17493`. It answers only while the app is open on this computer. It makes voices. It does not make sound effects; those come from `history-ffmpeg`.

```
python .claude/skills/history-voice/scripts/voicebox_say.py --check
python .claude/skills/history-voice/scripts/voicebox_say.py script.json --out voice
```

The second command writes one WAV per line, `voice-track.wav` and `timing.json`. It stops with an error rather than use Kokoro. A Voicebox profile can itself be set to Kokoro, so `--check` before trusting a profile's default.

## Which engine
| Need | Engine |
|---|---|
| English narrator with small human sounds: `[laugh]` `[sigh]` `[gasp]` `[chuckle]` | `chatterbox_turbo` |
| "Whisper this", "tired and proud": acting by instruction | `qwen_custom_voice` with `"instruct"` |
| Other languages | `chatterbox` or `qwen` |
| Never | `kokoro` (rejected by the owner), `omnivoice` (non-commercial licence) |

Only clone a voice with that person's permission.

## Directing the voice
- One line per breath. Put pauses in `pause_after`, not in dots and commas, so silences are exact.
- 140 to 160 words a minute for the whole film. Fast for action, slow for the order and the twist.
- Three takes of the hook, the twist line and the last line. Keep the one where the key word lands.
- The narrator tells it as if it were a perfectly normal day. Characters exaggerate.
- Each character gets a profile that differs in pitch and age, not just in name.
- 0.5 to 0.9 seconds of silence before the twist.
- If a line sounds wrong twice, rewrite the line.

## Checking takes without ears
Run a speech recogniser over every take and compare the words with the script. Reject a take with a wrong or missing word, a gap over half a second inside a line, or almost no movement in pitch. This finds broken takes. It does not find boring ones, so the owner still listens.

Write names and years the way they sound in the text sent to the voice ("Tay-jong", "fourteen oh four"), and put the correct spelling in a `caption` field on the same line.

HyperFrames receives the finished WAVs. Never call `hyperframes tts`, and in `media-use` pass `audio` files, never `text`.
