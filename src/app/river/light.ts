/** What every surface of the valley shares: an overcast sky for a lamp, haze in between, and the way to the screen. */
export const NOISE = /* glsl */`
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
// Value noise with its slope: x = value, yz = derivatives.
vec3 noised(vec2 p){
  vec2 i=floor(p), f=fract(p), u=f*f*f*(f*(f*6.-15.)+10.), du=30.*f*f*(f*(f-2.)+1.);
  float a=hash(i), b=hash(i+vec2(1,0)), c=hash(i+vec2(0,1)), d=hash(i+1.);
  return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y, du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx));
}
// Five sizes of that noise, drawn beforehand on a tile 32 wide.
uniform sampler2D grain;
float fbm(vec2 p){ return texture2D(grain,p/32.).r; }`;

/** The tile that fbm() reads. */
export function drawGrain(size = 512) {
  const out = new Uint8Array(size * size), random = (x: number, y: number, k: number) => { const n = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return n - Math.floor(n); };
  for (let k = 0, cells = 32, a = .5; k < 5; k++, cells *= 2, a *= .5) {
    const lattice = Float32Array.from({ length: cells * cells }, (_, i) => random(i % cells, Math.floor(i / cells), k)), step = cells / size;
    for (let y = 0, q = 0; y < size; y++) {
      const v = y * step, j = Math.floor(v), fy = v - j, sy = fy * fy * (3 - 2 * fy), r0 = j * cells, r1 = (j + 1) % cells * cells;
      for (let x = 0; x < size; x++, q++) {
        const u = x * step, i = Math.floor(u), fx = u - i, sx = fx * fx * (3 - 2 * fx), i1 = (i + 1) % cells;
        out[q] += 255 * a * ((lattice[r0 + i] * (1 - sx) + lattice[r0 + i1] * sx) * (1 - sy) + (lattice[r1 + i] * (1 - sx) + lattice[r1 + i1] * sx) * sy);
      }
    }
  }
  return out;
}

export const LIGHT = /* glsl */`
uniform vec3 eye; uniform float time, raw, clip;
const vec3 ZENITH=vec3(.66,.72,.78), EARTH=vec3(.075,.085,.06), HAZE=vec3(.375,.475,.565);
/** Light reaching a surface that faces n, of which a part (open) sees the sky. */
vec3 sky(vec3 n, float open){
  float up=n.y*.5+.5;
  // Clouds are brighter where the sun is behind them.
  float side=.94+.16*dot(n,normalize(vec3(-.45,.3,-.6)));
  return mix(EARTH*(.35+.65*open), ZENITH*open, up*up*(3.-2.*up)*.92+.08*open)*side*1.55;
}
vec3 decode(vec3 c){ return pow(max(c,0.),vec3(2.2)); }
vec3 hazed(vec3 c, vec3 p){
  float d=distance(p,eye), low=exp(-max(0.,p.y)*.0022);
  float f=1.-exp(-pow(d*.00132*low,1.15));
  return mix(c, HAZE*(1.+.28*f*f), f);
}
vec4 show(vec3 c, float a){
  if(raw>.5) return vec4(c,1.);
  c*=1.06;
  // A gentle shoulder, then the screen's own curve.
  c=c*(1.+c*.16)/(1.+c*.32);
  c=mix(c*12.92, 1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055, step(.0031308,c));
  c=mix(c, c*c*(3.-2.*c), .14);
  c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;
  return vec4(c,a);
}
#define CUT(p) if(clip>.5&&(p).y<-.03) discard;
`;

export const plantVertex = /* glsl */`
attribute vec4 data; attribute vec4 spot; attribute vec4 more;
uniform vec3 eye; uniform float time, sway, still;
varying vec2 at; varying vec3 P, N; varying vec4 D; varying vec3 look; varying float nearby;
void main(){
  at=uv; D=data;
  vec3 p=position, n=normal;
  #ifdef INSTANCED
    float c=cos(more.x), s=sin(more.x); mat2 turn=mat2(c,-s,s,c);
    p*=spot.w; p.xz=turn*p.xz; n.xz=turn*n.xz; p+=spot.xyz; look=more.yzw;
    float phase=dot(spot.xz,vec2(.31,.17));
  #else
    look=vec3(.5,1.,1.); float phase=0.;
  #endif
  // The whole plant leans with the air, and each spray trembles on its own.
  float a=data.g*sway;
  p.x+=a*(sin(time*.55+phase+p.y*.12)*.10+sin(time*1.7+p.z*1.9+p.y*1.3)*.030);
  p.z+=a*(cos(time*.47+phase*1.3+p.y*.1)*.07+sin(time*1.45+p.x*2.1+p.y*1.1)*.026);
  p.y+=a*sin(time*1.9+p.x*2.3+p.z*1.7)*.018;
  P=p; N=n; nearby=distance(p,eye);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;

export const plantFragment = /* glsl */`
uniform sampler2D map; uniform float gain, veil;
varying vec2 at; varying vec3 P, N; varying vec4 D; varying vec3 look; varying float nearby;
${NOISE}${LIGHT}
void main(){
  CUT(P)
  float kind=D.a*255.; vec3 c; float a=1.;
  if(kind<50.){
    vec4 t=texture2D(map,at); a=t.a;
    vec2 size=vec2(textureSize(map,0)), dx=dFdx(at)*size, dy=dFdy(at)*size;
    float mip=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))));
    // Leaves must not melt away as they shrink.
    a*=1.+mip*.14;
    a=clamp((a-.45)/max(fwidth(a),.001)+.5,0.,1.);
    c=decode(t.rgb/max(t.a,.02))*gain;
    c*=mix(vec3(.88,.82,.98),vec3(1.38,1.05,.86),look.x)*(.74+.52*D.b);
  }else if(kind<200.){ c=vec3(.085,.070,.055)*(.55+.9*noised(P.xy*vec2(22.,7.)+P.z*19.).x); }
  else { c=mix(vec3(.16,.19,.07),vec3(.24,.21,.10),look.x)*(.7+.5*noised(vec2(P.y*3.,P.x)).x); }
  // Fades between two levels of detail, and out of the way of the eye.
  float speck=hash(floor(gl_FragCoord.xy)*.731+.37);
  if(look.z<1.&&(look.z>=0.?speck>=look.z:speck<1.+look.z)) discard;
  if(raw<.5&&nearby<veil&&(nearby<veil*.62||speck>=smoothstep(veil*.45,veil,nearby))) discard;
  if(a<.08) discard;
  vec3 n=normalize(N), v=normalize(eye-P); float open=D.r*look.y;
  vec3 l=sky(n,open);
  // Light that comes through the leaf, and the sky's shine on its skin.
  if(kind<50.) l+=vec3(.13,.13,.05)*open*(.6+.4*max(0.,dot(-v,vec3(-.45,.3,-.6))));
  c=c*l+ZENITH*.03*open*pow(1.-abs(dot(n,v)),3.)*step(kind,50.);
  gl_FragColor=show(hazed(c,P),a);
}`;

export const solidVertex = /* glsl */`
attribute vec4 data; uniform vec3 eye;
varying vec3 P, N, Q; varying vec4 D; varying float kind;
void main(){
  vec4 p=vec4(position,1.); vec3 n=normal; Q=position;
  #ifdef USE_INSTANCING
    p=instanceMatrix*p; n=mat3(instanceMatrix)*n; Q+=instanceMatrix[3].xyz;
  #endif
  p=modelMatrix*p; P=p.xyz; N=mat3(modelMatrix)*n; D=data; kind=uv.x;
  gl_Position=projectionMatrix*viewMatrix*p;
}`;

export const solidFragment = /* glsl */`
varying vec3 P, N, Q; varying vec4 D; varying float kind;
${NOISE}${LIGHT}
void main(){
  CUT(P)
  vec3 n=normalize(N), v=normalize(eye-P); if(dot(n,v)<0.) n=-n;
  vec3 c=decode(D.rgb); float open=D.a, shine=.03, k=floor(kind+.5);
  vec2 q=abs(n.y)>.6?Q.xz:vec2(abs(n.x)>abs(n.z)?Q.z:Q.x,Q.y);
  float fine=smoothstep(60.,8.,distance(P,eye));
  if(k==1.){ // concrete: stains, grains, damp near the water
    float s=fbm(q*.7), g=noised(q*38.).x; c*=.62+.72*s; c*=1.+(g-.5)*.35*fine;
    float seam=abs(fract((Q.z-.02*fbm(q*3.))/3.2)-.5)*3.2; c*=1.-.5*smoothstep(.018,.004,seam)*fine; c*=.93+.14*hash(vec2(floor(Q.z/3.2+.5),3.));
    c*=mix(.42,1.,smoothstep(.02,.42,P.y+.12*s)); shine=.05;
  }else if(k==2.){ // courses of cut stone
    vec2 b=q*vec2(1.55,3.1); b.x+=floor(b.y)*.5+.18*noised(vec2(floor(b.y)*7.,0.)).x; vec2 id=floor(b), f=fract(b), e=min(f,1.-f)/vec2(1.55,3.1);
    float joint=smoothstep(.004,.03,min(e.x,e.y)+.012*(noised(q*14.).x-.5));
    c*=(.62+.62*hash(id))*(.45+.55*joint)*(.72+.55*fbm(q*2.6));
    float moss=smoothstep(.46,.66,fbm(q*.6+9.)+.25*smoothstep(2.5,.0,P.y)); c=mix(c,vec3(.055,.075,.03)*(.6+.8*fbm(q*5.)),moss*.62); c*=mix(.4,1.,smoothstep(.0,.5,P.y+.2*fbm(q)));
    n=normalize(n+.25*(vec3(noised(q*9.).yz,0.)-.0)*.12*fine);
  }else if(k==3.){ float g=noised(vec2(q.x*40.,q.y*5.)).x; c*=.78+.42*fbm(Q.xz*3.+Q.y*2.); c*=1.+(g-.5)*.22*fine; shine=.10; }
  else if(k==4.){ c*=.86+.28*fbm(q*5.); shine=.015; }
  else if(k==5.){ c*=.5+.95*fbm(q*2.2); c=mix(c,vec3(.05,.068,.028),smoothstep(.5,.7,fbm(q*1.1+3.))*.5*max(0.,n.y)); c*=mix(.45,1.,smoothstep(.05,.4,P.y)); }
  else c*=.92+.16*noised(q*3.).x;
  c=c*sky(n,open)+ZENITH*shine*open*(.25+1.6*pow(1.-max(0.,dot(n,v)),4.));
  gl_FragColor=show(hazed(c,P),1.);
}`;

export const groundVertex = /* glsl */`
attribute vec3 data; varying vec3 P, N, D;
void main(){ P=position; N=normal; D=data; gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }`;

export const groundFragment = /* glsl */`
uniform sampler2D meadow, forest; varying vec3 P, N, D;
${NOISE}${LIGHT}
vec3 tile(sampler2D t, vec2 p){ // two sizes and turns, so that the eye finds no pattern
  vec3 a=decode(texture2D(t,p).rgb), b=decode(texture2D(t,mat2(.8,.6,-.6,.8)*p*.37+.31).rgb); return mix(a,b,smoothstep(.35,.65,noised(p*.6).x));
}
void main(){
  CUT(P)
  vec3 n=normalize(N); float d=distance(P,eye), open=D.x, inland=D.y, right=D.z;
  vec2 q=P.xz; float big=fbm(q*.045), mid=fbm(q*.42), small=fbm(q*3.1);
  vec3 grass=tile(meadow,q*.42)*vec3(3.1,3.3,2.7)*(.6+.8*mid);
  grass=mix(grass,vec3(.105,.095,.055)*(.6+.8*small),smoothstep(.5,.66,big+.25*mid-.1));
  vec3 soil=vec3(.115,.088,.062)*(.55+.9*small)*(.75+.5*mid);
  vec3 paving=vec3(.265,.235,.20)*(.62+.45*mid+.3*small);
  // Worn slabs, laid without much care.
  vec2 slab=(mat2(.94,.34,-.34,.94)*q)*vec2(1.25,1.9); slab.x+=.5*floor(slab.y)+.2*mid; vec2 joint=abs(fract(slab)-.5);
  paving*=mix(1.,(.80+.34*hash(floor(slab)))*(1.-.42*smoothstep(.44,.49,max(joint.x,joint.y)+.05*(small-.5)))*(.72+.56*fbm(q*9.)),smoothstep(70.,12.,d));
  float steep=smoothstep(.86,.62,n.y);
  vec3 c=mix(grass,soil,max(steep*.8,smoothstep(1.6,.2,inland+mid*1.2-.6)));
  // The landing on the right, its lane, and the worn ground around them.
  float along=-q.y, lane=right*smoothstep(60.,62.,along)*(1.-smoothstep(7.5+3.*mid,9.+3.*mid,inland-9.*smoothstep(82.,62.,along)-1.*mid))*smoothstep(170.,130.,along)*smoothstep(.72,.88,n.y);
  c=mix(c,paving,lane); c=mix(c,soil*1.5,right*smoothstep(.25,.0,abs(lane-.5))*.5);
  vec3 bed=vec3(.09,.085,.05)*(.5+small); c=mix(bed,c,smoothstep(-.1,.15,P.y+.1*mid));
  float far=smoothstep(110.,190.,length(q+vec2(0.,20.)));
  if(far>0.){
    vec3 w=pow(abs(n),vec3(3.)); w/=w.x+w.y+w.z; vec2 k=vec2(.0102,.0102);
    vec3 trees=(decode(texture2D(forest,P.zy*k).rgb)*w.x+decode(texture2D(forest,q*k).rgb)*w.y+decode(texture2D(forest,P.xy*k).rgb)*w.z);
    trees=mix(trees,decode(texture2D(forest,q*k*.31+.4).rgb),.35)*1.5;
    // Limestone shows where the slope is too steep for roots.
    float cliff=smoothstep(.50,.36,n.y+.22*(fbm(P.xz*.02+P.y*.03)-.5))*smoothstep(.45,.62,fbm(vec2(P.x+P.z,P.y*2.2)*.035))*smoothstep(20.,50.,P.y);
    trees=mix(trees,vec3(.27,.26,.235)*(.4+fbm(vec2(P.x+P.z,P.y*.4)*.12)),cliff*.7);
    trees*=.72+.62*fbm(q*.012+P.y*.01);
    float field=smoothstep(8.,2.,P.y-3.5)*smoothstep(.42,.58,fbm(q*.013+5.));
    vec3 plot=mix(vec3(.10,.115,.045),vec3(.17,.145,.075),hash(floor((mat2(.94,.34,-.34,.94)*q)*vec2(.022,.05))))*(.8+.4*mid);
    c=mix(c,mix(trees,plot,field),far);
    // Crowns lean the light a little.
    float e=dot(trees,vec3(.33)); n=normalize(n+vec3(dFdx(e),0.,dFdy(e))*0.);
    open=mix(open,.62+.38*smoothstep(.2,.9,n.y),far);
  }
  c*=mix(.5,1.,smoothstep(.0,.4,P.y));
  gl_FragColor=show(hazed(c*sky(n,open),P),1.);
}`;

export const skyVertex = /* glsl */`varying vec3 V; uniform vec3 eye; void main(){ V=position; vec4 p=projectionMatrix*viewMatrix*vec4(position*4000.+eye,1.); gl_Position=vec4(p.xy,p.w*.99999,p.w); }`;
export const skyFragment = /* glsl */`
varying vec3 V; ${NOISE}${LIGHT}
void main(){
  vec3 v=normalize(V); float h=max(v.y,0.);
  // Layers of cloud on a high ceiling.
  vec2 p=v.xz/(h+.22); float t=time*.004;
  float a=fbm(p*.62+vec2(t,.3*t)+1.7), b=fbm(p*1.7+vec2(1.6*t,0.)+a*1.4), c=a*.68+b*.32;
  vec3 k=mix(vec3(.45,.53,.61),vec3(.80,.835,.86),smoothstep(.33,.60,c));
  k=mix(k,vec3(.70,.755,.80),smoothstep(.42,.02,h)*.75);
  k*=1.+.13*max(0.,dot(v,normalize(vec3(-.45,.3,-.6))));
  k=mix(k,HAZE*1.28,smoothstep(.10,.0,v.y)*.55);
  gl_FragColor=show(k*1.06,1.);
}`;

export const waterVertex = /* glsl */`uniform mat4 mirror; varying vec3 P; varying vec4 M; void main(){ P=position; M=mirror*vec4(P,1.); gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }`;
export const waterFragment = (rings: number) => /* glsl */`
uniform sampler2D reflection, bed; uniform vec4 rings[${rings}]; uniform vec3 raft;
varying vec3 P; varying vec4 M;
${NOISE}${LIGHT}
void main(){
  vec3 to=eye-P; float d=length(to); vec3 v=to/d;
  // Ripples run across the river; each size fades before it would shimmer.
  vec2 p=P.xz; float px=d*d/(max(2.,eye.y)*1500.); vec2 s=vec2(0.), warp=noised(p*.11+time*.03).yz*1.4;
  s+=noised(p*vec2(.30,.55)+warp+vec2(time*.10,time*.30)).yz*.055;
  s+=noised(p*vec2(1.2,2.1)+warp+vec2(-time*.22,time*.62)).yz*.12*smoothstep(1.4,.3,px);
  s+=noised(mat2(.96,.28,-.28,.96)*p*vec2(3.2,5.4)-warp+vec2(time*.45,time*1.05)).yz*.20*smoothstep(.55,.1,px);
  s+=noised(mat2(.97,-.24,.24,.97)*p*vec2(8.,12.5)+vec2(-time*.8,time*1.7)).yz*.17*smoothstep(.24,.05,px);
  float gust=noised(p*vec2(.045,.028)+vec2(time*.02,time*.035)).x; s*=.28+.95*gust;
  for(int i=0;i<${rings};i++){
    float age=time-rings[i].z; if(age<0.||age>9.) continue;
    vec2 e=p-rings[i].xy; float r=length(e), front=r-age*.85;
    s+=e/max(r,.05)*sin(front*9.)*rings[i].w*.5*exp(-front*front*2.6)*exp(-age*.42)*smoothstep(0.,.25,age);
  }
  vec3 n=normalize(vec3(-s.x*.42,1.,-s.y*.42));
  vec2 u=M.xy/M.w; vec2 bend=s*vec2(.030,.085)*clamp(26./d+.12,.12,1.4);
  vec3 image=texture2D(reflection,clamp(u+bend,.001,.999)).rgb*.72+texture2D(reflection,clamp(u+bend*2.2+vec2(0.,.004),.001,.999)).rgb*.28;
  // A tilted ripple shows a different height of the sky.
  float facing=max(.0,dot(n,v)), F=.035+.965*pow(1.-facing,4.6);
  F=mix(F,F*.72+.045,smoothstep(20.,120.,d));
  vec2 g=(p-vec2(-140.,-370.))/vec2(280.,500.); vec4 b=texture2D(bed,g);
  float inside=step(0.,min(min(g.x,1.-g.x),min(g.y,1.-g.y))), deep=mix(3.,max(0.,-b.r),inside)/max(.35,v.y), open=mix(1.,b.g,inside);
  vec3 body=vec3(.046,.108,.084)*(.88+.24*noised(p*.05).x);
  vec2 stone=p+s*.12*min(deep,1.5); vec3 floorColor=vec3(.105,.098,.055)*(.35+1.2*fbm(stone*.9))*(.6+.8*noised(stone*3.4).x);
  vec3 seen=mix(body,floorColor*vec3(.8,1.,.8),exp(-deep*vec3(1.35,.95,1.15)));
  vec3 c=mix(seen*sky(n,.45+.55*open),image,clamp(F*1.12,0.,1.));
  // The raft keeps the sky off the water under it.
  vec2 k=P.xz-raft.xz; k=mat2(.878,.479,-.479,.878)*k; k=max(abs(k)-vec2(1.05,4.0),0.); c*=1.-.62*exp(-dot(k,k)*2.2);
  // Foam and bamboo leaves caught at the edge.
  c+=vec3(.05)*smoothstep(.16,.02,-b.r+.1*(noised(p*5.+time*.2).x-.5))*inside;
  gl_FragColor=show(hazed(c,P),1.);
}`;
