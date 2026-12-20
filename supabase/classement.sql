-- AWE Games : table du classement entre potes.
-- À coller une seule fois dans Supabase › SQL Editor › New query, puis « Run ».
create table if not exists public.scores (
  player_id  uuid primary key,
  group_code text not null check (group_code ~ '^[A-Z0-9]{5}$'),
  name       text not null check (char_length(name) between 1 and 18),
  avatar     int  not null default 0,
  stars      int  not null default 0 check (stars between 0 and 100000),
  level      int  not null default 1,
  streak     int  not null default 0,
  play_time  int  not null default 0 check (play_time >= 0), -- temps de jeu total, en secondes
  per_game   jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists scores_group_idx on public.scores (group_code);

alter table public.scores enable row level security;
-- Jeu entre amis : tout le monde peut lire un groupe (il faut connaître son code) et publier sa propre ligne.
drop policy if exists "lecture" on public.scores;
create policy "lecture" on public.scores for select using (true);
drop policy if exists "ajout" on public.scores;
create policy "ajout" on public.scores for insert with check (true);
drop policy if exists "mise a jour" on public.scores;
create policy "mise a jour" on public.scores for update using (true) with check (true);
grant select, insert, update on public.scores to anon, authenticated;
