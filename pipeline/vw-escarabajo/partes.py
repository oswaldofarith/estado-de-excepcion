# 1) Separa el modelo en piezas (carrocería, puertas y una rueda) y las aligera.
# uso: W=<dir con m.npz> python3 partes.py <programa aligera> <salida.npz>
import sys,subprocess,tempfile,os,struct,numpy as np
from base import P,F,piel
from medidas import LIN,CAPO,CAPO_Y,MOTOR,XR,RR,CZ,dist
from scipy.ndimage import gaussian_filter1d,median_filter
from concurrent.futures import ThreadPoolExecutor
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
AL,OUT=sys.argv[1:3]
_,u,inv=np.unique(np.round(P*5e5).astype(np.int64),axis=0,return_index=True,return_inverse=True);V=P[u];G=inv.ravel()[F]
G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]
# lo que se alisa: el nombre de la tapa del motor (venía en relieve y chueco; se escribe en el dibujo), los restos de los dos espejos (el del chofer
# se hace a mano en atlas.py) y la tira del capó, que venía mordida y va en el dibujo
def alisa(que,m,a,b,al,u0,u1,w0,w1,tol,orla=.012,saca=None):  # m: zona; a, b: ejes de la zona; al: eje que se corrige; rectángulo que se alisa
    s=np.sign(V[m][:,al].mean());u,w,h=V[:,a],V[:,b],V[:,al];f=lambda q:np.c_[np.ones(len(q)),q[:,a],q[:,b],q[:,a]**2,q[:,b]**2,q[:,a]*q[:,b],q[:,a]**3,q[:,b]**3,q[:,a]**2*q[:,b],q[:,a]*q[:,b]**2,q[:,b]**4,q[:,a]**4]
    c0,c1=(u0+u1)/2,(w0+w1)/2;esc=V.copy();esc[:,a]-=c0;esc[:,b]-=c1;k=m&~(saca if saca is not None else np.zeros(len(V),bool))
    for _ in range(8): x=np.linalg.lstsq(f(esc[k]),h[k],rcond=None)[0];r=h-f(esc)@x;k=k&(np.abs(r)<max(tol/8,2.5*np.median(np.abs(r[k]))))
    b_=m&(np.abs(r)<tol)&(u>u0)&(u<u1)&(w>w0)&(w<w1);q=np.clip(np.minimum(np.minimum(u-u0,u1-u),np.minimum(w-w0,w1-w))/orla,0,1);print(que,b_.sum(),r[b_].min().round(4),r[b_].max().round(4));V[b_,al]-=(r*q)[b_]
Vx,Vy,Vz=V.T
alisa('nombre',(Vx<-1.45)&(Vz>-.36)&(Vz<.0)&(Vy>.76)&(Vy<.955),2,1,0,-.325,-.055,.785,.93,.03,.012)
alisa('nombre, el final',(Vx<-1.45)&(Vz>-.36)&(Vz<.10)&(Vy>.80)&(Vy<.955),2,1,0,-.20,.06,.803,.93,.03,.006)
for s in(1,-1): alisa('espejo %+d'%s,(Vz*s>.50)&(Vx>.545)&(Vx<.71)&(Vy>.79)&(Vy<1.08),0,1,2,.56,.695,.845,1.065,.12,.02,(Vx>.575)&(Vx<.68)&(Vy>.835))
xs=np.arange(.86,1.90,.004);_h=[(piel('arr',xs,np.full(len(xs),z))+piel('arr',xs,np.full(len(xs),-z)))/2 for z in(.045,.08)];_b=(_h[1]-_h[0])/(.08**2-.045**2);_g=lambda q:gaussian_filter1d(median_filter(q,9),4);_a,_b=_g(_h[0]-_b*.045**2),_g(_b)
m=(np.abs(V[:,2])<.045)&(V[:,0]>.87)&(V[:,0]<1.875)&(V[:,1]>.635);t=np.interp(V[m,0],xs,_a)+np.interp(V[m,0],xs,_b)*V[m,2]**2;r=V[m,1]-t;k=np.clip((.045-np.abs(V[m,2]))/.008,0,1)*np.clip((V[m,1]-.635)/.02,0,1)*(np.abs(r)<.06);V[m,1]-=r*k;print('tira',m.sum(),r.min().round(3),r.max().round(3))
# Tripo deja unos pocos triángulos al revés: en el juego serían agujeros. Se reconocen porque recorren el borde en el mismo sentido que sus vecinos
for _ in range(3):
    e=(G[:,[0,1,2]].astype(np.int64)*len(V)+G[:,[1,2,0]]);r=G[:,[1,2,0]].astype(np.int64)*len(V)+G[:,[0,1,2]];u_,n_=np.unique(e,return_counts=True)
    ig=n_[np.searchsorted(u_,e)]>1;bien=u_[np.searchsorted(u_,r).clip(0,len(u_)-1)]==r;m=((ig&~bien).sum(1)>=2)|((ig&~bien).sum(1)>=1)&(bien.sum(1)==0);print('al revés',m.sum());G[m]=G[m][:,::-1]
def comp(v,g): e=np.concatenate([g[:,:2],g[:,1:]]);return connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(v),)*2),False)[1][g[:,0]]
def compacta(v,g): q,i=np.unique(g,return_inverse=True);return v[q],i.reshape(-1,3)
C=V[G].mean(1);az=np.abs(C[:,2]);FN=np.cross(V[G[:,1]]-V[G[:,0]],V[G[:,2]]-V[G[:,0]]);FN/=np.linalg.norm(FN,axis=1,keepdims=True)+1e-15;ns=FN[:,2]*np.sign(C[:,2])
rue=np.zeros(len(G),int)
for i,(x,y) in enumerate(XR): m=(np.hypot(C[:,0]-x,C[:,1]-y)<RR+.012)&(az>.535)&(az<.735);rue[m]=1+i*2+(C[m,2]<0)
ra=np.min([np.hypot(C[:,0]-x,C[:,1]-y) for x,y in XR],0)
# las ruedas no se usan (atlas.py las hace torneadas, con las medidas de estas): se quitan, junto con lo que tenían por dentro
q=(rue==0)&~((ra<.30)&(az<.60)&(az>.30)&(np.abs(C[:,1]-RR)<.26));G,C,az,ns=G[q],C[q],az[q],ns[q]
pz=np.zeros(len(G),int) # 0 carrocería, 1 puerta der, 2 puerta izq, 3 baúl, 4 motor
def corta(campo,zona,cual):  # parte la malla donde el campo cambia de signo: lo de adentro (> 0) pasa a la pieza que diga cual(centros)
    global V,G,pz
    C=V[G].mean(1);es=(pz==0)&zona(C);vs=np.unique(G[es]);DV=np.full(len(V),-9.);DV[vs]=campo(V[vs]);DV[np.abs(DV)<1e-5]=1e-5
    gi=np.nonzero(es)[0];sg=(DV[G[gi]]>0).sum(1);k_=cual(C[gi]);pz[gi[sg==3]]=k_[sg==3];x=(sg>0)&(sg<3);nV=[];nG=[];nP=[];base=len(V);memo={}
    def punto(a,b):
        k=(min(a,b),max(a,b))
        if k not in memo: t=DV[k[0]]/(DV[k[0]]-DV[k[1]]);memo[k]=base+len(nV);nV.append(V[k[0]]+(V[k[1]]-V[k[0]])*t)
        return memo[k]
    for f,l in zip(gi[x],k_[x]):
        t=list(G[f]);s=[DV[i]>0 for i in t];k=next(i for i in range(3) if s[i]!=s[(i+1)%3] and s[i]!=s[(i+2)%3]);a,b,c=t[k],t[(k+1)%3],t[(k+2)%3];p,q=punto(a,b),punto(a,c)
        nG+=[(a,p,q),(p,b,c),(p,c,q)];nP+=[l if s[k] else 0]+[0 if s[k] else l]*2
    q=np.ones(len(G),bool);q[gi[x]]=0;V=np.concatenate([V,np.array(nV)]);G=np.concatenate([G[q],np.array(nG)]);pz=np.concatenate([pz[q],nP])
corta(lambda v:dist(v[:,:2],LIN),lambda C:(np.abs(C[:,2])>.42)&(C[:,0]>-.36)&(C[:,0]<.75)&(C[:,1]>.27)&(C[:,1]<1.42)&(np.abs(C[:,2])>np.interp(C[:,1],[.9,1.0,1.38],[.56,.50,.42])),lambda c:1+(c[:,2]<0))
corta(lambda v:np.minimum(dist(np.c_[v[:,0],np.abs(v[:,2])],CAPO),v[:,1]-CAPO_Y),lambda C:(C[:,0]>.68)&(C[:,1]>.50)&(np.abs(C[:,2])<.60)&((C[:,1]>piel('arr',C[:,0],C[:,2])-.03)|(C[:,0]>piel('fre',C[:,2],C[:,1])-.03)),  # solo la piel: lo de abajo no se levanta con la tapa
    lambda c:np.full(len(c),3))
corta(lambda v:dist(np.c_[np.abs(v[:,2]),v[:,1]],MOTOR),lambda C:(C[:,0]<-1.40)&(C[:,0]>-1.86)&(np.abs(C[:,2])<.46),lambda c:np.full(len(c),4))
# pedacitos sueltos de la carrocería que quedaron dentro de la puerta se van con ella, si están en la piel
b=np.nonzero(pz==0)[0];l=comp(V,G[b]);n=np.bincount(l);c=V[G[b]].mean(1);D_=dist(c[:,:2],LIN);mal=np.bincount(l,(D_>-.004)&(np.abs(c[:,2])>.55))/np.maximum(n,1);m=(mal[l]>.9)&(n[l]<20000);pz[b[m]]=1+(c[m,2]<0);print('pedacitos a la puerta',m.sum())
def pesos(v):
    w=np.ones(len(v));a=np.abs(v[:,2]);x,y=v[:,0],v[:,1]
    w[(y<.26)&(a<.70)]=.04;w[(y<.45)&(a<.50)&(np.abs(x)<1.7)]=.04                    # bajos
    for X,Y in XR: w[(np.hypot(x-X,y-Y)<.40)&(a<.70)]=.06                            # guardafangos por dentro
    w[(x>1.60)|(x<-1.60)]=1.6;w[(np.abs(x)>1.70)&(y<.60)]=2.0                         # trompa, cola y parachoques
    w[(x>.52)&(x<.76)&(a<.50)&(y>1.03)]=.7                                            # plumas (van también en el dibujo)
    return w
def aligera(k,g,n,w=None,quita=0):
    v,g=compacta(V,g)
    if quita: l=comp(v,g);ar=np.linalg.norm(np.cross(v[g[:,1]]-v[g[:,0]],v[g[:,2]]-v[g[:,0]]),axis=1)/2;s=np.bincount(l,ar);g=g[s[l]>quita];v,g=compacta(v,g)
    w=pesos(v) if w is None else np.full(len(v),float(w))
    with tempfile.TemporaryDirectory() as t:
        with open(t+'/a','wb') as f: f.write(struct.pack('<ii',len(v),len(g)));f.write(v.astype('<f8').tobytes());f.write(w.astype('<f8').tobytes());f.write(g.astype('<i4').tobytes())
        r=subprocess.run([AL,t+'/a',t+'/b',str(n)],capture_output=True,text=True,check=True).stdout;b=open(t+'/b','rb').read()
    a,c=struct.unpack('<ii',b[:8]);print(k,r.strip(),flush=True);return k,np.frombuffer(b,'<f8',a*3,8).reshape(-1,3),np.frombuffer(b,'<i4',c*3,8+a*24).reshape(-1,3)
J=[('body',G[pz==0],int(os.environ.get('TB',12500)),None,.0005),('doorR',G[pz==1],700,1),('doorL',G[pz==2],700,1),('hood',G[pz==3],900,1),('gate',G[pz==4],800,1),('far',G,3700,None,.004)]
with ThreadPoolExecutor(4) as e: res=list(e.map(lambda j:aligera(*j),J))
o={}
for k,v,g in res: o[k+'V']=v;o[k+'F']=g;print(k,len(g),v.min(0).round(3),v.max(0).round(3))
np.savez(OUT,XR=np.array(XR),RR=RR,cz=CZ,LIN=LIN,**o)
