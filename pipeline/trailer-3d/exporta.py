# partes.json + meta.json + texturas webp para 4-empaca.mjs. uso: exporta.py cabezal|remolque
from base import *
import json,chasis as ch,contenedor as co,corta_ej as ej
def disco(c,no,w,h):   # vidrio plano (rectángulo) para la luz
    no=np.array(no,float);no/=np.linalg.norm(no);a=np.cross((0,1,0),no);a/=np.linalg.norm(a);b=np.cross(no,a);c=np.array(c,float);P=np.array([c-a*w-b*h,c+a*w-b*h,c+a*w+b*h,c-a*w+b*h]);return dict(P=P,N=np.repeat(no[None],4,0),U=np.zeros((4,2)),F=np.array([(0,1,2),(0,2,3)]))
def junta(l):
    o=dict(P=[],N=[],U=[],F=[]);b=0
    for d in l:
        for k in 'PNU': o[k].append(d[k])
        o['F'].append(d['F']+b);b+=len(d['P'])
    return {k:np.concatenate(v) for k,v in o.items()}
m=sys.argv[1];inf=json.load(open(f'{W}/{m}/inf.json'));s=f'{W}/sale-{m}';os.makedirs(s,exist_ok=True)
D=np.load(f'{W}/{"cabezal" if m=="cabezal" else "chasis"}/atlas.npz');g=lambda k:{q:D[f'{k}_{q}'] for q in 'PNUF'}
def rueda(k,e): d=g(k);d['P']=d['P']-np.array([*e,0]);return d
def mueve(d,x=0,y=0,z=0,vuelta=False,es=1):
    P,N=d['P'].copy(),d['N'].copy()
    if es!=1: P[:,:2]*=es
    if vuelta: P[:,[0,2]]*=-1;N[:,[0,2]]*=-1
    return dict(P=P+np.array([x,y,z]),N=N,U=d['U'],F=d['F'])
if m=='cabezal':
    wf,wr=rueda('wf',ej.CAB[0]),rueda('wr',ej.CAB[1]);body,far=g('body'),g('far');EJ=ej.CAB
    f=[far]
    for x,y in EJ:
        w=rueda('wflej',ej.CAB[0]) if x>0 else rueda('wrlej',ej.CAB[1])
        for v in(False,True): f.append(mueve(w,x,.505,0,v))
    pa=dict(body=body,wf=wf,wr=wr,far=junta(f))
    pa['head']=junta([disco((3.94,1.08,zz*sg),(1,0,0),.082,.056) for zz in(.785,.975) for sg in(1,-1)])
    pa['tail']=junta([disco((-3.90,1-(1622-1500)/370.37,zz),(-1,0,0),.05,.05) for zz in(.243,-.243)])
    meta=dict(hitch=[-2.70,1.20],wheel=dict(r=.505,x=[e[0] for e in EJ]),rojo=inf['rojo'])
else:
    c=g('chasis');c['P']=ch.final(c['P']);t=g('trav');l=[c]
    for xf in(-1.57,-.60,1.33,2.15): d=mueve(t,xf-.43,.03);l.append(d)
    xs=[round(float(ch.estira(e[0])),3) for e in ch.EJ];k=.5/.451;w=mueve(rueda('wt',ch.EJ[1]),es=k);far=g('chfar');far['P']=ch.final(far['P']);f=[far];wl=mueve(rueda('wtlej',ch.EJ[1]),es=k)
    for x in xs:
        for v in(False,True): f.append(mueve(wl,x,.5,0,v))
    cs=co.arma(D)
    for q in cs.values(): q['P']=q['P']+np.array([0,ch.PISO,0])
    pa=dict(body=junta(l),wt=w,far=junta(f),**cs)
    xt=float(ch.estira(-4.30));print('cola x',xt)
    pa['tail']=junta([disco((xt-.004,1.20,sg*(zz)),(-1,0,0),.052,.055) for zz in(.868,.988) for sg in(1,-1)])
    meta=dict(perno=5.30,wheel=dict(r=.5,x=xs),piso=ch.PISO,cont=inf['cont'],lcont=round(2*co.LX,3))
A=pa['body']['P'];meta.update(L=round(float(np.ptp(A[:,0])),3),H=round(float(A[:,1].max()),3),x0=round(float(A[:,0].min()),3),x1=round(float(A[:,0].max()),3),tex=True);print(meta)
for k,d in pa.items(): print(k,len(d['F']),len(d['P']),d['P'].min(0).round(2),d['P'].max(0).round(2))
json.dump({k:{q:(np.round(v.astype(float),6).tolist() if q!='F' else v.tolist()) for q,v in d.items()} for k,d in pa.items()},open(s+'/partes.json','w'));json.dump(meta,open(s+'/meta.json','w'))
Image.open(f'{W}/{m}/color.png').save(s+f'/{m}.webp',quality=80,method=6);Image.open(f'{W}/{m}/mascara.png').save(s+f'/{m}-m.webp',quality=60,method=6);print([(x,os.path.getsize(s+'/'+x)//1024) for x in os.listdir(s)])
