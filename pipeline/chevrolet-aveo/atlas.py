# 2) Dibujo nuevo para la malla ya aligerada: parte cada pieza en retazos (las funciones de carros-tripo/3-atlas.py), copia el color del
# modelo original, empareja la pintura, escribe los letreros y agrega a mano lo que se ve al abrir una puerta, el disco de freno, la antena y,
# para el taxi, la rueda de acero y el copete. Salen dos dibujos con la misma malla y la misma máscara: el de calle y el del taxi.
# uso: W=<dir con m.npz y tex0.png> python3 atlas.py <p.npz> <dir de salida>
import sys,os,json,numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from base import P as OP,N as ON,F as OF,UV as OUV,W as WD
from letreros import todos,copete
from medidas import piel_z,dist,SITIOS;import pintura as PI
from scipy.ndimage import binary_fill_holes
ID='m_chevrolet_aveo'
SRC,OUT=sys.argv[1:3];TEX=int(os.environ.get('TEX',2048));PAD=3;CRUDO=os.environ.get('CRUDO');os.makedirs(OUT,exist_ok=True)
D=np.load(SRC);XR,RR,cz,LIN=D['XR'],float(D['RR']),float(D['cz']),D['LIN']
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
T0={k:D[k+'V'][D[k+'F']] for k in('body','doorR','doorL','wheel','far')}
# ---- lo que se agrega a mano: (triángulos, tono)
EX=[];FON,ASI,TAB,GOMA,DISCO='fondo','asiento','tablero','goma','disco'
def quad(q,c,k='body'): q=np.array(q,float);EX.append((q[[0,1,2]],c,k));EX.append((q[[0,2,3]],c,k))
def caja(x0,x1,y0,y1,z0,z1,c,inc=0):  # caja sin la tapa de abajo; inc: cuánto se echa para atrás la de arriba
    a=[(x0,y0,z0),(x1,y0,z0),(x1,y0,z1),(x0,y0,z1)];d=[(x-inc,y1,z) for x,_,z in a]
    for i in range(4): j=(i+1)%4;quad([a[j],a[i],d[i],d[j]],c)
    quad(d[::-1],c)
# al abrir una puerta: un túnel oscuro con la forma de la puerta que cruza la cabina, con los asientos, el tablero y el volante
R=[];_c=(LIN.max(0)+LIN.min(0))/2;_h=(LIN.max(0)-LIN.min(0))/2;LG=_c+(LIN-_c)*(1+.02/_h)  # un poquito más grande que la puerta, para que no se vea luz por la ranura
for i in range(len(LG)):
    a,b=LG[i],LG[(i+1)%len(LG)];n=max(1,int(np.hypot(*(b-a))/.35));R+=[a+(b-a)*j/n for j in range(n)]
area=sum(R[i][0]*R[(i+1)%len(R)][1]-R[(i+1)%len(R)][0]*R[i][1] for i in range(len(R)))
_q=T0['body'].reshape(-1,3);_q=_q[(np.abs(_q[:,2])>.5)&(np.abs(dist(_q[:,:2],LIN))<.03)]  # la lata junto a la puerta: el túnel empieza por dentro de ella
for s in(1,-1):
    q_=_q[_q[:,2]*s>0]
    def z(p): d=np.hypot(*(q_[:,:2]-p[:2]).T);return float(np.sort(np.abs(q_[d<max(.05,np.sort(d)[3]+1e-6),2]))[:3].mean())-.022
    for i in range(len(R)):
        a,b=R[i],R[(i+1)%len(R)];q=[(a[0],a[1],s*z(a)),(b[0],b[1],s*z(b)),(b[0],b[1],0),(a[0],a[1],0)];quad(q if (area>0)==(s>0) else q[::-1],FON)
    ys=[.318,.50,.74,.90,.97,1.08,1.20,1.30,1.41]  # la cara de adentro de la puerta
    def corte(y):
        Y_=min(max(y,.33),1.40)
        x=[a[0]+(b[0]-a[0])*(Y_-a[1])/(b[1]-a[1]) for a,b in zip(LIN,np.roll(LIN,-1,0)) if (a[1]-Y_)*(b[1]-Y_)<0];return min(x)-.02,max(x)+.02  # sobra un poco para tapar la ranura
    for y0,y1 in zip(ys,ys[1:]):
        a,b=corte(y0),corte(y1);z0,z1=[s*(float(piel_z(y))-.035) for y in(y0,y1)];q=[(a[0],y0,z0),(a[1],y0,z0),(b[1],y1,z1),(b[0],y1,z1)];quad(q[::-1] if s>0 else q,TAB if y1<1.0 else FON,'doorR' if s>0 else 'doorL')
    caja(-.20,.30,.38,.56,s*.37-.24,s*.37+.24,ASI);caja(-.30,-.13,.50,1.03,s*.37-.23,s*.37+.23,ASI,.10);caja(-.38,-.29,1.05,1.21,s*.37-.12,s*.37+.12,ASI,.03)
# el canto: el borde cortado de la carrocería y de cada puerta se dobla hacia adentro, para que tengan espesor
from collections import Counter
for k in('body','doorR','doorL'):
    V_=np.unique(np.round(T0[k].reshape(-1,3),6),axis=0,return_inverse=True);F_=V_[1].reshape(-1,3);V_=V_[0];e=np.concatenate([F_[:,[0,1]],F_[:,[1,2]],F_[:,[2,0]]]);cu=Counter(map(tuple,e.tolist()));n0=len(EX)
    for a,b in cu:
        if (b,a) in cu: continue
        q=V_[[a,b]];m=q.mean(0)
        if abs(m[2])<.53 or (np.abs(dist(q[:,:2],LIN))>.03).any(): continue
        d=np.array([0,0,-np.sign(m[2])*(.07 if k=='body' else .036)]);quad([q[1],q[0],q[0]+d,q[1]+d],FON if k=='body' else TAB,k)
    print('canto',k,len(EX)-n0)
caja(.62,.895,.58,.88,-.74,.74,TAB,-.02);caja(.05,.62,.29,.55,-.11,.11,TAB)
c=np.array([.55,.82,-.37]);e1,e2=np.array([0,0,1.]),np.array([.42,.908,0]);n=14;t=np.arange(n)*2*np.pi/n;an_=lambda r:c+r*(np.cos(t)[:,None]*e1+np.sin(t)[:,None]*e2);A_,B_=an_(.18),an_(.150)
for i in range(n): j=(i+1)%n;q=[A_[i],A_[j],B_[j],B_[i]];quad(q,GOMA);quad(q[::-1],GOMA)
quad([c-e1*.16-e2*.02,c-e1*.16+e2*.02,c+e1*.16+e2*.02,c+e1*.16-e2*.02],GOMA)
# el disco de freno, liso, y la tapa de adentro de la rueda
for x,y in XR:  # el fondo de los guardafangos, por si quedó algún hueco
    for s in(1,-1):
        t=np.arange(12)*2*np.pi/12
        for i in range(1,11): q=[(x+.350*np.cos(a),max(.20,y+.350*np.sin(a)),s*.57) for a in(t[0],t[i],t[i+1])];EX.append((np.array(q if s>0 else q[::-1]),FON,'body'))
t=np.arange(18)*2*np.pi/18;c_=lambda r,z:np.c_[r*np.cos(t),r*np.sin(t),np.full(18,z)];M=[c_(1e-4,-.066),c_(.070,-.066),c_(.135,-.066),c_(.196,-.085),c_(1e-4,-.10)]
for i in range(18):
    j=(i+1)%18;quad([M[0][i],M[1][i],M[1][j],M[0][j]],GOMA,'wheel');quad([M[1][i],M[2][i],M[2][j],M[1][j]],DISCO,'wheel');quad([M[2][i],M[3][i],M[3][j],M[2][j]],FON,'wheel');quad([M[4][j],M[3][j],M[3][i],M[4][i]],FON,'wheel')
PZ={k:np.concatenate([T,normales(T,(XR[0][0],XR[0][1],cz) if k=='wheel' else (0,0,0)),np.zeros(T.shape[:2]+(2,))],-1) for k,T in T0.items()}
# ---- la rueda de acero del taxi: se tornea; su cara la pinta pintura.py (acero)
PF=np.array([(1e-4,.052),(.029,.052),(.034,.046),(.072,.046),(.092,.060),(.140,.066),(.182,.060),(.190,.076),(.205,.084),(.222,.094),(.255,.101),(.285,.097),(.300,.080),(.307,.055),(.307,-.075),(.290,-.095),(1e-4,-.095)]);n=28;t=np.arange(n)*2*np.pi/n
sn=np.c_[-np.diff(PF[:,1]),np.diff(PF[:,0])];sn/=np.linalg.norm(sn,axis=1,keepdims=True);L_=[]
nor=lambda i,j:(lambda v:v/np.linalg.norm(v))(sn[i]+(sn[j] if 0<=j<len(sn) and sn[i]@sn[j]>.55 else 0))
for i in range(len(sn)):
    na,nb=nor(i,i-1),nor(i,i+1)
    for k in range(n):
        v=lambda q,m,a:np.r_[q[0]*np.cos(a),q[0]*np.sin(a),q[1],m[0]*np.cos(a),m[0]*np.sin(a),m[1],0,0];a,b=t[k],t[(k+1)%n];A_,B_,C_,D_=v(PF[i],na,a),v(PF[i+1],nb,a),v(PF[i+1],nb,b),v(PF[i],na,b)
        for q in((A_,B_,C_),(A_,C_,D_)):
            if np.linalg.norm(np.cross(q[1][:3]-q[0][:3],q[2][:3]-q[0][:3]))>1e-7: L_.append(q)
PZ['ruedaTaxi']=np.array(L_)
# ---- el copete del taxi: un trapecio crema sobre una base negra; y la antena del de calle
def prisma(x0,z0,y0,x1,z1,y1):
    a=[(-x0,y0,-z0),(x0,y0,-z0),(x0,y0,z0),(-x0,y0,z0)];d=[(-x1,y1,-z1),(x1,y1,-z1),(x1,y1,z1),(-x1,y1,z1)];Q=[[a[j],a[i],d[i],d[j]] for i,j in((0,1),(1,2),(2,3),(3,0))]+[d[::-1]];o=[]
    for q in Q:
        q=np.array(q,float);m=np.cross(q[1]-q[0],q[2]-q[0]);m/=np.linalg.norm(m)
        for t_ in([0,1,2],[0,2,3]): o.append(np.c_[q[t_],np.tile(m,(3,1)),np.zeros((3,2))])
    return o
COP=(1.520,1.660);PZ['copete']=np.array(prisma(.105,.228,1.478,.100,.223,COP[0])+prisma(.088,.212,COP[0],.046,.176,COP[1]))
q=T0['body'].reshape(-1,3);ya=q[(np.abs(q[:,0]+.89)<.12)&(np.abs(q[:,2])<.10),1].max()-.004;PZ['antena']=np.zeros((0,3,8));n=5;t=np.arange(n)*2*np.pi/n
for a,b,ra,rb in(((-.875,ya),(-.885,ya+.030),.030,.010),((-.885,ya+.026),(-1.005,ya+.150),.0045,.0032)):
    a,b=np.array([*a,0.]),np.array([*b,0.]);e=(b-a)/np.linalg.norm(b-a) if ra<.02 else np.array([0,1.,0]);e1=np.array([0,0,1.]);e2=np.cross(e,e1);A_,B_=[c+ra_*(np.cos(t)[:,None]*e1+np.sin(t)[:,None]*e2) for c,ra_ in((a,ra),(b,rb))]
    for i in range(n): j=(i+1)%n;q=np.array([A_[i],A_[j],B_[j],B_[i]]);m=np.cross(q[1]-q[0],q[2]-q[0])@(q.mean(0)-(a+b)/2);quad(q if m>0 else q[::-1],GOMA,'antena')
    q=[(b,B_[i],B_[(i+1)%n]) for i in range(n)];EX+=[(np.array(x if np.cross(x[1]-x[0],x[2]-x[0])@e>0 else x[::-1]),GOMA,'antena') for x in q]
# ---- retazos y tamaño de cada uno
CH=[]
for pz,T in PZ.items():
    lab,g,fn,ar=retazos(T[...,:3]);C=T[...,:3].mean(1)
    for q in np.unique(g):
        m=np.nonzero(g==q)[0];l=lab[m[0]];c=(C[m]*ar[m][:,None]).sum(0)/ar[m].sum();a=ar[m].sum();s=1.;az=abs(c[2])
        if pz=='wheel': s=1.45 if l==4 and np.hypot(c[0],c[1])<.25 else .8 if l==4 else .25
        elif pz=='ruedaTaxi': s=1.05 if l==4 else .22
        elif pz=='copete': s=1.0 if l in(0,1) and c[1]>1.53 else .3
        elif pz=='far': s=.34 if l in(4,5) else .30 if l!=3 else .05
        elif pz!='body': s=1.1 if l in(4,5) and az>.5 else .4
        else:
            s=.95
            if l==3: s=.55 if c[1]>.24 and (c[0]>1.75 or c[0]<-1.62) and az<.80 or c[1]>.8 else .14
            elif l==1: s=1.25 if c[0]<-1.75 else .55
            elif l==0: s=1.25 if c[0]>1.6 else .6
            elif l==2: s=.66
            elif c[0]>1.75: s=1.15
            if l==3 and .16<c[1]<=.24 and abs(c[0])>1.62: s=.42
            elif c[1]<.32 and abs(c[0])<1.62 and az<.76 or c[1]<.21: s=min(s,.12)
            if min(np.hypot(c[0]-x,c[1]-y) for x,y in XR)<.42 and az<.84 and c[1]<.80: s=min(s,.12)
        CH.append((pz,m,l,s))
print('retazos',len(CH))
# Se acomodan por su forma (no por su rectángulo) en una rejilla de 4 puntos: caben casi un tercio más grandes.
def acomoda(k,GR=4):
    from scipy.fft import rfft2,irfft2,next_fast_len
    n=TEX//GR;L=[];pos={}
    for i,(pz,m,l,s) in enumerate(CH):
        a,b=PR[l];q=PZ[pz][m][...,:3][...,[a,b]];lo=q.min((0,1));u=(q-lo)*k*s+PAD+.5;w,h=np.ceil(u.max((0,1))+PAD).astype(int);w,h=(w+GR-1)//GR,(h+GR-1)//GR
        if min(w,h)<=3: M=np.ones((h,w),bool)
        else:
            _,xx,yy,_w=raster(u[...,0]/GR*2,u[...,1]/GR*2,.05);f=np.zeros((2*h+4,2*w+4),bool);f[yy.clip(0,2*h+1)+1,xx.clip(0,2*w+1)+1]=1;f=f|np.roll(f,1,0)|np.roll(f,-1,0);f=f|np.roll(f,1,1)|np.roll(f,-1,1);f=f|np.roll(f,1,0)|np.roll(f,-1,0)|np.roll(f,1,1)|np.roll(f,-1,1);M=f[1:2*h+1,1:2*w+1].reshape(h,2,w,2).any((1,3))
        if pz=='wheel' and l==4 and min(w,h)>20: M=binary_fill_holes(M)  # entre los rayos no va nada más: la llanta de lejos usa ese mismo pedazo entero
        L.append((M.sum(),i,M,lo))
    if sum(a for a,*_ in L)>n*n*.93: return None
    L.sort(key=lambda r:(-max(r[2].shape)*(r[0]>60),-r[0]));oc=np.zeros((n,n),bool);oc[:TONOS//GR,:TONOS//GR]=1;fo=None;N2=next_fast_len(2*n)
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
TONO={FON:(.0045,.0045,.0050,.05),ASI:(.030,.030,.032,.08),TAB:(.014,.014,.015,.12),GOMA:(.005,.005,.0055,.15),DISCO:(.10,.10,.105,.45)};TONOS=16*len(TONO)
for K in ([float(os.environ['KP'])] if 'KP' in os.environ else (420,410,400,390,380,360,340,320,300,280)):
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
BUF=np.zeros((TEX,TEX,8),np.float32);LL=np.zeros((TEX,TEX),bool);J=[]
for i,(pz,mm,l,s) in enumerate(CH):
    a,b=PR[l];T=PZ[pz][mm];x,y,rot,lo=POS[i];uv=(T[...,[a,b]]-lo)*K*s+PAD+.5
    if rot: uv=uv[...,::-1]
    uv=uv+[x,y];T[...,6:8]=uv/TEX;PZ[pz][mm]=T;t,xx,yy,w=raster(uv[...,0],uv[...,1],.08);ok=(xx>=0)&(yy>=0)&(xx<TEX)&(yy<TEX);t,xx,yy,w=t[ok],xx[ok],yy[ok],w[ok]
    p=np.einsum('ij,ijk->ik',w,T[t][...,:6]);p[:,3:]/=np.linalg.norm(p[:,3:],axis=1,keepdims=True)+1e-9
    if pz=='wheel': p[:,:3]+=[XR[0][0],XR[0][1],cz]
    J.append((yy,xx,p,np.full(len(p),{'body':0,'doorR':1,'doorL':1,'wheel':2,'far':3,'ruedaTaxi':4,'copete':5,'antena':6}[pz]),np.full(len(p),K*s)))
yy,xx,p,pi,den=(np.concatenate([j[i] for j in J]) for i in range(5));print('puntos',len(p))

from concurrent.futures import ThreadPoolExecutor
with ThreadPoolExecutor(4) as e: sr=np.concatenate(list(e.map(lambda a:copia(p[a:a+200000,:3],p[a:a+200000,3:]),range(0,len(p),200000))))
c=lin(sr);np.savez(OUT+'/puntos.npz',p=p.astype(np.float32),s=sr,pi=pi)
if CRUDO: g=np.full(len(p),.5);c2=c
else: c,g,c2=PI.pinta(p,sr,pi)
if not CRUDO:
    X,Y,Z,NX,NY,NZ=p.T
    for ver,v,cx,cy,w,im in todos(SITIOS):
        LK=im.shape[1]/w;h=im.shape[0]/LK;es=1.
        if v in('vidrio','luneta'): s=1 if v=='vidrio' else -1;m=(X*s>.35)&(PI.MASC['z']==3)&(NX*s>.05);u=(cx-Z)*s;es=1.45  # acostados en el vidrio: un poco menos altos vistos de frente
        elif v in('frente','atras'): s=1 if v=='frente' else -1;m=(X*s>1.75)&(NX*s>.10);u=(cx-Z)*s
        else: s=1 if v=='der' else -1;m=(Z*s>.70)&(NZ*s>.2);u=(X-cx)*s
        d=(cy-Y)*es;m=m&(np.abs(u)<w/2)&(np.abs(d)<h/2)&(pi!=2)&(pi<4)
        for lejos in(False,True):  # cada densidad con su copia ya achicada, para que no salten puntos
            k=np.nonzero(m&((pi==3)==lejos))[0]
            if not len(k): continue
            f=max(1.,LK/np.median(den[k])/1.25);n=(max(2,round(im.shape[1]/f)),max(2,round(im.shape[0]/f)));pre=im.copy();pre[...,:3]=lin(pre[...,:3]*255)*pre[...,3:]
            a=np.stack([np.asarray(Image.fromarray(pre[...,q]).resize(n,Image.BOX)) for q in range(4)],-1);x_=((u[k]/w+.5)*n[0]-.5).clip(0,n[0]-1.001);y_=((d[k]/h+.5)*n[1]-.5).clip(0,n[1]-1.001);j,i=x_.astype(int),y_.astype(int);fx,fy=(x_-j)[:,None],(y_-i)[:,None]
            q=(a[i,j]*(1-fx)+a[i,j+1]*fx)*(1-fy)+(a[i+1,j]*(1-fx)+a[i+1,j+1]*fx)*fy;c2[k]=c2[k]*(1-q[:,3:])+q[:,:3]
            if not ver: c[k]=c[k]*(1-q[:,3:])+q[:,:3];g[k]=g[k]*(1-q[:,3])+.55*q[:,3];PI.MASC['m'][k]*=1-q[:,3]
    # el copete: crema, con TAXI adelante y atrás, sobre su base negra
    k=np.nonzero(pi==5)[0];im=np.asarray(copete().convert('RGB').resize((460,160),Image.BOX)).astype(np.float32);s=np.sign(NX[k]);u=-Z[k]*s;j=((u/.46+.5)*460).astype(int).clip(0,459);i=(((sum(COP)/2+.006-Y[k])/.16+.5)*160).astype(int).clip(0,159)
    q=np.where((np.abs(NX[k])>.6)[:,None],im[i,j],np.array([250,240,196.]));q=np.where((Y[k]<COP[0]-.0005)[:,None]|(NY[k]>.9)[:,None]&(Y[k]<COP[0]+.01)[:,None],20.,q);c[k]=c2[k]=lin(q);g[k]=.45
# dos retazos pueden caer en el mismo punto del dibujo (las tiritas finas se cuelan): manda el más grande
n=np.array([len(j[0]) for j in J]);o=np.argsort(np.repeat(n,n),kind='stable');yy,xx,c,g,c2=yy[o],xx[o],c[o],g[o],c2[o];mk=PI.MASC['m'][o] if not CRUDO else np.zeros(len(o))
BUF[yy,xx]=np.c_[c,g,mk,c2];LL[yy,xx]=True;print('imagen usada %.0f %%'%(LL.mean()*100))
for i,(k,v) in enumerate(TONO.items()): BUF[:14,i*16:i*16+16]=v+(0,)+v[:3];LL[:14,i*16:i*16+16]=True
def calza(r0,r1):
    q=PZ['wheel'].reshape(-1,8);r=np.hypot(q[:,0],q[:,1]);q=q[(q[:,5]>.5)&(q[:,2]>0)&(r>=r0)&(r<r1)];M=np.c_[q[:,:2],np.ones(len(q))];rg=np.random.default_rng(1);mej=(0,)
    for _ in range(3000):
        i=rg.choice(len(q),3,replace=False)
        if abs(np.linalg.det(M[i]))<.0004: continue
        X=np.linalg.solve(M[i],q[i,6:]);n=(abs(M@X-q[:,6:]).max(1)<.0015).sum()
        if n>mej[0]: mej=(n,X)
    print('llanta de lejos',r0,r1,mej[0],len(q));return mej[1]
X0,X=calza(0,.200),calza(.215,.305)
# en el dibujo del taxi, la llanta de lejos (que usa este mismo pedazo) también es de acero, entera; en el de calle, entre los rayos va oscuro
if not CRUDO:
    J_=np.linalg.inv(X0[:2]);c0=X0[2]*TEX;h=int(np.abs(X0[:2]).sum()*.21*TEX)+2;gx,gy=np.meshgrid(*[np.arange(max(0,int(c0[i])-h),min(TEX,int(c0[i])+h)) for i in(0,1)]);w=(np.stack([gx+.5,gy+.5],-1)/TEX-X0[2])@J_;m=np.hypot(w[...,0],w[...,1])<.2068
    gx,gy,w=gx[m],gy[m],w[m];BUF[gy,gx,5:8]=lin(PI.acero(w[:,0],w[:,1])[0])[:,None];q=~LL[gy,gx];BUF[gy[q],gx[q],:3]=lin(11);BUF[gy[q],gx[q],3]=.1;LL[gy,gx]=True
ok=LL.copy()
for _ in range(24):
    if ok.all(): break
    s=np.zeros_like(BUF);n=np.zeros(ok.shape,np.float32)
    for dy,dx in((0,1),(0,-1),(1,0),(-1,0)): o=np.roll(ok,(dy,dx),(0,1));s+=np.roll(BUF,(dy,dx),(0,1))*o[...,None];n+=o
    nw=~ok&(n>0);BUF[nw]=s[nw]/n[nw][:,None];ok|=nw
# la máscara va a la mitad y con el borde suave: donde se mezcla, el dibujo de calle se corrige para que no salga un borde claro. Con un gris (fa)
# y no con el azul de fábrica: si no, en los carros blancos y plateados queda un hilo celeste en cada borde. El del taxi no la usa: sale tal cual
from scipy.ndimage import gaussian_filter as _gf
def _mitad(a): return a.reshape(TEX//2,2,TEX//2,2).mean((1,3))
m0=np.clip(BUF[...,4],0,1);fa=.08;q2=np.round(np.clip(_mitad(_gf(m0,1.) if not CRUDO else m0),0,1)*51)/51;q=np.asarray(Image.fromarray(q2.astype(np.float32)).resize((TEX,TEX),Image.BILINEAR))[...,None]
if not CRUDO:
    pl=(m0>.98).astype(np.float32);pe=_gf(pl,2.)[...,None];G=np.stack([_gf(BUF[...,j]*pl,2.) for j in range(3)],-1)/np.maximum(pe,1e-4);G=np.where(pe>.01,G,(222/255)**2.2)  # la pintura de al lado
    T=np.clip(BUF[...,:3]-G*m0[...,None]*(1-fa),0,1);T=np.where(m0[...,None]>.98,BUF[...,:3]*fa,T);BUF[...,:3]=np.where((q>.01)&(q<.995),np.clip(T/(1-q+q*fa),0,1),BUF[...,:3])  # T: lo que se tiene que ver
c1,cx=(np.clip(np.power(np.clip(BUF[...,q],0,1),1/2.2)*255+.5,0,255).astype(np.uint8) for q in(slice(0,3),slice(5,8)));gl=_mitad(BUF[...,3]);m1=np.zeros((TEX//2,TEX//2,3),np.uint8);m1[...,0]=np.round(q2*255);m1[...,1]=np.round(np.clip(gl,0,1)*15)*17
for a,b in((c1,''),(cx,'-taxi')): Image.fromarray(a).save(OUT+'/'+ID+b+'.png',compress_level=1);Image.fromarray(a).save(OUT+'/'+ID+b+'.webp',quality=84,method=6)
Image.fromarray(m1).save(OUT+'/'+ID+'-m.webp',lossless=True,quality=100,method=6)
# ---- lo agregado a mano, con su tono; y las tapas que alumbran
def suma(k,ts,tono=None,uv=None):
    T=np.array(ts,float);n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-15;x=np.zeros(T.shape[:2]+(8,));x[...,:3]=T;x[...,3:6]=n[:,None]
    x[...,6:8]=[(16*list(TONO).index(tono)+8)/TEX,7/TEX];PZ[k]=np.concatenate([PZ[k],x])
# lo suelto de las puertas (pedacitos del marco del techo) se queda en la carrocería: no se va con la puerta al abrirla
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
for k in('doorR','doorL'):
    D_=PZ[k];_,q=np.unique(D_[...,:3].reshape(-1,3).round(4),axis=0,return_inverse=True);q=q.reshape(-1,3);e=np.concatenate([q[:,:2],q[:,1:]]);l=connected_components(coo_matrix((np.ones(len(e)),e.T),(q.max()+1,)*2))[1][q[:,0]];g=l==np.bincount(l).argmax()
    PZ['body']=np.concatenate([PZ['body'],D_[~g]]);PZ[k]=D_[g]
for t in TONO:
    for k in('body','doorR','doorL','wheel','antena'):
        q=[a for a,b,d in EX if b==t and d==k]
        if q: suma(k,q,t)
B=PZ['body']
if not CRUDO:
    for k in('head','tail'): PZ[k]=PI.lente(B,k)
# de lejos, llantas sencillas con la misma cara (el aro sale del mismo dibujo que las de cerca)
n=16;a_=np.arange(n)*2*np.pi/n;an=lambda r,z:np.c_[r*np.cos(a_),r*np.sin(a_),np.full(n,z)]
def gajos(A,B_,uv=None,X=X):
    r=[];
    for i in range(n):
        j=(i+1)%n
        for t in((A[i],A[j],B_[j]),(A[i],B_[j],B_[i])):
            t=np.array(t);k=np.cross(t[1]-t[0],t[2]-t[0]);l=np.linalg.norm(k)
            if l>1e-9: r.append(np.c_[t,np.tile(k/l,(3,1)),np.c_[t[:,:2],np.ones(3)]@X if uv is None else np.tile(uv,(3,1))])
    return np.array(r)
goma=np.array([.285,0,1])@X
def cara(t):  # hacia afuera
    k=np.cross(t[1,:3]-t[0,:3],t[2,:3]-t[0,:3]);c=t[:,:3].mean(0);f=np.array([0,0,1.]) if np.hypot(*c[:2])<.275 and c[2]>0 else np.array([c[0],c[1],0]) if c[2]<.1 else np.array([c[0],c[1],.3])
    if k@f<0: t=t[::-1].copy();k=-k
    t[:,3:6]=k/np.linalg.norm(k);return t
ll=np.array([cara(t) for t in np.concatenate([gajos(an(1e-4,.076),an(.205,.084),X=X0),gajos(an(.205,.084),an(.285,.100),X=X),gajos(an(.285,.100),an(RR,.068),goma),gajos(an(RR,.068),an(RR,-.095),goma)])])
tapa=np.zeros((n-2,3,8));tapa[...,6:]=goma;tapa[...,5]=-1;_b=an(RR,-.095)  # la cara de adentro, para que no se vea hueca
for i in range(1,n-1): tapa[i-1,:,:3]=_b[[0,i+1,i]]
ll=np.concatenate([ll,tapa]);L_=[PZ['far']]
for x,y in XR:
    for s in(1,-1): q=ll.copy();q[...,:3]*=[s,1,s];q[...,3:6]*=[s,1,s];q[...,:3]+=[x,y,s*cz];L_.append(q)
PZ['far']=np.concatenate(L_)
# la goma venía 2 cm achatada por arriba, donde Tripo la pegó al guardafango: se estira hasta el radio, del aro hacia afuera
q=PZ['wheel'].reshape(-1,8);r=np.hypot(q[:,0],q[:,1]);a=np.arctan2(q[:,1],q[:,0]);ce=np.linspace(-np.pi,np.pi,49)
rm=np.array([r[abs((a-c+np.pi)%(2*np.pi)-np.pi)<.14].max() for c in ce]);rm=np.interp(a,ce,rm);t=np.clip((r-.212)/(rm-.212),0,1)
q[:,:2]*=((r+t*(RR-rm))/np.maximum(r,1e-6))[:,None];PZ['wheel']=q.reshape(-1,3,8)
o={k:np.asarray(v,np.float32) for k,v in PZ.items()};np.savez(OUT+'/piezas.npz',**o);print({k:len(v) for k,v in o.items()})
R_=lambda v:[round(float(a),4) for a in v];todo=np.concatenate([PZ[k][...,:3].reshape(-1,3) for k in('body','doorL','doorR')])
xm=lambda k:PZ[k][...,0].max()
H=float(todo[:,1].max());L=float(np.ptp(todo[:,0]));w=float(np.ptp(todo[:,2]));print('medidas',L,w,H)
json.dump(dict(L=round(L,3),W=round(w,3),H=round(H,3),tex=1,wheel=dict(r=RR,pos=[R_((XR[i][0],XR[i][1],s*cz)) for i in(0,1) for s in(1,-1)]),doors=[dict(side=s,hinge=R_((LIN[:,0].max(),.6,s*.86))) for s in(1,-1)]),open(OUT+'/meta.json','w'))
def junta(q,c=np.cos(np.radians(28))):  # en un mismo punto, las normales que casi coinciden quedan en una sola: menos vértices
    _,g=np.unique(np.c_[np.round(q[:,:3]*2e4),np.round(q[:,6:]*2**14)],axis=0,return_inverse=True);g=g.ravel();o=np.argsort(g,kind='stable');N=q[:,3:6].copy()
    for t in np.split(o,np.flatnonzero(np.diff(g[o]))+1):
        rest=list(t)
        while rest:
            m=N[rest[0]].copy();k=[i for i in rest if N[i]@m>c];m=N[k].sum(0);q[k,3:6]=m/np.linalg.norm(m);rest=[i for i in rest if i not in k]
    return q
part={}
for k,v in o.items():
    q=junta(v.reshape(-1,8).astype(float));r=np.c_[np.round(q[:,:3]*1e5),np.round(q[:,3:6]*40),np.round(q[:,6:]*2**14)];_,i,inv=np.unique(r,axis=0,return_index=True,return_inverse=True);q=q[i];part[k]=dict(P=q[:,:3].round(5).tolist(),N=q[:,3:6].round(4).tolist(),U=q[:,6:].round(6).tolist(),F=inv.ravel().reshape(-1,3).tolist())
json.dump(part,open(OUT+'/partes.json','w'))
