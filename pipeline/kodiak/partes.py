# 1) Separa la Kodiak de Tripo en piezas y la aligera: la camioneta entera (cuerpo, puertas, lejos) y, para los dos camiones, la pura cabina.
# uso: W=<carpeta de trabajo> python3 partes.py <programa aligera> <salida.npz>
import sys,subprocess,tempfile,struct,numpy as np
import base
from base import mx,my,M
from concurrent.futures import ThreadPoolExecutor
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
# contorno de la puerta en puntos de la lámina (vista de costado), siguiendo la junta
PUERTA=[(305.5,206),(300.5,235),(298,262),(298,288),(299.5,313),(303,342),(308,366),(314.5,384),(537,384),(539.5,380),(540.5,340),(541,300),(540.5,245),(539.3,212),(536,170),(533.5,145),(530,123),(524.5,106),(516,97.5),(504,94.5),(480,92.8),(440,92.3),(412,94),(397,98.5),(384,106),(370,120),(355,137.5),(330,172),(314,194)]
LIN=np.array([(float(mx(a)),float(my(b))) for a,b in PUERTA])
CUANTOS=dict(body=11000,door=850,far=2100,cab=7000,cabfar=1150)
XC=float(mx(568.7))  # dónde se corta la cabina
def dist(p,L):  # distancia con signo a un contorno (adentro > 0)
    L=np.array(L);d=np.full(len(p),9.);ins=np.zeros(len(p),bool);n=len(L)
    for i in range(n):
        a,b=L[i],L[(i+1)%n];e=b-a;t=np.clip(((p-a)@e)/(e@e),0,1);d=np.minimum(d,np.hypot(*(p-a-t[:,None]*e).T));ins^=((a[1]>p[:,1])!=(b[1]>p[:,1]))&(p[:,0]<e[0]*(p[:,1]-a[1])/(e[1]+1e-15)+a[0])
    return np.where(ins,d,-d)
def corta(V,G,L,pz,es):  # parte los triángulos de 'es' por donde L cambia de signo; devuelve la pieza (adentro: 1 derecha, 2 izquierda)
    L=L.copy();L[np.abs(L)<1e-5]=1e-5;gi=np.nonzero(es)[0];sg=(L[G[gi]]>0).sum(1);lado=1+(V[G[gi]].mean(1)[:,2]<0);pz=pz.copy();pz[gi[sg==3]]=lado[sg==3];cr=gi[(sg>0)&(sg<3)];nV=[];nG=[];nP=[];memo={};b0=len(V)
    def punto(a,b):
        k=(min(a,b),max(a,b))
        if k not in memo: t=L[k[0]]/(L[k[0]]-L[k[1]]);memo[k]=b0+len(nV);nV.append(V[k[0]]+(V[k[1]]-V[k[0]])*t)
        return memo[k]
    for f in cr:
        t=list(G[f]);s=[L[i]>0 for i in t];k=next(i for i in range(3) if s[i]!=s[(i+1)%3] and s[i]!=s[(i+2)%3]);a,b,d=t[k],t[(k+1)%3],t[(k+2)%3];p,q=punto(a,b),punto(a,d);l=1+(V[G[f]].mean(0)[2]<0)
        nG+=[(a,p,q),(p,b,d),(p,d,q)];nP+=[l if s[k] else 0]+[0 if s[k] else l]*2
    q=np.ones(len(G),bool);q[cr]=0
    return np.concatenate([V,np.array(nV).reshape(-1,3)]),np.concatenate([G[q],np.array(nG,int).reshape(-1,3)]),np.concatenate([pz[q],np.array(nP,int)]),q
def comp(v,g): e=np.concatenate([g[:,:2],g[:,1:]]);return connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(v),)*2),False)[1][g[:,0]]
def compacta(v,g): q,i=np.unique(g,return_inverse=True);return v[q],i.reshape(-1,3)
def alisa(V,x0,x1,y0,z0,z1,g,nombre):  # las rejillas que Tripo se inventó en el capó y el techo: se aplanan con una superficie suave
    m=(V[:,0]>x0)&(V[:,0]<x1)&(V[:,1]>y0)&(np.abs(V[:,2])>z0)&(np.abs(V[:,2])<z1);X=V[m,0];Z=np.abs(V[m,2]);A=np.stack([(X-x0)**i*Z**j for i in range(g+1) for j in range(g+1-i)],1);Y=V[m,1];w=np.ones(len(Y),bool)
    for _ in range(8): co=np.linalg.lstsq(A[w],Y[w],rcond=None)[0];r=Y-A@co;w=(r>-.006)&(r<.008)
    b=np.minimum.reduce([(X-x0),(x1-X),(Z-z0) if z0>0 else np.full(len(Z),9),(z1-Z)])/.04;b=np.clip(b,0,1);ok=np.abs(r)<.06;V[np.nonzero(m)[0][ok],1]-=(r*b)[ok];print(nombre,m.sum(),'sube/baja',np.quantile(r,(.02,.5,.98)).round(4))
if __name__=='__main__':
    AL,OUT=sys.argv[1:3];P,N,UV,F,c=base.carga();XR=(c['XF'],c['XT']);RY=c['r']
    _,u,inv=np.unique(np.round(P*4e5).astype(np.int64),axis=0,return_index=True,return_inverse=True);V=P[u];G=inv.ravel()[F];G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]
    alisa(V,1.69,2.35,1.70,.045,.80,3,'capó');alisa(V,.20,1.00,2.33,0,.72,4,'techo')
    C=V[G].mean(1);az=np.abs(C[:,2]);rue=np.zeros(len(G),bool)
    for x in XR: rue|=(np.hypot(C[:,0]-x,C[:,1]-RY)<RY*1.045)&(az>.80)
    for x in XR: rue|=(np.hypot(C[:,0]-x,C[:,1]-RY)<(.30 if x>0 else .56))&(az>.72)&(C[:,1]<.97)
    # lo que nunca se ve de afuera no se guarda en la versión de lejos (por dentro del motor y de la cabina)
    from scipy.spatial import cKDTree;from ras import dibuja
    def visto(vistas,lado=1500): return np.unique(np.concatenate([dibuja(V,np.zeros(V.shape),np.zeros((len(V),2)),G,np.zeros((2,2,3)),y,p,lado,int(lado*.62),lado/6.2,(0,1.2,0),ss=1,cuales=True) for y,p in vistas]))
    def cerca(ids,r): return cKDTree(C[ids]).query(C,distance_upper_bound=r,workers=-1)[0]<r
    ve=np.ones(len(G),bool);vl=cerca(visto([(y+p,p) for p in(0,22,48,72) for y in range(0,360,45)],1000),.035);print('se ve',vl.mean().round(3))
    ORI=np.stack([ve,vl],1)[~rue];V0,G0=V,G[~rue];C=V0[G0].mean(1);L=dist(V0[:,:2],LIN);es=(np.abs(C[:,2])>.55)&(C[:,1]>.7)&(L[G0]>-.3).all(1);V,G,pz,_=corta(V0,G0,L,np.zeros(len(G0),int),es);print('puertas',(pz==1).sum(),(pz==2).sum())
    cen=cKDTree(V0[G0].mean(1));ii=cen.query(V[G].mean(1),workers=-1)[1];ve,vl=ORI[ii].T
    # la parrilla y los faros se hacen a mano: fuera lo que hay en ese hueco
    C=V[G].mean(1);az=np.abs(C[:,2]);hueco=(C[:,0]>2.45)&(C[:,1]>(590-336)*base.MF)&(C[:,1]<(590-248)*base.MF)&(az<.868);print('parrilla',hueco.sum())
    espejo=(az>.86)&(C[:,1]>1.66)&(C[:,1]<1.86)&(C[:,0]>.8)&(C[:,0]<1.5)&False
    cuerpo=(pz==0)&~hueco&ve
    # la cabina sola: sin el platón, sin el estribo y sin el chasis de atrás
    est=(C[:,1]<.825)&(C[:,0]<1.33)&(C[:,0]>XC-.2);est|=(C[:,1]<.80)&(C[:,0]<1.30)
    V2,G2=V,G[cuerpo&~est];p2=np.zeros(len(G2),int);V2,G2,p2,_=corta(V2,G2,V2[:,0]-XC,p2,np.ones(len(G2),bool));G2=G2[p2>0]
    V3,G3=V,G[~hueco&~est&vl];V3,G3,p3,_=corta(V3,G3,V3[:,0]-XC,np.zeros(len(G3),int),np.ones(len(G3),bool));G3=G3[p3>0]
    def pesos(v,lejos=False):
        w=np.ones(len(v));a=np.abs(v[:,2]);x,y=v[:,0],v[:,1]
        w[(y<.62)&(a<.85)]=.05;w[(y<.80)&(a<.80)&(x<2.55)]=.05
        for X in XR: w[(np.hypot(x-X,y-RY)<.70)&(a<1.02)&(y<1.15)&(a<.98)]=.06
        t=x>2.35;w[t&(y>.55)]=2.
        w[(y>1.55)&(x>.05)&(x<2.)]=1.5
        w[(x<.05)&(a<.80)&(y<1.74)]=.25                                            # el platón por dentro
        w[(x<.05)&(a>.80)]=.8
        return w
    def aligera(k,v,g,n,w=None,quita=0,lejos=False):
        v,g=compacta(v,g)
        if quita: l=comp(v,g);ar=np.linalg.norm(np.cross(v[g[:,1]]-v[g[:,0]],v[g[:,2]]-v[g[:,0]]),axis=1)/2;s=np.bincount(l,ar);g=g[s[l]>quita];v,g=compacta(v,g)
        w=pesos(v,lejos) if w is None else np.full(len(v),float(w))
        with tempfile.TemporaryDirectory() as t:
            with open(t+'/a','wb') as f: f.write(struct.pack('<ii',len(v),len(g)));f.write(v.astype('<f8').tobytes());f.write(w.astype('<f8').tobytes());f.write(g.astype('<i4').tobytes())
            r=subprocess.run([AL,t+'/a',t+'/b',str(n)],capture_output=True,text=True,check=True).stdout;b=open(t+'/b','rb').read()
        a,m=struct.unpack('<ii',b[:8]);print(k,r.strip(),flush=True);return k,np.frombuffer(b,'<f8',a*3,8).reshape(-1,3),np.frombuffer(b,'<i4',m*3,8+a*24).reshape(-1,3)
    Q=CUANTOS;J=[('body',V,G[cuerpo],Q['body'],None,.0008),('doorR',V,G[pz==1],Q['door'],1),('doorL',V,G[pz==2],Q['door'],1),('far',V,G[~hueco&vl&((V[G].mean(1)[:,1]>.56)|(az>.9))],Q['far'],None,.012,True),('cab',V2,G2,Q['cab'],None,.0008),('cabfar',V3,G3,Q['cabfar'],None,.012,True)]
    with ThreadPoolExecutor(4) as e: res=list(e.map(lambda j:aligera(*j),J))
    o={}
    for k,v,g in res: o[k+'V']=v;o[k+'F']=g;print(k,len(g),v.min(0).round(3),v.max(0).round(3))
    np.savez(OUT,LIN=LIN,XR=np.array(XR),**o)
