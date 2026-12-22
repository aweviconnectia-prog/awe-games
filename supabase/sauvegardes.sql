-- AWE Games : sauvegarde en ligne des parties avec un code de récupération (v12). À exécuter dans SQL Editor. Relançable sans rien effacer.
-- Le code fait 12 caractères. La base n'en garde que l'empreinte : personne ne peut le relire ici, même Clément.
-- Aucun accès direct aux tables. Les fonctions répondent { "err": … } au lieu d'échouer, pour que les essais ratés soient bien comptés.
create table if not exists public.saves (
  code_hash  text primary key,
  rev        int  not null default 1,          -- monte de 1 à chaque enregistrement : sert à repérer deux téléphones qui avancent en même temps
  device     uuid not null,                    -- dernier téléphone qui a enregistré
  data       jsonb not null,                   -- { v: version du format, k: { clé: texte } }
  meta       jsonb not null default '{}'::jsonb, -- résumé affiché au joueur : étoiles, temps de jeu…
  updated_at timestamptz not null default now(),
  prev_data  jsonb, prev_meta jsonb, prev_at timestamptz, -- version de secours : la veille, ou la partie écartée lors d'un choix
  created_at timestamptz not null default now()
);
create table if not exists public.saves_essais (
  qui  text not null,                          -- empreinte de l'adresse réseau, jamais l'adresse elle-même
  quoi text not null check (quoi in ('rate','cree')),
  le   timestamptz not null default now()
);
create index if not exists saves_essais_idx on public.saves_essais (quoi, le);
alter table public.saves enable row level security;
alter table public.saves_essais enable row level security;
revoke all on public.saves, public.saves_essais from public, anon, authenticated;

create or replace function public.save_hash(p_code text) returns text language sql immutable set search_path = public as $$
  select case when p_code ~ '^[A-HJKMNP-Z2-9]{12}$' then encode(sha256(convert_to('awe-games:' || p_code, 'utf8')), 'hex') end $$;

create or replace function public.save_qui() returns text language plpgsql stable set search_path = public as $$
declare h jsonb;
begin
  h := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  return encode(sha256(convert_to('awe-games:' || coalesce(h->>'cf-connecting-ip', btrim(split_part(h->>'x-forwarded-for', ',', 1)), ''), 'utf8')), 'hex');
end $$;

-- 20 codes faux par heure et par connexion, ensuite on patiente.
create or replace function public.save_bloque() returns boolean language sql stable security definer set search_path = public as $$
  select count(*) >= 20 from public.saves_essais where quoi = 'rate' and qui = public.save_qui() and le > now() - interval '1 hour' $$;
create or replace function public.save_rate() returns jsonb language plpgsql security definer set search_path = public as $$
begin
  delete from public.saves_essais where le < now() - interval '2 days';
  insert into public.saves_essais (qui, quoi) values (public.save_qui(), 'rate');
  return '{"err":"inconnu"}'::jsonb;
end $$;

-- Enregistrer. p_rev = dernière version connue du téléphone (0 = première fois).
-- Si un autre téléphone a enregistré entre-temps, rien n'est écrasé : on répond « conflit », sauf si le joueur a choisi (p_force).
create or replace function public.save_put(p_code text, p_device uuid, p_rev int, p_data jsonb, p_meta jsonb, p_force boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare h text := public.save_hash(p_code); o public.saves; q text := public.save_qui(); n int;
begin
  if h is null or p_device is null or p_rev is null then return '{"err":"code"}'; end if;
  if jsonb_typeof(p_data) is distinct from 'object' or jsonb_typeof(p_data->'v') is distinct from 'number' or jsonb_typeof(p_data->'k') is distinct from 'object'
     or p_data->'k' = '{}'::jsonb or jsonb_typeof(p_meta) is distinct from 'object' or octet_length(p_meta::text) > 2000 then return '{"err":"donnees"}'; end if;
  if octet_length(p_data::text) > 1500000 then return '{"err":"taille"}'; end if;
  if public.save_bloque() then return '{"err":"patiente"}'; end if;
  select * into o from public.saves where code_hash = h for update;
  if not found then
    if p_rev <> 0 then return public.save_rate(); end if; -- effacée depuis un autre téléphone
    if (select count(*) from public.saves_essais where quoi = 'cree' and qui = q and le > now() - interval '1 day') >= 20
       or (select count(*) from public.saves_essais where quoi = 'cree' and le > now() - interval '1 day') >= 1000 then return '{"err":"patiente"}'; end if;
    insert into public.saves (code_hash, device, data, meta) values (h, p_device, p_data, p_meta) on conflict do nothing;
    if not found then return '{"err":"reseau"}'; end if;
    insert into public.saves_essais (qui, quoi) values (q, 'cree');
    return jsonb_build_object('ok', true, 'rev', 1, 'at', now());
  end if;
  -- même téléphone en retard sur lui-même : une réponse s'était perdue en route, ce n'est pas un conflit
  -- (p_force part toujours de la version que le joueur vient de voir, donc p_rev est exact)
  if o.rev <> p_rev and (coalesce(p_force, false) or not (o.device = p_device and o.rev > p_rev)) then
    return jsonb_build_object('err', 'conflit', 'rev', o.rev, 'at', o.updated_at, 'meta', o.meta); end if;
  if coalesce(p_force, false) or o.prev_at is null or o.prev_at < now() - interval '1 day' then
    update public.saves set prev_data = data, prev_meta = meta, prev_at = case when p_force then now() else updated_at end where code_hash = h; end if;
  update public.saves set data = p_data, meta = p_meta, device = p_device, rev = rev + 1, updated_at = now() where code_hash = h returning rev into n;
  return jsonb_build_object('ok', true, 'rev', n, 'at', now());
end $$;

-- Où en est la partie en ligne, sans la télécharger.
create or replace function public.save_head(p_code text) returns jsonb language plpgsql security definer set search_path = public as $$
declare o record;
begin
  if public.save_bloque() then return '{"err":"patiente"}'; end if;
  select rev, device, meta, updated_at into o from public.saves where code_hash = public.save_hash(p_code);
  if not found then return public.save_rate(); end if;
  return jsonb_build_object('ok', true, 'rev', o.rev, 'device', o.device, 'at', o.updated_at, 'meta', o.meta);
end $$;

create or replace function public.save_get(p_code text) returns jsonb language plpgsql security definer set search_path = public as $$
declare o public.saves;
begin
  if public.save_bloque() then return '{"err":"patiente"}'; end if;
  select * into o from public.saves where code_hash = public.save_hash(p_code);
  if not found then return public.save_rate(); end if;
  return jsonb_build_object('ok', true, 'rev', o.rev, 'at', o.updated_at, 'meta', o.meta, 'data', o.data);
end $$;

-- Tout effacer en ligne, version de secours comprise.
create or replace function public.save_delete(p_code text) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if public.save_bloque() then return '{"err":"patiente"}'; end if;
  delete from public.saves where code_hash = public.save_hash(p_code);
  if not found then return public.save_rate(); end if;
  return '{"ok":true}';
end $$;

revoke all on function public.save_hash(text), public.save_qui(), public.save_bloque(), public.save_rate(),
  public.save_put(text,uuid,int,jsonb,jsonb,boolean), public.save_head(text), public.save_get(text), public.save_delete(text) from public, anon, authenticated;
grant execute on function public.save_put(text,uuid,int,jsonb,jsonb,boolean), public.save_head(text), public.save_get(text), public.save_delete(text) to anon, authenticated;
