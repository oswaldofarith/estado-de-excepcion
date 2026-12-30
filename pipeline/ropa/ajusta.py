# del modelo de Tripo con ropa al cuerpo del juego: pesos de los 27 huesos y ajuste a la pose de reposo de siempre
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from viejo import *
CFG=dict(
 terno=dict(cab=(1.0539,[-.0112,-.0973,-.0003]),hand=[.010,.956,.335],fing=[.039,.874,.336],fing2=[.056,.83,.331],tip=[.063,.79,.326],thumb=[.047,.924,.301],ttip=[.117,.832,.287]),
 casual=dict(cab=(1.0434,[-.012,-.0768,-.0003]),hand=[.010,.938,.344],fing=[.04,.855,.343],fing2=[.057,.811,.337],tip=[.065,.771,.331],thumb=[.049,.908,.31],ttip=[.12,.815,.295]),
 workout=dict(cab=(1.0396,[-.0262,-.0727,0]),hand=[.006,.938,.341],fing=[.036,.859,.338],fing2=[.053,.816,.331],tip=[.061,.778,.324],thumb=[.044,.91,.306],ttip=[.113,.822,.289]),
 futbol=dict(cab=(1.001,[-.0096,-.004,.0002]),hand=[.022,.944,.335],fing=[.048,.863,.332],fing2=[.064,.82,.325],tip=[.07,.781,.319],thumb=[.059,.914,.301],ttip=[.125,.823,.285]))
def ss(x,a,c): t=np.clip((x-a)/(c-a),0,1); return t*t*(3-2*t)
def corte(M,y):
    P=M['P'];T=P[M['I']]; a=T[:,:,1]-y; out=[]
    for i,j in ((0,1),(1,2),(2,0)):
        c=(a[:,i]*a[:,j])<0; f=a[c,i]/(a[c,i]-a[c,j]); out.append(T[c,i]+(T[c,j]-T[c,i])*f[:,None])
    return np.concatenate(out)
def seg(p,a,c):
    a=np.array(a);c=np.array(c);e=c-a;t=np.clip((p-a)@e/(e@e),0,1);return np.linalg.norm(p-a-t[:,None]*e,axis=1),t
def uni(v): v=np.array(v,float); return v/np.linalg.norm(v)
def rot(a,c):
    a=uni(a);c=uni(c);v=np.cross(a,c);s=np.linalg.norm(v)
    if s<1e-9:return np.eye(3)
    k=v/s;K=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]]);return np.eye(3)+s*K+(1-a@c)*K@K
def ajusta(n):
    M=nuevo(n); c=CFG[n]; P=M['P']; 
    ks=np.round(P*1e5).astype(int); _,first,w=np.unique(ks,axis=0,return_index=True,return_inverse=True); w=w.ravel(); px=P[first]; nw=len(px)
    O=carga(); NAMES=[b[0] for b in O['bones']]; b={k:i for i,k in enumerate(NAMES)}; J1={k[:-1] if k[-1]=='R' else k:np.array(v,float) for k,_,*v in O['bones'] if k[-1]!='L'}
    cen=lambda y:(lambda C:[(C[:,0].min()+C[:,0].max())/2,y,(np.abs(C[:,2]).min()+np.abs(C[:,2]).max())/2])(corte(M,y)[lambda C:np.abs(C[:,2])<.25] if 0 else (lambda C:C[np.abs(C[:,2])<.25])(corte(M,y)))
    J=dict(arm=[-.025,1.475,.21],thigh=[0,.98,.10],shin=[cen(.50)[0]*.5+cen(.56)[0]*.5,.53,.142],foot=[cen(.14)[0]+.008,.10,.18])
    for k in ('hand','fing','fing2','tip','thumb','ttip'): J[k]=c[k]
    # codo: sobre el eje del brazo medido en rebanadas, a la misma proporción de siempre
    GY=np.arange(1.22,.77,-.02); G=[]
    for y in GY:
        C=corte(M,y); z=np.sort(np.abs(C[:,2])); m=(z>.18)&(z<.31); z=z[m]; k=np.argmax(np.diff(z)); G.append((z[k]+z[k+1])/2)
    G=np.array(G);Gp=np.pad(G,2,mode='edge');G=np.median(np.stack([Gp[i:i+len(G)] for i in range(5)]),0)
    def braz(y): C=corte(M,y);C=C[np.abs(C[:,2])>np.interp(-y,-GY,G)]; return np.array([(C[:,0].min()+C[:,0].max())/2,y,(np.abs(C[:,2]).min()+np.abs(C[:,2]).max())/2])
    J['fore']=braz(1.19); 
    print(n,'hueco',G.round(3).tolist()); print(' codo',J['fore'].round(3),'rodilla',np.round(J['shin'],3),'tobillo',np.round(J['foot'],3))
    J={k:np.array(v,float) for k,v in J.items()}
    ch=[J[k] for k in ('arm','fore','hand','fing','fing2','tip')]; cum=np.r_[0,np.cumsum([np.linalg.norm(ch[i+1]-ch[i]) for i in range(5)])]
    BND=[(cum[1],.045),(cum[2],.02),(cum[3],.012),(cum[4],.01)]; ARMB=['arm','fore','hand','fing','fing2']
    x,y,z=px.T; az=np.abs(z); q=np.c_[x,y,az]; R=z>0
    nA=uni([0,.075,.35]); g0=G[0]+.004; pA=np.array([0,1.21,g0])
    gap=np.interp(-y,-GY,G); a=np.zeros(nw); m=(y<1.215)&(y>.74); a[m]=ss(az[m],gap[m]-.01,gap[m]+.01); m=(y>=1.215)&(y<1.62); a[m]=ss((q[m]-pA)@nA,-.015,.03)
    W=np.zeros((nw,27))
    def put(k,v,s=None):
        if s is None: W[:,b[k]]+=v
        else: W[:,b[k+'R']]+=np.where(R,v,0); W[:,b[k+'L']]+=np.where(R,0,v)
    D=[];S=[]
    for i in range(5):
        d,t=seg(q,ch[i],ch[i+1]); D.append(d);S.append(cum[i]+t*(cum[i+1]-cum[i]))
    D=np.array(D);S=np.array(S);k=D.argmin(0);sa=S[k,np.arange(nw)];dm=D.min(0)
    dt,_=seg(q,J['thumb'],J['ttip']); th=ss(dm-dt,-.004,.006)*ss(sa,BND[1][0]-.01,BND[1][0]+.015)
    for i in range(5):
        lo=ss(sa,BND[i-1][0]-BND[i-1][1],BND[i-1][0]+BND[i-1][1]) if i else 1; hi=ss(sa,BND[i][0]-BND[i][1],BND[i][0]+BND[i][1]) if i<4 else 0
        put(ARMB[i],a*np.maximum(0,lo-hi)*(1-th),1)
    put('thumb',a*th,1)
    r=1-a; t=y+.45*np.maximum(0,x-.04); hd=ss(t,1.615,1.675)*(1-ss(az,.13,.17)); nk=(1-hd)*ss(t,1.52,1.60)*(1-ss(az,.10,.16))
    kind=np.where(a>.5,2,np.where(hd>.5,1,3)); put('head',r*hd);put('neck',r*nk);rr=r*(1-hd-nk)
    cl=ss(az,.07,.16)*ss(y,1.40,1.50);put('clav',rr*cl,1);rr=rr*(1-cl)
    cs=ss(y,1.12,1.26);sp=ss(y,1.00,1.10);put('chest',rr*cs);put('spine',rr*(1-cs)*sp);low=rr*(1-cs)*(1-sp)
    lg=np.interp(-y,[-1.05,-.92,-.89,-.80],[0,.55,.8,1]);put('hips',low*(1-lg));l=low*lg
    sw=np.where(y>.855,.087,.012+.04*ss(y,.77,.855));Rr=ss(z,-sw,sw);kn=1-ss(y,J['shin'][1]-.06,J['shin'][1]+.06);an=1-ss(y,.075,.135)
    ft=px[(y<.05)&(z>0)];hx,tx=ft[:,0].min(),ft[:,0].max();sx=(O['sole'][1][0]-O['sole'][0][0])/(tx-hx);xg=O['sole'][0][0]+(x-hx)*sx
    te=np.where(y<.09,ss(xg,J1['toe'][0]-.025,J1['toe'][0]+.02),0)
    for sd,v in (('R',Rr),('L',1-Rr)):
        W[:,b['thigh'+sd]]+=l*v*(1-kn);W[:,b['shin'+sd]]+=l*v*kn*(1-an);W[:,b['foot'+sd]]+=l*v*kn*an*(1-te);W[:,b['toe'+sd]]+=l*v*kn*an*te
    # suavizado sobre la malla, sin mezclar brazo y torso
    from scipy.sparse import coo_matrix
    T=w[M['I']];T=T[(T[:,0]!=T[:,1])&(T[:,1]!=T[:,2])&(T[:,0]!=T[:,2])];e=np.r_[T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]];e=np.unique(np.sort(e,1),axis=0)
    kd=kind[e];ok=(kd[:,0]==kd[:,1])|((px[e[:,0],1]>=1.25)&(kd!=1).all(1));e=e[ok];A=coo_matrix((np.ones(2*len(e)),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(nw,nw)).tocsr();dg=np.asarray(A.sum(1)).ravel()
    for _ in range(10):
        N2=.5*W+.5*(A@W)/np.maximum(dg,1)[:,None]; mv=(dg>0)&(y>=.03); W[mv]=N2[mv]
    W/=W.sum(1,keepdims=True)
    # ajuste: cada hueso lleva su parte a donde el juego la espera
    mir=np.diag([1,1,-1.]); XF={}
    def par(k,A_,p0,p1): XF[k+'R']=(A_,p0,p1);XF[k+'L']=(mir@A_@mir,mir@p0,mir@p1)
    up=np.array([0,.0045,0]);I3=np.eye(3)
    for k in ('hips','spine','chest'):XF[k]=(I3,np.zeros(3),up)
    par('clav',I3,np.zeros(3),up); s,Tt=c['cab'];Tt=np.array(Tt)
    for k in ('head','neck'):XF[k]=(I3/s,Tt,np.zeros(3))
    def largo(d0,d1): # gira y estira a lo largo del hueso
        r=rot(d0,d1);u=uni(d1);f=np.linalg.norm(d1)/np.linalg.norm(d0);return (I3+(f-1)*np.outer(u,u))@r
    par('arm',largo(J['fore']-J['arm'],J1['fore']-J1['arm']),J['arm'],J1['arm']);Af=largo(J['hand']-J['fore'],J1['hand']-J1['fore']);par('fore',Af,J['fore'],J1['fore'])
    Rf=rot(J['fing2']-J['hand'],J1['fing2']-J1['hand']); 
    sh=np.linalg.norm(J1['fing2']-J1['hand'])/np.linalg.norm(J['fing2']-J['hand'])
    Rf=rot(J['hand']-J['fore'],J1['hand']-J1['fore'])
    for k in ('hand','fing','fing2','thumb'):par(k,Rf*sh,J['hand'],J1['hand'])
    par('thigh',largo(J['shin']-J['thigh'],J1['shin']-J1['thigh']),J['thigh'],J1['thigh']);par('shin',largo(J['foot']-J['shin'],J1['foot']-J1['shin']),J['shin'],J1['shin'])
    p0=np.array([hx,0,J['foot'][2]]);p1=np.array([O['sole'][0][0],0,J1['foot'][2]])
    for k in ('foot','toe'):par(k,np.diag([sx,1,1.]),p0,p1)
    Pn=np.zeros_like(P);Nn=np.zeros_like(P);Wv=W[w]
    for k,(A_,p0,p1) in XF.items():
        v=Wv[:,b[k],None];Pn+=v*((P-p0)@A_.T+p1);Nn+=v*(M['N']@np.linalg.inv(A_))
    Nn/=np.linalg.norm(Nn,axis=1,keepdims=True);suelo=Pn[:,1].min();print(' suelo',suelo.round(4),'mano',(J['fing2'].round(3)),'pie escala',sx.round(3),'mano escala',sh.round(3)); Pn[:,1]-=min(0,suelo) if 0 else 0
    return dict(P=Pn,N=Nn,U=M['U'],I=M['I'],W=Wv,w=w,P0=P)
def guarda(d,M):
    import os; os.makedirs(d,exist_ok=True)
    M['P'].astype(np.float32).tofile(d+'/pos.f32');M['N'].astype(np.float32).tofile(d+'/nor.f32');M['U'].astype(np.float32).tofile(d+'/uv.f32');M['I'].astype(np.uint32).tofile(d+'/idx.u32')
if __name__=='__main__':
    from PIL import Image
    for n in sys.argv[1:]:
        M=ajusta(n);d=f'w/{n}/aj';guarda(d,M); np.savez(f'w/{n}/aj.npz',**M); Image.open(f'w/{n}/img0.jpeg').convert('RGB').save(d+'/tex.ppm')
