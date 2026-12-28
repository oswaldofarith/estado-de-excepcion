from base import *
D=np.load('w1/atlas.npz');t=np.asarray(Image.open('w1/color.png'))
def une(ns,mov={}):
    P_,N_,U_,F_=[],[],[],[];o=0
    for n in ns:
        for m in mov.get(n,[((0,0,0),1)]):
            p=D[n+'_P']*np.array([1,1,m[1]])+np.array(m[0]);f=D[n+'_F']+o;f=f if m[1]>0 else f[:,::-1];P_.append(p);N_.append(D[n+'_N']*np.array([1,1,m[1]]));U_.append(D[n+'_U']);F_.append(f);o+=len(p)
    return map(np.concatenate,(P_,N_,U_,F_))
R_={'wheel':[((1.159,.217,0),1),((-.926,.217,.612),1),((-.926,.217,-.612),-1)]}
if __name__=='__main__':
    def hh(ns,V,out,cols,px=(900,900)):
        p,n,u,f=une(ns,R_);r=[Image.fromarray(render(p,n,f,v,ancho=a,px=px,centro=c,UV=u,tex=np.clip(t*1.15,0,255))[0]) for v,a,c in V];im=Image.new('RGB',(px[0]*cols,px[1]*((len(r)+cols-1)//cols)))
        for i,a in enumerate(r): im.paste(a,(i%cols*px[0],i//cols*px[1]))
        im.save(out)
    hh(['body','fork','bar','wheel'],[((1,.3,.8),2.9,(0,.8,0)),((-1,.4,-.8),2.9,(0,.8,0)),((0,0,1),2.9,(0,.8,0)),((-1,.75,.25),1.6,(.2,1,0)),((1,1.1,.35),1.6,(-.5,.9,0)),((.25,.35,1),1.6,(.35,.9,0))],'mira-cerca.png',3)
    hh(['far'],[((1,.3,.8),2.9,(0,.8,0)),((-1,.4,-.8),2.9,(0,.8,0)),((0,0,1),2.9,(0,.8,0))],'mira-lejos.png',3)
    hh(['body','fork','bar','wheel'],[((1,.12,0),1.8,(0,.85,0)),((-1,.15,0),1.8,(0,.85,0)),((1,.2,.45),1.3,(.9,.8,0)),((-1,.55,.0),1.3,(.4,1.0,0)),((1,.5,.1),1.4,(-.6,.8,0)),((.5,-.5,.8),2.8,(0,.6,0))],'mira-detalle.png',3)
