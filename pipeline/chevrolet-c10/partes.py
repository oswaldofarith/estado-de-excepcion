# 1) Separa la C10 de Tripo en piezas (cuerpo, puertas y la versión de lejos) y la aligera. Las ruedas salen aparte, hechas al torno.
# uso: W=<carpeta de trabajo> PYTHONPATH=pipeline/f600-chiva python3 partes.py <programa aligera> <salida.npz>
import sys,subprocess,tempfile,struct,numpy as np
import base
from base import mx,my,XF,XT,RY
from concurrent.futures import ThreadPoolExecutor
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
# contorno de la puerta en puntos de la lámina (vista de costado), siguiendo la junta
PUERTA=[(399,155),(406,135),(428,101),(452,66),(470,42),(480,34),(500,31),(560,30),(610,30),(630,34),(640,46),(647,90),(651,130),(655,155),(655.5,250),(655.5,346),(408,346),(400,309),(395,270),(391,210)]
LIN=np.array([(float(mx(a)),float(my(b))) for a,b in PUERTA])
CUANTOS=dict(body=13600,door=800,far=2400)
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
def alisa(V,x0,x1,y0,z0,z1,g,nombre,tope=.05,y1=9.):  # los botoncitos que Tripo se inventó en el capó y el techo: se aplanan con una superficie suave
    m=(V[:,0]>x0)&(V[:,0]<x1)&(V[:,1]>y0)&(V[:,1]<y1)&(np.abs(V[:,2])>=z0)&(np.abs(V[:,2])<z1);X=V[m,0];Z=np.abs(V[m,2]);A=np.stack([(X-x0)**i*Z**j for i in range(g+1) for j in range(g+1-i)],1);Y=V[m,1];w=np.ones(len(Y),bool)
    for _ in range(8): co=np.linalg.lstsq(A[w],Y[w],rcond=None)[0];r=Y-A@co;w=(r>-.004)&(r<.006)
    b=np.minimum.reduce([(X-x0),(x1-X),(z1-Z)])/.04;b=np.clip(b,0,1);ok=np.abs(r)<tope;V[np.nonzero(m)[0][ok],1]-=(r*b)[ok];print(nombre,m.sum(),'sube/baja',np.quantile(r,(.02,.5,.98)).round(4))
def quita_espejos(V,G):  # fuera los espejitos que Tripo se inventó; el hueco queda debajo de la base del nuevo
    C=V[G].mean(1);a=np.abs(V[:,2]);m=(V[:,0]>.25)&(V[:,0]<.75)&(V[:,1]>.93)&(V[:,1]<1.18);P_=perfil(V,436);Q=perfil(V,542);t=np.clip((base.px(V[:,0])-436)/106,0,1);lim=np.interp(V[:,1],*P_)*(1-t)+np.interp(V[:,1],*Q)*t;f=m&(a>lim+.022);zm=perfil(V,584);f|=(base.px(V[:,0])>588)&(base.px(V[:,0])<654)&(V[:,1]>.97)&(V[:,1]<1.11)&(a>np.interp(V[:,1],*zm)+.010)&(a<1.2);k=f[G].any(1);print('espejos fuera',k.sum())
    g=G[~k];e=np.concatenate([g[:,[0,1]],g[:,[1,2]],g[:,[2,0]]]);h=set(map(tuple,G[k][:,[0,1]].tolist()))|set(map(tuple,G[k][:,[1,2]].tolist()))|set(map(tuple,G[k][:,[2,0]].tolist()));ee=set(map(tuple,e.tolist()));sig={b:a for a,b in h if (b,a) in ee};N_=[];nv=[]
    while sig:
        a0=next(iter(sig));L=[a0];x=sig.pop(a0)
        while x!=a0 and x in sig: L.append(x);x=sig.pop(x)
        if len(L)<3: continue
        c=len(V)+len(nv);nv.append(V[L].mean(0));N_+=[(c,L[i],L[(i+1)%len(L)]) for i in range(len(L))]
    N_=np.array(N_);b=np.cross(np.concatenate([V,nv])[N_[:,1]]-np.concatenate([V,nv])[N_[:,0]],np.concatenate([V,nv])[N_[:,2]]-np.concatenate([V,nv])[N_[:,0]]);print('huecos',len(nv),'hacia afuera',(b[:,2]*np.array(nv)[N_[:,0]-len(V)][:,2]>0).mean());return np.concatenate([V,nv]),np.concatenate([g,N_])
def perfil(V,x,an=.012):  # cuánto sale la lata, por altura, en un corte a lo ancho
    X=float(mx(x));m=(np.abs(V[:,0]-X)<an)&(np.abs(V[:,2])>.72)&(V[:,1]>.5);y=V[m,1];z=np.abs(V[m,2]);ys=np.linspace(.6,1.3,141);q=np.array([np.median(z[(np.abs(y-t)<.006)&(z>z[np.abs(y-t)<.006].max()-.02)]) if (np.abs(y-t)<.006).any() else np.nan for t in ys]);k=~np.isnan(q);return ys[k],q[k]
def tapa(V,G,R,a,b):  # un pedazo de lata liso, un milímetro por dentro, para los huecos que deja lo que se quitó
    A=perfil(V,a);B=perfil(V,b);x0,x1,y1,y0=R;xs=np.linspace(x0,x1,7);ys=np.linspace(my(y1),my(y0),8);nv=[];ng=[]
    for g in(1,-1):
        o=len(V)+len(nv)
        for y in ys:
            for x in xs: t=min(max((x-a)/max(b-a,1),0),1);nv.append((float(mx(x)),y,g*(np.interp(y,*A)*(1-t)+np.interp(y,*B)*t-.0012)))
        for i in range(7):
            for j in range(6): p=o+i*7+j;q=[(p,p+1,p+8),(p,p+8,p+7)];ng+=[t[::-1] for t in q] if g>0 else q
    return np.concatenate([V,nv]),np.concatenate([G,ng])
def plancha(V,x0,x1,y0,y1,nombre,solo=None):  # la lata entre dos cortes buenos: borra los parches y bultos que quedaron donde iban la manija, el espejo y las letras
    A=perfil(V,x0 if solo is None else solo);B=perfil(V,x1);m=(V[:,1]>y0)&(V[:,1]<y1)&(np.abs(V[:,2])>.78)&(V[:,0]>mx(x1))&(V[:,0]<mx(x0));p=base.px(V[m,0]);t=np.clip((p-x0)/(x1-x0),0,1);y=V[m,1];za=np.interp(y,*A);z=za if solo is not None else za*(1-t)+np.interp(y,*B)*t
    b=np.clip(np.minimum.reduce([p-x0,x1-p,(y-y0)/.0041,(y1-y)/.0041])/4,0,1);a=np.abs(V[m,2]);ok=np.abs(a-z)<.06;d=np.where(ok,(z-a)*b,0);V[np.nonzero(m)[0],2]+=d*np.sign(V[m,2]);print(nombre,m.sum(),'mueve',np.quantile(np.abs(d),(.5,.95,1)).round(4))
if __name__=='__main__':
    AL,OUT=sys.argv[1:3];P,N,UV,F,c=base.carga()
    _,u,inv=np.unique(np.round(P*4e5).astype(np.int64),axis=0,return_index=True,return_inverse=True);V=P[u];G=inv.ravel()[F];G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2])]
    V,G=quita_espejos(V,G);q=V[G].mean(1);lx=base.px(q[:,0]);a=np.abs(q[:,2]);G=G[~((lx<57)&(a<.955)&(q[:,1]<.931)&(q[:,1]>.50)|(lx<104)&(a<.93)&(q[:,1]<.915)|(q[:,1]<.30)&(a<.84)|(q[:,1]<.50)&(a<.56)|(lx<64)&(q[:,1]<.53)|(lx>1176.5)&(q[:,1]<.527)|(lx>1150)&(a<.9)&(q[:,1]<.52)|(lx>592)&(lx<651)&(a>.84)&(q[:,1]>my(187))&(q[:,1]<my(157)))]  # la parrilla y las defensas van a mano
    plancha(V,586,654,my(186),my(157),'manija',solo=584);plancha(V,437,542,.875,1.135,'puerta');plancha(V,306,389,.875,1.075,'guardafango')
    V,G=tapa(V,G,(587,654,195,150),584,584);T_=(440,542,207,152);V,G=tapa(V,G,T_,436,545)
    alisa(V,-.20,.62,1.60,0,.50,4,'techo',.03);alisa(V,.96,2.15,.95,.07,.50,4,'capó',.02)
    for z0,z1 in((.80,.96),): alisa(V,-2.16,-.33,1.085,z0,z1,2,'riel',.03)
    alisa(V,-2.30,-2.17,1.085,0,.88,2,'compuerta',.03);alisa(V,-2.16,-.30,.35,0,.58,1,'piso',.02,.75)
    C=V[G].mean(1);az=np.abs(C[:,2]);rue=np.zeros(len(G),bool)
    for x in(XF,XT): rue|=(np.hypot(C[:,0]-x,C[:,1]-RY)<RY*1.045)&(az>.60)&(az<.985)
    from scipy.spatial import cKDTree;from ras import dibuja
    def visto(vistas,lado=1500): return np.unique(np.concatenate([dibuja(V,np.zeros(V.shape),np.zeros((len(V),2)),G,np.zeros((2,2,3)),y,p,lado,int(lado*.62),lado/5.3,(0,.85,0),ss=1,cuales=True) for y,p in vistas]))
    def cerca(ids,r): return cKDTree(C[ids]).query(C,distance_upper_bound=r,workers=-1)[0]<r
    vv=[(y,p) for p in(0,22,48,72) for y in range(0,360,30)];vl=cerca(visto(vv,1100),.02);ve=cerca(visto(vv+[(y,-22) for y in range(0,360,45)],2200),.03);print('se ve',ve.mean().round(3),vl.mean().round(3))
    ORI=np.stack([ve,vl],1)[~rue];V0,G0=V,G[~rue];C=V0[G0].mean(1);L=dist(V0[:,:2],LIN);es=(np.abs(C[:,2])>.62)&(C[:,1]>.28)&(L[G0]>-.2).all(1);V,G,pz,_=corta(V0,G0,L,np.zeros(len(G0),int),es);print('puertas',(pz==1).sum(),(pz==2).sum())
    cen=cKDTree(V0[G0].mean(1));ii=cen.query(V[G].mean(1),workers=-1)[1];ve,vl=ORI[ii].T;C=V[G].mean(1);az=np.abs(C[:,2])
    def pesos(v):
        w=np.ones(len(v));a=np.abs(v[:,2]);x,y=v[:,0],v[:,1]
        w[(y<.30)&(a<.90)]=.06;w[(y<.50)&(a<.80)&(x<1.9)]=.05
        for X in(XF,XT): w[(np.hypot(x-X,y-RY)<.56)&(a<.94)&(y<.80)]=.06
        w[(x>2.15)&(y>.26)]=1.3;w[(x<-2.15)&(y>.3)]=1.5;w[(x>.75)&(x<1.15)&(y>1.06)&(y<1.22)]=2.2;
        for X in(XF,XT): r=np.hypot((x-X)/.50,(y-RY)/.38);w[(a>.94)&(r>.85)&(r<1.25)]=2.
        w[(y>1.14)&(x>-.35)&(x<1.1)]=1.5
        w[(x<-.28)&(x>-2.2)&(a<.82)&(y<1.10)&(y>.52)]=.30                                          # el balde por dentro
        return w
    def aligera(k,v,g,n,w=None,quita=0):
        v,g=compacta(v,g)
        if quita: l=comp(v,g);ar=np.linalg.norm(np.cross(v[g[:,1]]-v[g[:,0]],v[g[:,2]]-v[g[:,0]]),axis=1)/2;s=np.bincount(l,ar);g=g[s[l]>quita];v,g=compacta(v,g)
        w=pesos(v) if w is None else np.full(len(v),float(w))
        with tempfile.TemporaryDirectory() as t:
            with open(t+'/a','wb') as f: f.write(struct.pack('<ii',len(v),len(g)));f.write(v.astype('<f8').tobytes());f.write(w.astype('<f8').tobytes());f.write(g.astype('<i4').tobytes())
            r=subprocess.run([AL,t+'/a',t+'/b',str(n)],capture_output=True,text=True,check=True).stdout;b=open(t+'/b','rb').read()
        a,m=struct.unpack('<ii',b[:8]);print(k,r.strip(),flush=True);return k,np.frombuffer(b,'<f8',a*3,8).reshape(-1,3),np.frombuffer(b,'<i4',m*3,8+a*24).reshape(-1,3)
    Q=CUANTOS;J=[('body',V,G[(pz==0)&ve],Q['body'],None,.0006),('doorR',V,G[pz==1],Q['door'],1),('doorL',V,G[pz==2],Q['door'],1),('far',V,G[vl&((C[:,1]>.30)|(az>.7))],Q['far'],None,.006)]
    with ThreadPoolExecutor(4) as e: res=list(e.map(lambda j:aligera(*j),J))
    o={}
    for k,v,g in res: o[k+'V']=v;o[k+'F']=g;print(k,len(g),v.min(0).round(3),v.max(0).round(3))
    np.savez(OUT,LIN=LIN,XR=np.array((XF,XT)),**o)
