# Medidas tomadas en cada modelo ya en metros (valen para los dos lados), y cómo pasa de ahí a la medida final
import numpy as np,os
V=os.environ.get('V','calle');EX4=V=='extremo';A_=lambda *q:np.array(q)
if not EX4:
    ID='m_chevrolet_vitara';XR=((1.1023,.3400),(-1.0461,.3393));RR=.3390;CZ=.681;ARO=.205;ZR=(.560,.815);DENTRO=.722;RAYOS=5
    # contorno de la puerta visto desde el costado: sigue la junta
    LIN=A_((-.455,.411),(.56,.403),(.57,.48),(.58,.58),(.585,.65),(.587,.80),(.586,.90),(.580,1.0),(.572,1.05),(.555,1.10),(.45,1.205),(.30,1.40),(.20,1.515),(.15,1.55),(.10,1.57),(0,1.58),(-.3,1.586),(-.553,1.59),(-.548,1.09),(-.560,1.05),(-.568,.99),(-.565,.93),(-.557,.85),(-.545,.77),(-.53,.67),(-.517,.60),(-.50,.53),(-.485,.47),(-.47,.425))
    HUECO=A_((-.507,1.545),(.10,1.53),(.15,1.50),(.44,1.175),(.36,1.02),(.25,1.02),(.17,1.065),(.10,1.08),(-.49,1.093))  # la ventana de la puerta venía abierta: aquí va el vidrio
    ATRAS=A_((-1.355,1.118),(-1.295,1.565),(-.56,1.580),(-.56,1.108))
    PIEL=([.35,.40,.45,.50,.55,.60,.65,.70,.80,.90,.95,1.0,1.05,1.10,1.15,1.20,1.30,1.40,1.50,1.60,1.66],[.765,.757,.755,.762,.770,.785,.789,.775,.773,.767,.768,.752,.730,.706,.691,.680,.656,.627,.596,.555,.525])
    PARAB=A_((-1,1.125),(.66,1.125),(.50,1.582),(-1,1.590));LUNETA=A_((-1,1.13),(.565,1.13),(.47,1.50),(.44,1.55),(-1,1.585))
    LUNA=A_((-.43,1.150),(.43,1.150),(.483,1.27),(.440,1.455),(.425,1.500),(-.425,1.500),(-.440,1.455),(-.483,1.27))  # y la luna de atrás, igual (z, y)
    LENTES=dict(head=[(1.4,A_((.385,.745),(.59,.745),(.60,.862),(.375,.862)))],tail=[(1.4,A_((.638,.712),(.728,.712),(.728,.805),(.638,.805))),(1.2,A_((-.145,1.558),(.145,1.558),(.145,1.585),(-.145,1.585)))])
    EMBLEMA=(0.,.808,.135,.050);TECHO=(1.585,9.);FRANJA=(.590,.660);ZOCALO=.407
    BISEL=(.57,.6,.765)
else:
    ID='m_chevrolet_vitara_4x4';XR=((1.1172,.3525),(-1.0090,.3523));RR=.3537;CZ=.742;ARO=.200;ZR=(.590,.905);DENTRO=.748;RAYOS=8
    LIN=A_((-.435,.480),(.565,.473),(.573,.56),(.583,.65),(.586,.80),(.584,.90),(.575,1.0),(.565,1.08),(.55,1.12),(.45,1.235),(.30,1.41),(.20,1.505),(.15,1.55),(.10,1.56),(0,1.567),(-.520,1.58),(-.515,1.115),(-.528,1.06),(-.533,1.0),(-.528,.92),(-.52,.85),(-.51,.78),(-.495,.70),(-.48,.63),(-.46,.55),(-.445,.50))
    HUECO=A_((-.472,1.545),(.08,1.53),(.13,1.50),(.43,1.17),(.40,1.065),(.25,1.062),(.16,1.105),(-.465,1.118))
    ATRAS=A_((-1.315,1.135),(-1.265,1.555),(-.54,1.570),(-.54,1.125))
    PIEL=([.42,.45,.50,.55,.60,.65,.70,.75,.80,.90,.95,1.0,1.05,1.10,1.15,1.20,1.30,1.40,1.50,1.60,1.66],[.795,.784,.765,.760,.766,.781,.797,.780,.778,.770,.767,.761,.742,.720,.704,.692,.668,.640,.607,.568,.535])
    PARAB=A_((-1,1.155),(.64,1.150),(.49,1.572),(-1,1.582));LUNETA=A_((-1,1.145),(.58,1.145),(.47,1.52),(.44,1.565),(-1,1.575))
    f=lambda z,y,r:np.c_[z+r*np.cos(np.arange(10)*np.pi/5),y+r*np.sin(np.arange(10)*np.pi/5)]
    LENTES=dict(head=[(1.3,A_((.385,.785),(.59,.785),(.595,.900),(.375,.900))),(1.5,f(.18,.855,.052)),(1.3,f(.468,.658,.024))]+[(0.,f(z,1.752,.056)) for z in(0,.20,.39)],
        tail=[(1.3,A_((.640,.752),(.725,.752),(.725,.850),(.640,.850)))])
    EMBLEMA=(0.,.900,.115,.040);TECHO=(1.585,1.672);FRANJA=(.640,.715);ZOCALO=.477
    BISEL=(.565,.6,.765)
FARO5=(.02,.145,1.655,1.84,.095,.20)  # el extremo salió con cuatro faros en el techo: el quinto, en el medio, es copia del de al lado (x, y, medio ancho y cuánto se corre)
def piel_z(y): return np.interp(y,*PIEL)
def dist(p,L):  # distancia con signo a un contorno (adentro > 0)
    d=np.full(len(p),9.);ins=np.zeros(len(p),bool);n=len(L)
    for i in range(n):
        a,b=L[i],L[(i+1)%n];e=b-a;t=np.clip(((p-a)@e)/(e@e+1e-15),0,1);d=np.minimum(d,np.hypot(*(p-a-t[:,None]*e).T));ins^=((a[1]>p[:,1])!=(b[1]>p[:,1]))&(p[:,0]<e[0]*(p[:,1]-a[1])/(e[1]+1e-15)+a[0])
    return np.where(ins,d,-d)
# ---- a la medida final
RF=.337 if not EX4 else .47                       # radio de la llanta: el extremo, 37 pulgadas
ALZA=.20                                          # lo que sube la suspensión del extremo
def mapa(p):
    q=np.array(p,float);x,y,z=q[...,0],q[...,1],q[...,2]
    if not EX4: q[...,0]=x+np.interp(x,[-1.85,-1.5,-.55,.6],[-.02,-.055,-.055,0]);return q*.9945
    q[...,0]=np.interp(x,[-3,-1.40,-.60,.62,1.42,3],[-3.08,-1.48,-.60,.62,1.50,3.08])   # los arcos, más largos para esas llantas
    ad=np.clip((.62-np.abs(z))/.07,0,1);q[...,1]=y+ALZA*(1-ad)+ad*np.interp(y,[.36,.56],[.118,ALZA]);return q   # los ejes se quedan con las ruedas y los resortes se estiran
def mapa_rueda(p):  # rígida; la del extremo crece más en la goma que en el aro
    q=np.array(p,float);r=np.hypot(q[...,0],q[...,1])
    if not EX4: return q*(RF/RR)
    k=np.interp(r,[0,ARO,RR],[0,ARO*1.16,RF])/np.maximum(r,1e-9);q[...,0]*=k;q[...,1]*=k;q[...,2]*=1.12;return q
def ejes():
    m=mapa(np.array([[x,y,.75] for x,y in XR]));cz=CZ*.9945 if not EX4 else .738;return [(float(a[0]),RF,cz) for a in m]
