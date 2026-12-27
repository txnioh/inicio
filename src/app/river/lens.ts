import * as T from 'three';
import { SHADE, NOISE } from './light';

/** The camera: what happens between the valley and the screen. Shafts of light in the haze, glow, halation, colour and grain.
 * - Shafts: a walk along each ray through the shade map (Mitchell's scattering, GPU Gems 3, ch. 13, but in the valley instead of on the picture).
 * - Glow: a pyramid of blurs without a threshold (Jimenez, Advanced Warfare, 2014). - Halation: the red-orange fringe that film adds where light meets dark. */
const vertexShader = /* glsl */`varying vec2 at; void main(){ at=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;

const shaftFragment = /* glsl */`
uniform sampler2D depth; uniform mat4 back; varying vec2 at;
${NOISE}${SHADE}
void main(){
  vec4 h=back*vec4(vec3(at,texture2D(depth,at).r)*2.-1.,1.); vec3 to=h.xyz/h.w-eye; float far=length(to), reach=min(far,230.); vec3 v=to/far;
  // Steps grow with the distance; each pixel starts at its own point, and the blur that follows hides it.
  float start=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), light=0., thick=0.; const float N=18.;
  for(float i=0.;i<N;i++){
    float a=(i+start)/N, b=a*a*reach, s=2.*a*reach/N; vec3 p=eye+v*b; if(p.y<0.) break;
    float air_=exp(-p.y/13.)*(.35+1.3*smoothstep(.30,.68,fbm(p.xz*.035+vec2(time*.03,-time*.02)+p.y*.05)));
    vec3 q=(nearLight*vec4(p,1.)).xyz; float lit=within(q)?texture(nearMap,q):1.;
    light+=lit*air_*s; thick+=air_*s;
  }
  // Drops in the air send most light onwards: the haze shines towards the sun.
  float s=max(0.,dot(v,SUN)), g=.17+.75*pow(s,2.)+1.1*pow(s,12.);
  gl_FragColor=vec4((C(1.,.93,.80)*light*g+C(.62,.74,.84)*thick*.07)*.0074,exp(-thick*.0019));
}`;

const downFragment = /* glsl */`
uniform sampler2D map; uniform vec2 px; uniform float first; varying vec2 at;
vec3 t(float x,float y){ vec3 c=texture2D(map,at+px*vec2(x,y)).rgb; if(first>.5) c=min(c*c*4.,vec3(6.)); return c; }
vec4 part(vec3 a,vec3 b,vec3 c,vec3 d,float w){ vec3 m=(a+b+c+d)*.25; w*=first>.5?1./(1.+max(m.r,max(m.g,m.b))):1.; return vec4(m*w,w); }
void main(){
  vec3 a=t(-2.,2.),b=t(0.,2.),c=t(2.,2.),d=t(-2.,0.),e=t(0.,0.),f=t(2.,0.),g=t(-2.,-2.),h=t(0.,-2.),i=t(2.,-2.);
  vec4 s=part(t(-1.,1.),t(1.,1.),t(-1.,-1.),t(1.,-1.),.5)+part(a,b,d,e,.125)+part(b,c,e,f,.125)+part(d,e,g,h,.125)+part(e,f,h,i,.125);
  gl_FragColor=vec4(s.rgb/s.a,1.);
}`;

const TENT = /* glsl */`vec4 tent(sampler2D m, vec2 u, vec2 p){
  return (texture2D(m,u)*4.+(texture2D(m,u+vec2(p.x,0.))+texture2D(m,u-vec2(p.x,0.))+texture2D(m,u+vec2(0.,p.y))+texture2D(m,u-vec2(0.,p.y)))*2.
    +texture2D(m,u+p)+texture2D(m,u-p)+texture2D(m,u+vec2(p.x,-p.y))+texture2D(m,u+vec2(-p.x,p.y)))/16.; }`;
const upFragment = /* glsl */`uniform sampler2D map, wide; uniform vec2 px; varying vec2 at; ${TENT}
void main(){ gl_FragColor=vec4(mix(texture2D(map,at).rgb,tent(wide,at,px).rgb,.62),1.); }`;

const filmFragment = /* glsl */`
uniform sampler2D map, shafts, glow, depth; uniform vec2 px, size; uniform float time, dot_; varying vec2 at;
float away(vec2 u){ return log(1./max(1.00002-texture2D(depth,u).r,1e-5)); }
/** The shafts are drawn small: each pixel takes them only from neighbours as far away as itself, so that haze does not creep over near leaves. */
vec4 haze(){
  float d=away(at), sum=0.; vec4 s=vec4(0.); vec2 base=(floor(at/px)+.5)*px;
  for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 u=base+vec2(x,y)*px, e=(u-at)/px; float w=exp(-dot(e,e)*.9)/(.004+pow(abs(away(u)-d),2.)); s+=texture2D(shafts,u)*w; sum+=w; }
  return s/sum;
}
float speck(vec2 p, float k){ vec3 q=fract(vec3(p.xyx)*.1031+k*.0137); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  vec3 c=texture2D(map,at).rgb; c*=c*4.;
  vec4 s=haze(); c=c*s.a+s.rgb;
  vec3 g=texture2D(glow,at).rgb; c=mix(c,g,.085);
  float l=dot(c,vec3(.25,.65,.10)), edge=dot(g,vec3(.25,.65,.10));
  c+=vec3(1.,.34,.10)*.085*smoothstep(.30,.95,edge)*smoothstep(.34,.04,l);
  // Exposure, a gentle S, then cool shade against warm light.
  c*=1.06; c=.20*pow(max(c,0.)/.20,vec3(1.13)); l=dot(c,vec3(.25,.65,.10));
  c*=mix(vec3(.93,1.01,1.09),vec3(1.035,1.,.955),smoothstep(.03,.62,l)); c+=vec3(.0015,.0030,.0045);
  c=mix(vec3(l),c,1.04);
  vec2 q=(at-.5)*vec2(min(1.25,size.x/size.y),1.); c*=1.-.42*smoothstep(.18,1.05,dot(q,q)*1.9);
  c=mix(c,1.-.34*exp(-(c-.66)/.34),step(.66,c));
  c=mix(c*12.92,1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055,step(.0031308,c));
  // Grain: silver, not colour; strongest in the middle tones; a new frame of it 24 times a second.
  float k=mod(floor(time*24.),240.); vec2 p=gl_FragCoord.xy/dot_; float n=(speck(floor(p),k)+speck(floor(p*.5+.5)+91.,k))-1.; l=dot(c,vec3(.3,.6,.1));
  c+=n*.030*(.25+.75*4.*l*(1.-l)); c+=(speck(gl_FragCoord.xy,k+7.)-.5)/255.;
  gl_FragColor=vec4(c,1.);
}`;

export function lens(renderer: T.WebGLRenderer, shared: Record<string, T.IUniform>, light: boolean) {
  const LEVELS = 6, half = { type: T.HalfFloatType, depthBuffer: false } as const;
  const film = new T.WebGLRenderTarget(16, 16, { type: T.HalfFloatType, samples: 4, stencilBuffer: true, depthTexture: new T.DepthTexture(16, 16, T.UnsignedInt248Type, undefined, undefined, undefined, undefined, undefined, undefined, T.DepthStencilFormat) });
  const shafts = new T.WebGLRenderTarget(16, 16, half), down = Array.from({ length: LEVELS }, () => new T.WebGLRenderTarget(16, 16, half)), up = down.slice(1).map(() => new T.WebGLRenderTarget(16, 16, half));
  const scene = new T.Scene(), eye = new T.Camera(), sheet = new T.BufferGeometry(); sheet.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const pass = (fragmentShader: string, uniforms: Record<string, T.IUniform>) => new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false });
  const value = <V,>(v: V) => ({ value: v }), back = new T.Matrix4();
  const rays = pass(shaftFragment, { ...shared, depth: value(film.depthTexture), back: value(back) });
  const shrink = pass(downFragment, { map: value(null), px: value(new T.Vector2()), first: value(0) }), grow = pass(upFragment, { map: value(null), wide: value(null), px: value(new T.Vector2()) });
  const finish = pass(filmFragment, { map: value(film.texture), shafts: value(shafts.texture), glow: value(up[0].texture), depth: value(film.depthTexture), px: value(new T.Vector2()), size: value(new T.Vector2()), time: shared.time, dot_: value(1) });
  const mesh = new T.Mesh(sheet, rays); mesh.frustumCulled = false; scene.add(mesh);
  const run = (material: T.ShaderMaterial, to: T.WebGLRenderTarget | null) => { mesh.material = material; renderer.setRenderTarget(to); renderer.render(scene, eye); };
  return {
    film,
    resize(width: number, height: number, ratio: number) {
      film.setSize(width, height); const part = light ? 4 : 3; shafts.setSize(Math.ceil(width / part), Math.ceil(height / part));
      down.forEach((target, i) => { const w = Math.max(2, width >> i + 1), h = Math.max(2, height >> i + 1); target.setSize(w, h); up[i]?.setSize(w, h); });
      finish.uniforms.px.value.set(1 / shafts.width, 1 / shafts.height); finish.uniforms.size.value.set(width, height); finish.uniforms.dot_.value = Math.max(1, ratio * .8);
    },
    /** Takes what was drawn on the film to the screen. */
    develop(camera: T.Camera) {
      back.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      run(rays, shafts);
      down.forEach((target, i) => { const from = i ? down[i - 1] : film; shrink.uniforms.map.value = from.texture; shrink.uniforms.px.value.set(1 / from.width, 1 / from.height); shrink.uniforms.first.value = i ? 0 : 1; run(shrink, target); });
      for (let i = LEVELS - 2; i >= 0; i--) { const wide = i === LEVELS - 2 ? down[LEVELS - 1] : up[i + 1]; grow.uniforms.map.value = down[i].texture; grow.uniforms.wide.value = wide.texture; grow.uniforms.px.value.set(1 / wide.width, 1 / wide.height); run(grow, up[i]); }
      run(finish, null);
    },
    dispose() { for (const thing of [film, shafts, ...down, ...up, sheet, rays, shrink, grow, finish]) thing.dispose(); film.depthTexture?.dispose(); },
  };
}
