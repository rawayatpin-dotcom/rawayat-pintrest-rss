# Tools and skills

Report by a research agent, 29 December 2026, saved as written. It rests on search extracts, and no videos were watched. Check a source before relying on it.

Nothing was installed or run; this comes from reading sources. "Snippet" = seen only in search results, because the site was blocked here (Hugging Face, elevenlabs.io, freesound.org, remotion.dev, rijksmuseum.nl, loc.gov). Star counts were read off GitHub pages today. RAW = https://raw.githubusercontent.com

## Fix first
1. **Voicebox cannot be reached from a cloud session.** It binds to 127.0.0.1 and runs only while the desktop app is open. Voice work must run in Claude Code on the laptop, or the user exports WAVs.
2. **Why Kokoro may keep returning (inference):** HyperFrames `media-use` picks HeyGen, then ElevenLabs, then local Kokoro. To use Voicebox, copy its WAV into the project and pass it as `audio` (not `text`) in `audio_request.json` (RAW/heygen-com/hyperframes/main/skills/media-use/references/audio.md). Voicebox also bundles Kokoro, so check the profile's `default_engine`/`preset_engine`.

## 1. Voicebox: jamiepine/voicebox (most likely match)
64k stars; latest release v0.7.3 (11 Dec). Source is MIT, binaries GPL-3.0.
- **OS/GPU:** macOS (Metal), Windows (CUDA), Linux (CUDA/ROCm). CPU works but is slower.
- **Engines:** Qwen3-TTS, Qwen CustomVoice, Qwen VoiceDesign, LuxTTS, Chatterbox Multilingual, Chatterbox Turbo, TADA, Kokoro, OmniVoice. **Avoid OmniVoice for monetized video: its weights are non-commercial.**
- **Cloning:** yes, from a short sample. Clone only consenting voices.
- **Tags:** `[laugh] [gasp] [whispering] [dramatic] [narration]` etc. work only in Chatterbox Turbo (English); other engines read them aloud.
- **Delivery directions:** `instruct` works with the Qwen engines; the README names Qwen3-TTS and CustomVoice. Unsupported engines return 400.
- **Sound effects: no.** I found no such feature in the README, changelog or status doc, only filters on speech (reverb, pitch, etc.).

```
curl http://127.0.0.1:17493/health      # running? also shows GPU
curl http://127.0.0.1:17493/profiles    # id, name, default_engine
curl -X POST http://127.0.0.1:17493/generate -H "Content-Type: application/json" \
 -d '{"profile_id":"ID","text":"...","language":"en","engine":"chatterbox_turbo"}'
curl http://127.0.0.1:17493/generate/GEN_ID/status        # stream until completed
curl http://127.0.0.1:17493/audio/GEN_ID --output line.wav
claude mcp add --transport http voicebox http://127.0.0.1:17493/mcp --header "X-Voicebox-Client-Id: claude-code"
```
- Optional fields: `seed`, `model_size`, `instruct` (max 500 characters), `effects_chain`, `require_downloaded`. `engine` values: qwen, qwen_custom_voice, qwen_voice_design, luxtts, chatterbox, chatterbox_turbo, tada, kokoro, omnivoice.
- `POST /generate/stream` returns the WAV directly. `/speak` and MCP `voicebox_speak` are built for speaking aloud; use `/generate` for files.
- Live docs: http://127.0.0.1:17493/docs. There is no authentication, so don't expose the port.

Sources: RAW/jamiepine/voicebox/main/README.md, .../main/backend/models.py, .../main/backend/routes/generations.py. These are the main branch; 0.7.3 may differ slightly.

**Sound effects for monetized YouTube**

| Source | Licence |
|---|---|
| HyperFrames `media-use` (best fit) | Openverse, CC0/CC BY only, no account; writes CREDITS.md. 19 bundled fallback sounds under the Pixabay licence |
| YouTube Audio Library | Partner Program members may monetize; CC tracks need credit (support.google.com/youtube/answer/3376882, snippet) |
| Freesound | CC0: no credit. CC BY: credit. Skip CC BY-NC (snippet) |
| Stable Audio Open | Up to 47 s; gated download; free under $1M revenue (stability.ai/license, snippet; model licence and hardware needs unconfirmed) |
| ElevenLabs SFX | Conflicting: help centre says the free plan has no commercial licence, SFX page suggests attribution is enough. Assume paid (snippet) |
| Sony Woosh | Skip: non-commercial (snippet) |

## 2. HyperFrames: INSTALL
Apache-2.0, 116k stars, npm 0.10.81 (today). Needs Node 22.19+ and FFmpeg; I saw no GPU requirement.
Use **one** method:
```
claude plugin marketplace add heygen-com/hyperframes
claude plugin install hyperframes@hyperframes
```
or `npx skills add heygen-com/hyperframes` (pick "Core Skills"), or `npx hyperframes skills update` (core set, no picker). It is also listed in Anthropic's official plugin marketplace.
- **Core:** hyperframes, hyperframes-cli, hyperframes-registry (~450 blocks), media-use, reverse-any-video, style-sampling (includes Collage Explainer and 3D True Crime, a good fit for history).
- **On demand:** figma, slideshow, remotion-to-hyperframes, agent-wrapped.
- The six core skills appeared in this cloud session's skill list while I worked. That says nothing about the laptop.
- **Telemetry:** on by default outside the EU/UK/Switzerland; signing in links usage to the HeyGen account. Disable with `npx hyperframes telemetry disable` or `HYPERFRAMES_NO_TELEMETRY=1`. The skills also ask to send a "usage note"; say no.
- HeyGen sign-in and credits are optional.

Sources: RAW/heygen-com/hyperframes/main/README.md, .../main/docs/packages/cli.mdx

## 3. FFmpeg skills
- **kajisho5/ffmpeg-skill: INSTALL.** MIT, 19.1k stars, 5.6.0 (today). `npx ffmpeg-skill setup --no-ffmpeg` if FFmpeg exists; without the flag it may run brew/winget/apt. Needs FFmpeg 6.1+, no GPU. Does edits, 9:16, captions, loudness, and checks its own output. SECURITY.md says no network use except the optional speech model. Cautions: ships a ~41 MB prebuilt program and releases very often, so pin the version and set `FFMPEG_SKILL_ROOTS`.
- **ychoi-kr/claude-ffmpeg-skill: optional.** MIT, plain recipes. Its author says Claude already handles common tasks without it. Copy the folder rather than using its `curl | bash`. Last update unconfirmed.
- **wyattowalsh/agents `ffmpeg`: skip**, redundant.

To verify FFmpeg: `ffmpeg -version`, then one real test edit.

## 4. Prompt engineering
- **I found no dedicated official Anthropic skill.** Use Anthropic's guide: platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices (snippet).
- **skill-creator (Anthropic): INSTALL if missing.** `/plugin install skill-creator@claude-plugins-official`. Best way to turn the master prompt into a tested skill.
- **nidhinjs/prompt-master: optional.** MIT, 17.6k stars. Covers image/video AI prompts. `git clone https://github.com/nidhinjs/prompt-master.git ~/.claude/skills/prompt-master` (its README prefers a claude.ai ZIP upload). I saw no scripts or secret requests in the main SKILL.md section I read.

## 5. Others

| Tool | Command | Verdict |
|---|---|---|
| **SallyRS/video-director** (MIT, 41 stars) | `/plugin marketplace add SallyRS/video-director`, then `/plugin install video-director@video-director` | **Install.** Script, storyboard, sound plan, HyperFrames build. New and small; Python scripts; Gemini key optional |
| **hoodini director** (MIT per README, 316 stars) | Copy `skills/director` only; avoid its `curl \| bash` bundle | **Optional.** Strong on story: stakes, turn, "but/therefore" |
| **faster-whisper** (MIT) | `pip install faster-whisper`, `word_timestamps=True` | **Optional.** HyperFrames `transcribe` already covers this |
| whisper.cpp (MIT) | `-ml 1` gives word timing | Optional |
| WhisperX (BSD-2) | `pip install whisperx` | Skip unless timing drifts; speaker labels need a Hugging Face token |
| **Rhubarb Lip Sync** (MIT) | Release download; exact command unconfirmed | **Install** for talking characters; English best |
| GSAP skills (MIT) | `npx skills add https://github.com/greensock/gsap-skills` | Optional |
| Remotion skills | `npx skills add remotion-dev/skills` | Skip; duplicates HyperFrames. Free for individuals and firms up to 3 staff |
| MCP for Blender (GPL-3.0, 42.4k stars) | `claude mcp add blender uvx mcp-for-blender`, plus add-on | Optional, later. Runs arbitrary Python in Blender: save first, set `DISABLE_TELEMETRY=true` |
| digitalsamba/agent-video-toolkit (MIT) | Clone | Skip; needs cloud GPU accounts |
| Manim (MIT) / Rive | – | Skip; HyperFrames already plays Lottie. Rive not researched |

**Images (all snippet):** Met Open Access (CC0, JSON API); Rijksmuseum (public domain/CC0; newer search API needs no key); Library of Congress (`https://www.loc.gov/free-to-use/?fo=json`, no key; check each item's rights); Wikimedia Commons (commercial use allowed; check each file's credit terms).

## Suggested order
HyperFrames, ffmpeg-skill, video-director, Voicebox MCP (on the laptop), then a one-line Voicebox test before any full video. **Still needed from the user:** laptop OS and GPU, and the `/health` output.
