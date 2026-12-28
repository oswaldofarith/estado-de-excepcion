# Las zonas de ropa de los siete peatones: a partir del color de su textura y de en qué parte del cuerpo cae cada punto, separa la piel
# (rojo), la ropa de arriba (verde) y la de abajo (azul); lo demás (pelo, zapatos, correa, cartera) queda en negro. Escribe
# public/personajes3d/<id>-zonas.webp e imprime la luz media de cada zona, que va en TELA (src/peatonropa.js).
# python3 pipeline/peatones/2-zonas.py CARPETA_DE_LOS_GLB   (necesita numpy y Pillow)
import json,struct,io,os,sys
import numpy as np
from PIL import Image
SRC=sys.argv[1].rstrip('/')+'/' # la carpeta con los .glb originales
JUEGO=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../public/personajes3d/')
F={'hincha-barcelona':'01','hincha-emelec':'02','senora-vestido':'03','hombre-afroecuatoriano':'04','hombre-mayor-guayabera':'05','mujer-curvilinea':'06a','nino-7-anos':'06b'}
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
def carga(id):
    b=open(SRC+F[id]+'-'+id+'.glb','rb').read(); jl=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+jl]); B=b[28+jl:]
    def acc(i):
        a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]; t=np.dtype(CT[a['componentType']])
        o=v.get('byteOffset',0)+a.get('byteOffset',0); st=v.get('byteStride',n*t.itemsize); c=a['count']
        r=np.frombuffer(B,np.uint8,count=(c-1)*st+n*t.itemsize,offset=o)
        idx=(np.arange(c)[:,None]*st+np.arange(n*t.itemsize)[None]).ravel(); x=r[idx].tobytes(); x=np.frombuffer(x,t).reshape(c,n).astype(np.float64)
        if a.get('normalized'): x=x/np.iinfo(t).max
        return x
    p=j['meshes'][0]['primitives'][0]; A=p['attributes']
    return acc(A['POSITION']),acc(A['NORMAL'])[:,:3],acc(A['TEXCOORD_0']),acc(p['indices']).astype(int).reshape(-1,3)
def raster(P2,T,vals,W,H,z=None):
    out=np.zeros((H,W,vals.shape[1])); zb=np.full((H,W),-1e9); cov=np.zeros((H,W),bool)
    for t in T:
        a,b,c=P2[t]; x0=max(0,int(min(a[0],b[0],c[0])-1)); x1=min(W-1,int(max(a[0],b[0],c[0])+1)); y0=max(0,int(min(a[1],b[1],c[1])-1)); y1=min(H-1,int(max(a[1],b[1],c[1])+1))
        if x1<x0 or y1<y0: continue
        X,Y=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5); d=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
        if abs(d)<1e-12: continue
        u=((b[1]-c[1])*(X-c[0])+(c[0]-b[0])*(Y-c[1]))/d; v=((c[1]-a[1])*(X-c[0])+(a[0]-c[0])*(Y-c[1]))/d; w=1-u-v
        e=-0.02 if z is None else 0
        m=(u>=e)&(v>=e)&(w>=e)
        if not m.any(): continue
        if z is not None:
            zz=u*z[t[0]]+v*z[t[1]]+w*z[t[2]]; m&=zz>zb[y0:y1+1,x0:x1+1]; zb[y0:y1+1,x0:x1+1][m]=zz[m]
        q=u[...,None]*vals[t[0]]+v[...,None]*vals[t[1]]+w[...,None]*vals[t[2]]
        out[y0:y1+1,x0:x1+1][m]=q[m]; cov[y0:y1+1,x0:x1+1]|=m
    return out,cov
def tex(id,l=1024):
    return np.asarray(Image.open(JUEGO+id+'.webp').convert('RGB').resize((l,l))).astype(np.float64)/255
lin=lambda c: np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
W=np.array([.2126,.7152,.0722])
def lab(c):
    l=lin(c)@np.array([[.4124,.2126,.0193],[.3576,.7152,.1192],[.1805,.0722,.9505]])/np.array([.95,1,1.089])
    f=np.where(l>.008856,np.cbrt(np.maximum(l,1e-9)),7.787*l+16/116); return np.stack([116*f[...,1]-16,500*(f[...,0]-f[...,1]),200*(f[...,1]-f[...,2])],-1)
# por modelo: zona → (y mínima, y máxima) donde puede estar; semilla de color en una caja; peso de la luz
CFG={
 'hincha-barcelona':dict(S=(-.12,.6),T=(-.03,.37),B=(-.46,.06),H=(.365,.6),A=(.13,.37),Z=(-.6,-.41),cuello=.345),
 'hincha-emelec':dict(S=(-.6,.6),T=(-.03,.37),B=(-.23,-.004),H=(.33,.6),A=(.02,.37),Z=(-.6,-.42),cuello=.345),
 'senora-vestido':dict(S=(-.6,.6),T=(-.42,.36),B=(-.42,.36),H=(.33,.6),A=(-.1,.35),Z=(-.6,-.43),cuello=.345),
 'hombre-afroecuatoriano':dict(S=(-.12,.6),T=(.03,.40),B=(-.47,.05),H=(.36,.6),A=(.02,.07),Z=(-.6,-.42),cuello=.36),
 'hombre-mayor-guayabera':dict(S=(-.12,.6),T=(.02,.39),B=(-.47,.05),H=(.34,.6),A=(0,.06),Z=(-.6,-.42),cuello=.345),
 'mujer-curvilinea':dict(S=(-.6,.6),T=(-.03,.35),B=(-.46,.04),H=(.17,.6),Z=(-.6,-.45),cuello=.1),
 'nino-7-anos':dict(S=(-.42,.6),T=(-.06,.32),B=(-.25,.0),H=(.27,.6),A=(.2,.32),Z=(-.6,-.40),cuello=.30),
}
BR=(37,16,22) # cuero
PRO={ # colores (Lab) de cada zona; varios por zona
 'hincha-barcelona':dict(A=[(12,8,3),(25,28,12)],Z=[(20,0,-2),(75,0,0),(45,0,-3)]),
 'hincha-emelec':dict(A=[(72,0,-3),(60,0,-5)],Z=[(25,10,10),(35,13,14)]),
 'hombre-afroecuatoriano':dict(A=[(8,0,0)],Z=[(10,0,0),(25,0,0)],B=[(20,0,-1),(28,0,-2)]),
 'hombre-mayor-guayabera':dict(A=[(28,16,16),(40,18,22)],Z=[(25,14,14),(38,16,20)],H=[(65,0,1),(40,1,2),(25,1,2)]),
 'mujer-curvilinea':dict(Z=[(50,8,10),(38,8,8)]),
 'nino-7-anos':dict(Z=[(45,0,-3),(75,0,0),(25,0,-2)],A=[]),
}
def seeds(id,L,p,cov):
    y,z,x=p[...,1],p[...,2],p[...,0]; med=lambda m:[tuple(np.percentile(L[m&cov],q,axis=0)) for q in (50,)]
    def q3(m):
        q=L[m&cov]; o=np.argsort(q[:,0]); n=len(o); return [tuple(np.median(q[o[int(n*a):int(n*b)]],0)) for a,b in ((.03,.2),(.3,.6),(.75,.97))]
    c=CFG[id]; hip=c['B'][1]+(.06 if id=='hincha-emelec' else 0)
    s=dict(S=q3((np.abs(z)>.165)&(y<.02)&(y>-.12))+q3((y>.37)&(y<.42)&(x>.055)&(np.abs(z)<.03)),
      T=q3((y>.12)&(y<.25)&(np.abs(z)<.07)&((x>0) if id!='hincha-emelec' else (x<0))),B=q3((y<hip-.1)&(y>hip-.2)&(np.abs(z)<.1)),
      H=q3(y>.475),Z=q3(y<-.475),A=[])
    s.update({k:v for k,v in PRO.get(id,{}).items()}); return s
def zonas(id):
    P,N,UV,T=carga(id); p,cov=raster(UV*1024,T,P,1024,1024); t=tex(id); L=lab(t); y,z,x=p[...,1],p[...,2],p[...,0]; c=CFG[id]; s=seeds(id,L,p,cov)
    D={}
    for k in 'STBHAZ':
        if k not in c or not s[k]: continue
        w=.35 if k in 'STB' else .5
        e=np.min([np.sqrt((w*(L[...,0]-q[0]))**2+(L[...,1]-q[1])**2+(L[...,2]-q[2])**2) for q in s[k]],0)
        D[k]=np.where((y>=c[k][0])&(y<=c[k][1]),e,1e3)
    extra(id,D,L,p)
    ks=list(D); E=np.stack([D[k] for k in ks],-1)
    # suaviza los costos dentro de la malla, para que no queden puntitos
    Q=np.where(cov[...,None],np.minimum(E,60),0); C=cov.astype(float)
    def bl(a,r=2):
        for ax in (0,1): a=sum(np.roll(a,i,ax) for i in range(-r,r+1))/(2*r+1)
        return a
    Q=np.stack([bl(Q[...,i]) for i in range(len(ks))],-1)/np.maximum(bl(C),1e-3)[...,None]
    Q=.5*Q+.5*np.minimum(E,60)
    lab_=np.array([ord(k) for k in ks])[Q.argmin(-1)]
    lab_=lleno(lab_,cov); return lab_,p,cov,t
def lleno(l,cov):
    l=l.copy(); l[~cov]=0
    # mayoría de 5x5 y luego se rellena hacia afuera, para que ni el filtrado ni las costuras tomen otra zona
    for _ in range(2):
        v=np.stack([sum(np.roll(np.roll(l==k,a,0),b,1).astype(int) for a in range(-2,3) for b in range(-2,3)) for k in map(ord,'STBHAZ')],-1)
        n=np.array([ord(k) for k in 'STBHAZ'])[v.argmax(-1)]; l=np.where(cov,n,0)
    for _ in range(10):
        h=l==0
        for a,b in ((0,1),(0,-1),(1,0),(-1,0)):
            q=np.roll(l,(a,b),(0,1)); m=h&(l==0)&(q>0); l[m]=q[m]
    return l
def extra(id,D,L,p):
    x,y,z=p[...,0],p[...,1],p[...,2]; far=lambda k,m: D.__setitem__(k,np.where(m,1e3,D[k])); az=np.abs(z)
    # la cara y el cuello son piel o pelo; el torso nunca es piel
    if id=='senora-vestido':
        br=np.sqrt((.3*(L[...,0]-32))**2+(L[...,1]-19)**2+(L[...,2]-24)**2)
        zf=np.where(x>0,.07+(y-.33)*.56,.064+(y-.33)*.717); tira=(np.abs(z-zf)<.018)&(y>.03)&(y<.35)
        bolso=(z<np.interp(y,[-.09,.05],[-.075,-.062]))&(z>np.interp(y,[-.09,-.015,.048,.06],[-.184,-.180,-.150,-.140]))&(y<.052)&(y>-.09)
        D['A']=np.where((tira&(br<17))|(bolso&(br<30)&(L[...,2]>-2)&((L[...,0]<62))),0,1e3)
        crema=np.sqrt((.35*(L[...,0]-78))**2+(L[...,1]-3)**2+(L[...,2]-24)**2); crema=np.minimum(crema,np.sqrt((.35*(L[...,0]-50))**2+(L[...,1]-3)**2+(L[...,2]-22)**2))
        D['T']=np.where((y<.355)&(y>-.42),crema,1e3); D['B']=np.where((y<.355)&(y>-.42),14,1e3)
        torso=((az<.115)&(y<.27)&(y>-.375))|((y<.02)&(y>-.375)&(az<.13)); far('S',torso)
        far('S',(y>.20)&(y<.275)); far('S',(y>-.38)&(y<=.20)&(az<.12)); far('S',(y<-.13)&(y>-.38)); far('T',(az>.165)&(y<.17)); far('B',(az>.165)&(y<.17)); yb=.282+.05*(az/.075)**2; far('S',(y<.336)&((x<0)|(y<yb-.004))&(y>.2)); q=(y>yb+.006)&(x>0)&(az<.075); far('T',q); far('B',q)
        return
    lim={'hincha-barcelona':(.30,-.06),'hincha-emelec':(.31,-.18),'hombre-afroecuatoriano':(.30,.0),'hombre-mayor-guayabera':(.30,.0),'mujer-curvilinea':(.26,-.40),'nino-7-anos':(.25,-.18)}[id]
    far('S',(az<.09)&(y<lim[0])&(y>lim[1]))
    if id!='mujer-curvilinea': far('S',(y>(.17 if id=='nino-7-anos' else .2))&(y<lim[0]))
    else:
        far('S',(az>.055)&(y>.24)&(y<.305)); far('S',(y>.24)&(y<.275)); rojo=((L[...,1]>30)&(y>.17)&(az<.12)|(L[...,1]>15)&(az>.045)&(y>.245))&(y<.33); far('H',rojo); far('S',rojo&(az>.05))
    if id=='hombre-afroecuatoriano': far('S',(y<-.13)); far('T',az<.0); 
    if id=='hincha-barcelona': far('A',(y>.2)&(y<.30)); q=(y>.298)&(y<np.where(x>.02,.332,.36))&((L[...,0]<27)|(L[...,1]>21)&(L[...,0]<38)); D['A']=np.where(q,0,D['A'])
    if id=='hincha-emelec':
        ch=np.hypot(L[...,1],L[...,2]); D['A']=np.where((x>0)&(y<.35)&(y>-.035)&(np.abs(z-(-.045+(.17-y)*-.60+.045+.0))<.07)&(ch<20)&(L[...,0]>30),0,1e3)
    if id=='hombre-afroecuatoriano':
        far('H',(y<.395)|((x>.015)&(y<.443)))
        zz=(y<-.452)|((y<-.435)&(x>.035)); D['Z']=np.where(zz,0,1e3); far('B',zz)
    if id=='hombre-mayor-guayabera': far('A',az>.118); far('S',((x<0)&(y>.385))|((x<.04)&(y>.475)))
    if id=='mujer-curvilinea': far('H',(y<.33)&(x>.0)&(L[...,0]>30)); far('S',(x<-.01)&(y>.16)&(y<.31)&(az<.12))
def refs(id,l,t):
    y=lin(t)@W; return {k:float(np.median(y[l==ord(k)])) for k in 'STBHAZ' if (l==ord(k)).any()}
def refS(l,t): return np.percentile(lin(t)[l==ord('S')],72,axis=0)
def uno(id):
    l,p,cov,t=zonas(id); m=np.stack([(l==ord(k))*255 for k in 'STB'],-1).astype('u1')
    Image.fromarray(m).resize((512,512),Image.BOX).save(JUEGO+id+'-zonas.webp',lossless=True,quality=100,method=6)
    return id,dict(pelo=CFG[id]['cuello'],**{k:round(v,3) for k,v in refs(id,l,t).items() if k!='S'},S=[round(float(x),3) for x in refS(l,t)])
if __name__=='__main__':
    for id in F: print(*uno(id))
