# dibujos propios de la camiseta amarilla: MARMOTA 15 atrás y un escudo inventado (una marmota no: solo franjas y una estrella)
import numpy as np; from PIL import Image,ImageDraw,ImageFont
FT='/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf'
def espalda(S=1440):
    im=Image.new('RGBA',(S,S),(34,31,28,0));f=ImageFont.truetype(FT,190);t='MARMOTA';d=ImageDraw.Draw(im)
    an=[d.textlength(c,font=f)*.8+8 for c in t];tot=sum(an);R=1900;x=-tot/2 # letras en arco
    for c,w in zip(t,an):
        a=(x+w/2)/R;g=Image.new('RGBA',(300,300),(34,31,28,0));ImageDraw.Draw(g).text((150,150),c,font=f,fill=(34,31,28,255),anchor='mm');g=g.resize((240,300)).crop((-30,0,270,300)).rotate(-np.degrees(a),Image.BICUBIC);im.alpha_composite(g,(int(S/2+R*np.sin(a)-150),int(250+R*(1-np.cos(a))-150)));x+=w
    n=Image.new('RGBA',(1400,1400),(34,31,28,0));ImageDraw.Draw(n).text((700,700),'15',font=ImageFont.truetype(FT,900),fill=(34,31,28,255),anchor='mm');b=n.getbbox();n=n.crop(b).resize((780,860),Image.LANCZOS);im.alpha_composite(n,((S-780)//2,470))
    return np.asarray(im)
def escudo(W=310,H=370):
    k=4;im=Image.new('RGBA',(W*k,H*k),(0,0,0,0));d=ImageDraw.Draw(im)
    def forma(m,col):
        a,b,c,e=m*k,m*k,(W-m)*k,(H-m)*k;h=(e-b);p=[(a,b),(c,b),(c,b+h*.55)]
        for t in np.linspace(0,1,24):p.append((c-(c-a)/2*t**1.0*1,b+h*(.55+.45*np.sin(t*np.pi/2))))
        for t in np.linspace(1,0,24):p.append((a+(c-a)/2*t,b+h*(.55+.45*np.sin(t*np.pi/2))))
        d.polygon(p,fill=col);return p
    forma(4,(28,26,25,255));p=forma(22,(238,190,36,255))
    msk=Image.new('L',im.size,0);ImageDraw.Draw(msk).polygon(p,fill=255);fr=Image.new('RGBA',im.size,(0,0,0,0));g=ImageDraw.Draw(fr)
    for i in range(5):
        if i%2:g.rectangle([(22+i*53.2)*k,130*k,(22+(i+1)*53.2)*k,H*k],fill=(28,26,25,255))
    g.rectangle([0,112*k,W*k,136*k],fill=(186,32,38,255));im.paste(fr,(0,0),Image.composite(fr.split()[3],Image.new('L',im.size,0),msk))
    c=(W/2*k,70*k);d.polygon([(c[0]+(38 if i%2==0 else 16)*k*np.sin(i*np.pi/5),c[1]-(38 if i%2==0 else 16)*k*np.cos(i*np.pi/5)) for i in range(10)],fill=(186,32,38,255))
    return np.asarray(im.resize((W,H),Image.LANCZOS))
