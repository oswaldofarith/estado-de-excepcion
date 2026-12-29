# Las ruedas, hechas a mano: llanta redonda con el dibujo de la de Tripo, aro negro de rayos, discos de freno y piñón. Se arma un cuarto de
# vuelta (así el dibujo ocupa la cuarta parte) y se repite cuatro veces. Cada triángulo: 3 puntos x (posición, normal), con el eje en 0.
import numpy as np
N=6;Q=np.pi/2  # gajos por cuarto
def torno(perf,fuera=True,n=N):  # perf: (z,r) en orden de -z a +z; fuera: mira hacia afuera del eje
    p=np.array(perf,float);d=np.diff(p,axis=0);nm=np.c_[-d[:,1],d[:,0]];nm/=np.linalg.norm(nm,axis=1)[:,None]+1e-12;q=np.zeros_like(p);q[:-1]+=nm;q[1:]+=nm;q/=np.linalg.norm(q,axis=1)[:,None]+1e-12
    if not fuera: q=-q
    a=np.linspace(-Q/2,Q/2,n+1);g=lambda i,j:np.r_[p[i,1]*np.cos(a[j]),p[i,1]*np.sin(a[j]),p[i,0],q[i,1]*np.cos(a[j]),q[i,1]*np.sin(a[j]),q[i,0]];T=[]
    for i in range(len(p)-1):
        for j in range(n): A,B,C,D=g(i,j),g(i+1,j),g(i+1,j+1),g(i,j+1);T+=[(A,B,C),(A,C,D)]
    return gira(np.array(T))
def gira(T):  # que cada triángulo dé la cara hacia donde mira su normal
    T=np.array(T,float);n=np.cross(T[:,1,:3]-T[:,0,:3],T[:,2,:3]-T[:,0,:3]);m=np.linalg.norm(n,axis=1)>1e-10;T=T[m];n=n[m];k=(n*T[...,3:6].mean(1)).sum(1)<0;T[k]=T[k][:,::-1];return T
def llanta(b,R,r):  # b medio ancho, R radio, r radio del aro
    h=R-r;return torno([(-.70*b,r),(-.93*b,r+.22*h),(-b,r+.48*h),(-.86*b,r+.78*h),(-.52*b,r+.95*h),(0,R),(.52*b,r+.95*h),(.86*b,r+.78*h),(b,r+.48*h),(.93*b,r+.22*h),(.70*b,r)])
def aro(b,r): return np.concatenate([torno([(-.70*b,r+.004),(-.72*b,r-.012),(-.30*b,r-.022),(.30*b,r-.022),(.72*b,r-.012),(.70*b,r+.004)],False)])
def cubo(b,r): return torno([(-b,.012),(-b,r),(-b*.55,r*.72),(b*.55,r*.72),(b,r),(b,.012)])
def rayos(b,r,rc,n=8):  # n por cuarto: salen del cubo en diagonal, uno a cada lado
    T=[];e=.0032
    for i in range(n):
        a=-Q/2+(i+.5)*Q/n;s=1 if i%2 else -1;c=a+(.42 if (i//2)%2 else -.42);A=np.array([rc*np.cos(c),rc*np.sin(c),s*b]);B=np.array([(r-.016)*np.cos(a),(r-.016)*np.sin(a),s*b*.18]);u=(B-A)/np.linalg.norm(B-A);v=np.cross(u,[0,0,1]);v/=np.linalg.norm(v);w=np.cross(u,v)
        O=[v*np.cos(t)+w*np.sin(t) for t in(np.pi/2,np.pi/2+2*np.pi/3,np.pi/2+4*np.pi/3)]
        for k in range(3):
            x,y=O[k],O[(k+1)%3];p=[np.r_[A+x*e,x],np.r_[B+x*e,x],np.r_[B+y*e,y],np.r_[A+y*e,y]];T+=[(p[0],p[1],p[2]),(p[0],p[2],p[3])]
    return gira(T)
def disco(z,r0,r1,g=.004):  # aro plano a la altura z, por los dos lados
    return np.concatenate([_cara(z+g/2,r0,r1,1),_cara(z-g/2,r0,r1,-1)])
def _cara(z,r0,r1,s,n=5):
    a=np.linspace(-Q/2,Q/2,n+1);g=lambda r,j:np.r_[r*np.cos(a[j]),r*np.sin(a[j]),z,0,0,s];T=[]
    for j in range(n): A,B,C,D=g(r0,j),g(r1,j),g(r1,j+1),g(r0,j+1);T+=[(A,B,C),(A,C,D)]
    return gira(T)
def vueltas(T):  # el cuarto, cuatro veces; T puede traer más columnas (las del dibujo)
    R=[]
    for k in range(4):
        c,s=[(1,0),(0,1),(-1,0),(0,-1)][k];q=T.copy()
        for o in(0,3): q[...,o]=T[...,o]*c-T[...,o+1]*s;q[...,o+1]=T[...,o]*s+T[...,o+1]*c
        R.append(q)
    return np.concatenate(R)
