# Medidas tomadas en el modelo ya en metros (valen para los dos lados), y cómo pasa de ahí a la medida final
import numpy as np
A_=lambda *q:np.array(q);ID='m_chevrolet_impala_64'
XR=((1.7705,.350),(-1.2590,.350));RR=.345;CZ=.805;ARO=.187;ZR=(.60,.922)
# ---- la rueda, torneada con el perfil medido en la de Tripo (radio, z): tapacubos con su plato y su canal, aro y caucho
PERFIL=A_((.010,.9060),(.039,.9050),(.046,.8985),(.060,.9065),(.071,.9000),(.105,.8950),(.138,.8865),(.149,.8690),(.175,.8690),(.1795,.8780),(.1860,.8775),(.1925,.8640),(.204,.8960),(.2235,.9070),(.2480,.9125),(.285,.9125),(.308,.9000),(.328,.8770),(.341,.8480),(.345,.8250),(.345,.7650),(.336,.7270),(.312,.7040),(.240,.6960))
RANURAS=12   # las ranuras del aro, alrededor del tapacubos
# contorno de la puerta visto desde el costado: sigue la junta, y arriba el marco cromado de los vidrios
LIN=A_((-.270,.356),(.10,.354),(.45,.350),(.80,.347),(.947,.346),(.948,.50),(.949,.70),(.950,.85),(.950,.945),(.925,.975),(.893,1.004),(.850,1.040),(.750,1.130),(.640,1.230),(.545,1.322),(.505,1.350),(.25,1.358),(.0,1.361),(-.20,1.359),(-.308,1.356),(-.297,1.20),(-.281,1.012),(-.300,.975),(-.314,.935),(-.316,.80),(-.318,.60),(-.319,.43),(-.308,.382))
VIDRIOS=[A_((-.260,1.014),(-.284,1.342),(.0,1.346),(.25,1.344),(.497,1.337),(.545,1.130),(.580,1.014)),  # el de la puerta, la aleta y el de atrás
    A_((.522,1.318),(.560,1.130),(.600,1.014),(.828,1.014),(.700,1.140),(.590,1.245)),
    A_((-.832,1.014),(-.690,1.190),(-.605,1.285),(-.540,1.322),(-.440,1.337),(-.325,1.342),(-.302,1.014))]
PIEL=([.20,.25,.30,.35,.40,.45,.50,.55,.60,.65,.70,.75,.80,.85,.90,.95,1.0,1.05,1.10,1.15,1.20,1.25,1.30,1.35,1.40,1.45],[.918,.925,.955,.962,.975,.985,.995,1.008,1.0,1.002,1.003,1.006,1.003,.985,.963,.935,.850,.816,.812,.805,.798,.790,.777,.765,.750,.700])
# ---- lo que va dibujado, visto de frente o de atrás en (|z|, y)
MARCO=A_((-.01,.846),(.45,.842),(.49,.852),(.525,.868),(.56,.8745),(.72,.8745),(.84,.868),(.895,.847),(.935,.795),(.952,.725),(.945,.655),(.915,.605),(.865,.573),(.80,.560),(.50,.556),(-.01,.552))  # el marco cromado de la parrilla, por fuera
BOCA=A_((-.01,.788),(.475,.787),(.498,.805),(.530,.835),(.560,.848),(.72,.848),(.835,.842),(.880,.825),(.912,.785),(.928,.725),(.922,.665),(.897,.620),(.855,.594),(.80,.585),(-.01,.583))            # y por dentro
FAROS=((.6055,.7150),(.7990,.7130));RFA=.0935
BARRAS=(0,.131,.246,.358,.475)     # los parales de la parrilla
CUARTO=A_((.626,.413),(.788,.413),(.792,.418),(.792,.446),(.788,.451),(.630,.451),(.626,.446))   # los cuartos de la defensa
LUCES=((.8005,.6920),(.6245,.6920),(.4420,.6920));RLU=.067   # roja, blanca (retro), roja
def circ(c,r,n=20): t=np.arange(n)*2*np.pi/n;return np.c_[c[0]+r*np.cos(t),c[1]+r*np.sin(t)]
LENTES=dict(head=[(2.3,circ(c,.070)) for c in FAROS],tail=[(2.4,circ(LUCES[i],.056)) for i in(0,2)])
BISEL=(.93,.6,.965);ZOCALO=.235
def piel_z(y): return np.interp(y,*PIEL)
def dist(p,L):  # distancia con signo a un contorno (adentro > 0)
    d=np.full(len(p),9.);ins=np.zeros(len(p),bool);n=len(L)
    for i in range(n):
        a,b=L[i],L[(i+1)%n];e=b-a;t=np.clip(((p-a)@e)/(e@e+1e-15),0,1);d=np.minimum(d,np.hypot(*(p-a-t[:,None]*e).T));ins^=((a[1]>p[:,1])!=(b[1]>p[:,1]))&(p[:,0]<e[0]*(p[:,1]-a[1])/(e[1]+1e-15)+a[0])
    return np.where(ins,d,-d)
def farol(AY,r=RFA): return np.min([np.hypot(*(AY-c).T) for c in FAROS],0)-r      # distancia al aro del faro más cercano (adentro < 0)
def reja(AY): return np.minimum(dist(AY,BOCA),farol(AY))                          # el fondo de la parrilla: la boca menos los faros
# ---- a la medida de fábrica: 5,331 × 2,022 (sin espejos) × 1,410 m; llantas 7.75-14 de 66 cm con el carro encima
RF=.332
def mapa(p): q=np.array(p,float);q[...,1]*=.9378;q[...,2]*=.9965;return q
def mapa_rueda(p): q=np.array(p,float);q[...,:2]*=RF/RR;return q
def ejes(): return [(float(XR[0][0]),RF,.794),(float(XR[1][0]),RF,.7925)]
