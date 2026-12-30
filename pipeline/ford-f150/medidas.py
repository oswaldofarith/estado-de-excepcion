# Medidas tomadas en el modelo ya en metros (valen para los dos lados)
import numpy as np
XR=((1.898,.420),(-1.6905,.420));RR=.4205;CZ=.885  # centro (x, y) de las ruedas, radio y a qué distancia del medio van
# contorno de la puerta de adelante visto desde el costado: sigue la junta
LIN=np.array([(.094,.466),(.099,1.20),(.090,1.36),(.088,1.874),(.35,1.872),(.50,1.862),(.60,1.850),(.70,1.822),(.80,1.772),(.90,1.706),(1.0,1.636),(1.1,1.560),(1.2,1.480),(1.27,1.415),(1.298,1.365),(1.311,1.25),(1.316,1.10),(1.313,.98),(1.303,.86),(1.284,.66),(1.264,.466)])
# el filo cromado debajo de las ventanas, y todo lo negro de encima (vidrios, cauchos y parante)
FILO=np.array([(-.722,1.430),(-.68,1.404),(-.62,1.376),(-.55,1.361),(-.45,1.356),(.10,1.348),(.42,1.346),(.50,1.337),(.58,1.313),(.66,1.283),(.72,1.267),(.79,1.259),(1.03,1.256)])
VENT=np.concatenate([[(1.262,1.247),(1.03,1.250)],FILO[::-1]+[0,.004],[(-.737,1.445),(-.737,1.50),(-.722,1.70),(-.708,1.79),(-.682,1.828),(-.62,1.845),(-.5,1.850),(0,1.846),(.2,1.827),(.45,1.820),(.55,1.806),(.65,1.780),(.75,1.735),(.85,1.680),(.95,1.617),(1.05,1.550),(1.15,1.468),(1.21,1.410),(1.25,1.360),(1.262,1.300)]])
# vidrios vistos de frente y de atrás (|z|, y)
PARAB=np.array([(-1,1.402),(.875,1.405),(.86,1.45),(.72,1.80),(.69,1.84),(.62,1.852),(.42,1.863),(.36,1.849),(-1,1.849)])
LUNETA=np.array([(-1,1.404),(.845,1.408),(.83,1.44),(.70,1.80),(.685,1.835),(.66,1.850),(-1,1.854)])
SUNROOF=(.09,.73,.485,.07)  # x de atrás, x de adelante, medio ancho y radio de las esquinas
# lo que no es pintura en la trompa: de dónde a dónde va, según la distancia al medio, y hasta dónde llega el faro por el costado
TROMPA_A=np.array([(0,1.196),(.50,1.193),(.60,1.174),(.70,1.174),(.96,1.168),(1.1,1.168)]);TROMPA_B=np.array([(0,.762),(.50,.762),(.535,.777),(.60,.818),(.70,.808),(.715,.780),(.90,.785),(1.1,.79)])
FARO_X=np.array([(.78,2.55),(.80,2.505),(.90,2.447),(1.02,2.383),(1.10,2.372),(1.165,2.388),(1.2,2.44)]);DEFENSA=np.array([(0,.732),(.50,.732),(.60,.706),(.66,.688),(1.1,.684)])
PILOTO_X=np.array([(.862,-2.70),(.875,-2.655),(1.06,-2.503),(1.12,-2.468),(1.23,-2.467),(1.245,-2.48)])
MANIJAS=((.160,.438,1.110,1.180),(-.797,-.523,1.133,1.197))
LETRAS=(.56,.898,1.024)  # medio ancho y alturas del F-150 en relieve de la compuerta
def piel_z(y): return np.interp(y,[.40,.47,.65,1.0,1.18,1.26,1.36,1.60,1.80,1.88],[.97,.985,1.012,1.018,1.0,.965,.895,.835,.775,.70])
def dist(p,L):  # distancia con signo a un contorno (adentro > 0)
    d=np.full(len(p),9.);ins=np.zeros(len(p),bool);n=len(L)
    for i in range(n):
        a,b=L[i],L[(i+1)%n];e=b-a;t=np.clip(((p-a)@e)/(e@e),0,1);d=np.minimum(d,np.hypot(*(p-a-t[:,None]*e).T));ins^=((a[1]>p[:,1])!=(b[1]>p[:,1]))&(p[:,0]<e[0]*(p[:,1]-a[1])/(e[1]+1e-15)+a[0])
    return np.where(ins,d,-d)
def dist_sunroof(x,z): a,b,m,r=SUNROOF;u=np.abs(x-(a+b)/2)-(b-a)/2+r;v=np.abs(z)-m+r;return r-np.hypot(np.maximum(u,0),np.maximum(v,0))-np.minimum(np.maximum(u,v),0)
