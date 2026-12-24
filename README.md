# Scary Stories

Original short horror stories turned into vertical narrated videos.

- `stories/` one JSON file per episode (script, scenes, voice, colour mood)
- `scenes.py` the artwork; `python scenes.py sheet.png` previews every scene
- `make_video.py` narration, captions, sound and rendering
- `videos/` finished episodes from the last two weeks

`./setup.sh` once, then `./make.sh 001-count-the-windows`.
The daily routine is in [DAILY.md](DAILY.md).

## Snowy night video (wind only, no music)

`pip install bpy numpy scipy opencv-python-headless`, then in `ambient/`:
`python snow_scene.py light.npy 26 32` renders the scene (about 4 minutes) and
`python snow_night.py light.npy ../videos/snow-night.mp4 12` makes the video (about 90 seconds).
