# Qué es cada punto del dibujo y de qué color queda, en las dos versiones. La forma y el dibujo son los de Tripo; aquí la pintura queda pareja
# (Tripo le dejó pintados los reflejos del estudio) y solo conserva las líneas de las latas. En el Aveo de calle la carrocería sale en gris 222 y
# marcada en la máscara: el juego le pone el color. En el taxi sale ya amarilla. Como el original es azul, el color mismo dice qué es lata y qué no.
import numpy as np
from scipy.spatial import cKDTree
from medidas import *
GRIS=222;AMARILLO=(246,190,30);FABRICA=(24,84,156);MASC={}
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
ORLA=None
def zonas(p,s,pi):  # 0 lo negro y los bajos, 1 pintura, 3 vidrio, 4 luces y lo que queda tal cual, 5 cromo, 6 plásticos, 7 ventanas, 8 canal del techo
    global ORLA;ORLA=np.zeros(len(p),np.float32)
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);R,G,B=s.T;z=np.ones(len(p),np.int8);r=np.min([np.hypot(X-x,Y-y) for x,y in XR],0);az=(B-R)/(v+12);azul=az>.42;ZY=np.c_[A,Y];XY=np.c_[X,Y];XZ=np.c_[X,A]
    def den(m,q,pol,a=.012,b=-.004): k=np.nonzero(m)[0];d=dist(q[k],pol);return k[(d>a)|(d>b)&~azul[k]]
    # los bajos y los guardafangos por dentro
    z[(Y<.40)&~azul&(v<92)]=0;z[(NY<-.75)&(Y<.45)]=0;z[(Y<.19)]=0;z[(r<.334)&(Y<.80)]=0;z[(r<.365)&(Y<.80)&~azul]=0;z[(r<.42)&(Y<.80)&(A<.775)&(np.abs(X)<1.90)]=0;z[(A<.70)&(Y<.62)&(np.abs(X)<1.62)]=0
    # la trompa
    f=(X>1.42)&(NX>-.2)&(r>.34);k=den(f&(X>1.75)&(Y>.57)&(Y<.82),ZY,PARR);z[k]=np.where(v[k]>96,5,6);z[k[(R[k]-B[k]>45)&(A[k]<.12)]]=4;z[k[(np.abs(Y[k]-.697)<.018)&(A[k]<.074)|(np.abs(Y[k]-.697)<.030)&(A[k]<.030)]]=4
    k=np.nonzero((X>1.58)&(r>.34)&(A>.42)&(Y>.64)&(Y<.85)&(NX>-.45))[0];d=dist(ZY[k],FARO);z[k[(d>.004)|(d>-.006)&~azul[k]]]=4;k=np.nonzero(f&(X<1.95)&(A>.70)&(Y>.655)&(Y<.87)&(NX<=.30))[0];d=dist(XY[k],FARO_L);z[k[(d>.004)|(d>-.006)&~azul[k]]]=4
    k=den(f&(X>1.75)&(A>.40)&(Y>.29)&(Y<.43),ZY,HUECO);z[k]=np.where(v[k]>105,5,6);z[k[np.hypot(A[k]-.602,Y[k]-.363)<.048]]=4
    k=den(f&(X>1.75)&(Y>.29)&(Y<.43),ZY,TOMA);z[k]=6;z[den(f&(Y<.26),ZY,BAJO_F)]=0
    # la cola
    f=(X<-1.60)&(NX<.25)&(r>.34);k=den(f&(X<-1.80)&(Y>.88)&(Y<.96),ZY,MOLD);z[k]=5;k=np.nonzero(f&(Y>.74)&(Y<1.06)&(NX<-.15))[0];d=dist(ZY[k],FAROT);z[k[(d>.004)|(d>-.006)&~azul[k]]]=4
    k=np.nonzero(f&(A>.62)&(Y>.74)&(Y<1.06)&(NX>-.40))[0];d=dist(XY[k],FAROT_L);z[k[(d>.004)|(d>-.006)&~azul[k]]]=4
    k=np.nonzero(f&(X<-1.80))[0];z[k[~azul[k]&(A[k]<.095)&(np.abs(Y[k]-.997)<.035)&(R[k]>B[k])]]=4;m=(A[k]<.1625)&(np.abs(Y[k]-.8005)<.0725);z[k[m]]=4;z[k[~azul[k]&(np.hypot(Z[k]-.247,Y[k]-.742)<.017)]]=5
    z[den(f&(Y<.35),ZY,BAJO_T)]=0;k=np.nonzero((X<-1.55)&(Y<.33)&(A>.25)&(A<.70)&~azul&(v>95))[0];z[k]=5  # el tubo de escape
    # techo, parabrisas y vidrio de atrás, vistos desde arriba
    k=den((NY>.15)&(X>.30)&(X<1.32)&(Y>.90)&(A<.72),XZ,PARAB,.010);k=k[dist(XZ[k],PARAB)>0];z[k]=3;k=np.nonzero((X>.95)&(X<1.36)&(Y>.90)&(Y<1.10)&(A<.72)&~azul&(v<85)&(z==1))[0];z[k]=6
    k=den((X<-1.02)&(X>-1.75)&(Y>1.06)&(A<.66)&(NY>-.1),XZ,LUNETA,.010);k=k[dist(XZ[k],LUNETA)>0];z[k]=3
    ca=np.abs(A-np.interp(X,CANAL[:,0],CANAL[:,1]));z[(Y>1.36)&(NY>.5)&(X>-1.10)&(X<.44)&(z!=3)&((ca<.009)|(ca<.024)&(az<.30))]=8
    # el costado
    k=np.nonzero((Y>.90)&(Y<1.42)&(X>-1.16)&(X<.83)&(A>.50)&(A<piel_z(Y)+np.where(X>.45,.030,.055)))[0];d=dist(XY[k],VENT);z[k[d>0]]=7
    k=np.nonzero((X>.48)&(X<.86)&(A>.76)&(Y>.90)&(Y<1.12)&(A>piel_z(Y)+.030))[0];z[k]=np.where(azul[k]|(NY[k]>.55)&(v[k]>95)|(az[k]>.30),1,6)
    e=np.hypot((X-.972)/.0345,(Y-.780)/.0195);z[(e<1.25)&(A>.75)&(Y>.7)]=1;z[(e<1)&(A>.75)]=4  # el repetidor ovalado
    z[(r<.309)&(Y<.62)&(A>.60)&(pi!=1)]=0;z[pi>=2]=np.where(pi[pi>=2]==3,z[pi>=2],0)
    # los bordes, parejos: cada punto se queda con lo que son la mayoría de sus vecinos
    for lejos in(False,True):
        q=np.nonzero((pi<2) if not lejos else (pi==3))[0]
        if not len(q): continue
        N_=p[:,3:]*.006;a=q;t=cKDTree(np.c_[p[a,:3],N_[a]]);e,i=t.query(np.c_[p[q,:3],N_[q]],k=40,workers=-1);za=z[a][i];w=np.exp(-(e/(.012 if lejos else .0055))**2/2)+1e-9;f=((za!=1)*w).sum(1)/w.sum(1);ORLA[q]=f;c=(z[q]==1)&(f>.5);d=(z[q]!=1)&(f<.5);z[q[d]]=1
        j=np.nonzero(c)[0];b=za[j];n=np.stack([(b==t_).sum(1) for t_ in(0,3,4,5,6,7,8)],1).argmax(1);z[q[j]]=np.array([0,3,4,5,6,7,8])[n]
    return z
def _media(p,v,k,na,nc,rng,vec):  # el tono de la vecindad de cada punto
    a=rng.choice(k,min(len(k),na),False);t=cKDTree(p[a,:3]);ce=a[:nc];me=np.median(v[a][t.query(p[ce,:3],k=vec,workers=-1)[1]],1);e,i=cKDTree(p[ce,:3]).query(p[k,:3],k=4,workers=-1);w=1/(e+.01);return (me[i]*w).sum(1)/w.sum(1)
def acero(x,y):  # la rueda de acero del taxi, vista de frente: color (0-255) y brillo de cada punto, en metros desde el centro
    r=np.hypot(x,y);a=np.arctan2(y,x);sv=lambda e,b=.0012:1/(1+np.exp(-np.clip(e/b,-40,40)))  # escalón suave
    t=np.interp(r,[0,.022,.030,.032,.070,.074,.092,.110,.140,.150,.182,.186,.191,.198,.205,.2065],[176,170,150,96,158,120,186,196,176,150,146,118,176,196,150,60])
    q=np.clip(np.cos(a-2.2),-1,1);t=t+np.where((r>.074)&(r<.15),4*q,0)
    n=14;b=(a+np.pi/n)%(2*np.pi/n)-np.pi/n;u=b*r;w=r-.1665;e=np.hypot(u/.0125,w/.0098);t=t*(1-sv(1.22-e,.05)*.28);t=t+(14-t)*sv(1-e,.05)  # los huecos, con su reborde
    n=5;b=(a-np.pi/2+np.pi/n)%(2*np.pi/n)-np.pi/n;e=np.hypot(b*r,r-.050);t=t+(204-t)*sv(.0088-e);t=t+(92-t)*sv(.0048-e)  # las tuercas
    t=t+(70-t)*sv(.0016-np.abs(r-.031),.0006)
    go=r>.2065;t=np.where(go,np.interp(r,[.2065,.212,.222,.255,.285,.300,.307],[12,20,26,31,28,22,18]),t);g=np.where(go,.05,.42);return t,g
def pinta(p,s,pi):  # color de calle, brillo y color de taxi
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);gr=s.mean(1,keepdims=True);g=np.full(len(p),.10,np.float32);z=zonas(p,s,pi);MASC['z']=z;rng=np.random.default_rng(1);r=np.ones(len(p),np.float32);ZY=np.c_[A,Y];XY=np.c_[X,Y]
    # la pintura: cuánto se aparta cada punto del tono de su vecindad; de ahí salen las líneas de las latas
    k=np.nonzero(z==1)[0];me=_media(p,v,k,260000,26000,rng,60);r[k]=np.clip((v[k]+4)/(me+4),.12,1);r=np.where(r>.70,1,r/.70)
    r=np.where((z==1)&(ORLA>.08),np.maximum(r,.9),r);w=np.min([np.hypot(X-x,Y-y) for x,y in XR],0);r[(w<.400)&(A>.78)&(Y<.80)]=1
    r[(X>1.2)&(X<1.5)&(Y>.9)]=1;ep=np.hypot((X-.972)/.0345,(Y-.780)/.0195);r[(ep<1.5)&(A>.75)]=1;r[(X<-1.6)&(A<.10)&(np.abs(Y-.997)<.04)]=1                                   # los chisgueteros borrosos y el filo del corbatín
    o=lin(np.clip(np.where(gr>50,50+(gr-50)*.35,gr)*.8,7,70));o=np.repeat(o,3,1);g[:]=np.where(Y<.45,.05,.12)
    sin=lambda k,f=.12:gr[k]*(1-f)+np.where((s[k,:1]>s[k,2:]),s[k],gr[k])*f                                 # sin el azul que se refleja
    k=z==6;q=sin(k);o[k]=lin(np.clip(np.where(q>70,70+(q-70)*.5,q),8,112));g[k]=.18
    k=z==5;q=sin(k);o[k]=lin(np.clip(q*1.08,20,222));g[k]=.6;k&=(Y<.36);o[k]=lin(np.clip(sin(k)*1.1,40,150));g[k]=.45
    k=z==1;t=np.power(r[k],1.9)[:,None];o[k]=lin(GRIS)*t;g[k]=.75
    k=z==4;o[k]=lin(np.clip(np.where((s[k,:1]>s[k,2:]-4),s[k],gr[k])*1.06,0,250));g[k]=.8
    k=(ep<1)&(A>.75)&(z==4);o[k]=lin(np.where(ep[k]>.80,150,np.where(ep[k]<.25,196,226)))[:,None]
    k=(z==4)&(X<-1.8)&(A<.17)&(Y<.88);o[k]=lin(np.where((A[k]<.157)&(np.abs(Y[k]-.8005)<.067),214,120))[:,None];g[k]=.5  # la placa, en blanco como en la lámina
    az=(s[:,2]-s[:,0])/(v+12)>.42;k=z==3;q=np.where(az[k][:,None],22,gr[k]);o[k]=lin(np.clip((q-20)*.62+9,9,96)*np.array([.95,1.0,1.02]));g[k]=1
    k=z==8;o[k]=lin(12);g[k]=.3
    # las ventanas: vidrio, con el marco y los parantes negros
    k=np.nonzero(z==7)[0];d=dist(XY[k],VENT);q=np.where(az[k][:,None],24,gr[k]);o[k]=lin(np.clip((q-20)*.62+9,8,96)*np.array([.95,1.0,1.02]));m=(d<.020)|(dist(XY[k],PARAL)>0)|(np.abs(X[k]+.985+(Y[k]-1.03)*.02)<.011);o[k[m]]=lin(17);g[k]=np.where(m,.35,1)
    # llantas: sin la luz de arriba pintada, que al girar daría vueltas con ellas
    k=np.nonzero(pi==2)[0];x,y=X[k]-XR[0][0],Y[k]-XR[0][1];ra=np.hypot(x,y);go=ra>.2065;f=.03;t=cKDTree(np.c_[x,y,Z[k],NX[k]*f,NY[k]*f,NZ[k]*f][::2]);q0=gr[k,0][::2];q=[]
    for j in range(5):  # cinco rayos iguales: cada punto toma el promedio de los cinco, y con eso se va la luz y queda limpio
        co,si=np.cos(j*np.pi/2.5),np.sin(j*np.pi/2.5);e,i=t.query(np.c_[x*co-y*si,x*si+y*co,Z[k],(NX[k]*co-NY[k]*si)*f,(NX[k]*si+NY[k]*co)*f,NZ[k]*f],k=3,workers=-1);q.append(q0[i].mean(1))
    q=np.sort(q,0)[1:4].mean(0);q=np.where(ra<.088,gr[k,0],q)                                               # las cuatro tuercas no se repiten cada quinto de vuelta
    q=np.where(go,28*np.clip(q/np.maximum(np.median(q[go]),8),.55,1.5),np.clip((q-12)*1.18,7,212))[:,None]*np.array([1,1,1.01]);w=(NZ[k]>.5)&(Z[k]>.76)
    q[w&(ra<.029)]=20;m=w&((np.abs(x)<.0215-np.abs(y)*.5)&(np.abs(y)<.0052)|(np.abs(x)<.0085)&(np.abs(y)<.0088));q[m]=(208,166,74);o[k]=lin(np.clip(q,3,225));g[k]=np.where(go,.05,.6)
    # ---- el taxi: amarillo, manijas negras, sin neblineros ni repetidor en el guardafango, y ruedas de acero
    o2=o.copy();k=z==1;t=np.power(r[k],1.9)[:,None];o2[k]=lin(AMARILLO)*t;g2=g.copy()
    for x0,x1,y0,y1 in MANIJAS:  # la manija es lo que sobresale de la puerta: se compara con la lata de alrededor
        k=np.nonzero((pi!=2)&(A>.78)&(X>x0-.07)&(X<x1+.07)&(Y>y0-.05)&(Y<y1+.05))[0];d=np.maximum(np.maximum(x0-X[k],X[k]-x1),np.maximum(y0-Y[k],Y[k]-y1));f=lambda j:np.c_[np.ones(len(j)),X[j],Y[j],Y[j]**2,Y[j]**3]
        w=np.linalg.lstsq(f(k[d>.018]),A[k[d>.018]],rcond=None)[0];e=A[k]-f(k)@w;o2[k[(d<.012)&(e>.004)|(d<-.013)&(e>-.003)]]=lin(20)
    o2[(ep<1.4)&(A>.75)&(pi!=2)]=lin(AMARILLO)
    k=np.nonzero((X>1.75)&(A>.40)&(Y>.29)&(Y<.43)&(z!=1)&(z!=0))[0];d=dist(ZY[k],HUECO);k=k[d>-.03];a,y=A[k],Y[k];o2[k]=lin(15+7*(np.sin((a+y)*2*np.pi/.011)*np.sin((a-y)*2*np.pi/.011)>0))[:,None]  # la rejilla
    d=dist(ZY[k],HUECO);o2[k[d<=0]]=lin(AMARILLO);b=(np.abs(y-.363)<.0085)&(a<.655);o2[k[b]]=lin(AMARILLO)*np.clip(1-np.maximum(0,.358-y[b])*60,.4,1)[:,None]
    k=np.nonzero(pi==2)[0];q,_=acero(X[k]-XR[0][0],Y[k]-XR[0][1]);o2[k]=lin(q)[:,None]
    MASC['m']=(z==1).astype(np.float32);MASC['m'][pi>=4]=0
    # las piezas hechas a mano: la rueda de acero (4) y el copete (5), que solo lleva el taxi
    k=np.nonzero(pi==4)[0];q,h=acero(X[k],Y[k]);q=np.where((NZ[k]<.55)&(np.hypot(X[k],Y[k])<.2065),q*.8,q);o[k]=o2[k]=lin(q)[:,None];g[k]=h
    return o.astype(np.float32),g.astype(np.float32),o2.astype(np.float32)
# lo que alumbra, como manchas limpias sobre el lente (|z|, y): el proyector y la direccional; atrás, los dos focos rojos y el de arriba
def _c(z,y,r,n=11): t=np.arange(n)*2*np.pi/n;return np.c_[z+r*np.cos(t),y+r*np.sin(t)]
LENTES=dict(head=[_c(.560,.740,.052),_c(.690,.735,.030)],
 tail=[_c(.553,.826,.036),_c(.682,.832,.042),np.array([(.572,.955),(.600,1.030),(.640,1.030),(.690,.975),(.700,.955)])])
def lente(B,k,paso=.024,alto=.004):  # recorta cada mancha y la acuesta sobre la carrocería, mirando desde adelante (o desde atrás)
    from scipy.spatial import Delaunay
    d=1 if k=='head' else -1;P=B[...,:3];c=P.mean(1);out=[]
    for pol in LENTES[k]:
        q=np.roll(pol,-1,0);bor=np.concatenate([a+(b-a)*np.linspace(0,1,max(1,int(np.ceil(np.hypot(*(b-a))/paso-.3))),endpoint=False)[:,None] for a,b in zip(pol,q)])
        g=np.stack(np.meshgrid(*[np.arange(pol[:,i].min(),pol[:,i].max(),paso) for i in(0,1)]),-1).reshape(-1,2);lj=np.hypot(*(g[:,None]-bor[None]).transpose(2,0,1)).min(1)
        g=np.concatenate([bor,g[(dist(g,pol)>0)&(lj>paso*.55)]]);t=Delaunay(g).simplices;m=g[t].mean(1);t=t[dist(m,pol)>0]
        for s in(1,-1):
            T=P[(d*c[:,0]>1.45)&(s*c[:,2]>-.05)&(c[:,1]>.30)&(c[:,1]<1.15)];A=T[:,0][:,[2,1]];u=T[:,1][:,[2,1]]-A;v=T[:,2][:,[2,1]]-A;D=u[:,0]*v[:,1]-u[:,1]*v[:,0];D[abs(D)<1e-12]=1e-12
            w=g[:,None]*[s,1]-A[None];a=(w[...,0]*v[:,1]-w[...,1]*v[:,0])/D;b=(u[:,0]*w[...,1]-u[:,1]*w[...,0])/D;x=T[:,0,0]+a*(T[:,1,0]-T[:,0,0])+b*(T[:,2,0]-T[:,0,0]);x=np.where((a>=-1e-6)&(b>=-1e-6)&(a+b<=1+1e-6),x*d,-9).max(1)
            print('luz',k,s,x.min().round(3),x.max().round(3));assert (x>1.4).all(),(k,s,'la mancha se sale de la carrocería')
            p=np.c_[(x+alto)*d,g[:,1],g[:,0]*s];r=p[t];n=np.cross(r[:,1]-r[:,0],r[:,2]-r[:,0]);f=n[:,0]*d<0;r[f]=r[f][:,::-1];n[f]*=-1;n/=np.linalg.norm(n,axis=1,keepdims=True);o=np.zeros((len(r),3,8));o[...,:3]=r;o[...,3:6]=n[:,None];out.append(o)
    return np.concatenate(out)
