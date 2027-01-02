# Para revisar lo que sale sin abrir el juego. uso: python3 mira.py <salida> <imagen> <body|far> giro,alza,x,y,z,k ...
import sys,json,os,numpy as np;from PIL import Image
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','f600-chiva'))
from ras import dibuja
def arma(D,far):
    Z=np.load(D+'/piezas.npz');m=json.load(open(D+'/meta.json'));T=np.asarray(Image.open(f"{D}/{m['id']}.png").convert('RGB'));R=[Z['far']] if far else [Z[k] for k in('body','head','tail') if k in Z]
    for w in m['wheel']['pos']:
        b=Z['wheel'].astype(float).copy()
        if w[2]<0: b[...,[2,5]]*=-1;b=b[:,::-1]
        b[...,:3]+=w;R.append(b)
    return np.concatenate(R).reshape(-1,8).astype(float),T
def foto(D,out,cual,V,W=900,H=620,n=2):
    a,T=arma(D,cual=='far');F=np.arange(len(a)).reshape(-1,3);I=[dibuja(a[:,:3],a[:,3:6],a[:,6:8],F,T,g,e,W,H,k,(x,y,z),True) for g,e,x,y,z,k in V];im=Image.new('RGB',(W*n,H*-(-len(I)//n)));[im.paste(q,(W*(i%n),H*(i//n))) for i,q in enumerate(I)];im.save(out,quality=92)
if __name__=='__main__': foto(sys.argv[1],sys.argv[2],sys.argv[3],[[float(q) for q in v.split(',')] for v in sys.argv[4:]])
