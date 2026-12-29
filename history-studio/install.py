#!/usr/bin/env python3
"""Set up History Studio on this computer.

  python install.py --tools                               use this folder as the project; install HyperFrames, its skills and the FFmpeg skill
  python install.py "C:/path/to/history-studio" --tools   copy the skills, team, prompt and CLAUDE.md into another project folder, then install the tools

Leave out --tools to skip installing. Nothing of yours is deleted: a file that would be replaced is first copied to .claude/backup-<date>/.
"""
import argparse, filecmp, os, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
TOOLS = [["npm", "install", "-g", "hyperframes@0.10.81"],
         ["hyperframes", "skills", "update"],
         ["npx", "--yes", "ffmpeg-skill@5.6.0", "setup", "--no-ffmpeg"]]


def copy_into(root):
    backup, saved, new = root / ".claude" / time.strftime("backup-%Y%m%d-%H%M%S"), 0, 0
    files = [p for d in ("skills", "agents") for p in (HERE / ".claude" / d).rglob("*") if p.is_file() and "__pycache__" not in p.parts]
    for src in [*files, HERE / "MASTER_PROMPT.md"]:
        dst = root / src.relative_to(HERE)
        if dst.exists():
            if filecmp.cmp(src, dst, shallow=False):
                continue
            keep = backup / dst.relative_to(root)
            keep.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(dst, keep)
            saved += 1
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)
        new += 1
    for name in ("episodes.md", "CLAUDE.md"):
        if not (root / name).exists():
            shutil.copy2(HERE / name, root / name)
        elif name == "CLAUDE.md" and not filecmp.cmp(HERE / name, root / name, shallow=False):
            shutil.copy2(HERE / name, root / "CLAUDE.history-studio.md")
            print("You already have a CLAUDE.md, so the new one is saved beside it as CLAUDE.history-studio.md.")
    print(f"Copied {new} files into {root}." + (f" {saved} older files kept in {backup}." if saved else ""))


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("project", nargs="?", default=str(HERE))
    a.add_argument("--tools", action="store_true")
    o = a.parse_args()
    root = Path(o.project).expanduser().resolve()
    if not root.is_dir():
        sys.exit(f"That folder does not exist: {root}")
    if root != HERE:
        copy_into(root)
    if o.tools:
        (Path.home() / ".claude").mkdir(exist_ok=True)  # without it HyperFrames puts its skills where Claude cannot see them
        env = dict(os.environ, HYPERFRAMES_NO_TELEMETRY="1")
        for cmd in TOOLS:
            exe = shutil.which(cmd[0])
            print("\n>", " ".join(cmd))
            if not exe or subprocess.run([exe, *cmd[1:]], cwd=root, env=env).returncode:
                print("  That did not work. Check that Node.js 22.19 or newer is installed, then run this line yourself.")
    print("\nNow checking the tools:\n", flush=True)
    subprocess.run([sys.executable, str(root / ".claude/skills/history-studio/scripts/check_tools.py")], cwd=root)


if __name__ == "__main__":
    main()
