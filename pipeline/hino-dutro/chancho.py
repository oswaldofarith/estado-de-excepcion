# Un chancho hecho a mano: bolas y cápsulas fundidas (trompa hacia +X, patas en y=0), mallado, aligerado, y su dibujo visto de costado.
# uso: python3 chancho.py <programa aligera> <salida.npz>
import sys,subprocess,tempfile,struct,numpy as np
from scipy.ndimage import gaussian_filter as gf
def elip(p,c,r): q=(p-c)/r;k=np.sqrt((q**2).sum(-1));return (k-1)*min(r)*np.clip(k,.6,1)**0
def cap(p,a,b,ra,rb): a,b=np.array(a,float),np.array(b,float);e=b-a;t=np.clip(((p-a)@e)/(e@e),0,1);return np.sqrt(((p-a-t[...,None]*e)**2).sum(-1))-(ra+(rb-ra)*t)
def une(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1);return b+(a-b)*h-k*h*(1-h)
def forma(p):
    p=p.copy();p[...,2]=np.abs(p[...,2]);d=elip(p,(-.05,.415,0),(.46,.215,.190))
    for c,r,k in(((-.36,.435,0),(.19,.190,.178),.07),((.20,.425,0),(.20,.195,.172),.07),((.35,.400,0),(.15,.125,.115),.09),((.40,.305,.045),(.085,.075,.06),.05)): d=une(d,elip(p,np.array(c),np.array(r)),k)
    d=une(d,cap(p,(.40,.325,0),(.575,.245,0),.088,.050),.035);d=une(d,cap(p,(.588,.240,0),(.600,.235,0),.056,.056),.012)
    for a,b,c,ra,rb,rc in(((.23,.34,.085),(.235,.17,.095),(.245,.0,.095),.088,.048,.036),((-.37,.36,.085),(-.345,.20,.098),(-.385,.0,.098),.125,.060,.036)):
        d=une(d,cap(p,a,b,ra,rb),.05);d=une(d,cap(p,b,c,rb,rc),.03)
    d=np.maximum(d,-p[...,1]);d=np.maximum(d,(p[...,0]-.598)*.96-(p[...,1]-.235)*.28)  # pezuñas y trompa planas
    return d
def reduce(AL,v,g,n,w=None):
    w=np.ones(len(v)) if w is None else w
    with tempfile.TemporaryDirectory() as t:
        with open(t+'/a','wb') as f: f.write(struct.pack('<ii',len(v),len(g))+v.astype('<f8').tobytes()+w.astype('<f8').tobytes()+g.astype('<i4').tobytes())
        subprocess.run([AL,t+'/a',t+'/b',str(n)],capture_output=True,check=True);b=open(t+'/b','rb').read()
    a,m=struct.unpack('<ii',b[:8]);return np.frombuffer(b,'<f8',a*3,8).reshape(-1,3),np.frombuffer(b,'<i4',m*3,8+a*24).reshape(-1,3)
def normal(v): e=.004;g=np.stack([forma(v+np.eye(3)[i]*e)-forma(v-np.eye(3)[i]*e) for i in range(3)],-1);return g/(np.linalg.norm(g,axis=-1,keepdims=True)+1e-9)
CAJA=(-.58,.64,0.,.66)  # x0,x1,y0,y1 del dibujo
def dibujo(w=240,h=132):
    rng=np.random.default_rng(4);y,x=np.mgrid[:h,:w]+.5;X=CAJA[0]+x/w*(CAJA[1]-CAJA[0]);Y=CAJA[3]-y/h*(CAJA[3]-CAJA[2]);n=gf(rng.normal(size=(h,w)),5);n/=n.std()
    c=np.ones((h,w,3))*(228,180,168);l=1+.018*n-.26*np.clip((.34-Y)/.16,0,1)+.06*np.clip((Y-.45)/.15,0,1);l-=.20*np.exp(-((X-.02)/.25)**2)*np.clip((.30-Y)/.06,0,1)*0
    for a,b,s,k in((.13,.36,.028,.12),(-.25,.34,.03,.12)): l-=k*np.exp(-((X-a-(Y-b)*.2)/s)**2)*np.clip((.47-Y)/.12,0,1)*np.clip((Y-.2)/.08,0,1)  # el pliegue de cada pata
    c=c*l[...,None];t=np.clip((X-.578)/.012,0,1)[...,None]*.6;c=c*(1-t)+np.array((214,126,116.))*t
    r=np.clip((.045-Y)/.01,0,1)[...,None];c=c*(1-r)+np.array((120,88,76.))*r  # pezuñas
    e=np.hypot((X-.447)/.012,(Y-.372)/.0095);c=np.where((e<1)[...,None],(28,22,22),np.where((e<1.7)[...,None],c*.80,c));b=np.exp(-((Y-(.205+(X-.48)*-.12))/.0045)**2)*(X>.43)*(X<.575);c=c*(1-.42*b[...,None])
    return c.clip(0,255)
if __name__=='__main__':
    from skimage.measure import marching_cubes as mc
    AL,OUT=sys.argv[1:3];h=.010;a=np.array((-.62,-.022,-.24));n=(128,72,49);G=np.stack(np.meshgrid(*[a[i]+np.arange(n[i])*h for i in range(3)],indexing='ij'),-1)
    v,f,_,_=mc(forma(G),0,spacing=(h,)*3);v=v+a;s=np.einsum('ij,ij->i',np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]),normal(v[f].mean(1)));f=f if np.median(s)>0 else f[:,::-1];o={}
    w=np.ones(len(v));w[(v[:,0]>.30)]=2.2;w[v[:,1]<.2]=.7
    for k,m in(('a',620),): V,F=reduce(AL,v,f,m,w);o['V'+k]=V;o['F'+k]=F;o['N'+k]=normal(V);print(k,len(F),V.min(0).round(3),V.max(0).round(3))
    np.savez(OUT,im=dibujo(),**o)
