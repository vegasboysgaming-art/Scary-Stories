# Scary Stories

Original short horror stories turned into vertical narrated videos.

- `stories/` one JSON file per episode (script, scenes, voice, colour mood)
- `scenes.py` the artwork; `python scenes.py sheet.png` previews every scene
- `make_video.py` narration, captions, sound and rendering
- `videos/` finished episodes from the last two weeks

`./setup.sh` once, then `./make.sh 001-count-the-windows`.
The daily routine is in [DAILY.md](DAILY.md).

## What-if videos

`whatif/` makes animated explainers, using the same narrator. After `./setup.sh`:

    ~/.scary/venv/bin/python whatif/audio.py whatif/no-metal.json /tmp/m   # voice, sound, timings (about 10 min the first time)
    node whatif/render.js /tmp/m sheet.png 1,10,25                         # preview frames at those seconds
    node whatif/render.js /tmp/m videos/what-if-no-metal.mp4               # full render (about 2 min, needs Playwright)
