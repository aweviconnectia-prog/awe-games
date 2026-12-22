-- AWE Games : suivi des retours (v11.2). À exécuter après retours.sql et groupes.sql. Relançable sans rien effacer.
-- Quand un retour passe en « Réglé » ou « Écarté » (ou reçoit un mot), le joueur voit la réponse à l'ouverture de l'appli.
alter table public.reports add column if not exists reply text not null default '';
alter table public.reports add column if not exists replied_at timestamptz;   -- dernière réponse visible par le joueur
alter table public.reports add column if not exists seen_at timestamptz;      -- le joueur l'a lue

-- Un retour appartient au joueur si son téléphone connaît l'identifiant du retour (gardé à l'envoi),
-- ou s'il prouve son identité avec sa clé privée (retours envoyés avant la v11.2).
create or replace function public.my_reports(p_id uuid, p_secret text, p_ids uuid[]) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ok boolean := public.joueur_ok(p_id, p_secret);
begin
  return coalesce((select jsonb_agg(to_jsonb(x)) from (
    select r.id, r.kind, r.game, r.name, left(r.body, 160) as body, r.status, r.reply, r.created_at, r.replied_at,
           (r.replied_at is not null and (r.seen_at is null or r.seen_at < r.replied_at)) as neuf
    from public.reports r where r.id = any(coalesce(p_ids,'{}')::uuid[]) or (ok and r.player_id = p_id)
    order by r.created_at desc limit 30) x), '[]'::jsonb);
end $$;
create or replace function public.my_reports_seen(p_id uuid, p_secret text, p_ids uuid[]) returns void language plpgsql security definer set search_path = public as $$
declare ok boolean := public.joueur_ok(p_id, p_secret);
begin
  update public.reports r set seen_at = now() where r.replied_at is not null and (r.id = any(coalesce(p_ids,'{}')::uuid[]) or (ok and r.player_id = p_id));
end $$;
-- Boîte : changer l'état et écrire au joueur, en une fois.
create or replace function public.inbox_reply(p_key text, p_id uuid, p_status text, p_reply text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.inbox_ok(p_key) then raise exception 'clé refusée' using errcode = '42501'; end if;
  update public.reports r set status = coalesce(p_status, r.status), reply = left(btrim(coalesce(p_reply, r.reply)), 400),
    replied_at = case when coalesce(p_status, r.status) in ('regle','ecarte')
                        and (r.status is distinct from coalesce(p_status, r.status) or r.reply is distinct from left(btrim(coalesce(p_reply, r.reply)), 400)) then now()
                      when coalesce(p_status, r.status) not in ('regle','ecarte') then null else r.replied_at end
  where r.id = p_id;
end $$;
revoke all on function public.my_reports(uuid,text,uuid[]), public.my_reports_seen(uuid,text,uuid[]), public.inbox_reply(text,uuid,text,text) from public;
grant execute on function public.my_reports(uuid,text,uuid[]), public.my_reports_seen(uuid,text,uuid[]), public.inbox_reply(text,uuid,text,text) to anon, authenticated;
