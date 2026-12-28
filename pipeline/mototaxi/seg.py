from base import *
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
import colorsys
t=tx().astype(float)
uvc=UV[F].mean(1);H,W=t.shape[:2];col=t[(uvc[:,1]*H).astype(int).clip(0,H-1),(uvc[:,0]*W).astype(int).clip(0,W-1)]
u,inv=np.unique(np.round(P*20000).astype(np.int64),axis=0,return_inverse=True);inv=inv.ravel();G=inv[F]
# adyacencia por arista
E=np.sort(np.c_[G[:,[0,1]],G[:,[1,2]],G[:,[2,0]]].reshape(-1,2),1);fi=np.repeat(np.arange(len(F)),3)
key=E[:,0]*len(u)+E[:,1];o=np.argsort(key);k=key[o];same=k[1:]==k[:-1];A=fi[o][:-1][same];B=fi[o][1:][same]
fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]);ar=np.linalg.norm(fn,axis=1);fn/=ar[:,None]+1e-20
nm=N[F].mean(1);nm/=np.linalg.norm(nm,axis=1,keepdims=True)+1e-12
np.savez('w1/ady.npz',A=A,B=B,col=col,nm=nm,fn=fn,ar=ar)
def crece(cand,semilla,cos):
    m=cand[A]&cand[B]&((nm[A]*nm[B]).sum(1)>cos)
    g=coo_matrix((np.ones(m.sum()),(A[m],B[m])),(len(F),len(F)));_,l=connected_components(g,False);return l==l[semilla]
if __name__=='__main__':
    c=C3;lum=col.mean(1)
    cand=(c[:,0]>.6)&(c[:,1]>1.0)
    # semilla: centro del vidrio, afuera y adentro
    out=[]
    for s in(1,-1):
        q=np.where(cand&(abs(c[:,2]-.25)<.02)&(abs(c[:,1]-1.4)<.02)&(nm[:,0]*s>.4))[0];print(len(q),c[q].mean(0) if len(q) else '')
        g=crece(cand,q[0],np.cos(np.radians(7)));print(g.sum(),c[g].min(0),c[g].max(0),np.percentile(lum[g],[1,5,50,95]));out.append(g)
    g=out[0]|out[1];np.save('w1/vidrio.npy',g)
    C=np.repeat(col[:,None],3,1).reshape(-1,3)
    mm=np.clip(tx()*1.3,0,255)
    V=[(m,d,1.1,ce) for m in(g,(~g)&(c[:,0]>.5)) for d,ce in(((1,.3,0),(.9,1.3,0)),((0,0,1),(.9,1.3,0)),((-1,.1,0),(.9,1.3,0)))]
    hoja(V,'v4.png',cols=3,tex=mm)
