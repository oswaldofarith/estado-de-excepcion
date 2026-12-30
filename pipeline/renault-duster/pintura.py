# Qué es cada punto del dibujo y de qué color queda. La forma es la de Tripo; el dibujo sale de las cuatro vistas limpias acomodadas encima
# (alinea.py) y, donde ellas no ven, de lo que pintó Tripo. La pintura queda pareja, sin los reflejos del estudio, y solo conserva las líneas
# de las latas. Sale en gris 222 y marcada en la máscara: el juego le pone el color. Como el original es azul, el color dice qué es lata.
import os,numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from medidas import *
GRIS=222;FABRICA=(24,84,156);MASC={}
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
TECHO=np.array([(-1.9,1.50),(-1.85,1.536),(-1.65,1.571),(-1.45,1.591),(-1.25,1.605),(-1.05,1.615),(-.75,1.621),(-.45,1.620),(-.25,1.612),(-.05,1.598),(.15,1.574),(.25,1.557),(.35,1.532)])
_r=lambda v,a,b:np.clip((v-a)/(b-a),0,1)
def vistas(p,s,pi,W,den=640):
    s=s.copy();X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);esp=(X>.50)&(X<.84)&(Y>1.03)&(Y<1.26)
    fr=(Y>.24)&(X>1.45)|(Y>1.15)&(X>.15)&(X<1.25)&(A<.72)
    # (vista, ancho, eje de la imagen, cuánto manda en cada punto)
    for n,an,u,a in(('frente',2.2,-Z,np.maximum(_r(NX,.30,.55),(NX>-.35)*(A<.50)*(X>1.7)*((Y>.68)&(Y<1.01)|(Y>.33)&(Y<.55)))*fr*_r(-A,-.86,-.83)),('atras',2.2,Z,_r(-NX,.30,.55)*(X<-1.6)*(Y>.30)*_r(-A,-.80,-.77)),
      ('izquierda',4.5,-X,_r(-NZ,.55,.80)*(Z<0)),('derecha',4.5,X,_r(NZ,.55,.80)*(Z>0))):
        if an>3: a=a*(Y>.30)*(X<1.98)*(X>-1.99)*(~esp|(A>piel_z(Y)+.03))*((A>piel_z(Y)-.06)|(Y>1.5))*(np.min([np.hypot(X-x,Y-y) for x,y in XR],0)>.40)
        k=np.nonzero((a>0)&(pi!=2))[0]
        for lejos in(False,True):
            q=k[(pi[k]==3)==lejos]
            if not len(q): continue
            e=170 if lejos else den;im=Image.open(W+'/al-%s.png'%n).convert('RGB');im=np.asarray(im.resize((round(an*e),round(1.8*e)),Image.BOX)).astype(np.float32);h,w=im.shape[:2]
            x=((an/2+u[q])*e-.5).clip(0,w-1.001);y=((1.8-Y[q])*e-.5).clip(0,h-1.001);i,j=y.astype(int),x.astype(int);fy,fx=(y-i)[:,None],(x-j)[:,None];c=(im[i,j]*(1-fx)+im[i,j+1]*fx)*(1-fy)+(im[i+1,j]*(1-fx)+im[i+1,j+1]*fx)*fy
            b=a[q]*(c.min(1)<205 if an>3 else True);s[q]=s[q]*(1-b[:,None])+c*b[:,None]
    return s
ORLA=None
def zonas(p,s,pi):  # 0 los bajos, 1 pintura, 3 vidrio, 4 luces, 5 cromo, 6 plástico negro, 7 ventanas con su marco, 8 protectores grises, 9 placas
    global ORLA;ORLA=np.zeros(len(p),np.float32)
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);NA=NZ*np.sign(Z);v=s.max(1);R,G,B=s.T;r=np.min([np.hypot(X-x,Y-y) for x,y in XR],0);az=(B-R)/(v+12);azul=az>.42;ZY=np.c_[A,Y];XY=np.c_[X,Y]
    z=np.where(azul,1,6).astype(np.int8)
    def en(m,q,pol,a=0.,color=True): k=np.nonzero(m)[0];d=dist(q[k],pol);return k[(d>a)&(~azul[k] if color else True)]
    # donde el brillo del estudio borró el azul sigue siendo lata: el capó, el techo, los hombros y todo lo claro que no es de otra cosa
    z[(z==6)&(v>78)&(Y>.62)]=1;z[(z==6)&(Y>.80)&(A>.70)&(X>.85)&(X<1.75)]=1;z[(Y>.99)&(X>1.17)&(X<2.02)&(NY>.25)&(A<.86)&(v>40)]=1;z[(Y>1.50)&(NY>.35)]=1;z[(Y>.93)&(A>.60)&(X<.80)&(X>-1.95)&(v>45)]=1
    z[(z==6)&(Y>1.44)&(X<-1.45)&(v>45)]=1;z[(z==6)&(Y>1.26)&(X<-1.62)&(A>.44)]=1;z[(z==1)&(Y<.31)]=6
    reja=dist(XY,REJA)>-.003;z[reja&~azul&(A>.78)&(Y<1.12)]=6
    # vidrios
    k=np.nonzero(~azul&(X>.285)&(X<1.22)&(Y>1.150)&(Y<1.527-.06*A*A)&(A<.76)&(NA<.75)&(NY>.10))[0];z[k]=3
    k=en((X<-1.55)&(Y>1.10)&(NX<.2),ZY,LUNETA,-.03);z[k[(dist(ZY[k],LUNETA)>-.002)|(v[k]<62)&(NA[k]<.35)]]=3
    piel=A<piel_z(Y)+np.where(X>.45,.045,.09);co=(A>.50)&piel&(Y>1.0)&(Y<1.56)
    k=en(co&(X>-1.0)&(X<.85),XY,VENT);z[k]=7;k=np.nonzero(co&(X<-.09)&(X>-.37)&(Y<1.52))[0];z[k[dist(XY[k],VENT)>.010]]=7;k=en(co&(X<-1.0)&(X>-1.55),XY,VENT_T);z[k]=7
    # techo: las barras, plateadas arriba y negras en las puntas y por dentro
    k=np.nonzero((A>.385)&(A<.63)&(X>-1.66)&(X<.27)&(Y>np.interp(X,*TECHO.T)-.012-.10*(A-.4)*(A>.4))&((Y>np.interp(X,*TECHO.T)+.004)|~azul))[0];z[k]=np.where(v[k]>118,5,6)
    k=np.nonzero((A>.52)&(A<.66)&(X>-.60)&(X<-.08)&(Y>1.555)&(Y<1.614))[0];z[k]=1  # la lata pegada a la barra, que venía con pedacitos plateados
    k=np.nonzero((A>.37)&(A<.60)&(X>-1.35)&(X<.02)&(Y<np.interp(X,*TECHO.T)+.007)&(Y>1.55)&(NY>.5))[0];z[k]=1
    # espejos
    k=np.nonzero((X>.49)&(X<.85)&(Y>1.03)&(Y<1.26)&(A>piel_z(Y)+.040))[0];z[k]=np.where((v[k]>92)&(NX[k]>-.75)&(Y[k]>1.115),5,np.where((NX[k]<-.80)&(A[k]>.87)&(v[k]>50),3,6))
    # la trompa
    f=(X>1.50)&(NX>-.2)&(r>.36);k=en(f&(Y>.66)&(Y<1.02)&(A<.55),ZY,TROMPA,-.010);z[k]=np.where(v[k]>96,5,6)
    k=en(f&(Y<.68)&(A<.66),ZY,SKID,-.012);z[k]=8;k=en(f&(Y<.56),ZY,PARR);z[k]=6;k=en(f&(X>1.9)&(Y<.65),ZY,PLACA,0,False);z[k]=9;k=en(f&(X>1.7)&(Y<.5),ZY,NIEB,0,False);z[k]=4
    k=np.nonzero(f&(A>.40)&(Y>.74)&(Y<1.0))[0];d=dist(ZY[k],FARO);z[k[(d>-.004)&(NX[k]>.30)&~azul[k]|(d>.006)&(NX[k]>.30)]]=4;q=k[NX[k]<=.45];z[q[dist(XY[q],FARO_L)>-.003]]=4
    z[(z==1)&(X>1.7)&(A<.42)&(Y>.30)&(Y<.55)]=6
    # la cola
    f=(X<-1.60)&(NX<.25)&(r>.36);k=np.nonzero(f&(Y>.88)&(Y<1.20)&(A>.50))[0];d=dist(ZY[k],PILOTO);z[k[(d>-.003)&(NX[k]<-.30)]]=4;q=k[NX[k]>=-.45];z[q[dist(XY[q],FAROT_L)>-.003]]=4
    k=en(f&(Y<.68)&(A<.70),ZY,SKIDT,-.010);z[k]=8;k=np.nonzero(f&(Y>.39)&(Y<.51)&(A>.63)&(R-B>38))[0];z[k]=4;k=en(f&(X<-1.95)&(Y>.77)&(Y<.90),ZY,PLACAT,0,False);z[k]=9
    k=en(f&(Y>.90)&(Y<1.01),ZY,LISTON,-.01);z[k]=np.where((v[k]>105)&(A[k]<.31)&(Y[k]>.935)&(Y[k]<.99),5,6);k=np.nonzero(f&(Y>1.02)&(Y<1.15)&(A<.06)&~azul)[0];z[k]=5
    k=np.nonzero(f&(Z<-.30)&(Z>-.48)&(Y<.40)&(v>62)&(z!=8))[0];z[k]=5
    # el costado: la luz de giro y la chapa de la puerta
    k=np.nonzero((A>.80)&(X>.895)&(X<.985)&(Y>.805)&(Y<.862)&~azul&(v>95))[0];z[k]=4;k=np.nonzero((A>.80)&(np.hypot(X+.10,Y-.863)<.018)&~azul)[0];z[k]=5
    # los bajos y los guardafangos por dentro
    z[(NY<-.75)&(Y<.42)&(z!=8)]=0;z[Y<.225]=0;z[(r<.372)&(Y<.80)]=0;z[(r<.46)&(Y<.84)&(A<.79)]=0;z[(A<.72)&(Y<.62)&(np.abs(X)<1.62)]=0;z[pi==2]=0
    # los bordes, parejos: cada punto se queda con lo que son la mayoría de sus vecinos
    for lejos in(False,True):
        q=np.nonzero((pi!=2)&((pi==3)==lejos))[0]
        if not len(q): continue
        N_=p[:,3:]*.006;t=cKDTree(np.c_[p[q,:3],N_[q]]);e,i=t.query(np.c_[p[q,:3],N_[q]],k=40,workers=-1);za=z[q][i];w=np.exp(-(e/(.012 if lejos else .0045))**2/2)+1e-9;f=((za!=1)*w).sum(1)/w.sum(1);ORLA[q]=f;c=(z[q]==1)&(f>.5);d=(z[q]!=1)&(f<.5);z[q[d]]=1
        j=np.nonzero(c)[0];b=za[j];n=np.stack([(b==t_).sum(1) for t_ in(0,3,4,5,6,7,8,9)],1).argmax(1);z[q[j]]=np.array([0,3,4,5,6,7,8,9])[n]
    return z
def _media(p,v,k,na,nc,rng,vec):  # el tono de la vecindad de cada punto
    a=rng.choice(k,min(len(k),na),False);t=cKDTree(p[a,:3]);ce=a[:nc];me=np.median(v[a][t.query(p[ce,:3],k=vec,workers=-1)[1]],1);e,i=cKDTree(p[ce,:3]).query(p[k,:3],k=4,workers=-1);w=1/(e+.01);return (me[i]*w).sum(1)/w.sum(1)
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);s=vistas(p,s,pi,os.environ['W']);v=s.max(1);gr=s.mean(1,keepdims=True);g=np.full(len(p),.10,np.float32);z=zonas(p,s,pi);MASC['z']=z;rng=np.random.default_rng(1);r=np.ones(len(p),np.float32)
    # la pintura: cuánto se aparta cada punto del tono de su vecindad; de ahí salen las líneas de las latas
    k=np.nonzero(z==1)[0];me=_media(p,v,k,260000,26000,rng,60);r[k]=np.clip((v[k]+4)/(me+4),.12,1);r=np.where(r>.76,1,r/.76)
    r=np.where((z==1)&(ORLA>.08),np.maximum(r,.9),r);w=np.min([np.hypot(X-x,Y-y) for x,y in XR],0);r[(w<.425)&(A>.78)&(Y<.80)]=1
    k=(Z<0)&(Y>.80)&(Y<1.03)&((X>1.14)&(X<1.36)|(X<-1.1)&(X>-1.75)&(NZ<-.4));r[k]=np.maximum(r[k],.92)         # la tapa de gasolina va solo a la derecha
    te=(z==1)&(Y>1.5)&(NY>.8)&(X<-.47)&(X>-1.47);b=np.min([np.abs(A-q) for q in(.10,.21,.32)],0);r=np.where(te,r*(1-.16*np.exp(-(b/.0045)**2)*_r(X,-1.47,-1.42)*_r(-X,.47,.52)),r)  # los nervios del techo
    q=gr;o=lin(np.clip(np.where(q>50,50+(q-50)*.35,q)*.8,7,60));o=np.repeat(o,3,1);g[:]=.05
    sin=lambda k,f=.12:gr[k]*(1-f)+np.where((s[k,:1]>s[k,2:]),s[k],gr[k])*f                                 # sin el azul que se refleja
    k=z==6;q=sin(k);o[k]=lin(np.clip(np.where(q>62,62+(q-62)*.4,q),9,100));g[k]=.16;k=(z==6)&(X>1.7)&(A<.42)&(Y>.33)&(Y<.54);o[k]=lin(np.clip(gr[k]*.75,8,34))  # la toma de abajo, sin los garabatos
    k=z==5;q=sin(k);o[k]=lin(np.clip(q*1.05,24,222));g[k]=.6
    k=z==8;q=sin(k,0);q=np.where(q<92,92+(q-92)*.45,q);o[k]=lin(np.clip(q,52,178)*np.array([1,.995,.985]));g[k]=.3
    k=z==9;o[k]=lin(np.array([226,226,222]));g[k]=.25
    k=z==1;o[k]=lin(GRIS)*np.power(r[k],1.9)[:,None];g[k]=.75
    k=z==4;o[k]=lin(np.clip(np.where((s[k,:1]>s[k,2:]-4),s[k],gr[k])*1.06,0,250));g[k]=.8
    # vidrios: los que tienen pintado lo que se ve adentro, más oscuros
    k=z==3;q=gr[k];o[k]=lin(np.clip((q-20)*.62+9,9,96)*np.array([.95,1.0,1.02]));g[k]=1
    k=z==7;d=np.full(len(p),-9.);d[k]=np.max([dist(p[k][:,:2],V_) for V_ in(V1,V2,V3)],0);q=gr[k];vi=d[k]>0;o[k]=np.where(vi[:,None],lin(np.clip((q-20)*.62+9,8,96)*np.array([.95,1.0,1.02])),lin(np.clip(q*.85,9,52)*np.ones(3)));g[k]=np.where(vi,1,.3)
    # llantas: sin la luz de arriba pintada, que al girar daría vueltas con ellas
    k=np.nonzero(pi==2)[0];x,y=X[k]-XR[0][0],Y[k]-XR[0][1];ra=np.hypot(x,y);go=ra>.2375;im=np.asarray(Image.open(os.environ['W']+'/al-llanta.png')).astype(np.float32)
    i,j=[((.26+t*1.017)*1000-.5).clip(0,518.9) for t in(-y,x)];a,b=i.astype(int),j.astype(int);u,w=i-a,j-b;q=(im[a,b]*(1-w)+im[a,b+1]*w)*(1-u)+(im[a+1,b]*(1-w)+im[a+1,b+1]*w)*u  # el aro de las vistas de costado, ya sin luces ni pinzas (llanta.py)
    e=im[a,b];hondo=_r(-NZ[k],-.62,-.30);q=np.where(go,28,np.clip((q-12)*1.18,8,212)*(1-hondo)+np.minimum(q,46)*.62*hondo)
    q=np.where(go,np.clip(gr[k,0]*.55+13,20,44),q)[:,None]*np.array([1,1,1.01]);w=(NZ[k]>.5)&(Z[k]>.80)
    q[w&(ra<.030)]=20;e=np.abs(x)/.0145+np.abs(y)/.0225;q[w&(e<1)&(e>.42)]=(200,202,205);o[k]=lin(np.clip(q,3,225));g[k]=np.where(go,.05,.6)
    MASC['m']=(z==1).astype(np.float32);return o.astype(np.float32),g.astype(np.float32)
# lo que alumbra, como manchas limpias sobre el lente (|z|, y): los dos proyectores y la luz de día; atrás, los cuatro arcos rojos
def _c(z,y,r,n=9): t=np.arange(n)*2*np.pi/n;return np.c_[z+r*np.cos(t),y+r*np.sin(t)]
def _tira(q,a): q=np.array(q,float);t=np.gradient(q,axis=0);n=np.c_[-t[:,1],t[:,0]];n/=np.linalg.norm(n,axis=1,keepdims=True);return np.concatenate([q+n*a/2,(q-n*a/2)[::-1]])
def _arco(sx,sy): t=np.linspace(.09,np.pi/2-.09,8);c,s_=np.cos(t)**.55,np.sin(t)**.55;return _tira(np.c_[.661+sx*.081*c,1.042+sy*.087*s_],.016)
LENTES=dict(head=[_c(.668,.905,.036,12),_c(.535,.918,.026,10),_tira([(.500,.812),(.522,.790),(.552,.783),(.63,.804),(.71,.827),(.748,.842),(.757,.870),(.762,.92),(.764,.965)],.016)],tail=[_arco(i,j) for i in(1,-1) for j in(1,-1)])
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
