-- Life game, version 1: Season 1 ("Base Camp") with weekly goals, deep work sessions, free XP logs,
-- plans and days off, Sunday reviews, and a money tracker.
--
-- Every table belongs to one user and is reachable only by a user in private_access_allowlist.
-- Rows record what happened and what was decided; XP, levels, streaks, stable weeks and balances are
-- calculated from them in the app, so tuning a rule later recalculates the whole history.
--
-- A game day starts at 04:00 local time, so a 02:00 meal counts towards the day before. Goal times are
-- stored as minutes after the day starts (09:15 = 315, 23:30 = 1170, 01:00 = 1260), so moving a goal
-- earlier never wraps at midnight.

create or replace function public.is_private_user()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.private_access_allowlist
    where user_id = (select auth.uid())
  );
$$;

revoke execute on function public.is_private_user() from public, anon;
grant execute on function public.is_private_user() to authenticated;

-- ---------- Seasons, targets and goals ----------

create table public.life_seasons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  number smallint not null check (number between 1 and 20),
  name text not null check (char_length(name) between 1 and 60),
  starts_on date not null,
  -- The Monday the first goal week begins; the days before it are the warm-up.
  first_week_on date not null check (extract(isodow from first_week_on) = 1),
  created_at timestamptz not null default now(),
  check (first_week_on > starts_on and first_week_on <= starts_on + 10),
  unique (user_id, number),
  unique (user_id, id)
);

-- What a season asks for. The season goal is what the weekly goals step towards: a time (minutes after
-- 04:00) for wake_by and meal_by, hours a day for deep_work, and nothing for exercise and money_log,
-- which only count. season_count is days a week (sessions a week for exercise).
create table public.life_targets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  season_id uuid not null,
  kind text not null check (kind in ('wake_by', 'meal_by', 'exercise', 'deep_work', 'money_log')),
  branch text not null check (branch in ('research', 'startup', 'learning', 'health', 'money', 'people', 'play')),
  season_goal numeric check (season_goal >= 0 and season_goal < 1440),
  season_count smallint not null check (season_count between 1 and 7),
  sort smallint not null default 0,
  created_at timestamptz not null default now(),
  check ((kind in ('exercise', 'money_log')) = (season_goal is null)),
  unique (season_id, kind),
  unique (user_id, id),
  foreign key (user_id, season_id) references public.life_seasons (user_id, id) on delete cascade
);
create index life_targets_user_season_idx on public.life_targets (user_id, season_id);

-- A week's goal, set in the Sunday review. A week without a row keeps the latest earlier goal.
create table public.life_week_goals (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  target_id uuid not null,
  week_start date not null check (extract(isodow from week_start) = 1),
  goal numeric check (goal >= 0 and goal < 1440),
  count smallint not null check (count between 1 and 7),
  updated_at timestamptz not null default now(),
  primary key (target_id, week_start),
  foreign key (user_id, target_id) references public.life_targets (user_id, id) on delete cascade
);
create index life_week_goals_user_target_idx on public.life_week_goals (user_id, target_id);

-- The Sunday review of a week (week_start is that week's Monday). focus is for the week after.
create table public.life_week_reviews (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  went_well text check (char_length(went_well) <= 300),
  got_in_way text check (char_length(got_in_way) <= 300),
  focus text check (char_length(focus) <= 200),
  finished_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, week_start)
);

-- Days that don't count against a stable week: travel, illness, holidays.
create table public.life_days_off (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);

-- ---------- What happens each day ----------

-- One row per game day: one-tap logs during the day, and the "Close the day" review at night.
create table public.daily_checkins (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  wake_time time,
  last_meal_time time,
  exercise_sessions smallint not null default 0 check (exercise_sessions between 0 and 5),
  energy smallint check (energy between 1 and 5),
  no_spend boolean not null default false,
  note text check (char_length(note) <= 500),
  closed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

-- Deep work, timed or added afterwards, tagged with the branch it was for. A running timer has
-- neither ended_at nor minutes; at most one runs at a time.
create table public.deep_work_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  branch text not null check (branch in ('research', 'startup', 'learning', 'health', 'money', 'people', 'play')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  minutes integer check (minutes between 1 and 960),
  created_at timestamptz not null default now(),
  check ((ended_at is null) = (minutes is null)),
  check (ended_at is null or ended_at >= started_at)
);
create index deep_work_sessions_user_day_idx on public.deep_work_sessions (user_id, day);
create unique index deep_work_sessions_one_running_idx on public.deep_work_sessions (user_id) where ended_at is null;

-- Anything else worth XP: guitar, a book, startup work. Small, medium or large.
create table public.game_free_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  branch text not null check (branch in ('research', 'startup', 'learning', 'health', 'money', 'people', 'play')),
  size text not null check (size in ('s', 'm', 'l')),
  title text not null check (char_length(title) between 1 and 200),
  created_at timestamptz not null default now()
);
create index game_free_logs_user_day_idx on public.game_free_logs (user_id, day);

-- Plans (with dates), ideas and notes. They earn no XP.
create table public.life_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('plan', 'idea', 'note')),
  title text not null check (char_length(title) between 1 and 300),
  starts_on date,
  ends_on date,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  check (kind = 'plan' or (starts_on is null and ends_on is null)),
  check (ends_on is null or (starts_on is not null and ends_on >= starts_on))
);
create index life_notes_user_idx on public.life_notes (user_id);

-- ---------- Money ----------

create table public.money_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  sort smallint not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, id)
);

-- Expenses and income are positive amounts; the kind gives the direction. A transfer moves money
-- from account_id to to_account_id. An adjustment is signed and sets an opening balance or matches the bank.
create table public.money_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('expense', 'income', 'transfer', 'adjustment')),
  amount numeric(12, 2) not null,
  account_id uuid not null,
  to_account_id uuid,
  category text check (char_length(category) <= 40),
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  foreign key (user_id, account_id) references public.money_accounts (user_id, id),
  foreign key (user_id, to_account_id) references public.money_accounts (user_id, id),
  check (
    (kind in ('expense', 'income') and amount > 0 and to_account_id is null)
    or (kind = 'transfer' and amount > 0 and to_account_id is not null and to_account_id <> account_id)
    or (kind = 'adjustment' and to_account_id is null)
  )
);
create index money_transactions_user_day_idx on public.money_transactions (user_id, day);
create index money_transactions_user_account_idx on public.money_transactions (user_id, account_id);
create index money_transactions_user_to_account_idx on public.money_transactions (user_id, to_account_id);

-- ---------- Access: your own rows, and only while you are on the allowlist ----------

do $$
declare
  t text;
begin
  foreach t in array array[
    'life_seasons', 'life_targets', 'life_week_goals', 'life_week_reviews', 'life_days_off',
    'daily_checkins', 'deep_work_sessions', 'game_free_logs', 'life_notes',
    'money_accounts', 'money_transactions'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format(
      'create policy "Allowlisted owner manages rows" on public.%I for all to authenticated '
      'using (user_id = (select auth.uid()) and (select public.is_private_user())) '
      'with check (user_id = (select auth.uid()) and (select public.is_private_user()))',
      t
    );
  end loop;
end
$$;
