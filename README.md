# Scary Stories

Original short horror stories turned into vertical narrated videos.

- `stories/` one JSON file per episode (script, scenes, voice, colour mood)
- `scenes.py` the artwork; `python scenes.py sheet.png` previews every scene
- `make_video.py` narration, captions, sound and rendering
- `videos/` finished episodes from the last two weeks

`./setup.sh` once, then `./make.sh 001-count-the-windows`.
The daily routine is in [DAILY.md](DAILY.md).

`toytown/` makes fast 3D toy-town Shorts. From that folder, once: `npm install`. Then:
`~/.scary/venv/bin/python audio.py knock-knocks.json WORKDIR && node render.js WORKDIR ../videos/004-knock-knocks.mp4`
(add `--sheet` with a `.jpg` name to preview every shot).
