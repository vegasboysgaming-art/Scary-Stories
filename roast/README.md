# Football roasts

Fast, sarcastic football comedy shorts with cartoon block characters. Separate from "In This Town".

- `voice.json` the locked narrator (Qwen3-TTS, built-in speaker `ryan`) and how he plays each tone. Never change the speaker.
- `narrate.py` records several takes per line, throws out unclear ones and keeps the liveliest
- `scenes.js` the pictures, on top of `../blocks/world.js`; `make.py` builds the video
- Setup: `../setup.sh`, then `./setup.sh`. Render: `~/.scary/qvenv/bin/python make.py STORY.json ../videos/NAME.mp4`

Rules: no cussing. Facts about real people must be checked; jokes must be obvious jokes. Made-up quotes are labelled parody in the description. No team logos or game footage.
Shape: setup, twist, "But oh NO!", outrage, a squeaky impression, comeback, quiet deadpan last line.
