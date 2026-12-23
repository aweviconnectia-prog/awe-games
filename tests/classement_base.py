"""Téléphone de test pour le classement : vrai navigateur, vraie base PostgreSQL locale (tests/classement.sh)."""
import functools, http.server, json, os, re, subprocess, threading
RACINE=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT=int(os.environ.get('AWE_PG','5498')); IMG=os.environ.get('AWE_IMG','')
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=RACINE)); threading.Thread(target=srv.serve_forever,daemon=True).start()
URL=f'http://127.0.0.1:{srv.server_port}/'
def sql(q): return subprocess.run(['psql','-h','/tmp','-p',str(PORT),'-U','postgres','-qAtX','-v','ON_ERROR_STOP=1'],input=q,capture_output=True,text=True)
def lit(v): return 'null' if v is None else ('true' if v else 'false') if isinstance(v,bool) else str(v) if isinstance(v,int) else "$awe$"+(v if isinstance(v,str) else json.dumps(v))+"$awe$"
COR={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'}
class Tel:
    def __init__(s,nav,entre=False,nuit=False,taille=(390,844)):
        s.reseau=True; s.appels=[]; s.err=[]; s.retard={}
        s.c=nav.new_context(viewport={'width':taille[0],'height':taille[1]},device_scale_factor=2,has_touch=True,is_mobile=True,locale='fr-FR',service_workers='block')
        s.c.add_init_script("try{"+("localStorage.setItem('awe.entered','1');" if entre else '')+("localStorage.setItem('awe.night','1')" if nuit else '')+"}catch(e){}")
        s.c.route(re.compile(r'^https://'),s.route); s.p=s.c.new_page(); s.p.on('pageerror',lambda e:s.err.append(str(e)))
    def route(s,r):
        m=re.search(r'/rpc/(\w+)$',r.request.url)
        if not m: return r.abort()
        if r.request.method=='OPTIONS': return r.fulfill(status=204,headers=COR)
        if not s.reseau: return r.abort()
        f=m.group(1); s.appels.append(f)
        if f not in ('submit_score','my_groups','group_exists','group_board','group_rename','group_leave','player_delete','save_get','save_head','save_put'): return r.fulfill(status=200,headers=COR,content_type='application/json',body='[]')
        b=json.loads(r.request.post_data)
        o=sql("set role anon;\nselect public.%s(%s);"%(f,','.join(f'{k} => {lit(v)}' for k,v in b.items())))
        return r.fulfill(status=400 if o.returncode else 200,headers=COR,content_type='application/json',body=json.dumps(o.stderr) if o.returncode else {'t':'true','f':'false'}.get(o.stdout.strip(),o.stdout.strip()))
    def ouvre(s,q='',attend=1500): s.p.goto(URL+q,wait_until='load'); s.p.wait_for_timeout(attend)
    def js(s,c,a=None): return s.p.evaluate(c,a)
    def tap(s,sel,attend=600): s.p.locator(sel).first.click(timeout=4000); s.p.wait_for_timeout(attend)
    def onglet(s,v): s.tap(f'#tabs [data-v={v}]')
    def vu(s,sel): return s.p.locator(sel).first.is_visible()
    def txt(s,sel): return s.p.locator(sel).first.inner_text()
    def profil(s): return s.js("()=>JSON.parse(localStorage.getItem('awe.profile')||'{}')")
    def photo(s,n):
        if IMG: s.p.screenshot(path=f'{IMG}/{n}.png')
