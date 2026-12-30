# acomoda cada vista limpia sobre lo que se ve del modelo: primero un corrimiento general y luego un campo suave por bloques
import numpy as np,cv2
from scipy.ndimage import gaussian_filter
def grad(a): g=cv2.GaussianBlur(a.astype(np.float32),(0,0),2.5);x=cv2.Sobel(g,cv2.CV_32F,1,0);y=cv2.Sobel(g,cv2.CV_32F,0,1);return np.dstack([x,y])
def campo(M,A,paso=30,T=60,R=45):  # para cada bloque de M, dónde está en A
    gm=[cv2.GaussianBlur(cv2.cvtColor(q,cv2.COLOR_BGR2LAB),(0,0),2.0) for q in(M,A)];H,W=M.shape[:2];P=[]
    for y in range(T,H-T,paso):
        for x in range(T,W-T,paso):
            t=gm[0][y-T:y+T,x-T:x+T]
            if t.std((0,1)).max()<9: continue
            y0,x0=max(0,y-T-R),max(0,x-T-R);s=gm[1][y0:y+T+R,x0:x+T+R];r=cv2.matchTemplate(s,t,cv2.TM_CCOEFF_NORMED);_,v,_,(i,j)=cv2.minMaxLoc(r)
            if v>.72: P.append((x,y,x0+i+T-x,y0+j+T-y,v))
    return np.array(P)
def suave(P,H,W,sig=70):
    n=np.zeros((H//10+1,W//10+1),np.float32);d=np.zeros(n.shape+(2,),np.float32);A=np.c_[P[:,0],P[:,1],np.ones(len(P))]/[1000,1000,1];k=np.ones(len(P),bool)
    for _ in range(12): X=np.linalg.lstsq(A[k],P[k,2:4],rcond=None)[0];r=np.hypot(*(P[:,2:4]-A@X).T);k=r<max(9,2.5*np.median(r[k]))
    print('general',X.round(1).tolist(),'usados',k.sum(),'de',len(k),'resto',np.median(r[k]).round(1));q=P[k];e=(P[:,2:4]-A@X)[k]
    np.add.at(n,(q[:,1].astype(int)//10,q[:,0].astype(int)//10),q[:,4]);np.add.at(d,(q[:,1].astype(int)//10,q[:,0].astype(int)//10),e*q[:,4:5])
    n2=gaussian_filter(n,sig/10);f=np.dstack([gaussian_filter(d[...,i],sig/10) for i in(0,1)])/(n2[...,None]+2e-4);f=cv2.resize(f,(W,H));Y,X_=np.mgrid[:H,:W].astype(np.float32);b=np.dstack([X_/1000,Y/1000,np.ones_like(Y)])@X.astype(np.float32);return X_+b[...,0]+f[...,0],Y+b[...,1]+f[...,1]
if __name__=='__main__':
    for n in('frente','atras','lado'):
        M=cv2.imread('mo-%s.png'%n);A=cv2.imread('al-%s.png'%n)[:1700];U=None
        for it in(0,1,2):
            B=A if U is None else cv2.remap(A,*[u.astype(np.float32) for u in U],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
            p=campo(M,B,R=(50,25,14)[it],T=(70,60,50)[it]);D=suave(p,*M.shape[:2],sig=(110,70,50)[it])
            U=D if U is None else [cv2.remap(u.astype(np.float32),D[0].astype(np.float32),D[1].astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE) for u in U]
        B=cv2.remap(A,*[u.astype(np.float32) for u in U],cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE);cv2.imwrite('ca-%s.png'%n,B)
        m=np.where((np.indices(M.shape[:2]).sum(0)//60%2)[...,None]==0,M,B);cv2.imwrite('aj-%s.jpg'%n,m)
