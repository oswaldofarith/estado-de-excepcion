# 3) la vista limpia del frente, llevada punto por punto sobre el modelo (flujo óptico) para que la fachada quede nítida
import numpy as np,cv2,sys;from ras import _r,cam
from PIL import Image
G=220;W,H=int(9*G),int(13*G) # x -4.5..4.5, y -.2..12.8
def pinta(P,UV,F,T,g=G):
    X=(P[:,0]+4.5)*g;Y=(12.8-P[:,1])*g;h,w=int(13*g),int(9*g);im=np.zeros((h,w,3));im[:]=255;zb=np.full((h,w),-1e9);ids=np.full((h,w),-1,'i4')
    _r(X,Y,P[:,2].astype('f8'),UV[:,0].astype('f8'),UV[:,1].astype('f8'),F,np.ones(len(P)),T,im,zb,ids,False);return im,zb
if __name__=='__main__':
    d=np.load('casa.npz');P,UV,F=d['P'],d['UV'].astype('f8'),d['F'];T=np.asarray(Image.open('tex0.png'))
    im,zb=pinta(P,UV,F,T);im=im.clip(0,255).astype('u1');np.save('zb.npy',zb.astype('f4'))
    g=np.asarray(Image.open('gf.png').convert('RGB'));m=(g.min(2)<235);m=cv2.morphologyEx(m.astype('u1'),cv2.MORPH_OPEN,np.ones((9,9)));ys,xs=np.nonzero(m);a=(xs.min(),ys.min(),xs.max(),ys.max())
    ys,xs=np.nonzero(zb>-1e8);b=(xs.min(),ys.min(),xs.max(),ys.max());print(a,b)
    sx=(a[2]-a[0])/(b[2]-b[0]);sy=(a[3]-a[1])/(b[3]-b[1]);yy,xx=np.mgrid[0:H,0:W].astype('f4');mx=(xx-b[0])*sx+a[0];my=(yy-b[1])*sy+a[1];print(sx,sy)
    k=cv2.GaussianBlur(g,(0,0),max(sx,sy)*.3)
    c=cv2.remap(k,mx.astype('f4'),my.astype('f4'),cv2.INTER_CUBIC,borderValue=(255,)*3)
    q=lambda u:cv2.cvtColor(u,cv2.COLOR_RGB2GRAY);fl=None
    f=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM);f.setFinestScale(2);f.setPatchSize(16);f.setPatchStride(6);f.setVariationalRefinementIterations(8)
    s=.5;A=cv2.resize(q(im),None,fx=s,fy=s,interpolation=3);B=cv2.resize(q(c),None,fx=s,fy=s,interpolation=3);u=f.calc(A,B,None)
    zz=cv2.resize(zb.astype('f4').clip(-30,1),None,fx=s,fy=s,interpolation=0);pl=(zz>-.75).astype('f4');u5=cv2.GaussianBlur(u,(0,0),5)
    sg=22;den=cv2.GaussianBlur(pl,(0,0),sg)+1e-4;us=np.stack([cv2.GaussianBlur(np.median(np.stack([u[...,i],cv2.blur(u[...,i],(25,25)),u5[...,i]]),0)*pl,(0,0),sg)/den for i in(0,1)],-1);u=np.where(pl[...,None]>0,us,u5);u=cv2.resize(u,(W,H))/s;print('mov px',np.percentile(np.abs(u),[50,90,99]))
    x2,y2=xx+u[...,0],yy+u[...,1];w=cv2.remap(k,((x2-b[0])*sx+a[0]).astype('f4'),((y2-b[1])*sy+a[1]).astype('f4'),cv2.INTER_CUBIC,borderValue=(255,)*3)
    # diferencia suavizada: donde no calza, se queda el dibujo de Tripo
    L=lambda v:cv2.GaussianBlur(v.astype('f4'),(0,0),5);e=np.abs(L(im)-L(w)).mean(2);print('dif',np.percentile(e[zb>-1e8],[50,80,90,97]))
    z=zb.astype('f4').clip(-30,1);sal=cv2.dilate(z,np.ones((9,9)))-cv2.erode(z,np.ones((9,9)));liso=sal<.16
    bl=cv2.dilate((cv2.erode(w,np.ones((3,3))).min(2)>246).astype('u1'),np.ones((5,5)));lim=np.where(liso|(z>-.75),75,32);conf=np.clip((lim-e)/14,0,1)*(1-bl*(z<-30+1e-3));conf[zb<-1e8]=0
    fuera=cv2.dilate((cv2.remap((g.min(2)<246).astype('u1')*255,((x2-b[0])*sx+a[0]).astype('f4'),((y2-b[1])*sy+a[1]).astype('f4'),cv2.INTER_LINEAR)<200).astype('u1'),np.ones((1,1)));n_,lb=cv2.connectedComponents(fuera);ex=lb==lb[2,2];conf[cv2.dilate(ex.astype('u1'),np.ones((5,5)))>0]=0;conf=cv2.GaussianBlur(conf,(0,0),3)
    # tono: el de Tripo en lo grueso
    np.savez('frente.npz',w=w,conf=conf.astype('f4'));Image.fromarray(np.concatenate([im,w,np.repeat((conf*255).astype('u1')[...,None],3,2)],1)).save('fr.png')
    a_=(200,1650);Image.fromarray(np.concatenate([im[1650:2650,200:1100],w[1650:2650,200:1100]],1)).save('fr2.png')
