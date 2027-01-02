# Qué es cada punto del dibujo y de qué color queda. La forma y el dibujo son los de Tripo; el modelo se pidió en azul fuerte, que no
# tiene nada más en el carro, así que la pintura se reconoce por el color. Sale en gris 222, sin reflejos pintados y con las líneas de
# las latas, y marcada en la máscara: el juego le pone el color.
import numpy as np
from scipy.spatial import cKDTree
from medidas import *
GRIS=222;FABRICA=(112,112,112);MASC={}
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
def vota(p,m,k,vec=50,r=.012): t=cKDTree(p[k,:3]);d,i=t.query(p[k,:3],k=min(vec,len(k)),workers=-1,distance_upper_bound=r);b=i<len(k);m[k]=(m[k][i.clip(0,len(k)-1)]*b).sum(1)/b.sum(1)>.5
def zonas(p,s,pi):  # 0 lo que no es pintura, 1 pintura, 2 rueda, 4 luces, 5 cuero de los asientos, 6 marcador naranja de adelante
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);R,G,B=s.T;z=np.zeros(len(p),np.int8);m=(B-np.maximum(R,G)>28)&((B-R)/(v+10)>.30)
    for q in(np.nonzero(pi==0)[0],np.nonzero(pi==3)[0]):
        if len(q): vota(p,m,q,30,.007)
    m&=~((A<.50)&(Y<.66))&~((NY<-.5)&(Y<.62))                                        # por debajo es negro
    m&=~((Y<.90)&(A<.66)&(X<1.35)&(X>-1.64));m&=~((X<.20)&(X>-1.64)&(A<.66)&(Y<1.10)&(NY<.6))   # lo azul que se reflejaba adentro
    z[m]=1;sa=(v-s.min(1))/(v+10)
    z[~m&(X<-.10)&(X>-1.70)&(A<.66)&(Y>.80)&(sa>.20)&(v>45)&(R>B*1.12)]=5
    z[~m&(X<-.66)&(X>-.93)&(A>.15)&(A<.63)&(Y>1.0)&(v>50)]=5
    f,dr,ca=FARO,DIREC,CALAVERA
    z[(X>1.33)&(NX>.1)&(np.hypot(A-f[0],Y-f[1])<f[2])]=4;z[(X>1.33)&(NX>.1)&(np.hypot(A-dr[0],Y-dr[1])<dr[2])]=4;z[(X<-1.60)&(np.hypot(A-ca[0],Y-ca[1])<ca[2])]=4
    z[(A>.72)&(X<-1.43)&(X>-1.64)&(Y>.70)&(Y<.78)&(sa>.5)&~m&(R>60)]=4
    z[MARC(X,Y)&(A>.70)&(np.abs(NZ)>.35)]=6
    z[(NY>.6)&(X>-.30)&(X<.03)&(A>.585)&(A<.755)&(Y<.80)]=0                            # la placa de pisar del estribo
    z[pi>=2]=np.where(pi[pi>=2]==3,z[pi>=2],2);return z
def surcos(p,v,k,r=.017):  # cuánto más oscuro que lo claro de al lado: las juntas de las latas
    nr=np.random.default_rng(1);a=k if len(k)<500000 else nr.choice(k,500000,False);t=cKDTree(p[a,:3]);c=nr.choice(k,min(len(k),130000),False);d,i=t.query(p[c,:3],k=90,workers=-1,distance_upper_bound=r);w=np.where(i<len(a),v[a][i.clip(0,len(a)-1)],np.nan);w[:,0]=v[c];cl=np.nanpercentile(w,82,axis=1);e,i=cKDTree(p[c,:3]).query(p[k,:3],k=3,workers=-1);w=1/(e+.002);q=(cl[i]*w).sum(1)/w.sum(1);return np.clip((v[k]+4)/(q+4),.15,1)
def rueda(x,y,tipo):  # el aro plateado de ocho ventanas. Dibujado como en la lámina, sin luz pintada, que al girar daría vueltas. tipo 2: cubo de adelante; 4: el de atrás
    r=np.hypot(x,y);an=np.arctan2(y,x);S=lambda a,b,f=.0015:np.clip((r-a)/f+.5,0,1)*np.clip((b-r)/f+.5,0,1);cada=lambda n,fase:np.abs((an-np.radians(fase)+np.pi/n)%(2*np.pi/n)-np.pi/n)*r
    bola=lambda rc,n,fase,ra:np.clip((ra-np.sqrt(np.maximum(r*r+rc*rc-2*r*rc*np.cos(cada(n,fase)/np.maximum(r,1e-6)),0)))/.0015+.5,0,1)
    o=np.ones((len(x),3))*(172,174,177);g=np.full(len(x),.75);M=lambda w,c:o.__setitem__(slice(None),o*(1-w[:,None])+np.asarray(c)*w[:,None]);osc=lambda w,f:o.__setitem__(slice(None),o*(1-w[:,None]*(1-f)))
    M(S(.188,.2105),(205,207,210));osc(S(.1865,.1890),.60);osc(S(.172,.1745),.72);M(S(.157,.171),(120,122,125));osc(S(.1985,.2005),.80);osc(S(.2085,.2115),.45)
    M(S(-1,.157),(158,160,163));osc(S(.1540,.1575),.55)
    me=np.interp(r,[.108,.146],[.0165,.0300]);rr=np.maximum(np.abs(r-.1275)-.0135,0);w=np.clip((.0060-np.hypot(np.maximum(cada(8,22.5)-me+.006,0),rr))/.0015+.5,0,1);w2=np.clip((.0085-np.hypot(np.maximum(cada(8,22.5)-me+.006,0),rr))/.0015+.5,0,1);osc(w2*(1-w),.68);M(w,(20,20,22));g[w>.5]=.1
    osc(S(.0975,.0995),.70);M(S(-1,.0905),(150,152,155));osc(S(.0890,.0912),.62);w=bola(.0655,5,18,.0120);osc(w,.55);M(bola(.0655,5,18,.0095),(190,192,195))
    osc(S(.0500,.0520),.6)
    if tipo==2: M(S(-1,.0490),(96,95,92));osc(S(.0400,.0415),.5);M(S(-1,.0330),(70,69,66));osc(S(.0320,.0340),.5);M(S(-1,.0150),(112,108,98))
    else: M(S(-1,.0490),(176,178,181));osc(S(.0390,.0410),.6);osc(S(.0235,.0250),.78)
    w=S(.2115,9);M(w,(34,34,35));g[r>.2115]=.06
    for a,b,f in((.2115,.2150,.5),(.2330,.2350,.62),(.2365,.2380,1.35),(.2900,.2915,.7),(.3100,.3120,.62)): osc(S(a,b),f)
    lar=(np.floor((an%(2*np.pi))/(2*np.pi/56)).astype(int)%2)*.014;w=np.clip((r-(.330+lar))/.0015+.5,0,1)   # los tacos de la llanta de lodo, que bajan por el costado
    M(w,(44,44,45));osc(w*np.clip((.0052-cada(56,0))/.0015+.5,0,1),.38);osc(np.clip((.0022-np.abs(r-.330-lar))/.0012+.5,0,1),.45);return lin(np.clip(o,3,235)),g.astype(np.float32)
def huella(nx,ny):  # un pedazo de la banda de rodadura que se repite: a lo ancho x (−1 a 1), a lo largo y (0 a 1): tacos grandes y separados
    x,y=np.meshgrid((np.arange(nx*3)+.5)/nx/3*2-1,(np.arange(ny*3)+.5)/ny/3);zz=lambda f,n=2:np.abs(((y*n+f)%1)*2-1)*2-1;s=np.zeros(x.shape,bool)
    for c,f in((-.46,0),(0,.5),(.46,0)): s|=np.abs(x-c-.075*zz(f))<.042
    for a,b,f,n,w in((-.46,0,.20,2,.12),(0,.46,.70,2,.12),(-1.1,-.46,.0,2.0,.17),(.46,1.1,.5,2.0,.17)): s|=(x>a)&(x<b)&(np.abs(((y*n+f+.25*x)%1)-.5)<w)
    r=np.where(s,10,40.)*np.where(np.abs(x)>.86,.9,1);return np.repeat(lin(r.reshape(ny,3,nx,3).mean((1,3)))[...,None],3,2)
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;v=s.max(1);g=np.full(len(p),.10,np.float32);z=zonas(p,s,pi);r=np.ones(len(p),np.float32)
    k=np.nonzero(z==1)[0];r[k]=surcos(p,v,k);r=np.where(r>.74,1,r/.74)
    # lo demás queda como lo dibujó Tripo, sin el azul que se le pega y un poco más oscuro lo que ya era negro
    q=s.copy();k=z==0;q[k,1]=np.minimum(q[k,1],q[k,0]*1.04+3);q[k,2]=np.minimum(q[k,2],q[k,0]*1.04+3);m=q.max(1,keepdims=True);sa=(m-q.min(1,keepdims=True))/(m+10);q=np.where(sa<.45,q*.15+q.mean(1,keepdims=True)*.85,q);q=np.where((m<95)&(sa<.45),q*np.interp(m,[0,60,95],[.72,.80,1]),q);o=lin(np.clip(q,7,235))
    v1=q.max(1);g[:]=np.where((sa[:,0]<.18)&(v1>110),.55,.08);g[(sa[:,0]>.5)&(v1>90)]=.35;k=(z==0)&(np.abs(Z)>.70)&(v1>35);g[k]=.18     # los guardafangos de caucho
    k=z==1;o[k]=lin(GRIS)*np.power(r[k],1.7)[:,None];g[k]=.75
    k=z==4;o[k]=lin(np.clip(s[k]*1.04,0,250));g[k]=.8
    k=z==5;l=s[k]@np.array([.30,.59,.11],np.float32);o[k]=lin(np.clip(l[:,None]*np.array([1.17,.965,.70]),8,215));g[k]=.14             # el cuero, todo del mismo café
    k=(z==5)&(NX<-.25)&(Y<1.50);c=np.median(o[k],0);o[k]=c+(o[k]-c)*.30         # los espaldares por detrás venían manchados
    k=(z==0)&(np.abs(Z)<.16)&(X<.06)&(X>-.45)&(Y<.86)&(Y>.6);o[k]=np.minimum(o[k],lin(30));g[k]=.08     # una palanca aplastada contra el piso
    k=(X>.07)&(X<.135)&(NX<-.4);d=np.hypot(np.abs(Z)-RELOJ[0],Y-RELOJ[1]);an=np.arctan2(Y-RELOJ[1],Z-np.sign(Z)*RELOJ[0]);S=lambda a,b:k&(d>=a)&(d<b)   # los relojes
    w=S(0,RELOJ[2]+.022);o[w]=lin(16);w=S(0,RELOJ[2]);o[w]=lin((206,203,192));g[w]=.9;o[S(RELOJ[2]-.006,RELOJ[2]+.003)]=lin(150);t=(an+np.pi/2)%(2*np.pi);ra=np.abs((t+np.pi/12)%(np.pi/6)-np.pi/12)*d
    o[S(RELOJ[2]*.70,RELOJ[2]*.90)&(ra<.0028)&(np.abs(t-np.pi)<2.7)]=lin(25);o[S(0,RELOJ[2]*.66)&(np.abs((t-.75+np.pi)%(2*np.pi)-np.pi)*d<.0022)]=lin((180,40,25));o[S(0,.010)]=lin(25)
    k=z==6;o[k]=lin((214,96,14));g[k]=.8
    for t in(2,4):
        k=np.nonzero(pi==t)[0]
        if len(k): o[k],g[k]=rueda(X[k]-XR[0][0],Y[k]-XR[0][1],t)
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
