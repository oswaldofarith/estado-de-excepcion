# Los cantos que miran hacia adelante o atrás lejos de la trompa (marcos de puertas, compuertas, zócalos) tomaban el color
# de la lámina del frente o de atrás: salía un «0004» de más en la compuerta y rayitas blancas en las puertas.
# Ahora toman el del costado donde están, y abajo, gris oscuro. python3 bordes.py  (después de armar.py; guarda piezas0.npz)
import numpy as np,os
O='/tmp/w/o/'
if not os.path.exists(O+'piezas0.npz'): os.rename(O+'piezas.npz',O+'piezas0.npz')
D=dict(np.load(O+'piezas0.npz'));A=2048.
for k in('front','rear'):
    P,N,U,J=D[k+'P'],D[k+'N'],D[k+'U'],D[k+'J'].reshape(-1,3).astype(int);u=U[J].mean(1);p=P[J].mean(1);v=u[:,1]*A
    izq,der,cara=v<470,(v>=472)&(v<942),(v>=1248)&(u[:,0]*A<1502);fre=cara&(u[:,0]*A<751)
    aj={}
    for n,m in(('i',izq),('d',der)): # la cuenta de cada costado sale de sus propias caras: x -> u, y -> v
        i=np.unique(J[m]);aj[n]=(np.polyfit(P[i,0],U[i,0],1),np.polyfit(P[i,1],U[i,1],1));print(k,n,np.abs(np.polyval(aj[n][0],P[i,0])-U[i,0]).max()*A,np.abs(np.polyval(aj[n][1],P[i,1])-U[i,1]).max()*A)
    lejos=cara&(p[:,1]<3.1)&np.where(fre,p[:,0]<P[:,0].max()-1.2 if k=='front' else True,p[:,0]>P[:,0].min()+1.2 if k=='rear' else True)
    lejos&=~((k=='rear')&fre&(p[:,0]>P[:,0].max()-.05)) # la tapa del fuelle
    # y al revés: en la trompa y la cola, las caras chicas entre las rejillas y los faros que tomaban el del costado o el techo
    pl=(p[:,0]>P[:,0].max()-.8) if k=='front' else (p[:,0]<P[:,0].min()+.45);cerca=~cara&(v<1244)&pl&(np.abs(p[:,2])<1.12)&(p[:,1]>.45)&(p[:,1]<2.9)
    lejos&=~cerca;f=np.nonzero(lejos|cerca)[0];i=J[f].ravel();Q=P[i];z=np.repeat(p[f,2],3);y=np.repeat(p[f,1],3);n=len(P)
    W=np.zeros((len(i),2))
    for s,m in(('i',z<0),('d',z>=0)): W[m,0]=np.polyval(aj[s][0],Q[m,0]);W[m,1]=np.polyval(aj[s][1],Q[m,1])
    b=(y<.5)|(np.abs(z)<.95);W[b]=[1572/A,1560/A] # segundo gris de la paleta
    m=np.repeat(cerca[f],3);h=np.unique(J[(fre if k=='front' else cara&~fre)&~lejos]);W[m,0]=np.polyval(np.polyfit(P[h,2],U[h,0],1),Q[m,2]);W[m,1]=np.polyval(np.polyfit(P[h,1],U[h,1],1),Q[m,1]);print(k,'a la lámina de la punta',cerca.sum())
    J=J.copy();J[f]=np.arange(n,n+len(i)).reshape(-1,3)
    P,N,U=np.r_[P,Q],np.r_[N,N[i]],np.r_[U,W];us,inv=np.unique(J,return_inverse=True);S=np.c_[P[us],N[us],U[us]].round(6);_,j,g=np.unique(S,axis=0,return_index=True,return_inverse=True)
    D[k+'P'],D[k+'N'],D[k+'U'],D[k+'J']=P[us][j],N[us][j],U[us][j],g.ravel()[inv.ravel()].reshape(D[k+'J'].shape).astype(D[k+'J'].dtype)
    print(k,'caras',len(f),'vértices',n,'->',len(j))
np.savez(O+'piezas.npz',**D)
