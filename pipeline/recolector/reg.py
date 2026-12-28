# hace calzar cada lámina con el modelo (corrimientos suaves en x y en y): deja reg.npz con px de malla (100/m) -> px de lámina
import numpy as np,os,sys
from PIL import Image
from scipy.ndimage import gaussian_filter,median_filter,map_coordinates
from concurrent.futures import ProcessPoolExecutor
W=os.environ.get('W','w');V=os.environ['VISTAS']+'/hoja-'
def bb(m): y=np.nonzero(m.any(1))[0];x=np.nonzero(m.any(0))[0];return x[0],x[-1],y[0],y[-1]
def dp(C,lam):
    n,m=C.shape;J=np.arange(m);pen=lam*np.abs(J[:,None]-J[None]);D=C[0].copy();bk=[]
    for i in range(1,n): t=D[None]+pen;k=t.argmin(1);bk.append(k);D=t[J,k]+C[i]
    r=[D.argmin()]
    for k in bk[::-1]: r.append(k[r[-1]])
    return np.array(r[::-1])
def uno(n):
    o=np.asarray(Image.open(f'{W}/o-{n}.png').convert('RGB')).astype(float);o=median_filter(o,(3,3,1));m=bb(np.abs(o-232).max(-1)>22);o=gaussian_filter(o,(1,1,0));h,w=o.shape[:2]
    im=np.asarray(Image.open(V+n+'.png').convert('RGB')).astype(float);f=im.min(-1)>251;s=bb(~f);im[f]=232;im=gaussian_filter(im,(2,2,0))
    X=np.arange(w);Y=np.arange(h);kx=(s[1]-s[0])/(m[1]-m[0]);ky=(s[3]-s[2])/(m[3]-m[2]);mx=(X-m[0])*kx+s[0];my=(Y-m[2])*ky+s[2];rng=(m[0],m[1]+1,m[2],m[3]+1);R=16;t=[f'{n} malla {m} lámina {s} escala {kx:.3f} {ky:.3f}']
    def mu(mx,my): yy,xx=np.meshgrid(my,mx,indexing='ij');return np.stack([map_coordinates(im[...,c],[yy,xx],order=1,mode='constant',cval=232) for c in range(3)],-1)
    x=np.arange(*rng[:2]);y=np.arange(*rng[2:]);A=o[y][:,x]
    for it in range(3):
        for eje in ('y','x'):
            C=np.array([np.minimum(np.abs(A-mu(mx[x]+(d*kx if eje=='x' else 0),my[y]+(d*ky if eje=='y' else 0))).mean(-1),60).mean(0 if eje=='x' else 1) for d in range(-R,R+1)]).T
            z=x if eje=='x' else y;win=22 if w>1000 and eje=='x' else 14;C=np.apply_along_axis(lambda v:np.convolve(np.pad(v,win,mode='edge'),np.ones(2*win+1)/(2*win+1),'valid'),0,C)
            st=5;j=dp(C[::st],.35)-R;dd=np.convolve(np.pad(np.interp(np.arange(len(z)),np.arange(0,len(z),st),j),8,mode='edge'),np.ones(17)/17,'valid');full=np.interp(X if eje=='x' else Y,z,dd)
            if eje=='x': mx=mx+full*kx
            else: my=my+full*ky
            t.append(f'  {it}{eje} costo {C[:,R].mean():.2f} -> {C.min(1).mean():.2f} mov {np.round(dd[::max(1,len(dd)//12)],1)}')
    # segunda vuelta en dos dimensiones: lo que cada zona pide de más (hasta 7 cm), parejo entre vecinas
    B=mu(mx,my);best=None;G=np.arange(-7,8);cost=[]
    A0=o;gA=np.abs(np.gradient(A0.mean(-1))).sum(0)
    for dy in G:
        for dx in G:
            q=np.roll(B,(-dy,-dx),(0,1));cost.append(gaussian_filter(np.minimum(np.abs(A0-q).mean(-1),70),11)+.05*np.hypot(dx,dy))
    k=np.array(cost).argmin(0);DY=gaussian_filter(G[k//15].astype(float),7);DX=gaussian_filter(G[k%15].astype(float),7)
    yy,xx=np.mgrid[0:h,0:w].astype(float);qy=np.interp(yy+DY,Y,my);qx=np.interp(xx+DX,X,mx);q=np.stack([map_coordinates(im[...,c],[qy,qx],order=1,mode='constant',cval=232) for c in range(3)],-1)
    t.append(f'  2d {np.abs(A0-B).mean():.2f} -> {np.abs(A0-q).mean():.2f}');out={n+'_px':qx,n+'_py':qy}
    Image.fromarray(np.vstack([o,q,(o+q)/2]).astype(np.uint8)).save(f'{W}/c-{n}.png');return '\n'.join(t),out
if __name__=='__main__':
    out={}
    with ProcessPoolExecutor(4) as e:
        for t,r in e.map(uno,('derecha','izquierda','frente','atras')): print(t);out.update(r)
    np.savez(W+'/reg.npz',**out)
