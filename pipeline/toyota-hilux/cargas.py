# Las tres cargas del balde (cajas, víveres y plátanos): sienta los modelos de Tripo en el balde, quita lo que nunca se ve, los aligera, arma un
# solo dibujo para las tres y agrega a mano las correas, las sogas y el costal que en la lámina salen por encima de las barandas.
# uso: python3 cargas.py <dir con cajas/, viveres/ y platanos/> <programa aligera> <salida de atlas.py>
import sys,os,json,struct,subprocess,tempfile,numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
from concurrent.futures import ThreadPoolExecutor
from ras import _r,cam
from medidas import piso
from dibujo import PR,raster,retazos,acomoda
DIR,AL,OUT=sys.argv[1:4];TEX=2048;PAD=2;TONOS=128;AL=os.path.abspath(AL)
Z_=np.load(OUT+'/piezas.npz');CAMION=np.concatenate([Z_[k][...,:3] for k in('body','doorL','doorR')]).astype(float)
XC=-1.362;MED=dict(cajas=(2.62,2.50,2.10,5200),viveres=(2.62,2.40,2.10,6200),platanos=(1.68,1.85,2.13,7400))   # ancho, alto, largo (por la medida del modelo) y triángulos
GANCHOS=[-.51,-.925,-1.335,-1.745,-2.17];YG,ZG=1.122,.822;baranda=lambda x:np.interp(x,[-2.45,-.3],[1.185,1.150])
def sienta(n):
    D=np.load(f'{DIR}/{n}/m.npz');P,N=D['P'].astype(float),D['N'].astype(float);w,h,l,_=MED[n];P=P-[(P[:,0].min()+P[:,0].max())/2,P[:,1].min(),(P[:,2].min()+P[:,2].max())/2]
    q=np.c_[P[:,2]*l+XC,P[:,1]*h,-P[:,0]*w];q[:,1]+=piso(q[:,0])+.002;m=np.c_[N[:,2]/l,N[:,1]/h,-N[:,0]/w];m/=np.linalg.norm(m,axis=1,keepdims=True)
    UV,F=D['UV'].astype(float),D['F'].astype(np.int64)
    if n=='platanos':  # una segunda tanda volteada y más baja llena los huecos: en la lámina el montón va apretado
        b=q.copy();b[:,0]=2*XC-b[:,0];b[:,2]*=-1;b[:,1]=(P[:,1]*h*.80)+piso(b[:,0])+.002;c=m*[-1,1/.8,-1];c/=np.linalg.norm(c,axis=1,keepdims=True);F=np.concatenate([F,F+len(q)]);q=np.concatenate([q,b]);m=np.concatenate([m,c]);UV=np.concatenate([UV,UV])
    t=np.interp(q[:,1],[1.13,1.20],[.703,.79]);q[:,2]=np.clip(q[:,2],-t,t);return q,m,UV,F
def compacta(v,g): q,i=np.unique(g,return_inverse=True);return v[q],i.reshape(-1,3)
def aligera(v,g,n,w=None):
    w=np.ones(len(v)) if w is None else w
    with tempfile.TemporaryDirectory() as t:
        with open(t+'/a','wb') as f: f.write(struct.pack('<ii',len(v),len(g)));f.write(v.astype('<f8').tobytes());f.write(w.astype('<f8').tobytes());f.write(g.astype('<i4').tobytes())
        subprocess.run([AL,t+'/a',t+'/b',str(n)],capture_output=True,check=True);b=open(t+'/b','rb').read()
    a,c=struct.unpack('<ii',b[:8]);return np.frombuffer(b,'<f8',a*3,8).reshape(-1,3),np.frombuffer(b,'<i4',c*3,8+a*24).reshape(-1,3).astype(np.int64)
def visibles(v,g):  # los triángulos que se alcanzan a ver desde afuera, con el camión tapando
    A=np.concatenate([CAMION,CAMION[:,::-1],v[g]]);F=np.arange(len(A)*3).reshape(-1,3);P=A.reshape(-1,3);o=np.zeros(len(P));T=np.zeros((1,1,3));n0=2*len(CAMION);c=np.array([XC,1.2,0]);k,W=520,1400
    def una(v_):
        r,u,d=cam(*v_);q=P-c;im=np.zeros((W,W,3));zb=np.full((W,W),-1e9);ids=np.full((W,W),-1,np.int64);_r(q@r*k+W/2,W/2-q@u*k,q@d,o,o,F,o,T,im,zb,ids,True);return np.bincount(ids[ids>=n0]-n0,minlength=len(g))
    vs=[(a,e) for e in(3,18,38,62) for a in range(0,360,24)]+[(0,89.9)]
    with ThreadPoolExecutor(4) as e: s=sum(e.map(una,vs))
    ar=np.linalg.norm(np.cross(v[g[:,1]]-v[g[:,0]],v[g[:,2]]-v[g[:,0]]),axis=1)/2;m=s>np.maximum(2,ar*k*k*.35);q=np.zeros(len(v),bool);q[g[m].ravel()]=1;m|=q[g].all(1);t=v[g];m&=~((np.abs(t[...,0]+1.39)<.40)&(np.abs(t[...,2])>.49)&(t[...,1]<.915)).all(1)  # ni lo que cae dentro de las cajuelas de las ruedas
    l=comp(v,g[m]);n=np.bincount(l,ar[m]);r=np.nonzero(m)[0];m[r[n[l]<.0006]]=0;return m
def comp(v,g): from_=np.concatenate([g[:,:2],g[:,1:]]);return connected_components(coo_matrix((np.ones(len(from_)),(from_[:,0],from_[:,1])),(len(v),)*2),False)[1][g[:,0]]
def suelda(P,F): _,u,i=np.unique(np.round(P*2e4).astype(np.int64),axis=0,return_index=True,return_inverse=True);g=i.ravel()[F];return P[u],g[(g[:,0]!=g[:,1])&(g[:,1]!=g[:,2])&(g[:,0]!=g[:,2])]
def prepara(n):
    P,N,UV,F=sienta(n);v,g=suelda(P,F);v,g=aligera(v,g,40000 if n!='platanos' else 70000);m=visibles(v,g);print(n,'se ven',m.sum(),'de',len(g),flush=True);v,g=compacta(v,g[m])
    c=aligera(v,g,MED[n][3],np.interp(v[:,1],[.95,1.10,1.28],[.3,.7,1.7]) if n=='viveres' else None);a=np.bincount(comp(v,g),np.linalg.norm(np.cross(v[g[:,1]]-v[g[:,0]],v[g[:,2]]-v[g[:,0]]),axis=1)/2);l=aligera(*compacta(v,g[a[comp(v,g)]>.02]),620);l=(np.clip(l[0],[-2.45,.7,-.79],[-.275,1.7,.79]),l[1]);return n,(P,N,UV,F),c[0][c[1]],l[0][l[1]]
def normales(T,P,N,f=.03):
    t=cKDTree(np.c_[P,N*f][::2]);fn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-15;c=T.mean(1,keepdims=True);q=(T*.96+c*.04).reshape(-1,3);b=np.repeat(fn,3,0)
    d,i=t.query(np.c_[q,b*f],k=6,workers=-1);n=N[::2][i];w=(np.einsum('ijk,ik->ij',n,b)>.4)[...,None]/(d[...,None]+1e-3);s=(n*w).sum(1)+b*1e-6;return (s/np.linalg.norm(s,axis=1,keepdims=True)).reshape(T.shape)
def copia(p,n,O):  # el color del punto más cercano del modelo de Tripo, en su propio dibujo
    P,N,UV,F,tex,arb,QN=O;f=arb.query(np.c_[p,n*.02],k=6,workers=-1,eps=.1)[1];T=P[F[f]];a=T[:,:,0];e1=T[:,:,1]-a;e2=T[:,:,2]-a;q=p[:,None]-a;d11=(e1*e1).sum(-1);d12=(e1*e2).sum(-1);d22=(e2*e2).sum(-1);q1=(q*e1).sum(-1);q2=(q*e2).sum(-1);D_=d11*d22-d12*d12+1e-18
    w1=(d22*q1-d12*q2)/D_;w2=(d11*q2-d12*q1)/D_;w=np.clip(np.stack([1-w1-w2,w1,w2],-1),0,None);w/=w.sum(-1,keepdims=True);r=((np.einsum('ijk,ijkl->ijl',w,T)-p[:,None])**2).sum(-1)+((QN[f]*n[:,None]).sum(-1)<.2)*1e-3
    k=r.argmin(1);i=np.arange(len(p));uv=np.einsum('ik,ikl->il',w[i,k],UV[F[f[i,k]]]);H,W=tex.shape[:2];x=(uv[:,0]*W-.5).clip(0,W-1.001);y=(uv[:,1]*H-.5).clip(0,H-1.001);X,Y=x.astype(int),y.astype(int);x=(x-X)[:,None];y=(y-Y)[:,None]
    return ((tex[Y,X]*(1-x)+tex[Y,X+1]*x)*(1-y)+(tex[Y+1,X]*(1-x)+tex[Y+1,X+1]*x)*y).astype(np.float32)
# ---- lo que se hace a mano
TONO=dict(naranja=(196,84,34),verde=(38,82,58),soga=(134,98,62),costal=(158,130,92))
def tubo(C,r,lados=4):  # una soga por los puntos C
    C=np.asarray(C,float);d=np.gradient(C,axis=0);d/=np.linalg.norm(d,axis=1,keepdims=True);h=np.cross(d,[1,0,0]);h/=np.linalg.norm(h,axis=1,keepdims=True);w=np.cross(d,h);t=(np.arange(lados)+.5)*2*np.pi/lados;A=[C[i]+r*(np.cos(t)[:,None]*h[i]+np.sin(t)[:,None]*w[i]) for i in range(len(C))];T=[]
    for a,b in zip(A,A[1:]):
        for i in range(lados): j=(i+1)%lados;T+=[(a[i],a[j],b[j]),(a[i],b[j],b[i])]
    T=np.array(T);n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);m=T.mean(1);c=C[cKDTree(C).query(m)[1]]
    k=((m-c)*n).sum(1).sum()<0;return T[:,::-1] if k else T
def alturas(P):  # qué tan alto llega la carga en cada centímetro del balde
    H=np.full((260,180),-1.);i=((P[:,0]+2.6)*100).astype(int).clip(0,259);j=((P[:,2]+.9)*100).astype(int).clip(0,179);np.maximum.at(H,(i,j),P[:,1]);return H
def amarra(H,xi,xa,xb,xd,r,z0=.62):  # de gancho a gancho por encima de la carga, templada: xi y xd son los ganchos, xa y xb donde dobla arriba
    z=np.linspace(-.80,.80,161);x=np.interp(z,[-.80,-z0,z0,.80],[xi,xa,xb,xd]);i=((x+2.6)*100).astype(int);j=((z+.9)*100).astype(int);y=np.array([H[a-2:a+3,b-2:b+3].max() for a,b in zip(i,j)])
    y[0]=baranda(xi);y[-1]=baranda(xd);k=[0]
    for q in range(1,161):  # la envolvente de arriba
        while len(k)>1 and (y[k[-1]]-y[k[-2]])*(z[q]-z[k[-2]])<=(y[q]-y[k[-2]])*(z[k[-1]]-z[k[-2]]): k.pop()
        k.append(q)
    C=[(x[a],y[a]+r+.002,z[a]) for a in k];C2=[C[0]]
    for p in C[1:]:
        if np.linalg.norm(np.subtract(p,C2[-1]))>.05 or p is C[-1]: C2.append(p)
    return [(xi,YG,-ZG),(xi,baranda(xi)-.004,-ZG)]+C2+[(xd,baranda(xd)-.004,ZG),(xd,YG,ZG)]
_piel=CAMION.reshape(-1,3);_piel=np.concatenate([CAMION.mean(1),_piel])
def piel(x,y,s):  # hasta dónde sale la lata del balde a esa altura
    q=_piel[(_piel[:,2]*s>.70)&(np.abs(_piel[:,0]-x)<.45)];return np.interp(y,[.85,.95,1.0,1.05,1.10,1.13,1.16,1.19],PIEL)
PIEL=None
def mide_piel():
    global PIEL
    r=[]
    for y in(.85,.95,1.0,1.05,1.10,1.13,1.16,1.19):  # corta los triángulos del costado a esa altura
        z=[]
        for T in CAMION[(CAMION[:,:,2].min(1)>.6)&(CAMION[:,:,0].max(1)<-.3)&(CAMION[:,:,1].min(1)<=y)&(CAMION[:,:,1].max(1)>=y)&(CAMION[:,:,0].min(1)>-2.45)]:
            for a,b in((0,1),(1,2),(2,0)):
                if (T[a,1]-y)*(T[b,1]-y)<0: z.append(T[a,2]+(T[b,2]-T[a,2])*(y-T[a,1])/(T[b,1]-T[a,1]))
        r.append(max(z) if z else .80)
    PIEL=np.maximum.accumulate(np.array(r)[::-1])[::-1];print('costado',PIEL.round(3))
def costal(x0,x1,pico,largo,s,sem):  # una punta de costal que cuelga por encima de la baranda
    rng=np.random.default_rng(sem);xs=np.linspace(x0,x1,8);T=[];R=[]
    for i,x in enumerate(xs):
        c=np.interp(x,[x0,pico,x1],[.03,1,.05])*largo+rng.uniform(-.006,.006);b=float(baranda(x));o=.006*np.sin(i*2.1+sem)
        p=[(x,b-.12,.66),(x,b+.012,.700),(x,b+.022+o,.76),(x,b+.014,.818+o)]
        for f in(.35,.7,1.): y=b-.01-c*f;p.append((x+.012*np.sin(i+f*3+sem),y,float(max(piel(x,y,1),PIEL[-2]))+.010+.010*f*(1+np.sin(i*1.9+sem))))
        R.append(np.array(p)*[1,1,s])
    for a,b in zip(R,R[1:]):
        for j in range(len(a)-1):
            q=[(a[j],a[j+1],b[j+1]),(a[j],b[j+1],b[j])];T+=q
    T=np.array(T);n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);f=np.where(np.abs(T.mean(1)[:,1:2]-1.17)<.03,n[:,1:2],n[:,2:3]*s)[:,0];T[f<0]=T[f<0][:,::-1];return np.concatenate([T,(T-planas(T)*.004)[:,::-1]])
def planas(T): n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-15;return np.repeat(n[:,None],3,1)
if __name__=='__main__':
    mide_piel()
    with ThreadPoolExecutor(3) as e: R=list(e.map(prepara,MED))
    PZ={};SRC={};MANO=[]
    for n,O,c,l in R:
        P,N,UV,F=O;QN=N[F].mean(1);QN/=np.linalg.norm(QN,axis=1,keepdims=True)+1e-9;SRC[n]=(P,N,UV,F,np.asarray(Image.open(f'{DIR}/{n}/tex0.png').convert('RGB')),cKDTree(np.c_[P[F].mean(1),QN*.02].astype(np.float32),balanced_tree=False,compact_nodes=False),QN)
        for k,T in((n,c),(n+'F',l)): PZ[k]=np.concatenate([T,normales(T,P,N),np.zeros(T.shape[:2]+(2,))],-1)
        H=alturas(P);G=GANCHOS;A=[]
        if n=='cajas': A=[(G[0],-.40,-.40,G[0],'naranja'),(G[0],-.61,-.61,G[0],'verde'),(G[1],-.86,-.86,G[1],'naranja'),(G[1],-1.12,-1.12,G[1],'verde'),(G[4],-2.02,-2.02,G[4],'naranja'),(G[4],-2.32,-2.32,G[4],'verde')]
        if n=='platanos': A=[(G[0],-.70,-.60,G[1],'soga'),(G[4],-1.92,-1.80,G[3],'soga')]
        for a in A:
            C=amarra(H,*a[:4],.0085 if n=='cajas' else .011)
            for k in(n,n+'F'):
                if k==n or n=='platanos' or a[4]=='naranja': MANO.append((k,tubo(C,(.0085 if n=='cajas' else .011)*(1 if k==n else 1.3),4 if k==n else 3),a[4]))
        if n=='platanos':
            for s in(1,-1):
                for x0,x1,p,h,m in((-.72,-.29,-.40,.17,1),(-2.43,-1.72,-2.24,.24,2)): q=costal(x0,x1,p,h,s,m+s);MANO+=[(n,q,'costal'),(n+'F',q,'costal')]
    CH=[]
    for pz,T in PZ.items():
        lab,g,fn,ar=retazos(T[...,:3])
        for q in np.unique(g): m=np.nonzero(g==q)[0];CH.append((pz,m,lab[m[0]],.30 if pz[-1]=='F' else .5 if lab[m[0]]==3 else 1.))
    print('retazos',len(CH))
    for K in(520,480,450,420,390,365,340,320,300,280,260,240):
        POS=acomoda(K,CH,PZ,TEX,PAD,TONOS)
        if POS: break
    print('puntos por metro',K,flush=True);BUF=np.zeros((TEX,TEX,3),np.float32);LL=np.zeros((TEX,TEX),bool);J=[]
    for i,(pz,mm,l,s) in enumerate(CH):
        a,b=PR[l];T=PZ[pz][mm];x,y,rot,lo=POS[i];uv=(T[...,[a,b]]-lo)*K*s+PAD+.5
        if rot: uv=uv[...,::-1]
        uv=uv+[x,y];T[...,6:8]=uv/TEX;PZ[pz][mm]=T;t,xx,yy,w=raster(uv[...,0],uv[...,1],.08);ok=(xx>=0)&(yy>=0)&(xx<TEX)&(yy<TEX);t,xx,yy,w=t[ok],xx[ok],yy[ok],w[ok]
        p=np.einsum('ij,ijk->ik',w,T[t][...,:6]);p[:,3:]/=np.linalg.norm(p[:,3:],axis=1,keepdims=True)+1e-9;J.append((yy,xx,p,np.full(len(p),list(MED).index(pz.rstrip('F')))))
    yy,xx,p,q=(np.concatenate([j[i] for j in J]) for i in range(4));c=np.zeros((len(p),3),np.float32)
    for i,n in enumerate(MED):
        k=np.nonzero(q==i)[0]
        with ThreadPoolExecutor(4) as e: c[k]=np.concatenate(list(e.map(lambda a:copia(p[k[a:a+150000],:3],p[k[a:a+150000],3:],SRC[n]),range(0,len(k),150000))))
    n=np.array([len(j[0]) for j in J]);o=np.argsort(np.repeat(n,n),kind='stable');BUF[yy[o],xx[o]]=c[o];LL[yy,xx]=True;print('imagen usada %.0f %%'%(LL.mean()*100))
    for i,v in enumerate(TONO.values()): BUF[:14,i*16:i*16+16]=v;LL[:14,i*16:i*16+16]=True
    ok=LL.copy()
    for _ in range(16):
        s=np.zeros_like(BUF);m=np.zeros(ok.shape,np.float32)
        for d in((0,1),(0,-1),(1,0),(-1,0)): z=np.roll(ok,d,(0,1));s+=np.roll(BUF,d,(0,1))*z[...,None];m+=z
        w=~ok&(m>0);BUF[w]=s[w]/m[w][:,None];ok|=w
    BUF[~ok]=np.median(c,0)
    y,x=np.mgrid[0:108,0:124];rg=np.random.default_rng(3);z=np.asarray(Image.fromarray(rg.uniform(.80,1.12,(9,10)).astype(np.float32)).resize((124,108),Image.BICUBIC));t=z*(1+.10*((x%3==0)*1.-(y%3==1)*1.))*rg.uniform(.92,1.08,z.shape);t[(x<3)|(x>120)|(y>104)]*=.7;BUF[18:126,2:126]=np.array(TONO['costal'])*t[...,None]   # la tela del costal
    for k,T,t in MANO:
        x=np.concatenate([T,planas(T),np.zeros(T.shape[:2]+(2,))],-1);x[...,6:]=[(16*list(TONO).index(t)+8)/TEX,7/TEX]
        if t=='costal': a=T[...,0];x[...,6]=(5+118*(a-a.min())/np.ptp(a))/TEX;a=np.abs(T[...,2])-T[...,1];x[...,7]=(20+103*(a-a.min())/np.ptp(a))/TEX
        PZ[k]=np.concatenate([PZ[k],x])
    im=Image.fromarray(BUF.clip(0,255).astype(np.uint8));im.save(OUT+'/m_toyota_hilux_cargas.png');im.save(OUT+'/m_toyota_hilux_cargas.webp',quality=82,method=6)
    np.savez(OUT+'/cargas.npz',**{k:v.astype(np.float32) for k,v in PZ.items()});print({k:(len(v),v[...,:3].reshape(-1,3).min(0).round(3).tolist(),v[...,:3].reshape(-1,3).max(0).round(3).tolist()) for k,v in PZ.items()});part={}
    for k,v in PZ.items():
        q=v.reshape(-1,8);r=np.c_[np.round(q[:,:3]*1e5),np.round(q[:,3:6]*40),np.round(q[:,6:]*2**14)];_,i,inv=np.unique(r,axis=0,return_index=True,return_inverse=True);q=q[i];part[k]=dict(P=q[:,:3].round(5).tolist(),N=q[:,3:6].round(4).tolist(),U=q[:,6:].round(6).tolist(),F=inv.ravel().reshape(-1,3).tolist())
    json.dump(part,open(OUT+'/cargas.json','w'))
