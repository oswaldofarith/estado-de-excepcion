# 2) sobre las cartas de cara y cuello: ojos cafés nítidos (uno, en espejo para el otro), cejas, labios, y la cadena
# dorada con su dije. También deja, en una esquina libre, la muestra de color de los aretes (4-malla.mjs)
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import distance_transform_edt, binary_erosion, gaussian_filter
S=4
def inpaint(a,mk):
    i=distance_transform_edt(mk==0,return_distances=False,return_indices=True); return a[i[0],i[1]]
def spline(p,n):
    p=[np.array(q,float) for q in p]; p=[2*p[0]-p[1]]+p+[2*p[-1]-p[-2]]; o=[]
    for i in range(1,len(p)-2):
        for t in np.linspace(0,1,60,endpoint=False):
            a,b,c,d=p[i-1:i+3]; o.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    o=np.array(o+[p[-2]]); s=np.r_[0,np.cumsum(np.hypot(*np.diff(o,axis=0).T))]
    q=np.linspace(0,s[-1],n); return np.c_[np.interp(q,s,o[:,0]),np.interp(q,s,o[:,1])]
def carta(k,er):
    c=np.array(Image.open(f'carta{k}.ppm')); m=np.array(Image.open(f'mask{k}.pgm'))>0; return inpaint(c,binary_erosion(m,iterations=er)).astype(np.float32)
mix=lambda a,b,t: a+(b-a)*np.clip(t,0,1)[...,None]
C=lambda *v: np.array(v,float)[None,None]
# borra algo y lo rellena con el color de alrededor (promedio pesado, sin costura)
def cura(a,poly,b=4,s=14):
    m=Image.new('L',(1024,1024),0); ImageDraw.Draw(m).polygon(poly,fill=255); M=np.array(m)/255.; w=1-(gaussian_filter(M,3)>.02)
    num=np.stack([gaussian_filter(a[...,q]*w,s) for q in range(3)],-1); den=gaussian_filter(w.astype(float),s)[...,None]+1e-6
    return mix(a,num/den,gaussian_filter(M,b)*1.15)

A=carta(0,3)
yy,xx=np.mgrid[0:1024,0:1024].astype(np.float32)
A=cura(A,[(760,372),(806,372),(806,452),(752,466),(742,452),(768,430),(764,410)],5,12)  # el borde rasgado del párpado
for x,y in ((354,755),(657,760)): A=cura(A,[(x+9*np.cos(t),y+8*np.sin(t)) for t in np.linspace(0,6.28,20)],3,8)
# ---- el ojo derecho de la imagen, en un recorte a 4x
x0,y0,w,h=560,360,260,130
im=Image.fromarray(np.clip(A,0,255).astype('uint8')).crop((x0,y0,x0+w,y0+h)).resize((w*S,h*S),Image.LANCZOS); E=np.array(im).astype(np.float32)
Y,X=np.mgrid[0:h*S,0:w*S].astype(np.float32); X=X/S+x0; Y=Y/S+y0
P=lambda pts:[((x-x0)*S,(y-y0)*S) for x,y in pts]
arriba=[(615,436),(634,421),(655,407),(680,399),(706,399),(731,407),(752,419),(770,432)]
abajo=[(757,444),(737,456),(711,464),(684,465),(658,458),(636,447),(615,436)]
mk=Image.new('L',im.size,0); ImageDraw.Draw(mk).polygon(P(spline(arriba+abajo,400)),fill=255)
K=np.array(mk.filter(ImageFilter.GaussianBlur(1.0*S))).astype(np.float32)/255
cx,cy,r=690,425,31; d=np.hypot(X-cx,Y-cy)/r; an=np.arctan2(Y-cy,X-cx)
bl=C(228,218,210)*(1-.16*np.clip(np.abs(X-690)/75,0,1)**2)[...,None]
bl=mix(bl,C(205,150,135),.55*np.clip((628-X)/10,0,1))                       # lagrimal
fib=.5+.5*np.sin(an*23+3*np.sin(an*7))
iri=mix(C(100,60,34),C(62,35,19),(d-.4)/.45)*(.9+.2*fib)[...,None]*(1+.38*np.clip((Y-cy)/r,-.7,1))[...,None]
iri=mix(iri,C(28,15,9),(d-.80)/.16); iri=mix(iri,C(11,7,5),(.42-d)/.07)
e=mix(bl,iri,(1.02-d)/.05)
e=mix(e,C(170,118,84),.35*np.clip((5-np.hypot(X-cx-10,Y-cy-12))/3,0,1))
e=e*(1-.42*np.clip((415-Y)/11,0,1))[...,None]                                 # sombra del párpado
E=mix(E,e,K)
E=mix(E,C(255,252,246),.95*np.clip((6.2-np.hypot(X-cx+9,Y-cy+10))/1.6,0,1))
def linea(pts,an0,an1,col,op,bl=.6,n=240):
    global E
    o=Image.new('L',im.size,0); dd=ImageDraw.Draw(o)
    for i,(x,y) in enumerate(spline(P(pts),n)):
        t=i/(n-1); q=(an0+(an1-an0)*np.sin(np.pi*min(1,t*.95+.08))**.8)*S; dd.ellipse([x-q,y-q,x+q,y+q],fill=255)
    E=mix(E,C(*col),op*np.array(o.filter(ImageFilter.GaussianBlur(bl*S))).astype(np.float32)/255)
linea([(622,430),(655,404),(682,396),(708,396),(734,404),(756,416),(778,424)],1.2,4.6,(22,14,12),.97)  # pestañas, con la puntita hacia afuera
linea([(768,434),(745,453),(712,467),(684,468)],.5,1.1,(70,42,34),.6)
linea([(632,408),(660,390),(690,383),(720,386),(748,397),(770,410)],.6,1.5,(112,72,56),.55,1.0)         # pliegue del párpado
ojo=np.array(Image.fromarray(np.clip(E,0,255).astype('uint8')).resize((w,h),Image.LANCZOS)).astype(np.float32)
R=A.copy(); R[y0:y0+h,x0:x0+w]=ojo
rng=lambda v,a,b,s: np.clip((v-a)/s,0,1)*np.clip((b-v)/s,0,1)
A=mix(A,R,rng(xx,x0+4,x0+w-4,14)*rng(yy,y0+2,y0+h-2,10))
# el otro, en espejo: eje x=516, ajustado al tono de su lado
eje=516.; M=A[:,np.clip(2*eje-np.arange(1024),0,1023).astype(int)]
A0=A; f=A0[478:494,250:420].mean((0,1))/M[478:494,250:420].mean((0,1)); A=mix(A0,M*f,rng(xx,204,452,14)*rng(yy,366,486,12))
# cejas más oscuras y labios más vivos, como en la hoja
L=A@np.array([.3,.59,.11]); zona=rng(yy,282,372,8)*np.maximum(rng(xx,196,462,8),rng(xx,570,836,8))
g=gaussian_filter(np.clip((128-L)/34,0,1)*zona,1.2); A=A*(1-g[...,None]*np.array([.46,.44,.36]))
lab=np.clip((A[...,0]-A[...,1]-48)/16,0,1)*rng(yy,722,850,10)*rng(xx,350,672,14); lab=gaussian_filter(lab,2.5)
A=A*(1+lab[...,None]*np.array([.06,-.10,-.10]))
A=mix(A,C(110,52,46),.5*gaussian_filter((np.abs(yy-(768+5*np.cos((xx-509)/36)*np.clip(1-np.abs(xx-509)/140,0,1)-3*np.clip(np.abs(xx-509)/140,0,1)))<1.6)*(np.abs(xx-509)<138)*1.,1.3))
A=mix(A,A*1.10+14,.8*np.exp(-(((xx-512)/48)**2+((yy-800)/10)**2)))
# muestras: el arete (dorado arriba, cristal, dorado abajo) y el dorado liso
sw=np.zeros((48,48,3)); t=np.linspace(0,1,48)[:,None]; u=np.linspace(0,1,48)[None]
oro=C(214,164,82)*(.72+.5*np.clip(np.sin(u*np.pi*4),0,1))[...,None]; cri=C(243,230,200)*(.80+.28*(np.sin(u*np.pi*8+t*9)>.2))[...,None]
A[970:1018,6:54]=mix(np.broadcast_to(oro,(48,48,3)),np.broadcast_to(cri,(48,48,3)),np.broadcast_to(np.clip((t-.30)/.06,0,1)*np.clip((.86-t)/.06,0,1),(48,48)))
A[970:1018,62:110]=oro
Image.fromarray(np.clip(A,0,255).astype('uint8')).save('cara.png')
# ---- cuello: sin azul en el borde del escote, la cadena vieja borrada y la nueva encima
N=carta(1,4)
az=gaussian_filter(np.clip((34-(N[...,0]-N[...,2]))/12,0,1)*(yy>560),2.5); piel=gaussian_filter(N,(26,26,0)); piel=N[600:760,380:640].mean((0,1))
N=mix(N,np.broadcast_to(piel,N.shape),az*.9)
cad=[(150,214),(205,276),(242,310),(300,350),(374,392),(440,432),(509,468),(580,434),(640,404),(706,366),(750,332),(790,290),(850,214)]
T=3; n=Image.fromarray(np.clip(N,0,255).astype('uint8')).resize((1024*T,1024*T),Image.LANCZOS)
v=Image.new('L',(1024,1024),0); ImageDraw.Draw(v).line([tuple(q) for q in spline(cad,300)],fill=255,width=16); ImageDraw.Draw(v).rectangle([490,470,528,525],fill=255)
liso=np.stack([gaussian_filter(N[...,q],16) for q in range(3)],-1); N=mix(N,liso,gaussian_filter(np.array(v)/255.,3)); n=Image.fromarray(np.clip(N,0,255).astype('uint8')).resize((1024*T,1024*T),Image.LANCZOS)
sh=Image.new('L',n.size,0); ds=ImageDraw.Draw(sh); top=Image.new('RGBA',n.size,(0,0,0,0)); dt=ImageDraw.Draw(top)
for i,(x,y) in enumerate(spline(cad,170)):
    x*=T; y*=T; q=(3.1 if i%14 else 5.4)*T; ds.ellipse([x-q,y-q+3*T,x+q,y+q+4*T],fill=170)
    dt.ellipse([x-q,y-q,x+q,y+q],fill=(142,92,34,255)); dt.ellipse([x-q*.72,y-q*.8,x+q*.6,y+q*.45],fill=(222,170,84,255) if i%2 else (196,142,62,255)); k=q*.3; dt.ellipse([x-k-q*.2,y-k-q*.3,x+k-q*.2,y+k-q*.3],fill=(255,236,180,255))
x,y=509*T,497*T; ds.ellipse([x-18*T,y-20*T,x+19*T,y+27*T],fill=180)
for a,b,c in ((17,22,(142,92,34,255)),(15.4,20.4,(226,174,88,255)),(11.6,16.2,(150,102,48,255)),(10.6,15.2,(244,236,222,255))): dt.ellipse([x-a*T,y-b*T,x+a*T,y+b*T],fill=c)
dt.ellipse([x-7*T,y-10*T,x+1*T,y-1*T],fill=(255,255,252,255)); dt.ellipse([x-4*T,y-28*T,x+4*T,y-20*T],fill=(226,174,88,255))
sk=Image.fromarray((np.array(n)*np.array([.66,.54,.48])).astype('uint8')); n=Image.composite(sk,n,sh.filter(ImageFilter.GaussianBlur(2.4*T))); n.paste(top,(0,0),top)
n=n.resize((1024,1024),Image.LANCZOS); n.save('cuello.png')
v=Image.new('RGB',(2048,1024)); v.paste(Image.open('cara.png'),(0,0)); v.paste(n,(1024,0)); v.save('cartas.png')
