"""Vérifications d'interface de Quai Pop dans un vrai navigateur (Chrome headless, écran tactile simulé).

Prérequis : python3, playwright (pip install playwright) et un Chrome/Chromium.
Lancer depuis la racine du dépôt :  python3 quai-pop/tests/ui_check.py [--chrome /chemin/vers/chrome]
Le script sert le dépôt en local, joue de vrais taps et affiche un bilan OK / ÉCHEC par vérification.
"""
import asyncio, json, os, sys, threading, http.server, socketserver, functools

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CHROME = sys.argv[sys.argv.index('--chrome') + 1] if '--chrome' in sys.argv else None
PORT = 8799
results = []

def check(name, cond, detail=''):
    results.append((name, bool(cond), detail))
    print(('OK     ' if cond else 'ÉCHEC  ') + name + (('  — ' + str(detail)) if detail and not cond else ''))

def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Quiet, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(('127.0.0.1', PORT), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv

async def main():
    from playwright.async_api import async_playwright
    srv = serve()
    url = f'http://127.0.0.1:{PORT}/quai-pop/index.html?test'
    async with async_playwright() as p:
        kw = {'args': ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']}
        if CHROME: kw['executable_path'] = CHROME
        b = await p.chromium.launch(**kw)
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True)
        pg = await ctx.new_page()
        errors, external = [], []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'quai-pop' in pg.url else None)
        pg.on('request', lambda r: external.append(r.url) if not r.url.startswith(f'http://127.0.0.1:{PORT}/') else None)
        ev = lambda js: pg.evaluate('()=>' + js)

        async def storage(js):
            # écrit le stockage depuis une autre page du site : le jeu sauvegarde en se fermant et l'écraserait
            await pg.goto(f'http://127.0.0.1:{PORT}/README.md'); await pg.evaluate('()=>{' + js + '}')
            await pg.goto(url); await pg.wait_for_function('()=>window.QP_TEST&&QP_TEST.G',timeout=20000); await pg.wait_for_timeout(200)

        async def fresh():
            await storage('localStorage.clear()')

        async def tap(i, wait=True):
            r = await ev(f'QP_TEST.busRect({i})'); Z = (await ev('QP_TEST.GEO()'))['Z']
            await pg.touchscreen.tap(r['x'] + r['w'] / 2, r['y'] + r['h'] / 2 - Z)   # centre du toit
            if wait: await settle()

        async def settle(real=False):
            # real=True : on laisse l'animation se terminer d'elle-même ; sinon on rattrape tout de suite l'état logique
            if real:
                for _ in range(600):
                    if not await ev('QP_TEST.locked()'): break
                    await pg.wait_for_timeout(50)
            else:
                await ev('QP_TEST.fastForward()')
            await pg.wait_for_timeout(80)

        on = lambda sel: ev(f"document.getElementById('{sel}').classList.contains('on')")
        sol = lambda n: ev(f'QP_DATA.LEVELS[{n}-1].solutionLoop')

        # 1. première ouverture
        await fresh()
        check('rendu 3D (three.js local) actif', await ev('QP_TEST.use3D') is True)
        check('première ouverture : niveau 1 chargé directement', await ev('QP_TEST.G.id') == 1)
        check('conseil « bus turquoise » affiché', 'turquoise' in (await ev("document.getElementById('tipT').textContent")) and await on('tip'))
        check('Annuler désactivé sans historique', await ev("document.getElementById('bUndo').disabled"))
        r0 = await ev('QP_TEST.V.rot'); await pg.wait_for_timeout(700)
        check('la boucle tourne toute seule', await ev('QP_TEST.V.rot') != r0)

        # 2. bus bloqué
        await tap(2, wait=False); await pg.wait_for_timeout(40)
        check('tap sur un bus bloqué : aucun coup joué', await ev('QP_TEST.G.moves.length') == 0)
        lb = await ev('QP_TEST.lastBlocked')
        check('tap sur un bus bloqué : oscillation, obstacle 1 surligné, marque de contact', lb and lb['id'] == 2 and lb['blocker'] == 1 and sorted(lb['fx']) == ['block', 'contact', 'shake'], lb)

        # 3. triple tap : un seul coup ; l'animation réelle va jusqu'au bout
        r = await ev('QP_TEST.busRect(0)'); Z = (await ev('QP_TEST.GEO()'))['Z']
        x, y = r['x'] + r['w'] / 2, r['y'] + r['h'] / 2 - Z
        await pg.touchscreen.tap(x, y); await pg.touchscreen.tap(x, y); await pg.touchscreen.tap(x, y)
        check('triple tap sur le même bus : un seul coup', await ev('QP_TEST.G.moves.length') == 1)
        await pg.wait_for_timeout(500)
        check('pendant la montée : des voyageurs sautent vers le bus', await ev('QP_TEST.V.flyers.length>0||QP_TEST.V.boarded>0||QP_TEST.locked()'))
        await settle(real=True)
        v = await ev('({b:QP_TEST.V.boarded,dock:QP_TEST.V.dock.filter(Boolean).length,same:QP_TEST.V.loop.map(s=>s.c).join()===QP_TEST.G.state.slots.join(),sup:QP_TEST.V.sup,pos:QP_TEST.G.state.pos})')
        check('animation terminée : 24 voyageurs montés, bus reparti, boucle de nouveau pleine', v['b'] == 24 and v['dock'] == 0 and v['same'] and v['sup'] == v['pos'], v)
        check('progression affichée 24 / 96', '24 / 96' in await ev("document.getElementById('progT').textContent"))

        # 4. pression prolongée : inspection sans jouer
        r = await ev('QP_TEST.busRect(1)')
        await pg.mouse.move(r['x'] + r['w'] / 2, r['y'] + r['h'] / 2 - Z); await pg.mouse.down()
        for _ in range(60):   # le rendu logiciel des tests peut retarder le minuteur de 380 ms
            await pg.wait_for_timeout(100)
            if await ev("document.getElementById('toast').classList.contains('on')"): break
        toast = await ev("document.getElementById('toast').textContent")
        await pg.mouse.up(); await pg.wait_for_timeout(100)
        check('pression prolongée : lecture couleur / direction / capacité', '24 places' in toast and 'nord' in toast, toast)
        check('relâcher après inspection ne joue pas', await ev('QP_TEST.G.moves.length') == 1)

        # 5. on enchaîne les bus sans attendre, puis victoire
        for i in (1, 2, 3): await tap(i, wait=False)
        check('taps enchaînés pendant les animations : 4 coups joués', await ev('QP_TEST.G.moves.length') == 4 and await ev('QP_TEST.G.state.status') == 'won')
        await settle(real=True); await pg.wait_for_timeout(700)
        check('victoire niveau 1 : écran affiché après la dernière montée', await on('win'))
        sv = await ev('QP_TEST.SV()')
        check('niveau 1 marqué terminé, partie active effacée', 1 in sv['done'] and sv['active'] is None, sv)
        await pg.click('#wNext'); await pg.wait_for_timeout(300)
        check('Niveau suivant → niveau 2', await ev('QP_TEST.G.id') == 2)

        # 6. défaite, annulation, indices
        lose = await ev("""(()=>{ const E=QP_ENGINE, l=QP_DATA.LEVELS[4], P=E.prepare(l); let seed=3; const rnd=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff;
            for(let t=0;t<200;t++){ let s=E.initial(P); const m=[]; while(s.status==='play'){ const lm=E.legalMoves(P,s), id=lm[Math.floor(rnd()*lm.length)]; m.push(id); s=E.apply(P,s,id,false).state; } if(s.status==='lost') return m; } return null; })()""")
        await ev(f'QP_TEST.startLevel(5,{json.dumps(lose[:-1])})'); await pg.wait_for_timeout(150)
        await tap(lose[-1]); await pg.wait_for_timeout(100)
        check('suite perdante au niveau 5 : bandeau d’échec affiché', await on('lose') and await ev('QP_TEST.G.state.status') == 'lost')
        check('message : nombre de personnes en attente', 'attend' in await ev("document.getElementById('loseP').textContent"))
        await pg.click('#bHint'); await pg.wait_for_timeout(300)
        check('indice sur une partie perdue : propose de revenir en arrière, sans rien annuler', await on('help') and await ev('QP_TEST.G.moves.length') == len(lose))
        await pg.click('#hNo'); await pg.wait_for_timeout(80)
        await pg.click('#lUndo'); await pg.wait_for_timeout(150)
        check('annuler après échec : bandeau masqué, un coup en moins', not await on('lose') and await ev('QP_TEST.G.moves.length') == len(lose) - 1)
        st = await ev('({b:QP_TEST.V.boarded,sb:QP_TEST.G.state.boarded,same:QP_TEST.V.loop.map(s=>s.c).join()===QP_TEST.G.state.slots.join()})')
        check('annuler restaure la boucle, les bras et les compteurs', st['b'] == st['sb'] and st['same'], st)
        await ev('QP_TEST.startLevel(1,[3])'); await pg.wait_for_timeout(100)
        await pg.click('#bHint'); await pg.wait_for_timeout(250)
        h = await ev("""(()=>{const G=QP_TEST.G, E=QP_ENGINE, id=QP_TEST.hintId; if(id==null) return {id};
            return {id,legal:E.isClear(G.P,G.state,id),win:E.solve(G.P,E.apply(G.P,G.state,id).state).status==='win',moves:G.moves.length};})()""")
        check('indice hors solution : bus libre menant à une victoire, jamais joué', h.get('id') is not None and h['legal'] and h['win'] and h['moves'] == 1, h)

        # 7. interruption en plein départ puis reprise
        s2 = await sol(2); s3 = await sol(3)
        await ev('QP_TEST.startLevel(2,[])'); await pg.wait_for_timeout(100)
        for i in s2[:3]: await tap(i)
        await tap(s2[3], wait=False); await pg.wait_for_timeout(150)
        await ev("(Object.defineProperty(document,'hidden',{configurable:true,get:()=>true}),document.dispatchEvent(new Event('visibilitychange')))")
        check('arrière-plan en plein coup : affichage rattrapé, état synchronisé', not await ev('QP_TEST.locked()') and await ev('QP_TEST.V.boarded') == await ev('QP_TEST.G.state.boarded'))
        await ev("(Object.defineProperty(document,'hidden',{configurable:true,get:()=>false}),document.dispatchEvent(new Event('visibilitychange')))")
        bd = await ev('QP_TEST.G.state.boarded')
        await pg.goto(url); await pg.wait_for_function('()=>window.QP_TEST&&QP_TEST.G',timeout=20000); await pg.wait_for_timeout(200)
        check('reprise : même niveau, même historique, mêmes embarquements', await ev('QP_TEST.G.id') == 2 and await ev('QP_TEST.G.moves') == s2[:4] and await ev('QP_TEST.G.state.boarded') == bd)

        # 8. sauvegarde corrompue
        await storage("localStorage.setItem('quaipop.save',JSON.stringify({v:1,done:[1,2,'x',99],settings:{sound:'oui'},active:{id:3,moves:[%d,%d,'z']}}))" % (s3[0], s3[0]))
        sv = await ev('QP_TEST.SV()')
        check('données invalides : niveaux valides gardés', sv['done'] == [1, 2], sv['done'])
        check('données invalides : préfixe jouable restauré', await ev('QP_TEST.G.id') == 3 and await ev('QP_TEST.G.moves') == [s3[0]], await ev('QP_TEST.G.moves'))
        await storage("localStorage.setItem('quaipop.save','{pas du json')")
        check('JSON illisible : démarrage propre au niveau 1', await ev('QP_TEST.G.id') == 1)

        # 9. pause, retour système, foule, carte
        await pg.click('#bPause'); await pg.wait_for_timeout(100)
        check('pause ouverte', await on('pause'))
        await pg.go_back(); await pg.wait_for_timeout(250)
        check('bouton retour système : ferme la pause sans quitter', not await on('pause') and 'quai-pop' in pg.url)
        await pg.click('#qHit', position={'x': 30, 'y': 60}); await pg.wait_for_timeout(100)
        check('tap sur la foule : contenu de la boucle et ordre d’arrivée', await on('queue') and await ev("document.querySelectorAll('#qList .chip').length") == 4)
        await tap(0, wait=False); await pg.wait_for_timeout(200)
        check('aperçu ouvert : entrées de jeu suspendues', await ev('QP_TEST.G.moves.length') == 0)
        await pg.click('#qClose'); await pg.wait_for_timeout(100)
        await ev("(()=>{const S=QP_TEST.SV(); S.done=[1,2,3]; })()")
        await tap(0)
        await pg.click('#bPause'); await pg.click('#pMap'); await pg.wait_for_timeout(150)
        check('carte : niveaux 5+ verrouillés', await ev("[...document.querySelectorAll('#mWorlds button')].filter(b=>b.classList.contains('lock')).length") == 16)
        await pg.click('#mWorlds button[data-id="2"]'); await pg.wait_for_timeout(150)
        check('changer de niveau en cours de partie : confirmation demandée', await on('confirm'))
        await pg.click('#cYes'); await pg.wait_for_timeout(400)
        check('rejouer un niveau terminé ; les déblocages restent acquis', await ev('QP_TEST.G.id') == 2 and not await on('map') and 3 in (await ev('QP_TEST.SV()'))['done'])

        # 10. passage de monde et dernier écran
        s5 = await sol(5)
        await ev(f'QP_TEST.startLevel(5,{json.dumps(s5[:-1])})'); await pg.wait_for_timeout(100)
        await tap(s5[-1]); await pg.wait_for_timeout(700)
        await pg.click('#wNext'); await pg.wait_for_timeout(200)
        check('après le niveau 5 : nouvelle destination Sakura', await on('world') and 'Sakura' in await ev("document.getElementById('wcN').textContent"))
        await pg.wait_for_timeout(2200)
        check('puis niveau 6 chargé', await ev('QP_TEST.G.id') == 6 and not await on('world'))
        s20 = await sol(20)
        await ev(f'QP_TEST.startLevel(20,{json.dumps(s20[:-1])})'); await pg.wait_for_timeout(150)
        await tap(s20[-1]); await pg.wait_for_timeout(900)
        check('niveau 20 : bilan affiché, pas de niveau 21, carte et rejouer proposés', await on('end') and not await on('win'))

        # 11. grille dense en 320×568
        await pg.set_viewport_size({'width': 320, 'height': 568}); await ev("document.getElementById('end').classList.remove('on')")
        await ev('QP_TEST.startLevel(20,[])'); await pg.wait_for_timeout(400)
        bad = await ev("""(()=>{const G=QP_TEST.G, Z=QP_TEST.GEO().Z, out=[]; for(let i=0;i<G.P.n;i++){ const r=QP_TEST.busRect(i);
            const el=document.elementFromPoint(r.x+r.w/2+document.getElementById('cv').getBoundingClientRect().left, r.y+r.h/2-Z);
            if(!el||el.id!=='cv'||QP_TEST.hit(r.x+r.w/2, r.y+r.h/2-Z)!==i) out.push(i); } return out;})()""")
        check('9×10 en 320×568 : chaque bus est dégagé et sélectionnable au centre de son toit', bad == [], bad)
        c = (await ev('QP_TEST.GEO()'))['c']
        check('9×10 en 320×568 : cases d’au moins 24 px', c >= 24, c)

        check('aucune erreur JavaScript', not errors, errors[:5])
        check('aucune requête réseau hors du site', not external, external[:5])
        await b.close()
    srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

asyncio.run(main())
