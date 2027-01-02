# 2) Separa la cabina de Tripo en cuerpo, puertas y versión de lejos, y la aligera.
# uso: W=<carpeta de trabajo> python3 partes.py <programa aligera> <salida.npz>
import sys,subprocess,tempfile,struct,numpy as np
import base
from base import mx,my,M
from concurrent.futures import ThreadPoolExecutor
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
# contorno de la puerta en puntos de la lámina (vista de costado), siguiendo la junta que dejó Tripo
PUERTA=[(148.2,985),(147.2,944),(146,908),(145.2,880),(145,857),(150,836),(160,812),(174,783),(188,761),(197,750),(207,744),(223,742.2),(259,741),(299,741),(309,743),(315,748),(316.8,760),(317.2,820),(316.8,880),(313,905),(294.5,932.5),(275,929),(255,929),(240,933),(227,941),(215,952),(207,964),(202,976),(200.5,985)]
LIN=np.array([(float(mx(a)),float(my(b))) for a,b in PUERTA])
CUANTOS=dict(body=7200,door=720,far=2300)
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
if __name__=='__main__':
    AL,OUT=sys.argv[1:3];P,N,UV,F,c=base.carga()
    _,u,inv=np.unique(np.round(P*4e5).astype(np.int64),axis=0,return_index=True,return_inverse=True);V=P[u];G=inv.ravel()[F];G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]
    from scipy.spatial import cKDTree;from ras import dibuja
    C=V[G].mean(1)
    def visto(vistas,lado=1400): return np.unique(np.concatenate([dibuja(V,np.zeros(V.shape),np.zeros((len(V),2)),G,np.zeros((2,2,3)),y,p,lado,lado,lado/3.,(1.94,1.3,0),ss=1,cuales=True) for y,p in vistas]))
    def cerca(ids,r): return cKDTree(C[ids]).query(C,distance_upper_bound=r,workers=-1)[0]<r
    ve=cerca(visto([(y+p,p) for p in(-25,0,22,48,75) for y in range(0,360,30)]),.03);vl=cerca(visto([(y+p,p) for p in(0,22,48,72) for y in range(0,360,45)],900),.03);print('se ve',ve.mean().round(3),vl.mean().round(3))
    L=dist(V[:,:2],LIN);es=(np.abs(C[:,2])>.62)&(L[G]>-.3).all(1);V2,G2,pz,_=corta(V,G,L,np.zeros(len(G),int),es);ii=cKDTree(C).query(V2[G2].mean(1),workers=-1)[1];ve,vl=ve[ii],vl[ii];print('puertas',(pz==1).sum(),(pz==2).sum())
    def pesos(v):
        w=np.ones(len(v));a=np.abs(v[:,2]);x,y=v[:,0],v[:,1];w[(x<1.35)]=.45;w[(y<1.0)&(x<2.4)&(a<.88)]=.06;w[y<.48]=.3;w[(x>2.40)&(y<1.25)&(y>.45)]=1.9;w[(y>1.95)]=1.2;return w
    def aligera(k,v,g,n,w=None,quita=0):
        v,g=compacta(v,g)
        if quita: l=comp(v,g);ar=np.linalg.norm(np.cross(v[g[:,1]]-v[g[:,0]],v[g[:,2]]-v[g[:,0]]),axis=1)/2;s=np.bincount(l,ar);g=g[s[l]>quita];v,g=compacta(v,g)
        w=pesos(v) if w is None else np.full(len(v),float(w))
        with tempfile.TemporaryDirectory() as t:
            with open(t+'/a','wb') as f: f.write(struct.pack('<ii',len(v),len(g)));f.write(v.astype('<f8').tobytes());f.write(w.astype('<f8').tobytes());f.write(g.astype('<i4').tobytes())
            r=subprocess.run([AL,t+'/a',t+'/b',str(n)],capture_output=True,text=True,check=True).stdout;b=open(t+'/b','rb').read()
        a,m=struct.unpack('<ii',b[:8]);print(k,r.strip(),flush=True);return k,np.frombuffer(b,'<f8',a*3,8).reshape(-1,3),np.frombuffer(b,'<i4',m*3,8+a*24).reshape(-1,3)
    Q=CUANTOS;J=[('body',V2,G2[(pz==0)&ve],Q['body'],None,.0008),('doorR',V2,G2[(pz==1)&ve],Q['door'],1,.002),('doorL',V2,G2[(pz==2)&ve],Q['door'],1,.002),('far',V2,G2[vl],Q['far'],None,.0015)]
    with ThreadPoolExecutor(4) as e: res=list(e.map(lambda j:aligera(*j),J))
    o={}
    for k,v,g in res: o[k+'V']=v;o[k+'F']=g;print(k,len(g),v.min(0).round(3),v.max(0).round(3))
    np.savez(OUT,LIN=LIN,XR=np.array((c['XF'],c['XT'])),**o)
