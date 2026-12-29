# History Studio

Animated history shorts and videos. To make one, use the `history-studio` skill. Read `episodes.md` before choosing a topic.

## What the owner wants
Said by the owner, 29 December 2026:
- **The glass town reel is the bar.** Its graphics, story and opening were "very good". Earlier History Studio videos fell short: no attraction in the story, poor picture, poor voice.
- **Voicebox makes the voices. Not Kokoro.** The owner installed Voicebox for this.
- **Not only Egypt.** Vary the place, the era and the landscape.
- **Something sudden or strange in the first seconds**, so people stay and watch to the end.
- **Directed scenes, real characters, humour.**
- **A team**, with different agents for different jobs.
- **HyperFrames and the FFmpeg skill** installed, and shown working, not just reported as installed.
- **Significant improvements**, not small changes. Claude may go beyond the request to improve the result.
- Claude may install skills from GitHub or elsewhere for this project. Read what a skill runs before installing it.
- Do not delete the owner's work. Work on the session's branch, and do not push to `main` unless asked.

Not yet known: what the owner thinks of episode 1. Ask, and write the answer here.

## Working rules
- Ask before spending money, uploading, publishing, or cloning a real person's voice.
- This repository is public. Keep out private links, email addresses, keys, unpublished videos and third-party media.
- Say what was measured, looked at or guessed. Claude cannot hear, so the owner listens before upload.

## Lessons so far
**Voice**
- Kokoro most likely kept returning because HyperFrames switches to it by itself when asked for a voice, and `hyperframes tts` is Kokoro. Give HyperFrames finished audio files only.
- Voicebox cannot make sound effects. It answers at `http://127.0.0.1:17493` only while its app is open, so a cloud session cannot reach it.
- Never use Voicebox's OmniVoice engine: its licence is non-commercial.
- `voicebox_say.py` was checked against Voicebox's source and a stand-in. It has **not** been run against the real app yet.
- Episode 1 used Chatterbox Turbo directly, an engine Voicebox also has. In Python its loudness step crashes with newer numpy when a reference voice is used; pass `norm_loudness=False`.
- Record three takes of each line, check the words with speech recognition, then check again on the finished mix.

**Story**
- Two openings work: a person in trouble, and the hidden reason behind something familiar. On one leading channel the second did slightly better (`.claude/skills/history-story/references/what-works.md`).
- Pictures make claims too. List every invented joke in the fact sheet.
- Episode 1's source was read only through search results. Open the link in its `FACTS.md` before publishing.

**Picture**
- Take every shot's time from the voice. A new voice then re-times the whole film.
- Look at each shot at its start, middle and end before a full render. That caught a robe showing under a bush, captions over a mouth, and text under the app's buttons.
- Fix one bad shot with `hyperframes render --start --end` and splice it in. Do not render everything again.
- On Linux, set `HYPERFRAMES_BROWSER_PATH` to a `chrome-headless-shell` and use `--workers 3`. That halved the render time.
- Paper grain makes files very large. Compress to about 6 Mbit/s for upload.

**Tools**
- HyperFrames installs its skills where Claude cannot see them if `~/.claude` does not exist yet. `install.py` creates it first.
- Do not filter error messages out of long commands. That hid a failed voice recording.
- YouTube asks for a login in cloud sessions, so reels can only be studied on the owner's computer, for example with the watch-video plugin.
- Hugging Face models also need the host `us.aws.cdn.hf.co` to be allowed.
