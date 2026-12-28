# piezas hechas a mano + normales + atlas único -> w1/atlas.npz
from partes import *
from scipy.spatial import cKDTree
import xatlas
d=np.load('w1/simp.npz')
ORIG,GOMA,VINIL,METAL,LLANTA,RELOJ,PUNO,NEGRO,AMAR=range(9)
# ---- primitivas: devuelven (P esquinas, N esquinas) por triángulo n×3×3
def malla(P,F,suave=None,cr=50):
    P=np.asarray(P,float);F=np.asarray(F);T=P[F];fn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);ar=np.linalg.norm(fn,axis=1);k=ar>1e-10;F=F[k];T=T[k];fn=fn[k];u=fn/ar[k,None]
    N=np.zeros_like(T);por={}
    for i,t in enumerate(F):
        for j,v in enumerate(t): por.setdefault(tuple(np.round(P[v]*1e4).astype(int)),[]).append((i,j))
    cs=np.cos(np.radians(cr))
    for l in por.values():
        I=[i for i,_ in l]
        for i,j in l:
            q=[x for x in I if u[x]@u[i]>cs];n=fn[q].sum(0);N[i,j]=n/np.linalg.norm(n)
    return T,N
def tubo(cam,r,n=8,cerrado=False,tapas=True,up=(0,1,0)):
    cam=np.asarray(cam,float);m=len(cam);r=np.broadcast_to(r,(m,));P=[];up=np.array(up,float)
    for i in range(m):
        t=cam[(i+1)%m]-cam[i-1] if cerrado else cam[min(i+1,m-1)]-cam[max(i-1,0)];t=t/np.linalg.norm(t);a=np.cross(t,up)
        if np.linalg.norm(a)<.1:a=np.cross(t,(0,0,1.))
        a/=np.linalg.norm(a);b=np.cross(a,t)
        for k in range(n): w=2*np.pi*k/n;P.append(cam[i]+r[i]*(np.cos(w)*a+np.sin(w)*b))
    F=[]
    for i in range(m if cerrado else m-1):
        for k in range(n): A,B,Cc,D=i*n+k,i*n+(k+1)%n,((i+1)%m)*n+(k+1)%n,((i+1)%m)*n+k;F+=[[A,B,Cc],[A,Cc,D]]
    if tapas and not cerrado:
        for k in range(1,n-1): F+=[[0,k+1,k],[(m-1)*n,(m-1)*n+k,(m-1)*n+k+1]]
    T,N=malla(P,F)
    # hacia afuera
    ce=np.array([cam[np.argmin(np.linalg.norm(cam-t.mean(0),axis=1))] for t in T]);fn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0])
    if (np.einsum('ij,ij->i',fn,T.mean(1)-ce)>0).mean()<.5: T=T[:,::-1];N=-N[:,::-1]
    return T,N
def caja(ce,ta,r=.03,R=None,n=2):
    """caja acolchada: esfera subdividida empujada a las esquinas"""
    h=np.array(ta)/2-r;P=[];F=[];cuad=[(0,1,2),(1,2,0),(2,0,1)]
    g=np.r_[np.linspace(-1,0,n+1),np.linspace(0,1,n+1)];lado=np.r_[np.full(n+1,-1),np.full(n+1,1)];L=len(g)
    for a,b,cc in cuad:
        for s in(1,-1):
            o0=len(P)
            for i in range(L):
                for j in range(L):
                    v=np.zeros(3);v[cc]=s;v[a]=np.tan(g[i]*np.pi/4) if lado[i]*g[i]>0 else 0;v[b]=np.tan(g[j]*np.pi/4) if lado[j]*g[j]>0 else 0
                    u=v/np.linalg.norm(v);q=np.zeros(3);q[cc]=s*h[cc];q[a]=lado[i]*h[a];q[b]=lado[j]*h[b];P.append(q+u*r)
            for i in range(L-1):
                for j in range(L-1):
                    A,B,Cq,D=o0+i*L+j,o0+(i+1)*L+j,o0+(i+1)*L+j+1,o0+i*L+j+1;F+=[[A,B,Cq],[A,Cq,D]] if s>0 else [[A,Cq,B],[A,D,Cq]]
    P=np.array(P)
    if R is not None: P=P@np.array(R).T
    return malla(P+np.array(ce),F)
def rotz(a): s,q=np.sin(a),np.cos(a);return np.array([[q,-s,0],[s,q,0],[0,0,1.]])
def torno(perf,n=22):
    """perfil (r,z) alrededor de z"""
    perf=np.array(perf);P=[(r*np.cos(2*np.pi*k/n),r*np.sin(2*np.pi*k/n),z) for r,z in perf for k in range(n)];F=[]
    for i in range(len(perf)-1):
        for k in range(n): A,B,Cq,D=i*n+k,i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k;F+=[[A,B,Cq],[A,Cq,D]]
    return malla(P,F,cr=40)
# ---- normales de lo que viene de Tripo: de la malla original, la cara más cercana que mire igual
o_ar=a['ar'];KD=cKDTree(C3);NF=nm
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
def normales(P,F):
    T=P[F];fn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);l=np.linalg.norm(fn,axis=1);k=l>1e-9;T=T[k];fn=fn[k]/l[k,None]
    q=(T*.9+T.mean(1,keepdims=True)*.1).reshape(-1,3);ds,ix=KD.query(q,24);f3=np.repeat(fn,3,0);dt=np.einsum('ikj,ij->ik',NF[ix],f3)
    w=np.where(dt>.6,1/(ds+.002)**2*dt,0)*o_ar[ix];s=w.sum(1);n=np.einsum('ik,ikj->ij',w,NF[ix])/(s[:,None]+1e-30);n=np.where((s>0)[:,None],n,f3);n=n+.15*f3;n/=np.linalg.norm(n,axis=1,keepdims=True)
    return T,agrupa(T,n.reshape(-1,3,3),np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]))
def junta(l): return np.concatenate([x[0][0] for x in l]),np.concatenate([x[0][1] for x in l]),np.concatenate([np.full(len(x[0][0]),x[1]) for x in l])
# ---- piezas
o=contorno(0,6);oo=np.c_[xv(o[:,0],o[:,1])-.008,o[:,1],o[:,0]]
w0=np.array([.99,1.035,0.]);w1=np.array([xv(-.15,1.18)+.026,1.18,-.15]);w2=np.array([xv(-.225,1.257)+.012,1.257,-.225]);wa=np.array([xv(-.1,1.12)+.012,1.12,-.1]);wb=np.array([xv(-.30,1.345)+.012,1.345,-.30])
cuerpo=[(normales(d['BP'],d['BF']),ORIG),
 (tubo(oo,.017,6,cerrado=True,up=(1,0,0)),GOMA),
 (tubo([w0,w1,w2],[.008,.007,.005],4),NEGRO),(tubo([wa,(wa+wb)/2,wb],[.005,.008,.004],4),NEGRO),
 (caja((-.80,.945,0),(.085,.32,1.13),.035,rotz(.12)),VINIL),
 (caja((.655,.945,-.27),(.035,.13,.20),.014,None,1),AMAR),
 (tubo([(.80,1.035,0),(.715,1.075,0)],[.062,.066],14),RELOJ),
]
# manubrio: eje inclinado; todo relativo a su base
BM=np.array([.66,.60,0.]);TM=np.array([.545,.995,0.]);e=(TM-BM)/np.linalg.norm(TM-BM)
g=[(tubo([BM,TM-e*.03],.021,8),NEGRO),(caja(TM+np.array([.005,.0,0]),(.075,.065,.17),.022,rotz(.28),1),NEGRO)]
for s in(1,-1):
    g+=[(tubo([TM+(0,.006,s*.07),TM+(-.012,.012,s*.17),TM+(-.022,.016,s*.20)],.012,7),METAL),
        (tubo([TM+(-.022,.016,s*.195),TM+(-.032,.018,s*.225),TM+(-.055,.018,s*.33)],[.021,.018,.018],8),PUNO),
        (tubo([TM+(.012,.012,s*.19),TM+(.022,.006,s*.24),TM+(-.012,.004,s*.33)],[.006,.006,.005],5),METAL)]
r=.217;h=.0625
perf=[(.0,.036),(.04,.036),(.043,.024),(.092,.02),(.104,.034),(.128,.05),(.138,h-.004),(.182,h),(.205,h*.9),(r,h*.62)]
perf=perf+[(q,-z) for q,z in perf[::-1]]
rueda=[(torno(perf,24),LLANTA)]
rueda[0]=((rueda[0][0][0][:, ::-1],-rueda[0][0][1][:, ::-1]),LLANTA) if np.einsum('ij,ij->i',np.cross(rueda[0][0][0][:,1]-rueda[0][0][0][:,0],rueda[0][0][0][:,2]-rueda[0][0][0][:,0]),rueda[0][0][0].mean(1)).mean()<0 else rueda[0]
hor=[(normales(d['HP'],d['HF']),ORIG)]
PZ={'body':junta(cuerpo),'fork':junta(hor),'bar':junta(g),'wheel':junta(rueda)}
if __name__=='__main__':
    # versión de lejos: todo junto, más liviano
    k=np.load('w1/cortado.npz');fa=fs.simplify(k['W'].astype(np.float32),k['FW'].astype(np.int32),target_count=1500,agg=6);fh=fs.simplify(k['HP'].astype(np.float32),k['HF'].astype(np.int32),target_count=150,agg=6)
    rl=torno([(.0,.045),(.13,.045),(.14,h),(r,h*.8),(r,-h*.8),(.0,-h)],10)
    if np.einsum('ij,ij->i',np.cross(rl[0][:,1]-rl[0][:,0],rl[0][:,2]-rl[0][:,0]),rl[0].mean(1)).mean()<0: rl=(rl[0][:,::-1],-rl[1][:,::-1])
    far=[(normales(fa[0].astype(float),fa[1]),ORIG),(normales(fh[0].astype(float),fh[1]),ORIG),(caja((-.80,.945,0),(.085,.32,1.13),.03,rotz(.12),1),VINIL)]
    for sg in(1,-1): far.append((tubo([(-.062,.8,.585*sg),(-.062,1.6,.50*sg)],.012,4,tapas=False),NEGRO))
    for x,y,z,s in((1.159,.212,0,1),(-.926,.212,.612,1),(-.926,.212,-.612,-1)):
        T,N=rl[0].copy(),rl[1].copy()
        if s<0: T[...,2]*=-1;N[...,2]*=-1;T=T[:,::-1];N=N[:,::-1]
        far.append(((T+np.array([x,y,z]),N),10 if s>0 else 11))
    PZ['far']=junta(far)
    # corregido: bajo el piso y otras caras que casi no se ven ocupan menos dibujo
    def baja(T,N,L,nom):
        c=T.mean(1);n=N.mean(1);return (L==ORIG)&(nom=='body')&(((n[:,1]<-.5)&(c[:,1]<.5))|((c[:,1]>1.25)&(n[:,1]<-.6)&(abs(c[:,2])<.6))|((c[:,1]<.33)&(c[:,0]<-.4)&(abs(c[:,2])<.55)))
    for dens in range(300,150,-6):
     at=xatlas.Atlas();orden=[]
     for nom,(T,N,L) in PZ.items():
         b=baja(T,N,L,nom)
         for m,es in((~b,{'far':.32,'wheel':1.7,'bar':1.2}.get(nom,1)),(b,.4)):
             if not m.any(): continue
             t,nn,ll=T[m],N[m],L[m];key=np.c_[np.round(t.reshape(-1,3)*2e4),np.round(nn.reshape(-1,3)*60)].astype(np.int64);u,i,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);p=t.reshape(-1,3)[i];n=nn.reshape(-1,3)[i];f=inv.reshape(-1,3).astype(np.uint32)
             at.add_mesh((p*es).astype(np.float32),f,n.astype(np.float32));orden.append((nom,p,n,f,ll))
     co=xatlas.ChartOptions();co.max_iterations=3;co.normal_seam_weight=1.;co.max_cost=4.;po=xatlas.PackOptions();po.texels_per_unit=dens;po.resolution=2048;po.padding=4;po.bilinear=True;po.bruteForce=False
     at.generate(co,po);print('atlas',at.width,at.height,'hojas',at.atlas_count,'cartas',at.chart_count,'uso',at.utilization,'px/m',at.texels_per_unit)
     if at.atlas_count==1: break
    sal={}
    for j,(nom,p,n,f,ll) in enumerate(orden):
        vm,fi,uv=at[j];s=sal.setdefault(nom,[[],[],[],[],[],0]);s[0].append(p[vm]);s[1].append(n[vm]);s[2].append(uv);s[3].append(fi.astype(int)+s[5]);s[4].append(ll);s[5]+=len(vm)
    np.savez('w1/atlas.npz',WH=(at.width,at.height),**{f'{k}_{q}':np.concatenate(v[i]) for k,v in sal.items() for i,q in enumerate('PNUFL')})
    for k,v in sal.items(): print(k,'tris',sum(map(len,v[3])),'verts',v[5])
