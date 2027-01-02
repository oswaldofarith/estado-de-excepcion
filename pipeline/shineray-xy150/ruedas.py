# Las ruedas, hechas a mano: llanta redonda con el dibujo de la de Tripo, aro negro con el filo pulido, cinco rayos dobles que se juntan a
# media altura y se abren en Y, el disco adelante a la izquierda, y atrás el piñón a la izquierda y el tambor a la derecha. Se arma un quinto
# de vuelta (así el dibujo ocupa la quinta parte) y se repite cinco veces. Cada triángulo: 3 puntos x (posición, normal), con el eje en 0.
import numpy as np
N=6;Q=2*np.pi/5  # gajos por quinto
def gira(T):  # que cada triángulo dé la cara hacia donde mira su normal
    T=np.array(T,float);n=np.cross(T[:,1,:3]-T[:,0,:3],T[:,2,:3]-T[:,0,:3]);m=np.linalg.norm(n,axis=1)>1e-10;T=T[m];n=n[m];k=(n*T[...,3:6].mean(1)).sum(1)<0;T[k]=T[k][:,::-1];return T
def torno(perf,fuera=True,n=N):  # perf: (z,r) en orden de -z a +z; fuera: mira hacia afuera del eje
    p=np.array(perf,float);d=np.diff(p,axis=0);nm=np.c_[-d[:,1],d[:,0]];nm/=np.linalg.norm(nm,axis=1)[:,None]+1e-12;q=np.zeros_like(p);q[:-1]+=nm;q[1:]+=nm;q/=np.linalg.norm(q,axis=1)[:,None]+1e-12
    if not fuera: q=-q
    a=np.linspace(-Q/2,Q/2,n+1);g=lambda i,j:np.r_[p[i,1]*np.cos(a[j]),p[i,1]*np.sin(a[j]),p[i,0],q[i,1]*np.cos(a[j]),q[i,1]*np.sin(a[j]),q[i,0]];T=[]
    for i in range(len(p)-1):
        for j in range(n): A,B,C,D=g(i,j),g(i+1,j),g(i+1,j+1),g(i,j+1);T+=[(A,B,C),(A,C,D)]
    return gira(np.array(T))
def llanta(b,R,r):  # b medio ancho, R radio, r radio del aro
    h=R-r;return torno([(-.80*b,r),(-.96*b,r+.24*h),(-b,r+.50*h),(-.86*b,r+.80*h),(-.50*b,r+.955*h),(0,R),(.50*b,r+.955*h),(.86*b,r+.80*h),(b,r+.50*h),(.96*b,r+.24*h),(.80*b,r)])
def filo(b,r): return np.concatenate([torno([(s*.80*b,r+.002),(s*.80*b,r-.010),(s*.70*b,r-.022)][::s],s>0) for s in(1,-1)])  # el borde pulido del aro, a los dos lados
def aro(b,r): return torno([(-.70*b,r-.022),(-.45*b,r-.036),(.45*b,r-.036),(.70*b,r-.022)],False)
def cubo(b,r): return torno([(-b,.010),(-b,r*.62),(-b*.72,r),(b*.72,r),(b,r*.62),(b,.010)],n=3)
def _cara(z,r0,r1,s,n=5):
    a=np.linspace(-Q/2,Q/2,n+1);g=lambda r,j:np.r_[r*np.cos(a[j]),r*np.sin(a[j]),z,0,0,s];T=[]
    for j in range(n): A,B,C,D=g(r0,j),g(r1,j),g(r1,j+1),g(r0,j+1);T+=[(A,B,C),(A,C,D)]
    return gira(T)
FILO=.0036
def barras(r0,r):  # un rayo son dos barras, cada una con (radio, corrimiento del centro, medio ancho, media hondura): salen del cubo, se juntan y se abren hasta el aro
    u=lambda t:r0+(r-.034-r0)*t;return [(u(0)-.006,.0228,.0080,.0140),(u(.50),.0098,.0070,.0120),(u(.64),.0098,.0070,.0118),(u(1)+.004,.0310,.0080,.0130)]
def _q(a,b,c,d,n): n=np.asarray(n,float);return [tuple(np.r_[p,n] for p in(a,b,c)),tuple(np.r_[p,n] for p in(a,c,d))]
def rayos(r0,r,simple=False):  # devuelve lo negro y lo pulido
    BARRA=barras(r0,r)
    N_,P_=[],[];f=0 if simple else FILO
    B=[BARRA[0],BARRA[1],BARRA[3]] if simple else BARRA
    for s in(1,-1):
        for (a0,o0,w0,h0),(r1,o1,w1,h1) in zip(B[:-1],B[1:]):
            y=lambda o,w,k:s*o+k*w;e=lambda o,w:[y(o,w,-1),y(o,w,-1)+f,y(o,w,1)-f,y(o,w,1)];a,b=e(o0,w0),e(o1,w1);t=np.array([r1-a0,s*(o1-o0)]);t/=np.hypot(*t)
            for z in((1,) if simple else(1,-1)):
                for i in((1,) if simple else range(3)): (N_ if i==1 else P_).extend(_q((a0,a[i],z*h0),(r1,b[i],z*h1),(r1,b[i+1],z*h1),(a0,a[i+1],z*h0),(0,0,z)))
            if simple: N_.extend(_q((a0,a[0],-h0),(r1,b[0],-h1),(r1,b[3],-h1),(a0,a[3],-h0),(0,0,-1)));continue
            for i,k in((0,-1),(3,1)): N_.extend(_q((a0,a[i],-h0),(r1,b[i],-h1),(r1,b[i],h1),(a0,a[i],h0),(-t[1]*k,t[0]*k,0)))
    if not simple:  # donde se juntan
        r0,o,w,h=BARRA[1];r1=BARRA[2][0];c=o-w
        for z in(1,-1): N_.extend(_q((r0,-c,z*(h-.002)),(r1,-c,z*(h-.002)),(r1,c,z*(h-.002)),(r0,c,z*(h-.002)),(0,0,z)))
        for r,k in((r0,-1),(r1,1)): N_.extend(_q((r,-c,-h),(r,c,-h),(r,c,h),(r,-c,h),(k,0,0)))
    return gira(N_),(gira(P_) if P_ else None)
def vueltas(T):  # el quinto, cinco veces; T puede traer más columnas (las del dibujo)
    R=[]
    for k in range(5):
        c,s=np.cos(k*Q),np.sin(k*Q);q=T.copy()
        for o in(0,3): q[...,o]=T[...,o]*c-T[...,o+1]*s;q[...,o+1]=T[...,o]*s+T[...,o+1]*c
        R.append(q)
    return np.concatenate(R)
