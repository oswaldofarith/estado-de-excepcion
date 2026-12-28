import numpy as np
from numba import njit
from PIL import Image
@njit(cache=True)
def _ras(X,Y,Z,U,V,C,NX,F,tex,use,W,H,zb,out,idb,cull):
    TH,TW=tex.shape[:2]
    for k in range(F.shape[0]):
        a,b,c=F[k]
        xa,ya,xb,yb,xc,yc=X[a],Y[a],X[b],Y[b],X[c],Y[c]
        ar=(xb-xa)*(yc-ya)-(xc-xa)*(yb-ya)
        if ar==0: continue
        if cull and ar>0: continue
        x0=max(0,int(np.floor(min(xa,xb,xc))));x1=min(W-1,int(np.ceil(max(xa,xb,xc))))
        y0=max(0,int(np.floor(min(ya,yb,yc))));y1=min(H-1,int(np.ceil(max(ya,yb,yc))))
        for y in range(y0,y1+1):
            for x in range(x0,x1+1):
                px=x+.5;py=y+.5
                w0=((xb-px)*(yc-py)-(xc-px)*(yb-py))/ar
                w1=((xc-px)*(ya-py)-(xa-px)*(yc-py))/ar
                w2=1-w0-w1
                if w0<0 or w1<0 or w2<0: continue
                z=w0*Z[a]+w1*Z[b]+w2*Z[c]
                if z<=zb[y,x]: continue
                zb[y,x]=z;idb[y,x]=k
                s=w0*NX[a]+w1*NX[b]+w2*NX[c]
                if use:
                    u=w0*U[a]+w1*U[b]+w2*U[c];v=w0*V[a]+w1*V[b]+w2*V[c]
                    i=min(TH-1,max(0,int(v*TH)));j=min(TW-1,max(0,int(u*TW)))
                    for q in range(3): out[y,x,q]=tex[i,j,q]*s
                else:
                    for q in range(3): out[y,x,q]=(w0*C[a,q]+w1*C[b,q]+w2*C[c,q])*s
def render(P,N,F,d,up=(0,1,0),ancho=1.,px=(900,900),centro=(0,0,0),UV=None,tex=None,C=None,ss=2,cull=True,sombra=True,fondo=232,extra=None):
    d=np.array(d,float);d/=np.linalg.norm(d);up=np.array(up,float);r=np.cross(up,d);r/=np.linalg.norm(r);u=np.cross(d,r)
    W,H=px[0]*ss,px[1]*ss;k=W/ancho
    out=np.full((H,W,3),float(fondo));zb=np.full((H,W),-1e9);idb=np.full((H,W),-1,np.int64)
    Q=P-np.array(centro)
    X=(Q@r)*k+W/2;Y=H/2-(Q@u)*k;Z=Q@d
    if sombra:
        l=d*.55+np.array([0,.75,0]);s=.55+.45*np.clip(N@l/np.linalg.norm(l),0,1)
    else: s=np.ones(len(P))
    t=(tex if tex is not None else np.zeros((1,1,3))).astype(float)
    _ras(X,Y,Z,UV[:,0] if UV is not None else X,UV[:,1] if UV is not None else X,C.astype(float) if C is not None else np.zeros((len(P),3)),s,F.astype(np.int64),t,tex is not None,W,H,zb,out,idb,cull)
    im=out.reshape(px[1],ss,px[0],ss,3).mean((1,3))
    return (np.clip(im,0,255).astype(np.uint8),zb,idb)
