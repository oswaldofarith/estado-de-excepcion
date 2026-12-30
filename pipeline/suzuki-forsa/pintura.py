# Qué es cada punto del dibujo y de qué color queda. La forma y el dibujo son los de Tripo; aquí la pintura queda pareja (Tripo le dejó
# pintados los reflejos del estudio) y solo conserva las líneas de las latas. La carrocería sale en gris 222 y marcada en la máscara: el
# juego le pone el color. Como el modelo se hizo en azul, el color mismo dice qué es lata y qué no.
import os,numpy as np
from scipy.spatial import cKDTree
from medidas import *
GRIS=222;MASC={}
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
ORLA=None;CANAL=[]
def zonas(p,s,pi):  # 0 bajos y guardafangos, 1 pintura, 3 vidrio, 4 luces, 6 plásticos y cromos, 8 capó negro del tuneado
    global ORLA;ORLA=np.zeros(len(p),np.float32)
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);R,G,B=s.T;az=(B-R)/(v+12);azul=(az>.42)&(B-R>30)|(v>104)&(B-R>26)&(az>.17);r=np.min([np.hypot(X-x,Y-y) for x,y in XR],0);XY=np.c_[X,Y];ZY=np.c_[A,Y];XZ=np.c_[X,A]
    z=np.where(azul,1,6).astype(np.int8);z[(z==6)&(R-B>45)&(v>70)&(Y>.35)]=4
    def den(m,q,pol,a=.004): k=np.nonzero(m)[0];return k[dist(q[k],pol)>a]
    # bajos y guardafangos por dentro
    z[(Y<.20)&(NY<-.5)&~azul]=0;z[(NY<-.8)&(Y<.30)&(np.abs(X)<1.6)]=0;z[(r<HUECO-.004)&(Y<.62)&(A<ZR[1]-.05)]=0;z[(A<.52)&(Y<.45)&(np.abs(X)<1.45)]=0
    # el techo y el capó traen pintado el reflejo del cielo: todo lo claro ahí es lata
    z[(NY>.45)&(Y>1.18)&(X<.16)&(v>140)]=1
    if not TUN: z[(NY>.45)&(X>.80)&(X<1.62)&(Y>.70)&(v>95)&~((A<.03)&(X>1.52))]=1
    # las canaletas del techo, rectas y parejas
    te=(NY>.35)&(Y>1.18)&(X>-1.29)&(X<.17);cn=np.nonzero(te&~azul&(v<140)&(A>.42)&(A<.50)&(pi==0))[0]
    for s_ in(1,-1):
        q=cn[Z[cn]*s_>0];xb=np.linspace(-1.25,.14,24);yb=np.array([np.median(A[q][np.abs(X[q]-x)<.05]) for x in xb]);yb=np.polyval(np.polyfit(xb,yb,3),xb);d=np.abs(A-np.interp(X,xb,yb));m=te&(Z*s_>0)&(d<.040);z[m]=np.where(d[m]<.0105,6,1);CANAL.append((s_,xb,yb))
    # las luces
    f=(X>1.40)&(Y>.45)&(Y<.75);z[den(f&(NX>.25),ZY,FARO)]=4;z[den(f&(A>.60)&(X<1.70),XY,FARO_L)]=4;f=(X<-1.45)&(Y>.5)&(Y<.80);z[den(f&(NX<-.25),ZY,FAROT,-.002)]=4;z[den(f&(A>.62),XY,FAROT_L,-.002)]=4
    # los vidrios
    k=den((NY>.12)&(X>.15)&(X<.82)&(Y>.80)&(A<.66),XZ,PARAB);z[k]=3;z[den((X<-1.15)&(Y>.87)&(NX<-.1),ZY,LUNETA)]=3
    for L in VENT: z[den((A>.44)&(A<piel_z(Y)+.02)&(Y>.82)&(Y<1.28)&(NZ*np.sign(Z)>.3)&(np.abs(X)<1.45)&~((X>.33)&(Y<.97)&(A>piel_z(Y)-.005)),XY,L)]=3
    if TUN: k=np.nonzero((NY>.30)&(X>.80)&(X<1.67)&(A<.625)&(Y>.62)&(z==6))[0];k=np.r_[k,np.nonzero((X>.86)&(X<1.62)&(A<.58)&(Y>.66)&(z==6))[0]];z[k]=8
    z[pi==2]=0
    # los bordes, parejos: cada punto se queda con lo que son la mayoría de sus vecinos; así las juntas finas vuelven a ser lata
    for lejos in(False,True):
        q=np.nonzero((pi!=2)&((pi==3)==lejos))[0]
        if not len(q): continue
        N_=p[:,3:]*.006;t=cKDTree(np.c_[p[q,:3],N_[q]]);e,i=t.query(np.c_[p[q,:3],N_[q]],k=80,workers=-1);za=z[q][i];fino=(X[q]>.78)&(X[q]<1.05)&(NY[q]>.5)&(A[q]<.36)|(X[q]>1.5)&(Y[q]<.67)&(A[q]<.62)|(Y[q]>1.18)&(NY[q]>.3);w=np.exp(-(e/(.012 if lejos else np.where(fino,.0038,.0070)[:,None]))**2/2)+1e-9;f=((za!=1)*w).sum(1)/w.sum(1);ORLA[q]=f;c=(z[q]==1)&(f>.5);d=(z[q]!=1)&(f<.5)&(z[q]!=3);z[q[d]]=1
        j=np.nonzero(c)[0];b=za[j];U=(0,3,4,6,8);n=np.stack([(b==t_).sum(1) for t_ in U],1).argmax(1);z[q[j]]=np.array(U)[n]
    return z
def _media(p,v,k,na,nc,rng,vec):  # el tono de la vecindad de cada punto
    a=rng.choice(k,min(len(k),na),False);t=cKDTree(p[a,:3]);ce=a[:nc];me=np.median(v[a][t.query(p[ce,:3],k=vec,workers=-1)[1]],1);e,i=cKDTree(p[ce,:3]).query(p[k,:3],k=4,workers=-1);w=1/(e+.01);return (me[i]*w).sum(1)/w.sum(1)
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);gr=s.mean(1,keepdims=True);g=np.full(len(p),.10,np.float32);z=zonas(p,s,pi);MASC['z']=z;rng=np.random.default_rng(1);r=np.ones(len(p),np.float32)
    # la pintura: cuánto se aparta cada punto del tono de su vecindad; de ahí salen las líneas de las latas
    k=np.nonzero(z==1)[0];me=_media(p,v,k,260000,26000,rng,60);r[k]=np.clip((v[k]+4)/(me+4),.12,1);r=np.where(r>.74,1,r/.74)
    if TUN: r[(Z>.55)&(X>-1.53)&(X<-1.32)&(Y>.60)&(Y<.78)]=1      # la tapa de gasolina va solo a la izquierda
    q=gr;o=np.repeat(lin(np.clip(np.where(q>50,50+(q-50)*.35,q)*.8,7,70)),3,1);g[:]=np.where(Y<.45,.05,.12)
    sin=lambda k,f=.12:gr[k]*(1-f)+np.where((s[k,:1]>s[k,2:]),s[k],gr[k])*f                                 # sin el azul que se refleja
    k=z==6;q=sin(k);e=q.max(1);o[k]=lin(np.clip(np.where(q>95,95+(q-95)*.85,q*.92),7,235));g[k]=np.where(e>120,.7,.28)
    k=z==1;o[k]=lin(GRIS)*np.power(r[k],1.9)[:,None];g[k]=.75
    k=z==4;o[k]=lin(np.clip(np.where((s[k,:1]>s[k,2:]-4),s[k],gr[k])*1.08,0,250));g[k]=.8
    k=z==3;q=gr[k];o[k]=lin(np.clip((q-20)*.66+9,9,60)*np.array([.95,1.0,1.02]));g[k]=1
    for s_,xb,yb in CANAL: k=(NY>.35)&(Y>1.18)&(X>-1.29)&(X<.17)&(Z*s_>0)&(z!=1)&(z!=3)&(np.abs(A-np.interp(X,xb,yb))<.02);o[k]=lin(26);g[k]=.3;z[k]=6
    k=np.nonzero(z==8)[0]
    if len(k): me=_media(p,v,k,120000,14000,rng,60);t=np.clip((v[k]+3)/(me+3),.15,1.5);hondo=np.clip((v[k]-22)/30,.25,1);o[k]=lin(np.clip(30*np.where(t>1,1+(t-1)*.8,t)*hondo,4,70))[:,None];g[k]=.55
    # llantas: sin la luz de arriba pintada, que al girar daría vueltas con ellas: cada punto toma el promedio de los cuatro cuartos, que son iguales
    k=np.nonzero(pi==2)[0];x,y=X[k]-XR[0][0],Y[k]-XR[0][1];ra=np.hypot(x,y);go=ra>ARO;f=.03;t=cKDTree(np.c_[x,y,Z[k],NX[k]*f,NY[k]*f,NZ[k]*f][::2]);q0=gr[k,0][::2];q=[]
    for j in range(4):
        co,si=np.cos(j*np.pi/2),np.sin(j*np.pi/2);e,i=t.query(np.c_[x*co-y*si,x*si+y*co,Z[k],(NX[k]*co-NY[k]*si)*f,(NX[k]*si+NY[k]*co)*f,NZ[k]*f],k=3,workers=-1);q.append(q0[i].mean(1))
    q=np.sort(q,0)[1:3].mean(0);q=np.where(go,27*np.clip(q/np.maximum(np.median(q[go]),8),.55,1.5),np.clip((q-12)*1.12,7,215))[:,None]*np.array([1,1,1.01]);
    # el labio del aro es liso y redondo: un solo tono por radio
    lb=(ra>LABIO)&~go&(NZ[k]>-.2)&(Z[k]>ZR[1]-.09);b=(ra[lb]/.003).astype(int);md={i:np.median(q[lb][b==i,0]) for i in np.unique(b)};q[lb]=(q[lb]*.25+np.array([md[i] for i in b])[:,None]*.75) if lb.any() else q[lb]
    o[k]=lin(np.clip(q,3,225));g[k]=np.where(go,.05,.6)
    # el filo de lo negro venía mezclado con el azul y quedaba un hilo gris: toma el tono de un poquito más adentro
    for lejos in(False,True):
        w=((z==6)|(z==8))&((pi==3)==lejos)&(pi!=2);a=np.nonzero(w&(ORLA>.965))[0];b=np.nonzero(w&(ORLA<=.965))[0]
        if len(a) and len(b): e,i=cKDTree(np.c_[p[a,:3],p[a,3:]*.004]).query(np.c_[p[b,:3],p[b,3:]*.004],k=3,workers=-1);c=o[a][i].mean(1);w=e[:,0]<(.03 if lejos else .014);o[b[w]]=np.minimum(o[b[w]],c[w]*1.05)
    # los filos, suavizados un punto para cada lado, para que no salgan serruchos
    m=(z==1).astype(np.float32)
    for lejos,ta in((False,70),(True,46)):  # el caucho de los bordes es oscuro; ahí la máscara da igual (negro es negro) y se deja prendida para que no se aclare el filo
        k=((z==6)|(z==8)|(z==0))&((pi==3)==lejos)&(pi!=2)&(ORLA<.985)&(ORLA>.02)
        if lejos: k&=~((X>1.4)&(Y>.45));o[k]=np.minimum(o[k],lin(ta))
        m[k&(o.max(1)<=lin(ta)*1.001)]=1
    todo=np.c_[o,g,m*o.max(1)]
    for lejos in(False,True):
        q=np.nonzero((pi!=2)&((pi==3)==lejos))[0];h=q[(ORLA[q]>.06)&(ORLA[q]<.94)]
        if len(h): es=.006 if lejos else .0016;t=cKDTree(np.c_[p[q,:3],p[q,3:]*.006]);e,i=t.query(np.c_[p[h,:3],p[h,3:]*.006],k=12,workers=-1);w=np.exp(-(e/es)**2/2)+1e-9;c=(todo[q][i]*w[...,None]).sum(1)/w.sum(1,keepdims=True);o[h],g[h],m[h]=c[:,:3],c[:,3],np.clip(c[:,4]/np.maximum(c[:,:3].max(1),1e-4),0,1)
    MASC['m']=m;return o.astype(np.float32),g.astype(np.float32)
# lo que alumbra, como manchas limpias sobre el lente (|z|, y)
LENTES=dict(head=[np.array([(.405,.572),(.605,.570),(.612,.63),(.598,.684),(.458,.688),(.428,.655)])],tail=[np.array([(.490,.670),(.710,.668),(.703,.710),(.695,.750),(.510,.752),(.496,.725)])]) if not TUN else dict(head=[np.array([(.388,.516),(.590,.514),(.592,.612),(.438,.622),(.412,.585)])],tail=[np.array([(.468,.625),(.692,.623),(.686,.665),(.678,.705),(.492,.708),(.476,.675)])])
def lente(B,k,paso=.024,alto=.004):  # recorta cada mancha y la acuesta sobre la carrocería, mirando desde adelante (o desde atrás)
    from scipy.spatial import Delaunay
    d=1 if k=='head' else -1;P=B[...,:3];c=P.mean(1);out=[]
    for pol in LENTES[k]:
        q=np.roll(pol,-1,0);bor=np.concatenate([a+(b-a)*np.linspace(0,1,max(1,int(np.ceil(np.hypot(*(b-a))/paso-.3))),endpoint=False)[:,None] for a,b in zip(pol,q)])
        g=np.stack(np.meshgrid(*[np.arange(pol[:,i].min(),pol[:,i].max(),paso) for i in(0,1)]),-1).reshape(-1,2);lj=np.hypot(*(g[:,None]-bor[None]).transpose(2,0,1)).min(1)
        g=np.concatenate([bor,g[(dist(g,pol)>0)&(lj>paso*.55)]]);t=Delaunay(g).simplices;m=g[t].mean(1);t=t[dist(m,pol)>0]
        for s in(1,-1):
            T=P[(d*c[:,0]>1.35)&(s*c[:,2]>-.05)&(c[:,1]>.30)&(c[:,1]<1.2)];A=T[:,0][:,[2,1]];u=T[:,1][:,[2,1]]-A;v=T[:,2][:,[2,1]]-A;D=u[:,0]*v[:,1]-u[:,1]*v[:,0];D[abs(D)<1e-12]=1e-12
            w=g[:,None]*[s,1]-A[None];a=(w[...,0]*v[:,1]-w[...,1]*v[:,0])/D;b=(u[:,0]*w[...,1]-u[:,1]*w[...,0])/D;x=T[:,0,0]+a*(T[:,1,0]-T[:,0,0])+b*(T[:,2,0]-T[:,0,0]);x=np.where((a>=-1e-6)&(b>=-1e-6)&(a+b<=1+1e-6),x*d,-9).max(1)
            print('luz',k,s,x.min().round(3),x.max().round(3));assert (x>1.4).all(),(k,s,'la mancha se sale de la carrocería')
            p=np.c_[(x+alto)*d,g[:,1],g[:,0]*s];r=p[t];n=np.cross(r[:,1]-r[:,0],r[:,2]-r[:,0]);f=n[:,0]*d<0;r[f]=r[f][:,::-1];n[f]*=-1;n/=np.linalg.norm(n,axis=1,keepdims=True);o=np.zeros((len(r),3,8));o[...,:3]=r;o[...,3:6]=n[:,None];out.append(o)
    return np.concatenate(out)
