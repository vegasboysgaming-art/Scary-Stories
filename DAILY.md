# Daily episodes: "In This Town"

The user switched the channel from narrated scary stories to this series on 2026-12-24.
Goal: exactly two new public YouTube Shorts every day, at 10:00 AM and 4:00 PM America/Chicago. Do steps 2-7 for each episode.

0. **Posting limit.** Metricool's free plan publishes only 20 posts per calendar month and resets on the 1st. Before making anything, count this month's PUBLISHED posts. A post that fails with "account limit" did not publish: take it out of `posted.csv`. While the limit is reached, make and schedule nothing new; report it. Use finished videos that are still waiting before making new ones, but first check that the user has not already uploaded them by hand.
   - Waiting after 2027-01-02, checked and ready, in this order: 019-town-secret-shop and 020-town-eggs (Jan 3). Their files are on branch `claude/eager-planck-lu3xax` at commit c2d4e1ec7a984d8a12eec54b51e2b7e09a709b7a; use that commit in the media URL. Next new number: 021 (Jan 4).
   - On 2027-01-01 the 16:00 post failed with YouTube's "Video Uploads per day" quota error on Metricool's side. Until the afternoon is known to be reliable, schedule the second video at 13:00 instead of 16:00. A post that fails this way did not publish: take it out of `posted.csv` and post it first the next day.
1. **Check first.** List Metricool posts for today (brand 9184106) and compare with `posted.csv`. Only fill slots that are still empty; if both are filled, stop. A `posted.csv` row counts as filled. Check that yesterday's posts say PUBLISHED and report any that failed.
2. **Write** `stories/NNN-town-slug.json` (next number). Read the existing `*-town-*` stories first.
   - The normal storyteller voice (`teller: narrator`) tells every episode in first person, as the boy on screen. The user rejected the little-kid voice on 2026-12-25: never use a kid voice for narration again. The first words are always "In this town, ...". Each town has ONE strange rule.
   - Shape: the rule; what everybody does about it; the thing the kid noticed; the kid breaks or tests the rule; a last line that changes everything. Funny, strange and a bit eerie, sometimes touching.
   - Short, simple sentences, 90-140 words, 35-55 seconds. New rule and new twist every time.
   - Original only. No gore, death of children, self-harm, weapons, real people or brands. Never use the Roblox name or logo, or suggest it is official. Never imitate a real child's voice.
   - At least 5 scenes, and pictures must match the words. Scene functions are in `S` in `blocks/world.js`; options are read from `s.`. Add at least one new scene, prop or outfit per episode so the towns do not look alike, keeping the same lighting and character builder.
   - The boy on screen never changes (`LOOK.kid`), and neither does the `narrator` voice in `series/voices.json`. Never edit either. Other speakers use the cast in `series/VOICE_SHEET.md`.
   - Emotions: neutral, excited, nervous, surprised, sad, angry. They also drive the faces.
   - Titles start with "In This Town". Descriptions include "Fiction, with AI-generated narration."
3. **Preview:** `./setup.sh`, then `~/.scary/venv/bin/python make_town.py stories/NAME.json x --stills /tmp/NAME` and look at every still. Fix cropped people, hidden faces, clipping and text that does not fit.
4. **Render** in the background, one at a time: `~/.scary/venv/bin/python make_town.py stories/NAME.json videos/NAME.mp4`. If a line prints CHECK or fails the listening check, reword it. Then look at a contact sheet; confirm 1080x1920, sound present, under 3 minutes.
5. **Save:** delete videos older than 14 days, commit, push to `main`, and confirm the raw video URL works.
6. **Schedule** in Metricool for the open slot (if 10:00 has passed use 1:00 PM; if 16:00 has passed use 15 minutes from now): YouTube, type short, public, madeForKids false, category ENTERTAINMENT, title/description/tags from the story file.
7. **Record** date, slot, episode and title in `posted.csv`; commit and push.

If a step fails, do not post a broken or duplicate video. Report what failed.
