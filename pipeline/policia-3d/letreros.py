# Los letreros de la hoja, dibujados a mano para que se lean nítidos y al derecho en los dos lados. Cada uno es una imagen de 1000 px por
# metro (por S). Las letras cuadradas de «POLICÍA» y «ECUADOR» se arman con trazos. No van la marca ni el modelo de la camioneta ni el
# texto de las llantas (en la hoja sale ilegible).
import numpy as np
from PIL import Image,ImageDraw,ImageFont
K=1000;S=4;FI='/usr/share/fonts/opentype/inter/';AZ=(24,64,140);BL=(240,242,244)
Q=600  # puntos por alto de letra al dibujar
def _hoja(w,h=1.): return Image.new('L',(round(w*Q),round(h*Q)))
def _r(d,x0,y0,x1,y1,f=255,r=0,e=(1,1,1,1)): d.rounded_rectangle([x0*Q,y0*Q,x1*Q-1,y1*Q-1],r*Q,fill=f,corners=tuple(map(bool,e)))
def letra(c):  # alto 1; h y v son el grueso de los trazos acostados y parados
    h,v=.205,.245;A={'P':1.13,'O':1.26,'L':1.0,'I':.25,'C':1.2,'E':1.08,'U':1.2,'D':1.2,'R':1.16}
    if c=='Í': g=_hoja(.42,1.);d=ImageDraw.Draw(g);_r(d,0,0,.25,1);return g
    if c=='A':
        w=1.36;g=_hoja(w);d=ImageDraw.Draw(g);p=lambda *V:[(x*Q,y*Q) for x,y in V];d.polygon(p((0,1),(.50,0),(.86,0),(w,1),(w-.285,1),(w-.375,.81),(.375,.81),(.285,1)),fill=255);d.polygon(p((.465,.625),(.68,.20),(.895,.625)),fill=0);return g
    w=A[c];g=_hoja(w);d=ImageDraw.Draw(g)
    if c=='I': _r(d,0,0,w,1)
    if c in'OCDU':
        e=dict(O=(1,1,1,1),C=(1,1,1,1),D=(0,1,1,0),U=(0,0,1,1))[c];_r(d,0,0,w,1,255,.26,e);_r(d,v,h,w-v,1-h,0,.075,e)
        if c=='C': _r(d,w-v-.01,.365,w,.635,0)
        if c=='U': _r(d,v,0,w-v,.5,0)
    if c in'PR':
        a=.70 if c=='P' else .68;_r(d,0,0,w,a,255,.22,(0,1,1,0));_r(d,v,h,w-v,a-.19,0,.06,(0,1,1,0));_r(d,0,0,v,1)
        if c=='R': d.polygon([(x*Q,y*Q) for x,y in((.50,.6),(.82,.6),(w,1),(w-.31,1))],fill=255)
    if c in'LE':
        _r(d,0,0,v,1);_r(d,0,1-h,w,1)
        if c=='E': _r(d,0,0,w,h);_r(d,0,.405,w-.06,.595)
    return g
def palabra(t,alto,ancho,col,sep=.135):  # la tilde sube .24 por encima; devuelve la imagen y cuánto sube
    G=[letra(c) for c in t];an=[(.25*Q if c=='Í' else g.width) for c,g in zip(t,G)];su=.27 if 'Í' in t else 0;W=int(sum(an)+sep*Q*(len(t)-1));im=Image.new('L',(W+2,round((1+su)*Q)));x=0
    for c,g,a in zip(t,G,an):
        im.paste(255,(round(x),round(su*Q)),g)
        if c=='Í': ImageDraw.Draw(im).polygon([(x+q*Q,y*Q) for q,y in((.02,.20),(.13,.0),(.43,.0),(.24,.20))],fill=255)
        x+=a+sep*Q
    im=im.resize((round(ancho*K*S),round(alto*(1+su)*K*S)),Image.LANCZOS);r=Image.new('RGBA',im.size,col+(0,));r.putalpha(im);return r,su*alto
def texto(t,f,alto,ancho=None,col=AZ,tr=0):
    fo=ImageFont.truetype(f,400);x=0;im=Image.new('L',(400*len(t)+400,700));d=ImageDraw.Draw(im)
    for c in t: d.text((100+x,100),c,255,font=fo);x+=fo.getlength(c)+tr*400
    im=im.crop(im.getbbox());h=round(alto*K*S);w=round(ancho*K*S) if ancho else round(im.width*h/im.height);a=im.resize((w,h),Image.LANCZOS);r=Image.new('RGBA',a.size,col+(0,));r.putalpha(a);return r
def hoja(w,h,c=(255,255,255,0)): return Image.new('RGBA',(round(w*K*S),round(h*K*S)),c)
def pon(im,t,x,y): im.alpha_composite(t,(round(x*K*S),round(y*K*S)))
def par(alto,ancho,col,a2,w2,baja):  # POLICÍA con ECUADOR debajo, alineado a la derecha; la y de la imagen empieza en la tilde
    a,su=palabra('POLICÍA',alto,ancho,col);b,_=palabra('ECUADOR',a2,w2,col);im=hoja(ancho+.004,su+baja+a2+.002,col+(0,));pon(im,a,0,0);pon(im,b,ancho-w2,su+baja);return im,su
def telefono():  # el auricular y el 911
    im=hoja(.29,.115,AZ+(0,));n=900;g=Image.new('L',(n,n));d=ImageDraw.Draw(g);c=(610,450);R=360
    d.arc([c[0]-R,c[1]-R,c[0]+R,c[1]+R],125,235,fill=255,width=105)
    for s in(-1,1):
        a=np.radians(180-s*46);x,y=c[0]+np.cos(a)*(R-95),c[1]+np.sin(a)*(R-95);u=np.array([np.cos(a),np.sin(a)]);v=np.array([-u[1],u[0]]);p=np.array([x,y]);V=[p+u*k*95+v*m*82 for k,m in((1,1),(-1,1),(-1,-1),(1,-1))]
        d.polygon([tuple(z) for z in V],fill=255);[d.ellipse([z[0]-22,z[1]-22,z[0]+22,z[1]+22],fill=255) for z in V];d.line([tuple(z) for z in V+V[:1]],fill=255,width=44)
    g=g.rotate(14,resample=Image.BICUBIC);g=g.crop(g.getbbox());h=round(.110*K*S);g=g.resize((round(g.width*h/g.height),h),Image.LANCZOS);t=Image.new('RGBA',g.size,AZ+(0,));t.putalpha(g);pon(im,t,.012,.002)
    pon(im,texto('911',FI+'InterDisplay-ExtraBold.otf',.098,.178,tr=.02),.108,.0085);return im
def placa():
    w,h=.424,.170;im=hoja(w,h,(14,14,15,255));d=ImageDraw.Draw(im);q=K*S;R=lambda m,c,r:d.rounded_rectangle([m*q,m*q,(w-m)*q,(h-m)*q],r*q,fill=c)
    R(.004,(236,148,34,255),.012);R(.009,(26,22,18,255),.010);R(.0115,(240,154,38,255),.008);n=(24,20,18)
    t=texto('ECUADOR',FI+'Inter-SemiBold.otf',.021,.142,n);pon(im,t,w/2-.071,.021);pon(im,texto('MEA-3916',FI+'Inter-SemiBold.otf',.083,.352,n,.02),w/2-.176,.057)
    for x in(.055,w-.055): d.ellipse([(x-.006)*q,.026*q,(x+.006)*q,.038*q],fill=(150,96,30,255))
    return im
# vista, centro (x o z, y; en el capó, x), imagen. El renglón de abajo queda alineado a la derecha, como en la hoja
def todos():
    L=[];a,su=par(.179,1.333,AZ,.064,.636,.210);H=a.height/K/S;y=.965+su-H/2;t=telefono()
    for v in('izq','der'): L+=[(v,.1695,y,a),(v,-2.12,1.036,t)]
    b,su=par(.114,.892,AZ,.048,.428,.142);H=b.height/K/S;L+=[('atras',0.,1.115+su-H/2,b)]
    c,su=par(.185,1.06,BL,.066,.50,.215);H=c.height/K/S;L+=[('capo',1.905-su+H/2,0.,c)]
    L+=[('frente',.014,.6255,placa()),('atras',-.0095,.6425,placa())];return [(v,x,y,np.asarray(im).astype(np.float32)/255) for v,x,y,im in L]
if __name__=='__main__':
    import sys
    c=Image.new('RGB',(1500,1500),(205,208,210));y=15
    for v,_,_,im in todos():
        im=Image.fromarray((im*255).astype('u1'));f=1400/max(im.width,3200);im=im.resize((int(im.width*f),int(im.height*f)),Image.LANCZOS)
        if v=='capo': c.paste((40,80,160),(0,y-5,1500,y+im.height+5))
        if v!='der': c.paste(im,(20,y),im);y+=im.height+18
    c.save(sys.argv[1])
