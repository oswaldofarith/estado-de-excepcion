# vista de prueba del conjunto. uso: arm.py salida
from base import *
from ras import render
import json
def car(m): p=json.load(open(f'{W}/sale-{m}/partes.json'));return {k:{q:np.array(v) for q,v in d.items()} for k,d in p.items()},json.load(open(f'{W}/sale-{m}/meta.json')),np.asarray(Image.open(f'{W}/sale-{m}/{m}.webp').convert('RGB')).astype(float),np.asarray(Image.open(f'{W}/sale-{m}/{m}-m.webp').convert('RGB').resize((2048,2048))).astype(float)/255
lin=lambda v:np.where(v<=.04045,v/12.92,((v+.055)/1.055)**2.4);srgb=lambda v:np.where(v<=.0031308,v*12.92,1.055*np.maximum(v,1e-9)**(1/2.4)-.055)
def pinta(t,m,c): a=lin(t/255);b=np.clip(a*np.array(c)/.7305,0,1);return srgb(a*(1-m[...,:1])+b*m[...,:1])*255
a,ma,ta,ka=car('cabezal');b,mb,tb,kb=car('remolque')
def pon(l):  # (parte,dx,dy,ang,vuelta,atlas)
    P,N,U,F=[],[],[],[];n=0
    for d,x,y,v,at in l:
        p,q=d['P'].copy(),d['N'].copy()
        if v: p[:,[0,2]]*=-1;q[:,[0,2]]*=-1
        u=d['U'].copy();u[:,0]=(u[:,0]+at)/2;P.append(p+[x,y,0]);N.append(q);U.append(u);F.append(d['F']+n);n+=len(p)
    return map(np.concatenate,(P,N,U,F))
def rig(cont,lejos=False):
    dx=ma['hitch'][0]-mb['perno'];l=[]
    if lejos: l=[(a['far'],0,0,0,0),(b['far'],dx,0,0,1)]+([(b['contfar'],dx,0,0,1)] if cont else [])
    else:
        l=[(a['body'],0,0,0,0),(b['body'],dx,0,0,1)]+([(b['cont'],dx,0,0,1)] if cont else [])
        for i,x in enumerate(ma['wheel']['x']):
            for v in(0,1): l.append((a['wr' if i else 'wf'],x,ma['wheel']['r'],v,0))
        for x in mb['wheel']['x']:
            for v in(0,1): l.append((b['wt'],x+dx,.5,v,1))
    return pon(l)
T=np.concatenate([pinta(ta,ka,ma['rojo']),pinta(tb,kb,mb['cont'])],1)
C=(-4.3,1.9,0)
def v(cont,d,an,c,px=(1500,800),lej=False,up=(0,1,0)): P,N,U,F=rig(cont,lej);return render(P,N,F,d,up=up,ancho=an,px=px,centro=c,UV=U,tex=T,ss=2)[0]
Image.fromarray(np.vstack([v(1,(.55,.25,1),17.5,C,(1500,620)),v(0,(.55,.35,1),17.5,(-4.3,1.4,0),(1500,560)),v(1,(-.9,.3,.8),15,(-4.3,1.8,0),(1500,700)),v(1,(.55,.25,1),17.5,C,(1500,620),True)])).save('w/A1.jpg',quality=88)
Image.fromarray(np.vstack([np.hstack([v(1,(1,.2,.55),5,(2,1.7,0),(1000,900)),v(0,(-.6,.6,1),6,(-2.5,1.4,0),(1000,900))]),np.hstack([v(1,(-1,.15,.4),4.2,(-13.5,2,0),(1000,900)),v(1,(0,0,1),4,(-12,1.4,0),(1000,900))])])).save('w/A2.jpg',quality=88)
