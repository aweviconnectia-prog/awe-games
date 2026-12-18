"""Vérifications d'interface de Quai Pop dans un vrai navigateur (Chrome headless, écran tactile simulé).

Prérequis : python3, playwright (pip install playwright) et un Chrome/Chromium.
Lancer depuis la racine du dépôt :  python3 quai-pop/tests/ui_check.py [--chrome /chemin/vers/chrome]
Le script sert le dépôt en local, joue de vrais taps et affiche un bilan OK / ÉCHEC par vérification.
"""
import asyncio, json, os, sys, threading, http.server, socketserver, functools

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CHROME = sys.argv[sys.argv.index('--chrome') + 1] if '--chrome' in sys.argv else None
MODE2D = '--2d' in sys.argv   # force le rendu 2D de secours ; sinon la 3D (WebGL logiciel si pas de GPU)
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
    url = f'http://127.0.0.1:{PORT}/quai-pop/index.html?test' + ('&2d' if MODE2D else '')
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

        async def settle():
            for _ in range(80):
                if not await ev('QP_TEST.locked()'): break
                await pg.wait_for_timeout(50)
            await pg.wait_for_timeout(60)

        on = lambda sel: ev(f"document.getElementById('{sel}').classList.contains('on')")

        # 1. première ouverture : niveau 1, conseil réel, annuler désactivé
        await fresh()
        check('rendu ' + ('2D de secours' if MODE2D else '3D (three.js local)') + ' actif', await ev('QP_TEST.use3D') == (not MODE2D))
        check('première ouverture : niveau 1 chargé directement', await ev('QP_TEST.G.id') == 1)
        check('conseil « bus turquoise » affiché', 'turquoise' in (await ev("document.getElementById('tipT').textContent")) and await on('tip'))
        check('Annuler désactivé sans historique', await ev("document.getElementById('bUndo').disabled"))

        # 2. bus bloqué : rien ne change, l'obstacle est signalé
        await tap(2, wait=False); await pg.wait_for_timeout(40)
        check('tap sur un bus bloqué : aucun coup joué', await ev('QP_TEST.G.moves.length') == 0)
        lb = await ev('QP_TEST.lastBlocked')
        check('tap sur un bus bloqué : oscillation, obstacle 1 surligné, marque de contact', lb and lb['id'] == 2 and lb['blocker'] == 1 and sorted(lb['fx']) == ['block', 'contact', 'shake'], lb)
        await pg.wait_for_timeout(700)

        # 3. double tap : un seul coup
        r = await ev('QP_TEST.busRect(0)'); Z = (await ev('QP_TEST.GEO()'))['Z']
        x, y = r['x'] + r['w'] / 2, r['y'] + r['h'] / 2 - Z
        await pg.touchscreen.tap(x, y); await pg.touchscreen.tap(x, y); await pg.touchscreen.tap(x, y)
        check('double tap neutralisé pendant la transition', await ev('QP_TEST.G.moves.length') == 1)
        await settle()
        st = await ev('QP_TEST.G.state')
        check('après 0 : 4 turquoise montés, bus parti, quai vide', st['pos'] == 4 and all(d is None for d in st['dock']), st)

        # 4. pression prolongée : inspection sans jouer
        r = await ev('QP_TEST.busRect(1)')
        await pg.mouse.move(r['x'] + r['w'] / 2, r['y'] + r['h'] / 2 - (await ev('QP_TEST.GEO()'))['Z']); await pg.mouse.down(); await pg.wait_for_timeout(600)
        toast = await ev("document.getElementById('toast').textContent")
        await pg.mouse.up(); await pg.wait_for_timeout(100)
        check('pression prolongée : lecture couleur / direction / capacité', 'places' in toast and 'nord' in toast, toast)
        check('relâcher après inspection ne joue pas', await ev('QP_TEST.G.moves.length') == 1)

        # 5. victoire niveau 1
        for i in (1, 2, 3): await tap(i)
        await pg.wait_for_timeout(700)
        check('victoire niveau 1 : écran affiché', await on('win'))
        sv = await ev('QP_TEST.SV()')
        check('niveau 1 marqué terminé, partie active effacée', 1 in sv['done'] and sv['active'] is None, sv)
        await pg.click('#wNext'); await pg.wait_for_timeout(300)
        check('Niveau suivant → niveau 2', await ev('QP_TEST.G.id') == 2)

        # 6. scénario niveau 2 du cahier des charges
        for i in (0, 4, 5): await tap(i)
        check('niveau 2 [0,4,5] : quai saturé', await on('lose') and await ev('QP_TEST.G.state.status') == 'lost')
        check('message : 24 personnes en attente', '24 personnes' in await ev("document.getElementById('loseP').textContent"))
        await pg.click('#lUndo'); await pg.wait_for_timeout(150)
        check('annuler après échec : bandeau masqué, historique [0,4]', not await on('lose') and await ev('QP_TEST.G.moves') == [0, 4])
        await tap(1)
        st = await ev('QP_TEST.G.state')
        ids = [d['id'] for d in st['dock'] if d]
        check('[0,4,1] : 16 personnes restent, seul le corail 0 au quai', 24 - st['pos'] == 16 and ids == [0], st)
        for i in (3, 2, 5): await tap(i)
        await pg.wait_for_timeout(700)
        check('[3,2,5] mène à la victoire', await on('win'))

        # 7. niveau 6 : premier coup et annulation
        await ev("(document.getElementById('win').classList.remove('on'),QP_TEST.startLevel(6,[]))"); await pg.wait_for_timeout(200)
        first = await ev('QP_DATA.LEVELS[5].solution[0]')
        await tap(first)
        st = await ev('QP_TEST.G.state'); d = [x for x in st['dock'] if x]
        check('niveau 6 : grand jaune 4/6 au quai, tête violette', len(d) == 1 and d[0]['load'] == 4 and await ev("QP_TEST.G.P.queue[QP_TEST.G.state.pos]") == 'V')
        check('compteur affiché 4/6 et progression 4/50', '4 / 50' in await ev("document.getElementById('progT').textContent"))
        await pg.click('#bUndo'); await pg.wait_for_timeout(100)
        check('annuler restaure 50 passagers et un quai vide', await ev('QP_TEST.G.state.pos') == 0 and await ev('QP_TEST.G.state.dock.every(d=>!d)'))

        # 8. indice hors solution : bus légal menant à une victoire, jamais joué
        await ev('QP_TEST.startLevel(1,[3])'); await pg.wait_for_timeout(100)
        await pg.click('#bHint'); await pg.wait_for_timeout(250)
        h = await ev('''(()=>{const G=QP_TEST.G, E=QP_ENGINE, id=QP_TEST.hintId; if(id==null) return {id};
            let s=E.apply(G.P,G.state,id).state; const r=E.solve(G.P,s); return {id,legal:E.isClear(G.P,G.state,id),win:r.status==='win',moves:G.moves.length};})()''')
        check('indice hors solution : bus libre menant à une victoire', h.get('id') is not None and h['legal'] and h['win'], h)
        check('indice : aucun coup joué automatiquement', h.get('moves') == 1)
        await ev('QP_TEST.startLevel(2,[0,4,5])'); await pg.wait_for_timeout(100)
        await pg.click('#bHint'); await pg.wait_for_timeout(200)
        check('indice sur quai saturé : propose de revenir au dernier état gagnable', await on('help') and 'Annuler 1 coup' in await ev("document.getElementById('hYes').textContent"))
        check('rien n’est annulé sans accord', await ev('QP_TEST.G.moves.length') == 3)
        await pg.click('#hYes'); await pg.wait_for_timeout(100)
        check('après accord : retour au dernier état gagnable', await ev('QP_TEST.G.moves') == [0, 4])

        # 9. interruption en plein départ puis reprise après rechargement
        await ev('QP_TEST.startLevel(3,[])'); await pg.wait_for_timeout(100)   # niveau 3 : débloqué à ce stade
        sol = await ev('QP_DATA.LEVELS[2].solution')
        for i in sol[:3]: await tap(i)
        await tap(sol[3], wait=False); await pg.wait_for_timeout(120)
        await ev("(Object.defineProperty(document,'hidden',{configurable:true,get:()=>true}),document.dispatchEvent(new Event('visibilitychange')))")
        check('arrière-plan en plein coup : animations terminées, état synchronisé', not await ev('QP_TEST.locked()') and await ev('QP_TEST.V.boarded') == await ev('QP_TEST.G.state.pos'))
        await ev("(Object.defineProperty(document,'hidden',{configurable:true,get:()=>false}),document.dispatchEvent(new Event('visibilitychange')))")
        pos = await ev('QP_TEST.G.state.pos')
        await pg.goto(url); await pg.wait_for_function('()=>window.QP_TEST&&QP_TEST.G',timeout=20000); await pg.wait_for_timeout(200)
        check('reprise : même niveau, même historique, mêmes embarquements', await ev('QP_TEST.G.id') == 3 and await ev('QP_TEST.G.moves') == sol[:4] and await ev('QP_TEST.G.state.pos') == pos)

        # 10. sauvegarde corrompue : progression valide conservée, dernier état valide récupéré
        await storage("localStorage.setItem('quaipop.save',JSON.stringify({v:1,done:[1,2,'x',99],settings:{sound:'oui'},active:{id:3,moves:[1,1,0,'z']}}))")
        sv = await ev('QP_TEST.SV()')
        check('données invalides : niveaux valides gardés', sv['done'] == [1, 2], sv['done'])
        check('données invalides : préfixe jouable restauré', await ev('QP_TEST.G.id') == 3 and await ev('QP_TEST.G.moves') == [1], await ev('QP_TEST.G.moves'))
        await storage("localStorage.setItem('quaipop.save','{pas du json')")
        check('JSON illisible : démarrage propre au niveau 1', await ev('QP_TEST.G.id') == 1)

        # 11. pause, retour système, file d'attente, carte
        await pg.click('#bPause'); await pg.wait_for_timeout(100)
        check('pause ouverte', await on('pause'))
        await pg.go_back(); await pg.wait_for_timeout(250)
        check('bouton retour système : ferme la pause sans quitter', not await on('pause') and 'quai-pop' in pg.url)
        await pg.click('#qHit'); await pg.wait_for_timeout(100)
        check('tap sur la file : aperçu complet dans l’ordre', await on('queue') and await ev("document.querySelectorAll('#qList .chip').length") == 4)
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
        check('rejouer un niveau terminé', await ev('QP_TEST.G.id') == 2 and not await on('map'))
        check('les déblocages restent acquis', 3 in (await ev('QP_TEST.SV()'))['done'])

        # 12. passage de monde après le niveau 5
        await ev('QP_TEST.startLevel(5,QP_DATA.LEVELS[4].solution.slice(0,-1))'); await pg.wait_for_timeout(100)
        await tap(await ev('QP_DATA.LEVELS[4].solution.slice(-1)[0]')); await pg.wait_for_timeout(700)
        await pg.click('#wNext'); await pg.wait_for_timeout(200)
        check('après le niveau 5 : nouvelle destination Sakura', await on('world') and 'Sakura' in await ev("document.getElementById('wcN').textContent"))
        await pg.wait_for_timeout(2000)
        check('puis niveau 6 chargé', await ev('QP_TEST.G.id') == 6 and not await on('world'))

        # 13. dernier écran du niveau 20
        await ev('QP_TEST.startLevel(20,QP_DATA.LEVELS[19].solution.slice(0,-1))'); await pg.wait_for_timeout(150)
        await tap(await ev('QP_DATA.LEVELS[19].solution.slice(-1)[0]')); await pg.wait_for_timeout(900)
        check('niveau 20 : bilan affiché, pas de niveau 21', await on('end') and not await on('win'))
        check('bilan : carte et rejouer proposés', await ev("!!document.getElementById('eMap')&&!!document.getElementById('eReplay')"))
        await pg.screenshot(path='/tmp/qp_end20.png')

        # 14. sélection sur grille dense (9×10) en 320×568
        await pg.set_viewport_size({'width': 320, 'height': 568}); await ev("document.getElementById('end').classList.remove('on')")
        await ev('QP_TEST.startLevel(20,[])'); await pg.wait_for_timeout(300)
        bad = await ev('''(()=>{const G=QP_TEST.G, Z=QP_TEST.GEO().Z, out=[]; for(let i=0;i<G.P.n;i++){ const r=QP_TEST.busRect(i);
            const el=document.elementFromPoint(r.x+r.w/2+document.getElementById('cv').getBoundingClientRect().left, r.y+r.h/2-Z);
            if(!el||el.id!=='cv') out.push(i); } return out;})()''')
        check('9×10 en 320×568 : aucune commande ne recouvre un bus', bad == [], bad)
        wrong = await ev('''(()=>{ const G=QP_TEST.G, Z=QP_TEST.GEO().Z, out=[]; for(let i=0;i<G.P.n;i++){ const r=QP_TEST.busRect(i); if(QP_TEST.hit(r.x+r.w/2, r.y+r.h/2-Z)!==i) out.push(i); } return out; })()''')
        check('9×10 en 320×568 : chaque bus est sélectionné au centre de son toit', wrong == [], wrong)
        c = (await ev('QP_TEST.GEO()'))['c']
        check('9×10 en 320×568 : cases d’au moins 28 px', c >= 28, c)

        check('aucune erreur JavaScript', not errors, errors[:5])
        check('aucune requête réseau hors du site', not external, external[:5])
        await b.close()
    srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

asyncio.run(main())
