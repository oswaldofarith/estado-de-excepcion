# dibuja una malla con textura desde cualquier ángulo (numpy, por trozos)
import numpy as np
def raster(uv, z, W, H):
    """uv: (T,3,2) en pixeles, z:(T,3) mayor=cerca. devuelve tri id y baricéntricas"""
    x=uv[...,0]; y=uv[...,1]
    ar=(x[:,1]-x[:,0])*(y[:,2]-y[:,0])-(y[:,1]-y[:,0])*(x[:,2]-x[:,0]); ok=np.abs(ar)>1e-9
    x0=np.clip(np.ceil(x.min(1)-.5),0,W).astype(int); x1=np.clip(np.floor(x.max(1)-.5),-1,W-1).astype(int)
    y0=np.clip(np.ceil(y.min(1)-.5),0,H).astype(int); y1=np.clip(np.floor(y.max(1)-.5),-1,H-1).astype(int)
    w=np.maximum(0,x1-x0+1); h=np.maximum(0,y1-y0+1); n=w*h*ok
    ID=np.full(W*H,-1,np.int64); ZB=np.full(W*H,-np.inf); 
    idx=np.nonzero(n)[0]; cs=np.cumsum(n[idx]); s=0
    while s<len(idx):
        e=np.searchsorted(cs,(cs[s-1] if s else 0)+6_000_000,side='right'); e=max(e,s+1); I=idx[s:e]; s=e
        nn=n[I]; t=np.repeat(I,nn); k=np.arange(nn.sum())-np.repeat(np.cumsum(nn)-nn,nn)
        px=x0[t]+k%w[t]; py=y0[t]+k//w[t]; gx=px+.5; gy=py+.5
        w0=((x[t,1]-gx)*(y[t,2]-gy)-(y[t,1]-gy)*(x[t,2]-gx))/ar[t]; w1=((x[t,2]-gx)*(y[t,0]-gy)-(y[t,2]-gy)*(x[t,0]-gx))/ar[t]; w2=1-w0-w1
        m=(w0>=-1e-6)&(w1>=-1e-6)&(w2>=-1e-6); t=t[m]; q=(py*W+px)[m]; zz=w0[m]*z[t,0]+w1[m]*z[t,1]+w2[m]*z[t,2]
        o=np.argsort(zz,kind='stable'); q=q[o]; t=t[o]; zz=zz[o]
        last=np.unique(q[::-1],return_index=True); u=last[0]; i=len(q)-1-last[1]
        b=zz[i]>ZB[u]; ZB[u[b]]=zz[i][b]; ID[u[b]]=t[i][b]
    ID=ID.reshape(H,W); yy,xx=np.nonzero(ID>=0); t=ID[yy,xx]; gx=xx+.5; gy=yy+.5
    w0=((x[t,1]-gx)*(y[t,2]-gy)-(y[t,1]-gy)*(x[t,2]-gx))/ar[t]; w1=((x[t,2]-gx)*(y[t,0]-gy)-(y[t,2]-gy)*(x[t,0]-gx))/ar[t]
    return yy,xx,t,np.stack([w0,w1,1-w0-w1],1),ZB.reshape(H,W)
def bil(a,u,v):
    h,w=a.shape[:2]; x=np.clip(u*w-.5,0,w-1.001); y=np.clip(v*h-.5,0,h-1.001); i=y.astype(int); j=x.astype(int); f=(y-i)[:,None]; g=(x-j)[:,None]
    return (a[i,j]*(1-g)+a[i,j+1]*g)*(1-f)+(a[i+1,j]*(1-g)+a[i+1,j+1]*g)*f
def ver(P,U,I,tex,right,up,W,H,esc,cen,N=None,luz=.35,fondo=255,persp=None,plano=None):
    """right, up: vectores; esc px por unidad; cen punto 3D al centro"""
    right=np.array(right,float); up=np.array(up,float); right/=np.linalg.norm(right); up-=right*(up@right); up/=np.linalg.norm(up); fw=np.cross(right,up)  # hacia el que mira
    Q=P-np.array(cen,float); X=Q@right; Y=Q@up; Z=Q@fw
    k=1. if persp is None else persp/(persp-Z)
    uv=np.stack([W/2+X*esc*k,H/2-Y*esc*k],-1)[I]
    yy,xx,t,w,_=raster(uv,Z[I],W,H); out=np.full((H,W,3),float(fondo))
    if plano is None: c=bil(tex,*(np.einsum('ij,ijk->ik',w,U[I[t]]).T))
    else: c=np.full((len(t),3),plano,float)
    fn=np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]); fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-20
    n=fn[t] if N is None else np.einsum('ij,ijk->ik',w,N[I[t]])
    n=n/(np.linalg.norm(n,axis=1,keepdims=True)+1e-9); L=fw*.6+up*.6+right*.25; L/=np.linalg.norm(L)
    s=(1-luz)+luz*1.25*np.clip(n@L,0,1) if plano is None else .25+.75*np.clip(n@L,0,1)
    out[yy,xx]=c*s[:,None]; return out.clip(0,255).astype('uint8')
