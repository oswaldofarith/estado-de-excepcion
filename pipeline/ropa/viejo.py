# el cuerpo de siempre (src/herobody-data.js) y los de Tripo ya preparados (w/<conjunto>), como los usan ajusta.py y arma.py
import json,base64,numpy as np,os
AQUI=os.path.dirname(os.path.abspath(__file__))
def carga(f=AQUI+'/../../src/herobody-data.js'):
    s=open(f).read(); D=json.loads(s[s.index('{'):s.rindex('}')+1]); g=lambda k,T:np.frombuffer(base64.b64decode(D[k]),T)
    n=D['n']; return dict(P=g('pos',np.int16).reshape(n,3)/D['pq'],N=g('nrm',np.int8).reshape(n,3)/127.,U=g('uv',np.uint16).reshape(n,2)/65535.,I=g('idx',np.uint16).reshape(-1,3).astype(int),si=g('si',np.uint8).reshape(n,4).astype(int),sw=g('sw',np.uint8).reshape(n,4)/255.,bones=D['bones'],sole=D['sole'],legk=D['legk'],tex=base64.b64decode(D['tex'].split(',')[1]))
def nuevo(n):
    d=f'w/{n}/'; r=lambda f,T,k:np.fromfile(d+f,T).reshape(-1,k).astype(np.float64)
    return dict(P=r('pos.f32',np.float32,3),N=r('nor.f32',np.float32,3),U=r('uv.f32',np.float32,2),I=np.fromfile(d+'idx.u32',np.uint32).reshape(-1,3).astype(int))
