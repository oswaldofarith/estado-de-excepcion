# Dibuja lo que salió de atlas.py para revisarlo sin abrir el juego.
# uso: python3 mira.py <salida de atlas> <imagen.jpg> <cerca|lejos> [luz=1] [giro=grados del timón] vista...   (vista = giro,alza,x,y,z,puntos por metro)
import sys,os,json;sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../policia-3d'))
from ras import *
def arma(D,far,luz,giro):
    Z=np.load(D+'/piezas.npz');m=json.load(open(D+'/meta.json'));T=np.asarray(Image.open(D+'/moto_policia.png').convert('RGB')).copy()
    def dire(q,ce=(0,0,0)):
        q=q.astype(float).copy();q[...,:3]+=ce;a=np.radians(giro);u=np.array(m['dir']['eje']);o=np.array(m['dir']['piv']);k=np.array([[0,-u[2],u[1]],[u[2],0,-u[0]],[-u[1],u[0],0]]);R=np.eye(3)+np.sin(a)*k+(1-np.cos(a))*k@k;q[...,:3]=(q[...,:3]-o)@R.T+o;q[...,3:6]=q[...,3:6]@R.T;return q
    w=m['wheel']['pos'];tr=Z['wheelR'].astype(float);tr[...,:3]+=w[2];R=[Z['far']] if far else [Z['body'],dire(Z['dir']),dire(Z['wheel'],w[0]),tr]
    a=np.concatenate(R).reshape(-1,8).astype(float);S=T.shape[0];T[20:28,32:40]=(215,228,236)
    if luz:
        for i,(k,c) in enumerate((('luzR',(255,40,40)),('luzB',(50,90,255)),('head',(255,255,235)),('tail',(255,30,30)))):
            T[20:28,i*8:i*8+8]=c;q=Z[k].reshape(-1,8).astype(float);q[:,6:8]=((i*8+4)/S,24/S);a=np.concatenate([a,q])
    return a,T,Z['glass']
def foto(D,out,cual,vistas,W=1000,H=700,luz=0,giro=0):
    a,T,g_=arma(D,cual=='lejos',luz,giro);F=np.arange(len(a)).reshape(-1,3).astype('i4');I=[];g_=g_.reshape(-1,8).astype(float);S=T.shape[0];g_[:,6:8]=(36/S,24/S);b=np.concatenate([a,g_]);g2=g_[::-1].copy();g2[:,3:6]*=-1;b=np.concatenate([b,g2]);Fb=np.arange(len(b)).reshape(-1,3).astype('i4')
    for g,e,x,y,z,k in vistas:
        im=dibuja(a[:,:3],a[:,3:6],a[:,6:8],F,T,g,e,W,H,k,(x,y,z),True)
        if cual=='cerca': im=Image.blend(im,dibuja(b[:,:3],b[:,3:6],b[:,6:8],Fb,T,g,e,W,H,k,(x,y,z),True),.28)
        I.append(im)
    n=2 if len(I)>1 else 1;im=Image.new('RGB',(W*n,H*-(-len(I)//n)));[im.paste(q,(W*(i%n),H*(i//n))) for i,q in enumerate(I)];im.save(out,quality=90)
if __name__=='__main__':
    V=[v for v in sys.argv[4:] if '=' not in v];O=dict(v.split('=') for v in sys.argv[4:] if '=' in v);foto(sys.argv[1],sys.argv[2],sys.argv[3],[[float(q) for q in v.split(',')] for v in V],luz=int(O.get('luz',0)),giro=float(O.get('giro',0)))
