# 1) Separa el modelo en piezas (carrocería, puertas y una rueda) y las aligera.
# uso: W=<dir con m.npz> python3 partes.py <programa aligera> <salida.npz>
import sys,subprocess,tempfile,os,struct,numpy as np
from base import P,F
from medidas import LIN,XR,RR,CZ,dist as _dist
from concurrent.futures import ThreadPoolExecutor
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
AL,OUT=sys.argv[1:3]
_,u,inv=np.unique(np.round(P*5e5).astype(np.int64),axis=0,return_index=True,return_inverse=True);V=P[u];G=inv.ravel()[F]
G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]
# lo que se alisa: el nombre, que venía en relieve y chueco; se escribe en el dibujo
def alisa(que,m,a,b,al,u0,u1,w0,w1,tol,orla=.012,saca=None):  # m: zona; a, b: ejes de la zona; al: eje que se corrige; rectángulo que se alisa
    s=np.sign(V[m][:,al].mean());u,w,h=V[:,a],V[:,b],V[:,al];f=lambda q:np.c_[np.ones(len(q)),q[:,a],q[:,b],q[:,a]**2,q[:,b]**2,q[:,a]*q[:,b],q[:,a]**3,q[:,b]**3,q[:,a]**2*q[:,b],q[:,a]*q[:,b]**2,q[:,b]**4,q[:,a]**4]
    c0,c1=(u0+u1)/2,(w0+w1)/2;esc=V.copy();esc[:,a]-=c0;esc[:,b]-=c1;k=m&~(saca if saca is not None else np.zeros(len(V),bool))
    for _ in range(8): x=np.linalg.lstsq(f(esc[k]),h[k],rcond=None)[0];r=h-f(esc)@x;k=k&(np.abs(r)<max(tol/8,2.5*np.median(np.abs(r[k]))))
    b_=m&(np.abs(r)<tol)&(u>u0)&(u<u1)&(w>w0)&(w<w1);q=np.clip(np.minimum(np.minimum(u-u0,u1-u),np.minimum(w-w0,w1-w))/orla,0,1);print(que,b_.sum(),r[b_].min().round(4),r[b_].max().round(4));V[b_,al]-=(r*q)[b_]
Vx,Vy,Vz=V.T
alisa('BYD adelante',(Vx>2.02)&(np.abs(Vz)<.19)&(Vy>.815)&(Vy<.888),2,1,0,-.145,.145,.822,.876,.02,.008)
alisa('BYD atrás',(Vx<-2.0)&(np.abs(Vz)<.19)&(Vy>.935)&(Vy<1.025),2,1,0,-.145,.145,.952,1.012,.02,.008)
# Tripo deja unos pocos triángulos al revés: en el juego serían agujeros. Se reconocen porque recorren el borde en el mismo sentido que sus vecinos
for _ in range(3):
    e=(G[:,[0,1,2]].astype(np.int64)*len(V)+G[:,[1,2,0]]);r=G[:,[1,2,0]].astype(np.int64)*len(V)+G[:,[0,1,2]];u_,n_=np.unique(e,return_counts=True)
    ig=n_[np.searchsorted(u_,e)]>1;bien=u_[np.searchsorted(u_,r).clip(0,len(u_)-1)]==r;m=((ig&~bien).sum(1)>=2)|((ig&~bien).sum(1)>=1)&(bien.sum(1)==0);print('al revés',m.sum());G[m]=G[m][:,::-1]
def comp(v,g): e=np.concatenate([g[:,:2],g[:,1:]]);return connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(v),)*2),False)[1][g[:,0]]
def compacta(v,g): q,i=np.unique(g,return_inverse=True);return v[q],i.reshape(-1,3)
C=V[G].mean(1);az=np.abs(C[:,2]);FN=np.cross(V[G[:,1]]-V[G[:,0]],V[G[:,2]]-V[G[:,0]]);FN/=np.linalg.norm(FN,axis=1,keepdims=True)+1e-15;ns=FN[:,2]*np.sign(C[:,2])
rue=np.zeros(len(G),int)
for i,(x,y) in enumerate(XR): m=(np.hypot(C[:,0]-x,C[:,1]-y)<RR+.010)&(az>.645)&(az<.905);rue[m]=1+i*2+(C[m,2]<0)
# lo de adentro de la llanta (disco, mordaza y eje) no va: gira con ella; atlas.py le pone un disco liso
ra=np.min([np.hypot(C[:,0]-x,C[:,1]-y) for x,y in XR],0);fuera=(rue>0)&(ra<.215)&(az<.79);G,C,az,ns,rue=[q[~fuera] for q in(G,C,az,ns,rue)]
for i,(x,y) in enumerate(XR):  # la goma, redonda (por arriba venía pegada al guardafango)
    q=np.unique(G[(rue==1+i*2)|(rue==2+i*2)]);d=V[q,:2]-[x,y];n=np.hypot(*d.T);V[q,:2]=[x,y]+d*np.minimum(1,RR/n)[:,None]
dist=lambda p:_dist(p,LIN);es_p=(rue==0)&(az>.50)&(C[:,0]>-.38)&(C[:,0]<.86)&(C[:,1]>.225)&(C[:,1]<1.565)
pz=np.zeros(len(G),int) # 0 carrocería, 1 puerta der, 2 puerta izq
vs=np.unique(G[es_p]);DV=np.full(len(V),-9.);DV[vs]=dist(V[vs][:,:2]);q=vs[(np.abs(V[vs][:,2])>.79)&(V[vs][:,1]>1.10)&(V[vs][:,0]>.42)];DV[q]=np.maximum(DV[q],.01)  # el espejo entero va con la puerta
DV[np.abs(DV)<1e-5]=1e-5
gi=np.nonzero(es_p)[0];sg=(DV[G[gi]]>0).sum(1);lado=1+(C[gi,2]<0);pz[gi[sg==3]]=lado[sg==3]
cr=gi[(sg>0)&(sg<3)];nV=[];nG=[];nP=[];base=len(V);memo={}
def punto(a,b):
    k=(min(a,b),max(a,b))
    if k not in memo: t=DV[k[0]]/(DV[k[0]]-DV[k[1]]);memo[k]=base+len(nV);nV.append(V[k[0]]+(V[k[1]]-V[k[0]])*t)
    return memo[k]
for f in cr:
    t=list(G[f]);s=[DV[i]>0 for i in t];k=next(i for i in range(3) if s[i]!=s[(i+1)%3] and s[i]!=s[(i+2)%3]);a,b,c=t[k],t[(k+1)%3],t[(k+2)%3];p,q=punto(a,b),punto(a,c);l=1+(C[f,2]<0)
    nG+=[(a,p,q),(p,b,c),(p,c,q)];nP+=[l if s[k] else 0]+[0 if s[k] else l]*2
q=np.ones(len(G),bool);q[cr]=0
V=np.concatenate([V,np.array(nV)]);G=np.concatenate([G[q],np.array(nG)]);pz=np.concatenate([pz[q],nP]);rue=np.concatenate([rue[q],np.zeros(len(nG),int)])
# pedacitos sueltos de la carrocería que quedaron dentro de la puerta se van con ella, si están en la piel
b=np.nonzero((pz==0)&(rue==0))[0];l=comp(V,G[b]);n=np.bincount(l);c=V[G[b]].mean(1);D_=dist(c[:,:2]);mal=np.bincount(l,(D_>-.004)&(np.abs(c[:,2])>.53))/np.maximum(n,1);m=(mal[l]>.9)&(n[l]<20000);pz[b[m]]=1+(c[m,2]<0);print('pedacitos a la puerta',m.sum())
C=V[G].mean(1);az=np.abs(C[:,2])
def pesos(v):
    w=np.ones(len(v));a=np.abs(v[:,2]);x,y=v[:,0],v[:,1]
    w[(y<.24)&(a<.80)]=.04;w[(y<.50)&(a<.60)&(x>-1.90)&(x<1.90)]=.04                   # bajos
    for X,Y in XR: w[(np.hypot(x-X,y-Y)<.43)&(a<.835)&(y<.80)]=.06                    # guardafangos por dentro
    w[(x>1.60)|(x<-1.70)]=1.7;w[(a>.915)&(y>1.05)]=1.5                                  # trompa, cola y espejos
    w[(x>1.55)&(a>.35)&(y>.77)&(y<.99)]=2.2;w[(x>2.0)&(a<.62)&(y>.30)&(y<.56)]=.9        # faros; la toma de abajo va en el dibujo
    w[(x>-1.40)&(x<-1.20)&(a<.09)&(y>1.59)]=2;w[(a>.40)&(a<.60)&(y>1.555)]=2             # la aleta y los rieles del techo
    return w
def aligera(k,g,n,w=None,quita=0):
    v,g=compacta(V,g)
    if quita: l=comp(v,g);ar=np.linalg.norm(np.cross(v[g[:,1]]-v[g[:,0]],v[g[:,2]]-v[g[:,0]]),axis=1)/2;s=np.bincount(l,ar);g=g[s[l]>quita];v,g=compacta(v,g)
    w=pesos(v) if w is None else np.full(len(v),float(w))
    with tempfile.TemporaryDirectory() as t:
        with open(t+'/a','wb') as f: f.write(struct.pack('<ii',len(v),len(g)));f.write(v.astype('<f8').tobytes());f.write(w.astype('<f8').tobytes());f.write(g.astype('<i4').tobytes())
        r=subprocess.run([AL,t+'/a',t+'/b',str(n)],capture_output=True,text=True,check=True).stdout;b=open(t+'/b','rb').read()
    a,c=struct.unpack('<ii',b[:8]);print(k,r.strip(),flush=True);return k,np.frombuffer(b,'<f8',a*3,8).reshape(-1,3),np.frombuffer(b,'<i4',c*3,8+a*24).reshape(-1,3)
J=[('body',G[(rue==0)&(pz==0)],int(os.environ.get('TB',13000)),None,.0005),('doorR',G[pz==1],1000,1),('doorL',G[pz==2],1000,1),('wheel',G[rue==1],1250,1,.0004),('far',G[rue==0],3800,None,.004)]
with ThreadPoolExecutor(4) as e: res=list(e.map(lambda j:aligera(*j),J))
o={}
for k,v,g in res:
    if k=='wheel': v=v-[XR[0][0],XR[0][1],CZ]
    o[k+'V']=v;o[k+'F']=g;print(k,len(g),v.min(0).round(3),v.max(0).round(3))
np.savez(OUT,XR=np.array(XR),RR=RR,cz=CZ,LIN=LIN,**o)
