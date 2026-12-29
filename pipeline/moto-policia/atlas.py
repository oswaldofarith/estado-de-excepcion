# 2) El dibujo para las piezas ya livianas: las parte en retazos, les copia el color del modelo de Tripo, empareja la pintura (pintura.py),
# escribe los letreros nítidos (letreros.py), arma las ruedas (ruedas.py), el parabrisas y lo que alumbra. Mismo método que ../policia-3d/atlas.py.
# uso: W=<dir con m.npz y tex0.png> python3 atlas.py <p.npz> <dir de salida>
import sys,os,json,numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from base import P as OP,N as ON,F as OF,UV as OUV,W as WD
import ruedas as RU
SRC,OUT=sys.argv[1:3];TEX=int(os.environ.get('TEX',2048));PAD=3;CRUDO=os.environ.get('CRUDO');os.makedirs(OUT,exist_ok=True);ID='moto_policia'
D=np.load(SRC);DEL,TRA,EJE,PIV=(D[k] for k in('DEL','TRA','EJE','PIV'))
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
AN=cKDTree(np.c_[OP,ON*.03])
def normales(T):
    fn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-15;c=T.mean(1,keepdims=True);q=(T*.96+c*.04).reshape(-1,3);f=np.repeat(fn,3,0)
    d,i=AN.query(np.c_[q,f*.03],k=6,workers=-1);n=ON[i];w=(np.einsum('ijk,ik->ij',n,f)>.45)[...,None]/(d[...,None]+1e-3);s=(n*w).sum(1)+f*1e-6;s/=np.linalg.norm(s,axis=1,keepdims=True);return s.reshape(T.shape)
PZ={}
def junta(T,N,c=.80):  # en cada punto, una sola normal para las caras que casi miran igual: se ve más liso y pesa la mitad
    p=np.unique(np.round(T.reshape(-1,3),4),axis=0,return_inverse=True)[1].ravel();n=N.reshape(-1,3).copy();ar=np.repeat(np.linalg.norm(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),axis=1)+1e-9,3);o=np.argsort(p,kind='stable');co=np.nonzero(np.diff(p[o],prepend=-1,append=-1))[0]
    for a,b in zip(co[:-1],co[1:]):
        i=o[a:b];i=i[np.argsort(-ar[i])];g=[]
        for j in i:
            for q in g:
                if q[0]@n[j]>c*np.linalg.norm(q[0]): q[0]+=n[j]*ar[j];q[1].append(j);break
            else: g.append([n[j]*ar[j],[j]])
        for q in g: n[q[1]]=q[0]/np.linalg.norm(q[0])
    return n.reshape(N.shape)
for k in('body','dir','far'): T=D[k+'V'][D[k+'F']];PZ[k]=np.concatenate([T,junta(T,normales(T)),np.zeros(T.shape[:2]+(2,))],-1)
# lo de las ruedas que lleva dibujo: un cuarto de llanta (en el sitio de la de adelante, para copiarle el color) y un cuarto de disco
B1,B2=.063,.078;cero=lambda T:np.concatenate([T,np.zeros(T.shape[:2]+(2,))],-1)
PZ['goma']=cero(RU.llanta(B1,DEL[2],.222));PZ['disco']=cero(RU._cara(0,.076,.136,1,6))
# ---- retazos y tamaño de cada uno
CH=[]
for pz,T in PZ.items():
    lab,g,fn,ar=retazos(T[...,:3]);C=T[...,:3].mean(1)
    for q in np.unique(g):
        m=np.nonzero(g==q)[0];l=lab[m[0]];c=(C[m]*ar[m][:,None]).sum(0)/ar[m].sum();s=1.;az=abs(c[2])
        if pz=='goma': s=.75
        elif pz=='disco': s=.9
        elif pz=='far': s=.30 if l!=3 else .06
        elif pz=='dir': s=.75 if l!=3 else .25
        else:
            s=1. if c[1]>.62 else .62
            if l==3: s=.16
            if l==1 and c[0]<-.93: s=1.25
            if l==0 and c[0]>.6: s=1.2
            if l in(2,4,5) and c[1]>.68 and az>.10: s=1.25
            if az<.12 and l in(4,5): s=.3
            if c[0]>.40 and c[0]<.56 and az<.17 and .86<c[1]<1.09: s=.12
            if l==2 and c[0]<0 and c[1]>.85 and az<.2: s=.55
        CH.append((pz,m,l,s))
print('retazos',len(CH))
def acomoda(k,GR=4):
    from scipy.fft import rfft2,irfft2,next_fast_len
    n=TEX//GR;L=[];pos={}
    for i,(pz,m,l,s) in enumerate(CH):
        a,b=PR[l];q=PZ[pz][m][...,:3][...,[a,b]];lo=q.min((0,1));u=(q-lo)*k*s+PAD+.5;w,h=np.ceil(u.max((0,1))+PAD).astype(int);w,h=(w+GR-1)//GR,(h+GR-1)//GR
        if min(w,h)<=3: M=np.ones((h,w),bool)
        else:
            _,xx,yy,_w=raster(u[...,0]/GR*2,u[...,1]/GR*2,.05);f=np.zeros((2*h+4,2*w+4),bool);f[yy.clip(0,2*h+1)+1,xx.clip(0,2*w+1)+1]=1;f=f|np.roll(f,1,0)|np.roll(f,-1,0);f=f|np.roll(f,1,1)|np.roll(f,-1,1);f=f|np.roll(f,1,0)|np.roll(f,-1,0)|np.roll(f,1,1)|np.roll(f,-1,1);M=f[1:2*h+1,1:2*w+1].reshape(h,2,w,2).any((1,3))
        L.append((M.sum(),i,M,lo))
    if sum(a for a,*_ in L)>n*n*.93: return None
    L.sort(key=lambda r:(-max(r[2].shape)*(r[0]>60),-r[0]));oc=np.zeros((n,n),bool);oc[:TONOS//GR,:TONOS*len(TONO)//GR]=1;fo=None;N2=next_fast_len(2*n)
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
TONO={'aro':(.0065,.0065,.0072,.45),'rayo':(.020,.020,.022,.55),'cubo':(.012,.012,.013,.35),'goma':(.0085,.0085,.009,.08),'disco':(.13,.13,.135,.6),'negro':(.004,.004,.0045,.2)};TONOS=16
for K in ([float(os.environ['KP'])] if 'KP' in os.environ else (760,720,680,640,600,570,540,510,480,450,420,390,360,330,300,270)):
    POS=acomoda(K)
    if POS: break
print('puntos por metro',round(K),flush=True)
# ---- color del original
tex=np.asarray(Image.open(WD+'/tex0.png').convert('RGB'));lin=lambda a:np.power(np.asarray(a,np.float32)/255,2.2)
QN=ON[OF].mean(1);QN/=np.linalg.norm(QN,axis=1,keepdims=True)+1e-9;ARB=cKDTree(np.c_[OP[OF].mean(1),QN*.02].astype(np.float32),balanced_tree=False,compact_nodes=False)
def copia(p,n):  # el color del punto más cercano del modelo original, leído en su propio dibujo (no solo en las esquinas de sus triángulos)
    f=ARB.query(np.c_[p,n*.02],k=8,workers=-1,eps=.1)[1];T=OP[OF[f]];a=T[:,:,0];e1=T[:,:,1]-a;e2=T[:,:,2]-a;q=p[:,None]-a;d11=(e1*e1).sum(-1);d12=(e1*e2).sum(-1);d22=(e2*e2).sum(-1);q1=(q*e1).sum(-1);q2=(q*e2).sum(-1);D_=d11*d22-d12*d12+1e-18
    w1=(d22*q1-d12*q2)/D_;w2=(d11*q2-d12*q1)/D_;w=np.clip(np.stack([1-w1-w2,w1,w2],-1),0,None);w/=w.sum(-1,keepdims=True);r=((np.einsum('ijk,ijkl->ijl',w,T)-p[:,None])**2).sum(-1)+((QN[f]*n[:,None]).sum(-1)<.3)*1e-3
    k=r.argmin(1);i=np.arange(len(p));uv=np.einsum('ik,ikl->il',w[i,k],OUV[OF[f[i,k]]]);H,W_=tex.shape[:2];x=(uv[:,0]*W_-.5).clip(0,W_-1.001);y=(uv[:,1]*H-.5).clip(0,H-1.001);X,Y=x.astype(int),y.astype(int);x=(x-X)[:,None];y=(y-Y)[:,None]
    return ((tex[Y,X]*(1-x)+tex[Y,X+1]*x)*(1-y)+(tex[Y+1,X]*(1-x)+tex[Y+1,X+1]*x)*y).astype(np.float32)
BUF=np.zeros((TEX,TEX,5),np.float32);LL=np.zeros((TEX,TEX),bool);J=[];QUE=dict(body=0,dir=1,far=2,goma=3,disco=4)
for i,(pz,mm,l,s) in enumerate(CH):
    a,b=PR[l];T=PZ[pz][mm];x,y,rot,lo=POS[i];uv=(T[...,[a,b]]-lo)*K*s+PAD+.5
    if rot: uv=uv[...,::-1]
    uv=uv+[x,y];T[...,6:8]=uv/TEX;PZ[pz][mm]=T;t,xx,yy,w=raster(uv[...,0],uv[...,1],.08);ok=(xx>=0)&(yy>=0)&(xx<TEX)&(yy<TEX);t,xx,yy,w=t[ok],xx[ok],yy[ok],w[ok]
    p=np.einsum('ij,ijk->ik',w,T[t][...,:6]);p[:,3:]/=np.linalg.norm(p[:,3:],axis=1,keepdims=True)+1e-9
    if pz=='goma': p[:,:3]+=[DEL[0],DEL[1],0]
    J.append((yy,xx,p,np.full(len(p),QUE[pz]),np.full(len(p),K*s)))
yy,xx,p,pi,den=(np.concatenate([j[i] for j in J]) for i in range(5));print('puntos',len(p))
from concurrent.futures import ThreadPoolExecutor
with ThreadPoolExecutor(4) as e: sr=np.concatenate(list(e.map(lambda a:copia(p[a:a+200000,:3],p[a:a+200000,3:]),range(0,len(p),200000))))
from pintura import pinta,alumbra
if CRUDO: c=lin(sr);g=np.full(len(p),.5)
else: c,g=pinta(p,sr,pi,DEL)
if not CRUDO:
    from letreros import todos,K as LK,S as LS
    X,Y,Z,NX,NY,NZ=p.T
    for v,cx,cy,im in todos():
        h,w=im.shape[:2];h/=LK*LS;w/=LK*LS;s=1 if v=='der' else -1
        if v in('izq','der'): m=(Z*s>.10)&(NZ*s>.25);u=(X-cx)*s;d=cy-Y  # desde la derecha la trompa queda a la derecha; desde la izquierda, a la izquierda
        elif v=='atras': m=(X<-.93)&(NX<-.30);u=Z-cx;d=cy-Y
        else: m=(X>.50)&(NX>.20);u=cx-Z;d=cy-Y
        m=m&(np.abs(u)<w/2)&(np.abs(d)<h/2)&((pi==0)|(pi==2))
        for lejos in(False,True):
            k=np.nonzero(m&((pi==2)==lejos))[0]
            if not len(k): continue
            f=max(1.,LK*LS/np.median(den[k])/1.25);n=(max(2,round(im.shape[1]/f)),max(2,round(im.shape[0]/f)));pre=im.copy();pre[...,:3]=lin(pre[...,:3]*255)*pre[...,3:]
            a=np.stack([np.asarray(Image.fromarray(pre[...,q]).resize(n,Image.BOX)) for q in range(4)],-1);x_=((u[k]/w+.5)*n[0]-.5).clip(0,n[0]-1.001);y_=((d[k]/h+.5)*n[1]-.5).clip(0,n[1]-1.001);j,i=x_.astype(int),y_.astype(int);fx,fy=(x_-j)[:,None],(y_-i)[:,None]
            q=(a[i,j]*(1-fx)+a[i,j+1]*fx)*(1-fy)+(a[i+1,j]*(1-fx)+a[i+1,j+1]*fx)*fy;c[k]=c[k]*(1-q[:,3:])+q[:,:3];g[k]=g[k]*(1-q[:,3])+.55*q[:,3]
BUF[yy,xx]=np.c_[c,g,alumbra(p,sr,pi)];LL[yy,xx]=True;print('imagen usada %.0f %%'%(LL.mean()*100))
for i,(k,v) in enumerate(TONO.items()): BUF[:14,i*16:i*16+16]=v+(0,);LL[:14,i*16:i*16+16]=True
ok=LL.copy()
for _ in range(24):
    if ok.all(): break
    s=np.zeros_like(BUF);n=np.zeros(ok.shape,np.float32)
    for dy,dx in((0,1),(0,-1),(1,0),(-1,0)): o=np.roll(ok,(dy,dx),(0,1));s+=np.roll(BUF,(dy,dx),(0,1))*o[...,None];n+=o
    nw=~ok&(n>0);BUF[nw]=s[nw]/n[nw][:,None];ok|=nw
c1=np.clip(np.power(np.clip(BUF[...,:3],0,1),1/2.2)*255+.5,0,255).astype(np.uint8);red=lambda q:np.round(np.clip(q.reshape(TEX//2,2,TEX//2,2).mean((1,3)),0,1)*15)*17;m1=np.zeros((TEX//2,TEX//2,3),np.uint8);m1[...,1]=red(BUF[...,3]);m1[...,2]=red(BUF[...,4])
Image.fromarray(c1).save(f'{OUT}/{ID}.png');Image.fromarray(c1).save(f'{OUT}/{ID}.webp',quality=86,method=6);Image.fromarray(m1).save(f'{OUT}/{ID}-m.webp',lossless=True,quality=100,method=6)
# ---- las ruedas enteras
def tono(T,k): x=cero(T);x[...,6:8]=[(16*list(TONO).index(k)+8)/TEX,7/TEX];return x
def pega(T,z,s=1):  # el disco, a la altura z; s=-1: mirando al otro lado
    q=T.copy();q[...,2]=z
    if s<0: q[...,5]*=-1;q=q[:,::-1]
    return q
goma,dis=PZ.pop('goma'),PZ.pop('disco');g2=goma.copy();g2[...,2]*=B2/B1;g2[...,:2]*=TRA[2]/DEL[2]
def rueda(g,b,R,discos,lejos=False):
    if lejos: L=[tono(RU.torno([(-.8*b,.222),(-.9*b,R*.95),(0,R),(.9*b,R*.95),(.8*b,.222)],n=3),'goma'),tono(RU.torno([(-.8*b,.222),(0,.203),(.8*b,.222)],False,3),'aro'),tono(RU.rayos(.03,.222,.03,2),'rayo')]+[tono(RU._cara(z,.076,.136,s,2),'disco') for z,s in discos]
    else: L=[g,tono(RU.aro(b,.222),'aro'),tono(RU.cubo(max(abs(z) for z,_ in discos)+.004,.045),'cubo'),tono(RU.rayos(.046,.222,.040),'rayo')]+[pega(dis,z+s*.002,q*s) for z,s in discos for q in(1,-1)]
    return RU.vueltas(np.concatenate(L))
dd=((.071,1),(-.071,-1));dt=((.092,1),(-.104,-1))
PZ['wheel']=rueda(goma,B1,DEL[2],dd);PZ['wheelR']=rueda(g2,B2,TRA[2],dt)
L_=[PZ['far']]
for c0,b,ds in((DEL,B1,dd),(TRA,B2,dt)): q=rueda(None,b,c0[2],ds,True);q[...,:2]+=c0[:2];L_.append(q)
PZ['far']=np.concatenate(L_)
# ---- lo que alumbra: las dos luces de la sirena (roja a la derecha, azul a la izquierda), el faro y el stop
B=PZ['body'];cb=B[...,:3].mean(1);caja=(cb[:,0]>.382)&(cb[:,0]<.492)&(cb[:,1]>.598)&(cb[:,1]<.692)&(np.abs(cb[:,2])>.305)
for k,s in(('luzR',1),('luzB',-1)): m=caja&(cb[:,2]*s>0);PZ[k]=np.concatenate([B[m][...,:3]+B[m][...,3:6]*.0025,B[m][...,3:]],-1)
from pintura import lente
for k in('head','tail'): PZ[k]=lente(B,k)
# ---- el parabrisas: transparente, a mano (Tripo solo trajo sus soportes); sigue la inclinación de la lámina
q=B[...,:3].reshape(-1,3);q=q[(np.abs(q[:,2])<.125)&(q[:,0]>.52)&(q[:,1]>1.10)]
pend=(.718-.483)/(1.06-1.50);c0=(q[:,0]+.9*q[:,2]**2-pend*q[:,1]).max()+.006;print('parabrisas x a 1.3',round(pend*1.3+c0,3))
filas=[(1.115,.070),(1.15,.112),(1.20,.150),(1.26,.163),(1.34,.150),(1.42,.131),(1.475,.117),(1.497,.100)];nz=8;G_=[]
for y,h in filas:
    zz=np.linspace(-h,h,nz+1);G_.append(np.c_[pend*y+c0-.9*zz**2+.10*max(0,y-1.38)**1.3,np.full(nz+1,y),zz])
G_=np.array(G_);dy=np.gradient(G_,axis=0);dz=np.gradient(G_,axis=1);nn=np.cross(dy,dz);nn/=np.linalg.norm(nn,axis=-1,keepdims=True);nn*=np.sign(nn[...,:1]);T=[]
for i in range(len(filas)-1):
    for j in range(nz):
        v=lambda a,b:np.r_[G_[a,b],nn[a,b],0,0];T+=[(v(i,j),v(i,j+1),v(i+1,j+1)),(v(i,j),v(i+1,j+1),v(i+1,j))]
PZ['glass']=RU.gira(np.array(T))
o={k:np.asarray(v,np.float32) for k,v in PZ.items()};np.savez(OUT+'/piezas.npz',**o);print({k:len(v) for k,v in o.items()})
R_=lambda v:[round(float(a),4) for a in v];U=lambda k:R_(PZ[k][...,:3].reshape(-1,3).mean(0));e0=PIV+EJE*((DEL[1]-PIV[1])/EJE[1])
json.dump(dict(L=2.19,W=.96,H=1.5,tex=1,wheel=dict(r=float(DEL[2]),pos=[R_((*DEL[:2],0)),R_((*DEL[:2],0)),R_((*TRA[:2],0)),R_((*TRA[:2],0))]),rT=float(TRA[2]),dir=dict(eje=R_(EJE),piv=R_(PIV)),luces=dict(R=U('luzR'),B=U('luzB'))),open(OUT+'/meta.json','w'))
part={}
for k,v in o.items():
    q=v.reshape(-1,8);r=np.c_[np.round(q[:,:3]*1e5),np.round(q[:,3:6]*40),np.round(q[:,6:]*2**14)];_,i,inv=np.unique(r,axis=0,return_index=True,return_inverse=True);q=q[i];part[k]=dict(P=q[:,:3].round(5).tolist(),N=q[:,3:6].round(4).tolist(),U=q[:,6:].round(6).tolist(),F=inv.ravel().reshape(-1,3).tolist())
json.dump(part,open(OUT+'/partes.json','w'))
