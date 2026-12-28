# Qué es cada punto del dibujo (pintura, vidrio, cromo, faros, barra, franjas, plástico) y de qué color queda. Tripo pintó los reflejos del
# estudio sobre el techo y el capó: aquí la pintura queda negra pareja y solo conserva las líneas de las latas.
import numpy as np
from scipy.spatial import cKDTree
def dentro(x,y,V):
    r=np.zeros(len(x),bool)
    for i in range(len(V)): (a,b),(c,d)=V[i],V[(i+1)%len(V)];r^=((b>y)!=(d>y))&(x<(c-a)*(y-b)/(d-b+1e-12)+a)
    return r
VENT=([(.857,1.265),(.857,1.36),(.72,1.52),(.56,1.61),(.36,1.67),(.15,1.70),(.155,1.31),(.50,1.27)],[(-.085,1.32),(-.67,1.40),(-.752,1.47),(-.752,1.63),(-.69,1.69),(-.10,1.71)])
FARO=[(2.49,.87),(2.24,1.09),(2.03,1.17),(2.03,1.07),(2.19,.93),(2.42,.86)]
FAROZ=[(.80,1.155),(.653,1.105),(.545,1.032),(.45,.945),(.49,.872),(.653,.885),(.81,.94)]
# franjas de atrás, medidas en el modelo: contorno de cada una y la parte celeste
_m=lambda V:[(-1.4+(650-a)/500,.85+(250-b)/500) for a,b in V]
FRANJA=_m([(80,415),(402,204),(440,180),(470,148),(530,111),(630,47),(916,47),(752,186),(700,184),(620,189),(560,206),(500,246),(450,306),(425,361),(400,424),(80,424)]),_m([(915,346),(960,330),(1176,230),(1187,285),(1222,284),(1202,332),(1166,377),(1100,407),(926,436)])
CELESTE=_m([(186,412),(300,331),(385,290),(425,252),(500,196),(570,155),(650,96),(714,46),(930,46),(930,430),(186,430)]),_m([(922,410),(1050,354),(1190,288),(1230,280),(1230,440),(920,440)])
def zonas(p,s):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);sat=(s.max(1)-s.min(1))/(v+1);R,G,B=s.T;z=np.zeros(len(p),np.int8)  # 0 plástico, tubos y bajos
    piel=(Y>.52)&(Y<1.835)&((A>.70)|((X>1.0)&(Y>.95))|((X>-1.06)&(Y>1.10))|((X<-2.42)&(Y>.735)))&~((X<-1.07)&(X>-2.46)&(A<.775))&~((Y>1.31)&(X<-1.0));z[piel]=1
    tubo=(X>2.28)&(Y<.90)&(NX>-2)|(X>2.05)&(Y<.80)|(X<-2.45)&(Y<.735);z[tubo]=0
    sno=(Z>.72)&(X>.55)&(X<1.42)&(Y>1.36)&(A<.99)&((Y>1.72)|(X>.93+(1.72-Y)*.9))|(Z>.905)&(X>1.0)&(X<2.0)&(Y>1.0)&(Y<1.4);z[sno]=0
    esp=(X>.76)&(X<1.14)&(A>.925)&(Y>1.10)&(Y<1.52);z[esp]=np.where(v[esp]>92,3,0)
    man=(Y>1.09)&(Y<1.21)&(A>.86)&((X>.03)&(X<.33)|(X>-.88)&(X<-.57))&(v>118);z[man]=3
    for V in VENT: z[(A>.55)&(A<.93)&dentro(X,Y,V)&(NZ*np.sign(Z)>.2)]=2
    par=(X>.62)&(X<1.42)&(A<.72)&(Y>1.235)&(Y<1.80)&(NX>.25)&(NY>.2);bx=1.42-(Y-1.235)*1.33;par&=(np.abs(X-bx)<.35);z[par&(v>52)]=2
    lun=(X<-.93)&(X>-1.12)&(Y>1.345)&(Y<1.765)&(A<.66);z[lun]=np.where(v[lun]>40,2,0);z[lun&(sat>.45)&(R>G*1.7)]=4
    ref=(X>1.95)&(A>.44)&(A<.86)&dentro(X,Y,FARO)&dentro(A,Y,FAROZ)&(v>30);z[ref]=5
    pil=(X<-2.28)&(A>.66)&(Y>.775)&(Y<1.20)&((sat>.35)&(R>G*1.4)|(v>90)&(A<.87)&(X<-2.42));z[pil]=4
    moño=(X>2.2)&(A<.13)&(Y>.90)&(Y<1.02)&((v>172)|(sat>.35)&(v>70))|(X<-2.45)&(A<.155)&(Y>.90)&(Y<1.20)&((v>112)|(sat>.35)&(v>70));z[moño]=6
    pla=(X<-2.45)&(A<.20)&(Y>.50)&(Y<.71)&(v>120);z[pla]=7
    fan=(X>2.15)&(A>.40)&(A<.60)&(Y>.64)&(Y<.76)&(v>85);z[fan]=5
    az=(A>.72)&((B>R*1.12)&(v>42)|(v>150))&(z!=4)
    for U,V in zip(FRANJA,CELESTE): k=az&dentro(X,Y,U);z[k]=np.where(dentro(X[k],Y[k],V),9,8)
    bar=(Y>1.838)&(X>-.17)&(X<.24)&(A<.66);z[bar]=11
    return z
def pinta(p,s,c,pi,XR,RR):
    Y=p[:,1];z=zonas(p,s);v=s.max(1);rue=pi==2;gr=s.mean(1,keepdims=True);L=lambda *a:np.power(np.array(a,np.float32)/255,2.2);g=np.full(len(p),.12,np.float32)
    # plástico, tubos, balde y bajos: el mismo dibujo, sin los reflejos claros
    q=np.minimum(gr,14+(gr-14)*.42);o=np.repeat(L(1)*0+np.power(np.clip(q,3,95)/255,2.2),3,1).astype(np.float32);g[:]=np.where((p[:,1]>1.25)&(p[:,0]<-1.0),.42,.16)
    # pintura
    k=np.nonzero(z==1)[0];rng=np.random.default_rng(1);m=rng.choice(k,min(len(k),260000),False);t=cKDTree(p[m,:3]);ce=m[:22000];me=np.median(v[m][t.query(p[ce,:3],k=70,workers=-1)[1]],1);d,i=cKDTree(p[ce,:3]).query(p[k,:3],k=4,workers=-1);w=1/(d+.01);me=(me[i]*w).sum(1)/w.sum(1)
    r=np.clip(v[k]/np.maximum(me,22),0,1);r=np.where(r>.66,1,np.clip(r/.66,.25,1));o[k]=np.power(21.*r/255,2.2)[:,None]*np.array([1,1,1.02]);g[k]=.17+.36*r  # poco brillo, como la Tahoe: de noche se ve negra y no azul
    k=z==2;h=np.clip((Y[k]-1.25)/.5,0,1);o[k]=L(44,55,55)*(1-h)[:,None]+L(25,31,33)*h[:,None];g[k]=1
    k=z==3;o[k]=np.power(np.clip(gr[k]*.95+28,0,235)/255,2.2);g[k]=.8
    k=(z==4)|(z==5)|(z==6);o[k]=np.power(np.clip(s[k]*1.04,0,250)/255,2.2);g[k]=.75
    o[z==7]=L(228,228,224);g[z==7]=.4;o[z==8]=L(26,42,142);o[z==9]=L(52,160,214);g[(z>=8)&(z<=10)]=.75
    k=z==11;zz=p[k,2];base=np.where((zz<-.125)[:,None],L(168,16,20),np.where((zz>.118)[:,None],L(20,58,190),L(186,190,194)));o[k]=np.where((Y[k]<1.852)[:,None],L(16,16,17),base*.75+np.power(s[k]/255,2.2)*.25);g[k]=.8
    k=rue;o[k]=np.power(np.clip(np.where(gr[k]>70,gr[k]*.92,gr[k]*.8),4,215)/255,2.2);ra=np.hypot(p[k,0]-XR[0][0],Y[k]-XR[0][1]);g[k]=np.where(ra<RR*.70,.55,.06)
    return o,g
def faros(C):  # triángulos de la barra que alumbran, a cada lado
    X,Y,Z=C.T;b=(Y>1.855)&(X>-.17)&(X<.24)&(np.abs(Z)<.66);return dict(luzR=b&(Z<-.13),luzB=b&(Z>.125))
def circ(z,y,r,n=20): a=np.arange(n)*2*np.pi/n;return np.c_[z+r*np.cos(a),y+r*np.sin(a)]
# lo que alumbra en los faros y los focos, como manchas limpias sobre el lente (|z|, y): el proyector, el de adentro y la L; atrás, los dos rojos
LENTES=dict(head=[circ(.693,.992,.056),circ(.573,.958,.04,16),np.array([(.622,.927),(.745,.945),(.764,1.008),(.774,1.10),(.783,1.10),(.780,.935),(.624,.906)])],
 tail=[np.array([(.838,1.066),(.838,1.128),(.818,1.176),(.726,1.174),(.722,1.152),(.726,1.052),(.770,1.047)]),np.array([(.826,.832),(.726,.832),(.726,.800),(.826,.800)])])
def lente(B,k,paso=.018,alto=.009):  # recorta cada mancha y la acuesta sobre la carrocería, mirando desde adelante (o desde atrás)
    from scipy.spatial import Delaunay
    d=1 if k=='head' else -1;P=B[...,:3];c=P.mean(1);out=[]
    for pol in LENTES[k]:
        q=np.roll(pol,-1,0);bor=np.concatenate([a+(b-a)*np.linspace(0,1,max(1,int(np.ceil(np.hypot(*(b-a))/paso))),endpoint=False)[:,None] for a,b in zip(pol,q)])
        g=np.stack(np.meshgrid(*[np.arange(pol[:,i].min(),pol[:,i].max(),paso) for i in(0,1)]),-1).reshape(-1,2);lj=np.hypot(*(g[:,None]-bor[None]).transpose(2,0,1)).min(1)
        g=np.concatenate([bor,g[dentro(g[:,0],g[:,1],pol)&(lj>paso*.55)]]);t=Delaunay(g).simplices;m=g[t].mean(1);t=t[dentro(m[:,0],m[:,1],pol)]
        for s in(1,-1):
            T=P[(d*c[:,0]>1.9)&(s*c[:,2]>.4)&(c[:,1]>.7)&(c[:,1]<1.35)];A=T[:,0][:,[2,1]];u=T[:,1][:,[2,1]]-A;v=T[:,2][:,[2,1]]-A;D=u[:,0]*v[:,1]-u[:,1]*v[:,0];D[abs(D)<1e-12]=1e-12
            w=g[:,None]*[s,1]-A[None];a=(w[...,0]*v[:,1]-w[...,1]*v[:,0])/D;b=(u[:,0]*w[...,1]-u[:,1]*w[...,0])/D;x=T[:,0,0]+a*(T[:,1,0]-T[:,0,0])+b*(T[:,2,0]-T[:,0,0]);x=np.where((a>=-1e-6)&(b>=-1e-6)&(a+b<=1+1e-6),x*d,-9).max(1)
            assert (x>1.5).all(),(k,s,'la mancha se sale de la carrocería')
            p=np.c_[(x+alto)*d,g[:,1],g[:,0]*s];r=p[t];n=np.cross(r[:,1]-r[:,0],r[:,2]-r[:,0]);f=n[:,0]*d<0;r[f]=r[f][:,::-1];n[f]*=-1;n/=np.linalg.norm(n,axis=1,keepdims=True);o=np.zeros((len(r),3,8));o[...,:3]=r;o[...,3:6]=n[:,None];out.append(o)
    return np.concatenate(out)
