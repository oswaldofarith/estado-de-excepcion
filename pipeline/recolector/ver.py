# dibujante de mallas por puntos (para mirar): tris (n,3,3), color por muestra
import numpy as np
from PIL import Image
def dibuja(T,UV,tex,d,up,ancho,px,n=3e6,centro=(0,0,0),sombra=True,cull=True,seed=0):
    d=np.array(d,float);d/=np.linalg.norm(d);up=np.array(up,float);r=np.cross(up,d);r/=np.linalg.norm(r);u=np.cross(d,r)
    fn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);ar=np.linalg.norm(fn,axis=1);fn=fn/(ar[:,None]+1e-15)
    pr=np.abs(fn@d)*ar+ar*.05
    c=np.maximum(np.ceil(pr/pr.sum()*n),3).astype(int);f=np.repeat(np.arange(len(T)),c)
    rng=np.random.default_rng(seed);q=rng.random((len(f),2),np.float32);m=q.sum(1)>1;q[m]=1-q[m];w=np.c_[1-q.sum(1),q]
    P=np.einsum('ijk,ij->ik',T[f],w)-np.array(centro);uv=np.einsum('ijk,ij->ik',UV[f],w)
    H,W=tex.shape[:2];col=tex[(uv[:,1]*H).astype(int).clip(0,H-1),(uv[:,0]*W).astype(int).clip(0,W-1)]
    k=px[0]/ancho;x=((P@r)*k+px[0]/2).astype(int);y=(px[1]/2-(P@u)*k).astype(int);z=P@d
    ok=(x>=0)&(x<px[0])&(y>=0)&(y<px[1])
    if cull: ok&=fn[f]@d>-.02
    s=(.62+.38*np.clip(fn[f]@(d*.6+np.array([0,.6,0])),0,1)) if sombra else np.ones(len(f))
    x,y,z,col,s=x[ok],y[ok],z[ok],col[ok],s[ok];o=np.argsort(z)
    im=np.full((px[1],px[0],3),232.);im[y[o],x[o]]=np.clip(col[o]*s[o,None],0,255);return im.astype(np.uint8)
