# Qué es cada punto del dibujo y de qué color queda. La forma y el dibujo son los de Tripo; aquí la pintura queda pareja (Tripo le dejó
# pintados los reflejos del estudio) y solo conserva las líneas de las latas. La carrocería sale en gris 222 y marcada en la máscara: el
# juego le pone el color.
import numpy as np
from scipy.spatial import cKDTree
from medidas import *
GRIS=222;FABRICA=(170,172,175);MASC={}
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
def _voto(p,v,k,vec=15,n=60000):  # lo que dice la vecindad de cada punto
    rng=np.random.default_rng(2);a=rng.choice(k,min(len(k),n*6),False);t=cKDTree(p[a,:3]);return v[a][t.query(p[k,:3],k=vec,workers=-1)[1]].mean(1)
def _balde(p):  # lo que se ve por dentro del balde: el piso, las paredes que miran hacia adentro y las cajuelas de las ruedas
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);NA=NZ*np.sign(Z);b0,b1,bz=BALDE
    return (X>b0-.05)&(X<b1+.075)&(A<bz+.055)&(Y>.66)&(Y<1.146)&((NY>.25)&((Y>.80)|(A<.733))|(NA<-.2)&(NY>-.4)|(NX<-.3)&(X>-.7)&(NY>-.4)|(NX>.3)&(X<-2.3)&(NY>-.4)|(np.abs(X+1.39)<.47)&((X+1.39)*NX>.08)&(np.abs(NX)>.4)&(NY>-.1)&(A<bz)&(Y>piso(X)-.01))
def zonas(p,s,pi):  # 0 lo negro y los bajos, 1 pintura, 3 vidrio, 4 luces, 5 cromo, 6 plásticos, 7 caucho y marco de las ventanas
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);sg=np.sign(Z);NA=NZ*sg;v=s.max(1);R,G,B=s.T;z=np.ones(len(p),np.int8);I=lambda t,q:np.interp(t,q[:,0],q[:,1]);r=np.min([np.hypot(X-x,Y-y) for x,y in XR],0)
    azul=((B-R)>.16*v+4).astype(np.float32);k=np.nonzero((X>1.85)|(X<-2.28)|(Y<.95)|(Y>1.55))[0];u=np.ones(len(p),np.float32);u[k]=_voto(p,azul,k)  # Tripo la hizo azul: lo que no es azul no es pintura
    b0,b1,bz=BALDE;bal=_balde(p);no=u<.5
    z[(Y<.95)&no]=0;z[(Y<.405)|(NY<-.75)&(Y<.62)]=0
    z[(X>1.88)&(Y<1.05)&no]=6;z[(X>2.0)&(Y<.40)]=6;z[(X>2.45)&(Y<1.014)&(Y>.95)&(A<.44)&(azul<.5)]=6
    z[(X>2.2)&(Y<.83)&(A<.66)&(z==1)]=6;k=(X>2.3)&(A<.478)&(Y>.79);z[k]=np.where(Y[k]<1.013-.03*(A[k]/.46)**3,6,1)               # la parrilla, con el borde del capó limpio
    fa=(X>1.9)&(A>.462)&(dist(p[:,:2],FARO)>0)&(Y>np.interp(A,[.46,.75,.80,.84],[.832,.850,.857,.862]))&~((A<.50)&(Y<.955)&(v<70))&no;z[fa]=4
    pa=(X<-2.28)&(Y<.672);z[pa]=np.where(no[pa]|(Y[pa]<.45)|(X[pa]<-2.40),6,1);z[pa&(Y<.614)&(Y>.448)&(A>.352)&(X<-2.355)&(z==6)&(v>46)]=5;z[(X<-2.2)&(Y<.44)&no]=0
    pil=(X<-2.30)&(A>.703)&(dist(p[:,:2],PILOTO)>0);z[pil]=4;z[(X<-2.5)&(np.abs(Z+.005)<.174)&(Y>1.068)&(Y<1.113)&(R>G*1.25)]=4
    z[(X<-2.5)&(Y>.928)&(Y<1.019)&(np.abs(Z+.005)<np.interp(Y,[.93,.945,1.018],[.135,.155,.216]))&(NX<.3)]=6                       # la manija de la compuerta
    z[((r<.50)&(A<np.interp(Y,[.42,.55,.70,.85],[.79,.805,.825,.862]))|(r<.62)&(A<.79))&(Y<1.0)&(X<2.2)&~bal]=0;z[bal]=1
    k=np.nonzero((Y>1.14)&(Y<1.61)&(A>.55)&(X>0)&(X<1.14)&(A<piel_z(Y)+.022)&(NA>.3))[0];z[k[dist(p[k][:,:2],VENT)>0]]=7
    z[(X>.68)&(X<1.56)&(Y>1.15)&(NY>.2)&(dist(np.c_[A,Y],PARAB)>0)&(X<I(A,REJILLA))]=3;z[(X>1.15)&(X<I(A,REJILLA)+.006)&(A<.725)&(Y>1.13)&(Y<1.25)&(dist(np.c_[A,Y],PARAB)>-.05)]=3
    z[(X<-.08)&(X>-.23)&(NX<-.3)&(dist(np.c_[A,Y],LUNETA)>0)]=3
    z[(Y>1.575)&(np.abs(A-.552)<.017)&(X<.71)&(X>-.13)]=6                                                                                 # las canaletas del techo
    m=(A>.835)&(X>-.03)&(X<.31)&(Y>1.0)&(Y<1.075);z[m&(dist(p[:,:2],MANIJA)>0)&((v<75)|(A>.885))]=6;z[(A>.886)&(X>-.05)&(X<.32)&(Y>.99)&(Y<1.09)]=6
    z[(X>.84)&(X<1.14)&(Y>1.12)&(Y<1.345)&((A>piel_z(Y)+.028)|(azul<.5)&(dist(p[:,:2],np.array([(.86,1.14),(1.12,1.14),(1.135,1.17),(1.08,1.27),(1.0,1.335),(.9,1.33)]))>0))]=6
    z[(np.abs(A-.80)<.10)&((X>1.17)&(X<1.27)|(X<-1.77)&(X>-1.93))&(Y<.66)&no]=0                                                        # las loderas
    z[pi==2]=0;return z
def _media(p,v,k,na,nc,rng,vec):  # el tono de la vecindad de cada punto
    a=rng.choice(k,min(len(k),na),False);t=cKDTree(p[a,:3]);ce=a[:nc];me=np.median(v[a][t.query(p[ce,:3],k=vec,workers=-1)[1]],1);e,i=cKDTree(p[ce,:3]).query(p[k,:3],k=4,workers=-1);w=1/(e+.01);return (me[i]*w).sum(1)/w.sum(1)
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);gr=s.mean(1,keepdims=True);g=np.full(len(p),.10,np.float32);z=zonas(p,s,pi);rng=np.random.default_rng(1);r=np.ones(len(p),np.float32)
    b0,b1,bz=BALDE;bal=_balde(p)&(pi!=2)
    # la pintura: cuánto se aparta cada punto del tono de su vecindad; de ahí salen las líneas de las latas
    k=np.nonzero(z==1)[0];me=_media(p,v,k,260000,26000,rng,60);r[k]=np.clip((v[k]+4)/(me+4),.12,1);r=np.where(r>.76,1,r/.76)
    r[(Y>1.60)&(NY>.6)&(A<.52)]=1;r[(NY>.5)&(X>1.45)&(X<2.4)&(A<.68)&(Y>1.02)]=1                                 # techo y capó: solo tenían reflejos
    r[(A>.8)&(X>1.232)&(X<1.42)&(Y>.95)&(Y<1.05)]=1                                                                   # la marca borrosa del guardafango
    r[(A>.78)&(X>.85)&(X<1.14)&(Y>1.03)&(Y<1.15)]=1                                                                   # la sombra del espejo
    f=bal&(NY>.6)&(Y<piso(X)+.03);k=np.nonzero(f)[0];c=((Z[k]+.76)/.004).astype(int);q=k[(np.abs(X[k]+1.39)>.45)&(X[k]<-.4)&(X[k]>-2.35)];cq=((Z[q]+.76)/.004).astype(int)   # las canales del piso, seguidas de punta a punta
    m=np.array([np.percentile(r[q[cq==j]],40) if (cq==j).sum()>50 else 1. for j in range(382)]);r[k]=m[np.clip(c,0,381)]
    k=np.nonzero(bal&~f)[0];r[k]=1;q=k[(Y[k]>.80)&(Y[k]<1.085)&(np.abs(NY[k])<.5)&((X[k]>-.6)|(X[k]<-2.3)|(A[k]>.68))];lado=np.abs(NZ[q])>.6;t=np.where(lado,X[q]+.04,Z[q]+.0775);r[q]=np.where(np.abs((t%.155)-.0775)<.007,.86,1)   # las costillas de las paredes
    r[(A>.79)&(X<-.27)&(Y>1.06)&(Y<1.137)&~bal]=1                                                                    # bajo la baranda
    h=(Y-piso(X))/.42;so=np.where(bal,.70+.30*np.clip(h,0,1),1)          # el balde: del color del carro, más oscuro al fondo
    q=gr*.85+s*.15;o=lin(np.clip(np.where(q>50,50+(q-50)*.35,q)*.8,7,80));g[:]=np.where(Y<.60,.05,.12)
    k=z==6;q=gr[k];o[k]=lin(np.clip(np.where(q>62,62+(q-62)*.45,q)*1.02,9,112));g[k]=.16
    k=(z==6)&(X>.84)&(X<1.14)&(Y>1.12)&(Y<1.345);o[k]=lin(np.clip(gr[k]*.55,14,46));g[k]=.35                       # espejos
    k=(z==6)&(X>.84)&(X<.95)&(NX<-.8)&(A>.835)&(Y>1.17)&(Y<1.31);o[k]=lin(np.clip(gr[k],40,120));g[k]=1
    k=z==5;q=gr[k]*.95+s[k]*.05;o[k]=lin(np.clip(q*1.15+10,40,214));g[k]=.6
    k=z==1;o[k]=lin(GRIS)*(np.power(r[k],1.9)*so[k])[:,None];g[k]=np.where(bal[k],.3,.75)
    k=z==4;q=s[k]*1.05;az=q[:,2]>q[:,0]*1.12+6;q[az]=gr[k][az]*.35;q=np.where((X[k]<-2.5)[:,None]&(A[k]<.2)[:,None],q*[1.05,.45,.45],q);o[k]=lin(np.clip(q,0,250));g[k]=.8
    k=z==3;q=s[k]*.5+gr[k]*.5;o[k]=lin(np.clip((q-18)*.88+10,9,132)*np.array([.95,1.0,1.02]));g[k]=1
    k=(z==3)&(X>1.2)&(dist(np.c_[A,Y],PARAB)>-.05)&((v>62)&(Y<1.215)|(X>1.33+.0*A));o[k]=lin(np.clip(gr[k]*.6,8,40));g[k]=.12    # plumas y rejilla
    k=np.nonzero((z==3)&(X>.6))[0];d=np.minimum(dist(np.c_[A[k],Y[k]],PARAB),9);q=k[(d<.020)];o[q]=lin(11);g[q]=.4
    k=np.nonzero((z==3)&(X<0))[0];d=dist(np.c_[A[k],Y[k]],LUNETA);q=k[d<.016];o[q]=lin(11);g[q]=.4
    k=np.nonzero(z==7)[0];d=dist(p[k][:,:2],VENT);q=s[k]*.5+gr[k]*.5;ad=d>.017;c=np.where(ad[:,None],np.clip((q-18)*.95+10,9,120)*np.array([.95,1.0,1.02]),13);o[k]=lin(c);g[k]=np.where(ad,1,.45)
    # llantas: sin la luz de arriba pintada, que al girar daría vueltas con ellas
    k=np.nonzero(pi==2)[0];x,y=X[k]-XR[0][0],Y[k]-XR[0][1];ra=np.hypot(x,y);go=ra>.232;f=.03;t=cKDTree(np.c_[x,y,Z[k],NX[k]*f,NY[k]*f,NZ[k]*f][::2]);q0=gr[k,0][::2]
    def vuelta(n):  # cada punto toma el promedio de los iguales al girar, y con eso se va la luz y queda limpio
        q=[]
        for j in range(n):
            co,si=np.cos(j*2*np.pi/n),np.sin(j*2*np.pi/n);e,i=t.query(np.c_[x*co-y*si,x*si+y*co,Z[k],(NX[k]*co-NY[k]*si)*f,(NX[k]*si+NY[k]*co)*f,NZ[k]*f],k=3,workers=-1);q.append(q0[i].mean(1))
        q=np.sort(q,0);c=max(1,n//6);return q[c:n-c].mean(0)
    q=np.where(ra<.112,vuelta(6),vuelta(16));q=np.where(go,30*np.clip(q/np.maximum(np.median(q[go]),8),.55,1.5),np.clip((q-14)*1.22,7,205))[:,None]*np.array([1,1,1.01]);o[k]=lin(np.clip(q,3,225));g[k]=np.where(go,.05,.5)
    MASC['m']=(z==1).astype(np.float32);return o.astype(np.float32),g.astype(np.float32)
# lo que alumbra, como manchas limpias sobre el lente (|z|, y): el faro redondo y el cocuyo de al lado; atrás, los dos rojos
_c=lambda x,y,r,s,n=14:np.array([(x+r*np.cos(a),y+s*np.sin(a)) for a in np.arange(n)*2*np.pi/n])
LENTES=dict(head=[_c(.683,.925,.078,.066),np.array([(.508,.918),(.565,.916),(.566,.970),(.512,.968)])],
 tail=[np.array([(.722,.905),(.838,.905),(.815,1.06),(.722,1.06)]),np.array([(.826,.772),(.858,.772),(.852,.885),(.826,.885)])])
def lente(B,k,paso=.024,alto=.004):  # recorta cada mancha y la acuesta sobre la carrocería, mirando desde adelante (o desde atrás)
    from scipy.spatial import Delaunay
    d=1 if k=='head' else -1;P=B[...,:3];c=P.mean(1);out=[]
    for pol in LENTES[k]:
        q=np.roll(pol,-1,0);bor=np.concatenate([a+(b-a)*np.linspace(0,1,max(1,int(np.ceil(np.hypot(*(b-a))/paso-.3))),endpoint=False)[:,None] for a,b in zip(pol,q)])
        g=np.stack(np.meshgrid(*[np.arange(pol[:,i].min(),pol[:,i].max(),paso) for i in(0,1)]),-1).reshape(-1,2);lj=np.hypot(*(g[:,None]-bor[None]).transpose(2,0,1)).min(1)
        g=np.concatenate([bor,g[(dist(g,pol)>0)&(lj>paso*.55)]]);t=Delaunay(g).simplices;m=g[t].mean(1);t=t[dist(m,pol)>0]
        for s in(1,-1):
            T=P[(d*c[:,0]>1.95)&(s*c[:,2]>.44)&(c[:,1]>.70)&(c[:,1]<1.2)];A=T[:,0][:,[2,1]];u=T[:,1][:,[2,1]]-A;v=T[:,2][:,[2,1]]-A;D=u[:,0]*v[:,1]-u[:,1]*v[:,0];D[abs(D)<1e-12]=1e-12
            w=g[:,None]*[s,1]-A[None];a=(w[...,0]*v[:,1]-w[...,1]*v[:,0])/D;b=(u[:,0]*w[...,1]-u[:,1]*w[...,0])/D;x=T[:,0,0]+a*(T[:,1,0]-T[:,0,0])+b*(T[:,2,0]-T[:,0,0]);x=np.where((a>=-1e-6)&(b>=-1e-6)&(a+b<=1+1e-6),x*d,-9).max(1)
            print('luz',k,s,x.min().round(3),x.max().round(3));assert (x>1.95).all(),(k,s,'la mancha se sale de la carrocería')
            p=np.c_[(x+alto)*d,g[:,1],g[:,0]*s];r=p[t];n=np.cross(r[:,1]-r[:,0],r[:,2]-r[:,0]);f=n[:,0]*d<0;r[f]=r[f][:,::-1];n[f]*=-1;n/=np.linalg.norm(n,axis=1,keepdims=True);o=np.zeros((len(r),3,8));o[...,:3]=r;o[...,3:6]=n[:,None];out.append(o)
    return np.concatenate(out)
