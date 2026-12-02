create table public.private_access_allowlist (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.private_access_allowlist enable row level security;
revoke all on table public.private_access_allowlist from anon, authenticated;
grant select on table public.private_access_allowlist to authenticated;

create policy "Users can read their own allowlist entry"
  on public.private_access_allowlist
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create table public.private_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now()
);

create index private_notes_user_id_idx on public.private_notes (user_id);

alter table public.private_notes enable row level security;
revoke all on table public.private_notes from anon, authenticated;
grant select, insert, update, delete on table public.private_notes to authenticated;

create policy "Allowlisted users can manage private notes"
  on public.private_notes
  for all
  to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.private_access_allowlist as allowed
      where allowed.user_id = (select auth.uid())
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.private_access_allowlist as allowed
      where allowed.user_id = (select auth.uid())
    )
  );
