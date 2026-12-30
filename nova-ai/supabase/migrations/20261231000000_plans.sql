-- A small free allowance per person, and a paid monthly plan.
-- An allowance is counted in tokens written by the model (its replies and its thinking).

alter table public.app_settings
  -- Once per person, not per month. Null means no limit.
  add column free_tokens integer default 3000 check (free_tokens >= 0),
  add column pro_tokens_monthly integer default 300000 check (pro_tokens_monthly >= 0);

alter table public.profiles
  add column free_tokens_used bigint not null default 0,
  -- Pro given by an administrator, without payment.
  add column complimentary_pro boolean not null default false,
  -- Set while a free reply is being written, so several can't be started at once.
  add column free_reply_until timestamptz;

create table public.subscriptions (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  customer_id text not null unique,
  subscription_id text,
  status text not null default 'none',
  period_start timestamptz,
  period_end timestamptz,
  cancels boolean not null default false,
  updated_at timestamptz not null default now()
);

-- Outlives the account, so deleting it and signing up again doesn't refill the free allowance.
-- Holds a one-way hash of the address, never the address.
create table public.free_allowances (
  email_hash text primary key,
  used bigint not null default 0
);

alter table public.subscriptions enable row level security;
alter table public.free_allowances enable row level security;
revoke all on public.subscriptions, public.free_allowances from anon, authenticated;
grant all on public.subscriptions, public.free_allowances to service_role;

-- a.n.n+tag@gmail.com and ann@gmail.com are the same inbox.
create function public.email_hash(p_email text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(
    case when split_part(e, '@', 2) in ('gmail.com', 'googlemail.com')
      then replace(split_part(split_part(e, '@', 1), '+', 1), '.', '') || '@gmail.com'
      else split_part(split_part(e, '@', 1), '+', 1) || '@' || split_part(e, '@', 2) end, 'UTF8')), 'hex')
  from (select lower(trim(p_email)) as e) x;
$$;

create function public.plan_status(p_user uuid)
returns table (plan text, used bigint, token_limit integer, period_end timestamptz, cancels boolean,
  payment_problem boolean, complimentary boolean, has_billing boolean)
language sql stable security definer set search_path = '' as $$
  with x as (
    select p.id, p.complimentary_pro, s.customer_id, s.period_start, s.period_end, s.status, coalesce(s.cancels, false) as cancels,
      -- A few days' grace, in case Stripe's renewal notice is late.
      coalesce(s.status in ('active', 'trialing') and s.period_end > now() - interval '3 days', false) as paid,
      greatest(p.free_tokens_used, coalesce((select f.used from public.free_allowances f where f.email_hash = public.email_hash(p.email)), 0)) as free_used
    from public.profiles p left join public.subscriptions s on s.user_id = p.id
    where p.id = p_user
  )
  select case when x.paid or x.complimentary_pro then 'pro' else 'free' end,
    case when x.paid or x.complimentary_pro then
      (select coalesce(sum(u.output_tokens), 0)::bigint from public.usage_events u
       where u.user_id = x.id and u.kind = 'chat'
         and u.created_at >= case when x.paid then x.period_start else date_trunc('month', now()) end)
      else x.free_used end,
    case when x.paid or x.complimentary_pro then a.pro_tokens_monthly else a.free_tokens end,
    case when x.paid then x.period_end when x.complimentary_pro then date_trunc('month', now()) + interval '1 month' end,
    x.paid and x.cancels,
    coalesce(x.status in ('past_due', 'unpaid', 'incomplete'), false),
    x.complimentary_pro and not x.paid,
    x.customer_id is not null
  from x cross join public.app_settings a;
$$;

-- Returns 'free', 'pro', 'spent' or 'busy'.
create function public.claim_reply(p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  s record;
  busy_until timestamptz;
begin
  select free_reply_until into busy_until from public.profiles where id = p_user for update;
  select * into s from public.plan_status(p_user);
  if s.token_limit is not null and s.used >= s.token_limit then return 'spent'; end if;
  if s.plan = 'pro' then return 'pro'; end if;
  if s.token_limit is not null then
    if busy_until > now() then return 'busy'; end if;
    -- Longer than a reply can last; normally cleared by settle_free_reply.
    update public.profiles set free_reply_until = now() + interval '6 minutes' where id = p_user;
  end if;
  return 'free';
end $$;

create function public.settle_free_reply(p_user uuid, p_tokens integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  hash text;
  total bigint;
begin
  select public.email_hash(email), free_tokens_used into hash, total from public.profiles where id = p_user for update;
  if not found then return; end if;
  insert into public.free_allowances as f (email_hash, used) values (hash, total + greatest(p_tokens, 0))
    on conflict (email_hash) do update set used = greatest(f.used, total) + greatest(p_tokens, 0)
    returning used into total;
  update public.profiles set free_tokens_used = total, free_reply_until = null where id = p_user;
end $$;

drop function public.admin_users(text, integer, integer);
create function public.admin_users(p_search text default '', p_limit integer default 50, p_offset integer default 0)
returns table (id uuid, email text, display_name text, role text, status text, daily_message_limit integer,
  created_at timestamptz, last_active_at timestamptz, conversations bigint, requests bigint, cost numeric, total bigint,
  plan text, complimentary_pro boolean)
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
    p.total, (select s.plan from public.plan_status(p.id) s), p.complimentary_pro
  from page p order by p.created_at desc;
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
grant execute on function public.search_conversations(text, integer) to authenticated;
grant execute on function public.match_memories(text, integer) to authenticated;
