# Qué es cada punto del dibujo y de qué color queda. La forma y el dibujo son los de Tripo; el modelo se pidió en azul fuerte, que no
# tiene nada más en el carro, así que la pintura se reconoce por el color. Sale en gris 222, sin los reflejos pintados del estudio y con
# las líneas de las latas, y marcada en la máscara: el juego le pone el color.
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter,map_coordinates
from medidas import *
GRIS=222;FABRICA=(36,80,58);MASC={}
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
def vota(p,m,k,vec=50,r=.013): t=cKDTree(p[k,:3]);d,i=t.query(p[k,:3],k=min(vec,len(k)),workers=-1,distance_upper_bound=r);b=i<len(k);m[k]=(m[k][i.clip(0,len(k)-1)]*b).sum(1)/b.sum(1)>.5
def zonas(p,s,pi):  # 0 lo que no es pintura, 1 pintura, 3 vidrio, 4 luces, 2 llantas
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);R,G,B=s.T;z=np.zeros(len(p),np.int8);AY=np.c_[A,Y];XY=p[:,:2]
    di=B-np.maximum(R,G);m=(di/(v+12)>.10)&(di>15)
    te=(Y>TECHO[0])&(Y<TECHO[1])&(NY>.45)&(A<.50 if not EX4 else A<.53)&(X<.25)&(X>-1.50);m|=te&(v>95)&(B>=R-2)   # el techo venía lavado por la luz
    if not EX4: m[(X>1.45)&(Y<.655)]=0;m[(X>1.45)&(Y>.655)&(Y<.735)&(A<.70)]=1;m[(X>-1.36)&(X<.28)&te&(A<.47)]=1
    else: m[(X>1.3)&(Y<.73)]=0
    m[(Y<ZOCALO-.004)]=0;f=(Y>FRANJA[0])&(Y<FRANJA[1])&(X>-.6)&(X<.62)&(A>.6);m[f&(v<95)&((B-R)/(v+12)<.2)]=0
    vi=(A>piel_z(Y)-.10)&(A<piel_z(Y)+.03)&((dist(XY,HUECO)>.004)|(dist(XY,ATRAS)>.012));m[vi]=0;sup=(NY>.2)&(X>.2)&(X<.85);m[sup&(dist(AY,PARAB)>.010)]=0;m[(X<-1.28)&(NX<-.1)&(dist(AY,LUNETA)>.010)&(X>-1.56)]=0
    m[(X>1.4)&(A<.325)&(Y>.738)&(Y<.872 if not EX4 else Y<.915)&(di<45)]=0   # la parrilla
    m|=(NY>.55)&(X>.72)&(X<1.42)&(A<.62)&(v>115)&(Y>.93)&(Y<1.17)   # los reflejos blancos del capó y del filo de atrás del techo
    m|=(X<-1.0)&(X>-1.47)&(Y>1.592)&(Y<1.68)&(NY>.15)&(A<.50)&(v>120)&(B>R+8)
    if not EX4: m[(X<-1.38)&(X>-1.53)&(NX<-.5)&(dist(p[:,2:0:-1],LUNA)>-.01)]=0
    for q in(np.nonzero((pi<2))[0],np.nonzero(pi==3)[0]):
        if len(q): vota(p,m,q)
    z[m]=1;sk=piel_z(Y)
    lad=(A>sk-.10)&(A<sk+.03)&(Y>1.02)&(Y<1.60)&~m;z[lad&((dist(XY,HUECO)>0)|(dist(XY,ATRAS)>0))]=3
    z[(X>.20)&(X<.80)&(dist(AY,PARAB)>0)&(NY>.2)&~m&(Y<1.6)&(Y>1.11)&(A<np.interp(Y,PARAB[1:3,1],PARAB[1:3,0]))]=3
    z[(X<-1.30)&(X>-1.56)&(dist(AY,LUNETA)>0)&(NX<-.1)&~m&(np.hypot(Z-.115,Y-1.0)>.0)]=3
    sat=(v-s.min(1))/(v+10);cl=(v>95)&(np.minimum(np.minimum(R,G),B)>70);n=X>1.28;q=(A>.33)&(A<.74)&(Y>.70)&(Y<.945)&n&~m;z[q&((v>70)|(sat>.4))&(A>.345)]=4   # faros
    z[(X<-1.40)&(A>.60)&(A<.78)&(Y>.69)&(Y<1.0)&~m&((sat>.35)|cl)&(X>-1.60)]=4;z[(X>1.2)&(X<1.45)&(Y>.88)&(Y<.97)&(sat>.5)&~m]=4;z[(X<-1.3)&(Y>1.54)&(Y<1.60)&(A<.17)&(R>B+14)]=4
    if EX4:
        z[(X>1.55)&(np.hypot(A-.18,Y-.853)<.062)&(NX>.3)]=4;z[(X>.02)&(X<.16)&(Y>1.67)&(np.min([np.hypot(A-q,Y-1.752) for q in(0,.20,.39)],0)<.066)&(NX>.4)]=4;z[(X>1.4)&(np.hypot(A-.468,Y-.658)<.03)&(NX>.2)]=4
    z[pi==2]=2;return z
def barro(p):  # 0 a 1: salpicado de tierra, en manchas alargadas
    r=np.random.default_rng(7);n=0
    for esc,pe,se in((.0045,.9,.8),(.012,1.,1.),(.045,.9,1.1),(.16,.6,1.2)):
        g=gaussian_filter(r.standard_normal((96,96,96)),se,mode='wrap');g/=g.std();q=(p[:,:3]/[esc*1.25,esc,esc*1.25]).T;n=n+pe*map_coordinates(g,q%95,order=1,mode='wrap')
    return n/1.73
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);gr=s.mean(1,keepdims=True);g=np.full(len(p),.10,np.float32);z=zonas(p,s,pi);r=np.ones(len(p),np.float32);AY=np.c_[A,Y];XY=p[:,:2]
    # la pintura: solo lo que es una raya oscura y angosta respecto de lo claro que tiene al lado (las juntas de las latas)
    k=np.nonzero(z==1)[0];nr=np.random.default_rng(1);a=k if len(k)<500000 else nr.choice(k,500000,False);t=cKDTree(p[a,:3]);c=nr.choice(k,min(len(k),130000),False);d,i=t.query(p[c,:3],k=90,workers=-1,distance_upper_bound=.017);w=np.where(i<len(a),v[a][i.clip(0,len(a)-1)],np.nan);w[:,0]=v[c];cl=np.nanpercentile(w,82,axis=1);e,i=cKDTree(p[c,:3]).query(p[k,:3],k=3,workers=-1);w=1/(e+.002);q=(cl[i]*w).sum(1)/w.sum(1);r[k]=np.clip((v[k]+4)/(q+4),.15,1);r=np.where(r>.74,1,r/.74)
    if not EX4: r[(Y>1.6)&(NY>.8)&(np.hypot(X-.225,Z)<.05)]=1
    # lo demás queda como lo dibujó Tripo, sin el azul que se le pega y un poco más oscuro lo que ya era negro
    b=np.maximum(s[:,0],s[:,1]);q=s.copy();q[:,2]=np.minimum(q[:,2],b*1.05);m=q.max(1,keepdims=True);sa=(m-q.min(1,keepdims=True))/(m+10);q=np.where((m<95)&(sa<.45),q*np.interp(m,[0,60,95],[.72,.78,1]),q);o=lin(np.clip(q,5,235))
    v1=q.max(1);k=(v1>58)&(sa[:,0]<.3)&(z==0)&(((np.abs(A-piel_z(Y))<.035)&(Y>.42)&(Y<1.66)&(X>-1.5)&(X<1.5))|(Y>1.58)&(Y<1.665)&(A>.42 if not EX4 else A>.47));o[k]*=np.power(np.interp(v1[k],[58,235],[1,.30]),2.2)[:,None];v1[k]=58   # el brillo pintado en los filos de cauchos y rieles
    g[:]=np.where((sa[:,0]<.18)&(v1>110),.45,.08);g[(sa[:,0]>.5)&(v1>90)]=.35
    k=(Y<.36)&(A<.56);o[k]*=.6;g[k]=.03
    k=z==1;o[k]=lin(GRIS)*np.power(r[k],1.9)[:,None];g[k]=.75
    k=z==4;o[k]=lin(np.clip(s[k]*1.04,0,250));g[k]=.8;k&=(X<-1.3)&(Y>1.5);o[k]=lin([150,26,32])
    k=z==3;q=s[k]*.4+gr[k]*.6;o[k]=lin(np.clip((q-18)*.46+8,8,95)*np.array([.95,1.0,1.01]));g[k]=np.where(gr[k,0]<36,.35,1)
    if not EX4:  # el vidrio de las puertas, que Tripo dejó abierto
        k=(z==3)&(pi!=2)&(dist(XY,HUECO)>-.002);d=dist(XY[k],HUECO);o[k]=lin(np.where(d<.006,10,np.interp(Y[k],[1.05,1.25,1.32,1.55],[27,34,46,52])))[:,None]*np.array([.93,1,1.0]);g[k]=np.where(d<.006,.3,1)
        d=dist(p[:,2:0:-1],LUNA);k=(z!=1)&(pi!=2)&(X<-1.38)&(X>-1.53)&(NX<-.5)&(d>-.002);o[k]=lin(np.where(d[k]<.008,10,np.interp(Y[k],[1.15,1.5],[26,50])))[:,None]*np.array([.93,1,1.0]);g[k]=np.where(d[k]<.008,.3,1)
    # llantas: sin la luz de arriba pintada, que al girar daría vueltas con ellas: cada punto toma el promedio de los rayos iguales
    k=np.nonzero(pi==2)[0];x,y=X[k]-XR[0][0],Y[k]-XR[0][1];ra=np.hypot(x,y);go=ra>ARO*1.03;f=.03;t=cKDTree(np.c_[x,y,Z[k],NX[k]*f,NY[k]*f,NZ[k]*f][::2]);q0=gr[k,0][::2];fi=np.zeros(len(k))
    for ry,za in((5,ra<.095 if EX4 else ra<9),(RAYOS,ra>=.095 if EX4 else ra<-1)):
        if not za.any(): continue
        q=[]
        for j in range(ry): co,si=np.cos(j*2*np.pi/ry),np.sin(j*2*np.pi/ry);e,i=t.query(np.c_[x*co-y*si,x*si+y*co,Z[k],(NX[k]*co-NY[k]*si)*f,(NX[k]*si+NY[k]*co)*f,NZ[k]*f][za],k=3,workers=-1);q.append(q0[i].mean(1))
        fi[za]=np.mean(q,0)
    fi=np.where(go,30*np.clip(gr[k,0]/max(np.median(gr[k,0][go]),8),.6,1.6),np.clip((fi-14)*(1.16 if not EX4 else 1.0),6,212))[:,None]*np.array([1,1,1.01])
    if EX4: ba=np.clip((barro(np.c_[x,y,Z[k]])+.1)/1.6,0,1)[:,None]*np.where(go,.42,.22)[:,None];fi=fi*(1-ba)+np.array([92,72,50])*ba
    o[k]=lin(np.clip(fi,3,225));g[k]=np.where(go,.05,.6 if not EX4 else .3)
    mk=(z==1).astype(np.float32)
    if EX4:  # tierra: detrás de las llantas, en los bajos y en los parachoques
        n=barro(p);h=np.max([np.interp(Y,[.42,.55,.70,.98],[1,.74,.40,0])*np.exp(-((X-x)/an)**2) for x,an in((.52,.34),(-.62,.30),(1.62,.34),(-1.55,.34))],0)+np.interp(Y,[.42,.50],[.30,0]);h*=(A>np.where(np.abs(X)>1.55,.40,.62))&(NY>-.6);ba=np.clip((n+3.0*h-2.05)/.30,0,1)*(h>.06)*.82*(pi!=2)*(z!=4)*(z!=3)
        fa=(lin(FABRICA)/lin(GRIS));ba=ba[:,None];tono=lin(np.array([104,80,54]))*(1+.16*np.clip(n,-1.5,1.5))[:,None];mk*=1-ba[:,0];M=mk[:,None];pin=(z==1)[:,None];o=np.where(pin,(o*fa*(1-ba)+tono*ba)/(1-M+M*fa),o*(1-ba)+tono*ba);g=g*(1-ba[:,0])+.03*ba[:,0]
    MASC['m']=mk;return o.astype(np.float32),g.astype(np.float32)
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
