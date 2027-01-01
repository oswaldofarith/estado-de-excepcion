# Los colores de la cabina de la volqueta y del tanquero, limpios de lo que va hecho a mano (espejos, plumas, luces, emblemas), más los tramos de
# la lámina que sirven de textura. Las láminas no van en el repositorio. uso: RECORTES=<carpeta con volqueta-izq.png …> W=<trabajo> python3 laminas.py
import os,numpy as np,cv2
from PIL import Image,ImageDraw
R=os.environ['RECORTES'];W=os.environ['W']
L=lambda n:np.array(Image.open(f'{R}/{n}.png').convert('RGB'));G=lambda n,a:Image.fromarray(np.asarray(a).clip(0,255).astype(np.uint8)).save(f'{W}/{n}.png')
def masc(sh,pols,ancho=0):
    q=Image.new('L',sh[1::-1]);d=ImageDraw.Draw(q)
    for p in pols: d.polygon(p,fill=255);d.line(p+[p[0]],fill=255,width=ancho) if ancho else None
    return np.asarray(q)
caja=lambda a,b,c,d:[(a,b),(c,b),(c,d),(a,d)]
def tapa(p,pols,r=3,ancho=0): return cv2.inpaint(p,masc(p.shape,pols,ancho),r,cv2.INPAINT_TELEA)
for n in('volqueta','tanquero'):
    p=L(n+'-izq');f=p.astype(float)
    for y in range(203,260):  # el brazo del espejo sobre la puerta
        a=f[y,328:336].mean(0);b=f[y,406:414].mean(0);t=np.linspace(0,1,70)[:,None];g=np.random.default_rng(y).integers(0,40);f[y,336:406]=a*(1-t)+b*t
    p=f.astype(np.uint8);p=tapa(p,[caja(248,258,290,286)],4);p=tapa(p,[caja(58,278,79,310)],4)                                # placa del guardafango y luz ámbar
    p=tapa(p,[[(374,128),(374,98),(384,84),(420,80),(500,80),(524,86),(536,108),(542,196),(534,196),(528,112),(518,96),(498,93),(420,94),(392,101),(384,112),(384,128)]],3)   # el riel de la puerta
    p=tapa(p,[caja(383,66,416,84)],3);G('lado-'+n,p[40:470,20:575])
    p=L(n+'-frente');p=tapa(p,[caja(56,268,98,300),caja(516,268,560,300)],4);p=tapa(p,[caja(a-13,64,a+13,86) for a in(170,271,307,343,444)],3);G('frente-'+n,p)
    # aros: los dos, tal cual, en cuadro
    a=L(n+'-izq')
    for k,x in(('aro1',188),('aro2',889)): G(f'{k}-{n}',Image.fromarray(a).crop((x-102,458-102,x+102,458+102)).resize((240,240),3))
    G('tanques-'+n,Image.fromarray(a).crop((346,396,560,480)).resize((321,126),3))
v=L('volqueta-izq');v=tapa(v,[caja(600,278,619,297),caja(1083,311,1102,332)],4);v=tapa(v,[caja(592,236,696,246)],3);G('v-lado',Image.fromarray(v).crop((589,161,1118,355)).resize((740,272),3))
v=L('volqueta-izq');G('v-visera',Image.fromarray(v).crop((488,28,637,161)).resize((180,160),3))
t=L('volqueta-atras');t=tapa(t,[caja(74,278,112,322),caja(492,278,530,322)],4);t=tapa(t,[caja(46,210,68,258),caja(536,210,559,258)],4);G('v-atras',Image.fromarray(t).crop((45,160,557,372)).resize((650,270),3))
G('v-dentro',Image.fromarray(t).crop((98,56,512,142)).resize((420,110),3));G('v-faldon',Image.fromarray(t).crop((56,384,166,508)).resize((110,124),3))
q=L('tanquero-izq')
q=tapa(q,[caja(1036,60,1060,97)],3);H=340;cy,ry=219.,127.;S=np.asarray(Image.fromarray(q).convert('RGB')).astype(np.float32)                                    # el tanque desenrollado: de arriba a abajo por el arco
m=np.zeros(q.shape[:2],np.uint8);m[268:304,:]=0;a=np.linspace(90,-90,H);a=np.where(a>58,116-a,a);a=np.where(a<-52,-104-a,a);yy=(cy-ry*np.sin(np.radians(a)));xx=np.linspace(605,1073,640)
mx_,my_=np.meshgrid(xx.astype(np.float32),yy.astype(np.float32));T=cv2.remap(S,mx_,my_,cv2.INTER_CUBIC)
G('t-tanque',T)
r=L('tanquero-atras').astype(np.float32);b=r.copy()
for x in range(248,304): b[60:330,x]=r[60:330,2*248-x]                                                                                       # sin la escalera
for x in range(304,361): b[60:330,x]=r[60:330,2*360-x]
t=np.linspace(0,1,24)[None,:,None];a=r[60:330,[2*248-x for x in range(292,316)]];c=r[60:330,[2*360-x for x in range(292,316)]];b[60:330,292:316]=a*(1-t)+c*t
b=tapa(b.clip(0,255).astype(np.uint8),[caja(250,316,328,384)],6);b[318:368,250:356]=b[262:312,250:356][::-1];G('t-tapa',Image.fromarray(b).crop((76,60,528,367)).resize((420,285),3))
r=L('tanquero-atras');r=tapa(r,[caja(138,398,180,444),caja(424,398,466,444)],4);r=tapa(r,[caja(52,370,206,390)],3);G('t-falda',Image.fromarray(r).crop((42,344,162,452)).resize((150,135),3));G('t-faldon',Image.fromarray(r).crop((50,456,160,534)).resize((110,78),3))
q=L('tanquero-izq');q=tapa(q,[caja(611,279,632,300),caja(1046,279,1068,300)],3);G('t-riel',Image.fromarray(q).crop((604,273,1074,300)).resize((480,28),3));G('t-tapon',Image.fromarray(q).crop((792,76,880,96)).resize((160,36),3))
# el hueco claro que dejaba la tapa por encima del tanque
a=cv2.imread(f'{W}/t-tapa.png');m=((a.min(2)>175)|((a.max(2).astype(int)-a.min(2)<14)&(a.max(2)>150))).astype(np.uint8);cv2.imwrite(f'{W}/t-tapa.png',cv2.inpaint(a,cv2.dilate(m,np.ones((7,7))),5,cv2.INPAINT_TELEA))
