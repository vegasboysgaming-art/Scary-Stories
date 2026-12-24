# Daily episodes

Goal: exactly two new public YouTube Shorts every day, at 10:00 AM and 4:00 PM America/Chicago.
Do steps 2-7 for each episode. The two stories on one day must be completely different.

1. **Check first.** List Metricool scheduled posts for today. Compare with `posted.csv`. Only fill the slots (10:00, 16:00) that are still empty today; if both are filled, stop. A `posted.csv` row counts as filled even if that episode went out early.
   Also check that yesterday's posts say PUBLISHED, and report any that failed.
2. **Write** `stories/NNN-slug.json` (next number). Read the existing stories first.
   - Original fiction, about 110-190 spoken words, 45-90 seconds. First line hooks; last line twists.
   - Do not retell known creepypasta or films. No real people, brands or real crimes. No gore, sexual content, self-harm, or harm to children.
   - Must differ from the last 14 episodes in premise, twist, opening, main locations, mood and teller.
   - Use at least 4 different scenes. Pictures must match the words (windows, messages, weather).
   - Scenes: see `ART` in `scenes.py`. `figure: true` shows the scare. Extras: `rain`, `snow`, `sting`, `zoom`, `focus`, `mood`, and per-scene options (`village` takes `lit`, `tv` takes `label`).
   - If the ideas need a new place, add a scene function. Do that at least once a week.
   - Voices: use only the permanent cast in `series/VOICE_SHEET.md`; never edit or swap a cast voice. Set `teller` to the character telling the story, and give other characters their own lines: `{"who","emotion","text","pause"}`. Use emotions that fit the moment. Aim for 2-4 speaking characters. Set `music_key` (-9 to 0) differently from the last episode.
   - Description must include "Fiction, with AI-generated narration."
3. **Render:** `./setup.sh && ./make.sh NNN-slug`. Allow about 8 minutes and run it in the background. If a line prints CHECK, or fails the listening check, reword that line and render again. Render one episode at a time; two at once is far slower.
4. **Check** a contact sheet of frames: right art, readable captions, no glitches. Confirm 1080x1920, sound present, under 3 minutes. Fix problems before posting.
5. **Save:** delete videos older than 14 days from `videos/`, commit, push to `main`. Confirm the raw video URL returns 200.
6. **Schedule** in Metricool for the open slot, Metricool brand 9184106 (if the 10:00 slot has passed, use 1:00 PM; if 16:00 has passed, use 15 minutes from now): YouTube, type short, public, madeForKids false, category ENTERTAINMENT, title/description/tags from the story file.
7. **Record** date, slot, episode and title in `posted.csv`; commit and push.

If a step fails, do not post a broken or duplicate video. Report what failed.
