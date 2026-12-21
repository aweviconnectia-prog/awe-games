-- AWE Games : plusieurs groupes par joueur (v10.2). À exécuter après classement.sql. Relançable sans rien effacer.
-- Les étoiles restent dans « scores » (une ligne par joueur) ; « members » dit dans quels groupes elles comptent.
-- Rejoindre ou créer un groupe = envoyer son score avec ce code (submit_score, inchangé) : le déclencheur ajoute l'adhésion.
create table if not exists public.groups (
  code       text primary key check (code ~ '^[A-Z0-9]{5}$'),
  name       text not null default '' check (char_length(name) <= 24),
  created_at timestamptz not null default now()
);
create table if not exists public.members (
  group_code text not null references public.groups(code) on delete cascade,
  player_id  uuid not null references public.scores(player_id) on delete cascade,
  joined_at  timestamptz not null default now(),
  primary key (group_code, player_id)
);
create index if not exists members_player_idx on public.members (player_id);
alter table public.groups enable row level security;
alter table public.members enable row level security;
revoke all on public.groups, public.members from anon, authenticated;

create or replace function public.score_adhesion() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.members where player_id = new.player_id and group_code = new.group_code) then return null; end if;
  if (select count(*) from public.members where player_id = new.player_id) >= 5 then raise exception 'trop de groupes' using errcode = 'P0001'; end if;
  insert into public.groups (code) values (new.group_code) on conflict do nothing;
  insert into public.members (group_code, player_id) values (new.group_code, new.player_id) on conflict do nothing;
  return null;
end $$;

-- reprise des groupes actuels, une seule fois (à la première installation)
do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'scores_adhesion') then
    insert into public.groups (code) select distinct group_code from public.scores on conflict do nothing;
    insert into public.members (group_code, player_id, joined_at) select group_code, player_id, updated_at from public.scores on conflict do nothing;
    create trigger scores_adhesion after insert or update on public.scores for each row execute function public.score_adhesion();
  end if;
end $$;

create or replace function public.joueur_ok(p_id uuid, p_secret text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.scores where player_id = p_id and secret_hash <> '' and secret_hash = encode(sha256(convert_to(coalesce(p_secret,''),'utf8')),'hex')) $$;

create or replace function public.my_groups(p_id uuid, p_secret text) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.joueur_ok(p_id, p_secret) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('c', g.code, 'n', g.name) order by m.joined_at, g.code)
    from public.members m join public.groups g on g.code = m.group_code where m.player_id = p_id), '[]'::jsonb);
end $$;

create or replace function public.group_exists(p_code text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members where group_code = p_code) $$;

create or replace function public.group_board(p_code text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
    select s.player_id, s.name, s.avatar, s.stars, s.level, s.streak, s.play_time, s.per_game, s.updated_at
    from public.members m join public.scores s on s.player_id = m.player_id where m.group_code = p_code order by s.stars desc limit 50) x $$;

-- renommer : n'importe quel membre du groupe
create or replace function public.group_rename(p_id uuid, p_secret text, p_code text, p_name text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.joueur_ok(p_id, p_secret) or not exists (select 1 from public.members where player_id = p_id and group_code = p_code) then raise exception 'pas membre' using errcode = '42501'; end if;
  update public.groups set name = left(btrim(regexp_replace(coalesce(p_name,''), '\s+', ' ', 'g')), 24) where code = p_code;
end $$;

create or replace function public.group_leave(p_id uuid, p_secret text, p_code text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.joueur_ok(p_id, p_secret) then raise exception 'joueur inconnu' using errcode = '42501'; end if;
  delete from public.members where player_id = p_id and group_code = p_code;
end $$;

revoke all on function public.score_adhesion(), public.joueur_ok(uuid,text), public.my_groups(uuid,text), public.group_exists(text), public.group_board(text), public.group_rename(uuid,text,text,text), public.group_leave(uuid,text,text) from public, anon, authenticated;
grant execute on function public.my_groups(uuid,text), public.group_exists(text), public.group_board(text), public.group_rename(uuid,text,text,text), public.group_leave(uuid,text,text) to anon, authenticated;
