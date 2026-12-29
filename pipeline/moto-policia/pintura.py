# De qué color queda cada punto: el dibujo es el de Tripo, con la pintura blanca y la azul emparejadas (traían pintados los brillos del estudio).
import numpy as np
from scipy.spatial import cKDTree
BLANCO=(230,232,234);AZUL=(28,64,164)
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
def dentro(p,V):
    a=V;b=np.roll(V,-1,0);y=p[:,1:2];x=p[:,:1];return (((a[:,1]>y)!=(b[:,1]>y))&(x<(b[:,0]-a[:,0])*(y-a[:,1])/(b[:,1]-a[:,1]+1e-15)+a[:,0])).sum(1)%2==1
def paso(v,a,b): t=np.clip((v-a)/(b-a),0,1);return t*t*(3-2*t)
def zonas(p,s):  # máscaras suaves de lo blanco y lo azul, y lo que no se toca
    X,Y,Z=p[:,:3].T;A=np.abs(Z);R,G,B=s.T;v=s.max(1);sat=(v-s.min(1))/(v+1)
    faro=(A<.212)&(A>.03)&(Y<np.interp(A,[.03,.10,.17,.22],[.965,1.035,1.075,1.10]))&(Y>.93)&(X>.60);placa=(X<-.93)&(Y<.845)&(A<.115);sirena=(A>.30)&(X>.37)&(X<.50)&(Y>.59)&(Y<.70)
    abajo=(Y<.62)&(X<.40)|(Y<.52);espejo=(A>.28)&(Y>1.33);asi=(X<-.015)&(X>-.80)&(A<.185)&(Y>.865)|(X>.09)&(X<.36)&(A<np.interp(X,[.1,.2,.3,.36],[.07,.10,.13,.17]))&(Y>1.08)|(X>.55)&(Y>1.185)&(A<.125)&(v<175);no=asi|faro|placa|sirena|abajo|espejo|(X<-.93)&(Y<.90)|(X>.34)&(X<.56)&(A<.165)&(Y>.80)&(Y<1.13)
    bl=paso(v,85,135)*(1-paso(sat,.16,.30))*~no;az=paso(B-R,25,60)*(B>R*1.35)*~(no&~(X<-.2)&~(abajo&(Y>.50)&(X>.15)&~sirena));return bl,az,faro,placa,sirena,asi
def pinta(p,s,pi,DEL):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);bl,az,faro,placa,sir,asi=zonas(p,s);R,G,B=s.T;moto=pi<3;bl=bl*moto;az=az*moto
    q=s*.55+s.mean(1,keepdims=True)*.45;color=(v-s.min(1))/(v+1)>.35;q[color]=s[color];baj=(X<-.015)&(X>-.80)&(A<.22)&(Y>.70)&(Y<=.865)&(v<110)&(bl<.5)&(az<.5);w=np.where(asi,1,np.where(baj,np.clip((Y-.70)/.16,0,1),0))[:,None];q=np.where(((asi&(v<150)|baj)&~color)[:,None],q*(1-w)+w*np.minimum(q*.62,52),q);o=lin(q)
    w=np.array(BLANCO)*((232-(232-np.minimum(v,232))*.38)/232)[:,None];o=o*(1-bl[:,None])+lin(w)*bl[:,None]
    z=np.array(AZUL)*np.clip(1-(170-B)/170*.35,.6,1.12)[:,None];o=o*(1-az[:,None])+lin(z)*az[:,None]
    g=np.full(len(p),.26,np.float32);asiento=(Y>.84)&(X<.0)&(X>-.80)&(A<.20)&(v<110);g[asiento]=.10;g[(R>B*1.5)&(v>90)]=.6
    esc=(Z>.10)&(X<-.35)&(X>-.80)&(Y<.64)&(v>90);g[esc]=.7;g[faro]=.9;g[sir]=.9;g[placa]=.3;g=np.maximum(g,.72*np.maximum(bl,az))
    k=np.nonzero(faro)[0];o[k]=lin(np.clip(s[k]*1.25,0,245))
    # la llanta: Tripo le dejó pintada la luz de arriba, y al girar daría vueltas con ella
    k=np.nonzero(pi==3)[0]
    if len(k):
        r=np.hypot(X[k]-DEL[0],Y[k]-DEL[1]);a=np.arctan2(Y[k]-DEL[1],X[k]-DEL[0]);t=cKDTree(p[k,:3]);ce=np.random.default_rng(1).choice(len(k),6000);me=np.median(v[k][t.query(p[k][ce,:3],k=160,workers=-1)[1]],1);e,i=cKDTree(p[k][ce,:3]).query(p[k,:3],k=4,workers=-1);h=1/(e+.01);me=(me[i]*h).sum(1)/h.sum(1)
        x=34*np.clip(v[k]/np.maximum(me,8),.45,1.5);o[k]=lin(x[:,None]*np.array([1,1,1.02]));g[k]=.07
    k=np.nonzero(pi==4)[0]  # el disco de freno, con sus huecos
    if len(k):
        r=np.hypot(X[k],Y[k]);a=np.arctan2(Y[k],X[k]);hu=np.zeros(len(k),bool)
        for i,rr in enumerate((.098,.111,.124)): d=(a/(np.pi/2)*(8)+i*.33)%1-.5;hu|=np.hypot(d*rr*np.pi/2/8,r-rr)<.0042
        x=np.where(hu,24,np.where(r<.088,46,np.where(r<.0905,24,150+14*np.sin(r*2600))));o[k]=lin(x[:,None]*np.array([1,1,1.02]));g[k]=np.where(hu|(r<.09),.2,.7)
    return o.astype(np.float32),g
def alumbra(p,s,pi):  # lo que se ve prendido de noche: el stop, las direccionales, la sirena apagada apenas y la pantalla del tablero
    X,Y,Z=p[:,:3].T;A=np.abs(Z);R,G,B=s.T;rojo=(X<-.80)&(R>B*2)&(R>80);tab=(X>.46)&(X<.60)&(A<.075)&(Y>1.17)&(Y<1.27)&(p[:,3]<-.3);return np.where(pi>2,0,np.where(rojo,.6,np.where(tab,.5,0))).astype(np.float32)
# manchas que alumbran, en (z,y): los dos proyectores y la tira de abajo de los faros; atrás el stop grande y el chico
LENTES=dict(head=[[(.090,.983),(.138,.980),(.146,1.000),(.142,1.020),(.092,1.021),(.086,1.004)],[(.045,.9545),(.132,.9575),(.149,.972),(.146,.976),(.131,.9635),(.045,.9605)]],tail=[[(-.056,.970),(.056,.970),(.055,.998),(-.055,.998)],[(-.041,.861),(.041,.861),(.041,.887),(-.041,.887)]])
def lente(B,k,paso=.012,alto=.004):
    from scipy.spatial import Delaunay
    d=1 if k=='head' else -1;P=B[...,:3];c=P.mean(1);out=[]
    for pol in LENTES[k]:
        pol=np.array(pol,float);q=np.roll(pol,-1,0);bor=np.concatenate([a+(b-a)*np.linspace(0,1,max(1,int(np.ceil(np.hypot(*(b-a))/paso/2))),endpoint=False)[:,None] for a,b in zip(pol,q)]);cen=lambda g:dentro(g,pol)
        g=np.stack(np.meshgrid(*[np.arange(pol[:,i].min(),pol[:,i].max(),paso*2) for i in(0,1)]),-1).reshape(-1,2);lj=np.hypot(*(g[:,None]-bor[None]).transpose(2,0,1)).min(1);g=np.concatenate([bor,g[cen(g)&(lj>paso)]]);t=Delaunay(g).simplices;t=t[cen(g[t].mean(1))]
        for s in((1,-1) if k=='head' else (1,)):
            T=P[(d*c[:,0]>.5)];A=T[:,0][:,[2,1]];u=T[:,1][:,[2,1]]-A;v=T[:,2][:,[2,1]]-A;D=u[:,0]*v[:,1]-u[:,1]*v[:,0];D[abs(D)<1e-12]=1e-12
            w=g[:,None]*[s,1]-A[None];a=(w[...,0]*v[:,1]-w[...,1]*v[:,0])/D;b=(u[:,0]*w[...,1]-u[:,1]*w[...,0])/D;x=T[:,0,0]+a*(T[:,1,0]-T[:,0,0])+b*(T[:,2,0]-T[:,0,0]);x=np.where((a>=-1e-6)&(b>=-1e-6)&(a+b<=1+1e-6),x*d,-9).max(1)
            assert (x>.5).all(),(k,s,'la mancha se sale')
            r=np.c_[(x+alto)*d,g[:,1],g[:,0]*s][t];n=np.cross(r[:,1]-r[:,0],r[:,2]-r[:,0]);f=n[:,0]*d<0;r[f]=r[f][:,::-1];n[f]*=-1;n/=np.linalg.norm(n,axis=1,keepdims=True);o=np.zeros((len(r),3,8));o[...,:3]=r;o[...,3:6]=n[:,None];out.append(o)
    return np.concatenate(out)
