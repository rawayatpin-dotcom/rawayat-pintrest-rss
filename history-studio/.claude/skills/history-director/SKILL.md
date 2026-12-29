---
name: history-director
description: Direct and animate history scenes - shot lists, camera, character design, acting, comic timing, colour - and build them in HyperFrames. Use when planning shots, designing characters, animating, or reviewing how a history video looks.
---

# Directing

## Shots
- One idea per shot. Write what changes between its first and last frame. If nothing changes, cut it.
- Wide shows what happened. Close shows what it means to someone. Cut to the face for every decision.
- Push in only when someone decides something. Shake only on an impact. Hold still for a punchline.
- For vertical, move towards and away from the camera; sideways moves have no room. The main subject fills at least 40% of the height.
- Let the audience see what the character cannot (the historian rising behind the bush while the king looks the other way).
- Change place or colour when the story turns. Plan the colours of all shots side by side before drawing.
- Fast cuts for action, one held shot for the quiet before the twist.
- End on the first frame. In the proof short, the camera enters a drawing in the old book, and that drawing is frame one.

## Characters
- Black silhouette test: each character must be recognisable as a solid shape.
- One dominant shape each (square king, tall thin historian), three colours at most, one thing that is only theirs (the notebook).
- Give each a want and a habit. The habit is where the humour comes from.
- Costume and objects come from the period. Collect three references and note where they came from.

## Acting
- Eyes move first, then the head, then the body.
- Before a big move, a small move the other way (4 to 6 frames). After landing, squash (about 3 frames), overshoot, settle.
- Change expression before or after a big move, never during it.
- Blink on a thought. Hold a reaction for at least 12 frames.
- Two characters never move on the same beat.

## Building it in HyperFrames
Read the `hyperframes` skill first. For drawn characters:
- Draw on a `<canvas>` from `e.detail.time` inside `window.addEventListener("hf-seek", ...)`, and draw once at 0. No `requestAnimationFrame`, timers, `Date.now()` or unseeded `Math.random()`, because each frame is drawn on its own.
- Put `data-duration` on the root and captions in the page as text, not on the canvas.
- Take every shot's start and end from the voice timing. Never type seconds into a scene.
- `assets/ink.js` is a small pen: wobbling ink outlines, shapes, limbs, easing, keyframes. `assets/cast.js` and `assets/film.js` show how the proof short used it. Reuse the pen. Draw a new cast and a new world for every episode.
- Keep faces and text inside x 120 to 888 and y 288 to 1248, and left of x 780 below y 840, where the app buttons sit.
- Captions: 2 to 4 words, timed inside the spoken line, never over a face.

Check stills of every shot at its start, middle and end before a full render. Then `hyperframes check --json`, then a draft render, then look at the fast moments frame by frame. Render with `--workers 3` and, on Linux, point `HYPERFRAMES_BROWSER_PATH` at a `chrome-headless-shell`; that halved the render time in testing.

## Review questions
1. Sound off: can a stranger tell who wants what?
2. Which shot would you cut? Cut it.
3. Is there a face within the first second?
4. Does anything look like a slide?
5. Would this frame make sense from any other story? Then it is too generic.
