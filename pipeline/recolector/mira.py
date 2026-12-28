# dibuja el resultado armado para revisarlo: python3 mira.py <dir con partes.json> <salida.jpg> [lejos]
import json,sys,numpy as np
from PIL import Image
from ver import dibuja
from concurrent.futures import ProcessPoolExecutor
M=sys.argv[1];q=json.load(open(M+'/partes.json'));meta=json.load(open(M+'/meta.json'));q={k:{a:np.array(b) for a,b in p.items()} for k,p in q.items()}
def arma(lejos):
    b=q['far' if lejos else 'body'];T=[b['P'][b['F']]];U=[b['U'][b['F']]]
    if not lejos:
        for i,(x,y,z) in enumerate(meta['wheel']['pos']): w=q['wheel' if i<2 else 'wheelR'];p=w['P']*[1,1,-1 if i%2 else 1]+[x,y,z];f=w['F'][:,::-1] if i%2 else w['F'];T.append(p[f]);U.append(w['U'][f])
    return np.concatenate(T),np.concatenate(U)
def uno(a): d,an,px,c=a;T,U=arma(len(sys.argv)>3);return Image.fromarray(dibuja(T,U,np.asarray(Image.open(M+'/t.png')).astype(float),d,(0,1,0) if d[1]!=1 or d[0] or d[2] else (0,0,-1),an,px,4e6,c))
J=[((0,0,-1),10.4,(1040,360),(0,1.7,0)),((0,0,1),10.4,(1040,360),(0,1.7,0)),((1,.35,-.8),10,(1000,560),(0,1.6,0)),((-1,.35,-.8),10,(1000,560),(0,1.6,0)),((1,.35,.9),10,(1000,560),(0,1.6,0)),((-1,.5,.35),6,(1000,860),(-3,1.7,0)),((1,0,0),3.6,(760,760),(0,1.75,0)),((-1,0,0),3.6,(760,760),(0,1.75,0))]
if __name__=='__main__':
    with ProcessPoolExecutor(4) as e: r=list(e.map(uno,J))
    c=Image.new('RGB',(2080,2300),'white')
    for im,p in zip(r,((0,0),(1040,0),(0,370),(1040,370),(0,940),(1040,940),(0,1520),(760,1540+260))): c.paste(im.resize((500,500)) if p[1]==1800 else im,p)
    c.save(sys.argv[2],quality=90)
