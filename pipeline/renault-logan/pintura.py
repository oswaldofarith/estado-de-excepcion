# Qué es cada punto del dibujo y de qué color queda. La forma y el dibujo son los de Tripo; aquí la pintura queda pareja (Tripo le dejó
# pintados los reflejos del estudio) y solo conserva las líneas de las latas. La carrocería sale en gris 222 y marcada en la máscara: el
# juego le pone el color. Como el original es azul, el color mismo dice qué es lata y qué no. El dibujo del taxi (c2) es el mismo con la lata ya
# amarilla y con aros de acero.
import os,numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from medidas import *
GRIS=222;AMARILLO=(244,184,44);FABRICA=(24,84,156);MASC={}
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
def vistas(p,s,pi,W,den=500):  # de frente y de atrás, el dibujo sale de la vista limpia ya acomodada sobre el modelo (más nítida que la de Tripo)
    s=s.copy();Z,Y,X,NX=p[:,2],p[:,1],p[:,0],p[:,3];C=np.c_[np.abs(Z),Y]
    for n,d,y0,y1,x0,pol in(('frente',1,.15,.95,1.45,(TROMPA,FARO,MARCO,TOMA)),('atras',-1,.20,1.15,1.65,(FAROT,REFLE))):
        k=np.nonzero((X*d>x0)&(NX*d>.12)&(Y>y0+.004)&(Y<y1-.004)&(np.abs(Z)<.86)&(pi!=2))[0]
        for lejos in(False,True):
            q=k[(pi[k]==3)==lejos];e=170 if lejos else den;im=Image.open(W+'/al-%s.png'%n).convert('RGB');im=np.asarray(im.resize((round(1.9*e),round((y1-y0)*e)),Image.BOX)).astype(np.float32);h,w=im.shape[:2]
            x=((.95-d*Z[q])*e-.5).clip(0,w-1.001);y=((y1-Y[q])*e-.5).clip(0,h-1.001);i,j=y.astype(int),x.astype(int);fy,fx=(y-i)[:,None],(x-j)[:,None];c=(im[i,j]*(1-fx)+im[i,j+1]*fx)*(1-fy)+(im[i+1,j]*(1-fx)+im[i+1,j+1]*fx)*fy
            a=np.clip((NX[q]*d-.35)/.25,0,1)*np.clip((.86-np.abs(Z[q]))/.03,0,1);a*=np.clip((np.max([dist(C[q],P_) for P_ in pol],0)+.022)/.012,0,1);s[q]=s[q]*(1-a[:,None])+c*a[:,None]
    return s
ORLA=None
def zonas(p,s,pi):  # 0 lo negro y los bajos, 1 pintura, 3 vidrio, 4 luces, 5 cromo, 6 plásticos, 7 marco negro de las ventanas
    global ORLA,FUERA;ORLA=np.zeros(len(p),np.float32);FUERA=np.full(len(p),-9.)  # FUERA: distancia al filo de faros y parrillas (negativa por fuera)
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);sg=np.sign(Z);NA=NZ*sg;v=s.max(1);R,G,B=s.T;z=np.ones(len(p),np.int8);r=np.min([np.hypot(X-x,Y-y) for x,y in XR],0);az=(B-R)/(v+12);azul=az>.42;ZY=np.c_[A,Y];XY=np.c_[X,Y];XZ=np.c_[X,A]
    def den(m,q,pol,a=.005,b=-.001): k=np.nonzero(m)[0];d=dist(q[k],pol);FUERA[k]=np.maximum(FUERA[k],d);return k[(d>a)|(d>b)&~azul[k]]
    # los bajos y los guardafangos por dentro
    z[(Y<.40)&~azul&(v<92)]=0;z[(NY<-.75)&(Y<.45)&(X>-1.95)&(X<1.90)]=0;z[Y<np.where(X>1.55,.205,.245)]=0;z[(r<.375)&(Y<.74)]=0;z[(r<.42)&(Y<.72)&(A<.775)]=0;z[(A<.66)&(Y<.62)&(np.abs(X)<1.70)]=0
    z[(np.abs(np.abs(X)-.935)<.05)&(Y<.45)&~azul]=0                                                         # los faldones de las ruedas
    # la trompa
    f=(X>1.42)&(NX>-.2)&(r>.375);k=den(f&(Y>.53)&(Y<.86)&(A<.47),ZY,TROMPA);z[k]=np.where(v[k]>92,5,6);d=np.full(len(p),-9.);k=np.nonzero(f&(Y>.64)&(Y<.88)&(A>.40))[0];d[k]=dist(ZY[k],FARO);z[d>0]=4;FUERA[k]=np.maximum(FUERA[k],d[k])
    k=np.nonzero(f&(X<1.98)&(A>.66)&(Y>.64)&(Y<.88))[0];d=dist(XY[k],FARO_L);FUERA[k]=d;z[k]=np.where(d>0,4,1)
    k=den(f&(A>.38)&(Y>.28)&(Y<.54),ZY,MARCO);z[k]=6;k=np.nonzero(f&(X>1.75)&(np.hypot(A-NEBLI[0],Y-NEBLI[1])<NEBLI[2]))[0];z[k]=4
    k=den(f&(Y<.44)&(Y>.25)&(A<.53),ZY,TOMA);z[k]=6
    # la cola
    f=(X<-1.60)&(NX<.25)&(r>.375);k=np.nonzero(f&(Y>.75)&(Y<1.05)&(A>.50))[0];d=dist(ZY[k],FAROT);FUERA[k]=d;z[k[d>0]]=4;k=np.nonzero(f&(X>-1.98)&(A>.66)&(Y>.76)&(Y<1.04))[0];d=dist(XY[k],FAROT_L);FUERA[k]=d;z[k]=np.where(d>0,4,1)
    k=np.nonzero(f&(Y>.41)&(Y<.49)&(A>.51)&(A<.74))[0];d=dist(ZY[k],REFLE);z[k[d>-.002]]=4;FUERA[k]=np.maximum(FUERA[k],d);k=np.nonzero(f&(Y<.33))[0];z[k[dist(ZY[k],BAJO)>0]]=0
    k=np.nonzero(f&(np.abs(Z+.01)<.050)&(np.abs(Y-.930)<.058)&~azul&(v>85))[0];z[k]=5;k=np.nonzero(f&(np.hypot(Z+.01,Y-.787)<.026)&~azul)[0];z[k]=np.where(v[k]>95,5,6)  # el rombo y la cerradura
    # techo, parabrisas y vidrio de atrás, vistos desde arriba
    k=den((NY>.15)&(X>.26)&(X<1.24)&(Y>.90)&(A<.72),XZ,PARAB);z[k]=3;k=np.nonzero((X>.94)&(X<1.30)&(Y>.90)&(Y<1.12)&(A<.72)&~azul&(v<85)&(z==1))[0];z[k]=6
    k=den((X<-1.08)&(X>-1.82)&(Y>1.05)&(A<.62)&(NY>-.1),XZ,LUNETA);z[k]=3
    te=(Y>1.30)&(NY>.4)&(X>-1.16)&(X<.33);k=np.nonzero(te&(np.abs(A-.533)<.026)&(~azul&(v<105)|(np.abs(A-.533)<.008)))[0];z[k]=8
    # el costado
    k=np.nonzero((Y>.94)&(Y<1.45)&(X>-1.12)&(X<.86)&(A>.48)&(A<piel_z(Y)+np.where(X>.45,.030,.055)))[0];d=dist(XY[k],VENT);FUERA[k]=np.maximum(FUERA[k],np.where(d>-.022,d,-9));k=k[(d>.004)|(d>-.010)&~azul[k]&(v[k]<95)];z[k]=7
    k=np.nonzero((X>.50)&(X<.88)&(A>.78)&(Y>.955)&(Y<1.14)&(A>piel_z(Y)+.030))[0];z[k]=np.where((v[k]>125)&(X[k]>.60)&(Y[k]<1.075)&(Y[k]>1.015)&(NA[k]>.4)&~azul[k],4,np.where((NX[k]>-.45)&(Y[k]>.99),1,6))  # el espejo: la tapa es de lata
    k=np.nonzero((A>.78)&(np.hypot(X+.082,Y-.755)<.019)&~azul)[0];z[k]=5                                      # la cerradura de la puerta
    z[(r<.330)&(Y<.65)]=0;z[pi==2]=0
    # los bordes, parejos: cada punto se queda con lo que son la mayoría de sus vecinos
    for lejos in(False,True):
        q=np.nonzero((pi!=2)&((pi==3)==lejos))[0]
        if not len(q): continue
        N_=p[:,3:]*.006;a=q;t=cKDTree(np.c_[p[a,:3],N_[a]]);e,i=t.query(np.c_[p[q,:3],N_[q]],k=40,workers=-1);za=z[a][i];w=np.exp(-(e/(.012 if lejos else .0055))**2/2)+1e-9;f=((za!=1)*w).sum(1)/w.sum(1);ORLA[q]=f;c=(z[q]==1)&(f>.5);d=(z[q]!=1)&(f<.5);z[q[d]]=1
        j=np.nonzero(c)[0];b=za[j];n=np.stack([(b==t_).sum(1) for t_ in(0,3,4,5,6,7,8)],1).argmax(1);z[q[j]]=np.array([0,3,4,5,6,7,8])[n]
    return z
def _media(p,v,k,na,nc,rng,vec):  # el tono de la vecindad de cada punto
    a=rng.choice(k,min(len(k),na),False);t=cKDTree(p[a,:3]);ce=a[:nc];me=np.median(v[a][t.query(p[ce,:3],k=vec,workers=-1)[1]],1);e,i=cKDTree(p[ce,:3]).query(p[k,:3],k=4,workers=-1);w=1/(e+.01);return (me[i]*w).sum(1)/w.sum(1)
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);s=vistas(p,s,pi,os.environ['W']);v=s.max(1);gr=s.mean(1,keepdims=True);g=np.full(len(p),.10,np.float32);z=zonas(p,s,pi);MASC['z']=z;rng=np.random.default_rng(1);r=np.ones(len(p),np.float32)
    # la pintura: cuánto se aparta cada punto del tono de su vecindad; de ahí salen las líneas de las latas
    k=np.nonzero(z==1)[0];me=_media(p,v,k,260000,26000,rng,60);r[k]=np.clip((v[k]+4)/(me+4),.12,1);r=np.where(r>.76,1,r/.76)
    r[(A>.74)&(X>.50)&(X<.80)&(Y>.89)&(Y<.968)]=1                                                            # la sombra del espejo
    r[(A>.70)&(X>.93)&(X<1.03)&(Y>.80)&(Y<1.0)]=1;r[(A>.70)&(np.abs(X-.05)<.07)&(np.abs(Y-.745)<.03)]=1
    r[(FUERA<0)&(FUERA>-.022)&(z==1)]=1                                                                       # el filo de faros y parrillas, limpio
    k=(z==4)&(FUERA>0)&(FUERA<.0045);s[k]*=.25;k=np.nonzero(z==4)[0];k=k[(X[k]<-1.6)&(Y[k]<.5)];s[k]=np.maximum(s[k],np.array([150,16,20.]))  # reborde del faro; el reflector, rojo entero
    r[(X>.50)&(X<.88)&(Y>.94)&(Y<1.14)&(A>piel_z(Y)+.030)]=1                                                    # el espejo, sin manchas
    r[(np.abs(X)>2.0)&(A<.275)&(np.abs(Y-.475)<.085)]=1                                                      # donde van las placas
    r=np.where((z==1)&(ORLA>.08),np.maximum(r,.9),r);w=np.min([np.hypot(X-x,Y-y) for x,y in XR],0);r[(w<.420)&(A>.78)&(Y<.74)]=1
    q=gr;o=lin(np.clip(np.where(q>50,50+(q-50)*.35,q)*.8,7,70));o=np.repeat(o,3,1);g[:]=np.where(Y<.45,.05,.12)
    sin=lambda k,f=.12:gr[k]*(1-f)+np.where((s[k,:1]>s[k,2:]),s[k],gr[k])*f                                 # sin el azul que se refleja
    k=z==6;q=sin(k);o[k]=lin(np.clip(np.where(q>70,70+(q-70)*.5,q),8,112));g[k]=.18
    k=z==5;q=sin(k);o[k]=lin(np.clip(q*1.08,20,222));g[k]=.6
    k=z==1;o[k]=lin(GRIS)*np.power(r[k],1.9)[:,None];g[k]=.75
    k=z==4;o[k]=lin(np.clip(np.where((s[k,:1]>s[k,2:]-4),s[k],gr[k])*1.06,0,250));g[k]=.8
    # vidrios: los que Tripo pintó con lo que se ve adentro, más oscuros
    k=z==3;q=gr[k];o[k]=lin(np.clip((q-20)*.62+9,9,96)*np.array([.95,1.0,1.02]));g[k]=1
    k=z==8;o[k]=lin(12);g[k]=.3
    k=z==7;d=np.full(len(p),9.);d[k]=dist(p[k][:,:2],VENT);q=gr[k];o[k]=lin(np.clip((q-20)*.62+9,8,96)*np.array([.95,1.0,1.02]));g[k]=np.where((q[:,0]<34)|(d[k]<.02),.6,1)
    # llantas: sin la luz de arriba pintada, que al girar daría vueltas con ellas
    k=np.nonzero(pi==2)[0];x,y=X[k]-XR[0][0],Y[k]-XR[0][1];ra=np.hypot(x,y);go=ra>.2165;f=.03;t=cKDTree(np.c_[x,y,Z[k],NX[k]*f,NY[k]*f,NZ[k]*f][::2]);q0=gr[k,0][::2]
    def gira(m):  # m partes iguales: cada punto toma el promedio de todas, y con eso se va la luz y queda limpio
        q=[]
        for j in range(m): co,si=np.cos(j*2*np.pi/m),np.sin(j*2*np.pi/m);e,i=t.query(np.c_[x*co-y*si,x*si+y*co,Z[k],(NX[k]*co-NY[k]*si)*f,(NX[k]*si+NY[k]*co)*f,NZ[k]*f],k=3,workers=-1);q.append(q0[i].mean(1))
        return np.sort(q,0)[1:-1].mean(0)
    a=np.clip((ra-.070)/.008,0,1);q=gira(5)*a+gira(4)*(1-a);q=np.where(ra<.030,gr[k,0],q)                    # los rayos van de cinco en cinco y los pernos de cuatro en cuatro
    q=np.where(go,30*np.clip(q/np.maximum(np.median(q[go]),8),.55,1.5),np.clip((q-12)*1.18,7,212))[:,None]*np.array([1,1,1.01]);o[k]=lin(np.clip(q,3,225));g[k]=np.where(go,.05,.6)
    m=(z==1).astype(np.float32);MASC['m']=m;c2=np.where(m[:,None]>0,lin(AMARILLO)*np.power(r,1.9)[:,None],o)
    return o.astype(np.float32),g.astype(np.float32),c2.astype(np.float32)
def acero(x,y):  # el aro de acero del taxi: tapa lisa al centro, doce huecos y el labio de afuera
    r=np.hypot(x,y);a=np.arctan2(y,x);v=np.interp(r,[0,.050,.056,.060,.066,.096,.100,.105,.118,.140,.166,.171,.176,.186,.193,.196,.200,.212,.2165],[176,172,150,96,160,152,92,128,150,136,118,58,112,128,104,70,150,164,96])
    b=(a+np.pi/12)%(np.pi/6)-np.pi/12;h=np.hypot(b*.150/.0155,(r-.150)/.0118);v=np.where(h<1,14+16*np.clip((h-.6)/.4,0,1),np.where(h<1.28,v*(.62+.38*(h-1)/.28),v))
    b=(a+np.pi/6)%(np.pi/3)-np.pi/6;v=np.where((np.abs(b*r)<.0022)&(r>.062)&(r<.078),88,v);return np.repeat(v[:,None],3,1)*np.array([.985,1,1.02])
# lo que alumbra, como manchas limpias sobre el lente (|z|, y): los dos focos y la luz de día; atrás, lo rojo de arriba y de abajo
def _c(z,y,r,n=9): t=np.arange(n)*2*np.pi/n;return np.c_[z+r*np.cos(t),y+r*np.sin(t)]
LENTES=dict(head=[_c(.655,.790,.042,11),_c(.520,.722,.026),np.array([(.774,.835),(.768,.785),(.742,.747),(.700,.724),(.615,.700),(.612,.713),(.690,.738),(.728,.760),(.748,.795),(.752,.842)])],
 tail=[np.array([(.553,.942),(.556,.988),(.63,.996),(.70,.994),(.735,.978),(.738,.925),(.665,.922),(.630,.940)]),np.array([(.546,.797),(.546,.832),(.63,.836),(.70,.844),(.745,.858),(.765,.850),(.765,.815),(.735,.797),(.60,.790)])])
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
