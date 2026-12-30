# Qué es cada punto del dibujo y de qué color queda. La forma y el dibujo son los de Tripo; aquí la pintura queda pareja (Tripo le dejó
# pintados los reflejos del estudio) y solo conserva las líneas de las latas. La carrocería sale en gris 222 y marcada en la máscara: el
# juego le pone el color.
import numpy as np
from scipy.spatial import cKDTree
from medidas import *
GRIS=222;FABRICA=(112,133,152);MASC={}
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
I=lambda t,q:np.interp(t,q[:,0],q[:,1])
def vota(p,m,k,vec=60):  # cada punto toma lo que es la mayoría de sus vecinos: bordes parejos y sin puntos sueltos
    t=cKDTree(p[k,:3]);m[k]=m[k][t.query(p[k,:3],k=min(vec,len(k)),workers=-1,distance_upper_bound=.014)[1].clip(0,len(k)-1)].mean(1)>.5
def zonas(p,s,pi):  # 0 lo negro y los bajos, 1 pintura, 3 vidrio, 4 luces, 5 cromo, 6 plásticos y lo que no es pintura, 7 caucho y marco de las ventanas
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);sg=np.sign(Z);NA=NZ*sg;v=s.max(1);R,G,B=s.T;sat=(B-R)/(v+8);z=np.ones(len(p),np.int8);r=np.min([np.hypot(X-x,Y-y-.008) for x,y in XR],0);AY=np.c_[A,Y]
    gris=(v<72)|(sat<.092);rojo=(R-B>34)&(R>70)
    z[(Y<I(X,ZOCALO))&(X>-1.0)&(X<.92)]=6;z[(X>1.6)&(Y<np.interp(A,[.56,.62,.78,.84],[.40,.410,.412,.426]))]=6;z[(X<-1.80)&(Y<I(X,BAJO))]=6
    z[(r<I(Y,ARCO))&(Y<.86)&(A>.70)]=6;z[(r<.475)&(Y<.84)&((A<.86)|(NA<.45))]=0;z[(Y<.268)|(NY<-.7)&(Y<.50)]=0
    q=(X>-.75)&(X<.76)&(Y<I(X,ZOCALO))&(Y>I(X,TIRA))&(A>.86);z[q]=5
    # la trompa: adentro de los contornos, lo que no tiene el tono de la pintura
    fr=(X>1.62)&(np.max([dist(AY,c) for c in TROMPA],0)>0);k=np.nonzero(fr)[0];m=gris.copy();vota(p,m,k);m&=Y<np.interp(A,[0,.405,.465,.60,.77,.845,.87],[.947,.947,.947,.961,.983,.986,.98]);z[k]=np.where(m[k],6,z[k]);z[fr&(X>2.0)&(dist(AY,PARRILLA)>0)]=6;z[fr&(X>np.interp(Y,[.84,.87,.90,.94,.96,.981],[1.845,1.785,1.742,1.695,1.68,1.70]))&(dist(AY,FARO)>0)]=4
    z[(X>2.1)&(np.hypot(Z/EMBLEMA[1],(Y-EMBLEMA[0])/EMBLEMA[2])<1)]=6
    # la cola
    pil=(X<-1.73)&(dist(AY,PILOTO)>-.012);k=np.nonzero(pil)[0];m=rojo|(X<-1.9)&((R>B+12)|gris&((v<100)|(np.abs(Y-1.085)<.03)));vota(p,m,k);m&=~((v>105)&(R<B+6)&(np.abs(Y-1.085)>.032));z[k[m[k]]]=4
    k=np.nonzero((X<-1.95)&(np.abs(Y-np.mean(FRANJA))<.0165)&(A<.77))[0];z[k]=5
    z[(X<-2.1)&(A<.258)&(Y>.905)&(Y<1.047)]=6;z[(X<-1.8)&(Y<.62)&rojo&(A>.36)]=4
    n=(X<-1.45)&(Y>1.25)&(dist(AY,LUN_NEGRO)>0)&(NX<-.05);k=np.nonzero((X<-1.45)&(X>-2.3)&(Y>1.25)&(Y<1.625)&(A<.74))[0];m=(v<78)|gris&(v<120);vota(p,m,k);m[n&(Y<1.52)]=1;z[k[m[k]]]=7
    z[(X<-1.7)&(dist(AY,LUNETA)>0)&(NX<-.05)&(z==7)]=3;z[(X<-1.7)&(Y>1.555)&(Y<1.606)&(A<.215)&(R-B>18)]=4
    # ventanas de los costados
    k=np.nonzero((Y>1.13)&(Y<1.65)&(A>.56)&(X>-1.70)&(X<.95)&(A<piel_z(Y)+.045))[0];q=p[k][:,:2];z[k[dist(q,VOUT)>0]]=5;z[k[dist(q,VIN)>0]]=7
    # parabrisas
    k=np.nonzero((X>.36)&(X<1.27)&(Y>1.165)&(NY>.2)&(dist(AY,PARAB)>0))[0];z[k]=3
    # espejos
    k=np.nonzero((X>.50)&(X<.86)&(Y>1.12)&(Y<1.34)&(A>piel_z(Y)+.045))[0];z[k]=np.where(Y[k]>np.interp(A[k],[.80,1.03],[1.207,1.226]),1,6);z[k[(NX[k]<-.7)&(X[k]<.60)]]=8
    # rieles del techo
    te=(Y>1.58)&(A>.462)&(A<.592)&(X>-1.50)&(X<.41);d=Y-techo_y(X,A);k=np.nonzero(te&(d>.011))[0];z[k]=np.where((v[k]<88)|(X[k]>.215),6,5)
    z[pi==2]=0;return z
def _media(p,v,k,na,nc,rng,vec):  # el tono de la vecindad de cada punto
    a=rng.choice(k,min(len(k),na),False);t=cKDTree(p[a,:3]);ce=a[:nc];me=np.median(v[a][t.query(p[ce,:3],k=vec,workers=-1)[1]],1);e,i=cKDTree(p[ce,:3]).query(p[k,:3],k=4,workers=-1);w=1/(e+.01);return (me[i]*w).sum(1)/w.sum(1)
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);gr=s.mean(1,keepdims=True);g=np.full(len(p),.10,np.float32);z=zonas(p,s,pi);rng=np.random.default_rng(1);r=np.ones(len(p),np.float32);AY=np.c_[A,Y]
    # la pintura: cuánto se aparta cada punto del tono de su vecindad; de ahí salen las líneas de las latas
    k=np.nonzero(z==1)[0];me=_media(p,v,k,260000,26000,rng,60);r[k]=np.clip((v[k]+4)/(me+4),.12,1);r=np.where(r>.76,1,r/.76)
    te=(Y>1.55)&(NY>.6)&(X<.42)&(X>-1.5)&(A<.62);sr=dist_sunroof(X,Z);r[te]=1;r[(X<-2.0)&(A<.24)&(Y>1.115)&(Y<1.20)]=1
    q=gr*.85+s*.15;o=lin(np.clip(np.where(q>50,50+(q-50)*.35,q)*.8,7,60));g[:]=.05
    # plásticos: negros donde el dibujo es oscuro y cromados donde es claro, según el sitio
    k=z==6;q=gr[k]*.9+s[k]*.1;cr=((X[k]>1.62)&(Y[k]>.432)|(X[k]<-1.8)&(Y[k]<.51)&(Y[k]>.30))[:,None];neg=np.clip(np.where(q>50,50+(q-50)*.25,q)*.82,9,58);cla=np.clip(q*1.05,9,222);t=np.clip((q-62)/50,0,1);o[k]=lin(np.where(cr,neg*(1-t)+cla*t,neg));g[k]=np.where(cr[:,0],.14+.5*t[:,0],.10)
    k=(z==6)&(X<-2.1)&(A<.26)&(Y>.90)&(Y<1.05);o[k]=lin(20);g[k]=.1                                            # donde va la placa
    k=(z==6)&(X>2.1)&(np.hypot(Z/EMBLEMA[1],(Y-EMBLEMA[0])/EMBLEMA[2])<1);o[k]=lin(15);g[k]=.2
    k=z==5;q=gr[k]*.94+s[k]*.06;o[k]=lin(np.clip(q*1.06,40,222));g[k]=.65
    k=(z==5)&(X>-1.70)&(X<.95)&(A>.56)&(A<.86)&(Y<1.65);q=p[k][:,:2];e=np.minimum(dist(q,VOUT),-dist(q,VIN));o[k]=lin(np.where(e<.0025,60,192+26*np.clip(NY[k],-1,1)))[:,None]  # marco cromado de las ventanas, limpio
    k=(z==5)&(A>.86)&(Y<.52)&(X>-.80)&(X<.80);o[k]=lin(np.interp(NY[k],[-.6,0,.6],[70,150,214]))[:,None]       # tira cromada de los costados
    k=(z==5)&(X<-1.9)&(np.abs(Y-np.mean(FRANJA))<.02);f=(Y[k]-FRANJA[0])/(FRANJA[1]-FRANJA[0]);o[k]=lin(np.interp(f,[-.1,.02,.10,.5,.92,1.0,1.1],[40,60,150,206,228,120,50]))[:,None]
    k=(z==5)&(Y>1.55)&(A<.60)&(A>.46)&(X<.42);o[k]=lin(np.interp(NY[k],[-.5,0,.5,1],[80,140,196,214]))[:,None]   # rieles
    k=z==1;o[k]=lin(GRIS)*np.power(r[k],1.9)[:,None];g[k]=.75
    k=z==4;o[k]=lin(np.clip(s[k]*1.05,0,250));g[k]=.8
    k=z==8;o[k]=lin(np.array([70,78,86]));g[k]=1                                                                    # la luna de los espejos
    # vidrios: los que Tripo pintó con lo que se ve adentro, más oscuros
    k=z==3;q=s[k]*.4+gr[k]*.6;o[k]=lin(np.clip((q-18)*.62+10,9,110)*np.array([.95,1.0,1.02]));g[k]=1
    k=(z==3)&(X>0)&((Y<1.205)|(dist(AY,PARAB)<.016));o[k]=lin(np.clip(gr[k]*.45,7,28));g[k]=.3
    k=(z==3)&(X<0)&(gr[:,0]<38);g[k]=.3
    k=z==7;o[k]=lin(np.clip(gr[k]*.4,8,26));g[k]=.30
    k=np.nonzero((z==7)&(X>-1.70)&(A>.56)&(X<.95)&(Y>1.13)&(NX>-.55))[0];q=p[k][:,:2];d=np.minimum(dist(q,VIN)-.014,np.max([dist(q,c) for c in VIDRIOS],0));c=np.where(d>0,np.interp(Y[k],[1.16,1.6],[24,36])+np.where(X[k]>-.21,10,0),11.);o[k]=lin(c)[:,None]*np.array([.93,1.0,1.03]);g[k]=np.where(d>0,1,.3)
    k=te&(sr>-.012)&(pi!=2);o[k]=lin(np.where(sr[k]<.010,8,np.where(np.abs(X[k]+.38)<.006,9,20)))[:,None]*np.array([.95,1,1.05]);g[k]=np.where(sr[k]<.010,.2,1);z[k]=3   # el techo de vidrio
    # llantas: sin la luz de arriba pintada, que al girar daría vueltas con ellas
    k=np.nonzero(pi==2)[0];x,y=X[k]-XR[0][0],Y[k]-XR[0][1];ra=np.hypot(x,y);go=ra>.2535;f=.03;t=cKDTree(np.c_[x,y,Z[k],NX[k]*f,NY[k]*f,NZ[k]*f][::2]);q0=gr[k,0][::2];q=[]
    for j in range(5):  # cinco pares de rayos iguales: cada punto toma el promedio de los cinco, y con eso se va la luz y queda limpio
        co,si=np.cos(j*np.pi*.4),np.sin(j*np.pi*.4);e,i=t.query(np.c_[x*co-y*si,x*si+y*co,Z[k],(NX[k]*co-NY[k]*si)*f,(NX[k]*si+NY[k]*co)*f,NZ[k]*f],k=3,workers=-1);q.append(q0[i].mean(1))
    q=np.sort(q,0)[2:5].mean(0);q=np.where(go,30*np.clip(q/np.maximum(np.median(q[go]),8),.55,1.5),np.clip((q-14)*1.28,7,216))[:,None]*np.array([1,1,1.01]);w=(NZ[k]>.4)&(Z[k]>.84)
    q[w&(ra<.033)]=120;q[w&(ra<.0295)]=17;o[k]=lin(np.clip(q,3,225));g[k]=np.where(go,.05,.6)                     # la tapa del centro, negra con su aro
    MASC['m']=(z==1).astype(np.float32);return o.astype(np.float32),g.astype(np.float32)
# lo que alumbra, como manchas limpias sobre el lente (|z|, y): los dos proyectores de adelante; atrás, los rojos de arriba y de abajo
LENTES=dict(head=[np.array([(.715,.878),(.80,.874),(.80,.955),(.725,.955)]),np.array([(.575,.878),(.665,.878),(.655,.935),(.555,.935)])],
 tail=[np.array([(.46,1.018),(.665,1.012),(.665,1.062),(.415,1.062)]),np.array([(.705,1.010),(.79,1.008),(.79,1.062),(.705,1.062)]),np.array([(.44,1.120),(.665,1.120),(.665,1.150),(.54,1.143)])])
def lente(B,k,paso=.024,alto=.004):  # recorta cada mancha y la acuesta sobre la carrocería, mirando desde adelante (o desde atrás)
    from scipy.spatial import Delaunay
    d=1 if k=='head' else -1;P=B[...,:3];c=P.mean(1);out=[]
    for pol in LENTES[k]:
        q=np.roll(pol,-1,0);bor=np.concatenate([a+(b-a)*np.linspace(0,1,max(1,int(np.ceil(np.hypot(*(b-a))/paso-.3))),endpoint=False)[:,None] for a,b in zip(pol,q)])
        g=np.stack(np.meshgrid(*[np.arange(pol[:,i].min(),pol[:,i].max(),paso) for i in(0,1)]),-1).reshape(-1,2);lj=np.hypot(*(g[:,None]-bor[None]).transpose(2,0,1)).min(1)
        g=np.concatenate([bor,g[(dist(g,pol)>0)&(lj>paso*.55)]]);t=Delaunay(g).simplices;m=g[t].mean(1);t=t[dist(m,pol)>0]
        for s in(1,-1):
            T=P[(d*c[:,0]>1.5)&(s*c[:,2]>.35)&(c[:,1]>.80)&(c[:,1]<1.25)];A=T[:,0][:,[2,1]];u=T[:,1][:,[2,1]]-A;v=T[:,2][:,[2,1]]-A;D=u[:,0]*v[:,1]-u[:,1]*v[:,0];D[abs(D)<1e-12]=1e-12
            w=g[:,None]*[s,1]-A[None];a=(w[...,0]*v[:,1]-w[...,1]*v[:,0])/D;b=(u[:,0]*w[...,1]-u[:,1]*w[...,0])/D;x=T[:,0,0]+a*(T[:,1,0]-T[:,0,0])+b*(T[:,2,0]-T[:,0,0]);x=np.where((a>=-1e-6)&(b>=-1e-6)&(a+b<=1+1e-6),x*d,-9).max(1)
            print('luz',k,s,x.min().round(3),x.max().round(3));assert (x>1.6).all(),(k,s,'la mancha se sale de la carrocería')
            p=np.c_[(x+alto)*d,g[:,1],g[:,0]*s];r=p[t];n=np.cross(r[:,1]-r[:,0],r[:,2]-r[:,0]);f=n[:,0]*d<0;r[f]=r[f][:,::-1];n[f]*=-1;n/=np.linalg.norm(n,axis=1,keepdims=True);o=np.zeros((len(r),3,8));o[...,:3]=r;o[...,3:6]=n[:,None];out.append(o)
    return np.concatenate(out)
