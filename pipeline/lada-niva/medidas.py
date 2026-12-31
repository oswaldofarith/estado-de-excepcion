# Medidas tomadas en el modelo ya en metros (valen para los dos lados), y cómo pasa de ahí a la medida final
import numpy as np
A_=lambda *q:np.array(q);ID='m_lada_niva'
XR=((1.1650,.3435),(-1.0434,.3517));RR=.348;CZ=.6915;ARO=.222;ZR=(.602,.800)
# la rueda se tornea con el perfil medido en la de Tripo (radio, z): tapa, disco, aro y caucho; los 5 pernos y los 12 huecos van dibujados
PERFIL=A_((0,.7875),(.030,.7835),(.041,.781),(.046,.773),(.062,.771),(.085,.769),(.094,.777),(.106,.784),(.126,.785),(.141,.777),(.157,.766),(.172,.754),(.181,.742),(.186,.765),(.205,.767),(.213,.773),(.222,.775),(.226,.769),(.237,.779),(.262,.782),(.286,.780),(.306,.776),(.325,.766),(.339,.751),(.3475,.730),(.3480,.655),(.338,.628),(.318,.615),(.285,.607),(.240,.608))
PERNOS=[(.073,np.radians(90+72*i)) for i in range(5)];HUECOS=[(.160,np.radians(15+30*i)) for i in range(12)]
# contorno de la puerta visto desde el costado: sigue la junta
LIN=A_((-.30,.482),(0,.480),(.30,.479),(.47,.479),(.495,.484),(.518,.499),(.535,.525),(.545,.565),(.548,.65),(.549,.80),(.548,.92),(.546,1.0),(.542,1.07),(.533,1.10),(.455,1.195),(.37,1.297),(.29,1.40),(.22,1.497),(.18,1.532),(.13,1.553),(.06,1.563),(-.10,1.569),(-.433,1.574),(-.434,1.35),(-.434,1.10),(-.438,1.03),(-.441,.90),(-.441,.80),(-.438,.70),(-.430,.61),(-.415,.555),(-.392,.518),(-.355,.493))
HUECO=A_((-.36,1.145),(-.372,1.17),(-.385,1.49),(-.375,1.52),(-.345,1.534),(0,1.528),(.12,1.512),(.165,1.492),(.40,1.205),(.345,1.137),(.0,1.139))  # el vidrio de la puerta con su aleta
ATRAS=A_((-1.215,1.147),(-1.262,1.165),(-1.283,1.205),(-1.275,1.255),(-1.185,1.480),(-1.150,1.520),(-1.095,1.536),(-.52,1.536),(-.485,1.520),(-.470,1.480),(-.470,1.19),(-.480,1.155),(-.515,1.143))
PIEL=([.35,.40,.45,.50,.55,.60,.65,.70,.75,.80,.85,.90,.95,1.0,1.05,1.10,1.15,1.20,1.25,1.30,1.35,1.40,1.45,1.50,1.55,1.60,1.65],[.690,.708,.740,.766,.782,.793,.802,.807,.810,.811,.809,.807,.802,.796,.790,.752,.721,.711,.704,.697,.689,.681,.672,.668,.663,.645,.54])
PARAB=A_((-1,1.12),(.70,1.12),(.655,1.57),(-1,1.61));LUNETA=A_((-1,1.155),(.57,1.155),(.515,1.545),(-1,1.565))  # (|z|, y)
def _faro(z,y,r,n=14): t=np.arange(n)*2*np.pi/n;return np.c_[z+r*np.cos(t),y+r*np.sin(t)]
LENTES=dict(head=[(1.5,_faro(.559,.740,.078)),(1.5,A_((.470,.905),(.530,.905),(.530,.955),(.470,.955)))],
    tail=[(1.5,A_((.362,.718),(.434,.718),(.434,.832),(.362,.832))),(1.5,A_((.434,.804),(.554,.804),(.554,.832),(.434,.832))),(1.5,A_((.434,.718),(.554,.718),(.554,.752),(.434,.752)))])
BISEL=(.535,.6,.785);ZOCALO=.445
# la parrilla: Tripo la hizo con pedazos chuecos; va una tapa lisa en el mismo sitio, con las barras dibujadas como en la lámina
PARRI=(.424,.638,.854)   # medio ancho, y de abajo, y de arriba
def parri_x(z,y): return 1.7245-.014*(z/.42)**2+.05*(y-.75)
def barras(z,y):  # 0 fondo, 1 barra
    w,y0,y1=PARRI;h=(y1-y)/(y1-y0);d=np.abs(h[:,None]-(.130+np.arange(7)*.1277)).min(1)*(y1-y0);b=d<.0042
    b|=np.abs(np.abs(z)[:,None]-A_(.145,.290)).min(1)<.0033;b|=(np.abs(z)<.010)&((h<.17)|(h>.70));return b
def piel_z(y): return np.interp(y,*PIEL)
def dist(p,L):  # distancia con signo a un contorno (adentro > 0)
    d=np.full(len(p),9.);ins=np.zeros(len(p),bool);n=len(L)
    for i in range(n):
        a,b=L[i],L[(i+1)%n];e=b-a;t=np.clip(((p-a)@e)/(e@e+1e-15),0,1);d=np.minimum(d,np.hypot(*(p-a-t[:,None]*e).T));ins^=((a[1]>p[:,1])!=(b[1]>p[:,1]))&(p[:,0]<e[0]*(p[:,1]-a[1])/(e[1]+1e-15)+a[0])
    return np.where(ins,d,-d)
# ---- a la medida final: 3,72 × 1,68 × 1,64 m y llantas 175/80 R16
RF=.343
def mapa(p): q=np.array(p,float);q[...,1]*=.9745;q[...,2]*=1.004;return q
def mapa_rueda(p): q=np.array(p,float);q[...,:2]*=RF/RR;return q
def ejes(): return [(float(x),RF,CZ*1.004) for x,_ in XR]
