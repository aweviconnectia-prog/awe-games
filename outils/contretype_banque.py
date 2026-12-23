#!/usr/bin/env python3
"""Quand la banque de « Pas net » est livrée : vérifie contretype/banque/ et écrit supabase/contretype_banque.sql (à exécuter après contretype.sql).
Ce script lit le dossier banque/, il n'y change rien. Usage : python3 outils/contretype_banque.py"""
import json, os, re, sys
ICI=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); B=ICI+'/contretype/banque/'
if not os.path.exists(B+'banque.json'): sys.exit('Pas encore de contretype/banque/banque.json')
L=json.load(open(B+'banque.json',encoding='utf-8')); L=L.get('paires',L) if isinstance(L,dict) else L; pb=[]; ok=[]; vus=set()
for p in L:
    i=str(p.get('id','')); e=[]
    if not re.fullmatch(r'p[0-9]{2,4}',i): e.append('id attendu : p001')
    if i in vus: e.append('id en double')
    if p.get('niveau') not in ('facile','moyen','dur'): e.append('niveau : facile, moyen ou dur')
    for c in 'ab':
        for s in ('','-s'):
            f=f'{B}{i}{c}{s}.webp'
            if not os.path.exists(f): e.append(f'image absente : {i}{c}{s}.webp')
            elif os.path.getsize(f)>(260000 if not s else 40000): e.append(f'image lourde : {i}{c}{s}.webp ({os.path.getsize(f)//1024} Ko)')
    vus.add(i); (pb if [x for x in e if 'lourde' not in x] else ok).append(p); [print(' ',i,x) for x in e]
if not ok: sys.exit('Aucune paire utilisable')
q=lambda s:"'"+str(s).replace("'","''")+"'"
open(ICI+'/supabase/contretype_banque.sql','w',encoding='utf-8').write('-- Écrit par outils/contretype_banque.py. À exécuter après contretype.sql. Relançable.\nupdate public.ct_paires set actif = false;\ninsert into public.ct_paires (id, niveau, theme) values\n  '+',\n  '.join(f"({q(p['id'])},{q(p['niveau'])},{q(p.get('theme',''))})" for p in ok)+'\non conflict (id) do update set niveau = excluded.niveau, theme = excluded.theme, actif = true;\n')
n={k:sum(p['niveau']==k for p in ok) for k in ('facile','moyen','dur')}; print(len(ok),'paires prêtes',n,'·',len(pb),'écartées')
