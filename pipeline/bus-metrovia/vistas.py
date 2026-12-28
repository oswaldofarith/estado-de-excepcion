import numpy as np
from PIL import Image,ImageDraw,ImageFilter
R='/mnt/project-files/referencias/bus-metrovia/'
S=2
from scipy.optimize import least_squares
from scipy.ndimage import map_coordinates
px=np.array([(395,77),(735,322),(1230,719),(1380,879),(1448,959),(1564,1112),(1880,1562),(1968,1715),(2013,1795),(2072,1890)],float)
g=lambda p,x:(p[0]*x+p[1])/(p[2]*x/1000+1)
r=least_squares(lambda p:g(p,px[:,0])-px[:,1],[1,-300,-.2],loss='soft_l1',f_scale=4); p=r.x
print('x',np.round(g(p,px[:,0])-px[:,1],1)); print([ (q,round(g(p,q))) for q in (795,1502,1917)],'esperado 394,1036,1639')
px=px[np.argsort(px[:,0])]
px[1]=(725,317)
gx=g(p,px[:,0]); inv0=lambda X:(X-p[1])/(p[0]-X*p[2]/1000)
inv=lambda X:inv0(np.interp(X,px[:,1],gx,left=None,right=None)+np.where(X<px[0,1],X-px[0,1],0)+np.where(X>px[-1,1],X-px[-1,1],0))
C=[(73,[(395,103),(1230,95),(1380,93),(2060,87)]),(210,[(395,305),(1230,260),(1380,252),(2000,221)]),(290,[(395,420),(1230,355),(1380,343),(2000,298)]),
(316,[(395,457),(1230,389),(1380,374),(2000,324)]),(322,[(395,468),(1230,397),(1380,382),(1950,331)]),(398,[(705,543),(1230,485),(1380,468),(2000,399),(2072,394)])]
P=[(y,np.polyfit(*np.array(c,float).T,2 if y>80 else 1)) for y,c in C]
for (y,q),(_,c) in zip(P,C): print(y,[round(np.polyval(q,x)-v,1) for x,v in c])
A=Image.open(R+'atras34.png').convert('RGB')
L=Image.open(R+'izquierda.png').convert('RGB')
W,Ht=1983,455
def limpia(im):  # quita cotas azules claras y suelo
    a=np.array(im).astype(int); return a
la=np.array(L)
la[436:]=np.where(False,0,255)
# suelo: negro en y 438..444; reponer base de ruedas
base=np.array(L); yy,xx=np.mgrid[0:Ht,0:W]
rueda=np.zeros((Ht,W),bool)
for cx in (343,946,1588): rueda|=((xx-cx)**2+(yy-376)**2<64.5**2)
fuera=(yy>=403)&~rueda&~(((np.abs(xx-419)<6)|(np.abs(xx-1022)<6)|(np.abs(xx-1663)<6))&(yy<427))&~((yy<408)&(yy>397))
la=base.copy(); la[fuera]=255; la[(yy>=408)&(xx<60)]=255; la[(yy>=383)&(xx>1930)&~rueda]=255
la[(yy>=383)&((xx<75)|(xx>1915))&(la[...,2].astype(int)-la[...,0]>15)&(yy>400)]=255
suelo=(yy>=436)&(yy<446)&rueda; la[suelo]=(38,38,40); la[(yy>439)]=255
Li=Image.fromarray(la)
Li.resize((W*S,Ht*S),Image.LANCZOS).save('/tmp/w/v/bus-izquierda.png')
# derecha
M=np.array(Li.transpose(Image.FLIP_LEFT_RIGHT).resize((W*S,Ht*S),Image.LANCZOS)).astype(float)
yy,xx=np.mgrid[0:Ht*S,0:W*S]/S
xs=inv(xx[0]); ys=np.array([y for y,_ in P],float); G=np.array([np.polyval(q,xs) for _,q in P])
ysrc=np.empty_like(yy)
col=yy[:,0]; k=np.clip(np.searchsorted(ys,col,side='right')-1,0,len(ys)-2); t=((col-ys[k])/(ys[k+1]-ys[k]))[:,None]
ysrc=G[k]*(1-t)+G[k+1]*t
aa=np.array(A).astype(float); w=np.stack([map_coordinates(aa[...,c],[ysrc,np.broadcast_to(xs,yy.shape)],order=1,mode='nearest') for c in range(3)],-1)
Image.fromarray(w.astype('uint8')).save('/tmp/w/v/warp.png')
yy,xx=np.mgrid[0:Ht*S,0:W*S]/S
x1=1889
m=(yy>72)&(yy<398)&(xx>79)&(xx<x1)
for cx in (343,946,1588):
    c=1982-cx; m&=~(((xx-c)**2+(yy-376)**2<82**2)&((np.abs(xx-c)<77)))
# espejo retrovisor
esp=Image.new('L',(W*S,Ht*S)); d=ImageDraw.Draw(esp)
d.polygon([((1982-x)*S,y*S) for x,y in [(94,98),(104,101),(118,113),(123,133),(131,134),(131,160),(127,188),(119,188),(113,170),(113,145),(116,134),(108,120),(94,120)]],fill=255)
m&=~(np.array(esp)>0)
# bajo oblicuo de la cola
m&=~((xx<200)&(yy>382+(xx-77)*0.13))
q=(xx>1035)&(xx<1375)&(yy>50)&(yy<71.5)
yr=67+(yy-50)*(90-67)/21.5
wr=np.stack([map_coordinates(aa[...,c],[yr,np.broadcast_to(xs,yy.shape)],order=1) for c in range(3)],-1)
w[q]=wr[q]; m|=q
mm=np.array(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.2)))[...,None]/255
o=w*mm+M*(1-mm)
# rotulo del aire, sin espejar
t=np.array(L.crop((648,20,820,44)).resize((172*S,24*S),Image.LANCZOS)); x0=1982-820
o[20*S:44*S,x0*S:(x0+172)*S]=t
Image.fromarray(o.clip(0,255).astype('uint8')).save('/tmp/w/v/bus-derecha.png')

# frente y atras: sin cotas, eje ni suelo
def fa(n,ejes,suelo_y,sal,dia):
    a=np.array(Image.open(R+n).convert('RGB')).astype(int); h,w,_=a.shape; y,x=np.mgrid[0:h,0:w]
    lum=a.sum(-1); azul=(a[...,2]-a[...,0]>12)
    # eje: cambiar columnas por las vecinas
    x0,x1=ejes; 
    for yy_ in range(h):
        i=(np.arange(x0,x1)-x0+1)/(x1-x0+1); a[yy_,x0:x1]=(a[yy_,x0-2]*(1-i)[:,None]+a[yy_,x1+1]*i[:,None])
    a[suelo_y:]=255
    for (bx0,by0,bx1,by1) in dia: a[by0:by1,bx0:bx1]=255
    im=Image.fromarray(a.clip(0,255).astype('uint8')).resize((w*3,h*3),Image.LANCZOS); im.save('/tmp/w/v/'+sal); return im
def fa2(n,sal,cota_x,cotas_v,filas):
    a=np.array(Image.open(R+n).convert('RGB')).astype(float); h,w,_=a.shape
    lum=a.sum(-1)
    for y in range(h):
        if any(p<=y<q for p,q in filas): continue
        L0=a[y,208:212].mean(0); R0=a[y,218:222].mean(0)
        for x in range(212,218):
            ref=L0+(R0-L0)*(x-211)/7
            if a[y,x].sum()<ref.sum()-18: a[y,x]=ref
    a[36:48,:cota_x]=255
    for v in cotas_v: a[398:,max(0,v-4):v+4]=np.where(a[398:,max(0,v-4):v+4].sum(-1,keepdims=True)>250,255,a[398:,max(0,v-4):v+4])
    a[439:]=255
    b=a[403:]; b[(b.sum(-1)>330)]=255
    e=Image.new('RGB',(w+0,h),'white'); e.paste(Image.fromarray(a.clip(0,255).astype('uint8')))
    e.resize((w*3,h*3),Image.LANCZOS).save('/tmp/w/v/'+sal)
fa2('frente.png','bus-frente.png',69,(39,391,74,355),[(66,297)])
fa2('atras.png','bus-atras.png',58,(38,390),[(150,172),(236,266),(272,295),(304,330)])
