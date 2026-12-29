# color, máscara y sombra de cada atlas. uso: hornea.py cabezal|remolque -> w/<m>/{color,mascara}.png y lo que exporta.py necesita
from base import *
from arma import ORIG,VIDRIO,TRAV,REJ,LLEJ,cent
import chasis as ch,contenedor as co,corta_ej as ej
from ras import render
from scipy.spatial import cKDTree;from scipy.ndimage import distance_transform_edt,gaussian_filter
from numba import njit,prange
R=2048;lin=lambda v:np.where(v<=.04045,v/12.92,((v+.055)/1.055)**2.4);srgb=lambda v:np.where(v<=.0031308,v*12.92,1.055*np.maximum(v,1e-9)**(1/2.4)-.055)
@njit
def rasa(U,F,P,N,L,R,pos,nor,lab,pz,q0):
    for k in range(len(F)):
        a,b,c=F[k];xa,ya,xb,yb,xc,yc=U[a,0]*R,U[a,1]*R,U[b,0]*R,U[b,1]*R,U[c,0]*R,U[c,1]*R
        ar=(xb-xa)*(yc-ya)-(xc-xa)*(yb-ya)
        if ar==0: continue
        for y in range(max(0,int(min(ya,yb,yc))-1),min(R-1,int(max(ya,yb,yc))+1)+1):
            for x in range(max(0,int(min(xa,xb,xc))-1),min(R-1,int(max(xa,xb,xc))+1)+1):
                px=x+.5;py=y+.5;w0=((xb-px)*(yc-py)-(xc-px)*(yb-py))/ar;w1=((xc-px)*(ya-py)-(xa-px)*(yc-py))/ar;w2=1-w0-w1
                if not (w0>=0 and w1>=0 and w2>=0):
                    if lab[y,x]>=0: continue
                    w0=max(w0,0);w1=max(w1,0);w2=max(w2,0);s=w0+w1+w2;w0/=s;w1/=s;w2/=s
                    dx=w0*xa+w1*xb+w2*xc-px;dy=w0*ya+w1*yb+w2*yc-py
                    if dx*dx+dy*dy>1.0: continue
                for q in range(3): pos[y,x,q]=w0*P[a,q]+w1*P[b,q]+w2*P[c,q];nor[y,x,q]=w0*N[a,q]+w1*N[b,q]+w2*N[c,q]
                lab[y,x]=L[k];pz[y,x]=q0
@njit(parallel=True)
def toma(p,n,IX,T,NF,UT,tex,out,uvo):
    H,W=tex.shape[:2]
    for i in prange(len(p)):
        mj=1e9;bu=0.;bv=0.
        for k in IX[i]:
            d=NF[k,0]*n[i,0]+NF[k,1]*n[i,1]+NF[k,2]*n[i,2];A=T[k,0];e0=T[k,1]-A;e1=T[k,2]-A;v=p[i]-A;d00=(e0*e0).sum();d01=(e0*e1).sum();d11=(e1*e1).sum();d20=(v*e0).sum();d21=(v*e1).sum();den=d00*d11-d01*d01
            if den<1e-20: continue
            b=(d11*d20-d01*d21)/den;c=(d00*d21-d01*d20)/den;b=max(b,0.);c=max(c,0.);s=b+c
            if s>1: b/=s;c/=s
            q=A+b*e0+c*e1-p[i];r=(q*q).sum()**.5+(0 if d>.5 else .02 if d>.1 else .2)
            if r<mj: mj=r;bu=(1-b-c)*UT[k,0,0]+b*UT[k,1,0]+c*UT[k,2,0];bv=(1-b-c)*UT[k,0,1]+b*UT[k,1,1]+c*UT[k,2,1]
        fx=min(max(bu*W-.5,0),W-1.001);fy=min(max(bv*H-.5,0),H-1.001);x=int(fx);y=int(fy);fx-=x;fy-=y
        for q in range(tex.shape[2]): out[i,q]=(tex[y,x,q]*(1-fx)+tex[y,x+1,q]*fx)*(1-fy)+(tex[y+1,x,q]*(1-fx)+tex[y+1,x+1,q]*fx)*fy
def original(m,p,n):
    P,N,F,UV=lee(m);C,A=cent(P,F);nm=N[F].sum(1);nm/=np.linalg.norm(nm,axis=1,keepdims=True)+1e-12;KD=cKDTree(C)
    t=np.concatenate([gaussian_filter(tex(m,0)[...,:3].astype(np.float32),(.7,.7,0)),tex(m,1)[...,1:3].astype(np.float32)],2);o=np.zeros((len(p),5));T=P[F];UT=UV[F]
    for s in range(0,len(p),500000): q=p[s:s+500000];_,ix=KD.query(q,16,workers=-1);oo=np.zeros((len(q),5));toma(q,n[s:s+500000],ix,T,nm,UT,t,oo,None);o[s:s+500000]=oo
    return o
def sombra(BP,BF,p,n,an,ce,K_=64):
    ao=np.zeros(len(p));su=np.zeros(len(p))
    for k in range(K_):
        y=1-2*(k+.5)/K_;a=k*2.399963;dr=np.array([np.cos(a)*np.sqrt(1-y*y),y,np.sin(a)*np.sqrt(1-y*y)]);w=.35+.65*max(0,y*.8+.35)
        if y<-.45: continue
        up=np.array((0,1,0) if abs(y)<.9 else (1,0,0));px=1300;_,zb,_=render(BP,np.zeros_like(BP),BF,dr,up=up,ancho=an,px=(px,px),centro=ce,ss=1,cull=False,sombra=False)
        r=np.cross(up,dr);r=r/np.linalg.norm(r);u=np.cross(dr,r);Q=p+n*.02-ce;X=((Q@r)*px/an+px/2).astype(int).clip(0,px-1);Y=(px/2-(Q@u)*px/an).astype(int).clip(0,px-1);c=n@dr;v=(c>0)&(Q@dr>zb[Y,X]-.012);ao+=v*c*w;su+=np.maximum(c,0)*w
    return np.clip(ao/(su+1e-9),0,1)
m=sys.argv[1];D=np.load(f'{W}/{"cabezal" if m=="cabezal" else "chasis"}/atlas.npz');NO=[k[:-2] for k in D.files if k.endswith('_P')]
pos=np.zeros((R,R,3));nor=np.zeros((R,R,3));lab=np.full((R,R),-1);pza=np.full((R,R),-1)
for i,k in enumerate(NO): rasa(D[k+'_U'].astype(float),D[k+'_F'],D[k+'_P'].astype(float),D[k+'_N'].astype(float),D[k+'_L'].astype(int),R,pos,nor,lab,pza,i)
ok=lab>=0;p=pos[ok];n=nor[ok];n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12;l=lab[ok];pz=pza[ok];es=lambda k:pz==NO.index(k);print('texeles',len(p),round(ok.mean(),3))
col=np.zeros((len(p),3));ma=np.zeros((len(p),3));inf={}
x,y,z=p.T;az=abs(z)
if m=='cabezal':
    o=original('cabezal',p,n);col=o[:,:3];ru,me=o[:,3]/255,o[:,4]/255
    BP=D['body_P'];ao=np.ones(len(p));q=es('body')|es('far');ao[q]=sombra(BP,D['body_F'],p[q],n[q],9,np.array([0,2,0]))
    mx,mi=col.max(1),col.min(1);sat=(mx-mi)/(mx+1);r_,g_,b_=col.T
    cuerpo=(es('body')|es('far'))&(l==ORIG)
    rojo=np.clip((sat-.14)/.10,0,1)*np.clip((r_-1.12*np.maximum(g_,b_))/(.08*r_+1),0,1)*np.clip(1-((g_-b_)/(r_+1)-.10)/.06,0,1)*np.clip((r_-28)/25,0,1)*np.clip((.62-me)/.2,0,1)*cuerpo*((x>-1.4)&~((y<.55)&(az<.9)))
    med=np.median(col[(rojo>.95)&(y>1.5)],0);inf['rojo']=lin(med/255).tolist();print('rojo',med,'pintado',(rojo>.5).mean())
    # parrilla: foto de frente
    P,N,F,UV=lee('cabezal');K=600;a=render(P,N,F,(1,0,0),ancho=1.2,px=(720,720),centro=(0,1.3,0),UV=UV,tex=tex('cabezal')[...,:3],ss=3,sombra=False)[0].astype(float)
    q=l==REJ;j=(360-(y[q]-1.3)*K).astype(int).clip(0,719);i=(360-z[q]*K).astype(int).clip(0,719);col[q]=gaussian_filter(a,(1.2,1.2,0))[j,i];rojo[q]=0;ma[q]=(0,.45,0);r_=col[:,0]
    k=lin(r_/255)/lin(med[0]/255);gris=srgb(np.clip(.7305*k,0,1))*255
    ma[:,1]=np.clip(.75-ru*.6,.05,1);ma[me>.6,1]=np.clip(1.1-ru[me>.6],.45,.95);ma[rojo>.5,1]=.72
    # barrotes, llantas y goma
    for w in('wf','wr','wflej','wrlej'):
        q=es(w);e=ej.CAB[0 if w[:2]=='wf' else 1];rr=np.hypot(x[q]-e[0],y[q]-e[1]);ma[q,1]=np.where(rr>.30,.05,.6)
    refl=cuerpo&(me>.5)&(r_>1.25*g_)&(abs(g_-b_)<.12*r_);col[refl]=(col[refl].mean(1)*.95)[:,None]   # el cromo ya no refleja rojo: la cabina cambia de color
    # vidrios de las puertas como los demás
    q=l==VIDRIO;t=np.clip((y[q]-1.85)/.75,0,1)[:,None];col[q]=np.array([40,45,50.])*(1-t)+np.array([66,74,80.])*t;ma[q]=(0,.9,0);rojo[q]=0
    vid=cuerpo&(sat<.25)&(mx<120)&(y>1.75)&(x>-1.0)&(((x>1.2)&(n[:,0]>.5)&(az<1.02)&(y<2.75))|((y>2.9)&(az<1.15)))|(cuerpo&(sat<.25)&(mx<110)&(abs(x+.1)<.5)&(y>1.95)&(y<2.6)&(az>1.05));ma[vid,1]=.9
    faro=cuerpo&(n[:,0]>.4)&(x>3.80)&(abs(y-1.08)<.062)&(abs(az-.88)<.175)&(mi>70);ma[faro]=np.c_[np.zeros(faro.sum()),np.full(faro.sum(),.8),np.clip(mx[faro]/190,.35,1)]
    nieb=cuerpo&(n[:,0]>.4)&(x>3.80)&(abs(y-.495)<.05)&(abs(az-.745)<.075)&(mi>90);ma[nieb,1]=.8;ma[nieb,2]=.45
    col=col*(.80+.20*ao)[:,None];gris=gris*(.80+.20*ao);col=col*(1-rojo[:,None])+gris[:,None]*rojo[:,None];ma[:,0]=rojo
else:
    c_=es('chasis')|es('chfar')|es('wt')|es('wtlej')|es('trav');po=p.copy();xf=ch.estira(x)
    # la viga que se alargó toma su pintura de un tramo limpio en vez de estirarla
    g1=(x>-.68)&(x<.36);g2=(x>.50)&(x<1.13);viga=(es('chasis')|es('chfar'))&(g1|g2)&(y>.93)
    t=(xf[viga]%.5);po[viga,0]=.09+np.where(t<.25,t,.5-t)
    o=original('chasis',po[c_],n[c_]);col[c_]=o[:,:3];ru=np.ones(len(p));me=ru*0;ru[c_]=o[:,3]/255;me[c_]=o[:,4]/255
    pf=ch.final(p);F0=D['chasis_F'];q=c_&~(es('wt')|es('wtlej'));ao=np.ones(len(p));ao[q]=sombra(ch.final(D['chasis_P']),F0,pf[q],n[q],13.2,np.array([0,.8,0]));col*=(.72+.28*ao)[:,None]
    ma[:,1]=np.where(c_,np.clip(.55-ru*.45,.05,.5),0)
    q=es('wt')|es('wtlej');rr=np.hypot(x[q]-ch.EJ[1][0],y[q]-ch.EJ[1][1]);ma[q,1]=np.where(rr>.27,.05,.5)
    cu=(es('chasis')|es('chfar'));X=pf[:,0];Y=pf[:,1]
    def cinta(q,u,c0=(172,26,28),c1=(214,214,210),paso=.30):
        a=(u[q]//paso)%2==0;col[q]=np.where(a[:,None],c0,c1);ma[q,1]=.5
    afuera=cu&(n[:,2]*np.sign(z)>.8)&(az>.5)&(az<.72)
    cinta(afuera&(abs(y-1.0)<.028)&(((X>-2.4)&(X<-1.2))|((X>.9)&(X<2.1))),X)
    atras=cu&(n[:,0]<-.7)&(x<-4.15);cinta(atras&(abs(y-.65)<.032)&(az<1.18),z+3,paso=.29)
    pl=atras&(x<-4.27)&(abs(y-1.17)<.075)&(az>.80)&(az<1.18);col[pl]=(38,40,44);u=(az-.82);s_=pl&(abs(y-1.17)<.058)&((u%.12)>.012)&(az>.82)&(az<1.17);col[s_]=(176,18,20);ma[s_,1]=.7;ma[s_,2]=.35;am=s_&(az>1.06);col[am]=(228,118,18)
    # hojas del contenedor: foto de frente
    P,N,F,UV=lee('contenedor');t=tex('contenedor')[...,:3];ss=2;K=300
    for h,d,up,an,al,cc in(('hlado',(0,0,1),(0,1,0),8.7,2.7,(0,1.292,0)),('hpuerta',(-1,0,0),(0,1,0),2.7,2.7,(0,1.292,0)),('htecho',(0,1,0),(0,0,-1),8.7,2.7,(0,0,0))):
        a,zb,_=render(P,N,F,d,up=up,ancho=an,px=(int(an*K),int(al*K)),centro=cc,UV=UV,tex=t,ss=ss,sombra=False,fondo=-1);hu=zb.reshape(int(al*K),ss,int(an*K),ss).min((1,3))<-1e8;ix=distance_transform_edt(hu,return_distances=False,return_indices=True);a=a[ix[0],ix[1]].astype(float)
        q=es(h);d_=np.array(d,float);u_=np.array(up,float);r_=np.cross(u_,d_);Q=p[q]-np.array(cc);i=((Q@r_)*K+a.shape[1]/2).astype(int).clip(0,a.shape[1]-1);j=(a.shape[0]/2-(Q@u_)*K).astype(int).clip(0,a.shape[0]-1);col[q]=gaussian_filter(a,(.8,.8,0))[j,i]
    q=es('hlado')|es('hpuerta')|es('htecho')
    # la calcomanía del costado traía garabatos de letra: queda solo el triángulo con su signo
    c=col[q];mx,mi=c.max(1),c.min(1);sat=(mx-mi)/(mx+1);am=(sat>.35)&(c[:,0]>c[:,2]*1.5);w=(1-np.clip((sat-.16)/.15,0,1));med=np.median(c[~am].mean(1));lu=c.mean(1);k=lin(lu/255)/lin(np.median(lu)/255);gr=srgb(np.clip(.7305*k*.93,0,1))*255
    inf['cont']=lin(np.median(c[~am],0)/255).tolist();col[q]=c*(1-w[:,None])+gr[:,None]*w[:,None];ma[q,0]=w;ma[q,1]=.22;print('contenedor medio',np.median(c,0))
col=np.clip(col,0,255);ma=np.clip(ma,0,1)
def lleva(v): o=np.zeros((R,R,3));o[ok]=v;ix=distance_transform_edt(~ok,return_distances=False,return_indices=True);return o[ix[0],ix[1]]
s=f'{W}/{m}';os.makedirs(s,exist_ok=True);Image.fromarray(lleva(col).round().astype(np.uint8)).save(s+'/color.png');Image.fromarray((lleva(ma)*255).round().astype(np.uint8)).resize((1024,1024),Image.BOX).save(s+'/mascara.png')
import json;json.dump(inf,open(s+'/inf.json','w'));print(inf)
