import numpy as np, sys
sys.path.insert(0,'.')
from assemble import assemble
from render import render, sheet
o=assemble('/tmp/mh')
V,T,C=o['V'],o['T'],o['C']
for i,v in enumerate(['front','side','q','back']): render(V,T,C,'/tmp/mh/f%d.png'%i,v,K=o['K'])
sheet(['/tmp/mh/f%d.png'%i for i in range(4)],'/tmp/mh/full.png')
hc=np.array([0.02,1.78,0])
for i,v in enumerate(['front','q','side']): render(V,T,C,'/tmp/mh/h%d.png'%i,v,size=(360,380),center=hc,height=0.32,K=o['K'])
sheet(['/tmp/mh/h%d.png'%i for i in range(3)],'/tmp/mh/head.png')
tc=np.array([0.0,1.25,0])
for i,v in enumerate(['front','q']): render(V,T,C,'/tmp/mh/t%d.png'%i,v,size=(420,420),center=tc,height=0.75,K=o['K'])
render(V,T,C,'/tmp/mh/t2.png','front',size=(420,420),center=np.array([0,0.15,0]),height=0.35,K=o['K'])
sheet(['/tmp/mh/t%d.png'%i for i in range(3)],'/tmp/mh/torso.png')
print('tris',len(T),'verts',len(V))
nc=np.array([0.0,1.62,0])
for i,v in enumerate(['back','q','side']): render(V,T,C,'/tmp/mh/n%d.png'%i,v,size=(360,360),center=nc,height=0.35,K=o['K'])
sheet(['/tmp/mh/n%d.png'%i for i in range(3)],'/tmp/mh/neck.png')
