-- Tests de supabase/protection.sql (lancés par tests/classement.sh)
create or replace function pg_temp.essai(nom text, attendu boolean, q text) returns void language plpgsql as $$
declare ok boolean; m text := ''; begin begin execute q; ok := true; exception when others then ok := false; m := sqlerrm; end;
  if ok = attendu then raise notice 'ok  %', nom; else raise exception 'ÉCHEC % (%)', nom, m; end if; end $$;
create or replace function pg_temp.score(id int, e int, t int, jeu text default 'lumen', total int default null, cle text default 'a') returns text language sql as $$
  select format($f$select submit_score('00000000-0000-4000-8000-%s','%s','TESTS','Léa',1,%s,3,1,%s,'{"%s":{"s":%s,"b":null,"t":5}}')$f$, lpad(id::text,12,'0'), repeat(cle,40), coalesce(total,e), t, jeu, e) $$;
set role anon; reset role;
select pg_temp.essai('nouveau joueur', true, pg_temp.score(1,40,900));
select pg_temp.essai('nouveau joueur avec une vraie avance', true, pg_temp.score(2,900,90000));
select pg_temp.essai('progression normale', true, pg_temp.score(1,55,1500));
select pg_temp.essai('même score renvoyé', true, pg_temp.score(1,55,1500));
select pg_temp.essai('retour à une partie plus ancienne', true, pg_temp.score(1,20,800));
select pg_temp.essai('puis de nouveau la plus avancée', true, pg_temp.score(1,55,1500));
select pg_temp.essai('bond de 500 étoiles refusé', false, pg_temp.score(1,555,1600));
select pg_temp.essai('rafale : 1er petit bond', true, pg_temp.score(1,95,1600));
select pg_temp.essai('rafale : le suivant est refusé', false, pg_temp.score(1,155,1600));
select pg_temp.essai('10 h de jeu en une seconde refusé', false, pg_temp.score(1,95,37600));
select pg_temp.essai('total différent de la somme refusé', false, pg_temp.score(1,10,1600,'lumen',95));
select pg_temp.essai('plus que le maximum du jeu refusé', false, pg_temp.score(3,31,100,'astromine'));
select pg_temp.essai('maximum exact du jeu accepté', true, pg_temp.score(3,30,100,'astromine'));
select pg_temp.essai('jeu tout neuf accepté', true, pg_temp.score(4,30,100,'nouveaujeu'));
select pg_temp.essai('mauvaise clé refusée', false, pg_temp.score(1,95,1600,'lumen',null,'b'));
update scores set max_at = now() - interval '1 day' where player_id = '00000000-0000-4000-8000-000000000001';
select pg_temp.essai('une journée hors ligne : +150 étoiles, 5 h', true, pg_temp.score(1,245,19600));
select pg_temp.essai('retour enregistré', true, $q$select submit_report('00000000-0000-4000-8000-0000000000aa','bug','lumen','Léa','lea@x.fr','ça plante','une','[]','{"v":1}','00000000-0000-4000-8000-000000000001')$q$);
select pg_temp.essai('effacer avec une mauvaise clé refusé', false, $q$select player_delete('00000000-0000-4000-8000-000000000001','zzz')$q$);
select pg_temp.essai('effacer ses données', true, format($q$select player_delete('00000000-0000-4000-8000-000000000001','%s')$q$, repeat('a',40)));
select pg_temp.essai('score parti, retour anonyme', true, $q$select 1/(case when not exists(select 1 from scores where player_id='00000000-0000-4000-8000-000000000001') and not exists(select 1 from members where player_id='00000000-0000-4000-8000-000000000001') and exists(select 1 from reports where name='' and contact='' and player_id is null) then 1 else 0 end)$q$);
do $$ begin for i in 100..190 loop begin execute pg_temp.score(i,1,1); exception when others then raise notice 'ok  création en masse arrêtée après % joueurs', i-100+4; return; end; end loop; raise exception 'ÉCHEC création en masse'; end $$;
select pg_temp.essai('les joueurs existants passent toujours', true, pg_temp.score(2,905,90100));
do $$ begin if has_table_privilege('anon','public.freins','select') or has_function_privilege('anon','public.frein(text,int,interval)','execute') or has_table_privilege('anon','public.scores','select') then raise exception 'ÉCHEC droits'; end if; raise notice 'ok  tables et fonctions internes fermées aux joueurs'; end $$;
