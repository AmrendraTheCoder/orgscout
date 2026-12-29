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
