# Qué es cada punto del dibujo y de qué color queda. La forma y el dibujo son los de Tripo; el modelo se pidió en azul fuerte, que no
# tiene nada más en el carro, así que la pintura se reconoce por el color. Sale en gris 222, sin los reflejos pintados del estudio y con
# las líneas de las latas, y marcada en la máscara: el juego le pone el color.
import numpy as np
from scipy.spatial import cKDTree
from medidas import *
GRIS=222;FABRICA=(66,66,68);MASC={}
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
def vota(p,m,k,vec=120,r=.02):  # la mayoría de los vecinos manda: bordes limpios (por partes, para que quepa en la memoria)
    t=cKDTree(p[k,:3]);v=np.append(m[k],False);o=[]
    for a in range(0,len(k),300000): d,i=t.query(p[k[a:a+300000],:3],k=min(vec,len(k)),workers=-1,distance_upper_bound=r);o.append(v[i].sum(1)/(i<len(k)).sum(1)>.5)
    m[k]=np.concatenate(o)
def suave(d,a=.0012): return np.clip(d/a*.5+.5,0,1)[:,None]   # borde de línea, con una pizca de suavizado
def cerca(p,L,cierra=True):  # distancia a una línea
    return np.min([np.hypot(*(p-a-np.clip(((p-a)@(b-a))/((b-a)@(b-a)+1e-15),0,1)[:,None]*(b-a)).T) for a,b in zip(L,np.roll(L,-1,0) if cierra else L[1:])],0)
def panal(z,y,w=.0345,h=.0218):  # 1 en las varillas del panal: celdas de seis lados acostadas, como en la lámina
    q=np.c_[z,y];r=[]
    for o in((0,0),(.75*w,h/2)):
        b=np.round((q-o)/(1.5*w,h))
        for i in(-1,0,1):
            for j in(-1,0,1): r.append(np.hypot(*((q-o-(b+(i,j))*(1.5*w,h))*(1/w*1.02,1/h)).T))
    r=np.sort(np.array(r),0);return suave(.085-(r[1]-r[0])*.5*1.15+.0,.05)
def frente(X,NX): return (X>1.75)&(NX>.02)
def atras(X,NX): return (X<-1.95)&(NX<-.02)
def labio(X,Y,Z): return (X>1.66)&(Y<.2365+.006*(np.abs(Z)>.45))   # el labio negro de abajo
def zonas(p,s,pi):  # 0 lo que no es pintura, 1 pintura, 3 vidrio, 4 luces, 2 llantas
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);R,G,B=s.T;z=np.zeros(len(p),np.int8);AY=np.c_[A,Y];XY=p[:,:2]
    di=B-np.maximum(R,G);m=(di/(v+12)>.24)&(di>17);m[Y<ZOCALO]=0
    lad=(A>piel_z(Y)-.06)&(A<piel_z(Y)+.035);vid=lad&((dist(XY,HUECO)>.003)|(dist(XY,ATRAS)>.003));m[vid]=0
    par=(NX>.12)&(X>.16)&(X<.97)&(Y>1.02)&(A<.78)&(di<30);lun=(X<-.93)&(X>-1.84)&(NY>.3)&(Y>1.10)&(A<.66)&(di<30);m[par|lun]=0
    for q in(np.nonzero((pi<2))[0],np.nonzero(pi==3)[0]):
        if len(q): vota(p,m,q)
    f,a=frente(X,NX),atras(X,NX);df=dist(AY,FARO);dc=dist(AY,COLA)
    m|=f&(df<=0)&(df>-.014)&(Y>.64)&(NX>.15);m|=a&(dc<=0)&(dc>-.016)&(NX<-.1)&(Y>.79)            # un filo limpio alrededor de faros y luces
    m[f&(df>0)]=0;m[a&(dc>0)]=0;m[labio(X,Y,Z)]=0;ZY=np.c_[Z,Y]
    for q in REJAS: m[f&(X>1.9)&(dist(ZY if q[:,0].min()<0 else AY,q)>-.004)]=0
    z[m]=1;osc=(v<100)&~m;z[(vid|par|lun)&osc]=3
    sat=(v-s.min(1))/(v+10);z[(np.abs(X)>1.55)&(A>.88)&(Y>.33)&(Y<.60)&(sat>.45)&(v>70)&(R>B)&~m]=4   # las luces de los costados
    z[pi==2]=2;return z
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);gr=s.mean(1,keepdims=True);g=np.full(len(p),.10,np.float32);z=zonas(p,s,pi);r=np.ones(len(p),np.float32);AY=np.c_[A,Y];ZY=np.c_[Z,Y]
    # la pintura: solo lo que es una raya oscura y angosta respecto de lo claro que tiene al lado (las juntas de las latas); los brillos pintados del estudio se van
    k=np.nonzero(z==1)[0];nr=np.random.default_rng(1);a=k if len(k)<500000 else nr.choice(k,500000,False);t=cKDTree(p[a,:3]);c=nr.choice(k,min(len(k),130000),False);d,i=t.query(p[c,:3],k=90,workers=-1,distance_upper_bound=.017);w=np.where(i<len(a),v[a][i.clip(0,len(a)-1)],np.nan);w[:,0]=v[c];cl=np.nanpercentile(w,80,axis=1);e,i=cKDTree(p[c,:3]).query(p[k,:3],k=3,workers=-1);w=1/(e+.002);q=(cl[i]*w).sum(1)/w.sum(1);r[k]=np.clip((v[k]+4)/(q+4),.15,1);r=np.where(r>.60,1,r/.60)
    # lo demás queda como lo dibujó Tripo, en su gris
    q=s*.25+gr*.75;m=q.max(1,keepdims=True);q=np.where(m<110,q*np.interp(m,[0,60,110],[.72,.80,1]),q);o=lin(np.clip(q,5,235));g[:]=np.where(m[:,0]>110,.5,.12)
    k=np.nonzero(z==0)[0];d=cKDTree(p[z==1][:,:3]).query(p[k,:3],distance_upper_bound=.011,workers=-1)[0];q=lin(30);d=np.interp(d,[.006,.011],[1,0])[:,None];o[k]=o[k]*(1-d)+np.minimum(o[k],q)*d   # el filo contra la pintura, oscuro parejo
    k=(z==0)&labio(X,Y,Z);o[k]=lin(np.where(NY[k]>.3,40,27))[:,None];g[k]=.15
    k=z==1;o[k]=lin(GRIS)*np.power(r[k],1.7)[:,None];g[k]=.78
    k=z==4;o[k]=lin(np.clip(s[k]*1.05,0,250));g[k]=.8
    k=z==3;q=gr[k]*np.array([.97,1.0,1.02]);o[k]=lin(np.clip((q-18)*.50+8,8,70));g[k]=np.where(gr[k,0]<34,.35,1)
    def pon(k,c,gl,a=1.): a=np.broadcast_to(np.asarray(a,float).reshape(-1,1),(len(k),1));o[k]=o[k]*(1-a)+lin(c)*a;g[k]=g[k]*(1-a[:,0])+gl*a[:,0]
    f,at=frente(X,NX)&(pi!=2),atras(X,NX)&(pi!=2)
    # el panal de las parrillas
    for q in REJAS:
        k=np.nonzero(f&(z!=1)&(X>1.9))[0];d=dist((ZY if q[:,0].min()<0 else AY)[k],q);k,d=k[d>0],d[d>0];l=np.maximum(panal(Z[k],Y[k]),suave(.0035-d));pon(k,(9,9,10),.05);pon(k,(70,71,74),.4,l)
    # los faros: caja negra, tres cuerpos con su aro de luz blanca y la ceja de arriba
    k=np.nonzero(f&(dist(AY,FARO)>0)&(Y>.63))[0];q=AY[k];pon(k,(15,16,18),.9)
    for C_ in CELDAS:
        d=dist(q,C_);pon(k,(52,55,60),1,suave(d));c=C_.mean(0);e=np.hypot(*((q-c)/(1.35,1)).T);pon(k,(22,23,26),1,suave(.0175-e));pon(k,(96,101,108),1,suave(.0028-np.abs(e-.0175)));pon(k,(236,240,245),1,suave(.0042-np.abs(d-.0035)))
    # las luces de atrás: tres barras rojas sobre negro, y el reflector de abajo
    k=np.nonzero(at&(dist(AY,COLA)>0))[0];q=AY[k];pon(k,(17,17,19),.9)
    for a0 in(.463,.560,.656,.752):
        pon(k,(58,59,63),.8,suave(np.minimum(.011-np.abs(q[:,0]-a0-.010),.895-q[:,1]))*(q[:,1]>.815)[:,None])
    for C_ in BARRAS: d=dist(q,C_);pon(k,(150,14,20),1,suave(d));pon(k,(205,26,32),1,suave(np.minimum(d-.006,.888-q[:,1])));pon(k,(184,20,26),1,suave(np.minimum(d-.006,q[:,1]-.890)))
    k=np.nonzero(at&(z!=1)&(Y>.385)&(Y<.445)&(A>.44)&(A<.78))[0];q=AY[k];pon(k,(30,30,32),.15);pon(k,(150,18,24),.9,suave(dist(q,REFLE)))
    k=np.nonzero(at&(X<-2.0)&(z!=1)&(np.min([np.hypot(A-a,Y-b) for a,b in TUBOS],0)<.075)&(Y<.40))[0];pon(k,(10,10,11),.05)   # el hueco de los escapes
    # la rueda: aro y rayos en gris grafito, con el filo más claro; pernos, tapa y caucho
    k=np.nonzero(pi==2)[0];x,y,zz=X[k],Y[k],Z[k]+CZ;ra=np.hypot(x,y);nz=NZ[k];xy=np.c_[x,y];ros=(x*NX[k]+y*NY[k])/np.maximum(ra,1e-4)
    goma=(ra>.2735)|((zz<.74)&(ra>.235));c=np.full(len(k),104.);gl=np.full(len(k),.6)
    c=np.where(nz<.93,142,c);c=np.where(nz<.45,34,c)                                  # cara, filo y costado de los rayos
    c=np.where((ra>.2565)&(ra<.2735),142,c);tor=(ros<-.5)&(ra>.222)&(ra<.2565);c=np.where(tor,np.interp(zz,[.74,.90,.95],[16,30,70]),c)
    d=np.min([np.hypot(x-r*np.cos(a),y-r*np.sin(a)) for r,a in PERNOS],0);fr=nz>.9;c=np.where(fr&(d<.0185),np.interp(d,[0,.0105,.0120,.0150,.0160,.0185],[190,178,46,28,70,104]),c)
    c=np.where(fr&(ra<.0385),np.interp(ra,[0,.022,.0235,.0255,.027,.034,.036,.0385],[24,24,70,70,24,20,108,104]),c)
    c=np.where(goma,np.where(nz>.35,27+5*np.clip(1-np.abs(ra-.318)/.003,0,1)-8*np.clip(1-np.abs(ra-.2755)/.004,0,1),24),c)
    st=goma&(ra>.3515);c=np.where(st,np.where(np.min([np.abs(zz-a) for a in(.775,.805,.835,.865,.893)],0)<.0035,10,26),c)   # los canales de la banda
    o[k]=lin(np.clip(c,3,225)[:,None]*np.array([1,1.0,1.02]));g[k]=np.where(goma,.06,gl)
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
