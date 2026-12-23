"""Pseudo obligatoire, groupes, tirer pour actualiser. Lancer : tests/classement.sh"""
import sys
from classement_base import *
from playwright.sync_api import sync_playwright
rate=0
def t(nom,ok,info=''):
    global rate; rate+=not ok; print(('ok     ' if ok else 'ÉCHEC  ')+nom+('' if ok else f'  → {info}'),flush=True)
def joueur(code,n,e): sql(f"select public.submit_score(gen_random_uuid(),'{'k'*40}','{code}','{n}',1,{e},2,1,60,'{{\"lumen\":{{\"s\":{e}}}}}'::jsonb)")
def membre(tel,code): return sql(f"select count(*) from members where group_code='{code}' and player_id='{tel.profil()['id']}'").stdout.strip()=='1'
def tire(tel,dy,dx=0,x=195,y=260,lache=True,avant=None):
    c=tel.c.new_cdp_session(tel.p); f=lambda k,p:c.send('Input.dispatchTouchEvent',{'type':k,'touchPoints':p})
    f('touchStart',[{'x':x,'y':y}])
    for i in range(1,13): f('touchMove',[{'x':x+dx*i/12,'y':y+dy*i/12}]); tel.p.wait_for_timeout(16)
    if avant: avant()
    if lache: f('touchEnd',[])
OUV='#helloK[open]'
def nomme(tel,n): tel.p.fill('#whoI',n); tel.tap('#enterK',1300)
def code(tel,c): tel.tap('#rkJoinB'); tel.p.fill('#rkCode',c); tel.tap('#rkJoin',1500)
with sync_playwright() as pw:
    nav=pw.chromium.launch(); T=[]
    def tel(**k): x=Tel(nav,**k); T.append(x); return x
    joueur('POTES','Louise',30); joueur('POTES','Max',12)
    for i in range(7): joueur('POTES',f'Pote {i+1}',10-i)

    print('\n— Pseudo obligatoire')
    a=tel(); a.ouvre(); a.photo('1-bienvenue'); t('premier lancement : le pseudo est demandé',a.vu(OUV) and a.vu('#whoI'))
    a.tap('#enterK'); t('vide : refusé avec un message',a.vu(OUV) and 'pseudo' in a.txt('#whoE')); a.photo('2-vide')
    a.p.fill('#whoI','   '); a.tap('#enterK'); t('espaces seuls : refusé',a.vu(OUV))
    a.p.keyboard.press('Escape'); a.p.wait_for_timeout(300); t('Échap ne contourne pas',a.vu(OUV))
    a.p.fill('#whoI','  Clé   ment '); a.p.press('#whoI','Enter'); a.p.wait_for_timeout(1300); t('Entrée valide, pseudo propre',not a.vu(OUV) and a.profil()['name']=='Clé ment',a.profil())
    a.ouvre(); t('plus jamais redemandé',not a.vu(OUV))
    a.onglet('vProfil'); a.p.fill('#pName',''); a.p.locator('#pName').blur(); a.p.wait_for_timeout(200); t('vider le pseudo : l\'ancien revient',a.p.input_value('#pName')=='Clé ment' and a.profil()['name']=='Clé ment')
    a.p.fill('#pName','Clément'); a.p.locator('#pName').blur(); t('changer de pseudo marche',a.profil()['name']=='Clément')
    b=tel(entre=True); b.ouvre(); t('ancien joueur sans pseudo : demandé aussi',b.vu(OUV)); b.photo('3-ancien')
    b.js("()=>document.getElementById('helloK').close()"); b.tap('#play'); t('sans pseudo, « Jouer » ne lance rien',b.vu(OUV) and b.p.url==URL,b.p.url)
    b.p.fill('#whoI','Bob'); b.p.locator('#enterK').click(); b.p.wait_for_timeout(1800); t('pseudo donné : le jeu se lance tout seul',b.p.url!=URL,b.p.url)
    c=tel(entre=True); c.ouvre(); c.tap('#whoC'); t('« J\'ai déjà une partie » ouvre le code de récupération',c.vu('#svF[open] #svI')); c.photo('4-recup'); c.tap('#svF [data-x]'); t('annuler ramène au pseudo',c.vu(OUV))
    p=tel(entre=True); p.ouvre(); p.js("()=>localStorage.setItem('pbac_onname','\"Zoé\"')"); p.ouvre(); t('pseudo déjà donné au Petit Bac : proposé',p.p.input_value('#whoI')=='Zoé')

    print('\n— Rejoindre un groupe')
    a.onglet('vRank'); a.photo('5-classement-vide'); code(a,'POTES'); t('Profil puis code (le bug) : dans le groupe',a.vu('#rkBoard') and membre(a,'POTES') and 'Clément' in a.txt('#rkList'),a.err); a.photo('6-groupe')
    d=tel(); d.ouvre(); nomme(d,'Dina'); d.onglet('vRank'); code(d,'potes'); t('nouveau joueur, code en minuscules',membre(d,'POTES'))
    e=tel(); e.ouvre('?g=POTES'); t('invitation : pseudo demandé, texte adapté',e.vu(OUV) and 'rejoindre' in e.txt('#whoL')); e.photo('7-invitation'); nomme(e,'Eva'); e.p.wait_for_timeout(600); t('invitation : dans le groupe aussitôt',e.vu('#rkBoard') and membre(e,'POTES') and 'Eva' in e.txt('#rkList'))
    g=tel(entre=True); g.ouvre(); g.js("()=>{const p=JSON.parse(localStorage.getItem('awe.profile'));delete p.groups;p.group='POTES';localStorage.setItem('awe.profile',JSON.stringify(p))}"); g.ouvre(); nomme(g,'Bloqué'); g.p.wait_for_timeout(500); t('joueur bloqué avant la mise à jour : réparé dès son pseudo',membre(g,'POTES'))
    h=tel(); h.ouvre(); nomme(h,'Hugo'); h.onglet('vProfil'); h.onglet('vRank'); h.tap('#rkCreate',1500); cg=h.profil()['group']; t('Profil puis créer : le groupe existe en base',membre(h,cg)); 
    code2=lambda x,c:(x.tap('#rkGs .plus'),x.p.fill('#rkAddC',c),x.tap('#rkAddB',1800)); code2(h,'POTES'); t('2e groupe ajouté, le 1er gardé',membre(h,'POTES') and len(h.profil()['groups'])==2 and h.profil()['group']=='POTES',h.profil())
    a.js("()=>{}"); 
    f=tel(); f.ouvre(); nomme(f,'Faux'); f.onglet('vRank'); code(f,'ZZZZZ'); t('mauvais code : message clair','Aucun groupe' in f.txt('#rkErr')); f.reseau=False; f.p.fill('#rkCode','POTES'); f.tap('#rkJoin'); t('sans réseau : message clair','connexion' in f.txt('#rkErr'))

    print('\n— Tirer pour actualiser')
    joueur('POTES','Nina',99); t('avant : Nina pas encore là','Nina' not in a.txt('#rkList')); n=a.appels.count('group_board')
    tire(a,220,avant=lambda:a.photo('8-tire')); a.p.wait_for_timeout(200); a.photo('9-charge'); a.p.wait_for_timeout(1600); t('tirer actualise : Nina apparaît','Nina' in a.txt('#rkList') and a.appels.count('group_board')==n+1,a.appels.count('group_board')-n); t('la page est revenue en place',a.js("()=>getComputedStyle(document.getElementById('vRank')).translate") in('none','0px','0px 0px'),a.js("()=>getComputedStyle(document.getElementById('vRank')).translate")); t('heure affichée','Mis à jour à' in a.txt('#rkAtT'))
    n=a.appels.count('group_board'); tire(a,45); a.p.wait_for_timeout(900); t('petit geste : rien',a.appels.count('group_board')==n)
    tire(a,-200,y=600); a.p.wait_for_timeout(700); s=a.js("()=>document.getElementById('sc').scrollTop"); t('défiler vers le bas marche toujours',s>20,s)
    n=a.appels.count('group_board'); tire(a,60,y=400); a.p.wait_for_timeout(900); t('liste déjà défilée : remonte sans actualiser',a.appels.count('group_board')==n)
    a.js("()=>document.getElementById('sc').scrollTop=0"); bx=a.p.locator('#rkTabs').bounding_box(); tire(a,8,dx=-180,x=300,y=bx['y']+bx['height']/2); a.p.wait_for_timeout(700); t('glisser les onglets de jeux marche toujours',a.js("()=>document.getElementById('rkTabs').scrollLeft")>40)
    a.reseau=False; tire(a,220); a.p.wait_for_timeout(1700); t('hors ligne : liste gardée et message','Nina' in a.txt('#rkList') and 'connexion' in a.txt('#rkGE')); a.photo('10-hors-ligne'); a.reseau=True
    n=a.appels.count('group_board'); a.tap('#rkRe',1800); t('bouton Actualiser (ordinateur)',a.appels.count('group_board')==n+1 and a.txt('#rkGE')=='',a.txt('#rkGE'))
    n=f.appels.count('group_board'); tire(f,220); f.p.wait_for_timeout(500); t('sans groupe : geste ignoré',f.appels.count('group_board')==n)

    print('\n— Petits écrans, nuit, paysage')
    for nom,k in (('11-petit',dict(taille=(320,568))),('12-nuit',dict(nuit=True)),('13-paysage',dict(taille=(740,360))),('14-ordi',dict(taille=(1280,800)))):
        x=tel(**k); x.ouvre(); x.photo(nom); R=x.js("()=>['whoI','enterK','whoC'].map(i=>{const r=document.getElementById(i).getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth})"); t(nom+' : champ et boutons visibles',all(R),R)
        x.p.locator('#whoI').focus(); x.p.set_viewport_size({'width':x.p.viewport_size['width'],'height':max(200,x.p.viewport_size['height']-300)}); x.p.wait_for_timeout(500); x.photo(nom+'-clavier'); R=x.js("()=>['whoI','enterK'].map(i=>{const r=document.getElementById(i).getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight})"); t(nom+' : clavier ouvert, rien de caché',all(R),R)
    print('\n— Effacer ses données')
    a.onglet('vProfil'); a.p.on('dialog',lambda d:d.accept()); a.p.locator('#datB').scroll_into_view_if_needed(); a.photo('15-donnees'); a.tap('#datB',1200); t('score et groupes effacés en base',not membre(a,'POTES') and sql(f"select count(*) from scores where player_id='{a.profil()['id']}'").stdout.strip()=='0' and a.profil()['groups']==[],a.txt('#datE'))
    a.onglet('vRank'); code(a,'POTES'); t('on peut revenir ensuite',membre(a,'POTES')); a.p.goto(URL+'confidentialite.html'); a.p.wait_for_timeout(300); a.photo('16-confidentialite'); t('page de confidentialité','Confidentialité' in a.txt('h1')); a.ouvre()

    print('\n— Jeux : téléphone couché, mode test caché')
    k=tel(entre=True); k.ouvre(); nomme(k,'Kim'); k.p.goto(URL+'2048/index.html#awe'); k.p.wait_for_timeout(1500); t('droit : pas de message',not k.p.locator('#awe-tour').count())
    k.p.set_viewport_size({'width':844,'height':390}); k.p.wait_for_timeout(700); t('couché : « Tourne ton téléphone »',k.p.locator('#awe-tour').count()==1)
    k.p.set_viewport_size({'width':390,'height':844}); k.p.wait_for_timeout(700); t('redressé : le jeu revient',not k.p.locator('#awe-tour').count())
    o=open(RACINE+'/astromine/index.html',encoding='utf-8').read(); t('Astromine : mode test caché aux joueurs','id="admin" hidden' in o)
    t('aucun appel à Google Fonts',not any('fonts.googleapis' in open(f'{RACINE}/{d}/index.html',encoding='utf-8').read() for d in ('astromine','lumen')))
    er=[y for z in T for y in z.err]; t('aucune erreur JavaScript',not er,er[:3]); nav.close()
print(f'\n{"TOUT EST BON" if not rate else str(rate)+" ÉCHEC(S)"}'); sys.exit(bool(rate))
