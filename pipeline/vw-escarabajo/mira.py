# Dibuja lo que salió de atlas.py para revisarlo sin abrir el juego.
# uso: python3 mira.py <salida de atlas> <imagen.jpg> <pieza de carrocería: body|far> vista...   (vista = giro,alza,x,y,z,puntos por metro)
import sys,json;from ras import *
COL=(116,160,184)  # color de fábrica
def gira(Z,m):  # todo abierto, como en el juego
    r=[];co=lambda a:(np.cos(a),np.sin(a))
    for d in m['doors']: q=Z['doorR' if d['side']>0 else 'doorL'].astype(float).copy();h=np.array(d['hinge']);c,s=co(d['side']*1.15);M=np.array([[c,0,s],[0,1,0],[-s,0,c]]);q[...,:3]=(q[...,:3]-h)@M.T+h;q[...,3:6]=q[...,3:6]@M.T;r.append(q)
    for d in m['panels']: q=Z[d['part']].astype(float).copy();h=np.array(d['hinge']);c,s=co(d['open']);M=np.array([[c,-s,0],[s,c,0],[0,0,1]]);q[...,:3]=(q[...,:3]-h)@M.T+h;q[...,3:6]=q[...,3:6]@M.T;r+=[q,q[:,::-1]*[1,1,1,-1,-1,-1,1,1]]
    return r
def arma(D,far=False,luz=False,abre=False):
    Z=np.load(D+'/piezas.npz');m=json.load(open(D+'/meta.json'));T=np.asarray(Image.open(D+'/m_vw_escarabajo.png').convert('RGB')).astype(np.float32);M=np.asarray(Image.open(D+'/m_vw_escarabajo-m.webp').convert('RGB').resize(T.shape[1::-1],2))[...,:1]/255;l=lambda a:np.power(np.asarray(a)/255,2.2);T=(np.power(l(T)*(1-M)+l(T)/l(222)*l(COL)*M,1/2.2)*255).clip(0,255).astype(np.uint8);R=[]
    if far: R=[Z['far']]
    else:
        R=[Z['body'],Z['doorL'],Z['doorR'],Z['hood'],Z['gate']] if not abre else [Z['body']]+gira(Z,m)
        for i,w in enumerate(m['wheel']['pos']):
            b=Z['wheel'].reshape(-1,3,8).astype(float).copy()
            if w[2]<0: b[...,[2,5]]*=-1;b=b[:,::-1]
            b[...,:3]+=w;R.append(b)
    n=[len(r) for r in R];a=np.concatenate(R).reshape(-1,8).astype(float);T=T.copy()
    if luz:  # colores planos en la esquina para lo que alumbra
        for i,(k,c) in enumerate((('head',(255,255,235)),('tail',(255,30,30)))):
            T[20:28,i*8:i*8+8]=c;q=Z[k].reshape(-1,8).astype(float);q[:,6:8]=((i*8+4)/2048,24/2048);a=np.concatenate([a,q])
    return a,T
def foto(D,out,cual,vistas,W=1000,H=640,luz=False,abre=False):
    a,T=arma(D,cual=='far',luz,abre);F=np.arange(len(a)).reshape(-1,3);I=[]
    for v in vistas:
        g,e,x,y,z,k=v;I.append(dibuja(a[:,:3],a[:,3:6],a[:,6:8],F,T,g,e,W,H,k,(x,y,z),True))
    n=2 if len(I)>1 else 1;im=Image.new('RGB',(W*n,H*-(-len(I)//n)));[im.paste(q,(W*(i%n),H*(i//n))) for i,q in enumerate(I)];im.save(out,quality=92)
if __name__=='__main__': foto(sys.argv[1],sys.argv[2],sys.argv[3],[[float(q) for q in v.split(',')] for v in sys.argv[4:] if v not in('luz','abre')],luz='luz' in sys.argv,abre='abre' in sys.argv)
