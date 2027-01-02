# Lo que comparten la cabeza y el vagón del gusanito: el casco redondeado que se levanta de un contorno, el techo de tela con su cenefa
# ondulada, bloques de filo redondo, ruedas, y el dibujo del costado (ola, flores y gotas) pintado de nuevo. Metros: trompa +X, derecha +Z, piso 0.
import os,sys,numpy as np
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','f600-chiva'))
import comun as C
from comun import V3,normaliza,lin
from PIL import Image,ImageDraw,ImageFilter
VERDE,ROSA,AMAR,AZUL,MORA=(112,186,44),(214,66,150),(247,200,44),(66,168,212),(118,62,150)
TELA=dict(r=(226,98,168),a=(98,192,226),y=(250,214,84))
def suaviza(pts,n=12):  # Catmull-Rom
    p=np.array(pts,float);q=np.vstack([2*p[0]-p[1],p,2*p[-1]-p[-2]]);o=[]
    for i in range(1,len(q)-2):
        t=np.arange(n)[:,None]/n;a,b,c,d=q[i-1:i+3];o.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return np.vstack(o+[p[-1:]])
def rdp(p,e):  # menos puntos sin salirse de e
    k=np.zeros(len(p),bool);k[[0,-1]]=1;S=[(0,len(p)-1)]
    while S:
        a,b=S.pop()
        if b<=a+1: continue
        d=p[b]-p[a];q=p[a+1:b]-p[a];h=np.abs(q[:,0]*d[1]-q[:,1]*d[0])/(np.hypot(*d)+1e-12);i=h.argmax()
        if h[i]>e: k[a+1+i]=1;S+=[(a,a+1+i),(a+1+i,b)]
    return k
class Pieza(C.Modelo):
    def __init__(s,id,tex=2048):
        C.TEX=tex;s.ID=id;s.HJ={};s.EX={};s.PZ={};s.rng=np.random.default_rng(5)
        for n,c,g in(('verde',VERDE,.5),('rosa',ROSA,.5),('mora',MORA,.16),('negro',(24,24,26),.12),('goma',(26,26,27),.05),('cromo',(196,200,206),.8),('plata',(176,178,182),.6),('bola',(132,72,168),.5),('forro',(196,168,92),.04),('piso',(44,44,46),.05),('sombra',(16,16,17),.03),('vidrio',(40,46,50),.9),('faro',(235,235,230),.5),('rojo',(190,26,28),.5)): s.hoja(n,c,g)
        for k,c in TELA.items():  # cada paño con su costura y la luz que le da la comba
            h,w=96,64;y,x=np.mgrid[:h,:w]/np.array([h-1,w-1])[:,None,None];m=1-.16*np.exp(-np.minimum(x,1-x)*w/1.6)-.05*np.cos(x*2*np.pi)-.07*y
            s.hoja('t'+k,np.array(c,float)*m[...,None],.10)
    def desde(s,k): return len(s.EX.get(k,[]))
    def mueve(s,k,i0,R=np.eye(3),t=(0,0,0)):
        L=s.EX[k]
        for i in range(i0,len(L)): p,n,uv,h=L[i];L[i]=(p@np.array(R).T+np.array(t,float),n@np.array(R).T,uv,h)
    def espejo(s,k,i0):  # lo mismo al otro lado
        for p,n,uv,h in list(s.EX[k][i0:]): f=np.array([1,1,-1.]);s.EX[k].append((p[::-1]*f,n[::-1]*f,uv[::-1],h))
    def bloque(s,k,x,y,z,r,h,R=None,t=(0,0,0),sin=''):  # caja de filos redondos
        i0=s.desde(k);a,b=[np.array([sorted(q)[i] for q in(x,y,z)],float) for i in(0,1)];c=(a+b)/2;H=(b-a)/2;r=min(r,*(H*.98));I=H-r
        def P(sg,e): n=np.zeros(3);n[e]=sg[e];return c+I*sg+n*r,n
        S=lambda *q:np.array(q,float)
        for e in range(3):
            u,v=[(1,2),(2,0),(0,1)][e]
            for g in(1,-1):
                if 'xyz'[e] in sin and g<0 or 'XYZ'[e] in sin and g>0: continue
                q=[]
                for p_,w in((-1,-1),(1,-1),(1,1),(-1,1)): m=np.zeros(3);m[e],m[u],m[v]=g,p_,w;q.append(P(m,e))
                if g<0: q=q[::-1]
                s.quad(k,[p for p,_ in q],h,n=[n for _,n in q])
        for e in range(3):  # aristas
            u,v=[(1,2),(2,0),(0,1)][e]
            for gu in(1,-1):
                for gv in(1,-1):
                    m0,m1=np.zeros(3),np.zeros(3);m0[u]=m1[u]=gu;m0[v]=m1[v]=gv;m0[e],m1[e]=-1,1;q=[P(m0,u),P(m1,u),P(m1,v),P(m0,v)]
                    if np.cross(q[1][0]-q[0][0],q[2][0]-q[0][0])@(q[0][1]+q[2][1])<0: q=q[::-1]
                    s.quad(k,[p for p,_ in q],h,n=[n for _,n in q])
        for g in np.ndindex(2,2,2):
            m=np.array(g)*2.-1;q=[P(m,e) for e in range(3)]
            if np.cross(q[1][0]-q[0][0],q[2][0]-q[0][0])@m<0: q=q[::-1]
            s.tri(k,[p for p,_ in q],[(.5,.5)]*3,h,[n for _,n in q])
        if R is not None or any(t): s.mueve(k,i0,np.eye(3) if R is None else R,t)
    # ---- el casco: sube del piso al filo de arriba, se dobla hacia adentro y baja por dentro. lin: contorno (x,z) por su largo s; met(s,y): cuánto se mete
    def casco(s,k,con,filo,bajo,met,hoja,ymx,ymn,piso,r=.032,filas=5,forzados=(),e=.004,vueltas=4,piso_h='piso'):
        L=con['s'][-1];top=np.array(filo,float);o=rdp(top,e)
        for q in forzados: o[np.abs(top[:,0]-q).argmin()]=1
        d=np.gradient(top,axis=0);n2=normaliza(np.c_[-d[:,1],d[:,0]]);n2[[0,-1]]=[0,1];T,N2=top[o],n2[o];B=T-N2*r;B[:,0]=np.maximum.accumulate(np.clip(B[:,0],0,L))
        I=lambda q,c:np.interp(q,con['s'],con[c])
        def P(S,Y,ade):
            nx,nz=I(S,'nx'),I(S,'nz');l=np.hypot(nx,nz);nx,nz=nx/l,nz/l;m=ade+met(S,Y,nx,nz);return np.stack([I(S,'x')-nx*m,Y,np.maximum(I(S,'z')-nz*m,0)],-1),np.stack([nx,0*nx,nz],-1),np.stack([-nz,0*nx,nx],-1)
        F=[];NN=[];UV=[];b=bajo(B[:,0])
        for j in range(filas+1):
            t=j/filas;Y=b+(B[:,1]-b)*t;p,no,_=P(B[:,0],Y,0);e1=P(B[:,0],Y+.01,0)[0]-P(B[:,0],Y-.01,0)[0];e2=P(np.minimum(B[:,0]+.01,L),Y,0)[0]-P(np.maximum(B[:,0]-.01,0),Y,0)[0]
            n=normaliza(np.cross(e2,e1));n*=np.sign((n*no).sum(1)+1e-9)[:,None];F.append(p);NN.append(n);UV.append(np.c_[B[:,0]/L,(ymx-Y)/(ymx-ymn)])
        Nf=NN[-1];J=len(F)
        for a in np.linspace(0,np.pi,vueltas+1)[1:]:
            S=B[:,0]+N2[:,0]*r*np.sin(a);Y=B[:,1]+N2[:,1]*r*np.sin(a);p,nn,tg=P(np.clip(S,0,L),Y,r*(1-np.cos(a)));up=N2[:,:1]*tg*1+np.c_[0*S,N2[:,1],0*S];F.append(p);NN.append(normaliza(np.cos(a)*Nf+np.sin(a)*up));UV.append(None)
        p,nn,_=P(B[:,0],np.full(len(B),piso),2*r);F.append(p);NN.append(-nn);UV.append(None)
        i0=s.desde(k)
        for j in range(len(F)-1):
            for i in range(len(B)-1):
                ix=[(j,i),(j,i+1),(j+1,i+1),(j+1,i)];p=[F[a][c] for a,c in ix];n=[NN[a][c] for a,c in ix]
                if UV[j+1] is not None: uv=[UV[a][c] for a,c in ix];h=hoja
                else: uv=[(.5,.5)]*4;h='verde' if j<len(F)-2 else 'verdin'
                for q in((0,1,2),(0,2,3)):
                    q=list(q);pp=np.array([p[x] for x in q]);m=np.cross(pp[1]-pp[0],pp[2]-pp[0])
                    if m@np.mean([n[x] for x in q],0)<0: q=q[::-1]
                    s.tri(k,[p[x] for x in q],[uv[x] for x in q],h,[n[x] for x in q])
        for i in range(len(B)-1): a,c=F[-1][i],F[-1][i+1];s.quad(k,[a,a*[1,1,0],c*[1,1,0],c] if a[0]<c[0] else [c,c*[1,1,0],a*[1,1,0],a],piso_h)
        s.espejo(k,i0)
    def arco(s,k,x,y,ri,ro,z0,z1,a0,a1,n,h='rosa',dentro=.40):  # la aleta: una media caña alrededor de la rueda, y el hueco negro
        prof=[(ri,z0-.02,(-1,0)),(ri,z1-.022,(-1,.15)),(ri+.016,z1,(-.3,1)),(ro-.035,z1-.004,(.25,1)),(ro-.008,z1-.03,(.85,.6)),(ro+.006,z0-.02,(1,.1))];A=np.radians(np.linspace(a0,a1,n+1));i0=s.desde(k)
        M=lambda r,z,a:V3(x+r*np.cos(a),y+r*np.sin(a),z);W=lambda n_,a:normaliza(V3(n_[0]*np.cos(a),n_[0]*np.sin(a),n_[1]))
        for a,b in zip(A,A[1:]):
            for p,q in zip(prof,prof[1:]): s.qn(k,[M(p[0],p[1],b),M(p[0],p[1],a),M(q[0],q[1],a),M(q[0],q[1],b)],h,[W(p[2],b),W(p[2],a),W(q[2],a),W(q[2],b)])
            m=V3(-np.cos(a),-np.sin(a),0);s.qn(k,[M(ri,z0,b),M(ri,dentro,b),M(ri,dentro,a),M(ri,z0,a)],'sombra',[m]*4);s.qn(k,[M(0,dentro,0),M(ri,dentro,a),M(ri,dentro,b),M(0,dentro,0)],'sombra',[V3(0,0,1)]*4)
        for a,g in((A[0],1),(A[-1],-1)):  # las puntas
            p=[M(q[0],q[1],a) for q in prof]
            m=g*V3(np.sin(a),-np.cos(a),0)
            for i in range(1,len(p)-1): s.qn(k,[p[0],p[i],p[i+1],p[0]],h,[m]*4)
        s.espejo(k,i0)
    def qn(s,k,q,h,n,uv=(0,0,1,1)):  # un cuadro que mira para donde dicen sus normales
        q=[np.asarray(a,float) for a in q];c=np.cross(q[2]-q[0],q[3]-q[1]) if not np.allclose(q[3],q[0]) else np.cross(q[1]-q[0],q[2]-q[0]);g=1 if c@np.sum(n,0)>=0 else -1;s.quad(k,q[::g],h,uv,n=list(n)[::g])
    # ---- el techo: bóveda de paños con las puntas redondas
    def techo(s,k,x0,x1,b,y0,h,Le,pa,puntas,alto,ribete,paso,nz=10,nr=5,na=3,nc=5,comba=.016,p=2.6):
        H=lambda t:h*np.power(np.clip(1-t*t,0,1),.72);(Lf,Lr)=Le;xf,xr=x0-Lf,x1+Lr;i0=s.desde(k)
        def nor(f,a,c,e=1e-3): q=np.cross(f(a+e,c)-f(a-e,c),f(a,c+e)-f(a,c-e));return normaliza(q*np.sign(q[1]+1e-12))
        # los del medio: pa = [(x donde empieza, color)], el último hasta xr
        xs=[q[0] for q in pa]+[xr];sen=np.linspace(0,np.pi/2,nz+1);V=np.sin(sen)
        for (xa,co),xb in zip(pa,xs[1:]):
            f=lambda u,v,xa=xa,xb=xb:V3(xa+(xb-xa)*u,y0+H(min(abs(v),.99999))-comba*np.sin(np.pi*min(max(u,0),1))*(1-v**4),b*v);U=np.linspace(0,1,nc)
            for i in range(nc-1):
                for j in range(nz):
                    ix=[(i,j),(i,j+1),(i+1,j+1),(i+1,j)];q=[f(U[a],V[c]) for a,c in ix];n=[nor(f,min(max(U[a],.002),.998),min(V[c],.985)) for a,c in ix]
                    uv=[(U[a],V[c]) for a,c in ix];g=1 if np.cross(q[1]-q[0],q[2]-q[0])[1]>0 else -1
                    for w in((0,1,2),(0,2,3)): s.tri(k,[q[x] for x in w][::g],[uv[x] for x in w][::g],'t'+co,[n[x] for x in w][::g])
        # las puntas: gajos desde la cumbre. lim: grados en planta donde cambia de color, desde el medio hacia el costado
        for X,sg,cols,Le in((xf,1,puntas[0],Lf),(xr,-1,puntas[1],Lr)):
            lim=[0,14.3,39.7,90] if len(cols)==3 else [0,14.3,34,62,90]
            def f(a,t): c,q=np.cos(a),np.sin(a);l=(abs(c)**p+abs(q)**p)**(-1/p);return V3(X+sg*Le*t*l*c,y0+H(min(t,.99999)),b*t*l*q)
            for (a0,a1),co in zip(zip(lim,lim[1:]),cols):
                A=np.radians(np.linspace(a0,a1,na+1));R=np.sin(np.linspace(0,np.pi/2,nr+1))
                for i in range(na):
                    for j in range(nr):
                        ix=[(i,j),(i+1,j),(i+1,j+1),(i,j+1)];q=[f(A[a],R[c]) for a,c in ix];n=[nor(f,A[a],min(max(R[c],.03),.985)) for a,c in ix];uv=[((A[a]-A[0])/(A[-1]-A[0])*(.5 if a0==0 else 1)+(.5 if a0==0 else 0),R[c]) for a,c in ix]
                        for w in((0,1,2),(0,2,3)):
                            w=list(w)
                            if np.cross(q[w[1]]-q[w[0]],q[w[2]]-q[w[0]])[1]<0: w=w[::-1]
                            s.tri(k,[q[x] for x in w],[uv[x] for x in w],'t'+co,[n[x] for x in w])
        s.espejo(k,i0)
        # el forro, visto de abajo
        i0=s.desde(k)
        for (xa,xb) in((xf,xr),):
            for a,c in zip((0,.45,.8),(.45,.8,1)): s.quad(k,[V3(xa,y0+H(a)*.97-.012,a*b),V3(xb,y0+H(a)*.97-.012,a*b),V3(xb,y0+H(c)*.97-.012,c*b),V3(xa,y0+H(c)*.97-.012,c*b)],'forro')
        for X,sg,Le in((xf,1,Lf),(xr,-1,Lr)):
            A=np.radians(np.linspace(0,90,6));g=lambda a,t:(lambda c,q:(lambda l:V3(X+sg*Le*t*l*c,y0+H(t)*.97-.012,b*t*l*q))((abs(c)**p+abs(q)**p)**(-1/p)))(np.cos(a),np.sin(a))
            for a,c in zip(A,A[1:]):
                for t,u in((0,.6),(.6,1)):
                    q=[g(a,t),g(a,u),g(c,u),g(c,t)];s.quad(k,q if np.cross(q[1]-q[0],q[2]-q[0])[1]<0 else q[::-1],'forro')
        s.espejo(k,i0)
        # la cenefa ondulada, por el contorno
        A=np.radians(np.linspace(0,90,40));e=lambda X,sg,A,Le:np.stack([X+sg*Le*np.cos(A)*(np.cos(A)**p+np.sin(A)**p)**(-1/p),b*np.sin(A)*(np.cos(A)**p+np.sin(A)**p)**(-1/p)],1)
        c=np.vstack([e(xf,1,A,Lf),e(xr,-1,A[::-1],Lr)]);S=np.r_[0,np.cumsum(np.hypot(*np.diff(c,axis=0).T))];nn=round(S[-1]/paso);seg=s.seg;m=nn*seg;q=np.linspace(0,S[-1],m+1);xz=np.c_[np.interp(q,S,c[:,0]),np.interp(q,S,c[:,1])]
        t=np.gradient(xz,axis=0);N=normaliza(np.c_[-t[:,1],t[:,0]]);N*=np.sign((N*(xz-[(x0+x1)/2,0])).sum(1))[:,None];N[0]=(1,0);N[-1]=(-1,0);ph=(np.arange(m+1)/seg)%1;yb=y0-alto+.052*(np.abs(2*ph-1)**1.7);s.cen=dict(xz=xz,N=N,q=q);i0=s.desde(k)
        O=lambda i,d:V3(xz[i,0]+N[i,0]*d,0,xz[i,1]+N[i,1]*d);n3=[V3(N[i,0],0,N[i,1]) for i in range(m+1)]
        for i in range(m):
            a,c_=i,i+1;Y=V3(0,1,0);A_,B_=O(a,.014),O(c_,.014);A2,B2=O(a,.002),O(c_,.002);u=i/seg%1;u1=u+1/seg
            def q4(pts,h,uv,ns):
                g=1 if np.cross(pts[1]-pts[0],pts[2]-pts[0])@np.mean(ns,0)>0 else -1
                for w in((0,1,2),(0,2,3)): s.tri(k,[pts[x] for x in w][::g],[uv[x] for x in w][::g],h,[ns[x] for x in w][::g])
            q4([A_+Y*yb[a],B_+Y*yb[c_],B_+Y*(y0+.004),A_+Y*(y0+.004)],'cenefa',[(u,1),(u1,1),(u1,0),(u,0)],[n3[a],n3[c_]]*1+[n3[c_],n3[a]])
            q4([A_+Y*(y0+.004),B_+Y*(y0+.004),O(c_,-.006)+Y*(y0+.016),O(a,-.006)+Y*(y0+.016)],'cenefa',[(u,.1),(u1,.1),(u1,0),(u,0)],[normaliza(n3[a]*.6+Y)]*4)
            q4([A2+Y*yb[a],B2+Y*yb[c_],B2+Y*(y0-.004),A2+Y*(y0-.004)],'cenefin',[(u,1),(u1,1),(u1,0),(u,0)],[-n3[a],-n3[c_],-n3[c_],-n3[a]])
        s.espejo(k,i0)
    def cenefa(s,ribete):
        h,w=72,32;y,x=np.mgrid[:h,:w]/np.array([h,w])[:,None,None];c=np.array(AMAR,float)*(1.02-.12*y)[...,None];o=c*.62
        if ribete: c[y>.86]=ROSA;o[y>.86]=np.array(ROSA)*.6
        else: c[y>.95]*=.86
        s.hoja('cenefa',c,.15);s.hoja('cenefin',o,.05)
    def rueda(s,k,r,w,foto,n=28,ancho=.66):  # la goma al torno y el aro de la lámina
        q=foto.resize((220,220),3);a=np.asarray(q.convert('RGB')).astype(float);y,x=np.mgrid[:220,:220]/109.5-1;R=np.hypot(x,y)[...,None];g=a.mean(2,keepdims=True);a=np.where(np.abs(a-g)>30,g,a*.3+g*.7);go=np.array([27,27,28.])*(1+.16*np.cos(R*60)*(R>.72));a=np.where(R>ancho,go,a*1.03);s.hoja('aro',a,np.where((R[...,0]<ancho)&(g[...,0]>80),.6,.05))
        uv=lambda q,g_:(.5+q/r/2*np.cos(g_),.5-q/r/2*np.sin(g_));z=w/2
        s.torno(k,[(1e-4,z-.035),(.30*r,z-.028),(ancho*r*.93,z-.030),(ancho*r,z-.008),(.72*r,z),(.93*r,z-.012,'aro')],n,'aro',uv=uv);s.torno(k,[(.93*r,z-.012),(r,z-.045,'goma'),(r,-z+.045,'goma'),(.9*r,-z,'goma'),(1e-4,-z+.02,'goma')],n,'goma')
    def ocupa(s):  # cuando no hay nada de Tripo: la imagen son solo los mosaicos
        T=C.TEX;B=np.zeros((T,T,6),np.float32);B[...,:3]=.1
        for k,q in s.HJ.items(): x,y,w,h=s.BOX[k];e=4;B[y-e:y+h+e,x-e:x+w+e]=np.pad(q,((e,e),(e,e),(0,0)),'edge')
        s.B=B
    def guarda(s,OUT,extra,alto=None):  # alto: recorta la imagen cuando sobra
        import json
        for k in('doorL','doorR'): s.PZ[k]=np.zeros((0,3,8))
        C.Modelo.guarda(s,OUT,extra);P=json.load(open(OUT+'/partes.json'));P={k:v for k,v in P.items() if v['F']}
        if alto:
            f=C.TEX/alto;a=Image.open(f'{OUT}/{s.ID}.png').crop((0,0,C.TEX,alto));a.save(f'{OUT}/{s.ID}.png');a.save(f'{OUT}/{s.ID}.webp',quality=90,method=6);Image.open(f'{OUT}/{s.ID}-m.webp').convert('RGB').crop((0,0,C.TEX//2,alto//2)).save(f'{OUT}/{s.ID}-m.webp',lossless=True,quality=100,method=6)
            for v in P.values(): v['U']=[[a_,round(b*f,6)] for a_,b in v['U']]
            z=dict(np.load(OUT+'/piezas.npz'))
            for v in z.values(): v[...,7]*=f
            np.savez(OUT+'/piezas.npz',**z)
        json.dump(P,open(OUT+'/partes.json','w'));print('triángulos',{k:len(v['F']) for k,v in P.items()})
class Lienzo:  # dibuja el costado al triple y lo achica. a: pasa de los puntos de la lámina a (s, y) en metros
    def __init__(s,S,y0,y1,den,a,fondo=VERDE): s.k=den*3;s.S,s.y0,s.y1,s.a=S,y0,y1,a;s.im=Image.new('RGB',(round(S*s.k),round((y1-y0)*s.k)),fondo);s.d=ImageDraw.Draw(s.im)
    def m(s,p): p=np.array(p,float).reshape(-1,2);return [tuple(q) for q in np.c_[p[:,0]*s.k,(s.y1-p[:,1])*s.k]]
    def poli(s,p,c,filo=None,g=1):  # en metros
        q=s.m(p);s.d.polygon(q,fill=c)
        if filo: s.d.line(q+q[:2],fill=filo,width=g,joint='curve')
    def circ(s,c,r,col,filo=None): t=np.linspace(0,2*np.pi,40);c=s.a(c);s.poli(np.c_[c[0]+r*np.cos(t),c[1]+r*np.sin(t)],col,filo,6)
    def flor(s,c,d,r,rc,col,filo=None,g0=90):
        o=s.a(c)
        for i in range(5):
            a=np.radians(g0+72*i);t=np.linspace(0,2*np.pi,30);e=np.c_[r*1.12*np.cos(t),r*np.sin(t)];R=np.array([[np.cos(a),-np.sin(a)],[np.sin(a),np.cos(a)]]);s.poli(e@R.T+o+d*np.array([np.cos(a),np.sin(a)]),col,filo,6)
        t=np.linspace(0,2*np.pi,30);s.poli(np.c_[o[0]+d*.8*np.cos(t),o[1]+d*.8*np.sin(t)],col);s.poli(np.c_[o[0]+rc*np.cos(t),o[1]+rc*np.sin(t)],AMAR,filo,6)
    def gota(s,c,punta,r,col,filo=None):  # cabeza redonda en c y punta
        a,b=np.array(s.a(c)),np.array(s.a(punta));d=b-a;L=np.hypot(*d);d/=L;n=np.array([-d[1],d[0]]);t=np.linspace(0,1,26);w=r*np.sqrt(np.clip(1-(1-np.clip(t/.42,0,1))**2,0,1))*np.where(t>.3,np.cos((np.clip(t,.3,1)-.3)/.7*np.pi/2)**.9,1);p=a-d*r+np.outer(t*(L+r),d);s.poli(np.r_[p+n*w[:,None],(p-n*w[:,None])[::-1]],col,filo,6)
    def raya(s,p,c=(38,70,20),g=5): s.d.line(s.m(p),fill=c,width=g,joint='curve')
    def listo(s,abajo=.14):
        im=s.im.resize((s.im.width//3,s.im.height//3),Image.LANCZOS);a=np.asarray(im).astype(float);y=np.linspace(0,1,a.shape[0])[:,None,None];return a*(1-abajo*np.clip((y-.62)/.38,0,1)**1.3)
