# Qué es cada punto del dibujo y de qué color queda. La forma y el dibujo son los de Tripo; el modelo se pidió en azul fuerte, que no
# tiene nada más en el carro, así que la pintura se reconoce por el color. Sale en gris 222, sin los reflejos pintados del estudio y con
# las líneas de las latas, y marcada en la máscara: el juego le pone el color. El techo, el marco de los faros y los aros van en hueso siempre.
import numpy as np
from scipy.spatial import cKDTree
from medidas import *
GRIS=222;FABRICA=(112,112,112);MASC={}
def lin(a): return np.power(np.asarray(a,np.float32)/255,2.2)
def vota(p,m,k,vec=50,r=.012): t=cKDTree(p[k,:3]);d,i=t.query(p[k,:3],k=min(vec,len(k)),workers=-1,distance_upper_bound=r);b=i<len(k);m[k]=(m[k][i.clip(0,len(k)-1)]*b).sum(1)/b.sum(1)>.5
def caja_(X,Y): return (np.abs(X-.018)<.112)&(np.abs(Y-1.181)<.092)          # donde estaba la caja que Tripo inventó en la puerta
def zonas(p,s,pi):  # 0 lo que no es pintura, 1 pintura, 2 rueda, 3 vidrio, 4 luces, 5 hueso
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);R,G,B=s.T;z=np.zeros(len(p),np.int8)
    di=B-np.maximum(R,G);m=(di/(v+12)>.10)&(di>15);lat=(np.abs(NZ)>.4)&(A>.60)
    tras=(X<-1.78)&(X>-1.925)&(np.hypot(Y-1.044,Z+.448)<.385)&(Y<BANDA);m[tras]=1  # detrás de la llanta de repuesto el dibujo venía manchado
    for q in(np.nonzero((pi<2))[0],np.nonzero(pi==3)[0]):
        if len(q): vota(p,m,q)
    m[tras]=1;puerta=lat&caja_(X,Y)&((pi==1)|(pi==3));m[puerta]=1
    q=(X<-.612)&(np.abs(Y-BANDA)<.022)&(v>70)&(A<.86);m[q]=Y[q]<BANDA;z[m]=1
    sat=(v-s.min(1))/(v+10);zo=(Y>1.272)&(Y<1.775)&(X<.30)&(X>-1.90);z[zo&~m&(v<92)&(sat<.45)&((A>.66)|(X<-1.6)|((X>.05)&(NX>.2)))]=3
    clara=~m&(v>92)&(sat<.33);z[clara&(Y>1.262)&(X<.27)&(X>-1.95)]=5;z[~m&(Y>1.765)]=5
    for t in(3,5):  # los filos salían mordidos: que voten los vecinos
        q=np.nonzero((Y>1.262)&(Y<1.79)&(z!=2))[0];w=z==t;vota(p,w,q,30,.008);z[w&(z!=1)]=t
    z[(pi==1)&(Z<0)&(X>-.51)&(X<.0)&(Y>1.6)&(Y<1.690)]=3   # el filo de arriba de esa ventana venía manchado
    bi=np.hypot(np.maximum(A-.3855,0),Y-.8735);fr=(X>1.46)&(X<1.62)&(NX>.25)&(v>92);z[fr&(bi<.1165)]=5;z[clara&(X>1.46)&(X<1.62)&(bi>=.1165)&(bi<.165)&(Y>.79)&(A<.56)&((z==5)|(z==0))]=1;z[clara&(X>1.46)&(X<1.62)&(NX<=.25)&(bi<.1165)]=5   # el marco de los faros, con su filo exacto
    z[(X<-1.83)&(A>.44)&(A<.83)&(Y>.535)&(Y<.640)&(z==1)]=0  # las cajas de los faros de atrás son negras
    z[clara&(X<-1.80)&(Z>.525)&(Z<.74)&(Y>.835)&(Y<.91)]=5
    z[(X>1.45)&(X<1.62)&(NX>.1)&(np.hypot(A-.3855,Y-.8735)<.0935)]=4                          # faros
    z[(X>1.35)&(A>.595)&(A<.76)&(Y>.865)&(Y<.980)&~m&(sat>.42)&(v>70)]=4                      # direccionales
    z[(X<-1.80)&(A>.50)&(A<.765)&(Y>.55)&(Y<.63)&~m&((sat>.42)|(v>120))]=4;z[(X<-1.70)&(np.hypot(A-.791,Y-.667)<.036)&(sat>.4)&~m]=4
    z[(A>.80)&(X<-1.45)&(X>-1.80)&(Y>.92)&(Y<1.01)&(sat>.5)&~m]=4;z[(pi==2)|(pi>3)]=2;return z
def surcos(p,v,k,r=.017):  # cuánto más oscuro que lo claro de al lado: las juntas de las latas
    nr=np.random.default_rng(1);a=k if len(k)<500000 else nr.choice(k,500000,False);t=cKDTree(p[a,:3]);c=nr.choice(k,min(len(k),130000),False);d,i=t.query(p[c,:3],k=90,workers=-1,distance_upper_bound=r);w=np.where(i<len(a),v[a][i.clip(0,len(a)-1)],np.nan);w[:,0]=v[c];cl=np.nanpercentile(w,82,axis=1);e,i=cKDTree(p[c,:3]).query(p[k,:3],k=3,workers=-1);w=1/(e+.002);q=(cl[i]*w).sum(1)/w.sum(1);return np.clip((v[k]+4)/(q+4),.15,1)
def rueda(x,y,tipo):  # tipo 2: la de adelante entera; 4: el plato de atrás; 5: el de la de repuesto. Dibujadas como en la lámina, sin luz pintada, que al girar daría vueltas
    r=np.hypot(x,y);an=np.arctan2(y,x);S=lambda a,b,f=.0015:np.clip((r-a)/f+.5,0,1)*np.clip((b-r)/f+.5,0,1)
    cada=lambda n,fase:np.abs((an-np.radians(fase)+np.pi/n)%(2*np.pi/n)-np.pi/n)*r          # distancia al radio más cercano de n
    def ranura(rc,n,fase,medio,an_): u=np.maximum(cada(n,fase)-(medio-an_),0);return np.clip((an_-np.hypot(u,r-rc))/.0015+.5,0,1)
    bola=lambda rc,n,fase,ra:np.clip((ra-np.sqrt(np.maximum(r*r+rc*rc-2*r*rc*np.cos(cada(n,fase)/np.maximum(r,1e-6)),0)))/.0015+.5,0,1)
    o=np.ones((len(x),3))*HUESO;g=np.full(len(x),.6);M=lambda w,c,b=None:o.__setitem__(slice(None),o*(1-w[:,None])+np.asarray(c)*w[:,None])
    osc=lambda w,f:o.__setitem__(slice(None),o*(1-w[:,None]*(1-f)))
    osc(S(.160,.1785),.80);osc(S(.1765,.1800),.45);osc(S(.1955,.2000),.72);osc(S(.2105,.2130),.82);osc(S(.147,.1492),.85);M(ranura(.1695,4,45,.046,.0085),(20,20,20));osc(ranura(.1695,4,45,.050,.0125)*(1-ranura(.1695,4,45,.046,.0085)),.72)
    if tipo==5:
        osc(S(.1265,.1295),.8);osc(S(.100,.1025),.78);osc(S(.058,.060),.8);w=bola(.077,6,90,.0125);osc(w,.55);M(bola(.077,6,90,.0098),(196,192,181));M(S(-1,.0465),(24,24,25));osc(S(.033,.035),.55)
    else:
        M(S(-1,.1275),(148,150,151));osc(S(.1235,.1285),.55);osc(S(.115,.1165),.8);M(ranura(.1015,6,30,.0305,.0110),(20,21,23));w=bola(.0935,6,0,.0165);osc(w,.6);M(bola(.0935,6,0,.0140),(196,197,198))
        M(S(-1,.0675),(118,120,121));osc(S(.0655,.0690),.5)
        if tipo==2: M(S(-1,.0580),(62,61,58));M(bola(.0505,12,0,.0038),(128,127,122));M(S(-1,.0440),(52,51,48));osc(S(.0425,.0450),.4);osc(S(.0285,.0305),.5);M(S(-1,.0120),(74,72,67))
        else: M(S(-1,.0610),(186,188,190));osc(S(.0570,.0585),.62);g[r<.061]=.95
    w=S(.2235,9);M(w,(33,33,34));g[r>.2235]=.06
    for a,b,f in((.2235,.2265,.45),(.2440,.2458,.62),(.2475,.2490,1.35),(.3330,.3350,.62),(.3360,.3375,1.3)): osc(S(a,b),f)
    w=S(.3385,9)*np.clip((.0052-cada(42,0))/.0015+.5,0,1);osc(w,.42);return lin(np.clip(o,3,235)),g.astype(np.float32)
def huella(nx,ny):  # un pedazo de la banda de rodadura que se repite: a lo ancho x (−1 a 1), a lo largo y (0 a 1)
    x,y=np.meshgrid((np.arange(nx*3)+.5)/nx/3*2-1,(np.arange(ny*3)+.5)/ny/3);zz=lambda f,n=2:np.abs(((y*n+f)%1)*2-1)*2-1;s=np.zeros(x.shape,bool)
    for c,f in((-.50,0),(-.17,.5),(.17,0),(.50,.5)): s|=np.abs(x-c-.055*zz(f))<.026
    for a,b,f,n in((-.50,-.17,.20,2),(-.17,.17,.70,2),(.17,.50,.45,2),(-1.1,-.50,.0,2),(.50,1.1,.5,2)): s|=(x>a)&(x<b)&(np.abs(((y*n+f+.22*x)%1)-.5)<(.085 if abs(a)<1 and abs(b)<1 else .16))
    r=np.where(s,11,38.)*np.where(np.abs(x)>.86,.86,1);return np.repeat(lin(r.reshape(ny,3,nx,3).mean((1,3)))[...,None],3,2)
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;v=s.max(1);gr=s.mean(1,keepdims=True);g=np.full(len(p),.10,np.float32);z=zonas(p,s,pi);r=np.ones(len(p),np.float32)
    k=np.nonzero(z==1)[0];r[k]=surcos(p,v,k);r=np.where(r>.74,1,r/.74)
    k=(z==1)&(((X<-1.78)&(np.hypot(Y-1.044,Z+.448)<.378))|(caja_(X,Y)&(np.abs(Z)>.66)&((pi==1)|(pi==3)))|((X<-.61)&(np.abs(Y-BANDA)<.012)));r[k]=1
    # lo demás queda como lo dibujó Tripo, sin el azul que se le pega y un poco más oscuro lo que ya era negro
    q=s.copy();k=z==0;q[k,1]=np.minimum(q[k,1],q[k,0]*1.06+3);q[k,2]=np.minimum(q[k,2],q[k,0]*1.08+3);m=q.max(1,keepdims=True);sa=(m-q.min(1,keepdims=True))/(m+10);q=np.where(sa<.40,q*.25+q.mean(1,keepdims=True)*.75,q);q=np.where((m<95)&(sa<.45),q*np.interp(m,[0,60,95],[.72,.78,1]),q);o=lin(np.clip(q,5,235))
    v1=q.max(1);g[:]=np.where((sa[:,0]<.18)&(v1>110),.55,.08);g[(sa[:,0]>.5)&(v1>90)]=.35
    k=z==1;o[k]=lin(GRIS)*np.power(r[k],1.9)[:,None];g[k]=.75
    k=z==4;o[k]=lin(np.clip(s[k]*1.04,0,250));g[k]=.8
    k=z==3;q=gr[k];o[k]=lin(np.clip((q-18)*.42+9,8,60)*np.array([.95,1.0,1.02]));g[k]=1
    k=np.nonzero(z==5)[0]
    if len(k): q=surcos(p,v,k,.022);q=np.where(q>.80,1,q/.80);q[(Y[k]<1.34)&(Y[k]>1.27)]=np.where(q[(Y[k]<1.34)&(Y[k]>1.27)]>.72,1,q[(Y[k]<1.34)&(Y[k]>1.27)]);o[k]=lin(HUESO)*np.power(q,1.5)[:,None];g[k]=.65
    for t in(2,4,5):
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
