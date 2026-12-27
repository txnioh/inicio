/** What every surface of the valley shares: one warm sun, blue shade, bright haze, and colours chosen by hand for each tone.
 * Painted rather than measured: fresh, bright and clean, as in an animated adventure game. */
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
  return s*(1.-.55*smoothstep(.50,.60,fbm(p.xz*.0042+vec2(time*.0035,time*.0015)+.37)));
}
`;

export const LIGHT = /* glsl */`${SHADE}
/** What light does to a plain colour: warm where the sun falls, blue where only the sky does. */
vec3 lamp(vec3 n, float open, float lit){
  vec3 shade=mix(vec3(.30,.36,.30),vec3(.34,.44,.66),n.y*.5+.5)*(.45+.55*open);
  return mix(shade,vec3(1.10,1.02,.86)*(.72+.28*open),lit);
}
vec3 air(float y, float s){ return mix(mix(C(.50,.78,.91),C(.76,.93,.93),exp(-max(y,0.)/90.)),C(1.,.95,.80),.45*s*s*s); }
vec3 hazed(vec3 c, vec3 p){
  vec3 to=p-eye; float d=length(to), f=1.-exp(-pow(d*.00056,1.2));
  // Mist lies on the plain, and the towers rise out of it.
  float m=.72*exp(-max(p.y,0.)/20.)*smoothstep(220.,900.,d);
  f=1.-(1.-f)*(1.-m); return mix(c,air(p.y,max(0.,dot(to/d,SUN))),f);
}
vec4 show(vec3 c, float a){
  if(raw>.5) return vec4(c,1.);
  // Straight up to a gentle shoulder: the colours stay as they were mixed.
  c=mix(c,1.-.3*exp(-(c-.7)/.3),step(.7,c));
  c=mix(vec3(dot(c,vec3(.25,.65,.10))),c,.95);
  c=mix(c*12.92, 1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055, step(.0031308,c));
  c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;
  return vec4(c,a);
}
/** The meadow: broad patches of teal, green and straw, the same for the ground and for the blades that grow on it. */
vec3 meadow(vec2 q){
  float a=fbm(q*.045+3.), b=fbm(q*.16+7.);
  vec3 c=mix(C(.28,.60,.40),C(.52,.73,.35),smoothstep(.34,.58,a+.35*(b-.5)));
  return mix(c,C(.78,.80,.42),smoothstep(.52,.70,b*.6+a*.45));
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
  float tone=.02+.26*open+.60*lit*(.45+.55*open)+(t.r-.70)*.42+(D.b-.5)*.10;
  // Leaves between the eye and the sun light up.
  tone+=.16*cast_*pow(max(0.,dot(-v,SUN)),2.);
  vec3 c;
  if(grass){ c=meadow(root); c*=lamp(vec3(0.,1.,0.),.5+.5*t.b,cast_*.96)*(.80+.34*t.b+.25*(t.r-.7)); c+=C(.90,.92,.55)*.05*cast_*smoothstep(.45,1.,t.b); }
  else if(!leaf){
    if(kind>235.) c=tones(C(.80,.42,.62),C(.98,.66,.78),C(1.,.95,.95),.25+.6*lit+.5*at.x-.2);
    else if(kind>225.) c=tones(C(.12,.34,.28),C(.32,.56,.30),C(.62,.78,.40),tone+.1);
    else if(kind>210.) c=tones(C(.07,.36,.34),mix(C(.20,.58,.38),C(.36,.68,.34),D.b),C(.68,.88,.50),.12+.62*lit+.22*at.x+.06*step(.8,at.y))*(raw>.5?.8:1.);
    else if(kind>250.) c=vec3(0.);
    else c=tones(C(.23,.20,.27),C(.46,.36,.33),C(.78,.62,.47),.1+.75*lit+.35*(noised(P.xy*vec2(9.,3.)+P.z*7.).x-.5));
    if(kind>250.) c=tones(C(.16,.36,.27),C(.42,.60,.26),C(.80,.85,.42),.1+.7*lit);
  }
  else if(cell<1.5) c=tones(C(.05,.35,.33),mix(C(.23,.55,.32),C(.43,.64,.29),D.b),C(.82,.88,.48),tone);
  else if(cell<3.5) c=tones(mix(C(.05,.32,.36),C(.09,.37,.27),hue),mix(C(.18,.52,.38),C(.38,.61,.28),fract(hue*3.7)),mix(C(.56,.80,.48),C(.83,.87,.44),fract(hue*3.7)),tone);
  else if(cell<4.5){
    c=hue<.45?tones(C(.50,.13,.20),C(.88,.32,.17),C(1.,.66,.30),tone+.04):hue<.8?tones(C(.60,.32,.14),C(.95,.64,.17),C(1.,.89,.42),tone):tones(C(.64,.32,.52),C(.95,.60,.70),C(1.,.90,.90),tone);
  }
  else if(cell<6.5) c=tones(C(.05,.31,.31),mix(C(.15,.51,.33),C(.33,.62,.27),hue),C(.68,.86,.40),tone);
  else if(cell<7.5) c=t.g>.5?tones(C(.62,.30,.60),mix(C(.92,.54,.72),C(.56,.52,.90),step(.6,hue)),C(1.,.92,.94),tone+.22):tones(C(.06,.33,.31),C(.20,.56,.32),C(.62,.82,.38),tone);
  // The climber by the bridge: green, gold, and a few leaves already red.
  else if(cell<20.5) c=tones(C(.06,.33,.30),C(.30,.62,.24),C(.80,.90,.36),tone+.05);
  else if(cell<21.5) c=tones(C(.52,.34,.14),C(.90,.68,.19),C(1.,.91,.46),tone+.05);
  else if(cell<22.5) c=tones(C(.46,.13,.18),C(.86,.33,.17),C(1.,.66,.32),tone+.05);
  else c=tones(C(.05,.32,.33),C(.17,.54,.34),C(.62,.84,.42),tone+.05);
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
    c=mix(c,C(.30,.58,.34),smoothstep(.50,.62,fbm(q*.45+9.)+.22*smoothstep(2.5,0.,P.y)+.12*max(0.,n.y))*.7); c*=mix(vec3(.45,.62,.62),vec3(1.),smoothstep(.0,.45,P.y+.15*fbm(q)));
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

/** Towers and boulders: large planes, worn pale edges, and green on every shelf. */
export const rockFragment = /* glsl */`
varying vec3 P, N, Q; varying vec4 D; varying float kind, size;
${NOISE}${LIGHT}
void main(){
  CUT(P) SHADOWS_ONLY
  float d=distance(P,eye), open=D.r, edge=D.g, k=1./size; vec3 n=normalize(N), q=P*k; bool tower=size>12.;
  // Brush strokes: long planes that follow the fall of the rock.
  vec2 w=vec2(q.x*.8+q.z*.6,q.y), u=vec2(q.z*.8-q.x*.6,q.y);
  vec3 g=noised(vec2(w.x*13.,w.y*4.5)+fbm(u*5.)*2.), h=noised(vec2(u.x*27.,w.y*8.)+5.);
  float cut=floor(g.x*4.)/4.; vec3 r=noised(vec2(w.x*6.,q.y*11.)+fbm(w*2.)*1.5+9.); float ledge=floor(r.x*3.)/3.; vec3 m=normalize(n+vec3(0.,.5,0.)*(ledge-.33)+vec3(.8,0.,.6)*(g.y*.10+(cut-.4)*.35)+vec3(-.6,.1,.8)*h.y*.05);
  float cast_=sunny(P+n*(tower?1.6:.10)+SUN*(tower?1.:.08),1.6), lit=smoothstep(-.05,.62,dot(m,SUN))*cast_;
  float tone=-.02+.22*open+.66*lit+(edge-.5)*1.1*(.4+.6*cast_)+(h.x-.5)*.12+(ledge-.33)*.16;
  vec3 stone=tones(C(.22,.37,.50),C(.50,.63,.66),C(.93,.91,.80),tone);
  stone=mix(stone,stone*C(.86,.93,.84),smoothstep(.45,.7,fbm(w*3.+2.)));
  // Rain leaves dark streaks under the shelves.
  stone*=1.-.22*smoothstep(.55,.72,noised(vec2(w.x*34.,w.y*2.2)).x)*(1.-smoothstep(.45,.75,n.y));
  float moss=fbm(P.xz*k*7.+w.y*3.), green=smoothstep(.60,.70,n.y+.40*(moss-.45)-(tower?0.:.10)+.16*smoothstep(.20,.04,D.b));
  vec3 grass=meadow(tower?P.xz*.35:P.xz); float bush=fbm(P.xz*k*26.);
  grass=mix(grass,C(.12,.46,.36),smoothstep(.45,.62,bush)*(tower?.75:.3)); grass*=lamp(n,open,smoothstep(-.1,.6,dot(n,SUN))*cast_)*(.86+.3*bush);
  vec3 c=mix(stone,grass,green); c=mix(c,c*vec3(.55,.72,.70),smoothstep(.28,.05,P.y)*(tower?0.:1.));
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
  vec3 soil=mix(C(.70,.55,.38),C(.84,.72,.50),small), sand=C(.90,.83,.62);
  vec3 paving=mix(C(.74,.69,.60),C(.86,.81,.70),mid);
  vec2 slab=(mat2(.94,.34,-.34,.94)*q)*vec2(.8,1.15); slab.x+=.5*floor(slab.y)+.12*mid; vec2 joint=abs(fract(slab)-.5); float gap=smoothstep(.44,.48,max(joint.x,joint.y)+.03*(small-.5));
  paving*=.92+.16*hash(floor(slab)); paving=mix(paving,grass*.75,gap*smoothstep(80.,15.,d)*.8);
  vec3 c=mix(grass,soil,smoothstep(.82,.60,n.y)*.75);
  c=mix(c,sand,smoothstep(.75,.25,inland+mid*.9-.35)*smoothstep(1.6,.6,P.y));
  // The landing on the right and its lane.
  float along=-q.y, lane=right*smoothstep(60.,62.,along)*(1.-smoothstep(7.5+3.*mid,8.1+3.*mid,inland-9.*smoothstep(82.,62.,along)-1.*mid))*smoothstep(170.,130.,along)*smoothstep(.72,.88,n.y);
  c=mix(c,soil,right*smoothstep(.5,.0,abs(lane-.5))*.6); c=mix(c,paving,smoothstep(.35,.65,lane));
  float far=smoothstep(110.,190.,length(q+vec2(0.,20.)));
  if(far>0.){
    vec2 f=mat2(.94,.34,-.34,.94)*q; float id=hash(floor(f*vec2(.018,.034)));
    vec3 plot=id<.35?C(.86,.80,.36):id<.6?C(.56,.76,.34):C(.34,.64,.36); plot*=.9+.2*smoothstep(.3,.7,abs(fract(f.x*.22)-.5)*2.);
    vec2 e=abs(fract(f*vec2(.018,.034))-.5); plot=mix(plot,C(.20,.50,.34),smoothstep(.47,.485,max(e.x,e.y)));
    vec3 wild=mix(meadow(q*.3),C(.12,.45,.34),smoothstep(.48,.60,fbm(q*.05))*.7);
    c=mix(c,mix(wild,plot,smoothstep(9.,5.,P.y)*smoothstep(.44,.52,fbm(q*.009+5.))),far); open=mix(open,1.,far);
  }
  float cast_=sunny(P+n*.12,1.8), lit=smoothstep(-.05,.45,dot(n,SUN))*cast_;
  c*=mix(vec3(.55,.70,.68),vec3(1.),smoothstep(.0,.30,P.y));
  gl_FragColor=show(hazed(c*lamp(n,.35+.65*open,lit),P),1.);
}`;

export const skyVertex = /* glsl */`varying vec3 V; uniform vec3 eye; void main(){ V=position; vec4 p=projectionMatrix*viewMatrix*vec4(position*4000.+eye,1.); gl_Position=vec4(p.xy,p.w*.99999,p.w); }`;
export const skyFragment = /* glsl */`
varying vec3 V; ${NOISE}${LIGHT}
void main(){
  vec3 v=normalize(V); float h=max(v.y,0.), s=max(0.,dot(v,SUN));
  vec3 c=mix(air(0.,s),C(.50,.82,.92),smoothstep(.0,.16,h)); c=mix(c,C(.24,.62,.88),smoothstep(.10,.42,h)); c=mix(c,C(.12,.42,.78),smoothstep(.38,1.,h));
  c+=C(1.,.90,.65)*(.35*pow(s,18.)+.10*pow(s,4.)); c=mix(c,vec3(1.3,1.25,1.1),smoothstep(.9990,.9994,s));
  // Combed streaks, very high.
  vec2 p=v.xz/(h+.18); p=mat2(.8,.6,-.6,.8)*p; float a=fbm(p*vec2(.55,2.6)+vec2(time*.003,0.)+fbm(p*.7)*.8);
  c=mix(c,C(.97,.98,.97),.55*smoothstep(.52,.72,a)*smoothstep(.10,.32,h)*(1.-.6*smoothstep(.5,.9,h)));
  gl_FragColor=show(c,1.);
}`;

/** Clouds and mist: pictures that always face the eye. spot = where, wide, tall; more = cell, turn, drift, strength. */
export const veilVertex = /* glsl */`
attribute vec4 spot; attribute vec4 more; uniform vec3 eye; uniform float time;
varying vec2 at; varying vec3 P; varying vec4 M;
void main(){
  M=more; at=uv; vec3 c;
  #ifdef CLOUD
    float a=spot.x+time*more.z; vec3 f=vec3(sin(a),0.,-cos(a)); c=vec3(eye.x,0.,eye.z)+f*3300.+vec3(-f.z,0.,f.x)*(position.x*spot.z*more.y); c.y=spot.y+(position.y+.5)*spot.w;
    P=c; vec4 p=projectionMatrix*viewMatrix*vec4(c,1.); gl_Position=vec4(p.xy,p.w*.9999,p.w);
  #else
    vec3 b=vec3(spot.x,more.x,spot.y), f=normalize(vec3(eye.x-b.x,0.,eye.z-b.z)); b.x+=sin(time*.02+more.y)*22.; c=b+vec3(f.z,0.,-f.x)*position.x*spot.z+vec3(0.,(position.y+.5)*spot.w,0.);
    P=c; gl_Position=projectionMatrix*viewMatrix*vec4(c,1.);
  #endif
}`;
export const veilFragment = /* glsl */`
uniform sampler2D map; varying vec2 at; varying vec3 P; varying vec4 M;
${NOISE}${LIGHT}
void main(){
  CUT(P)
  vec3 c; float a;
  #ifdef CLOUD
    vec2 q=(vec2(mod(M.x,2.),floor(M.x*.5))+vec2(at.x,1.-at.y))/vec2(2.,3.); vec4 t=texture2D(map,q); t.rgb/=max(t.a,.02); a=t.a; float s=max(0.,dot(normalize(P-eye),SUN));
    c=mix(C(.60,.74,.90),C(1.,.985,.94),t.r); c=mix(c,C(1.,1.,.97),t.g*.55); c=mix(c,C(.76,.90,.95),.55*(1.-smoothstep(.1,.5,at.y))*(1.-t.r)); c+=C(1.,.85,.6)*.25*t.g*s;
    c=mix(c,air(0.,s),smoothstep(420.,40.,P.y)*.65); a*=smoothstep(.04,.18,at.y+.1*t.r);
  #else
    vec2 q=at-.5; float n=fbm(vec2(q.x*7.+M.y+time*.006,q.y*2.6)+fbm(q*vec2(3.,2.)+time*.004+M.y)*1.2);
    a=smoothstep(.36,.66,n)*smoothstep(.5,.16,abs(q.x))*smoothstep(0.,.30,at.y)*smoothstep(1.,.35,at.y)*M.w*smoothstep(60.,260.,distance(P,eye));
    c=mix(C(.80,.93,.94),C(1.,.99,.95),smoothstep(.4,.8,n));
  #endif
  if(a<.004) discard; gl_FragColor=show(c,a);
}`;

/** Petals in the wind, in a box that travels with the eye. */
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
void main(){ vec2 q=at-.5; if(length(q*vec2(1.+q.y*1.2,1.))>.46||P.y<.03) discard; vec3 c=hue<.6?C(1.,.74,.80):hue<.85?C(1.,.80,.36):C(.98,.52,.26); gl_FragColor=show(hazed(c*(.72+.38*face),P),1.); }`;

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
  vec3 body=mix(C(.42,.84,.70),mix(C(.07,.48,.54),C(.20,.69,.62),smoothstep(.25,.75,wide)),1.-exp(-deep*.55));
  vec2 stone=p+s*.25*min(deep,1.5); vec3 sand=mix(C(.62,.66,.44),C(.92,.86,.62),fbm(stone*.8)); sand+=C(1.,.98,.80)*.55*caustic(stone)*sun_;
  vec3 seen=mix(sand,body,1.-exp(-deep*vec3(1.9,1.15,1.25))); seen+=C(.70,1.,.90)*.10*caustic(p*.55)*sun_*exp(-down*.5);
  seen*=mix(vec3(.50,.62,.78),vec3(1.04,1.02,.96),sun_);
  float facing=max(0.,dot(n,v)), F=.05+.80*pow(1.-facing,3.4); F=mix(F,F*.80+.03,smoothstep(20.,140.,d));
  vec3 c=mix(seen,image,clamp(F,0.,.86));
  // Lines of light on the ripples, and sparks towards the sun.
  float line=noised(p*vec2(1.5,5.5)+warp*2.5+vec2(time*.2,time*.8)).x; c+=C(.86,1.,.98)*.11*smoothstep(.80,.88,line)*sun_*smoothstep(90.,20.,d)*(.4+.6*gust);
  vec3 half_=normalize(v+SUN); float glint=pow(max(0.,dot(n,half_)),220.); c+=vec3(1.,.96,.82)*glint*sun_*1.4;
  vec2 cell=p*vec2(1.6,2.6); float star=hash(floor(cell)+floor(time*1.6+hash(floor(cell))*7.)*.13); vec2 o=fract(cell)-.5; c+=vec3(1.,.98,.9)*step(.988,star)*smoothstep(.16,.02,abs(o.x)+abs(o.y))*sun_*smoothstep(70.,25.,d)*.8;
  // Foam: a soft edge along the banks that comes and goes, and a line round the raft.
  float lap=down+.05*sin(time*.9+p.y*.5+p.x*.3)+.10*(noised(p*2.2+time*.15).x-.5); float foam=(smoothstep(.13,.07,lap)*.85+smoothstep(.05,.0,abs(lap-.24))*.35)*inside;
  vec2 k=P.xz-raft.xz; k=mat2(.878,.479,-.479,.878)*k; float away=length(max(abs(k)-vec2(1.05,4.),0.)); foam=max(foam,smoothstep(.05,.0,abs(away-.20-.05*sin(k.y*3.+time*2.)))*.6); c*=1.-.45*exp(-away*away*9.);
  foam=max(foam,min(1.,ring_)*.55); c=mix(c,vec3(.90,.98,.97)*mix(vec3(.62,.74,.88),vec3(1.),sun_),clamp(foam,0.,1.)*.8);
  gl_FragColor=show(hazed(c,P),1.);
}`;
