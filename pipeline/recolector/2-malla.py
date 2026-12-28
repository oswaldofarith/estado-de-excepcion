# Del modelo de Tripo (ya a metros, base.py) al camión del juego: ruedas aparte, malla aligerada y un atlas de proyecciones.
# Cada cara va a la vista desde la que se ve; el color sale de la lámina de esa vista (Tripo deja los letreros borrosos) y,
# donde la lámina no llega (lo tapado por ruedas y espejos, el frente de la caja, el techo), de la textura de Tripo.
# uso: python3 2-malla.py <dir w con m.npz, tex0.png y reg.npz> <vistas-limpias> <dir de salida>
import sys,os,json,numpy as np
from base import P,F,N,UV as UV0
from PIL import Image,ImageFilter
from scipy.ndimage import map_coordinates,distance_transform_edt,binary_erosion,binary_dilation,gaussian_filter,label,grey_closing,maximum_filter
from scipy.spatial import cKDTree
from concurrent.futures import ProcessPoolExecutor
import fast_simplification as fs
WD,VI,OUT=sys.argv[1:4];TB=int(os.environ.get('TB',10500));os.makedirs(OUT,exist_ok=True)
R=dict(np.load(f'{WD}/reg.npz'));TEX=np.asarray(Image.open(f'{WD}/tex0.png')).astype(np.float32)
A=2048;ALTO=3.42
# ---- ruedas y espejos aparte
XR=(3.68,-1.31,-2.63);RR,CY=.553,.53
C=P[F].mean(1);az=np.abs(C[:,2]);rue=np.zeros(len(F),int)
for i,x in enumerate(XR):
    d=np.hypot(C[:,0]-x,C[:,1]-CY);m=(d<=RR+.012)&(az>(.86 if i==0 else .62))
    rue[m]=(i*2+1)+(C[m,2]<0)
esp=(az>1.2)&(C[:,0]>2.5)&(C[:,0]<3.5)&(C[:,1]>1.35)&(C[:,1]<2.7)
# ---- puntos sobre la malla completa, con su color
def puntos(n=5e6,seed=0):
    T=P[F];fn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);ar=np.linalg.norm(fn,axis=1);un=fn/(ar[:,None]+1e-15);c=np.maximum(np.ceil(ar/ar.sum()*n),2).astype(int);f=np.repeat(np.arange(len(F)),c)
    q=np.random.default_rng(seed).random((len(f),2),np.float32);m=q.sum(1)>1;q[m]=1-q[m];w=np.c_[1-q.sum(1),q].astype(np.float32)
    p=np.einsum('ijk,ij->ik',T[f].astype(np.float32),w);uv=np.einsum('ijk,ij->ik',UV0[F][f].astype(np.float32),w)
    return p,un[f].astype(np.float32),TEX[(uv[:,1]*4096).astype(int).clip(0,4095),(uv[:,0]*4096).astype(int).clip(0,4095)],f
PP,PN,PC,PF=puntos();cuerpo=(rue[PF]==0)
# ---- vistas: eje de fondo, y coordenadas (a la derecha, hacia arriba) en metros
VISTA=dict(derecha=(2,1),izquierda=(2,-1),frente=(0,1),atras=(0,-1),arriba=(1,1))
def plano(v,p):
    x,y,z=p[...,0],p[...,1],p[...,2];return {'derecha':(x+5.07,ALTO-y),'izquierda':(5.07-x,ALTO-y),'frente':(1.68-z,ALTO-y),'atras':(z+1.68,ALTO-y),'arriba':(x+5.07,z+1.68)}[v]
TAMV=dict(derecha=(10.14,ALTO),izquierda=(10.14,ALTO),frente=(3.36,ALTO),atras=(3.36,ALTO),arriba=(10.14,3.36))
hondo=lambda v,p:p[...,VISTA[v][0]]*VISTA[v][1]
KB=60;BUF={}
for v in VISTA:
    m=cuerpo&(~esp[PF] if v in('derecha','izquierda') else True)
    a,b=plano(v,PP[m]);w,h=(int(t*KB)+1 for t in TAMV[v]);z=np.full(h*w,-99.);np.maximum.at(z,(b*KB).astype(int).clip(0,h-1)*w+(a*KB).astype(int).clip(0,w-1),hondo(v,PP[m]));BUF[v]=z.reshape(h,w)
def seve(v,p,tol=.07):
    a,b=plano(v,p);h,w=BUF[v].shape;return hondo(v,p)>=BUF[v][(b*KB).astype(int).clip(0,h-1),(a*KB).astype(int).clip(0,w-1)]-tol
# regiones del atlas: vista, si es lo que se ve o lo tapado, esquina en px, px por metro
REG=dict(derecha=('derecha',1,0,0,201.5,201.5),izquierda=('izquierda',1,0,690,201.5,201.5),frente=('frente',1,0,1381,189,195),atras=('atras',1,638,1381,189,195),
 arriba=('arriba',1,1278,1381,75.5,108))
PAL=(1280,1750);NP=12  # cuadritos de un solo color para lo que queda tapado: NP x NP de 20 px
TAM={r:tuple(int(t*k) for t,k in zip(TAMV[q[0]],q[4:])) for r,q in REG.items()}
ESPR=dict(espD=('derecha',1530,1750),espI=('izquierda',1790,1750));EW=(2.6,3.38,1.35,2.6);EK=(300,230)  # ventana de los espejos
RQ=((1722,4),(4,694));RT=214;RM=.575;SW=dict(osc=(1990,40),gris=(1990,110),amar=(1990,180))
def uvm(r,p): v,_,x0,y0,a,b=REG[r];x,y=plano(v,p);w,h=TAM[r];return np.stack([x0+(x*a).clip(1.5,w-1.5),y0+(y*b).clip(1.5,h-1.5)],-1)
def fondo(im):
    m=im.min(-1)>247;l,_=label(m);q=np.unique(np.r_[l[0],l[-1],l[:,0],l[:,-1]]);k=np.bincount(l.ravel());g=np.nonzero(k>1500)[0];return np.isin(l,np.r_[q[q>0],g[g>0]])
def bake(sel,v,w,h,a,b,ox=0,oy=0):  # lo de más afuera entre los puntos elegidos
    x,y=plano(v,PP[sel]);x=((x-ox)*a).astype(int);y=((y-oy)*b).astype(int);ok=(x>=0)&(x<w)&(y>=0)&(y<h);x,y=x[ok],y[ok];z=hondo(v,PP[sel][ok]);c=PC[sel][ok];k=y*w+x
    # promedio de los puntos que están a menos de 3 cm del más salido de cada px
    t=np.full(w*h,-99.,np.float32);np.maximum.at(t,k,z);q=z>t[k]-.03;s=np.zeros((w*h,3));n=np.bincount(k[q],minlength=w*h)
    for j in range(3): s[:,j]=np.bincount(k[q],c[q,j],minlength=w*h)
    im=(s/np.maximum(n,1)[:,None]).reshape(h,w,3);hay=(n>0).reshape(h,w)
    if not hay.any(): return im,hay
    i=distance_transform_edt(~hay,return_distances=False,return_indices=True);return im[i[0],i[1]],hay
def deslamina(v,x,y,L):  # x,y en metros de la vista -> color de la lámina
    px,py={'derecha':x-5.07+5.5,'izquierda':x-5.07+5.5,'frente':x-1.68+2,'atras':x-1.68+2}[v]*100,(4-(ALTO-y))*100
    f=lambda M,q=1:map_coordinates(M,[py-.5*0,px],order=1,mode='nearest');lx,ly=f(R[v+'_px']),f(R[v+'_py']);return lx,ly
def region(r):
    v,vis,x0,y0,a,b=REG[r];w,h=TAM[r];d=np.zeros(3);d[VISTA[v][0]]=VISTA[v][1];lado=v in('derecha','izquierda')
    sel=cuerpo&(PN@d>.25)&(seve(v,PP)==bool(vis))
    if lado: sel&=~esp[PF]
    im,hay=bake(sel,v,w,h,a,b)
    if vis and v!='arriba':
        L=np.asarray(Image.open(f'{VI}/hoja-{v}.png').convert('RGB')).astype(float);nf=~binary_dilation(fondo(L),iterations=5);S=3
        x,y=np.meshgrid((np.arange(w*S)+.5)/S/a,(np.arange(h*S)+.5)/S/b);lx,ly=deslamina(v,x,y,L);q=np.stack([map_coordinates(L[...,k],[ly,lx],order=1,mode='nearest') for k in range(3)],-1).reshape(h,S,w,S,3).mean((1,3))
        ok=map_coordinates(nf.astype(float),[ly,lx],order=1).reshape(h,S,w,S).mean((1,3))
        # lo que tapan las ruedas (y, de costado, los espejos) no se toma de la lámina
        t=(~cuerpo)|(esp[PF] if lado else False);xx,yy=plano(v,PP[t]);mk=np.zeros((h,w),bool);qv=seve(v,PP[t],-.0);mk[(yy*b).astype(int).clip(0,h-1)[qv],(xx*a).astype(int).clip(0,w-1)[qv]]=1;ok=np.where(binary_dilation(mk,iterations=5),0,ok);ok=gaussian_filter(np.where(ok>.98,1.,0),1.2)*(ok>.5)
        # el tono de la lámina manda; donde hay de las dos, la textura de Tripo se acerca a él
        c=(ok>.98)&hay;g=np.array([np.median(q[c][:,k])/max(1,np.median(im[c][:,k])) for k in range(3)]);print(r,'tono',g.round(3),'lámina',round(float(ok[hay].mean()),2))
        im=im*(1-ok[...,None])+q*ok[...,None]
    return r,im
def espejo(r):
    v,x0,y0=ESPR[r];ox=EW[0]+5.07 if v=='derecha' else 5.07-EW[1];w,h=int((EW[1]-EW[0])*EK[0]),int((EW[3]-EW[2])*EK[1]);return r,bake(esp[PF]&(PN[:,2]*VISTA[v][1]>.2),v,w,h,*EK,ox,ALTO-EW[3])[0]
def rueda(i):  # la cara de la rueda, de la lámina izquierda
    xc=XR[i];im,L=np.zeros((RT,RT,3)),np.asarray(Image.open(f'{VI}/hoja-izquierda.png').convert('RGB')).astype(float);S=3
    g=(np.arange(RT*S)+.5)/S/RT*2*RM-RM;x,y=np.meshgrid(g,-g);lx,ly=deslamina('izquierda',5.07-xc+x,ALTO-(CY+y),L);q=np.stack([map_coordinates(L[...,k],[ly,lx],order=1,mode='nearest') for k in range(3)],-1).reshape(RT,S,RT,S,3).mean((1,3))
    g=(np.arange(RT)+.5)/RT*2*RM-RM;x,y=np.meshgrid(g,g);q[np.hypot(x,y)>RR-.035]=(30,31,33);return 'rueda%d'%i,q
def atlas(pal):
    at=np.full((A,A,3),24.)
    with ProcessPoolExecutor(4) as e: res=dict(list(e.map(region,REG))+list(e.map(espejo,ESPR))+list(e.map(rueda,(0,1))))
    for r in REG: _,_,x0,y0,*_=REG[r];w,h=TAM[r];at[y0:y0+h,x0:x0+w]=res[r]
    for r,(_,x0,y0) in ESPR.items(): im=res[r];at[y0:y0+im.shape[0],x0:x0+im.shape[1]]=im
    for i,(x0,y0) in enumerate(RQ): at[y0-4:y0+RT+4,x0-4:x0+RT+4]=(24,25,27);at[y0:y0+RT,x0:x0+RT]=res['rueda%d'%i]
    for k,c in dict(osc=(24,25,27),gris=(128,131,134),amar=(226,164,30)).items(): x,y=SW[k];at[y-32:y+32,x-40:x+40]=c
    for i,c in enumerate(pal): x,y=PAL[0]+i%NP*20,PAL[1]+i//NP*20;at[y:y+20,x:x+20]=c
    # en el juego los costados quedan a la sombra y salen mucho más oscuros que en las láminas: se aclaran los tonos medios
    # (el verde y el azul sobre todo) sin quemar el blanco ni aclarar el negro de las llantas; atrás les da más la luz
    g=np.full((A,A,1),1.6);g[REG['atras'][3]:,REG['atras'][2]:REG['atras'][2]+TAM['atras'][0]]=1.35;x0,y0=REG['arriba'][2:4];g[y0:,x0:]=1.0;g[PAL[1]:PAL[1]+NP*20,PAL[0]:PAL[0]+NP*20]=1.45
    for x0,y0 in RQ: g[max(0,y0-4):y0+RT+4,x0-4:x0+RT+4]=1.15
    for r,(_,x0,y0) in ESPR.items(): im=res[r];g[y0:y0+im.shape[0],x0:x0+im.shape[1]]=1.3
    return 255*(1-(1-(at/255).clip(0,1))**g)
# ---- malla
_,u,inv=np.unique(np.round(P*2e4).astype(np.int64),axis=0,return_index=True,return_inverse=True);V=P[u];G=inv[F].reshape(-1,3)
buena=(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])
def compacta(v,g): q,i=np.unique(g,return_inverse=True);return v[q],i.reshape(-1,3)
def aligera(v,g,n,ag=5):
    v,g=compacta(v,g)
    if len(g)<=n: return v,g
    a,b=fs.simplify(v.astype(np.float32),g.astype(np.int32),target_count=n,agg=ag);a=np.asarray(a,float);b=np.asarray(b);return a,b[(b[:,0]!=b[:,1])&(b[:,1]!=b[:,2])&(b[:,0]!=b[:,2])]
cara=lambda v,g:np.cross(v[g[:,1]]-v[g[:,0]],v[g[:,2]]-v[g[:,0]])
def suelta(v,g,area):  # quita piezas sueltas chiquitas
    from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
    e=np.concatenate([g[:,:2],g[:,1:]]);_,l=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(v),)*2),False);k=l[g[:,0]];s=np.bincount(k,np.linalg.norm(cara(v,g),axis=1)/2);return g[s[k]>area]
def normales(v,g,ang):
    from collections import defaultdict
    fn=cara(v,g);un=fn/(np.linalg.norm(fn,axis=1,keepdims=True)+1e-15);ca=np.cos(np.radians(ang));vf=defaultdict(list)
    for f,t in enumerate(g):
        for i in t: vf[i].append(f)
    out=np.empty((len(g),3,3))
    for f,t in enumerate(g):
        for j,i in enumerate(t): q=np.array(vf[i]);q=q[un[q]@un[f]>=ca];s=fn[q].sum(0);out[f,j]=s/(np.linalg.norm(s)+1e-15)
    return out
KS=np.random.default_rng(3).choice(len(PP),1200000,replace=False);KS=KS[cuerpo[KS]];KD=cKDTree(np.c_[PP[KS],PN[KS]*.12]);KC=PC[KS];PALETA=None
def paleta(c):
    k=c[np.random.default_rng(1).choice(len(c),NP*NP,replace=len(c)<NP*NP)].copy()
    for _ in range(12):
        l=((c[:,None]-k[None])**2).sum(-1).argmin(1)
        for i in range(len(k)):
            if (l==i).any(): k[i]=c[l==i].mean(0)
    return k
def visibles():  # triángulos de la malla completa que se ven desde algún lado
    v=np.zeros(len(F),bool);Q=PP[cuerpo];fq=PF[cuerpo];nq=PN[cuerpo];K=50
    for e in(-6,8,25,48,75):
        for a in np.arange(0,360,30 if e<60 else 90)+e:
            e_,a_=np.radians([e,a]);d=np.array([np.cos(e_)*np.cos(a_),np.sin(e_),np.cos(e_)*np.sin(a_)]);r_=np.cross([0,1,0],d);r_/=np.linalg.norm(r_);u_=np.cross(d,r_)
            m=nq@d>.03;q=Q[m];x=((q@r_+6)*K).astype(int);y=((q@u_+6)*K).astype(int);z=q@d;k=y*(12*K)+x;t=np.full((12*K)**2,-99.,np.float32);np.maximum.at(t,k,z);v[fq[m][z>t[k]-.05]]=True
    for _ in range(4): w=np.zeros(len(V),bool);w[G[v]]=1;v=w[G].any(1)  # con sus vecinos, para no dejar huecos
    return v
BAR=np.array([(1/3,1/3,1/3),(.6,.2,.2),(.2,.6,.2),(.2,.2,.6),(.45,.45,.1),(.1,.45,.45),(.45,.1,.45)])
def uves(v,g,n):
    p=v[g];c=p.mean(1);w=np.abs(n)*[1,1,1.12];eje=w.argmax(1);sg=np.sign(n[np.arange(len(g)),eje]);reg=np.full(len(g),'osc',object);pts=np.einsum('bk,nkj->nbj',BAR,p)
    for r in VISTA:
        m=(eje==VISTA[r][0])&(sg==VISTA[r][1]);vis=seve(r,pts[m]).mean(1)>=.5;reg[m]=np.where(vis,r,'tapado')
    ce=(np.abs(c[:,2])>1.2)&(c[:,0]>2.5)&(c[:,0]<3.5)&(c[:,1]>1.35)&(c[:,1]<2.7)&(eje==2);reg[ce&(sg>0)]='espD';reg[ce&(sg<0)]='espI'
    ab=(eje==1)&(sg<0);reg[ab]='tapado'
    reg[(c[:,0]<-3.3)&(c[:,1]>2.78)&(n[:,0]<-.3)&(n[:,1]>0)&(np.abs(n[:,2])<.4)]='atras'  # la tapa inclinada con el «NEW WAY», entera de la lámina de atrás
    reg[(np.abs(c[:,2])>1.175)&(c[:,0]<-4.5)&(c[:,1]>1.16)&(c[:,1]<2.12)]='amar'  # las manijas de atrás
    # detrás de las ruedas, oscuro
    for x in XR: reg[(np.hypot(c[:,0]-x,c[:,1]-CY)<RR+.02)&(np.abs(c[:,2])<1.2)&(eje==2)&(c[:,1]<1.0)]='osc'
    U=np.zeros((len(g),3,2))
    for r in REG: m=reg==r;U[m]=uvm(r,p[m])
    for r,(q,x0,y0) in ESPR.items():
        m=reg==r;x=p[m][...,0];X=(x-EW[0]) if q=='derecha' else (EW[1]-x);U[m]=np.stack([x0+(X*EK[0]).clip(1,(EW[1]-EW[0])*EK[0]-2),y0+((EW[3]-p[m][...,1])*EK[1]).clip(1,(EW[3]-EW[2])*EK[1]-2)],-1)
    for k,c0 in SW.items(): U[reg==k]=c0
    # lo tapado: el color de Tripo de ese pedazo, uno por triángulo, de una paleta
    m=np.nonzero(reg=='tapado')[0];q=np.concatenate([pts[m]-n[m][:,None]*0]).reshape(-1,3);_,k=KD.query(np.c_[q,np.repeat(n[m],7,0)*.12]);c7=KC[k].reshape(-1,7,3);col=np.median(c7,1)
    vd=(col[:,1]>col[:,0]*1.25)&(np.median(p[m][...,0],1)>-1.2);col[vd]=col[vd].mean(1,keepdims=True)*.75  # adelante no hay nada verde: es un reflejo de Tripo
    gr=(c[m][:,0]<-4.2)&(c[m][:,1]>.7)&(c[m][:,1]<1.6)&(np.abs(c[m][:,2])>1.0)&(col.min(1)>120)|(c[m][:,0]<-4.6)&(c[m][:,1]>.7)&(c[m][:,1]<1.7)&(np.abs(c[m][:,2])>.93)&(np.abs(n[m][:,2])>.7)&(np.ptp(col,axis=1)<35)&(col.min(1)>90);col[gr]=[52,112,62]  # reflejos blancos en las esquinas verdes de la tolva
    if PALETA is None: globals()['PALETA']=paleta(col)
    k=((col[:,None]-PALETA[None])**2).sum(-1).argmin(1);U[m]=np.stack([PAL[0]+k%NP*20+10,PAL[1]+k//NP*20+10],-1)[:,None]
    return U/A,reg
def cierra(v,g,ang,uvf=uves):
    fn=cara(v,g);un=fn/(np.linalg.norm(fn,axis=1,keepdims=True)+1e-15);uv,reg=uvf(v,g,un);n=normales(v,g,ang);q=np.concatenate([v[g].reshape(-1,3),n.reshape(-1,3),uv.reshape(-1,2)],1)
    _,i,b=np.unique(np.round(q*np.r_[[1e4]*3,[60]*3,[8192]*2]).astype(np.int64),axis=0,return_index=True,return_inverse=True);return dict(P=q[i,:3],N=q[i,3:6],U=q[i,6:],F=b.reshape(-1,3)),reg
def junta(*ps):
    o=0;r={k:[] for k in 'PNUF'}
    for p in ps:
        for k in 'PNU': r[k].append(p[k])
        r['F'].append(p['F']+o);o+=len(p['P'])
    return {k:np.concatenate(a) for k,a in r.items()}
def caja(x,y,z,l,h,w,uv):
    s=np.array([(a,b,c) for a in(-.5,.5) for b in(-.5,.5) for c in(-.5,.5)]);Pq=[];Nq=[];Fq=[]
    for ax in range(3):
        for sg in(-1,1):
            q=s[s[:,ax]*sg>0];d=np.eye(3)[ax]*sg;o=len(Pq);t=[(0,1,3),(0,3,2)];Pq+=list(q*[l,h,w]+[x,y,z]);Nq+=[d]*4
            for a in t: k=np.cross(q[a[1]]-q[a[0]],q[a[2]]-q[a[0]])@d;Fq.append([o+j for j in (a if k>0 else a[::-1])])
    return dict(P=np.array(Pq),N=np.array(Nq,float),U=np.tile(np.array(uv)/A,(len(Pq),1)),F=np.array(Fq))
if __name__=='__main__':
    parts={};ve=visibles();print('se ven',ve[rue==0].mean().round(3));v,g=compacta(V,G[buena&(rue==0)&ve]);g=suelta(v,g,.004);v,g=compacta(v,g)
    # el estribo de los recolectores, un poco más ancho para que quepan los pies
    est=junta(*[caja(-4.3,.597,s*1.285,.82,.05,.27,SW['gris']) for s in(1,-1)])
    a,b=aligera(v,g,TB);q,reg=cierra(a,b,38);parts['body']=junta(q,est);print('cuerpo',len(b),{r:int((reg==r).sum()) for r in sorted(set(reg))},len(q['P']))
    vl,gl=compacta(V,G[buena&(rue==0)]);gl=suelta(vl,gl,.01);a,b=aligera(vl,gl,900,8);q,_=cierra(a,b,30);n=12;disc=[]
    for i,xc in enumerate(XR):
        for sd in(1,-1):
            an=np.arange(n)*2*np.pi/n;c,s=np.cos(an),np.sin(an);j=min(i,1);uv=np.stack([RQ[j][0]+(c*RR+RM)/(2*RM)*RT,RQ[j][1]+(RM-s*RR)/(2*RM)*RT],-1)/A;os_=np.tile(np.array(SW['osc'])/A,(n,1));z=lambda k:np.full(n,k*sd)
            f=np.array([(0,k,k+1) for k in range(1,n-1)]+[t for k in range(n) for m in[(k+1)%n] for t in((n+k,2*n+k,2*n+m),(n+k,2*n+m,n+m))])
            disc.append(dict(P=np.concatenate([np.stack([xc+c*RR,CY+s*RR,z(k)],-1) for k in(1.25,1.25,.7)]),N=np.concatenate([np.tile([0,0,sd],(n,1)),np.stack([c,s,0*c],-1),np.stack([c,s,0*c],-1)]).astype(float),U=np.concatenate([uv,os_,os_]),F=f if sd>0 else f[:,::-1]))
    parts['far']=junta(q,*disc,est);print('lejos',len(parts['far']['F']))
    for i,nm in enumerate(('wheel','wheelR')):
        a,b=compacta(V,G[buena&(rue==i*2+1)]);b=suelta(a,b,.002);a=a-[XR[i],CY,0];zc=1.0;a[:,2]-=zc;a,b=aligera(a,b,400 if i==0 else 460)
        def ur(v,g,n,i=i):
            p=v[g];q=np.stack([RQ[i][0]+(p[...,0]+RM)/(2*RM)*RT,RQ[i][1]+(RM-p[...,1])/(2*RM)*RT],-1);d=np.hypot(p[...,0],p[...,1]).mean(1);q[(np.abs(n[:,2])<.5)&(d>.42)]=SW['osc'];q[n[:,2]<-.3]=SW['osc'];q[p[...,2].mean(1)<.02]=SW['osc'];return q/A,None
        parts[nm],_=cierra(a,b,38,ur);print(nm,len(b),a.min(0).round(3),a.max(0).round(3))
    # ---- luces: manchas de color de la lámina de atrás y polígonos de los faros, 12 mm por fuera de la malla
    kd=cKDTree(PP[::3][:,1:])
    def pega(polis,sx):
        Pq=[];Fq=[]
        for pl in polis:
            z=[]
            for zz,yy in pl: k=kd.query_ball_point((yy,zz),.02);x=PP[::3][k,0]*sx;z.append(x.max() if len(k) else np.nan)
            z=np.array(z);z=np.where(np.isnan(z),np.nanmedian(z),z);z=np.maximum(z,np.median(z)-.05);o=len(Pq);q=[(sx*(a+.012),yy,zz) for a,(zz,yy) in zip(z,pl)];Pq+=q
            for j in range(1,len(q)-1): t=[o,o+j,o+j+1];a,b,c=(np.array(Pq[k]) for k in t);Fq.append(t if np.cross(b-a,c-a)[0]*sx>0 else t[::-1])
        Pq=np.array(Pq);return dict(P=Pq,N=np.tile([float(sx),0,0],(len(Pq),1)),U=np.zeros((len(Pq),2)),F=np.array(Fq))
    L=np.asarray(Image.open(f'{VI}/hoja-atras.png').convert('RGB')).astype(float);K=300;x,y=np.meshgrid((np.arange(int(3.36*K))+.5)/K,(np.arange(int(ALTO*K))+.5)/K);lx,ly=deslamina('atras',x,y,L);q=np.stack([map_coordinates(L[...,k],[ly,lx],order=1) for k in range(3)],-1)
    l,n=label((q[...,0]>135)&(q[...,1]<95)&(q[...,2]<95));tr=[];ambar=[]
    for i in range(1,n+1):
        yy,xx=np.nonzero(l==i);yc=ALTO-yy.mean()/K
        if len(yy)<150 or .85<yc<1.05: continue
        x0,x1,y0,y1=xx.min()/K-1.68,(xx.max()+1)/K-1.68,ALTO-(yy.max()+1)/K,ALTO-yy.min()/K
        if x1-x0>.3 or y1-y0>.2: continue
        redonda=abs((x1-x0)-(y1-y0))<.03
        tr.append([((x0+x1)/2+(x1-x0)/2*np.cos(t),(y0+y1)/2+(y1-y0)/2*np.sin(t)) for t in np.linspace(0,2*np.pi,11)[:-1]] if redonda else [(x0,y0),(x1,y0),(x1,y1),(x0,y1)])
    print('luces rojas',len(tr),[np.mean(t,0).round(2).tolist() for t in tr]);parts['tail']=pega(tr,-1)
    fr=json.load(open(os.path.join(os.path.dirname(__file__) or '.','faros.json')))['faros'];parts['head']=pega([[(s*a,b) for a,b in p] for p in fr for s in(1,-1)],1);print('faros',parts['head']['P'].min(0).round(2),parts['head']['P'].max(0).round(2))
    json.dump({k:{a:np.asarray(b).round(6).tolist() for a,b in p.items()} for k,p in parts.items()},open(f'{OUT}/partes.json','w'))
    at=atlas(PALETA);im8=Image.fromarray(at.round().astype(np.uint8));im8.save(f'{OUT}/t.png',compress_level=1);im8.save(f'{OUT}/recolector.webp',quality=86,method=6)
    # la puerta del conductor (src/puerta.js) toma su color de una rejilla aparte
    gx,gy=np.arange(3.2,2.08,-.07),np.arange(.95,2.75,.07);m=(PP[:,2]<-.8)&~esp[PF]&cuerpo;Q=PP[m][::2];kd=cKDTree(Q[:,:2]);zz=[];col=[]
    for y in gy:
        for x in gx: c=kd.query_ball_point((x,y),.04);zz.append(round(float(np.median(np.sort(Q[c,2])[:max(1,len(c)//3)])) if c else -1.15,3));a=uvm('izquierda',np.array([x,y,0.])).astype(int);c=at[a[1]-6:a[1]+7,a[0]-6:a[0]+7].reshape(-1,3).mean(0)/255;col+=[int(round(255*((t+.055)/1.055)**2.4 if t>.04045 else 255*t/12.92)) for t in c]
    piel=dict(cab=json.load(open(os.path.join(os.path.dirname(__file__) or '.','faros.json')))['cab'],u=[5.07*201.5/A,-201.5/A],v=[(690+ALTO*201.5)/A,-201.5/A],x=[3.2,-.07,len(gx)],y=[.95,.07,len(gy)],z=zz,col=col)
    pos=[[x,CY,s*1.0] for x in XR for s in(1,-1)];json.dump(dict(L=10.0,W=2.6,H=3.4,wheel=dict(r=RR,pos=pos),piel=piel),open(f'{OUT}/meta.json','w'))
    l=at.mean(-1);s=np.ptp(at,axis=-1);b=np.where(l<60,.3,np.where((l<200)&(s<26),.85,.65));b[REG['atras'][3]:1381+TAM['atras'][1],REG['atras'][2]:REG['atras'][2]+TAM['atras'][0]]=np.where(l[1381:1381+TAM['atras'][1],638:638+TAM['atras'][0]]<70,.12,.45);b[1381:,1278:]=.4
    for x0,y0 in RQ: q=b[y0-4:y0+RT+4,x0-4:x0+RT+4];q[l[y0-4:y0+RT+4,x0-4:x0+RT+4]<90]=.1
    for x,y in SW.values(): b[y-32:y+32,x-40:x+40]=.12
    m=np.zeros((1024,1024,3),np.uint8);m[...,1]=np.asarray(Image.fromarray((b*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3)).resize((1024,1024)));Image.fromarray(m).save(f'{OUT}/recolector-m.webp',quality=85,method=6)
