# History Studio

Everything needed to make History Studio videos: the master prompt, a team of seven agents, five skills, the first finished episode, and the research behind the rules.

| | |
|---|---|
| `CLAUDE.md` | the owner's preferences and the lessons so far. Claude reads it by itself |
| `MASTER_PROMPT.md` | the whole studio in one page, to paste into any assistant |
| `.claude/skills/` | lead workflow, story, directing, voice, sound and checks |
| `.claude/agents/` | researcher, writer, director, voice, animator, sound, critic |
| `episodes/01-king-who-fell/` | the first short: script, film, voices, facts, credits |
| `research/` | what the team found, and the view counts read from YouTube |
| `episodes.md` | log of episodes and results. Read it before choosing a topic |

The finished videos are not in here. Files over about 30 MB do not belong in this repository.

## Set up a computer
Needs Python, Node.js 22.19 or newer, and FFmpeg.

1. Get this folder. If you already have a `history-studio` folder, keep it and add its path, as in the second line.
   ```
   python install.py --tools
   python install.py "C:\path\to\your\history-studio" --tools
   ```
   It installs HyperFrames with its skills and the FFmpeg skill, then prints a PASS / FAIL table.
2. Open Voicebox and leave it open. Make a narrator voice and one character voice. If a voice is set to Kokoro, change its engine.
3. Check everything, including a real render:
   ```
   python .claude/skills/history-studio/scripts/check_tools.py --render
   ```
4. Put the glass town reel in the project folder, so the team can study it as the quality bar.
5. Start Claude Code **inside the project folder** and type:
   > /history-studio Make a new short with the full team. Show me five story ideas first.
