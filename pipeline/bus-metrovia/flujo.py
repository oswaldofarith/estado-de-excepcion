import sys,numpy as np,cv2; from PIL import Image
k=sys.argv[1]; V='/tmp/w/v/'
f={'der':V+'bus-derecha.png','izq':V+'bus-izquierda.png','fre':V+'bus-frente.png','atr':V+'bus-atras.png'}[k]
lee=lambda f:np.array(Image.open(f).convert('RGB'))
m=lee(f'/tmp/w/o/m-{k}.png'); s=lee(f); H,W=m.shape[:2]; s=cv2.resize(s,(W,H))
def bb(a): q=(a.astype(int).sum(-1)<690).astype('uint8'); q=cv2.morphologyEx(q,cv2.MORPH_OPEN,np.ones((5,5))); y,x=np.nonzero(q); return x.min(),x.max(),y.min(),y.max()
a,b=bb(m),bb(s)
# lámina llevada a la caja del modelo
A=np.array([[ (b[1]-b[0])/(a[1]-a[0]),0,0],[0,(b[3]-b[2])/(a[3]-a[2]),0]]); A[0,2]=b[0]-A[0,0]*a[0]; A[1,2]=b[2]-A[1,1]*a[2]
s0=cv2.warpAffine(s,A,(W,H),flags=cv2.INTER_CUBIC|cv2.WARP_INVERSE_MAP,borderValue=(255,)*3)
sc=.5 if W>2000 else .6
g=lambda q:cv2.GaussianBlur(cv2.resize(cv2.cvtColor(q,cv2.COLOR_RGB2GRAY),None,fx=sc,fy=sc,interpolation=cv2.INTER_AREA),(0,0),1.2)
d=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); d.setPatchSize(16); d.setPatchStride(4); d.setFinestScale(1); d.setVariationalRefinementAlpha(60)
F=d.calc(g(m),g(s0),None)
for c in range(2): 
    q=np.clip(F[...,c]*4+128,0,255).astype('uint8'); q=cv2.medianBlur(q,31); F[...,c]=cv2.GaussianBlur((q.astype('float32')-128)/4,(0,0),7)
# suave: una función de x, otra de y y un resto de grado bajo; así los letreros no quedan ondulados
h_,w_=F.shape[:2]; gm=g(m).astype('float32'); 
w8=np.hypot(cv2.Sobel(gm,3,1,0) if 0 else cv2.Sobel(gm,cv2.CV_32F,1,0),cv2.Sobel(gm,cv2.CV_32F,0,1)); w8=np.clip(w8,0,120)+1; w8*=(gm<250)
def med(v,w): 
    o=np.argsort(v,0); vv=np.take_along_axis(v,o,0); ww=np.cumsum(np.take_along_axis(w,o,0),0); i=(ww>=ww[-1]/2).argmax(0); return np.take_along_axis(vv,i[None],0)[0], ww[-1]
def liso(v,w,sg): 
    w=w/(w.max()+1e-9)+1e-6; f=lambda q:cv2.GaussianBlur(q.astype('float32')[None],(0,0),sigmaX=sg,sigmaY=.1,borderType=cv2.BORDER_REPLICATE)[0]; return f(v*w)/f(w)
yy,xx=np.mgrid[0:h_,0:w_]; xn=(xx/w_*2-1).ravel()[::37]; yn=(yy/h_*2-1).ravel()[::37]
bas=lambda x,y:np.stack([x**i*y**j for i in range(6) for j in range(4) if i+j<=6],-1)
sgx,sgy=(18,10) if W>2000 else (25,25)
G=np.zeros_like(F)
for c in range(2):
    r=F[...,c].copy()
    for _ in range(3):
        q=liso(*med(r,w8),sgx); G[...,c]+=q[None]; r-=q[None]
        q=liso(*med(r.T,w8.T),sgy); G[...,c]+=q[:,None]; r-=q[:,None]
        A_=bas(xn,yn); ww=w8.ravel()[::37]; v=r.ravel()[::37]; z=ww.copy()
        for _k in range(8):
            co=np.linalg.lstsq(A_*np.sqrt(z)[:,None],v*np.sqrt(z),rcond=None)[0]; e=np.abs(A_@co-v); z=ww/(1+(e/2)**2)
        pr=(bas((xx/w_*2-1).ravel(),(yy/h_*2-1).ravel())@co).reshape(h_,w_).astype('float32'); G[...,c]+=pr; r-=pr
sg=20 if W>2000 else 26; R_=F-G; wn=w8/(w8.max())+1e-4
b=lambda q:cv2.GaussianBlur(q.astype('float32'),(0,0),sg)
for _ in range(2):
    d_=np.stack([b(R_[...,c]*wn)/b(wn) for c in range(2)],-1); G+=d_; R_=F-G
F=G
F=cv2.resize(F,(W,H))/sc; print(k,'corrimiento max',np.abs(F).max((0,1)),'medio',np.abs(F).mean((0,1)))
yy,xx=np.mgrid[0:H,0:W].astype('float32'); X=xx+F[...,0]; Y=yy+F[...,1]
mx=(A[0,0]*X+A[0,2]).astype('float32'); my=(A[1,1]*Y+A[1,2]).astype('float32')
o=cv2.remap(s,mx,my,cv2.INTER_CUBIC,borderValue=(255,)*3)
Image.fromarray(o).save(f'/tmp/w/o/s-{k}.png'); np.save(f'/tmp/w/o/map-{k}.npy',np.stack([mx,my]))
mz=(m.astype(int)+o)//2; Image.fromarray(mz.astype('uint8')).save(f'/tmp/w/o/mz-{k}.png')
e=np.abs(m.astype(int)-o).mean(); print('dif',e, np.abs(m.astype(int)-s0).mean())
