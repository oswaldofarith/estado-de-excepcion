from partes import *
from arma import ORIG,GOMA,VINIL,METAL,LLANTA,RELOJ,PUNO,NEGRO,AMAR
from scipy.spatial import cKDTree;from scipy.ndimage import distance_transform_edt,gaussian_filter
from numba import njit,prange
D=np.load('w1/atlas.npz');R=2048
t0=tx();t0=t0.astype(np.float32).reshape(2048,2,2048,2,3).mean((1,3))
@njit
def ras(U,F,P,N,L,R,pos,nor,lab):
    for k in range(len(F)):
        a,b,c=F[k];xa,ya,xb,yb,xc,yc=U[a,0]*R,U[a,1]*R,U[b,0]*R,U[b,1]*R,U[c,0]*R,U[c,1]*R
        ar=(xb-xa)*(yc-ya)-(xc-xa)*(yb-ya)
        if ar==0: continue
        for y in range(max(0,int(min(ya,yb,yc))-1),min(R-1,int(max(ya,yb,yc))+1)+1):
            for x in range(max(0,int(min(xa,xb,xc))-1),min(R-1,int(max(xa,xb,xc))+1)+1):
                px=x+.5;py=y+.5;w0=((xb-px)*(yc-py)-(xc-px)*(yb-py))/ar;w1=((xc-px)*(ya-py)-(xa-px)*(yc-py))/ar;w2=1-w0-w1
                dentro=w0>=0 and w1>=0 and w2>=0
                if not dentro:
                    if lab[y,x]>=0: continue
                    w0=max(w0,0);w1=max(w1,0);w2=max(w2,0);s=w0+w1+w2;w0/=s;w1/=s;w2/=s
                    dx=w0*xa+w1*xb+w2*xc-px;dy=w0*ya+w1*yb+w2*yc-py
                    if dx*dx+dy*dy>1.0: continue
                for q in range(3): pos[y,x,q]=w0*P[a,q]+w1*P[b,q]+w2*P[c,q];nor[y,x,q]=w0*N[a,q]+w1*N[b,q]+w2*N[c,q]
                lab[y,x]=L[k]+(0 if dentro else 0)
pos=np.zeros((R,R,3));nor=np.zeros((R,R,3));lab=np.full((R,R),-1);pza=np.full((R,R),-1)
for i,n in enumerate(('body','fork','bar','wheel','far')):
    l=np.full((R,R),-1);l[:]=lab;ant=lab>=0;l2=np.full((R,R),-1)
    ras(D[n+'_U'].astype(float),D[n+'_F'],D[n+'_P'].astype(float),D[n+'_N'].astype(float),D[n+'_L'].astype(int),R,p2:=np.zeros((R,R,3)),n2:=np.zeros((R,R,3)),l2)
    k=(l2>=0)&~ant;pos[k]=p2[k];nor[k]=n2[k];lab[k]=l2[k];pza[k]=i
ok=lab>=0;p=pos[ok];n=nor[ok];n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12;l=lab[ok];pz=pza[ok];print('texeles',len(p),ok.mean())
# ruedas de la versión de lejos -> coordenadas de rueda
pw=p.copy()
for v,(x,y,z) in ((10,(0,.212,0)),(11,(0,.212,0))):
    q=l==v;f=q&(pw[:,0]>0);pw[f]-=(1.159,.212,0);b=q&~f;pw[b]-=np.c_[np.full(b.sum(),-.926),np.full(b.sum(),.212),np.where(pw[b,2]>0,.612,-.612)]
rue=(l==LLANTA)|(l>=10)
# ---- color del original: el triángulo más cercano que mire igual
S_=np.sqrt((nm*0+0).sum(1));KD=cKDTree(C3);T=P[F];UT=UV[F]
@njit(parallel=True)
def toma(p,n,IX,T,NF,UT,tex,out,dis):
    H,W=tex.shape[:2]
    for i in prange(len(p)):
        mj=1e9;bu=0.;bv=0.
        for k in IX[i]:
            d=NF[k,0]*n[i,0]+NF[k,1]*n[i,1]+NF[k,2]*n[i,2]
            A=T[k,0];e0=T[k,1]-A;e1=T[k,2]-A;v=p[i]-A;d00=(e0*e0).sum();d01=(e0*e1).sum();d11=(e1*e1).sum();d20=(v*e0).sum();d21=(v*e1).sum();den=d00*d11-d01*d01
            if den<1e-20: continue
            b=(d11*d20-d01*d21)/den;c=(d00*d21-d01*d20)/den;b=max(b,0.);c=max(c,0.);s=b+c
            if s>1: b/=s;c/=s
            q=A+b*e0+c*e1-p[i];r=(q*q).sum()**.5+(0 if d>.5 else .02 if d>.1 else .2)
            if r<mj: mj=r;bu=(1-b-c)*UT[k,0,0]+b*UT[k,1,0]+c*UT[k,2,0];bv=(1-b-c)*UT[k,0,1]+b*UT[k,1,1]+c*UT[k,2,1]
        fx=min(max(bu*W-.5,0),W-1.001);fy=min(max(bv*H-.5,0),H-1.001);x=int(fx);y=int(fy);fx-=x;fy-=y;dis[i]=mj
        for q in range(3): out[i,q]=(tex[y,x,q]*(1-fx)+tex[y,x+1,q]*fx)*(1-fy)+(tex[y+1,x,q]*(1-fx)+tex[y+1,x+1,q]*fx)*fy
col=np.zeros((len(p),3));org=np.where(l==ORIG)[0]
for s in range(0,len(org),400000):
    i=org[s:s+400000];_,ix=KD.query(p[i],20,workers=-1);o=np.zeros((len(i),3));dd=np.zeros(len(i));toma(p[i],n[i],ix,T,nm,UT,t0,o,dd);col[i]=o
print('color tomado')
# ---- sombra propia (qué tanto cielo ve cada punto)
BP=np.r_[D['body_P'],D['fork_P'],D['bar_P']];BF=np.r_[D['body_F'],D['fork_F']+len(D['body_P']),D['bar_F']+len(D['body_P'])+len(D['fork_P'])]
ao=np.zeros(len(p));su=np.zeros(len(p));K_=72
for k in range(K_):
    y=1-2*(k+.5)/K_;a_=k*2.399963;dr=np.array([np.cos(a_)*np.sqrt(1-y*y),y,np.sin(a_)*np.sqrt(1-y*y)]);w=.35+.65*max(0,y*.8+.35)
    if y<-.45: continue
    up=(0,1,0) if abs(y)<.9 else (1,0,0);px=900;an=3.4;ce=np.array([0,.8,0]);_,zb,_=render(BP,np.zeros_like(BP),BF,dr,up=up,ancho=an,px=(px,px),centro=ce,ss=1,cull=False)
    r_=np.cross(up,dr);r_/=np.linalg.norm(r_);u_=np.cross(dr,r_);Q=p+n*.012-ce;X=((Q@r_)*px/an+px/2).astype(int).clip(0,px-1);Y=(px/2-(Q@u_)*px/an).astype(int).clip(0,px-1);co=n@dr
    v=(co>0)&(Q@dr>zb[Y,X]-.008);ao+=v*co*w;su+=np.maximum(co,0)*w
ao=np.clip(ao/(su+1e-9),0,1)
x,y,z=p.T;az=abs(z);nx,ny,nz=n.T;cu=(l==ORIG)&((pz==0)|(pz==4))
AM=np.array([214,155,31.]);G=np.array
def pinta(q,c,k0=.42): col[q]=G(c)*(k0+(1-k0)*ao[q,None]**.7)
q=cu&(y>1.25)&(ny<-.25)&(x<.62)&(x>-1.27)&(az<.62);pinta(q,(58,59,62))                                     # techo por dentro
q=cu&(x<-.55)&(y>.93)&(y<1.6)&((nx*(-.75-x)+nz*(0-z))>.03)&(x>-1.285)&(az<.635)&~((az>.57)&(x>-.68)&(y<.99));pinta(q,(50,51,54))   # lona por dentro
q=cu&(x>-1.30)&(x<-.74)&(y>.85)&(y<.93)&(ny>.5)&(az<.61);pinta(q,(44,44,47))                                # repisa tras la banca
q=cu&(x>-.82)&(x<-.70)&(y>.70)&(y<.93)&(nx>.3)&(az<.6);pinta(q,(44,44,47))
q=cu&(x>-.80)&(x<-.37)&(y>.605)&(y<.77)&(az<.565)&((ny>.2)|(nx>.2)|(nz*np.sign(z)>.4));pinta(q,(60,60,63))   # banca
q=cu&(x>-.115)&(x<.045)&(y>.815)&(y<1.16)&(az<.425);pinta(q,(60,60,63))                                       # respaldo del chofer
q=cu&(x>.60)&(x<.955)&(y>1.0)&(y<1.075)&(ny>.4)&(az<.52)&(x<xv(z,np.full(len(z),1.08))+.0);pinta(q,(40,40,43))     # repisa del tablero
q=cu&(x>.6)&(x<.80)&(y>.80)&(y<1.045)&(nx<-.4)&(az<.47);pinta(q,AM,.5)
q=cu&(x>.55)&(x<.80)&(y>.33)&(y<.805)&(nx<.1)&(az<.465);pinta(q,(36,36,38))
q=cu&(x>.35)&(x<.72)&(y>.28)&(y<.83)&(az<.105)&(nx<.2);pinta(q,(58,58,61))                                        # túnel del eje de dirección
q=cu&(x>-.50)&(x<.72)&(y>.2)&(y<.40)&(ny>.55)&(az<.56);pinta(q,(56,56,58));col[q]*=(1-.22*((z[q]*100%4)<1.3))[:,None]   # piso de caucho
q=cu&(x>-.56)&(x<-.44)&(y>.36)&(y<.62)&(nx>.3)&(az<.56);pinta(q,AM,.5)
q=cu&(x>-.11)&(x<-.02)&(y>.36)&(y<.80)&(nx<-.3)&(az<.57);pinta(q,AM,.5)
# ---- lo hecho a mano
for v,c_ in((GOMA,(38,39,42)),(VINIL,(60,60,63)),(AMAR,(214,155,31)),(METAL,(120,122,126)),(PUNO,(30,30,32)),(NEGRO,(34,34,36))): q=l==v;pinta(q,c_,.6)
q=l==VINIL;col[q]*=(1-.35*(abs(((z[q]+.565)%.2825)-.14125)>.136))[:,None]                                     # costuras del respaldo
# tablero: aro negro, esfera con marcas y aguja
q=np.where(l==RELOJ)[0];ce=G([.715,1.075,0]);ej=G([-.085,.04,0]);ej/=np.linalg.norm(ej);v=p[q]-ce;h_=v@ej;s_=v-np.outer(h_,ej);uu=G([.04,.085,0]);uu/=np.linalg.norm(uu);X=s_@G([0,0,1.]);Y=s_@uu;rr=np.hypot(X,Y);an=np.arctan2(X,Y)
c_=np.tile(G([28,28,30.]),(len(q),1));cara=(n[q]@ej>.8);e_=cara&(rr<.054);c_[e_]=(16,17,20)
mk=e_&(rr>.040)&(rr<.050)&(abs(an)<2.3)&((abs((an+2.3)%(.46)-.0)<.05)|(abs((an+2.3)%(.46)-.46)<.05));c_[mk]=(225,225,220);c_[e_&(rr>.044)&(rr<.050)&(abs(an)<2.3)&(((an+2.3)%.23)<.03)]=(170,170,165)
w=-1.1;ag=e_&(rr<.045)&(abs(X*np.cos(w)-Y*np.sin(w))<.0018)&((X*np.sin(w)+Y*np.cos(w))>-.008);c_[ag]=(220,60,30);c_[e_&(rr<.006)]=(60,60,62);c_[cara&(rr>.054)&(rr<.0585)]=(120,122,126);col[q]=c_
# ---- ruedas con la foto de la lámina lateral
im=np.asarray(Image.open('v/t-izquierda.png').convert('RGB')).astype(float);cx,cy,es=1666.,1475.,148/.217
def lam(r,a):
    X=cx+np.cos(a)*r*es;Y=cy-np.sin(a)*r*es;i=X.astype(int).clip(0,2046);j=Y.astype(int).clip(0,2046);fx=(X-i)[:,None];fy=(Y-j)[:,None];return (im[j,i]*(1-fx)+im[j,i+1]*fx)*(1-fy)+(im[j+1,i]*(1-fx)+im[j+1,i+1]*fx)*fy
q=np.where(rue)[0];w=pw[q];rr=np.hypot(w[:,0],w[:,1]);an=np.arctan2(w[:,1],w[:,0]);ab=((an+np.pi/2+np.pi)%(2*np.pi))-np.pi;peso=np.clip((np.pi/5-abs(ab))/.12,0,1)[:,None]   # la raya de cota de abajo
c_=lam(rr,an)*(1-peso)+lam(rr,an+2*np.pi*2/5)*peso
med=np.array([np.median(lam(np.full(180,s),np.linspace(-.6,3.7,180)),0) for s in np.linspace(0,.217,60)]);mr=np.stack([np.interp(rr,np.linspace(0,.217,60),med[:,i]) for i in range(3)],1)
g_=rr>.132;c_[g_]=mr[g_]*.75+c_[g_]*.25
banda=(rr>.2)&(abs(n[q,2])<.8);c_[banda]=G([44,44,45.]);zz=w[banda,2];sur=(abs(abs(zz)-.018)<.0035)|((abs(zz)>.03)&(((an[banda]*.217+zz*.5)%.022)<.006));cb=c_[banda];cb[sur]=(18,18,19);c_[banda]=cb
gr=(rr<.13);lu=c_.mean(1,keepdims=True);c_[gr]=(lu[gr]*.95+c_[gr]*.05)
col[q]=c_
# las sombras fuertes se suman un poquito también a lo que vino pintado
q=(l==ORIG);col[q]*=(.86+.14*ao[q])[:,None]
col=np.clip(col,0,255)
# ---- máscara: verde = brillo, azul = faros
mx=col.max(1);mi=col.min(1);sat=(mx-mi)/(mx+1);am=(sat>.45)&(col[:,1]>.5*col[:,0])&(col[:,1]<.9*col[:,0])&(mx>70)
ma=np.zeros((len(p),3));ma[:,1]=.22;ma[am,1]=.85
lona=(l==ORIG)&~am&(y>.95)&(x<.66)&(sat<.25);ma[lona,1]=.05
ma[(l==VINIL),1]=.2;ma[(l==METAL),1]=.7;ma[rue,1]=.05;ma[rue&(np.hypot(pw[:,0],pw[:,1])<.13),1]=.5;ma[l==RELOJ,1]=.4
lente=(l==ORIG)&(x>.85)&(np.minimum(np.hypot(z-.334,y-.791),np.hypot(z+.325,y-.791))<.069)&(nx>.2);ma[lente,1]=.7;ma[lente,2]=np.clip(mx[lente]/200,.25,1)
cola=(l==ORIG)&(x<-1.25)&(nx<-.4)&(abs(az-.46)<.055)&(abs(y-.672)<.1)&(col[:,0]>90);ma[cola,1]=.7;ma[cola&(sat>.5),2]=.8
gir=(l==ORIG)&(x>.5)&(abs(y-.985)<.045)&(az>.28)&(col[:,0]>120)&(col[:,1]<.45*col[:,0]);ma[gir,1]=.7
def lleva(v):
    o=np.zeros((R,R,3));o[ok]=v;ix=distance_transform_edt(~ok,return_distances=False,return_indices=True);return o[ix[0],ix[1]]
A=lleva(col);M=lleva(ma*255);Image.fromarray(A.round().astype(np.uint8)).save('w1/color.png');Image.fromarray(np.clip(M,0,255).round().astype(np.uint8)).resize((1024,1024),Image.BOX).save('w1/mascara.png')
