# 1) Separa la Blazer de Tripo en piezas (cuerpo, puertas y la versión de lejos) y la aligera. Las ruedas salen aparte, hechas al torno.
# uso: W=<carpeta de trabajo> PYTHONPATH=pipeline/f600-chiva python3 partes.py <programa aligera> <salida.npz>
import sys,subprocess,tempfile,struct,numpy as np
import base
from base import mx,my,XF,XT,RY
from concurrent.futures import ThreadPoolExecutor
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
# contorno de la puerta en puntos de la lámina (vista de costado), siguiendo la junta
PUERTA=[(659,262),(650,320),(645.5,370),(647,430),(653,490),(660,540),(672,583),(1074,583),(1073,400),(1071,300),(1064,200),(1055,100),(1040,76),(1010,67),(850,67),(800,76),(775,95),(700,206)]
LIN=np.array([(float(mx(a)),float(my(b))) for a,b in PUERTA])
CUANTOS=dict(body=13400,door=800,far=2500)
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
def alisa(V,x0,x1,y0,z0,z1,g,nombre,tope=.05):  # los botoncitos que Tripo se inventó en el capó y el techo: se aplanan con una superficie suave
    m=(V[:,0]>x0)&(V[:,0]<x1)&(V[:,1]>y0)&(np.abs(V[:,2])>=z0)&(np.abs(V[:,2])<z1);X=V[m,0];Z=np.abs(V[m,2]);A=np.stack([(X-x0)**i*Z**j for i in range(g+1) for j in range(g+1-i)],1);Y=V[m,1];w=np.ones(len(Y),bool)
    for _ in range(8): co=np.linalg.lstsq(A[w],Y[w],rcond=None)[0];r=Y-A@co;w=(r>-.004)&(r<.006)
    b=np.minimum.reduce([(X-x0),(x1-X),(z1-Z)])/.04;b=np.clip(b,0,1);ok=np.abs(r)<tope;V[np.nonzero(m)[0][ok],1]-=(r*b)[ok];print(nombre,m.sum(),'sube/baja',np.quantile(r,(.02,.5,.98)).round(4))
if __name__=='__main__':
    AL,OUT=sys.argv[1:3];P,N,UV,F,c=base.carga()
    _,u,inv=np.unique(np.round(P*4e5).astype(np.int64),axis=0,return_index=True,return_inverse=True);V=P[u];G=inv.ravel()[F];G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]
    alisa(V,-1.95,-.38,1.97,0,.50,3,'techo de fibra',.03);alisa(V,-.30,.34,1.97,0,.50,3,'techo de la cabina',.03)
    C=V[G].mean(1);az=np.abs(C[:,2]);rue=np.zeros(len(G),bool)
    for x in(XF,XT): rue|=(np.hypot(C[:,0]-x,C[:,1]-RY)<RY*1.10)&(az>.66)&(C[:,1]<RY+.47)
    for x in(XF-.03,XT): rue|=(np.hypot(C[:,0]-x,C[:,1]-RY)<RY*1.17)&(az>.66)&(C[:,1]<.58)
    from scipy.spatial import cKDTree;from ras import dibuja
    def visto(vistas,lado=1500): return np.unique(np.concatenate([dibuja(V,np.zeros(V.shape),np.zeros((len(V),2)),G,np.zeros((2,2,3)),y,p,lado,int(lado*.62),lado/5.4,(0,1.0,0),ss=1,cuales=True) for y,p in vistas]))
    def cerca(ids,r): return cKDTree(C[ids]).query(C,distance_upper_bound=r,workers=-1)[0]<r
    vv=[(y,p) for p in(0,22,48,72) for y in range(0,360,30)];vl=cerca(visto(vv,1100),.02);ve=cerca(visto(vv+[(y,-22) for y in range(0,360,45)],2200),.03);print('se ve',ve.mean().round(3),vl.mean().round(3))
    ORI=np.stack([ve,vl],1)[~rue];V0,G0=V,G[~rue];C=V0[G0].mean(1);L=dist(V0[:,:2],LIN);es=(np.abs(C[:,2])>.55)&(C[:,1]>.5)&(L[G0]>-.2).all(1);V,G,pz,_=corta(V0,G0,L,np.zeros(len(G0),int),es);print('puertas',(pz==1).sum(),(pz==2).sum())
    cen=cKDTree(V0[G0].mean(1));ii=cen.query(V[G].mean(1),workers=-1)[1];ve,vl=ORI[ii].T;C=V[G].mean(1);az=np.abs(C[:,2])
    def pesos(v):
        w=np.ones(len(v));a=np.abs(v[:,2]);x,y=v[:,0],v[:,1]
        w[(y<.62)&(a<.90)&(x<1.9)&(x>-2.1)]=.07                                                    # ejes y chasis
        for X in(XF,XT): w[(np.hypot(x-X,y-RY)<.66)&(a<.86)&(y<1.08)]=.06                          # por dentro de los guardafangos
        w[(x>2.1)&(y>.62)]=1.8;w[(x<-2.05)&(y>.62)]=1.5;w[(y>1.38)&(x>-.1)&(x<1.1)]=1.5;w[(y>1.90)]=1.5
        return w
    def aligera(k,v,g,n,w=None,quita=0):
        def pesa(v): w=pesos(v);w[(np.abs(v[:,0])>2.02)&(v[:,1]>.6)&(v[:,1]<.90)]*=3.5 if k=='far' else 1;return w
        v,g=compacta(v,g)
        if quita: l=comp(v,g);ar=np.linalg.norm(np.cross(v[g[:,1]]-v[g[:,0]],v[g[:,2]]-v[g[:,0]]),axis=1)/2;s=np.bincount(l,ar);g=g[s[l]>quita];v,g=compacta(v,g)
        w=pesa(v) if w is None else np.full(len(v),float(w))
        with tempfile.TemporaryDirectory() as t:
            with open(t+'/a','wb') as f: f.write(struct.pack('<ii',len(v),len(g)));f.write(v.astype('<f8').tobytes());f.write(w.astype('<f8').tobytes());f.write(g.astype('<i4').tobytes())
            r=subprocess.run([AL,t+'/a',t+'/b',str(n)],capture_output=True,text=True,check=True).stdout;b=open(t+'/b','rb').read()
        a,m=struct.unpack('<ii',b[:8]);print(k,r.strip(),flush=True);return k,np.frombuffer(b,'<f8',a*3,8).reshape(-1,3),np.frombuffer(b,'<i4',m*3,8+a*24).reshape(-1,3)
    Q=CUANTOS;J=[('body',V,G[(pz==0)&ve],Q['body'],None,.0006),('doorR',V,G[pz==1],Q['door'],1),('doorL',V,G[pz==2],Q['door'],1),('far',V,G[vl&((C[:,1]>.55)|(az>.7))],Q['far'],None,.006)]
    with ThreadPoolExecutor(4) as e: res=list(e.map(lambda j:aligera(*j),J))
    o={}
    for k,v,g in res: o[k+'V']=v;o[k+'F']=g;print(k,len(g),v.min(0).round(3),v.max(0).round(3))
    np.savez(OUT,LIN=LIN,XR=np.array((XF,XT)),**o)
