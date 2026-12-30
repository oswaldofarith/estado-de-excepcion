# 1) Separa lo que hizo Tripo en piezas (cabina con chasis, las dos puertas, una rueda de adelante y la doble de atrás) y lo aligera.
# uso: W=<carpeta de trabajo> python3 partes.py <f600|chiva> <programa aligera> <salida.npz>
import sys,subprocess,tempfile,struct,numpy as np
import base
from concurrent.futures import ThreadPoolExecutor
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
# contorno de la puerta visto de costado (sigue la junta), y de dónde a dónde va cada rueda a lo ancho
LIN=dict(f600=[(.405,.81),(.407,1.2),(.407,1.50),(.41,1.70),(.435,1.75),(.465,1.90),(.495,2.10),(.52,2.22),(.555,2.285),(.62,2.32),(.75,2.33),(1.0,2.332),(1.26,2.328),(1.30,2.27),(1.38,2.13),(1.47,1.97),(1.545,1.84),(1.59,1.74),(1.622,1.63),(1.638,1.50),(1.643,1.35),(1.638,1.0),(1.628,.81)],
 chiva=[(1.30,.655),(1.287,.9),(1.284,1.2),(1.293,1.4),(1.303,1.55),(1.315,1.75),(1.33,1.92),(1.345,2.00),(1.38,2.07),(1.44,2.10),(1.56,2.112),(1.80,2.112),(1.955,2.10),(1.985,2.02),(2.03,1.88),(2.08,1.76),(2.13,1.61),(2.17,1.52),(2.183,1.42),(2.187,1.2),(2.187,.9),(2.175,.655)])
ZR=dict(f600=((.80,1.13),(.62,1.20)),chiva=((.82,1.17),(.62,1.21)));RY=dict(f600=.516,chiva=.473)
CUANTOS=dict(f600=dict(body=11500,door=900,wheel=1100,wheelR=1300,far=2300),chiva=dict(body=9500,door=800,wheel=1100,wheelR=1300,far=2300))
def dist(p,L):  # distancia con signo a un contorno (adentro > 0)
    L=np.array(L);d=np.full(len(p),9.);ins=np.zeros(len(p),bool);n=len(L)
    for i in range(n):
        a,b=L[i],L[(i+1)%n];e=b-a;t=np.clip(((p-a)@e)/(e@e),0,1);d=np.minimum(d,np.hypot(*(p-a-t[:,None]*e).T));ins^=((a[1]>p[:,1])!=(b[1]>p[:,1]))&(p[:,0]<e[0]*(p[:,1]-a[1])/(e[1]+1e-15)+a[0])
    return np.where(ins,d,-d)
if __name__=='__main__':
    cual,AL,OUT=sys.argv[1:4];P,N,UV,F,c=base.carga(cual);R=c['r'];ry=RY[cual];XR=(c['XF'],c['XT'])
    _,u,inv=np.unique(np.round(P*4e5).astype(np.int64),axis=0,return_index=True,return_inverse=True);V=P[u];G=inv.ravel()[F]
    G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]
    for _ in range(3):  # los pocos triángulos que vienen al revés
        e=G.astype(np.int64)*len(V)+G[:,[1,2,0]];r=G[:,[1,2,0]].astype(np.int64)*len(V)+G;u_,n_=np.unique(e,return_counts=True)
        ig=n_[np.searchsorted(u_,e)]>1;bien=u_[np.searchsorted(u_,r).clip(0,len(u_)-1)]==r;m=((ig&~bien).sum(1)>=2)|((ig&~bien).sum(1)>=1)&(bien.sum(1)==0);G[m]=G[m][:,::-1]
    def comp(v,g): e=np.concatenate([g[:,:2],g[:,1:]]);return connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(v),)*2),False)[1][g[:,0]]
    def compacta(v,g): q,i=np.unique(g,return_inverse=True);return v[q],i.reshape(-1,3)
    C=V[G].mean(1);az=np.abs(C[:,2]);kx=1.
    # en el modelo la rueda es un óvalo (la lámina no es pareja): ex es cuánto mide de largo por cada metro de alto
    rx=[ry*((c['XF']-c['cab'][1])/(c['xf']-c['cab'][0]) if i==0 and c['cab'] else (c['cab'][1]-c['XT'])/(c['cab'][0]-c['xt']) if c['cab'] else (c['XF']-c['XT'])/(c['xf']-c['xt']))/c['sy'] for i in(0,1)]
    rue=np.zeros(len(G),int)
    for i in(0,1): z0,z1=ZR[cual][i];m=(np.hypot((C[:,0]-XR[i])/rx[i],(C[:,1]-ry)/ry)<1.03)&(az>z0)&(az<z1);rue[m]=1+i*2+(C[m,2]<0)
    # el chasis de atrás, los guardafangos y lo de abajo de la chiva quedan; la llanta de repuesto acostada no
    L=dist(V[:,:2],LIN[cual]);L[np.abs(L)<1e-5]=1e-5;es=(rue==0)&(az>.55)&(C[:,1]>.6)&(L[G]>-.3).all(1)
    pz=np.zeros(len(G),int);gi=np.nonzero(es)[0];sg=(L[G[gi]]>0).sum(1);lado=1+(C[gi,2]<0);pz[gi[sg==3]]=lado[sg==3];cr=gi[(sg>0)&(sg<3)];nV=[];nG=[];nP=[];memo={};b0=len(V)
    def punto(a,b):
        k=(min(a,b),max(a,b))
        if k not in memo: t=L[k[0]]/(L[k[0]]-L[k[1]]);memo[k]=b0+len(nV);nV.append(V[k[0]]+(V[k[1]]-V[k[0]])*t)
        return memo[k]
    for f in cr:
        t=list(G[f]);s=[L[i]>0 for i in t];k=next(i for i in range(3) if s[i]!=s[(i+1)%3] and s[i]!=s[(i+2)%3]);a,b,d=t[k],t[(k+1)%3],t[(k+2)%3];p,q=punto(a,b),punto(a,d);l=1+(C[f,2]<0)
        nG+=[(a,p,q),(p,b,d),(p,d,q)];nP+=[l if s[k] else 0]+[0 if s[k] else l]*2
    q=np.ones(len(G),bool);q[cr]=0;V=np.concatenate([V,np.array(nV)]);G=np.concatenate([G[q],np.array(nG)]);pz=np.concatenate([pz[q],nP]);rue=np.concatenate([rue[q],np.zeros(len(nG),int)])
    C=V[G].mean(1);az=np.abs(C[:,2]);l=comp(V,G);ex=np.array([np.minimum.reduceat(x[np.argsort(l,kind='stable')],np.r_[0,np.cumsum(np.bincount(l))[:-1]]) for x in(C[:,0],-C[:,0],C[:,1],-C[:,1],-az)])
    rep=np.zeros(len(G),bool)
    if cual=='chiva':  # la de repuesto: un disco acostado entre los largueros
        rep=(rue==0)&(np.hypot(C[:,0]-c['XT'],C[:,2])<.52)&(C[:,1]>.45)&(C[:,1]<.80)&(np.hypot(C[:,0]-c['XT'],C[:,2])>.13)&(az<.40);print('repuesto',rep.sum())
    def pesos(v,lejos=False):
        w=np.ones(len(v));a=np.abs(v[:,2]);x,y=v[:,0],v[:,1];cab=.30 if cual=='f600' else 1.02
        w[(x<cab)]=.25;w[(y<.62)&(a<.85)]=.04
        w[(np.hypot(x-XR[0],y-R)<.72)&(a<.95)&(y<1.15)]=.05
        t=x>XR[0]+.75;w[t&(y>.55)]=2.2;w[t&(y>.85)&(y<1.45)]=3 if not lejos else 1.5
        w[(y>1.55)&(x>cab)&(x<XR[0]+.1)]=1.5
        if cual=='chiva': w[(y>2.1)&(x<2.0)]=.6;w[(x<1.15)&(x>1.0)]=.1  # queda debajo del letrero y contra la pista
        return w
    def aligera(k,g,n,w=None,quita=0,lejos=False):
        v,g=compacta(V,g)
        if quita: l=comp(v,g);ar=np.linalg.norm(np.cross(v[g[:,1]]-v[g[:,0]],v[g[:,2]]-v[g[:,0]]),axis=1)/2;s=np.bincount(l,ar);g=g[s[l]>quita];v,g=compacta(v,g)
        w=pesos(v,lejos) if w is None else np.full(len(v),float(w))
        with tempfile.TemporaryDirectory() as t:
            with open(t+'/a','wb') as f: f.write(struct.pack('<ii',len(v),len(g)));f.write(v.astype('<f8').tobytes());f.write(w.astype('<f8').tobytes());f.write(g.astype('<i4').tobytes())
            r=subprocess.run([AL,t+'/a',t+'/b',str(n)],capture_output=True,text=True,check=True).stdout;b=open(t+'/b','rb').read()
        a,m=struct.unpack('<ii',b[:8]);print(k,r.strip(),flush=True);return k,np.frombuffer(b,'<f8',a*3,8).reshape(-1,3),np.frombuffer(b,'<i4',m*3,8+a*24).reshape(-1,3)
    Q=CUANTOS[cual];J=[('body',G[(rue==0)&(pz==0)&~rep],Q['body'],None,.0008),('doorR',G[pz==1],Q['door'],1),('doorL',G[pz==2],Q['door'],1),('wheel',G[rue==1],Q['wheel'],1,.002),('wheelR',G[rue==3],Q['wheelR'],1,.002),('far',G[(rue==0)&~rep&((cual=='f600')|(V[G].mean(1)[:,0]>.9))],Q['far'],None,.012,True)]
    with ThreadPoolExecutor(4) as e: res=list(e.map(lambda j:aligera(*j),J))
    o={}
    for k,v,g in res: o[k+'V']=v;o[k+'F']=g;print(k,len(g),v.min(0).round(3),v.max(0).round(3))
    np.savez(OUT,XR=np.array(XR),rx=np.array(rx),ry=ry,LIN=np.array(LIN[cual]),**o)
