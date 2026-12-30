# Qué es cada punto del dibujo y de qué color queda. La forma y el dibujo son los de Tripo; aquí la pintura queda pareja (Tripo le dejó
# pintados los reflejos del estudio) y solo conserva las líneas de las latas. La carrocería sale en gris 222 y marcada en la máscara: el
# juego le pone el color. Como el original es azul, el color mismo dice qué es lata y qué no.
import os,numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from medidas import *
GRIS=222;MASC={}
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
def _lee(im,x,y): h,w=im.shape[:2];x=(x-.5).clip(0,w-1.001);y=(y-.5).clip(0,h-1.001);i,j=y.astype(int),x.astype(int);fy,fx=(y-i)[:,None],(x-j)[:,None];return (im[i,j]*(1-fx)+im[i,j+1]*fx)*(1-fy)+(im[i+1,j]*(1-fx)+im[i+1,j+1]*fx)*fy
def vistas(p,s,pi,W,den=560):  # de frente, de atrás y de costado el dibujo sale de la vista limpia ya acomodada sobre el modelo (calza.py): más nítida que la de Tripo
    s=s.copy();X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);NA=NZ*np.sign(Z);r=np.min([np.hypot(X-x,Y-y) for x,y in XR],0)
    for n in('lado','frente','atras'):
        im=Image.open(W+'/ca-%s.png'%n).convert('RGB')
        if n=='lado': m=(A>np.maximum(piel_z(Y)-.10,.50))&(A<piel_z(Y)+.045)&(Y>.24)&(Y<1.55)&(X>-2.05)&(X<2.02)&(r>.40);a=np.clip((NA-.45)/.25,0,1);u=2200-X*1000
        else:
            d=1 if n=='frente' else -1;m=(X*d>(1.55 if d>0 else 1.62))&(Y>.24)&(Y<(1.02 if d>0 else 1.20))&(A<.875);a=np.clip((NX*d-.38)/.25,0,1)*np.clip((.875-A)/.03,0,1);u=1150-d*Z*1000
        for lejos in(False,True):
            q=np.nonzero(m&(a>0)&(pi!=2)&((pi==3)==lejos))[0];e=(190 if lejos else den)/1000;t=np.asarray(im.resize((round(im.width*e),round(im.height*e)),Image.BOX)).astype(np.float32)
            c=_lee(t,u[q]*e,(1700-Y[q]*1000)*e);w=a[q][:,None];s[q]=s[q]*(1-w)+c*w
    return s
ORLA=None
def zonas(p,s,pi):  # 0 lo negro y los bajos, 1 pintura, 3 vidrio, 4 luces, 5 metal, 6 plásticos, 7 marcos negros de las ventanas
    global ORLA;ORLA=np.zeros(len(p),np.float32)
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);sg=np.sign(Z);NA=NZ*sg;v=s.max(1);R,G,B=s.T;z=np.ones(len(p),np.int8);r=np.min([np.hypot(X-x,Y-y) for x,y in XR],0);az=(B-R)/(v+12);azul=(az>.42)&(v>38);rojo=(R-B)/(v+12)>.30;ZY=np.c_[A,Y];XY=np.c_[X,Y];XZ=np.c_[X,A]
    def den(m,q,pol,a=.014,b=-.014,az_=.42): k=np.nonzero(m)[0];d=dist(q[k],pol);return k[(d>a)|(d>b)&~((az[k]>az_)&(v[k]>38))]
    # del parabrisas al alerón: los costados, el parabrisas, el vidrio de atrás y el del techo
    piel=(A>piel_z(Y)-.09)&(A<piel_z(Y)+.055)
    k=den((Y>1.06)&(Y<1.58)&(X<.97)&(X>-2.08)&piel&~((NY>.80)&((Y>1.45)|(NA<.05))),XY,CABINA);z[k]=7
    for V_ in VIDRIOS: q=k[dist(XY[k],V_)>0];z[q]=3
    k=den((X>.20)&(X<1.22)&(Y>1.06)&(A<.80),XZ,PARAB);z[k]=3;k=np.nonzero((z==1)&(X>.24)&(X<1.17)&(Y>1.112)&(A<piel_z(Y)+.05)&(A<.80)&~((az>.25)&(v>38)))[0];z[k]=7
    k=np.nonzero((X<-1.40)&(Y>1.193)&(Y<1.56)&(A<.72)&(NX<.2)&(NY<.93)&~azul)[0];z[k]=np.where((A[k]<np.interp(Y[k],[1.20,1.36,1.47,1.50],[.645,.565,.50,.40]))&(Y[k]<1.485)&(Y[k]>1.215),3,7);z[k[rojo[k]&(Y[k]>1.485)&(Y[k]<1.525)&(A[k]<.17)]]=4
    z[(X<-1.40)&(Y>1.20)&(Y<1.56)&(NX>.2)&(A<.60)]=0;z[(X<-1.45)&(Y>1.36)&(NY<-.3)]=7
    k=den((Y>1.50)&(X>-1.20)&(X<.20)&(A<.45)&(NY>.4),XZ,TECHO,.02,-.01);z[k]=8
    zo=np.interp(X,[-1.4,-1.0,-.6,-.2,.2],[.513,.520,.533,.548,.560]);yo=np.interp(X,[-1.5,-1.4,-1.3,-1.1,-.8,-.4,-.1,.1,.2,.27],[1.566,1.589,1.603,1.618,1.630,1.634,1.625,1.609,1.580,1.555])
    m=(Y>1.545)&(X>-1.51)&(X<.29)&(np.abs(A-zo+.022)<.034);z[m&(Y>yo-.030)&(az<.36)]=5;z[m&(Y<=yo-.030)&~azul&(v<95)]=6                       # rieles
    # el espejo: la tapa pintada, la base y el marco negros, y el vidrio mirando para atrás
    k=np.nonzero((X>.40)&(X<.80)&(Y>1.03)&(Y<1.29)&(A>piel_z(Y)+.055))[0];z[k]=np.where(NX[k]<-.55,3,np.where((Y[k]>1.158+(.66-X[k])*.06)&(X[k]>.478),1,6))
    # guardafangos, estribos y parachoques vistos de costado
    k=den((X<2.06)&(X>-2.06)&(Y<.90)&(A>.55),XY,BAJOS,.03,-.03);z[k]=np.where((v[k]>108)&(NY[k]<.75)&(A[k]>.80),5,6)
    k=den((A>.80)&(Y>.86)&(Y<.97)&(X>.50)&(X<.95),XY,ALETA,.010,-.008);z[k]=np.where(v[k]>120,5,6)
    # la trompa
    f=(X>1.50)&(NX>-.2)&(r>.40);k=den(f&(Y>.74)&(Y<1.0)&(NX>.12),ZY,TROMPA,.012,-.012,.20);z[k]=6;z[k[(A[k]>np.interp(Y[k],[.768,.82,.90],[.372,.42,.49]))]]=4;z[k[(Y[k]<.813)&(v[k]>75)]]=4
    k=np.nonzero(f&(X<2.05)&(A>.60)&(Y>.76)&(Y<1.0)&(NX<.75))[0];d=dist(XY[k],FARO_L);z[k[(d>.008)|(d>-.010)&~azul[k]]]=4;z[k[(d<-.010)&(z[k]==4)&(A[k]>.70)]]=1
    z[den(f&(A>.66)&(Y>.45)&(Y<.73),ZY,REJA,.004,-.010)]=6;z[den(f&(A>.66)&(Y>.45)&(Y<.73)&(v<62),ZY,REJA,0,-.03,2)]=6
    k=den(f&(Y<.67)&(NX>.15),ZY,TOMA);z[k]=np.where((v[k]>105)&(Y[k]<.50)&(A[k]<.70),5,6);k=np.nonzero(f&((A<.60)&(Y<.56)|(A<.262)&(Y<.66)&(X>2.09)))[0];k=k[(z[k]==1)&(dist(ZY[k],TOMA)>-.012)];z[k]=6
    f=(X<-1.60)&(NX<.2)&(r>.40);k=den(f&(Y>.93)&(Y<1.12)&(NX<-.12),ZY,PILOTO,.010,-.012);z[k]=4
    k=np.nonzero(f&(A>.60)&(X>-2.06)&(Y>.94)&(Y<1.11)&(NX>-.8))[0];d=dist(XY[k],FAROT_L);z[k[(d>.008)|(d>-.010)&~azul[k]]]=4;z[k[(d<-.012)&(z[k]==4)&(A[k]>.72)]]=1
    k=den(f&(Y<.70)&(NX<-.10),ZY,NEGRO);z[k]=6;h=(Y[k]>.44)&(A[k]>.30);z[k[h&rojo[k]]]=4;z[k[h&(az[k]>.45)&(v[k]>60)]]=1;z[k[(Y[k]>.52)&(Y[k]<.60)&(A[k]>.38)&(A[k]<.52)&(v[k]>105)&~azul[k]]]=4;z[k[(v[k]>92)&(Y[k]<.45)]]=5
    # los bajos y los guardafangos por dentro
    z[(NY<-.75)&(Y<.45)]=0;z[(Y<.225)]=0;z[(r<.385)&(Y<.80)]=0;z[(r<.47)&(Y<.86)&(A<.82)]=0;z[(A<.60)&(Y<.62)&(np.abs(X)<1.70)]=0;z[pi==2]=0
    # los bordes, parejos: cada punto se queda con lo que son la mayoría de sus vecinos
    for lejos in(False,True):
        q=np.nonzero((pi!=2)&((pi==3)==lejos))[0]
        if not len(q): continue
        N_=p[:,3:]*.006;a=q;t=cKDTree(np.c_[p[a,:3],N_[a]]);e,i=t.query(np.c_[p[q,:3],N_[q]],k=24,workers=-1);za=z[a][i];w=np.exp(-(e/(.012 if lejos else .0042))**2/2)+1e-9;f=((za!=1)*w).sum(1)/w.sum(1);ORLA[q]=f;c=(z[q]==1)&(f>.5);d=(z[q]!=1)&(f<.5);z[q[d]]=1
        j=np.nonzero(c)[0];b=za[j];n=np.stack([(b==t_).sum(1) for t_ in(0,3,4,5,6,7,8)],1).argmax(1);z[q[j]]=np.array([0,3,4,5,6,7,8])[n]
    return z
def _media(p,v,k,na,nc,rng,vec):  # el tono de la vecindad de cada punto
    a=rng.choice(k,min(len(k),na),False);t=cKDTree(p[a,:3]);ce=a[:nc];me=np.median(v[a][t.query(p[ce,:3],k=vec,workers=-1)[1]],1);e,i=cKDTree(p[ce,:3]).query(p[k,:3],k=4,workers=-1);w=1/(e+.01);return (me[i]*w).sum(1)/w.sum(1)
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);s=vistas(p,s,pi,os.environ['W']);v=s.max(1);gr=s.mean(1,keepdims=True);g=np.full(len(p),.10,np.float32);z=zonas(p,s,pi);MASC['z']=z;rng=np.random.default_rng(1);r=np.ones(len(p),np.float32)
    # la pintura: cuánto se aparta cada punto del tono de su vecindad; de ahí salen las líneas de las latas
    k=np.nonzero(z==1)[0];me=_media(p,v,k,260000,26000,rng,60);r[k]=np.clip((v[k]+4)/(me+4),.12,1);r=np.where(r>.74,1,r/.74)
    r[(X<-1.8)&(A<.150)&(np.abs(Y-.980)<.036)]=1                                                            # donde va el nombre
    r[(X>.42)&(X<.80)&(Y>.99)&(Y<1.10)&(A<.90)&(A>.70)]=1                                                   # la sombra del espejo
    r[(Y>1.56)&(NY>.5)&(A<.60)]=np.maximum(r[(Y>1.56)&(NY>.5)&(A<.60)],.6)
    r=np.where((z==1)&(ORLA>.08),np.maximum(r,.9),r)
    q=gr;o=lin(np.clip(np.where(q>50,50+(q-50)*.35,q)*.8,7,70));o=np.repeat(o,3,1);g[:]=np.where(Y<.45,.05,.12)
    sin=lambda k,f=.12:gr[k]*(1-f)+np.where((s[k,:1]>s[k,2:]),s[k],gr[k])*f                                 # sin el azul que se refleja
    k=z==6;q=sin(k);o[k]=lin(np.clip(np.where(q>70,70+(q-70)*.5,q)*.92,8,112));g[k]=.18
    k=(z==6)&(X>1.9)&(Y>.79);g[k]=.55                                                                       # la tapa cerrada de adelante, brillante
    k=(z==6)&(X>1.95)&(A<.150)&(np.abs(Y-.848)<.028);q=(z==6)&(X>1.95)&(A>.155)&(A<.21)&(np.abs(Y-.848)<.028);o[k]=np.median(o[q],0)                                           # donde va el nombre
    k=z==5;q=sin(k);o[k]=lin(np.clip(q*1.05,20,222));g[k]=.55
    k=z==1;o[k]=lin(GRIS)*np.power(r[k],1.7)[:,None];g[k]=.75
    k=z==4;o[k]=lin(np.clip(np.where((s[k,:1]>s[k,2:]-4),s[k],gr[k])*1.05,0,250));g[k]=.8
    # vidrios: Tripo pintó lo que se ve adentro; queda oscuro y apenas se adivina
    k=z==3;q=gr[k];o[k]=lin(np.clip((q-20)*.30+13,11,62)*np.array([.95,1.0,1.02]));g[k]=1
    k=z==8;q=gr[k];o[k]=lin(np.clip((q-128)*.12+27,18,36)*np.array([.97,1.0,1.03]));g[k]=1
    k=z==7;q=gr[k];o[k]=lin(np.clip((q-20)*.42+12,8,58));g[k]=.55
    # llantas: sin la luz de arriba pintada, que al girar daría vueltas con ellas
    k=np.nonzero(pi==2)[0];x,y=X[k]-XR[0][0],Y[k]-XR[0][1];ra=np.hypot(x,y);go=ra>.2545;f=.03;t=cKDTree(np.c_[x,y,Z[k],NX[k]*f,NY[k]*f,NZ[k]*f][::2]);q0=gr[k,0][::2];q=[]
    for j in range(5):  # cinco rayos iguales: cada punto toma el promedio de los cinco, y con eso se va la luz y queda limpio
        co,si=np.cos(j*np.pi/2.5),np.sin(j*np.pi/2.5);e,i=t.query(np.c_[x*co-y*si,x*si+y*co,Z[k],(NX[k]*co-NY[k]*si)*f,(NX[k]*si+NY[k]*co)*f,NZ[k]*f],k=3,workers=-1);q.append(q0[i].mean(1))
    q=np.sort(q,0)[1:4].mean(0);q=np.where(go,30*np.clip(q/np.maximum(np.median(q[go]),8),.55,1.5),np.clip((q-12)*1.18,7,212))[:,None]*np.array([1,1,1.01]);o[k]=lin(np.clip(q,3,225));g[k]=np.where(go,.05,.6)
    MASC['m']=(z==1).astype(np.float32);return o.astype(np.float32),g.astype(np.float32)
# lo que alumbra, como manchas limpias sobre el lente (|z|, y): la luz de día de lado a lado y los proyectores; atrás, la barra completa con
# sus lazos y la tercera luz
LENTES=dict(head=[np.array([(.845,.960),(.858,.960),(.858,.895),(.846,.876),(.80,.862),(.60,.829),(.50,.807),(.45,.786),(.405,.784),(.445,.806),(.50,.821),(.60,.842),(.80,.876),(.838,.892),(.845,.910)]),np.array([(.002,.779),(.355,.783),(.385,.800),(.378,.808),(.350,.795),(.002,.790)]),
  np.array([(.725,.914),(.805,.914),(.805,.930),(.725,.930)]),np.array([(.555,.877),(.632,.877),(.632,.893),(.555,.893)])],
 tail=[np.array([(.002,1.068),(.56,1.068),(.60,1.058),(.64,1.028),(.69,.990),(.70,.998),(.65,1.040),(.61,1.071),(.56,1.082),(.002,1.082)]),np.array([(.70,1.070),(.62,1.012),(.585,.998),(.50,.998),(.46,1.018),(.42,1.050),(.445,1.052),(.475,1.026),(.51,1.009),(.58,1.009),(.61,1.022),(.692,1.074)]),
  np.array([(.725,.977),(.80,.980),(.818,.995),(.828,1.030),(.822,1.066),(.725,1.078),(.725,1.066),(.808,1.056),(.814,1.030),(.804,1.000),(.79,.992),(.725,.990)]),np.array([(.002,1.499),(.150,1.499),(.150,1.511),(.002,1.511)])])
def lente(B,k,paso=.024,alto=.004):  # recorta cada mancha y la acuesta sobre la carrocería, mirando desde adelante (o desde atrás)
    from scipy.spatial import Delaunay
    d=1 if k=='head' else -1;P=B[...,:3];c=P.mean(1);out=[]
    for pol in LENTES[k]:
        q=np.roll(pol,-1,0);bor=np.concatenate([a+(b-a)*np.linspace(0,1,max(1,int(np.ceil(np.hypot(*(b-a))/paso-.3))),endpoint=False)[:,None] for a,b in zip(pol,q)])
        g=np.stack(np.meshgrid(*[np.arange(pol[:,i].min(),pol[:,i].max(),paso) for i in(0,1)]),-1).reshape(-1,2);lj=np.hypot(*(g[:,None]-bor[None]).transpose(2,0,1)).min(1)
        g=np.concatenate([bor,g[(dist(g,pol)>0)&(lj>paso*.55)]]);t=Delaunay(g).simplices;m=g[t].mean(1);t=t[dist(m,pol)>0]
        for s in(1,-1):
            T=P[(d*c[:,0]>1.45)&(s*c[:,2]>-.05)&(c[:,1]>.30)&(c[:,1]<1.56)];A=T[:,0][:,[2,1]];u=T[:,1][:,[2,1]]-A;v=T[:,2][:,[2,1]]-A;D=u[:,0]*v[:,1]-u[:,1]*v[:,0];D[abs(D)<1e-12]=1e-12
            def fondo(g_): w=g_[:,None]*[s,1]-A[None];a=(w[...,0]*v[:,1]-w[...,1]*v[:,0])/D;b=(u[:,0]*w[...,1]-u[:,1]*w[...,0])/D;x=T[:,0,0]+a*(T[:,1,0]-T[:,0,0])+b*(T[:,2,0]-T[:,0,0]);return np.where((a>=-1e-6)&(b>=-1e-6)&(a+b<=1+1e-6),x*d,-9).max(1)
            x=fondo(g)
            for h in((.004,0),(-.004,0),(0,.004),(0,-.004),(.01,0),(-.01,0),(0,.01),(0,-.01)): x=np.where(x<0,fondo(g+h),x)  # un punto que cae justo en una junta toma el de al lado
            print('luz',k,s,x.min().round(3),x.max().round(3));assert (x>1.4).all(),(k,s,'la mancha se sale de la carrocería')
            p=np.c_[(x+alto)*d,g[:,1],g[:,0]*s];r=p[t];n=np.cross(r[:,1]-r[:,0],r[:,2]-r[:,0]);f=n[:,0]*d<0;r[f]=r[f][:,::-1];n[f]*=-1;n/=np.linalg.norm(n,axis=1,keepdims=True);o=np.zeros((len(r),3,8));o[...,:3]=r;o[...,3:6]=n[:,None];out.append(o)
    return np.concatenate(out)
