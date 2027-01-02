# De qué color queda cada punto: el dibujo es el de Tripo, con la lata roja en gris claro y marcada en la máscara (el juego le pone el color)
# y los filetes plateados tal cual; lo azul que reflejaba la tapa del tanque y los garabatos de atrás se van.
import numpy as np
from scipy.spatial import cKDTree
GRIS=222
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
def dentro(p,V):
    a=V;b=np.roll(V,-1,0);y=p[:,1:2];x=p[:,:1];return (((a[:,1]>y)!=(b[:,1]>y))&(x<(b[:,0]-a[:,0])*(y-a[:,1])/(b[:,1]-a[:,1]+1e-15)+a[:,0])).sum(1)%2==1
def paso(v,a,b): t=np.clip((v-a)/(b-a),0,1);return t*t*(3-2*t)
def lata(X,Y): return (X>-.145)&(X<.36)&(Y>.655)&(Y<.945)|(X>-.43)&(X<-.07)&(Y>.45)&(Y<.685)
# por dónde van los filetes, en (x,y): el del tanque y el de la tapa lateral
TANQUE=[(-.096,.685),(-.040,.763),(.007,.800),(.073,.836),(.139,.860),(.195,.864),(.237,.852),(.258,.819),(.258,.772),(.242,.744),(.204,.727),(.129,.715),(.054,.703),(-.040,.690)]
TAPA=[(-.346,.593),(-.106,.621),(-.111,.598),(-.153,.508),(-.163,.502),(-.275,.508),(-.290,.518)]
def hasta(X,Y,V):
    q=np.c_[X,Y];d=np.full(len(q),9.)
    for a,b in zip(np.array(V),np.roll(np.array(V),-1,0)): e=b-a;t=np.clip((q-a)@e/(e@e),0,1);d=np.minimum(d,np.hypot(*(q-a-t[:,None]*e).T))
    return d
def pinta(p,s,pi,DEL):  # devuelve color, brillo y cuánto hay de pintura
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);s=s.astype(np.float32).copy();moto=pi<3;R,G,B=s.T;v=s.max(1);sat=(v-s.min(1))/(v+1)
    q=moto&(B>R*1.12)&(sat>.12);s[q]=s[q].mean(1,keepdims=True)                      # ni azules ni verdes
    naranja=(G>B*1.35)&(G>R*.28)&(v>90);stop=(X<-.80)&(Y>.643)&(A<.075);mando=(Y>1.03)&(A>.13)&(A<.27)&(R>B*1.7)&(v>105);cos=(Y>.70)&(Y<.87)&(X>-.78)&(X<-.34)&(R>G*1.5)|(X<-.70)&(Y>.89)
    q=moto&~lata(X,Y)&~naranja&~stop&~mando&~cos&(sat>.06);s[q]=s[q].mean(1,keepdims=True)*.95      # el rojo que se reflejaba en los cromados: la moto también sale negra
    q=moto&(X<-.80)&(Y>.545)&(Y<.628)&(A<.068)&(NX<-.25);s[q]=226                        # los garabatos debajo del stop
    aro=(np.hypot(X-.19,Z)<.064)&(Y>.885)
    R,G,B=s.T;v=s.max(1);sat=(v-s.min(1))/(v+1);o=lin(s);sil=(X<-.135+(Y-.66)*.5)&(Y>.66)&(sat<.30)&(A<.17)&((v<135)|(X>-.76)&(NY>.45)&(A<.125));la=lata(X,Y)&~sil&(pi!=1)&((X<.30)|(Y<.885))
    m=la*moto*paso(sat,.22,.48)*(R>G*1.2)*(R>45);gr=GRIS*np.clip(R/182,.30,1.06)**.75
    q=moto&la&(X<.34)&(Y>.70)&(Y<.945)&(A<.15)&(NY>.25)&~aro&(v>70);m[q]=1;gr[q]=GRIS*np.clip(R[q]/190,.80,1.0)     # el reflejo de arriba del tanque
    lj=np.minimum(hasta(X,Y,TANQUE),hasta(X,Y,TAPA));q=np.nonzero(moto&(A>.06)&(lj<.022)&((Y<.66)|(A>.085)&(NY<.60)&(lj<.011)))[0];f=q[(sat[q]<.36)&(v[q]>95)];m[q]=1;gr[q]=np.maximum(gr[q],GRIS*.8)
    d=cKDTree(p[f,:3]).query(p[q,:3],distance_upper_bound=.004,workers=-1)[0];q=q[d<np.where(pi[q]==2,.0039,.0009)];fil=np.zeros(len(p),bool);fil[q]=True;m[fil]=0   # el filete doble, en una sola raya limpia
    ne=s.mean(1)*.5+s.min(1)*.5;k=la&moto&(m<1);o[k]=lin(ne[k])[:,None]*np.array([1,1,1]);o=o*(1-m[:,None])+lin(gr)[:,None]*m[:,None]
    o[fil]=lin(214)
    motor=(Y<.68)&(X>-.17)&(X<.30)&(A<.20);cromo=(sat<.16)&(v>95);g=np.where(cromo,np.where(motor,.45,.80),.30).astype(np.float32)
    asi=(Y>.66)&(X<-.09)&(A<.17)&(v<115)|(X<-.70)&(Y>.90)&(v<115);g[asi]=.12;q=moto&sil&(NY>.15)&((Y>.715)|(X>-.55))|moto&(X<-.66)&(Y>.89)&(v<140);o[q]=lin(np.clip(s[q].mean(1)*.48,14,72))[:,None];g[q]=.12;g[(R>B*1.6)&(v>80)&~la]=.75;g=np.maximum(g*(1-m),0)+.78*m
    f=np.hypot(Y-.885,Z)<.083;k=moto&(X>.50)&f&(NX>.3);g[k]=.9;o[k]=lin(np.clip(s[k]*1.15,0,245))
    for z in(-1,1):  # los dos relojes del tablero, que venían quemados de blanco
        k=np.nonzero(moto&(X>.33)&(X<.56)&(Y>.95)&(NX<-.2)&(Z*z>.018)&(Z*z<.10))[0];q=k[v[k]>185];c=np.array([(a.min()+a.max())/2 for a in(np.percentile(p[q,i],[4,96]) for i in range(3))]);n=p[q,3:].mean(0);n/=np.linalg.norm(n);e=np.array([0,0,1.]);e-=n*(e@n);e/=np.linalg.norm(e);u=np.cross(e,n);u*=np.sign(u[1]);c=c-u*.010;d=p[k,:3]-c;x,y=d@e,d@u;h=np.hypot(x,y);a=np.degrees(np.arctan2(y,x));print('reloj',c.round(3),n.round(2))
        t=np.full(len(k),20.);t[(h>.0235)&(h<.0285)&(np.abs((a+15)%30-15)<4)&(np.abs((a+90+180)%360-180)>40)]=205;q=h<.0335;o[k[q]]=lin(t[q])[:,None];g[k[q]]=.85
        w=q&(np.abs(x*np.sin(2.5)-y*np.cos(2.5))<.0012)&(x*np.cos(2.5)+y*np.sin(2.5)>-.004)&(h<.024);o[k[w]]=lin((205,40,28))
        w=(h>=.0335)&(h<.052)&(v[k]>120);o[k[w]]=lin(np.clip(v[k[w]]*.8,0,175))[:,None]
    k=moto&(X>.36)&(X<.60)&(Y>1.035)&(A<.021)&(NX<.2)&(v>110);o[k]=lin(26);g[k]=.6
    k=moto&(A>.24)&(Y>1.12)&(NX<-.35);o[k]=lin((196,206,214));g[k]=.95                 # el vidrio de los espejos
    k=np.nonzero(pi==3)[0]  # la llanta: Tripo le dejó pintada la luz de arriba, y al girar daría vueltas con ella
    if len(k):
        t=cKDTree(p[k,:3]);ce=np.random.default_rng(1).choice(len(k),min(6000,len(k)),False);me=np.median(v[k][t.query(p[k][ce,:3],k=160,workers=-1)[1]],1);e,i=cKDTree(p[k][ce,:3]).query(p[k,:3],k=4,workers=-1);h=1/(e+.01);me=(me[i]*h).sum(1)/h.sum(1)
        x=34*np.clip(v[k]/np.maximum(me,8),.45,1.5);o[k]=lin(x[:,None]*np.array([1,1,1.02]));g[k]=.07
    k=np.nonzero(pi==4)[0]  # el disco de freno: el centro negro con sus ventanas y la pista con sus huecos
    if len(k):
        Q=2*np.pi/5;r=np.hypot(X[k],Y[k]);a=np.arctan2(Y[k],X[k]);hu=np.zeros(len(k),bool)
        for i,rr in enumerate((.088,.098,.108)): d=(a/Q*6+i*.33)%1-.5;hu|=np.hypot(d*rr*Q/6,r-rr)<.0040
        d=(a/Q*2)%1-.5;ve=np.hypot(d*.062*Q/2,(r-.062))<.0115
        x=np.where(hu,22,np.where(r<.078,np.where(ve,12,38),np.where(r<.080,20,158+12*np.sin(r*2600))));o[k]=lin(x[:,None]*np.array([1,1,1.02]));g[k]=np.where(hu|(r<.08),.2,.75)
    return o.astype(np.float32),g,np.where(fil,-1,m).astype(np.float32)
def alumbra(p,s,pi):  # lo que se ve prendido de noche: el stop
    X=p[:,0];R,G,B=s.T;return np.where((pi<3)&(X<-.80)&(R>B*2)&(R>80)&(p[:,1]>.64),.6,0).astype(np.float32)
# manchas que alumbran, en (z,y): el vidrio del faro; atrás el stop
_c=np.linspace(0,2*np.pi,20,endpoint=False);LENTES=dict(head=[np.c_[.071*np.cos(_c),.885+.071*np.sin(_c)]],tail=[[(-.055,.697),(.055,.697),(.053,.766),(-.053,.766)]])
def lente(B,k,paso=.012,alto=.004):
    from scipy.spatial import Delaunay
    d=1 if k=='head' else -1;P=B[...,:3];c=P.mean(1);out=[]
    for pol in LENTES[k]:
        pol=np.array(pol,float);q=np.roll(pol,-1,0);bor=np.concatenate([a+(b-a)*np.linspace(0,1,max(1,int(np.ceil(np.hypot(*(b-a))/paso/2))),endpoint=False)[:,None] for a,b in zip(pol,q)]);cen=lambda g:dentro(g,pol)
        g=np.stack(np.meshgrid(*[np.arange(pol[:,i].min(),pol[:,i].max(),paso*2) for i in(0,1)]),-1).reshape(-1,2);lj=np.hypot(*(g[:,None]-bor[None]).transpose(2,0,1)).min(1);g=np.concatenate([bor,g[cen(g)&(lj>paso)]]);t=Delaunay(g).simplices;t=t[cen(g[t].mean(1))]
        T=P[(d*c[:,0]>.45)];A=T[:,0][:,[2,1]];u=T[:,1][:,[2,1]]-A;v=T[:,2][:,[2,1]]-A;D=u[:,0]*v[:,1]-u[:,1]*v[:,0];D[abs(D)<1e-12]=1e-12
        w=g[:,None]-A[None];a=(w[...,0]*v[:,1]-w[...,1]*v[:,0])/D;b=(u[:,0]*w[...,1]-u[:,1]*w[...,0])/D;x=T[:,0,0]+a*(T[:,1,0]-T[:,0,0])+b*(T[:,2,0]-T[:,0,0]);x=np.where((a>=-1e-6)&(b>=-1e-6)&(a+b<=1+1e-6),x*d,-9).max(1)
        assert (x>.5).all(),(k,'la mancha se sale')
        r=np.c_[(x+alto)*d,g[:,1],g[:,0]][t];n=np.cross(r[:,1]-r[:,0],r[:,2]-r[:,0]);f=n[:,0]*d<0;r[f]=r[f][:,::-1];n[f]*=-1;n/=np.linalg.norm(n,axis=1,keepdims=True);o=np.zeros((len(r),3,8));o[...,:3]=r;o[...,3:6]=n[:,None];out.append(o)
    return np.concatenate(out)
