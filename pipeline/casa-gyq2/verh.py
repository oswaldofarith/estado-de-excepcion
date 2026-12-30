import sys,numpy as np;from ras import dibuja
from PIL import Image
n,sal=sys.argv[1:3];d=np.load(n+'-p.npz');P,N,U=[d[k].reshape(-1,d[k].shape[-1]) for k in('P','N','UV')];T=np.asarray(Image.open(n+'.png'));F=np.arange(len(P)).reshape(-1,3)
w=Image.new('RGB',(2400,2000))
for i,(y,p,k,c) in enumerate(((90,0,75,(0,6.2,0)),(60,12,70,(0,6,-6)),(118,30,55,(0,6,-9)),(-60,35,50,(0,6,-9.8)),(80,0,200,(-1,2.2,0)),(100,8,170,(1,6.3,0)))):
    w.paste(dibuja(P,N,U,F,T,y,p,800,1000,k,c=c,cull=True),((i%3)*800,(i//3)*1000))
w.save(sal)
