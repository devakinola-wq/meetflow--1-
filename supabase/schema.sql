-- MeetFlow database design for Supabase.
-- How to use: Supabase dashboard -> SQL Editor -> New query -> paste ALL of this -> Run.
-- Safe to run again: it first clears MeetFlow's own tables, then rebuilds them. (Only use on a new project with no real data yet.)
-- Every table is locked so each person can only see their own rows.

-- ---------- Clean start (removes anything from an earlier run) ----------
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();
drop function if exists public.delete_my_account();
drop table if exists public.chat_messages cascade;
drop table if exists public.notifications cascade;
drop table if exists public.history cascade;
drop table if exists public.meetings cascade;
drop table if exists public.user_settings cascade;
drop table if exists public.profiles cascade;

-- ---------- Tables ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  email text not null,
  created_at timestamptz not null default now()
);

create table public.user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade default auth.uid(),
  reminder_minutes integer not null default 10 check (reminder_minutes in (5, 10, 15, 30, 60)),
  in_app_notifications boolean not null default true,
  detection_demo boolean not null default true
);

create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  title text not null check (char_length(title) between 1 and 100),
  url text not null check (url ~* '^https?://'),
  platform text not null check (platform in ('google-meet', 'zoom', 'teams', 'other')),
  meeting_date date not null,
  meeting_time time not null,
  description text not null default '' check (char_length(description) <= 500),
  source text not null default 'Manual',
  status text not null default 'scheduled' check (status in ('scheduled', 'completed', 'missed')),
  joined_at timestamptz,
  reminded boolean not null default false,
  created_at timestamptz not null default now()
);
create index meetings_user_date_idx on public.meetings (user_id, meeting_date);

-- History keeps the title, so entries survive when a meeting is deleted (no link to the meetings table on purpose).
create table public.history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  type text not null check (type in ('added', 'detected', 'joined', 'completed', 'missed', 'updated', 'deleted')),
  meeting_id uuid,
  title text not null,
  platform text not null,
  created_at timestamptz not null default now()
);
create index history_user_created_idx on public.history (user_id, created_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  title text not null,
  message text not null,
  type text not null default 'info' check (type in ('info', 'success', 'warning', 'danger')),
  meeting_id uuid,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  role text not null check (role in ('user', 'assistant')),
  text text not null,
  items jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index chat_user_created_idx on public.chat_messages (user_id, created_at);

-- ---------- Privacy: each person sees and changes only their own rows ----------
alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.meetings enable row level security;
alter table public.history enable row level security;
alter table public.notifications enable row level security;
alter table public.chat_messages enable row level security;

create policy "own profile" on public.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "own settings" on public.user_settings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own meetings" on public.meetings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own history" on public.history for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own notifications" on public.notifications for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own chat" on public.chat_messages for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------- When someone signs up, create their profile and settings automatically ----------
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', ''), new.email);
  insert into public.user_settings (user_id) values (new.id);
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- "Delete my account" button (a browser cannot delete a login by itself) ----------
create function public.delete_my_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid());
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
