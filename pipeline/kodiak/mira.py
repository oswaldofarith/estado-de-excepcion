# Dibuja lo que salió de f600.py o chiva.py para revisarlo sin abrir el juego.
# uso: python3 mira.py <salida> <imagen.jpg> <body|far> vista...   (vista = giro,alza,x,y,z,puntos por metro; "luz" muestra lo que alumbra, "abre" sin puertas)
import sys,json,glob,numpy as np;from PIL import Image;from ras import dibuja
COL={'m_chevrolet_kodiak_4x4':(33,93,190),'m_chevrolet_kodiak_volqueta':(74,116,172),'m_chevrolet_kodiak_tanquero':(206,200,182)}
def arma(D,far=False,luz=False,abre=False,col=None):
    Z=np.load(D+'/piezas.npz');m=json.load(open(D+'/meta.json'));T=np.asarray(Image.open(f"{D}/{m['id']}.png").convert('RGB')).astype(np.float32);M=np.asarray(Image.open(f"{D}/{m['id']}-m.webp").convert('RGB').resize(T.shape[1::-1],2))/255;l=lambda a:np.power(np.asarray(a)/255,2.2);C=col or COL.get(m['id'],(222,)*3);T=(np.power(l(T)*(1-M[...,:1])+l(T)/l(222)*l(C)*M[...,:1],1/2.2)*255).clip(0,255)
    if luz: T=(T*(.25+M[...,2:]*1.6)).clip(0,255)
    if far: R=[Z['far']]
    else:
        R=[Z['body']]+([] if abre else [Z['doorL'],Z['doorR']])+[Z['head'],Z['tail']]
        for i,w in enumerate(m['wheel']['pos']):
            b=Z['wheelR' if i>1 else 'wheel'].astype(float).copy()
            if w[2]<0: b[...,[2,5]]*=-1;b=b[:,::-1]
            b[...,:3]+=w;R.append(b)
    return np.concatenate(R).reshape(-1,8).astype(float),T.astype(np.uint8)
def foto(D,out,cual,vistas,W=1000,H=640,**o):
    a,T=arma(D,cual=='far',**o);F=np.arange(len(a)).reshape(-1,3);I=[dibuja(a[:,:3],a[:,3:6],a[:,6:8],F,T,g,e,W,H,k,(x,y,z),True) for g,e,x,y,z,k in vistas]
    n=2 if len(I)>1 else 1;im=Image.new('RGB',(W*n,H*-(-len(I)//n)));[im.paste(q,(W*(i%n),H*(i//n))) for i,q in enumerate(I)];im.save(out,quality=92)
if __name__=='__main__': foto(sys.argv[1],sys.argv[2],sys.argv[3],[[float(q) for q in v.split(',')] for v in sys.argv[4:] if v not in('luz','abre')],luz='luz' in sys.argv,abre='abre' in sys.argv)
