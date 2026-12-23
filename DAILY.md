# Daily episode

Goal: exactly one new public YouTube Short every day at 4:00 PM America/Chicago.

1. **Check first.** List Metricool scheduled posts for today. If today already has a post, or `posted.csv` has a row for today, stop.
2. **Write** `stories/NNN-slug.json` (next number). Read the existing stories first.
   - Original fiction, about 110-190 spoken words, 45-90 seconds. First line hooks; last line twists.
   - Do not retell known creepypasta or films. No real people, brands or real crimes. No gore, sexual content, self-harm, or harm to children.
   - Must differ from the last 7 episodes in premise, twist, opening, main locations, mood and voice.
   - Use at least 4 different scenes. Pictures must match the words (windows, messages, weather).
   - Scenes: see `ART` in `scenes.py`. `figure: true` shows the scare. Extras: `rain`, `snow`, `sting`, `zoom`, `focus`, `mood`, and per-scene options.
   - If the ideas need a new place, add a scene function. Do that at least once a week.
   - Voices: am_michael, am_adam, am_fenrir, bm_george, bm_lewis, af_heart, af_bella, af_nicole, bf_emma, bf_isabella.
   - Description must include "Fiction, with AI-generated narration."
3. **Render:** `./setup.sh && ./make.sh NNN-slug`.
4. **Check** a contact sheet of frames: right art, readable captions, no glitches. Confirm 1080x1920, sound present, under 3 minutes. Fix problems before posting.
5. **Save:** delete videos older than 14 days from `videos/`, commit, push to `main`. Confirm the raw video URL returns 200.
6. **Schedule** in Metricool for 4:00 PM today (if that has passed, 10 minutes from now): YouTube, type short, public, madeForKids false, category ENTERTAINMENT, title/description/tags from the story file.
7. **Record** date, episode and title in `posted.csv`; commit and push.

If a step fails, do not post a broken or duplicate video. Report what failed.
