# El modelo de Tripo a metros: trompa hacia +X, derecha hacia +Z, el piso en 0
import numpy as np,os
W=os.environ.get('W','w');D=np.load(W+'/m.npz');P0=D['P'];F=D['F'];UV=D['UV'];N0=D['N']
K=5.325/np.ptp(P0[:,0]);S=np.array([K,K*.931,K*.934]);O=np.array([(P0[:,0].min()+P0[:,0].max())/2,P0[:,1].min(),(P0[:,2].min()+P0[:,2].max())/2])  # venía alto para las medidas de la lámina (1,69 m de alto y 1,80 de ancho)
P=(P0-O)*S;P[:,0]=np.interp(P[:,0],[-2.6625,-1.81,-.98,1.24,2.07,2.6625],[-2.6625,-1.8287,-.9987,1.2587,2.0887,2.6625])  # y los ejes a 3,085 m, sin tocar las ruedas
N=N0/S;N/=np.linalg.norm(N,axis=1,keepdims=True)
for s in(1,-1):  # la marquita borrosa del guardafango que inventó Tripo, alisada con la lata que tiene alrededor
    k=np.nonzero((P[:,0]>1.21)&(P[:,0]<1.47)&(P[:,1]>.93)&(P[:,1]<1.075)&(P[:,2]*s>.80)&(N[:,2]*s>.1))[0];x,y,z=P[k].T;i=(x>1.235)&(x<1.44)&(y>.955)&(y<1.05);f=lambda a,b:np.stack([a*0+1,a,b,a*a,a*b,b*b,a*a*a,b*b*b],-1);xc,yc=x-1.34,y-1.0
    c=np.linalg.lstsq(f(xc[~i],yc[~i]),z[~i],rcond=None)[0];q=k[i];a,b=xc[i],yc[i];P[q,2]=f(a,b)@c;n=np.stack([-(c[1]+2*c[3]*a+c[4]*b+3*c[6]*a*a),-(c[2]+c[4]*a+2*c[5]*b+3*c[7]*b*b),a*0+1],-1)*s;N[q]=n/np.linalg.norm(n,axis=1,keepdims=True)
