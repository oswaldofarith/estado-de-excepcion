# Contenedor de 40 pies hecho a mano con la foto que dio Tripo: esquineros, rieles, costillas de verdad y barras en las puertas.
import numpy as np
T_=.2785;LV=4.264;M=13;AD=M*T_/2;LX=LV+AD   # el de Tripo mide 8.53; se le meten 13 costillas más en el medio
H=2.584;Z=1.245;ESC={'hlado':.8,'hpuerta':.9,'htecho':.5}
# hojas de donde sale el dibujo: rectángulos planos (x del contenedor de Tripo)
def rect(a,b,c,d): P=np.array([a,b,c,d],float);F=np.array([(0,1,2),(0,2,3)]);T=P[F];n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);n/=np.linalg.norm(n,axis=1,keepdims=True);return T,np.repeat(n[:,None],3,1),np.full(2,9)
def hojas(): return {'hlado':rect((-LV,0,Z),(LV,0,Z),(LV,H,Z),(-LV,H,Z)),'hpuerta':rect((-LV,0,-Z),(-LV,0,Z),(-LV,H,Z),(-LV,H,-Z)),'htecho':rect((-LV,H,Z),(LV,H,Z),(LV,H,-Z),(-LV,H,-Z))}
J=1.0;V=8*T_
def tramos():   # [x0,x1] del nuevo -> corrimiento hacia el de Tripo
    o=[(-LX,-J-AD,AD)];x=-J-AD
    while x+V<J+AD-1e-6: o.append((x,x+V,-J-x));x+=V
    o+=[(x,J+AD,-J-x),(J+AD,LX,-AD)];return o
def arma(sal):
    """devuelve partes con P,N,U,F a partir de las hojas ya acomodadas en el atlas"""
    af={}
    for k in('hlado','hpuerta','htecho'):
        P,U=sal[k+'_P'],sal[k+'_U'];ej=(2,1) if k=='hpuerta' else (0,2) if k=='htecho' else (0,1);A=np.c_[P[:,ej[0]],P[:,ej[1]],np.ones(len(P))];af[k]=(ej,np.linalg.lstsq(A,U,rcond=None)[0])
    def uv(k,a,b): return np.array([a,b,1.])@af[k][1]
    out={}
    def nuevo(): return dict(P=[],N=[],U=[],F=[])
    def quad(m,P,U,n):
        P=np.array(P,float);n=np.array(n,float);n/=np.linalg.norm(n);b=len(m['P'])
        fn=np.cross(P[1]-P[0],P[2]-P[0]);m['P']+=list(P);m['N']+=[n]*4;m['U']+=list(U);q=[(0,1,2),(0,2,3)]
        m['F']+=[[b+i for i in (t if fn@n>0 else t[::-1])] for t in q]
    def lado(m,s,fino):
        X=lambda x:x if s>0 else -x   # el otro lado es el mismo dado vuelta
        zf=1.245;zh,zl=1.19,1.143;y0,y1=.245,2.475
        def tira(xa,xb,ya,yb,za,zb,c):   # cara en x·y con z que cambia en x
            n=np.array([-(zb-za),0,xb-xa]);n=n*np.array([1 if s>0 else -1,1,s]);quad(m,[(X(xa),ya,za*s),(X(xb),ya,zb*s),(X(xb),yb,zb*s),(X(xa),yb,za*s)],[uv('hlado',xa+c,ya),uv('hlado',xb+c,ya),uv('hlado',xb+c,yb),uv('hlado',xa+c,yb)],n)
        for x0,x1,c in tramos():
            if not fino: tira(x0,x1,0.03,H-.01,1.22,1.22,c);continue
            a,b=max(x0,-LX+.26),min(x1,LX-.26)
            tira(a,b,.03,y0,1.21,1.21,c);tira(a,b,y1,H-.02,1.24,1.24,c)
            a,b=round(a,5),round(b,5);q=set([a,b]);o=x0+c
            for i in range(-20,20):
                for f in(.053,.103,.170,.222):
                    x=i*T_+f-c
                    if a+.03<x<b-.03 : q.add(round(x,5))
            q=sorted(q)
            def zz(x,hacia):
                f=((x+c+hacia*1e-4)%T_);return np.interp(f,[0,.053,.103,.170,.222,T_],[zl,zl,zh,zh,zl,zl])
            for xa,xb in zip(q,q[1:]): tira(xa,xb,y0,y1,float(zz(xa,1)),float(zz(xb,-1)),c)
            for y,zr,ny in((y0,1.21,1),(y1,1.24,-1)): quad(m,[(X(a),y,1.143*s),(X(b),y,1.143*s),(X(b),y,zr*s),(X(a),y,zr*s)],[uv('hlado',a+c,y-ny*.02),uv('hlado',b+c,y-ny*.02),uv('hlado',b+c,y-ny*.04),uv('hlado',a+c,y-ny*.04)],(0,ny,0))
        if fino:
            for x0,x1,c in((-LX,-LX+.26,AD),(LX-.26,LX,-AD)):
                tira(x0,x1,0,H,zf,zf,c);xi=x1 if x0<0 else x0;e=.01 if x0<0 else -.01;quad(m,[(X(xi),y0,1.143*s),(X(xi),y1,1.143*s),(X(xi),y1,zf*s),(X(xi),y0,zf*s)],[uv('hlado',xi+c-e,y0),uv('hlado',xi+c-e,y1),uv('hlado',xi+c-3*e,y1),uv('hlado',xi+c-3*e,y0)],((1 if x0<0 else -1)*(1 if s>0 else -1),0,0))
    def techo(m,zt,b=.02):
        for x0,x1,c in tramos(): quad(m,[(x0,H-b,zt),(x1,H-b,zt),(x1,H-b,-zt),(x0,H-b,-zt)],[uv('htecho',x0+c,zt),uv('htecho',x1+c,zt),uv('htecho',x1+c,-zt),uv('htecho',x0+c,-zt)],(0,1,0))
    def cara(m,x,z0,z1,y0,y1,n): quad(m,[(x,y0,z0),(x,y0,z1),(x,y1,z1),(x,y1,z0)],[uv('hpuerta',z0,y0),uv('hpuerta',z1,y0),uv('hpuerta',z1,y1),uv('hpuerta',z0,y1)],(n,0,0))
    def frente(m,x):   # la punta que da a la cabina: lámina lisa con costillas
        U=lambda z,y:uv('hlado',z,y);quad(m,[(x,.24,-1.0),(x,.24,1.0),(x,2.47,1.0),(x,2.47,-1.0)],[U(-1,.24),U(1,.24),U(1,2.47),U(-1,2.47)],(1,0,0))
        for z0,z1,y0,y1,a,b,c,d in((-Z,Z,0,.24,-1,1,.05,.22),(-Z,Z,2.47,H,-1,1,2.49,2.56),(-Z,-1.0,.24,2.47,-4.25,-4.03,.24,2.47),(1.0,Z,.24,2.47,-4.25,-4.03,.24,2.47)): quad(m,[(x,y0,z0),(x,y0,z1),(x,y1,z1),(x,y1,z0)],[U(a,c),U(b,c),U(b,d),U(a,d)],(1,0,0))
    m=nuevo();lado(m,1,True);lado(m,-1,True);techo(m,1.24)
    xp=-LX+.055;cara(m,xp,-1.13,1.13,.13,2.47,-1);xf=-LX
    for z0,z1,y0,y1 in((-Z,Z,0,.13),(-Z,Z,2.47,H),(-Z,-1.13,.13,2.47),(1.13,Z,.13,2.47)): cara(m,xf,z0,z1,y0,y1,-1)
    for zc in(-.59,-.148,.148,.59):   # barras de las puertas
        w=.022;cara(m,xf+.005,zc-w,zc+w,.10,2.52,-1)
        for s in(1,-1): quad(m,[(xp,.10,zc+s*w),(xf+.005,.10,zc+s*w),(xf+.005,2.52,zc+s*w),(xp,2.52,zc+s*w)],[uv('hpuerta',zc+s*w*.8,.10),uv('hpuerta',zc+s*w*.4,.10),uv('hpuerta',zc+s*w*.4,2.52),uv('hpuerta',zc+s*w*.8,2.52)],(0,0,s))
    for q in(((xp,.13,-1.13),(xp,2.47,-1.13),(0,0,1)),((xp,.13,1.13),(xp,2.47,1.13),(0,0,-1)),((xp,.13,-1.13),(xp,.13,1.13),(0,1,0)),((xp,2.47,-1.13),(xp,2.47,1.13),(0,-1,0))):   # cantos del marco
        A,B,n_=q;quad(m,[A,B,(xf,)+B[1:],(xf,)+A[1:]],[uv('hpuerta',A[2]*.985,A[1]),uv('hpuerta',B[2]*.985,B[1]),uv('hpuerta',B[2]*1.02,B[1]),uv('hpuerta',A[2]*1.02,A[1])],n_)
    frente(m,LX);quad(m,[(-LX,.02,-1.2),(LX,.02,-1.2),(LX,.02,1.2),(-LX,.02,1.2)],[uv('hlado',a,b) for a,b in((-2,.1),(2,.1),(2,.2),(-2,.2))],(0,-1,0));out['cont']=m
    m=nuevo();lado(m,1,False);lado(m,-1,False);techo(m,1.22,.01);cara(m,-LX+.02,-1.22,1.22,.03,H-.01,-1);frente(m,LX-.02);out['contfar']=m
    return {k:{q:np.array(v) for q,v in m.items()} for k,m in out.items()}
