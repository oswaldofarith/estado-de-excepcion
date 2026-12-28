# partes.json + meta.json + texturas para 3-empaca.mjs
from partes import *;import json,os
from arma import malla
D=np.load('w1/atlas.npz');S_='w1/sale';os.makedirs(S_,exist_ok=True)
def pt(T,N): return dict(P=T.reshape(-1,3),N=N.reshape(-1,3),U=np.zeros((len(T)*3,2)),F=np.arange(len(T)*3).reshape(-1,3))
def une(q):
    k=np.c_[np.round(q['P']*1e5),np.round(q['N']*200)];_,i,v=np.unique(k,axis=0,return_index=True,return_inverse=True);return dict(P=q['P'][i],N=q['N'][i],U=q['U'][i],F=v.ravel()[q['F']])
pa={n:dict(P=D[n+'_P'],N=D[n+'_N'],U=D[n+'_U'],F=D[n+'_F']) for n in('body','fork','bar','wheel','far')}
# vidrio: parabrisas por anillos y ventana de atrás
o=contorno(.0,6);n=len(o);ce=o.mean(0);P_=[];F_=[]
for s in(1,.66,.33): 
    q=ce+(o-ce)*s;P_+=list(np.c_[xv(q[:,0],q[:,1])-.008,q[:,1],q[:,0]])
P_.append([float(xv([ce[0]],[ce[1]])[0])-.008,ce[1],ce[0]])
for r in range(2):
    for k in range(n): a_,b,c_,d=r*n+k,r*n+(k+1)%n,(r+1)*n+(k+1)%n,(r+1)*n+k;F_+=[[a_,b,c_],[a_,c_,d]]
F_+=[[2*n+k,2*n+(k+1)%n,3*n] for k in range(n)]
z_=[];hz,y0,y1=.262,1.062,1.328
for sy,sz in((0,1),(1,1),(1,-1),(0,-1)):
    for t in((0,.5,1) if sy==0 and sz==1 or sy==1 and sz==-1 else (1,.5,0)): a_=t*np.pi/2;rr=.06;z_.append((sz*(hz-rr+rr*np.cos(a_)),(y1-rr+rr*np.sin(a_)) if sy else (y0+rr-rr*np.sin(a_))))
z_=np.array(z_);z_=z_[np.argsort(np.arctan2(z_[:,1]-1.195,z_[:,0]))];b0=len(P_);P_+=[[-1.262-(1.195-y)*.09,y,zz] for zz,y in z_];F_+=[[b0,b0+k,b0+k+1] for k in range(1,len(z_)-1)]
F_=np.array(F_);P_=np.array(P_);fn=np.cross(P_[F_[:,1]]-P_[F_[:,0]],P_[F_[:,2]]-P_[F_[:,0]]);sg=np.where(P_[F_[:,0],0]>0,1,-1);k=fn[:,0]*sg<0;F_[k]=F_[k][:,::-1];pa['glass']=une(pt(*malla(P_,F_)))
def disco(c_,no,r,n=12,ry=None):
    no=np.array(no,float);no/=np.linalg.norm(no);a_=np.cross((0,1,0),no);a_/=np.linalg.norm(a_);b=np.cross(no,a_);q=[np.array(c_)+np.cos(t)*a_*r+np.sin(t)*b*(ry or r) for t in np.arange(n)*2*np.pi/n];F=[[0,k,k+1] for k in range(1,n-1)];return malla(q,F)
# dónde está el lente en la malla
def frente(z0,y0,r,s):
    q=(abs(C3[:,2]-z0)<r)&(abs(C3[:,1]-y0)<r)&(s*nm[:,0]>.3)&(s*C3[:,0]>.8);return C3[q,0].max() if s>0 else C3[q,0].min()
xs=[frente(.334,.791,.03,1),frente(-.325,.791,.03,1)];xt=[frente(.461,.69,.04,-1),frente(-.459,.69,.04,-1)];print('faros x',xs,'colas x',xt)
J=lambda l:(np.concatenate([q[0] for q in l]),np.concatenate([q[1] for q in l]))
pa['head']=pt(*J([disco((xs[0]+.004,.791,.334),(1,0,.25),.026),disco((xs[1]+.004,.791,-.325),(1,0,-.25),.026)]))
pa['tail']=pt(*J([disco((xt[0]-.004,.742,.461),(-1,0,0),.03,8,.016),disco((xt[1]-.004,.742,-.459),(-1,0,0),.03,8,.016)]))
json.dump({k:{q:(np.round(v.astype(float),6).tolist() if q!='F' else v.tolist()) for q,v in d.items()} for k,d in pa.items()},open(S_+'/partes.json','w'))
allp=np.r_[pa['body']['P'],pa['fork']['P']];mn,mx=allp.min(0),allp.max(0);print('caja',mn.round(3),mx.round(3))
json.dump(dict(L=round(float(mx[0]-mn[0]),3),W=1.38,H=round(float(mx[1]),3),tex=True,wheel=dict(r=.217,pos=[[1.159,.217,0],[1.159,.217,0],[-.926,.217,.612],[-.926,.217,-.612]]),eje=[1.159,.217,0],manubrio=dict(base=[.66,.60,0],eje=[-.2796,.9601,0],manos=[[.503,1.013,.27],[.503,1.013,-.27]])),open(S_+'/meta.json','w'))
Image.open('w1/color.png').save(S_+'/mototaxi.webp',quality=78,method=6);Image.open('w1/mascara.png').save(S_+'/mototaxi-m.webp',quality=55,method=6)
