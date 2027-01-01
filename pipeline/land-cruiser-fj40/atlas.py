# 2) Dibujo nuevo para la malla ya aligerada: parte cada pieza en retazos (las funciones de carros-tripo/3-atlas.py), copia el color del
# modelo original, empareja la pintura y agrega a mano lo que se ve al abrir una puerta.
# uso: W=<dir con m.npz y tex0.png> python3 atlas.py <p.npz> <dir de salida>
import sys,os,json,numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from base import P as OP,N as ON,F as OF,UV as OUV,W as WD
from medidas import *;from medidas import dist as mdist;import pintura as PI
SRC,OUT=sys.argv[1:3];TEX=int(os.environ.get('TEX',2048));PAD=3;CRUDO=os.environ.get('CRUDO');os.makedirs(OUT,exist_ok=True)
D=np.load(SRC);cz=CZ
AX=np.array([[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],float);PR=[(2,1),(2,1),(0,2),(0,2),(0,1),(0,1)]
def unir(n,a,b):
    lab=np.arange(n)
    while True:
        m=np.minimum(lab[a],lab[b]);q=lab.copy();np.minimum.at(q,a,m);np.minimum.at(q,b,m);q=q[q]
        if (q==lab).all(): return lab
        lab=q
def bari(u,v,t,x,y,ar):
    w0=((u[t,1]-x)*(v[t,2]-y)-(v[t,1]-y)*(u[t,2]-x))/ar[t];w1=((u[t,2]-x)*(v[t,0]-y)-(v[t,2]-y)*(u[t,0]-x))/ar[t];return np.stack([w0,w1,1-w0-w1],1)
def raster(u,v,h=0.):
    x0=np.floor(u.min(1)-.5).astype(int);x1=np.ceil(u.max(1)+.5).astype(int);y0=np.floor(v.min(1)-.5).astype(int);y1=np.ceil(v.max(1)+.5).astype(int)
    w=x1-x0+1;n=w*(y1-y0+1);t=np.repeat(np.arange(len(u)),n);c=np.r_[0,np.cumsum(n)];k=np.arange(len(t))-np.repeat(c[:-1],n)
    xx=x0[t]+k%w[t];yy=y0[t]+k//w[t];ar=(u[:,1]-u[:,0])*(v[:,2]-v[:,0])-(v[:,1]-v[:,0])*(u[:,2]-u[:,0]);ar=np.where(np.abs(ar)<1e-12,1e-12,ar)
    W=bari(u,v,t,xx+.5,yy+.5,ar);m=(W>=-h).all(1);return t[m],xx[m],yy[m],W[m]
def retazos(P):
    fn=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]);ar=np.linalg.norm(fn,axis=1)+1e-15;fn/=ar[:,None]
    _,E=np.unique(np.round(P.reshape(-1,3)*2e4),axis=0,return_inverse=True);E=E.ravel().reshape(-1,3)
    e=np.sort(np.concatenate([E[:,[0,1]],E[:,[1,2]],E[:,[2,0]]]),1);t=np.tile(np.arange(len(P)),3);o=np.lexsort((e[:,1],e[:,0]));s=(e[o][1:]==e[o][:-1]).all(1);A,B=t[o][:-1][s],t[o][1:][s]
    d=fn@AX.T;lab=d.argmax(1);n_=np.arange(len(P))
    for _ in range(12):
        v=np.zeros((len(P),6));np.add.at(v,(A,lab[B]),1);np.add.at(v,(B,lab[A]),1);v[n_,lab]+=.6;v[d<.42]=-1;n=v.argmax(1);n=np.where(v.max(1)>0,n,lab)
        if (n==lab).all(): break
        lab=n
    for tope in(.0004,.0015,.004):
        k=lab[A]==lab[B];g=unir(len(P),A[k],B[k]);ch=np.bincount(g,ar/2,len(P))[g]<tope;v=np.zeros((len(P),6))
        x=~k&ch[A]&(~ch[B]|(g[B]<g[A]));np.add.at(v,(g[A[x]],lab[B[x]]),1);x=~k&ch[B]&(~ch[A]|(g[A]<g[B]));np.add.at(v,(g[B[x]],lab[A[x]]),1)
        peor=np.full((len(P),6),9.);np.minimum.at(peor,g,d);v[peor<.10]=0;n=v[g].argmax(1);lab=np.where(v[g].max(1)>0,n,lab)
    capa=np.zeros(len(P),int)
    for _ in range(6):
        k=(lab[A]==lab[B])&(capa[A]==capa[B]);g=unir(len(P),A[k],B[k]);mov=0
        for l in range(6):
            m=np.nonzero(lab==l)[0]
            if not len(m): continue
            i,j=PR[l];dep=P[m].mean(1)@AX[l];tt,xx,yy,_w=raster(P[m][:,:,i]*250,P[m][:,:,j]*250);gg=g[m][tt]
            key=np.stack([gg,xx,yy],1);q=np.lexsort((-dep[tt],yy,xx,gg));key=key[q];tq=tt[q];seg=np.r_[False,(key[1:]==key[:-1]).all(1)]
            tap=np.bincount(tq[seg],minlength=len(m));tot=np.bincount(tq,minlength=len(m));mal=(tap>.35*tot)&(tap>=3);capa[m[mal]]+=1;mov+=mal.sum()
        if not mov: break
    k=(lab[A]==lab[B])&(capa[A]==capa[B]);return lab,unir(len(P),A[k],B[k]),fn,ar/2
# ---- normales: las del modelo original, las que miran para el mismo lado que el triángulo
on=ON;AN=cKDTree(np.c_[OP,on*.03]);
def normales(T,off=(0,0,0)):
    fn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-15;c=T.mean(1,keepdims=True);q=(T*.96+c*.04+np.array(off)).reshape(-1,3);f=np.repeat(fn,3,0)
    d,i=AN.query(np.c_[q,f*.03],k=6,workers=-1);n=on[i];w=(np.einsum('ijk,ik->ij',n,f)>.45)[...,None]/(d[...,None]+1e-3);s=(n*w).sum(1)+f*1e-6;s/=np.linalg.norm(s,axis=1,keepdims=True);return s.reshape(T.shape)
T0={k:D[k+'V'][D[k+'F']] for k in('body','doorR','doorL','far')}
# ---- la rueda, torneada. El eje es z y mira hacia afuera; la de adelante y la de atrás solo cambian el plato del centro
SEG=26;_t=np.arange(SEG)*2*np.pi/SEG+np.pi/SEG
def tornea(PF):
    v=np.array([[(r*np.cos(a),r*np.sin(a),z) for a in _t] for r,z in PF]);i=np.arange(SEG);j=(i+1)%SEG;T=[]
    for a in range(len(PF)-1):
        T.append(np.stack([v[a][i],v[a+1][i],v[a+1][j]],1))
        if PF[a][0]>.001: T.append(np.stack([v[a][i],v[a+1][j],v[a][j]],1))
    T=np.concatenate(T);q=np.linalg.norm(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),axis=1)>1e-9;return T[q]
T0['wheel']=np.concatenate([tornea(PLATOF),tornea(PERFIL)]);T0['cR']=tornea(PLATOR);T0['cS']=tornea(PLATOS)
# ---- lo que se agrega a mano: (triángulos, tono)
EX=[];FON,ASI,TAB,GOMA,GRISC,ESPE,ACERO='fondo','asiento','tablero','goma','gris','espejo','acero'
def quad(q,c,k='body'): q=np.array(q,float);EX.append((q[[0,1,2]],c,k));EX.append((q[[0,2,3]],c,k))
def caja(x0,x1,y0,y1,z0,z1,c,inc=0):  # caja sin la tapa de abajo; inc: cuánto se echa para atrás la de arriba
    a=[(x0,y0,z0),(x1,y0,z0),(x1,y0,z1),(x0,y0,z1)];d=[(x-inc,y1,z) for x,_,z in a]
    for i in range(4): j=(i+1)%4;quad([a[j],a[i],d[i],d[j]],c)
    quad(d[::-1],c)
# al abrir una puerta: un túnel oscuro con la forma de la puerta que cruza la cabina, con los asientos, el tablero y el volante
R=[];_c=(LIN.max(0)+LIN.min(0))/2;_h=(LIN.max(0)-LIN.min(0))/2;LG=_c+(LIN-_c)*(1+.02/_h)  # un poquito más grande que la puerta, para que no se vea luz por la ranura
for i in range(len(LG)):
    a,b=LG[i],LG[(i+1)%len(LG)];n=max(1,int(np.hypot(*(b-a))/.45));R+=[a+(b-a)*j/n for j in range(n)]
area=sum(R[i][0]*R[(i+1)%len(R)][1]-R[(i+1)%len(R)][0]*R[i][1] for i in range(len(R)))
for s in(1,-1):
    z=lambda p:float(piel_z(p[0],p[1]))-.012
    for i in range(len(R)):
        a,b=R[i],R[(i+1)%len(R)];q=[(a[0],a[1],s*z(a)),(b[0],b[1],s*z(b)),(b[0],b[1],0),(a[0],a[1],0)];quad(q if (area>0)==(s>0) else q[::-1],FON)
    y_a,y_b=LIN[:,1].min(),LIN[:,1].max();ys=[y_a-.02,y_a+.05,y_a+.12,.95,1.20,1.24,1.30,1.45,1.60,1.70,y_b+.02]  # la cara de adentro de la puerta
    def corte(y):
        Y_=min(max(y,y_a+.012),y_b-.012)+1e-4
        x=[a[0]+(b[0]-a[0])*(Y_-a[1])/(b[1]-a[1]) for a,b in zip(LIN,np.roll(LIN,-1,0)) if (a[1]-Y_)*(b[1]-Y_)<0];return min(x)-.02,max(x)+.02  # sobra un poco para tapar la ranura
    for y0,y1 in zip(ys,ys[1:]):
        a,b=corte(y0),corte(y1);zi=lambda x,y:s*(float(piel_z(x,y))-.045);q=[(a[0],y0,zi(a[0],y0)),(a[1],y0,zi(a[1],y0)),(b[1],y1,zi(b[1],y1)),(b[0],y1,zi(b[0],y1))];quad(q[::-1] if s>0 else q,TAB if y1<1.25 else FON,'doorR' if s>0 else 'doorL')
    caja(-.52,-.06,y_a+.04,.98,s*.36-.23,s*.36+.23,ASI);caja(-.60,-.46,.94,1.42,s*.36-.22,s*.36+.22,ASI,.03)
# el canto: el borde cortado de la carrocería y de cada puerta se dobla hacia adentro, para que tengan espesor
from collections import Counter
for k in('body','doorR','doorL'):
    V_=np.unique(np.round(T0[k].reshape(-1,3),6),axis=0,return_inverse=True);F_=V_[1].reshape(-1,3);V_=V_[0];e=np.concatenate([F_[:,[0,1]],F_[:,[1,2]],F_[:,[2,0]]]);cu=Counter(map(tuple,e.tolist()));n0=len(EX)
    for a,b in cu:
        if (b,a) in cu: continue
        q=V_[[a,b]];m=q.mean(0)
        if abs(abs(m[2])-piel_z(m[0],m[1]))>.05 or (np.abs(mdist(q[:,:2],LIN))>.03).any(): continue
        d=np.array([0,0,-np.sign(m[2])*(.07 if k=='body' else .036)]);quad([q[1],q[0],q[0]+d,q[1]+d],FON if k=='body' else TAB,k)
    print('canto',k,len(EX)-n0)
caja(.04,.23,.95,1.245,-.62,.62,TAB,-.02);caja(-.45,.10,.62,.74,-.12,.12,TAB)
c=np.array([-.10,1.17,-.36]);e1,e2=np.array([0,0,1.]),np.array([.42,.908,0]);n=14;t=np.arange(n)*2*np.pi/n;an_=lambda r:c+r*(np.cos(t)[:,None]*e1+np.sin(t)[:,None]*e2);A_,B_=an_(.182),an_(.152)
for i in range(n): j=(i+1)%n;q=[A_[i],A_[j],B_[j],B_[i]];quad(q,GOMA);quad(q[::-1],GOMA)
quad([c-e1*.16-e2*.02,c-e1*.16+e2*.02,c+e1*.16+e2*.02,c+e1*.16-e2*.02],GOMA)
# ---- lo que no salió en las vistas limpias y sí está en la lámina: espejos con su brazo, plumas, escape y ganchos de arrastre
def tubo(pts,r,c,k='body',n=6):
    pts=np.array(pts,float);A=[]
    for i,p in enumerate(pts):
        d=pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)];d/=np.linalg.norm(d);a=np.cross(d,[0,1,.13]);a/=np.linalg.norm(a);b=np.cross(d,a);t=np.arange(n)*2*np.pi/n;A.append(p+r*(np.cos(t)[:,None]*a+np.sin(t)[:,None]*b))
    for p,q in zip(A,A[1:]):
        for i in range(n): j=(i+1)%n;quad([p[i],p[j],q[j],q[i]],c,k)
    for p,o in((A[0],1),(A[-1],-1)):
        for i in range(1,n-1): EX.append((np.array([p[0],p[i+1],p[i]] if o>0 else [p[0],p[i],p[i+1]]),c,k))
def espejo(s,k):
    z0=float(piel_z(.09,1.19));caja3((.073,.107),(1.165,1.215),(s*(z0-.005),s*(z0+.016)),GRISC,k)
    tubo([(.09,1.19,s*(z0+.012)),(.09,1.235,s*(z0+.035)),(.085,1.252,s*(z0+.065)),(.075,1.255,s*.862),(.062,1.275,s*.876),(.058,1.33,s*.876)],.0065,GRISC,k)
    t=np.arange(16)*2*np.pi/16;e=lambda f,a,b:np.c_[np.full(16,f),1.385+b*np.sign(np.sin(t))*np.abs(np.sin(t))**.55,s*.876+a*np.sign(np.cos(t))*np.abs(np.cos(t))**.55]
    L=[e(.040,.064,.084),e(.046,.068,.088),e(.060,.066,.086),e(.072,.052,.070),e(.078,.026,.038)]
    for p,q in zip(L,L[1:]):
        for i in range(16): j=(i+1)%16;f=[p[i],q[i],q[j],p[j]];quad(f,GRISC,k)
    for p,c,o in((L[0],ESPE,1),(L[-1],GRISC,-1)):
        for i in range(1,15): f=[p[0],p[i],p[i+1]];EX.append((np.array(f if o>0 else f[::-1]),c,k))
def caja3(x,y,z,c,k='body'):
    a,b=np.array([x,y,z]).min(1),np.array([x,y,z]).max(1)
    for i in range(3):
        u,v=(i+1)%3,(i+2)%3
        for l,o in((a[i],-1),(b[i],1)):
            q=np.zeros((4,3));q[:,i]=l;q[:,u]=[a[u],b[u],b[u],a[u]];q[:,v]=[a[v],a[v],b[v],b[v]];quad(q if o>0 else q[::-1],c,k)
espejo(1,'doorR');espejo(-1,'doorL')
pb=lambda z,y:(.154+(1.754-y)*.2188+.014,y,z)
for a,b in(((.134,1.335),(.50,1.425)),((-.395,1.335),(-.02,1.425))): tubo([pb(*a),pb((a[0]+b[0])/2,(a[1]+b[1])/2+.008),pb(*b)],.006,GOMA,n=4)
tubo([(-1.40,.455,.50),(-1.55,.462,.56),(-1.66,.457,.62)],.026,ACERO,n=10);tubo([(-1.65,.457,.615),(-1.72,.450,.67),(-1.82,.438,.76)],.029,GRISC,n=10)
for z in(.40,-.40): tubo([(1.70,.575,z),(1.70,.625,z),(1.725,.652,z),(1.752,.650,z),(1.765,.628,z)],.009,GOMA,n=5)
# paneles negros por dentro: que no se vea el cielo por entre el chasis y las latas
for s in(1,-1):
    for x0,x1,y0,y1 in((-1.80,-.72,.50,.80),(-.72,.50,.44,.66),(.50,1.50,.50,.86)): q=[(x0,y0,s*.34),(x1,y0,s*.34),(x1,y1,s*.34),(x0,y1,s*.34)];quad(q if s>0 else q[::-1],FON)
quad([(-1.86,.84,-.66),(-1.86,1.27,-.66),(-1.86,1.27,-.30),(-1.86,.84,-.30)],FON)   # el hueco que Tripo dejó detrás de la de repuesto
def torno(T):  # normales de la rueda: suaves, con filo donde el perfil dobla fuerte
    f=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);n_=np.linalg.norm(f,axis=1,keepdims=True);u=f/(n_+1e-15);_,q=np.unique(T.reshape(-1,3).round(6),axis=0,return_inverse=True);q=q.ravel();fi=np.repeat(np.arange(len(T)),3);o=np.zeros((len(q),3));or_=np.argsort(q,kind='stable');co=np.split(or_,np.nonzero(np.diff(q[or_]))[0]+1)
    for c in co: a=fi[c];w=(u[a]@u[a].T)>.75;o[c]=w@f[a]
    return (o/(np.linalg.norm(o,axis=1,keepdims=True)+1e-15)).reshape(T.shape)
PZ={k:np.concatenate([T,torno(T) if k in('wheel','cR','cS') else normales(T),np.zeros(T.shape[:2]+(2,))],-1) for k,T in T0.items()}
for k in('body','doorR','doorL','far'):
    T=PZ[k][...,:3];c=T.mean(1);f=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);f/=np.linalg.norm(f,axis=1,keepdims=True)+1e-15;a=np.abs(c[:,2])
    m=(k!='body')&PI.caja_(c[:,0],c[:,1])&(a>.66)&(a<.80);m|=(c[:,0]>1.50)&(c[:,0]<1.56)&(f[:,0]>.8)&(a<.30)&(((c[:,1]>.79)&(c[:,1]<.95)&(a<.245))|((c[:,1]>.675)&(c[:,1]<.735)));PZ[k][m,:,3:6]=f[m][:,None]
    dy,dz=T[...,1]-.8735,np.abs(T[...,2])-.3855;h=(np.hypot(dy,dz).max(1)<.097)&(c[:,0]>1.5)&(c[:,0]<1.62);q=np.stack([np.full(dy.shape,.085),dy*.35,dz*np.sign(T[...,2])*.35],-1);q/=np.linalg.norm(q,axis=-1,keepdims=True);PZ[k][h,:,3:6]=q[h]
# ---- retazos y tamaño de cada uno
CH=[]
for pz,T in PZ.items():
    if pz in('wheel','cR','cS'): CH.append((pz,np.arange(len(T)),4,{'wheel':1.25,'cR':1.25,'cS':1.1}[pz]));continue
    lab,g,fn,ar=retazos(T[...,:3]);C=T[...,:3].mean(1)
    for q in np.unique(g):
        m=np.nonzero(g==q)[0];l=lab[m[0]];c=(C[m]*ar[m][:,None]).sum(0)/ar[m].sum();a=ar[m].sum();s=1.;az=abs(c[2])
        if pz=='far': s=.27 if l in(4,5) else .24 if l!=3 else .05
        elif pz!='body': s=1.15 if l in(4,5) and az>.45 else .4
        else:
            s=1.0
            if l==3: s=.15
            elif l==1: s=1.35
            elif l==0: s=1.5 if c[0]>1.4 else 1.0 if c[1]>1.28 else .7
            elif l==2: s=.55 if c[1]>1.7 else .85
            if c[1]<.52 and az<.75 and -1.78<c[0]<1.62: s=min(s,.15)
            if min(np.hypot(c[0]-x,c[1]-y) for x,y in XR)<.50 and az<.735 and c[1]<.9: s=min(s,.15)
            if 1.7<c[0] or c[0]<-1.9: s=max(s,.7)
        CH.append((pz,m,l,s))
# la cara de la llanta lleva su círculo entero reservado: las llantas de lejos la usan como un disco y no deben agarrar lo de los huecos
CARA=next(i for i,c in enumerate(CH) if c[0]=='wheel')
print('retazos',len(CH))
# Se acomodan por su forma (no por su rectángulo) en una rejilla de 4 puntos: caben casi un tercio más grandes.
def acomoda(k,GR=4):
    from scipy.ndimage import binary_fill_holes
    from scipy.fft import rfft2,irfft2,next_fast_len
    n=TEX//GR;L=[];pos={}
    for i,(pz,m,l,s) in enumerate(CH):
        a,b=PR[l];q=PZ[pz][m][...,:3][...,[a,b]];lo=q.min((0,1));lo=np.minimum(lo,-ARO*1.05) if i==CARA else lo;u=(q-lo)*k*s+PAD+.5;w,h=np.ceil(u.max((0,1))+PAD).astype(int);w,h=(max(w,int((2.1*ARO)*k*s)+2*PAD+1),max(h,int((2.1*ARO)*k*s)+2*PAD+1)) if i==CARA else (w,h);w,h=(w+GR-1)//GR,(h+GR-1)//GR
        if min(w,h)<=3: M=np.ones((h,w),bool)
        else:
            _,xx,yy,_w=raster(u[...,0]/GR*2,u[...,1]/GR*2,.05);f=np.zeros((2*h+4,2*w+4),bool);f[yy.clip(0,2*h+1)+1,xx.clip(0,2*w+1)+1]=1;f=f|np.roll(f,1,0)|np.roll(f,-1,0);f=f|np.roll(f,1,1)|np.roll(f,-1,1);f=f|np.roll(f,1,0)|np.roll(f,-1,0)|np.roll(f,1,1)|np.roll(f,-1,1);M=f[1:2*h+1,1:2*w+1].reshape(h,2,w,2).any((1,3));M=M|(np.hypot(*(np.stack(np.meshgrid((np.arange(w)+.5)*GR,(np.arange(h)+.5)*GR),0)-PAD-ARO*1.05*k*s))<ARO*1.05*k*s) if i==CARA else M
        L.append((M.sum(),i,M,lo))
    if sum(a for a,*_ in L)>n*n*.93: return None
    L.sort(key=lambda r:(-max(r[2].shape)*(r[0]>60),-r[0]));oc=np.zeros((n,n),bool);oc[:96//GR,:TONOS//GR]=1;fo=None;N2=next_fast_len(2*n)
    for a,i,M,lo in L:
        best=None
        if a<=24 or min(M.shape)<=2:  # los chiquitos, con ventana directa
            for rot in(0,1):
                Q=M.T if rot else M;h,w=Q.shape
                if max(h,w)>n: continue
                S=np.pad(oc.astype(np.int32).cumsum(0).cumsum(1),((1,0),(1,0)));li=(S[h:,w:]-S[:-h,w:]-S[h:,:-w]+S[:-h,:-w])==0
                if li.any(): j=np.argmax(li);y,x=divmod(int(j),li.shape[1]);best=(y,x,rot,Q);break
        else:
            fo=rfft2(oc.astype(np.float32),(n,n),workers=4)
            for rot in(0,1):
                Q=M.T if rot else M;h,w=Q.shape
                if h>n or w>n: continue
                q=np.zeros((n,n),np.float32);q[:h,:w]=Q;cr=irfft2(fo*np.conj(rfft2(q,workers=4)),(n,n),workers=4)[:n-h+1,:n-w+1];li=cr<.5
                if li.any():
                    y,x=np.nonzero(li);j=np.argmin(np.maximum(y+h,x+w)*4+y+x);r=(max(y[j]+h,x[j]+w),y[j],x[j],rot,Q)
                    if best is None or r[0]<best[0]: best=r
            if best: best=best[1:]
        if best is None: return None
        y,x,rot,Q=best;oc[y:y+Q.shape[0],x:x+Q.shape[1]]|=Q;pos[i]=(int(x)*GR,int(y)*GR,rot,lo)
    return pos
TONO={FON:(.0045,.0045,.0050,.05),ASI:(.030,.030,.032,.08),TAB:(.014,.014,.015,.12),GOMA:(.007,.007,.0073,.10),GRISC:(.34,.34,.35,.6),ESPE:(.20,.23,.26,1.),ACERO:(.055,.052,.05,.35)};TONOS=16*len(TONO)+144;HX,HY,HW,HH=16*len(TONO)+8,8,128,80
for K in ([float(os.environ['KP'])] if 'KP' in os.environ else range(520,250,-10)):
    POS=acomoda(K)
    if POS: break
print('puntos por metro',round(K),flush=True)
# ---- color del original: esquinas y centros de sus triángulos
tex=np.asarray(Image.open(WD+'/tex0.png').convert('RGB'));lin=lambda a:np.power(np.asarray(a,np.float32)/255,2.2)
QN=on[OF].mean(1);QN/=np.linalg.norm(QN,axis=1,keepdims=True)+1e-9;ARB=cKDTree(np.c_[OP[OF].mean(1),QN*.02].astype(np.float32),balanced_tree=False,compact_nodes=False)
def copia(p,n):  # el color del punto más cercano del modelo original, leído en su propio dibujo (no solo en las esquinas de sus triángulos)
    f=ARB.query(np.c_[p,n*.02],k=8,workers=-1,eps=.1)[1];T=OP[OF[f]];a=T[:,:,0];e1=T[:,:,1]-a;e2=T[:,:,2]-a;q=p[:,None]-a;d11=(e1*e1).sum(-1);d12=(e1*e2).sum(-1);d22=(e2*e2).sum(-1);q1=(q*e1).sum(-1);q2=(q*e2).sum(-1);D_=d11*d22-d12*d12+1e-18
    w1=(d22*q1-d12*q2)/D_;w2=(d11*q2-d12*q1)/D_;w=np.clip(np.stack([1-w1-w2,w1,w2],-1),0,None);w/=w.sum(-1,keepdims=True);r=((np.einsum('ijk,ijkl->ijl',w,T)-p[:,None])**2).sum(-1)+((QN[f]*n[:,None]).sum(-1)<.3)*1e-3
    k=r.argmin(1);i=np.arange(len(p));uv=np.einsum('ik,ikl->il',w[i,k],OUV[OF[f[i,k]]]);H,W_=tex.shape[:2];x=(uv[:,0]*W_-.5).clip(0,W_-1.001);y=(uv[:,1]*H-.5).clip(0,H-1.001);X,Y=x.astype(int),y.astype(int);x=(x-X)[:,None];y=(y-Y)[:,None]
    return ((tex[Y,X]*(1-x)+tex[Y,X+1]*x)*(1-y)+(tex[Y+1,X]*(1-x)+tex[Y+1,X+1]*x)*y).astype(np.float32)
BUF=np.zeros((TEX,TEX,5),np.float32);LL=np.zeros((TEX,TEX),bool);J=[]
for i,(pz,mm,l,s) in enumerate(CH):
    a,b=PR[l];T=PZ[pz][mm];x,y,rot,lo=POS[i];uv=(T[...,[a,b]]-lo)*K*s+PAD+.5
    if rot: uv=uv[...,::-1]
    uv=uv+[x,y];T[...,6:8]=uv/TEX;PZ[pz][mm]=T;t,xx,yy,w=raster(uv[...,0],uv[...,1],.08);ok=(xx>=0)&(yy>=0)&(xx<TEX)&(yy<TEX);t,xx,yy,w=t[ok],xx[ok],yy[ok],w[ok]
    p=np.einsum('ij,ijk->ik',w,T[t][...,:6]);p[:,3:]/=np.linalg.norm(p[:,3:],axis=1,keepdims=True)+1e-9
    if pz in('wheel','cR','cS'): p[:,:3]+=[XR[0][0],XR[0][1],cz]
    J.append((yy,xx,p,np.full(len(p),{'body':0,'doorR':1,'doorL':1,'wheel':2,'far':3,'cR':4,'cS':5}[pz]),np.full(len(p),K*s)))
yy,xx,p,pi,den=(np.concatenate([j[i] for j in J]) for i in range(5));print('puntos',len(p))

from concurrent.futures import ThreadPoolExecutor
with ThreadPoolExecutor(4) as e: sr=np.concatenate(list(e.map(lambda a:copia(p[a:a+200000,:3],p[a:a+200000,3:]),range(0,len(p),200000))))
c=lin(sr);np.savez(OUT+'/puntos.npz',p=p.astype(np.float32),s=sr,pi=pi)
if CRUDO: g=np.full(len(p),.5)
else: c,g=PI.pinta(p,sr,pi)
# dos retazos pueden caer en el mismo punto del dibujo (las tiritas finas se cuelan): manda el más grande
n=np.array([len(j[0]) for j in J]);o=np.argsort(np.repeat(n,n),kind='stable');yy,xx,c,g=yy[o],xx[o],c[o],g[o];mk=PI.MASC['m'][o] if not CRUDO else np.zeros(len(o))
BUF[yy,xx]=np.c_[c,g,mk];LL[yy,xx]=True;print('imagen usada %.0f %%'%(LL.mean()*100))
for i,(k,v) in enumerate(TONO.items()): BUF[:14,i*16:i*16+16]=v+(0,);LL[:14,i*16:i*16+16]=True
h=PI.huella(HW,HH);h=np.pad(np.r_[h[-7:],h,h[:7]],((0,0),(7,7),(0,0)),'edge');BUF[HY-7:HY+HH+7,HX-7:HX+HW+7]=np.dstack([h,np.full(h.shape[:2],.04),np.zeros(h.shape[:2])]);LL[HY-7:HY+HH+7,HX-7:HX+HW+7]=True
ok=LL.copy()
for _ in range(24):
    if ok.all(): break
    s=np.zeros_like(BUF);n=np.zeros(ok.shape,np.float32)
    for dy,dx in((0,1),(0,-1),(1,0),(-1,0)): o=np.roll(ok,(dy,dx),(0,1));s+=np.roll(BUF,(dy,dx),(0,1))*o[...,None];n+=o
    nw=~ok&(n>0);BUF[nw]=s[nw]/n[nw][:,None];ok|=nw
# la máscara va a la mitad: donde se mezcla (el filo de franjas y letras) el dibujo se corrige para que no salga un borde claro; con un gris medio, porque sale en ocho colores
q=np.round(np.clip(BUF[...,4].reshape(TEX//2,2,TEX//2,2).mean((1,3)),0,1)*15)/15;q=np.asarray(Image.fromarray(q.astype(np.float32)).resize((TEX,TEX),Image.BILINEAR))[...,None];fa=np.power(np.array(PI.FABRICA)/255,2.2)/(222/255)**2.2
k=(q>.01)&(q<.99) if not CRUDO else q>9;BUF[...,:3]=np.where(k,np.clip(BUF[...,:3]*(1-BUF[...,4:]+BUF[...,4:]*fa)/(1-q+q*fa),0,1),BUF[...,:3])
c1=np.clip(np.power(np.clip(BUF[...,:3],0,1),1/2.2)*255+.5,0,255).astype(np.uint8);gl=BUF[...,3].reshape(TEX//2,2,TEX//2,2).mean((1,3));m1=np.zeros((TEX//2,TEX//2,3),np.uint8);q=BUF[...,4].reshape(TEX//2,2,TEX//2,2).mean((1,3));m1[...,0]=np.round(np.clip(q,0,1)*15)*17;m1[...,1]=np.round(np.clip(gl,0,1)*15)*17
Image.fromarray(c1).save(OUT+'/'+ID+'.png');Image.fromarray(c1).save(OUT+'/'+ID+'.webp',quality=86,method=6);Image.fromarray(m1).save(OUT+'/'+ID+'-m.webp',lossless=True,quality=100,method=6)
# ---- lo agregado a mano, con su tono; y las tapas que alumbran
def suma(k,ts,tono=None,uv=None):
    T=np.array(ts,float);n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-15;x=np.zeros(T.shape[:2]+(8,));x[...,:3]=T;x[...,3:6]=n[:,None]
    x[...,6:8]=[(16*list(TONO).index(tono)+8)/TEX,7/TEX];PZ[k]=np.concatenate([PZ[k],x])
B=PZ['body']
if not CRUDO:
    for k in('head','tail'): PZ[k]=PI.lente(B,k)
# la banda de rodadura y la espalda de las ruedas, con su dibujo aparte; y cada rueda con su plato
def pega(T,uv): x=np.zeros(T.shape[:2]+(8,));x[...,:3]=T;x[...,3:6]=torno(T);x[...,6:8]=uv;return x
BA=tornea(HOMBRO);L_=np.r_[0,np.cumsum(np.hypot(*np.diff(HOMBRO,axis=0).T))];L_=L_/L_[-1];u=np.zeros(BA.shape[:2])
for (r,z),l in zip(HOMBRO,L_): u[(np.abs(np.hypot(BA[...,0],BA[...,1])-r)<1e-6)&(np.abs(BA[...,2]-z)<1e-6)]=l
w=(np.arctan2(BA[...,1],BA[...,0])-_t[0])/(2*np.pi/SEG);w=np.round(w)%SEG;w[w.max(1)-w.min(1)>SEG/2]=np.where(w[w.max(1)-w.min(1)>SEG/2]==0,SEG,w[w.max(1)-w.min(1)>SEG/2]);w=(w-2*np.floor(w.min(1)/2)[:,None])/2
BA=pega(BA,np.stack([(HX+u*HW)/TEX,(HY+w*HH)/TEX],-1));tn=lambda c:[(16*list(TONO).index(c)+8)/TEX,7/TEX];ES=pega(tornea(ATRASR),tn(GOMA));_rw=np.hypot(PZ['wheel'][...,0],PZ['wheel'][...,1]).max(1);ARO_=PZ['wheel'][_rw>CUBO+1e-5]
def repuesto(T): q=T.copy();q[...,:3]=np.stack([-T[...,2]+REP[0],T[...,1]+REP[1],T[...,0]+REP[2]],-1);q[...,3:6]=np.stack([-T[...,5],T[...,4],T[...,3]],-1);return q
PZ['body']=np.concatenate([PZ['body'],repuesto(np.concatenate([PZ.pop('cS'),ARO_,BA,ES[:SEG*2]]))]);PZ['wheelR']=np.concatenate([ARO_,PZ.pop('cR'),BA,ES]);PZ['wheel']=np.concatenate([PZ['wheel'],BA,ES])
# lo suelto de las puertas (pedacitos del marco del techo) se queda en la carrocería: no se va con la puerta al abrirla
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
for k in('doorR','doorL'):
    D_=PZ[k];_,q=np.unique(D_[...,:3].reshape(-1,3).round(4),axis=0,return_inverse=True);q=q.reshape(-1,3);e=np.concatenate([q[:,:2],q[:,1:]]);l=connected_components(coo_matrix((np.ones(len(e)),e.T),(q.max()+1,)*2))[1][q[:,0]];g=l==np.bincount(l).argmax()
    PZ['body']=np.concatenate([PZ['body'],D_[~g]]);PZ[k]=D_[g]
for t in TONO:
    for k in('body','doorR','doorL'):
        q=[a for a,b,d in EX if b==t and d==k]
        if q: suma(k,q,t)
# de lejos, llantas sencillas con la misma cara (el aro sale del mismo dibujo que las de cerca)
def calza(r0,r1):
    q=PZ['wheel'].reshape(-1,8);r=np.hypot(q[:,0],q[:,1]);q=q[(q[:,5]>.5)&(q[:,2]>0)&(r>=r0)&(r<r1)];M=np.c_[q[:,:2],np.ones(len(q))];rg=np.random.default_rng(1);mej=(0,)
    for _ in range(3000):
        i=rg.choice(len(q),3,replace=False)
        if abs(np.linalg.det(M[i]))<.0004: continue
        X=np.linalg.solve(M[i],q[i,6:]);n=(abs(M@X-q[:,6:]).max(1)<.0015).sum()
        if n>mej[0]: mej=(n,X)
    print('llanta de lejos',r0,r1,mej[0],len(q));return mej[1]
RR=RF;X0=X=calza(0,ARO*1.2);n=16;a_=np.arange(n)*2*np.pi/n;an=lambda r,z:np.c_[r*np.cos(a_),r*np.sin(a_),np.full(n,z)]
def gajos(A,B_,uv=None,X=X):
    r=[];
    for i in range(n):
        j=(i+1)%n
        for t in((A[i],A[j],B_[j]),(A[i],B_[j],B_[i])):
            t=np.array(t);k=np.cross(t[1]-t[0],t[2]-t[0]);l=np.linalg.norm(k)
            if l>1e-9: r.append(np.c_[t,np.tile(k/l,(3,1)),np.c_[t[:,:2],np.ones(3)]@X if uv is None else np.tile(uv,(3,1))])
    return np.array(r)
goma=np.array([(16*list(TONO).index(GOMA)+8)/TEX,7/TEX])
def cara(t):  # hacia afuera
    k=np.cross(t[1,:3]-t[0,:3],t[2,:3]-t[0,:3]);c=t[:,:3].mean(0);f=np.array([0,0,1.]) if np.hypot(*c[:2])<RR*.93 and c[2]>0 else np.array([c[0],c[1],.01])
    if k@f<0: t=t[::-1].copy();k=-k
    t[:,3:6]=k/np.linalg.norm(k);return t
z0,z1,z2,zi=(.070,.112,.085,-.110);ll=np.array([cara(t) for t in np.concatenate([gajos(an(1e-4,z0),an(ARO,z1-.012),X=X0),gajos(an(ARO,z1-.012),an(RR*.9,z1)),gajos(an(RR*.9,z1),an(RR,z2),goma),gajos(an(RR,z2),an(RR,zi),goma)])])
tapa=np.zeros((n-2,3,8));tapa[...,6:]=goma;tapa[...,5]=-1;_b=an(RR,zi)  # la cara de adentro, para que no se vea hueca
for i in range(1,n-1): tapa[i-1,:,:3]=_b[[0,i+1,i]]
ll=np.concatenate([ll,tapa])
L_=[PZ['far'],repuesto(ll[:-len(tapa)])];EJ=[(x,y,CZ) for x,y in XR]
for x,y,c in EJ:
    for s in(1,-1): q=ll.copy();q[...,:3]*=[s,1,s];q[...,3:6]*=[s,1,s];q[...,:3]+=[x,y,s*c];L_.append(q)
PZ['far']=np.concatenate(L_)
# al centro del carro con todo y la de repuesto, que así los mide el juego
DX=-(PZ['body'][...,0].max()+PZ['body'][...,0].min())/2
for k in PZ:
    if k not in('wheel','wheelR'): PZ[k][...,0]+=DX
EJ=[(x+DX,y,c) for x,y,c in EJ];print('corrido',DX)
o={k:np.asarray(v,np.float32) for k,v in PZ.items()};np.savez(OUT+'/piezas.npz',**o);print({k:len(v) for k,v in o.items()})
R_=lambda v:[round(float(a),4) for a in v];todo=np.concatenate([PZ[k][...,:3].reshape(-1,3) for k in('body',)])
H=float(todo[:,1].max());L=float(np.ptp(todo[:,0]));w=float(np.ptp(todo[:,2]));print('medidas',L,w,H)
bi=(BISEL[0]+DX,)+tuple(BISEL[1:])
json.dump(dict(negra=True,L=round(L,3),W=round(w,3),H=round(H,3),tex=1,wheel=dict(r=RF,pos=[R_((x,y,s*c)) for x,y,c in EJ for s in(1,-1)]),doors=[dict(side=s,hinge=R_((bi[0],bi[1],s*bi[2]))) for s in(1,-1)]),open(OUT+'/meta.json','w'));print(open(OUT+'/meta.json').read())
part={}
for k,v in o.items():
    q=v.reshape(-1,8);r=np.c_[np.round(q[:,:3]*1e5),np.round(q[:,3:6]*40),np.round(q[:,6:]*2**14)];_,i,inv=np.unique(r,axis=0,return_index=True,return_inverse=True);q=q[i];part[k]=dict(P=q[:,:3].round(5).tolist(),N=q[:,3:6].round(4).tolist(),U=q[:,6:].round(6).tolist(),F=inv.ravel().reshape(-1,3).tolist())
json.dump(part,open(OUT+'/partes.json','w'))
