#!/usr/bin/env python3
"""Fabrique les paires d'essai de « Pas net » (contretype/essai/) en attendant la vraie banque : silhouettes noir et blanc, grain argentique.
Usage : python3 outils/contretype_essai.py [concert.webp match.webp]   (la paire t01 vient de vraies images si on les donne)"""
import json, math, os, sys, cairocffi as C, cv2, numpy as np
ICI=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT=ICI+'/contretype/essai/'; os.makedirs(OUT,exist_ok=True); W,H=900,1200
def photo(f,graine,ciel=(210,120),sol=None,horizon=.72,flou=1.2,halo=None):
    r=np.random.default_rng(graine); g=np.linspace(ciel[0],ciel[1],H)[:,None]*np.ones((1,W))
    n=cv2.resize(r.normal(0,1,(9,7)).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC); g=g+n*16
    if halo: y,x=np.mgrid[0:H,0:W]; g=g+halo[3]*np.exp(-((x-halo[0])**2+(y-halo[1])**2)/(2*halo[2]**2))
    if sol is not None: h=int(H*horizon); g[h:]=np.linspace(sol[0],sol[1],H-h)[:,None]+n[h:]*9
    s=C.ImageSurface(C.FORMAT_ARGB32,W,H); c=C.Context(s); c.set_line_cap(C.LINE_CAP_ROUND); c.set_line_join(C.LINE_JOIN_ROUND); f(c,r)
    b=np.frombuffer(s.get_data(),np.uint8).reshape(H,W,4).astype(np.float32); a=b[...,3]/255; g=b[...,0]+g*(1-a); g=cv2.GaussianBlur(g.astype(np.float32),(0,0),flou)
    y,x=np.mgrid[0:H,0:W]; v=1-.45*(((x/W-.5)*1.5)**2+((y/H-.5)*1.4)**2); gr=cv2.GaussianBlur(r.normal(0,1,(H,W)).astype(np.float32),(0,0),1.1)*22
    return np.clip((g*v-20)*1.12+gr,0,255).astype(np.uint8)
def G(c,v,a=1): c.set_source_rgba(v/255,v/255,v/255,a)
def P(c,p,v): G(c,v); c.move_to(*p[0]); [c.line_to(*q) for q in p[1:]]; c.close_path(); c.fill()
def R(c,x,y,w,h,v): G(c,v); c.rectangle(x,y,w,h); c.fill()
def O(c,x,y,r,v,ry=None): c.save(); c.translate(x,y); c.scale(1,(ry or r)/r); G(c,v); c.arc(0,0,r,0,7); c.fill(); c.restore()
def L(c,p,w,v): G(c,v); c.set_line_width(w); c.move_to(*p[0]); [c.line_to(*q) for q in p[1:]]; c.stroke()
def arbre(c,r):
    L(c,[(450,930),(445,600)],46,18)
    for _ in range(170): t=r.uniform(0,6.3); d=r.uniform(0,1)**.5; O(c,450+math.cos(t)*d*270,470+math.sin(t)*d*220,r.uniform(26,58),r.integers(14,46))
def cactus(c,r):
    L(c,[(450,940),(450,330)],120,26); L(c,[(450,700),(250,700),(250,500)],78,24); L(c,[(450,620),(650,620),(650,400)],78,28)
    for x in (420,450,480): L(c,[(x,920),(x,320)],4,70)
def phare(c,r):
    P(c,[(370,950),(400,380),(500,380),(530,950)],225); [P(c,[(370+i*7.5,950-i*142),(377+i*7.5,880-i*142),(523-i*7.5,880-i*142),(530-i*7.5,950-i*142)],38) for i in range(4)]; R(c,385,340,130,40,30); R(c,410,260,80,80,250); P(c,[(395,262),(450,200),(505,262)],30); P(c,[(0,1200),(0,980),(300,930),(620,940),(900,1010),(900,1200)],22)
def chateau(c,r):
    P(c,[(330,960),(360,420),(540,420),(570,960)],205); R(c,310,330,280,100,226); P(c,[(300,332),(450,230),(600,332)],40); [R(c,x,360,34,46,40) for x in (350,433,516)]; R(c,425,840,50,120,30); P(c,[(0,1200),(0,985),(400,940),(900,1000),(900,1200)],22)
def voilier(c,r): P(c,[(250,820),(650,820),(590,900),(310,900)],24); L(c,[(450,820),(450,260)],9,30); P(c,[(462,280),(462,790),(690,790)],240); P(c,[(438,330),(438,790),(270,790)],214)
def paquebot(c,r): P(c,[(90,760),(810,760),(740,900),(150,900)],24); R(c,200,650,500,112,232); R(c,260,560,370,92,214); [R(c,x,430,58,132,36) for x in (300,410,520)]; [O(c,x,705,11,40) for x in range(230,690,50)]
def ballon(c,r): O(c,450,470,235,58,265); [L(c,[(450+math.sin(a)*235*math.sin(t/14*3.14),205+t/14*530) for t in range(15)],7,170) for a in (-1.1,-.5,0,.5,1.1)]; L(c,[(330,690),(415,850)],4,30); L(c,[(570,690),(485,850)],4,30); R(c,405,850,90,75,30)
def parachute(c,r):
    G(c,60); c.arc(450,480,270,math.pi,0); c.fill(); [L(c,[(x,480),(450,850)],3,30) for x in range(190,720,75)]; [L(c,[(450,212),(x,480)],5,170) for x in (285,450,615)]; O(c,450,855,20,20); R(c,434,872,32,62,20); L(c,[(438,930),(425,985)],13,20); L(c,[(462,930),(478,985)],13,20)
def route(c): P(c,[(400,800),(500,800),(860,1200),(40,1200)],70); [P(c,[(447-i*3,830+i*i*9),(453+i*3,830+i*i*9),(456+i*4,850+i*i*11),(444-i*4,850+i*i*11)],230) for i in range(6)]
def auto(c,r): route(c); P(c,[(300,820),(345,690),(555,690),(600,820)],30); R(c,260,810,380,130,44); P(c,[(330,805),(362,712),(538,712),(570,805)],150); [O(c,x,865,34,250) for x in (320,580)]; [R(c,x,930,64,48,12) for x in (285,551)]
def moto(c,r): route(c); O(c,450,900,46,12,88); R(c,436,720,28,110,30); L(c,[(320,742),(580,742)],15,24); O(c,450,770,44,250); O(c,450,560,50,28); P(c,[(370,735),(385,620),(515,620),(530,735)],36); L(c,[(385,640),(325,742)],32,34); L(c,[(515,640),(575,742)],32,34)
def maison(c,r): R(c,240,600,420,350,205); P(c,[(195,605),(450,380),(705,605)],36); R(c,410,770,80,180,30); [R(c,x,670,80,80,250) for x in (290,530)]; R(c,560,400,50,110,60)
def grange(c,r): P(c,[(230,950),(230,600),(300,460),(450,370),(600,460),(670,600),(670,950)],70); R(c,350,700,200,250,24); L(c,[(350,700),(550,950)],10,205); L(c,[(550,700),(350,950)],10,205); L(c,[(230,600),(300,460),(450,370),(600,460),(670,600)],16,215); R(c,410,520,80,80,24)
def bougie(c,r): R(c,390,560,120,380,226); O(c,450,560,60,246,16); L(c,[(450,560),(450,515)],6,20); G(c,255); c.move_to(450,370); c.curve_to(520,460,500,520,450,522); c.curve_to(400,520,380,460,450,370); c.fill(); O(c,450,945,150,50,30)
def ampoule(c,r): O(c,450,560,150,236); P(c,[(370,660),(530,660),(505,770),(395,770)],220); [R(c,392,770+i*30,116,22,90-i*12) for i in range(4)]; L(c,[(415,690),(405,560),(435,600),(450,555),(465,600),(495,560),(485,690)],6,30); L(c,[(450,410),(450,0)],0.1,20); O(c,450,895,24,30)
def cadre(c): 
    for x in (90,450,810): L(c,[(x,120),(x,1010)],34,26)
    for y in (120,560,1010): L(c,[(90,y),(810,y)],34,26)
    R(c,50,1010,800,50,60)
def pluie(c,r):
    for _ in range(330): x,y=r.uniform(100,800),r.uniform(130,1000); O(c,x,y,r.uniform(2,9),r.integers(170,250)); 
    for _ in range(34): x,y=r.uniform(110,790),r.uniform(140,700); L(c,[(x,y),(x+r.uniform(-6,6),y+r.uniform(60,280))],4,205)
    cadre(c)
def neige(c,r):
    for _ in range(210): O(c,r.uniform(100,800),r.uniform(130,1000),r.uniform(4,17),250)
    [O(c,x,1000 if x%2 else 545,62,245,40) for x in range(130,800,55)]; cadre(c); R(c,75,985,750,30,245)
def des(c,r):
    for x,y,a,n in ((330,690,-.25,5),(590,800,.3,3)):
        c.save(); c.translate(x,y); c.rotate(a); R(c,-115,-115,230,230,235); [O(c,u*62,v*62,20,20) for u,v in ([(-1,-1),(1,-1),(0,0),(-1,1),(1,1)] if n==5 else [(-1,-1),(0,0),(1,1)])]; c.restore()
def dominos(c,r):
    for x,y,a in ((320,680,-.2),(590,770,.24)): c.save(); c.translate(x,y); c.rotate(a); R(c,-95,-190,190,380,28); L(c,[(-75,0),(75,0)],6,200); [O(c,u*48,v,17,238) for u,v in ((-1,-140),(1,-50),(0,-95),(-1,50),(1,140),(-1,140),(1,50))]; c.restore()
def sapins(c,r):
    for x in sorted(r.uniform(20,880,17),key=lambda v:abs(v-450),reverse=True): h=r.uniform(380,680); v=int(r.uniform(14,70)); [P(c,[(x-(40+i*22),980-h+i*h/6+h/5),(x,980-h+i*h/6-20),(x+(40+i*22),980-h+i*h/6+h/5)],v) for i in range(5)]; R(c,x-9,960,18,70,v)
def bouleaux(c,r):
    for x in r.uniform(20,880,19): w=r.uniform(22,50); R(c,x,0,w,1200,int(r.uniform(190,240))); [R(c,x+r.uniform(0,w*.5),r.uniform(0,1080),r.uniform(8,w*.6),r.uniform(5,16),30) for _ in range(15)]
PAIRES=[('t02','facile','nature',(arbre,dict(sol=(70,30),horizon=.77)),(cactus,dict(sol=(170,120),horizon=.77))),('t03','facile','ville',(phare,dict(halo=(450,300,160,90))),(chateau,{})),
 ('t04','facile','mer',(voilier,dict(sol=(110,40),horizon=.72,ciel=(150,215))),(paquebot,dict(sol=(110,40),horizon=.72,ciel=(150,215)))),('t05','moyen','ciel',(ballon,dict(ciel=(150,230))),(parachute,dict(ciel=(150,230)))),
 ('t06','moyen','route',(auto,dict(sol=(60,36),horizon=.66,ciel=(120,215))),(moto,dict(sol=(60,36),horizon=.66,ciel=(120,215)))),('t07','moyen','maison',(maison,dict(sol=(84,40),horizon=.785)),(grange,dict(sol=(84,40),horizon=.785))),
 ('t08','dur','objets',(bougie,dict(ciel=(20,34),halo=(450,460,230,150))),(ampoule,dict(ciel=(20,34),halo=(450,560,260,150)))),('t09','dur','fenêtre',(pluie,dict(ciel=(120,70))),(neige,dict(ciel=(130,95)))),
 ('t10','dur','jeux',(des,dict(ciel=(50,120))),(dominos,dict(ciel=(120,190)))),('t11','dur','forêt',(sapins,dict(ciel=(225,170),sol=(215,190),horizon=.82)),(bouleaux,dict(ciel=(90,40))))]
def ecrit(i,im): cv2.imwrite(f'{OUT}{i}.webp',im,[cv2.IMWRITE_WEBP_QUALITY,72]); cv2.imwrite(f'{OUT}{i}-s.webp',cv2.resize(im,(240,320),interpolation=cv2.INTER_AREA),[cv2.IMWRITE_WEBP_QUALITY,66])
L_=[dict(id='t01',niveau='moyen',theme='foule',a='t01a',b='t01b')]
if len(sys.argv)>2: [ecrit('t01'+c,cv2.cvtColor(cv2.resize(cv2.imread(f),(W,H),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2GRAY)) for c,f in zip('ab',sys.argv[1:3])]
for k,(i,n,t,a,b) in enumerate(PAIRES):
    for c,(f,o) in (('a',a),('b',b)): ecrit(i+c,photo(f,k*7+ord(c),**o))
    L_.append(dict(id=i,niveau=n,theme=t,a=i+'a',b=i+'b'))
json.dump(L_,open(OUT+'banque.json','w'),ensure_ascii=False,indent=1)
