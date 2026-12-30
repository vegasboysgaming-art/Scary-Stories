-- NOVA AI: initial schema.
-- Everything a user owns is protected by row-level security keyed on auth.uid().
-- Platform tables (models, settings, usage, errors) have RLS on and no policies,
-- so only the server's secret key can touch them.

create extension if not exists pg_trgm with schema extensions;

-- ───────────────────────────── Platform tables ─────────────────────────────

create table public.models (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('anthropic', 'openai', 'google', 'openrouter', 'custom')),
  model_id text not null check (length(model_id) between 1 and 200),
  display_name text not null check (length(display_name) between 1 and 80),
  description text not null default '',
  enabled boolean not null default true,
  supports_vision boolean not null default true,
  supports_tools boolean not null default true,
  supports_effort boolean not null default false,
  context_window integer not null default 128000 check (context_window between 1000 and 10000000),
  max_output_tokens integer not null default 16000 check (max_output_tokens between 256 and 1000000),
  -- USD per one million tokens
  input_price numeric(12, 4) not null default 0 check (input_price >= 0),
  output_price numeric(12, 4) not null default 0 check (output_price >= 0),
  cache_read_price numeric(12, 4) not null default 0 check (cache_read_price >= 0),
  cache_write_price numeric(12, 4) not null default 0 check (cache_write_price >= 0),
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, model_id)
);

create table public.app_settings (
  id boolean primary key default true check (id),
  signups_enabled boolean not null default true,
  maintenance_mode boolean not null default false,
  announcement text not null default '' check (length(announcement) <= 300),
  default_model_id uuid references public.models (id) on delete set null,
  utility_model_id uuid references public.models (id) on delete set null,
  daily_message_limit integer not null default 100 check (daily_message_limit >= 0),
  per_minute_limit integer not null default 15 check (per_minute_limit >= 1),
  monthly_budget_usd numeric(12, 2) check (monthly_budget_usd >= 0),
  web_search_enabled boolean not null default true,
  uploads_enabled boolean not null default true,
  sharing_enabled boolean not null default true,
  memory_enabled boolean not null default true,
  system_prompt_extra text not null default '' check (length(system_prompt_extra) <= 8000),
  updated_at timestamptz not null default now()
);

-- ─────────────────────────────── User tables ───────────────────────────────

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  display_name text not null default '' check (length(display_name) <= 80),
  role text not null default 'user' check (role in ('user', 'admin')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  daily_message_limit integer check (daily_message_limit >= 0),
  default_model_id uuid references public.models (id) on delete set null,
  instructions_enabled boolean not null default true,
  about_you text not null default '' check (length(about_you) <= 3000),
  response_style text not null default '' check (length(response_style) <= 3000),
  memory_enabled boolean not null default true,
  memory_auto_save boolean not null default false,
  voice_uri text not null default '' check (length(voice_uri) <= 300),
  created_at timestamptz not null default now(),
  last_active_at timestamptz
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null default 'New chat' check (length(title) between 1 and 200),
  pinned boolean not null default false,
  model_id uuid references public.models (id) on delete set null,
  current_leaf_id uuid,
  summary text,
  summary_upto_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index conversations_user_updated_idx on public.conversations (user_id, updated_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  user_id uuid not null,
  parent_id uuid,
  role text not null check (role in ('user', 'assistant')),
  content text not null default '' check (length(content) <= 1000000),
  thinking text not null default '',
  attachments jsonb not null default '[]',
  sources jsonb not null default '[]',
  memory_ids uuid[] not null default '{}',
  model_name text,
  status text not null default 'complete' check (status in ('streaming', 'complete', 'stopped', 'error')),
  error text,
  created_at timestamptz not null default clock_timestamp(),
  unique (id, conversation_id),
  -- Composite keys make it impossible to attach a message to someone else's
  -- conversation, or to a parent in a different conversation.
  foreign key (conversation_id, user_id) references public.conversations (id, user_id) on delete cascade,
  foreign key (parent_id, conversation_id) references public.messages (id, conversation_id) on delete cascade
);
create index messages_conversation_idx on public.messages (conversation_id, created_at);
create index messages_parent_idx on public.messages (parent_id);
create index messages_user_idx on public.messages (user_id);
create index messages_content_trgm on public.messages using gin (content extensions.gin_trgm_ops);
create index conversations_title_trgm on public.conversations using gin (title extensions.gin_trgm_ops);

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (length(name) between 1 and 255),
  mime text not null,
  size integer not null check (size >= 0),
  kind text not null check (kind in ('image', 'pdf', 'text')),
  storage_path text not null unique,
  extracted_text text,
  page_count integer,
  created_at timestamptz not null default now()
);
create index attachments_user_idx on public.attachments (user_id, created_at desc);

create table public.memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  content text not null check (length(content) between 1 and 500),
  status text not null default 'active' check (status in ('active', 'pending')),
  source_conversation_id uuid references public.conversations (id) on delete set null,
  search tsvector generated always as (to_tsvector('english', content)) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index memories_user_idx on public.memories (user_id, status, updated_at desc);
create index memories_search_idx on public.memories using gin (search);

create table public.shares (
  id text primary key check (length(id) >= 20),
  conversation_id uuid not null,
  user_id uuid not null,
  title text not null,
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  unique (conversation_id),
  foreign key (conversation_id, user_id) references public.conversations (id, user_id) on delete cascade
);
create index shares_user_idx on public.shares (user_id, created_at desc);

-- ────────────────────────────── Operations data ─────────────────────────────

create table public.usage_events (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete set null,
  conversation_id uuid,
  provider text not null,
  model_id text not null,
  kind text not null check (kind in ('chat', 'title', 'summary', 'transcription', 'test')),
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cache_read_tokens integer not null default 0,
  cache_write_tokens integer not null default 0,
  web_searches integer not null default 0,
  cost_usd numeric(14, 6) not null default 0,
  latency_ms integer,
  first_token_ms integer,
  status text not null default 'complete',
  created_at timestamptz not null default now()
);
create index usage_events_created_idx on public.usage_events (created_at desc);
create index usage_events_user_idx on public.usage_events (user_id, created_at desc);

create table public.error_logs (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete set null,
  source text not null,
  message text not null,
  detail jsonb not null default '{}',
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);
create index error_logs_created_idx on public.error_logs (resolved, created_at desc);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  target text not null default '',
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table public.rate_limits (
  key text primary key,
  window_start timestamptz not null,
  count integer not null
);

-- ─────────────────────────── Row-level security ────────────────────────────

alter table public.models enable row level security;
alter table public.app_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.attachments enable row level security;
alter table public.memories enable row level security;
alter table public.shares enable row level security;
alter table public.usage_events enable row level security;
alter table public.error_logs enable row level security;
alter table public.audit_log enable row level security;
alter table public.rate_limits enable row level security;

-- Start from nothing, then grant exactly what a signed-in user needs.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

grant select on public.profiles to authenticated;
-- role, status, email and limits are deliberately not in this list.
grant update (display_name, default_model_id, instructions_enabled, about_you, response_style,
  memory_enabled, memory_auto_save, voice_uri, last_active_at) on public.profiles to authenticated;
grant select, insert, update, delete on public.conversations, public.messages, public.memories to authenticated;
grant select, delete on public.attachments, public.shares to authenticated;

create policy "own profile: read" on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "own profile: update" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "own conversations" on public.conversations for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own messages" on public.messages for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own memories" on public.memories for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own attachments: read" on public.attachments for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own attachments: delete" on public.attachments for delete to authenticated
  using (user_id = (select auth.uid()));
create policy "own shares: read" on public.shares for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own shares: delete" on public.shares for delete to authenticated
  using (user_id = (select auth.uid()));

-- ───────────────────────────── File storage ────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 26214400, array[
  'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/pdf', 'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Files live at <user id>/<attachment id>; each user can only reach their own folder.
create policy "own files: read" on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own files: upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own files: delete" on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ───────────────────────────── Auth triggers ───────────────────────────────

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce((select signups_enabled from public.app_settings), true) then
    raise exception 'Sign-ups are currently closed';
  end if;
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'full_name', ''), 80)
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.handle_user_email_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end $$;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (old.email is distinct from new.email) execute function public.handle_user_email_change();

-- Run once from the Supabase SQL editor: select public.make_admin('you@example.com');
create function public.make_admin(admin_email text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set role = 'admin' where lower(email) = lower(trim(admin_email));
  if not found then
    return 'No account with that email yet. Sign up in the app first, then run this again.';
  end if;
  return admin_email || ' is now an administrator.';
end $$;

-- ───────────────────────────── User functions ──────────────────────────────
-- These run with the caller's own rights, so row-level security still applies.

create function public.search_conversations(p_query text, p_limit integer default 30)
returns table (id uuid, title text, updated_at timestamptz, snippet text, message_id uuid)
language sql stable security invoker set search_path = '' as $$
  with q as (
    select '%' || replace(replace(replace(p_query, '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern
  ), hits as (
    select distinct on (m.conversation_id)
      m.conversation_id, m.id as message_id, m.content,
      greatest(1, position(lower(p_query) in lower(m.content)) - 40) as start_at
    from public.messages m, q
    where m.user_id = (select auth.uid()) and m.content ilike q.pattern
    order by m.conversation_id, m.created_at desc
  )
  select c.id, c.title, c.updated_at,
    case when h.message_id is null then '' else
      case when h.start_at > 1 then '…' else '' end ||
      regexp_replace(substring(h.content from h.start_at for 160), '\s+', ' ', 'g') end,
    h.message_id
  from public.conversations c
  left join hits h on h.conversation_id = c.id, q
  where c.user_id = (select auth.uid()) and (h.message_id is not null or c.title ilike q.pattern)
  order by c.updated_at desc
  limit least(p_limit, 50);
$$;

-- Memories that share words with the query come first; the rest are most-recent-first.
create function public.match_memories(p_query text, p_limit integer default 40)
returns table (id uuid, content text)
language sql stable security invoker set search_path = '' as $$
  with q as (
    select nullif(replace(plainto_tsquery('pg_catalog.english', left(p_query, 4000))::text, '&', '|'), '')::tsquery as ts
  )
  select m.id, m.content
  from public.memories m, q
  where m.user_id = (select auth.uid()) and m.status = 'active'
  order by case when q.ts is not null and m.search @@ q.ts then ts_rank(m.search, q.ts) else 0 end desc,
    m.updated_at desc
  limit least(p_limit, 100);
$$;

-- ──────────────────────────── Server functions ─────────────────────────────

-- Atomic fixed-window counter. Returns true when the call is allowed.
create function public.hit_rate_limit(p_key text, p_window_seconds integer, p_max integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_start timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_count integer;
begin
  insert into public.rate_limits as r (key, window_start, count) values (p_key, v_start, 1)
  on conflict (key) do update set
    count = case when r.window_start = excluded.window_start then r.count + 1 else 1 end,
    window_start = excluded.window_start
  returning r.count into v_count;
  return v_count <= p_max;
end $$;

create function public.month_spend() returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(cost_usd), 0) from public.usage_events
  where created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc';
$$;

create function public.admin_overview(p_days integer default 30) returns jsonb
language sql stable security definer set search_path = '' as $$
  with bounds as (
    select date_trunc('day', now() at time zone 'utc')::date - (least(greatest(p_days, 1), 365) - 1) as from_day,
           date_trunc('day', now() at time zone 'utc')::date as to_day
  ), ev as (
    select u.*, (u.created_at at time zone 'utc')::date as day
    from public.usage_events u, bounds b
    where u.created_at >= b.from_day::timestamp at time zone 'utc'
  )
  select jsonb_build_object(
    'users_total', (select count(*) from public.profiles),
    'users_new', (select count(*) from public.profiles p, bounds b where p.created_at >= b.from_day::timestamp at time zone 'utc'),
    'users_active', (select count(distinct user_id) from ev where kind = 'chat'),
    'conversations_total', (select count(*) from public.conversations),
    'errors_open', (select count(*) from public.error_logs where not resolved),
    'requests', (select count(*) from ev where kind = 'chat'),
    'cost', (select coalesce(sum(cost_usd), 0) from ev),
    'month_cost', public.month_spend(),
    'input_tokens', (select coalesce(sum(input_tokens + cache_read_tokens + cache_write_tokens), 0) from ev),
    'output_tokens', (select coalesce(sum(output_tokens), 0) from ev),
    'web_searches', (select coalesce(sum(web_searches), 0) from ev),
    'median_first_token_ms', (select percentile_cont(0.5) within group (order by first_token_ms) from ev where kind = 'chat' and first_token_ms is not null),
    'daily', (select coalesce(jsonb_agg(d order by d.day), '[]') from (
      select g.day::date as day,
        count(ev.id) filter (where ev.kind = 'chat') as requests,
        count(distinct ev.user_id) filter (where ev.kind = 'chat') as active_users,
        coalesce(sum(ev.cost_usd), 0) as cost
      from bounds b cross join lateral generate_series(b.from_day, b.to_day, interval '1 day') g(day)
      left join ev on ev.day = g.day::date group by g.day) d),
    'by_model', (select coalesce(jsonb_agg(m order by m.cost desc), '[]') from (
      select provider, model_id, count(*) as requests,
        sum(input_tokens + cache_read_tokens + cache_write_tokens) as input_tokens,
        sum(output_tokens) as output_tokens, sum(cost_usd) as cost
      from ev group by provider, model_id) m),
    'by_user', (select coalesce(jsonb_agg(t order by t.cost desc), '[]') from (
      select ev.user_id, p.email, count(*) filter (where ev.kind = 'chat') as requests, sum(ev.cost_usd) as cost
      from ev join public.profiles p on p.id = ev.user_id
      group by ev.user_id, p.email order by sum(ev.cost_usd) desc limit 10) t)
  );
$$;

create function public.admin_users(p_search text default '', p_limit integer default 50, p_offset integer default 0)
returns table (id uuid, email text, display_name text, role text, status text, daily_message_limit integer,
  created_at timestamptz, last_active_at timestamptz, conversations bigint, requests bigint, cost numeric, total bigint)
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
    p.total
  from page p order by p.created_at desc;
$$;

-- Functions are executable by everyone unless told otherwise.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
grant execute on function public.search_conversations(text, integer) to authenticated;
grant execute on function public.match_memories(text, integer) to authenticated;

-- ─────────────────────────────── Seed data ─────────────────────────────────

insert into public.models (provider, model_id, display_name, description, supports_effort, context_window,
  max_output_tokens, input_price, output_price, cache_read_price, cache_write_price, sort_order) values
  ('anthropic', 'claude-opus-5-6', 'Claude Opus 5.6', 'Deepest reasoning, writing and code', true, 1000000, 64000, 4, 20, 0.20, 5, 10),
  ('anthropic', 'claude-sonnet-5-6', 'Claude Sonnet 5.6', 'Strong all-rounder at half the cost', true, 1000000, 64000, 2, 10, 0.10, 2.5, 20),
  ('anthropic', 'claude-haiku-5-5', 'Claude Haiku 5.5', 'Quick answers and light tasks', true, 1000000, 32000, 0.10, 0.50, 0.01, 0.125, 30);

insert into public.app_settings (default_model_id, utility_model_id) values (
  (select id from public.models where model_id = 'claude-opus-5-6'),
  (select id from public.models where model_id = 'claude-haiku-5-5')
);
