# 2) Lo que comparten los dos camiones: partir en retazos lo de Tripo y copiarle el color a un dibujo nuevo, y las herramientas para lo que
# se arma a mano (cajas, tubos, tornos) con sus mosaicos en la esquina del mismo dibujo.
import os,json,numpy as np
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
from scipy.spatial import cKDTree
import base
from partes import dist
TEX=int(os.environ.get('TEX',2048));PAD=3;V3=lambda *a:np.array(a,float)
lin=lambda a:np.power(np.asarray(a,np.float32)/255,2.2);GRIS=222
AX=np.array([[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],float);PR=[(2,1),(2,1),(0,2),(0,2),(0,1),(0,1)]
def unir(n,a,b):
    lab=np.arange(n)
    while True:
        m=np.minimum(lab[a],lab[b]);q=lab.copy();np.minimum.at(q,a,m);np.minimum.at(q,b,m);q=q[q]
        if (q==lab).all(): return lab
        lab=q
def bari(u,v,t,x,y,ar):
    w0=((u[t,1]-x)*(v[t,2]-y)-(v[t,1]-y)*(u[t,2]-x))/ar[t];w1=((u[t,2]-x)*(v[t,0]-y)-(v[t,2]-y)*(u[t,0]-x))/ar[t];return np.stack([w0,w1,1-w0-w1],1)
def raster(u,v,h=0.):
    x0=np.floor(u.min(1)-.5).astype(int);x1=np.ceil(u.max(1)+.5).astype(int);y0=np.floor(v.min(1)-.5).astype(int);y1=np.ceil(v.max(1)+.5).astype(int)
    w=x1-x0+1;n=w*(y1-y0+1);t=np.repeat(np.arange(len(u)),n);c=np.r_[0,np.cumsum(n)];k=np.arange(len(t))-np.repeat(c[:-1],n)
    xx=x0[t]+k%w[t];yy=y0[t]+k//w[t];ar=(u[:,1]-u[:,0])*(v[:,2]-v[:,0])-(v[:,1]-v[:,0])*(u[:,2]-u[:,0]);ar=np.where(np.abs(ar)<1e-12,1e-12,ar)
    W=bari(u,v,t,xx+.5,yy+.5,ar);m=(W>=-h).all(1);return t[m],xx[m],yy[m],W[m]
def retazos(P):
    fn=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]);ar=np.linalg.norm(fn,axis=1)+1e-15;fn/=ar[:,None]
    _,E=np.unique(np.round(P.reshape(-1,3)*2e4),axis=0,return_inverse=True);E=E.ravel().reshape(-1,3)
    e=np.sort(np.concatenate([E[:,[0,1]],E[:,[1,2]],E[:,[2,0]]]),1);t=np.tile(np.arange(len(P)),3);o=np.lexsort((e[:,1],e[:,0]));s=(e[o][1:]==e[o][:-1]).all(1);A,B=t[o][:-1][s],t[o][1:][s]
    d=fn@AX.T;lab=d.argmax(1);n_=np.arange(len(P))
    for _ in range(12):
        v=np.zeros((len(P),6));np.add.at(v,(A,lab[B]),1);np.add.at(v,(B,lab[A]),1);v[n_,lab]+=.6;v[d<.42]=-1;n=v.argmax(1);n=np.where(v.max(1)>0,n,lab)
        if (n==lab).all(): break
        lab=n
    for tope in(.0004,.0015,.004):
        k=lab[A]==lab[B];g=unir(len(P),A[k],B[k]);ch=np.bincount(g,ar/2,len(P))[g]<tope;v=np.zeros((len(P),6))
        x=~k&ch[A]&(~ch[B]|(g[B]<g[A]));np.add.at(v,(g[A[x]],lab[B[x]]),1);x=~k&ch[B]&(~ch[A]|(g[A]<g[B]));np.add.at(v,(g[B[x]],lab[A[x]]),1)
        peor=np.full((len(P),6),9.);np.minimum.at(peor,g,d);v[peor<.10]=0;n=v[g].argmax(1);lab=np.where(v[g].max(1)>0,n,lab)
    capa=np.zeros(len(P),int)
    for _ in range(6):
        k=(lab[A]==lab[B])&(capa[A]==capa[B]);g=unir(len(P),A[k],B[k]);mov=0
        for l in range(6):
            m=np.nonzero(lab==l)[0]
            if not len(m): continue
            i,j=PR[l];dep=P[m].mean(1)@AX[l];tt,xx,yy,_w=raster(P[m][:,:,i]*250,P[m][:,:,j]*250);gg=g[m][tt]
            key=np.stack([gg,xx,yy],1);q=np.lexsort((-dep[tt],yy,xx,gg));key=key[q];tq=tt[q];seg=np.r_[False,(key[1:]==key[:-1]).all(1)]
            tap=np.bincount(tq[seg],minlength=len(m));tot=np.bincount(tq,minlength=len(m));mal=(tap>.35*tot)&(tap>=3);capa[m[mal]]+=1;mov+=mal.sum()
        if not mov: break
    k=(lab[A]==lab[B])&(capa[A]==capa[B]);return lab,unir(len(P),A[k],B[k]),fn,ar/2
def acomoda(CH,PZ,k,RW,RH,GR=4):
    from scipy.fft import rfft2,irfft2
    n=TEX//GR;L=[];pos={}
    for i,(pz,m,l,s) in enumerate(CH):
        a,b=PR[l];q=PZ[pz][m][...,:3][...,[a,b]];lo=q.min((0,1));u=(q-lo)*k*s+PAD+.5;w,h=np.ceil(u.max((0,1))+PAD).astype(int);w,h=(w+GR-1)//GR,(h+GR-1)//GR
        if min(w,h)<=3: M=np.ones((h,w),bool)
        else:
            _,xx,yy,_w=raster(u[...,0]/GR*2,u[...,1]/GR*2,.05);f=np.zeros((2*h+4,2*w+4),bool);f[yy.clip(0,2*h+1)+1,xx.clip(0,2*w+1)+1]=1;f=f|np.roll(f,1,0)|np.roll(f,-1,0);f=f|np.roll(f,1,1)|np.roll(f,-1,1);f=f|np.roll(f,1,0)|np.roll(f,-1,0)|np.roll(f,1,1)|np.roll(f,-1,1);M=f[1:2*h+1,1:2*w+1].reshape(h,2,w,2).any((1,3))
        L.append((M.sum(),i,M,lo))
    if sum(a for a,*_ in L)+RW*RH//GR**2>n*n*.93: return None
    L.sort(key=lambda r:(-max(r[2].shape)*(r[0]>60),-r[0]));oc=np.zeros((n,n),bool);oc[:-(-RH//GR),:-(-RW//GR)]=1
    for a,i,M,lo in L:
        best=None
        if a<=24 or min(M.shape)<=2:
            for rot in(0,1):
                Q=M.T if rot else M;h,w=Q.shape
                if max(h,w)>n: continue
                S=np.pad(oc.astype(np.int32).cumsum(0).cumsum(1),((1,0),(1,0)));li=(S[h:,w:]-S[:-h,w:]-S[h:,:-w]+S[:-h,:-w])==0
                if li.any(): j=np.argmax(li);y,x=divmod(int(j),li.shape[1]);best=(y,x,rot,Q);break
        else:
            fo=rfft2(oc.astype(np.float32),(n,n),workers=4)
            for rot in(0,1):
                Q=M.T if rot else M;h,w=Q.shape
                if h>n or w>n: continue
                q=np.zeros((n,n),np.float32);q[:h,:w]=Q;cr=irfft2(fo*np.conj(rfft2(q,workers=4)),(n,n),workers=4)[:n-h+1,:n-w+1];li=cr<.5
                if li.any():
                    y,x=np.nonzero(li);j=np.argmin(np.maximum(y+h,x+w)*4+y+x);r=(max(y[j]+h,x[j]+w),y[j],x[j],rot,Q)
                    if best is None or r[0]<best[0]: best=r
            if best: best=best[1:]
        if best is None: return None
        y,x,rot,Q=best;oc[y:y+Q.shape[0],x:x+Q.shape[1]]|=Q;pos[i]=(int(x)*GR,int(y)*GR,rot,lo)
    return pos
def normaliza(a): return a/(np.linalg.norm(a,axis=-1,keepdims=True)+1e-15)
class Modelo:
    def __init__(s,cual,D):
        s.cual=cual;s.D=D;s.P,s.N,s.UV,s.F,s.c=base.carga(cual);s.ID=s.c['ID'];s.LIN=D['LIN'];s.HJ={};s.EX={};s.PZ={};s.pend=[]
        s.TX=np.asarray(Image.open(f'{base.W}/{cual}-tex.png').convert('RGB'));s.rng=np.random.default_rng(5)
    # ---- mosaicos: imagen (alto,ancho,3) en 0..255, brillo, pintura (máscara) y cuánto alumbra de noche
    def hoja(s,n,im,gl=.12,mk=0,em=0,rep=False):
        im=np.asarray(im,np.float32)
        if im.ndim==1: im=np.tile(im[None,None],(12,12,1))
        h,w=im.shape[:2];q=np.zeros((h,w,6),np.float32);q[...,:3]=lin(im)
        for i,v in((3,gl),(4,mk),(5,em)): q[...,i]=v
        s.HJ[n]=q
    def reserva(s,RW):  # acomoda los mosaicos en estantes, con 3 puntos de borde repetido
        B=4;it=sorted(s.HJ.items(),key=lambda k:(-k[1].shape[0],-k[1].shape[1]));est=[];y=0;s.BOX={}
        for n,q in it:
            h,w=q.shape[0]+2*B,q.shape[1]+2*B
            for e in est:
                if e[1]+w<=RW and h<=e[2]: s.BOX[n]=(e[1]+B,e[0]+B,w-2*B,h-2*B);e[1]+=w;break
            else: s.BOX[n]=(B,y+B,w-2*B,h-2*B);est.append([y,w,h]);y+=h
        s.RW,s.RH=RW,y;print('mosaicos',RW,y)
    # ---- lo hecho a mano. Los triángulos guardan (mosaico, u, v) y la uv de verdad se pone al final
    def tri(s,k,p,uv,h,n=None):
        p=np.asarray(p,float);f=np.cross(p[1]-p[0],p[2]-p[0]);l=np.linalg.norm(f)
        if l<1e-10: return
        s.EX.setdefault(k,[]).append((p,np.tile(f/l,(3,1)) if n is None else np.asarray(n,float),np.asarray(uv,float),h))
    def quad(s,k,q,h,uv=(0,0,1,1),n=None,dos=False,gira=False):  # q: abajo izq, abajo der, arriba der, arriba izq, vistos de afuera
        q=np.asarray(q,float);u0,v0,u1,v1=uv;t=[(u0,v1),(u1,v1),(u1,v0),(u0,v0)]
        if gira: t=[(u0,v0),(u0,v1),(u1,v1),(u1,v0)]
        for a in((0,1,2),(0,2,3)): s.tri(k,q[list(a)],[t[i] for i in a],h,None if n is None else [n[i] for i in a])
        if dos:
            for a in((2,1,0),(3,2,0)): s.tri(k,q[list(a)],[t[i] for i in a],h,None if n is None else [-np.asarray(n[i]) for i in a])
    def caja(s,k,x,y,z,h,sin='',uv=None,caras={}):  # sin: caras que no hacen falta (x X y Y z Z = la de menos y la de más)
        (x0,x1),(y0,y1),(z0,z1)=[sorted(a) for a in(x,y,z)];C={'Z':[(x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)],'z':[(x1,y0,z0),(x0,y0,z0),(x0,y1,z0),(x1,y1,z0)],'X':[(x1,y0,z1),(x1,y0,z0),(x1,y1,z0),(x1,y1,z1)],'x':[(x0,y0,z0),(x0,y0,z1),(x0,y1,z1),(x0,y1,z0)],'Y':[(x0,y1,z1),(x1,y1,z1),(x1,y1,z0),(x0,y1,z0)],'y':[(x0,y0,z0),(x1,y0,z0),(x1,y0,z1),(x0,y0,z1)]}
        for c,q in C.items():
            if c in sin: continue
            q=np.array(q,float);hh=caras.get(c,h)
            if callable(hh): hh(s,k,q)
            else: s.quad(k,q,hh,uv or (0,0,1,1))
    def tabla(s,k,x,y,z,h='tabla',nt=8,LT=2.6,sin='',f=None):  # caja de madera: cada cara toma una tabla del mosaico, con la veta a lo largo
        i=s.rng.integers(nt) if f is None else f;o=s.rng.random()
        def cara(s_,k_,q):
            a,b=np.linalg.norm(q[1]-q[0]),np.linalg.norm(q[3]-q[0]);l=max(a,b);du=min(1,l/LT);u=o*(1-du);v0,v1=(i+.04)/nt,(i+.96)/nt
            if min(a,b)<.035: v0,v1=(i+.35)/nt,(i+.65)/nt
            s_.quad(k_,q,h,(u,v0,u+du,v1),gira=b>a)
        s.caja(k,x,y,z,h,sin,caras={c:cara for c in 'xXyYzZ'})
    def tubo(s,k,pts,r,n,h,tapas=False,uv=(0,0,1,1),cierra=False):
        pts=np.array(pts,float);m=len(pts);d=np.array([normaliza((pts[(i+1)%m]-pts[i-1]) if cierra or 0<i<m-1 else pts[min(i+1,m-1)]-pts[max(i-1,0)]) for i in range(m)])
        a=V3(0,1,0) if abs(d[0][1])<.8 else V3(1,0,0);R=[];
        r=np.broadcast_to(r,(m,))
        for i in range(m): e1=normaliza(np.cross(d[i],a));a=normaliza(np.cross(e1,d[i]));t=np.arange(n)*2*np.pi/n;w=np.cos(t)[:,None]*e1+np.sin(t)[:,None]*a;R.append((pts[i]+w*r[i],w))
        for i in range(m if cierra else m-1):
            (A,na),(B,nb)=R[i],R[(i+1)%m]
            for j in range(n):
                l=(j+1)%n;s.quad(k,[A[l],A[j],B[j],B[l]],h,uv,n=[na[l],na[j],nb[j],nb[l]])
        if tapas and not cierra:
            for (A,_),g in((R[0],1),(R[-1],-1)):
                for j in range(1,n-1): q=[A[0],A[j],A[j+1]][::g];s.tri(k,q,[(.5,.5)]*3,h)
    def torno(s,k,perf,n,h,cen=(0,0,0),eje='z',uv=None,sg=1,suave=None):  # perf: lista de (radio, a lo largo del eje); de afuera hacia atrás
        t=(np.arange(n)+.5)*2*np.pi/n;E={'z':(V3(1,0,0),V3(0,1,0),V3(0,0,1)),'y':(V3(0,0,1),V3(1,0,0),V3(0,1,0)),'x':(V3(0,1,0),V3(0,0,1),V3(1,0,0))}[eje];M=lambda r,z,a:np.array(cen)+r*(np.cos(a)*E[0]+np.sin(a)*E[1])+z*E[2]
        perf=[p if len(p)>2 else (*p,h) for p in perf];nn=[]
        for i in range(len(perf)-1): dr,dz=perf[i+1][0]-perf[i][0],perf[i+1][1]-perf[i][1];nn.append(np.array([-dz,dr])/(np.hypot(dr,dz)+1e-9))
        for i in range(len(perf)-1):
            (r0,z0,_),(r1,z1,hh)=perf[i],perf[i+1];nr=nn[i];nA=nr if i==0 or nn[i-1]@nr<.6 else nr+nn[i-1];nB=nr if i==len(nn)-1 or nn[i+1]@nr<.6 else nr+nn[i+1]
            for j in range(n):
                a,b=t[j],t[(j+1)%n];w=lambda q,g:normaliza(q[0]*(np.cos(g)*E[0]+np.sin(g)*E[1])+q[1]*E[2])
                P_=[M(r0,z0,a),M(r1,z1,a),M(r1,z1,b),M(r0,z0,b)];N_=[w(nA,a),w(nB,a),w(nB,b),w(nA,b)]
                T_=[(0,0),(0,1),(1,1),(1,0)] if uv is None or hh!=h else [uv(r,g) for r,g in((r0,a),(r1,a),(r1,b),(r0,b))]
                for q in((0,1,2),(0,2,3)):
                    q=list(q);p=np.array([P_[x] for x in q]);m=np.array([N_[x] for x in q])
                    if np.cross(p[1]-p[0],p[2]-p[0])@m.mean(0)<0: q=q[::-1]
                    s.tri(k,[P_[x] for x in q],[T_[x] for x in q],hh,[N_[x] for x in q])
    # ---- lo que se ve al abrir una puerta: un túnel oscuro con la forma de la puerta, los asientos, el tablero y el volante; y el canto de las latas
    def cabina(s,asiento,espaldar,tablero,volante,ys,zmin):
        for n,c,g in(('fondo',(21,21,22),.05),('asiento',(70,52,40),.10),('tablero',(36,36,37),.12),('goma',(23,23,24),.15)): s.hoja(n,c,g)
        dr=s.D['doorRV'][s.D['doorRF']].reshape(-1,3);yy=np.linspace(dr[:,1].min(),dr[:,1].max(),24);zz=[np.quantile(dr[np.abs(dr[:,1]-y)<.08,2],.6) for y in yy];s.piel=lambda y:np.interp(y,yy,zz)
        LIN=s.LIN;c=(LIN.max(0)+LIN.min(0))/2;h=(LIN.max(0)-LIN.min(0))/2;LG=c+(LIN-c)*(1+.02/h);R=[]
        for a,b in zip(LG,np.roll(LG,-1,0)): n=max(1,int(np.hypot(*(b-a))/.45));R+=[a+(b-a)*j/n for j in range(n)]
        area=sum(R[i][0]*R[(i+1)%len(R)][1]-R[(i+1)%len(R)][0]*R[i][1] for i in range(len(R)))
        for g in(1,-1):
            z=lambda p:float(s.piel(p[1]))-.014
            for i in range(len(R)): a,b=R[i],R[(i+1)%len(R)];q=[(*a,g*z(a)),(*b,g*z(b)),(*b,0),(*a,0)];s.quad('body',q if (area>0)==(g>0) else q[::-1],'fondo')
            def corte(y):
                Y_=min(max(y,LIN[:,1].min()+.01),LIN[:,1].max()-.01)+1.7e-6;x=[a[0]+(b[0]-a[0])*(Y_-a[1])/(b[1]-a[1]) for a,b in zip(LIN,np.roll(LIN,-1,0)) if (a[1]-Y_)*(b[1]-Y_)<0];return min(x)-.02,max(x)+.02
            for y0,y1 in zip(ys,ys[1:]): a,b=corte(y0),corte(y1);z0,z1=[g*(float(s.piel(y))-.038) for y in(y0,y1)];q=[(a[0],y0,z0),(a[1],y0,z0),(b[1],y1,z1),(b[0],y1,z1)];s.quad('doorR' if g>0 else 'doorL',q[::-1] if g>0 else q,'tablero' if y1<ys[len(ys)//2+1] else 'fondo')
        s.caja('body',asiento[0],asiento[1],(-zmin,zmin),'asiento','y');s.caja('body',espaldar[0],espaldar[1],(-zmin,zmin),'asiento','y');s.caja('body',tablero[0],tablero[1],(-zmin,zmin),'tablero')
        c=V3(*volante);e1,e2=V3(0,0,1),V3(.5,.866,0);t=np.arange(12)*2*np.pi/12;s.tubo('body',[c+.21*(np.cos(a)*e1+np.sin(a)*e2) for a in t],.012,3,'goma',cierra=True);s.quad('body',[c-e1*.2-e2*.02,c+e1*.2-e2*.02,c+e1*.2+e2*.02,c-e1*.2+e2*.02],'goma',dos=True)
        s.tubo('body',[c,c+V3(.25,-.22,0)],.02,3,'goma')
        for k in('body','doorR','doorL'):
            V_,F_=np.unique(np.round(s.D[k+'V'],6),axis=0,return_inverse=True);F_=F_.ravel()[s.D[k+'F']];e=np.concatenate([F_[:,[0,1]],F_[:,[1,2]],F_[:,[2,0]]]);cu=Counter(map(tuple,e.tolist()))
            for a,b in cu:
                if (b,a) in cu: continue
                q=V_[[a,b]];m=q.mean(0)
                if abs(m[2])<.5 or (np.abs(dist(q[:,:2],LIN))>.03).any(): continue
                d=V3(0,0,-np.sign(m[2])*(.06 if k=='body' else .036));s.quad(k,[q[1],q[0],q[0]+d,q[1]+d],'fondo')
    # ---- ruedas redondas al torno, con la cara copiada de la de Tripo
    def cara(s,n,x,zz,ex,ry,px=300,osc=1.):
        from ras import dibuja
        C=s.P[s.F].mean(1);m=(np.hypot((C[:,0]-x)*ry/ex,C[:,1]-ry)<ry*1.03)&(C[:,2]>zz[0])&(C[:,2]<zz[1]);P=s.P.copy();P[:,0]=(P[:,0]-x)*ry/ex;P[:,1]-=ry
        im=np.asarray(dibuja(P,s.N,s.UV,s.F[m],s.TX,90,0,px,px,px/2/ry,(0,0,0),False,2,(9,9,9),luz=False)).astype(np.float32)
        y,xx=np.mgrid[:px,:px]+.5;y=1-y/px*2;xx=xx/px*2-1;r=np.hypot(xx,y);a=np.arctan2(y,xx);g=im.mean(2);o=g.copy();b=(r*50).astype(int)  # se quita la luz pintada: la parte de cada anillo que cambia una o dos veces por vuelta
        for i in range(52):
            k=(b==i);v=g[k];M=np.stack([np.ones(k.sum()),np.cos(a[k]),np.sin(a[k]),np.cos(2*a[k]),np.sin(2*a[k])],1)
            if k.sum()<30: continue
            w=np.abs(v-np.median(v))<45;co=np.linalg.lstsq(M[w],v[w],rcond=None)[0];o[k]=v-M[:,1:]@co[1:]
        o=np.clip(o,6,225)
        s.hoja(n,np.repeat(o[...,None],3,2)*osc,np.where((r<.60)&(o>60),.55,.06))
    # ---- arma todo
    def color(s,p,n):
        f=s.ARB.query(np.c_[p,n*.02],k=8,workers=-1,eps=.1)[1];T=s.P[s.F[f]];a=T[:,:,0];e1=T[:,:,1]-a;e2=T[:,:,2]-a;q=p[:,None]-a;d11=(e1*e1).sum(-1);d12=(e1*e2).sum(-1);d22=(e2*e2).sum(-1);q1=(q*e1).sum(-1);q2=(q*e2).sum(-1);D_=d11*d22-d12*d12+1e-18
        w1=(d22*q1-d12*q2)/D_;w2=(d11*q2-d12*q1)/D_;w=np.clip(np.stack([1-w1-w2,w1,w2],-1),0,None);w/=w.sum(-1,keepdims=True);r=((np.einsum('ijk,ijkl->ijl',w,T)-p[:,None])**2).sum(-1)+((s.QN[f]*n[:,None]).sum(-1)<.3)*1e-3
        k=r.argmin(1);i=np.arange(len(p));uv=np.einsum('ik,ikl->il',w[i,k],s.UV[s.F[f[i,k]]]);H,W_=s.TX.shape[:2];x=(uv[:,0]*W_-.5).clip(0,W_-1.001);y=(uv[:,1]*H-.5).clip(0,H-1.001);X,Y=x.astype(int),y.astype(int);x=(x-X)[:,None];y=(y-Y)[:,None]
        return ((s.TX[Y,X]*(1-x)+s.TX[Y,X+1]*x)*(1-y)+(s.TX[Y+1,X]*(1-x)+s.TX[Y+1,X+1]*x)*y).astype(np.float32)
    def hornea(s,densidad,pinta,KS,far=.33):  # densidad(pieza,centro,cara) -> puntos por metro relativos
        QN=normaliza(s.N[s.F].mean(1));s.QN=QN;s.ARB=cKDTree(np.c_[s.P[s.F].mean(1),QN*.02].astype(np.float32),balanced_tree=False,compact_nodes=False);AN=cKDTree(np.c_[s.P,s.N*.03],balanced_tree=False,compact_nodes=False)
        def normales(T):
            fn=normaliza(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]));c=T.mean(1,keepdims=True);q=(T*.96+c*.04).reshape(-1,3);f=np.repeat(fn,3,0)
            d,i=AN.query(np.c_[q,f*.03],k=6,workers=-1);n=s.N[i];w=(np.einsum('ijk,ik->ij',n,f)>.45)[...,None]/(d[...,None]+1e-3);o=normaliza((n*w).sum(1)+f*1e-6);return o.reshape(T.shape)
        PZ={}
        for k in('body','doorR','doorL','far'): T=s.D[k+'V'][s.D[k+'F']];PZ[k]=np.concatenate([T,normales(T),np.zeros(T.shape[:2]+(2,))],-1)
        CH=[]
        for pz,T in PZ.items():
            lab,g,fn,ar=retazos(T[...,:3]);C=T[...,:3].mean(1)
            for q in np.unique(g):
                m=np.nonzero(g==q)[0];l=lab[m[0]];c=(C[m]*ar[m][:,None]).sum(0)/ar[m].sum();d=densidad(pz,c,l);CH.append((pz,m,l,d*far if pz=='far' else d))
        print('retazos',len(CH))
        for K in KS:
            POS=acomoda(CH,PZ,K,s.RW,s.RH)
            if POS: break
        print('puntos por metro',K,flush=True);J=[]
        for i,(pz,mm,l,d) in enumerate(CH):
            a,b=PR[l];T=PZ[pz][mm];x,y,rot,lo=POS[i];uv=(T[...,[a,b]]-lo)*K*d+PAD+.5
            if rot: uv=uv[...,::-1]
            uv=uv+[x,y];T[...,6:8]=uv/TEX;PZ[pz][mm]=T;t,xx,yy,w=raster(uv[...,0],uv[...,1],.08);ok=(xx>=0)&(yy>=0)&(xx<TEX)&(yy<TEX);t,xx,yy,w=t[ok],xx[ok],yy[ok],w[ok]
            p=np.einsum('ij,ijk->ik',w,T[t][...,:6]);p[:,3:]=normaliza(p[:,3:]);J.append((yy,xx,p,np.full(len(p),{'body':0,'doorR':1,'doorL':1,'far':3}[pz])))
        yy,xx,p,pi=(np.concatenate([j[i] for j in J]) for i in range(4))
        with ThreadPoolExecutor(4) as e: sr=np.concatenate(list(e.map(lambda a:s.color(p[a:a+200000,:3],p[a:a+200000,3:]),range(0,len(p),200000))))
        c,g,mk,em=pinta(p,sr,pi);n=np.array([len(j[0]) for j in J]);o=np.argsort(np.repeat(n,n),kind='stable')
        B=np.zeros((TEX,TEX,6),np.float32);LL=np.zeros((TEX,TEX),bool);yy,xx=yy[o],xx[o];B[yy,xx]=np.c_[c,g,mk,em][o];LL[yy,xx]=1
        for k,q in s.HJ.items():
            x,y,w,h=s.BOX[k];e=4;B[y-e:y+h+e,x-e:x+w+e]=np.pad(q,((e,e),(e,e),(0,0)),'edge');LL[y-e:y+h+e,x-e:x+w+e]=1
        print('imagen usada %.0f %%'%(LL.mean()*100));ok=LL.copy()
        for _ in range(24):
            if ok.all(): break
            S=np.zeros_like(B);n=np.zeros(ok.shape,np.float32)
            for dy,dx in((0,1),(0,-1),(1,0),(-1,0)): o=np.roll(ok,(dy,dx),(0,1));S+=np.roll(B,(dy,dx),(0,1))*o[...,None];n+=o
            nw=~ok&(n>0);B[nw]=S[nw]/n[nw][:,None];ok|=nw
        s.B=B;s.PZ=PZ
    def guarda(s,OUT,extra,fab=(222,)*3):
        os.makedirs(OUT,exist_ok=True);B=s.B;q=np.round(np.clip(B[...,4].reshape(TEX//2,2,TEX//2,2).mean((1,3)),0,1)*15)/15;q=np.asarray(Image.fromarray(q.astype(np.float32)).resize((TEX,TEX),Image.BILINEAR))[...,None];fa=lin(fab)/lin(GRIS)
        k=(q>.01)&(q<.99);B[...,:3]=np.where(k,np.clip(B[...,:3]*(1-B[...,4:5]+B[...,4:5]*fa)/(1-q+q*fa),0,1),B[...,:3]);c1=np.clip(np.power(np.clip(B[...,:3],0,1),1/2.2)*255+.5,0,255).astype(np.uint8);m1=np.zeros((TEX//2,TEX//2,3),np.uint8)
        for i,j in((0,4),(1,3),(2,5)): m1[...,i]=np.round(np.clip(B[...,j].reshape(TEX//2,2,TEX//2,2).mean((1,3)),0,1)*15)*17
        Image.fromarray(c1).save(f'{OUT}/{s.ID}.png');Image.fromarray(c1).save(f'{OUT}/{s.ID}.webp',quality=86,method=6);Image.fromarray(m1).save(f'{OUT}/{s.ID}-m.webp',lossless=True,quality=100,method=6)
        for k,L in s.EX.items():
            T=np.zeros((len(L),3,8))
            for i,(p,n,uv,h) in enumerate(L): x,y,w,al=s.BOX[h];T[i,:,:3]=p;T[i,:,3:6]=n;T[i,:,6]=(x+.5+np.clip(uv[:,0],0,1)*(w-1))/TEX;T[i,:,7]=(y+.5+np.clip(uv[:,1],0,1)*(al-1))/TEX
            s.PZ[k]=np.concatenate([s.PZ[k],T]) if k in s.PZ else T
        o={k:np.asarray(v,np.float32) for k,v in s.PZ.items()};np.savez(OUT+'/piezas.npz',**o);print({k:len(v) for k,v in o.items()})
        todo=np.concatenate([o[k][...,:3].reshape(-1,3) for k in('body','doorL','doorR')]);a,b=todo.min(0),todo.max(0);print('caja',a.round(3),b.round(3))
        json.dump(dict(id=s.ID,**extra,L=round(float(b[0]-a[0]),3),W=round(float(b[2]-a[2]),3),H=round(float(b[1]),3),tex=1),open(OUT+'/meta.json','w'));part={}
        for k,v in o.items():
            q=v.reshape(-1,8);r=np.c_[np.round(q[:,:3]*1e5),np.round(q[:,3:6]*40),np.round(q[:,6:]*2**14)];_,i,inv=np.unique(r,axis=0,return_index=True,return_inverse=True);q=q[i];part[k]=dict(P=q[:,:3].round(5).tolist(),N=q[:,3:6].round(4).tolist(),U=q[:,6:].round(6).tolist(),F=inv.ravel().reshape(-1,3).tolist())
        json.dump(part,open(OUT+'/partes.json','w'))
def media(p,v,k,vec=60,na=200000,nc=22000):  # el tono de la vecindad de cada punto
    rng=np.random.default_rng(1);a=rng.choice(k,min(len(k),na),False);t=cKDTree(p[a,:3]);ce=a[:nc];me=np.median(v[a][t.query(p[ce,:3],k=min(vec,len(a)),workers=-1)[1]],1);e,i=cKDTree(p[ce,:3]).query(p[k,:3],k=4,workers=-1);w=1/(e+.01);return (me[i]*w).sum(1)/w.sum(1)
def veta(w,h,col,rng,tono=1.):  # una tabla con su veta, los bordes oscuros
    from scipy.ndimage import gaussian_filter as gf
    a=gf(rng.normal(size=(h,w)),(.8,30));a/=a.std();b=gf(rng.normal(size=(h,w)),(3,90));b/=b.std();c=gf(rng.normal(size=(h,w)),(.5,9));c/=c.std();q=np.clip(1+.030*a+.045*b+.015*c,.6,1.25)*tono*(1+rng.normal()*.045)
    y=np.minimum(np.arange(h),np.arange(h)[::-1]);q*=np.where(y==0,.42,np.where(y==1,.72,1))[:,None];return q[...,None]*np.array(col,float)
def tablas(n,w,h,col,rng): return np.concatenate([veta(w,h,col,rng) for _ in range(n)])
LETRA=dict(F=[[(0,0),(.26,0),(.26,1),(0,1)],[(.26,.76),(1,.76),(1,1),(.26,1)],[(.26,.38),(.82,.38),(.82,.62),(.26,.62)]],
 O=[[(0,.2),(.26,.28),(.26,.72),(0,.8)],[(.74,.28),(1,.2),(1,.8),(.74,.72)],[(0,.2),(.2,0),(.8,0),(1,.2),(.74,.28),(.70,.24),(.30,.24),(.26,.28)],[(.26,.72),(.30,.76),(.70,.76),(.74,.72),(1,.8),(.8,1),(.2,1),(0,.8)]],
 R=[[(0,0),(.26,0),(.26,1),(0,1)],[(.26,.76),(.70,.76),(.74,1),(.26,1)],[(.70,.76),(1,.85),(.88,.97),(.74,1)],[(.74,.55),(1,.55),(1,.85),(.70,.76)],[(.26,.36),(.80,.36),(1,.55),(.74,.58),(.26,.58)],[(.70,0),(1,0),(.76,.36),(.46,.36)]],
 D=[[(0,0),(.26,0),(.26,1),(0,1)],[(.26,.76),(.62,.76),(.76,1),(.26,1)],[(.26,0),(.76,0),(.62,.24),(.26,.24)],[(.76,0),(1,.24),(.74,.34),(.62,.24)],[(.74,.34),(1,.24),(1,.76),(.74,.66)],[(.62,.76),(.74,.66),(1,.76),(.76,1)]])
def abanico(p): return [(0,i,i+1) for i in range(1,len(p)-1)]
def rayo(T,eje,q,sg):  # el punto más salido de la malla mirando por un eje; q: (n,2) en los otros dos (orden x,y,z)
    o=[i for i in(0,1,2) if i!=eje];A=T[:,0][:,o];u=T[:,1][:,o]-A;v=T[:,2][:,o]-A;D=u[:,0]*v[:,1]-u[:,1]*v[:,0];D=np.where(abs(D)<1e-12,1e-12,D);w=np.asarray(q,float)[:,None]-A[None]
    a=(w[...,0]*v[:,1]-w[...,1]*v[:,0])/D;b=(u[:,0]*w[...,1]-u[:,1]*w[...,0])/D;x=T[:,0,eje]+a*(T[:,1,eje]-T[:,0,eje])+b*(T[:,2,eje]-T[:,0,eje]);return np.where((a>=-1e-6)&(b>=-1e-6)&(a+b<=1+1e-6),x*sg,-9).max(1)*sg
def redondo(M,k,h,cen,rx,ry,n,sg,T=None,alto=.006,cuadro=1.,x=None):  # un lente: disco (o cuadro redondeado) mirando hacia +X o -X, pegado a la malla
    t=(np.arange(n)+.5)*2*np.pi/n;c,s=np.cos(t),np.sin(t);f=1/np.power(np.abs(c)**(2/cuadro)+np.abs(s)**(2/cuadro),cuadro/2);z=np.r_[cen[1],cen[1]+rx*c*f];y=np.r_[cen[0],cen[0]+ry*s*f]
    X=np.full(n+1,x) if x is not None else rayo(T,0,np.c_[y,z],sg)
    X=X+sg*alto;P=np.c_[X,y,z];U=np.c_[.5+(z-cen[1])/rx/2,.5-(y-cen[0])/ry/2]
    for i in range(n): q=[0,1+i,1+(i+1)%n];q=q if (np.cross(P[q[1]]-P[0],P[q[2]]-P[0])[0]*sg>0) else q[::-1];M.tri(k,P[q],U[q],h)
