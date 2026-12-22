-- AWE Games : référence, version corrigée et jetons AWE sur les retours (v11.3). Après suivi.sql. Relançable sans rien effacer.
-- Référence affichée : BUG-3, IDÉE-4, MSG-7 (le numéro est reports.num, jamais réattribué).
alter table public.reports add column if not exists version text not null default '';   -- version qui corrige
alter table public.reports add column if not exists jetons int not null default 0 check (jetons between 0 and 500);
-- reports.note = analyse interne (cause, gravité, reste à faire) : jamais renvoyée au joueur.

-- Le joueur est reconnu par sa clé privée. S'il n'a jamais rejoint de groupe, son identifiant n'a été montré à personne : il suffit.
create or replace function public.retour_joueur_ok(p_id uuid, p_secret text) returns boolean language sql stable security definer set search_path = public as $$
  select p_id is not null and (public.joueur_ok(p_id, p_secret) or not exists (select 1 from public.scores where player_id = p_id)) $$;

create or replace function public.my_reports(p_id uuid, p_secret text, p_ids uuid[]) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ok boolean := public.retour_joueur_ok(p_id, p_secret);
begin
  return coalesce((select jsonb_agg(to_jsonb(x)) from (
    select r.id, r.num, r.kind, r.game, r.name, left(r.body, 160) as body, r.status, r.reply, r.version, r.jetons, r.created_at, r.replied_at,
           (r.replied_at is not null and (r.seen_at is null or r.seen_at < r.replied_at)) as neuf
    from public.reports r where r.id = any(coalesce(p_ids,'{}')::uuid[]) or (ok and r.player_id = p_id)
    order by r.created_at desc limit 30) x), '[]'::jsonb);
end $$;
create or replace function public.my_reports_seen(p_id uuid, p_secret text, p_ids uuid[]) returns void language plpgsql security definer set search_path = public as $$
declare ok boolean := public.retour_joueur_ok(p_id, p_secret);
begin
  update public.reports r set seen_at = now() where r.replied_at is not null and (r.id = any(coalesce(p_ids,'{}')::uuid[]) or (ok and r.player_id = p_id));
end $$;
-- Total gagné : jetons des retours réglés, et nombre de bugs confirmés (badge « Chasseur de bugs »).
create or replace function public.my_gains(p_id uuid, p_secret text, p_ids uuid[]) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ok boolean := public.retour_joueur_ok(p_id, p_secret);
begin
  return (select jsonb_build_object('j', coalesce(sum(r.jetons),0), 'bugs', count(*) filter (where r.kind = 'bug' and r.jetons > 0))
    from public.reports r where r.status = 'regle' and (r.id = any(coalesce(p_ids,'{}')::uuid[]) or (ok and r.player_id = p_id)));
end $$;
-- Boîte : traiter un retour en une fois. Le joueur est prévenu si quelque chose de visible change sur un retour réglé ou écarté.
create or replace function public.inbox_traite(p_key text, p_id uuid, p_status text, p_reply text, p_version text, p_note text, p_jetons int) returns void language plpgsql security definer set search_path = public as $$
declare o public.reports; fin boolean; rep text := left(btrim(coalesce(p_reply,'')),400); ver text := left(btrim(coalesce(p_version,'')),12); jet int;
begin
  if not public.inbox_ok(p_key) then raise exception 'clé refusée' using errcode = '42501'; end if;
  select * into o from public.reports where id = p_id for update; if not found then return; end if;
  fin := p_status in ('regle','ecarte'); jet := case when p_status = 'regle' then coalesce(p_jetons,0) else 0 end;
  update public.reports set status = p_status, reply = rep, version = ver, note = left(coalesce(p_note,''),2000), jetons = jet,
    replied_at = case when not fin then null when o.replied_at is null or (o.status,o.reply,o.version,o.jetons) is distinct from (p_status,rep,ver,jet) then now() else o.replied_at end
  where id = p_id;
end $$;
revoke all on function public.retour_joueur_ok(uuid,text) from public, anon, authenticated;
revoke all on function public.my_gains(uuid,text,uuid[]), public.inbox_traite(text,uuid,text,text,text,text,int) from public;
grant execute on function public.my_gains(uuid,text,uuid[]), public.inbox_traite(text,uuid,text,text,text,text,int) to anon, authenticated;
