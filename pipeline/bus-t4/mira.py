import json,sys,numpy as np
from PIL import Image
from ver import dibuja
from concurrent.futures import ProcessPoolExecutor
M=sys.argv[1];q=json.load(open(M+'/partes.json'));meta=json.load(open(M+'/meta.json'))
q={k:{a:np.array(b) for a,b in p.items()} for k,p in q.items()}
def arma(lejos=False,luces=True):
    T=[];U=[];b=q['far' if lejos else 'body'];T.append(b['P'][b['F']]);U.append(b['U'][b['F']])
    for n,x in zip(('wheel','wheelR'),[meta['wheel']['pos'][0][0],meta['wheel']['pos'][2][0]]):
        for s in (1,-1):
            p=q[n]['P'].copy()
            if s<0:p=p*[-1,1,-1]
            T.append((p+[x,meta['wheel']['pos'][0][1],s*meta['wheel']['pos'][0][2]])[q[n]['F']]);U.append(q[n]['U'][q[n]['F']])
    return np.concatenate(T),np.concatenate(U)
def uno(a):
    v,l,d,an,px,c=a;t=np.asarray(Image.open(f'{M}/{v}.png'));T,U=arma(l);return dibuja(T,U,t,d,(0,1,0),an,px,6e6,c)
J=[('t4',0,(-1,0,0),3.3,(900,1100),(0,1.75,0)),('t4',0,(1,0,0),3.3,(900,1100),(0,1.75,0)),('t4',0,(-1,.3,.5),5,(1000,900),(-6,1.75,0)),('t4',0,(1,.3,.5),5,(1000,900),(6,1.75,0))] if len(sys.argv)>3 else [('t4',0,(0,0,1),13.4,(1340,380),(0,1.75,0)),('t4',0,(0,0,-1),13.4,(1340,380),(0,1.75,0)),('t4',0,(1,.35,.8),12,(1000,560),(0,1.7,0)),('t4',0,(-1,.35,-.8),12,(1000,560),(0,1.7,0)),('calle',0,(1,.2,-.9),12,(1000,560),(0,1.7,0)),('t4',1,(1,.35,.8),12,(1000,560),(0,1.7,0))]
if __name__=='__main__':
    with ProcessPoolExecutor(6) as e: r=list(e.map(uno,J))
    c=Image.new('RGB',(2000,2060),'white');
    for i,(im,(x,y)) in enumerate(zip(r,((0,0),(0,380),(0,770),(1000,770),(0,1330),(1000,1330)))): c.paste(Image.fromarray(im),(x,y))
    if len(sys.argv)>3:
        c=Image.new('RGB',(1900,2000));[c.paste(Image.fromarray(r[i]),p) for i,p in enumerate(((0,0),(900,0),(0,1100),(950,1100)))]
    c.save(sys.argv[2])
