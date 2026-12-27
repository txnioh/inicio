/** What every surface of the valley shares: a veiled sun, soft shade, pale haze, and colours chosen by hand for each tone.
 * Painted as in an animated adventure game, on the grey, bright day of the photograph. */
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

/** Towards the sun: from the left, a little behind whoever looks down the river. */
export const SUN = [-.60, .62, .30] as const;

const SHADE = /* glsl */`
uniform vec3 eye; uniform float time, raw, clip;
uniform highp sampler2DShadow nearMap, farMap, raftMap; uniform mat4 nearLight, farLight, raftLight;
#define C(r,g,b) pow(vec3(r,g,b),vec3(2.2))
const vec3 SUN=normalize(vec3(${SUN.join(',')}));
vec3 decode(vec3 c){ return pow(max(c,0.),vec3(2.2)); }
vec3 tones(vec3 dark, vec3 mid, vec3 light, float t){ return mix(mix(dark,mid,smoothstep(.02,.5,t)),light,smoothstep(.5,1.,t)); }
float shaded(highp sampler2DShadow m, vec3 q, float r){
  float s=texture(m,q); if(raw>.5) return s;
  s+=texture(m,q+vec3(r,.4*r,0.))+texture(m,q+vec3(-.4*r,r,0.))+texture(m,q+vec3(-r,-.4*r,0.))+texture(m,q+vec3(.4*r,-r,0.));
  return s*.2;
}
bool within(vec3 q){ return q.x>.002&&q.x<.998&&q.y>.002&&q.y<.998&&q.z<1.; }
/** How much sun arrives at p: 0 in the shade of something, less under a passing cloud. */
float sunny(vec3 p, float soft){
  float s=1.; vec3 q=(nearLight*vec4(p,1.)).xyz;
  if(within(q)) s=shaded(nearMap,q,soft/4096.);
  else { q=(farLight*vec4(p,1.)).xyz; if(within(q)) s=shaded(farMap,q,1.4/4096.); }
  if(raw<.5){ q=(raftLight*vec4(p,1.)).xyz; if(within(q)) s=min(s,shaded(raftMap,q,1./1024.)); }
  return mix(.26,1.,s)*(1.-.25*smoothstep(.45,.65,fbm(p.xz*.0042+vec2(time*.0035,time*.0015)+.37)));
}
`;

export const LIGHT = /* glsl */`${SHADE}
/** What light does to a plain colour: warm where the sun falls, blue where only the sky does. */
vec3 lamp(vec3 n, float open, float lit){
  vec3 shade=mix(vec3(.36,.40,.36),vec3(.50,.57,.66),n.y*.5+.5)*(.40+.60*open);
  return mix(shade,vec3(1.14,1.07,.93)*(.70+.30*open),lit);
}
vec3 heavens(vec3 v){
  float h=max(v.y,0.), s=max(0.,dot(v,SUN)); vec3 c=mix(C(.80,.85,.885),C(.915,.935,.955),smoothstep(.0,.50,h));
  return c+C(1.,.95,.82)*(.10*pow(s,3.)+.10*pow(s,14.));
}
/** Each range of peaks is paler and bluer than the one before it. */
vec3 hazed(vec3 c, vec3 p){
  vec3 to=p-eye; float d=length(to), f=1.-exp(-pow(d*.00165,1.42)), low=.34*exp(-max(p.y,0.)/34.)*smoothstep(260.,900.,d);
  f=1.-(1.-f)*(1.-low); return mix(c,mix(C(.41,.54,.64),heavens(vec3(to.x/d,0.,to.z/d)),smoothstep(350.,2600.,d)*.92+.22*low),f);
}
vec4 show(vec3 c, float a){
  if(raw>.5) return vec4(c,1.);
  // Straight up to a gentle shoulder: the colours stay as they were mixed.
  c=mix(c,1.-.3*exp(-(c-.7)/.3),step(.7,c));
  c=mix(vec3(dot(c,vec3(.25,.65,.10))),c,1.10);
  c=mix(c*12.92, 1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055, step(.0031308,c));
  c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;
  return vec4(c,a);
}
/** The meadow: broad patches of teal, green and straw, the same for the ground and for the blades that grow on it. */
vec3 meadow(vec2 q){
  float a=fbm(q*.045+3.), b=fbm(q*.16+7.);
  vec3 c=mix(C(.31,.42,.22),C(.46,.52,.27),smoothstep(.34,.58,a+.35*(b-.5)));
  return mix(c,C(.64,.58,.38),smoothstep(.52,.70,b*.6+a*.45));
}
#define CUT(p) if(clip>.5&&(p).y<-.03) discard;
#define SHADOWS_ONLY if(raw>1.5){ gl_FragColor=vec4(1.); return; }
`;

export const plantVertex = /* glsl */`
${NOISE}${SHADE}
attribute vec4 data; attribute vec4 spot; attribute vec4 more;
uniform float sway;
varying float cast_; varying vec2 at, root; varying vec3 P, N; varying vec4 D; varying vec3 look; varying float nearby;
void main(){
  at=uv; D=data;
  vec3 p=position, n=normal;
  #ifdef INSTANCED
    float c=cos(more.x), s=sin(more.x); mat2 turn=mat2(c,-s,s,c);
    p*=spot.w; p.xz=turn*p.xz; n.xz=turn*n.xz; p+=spot.xyz; look=more.yzw; root=spot.xz;
    float phase=dot(spot.xz,vec2(.31,.17));
  #else
    look=vec3(.5,1.,1.); root=position.xz; float phase=0.;
  #endif
  // Gusts cross the valley in waves; the plant leans, and each bunch of leaves trembles on its own.
  float gust=.55+.75*smoothstep(-.2,1.,sin(time*.9-p.x*.09-p.z*.06)*.6+sin(time*.37+p.z*.05)*.5), a=data.g*sway*gust;
  p.x+=a*(.05+sin(time*.75+phase+p.y*.12)*.12+sin(time*2.1+p.z*1.4+p.y*1.1)*.035);
  p.z+=a*(cos(time*.6+phase*1.3+p.y*.1)*.08+sin(time*1.7+p.x*1.6+p.y*.9)*.03);
  p.y+=a*sin(time*2.3+p.x*1.7+p.z*1.3)*.02;
  P=p; N=n; nearby=distance(p,eye);
  // The shade is looked up once per corner: broad, clean shapes, and far less work.
  cast_=raw>1.5?1.:sunny(p+n*.4+SUN*(data.a<.2?1.3:.15),3.);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;

export const plantFragment = /* glsl */`
uniform sampler2D map; uniform float veil;
varying float cast_; varying vec2 at, root; varying vec3 P, N; varying vec4 D; varying vec3 look; varying float nearby;
${NOISE}${LIGHT}
void main(){
  CUT(P)
  float kind=D.a*255., a=1.; vec4 t=vec4(.7,0.,.5,1.); bool leaf=kind<50.;
  if(leaf){
    t=texture2D(map,at); a=t.a; t.rgb/=max(t.a,.02);
    vec2 size=vec2(textureSize(map,0)), dx=dFdx(at)*size, dy=dFdy(at)*size;
    float mip=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))));
    // Leaves must not melt away as they shrink.
    a*=1.+mip*.16;
    a=clamp((a-.45)/max(fwidth(a),.001)+.5,0.,1.);
  }
  // Fades between two levels of detail, and out of the way of the eye.
  float speck=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
  if(look.z<1.&&(look.z>=0.?speck>=look.z:speck<1.+look.z)) discard;
  if(raw<.5&&nearby<veil&&(nearby<veil*.62||speck>=smoothstep(veil*.45,veil,nearby))) discard;
  if(a<(raw>1.5?.5:.08)) discard;
  SHADOWS_ONLY
  vec3 n=normalize(N), v=normalize(eye-P); float open=D.r*look.y, hue=look.x;
  float cell=floor(at.x*4.)+4.*floor(at.y*2.); bool grass=leaf&&cell>4.5&&cell<5.5;
  #ifndef INSTANCED
    cell=20.+floor(at.x*2.)+2.*floor(at.y*2.); grass=false;
  #endif
  float side=dot(n,SUN);
  float lit=smoothstep(-.25,.72,side)*cast_;
  // Tone: the sun on the cushion, the sky above it, and the brushwork of the single leaves.
  float tone=-.02+.20*open+.70*lit*(.45+.55*open)+(t.r-.70)*.46+(D.b-.5)*.10;
  // Leaves between the eye and the sun light up.
  tone+=.16*cast_*pow(max(0.,dot(-v,SUN)),2.);
  vec3 c;
  if(grass){ c=meadow(root); c*=lamp(vec3(0.,1.,0.),.5+.5*t.b,cast_*.96)*(.80+.34*t.b+.25*(t.r-.7)); c+=C(.80,.80,.55)*.05*cast_*smoothstep(.45,1.,t.b); }
  else if(!leaf){
    c=tones(C(.12,.11,.11),C(.25,.21,.18),C(.50,.44,.36),.1+.75*lit+.35*(noised(P.xy*vec2(9.,3.)+P.z*7.).x-.5));
    if(kind>250.) c=tones(C(.12,.24,.15),C(.35,.45,.20),C(.68,.72,.38),.1+.7*lit);
  }
  else if(cell<1.5) c=tones(C(.05,.15,.12),mix(C(.17,.31,.16),C(.29,.39,.15),D.b),C(.58,.66,.31),tone);
  else if(cell<3.5) c=tones(mix(C(.04,.14,.13),C(.08,.16,.10),hue),mix(C(.14,.28,.17),C(.27,.35,.16),fract(hue*3.7)),mix(C(.42,.55,.31),C(.57,.62,.32),fract(hue*3.7)),tone);
  else if(cell<4.5){
    c=tones(C(.19,.18,.14),mix(C(.44,.33,.22),C(.42,.44,.24),hue),mix(C(.74,.56,.38),C(.70,.70,.42),hue),tone);
  }
  else if(cell<6.5) c=tones(C(.07,.21,.17),mix(C(.20,.38,.22),C(.36,.47,.22),hue),C(.62,.70,.38),tone);
  else if(cell<7.5) c=t.g>.5?tones(C(.42,.12,.38),mix(C(.76,.28,.60),C(.62,.30,.66),step(.6,hue)),C(.96,.66,.84),tone+.16):tones(C(.07,.21,.17),C(.22,.39,.22),C(.58,.67,.36),tone);
  // The climber by the bridge: olive green, a few yellow leaves, and brown ones that hang.
  else if(cell<20.5) c=tones(C(.08,.17,.06),C(.26,.37,.10),C(.55,.62,.24),tone);
  else if(cell<21.5) c=tones(C(.28,.28,.06),C(.60,.60,.14),C(.82,.80,.34),tone);
  else if(cell<22.5) c=tones(C(.15,.11,.08),C(.35,.27,.15),C(.62,.50,.28),tone);
  else c=tones(C(.05,.15,.10),C(.17,.29,.13),C(.46,.56,.27),tone);
  gl_FragColor=show(hazed(c,P),a);
}`;

export const solidVertex = /* glsl */`
attribute vec4 data; uniform vec3 eye;
varying vec3 P, N, Q; varying vec4 D; varying float kind, size;
void main(){
  vec4 p=vec4(position,1.); vec3 n=normal; Q=position; mat4 m=modelMatrix;
  #ifdef USE_INSTANCING
    m=m*instanceMatrix; Q+=instanceMatrix[3].xyz;
  #endif
  p=m*p; P=p.xyz; vec3 s=vec3(dot(m[0].xyz,m[0].xyz),dot(m[1].xyz,m[1].xyz),dot(m[2].xyz,m[2].xyz)); size=sqrt(s.x);
  N=mat3(m)*(n/s); D=data; kind=uv.x;
  #ifdef OUTLINE
    // People are drawn with a line round them: their back, a little larger, in a dark tone of the same colour.
    if(abs(kind-4.)>.5||P.y<-.5){ gl_Position=vec4(2.,2.,2.,1.); return; }
    P+=normalize(N)*min(.03,.0011*distance(P,eye)+.0015); p.xyz=P;
  #endif
  gl_Position=projectionMatrix*viewMatrix*p;
}`;

export const outlineFragment = /* glsl */`
varying vec3 P, N, Q; varying vec4 D; varying float kind, size;
${NOISE}${LIGHT}
void main(){ CUT(P) vec3 c=decode(D.rgb); gl_FragColor=show(hazed(c*c*.35+vec3(.018,.012,.022),P),1.); }`;

export const solidFragment = /* glsl */`
varying vec3 P, N, Q; varying vec4 D; varying float kind, size;
${NOISE}${LIGHT}
void main(){
  CUT(P) SHADOWS_ONLY
  vec3 n=normalize(N), v=normalize(eye-P); if(dot(n,v)<0.) n=-n;
  vec3 c=decode(D.rgb); float open=D.a, k=floor(kind+.5), shine=0.;
  vec2 q=abs(n.y)>.6?Q.xz:vec2(abs(n.x)>abs(n.z)?Q.z:Q.x,Q.y);
  float fine=smoothstep(70.,10.,distance(P,eye)), soft=.40;
  if(k==1.){ // pale stone, in slabs, with a little moss in the joints
    float s=fbm(q*.5); c*=.88+.26*s; vec2 b=q*vec2(.62,.95); b.x+=.5*floor(b.y); vec2 f=abs(fract(b)-.5); float joint=smoothstep(.465,.49,max(f.x,f.y));
    c*=.94+.12*hash(floor(b)); c=mix(c,c*vec3(.52,.62,.56),joint*.7*fine); c=mix(c,meadow(P.xz)*.8,smoothstep(.55,.70,s+.3*joint)*.55*step(.5,n.y)*fine);
    c*=mix(vec3(.50,.66,.66),vec3(1.),smoothstep(.05,.30,P.y+.10*s));
  }else if(k==2.){ // courses of cut stone, each with a lighter edge
    vec2 b=q*vec2(1.0,1.9); b.x+=floor(b.y)*.5; vec2 id=floor(b), f=fract(b), e=min(f,1.-f)/vec2(1.0,1.9); float d=min(e.x,e.y)+.012*(noised(q*5.).x-.5);
    c*=.86+.26*hash(id); c*=mix(1.,mix(.55,1.,smoothstep(.008,.03,d))*(1.+.16*smoothstep(.10,.03,d)),fine*.9+.1);
    c=mix(c,C(.36,.42,.27),smoothstep(.50,.62,fbm(q*.45+9.)+.22*smoothstep(2.5,0.,P.y)+.12*max(0.,n.y))*.7); c*=mix(vec3(.45,.62,.62),vec3(1.),smoothstep(.0,.45,P.y+.15*fbm(q)));
  }else if(k==3.){ c*=.90+.22*fbm(vec2(q.x*2.4,q.y*.5)+Q.z*.3); }
  else if(k==4.||k==6.){ soft=.09; }
  float lit=smoothstep(.0,soft,dot(n,SUN))*sunny(P+n*.05+SUN*.04,k==4.?1.:1.6);
  if(k==4.||k==6.){
    // Flat light and flat shade; skin and light cloth shade towards rose and lilac.
    vec3 shade=mix(vec3(.50,.48,.68),vec3(.82,.60,.60),step(1.2,c.r/max(c.b,.02))*step(.45,c.r));
    c*=mix(shade*(.75+.25*open),vec3(1.04,1.,.94),lit); c+=c*.35*pow(1.-max(0.,dot(n,v)),3.)*(.3+.7*lit);
  }else if(k==7.) c=c*(.80+.5*pow(max(0.,dot(n,v)),1.5))+C(1.,.55,.20)*.12*max(0.,dot(n,v));
  else c*=lamp(n,open,lit);
  gl_FragColor=show(hazed(c,P),1.);
}`;

/** Boulders: large planes, worn pale edges, and moss on top. */
export const rockFragment = /* glsl */`
varying vec3 P, N, Q; varying vec4 D; varying float kind, size;
${NOISE}${LIGHT}
void main(){
  CUT(P) SHADOWS_ONLY
  float d=distance(P,eye), open=D.r, edge=D.g, k=1./size; vec3 n=normalize(N), q=P*k;
  // Brush strokes: long planes that follow the fall of the rock.
  vec2 w=vec2(q.x*.8+q.z*.6,q.y), u=vec2(q.z*.8-q.x*.6,q.y);
  vec3 g=noised(vec2(w.x*13.,w.y*4.5)+fbm(u*5.)*2.), h=noised(vec2(u.x*27.,w.y*8.)+5.);
  float cut=floor(g.x*4.)/4.; vec3 r=noised(vec2(w.x*6.,q.y*11.)+fbm(w*2.)*1.5+9.); float ledge=floor(r.x*3.)/3.; vec3 m=normalize(n+vec3(0.,.5,0.)*(ledge-.33)+vec3(.8,0.,.6)*(g.y*.10+(cut-.4)*.35)+vec3(-.6,.1,.8)*h.y*.05);
  float cast_=sunny(P+n*.10+SUN*.08,1.6), lit=smoothstep(-.05,.62,dot(m,SUN))*cast_;
  float tone=-.02+.22*open+.66*lit+(edge-.5)*1.1*(.4+.6*cast_)+(h.x-.5)*.12+(ledge-.33)*.16;
  vec3 stone=tones(C(.25,.28,.30),C(.48,.48,.45),C(.80,.77,.69),tone);
  stone=mix(stone,stone*C(.86,.93,.84),smoothstep(.45,.7,fbm(w*3.+2.)));
  // Rain leaves dark streaks under the shelves.
  stone*=1.-.22*smoothstep(.55,.72,noised(vec2(w.x*34.,w.y*2.2)).x)*(1.-smoothstep(.45,.75,n.y));
  float moss=fbm(P.xz*k*7.+w.y*3.), green=smoothstep(.60,.70,n.y+.40*(moss-.45)-.10+.16*smoothstep(.20,.04,D.b));
  vec3 grass=meadow(P.xz); float bush=fbm(P.xz*k*26.);
  grass=mix(grass,C(.16,.32,.20),smoothstep(.45,.62,bush)*.3); grass*=lamp(n,open,smoothstep(-.1,.6,dot(n,SUN))*cast_)*(.86+.3*bush);
  vec3 c=mix(stone,grass,green); c=mix(c,c*vec3(.55,.72,.70),smoothstep(.28,.05,P.y));
  gl_FragColor=show(hazed(c,P),1.);
}`;

export const groundVertex = /* glsl */`
attribute vec3 data; varying vec3 P, N, D;
void main(){ P=position; N=normal; D=data; gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }`;

export const groundFragment = /* glsl */`
varying vec3 P, N, D;
${NOISE}${LIGHT}
void main(){
  CUT(P) SHADOWS_ONLY
  vec3 n=normalize(N); float d=distance(P,eye), open=D.x, inland=D.y, right=D.z;
  vec2 q=P.xz; float mid=fbm(q*.42), small=fbm(q*1.9), near_=smoothstep(60.,10.,d);
  vec3 grass=meadow(q)*(.92+.20*small);
  // Strokes of the brush where no blade is drawn.
  grass*=1.+.16*near_*(noised(q*vec2(11.,4.)).x-.5);
  vec3 soil=mix(C(.47,.39,.29),C(.62,.53,.39),small), sand=C(.60,.55,.43);
  vec3 paving=mix(C(.62,.55,.47),C(.74,.68,.59),mid);
  vec2 slab=(mat2(.94,.34,-.34,.94)*q)*vec2(.8,1.15); slab.x+=.5*floor(slab.y)+.12*mid; vec2 joint=abs(fract(slab)-.5); float gap=smoothstep(.44,.48,max(joint.x,joint.y)+.03*(small-.5));
  paving*=.92+.16*hash(floor(slab)); paving=mix(paving,grass*.75,gap*smoothstep(80.,15.,d)*.8);
  vec3 c=mix(grass,soil,smoothstep(.82,.60,n.y)*.75);
  c=mix(c,sand,smoothstep(.75,.25,inland+mid*.9-.35)*smoothstep(1.6,.6,P.y));
  // The landing on the right and its lane.
  float along=-q.y, lane=right*smoothstep(60.,62.,along)*(1.-smoothstep(7.5+3.*mid,8.1+3.*mid,inland-9.*smoothstep(82.,62.,along)-1.*mid))*smoothstep(170.,130.,along)*smoothstep(.72,.88,n.y);
  c=mix(c,soil,right*smoothstep(.5,.0,abs(lane-.5))*.6); c=mix(c,paving,smoothstep(.35,.65,lane));
  float hill_=0., far=smoothstep(110.,190.,length(q+vec2(0.,20.)));
  if(far>0.){
    vec2 f=mat2(.94,.34,-.34,.94)*q; float id=hash(floor(f*vec2(.018,.034)));
    vec3 plot=id<.35?C(.66,.62,.40):id<.6?C(.48,.55,.32):C(.36,.47,.29); plot*=.9+.2*smoothstep(.3,.7,abs(fract(f.x*.22)-.5)*2.);
    vec2 e=abs(fract(f*vec2(.018,.034))-.5); plot=mix(plot,C(.24,.35,.23),smoothstep(.47,.485,max(e.x,e.y)));
    vec3 wild=mix(meadow(q*.3),C(.17,.31,.21),smoothstep(.48,.60,fbm(q*.05))*.7);
    c=mix(c,mix(wild,plot,smoothstep(9.,5.,P.y)*smoothstep(.44,.52,fbm(q*.009+5.))),far); open=mix(open,1.,far);
    // The peaks: a coat of trees in rounded cushions, darker in the gullies, with a little bare rock where it is steep.
    float hill=smoothstep(7.,16.,P.y); vec2 w=vec2(q.x+q.y*.35,q.y-q.x*.35)*.055+P.y*vec2(.012,.02); float b0=fbm(w), bx=fbm(w+vec2(.16,0.)), by=fbm(w+vec2(0.,.16)), big=fbm(w*.22+3.);
    n=normalize(mix(n,n+vec3(b0-bx,.10*(b0-.5),b0-by)*4.2,hill)); float t=.10+.66*smoothstep(-.10,.80,dot(n,SUN))+.9*(b0-.5)+.7*(big-.5);
    vec3 wood=tones(C(.10,.22,.22),C(.24,.37,.27),C(.50,.58,.36),t), bare=tones(C(.30,.36,.38),C(.52,.56,.54),C(.78,.78,.72),t+.1);
    c=mix(c,mix(wood,bare,smoothstep(.62,.50,n.y)*smoothstep(.56,.66,fbm(w*.6+8.)+.12*(b0-.5))),hill); hill_=hill;
  }
  float cast_=sunny(P+n*.12,1.8), lit=smoothstep(-.05,.45,dot(n,SUN))*cast_;
  c*=mix(vec3(.55,.70,.68),vec3(1.),smoothstep(.0,.30,P.y));
  gl_FragColor=show(hazed(c*mix(lamp(n,.35+.65*open,lit),vec3(.62+.38*cast_),hill_),P),1.);
}`;

export const skyVertex = /* glsl */`varying vec3 V; uniform vec3 eye; void main(){ V=position; vec4 p=projectionMatrix*viewMatrix*vec4(position*4000.+eye,1.); gl_Position=vec4(p.xy,p.w*.99999,p.w); }`;
export const skyFragment = /* glsl */`
varying vec3 V; ${NOISE}${LIGHT}
void main(){
  vec3 v=normalize(V); float h=max(v.y,0.); vec3 c=heavens(v);
  // One wide sheet of cloud in three tones, laid on in long slanting strokes.
  vec2 p=v.xz/(h+.30); p=mat2(.88,.47,-.47,.88)*p+vec2(time*.0022,0.); vec2 bend=vec2(fbm(p*.9),fbm(p*.9+7.))-.5;
  float a=fbm(p*vec2(.62,1.25)+bend*1.5+2.), b=fbm(p*vec2(1.7,3.4)+bend*2.6+11.), t=a+.30*(b-.5), high=smoothstep(.02,.26,h);
  c=mix(c,C(.76,.825,.89),smoothstep(.50,.60,t)*.85*high); c=mix(c,C(1.,.995,.975),smoothstep(.485,.38,t)*.95*high);
  c=mix(c,C(.86,.89,.93),smoothstep(.025,.0,abs(t-.50))*.25*high);
  gl_FragColor=show(c,1.);
}`;

/** Mist: sheets that always face the eye. spot = where, wide, tall; more = height, seed, -, strength. */
export const veilVertex = /* glsl */`
attribute vec4 spot; attribute vec4 more; uniform vec3 eye; uniform float time;
varying vec2 at; varying vec3 P; varying vec4 M;
void main(){
  M=more; at=uv; vec3 b=vec3(spot.x,more.x,spot.y), f=normalize(vec3(eye.x-b.x,0.,eye.z-b.z)); b.x+=sin(time*.02+more.y)*22.;
  P=b+vec3(f.z,0.,-f.x)*position.x*spot.z+vec3(0.,(position.y+.5)*spot.w,0.); gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
export const veilFragment = /* glsl */`
varying vec2 at; varying vec3 P; varying vec4 M;
${NOISE}${LIGHT}
void main(){
  CUT(P)
  vec2 q=at-.5; float n=fbm(vec2(q.x*7.+M.y+time*.006,q.y*2.6)+fbm(q*vec2(3.,2.)+time*.004+M.y)*1.2);
  float a=smoothstep(.36,.66,n)*smoothstep(.5,.16,abs(q.x))*smoothstep(0.,.30,at.y)*smoothstep(1.,.35,at.y)*M.w*smoothstep(60.,260.,distance(P,eye));
  if(a<.004) discard; gl_FragColor=show(C(.78,.84,.885),a);
}`;

/** Leaves in the wind, in a box that travels with the eye. */
export const petalVertex = /* glsl */`
attribute vec4 spot; uniform vec3 eye; uniform float time; varying float hue; varying float face; varying vec2 at; varying vec3 P;
void main(){
  vec3 box=vec3(44.,18.,44.), w=vec3(1.1,-.42,.55)*time*(.7+.6*spot.w)+vec3(sin(time*.7+spot.w*40.),sin(time*.9+spot.w*70.)*.5,cos(time*.6+spot.w*30.))*.8;
  vec3 c=eye+(fract(spot.xyz+(w-eye)/box)-.5)*box; float a=time*(1.2+2.*spot.w)+spot.w*90., b=time*.9+spot.w*50.;
  vec3 u=vec3(cos(a),sin(a)*sin(b),sin(a)*cos(b)), v=vec3(0.,cos(b),-sin(b)); float s=.05+.035*spot.w; at=uv; hue=spot.w; face=abs(dot(cross(u,v),normalize(eye-c)));
  P=c+(u*position.x+v*position.y*1.5)*s*smoothstep(1.2,3.5,distance(c,eye)); gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
export const petalFragment = /* glsl */`
varying float hue; varying float face; varying vec2 at; varying vec3 P;
${NOISE}${LIGHT}
void main(){ vec2 q=at-.5; if(length(q*vec2(1.+q.y*1.2,1.))>.46||P.y<.03) discard; vec3 c=hue<.5?C(.62,.64,.26):hue<.8?C(.76,.68,.30):C(.55,.38,.22); gl_FragColor=show(hazed(c*(.72+.38*face),P),1.); }`;

export const waterVertex = /* glsl */`uniform mat4 mirror; varying vec3 P; varying vec4 M; void main(){ P=position; M=mirror*vec4(P,1.); gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }`;
export const waterFragment = (rings: number) => /* glsl */`
uniform sampler2D reflection, bed; uniform vec4 rings[${rings}]; uniform vec3 raft;
varying vec3 P; varying vec4 M;
${NOISE}${LIGHT}
float caustic(vec2 p){ // bright threads where two moving nets meet
  float a=abs(noised(p*1.5+vec2(time*.16,time*.11)).x-.5), b=abs(noised(mat2(.8,.6,-.6,.8)*p*1.9-vec2(time*.13,-time*.15)+4.).x-.5); return pow(max(0.,1.-3.2*(a+b)),2.);
}
void main(){
  vec3 to=eye-P; float d=length(to); vec3 v=to/d;
  vec2 p=P.xz; float px=d*d/(max(2.,eye.y)*1500.); vec2 s=vec2(0.), warp=noised(p*.11+time*.03).yz*1.4;
  s+=noised(p*vec2(.26,.60)+warp+vec2(time*.10,time*.30)).yz*.070;
  s+=noised(p*vec2(.95,2.2)+warp+vec2(-time*.22,time*.62)).yz*.115*smoothstep(1.6,.3,px);
  s+=noised(mat2(.96,.28,-.28,.96)*p*vec2(2.6,5.)-warp+vec2(time*.45,time*1.05)).yz*.10*smoothstep(.6,.1,px);
  float gust=noised(p*vec2(.045,.028)+vec2(time*.02,time*.035)).x; s*=.35+.75*gust;
  float ring_=0.;
  for(int i=0;i<${rings};i++){
    float age=time-rings[i].z; if(age<0.||age>9.) continue;
    vec2 e=p-rings[i].xy; float r=length(e), front=r-age*.85, wave=exp(-front*front*2.6)*exp(-age*.42)*smoothstep(0.,.25,age);
    s+=e/max(r,.05)*sin(front*9.)*rings[i].w*.5*wave; ring_+=smoothstep(.55,.95,sin(front*9.))*wave*rings[i].w;
  }
  vec3 n=normalize(vec3(-s.x*.42,1.,-s.y*.42));
  vec2 u=M.xy/M.w, bend=s*vec2(.026,.075)*clamp(26./d+.12,.12,1.4);
  vec3 image=texture2D(reflection,clamp(u+bend,.001,.999)).rgb*.6+texture2D(reflection,clamp(u+bend*2.4+vec2(0.,.004),.001,.999)).rgb*.4;
  vec2 g=(p-vec2(-140.,-370.))/vec2(280.,500.); vec4 b=texture2D(bed,g);
  float inside=step(0.,min(min(g.x,1.-g.x),min(g.y,1.-g.y))), down=mix(3.,max(0.,-b.r),inside), deep=down/max(.40,v.y);
  float sun_=sunny(P+vec3(0.,.05,0.),2.4), wide=noised(p*.05).x;
  // Clear over the sand, then jade, then deep teal.
  vec3 body=mix(C(.36,.56,.47),mix(C(.05,.32,.30),C(.13,.45,.40),smoothstep(.25,.75,wide)),1.-exp(-deep*.55));
  vec2 stone=p+s*.25*min(deep,1.5); vec3 sand=mix(C(.34,.36,.24),C(.56,.53,.37),fbm(stone*.8)); sand+=C(.95,.95,.80)*.16*caustic(stone)*sun_;
  vec3 seen=mix(sand,body,1.-exp(-deep*vec3(1.9,1.15,1.25))); seen+=C(.60,.85,.76)*.05*caustic(p*.55)*sun_*exp(-down*.5);
  seen*=mix(vec3(.50,.62,.78),vec3(1.04,1.02,.96),sun_);
  float facing=max(0.,dot(n,v)), F=.07+.84*pow(1.-facing,2.7); F=mix(F,F*.80+.03,smoothstep(20.,140.,d));
  vec3 c=mix(seen,image,clamp(F,0.,.86));
  // Lines of light on the ripples, and sparks towards the sun.
  float line=noised(p*vec2(1.5,5.5)+warp*2.5+vec2(time*.2,time*.8)).x; c+=C(.80,.92,.90)*.06*smoothstep(.80,.88,line)*sun_*smoothstep(90.,20.,d)*(.4+.6*gust);
  vec3 half_=normalize(v+SUN); float glint=pow(max(0.,dot(n,half_)),220.); c+=vec3(1.,.97,.90)*glint*sun_*.35;
  vec2 cell=p*vec2(1.6,2.6); float star=hash(floor(cell)+floor(time*1.6+hash(floor(cell))*7.)*.13); vec2 o=fract(cell)-.5; c+=vec3(1.,.98,.9)*step(.988,star)*smoothstep(.16,.02,abs(o.x)+abs(o.y))*sun_*smoothstep(70.,25.,d)*.22;
  // Foam: a soft edge along the banks that comes and goes, and a line round the raft.
  float lap=down+.05*sin(time*.9+p.y*.5+p.x*.3)+.10*(noised(p*2.2+time*.15).x-.5); float foam=(smoothstep(.13,.07,lap)*.85+smoothstep(.05,.0,abs(lap-.24))*.35)*inside;
  vec2 k=P.xz-raft.xz; k=mat2(.878,.479,-.479,.878)*k; float away=length(max(abs(k)-vec2(1.05,4.),0.)); foam=max(foam,smoothstep(.05,.0,abs(away-.20-.05*sin(k.y*3.+time*2.)))*.6); c*=1.-.45*exp(-away*away*9.);
  foam=max(foam,min(1.,ring_)*.55); c=mix(c,vec3(.90,.98,.97)*mix(vec3(.62,.74,.88),vec3(1.),sun_),clamp(foam,0.,1.)*.24);
  gl_FragColor=show(hazed(c,P),1.);
}`;
