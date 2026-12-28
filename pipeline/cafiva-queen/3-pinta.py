# 3) sobre los cuadros de cara y cuello: ojos cafés y cejas como en la hoja, labios, piel limpia y la cadena fina de oro;
# después junta todo en una textura de 1024×1536 (la de Tripo a la mitad, y abajo la cara, el cuello y las muestras de color)
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import binary_dilation, binary_erosion, distance_transform_edt, gaussian_filter
R=1024; PAD=.03; C=[(-.058,.058,.350,.466),(-.052,.052,.236,.350)]
LENTE,ORO,PERLA=(126,94,91),(214,166,84),(240,232,220)
def carga(i): return np.array(Image.open(f'carta{i}.ppm')).astype(np.float32),np.array(Image.open(f'mask{i}.pgm'))>0
def rellena(a,ok): i=distance_transform_edt(~ok,return_distances=False,return_indices=True); return a[i[0],i[1]]
def difumina(a,ok,s): w=gaussian_filter(ok.astype(np.float32),s); return np.stack([gaussian_filter(a[...,k]*ok,s) for k in range(3)],-1)/np.maximum(w,1e-4)[...,None]
def mix(a,b,t): return a+(np.asarray(b,np.float32)-a)*np.asarray(t)[...,None]
def spline(p,n):
    p=[np.array(q,float) for q in p]; p=[2*p[0]-p[1]]+p+[2*p[-1]-p[-2]]; o=[]
    for i in range(1,len(p)-2):
        for t in np.linspace(0,1,60,endpoint=False):
            a,b,c,d=p[i-1:i+3]; o.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    o=np.array(o+[p[-2]]); s=np.r_[0,np.cumsum(np.hypot(*np.diff(o,axis=0).T))]; q=np.linspace(0,s[-1],n)
    return np.c_[np.interp(q,s,o[:,0]),np.interp(q,s,o[:,1])]
yy,xx=np.mgrid[0:R,0:R].astype(np.float32)
# ---- cara
a,ok=carga(0); ok=binary_erosion(ok,iterations=3)
AX,EX,EY=516.,178.,470.
u=np.abs(xx-AX)-EX; v=yy-EY; lado=np.sign(xx-AX)
rosa=(np.abs(a-np.array(LENTE)).sum(-1)<70)&(yy>350)&(yy<640)
ojo=(np.hypot((u-4)/112,(v+4)/64)<1)
ceja=(np.abs(xx-AX)>42)&(yy>318)&(yy<412)&(a@np.array([.3,.59,.11])<168)
quita=binary_dilation(rosa,iterations=5)|ojo|binary_dilation(ceja,iterations=7)
bien=ok&~quita
s=rellena(a,bien); liso=difumina(s,np.ones_like(ok),16); s=mix(s,liso,np.clip(gaussian_filter((~bien).astype(np.float32),7)*1.6,0,1))
# órbita: sombra suave alrededor del ojo y bajo la ceja
def capa(f,desenfoque,S=4): # máscara dibujada a 4x sobre la cara
    im=Image.new('L',(R*S//1,R*S//1),0); f(ImageDraw.Draw(im),S); return np.array(im.filter(ImageFilter.GaussianBlur(desenfoque*S)).resize((R,R),Image.LANCZOS)).astype(np.float32)/255
def lados(pts): return [[(AX+l*(EX+p),EY+q) for p,q in pts] for l in (-1,1)]
def poli(pts): return lambda d,S: [d.polygon([(x*S,y*S) for x,y in P],fill=255) for P in lados(pts)]
def trazo(pts,ancho,n=240):
    def f(d,S):
        for P in lados(spline(pts,n)):
            for i,(x,y) in enumerate(P): w=ancho(i/(n-1))*S; d.ellipse([x*S-w,y*S-w,x*S+w,y*S+w],fill=255)
    return f
s=mix(s,s*np.array([.80,.70,.66]),.55*np.exp(-(((u-8)/92)**2+((v+26)/30)**2)))
s=mix(s,s*np.array([.86,.76,.72]),.35*np.exp(-(((u-5)/80)**2+((v-40)/16)**2)))
borde=spline([(-74,13),(-52,-8),(-28,-26),(4,-34),(38,-29),(66,-14),(88,-3),(64,18),(34,30),(2,33),(-30,28),(-54,20),(-74,13)],400)
E=capa(poli(borde),1.0)
d=np.hypot(u-2,v+3)/35.; ang=np.arctan2(v+3,u-2)
scl=np.array([236,226,218.])*(1-.30*np.clip((-12-v)/20,0,1))[...,None]*(1-.16*np.clip(np.abs(u-5)/80,0,1)**2)[...,None]
fib=.5+.5*np.sin(ang*21+2.5*np.sin(ang*5))
ir=mix(np.broadcast_to(np.array([112,70,40.]),a.shape),[80,44,24.],np.clip((d-.4)/.45,0,1))*(.88+.14*fib)[...,None]*(1+.32*np.clip((v+3)/35,-.7,1))[...,None]
ir=mix(ir,[30,16,10.],np.clip((d-.82)/.15,0,1)); ir=mix(ir,[12,7,5.],np.clip((.46-d)/.07,0,1))
e=mix(scl,ir,np.clip((1.03-d)/.06,0,1)); e*=(1-.42*np.clip((-16-v)/16,0,1))[...,None]
s=mix(s,e,E)
s=mix(s,[118,70,60.],.55*capa(trazo([(-70,15),(-30,30),(2,35),(36,32),(66,19),(88,-2)],lambda t:1.6+1.2*t),1.2)) # párpado de abajo
s=mix(s,[104,62,50.],.60*capa(trazo([(-58,-26),(-28,-45),(6,-52),(44,-46),(80,-28)],lambda t:1.4+1.8*np.sin(np.pi*t)),1.8)) # pliegue
s=mix(s,[26,15,13.],capa(trazo([(-78,14),(-54,-8),(-28,-27),(4,-36),(38,-31),(68,-17),(92,-8),(108,-20)],lambda t:(1.8+6.2*np.sin(np.pi*min(1,.12+t*.95))**.8)*(1 if t<.86 else max(.12,(1-t)/.14))),.8)) # pestañas
for l in (-1,1): s=mix(s,[255,253,248.],.95*np.clip((7.5-np.hypot(xx-(AX+l*(EX+2))+10,yy-EY+14))/2,0,1))
# cejas: forma de la hoja, con pelitos
cej=[(-104,-84),(-98,-108),(-60,-128),(-10,-144),(44,-146),(92,-130),(128,-98),(88,-116),(40,-124),(-12,-118),(-62,-100),(-104,-84)]
pel=.92+.08*np.sin((u*.55+v*1.1)*.9+np.sin(u*.13)*2)
s=mix(s,[62,42,34.],np.clip(capa(poli(spline(cej,300)),3.2)*pel*np.clip((u+116)/34,.35,1),0,1)*.93)
# labios un poco más vivos
L=np.clip(((s[...,0]-s[...,1])-46)/16,0,1)*np.clip((yy-770)/15,0,1)*np.clip((895-yy)/12,0,1)*np.clip((165-np.abs(xx-AX))/15,0,1); L=gaussian_filter(L,2.5)
s=mix(s,s*np.array([1.0,.74,.70]),L*.95)
s=mix(s,s*np.array([1.0,.90,.87]),.45*np.exp(-(((np.abs(xx-AX)-235)/75)**2+((yy-660)/70)**2))) # rubor
cara=Image.fromarray(np.clip(s,0,255).astype('uint8')); cara.save('cara.png')
# ---- cuello
a,ok=carga(1); ok=binary_erosion(ok,iterations=2); c=C[1]
azul=(a[...,2]-a[...,0]>-25)&ok; piel=ok&~binary_dilation(azul,iterations=5)
s=rellena(a,ok); s=mix(s,difumina(a,piel,13),np.clip(gaussian_filter(piel.astype(np.float32),4)*2-1,0,1))
px=lambda z,y:(((PAD+(1-2*PAD)*(z-c[0])/(c[1]-c[0]))*R),((PAD+(1-2*PAD)*(c[3]-y)/(c[3]-c[2]))*R))
cad=spline([px(z,y) for z,y in [(-.0400,.3290),(-.0365,.3205),(-.0300,.3085),(-.0200,.2955),(-.0100,.2868),(0,.2835),(.0100,.2868),(.0200,.2955),(.0300,.3085),(.0365,.3205),(.0400,.3290)]],150)
S=4; n=Image.fromarray(np.clip(s,0,255).astype('uint8')).resize((R*S,R*S),Image.LANCZOS)
so=Image.new('L',n.size,0); ds=ImageDraw.Draw(so); dn=[]
for x,y in cad: x*=S;y*=S; ds.ellipse([x-20,y-8,x+20,y+32],fill=120)
n=Image.composite(Image.fromarray((np.array(n)*np.array([.66,.52,.46])).astype('uint8')),n,so.filter(ImageFilter.GaussianBlur(12))); dn=ImageDraw.Draw(n)
for x,y in cad: x*=S;y*=S; dn.ellipse([x-17,y-17,x+17,y+17],fill=(150,100,40))
for x,y in cad: x*=S;y*=S; dn.ellipse([x-13,y-15,x+13,y+11],fill=(222,172,86)); dn.ellipse([x-6,y-11,x+4,y-1],fill=(255,232,168))
cuello=n.resize((R,R),Image.LANCZOS); cuello.save('cuello.png')
# ---- todo junto
# el juego sube el contraste y la saturación: pelo y pantalón van más claros y apagados para que se vean como en la hoja, y la blusa un poco más viva
T=np.array(Image.open('col2.ppm').resize((1024,1024),Image.LANCZOS)).astype(np.float32); lu=T.mean(2,keepdims=True)
sat=(T.max(2)-T.min(2)); blusa=np.clip((T[...,2]-T[...,0]-38)/14,0,1); osc=np.clip((112-lu[...,0])/18,0,1)*(1-blusa)
rosa=np.clip((T[...,0]-T[...,1]-38)/12,0,1); osc=gaussian_filter(osc*(1-rosa),.8)
pelo=np.clip((T[...,0]-T[...,2]-3)/6,0,1)
T=mix(T,(lu+(T-lu)*.72)*1.24+3,osc*pelo); T=mix(T,(lu+(T-lu)*.6)*1.16+2,osc*(1-pelo)); T=mix(T,T*np.array([1.05,1.14,1.12]),gaussian_filter(blusa,.8))
A=Image.new('RGB',(1024,1536)); A.paste(Image.fromarray(np.clip(T,0,255).astype('uint8')),(0,0))
A.paste(cara.resize((512,512),Image.LANCZOS),(0,1024)); A.paste(cuello.resize((512,512),Image.LANCZOS),(512,1024))
d=ImageDraw.Draw(A)
for k,col in enumerate((LENTE,ORO,PERLA)): d.rectangle([512+k*32,1504,512+k*32+31,1535],fill=col) # muestras: lentes, oro, perla
A.save('atlas.ppm'); A.save('cafiva-queen.webp',quality=84,method=6); print(os.path.getsize('cafiva-queen.webp')//1024,'KB')
