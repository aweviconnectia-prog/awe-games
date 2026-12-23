#!/usr/bin/env python3
"""À lancer juste avant chaque publication : note l'empreinte des fichiers dans sw.js et passe au numéro de cache suivant.
Les joueurs ne retéléchargent alors que les fichiers modifiés.
Usage : python3 outils/cache.py            prépare la publication
        python3 outils/cache.py --verif    dit seulement si sw.js est à jour (code de sortie 1 sinon)
        python3 outils/cache.py DOSSIER    même chose pour une copie de l'appli (zone d'essai)"""
import hashlib, json, os, re, sys
A=[a for a in sys.argv[1:] if a!='--verif']; VERIF='--verif' in sys.argv
ICI=os.path.abspath(A[0]) if A else os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SW=os.path.join(ICI,'sw.js')
HORS=('.git','test','tests','outils','docs','supabase'); EXT=('.html','.js','.css','.json','.webmanifest','.txt','.png','.jpg','.jpeg','.webp','.svg','.mp3','.m4a','.ogg','.wav','.woff2','.glb')
E={}
for r,d,f in os.walk(ICI):
    d[:]=sorted(x for x in d if not (r==ICI and x in HORS) and x!='__pycache__')
    for n in sorted(f):
        p=os.path.relpath(os.path.join(r,n),ICI).replace(os.sep,'/')
        if n.endswith(EXT) and p!='sw.js': E[p]=hashlib.sha256(open(os.path.join(r,n),'rb').read()).hexdigest()[:10]
E['']=E.get('index.html','')
s=open(SW,encoding='utf-8').read(); cache=re.search(r"const CACHE='([^']+)'",s)[1]; pour=re.search(r"const POUR='([^']*)'",s)[1]; vu=json.loads(re.search(r"const EMPREINTES=(\{.*?\});",s,re.S)[1])
core=re.findall(r"'([^']+)'",re.search(r"const CORE=\[(.*?)\];",s,re.S)[1]); abs_=[c for c in core if not c.startswith('http') and c!='./' and c not in E]
if abs_: sys.exit('Fichiers de CORE introuvables : '+', '.join(abs_))
if vu==E and pour==cache: print('sw.js est à jour ('+cache+').'); sys.exit()
if VERIF: sys.exit('sw.js n\'est pas à jour : lance python3 outils/cache.py')
n=sum(vu.get(k)!=v for k,v in E.items()); cache=re.sub(r'(\d+)$',lambda m:str(int(m[1])+1),cache)
s=re.sub(r"const CACHE='[^']+'",f"const CACHE='{cache}'",s,count=1); s=re.sub(r"const POUR='[^']*'",f"const POUR='{cache}'",s,count=1); s=re.sub(r"const EMPREINTES=\{.*?\};",lambda m:'const EMPREINTES='+json.dumps(E,ensure_ascii=False,separators=(',',':'))+';',s,count=1,flags=re.S)
open(SW,'w',encoding='utf-8').write(s); print(f'{cache} : {len(E)} fichiers notés, {n} nouveaux ou modifiés.')
