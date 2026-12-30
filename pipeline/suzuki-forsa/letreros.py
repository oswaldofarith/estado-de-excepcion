# Los nombres de atrás (en la lámina salen a medio escribir: aquí van bien escritos), como los traía el carro: letras plateadas inclinadas.
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
from medidas import TUN
def letra(t,claro=(214,216,220)):
    f=ImageFont.truetype('/usr/share/fonts/opentype/inter/InterDisplay-ExtraBoldItalic.otf',150);sep=14;x=20;im=Image.new('L',(1400,220),0);d=ImageDraw.Draw(im)
    for c in t: d.text((x,20),c,255,font=f);x+=d.textlength(c,font=f)+sep
    a=np.asarray(im);ys,xs=np.nonzero(a>40);a=a[max(0,ys.min()-8):ys.max()+9,max(0,xs.min()-8):xs.max()+9];b=np.asarray(Image.fromarray(a).filter(ImageFilter.MaxFilter(9))).astype(float)/255;a=a.astype(float)/255
    k=np.linspace(1.08,.80,len(a))[:,None,None];return np.dstack([np.clip(np.array(claro)*k,0,250)/255*a[...,None]+.06*(1-a[...,None]),np.maximum(a,b*(.8 if claro[0]>99 else 0))]).astype(np.float32)
def todos():  # vista, centro (z o x, y), ancho en metros, imagen RGBA 0..1
    if TUN: return [('atras',-.375,.790,.150,letra('FORSA'))]
    return [('atras',-.375,.822,.165,letra('SUZUKI',(46,47,50))),('atras',.375,.822,.150,letra('FORSA',(46,47,50)))]
