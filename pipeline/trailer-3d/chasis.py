import numpy as np
EJ=[(-3.563,.528),(-2.478,.528),(-1.419,.528)]
def arma(P,F,C,rueda):
    az=abs(C[:,2]);wh=np.zeros(len(F),bool)
    for x,y in EJ: wh|=(np.hypot(C[:,0]-x,C[:,1]-y)<.53)&(az>.62)&(C[:,1]<1.04)
    sal={'wr':rueda(P,F,C,*EJ[1],.475,.63,1.30,1300,'doble')};F=F[~wh]
    return P,F,P[F].mean(1),sal
# alarga el chasis entre las patas y los ejes: x original -> x final
XS=np.array([-9,-.68,.36,.50,1.13,9.]);ALARGA=3.7
def estira(x): a=ALARGA/2;return np.interp(x,XS,np.array([XS[0]-a,XS[1]-a,XS[2],XS[3],XS[4]+a,XS[5]+a]))
def patas(P):   # las patas de apoyo recogidas, como cuando va enganchado
    P=P.copy();k=(P[:,0]>1.2)&(P[:,0]<1.9)&(P[:,1]<.60);y=P[k,1];P[k,1]=np.interp(y,[0,.16,.60],[.33,.47,.60]);return P
def suave(a,b,x): t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def final(P):   # del modelo de Tripo a la pieza del juego: patas arriba, cuello a la altura de la quinta rueda, 40 pies de largo
    Q=patas(P);x=P[:,0];y=Q[:,1];k=suave(1.45,2.25,x);cu=np.interp(y,[0,1.0,1.13,1.375,1.6],[.18,1.16,1.19,1.30,1.45]);Q[:,1]=(y+.03)*(1-k)+cu*k;Q[:,0]=estira(x);return Q
PISO=1.30   # donde se apoya el contenedor
