# El «0004» de la trompa: en la esquina se partía al pasar al costado; va un poco más chico y más adentro.
# python3 numero.py  (después de armar.py, una sola vez: guarda atlas0.png como original)
import numpy as np,os;from PIL import Image,ImageFilter
O='/tmp/w/o/'
if not os.path.exists(O+'atlas0.png'): os.rename(O+'atlas.png',O+'atlas0.png')
a=np.array(Image.open(O+'atlas0.png').convert('RGB')).astype(float)
x0,x1,y0,y1=52,118,1866,1914
r=a[y0:y1,x0:x1].copy();w=np.clip((r.min(2)-95)/(215-95),0,1) # blanco del número, sobre el azul
# debajo: el azul de alrededor, difundido solo donde estaba el número
g=np.array(Image.fromarray((w>.02).astype('u1')*255).filter(ImageFilter.MaxFilter(5)))>0;g[-9:,-14:]=False;P=a[y0-1:y1+1,x0-1:x1+1]
P[1:-1,1:-1][g]=P[1:-1,1:3].mean((0,1))
for _ in range(1500): n=(P[:-2,1:-1]+P[2:,1:-1]+P[1:-1,:-2]+P[1:-1,2:])/4;P[1:-1,1:-1][g]=n[g]
f=.72;W,H=round((x1-x0)*f),round((y1-y0)*f);m=np.array(Image.fromarray((w*255).astype('u1')).resize((W,H),Image.LANCZOS))/255.
X,Y=x0+27,y0;q=a[Y:Y+H,X:X+W];q[:]=q*(1-m[...,None])+np.array([240,243,246.])*m[...,None]
Image.fromarray(a.clip(0,255).astype('u1')).save(O+'atlas.png')
