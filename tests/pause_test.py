"""Menu pause commun (v14) : mêmes boutons, mêmes réglages, dessin figé en pause, dans tous les jeux.
Besoins : Playwright, et three.js en local (AWE_THREE = dossier node_modules avec three@0.160 et three-r128). Lancer : python3 tests/pause_test.py [jeux…]"""
import json, os, re, sys
from classement_base import *
from playwright.sync_api import sync_playwright
NM=os.environ.get('AWE_THREE','/tmp/three/node_modules')+'/'; rate=0
def t(n,ok,i=''):
    global rate; rate+=not ok
    if not ok or os.environ.get('TOUT'): print(('  ok     ' if ok else '  ÉCHEC  ')+n+('' if ok else f'  → {i}'),flush=True)
class J(Tel):
    def route(s,r):
        u=r.request.url; m=re.search(r'three@0\.160\.0/(.+)$',u); f=NM+'three/'+m.group(1) if m else NM+'three-r128/build/three.min.js' if 'three.js/r128' in u else ''
        return r.fulfill(status=200,path=f,headers=COR,content_type='text/javascript') if f and os.path.isfile(f) else r.abort()
LANCE={'karcher':"()=>document.getElementById('bPlay').click()",'elixir':"()=>document.getElementById('bPlay').click()",'maquette':"()=>document.getElementById('bPlay').click()",'argile':"()=>document.getElementById('bPlay').click()",'helios':"()=>document.getElementById('bPlay').click()",
 '2048':"()=>document.getElementById('bPlay').click()",'sudoku':"()=>document.getElementById('bPlay').click()",'morpion':"()=>document.getElementById('bPlay').click()",'motscroises':"()=>document.getElementById('bPlay').click()"}
VU="()=>[...document.querySelectorAll('#set .setr span,#set .setb button')].filter(e=>e.offsetParent&&!e.closest('.gone')).map(e=>e.textContent)"
tous='astromine karcher prisme elixir maquette argile ricochet helios petitbac 2048 sudoku morpion motscroises contretype'.split()
with sync_playwright() as pw:
    nav=pw.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio'])
    for j in sys.argv[1:] or tous+['megajump','lumen']:
        x=J(nav,True); x.c.add_init_script("navigator.vibrate=p=>{(window.__v=window.__v||[]).push(p);return true};window.__n=0;const _r=requestAnimationFrame;window.requestAnimationFrame=f=>_r(t=>{__n++;f(t)})")
        x.p.goto(URL+'retours/index.html'); x.js("()=>{localStorage.setItem('awe.profile',JSON.stringify({id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',secret:'s'.repeat(72),name:'Clem',avatar:3,group:'',groups:[]}));localStorage.setItem('awe.retour.jeu',Date.now());for(const g of ['astromine','karcher','prisme','elixir','maquette','argile','ricochet','helios','petitbac','g2048','sudoku','morpion','motscroises','contretype','megajump','lumen'])localStorage.setItem('awe.regles.'+g,'1')}")
        x.err.clear(); x.p.goto(URL+j+'/index.html#awe',wait_until='load'); x.p.wait_for_timeout(2500); print(j,flush=True)
        def anime():
            a=x.js('()=>__n'); x.p.wait_for_timeout(900); return x.js('()=>__n')-a
        try:
            if j in('megajump','lumen'):
                if j=='megajump': x.p.locator('#bPlay').click(); x.js("()=>new Promise(r=>{let n=0;const k=setInterval(()=>{const b=document.getElementById('bPause');b.click();if(document.getElementById('sPause').classList.contains('on')||++n>150){clearInterval(k);r()}},80)})"); P='#sPause button'
                else: x.p.locator('#menu .btn').first.click(); x.p.wait_for_timeout(2500); x.js("()=>{document.querySelectorAll('.rok').forEach(b=>b.click());document.getElementById('gPause').click()}"); P='#mPause button'
                x.p.wait_for_timeout(1500); L=[q for q in x.p.locator(P).all_inner_texts() if q]; print('  ',L); n=anime(); t('dessin figé en pause',n<=1,n); x.photo('p-'+j); t('menu complet',len(L)>=7 and 'recommencer' in L[1].lower(),L)
                x.js("()=>AWE.volSet('g',.5)"); t('volume général commun',x.js("()=>JSON.parse(localStorage.getItem('awe.vol')).g")==.5)
                x.js(f"()=>document.getElementById('{'bResume' if j=='megajump' else 'pResume'}').click()"); x.p.wait_for_timeout(2600); t('le jeu repart',anime()>0)
            else:
                if j=='astromine': pass
                else:
                    x.js("()=>AWE.open()"); x.p.wait_for_timeout(500); L=x.js(VU); t('au titre : réglages complets',all(k in L for k in('Général','Musique','Effets','Vibrations','Fermer','Signaler un bug')) and 'Recommencer' not in L,L); x.js("()=>document.getElementById('sResume').click()")
                if j in LANCE: x.js(LANCE[j]); x.p.wait_for_timeout(1800); x.js("()=>document.querySelectorAll('.rok').forEach(b=>b.click())"); x.p.wait_for_timeout(700)
                elif j=='prisme': x.p.mouse.click(195,430); x.p.wait_for_timeout(1200)
                elif j=='ricochet': x.p.get_by_role('button',name=re.compile('^jouer$',re.I)).first.click(); x.p.wait_for_timeout(1200)
                elif j=='petitbac': x.p.get_by_text('Solo contre la montre').click(); x.p.wait_for_timeout(500); x.js("()=>startGame()"); x.p.wait_for_timeout(2500)
                elif j=='contretype': t('aucune erreur',not x.err,x.err[:2]); x.c.close(); continue
                x.js("()=>AWE.open()"); x.p.wait_for_timeout(1300); L=x.js(VU); print('  ',L); x.photo('p-'+j)
                t('ordre du menu pause',L[0]=='Reprendre' and (j=='astromine' or L[1]=='Recommencer') and 'Réglages' in L and L[-1]=='← AWE Games' and 'Musique' not in L,L); n=anime(); t('dessin figé en pause',n<=1,n)
                h=x.js("()=>{const c=document.querySelector('#set .setc').getBoundingClientRect();return [c.top,c.bottom,innerHeight]}"); t('panneau dans l\'écran',h[0]>=0 and h[1]<=h[2],h)
                x.js("()=>document.getElementById('sSet').click()"); x.p.wait_for_timeout(300); L=x.js(VU); x.photo('r-'+j); t('réglages : sons et vibrations, un seul de chaque',all(L.count(k)==1 for k in('Général','Musique','Effets','Vibrations')) and L[-1]=='Retour',L)
                x.js("()=>{const v=document.getElementById('vG');v.value=50;v.oninput()}"); t('volume général enregistré',x.js("()=>{const v=JSON.parse(localStorage.getItem('awe.vol'));return v.g===.5&&Math.abs(AWE.gain('m')-v.m*v.m*.25)<.001}"),x.js("()=>AWE.gain('m')"))
                x.js("()=>{window.__v=[];document.getElementById('awe-vib').click();navigator.vibrate(9)}"); t('vibrations coupées partout',x.js("()=>window.__v.length")==0)
                x.js("()=>document.getElementById('sResume').click()"); x.p.wait_for_timeout(200); t('« Retour » revient à la pause',x.js(VU)[0]=='Reprendre')
                if j!='astromine':
                    x.js("()=>document.getElementById('sAgain').click()"); t('recommencer demande confirmation',x.js("()=>AWE.isOpen&&document.getElementById('sAgain').textContent")=='Toucher encore pour confirmer'); x.js("()=>document.getElementById('sAgain').click()"); x.p.wait_for_timeout(900); t('recommencer relance une partie',not x.js("()=>AWE.isOpen")); x.photo('s-'+j)
                else: x.js("()=>document.getElementById('sResume').click()")
                if j in('astromine','karcher','prisme','elixir','maquette','argile','helios','ricochet'): t('le jeu repart',anime()>0)
        except Exception as e: t('déroulé',False,str(e)[:200])
        t('aucune erreur JavaScript',not x.err,x.err[:3]); x.c.close()
    # Prisme : retour au menu principal depuis la pause
    x=J(nav,True); x.p.goto(URL+'retours/index.html'); x.js("()=>localStorage.setItem('awe.regles.prisme','1')"); x.p.goto(URL+'prisme/index.html#awe'); x.p.wait_for_timeout(2500); x.p.mouse.click(195,430); x.p.wait_for_timeout(900); x.js("()=>AWE.open()"); x.p.wait_for_timeout(900); x.js("()=>document.getElementById('sTitle').click()"); x.p.wait_for_timeout(1500); x.photo('prisme-titre'); t('Prisme : menu principal',x.js("()=>!document.getElementById('title').classList.contains('hide')") and not x.err,x.err)
    nav.close()
print('\nTOUT EST BON' if not rate else f'\n{rate} ÉCHEC(S)'); sys.exit(bool(rate))
