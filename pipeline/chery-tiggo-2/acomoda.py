# Acomoda las vistas limpias de frente y de atrás (más nítidas que el dibujo de Tripo) sobre el modelo ya en metros: primero por marcas
# leídas a mano y después corrigiendo lo que falte comparando con el propio modelo.   uso: W=<dir> python3 acomoda.py <dir con frente.png y atras.png>
import sys,cv2;from ras import *
from base import P,N,F,UV,W as WD
Z1,K=.95,1500
V=dict(frente=(0,.15,1.0,[(0,0),(1,548)],[(400,1.09),(524,.868),(590,.755),(626,.694),(668,.620),(697,.569),(768,.437),(800,.376),(851,.267),(973,0)]),
       atras=(180,.20,1.22,[(0,0),(.54,240),(.613,275),(.775,336),(.90,383),(1,425)],[(330,1.32),(399,1.187),(419,1.145),(440,1.095),(463,1.047),(485,1.0),(509,.955),(578,.812),(622,.727),(650,.663),(686,.600),(746,.467),(754,.447),(814,.305),(937,0)]))
T=np.asarray(Image.open(WD+'/tex0.png'))
for n,(giro,y0,y1,e,ma) in V.items():
    im=cv2.imread(sys.argv[1]+'/%s.png'%n);u=im.shape[1]/1500;w,h=round(2*Z1*K),round((y1-y0)*K);ma,e=np.array(ma),np.array(e)
    s=np.array(dibuja(P,N,UV,F,T,giro,0,w,h,K,(0,(y0+y1)/2,0),False,1,luz=False,bg=(225,228,232)))[...,::-1].copy()
    x=(np.arange(w)+.5)/K-Z1;y=y1-(np.arange(h)+.5)/K;X,Y=np.meshgrid(((750+np.sign(x)*np.interp(abs(x),*e.T))*u).astype(np.float32),(np.interp(-y,-ma[:,1],ma[:,0])*u).astype(np.float32))
    for v in range(3):
        a=cv2.remap(im,X,Y,cv2.INTER_AREA if v==2 else cv2.INTER_LINEAR)
        if v==2: break
        g=[cv2.GaussianBlur(cv2.cvtColor(q,cv2.COLOR_BGR2GRAY),(0,0),4-2*v) for q in(s,a)];d=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM);d.setFinestScale(2);f=d.calc(g[0],g[1],None)
        f=np.stack([cv2.GaussianBlur(cv2.medianBlur(f[...,i].copy(),5),(0,0),34-10*v) for i in(0,1)],-1).clip(-60,60);print(n,v,np.abs(f).mean((0,1)),np.percentile(np.abs(f),99))
        gx,gy=np.meshgrid(np.arange(w,dtype=np.float32),np.arange(h,dtype=np.float32));X,Y=[cv2.remap(q,gx+f[...,0],gy+f[...,1],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE) for q in(X,Y)]
    cv2.imwrite(WD+'/al-%s.png'%n,a);cv2.imwrite(WD+'/cmp-%s.jpg'%n,np.concatenate([a,s,cv2.addWeighted(a,.5,s,.5,0)]))
