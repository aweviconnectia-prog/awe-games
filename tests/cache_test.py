"""Cache hors ligne : une mise à jour ne retélécharge que ce qui a changé, et les jeux s'ouvrent sans réseau. Lancer : python3 tests/cache_test.py"""
import functools, http.server, os, re, shutil, subprocess, sys, tempfile, threading
from playwright.sync_api import sync_playwright
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D=tempfile.mkdtemp()+'/app'
shutil.copytree(R,D,ignore=shutil.ignore_patterns('.git','__pycache__','test','banque')); outil=lambda:subprocess.check_output([sys.executable,R+'/outils/cache.py',D],text=True).strip()
vu=[]; coupe=[False]
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
    def do_GET(s):
        if coupe[0]: s.connection.close(); return
        p=s.path.split('?')[0].lstrip('/'); f=os.path.join(D,p); vu.append((p,os.path.getsize(f) if os.path.isfile(f) else 0)); super().do_GET()
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=D)); threading.Thread(target=srv.serve_forever,daemon=True).start(); U=f'http://127.0.0.1:{srv.server_port}/'
rate=0
def t(n,ok,i=''):
    global rate; rate+=not ok; print(('ok     ' if ok else 'ÉCHEC  ')+n+('' if ok else f'  → {i}'),flush=True)
mo=lambda:sum(o for _,o in vu)/1e6
ATT="""async()=>{const g=await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});await g.update();for(let i=0;i<300;i++){if(!g.installing&&!g.waiting&&g.active&&g.active.state==='activated')break;await new Promise(r=>setTimeout(r,100))}return (await caches.keys()).sort()}"""
with sync_playwright() as pw:
    n=pw.chromium.launch(); c=n.new_context(); c.route(re.compile('^https://'),lambda r:r.abort()); p=c.new_page(); outil()
    p.goto(U+'retours/index.html'); vu.clear(); k=p.evaluate(ATT); a=mo(); print(f'       première visite : {a:.1f} Mo'); t('un seul cache d\'appli',len([x for x in k if 'medias' not in x])==1,k)
    p.goto(U+'retours/index.html'); M='elixir/music/m1.mp3'; p.evaluate("u=>fetch('/'+u).then(r=>r.blob())",M); p.wait_for_timeout(800); vu.clear()
    r=p.evaluate("async u=>{const r=await fetch('/'+u,{headers:{Range:'bytes=100-299'}});return [r.status,r.headers.get('content-range'),(await r.arrayBuffer()).byteLength]}",M); t('musique servie par morceaux depuis le téléphone',r[0]==206 and r[2]==200 and not vu,(r,vu))
    open(D+'/img/home/lumen.jpg','ab').write(b'0'); open(D+'/awe-core.js','a').write('\n'); outil(); vu.clear(); k=p.evaluate(ATT); f=sorted({x for x,_ in vu if x!='sw.js'}); print(f'       mise à jour : {mo():.2f} Mo, fichiers : {f}')
    t('mise à jour : seulement les fichiers modifiés',f==['awe-core.js','img/home/lumen.jpg'],f[:9]); vu.clear(); r=p.evaluate("u=>fetch('/'+u).then(r=>r.blob()).then(b=>b.size)",M); t('la musique est gardée après la mise à jour',not vu,vu)
    open(D+'/'+M,'ab').write(b'0'); outil(); p.evaluate(ATT); vu.clear(); p.evaluate("u=>fetch('/'+u).then(r=>r.blob())",M); t('une musique modifiée est bien reprise',[x for x,_ in vu]==[M],vu)
    s=open(D+'/sw.js',encoding='utf-8').read(); s=re.sub(r"(const CACHE='awegames-v)(\d+)",lambda m:m[1]+str(int(m[2])+1),s); open(D+'/sw.js','w',encoding='utf-8').write(s); vu.clear(); p.evaluate(ATT); t('numéro changé à la main : tout est repris, jamais faux',len({x for x,_ in vu})>200,len(vu))
    outil(); p.evaluate(ATT); p.goto(U+'index.html'); coupe[0]=True
    for j in ('index.html','2048/index.html','sudoku/index.html','karcher/index.html'):
        try: p.goto(U+j,wait_until='load'); ok=bool(p.evaluate("()=>document.title&&!!(window.AWE||window.AWEC)"))
        except Exception as e: ok=False
        t('sans réseau : '+j,ok)
    n.close()
print('\nTOUT EST BON' if not rate else f'\n{rate} ÉCHEC(S)'); shutil.rmtree(os.path.dirname(D),ignore_errors=True); sys.exit(bool(rate))
