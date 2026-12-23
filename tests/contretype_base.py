"""« Pas net » : règles et secrets, testés sur une vraie base locale. Des parties entières de 4 à 10 joueurs. Lancer : tests/contretype.sh base"""
import collections, json, os, random, sys, threading, uuid, psycopg
PG=dict(host='/tmp',port=int(os.environ.get('AWE_PG','5498')),user='postgres',dbname='postgres',autocommit=True)
SU=psycopg.connect(**PG); AN=psycopg.connect(**PG); AN.execute('set role anon')
def su(q,*a):
    c=SU.execute(q,a or None); return c.fetchall() if c.description else None
def un(q,*a): return su(q,*a)[0][0]
def rpc(f,cx=AN,**k):
    n=','.join(f'{x} => %({x})s'+('::jsonb' if isinstance(v,dict) else '::text[]' if isinstance(v,list) else '') for x,v in k.items())
    return cx.execute(f'select public.{f}({n})',{x:json.dumps(v) if isinstance(v,dict) else v for x,v in k.items()}).fetchone()[0]
rate=0; vus=collections.Counter()
def t(nom,ok,info=''):
    global rate; rate+=not ok; print(('ok     ' if ok else 'ÉCHEC  ')+nom+('' if ok else f'  → {info}'),flush=True)
def exige(ok,quoi,info=''):
    vus[quoi]+=1
    if not ok: raise AssertionError(f'{quoi} : {info}')
SELFIE='data:image/jpeg;base64,'+'QUJD'*300
def jeton(): return uuid.uuid4().hex+uuid.uuid4().hex
class J:
    def __init__(s,nom,code=None,tutos=('classique','corse'),portrait=SELFIE,**r):
        if not code: AN.execute("select set_config('request.headers',%s,false)",(json.dumps({'x-forwarded-for':str(uuid.uuid4())}),))
        s.nom=nom; s.jeton=jeton(); a=dict(p_jeton=s.jeton,p_nom=nom,p_avatar=1,p_portrait=portrait,p_tutos=list(tutos))
        s.v=rpc('ct_rejoindre',p_code=code,**a) if code else rpc('ct_creer',**a,p_reglages=r); s.code=s.v.get('code'); s.n=s.v.get('moi')
    def voir(s): s.v=rpc('ct_voir',p_code=s.code,p_jeton=s.jeton); return s.v
    def agit(s,quoi,cle=None,**p): s.v=rpc('ct_agir',p_code=s.code,p_jeton=s.jeton,p_quoi=quoi,p_cle=cle or s.v['cle'],p=p); return s.v
def table(n,**r): h=J('J1',**r); return [h]+[J(f'J{i}',h.code) for i in range(2,n+1)]
def temps(code): su("update ct_salles set fin=clock_timestamp()-interval '1 second' where code=%s",code)
def cles(o,p=''): # forme d'une vue, sans les valeurs
    if isinstance(o,dict): return {p+k for k in o}|set().union(*[cles(v,p+k+'.') for k,v in o.items()] or [set()])
    if isinstance(o,list) and o: return set().union(*[cles(v,p+'[].') for v in o])
    return set()
def secrets(T):
    """Relit la réponse réseau de chaque téléphone et la compare à la vérité de la base."""
    T[0].voir(); code=T[0].code; s=dict(zip(('phase','paire','commune','choix','partie','manche','hote','grille'),su("select phase,paire,commune,choix,partie,manche,hote,(bilan->>'grille')::int from ct_salles where code=%s",code)[0]))
    R={n:(r,m,viv) for n,r,m,viv in su('select num,role,montre,vivant from ct_joueurs where code=%s',code)}; formes={}
    for j in T:
        v=j.voir(); exige(v.get('ok'),'vue lisible',v); txt=json.dumps(v)
        exige(j.jeton not in txt and 'jeton' not in txt and 'data:image' not in txt,'ni jeton ni selfie dans la vue')
        if v['phase']=='fin': continue
        r,_,viv=R[j.n]; juste=None if r=='blanc' else s['paire']+({'a':'b','b':'a'}[s['commune']] if r=='copie' else s['commune'])
        if v['phase']!='tuto': exige(v['prive']['image']==juste,'chacun a sa photo',(r,v['prive']))
        for x in v['joueurs']: exige((x['role'] is None) or (R[x['n']][1] and x['role']==R[x['n']][0]),'aucun rôle avant élimination',x)
        exige('"vrai"' not in txt and 'commune' not in txt and 'resultat' not in v and '"paire"' not in txt,'rien ne dit quel dossier ou quelle photo est vrai')
        lui=r=='blanc' and s['grille']==j.n; devine=lui and v['phase'] in ('chance','verdict')
        if not(lui and v['phase']=='chance'):
            exige(not v.get('choix'),'les 6 photos ne partent que vers le Blanc grillé',(r,v.get('choix')))
        if not devine:
            for c in 'ab':
                if s['paire']+c!=juste: exige(s['paire']+c not in txt,"la photo d'un autre n'arrive jamais")
        elif v['phase']=='chance': exige(len(set(v['choix']))==6 and all(s['paire']+c in v['choix'] for c in 'ab') and collections.Counter(c[:-1] for c in v['choix']).most_common()[-1][1]==2,'6 vignettes, 3 paires entières',v['choix'])
        for d in v['prive'].get('dossiers',[]): exige(d['de'] in (j.n,v['prive']['allie']),'dossier : le mien ou celui de mon allié',d)
        if viv and v['hote']!=j.n and not v['prive'].get('dossiers') and not v['prive'].get('recus') and r!='blanc': formes[r]=cles(v)
    if len(formes)==2: exige(formes['original']==formes['copie'],'la vue de la Copie a la même forme que celle des Originaux',formes['original']^formes['copie'])
PH=['protege','mot','oeil','vote','dossier','blanc']
def partie(n,mode,rnd,p_absent=0.0):
    T=table(n,mode=mode,niveau='melange',debat='60'); h=T[0]; code=h.code; V=h.agit('lancer'); garde=0; stats=collections.Counter(); av=None
    c,b,pm={4:(1,0,0),5:(1,1,1),6:(1,1,1),7:(1,1,1),8:(2,1,2),9:(2,1,2),10:(2,1,2)}[n]
    ro=collections.Counter(x[0] for x in su('select role from ct_joueurs where code=%s',code)); exige(ro['copie']==c and ro['blanc']==b and sum(ro.values())==n,'barème respecté',ro)
    while True:
        garde+=1; exige(garde<400,'la partie se termine'); secrets(T); V=h.v; ph=V['phase']; cle=V['cle']; viv=[x['n'] for x in V['joueurs'] if x['vivant']]; A=[j for j in T if j.n in viv]; stats[ph]+=1
        role=dict(su('select num,role from ct_joueurs where code=%s',code))
        if ph=='fin': break
        if ph in ('photo','dossier'):
            if ph=='dossier':
                ds=su('select porteur,vrai,suspects from ct_dossiers d join ct_salles s using(code,partie,manche) where code=%s order by vrai',code)
                exige(len(ds)==2 and [x[1] for x in ds]==[False,True] and ds[0][0]!=ds[1][0],'un vrai et un faux dossier, deux porteurs',ds)
                nc=[sum(role[x]=='copie' for x in d[2]) for d in ds]; exige(nc==[0,1],'vrai : une seule Copie ; faux : aucune',nc)
                exige(all(set(d[2])<=set(viv) and d[0] in viv and len(d[2])>=2 for d in ds),'dossier : seulement des vivants, 2 minimum',ds)
            for j in A:
                if rnd.random()>=p_absent: j.agit('pret',cle)
            if h.voir()['cle']==cle: temps(code)
        elif ph=='parole':
            o=V['ordre']; exige(sorted(o)==sorted(viv),'tout le monde parle une fois',o); exige(role[o[0]]!='blanc','le Blanc ne parle jamais en premier')
            j=next(x for x in T if x.n==o[V['etape']-1]); autre=next(x for x in A if x is not j and x is not h) if len(A)>2 else None
            if autre: exige(autre.agit('dit',cle)['cle']==cle,"on ne parle pas à la place d'un autre")
            j.agit('dit',cle); e=j.v['cle']; exige(j.agit('dit',cle)['cle']==e,'double appui sans effet')
        elif ph=='messes':
            exige(V['manche'] in ((2,4) if n>=8 else (2,)),'Messes basses à la bonne manche',(n,V['manche']))
            for j in A:
                if rnd.random()<p_absent: continue
                vers=rnd.choice([x for x in viv if x!=j.n]); f='allie' if rnd.random()<.5 and j.v['prive']['allie'] is None else rnd.choice(PH); reste=[x for x in viv if x not in (vers,j.n)]
                j.agit('message',cle,vers=vers,phrase=f,**({'sujet':rnd.choice(reste)} if f in('vote','dossier','blanc') else {}))
            if h.voir()['cle']==cle: temps(code)
        elif ph=='reponse':
            exige(un('select count(*) from ct_messages m join ct_salles s using(code,partie,manche) where code=%s',code)==len(viv),'un message par vivant, automatique compris')
            exige(un("select count(*) from ct_messages m where code=%s and auto and (phrase<>'oeil' or de=vers)",code)==0,'message automatique toujours neutre')
            for j in T: exige('auto' not in json.dumps(j.v) and 'reponse"' not in json.dumps(j.v['prive']),'un message automatique ne se distingue pas')
            for j in A:
                if rnd.random()>=p_absent: j.agit('reponse',cle,oui=rnd.random()<.8)
            if h.voir()['cle']==cle: temps(code)
        elif ph=='fuite': exige(set(V['fuite'])=={'phrase','sujet'},'fuite sans auteur ni destinataire',V['fuite']); temps(code)
        elif ph=='debat':
            m=un('select count(*) from ct_pactes p join ct_salles s using(code,partie) where code=%s',code); exige(m<=pm,'pactes : jamais plus que le maximum',m)
            exige(T[1].agit('passer',cle)['phase']=='debat',"seul l'hôte passe le débat"); h.agit('passer',cle)
        elif ph in ('vote','duel'):
            cand=V.get('duel',viv)
            for j in A:
                exige(j.agit('vote',cle,n=j.n)['prive']['vote'] is None,'pas de vote contre soi')
                ch=[x for x in cand if x!=j.n]
                if rnd.random()<p_absent or not ch: continue
                j.agit('vote',cle,n=rnd.choice(ch)); ch2=rnd.choice(ch); j.agit('vote',cle,n=ch2); exige(j.v['prive']['vote']==ch2 or j.v['cle']!=cle,'le vote se change')
            av=set(viv); temps(code)
        elif ph=='elimination':
            g=V['bilan']['grille']; exige(g in av and g not in viv and V['bilan']['role']==role[g],'élimination cohérente'); stats['grilles']+=1; stats['trahisons']+=len(V['bilan']['trahisons']); temps(code)
        elif ph=='chance':
            b_=next(j for j in T if role[j.n]=='blanc'); o=next(j for j in T if j is not b_); b_.voir(); exige(o.agit('choix',cle,image=b_.v['choix'][0])['phase']=='chance','seul le Blanc choisit')
            if rnd.random()<.15: temps(code)
            else: b_.agit('choix',cle,image=rnd.choice(b_.v['choix']))
        elif ph=='verdict':
            for j in T: exige(('pioche' in j.v['prive'])==(role[j.n]=='blanc'),'le choix raté du Blanc reste chez lui'); 
            exige('pioche' not in {k for k in V},'rien dans la partie commune'); temps(code)
        else: raise AssertionError('phase inconnue '+ph)
    R=h.v['resultat']; g=R['gagnant']; ro=dict(su('select num,role from ct_joueurs where code=%s',code)); viv=[x['n'] for x in h.v['joueurs'] if x['vivant']]; vr=collections.Counter(ro[x] for x in viv)
    if g=='originaux': exige(vr['copie']+vr['blanc']==0,'Originaux : tous les infiltrés sont grillés',vr)
    if g=='infiltres': exige(vr['original']<=1 and vr['copie']+vr['blanc']>0,'infiltrés : un Original au plus',vr)
    att={x:(3 if ro[x]=='blanc' else 0) if g=='blanc' else 3 if (ro[x]=='original')==(g=='originaux') else 0 for x in ro}
    for p in R['pactes']:
        if p['rompu'] is None and p['a'] in viv and p['b'] in viv: att[p['a']]+=1; att[p['b']]+=1
    exige({int(k):v for k,v in R['gains'].items()}==att,'points exacts',(R['gains'],att)); exige(all(x['role']==ro[x['n']] for x in h.v['joueurs']),'rôles montrés à la fin')
    stats[g]+=1; stats['pactes']+=len(R['pactes']); T[-1].agit('lancer'); exige(h.voir()['phase']=='fin',"seul l'hôte rejoue")
    for j in T: j.agit('sortir')
    return stats
def parties():
    rnd=random.Random(7); random.seed(7); tot=collections.Counter(); np=0
    for n in range(4,11):
        for mode in (['classique'] if n==4 else ['classique','corse']):
            for i in range(N): tot+=partie(n,mode,rnd,(0,.3)[i%2]); np+=1
    print(f'       {np} parties jouées · '+', '.join(f'{k} {v}' for k,v in tot.items()))
    for k in vus: print(f'ok     {k}  ({vus[k]} vérifications)')
    t('tout a été rencontré',all(tot[k] for k in('duel','chance','verdict','messes','reponse','fuite','blanc','originaux','infiltres','trahisons','pactes')),tot)
    t('salles vides : plus aucune trace',un('select count(*) from ct_salles')+un('select count(*) from ct_joueurs')+un('select count(*) from ct_votes')==0)
N=int(os.environ.get('N','12')); print('\n— Parties simulées'); 
try: parties()
except AssertionError as e: t('parties simulées',False,e); raise

print('\n— Accès directs')
for q in ('select * from ct_salles','select * from ct_joueurs','select * from ct_dossiers','select * from ct_votes','select * from ct_messages','select * from ct_paires',"select ct_vue('AAAAA',1)","select ct_menage()","select ct_distribue('AAAAA')","select ct_avance('AAAAA')"):
    try: AN.execute(q); t('refusé : '+q,False)
    except psycopg.errors.InsufficientPrivilege: t('refusé : '+q,True)

print('\n— Entrée dans la salle')
T=table(4); h=T[0]
t('code inconnu',J('X','ZZZZZ').v=={'err':'inconnu'}); t('nom déjà pris',J('j2',h.code).v=={'err':'nom_pris'}); t('nom vide',J('  ',h.code).v=={'err':'nom'})
t('nom nettoyé',J('<b>Léa&"x',h.code).v['joueurs'][-1]['nom']=='bLéax'); t('portrait trop lourd refusé',J('Y',h.code,portrait='data:image/jpeg;base64,'+'A'*36000).v=={'err':'portrait'})
t('portrait piégé refusé',J('Y',h.code,portrait='data:image/svg+xml;base64,AAAA').v=={'err':'portrait'})
for i in range(6,11): J(f'J{i}',h.code)
t('11e joueur refusé',J('J11',h.code).v=={'err':'plein'}); r=rpc('ct_rejoindre',p_code=h.code,p_jeton=T[1].jeton,p_nom='J2',p_avatar=1,p_portrait=None,p_tutos=[]); t('réponse perdue : je retrouve ma place',r['moi']==T[1].n)
r=rpc('ct_creer',p_jeton=h.jeton,p_nom='J1',p_avatar=1,p_portrait=None,p_tutos=[]); t('création renvoyée deux fois : une seule salle',r['code']==h.code)
t('selfie lisible dans la salle',rpc('ct_portrait',p_code=h.code,p_jeton=T[1].jeton,p_num=1)=={'p':SELFIE}); t('selfie illisible de dehors',rpc('ct_portrait',p_code=h.code,p_jeton=jeton(),p_num=1) is None)
t('mauvais jeton : aucune vue',rpc('ct_voir',p_code=h.code,p_jeton=jeton())=={'err':'dehors'})
t('pas assez de monde pour le corsé',table(4,mode='corse')[0].agit('lancer').get('refus')=='trop_peu')
t("un joueur ne règle pas la partie",T[1].agit('regler',mode='corse')['reglages']['mode']=='classique'); t("l'hôte règle",h.agit('regler',h.voir()['cle'],mode='corse',debat='90')['reglages'] =={'mode':'corse','niveau':'melange','debat':90,'messes':True},h.v['reglages'])

AN.execute("select set_config('request.headers','{\"x-forwarded-for\":\"1.1.1.1\"}',false)"); r=[rpc('ct_rejoindre',p_code='ZZZZZ',p_jeton=jeton(),p_nom='X',p_avatar=1,p_portrait=None,p_tutos=[])['err'] for _ in range(41)]; t('40 codes faux par heure, puis on patiente',r[39]=='inconnu' and r[40]=='patiente',r[-3:])
print('\n— Départs, coupures, hôte')
def absent(j,s): su("update ct_joueurs set vu=clock_timestamp()-make_interval(secs=>%s) where code=%s and num=%s",s,j.code,j.n)
def lance(n,**r):
    T=table(n,**r); T[0].agit('lancer'); [j.voir() for j in T]; return T
def role(T,r): m=dict(su('select num,role from ct_joueurs where code=%s',T[0].code)); return [j for j in T if m.get(j.n)==r]
T=lance(6); absent(T[0],50); v=T[2].voir(); t('hôte parti : le plus ancien connecté prend la main',v['hote']==T[1].n and v['avis']['quoi']=='hote',v['hote'])
T=lance(6); o=[j for j in role(T,'original') if j is not T[0]][0]; k=T[0].agit('retirer',n=o.n); t('retrait refusé avant 60 s',not any(x['parti'] for x in k['joueurs'])); absent(o,61); k=T[0].agit('retirer',n=o.n); t('Original absent 60 s : retiré, la partie continue',k['partie']==1 and any(x['parti'] for x in k['joueurs'])); t('le retiré est dehors',o.voir()=={'err':'dehors'})
T=lance(6); c=role(T,'copie')[0]; c.agit('sortir'); v=[j for j in T if j is not c][0].voir(); t('la Copie part : on redistribue',v['partie']==2 and v['avis']['quoi']=='redistribue' and len(v['joueurs'])==5,v['avis'])
T=lance(4); c=role(T,'copie')[0]; c.agit('sortir'); v=[j for j in T if j is not c][0].voir(); t('plus assez de monde : retour au salon',v['phase']=='salon' and v['avis']['quoi']=='trop_peu')
T=lance(4); q=[j for j in T if j.v['phase']=='photo']; [j.agit('pret') for j in T]; v=T[0].voir(); p=next(j for j in T if j.n==v['ordre'][0]); 
if p in role(T,'original'): p.agit('sortir')
r=[j for j in T if j is not p][0].voir(); t('celui qui parle part : la parole passe',r['phase'] in('parole','photo','fin','salon') and r.get('etape')!=1 or p not in role(T,'original') ,r['cle'])
T=lance(5); w=J('Tard',T[0].code); t('arrivée en cours : attend, sans rien voir',w.v['phase']=='photo' and 'prive' not in w.v and not w.v['joueurs'][-1]['dedans']); T[0].agit('recommencer'); t('puis joue la suivante',w.voir().get('prive') is not None and w.v['partie']==2)
T=lance(5); [j.agit('sortir') for j in T]; t('tout le monde sort : salle et selfies effacés',un('select count(*) from ct_salles where code=%s',T[0].code)==0)
T=lance(5); su("update ct_joueurs set portrait_le=now()-interval '6 hours 1 minute' where code=%s and num<3",T[0].code); su('select ct_menage()'); t('selfies effacés après 6 h',un('select count(*) from ct_joueurs where code=%s and portrait is not null',T[0].code)==3)
su("update ct_salles set vue=now()-interval '31 minutes' where code=%s",T[0].code); su('select ct_menage()'); t('salle abandonnée effacée en entier',T[0].voir()=={'err':'fermee'})

print('\n— Votes')
T=lance(4); [j.agit('pret') for j in T]
for _ in range(4): v=T[0].voir(); T[0].agit('dit')
T[0].agit('passer'); [j.voir() for j in T]; [T[a].agit('vote',n=T[b].n) for a,b in((0,1),(1,0),(2,1),(3,0))]; t('tous ont voté : 5 s pour changer',0<(T[3].v['fin']-T[3].v['heure'])<=5100)
temps(T[0].code); v=T[0].voir(); t('égalité : second vote entre ex æquo',v['phase']=='duel' and sorted(v['duel'])==[1,2]); [j.voir() for j in T]; t('on ne vote que pour eux',T[0].agit('vote',n=3)['prive']['vote'] is None)
temps(T[0].code); v=T[0].voir(); t('encore égalité : tirage au sort',v['phase']=='elimination' and v['bilan']['tirage'] and v['bilan']['grille'] in(1,2),v['bilan'])
T=lance(6); [j.agit('pret') for j in T]; k=T[0].voir()['cle']; p=next(j for j in T if j.n==T[0].v['ordre'][0]); C=[psycopg.connect(**PG) for _ in range(8)]
[c.execute('set role anon') for c in C]; L=[threading.Thread(target=lambda c=c:rpc('ct_agir',c,p_code=p.code,p_jeton=p.jeton,p_quoi='dit',p_cle=k,p={})) for c in C]; [x.start() for x in L]; [x.join() for x in L]; t('8 appuis simultanés : un seul compte',T[0].voir()['etape']==2,T[0].v['etape'])

print('\n— Banque et tuto')
T=table(4); vu=[]
for _ in range(11): T[0].agit('salon') ; T[0].agit('lancer'); vu.append(un('select paire from ct_salles where code=%s',T[0].code))
t('11 parties : 11 paires différentes',len(set(vu))==11,vu); T[0].agit('salon'); T[0].agit('lancer'); t('stock épuisé : on repart, sans répéter la dernière',un('select paire from ct_salles where code=%s',T[0].code)!=vu[-1])
T[0].agit('salon'); T[0].agit('regler',niveau='dur'); x=set()
for _ in range(8): T[0].agit('salon'); T[0].agit('lancer'); x.add(un('select niveau from ct_paires p join ct_salles s on s.paire=p.id where code=%s',T[0].code))
t('difficulté respectée',x=={'dur'},x)
n=collections.Counter(); 
for _ in range(60): T[0].agit('salon'); T[0].agit('lancer'); n[un('select commune from ct_salles where code=%s',T[0].code)]+=1
t('A ou B tiré au sort',min(n['a'],n['b'])>12,n)
h=J('A',tutos=(),mode='corse'); T=[h]+[J(x,h.code) for x in 'BCDE']; h.agit('lancer'); t('tuto si un joueur ne l\'a jamais vu',h.v['phase']=='tuto' and h.v['bilan']=={'tuto':'classique'}); t('le tuto ne livre pas encore la photo',"image" not in h.v['prive'])
[j.voir() for j in T]; [j.agit('pret') for j in T]; t('puis le tuto corsé',h.voir()['bilan']=={'tuto':'corse'}); [j.voir() for j in T]; [j.agit('pret') for j in T]; t('puis la photo',h.voir()['phase']=='photo'); h.agit('recommencer'); t('pas de tuto à la partie suivante',h.v['phase']=='photo')
print('\n'+('TOUT EST BON' if not rate else f'{rate} ÉCHEC(S)')); sys.exit(bool(rate))
