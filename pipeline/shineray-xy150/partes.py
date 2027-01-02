# 1) Separa el modelo de Tripo en carrocería y dirección (horquilla, guardabarros de adelante, timón, cubrepuños y espejos), le quita las
# ruedas (se hacen a mano en ruedas.py, livianas y redondas) y aligera todo.
# uso: W=<dir con m.npz> python3 partes.py <programa ../policia-3d/aligera> <salida.npz>
import sys,subprocess,tempfile,os,struct,numpy as np
from base import P,F,SY
from concurrent.futures import ThreadPoolExecutor
AL,OUT=sys.argv[1:3]
DEL=(.697,.296,.296);TRA=(-.5937,.296,.296);EJE=np.array([-.461,.8874*SY,0]);EJE/=np.linalg.norm(EJE);PIV=np.array([.315,.90*SY,0])
_,u,inv=np.unique(np.round(P*5e5).astype(np.int64),axis=0,return_index=True,return_inverse=True);V=P[u];G=inv.ravel()[F]
G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]
for _ in range(3):  # triángulos que Tripo dejó al revés: recorren el borde en el mismo sentido que sus vecinos
    e=(G[:,[0,1,2]].astype(np.int64)*len(V)+G[:,[1,2,0]]);r=G[:,[1,2,0]].astype(np.int64)*len(V)+G[:,[0,1,2]];u_,n_=np.unique(e,return_counts=True)
    ig=n_[np.searchsorted(u_,e)]>1;bien=u_[np.searchsorted(u_,r).clip(0,len(u_)-1)]==r;m=((ig&~bien).sum(1)>=2)|((ig&~bien).sum(1)>=1)&(bien.sum(1)==0);print('al revés',m.sum());G[m]=G[m][:,::-1]
C=V[G].mean(1);X,Y,Z=C.T;A=np.abs(Z);Y=Y/SY  # las zonas van en las medidas de la lámina
r1=np.hypot(X-.696,(Y-.285)*1.0456);r2=np.hypot(X+.5937,Y-.2916)
p1=np.interp(r1,[0,.045,.046,.066,.067,.245,.27,.288,.296,.3005],[.0455,.0455,.0395,.0395,.0395,.0457,.0450,.0375,.0215,.006])
p2=np.interp(r2,[0,.045,.046,.082,.083,.15,.21,.25,.262,.28,.290,.2945],[.0575,.0575,.0475,.0415,.0400,.0400,.0500,.0565,.0585,.0460,.0250,.006])
pinza=(X<.632)&(r1>.070)&(r1<.155)&(np.abs(Y-.315)<.055)&(Z<-.019)  # la del freno de adelante, que no gira
disco=~pinza&(r1<.1185)&(r1>.035)&(Z<-.0455)&(Z>-.0572)
rue=(r1<.3005)&(A<p1)&~pinza|disco|(r2<.2965)&(A<p2)&~((r2>.074)&(r2<.110)&(Z>.030)&(X<-.60))
tubo=.4665+(.70-Y)*.52  # el centro de las barras de la horquilla, a cada altura
bajo=np.select([Y<.45,Y<.58,Y<.665,Y<.72],[.305,.36,.40,tubo-.046],tubo-.030)
dr=((Y<.872)&(X>bajo)|(Y>=.872)&(X>np.interp(Y,[.872,.885,.8851],[.335,.283,.10])))&~rue
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
def comp(v,g): e=np.concatenate([g[:,:2],g[:,1:]]);return connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(v),)*2),False)[1][g[:,0]]
def compacta(v,g): q,i=np.unique(g,return_inverse=True);return v[q],i.reshape(-1,3)
def pesos(v):
    w=np.ones(len(v));a=np.abs(v[:,2]);x,y=v[:,0],v[:,1]/SY
    w[(y<.64)&(a<.20)&(x<.30)&(x>-.34)]=.40;w[(y<.60)&(a<.09)&(x>-.34)&(x<.25)]=.12  # el motor, y más adentro
    w[(v[:,2]<-.060)&(v[:,2]>-.105)&(x>-.70)&(x<-.12)&(y<.40)&(y>.19)]=.10  # la cadena y su piñón
    w[(a<.06)&(y>.55)&(y<.72)&(x<.3)]=.10;w[(x>.24)&(x<.36)&(a<.10)&(y>.64)&(y<.88)]=.10  # debajo del tanque y del asiento
    w[(y>.655)&(x>-.10)&(x<.32)&(a>.05)]=1.8  # el tanque
    w[(x>.43)&(y>.76)&(y<.95)&(a<.11)]=1.6;w[(y>1.03)&(a>.22)]=1.5;w[(x<-.80)&(y>.58)&(a<.08)]=1.8  # faro, espejos y stop
    return w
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
cad=(Z<-.060)&(Z>-.100)&(X<-.15)&(Y<.40)&(Y>.19)&((Y>.335)|(Y<.27))  # de lejos, sin cadena
J=[('body',G[~rue&~dr],int(os.environ.get('TB',11600)),None,.0002),('dir',G[dr],int(os.environ.get('TD',4800)),None,.0002),('far',G[~rue&~cad],int(os.environ.get('TF',2400)),1,.004,True)]
with ThreadPoolExecutor(3) as e: res=list(e.map(lambda j:aligera(*j),J))
o={}
for k,v,g in res: o[k+'V']=v;o[k+'F']=g;print(k,len(g),v.min(0).round(3),v.max(0).round(3))
np.savez(OUT,DEL=DEL,TRA=TRA,EJE=EJE,PIV=PIV,**o)
