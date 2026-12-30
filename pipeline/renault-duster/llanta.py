# El dibujo del aro, limpio: cada llanta trasera de las vistas de costado se gira cinco veces y se saca la mediana; así se van la luz del
# estudio y las pinzas del freno, que al girar darían vueltas con la rueda. Deja al-llanta.png (520 puntos = 52 cm). Se corre después de alinea.py.
import os,numpy as np;from PIL import Image;from scipy.ndimage import map_coordinates;from scipy.optimize import minimize
from medidas import XR
W=os.environ['W'];N=520;g=(np.arange(N)+.5)/1000-.26;gx,gy=np.meshgrid(g,-g);IM={v:np.asarray(Image.open(W+'/al-%s.png'%v).convert('L')).astype(np.float32) for v in('izquierda','derecha')};cx=XR[1][0]
def saca(v,q,a=0,k=1):
    d=-1 if v=='izquierda' else 1;c,s=np.cos(a),np.sin(a);X,Y=gx[::k,::k],gy[::k,::k];x,y=X*c-Y*s,X*s+Y*c
    return map_coordinates(IM[v],[(1.8-(.36+q[1]*.01+y*(1+q[3]*.1)))*1000-.5,(2.25+d*(cx+q[0]*.01)+x*(1+q[2]*.1))*1000-.5],order=1)
cinco=lambda v,q,k=1:np.stack([saca(v,q,j*np.pi/2.5,k) for j in range(5)]);m=np.hypot(gx,gy)[::5,::5]<.245;I=[]
for v in IM:
    r=min((minimize(lambda q:cinco(v,q,5).std(0)[m].mean(),[0,q,0,.3],method='Nelder-Mead',options=dict(maxiter=90)) for q in(-.5,.5)),key=lambda r:r.fun);print(v,r.x.round(3),round(r.fun,1));I.append(np.median(cinco(v,r.x),0))
Image.fromarray(np.mean(I,0).clip(0,255).astype(np.uint8)).save(W+'/al-llanta.png')
