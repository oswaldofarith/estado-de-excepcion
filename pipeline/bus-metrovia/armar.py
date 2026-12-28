# textura única (tus láminas calzadas sobre el modelo) y piezas en metros, listas para el juego
import sys;sys.path.insert(0,'/tmp/w')
import numpy as np, cv2, json;from ras import *;from PIL import Image
from scipy.spatial import cKDTree
D=np.load('/tmp/w/o/bus.npz');P,N,U,I,t=[D[k] for k in 'PNUIt'];t=t.astype(float);C=(P.min(0)+P.max(0))/2;E=3820/.9796
M=np.load('/tmp/w/o/malla.npz');O='/tmp/w/o/'
lee=lambda f:np.array(Image.open(f).convert('RGB'))
YE=-.0775;EJES=(.331,.0215,-.3025)
VI={'izq':((-1,0,0),(0,1,0),3966,910,E,E),'der':((1,0,0),(0,1,0),3966,910,E,E),'tec':((-1,0,0),(0,0,1),3966,804,E,E*.91),'fre':((0,0,-1),(0,1,0),1284,1365,E*1.5*.91,E*1.5),'atr':((0,0,1),(0,1,0),1284,1368,E*1.5*.91,E*1.5)}
def proy(k,V):
    r,u,W,H,ex,ey=VI[k];r=np.array(r,float);u=np.array(u,float);Q=V-C
    return np.stack([W/2+(Q@r)*ex,H/2-(Q@u)*ey],-1),Q@np.cross(r,u)
def pinta(k,J):
    uv,z=proy(k,P);W,H=VI[k][2:4];yy,xx,tt,w,zb=raster(uv[J],z[J],W,H);o=np.zeros((H,W,3));o[yy,xx]=bil(t,*(np.einsum('ij,ijk->ik',w,U[J[tt]]).T));return o,zb
c=P[I].mean(1);esp=(np.abs(P[:,2])>.1062)&(P[:,0]>.40);nr=np.min([np.hypot(P[:,0]-x,P[:,1]-YE) for x in EJES],0)
rueda=(nr<.045)&(np.abs(P[:,2])>.03)&(P[:,1]<YE+.047)&(np.abs(P[:,2])<.1035)
def rell(a,m): # estira los colores del borde hacia afuera
    _,l=cv2.distanceTransformWithLabels((~m).astype('uint8'),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL);yy,xx=np.nonzero(m);lab=np.zeros(l.max()+1,int);lab[l[yy,xx]]=np.arange(len(yy));k=lab[l];return a[yy[k],xx[k]]
T={}
for k in VI:
    J=I[~esp[I].all(1)] if k!='fre' and k!='atr' else I
    if k in('izq','der'): J=J[~rueda[J].all(1)]
    b,zb=pinta(k,J);ok=np.isfinite(zb)
    if k=='tec':
        s=lee('/mnt/project-files/referencias/bus-metrovia/arriba.png').astype('uint8')
        # la línea de eje y el letrero ilegible fuera; el aire acondicionado y sus ventiladores, de la lámina
        lim=np.zeros(s.shape[:2],'uint8');eje=np.abs(np.arange(s.shape[0])-189)<=2;lim[eje]=1
        for x in(524,570,616): lim[165:213,x-22:x+22]=0
        lim[90:108,655:818]=1;lim[272:290,655:818]=1;s=cv2.inpaint(s,lim,4,cv2.INPAINT_TELEA)
        base=b.copy()
        def parche(sx0,sx1,sy0,sy1,X0,X1,Y0,Y1,pl):
            q=cv2.resize(s[sy0:sy1,sx0:sx1],(X1-X0,Y1-Y0),interpolation=cv2.INTER_CUBIC).astype(float);d=b[Y0:Y1,X0:X1];g=np.median(d.reshape(-1,3),0)/np.median(q.reshape(-1,3),0);q=(q*g).clip(0,255)
            a=np.zeros(q.shape[:2],'float32');a[pl:-pl,pl:-pl]=1;a=cv2.GaussianBlur(a,(0,0),pl/2.5)[...,None];b[Y0:Y1,X0:X1]=d*(1-a)+q*a
        parche(462,854,92,289,2*472,2*840,2*82,2*317,16);parche(1335,1645,92,289,2*1314,2*1622,2*82,2*317,16)
        T[k]=rell(b,ok);continue
    s=lee(O+f's-{k}.png').astype(float)
    # fondo blanco de la lámina, desde el borde
    w=(s.min(-1)>232).astype('uint8');ff=np.pad(w,1,constant_values=1);cv2.floodFill(ff,None,(0,0),2);fo=ff[1:-1,1:-1]==2
    m=ok&~fo;m=cv2.erode(m.astype('uint8'),np.ones((9,9)))>0
    a=m.astype('float32')
    if k in('izq','der'):
        # donde el espejo tapa el costado queda la imagen de Tripo sin el espejo
        uv,_=proy(k,P);e=np.zeros(a.shape,'uint8');je=I[esp[I].any(1)];yy,xx,_,_,_=raster(uv[je],np.zeros((len(je),3)),VI[k][2],VI[k][3]);e[yy,xx]=1;e=cv2.dilate(e,np.ones((25,25)));a[e>0]=0
        for x in EJES: # ruedas de la lámina
            uvx,_=proy(k,np.array([[x,YE,0]]));cv2.circle(a,tuple(int(v) for v in uvx[0]),int(.0395*E),0,-1)
    a=cv2.GaussianBlur(a,(0,0),3)*(a>0);a=a[...,None]
    # el azul de Tripo al de la lámina
    q=m&(a[...,0]>.9)&(b[...,2]>b[...,0]*1.6);g=np.median(s[q],0)/np.median(b[q],0);print(k,'azul lámina/Tripo',g.round(3));
    bb=np.where((b[...,2]>b[...,0]*1.5)[...,None],b*g,b).clip(0,255);o=bb*(1-a)+s*a;T[k]=rell(o,ok)
    # las orillas junto al fuelle: la columna de más adentro, sin gris del fuelle
    if k!='fre' and k!='atr':
        sg=1 if k=='der' else -1;xc=lambda X:int(round(VI[k][2]/2+sg*(X-C[0])*E));T_=T[k]
        for X,s_,n in((-.0718,sg,62 if k=='der' else 36),(-.1366,-sg,12)):
            x=xc(X);r_=range(-6,n);cols=[x+s_*i for i in r_];T_[:,cols]=T_[:,[x+s_*n]]
    if k=='izq': GB=np.median(s[q],0)
# techo al mismo azul que los costados
b=T['tec'];q=b[...,2]>b[...,0]*1.6;g=GB/np.median(b[q],0)*np.array([1.06,1.06,1.05]);print('techo',g.round(3));T['tec']=np.where(q[...,None],b*g,b).clip(0,255)
for k in('izq','der'):
    T[k]=np.ascontiguousarray(T[k])
    for x in EJES: cv2.circle(T[k],tuple(int(v) for v in proy(k,np.array([[x,YE,0]]))[0][0]),int(.0425*E),(24,25,28),-1)
A=2048;AT=np.full((A,A,3),40.);LUG={'izq':(0,0,2048,470),'der':(0,472,2048,470),'tec':(0,944,2048,300),'fre':(0,1248,750,797),'atr':(752,1248,750,797)}
for k,(x,y,w,h) in LUG.items(): AT[y:y+h,x:x+w]=cv2.resize(T[k].astype('float32'),(w,h),interpolation=cv2.INTER_AREA)
# ruedas: de la lámina izquierda (adelante y atrás)
L=lee('/tmp/w/v/bus-izquierda.png');RU={}
for n,(cx,x0) in enumerate(((343,1510),(946,1780))):
    r=66*2;q=L[376*2-r:376*2+r,cx*2-r:cx*2+r].astype('uint8');q=cv2.resize(q,(256,256),interpolation=cv2.INTER_CUBIC);yy,xx=np.mgrid[0:256,0:256];d=np.hypot(xx-127.5,yy-127.5);q[d>118]=(38,38,40);AT[1252:1508,x0:x0+256]=q;RU[n]=(x0+128,1380,128/66*64)
# colores lisos para lo que ninguna vista muestra
PAL=np.array([(24,25,28),(44,46,50),(80,82,86),(130,132,134),(190,192,192),(235,236,236),tuple(GB*.55),tuple(GB*.8),tuple(GB),(150,30,28),(214,110,30),(70,170,205)],float)
for i,p in enumerate(PAL): AT[1540:1580,1510+i*42:1550+i*42]=p
AT=AT.clip(0,255).astype('uint8')
mk=np.zeros((A,A,3),'uint8');lum=AT.astype(int).max(-1);sat=lum-AT.astype(int).min(-1);g=np.where((sat<45)&(lum<175),235,190);mk[...,1]=g;mk[1252:1508,1510:2036,1]=45;mk[1540:1580,1510:1550+42,1]=20
mk[...,1]=cv2.GaussianBlur(mk[...,1],(0,0),1.2)
# ---- piezas
S=14.6/.9796;ZS=2.66/.2092/S;X0F=(.4890-.0718)/2;LF=(.4890+.0718)*S;LR=(.4886-.1366)*S;cF=(.4890-.0718)/2;cR=-(.4886+.1366)/2;Y0=P[:,1].min()
print('S',S,'LF',LF,'LR',LR,'fuelle',(.1366-.0718)*S)
tr=cKDTree(P);Pt=bil(t,U[:,0],U[:,1])
def cara(V,J):
    n=np.cross(V[J[:,1]]-V[J[:,0]],V[J[:,2]]-V[J[:,0]]);return n/(np.linalg.norm(n,axis=1,keepdims=True)+1e-20)
zbs={}
def pieza(V,J,cen,espejo=False,libre=False):
    fn=cara(V,J);ct=V[J].mean(1);kl=np.full(len(J),-1);nom=list(VI)
    dr={k:np.cross(*[np.array(v,float) for v in VI[k][:2]]) for k in nom};sc=np.stack([fn@dr[k] for k in nom],1)
    if espejo: sc[:,:3]=-1
    sc[:,2]*=.92;sc[:,3:]*=1.02
    # las esquinas curvas del frente: el costado manda hasta donde su lámina llega
    if libre: kl=np.where(sc.max(1)>.3,sc.argmax(1),-1)
    for q in range(0 if libre else 2):
        o=np.argsort(-sc,1)[:,q]
        for i,k in enumerate(nom):
            m=(kl<0)&(o==i)&(sc[np.arange(len(J)),o]>(.30 if q==0 else .30))
            if not m.any(): continue
            uv,z=proy(k,V);W,H=VI[k][2:4];key=(k)
            if key not in zbs:
                JJ=I if k in('fre','atr') else I[~esp[I].all(1)];u2,z2=proy(k,P);zbs[key]=raster(u2[JJ],z2[JJ],W,H)[4]
            zb=zbs[key];pt=(V[J]*.85+ct[:,None]*.15);uvp,zp=proy(k,pt.reshape(-1,3));xi=np.clip(uvp[:,0].astype(int),0,W-1);yi=np.clip(uvp[:,1].astype(int),0,H-1)
            z3=np.where(np.isfinite(zb),zb,1e9);z3=cv2.erode(z3,np.ones((5,5)));vis=(zp>=z3[yi,xi]-.0045).reshape(-1,3).sum(1)>=2
            kl[m&vis]=i
    r_=(kl<0)&(fn[:,1]>-.5)&(sc.max(1)>.3);kl[r_]=sc[r_].argmax(1)
    # normales y colores del original
    dd,ii=tr.query(V[J].reshape(-1,3),k=12);nn=N[ii];f3=np.repeat(fn,3,0);w=((nn*f3[:,None]).sum(-1)-.45).clip(0)/(dd+2e-4);nv=(nn*w[...,None]).sum(1)+f3*1e-3;nv/=np.linalg.norm(nv,axis=1,keepdims=True)
    if libre: nv=f3
    uv=np.zeros((len(J)*3,2))
    for i,k in enumerate(nom):
        m=np.repeat(kl==i,3);u,_=proy(k,V[J].reshape(-1,3)[m]);x,y,w_,h=LUG[k];uv[m]=np.stack([x+np.clip(u[:,0]/VI[k][2]*w_,1,w_-1),y+np.clip(u[:,1]/VI[k][3]*h,1,h-1)],-1)
    m=kl<0;_,ic=tr.query(ct[m],k=5);co=np.median(Pt[ic],1);bajo=fn[m][:,1]<-.5;pi=((co[:,None]-PAL[None])**2).sum(-1).argmin(1);pi[bajo]=0;uv[np.repeat(m,3)]=np.repeat(np.stack([1530+pi*42,np.full(len(pi),1560.)],-1),3,0)
    print('caras',{n_:int((kl==i).sum()) for i,n_ in enumerate(nom)},'lisas',int(m.sum()))
    pos=(V[J].reshape(-1,3)-[cen,Y0,0])*[S,S,S*ZS];nv=nv/[1,1,ZS];nv/=np.linalg.norm(nv,axis=1,keepdims=True)
    return pos,nv,uv/A
def junta(*L):  # quita repetidos
    p=np.concatenate([l[0] for l in L]);n=np.concatenate([l[1] for l in L]);u=np.concatenate([l[2] for l in L])
    k=np.concatenate([np.round(p*2000),np.round(n*24),np.round(u*8192)],1).astype(int);_,f,w=np.unique(k,axis=0,return_index=True,return_inverse=True);w=w.ravel().reshape(-1,3)
    w=w[(w[:,0]!=w[:,1])&(w[:,1]!=w[:,2])&(w[:,0]!=w[:,2])];o=np.full(len(f),-1);seq=[];
    for i in w.ravel():
        if o[i]<0:o[i]=len(seq);seq.append(i)
    f=f[seq];return p[f],n[f],u[f],o[w]
OSC=(np.array([1530,1560.])/A)
def hoyo(x,cen): # el hueco oscuro de cada rueda
    o=[];n=14;an=np.linspace(-.42,np.pi+.42,n+1);R=.0438
    for s in(1,-1):
        pt=[np.array([x+np.cos(a)*R,YE+np.sin(a)*R]) for a in an]
        for a,b in zip(pt,pt[1:]):
            q=[(*a,s*.100),(*b,s*.100),(*b,s*.045),(*a,s*.045)];o+=[[q[0],q[1],q[2]],[q[0],q[2],q[3]]]
            q=[(*a,s*.045),(*b,s*.045),(x,YE-.016,s*.045)];o+=[q]
    T_=np.array(o)
    f=np.cross(T_[:,1]-T_[:,0],T_[:,2]-T_[:,0]);cx=np.array([x,YE,0]);h=(cx-T_.mean(1));h[:,2]=np.sign(T_.mean(1)[:,2])*.05;gi=(f*h).sum(1)<0;T_[gi]=T_[gi][:,::-1]
    f=np.cross(T_[:,1]-T_[:,0],T_[:,2]-T_[:,0]);f/=np.linalg.norm(f,axis=1,keepdims=True)
    return (T_.reshape(-1,3)-[cen,Y0,0])*[S,S,S*ZS],np.repeat(f,3,0),np.tile(OSC,(len(T_)*3,1))
def tapa(x,cen,s): # cierra el extremo del lado del fuelle
    z,y0,y1,k=.1005,-.086,.0945,.022;q=[(x,y0,-z),(x,y1-k,-z),(x,y1-k*.3,-z+k*.35),(x,y1,-z+k*1.2),(x,y1,z-k*1.2),(x,y1-k*.3,z-k*.35),(x,y1-k,z),(x,y0,z)]
    T_=np.array([[q[0],q[i],q[i+1]] for i in range(1,7)])
    if (np.cross(T_[0,1]-T_[0,0],T_[0,2]-T_[0,0])[0]*s)<0:T_=T_[:,::-1]
    return (T_.reshape(-1,3)-[cen,Y0,0])*[S,S,S*ZS],np.tile([s,0,0.],(18,1)),np.tile(OSC,(18,1))
G={}
G['front']=junta(pieza(M['cabV'],M['cabJ'],cF),pieza(M['espV'],M['espJ'],cF,True),hoyo(EJES[0],cF),hoyo(EJES[1],cF),tapa(-.0708,cF,-1))
G['rear']=junta(pieza(M['colaV'],M['colaJ'],cR),hoyo(EJES[2],cR),tapa(-.1376,cR,1))
def rueda3(n,perf): # rueda de torno: perfil (radio, z hacia afuera)
    seg=22;R=.0346*S;cx,cy,rr=RU[n];p=[];u=[];zz=np.array(perf);an=np.arange(seg+1)/seg*2*np.pi
    p=np.array([[np.cos(a)*r,np.sin(a)*r,z] for r,z,_ in perf for a in an]);u=np.array([[cx+np.cos(a)*uu*rr,cy-np.sin(a)*uu*rr] for _,_,uu in perf for a in an])/A
    J=[]
    for i in range(len(perf)-1):
        for j in range(seg):
            a=i*(seg+1)+j;J+=[(a,a+seg+1,a+1),(a+1,a+seg+1,a+seg+2)]
    J=np.array(J);f=np.cross(p[J[:,1]]-p[J[:,0]],p[J[:,2]]-p[J[:,0]]);k=np.linalg.norm(f,axis=1)>1e-9;J=J[k];f=f[k]
    if (f[:,2].sum())<0:J=J[:,::-1];f=-f
    v=np.zeros_like(p);[np.add.at(v,J[:,q],f) for q in range(3)]
    v=v.reshape(len(perf),seg+1,3);v[:,0]=v[:,-1]=v[:,0]+v[:,-1];v[perf_c(perf)]=(0,0,1);v=v.reshape(-1,3);v/=np.linalg.norm(v,axis=1,keepdims=True)+1e-12
    return junta((p[J].reshape(-1,3),v[J].reshape(-1,3),u[J].reshape(-1,2)))
# versión de lejos: unas pocas caras con la misma imagen
px=lambda x,y:((x-991.5)/(E/2)+C[0],(227.5-y)/(E/2)+C[1])
def bloque(pts,z,cen):
    q=[px(*p) for p in pts];n=len(q);V=np.array([(x,y,z) for x,y in q]+[(x,y,-z) for x,y in q]);J=[]
    for i in range(1,n-1): J+=[(0,i,i+1),(n,n+i+1,n+i)]
    for i in range(n): j=(i+1)%n;J+=[(i,n+i,j),(j,n+i,n+j)]
    J=np.array(J);f=np.cross(V[J[:,1]]-V[J[:,0]],V[J[:,2]]-V[J[:,0]]);
    if ((V[J].mean(1)-V.mean(0))*f).sum()<0:J=J[:,::-1]
    return pieza(V,J,cen,libre=True)
def disco(x,cen,n):
    o=[];u=[];cx,cy,rr=RU[n]
    for s in(1,-1):
        for i in range(8):
            a,b=[(i+q)*np.pi/4+.39 for q in((0,1) if s>0 else (1,0))];o+=[(x,YE,s*.1052)]+[(x+np.cos(w)*.036,YE+np.sin(w)*.036,s*.1052) for w in(a,b)];u+=[(cx,cy)]+[(cx+np.cos(w)*rr,cy-np.sin(w)*rr) for w in(a,b)]
    return (np.array(o)-[cen,Y0,0])*[S,S,S*ZS],np.repeat([(0,0,1.),(0,0,-1.)],24,0),np.array(u)/A
G['frontL']=junta(bloque([(848,402),(848,36),(1888,36),(1915,110),(1945,240),(1947,388),(1915,402)],.1045,cF),bloque([(1145,38),(1160,10),(1495,10),(1518,38)],.066,cF),disco(EJES[0],cF,0),disco(EJES[1],cF,1))
G['rearL']=junta(bloque([(720,402),(190,402),(30,385),(36,100),(55,36),(720,36)],.1045,cR),bloque([(352,38),(368,10),(655,10),(676,38)],.066,cR),disco(EJES[2],cR,1))
perf_c=lambda q:[i for i,x in enumerate(q) if x[0]<1e-6]
R=.0346*S;zo=.0985*S*ZS;a=S*ZS
# z=0 es la cara de afuera del neumático
G['wheelF']=rueda3(0,[(0,.004*a,0),(.0085*S,.003*a,.235),(.0105*S,-.001*a,.29),(.0185*S,-.006*a,.50),(.0196*S,-.001*a,.555),(.0215*S,-.001*a,.61),(.031*S,0,.88),(R,-.006*a,.9),(R,-.028*a,.9),(.028*S,-.033*a,.85)])
G['wheelR']=rueda3(1,[(0,-.012*a,0),(.0075*S,-.0125*a,.21),(.009*S,-.017*a,.27),(.0165*S,-.021*a,.46),(.0185*S,-.002*a,.535),(.0215*S,0,.61),(.031*S,0,.88),(R,-.006*a,.9),(R,-.052*a,.9),(.028*S,-.056*a,.85)])
meta=dict(S=S,ZS=ZS,LF=LF,LR=LR,GAP=(.1366-.0718)*S/2,r=R,wy=(YE-Y0)*S,wz=zo,wF=[(EJES[0]-cF)*S,(EJES[1]-cF)*S],wR=[(EJES[2]-cR)*S],W=.2092*a,H=(.0979-Y0)*S)
print(json.dumps(meta,indent=0));json.dump(meta,open(O+'meta.json','w'))
np.savez(O+'piezas.npz',**{k+s:v for k,q in G.items() for s,v in zip('PNUJ',q)})
Image.fromarray(AT).save(O+'atlas.png');Image.fromarray(mk).save(O+'mascara.png')
for k,q in G.items(): print(k,len(q[0]),'vértices',len(q[3]),'triángulos',q[0].min(0).round(2),q[0].max(0).round(2))
