-- AWE Games : « Pas net » (nom technique : contretype). À exécuter dans SQL Editor. Relançable sans rien effacer.
-- La base distribue les rôles, compte les votes et décide des victoires. Aucune table n'est lisible directement :
-- chaque téléphone n'obtient que SA vue, avec son jeton (ct_voir). Le temps réel n'envoie qu'un signal « ça a changé ».
-- Tests : tests/contretype.sh

create table if not exists public.ct_paires (           -- banque : ids seulement, les images sont dans contretype/
  id text primary key check (id ~ '^[a-z][0-9]{2,4}$'),
  niveau text not null check (niveau in ('facile','moyen','dur')),
  theme text not null default '', actif boolean not null default true
);
alter table public.ct_paires add column if not exists proches text[] not null default '{}'; -- voisines d'ambiance : supabase/contretype_proches.sql
create table if not exists public.ct_salles (
  code text primary key check (code ~ '^[A-HJKMNP-Z2-9]{5}$'),
  hote int not null default 1,
  phase text not null default 'salon',
  fin timestamptz,                                      -- heure de fin de la phase, fixée ici pour tous les téléphones
  seq int not null default 1,                           -- monte à chaque changement
  partie int not null default 0, manche int not null default 0, etape int not null default 0,
  reglages jsonb not null default '{}'::jsonb,
  paire text, commune text check (commune in ('a','b')), jouees text[] not null default '{}',
  ordre int[] not null default '{}',                    -- ordre de parole ; etape = rang de celui qui parle
  duel int[] not null default '{}',                     -- ex æquo du second vote
  choix text[] not null default '{}', pioche text,      -- dernière chance du Blanc
  bilan jsonb not null default '{}'::jsonb,             -- élimination en cours : visible par tous
  fuite jsonb, resultat jsonb, avis jsonb,
  cree timestamptz not null default now(), vue timestamptz not null default now()
);
create table if not exists public.ct_joueurs (
  code text not null references public.ct_salles(code) on delete cascade,
  num int not null, jeton text not null,                -- empreinte du jeton, jamais le jeton
  nom text not null, avatar int not null default 0,
  portrait text, portrait_le timestamptz,
  arrive timestamptz not null default clock_timestamp(), vu timestamptz not null default clock_timestamp(),
  tutos text[] not null default '{}',
  dedans boolean not null default false,                -- joue la partie en cours (sinon : attend la suivante)
  parti boolean not null default false,
  vivant boolean not null default false, role text check (role in ('original','copie','blanc')), montre boolean not null default false,
  pret boolean not null default false, points int not null default 0,
  primary key (code, num), unique (code, jeton)
);
create table if not exists public.ct_votes (
  code text not null references public.ct_salles(code) on delete cascade,
  partie int not null, manche int not null, tour int not null, de int not null, pour int not null,
  primary key (code, partie, manche, tour, de)
);
create table if not exists public.ct_dossiers (
  code text not null references public.ct_salles(code) on delete cascade,
  partie int not null, manche int not null, porteur int not null, vrai boolean not null, suspects int[] not null,
  primary key (code, partie, manche, porteur)
);
create table if not exists public.ct_messages (
  code text not null references public.ct_salles(code) on delete cascade,
  partie int not null, manche int not null, de int not null, vers int not null, phrase text not null, sujet int,
  auto boolean not null default false, invite boolean not null default false, -- invite : c'est à celle-ci que le joueur répond
  reponse boolean, primary key (code, partie, manche, de)
);
create table if not exists public.ct_pactes (
  code text not null references public.ct_salles(code) on delete cascade,
  partie int not null, a int not null, b int not null, manche int not null, rompu int, rompu_manche int,
  primary key (code, partie, a, b)
);
create table if not exists public.ct_essais (qui text not null, quoi text not null check (quoi in ('rate','cree')), le timestamptz not null default now());
create index if not exists ct_essais_idx on public.ct_essais (quoi, le);
do $$ declare t text; begin
  foreach t in array array['ct_paires','ct_salles','ct_joueurs','ct_votes','ct_dossiers','ct_messages','ct_pactes','ct_essais'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop; end $$;

-- ═══════════ RÉGLAGES DE JEU : tout se change ici, rien d'autre à toucher ═══════════
create or replace function public.ct_config() returns jsonb language sql immutable set search_path = public as $$ select '{
  "min": 4, "max": 10, "min_corse": 5,
  "bareme": {"4":[1,0,0], "5":[1,1,1], "6":[1,1,1], "7":[1,1,1], "8":[2,1,2], "9":[2,1,2], "10":[2,1,2]},
  "points": 3, "points_blanc": 3, "points_pacte": 1, "part_dossier": 0.5,
  "messes": {"petit":[2], "grand":[2,4], "grand_des": 8},
  "durees": {"tuto_classique":44, "tuto_corse":27, "photo":45, "dossier":30, "parole":60, "messes":30, "reponse":20, "fuite":9,
             "vote":45, "duel":30, "sursis":5, "elimination":11, "chance":20, "verdict":7},
  "absent": 60, "hote_absent": 45
}'::jsonb $$; -- bareme : joueurs → [Copies, Blanc, pactes maximum]

-- ═══════════ outils ═══════════
create or replace function public.ct_hash(p text) returns text language sql immutable set search_path = public as $$
  select encode(sha256(convert_to('contretype:' || coalesce(p,''), 'utf8')), 'hex') $$;
create or replace function public.ct_duree(p text) returns numeric language sql immutable set search_path = public as $$
  select (public.ct_config()->'durees'->>p)::numeric $$;
create or replace function public.ct_qui() returns text language plpgsql stable set search_path = public as $$
declare h jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
begin return public.ct_hash(coalesce(h->>'cf-connecting-ip', btrim(split_part(h->>'x-forwarded-for', ',', 1)), '')); end $$;
create or replace function public.ct_trop(p_quoi text, p_max int) returns boolean language sql stable set search_path = public as $$
  select count(*) >= p_max from public.ct_essais where quoi = p_quoi and qui = public.ct_qui() and le > now() - interval '1 hour' $$;

-- Ménage : selfies effacés au plus tard 6 h après l'envoi, salle abandonnée supprimée entière (tout part en cascade).
create or replace function public.ct_menage() returns void language plpgsql security definer set search_path = public as $$
begin
  update public.ct_joueurs set portrait = null, portrait_le = null where portrait_le < now() - interval '6 hours';
  delete from public.ct_salles where vue < now() - interval '30 minutes' or cree < now() - interval '24 hours';
  delete from public.ct_essais where le < now() - interval '1 day';
end $$;

create or replace function public.ct_phase(p_code text, p_phase text, p_duree numeric default null) returns void language plpgsql set search_path = public as $$
begin
  update public.ct_salles set phase = p_phase, fin = clock_timestamp() + make_interval(secs => p_duree), seq = seq + 1 where code = p_code;
  update public.ct_joueurs set pret = false where code = p_code and pret;
end $$;

-- ═══════════ distribution ═══════════
create or replace function public.ct_distribue(p_code text) returns boolean language plpgsql set search_path = public as $$
declare s public.ct_salles; n int; b jsonb; tuto text; v_paire text; v_niv text;
begin
  select * into s from public.ct_salles where code = p_code;
  delete from public.ct_joueurs where code = p_code and parti;
  select count(*) into n from public.ct_joueurs where code = p_code;
  if n < (public.ct_config()->>case when s.reglages->>'mode' = 'corse' then 'min_corse' else 'min' end)::int then return false; end if;
  b := public.ct_config()->'bareme'->(n::text); v_niv := s.reglages->>'niveau';
  -- une paire déjà jouée par le groupe ne revient qu'une fois le stock épuisé
  select id into v_paire from public.ct_paires where actif and (v_niv = 'melange' or niveau = v_niv) and id <> all(s.jouees) order by random() limit 1;
  if v_paire is null then
    update public.ct_salles set jouees = array(select x from unnest(jouees) x where not exists (select 1 from public.ct_paires p where p.id = x and (v_niv = 'melange' or p.niveau = v_niv))) where code = p_code;
    select id into v_paire from public.ct_paires where actif and (v_niv = 'melange' or niveau = v_niv) order by (id = s.jouees[cardinality(s.jouees)]), random() limit 1;
  end if;
  if v_paire is null then select id into v_paire from public.ct_paires where actif order by random() limit 1; end if;
  if v_paire is null then return false; end if;
  update public.ct_salles set partie = partie + 1, manche = 0, etape = 0, paire = v_paire, commune = case when random() < .5 then 'a' else 'b' end,
    jouees = jouees || v_paire, ordre = '{}', duel = '{}', choix = '{}', pioche = null, bilan = '{}', fuite = null, resultat = null where code = p_code;
  with m as (select num, row_number() over (order by random()) r from public.ct_joueurs where code = p_code)
  update public.ct_joueurs j set dedans = true, vivant = true, montre = false, pret = false,
    role = case when m.r <= (b->>0)::int then 'copie' when m.r <= (b->>0)::int + (b->>1)::int then 'blanc' else 'original' end
    from m where j.code = p_code and j.num = m.num;
  tuto := s.reglages->>'mode';
  -- le tuto passe si au moins un joueur ne l'a jamais vu
  if tuto = 'corse' and exists (select 1 from public.ct_joueurs where code = p_code and not 'classique' = any(tutos)) then tuto := 'classique'; end if;
  if exists (select 1 from public.ct_joueurs where code = p_code and not tuto = any(tutos)) then
    update public.ct_salles set bilan = jsonb_build_object('tuto', tuto) where code = p_code;
    perform public.ct_phase(p_code, 'tuto', public.ct_duree('tuto_' || tuto));
  else perform public.ct_phase(p_code, 'photo', public.ct_duree('photo')); end if;
  return true;
end $$;

create or replace function public.ct_parole(p_code text) returns void language plpgsql set search_path = public as $$
begin perform public.ct_phase(p_code, 'parole', public.ct_duree('parole')); end $$;

-- Nouvelle manche : ordre de parole (jamais le Blanc en premier), puis dossiers en mode corsé.
create or replace function public.ct_manche(p_code text) returns void language plpgsql set search_path = public as $$
declare s public.ct_salles; v_ordre int[]; viv int[]; cop int[]; autres int[]; k int; por int[]; v_copie int;
begin
  update public.ct_salles set manche = manche + 1, etape = 1, duel = '{}', bilan = '{}', fuite = null where code = p_code returning * into s;
  select array_agg(num order by random()) into v_ordre from public.ct_joueurs where code = p_code and vivant;
  if (select role from public.ct_joueurs where code = p_code and num = v_ordre[1]) = 'blanc' then
    k := 2 + floor(random() * (cardinality(v_ordre) - 1))::int; -- on l'échange avec un autre, au hasard
    v_ordre := array(select case i when 1 then v_ordre[k] when k then v_ordre[1] else v_ordre[i] end from generate_subscripts(v_ordre, 1) i order by i);
  end if;
  update public.ct_salles set ordre = v_ordre where code = p_code;
  if s.reglages->>'mode' = 'corse' then
    select array_agg(num order by random()), array_agg(num order by random()) filter (where role = 'copie'), array_agg(num order by random()) filter (where role <> 'copie')
      into viv, cop, autres from public.ct_joueurs where code = p_code and vivant;
    if cop is not null then
      k := least(greatest(2, round(cardinality(viv) * (public.ct_config()->>'part_dossier')::numeric)::int), cardinality(autres));
      por := viv[1:2]; v_copie := cop[1];
      insert into public.ct_dossiers values
        (p_code, s.partie, s.manche, por[1], true,  array(select x from unnest(autres[1:k-1] || v_copie) x order by random())),
        (p_code, s.partie, s.manche, por[2], false, array(select x from (select x from unnest(autres) x order by random() limit k) q order by random()));
      perform public.ct_phase(p_code, 'dossier', public.ct_duree('dossier')); return;
    end if;
  end if;
  perform public.ct_parole(p_code);
end $$;

create or replace function public.ct_debat(p_code text) returns void language plpgsql set search_path = public as $$
begin perform public.ct_phase(p_code, 'debat', (select (reglages->>'debat')::numeric from public.ct_salles where code = p_code)); end $$;
create or replace function public.ct_apres_parole(p_code text) returns void language plpgsql set search_path = public as $$
declare s public.ct_salles; n int; m jsonb := public.ct_config()->'messes';
begin
  select * into s from public.ct_salles where code = p_code; select count(*) into n from public.ct_joueurs where code = p_code and dedans;
  if s.reglages->>'mode' = 'corse' and (s.reglages->>'messes')::boolean
     and (m->(case when n >= (m->>'grand_des')::int then 'grand' else 'petit' end)) @> to_jsonb(s.manche)
     and (select count(*) from public.ct_joueurs where code = p_code and vivant) >= 3
  then perform public.ct_phase(p_code, 'messes', public.ct_duree('messes')); else perform public.ct_debat(p_code); end if;
end $$;

-- ═══════════ fin de partie ═══════════
create or replace function public.ct_termine(p_code text, p_gagnant text) returns void language plpgsql set search_path = public as $$
declare s public.ct_salles; c jsonb := public.ct_config(); g jsonb;
begin
  select * into s from public.ct_salles where code = p_code;
  select jsonb_object_agg(num, pts) into g from (
    select j.num, case when p_gagnant = 'blanc' then case when j.role = 'blanc' then (c->>'points_blanc')::int else 0 end
                       when (p_gagnant = 'originaux') = (j.role = 'original') then (c->>'points')::int else 0 end
      + (c->>'points_pacte')::int * (select count(*)::int from public.ct_pactes p join public.ct_joueurs x on x.code = p.code and x.num = case when p.a = j.num then p.b else p.a end
          where p.code = p_code and p.partie = s.partie and p.rompu is null and j.num in (p.a, p.b) and j.vivant and x.vivant) as pts
    from public.ct_joueurs j where j.code = p_code and j.dedans and not j.parti) q;
  update public.ct_joueurs set points = points + (g->>(num::text))::int where code = p_code and g ? num::text;
  update public.ct_salles set resultat = jsonb_build_object('gagnant', p_gagnant, 'gains', g) where code = p_code;
  perform public.ct_phase(p_code, 'fin');
end $$;
create or replace function public.ct_gagnant(p_code text) returns text language sql stable set search_path = public as $$
  select case when count(*) filter (where role <> 'original') = 0 then 'originaux' when count(*) filter (where role = 'original') <= 1 then 'infiltres' end
  from public.ct_joueurs where code = p_code and vivant $$;
create or replace function public.ct_continue(p_code text) returns void language plpgsql set search_path = public as $$
declare g text := public.ct_gagnant(p_code);
begin if g is null then perform public.ct_manche(p_code); else perform public.ct_termine(p_code, g); end if; end $$;

-- ═══════════ dépouillement ═══════════
create or replace function public.ct_depouille(p_code text) returns void language plpgsql set search_path = public as $$
declare s public.ct_salles; t int; tetes int[]; elu int; voix jsonb; tra jsonb; tirage boolean := false; v_role text; v_max int; p record;
begin
  select * into s from public.ct_salles where code = p_code; t := case when s.phase = 'duel' then 2 else 1 end;
  -- voter contre son allié casse le pacte, et toute la table l'apprend
  for p in select v.de, v.pour from public.ct_votes v join public.ct_pactes q on q.code = v.code and q.partie = v.partie and q.rompu is null
           and ((q.a = v.de and q.b = v.pour) or (q.b = v.de and q.a = v.pour)) where v.code = p_code and v.partie = s.partie and v.manche = s.manche and v.tour = t order by v.de loop
    update public.ct_pactes set rompu = coalesce(rompu, p.de), rompu_manche = s.manche where code = p_code and partie = s.partie and a = least(p.de,p.pour) and b = greatest(p.de,p.pour);
    s.bilan := jsonb_set(s.bilan, '{trahisons}', coalesce(s.bilan->'trahisons','[]') || jsonb_build_object('de', p.de, 'pour', p.pour));
  end loop;
  tra := coalesce(s.bilan->'trahisons','[]');
  with c as (select j.num, count(v.de)::int n from public.ct_joueurs j left join public.ct_votes v on v.code = j.code and v.partie = s.partie and v.manche = s.manche and v.tour = t and v.pour = j.num
             where j.code = p_code and j.vivant and (t = 1 or j.num = any(s.duel)) group by j.num)
  select max(n), jsonb_object_agg(num, n) into v_max, voix from c;
  select array_agg(k::int order by k::int) into tetes from jsonb_each_text(voix) e(k, v) where v::int = v_max;
  if cardinality(tetes) > 1 and t = 1 then
    update public.ct_salles set duel = tetes, bilan = jsonb_build_object('trahisons', tra, 'voix', voix) where code = p_code;
    perform public.ct_phase(p_code, 'duel', public.ct_duree('duel')); return;
  end if;
  if cardinality(tetes) > 1 then tirage := true; end if;
  elu := tetes[1 + floor(random() * cardinality(tetes))::int];
  update public.ct_joueurs set vivant = false, montre = true where code = p_code and num = elu returning role into v_role;
  update public.ct_salles set duel = '{}', bilan = jsonb_build_object('grille', elu, 'role', v_role, 'voix', voix, 'tirage', tirage, 'trahisons', tra) where code = p_code;
  perform public.ct_phase(p_code, 'elimination', public.ct_duree('elimination'));
end $$;

-- ═══════════ le temps passe : une seule étape à la fois, sous verrou de la salle ═══════════
create or replace function public.ct_avance(p_code text) returns void language plpgsql set search_path = public as $$
declare s public.ct_salles; fini boolean; tous boolean; i int := 0; x record; n int; c int;
begin
  loop
    i := i + 1; exit when i > 12;
    select * into s from public.ct_salles where code = p_code;
    exit when s.phase in ('salon','fin');
    fini := s.fin is not null and s.fin <= clock_timestamp();
    select bool_and(pret) into tous from public.ct_joueurs where code = p_code and dedans and not parti and (vivant or s.phase = 'tuto');
    if s.phase = 'tuto' then exit when not (fini or tous);
      update public.ct_joueurs set tutos = array_append(tutos, s.bilan->>'tuto') where code = p_code and dedans and not (s.bilan->>'tuto') = any(tutos);
      if s.reglages->>'mode' = 'corse' and s.bilan->>'tuto' = 'classique' and exists (select 1 from public.ct_joueurs where code = p_code and dedans and not 'corse' = any(tutos)) then
        update public.ct_salles set bilan = '{"tuto":"corse"}' where code = p_code; perform public.ct_phase(p_code, 'tuto', public.ct_duree('tuto_corse'));
      else update public.ct_salles set bilan = '{}' where code = p_code; perform public.ct_phase(p_code, 'photo', public.ct_duree('photo')); end if;
    elsif s.phase = 'photo' then exit when not (fini or tous); perform public.ct_manche(p_code);
    elsif s.phase = 'dossier' then exit when not (fini or tous); perform public.ct_parole(p_code);
    elsif s.phase = 'parole' then
      if exists (select 1 from public.ct_joueurs where code = p_code and num = s.ordre[s.etape] and vivant) then exit when not fini; end if;
      if s.etape >= cardinality(s.ordre) then perform public.ct_apres_parole(p_code);
      else update public.ct_salles set etape = etape + 1 where code = p_code; perform public.ct_parole(p_code); end if;
    elsif s.phase = 'messes' then
      exit when not fini and exists (select 1 from public.ct_joueurs j where code = p_code and vivant and not exists (select 1 from public.ct_messages m where m.code = p_code and m.partie = s.partie and m.manche = s.manche and m.de = j.num));
      -- sans action : la phrase neutre, à un joueur au hasard
      insert into public.ct_messages (code, partie, manche, de, vers, phrase, auto)
        select p_code, s.partie, s.manche, j.num, (select v.num from public.ct_joueurs v where v.code = p_code and v.vivant and v.num <> j.num order by random(), j.num limit 1), 'oeil', true
        from public.ct_joueurs j where j.code = p_code and j.vivant on conflict do nothing;
      -- plusieurs invitations pour un même joueur : une seule, au hasard, attend sa réponse
      update public.ct_messages m set invite = true from (select distinct on (vers) vers, de from public.ct_messages q where q.code = p_code and q.partie = s.partie and q.manche = s.manche and q.phrase = 'allie'
          and not exists (select 1 from public.ct_pactes p where p.code = p_code and p.partie = s.partie and p.rompu is null and (q.vers in (p.a,p.b) or q.de in (p.a,p.b))) order by vers, random()) u
        where m.code = p_code and m.partie = s.partie and m.manche = s.manche and m.de = u.de and m.vers = u.vers;
      perform public.ct_phase(p_code, 'reponse', public.ct_duree('reponse'));
    elsif s.phase = 'reponse' then exit when not (fini or tous);
      -- les pactes se nouent tous ici, au hasard s'il y en a trop : la vitesse de réponse ne dit rien
      select (public.ct_config()->'bareme'->(count(*)::text)->>2)::int into n from public.ct_joueurs where code = p_code and dedans;
      for x in select least(de,vers) a, greatest(de,vers) b from public.ct_messages where code = p_code and partie = s.partie and manche = s.manche and invite and reponse group by 1, 2 order by random() loop
        select count(*) into c from public.ct_pactes where code = p_code and partie = s.partie;
        exit when c >= coalesce(n, 1);
        continue when exists (select 1 from public.ct_pactes where code = p_code and partie = s.partie and (x.a in (a,b) or x.b in (a,b)))
          or (select count(*) from public.ct_joueurs where code = p_code and vivant and num in (x.a,x.b)) < 2;
        insert into public.ct_pactes (code, partie, a, b, manche) values (p_code, s.partie, x.a, x.b, s.manche);
      end loop;
      update public.ct_salles set fuite = (select jsonb_build_object('phrase', phrase, 'sujet', sujet) from public.ct_messages where code = p_code and partie = s.partie and manche = s.manche order by (phrase = 'oeil'), random() limit 1) where code = p_code;
      perform public.ct_phase(p_code, 'fuite', public.ct_duree('fuite'));
    elsif s.phase = 'fuite' then exit when not fini; perform public.ct_debat(p_code);
    elsif s.phase = 'debat' then exit when not fini; perform public.ct_phase(p_code, 'vote', public.ct_duree('vote'));
    elsif s.phase in ('vote','duel') then exit when not fini; perform public.ct_depouille(p_code);
    elsif s.phase = 'elimination' then exit when not fini;
      if s.bilan->>'role' = 'blanc' then
        -- 3 paires entières : la bonne photo ne se repère pas à sa jumelle, et une Copie encore en jeu ne découvre rien
        update public.ct_salles set pioche = null, choix = array(select z2.id || cote.l from (select id from (select s.paire id union all (select q.id from public.ct_paires q, public.ct_paires o where o.id = s.paire and q.actif and q.id <> s.paire order by q.id = any(o.proches) desc, q.theme = o.theme desc, random() limit 2)) z) z2, unnest(array['a','b']) cote(l) order by random()) where code = p_code;
        perform public.ct_phase(p_code, 'chance', public.ct_duree('chance'));
      else perform public.ct_continue(p_code); end if;
    elsif s.phase = 'chance' then exit when not fini and s.pioche is null;
      if s.pioche = s.paire || s.commune then perform public.ct_termine(p_code, 'blanc');
      else perform public.ct_phase(p_code, 'verdict', public.ct_duree('verdict')); end if;
    elsif s.phase = 'verdict' then exit when not fini; perform public.ct_continue(p_code);
    else exit; end if;
  end loop;
end $$;

-- Un joueur s'en va. Rôle spécial encore en jeu : la partie s'annule et on redistribue.
create or replace function public.ct_retire(p_code text, p_num int) returns void language plpgsql set search_path = public as $$
declare s public.ct_salles; j public.ct_joueurs; g text; v_hote int;
begin
  select * into s from public.ct_salles where code = p_code; select * into j from public.ct_joueurs where code = p_code and num = p_num;
  if j.num is null or j.parti then return; end if;
  if s.phase = 'salon' or not j.dedans then delete from public.ct_joueurs where code = p_code and num = p_num;
  else update public.ct_joueurs set parti = true, vivant = false, portrait = null, portrait_le = null, jeton = 'parti-' || p_num where code = p_code and num = p_num; end if;
  if not exists (select 1 from public.ct_joueurs where code = p_code and not parti) then delete from public.ct_salles where code = p_code; return; end if; -- salle vide : tout est effacé
  if s.hote = p_num then select num into v_hote from public.ct_joueurs where code = p_code and not parti order by (vu > clock_timestamp() - interval '20 seconds') desc, arrive, num limit 1; end if;
  update public.ct_salles set seq = seq + 1, hote = coalesce(v_hote, hote), avis = jsonb_build_object('quoi', 'parti', 'nom', j.nom, 'n', seq + 1) where code = p_code;
  if s.phase in ('salon','fin') or not j.dedans or not j.vivant then return; end if;
  if j.role <> 'original' then
    update public.ct_salles set avis = jsonb_build_object('quoi', 'redistribue', 'nom', j.nom, 'n', seq) where code = p_code;
    if not public.ct_distribue(p_code) then perform public.ct_salon(p_code); update public.ct_salles set avis = jsonb_build_object('quoi', 'trop_peu', 'nom', j.nom, 'n', seq) where code = p_code; end if;
    return;
  end if;
  delete from public.ct_votes where code = p_code and partie = s.partie and manche = s.manche and (pour = p_num or de = p_num);
  delete from public.ct_messages where code = p_code and partie = s.partie and manche = s.manche and (vers = p_num or de = p_num) and s.phase = 'messes';
  if s.phase in ('elimination','chance','verdict') then return; end if; -- la victoire se vérifie juste après
  g := public.ct_gagnant(p_code); if g is not null then perform public.ct_termine(p_code, g); return; end if;
  if s.phase = 'duel' and p_num = any(s.duel) then
    update public.ct_salles set duel = array_remove(duel, p_num) where code = p_code returning * into s;
    if cardinality(s.duel) < 2 then update public.ct_salles set duel = array(select num from public.ct_joueurs where code = p_code and vivant) where code = p_code; end if;
  end if;
end $$;

create or replace function public.ct_salon(p_code text) returns void language plpgsql set search_path = public as $$
begin
  delete from public.ct_joueurs where code = p_code and parti;
  update public.ct_joueurs set dedans = false, vivant = false, role = null, montre = false where code = p_code;
  update public.ct_salles set paire = null, commune = null, ordre = '{}', duel = '{}', choix = '{}', pioche = null, bilan = '{}', fuite = null, resultat = null, manche = 0 where code = p_code;
  perform public.ct_phase(p_code, 'salon');
end $$;

-- ═══════════ LA VUE : seul endroit d'où sort l'état. Rien de secret n'y entre sans être à moi, montré à tous, ou en fin de partie. ═══════════
create or replace function public.ct_vue(p_code text, p_num int) returns jsonb language plpgsql stable set search_path = public as $$
declare s public.ct_salles; m public.ct_joueurs; v jsonb; al int; f boolean; me jsonb; t int;
begin
  select * into s from public.ct_salles where code = p_code; select * into m from public.ct_joueurs where code = p_code and num = p_num;
  f := s.phase = 'fin'; t := case when s.phase = 'duel' then 2 else 1 end;
  v := jsonb_build_object('ok', true, 'code', s.code, 'seq', s.seq, 'heure', (extract(epoch from clock_timestamp()) * 1000)::bigint, 'fin', (extract(epoch from s.fin) * 1000)::bigint,
    'phase', s.phase, 'partie', s.partie, 'manche', s.manche, 'etape', s.etape, 'cle', s.partie || '.' || s.manche || '.' || s.phase || '.' || s.etape, 'hote', s.hote, 'reglages', s.reglages, 'avis', s.avis,
    'joueurs', (select jsonb_agg(jsonb_build_object('n', num, 'nom', nom, 'av', avatar, 'ph', (extract(epoch from portrait_le) * 1000)::bigint, 'dedans', dedans, 'vivant', vivant, 'parti', parti,
        'la', vu > clock_timestamp() - interval '20 seconds', 'absent', extract(epoch from clock_timestamp() - vu)::int >= (public.ct_config()->>'absent')::int, 'pts', points,
        'role', case when montre or (f and dedans) then role end) order by arrive, num) from public.ct_joueurs where code = p_code),
    'moi', p_num);
  if s.phase = 'salon' then return v; end if;
  v := v || jsonb_build_object('compo', (select jsonb_build_object('copie', count(*) filter (where role = 'copie'), 'blanc', count(*) filter (where role = 'blanc')) from public.ct_joueurs where code = p_code and dedans),
    'ordre', to_jsonb(s.ordre), 'bilan', case when s.phase in ('tuto','duel','elimination','chance','verdict') then s.bilan else '{}'::jsonb end);
  if s.phase = 'duel' then v := v || jsonb_build_object('duel', to_jsonb(s.duel)); end if;
  if s.phase in ('photo','tuto','dossier','reponse') then v := v || jsonb_build_object('prets', (select count(*) from public.ct_joueurs where code = p_code and pret and not parti)); end if;
  if s.phase in ('vote','duel') then v := v || jsonb_build_object('votants', (select count(*) from public.ct_votes where code = p_code and partie = s.partie and manche = s.manche and tour = t)); end if;
  if s.phase = 'messes' then v := v || jsonb_build_object('prets', (select count(*) from public.ct_messages where code = p_code and partie = s.partie and manche = s.manche)); end if;
  if s.phase in ('fuite','debat','vote','duel') and s.fuite is not null then v := v || jsonb_build_object('fuite', s.fuite); end if;
  -- les 6 photos ne partent que vers le Blanc grillé : montrées aux autres, elles révéleraient à la Copie qu'elle n'a pas la bonne
  if s.phase in ('chance','verdict') then v := v || jsonb_build_object('choix', case when s.phase = 'chance' and s.bilan->>'grille' = p_num::text then to_jsonb(s.choix) else '[]'::jsonb end); end if;
  if s.reglages->>'mode' = 'corse' and s.phase not in ('photo','tuto') then v := v || jsonb_build_object('circule', exists (select 1 from public.ct_dossiers where code = p_code and partie = s.partie and manche = s.manche)); end if;
  if m.dedans and not f then
    me := jsonb_build_object('pret', m.pret, 'vivant', m.vivant, 'image', case m.role when 'blanc' then null when 'copie' then s.paire || case s.commune when 'a' then 'b' else 'a' end else s.paire || s.commune end);
    if s.phase = 'tuto' then me := me - 'image'; end if;
    if s.phase in ('vote','duel') then me := me || jsonb_build_object('vote', (select pour from public.ct_votes where code = p_code and partie = s.partie and manche = s.manche and tour = t and de = p_num)); end if;
    if s.phase in ('chance','verdict') and m.role = 'blanc' and s.bilan->>'grille' = p_num::text then me := me || jsonb_build_object('pioche', s.pioche); end if;
    if s.reglages->>'mode' = 'corse' then
      select case when a = p_num then b else a end into al from public.ct_pactes where code = p_code and partie = s.partie and p_num in (a,b) and rompu is null;
      me := me || jsonb_build_object('allie', al,
        'dossiers', coalesce((select jsonb_agg(jsonb_build_object('m', manche, 'de', porteur, 's', to_jsonb(suspects)) order by manche, porteur <> p_num) from public.ct_dossiers where code = p_code and partie = s.partie and (porteur = p_num or porteur = al)), '[]'),
        'envoi', (select jsonb_build_object('vers', vers, 'phrase', phrase, 'sujet', sujet) from public.ct_messages where code = p_code and partie = s.partie and manche = s.manche and de = p_num),
        'recus', case when s.phase = 'messes' then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('de', de, 'phrase', phrase, 'sujet', sujet, 'invite', invite) order by invite desc, de) from public.ct_messages where code = p_code and partie = s.partie and manche = s.manche and vers = p_num), '[]') end);
    end if;
    v := v || jsonb_build_object('prive', me);
  end if;
  if f then v := v || jsonb_build_object('resultat', s.resultat || jsonb_build_object('commune', s.paire || s.commune, 'copie', s.paire || case s.commune when 'a' then 'b' else 'a' end,
    'dossiers', coalesce((select jsonb_agg(jsonb_build_object('m', manche, 'de', porteur, 'vrai', vrai, 's', to_jsonb(suspects)) order by manche, vrai desc) from public.ct_dossiers where code = p_code and partie = s.partie), '[]'),
    'pactes', coalesce((select jsonb_agg(jsonb_build_object('a', a, 'b', b, 'm', manche, 'rompu', rompu, 'rm', rompu_manche) order by manche) from public.ct_pactes where code = p_code and partie = s.partie), '[]'))); end if;
  return v;
end $$;

-- ═══════════ portes d'entrée ═══════════
create or replace function public.ct_nom(p text) returns text language sql immutable set search_path = public as $$
  select left(btrim(regexp_replace(regexp_replace(coalesce(p,''), '[<>&"[:cntrl:]]', '', 'g'), '\s+', ' ', 'g')), 12) $$;
create or replace function public.ct_portrait_ok(p text) returns boolean language sql immutable set search_path = public as $$
  select p is null or (length(p) <= 35000 and p ~ '^data:image/(jpeg|webp);base64,[A-Za-z0-9+/]+=*$') $$;
create or replace function public.ct_regle(p_avant jsonb, p jsonb) returns jsonb language sql immutable set search_path = public as $$
  select jsonb_build_object(
    'mode', case when p->>'mode' in ('classique','corse') then p->>'mode' else coalesce(p_avant->>'mode','classique') end,
    'niveau', case when p->>'niveau' in ('facile','moyen','dur','melange') then p->>'niveau' else coalesce(p_avant->>'niveau','melange') end,
    'debat', case when p->>'debat' in ('30','60','90','120','180') then (p->>'debat')::int else coalesce((p_avant->>'debat')::int, 60) end,
    'messes', case when p->>'messes' in ('true','false') then (p->>'messes')::boolean else coalesce((p_avant->>'messes')::boolean, true) end) $$;

create or replace function public.ct_entre(p_code text, p_jeton text, p_nom text, p_avatar int, p_portrait text, p_tutos text[]) returns int language plpgsql set search_path = public as $$
declare v_num int;
begin
  select coalesce(max(num), 0) + 1 into v_num from public.ct_joueurs where code = p_code;
  insert into public.ct_joueurs (code, num, jeton, nom, avatar, portrait, portrait_le, tutos)
    values (p_code, v_num, public.ct_hash(p_jeton), public.ct_nom(p_nom), coalesce(p_avatar,0), p_portrait, case when p_portrait is not null then clock_timestamp() end,
            array(select x from unnest(coalesce(p_tutos,'{}')) x where x in ('classique','corse')));
  return v_num;
end $$;

create or replace function public.ct_creer(p_jeton text, p_nom text, p_avatar int, p_portrait text, p_tutos text[], p_reglages jsonb default '{}') returns jsonb language plpgsql security definer set search_path = public as $$
declare v_code text; a text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; n int;
begin
  if length(coalesce(p_jeton,'')) < 32 or public.ct_nom(p_nom) = '' then return '{"err":"nom"}'; end if;
  if not public.ct_portrait_ok(p_portrait) then return '{"err":"portrait"}'; end if;
  perform public.ct_menage();
  -- réponse perdue en route : le même jeton retrouve sa salle au lieu d'en ouvrir une autre
  select code, num into v_code, n from public.ct_joueurs where jeton = public.ct_hash(p_jeton);
  if found then return public.ct_vue(v_code, n); end if;
  if public.ct_trop('cree', 40) then return '{"err":"patiente"}'; end if;
  insert into public.ct_essais (qui, quoi) values (public.ct_qui(), 'cree');
  loop
    select string_agg(substr(a, 1 + floor(random() * 31)::int, 1), '') into v_code from generate_series(1, 5);
    insert into public.ct_salles (code, reglages) values (v_code, public.ct_regle('{}', coalesce(p_reglages, '{}'))) on conflict do nothing;
    exit when found;
  end loop;
  n := public.ct_entre(v_code, p_jeton, p_nom, p_avatar, p_portrait, p_tutos);
  return public.ct_vue(v_code, n);
end $$;

create or replace function public.ct_rejoindre(p_code text, p_jeton text, p_nom text, p_avatar int, p_portrait text, p_tutos text[]) returns jsonb language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if length(coalesce(p_jeton,'')) < 32 or public.ct_nom(p_nom) = '' then return '{"err":"nom"}'; end if;
  if not public.ct_portrait_ok(p_portrait) then return '{"err":"portrait"}'; end if;
  if public.ct_trop('rate', 40) then return '{"err":"patiente"}'; end if;
  perform public.ct_menage();
  perform 1 from public.ct_salles where code = p_code for update;
  if not found then insert into public.ct_essais (qui, quoi) values (public.ct_qui(), 'rate'); return '{"err":"inconnu"}'; end if;
  select num into n from public.ct_joueurs where code = p_code and jeton = public.ct_hash(p_jeton);
  if n is null then
    if (select count(*) from public.ct_joueurs where code = p_code and not parti) >= (public.ct_config()->>'max')::int then return '{"err":"plein"}'; end if;
    if exists (select 1 from public.ct_joueurs where code = p_code and not parti and lower(nom) = lower(public.ct_nom(p_nom))) then return '{"err":"nom_pris"}'; end if;
    n := public.ct_entre(p_code, p_jeton, p_nom, p_avatar, p_portrait, p_tutos);
    update public.ct_salles set seq = seq + 1, vue = clock_timestamp() where code = p_code;
  end if;
  return public.ct_vue(p_code, n);
end $$;

-- Passage commun : je prends la salle sous verrou, je me signale, le temps avance, l'hôte absent est remplacé.
create or replace function public.ct_ouvre(p_code text, p_jeton text) returns int language plpgsql set search_path = public as $$
declare n int; s public.ct_salles; h int;
begin
  select * into s from public.ct_salles where code = p_code for update; if not found then return -1; end if;
  select num into n from public.ct_joueurs where code = p_code and jeton = public.ct_hash(p_jeton); if n is null then return -2; end if;
  update public.ct_joueurs set vu = clock_timestamp() where code = p_code and num = n and vu < clock_timestamp() - interval '3 seconds';
  if s.vue < clock_timestamp() - interval '1 minute' then update public.ct_salles set vue = clock_timestamp() where code = p_code; end if;
  if not exists (select 1 from public.ct_joueurs where code = p_code and num = s.hote and not parti and vu > clock_timestamp() - make_interval(secs => (public.ct_config()->>'hote_absent')::int)) then
    select num into h from public.ct_joueurs where code = p_code and not parti and vu > clock_timestamp() - interval '20 seconds' order by arrive, num limit 1;
    if h is not null and h <> s.hote then update public.ct_salles set hote = h, seq = seq + 1, avis = jsonb_build_object('quoi', 'hote', 'nom', (select nom from public.ct_joueurs where code = p_code and num = h), 'n', seq + 1) where code = p_code; end if;
  end if;
  perform public.ct_avance(p_code);
  return n;
end $$;
create or replace function public.ct_voir(p_code text, p_jeton text) returns jsonb language plpgsql security definer set search_path = public as $$
declare n int := public.ct_ouvre(p_code, p_jeton);
begin if n < 0 then return jsonb_build_object('err', case n when -1 then 'fermee' else 'dehors' end); end if; return public.ct_vue(p_code, n); end $$;

create or replace function public.ct_portrait(p_code text, p_jeton text, p_num int) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('p', (select portrait from public.ct_joueurs where code = p_code and num = p_num))
  where exists (select 1 from public.ct_joueurs where code = p_code and jeton = public.ct_hash(p_jeton)) $$;

-- Une action. p_cle = étape que le joueur avait sous les yeux : un double appui ou un geste en retard ne fait rien.
create or replace function public.ct_agir(p_code text, p_jeton text, p_quoi text, p_cle text, p jsonb default '{}') returns jsonb language plpgsql security definer set search_path = public as $$
declare n int := public.ct_ouvre(p_code, p_jeton); s public.ct_salles; m public.ct_joueurs; h boolean; c int; d int; t int; v_ph text;
begin
  if n < 0 then return jsonb_build_object('err', case n when -1 then 'fermee' else 'dehors' end); end if;
  select * into s from public.ct_salles where code = p_code; select * into m from public.ct_joueurs where code = p_code and num = n; h := s.hote = n;
  if p_quoi = 'sortir' then
    perform public.ct_retire(p_code, n); if exists (select 1 from public.ct_salles where code = p_code) then perform public.ct_avance(p_code); end if; return '{"ok":true,"sorti":true}'; end if;
  if p_quoi = 'portrait' and s.phase = 'salon' and public.ct_portrait_ok(p->>'portrait') then
    update public.ct_joueurs set portrait = p->>'portrait', portrait_le = case when p->>'portrait' is not null then clock_timestamp() end where code = p_code and num = n; update public.ct_salles set seq = seq + 1 where code = p_code;
    return public.ct_vue(p_code, n); end if;
  if p_cle is distinct from s.partie || '.' || s.manche || '.' || s.phase || '.' || s.etape then return public.ct_vue(p_code, n); end if;

  if h and p_quoi = 'regler' and s.phase in ('salon','fin') then update public.ct_salles set reglages = public.ct_regle(reglages, p), seq = seq + 1 where code = p_code;
  elsif h and (p_quoi = 'lancer' and s.phase in ('salon','fin') or p_quoi = 'recommencer' and s.phase <> 'salon') then
    if not public.ct_distribue(p_code) then return public.ct_vue(p_code, n) || '{"refus":"trop_peu"}'; end if;
  elsif h and p_quoi = 'salon' and s.phase <> 'salon' then perform public.ct_salon(p_code);
  elsif h and p_quoi = 'retirer' then c := (p->>'n')::int;
    if c <> n and (s.phase = 'salon' or exists (select 1 from public.ct_joueurs where code = p_code and num = c and vu < clock_timestamp() - make_interval(secs => (public.ct_config()->>'absent')::int))) then perform public.ct_retire(p_code, c); end if;
  elsif h and p_quoi = 'passer' and s.phase = 'debat' then perform public.ct_phase(p_code, 'vote', public.ct_duree('vote'));
  elsif p_quoi = 'pret' and (s.phase = 'tuto' and m.dedans or s.phase in ('photo','dossier') and m.vivant) then update public.ct_joueurs set pret = true where code = p_code and num = n and not pret; if found then update public.ct_salles set seq = seq + 1 where code = p_code; end if;
  elsif p_quoi = 'dit' and s.phase = 'parole' and (s.ordre[s.etape] = n or h) then update public.ct_salles set fin = clock_timestamp() where code = p_code;
  elsif p_quoi = 'message' and s.phase = 'messes' and m.vivant then c := (p->>'vers')::int; d := (p->>'sujet')::int; v_ph := p->>'phrase';
    if c is null or c = n or not exists (select 1 from public.ct_joueurs where code = p_code and num = c and vivant) or v_ph is null or v_ph not in ('allie','protege','vote','dossier','blanc','mot','oeil') then return public.ct_vue(p_code, n); end if;
    if v_ph in ('vote','dossier','blanc') then
      if d is null or d in (n, c) or not exists (select 1 from public.ct_joueurs where code = p_code and num = d and vivant) then return public.ct_vue(p_code, n); end if;
    else d := null; end if;
    if v_ph = 'allie' and exists (select 1 from public.ct_pactes where code = p_code and partie = s.partie and n in (a,b)) then return public.ct_vue(p_code, n); end if;
    insert into public.ct_messages (code, partie, manche, de, vers, phrase, sujet) values (p_code, s.partie, s.manche, n, c, v_ph, d) on conflict do nothing; update public.ct_salles set seq = seq + 1 where code = p_code;
  elsif p_quoi = 'reponse' and s.phase = 'reponse' and m.vivant and not m.pret then
    update public.ct_messages set reponse = coalesce((p->>'oui')::boolean, false) where code = p_code and partie = s.partie and manche = s.manche and vers = n and invite;
    update public.ct_joueurs set pret = true where code = p_code and num = n; update public.ct_salles set seq = seq + 1 where code = p_code;
  elsif p_quoi = 'vote' and s.phase in ('vote','duel') and m.vivant then c := (p->>'n')::int; t := case s.phase when 'duel' then 2 else 1 end;
    if c is null or c = n or not exists (select 1 from public.ct_joueurs where code = p_code and num = c and vivant) or (t = 2 and not c = any(s.duel)) then return public.ct_vue(p_code, n); end if;
    insert into public.ct_votes values (p_code, s.partie, s.manche, t, n, c) on conflict (code, partie, manche, tour, de) do update set pour = excluded.pour;
    update public.ct_salles set seq = seq + 1 where code = p_code;
    -- tout le monde a voté : quelques secondes pour changer d'avis, puis on dépouille
    if not exists (select 1 from public.ct_joueurs j where j.code = p_code and j.vivant and (t = 1 or cardinality(s.duel) > 1 or j.num <> s.duel[1]) and not exists (select 1 from public.ct_votes v where v.code = p_code and v.partie = s.partie and v.manche = s.manche and v.tour = t and v.de = j.num))
      then update public.ct_salles set fin = least(fin, clock_timestamp() + make_interval(secs => public.ct_duree('sursis'))) where code = p_code; end if;
  elsif p_quoi = 'choix' and s.phase = 'chance' and s.bilan->>'grille' = n::text and s.pioche is null and (p->>'image') = any(s.choix) then update public.ct_salles set pioche = p->>'image', seq = seq + 1 where code = p_code;
  end if;
  perform public.ct_avance(p_code);
  return public.ct_vue(p_code, n);
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure::text s, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'ct\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.s);
    if f.proname in ('ct_creer','ct_rejoindre','ct_voir','ct_agir','ct_portrait') then execute format('grant execute on function %s to anon, authenticated', f.s); end if;
  end loop; end $$;

-- Ménage toutes les 10 minutes, même si personne ne joue (Supabase fournit pg_cron ; sans lui, le ménage se fait à chaque création ou arrivée).
do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('contretype-menage', '*/10 * * * *', 'select public.ct_menage()');
exception when others then raise notice 'pg_cron absent : ménage fait à chaque arrivée seulement (%)', sqlerrm; end $$;

-- Paires d'essai (images dans contretype/essai/). La vraie banque arrive par outils/contretype/banque.py, qui les désactive.
insert into public.ct_paires (id, niveau, theme) values
  ('t01','moyen','foule'),('t02','facile','nature'),('t03','facile','ville'),('t04','facile','mer'),('t05','moyen','ciel'),('t06','moyen','route'),
  ('t07','moyen','maison'),('t08','dur','objets'),('t09','dur','fenêtre'),('t10','dur','jeux'),('t11','dur','forêt') on conflict (id) do nothing;
