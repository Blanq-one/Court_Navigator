-- Court Navigator: optional accounts. Run this once in the Supabase SQL editor.
-- Only an email (in Supabase's own auth.users) and the plan answers below are stored.
-- No chat, no name, no address, no case number.

create table if not exists public.plans (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  situation     text check (situation is null or situation in ('notice', 'papers', 'judgment', 'unsure')),
  hearing_date  date,
  barriers      text[] not null default '{}'
                check (barriers <@ array['work', 'ride', 'care', 'access', 'lang', 'phone', 'confused']::text[]
                       and cardinality(barriers) <= 7),
  docs          text[] not null default '{}'
                check (docs <@ array['lease', 'ledger', 'notice', 'papers', 'income', 'id', 'msgs', 'receipts']::text[]
                       and cardinality(docs) <= 8),
  share         boolean not null default false,
  remote_request boolean not null default false,
  language      text check (language is null or language in ('es', 'my', 'other')),
  reminders_on  boolean not null default false,
  updated_at    timestamptz not null default now()
);

-- Added later (safe to run again): whether the person plans to ask to appear by Zoom or phone.
alter table public.plans add column if not exists remote_request boolean not null default false;

-- Added later (safe to run again): the interpreter language code. The name typed for "other" is never saved.
alter table public.plans add column if not exists language text;
alter table public.plans drop constraint if exists plans_language_check;
alter table public.plans add constraint plans_language_check check (language is null or language in ('es', 'my', 'other'));

alter table public.plans enable row level security;

drop policy if exists "plans select own" on public.plans;
drop policy if exists "plans insert own" on public.plans;
drop policy if exists "plans update own" on public.plans;
drop policy if exists "plans delete own" on public.plans;

create policy "plans select own" on public.plans for select to authenticated using (auth.uid() = user_id);
create policy "plans insert own" on public.plans for insert to authenticated with check (auth.uid() = user_id);
create policy "plans update own" on public.plans for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "plans delete own" on public.plans for delete to authenticated using (auth.uid() = user_id);

-- Which reminder emails were already sent. Row level security is ON with no policies,
-- so only the server (service role key) can read or write this table.
create table if not exists public.reminder_log (
  user_id       uuid not null references auth.users (id) on delete cascade,
  hearing_date  date not null,
  kind          text not null check (kind in ('week', 'day', 'today')),
  sent_at       timestamptz not null default now(),
  primary key (user_id, hearing_date, kind)
);

alter table public.reminder_log enable row level security;
