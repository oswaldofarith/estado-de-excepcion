# El modelo de Tripo a metros: trompa hacia +X, derecha hacia +Z, el piso en 0. Se corrige a las cotas de la lámina: 3585 de largo,
# 1545 de ancho, 1350 de alto y 2245 entre ejes (Tripo lo hizo un poco alto y con los ejes 5 cm más juntos). Las ruedas siguen redondas.
import numpy as np,os
W=os.environ.get('W','w');CARRO=os.environ.get('CARRO','original');D=np.load(W+'/m.npz');P0=D['P'];F=D['F'];UV=D['UV'];N0=D['N']
C=dict(original=dict(r=(1.0675,-1.1284,.2873,.2796),e=(1.095,-1.150),z=.9655,alto=1.350),
       tuneado=dict(r=(1.0448,-1.1584,.2950,.2880),e=(1.075,-1.170),z=1.0,alto=1.302))[CARRO]
K=3.585/np.ptp(P0[:,0]);O=np.array([(P0[:,0].min()+P0[:,0].max())/2,P0[:,1].min(),(P0[:,2].min()+P0[:,2].max())/2]);P=(P0-O)*K
xa,xt,R0,R1=C['r'];ea,et=C['e'];ky=R1/R0;Hy=P[:,1].max()*ky;L=1.7925
# a lo largo: en cada rueda solo se corre (y se achica un pelo, igual que a lo alto); lo que sobra se reparte entre los ejes y las puntas
G=.36;nx=np.array([-L,xt-G,xt+G,xa-G,xa+G,L]);ny=np.array([-L,et-G*ky,et+G*ky,ea-G*ky,ea+G*ky,L])
g=np.linspace(-L,L,3586);m=np.interp(g,nx,ny);d=np.gradient(m,g);k=np.ones(61)/61;d=np.convolve(np.pad(d,30,'edge'),k,'valid');m=np.r_[0,np.cumsum((d[1:]+d[:-1])/2*(g[1]-g[0]))];m=m/m[-1]*2*L-L
# a lo alto: de las ruedas para abajo, su misma escala; de los hombros para arriba, lo que falta para la cota
_y=np.linspace(0,1.5,1501);y0,y1=.62,.72;top=P[:,1].max();u=np.clip((_y-y0)/(y1-y0),0,1);u=u*u*(3-2*u);b=(C['alto']-ky*np.trapezoid((1-u)[_y<=top],_y[_y<=top]))/np.trapezoid(u[_y<=top],_y[_y<=top]);_d=ky*(1-u)+b*u;_t=np.r_[0,np.cumsum((_d[1:]+_d[:-1])/2*.001)]
S=np.stack([np.interp(P[:,0],g,d),np.interp(P[:,1],_y,_d),np.full(len(P),C['z'])],1)
P=np.stack([np.interp(P[:,0],g,m),np.interp(P[:,1],_y,_t),P[:,2]*C['z']],1);N=N0/S;N/=np.linalg.norm(N,axis=1,keepdims=True)
TEX0=W+'/tex0.png';NV=len(P)  # de NV en adelante, los vidrios que pone vidrios.py
if os.path.exists(W+'/vid.npz') and not os.environ.get('SIN_VIDRIO'):
    _v=np.load(W+'/vid.npz');UV=np.concatenate([UV*[1,float(_v['esc'])],_v['UV']]);F=np.concatenate([F,_v['F']+NV]);P=np.concatenate([P,_v['P']]);N=np.concatenate([N,_v['N']]);TEX0=W+'/tex0b.png'
if __name__=='__main__': print(CARRO,'mide',np.ptp(P,0).round(3),'escala a lo alto',round(ky,3),round(float(b),3))
