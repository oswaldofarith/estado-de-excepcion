# Qué es cada punto del dibujo y de qué color queda. La forma y el dibujo son los de Tripo; aquí la pintura queda pareja (Tripo le dejó
# pintados los reflejos del estudio) y solo conserva las líneas de las latas, y las franjas llevan el borde recto de la lámina.
# La carrocería sale en gris 222 y marcada en la máscara: el juego le pone el color (de fábrica, el gris carbón de la lámina).
import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from medidas import CAPO_L,CAPO_T,BALDE,BALDE_X,VENT,PARAB,LETRAS,XR,RR,dist,vidrio_z
NARANJA=(206,60,40);GRIS=222;FABRICA=(46,49,53);MASC={}
FARO=(.538,.7400,.106);PILOTO=(.750,.8395,.0455,.0510)  # el faro redondo (|z|, y, radio) y lo rojo de atrás (|z|, y, medio ancho, medio alto)
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
def en_parab(p): X,Y,Z=p[:,0],p[:,1],p[:,2];t=(Y-PARAB['y'][0])/(PARAB['y'][1]-PARAB['y'][0]);return (np.abs(X-(PARAB['x'][0]+(PARAB['x'][1]-PARAB['x'][0])*t))<.004)&(np.abs(Z)<=PARAB['z']+.001)&(t>-.02)&(t<1.02)&(p[:,3]>.6)
CAB=lambda X,Y,A:(X>-.345)&(X<.70)&(Y>.715)&(Y<1.735)&(A<np.where(Y>1.24,.672,.660))&~((Y>1.245)&(X>.70-(Y-1.245)*.33-.035))
def zonas(p,s,pi):  # 0 lo demás, 1 pintura, 2 naranja, 3 vidrio, 4 luces, 5 cromo y lata, 6 cabina
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);R,G,B=s.T;z=np.zeros(len(p),np.int8);ca=(pi==0)&CAB(X,Y,A)|(pi==3)&CAB(X,Y,A)&(NZ*np.sign(Z)<.3)
    vid=(dist(p[:,:2],VENT)>0)&(A>.655)&(A<vidrio_z(Y)+.012)&(NZ*np.sign(Z)>.5)|(X<-.33)&(X>-.43)&(A<.553)&(Y>1.362)&(Y<1.700)&(NX<-.5)|en_parab(p)
    luz=(X>1.78)&((np.hypot(A-FARO[0],Y-FARO[1])<.122)&(X>1.86)|(np.hypot(A-.742,Y-.808)<.042)|(A<.128)&(Y>.548)&(Y<.668)&(X>1.93))|(X<-1.90)&(A>.688)&(A<.820)&(Y>.703)&(Y<.972)
    nar=(R>G*1.55)&(R>B*1.35)&(v>62)&~luz&~vid&~ca
    arco=np.min([np.hypot(X-x,Y-y) for x,y in XR],0)<.50;arco&=(A<.845)&(NZ*np.sign(Z)<.35)&(NY<.5)&(Y<.89)
    tubo=(X<-.382)&(X>-1.72)&(Y>.865)&((A>.545)&(A<.765)|(Y>1.79))&~((NY>.9)&(Y<.90))|(A>.848)&(Y>1.10)&(Y<1.175)&(X<-.40)&(X>-1.92)
    k=np.nonzero(tubo&(pi!=2))[0];t=cKDTree(p[k,:3]);nar[k]=nar[k][t.query(p[k,:3],k=30,workers=-1)[1]].mean(1)>.42;nar|=tubo&(pi!=2)&(Y>1.135)&(A<.80)&(X<-.42)&~((X>-.615)&(np.abs(Z-.335)<.365)&(Y<1.37))  # los brillos pintados en los tubos también son tubo
    para=(X>1.94)&(Y>.372)&(Y<.512)|(X<-1.955)&(Y>.452)&(Y<.604);nar=(nar|para&(A>.215))&~arco&~((X>.85)&(X<1.80)&(A<.80)&(Y<.90));blanca=para&(A<=.215)
    esp=(A>.745)&(Y>1.24)&(X>.50)&(X<.70)
    lata=(A>.725)&(X<.13)&(X>-.09)&(Y>1.095)&(Y<1.165)&(v>70)|(A>.715)&(X<-.18)&(X>-.355)&(Y>.985)&(Y<1.185)&(v>62)|(A>.735)&(Y<.548)&(X<-.35)&(X>-.80)|(Y<.437)&(A>.72)&(X<.80)&(X>-.36)|esp
    rep=(X>-.605)&(X<-.375)&(np.abs(Z-.335)<.355)&(Y<1.365)&(Y>.79)&~((NY>.7)&(Y<.81))
    bajo=(Y<.445)|(A<.72)&(Y<.60)|(A<.86)&(Y<.56)&(X<-1.6);par=(X>1.80)&(A<.310)&(Y<.902)&(Y>.50)
    z[~(vid|luz|nar|lata|rep|bajo|par|ca|arco|blanca)&(pi!=2)]=1
    z[ca]=6;z[lata]=5;z[luz]=4;z[nar]=2;z[vid]=3;z[pi==2]=0;return z
def _media(p,v,k,na,nc,rng,vec):  # el tono de la vecindad de cada punto
    a=rng.choice(k,min(len(k),na),False);t=cKDTree(p[a,:3]);ce=a[:nc];me=np.median(v[a][t.query(p[ce,:3],k=vec,workers=-1)[1]],1);e,i=cKDTree(p[ce,:3]).query(p[k,:3],k=4,workers=-1);w=1/(e+.01);return (me[i]*w).sum(1)/w.sum(1)
def pinta(p,s,pi,vistas):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);rue=pi==2;gr=s.mean(1,keepdims=True);g=np.full(len(p),.14,np.float32);z=zonas(p,s,pi);rng=np.random.default_rng(1);r=np.ones(len(p),np.float32)
    # las franjas: distancia al borde de cada una
    capL=(A>.28)&(A<.72)&(X>.90)&(X<1.96)&(Y>.915)&(np.abs(NZ)>.45)&~rue;capT=(NY>.75)&(X>.97)&(X<1.96)&(Y>1.03)&(A<.56);bal=(A>.80)&(X<BALDE_X[1]+.012)&(X>BALDE_X[0]-.012)&(Y>.82)&(Y<.95)&(NZ*np.sign(Z)>.3)
    pas=capL&(X>.995)&(X<1.078)&(Y<1.002)  # el pasador del capó
    d=np.full(len(p),-9.,np.float32);k=np.nonzero(capL&~pas)[0];d[k]=dist(p[k,:2],CAPO_L);k=np.nonzero(capT)[0];d[k]=np.maximum(d[k],dist(p[k][:,[0,2]],CAPO_T))
    k=np.nonzero(bal)[0];d[k]=np.max([np.minimum((b-a)/2-np.abs(Y[k]-(a+b)/2),np.minimum(X[k]-BALDE_X[0],BALDE_X[1]-X[k])) for a,b in BALDE],0)
    pint=(capL|capT|bal)&np.isin(z,(1,2));z[pint]=1
    # la pintura: cuánto se aparta cada punto del tono de su vecindad; de ahí salen las líneas de las latas
    for q,(na,nc,vec) in((1,(260000,26000,70)),(2,(120000,14000,50))):
        roja=(s[:,0]>s[:,1]*1.35);k=np.nonzero((z==q)&~(pint&roja))[0];me=_media(p,v,k,na,nc,rng,vec)
        if q==1: ne=(me<23)&~((Y[k]>1.15)&(A[k]>.60)&(X[k]>-.45));z[k[ne]]=0;r[k]=np.clip((v[k]+4)/(me+4),.12,1.10)
        else: r[k]=np.clip(v[k]/np.maximum(me,40),.35,1.06)
    r=np.where((r>.84)&(r<1.05),1,np.where(r<=.84,r/.84,r))
    r[pint&(np.abs(d)<.014)&(r>.55)]=1;r[(d>.0)&pint]=1
    for q,s_ in(('trompa',1),('compuerta',-1),('marca',-1)): a,y0,y1=LETRAS[q];m=(X*s_>1.93)&(A<a)&(Y>y0)&(Y<y1)&(NX*s_>.5);z[m]=1;r[m]=1
    # lo que no es pintura
    q=gr*.8+s*.2;o=lin(np.minimum(np.where(q>60,60+(q-60)*.45,q),110));g[:]=np.where(Y<.60,.08,.16)
    k=(z==0)&((Y<.90)&(A>.45)&(np.min([np.hypot(X-x,Y-y) for x,y in XR],0)<.52));o[k]=lin(np.clip(gr[k]*.5,8,34));g[k]=.05
    k=z==6;q=(gr[k]*.75+s[k]*.25);q[q[:,0]>1.4*q[:,2]]=30;o[k]=lin(np.clip(q*.85,10,84));g[k]=.10
    k=z==5;q=gr[k]*.85+s[k]*.15;roj=(s[k][:,0]>s[k][:,1]*1.5);q[roj]=gr[k][roj]*1.2;o[k]=lin(np.clip(q*1.05,20,214));g[k]=np.where(Y[k]<.55,.35,.65)
    k=z==1;o[k]=lin(GRIS)*np.power(r[k],2.0)[:,None];g[k]=.75
    k=z==2;o[k]=np.where(((X[k]<-.05)&(X[k]>-.23)&(Y[k]<.86)&(Y[k]>.66)&(A[k]>.71))[:,None],lin((128,38,30)),lin(NARANJA))*np.power(r[k],2.2)[:,None];g[k]=.62
    k=z==4;o[k]=lin(np.clip(s[k]*1.06,0,250));g[k]=.8
    # vidrios: los que Tripo pintó con lo que se ve adentro, y el parabrisas con lo que de verdad hay detrás
    k=np.nonzero(z==3)[0];q=s[k]*.4+gr[k]*.6;q=np.clip((q-10)*1.35+14,14,150)*np.array([.93,1.0,1.06])
    for pb,im,sg in((en_parab(p[k]),vistas[0],1),(X[k]<-.3,vistas[1],-1)): im,esc,cy=im;H,W=im.shape[:2];kk=k[pb];q[pb]=im[(H/2-(Y[kk]-cy)*esc).astype(int).clip(0,H-1),(W/2-Z[kk]*esc*sg).astype(int).clip(0,W-1)]
    o[k]=lin(q);g[k]=1
    # llantas: sin la luz de arriba pintada, que al girar daría vueltas con ellas
    k=np.nonzero(rue)[0];ra=np.hypot(X[k]-XR[0][0],Y[k]-XR[0][1]);me=_media(p,v,k,len(k),12000,rng,90);go=ra>RR*.665;q=np.where(go,31*np.clip(v[k]/np.maximum(me,8),.45,1.5),np.clip(gr[k,0]*1.08,6,188))[:,None]*np.array([1,1,1.01]);o[k]=lin(np.clip(q,3,235));g[k]=np.where(go,.05,.6)
    m=((z==1)&~rue).astype(np.float32);f=np.clip(d/.0030+.5,0,1)*pint;o=o*(1-f[:,None])+lin(NARANJA)*f[:,None];g=g*(1-f)+.62*f;m*=1-f;MASC['m']=m
    return o.astype(np.float32),g.astype(np.float32)
def cabina(P,N,UV,F,T,giro,esc=500):  # lo que se ve por el parabrisas (que en el modelo es un hueco) y por la ventana de atrás: se dibuja una vez y se aclara como el vidrio de la lámina
    from ras import dibuja
    C=P[F].mean(1);k=(C[:,0]<.52)&(C[:,0]>(-.40 if giro==0 else -.325));cy=1.54;im=np.asarray(dibuja(P,N,UV,F[k],T,giro,0,700,260,esc,(0,cy,0),False,ss=1)).astype(np.float32);H,W=im.shape[:2]
    im=gaussian_filter(im,(1.1,1.1,0));e=im.mean(2,keepdims=True);e=np.clip(e,0,120);y,x=np.mgrid[:H,:W];luz=np.clip(1-np.abs((x*.55+y-260)/70),0,1)+.7*np.clip(1-np.abs((x*.55+y-400)/34),0,1)  # dos reflejos en diagonal
    e=np.where(im.mean(2,keepdims=True)>200,92,e*.62+12);return (e+luz[...,None]*13)*np.array([.92,1.0,1.07],np.float32),esc,cy
# lo que alumbra en los faros y los pilotos, como manchas limpias sobre el lente (|z|, y)
_t=np.arange(20)*2*np.pi/20
LENTES=dict(head=[np.c_[FARO[0]+.094*np.cos(_t),FARO[1]+.094*np.sin(_t)]],tail=[np.array([(PILOTO[0]+a*PILOTO[2],PILOTO[1]+b*PILOTO[3]) for a,b in((-1,-1),(1,-1),(1,1),(-1,1))])])
def lente(B,k,paso=.024,alto=.004):  # recorta cada mancha y la acuesta sobre la carrocería, mirando desde adelante (o desde atrás)
    from scipy.spatial import Delaunay
    d=1 if k=='head' else -1;P=B[...,:3];c=P.mean(1);out=[]
    for pol in LENTES[k]:
        q=np.roll(pol,-1,0);bor=np.concatenate([a+(b-a)*np.linspace(0,1,max(1,int(np.ceil(np.hypot(*(b-a))/paso-.3))),endpoint=False)[:,None] for a,b in zip(pol,q)])
        g=np.stack(np.meshgrid(*[np.arange(pol[:,i].min(),pol[:,i].max(),paso) for i in(0,1)]),-1).reshape(-1,2);lj=np.hypot(*(g[:,None]-bor[None]).transpose(2,0,1)).min(1)
        g=np.concatenate([bor,g[(dist(g,pol)>0)&(lj>paso*.55)]]);t=Delaunay(g).simplices;m=g[t].mean(1);t=t[dist(m,pol)>0]
        for s in(1,-1):
            T=P[(d*c[:,0]>1.8)&(s*c[:,2]>.35)&(c[:,1]>.55)&(c[:,1]<1.05)];A=T[:,0][:,[2,1]];u=T[:,1][:,[2,1]]-A;v=T[:,2][:,[2,1]]-A;D=u[:,0]*v[:,1]-u[:,1]*v[:,0];D[abs(D)<1e-12]=1e-12
            w=g[:,None]*[s,1]-A[None];a=(w[...,0]*v[:,1]-w[...,1]*v[:,0])/D;b=(u[:,0]*w[...,1]-u[:,1]*w[...,0])/D;x=T[:,0,0]+a*(T[:,1,0]-T[:,0,0])+b*(T[:,2,0]-T[:,0,0]);x=np.where((a>=-1e-6)&(b>=-1e-6)&(a+b<=1+1e-6),x*d,-9).max(1)
            assert (x>1.5).all(),(k,s,'la mancha se sale de la carrocería')
            p=np.c_[(x+alto)*d,g[:,1],g[:,0]*s];r=p[t];n=np.cross(r[:,1]-r[:,0],r[:,2]-r[:,0]);f=n[:,0]*d<0;r[f]=r[f][:,::-1];n[f]*=-1;n/=np.linalg.norm(n,axis=1,keepdims=True);o=np.zeros((len(r),3,8));o[...,:3]=r;o[...,3:6]=n[:,None];out.append(o)
    return np.concatenate(out)
