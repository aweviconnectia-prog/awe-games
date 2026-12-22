-- Tests de supabase/sauvegardes.sql, sur une base locale jetable (voir tests/lancer.sh).
\set ON_ERROR_STOP 1
set role anon;
select set_config('request.headers','{"x-forwarded-for":"1.1.1.1"}',false);
create function pg_temp.t(nom text, ok boolean) returns void language plpgsql as $$ begin if ok is not true then raise exception 'ÉCHEC : %', nom; end if; raise notice 'ok  %', nom; end $$;
create function pg_temp.refus(q text) returns boolean language plpgsql as $$ begin execute q; return false; exception when insufficient_privilege then return true; end $$;
\set A '''K7QM2XPT9RFH'''
\set T1 '''11111111-1111-4111-8111-111111111111'''
\set T2 '''22222222-2222-4222-8222-222222222222'''
select pg_temp.t('lecture directe fermée', pg_temp.refus('select * from public.saves'));
select pg_temp.t('écriture directe fermée', pg_temp.refus('delete from public.saves'));
select pg_temp.t('fonction interne fermée', pg_temp.refus('select public.save_rate()'));
select pg_temp.t('création', public.save_put(:A,:T1,0,'{"v":1,"k":{"a":"1"}}','{"stars":1}')->>'rev'='1');
select pg_temp.t('réponse perdue, même téléphone', public.save_put(:A,:T1,0,'{"v":1,"k":{"a":"2"}}','{}')->>'rev'='2');
select pg_temp.t('suite normale', public.save_put(:A,:T1,2,'{"v":1,"k":{"a":"3"}}','{"stars":3}')->>'rev'='3');
select pg_temp.t('autre téléphone en retard = conflit', public.save_put(:A,:T2,2,'{"v":1,"k":{"a":"9"}}','{}')->>'err'='conflit');
select pg_temp.t('rien écrasé', public.save_get(:A)->'data'->'k'->>'a'='3');
select pg_temp.t('choix du joueur', public.save_put(:A,:T2,3,'{"v":1,"k":{"a":"9"}}','{}',true)->>'rev'='4');
select pg_temp.t('choix périmé refusé', public.save_put(:A,:T1,3,'{"v":1,"k":{"a":"8"}}','{}',true)->>'err'='conflit');
select pg_temp.t('résumé', public.save_head(:A)->>'device'='22222222-2222-4222-8222-222222222222');
select pg_temp.t('code mal formé', public.save_put('ABC',:T1,0,'{"v":1,"k":{"a":"1"}}','{}')->>'err'='code');
select pg_temp.t('données vides', public.save_put('ABCDEFGHJKMN',:T1,0,'{"v":1,"k":{}}','{}')->>'err'='donnees');
select pg_temp.t('données absentes', public.save_put('ABCDEFGHJKMN',:T1,0,null,'{}')->>'err'='donnees');
select pg_temp.t('trop gros', public.save_put('ABCDEFGHJKMN',:T1,0,jsonb_build_object('v',1,'k',jsonb_build_object('a',repeat('x',1600000))),'{}')->>'err'='taille');
reset role;
select pg_temp.t('partie écartée gardée', (select prev_data->'k'->>'a' from public.saves)='3');
select pg_temp.t('code jamais en clair', not exists(select 1 from public.saves where to_jsonb(saves)::text like '%K7QM2XPT9RFH%'));
set role anon;
do $$ begin for i in 1..20 loop perform public.save_get('ZZZZZZZZZZZZ'); end loop; end $$;
select pg_temp.t('20 codes faux = patiente', public.save_get('ZZZZZZZZZZZZ')->>'err'='patiente');
select set_config('request.headers','{"x-forwarded-for":"2.2.2.2"}',false);
select pg_temp.t('une autre connexion passe', public.save_get(:A)->>'ok'='true');
select pg_temp.t('effacement', public.save_delete(:A)->>'ok'='true');
select pg_temp.t('plus rien après', public.save_get(:A)->>'err'='inconnu');
select pg_temp.t('un vieux téléphone ne la recrée pas', public.save_put(:A,:T1,4,'{"v":1,"k":{"a":"1"}}','{}')->>'err'='inconnu');
