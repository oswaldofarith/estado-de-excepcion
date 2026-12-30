# 4) dibujo nuevo para la malla aligerada. uso: hornea.py cerca.npz <tex> <salida>
import sys,json,numpy as np,cv2;from concurrent.futures import ThreadPoolExecutor
from PIL import Image;from scipy.spatial import cKDTree
from fun import *
SRC,TEX,OUT=sys.argv[1],int(sys.argv[2]),sys.argv[3];PAD=3
d=np.load('casa.npz');OP,ON,OUV,OF=d['P'],d['N'],d['UV'].astype('f8'),d['F'];tex=np.asarray(Image.open('tex0.png'))
m=np.load(SRC);T=m['V'][m['F']]
_,q=np.unique(T.reshape(-1,3).round(4),axis=0,return_inverse=True);q=q.ravel().reshape(-1,3);lb=unir(q.max()+1,np.r_[q[:,0],q[:,1]],np.r_[q[:,1],q[:,2]])[q[:,0]]
lo=np.full((lb.max()+1,3),9e9);hi=-lo;[(np.minimum.at(lo,lb,T[:,j]),np.maximum.at(hi,lb,T[:,j])) for j in range(3)];tam=np.linalg.norm(hi-lo,axis=1)[lb];k=(tam<.3)&(T[...,1].mean(1)>9.5)&(T[...,2].mean(1)<-3)|(tam<.05);print('sueltos',k.sum());T=T[~k]
# ---- la reja del portón: Tripo la dejó borrosa; va plana, con el dibujo limpio de la lámina
RJ=json.load(open('reja.json'));x0,x1,y0,y1,zr=RJ
C=T.mean(1);k=(T[...,2].min(1)>-.7)&(T[...,0]>x0-.03).all(1)&(T[...,0]<x1+.03).all(1)&(T[...,1]>y0-.02).all(1)&(T[...,1]<y1+.05).all(1);print('reja: quita',k.sum());T=T[~k]
def quad(p): p=np.array(p,float);return [p[[0,1,2]],p[[0,2,3]]]
EX=[];TI=[]
def mete(q,t): EX.extend(q);TI.extend([t]*len(q))
mete(quad([(x0,y0,zr),(x1,y0,zr),(x1,y1,zr),(x0,y1,zr)]),1)
# ---- los dos tragaluces de la mitad de adelante (los de la planta)
arbol=cKDTree(OP[::3]);
def techo(x,z): q=OP[(np.abs(OP[:,0]-x)<.35)&(np.abs(OP[:,2]-z)<.25)&(OP[:,1]>9.8)];return q[:,1].max()
CL=[]
for x in(-1.7,1.7):
    zf,zb=-4.9,-6.6;yf,yb=techo(x,zf)+.05,techo(x,zb)+.05;w=.55
    A=[(x-w,yf,zf),(x+w,yf,zf),(x+w,yb,zb),(x-w,yb,zb)];mete(quad(A),2);CL.append((x,w,zf,zb))
    B=[(p[0],p[1]-.14,p[2]) for p in A]
    for i in range(4): j=(i+1)%4;mete(quad([B[i],B[j],A[j],A[i]]),3)
NB=len(T);T=np.concatenate([T,np.array(EX)]);TI=np.r_[np.zeros(NB,int),TI]
# ---- normales del original que miran para el mismo lado
fn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);ar=np.linalg.norm(fn,axis=1)+1e-15;fn/=ar[:,None];C=T.mean(1)
AN=cKDTree(np.c_[OP,ON*.12]);q=(T*.96+C[:,None]*.04).reshape(-1,3);f=np.repeat(fn,3,0);dd,i=AN.query(np.c_[q,f*.12],k=6,workers=-1);n=ON[i];w=(np.einsum('ijk,ik->ij',n,f)>.45)[...,None]/(dd[...,None]+.01);s=(n*w).sum(1)+f*1e-3;s/=np.linalg.norm(s,axis=1,keepdims=True);NN=s.reshape(T.shape)
zinc=(C[:,1]>9.8)&(C[:,2]<-2.45)&(np.abs(fn[:,1])>.8);
for a in(1,-1):  # las dos aguas, planas: las ondas van en el dibujo
    k=zinc&(fn[:,2]*np.sign(fn[:,1])*a>0)
    if k.any(): v=(fn[k]*np.sign(fn[k][:,1:2])*ar[k][:,None]).sum(0);v/=np.linalg.norm(v);NN[k]=(v*np.sign(fn[k][:,1:2]))[:,None]
NN[TI>0]=fn[TI>0][:,None]
# una sola normal por punto donde la superficie es suave (menos vértices)
_,E_=np.unique(T.reshape(-1,3).round(4),axis=0,return_inverse=True);E_=E_.ravel();qn=NN.reshape(-1,3);o=np.argsort(E_,kind='stable');co=np.r_[0,np.nonzero(np.diff(E_[o]))[0]+1,len(o)];ws=np.repeat(ar,3)
for a,b in zip(co[:-1],co[1:]):
    ix=o[a:b];lib=np.ones(len(ix),bool)
    while lib.any():
        j=np.nonzero(lib)[0];h=j[np.argmax(ws[ix[j]])];k=j[(qn[ix[j]]@qn[ix[h]])>.82];v=(qn[ix[k]]*ws[ix[k]][:,None]).sum(0);qn[ix[k]]=v/np.linalg.norm(v);lib[k]=False
NN=qn.reshape(T.shape)
# ---- retazos
lab,g,_,_a=retazos(T);CH=[];M_=[]
g[NB:]=g.max()+1+np.arange(len(T)-NB)//2
for q in np.unique(g):
    mm=np.nonzero(g==q)[0];l=lab[mm[0]];a=ar[mm].sum();x,y,z=(C[mm]*ar[mm][:,None]).sum(0)/a
    s=1.
    if l==4: s=1.+.15*(z>-.8) if z>-4.6 else .35
    elif l in(0,1): s=.62 if z>-4.4 else .34
    elif l==5: s=.42 if z<-15 else .22
    elif l==2: s=.85 if z>-2.6 and y>6 else .5 if z>-4.6 else .34 if y>9 else .25
    else: s=.4 if z>-4.4 else .12
    if y>9.5 and z<-15.5 and -3.7<x<-1.2 and a/2<4: s=max(s,.5) # tanque
    if a/2>30 and l in(0,1): s=.36
    CH.append((T[mm],mm,l,s))
print('triángulos',len(T),'retazos',len(CH))
A_=sum(ar[c[1]].sum()/2*c[3]**2*.85 for c in CH);K=(TEX*TEX*.80/A_)**.5
while True:
    POS=acomoda(K,TEX,CH,PAD)
    if POS: break
    K*=.95
print('puntos por metro',round(K),flush=True)
# ---- color del original
QN=ON[OF].mean(1);QN/=np.linalg.norm(QN,axis=1,keepdims=True)+1e-9;ARB=cKDTree(np.c_[OP[OF].mean(1),QN*.08].astype(np.float32),balanced_tree=False,compact_nodes=False)
def copia(p,n):
    f=ARB.query(np.c_[p,n*.08],k=8,workers=-1,eps=.1)[1];T=OP[OF[f]];a=T[:,:,0];e1=T[:,:,1]-a;e2=T[:,:,2]-a;q=p[:,None]-a;d11=(e1*e1).sum(-1);d12=(e1*e2).sum(-1);d22=(e2*e2).sum(-1);q1=(q*e1).sum(-1);q2=(q*e2).sum(-1);D_=d11*d22-d12*d12+1e-18
    w1=(d22*q1-d12*q2)/D_;w2=(d11*q2-d12*q1)/D_;w=np.clip(np.stack([1-w1-w2,w1,w2],-1),0,None);w/=w.sum(-1,keepdims=True);r=((np.einsum('ijk,ijkl->ijl',w,T)-p[:,None])**2).sum(-1)+((QN[f]*n[:,None]).sum(-1)<.3)*1e-2
    k=r.argmin(1);i=np.arange(len(p));uv=np.einsum('ik,ikl->il',w[i,k],OUV[OF[f[i,k]]]);H,W_=tex.shape[:2];x=(uv[:,0]*W_-.5).clip(0,W_-1.001);y=(uv[:,1]*H-.5).clip(0,H-1.001);X,Y=x.astype(int),y.astype(int);x=(x-X)[:,None];y=(y-Y)[:,None]
    return ((tex[Y,X]*(1-x)+tex[Y,X+1]*x)*(1-y)+(tex[Y+1,X]*(1-x)+tex[Y+1,X+1]*x)*y).astype(np.float32)
UV=np.zeros(T.shape[:2]+(2,));J=[]
for i,(tt,mm,l,s) in enumerate(CH):
    a,b=PR[l];x,y,rot,lo=POS[i];uv=(tt[...,[a,b]]-lo)*K*s+PAD+.5
    if rot: uv=uv[...,::-1]
    uv=uv+[x,y];UV[mm]=uv/TEX;t,xx,yy,w=raster(uv[...,0],uv[...,1],.08);ok=(xx>=0)&(yy>=0)&(xx<TEX)&(yy<TEX);t,xx,yy,w=t[ok],xx[ok],yy[ok],w[ok]
    p=np.c_[np.einsum('ij,ijk->ik',w,tt[t]),np.einsum('ij,ijk->ik',w,NN[mm][t])];p[:,3:]/=np.linalg.norm(p[:,3:],axis=1,keepdims=True)+1e-9;J.append((yy,xx,p,TI[mm][t]))
yy,xx,p,ti=(np.concatenate([j[i] for j in J]) for i in range(4));print('puntos',len(p),flush=True)
# el borde entre la teja y el zinc: Tripo lo dejó difuso; cada lado se completa con su propio dibujo, reflejado
q=p[:,:3].copy();te=(p[:,1]>9.8)&(np.abs(p[:,4])>.5);z=p[:,2];LIM=-2.55
for a,b,e in((LIM,-2.02,-2.02),(-3.35,LIM,-3.35)):
    k=te&(z>=a)&(z<b);r=2*e-z[k];pend=.13;q[k,2]=r;q[k,1]-=(r-z[k])*pend
E=np.array_split(np.arange(len(p)),max(1,len(p)//150000))
with ThreadPoolExecutor(4) as e: c=np.concatenate(list(e.map(lambda a:copia(q[a],p[a,3:]),E)))
# ---- la fachada: la vista limpia
fr=np.load('frente.npz');W_,cf=fr['w'].astype('f4'),fr['conf'];zb=np.load('zb.npy');G=220
X=((p[:,0]+4.5)*G-.5).astype('f4');Y=((12.8-p[:,1])*G-.5).astype('f4')
muestra=lambda im:cv2.remap(im,X.reshape(-1,1)[:len(X)//30000*30000].reshape(-1,30000),Y[:len(X)//30000*30000].reshape(-1,30000),cv2.INTER_LINEAR)
def muestra(im):
    n=len(X);r=int(np.ceil(n/30000));a=np.zeros(r*30000,'f4');b=a.copy();a[:n]=X;b[:n]=Y;o=cv2.remap(im,a.reshape(r,-1),b.reshape(r,-1),cv2.INTER_LINEAR);return o.reshape(r*30000,-1)[:n]
if K*1.0<G*.8: W2=cv2.GaussianBlur(W_,(0,0),G/K*.33)
else: W2=W_
zz=muestra(zb.clip(-30,1))[:,0];ve=np.clip((.12-(zz-p[:,2]))/.06,0,1)*np.clip((p[:,5]-.45)/.25,0,1)*muestra(cf)[:,0]*np.clip((11.45-p[:,1])/.1,0,1)
ve[ti==1]=1;ve[ti==2]=0;ve=ve[:,None];c=c*(1-ve)+muestra(W2)*ve;print('de la vista limpia %.0f %%'%(ve.mean()*100))
# ---- tragaluces: marco y vidrio
for x,w,zf,z_ in CL:
    k=(ti==2)&(np.abs(p[:,0]-x)<w+.01);u=np.abs(p[k,0]-x)/w;v=np.abs(p[k,2]-(zf+z_)/2)/abs(zf-z_)*2;ma=(np.maximum(u*w-w,v*.85-.85)>-.09);br=.5+.5*np.sin((p[k,0]-x)*2.2+p[k,2]*1.4);c[k]=np.where(ma[:,None],[128,132,134],np.array([[142,172,186]])+br[:,None]*[[26,24,20]])
c[ti==3]=[112,116,118]
B=np.zeros((TEX,TEX,3),'f4');ok=np.zeros((TEX,TEX),bool);B[yy,xx]=c;ok[yy,xx]=1;print('imagen usada %.0f %%'%(ok.mean()*100))
i=cv2.distanceTransformWithLabels((~ok).astype('u1'),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)[1];L=np.zeros(i.max()+1,int);L[i[ok]]=np.nonzero(ok.ravel())[0];B=B.reshape(-1,3)[L[i]]
Image.fromarray(B.clip(0,255).astype('u1')).save(OUT+'.png');np.savez(OUT+'-p.npz',P=T,N=NN,UV=UV)
z=np.concatenate([T,NN,UV],-1).reshape(-1,8);r=np.c_[np.round(z[:,:3]*1e4),np.round(z[:,3:6]*30),np.round(z[:,6:]*2**14)];_,i,inv=np.unique(r,axis=0,return_index=True,return_inverse=True);z=z[i];print('vértices',len(z))
json.dump({'casa':dict(P=z[:,:3].round(5).tolist(),N=z[:,3:6].round(4).tolist(),U=z[:,6:].round(6).tolist(),F=inv.ravel().reshape(-1,3).tolist())},open(OUT+'.json','w'))
