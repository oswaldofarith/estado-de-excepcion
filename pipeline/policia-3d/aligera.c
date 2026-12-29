// Aligera una malla: junta aristas empezando por las que menos cambian la forma (error cuádrico), con peso por punto.
// gcc -O2 -o aligera aligera.c -lm ;  aligera entrada.bin salida.bin <triángulos> [libre: también junta lo que pellizca, para las versiones de lejos]
// entrada: int nv, nf; double V[nv][3]; double peso[nv]; int F[nf][3].  salida: igual, sin pesos.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef double d3[3];typedef struct{double e;int a,b,va,vb;d3 p;}H;
static int nv,nf,(*F)[3],*first,*nx,*ver,*mk,*mk2;static d3*V;static double(*Q)[10],*W;static char*dead,*vd;static H*h;static long nh,ch;
static void sub(d3 r,double*a,double*b){for(int i=0;i<3;i++)r[i]=a[i]-b[i];}
static void cr(d3 r,double*a,double*b){r[0]=a[1]*b[2]-a[2]*b[1];r[1]=a[2]*b[0]-a[0]*b[2];r[2]=a[0]*b[1]-a[1]*b[0];}
static double dt(double*a,double*b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
static void plano(double*q,double*n,double d,double w){int k=0;double p[4]={n[0],n[1],n[2],d};for(int i=0;i<4;i++)for(int j=i;j<4;j++)q[k++]+=w*p[i]*p[j];}
static double ev(double*q,double*p){return q[0]*p[0]*p[0]+2*q[1]*p[0]*p[1]+2*q[2]*p[0]*p[2]+2*q[3]*p[0]+q[4]*p[1]*p[1]+2*q[5]*p[1]*p[2]+2*q[6]*p[1]+q[7]*p[2]*p[2]+2*q[8]*p[2]+q[9];}
static void push(H x){if(nh==ch){ch=ch?ch*2:1<<20;h=realloc(h,ch*sizeof(H));}long i=nh++;while(i){long p=(i-1)/2;if(h[p].e<=x.e)break;h[i]=h[p];i=p;}h[i]=x;}
static H pop(){H r=h[0],l=h[--nh];long i=0;for(;;){long c=2*i+1;if(c>=nh)break;if(c+1<nh&&h[c+1].e<h[c].e)c++;if(l.e<=h[c].e)break;h[i]=h[c];i=c;}if(nh)h[i]=l;return r;}
static void cand(int a,int b){H x;x.a=a;x.b=b;x.va=ver[a];x.vb=ver[b];double q[10];for(int i=0;i<10;i++)q[i]=Q[a][i]+Q[b][i];
  d3 m,e;sub(e,V[a],V[b]);double L=sqrt(dt(e,e))+1e-12;for(int i=0;i<3;i++)m[i]=(V[a][i]+V[b][i])/2;
  // pequeño tirón hacia el centro para que el sistema tenga solución
  double w=1e-4*(q[0]+q[4]+q[7])+1e-14;double A[3][4]={{q[0]+w,q[1],q[2],-q[3]+w*m[0]},{q[1],q[4]+w,q[5],-q[6]+w*m[1]},{q[2],q[5],q[7]+w,-q[8]+w*m[2]}};
  for(int c=0;c<3;c++){int p=c;for(int r=c+1;r<3;r++)if(fabs(A[r][c])>fabs(A[p][c]))p=r;for(int k=0;k<4;k++){double t=A[c][k];A[c][k]=A[p][k];A[p][k]=t;}for(int r=0;r<3;r++)if(r!=c){double f=A[r][c]/A[c][c];for(int k=c;k<4;k++)A[r][k]-=f*A[c][k];}}
  for(int i=0;i<3;i++)x.p[i]=A[i][3]/A[i][i];sub(e,x.p,m);if(!(dt(e,e)<L*L*2.25)){double b0=ev(q,V[a]),b1=ev(q,V[b]),b2=ev(q,m);double*s=b0<b1?(b0<b2?V[a]:m):(b1<b2?V[b]:m);memcpy(x.p,s,24);}
  x.e=fabs(ev(q,x.p))+1e-9*L*L*(W[a]+W[b]);push(x);}
#define EACH(c,v) for(int c=first[v];c>=0;c=nx[c])
static int volteo(int a,int b,double*p){EACH(c,a){int f=c/3;if(dead[f])continue;int*t=F[f];if(t[0]==b||t[1]==b||t[2]==b)continue;int k=c%3;double*u=V[t[(k+1)%3]],*v=V[t[(k+2)%3]];d3 e1,e2,n0,n1;sub(e1,u,V[a]);sub(e2,v,V[a]);cr(n0,e1,e2);sub(e1,u,p);sub(e2,v,p);cr(n1,e1,e2);double l0=sqrt(dt(n0,n0)),l1=sqrt(dt(n1,n1));
    if(l0>1e-13&&dt(n0,n1)<.25*l0*l1)return 1;d3 e3;sub(e3,u,v);double m=fmax(dt(e1,e1),fmax(dt(e2,e2),dt(e3,e3)));if(l1<.012*m&&l0>1e-13){d3 g1,g2;sub(g1,u,V[a]);sub(g2,v,V[a]);double m0=fmax(dt(g1,g1),fmax(dt(g2,g2),dt(e3,e3)));if(l1/m<l0/m0*.7)return 1;}}return 0;}
static int st;
int main(int n,char**s){FILE*f=fopen(s[1],"rb");int goal=atoi(s[3]);if(fread(&nv,4,1,f)!=1||fread(&nf,4,1,f)!=1)return 1;V=malloc(nv*24L);W=malloc(nv*8L);F=malloc(nf*12L);if(fread(V,24,nv,f)!=nv||fread(W,8,nv,f)!=nv||fread(F,12,nf,f)!=nf)return 1;fclose(f);
  Q=calloc(nv,80);first=malloc(nv*4L);nx=malloc(nf*12L);ver=calloc(nv,4);mk=calloc(nv,4);mk2=calloc(nv,4);dead=calloc(nf,1);vd=calloc(nv,1);for(int i=0;i<nv;i++)first[i]=-1;
  for(int i=0;i<nf;i++){for(int k=0;k<3;k++){nx[i*3+k]=first[F[i][k]];first[F[i][k]]=i*3+k;}d3 a,b,c;sub(a,V[F[i][1]],V[F[i][0]]);sub(b,V[F[i][2]],V[F[i][0]]);cr(c,a,b);double l=sqrt(dt(c,c));if(l<1e-16)continue;for(int k=0;k<3;k++)c[k]/=l;double d=-dt(c,V[F[i][0]]);for(int k=0;k<3;k++)plano(Q[F[i][k]],c,d,l/6*W[F[i][k]]);}
  for(int i=0;i<nf;i++)for(int k=0;k<3;k++){int a=F[i][k],b=F[i][(k+1)%3],u=0;EACH(c,a){int*t=F[c/3];if(c/3!=i&&(t[0]==b||t[1]==b||t[2]==b))u=1;}
    if(!u){d3 e,g,m,p;sub(e,V[b],V[a]);sub(g,V[F[i][(k+2)%3]],V[a]);cr(m,e,g);cr(p,e,m);double l=sqrt(dt(p,p));if(l<1e-18)continue;for(int q=0;q<3;q++)p[q]/=l;double d=-dt(p,V[a]),w=dt(e,e)*12*W[a];plano(Q[a],p,d,w);plano(Q[b],p,d,w);}
    if(a<b||!u)cand(a,b);}
  int viv=nf;double ult=0;
  while(viv>goal&&nh){H x=pop();int a=x.a,b=x.b;if(vd[a]||vd[b]||ver[a]!=x.va||ver[b]!=x.vb)continue;
    // no pellizcar: los vecinos en común son solo los de los triángulos de la arista
    st++;int com=0,tri=0;EACH(c,a){if(dead[c/3])continue;int*t=F[c/3];int hb=0;for(int k=0;k<3;k++){mk[t[k]]=st;if(t[k]==b)hb=1;}tri+=hb;}
    EACH(c,b){if(dead[c/3])continue;int*t=F[c/3];for(int k=0;k<3;k++)if(t[k]!=a&&t[k]!=b&&mk[t[k]]==st&&mk2[t[k]]!=st){mk2[t[k]]=st;com++;}}
    if((com!=tri&&n<5)||!tri||volteo(a,b,x.p)||volteo(b,a,x.p))continue;
    ult=x.e;memcpy(V[a],x.p,24);for(int i=0;i<10;i++)Q[a][i]+=Q[b][i];W[a]=fmax(W[a],W[b]);vd[b]=1;ver[a]++;int last=-1;
    EACH(c,b){int i=c/3;if(!dead[i]){int*t=F[i];if(t[0]==a||t[1]==a||t[2]==a){dead[i]=1;viv--;}else t[c%3]=a;}last=c;}
    if(last>=0){nx[last]=first[a];first[a]=first[b];}
    int*pp=&first[a];while(*pp>=0){if(dead[*pp/3])*pp=nx[*pp];else pp=&nx[*pp];}
    st++;EACH(c,a){int*t=F[c/3];for(int k=0;k<3;k++)if(t[k]!=a&&mk[t[k]]!=st){mk[t[k]]=st;cand(a,t[k]);}}}
  int*re=malloc(nv*4L),m=0,g=0;for(int i=0;i<nv;i++)re[i]=-1;for(int i=0;i<nf;i++)if(!dead[i]){g++;for(int k=0;k<3;k++)if(re[F[i][k]]<0)re[F[i][k]]=m++;}
  f=fopen(s[2],"wb");fwrite(&m,4,1,f);fwrite(&g,4,1,f);d3*O=malloc(m*24L);for(int i=0;i<nv;i++)if(re[i]>=0)memcpy(O[re[i]],V[i],24);fwrite(O,24,m,f);for(int i=0;i<nf;i++)if(!dead[i]){int t[3]={re[F[i][0]],re[F[i][1]],re[F[i][2]]};fwrite(t,12,1,f);}fclose(f);printf("%d -> %d error %.2e\n",nf,g,ult);return 0;}
