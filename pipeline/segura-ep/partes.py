# 1) Separa el modelo en piezas (carrocería, puertas de adelante, una rueda, barra de luces) y las aligera.
# uso: W=<dir con m.npz> python3 partes.py <programa aligera> <salida.npz>
import sys,subprocess,tempfile,os,struct,numpy as np
from base import P,F
from concurrent.futures import ThreadPoolExecutor
AL,OUT=sys.argv[1:3]
_,u,inv=np.unique(np.round(P*5e5).astype(np.int64),axis=0,return_index=True,return_inverse=True);V=P[u];G=inv.ravel()[F]
G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]
C=V[G].mean(1);az=np.abs(C[:,2])
# ---- ruedas: centro (x,y) y radio, medidos en el corte
XR=((1.686,.392),(-1.4285,.392));RR=.392
rue=np.zeros(len(G),int)
for i,(x,y) in enumerate(XR): m=(np.hypot(C[:,0]-x,C[:,1]-y)<RR+.005)&(az>.600)&(az<.96);rue[m]=1+i*2+(C[m,2]<0)
barra=(C[:,1]>1.840)&(C[:,0]>-.25)&(C[:,0]<.45)
# ---- puerta: su línea en la vista izquierda (px de una imagen de 800 px por metro)
LIN=np.array([(345,570),(400,530),(470,462),(560,382),(640,325),(720,280),(800,250),(900,228),(1000,219),(1120,216),(1253,214),(1257,350),(1265,500),(1272,700),(1281,900),(1290,1100),(1298,1219),(403,1221),(395,1150),(375,1060),(355,930),(343,800),(340,690)],float)
LIN=np.stack([.35-(LIN[:,0]-1000)/800,1.1+(750-LIN[:,1])/800],1)
def dist(p):  # distancia con signo a la línea (adentro > 0)
    d=np.full(len(p),9.);ins=np.zeros(len(p),bool);n=len(LIN)
    for i in range(n):
        a,b=LIN[i],LIN[(i+1)%n];e=b-a;t=np.clip(((p-a)@e)/(e@e),0,1);d=np.minimum(d,np.hypot(*(p-a-t[:,None]*e).T));ins^=((a[1]>p[:,1])!=(b[1]>p[:,1]))&(p[:,0]<e[0]*(p[:,1]-a[1])/(e[1]+1e-15)+a[0])
    return np.where(ins,d,-d)
# la piel del lado izquierdo (sin espejo ni tubo de aire) dice hasta dónde sale la puerta en cada punto
kx=lambda p:((p[:,0]+3)/.01).astype(int)*400+(p[:,1]/.01).astype(int).clip(0,399)
esp=lambda c,a:(c[:,0]>.80)&(c[:,0]<1.12)&(c[:,1]>1.10)&(c[:,1]<1.50)&(a>.915)
iz=(C[:,2]<0)&(rue==0)&~esp(C,az);PIEL=np.zeros(400*620);np.maximum.at(PIEL,kx(C[iz]),az[iz])
from scipy.ndimage import maximum_filter
PIEL=maximum_filter(PIEL.reshape(620,400),5).ravel()
de=(C[:,2]>0)&(rue==0)&(C[:,0]>.2)&(C[:,0]<.8)&(C[:,1]>.6)&(C[:,1]<1.6)&(az>.5);print('derecha menos izquierda',np.percentile(az[de]-PIEL[kx(C[de])],[1,25,50,75,95,99]).round(4))
zona=(rue==0)&(az>.50)&(C[:,0]>-.1)&(C[:,0]<1.3)&(C[:,1]>.40)&(C[:,1]<1.85)
e1=V[G[:,1]]-V[G[:,0]];e2=V[G[:,2]]-V[G[:,0]];FN=np.cross(e1,e2);FN/=np.linalg.norm(FN,axis=1,keepdims=True)+1e-15
es_p=zona&((az<PIEL[kx(C)]+.03)|esp(C,az))&(FN[:,2]*np.sign(C[:,2])>-.95)
pz=np.zeros(len(G),int) # 0 carrocería, 1 puerta der, 2 puerta izq
vs=np.unique(G[es_p]);DV=np.full(len(V),-9.);DV[vs]=dist(V[vs][:,:2])
corre=np.abs(DV)<1e-5;DV[corre]=1e-5
gi=np.nonzero(es_p)[0];sg=(DV[G[gi]]>0).sum(1);lado=1+(C[gi,2]<0)
e_=esp(C[gi],az[gi]);pz[gi[(sg==3)|e_]]=lado[(sg==3)|e_]
cr=gi[(sg>0)&(sg<3)&~e_];nV=[];nG=[];nP=[];base=len(V);memo={}
def punto(a,b):
    k=(min(a,b),max(a,b))
    if k not in memo: t=DV[k[0]]/(DV[k[0]]-DV[k[1]]);memo[k]=base+len(nV);nV.append(V[k[0]]+(V[k[1]]-V[k[0]])*t)
    return memo[k]
for f in cr:
    t=list(G[f]);s=[DV[i]>0 for i in t];k=next(i for i in range(3) if s[i]!=s[(i+1)%3] and s[i]!=s[(i+2)%3]);a,b,c=t[k],t[(k+1)%3],t[(k+2)%3];p,q=punto(a,b),punto(a,c);l=1+(C[f,2]<0)
    nG+=[(a,p,q),(p,b,c),(p,c,q)];nP+=[l if s[k] else 0]+[0 if s[k] else l]*2
q=np.ones(len(G),bool);q[cr]=0
V=np.concatenate([V,np.array(nV)]);G=np.concatenate([G[q],np.array(nG)]);pz=np.concatenate([pz[q],nP]);rue=np.concatenate([rue[q],np.zeros(len(nG),int)]);barra=np.concatenate([barra[q],np.zeros(len(nG),bool)])
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
def comp(v,g): e=np.concatenate([g[:,:2],g[:,1:]]);return connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(v),)*2),False)[1][g[:,0]]
def compacta(v,g): q,i=np.unique(g,return_inverse=True);return v[q],i.reshape(-1,3)
# pedacitos sueltos de la carrocería que quedaron dentro de la puerta se van con ella (y al revés)
b=np.nonzero((pz==0)&(rue==0))[0];l=comp(V,G[b]);n=np.bincount(l);c=V[G[b]].mean(1);D_=dist(c[:,:2]);mal=np.bincount(l,D_>-.004)/np.maximum(n,1);m=(mal[l]>.9)&(n[l]<60000)&(np.abs(c[:,2])>.5)&((np.abs(c[:,2])<PIEL[kx(c)]+.05)|esp(c,np.abs(c[:,2])));pz[b[m]]=1+(c[m,2]<0);print('pedacitos a la puerta',m.sum())
def pesos(v):
    w=np.ones(len(v));a=np.abs(v[:,2]);w[(v[:,1]<.42)&(a<.80)]=.05;w[(v[:,1]<.62)&(a<.60)&(v[:,0]>-2.2)&(v[:,0]<2.1)]=.05
    for x,y in XR: w[(np.hypot(v[:,0]-x,v[:,1]-y)<.50)&(a<.86)]=.08
    w[(v[:,0]>2.05)|(v[:,0]<-2.52)]=2.2;w[(v[:,1]>1.32)&(v[:,0]<-1.10)]=3.5  # trompa, cola, tubos
    w[(v[:,0]>-2.48)&(v[:,0]<-1.09)&(a<.675)&(v[:,1]>.88)&(v[:,1]<1.2)]=.35
    return w
def aligera(k,g,n,w=None,quita=0):
    v,g=compacta(V,g)
    if quita: l=comp(v,g);ar=np.linalg.norm(np.cross(v[g[:,1]]-v[g[:,0]],v[g[:,2]]-v[g[:,0]]),axis=1)/2;s=np.bincount(l,ar);g=g[s[l]>quita];v,g=compacta(v,g)
    w=pesos(v) if w is None else np.full(len(v),float(w))
    with tempfile.TemporaryDirectory() as t:
        with open(t+'/a','wb') as f: f.write(struct.pack('<ii',len(v),len(g)));f.write(v.astype('<f8').tobytes());f.write(w.astype('<f8').tobytes());f.write(g.astype('<i4').tobytes())
        r=subprocess.run([AL,t+'/a',t+'/b',str(n)],capture_output=True,text=True,check=True).stdout;b=open(t+'/b','rb').read()
    a,c=struct.unpack('<ii',b[:8]);print(k,r.strip(),flush=True);return k,np.frombuffer(b,'<f8',a*3,8).reshape(-1,3),np.frombuffer(b,'<i4',c*3,8+a*24).reshape(-1,3)
R0=G[rue==1];cz=.79
J=[('body',G[(rue==0)&(pz==0)],int(os.environ.get('TB',16000)),None,.0006),('doorR',G[pz==1],1100,1),('doorL',G[pz==2],1100,1),('wheel',R0,1300,1,.0004),('far',G[rue==0],4000,None,.006)]
with ThreadPoolExecutor(4) as e: res=list(e.map(lambda j:aligera(*j),J))
o={}
for k,v,g in res:
    if k=='wheel': v=v-[XR[0][0],XR[0][1],cz]
    o[k+'V']=v;o[k+'F']=g;print(k,len(g),v.min(0).round(3),v.max(0).round(3))
np.savez(OUT,XR=np.array(XR),RR=RR,cz=cz,LIN=LIN,**o)
