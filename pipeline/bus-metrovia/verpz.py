import sys;sys.path.insert(0,'/tmp/w')
import numpy as np,json;from ras import *;from PIL import Image
O='/tmp/w/o/';D=np.load(O+'piezas.npz');m=json.load(open(O+'meta.json'));t=np.array(Image.open(O+'atlas.png')).astype(float)
Ps,Ns,Us,Js=[],[],[],[];n=0
def pon(k,dx,dy=0,dz=0,mz=1):
    global n
    p=D[k+'P']*[1,1,mz]+[dx,dy,dz];nn=D[k+'N']*[1,1,mz];j=D[k+'J'][:,::mz];Ps.append(p);Ns.append(nn);Us.append(D[k+'U']);Js.append(j+n);n+=len(p)
xr=-(m['LF']/2+2*m['GAP']+m['LR']/2)
L='L' if sys.argv[-1]=='L' else '';pon('front'+L,0);pon('rear'+L,xr)
for s in(1,-1) if not L else ():
    for x in m['wF']: pon('wheelF' if x>0 else 'wheelR',x,m['wy'],s*m['wz'],s)
    pon('wheelR',xr+m['wR'][0],m['wy'],s*m['wz'],s)
P=np.concatenate(Ps);N=np.concatenate(Ns);U=np.concatenate(Us);J=np.concatenate(Js)
# caras del reves no se ven (como en el juego)
def v(r,u,W,H,e,c,persp=None):
    r=np.array(r,float);u=np.array(u,float);r/=np.linalg.norm(r);u-=r*(u@r);fw=np.cross(r,u);f=np.cross(P[J[:,1]]-P[J[:,0]],P[J[:,2]]-P[J[:,0]])
    ct=P[J].mean(1)-np.array(c);d=fw[None]*(persp or 1e6)-ct;k=(f*d).sum(1)>0
    return ver(P,U,J[k],t,r,u,W,H,e,c,N=N,luz=.35,persp=persp)
cx=-3.1
if len(sys.argv)<2 or L:
    im=[v((1,0,0),(0,1,0),1980,460,132,(cx,1.65,0)),v((-1,0,0),(0,1,0),1980,460,132,(cx,1.65,0)),
     np.concatenate([v((0,0,-1),(0,1,0),500,560,145,(0,1.7,0)),v((0,0,1),(0,1,0),500,560,145,(0,1.7,0)),v((-.75,0,-.8),(-.1,1,-.1),980,560,125,(1.2,1.6,0),14)],1)]
else:
    im=[np.concatenate([v((-.55,0,-.9),(0,1,0),990,620,230,(3.2,1.6,0),9),v((.6,0,.9),(0,1,0),990,620,230,(-8,1.6,0),9)],1),np.concatenate([v((0,0,1),(.8,.75,0),990,620,120,(-4,1.6,0),16),v((.8,0,-.6),(0,1,0),990,620,230,(3,1.6,0),9)],1)]
Image.fromarray(np.concatenate(im)).save(O+'pz.png')
