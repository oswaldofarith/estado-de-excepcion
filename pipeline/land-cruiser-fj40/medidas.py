# Medidas tomadas en el modelo ya en metros (base.py): valen para los dos lados
import numpy as np
A_=lambda *q:np.array(q);ID='m_toyota_land_cruiser_fj40'
RF=.3785;XF=2.285/2;XR=((XF,RF),(-XF,RF));CZ=.7075;AN_=.1235   # llanta de 75,7 cm, 24,7 cm de ancho; el centro de la banda a 70,75 cm
ARO=.2235;CUBO=.1275                                         # hasta dónde llega el aro, y el plato del centro
# la rueda se tornea (radio, z desde el centro de la banda): del plato al aro, el caucho y por dentro
PERFIL=A_((.1275,.040),(.136,.046),(.150,.047),(.163,.040),(.170,.026),(.176,.024),(.181,.050),(.196,.054),(.199,.062),(.211,.064),(.2165,.078),(.2235,.079),(.2265,.072),(.240,.098),(.262,.112),(.290,.1175),(.318,.1155),(.343,.1085),(.352,.1025))
HOMBRO=A_((.352,.1025),(.3675,.0975),(.3775,.0790),(.3785,.040),(.3785,0),(.3785,-.040),(.3775,-.0790),(.3675,-.0975),(.352,-.1025))   # la banda de rodadura, con su dibujo repetido
ATRASR=A_((.352,-.1025),(.290,-.1165),(.240,-.100),(.208,-.060),(.0001,-.035))
PLATOF=A_((.0001,.103),(.024,.102),(.027,.096),(.041,.094),(.045,.085),(.046,.056),(.060,.052),(.066,.045),(.082,.041),(.107,.040),(.119,.046),(.1275,.040))   # adelante: cubo de tracción
PLATOR=A_((.0001,.096),(.025,.094),(.045,.088),(.058,.077),(.064,.063),(.066,.045),(.082,.041),(.107,.040),(.119,.046),(.1275,.040))                     # atrás: tapa cromada
PLATOS=A_((.0001,.050),(.030,.048),(.041,.040),(.046,.018),(.062,.016),(.078,.018),(.092,.026),(.108,.040),(.118,.046),(.1275,.040))                     # la de repuesto: el aro sin tapa
REP=(-2.040,1.044,-.448)   # la de repuesto: centro de la banda (x, y, z)
# contorno de la puerta visto desde el costado: sigue la junta
LIN=A_((-.50,.612),(-.25,.6115),(0,.611),(.10,.611),(.15,.618),(.19,.638),(.218,.668),(.235,.705),(.241,.75),(.241,1.0),(.241,1.210),(.2115,1.226),(.2,1.274),(.166,1.441),(.13,1.605),(.0995,1.7335),(-.30,1.735),(-.602,1.736),(-.603,1.5),(-.606,1.33),(-.615,1.287),(-.627,1.270),(-.631,1.1),(-.631,.80),(-.629,.73),(-.618,.69),(-.598,.655),(-.565,.628),(-.53,.615))
def piel_z(x,y): return np.where(np.asarray(y)<1.262,.8125,.7945-.02*(np.asarray(y)-1.28))-.1105*(np.asarray(x)+.55)   # el costado se angosta hacia la trompa
def _faro(z,y,r,n=14): t=np.arange(n)*2*np.pi/n;return np.c_[z+r*np.cos(t),y+r*np.sin(t)]
def _caja(a,b,c,d): return A_((a,c),(b,c),(b,d),(a,d))
LENTES=dict(head=[(1.45,_faro(.3855,.8735,.086))],tail=[(1.8,_caja(.560,.646,.564,.620)),(1.8,_faro(.791,.667,.028,10))])
BISEL=(.241,.9,.735);BANDA=1.2805;ZOCALO=.475;HUESO=np.array([226,221,207.])
def dist(p,L):  # distancia con signo a un contorno (adentro > 0)
    d=np.full(len(p),9.);ins=np.zeros(len(p),bool);n=len(L)
    for i in range(n):
        a,b=L[i],L[(i+1)%n];e=b-a;t=np.clip(((p-a)@e)/(e@e+1e-15),0,1);d=np.minimum(d,np.hypot(*(p-a-t[:,None]*e).T));ins^=((a[1]>p[:,1])!=(b[1]>p[:,1]))&(p[:,0]<e[0]*(p[:,1]-a[1])/(e[1]+1e-15)+a[0])
    return np.where(ins,d,-d)
