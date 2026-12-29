# Separa ruedas, tapa las ventanas de las puertas, quita lo que no se ve y aligera. uso: corta.py cabezal|chasis
from base import *
from ras import render
import fast_simplification as fs
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
def soldar(P,F,e=2e4):
    u,i=np.unique(np.round(P*e).astype(np.int64),axis=0,return_inverse=True);i=i.ravel();Q=np.zeros((len(u),3));n=np.bincount(i,minlength=len(u));
    for a in range(3): Q[:,a]=np.bincount(i,P[:,a],len(u))/n
    F=i[F];return Q,F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])]
def compacta(P,F): u,i=np.unique(F,return_inverse=True);return P[u],i.reshape(-1,3)
def comps(P,F):
    E=np.r_[F[:,:2],F[:,1:]];l=connected_components(coo_matrix((np.ones(len(E),np.int8),E.T),(len(P),len(P))),False)[1];return l[F[:,0]]
def visibles(P,F,dirs,ancho,ce,px=(2200,1500),dil=2):
    N=np.zeros_like(P);v=np.zeros(len(F),bool)
    for d in dirs:
        up=(0,1,0) if abs(d[1])<.95 else (1,0,0)
        _,_,i=render(P,N,F,d,up=up,ancho=ancho,px=px,centro=ce,ss=1,sombra=False,cull=True);i=np.unique(i);v[i[i>=0]]=True
    for _ in range(dil): q=np.zeros(len(P),bool);q[F[v]]=True;v|=q[F].any(1)
    return v
def esfera(n,ymin):
    k=np.arange(n);y=1-2*(k+.5)/n;a=k*2.399963;d=np.c_[np.cos(a)*np.sqrt(1-y*y),y,np.sin(a)*np.sqrt(1-y*y)];return d[d[:,1]>ymin]
def simplifica(P,F,n,agg=5):
    P,F=compacta(P,F);p,f=fs.simplify(P.astype(np.float32),F.astype(np.int32),target_count=n,agg=agg);return compacta(p.astype(float),f)
def limpia(P,F,m=40): l=comps(P,F);n=np.bincount(l);return F[n[l]>m]
def limpio_lejos(P,F):
    l=comps(P,F);T=P[F];a=np.linalg.norm(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),axis=1)/2;s=np.bincount(l,a);return P,F[s[l]>.05]
def rueda(P,F,C,x,y,r,z0,z1,n,out):
    q=(np.hypot(C[:,0]-x,C[:,1]-y)<r)&(C[:,2]>z0)&(C[:,2]<z1);p,f=compacta(P,F[q]);p=p-[x,y,0]
    d=[v/np.linalg.norm(v) for v in ([np.cos(a)*s,np.sin(a)*s,c] for s,c in((0,1),(.5,.9),(1,.5),(1,0),(1,-.35),(.45,-.9)) for a in np.arange(0,2*np.pi,np.pi/6))]
    f=f[visibles(p,f,d,1.3,(0,0,(z0+z1)/2),(700,700),1)];f=limpia(p,f,200);print(out,'visibles',len(f));p,f=simplifica(p,f,n);print('  quedan',len(f),p.min(0).round(3),p.max(0).round(3));return p,f
if __name__=='__main__':
    m=sys.argv[1];P,N,F,UV=lee(m);P,F=soldar(P,F);C=P[F].mean(1);az=abs(C[:,2]);sal={}
    if m=="cabezal":
        EJ=[(3.13,.51),(-2.082,.51),(-3.271,.51)];wh=np.zeros(len(F),bool)
        for i,(x,y) in enumerate(EJ): wh|=(np.hypot(C[:,0]-x,C[:,1]-y)<.53)&(az>(.84 if i==0 else .625))
        sal['wf']=rueda(P,F,C,*EJ[0],.53,.84,1.32,1100,'delantera');sal['wr']=rueda(P,F,C,*EJ[1],.516,.635,1.28,1300,'doble')
        # vidrios de las puertas: polígono un poco más grande que el hueco, 3 cm hacia adentro
        q=np.array([(405,262),(405,518),(572,518),(628,596),(760,596),(760,262)],float);X=1.3+(q[:,0]-450)/500;Y=2.4+(350-q[:,1])/500
        rej=(C[:,0]>3.80)&(az<.51)&(C[:,1]>.885)&(C[:,1]<1.745)   # la parrilla va aparte, plana con su foto
        F2=F[~(wh|rej)]
        for s in(1,-1):
            K=np.array([-.075,0,.988])   # la cara de adentro del marco
            Z=(np.c_[X,Y,np.ones(6)]@K-.035)*s;b=len(P);P=np.r_[P,np.c_[X,Y,Z]];t=np.array([(0,1,2),(0,2,3),(0,3,4),(0,4,5)]);t=t if s>0 else t[:,::-1];sal[f'vid{s}']=(P[b:].copy(),t);F2=np.r_[F2,t+b]
        d=esfera(130,-.35);nt=int(sys.argv[2]) if len(sys.argv)>2 else 14000;an,ce=9,(0,2,0);lj=2500
    else:
        d=esfera(150,-.6);nt=6000;an,ce=9.6,(0,.75,0);lj=700;EJ=None
        import chasis;P,F,C,sal=chasis.arma(P,F,C,rueda);F2=F
    if m=='cabezal':
        b=len(P);P=np.r_[P,[(3.972,.875,.52),(3.972,.875,-.52),(3.972,1.755,-.52),(3.972,1.755,.52)]];F2=np.r_[F2,[(b,b+1,b+2),(b,b+2,b+3)]]
    v=visibles(P,F2,d,an,ce);G=F2[v];G=G[(G<len(P)-(16 if m=='cabezal' else 0)).all(1)];print('visibles',len(G),'de',len(F2))
    G=limpia(P,G,150);sal['body']=simplifica(P,G,nt);sal['far']=simplifica(*limpio_lejos(*sal['body']),lj,5);sal['dens']=compacta(P,G)
    print('cuerpo',len(sal['body'][1]),'lejos',len(sal['far'][1]))
    np.savez(f'{W}/{m}/cortado.npz',**{f'{k}_{x}':a for k,z in sal.items() for x,a in zip('PF',z)})
