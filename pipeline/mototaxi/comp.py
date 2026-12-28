import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
D=np.load('w1/m.npz');P,F=D['P'],D['F']
S=2.85;c=(P.min(0)+P.max(0))/2;P=(P-[c[0],P[:,1].min(),0])*S
u,inv=np.unique(np.round(P*20000).astype(np.int64),axis=0,return_inverse=True);inv=inv.ravel()
G=inv[F];n=len(u);A=coo_matrix((np.ones(len(G)*3),(G.ravel(),np.roll(G,1,1).ravel())),(n,n))
k,l=connected_components(A,False);fl=l[G[:,0]];cnt=np.bincount(fl,minlength=k);print(k,'comps; welded verts',n,'tris',len(F))
for i in np.argsort(-cnt)[:60]:
    q=P[F[fl==i]].reshape(-1,3);print(i,cnt[i],q.min(0).round(3),q.max(0).round(3))
np.save('w1/fl.npy',fl)
