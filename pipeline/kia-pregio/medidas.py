# Medidas tomadas en el modelo ya en metros (valen para los dos lados)
import numpy as np
XR=((1.2461,.3455),(-1.2766,.3458));RR=.3455;CZ=.776  # centro (x, y) de las ruedas, radio y a qué distancia del medio van
ALETA=.508  # hasta dónde llega el labio de lata alrededor de cada rueda
_t=np.radians(np.linspace(131,53,9))
# contorno de la puerta visto desde el costado: atrás y arriba sigue la junta; abajo, el arco de la rueda. Adelante la lámina no le dibuja
# junta (sigue de largo hasta la trompa): ahí se corta al borde del vidrio, donde el corte no se nota con la puerta cerrada
LIN=np.array([(1.795,.790),(1.795,1.300),(1.717,1.417),(1.617,1.517),(1.450,1.700),(1.333,1.800),(1.217,1.867),(1.117,1.900),(.950,1.917),(.748,1.925),(.752,1.700),(.757,1.400),(.765,1.150),(.768,.950),(.776,.850),(.792,.785),(.815,.742),(.850,.712)]+[(XR[0][0]+.418*np.cos(a),XR[0][1]+.418*np.sin(a)) for a in _t])
# vidrios de los costados con su caucho (x, y)
VENT=[np.array([(.803,1.800),(.822,1.858),(.870,1.876),(1.190,1.862),(1.310,1.815),(1.420,1.725),(1.600,1.525),(1.700,1.420),(1.800,1.300),(1.775,1.272),(1.550,1.312),(1.300,1.338),(.900,1.376),(.848,1.400),(.830,1.440)]),
      np.array([(-.573,1.400),(-.560,1.335),(-.505,1.302),(.480,1.302),(.535,1.330),(.558,1.390),(.558,1.800),(.538,1.850),(.480,1.878),(-.500,1.880),(-.555,1.855),(-.573,1.800)]),
      np.array([(-1.966,1.420),(-1.945,1.340),(-1.880,1.300),(-.770,1.302),(-.705,1.335),(-.687,1.395),(-.687,1.800),(-.710,1.858),(-.770,1.882),(-1.790,1.884),(-1.860,1.862),(-1.892,1.805)])]
_e=lambda L:np.array(L+[(-z,y) for z,y in L[::-1]])  # contorno parejo a los dos lados (z, y)
PARAB=_e([(0,1.200),(.300,1.205),(.550,1.222),(.700,1.250),(.775,1.300),(.768,1.360),(.700,1.780),(.665,1.850),(.580,1.876),(.300,1.884),(0,1.887)])+[.006,0]
TRAS=_e([(0,1.283),(.500,1.288),(.680,1.305),(.735,1.335),(.752,1.390),(.735,1.470),(.672,1.790),(.630,1.868),(.540,1.903),(.300,1.920),(0,1.926)])*[.99,1]-[.008,0]
FARO=np.array([(.418,.813),(.468,.957),(.560,.980),(.690,1.003),(.780,1.018),(.95,1.022),(.95,.813)])      # (|z|, y), solo adelante de FARO_X
FARO_L=np.array([(1.980,.840),(1.986,.950),(2.010,.988),(2.050,1.008),(2.110,1.020),(2.170,1.016),(2.60,1.02),(2.60,.813),(2.170,.822)])  # (x, y)
NEBL=np.array([(.580,.498),(.565,.600),(.580,.620),(.700,.622),(.750,.608),(.768,.572),(.752,.528),(.715,.508)])
PILOTO=np.array([(.385,.802),(.375,.960),(.410,.965),(.410,1.040),(.712,1.042),(.722,1.090),(.765,1.140),(.830,1.168),(.95,1.182),(.95,.797),(.420,.797)])  # (|z|, y)
PILOTO_X=-2.146;MANIJA=(.425,.965,1.042)  # la franja plateada de la compuerta, sobre la placa: medio ancho y alturas
PLACA=dict(frente=(.193,.552,.698),atras=(.196,.768,.936));EMBLEMA=(.013,1.050,.104,.048)  # centro (z, y) y medios ejes
RIEL=(-1.650,-.615,1.180,1.270)  # el riel de la puerta corrediza: el expreso de la lámina no lo lleva dibujado
def zlata(y): return np.interp(y,[.40,.80,1.00,1.20,1.40,1.60,1.80,1.92],[.898,.913,.916,.888,.855,.821,.762,.715])  # hasta dónde llega el costado
def dist(p,L):  # distancia con signo a un contorno (adentro > 0)
    d=np.full(len(p),9.);ins=np.zeros(len(p),bool);n=len(L)
    for i in range(n):
        a,b=L[i],L[(i+1)%n];e=b-a;t=np.clip(((p-a)@e)/(e@e+1e-12),0,1);d=np.minimum(d,np.hypot(*(p-a-t[:,None]*e).T));ins^=((a[1]>p[:,1])!=(b[1]>p[:,1]))&(p[:,0]<e[0]*(p[:,1]-a[1])/(e[1]+1e-15)+a[0])
    return np.where(ins,d,-d)
