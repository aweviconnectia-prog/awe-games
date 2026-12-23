#!/usr/bin/env python3
"""Fabrique la zone d'essai d'AWE Games : même appli, mais autre adresse, autre base, autre icône et étiquette « ESSAI ».
Usage : python3 outils/essai.py DOSSIER [ADRESSE_SUPABASE CLE_PUBLIQUE]
Sans base d'essai, tout ce qui est en ligne est coupé : la zone d'essai ne parle JAMAIS à la vraie base."""
import os, re, shutil, subprocess, sys, time
from PIL import Image, ImageDraw
ICI=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT=os.path.abspath(sys.argv[1]); URL,KEY=(sys.argv[2:4]+['',''])[:2] if len(sys.argv)>=4 else ('','')
VRAIE='https://flionnmzsnhqkeluhwxn.supabase.co'; VRAIE_CLE='sb_publishable_xESQuHB_cXT9RWQjDYcltA_RHCRxAw4'
if VRAIE in URL: sys.exit('Refusé : c\'est la vraie base.')
HORS=('test/','tests/','outils/','docs/','supabase/','README.md')
if os.path.exists(OUT): shutil.rmtree(OUT)
for f in subprocess.check_output(['git','-C',ICI,'ls-files','-co','--exclude-standard','-z'],text=True).split('\0'):
    if f and not f.startswith(HORS): d=os.path.join(OUT,f); os.makedirs(os.path.dirname(d),exist_ok=True); shutil.copyfile(os.path.join(ICI,f),d)
def change(f,g):
    p=os.path.join(OUT,f); s=open(p,encoding='utf-8').read(); n=g(s); assert n!=s,f'rien changé dans {f}'; open(p,'w',encoding='utf-8').write(n)
for f in ('awe-core.js','petitbac/index.html','contretype/reseau.js'): change(f,lambda s:s.replace(VRAIE,URL).replace(VRAIE_CLE,KEY))
# Netlify pose son badge en bas à droite : sur la zone d'essai, les boutons de « Pas net » passent au-dessus
if os.path.exists(OUT+'/contretype/style.css'): change('contretype/style.css',lambda s:s.replace('--bdg:0px','--bdg:52px'))
change('manifest.webmanifest',lambda s:re.sub(r'"(name|short_name)": "AWE Games"',r'"\1": "AWE Essai"',s))
change('sw.js',lambda s:s.replace("'awegames-","'awegames-essai-").replace('/^awegames-/','/^awegames-essai-/'))
change('index.html',lambda s:s.replace('content="AWE Games"','content="AWE Essai"').replace('<title>AWE Games','<title>ESSAI · AWE Games').replace('AWE.GAMES · v','ESSAI · AWE.GAMES · v').replace('</body>','<div style="position:fixed;z-index:50;left:0;top:50%;translate:0 -50%;padding:9px 4px;border-radius:0 8px 8px 0;background:#ffd21f;color:#111;font:800 10px/1 Arial;letter-spacing:.12em;writing-mode:vertical-rl;pointer-events:none">ESSAI</div>\n</body>'))
for f in os.listdir(OUT+'/img'):
    if re.match(r'(icon|apple).*\.png$',f):
        p=f'{OUT}/img/{f}'; i=Image.open(p).convert('RGBA'); w,h=i.size; ImageDraw.Draw(i).rectangle((0,int(h*.74),w,h),fill=(255,210,31,255)); i.save(p)
open(OUT+'/robots.txt','w').write('User-agent: *\nDisallow: /\n'); open(OUT+'/_headers','w').write('/*\n  X-Robots-Tag: noindex\n')
for r,_,F in os.walk(OUT):
    for f in F:
        if f.endswith(('.js','.html')) and VRAIE.split('//')[1] in open(os.path.join(r,f),encoding='utf-8',errors='ignore').read(): sys.exit(f'Refusé : la vraie base est encore citée dans {f}')
subprocess.check_call([sys.executable,os.path.join(ICI,'outils','cache.py'),OUT])
print('Zone d\'essai prête :',OUT,'· base :',URL or 'aucune (en ligne coupé)')
