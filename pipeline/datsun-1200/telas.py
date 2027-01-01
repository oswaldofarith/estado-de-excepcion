# Saca de las láminas las telas de las cargas (la refrigeradora, el televisor, la lavadora, los tanques, la yuta), sin letras ni emblemas.
# Las láminas no van en el repositorio. uso: LAMINAS=<carpeta con lamina-*.jpeg> W=<trabajo> python3 telas.py
import os,numpy as np,cv2
L,W=os.environ['LAMINAS'],os.environ['W'];C=cv2.imread(f'{L}/lamina-chatarrera.jpeg');K=cv2.imread(f'{L}/lamina-cocos.jpeg');k=1.344
ATR=lambda im,a,b,c,d:im[int(20*k+b/1.9):int(20*k+d/1.9),int(1310*k+a/1.9):int(1310*k+c/1.9)].copy()            # recortes de la vista de atrás
IZQ=lambda im,a,b,c,d:im[int(590*k+b/1.75):int(590*k+d/1.75),int(540*k+a/1.75):int(540*k+c/1.75)].copy()         # de costado, izquierda
DER=lambda im,a,b,c,d:im[int(590*k+b/1.75):int(590*k+d/1.75),int(1050*k+a/1.75):int(1050*k+c/1.75)].copy()       # de costado, derecha
def tapa(p,cajas,r=3):
    h,w=p.shape[:2];m=np.zeros((h,w),np.uint8)
    for a,b,c,d in cajas: m[int(b*h):int(np.ceil(d*h)),int(a*w):int(np.ceil(c*w))]=255
    return cv2.inpaint(p,m,r,cv2.INPAINT_TELEA)
def G(n,a,w,h): cv2.imwrite(f'{W}/{n}.png',cv2.resize(a,(w,h),interpolation=cv2.INTER_CUBIC));print(n,a.shape[1::-1],'->',(w,h))
n=IZQ(C,57,131,286,484);n[:, :]=tapa(n,[(.60,.095,.90,.165)]);e=np.zeros(n.shape[:2],np.uint8);h,w=e.shape
for (x,y) in((0,0),(w-1,0)): cv2.circle(e,(x,y),int(.06*w),255,-1)                                                # las esquinas redondas, sin fondo
G('nevera',cv2.inpaint(n,e,3,cv2.INPAINT_TELEA),200,304)
t=ATR(C,371,251,677,483);t=tapa(t,[(.42,.835,.58,.875)]);G('tele',t,240,184)
q=DER(C,650,339,889,482);G('lavadora',q,200,120)
G('gas',ATR(C,695,236,833,410),104,132);b=IZQ(C,314,407,592,482);G('tanque',b,220,60)
G('yuta',ATR(K,398,541,652,626),132,46);G('borde',ATR(K,398,490,652,522),132,20);G('zinc',cv2.rotate(DER(C,40,360,150,470),cv2.ROTATE_90_CLOCKWISE),96,96)
for nm,a in(('coco',IZQ(K,370,300,455,350)),('coco2',IZQ(K,165,300,245,360)),('carne',ATR(K,690,440,730,470)),('carne2',ATR(K,550,445,600,470)),('crema',IZQ(C,80,140,200,240)),('motor',IZQ(C,590,370,760,440)),('caucho',ATR(C,620,300,670,400))): print(nm,np.median(a.reshape(-1,3),0)[::-1],a.reshape(-1,3).std(0)[::-1].round())
