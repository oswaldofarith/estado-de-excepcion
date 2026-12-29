# normales de la malla de Tripo, piezas hechas a mano y un solo dibujo por juego de piezas. uso: arma.py cabezal|remolque
from base import *
from scipy.spatial import cKDTree
import xatlas,chasis as ch
ORIG,VIDRIO,TRAV,REJ,LLEJ=0,1,2,3,4
def cent(P,F): T=P[F];return T.mean(1),np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0])
def agrupa(T,N,fn,cr=38):
    N=N.copy();cs=np.cos(np.radians(cr));por={}
    for i in range(len(T)):
        for j in range(3): por.setdefault(tuple(np.round(T[i,j]*1e4).astype(int)),[]).append((i,j))
    for l in por.values():
        G=[]
        for i,j in sorted(l,key=lambda q:-np.linalg.norm(fn[q[0]])):
            for g in G:
                if g[0]/np.linalg.norm(g[0])@N[i,j]>cs: g[0]=g[0]+N[i,j];g[1].append((i,j));break
            else: G.append([N[i,j].copy(),[(i,j)]])
        for n,q in G:
            for i,j in q: N[i,j]=n/np.linalg.norm(n)
    return N
def normales(P,F,KD,NF,AR):
    T=P[F];fn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);l=np.linalg.norm(fn,axis=1);k=l>1e-9;T=T[k];fn=fn[k]/l[k,None]
    q=(T*.9+T.mean(1,keepdims=True)*.1).reshape(-1,3);ds,ix=KD.query(q,24,workers=-1);f3=np.repeat(fn,3,0);dt=np.einsum('ikj,ij->ik',NF[ix],f3)
    w=np.where(dt>.6,1/(ds+.002)**2*dt,0)*AR[ix];s=w.sum(1);n=np.einsum('ik,ikj->ij',w,NF[ix])/(s[:,None]+1e-30);n=np.where((s>0)[:,None],n,f3);n=n+.25*f3;n/=np.linalg.norm(n,axis=1,keepdims=True)
    return T,agrupa(T,n.reshape(-1,3,3),np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]))
def plana(P,F): T=np.asarray(P,float)[np.asarray(F)];n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);n/=np.linalg.norm(n,axis=1,keepdims=True);return T,np.repeat(n[:,None],3,1)
def caja(a,b):
    a,b=np.array(a,float),np.array(b,float);P=np.array([[(a,b)[i>>k&1][k] for k in range(3)] for i in range(8)]);F=[]
    for q in((0,4,6,2),(1,3,7,5),(0,1,5,4),(2,6,7,3),(0,2,3,1),(4,5,7,6)):F+=[(q[0],q[1],q[2]),(q[0],q[2],q[3])]
    F=np.array(F);T=P[F];o=np.einsum('ij,ij->i',np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),T.mean(1)-(a+b)/2)<0;F[o]=F[o][:,::-1];return plana(P,F)
def atlas(PZ,esc,baja={},lado=2048,d0=400,pad=2,paso=6):
    """PZ: nombre -> (T,N,etiqueta); un atlas de lado×lado con la mayor densidad que quepa"""
    ma=[]
    for nom,(T,N,L) in [(k+x,tuple(a[q] for a in v)) for k,v in PZ.items() for x,q in ((('',~baja[k](v[0],v[1])),('~',baja[k](v[0],v[1]))) if k in baja else (('',slice(None)),))]:
        key=np.c_[np.round(T.reshape(-1,3)*2e4),np.round(N.reshape(-1,3)*60)].astype(np.int64);u,i,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);ma.append((nom,T.reshape(-1,3)[i],N.reshape(-1,3)[i],inv.reshape(-1,3).astype(np.uint32),L))
    co=xatlas.ChartOptions();co.max_iterations=int(os.environ.get('IT','2'));co.normal_seam_weight=float(os.environ.get('SW','.1'));co.max_cost=float(os.environ.get('MC','20'))
    lo,hi=60,d0;mejor=None
    while hi-lo>paso:
        d=(lo+hi)/2;at=xatlas.Atlas()
        for nom,p,n,f,L in ma: at.add_mesh((p*(esc.get(nom,1) if nom[-1]!='~' else .4)).astype(np.float32),f,n.astype(np.float32))
        po=xatlas.PackOptions();po.texels_per_unit=d;po.resolution=lado;po.padding=pad;po.bilinear=True;at.generate(co,po)
        if at.atlas_count==1 and at.width<=lado and at.height<=lado: mejor=(d,at);lo=d
        else: hi=d
    d,at=mejor;print('atlas',at.width,at.height,'cartas',at.chart_count,'uso',round(at.utilization,3) if not hasattr(at.utilization,'__len__') else at.utilization,'px/m',round(d))
    s={}
    for j,(nom,p,n,f,L) in enumerate(ma): vm,fi,uv=at[j];q=dict(P=p[vm],N=n[vm],U=uv,F=fi.astype(int),L=L);b=s.get(nom.strip('~'));s[nom.strip('~')]=q if b is None else dict(P=np.r_[b['P'],q['P']],N=np.r_[b['N'],q['N']],U=np.r_[b['U'],q['U']],F=np.r_[b['F'],q['F']+len(b['P'])],L=np.r_[b['L'],L])
    return s,d
def guarda(o,s): np.savez(o,**{f'{k}_{q}':v for k,z in s.items() for q,v in z.items()})
def carga_t(m):
    P,N,F,UV=lee(m);C,A=cent(P,F);AR=np.linalg.norm(A,axis=1);NF=N[F].sum(1);NF/=np.linalg.norm(NF,axis=1,keepdims=True)+1e-12;k=AR>1e-12;return cKDTree(C[k]),NF[k],AR[k]
def bajo_cab(T,N): c=T.mean(1);n=N.mean(1);az=abs(c[:,2]);return ((n[:,1]<-.55)&(c[:,1]<2.2))|((az<.62)&(c[:,1]<.93)&(c[:,0]<3.7))|((az<.95)&(c[:,1]<1.0)&(c[:,0]>-1.2)&(c[:,0]<3.7))
def bajo_ch(T,N): c=T.mean(1);n=N.mean(1);return (n[:,1]<-.5)|((abs(c[:,2])<.60)&(c[:,1]<.98)&(c[:,0]>-4.1))|((abs(c[:,2])<.42)&(abs(n[:,2])>.6))
def parrilla(barras):
    P=[(3.972,.875,.52),(3.972,.875,-.52),(3.972,1.755,-.52),(3.972,1.755,.52)];F=[(0,1,2),(0,2,3)]
    if barras:
        for z in(0,.133,-.133,.262,-.262,.391,-.391):
            b=len(P);w=.009;P+=[(3.972,.88,z+w),(4.0,.88,z+w),(4.0,.88,z-w),(3.972,.88,z-w),(3.972,1.75,z+w),(4.0,1.75,z+w),(4.0,1.75,z-w),(3.972,1.75,z-w)]
            for i in range(3): F+=[(b+i,b+i+1,b+i+5),(b+i,b+i+5,b+i+4)]
    T,N=plana(P,F);return T,N,np.full(len(T),REJ)
def torno(perf,n=12):   # rueda de lejos: (radio, z) de afuera hacia adentro
    P=[(r*np.cos(2*np.pi*k/n),r*np.sin(2*np.pi*k/n),z) for r,z in perf for k in range(n)]+[(0,0,perf[0][1])];F=[(len(P)-1,k,(k+1)%n) for k in range(n)]
    for i in range(len(perf)-1):
        for k in range(n): a,b,c,d=i*n+k,i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k;F+=[(a,d,c),(a,c,b)]
    P=np.array(P);F=np.array(F);T,N=plana(P,F)
    if N[0,0,2]<0: F=F[:,::-1];T,N=plana(P,F)
    return T,agrupa(T,N,np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),50),np.full(len(T),LLEJ)
def mas(*l): return tuple(np.concatenate([x[i] for x in l]) for i in range(3))
def corre(t,e): return t[0]+np.array([*e,0]),t[1],t[2]
if __name__=='__main__':
    m=sys.argv[1]
    if m=='cabezal':
        K=carga_t(m);D=np.load(f'{W}/{m}/cortado.npz');g=lambda k:(D[k+'_P'],D[k+'_F'])
        import corta_ej as ej
        def rued(k,e): T,N=normales(D[k+'_P']+np.array([*e,0]),D[k+'_F'],*K);return T,N,np.full(len(T),ORIG)
        b=normales(*g('body'),*K);v=[plana(*g(k)) for k in('vid1','vid-1')];bt=np.concatenate([b[0]]+[x[0] for x in v]);bn=np.concatenate([b[1]]+[x[1] for x in v]);bl=np.r_[np.full(len(b[0]),ORIG),np.full(sum(len(x[0]) for x in v),VIDRIO)]
        f=normales(*g('far'),*K);ft=np.concatenate([f[0]]+[x[0] for x in v]);fn=np.concatenate([f[1]]+[x[1] for x in v]);fl=np.r_[np.full(len(f[0]),ORIG),np.full(sum(len(x[0]) for x in v),VIDRIO)]
        s,d=atlas({'body':mas((bt,bn,bl),parrilla(True)),'wf':rued('wf',ej.CAB[0]),'wr':rued('wr',ej.CAB[1]),'far':mas((ft,fn,fl),parrilla(False)),'wflej':corre(torno([(.25,1.13),(.30,1.20),(.46,1.29),(.505,1.22),(.505,.90)]),ej.CAB[0]),'wrlej':corre(torno([(.25,1.03),(.30,1.19),(.46,1.25),(.505,1.18),(.505,.66)]),ej.CAB[1])},{'wf':1.5,'wr':1.4,'far':.3,'wflej':.35,'wrlej':.35},{'body':bajo_cab});guarda(f'{W}/cabezal/atlas.npz',s)
    else:
        K=carga_t('chasis');D=np.load(f'{W}/chasis/cortado.npz')
        def piez(k,e=None): P=D[k+'_P'] if e is None else D[k+'_P']+np.array([*e,0]);T,N=normales(P,D[k+'_F'],*K);return T,N,np.full(len(T),ORIG)
        tv=caja((.36,.99,-.50),(.50,1.225,.50));tv=(tv[0],tv[1],np.full(len(tv[0]),TRAV))
        import contenedor as co
        PZ={'chasis':piez('body'),'wt':piez('wr',ch.EJ[1]),'chfar':piez('far'),'wtlej':corre(torno([(.24,1.03),(.27,1.16),(.41,1.20),(.451,1.13),(.451,.66)]),ch.EJ[1]),'trav':tv,**co.hojas()}
        s,d=atlas(PZ,{'wt':1.4,'chfar':.35,'wtlej':.35,**co.ESC},{'chasis':bajo_ch});guarda(f'{W}/chasis/atlas.npz',s)
    for k,z in s.items(): print(k,'tris',len(z['F']),'verts',len(z['P']))
