-- AWE Games : protection des scores et des envois (v14). Après classement, groupes, sauvegardes, retours et jetons. Relançable sans rien effacer.
-- But : empêcher les scores inventés d'un coup et les envois en masse, sans jamais bloquer un vrai joueur.
-- Ce n'est pas infranchissable : les jeux tournent sur le téléphone, un tricheur patient peut encore avancer au rythme de l'horloge.
alter table public.scores add column if not exists et_max int not null default 0;          -- plus grand nombre d'étoiles accepté
alter table public.scores add column if not exists pt_max int not null default 0;          -- plus grand temps de jeu accepté
alter table public.scores add column if not exists et_res numeric not null default 60;    -- réserve d'étoiles : se remplit avec le temps, se vide quand le score monte
alter table public.scores add column if not exists pt_res numeric not null default 3600;  -- réserve de temps de jeu, en secondes
alter table public.scores add column if not exists max_at timestamptz not null default now(); -- dernier calcul des réserves
update public.scores set et_max = stars, pt_max = play_time, max_at = updated_at where et_max = 0 and pt_max = 0;

create table if not exists public.freins ( qui text not null, quoi text not null, le timestamptz not null default now() ); -- « qui » = empreinte de la connexion, jamais l'adresse
create index if not exists freins_idx on public.freins (quoi, qui, le);
alter table public.freins enable row level security;
revoke all on public.freins from public, anon, authenticated;
-- vrai si cette connexion a déjà fait p_max fois l'action dans le délai ; sinon, note le passage.
-- Les réseaux mobiles partagent une adresse entre beaucoup de monde : les limites sont larges exprès.
create or replace function public.frein(p_quoi text, p_max int, p_delai interval) returns boolean language plpgsql security definer set search_path = public as $$
declare q text := public.save_qui();
begin
  if random() < .02 then delete from public.freins where le < now() - interval '2 days'; end if;
  if (select count(*) from public.freins where quoi = p_quoi and qui = q and le > now() - p_delai) >= p_max then return true; end if;
  insert into public.freins (qui, quoi) values (q, p_quoi); return false;
end $$;

-- étoiles possibles par jeu. Jeu absent de la liste (nouveau) : 400. Penser à relever un plafond quand un jeu gagne des niveaux.
create or replace function public.etoiles_max(p_jeu text) returns int language sql immutable set search_path = public as $$
  select coalesce(('{"astromine":30,"karcher":60,"prisme":8,"maquette":60,"ricochet":120,"petitbac":6,"megajump":8,"helios":64,"g2048":7,"sudoku":12,"morpion":6,"motscroises":216,"contretype":6,"elixir":1500,"argile":1500,"lumen":1500}'::jsonb->>p_jeu)::int, 400) $$;

create or replace function public.submit_score(p_id uuid, p_secret text, p_group text, p_name text, p_avatar int, p_stars int, p_level int, p_streak int, p_play_time int, p_per_game jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare h text := encode(sha256(convert_to(p_secret, 'utf8')), 'hex'); o public.scores; somme bigint; faux boolean; depuis numeric; re numeric; rp numeric; de int; dp int;
begin
  if p_secret is null or char_length(p_secret) < 30 then raise exception 'secret invalide' using errcode = '42501'; end if;
  if jsonb_typeof(p_per_game) is distinct from 'object' or char_length(p_per_game::text) > 4000 or p_level not between 1 and 500 or p_streak not between 0 and 5000 or p_play_time < 0
     or p_stars < 0 or char_length(btrim(coalesce(p_name,''))) = 0 then raise exception 'valeurs invalides' using errcode = '22023'; end if;
  -- le total doit être la somme des jeux, et aucun jeu ne peut dépasser son maximum
  select coalesce(sum((v->>'s')::numeric), 0), coalesce(bool_or((v->>'s')::numeric < 0 or (v->>'s')::numeric > public.etoiles_max(k)), false) into somme, faux from jsonb_each(p_per_game) as t(k, v);
  if faux or somme <> p_stars then raise exception 'score impossible' using errcode = '22023'; end if;
  select * into o from public.scores where player_id = p_id for update;
  if not found then
    if public.frein('joueur', 60, interval '1 day') then raise exception 'patiente' using errcode = 'P0001'; end if;
    insert into public.scores (player_id, group_code, name, avatar, stars, level, streak, play_time, per_game, secret_hash, updated_at, et_max, pt_max, max_at)
    values (p_id, p_group, p_name, p_avatar, p_stars, p_level, p_streak, p_play_time, p_per_game, h, now(), p_stars, p_play_time, now());
  elsif o.secret_hash = h then
    -- on ne joue pas plus vite que l'horloge, et on ne gagne pas plus d'une étoile toutes les 10 secondes.
    -- Les réserves (60 étoiles et 1 h au départ, 600 étoiles et 60 jours au plus) laissent passer une longue partie hors ligne, pas une rafale de petits envois.
    depuis := extract(epoch from clock_timestamp() - o.max_at); re := least(600, o.et_res + depuis / 10); rp := least(5184000, o.pt_res + depuis);
    de := greatest(0, p_stars - o.et_max); dp := greatest(0, p_play_time - o.pt_max);
    if de > re or dp > rp then raise exception 'progression impossible' using errcode = '22023'; end if;
    update public.scores set group_code = p_group, name = p_name, avatar = p_avatar, stars = p_stars, level = p_level, streak = p_streak, play_time = p_play_time, per_game = p_per_game, updated_at = now(),
      max_at = clock_timestamp(), et_res = re - de, pt_res = rp - dp, et_max = greatest(et_max, p_stars), pt_max = greatest(pt_max, p_play_time) where player_id = p_id;
  else
    raise exception 'ce joueur ne t''appartient pas' using errcode = '42501';
  end if;
end $$;

-- chercher un code de groupe : 100 essais ratés par heure et par connexion
create or replace function public.group_exists(p_code text) returns boolean language plpgsql volatile security definer set search_path = public as $$
begin
  if exists (select 1 from public.members where group_code = p_code) then return true; end if;
  if public.frein('groupe', 100, interval '1 hour') then raise exception 'patiente' using errcode = 'P0001'; end if;
  return false;
end $$;

-- retours : la limite par joueur ne marchait pas sans identifiant ; on ajoute une limite par connexion
create or replace function public.retour_frein() returns trigger language plpgsql security definer set search_path = public as $$
begin if public.frein('retour', 25, interval '1 day') then raise exception 'trop de retours' using errcode = 'P0001'; end if; return new; end $$;
drop trigger if exists reports_frein on public.reports;
create trigger reports_frein before insert on public.reports for each row execute function public.retour_frein();

-- « Effacer mes données en ligne » (Profil) : score, groupes, et nom ou contact laissés dans les retours
create or replace function public.player_delete(p_id uuid, p_secret text) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.retour_joueur_ok(p_id, p_secret) then raise exception 'joueur inconnu' using errcode = '42501'; end if;
  delete from public.scores where player_id = p_id; -- les adhésions partent avec
  update public.reports set name = '', contact = '', tech = '{}'::jsonb, player_id = null where player_id = p_id;
  return '{"ok":true}';
end $$;

revoke all on function public.frein(text,int,interval), public.etoiles_max(text), public.retour_frein() from public, anon, authenticated;
revoke all on function public.player_delete(uuid,text), public.group_exists(text) from public;
grant execute on function public.player_delete(uuid,text), public.group_exists(text) to anon, authenticated;
revoke all on function public.submit_score(uuid,text,text,text,int,int,int,int,int,jsonb) from public;
grant execute on function public.submit_score(uuid,text,text,text,int,int,int,int,int,jsonb) to anon, authenticated;
