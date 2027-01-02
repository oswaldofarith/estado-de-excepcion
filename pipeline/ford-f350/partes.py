# 1) Separa la F-350 de Tripo en piezas (cuerpo, puertas y la versión de lejos) y la aligera. Las ruedas salen aparte, hechas al torno.
# uso: W=<carpeta de trabajo> PYTHONPATH=pipeline/f600-chiva python3 partes.py <programa aligera> <salida.npz>
import sys,subprocess,tempfile,struct,numpy as np
import base
from base import XF,XT,RY
from concurrent.futures import ThreadPoolExecutor
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
# contorno de la puerta de adelante, siguiendo la junta (en puntos de la vista limpia, a 282 por metro). La de atrás no se abre: va en el cuerpo
PUERTA=[(604,258),(592,280),(584,308),(581,340),(581,362),(583,400),(586,420),(594,455),(604,491),(925,489),(924,400),(923,300),(920,262),(906,118),(724,120),(716,126),(660,189)]
LIN=np.array([((1024-a)/282,1.05+(380-b)/282) for a,b in PUERTA])
CUANTOS=dict(body=13500,door=900,far=2100)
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
def rellena(V,N,eje,caja,lados,sg,nombre):  # lo que Tripo infló donde van piezas hechas a mano (la base del espejo, la manija): se sigue el perfil de los lados
    o=2 if eje==0 else 0;(u0,u1),(y0,y1),(fa,fb),hondo=caja;u=V[:,o];y=V[:,1];w=V[:,eje]*sg;f=(N[:,eje]*sg>-.2)&(w>hondo);P=[]
    for c in lados: m=f&(np.abs(u-c)<.03)&(y>y0-.05)&(y<y1+.05);yy=np.linspace(y0-.03,y1+.03,40);q=np.array([np.quantile(w[m&(np.abs(y-t)<.012)],.9) if (m&(np.abs(y-t)<.012)).any() else np.nan for t in yy]);ok=~np.isnan(q);P.append(np.interp(y,yy[ok],q[ok]))
    t=np.clip((u-lados[0])/(lados[1]-lados[0]),0,1);obj=P[0]*(1-t)+P[1]*t;m=f&(u>u0)&(u<u1)&(y>y0)&(y<y1)&(w>obj-fa);b=np.clip(np.minimum.reduce([u-u0,u1-u,y-y0,y1-y])/.012,0,1);d=(w-obj)*b;V[m,eje]-=(d*sg)[m];print(nombre,m.sum(),'bajó',np.quantile(d[m],(.05,.5,.95)).round(4))
if __name__=='__main__':
    AL,OUT=sys.argv[1:3];P,N,UV,F,c=base.carga()
    _,u,inv=np.unique(np.round(P*4e5).astype(np.int64),axis=0,return_index=True,return_inverse=True);V=P[u];NV=N[u];G=inv.ravel()[F];G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]
    X_=lambda p:(1024-p)/282;Y_=lambda p:1.05+(380-p)/282
    for s in(1,-1): rellena(V,NV,2,((X_(768),X_(666)),(Y_(376),Y_(258)),(.03,0),.75),(X_(772),X_(662)),s,'base del espejo')
    rellena(V,NV,0,((-.32,.32),(.94,1.42),(.03,0),3.0),(-.37,.37),-1,'compuerta')
    C=V[G].mean(1);az=np.abs(C[:,2]);rue=np.zeros(len(G),bool)
    for x in(XF,XT): rue|=(np.hypot(C[:,0]-x,C[:,1]-RY)<RY*1.03)&(az>.735)
    from scipy.spatial import cKDTree;from ras import dibuja
    def visto(vistas,lado=1500): return np.unique(np.concatenate([dibuja(V,np.zeros(V.shape),np.zeros((len(V),2)),G,np.zeros((2,2,3)),y,p,lado,int(lado*.62),lado/7,(0,1,0),ss=1,cuales=True) for y,p in vistas]))
    def cerca(ids,r): return cKDTree(C[ids]).query(C,distance_upper_bound=r,workers=-1)[0]<r
    vv=[(y,p) for p in(0,22,48,72) for y in range(0,360,30)];vl=cerca(visto(vv,1100),.03);ve=cerca(visto(vv+[(y,-22) for y in range(0,360,45)],2600),.03);print('se ve',ve.mean().round(3),vl.mean().round(3))
    ORI=np.stack([ve,vl],1)[~rue];V0,G0=V,G[~rue];C=V0[G0].mean(1);L=dist(V0[:,:2],LIN);es=(np.abs(C[:,2])>.62)&(C[:,1]>.55)&(L[G0]>-.2).all(1);V,G,pz,_=corta(V0,G0,L,np.zeros(len(G0),int),es);print('puertas',(pz==1).sum(),(pz==2).sum())
    cen=cKDTree(V0[G0].mean(1));ii=cen.query(V[G].mean(1),workers=-1)[1];ve,vl=ORI[ii].T;C=V[G].mean(1);az=np.abs(C[:,2])
    def pesos(v):
        w=np.ones(len(v));a=np.abs(v[:,2]);x,y=v[:,0],v[:,1]
        w[(y<.60)&(a<.98)]=.05;w[(y<.72)&(a<.86)&(x<2.5)]=.05
        for X in(XF,XT): w[(np.hypot(x-X,y-RY)<.62)&(a<.90)&(y<1.02)]=.05
        w[(x>2.6)&(y>.85)]=1.5;w[(y>1.44)&(x>-.80)&(x<1.75)]=1.4
        w[(x<-.76)&(x>-3.05)&(a<.84)&(y<1.47)&(y>.7)]=.30                                          # el balde por dentro
        w[(x>2.90)&(y>1.0)&(a<.66)&(y<1.24)]=.15                                                    # la parrilla: delante va la hecha a mano
        return w
    def aligera(k,v,g,n,w=None,quita=0):
        v,g=compacta(v,g)
        if quita: l=comp(v,g);ar=np.linalg.norm(np.cross(v[g[:,1]]-v[g[:,0]],v[g[:,2]]-v[g[:,0]]),axis=1)/2;s=np.bincount(l,ar);g=g[s[l]>quita];v,g=compacta(v,g)
        w=pesos(v) if w is None else np.full(len(v),float(w))
        with tempfile.TemporaryDirectory() as t:
            with open(t+'/a','wb') as f: f.write(struct.pack('<ii',len(v),len(g)));f.write(v.astype('<f8').tobytes());f.write(w.astype('<f8').tobytes());f.write(g.astype('<i4').tobytes())
            r=subprocess.run([AL,t+'/a',t+'/b',str(n)],capture_output=True,text=True,check=True).stdout;b=open(t+'/b','rb').read()
        a,m=struct.unpack('<ii',b[:8]);print(k,r.strip(),flush=True);return k,np.frombuffer(b,'<f8',a*3,8).reshape(-1,3),np.frombuffer(b,'<i4',m*3,8+a*24).reshape(-1,3)
    Q=CUANTOS;J=[('body',V,G[(pz==0)&ve],Q['body'],None,.0006),('doorR',V,G[pz==1],Q['door'],1),('doorL',V,G[pz==2],Q['door'],1),('far',V,G[vl&((C[:,1]>.56)|(az>.86))],Q['far'],None,.006)]
    with ThreadPoolExecutor(4) as e: res=list(e.map(lambda j:aligera(*j),J))
    o={}
    for k,v,g in res: o[k+'V']=v;o[k+'F']=g;print(k,len(g),v.min(0).round(3),v.max(0).round(3))
    np.savez(OUT,LIN=LIN,XR=np.array((XF,XT)),**o)
