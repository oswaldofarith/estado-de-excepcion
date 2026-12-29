# último repaso, sobre lo ya exportado: el parachoques sin arrugas en el brillo y los tapones de las ruedas sin rojo
# (parecían un emblema). uso: pule.py <carpeta sale-...> <nombre> <color.png>
import sys,json,numpy as np
from PIL import Image,ImageDraw,ImageFilter
d,n=sys.argv[1:3];J=json.load(open(d+'/partes.json'));img=Image.open(sys.argv[3]).convert('RGB');im=np.array(img).astype(float);S=im.shape[0]
if n=='cabezal':
    q=J['body'];P=np.array(q['P'],float);N=np.array(q['N'],float);F=np.array(q['F'])
    T=P[F];fn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);A=np.linalg.norm(fn,axis=1);u=fn/(A[:,None]+1e-12);C=T.mean(1)
    xm=P[:,0].max();caja=lambda Q:(Q[:,0]>xm-.45)&(Q[:,1]>.28)&(Q[:,1]<.93)
    f=caja(C)&(u[:,0]>.85)&(A>2e-4);v=np.where(caja(P)&(N[:,0]>.6))[0]
    print('parachoques: caras',f.sum(),'puntos',len(v),'x',C[f][:,0].min(),C[f][:,0].max())
    for i in v:
        w=A[f]*np.exp(-((C[f]-P[i])**2/np.array([1,.5**2,.3**2])).sum(1));m=(w[:,None]*u[f]).sum(0);N[i]=m/np.linalg.norm(m)
    q['N']=np.round(N,5).tolist();json.dump(J,open(d+'/partes.json','w'))
hay=0
for k in [k for k in J if k[0]=='w']:
    q=J[k];P=np.array(q['P'],float);U=np.array(q['U'],float)*S;F=np.array(q['F']);c=(P.min(0)+P.max(0))/2;m=np.hypot(P[:,0]-c[0],P[:,1]-c[1])[F].min(1)<.16
    M=Image.new('L',(S,S));D=ImageDraw.Draw(M)
    for t in F[m]:D.polygon([tuple(U[i]) for i in t],fill=255)
    M=np.array(M.filter(ImageFilter.MaxFilter(7)))>0;R=M&(im[...,0]-np.maximum(im[...,1],im[...,2])>10);g=im[R].mean(1,keepdims=True)*.75;im[R]=g;hay+=R.sum();print(k,'rojos',R.sum())
if hay:Image.fromarray(im.clip(0,255).astype(np.uint8)).save(f'{d}/{n}.webp',quality=80,method=6)
