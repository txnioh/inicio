// Exemplar inpainting (PatchMatch, coarse to fine). img: h*w*3 floats; hole: 1 = fill; src: 1 = may be copied.
#include <vector>
#include <cstdlib>
#include <cmath>
#include <algorithm>
#include <cstdint>
using V=std::vector<float>; using B=std::vector<uint8_t>;
static uint32_t rs=12345; static inline uint32_t rnd(){rs^=rs<<13;rs^=rs>>17;rs^=rs<<5;return rs;}
struct L{int w,h;V im;B hole,src;};
static const int R=3;
static L half(const L&a){L o;o.w=a.w/2;o.h=a.h/2;o.im.assign(o.w*o.h*3,0);o.hole.assign(o.w*o.h,0);o.src.assign(o.w*o.h,0);
  for(int y=0;y<o.h;y++)for(int x=0;x<o.w;x++){float s[3]={0,0,0},n=0;int k=0;
    for(int j=0;j<2;j++)for(int i=0;i<2;i++){int p=(2*y+j)*a.w+2*x+i;if(!a.hole[p]){n++;for(int c=0;c<3;c++)s[c]+=a.im[p*3+c];}k+=a.src[p];}
    int q=y*o.w+x;o.hole[q]=n<2;o.src[q]=k==4;if(n)for(int c=0;c<3;c++)o.im[q*3+c]=s[c]/n;}
  return o;}
static void run(L&a,std::vector<int>&nn,int iters,float drift){
  const int w=a.w,h=a.h;std::vector<int> px;
  for(int y=0;y<h;y++)for(int x=0;x<w;x++)if(a.hole[y*w+x])px.push_back(y*w+x);
  if(px.empty())return;
  B ok(w*h,0);std::vector<int> pool;
  for(int y=R;y<h-R;y++)for(int x=R;x<w-R;x++){bool g=true;for(int j=-R;j<=R&&g;j+=R)for(int i=-R;i<=R;i+=R)if(!a.src[(y+j)*w+x+i]){g=false;break;}if(g){ok[y*w+x]=1;pool.push_back(y*w+x);}}
  if(pool.empty())return;
  auto cost=[&](int p,int q,float best){int px=p%w,py=p/w,qx=q%w,qy=q/w;float s=drift*(std::abs(px-qx)*.35f+std::abs(py-qy))/h;
    for(int j=-R;j<=R;j++){int yy=std::clamp(py+j,0,h-1);for(int i=-R;i<=R;i++){int xx=std::clamp(px+i,0,w-1);const float*A=&a.im[(yy*w+xx)*3],*C=&a.im[((qy+j)*w+qx+i)*3];
      float d=(A[0]-C[0])*(A[0]-C[0])+(A[1]-C[1])*(A[1]-C[1])+(A[2]-C[2])*(A[2]-C[2]);s+=a.hole[yy*w+xx]?d*.6f:d*1.6f;}if(s>best)return s;}return s;};
  std::vector<float> D(w*h,1e9f);
  for(int p:px)if(nn[p]<0||!ok[nn[p]])nn[p]=pool[rnd()%pool.size()];
  for(int it=0;it<iters;it++){
    for(int p:px)D[p]=cost(p,nn[p],1e9f);
    for(int pass=0;pass<2;pass++){int s=pass?-1:1;
      for(size_t k=0;k<px.size();k++){int p=px[pass?px.size()-1-k:k],x=p%w,y=p/w;
        for(int e=0;e<2;e++){int xx=x-(e?0:s),yy=y-(e?s:0);if(xx<0||yy<0||xx>=w||yy>=h)continue;int n=yy*w+xx;if(!a.hole[n])continue;
          int qx=nn[n]%w+(e?0:s),qy=nn[n]/w+(e?s:0);if(qx<R||qy<R||qx>=w-R||qy>=h-R||!ok[qy*w+qx])continue;float c=cost(p,qy*w+qx,D[p]);if(c<D[p]){D[p]=c;nn[p]=qy*w+qx;}}
        for(int r=std::max(w,h)/2;r>1;r/=3){int qx=nn[p]%w+int(rnd()%(2*r+1))-r,qy=nn[p]/w+int(rnd()%(2*r+1))-r;if(qx<R||qy<R||qx>=w-R||qy>=h-R||!ok[qy*w+qx])continue;float c=cost(p,qy*w+qx,D[p]);if(c<D[p]){D[p]=c;nn[p]=qy*w+qx;}}
      }}
    V nu(px.size()*3);
    // Vote, sharply weighted, so texture survives the averaging.
    for(size_t k=0;k<px.size();k++){int p=px[k],x=p%w,y=p/w;float s[3]={0,0,0},n=0;int rr=it==iters-1?0:2;
      for(int j=-rr;j<=rr;j++)for(int i=-rr;i<=rr;i++){int xx=x+i,yy=y+j;if(xx<0||yy<0||xx>=w||yy>=h)continue;int m=yy*w+xx;if(!a.hole[m])continue;int qx=nn[m]%w-i,qy=nn[m]/w-j;if(qx<0||qy<0||qx>=w||qy>=h||!a.src[qy*w+qx])continue;
        float g=expf(-D[m]*4.f)+1e-6f;n+=g;for(int c=0;c<3;c++)s[c]+=g*a.im[(qy*w+qx)*3+c];}
      for(int c=0;c<3;c++)nu[k*3+c]=n>0?s[c]/n:a.im[nn[p]*3+c];}
    for(size_t k=0;k<px.size();k++)for(int c=0;c<3;c++)a.im[px[k]*3+c]=nu[k*3+c];
  }}
extern "C" void fill(float*im,uint8_t*hole,uint8_t*src,int w,int h,int levels,float drift){
  std::vector<L> P(1);P[0].w=w;P[0].h=h;P[0].im.assign(im,im+w*h*3);P[0].hole.assign(hole,hole+w*h);P[0].src.assign(src,src+w*h);
  for(int i=1;i<levels;i++)P.push_back(half(P.back()));
  std::vector<int> nn;
  for(int l=levels-1;l>=0;l--){L&a=P[l];std::vector<int> m(a.w*a.h,-1);
    if(l==levels-1){ // spread the rim inwards
      B k(a.hole);for(bool go=true;go;){go=false;B n(k);for(int y=0;y<a.h;y++)for(int x=0;x<a.w;x++){int p=y*a.w+x;if(!k[p])continue;float s[3]={0,0,0};int c=0;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){int xx=x+i,yy=y+j;if(xx<0||yy<0||xx>=a.w||yy>=a.h||k[yy*a.w+xx])continue;c++;for(int e=0;e<3;e++)s[e]+=a.im[(yy*a.w+xx)*3+e];}if(c){for(int e=0;e<3;e++)a.im[p*3+e]=s[e]/c;n[p]=0;go=true;}}k=n;}
    }else{L&b=P[l+1];for(int y=0;y<a.h;y++)for(int x=0;x<a.w;x++){int p=y*a.w+x;if(!a.hole[p])continue;int bx=std::min(x/2,b.w-1),by=std::min(y/2,b.h-1),q=nn[by*b.w+bx];
        if(q>=0){int qx=std::min(q%b.w*2+x%2,a.w-1),qy=std::min(q/b.w*2+y%2,a.h-1);m[p]=qy*a.w+qx;for(int c=0;c<3;c++)a.im[p*3+c]=a.im[m[p]*3+c];}else for(int c=0;c<3;c++)a.im[p*3+c]=b.im[(by*b.w+bx)*3+c];}}
    nn=m;run(a,nn,l==0?2:l==1?4:10,drift);}
  std::copy(P[0].im.begin(),P[0].im.end(),im);}
