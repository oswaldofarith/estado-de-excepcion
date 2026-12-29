# Qué es cada punto del dibujo y de qué color queda. La forma y el dibujo son los de Tripo; aquí la pintura blanca y la azul quedan parejas
# (Tripo les dejó pintados los brillos del estudio) y solo conservan las líneas de las latas, las franjas llevan el borde recto de la hoja
# y los plásticos negros quedan sin el tinte azul.
import numpy as np
from scipy.spatial import cKDTree
from franjas import FRANJAS,dist,_p
BLANCO=(232,234,236);AZUL=(30,74,152)
VENT=[_p([(568,545),(1270,528),(1305,103),(825,110),(505,345)]),np.array([(0,1.345),(-.515,1.351),(-.645,1.437),(-.645,1.731),(-.006,1.731)])]
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
def zonas(p,s):  # 0 lo demás, 1 blanco, 2 azul, 3 vidrio, 4 luces y cromo, 5 barra de luces, 6 placa
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);sat=(v-s.min(1))/(v+1);R,G,B=s.T;z=np.zeros(len(p),np.int8)
    balde=(X>-2.42)&(X<-.98)&(A<.735)&(Y<1.335);frente=(X>2.18)&(Y<1.162)&(Y>.74)|(X>2.30)&(Y<.78);cola=(X<-2.16)&(A>.725)&(Y<1.262)&(Y>.80)&((X<-2.40)|(Y>1.17));alto=(Y>1.893)&(X>-.12)&(X<.30)|(Y>1.885)&(X<-.55)&(X>-.85)&(A<.09);bajo=Y<.425
    vid=np.zeros(len(p),bool)
    for V in VENT: vid|=(A>.55)&(A<.95)&(NZ*np.sign(Z)>.2)&(dist(p[:,:2],V)>0)
    vid&=~((X>.84)&(A>.868));vid|=(X>.70)&(X<1.46)&(A<.80)&(Y>1.335)&(Y<1.765)&(NX>.2)&(NY>.15)&(v>38);vid|=(X<-.80)&(X>-1.02)&(A<.66)&(Y>1.41)&(Y<1.785)&(NX<-.3)
    red=(R>G*1.7)&(v>70);blan=(v>105)&(sat<.24);azul=(B>R*1.28)&(B-R>24)&(v>55)
    # nada blanco en la barra del balde, el parachoques de atrás ni las molduras negras, aunque tengan un brillo pintado; y lo blanco va en manchas, no en rayitas
    negro=(X<-.905)&(Y>1.362)&((A>.60)|(Y>1.83)|(X<-1.0))|(X<-1.8)&(Y<.655-(X+1.85)*.25)|(X<-2.40)&(Y<.772);ok=~(balde|cola|alto|bajo|vid|red|negro)
    k=np.nonzero(ok)[0];a=np.random.default_rng(2).choice(k,min(len(k),300000),False);t=cKDTree(p[a,:3]);ce=a[:40000];cl=np.mean((v[a]>150)[t.query(p[ce,:3],k=25,workers=-1)[1]],1);blan[k]&=(cl[cKDTree(p[ce,:3]).query(p[k,:3],workers=-1)[1]]>.4)|(v[k]>175)
    z[ok&blan&~frente]=1;z[ok&frente&(v>135)&(sat<.15)&((A>.955)|(X<2.32)|(A<.76)&(A>.615)&(Y<1.062)&(Y>.76))]=1
    z[ok&azul&(X>1.1)&(Y>1.13)&(A<.99)]=2
    z[vid]=3;z[(cola|frente)&(z==0)&((v>105)|(sat>.4)&(v>60))]=4;z[(Y>1.70)&(X<-.80)&red]=4;z[alto&(Y<1.99)&(v>75)]=5;z[alto&(Y>=1.99)&(v>95)]=4
    esp=(X>.84)&(X<1.12)&(A>.868)&(Y>1.28)&(Y<1.53);z[esp&(NX<-.55)&(v>70)]=3
    z[(A<.225)&(np.abs(X)>2.3)&(Y>.53)&(Y<.735)&(R>B*1.6)&(v>90)]=6
    return z
def pinta(p,s,pi,XR,RR):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);z=zonas(p,s);v=s.max(1);rue=pi==2;gr=s.mean(1,keepdims=True);g=np.full(len(p),.14,np.float32)
    # plásticos, tubos, balde y bajos: el mismo dibujo, casi sin color propio
    q=s*.22+gr*.78;ba=((X>-2.42)&(X<-.95)&(A<.735)&(Y<1.345)|(X<-.905)&(Y>1.362)|(X<-2.0)&(Y<.79))&(z!=3)&(z!=4);q=np.where(ba[:,None],np.minimum(q,22+(q-22)*.35),q);o=lin(np.where(q>70,70+(q-70)*.55,q));g[:]=np.where((Y>1.3)|(X>2.2)|(X<-2.35),.30,.16)
    # las franjas de los costados
    lado=(A>.80)&(np.abs(NZ)>.3)&(X>-.80)&(X<1.52)&(Y>.44)&(Y<np.where(X>1.2,1.182+(1.68-X)*.037,1.19))&~rue
    d=np.full(len(p),-9.,np.float32);k=np.nonzero(lado)[0];d[k]=np.maximum(dist(p[k,:2],FRANJAS[0]),dist(p[k,:2],FRANJAS[1]))
    R,G,B=s.T;pint=lado&((z==1)|(B>R*1.28)&(B-R>24)&(v>48)|(np.abs(d)<.016)&(v>62));azul0=(B>R*1.28)&(B-R>24)
    toma=lado&(X>1.12)&(X<1.236)&(Y>.765)&(dist(p[:,:2],np.array([(1.236,.765),(1.236,1.20),(1.12,1.20),(1.122,.86)]))>0)&(v<85);pint&=~toma
    # cuánto se aparta cada punto del tono de su vecindad: de ahí salen las líneas de las latas
    r=np.ones(len(p),np.float32);rng=np.random.default_rng(1)
    for m in((z==1)&~azul0&~rue|pint&~azul0&(v>105),((z==2)|pint&azul0)&~rue):
        k=np.nonzero(m)[0];a=rng.choice(k,min(len(k),200000),False);t=cKDTree(p[a,:3]);ce=a[:20000];me=np.median(v[a][t.query(p[ce,:3],k=60,workers=-1)[1]],1);e,i=cKDTree(p[ce,:3]).query(p[k,:3],k=4,workers=-1);w=1/(e+.01);me=(me[i]*w).sum(1)/w.sum(1);r[k]=np.clip(v[k]/np.maximum(me,40),.2,1.04)
    r=np.where(r>.93,1,r/.93);r[pint&(np.abs(d)<.012)]=1
    bl,az=lin(BLANCO),lin(AZUL);t=np.power(r,2.2)[:,None]
    k=z==1;o[k]=bl*t[k];g[k]=.75;k=z==2;o[k]=az*t[k];g[k]=.75
    f=np.clip(d/.0032+.5,0,1)[:,None];k=pint;o[k]=(bl*(1-f[k])+az*f[k])*t[k];g[k]=.75
    # el filo de abajo de las puertas se va a la sombra parejo, sin manchas
    k=(A>.80)&(X>-.86)&(X<1.24)&(Y>.424)&(Y<.462)&~rue&(np.abs(NZ)>.2);h=np.clip((Y[k]-.428)/.03,0,1)[:,None];h=h*h*(3-2*h);o[k]=bl*(.02+.98*h);g[k]=.5
    k=z==3;q=s[k]*.5+gr[k]*.5;o[k]=lin(np.clip(q*.72,18,120));g[k]=1
    k=z==4;o[k]=lin(np.clip(s[k]*1.03,0,250));g[k]=.75
    k=z==5;q=np.clip(gr[k]*.90,0,228);o[k]=lin(q*np.array([.985,1,1.015]));g[k]=.9
    # llantas: Tripo les dejó la luz de arriba pintada, y al girar daría vueltas con ellas
    k=np.nonzero(rue)[0];ra=np.hypot(X[k]-XR[0][0],Y[k]-XR[0][1]);t_=cKDTree(p[k,:3]);ce=k[rng.choice(len(k),min(len(k),12000),False)];me=np.median(v[k][t_.query(p[ce,:3],k=90,workers=-1)[1]],1);e,i=cKDTree(p[ce,:3]).query(p[k,:3],k=4,workers=-1);w=1/(e+.01);me=(me[i]*w).sum(1)/w.sum(1)
    go=ra>RR*.69;q=np.where(go,29*np.clip(v[k]/np.maximum(me,8),.45,1.5),np.clip(gr[k,0]*1.05,6,150))[:,None]*np.array([1,1,1.02]);nar=~go&(R[k]>B[k]*1.35)&(v[k]>60);q[nar]=s[k][nar]*1.25
    o[k]=lin(np.clip(q,3,235));g[k]=np.where(go,.05,.5)
    return o.astype(np.float32),g
def faros(C):  # triángulos de la barra que alumbran, a cada lado: rojo a la izquierda, azul a la derecha
    X,Y,Z=C.T;b=(Y>1.925)&(Y<1.982)&(X>-.12)&(X<.27)&(np.abs(Z)<.66);return dict(luzR=b&(Z<-.115),luzB=b&(Z>.115))
# lo que alumbra en los faros y los focos, como manchas limpias sobre el lente (|z|, y): la tira de arriba y los dos proyectores; atrás, el contorno rojo
_a=lambda V:np.array([((a-700)/600,1.08+(650-b)/600) for a,b in V])
LENTES=dict(head=[np.array([(.628,1.103),(.628,1.127),(.885,1.127),(.885,1.103)]),np.array([(.868,.870),(.775,.870),(.793,.963),(.832,.963)]),np.array([(.846,1.012),(.804,1.012),(.824,1.079),(.866,1.079)])],
 tail=[_a([(1148,566),(1222,566),(1227,600),(1215,650),(1222,720),(1210,755),(1190,769),(1148,769),(1148,750),(1180,748),(1200,730),(1200,690),(1192,640),(1205,600),(1195,582),(1148,581)])])
def lente(B,k,paso=.018,alto=.009):  # recorta cada mancha y la acuesta sobre la carrocería, mirando desde adelante (o desde atrás)
    from scipy.spatial import Delaunay
    d=1 if k=='head' else -1;P=B[...,:3];c=P.mean(1);out=[]
    for pol in LENTES[k]:
        q=np.roll(pol,-1,0);bor=np.concatenate([a+(b-a)*np.linspace(0,1,max(1,int(np.ceil(np.hypot(*(b-a))/paso))),endpoint=False)[:,None] for a,b in zip(pol,q)])
        g=np.stack(np.meshgrid(*[np.arange(pol[:,i].min(),pol[:,i].max(),paso) for i in(0,1)]),-1).reshape(-1,2);lj=np.hypot(*(g[:,None]-bor[None]).transpose(2,0,1)).min(1)
        g=np.concatenate([bor,g[(dist(g,pol)>0)&(lj>paso*.55)]]);t=Delaunay(g).simplices;m=g[t].mean(1);t=t[dist(m,pol)>0]
        for s in(1,-1):
            T=P[(d*c[:,0]>1.9)&(s*c[:,2]>.4)&(c[:,1]>.7)&(c[:,1]<1.35)];A=T[:,0][:,[2,1]];u=T[:,1][:,[2,1]]-A;v=T[:,2][:,[2,1]]-A;D=u[:,0]*v[:,1]-u[:,1]*v[:,0];D[abs(D)<1e-12]=1e-12
            w=g[:,None]*[s,1]-A[None];a=(w[...,0]*v[:,1]-w[...,1]*v[:,0])/D;b=(u[:,0]*w[...,1]-u[:,1]*w[...,0])/D;x=T[:,0,0]+a*(T[:,1,0]-T[:,0,0])+b*(T[:,2,0]-T[:,0,0]);x=np.where((a>=-1e-6)&(b>=-1e-6)&(a+b<=1+1e-6),x*d,-9).max(1)
            assert (x>1.5).all(),(k,s,'la mancha se sale de la carrocería')
            p=np.c_[(x+alto)*d,g[:,1],g[:,0]*s];r=p[t];n=np.cross(r[:,1]-r[:,0],r[:,2]-r[:,0]);f=n[:,0]*d<0;r[f]=r[f][:,::-1];n[f]*=-1;n/=np.linalg.norm(n,axis=1,keepdims=True);o=np.zeros((len(r),3,8));o[...,:3]=r;o[...,3:6]=n[:,None];out.append(o)
    return np.concatenate(out)
