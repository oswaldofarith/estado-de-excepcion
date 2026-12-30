# 2) Dibujo nuevo para la malla ya aligerada: parte cada pieza en retazos (las funciones de carros-tripo/3-atlas.py), copia el color del
# modelo original, empareja la pintura, escribe los letreros y agrega a mano lo que se ve al abrir una puerta, el disco de freno, las placas y la
# antena. Salen dos dibujos con la misma malla y la misma máscara: el del particular y el del taxi (-taxi). Lo que solo lleva el taxi va en piezas
# aparte: `ruedaTaxi` (rueda con aro de acero) y `copete`.
# uso: W=<dir con m.npz y tex0.png> python3 atlas.py <p.npz> <dir de salida>
import sys,os,json,numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from base import P as OP,N as ON,F as OF,UV as OUV,W as WD
from letreros import todos,cartel,PLACA_F,PLACA_A,PLACA_W,PLACA_H,PLACA_X
from medidas import piel_z;import pintura as PI
from scipy.ndimage import binary_fill_holes
ID='m_renault_logan'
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
for s in(1,-1):
    z=lambda p:float(piel_z(p[1]))-.012
    for i in range(len(R)):
        a,b=R[i],R[(i+1)%len(R)];q=[(a[0],a[1],s*z(a)),(b[0],b[1],s*z(b)),(b[0],b[1],0),(a[0],a[1],0)];quad(q if (area>0)==(s>0) else q[::-1],FON)
    ys=[.313,.50,.74,.90,.98,1.09,1.21,1.33,1.430]  # la cara de adentro de la puerta
    def corte(y):
        Y_=min(max(y,.335),1.425)+1.3e-4
        x=[a[0]+(b[0]-a[0])*(Y_-a[1])/(b[1]-a[1]) for a,b in zip(LIN,np.roll(LIN,-1,0)) if (a[1]-Y_)*(b[1]-Y_)<0];return min(x)-.02,max(x)+.02  # sobra un poco para tapar la ranura
    for y0,y1 in zip(ys,ys[1:]):
        a,b=corte(y0),corte(y1);z0,z1=[s*(float(piel_z(y))-.035) for y in(y0,y1)];q=[(a[0],y0,z0),(a[1],y0,z0),(b[1],y1,z1),(b[0],y1,z1)];quad(q[::-1] if s>0 else q,TAB if y1<1.0 else FON,'doorR' if s>0 else 'doorL')
    caja(-.16,.32,.40,.60,s*.35-.23,s*.35+.23,ASI);caja(-.20,-.06,.54,1.10,s*.35-.22,s*.35+.22,ASI,.10);caja(-.28,-.19,1.12,1.29,s*.35-.12,s*.35+.12,ASI,.03)
# el canto: el borde cortado de la carrocería y de cada puerta se dobla hacia adentro, para que tengan espesor
from collections import Counter
from medidas import dist
for k in('body','doorR','doorL'):
    V_=np.unique(np.round(T0[k].reshape(-1,3),6),axis=0,return_inverse=True);F_=V_[1].reshape(-1,3);V_=V_[0];e=np.concatenate([F_[:,[0,1]],F_[:,[1,2]],F_[:,[2,0]]]);cu=Counter(map(tuple,e.tolist()));n0=len(EX)
    for a,b in cu:
        if (b,a) in cu: continue
        q=V_[[a,b]];m=q.mean(0)
        if abs(m[2])<.50 or (np.abs(dist(q[:,:2],LIN))>.03).any(): continue
        d=np.array([0,0,-np.sign(m[2])*(.07 if k=='body' else .036)]);quad([q[1],q[0],q[0]+d,q[1]+d],FON if k=='body' else TAB,k)
    print('canto',k,len(EX)-n0)
caja(.62,.895,.60,.92,-.72,.72,TAB,-.02);caja(.05,.62,.33,.58,-.11,.11,TAB)
c=np.array([.54,.87,-.35]);e1,e2=np.array([0,0,1.]),np.array([.42,.908,0]);n=14;t=np.arange(n)*2*np.pi/n;an_=lambda r:c+r*(np.cos(t)[:,None]*e1+np.sin(t)[:,None]*e2);A_,B_=an_(.18),an_(.150)
for i in range(n): j=(i+1)%n;q=[A_[i],A_[j],B_[j],B_[i]];quad(q,GOMA);quad(q[::-1],GOMA)
quad([c-e1*.16-e2*.02,c-e1*.16+e2*.02,c+e1*.16+e2*.02,c+e1*.16-e2*.02],GOMA)
# el disco de freno, liso, y la tapa de adentro de la rueda
for x,y in XR:  # el fondo de los guardafangos, por si quedó algún hueco
    for s in(1,-1):
        t=np.arange(12)*2*np.pi/12
        for i in range(1,11): q=[(x+.36*np.cos(a),max(.20,y+.36*np.sin(a)),s*.59) for a in(t[0],t[i],t[i+1])];EX.append((np.array(q if s>0 else q[::-1]),FON,'body'))
t=np.arange(18)*2*np.pi/18;c_=lambda r,z:np.c_[r*np.cos(t),r*np.sin(t),np.full(18,z)];M=[c_(1e-4,.004),c_(.075,.004),c_(.150,.004),c_(.212,-.09),c_(1e-4,-.09)]
for i in range(18):
    j=(i+1)%18;quad([M[0][i],M[1][i],M[1][j],M[0][j]],GOMA,'wheel');quad([M[1][i],M[2][i],M[2][j],M[1][j]],DISCO,'wheel');quad([M[2][i],M[3][i],M[3][j],M[2][j]],FON,'wheel');quad([M[4][j],M[3][j],M[3][i],M[4][i]],FON,'wheel')
# las placas: van montadas sobre el parachoques (la que hizo Tripo era más baja que la de la lámina)
def tabla(d,x,cy,n=1):  # d: hacia dónde mira
    w,h=PLACA_W/2,PLACA_H/2;f=[(x*d,cy-h,-w),(x*d,cy-h,w),(x*d,cy+h,w),(x*d,cy+h,-w)];b=[((x-.022)*d,y,z) for _,y,z in f];r=[]
    for q in [f]+[[f[i],b[i],b[(i+1)%4],f[(i+1)%4]] for i in range(4)]:
        q=np.array(q);m=q.mean(0)-[(x-.011)*d,cy,0];q=q if np.cross(q[1]-q[0],q[2]-q[0])@m>0 else q[::-1];r+=[q[[0,1,2]],q[[0,2,3]]]
    return np.array(r)
PL=np.concatenate([tabla(1,PLACA_X[0],PLACA_F[1]),tabla(-1,PLACA_X[1],PLACA_A[1])])
for k in('body','far'): T0[k]=np.concatenate([T0[k],PL])
PZ={k:np.concatenate([T,normales(T,(XR[0][0],XR[0][1],cz) if k=='wheel' else (0,0,0)),np.zeros(T.shape[:2]+(2,))],-1) for k,T in T0.items()}
# ---- retazos y tamaño de cada uno
CH=[]
for pz,T in PZ.items():
    lab,g,fn,ar=retazos(T[...,:3]);C=T[...,:3].mean(1)
    for q in np.unique(g):
        m=np.nonzero(g==q)[0];l=lab[m[0]];c=(C[m]*ar[m][:,None]).sum(0)/ar[m].sum();a=ar[m].sum();s=1.;az=abs(c[2])
        if pz=='wheel': s=1.5 if l==4 and np.hypot(c[0],c[1])<.22 else .8 if l==4 else .25
        elif pz=='far': s=.34 if l in(4,5) else .30 if l!=3 else .05
        elif pz!='body': s=1.1 if l in(4,5) and az>.5 else .4
        else:
            s=.95
            if l==3: s=.6 if c[1]>.25 and abs(c[0])>1.7 else .12
            elif l==1: s=1.25 if c[0]<-1.75 else .55
            elif l==0: s=1.25 if c[0]>1.6 else .6
            elif l==2: s=.66
            elif c[0]>1.75: s=1.15
            if c[1]<.24 and abs(c[0])<1.9 and az<.78 or c[1]<.19: s=min(s,.10)
            if min(np.hypot(c[0]-x,c[1]-y) for x,y in XR)<.40 and az<.80 and c[1]<.72: s=min(s,.12)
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
    L.sort(key=lambda r:(-max(r[2].shape)*(r[0]>60),-r[0]));oc=np.zeros((n,n),bool);oc[:16//GR,:TONOS//GR]=1;oc[16//GR:16//GR+CART[1]//GR+2,:CART[0]//GR+2]=1;fo=None;N2=next_fast_len(2*n)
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
import hashlib,pickle
def guardado(n,llave,f):  # lo lento (acomodar y copiar colores) se guarda y sirve mientras no cambie la forma
    h=hashlib.md5(pickle.dumps((llave,PAD,TEX))).hexdigest();a=OUT+'/guardado-'+n+'.pkl'
    if os.path.exists(a):
        q=pickle.load(open(a,'rb'))
        if q[0]==h: return q[1]
    q=f();pickle.dump((h,q),open(a,'wb'));return q
TONO={FON:(.0045,.0045,.0050,.05),ASI:(.030,.030,.032,.08),TAB:(.014,.014,.015,.12),GOMA:(.005,.005,.0055,.15),DISCO:(.10,.10,.105,.45)};TONOS=16*len(TONO);CART=(256,96)  # el pedacito reservado para la cara del copete
for K in ([float(os.environ['KP'])] if 'KP' in os.environ else (620,590,560,540,520,500,480,460,440,420,400,380,360,340,320,300,280)):
    POS=guardado('pos%d'%K,CH,lambda:acomoda(K))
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
    J.append((yy,xx,p,np.full(len(p),{'body':0,'doorR':1,'doorL':1,'wheel':2,'far':3}[pz]),np.full(len(p),K*s)))
yy,xx,p,pi,den=(np.concatenate([j[i] for j in J]) for i in range(5));print('puntos',len(p))

from concurrent.futures import ThreadPoolExecutor
def colores():
    with ThreadPoolExecutor(4) as e: return np.concatenate(list(e.map(lambda a:copia(p[a:a+200000,:3],p[a:a+200000,3:]),range(0,len(p),200000))))
sr=guardado('color',p,colores)
c=lin(sr);np.savez(OUT+'/puntos.npz',p=p.astype(np.float32),s=sr,pi=pi)
if CRUDO: g=np.full(len(p),.5);c2=c
else: c,g,c2=PI.pinta(p,sr,pi)
if not CRUDO:
    X,Y,Z,NX,NY,NZ=p.T
    en=np.zeros(len(p),np.int8)  # 1 y 2: puntos de la placa de adelante y de la de atrás
    for i,(d,(_,cy)) in enumerate(((1,PLACA_F),(-1,PLACA_A))): k=(pi!=2)&(X*d<PLACA_X[i]+.0008)&(X*d>PLACA_X[i]-.0225)&(np.abs(Z)<PLACA_W/2+.0008)&(np.abs(Y-cy)<PLACA_H/2+.0008)&((np.abs(X*d-PLACA_X[i])<.0008)&(NX*d>.9)|(np.abs(np.abs(Z)-PLACA_W/2)<.0008)&(np.abs(NZ)>.8)|(np.abs(np.abs(Y-cy)-PLACA_H/2)<.0008)&(np.abs(NY)>.8));en[k]=1+i;c[k]=c2[k]=lin(26);g[k]=.3;PI.MASC['m'][k]=0;print('placa',k.sum())
    for taxi in(False,True):
        C_=c2 if taxi else c
        for v,cx,cy,w,im in todos(taxi):
            LK=im.shape[1]/w;h=im.shape[0]/LK;s=1 if v in('frente','der','placaF') else -1
            if v[:5]=='placa': m=(en==(1 if v=='placaF' else 2))&(NX*s>.9);u=(cx-Z)*s
            elif v in('frente','atras'): m=(X*s>1.75)&(NX*s>.35)&(en==0);u=(cx-Z)*s
            else: m=(Z*s>.60)&(NZ*s>.2)&(en==0);u=(X-cx)*s
            d=cy-Y;m=m&(np.abs(u)<w/2)&(np.abs(d)<h/2)&(pi!=2)
            for lejos in(False,True):  # cada densidad con su copia ya achicada, para que no salten puntos
                k=np.nonzero(m&((pi==3)==lejos))[0]
                if not len(k): continue
                f=max(1.,LK/np.median(den[k])/1.25);n=(max(2,round(im.shape[1]/f)),max(2,round(im.shape[0]/f)));pre=im.copy();pre[...,:3]=lin(pre[...,:3]*255)*pre[...,3:]
                a=np.stack([np.asarray(Image.fromarray(pre[...,q]).resize(n,Image.BOX)) for q in range(4)],-1);x_=((u[k]/w+.5)*n[0]-.5).clip(0,n[0]-1.001);y_=((d[k]/h+.5)*n[1]-.5).clip(0,n[1]-1.001);j,i=x_.astype(int),y_.astype(int);fx,fy=(x_-j)[:,None],(y_-i)[:,None]
                q=(a[i,j]*(1-fx)+a[i,j+1]*fx)*(1-fy)+(a[i+1,j]*(1-fx)+a[i+1,j+1]*fx)*fy;C_[k]=C_[k]*(1-q[:,3:])+q[:,:3]
                if not taxi: g[k]=g[k]*(1-q[:,3])+.55*q[:,3];PI.MASC['m'][k]*=1-q[:,3]  # lo que llevan los dos sale de la máscara; lo del taxi va sobre su amarillo
# con qué recta sale el dibujo de la llanta (X0) y el de la goma (X): lo usan las ruedas de lejos y las del taxi
def calza(r0,r1):
    q=PZ['wheel'].reshape(-1,8);r=np.hypot(q[:,0],q[:,1]);q=q[(q[:,5]>.5)&(q[:,2]>0)&(r>=r0)&(r<r1)];M=np.c_[q[:,:2],np.ones(len(q))];rg=np.random.default_rng(1);mej=(0,)
    for _ in range(3000):
        i=rg.choice(len(q),3,replace=False)
        if abs(np.linalg.det(M[i]))<.0004: continue
        X=np.linalg.solve(M[i],q[i,6:]);n=(abs(M@X-q[:,6:]).max(1)<.0015).sum()
        if n>mej[0]: mej=(n,X)
    print('llanta de lejos',r0,r1,mej[0],len(q));return mej[1]
X0,X=calza(0,.200),calza(.228,.310)
# dos retazos pueden caer en el mismo punto del dibujo (las tiritas finas se cuelan): manda el más grande
n=np.array([len(j[0]) for j in J]);o=np.argsort(np.repeat(n,n),kind='stable');yy,xx,c,g,c2=yy[o],xx[o],c[o],g[o],c2[o];pio=pi[o];mk=PI.MASC['m'][o] if not CRUDO else np.zeros(len(o))
BUF[yy,xx]=np.c_[c,g,mk,c2];LL[yy,xx]=True;print('imagen usada %.0f %%'%(LL.mean()*100))
for i,(k,v) in enumerate(TONO.items()): BUF[:14,i*16:i*16+16]=v+(0,)+v[:3];LL[:14,i*16:i*16+16]=True
q=np.asarray(Image.fromarray((cartel()*255).round().astype(np.uint8)).resize(CART,Image.LANCZOS));BUF[16:16+CART[1],:CART[0]]=np.concatenate([lin(q),np.full(q.shape[:2]+(1,),.3),np.zeros(q.shape[:2]+(1,)),lin(q)],-1);LL[16:16+CART[1],:CART[0]]=True
ok=LL.copy()
for _ in range(24):
    if ok.all(): break
    s=np.zeros_like(BUF);n=np.zeros(ok.shape,np.float32)
    for dy,dx in((0,1),(0,-1),(1,0),(-1,0)): o=np.roll(ok,(dy,dx),(0,1));s+=np.roll(BUF,(dy,dx),(0,1))*o[...,None];n+=o
    nw=~ok&(n>0);BUF[nw]=s[nw]/n[nw][:,None];ok|=nw
# el aro de acero del taxi se pinta de un golpe donde va la llanta (entre sus rayos no hay malla)
A_=np.linalg.inv(np.c_[X0,[0,0,1]]);v_,u_=np.mgrid[:TEX,:TEX];q=np.stack([(u_+.5)/TEX,(v_+.5)/TEX,np.ones((TEX,TEX))],-1)@A_;k=np.hypot(q[...,0],q[...,1])<.2165;aj=np.zeros((TEX,TEX),bool);aj[yy,xx]=pio!=2;print('aro de acero',k.sum(),'puntos ajenos',(aj&k).sum())
BUF[k,5:8]=lin(PI.acero(q[k][:,0],q[k][:,1]))
# la máscara va a la mitad: donde se mezcla (el filo de franjas y letras) el dibujo se corrige para que no salga un borde claro. Con un gris
# (fa) y no con el azul de fábrica: si no, en los carros blancos y plateados queda un hilo celeste en cada borde
q=np.round(np.clip(BUF[...,4].reshape(TEX//2,2,TEX//2,2).mean((1,3)),0,1)*15)/15;q=np.asarray(Image.fromarray(q.astype(np.float32)).resize((TEX,TEX),Image.BILINEAR))[...,None];fa=.12
k=(q>.01)&(q<.99) if not CRUDO else q>9;BUF[...,:3]=np.where(k,np.clip(BUF[...,:3]*(1-BUF[...,4:5]+BUF[...,4:5]*fa)/(1-q+q*fa),0,1),BUF[...,:3])
c1,cx=(np.clip(np.power(np.clip(BUF[...,q],0,1),1/2.2)*255+.5,0,255).astype(np.uint8) for q in(slice(0,3),slice(5,8)));gl=BUF[...,3].reshape(TEX//2,2,TEX//2,2).mean((1,3));m1=np.zeros((TEX//2,TEX//2,3),np.uint8);q=BUF[...,4].reshape(TEX//2,2,TEX//2,2).mean((1,3));m1[...,0]=np.round(np.clip(q,0,1)*15)*17;m1[...,1]=np.round(np.clip(gl,0,1)*15)*17
Image.fromarray(c1).save(OUT+'/'+ID+'.png');Image.fromarray(c1).save(OUT+'/'+ID+'.webp',quality=82,method=6);Image.fromarray(cx).save(OUT+'/'+ID+'-taxi.png');Image.fromarray(cx).save(OUT+'/'+ID+'-taxi.webp',quality=82,method=6);Image.fromarray(m1).save(OUT+'/'+ID+'-m.webp',lossless=True,quality=100,method=6)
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
    for k in('body','doorR','doorL','wheel'):
        q=[a for a,b,d in EX if b==t and d==k]
        if q: suma(k,q,t)
def tubo(P_,R_,n=6):  # una varilla que pasa por esos puntos
    r=[];L=[]
    for i,(p_,q) in enumerate(zip(P_,R_)):
        d=np.subtract(P_[min(i+1,len(P_)-1)],P_[max(i-1,0)]);d=d/np.linalg.norm(d);u=np.cross(d,[0,0,1.]);u/=np.linalg.norm(u);w=np.cross(d,u);a=np.arange(n)*2*np.pi/n;L.append(np.array(p_)+q*(np.cos(a)[:,None]*u+np.sin(a)[:,None]*w))
    for a,b in zip(L,L[1:]):
        for i in range(n): j=(i+1)%n;r+=[(a[i],b[i],b[j]),(a[i],b[j],a[j])]
    r=np.array(r);m=r.mean(1)-np.array([(a.mean(0)+b.mean(0))/2 for a,b in zip(L,L[1:]) for _ in range(2*n)]);f=(np.cross(r[:,1]-r[:,0],r[:,2]-r[:,0])*m).sum(1)<0;r[f]=r[f][:,::-1];return r
PZ['antena']=np.zeros((0,3,8));PZ['copete']=np.zeros((0,3,8))
for k,z in(('antena',0),('copete',.235)):  # en el taxi va al lado del copete, para que la varilla no lo atraviese
    b=-.010 if z else 0;suma(k,tubo([(.315,1.434+b,z),(.300,1.456+b,z),(.262,1.468+b,z),(.250,1.468+b,z)],[.020,.017,.012,.001]),GOMA);suma(k,tubo([(.285,1.458+b,z),(-.235,1.632+b,z)],[.0036,.0022],4),GOMA)
def copete(cx=.06,y0=1.470,y1=1.632,a=(.0875,.200),b=(.040,.168)):  # el letrero del techo: crema, con TAXI adelante y atrás
    A_=[(cx+a[0]*i,y0,a[1]*j) for i,j in((1,1),(1,-1),(-1,-1),(-1,1))];B_=[(cx+b[0]*i,y1,b[1]*j) for i,j in((1,1),(1,-1),(-1,-1),(-1,1))];r=[]
    U=lambda x,y:((x*(CART[0]-4)+2)/TEX,(16+2+(1-y)*(CART[1]-4))/TEX);liso=[U(.03,.5)]*4;k=(1-b[1]/a[1])/2
    for i in range(4): j=(i+1)%4;q=np.array([A_[i],A_[j],B_[j],B_[i]]);u=liso if i%2 else [U(0,0),U(1,0),U(1-k,1),U(k,1)];r.append((q,u))
    r.append((np.array(B_),liso));o=[]
    for q,u in r:
        n=np.cross(q[1]-q[0],q[2]-q[0]);n/=np.linalg.norm(n);m=q.mean(0)-[cx,(y0+y1)/2,0];q=np.c_[q,np.tile(n if n@m>0 else -n,(4,1)),np.array(u)];t=[q[[0,1,2]],q[[0,2,3]]];o+=t if n@m>0 else [x[::-1] for x in t]
    return np.array(o)
PZ['copete']=np.concatenate([PZ['copete'],copete()])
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
goma=np.array([.288,0,1])@X
def cara(t):  # hacia afuera
    k=np.cross(t[1,:3]-t[0,:3],t[2,:3]-t[0,:3]);c=t[:,:3].mean(0);f=np.array([0,0,1.]) if np.hypot(*c[:2])<.27 and c[2]>0 else np.array([c[0],c[1],0]) if c[2]<.1 else np.array([c[0],c[1],.3])
    if k@f<0: t=t[::-1].copy();k=-k
    t[:,3:6]=k/np.linalg.norm(k);return t
ll=np.array([cara(t) for t in np.concatenate([gajos(an(1e-4,.070),an(.212,.078),X=X0),gajos(an(.212,.078),an(.285,.105),X=X),gajos(an(.285,.105),an(RR,.075),goma),gajos(an(RR,.075),an(RR,-.12),goma)])])
# la rueda del taxi, de torno: aro de acero con el mismo pedacito del dibujo que la llanta (en el del taxi ahí va pintado el acero) y la goma
def torno(perfil,n):  # (radio, z, con qué recta sale su dibujo)
    r=[];a=np.arange(n+1)*2*np.pi/n
    for (r0,z0,_),(r1,z1,x) in zip(perfil,perfil[1:]):
        t=np.array([z0-z1,r1-r0]);t=t/np.linalg.norm(t)
        for i in range(n):
            q=np.array([[q_*np.cos(b),q_*np.sin(b),z] for q_,z,b in((r0,z0,a[i]),(r1,z1,a[i]),(r1,z1,a[i+1]),(r0,z0,a[i+1]))]);N_=np.array([[t[0]*np.cos(b),t[0]*np.sin(b),t[1]] for b in(a[i],a[i],a[i+1],a[i+1])])
            u=np.c_[q[:,:2],np.ones(4)]@(X0 if x=='aro' else X) if x!='goma' else np.tile(goma,(4,1));q=np.c_[q,N_,u]
            for t_ in(q[[0,1,2]],q[[0,2,3]]):
                if np.linalg.norm(np.cross(t_[1,:3]-t_[0,:3],t_[2,:3]-t_[0,:3]))>1e-9: r.append(t_ if np.cross(t_[1,:3]-t_[0,:3],t_[2,:3]-t_[0,:3])@t_[:,3:6].sum(0)>0 else t_[::-1])
    return r
PF=[(1e-4,.082,'aro'),(.054,.080,'aro'),(.060,.072,'aro'),(.099,.068,'aro'),(.104,.058,'aro'),(.132,.066,'aro'),(.170,.044,'aro'),(.178,.052,'aro'),(.197,.076,'aro'),(.2155,.084,'aro'),(.224,.088,'cara'),(.262,.106,'cara'),(.290,.103,'cara'),(.304,.088,'goma'),(RR,.066,'goma'),(RR,-.080,'goma'),(.297,-.105,'goma'),(.20,-.108,'goma')]
PZ['ruedaTaxi']=np.array(torno(PF,22))
tapa=np.zeros((n-2,3,8));tapa[...,6:]=goma;tapa[...,5]=-1;_b=an(RR,-.12)  # la cara de adentro, para que no se vea hueca
for i in range(1,n-1): tapa[i-1,:,:3]=_b[[0,i+1,i]]
ll=np.concatenate([ll,tapa]);L_=[PZ['far']]
for x,y in XR:
    for s in(1,-1): q=ll.copy();q[...,:3]*=[s,1,s];q[...,3:6]*=[s,1,s];q[...,:3]+=[x,y,s*cz];L_.append(q)
PZ['far']=np.concatenate(L_)
# la goma venía 2 cm achatada en partes: se estira hasta el radio, del aro hacia afuera
q=PZ['wheel'].reshape(-1,8);r=np.hypot(q[:,0],q[:,1]);a=np.arctan2(q[:,1],q[:,0]);ce=np.linspace(-np.pi,np.pi,49)
rm=np.array([r[abs((a-c+np.pi)%(2*np.pi)-np.pi)<.14].max() for c in ce]);rm=np.interp(a,ce,rm);t=np.clip((r-.222)/(rm-.222),0,1)
q[:,:2]*=((r+t*(RR-rm))/np.maximum(r,1e-6))[:,None];PZ['wheel']=q.reshape(-1,3,8)
o={k:np.asarray(v,np.float32) for k,v in PZ.items()};np.savez(OUT+'/piezas.npz',**o);print({k:len(v) for k,v in o.items()})
R_=lambda v:[round(float(a),4) for a in v];todo=np.concatenate([PZ[k][...,:3].reshape(-1,3) for k in('body','doorL','doorR')])
xm=lambda k:PZ[k][...,0].max()
H=float(todo[:,1].max());L=float(np.ptp(todo[:,0]));w=float(np.ptp(todo[:,2]));print('medidas',L,w,H)
json.dump(dict(negra=True,L=round(L,3),W=round(w,3),H=round(H,3),tex=1,wheel=dict(r=RR,pos=[R_((XR[i][0],XR[i][1],s*cz)) for i in(0,1) for s in(1,-1)]),doors=[dict(side=s,hinge=R_((LIN[:,0].max(),.6,s*.88))) for s in(1,-1)]),open(OUT+'/meta.json','w'))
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
