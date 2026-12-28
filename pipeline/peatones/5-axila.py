# 5) La axila del hincha de Barcelona: con el brazo abajo no se veía, pero al levantarlo (parar un taxi, saludar) asomaba una cuña negra bajo la manga.
# Repinta la manga de amarillo y deja el puño como un aro parejo. Se corre una sola vez, sobre la textura de 0-texturas.py.
# Uso: python3 -I 5-axila.py malla.json public/personajes3d/   (malla.json: { pos, uv, idx, ji, jw } del modelo ya decodificado; necesita numpy y Pillow)
import json, sys, numpy as np
from PIL import Image, ImageFilter
malla,R=sys.argv[1:3]
o=json.load(open(malla));P=np.array(o['pos']).reshape(-1,3);U=np.array(o['uv']).reshape(-1,2)*1024;T=np.array(o['idx']).reshape(-1,3);ji=np.array(o['ji']).reshape(-1,4);jw=np.array(o['jw']).reshape(-1,4)/255.
arm=((ji>=4)&(ji<=7))*jw; A=arm.sum(1)
M=np.zeros((1024,1024,5),np.float32);cov=np.zeros((1024,1024),bool)
V=np.hstack([P,A[:,None],np.zeros((len(P),1))])
for t in T:
    a,b,c=U[t]; x0,x1=int(max(0,min(a[0],b[0],c[0])-1)),int(min(1023,max(a[0],b[0],c[0])+2));y0,y1=int(max(0,min(a[1],b[1],c[1])-1)),int(min(1023,max(a[1],b[1],c[1])+2))
    X,Y=np.meshgrid(np.arange(x0,x1)+.5,np.arange(y0,y1)+.5);d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
    if abs(d)<1e-9: continue
    w1=((X-a[0])*(c[1]-a[1])-(c[0]-a[0])*(Y-a[1]))/d;w2=((b[0]-a[0])*(Y-a[1])-(X-a[0])*(b[1]-a[1]))/d;w0=1-w1-w2;m=(w0>-.02)&(w1>-.02)&(w2>-.02)
    M[y0:y1,x0:x1][m]=(w0[...,None]*V[t[0]]+w1[...,None]*V[t[1]]+w2[...,None]*V[t[2]])[m];cov[y0:y1,x0:x1]|=m
im0=Image.open(R+'hincha-barcelona.webp'); c=np.asarray(im0.convert('RGB')).astype(float);L=c@[.3,.59,.11]
Z=Image.open(R+'hincha-barcelona-zonas.webp'); zz=np.asarray(Z).copy()
j=json.load(open(R+'hincha-barcelona.json'));A=np.array(j['juntas']['arm']);F=np.array(j['juntas']['fore']);ax=F-A;ax/=np.linalg.norm(ax)
p=M[...,:3].copy();p[...,2]=abs(p[...,2]);s=(p-A)@ax;dentro=((p-A)-s[...,None]*ax)[...,2]
y=lambda a:(c[...,0]>150)&(c[...,1]>110)&(c[...,2]<120)&(c[...,0]-c[...,2]>90)&(c[...,1]>c[...,0]*.68)
am=cov&y(0)
zona=cov&(p[...,2]>.1)&(p[...,1]>1.0)&(p[...,1]<1.5)&(p[...,2]<.4)
piel=cov&(L>70)&(c[...,1]<c[...,0]*.72)&(s>.2)
puño=(s>.165)&(s<.23)&(dentro>-.045)&(M[...,3]>.5)
q=zona&~am&((L<105)|((c[...,1]<c[...,0]*.6)&(s<.17)))&~puño&(((s>.03)&(s<.30))|(M[...,3]<.5))&~((M[...,3]>.5)&(s>.24)&(L>45))
br=M[...,3]>.45
def crece(m,n):
    for _ in range(n): m=m|np.roll(m,1,0)|np.roll(m,-1,0)|np.roll(m,1,1)|np.roll(m,-1,1)
    return m
sucio=crece(q,3)&((L<125)|(c[...,1]<c[...,0]*.62)|q)
def difuso(m,src,ok): # el color de lo limpio más cercano del mismo tipo, suavizado
    out=np.zeros_like(c);w=np.zeros(L.shape);v=np.where(ok[...,None],src,0);k=ok.astype(float)
    a=v.copy();b=k.copy()
    for _ in range(60):
        a=(a+np.roll(a,1,0)+np.roll(a,-1,0)+np.roll(a,1,1)+np.roll(a,-1,1))/5;b=(b+np.roll(b,1,0)+np.roll(b,-1,0)+np.roll(b,1,1)+np.roll(b,-1,1))/5
        n=(b>1e-3)&(w==0);out[n]=a[n]/b[n][:,None];w[n]=1
    return out,w>0
manga=sucio&~(br&(s>.225));puno=manga&br&(s>.178)&(s<=.225);manga&=~puno;pielq=sucio&br&(s>.225)
Y=np.array([205,160,32.]);K=np.array([150,98,66.])
ok=am&~crece(q,6);oy,hy=difuso(manga,c,ok);sk=cov&br&(s>.25)&(L>85)&(c[...,0]>c[...,1]*1.25)&~crece(q,6);os_,hs=difuso(pielq,c,sk)
d=c.copy();oy[~hy]=Y;os_[~hs]=K
d[manga]=oy[manga]*.93;d[pielq]=os_[pielq]*.9;d[puno]=(38,26,24)
rojo=puno&(s>.212);d[rojo]=(110,34,34)
todo=crece(manga|puno|pielq,1);b=Image.fromarray(d.clip(0,255).astype(np.uint8));f=np.asarray(b.filter(ImageFilter.GaussianBlur(1.2))).astype(float);d[todo]=f[todo]
# fuera de las islas: que la costura no conserve lo oscuro
out=~cov;near=crece(manga|puno|pielq,6)&out
e=d.copy();val=cov.copy()
for _ in range(6):
    n=near&~val
    acc=np.zeros_like(e);cnt=np.zeros(L.shape)
    for ax_,sg in((0,1),(0,-1),(1,1),(1,-1)):
        v2=np.roll(val,sg,ax_);acc+=np.roll(e,sg,ax_)*v2[...,None];cnt+=v2
    g=n&(cnt>0);e[g]=acc[g]/cnt[g][:,None];val|=g
Image.fromarray(e.clip(0,255).astype(np.uint8)).save(R+'hincha-barcelona.webp',quality=82,method=6)
# zonas
Zb=np.asarray(Z.resize((1024,1024),0));u,n=np.unique(Zb[am],axis=0,return_counts=True);zy=u[n.argmax()];u2,n2=np.unique(Zb[sk],axis=0,return_counts=True);zs=u2[n2.argmax()];cu=cov&(s>.178)&(s<.225)&br&(L<70)&~crece(q,6);u3,n3=np.unique(Zb[cu],axis=0,return_counts=True)
sm=lambda m:np.asarray(Image.fromarray(((m)*255).astype(np.uint8)).resize((512,512),Image.BOX))>100
N_=zz.copy();N_[sm(manga|(near&val&~crece(pielq|puno,4)))]=zy;Image.fromarray(N_).save(R+'hincha-barcelona-zonas.webp',lossless=True,quality=100,method=6)
