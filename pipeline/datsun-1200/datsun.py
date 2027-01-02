# 2) Las tres Datsun 1200: la restaurada, la chatarrera y la de los cocos. De Tripo sale la camioneta; a mano, las ruedas, los faros, las luces, los
# espejos, las plumas, el escape, las hojas de resorte, la cabina por dentro y las cargas. La pintura gastada de las dos viejas sale de su lámina.
# uso: W=<trabajo> RECORTES=<carpeta con las vistas recortadas> PYTHONPATH=pipeline/f600-chiva python3 datsun.py <restaurada|chatarrera|cocos> <salida>
import os,sys,json,numpy as np,cv2
from comun import *
from cargas import *
from base import mx,my,mz,mfy,XF,XT,RY,px as PX,py as PY,fx as FX,ax as AX_,fy as FY
from partes import dist
CUAL,OUT=sys.argv[1:3];NUEVA=CUAL=='restaurada';CHA=CUAL=='chatarrera';COC=CUAL=='cocos'
D=dict(np.load(f'{base.W}/p.npz'))
M=Modelo('camioneta',D);M.ID='m_datsun_1200'+('' if NUEVA else '_'+CUAL);rng=np.random.default_rng(3)
PINT=dict(restaurada=(226,98,20),chatarrera=(180,138,58),cocos=(112,166,190))[CUAL]
REC=os.environ.get('RECORTES','');pre='' if NUEVA else 'cha-' if CHA else 'coc-'
def lam(n):  # una vista de la lámina, limpia de lo que va aparte
    a=cv2.cvtColor(cv2.imread(f'{REC}/{pre}{n}.png'),cv2.COLOR_BGR2RGB);h,w=a.shape[:2];m=np.zeros((h,w),np.uint8);W_=1924 if n in'lr' else 1500;s=w/W_
    if n in 'lr':
        C=[(992,232,1086,272),(104,380,176,418),(872,290,962,356),(1838,290,1900,500)]+([(600,205,700,305)] if not NUEVA else [(190,210,275,300)]);C+=[(676,276,774,350)] if False else []
        for a_,b,c,d in C:
            if n=='r': a_,c=W_-c,W_-a_
            m[int(b*s):int(d*s),int(a_*s):int(c*s)]=255
    else: m[int(150*s):int(520*s),:int(40*s)]=255;m[int(150*s):int(520*s),-int(40*s):]=255
    return cv2.inpaint(a,m,5,cv2.INPAINT_TELEA).astype(np.float32),s
# ---- mosaicos
gr=lambda a,b,n=24:np.repeat(np.linspace(a,b,n)[:,None,None],n,1)*np.ones(3)
M.hoja('cromo',gr(226,122) if NUEVA else oxida((158,154,148),32,32,rng,.06,1.1),.75 if NUEVA else .4);M.hoja('negro',(15,15,16),.12);M.hoja('chasis',(26,26,27) if NUEVA else oxida((38,34,31),32,64,rng,.1,.8,(70,46,34)),.10);M.hoja('espejo',np.linspace((176,190,202),(120,134,146),24)[:,None]*np.ones((1,24,1)),1)
def recorte(n,c,w,h): a=cv2.cvtColor(cv2.imread(f'{REC}/{pre}{n}.png'),cv2.COLOR_BGR2RGB);s=a.shape[1]/1500;return cv2.resize(a[int(c[1]*s):int(c[3]*s),int(c[0]*s):int(c[2]*s)],(w,h),interpolation=cv2.INTER_AREA).astype(np.float32)
q=recorte('f',(137,667,277,807),96,96);M.hoja('faro',np.clip(q*1.12+12,0,255),.9)
q=recorte('b',(58,624,156,834),56,120);em=np.zeros((120,56),np.float32);em[38:84]=.75;em[:34]=.25;M.hoja('cola',q*[1.1,1.,1.],.8,0,em)
q=np.full((48,48,3),30.);q[:,::8]=15;q[6::9]=17;q[7::9]=17;M.hoja('huella',q,.05);M.hoja('hule',(24,24,25),.05)
M.cara('aroD',XF,(.48,.76),.287,RY,256);a=M.HJ['aroD'];h=256;y,x=np.mgrid[:h,:h]+.5;r=np.hypot(x-h/2,y-h/2)/(h/2);t=np.power(a[...,:3],1/2.2)*255;g=t.mean(2);met=np.clip((.705-r)*40,0,1)[...,None]
if NUEVA: t=t*(1-met)+np.clip(g*1.12,0,235)[...,None]*met
else:
    c=np.array((152,104,70) if CHA else (222,216,192),float);f=np.clip(g/(np.quantile(g[r<.6],.80)+1),.10,1.15);n_=oxida((1,1,1),h,h,rng,.05,1.0 if CHA else 1.45,(.52,.38,.30) if CHA else (.55,.40,.30));t=t*(1-met)+(c*f[...,None]*n_)*met
    t=np.where(met<.5,t*.9+np.array((22,19,15))*.35,t)                                                         # las llantas empolvadas
M.hoja('aroD',t,np.where((r<.69)&(g>70),.55 if NUEVA else .22,.06));M.hoja('ambar',(232,120,28),.7,0,.35)
if not NUEVA: M.hoja('tabla',(1,1,1),.1)
TB=D['bodyV'][D['bodyF']];TP=np.concatenate([TB,D['doorRV'][D['doorRF']],D['doorLV'][D['doorLF']]]);YF=float(np.median(rayo(TB,1,[(-1.2,0),(-.8,.1),(-1.6,-.1)],1)));print('piso del balde',YF)
if not NUEVA:  # debajo de la carga no se ve el balde: esos triángulos sobran
    c=D['bodyV'][D['bodyF']].mean(1);D['bodyF']=D['bodyF'][~((c[:,0]>-1.97)&(c[:,0]<-.36)&(np.abs(c[:,2])<.615)&(c[:,1]>.60)&(c[:,1]<.80))]
c2=lambda *a,**o:cara2(M,*a,**o)
# ---- por dentro de la cabina
M.cabina(((.02,.50),(.52,.70)),((-.10,.06),(.66,1.12)),((.70,.90),(.74,.875)),(.47,.93,-.33),[.345,.52,.70,.85,.94,1.05,1.17,1.275],.52)
# ---- ruedas
def uvc(r,a): return .5+r/RY/2*np.cos(a),.5-r/RY/2*np.sin(a)
ZW=.628
def llanta(k,n,x=0,y=0,z=0,sg=1,lej=False):
    o=.0825;per=[(0,o-.006),(.040,o-.010),(.046,o-.026),(.098,o-.034),(.120,o-.020),(.146,o-.036),(.166,o-.022),(.176,o-.005),(.190,o-.004),(.235,o),(.262,o-.012)] if not lej else [(0,o-.02),(.17,o-.02),(.262,o-.012)]
    per+=[(RY,o-.034,'huella'),(RY,-o+.034,'huella'),(.262,-o+.012,'hule')]+([(.19,-o,'hule'),(0,-o+.05,'hule')] if not lej else [(0,-o+.03,'hule')]);i=desde(M,k);M.torno(k,[(*p,'aroD') if len(p)<3 else p for p in per],n,'aroD',(0,0,0),'z',uvc)
    for j in range(i,len(M.EX[k])):
        p,nn,uv,hh=M.EX[k][j]
        if sg<0: p=(p*[1,1,-1])[::-1];nn=(nn*[1,1,-1])[::-1];uv=uv[::-1]
        M.EX[k][j]=(p+[x,y,z],nn,uv,hh)
llanta('wheel',26);M.EX['wheelR']=list(M.EX['wheel'])
for s in Zs: llanta('far',10,XF,RY,s*ZW,s,True);llanta('far',10,XT,RY,s*ZW,s,True)
# ---- faros, luces de atrás
for s in Zs:
    z=s*float(mz(207));y=float(mfy(737))
    a_=np.arange(16)*np.pi/8;q=np.concatenate([[(y+r*np.sin(t),z+r*np.cos(t)) for t in a_] for r in(0,.02,.04,.058)]);x=float(np.nanmax(rayo(TB,0,q,1)))  # por delante del vidrio de Tripo, que es abombado
    for k,n in(('head',18),('far',8)): redondo(M,k,'faro',(y,z),.066,.066,n,1,None,.004,x=x)
    zc=s*(-float(mz(107)));x=rayo(TB,0,[(mfy(t),zc+d) for t in(650,730,810) for d in(-.03,0,.03)],-1);x=float(np.median(x))-.006;b=sorted((s*-float(mz(58)),s*-float(mz(156))))
    def cola(k,x,v0,v1,w0=0,w1=1):  # v y w: la parte de la luz que se dibuja (0 a 1, desde arriba y desde afuera)
        y0,y1=(mfy(624+210*v) for v in(v1,v0));z0,z1=((b[1]-(b[1]-b[0])*w if s>0 else b[0]+(b[1]-b[0])*w) for w in(w0,w1));c2(k,[(x,y0,z0),(x,y0,z1),(x,y1,z1),(x,y1,z0)],'cola',[(w0,v1),(w1,v1),(w1,v0),(w0,v0)],(-1,0,0))
    cola('far',x,0,1);cola('body',x,0,1);cola('tail',x-.004,.325,.70,.07,.90)                                      # alumbra solo la roja; la ámbar y la blanca se ven siempre
# ---- espejos: en la restaurada, sobre los guardafangos; en las otras, junto a la puerta
def espejos(k,lejos=False):
    for s in Zs:
        xb,zb=(1.64,.655) if NUEVA else (.80,.70);xm=1.565 if NUEVA else .735;zm=.755 if NUEVA else .815;ym=.992 if NUEVA else .965;yb=float(rayo(TP,1,[(xb,s*zb)],1)[0]) if NUEVA else .885
        t=np.arange(6 if lejos else 12)*2*np.pi/(6 if lejos else 12);f=1/np.power(np.abs(np.cos(t))**3+np.abs(np.sin(t))**3,1/3);A=[(xm-.02,ym+.050*f_*np.sin(a),s*(zm+.061*f_*np.cos(a))) for a,f_ in zip(t,f)];B=[(xm+.022,ym+.045*f_*np.sin(a),s*(zm+.054*f_*np.cos(a))) for a,f_ in zip(t,f)];C=[(xm+.042,ym+.026*f_*np.sin(a),s*(zm+.032*f_*np.cos(a))) for a,f_ in zip(t,f)];n=len(t)
        for P,Q in((A,B),(B,C)):
            for i in range(n):
                j=(i+1)%n;no=lambda a,d:normaliza(np.array((d,np.sin(a),s*np.cos(a))));i0=desde(M,k);c2(k,[P[i],P[j],Q[j],Q[i]],'cromo',[(.3,.5-.45*np.sin(t[i])),(.3,.5-.45*np.sin(t[j])),(.7,.5-.45*np.sin(t[j])),(.7,.5-.45*np.sin(t[i]))],(.2,np.sin(t[i]+.01),s*np.cos(t[i]+.01)))
                for e in range(i0,desde(M,k)): p_,_,uv_,h_=M.EX[k][e];M.EX[k][e]=(p_,np.array([no(np.arctan2(q[1]-ym,(q[2]*s-zm)),.1+(q[0]-xm+.02)*18) for q in p_]),uv_,h_)
        c2(k,C,'cromo',[(.5,.4)]*n,(1,0,0));c2(k,A,'cromo',[(.5,.6)]*n,(-1,0,0));c2(k,[(x-.002,ym+(y-ym)*.86,s*zm+(z-s*zm)*.86) for x,y,z in A],'espejo',[(.5+.45*np.cos(a),.5-.45*np.sin(a)) for a in t],(-1,0,0))
        if not lejos: M.tubo(k,[(xb,yb-.01,s*zb),(xb-.02,yb+.05,s*(zb+.02)),(xm,ym-.02,s*(zm-.03))],(.013,.009,.009),5,'cromo');M.caja(k,(xb-.03,xb+.03),(yb-.01,yb+.008),(s*zb-.016,s*zb+.016),'cromo','y')
        else: M.tubo(k,[(xb,yb,s*zb),(xm,ym,s*zm)],.011,3,'cromo')
espejos('body');espejos('far',True)
# ---- las plumas
for a in(((188,1032),(330,1008),(490,1002)),((528,1030),(680,1000),(828,1014))):
    q=np.array([(mfy((y-730)*1.5625),mz(x*1.5625)) for x,y in a],float);x=rayo(TB,0,q,1);x=np.where(x>.2,x,np.median(x));M.tubo('body',[(float(w)+.014,y+.006,z) for w,(y,z) in zip(x,q)],(.008,.006,.005),3,'negro')
# ---- por debajo: el escape y las hojas de resorte
M.tubo('body',[(-1.2,.27,-.35),(-1.50,.33,-.37),(-1.72,.335,-.37),(float(mx(1802)),.315,-.37)],.022,7,'chasis');c2('body',[(float(mx(1802))-.001,.315+.018*np.sin(a),-.37+.018*np.cos(a)) for a in np.arange(7)*2*np.pi/7],'negro',[(.5,.5)]*7,(-1,0,0))
for s in Zs:
    for i,l in enumerate((.56,.33,.22)):
        y=.215-i*.016;q=[(XT+t_*l,y+.125*(t_*l/.56)**2) for t_ in(-1,-.5,0,.5,1)]
        for (xa,ya),(xb,yb) in zip(q,q[1:]): M.caja('body',(0,0),(0,0),(0,0),'chasis') if False else [c2('body',[(xa,ya+h_,z_) if j in(0,3) else (xb,yb+h_,z_) for j,(h_,z_) in enumerate(v)],'chasis',[(.1,.1),(.9,.1),(.9,.9),(.1,.9)],n) for v,n in((((0,s*.50),(0,s*.50),(.016,s*.50),(.016,s*.50)),(0,0,-s)),(((0,s*.545),(0,s*.545),(.016,s*.545),(.016,s*.545)),(0,0,s)),(((0,s*.50),(0,s*.50),(0,s*.545),(0,s*.545)),(0,-1,0)))]
# ---- la carga
if CHA: telas_chatarra(M);chatarra(M,'body',YF);chatarra(M,'far',YF,True)
if COC: telas_cocos(M);cocos(M,'body',YF);cocos(M,'far',YF,True)
# ---- qué tan fino va cada retazo, y la pintura
def dens(pz,c,l):
    az=abs(c[2]);X,Y=c[0],c[1]
    if pz=='far': return .9 if l in(0,1,4,5) else .7 if l!=3 else .12
    if pz!='body': return 1. if l in(4,5) and az>.5 else .35
    if l==3: return .12
    for x in(XF,XT):
        if np.hypot(X-x,Y-RY)<.40 and az<.70 and Y<.72: return .14
    if Y<.36 and az<.68: return .16
    if X<-.33 and X>-2.0 and az<.635 and Y<.935 and not(l==1 and X<-1.95): return .55 if NUEVA else .22
    if l==0: return 1.15 if X>1.8 else .75
    return 1. if l in(1,4,5) else .8
GL=dict(lado=[(632,262),(640,250),(752,118),(764,104),(780,98),(972,97),(968,258),(960,262)],frente=[(262,120),(278,108),(500,99),(751,97),(1003,99),(1225,108),(1241,120),(1342,446),(1332,455),(751,440),(171,455),(161,446)],atras=[(262,378),(300,146),(322,130),(751,119),(1180,130),(1202,146),(1240,378),(1222,400),(1190,408),(312,408),(280,400)])
def muestra(im,x,y):
    im,s=im;x=x*s;y=y*s;H,W=im.shape[:2];x=np.clip(x-.5,0,W-1.001);y=np.clip(y-.5,0,H-1.001);a,b=x.astype(int),y.astype(int);x=(x-a)[:,None];y=(y-b)[:,None];return (im[b,a]*(1-x)+im[b,a+1]*x)*(1-y)+(im[b+1,a]*(1-x)+im[b+1,a+1]*x)*y
def pinta(p,s,pi):
    X,Y,Z,NX,NY,NZ=p.T;A=np.abs(Z);v=s.max(1);mn=s.min(1);gr=s.mean(1,keepdims=True);R,G,B=s.T;sat=(v-mn)/(v+1);n=len(p);g=np.full(n,.10,np.float32);em=np.zeros(n);mk=np.zeros(n,np.float32)
    az=(B>R*1.35)&(B>G*1.12)&(v>24);o=lin(np.clip(gr*.9+s*.1,6,225));lx,ly=PX(X),PY(Y);fx_,fy_=FX(Z),FY(Y);atx=AX_(Z)
    cer=np.where(X>.2,XF,XT);rw=np.hypot(X-cer,Y-RY)+1e-6;cerca_=((X-cer)*NX+(Y-RY)*NY)/rw;arco=(rw<.42)&((cerca_<-.55)&(Y<.70)|(A<.60)&(Y<.72))
    dentro=(X<-.325)&(X>-2.03)&(A<.655)&(Y>YF-.06)&((NY>.5)&(Y<YF+.09)|(Z*NZ<-.3*A)&(Y<.915)|(NX>.5)&(X<-1.9)&(Y<.90))|(X<-.20)&(X>-.45)&(NX<-.4)&(Y<1.0)&(Y>YF-.04)&(A<.62);arco&=~dentro
    frente_=(X>1.60)&(NX>.15)|(X>1.45)&(A>.66);bajo=((Y<np.where(frente_,.292,.235))|(Y<.36)&(A<.60)&(X<1.75)&(X>-1.75)|(NY<-.5)&(Y<.40)&(A<.70)&~(frente_&(Y>=.292)))&~dentro;az&=~arco&~dentro&~bajo
    vid=((dist(np.c_[lx,ly],GL['lado'])>0)&(A>.45)&(np.abs(NZ)>.35))|((dist(np.c_[fx_,fy_],GL['frente'])>0)&(NX>.25)&(X<1.15)&(X>.3)&(Y>.90))|((dist(np.c_[atx,fy_],GL['atras'])>0)&(NX<-.4)&(X<.1)&(X>-.40)&(Y>.95));vid&=~((B>R*2)&(B>90))
    marco=(lx>966)&(lx<1004)&(ly>92)&(ly<262)&(A>.45)&(np.abs(NZ)>.35)&~vid;az|=marco;v=np.where(marco,np.maximum(v,np.median(v[az]) if az.any() else 120),v);az&=~vid;k=np.nonzero(az)[0];me=media(p,v,k);r=np.clip((v[k]+3)/(me+3),.12,1.05);r=np.where(r>.90,1,r/.90)
    capo=(NY>.55)&((Y>1.28)|(X>1.0)&(X<1.95)&(Y>.78));r=np.where(capo[k]&(r>.45),1,r)
    di=np.nonzero(dentro)[0];rd=np.clip((v[di]+4)/(np.median(v[di][B[di]>R[di]*1.35])+4),.45,1.06);rd=np.where(NY[di]>.5,np.where(B[di]>R[di]*1.35,rd,.86),.90)
    if NUEVA:
        o[k]=lin(GRIS)*np.power(r,1.5)[:,None];g[k]=.88;mk[k]=1;o[di]=lin(GRIS)*np.power(rd,1.3)[:,None]*.80;g[di]=.5;mk[di]=1
    else:
        LI,LD,F_,T_=lam('l'),lam('r'),lam('f'),lam('b');a=np.where((Z<0)[:,None],muestra(LI,lx,ly),muestra(LD,1924-lx,ly));b=muestra(F_,fx_,fy_);t_=muestra(T_,atx,fy_);base_=np.array(PINT,np.float32)
        w=np.clip(np.abs(NZ)-.25,0,1)**2*(A>.40);u=np.clip(NX-.12,0,1)**2*(X>1.2)*(fy_>470);z_=np.clip(-NX-.2,0,1)**2*(X<-1.9)*(fy_>440);t=np.clip(NY-.35,0,1)**1.5*1.2+.004
        # la lámina alumbra de arriba: se le quita la sombra general de cada vista y se deja solo la mancha
        def plana(c,yy,ref): return c*ref
        def tono(im,x0,x1,ys):  # brillo de la pintura sana por altura
            q=im[0];s_=im[1];return np.array([np.median(c_) if len(c_) else np.nan for c_ in [(lambda f:f[(f[:,0]>f[:,2]*1.5) if CHA else (f[:,2]>f[:,0]*1.15)].max(1))(q[int(y_*s_),int(x0*s_):int(x1*s_):3].reshape(-1,3)) for y_ in ys]])
        def endereza(c,im,yy,x0,x1,ya,yb):
            ys=np.linspace(ya,yb,40);q=tono(im,x0,x1,ys);ok=~np.isnan(q);q=np.interp(ys,ys[ok],q[ok]);q=np.convolve(np.pad(q,2,'edge'),np.ones(5)/5,'valid');return c*np.clip(base_.max()/np.interp(yy,ys,q),.7,1.9)[:,None]
        a=endereza(a,LI,ly,480,1800,40,590);b=endereza(b,F_,fy_,260,1240,470,1060);t_=endereza(t_,T_,fy_,220,1280,420,1000)
        c=(a*w[:,None]+b*u[:,None]+t_*z_[:,None]+base_*t[:,None])/(w+u+z_+t)[:,None];c=np.where((c.min(1)>202)[:,None],base_,c);rr=np.ones(n,np.float32);rr[k]=r;c=c*np.where(w+u+z_<.03,np.power(rr,1.2),np.power(rr,.45))[:,None]
        q=ruido(np.random.default_rng(2 if CHA else 21),256,256,5);q2=ruido(np.random.default_rng(6 if CHA else 33),256,256,12);ix=((X*95).astype(int)%256,(Z*95).astype(int)%256);q=q[ix];q2=q2[((X*60).astype(int)+40)%256,((Z*60).astype(int)+90)%256]
        ox=np.clip((q*.7+q2*.7-(.95 if CHA else 1.15))*1.9,0,.88)*np.clip(NY-.3,0,1)*1.3;ox=np.clip(ox,0,.9);ga=np.clip(.10*q2,-.12,.12)*(NY>.4);c=c*(1+ga)[:,None];c=c*(1-ox[:,None])+np.array((112,64,42.) if CHA else (104,72,58.))*ox[:,None]*(1+.10*q)[:,None]
        cz=c[k];bri=cz.max(1);oxi=np.clip(np.maximum((cz[:,0]/(cz[:,1]+4)-1.44)*6,(cz[:,2]*base_[0]/base_[2]/(cz[:,0]+4)-1.35)*2.5),0,1)*(bri<150) if CHA else np.clip((cz[:,0]/(cz[:,2]+4)-.80)*4,0,1);oxi=np.maximum(oxi,np.clip(ox[k]*1.6,0,1));fa=(X[k]>1.6)&(Y[k]<.40)&(NX[k]>.15);oxi=np.where(fa,0,oxi);cz=np.where(fa[:,None],base_*.92,cz);bri=cz.max(1);ne=bri<45;f_=(.75*(1-oxi))[:,None];cz=cz*(1-f_)+base_*(bri/base_.max())[:,None]*f_
        m=(1-oxi)*(~ne);o[k]=np.clip(lin(np.clip(cz,0,250))/((1-m)[:,None]+m[:,None]*lin(base_)/lin(GRIS)),0,1);mk[k]=m;g[k]=.40*(1-oxi)+.06
        di_=np.array((96,70,46.) if CHA else base_*.82);qq=np.clip((q[di]*.6+q2[di]*.8-.55)*1.5,0,.9)[:,None];o[di]=lin(np.clip((di_*(1-qq)+np.array((88,54,38))*qq)*rd[:,None],0,255));g[di]=.12
    o[vid]=lin(np.array((34,40,47)))*(1+.5*np.clip((Y[vid]-1.15)*3,-.4,.6))[:,None];g[vid]=1;mk[vid]=0
    re=~az&~arco&~dentro&~vid&~bajo&(mk==0);cr=re&(v>82)&(sat<.20)&((X>1.85)|(X<-1.9)|(Y>.55))
    if NUEVA: o[cr]=lin(np.clip(gr[cr]*1.30,70,236));g[cr]=.78
    else:
        o[cr]=lin(np.clip(gr[cr]*1.0,40,190));g[cr]=.35;b=muestra(lam('f'),fx_,fy_);a=np.where((Z<0)[:,None],muestra(lam('l'),lx,ly),muestra(lam('r'),1924-lx,ly));pa=re&(X>1.72)&(fy_>872)&(fy_<978)&(sat<.35)&(v>50);o[pa]=lin(np.clip(np.where((np.abs(NZ)>.8)[:,None],a,b)[pa],20,215));g[pa]=.30
    o[arco|bajo]=lin(np.array((24,24,25.) if NUEVA else (30,27,24.)))*(.7+.6*rng.random(((arco|bajo).sum(),1)));mk[arco|bajo]=0;g[arco|bajo]=.05
    os_=re&~cr&(v<=82);o[os_]*=.9;g[os_]=.15
    na=re&(R>B*1.9)&(R>90)&(sat>.5)&((X>1.5)|(X<-1.8));o[na]=lin(np.clip(s[na]*[1.08,1.,.8],0,245));g[na]=.7;em[na]=np.where((X[na]>1.8)&(NX[na]>.3),.35,.18);mk[na]=0
    return o,g,mk,em
M.reserva(1400);print('mano',{k:len(v) for k,v in M.EX.items()})
M.hornea(dens,pinta,(820,780,740,700,660,620,580,540,500,460,420,380,340,300,260,220),.34)
R_=lambda v:[round(float(a),4) for a in v]
M.guarda(OUT,dict(negra=True,luces=1,wheel=dict(r=RY,pos=[R_((x,RY,s*ZW)) for x in(XF,XT) for s in(1,-1)]),doors=[dict(side=s,hinge=R_((M.LIN[:,0].max(),.6,s*.715))) for s in(1,-1)]),PINT)
