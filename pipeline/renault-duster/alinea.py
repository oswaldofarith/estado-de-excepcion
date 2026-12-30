# Acomoda las vistas limpias (las cuatro que se le dieron a Tripo, hechas de la lámina) encima del modelo ya en metros, para que el dibujo
# salga de ellas, que son más nítidas que lo que pintó Tripo. Primero por el contorno y después con el flujo entre las dos imágenes.
# uso: W=<trabajo> python3 alinea.py <carpeta con frente, izquierda, atras y derecha .png>   (deja W/al-*.png y W/ve-*.jpg para revisarlas)
import sys,os,numpy as np,cv2
from base import P,F,UV,W
from ras import dibuja
E=1000;V={'frente':(0,2.2,.0,1.80,.80),'atras':(180,2.2,.0,1.80,.74),'izquierda':(-90,4.5,.0,1.80,.97),'derecha':(90,4.5,.0,1.80,.97)}
def marco(k): g,an,y0,y1,_=V[k];return g,round(an*E),round((y1-y0)*E)
def main(D):
    T=cv2.cvtColor(cv2.imread(W+'/tex0.png'),cv2.COLOR_BGR2RGB);N=np.zeros_like(P);N[:,1]=1
    for k in V:
        g,w,h=marco(k);m=np.asarray(dibuja(P,N,UV,F,T,g,0,w,h,E,(0,(V[k][2]+V[k][3])/2,0),False,1,(255,0,255),False));fm=~((m==(255,0,255)).all(-1))
        a=cv2.cvtColor(cv2.imread(f'{D}/{k}.png'),cv2.COLOR_BGR2RGB);bg=np.median(np.r_[a[:40].reshape(-1,3),a[-40:].reshape(-1,3)],0);fa=np.abs(a.astype(int)-bg).max(-1)>26
        n,l,s,_=cv2.connectedComponentsWithStats(cv2.morphologyEx(fa.astype(np.uint8),cv2.MORPH_OPEN,np.ones((9,9))));fa=l==1+s[1:,4].argmax()
        bb=lambda q:(lambda y,x:(x.min(),x.max()+1,y.min(),y.max()+1))(*np.nonzero(q));A,B=bb(fa),bb(fm);print(k,'vista',A,'modelo',B,'escala x %.4f y %.4f'%((B[1]-B[0])/(A[1]-A[0]),(B[3]-B[2])/(A[3]-A[2])))
        sx,sy=(B[1]-B[0])/(A[1]-A[0]),(B[3]-B[2])/(A[3]-A[2]);M=np.array([[sx,0,B[0]-A[0]*sx],[0,sy,B[2]-A[2]*sy]],np.float32)
        c=cv2.warpAffine(cv2.GaussianBlur(a,(0,0),max(.01,.45/sx)),M,(w,h),flags=cv2.INTER_AREA,borderValue=[int(v) for v in bg])
        mm=m.copy();mm[~fm]=bg;yy,xx=np.mgrid[:h,:w].astype(np.float32);cla=cv2.createCLAHE(3,(8,8));gris=lambda q:cla.apply(cv2.cvtColor(q,cv2.COLOR_RGB2GRAY));gm=gris(mm)
        def flujo(c,fino):
            f=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM);f.setFinestScale(fino);gc=gris(c);a,b=f.calc(gm,gc,None),f.calc(gc,gm,None);bk=cv2.remap(b,xx+a[...,0],yy+a[...,1],1)
            return a,(np.hypot(*(a+bk).transpose(2,0,1))<2.5)&cv2.erode(fm.astype(np.uint8),np.ones((9,9))).astype(bool)&(cv2.GaussianBlur(cv2.Laplacian(gm,cv2.CV_32F)**2,(0,0),6)>25)
        # 1) lo que se corre parejo: un polinomio sacado de los puntos en que las dos imágenes coinciden de ida y de vuelta
        tot=np.zeros((h,w,2),np.float32);X,Y=(xx/w*2-1).clip(-V[k][4],V[k][4]),(yy/h*2-1);B=np.stack([X**p*Y**q for p in range(6) for q in range(6-p)],-1)
        for v in range(3):
            q=cv2.remap(c,xx+tot[...,0],yy+tot[...,1],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE);a,ok=flujo(q,3-v if v<2 else 1);A=B[ok][::23];R=(a+tot)[ok][::23];p=np.ones(len(A))
            for _ in range(12): co=np.linalg.lstsq(A*p[:,None],R*p[:,None],rcond=None)[0];e=np.hypot(*(R-A@co).T);p=1/(1+(e/6)**2)
            tot=(B@co).astype(np.float32);print('  parejo',v,'puntos',ok.sum(),'queda, mm: mediana %.1f'%np.median(e))
        # 2) lo que falta, alisado y solo donde coinciden
        q=cv2.remap(c,xx+tot[...,0],yy+tot[...,1],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE);a,ok=flujo(q,1);ok&=np.hypot(*a.transpose(2,0,1))<30;g_=lambda z:cv2.GaussianBlur(z.astype(np.float32),(0,0),24);a=g_(a*ok[...,None])/(g_(ok)+.08)[...,None];tot+=a
        r=cv2.remap(c,xx+tot[...,0],yy+tot[...,1],cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
        cv2.imwrite(f'{W}/al-{k}.png',r[...,::-1]);cv2.imwrite(f'{W}/mo-{k}.png',mm[...,::-1]);cv2.imwrite(f'{W}/ve-{k}.jpg',np.concatenate([mm,r,((mm.astype(int)+r)//2).astype(np.uint8)])[...,::-1])
if __name__=='__main__': main(sys.argv[1])
