import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from ras import render
D=np.load('w1/m.npz');P0,N,F,UV=D['P'],D['N'],D['F'],D['UV']
S=2.85;_c=(P0.min(0)+P0.max(0))/2;P=(P0-[_c[0],P0[:,1].min(),0])*S
fl=np.load('w1/fl.npy');C3=P[F].mean(1)
def tx(i=0): return np.asarray(Image.open(f'w1/tex{i}.png'))
def hoja(V,out,cols=4,px=(700,700),tex=None,ss=2):
    r=[Image.fromarray(render(P,N,F[m] if m is not None else F,d,ancho=a,px=px,centro=c,UV=UV,tex=tex,ss=ss,up=(1,0,0) if abs(d[1])>.99 else (0,1,0))[0]) for m,d,a,c in V]
    im=Image.new('RGB',(px[0]*cols,px[1]*((len(r)+cols-1)//cols)))
    for i,a in enumerate(r): im.paste(a,((i%cols)*px[0],(i//cols)*px[1]))
    im.save(out)
