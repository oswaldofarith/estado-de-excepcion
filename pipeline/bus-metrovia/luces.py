# Luces del bus: recorta de la propia carrocería los faros y las luces rojas de atrás, para que sigan su curva.
# python3 luces.py  → o/luces.npz (head y tail: P, N, J)
import numpy as np
O='/tmp/w/o/';D=np.load(O+'piezas.npz');E=580.
def corta(pol,a,b,fuera):  # parte de un polígono (z,y,x) al lado de la recta a→b
    d=b-a;s=[(d[0]*(p[1]-a[1])-d[1]*(p[0]-a[0]))*(1 if fuera else -1) for p in pol];o=[]
    for i in range(len(pol)):
        p,q,sp,sq=pol[i],pol[(i+1)%len(pol)],s[i],s[(i+1)%len(pol)]
        if sp>=0:o.append(p)
        if sp*sq<0:o.append(p+(q-p)*(sp/(sp-sq)))
    return o
def horario(P):  # recorrido con área positiva
    P=np.array(P,float);x,y=P.T;return P if (x*np.roll(y,-1)-y*np.roll(x,-1)).sum()>0 else P[::-1]
def dentro(pol,C):
    for a,b in zip(C,np.roll(C,-1,0)):
        pol=corta(pol,a,b,True)
        if len(pol)<3:return []
    return pol
def quita(pols,C):
    r=[]
    for pol in pols:
        for a,b in zip(C,np.roll(C,-1,0)):
            f=corta(pol,a,b,False)
            if len(f)>=3:r.append(f)
            pol=corta(pol,a,b,True)
            if len(pol)<3:break
    return r
def pieza(k,sx,luz,hoyos,y0,sg,sal,xm):
    P,N,J=D[k+'P'],D[k+'N'],D[k+'J'];T=P[J];n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12
    X=lambda q:np.array([[(x-800)/E*sg,1.7-(y+y0)/E] for x,y in q]);V=[];NN=[]
    ok=np.nonzero((n[:,0]*sx>.2)&((T[:,:,0]*sx).min(1)>xm))[0]
    for q in luz:
        C=horario(X(q))
        for t in ok:
            pol=dentro([np.array([p[2],p[1],p[0]]) for p in T[t]],C)
            if len(pol)<3:continue
            ps=[pol]
            for h in hoyos: ps=quita(ps,horario(X(h)))
            for p in ps:
                for i in range(1,len(p)-1):
                    for w in(p[0],p[i],p[i+1]):V.append([w[2]+n[t,0]*sal,w[1]+n[t,1]*sal,w[0]+n[t,2]*sal]);NN.append(n[t])
    V=np.array(V);NN=np.array(NN);T3=V.reshape(-1,3,3);f=np.cross(T3[:,1]-T3[:,0],T3[:,2]-T3[:,0]);m=np.linalg.norm(f,axis=1)>2e-6
    gi=(f*NN[::3]).sum(1)<0;T3[gi]=T3[gi][:,::-1];V=T3[m].reshape(-1,3);NN=NN.reshape(-1,3,3)[m].reshape(-1,3)
    u,i,w=np.unique(np.concatenate([np.round(V*2000),np.round(NN*30)],1),axis=0,return_index=True,return_inverse=True);J2=w.ravel().reshape(-1,3)
    J2=J2[(J2[:,0]!=J2[:,1])&(J2[:,1]!=J2[:,2])&(J2[:,0]!=J2[:,2])];print(k,len(i),len(J2),V.min(0).round(2),V.max(0).round(2));return V[i],NN[i],J2
ci=lambda x,y,r,ry=None,n=10:[(x+np.cos(a)*r,y+np.sin(a)*(ry or r)) for a in np.arange(n)/n*2*np.pi]
R={}
R['head']=pieza('front',1,[ci(222,335,27),ci(308,362,29),ci(1258,362,29),ci(1352,335,27)],[],120,-1,.006,3.3)
der=[(1412,135),(1445,150),(1478,215),(1498,330),(1503,500),(1495,598),(1440,648),(1340,692),(1362,560),(1392,400),(1407,250)]
izq=[(165,135),(130,168),(97,230),(82,400),(82,575),(102,628),(203,690),(209,560),(188,400),(173,250)]
R['tail']=pieza('rear',-1,[der,izq,[(712,80),(868,80),(858,96),(722,96)]],[ci(1437,325,30,92),ci(1433,462,38),ci(1425,577,42),ci(133,315,30,85),ci(140,450,38),ci(145,570,42)],-200,1,.006,2.0)
np.savez(O+'luces.npz',**{k+s:v for k,q in R.items() for s,v in zip('PNJ',q)})
