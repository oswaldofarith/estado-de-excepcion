# Qué es cada punto del dibujo y de qué color queda. La forma y el dibujo son los de Tripo; aquí la pintura queda pareja (Tripo le dejó
# pintados los reflejos del estudio) y solo conserva las líneas de las latas. La carrocería sale en gris 222 y marcada en la máscara: el
# juego le pone el color. Como el original es azul, el color mismo dice qué es lata y qué no.
import os,numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from medidas import *
GRIS=222;FABRICA=(24,84,156);MASC={}
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
I=lambda t,q:np.interp(t,q[:,0],q[:,1])
def vistas(p,s,pi,W,den=500):  # de frente y de atrás, el dibujo sale de la vista limpia ya acomodada sobre el modelo (acomoda.py), más nítida que la de Tripo
    s=s.copy();Z,Y,X,NX=p[:,2],p[:,1],p[:,0],p[:,3];A=np.abs(Z)
    for n,d,y0,y1,x0 in(('frente',1,.15,1.0,1.45),('atras',-1,.20,1.22,1.65)):
        k=np.nonzero((X*d>x0)&(NX*d>.12)&(Y>y0+.03)&(Y<(.955 if d>0 else 1.19))&(A<.80)&(pi!=2))[0]
        for lejos in(False,True):
            q=k[(pi[k]==3)==lejos];e=170 if lejos else den;im=Image.open(W+'/al-%s.png'%n).convert('RGB');im=np.asarray(im.resize((round(1.9*e),round((y1-y0)*e)),Image.BOX)).astype(np.float32);h,w=im.shape[:2]
            x=((.95-d*Z[q])*e-.5).clip(0,w-1.001);y=((y1-Y[q])*e-.5).clip(0,h-1.001);i,j=y.astype(int),x.astype(int);fy,fx=(y-i)[:,None],(x-j)[:,None];c=(im[i,j]*(1-fx)+im[i,j+1]*fx)*(1-fy)+(im[i+1,j]*(1-fx)+im[i+1,j+1]*fx)*fy
            tope=.775 if d>0 else np.where(Y[q]>.90,.70,.74);a=np.clip((NX[q]*d-.35)/.25,0,1)*np.clip((tope-A[q])/.03,0,1);s[q]=s[q]*(1-a[:,None])+c*a[:,None]
    return s
ORLA=None
def zonas(p,s,pi):  # 0 lo negro y los bajos, 1 pintura, 3 vidrio, 4 luces, 5 plateado, 6 plásticos (cromados donde el dibujo es claro), 7 marco negro y vidrio de los costados, 8 luna de los espejos
    global ORLA;ORLA=np.zeros(len(p),np.float32)
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);sg=np.sign(Z);NA=NZ*sg;v=s.max(1);R,G,B=s.T;z=np.ones(len(p),np.int8);az=(B-R)/(v+12);azul=az>.42;rojo=(R-B>34)&(R>62);AY=np.c_[A,Y];XY=np.c_[X,Y];r=np.min([np.hypot(X-x,Y-y) for x,y in XR],0)
    def den(m,q,pol,a=.010,b=-.006): k=np.nonzero(m)[0];d=dist(q[k],pol);return k[(d>a)|(d>b)&~azul[k]]
    lad=(A>.70)&(NA>-.3)
    # los costados: guardafangos, filo de abajo de las puertas y estribo
    for P_ in ARCOS: z[den(lad&(Y<.82),XY,P_,.006)]=6;z[(A>.80)&(Y<.79)&(NX<-.45)&(dist(XY,P_)>-.016)]=6
    d=I(X,ZOCALO)-Y;z[(X>-.93)&(X<.86)&((d>.004)|(d>-.006)&~azul)]=6
    z[(dist(XY,ESTRIBO)>0)&(A>.74)&(X>-.86)&(X<.78)]=5
    # la trompa
    f=(X>1.42)&(NX>-.25);z[den(f&(Y<.66)&((A<.62)|(Y<.43)),AY,TRAP,.008,-.001)]=6;z[f&(Y<.385)]=6
    z[den(f&(A>.44)&(Y>.38)&(Y<.65),AY,NIEBLA)]=6;z[den(f&(X>1.80)&(Y>.66)&(Y<.89)&(A<.48),AY,PARRILLA)]=6;z[f&(Y>.8685)&(A<.43)]=1
    k=np.nonzero(f&(A>.42)&(Y>.73)&(Y<.96))[0];d=np.where((A[k]<.74)&(X[k]>1.75),dist(AY[k],FARO),dist(XY[k],FARO_L));z[k[(d>.003)|(d>-.005)&~azul[k]]]=4
    # la cola
    f=(X<-1.48)&(NX<.25);k=np.nonzero(f&(A>.52)&(Y>.93)&(Y<1.205))[0];d=np.where((A[k]<.66)&(X[k]<-1.78),dist(AY[k],PILOTO),dist(XY[k],PILOTO_L));z[k[(d>.004)|(d>-.006)&~azul[k]&(v[k]<215)]]=4
    z[f&(X<-1.85)&(Y>FRANJA[0]-.001)&(Y<FRANJA[1]+.001)&(A<np.interp(Y,[1.0,1.05],[.551,.541]))]=5
    d=np.maximum(I(A,NEGRO)*(X<-1.70)*(A<.70),I(X,NEGRO_L)*(A>.66)*(X<-1.66))-Y;z[f&((d>.004)|(d>-.006)&~azul)]=6;z[f&(Y<.47)]=6;z[f&(Y<.62)&rojo&(A>.54)]=4
    z[(X<-2.0)&(A<.074)&(Y>.762)&(Y<.793)&(v<60)]=6
    # parabrisas y vidrio de atrás
    z[(X>.20)&(X<1.27)&(NY>.15)&(Y>1.04)&(dist(AY,PARAB)>0)]=3;z[(X>.86)&(X<I(A,CAPO))&(A<.70)&(Y>.99)]=3
    k=np.nonzero((X<-1.38)&(NX<.1)&(Y>1.13)&(Y<1.47)&(A<.63))[0];d=dist(AY[k],LUNETA);z[k[(d>.002)&((Y[k]<1.38)|(NX[k]<-.12))]]=3;z[k[(Y[k]>TERCERA[0])&(Y[k]<TERCERA[1])&(A[k]<TERCERA[2])&(R[k]-B[k]>20)]]=4
    z[(X<-1.55)&(NY<-.25)&(Y>1.38)&(A<.55)]=3
    # ventanas de los costados y espejos
    k=np.nonzero((Y>.98)&(Y<1.47)&(X>-1.48)&(X<.89)&(A>.54)&(A<piel_z(Y)+.035))[0];z[k[dist(XY[k],VENT)>0]]=7
    k=np.nonzero((X>.48)&(X<.80)&(A>piel_z(Y)+.035)&(Y>.985)&(Y<1.22))[0];z[k]=np.where(Y[k]>np.interp(A[k],[.80,.86,1.03],[1.075,1.077,1.090]),1,6);z[k[(NX[k]<-.55)&(X[k]<.63)&(A[k]>.80)]]=8
    # rieles del techo
    d=dist(np.c_[X,A],RIEL);t=(Y>1.40)&(X<.27)&(X>-1.36);z[t&(d>-.016)&(A<.53)&(v<100)&~azul]=6;z[t&(d>0)]=5
    # por dentro y por debajo, todo negro
    z[(r<.452)&(Y<.78)&((A<.80)|(NA<.2)&(A<.835))]=0;z[(NY<-.7)&(Y<.45)]=0;z[(Y<.232)]=0;z[(A<.70)&(Y<.66)&(np.abs(X)<1.70)]=0
    z[(r<.331)&(Y<.66)]=0;z[pi==2]=0
    # los bordes, parejos: cada punto se queda con lo que son la mayoría de sus vecinos
    for lejos in(False,True):
        q=np.nonzero((pi!=2)&((pi==3)==lejos))[0]
        if not len(q): continue
        N_=p[:,3:]*.006;t=cKDTree(np.c_[p[q,:3],N_[q]]);e,i=t.query(np.c_[p[q,:3],N_[q]],k=40,workers=-1);za=z[q][i];w=np.exp(-(e/(.012 if lejos else .0055))**2/2)+1e-9;f=((za!=1)*w).sum(1)/w.sum(1);ORLA[q]=f;c=(z[q]==1)&(f>.5);d=(z[q]!=1)&(f<.5);z[q[d]]=1
        j=np.nonzero(c)[0];b=za[j];ca=(0,3,4,5,6,7,8);n=np.stack([(b==t_).sum(1) for t_ in ca],1).argmax(1);z[q[j]]=np.array(ca)[n]
    return z
def _media(p,v,k,na,nc,rng,vec):  # el tono de la vecindad de cada punto
    a=rng.choice(k,min(len(k),na),False);t=cKDTree(p[a,:3]);ce=a[:nc];me=np.median(v[a][t.query(p[ce,:3],k=vec,workers=-1)[1]],1);e,i=cKDTree(p[ce,:3]).query(p[k,:3],k=4,workers=-1);w=1/(e+.01);return (me[i]*w).sum(1)/w.sum(1)
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);s=vistas(p,s,pi,os.environ['W']);v=s.max(1);gr=s.mean(1,keepdims=True);g=np.full(len(p),.10,np.float32);z=zonas(p,s,pi);MASC['z']=z;rng=np.random.default_rng(1);r=np.ones(len(p),np.float32);AY=np.c_[A,Y]
    # la pintura: cuánto se aparta cada punto del tono de su vecindad; de ahí salen las líneas de las latas
    k=np.nonzero(z==1)[0];me=_media(p,v,k,260000,26000,rng,60);r[k]=np.clip((v[k]+4)/(me+4),.12,1);r=np.where(r>.76,1,r/.76);w=np.min([np.hypot(X-x,Y-y) for x,y in XR],0)
    r[(X<-1.9)&((np.abs(Z+.437)<.125)&(np.abs(Y-.770)<.024)|(np.hypot(Z/.135,(Y-1.0245)/.048)<1))]=1;r[(X>1.9)&(Y>.66)&(A<.30)]=1;r[(X<-1.9)&(Y>.775)&(Y<.85)&(A>.10)&(A<.54)]=1;r[(X>1.6)&(Y>.62)&(A<.62)]=np.maximum(r[(X>1.6)&(Y>.62)&(A<.62)],.72)   # donde van los nombres
    r=np.where((z==1)&(ORLA>.08),np.maximum(r,.9),r)
    te=(Y>1.40)&(NY>.8)&(X>-1.06)&(X<-.30)&(A<.40);q=np.min([np.abs(A-c) for c in(.105,.315)],0);r=np.where(te&(q<.011),np.minimum(r,1-.30*np.exp(-(q/.005)**2)*np.clip((.38-np.abs(X+.68))/.05,0,1)),r)   # las cuatro nervaduras del techo de la lámina
    q=gr;o=lin(np.clip(np.where(q>50,50+(q-50)*.35,q)*.8,7,60));o=np.repeat(o,3,1);g[:]=np.where(Y<.45,.05,.10)
    # plásticos: negros donde el dibujo es oscuro; en la trompa y la cola, cromados donde es claro
    k=z==6;q=gr[k];cr=((X[k]>1.60)&(A[k]<.80)&((A[k]>.45)|(Y[k]>.66)|(Y[k]<.40)&(A[k]<.54))|(X[k]<-1.75)&(Y[k]<.462)&(A[k]<.68))[:,None];neg=np.clip(np.where(q>50,50+(q-50)*.28,q)*.86+3,9,62);cla=np.clip(q*1.04,9,226);t=np.clip((q-70)/45,0,1);o[k]=lin(np.where(cr,neg*(1-t)+cla*t,neg));g[k]=np.where(cr[:,0],.12+.5*t[:,0],.12)
    k=(z==6)&(X>1.7)&(A<.32)&(Y>.40)&(Y<.612);o[k]=np.minimum(o[k],lin(38))
    for d,(m,a,b) in zip((1,-1),PLACAS):  # los portaplacas, negros como en la lámina
        e=np.minimum(m-A,np.minimum(Y-a,b-Y));k=(X*d>1.9)&(e>0)&(z!=1);o[k]=lin(np.where(e[k]<.008,46,np.where(e[k]<.012,16,30)))[:,None]*np.array([1,1,1.03]);g[k]=.22
    k=z==5;q=gr[k];o[k]=lin(np.clip(q*1.04,40,222));g[k]=.6
    k=(z==5)&(A>.74)&(Y<.40);o[k]=lin(np.interp(NY[k],[-.7,-.1,.5],[84,140,196]))[:,None];g[k]=.45                 # estribo
    k=(z==5)&(X<-1.85)&(Y>.98)&(Y<1.06);f=(Y[k]-FRANJA[0])/(FRANJA[1]-FRANJA[0]);o[k]=lin(np.interp(f,[-.1,.03,.12,.42,.55,.92,1.0,1.1],[34,60,146,176,214,232,130,44]))[:,None];g[k]=.75   # la tira cromada entre los faros
    k=(z==5)&(Y>1.40);o[k]=lin(np.interp(NY[k],[-.6,0,.5,1],[96,150,196,214]))[:,None];g[k]=.45                    # rieles
    k=z==1;o[k]=lin(GRIS)*np.power(r[k],1.9)[:,None];g[k]=.75
    k=z==4;o[k]=lin(np.clip(np.where((s[k,:1]>s[k,2:]-4),s[k],gr[k])*1.05,0,250));g[k]=.8
    k=z==8;o[k]=lin(np.array([70,78,86]));g[k]=1
    # vidrios: los de adelante y atrás con la pequeña sombra que dejó Tripo, sin sus rayas claras; los de los costados, parejos
    k=z==3;q=gr[k];o[k]=lin(np.clip((np.minimum(q,46)-18)*.62+13,11,34)*np.array([.93,1.0,1.03]));g[k]=1
    k=(z==3)&((X>0)&((Y<1.098)|(dist(AY,PARAB)<.016)|(X>I(A,CAPO)-.055))|(X<0)&((dist(AY,LUNETA)<.018)|(Y>1.405)|(NY<-.25)));o[k]=lin(np.clip(gr[k]*.4,8,18));g[k]=.3
    k=np.nonzero(z==7)[0];q=p[k][:,:2];d=np.minimum(dist(q,VENT)-.022,np.max([dist(q,c) for c in VIDRIOS],0));c=np.where(d>0,np.interp(Y[k],[1.06,1.44],[23,35])+np.where(X[k]>-.30,8,0),12.);o[k]=lin(c)[:,None]*np.array([.93,1.0,1.03]);g[k]=np.where(d>0,1,.3)
    # llantas: sin la luz de arriba pintada, que al girar daría vueltas con ellas
    k=np.nonzero(pi==2)[0];x,y=X[k]-XR[0][0],Y[k]-XR[0][1];ra=np.hypot(x,y);go=ra>.2335;f=.03;t=cKDTree(np.c_[x,y,Z[k],NX[k]*f,NY[k]*f,NZ[k]*f][::2]);q0=gr[k,0][::2];q=[]
    for j in range(5):  # cinco rayos iguales: cada punto toma el promedio de los cinco, y con eso se va la luz y queda limpio
        co,si=np.cos(j*np.pi/2.5),np.sin(j*np.pi/2.5);e,i=t.query(np.c_[x*co-y*si,x*si+y*co,Z[k],(NX[k]*co-NY[k]*si)*f,(NX[k]*si+NY[k]*co)*f,NZ[k]*f],k=3,workers=-1);q.append(q0[i].mean(1))
    q=np.sort(q,0)[1:4].mean(0);q=np.where(go,30*np.clip(q/np.maximum(np.median(q[go]),8),.55,1.5),np.clip((q-12)*1.18,7,212))[:,None]*np.array([1,1,1.01]);w=(NZ[k]>.5)&(Z[k]>.78)
    e=np.hypot(x/.0215,y/.0095);q[w&(ra<.0335)]=24;q[w&(ra<.0335)&(ra>.0305)]=95;q[w&(e<1)&((e>.72)|(np.abs(np.abs(x)*.62+y-.0045)<.0016))]=205;o[k]=lin(np.clip(q,3,225));g[k]=np.where(go,.05,.6)
    MASC['m']=(z==1).astype(np.float32);return o.astype(np.float32),g.astype(np.float32)
# lo que alumbra, como manchas limpias sobre el lente (|z|, y): el proyector, el faro de adentro y la tira del antiniebla; atrás, lo rojo y la tercera luz
def _c(z,y,r,n=9): t=np.arange(n)*2*np.pi/n;return np.c_[z+r*np.cos(t),y+r*np.sin(t)]
LENTES=dict(head=[_c(.665,.845,.034),_c(.533,.835,.028),np.array([(.712,.575),(.735,.572),(.748,.47),(.742,.450),(.712,.452),(.716,.51)])],
 tail=[np.array([(.548,1.058),(.745,1.058),(.728,1.092),(.553,1.092)]),np.array([(.566,.972),(.70,.972),(.735,.985),(.742,.997),(.560,.997)]),np.array([(.002,1.4285),(.19,1.4285),(.19,1.4385),(.002,1.4385)])])
def lente(B,k,paso=.024,alto=.004):  # recorta cada mancha y la acuesta sobre la carrocería, mirando desde adelante (o desde atrás)
    from scipy.spatial import Delaunay
    d=1 if k=='head' else -1;P=B[...,:3];c=P.mean(1);out=[]
    for pol in LENTES[k]:
        q=np.roll(pol,-1,0);bor=np.concatenate([a+(b-a)*np.linspace(0,1,max(1,int(np.ceil(np.hypot(*(b-a))/paso-.3))),endpoint=False)[:,None] for a,b in zip(pol,q)])
        g=np.stack(np.meshgrid(*[np.arange(pol[:,i].min(),pol[:,i].max(),paso) for i in(0,1)]),-1).reshape(-1,2);lj=np.hypot(*(g[:,None]-bor[None]).transpose(2,0,1)).min(1)
        g=np.concatenate([bor,g[(dist(g,pol)>0)&(lj>paso*.55)]]);t=Delaunay(g).simplices;m=g[t].mean(1);t=t[dist(m,pol)>0]
        for s in(1,-1):
            T=P[(d*c[:,0]>.90)&((s*P[...,2]).max(1)>0)&(c[:,1]>.30)&(c[:,1]<1.56)];A=T[:,0][:,[2,1]];u=T[:,1][:,[2,1]]-A;v=T[:,2][:,[2,1]]-A;D=u[:,0]*v[:,1]-u[:,1]*v[:,0];D[abs(D)<1e-12]=1e-12
            w=g[:,None]*[s,1]-A[None];a=(w[...,0]*v[:,1]-w[...,1]*v[:,0])/D;b=(u[:,0]*w[...,1]-u[:,1]*w[...,0])/D;x=T[:,0,0]+a*(T[:,1,0]-T[:,0,0])+b*(T[:,2,0]-T[:,0,0]);x=np.where((a>=-1e-6)&(b>=-1e-6)&(a+b<=1+1e-6),x*d,-9).max(1)
            print('luz',k,s,x.min().round(3),x.max().round(3));assert (x>1.3).all(),(k,s,'la mancha se sale de la carrocería')
            p=np.c_[(x+alto)*d,g[:,1],g[:,0]*s];r=p[t];n=np.cross(r[:,1]-r[:,0],r[:,2]-r[:,0]);f=n[:,0]*d<0;r[f]=r[f][:,::-1];n[f]*=-1;n/=np.linalg.norm(n,axis=1,keepdims=True);o=np.zeros((len(r),3,8));o[...,:3]=r;o[...,3:6]=n[:,None];out.append(o)
    return np.concatenate(out)
