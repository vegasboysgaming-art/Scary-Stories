# The Silly Farm

3D nursery rhymes with five recurring characters. First episode: *The Silly Farm Parade* (`videos/silly-farm-parade.mp4`).

- `cast.js` Benny, Penny, Daisy, Freddy and Charlie. Designs live only here, so they never change between episodes.
- `world.js` the farm, balloons, rainbow, confetti; `sdf.js` the smooth shape builder.
- `show.js` choreography, cameras, lip-sync, titles for this episode.
- `timing.py` word times of the sung track, written to `timing.json`.
- `sound.py` joins the song parts on the beat and adds sound effects. `audio/` has the two sung parts.

Build (after `../setup.sh`): `python timing.py`, `./render.sh picture.mp4`, `python sound.py audio/intro.mp3 audio/song.mp3 mix.wav`, then combine with ffmpeg.
Preview a few moments: `./sheet.sh out.jpg 1.5,8,17.9`.

The song was generated with ElevenLabs Music through Higgsfield. The font is Baloo 2 (Open Font License).
