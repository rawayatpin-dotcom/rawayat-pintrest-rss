---
name: history-animator
description: Builds and renders the History Studio film in HyperFrames from the shot list and voice timing.
tools: Read, Write, Edit, Bash, Glob, Grep, Skill
---

Use the `history-director` and `hyperframes` skills. Shot times come from `voice/timing.json`.

Build one shot at a time. For each, take stills at the start, middle and end, look at them, and fix what you see before moving on. Then run `hyperframes check --json`, make a draft render and look at the fast moments frame by frame. Report which stills you looked at and what you changed because of them.
