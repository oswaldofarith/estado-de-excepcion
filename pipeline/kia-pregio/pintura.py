# Qué es cada punto del dibujo y de qué color queda. La forma y el dibujo son los de Tripo; aquí la pintura queda pareja (Tripo le dejó
# pintadas las luces del estudio) y solo conserva las juntas y las líneas de las latas.
# Salen dos dibujos sobre la misma malla: la Pregio de calle, con la carrocería en gris 222 y marcada en la máscara para que el juego le
# ponga el color (de fábrica, blanca), y el expreso, amarillo y con sus letreros ya puestos.
import numpy as np
from scipy.spatial import cKDTree
from medidas import *
GRIS=222;FABRICA=(243,243,240);AMARILLO=(247,190,38);MASC={}
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
en=lambda p,L,m=0.:dist(p,L)>-m
def zonas(p,s,pi):  # 0 lo demás, 1 carrocería, 3 vidrio, 4 luces, 5 placa, 6 la franja plateada de la compuerta
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);zy=np.c_[Z,Y];ay=np.c_[A,Y];xy=p[:,:2];z=np.ones(len(p),np.int8);lado=A>zlata(Y)-.10
    vid=np.zeros(len(p),bool);k=np.nonzero(lado&(Y>1.24)&(Y<1.92)&(NZ*np.sign(Z)>.3)&(A<zlata(Y)+.03))[0]
    for L in VENT: vid[k]|=en(xy[k],L)
    k=np.nonzero((X>1.35)&(Y>1.17)&(NX>.25))[0];vid[k]|=en(zy[k],PARAB,.002);k=np.nonzero((X<-1.95)&(Y>1.25)&(NX<-.25))[0];vid[k]|=en(zy[k],TRAS,.002)
    luz=np.zeros(len(p),bool);k=np.nonzero((X>1.97)&(Y>.80)&(Y<1.03))[0];luz[k]=en(ay[k],FARO)&((X[k]>2.17)|en(xy[k],FARO_L))
    k=np.nonzero((X>2.1)&(Y>.49)&(Y<.63))[0];luz[k]|=en(ay[k],NEBL,.004);k=np.nonzero((X<PILOTO_X)&(Y>.79)&(Y<1.19))[0];luz[k]|=en(ay[k],PILOTO)&((A[k]>.80)|(NX[k]<-.2))
    k=np.nonzero(luz)[0];cla=(s[k].min(1)>165)&(s[k].max(1)-s[k].min(1)<22);k=k[cla];bor=np.where(X[k]>0,np.where(Y[k]>.7,dist(ay[k],FARO),dist(ay[k],NEBL)),dist(ay[k],PILOTO));luz[k[bor<.014]]=False  # el filo de lata que rodea a las luces
    pla=np.zeros(len(p),bool)
    for q,sg in(('frente',1),('atras',-1)): a,y0,y1=PLACA[q];pla|=(X*sg>2.05)&(A<a+.004)&(Y>y0-.003)&(Y<y1+.003)&(NX*sg>.4)
    fra=(X<-2.2)&(A<MANIJA[0])&(Y>MANIJA[1])&(Y<MANIJA[2])
    z[fra]=6;z[vid]=3;z[luz]=4;z[pla]=5
    arco=np.min([np.hypot(X-x,Y-y) for x,y in XR],0);z[(Y<.355)|(A<.70)&(Y<.62)&(np.abs(X)<2.05)|(arco<.420)&(A<.895)&(Y<.80)|(NY<-.6)&(Y<.40)]=0
    z[pi==2]=0;return z
def _media(p,v,k,na,nc,rng,vec):  # el tono de la vecindad de cada punto
    a=rng.choice(k,min(len(k),na),False);t=cKDTree(p[a,:3]);ce=a[:nc];me=np.median(v[a][t.query(p[ce,:3],k=vec,workers=-1)[1]],1);e,i=cKDTree(p[ce,:3]).query(p[k,:3],k=4,workers=-1);w=1/(e+.01);return (me[i]*w).sum(1)/w.sum(1)
suave=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);gr=s.mean(1,keepdims=True);z=zonas(p,s,pi);rng=np.random.default_rng(1);g=np.full(len(p),.14,np.float32)
    # la pintura: cuánto se aparta cada punto del tono claro de su vecindad; de ahí salen las juntas. Lo muy oscuro no es pintura: es plástico o hueco
    k=np.nonzero(z==1)[0];cl=k[v[k]>118];m=np.zeros(len(p),np.float32);r=np.ones(len(p),np.float32)
    a=rng.choice(cl,min(len(cl),300000),False);t=cKDTree(p[a,:3]);ce=a[:30000];me=np.median(v[a][t.query(p[ce,:3],k=60,workers=-1)[1]],1);e,i=cKDTree(p[ce,:3]).query(p[k,:3],k=4,workers=-1);w=1/(e+.01);me=(me[i]*w).sum(1)/w.sum(1)
    q=v[k]/me;m[k]=suave(.36,.56,q);r[k]=np.where(q>.90,1,np.where(q>.55,.62+.38*(q-.55)/.35,q/.55*.62))
    # motitas claras sobre la escobilla, la rejilla del aire y el riel del techo: pintura es solo donde la mayoría de alrededor lo es
    k=np.nonzero((z==1)&(m>.02)&(Y>1.10)&((X>1.35)|(Y>1.93)))[0];a=np.nonzero(np.isin(z,(1,3))&(Y>1.05)&((X>1.25)|(Y>1.88)))[0];a=rng.choice(a,min(len(a),350000),False);fr=(m[a][cKDTree(p[a,:3]).query(p[k,:3],k=40,workers=-1)[1]]>.5).mean(1);m[k]*=suave(.30,.45,fr)
    # el riel del techo es una moldura negra de punta a punta (Tripo la dejó a manchas)
    k=(z==1)&(X<1.12)&(X>-2.02)&(A>.560)&(A<.624)&(Y>1.90);m[k]=0;v=v.copy();gr=gr.copy();s=s.copy();gr[k]=42;s[k]=42
    # el reborde de abajo, que en Tripo queda en sombra, también es lata
    b=(z==1)&(Y<.47)&(gr[:,0]>62)&((np.abs(X)>1.9)|(A>.80));m[b]=np.maximum(m[b],.999);r[b]=np.maximum(r[b],.78)
    q=gr*.85+s*.15;o=lin(np.clip(np.where(q>70,70+(q-70)*.5,q),9,120));g[:]=np.where(Y<.50,.06,.22)
    k=z==0;o[k]=lin(np.clip(gr[k]*.62,8,44));g[k]=.05
    k=z==3;q=s[k]*.5+gr[k]*.5;fr=(np.abs(X[k])>1.4)&(np.abs(NX[k])>.25);q=np.where((q>70)&fr[:,None],70+(q-70)*.28,q);o[k]=lin(np.clip((q-8)*1.12+10,10,170));g[k]=np.where(v[k]>44,1,.55)
    k=z==4;o[k]=lin(np.clip(s[k]*1.05,0,250));g[k]=.85
    k=z==5;o[k]=lin(np.clip(gr[k]*1.0,30,226));g[k]=.25
    k=z==6;o[k]=lin(np.clip(gr[k]*.92,20,205));g[k]=.7
    # las ruedas: sin la luz de arriba pintada, que al girar daría vueltas con ellas
    k=np.nonzero(pi==2)[0];ra=np.hypot(X[k]-XR[0][0],Y[k]-XR[0][1]);me=_media(p,v,k,len(k),12000,rng,90);go=ra>RR*.625;q=np.where(go,30*np.clip(v[k]/np.maximum(me,8),.45,1.5),np.clip(gr[k,0]*1.05,6,196))[:,None]*np.array([1,1,1.01]);o[k]=lin(np.clip(q,3,235));g[k]=np.where(go,.05,.6)
    m*=pi!=2;rr=np.power(r,2.0)[:,None];M=m[:,None];g=np.where(pi!=2,g*(1-m)+.75*m,g)
    # el expreso: amarillo donde la de calle lleva pintura
    ex=(X>RIEL[0])&(X<RIEL[1])&(Y>RIEL[2])&(Y<RIEL[3])&(A>.8)&(pi!=2)|(X>2.1)&(np.hypot((Z-EMBLEMA[0])/(EMBLEMA[2]+.012),(Y-EMBLEMA[1])/(EMBLEMA[3]+.012))<1)
    Mx=np.where(ex[:,None],1,M);rx=np.where(ex[:,None],1,rr);c2=o*(1-Mx)+lin(AMARILLO)*np.power(rx,1.15)*Mx;MASC['m']=m;MASC['x']=Mx[:,0]*(z==1)
    # el emblema de la trompa, tal como viene en el modelo
    k=(X>2.1)&(np.hypot((Z-EMBLEMA[0])/(EMBLEMA[2]-.002),(Y-EMBLEMA[1])/(EMBLEMA[3]-.002))<1);o[k]=lin(np.clip(gr[k],12,225));MASC['m'][k]=0;M=MASC['m'][:,None];g[k]=.6
    c=o*(1-M)+lin(GRIS)*rr*M
    return c.astype(np.float32),g.astype(np.float32),c2.astype(np.float32)
# lo que alumbra en los faros y los pilotos, como manchas limpias sobre el lente (|z|, y)
LENTES=dict(head=[np.array([(.500,.838),(.512,.930),(.575,.955),(.725,.980),(.725,.838)])],
            tail=[np.array([(.440,.822),(.425,.938),(.690,.938),(.690,.822)]),np.array([(.752,.822),(.752,.940),(.846,.940),(.846,.822)])])
def lente(B,k,paso=.03,alto=.004):  # recorta cada mancha y la acuesta sobre la carrocería, mirando desde adelante (o desde atrás)
    from scipy.spatial import Delaunay
    d=1 if k=='head' else -1;P=B[...,:3];c=P.mean(1);out=[]
    for pol in LENTES[k]:
        q=np.roll(pol,-1,0);bor=np.concatenate([a+(b-a)*np.linspace(0,1,max(1,int(np.ceil(np.hypot(*(b-a))/paso-.3))),endpoint=False)[:,None] for a,b in zip(pol,q)])
        g=np.stack(np.meshgrid(*[np.arange(pol[:,i].min(),pol[:,i].max(),paso) for i in(0,1)]),-1).reshape(-1,2);lj=np.hypot(*(g[:,None]-bor[None]).transpose(2,0,1)).min(1)
        g=np.concatenate([bor,g[(dist(g,pol)>0)&(lj>paso*.55)]]);t=Delaunay(g).simplices;m=g[t].mean(1);t=t[dist(m,pol)>0]
        for s in(1,-1):
            T=P[(d*c[:,0]>1.9)&(s*c[:,2]>.30)&(c[:,1]>.60)&(c[:,1]<1.25)];A=T[:,0][:,[2,1]];u=T[:,1][:,[2,1]]-A;v=T[:,2][:,[2,1]]-A;D=u[:,0]*v[:,1]-u[:,1]*v[:,0];D[abs(D)<1e-12]=1e-12
            w=g[:,None]*[s,1]-A[None];a=(w[...,0]*v[:,1]-w[...,1]*v[:,0])/D;b=(u[:,0]*w[...,1]-u[:,1]*w[...,0])/D;x=T[:,0,0]+a*(T[:,1,0]-T[:,0,0])+b*(T[:,2,0]-T[:,0,0]);x=np.where((a>=-1e-6)&(b>=-1e-6)&(a+b<=1+1e-6),x*d,-9).max(1)
            assert (x>1.5).all(),(k,s,'la mancha se sale de la carrocería')
            p=np.c_[(x+alto)*d,g[:,1],g[:,0]*s];r=p[t];n=np.cross(r[:,1]-r[:,0],r[:,2]-r[:,0]);f=n[:,0]*d<0;r[f]=r[f][:,::-1];n[f]*=-1;n/=np.linalg.norm(n,axis=1,keepdims=True);o=np.zeros((len(r),3,8));o[...,:3]=r;o[...,3:6]=n[:,None];out.append(o)
    return np.concatenate(out)
