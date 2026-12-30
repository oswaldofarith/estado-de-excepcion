# 2) y 3) Arma la versión de civil con los mismos pasos de su modelo de servicio (partes.py y atlas.py de pipeline/<modelo>), pero sin
# letreros, sin franjas, sin luces de emergencia ni bancas, y con la pintura en gris claro y marcada en la máscara: el juego le pone el color.
# uso: W=<dir de corta.py> TEX=1536 KP=.. TB=.. python3 civil.py <dmax|z9|moto> <programa aligera> <dir de salida>
import sys,os,json,runpy,types,numpy as np
QUE,AL,OUT=sys.argv[1:4];AQUI=os.path.dirname(os.path.abspath(__file__));CARP,ID,DE=dict(dmax=('segura-ep','m_chevrolet_d_max','m_segura_ep'),z9=('policia-3d','m_dongfeng_z9','m_policia_z9'),moto=('moto-policia','moto_civil','moto_policia'))[QUE]
D=AQUI+'/../'+CARP;sys.path.insert(0,D)
if QUE=='moto': sys.path.append(AQUI+'/../policia-3d')
os.makedirs(OUT,exist_ok=True)
if not os.path.exists(OUT+'/p.npz') or os.environ.get('PARTES'): sys.argv=['partes.py',AL,OUT+'/p.npz'];runpy.run_path(D+'/partes.py',run_name='__main__')
from scipy.spatial import cKDTree
import importlib;PI=importlib.import_module('pintura');lin=lambda a:np.power(np.asarray(a,np.float32)/255,2.2)
le=types.ModuleType('letreros');le.todos=lambda:[];le.K=500;le.S=1;sys.modules['letreros']=le   # ni un letrero
if QUE!='moto': PI.faros=lambda C:{}
GRIS=222;MASC={}
def sin_azul(o,m):  # lo que quedó con el tinte de las franjas o de la barra, a su gris
    k=m&(o[:,2]>o[:,0]*1.25)&(o[:,2]>.004);o[k]=o[k].mean(1,keepdims=True)
def relieve(p,v,k,cerca,piso=22,tope=.72):  # cuánto se oscurece cada punto frente a su vecindad: las líneas de las latas
    rng=np.random.default_rng(1);m=rng.choice(k,min(len(k),260000),False);t=cKDTree(p[m,:3]);ce=m[:22000];me=np.median(v[m][t.query(p[ce,:3],k=cerca,workers=-1)[1]],1);d,i=cKDTree(p[ce,:3]).query(p[k,:3],k=4,workers=-1);w=1/(d+.01);me=(me[i]*w).sum(1)/w.sum(1);r=np.clip(v[k]/np.maximum(me,piso),0,1);return np.where(r>tope,1,np.clip(r/tope,.18,1))
if QUE=='dmax':
    ori,zon=PI.pinta,PI.zonas;AL_=lambda A,*q:np.interp(A,*q)
    SNO=np.array([(.90,1.60),(1.05,1.42),(1.15,1.29),(1.25,1.185),(1.33,1.125),(1.5,1.08),(1.62,1.045),(1.71,1.05),(1.735,1.10),(1.715,1.18),(1.6,1.235),(1.45,1.28),(1.3,1.36),(1.0,1.63),(1.01,1.70),(1.12,1.72),(1.12,1.85),(.88,1.85),(.82,1.72),(.85,1.61)])
    def zonas(p,s):  # las del modelo de servicio, que es negro y perdona; aquí el color va hasta el borde exacto de cada lata
        X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);z=zon(p,s)
        z[(z==11)]=1
        z[(X>.55)&(X<2)&(Y>1.0)&(Z>.72)&(z==0)&((A>.70)|(X>1.0)&(Y>.95))&(Y<1.80)&~((X>.76)&(X<1.14)&(A>.925)&(Y<1.52))]=1
        z[PI.dentro(X,Y,SNO)&(Z>np.interp(X,[1.1,1.3,1.6,1.75],[.735,.76,.79,.80]))&(A<1.02)&(z!=3)]=0                      # la toma de aire
        q=(X>.74)&(X<1.25)&(A>.90)&(Y>1.19)&(Y<1.55)&(z==1);z[q]=np.where(v[q]>92,3,0)              # los retrovisores
        cap=(A<.735)&(Y>1.19)&(X>.9)&(X<1.6);bo=np.interp(A,[0,.3,.5,.68,.74],[1.485,1.468,1.432,1.375,1.36]);z[cap&(X>1.29)&(X<bo)]=0;z[cap&(X>=bo)]=1
        z[(z==1)&(X>.62)&(X<=1.29)&(A<.70)&(Y>1.235)&(Y<1.79)&(np.abs(X-1.42+(Y-1.235)*1.33)<.35)]=2
        z[(X<-.99)&(X>-2.46)&(A<.74)&(Y<1.35)&((X>-1.3)|(A<.70))&(z==1)&(Y>.8)&(X>-2.40)]=0       # el balde por dentro
        z[(X>2.0)&(A<.50)&(Y>.78)&(Y<np.interp(A,[0,.3,.44,.5],[1.085,1.078,1.062,1.0]))]=0           # la parrilla entera, con todo y logo
        q=(X<-2.45)&(A<.16)&(Y>.90)&(Y<1.20);z[q]=1;z[q&(Y>1.095)&(Y<1.19)&(A<.145)&(v>70)]=3         # la manija de atrás sí; el logo no
        z[(X<-2.33)&(A>.714)&(A<.85)&(Y>.80)&(Y<1.185)&(v>50)&(z==1)]=4;return z
    PI.zonas=zonas
    def pinta(p,s,c,pi,XR,RR):
        X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);te=(NY>.80)&(Y>1.72)&(A<.60)&(X>-.94)&(X<.70)&(pi!=2);s=s.copy();s[te]=25
        o,g=ori(p,s,c,pi,XR,RR);z=zonas(p,s);z[te]=1;z[pi==2]=0;v=s.max(1)
        fr=(z==8)|(z==9);m=(z==1)|fr;r=np.ones(len(p),np.float32);k=np.nonzero(z==1)[0];r[k]=relieve(p,v,k,70,22,.58)
        for q in(8,9):  # en la franja, las líneas de la lata; ni su borde ni la rayita blanca
            k=np.nonzero(z==q)[0]
            if len(k): r[k]=relieve(p,v,k,70,40,.55)
        k=np.nonzero(m)[0];d=cKDTree(p[k][fr[k],:3]).query(p[k,:3],distance_upper_bound=.02,workers=-1)[0];d2=cKDTree(p[k][~fr[k],:3]).query(p[k,:3],distance_upper_bound=.02,workers=-1)[0];r[k[np.where(fr[k],d2,d)<.012]]=1
        r[(Z>.8)&((np.abs(X+.375)<.26)&(np.abs(Y-.835)<.035)|(np.abs(X+.16)<.03)&(Y>.84)&(Y<1.37))]=1   # la costura del dibujo de Tripo
        ca=(A<.16)&(Y>.90)&(Y<1.05)&(X>2.2);o[ca]=lin(20);g[ca]=.3
        r[te|(X>1.2)&(A<.80)&(NY>.55)|(X<-2.45)&(A<.17)&(Y>.90)&(Y<1.09)]=1;o[m]=lin(GRIS)*np.power(r[m],1.6)[:,None];g[m]=.35+.35*r[m]
        sin_azul(o,~m&(z!=2)&(pi!=2));o[z==7]=lin((226,226,222));MASC['m']=m.astype(np.float32);return o,g
elif QUE=='z9':
    PI.BLANCO=PI.AZUL=(GRIS,0,GRIS);ori=PI.pinta   # un color que nadie más usa: así se sabe qué es pintura
    def pinta(p,s,pi,XR,RR):
        X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);te=(NY>.75)&(Y>1.78)&(A<.585)&(X>-.45)&(X<.62)&(pi!=2);s=s.copy();s[te]=232;v=s.max(1);sat=(v-s.min(1))/(v+1)
        o,g=ori(p,s,pi,XR,RR);m=(o[:,1]==0)&(o[:,0]>0)&(np.abs(o[:,0]-o[:,2])<1e-6)&(pi!=2);m|=te;o[m,1]=o[m,0];o[te]=lin(GRIS);g[te]=.75
        k=(X<-2.3)&(A<.735)&(Y>.79)&(Y<1.32)&(v>95)&(sat<.2)&~m&(pi!=2);o[k]=lin(GRIS)*np.power(np.clip(v[k]/170,.3,1),1.5)[:,None];g[k]=.7;m|=k   # el filo de la compuerta
        k=(X>2.15)&(A>.55)&(A<.80)&(Y>.74)&(Y<1.09)&(NX>.3)&m;o[k]=lin(np.clip(v[k]*.24,18,60))[:,None];g[k]=.5;m&=~k                                  # el marco de adentro del faro
        k=(X>.45)&(X<1.15)&(A>1.005)&(Y>1.15)&(Y<1.55)&(pi!=2);o[k]=lin(np.clip(v[k]*.2,14,46))[:,None];g[k]=.5;m&=~k                                   # los retrovisores, negros
        z=PI.zonas(p,s);sin_azul(o,~m&(z!=3)&(pi!=2))
        pla=(A<.225)&(np.abs(X)>2.3)&(Y>.53)&(Y<.735)&(s[:,0]>s[:,2]*1.35)&(v>70);o[pla]=lin((226,226,222));g[pla]=.35;MASC['m']=m.astype(np.float32);return o,g
else:
    PI.BLANCO=(GRIS,)*3;PI.AZUL=(40,41,44);ori=PI.pinta
    def pinta(p,s,pi,DEL):
        X,Y,Z=p[:,:3].T;A=np.abs(Z);s=s.copy();sir=(A>.26)&(X>.32)&(X<.54)&(Y>.57)&(Y<.72)&(pi<3)&((s[:,0]>s[:,2]*1.3)|(s[:,2]>s[:,0]*1.3)&(Y<.60));s[sir]=26  # lo que la caja de luz tiñó en los tubos
        bl,az,faro,placa,*_=PI.zonas(p,s);o,g=ori(p,s,pi,DEL);m=PI.paso(bl,.45,.75)*(1-az);v=s.max(1);sat=(v-s.min(1))/(v+1);moto=pi<3
        gb=moto&(X>.45)&(Y<.86)&(Y>.55)&(az>.3)&(A<.20);o[gb]=lin(GRIS);g[gb]=.72;m[gb]=1       # el guardabarros, de un solo color
        k=moto&(PI.paso(v,125,165)*(1-PI.paso(sat,.14,.26))>.5)&(m<.99)&~(faro&~((v>150)&(A>.165)))&~placa&~((Y<.62)&(X<.40)|(Y<.52))&~((A>.28)&(Y>1.33))&(X>-.93)&~((X>.44)&(X<.62)&(A<.09)&(Y>1.15))
        o[k]=lin(GRIS*np.clip(v[k]/215,.75,1))[:,None];g[k]=.72;m[k]=1                          # lo blanco que el modelo de servicio dejaba tal cual
        m=(m*moto).astype(np.float32);sin_azul(o,(m<.3)&moto);MASC['m']=m;return o,g
def sin_choques(*a):  # dos retazos pueden caer en el mismo punto del dibujo (las tiritas finas se cuelan): manda el más grande
    o,g=pinta(*a);f=sys._getframe(1).f_globals;n=np.array([len(j[0]) for j in f['J']]);t=np.repeat(n,n);px=f['yy'].astype(np.int64)*f['TEX']+f['xx'];q=np.lexsort((-t,px));pr=np.r_[True,np.diff(px[q])>0];d=np.empty(len(q),np.int64);d[q]=q[np.maximum.accumulate(np.where(pr,np.arange(len(q)),0))]
    k=t<t[d];print('puntos compartidos',k.sum());o,g,m=o.copy(),g.copy(),MASC['m'];o[k]=o[d[k]];g[k]=g[d[k]];m[k]=m[d[k]];return o,g
PI.pinta=sin_choques
sys.argv=['atlas.py',OUT+'/p.npz',OUT];G=runpy.run_path(D+'/atlas.py',run_name='__main__')
# ---- la máscara con la pintura marcada en rojo
from PIL import Image
T=G['TEX'];M=np.zeros((T,T),np.float32);ok=np.zeros((T,T),bool);M[G['yy'],G['xx']]=MASC['m'];ok[G['yy'],G['xx']]=True;n0=14;ok[:n0,:16*len(G['TONO'])]=True
for _ in range(24):
    if ok.all(): break
    s=np.zeros_like(M);n=np.zeros(ok.shape,np.float32)
    for dy,dx in((0,1),(0,-1),(1,0),(-1,0)): q=np.roll(ok,(dy,dx),(0,1));s+=np.roll(M,(dy,dx),(0,1))*q;n+=q
    nw=~ok&(n>0);M[nw]=s[nw]/n[nw];ok|=nw
def G2(M):  # a la mitad, quedándose con lo más pintado: sin orillas claras
    q=M.reshape(T//2,2,T//2,2).max((1,3));return np.max([np.roll(q,d,a)*f for d,a,f in((0,0,1),(1,0,.8),(-1,0,.8),(1,1,.8),(-1,1,.8))],0)
m1=np.array(Image.open(f'{OUT}/{DE}-m.webp').convert('RGB'));m1[...,0]=np.round(G2(M)*15)*17
if QUE!='moto': m1[...,2]=0
Image.fromarray(m1).save(f'{OUT}/{ID}-m.webp',lossless=True,quality=100,method=6);Image.open(f'{OUT}/{DE}.png').save(f'{OUT}/{ID}.webp',quality=86,method=6)
for f in(DE+'.png',DE+'.webp',DE+'-m.webp'): os.remove(f'{OUT}/{f}')
# ---- sin bancas (se reconocen por su tono) y con las medidas nuevas
P=json.load(open(OUT+'/partes.json'));me=json.load(open(OUT+'/meta.json'));[P.pop(k,None) for k in('luzR','luzB')];me.pop('luces',None)
if QUE=='dmax':
    t=[(16*list(G['TONO']).index(k)+8)/T for k in('cojin','pata')]
    for q in P.values(): U=np.array(q['U']);b=(np.abs(U[:,1]-7/T)<1e-5)&(np.abs(U[:,:1]-np.array(t)).min(1)<1e-5);q['F']=[f for f in q['F'] if not b[f].all()]
me['H']=round(max(max(v[1] for v in P[k]['P']) for k in('body','glass') if k in P),3)
json.dump(P,open(OUT+'/partes.json','w'));json.dump(me,open(OUT+'/meta.json','w'));print(ID,me['H'],{k:len(q['F']) for k,q in P.items()})
