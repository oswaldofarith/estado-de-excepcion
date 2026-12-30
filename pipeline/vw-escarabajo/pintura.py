# Qué es cada punto del dibujo y de qué color queda. La forma y el dibujo son los de Tripo; aquí la pintura queda pareja y conserva solo las
# líneas de las latas, y los filos cromados de las ventanas y la tira del capó se trazan con sus medidas. La carrocería sale en gris 222 y
# marcada en la máscara: el juego le pone el color. Como el original es azul fuerte, el color mismo dice qué es lata y qué no.
import numpy as np
from scipy.spatial import cKDTree
from medidas import *
GRIS=222;MASC={}
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
def zonas(p,s,pi):  # 0 lo negro, 1 pintura, 3 vidrio, 4 luces, 5 cromo, 6 estribo, 7 caucho de las ventanas, 9 llanta
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);R,G,B=s.T;az=(B-R)/(v+10);ZY=np.c_[A,Y];XY=np.c_[X,Y];XZ=np.c_[X,A];r=np.min([np.hypot(X-x,Y-y) for x,y in XR],0)
    # cuánto de «no azul» tiene la vecindad de cada punto: con eso los bordes salen parejos
    f=np.zeros(len(p),np.float32);osc=v<62;nb=((az<.40)&~osc).astype(np.float32)
    for lejos in(False,True):
        q=np.nonzero((pi!=2)&((pi==3)==lejos))[0]
        if not len(q): continue
        N_=p[:,3:]*.006;t=cKDTree(np.c_[p[q,:3],N_[q]]);e,i=t.query(np.c_[p[q,:3],N_[q]],k=24,workers=-1);w=np.exp(-(e/(.007 if lejos else .003))**2/2)+1e-9;f[q]=(nb[q][i]*w).sum(1)/w.sum(1)
    z=np.ones(len(p),np.int8);c=f>.5
    es=lambda m,q=5:z.__setitem__(m&c,q)
    # de colores: tira del costado, manijas, direccionales, faros, luces de atrás, parachoques, bigotera, chapa, manija del baúl y bisagras de las plumas
    ti=Y-tira(X);q=(X>-1.105)&(X<1.245)&(A>.42)&(np.abs(ti)<.022)&(c|(X>-.88)&(X<.95));MASC['ti']=np.where(q,np.abs(ti),9.);z[q&(np.abs(ti)<.0092)]=5;es((X>-.29)&(X<-.045)&(Y>.843)&(Y<.907)&(A>.66))
    d=dist(XZ,DIR);k=(d>-.006)&(Y>.81)&(NY>-.4);es(k);z[k&(R-B>45)]=4;z[(d>.006)&(Y>.835)&(X>1.445)]=4
    es((X>1.66)&(Y<.60)&(Y>.27)&((X>1.95)|(Y<.525))&~((A>.24)&(A<.31)&(Y>.39)&(Y<.47)&(X<1.94)));es((X<-1.60)&(Y<.60)&((X<-1.92)|(Y<.53))&~((A>.24)&(A<.31)&(Y>.39)&(Y<.47)&(X>-1.94)));es((X<-1.80)&(Y<.31));es((X<-1.7)&(A<.030)&(Y>.42)&(Y<.515));es((X>1.80)&(A<.028)&(Y>.50)&(Y<.645))
    # faros y luces de atrás, por su contorno
    k=(X>1.60)&(NX>-.1);e=elipse(ZY,FARO);z[k&(e>0)]=5;z[k&(elipse(ZY,LENTE)>0)]=4;k=(X<-1.50)&(NX<.1);z[k&(elipse(ZY,TRAS)>0)]=5;z[k&(elipse(ZY,(.548,.619,.049,.077))>0)]=4
    # estribos: el caucho y su filo
    k=(X>-.70)&(X<.735)&(Y<.322)&(A>.56);z[k&(az<.5)]=6;z[k&(Y<.283)&(Y>.243)&(A>.69)]=5
    # lo negro: los bajos y los guardafangos por dentro
    z[(Y<.232)]=0;z[(az<.5)&(v<95)&((r<.47)&(Y<.75)|(Y<.33))&(z==1)]=0;z[(r<.372)&(A<.755)&(Y<.75)]=0;z[(NY<-.7)&(Y<.33)]=0;z[(A<.52)&(r<.55)&(Y<.62)&(np.abs(X)<1.62)]=0;z[(z==0)&(X<-1.5)&(A>.34)&(A<.475)&(Y>.57)&(Y<.69)]=1
    # ventanas, con filo cromado y caucho
    def marco(k,q,pol,cr=.0135,ca=.024): k=np.nonzero(k)[0];d=dist(q[k],pol);z[k[d>-.001]]=5;z[k[d>cr]]=7;z[k[d>ca]]=3;D_[k]=np.maximum(D_[k],d)
    D_=np.full(len(p),-1.);MASC['d']=D_
    la=(Y>.96)&(A>.36)&(A<.72)&(np.abs(NZ)>.03);marco(la&(X>-.30)&(X<.60),XY,VA);marco(la&(X<-.29)&(X>-1.03),XY,VB)
    (x0,y0),(x1,y1)=PARANTE;d=np.abs(X-(x0+(Y-y0)*(x1-x0)/(y1-y0)));k=la&((z==3)|(z==7))&(X>.2)&(X<.4);z[k&(d<.019)]=7;z[k&(d<.0115)]=5
    marco((X>.40)&(X<.74)&(Y>1.0)&(NX>.12)&(A<.56),ZY,PARAB,.0125,.025);marco((X<-1.0)&(X>-1.42)&(Y>1.0)&(NX<-.1),ZY,LUNETA,.0125,.025)
    # las plumas, sobre el vidrio y el capó
    k=(X>.55)&(X<.765)&(Y>1.03)&(Y<1.17)&(A<.47)&((D_<.0)|(D_>.03)&(v<118)|(Y<1.13)&(D_>.012)&(v>150)&(np.abs(B-R)<8)&False);z[k&((D_>0)|(az<.45))]=8
    # la tira del capó: empieza ancha, baja derecha y termina en un óvalo
    k=(X>.88)&(X<1.90)&(Y>.655)&(A<.05)&(NX+NY>.2);an=np.interp(X,[.905,.925,.955,1.0,1.06,1.12],[0,.021,.026,.022,.013,.0085]);z[k&(Y>.70)&(A<an)]=5;MASC['tira']=np.where(k&(Y>.70)&(A<an),A/np.maximum(an,1e-6),0)
    z[k&(np.hypot(A/.026,(Y-.700)/.034)<1)]=5
    z[pi==2]=9;return z
def _media(p,v,k,na,nc,rng,vec):  # el tono de la vecindad de cada punto
    a=rng.choice(k,min(len(k),na),False);t=cKDTree(p[a,:3]);ce=a[:nc];me=np.median(v[a][t.query(p[ce,:3],k=vec,workers=-1)[1]],1);e,i=cKDTree(p[ce,:3]).query(p[k,:3],k=4,workers=-1);w=1/(e+.01);return (me[i]*w).sum(1)/w.sum(1)
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);gr=s.mean(1,keepdims=True);g=np.full(len(p),.06,np.float32);z=zonas(p,s,pi);MASC['z']=z;rng=np.random.default_rng(1);r=np.ones(len(p),np.float32);D_=MASC['d']
    # la pintura: cuánto se aparta cada punto del tono de su vecindad; de ahí salen las líneas de las latas
    k=np.nonzero(z==1)[0];me=_media(p,v,k,260000,26000,rng,60);r[k]=np.clip((v[k]+4)/(me+4),.10,1);r=np.where(r>.80,1,r/.80)
    r[(X<-1.45)&(Z>-.33)&(Z<.03)&(Y>np.where(Z<-.13,.742,.796))&(Y<.95)]=1;r[(X<-1.5)&(A>.34)&(A<.475)&(Y>.57)&(Y<.69)]=1;q=MASC['ti'];r[q<.022]=1;r=np.where((q>=.0092)&(q<.0125),.62,r);k_=(D_<0)&(D_>-.012)&(X<.62)&(z==1);r[k_]=1;r[(X>.86)&(X<1.88)&(A<.047)&(Y>.64)]=1;r[(X>.54)&(X<.70)&(A>.50)&(Y>.93)&(Y<1.07)]=1;r[(X>.60)&(X<.652)&(Y>.842)&(Y<.915)&(A>.55)]=1
    o=np.repeat(lin(np.clip(gr*.7,6,48)),3,1)
    k=z==1;o[k]=lin(GRIS)*np.power(r[k],1.7)[:,None];g[k]=.75
    # las rendijas del aire, bajo el vidrio de atrás: todas iguales
    ar=np.interp(A,[0,.1,.2,.3,.36],[1.068,1.065,1.057,1.042,1.030]);ab=ar-.052;t=np.abs(((A/.0185)%1)-.5)*.0185;k=(X<-1.30)&(NX<-.05)&(Y>ab)&(Y<ar)&(A<.361)&(z==1)
    h=np.clip((.0046-t)/.0016,0,1)*np.clip(np.minimum(Y-ab,ar-Y)/.004,0,1);r_=(X<-1.30)&(Y>.95)&(Y<1.085)&(A<.40)&(z==1)&~((np.abs(Y-np.interp(A,MOTOR[1:7,0],MOTOR[1:7,1]))<.012));o[r_]=lin(GRIS);o[k]=lin(GRIS)*(1-.965*h[k])[:,None]
    k=z==5;o[k]=lin(np.clip((gr[k]-128)*1.12+134,26,226)*np.array([1,1,.995]));g[k]=.85
    d=np.where(D_>-.002,np.maximum(D_,0),.0065);t=np.clip(d/.0135,0,1);k=(z==5)&(D_>-.002)&(X<.62);o[k]=lin(np.interp(t[k],[0,.16,.30,.55,.80,1],[38,70,170,222,165,90]))[:,None]
    q=MASC['ti'];k=(z==5)&(q<.0092);o[k]=lin(np.interp(q[k],[0,.004,.0068,.0082,.0092],[224,214,165,80,45]))[:,None]
    k=(z==5)&(X>-.30)&(X<-.04)&(Y>.843)&(Y<.907)&(A>.66)&(q>.012);o[k]=lin(np.clip(128+92*NY[k]+(gr[k,0]-120)*.25,40,226))[:,None]
    q=MASC['tira'];k=q>0;o[k]=lin(228-178*np.clip((q[k]-.55)/.45,0,1)**1.5)[:,None]
    k=z==6;o[k]=lin(np.clip(gr[k]*.62,10,60));g[k]=.12;k=z==7;o[k]=lin(11);g[k]=.2;k=z==8;o[k]=lin(np.clip((gr[k]-60)*.9+30,14,190));g[k]=.6
    k=z==4;q=s[k]*np.array([1.04,1.0,1.0]);q=np.where((X[k]<-1.4)[:,None],np.where((q[:,2]>q[:,0]*.75)[:,None],np.where((Y[k]>.655)[:,None],[214,138,52],[150,22,26]),q),q);o[k]=lin(np.clip(q,0,250));g[k]=.9
    # vidrios: Tripo los pintó con lo que se ve adentro; quedan oscuros, con los asientos apenas insinuados
    k=z==3;q=gr[k];o[k]=lin(np.clip((q-60)*.36+10,9,62)*np.array([.93,1.0,1.03]));g[k]=1
    # llantas: el aro del color del carro con sus diez ranuras, la tapa cromada lisa y la banda blanca
    k=np.nonzero(pi==2)[0];x,y=X[k]-XR[0][0],Y[k]-XR[0][1];ra=np.hypot(x,y);an=(np.arctan2(y,x)/(2*np.pi)*10)%1-.5;b=lambda a,c,w=.0012:np.clip((ra-a)/w+.5,0,1)*np.clip((c-ra)/w+.5,0,1)
    q=np.repeat(lin(24)[None],len(k),0);q=q*(1+.35*(np.abs(ra-.283)<.0016)+.25*(np.abs(ra-.303)<.0016)-.35*(ra>.309)*(np.abs(((np.arctan2(y,x)/(2*np.pi)*56)%1)-.5)<.12));me=(ra>.119)&(ra<.207)
    pi_=lin(GRIS)*np.interp(ra,[.119,.124,.142,.150,.158,.166,.176,.186,.200,.207],[.25,.78,.95,.80,.62,.62,.80,1,.96,.35]);ju=np.clip((np.abs(ra-.1755)-.0008)/.0012,.35,1)
    L_=(np.hypot(np.maximum(np.abs(an)*2*np.pi/10*ra-.0125,0),(ra-.1545))<.0072);q=np.where(me,pi_*ju,q);q[L_]=lin(10);bl=b(.208,.266);q=q*(1-bl)+lin(222)*np.interp(ra,[.208,.216,.256,.266],[.75,1,1,.86])*bl
    ta=np.interp(ra,[0,.030,.034,.038,.095,.112,.119],[206,212,150,205,200,176,120]);q=np.where(ra<.119,lin(ta),q);o[k]=q[:,None]*np.array([1,1,.99]);w=(ra>=.208)&(ra<.266);o[k[w]]*=np.array([1,.985,.925]);g[k]=np.where(ra<.119,.95,np.where(me,.7,.10))
    z[k[me&~L_]]=1
    MASC['m']=(z==1).astype(np.float32);return o.astype(np.float32),g.astype(np.float32)
# lo que alumbra, como manchas limpias sobre el lente (|z|, y): los dos faros redondos y, atrás, lo rojo
def _c(z,y,a,b,n=16): t=np.arange(n)*2*np.pi/n;return np.c_[z+a*np.cos(t),y+b*np.sin(t)]
_t=_c(.548,.617,.046,.074,20);LENTES=dict(head=[_c(.501,.650,.087,.090)],tail=[np.c_[_t[:,0],np.minimum(_t[:,1],.650)]])
def lente(B,k,paso=.030,alto=.004):  # recorta cada mancha y la acuesta sobre la carrocería, mirando desde adelante (o desde atrás)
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
