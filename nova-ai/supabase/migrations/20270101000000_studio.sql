-- The creative platform: plans, creations, folders, media models, generation jobs and the community.

-- ───────────────────────────────── Plans ───────────────────────────────────

create table public.plans (
  id text primary key,
  name text not null check (char_length(name) between 1 and 40),
  description text not null default '' check (char_length(description) <= 200),
  -- 0 is Free. A model or setting is open to every plan whose rank is at least its own.
  rank smallint not null unique check (rank between 0 and 9),
  -- Per billing period (Free: per calendar month). Null means unlimited.
  -- How much can be used in any 5-hour session, in a week, and in a month. Null means no limit of that kind.
  session_credits integer check (session_credits >= 0),
  week_credits integer check (week_credits >= 0),
  credits integer check (credits >= 0),
  storage_mb integer check (storage_mb >= 0),
  -- Tools this plan opens, on top of what everyone has. The names are in src/lib/plans.ts.
  features text[] not null default '{}',
  max_batch smallint not null default 1 check (max_batch between 1 and 4),
  max_parallel smallint not null default 1 check (max_parallel between 1 and 50),
  -- Higher goes first when the queue is full.
  priority smallint not null default 0,
  -- Longest chat, code or research reply, in tokens. Null means whatever the model allows.
  max_output integer check (max_output >= 1000),
  stripe_price_id text unique,
  enabled boolean not null default true
);
insert into public.plans (id, name, description, rank, session_credits, week_credits, credits, storage_mb, features, max_batch, max_parallel, priority, max_output) values
  ('free', 'Free', 'Try every kind of tool with economical models', 0, null, null, 150, 500, '{}', 1, 2, 0, 8000),
  ('pro', 'Pro', 'Better models, sharper results and more to work with', 1, 500, 1000, null, 10000,
    '{image_edit,image_to_video,audio_clean,sound_effects,music,video_enhance}', 2, 6, 10, 16000),
  ('creator', 'Creator', 'Professional models and controls for people who publish', 2, 2500, 5000, null, 50000,
    '{image_edit,image_to_video,audio_clean,sound_effects,music,image_enhance,character_video,motion,video_edit,emotions,characters,story_voices,video_enhance}',
    4, 10, 20, 32000),
  ('ultra', 'Ultra', 'The best models and highest settings the providers offer', 3, 5000, 12000, null, 200000,
    '{image_edit,image_to_video,audio_clean,sound_effects,music,image_enhance,character_video,motion,video_edit,emotions,characters,story_voices,video_enhance,voice_design}',
    4, 20, 30, null);

alter table public.profiles add column granted_plan text references public.plans (id) on delete set null;
update public.profiles set granted_plan = 'pro' where complimentary_pro;
alter table public.subscriptions add column plan_id text not null default 'pro' references public.plans (id);

drop function public.plan_status(uuid);
drop function public.claim_reply(uuid);
drop function public.settle_free_reply(uuid, integer);
drop function public.admin_users(text, integer, integer);
drop table public.free_allowances;
alter table public.profiles drop column complimentary_pro, drop column free_tokens_used, drop column free_reply_until;
alter table public.app_settings drop column free_tokens, drop column pro_tokens_monthly,
  -- Names of tools an administrator has switched off, e.g. 'video'.
  add column disabled_tools text[] not null default '{}',
  -- How many credits one US dollar of provider cost uses. Chat, code and research are charged this way.
  add column credits_per_usd integer not null default 100 check (credits_per_usd between 1 and 100000),
  -- Generations the whole site runs at once. The rest wait, highest plan first.
  add column max_running_jobs integer not null default 40 check (max_running_jobs between 1 and 1000);

-- Which plan a chat model starts at.
alter table public.models add column min_rank smallint not null default 0 check (min_rank between 0 and 9);
update public.models set min_rank = 1 where model_id = 'claude-sonnet-5-6';
update public.models set min_rank = 2 where model_id = 'claude-opus-5-6';
insert into public.models (provider, model_id, display_name, description, supports_effort, context_window, max_output_tokens,
  input_price, output_price, cache_read_price, cache_write_price, sort_order, min_rank) values
  ('anthropic', 'claude-fable-5-2', 'Claude Fable 5.2', 'The most capable model here, for the hardest work', true, 1000000, 64000, 8, 40, 0.20, 10, 5, 3);
-- No fixed default: each person gets the best model in their plan.
update public.app_settings set default_model_id = null;

-- Every credit ever held or spent. Outlives the account (as a one-way hash of the address, never the address),
-- so deleting it and signing up again doesn't refill the free allowance.
create table public.credit_charges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  email_hash text not null,
  kind text not null,
  amount integer not null check (amount >= 0),
  free boolean not null,
  -- True for administrators, whose use is recorded but never limited.
  unlimited boolean not null default false,
  settled_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.credit_charges (user_id, created_at);
create index on public.credit_charges (email_hash, created_at) where free;

-- When each person's current 5-hour session and week began. Both start with the first thing used after the last one ended.
create table public.usage_windows (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  session_start timestamptz,
  week_start timestamptz
);
alter table public.usage_windows enable row level security;

alter table public.usage_events drop constraint usage_events_kind_check;
alter table public.usage_events add constraint usage_events_kind_check check (kind in
  ('chat', 'title', 'summary', 'transcription', 'test', 'code', 'research', 'document', 'storyboard', 'script', 'prompt',
   'image', 'video', 'audio', 'music', 'safety'));

-- ──────────────────────────── Creations and folders ─────────────────────────

create table public.folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index on public.folders (user_id);

create table public.creations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  folder_id uuid,
  kind text not null check (kind in ('image', 'video', 'audio', 'music', 'document', 'code', 'research', 'edit', 'story')),
  -- What made it: a task such as 'generate' or 'upscale', or 'upload'.
  tool text not null default 'generate',
  title text not null default '' check (char_length(title) <= 200),
  prompt text not null default '' check (char_length(prompt) <= 10000),
  status text not null default 'ready' check (status in ('queued', 'running', 'ready', 'failed')),
  progress real,
  error text,
  provider text,
  model_id text,
  model_name text,
  params jsonb not null default '{}',
  content jsonb check (octet_length(content::text) <= 4000000),
  storage_path text,
  mime text,
  bytes bigint not null default 0,
  width integer,
  height integer,
  duration real,
  -- Job bookkeeping, for the server only.
  job jsonb,
  charge_id uuid references public.credit_charges (id) on delete set null,
  priority smallint not null default 0,
  max_parallel smallint not null default 1,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- When it left the queue.
  started_at timestamptz,
  -- A creation can only go in a folder with the same owner.
  foreign key (folder_id, user_id) references public.folders (id, user_id) on delete set null (folder_id)
);
create index on public.creations (user_id, created_at desc);
create index on public.creations (user_id, kind, created_at desc);
create index on public.creations (status, updated_at) where status in ('queued', 'running');
create index on public.creations using gin ((title || ' ' || prompt) extensions.gin_trgm_ops);

-- ────────────────────────────── Media models ────────────────────────────────

create table public.media_models (
  id text primary key,
  provider text not null check (provider in ('openai', 'google', 'fal', 'runway', 'elevenlabs', 'higgsfield')),
  name text not null check (char_length(name) between 1 and 60),
  description text not null default '',
  kind text not null check (kind in ('image', 'video', 'audio', 'music')),
  -- Task name → the provider's own model or endpoint id.
  endpoints jsonb not null,
  -- What the provider really accepts: aspects, resolutions, durations, max_images and so on.
  options jsonb not null default '{}',
  -- The lowest plan that can use it, and settings that need a higher one, e.g. {"4K": 3, "10": 1}.
  min_rank smallint not null default 0 check (min_rank between 0 and 9),
  setting_ranks jsonb not null default '{}',
  -- Credits per unit at the first resolution, and how much more the others take, e.g. {"4K": 3}.
  -- These are starting points. Set them from the provider's price list.
  credits numeric(10, 3) not null default 1 check (credits >= 0),
  factors jsonb not null default '{}',
  unit text not null default 'item' check (unit in ('item', 'second', 'minute', '1k_characters')),
  -- What the provider charges per unit, for the cost reports. Null means unknown, never free.
  price_usd numeric(12, 6) check (price_usd >= 0),
  enabled boolean not null default true,
  sort_order integer not null default 0
);

insert into public.media_models (id, provider, name, description, kind, endpoints, options, min_rank, setting_ranks, credits, factors, unit, sort_order) values
('openai-image', 'openai', 'GPT Image 2.6 Sunburst', 'Follows detailed prompts closely and writes clean text', 'image',
  '{"generate":"gpt-image-2.6-sunburst","edit":"gpt-image-2.6-sunburst","erase":"gpt-image-2.6-sunburst"}',
  '{"aspects":["1:1","3:2","2:3"],"resolutions":["high","xhigh","max"],"max_images":6}', 2, '{"max":3}', 20, '{"xhigh":1.6,"max":2.4}', 'item', 10),
('openai-image-fast', 'openai', 'GPT Image 2.6 Flare', 'Quick drafts and small edits', 'image',
  '{"generate":"gpt-image-2.6-flare","edit":"gpt-image-2.6-flare"}',
  '{"aspects":["1:1","3:2","2:3"],"resolutions":["low","medium","high"],"max_images":6}', 0, '{"medium":1,"high":1}', 2, '{"medium":2,"high":4}', 'item', 20),
('fal-klein', 'fal', 'FLUX.2 Klein', 'Fast, economical everyday images', 'image',
  '{"generate":"fal-ai/flux-2/klein/9b"}', '{"aspects":["1:1","16:9","9:16","4:3","3:4"]}', 0, '{}', 2, '{}', 'item', 25),
('fal-nano-banana', 'fal', 'Nano Banana 2.1', 'Keeps a person or product looking the same across images', 'image',
  '{"generate":"google/nano-banana-2.1","edit":"google/nano-banana-2.1/edit"}',
  '{"aspects":["1:1","16:9","9:16","4:3","3:4","3:2","2:3","21:9"],"resolutions":["1K","2K","4K"],"max_images":8}', 1, '{"2K":2,"4K":3}', 9, '{"2K":1.5,"4K":2.2}', 'item', 30),
('fal-flux', 'fal', 'FLUX.2 Pro', 'Photographic light and texture', 'image',
  '{"generate":"fal-ai/flux-2-pro","edit":"fal-ai/flux-2-pro/edit"}',
  '{"aspects":["1:1","16:9","9:16","4:3","3:4"],"max_images":6}', 1, '{}', 6, '{}', 'item', 40),
('fal-seedream', 'fal', 'Seedream 5 Pro', 'Rich, graphic, design-led images', 'image',
  '{"generate":"bytedance/seedream/v5/pro/text-to-image","edit":"bytedance/seedream/v5/pro/edit"}',
  '{"aspects":["1:1","16:9","9:16","4:3","3:4"],"max_images":6}', 1, '{}', 6, '{}', 'item', 50),
('google-image', 'google', 'Nano Banana 2.1 (Google)', 'The same model, direct from Google', 'image',
  '{"generate":"gemini-nano-banana-2.1","edit":"gemini-nano-banana-2.1"}',
  '{"aspects":["1:1","16:9","9:16","4:3","3:4","3:2","2:3","21:9"],"resolutions":["1K","2K","4K"],"max_images":8}', 1, '{"2K":2,"4K":3}', 9, '{"2K":1.5,"4K":2.2}', 'item', 60),
('runway-image', 'runway', 'Gen-4 Image', 'Film-like stills that match Runway video', 'image',
  '{"generate":"gen4_image","edit":"gen4_image"}',
  '{"aspects":["1:1","16:9","9:16","4:3","3:4","21:9"],"max_images":3}', 1, '{}', 8, '{}', 'item', 70),
('fal-cutout', 'fal', 'BiRefNet cutout', 'Removes the background, including around hair', 'image',
  '{"remove_background":"fal-ai/birefnet/v2"}', '{}', 1, '{}', 2, '{}', 'item', 80),
('fal-eraser', 'fal', 'Object eraser', 'Removes what you brush over or describe', 'image',
  '{"erase":"fal-ai/object-removal/mask","erase_prompt":"fal-ai/finegrain-eraser"}', '{}', 1, '{}', 5, '{}', 'item', 90),
('fal-upscale', 'fal', 'Topaz upscale', 'Two or four times the size, with real detail kept', 'image',
  '{"upscale":"topaz/upscale/image/precision"}', '{"resolutions":["2x","4x"]}', 2, '{"4x":3}', 8, '{"4x":2}', 'item', 100),
('fal-restore', 'fal', 'Topaz restore', 'Repairs blurry, compressed or old photos', 'image',
  '{"enhance":"topaz/restore/image"}', '{}', 2, '{}', 8, '{}', 'item', 110),
('fal-seedance-mini', 'fal', 'Seedance 2.0 Mini', 'Quick, economical scenes with sound', 'video',
  '{"text_to_video":"bytedance/seedance-2.0/mini/text-to-video","image_to_video":"bytedance/seedance-2.0/mini/image-to-video","reference_to_video":"bytedance/seedance-2.0/mini/reference-to-video"}',
  '{"aspects":["16:9","9:16","1:1","4:3","3:4","21:9"],"resolutions":["480p","720p"],"durations":[5,10],"seconds":[4,15],"max_images":4,"end_frame":true,"sound":true}',
  0, '{"720p":1,"10":1}', 8, '{"720p":2}', 'second', 40),
('fal-kling', 'fal', 'Kling 4', 'Strong motion, and characters that stay themselves', 'video',
  '{"text_to_video":"kling/v4/text-to-video","image_to_video":"kling/v4/image-to-video","reference_to_video":"kling/v4/reference-to-video","edit_video":"kling/v4/video-to-video/edit"}',
  '{"aspects":["16:9","9:16","1:1","21:9"],"resolutions":["720p","1080p"],"durations":[5,10,15],"seconds":[3,30],"max_images":4,"end_frame":true}',
  1, '{"1080p":2,"15":2}', 14, '{"1080p":1.4}', 'second', 20),
('fal-seedance', 'fal', 'Seedance 2.5', 'Long, detailed scenes with matching sound and speech', 'video',
  '{"text_to_video":"bytedance/seedance-2.5/us/text-to-video","image_to_video":"bytedance/seedance-2.5/us/image-to-video","reference_to_video":"bytedance/seedance-2.5/us/reference-to-video"}',
  '{"aspects":["16:9","9:16","1:1","4:3","3:4","21:9"],"resolutions":["480p","720p","1080p"],"durations":[5,10,15,30],"seconds":[4,30],"max_images":4,"end_frame":true,"sound":true}',
  2, '{"1080p":3,"30":3}', 14, '{"720p":2.2,"1080p":4.8}', 'second', 10),
('runway-gen', 'runway', 'Runway Gen-4.5', 'Cinematic camera work', 'video',
  '{"text_to_video":"gen4.5","image_to_video":"gen4.5"}', '{"aspects":["16:9","9:16"],"durations":[5,10]}', 1, '{}', 15, '{}', 'second', 30),
('runway-veo', 'runway', 'Veo 3.1', 'Google''s video model, with sound, through Runway', 'video',
  '{"text_to_video":"veo3.1","image_to_video":"veo3.1"}',
  '{"aspects":["16:9","9:16"],"resolutions":["720p","1080p"],"durations":[4,6,8],"end_frame":true,"sound":true}', 2, '{}', 40, '{}', 'second', 35),
('runway-kling-4k', 'runway', 'Kling 4 in 4K', 'The highest video resolution available here, through Runway', 'video',
  '{"text_to_video":"kling_4","image_to_video":"kling_4"}',
  '{"aspects":["16:9","9:16","1:1","21:9"],"resolutions":["1080p","4K"],"durations":[5,10]}', 3, '{}', 25, '{"4K":2.5}', 'second', 5),
('google-veo', 'google', 'Veo 3.1 (Google)', 'The same model, direct from Google', 'video',
  '{"text_to_video":"veo-3.1-generate-preview","image_to_video":"veo-3.1-generate-preview"}',
  '{"aspects":["16:9","9:16"],"resolutions":["720p","1080p"],"durations":[4,6,8],"end_frame":true}', 2, '{}', 40, '{}', 'second', 36),
('higgsfield-dop', 'higgsfield', 'Higgsfield DoP', 'Cinema-style camera moves on your own picture', 'video',
  '{"image_to_video":"dop-standard"}', '{}', 1, '{}', 60, '{}', 'item', 45),
('fal-lips', 'fal', 'VEED lip sync', 'Matches a speaker''s mouth to a recording', 'video',
  '{"lipsync":"veed/lipsync"}', '{}', 0, '{}', 1, '{}', 'second', 80),
('fal-lips-2', 'fal', 'Sync 2 Pro', 'Cleaner mouth and teeth detail', 'video',
  '{"lipsync":"fal-ai/sync-lipsync/v2/pro"}', '{}', 1, '{}', 9, '{}', 'second', 81),
('fal-lips-3', 'fal', 'Sync 3', 'The best match, and it finds who is speaking in a group', 'video',
  '{"lipsync":"fal-ai/sync-lipsync/v3"}', '{}', 2, '{}', 14, '{}', 'second', 82),
('fal-motion', 'fal', 'Kling 3 motion control', 'Moves your character the way another video moves', 'video',
  '{"motion":"fal-ai/kling-video/v3/pro/motion-control"}', '{}', 2, '{}', 17, '{}', 'second', 50),
('fal-video-upscale', 'fal', 'Topaz video', 'Sharper, larger, cleaner footage', 'video',
  '{"upscale_video":"topaz/upscale/video/precision"}', '{"resolutions":["720p","1080p","1440p","4K"]}', 1, '{"1440p":2,"4K":3}', 3, '{"1080p":1.5,"1440p":2.5,"4K":5}', 'second', 60),
('fal-video-cutout', 'fal', 'Video cutout', 'Removes the background from footage', 'video',
  '{"remove_video_background":"veed/video-background-removal"}', '{}', 2, '{}', 3, '{}', 'second', 70),
('elevenlabs-voice', 'elevenlabs', 'Eleven v4', 'The most expressive voices here, in many languages', 'audio',
  '{"speech":"eleven_v4"}', '{"voices":"eleven","tags":true,"design":true}', 2, '{}', 20, '{}', '1k_characters', 10),
('fal-voice', 'fal', 'Eleven v4 (fal)', 'The most expressive voices here, with a fal key', 'audio',
  '{"speech":"elevenlabs/tts/eleven-v4"}', '{"voices":"eleven_names","tags":true}', 2, '{}', 20, '{}', '1k_characters', 20),
('fal-voice-turbo', 'fal', 'Eleven v4 Turbo', 'Natural voices, made quickly', 'audio',
  '{"speech":"elevenlabs/tts/eleven-v4-turbo"}', '{"voices":"eleven_names","tags":true}', 1, '{}', 10, '{}', '1k_characters', 30),
('fal-voice-basic', 'fal', 'Gemini 3.8 Flash voice', 'Clear narration that follows directions, with a fal key', 'audio',
  '{"speech":"google/gemini-3.8-flash-tts"}', '{"voices":"gemini","directions":true}', 0, '{}', 3, '{}', '1k_characters', 45),
('openai-voice', 'openai', 'GPT-4o mini voice', 'Clear narration that follows directions', 'audio',
  '{"speech":"gpt-4o-mini-tts"}', '{"voices":"openai","directions":true}', 0, '{}', 3, '{}', '1k_characters', 40),
('elevenlabs-scribe', 'elevenlabs', 'Scribe v2', 'Transcripts with a time for every word', 'audio',
  '{"transcribe":"scribe_v2"}', '{}', 1, '{}', 1, '{}', 'minute', 50),
('openai-whisper', 'openai', 'Whisper', 'Transcripts with a time for every sentence', 'audio',
  '{"transcribe":"whisper-1"}', '{}', 0, '{}', 1, '{}', 'minute', 60),
('fal-scribe', 'fal', 'Scribe v2 (fal)', 'The same word-by-word transcripts with a fal key', 'audio',
  '{"transcribe":"fal-ai/elevenlabs/speech-to-text/scribe-v2"}', '{}', 0, '{}', 1, '{}', 'minute', 70),
('elevenlabs-isolate', 'elevenlabs', 'Voice isolation', 'Keeps the voice and removes everything else', 'audio',
  '{"isolate":"isolate"}', '{}', 1, '{}', 12, '{}', 'minute', 80),
('fal-isolate', 'fal', 'Voice isolation (fal)', 'The same clean-up with a fal key', 'audio',
  '{"isolate":"fal-ai/elevenlabs/audio-isolation"}', '{}', 1, '{}', 12, '{}', 'minute', 90),
('fal-effects', 'fal', 'Sound effects v3', 'Any sound you can describe', 'audio',
  '{"sound_effect":"elevenlabs/sound-effects/v3"}', '{"durations":[3,5,10,20]}', 1, '{}', 1, '{}', 'second', 100),
('elevenlabs-music', 'elevenlabs', 'Eleven Music 2.5', 'Full songs or instrumentals from a description', 'music',
  '{"music":"music_v2_5"}', '{"durations":[15,30,60,120,180]}', 1, '{"120":2,"180":2}', 1, '{}', 'second', 10),
('fal-music', 'fal', 'Eleven Music 2.5 (fal)', 'The same model with a fal key', 'music',
  '{"music":"elevenlabs/music/v2.5"}', '{"durations":[15,30,60,120,180]}', 1, '{"120":2,"180":2}', 1, '{}', 'second', 20),
('fal-music-lyrics', 'fal', 'MiniMax Music 3', 'Sings the lyrics you write', 'music',
  '{"music":"minimax/music-3"}', '{"durations":[30,60,120,180],"lyrics":"required"}', 2, '{}', 0.5, '{}', 'second', 30);

-- ───────────────────────────── Series and characters ────────────────────────

create table public.series (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  -- The world, tone and rules that carry from one episode to the next.
  notes text not null default '' check (char_length(notes) <= 4000),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index on public.series (user_id);

create table public.characters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  series_id uuid,
  name text not null check (char_length(name) between 1 and 60),
  narrator boolean not null default false,
  -- The exact model and the provider's own voice, fixed when saved. This, not the settings, is what keeps it the same.
  model_id text not null references public.media_models (id),
  voice text not null check (char_length(voice) between 1 and 100),
  voice_name text not null default '',
  directions text not null default '' check (char_length(directions) <= 600),
  emotion text not null default '' check (char_length(emotion) <= 40),
  speed real not null default 1 check (speed between 0.7 and 1.2),
  -- Applied to the finished audio on the person's device, in semitones.
  pitch real not null default 0 check (pitch between -8 and 8),
  effect text not null default '' check (char_length(effect) <= 20),
  -- [{"from": "Nguyen", "to": "win"}]
  pronunciations jsonb not null default '[]' check (octet_length(pronunciations::text) <= 8000),
  created_at timestamptz not null default now(),
  foreign key (series_id, user_id) references public.series (id, user_id) on delete set null (series_id)
);
create index on public.characters (user_id);

alter table public.characters
  -- What they look like, in words and as a picture, so a new episode shows the same person.
  add column appearance text not null default '' check (char_length(appearance) <= 1000),
  add column look_id uuid references public.creations (id) on delete set null;

create table public.films (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  series_id uuid,
  title text not null default 'New film' check (char_length(title) between 1 and 120),
  idea text not null check (char_length(idea) <= 20000),
  settings jsonb not null,
  -- Characters, places and scenes. Null until it has been written.
  story jsonb check (octet_length(story::text) <= 600000),
  -- writing → review → making → ready. paused means it needs the person.
  status text not null default 'writing' check (status in ('writing', 'review', 'making', 'paused', 'ready')),
  stage text not null default 'story',
  error text,
  -- How many times each piece has failed, and pieces it is finishing without.
  attempts jsonb not null default '{}',
  notes jsonb not null default '[]',
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (series_id, user_id) references public.series (id, user_id) on delete set null (series_id)
);
create index on public.films (user_id, created_at desc);
create index on public.films (updated_at) where status in ('writing', 'making');
alter table public.creations
  -- Set on the pieces of a film: which film, and which piece, e.g. 'scene:3'.
  add column film_id uuid references public.films (id) on delete cascade,
  add column part text check (char_length(part) <= 80);
create unique index on public.creations (film_id, part) where part is not null and status <> 'failed';
alter table public.films enable row level security;
grant select, delete on public.films to authenticated;
create policy "own films: read" on public.films for select to authenticated using (user_id = (select auth.uid()));
create policy "own films: delete" on public.films for delete to authenticated using (user_id = (select auth.uid()));

-- Voices designed on this site. The provider keeps the voice; this remembers whose it is.
create table public.designed_voices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  model_id text not null references public.media_models (id),
  voice text not null unique,
  name text not null check (char_length(name) between 1 and 60),
  description text not null default '',
  created_at timestamptz not null default now()
);
create index on public.designed_voices (user_id);

-- ─────────────────────────────── Community ──────────────────────────────────

create table public.public_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null check (char_length(display_name) between 1 and 60),
  bio text not null default '' check (char_length(bio) <= 300),
  created_at timestamptz not null default now()
);
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.public_profiles (user_id) on delete cascade,
  creation_id uuid not null unique references public.creations (id) on delete cascade,
  caption text not null default '' check (char_length(caption) <= 500),
  show_prompt boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.posts (created_at desc);
create index on public.posts (user_id, created_at desc);
create table public.post_likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create table public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.public_profiles (user_id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.post_comments (post_id, created_at);
create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.public_profiles (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index on public.follows (followee_id);
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles (id) on delete set null,
  post_id uuid references public.posts (id) on delete cascade,
  comment_id uuid references public.post_comments (id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 500),
  status text not null default 'open' check (status in ('open', 'removed', 'dismissed')),
  created_at timestamptz not null default now(),
  check (num_nonnulls(post_id, comment_id) = 1),
  unique (reporter_id, post_id),
  unique (reporter_id, comment_id)
);
create index on public.reports (status, created_at desc);

-- Requests the safety check refused, so administrators can spot misuse.
create table public.safety_blocks (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  area text not null,
  rule text not null,
  excerpt text not null check (char_length(excerpt) <= 300),
  created_at timestamptz not null default now()
);
create index on public.safety_blocks (created_at desc);

-- ─────────────────────────── Row-level security ─────────────────────────────

alter table public.plans enable row level security;
alter table public.credit_charges enable row level security;
alter table public.folders enable row level security;
alter table public.creations enable row level security;
alter table public.media_models enable row level security;
alter table public.series enable row level security;
alter table public.characters enable row level security;
alter table public.designed_voices enable row level security;
alter table public.public_profiles enable row level security;
alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;
alter table public.follows enable row level security;
alter table public.reports enable row level security;
alter table public.safety_blocks enable row level security;

-- Everything not granted below is reachable only through this app's server.
revoke all on public.plans, public.usage_windows, public.credit_charges, public.folders, public.creations, public.media_models,
  public.series, public.characters, public.designed_voices, public.films,
  public.public_profiles, public.posts, public.post_likes, public.post_comments, public.follows, public.reports, public.safety_blocks
  from anon, authenticated;
grant all on public.plans, public.usage_windows, public.credit_charges, public.folders, public.creations, public.media_models,
  public.series, public.characters, public.designed_voices, public.films,
  public.public_profiles, public.posts, public.post_likes, public.post_comments, public.follows, public.reports, public.safety_blocks
  to service_role;

grant select, insert, update, delete on public.folders to authenticated;
create policy "own folders" on public.folders for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.series to authenticated;
create policy "own series" on public.series for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- Written by the server only, which checks the plan and that the voice is one the person may use.
grant select on public.characters, public.designed_voices to authenticated;
create policy "own characters: read" on public.characters for select to authenticated using (user_id = (select auth.uid()));
create policy "own voices: read" on public.designed_voices for select to authenticated using (user_id = (select auth.uid()));

grant select (id, user_id, folder_id, kind, tool, title, prompt, status, progress, error, provider, model_name, params,
  content, mime, bytes, width, height, duration, film_id, part, created_at, updated_at) on public.creations to authenticated;
grant update (title, folder_id, content, updated_at) on public.creations to authenticated;
create policy "own creations: read" on public.creations for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own creations: update" on public.creations for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ──────────────────────────── Plans and limits ──────────────────────────────

create function public.storage_used(p_user uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint from storage.objects o
  where o.bucket_id in ('attachments', 'creations') and (storage.foldername(o.name))[1] = p_user::text;
$$;

-- Start of the period in progress, or null when nothing has been used since the last one ended. Charges are looked at too,
-- so a free account that is deleted and made again carries on where it was.
create function public.window_start(p_user uuid, p_hash text, p_free boolean, p_saved timestamptz, p_length interval) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select case when p_saved > now() - p_length then p_saved else (
    select min(c.created_at) from public.credit_charges c
    where c.created_at > greatest(now() - p_length, p_saved + p_length) and not c.unlimited and c.amount > 0
      and case when p_free then c.free and c.email_hash = p_hash else not c.free and c.user_id = p_user end) end;
$$;

-- used and credit_limit describe whichever limit is closest to running out, and resets is when that one refills. limits has all of them.
create function public.plan_status(p_user uuid)
returns table (plan text, plan_name text, rank smallint, used bigint, credit_limit integer, resets timestamptz, limits jsonb, storage_used bigint,
  storage_limit_mb integer, features text[], max_batch smallint, max_parallel smallint, priority smallint, max_output integer,
  period_end timestamptz, cancels boolean, payment_problem boolean, complimentary boolean, has_billing boolean)
language sql stable security definer set search_path = '' as $$
  with x as (
    select p.id, p.granted_plan, public.email_hash(p.email) as hash, s.customer_id, s.period_start,
      s.period_end, s.status, s.plan_id, coalesce(s.cancels, false) as cancels, w.session_start, w.week_start,
      -- A few days' grace, in case Stripe's renewal notice is late.
      coalesce(s.status in ('active', 'trialing') and s.period_end > now() - interval '3 days', false) as paid
    from public.profiles p left join public.subscriptions s on s.user_id = p.id left join public.usage_windows w on w.user_id = p.id
    where p.id = p_user
  ), y as (
    select x.*, case when x.paid then x.plan_id else coalesce(x.granted_plan, 'free') end as current,
      case when x.paid then x.period_start else date_trunc('month', now()) end as since,
      case when x.paid then x.period_end else date_trunc('month', now()) + interval '1 month' end as until
    from x
  ), periods as (
    select 1 as place, 'session' as id, l.session_credits as most, a.start, a.start + interval '5 hours' as ends
      from y join public.plans l on l.id = y.current,
      lateral (select public.window_start(y.id, y.hash, y.current = 'free', y.session_start, interval '5 hours') as start) a
    union all
    select 2, 'week', l.week_credits, a.start, a.start + interval '7 days'
      from y join public.plans l on l.id = y.current,
      lateral (select public.window_start(y.id, y.hash, y.current = 'free', y.week_start, interval '7 days') as start) a
    union all
    select 3, 'month', l.credits, y.since, y.until from y join public.plans l on l.id = y.current
  ), counted as (
    select p.*, (select coalesce(sum(c.amount), 0)::bigint from public.credit_charges c, y
      where c.created_at >= p.start and not c.unlimited
        and case when y.current = 'free' then c.free and c.email_hash = y.hash else not c.free and c.user_id = y.id end) as used
    from periods p where p.most is not null
  ), tight as (
    select * from counted order by greatest(most - used, 0), ends desc nulls last limit 1
  )
  select l.id, l.name, l.rank, coalesce(t.used, 0), t.most, t.ends,
    coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'used', c.used, 'limit', c.most, 'start', c.start, 'resets', c.ends) order by c.place) from counted c), '[]'),
    public.storage_used(y.id), l.storage_mb, l.features, l.max_batch, l.max_parallel, l.priority, l.max_output,
    y.until,
    y.paid and y.cancels,
    coalesce(y.status in ('past_due', 'unpaid', 'incomplete'), false),
    y.granted_plan is not null and not y.paid,
    y.customer_id is not null
  from y join public.plans l on l.id = y.current left join tight t on true;
$$;

-- Sets credits aside before anything is sent to a provider: p_count charges of p_amount each, or none at all.
-- outcome is 'ok', 'short' (not enough left) or 'busy' (a free reply is already being written).
create function public.hold_credits(p_user uuid, p_kind text, p_amount integer, p_count integer, p_unlimited boolean, p_reply boolean)
returns table (outcome text, ids uuid[])
language plpgsql security definer set search_path = '' as $$
declare
  s record;
  who text;
  made uuid[];
  moment timestamptz;
begin
  if p_amount < 0 or p_count not between 1 and 4 then raise exception 'Invalid charge'; end if;
  -- The lock makes simultaneous requests queue up, so together they can't go over.
  select public.email_hash(email) into who from public.profiles where id = p_user for update;
  -- Not now(), which is when the request arrived: one that waited for the lock would count as before the session it's in.
  moment := clock_timestamp();
  select * into s from public.plan_status(p_user);
  if not p_unlimited then
    if s.credit_limit is not null and s.used + p_amount::bigint * p_count > s.credit_limit then
      return query select 'short', null::uuid[];
      return;
    end if;
    if p_reply and s.rank = 0 and exists (select 1 from public.credit_charges c where c.user_id = p_user and c.kind = p_kind
      and c.settled_at is null and c.created_at > now() - interval '6 minutes') then
      return query select 'busy', null::uuid[];
      return;
    end if;
  end if;
  if not p_unlimited then
    insert into public.usage_windows as w (user_id, session_start, week_start)
    select p_user, coalesce(max(x.start) filter (where x.id = 'session'), moment), coalesce(max(x.start) filter (where x.id = 'week'), moment)
      from jsonb_to_recordset(s.limits) as x(id text, start timestamptz)
    on conflict (user_id) do update set session_start = excluded.session_start, week_start = excluded.week_start;
  end if;
  with new as (
    insert into public.credit_charges (user_id, email_hash, kind, amount, free, unlimited, created_at)
    select p_user, who, p_kind, p_amount, s.rank = 0, p_unlimited, moment from generate_series(1, p_count) returning id
  ) select array_agg(id) into made from new;
  return query select 'ok', made;
end $$;

-- Turns a hold into its final amount. Runs once per charge, and never takes someone below zero.
create function public.settle_credits(p_charge uuid, p_amount integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c record;
  s record;
  final bigint := greatest(p_amount, 0);
begin
  select user_id into c from public.credit_charges where id = p_charge;
  if c.user_id is not null then perform 1 from public.profiles where id = c.user_id for update; end if;
  select * into c from public.credit_charges where id = p_charge and settled_at is null for update;
  if not found then return; end if;
  if c.user_id is not null and not c.unlimited then
    select * into s from public.plan_status(c.user_id);
    if s.credit_limit is not null then final := least(final, c.amount + greatest(s.credit_limit - s.used, 0)); end if;
  end if;
  update public.credit_charges set amount = final, settled_at = now() where id = p_charge;
end $$;

-- Picks the next jobs to start: higher plans first, and nobody over the number their plan runs at once.
create function public.take_jobs() returns setof uuid
language plpgsql security definer set search_path = '' as $$
declare
  free_slots integer;
begin
  perform pg_advisory_xact_lock(7302026);
  select a.max_running_jobs - (select count(*) from public.creations where status = 'running') into free_slots from public.app_settings a;
  if free_slots <= 0 then return; end if;
  return query
  update public.creations c set status = 'running', started_at = now(), locked_until = now() + interval '330 seconds', updated_at = now()
  where c.id in (
    select q.id from (
      select w.id, w.priority, w.created_at, w.max_parallel,
        row_number() over (partition by w.user_id order by w.created_at, w.id)
          + (select count(*) from public.creations r where r.user_id = w.user_id and r.status = 'running') as place
      from public.creations w where w.status = 'queued'
    ) q where q.place <= q.max_parallel order by q.priority desc, q.created_at limit free_slots
  ) returning c.id;
end $$;

create function public.has_storage_room() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.role = 'admin' from public.profiles p where p.id = auth.uid()), false)
    or coalesce((select s.storage_limit_mb is null or s.storage_used < s.storage_limit_mb::bigint * 1000000
      from public.plan_status(auth.uid()) s), false);
$$;

create function public.admin_users(p_search text default '', p_limit integer default 50, p_offset integer default 0)
returns table (id uuid, email text, display_name text, role text, status text, daily_message_limit integer,
  created_at timestamptz, last_active_at timestamptz, conversations bigint, requests bigint, cost numeric, total bigint,
  plan text, granted_plan text, creations bigint)
language sql stable security definer set search_path = '' as $$
  with page as (
    select p.*, count(*) over () as total from public.profiles p
    where p_search = '' or p.email ilike '%' || p_search || '%' or p.display_name ilike '%' || p_search || '%'
    order by p.created_at desc limit least(p_limit, 100) offset p_offset
  )
  select p.id, p.email, p.display_name, p.role, p.status, p.daily_message_limit, p.created_at, p.last_active_at,
    (select count(*) from public.conversations c where c.user_id = p.id),
    (select count(*) from public.usage_events u where u.user_id = p.id and u.kind = 'chat'),
    (select coalesce(sum(u.cost_usd), 0) from public.usage_events u where u.user_id = p.id),
    p.total, (select s.plan from public.plan_status(p.id) s), p.granted_plan,
    (select count(*) from public.creations c where c.user_id = p.id)
  from page p order by p.created_at desc;
$$;

create function public.admin_tools(p_since timestamptz)
returns table (kind text, provider text, requests bigint, people bigint, failures bigint, cost numeric)
language sql stable security definer set search_path = '' as $$
  select u.kind, u.provider, count(*), count(distinct u.user_id), count(*) filter (where u.status = 'error'),
    coalesce(sum(u.cost_usd), 0)
  from public.usage_events u where u.created_at >= p_since group by 1, 2 order by 3 desc;
$$;

create function public.community_feed(p_viewer uuid, p_tab text default 'trending', p_handle text default null,
  p_kind text default null, p_post uuid default null, p_limit integer default 24, p_offset integer default 0)
returns table (id uuid, creation_id uuid, kind text, mime text, width integer, height integer, title text, caption text,
  prompt text, model_name text, created_at timestamptz, handle text, display_name text, likes bigint, comments bigint,
  liked boolean, mine boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, c.id, c.kind, c.mime, c.width, c.height, c.title, p.caption,
    case when p.show_prompt then c.prompt end, c.model_name, p.created_at, a.handle, a.display_name, l.n, m.n,
    exists (select 1 from public.post_likes x where x.post_id = p.id and x.user_id = p_viewer), p.user_id = p_viewer
  from public.posts p
  join public.creations c on c.id = p.creation_id and c.status = 'ready'
  join public.public_profiles a on a.user_id = p.user_id
  join public.profiles o on o.id = p.user_id and o.status = 'active'
  cross join lateral (select count(*) as n from public.post_likes x where x.post_id = p.id) l
  cross join lateral (select count(*) as n from public.post_comments x where x.post_id = p.id and not x.hidden) m
  where (not p.hidden or p.user_id = p_viewer)
    and (p_post is null or p.id = p_post)
    and (p_handle is null or a.handle = p_handle)
    and (p_kind is null or c.kind = p_kind)
    and (p_tab <> 'following' or p.user_id in (select f.followee_id from public.follows f where f.follower_id = p_viewer))
  order by
    case when p_tab = 'trending' then
      (l.n + 2 * m.n + 1) / power(extract(epoch from now() - p.created_at) / 3600 + 2, 1.4) end desc nulls last,
    p.created_at desc
  limit least(p_limit, 60) offset p_offset;
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
grant execute on function public.search_conversations(text, integer) to authenticated;
grant execute on function public.match_memories(text, integer) to authenticated;
grant execute on function public.has_storage_room() to authenticated;

-- ───────────────────────────── File storage ────────────────────────────────

-- The project-wide limit in Supabase → Storage → Settings also applies, and may be lower.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('creations', 'creations', false, 524288000, array['image/*', 'video/*', 'audio/*'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "own creations: read file" on storage.objects for select to authenticated
  using (bucket_id = 'creations' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own creations: upload file" on storage.objects for insert to authenticated
  with check (bucket_id = 'creations' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.has_storage_room()));
drop policy "own files: upload" on storage.objects;
create policy "own files: upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.has_storage_room()));

-- Spreadsheets can now be attached too.
update storage.buckets set allowed_mime_types = allowed_mime_types ||
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'::text where id = 'attachments';
