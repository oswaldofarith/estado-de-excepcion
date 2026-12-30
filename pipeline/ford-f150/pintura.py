# Qué es cada punto del dibujo y de qué color queda. La forma y el dibujo son los de Tripo; aquí la pintura queda pareja (Tripo le dejó
# pintados los reflejos del estudio) y solo conserva las líneas de las latas. La carrocería sale en gris 222 y marcada en la máscara: el
# juego le pone el color.
import numpy as np
from scipy.spatial import cKDTree
from medidas import *
GRIS=222;FABRICA=(96,99,104);MASC={}
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
def zonas(p,s,pi):  # 0 lo negro y los bajos, 1 pintura, 3 vidrio, 4 luces, 5 cromo, 6 balde y plásticos, 7 caucho y marco de las ventanas
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);sg=np.sign(Z);NA=NZ*sg;v=s.max(1);R,G,B=s.T;z=np.ones(len(p),np.int8);I=lambda t,q:np.interp(t,q[:,0],q[:,1]);r=np.min([np.hypot(X-x,Y-y) for x,y in XR],0)
    z[(Y<np.where(X<-1.0,.497,.462))|(NY<-.75)&(Y<1.0)]=0
    z[(r<.62)&(Y<1.0)&(NA<.45)&(np.abs(NX)<.98)&~((X>2.40)|(X<-2.3))]=0;z[(r<.60)&(Y<1.0)&(A<.93)]=0
    tr=(X>I(Y,FARO_X))&(Y<I(A,TROMPA_A))&(Y>I(A,TROMPA_B))|(X>2.325)&(Y<I(A,DEFENSA));z[tr]=np.where(v[tr]>88,5,6);z[(X>2.3)&(Y<.405)&(A>.4)|(X>2.3)&(Y<.375)]=6
    fa=tr&(Y>.78)&(A>.712);z[fa]=4;z[tr&(Y>.575)&(Y<.665)&(A>.64)&(A<.88)]=4
    z[(X<-2.69)&(Y<.745)]=5;z[(X<-2.69)&((Y<.745)&(v<92)|(Y>.735)&(Y<.757)&(A<.86)|(Y<.47)&(v<150))]=6
    pil=(X<I(Y,PILOTO_X))&(Y>.862)&(Y<1.245)&(A>.853);z[pil]=4
    bed=(X<-.985)&(X>-2.765)&(Y>.86)&((A<.905)&(Y<1.42)&~(NA>.6)|(Y>1.366)|(NA<-.3)&(Y>.9)|(A<.86)&(Y<1.40));z[bed]=6;z[(X<-2.74)&(X>-2.90)&(Y>1.378)&(NY>.55)]=6
    z[(X<-2.78)&(Y>1.268)&(Y<1.374)&(np.abs(Z+.012)<.128)]=6                                                 # la manija de la compuerta
    k=np.nonzero((Y>1.24)&(Y<1.86)&(A>.62)&(X>-.76)&(X<1.28)&(A<piel_z(Y)+np.where(X>.88,.028,.055)))[0];dv=dist(p[k][:,:2],VENT);z[k[dv>0]]=7
    par=(X>.75)&(X<1.80)&(NY>.25)&(dist(np.c_[A,Y],PARAB)>0)|(X>1.38)&(X<I(A,np.array([(0,1.757),(.3,1.722),(.6,1.652),(.86,1.578)])))&(A<.862)&(Y>1.30)&(Y<1.47);z[par]=3
    lun=(X<-.86)&(X>-1.06)&(dist(np.c_[A,Y],LUNETA)>0);z[lun]=3
    tl=np.array([(-1,1.858),(.236,1.858),(.232,1.872),(.200,1.913),(-1,1.916)]);q=np.nonzero((X<-.86)&(A<.25)&(Y>1.84)&(Y<1.93)&(NX<.2))[0];d=dist(np.c_[A[q],Y[q]],tl);z[q[d>-.006]]=6;z[q[d>0]]=4
    fi=k[(np.abs(Y[k]-I(X[k],FILO))<.0115)&(X[k]>-.728)&(X[k]<1.035)];z[fi]=5
    for x0,x1,y0,y1 in MANIJAS: a,b=np.abs(X-(x0+x1)/2)-(x1-x0)/2+.024,np.abs(Y-(y0+y1)/2)-(y1-y0)/2+.024;m=(np.hypot(a.clip(0),b.clip(0))<.020)&(A>.985);z[m]=np.where(v[m]>98,5,6)
    esp=(X>.90)&(X<1.24)&(Y>1.24)&(Y<1.52)&(A>piel_z(Y)+np.where(X>1.12,.035,.05))&((X<1.12)|(Y<1.36)|(A>piel_z(Y)+.13));z[esp]=np.where(v[esp]>98,5,6)
    es=(Y<.415)&(A>.80)&(X>-1.02)&(X<1.40);z[es]=np.where((np.abs(X[es]-.18)<1.03)&(NY[es]<.75),5,6)
    z[(Y>1.925)&(np.abs(A-.43)<.062)&(X>-.90)&(X<-.655)]=6                                                    # las dos aletitas del techo
    z[pi==2]=0;return z
def _media(p,v,k,na,nc,rng,vec):  # el tono de la vecindad de cada punto
    a=rng.choice(k,min(len(k),na),False);t=cKDTree(p[a,:3]);ce=a[:nc];me=np.median(v[a][t.query(p[ce,:3],k=vec,workers=-1)[1]],1);e,i=cKDTree(p[ce,:3]).query(p[k,:3],k=4,workers=-1);w=1/(e+.01);return (me[i]*w).sum(1)/w.sum(1)
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);gr=s.mean(1,keepdims=True);g=np.full(len(p),.10,np.float32);z=zonas(p,s,pi);rng=np.random.default_rng(1);r=np.ones(len(p),np.float32);cerca=pi!=3
    # la pintura: cuánto se aparta cada punto del tono de su vecindad; de ahí salen las líneas de las latas
    k=np.nonzero(z==1)[0];me=_media(p,v,k,260000,26000,rng,60);r[k]=np.clip((v[k]+4)/(me+4),.12,1);r=np.where(r>.76,1,r/.76)
    te=(Y>1.84)&(NY>.6)&(X<.95)&(X>-.90);sr=dist_sunroof(X,Z);r[te&(X>-.015)&(A<.66)]=1;r[te&(X<=-.015)]=np.clip(r[te&(X<=-.015)]*1.0,.5,1.06)
    r[(X<-2.8)&(A<LETRAS[0]+.02)&(Y>LETRAS[1]-.01)&(Y<LETRAS[2]+.012)]=1;r[(A>.95)&(X>1.34)&(X<1.555)&(Y>.925)&(Y<1.25)]=1
    q=gr*.85+s*.15;o=lin(np.clip(np.where(q>50,50+(q-50)*.35,q)*.8,7,80));g[:]=np.where(Y<.60,.05,.12)
    k=z==6;q=gr[k]*.85+s[k]*.15;o[k]=lin(np.clip(np.where(q>62,62+(q-62)*.4,q),9,104));g[k]=.16
    k=(z==6)&(X<-.985)&(X>-2.90)&(Y>.86);o[k]=lin(np.clip(gr[k]*.62,14,64));g[k]=.10                           # el balde
    k=(z==6)&(Y>1.925)&(X>-.90)&(X<-.6);o[k]=lin(26);g[k]=.3
    k=z==5;q=gr[k]*.92+s[k]*.08;o[k]=lin(np.clip(q*1.06,22,222));g[k]=.65
    k=(z==5)&(Y<.415)&(X>-1.02)&(X<1.40);o[k]=lin(np.where(NZ[k]*np.sign(Z[k])>.3,158,96))[:,None];g[k]=.5    # los estribos
    fi=(z==5)&(A>.80)&(A<1.0)&(Y>1.24)&(Y<1.45)&(X<1.035)&(np.abs(Y-np.interp(X,*FILO.T))<.0115);o[fi]=lin(196+22*np.clip((Y[fi]-np.interp(X[fi],*FILO.T))/.0115,-1,1))[:,None]
    k=z==1;o[k]=lin(GRIS)*np.power(r[k],1.9)[:,None];g[k]=.75
    k=z==4;o[k]=lin(np.clip(s[k]*1.05,0,250));g[k]=.8
    # vidrios: los que Tripo pintó con lo que se ve adentro, más oscuros
    k=z==3;q=s[k]*.5+gr[k]*.5;o[k]=lin(np.clip((q-18)*.88+10,9,132)*np.array([.95,1.0,1.02]));g[k]=1
    k=(z==3)&(X>1.36)&(Y<1.475);k[k]&=(gr[k,0]<62)|(dist(np.c_[A[k],Y[k]],PARAB)<.004);o[k]=lin(np.clip(gr[k]*.6,8,40));g[k]=.12                          # plumas y rejilla
    k=np.nonzero(z==7)[0];d=dist(p[k][:,:2],VENT);x,y=X[k],Y[k];ad=(d>.017)&(((x>.222)&(x<1.06-(y-1.25)*.10))|(x<-.036));q=s[k]*.5+gr[k]*.5;c=np.where(ad[:,None],np.clip((q-18)*np.where(x>0,.62,.95)[:,None]+10,9,120)*np.array([.95,1.0,1.02]),13);c[(np.abs(x-.0915)<.0025)]=3;o[k]=lin(c);g[k]=np.where(ad,1,.45)
    k=te&(sr>-.007)&(pi!=2);o[k]=lin(np.where(sr[k]<.006,7,np.clip(24+10*np.sin(X[k]*5+Z[k]*2.2),16,34)))[:,None]*np.array([.95,1,1.05]);g[k]=np.where(sr[k]<.006,.2,1);z[k]=3   # el techo de vidrio
    # llantas: sin la luz de arriba pintada, que al girar daría vueltas con ellas
    k=np.nonzero(pi==2)[0];x,y=X[k]-XR[0][0],Y[k]-XR[0][1];ra=np.hypot(x,y);go=ra>.273;f=.03;t=cKDTree(np.c_[x,y,Z[k],NX[k]*f,NY[k]*f,NZ[k]*f][::2]);q0=gr[k,0][::2];q=[]
    for j in range(6):  # seis rayos iguales: cada punto toma el promedio de los seis, y con eso se va la luz y queda limpio
        co,si=np.cos(j*np.pi/3),np.sin(j*np.pi/3);e,i=t.query(np.c_[x*co-y*si,x*si+y*co,Z[k],(NX[k]*co-NY[k]*si)*f,(NX[k]*si+NY[k]*co)*f,NZ[k]*f],k=3,workers=-1);q.append(q0[i].mean(1))
    q=np.sort(q,0)[1:5].mean(0);q=np.where(go,30*np.clip(q/np.maximum(np.median(q[go]),8),.55,1.5),np.clip((q-12)*1.18,7,212))[:,None]*np.array([1,1,1.01]);w=(NZ[k]>.5)&(Z[k]>.9)
    d=np.hypot(x/.030,y/.0135);q[w&(d<1)]=(205,207,210);q[w&(d<.84)]=(24,42,104);o[k]=lin(np.clip(q,3,225));g[k]=np.where(go,.05,.6)
    MASC['m']=(z==1).astype(np.float32);return o.astype(np.float32),g.astype(np.float32)
# lo que alumbra, como manchas limpias sobre el lente (|z|, y): los dos proyectores y la C de adelante; atrás, los dos rojos
LENTES=dict(head=[np.array([(.757,1.005),(.872,1.005),(.872,1.098),(.757,1.098)]),np.array([(.757,.842),(.872,.842),(.872,.948),(.757,.948)]),np.array([(.918,.822),(.936,.83),(.950,.93),(.957,1.06),(.950,1.145),(.915,1.145),(.922,1.0)])],
 tail=[np.array([(.868,.882),(.982,.882),(.984,.992),(.868,.992)]),np.array([(.868,1.122),(.972,1.122),(.965,1.226),(.868,1.226)])])
def lente(B,k,paso=.024,alto=.004):  # recorta cada mancha y la acuesta sobre la carrocería, mirando desde adelante (o desde atrás)
    from scipy.spatial import Delaunay
    d=1 if k=='head' else -1;P=B[...,:3];c=P.mean(1);out=[]
    for pol in LENTES[k]:
        q=np.roll(pol,-1,0);bor=np.concatenate([a+(b-a)*np.linspace(0,1,max(1,int(np.ceil(np.hypot(*(b-a))/paso-.3))),endpoint=False)[:,None] for a,b in zip(pol,q)])
        g=np.stack(np.meshgrid(*[np.arange(pol[:,i].min(),pol[:,i].max(),paso) for i in(0,1)]),-1).reshape(-1,2);lj=np.hypot(*(g[:,None]-bor[None]).transpose(2,0,1)).min(1)
        g=np.concatenate([bor,g[(dist(g,pol)>0)&(lj>paso*.55)]]);t=Delaunay(g).simplices;m=g[t].mean(1);t=t[dist(m,pol)>0]
        for s in(1,-1):
            T=P[(d*c[:,0]>2.2)&(s*c[:,2]>.5)&(c[:,1]>.70)&(c[:,1]<1.3)];A=T[:,0][:,[2,1]];u=T[:,1][:,[2,1]]-A;v=T[:,2][:,[2,1]]-A;D=u[:,0]*v[:,1]-u[:,1]*v[:,0];D[abs(D)<1e-12]=1e-12
            w=g[:,None]*[s,1]-A[None];a=(w[...,0]*v[:,1]-w[...,1]*v[:,0])/D;b=(u[:,0]*w[...,1]-u[:,1]*w[...,0])/D;x=T[:,0,0]+a*(T[:,1,0]-T[:,0,0])+b*(T[:,2,0]-T[:,0,0]);x=np.where((a>=-1e-6)&(b>=-1e-6)&(a+b<=1+1e-6),x*d,-9).max(1)
            print('luz',k,s,x.min().round(3),x.max().round(3));assert (x>2.0).all(),(k,s,'la mancha se sale de la carrocería')
            p=np.c_[(x+alto)*d,g[:,1],g[:,0]*s];r=p[t];n=np.cross(r[:,1]-r[:,0],r[:,2]-r[:,0]);f=n[:,0]*d<0;r[f]=r[f][:,::-1];n[f]*=-1;n/=np.linalg.norm(n,axis=1,keepdims=True);o=np.zeros((len(r),3,8));o[...,:3]=r;o[...,3:6]=n[:,None];out.append(o)
    return np.concatenate(out)
