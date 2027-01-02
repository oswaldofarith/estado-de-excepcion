# Pone una al lado de la otra la lámina y el modelo, las dos en metros y a la misma escala.
# uso: LAMINA=<lamina.jpeg> python3 compara.py <tripo | carpeta de salida> <imagen> [izq|der|frente|atras ...] [puntos por metro]
import os,sys,numpy as np,cv2;from PIL import Image;import base;from ras import dibuja
BOX=dict(frente=(390,240,1020,690),atras=(1670,240,2300,690),izq=(80,850,1330,1290))
def lam(v,k):
    L=np.asarray(Image.open(os.environ['LAMINA']).convert('RGB'));a,b,c,d=BOX['izq' if v=='der' else v];L=L[b:d,a:c];w=5.1 if v in('izq','der') else 2.3;W,H=int(w*k),int(1.85*k);X=(np.arange(W)+.5)/k-w/2;Y=1.78-(np.arange(H)+.5)/k
    if v in('izq','der'): mx,my=base.px(-X if v=='izq' else X),base.py(Y)
    elif v=='frente': mx,my=base.fx(-X),base.fy(Y)
    else: mx,my=base.ax(X),base.ay(Y)
    m=np.meshgrid(mx.astype(np.float32),my.astype(np.float32));return cv2.remap(L,m[0]-.5,m[1]-.5,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
def mod(v,k,A):
    w=5.1 if v in('izq','der') else 2.3;W,H=int(w*k),int(1.85*k);return np.asarray(dibuja(*A,dict(izq=270,der=90,frente=0,atras=180)[v],0,W,H,k,(0,1.78-.925,0),False,2))
def regla(a,v,k,p=.1):
    a=a.copy();H,W=a.shape[:2];w=W/k
    for i in range(-30,31):
        x=int((i*p+w/2)*k);y=int((1.78-i*p)*k);c=(255,255,0) if i%5==0 else (150,150,70)
        if 0<=x<W: a[:,x]=(a[:,x]*.5+np.array(c)*.5)
        if 0<=y<H: a[y]=(a[y]*.5+np.array(c)*.5)
    return a
if __name__=='__main__':
    src,out=sys.argv[1:3];V=[a for a in sys.argv[3:] if a in('izq','der','frente','atras')] or ['izq','der','frente','atras'];k=int(next((a for a in sys.argv[3:] if a.isdigit()),240))
    if src=='tripo': P,N,UV,F,_=base.carga();A=(P,N,UV,F,np.asarray(Image.open(base.W+'/tex0.png').convert('RGB').resize((2048,2048))))
    else: from mira import arma;a,T=arma(src,col=(38,98,160));A=(a[:,:3],a[:,3:6],a[:,6:8],np.arange(len(a)).reshape(-1,3),T)
    r='regla' in sys.argv;I=[np.concatenate([(regla(q,v,k) if r else q) for q in(mod(v,k,A),lam(v,k))]) for v in V]
    for v,i in zip(V,I): Image.fromarray(i.astype(np.uint8)).save(out.replace('.','-'+v+'.') if len(V)>1 else out,quality=92)
