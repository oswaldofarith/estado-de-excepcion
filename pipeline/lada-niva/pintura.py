# Qué es cada punto del dibujo y de qué color queda. La forma y el dibujo son los de Tripo; el modelo se pidió en azul fuerte, que no
# tiene nada más en el carro, así que la pintura se reconoce por el color. Sale en gris 222, sin los reflejos pintados del estudio y con
# las líneas de las latas, y marcada en la máscara: el juego le pone el color.
import numpy as np
from scipy.spatial import cKDTree
from medidas import *
GRIS=222;FABRICA=(112,112,112);MASC={}
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
def vota(p,m,k,vec=50,r=.013): t=cKDTree(p[k,:3]);d,i=t.query(p[k,:3],k=min(vec,len(k)),workers=-1,distance_upper_bound=r);b=i<len(k);m[k]=(m[k][i.clip(0,len(k)-1)]*b).sum(1)/b.sum(1)>.5
def marco(p): X,Y,Z=p.T[:3];A=np.abs(Z);return (X>1.68)&(Y>.8535)&(Y<.8665)&(A<.62)   # el filo cromado de la parrilla reflejaba la pintura
def zonas(p,s,pi):  # 0 lo que no es pintura, 1 pintura, 3 vidrio, 4 luces, 2 llantas
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);R,G,B=s.T;z=np.zeros(len(p),np.int8);AY=np.c_[A,Y];XY=p[:,:2]
    di=B-np.maximum(R,G);m=(di/(v+12)>.10)&(di>15)
    m|=(Y>1.60)&(NY>.45)&(A<.60)&(X<.27)&(X>-1.40)&(v>95)                                   # el techo venía lavado por la luz
    m|=(NY>.55)&(X>.72)&(X<1.66)&(A<.70)&(v>115)&(Y>.93)&(Y<1.125)&(B>=R-2)                 # y los reflejos blancos del capó
    m[Y<ZOCALO-.006]=0;m[(X>1.60)&(A<PARRI[0]+.004)&(Y>PARRI[1]-.004)&(Y<PARRI[2]+.004)]=0;m[(X>1.70)&(Y<.612)]=0;m[(X<-1.72)&(Y<.64)]=0
    m[marco(p)]=0
    lad=(A>piel_z(Y)-.05)&(A<piel_z(Y)+.03);vid=lad&((dist(XY,HUECO)>.004)|(dist(XY,ATRAS)>.004));m[vid]=0
    par=(NX>.2)&(X>.25)&(X<.80)&(dist(AY,PARAB)>.0)&(di<30);lun=(X<-1.30)&(NX<-.2)&(dist(AY,LUNETA)>.0)&(X>-1.75)&(di<30);m[par|lun]=0
    for q in(np.nonzero((pi<2))[0],np.nonzero(pi==3)[0]):
        if len(q): vota(p,m,q)
    m[marco(p)]=0;z[m]=1;osc=(v<92)&~m;z[(vid|par|lun)&osc]=3
    sat=(v-s.min(1))/(v+10);cl=(v>95)&(np.minimum(np.minimum(R,G),B)>70)
    z[(X>1.5)&(NX>.1)&(np.hypot(A-.559,Y-.740)<.083)&~m]=4                                   # faros
    z[(X>1.5)&(A>.445)&(A<.665)&(Y>.895)&(Y<.965)&~m&((sat>.35)|cl)]=4;z[(X>1.2)&(A>.70)&(Y>.86)&(Y<.96)&(sat>.5)&~m]=4   # direccionales
    z[(X<-1.60)&(A>.28)&(A<.68)&(Y>.70)&(Y<.85)&~m&((sat>.35)|cl)]=4                         # y las de atrás
    z[pi==2]=2;return z
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);gr=s.mean(1,keepdims=True);g=np.full(len(p),.10,np.float32);z=zonas(p,s,pi);r=np.ones(len(p),np.float32)
    # la pintura: solo lo que es una raya oscura y angosta respecto de lo claro que tiene al lado (las juntas de las latas)
    k=np.nonzero(z==1)[0];nr=np.random.default_rng(1);a=k if len(k)<500000 else nr.choice(k,500000,False);t=cKDTree(p[a,:3]);c=nr.choice(k,min(len(k),130000),False);d,i=t.query(p[c,:3],k=90,workers=-1,distance_upper_bound=.017);w=np.where(i<len(a),v[a][i.clip(0,len(a)-1)],np.nan);w[:,0]=v[c];cl=np.nanpercentile(w,82,axis=1);e,i=cKDTree(p[c,:3]).query(p[k,:3],k=3,workers=-1);w=1/(e+.002);q=(cl[i]*w).sum(1)/w.sum(1);r[k]=np.clip((v[k]+4)/(q+4),.15,1);r=np.where(r>.74,1,r/.74)
    # lo demás queda como lo dibujó Tripo, sin el azul que se le pega y un poco más oscuro lo que ya era negro
    q=s.copy();k=z==0;q[k,1]=np.minimum(q[k,1],q[k,0]*1.06+3);q[k,2]=np.minimum(q[k,2],q[k,0]*1.08+3);k=marco(p);q[k]=np.clip(gr[k]*1.05,70,200);m=q.max(1,keepdims=True);sa=(m-q.min(1,keepdims=True))/(m+10);q=np.where((m<95)&(sa<.45),q*np.interp(m,[0,60,95],[.72,.78,1]),q);o=lin(np.clip(q,5,235))
    v1=q.max(1);g[:]=np.where((sa[:,0]<.18)&(v1>110),.55,.08);g[(sa[:,0]>.5)&(v1>90)]=.35
    k=z==1;o[k]=lin(GRIS)*np.power(r[k],1.9)[:,None];g[k]=.75
    k=z==4;o[k]=lin(np.clip(s[k]*1.04,0,250));g[k]=.8
    k=z==3;q=s[k]*.4+gr[k]*.6;o[k]=lin(np.clip((q-18)*.46+8,8,95)*np.array([.95,1.0,1.01]));g[k]=np.where(gr[k,0]<36,.35,1)
    # la parrilla: barras de plástico gris sobre fondo negro, como en la lámina
    k=np.nonzero((pi!=2)&(X>1.68)&(NX>.7)&(A<PARRI[0]+.006)&(Y>PARRI[1]-.006)&(Y<PARRI[2]+.006))[0];d=.0011;ba=np.mean([barras(Z[k]+a*d,Y[k]+b*d) for a in(-1,0,1) for b in(-1,0,1)],0);o[k]=lin(8)*(1-ba[:,None])+lin(98)*ba[:,None];g[k]=.05+.4*ba;z[k]=0
    # llantas: sin la luz de arriba pintada, que al girar daría vueltas con ellas: cada punto toma el promedio de su vuelta entera; encima, pernos y huecos
    k=np.nonzero(pi==2)[0];x,y=X[k]-XR[0][0],Y[k]-XR[0][1];ra=np.hypot(x,y);go=ra>.2235;b=np.round(ra/.0015).astype(int)*4+(Z[k]<.69)*2;q=np.array([0.]*(b.max()+1));n=np.bincount(b,minlength=len(q));q=np.bincount(b,gr[k,0],len(q))/np.maximum(n,1);fi=q[b]
    fi=np.where(go,30*np.clip(gr[k,0]/max(np.median(gr[k,0][go]),8),.6,1.6),np.clip((fi-26)*1.42,6,215));cerca=lambda L:np.min([np.hypot(x-r*np.cos(a),y-r*np.sin(a)) for r,a in L],0)
    d=cerca(PERNOS);fi=np.where(d<.0165,np.interp(d,[0,.009,.0115,.0135,.0165],[1.25,1.2,.75,.55,1])*fi,fi);fi=fi*np.interp(cerca(HUECOS),[.0125,.0145,.018],[.05,.8,1]);fi=fi[:,None]*np.array([1,1,1.01])
    o[k]=lin(np.clip(fi,3,225));g[k]=np.where(go,.05,.6)
    MASC['m']=(z==1).astype(np.float32);return o.astype(np.float32),g.astype(np.float32)
def lente(B,k,paso=.024,alto=.004):  # lo que alumbra: recorta cada mancha y la acuesta sobre la carrocería, mirando desde adelante (o desde atrás)
    from scipy.spatial import Delaunay
    d=1 if k=='head' else -1;P=B[...,:3];c=P.mean(1);out=[]
    for x0,pol in LENTES[k]:
        medio=pol[:,0].min()<0;q=np.roll(pol,-1,0);bor=np.concatenate([a+(b-a)*np.linspace(0,1,max(1,int(np.ceil(np.hypot(*(b-a))/paso-.3))),endpoint=False)[:,None] for a,b in zip(pol,q)])
        g=np.stack(np.meshgrid(*[np.arange(pol[:,i].min(),pol[:,i].max(),paso) for i in(0,1)]),-1).reshape(-1,2);lj=np.hypot(*(g[:,None]-bor[None]).transpose(2,0,1)).min(1)
        g=np.concatenate([bor,g[(dist(g,pol)>0)&(lj>paso*.55)]]);t=Delaunay(g).simplices;m=g[t].mean(1);t=t[dist(m,pol)>0]
        for s in((1,) if medio else (1,-1)):
            T=P[(d*c[:,0]>x0)&(c[:,1]>pol[:,1].min()-.2)&(c[:,1]<pol[:,1].max()+.2)];A=T[:,0][:,[2,1]];u=T[:,1][:,[2,1]]-A;v=T[:,2][:,[2,1]]-A;D=u[:,0]*v[:,1]-u[:,1]*v[:,0];D[abs(D)<1e-12]=1e-12
            w=g[:,None]*[s,1]-A[None];a=(w[...,0]*v[:,1]-w[...,1]*v[:,0])/D;b=(u[:,0]*w[...,1]-u[:,1]*w[...,0])/D;x=T[:,0,0]+a*(T[:,1,0]-T[:,0,0])+b*(T[:,2,0]-T[:,0,0]);x=np.where((a>=-1e-6)&(b>=-1e-6)&(a+b<=1+1e-6),x*d,-9).max(1)
            print('luz',k,s,x.min().round(3),x.max().round(3));assert (x>x0).all(),(k,s,'la mancha se sale de la carrocería')
            p=np.c_[(x+alto)*d,g[:,1],g[:,0]*s];r=p[t];n=np.cross(r[:,1]-r[:,0],r[:,2]-r[:,0]);f=n[:,0]*d<0;r[f]=r[f][:,::-1];n[f]*=-1;n/=np.linalg.norm(n,axis=1,keepdims=True);o=np.zeros((len(r),3,8));o[...,:3]=r;o[...,3:6]=n[:,None];out.append(o)
    return np.concatenate(out)
