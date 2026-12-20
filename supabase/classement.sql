-- AWE Games : classement entre potes (Supabase). À exécuter une fois dans SQL Editor.
-- Lecture ouverte (il faut connaître le code du groupe) ; écriture uniquement via submit_score,
-- qui vérifie la clé privée du joueur : personne ne peut modifier la ligne d'un autre.
create table if not exists public.scores (
  player_id   uuid primary key,
  group_code  text not null check (group_code ~ '^[A-Z0-9]{5}$'),
  name        text not null check (char_length(name) between 1 and 18),
  avatar      int  not null default 0,
  stars       int  not null default 0 constraint scores_stars_check check (stars between 0 and 3000),
  level       int  not null default 1,
  streak      int  not null default 0,
  play_time   int  not null default 0 check (play_time >= 0), -- secondes
  per_game    jsonb not null default '{}'::jsonb,
  secret_hash text not null default '',
  updated_at  timestamptz not null default now()
);
create index if not exists scores_group_idx on public.scores (group_code);
alter table public.scores enable row level security;
drop policy if exists "lecture" on public.scores;
create policy "lecture" on public.scores for select using (true);
revoke all on public.scores from anon, authenticated;
grant select (player_id, group_code, name, avatar, stars, level, streak, play_time, per_game, updated_at) on public.scores to anon, authenticated;

create or replace function public.submit_score(p_id uuid, p_secret text, p_group text, p_name text, p_avatar int, p_stars int, p_level int, p_streak int, p_play_time int, p_per_game jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare h text := encode(sha256(convert_to(p_secret, 'utf8')), 'hex'); cur text;
begin
  if p_secret is null or char_length(p_secret) < 30 then raise exception 'secret invalide' using errcode = '42501'; end if;
  if char_length(p_per_game::text) > 4000 or p_level not between 1 and 500 or p_streak not between 0 and 5000 then raise exception 'valeurs invalides' using errcode = '22023'; end if;
  select secret_hash into cur from public.scores where player_id = p_id;
  if not found then
    insert into public.scores (player_id, group_code, name, avatar, stars, level, streak, play_time, per_game, secret_hash, updated_at)
    values (p_id, p_group, p_name, p_avatar, p_stars, p_level, p_streak, p_play_time, p_per_game, h, now());
  elsif cur = h then
    update public.scores set group_code = p_group, name = p_name, avatar = p_avatar, stars = p_stars, level = p_level, streak = p_streak, play_time = p_play_time, per_game = p_per_game, updated_at = now() where player_id = p_id;
  else
    raise exception 'ce joueur ne t''appartient pas' using errcode = '42501';
  end if;
end $$;
revoke all on function public.submit_score(uuid, text, text, text, int, int, int, int, int, jsonb) from public;
grant execute on function public.submit_score(uuid, text, text, text, int, int, int, int, int, jsonb) to anon, authenticated;
