# 2) aligera: soldar puntos, peso por zona, llamar a aligera
import numpy as np,subprocess,sys
d=np.load('casa.npz');P,W,F=d['P'],d['W'],d['F'];n=W.max()+1
V=np.zeros((n,3));V[W]=P;F=W[F];F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])]
F=F[np.unique(np.sort(F,1),axis=0,return_index=True)[1]]
def corre(goal,nom,extra=()):
    x,y,z=V.T;w=np.full(n,1.)
    fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);vn=np.zeros((n,3));[np.add.at(vn,F[:,k],fn) for k in range(3)];up=vn[:,1]/(np.linalg.norm(vn,axis=1)+1e-15)
    fr=z>-4.4;w[fr]=3. # la fachada
    w[(z>-3.3)&(z<-1.2)&(y>4.2)&(y<8.6)]=6. # balcón y puertas del segundo piso
    w[z>-.45]=9. # el cerramiento: portón y ventanas ovaladas
    w[(np.abs(x)>3.85)&(z<-2)]=.6; w[y<.05]=.3
    tz=(np.abs(up)>.35)&(y>9.9+0*z)&(z<-2.45)|((y>10.9)&(z<-2.45)&(np.abs(x)<3.7)&(z>-15.5));w[tz]=.012 # el zinc: las ondas van en la textura
    w[(y>9.5)&(z<=-15.5)&(x<-1.2)&(np.abs(up)<.9)&(x>-3.7)]=2. # tanque
    w[(y<4.3)&(z<-16.5)]=.4
    u=np.unique(F);re=np.full(n,-1);re[u]=np.arange(len(u))
    with open('e.bin','wb') as f: np.array([len(u),len(F)],'i4').tofile(f);V[u].tofile(f);w[u].tofile(f);re[F].astype('i4').tofile(f)
    print(subprocess.run(['./aligera','e.bin','s.bin',str(goal),*extra],capture_output=True,text=True).stdout)
    b=open('s.bin','rb').read();a,c=np.frombuffer(b,'i4',2);Q=np.frombuffer(b,'f8',a*3,8).reshape(-1,3);G=np.frombuffer(b,'i4',c*3,8+a*24).reshape(-1,3);np.savez(nom,V=Q,F=G);return Q,G
corre(int(sys.argv[1]),'cerca.npz');corre(int(sys.argv[2]),'lejos.npz',('libre',))
