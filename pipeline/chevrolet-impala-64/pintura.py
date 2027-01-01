# Qué es cada punto del dibujo y de qué color queda. La forma y el dibujo son los de Tripo; el modelo se pidió en azul fuerte, que no
# tiene nada más en el carro, así que la pintura se reconoce por el color. Sale en gris 222, sin los reflejos pintados del estudio y con
# las líneas de las latas, y marcada en la máscara: el juego le pone el color.
import numpy as np
from scipy.spatial import cKDTree
from medidas import *
GRIS=222;FABRICA=(120,150,142);MASC={}
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
def vota(p,m,k,vec=120,r=.02):  # la mayoría de los vecinos manda: bordes limpios (por partes, para que quepa en la memoria)
    t=cKDTree(p[k,:3]);v=np.append(m[k],False);o=[]
    for a in range(0,len(k),300000): d,i=t.query(p[k[a:a+300000],:3],k=min(vec,len(k)),workers=-1,distance_upper_bound=r);o.append(v[i].sum(1)/(i<len(k)).sum(1)>.5)
    m[k]=np.concatenate(o)
def suave(d,a=.0012): return np.clip(d/a*.5+.5,0,1)[:,None]   # borde de línea, con una pizca de suavizado
def cerca(p,L,cierra=True):  # distancia a una línea
    return np.min([np.hypot(*(p-a-np.clip(((p-a)@(b-a))/((b-a)@(b-a)+1e-15),0,1)[:,None]*(b-a)).T) for a,b in zip(L,np.roll(L,-1,0) if cierra else L[1:])],0)
def frente(X,NX): return (X>2.3)&(NX>.02)
def atras(X,NX): return (X<-2.38)&(NX<-.02)
def luces(AY): return np.min([np.hypot(*(AY-c).T) for c in LUCES],0)
def hueco(AY): u=luces(AY);return (u>=RLU)&(u<RLU+.034)&(AY[:,1]>.606)&(AY[:,1]<.768)
def parejo(p,g,V,q):  # el contorno de un vidrio visto de frente, los dos lados promediados y sin dientes: distancia con signo (adentro > 0)
    from scipy.ndimage import gaussian_filter as G,distance_transform_edt as E
    a,y=np.abs(p[:,2]),p[:,1];h=.002;i=((a/h).astype(int)+40,((y-.9)/h).astype(int).clip(0,299));S=(600,300);T=np.zeros(S);U=np.zeros(S);np.add.at(T,(i[0][V],i[1][V]),1);np.add.at(U,(i[0][V&g],i[1][V&g]),1)
    for M in(T,U): M[:40]=M[40:80][::-1]
    w=G(U,(13,5))/(G(T,(13,5))+1e-9);D=(w>.5)&(G(T,(13,5))>1e-4);d=(E(D)-E(~D))*h;return G(d,1)[i[0][q],i[1][q]]
def zonas(p,s,pi):  # 0 lo que no es pintura, 1 pintura, 3 vidrio, 2 llantas
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);R,G,B=s.T;z=np.zeros(len(p),np.int8);AY=np.c_[A,Y];XY=p[:,:2]
    di=B-np.maximum(R,G);m=(di/(v+12)>.24)&(di>17);m[Y<ZOCALO]=0
    vid=(A>piel_z(Y)-.07)&(A<piel_z(Y)+.05)&(np.max([dist(XY,q) for q in VIDRIOS],0)>.002);m[vid]=0
    par=(NX>.12)&(X>.56)&(X<1.34)&(Y>1.02)&(A<.86)&(di<30);lun=(X<-1.0)&(X>-1.56)&(NX<-.05)&(Y>1.02)&(A<.80)&(di<30);m[par|lun]=0
    for q in(np.nonzero((pi<2))[0],np.nonzero(pi==3)[0]):
        if len(q): vota(p,m,q,40,.0085)   # las molduras tienen dos centímetros: la mayoría se cuenta de muy cerca
    f,a=frente(X,NX)&(X>2.44),atras(X,NX);m[f&(dist(AY,MARCO)>0)]=0;m[a&(luces(AY)<RLU)]=0
    m[a&(Y>.553)&(Y<.606)&(A<.90)]=0                                                          # el hueco entre la defensa y el panel
    m[a&hueco(AY)]=1;m[(np.abs(NZ)>.2)&(Y>1.366)&(X>-.46)&(X<.50)&(A>.5)&(pi!=2)]=1                              # alrededor de las luces y encima del marco de las puertas, pintura
    gl=(par|lun)&(v<100)&~m;q=np.nonzero((par|lun)&~m)[0];vota(p,gl,q,90,.016)                     # el parabrisas y el vidrio de atrás, con el borde parejo
    z[m]=1;z[(vid&(v<100)&~m)|gl]=3;z[pi==2]=2;return z
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);gr=s.mean(1,keepdims=True);g=np.full(len(p),.10,np.float32);z=zonas(p,s,pi);r=np.ones(len(p),np.float32);AY=np.c_[A,Y];at0=atras(X,NX)
    # la pintura: solo lo que es una raya oscura y angosta respecto de lo claro que tiene al lado (las juntas de las latas); los brillos pintados del estudio se van
    k=np.nonzero(z==1)[0];nr=np.random.default_rng(1);a=k if len(k)<500000 else nr.choice(k,500000,False);t=cKDTree(p[a,:3]);c=nr.choice(k,min(len(k),130000),False);d,i=t.query(p[c,:3],k=90,workers=-1,distance_upper_bound=.017);w=np.where(i<len(a),v[a][i.clip(0,len(a)-1)],np.nan);w[:,0]=v[c];cl=np.nanpercentile(w,80,axis=1);e,i=cKDTree(p[c,:3]).query(p[k,:3],k=3,workers=-1);w=1/(e+.002);q=(cl[i]*w).sum(1)/w.sum(1);r[k]=np.clip((v[k]+4)/(q+4),.15,1);r=np.where(r>.60,1,r/.60);r[at0&hueco(AY)]=1
    # lo demás queda como lo dibujó Tripo, en gris: el cromo claro se aclara un poco más y brilla, lo oscuro se hunde
    f,at=frente(X,NX)&(pi!=2),atras(X,NX)&(pi!=2);q=gr*np.array([.985,1,1.015]);m=gr[:,0];lim=at&(Y>.553)&(Y<.606)&(z!=1);m=np.where(lim,np.where(Y>.599,26,168+30*np.clip(NY,0,1)),m)   # el lomo de la defensa, con su rendija arriba
    brillo=(f&(dist(AY,MARCO)>0)&(farol(AY)>0)&(reja(AY)<0));m=np.where(brillo,np.where(Y>.60,200,np.maximum(m,150)),m)   # el marco de la parrilla, parejo
    m=np.interp(m,[0,30,60,95,130,175,215,255],[2,10,30,92,158,200,226,236]);o=lin(q/np.maximum(gr,1)*m[:,None]);g[:]=np.interp(m,[60,120],[.12,.95])
    k=np.nonzero((z==0)&(pi!=2)&(m<150)&(Y>.45))[0];d=cKDTree(p[z==1][:,:3]).query(p[k,:3],distance_upper_bound=.006,workers=-1)[0];k=k[np.isfinite(d)];b=(z==0)&(pi!=2)&(m>=170)   # la sombrita entre la moldura y la lata se vuelve moldura
    d=cKDTree(p[b][:,:3]).query(p[k,:3],distance_upper_bound=.013,workers=-1)[0];k=k[np.isfinite(d)];o[k]=lin(196);g[k]=.95
    k=z==1;o[k]=lin(GRIS)*np.power(r[k],1.7)[:,None];g[k]=.78
    for V,y0 in(((X>.44)&(X<1.34)&(NX>.05)&(pi!=2)&(A<.90),1.075),((X<-.93)&(X>-1.6)&(NX<-.03)&(pi!=2)&(A<.90)&(Y>1.0),1.07)):   # los dos vidrios con su moldura pareja alrededor
        k=np.nonzero(V&(Y>y0))[0];d=parejo(p,z==3,V,k);z[k[d>0]]=3;b=k[(d<=0)&(d>-.016)];z[b]=0;o[b]=lin(206);g[b]=.95;b=k[(d<=-.016)&(z[k]==3)];z[b]=0;o[b]=lin(30)
    k=np.nonzero((z!=1)&(z!=3)&(pi!=2)&(X>.36)&(X<.82)&(Y>1.315)&(A<.64)&(NY>-.3))[0];z[k]=0;o[k]=lin(206);g[k]=.95
    k=np.nonzero((z!=1)&(pi!=2)&(X>.45)&(X<.70)&((Y>1.431)|(Y>1.415)&(NY<.5))&(A<.56))[0];z[k]=0;o[k]=lin(206);g[k]=.95   # y el filo de arriba
    k=z==3;q=gr[k]*np.array([.97,1.0,1.02]);o[k]=lin(np.clip((q-18)*.42+6,8,52));g[k]=1
    def pon(k,c,gl,a=1.): a=np.broadcast_to(np.asarray(a,float).reshape(-1,1),(len(k),1));o[k]=o[k]*(1-a)+lin(c)*a;g[k]=g[k]*(1-a[:,0])+gl*a[:,0]
    k=np.nonzero((pi!=2)&(NY>.35)&(A<.008)&(((X>1.38)&(X<2.452))|((X<-1.67)&(X>-2.55))))[0];z[k]=0;pon(k,(212,214,218),.95)   # la moldura del capó y la del maletero
    # la parrilla: varillas acostadas, cada tercera más ancha, y los parales
    k=np.nonzero(f&(z!=1)&(X>2.4)&(reja(AY)>-.001))[0];q=AY[k];pon(k,(9,9,10),.05);y=(q[:,1]-.5855)/.0158;n=np.round(y);l=suave(np.where(n%2==0,.0036,.0024)-np.abs(y-n)*.0158);pon(k,(188,190,194),.9,l)
    l=suave(.0040-np.min([np.abs(q[:,0]-b) for b in BARRAS],0))*(q[:,0]<.49)[:,None];pon(k,(150,152,156),.9,l);pon(k,(20,20,21),.1,suave(.004-reja(q)))
    # los faros: aro cromado, canal oscuro y el vidrio estriado
    for c in FAROS:
        k=np.nonzero(f&(X>2.4)&(np.hypot(*(AY-c).T)<RFA))[0];q=AY[k]-c;e=np.hypot(*q.T);pon(k,(205,207,211),1);pon(k,(70,72,75),.8,suave(.0022-np.abs(e-.0805)));pon(k,(150,153,158),1,suave(.0785-e));pon(k,(34,35,38),.6,suave(.0735-e))
        h=suave(.0700-e);b=176+22*(np.abs((q[:,0]/.011)%1-.5)*2)-26*np.exp(-(e/.020)**2)+14*(q[:,1]>0);pon(k,np.clip(b[:,None]*np.array([.985,1,1.02]),0,235),1,h)
    k=np.nonzero(f&(X>2.3)&(dist(AY,CUARTO)>-.006))[0];d=dist(AY[k],CUARTO);pon(k,(40,40,42),.3);pon(k,(196,186,170),1,suave(d)*(.82+.18*np.abs((AY[k][:,0]/.012)%1-.5)[:,None]*2))
    # las seis luces de atrás: aro cromado, rojo, otro aro y el centro; la del medio es la de retro
    for i,c in enumerate(LUCES):
        k=np.nonzero(at&(np.hypot(*(AY-c).T)<RLU))[0];q=AY[k]-c;e=np.hypot(*q.T);pon(k,(206,208,211),1);pon(k,(34,10,11),.6,suave(.0585-e));pon(k,(150,16,20),1,suave(.0565-e));pon(k,(196,26,30),1,suave(.006-np.abs(e-.047)));pon(k,(200,202,206),1,suave(.0375-e));pon(k,(206,208,210) if i==1 else (188,20,26),1,suave(.0335-e));pon(k,(232,234,236) if i==1 else (224,44,46),1,suave(.017-np.hypot(q[:,0],q[:,1]-.006),.02)*.6)
    # la rueda: tapacubos cromado con sus ranuras, aro, caucho y la banda blanca
    k=np.nonzero(pi==2)[0];x,y,zz=X[k],Y[k],Z[k]+CZ;e=np.hypot(x,y);a=np.arctan2(y,x);ca=zz>.84
    c=np.interp(e,[0,.037,.039,.046,.0475,.0585,.060,.063,.0695,.072,.075,.104,.106,.109,.111,.138,.1495,.152,.1745,.177,.1865,.188,.2],[176,182,150,40,188,196,120,22,26,150,205,190,150,150,196,214,150,120,120,205,196,20,26])
    t=(a/(2*np.pi/RANURAS))%1;t=np.minimum(t,1-t)*2*np.pi/RANURAS*e;c=np.where((e>.1525)&(e<.1740),np.interp(t,[.0035,.0050],[176,9]),c);c=c*np.where((e>.075)&(e<.145),1+.07*np.sin(a*2+.6),1)
    b=np.interp(e,[.2235,.2250,.2465,.2480],[0,1,1,0]);gom=np.interp(e,[.19,.2235,.248,.262,.30,.33],[22,27,29,25,27,22]);c=np.where(e>.1885,gom*(1-b)+222*b,c);c=np.where(ca,c,22)
    st=(zz>.755)&(zz<.835)&(e>.336);c=np.where(st&(np.min([np.abs(zz-q) for q in(.772,.795,.818)],0)<.0035),9,c)
    o[k]=lin(np.clip(c,3,226)[:,None]*np.array([1,1.0,1.01]));g[k]=np.where(ca&(e<.1885),np.where(c>100,.95,.3),np.where(ca&(b>.5),.2,.06))
    MASC['m']=(z==1).astype(np.float32);return o.astype(np.float32),g.astype(np.float32)
def lente(B,k,paso=.024,alto=.004):  # lo que alumbra: recorta cada mancha y la acuesta sobre la carrocería, mirando desde adelante (o desde atrás)
    from scipy.spatial import Delaunay
    d=1 if k=='head' else -1;P=B[...,:3];c=P.mean(1);out=[]
    for x0,pol in LENTES[k]:
        medio=pol[:,0].min()<0;q=np.roll(pol,-1,0);bor=np.concatenate([a+(b-a)*np.linspace(0,1,max(1,int(np.ceil(np.hypot(*(b-a))/paso-.3))),endpoint=False)[:,None] for a,b in zip(pol,q)])
        g=np.stack(np.meshgrid(*[np.arange(pol[:,i].min(),pol[:,i].max(),paso) for i in(0,1)]),-1).reshape(-1,2);lj=np.hypot(*(g[:,None]-bor[None]).transpose(2,0,1)).min(1)
        g=np.concatenate([bor,g[(dist(g,pol)>0)&(lj>paso*.55)]]);t=Delaunay(g).simplices;m=g[t].mean(1);t=t[dist(m,pol)>0]
        for s in((1,) if medio else (1,-1)):
            T=P[(d*c[:,0]>x0)&(c[:,1]>pol[:,1].min()-.2)&(c[:,1]<pol[:,1].max()+.2)];A=T[:,0][:,[2,1]];u=T[:,1][:,[2,1]]-A;v=T[:,2][:,[2,1]]-A;D=u[:,0]*v[:,1]-u[:,1]*v[:,0];D[abs(D)<1e-12]=1e-12
            w=g[:,None]*[s,1]-A[None];a=(w[...,0]*v[:,1]-w[...,1]*v[:,0])/D;b=(u[:,0]*w[...,1]-u[:,1]*w[...,0])/D;x=T[:,0,0]+a*(T[:,1,0]-T[:,0,0])+b*(T[:,2,0]-T[:,0,0]);x=np.where((a>=-1e-6)&(b>=-1e-6)&(a+b<=1+1e-6),x*d,-9).max(1)
            print('luz',k,s,x.min().round(3),x.max().round(3));assert (x>x0).all(),(k,s,'la mancha se sale de la carrocería')
            p=np.c_[(x+alto)*d,g[:,1],g[:,0]*s];r=p[t];n=np.cross(r[:,1]-r[:,0],r[:,2]-r[:,0]);f=n[:,0]*d<0;r[f]=r[f][:,::-1];n[f]*=-1;n/=np.linalg.norm(n,axis=1,keepdims=True);o=np.zeros((len(r),3,8));o[...,:3]=r;o[...,3:6]=n[:,None];out.append(o)
    return np.concatenate(out)
