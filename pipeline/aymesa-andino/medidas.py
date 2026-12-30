# Medidas tomadas en el modelo ya en metros (valen para los dos lados)
import numpy as np
XR=((1.3713,.342),(-1.1673,.342));RR=.3405;CZ=.757  # centro (x, y) de las ruedas, radio y a qué distancia del medio van
# contorno de la puerta visto desde el costado: sigue la junta
LIN=np.array([(.709,.496),(.706,1.05),(.707,1.228),(.664,1.325),(.514,1.757),(-.133,1.757),(-.132,1.175),(-.0595,.907),(-.0005,.714),(.048,.59),(.062,.58),(.082,.496)])
VENT=np.array([(.655,1.238),(.515,1.690),(.478,1.722),(-.066,1.722),(-.066,1.238)])  # lo que ocupa el vidrio de la puerta con su marco de caucho
PARAB=dict(y=(1.332,1.742),x=(.668,.528),z=.655)  # el parabrisas, que en el modelo venía sin vidrio: de abajo a arriba, y medio ancho
# franjas: el lado del capó (x, y), la tapa del capó (x, z; se repite al otro lado) y las dos del balde (y de abajo, y de arriba)
CAPO_L=np.array([(1.905,1.0405),(1.40,1.120),(1.075,1.1715),(1.40,1.103),(1.830,1.016),(1.818,.970),(.92,.945),(.917,.933),(1.8775,.9336)])
CAPO_T=np.array([(1.894,.310),(1.0125,.500),(1.192,.426),(1.40,.360),(1.8233,.2625),(1.8233,-.2625),(1.40,-.360),(1.192,-.426),(1.0125,-.500),(1.894,-.310)])
BALDE=((.8495,.8785),(.8945,.9225));BALDE_X=(-1.949,-.368)
LETRAS=dict(trompa=(.24,.915,1.016),compuerta=(.47,.842,.978),marca=(.19,1.028,1.108))  # medio ancho y alturas de donde van los nombres
def vidrio_z(y): return np.interp(y,[1.24,1.70],[.6895,.6735])
def dist(p,L):  # distancia con signo a un contorno (adentro > 0)
    d=np.full(len(p),9.);ins=np.zeros(len(p),bool);n=len(L)
    for i in range(n):
        a,b=L[i],L[(i+1)%n];e=b-a;t=np.clip(((p-a)@e)/(e@e),0,1);d=np.minimum(d,np.hypot(*(p-a-t[:,None]*e).T));ins^=((a[1]>p[:,1])!=(b[1]>p[:,1]))&(p[:,0]<e[0]*(p[:,1]-a[1])/(e[1]+1e-15)+a[0])
    return np.where(ins,d,-d)
