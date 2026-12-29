# Líneas medidas en el modelo (x, y en metros, vistas desde el costado; valen para los dos lados)
import numpy as np
_p=lambda V:np.array([(.67-(a-750)/1100,1.1+(800-b)/1100) for a,b in V])  # puntos tomados de una vista de 1100 px por metro
# contorno de la puerta de adelante: sigue la junta, el parante y el borde del techo; la toma de aire negra va con la puerta
LIN=_p([(160,1548),(158,1400),(148,1290),(135,1165),(130,1050),(130,800),(134,700),(144,686),(150,650),(160,610),(187,569),(300,466),(430,352),(620,216),(740,117),(800,80),(1000,79),(1200,78),(1403,77),(1390,330),(1378,545),(1363,690),(1350,850),(1343,950),(1341,1100),(1345,1240),(1350,1400),(1355,1548)])
# la franja ancha y la delgada
FRANJAS=[np.array([(1.418,1.169),(1.20,1.169),(1.126,.995),(.895,.6755),(-.773,.6835),(-.742,.492),(.9648,.4835),(1.1667,.777),(1.234,.873)]),
 np.array([(1.482,1.169),(1.449,1.169),(1.233,.828),(1.0044,.4835),(1.039,.4835),(1.2305,.768)])]
def dist(p,L):  # distancia con signo a un contorno (adentro > 0)
    d=np.full(len(p),9.);ins=np.zeros(len(p),bool);n=len(L)
    for i in range(n):
        a,b=L[i],L[(i+1)%n];e=b-a;t=np.clip(((p-a)@e)/(e@e),0,1);d=np.minimum(d,np.hypot(*(p-a-t[:,None]*e).T));ins^=((a[1]>p[:,1])!=(b[1]>p[:,1]))&(p[:,0]<e[0]*(p[:,1]-a[1])/(e[1]+1e-15)+a[0])
    return np.where(ins,d,-d)
