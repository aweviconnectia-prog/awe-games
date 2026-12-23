"""« Pas net » dans de vrais navigateurs : deux téléphones affichés, les autres joués par le script, base locale. Lancer : tests/contretype.sh jeu
AWE_IMG=dossier garde les captures. AWE_TETES=dossier donne des portraits aux joueurs (sinon silhouettes)."""
import base64, functools, glob, http.server, json, os, random, re, sys, threading, time, uuid, psycopg
from playwright.sync_api import sync_playwright
RACINE=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); IMG=os.environ.get('AWE_IMG',''); PG=dict(host='/tmp',port=int(os.environ.get('AWE_PG','5498')),user='postgres',dbname='postgres',autocommit=True)
SU=psycopg.connect(**PG); AN=psycopg.connect(**PG); AN.execute('set role anon')
def su(q,*a):
    c=SU.execute(q,a or None); return c.fetchall() if c.description else None
def rpc(f,k,ip='10.0.0.1'):
    AN.execute("select set_config('request.headers',%s,false)",(json.dumps({'x-forwarded-for':ip}),)); n=','.join(f'{x} => %({x})s'+('::jsonb' if isinstance(v,dict) else '::text[]' if isinstance(v,list) else '') for x,v in k.items())
    return AN.execute(f'select public.{f}({n})',{x:json.dumps(v) if isinstance(v,dict) else v for x,v in k.items()}).fetchone()[0]
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=RACINE)); threading.Thread(target=srv.serve_forever,daemon=True).start(); URL=f'http://127.0.0.1:{srv.server_port}/contretype/index.html'
T_=[('data:image/jpeg;base64,'+base64.b64encode(open(f,'rb').read()).decode()) for f in sorted(glob.glob(os.environ.get('AWE_TETES','/rien')+'/*.jpg'))]
rate=0
def t(nom,ok,info=''):
    global rate; rate+=not ok; print(('ok     ' if ok else 'ÉCHEC  ')+nom+('' if ok else f'  → {info}'),flush=True)
class Bot:
    def __init__(s,nom,code,i=0): s.nom=nom; s.jeton=uuid.uuid4().hex*2; s.v=rpc('ct_rejoindre',dict(p_code=code,p_jeton=s.jeton,p_nom=nom,p_avatar=0,p_portrait=T_[i%len(T_)] if T_ else None,p_tutos=['classique','corse'])); s.code=code; s.n=s.v['moi']
    def voir(s): s.v=rpc('ct_voir',dict(p_code=s.code,p_jeton=s.jeton)); return s.v
    def agit(s,quoi,**p): s.voir(); s.v=rpc('ct_agir',dict(p_code=s.code,p_jeton=s.jeton,p_quoi=quoi,p_cle=s.v['cle'],p=p)); return s.v
class Tel:
    k=0
    def __init__(s,nav,nom,taille=(390,844),tutos=('classique','corse'),reduit=False,encoche=False):
        Tel.k+=1; s.nom=nom; s.ip=f'10.1.0.{Tel.k}'; s.net=True; s.recus=[]; s.err=[]; s.c=nav.new_context(viewport={'width':taille[0],'height':taille[1]},device_scale_factor=2,has_touch=True,is_mobile=True,locale='fr-FR',service_workers='block',permissions=['camera'],reduced_motion='reduce' if reduit else 'no-preference')
        s.c.add_init_script("if(!localStorage.getItem('contretype.save'))localStorage.setItem('contretype.save',JSON.stringify({nom:%s,tutos:%s}))"%(json.dumps(nom),json.dumps(list(tutos))))
        s.c.route(re.compile(r'^https://'),s.route); s.c.add_init_script('window.WebSocket=class{constructor(){throw new Error("WebSocket coupé")}}'); s.p=s.c.new_page(); s.p.on('pageerror',lambda e:s.err.append(str(e))); s.p.on('console',lambda m:s.err.append(m.text) if m.type=='error' and 'WebSocket' not in m.text and 'net::' not in m.text and 'Failed to load' not in m.text else None)
    def route(s,r):
        h={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'}; m=re.search(r'/rpc/(ct_\w+)$',r.request.url)
        if not m or not s.net: return r.abort()
        if r.request.method=='OPTIONS': return r.fulfill(status=204,headers=h)
        o=json.dumps(rpc(m.group(1),json.loads(r.request.post_data),s.ip)); s.recus.append(o); return r.fulfill(status=200,headers=h,content_type='application/json',body=o)
    def ouvre(s,q=''): s.p.goto(URL+q,wait_until='load'); s.p.wait_for_timeout(1100)
    def js(s,c,a=None): return s.p.evaluate(c,a)
    def tap(s,sel,ms=350): s.p.locator(sel).first.click(timeout=6000); s.p.wait_for_timeout(ms)
    def att(s,ms): s.p.wait_for_timeout(ms)
    def phase(s,ph,ms=9000): s.p.wait_for_function("ph=>window.PN&&PN.v&&PN.v.phase===ph",arg=ph,timeout=ms); s.att(650)
    def photo(s,n):
        if IMG: s.p.screenshot(path=f'{IMG}/{n}.png')
    def bornes(s): # rien ne dépasse, aucun texte coupé, cibles assez grandes
        return s.js("""()=>{const W=innerWidth,H=innerHeight,R=[];for(const e of document.querySelectorAll('#scene button,#scene h1,#scene p,#scene .tir,#scene .colle,#scene .montre,#scene input,#barre button')){if(e.closest('.defile')||e.closest('#declenche'))continue;const s=getComputedStyle(e);if(s.visibility==='hidden'||!e.offsetWidth)continue;const b=e.getBoundingClientRect();if(b.left<-3||b.right>W+3||b.top<-3||b.bottom>H+3)R.push('hors écran : '+(e.id||e.className||e.tagName)+' '+[b.left,b.top,b.right,b.bottom].map(Math.round));if(e.tagName==='BUTTON'&&!e.classList.contains('tir')&&Math.min(b.width,b.height)<43)R.push('petit : '+(e.id||e.className)+' '+Math.round(b.height))}
          const Z=q=>[...document.querySelectorAll(q)].filter(e=>e.offsetWidth).map(e=>[e.id||e.className,e.getBoundingClientRect()]);const T=Z('#scene .tete h1,#scene .tete p,#scene .tete .colle'),C=Z('#scene .corps .tir,#scene .corps .montre,#scene .corps .feuillet,#scene .corps .papnoir,#scene .vignettes,#scene .viseur,#scene .viseur .pi'),P=Z('#scene .pied>*');for(const[a,x]of C)for(const[b,y]of[...T,...P])if(x.top<y.bottom-3&&y.top<x.bottom-3&&x.left<y.right&&y.left<x.right)R.push('chevauche : '+a+' / '+b+' '+Math.round(Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)));return R}""")
    def verifie(s,n): s.photo(n); b=s.bornes(); t(f'écran {n} ({s.p.viewport_size["width"]}×{s.p.viewport_size["height"]})',not b,b)
def temps(code): su("update ct_salles set fin=clock_timestamp()-interval '1 second' where code=%s",code)
NOMS=['Léa','Sami','Inès','Hugo','Maya','Tom','Chloé','Alexandre','Nina']
def roles(code): return dict(su('select num,role from ct_joueurs where code=%s',code))
def force(code,num,r): # donne un rôle précis à un joueur, pour la capture
    a=su("select num from ct_joueurs where code=%s and role=%s limit 1",code,r)[0][0]; b=roles(code)[num]
    su('update ct_joueurs set role=%s where code=%s and num=%s',b,code,a); su('update ct_joueurs set role=%s where code=%s and num=%s',r,code,num)
def hote(nav,n,mode='classique',taille=(390,844),**k):
    A=Tel(nav,'Clem',taille,**k); A.ouvre(); A.tap('#aC'); A.tap('#pS'); A.tap('#pO',900); code=A.js('()=>Salle.code'); B=[Bot(NOMS[i],code,i) for i in range(n-1)]
    if T_: su('update ct_joueurs set portrait=%s,portrait_le=now() where code=%s and num=1',T_[5%len(T_)],code)
    if mode=='corse': B[0].voir(); A.js("()=>Salle.agir('regler',{mode:'corse'})")
    A.att(2600); return A,code,B
def parle(A,code,B):
    for _ in range(12):
        v=B[0].voir()
        if v['phase']!='parole': break
        q=v['ordre'][v['etape']-1]; next((b.agit('dit') for b in B if b.n==q),None) or A.js("()=>Salle.agir('dit')")

def joue():
  with sync_playwright() as pw:
    nav=pw.chromium.launch(args=['--mute-audio','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required'])
    print('\n— Portrait, code, salon')
    A=Tel(nav,'Clem'); A.ouvre(); A.verifie('accueil'); A.tap('#aC'); A.verifie('portrait'); A.tap('#pP',1200); A.verifie('viseur'); A.tap('#pC',900); A.verifie('pris'); A.tap('#pO',900); code=A.js('()=>Salle.code')
    p=su('select portrait from ct_joueurs where code=%s',code)[0][0]; t('selfie envoyé, 25 Ko au plus',p and len(p)*3/4<25600,len(p or '')); t('selfie jamais écrit sur le téléphone','data:image' not in A.js("()=>JSON.stringify(localStorage)+JSON.stringify(sessionStorage)"))
    X=Tel(nav,'Zoé',(360,640)); X.ouvre(); X.tap('#aR'); X.verifie('code'); X.p.fill('#cI','zzzz2'); X.tap('#cO'); X.tap('#pS'); X.tap('#pO',500); t('code faux : expliqué',code and 'Aucune partie' in X.js("()=>document.getElementById('pE').textContent")); X.att(1800); X.p.fill('#cI',code.lower()); X.tap('#cO'); X.tap('#pS'); X.p.fill('#pN','clem'); X.tap('#pO',700); t('prénom déjà pris : expliqué','déjà pris' in X.js("()=>document.getElementById('pE').textContent")); X.p.fill('#pN','Zoé'); X.tap('#pO',900); X.phase('salon'); X.verifie('salon invité')
    B=[Bot(NOMS[i],code,i) for i in range(8)]; A.att(3000); X.att(1500); A.verifie('salon 10 joueurs'); X.verifie('salon 10 petit écran'); t('10 portraits affichés',A.js("()=>document.querySelectorAll('#scene .tir').length")==10); A.tap('#sG',500); A.tap('[data-v=corse]',700); A.photo('reglages'); t('mode corsé réglé',X.js("()=>Salle.voir().then(()=>PN.v.reglages.mode)")=='corse'); A.tap('#rX'); A.tap('#sI',600); t('QR code et lien',A.js("()=>!!document.querySelector('.qr svg')")); A.photo('invite'); A.js("()=>document.getElementById('feuille').click()")
    print('\n— Une partie corsée à 10, vue par deux téléphones'); tel=[A,X]; nus={A:1,X:2}; S=Bot
    def agis(quoi,**p): [b.agit(quoi,**p) for b in B]
    A.tap('#sL',900); A.p.locator('#sL').click(force=True,timeout=800) if A.p.locator('#sL').count() else None
    vues=set(); fin=False; tick=0
    while not fin and tick<140:
        tick+=1; v=B[0].voir(); ph=v['phase']; viv=[j['n'] for j in v['joueurs'] if j['vivant']]; neuf=ph not in vues; r=roles(code)
        if neuf:
            for T in tel:
                T.phase(ph); T.att(5200 if ph=='elimination' else 700); T.verifie(ph)
            vues.add(ph)
        if ph=='photo':
            for T in tel:
                b=T.p.locator('.feuillet').bounding_box(); T.p.mouse.move(b['x']+80,b['y']+150); t('avant l\'appui : rien à voir',T.js("()=>getComputedStyle(document.querySelector('.tirage')).filter").startswith('brightness(0)')); T.p.mouse.down(); T.att(1500); T.photo('photo tenue'); blanc=T.js("()=>PN.v.prive.image===null"); t('le Blanc voit sa feuille blanche, les autres leur photo',T.js("()=>document.querySelector('.tirage').classList.contains('blanc')")==blanc and blanc==(r[nus[T]]=='blanc')); T.p.mouse.up(); T.att(300); T.tap('#fO',200)
            agis('pret')
        elif ph=='dossier':
            for T in tel:
                if nus[T] in viv and neuf: T.tap('#dO',900); T.verifie('dossier ouvert'); T.tap('#dO',150)
            temps(code)
        elif ph=='parole':
            q=v['ordre'][v['etape']-1]; T=next((T for T in tel if nus[T]==q),None)
            if T: T.p.wait_for_function("e=>PN.v.phase!=='parole'||PN.v.etape>=e",arg=v['etape'],timeout=9000); T.att(300); (T.p.locator('#oO').dblclick(timeout=3000) if T.p.locator('#oO').count() else None); T.att(400)
            else: next(b.agit('dit') for b in B if b.n==q)
        elif ph=='messes':
            for T in tel:
                if nus[T] in viv and neuf:
                    if T.p.locator('.choix').count(): T.tap('.choix',450); T.verifie('phrases'); T.tap('[data-f=blanc]',450); T.verifie('sujet'); T.tap('.choix',900); T.verifie('envoyé')
            temps(code)
        elif ph=='reponse':
            if neuf:
                for T in tel:
                    if nus[T] in viv: T.tap('#rO',200)
            temps(code)
        elif ph in('vote','duel'):
            cible=next((n for n in viv if r[n]=='blanc' and n not in(1,2)),None) or next((n for n in viv if r[n]=='original' and n not in(1,2)),None) or viv[-1]
            if ph=='duel': cible=v['duel'][0]
            for T in tel:
                if nus[T] in viv and neuf and nus[T]!=cible: T.p.locator(f'.choix[data-n="{cible}"]').click(); T.tap('#vO',500); t('vote enregistré',T.js("()=>PN.v.prive&&PN.v.prive.vote")==cible or T.js("()=>PN.v.phase")!=ph); T.verifie('voté')
            [b.agit('vote',n=cible) for b in B if b.n!=cible]; temps(code)
        elif ph=='fin': fin=True
        else: temps(code)
    t('partie finie et toutes les étapes vues',{'photo','dossier','parole','messes','reponse','fuite','debat','vote','elimination','fin'}<=vues,vues)
    for T in tel: t(T.nom+' : aucune erreur',not T.err,T.err[:3])
    # ce que le réseau a vraiment livré à chaque téléphone, avant la fin
    for T in tel:
        mauvais=[]; 
        for o in T.recus:
            d=json.loads(o)
            if not d or d.get('phase') in(None,'salon','fin'): continue
            if any(j['role'] for j in d['joueurs'] if j['vivant']): mauvais.append('rôle')
            if '"vrai"' in o or 'commune' in o: mauvais.append('vérité')
            im=set(re.findall(r'"([tp]\d+[ab])"',o))
            if len(im)>1 and not(d['phase']=='chance' and d['bilan']['grille']==d['moi']): mauvais.append(im)
        t(f'{T.nom} : {len(T.recus)} réponses réseau, aucun secret des autres',not mauvais,mauvais[:3])
    im=A.js("()=>Promise.all([PN.v.resultat.commune,PN.v.resultat.copie].map(i=>new Promise(r=>{const x=new Image();x.onload=()=>r(i+' '+x.naturalWidth);x.onerror=()=>r(i+' absente');x.src=(i[0]==='t'?'essai/':'banque/')+i+'.webp'})))"); t('les deux photos de la banque se chargent',all('absente' not in x for x in im) and (not os.path.exists(RACINE+'/supabase/contretype_banque.sql') or all(x[0]=='p' for x in im)),im)
    A.tap('#zO',1500); t('Rejouer relance tout le monde',A.js("()=>PN.v.partie")==2 and X.js("()=>Salle.voir().then(()=>PN.v.partie)")==2)

    print('\n— Coupures'); X.net=False; X.att(5600); t('réseau coupé : le joueur est prévenu','Connexion coupée' in X.js("()=>document.getElementById('mot').textContent")); X.net=True; X.att(3500); X.ouvre(); X.phase('photo'); t('appli rouverte : retour à la bonne étape',X.js("()=>PN.v.partie")==2); A.p.goto('about:blank'); su("update ct_joueurs set vu=clock_timestamp()-interval '50 seconds' where code=%s and num=1",code); X.js("()=>Salle.voir()"); X.att(600); t("hôte parti : un autre prend la main",X.js("()=>PN.v.hote")!=1)
    [b.voir() for b in B]; X.tap('#bMenu',500); X.photo('pause'); X.tap('#sTitle',500); X.tap('#qO',1600); t('quitter ramène à l\'accueil',X.p.locator('#aC').count()==1); [b.agit('sortir') for b in B]; A.ouvre(); A.att(700); A.js("()=>Salle.sort()"); t('salle vide : selfies effacés',su('select count(*) from ct_joueurs where code=%s',code)[0][0]==0)

    print('\n— Tuto dans une salle'); A=Tel(nav,'Hana',(390,844),tutos=()); A.ouvre(); A.tap('#aC'); A.tap('#pS'); A.tap('#pO',900); code=A.js('()=>Salle.code'); Y=Tel(nav,'Yan',(320,568),tutos=()); Y.ouvre('?salle='+code); t('lien d\'invitation : code déjà rempli',Y.p.locator('#pN').count()==1); Y.verifie('portrait très petit écran'); Y.tap('#pS'); Y.tap('#pO',900); Y.verifie('salon très petit écran'); B=[Bot(NOMS[i],code,i) for i in range(3)]; A.att(2400); A.tap('#sL',1200); A.phase('tuto'); Y.phase('tuto'); A.att(3000)
    a,y=[T.js("()=>({v:FX.niveaux.voix,s:performance.now(),q:document.querySelector('.tsous').textContent,p:!!document.getElementById('tP')})") for T in(A,Y)]; t('sous-titres et bouton Passer sur chaque téléphone',a['q'] and y['q'] and a['p'] and y['p'],(a,y)); t('même phrase au même moment',a['q']==y['q'],(a['q'],y['q'])); A.photo('tuto hôte'); Y.photo('tuto petit écran')
    son=[T.js("()=>FX.niveaux.pos-(Salle.heure()-(PN.v.fin-44000))/1000") for T in(A,Y)]; t("chaque téléphone parle, au même endroit de la voix",all(x is not None and abs(x)<.35 for x in son) and abs(son[0]-son[1])<.2,son); Y.tap('#tP',700); t('Passer : chacun pour soi',Y.js("()=>!Tuto.actif") and A.js("()=>!!Tuto.actif")); Y.verifie('attente du tuto'); A.tap('#tP',500); [b.agit('pret') for b in B]; A.phase('photo'); Y.phase('photo'); Y.verifie('photo très petit écran'); [t(T.nom+' : aucune erreur',not T.err,T.err[:3]) for T in(A,Y)]

    print('\n— Animations réduites'); Z=Tel(nav,'Rim',(375,667),reduit=True); Z.ouvre(); Z.verifie('accueil réduit'); Z.tap('#aT'); Z.tap('#gA',900); t('tuto en images fixes',Z.js("()=>{const f=()=>document.getElementById('tM').style.transform;const a=f();return new Promise(r=>setTimeout(()=>r(a===f()),500))}")); Z.photo('tuto réduit'); Z.tap('#tP'); t('aucune erreur',not Z.err,Z.err)
if __name__=='__main__' and not globals().get('SANS_JOUER'): joue(); print('\n'+('TOUT EST BON' if not rate else f'{rate} ÉCHEC(S)')); sys.exit(bool(rate))
