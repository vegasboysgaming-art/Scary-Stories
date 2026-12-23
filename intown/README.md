# In This Town

Vertical 3D cartoon shorts in a blocky toy-town style. Everything is original: characters, sets, music and voice.

- `lines.json` the script: id, text, expressiveness, pause after
- `narrate.py` kid narration and word timings (lines are cached in `build/`)
- `mix.py` music and sound effects, ducked under the voice
- `world.js`, `shots.js` characters, sets and the shot list, timed to the words
- `render.mjs` storyboard sheet or finished video

`kid_voice.flac` is a synthetic reference clip (Kokoro `af_heart`, raised 4 semitones with formants shifted). It is not a recording or copy of a real child.

    ../setup.sh && npm i three @fontsource/montserrat
    ~/.scary/venv/bin/python narrate.py && ~/.scary/venv/bin/python mix.py
    node render.mjs sheet build/sheet.jpg
    node render.mjs video out/richest-kid.mp4
