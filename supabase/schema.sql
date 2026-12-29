-- OrgScout: one row per person holding their whole workspace.
-- Run this once in the Supabase SQL editor. See ARCHITECTURE.md for the reasoning.
--
-- The row stores exactly what exportWorkspace() in web/js/state.js produces under
-- "data": profile, tracked, tasks, contacts, notes, proposals, contribs, decisions and ideas.
-- It never stores the resume, GitHub tokens or Claude API keys. Those stay in the browser.

create table if not exists public.workspaces (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  version    integer not null default 1,          -- format of "data", for future migrations
  updated_at timestamptz not null default now(),
  -- A workspace is 10 to 50 KB. This stops one account from storing something huge.
  constraint workspaces_data_is_object check (jsonb_typeof(data) = 'object'),
  constraint workspaces_data_size check (pg_column_size(data) < 524288)
);

comment on table public.workspaces is 'One OrgScout workspace per user. Readable and writable only by its owner.';

-- updated_at is set by the database, so two devices cannot disagree about time.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists workspaces_touch_updated_at on public.workspaces;
create trigger workspaces_touch_updated_at
  before update on public.workspaces
  for each row execute function public.touch_updated_at();

-- Row Level Security: every policy says the same thing, "only your own row".
alter table public.workspaces enable row level security;

drop policy if exists "Read own workspace" on public.workspaces;
create policy "Read own workspace" on public.workspaces
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Create own workspace" on public.workspaces;
create policy "Create own workspace" on public.workspaces
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Update own workspace" on public.workspaces;
create policy "Update own workspace" on public.workspaces
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Delete own workspace" on public.workspaces;
create policy "Delete own workspace" on public.workspaces
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Signed-out visitors get nothing.
revoke all on public.workspaces from anon, authenticated;
grant select, insert, update, delete on public.workspaces to authenticated;

-- Automatic backups: the first change of each day keeps the copy from before it, for
-- 14 days. People can read their own from Profile > Earlier copies. Only the trigger
-- writes here, so a bad or stolen session cannot alter the history. Deleting the
-- workspace deletes its history too.
create table if not exists public.workspace_history (
  user_id  uuid not null references public.workspaces (user_id) on delete cascade,
  saved_on date not null default current_date,
  data     jsonb not null,
  version  integer not null,
  primary key (user_id, saved_on)
);
alter table public.workspace_history enable row level security;
drop policy if exists "Read own history" on public.workspace_history;
create policy "Read own history" on public.workspace_history
  for select to authenticated
  using ((select auth.uid()) = user_id);
revoke all on public.workspace_history from anon, authenticated;
grant select on public.workspace_history to authenticated;

-- Runs as its owner because people may not write history themselves. It lives in a
-- schema the API does not expose, and can only copy the row being changed.
create schema if not exists private;
create or replace function private.keep_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.data is distinct from new.data then
    insert into public.workspace_history (user_id, data, version)
      values (old.user_id, old.data, old.version)
      on conflict (user_id, saved_on) do nothing;
    delete from public.workspace_history
      where user_id = old.user_id and saved_on < current_date - 14;
  end if;
  return null;
end;
$$;
revoke all on function private.keep_history() from public;
drop trigger if exists workspaces_keep_history on public.workspaces;
create trigger workspaces_keep_history
  after update on public.workspaces
  for each row execute function private.keep_history();

-- Visitor count: one row per day, two totals, nothing about who came. The two
-- functions are the only way in. Anyone may call them, because anyone may visit, so
-- treat the number as a friendly estimate: a determined person could inflate it.
create schema if not exists private;
create table if not exists private.visits (
  day      date primary key default current_date,
  visitors integer not null default 0,   -- browsers seen for the first time
  visits   integer not null default 0    -- browsers seen that day, new or returning
);
alter table private.visits enable row level security;
revoke all on private.visits from public, anon, authenticated;

create or replace function public.visitor_total()
returns integer
language sql
stable
security definer
set search_path = ''
as $$ select coalesce(sum(visitors), 0)::integer from private.visits $$;

create or replace function public.count_visit(first_time boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.visits as v (day, visitors, visits)
    values (current_date, case when first_time then 1 else 0 end, 1)
    on conflict (day) do update
      set visitors = v.visitors + excluded.visitors, visits = v.visits + 1;
  return public.visitor_total();
end;
$$;
revoke all on function public.visitor_total() from public;
revoke all on function public.count_visit(boolean) from public;
grant execute on function public.visitor_total() to anon, authenticated;
grant execute on function public.count_visit(boolean) to anon, authenticated;
-- To see the days:  select * from private.visits order by day desc;

-- How the app should save, so a second device cannot silently overwrite the first:
--
--   update public.workspaces
--      set data = :new_data
--    where user_id = auth.uid()
--      and updated_at = :updated_at_this_device_last_saw
--   returning updated_at;
--
-- No row returned means another device saved in between: reload, then let the
-- person choose which copy to keep.
