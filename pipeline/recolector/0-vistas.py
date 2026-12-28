import sys,numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
from scipy.ndimage import label,binary_dilation,gaussian_filter
R,OUT=sys.argv[1:3];E=2
lee=lambda n:np.asarray(Image.open(f'{R}/{n}.png').convert('RGB')).astype(float)
def fondo(im,suelo,claro=236):
    im=im[:suelo].copy();az=(im[...,2]>im[...,0]+18)&(im[...,2]>im[...,1]+8)
    m=(im.min(-1)>claro)|az;pad=np.ones((m.shape[0]+1,m.shape[1]+2),bool);pad[1:,1:-1]=m
    l,_=label(pad);b=(l==l[0,0])[1:,1:-1]
    # restos sueltos (cotas, sombras): solo queda la pieza grande
    l,_=label(~b);k=np.bincount(l.ravel());k[0]=0;b=l!=k.argmax();im[b]=255;return im,b
def flip(im,b): im[b[1]:b[3],b[0]:b[2]]=im[b[1]:b[3],b[0]:b[2]][:,::-1]
def letrero(im,caja,txt,fg,bg,fam='DejaVuSans-Bold.ttf',esc=1,ital=0,alto=.7):
    x0,y0,x1,y1=caja;w,h=x1-x0,y1-y0;S=4;q=Image.new('L',(w*S,h*S));f=ImageFont.truetype(fam,int(h*S*alto));d=ImageDraw.Draw(q);bb=d.textbbox((0,0),txt,font=f)
    t=Image.new('L',(bb[2]-bb[0]+8,bb[3]-bb[1]+8));ImageDraw.Draw(t).text((4-bb[0],4-bb[1]),txt,font=f,fill=255)
    if ital: t=t.transform((t.width+int(t.height*ital),t.height),Image.AFFINE,(1,ital,-t.height*ital,0,1,0),Image.BICUBIC)
    t=t.resize((min(w*S,int(t.width*esc)),t.height),Image.LANCZOS);q.paste(t,((w*S-t.width)//2,(h*S-t.height)//2));a=np.asarray(q.resize((w,h),Image.LANCZOS)).astype(float)[...,None]/255
    z=im[y0:y1,x0:x1];z[:]=(z if bg is None else np.array(bg,float))*(1-a)+np.array(fg,float)*a
esc=lambda im:np.asarray(Image.fromarray(im.round().clip(0,255).astype(np.uint8)).resize((im.shape[1]*E,im.shape[0]*E),Image.LANCZOS)).astype(float)
q=lee('frente');q[:16,90:270]=255;a0=lee('atras');a0[:11,:121]=255
I,_=fondo(lee('izquierda'),589);F,_=fondo(q,585);A,_=fondo(a0,565)
I,F,A=map(esc,(I,F,A))
def zona(im,b,v): im[b[1]*E:b[3]*E,b[0]*E:b[2]*E]=v
# puerta: el logo chico salió garabateado; va el grande reducido, sin los dos letreros ilegibles
c=np.median(I[640:740,860:870].reshape(-1,3),0);print('puerta',c)
bl=I[250:570,1650:1940].copy();w0=np.median(bl[:6].reshape(-1,3),0);bl=np.asarray(Image.fromarray(bl.clip(0,255).astype(np.uint8)).resize((104,115),Image.LANCZOS)).astype(float)
for y in range(302*E,381*E): 
    a,b=I[y,672:676].mean(0),I[y,866:872].mean(0);t=np.linspace(0,1,866-676)[:,None];I[y,676:866]=a*(1-t)+b*t
z=I[620:620+115,740:844];fo=np.stack([np.linspace(0,1,104)]*3,-1);bg=bl[:,:4].mean(1,keepdims=True)*(1-fo)+bl[:,-4:].mean(1,keepdims=True)*fo;z[:]=z*(bl/bg).clip(0,1)
# placas: blancas, con el mismo numero de unidad en las dos
def placa(im,b):
    x0,y0,x1,y1=[v*E for v in b];im[y0:y1,x0:x1]=(238,238,234);h=(y1-y0)
    im[y0+2:y0+int(h*.27),x0+2:x1-2]=(238,238,234);letrero(im,(x0+4,y0+3,x1-4,y0+int(h*.3)),'ECUADOR',(30,60,140),None,alto=.95);letrero(im,(x0+2,y0+int(h*.3),x1-2,y1-2),'GEA-0140',(20,20,24),None,alto=.72,esc=.86)
    for s in (slice(y0,y0+2),slice(y1-2,y1)): im[s,x0:x1]=60
    for s in (slice(x0,x0+2),slice(x1-2,x1)): im[y0:y1,s]=60
placa(F,(232,443,299,472));placa(A,(231,113,298,146))
# faldones: NEW WAY
for x0 in (64,380):
    q=A[500*E:518*E,x0*E:(x0+86)*E];t=A[496*E:499*E,x0*E:(x0+86)*E].mean((0,1));q[:]=t+np.random.default_rng(1).normal(0,1.5,q.shape[:2])[...,None];letrero(A,(x0*E+8,501*E,(x0+86)*E-8,517*E),'NEW WAY',(170,172,174),None,alto=.62,ital=.2)
# costado derecho (supuesto): espejo del izquierdo con los letreros al derecho, sin extintor y con el escape de ese lado
D=I[:,::-1].copy();W=D.shape[1]
def fl(b): flip(D,(W-b[2]*E,b[1]*E,W-b[0]*E,b[3]*E))
for b in ((620,56,688,122),(828,126,972,281),(590,178,722,216),(733,280,774,317),(826,282,895,317),(594,307,630,327),(751,351,771,365),(1230,268,1275,314),(1500,272,1522,308),(1603,286,1627,313),(1391,316,1413,341),(1660,354,1692,424),(368,308,424,368)): fl(b)
z=lambda x0,y0,x1,y1:D[y0*E:y1*E,W-x1*E:W-x0*E]
q=z(533,100,573,232).copy();h=z(533,234,573,366);h[:]=q[:h.shape[0]]
# escape alto: caño y funda perforada
def cil(x0,x1,y0,y1,base,am,pun=0):
    p=z(x0,y0,x1,y1);n=p.shape[1];t=np.linspace(-1,1,n);s=base+am*np.cos((t+.25)*1.6);p[:]=s[None,:,None]
    if pun:
        yy,xx=np.mgrid[0:p.shape[0],0:n];d=((yy%10-5)**2+((xx+(yy//10%2)*5)%10-5)**2)<6;p[d]=70
    p[:,:2]=40;p[:,-2:]=40;p[:2]=60;p[-2:]=60
cil(496,524,60,175,95,115);cil(491,529,165,372,95,95,1)
def sale(im,n,W0=2048):
    ys,xs=np.nonzero((im.min(-1)<250));y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1;print(n,x0/E,x1/E,y0/E,y1/E)
    Image.fromarray(im.round().clip(0,255).astype(np.uint8)).save(f'{OUT}/hoja-{n}.png')
    c=im[y0:y1,x0:x1];m=60;h,w=c.shape[:2];L=max(h,w)+2*m;q=np.full((L if h>w*.7 else h+2*m,L,3),255.);q[(q.shape[0]-h)//2:(q.shape[0]-h)//2+h,(L-w)//2:(L-w)//2+w]=c
    Image.fromarray(q.round().clip(0,255).astype(np.uint8)).save(f'{OUT}/recolector-{n}.png')
for n,im in dict(frente=F,izquierda=I,atras=A,derecha=D).items(): sale(im,n)
