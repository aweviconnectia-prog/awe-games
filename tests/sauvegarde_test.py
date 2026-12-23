"""Tests de la sauvegarde en ligne, dans un vrai navigateur, avec une vraie base PostgreSQL locale. Lancer : tests/lancer.sh"""
import functools, http.server, json, os, re, subprocess, sys, threading
from playwright.sync_api import sync_playwright
RACINE=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
THREE=os.environ.get('AWE_THREE',''); PORT=int(os.environ.get('AWE_PG','5499')); IMG=os.environ.get('AWE_IMG','')
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=RACINE)); threading.Thread(target=srv.serve_forever,daemon=True).start()
URL=f'http://127.0.0.1:{srv.server_port}/'
def sql(q): return subprocess.run(['psql','-h','/tmp','-p',str(PORT),'-U','postgres','-qAtX','-v','ON_ERROR_STOP=1'],input=q,capture_output=True,text=True)
def lit(v): return 'null' if v is None else ('true' if v else 'false') if isinstance(v,bool) else str(v) if isinstance(v,int) else "$awe$"+(v if isinstance(v,str) else json.dumps(v))+"$awe$"
class Tel:
    """Un téléphone : son propre navigateur vierge, sa propre connexion."""
    n=0
    def __init__(s,nav,nuit=False,taille=(390,844)):
        Tel.n+=1; s.ip=f'10.0.0.{Tel.n}'; s.reseau=True; s.perd=0; s.appels=[]; s.err=[]
        s.c=nav.new_context(viewport={'width':taille[0],'height':taille[1]},device_scale_factor=2,has_touch=True,is_mobile=True,locale='fr-FR',service_workers='block')
        s.c.add_init_script("try{localStorage.getItem('awe.entered')||localStorage.setItem('awe.entered','1')}catch(e){}"+("try{localStorage.setItem('awe.night','1')}catch(e){}" if nuit else ''))
        s.c.route(re.compile(r'^https://'),s.route); s.p=s.c.new_page(); s.p.on('pageerror',lambda e:s.err.append(str(e)))
    def route(s,r):
        u=r.request.url
        m=re.search(r'/rpc/(\w+)$',u)
        if m and r.request.method=='OPTIONS': return r.fulfill(status=204,headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'})
        if m:
            if not s.reseau: return r.abort()
            f=m.group(1)
            if not f.startswith('save_'): return r.fulfill(status=200,headers={'access-control-allow-origin':'*'},content_type='application/json',body='[]')
            b=json.loads(r.request.post_data); s.appels.append(f)
            o=sql("select set_config('request.headers','{\"x-forwarded-for\":\"%s\"}',false) \\g /dev/null\nset role anon;\nselect public.%s(%s);"%(s.ip,f,','.join(f'{k} => {lit(v)}' for k,v in b.items())))
            if s.perd and f=='save_put': s.perd-=1; return r.abort()
            return r.fulfill(status=200 if not o.returncode else 400,headers={'access-control-allow-origin':'*'},content_type='application/json',body=o.stdout.strip() or json.dumps(o.stderr))
        m=re.search(r'three@0\.160\.0/(.+)$',u) if THREE else None
        f=THREE+'/three/'+m.group(1) if m else THREE+'/three-r128/build/three.min.js' if THREE and 'three.js/r128' in u else ''
        if f and os.path.isfile(f): return r.fulfill(status=200,path=f,headers={'access-control-allow-origin':'*'},content_type='text/javascript')
        return r.abort()
    def ouvre(s,attend=2300): s.p.goto(URL,wait_until='load'); s.p.wait_for_timeout(attend)
    def js(s,c,a=None): return s.p.evaluate(c,a)
    def pose(s,o): s.js("o=>{for(const k in o)localStorage.setItem(k,typeof o[k]==='string'?o[k]:JSON.stringify(o[k]))}",o)
    def lit(s): return s.js("()=>Object.fromEntries(Object.keys(localStorage).map(k=>[k,localStorage.getItem(k)]))")
    def code(s): return (s.js("()=>AWESave.etat().S")or{}).get('code')
    def etat(s): return s.js("()=>AWESave.etat().etat")
    def profil(s): s.js("()=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close());document.getElementById('me').click()}"); s.p.wait_for_timeout(500)
    def tap(s,sel): s.p.locator(sel).first.click(); s.p.wait_for_timeout(700)
    def passe(s,q='ouvre'): s.js("q=>AWESave.passe(q)",q); s.p.wait_for_timeout(1200)
    def entre(s,code): s.profil(); s.tap('[data-a=entre]'); s.p.fill('#svI',code); s.p.locator('#svOk').click(); s.p.wait_for_timeout(1300)
    def photo(s,nom):
        if IMG: s.p.screenshot(path=f'{IMG}/{nom}.png')
rate=0
def t(nom,ok,info=''):
    global rate; rate+=not ok; print(('ok     ' if ok else 'ÉCHEC  ')+nom+('' if ok else f'  → {info}'),flush=True)
LV=lambda n,v=3:{str(i):v for i in range(1,n+1)}
PARTIE={'astromine3d-save-v1':{'v':40,'up':{'a':1},'q':12,'money':5400,'note':'é « ’ 🚀'},'astromine3d-save-v1-slot1':{'t':1,'d':{'up':{}}},'astromine3d-options':{'m':.5},
 'karcher.save':{'m':[{'stars':3},{'stars':2}]},'prisme.save':{'best':31},'prisme.best':'31','elixir.save':{'lvl':8,'stars':LV(7),'max':8},'maquette.save':{'q':2,'best':{'1':90,'2':60}},
 'argile.save':{'order':4,'best':{'a':91}},'ricochet2.save':{'lvl':5,'stars':LV(4),'crown':{'1':True}},'lumen_settings':{'level':6,'lumens':40,'stars':LV(5)},'lumen_tipcube':True,
 'pleinciel.v1':{'best':1200,'coins':9},'helios.save':{'tables':{'helios':{'best':2500000}}},'petitbac.save':{'best':95},'pbac_record':95,'pbac_cats':['Ville'],
 'g2048.save':{'best':9000,'top':1024},'sudoku.save':{'done':[2,1],'stars':[3,2]},'morpion.save':{'win':[6,1]},'motscroises.save':{'done':[[3,2],[1]]},'contretype.save':{'parties':4,'gagnees':3},
 'awe.stats':{'g':{'lumen':{'t':4000,'n':6,'last':1766400000000}},'days':{'2026-12-20':300}},'awe.achats':['sweat-3'],'awe.look':'2','awe.outfits.v1':[1],'awe.fav':['lumen'],'awe.retour.ids':['x'],'awe.regles.lumen':'1',
 'awe.profile':{'id':'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','secret':'s'*72,'name':'Clem','avatar':3,'group':'','groups':[],'created':1}}
AUTRES={'awe.night':'1','awe.sel':'lumen','awe.save.prop':{'n':1,'t':4e12}}
def joue(tel,lvl): tel.pose({'lumen_settings':{'level':lvl,'lumens':lvl,'stars':LV(lvl)}}); tel.js("()=>{const p=AWEC.profile();if(!p.name){p.name='Test';AWEC.saveProfile(p)}}")  # v13.1 : le pseudo est obligatoire, un joueur qui a joué en a un

with sync_playwright() as pw:
    nav=pw.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio'])
    seul=sys.argv[1:]
    if not seul or 'jeux' in seul:
        print('\n— Chaque jeu : aucune clé oubliée')
        from_js=None; a=Tel(nav); a.ouvre(); J=a.js("()=>AWEC.ALL.map(k=>[k,AWEC.G[k].url])"); reg=a.js("()=>Object.keys(AWESave.JEUX)")
        t('les 16 jeux sont dans la liste',sorted(k for k,_ in J)==sorted(reg),set(k for k,_ in J)^set(reg))
        for k,u in J:
            b=Tel(nav); b.ouvre(300); b.p.goto(URL+u,wait_until='load'); b.p.wait_for_timeout(2500)
            for x,y in ((195,560),(195,640),(195,700),(195,480),(120,400),(270,420)): b.p.mouse.click(x,y); b.p.wait_for_timeout(350)
            b.p.wait_for_timeout(2500); b.ouvre(400); L=b.lit(); inc=[c for c in L if not b.js("k=>AWESave.connue(k)",c)]
            t(f'{k} ({len([c for c in L if not c.startswith("awe.")])} clé(s) écrite(s))',not inc,inc)
            if k=='astromine': print('       poids Astromine en début de partie :',sum(len(v) for c,v in L.items() if c.startswith('astromine')),'caractères')
            b.c.close()
        a.c.close()
    if not seul or 'enligne' in seul:
        print('\n— Aller-retour complet')
        a=Tel(nav); a.ouvre(); a.pose({**PARTIE,**AUTRES}); a.ouvre(); a.profil(); a.p.locator('#svCard').scroll_into_view_if_needed(); a.photo('1-sans-code')
        t('rien ne part sans code',not a.appels,a.appels)
        a.tap('[data-a=cree]'); a.p.wait_for_timeout(1000); c=a.code(); a.p.locator('#svCard').scroll_into_view_if_needed(); a.photo('2-avec-code')
        t('code créé et partie enregistrée',bool(re.fullmatch('[A-HJKMNP-Z2-9]{12}',c or '')) and a.etat()=='ok',(c,a.etat()))
        d=json.loads(sql('select data from saves').stdout)['k']; t('réglages du téléphone non envoyés',not {'awe.night','awe.sel','awe.save.prop','awe.save','awe.tel','awe.entered'}&set(d),list(d))
        b=Tel(nav); b.ouvre(); b.entre(c.lower()); b.p.wait_for_timeout(2500); x,y=a.lit(),b.lit()
        dif=[k for k in PARTIE if x.get(k)!=y.get(k)]; t('tout revient sur un téléphone vierge',not dif,dif)
        t('classement, jetons et Vestiaire suivent',json.loads(y['awe.profile'])['secret']=='s'*72 and y['awe.achats']==x['awe.achats'])
        t('téléphone neuf : pas de « partie d\'avant » vide','awe.secours' not in y)
        t('réglages du nouveau téléphone gardés',y.get('awe.night')!='1' and b.code()==c)
        print('\n— Deux téléphones')
        joue(a,9); a.passe('cache'); t('envoi quand l\'appli passe en arrière-plan',a.etat()=='ok',a.etat())
        b.ouvre(4500); t('l\'autre téléphone prend la suite tout seul',json.loads(b.lit()['lumen_settings'])['level']==9,b.lit()['lumen_settings'])
        joue(a,12); a.passe(); joue(b,10); b.ouvre(3500); b.photo('3-choix'); t('les deux ont avancé : le joueur choisit',b.p.locator('#svF[open] #svA').count()==1 and b.etat()=='choix',b.etat())
        t('rien écrasé avant le choix',json.loads(b.lit()['lumen_settings'])['level']==10 and 'level": 12' in sql('select data from saves').stdout.replace('\\"','"').replace('level":12','level": 12'))
        b.tap('#svA'); b.p.wait_for_timeout(900); t('garder ce téléphone',b.etat()=='ok' and json.loads(b.js("()=>JSON.parse(localStorage.getItem('awe.secours')).k.lumen_settings"))['level']==12,b.etat())
        a.ouvre(4500); t('le premier téléphone suit ce choix',json.loads(a.lit()['lumen_settings'])['level']==10)
        joue(a,20); a.passe(); joue(b,15); b.ouvre(3500); b.tap('#svB'); b.p.wait_for_timeout(2500); t('garder l\'autre téléphone',json.loads(b.lit()['lumen_settings'])['level']==20)
        b.profil(); b.tap('[data-a=secours]'); b.photo('4-partie-avant'); b.tap('#svOk'); b.p.wait_for_timeout(3500); t('revenir à la partie d\'avant, puis l\'enregistrer',json.loads(b.lit()['lumen_settings'])['level']==15 and b.etat()=='ok',b.etat())
        a.ouvre(4500); joue(a,21)
        print('\n— Réseau')
        a.reseau=False; a.passe(); t('hors ligne : on continue, sans erreur',a.etat()=='reseau' and json.loads(a.lit()['lumen_settings'])['level']==21,a.etat()); a.profil(); a.p.locator('#svCard').scroll_into_view_if_needed(); a.photo('5-hors-ligne')
        a.reseau=True; a.js("()=>dispatchEvent(new Event('online'))"); a.p.wait_for_timeout(1500); t('envoi au retour du réseau',a.etat()=='ok',a.etat())
        joue(a,22); a.perd=1; a.passe(); per=a.etat(); joue(a,23); a.passe(); t('réponse perdue en route : pas de faux conflit',per=='reseau' and a.perd==0 and a.etat()=='ok',(per,a.etat()))
        n=len(a.appels); a.passe('cache'); t('rien n\'est envoyé si rien n\'a changé',len(a.appels)==n)
        print('\n— Erreurs')
        d=Tel(nav); d.ouvre(); d.entre('ABC'); t('code trop court',"12 caractères" in d.p.locator('.svE').inner_text()); d.p.fill('#svI','ABCD-EFGH-JKM0'); d.tap('#svOk'); t('caractère interdit','jamais' in d.p.locator('.svE').inner_text())
        d.p.fill('#svI','ZZZZ-ZZZZ-ZZZZ'); d.p.locator('#svOk').click(); d.p.wait_for_timeout(1000); d.photo('6-mauvais-code'); t('code inconnu','Aucune partie' in d.p.locator('.svE').inner_text(),d.p.locator('.svE').inner_text())
        d.js("()=>document.getElementById('svF').close()"); joue(d,3); av=d.lit()['lumen_settings']; d.entre(c); d.photo('7-remplacer'); t('demande avant de remplacer une partie',d.p.locator('.svK').count()==2)
        d.js("()=>{let s='x'.repeat(1<<20),i=0;for(;s.length>200;){try{localStorage.setItem('zz'+i++,s)}catch(e){s=s.slice(s.length/2)}}}"); d.tap('#svOk'); t('mémoire pleine : rien n\'est perdu','pleine' in d.p.locator('.svE').inner_text() and d.lit()['lumen_settings']==av and not d.code())
        d.js("()=>Object.keys(localStorage).filter(k=>k.startsWith('zz')).forEach(k=>localStorage.removeItem(k))"); d.tap('#svOk'); d.p.wait_for_timeout(2500); t('puis reprise une fois la place libérée',d.code()==c and json.loads(d.lit()['lumen_settings'])['level']==23)
        d.profil(); d.tap('[data-a=secours]'); d.tap('#svOk'); d.p.wait_for_timeout(3500); t('revenir à l\'ancienne partie la détache du code',d.lit()['lumen_settings']==av and not d.code() and 'level": 23' in sql('select data from saves').stdout.replace('\\"','"').replace('level":23','level": 23'))
        sql("update saves set data=jsonb_set(data,'{v}','2')"); e=Tel(nav); e.ouvre(); e.entre(c); t('format plus récent refusé proprement','illisible' in e.p.locator('.svE').inner_text()); sql("update saves set data=jsonb_set(data,'{v}','1')")
        print('\n— Effacer et proposer')
        a.profil(); a.tap('[data-a=efface]'); a.tap('#svOk'); a.p.wait_for_timeout(800); t('copie en ligne effacée, partie gardée',sql('select count(*) from saves').stdout.strip()=='0' and not a.code() and json.loads(a.lit()['lumen_settings'])['level']==23)
        joue(b,30); b.ouvre(3500); t('l\'autre téléphone le sait et garde sa partie',b.etat()=='effacee' and not b.code() and json.loads(b.lit()['lumen_settings'])['level']==30,b.etat())
        f=Tel(nav); f.ouvre(4500); t('nouveau joueur : aucune proposition',not f.p.locator('#svF[open]').count())
        joue(f,5); f.ouvre(6500); f.photo('8-proposition'); t('après 15 étoiles : proposition',f.p.locator('#svF[open]').count()==1); f.tap('#svF [data-x]'); f.ouvre(6500); t('pas répétée aussitôt',not f.p.locator('#svF[open]').count())
        g=Tel(nav,True,(320,568)); g.ouvre(); joue(g,5); g.ouvre(6500); g.tap('#svOk'); g.p.wait_for_timeout(900); g.photo('9-code-nuit-petit'); t('code affiché en entier sur petit écran',g.js("()=>{const o=document.querySelector('#svF .svC');return o.scrollWidth<=o.clientWidth}"))
        g.profil(); g.p.locator('#svCard').scroll_into_view_if_needed(); g.photo('10-profil-nuit-petit')
        er=[x for z in (a,b,d,e,f,g) for x in z.err]; t('aucune erreur JavaScript',not er,er[:3])
    nav.close()
print(f'\n{"TOUT EST BON" if not rate else str(rate)+" ÉCHEC(S)"}'); sys.exit(bool(rate))
