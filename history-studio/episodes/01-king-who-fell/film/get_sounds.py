"""Fetch the five library sounds this film uses into film/sfx/. They belong to Pixabay and come with HyperFrames,
so they are downloaded from there instead of being republished in this folder. Does nothing if they are already here."""
import hashlib, sys, urllib.request
from pathlib import Path
BASE = "https://raw.githubusercontent.com/heygen-com/hyperframes/3988c11e48ba743bba870e5d46c39b879d1c1568/skills/media-use/audio/assets/sfx/"
SOUNDS = {"impact-bass-1": "634d5eda5eb7b501aca98393a64f3815eccf24157cd1d95df55aaec1b5000bd7", "impact-bass-2": "fb832995477784f44ba8533359d20caf706195b52117ecc2a33b3e63e3c1307b",
          "pop": "19ab7193f626ff57fdeef60b45543bac416fcbcec803cfb417abe4b271c1b352", "whoosh-short": "c2efd9d902a59bf9ec5019035d7deadd17762136896b6e3cb6dd99ea50997a30", "riser": "d2f29d49f27dee7d3b25af22ffe5bebc39390cc5d5fb3b3e1c433499c77f3d1d"}
folder = Path(__file__).resolve().parent / "sfx"
folder.mkdir(exist_ok=True)
for name, digest in SOUNDS.items():
    f = folder / f"{name}.mp3"
    if not f.exists():
        data = urllib.request.urlopen(BASE + f.name, timeout=60).read()
        if hashlib.sha256(data).hexdigest() != digest:
            sys.exit(f"{f.name} is not the file this film was made with")
        f.write_bytes(data)
        print("fetched", f.name)
