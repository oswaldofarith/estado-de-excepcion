# la cabeza de siempre sobre el cuerpo nuevo: corta los dos por el mismo plano del cuello, los hace calzar y arma el atlas
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from ajusta import *; from PIL import Image,ImageFilter,ImageDraw,ImageFont; from scipy.spatial import cKDTree; import cv2, colorsys
F=lambda P:P[:,1]+.65*P[:,0]; CORTE=1.650
def recorta(P,A,I,f,c,arriba): # A: atributos por vértice; deja el lado pedido del plano f=c cortando los triángulos
    s=(f-c)*(1 if arriba else -1); P=list(P);A=list(A);O=[];mem={}
    inn=s[I]>=0;k=inn.sum(1);T=I[k==3].tolist()
    def med(a,b):
        q=(min(a,b),max(a,b))
        if q not in mem:
            t=s[a]/(s[a]-s[b]);mem[q]=len(P);P.append(P[a]+(P[b]-P[a])*t);A.append(A[a]+(A[b]-A[a])*t)
        return mem[q]
    for t in I[(k>0)&(k<3)]:
        v=[]; 
        for j in range(3):
            a,b=t[j],t[(j+1)%3]
            if s[a]>=0:v.append(a)
            if (s[a]>=0)!=(s[b]>=0):v.append(med(a,b))
        for j in range(1,len(v)-1):T.append([v[0],v[j],v[j+1]])
    return np.array(P),np.array(A),np.array(T,int)
def limpia(P,A,I):
    u,inv=np.unique(I,return_inverse=True);return P[u],A[u],inv.reshape(-1,3)
def muestras(P,A,I,paso=.0012):
    t=P[I];ar=np.linalg.norm(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]),axis=1)/2;c=np.maximum(3,np.ceil(ar/paso**2)).astype(int);f=np.repeat(np.arange(len(I)),c);r=np.random.default_rng(1);u=r.random((len(f),2));m=u.sum(1)>1;u[m]=1-u[m];w=np.c_[1-u.sum(1),u][:,:,None]
    return (t[f]*w).sum(1),(A[I[f]]*w).sum(1)
def tex(im,U):
    H,W=im.shape[:2];n=len(U);k=-(-n//4096);u=np.zeros((k*4096,2),np.float32);u[:n]=U*[W,H]-.5;u=u.reshape(k,4096,2)
    return cv2.remap(im.astype(np.float32),u[...,0],u[...,1],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE).reshape(-1,3)[:n]
def mapa(P,U,I,N=2048): # qué punto del cuerpo pinta cada texel
    pm=np.zeros((N,N,3),np.float32);tm=np.full((N,N),-1,np.int32);uv=U*N-.5
    for k,t in enumerate(I):
        q=uv[t];x0,y0=np.maximum(0,np.floor(q.min(0)-.5)).astype(int);x1,y1=np.minimum(N-1,np.ceil(q.max(0)+.5)).astype(int)
        gx,gy=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));(ax,ay),(bx,by),(cx,cy)=q;d=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax)
        if abs(d)<1e-9:continue
        w1=((gx-ax)*(cy-ay)-(gy-ay)*(cx-ax))/d;w2=((bx-ax)*(gy-ay)-(by-ay)*(gx-ax))/d;w0=1-w1-w2;m=(w0>-.08)&(w1>-.08)&(w2>-.08)
        yy,xx=gy[m],gx[m];pm[yy,xx]=w0[m][:,None]*P[t[0]]+w1[m][:,None]*P[t[1]]+w2[m][:,None]*P[t[2]];tm[yy,xx]=k
    return pm,tm
def piel(c): # qué tanto es piel un color (0..1)
    c=c/255.;mx=c.max(-1);mn=c.min(-1);d=mx-mn+1e-6;h=np.where(c[...,0]>=mx-1e-6,((c[...,1]-c[...,2])/d)*60,180);s=d/(mx+1e-6)
    return ss(h,6,11)*(1-ss(h,29,33))*ss(s,.24,.34)*(1-ss(s,.72,.8))*ss(mx,.12,.25)
def viejo_cabeza():
    O=carga();n=len(O['P']);W=np.zeros((n,27));
    for k in range(4):np.add.at(W,(np.arange(n),O['si'][:,k]),O['sw'][:,k])
    im=np.asarray(Image.open(__import__('io').BytesIO(O['tex'])).convert('RGB')); A=np.c_[O['N'],O['U'],W]; P=O['P']
    I=O['I'];c=P[I].mean(1);I=I[(np.abs(c[:,2])<.14)&(c[:,1]>1.5)]
    # fuera el cuello de la chaqueta y de la camisa: queda solo piel, barba y pelo
    c=P[I].mean(1);cl=tex(im,A[I][:,:,3:5].mean(1));fc=F(c);gris=(cl[:,0]-cl[:,2]<14)
    # la barba queda delante y arriba; abajo del cuello, lo gris es tela
    r=np.hypot(c[:,0]+.005,c[:,2]);fu=((np.abs(c[:,2])>.079)&(c[:,1]<1.683)&(c[:,0]<.055)&(fc<1.69))|(gris&(fc<1.636)&(c[:,1]<1.70))
    I=I[~fu]
    return P,A,I,im
def islas(P,A,I,im): # pasa los pedacitos de la cabeza vieja (menos la cara) al cuadro libre de 512x512
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    U=A[:,3:5].copy();cara=U[I].mean(1)[:,1]>1024/1536; n=len(P);nuevo=np.asarray(im).copy();T=I[~cara]
    g=coo_matrix((np.ones(len(T)*2),(np.r_[T[:,0],T[:,0]],np.r_[T[:,1],T[:,2]])),(n,n));_,l=connected_components(g,False)
    cj=[]
    for i in np.unique(l[T[:,0]]):
        v=np.unique(T[l[T[:,0]]==i]);p=U[v]*[1024,1536];a=np.floor(p.min(0)-3).astype(int);b=np.ceil(p.max(0)+3).astype(int);cj.append((b[1]-a[1],b[0]-a[0],a,v))
    cj.sort(key=lambda x:-x[0]);x=y=alto=0;caja=np.zeros((512,512,3),np.uint8)+30
    for h,w,a,v in cj:
        if x+w>512:x=0;y+=alto;alto=0
        assert y+h<=512,('no caben',y,h)
        sub=im[max(0,a[1]):a[1]+h,max(0,a[0]):a[0]+w];caja[y:y+sub.shape[0],x:x+sub.shape[1]]=sub
        U[v]=(U[v]*[1024,1536]-np.maximum(a,0)+[512+x,1024+y])/[1024,1536];x+=w;alto=max(alto,h)
    A=A.copy();A[:,3:5]=U;return A,caja,im[1024:,:512]
def arma(n):
    M=dict(np.load(f'w/{n}/aj.npz'));im=np.asarray(Image.open(f'w/{n}/img0.jpeg').convert('RGB')).astype(np.float32)
    P0,A0,I0,vim=viejo_cabeza();P=M['P'];A=np.c_[M['N'],M['U'],M['W']];I=M['I']
    # --- tono de piel: el de siempre (se mide en las manos y en la cara)
    vs,va=muestras(P0,A0,I0);vc=tex(vim,va[:,3:5]);tv=cKDTree(vs)
    O=carga();hW=np.isin(O['si'][:,0],[17,18,19,20,21,22]);cm=tex(vim,O['U'][hW]);cm=cm[piel(cm)>.7]
    nm=tex(im,M['U']);hn=np.isin(M['W'].argmax(1),[17,18,19,20,21,22]);cn=nm[hn];cn=cn[piel(cn)>.7]
    d,i=tv.query(P,distance_upper_bound=.006);ok=np.isfinite(d);a_=nm[ok];b_=vc[i[ok]];k=(piel(a_)>.7)&(piel(b_)>.5)&(P[ok,1]<1.80);gc=np.median(b_[k],0)/np.median(a_[k],0);gm=np.median(cm,0)/np.median(cn,0)
    print(n,'piel: cara x',gc.round(2),'manos x',gm.round(2),'manos',np.median(cm,0).round(),np.median(cn,0).round())
    pm,tm=mapa(P,M['U'],I);hay=tm>=0;tw=M['W'][I[np.maximum(tm,0),0]].argmax(-1);y=pm[...,1]
    zona=hay&(np.isin(tw,[17,18,19,20,21,22])|(np.isin(tw,[4,5,6,7])&(n!='terno'))|(np.isin(tw,[3,14,2,15,16])&(y>1.44)&(np.hypot(pm[...,0],pm[...,2])<.14)))
    if n=='futbol':zona|=hay&np.isin(tw,[8,9,11,12])&(y>.42)&(y<.68)
    m=piel(cv2.GaussianBlur(im,(0,0),1.2))*zona;m=cv2.GaussianBlur(m.astype(np.float32),(0,0),1.5)
    lej=ss(pm[...,1],1.30,1.50)[...,None];g=(gm*(1-lej)+gc*lej);im2=im*(1+(g-1)*m[...,None])
    # --- cuello: cerca del corte el color pasa al de la cabeza de siempre
    # (la diferencia se mide en el anillo del corte y se va apagando hacia abajo)
    fs=F(vs);an=(np.abs(fs-CORTE)<.004)&(np.hypot(vs[:,0],vs[:,2])<.105);ta=cKDTree(vs[an]);na,ca,aa=vs[an],vc[an],va[an]
    fn=F(P);sn,sna=muestras(P,A,I[(np.abs(P[I].mean(1)[:,2])<.12)&(np.abs(F(P[I].mean(1))-CORTE)<.012)]);k=(np.abs(F(sn)-CORTE)<.003)&(np.hypot(sn[:,0],sn[:,2])<.11);sn,sna=sn[k],sna[k]
    im1=cv2.GaussianBlur(im2,(0,0),2);cs=tex(im1,sna[:,3:5]);d,i=ta.query(sn,k=12);co=np.median(ca[i],1);cz=np.clip((co+6)/(cs+6),.55,1.8);ang=np.arctan2(sn[:,2],sn[:,0]+.02);D=na[i[:,0]]-sn
    N0=aa[i[:,0],:3];giro=lambda a,v,s_:(lambda w:(w@v)/w.sum(1,keepdims=True))(np.exp(-((a[:,None]-ang[None]+np.pi)%(2*np.pi)-np.pi)**2/2/s_**2)+1e-12)
    AG=np.linspace(-np.pi,np.pi,181);RC=giro(AG,cz,.12);RD=giro(AG,D,.05);tab=lambda T,a:np.stack([np.interp(a,AG,T[:,j]) for j in range(T.shape[1])],-1)
    print('  anillo: separación mm',(np.linalg.norm(D,axis=1)*1000).max().round(1),'color',RC.min(0).round(2),RC.max(0).round(2))
    f=pm[...,1]+.65*pm[...,0];q=zona&(f>1.570)&(f<1.67)&(np.hypot(pm[...,0],pm[...,2])<.14);al=ss(f[q],1.575,1.645)*np.clip(m[q]*1.8,0,1);im2[q]*=1+(tab(RC,np.arctan2(pm[q][:,2],pm[q][:,0]+.02))-1)*al[:,None]
    # --- dibujos propios de la camiseta
    if n=='futbol':im2=estampa(im2,pm,tm,M)
    if n=='casual':im2=sombras(im2,pm,tm,M)
    if n in('terno','workout'): # el tono neutro del dibujo le resta a los tres canales lo mismo: un gris azulado casi negro sale azul marino. Para que se vea el gris carbón de la lámina, va más claro y casi sin azul
        b=cv2.GaussianBlur(im2,(0,0),1);k=(hay*ss(b[...,2]-b[...,0],-4,4)).astype(np.float32);k=cv2.GaussianBlur(k,(0,0),1)[...,None]*(1-ss(b.max(-1),60,150))[...,None]
        g_=im2.mean(-1,keepdims=True);im2=im2*(1-k)+(g_+(im2-g_)*.15)*1.65*k
    # --- cuerpo sin cabeza; el cuello calza sobre la superficie de siempre
    vertp=piel(tex(im,M['U']));lim=(np.hypot(P[:,0],P[:,2])<.13)&(fn>1.59);an_=np.arctan2(P[lim][:,2],P[lim][:,0]+.02)
    mv=ss(fn[lim],1.600,1.646)*np.maximum(ss(vertp[lim],.15,.5),ss(fn[lim],1.640,1.646));Pn=P.copy();An=A.copy();Pn[lim]=P[lim]+tab(RD,an_)*mv[:,None]
    ce=(np.abs(P[:,2])<.12)&(np.hypot(P[:,0],P[:,2])<.12)&(fn>1.62)&(fn<1.69);d,i=cKDTree(vs).query(Pn[ce]);e=ss(fn[ce],1.625,1.648)*(1-ss(d,.006,.012));Pn[ce]+=(vs[i]+va[i,:3]*.0003-Pn[ce])*(e*ss(fn[ce],1.638,1.647))[:,None]
    An[ce,:3]=A[ce,:3]*(1-e[:,None])+va[i,:3]*e[:,None];An[ce,5:]=A[ce,5:]*(1-e[:,None])+va[i,5:]*e[:,None]
    P1,A1,I1=recorta(Pn,An,I,F(Pn),CORTE,False)
    if n=='workout':
        rim=lambda x:np.where(x<.045,1.765+(x+.10)*.235,np.maximum(1.785,1.799-(x-.045)*.7));Pc,Ac,Ic=recorta(P,A,I,P[:,1]-rim(P[:,0]),0,True)
        c=Pc[Ic].mean(1);cl=tex(im,Ac[Ic][:,:,3:5].mean(1));sat=cl.max(1)-cl.min(1);osc=(sat<30)&(cl.max(1)<135)
        Ig=Ic[(c[:,0]<.045)|osc|(c[:,1]>1.835)];print('  gorra',len(Ig));Pg=Pc+Ac[:,:3]*.0035;Pg,Ag,Ig=limpia(Pg,Ac,Ig);Ag[:,5:]=0;Ag[:,5+3]=1
        P1,A1,I1=limpia(P1,A1,I1);I1=np.r_[I1,Ig+len(P1)];P1=np.r_[P1,Pg];A1=np.r_[A1,Ag]
    P1,A1,I1=limpia(P1,A1,I1)
    # --- cabeza de siempre, 4 mm por debajo del corte y apenas metida ahí
    A0b,caja,cara=islas(P0,A0,I0,vim);P2,A2,I2=recorta(P0,A0b,I0,F(P0),CORTE-.006,True);h=F(P2)<CORTE-1e-6;P2[h]-=A2[h,:3]*.0010
    if n=='workout': # el pelo queda dentro de la gorra
        r=lambda p:1.772+(p[:,0]+.10)*.24;s=P2[:,1]-r(P2);I2=I2[~((s[I2]>.022).all(1))];
        c0=np.array([-.005,1.80,0]);t=cKDTree(Pg);k=s>-.002;v=P2[k]-c0;P2[k]=c0+v*(1-.07*ss(s[k],-.002,.012))[:,None]
    P2,A2,I2=limpia(P2,A2,I2)
    print('  cuerpo',len(I1),'cabeza',len(I2))
    # --- atlas: relleno de bordes para que no se cuele el fondo al reducir
    fal=(~hay).astype(np.uint8);im3=cv2.inpaint(np.clip(im2,0,255).astype(np.uint8),fal,3,cv2.INPAINT_TELEA) if 0 else np.clip(im2,0,255).astype(np.uint8)
    at=Image.new('RGB',(1024,1536),(40,44,58));at.paste(Image.fromarray(im3).resize((1024,1024),Image.LANCZOS).filter(ImageFilter.UnsharpMask(1,60,2)),(0,0));at.paste(Image.fromarray(cara),(0,1024));at.paste(Image.fromarray(caja),(512,1024))
    d=f'w/{n}/ar';import os;os.makedirs(d,exist_ok=True);at.save(d+'/tex.ppm');at.save(d+'/atlas.png');at.save(d+'/atlas.webp',quality=82,method=6);print('  webp',os.path.getsize(d+'/atlas.webp')//1024,'KB')
    A1[:,4]*=1024/1536
    for nm_,(p,a,i) in dict(cuerpo=(P1,A1,I1),cabeza=(P2,A2,I2)).items():
        a[:,:3]/=np.linalg.norm(a[:,:3],axis=1,keepdims=True)+1e-9;p.astype(np.float64).tofile(f'{d}/{nm_}-pos.f64');a.astype(np.float64).tofile(f'{d}/{nm_}-atr.f64');i.astype(np.uint32).tofile(f'{d}/{nm_}-idx.u32')
    guarda(d,dict(P=np.r_[P1,P2],N=np.r_[A1[:,:3],A2[:,:3]],U=np.r_[A1[:,3:5],A2[:,3:5]],I=np.r_[I1,I2+len(P1)]))
def sombras(im,pm,tm,M): # en ropa clara, las sombras negras de los pliegues (axilas, entrepierna, bastas) quedan como manchas al moverse: ahí va el color de la tela de al lado, un poco más oscuro
    W=M['W'][M['I'][np.maximum(tm,0),0]].argmax(-1);y=pm[...,1];tela=(tm>=0)&(y>.17)&(y<1.53)&~np.isin(W,[3,5,7,*range(17,27)]);L=cv2.GaussianBlur(im,(0,0),.8).mean(-1)
    pi=piel(cv2.GaussianBlur(im,(0,0),1.2))>.3;pi=cv2.dilate(pi.astype(np.uint8),np.ones((7,7)))>0;q=np.argwhere(tela);q=q[(L[tela]>112)&~pi[tela]][::7];t=cKDTree(pm[q[:,0],q[:,1]])
    v=np.argwhere(tela&(L<115));d,i=t.query(pm[v[:,0],v[:,1]],k=40);r=im[q[i][...,0],q[i][...,1]].mean(1)*.80;a=1-ss(L[v[:,0],v[:,1]]/r.mean(-1),.62,.88)
    print('  sombras',len(v),'lejos mm',(np.percentile(d[:,0],[50,99])*1000).round(1));al=np.zeros(L.shape,np.float32);al[v[:,0],v[:,1]]=a;C=im.copy();C[v[:,0],v[:,1]]=r
    al=np.maximum(al,cv2.GaussianBlur(al,(0,0),1.5)*tela)[...,None];return im*(1-al)+C*al
def estampa(im,pm,tm,M):
    from estampas import espalda,escudo
    N=M['N'][M['I']].mean(1)[np.maximum(tm,0)];W=M['W'][M['I'][np.maximum(tm,0),0]].argmax(-1);tor=(tm>=0)&np.isin(W,[0,1,2,15,16])
    def pone(im,E,cx,cy,an,al,mask,sg): # E RGBA; se ve de frente (sg=1) o de espaldas (sg=-1)
        E=E.astype(np.float32);u=(-(pm[...,2]-cx)*sg/an+.5)*E.shape[1]-.5;v=((cy-pm[...,1])/al+.5)*E.shape[0]-.5;s=cv2.remap(E,u.astype(np.float32),v.astype(np.float32),cv2.INTER_AREA,borderMode=cv2.BORDER_CONSTANT,borderValue=(0,0,0,0));a=(s[...,3:]/255)*mask[...,None]
        lum=cv2.GaussianBlur(im.mean(-1),(0,0),6)[...,None];som=np.clip(im.mean(-1,keepdims=True)/np.maximum(lum,1),.8,1.15)
        return im*(1-a)+np.clip(s[...,:3]*som,0,255)*a
    im=pone(im,espalda(),0,1.335,.36,.36,tor&(N[...,0]<-.25),-1)
    im=pone(im,escudo(),-.085,1.385,.062,.074,tor&(N[...,0]>.25),1)
    pi=(tm>=0)&np.isin(W,[0,8,11])
    return pone(im,escudo(),.135,.70,.050,.060,pi&(N[...,0]>.2),1)
if __name__=='__main__':
    for n in sys.argv[1:]:arma(n)
