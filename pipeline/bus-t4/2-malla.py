# Del modelo de Tripo (ya medido, base.py) al bus del juego: ruedas aparte, malla aligerada y uv hacia un atlas que se
# dibuja con las láminas del dueño (lam/) y no con la textura de Tripo, que trae los letreros borrosos.
# uso: python3 2-malla.py <dir w con lam/ y reg.npz> <dir de salida>
import sys,os,json,numpy as np
from base import P,F,N
from PIL import Image,ImageFilter
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
import fast_simplification as fs
WD,OUT=sys.argv[1:3];TB=int(os.environ.get('TB',9000));os.makedirs(OUT,exist_ok=True)
R=dict(np.load(f'{WD}/reg.npz'))
k=np.array([70,168,224,319,357,385]);my=R['atras_my'];yy=np.arange(400);t=(yy>=70)&(yy<=385);my[t]=np.interp(yy[t],k,my[k]);R['atras_my']=my
# ---- soldar y separar las ruedas
_,u,inv=np.unique(np.round(P*2e4).astype(np.int64),axis=0,return_index=True,return_inverse=True);V=P[u];VN=N[u];G=inv[F].reshape(-1,3)
G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])];C=V[G].mean(1)
# Tripo dejó la puerta del motor y la toma del parachoques abolladas y con huecos detrás de los letreros. Ahí se quita
# la malla y se pone un panel liso con la misma curva que el borde: el dibujo de la lámina ya trae el relieve.
def panel(sx,zl,ya,yb,ring=.14,hondo=1.2):
    global V,VN,G,C
    v=V[V[:,0]*sx>4.8];q=((v[:,1:]+[0,2])*40).astype(int);o=np.lexsort((v[:,0]*-sx,q[:,1],q[:,0]));q=q[o];w=v[o];k=np.r_[True,(np.diff(q,axis=0)!=0).any(1)];w=w[k]
    y,z=w[:,1],np.abs(w[:,2]);m=(z<zl+ring)&(y>ya-ring)&(y<yb+ring)&~((z<zl)&(y>ya)&(y<yb));w=w[m];M=lambda y,z:np.stack([1+0*y,y,y*y,z*z,z**4],-1)
    p=np.ones(len(w),bool)
    for _ in range(12):
        c=np.linalg.lstsq(M(w[p,1],w[p,2]),w[p,0]*sx,rcond=None)[0];r=w[:,0]*sx-M(w[:,1],w[:,2])@c;p=r>-.012
    print('panel',sx,int(p.sum()),len(w),'desvío',round(float(np.abs(r[p]).mean()),4))
    dentro=(C[:,0]*sx>6.5-hondo)&(np.abs(C[:,2])<zl)&(C[:,1]>ya)&(C[:,1]<yb);ys=np.r_[ya-.04,np.linspace(ya-.035,yb+.035,8),yb+.04];zs=np.r_[-zl-.045,np.linspace(-zl-.04,zl+.04,12),zl+.045];yy,zz=np.meshgrid(ys,zs,indexing='ij')
    n=len(V);e=(np.abs(zz)<zl)&(yy>ya)&(yy<yb);x=M(yy,zz)@c+.003;b=np.ones_like(yy,bool);b[1:-1,1:-1]=0;x[b]-=.16;i=np.arange(yy.size).reshape(yy.shape);t=np.stack([i[:-1,:-1],i[1:,:-1],i[1:,1:],i[:-1,:-1],i[1:,1:],i[:-1,1:]],-1).reshape(-1,3)+n
    if sx<0: t=t[:,::-1]
    PAN.append((np.stack([sx*x,yy,zz],-1).reshape(-1,3),t-n));G=G[~dentro];C=V[G].mean(1)
PAN=[];panel(-1,.96,.84,2.40);panel(-1,.74,.47,.80,hondo=.8);panel(1,.80,.40,.82,hondo=.8)
XR=(3.55,-3.08);rx,ry,cy=.54,.505,.51;esR=np.zeros(len(G),int)
for i,xc in enumerate(XR):
    for s in (1,-1):
        esR[(((C[:,0]-xc)/rx)**2+((C[:,1]-cy)/ry)**2<=1.03**2)&(C[:,2]*s>.6)&(C[:,2]*s<1.21)]=(i*2+1)+(s<0)
def con_panel(v,g):
    for p,t in PAN: g=np.concatenate([g,t+len(v)]);v=np.concatenate([v,p])
    return v,g
def compacta(v,g):
    q,i=np.unique(g,return_inverse=True);return v[q],i.reshape(-1,3)
def aligera(v,g,n,ag=5):
    v,g=compacta(v,g);a,b=fs.simplify(v.astype(np.float32),g.astype(np.int32),target_count=n,agg=ag);a=np.asarray(a,float);b=np.asarray(b)
    b=b[(b[:,0]!=b[:,1])&(b[:,1]!=b[:,2])&(b[:,0]!=b[:,2])];return a,b
cara=lambda v,g:np.cross(v[g[:,1]]-v[g[:,0]],v[g[:,2]]-v[g[:,0]])
def normales(v,g,ang):  # normal por esquina con quiebre
    fn=cara(v,g);ar=np.linalg.norm(fn,axis=1,keepdims=True);un=fn/(ar+1e-15);ca=np.cos(np.radians(ang))
    from collections import defaultdict
    vf=defaultdict(list)
    for f,t in enumerate(g):
        for i in t: vf[i].append(f)
    out=np.empty((len(g),3,3))
    for f,t in enumerate(g):
        for j,i in enumerate(t):
            q=np.array(vf[i]);q=q[un[q]@un[f]>=ca];s=fn[q].sum(0);out[f,j]=s/(np.linalg.norm(s)+1e-15)
    return out
# ---- regiones del atlas (2048 x 2048): origen en px, px por metro y de dónde sale cada px
A=2048;ES=2048/13.1;H0=3.52
REG=dict(derecha=(0,0,ES,ES),izquierda=(0,551,ES,ES),frente=(0,1104,199,199),atras=(604,1104,199,199),arriba=(0,1806,120,240/2.6))
def uvm(r,p):  # posición en el bus -> px del atlas
    X,Y,Z=p[...,0],p[...,1],p[...,2];x0,y0,a,b=REG[r]
    return np.stack({'derecha':(x0+(X+6.55)*a,y0+(H0-Y)*b),'izquierda':(x0+(6.55-X)*a,y0+(H0-Y)*b),'frente':(x0+(1.515-Z)*a,y0+(H0-Y)*b),'atras':(x0+(1.515+Z)*a,y0+(H0-Y)*b),'arriba':(x0+(X+6.5)*a,y0+(1.3-Z)*b)}[r],-1)
TAM=dict(derecha=(2048,550),izquierda=(2048,550),frente=(603,701),atras=(603,701),arriba=(1560,241))
def lam(r,p):  # posición -> px de la lámina
    X,Y,Z=p[...,0],p[...,1],p[...,2]
    if r=='arriba':
        kx=np.array([(57,50),(330,295),(402,330),(492,408),(632,457),(853,652),(1123,860),(1268,985),(1360,1065),(1568,1275),(1657,1348)],float)
        kz=(700-kx[:,1])/100;o=np.argsort(kz);xi=np.interp(X,kz[o],kx[o,0]);yi=30+(1.3-Z)/2.6*285;return xi-60,(yi-41).clip(2,260)
    px={'derecha':100*X+700,'izquierda':700-100*X,'frente':200-100*Z,'atras':200+100*Z}[r];b=r
    return np.interp(px,np.arange(len(R[b+'_mx'])),R[b+'_mx']),np.interp(400-100*Y,np.arange(400),R[b+'_my'])
def inversa(r,x,y):  # px del atlas -> posición (la coordenada de fondo da igual)
    x0,y0,a,b=REG[r];p=np.zeros(x.shape+(3,))
    if r=='arriba': p[...,0]=(x-x0)/a-6.5;p[...,2]=1.3-(y-y0)/b;return p
    p[...,1]=H0-(y-y0)/b
    if r=='derecha': p[...,0]=(x-x0)/a-6.55
    if r=='izquierda': p[...,0]=6.55-(x-x0)/a
    if r=='frente': p[...,2]=1.515-(x-x0)/a
    if r=='atras': p[...,2]=(x-x0)/a-1.515
    return p
def pinta(at,img,x0,y0,w,h,fxy):
    SS=3;q=(np.arange(w*SS)+.5)/SS,(np.arange(h*SS)+.5)/SS;x,y=np.meshgrid(q[0]+x0,q[1]+y0);lx,ly=fxy(x,y)
    c=np.stack([map_coordinates(img[...,k],(ly-.5,lx-.5),order=1,mode='nearest') for k in range(3)],-1)
    at[y0:y0+h,x0:x0+w]=c.reshape(h,SS,w,SS,3).mean((1,3))
# copias de los espejos (costado con espejo) y ruedas, en el hueco de la derecha
EX,EY=1212,1104;EW=(5.55,7.0,2.35,3.3);er=200  # ventana x, y del espejo
RQ=[(1212,1310),(1212+400,1310)];RT=380;RM=.6   # caras de rueda: ventana de ±RM metros
OSC=(1850,1950);  # punto oscuro
def atlas(v):
    at=np.full((A,A,3),20.);L={n:np.asarray(Image.open(f'{WD}/lam/{v}/{n}.png').convert('RGB')).astype(float) for n in ('derecha','izquierda','frente','atras','arriba','esp-derecha','esp-izquierda')}
    for r in REG:
        x0,y0=REG[r][:2];w,h=TAM[r];pinta(at,L[r],x0,y0,w,h,lambda x,y:lam(r,inversa(r,x,y)))
    w,h=int((EW[1]-EW[0])*er),int((EW[3]-EW[2])*er)
    for i,s in enumerate(('derecha','izquierda')):
        def f(x,y,x0=EX+i*(w+10)):
            p=np.zeros(x.shape+(3,));p[...,0]=EW[0]+(x-x0)/er;p[...,1]=EW[3]-(y-EY)/er;return lam(s,p)
        pinta(at,L['esp-'+s],EX+i*(w+10),EY,w,h,f)
    for (x0,y0),xc in zip(RQ,XR):
        def f(x,y):
            p=np.zeros(x.shape+(3,));a=(x-x0)/RT*2*RM-RM;b=RM-(y-y0)/RT*2*RM;d=np.hypot(a,b);e=np.minimum(1,.5/np.maximum(d,1e-6))
            p[...,0]=xc+a*e*rx/.52;p[...,1]=cy+b*e*ry/.52;return lam('derecha',p)
        pinta(at,L['derecha'],x0,y0,RT,RT,f)
        yy,xx=np.mgrid[0:RT,0:RT];d=np.hypot(xx-RT/2,yy-RT/2)/RT*2*RM;c=at[y0:y0+RT,x0:x0+RT];c[d>.505]=(26,27,29)
    at[OSC[1]-60:OSC[1]+60,OSC[0]-60:OSC[0]+60]=(22,23,25)
    return (at*1.1).clip(0,255)  # en el juego la luz de la sombra apaga el blanco y el amarillo de las láminas
def uves(v,g,nf):
    c=v[g].mean(1);n=nf;x,y,z=c.T;reg=np.where(z>0,'derecha','izquierda').astype(object);az=np.abs(z)
    reg[(n[:,0]>.62)&(x>5)]='frente';reg[(n[:,0]<-.62)&((x<-6.15)|((x<-5)&(az<1.1)))]='atras'  # los filos de las ventanas del costado son del costado
    reg[(x>5.75)&(az<1.14)&(y<3)]='frente';reg[(x<-5.95)&(az<1.14)&(y<3)]='atras'
    reg[(n[:,1]>.75)&(y>2.75)]='arriba';reg[(n[:,1]>.5)&(y>3.05)&(np.abs(n[:,1])>np.abs(n[:,2]))&(np.abs(n[:,1])>np.abs(n[:,0]))]='arriba'
    esp=(az>1.31)&(x>5.4)&(y>1.9);lat=esp&(np.abs(n[:,2])>.6);reg[lat]=np.where(z[lat]>0,'espD','espI');reg[esp&~lat]=np.where(n[esp&~lat,0]>-.2,'frente','atras')
    osc=(n[:,1]<-.6)&(y<2)
    for xc in XR: osc|=(np.hypot(x-xc,y-cy)<.72)&(az<1.17)
    osc|=(y<.42)&(az<1.0)&(np.abs(x)<5.9);osc&=~((np.abs(x)>5.9)&(np.abs(n[:,0])>.25));reg[osc]='osc'
    UV=np.zeros((len(g),3,2));p=v[g]
    for r in REG:
        m=reg==r;q=uvm(r,p[m]);x0,y0=REG[r][:2];w,h=TAM[r];UV[m]=np.stack([q[...,0].clip(x0+2,x0+w-2),q[...,1].clip(y0+2,y0+h-2)],-1)
    w=int((EW[1]-EW[0])*er)
    for i,r in enumerate(('espD','espI')):
        m=reg==r;UV[m]=np.stack([EX+i*(w+10)+((p[m][...,0]-EW[0])*er).clip(2,w-2),EY+((EW[3]-p[m][...,1])*er).clip(2,(EW[3]-EW[2])*er-2)],-1)
    blanco=(y>3.12)&(np.abs(x)<4.8)&(np.abs(n[:,0])>.6);reg[blanco]='blanco';UV[blanco]=(720,1930)  # la espalda y el frente del aire acondicionado, que ninguna lámina muestra
    UV[reg=='osc']=OSC;return UV/A,reg
def cierra(v,g,ang,uvf=None):
    fn=cara(v,g);un=fn/(np.linalg.norm(fn,axis=1,keepdims=True)+1e-15);uv,reg=(uvf or uves)(v,g,un);n=normales(v,g,ang)
    q=np.concatenate([v[g].reshape(-1,3),n.reshape(-1,3),uv.reshape(-1,2)],1);_,i,b=np.unique(np.round(q*[2e4]*1,4) if 0 else np.round(q*np.r_[[1e4]*3,[60]*3,[8192]*2]).astype(np.int64),axis=0,return_index=True,return_inverse=True)
    return dict(P=q[i,:3],N=q[i,3:6],U=q[i,6:],F=b.reshape(-1,3)),reg
if __name__=='__main__':
    parts={}
    v,g=con_panel(*aligera(V,G[esR==0],TB));parts['body'],reg=cierra(v,g,38);print('cuerpo',len(g),{r:int((reg==r).sum()) for r in set(reg)},len(parts['body']['P']))
    v,g=con_panel(*aligera(V,G[esR==0],700,8));parts['far'],_=cierra(v,g,30);print('lejos',len(g))
    # el de lejos lleva sus ruedas pegadas: un disco con el dibujo del aro y la banda de rodadura
    q=parts['far'];n=14
    for i,xc in enumerate(XR):
        for sd in (1,-1):
            o=len(q['P']);an=np.arange(n)*2*np.pi/n;cx,sy=np.cos(an)*.52,np.sin(an)*.52;u0=lambda a,b:np.stack([RQ[i][0]+(a+RM)/(2*RM)*RT,RQ[i][1]+(RM-b)/(2*RM)*RT],-1)/A
            z1,z0=np.full(n,1.194*sd),np.full(n,.9*sd);r=np.stack([cx/.52,sy/.52,0*cx],-1);car=np.tile([0,0,sd],(n,1));os_=np.tile(np.array(OSC)/A,(n,1))
            q['P']=np.concatenate([q['P'],np.stack([xc+cx,.52+sy,z1],-1),np.stack([xc+cx,.52+sy,z1],-1),np.stack([xc+cx,.52+sy,z0],-1)]);q['N']=np.concatenate([q['N'],car,r,r]);q['U']=np.concatenate([q['U'],u0(cx,sy),os_,os_])
            f=[(0,j,j+1) for j in range(1,n-1)]+[t for j in range(n) for k in [(j+1)%n] for t in ((n+j,2*n+j,2*n+k),(n+j,2*n+k,n+k))];f=np.array(f);q['F']=np.concatenate([q['F'],(f if sd>0 else f[:,::-1])+o])
    for i,(n,xc) in enumerate(zip(('wheel','wheelR'),XR)):
        v,g=compacta(V,G[esR==i*2+1]);zc=1.194;v=(v-[xc,cy,zc])*[.52/rx,.52/ry,1];v,g=aligera(v,g,520 if i==0 else 620)
        def ur(v,g,n,i=i):
            p=v[g];d=np.hypot(p[...,0],p[...,1]);q=np.stack([RQ[i][0]+(p[...,0]+RM)/(2*RM)*RT,RQ[i][1]+(RM-p[...,1])/(2*RM)*RT],-1)
            m=np.abs(n[:,2])<.5;pared=m&(d.mean(1)>.42);q[pared]=OSC;q[(n[:,2]<-.3)]=OSC;return q/A,None
        parts[n],_=cierra(v,g,38,ur);print(n,len(g),v.min(0),v.max(0))
    # luces: polígonos en px de la lámina, apoyados en la malla 8 mm hacia afuera
    def luz(vista,polis,sx):
        PP=[];FF=[];NN=[];kd=cKDTree(V[:,1:]);
        for pl in polis:
            pl=np.array(pl,float);z=[]
            ix=np.interp(pl[:,0],R[vista+'_mx'],np.arange(400));iy=np.interp(pl[:,1],R[vista+'_my'],np.arange(400));y=(400-iy)/100;zz=(200-ix)/100 if sx>0 else (ix-200)/100
            for a,b in zip(y,zz):
                near=kd.query_ball_point((a,b),.03);xs=V[near,0];z.append(xs.max() if sx>0 else xs.min())
            q=np.c_[np.array(z)+sx*.012,y,zz];o=len(PP)
            for p in q: PP.append(p);NN.append((sx,0,0))
            for j in range(1,len(q)-1):
                t=[o,o+j,o+j+1];a,b,c=(np.array(PP[k]) for k in t)
                FF.append(t if np.cross(b-a,c-a)[0]*sx>0 else t[::-1])
        return dict(P=np.array(PP),N=np.array(NN,float),U=np.zeros((len(PP),2)),F=np.array(FF))
    circ=lambda x,y,r:[(x+r*np.cos(a),y+r*np.sin(a)) for a in np.linspace(0,2*np.pi,11)[:-1]]
    # el proyector y las tiras de adelante; atrás, la columna roja en tramos para que siga la curva
    fr=[circ(187,870,8),[(236,876),(250,874),(306,904),(300,910),(244,900)],[(134,821),(138,820),(232,862),(228,867)],[(134,822),(141,826),(165,888),(158,888)]];fr+=[[(1112-x,y) for x,y in p] for p in fr]
    cx0,cx1=np.linspace(172,178,6),np.linspace(197,207,6);yt=np.linspace(646,832,6);tr=[[(cx0[i],yt[i]),(cx1[i],yt[i]+4),(cx1[i+1],yt[i+1]+4),(cx0[i+1],yt[i+1])] for i in range(5)];tr+=[[(1101-x,y) for x,y in p] for p in tr]
    parts['head']=luz('frente',fr,1);parts['tail']=luz('atras',tr,-1);print('faros',parts['head']['P'].min(0),parts['head']['P'].max(0),'colas',parts['tail']['P'].min(0),parts['tail']['P'].max(0))
    json.dump({k:{a:np.asarray(b).round(6).tolist() for a,b in p.items()} for k,p in parts.items()},open(f'{OUT}/partes.json','w'))
    pos=[[x,.52,z] for x in XR for z in (1.194,-1.194)]
    # la puerta del conductor (src/puerta.js) toma su color de los vértices, y aquí el dibujo va en la textura: una rejilla
    # aparte con el color y la profundidad del costado izquierdo
    at=atlas('t4');gx,gy=np.arange(6.1,4.3,-.09),np.arange(.4,2.95,.09);kd=cKDTree(V[V[:,2]<-.9][:,:2]);W3=V[V[:,2]<-.9];zz=[];col=[]
    for y in gy:
        for x in gx:
            c=kd.query_ball_point((x,y),.06);zz.append(round(float(np.median(W3[c,2])) if c else -1.3,3));a=uvm('izquierda',np.array([x,y,0.])).astype(int);c=at[a[1]-6:a[1]+7,a[0]-6:a[0]+7].reshape(-1,3).mean(0)/255;col+=[int(round(255*((v+.055)/1.055)**2.4 if v>.04045 else 255*v/12.92)) for v in c]
    piel=dict(cab=[5.8,1.1],u=[.5,-1/13.1],v=[(REG['izquierda'][1]+H0*ES)/A,-ES/A],x=[6.1,-.09,len(gx)],y=[.4,.09,len(gy)],z=zz,col=col)
    json.dump(dict(L=13.0,W=2.6,H=3.5,wheel=dict(r=.52,pos=pos),piel=piel),open(f'{OUT}/meta.json','w'))
    # máscara: nada es pintura repintable (rojo 0); verde = cuánto brilla; azul = las letras del letrero, que se encienden
    ims={v:atlas(v) for v in ('t4','calle')};led=np.zeros((A,A))
    for v,im in ims.items():
        Image.fromarray(im.round().astype(np.uint8)).save(f'{OUT}/{v}.png');Image.fromarray(im.round().astype(np.uint8)).save(f'{OUT}/bus_urbano-{v}.webp',quality=86,method=6)
        x0,y0,a,b=REG['frente'];y1,y2,x1,x2=int(y0+(H0-3.12)*b),int(y0+(H0-2.45)*b),int(x0+.55*a),int(x0+2.48*a);c=im[y1:y2,x1:x2];led[y1:y2,x1:x2]=np.maximum(led[y1:y2,x1:x2],((c[...,0]-c[...,1]-20)/40).clip(0,1))
    im=ims['calle'];l=im.mean(-1);sat=np.ptp(im,axis=-1);b=np.where(l<53,.35,np.where((l<148)&(sat<33),.95,.7));b[REG['arriba'][1]:]=.45;b[EY+200:,EX:]=.12
    b[np.asarray(Image.fromarray((led*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9)))>20]=.95  # la máscara es una para los dos dibujos: que no se marquen las letras de uno en el otro
    red=lambda q,s:np.asarray(Image.fromarray((q*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(s)).resize((1024,1024)));m=np.zeros((1024,1024,3),np.uint8);m[...,1]=red(b,3);m[...,2]=red(led,1)
    print('letrero',led.mean());Image.fromarray(m).save(f'{OUT}/bus_urbano-m.webp',quality=88,method=6)
