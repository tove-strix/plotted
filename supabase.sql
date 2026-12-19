-- Plotted. – Datenbank einrichten
-- In Supabase: SQL Editor → New query → alles einfügen → Run.
-- Kann gefahrlos mehrmals ausgeführt werden.

-- Daten pro Konto (Listen, Bewertungen, Favoriten, Einstellungen).
create table if not exists public.user_data (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.user_data enable row level security;

-- Jede Person sieht und ändert nur ihre eigenen Daten.
drop policy if exists "own data select" on public.user_data;
drop policy if exists "own data insert" on public.user_data;
drop policy if exists "own data update" on public.user_data;
drop policy if exists "own data delete" on public.user_data;
create policy "own data select" on public.user_data for select to authenticated using ((select auth.uid()) = user_id);
create policy "own data insert" on public.user_data for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own data update" on public.user_data for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own data delete" on public.user_data for delete to authenticated using ((select auth.uid()) = user_id);

-- Gemeinsame App-Einstellungen (z. B. TMDB-Schlüssel). Nur angemeldete Konten dürfen lesen,
-- ändern geht nur hier im SQL Editor.
create table if not exists public.app_config (
  key   text primary key,
  value text not null
);
alter table public.app_config enable row level security;
drop policy if exists "config read" on public.app_config;
create policy "config read" on public.app_config for select to authenticated using (true);

-- TMDB-Schlüssel eintragen: Zeile unten anpassen (DEIN_TMDB_SCHLUESSEL ersetzen), dann nur diese Zeile markieren und Run.
-- insert into public.app_config (key, value) values ('tmdb', 'DEIN_TMDB_SCHLUESSEL') on conflict (key) do update set value = excluded.value;

-- Neue Supabase-Projekte vergeben keine Tabellenrechte automatisch:
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.user_data to authenticated;
grant select on public.app_config to authenticated;
