# Qué es cada punto del dibujo y de qué color queda. La forma y el dibujo son los de Tripo; aquí la pintura queda pareja (Tripo le dejó
# pintados los reflejos del estudio) y solo conserva las líneas de las latas. La carrocería sale en gris 222 y marcada en la máscara: el
# juego le pone el color. Como el original es azul, el color mismo dice qué es lata y qué no, y los contornos de medidas.py, dónde mirar.
import numpy as np
from scipy.spatial import cKDTree
from medidas import *
GRIS=222;MASC={}
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
ORLA=None
def zonas(p,s,pi):  # 0 lo negro y los bajos, 1 pintura, 3 vidrio, 4 luces, 5 cromo, 6 plásticos, 7 ventanas del costado, 8 canaletas del techo
    global ORLA;ORLA=np.zeros(len(p),np.float32)
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);NA=NZ*np.sign(Z);v=s.max(1);R,G,B=s.T;z=np.ones(len(p),np.int8);r=np.min([np.hypot(X-x,Y-y) for x,y in XR],0);az=(B-R)/(v+12);azul=az>.36;ZY=np.c_[A,Y];XY=np.c_[X,Y];XZ=np.c_[X,A]
    def den(m,q,pol,a=.012,b=-.012): k=np.nonzero(m)[0];d=dist(q[k],pol);return k[(d>a)|(d>b)&~azul[k]]
    lado=NA>np.abs(NX)*1.1  # lo que mira más hacia el costado que hacia adelante o atrás
    # los bajos y los guardafangos por dentro
    z[(Y<.40)&~azul&(v<92)]=0;z[(NY<-.75)&(Y<.27)]=0;z[(Y<.17)]=0;z[(r<.330)&(Y<.70)]=0;z[(r<.395)&(Y<.70)&~azul&(v<110)]=0;z[(r<.40)&(Y<.70)&(A<.69)]=0;z[(A<.62)&(Y<.55)&(np.abs(X)<1.40)]=0
    # la trompa
    f=(X>1.15)&(NX>-.35);k=np.concatenate([den(f&~lado&(X>1.45)&(Y>.32)&(Y<.93)|(X>1.18)&~lado&(A>.40)&(Y>.70)&(Y<.93),ZY,TROMPA),den(f&lado&(Y>.67)&(Y<.93),XY,FARO_L),np.nonzero((X>1.62)&(A<.50)&(Y>.34)&(Y<.80))[0][dist(ZY[(X>1.62)&(A<.50)&(Y>.34)&(Y<.80)],TROMPA)>.012]]);z[k]=np.where(v[k]>104,5,6)
    d=np.where(lado[k],dist(XY[k],FARO_L),dist(ZY[k],FARO));z[k[(d>-.004)&(Y[k]>.67)]]=4
    k=np.concatenate([den(f&~lado&(Y>.26)&(Y<.54),ZY,MARCO,.010,-.006),den(f&lado&(X>1.55)&(Y>.27)&(Y<.54),XY,MARCO_L,.010,-.006)]);z[k]=np.where(v[k]>112,5,6);z[k[(dist(ZY[k],DIA)>-.002)&(v[k]>62)|(dist(ZY[k],CRUCE)>-.002)]]=4
    # la cola
    f=(X<-1.38)&(NX<.35);k=den((X<-1.40)&~lado&~((NY>.5)&(Y>1.355))&(Y>1.03)&(Y<1.385),ZY,LUNETA);z[k]=np.where(dist(ZY[k],VIDRIO)>0,3,6);z[k[(Y[k]>1.33)&(A[k]<.19)&(R[k]-B[k]>25)]]=4
    k=np.concatenate([den(f&lado&(Y>1.02)&(Y<1.41),XY,ALETA_L),den(f&(NY>=.62)&(Y>1.28)&(X<-1.38),XZ,ALETA_T)]);z[k]=6
    k=np.nonzero(f&(Y>.70)&(Y<1.075)&(A>.44))[0];d=np.where(lado[k],dist(XY[k],FAROT_L),dist(ZY[k],FAROT));k=k[(d>.012)|(d>-.014)&((R[k]-B[k]>25)|~azul[k])];z[k]=4
    k=den(f&(Y>.38)&(Y<.59)&(A>.55),ZY,REFLE,.006,-.008);z[k]=4
    k=den(f&(Y<.32)&(X<-1.40),ZY,BAJO);z[k]=0
    # parabrisas visto desde arriba, con los limpiaparabrisas
    k=den((NY>.10)&(X>.22)&(X<1.17)&(Y>.95)&(A<.70),XZ,PARAB);z[k]=3;k=np.nonzero((X>.90)&(X<1.17)&(Y>.99)&(Y<1.10)&(A<.68)&~azul&(v<85)&(z==1))[0];z[k]=6
    ca=np.abs(A-np.where(Z>0,0,.013)-np.interp(X,CANAL[:,0],CANAL[:,1]));z[(Y>1.33)&(NY>.4)&(X>-1.445)&(X<.255)&(ca<.0135)]=8
    # el costado
    k=np.nonzero((Y>.92)&(Y<1.385)&(X>-1.30)&(X<.85)&(A>.50)&(A<piel_z(Y)+np.where((X>.40)&~((X>.60)&(Y>1.065)),.030,.055)))[0];d=dist(XY[k],VENT);k=k[(d>.010)|(d>-.010)&~azul[k]];z[k]=7
    k=np.nonzero((X>.42)&(X<.67)&(A>.70)&(Y>.94)&(Y<1.14)&(A>piel_z(Y)+.030))[0];z[k]=np.where(azul[k]|(az[k]>.27),1,np.where((NX[k]<-.55)&(Y[k]>.99),3,6))
    z[pi==2]=0
    # los bordes, parejos: cada punto se queda con lo que son la mayoría de sus vecinos
    for lejos in(False,True):
        q=np.nonzero((pi!=2)&((pi==3)==lejos))[0]
        if not len(q): continue
        N_=p[:,3:]*.006;a=q;t=cKDTree(np.c_[p[a,:3],N_[a]]);e,i=t.query(np.c_[p[q,:3],N_[q]],k=48,workers=-1);za=z[a][i];w=np.exp(-(e/(.012 if lejos else .005))**2/2)+1e-9;f=((za!=1)*w).sum(1)/w.sum(1);ORLA[q]=f;c=(z[q]==1)&(f>.5);d=(z[q]!=1)&(f<.5);z[q[d]]=1
        j=np.nonzero(c)[0];b=za[j];T=[0,3,4,5,6,7,8];n=np.stack([(b==t_).sum(1) for t_ in T],1).argmax(1);z[q[j]]=np.array(T)[n]
    z[(NY>.40)&(Y>.255)&(Y<.315)&(A>.55)&(np.abs(X)<1.05)&((pi!=2)&(pi!=3))]=8  # el filo del estribo que mira para arriba queda a la sombra de la puerta
    return z
def _media(p,v,k,na,nc,rng,vec):  # el tono de la vecindad de cada punto
    a=rng.choice(k,min(len(k),na),False);t=cKDTree(p[a,:3]);ce=a[:nc];me=np.median(v[a][t.query(p[ce,:3],k=vec,workers=-1)[1]],1);e,i=cKDTree(p[ce,:3]).query(p[k,:3],k=4,workers=-1);w=1/(e+.01);return (me[i]*w).sum(1)/w.sum(1)
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);gr=s.mean(1,keepdims=True);g=np.full(len(p),.10,np.float32);z=zonas(p,s,pi);MASC['z']=z;rng=np.random.default_rng(1);r=np.ones(len(p),np.float32)
    # la pintura: cuánto se aparta cada punto del tono de su vecindad; de ahí salen las líneas de las latas
    k=np.nonzero(z==1)[0];me=_media(p,v,k,260000,26000,rng,60);r[k]=np.clip((v[k]+4)/(me+4),.12,1);r=np.where(r>.76,1,r/.76)
    r[(Y>1.28)&(A<.425)&(NY>.4)&(X<.30)]=1                                                                  # las rayas que Tripo inventó en el techo
    r[(Y>1.33)&(X<-1.455)&(NY>-.1)]=1                                                                       # y el filo del alerón
    r[(X<-1.55)&(A<.115)&(np.abs(Y-.985)<.045)|(X>1.6)&(A<.12)&(np.abs(Y-.752)<.04)]=1                      # donde van los corbatines
    r=np.where((z==1)&(ORLA>.08),np.maximum(r,.9),r);w=np.min([np.hypot(X-x,Y-y) for x,y in XR],0);r[(w<.385)&(A>.69)&(Y<.70)]=1
    q=gr;o=lin(np.clip(np.where(q>50,50+(q-50)*.35,q)*.8,7,70));o=np.repeat(o,3,1);g[:]=np.where(Y<.40,.05,.12)
    sin=lambda k,f=.12:gr[k]*(1-f)+np.where((s[k,:1]>s[k,2:]),s[k],gr[k])*f                                 # sin el azul que se refleja
    k=z==6;q=sin(k);o[k]=lin(np.clip(np.where(q>62,62+(q-62)*.35,q),8,88));g[k]=.2
    k=(z==6)&(X<-1.38)&(Y>1.0);g[k]=.55                                                                     # lo negro brillante del alerón
    k=z==5;q=sin(k,0);o[k]=lin(np.clip(q*1.06,20,228));g[k]=.65
    k=z==1;o[k]=lin(GRIS)*np.power(r[k],1.9)[:,None];g[k]=.75
    k=z==4;o[k]=lin(np.clip(np.where((s[k,:1]>s[k,2:]-4),s[k],gr[k])*1.06,0,250));g[k]=.8
    # vidrios: los que Tripo pintó con lo que se ve adentro, más oscuros
    k=z==3;q=gr[k];o[k]=lin(np.clip((q-20)*.62+9,9,96)*np.array([.95,1.0,1.02]));g[k]=1
    k=z==8;o[k]=lin(14);g[k]=.3
    k=z==7;q=gr[k];o[k]=lin(np.clip((q-20)*.62+9,8,96)*np.array([.95,1.0,1.02]));g[k]=1
    b=np.interp(Y,[1.0,1.37],[-.268,-.345]);a=np.interp(Y,[1.0,1.37],[-.510,-.522]);t=k&((X>a)&(X<b)|(X<-1.075)|(X>.505)&(X-.505>(1.165-Y)*0));o[t]=lin(np.clip((gr[t]-20)*.45+8,8,34));g[t]=.45  # parantes, esquina de atrás y triángulo del espejo
    # llantas: sin la luz de arriba pintada, que al girar daría vueltas con ellas
    k=np.nonzero(pi==2)[0];x,y=X[k]-XR[0][0],Y[k]-XR[0][1];ra=np.hypot(x,y);go=ra>ARO;f=.03;t=cKDTree(np.c_[x,y,Z[k],NX[k]*f,NY[k]*f,NZ[k]*f][::2]);q0=gr[k,0][::2];q=[]
    for j in range(5):  # cinco pares de rayos iguales: cada punto toma el promedio de los cinco, y con eso se va la luz y queda limpio
        co,si=np.cos(j*np.pi/2.5),np.sin(j*np.pi/2.5);e,i=t.query(np.c_[x*co-y*si,x*si+y*co,Z[k],(NX[k]*co-NY[k]*si)*f,(NX[k]*si+NY[k]*co)*f,NZ[k]*f],k=3,workers=-1);q.append(q0[i].mean(1))
    q=np.sort(q,0)[1:4].mean(0);cen=(ra<.078)&(NZ[k]>.3)&(Z[k]>CZ-.02);q=np.where(cen,gr[k,0],q)          # las cuatro tuercas no se reparten entre cinco: el centro queda como vino
    q=np.where(go,30*np.clip(q/np.maximum(np.median(q[go]),8),.55,1.5),np.clip((q-12)*1.12,7,212))[:,None]*np.array([1,1,1.01]);w=(NZ[k]>.5)&(Z[k]>CZ-.02)
    # la tapa del centro con su corbatín
    m=w&(ra<.021);q[m]=(188,190,193);m=w&((np.abs(x)<.0045)&(np.abs(y)<.0052)|(np.abs(x-y*.4)<.0125)&(np.abs(y)<.0030));q[m]=(196,150,60)
    o[k]=lin(np.clip(q,3,225));g[k]=np.where(go,.05,.6)
    MASC['m']=(z==1).astype(np.float32);return o.astype(np.float32),g.astype(np.float32)
ARO=.208  # donde termina el aro y empieza la goma
# lo que alumbra, como manchas limpias sobre el lente (|z|, y): los dos proyectores y las luces de día; atrás, lo rojo y la tercera luz
def _c(z,y,r,n=9): t=np.arange(n)*2*np.pi/n;return np.c_[z+r*np.cos(t),y+r*np.sin(t)]
LENTES=dict(head=[_c(.638,.774,.040,12),_c(.508,.752,.027),np.array([(.722,.514),(.70,.518),(.62,.508),(.563,.485),(.519,.449),(.492,.402),(.459,.363),(.472,.358),(.488,.371),(.526,.409),(.551,.444),(.582,.474),(.62,.495),(.66,.503),(.716,.503)])],
 tail=[np.array([(.542,.998),(.572,1.028),(.62,1.049),(.652,1.050),(.684,1.034),(.715,1.004),(.735,.955),(.572,.945),(.556,.968)]),np.array([(.676,.925),(.742,.930),(.713,.852),(.684,.795),(.647,.770),(.622,.766),(.650,.810),(.668,.862)]),np.array([(.002,1.346),(.135,1.345),(.135,1.363),(.002,1.364)])])
def lente(B,k,paso=.024,alto=.004):  # recorta cada mancha y la acuesta sobre la carrocería, mirando desde adelante (o desde atrás)
    from scipy.spatial import Delaunay
    d=1 if k=='head' else -1;P=B[...,:3];c=P.mean(1);out=[]
    for pol in LENTES[k]:
        q=np.roll(pol,-1,0);bor=np.concatenate([a+(b-a)*np.linspace(0,1,max(1,int(np.ceil(np.hypot(*(b-a))/paso-.3))),endpoint=False)[:,None] for a,b in zip(pol,q)])
        g=np.stack(np.meshgrid(*[np.arange(pol[:,i].min(),pol[:,i].max(),paso) for i in(0,1)]),-1).reshape(-1,2);lj=np.hypot(*(g[:,None]-bor[None]).transpose(2,0,1)).min(1)
        g=np.concatenate([bor,g[(dist(g,pol)>0)&(lj>paso*.55)]]);t=Delaunay(g).simplices;m=g[t].mean(1);t=t[dist(m,pol)>0]
        for s in(1,-1):
            T=P[(d*c[:,0]>1.38)&(s*c[:,2]>-.05)&(c[:,1]>.30)&(c[:,1]<1.42)];A=T[:,0][:,[2,1]];u=T[:,1][:,[2,1]]-A;v=T[:,2][:,[2,1]]-A;D=u[:,0]*v[:,1]-u[:,1]*v[:,0];D[abs(D)<1e-12]=1e-12
            w=g[:,None]*[s,1]-A[None];a=(w[...,0]*v[:,1]-w[...,1]*v[:,0])/D;b=(u[:,0]*w[...,1]-u[:,1]*w[...,0])/D;x=T[:,0,0]+a*(T[:,1,0]-T[:,0,0])+b*(T[:,2,0]-T[:,0,0]);x=np.where((a>=-1e-6)&(b>=-1e-6)&(a+b<=1+1e-6),x*d,-9).max(1)
            print('luz',k,s,x.min().round(3),x.max().round(3));assert (x>1.40).all(),(k,s,'la mancha se sale de la carrocería')
            p=np.c_[(x+alto)*d,g[:,1],g[:,0]*s];r=p[t];n=np.cross(r[:,1]-r[:,0],r[:,2]-r[:,0]);f=n[:,0]*d<0;r[f]=r[f][:,::-1];n[f]*=-1;n/=np.linalg.norm(n,axis=1,keepdims=True);o=np.zeros((len(r),3,8));o[...,:3]=r;o[...,3:6]=n[:,None];out.append(o)
    return np.concatenate(out)
