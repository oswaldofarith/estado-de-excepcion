# 1) Prepara las láminas: borra los letreros que salieron garabateados, quita los espejos de los costados (van aparte) y hace el
# juego de la variante de calle (sin T4, 4, TRONCAL ni metroVIA). Uso: python3 -I 1-laminas.py carpeta-de-vistas arriba.png salida
import sys,os
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt,binary_dilation,binary_erosion,binary_fill_holes,label
VI,ARR,OUT=sys.argv[1:4];os.makedirs(OUT,exist_ok=True)
lee=lambda n:np.asarray(Image.open(n).convert('RGB')).astype(float)
def rect(im,b): m=np.zeros(im.shape[:2],bool);m[b[1]:b[3],b[0]:b[2]]=True;return m
def poli(im,p):
    from PIL import ImageDraw
    q=Image.new('L',(im.shape[1],im.shape[0]));ImageDraw.Draw(q).polygon([tuple(a) for a in p],fill=1);return np.asarray(q)>0
def rellena(im,m,d,lados=(1,-1),mezcla=True):  # camina en la dirección d hasta salir de la máscara y copia (o mezcla) lo que encuentra
    d=np.array(d,float);d/=np.abs(d).max();y,x=np.nonzero(m);h,w=m.shape;c=[];g=[]
    for s in lados:
        t=np.zeros(len(y));v=np.ones(len(y),bool);k=0
        while v.any() and k<600:
            k+=1;t[v]=k;xx=(x+d[0]*s*t).round().astype(int).clip(0,w-1);yy=(y+d[1]*s*t).round().astype(int).clip(0,h-1);v&=m[yy,xx]
        t+=2;xx=(x+d[0]*s*t).round().astype(int).clip(0,w-1);yy=(y+d[1]*s*t).round().astype(int).clip(0,h-1);c.append(im[yy,xx]);g.append(t)
    o=im.copy()
    if len(c)==1: o[y,x]=c[0]
    elif mezcla: a=(g[1]/(g[0]+g[1]))[:,None];o[y,x]=c[0]*a+c[1]*(1-a)
    else: o[y,x]=np.where((g[0]<g[1])[:,None],c[0],c[1])
    return o
def mueve(im,b,dx,d=(0,1)):  # corre un logo hacia un lado y limpia de dónde salió
    q=im[b[1]:b[3],b[0]:b[2]].copy();f=rellena(im,rect(im,b),d);dif=q-f[b[1]:b[3],b[0]:b[2]];o=f;o[b[1]:b[3],b[0]+dx:b[2]+dx]+=dif;return o.clip(0,255)
def extiende(im,er=5):  # fuera de la silueta (y sobre su borde negro) sigue el color de adentro
    m=binary_fill_holes((im.min(-1)<236)|(np.ptp(im,axis=-1)>14));l,n=label(m);m=l==np.bincount(l.ravel())[1:].argmax()+1
    m=binary_erosion(m,iterations=er);i=distance_transform_edt(~m,return_distances=False,return_indices=True);return im[i[0],i[1]]
azul=lambda im:(im[...,0]<110)&(im[...,1]<115)&(im[...,2]>im[...,0]+25)&(im[...,1]<im[...,0]+45)
D,I,FR,AT=(lee(f'{VI}/bus-t4-{n}.png') for n in ('derecha','izquierda','frente','atras'))
# --- arreglos para los dos
D=rellena(D,rect(D,(1860,484,2092,614)),(0,1));D=mueve(D,(1680,478,1856,636),206)
D=rellena(D,rect(D,(2678,441,2770,505)),(-1.115,1),(1,))
I=rellena(I,rect(I,(670,436,758,502)),(.84,1),(1,))
for a in ((1328,248,1398,272),(1486,248,1556,272),(1852,248,1922,272),(2008,248,2078,272)):  # avisos rojos de las puertas: sin letra ilegible
    s=I[a[1]:a[3],a[0]:a[2]];r=(s[...,0]>150)&(s[...,1]<110)
    if r.sum()>40:
        ys,xs=np.nonzero(r);s[ys.min()+2:ys.max()-1,xs.min()+2:xs.max()-1]=np.median(s[r],0)
g=D[470:650,1060:1196].copy();bg=np.median(g[:8],(0,1));nv=np.array([38,46,130.]);al=((bg-g)@(bg-nv)/((bg-nv)@(bg-nv))).clip(0,1)  # el 4 limpio, del otro costado
b=(2880,452,3214,652);m=rect(I,b)&azul(I);I0=rellena(I,binary_dilation(m,iterations=7)|(rect(I,(3056,440,3215,652))&binary_dilation(m,iterations=5)),(1,.955))
ICalle=I0.copy();IT=I.copy();q=rect(I,(3056,440,3215,652));IT[q]=I0[q]
e=1.12;al=np.asarray(Image.fromarray((al*255).astype(np.uint8)).resize((int(136*e),int(180*e)),Image.LANCZOS)).astype(float)[...,None]/255
y,x=448,3052;IT[y:y+al.shape[0],x:x+al.shape[1]]=IT[y:y+al.shape[0],x:x+al.shape[1]]*(1-al)+nv*al
FR=rellena(FR,rect(FR,(241,803,349,846)),(1,0))
AT=rellena(AT,rect(AT,(592,632,758,686)),(1,0));AT=rellena(AT,rect(AT,(394,236,582,342)),(0,1));AT=mueve(AT,(250,226,390,360),196)
# --- variante de calle
DC=rellena(D,rect(D,(1064,474,1192,642)),(0,1));ICalle=rellena(ICalle,rect(I,(892,492,1246,586)),(0,1))
AC=rellena(AT,rect(AT,(462,688,648,792)),(1,0));AC=rellena(AC,rect(AC,(522,816,754,874)),(1,0))
FC=FR.copy();fondo=np.median(FR[244:330,378:402],1);letra=lambda x0,x1:FR[284:328,x0:x1].copy()
FC[244:330,266:832]=fondo[:,None]
# CENTENARIO -> CENTRO con las mismas letras del letrero
pz=[]
for t in ((555,665),(749,778),(790,820)): pz.append(letra(*t)-fondo[40:84][:,None])
z=np.concatenate(pz,1);e=1.5;z=np.stack([np.asarray(Image.fromarray(z[...,c].astype(np.float32)).resize((int(z.shape[1]*e),int(44*e)),Image.BICUBIC)) for c in range(3)],-1);h,w=z.shape[:2];y,x=287-h//2,549-w//2
FC[y:y+h,x:x+w]=(FC[y:y+h,x:x+w]+z).clip(0,255)
# --- espejos aparte: los costados sin su espejo
ed=[(3051,196),(3264,203),(3264,277),(3130,266),(3078,250),(3066,240),(3057,226),(3051,214)];ei=[(183,205),(225,194),(382,192),(374,222),(330,246),(183,256)]
sin=lambda im,p:rellena(im,poli(im,p),(0,1),mezcla=False)
A=lee(ARR)
for v,(d,i,f,a) in dict(t4=(D,IT,FR,AT),calle=(DC,ICalle,FC,AC)).items():
    os.makedirs(f'{OUT}/{v}',exist_ok=True);sv=lambda im,n:Image.fromarray(im.round().clip(0,255).astype(np.uint8)).save(f'{OUT}/{v}/{n}.png',compress_level=1)
    sv(extiende(d,3),'esp-derecha');sv(extiende(i,3),'esp-izquierda')
    for im,p,n in ((d,ed,'derecha'),(i,ei,'izquierda')):
        q=sin(im,p);x=np.arange(q.shape[1]);# fuera del cuerpo el espejo no cuenta
        q[:430,(3262 if n=='derecha' else 0):(None if n=='derecha' else 185)]=np.where((q[:430,(3262 if n=='derecha' else 0):(None if n=='derecha' else 185)].min(-1,keepdims=True)>150)|(np.ptp(q[:430,(3262 if n=='derecha' else 0):(None if n=='derecha' else 185)],axis=-1,keepdims=True)>90),255,q[:430,(3262 if n=='derecha' else 0):(None if n=='derecha' else 185)])
        sv(extiende(q),n)
    sv(extiende(f),'frente');sv(extiende(a),'atras');sv(A[41:304,60:1654],'arriba')
