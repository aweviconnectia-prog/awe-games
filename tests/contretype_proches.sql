-- Dernière chance : pour chaque paire, le vrai déroulé tire 6 photos, dont 4 parmi ses voisines d'ambiance.
do $$ declare p record; c text; v jsonb; x text[]; n int := 0; vues int := 0; begin
  for p in select * from public.ct_paires where actif loop
    if cardinality(p.proches) < 4 then raise exception 'pas assez de voisines : %', p.id; end if;
    if exists (select 1 from unnest(p.proches) q where not exists (select 1 from public.ct_paires where id = q and actif)) then raise exception 'voisine absente : %', p.id; end if;
    v := public.ct_creer(md5(p.id) || md5(p.id), 'Test', 1, null, array['classique','corse'], '{}'); if v ? 'err' then raise exception 'salle : %', v; end if; c := v->>'code';
    update public.ct_joueurs set role = 'blanc', dedans = true, vivant = false, montre = true where code = c;
    update public.ct_salles set phase = 'elimination', partie = 1, manche = 1, paire = p.id, commune = 'a', bilan = '{"grille":1,"role":"blanc"}', fin = clock_timestamp() - interval '1 second' where code = c;
    perform public.ct_avance(c); select choix into x from public.ct_salles where code = c and phase = 'chance';
    if x is null or cardinality(x) <> 6 or not x @> array[p.id || 'a', p.id || 'b'] or exists (select 1 from unnest(x) q where left(q, -1) <> p.id and not left(q, -1) = any(p.proches)) then raise exception '% : %', p.id, x; end if;
    n := n + 1; delete from public.ct_salles where code = c; delete from public.ct_essais;
  end loop; raise notice 'ok     dernière chance : % paires, fausses photos toujours voisines', n; end $$;
