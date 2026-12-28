# 2) ojos cafés (el bueno, en espejo para el otro), cejas y collares nítidos sobre las cartas de cara y cuello
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageChops
D='./'
def inpaint(a,mk,n=400):
    # rellena fuera de la máscara con el color de al lado
    a=a.astype(np.float32).copy(); m=mk.astype(np.float32); 
    from scipy.ndimage import distance_transform_edt
    i=distance_transform_edt(mk==0,return_distances=False,return_indices=True)
    return a[i[0],i[1]]
def spline(p,n):
    p=[np.array(q,float) for q in p]; p=[2*p[0]-p[1]]+p+[2*p[-1]-p[-2]]; o=[]
    for i in range(1,len(p)-2):
        for t in np.linspace(0,1,60,endpoint=False):
            a,b,c,d=p[i-1:i+3]; o.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    o=np.array(o+[p[-2]]); s=np.r_[0,np.cumsum(np.hypot(*np.diff(o,axis=0).T))]
    q=np.linspace(0,s[-1],n); return np.c_[np.interp(q,s,o[:,0]),np.interp(q,s,o[:,1])]
c0=np.array(Image.open(D+'carta0.ppm')); m0=np.array(Image.open(D+'mask0.pgm')); from scipy.ndimage import binary_erosion
c0=inpaint(c0,binary_erosion(m0>0,iterations=3))
face=Image.fromarray(c0.astype('uint8'))
# ---- ojos: en un recorte a 4x
ox,oy=180,300; S=4
im=face.crop((ox,oy,ox+680,oy+400)).resize((680*S,400*S),Image.LANCZOS)
def P(pts): return [(x*S/2,y*S/2) for x,y in pts]
eye=spline([(150,316),(200,288),(262,271),(325,267),(388,286),(430,319),(452,346),(415,364),(365,380),(300,384),(235,362),(185,334),(150,316)],400)
mk=Image.new('L',im.size,0); ImageDraw.Draw(mk).polygon([tuple(q) for q in P(eye)],fill=255)
yy,xx=np.mgrid[0:im.size[1],0:im.size[0]].astype(np.float32)/(S/2)
cx,cy,r=314,312,60
d=np.hypot(xx-cx,yy-cy)/r
scl=np.array([228,218,211.])*(1-.28*np.clip((312-yy)/45,0,1))[...,None]; scl=scl*(1-.10*np.clip(np.abs(xx-300)/150,0,1)**2)[...,None]
ang=np.arctan2(yy-cy,xx-cx); fib=.5+.5*np.sin(ang*23+3*np.sin(ang*7))
def mix(a,b,t): return a+(b-a)*t[...,None]
i_=mix(np.array([112,66,34.])[None,None],np.array([74,40,20.])[None,None],np.clip((d-.35)/.5,0,1)); i_=i_*(0.92+.16*fib)[...,None]
i_=i_*(1+.35*np.clip((yy-cy)/r,-.6,1))[...,None]              # más clara abajo
i_=mix(i_,np.array([30,16,9.])[None,None],np.clip((d-.80)/.17,0,1))
i_=mix(i_,np.array([12,7,5.])[None,None],np.clip((.44-d)/.07,0,1))
e=mix(scl,i_,np.clip((1.02-d)/.05,0,1))
for hx,hy,hr,k in ((20,22,6,.3),): e=mix(e,np.array([255,252,246.])[None,None],k*np.clip((hr-np.hypot(xx-cx-hx,yy-cy-hy))/3,0,1))
A=np.array(im).astype(np.float32); K=np.array(mk.filter(ImageFilter.GaussianBlur(2.2*S/2))).astype(np.float32)/255
# sombra del párpado de arriba sobre el ojo
e=e*(1-.45*np.clip((290-yy)/22,0,1))[...,None]
A=mix(A,e,K)
# línea de pestañas de arriba, continua
im=Image.fromarray(np.clip(A,0,255).astype('uint8'))
ov=Image.new('L',im.size,0); dd=ImageDraw.Draw(ov)
up=spline([(70,262),(140,292),(200,280),(262,262),(325,257),(388,277),(432,312),(456,348)],200)
for i,(x,y) in enumerate(up):
    t=i/199; w=(4+13*np.sin(np.pi*min(1,t*1.15+.12))**.8)*S/2*.55; dd.ellipse([x*S/2-w,y*S/2-w,x*S/2+w,y*S/2+w],fill=255)
ov=ov.filter(ImageFilter.GaussianBlur(3)); im=Image.composite(Image.new('RGB',im.size,(20,13,12)),im,ov)
A=np.array(im).astype(np.float32)
# cejas más oscuras, como en la hoja
br=np.zeros(xx.shape); L=A@np.array([.3,.59,.11]); 
bp=Image.new('L',im.size,0); ImageDraw.Draw(bp).polygon(P([(62,118),(95,62),(200,46),(330,48),(480,60),(548,105),(540,152),(500,160),(400,142),(260,124),(130,108)]),fill=255); g=np.clip((172-L)/35,0,1)*(np.array(bp)/255.); g=np.array(Image.fromarray((g*255).astype('uint8')).filter(ImageFilter.GaussianBlur(4)))/255
A=A*(1-.42*g)[...,None]
# el otro ojo: espejo del bueno (el de Tripo salió con manchas)
ax=663.; W=A.shape[1]; src=np.clip((2*ax-xx[0])*(S/2),0,W-1).astype(int); M=A[:,src]
def rng(v,a,b,s): return np.clip((v-a)/s,0,1)*np.clip((b-v)/s,0,1)
w=rng(xx,740,1262,45)*rng(yy,28,425,40)
f=lambda a,x0,x1: np.array([a[int(y0*S/2):int(y1*S/2),int(x0*S/2):int(x1*S/2)].mean((0,1)) for y0,y1 in ((430,470),)])[0]
M=M*(f(A,900,1100)/f(A,226,426)); A=mix(A,M,w)

for qx in (cx,2*ax-cx): A=mix(A,np.array([255,252,246.])[None,None],.95*np.clip((12-np.hypot(xx-qx+17,yy-cy+17))/3,0,1))
im=Image.fromarray(np.clip(A,0,255).astype('uint8')).resize((680,400),Image.LANCZOS); 
fm=Image.new('L',(680,400),0); ImageDraw.Draw(fm).rectangle([14,8,665,392],fill=255); face.paste(im,(ox,oy),fm.filter(ImageFilter.GaussianBlur(5)))
face.save(D+'cara.png')
# ---- cuello: collares
c1=np.array(Image.open(D+'carta1.ppm')); m1=np.array(Image.open(D+'mask1.pgm')); c1=inpaint(c1,binary_erosion(m1>0,iterations=4))
n=Image.fromarray(c1.astype('uint8')).resize((3072,3072),Image.LANCZOS); q=lambda pts:[((x*1.024-1024)*3,y*1.024*3) for x,y in pts]
sh=Image.new('L',n.size,0); ds=ImageDraw.Draw(sh); top=Image.new('RGBA',n.size,(0,0,0,0)); dt=ImageDraw.Draw(top)
def cadena(pts,num,r,ry=None):
    for i,(x,y) in enumerate(spline(q(pts),num)):
        ds.ellipse([x-r-3,y-r+5,x+r+3,y+r+9],fill=150)
        dt.ellipse([x-r,y-r,x+r,y+r],fill=(150,138,126,255)); dt.ellipse([x-r+2,y-r+2,x+r-3,y+r-4],fill=(226,220,212,255)); k=r*.36; dt.ellipse([x-k-r*.2,y-k-r*.25,x+k-r*.2,y+k-r*.25],fill=(255,255,252,255))
cadena([(1235,305),(1270,375),(1330,450),(1400,510),(1495,558),(1580,515),(1650,440),(1710,350),(1750,250),(1775,190)],150,7)
cadena([(1200,195),(1260,270),(1340,325),(1420,360),(1505,388),(1590,362),(1670,320),(1740,262),(1795,180)],72,14)
cadena([(1243,100),(1300,155),(1370,195),(1440,212),(1510,217),(1590,207),(1670,185),(1730,150),(1780,90)],46,21)
x,y=q([(1495,597)])[0]; ds.ellipse([x-48,y-72,x+52,y+92],fill=150); dt.ellipse([x-42,y-76,x+42,y+76],fill=(158,146,132,255)); dt.ellipse([x-34,y-68,x+34,y+66],fill=(240,236,230,255)); dt.ellipse([x-22,y-52,x+4,y-6],fill=(255,255,255,255))
sk=Image.fromarray((np.array(n)*np.array([.62,.5,.45])).astype('uint8')); n=Image.composite(sk,n,sh.filter(ImageFilter.GaussianBlur(7))); n.paste(top,(0,0),top)
n=n.resize((1024,1024),Image.LANCZOS); n.save(D+'cuello.png')
v=Image.new('RGB',(2048,1024)); v.paste(face,(0,0)); v.paste(n,(1024,0)); v.save(D+'cartas.png')
