# 2) Dibujo nuevo para la malla ya aligerada: parte cada pieza en retazos (las funciones de carros-tripo/3-atlas.py), copia el color del
# modelo original, empareja la pintura, escribe el nombre y agrega a mano lo que se ve al abrir las puertas, el baúl y la tapa del motor,
# las ruedas torneadas, el espejo, la antena y las placas.
# uso: W=<dir con m.npz y tex0.png> python3 atlas.py <p.npz> <dir de salida>
import sys,os,json,numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from base import P as OP,N as ON,F as OF,UV as OUV,W as WD,piel
from letreros import todos,PLACA,PLACA_Y
from medidas import piel_z,CAPO,CAPO_Y,MOTOR,dist;import pintura as PI
from scipy.ndimage import binary_fill_holes
ID='m_vw_escarabajo'
SRC,OUT=sys.argv[1:3];TEX=int(os.environ.get('TEX',2048));PAD=3;CRUDO=os.environ.get('CRUDO');os.makedirs(OUT,exist_ok=True)
D=np.load(SRC);XR,RR,cz,LIN=D['XR'],float(D['RR']),float(D['cz']),D['LIN']
AX=np.array([[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],float);PR=[(2,1),(2,1),(0,2),(0,2),(0,1),(0,1)]
def unir(n,a,b):
    lab=np.arange(n)
    while True:
        m=np.minimum(lab[a],lab[b]);q=lab.copy();np.minimum.at(q,a,m);np.minimum.at(q,b,m);q=q[q]
        if (q==lab).all(): return lab
        lab=q
def bari(u,v,t,x,y,ar):
    w0=((u[t,1]-x)*(v[t,2]-y)-(v[t,1]-y)*(u[t,2]-x))/ar[t];w1=((u[t,2]-x)*(v[t,0]-y)-(v[t,2]-y)*(u[t,0]-x))/ar[t];return np.stack([w0,w1,1-w0-w1],1)
def raster(u,v,h=0.):
    x0=np.floor(u.min(1)-.5).astype(int);x1=np.ceil(u.max(1)+.5).astype(int);y0=np.floor(v.min(1)-.5).astype(int);y1=np.ceil(v.max(1)+.5).astype(int)
    w=x1-x0+1;n=w*(y1-y0+1);t=np.repeat(np.arange(len(u)),n);c=np.r_[0,np.cumsum(n)];k=np.arange(len(t))-np.repeat(c[:-1],n)
    xx=x0[t]+k%w[t];yy=y0[t]+k//w[t];ar=(u[:,1]-u[:,0])*(v[:,2]-v[:,0])-(v[:,1]-v[:,0])*(u[:,2]-u[:,0]);ar=np.where(np.abs(ar)<1e-12,1e-12,ar)
    W=bari(u,v,t,xx+.5,yy+.5,ar);m=(W>=-h).all(1);return t[m],xx[m],yy[m],W[m]
def retazos(P):
    fn=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]);ar=np.linalg.norm(fn,axis=1)+1e-15;fn/=ar[:,None]
    _,E=np.unique(np.round(P.reshape(-1,3)*2e4),axis=0,return_inverse=True);E=E.ravel().reshape(-1,3)
    e=np.sort(np.concatenate([E[:,[0,1]],E[:,[1,2]],E[:,[2,0]]]),1);t=np.tile(np.arange(len(P)),3);o=np.lexsort((e[:,1],e[:,0]));s=(e[o][1:]==e[o][:-1]).all(1);A,B=t[o][:-1][s],t[o][1:][s]
    d=fn@AX.T;lab=d.argmax(1);n_=np.arange(len(P))
    for _ in range(12):
        v=np.zeros((len(P),6));np.add.at(v,(A,lab[B]),1);np.add.at(v,(B,lab[A]),1);v[n_,lab]+=.6;v[d<.42]=-1;n=v.argmax(1);n=np.where(v.max(1)>0,n,lab)
        if (n==lab).all(): break
        lab=n
    for tope in(.0004,.0015,.004):
        k=lab[A]==lab[B];g=unir(len(P),A[k],B[k]);ch=np.bincount(g,ar/2,len(P))[g]<tope;v=np.zeros((len(P),6))
        x=~k&ch[A]&(~ch[B]|(g[B]<g[A]));np.add.at(v,(g[A[x]],lab[B[x]]),1);x=~k&ch[B]&(~ch[A]|(g[A]<g[B]));np.add.at(v,(g[B[x]],lab[A[x]]),1)
        peor=np.full((len(P),6),9.);np.minimum.at(peor,g,d);v[peor<.10]=0;n=v[g].argmax(1);lab=np.where(v[g].max(1)>0,n,lab)
    capa=np.zeros(len(P),int)
    for _ in range(6):
        k=(lab[A]==lab[B])&(capa[A]==capa[B]);g=unir(len(P),A[k],B[k]);mov=0
        for l in range(6):
            m=np.nonzero(lab==l)[0]
            if not len(m): continue
            i,j=PR[l];dep=P[m].mean(1)@AX[l];tt,xx,yy,_w=raster(P[m][:,:,i]*250,P[m][:,:,j]*250);gg=g[m][tt]
            key=np.stack([gg,xx,yy],1);q=np.lexsort((-dep[tt],yy,xx,gg));key=key[q];tq=tt[q];seg=np.r_[False,(key[1:]==key[:-1]).all(1)]
            tap=np.bincount(tq[seg],minlength=len(m));tot=np.bincount(tq,minlength=len(m));mal=(tap>.35*tot)&(tap>=3);capa[m[mal]]+=1;mov+=mal.sum()
        if not mov: break
    k=(lab[A]==lab[B])&(capa[A]==capa[B]);return lab,unir(len(P),A[k],B[k]),fn,ar/2
# ---- normales: las del modelo original, las que miran para el mismo lado que el triángulo
on=ON;AN=cKDTree(np.c_[OP,on*.03]);
def normales(T,off=(0,0,0)):
    fn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-15;c=T.mean(1,keepdims=True);q=(T*.96+c*.04+np.array(off)).reshape(-1,3);f=np.repeat(fn,3,0)
    d,i=AN.query(np.c_[q,f*.03],k=6,workers=-1);n=on[i];w=(np.einsum('ijk,ik->ij',n,f)>.45)[...,None]/(d[...,None]+1e-3);s=(n*w).sum(1)+f*1e-6;s/=np.linalg.norm(s,axis=1,keepdims=True);return s.reshape(T.shape)
T0={k:D[k+'V'][D[k+'F']] for k in('body','doorR','doorL','hood','gate','far')}
# ---- lo que se agrega a mano: (triángulos, tono)
EX=[];FON,ASI,TAB,GOMA,HUESO,CROMO,GRISM,HIERRO,CUERO,TELA,LUNA,LATA='fondo','asiento','tablero','goma','hueso','cromo','gris','hierro','cuero','tela','luna','lata'
def quad(q,c,k='body'): q=np.array(q,float);EX.append((q[[0,1,2]],c,k));EX.append((q[[0,2,3]],c,k))
def hacia(q,o,c,k='body'):  # el cuadrado, mirando hacia el punto o
    q=np.array(q,float);n=np.cross(q[1]-q[0],q[2]-q[0]);n=n if np.linalg.norm(n)>1e-9 else np.cross(q[2]-q[0],q[3]-q[0]);quad(q if n@(np.array(o,float)-q.mean(0))>0 else q[::-1],c,k)
def caja(x0,x1,y0,y1,z0,z1,c,inc=0,k='body'):  # caja sin la tapa de abajo; inc: cuánto se echa para atrás la de arriba
    a=[(x0,y0,z0),(x1,y0,z0),(x1,y0,z1),(x0,y0,z1)];d=[(x-inc,y1,z) for x,_,z in a]
    for i in range(4): j=(i+1)%4;quad([a[j],a[i],d[i],d[j]],c,k)
    quad(d[::-1],c,k)
def tubo(a,b,ra,rb,c,n=10,k='body',tapa=None):  # cilindro o cono de a hasta b, con tapa en b
    a,b=np.array(a,float),np.array(b,float);w=(b-a)/np.linalg.norm(b-a);u=np.cross(w,[0,0,1.] if abs(w[2])<.9 else [1.,0,0]);u/=np.linalg.norm(u);t=np.arange(n)*2*np.pi/n;e=np.cos(t)[:,None]*u+np.sin(t)[:,None]*np.cross(w,u)
    for i in range(n):
        j=(i+1)%n;m=(a+b)/2;q=[a+ra*e[i],a+ra*e[j],b+rb*e[j],b+rb*e[i]];hacia(q,m+(e[i]+e[j])*9,c,k)
        if tapa: q=np.array([b,b+rb*e[i],b+rb*e[j]]);EX.append((q if np.cross(q[1]-q[0],q[2]-q[0])@w>0 else q[::-1],tapa,k))
# al abrir una puerta: un túnel oscuro con la forma de la puerta que cruza la cabina, con los asientos, el tablero y el volante
R=[];_c=(LIN.max(0)+LIN.min(0))/2;_h=(LIN.max(0)-LIN.min(0))/2;LG=_c+(LIN-_c)*(1+.02/_h)  # un poquito más grande que la puerta, para que no se vea luz por la ranura
for i in range(len(LG)):
    a,b=LG[i],LG[(i+1)%len(LG)];n=max(1,int(np.hypot(*(b-a))/.35));R+=[a+(b-a)*j/n for j in range(n)]
for s in(1,-1):
    z=lambda p:min(float(piel_z(p[1])),*[float(piel('der' if s>0 else 'izq',p[0]+a,p[1]+b)) for a in(-.02,0,.02) for b in(-.02,0,.02)])-.014
    for i in range(len(R)): a,b=R[i],R[(i+1)%len(R)];hacia([(a[0],a[1],s*z(a)),(b[0],b[1],s*z(b)),(b[0],b[1],0),(a[0],a[1],0)],(.18,.85,s*.3),FON)
    ys=[.330,.50,.70,.90,.99,1.10,1.22,1.32,1.366]  # la cara de adentro de la puerta
    def corte(y):
        x=[a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]) for a,b in zip(LIN,np.roll(LIN,-1,0)) if (a[1]-y)*(b[1]-y)<0];return min(x)-.015,max(x)+.015  # sobra un poco para tapar la ranura
    for y0,y1 in zip(ys,ys[1:]):
        a,b=corte(y0),corte(y1);z0,z1=[s*(float(piel_z(y))-.035) for y in(y0,y1)];hacia([(a[0],y0,z0),(a[1],y0,z0),(b[1],y1,z1),(b[0],y1,z1)],(.2,.85,0),CUERO if y1<.95 else FON,'doorR' if s>0 else 'doorL')
    caja(-.17,.30,.38,.55,s*.29-.22,s*.29+.22,CUERO);caja(-.27,-.12,.50,1.02,s*.29-.21,s*.29+.21,CUERO,.09)
caja(.50,.625,.76,.95,-.52,.52,TAB,-.01);caja(.05,.55,.33,.42,-.07,.07,TAB)
c=np.array([.37,.855,-.29]);e1,e2=np.array([0,0,1.]),np.array([.42,.908,0]);n=14;t=np.arange(n)*2*np.pi/n;an_=lambda r:c+r*(np.cos(t)[:,None]*e1+np.sin(t)[:,None]*e2);A_,B_=an_(.185),an_(.160)
for i in range(n): j=(i+1)%n;q=[A_[i],A_[j],B_[j],B_[i]];quad(q,HUESO);quad(q[::-1],HUESO)
quad([c-e1*.165-e2*.018,c-e1*.165+e2*.018,c+e1*.165+e2*.018,c+e1*.165-e2*.018][::-1],HUESO)
# el baúl, adelante: paredes desde el borde de la tapa hasta el piso, con el tanque, la llanta de repuesto y una maleta
bo=[(x,min(float(max(piel('arr',x-.004,z),piel('arr',x-.004,-z))),1.06),z) for x,z in CAPO[1:-3]]+[(float(piel('fre',z,.545))-.008,CAPO_Y,z) for z in(.235,.16,.08,0.)]
bo=np.array(bo);ce=np.array([1.25,0,0]);bo=np.concatenate([bo,bo[-2:0:-1]*[1,1,-1]]);ar_=bo+[0,-.012,0]+(bo-ce)*[1,0,1]/np.linalg.norm((bo-ce)*[1,0,1],axis=1,keepdims=True)*.012
ab_=np.c_[np.clip(bo[:,0],.80,1.74),np.full(len(bo),.50),bo[:,2]*.82]
for i in range(len(bo)): j=(i+1)%len(bo);hacia([ar_[i],ar_[j],ab_[j],ab_[i]],(1.25,.85,0),TELA);hacia([ab_[i],ab_[j],[1.25,.50,0],[1.25,.50,0]],(1.25,.9,0),TELA)
caja(.84,1.14,.50,.80,-.40,.40,GRISM);tubo((.99,.80,.20),(.99,.815,.20),.05,.05,HIERRO,10,tapa=HIERRO);caja(1.19,1.36,.50,.72,-.24,.20,CUERO)
f=np.array([.50,.866,0]);q=np.array([1.585,.60,0]);tubo(q-f*.05,q+f*.05,.25,.25,GOMA,16,tapa=GOMA);tubo(q+f*.05,q+f*.056,.165,.15,GRISM,16,tapa=GRISM);tubo(q+f*.056,q+f*.062,.045,.04,HIERRO,10,tapa=HIERRO)
# el motor, atrás: el hueco, la carcasa del ventilador, el generador con su polea, la polea grande con la banda, el filtro de aire y la bobina
bo=np.array([(-float(max(piel('atr',z,y-.002),piel('atr',-z,y-.002)))+.010,y,z) for z,y in MOTOR[1:-1]]);bo=np.concatenate([bo,bo[-2:0:-1]*[1,1,-1]]);ce=np.array([0,.77,0]);d_=(bo-ce)*[0,1,1];ar_=bo+d_/np.linalg.norm(d_,axis=1,keepdims=True)*.010;ab_=np.c_[np.full(len(bo),-1.24),bo[:,1]*.96+.02,bo[:,2]*.95]
for i in range(len(bo)): j=(i+1)%len(bo);hacia([ar_[i],ar_[j],ab_[j],ab_[i]],(-1.5,.77,0),FON);hacia([ab_[i],ab_[j],[-1.24,.77,0],[-1.24,.77,0]],(-1.7,.77,0),FON)
t=np.r_[np.linspace(0,np.pi,9)];pe=np.array([(.24,.58)]+[(.215*np.cos(a),.745+.19*np.sin(a)) for a in t]+[(-.24,.58)])
for i in range(len(pe)):
    (z0,y0),(z1,y1)=pe[i],pe[(i+1)%len(pe)];hacia([(-1.52,y0,z0),(-1.52,y1,z1),(-1.34,y1,z1),(-1.34,y0,z0)],(-1.45,(y0+y1)/2+(y0+y1-1.45)*9,(z0+z1)*9),HIERRO);hacia([(-1.52,y0,z0),(-1.52,y1,z1),(-1.52,.70,0),(-1.52,.70,0)],(-2,.7,0),HIERRO)
tubo((-1.52,.80,0),(-1.605,.80,0),.062,.062,GRISM,12,tapa=GRISM);tubo((-1.605,.80,0),(-1.630,.80,0),.050,.050,HIERRO,12,tapa=CROMO);tubo((-1.52,.635,0),(-1.655,.635,0),.030,.030,HIERRO,8);tubo((-1.632,.625,0),(-1.655,.625,0),.080,.080,GRISM,14,tapa=GRISM)
for z0 in(1,-1): hacia([(-1.632,.80,z0*.050),(-1.632,.625,z0*.080),(-1.620,.625,z0*.080),(-1.620,.80,z0*.050)],(-1.62,.7,z0*9),GOMA);hacia([(-1.634,.80,z0*.052),(-1.658,.625,z0*.083),(-1.658,.625,z0*.068),(-1.634,.80,z0*.040)],(-9,.7,0),GOMA);caja(-1.62,-1.36,.545,.605,z0*.29-.075,z0*.29+.075,HIERRO)
tubo((-1.49,.80,-.13),(-1.49,.865,-.13),.060,.060,HIERRO,12,tapa=HIERRO);tubo((-1.54,.73,.165),(-1.60,.73,.165),.026,.026,CROMO,8,tapa=HIERRO);tubo((-1.535,.72,-.13),(-1.535,.80,-.13),.018,.018,GRISM,6)
# el canto: el borde cortado de la carrocería y de cada tapa se dobla hacia adentro, para que tengan espesor
from collections import Counter
for k in('body','doorR','doorL','hood','gate'):
    V_=np.unique(np.round(T0[k].reshape(-1,3),6),axis=0,return_inverse=True);F_=V_[1].reshape(-1,3);V_=V_[0];e=np.concatenate([F_[:,[0,1]],F_[:,[1,2]],F_[:,[2,0]]]);cu=Counter(map(tuple,e.tolist()));n0=len(EX)
    if k=='hood':  # solo el contorno: los huequitos sueltos de adentro no llevan canto, y lo que mira hacia abajo no se ve pintado
        ady={}
        for a,b in cu:
            if (b,a) not in cu: ady.setdefault(a,[]).append(b);ady.setdefault(b,[]).append(a)
        orilla=set()
        for s0 in ady:
            if s0 in orilla: continue
            vis,pila={s0},[s0]
            while pila:
                for z_ in ady[pila.pop()]:
                    if z_ not in vis: vis.add(z_);pila.append(z_)
            if len(vis)>len(orilla): orilla=vis
        n_=np.cross(T0[k][:,1]-T0[k][:,0],T0[k][:,2]-T0[k][:,0]);T0[k]=T0[k][n_@[.4,.92,0]>-.1*np.linalg.norm(n_,axis=1)]
    for a,b in cu:
        if (b,a) in cu or (k=='hood' and a not in orilla): continue
        q=V_[[a,b]];m=q.mean(0);en=lambda c,L_:(np.abs(dist(q[:,c]*[1,1] if c==[0,1] else np.abs(q[:,c]),L_))<.012).all()
        if k in('body','doorR','doorL') and abs(m[2])>.42 and en([0,1],LIN): d=np.array([0,0,-np.sign(m[2])*(.06 if k=='body' else .034)])
        elif k=='hood': d=np.array([-.012 if m[0]>1.6 else 0,-.022,0])
        elif k=='gate': d=np.array([.024,0,0])
        else: continue
        quad([q[1],q[0],q[0]+d,q[1]+d],LATA,k)
    print('canto',k,len(EX)-n0)
for x,y in XR:  # el fondo de los guardafangos, por si quedó algún hueco
    for s in(1,-1):
        t=np.arange(12)*2*np.pi/12
        for i in range(1,11): q=[(x+.37*np.cos(a),max(.27,y+.37*np.sin(a)),s*.47) for a in(t[0],t[i],t[i+1])];EX.append((np.array(q if s>0 else q[::-1]),FON,'body'))
# el espejo del chofer, en su puerta, y la antena, adelante a la izquierda
E_=np.array([.600,1.055,-.722]);n_=np.array([-.97,.05,-.22]);n_/=np.linalg.norm(n_);tubo((.628,.935,-.612),(.622,.985,-.690),.0075,.006,CROMO,6,'doorL');tubo((.622,.985,-.690),E_-n_*.012,.006,.006,CROMO,6,'doorL')
tubo(E_-n_*.026,E_-n_*.010,.026,.052,CROMO,14,'doorL');tubo(E_-n_*.0261,E_-n_*.034,.026,.004,CROMO,14,'doorL',tapa=CROMO);tubo(E_-n_*.010,E_,.052,.055,CROMO,14,'doorL',tapa=LUNA)
y=float(piel('arr',.690,-.56));tubo((.690,y-.01,-.56),(.690,y+.018,-.56),.012,.008,CROMO,8,tapa=CROMO);tubo((.690,y+.01,-.56),(.660,1.43,-.575),.0028,.0016,CROMO,3);print('antena desde',y)
# las placas: una lata delgada sobre el parachoques de adelante y otra en la tapa del motor, bajo su luz
def lata(k,q,d): q=np.array(q,float);T0[k]=np.concatenate([T0[k],[q[[0,1,2]],q[[0,2,3]]]]);[quad([q[i],q[(i+1)%4]][::-1]+[q[i]+d,q[(i+1)%4]+d],GRISM,k) for i in range(4)]
w,h=PLACA;xf=float(piel('fre',0,.375))+.004;y=PLACA_Y[0];qf=[(xf,y-h/2,w/2),(xf,y-h/2,-w/2),(xf,y+h/2,-w/2),(xf,y+h/2,w/2)];y=PLACA_Y[1];x0,x1=[float(-piel('atr',0,y+d))-.010 for d in(-h/2,h/2)];qa=[(x0,y-h/2,-w/2),(x0,y-h/2,w/2),(x1,y+h/2,w/2),(x1,y+h/2,-w/2)];print('placas',xf,x0,x1)
lata('body',qf,(-.006,0,0));lata('gate',qa,(.010,0,0));T0['far']=np.concatenate([T0['far'],[np.array(q)[i] for q in(qf,qa) for i in([0,1,2],[0,2,3])]])
# las ruedas, torneadas con el perfil que midió partes.py en las de Tripo (r, z desde el medio de la rueda): la cara va dibujada, el resto es caucho
PF=np.array([(1e-4,.7235),(.030,.7190),(.055,.7118),(.080,.7063),(.104,.7010),(.119,.6925),(.1205,.6860),(.142,.6875),(.150,.6660),(.165,.6655),(.180,.6770),(.193,.6920),(.206,.6942),(.218,.7030),(.231,.7088),(.256,.7113),(.281,.7095),(.300,.7025),(.313,.6830)])-[0,cz]
PA=np.array([(.313,.6830),(RR,.6550),(RR,.6050),(.311,.5720),(.285,.5550),(.215,.5560),(.200,.5900),(1e-4,.5900)])-[0,cz];NR=30
def torno(P_,n):
    d=np.gradient(P_,axis=0);nn=np.c_[-d[:,1],d[:,0]];nn=np.where((nn*[0,1]).sum(1,keepdims=True)*0==0,nn,nn);nn/=np.linalg.norm(nn,axis=1,keepdims=True);t=np.arange(n)*2*np.pi/n;V_=np.stack([P_[:,None,0]*np.cos(t),P_[:,None,0]*np.sin(t),np.repeat(P_[:,1:],n,1)],-1);N_=np.stack([nn[:,None,0]*np.cos(t),nn[:,None,0]*np.sin(t),np.repeat(nn[:,1:],n,1)],-1);r=[]
    for a in range(len(P_)-1):
        for i in range(n):
            j=(i+1)%n
            for q in(((a,i),(a+1,i),(a+1,j)),((a,i),(a+1,j),(a,j))):
                T=np.array([np.r_[V_[x],N_[x],0,0] for x in q]);k=np.cross(T[1,:3]-T[0,:3],T[2,:3]-T[0,:3])
                if np.linalg.norm(k)>1e-7: r.append(T if k@T[:,3:6].sum(0)>0 else T[::-1])
    return np.array(r)
RUEDA=torno(PF*[1,1],NR);RUEDA=RUEDA if RUEDA[...,5].mean()>0 else None;ATRAS=torno(PA,NR)
PZ={k:np.concatenate([T,normales(T),np.zeros(T.shape[:2]+(2,))],-1) for k,T in T0.items()};PZ['wheel']=RUEDA
for k in('gate','far'):  # donde se alisó el nombre en relieve, las normales salen de la malla nueva y no de la original
    T=PZ[k];v=T[...,:3].reshape(-1,3);fn=np.repeat(np.cross(T[:,1,:3]-T[:,0,:3],T[:,2,:3]-T[:,0,:3]),3,0);_,g=np.unique(v.round(5),axis=0,return_inverse=True);g=g.ravel();n=np.zeros((g.max()+1,3));np.add.at(n,g,fn);n=n[g];n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-15
    m=(v[:,0]<-1.4)&(v[:,2]>-.36)&(v[:,2]<.03)&(v[:,1]>.755)&(v[:,1]<.96)&((v[:,1]>.80)|(v[:,2]<-.15));ce=np.repeat(T[...,:3].mean(1),3,0)[::3];a_=fn[::3];w=np.exp(-(((v[m][:,None]-ce[None])**2).sum(-1))/(2*.028**2))*((ce[:,0]<-1.4)&((a_@[-1,.4,0])>0)&~((ce[:,1]<.80)&(np.abs(ce[:,2])<.16)));n=w@a_;q=T.reshape(-1,8);q[m,3:6]=n/np.linalg.norm(n,axis=1,keepdims=True)
# ---- retazos y tamaño de cada uno
CH=[]
for pz,T in PZ.items():
    if pz=='wheel': lab=np.full(len(T),4);g=np.zeros(len(T),int);ar=np.ones(len(T));C=T[...,:3].mean(1)
    else: lab,g,fn,ar=retazos(T[...,:3]);C=T[...,:3].mean(1)
    for q in np.unique(g):
        m=np.nonzero(g==q)[0];l=lab[m[0]];c=(C[m]*ar[m][:,None]).sum(0)/ar[m].sum();a=ar[m].sum();s=1.;az=abs(c[2])
        if pz=='wheel': s=1.35
        elif pz=='far': s=.36 if l in(4,5) else .32 if l!=3 else .05
        elif pz in('doorR','doorL'): s=1.0 if l in(4,5) and az>.45 else .4
        else:
            s=1.
            if l==3: s=.12
            elif l==2: s=.80 if c[0]>.6 or c[0]<-1.2 else .45
            elif l in(0,1) and abs(c[0])<1.5 and c[1]<1.: s=.6
            if pz=='body' and (c[1]<.30 and abs(c[0])<1.7 and az<.60 or c[1]<.22): s=min(s,.10)
            if pz=='body' and min(np.hypot(c[0]-x,c[1]-y) for x,y in XR)<.42 and az<.70 and c[1]<.75: s=min(s,.12)
            if ar[m].sum()>.02 and pz=='gate' and l==1: s=1.25
            if pz=='body' and .82<c[1]<1.42 and az>.35 and ar[m].sum()<.03: s=max(s,.9)  # los filos de las ventanas
        CH.append((pz,m,l,s))
print('retazos',len(CH))
# Se acomodan por su forma (no por su rectángulo) en una rejilla de 4 puntos: caben casi un tercio más grandes.
def acomoda(k,GR=4):
    from scipy.fft import rfft2,irfft2,next_fast_len
    n=TEX//GR;L=[];pos={}
    for i,(pz,m,l,s) in enumerate(CH):
        a,b=PR[l];q=PZ[pz][m][...,:3][...,[a,b]];lo=q.min((0,1));u=(q-lo)*k*s+PAD+.5;w,h=np.ceil(u.max((0,1))+PAD).astype(int);w,h=(w+GR-1)//GR,(h+GR-1)//GR
        if min(w,h)<=3: M=np.ones((h,w),bool)
        else:
            _,xx,yy,_w=raster(u[...,0]/GR*2,u[...,1]/GR*2,.05);f=np.zeros((2*h+4,2*w+4),bool);f[yy.clip(0,2*h+1)+1,xx.clip(0,2*w+1)+1]=1;f=f|np.roll(f,1,0)|np.roll(f,-1,0);f=f|np.roll(f,1,1)|np.roll(f,-1,1);f=f|np.roll(f,1,0)|np.roll(f,-1,0)|np.roll(f,1,1)|np.roll(f,-1,1);M=f[1:2*h+1,1:2*w+1].reshape(h,2,w,2).any((1,3))
        if pz=='wheel' and l==4 and min(w,h)>20: M=binary_fill_holes(M)  # entre los rayos no va nada más: la llanta de lejos usa ese mismo pedazo entero
        L.append((M.sum(),i,M,lo))
    if sum(a for a,*_ in L)>n*n*.93: return None
    L.sort(key=lambda r:(-max(r[2].shape)*(r[0]>60),-r[0]));oc=np.zeros((n,n),bool);oc[:TONOS//GR,:TONOS//GR]=1;fo=None;N2=next_fast_len(2*n)
    for a,i,M,lo in L:
        best=None
        if a<=24 or min(M.shape)<=2:  # los chiquitos, con ventana directa
            for rot in(0,1):
                Q=M.T if rot else M;h,w=Q.shape
                if max(h,w)>n: continue
                S=np.pad(oc.astype(np.int32).cumsum(0).cumsum(1),((1,0),(1,0)));li=(S[h:,w:]-S[:-h,w:]-S[h:,:-w]+S[:-h,:-w])==0
                if li.any(): j=np.argmax(li);y,x=divmod(int(j),li.shape[1]);best=(y,x,rot,Q);break
        else:
            fo=rfft2(oc.astype(np.float32),(n,n),workers=4)
            for rot in(0,1):
                Q=M.T if rot else M;h,w=Q.shape
                if h>n or w>n: continue
                q=np.zeros((n,n),np.float32);q[:h,:w]=Q;cr=irfft2(fo*np.conj(rfft2(q,workers=4)),(n,n),workers=4)[:n-h+1,:n-w+1];li=cr<.5
                if li.any():
                    y,x=np.nonzero(li);j=np.argmin(np.maximum(y+h,x+w)*4+y+x);r=(max(y[j]+h,x[j]+w),y[j],x[j],rot,Q)
                    if best is None or r[0]<best[0]: best=r
            if best: best=best[1:]
        if best is None: return None
        y,x,rot,Q=best;oc[y:y+Q.shape[0],x:x+Q.shape[1]]|=Q;pos[i]=(int(x)*GR,int(y)*GR,rot,lo)
    return pos
TONO={FON:(.0045,.0045,.0050,.05),ASI:(.030,.030,.032,.08),TAB:(.018,.018,.019,.15),GOMA:(.0085,.0085,.009,.10),HUESO:(.56,.52,.42,.35),CROMO:(.60,.61,.62,.90),GRISM:(.13,.132,.136,.35),HIERRO:(.030,.030,.032,.45),CUERO:(.085,.040,.022,.15),TELA:(.012,.012,.013,.03),LUNA:(.22,.26,.30,1.0),LATA:(.42,.42,.42,.5,1)};TONOS=16*len(TONO)
for K in ([float(os.environ['KP'])] if 'KP' in os.environ else (620,590,560,540,520,500,480,460,440,420,400,380,360,340,320,300,280)):
    POS=acomoda(K)
    if POS: break
print('puntos por metro',round(K),flush=True)
# ---- color del original: esquinas y centros de sus triángulos
tex=np.asarray(Image.open(WD+'/tex0.png').convert('RGB'));lin=lambda a:np.power(np.asarray(a,np.float32)/255,2.2)
QN=on[OF].mean(1);QN/=np.linalg.norm(QN,axis=1,keepdims=True)+1e-9;ARB=cKDTree(np.c_[OP[OF].mean(1),QN*.02].astype(np.float32),balanced_tree=False,compact_nodes=False)
def copia(p,n):  # el color del punto más cercano del modelo original, leído en su propio dibujo (no solo en las esquinas de sus triángulos)
    f=ARB.query(np.c_[p,n*.02],k=8,workers=-1,eps=.1)[1];T=OP[OF[f]];a=T[:,:,0];e1=T[:,:,1]-a;e2=T[:,:,2]-a;q=p[:,None]-a;d11=(e1*e1).sum(-1);d12=(e1*e2).sum(-1);d22=(e2*e2).sum(-1);q1=(q*e1).sum(-1);q2=(q*e2).sum(-1);D_=d11*d22-d12*d12+1e-18
    w1=(d22*q1-d12*q2)/D_;w2=(d11*q2-d12*q1)/D_;w=np.clip(np.stack([1-w1-w2,w1,w2],-1),0,None);w/=w.sum(-1,keepdims=True);r=((np.einsum('ijk,ijkl->ijl',w,T)-p[:,None])**2).sum(-1)+((QN[f]*n[:,None]).sum(-1)<.3)*1e-3
    k=r.argmin(1);i=np.arange(len(p));uv=np.einsum('ik,ikl->il',w[i,k],OUV[OF[f[i,k]]]);H,W_=tex.shape[:2];x=(uv[:,0]*W_-.5).clip(0,W_-1.001);y=(uv[:,1]*H-.5).clip(0,H-1.001);X,Y=x.astype(int),y.astype(int);x=(x-X)[:,None];y=(y-Y)[:,None]
    return ((tex[Y,X]*(1-x)+tex[Y,X+1]*x)*(1-y)+(tex[Y+1,X]*(1-x)+tex[Y+1,X+1]*x)*y).astype(np.float32)
BUF=np.zeros((TEX,TEX,5),np.float32);LL=np.zeros((TEX,TEX),bool);J=[]
for i,(pz,mm,l,s) in enumerate(CH):
    a,b=PR[l];T=PZ[pz][mm];x,y,rot,lo=POS[i];uv=(T[...,[a,b]]-lo)*K*s+PAD+.5
    if rot: uv=uv[...,::-1]
    uv=uv+[x,y];T[...,6:8]=uv/TEX;PZ[pz][mm]=T;t,xx,yy,w=raster(uv[...,0],uv[...,1],.08);ok=(xx>=0)&(yy>=0)&(xx<TEX)&(yy<TEX);t,xx,yy,w=t[ok],xx[ok],yy[ok],w[ok]
    p=np.einsum('ij,ijk->ik',w,T[t][...,:6]);p[:,3:]/=np.linalg.norm(p[:,3:],axis=1,keepdims=True)+1e-9
    if pz=='wheel': p[:,:3]+=[XR[0][0],XR[0][1],cz]
    J.append((yy,xx,p,np.full(len(p),{'body':0,'doorR':1,'doorL':1,'hood':1,'gate':1,'wheel':2,'far':3}[pz]),np.full(len(p),K*s)))
yy,xx,p,pi,den=(np.concatenate([j[i] for j in J]) for i in range(5));print('puntos',len(p))

from concurrent.futures import ThreadPoolExecutor
with ThreadPoolExecutor(4) as e: sr=np.concatenate(list(e.map(lambda a:copia(p[a:a+200000,:3],p[a:a+200000,3:]),range(0,len(p),200000))))
c=lin(sr);np.savez(OUT+'/puntos.npz',p=p.astype(np.float32),s=sr,pi=pi)
if CRUDO: g=np.full(len(p),.5)
else: c,g=PI.pinta(p,sr,pi)
if not CRUDO:
    X,Y,Z,NX,NY,NZ=p.T
    for v,cx,cy,w,h,im,xm in todos():
        LK=im.shape[1]/w;s=1 if v=='frente' else -1;m=(X*s>xm)&(NX*s>.30);u=(cx-Z)*s;d=cy-Y
        m=m&(np.abs(u)<w/2)&(np.abs(d)<h/2)&(pi!=2)
        for lejos in(False,True):  # cada densidad con su copia ya achicada, para que no salten puntos
            k=np.nonzero(m&((pi==3)==lejos))[0]
            if not len(k): continue
            f=max(1.,LK/np.median(den[k])/1.25);n=(max(2,round(im.shape[1]/f)),max(2,round(im.shape[0]/f)));pre=im.copy();pre[...,:3]=lin(pre[...,:3]*255)*pre[...,3:]
            a=np.stack([np.asarray(Image.fromarray(pre[...,q]).resize(n,Image.BOX)) for q in range(4)],-1);x_=((u[k]/w+.5)*n[0]-.5).clip(0,n[0]-1.001);y_=((d[k]/h+.5)*n[1]-.5).clip(0,n[1]-1.001);j,i=x_.astype(int),y_.astype(int);fx,fy=(x_-j)[:,None],(y_-i)[:,None]
            q=(a[i,j]*(1-fx)+a[i,j+1]*fx)*(1-fy)+(a[i+1,j]*(1-fx)+a[i+1,j+1]*fx)*fy;c[k]=c[k]*(1-q[:,3:])+q[:,:3];g[k]=g[k]*(1-q[:,3])+.55*q[:,3];PI.MASC['m'][k]*=1-q[:,3]
# dos retazos pueden caer en el mismo punto del dibujo (las tiritas finas se cuelan): manda el más grande
n=np.array([len(j[0]) for j in J]);o=np.argsort(np.repeat(n,n),kind='stable');yy,xx,c,g=yy[o],xx[o],c[o],g[o];mk=PI.MASC['m'][o] if not CRUDO else np.zeros(len(o))
BUF[yy,xx]=np.c_[c,g,mk];LL[yy,xx]=True;print('imagen usada %.0f %%'%(LL.mean()*100))
for i,(k,v) in enumerate(TONO.items()): BUF[:14,i*16:i*16+16]=(v+(0,))[:5];LL[:14,i*16:i*16+16]=True
ok=LL.copy()
for _ in range(24):
    if ok.all(): break
    s=np.zeros_like(BUF);n=np.zeros(ok.shape,np.float32)
    for dy,dx in((0,1),(0,-1),(1,0),(-1,0)): o=np.roll(ok,(dy,dx),(0,1));s+=np.roll(BUF,(dy,dx),(0,1))*o[...,None];n+=o
    nw=~ok&(n>0);BUF[nw]=s[nw]/n[nw][:,None];ok|=nw
# la máscara va a la mitad: donde se mezcla (el filo de franjas y letras) el dibujo se corrige para que no salga un borde claro. Con un gris
# (fa) y no con el azul de fábrica: si no, en los carros blancos y plateados queda un hilo celeste en cada borde
q=np.round(np.clip(BUF[...,4].reshape(TEX//2,2,TEX//2,2).mean((1,3)),0,1)*15)/15;q=np.asarray(Image.fromarray(q.astype(np.float32)).resize((TEX,TEX),Image.BILINEAR))[...,None];fa=.12
k=(q>.01)&(q<.99) if not CRUDO else q>9;BUF[...,:3]=np.where(k,np.clip(BUF[...,:3]*(1-BUF[...,4:]+BUF[...,4:]*fa)/(1-q+q*fa),0,1),BUF[...,:3])
c1=np.clip(np.power(np.clip(BUF[...,:3],0,1),1/2.2)*255+.5,0,255).astype(np.uint8);gl=BUF[...,3].reshape(TEX//2,2,TEX//2,2).mean((1,3));m1=np.zeros((TEX//2,TEX//2,3),np.uint8);q=BUF[...,4].reshape(TEX//2,2,TEX//2,2).mean((1,3));m1[...,0]=np.round(np.clip(q,0,1)*15)*17;m1[...,1]=np.round(np.clip(gl,0,1)*15)*17
Image.fromarray(c1).save(OUT+'/'+ID+'.png');Image.fromarray(c1).save(OUT+'/'+ID+'.webp',quality=82,method=6);Image.fromarray(m1).save(OUT+'/'+ID+'-m.webp',lossless=True,quality=100,method=6)
# ---- lo agregado a mano, con su tono; y las tapas que alumbran
def suma(k,ts,tono=None,uv=None):
    T=np.array(ts,float);n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);k_=np.linalg.norm(n,axis=1)>1e-9;T,n=T[k_],n[k_];n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-15;x=np.zeros(T.shape[:2]+(8,));x[...,:3]=T;x[...,3:6]=n[:,None]
    x[...,6:8]=[(16*list(TONO).index(tono)+8)/TEX,7/TEX];PZ[k]=np.concatenate([PZ[k],x])
# lo suelto de las puertas (pedacitos del marco del techo) se queda en la carrocería: no se va con la puerta al abrirla
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
for k in('doorR','doorL'):
    D_=PZ[k];_,q=np.unique(D_[...,:3].reshape(-1,3).round(4),axis=0,return_inverse=True);q=q.reshape(-1,3);e=np.concatenate([q[:,:2],q[:,1:]]);l=connected_components(coo_matrix((np.ones(len(e)),e.T),(q.max()+1,)*2))[1][q[:,0]];g=l==np.bincount(l).argmax()
    PZ['body']=np.concatenate([PZ['body'],D_[~g]]);PZ[k]=D_[g]
for t in TONO:
    for k in('body','doorR','doorL','hood','gate'):
        q=[a for a,b,d in EX if b==t and d==k]
        if q: suma(k,q,t)
_x=np.array(ATRAS);_x[...,6:8]=[(16*list(TONO).index(GOMA)+8)/TEX,7/TEX];CARA=PZ['wheel'];PZ['wheel']=np.concatenate([CARA,_x])
B=PZ['body']
if not CRUDO:
    for k in('head','tail'): PZ[k]=PI.lente(B,k)
# de lejos, llantas sencillas con la misma cara (el aro sale del mismo dibujo que las de cerca)
q=CARA.reshape(-1,8);X=np.linalg.lstsq(np.c_[q[:,:2],np.ones(len(q))],q[:,6:],rcond=None)[0];lej=[]
PL=np.array([(1e-4,.7180),(.119,.6940),(.150,.6700),(.206,.6950),(.250,.7113),(.300,.7025),(RR,.6550),(RR,.5650),(1e-4,.5650)])-[0,cz]
for T in torno(PL,16):
    m=T[:,:3].mean(0);T[:,6:8]=np.c_[T[:,:2],np.ones(3)]@X if np.hypot(*T[:,:2].T).max()<.312 and m[2]>0 else np.array([.290,0,1])@X;lej.append(T)
lej=np.array(lej);L_=[PZ['far']]
for x,y in XR:
    for s in(1,-1): q=lej.copy();q[...,:3]*=[s,1,s];q[...,3:6]*=[s,1,s];q[...,:3]+=[x,y,s*cz];L_.append(q)
PZ['far']=np.concatenate(L_)
o={k:np.asarray(v,np.float32) for k,v in PZ.items()};np.savez(OUT+'/piezas.npz',**o);print({k:len(v) for k,v in o.items()})
R_=lambda v:[round(float(a),4) for a in v];todo=np.concatenate([D[k+'V'] for k in('body','doorL','doorR')])
H=float(todo[:,1].max());L=float(np.ptp(todo[:,0]));w=float(np.ptp(todo[:,2]));print('medidas',L,w,H)
json.dump(dict(aro=1,L=round(L,3),W=round(w,3),H=round(H,3),tex=1,wheel=dict(r=RR,pos=[R_((XR[i][0],XR[i][1],s*cz)) for i in(0,1) for s in(1,-1)]),doors=[dict(side=s,hinge=R_((LIN[:,0].max(),.6,s*.635))) for s in(1,-1)],
    panels=[dict(id='hood',part='hood',hinge=[.735,1.052,0],axis='z',open=1.0,out=[.40,.92,0],nombre='baúl'),dict(id='gate',part='gate',hinge=[-1.500,1.0,0],axis='z',open=-1.05,out=[-.85,.52,0],nombre='motor')]),open(OUT+'/meta.json','w'),ensure_ascii=False)
def junta(q,c=np.cos(np.radians(28))):  # en un mismo punto, las normales que casi coinciden quedan en una sola: menos vértices
    _,g=np.unique(np.c_[np.round(q[:,:3]*2e4),np.round(q[:,6:]*2**14)],axis=0,return_inverse=True);g=g.ravel();o=np.argsort(g,kind='stable');N=q[:,3:6].copy()
    for t in np.split(o,np.flatnonzero(np.diff(g[o]))+1):
        rest=list(t)
        while rest:
            m=N[rest[0]].copy();k=[i for i in rest if N[i]@m>c] or rest[:1];m=N[k].sum(0);q[k,3:6]=m/(np.linalg.norm(m)+1e-12);rest=[i for i in rest if i not in k]
    return q
part={}
for k,v in o.items():
    q=junta(v.reshape(-1,8).astype(float));r=np.c_[np.round(q[:,:3]*1e5),np.round(q[:,3:6]*40),np.round(q[:,6:]*2**14)];_,i,inv=np.unique(r,axis=0,return_index=True,return_inverse=True);q=q[i];part[k]=dict(P=q[:,:3].round(5).tolist(),N=q[:,3:6].round(4).tolist(),U=q[:,6:].round(6).tolist(),F=inv.ravel().reshape(-1,3).tolist())
json.dump(part,open(OUT+'/partes.json','w'))
