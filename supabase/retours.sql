-- AWE Games : retours des joueurs (bugs, idées de mini-jeux, messages) + captures et vidéos.
-- À exécuter dans SQL Editor. Peut être relancé sans rien effacer.
-- Les joueurs peuvent seulement ENVOYER (submit_report). Lire et trier demande la clé de la boîte (inbox_*),
-- dont seule l'empreinte est écrite ici.
create table if not exists public.reports (
  id         uuid primary key,
  num        bigint generated always as identity,
  kind       text not null check (kind in ('bug','idee','message')),
  game       text not null default '' check (char_length(game) <= 40),
  name       text not null default '' check (char_length(name) <= 40),
  contact    text not null default '' check (char_length(contact) <= 120),
  body       text not null check (char_length(body) between 3 and 4000),
  freq       text not null default '' check (freq in ('','une','parfois','toujours')),
  files      jsonb not null default '[]'::jsonb,   -- fichiers annoncés : [{n,t,s}]
  tech       jsonb not null default '{}'::jsonb,   -- version, téléphone, écran, dernières erreurs
  player_id  uuid,
  status     text not null default 'nouveau' check (status in ('nouveau','encours','regle','ecarte')),
  note       text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists reports_date_idx on public.reports (created_at desc);
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;

-- Envoi d'un retour. Renvoyer deux fois le même id ne crée pas de doublon.
create or replace function public.submit_report(p_id uuid, p_kind text, p_game text, p_name text, p_contact text, p_body text, p_freq text, p_files jsonb, p_tech jsonb, p_player uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.reports where id = p_id) then return; end if;
  if jsonb_typeof(coalesce(p_files,'[]')) <> 'array' or jsonb_array_length(coalesce(p_files,'[]')) > 4
     or char_length(coalesce(p_files,'[]')::text) > 2000 or char_length(coalesce(p_tech,'{}')::text) > 6000 then
    raise exception 'valeurs invalides' using errcode = '22023'; end if;
  -- garde-fous anti-spam : 12 par heure et par joueur, 200 par jour au total
  if (select count(*) from public.reports where player_id = p_player and created_at > now() - interval '1 hour') >= 12
     or (select count(*) from public.reports where created_at > now() - interval '1 day') >= 200 then
    raise exception 'trop de retours' using errcode = 'P0001'; end if;
  insert into public.reports (id, kind, game, name, contact, body, freq, files, tech, player_id)
  values (p_id, p_kind, coalesce(p_game,''), coalesce(p_name,''), coalesce(p_contact,''), p_body, coalesce(p_freq,''), coalesce(p_files,'[]'), coalesce(p_tech,'{}'), p_player)
  on conflict (id) do nothing;
end $$;

-- Captures et vidéos : 50 Mo maximum par fichier. Adresses impossibles à deviner, liste non consultable.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('retours','retours', true, 52428800, array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','video/mp4','video/quicktime','video/webm','video/3gpp','video/x-matroska'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Un fichier n'est accepté que dans le dossier d'un retour envoyé il y a moins de 2 h, 4 fichiers au plus.
create or replace function public.retour_fichier_ok(p_name text)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if p_name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-3]\.[a-z0-9]{2,5}$' then return false; end if;
  return exists (select 1 from public.reports r where r.id = split_part(p_name,'/',1)::uuid and r.created_at > now() - interval '2 hours'
      and split_part(split_part(p_name,'/',2),'.',1)::int < jsonb_array_length(r.files))
    and (select count(*) from storage.objects o where o.bucket_id = 'retours' and o.name like split_part(p_name,'/',1) || '/%') < 4;
end $$;
drop policy if exists "retours envoi" on storage.objects;
create policy "retours envoi" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'retours' and public.retour_fichier_ok(name));

-- Boîte des retours (Clément) : lecture et tri avec la clé.
create or replace function public.inbox_ok(p_key text) returns boolean language sql immutable set search_path = public as $$
  select encode(sha256(convert_to(coalesce(p_key,''),'utf8')),'hex') = '0976c9dd4647381d85be52ce0f913c9aeabed450933eaf01e4100e386030517a' $$;
create or replace function public.inbox_list(p_key text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.inbox_ok(p_key) then raise exception 'clé refusée' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(r) - 'player_id' || jsonb_build_object('media',
      coalesce((select jsonb_agg(o.name order by o.name) from storage.objects o where o.bucket_id = 'retours' and o.name like r.id::text || '/%'), '[]'::jsonb)) order by r.created_at desc)
    from (select * from public.reports order by created_at desc limit 300) r), '[]'::jsonb);
end $$;
create or replace function public.inbox_set(p_key text, p_id uuid, p_status text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.inbox_ok(p_key) then raise exception 'clé refusée' using errcode = '42501'; end if;
  update public.reports set status = coalesce(p_status,status), note = left(coalesce(p_note,note),2000) where id = p_id;
end $$;

revoke all on function public.submit_report(uuid,text,text,text,text,text,text,jsonb,jsonb,uuid), public.retour_fichier_ok(text), public.inbox_ok(text), public.inbox_list(text), public.inbox_set(text,uuid,text,text) from public;
grant execute on function public.submit_report(uuid,text,text,text,text,text,text,jsonb,jsonb,uuid), public.retour_fichier_ok(text), public.inbox_list(text), public.inbox_set(text,uuid,text,text) to anon, authenticated;
