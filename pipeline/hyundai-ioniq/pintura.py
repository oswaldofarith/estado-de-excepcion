# Qué es cada punto del dibujo y de qué color queda. La forma y el dibujo son los de Tripo; aquí la pintura queda pareja (Tripo le dejó
# pintados los reflejos del estudio) y solo conserva las líneas de las latas. La carrocería sale en gris 222 y marcada en la máscara: el
# juego le pone el color. Como el original es azul, el color mismo dice qué es lata y qué no.
import os,numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from medidas import *
GRIS=222;FABRICA=(24,84,156);MASC={}
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
# los faros vistos de frente y de atrás, (|z|, y)
FARO=np.array([(.44,.738),(.52,.757),(.60,.774),(.70,.800),(.775,.834),(.802,.828),(.832,.768),(.846,.72),(.842,.696),(.75,.687),(.62,.677),(.555,.688)])
FAROT=np.array([(.365,.955),(.45,1.012),(.555,1.100),(.65,1.088),(.74,1.046),(.80,.99),(.824,.955),(.817,.929),(.75,.914),(.63,.905),(.50,.911)])
def vistas(p,s,pi,W,den=500):  # de frente y de atrás, el dibujo sale de la vista limpia ya acomodada sobre el modelo (más nítida que la de Tripo)
    s=s.copy();Z,Y,X,NX=p[:,2],p[:,1],p[:,0],p[:,3];C=np.c_[np.abs(Z),Y]
    for n,d,y0,y1,x0,pol in(('frente',1,.15,.90,1.45,(TROMPA,MARCO,TOMA)),('atras',-1,.20,1.15,1.65,(PILOTO,NEGRO,BAJO))):
        k=np.nonzero((X*d>x0)&(NX*d>.12)&(Y>y0+.004)&(Y<y1-.004)&(np.abs(Z)<.86)&(pi!=2))[0]
        for lejos in(False,True):
            q=k[(pi[k]==3)==lejos];e=170 if lejos else den;im=Image.open(W+'/al-%s.png'%n).convert('RGB');im=np.asarray(im.resize((round(1.9*e),round((y1-y0)*e)),Image.BOX)).astype(np.float32);h,w=im.shape[:2]
            x=((.95-d*Z[q])*e-.5).clip(0,w-1.001);y=((y1-Y[q])*e-.5).clip(0,h-1.001);i,j=y.astype(int),x.astype(int);fy,fx=(y-i)[:,None],(x-j)[:,None];c=(im[i,j]*(1-fx)+im[i,j+1]*fx)*(1-fy)+(im[i+1,j]*(1-fx)+im[i+1,j+1]*fx)*fy
            a=np.clip((NX[q]*d-.35)/.25,0,1)*np.clip((.86-np.abs(Z[q]))/.03,0,1);a*=np.clip((np.max([dist(C[q],P_) for P_ in pol],0)+.03)/.015,0,1);s[q]=s[q]*(1-a[:,None])+c*a[:,None]
    return s
ORLA=None
def zonas(p,s,pi):  # 0 lo negro y los bajos, 1 pintura, 3 vidrio, 4 luces, 5 cromo, 6 plásticos, 7 marco negro de las ventanas
    global ORLA;ORLA=np.zeros(len(p),np.float32)
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);sg=np.sign(Z);NA=NZ*sg;v=s.max(1);R,G,B=s.T;z=np.ones(len(p),np.int8);r=np.min([np.hypot(X-x,Y-y) for x,y in XR],0);az=(B-R)/(v+12);azul=az>.42;ZY=np.c_[A,Y];XY=np.c_[X,Y];XZ=np.c_[X,A]
    def den(m,q,pol,a=.012,b=-.004): k=np.nonzero(m)[0];d=dist(q[k],pol);return k[(d>a)|(d>b)&~azul[k]]
    # los bajos y los guardafangos por dentro
    z[(Y<.40)&~azul&(v<92)]=0;z[(NY<-.75)&(Y<.45)]=0;z[(Y<.23)]=0;z[(r<.361)&(Y<.80)]=0;z[(r<.44)&(Y<.80)&(A<.80)]=0;z[(A<.70)&(Y<.62)&(np.abs(X)<1.62)]=0
    # la trompa
    f=(X>1.42)&(NX>-.2)&(r>.36);k=den(f&(Y>.36)&(Y<.86),ZY,TROMPA);k=k[(dist(ZY[k],TROMPA)>0)|(v[k]<105)|(dist(ZY[k],FARO)>-.012)];z[k]=np.where((v[k]>88)&(A[k]<.50),5,6);d=dist(ZY[k],FARO);z[k[d>0]]=4;k=np.nonzero(f&(X<1.95)&(A>.70)&(Y>.655)&(Y<.87))[0];d=dist(XY[k],FARO_L);z[k[d>0]]=4;k=k[(d<=0)&((X[k]<1.86)|(Y[k]>.73))];z[k]=1
    k=den(f&(A>.60)&(Y>.30)&(Y<.63),ZY,MARCO);z[k]=6;z[k[(v[k]>135)&(dist(ZY[k],DIA)>-.012)]]=4
    k=den(f&(Y<.33),ZY,TOMA);z[k]=np.where(v[k]>72,5,6)
    # la cola
    f=(X<-1.60)&(NX<.2)&(r>.36);k=den(f&(Y>.88)&(Y<1.16),ZY,PILOTO,.008);z[k]=3;z[k[(Y[k]>1.112)&(R[k]-B[k]>40)]]=4;d=dist(ZY[k],FAROT);z[k[d>0]]=4
    k=np.nonzero(f&(A>.68)&(X>-2.02)&(Y>.88)&(Y<1.14))[0];d=dist(XY[k],FAROT_L);z[k]=np.where(d>0,4,1)
    k=den(f&(Y>.34)&(Y<.62),ZY,NEGRO);z[k]=6;z[k[R[k]-B[k]>40]]=4;z[k[(v[k]>120)&(A[k]<.29)&(R[k]-B[k]<40)]]=5
    k=den(f&(Y<.35),ZY,BAJO);z[k]=np.where(v[k]>62,5,0)
    # techo, parabrisas y vidrio de atrás, vistos desde arriba
    k=den((NY>.15)&(X>.27)&(X<1.29)&(Y>.90)&(A<.74),XZ,PARAB);z[k]=3;k=np.nonzero((X>.98)&(X<1.36)&(Y>.88)&(Y<1.12)&(A<.76)&~azul&(v<85)&(z==1))[0];z[k]=6
    k=den((X<-1.15)&(X>-1.95)&(Y>1.10)&(A<.64)&(NY>-.1),XZ,LUNETA);z[k]=3
    te=(Y>1.25)&(NY>.5)&(X>-1.20)&(X<.36);k=np.nonzero(te&(np.abs(A-np.interp(X,CANAL[:,0],CANAL[:,1]))<.024)&(~azul&(v<105)|(np.abs(A-np.interp(X,CANAL[:,0],CANAL[:,1]))<.010)))[0];z[k]=8
    # el costado
    k=np.nonzero((Y>.90)&(Y<1.39)&(X>-1.39)&(X<1.0)&(A>.52)&(A<piel_z(Y)+np.where(X>.45,.030,.055)))[0];d=dist(XY[k],VENT);k=k[d>0];z[k]=7
    k=np.nonzero((X>.50)&(X<.88)&(A>.80)&(Y>.92)&(Y<1.12)&(A>piel_z(Y)+.030))[0];z[k]=np.where(azul[k]|(NY[k]>.55)&(v[k]>95)|(az[k]>.30),1,6)
    k=den((A>.78)&(Y<.40)&(X>-.92)&(X<.93),XY,ESTRIBO,.010,-.006);z[k]=np.where(v[k]>62,5,6)
    z[(r<.329)&(Y<.66)]=0;z[pi==2]=0
    # los bordes, parejos: cada punto se queda con lo que son la mayoría de sus vecinos
    for lejos in(False,True):
        q=np.nonzero((pi!=2)&((pi==3)==lejos))[0]
        if not len(q): continue
        N_=p[:,3:]*.006;a=q;t=cKDTree(np.c_[p[a,:3],N_[a]]);e,i=t.query(np.c_[p[q,:3],N_[q]],k=40,workers=-1);za=z[a][i];w=np.exp(-(e/(.012 if lejos else .0055))**2/2)+1e-9;f=((za!=1)*w).sum(1)/w.sum(1);ORLA[q]=f;c=(z[q]==1)&(f>.5);d=(z[q]!=1)&(f<.5);z[q[d]]=1
        j=np.nonzero(c)[0];b=za[j];n=np.stack([(b==t_).sum(1) for t_ in(0,3,4,5,6,7,8)],1).argmax(1);z[q[j]]=np.array([0,3,4,5,6,7,8])[n]
    return z
CANAL=np.array([(-1.143,.588),(-.833,.555),(-.476,.538),(-.238,.533),(0,.543),(.238,.586),(.329,.61)])
DIA=np.array([(.80,.58),(.76,.545),(.735,.505),(.745,.445),(.765,.375),(.785,.365),(.77,.455),(.76,.505),(.78,.54),(.815,.57)])
def _media(p,v,k,na,nc,rng,vec):  # el tono de la vecindad de cada punto
    a=rng.choice(k,min(len(k),na),False);t=cKDTree(p[a,:3]);ce=a[:nc];me=np.median(v[a][t.query(p[ce,:3],k=vec,workers=-1)[1]],1);e,i=cKDTree(p[ce,:3]).query(p[k,:3],k=4,workers=-1);w=1/(e+.01);return (me[i]*w).sum(1)/w.sum(1)
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);s=vistas(p,s,pi,os.environ['W']);v=s.max(1);gr=s.mean(1,keepdims=True);g=np.full(len(p),.10,np.float32);z=zonas(p,s,pi);MASC['z']=z;rng=np.random.default_rng(1);r=np.ones(len(p),np.float32)
    # la pintura: cuánto se aparta cada punto del tono de su vecindad; de ahí salen las líneas de las latas
    k=np.nonzero(z==1)[0];me=_media(p,v,k,260000,26000,rng,60);r[k]=np.clip((v[k]+4)/(me+4),.12,1);r=np.where(r>.76,1,r/.76)
    r[(Y>1.25)&(X>-.36)&(X<.21)&(A<.43)]=1                                                                  # la ventana del techo, que este carro no lleva
    r[(Z>.60)&(np.hypot((X+1.43)/.125,(Y-.90)/.115)<1)]=1                                                   # la tapa de gasolina va solo a la izquierda
    r[(X<-1.8)&((A<.19)&(np.abs(Y-.768)<.030)|(np.abs(Z-.405)<.092)&(np.abs(Y-.868)<.036)|(np.hypot(Z/.106,(Y-.877)/.054)<1))]=1;r[(A>.80)&(X>.91)&(X<1.10)&(Y>.70)&(Y<.775)]=1  # donde van los nombres
    r=np.where((z==1)&(ORLA>.08),np.maximum(r,.9),r);w=np.min([np.hypot(X-x,Y-y) for x,y in XR],0);r[(w<.400)&(A>.78)&(Y<.80)]=1
    q=gr;o=lin(np.clip(np.where(q>50,50+(q-50)*.35,q)*.8,7,70));o=np.repeat(o,3,1);g[:]=np.where(Y<.45,.05,.12)
    sin=lambda k,f=.12:gr[k]*(1-f)+np.where((s[k,:1]>s[k,2:]),s[k],gr[k])*f                                 # sin el azul que se refleja
    k=z==6;q=sin(k);o[k]=lin(np.clip(np.where(q>70,70+(q-70)*.5,q),8,112));g[k]=.18
    k=(z==6)&(X<-1.6);g[k]=.45                                                                              # lo negro brillante de atrás
    k=z==5;q=sin(k);o[k]=lin(np.clip(q*1.08,20,222));g[k]=.6;k&=(Y<.36)&(X<1.9);o[k]=lin(np.clip(sin(k)*1.15,40,150));g[k]=.45
    k=z==1;o[k]=lin(GRIS)*np.power(r[k],1.9)[:,None];g[k]=.75
    k=z==4;o[k]=lin(np.clip(np.where((s[k,:1]>s[k,2:]-4),s[k],gr[k])*1.06,0,250));g[k]=.8
    # vidrios: los que Tripo pintó con lo que se ve adentro, más oscuros
    k=z==3;q=gr[k];o[k]=lin(np.clip((q-20)*.62+9,9,96)*np.array([.95,1.0,1.02]));g[k]=1
    k=z==8;o[k]=lin(12);g[k]=.3
    k=z==7;d=np.full(len(p),9.);d[k]=dist(p[k][:,:2],VENT);q=gr[k];o[k]=lin(np.clip((q-20)*.62+9,8,96)*np.array([.95,1.0,1.02]));g[k]=np.where((q[:,0]<34)|(d[k]<.02),.6,1)
    # el filo cromado: por debajo de las ventanas y dando la vuelta por la esquina de atrás
    ab=np.interp(X,VENT_B[::-1,0],VENT_B[::-1,1]);k=np.nonzero(k&((Y-ab<.030)|(X<-1.12)&(d<.030)))[0];e=d[k];b=np.where(X[k]<-1.12,np.interp(X[k],[-1.30,-1.12],[.021,.014]),.014);x=e<b;t=np.clip(e[x]/b[x],0,1);o[k[x]]=lin(148+78*np.exp(-((t-.55)/.28)**2))[:,None];g[k[x]]=.7;z[k[x]]=5;x=(e>=b)&(e<b+.012);o[k[x]]=lin(13);g[k[x]]=.3
    # llantas: sin la luz de arriba pintada, que al girar daría vueltas con ellas
    k=np.nonzero(pi==2)[0];x,y=X[k]-XR[0][0],Y[k]-XR[0][1];ra=np.hypot(x,y);go=ra>.2345;f=.03;t=cKDTree(np.c_[x,y,Z[k],NX[k]*f,NY[k]*f,NZ[k]*f][::2]);q0=gr[k,0][::2];q=[]
    for j in range(5):  # cinco rayos iguales: cada punto toma el promedio de los cinco, y con eso se va la luz y queda limpio
        co,si=np.cos(j*np.pi/2.5),np.sin(j*np.pi/2.5);e,i=t.query(np.c_[x*co-y*si,x*si+y*co,Z[k],(NX[k]*co-NY[k]*si)*f,(NX[k]*si+NY[k]*co)*f,NZ[k]*f],k=3,workers=-1);q.append(q0[i].mean(1))
    q=np.sort(q,0)[1:4].mean(0);q=np.where(go,30*np.clip(q/np.maximum(np.median(q[go]),8),.55,1.5),np.clip((q-12)*1.18,7,212))[:,None]*np.array([1,1,1.01]);w=(NZ[k]>.5)&(Z[k]>.80)
    d=np.hypot(x,y);q[w&(d<.029)]=20;e=np.hypot(x/.0205,y/.0125);l=np.abs(x-y*.35);m=w&((e<1)&(e>.80)|(e<.9)&(np.abs(l-.0075)<.0021)|(e<.9)&(np.abs(y-x*.35)<.0018)&(l<.0075));q[m]=(200,202,205);o[k]=lin(np.clip(q,3,225));g[k]=np.where(go,.05,.6)
    MASC['m']=(z==1).astype(np.float32);return o.astype(np.float32),g.astype(np.float32)
# lo que alumbra, como manchas limpias sobre el lente (|z|, y): los dos proyectores y las luces de día; atrás, lo rojo y la tercera luz
def _c(z,y,r,n=9): t=np.arange(n)*2*np.pi/n;return np.c_[z+r*np.cos(t),y+r*np.sin(t)]
LENTES=dict(head=[_c(.747,.738,.030),_c(.605,.730,.028),np.array([(.803,.572),(.772,.548),(.752,.508),(.760,.445),(.775,.385),(.790,.385),(.783,.455),(.775,.505),(.792,.535),(.815,.555)])],
 tail=[np.array([(.40,.950),(.50,.920),(.63,.916),(.75,.925),(.803,.938),(.803,.962),(.62,.950),(.50,.952),(.43,.966)]),np.array([(.560,1.055),(.578,1.083),(.63,1.080),(.69,1.063),(.725,1.040),(.715,1.030),(.62,1.040)]),np.array([(.002,1.119),(.228,1.117),(.228,1.130),(.002,1.134)])])
def lente(B,k,paso=.024,alto=.004):  # recorta cada mancha y la acuesta sobre la carrocería, mirando desde adelante (o desde atrás)
    from scipy.spatial import Delaunay
    d=1 if k=='head' else -1;P=B[...,:3];c=P.mean(1);out=[]
    for pol in LENTES[k]:
        q=np.roll(pol,-1,0);bor=np.concatenate([a+(b-a)*np.linspace(0,1,max(1,int(np.ceil(np.hypot(*(b-a))/paso-.3))),endpoint=False)[:,None] for a,b in zip(pol,q)])
        g=np.stack(np.meshgrid(*[np.arange(pol[:,i].min(),pol[:,i].max(),paso) for i in(0,1)]),-1).reshape(-1,2);lj=np.hypot(*(g[:,None]-bor[None]).transpose(2,0,1)).min(1)
        g=np.concatenate([bor,g[(dist(g,pol)>0)&(lj>paso*.55)]]);t=Delaunay(g).simplices;m=g[t].mean(1);t=t[dist(m,pol)>0]
        for s in(1,-1):
            T=P[(d*c[:,0]>1.45)&(s*c[:,2]>-.05)&(c[:,1]>.30)&(c[:,1]<1.2)];A=T[:,0][:,[2,1]];u=T[:,1][:,[2,1]]-A;v=T[:,2][:,[2,1]]-A;D=u[:,0]*v[:,1]-u[:,1]*v[:,0];D[abs(D)<1e-12]=1e-12
            w=g[:,None]*[s,1]-A[None];a=(w[...,0]*v[:,1]-w[...,1]*v[:,0])/D;b=(u[:,0]*w[...,1]-u[:,1]*w[...,0])/D;x=T[:,0,0]+a*(T[:,1,0]-T[:,0,0])+b*(T[:,2,0]-T[:,0,0]);x=np.where((a>=-1e-6)&(b>=-1e-6)&(a+b<=1+1e-6),x*d,-9).max(1)
            print('luz',k,s,x.min().round(3),x.max().round(3));assert (x>1.4).all(),(k,s,'la mancha se sale de la carrocería')
            p=np.c_[(x+alto)*d,g[:,1],g[:,0]*s];r=p[t];n=np.cross(r[:,1]-r[:,0],r[:,2]-r[:,0]);f=n[:,0]*d<0;r[f]=r[f][:,::-1];n[f]*=-1;n/=np.linalg.norm(n,axis=1,keepdims=True);o=np.zeros((len(r),3,8));o[...,:3]=r;o[...,3:6]=n[:,None];out.append(o)
    return np.concatenate(out)
