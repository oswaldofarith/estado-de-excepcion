# dibuja triángulos con textura, rápido (numba)
import numpy as np, numba as nb
from PIL import Image
@nb.njit(cache=True)
def _r(X,Y,Z,U,V,F,sh,T,im,zb,ids,cull):
  H,W=zb.shape;th,tw=T.shape[0],T.shape[1]
  for t in range(F.shape[0]):
    a,b,c=F[t]
    ax,ay,bx,by,cx,cy=X[a],Y[a],X[b],Y[b],X[c],Y[c]
    d=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
    if abs(d)<1e-9: continue
    if cull and d>0: continue
    x0=max(0,int(np.ceil(min(ax,bx,cx)-.5)));x1=min(W-1,int(np.floor(max(ax,bx,cx)-.5)))
    y0=max(0,int(np.ceil(min(ay,by,cy)-.5)));y1=min(H-1,int(np.floor(max(ay,by,cy)-.5)))
    for y in range(y0,y1+1):
      for x in range(x0,x1+1):
        px=x+.5;py=y+.5
        u=((by-cy)*(px-cx)+(cx-bx)*(py-cy))/d;v=((cy-ay)*(px-cx)+(ax-cx)*(py-cy))/d;w=1-u-v
        if u<-1e-6 or v<-1e-6 or w<-1e-6: continue
        z=u*Z[a]+v*Z[b]+w*Z[c]
        if z<=zb[y,x]: continue
        zb[y,x]=z;ids[y,x]=t
        tu=u*U[a]+v*U[b]+w*U[c];tv=u*V[a]+v*V[b]+w*V[c]
        q=int(tv*th)%th;p=int(tu*tw)%tw
        s=u*sh[a]+v*sh[b]+w*sh[c]
        for k in range(3): im[y,x,k]=T[q,p,k]*s
def cam(yaw,pitch=0):
  a,e=np.radians(yaw),np.radians(pitch)
  d=np.array([np.cos(a)*np.cos(e),np.sin(e),np.sin(a)*np.cos(e)]) # hacia la cámara
  r=np.array([np.sin(a),0,-np.cos(a)]);u=np.cross(d,r);return r,u,d
def dibuja(P,N,UV,F,T,yaw,pitch,W,H,k,c=(0,0,0),cull=False,ss=2,bg=(214,218,222),luz=True,cuales=False):
  r,u,d=cam(yaw,pitch);W2,H2,k2=W*ss,H*ss,k*ss;Q=P-np.array(c,'f8')
  X=Q@r*k2+W2/2;Y=H2/2-Q@u*k2;Z=Q@d
  L=d*.7+np.array([0,.6,0]);sh=(.5+.5*np.clip(np.abs(N@L) if not cull else N@L,0,1)).astype('f8')
  if not luz: sh[:]=1
  im=np.empty((H2,W2,3));im[:]=bg;zb=np.full((H2,W2),-1e9);ids=np.full((H2,W2),-1,'i4')
  _r(X,Y,Z,UV[:,0].astype('f8'),UV[:,1].astype('f8'),F,sh,T,im,zb,ids,cull)
  if cuales: return np.unique(ids)[1:]
  return Image.fromarray(im.clip(0,255).astype('u1')).resize((W,H),Image.LANCZOS)
