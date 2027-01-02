# Medidas tomadas en la lámina (3,18 mm por punto, con 2,121 m entre ejes) y en el modelo ya en metros (base.py)
import numpy as np
A_=lambda *q:np.array(q);ID='m_jeep_cj_5_v8'
RF=.40;XF=2.121/2;XR=((XF,RF),(-XF,RF));CZ=.703            # llanta de lodo de 80 cm y 30 cm de ancho; el centro de la banda a 70,3 cm
ARO=.209;CUBO=.100                                         # hasta dónde llega el aro, y el plato del centro
# la rueda se tornea (radio, z desde el centro de la banda): del plato al aro, el caucho y por dentro
PERFIL=A_((.100,.046),(.112,.049),(.130,.055),(.145,.060),(.152,.056),(.157,.030),(.167,.030),(.171,.066),(.185,.078),(.189,.094),(.203,.101),(.209,.102),(.212,.096),(.228,.124),(.255,.139),(.290,.144),(.325,.142),(.352,.136),(.368,.131))
HOMBRO=A_((.368,.131),(.388,.124),(.399,.100),(.40,.050),(.40,0),(.40,-.050),(.399,-.100),(.388,-.124),(.368,-.131))   # la banda de rodadura, con su dibujo repetido
ATRASR=A_((.368,-.131),(.290,-.144),(.230,-.124),(.200,-.075),(.0001,-.040))
PLATOF=A_((.0001,.104),(.034,.102),(.040,.095),(.043,.070),(.060,.066),(.078,.062),(.084,.050),(.100,.046))   # adelante: el cubo de tracción, oscuro
PLATOR=A_((.0001,.096),(.030,.094),(.040,.086),(.044,.068),(.060,.066),(.078,.062),(.084,.050),(.100,.046))   # atrás y la de repuesto: tapa plateada
REP=(-1.853,1.035,0)   # la de repuesto: centro de la banda (x, y, z)
def _c(z,y,r,n=14): t=np.arange(n)*2*np.pi/n;return np.c_[z+r*np.cos(t),y+r*np.sin(t)]
FARO=(.347,1.032,.090);DIREC=(.316,.822,.050);CALAVERA=(.570,.942,.056)
LENTES=dict(head=[(1.36,_c(*FARO)),(1.36,_c(*DIREC,10))],tail=[(1.60,_c(*CALAVERA))])
# el marco del parabrisas: una línea inclinada (x según la altura) y los dos contornos, el de afuera y el del vidrio
PB=dict(y0=1.287,y1=1.795,x=lambda y:.044-.43*(y-1.41),grueso=.050,afuera=(.722,.690),vidrio=(.655,.640),vy=(1.385,1.757))
CHOFER_Z=-.390         # el asiento del conductor y el volante
VOLANTE=dict(c=(-.205,1.300,CHOFER_Z),eje=(.799,-.601,0),r=.178)
def dist(p,L):  # distancia con signo a un contorno (adentro > 0)
    d=np.full(len(p),9.);ins=np.zeros(len(p),bool);n=len(L)
    for i in range(n):
        a,b=L[i],L[(i+1)%n];e=b-a;t=np.clip(((p-a)@e)/(e@e+1e-15),0,1);d=np.minimum(d,np.hypot(*(p-a-t[:,None]*e).T));ins^=((a[1]>p[:,1])!=(b[1]>p[:,1]))&(p[:,0]<e[0]*(p[:,1]-a[1])/(e[1]+1e-15)+a[0])
    return np.where(ins,d,-d)
MARC=lambda X,Y:(X>1.195)&(X<1.360)&(Y>.944)&(Y<.990)   # el marcador naranja del costado de adelante
YC=lambda z:np.interp(np.abs(z),[0,.2,.36,.52,.64,.68,.715,.745,.758],[1.265,1.2635,1.2575,1.247,1.238,1.225,1.190,1.150,1.110]);XC=.225   # la altura del torpedo, al pie del parabrisas, y dónde se corta
RELOJ=(.376,1.174,.083)   # los dos relojes del tablero (z, y, radio)
