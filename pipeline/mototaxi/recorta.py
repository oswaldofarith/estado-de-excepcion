import cv2, numpy as np
from scipy import ndimage as nd
V='v/'
out={}
for n in ('frente','izquierda','atras'):
    c=cv2.imread(V+n+'.png'); H,W=c.shape[:2]
    g=c.astype(int); mx=g.max(2); mn=g.min(2)
    claro=(mx-mn<26)&(mn>168)
    claro|=(np.arange(H)[:,None]>(545 if n!='atras' else 520))&(mx-mn<20)&(mn>88)
    if n=='frente': claro|= (np.arange(H)[:,None]>545)&(np.arange(W)[None]<48)
    if n!='atras':  claro|= (np.abs(g[...,0]-g[...,2])>14)&(g[...,0]>g[...,2])&(mn>90)&((np.arange(H)[:,None]>590)|(np.arange(H)[:,None]<60))
    lab,k=nd.label(claro)
    b=set(lab[0])|set(lab[-1])|set(lab[:,0])|set(lab[:,-1]); b.discard(0)
    m=np.isin(lab,list(b))
    # huecos del costado
    if n=='izquierda':
        for (x,y) in ((960,300),(1180,250)):
            l=lab[y*647//592 if 0 else y, int((x-0))-0-578 if 0 else x-578]
            if l: m|=lab==l
    m|=claro&(np.arange(H)[:,None]>545)&np.isin(lab,[i for i in np.unique(lab[int(H*.86):]) if i and (np.argwhere(lab==i)[:,1].ptp() if 0 else np.ptp(np.argwhere(lab==i)[:,1]))>150])
    # el cuerpo: lo mas grande que queda
    q,k=nd.label(~m); s=nd.sum(np.ones_like(q),q,range(1,k+1)); body=q==1+int(np.argmax(s))
    f=c.copy(); f[~body]=255
    a=cv2.GaussianBlur(body.astype(np.float32),(3,3),0)[...,None]
    out[n]=(f*1.0*a+255*(1-a)).astype(np.uint8)
    print(n,k,s.max()/s.sum(), np.argwhere(body).min(0),np.argwhere(body).max(0))
out['derecha']=out['izquierda'][:,::-1]
L=2048
for n,c in out.items():
    ys,xs=np.where((c<245).any(2)); c=c[ys.min():ys.max()+1,xs.min():xs.max()+1]
    e=1.88; c=cv2.resize(c,None,fx=e,fy=e,interpolation=cv2.INTER_LANCZOS4)
    o=np.full((L,L,3),255,np.uint8); h,w=c.shape[:2]
    y=(L+1200)//2-h; x=(L-w)//2; o[y:y+h,x:x+w]=c
    cv2.imwrite(V+'t-'+n+'.png',o); print(n,w,h)
cv2.imwrite(V+'j.jpg',cv2.resize(np.vstack([np.hstack([cv2.imread(V+'t-'+n+'.png') for n in p]) for p in(('frente','izquierda'),('atras','derecha'))])[560:],None,fx=.45,fy=.45,interpolation=cv2.INTER_AREA))
