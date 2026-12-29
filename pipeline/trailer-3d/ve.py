from base import *
from ras import render
def plano(P,F): T=P[F];n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-20;return T.reshape(-1,3),np.repeat(n,3,0),np.arange(len(F)*3).reshape(-1,3)
def hoja(l,out,cols=2,px=(1000,700),ss=2):
    im=Image.new('RGB',(cols*px[0],-(-len(l)//cols)*px[1]))
    for i,(P,F,d,a,c) in enumerate(l):
        p,n,f=plano(P,F);r=render(p,n,f,d,up=(0,1,0) if abs(d[1])<.98 else (1,0,0),ancho=a,px=px,centro=c,C=np.full((len(p),3),215.),ss=ss,fondo=60)[0];im.paste(Image.fromarray(r),(i%cols*px[0],i//cols*px[1]))
    im.save(out,quality=88)
if __name__=='__main__':
    m=sys.argv[1];D=np.load(f'{W}/{m}/cortado.npz');g=lambda k:(D[k+'_P'],D[k+'_F'])
    if m=='cabezal': hoja([(*g('body'),(.5,.3,1),8,(0,1.9,0)),(*g('body'),(1,.35,.6),4.4,(2,1.7,0)),(*g('body'),(-1,.6,.6),5,(-2,1.4,0)),(*g('far'),(.6,.3,1),8.5,(0,1.9,0)),(*g('wf'),(.5,.3,1),1.2,(0,0,1)),(*g('wr'),(.5,.3,1),1.2,(0,0,1))],'w/s.jpg')
    else: hoja([(*g('body'),(.5,.4,1),13,(0,.9,0)),(*g('body'),(1,.45,1),6,(4,.9,0)),(*g('body'),(-1,.45,.8),6,(-4,.9,0)),(*g('far'),(.6,.4,1),13,(0,.9,0)),(*g('wr'),(.5,.3,1),1.2,(0,0,1)),(*g('body'),(0,1,0.01),13,(0,.9,0))],'w/sc.jpg')
