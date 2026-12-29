# 1) Separa el modelo de Tripo en carrocería y dirección (horquilla, guardabarros de adelante, timón, cubrepuños y espejos), le quita las
# ruedas (se hacen a mano en ruedas.py, livianas y redondas) y aligera todo.
# uso: W=<dir con m.npz> python3 partes.py <programa ../policia-3d/aligera> <salida.npz>
import sys,subprocess,tempfile,os,struct,numpy as np
from base import P,F
from concurrent.futures import ThreadPoolExecutor
AL,OUT=sys.argv[1:3]
DEL=(.77,.322,.325);TRA=(-.703,.328,.328);EJE=np.array([-.41,.912,0]);EJE/=np.linalg.norm(EJE);PIV=np.array([.385,1.12,0])
_,u,inv=np.unique(np.round(P*5e5).astype(np.int64),axis=0,return_index=True,return_inverse=True);V=P[u];G=inv.ravel()[F]
G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]
for _ in range(3):  # triángulos que Tripo dejó al revés: recorren el borde en el mismo sentido que sus vecinos
    e=(G[:,[0,1,2]].astype(np.int64)*len(V)+G[:,[1,2,0]]);r=G[:,[1,2,0]].astype(np.int64)*len(V)+G[:,[0,1,2]];u_,n_=np.unique(e,return_counts=True)
    ig=n_[np.searchsorted(u_,e)]>1;bien=u_[np.searchsorted(u_,r).clip(0,len(u_)-1)]==r;m=((ig&~bien).sum(1)>=2)|((ig&~bien).sum(1)>=1)&(bien.sum(1)==0);print('al revés',m.sum());G[m]=G[m][:,::-1]
C=V[G].mean(1);X,Y,Z=C.T;A=np.abs(Z)
r1=np.hypot(X-DEL[0],Y-DEL[1]);r2=np.hypot(X-TRA[0],Y-TRA[1])
rue=(r1<.329)&(A<.079)|(r2<.337)&(A<.0885)|(r2<.36)&(A<.075)&(X<-.74)&(Y<.62)|(r2<.108)&(A<.12)&(Z<0)|(r2<.137)&(Z>0)&(Z<.101)|(r2<.05)&(A<.12)
t=X*EJE[0]+Y*EJE[1]
abajo=(t<.600)&(A<.165)&(X>np.interp(Y,[.4,.55,.78,1],[.42,.43,.485,.49]))&((Y<.83)|(X<.578)&(A<.155))&~((A<.075)&(Y>.866))
arriba=(t>.842)&(X<.48)&(X>.15)&(Y>1.14)|(t>.842)&(X<.48)&(X>.345)&(A<.2)|(A>.30)&(Y>1.05)&(X<.50)&(X>.10)|(A>.22)&(Y>1.12)&(X<.50)&(X>.10)
dr=(abajo|arriba)&~rue
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
def comp(v,g): e=np.concatenate([g[:,:2],g[:,1:]]);return connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(v),)*2),False)[1][g[:,0]]
def compacta(v,g): q,i=np.unique(g,return_inverse=True);return v[q],i.reshape(-1,3)
def pesos(v):
    w=np.ones(len(v));a=np.abs(v[:,2]);x,y=v[:,0],v[:,1]
    w[(y<.66)&(a<.20)&(x<.45)]=.45;w[(y<.60)&(a<.11)&(x>-.45)&(x<.3)]=.12  # el motor, y más adentro
    rr=np.hypot(x-TRA[0],y-TRA[1]);w[(v[:,2]<-.085)&(v[:,2]>-.125)&(rr<.15)]=.05;w[(v[:,2]<-.085)&(v[:,2]>-.118)&(x>-.7)&(x<-.15)&(y<.56)&(y>.18)]=.05  # la cadena
    w[(x>.40)&(x<.56)&(a<.16)&(y>.86)&(y<1.08)]=.05  # lo que tapa el carenado
    w[(x>.55)&(y>.90)&(a<.22)]=2.5;w[(a>.30)&(x>.36)&(x<.5)&(y>.59)&(y<.70)]=3;w[(x<-.85)&(y>.84)]=2;w[(x<-.93)&(y<.86)&(a<.115)]=2  # trompa, luces, cola y placa
    w[(y>1.13)&(a>.2)]=1.6;return w
def aligera(k,g,n,w=None,quita=0,libre=False):
    v,g=compacta(V,g)
    if quita: l=comp(v,g);ar=np.linalg.norm(np.cross(v[g[:,1]]-v[g[:,0]],v[g[:,2]]-v[g[:,0]]),axis=1)/2;s=np.bincount(l,ar);g=g[s[l]>quita];v,g=compacta(v,g)
    w=pesos(v) if w is None else np.full(len(v),float(w))
    with tempfile.TemporaryDirectory() as t:
        with open(t+'/a','wb') as f: f.write(struct.pack('<ii',len(v),len(g)));f.write(v.astype('<f8').tobytes());f.write(w.astype('<f8').tobytes());f.write(g.astype('<i4').tobytes())
        r=subprocess.run([AL,t+'/a',t+'/b',str(n)]+['libre']*libre,capture_output=True,text=True,check=True).stdout;b=open(t+'/b','rb').read()
    a,c=struct.unpack('<ii',b[:8]);print(k,r.strip(),flush=True);return k,np.frombuffer(b,'<f8',a*3,8).reshape(-1,3),np.frombuffer(b,'<i4',c*3,8+a*24).reshape(-1,3)
print('ruedas',rue.sum(),'dir',dr.sum(),'cuerpo',(~rue&~dr).sum())
if os.environ.get('VER'): np.savez(OUT,V=V,G=G,z=rue*1+dr*2);sys.exit()
cad=(A<.125)&(Z<-.085)&(X<-.15)&(Y<.56)&(Y>.18)&~((A>.119)&(X<-.6))  # de lejos, sin cadena
J=[('body',G[~rue&~dr],int(os.environ.get('TB',11000)),None,.0002),('dir',G[dr],int(os.environ.get('TD',4200)),None,.0002),('far',G[~rue&~cad],int(os.environ.get('TF',2400)),1,.004,True)]
with ThreadPoolExecutor(3) as e: res=list(e.map(lambda j:aligera(*j),J))
o={}
for k,v,g in res: o[k+'V']=v;o[k+'F']=g;print(k,len(g),v.min(0).round(3),v.max(0).round(3))
np.savez(OUT,DEL=DEL,TRA=TRA,EJE=EJE,PIV=PIV,**o)
