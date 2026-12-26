// Renderer, sky, sea, rock and metal materials, geometry helpers.
import * as THREE from 'three';
import { LIGHT } from './mode.js';
import * as L from './light.js';
const T = LIGHT ? L.simple() : THREE;
export { T, LIGHT };

/* ---------- small maths ---------- */
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rng = (s = 1) => () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y = 0, z = 0) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z);
  const p = (a, b, c) => hash(X + a, Y + b, Z + c);
  return lerp(lerp(lerp(p(0,0,0), p(1,0,0), u), lerp(p(0,1,0), p(1,1,0), u), v), lerp(lerp(p(0,0,1), p(1,0,1), u), lerp(p(0,1,1), p(1,1,1), u), v), w);
}
export const fbm = (x, y = 0, z = 0) => noise(x, y, z) * .5 + noise(x * 2.1, y * 2.1, z * 2.1) * .3 + noise(x * 4.3, y * 4.3, z * 4.3) * .2;
/* ----- fractals ----- */
/** Fractal noise with free depth, about 0…1. */
export const fbmN = (x, y = 0, z = 0, oct = 5, gain = .5, lac = 2.03) => { let s = 0, a = 1, n = 0; for (let i = 0; i < oct; i++) { s += noise(x, y, z) * a; n += a; a *= gain; x = x * lac + 17.1; y = y * lac + 3.7; z = z * lac + 9.2; } return s / n; };
/** Ridged fractal: sharp crests and soft valleys, about 0…1. Each octave grows only on the crests of the last one, as real eroded rock does. */
export const ridge = (x, y = 0, z = 0, oct = 5, lac = 2.07) => { let s = 0, a = .5, w = 1; for (let i = 0; i < oct; i++) { let n = 1 - Math.abs(noise(x, y, z) * 2 - 1); n *= n * w; w = clamp(n * 1.9); s += n * a; a *= .5; x = x * lac + 5.3; y = y * lac + 11.9; z = z * lac + 2.4; } return s; };
/** Fractal noise whose place is moved by other fractal noise: bent, flowing shapes, about 0…1. */
export const warp = (x, y = 0, z = 0, k = 1.6, oct = 4) => { const a = fbmN(x + 5.2, y + 1.3, z + 8.1, 3) - .5, b = fbmN(x + 1.7, y + 9.2, z + 3.3, 3) - .5; return fbmN(x + a * k * 2, y + b * k, z + (b - a) * k * 2, oct); };
/** Signed distance to a closed polygon [[x,z]...]; negative inside. */
export function sdPoly(p, x, z) {
  let d = 1e9, s = 1;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const ax = p[i][0], az = p[i][1], ex = p[j][0] - ax, ez = p[j][1] - az, wx = x - ax, wz = z - az;
    const t = clamp((wx * ex + wz * ez) / (ex * ex + ez * ez || 1)), bx = wx - ex * t, bz = wz - ez * t;
    d = Math.min(d, bx * bx + bz * bz);
    const a = z >= az, b = z < p[j][1], c = ex * wz > ez * wx;
    if ((a && b && c) || (!a && !b && !c)) s = -s;
  }
  return s * Math.sqrt(d);
}
/** Distance to an open polyline; also gives the interpolated third value. */
export function dLine(p, x, z) {
  let best = 1e9, y = 0;
  for (let i = 0; i + 1 < p.length; i++) {
    const [ax, az, ay = 0] = p[i], [bx, bz, by = 0] = p[i + 1], ex = bx - ax, ez = bz - az;
    const t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)), d = Math.hypot(x - ax - ex * t, z - az - ez * t);
    if (d < best) { best = d; y = lerp(ay, by, t); }
  }
  return [best, y];
}

/* ---------- renderer ---------- */
/** Very small screens get smaller textures and fewer effects. Tablets and computers get everything. */
export const LOW = Math.min(screen.width, screen.height) < 600 || innerWidth < 600;
export const canvas = document.getElementById('view');
export const renderer = new T.WebGLRenderer({ canvas, antialias: LIGHT, powerPreference: 'high-performance', preserveDrawingBuffer: /shot/.test(location.hash) });
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = LIGHT ? T.BasicShadowMap : T.PCFSoftShadowMap; renderer.debug.checkShaderErrors = !LIGHT;
export const scene = new T.Scene();
export const camera = new T.PerspectiveCamera(62, 1, .06, 2600);
scene.fog = new T.FogExp2(0xffffff, .0022);
export const sun = new T.DirectionalLight(0xffffff, 3);
sun.castShadow = true; sun.shadow.mapSize.set(LOW ? 2048 : 4096, LOW ? 2048 : 4096); sun.shadow.bias = -.0005; sun.shadow.normalBias = .05;
Object.assign(sun.shadow.camera, LOW ? { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 260 } : { left: -62, right: 62, top: 62, bottom: -62, near: 1, far: 280 });
if (LIGHT) { sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34 }); sun.shadow.bias = -.0012; sun.shadow.normalBias = .09; renderer.shadowMap.autoUpdate = false; }
export const hemi = new T.HemisphereLight(0xffffff, 0x554433, 1);
scene.add(sun, sun.target, hemi);

/* ---------- textures ---------- */
const TL = new T.TextureLoader(), cache = {};
export const loading = { n: 0, done: 0 };
export function tex(path) {
  if (cache[path]) return cache[path];
  loading.n++;
  const fin = () => { loading.done++; };
  const t = cache[path] = TL.load(path, fin, undefined, fin); t.colorSpace = T.SRGBColorSpace; t.anisotropy = LIGHT ? 2 : 8; return t;
}
/** Baked surface that repeats. On phones the picture is made smaller to save memory; the light picture has its own small files. */
export function tile(name, srgb = false) {
  const path = `tx/${LIGHT ? 'light/' : ''}${name}.webp`; if (cache[path]) return cache[path]; loading.n++;
  const t = cache[path] = TL.load(path, () => { if (LOW && !LIGHT && name !== 'sea_n') { const c = document.createElement('canvas'); c.width = t.image.width / 2; c.height = t.image.height / 2; c.getContext('2d').drawImage(t.image, 0, 0, c.width, c.height); t.image = c; t.needsUpdate = true; } loading.done++; }, undefined, () => { loading.done++; });
  t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = LIGHT ? 1 : LOW ? 3 : 8; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; return t;
}

/* ---------- shared shader pieces ---------- */
export const U = {
  uTime: { value: 0 }, uSun: { value: new T.Vector3(0, 1, 0) }, uZen: { value: new T.Color() }, uHor: { value: new T.Color() },
  uGlow: { value: new T.Color() }, uSea: { value: new T.Color() }, uCloud: { value: .5 }, uDark: { value: 0 }, uHole: { value: [new T.Vector3(), new T.Vector3(), new T.Vector3()] },
  uNz: { value: tile('noise') }, uWv: { value: tile('sea_n') }, tRefl: { value: null }, uTM: { value: new T.Matrix4() }, uRefl: { value: 0 }, uLod: { value: 1 }, uMir: { value: 0 },
};
const NOISE = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return vn(p)*.5+vn(p*2.03+7.)*.28+vn(p*4.1+3.)*.15+vn(p*8.3)*.07;}`;
const FULL_SKY = `uniform vec3 uSun,uZen,uHor,uGlow;uniform float uTime,uCloud;uniform sampler2D uNz;
vec3 skyCol(vec3 d){float h=clamp(d.y,0.,1.);vec3 c=mix(uHor,uZen,1.-exp(-h*3.4));float s=max(dot(d,uSun),0.);
 float low=1.-smoothstep(0.,.45,h);c=mix(c,uHor*1.06,exp(-h*16.)*.6);
 return c+uGlow*(pow(s,5.)*.3*low+pow(s,32.)*.34+pow(s,350.)*1.1);}
float cden(vec2 p){float b=texture(uNz,p*.043+uTime*vec2(.00042,.0002)).r,g=texture(uNz,p*.105+uTime*vec2(.0007,.0002)).g,e=texture(uNz,p*.41-uTime*.0006).g,f=texture(uNz,p*1.3).r;return b*.62+g*.32+e*.13+f*.05;}
vec4 clouds(vec3 v){if(v.y<.012||uCloud<.01)return vec4(0.);vec2 p=v.xz/(v.y+.075)*1.35;float th=mix(.8,.5,uCloud),n=cden(p),k=smoothstep(th,th+.17,n);
 vec2 l=uSun.xz/(abs(uSun.y)+.35);float o=0.;for(int i=1;i<5;i++)o+=max(cden(p+l*.075*float(i)*float(i))-th,0.);
 float lit=exp(-o*3.4)*(.55+.45*exp(-max(n-th,0.)*5.));float s=max(dot(v,uSun),0.);float m=max(max(uHor.r,uHor.g),uHor.b);
 vec3 sh=mix(uZen,uHor,.45)*.72,hi=mix(vec3(m),uHor,.35)*1.22+uGlow*.35*pow(s,3.);vec3 c=mix(sh,hi,lit)+uGlow*pow(s,18.)*(1.-k)*1.1;
 float ci=smoothstep(.45,.95,texture(uNz,v.xz/(v.y+.2)*vec2(.045,.16)+.3).r*.8+texture(uNz,v.xz/(v.y+.2)*vec2(.2,.5)).r*.35)*.34*uCloud;
 float fd=smoothstep(.012,.14,v.y);c=mix(mix(uHor,uZen,.12)*1.02,c,smoothstep(.0,.26,v.y));return vec4(mix(hi,c,k/(k+ci*(1.-k)+1e-3)),(k+ci*(1.-k))*fd);}`, SKY = LIGHT ? L.sky(FULL_SKY) : FULL_SKY;
export const skyMat = new T.ShaderMaterial({
  uniforms: U, side: T.BackSide, depthWrite: false, fog: false,
  vertexShader: `varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`,
  fragmentShader: SKY + `varying vec3 d;uniform float uMir;void main(){vec3 v=normalize(d);vec3 c=skyCol(v);vec4 k=clouds(v);
   float disc=smoothstep(.99955,.9997,dot(v,uSun));c+=uGlow*disc*14.*(1.-k.a*.9)*(1.-uMir);c=mix(c,k.rgb,k.a);gl_FragColor=vec4(c,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`,
});
const skyMesh = new T.Mesh(new T.SphereGeometry(1000, 32, 20), skyMat);
const skyBox = new T.Scene(), skyTwin = new T.Mesh(skyMesh.geometry, skyMat); skyBox.add(skyTwin); const pm = new T.PMREMGenerator(renderer); let envRT = null;
/** Reflections come from the sky itself. */
export function reflect(k = .55) { if (LIGHT) return; const tm = renderer.toneMapping; renderer.toneMapping = T.NoToneMapping; const r = pm.fromScene(skyBox, .02, .1, 2000); renderer.toneMapping = tm; envRT?.dispose(); envRT = r; scene.environment = r.texture; scene.environmentIntensity = k; }
skyMesh.frustumCulled = false; skyMesh.renderOrder = LIGHT ? 60 : -10; /* light: last, so that only the points that show the sky are computed */ scene.add(skyMesh);
export const seaMat = new T.ShaderMaterial({
  uniforms: U, transparent: true, depthWrite: true,
  vertexShader: `varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
  fragmentShader: LIGHT ? L.sea(SKY) : SKY + `varying vec3 w;uniform vec3 uSea;uniform vec3 uHole[3];uniform sampler2D uWv,tRefl;uniform mat4 uTM;uniform float uRefl;
   void main(){for(int i=0;i<3;i++)if(uHole[i].z>0.&&distance(w.xz,uHole[i].xy)<uHole[i].z)discard;
    vec3 v=normalize(w-cameraPosition);float dist=distance(w,cameraPosition),t=uTime;vec2 p=w.xz;const mat2 R=mat2(.8,.6,-.6,.8);
    vec3 a=texture(uWv,p/47.+t*vec2(.011,.006)).xyz,b=texture(uWv,R*p/17.-t*vec2(.013,.021)).xyz,c1=texture(uWv,p.yx/6.1+t*vec2(.034,-.026)).xyz,d=texture(uWv,R*R*p/3.1-t*vec2(.04,.055)).xyz;
    float ln=texture(uNz,p*.0017+t*vec2(.0004,.0002)).r*.62+texture(uNz,p.yx*.0061-t*.0006).r*.38,cat=smoothstep(.36,.66,ln);a.xy=mix(a.xy,texture(uWv,R*p/71.-t*vec2(.006,.009)).xy,.45);a.z=mix(a.z,texture(uWv,R*p/71.-t*vec2(.006,.009)).z,.45);
    vec2 g=((a.xy-.5)*.40+(b.xy-.5)*.42+(R*(c1.xy-.5))*.3+(d.xy-.5)*.2/(1.+dist*.06))*mix(.58,1.28,cat);float H=a.z*.5+b.z*.35+c1.z*.15;
    float far=smoothstep(20.,420.,dist);vec3 n=normalize(vec3(-g.x*mix(1.,.55,far),1.,-g.y*mix(1.,.55,far)));
    float cs=max(dot(-v,n),0.);float f=.02+.98*pow(1.-cs,5.);f*=mix(1.,.78,far);
    vec3 r=reflect(v,n);r.y=abs(r.y)+.02;r=normalize(r);vec3 rc=skyCol(r);
    if(uRefl>.5){vec4 q=uTM*vec4(w.x,0.,w.z,1.);vec2 uv=q.xy/q.w+vec2(n.x,-abs(n.z)-.25*abs(n.x))*vec2(.32,.55)*vec2(clamp(9./dist,.05,1.),clamp(11./dist,.14,1.));rc=mix(rc,texture(tRefl,clamp(uv,.002,.998),.9).rgb,.92);}
    float sl=max(dot(v,vec3(uSun.x,-uSun.y,uSun.z)),0.);
    vec3 body=uSea*mix(vec3(.86,.93,1.),vec3(1.10,1.08,1.),ln)*(.55+.75*H)+uSea*vec3(.5,1.25,1.05)*pow(H,3.)*(.35+uGlow*.55)*(1.-cs*.5);
    vec3 c=mix(body,rc,f);vec3 hv=normalize(uSun-v);float nh=max(dot(n,hv),0.),al2=mix(.0009,.012,far);al2*=mix(.55,1.7,cat);float D=al2/(3.14159*pow(nh*nh*(al2-1.)+1.,2.));
    c+=uGlow*min(D*.022,7.)*smoothstep(-.02,.1,uSun.y+.05);
    float fo=texture(uNz,p/9.+g*.12+t*.004).b*smoothstep(.7,.92,H+(cat-.5)*.22)*smoothstep(.50,.72,ln)*(1.-far);c=mix(c,vec3(.82,.88,.88)*max(uHor.r,.3),clamp(fo,0.,.24));
    float al=mix(.6,1.,clamp(f*1.8+dist*.007,0.,1.));float fg=1.-exp(-pow(dist*.0019,2.));c=mix(c,mix(uHor,skyCol(normalize(vec3(v.x,.02,v.z))),.8),fg);
    gl_FragColor=vec4(c,al);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,
});
export const sea = new T.Mesh(new T.PlaneGeometry(4400, 4400).rotateX(-Math.PI / 2), seaMat);
sea.renderOrder = 1; scene.add(sea);
/** The deep: a floor in the colour of the water, at the level where the beds of the islands end. Without it their cut edge can be seen from high places. */
{ const m = new T.MeshStandardMaterial({ roughness: 1, metalness: 0 }); m.color = U.uSea.value; m.onBeforeCompile = s => { s.uniforms.uHole = U.uHole; outdoors(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vD;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvD=(modelMatrix*vec4(position,1.)).xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vD;uniform vec3 uHole[3];').replace('#include <color_fragment>', '#include <color_fragment>\nfor(int i=0;i<3;i++)if(uHole[i].z>0.&&distance(vD,uHole[i].xy)<uHole[i].z+1.)discard;diffuseColor.rgb*=.85;'); }; const o = new T.Mesh(new T.PlaneGeometry(4400, 4400).rotateX(-Math.PI / 2), m); o.position.y = -5.3; o.receiveShadow = false; o.userData.pre = 1; o.raycast = () => {}; sea.add(o); }

/* ---------- materials ---------- */
const SURF = `
uniform sampler2D uNz;uniform mat3 normalMatrix;vec3 gN;float gR,gM=1.;float gFar=0.;
/* One baked picture. With FREE it is laid twice at places that change with slow noise, so that no repeat can be seen. */
void lay(sampler2D A,sampler2D N,vec2 u,vec2 dx,vec2 dy,float k,vec3 t,vec3 b,inout vec3 c,inout vec3 dn,inout float ro){vec3 q,a;
#ifdef FREE
 float s=texture(uNz,u*.083+.17).r*9.,i=floor(s),f=smoothstep(.36,.64,s-i);vec2 o1=fract(sin(vec2(i*127.1,i*311.7))*437.58),o2=fract(sin(vec2((i+1.)*127.1,(i+1.)*311.7))*437.58);
 if(f<.999){q=textureGrad(N,u+o1,dx,dy).xyz*(1.-f);a=textureGrad(A,u+o1,dx,dy).rgb*(1.-f);}else{q=vec3(0.);a=vec3(0.);}
 if(f>.001){q+=textureGrad(N,u+o2,dx,dy).xyz*f;a+=textureGrad(A,u+o2,dx,dy).rgb*f;}
#else
 q=textureGrad(N,u,dx,dy).xyz;a=textureGrad(A,u,dx,dy).rgb;
#endif
 c+=a*k;dn+=(t*(q.x*2.-1.)-b*(q.y*2.-1.))*k;ro+=q.z*k;}
void tri(sampler2D A,sampler2D N,vec3 p,vec3 dx,vec3 dy,vec3 n,float up,out vec3 c,out vec3 dn,out float ro){vec3 w=pow(abs(n),vec3(7.));w/=w.x+w.y+w.z;w=max(w-.09,0.);w/=w.x+w.y+w.z;if(gFar>.5)w=w.x>w.y&&w.x>w.z?vec3(1,0,0):w.y>w.z?vec3(0,1,0):vec3(0,0,1);c=vec3(0.);dn=vec3(0.);ro=0.;
 if(w.x>0.){if(up>.5)lay(A,N,p.yz,dx.yz,dy.yz,w.x,vec3(0,1,0),vec3(0,0,1),c,dn,ro);else lay(A,N,p.zy,dx.zy,dy.zy,w.x,vec3(0,0,1),vec3(0,1,0),c,dn,ro);}
 if(w.y>0.)lay(A,N,p.xz,dx.xz,dy.xz,w.y,vec3(1,0,0),vec3(0,0,1),c,dn,ro);
 if(w.z>0.){if(up>.5)lay(A,N,p.yx,dx.yx,dy.yx,w.z,vec3(0,1,0),vec3(1,0,0),c,dn,ro);else lay(A,N,p.xy,dx.xy,dy.xy,w.z,vec3(1,0,0),vec3(0,1,0),c,dn,ro);}}
void face(sampler2D A,sampler2D N,vec3 p,vec3 dx,vec3 dy,vec3 n,out vec3 c,out vec3 dn,out float ro){vec3 t=vec3(1,0,0),b=vec3(0,0,1);if(abs(n.y)<.72){float a=floor(atan(n.z,n.x)*5.09296+.5)*.1963495;t=vec3(-sin(a),0.,cos(a));b=vec3(0,1,0);}
 c=vec3(0.);dn=vec3(0.);ro=0.;lay(A,N,vec2(dot(p,t),dot(p,b)),vec2(dot(dx,t),dot(dx,b)),vec2(dot(dy,t),dot(dy,b)),1.,t,b,c,dn,ro);}
float lum(vec3 c){return dot(c,vec3(.3,.5,.2));}`;
/** Size of one repeat of each baked surface, in metres. */
const SIZE = { cliff: 5, rock: 3.4, sand: 2.4, grass: 1.9, stone: 2, masonry: 4, iron: 3, brass: 1.5, copper: 1.8, dark: 1.5, wood: 2, bark: 2, moss: 1.2 };
/** What rain leaves on each kind of surface: colour of the runs, strength, and how much grows or gathers near the ground. */
const AGE = { cliff: [0x2a2018, .5, .35], rock: [0x231f1a, .5, .6], stone: [0x2b2a20, .75, .8], masonry: [0x23261c, .8, .8], iron: [0x7a3210, .85, .5], copper: [0x3f9c84, .8, .35], brass: [0x2c2a1c, .6, .4], dark: [0x4a2a16, .55, .5], wood: [0x1c1610, .5, .6], bark: [0x1c1610, .3, .6], sand: [0x3a2c1c, .3, .3] };
/* Changes that hold for every lit material: lamps that do not reach a point cost nothing there; slow cloud shadows lie on the land; haze takes the colour of the sun when you look towards it. */
{ const C = T.ShaderChunk, a = C.lights_fragment_begin, i = a.indexOf('getPointLightInfo'), j = a.indexOf('RE_Direct(', i); if (i > 0 && j > i) C.lights_fragment_begin = a.slice(0, j) + 'if ( directLight.visible ) ' + a.slice(j);
  const d = 'getDirectionalLightInfo( directionalLight, directLight );'; if (C.lights_fragment_begin.includes(d)) C.lights_fragment_begin = C.lights_fragment_begin.replace(d, `${d}
   #ifdef CLOUDS
   { vec3 cw=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz;vec2 cp=(cw.xz+cw.y*uSun.xz/max(uSun.y,.25))*.0052+uTime*vec2(.0011,.0005);float cs=texture2D(uNz,cp).r*.7+texture2D(uNz,cp*2.7+.3).r*.3;directLight.color*=mix(1.,.38,smoothstep(.50,.66,cs)*uCloud*step(-900.,cw.x)); } // the Ruin Age has its own low sun
   #endif`);
  C.fog_fragment = `#ifdef USE_FOG
   float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ); vec3 fogC = fogColor;
   #ifdef CLOUDS
   { vec3 fd=(vec4(-vViewPosition,0.)*viewMatrix).xyz;float fl=max(length(fd),1e-3);fogC+=uGlow*(pow(max(dot(fd/fl,uSun),0.),6.)*.30);float fh=cameraPosition.y+fd.y;fogFactor=clamp(fogFactor*(1.+.9*exp(-max(fh,0.)*.22)),0.,1.); }
   #endif
   gl_FragColor.rgb = mix( gl_FragColor.rgb, fogC, fogFactor );
  #endif`; if (LIGHT) L.chunks(C); }
/** Gives a material the shared sun, time and cloud values. Call it inside onBeforeCompile. */
export function outdoors(sh) { for (const k of ['uSun', 'uGlow', 'uCloud', 'uTime', 'uNz']) sh.uniforms[k] = U[k]; const has = k => new RegExp(`uniform[^;]*\\b${k}\\b`).test(sh.fragmentShader); sh.fragmentShader = `#define CLOUDS\n${has('uSun') ? '' : 'uniform vec3 uSun;'}${has('uGlow') ? '' : 'uniform vec3 uGlow;'}${has('uCloud') ? '' : 'uniform float uCloud;'}${has('uTime') ? '' : 'uniform float uTime;'}${has('uNz') ? '' : 'uniform sampler2D uNz;'}\n` + sh.fragmentShader; }
/** Surface from a baked texture, projected from three sides (or on the face), tinted between two colours. Fractal fields at 32, 9 and 2.3 metres change colour, dirt and form; the fields bend each other, so nothing repeats. */
export function mat({ a = 0x888888, b = 0x555555, tx = null, sc = null, sat = .55, nk = 1, proj = 'tri', moss = 0, up = 0, rough = null, metal = 0, strata = 0, terrain = null, ao = 1, env = ao, side = T.FrontSide, map = null, wood = 0, doors = null, rk = 1, age = 1, fold = strata ? 1 : .3 } = {}) {
  tx = tx || (wood ? 'wood' : strata ? 'cliff' : 'rock'); sc = sc || SIZE[tx]; const free = proj === 'tri', A = AGE[tx] || AGE.rock, met = metal > .3;
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: metal, side, map });
  const u = { cA: { value: new T.Color(a) }, cB: { value: new T.Color(b) }, cR: { value: new T.Color(A[0]) }, uA: { value: new T.Vector3(A[1] * age, A[2] * age, fold) }, tA: { value: tile(tx + '_a', true) }, tN: { value: tile(tx + '_n') }, uK: { value: new T.Vector4(sc, sat, nk, moss) }, uR: { value: new T.Vector2(rough ?? 0, rk) } };
  if (terrain) { for (const k of ['grass', 'sand', 'moss']) u['c' + k] = { value: new T.Color(terrain[k]) }; Object.assign(u, { gA: { value: tile('grass_a', true) }, gN_: { value: tile('grass_n') }, sA: { value: tile('sand_a', true) }, sN: { value: tile('sand_n') } }); }
  if (doors) { u.uDoor = { value: doors.map(d => new T.Vector4(d[0], d[1], d[2], d[3])) }; u.uDoorY = { value: doors.map(d => new T.Vector3(d[4], d[5] ?? 1.35, d[6] ?? 3)) }; }
  Object.defineProperty(m.userData, 'u', { value: u }); /* hidden: a copy of a material would turn all pictures into text */ m.userData.aged = 1; if (doors) m.userData.cut = 1;
  if (LIGHT) return L.surface(m, U, u, { proj, strata, terrain, up, wood, moss, met, metal, doors, ao, env, outdoors });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, { uTime: U.uTime, uSea: U.uSea, uNz: U.uNz, uMir: U.uMir, uLod: U.uLod });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vP;varying vec3 vO;attribute vec2 aG;varying vec2 vG;${terrain ? 'attribute vec4 aF;varying vec4 vF;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvP=position;vO=normal;vG=aG;${terrain ? 'vF=aF;' : ''}`);
    sh.fragmentShader = (free ? '#define FREE\n' : '') + sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP;varying vec3 vO;varying vec2 vG;uniform vec3 cA,cB,cR,uSea,uA;uniform float uTime,uMir,uLod;uniform vec4 uK;uniform vec2 uR;uniform sampler2D tA,tN;${terrain ? 'varying vec4 vF;uniform vec3 cgrass,csand,cmoss;uniform sampler2D gA,gN_,sA,sN;' : ''}${doors ? `uniform vec4 uDoor[${doors.length}];uniform vec3 uDoorY[${doors.length}];` : ''}${SURF}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      ${doors ? `for(int i=0;i<${doors.length};i++){vec2 e=vP.xz-uDoor[i].xy;if(abs(dot(e,uDoor[i].zw))<2.6&&abs(dot(e,vec2(-uDoor[i].w,uDoor[i].z)))<uDoorY[i].y&&vP.y<uDoorY[i].x+uDoorY[i].z&&vP.y>uDoorY[i].x+.07)discard;}` : ''}
      { vec3 N0=normalize(vO);float dist=length(vViewPosition);gFar=max(uMir,step(90.,dist));
        vec2 q0=vec2(vP.x+vP.z*.6,vP.y*1.2+vP.z*.7),q1=vec2(vP.z-vP.y*.5,vP.x+vP.y*.4);
        vec3 f0=texture(uNz,q0*.031).rgb,f1=texture(uNz,q1*.11+(f0.gr-.5)*.21).rgb,f2=texture(uNz,(q0.yx+q1*.4)*.43+(f1.rg-.5)*.3).rgb;float n=f0.r,n2=f1.r*.68+f2.r*.32;
        /* the layers of the rock are folded, not ruled */
        vec3 vW=vP;${free && !wood ? `vec3 fw=textureLod(uNz,q0*.031,5.).rgb-.5,fv=textureLod(uNz,q1*.031+.5,5.).rgb-.5;vW+=uA.z*vec3(fv.g*.7,fw.r*1.9,fw.g*.7);` : wood ? '' : ''}
        ${terrain ? 'float flat0=smoothstep(.90,.965,N0.y);' : ''}vec3 p=vW/uK.x,dx=dFdx(p)*uLod,dy=dFdy(p)*uLod,c,dn,c2,d2;float ro,r2;
        ${proj === 'face' ? 'face(tA,tN,p,dx,dy,N0,c,dn,ro);' : `tri(tA,tN,p,dx,dy,N0,${up || wood ? '1.' : '0.'},c,dn,ro);`}
        ${proj === 'tri' && (strata || terrain) ? 'float fk=smoothstep(5.,45.,dist)' + (terrain ? '*(1.-flat0)' : '') + ';if(fk>.02&&uMir<.5){tri(tA,tN,p*.23+.37,dx*.23,dy*.23,N0,0.,c2,d2,r2);c=mix(c,c2*(.55+.45*c/.16),fk*.75);dn=mix(dn,d2*1.25,fk*.7);}' : ''}
        /* close to the eye the same rock shows a smaller copy of its own form */
        float ck=smoothstep(6.5,1.5,dist)*(1.-uMir)${terrain ? '*(1.-flat0)' : ''};if(ck>.01){float gf=gFar;gFar=1.;vec3 pc=p.zxy*5.3+.61;tri(tA,tN,pc,dx.zxy*5.3,dy.zxy*5.3,N0.zxy,0.,c2,d2,r2);gFar=gf;c*=mix(1.,clamp(lum(c2)/.155,.45,1.6),ck*.42);dn+=d2.yzx*ck*.34;}
        float l=lum(c);vec3 base=mix(cA,cB,smoothstep(.27,.74,n+(f1.r-.5)*.55+(f2.r-.5)*.22));base*=1.+(f1.g-.5)*vec3(.34,.04,-.30)*${met ? '.4' : '1.'};
        c=mix(vec3(l),c,uK.y${met ? '*mix(.12,1.3,smoothstep(.36,.64,f1.g*.6+f0.r*.4))' : ''})*6.1*base;c*=.60+.80*n2;dn*=uK.z;
        ${strata ? 'float bd=texture(uNz,vec2(vW.y*.115+.3,(vW.x+vW.z)*.0035)).r;c*=mix(vec3(.74,.70,.68),vec3(1.24,1.17,1.05),smoothstep(.36,.66,bd));' : ''}
        float st=1.-abs(N0.y);if(uA.x>.01&&st>.3){vec2 su=vec2((vP.x+vP.z*.41)*.36+(f1.r-.5)*.045,vP.y*.021+n*.2);float s1=texture(uNz,su).r*.62+texture(uNz,su*vec2(3.7,2.2)+.4).r*.38;float run=smoothstep(.50,.70,s1+(f1.g-.5)*.32)*smoothstep(.3,.75,st)*uA.x;c=mix(c,cR*(.35+l*${met ? '4.2' : '4.4'}),run*${met ? '.72' : '.62'});ro=mix(ro,${met ? '.88' : '.72'},run*.7);gM*=1.-run*${met ? '.8' : '0.'};}
        ${!met && !wood && tx !== 'sand' && !terrain ? 'float li=smoothstep(.60,.70,f2.g+(texture(uNz,q1*1.7).r-.5)*.5)*smoothstep(.50,.66,f1.g+N0.y*.10)*uA.y*(1.-smoothstep(16.,40.,dist));c=mix(c,mix(vec3(.30,.32,.25),vec3(.34,.23,.07),step(.62,f0.g))*(.45+l*3.6),li*.55*step(.01,uK.w));' : ''}
        ${moss ? 'float mk=smoothstep(.42,.82,N0.y+(n2-.5)*.95-(l-.15)*1.6)*uK.w;vec3 mc=mix(vec3(.052,.072,.020),vec3(.125,.135,.040),f2.r)*(.5+l*5.);c=mix(c,mc,mk);ro=mix(ro,.95,mk);' : ''}
        /* earth, damp and growth at the foot of things: vG.x = height above the ground */
        if(vG.y>.5){float gk=exp(-max(vG.x+(f1.r-.55)*1.5+(f2.r-.5)*.5,0.)*2.1)*uA.y;vec3 so=${moss ? 'mix(vec3(.075,.060,.040),vec3(.060,.078,.024),smoothstep(.4,.6,f1.g))' : 'vec3(.080,.060,.042)'}*(.4+l*4.2);c=mix(c,so,gk*.78);ro=mix(ro,.93,gk*.8);gM*=1.-gk*.75;c*=1.-.30*exp(-max(vG.x,0.)*7.);}
        ${terrain ? `float U0=N0.y,hh=(l-.15)*1.6;float up=smoothstep(.70,.84,U0+(n2-.5)*.24-hh*.35);up*=mix(1.,smoothstep(.44,.62,f0.g*.45+f1.b*.55),smoothstep(2.6,3.6,vP.y)*smoothstep(.97,.90,U0));vec3 gc=vec3(0.),gd=vec3(0.),sc=vec3(0.),sd=vec3(0.);float gr=.9,sr=.9;
        if(up>.001){vec2 q=vP.xz+(f1.rg-.5)*.3,qx=dFdx(q)*uLod,qy=dFdy(q)*uLod;gr=0.;sr=0.;lay(gA,gN_,q/1.9,qx/1.9,qy/1.9,1.,vec3(1,0,0),vec3(0,0,1),gc,gd,gr);lay(sA,sN,q/2.4,qx/2.4,qy/2.4,1.,vec3(1,0,0),vec3(0,0,1),sc,sd,sr);
         float gf=smoothstep(6.,50.,dist);vec3 g2=textureGrad(gA,q/8.3,qx/8.3,qy/8.3).rgb;gc=mix(gc,g2,gf*.6);float gl=lum(gc),sl=lum(sc);
         /* water, feet and stones: vF = (flow, trail, hollow, foot of a cliff) */
         float br=(f2.r-.5)*.8+(f1.r-.5)*.5;float flow=clamp(vF.x+br*.35*step(.02,vF.x),0.,1.),trail=smoothstep(.30,.58,vF.y+br*.46),hol=vF.z+br*.35,scree=smoothstep(.45,.80,vF.w+br*.55);
         float damp=clamp(smoothstep(.25,.8,flow)*.8+smoothstep(.0,.8,hol)*.5,0.,1.),dry=clamp(smoothstep(.0,-.7,hol)+smoothstep(.55,.78,f0.g)*.5-damp,0.,1.);
         vec3 gt=mix(cgrass,cmoss,smoothstep(.30,.70,n+(f1.r-.5)*.4));gt=mix(gt,vec3(.36,.31,.13)*.62,dry*.55);gt=mix(gt,cmoss*vec3(.62,.86,.55),damp*.7);gt*=1.+(f2.g-.5)*vec3(.35,.12,-.2);
         gc=mix(vec3(gl),gc,.40)*6.4*gt*(.58+.8*n2);vec3 earth=csand*mix(vec3(.62,.52,.42),vec3(.92,.84,.72),f1.r);sc=mix(vec3(sl),sc,.6)*6.1*mix(csand,earth,smoothstep(1.,1.8,vP.y+br))*(.74+.5*n2);
         float bed=smoothstep(.62,.86,flow+br*.2);vec3 peb=c*.9;
         float bare=smoothstep(.60,.76,texture(uNz,q*.052+.2).r+(n2-.5)*.35-gl*.5+dry*.10-damp*.3);float hi=smoothstep(.95,1.55,vP.y+(n-.5)*1.3+(gl-.12)*2.5)*(1.-bare*.85)*(1.-trail*(1.-smoothstep(.14,.20,gl)*.35))*(1.-bed*.9);
         sc*=mix(1.,.80,trail);sd*=mix(1.,.55,trail);sr=mix(sr,.82,trail*.6);
         vec3 tc=mix(sc,gc,hi),td=mix(sd*1.1,gd*.75,hi);float ts=mix(sr,gr,hi);float rk=clamp(max(scree*.85,bed*.55)*smoothstep(.10,.2,l+br*.05)*(1.-trail),0.,1.);tc=mix(tc,peb,rk);td=mix(td,dn,rk);ts=mix(ts,ro,rk);
         tc*=mix(1.,.62,smoothstep(.45,.95,flow)*.8);ts=mix(ts,.42,smoothstep(.6,.95,flow)*.7);
         c=mix(c,tc,up);dn=mix(dn,td,up);ro=mix(ro,ts,up);}
        float tide=vP.y+(n2-.5)*.55;float wet=smoothstep(.62,.08,tide);c=mix(c,c*vec3(.62,.72,.46),smoothstep(.95,.45,tide)*smoothstep(.2,.5,tide)*(1.-up*.5));c*=mix(1.,.46,wet);ro=mix(ro,.25,wet*.8);dn*=mix(1.,.6,wet*up);
        float dp=max(0.,-vP.y);c=mix(c,uSea*.85,1.-exp(-dp*.6));
        float wl=.05*sin(uTime*.8+n*22.)+.02;float fo=smoothstep(.2,.0,abs(vP.y-wl-.02))*smoothstep(.18,.6,texture(uNz,vP.xz*.21+uTime*.006).b+smoothstep(.07,0.,abs(vP.y-wl-.05))*.45);c=mix(c,vec3(.8,.86,.86),clamp(fo,0.,.85));ro=mix(ro,.9,fo);` : ''}
        gN=dn;gR=ro;diffuseColor.rgb*=c;}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(uR.x>0.?uR.x+(gR-.5)*uR.y:gR*uR.y,.08,1.);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=smoothstep(.86,.5,gR)*gM;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+normalMatrix*gN*(gl_FrontFacing?1.:-1.)*1.05);')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=${ao.toFixed(2)}${terrain ? '*vec3(1.1,1.,.82)' : ''};reflectedLight.indirectSpecular*=${env.toFixed(2)};`);
    outdoors(sh);
  };
  m.customProgramCacheKey = () => ['s3', tx === 'sand', proj, !!strata, !!terrain, ao, env, !!wood || !!up, !!wood, !!moss, met, doors?.length].join();
  return m;
}
export const M = {
  sand: mat({ a: 0xb99c74, b: 0x8c7050, tx: 'sand' }),
  rock: mat({ a: 0x978a79, b: 0x6b6056, moss: .55 }),
  green: mat({ a: 0x7a8a76, b: 0x4d5e50, sat: .3, moss: .7 }),
  greenCut: mat({ a: 0x99a092, b: 0x767f74, tx: 'masonry', proj: 'face', sat: .3, sc: 3.4, moss: .3 }),
  cave: mat({ a: 0x85756a, b: 0x574c48, strata: 1, ao: .8, env: .06, sat: .7 }),
  tunnel: mat({ a: 0x9c8468, b: 0x6c5844, strata: 1, ao: .5, env: .04 }),
  pale: mat({ a: 0xcfc9ba, b: 0xa09a8c, strata: 1, sat: .4 }),
  cut: mat({ a: 0xbcab8c, b: 0x9a886c, tx: 'stone', proj: 'face', sat: .6, moss: .35 }),
  block: mat({ a: 0xb8a88c, b: 0x918069, tx: 'masonry', proj: 'face', sat: .6, sc: 3.4, moss: .4 }),
  brass: mat({ a: 0xc6a672, b: 0x9c8052, tx: 'brass', sat: .4, metal: 1, rk: 1 }),
  copper: mat({ a: 0x8d8f8a, b: 0x74746e, tx: 'copper', sat: .85, metal: .85 }),
  iron: mat({ a: 0x7c7a78, b: 0x5e5a58, tx: 'iron', proj: 'face', sat: .8, metal: .7 }),
  dark: mat({ a: 0x505054, b: 0x3c3a3a, tx: 'dark', sat: .8, metal: .85 }),
  wood: mat({ a: 0x94806a, b: 0x6e5a46, wood: 1, sat: .8 }),
  bone: mat({ a: 0xd8cdb4, b: 0xb09f80, tx: 'stone', sc: 1.3, sat: .5, nk: .6, rough: .55 }),
  teal: mat({ a: 0x4f8a7c, b: 0x2f5a55, tx: 'copper', sat: .3, metal: .5, ao: .8 }),
  oil: new T.MeshStandardMaterial({ color: 0x050407, roughness: .06, metalness: .3 }),
  black: new T.MeshStandardMaterial({ color: 0x0b0a0c, roughness: 1 }),
  bark: mat({ a: 0x83786b, b: 0x5c5248, tx: 'bark', sat: .45 }),
};
/** Glowing material whose strength can be animated: m.emissiveIntensity. */
export const glow = (c, i = 1) => new T.MeshStandardMaterial({ color: 0x1a1612, emissive: c, emissiveIntensity: i, roughness: .4 });

/* ---------- pictures ---------- */
export const ink = n => tex(`ink/${n}.png`);
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
export const inkMat = (t, color = 0x1b140e, emi = 0, op = .85) => new T.MeshStandardMaterial({ map: t, color, emissive: emi ? color : 0, emissiveMap: emi ? t : null, emissiveIntensity: emi, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: .9 });

/* ---------- geometry ---------- */
export function merge(list) {
  let n = 0; const gs = list.map(g => { if (!g.attributes.normal) g.computeVertexNormals(); const q = g.index ? g.toNonIndexed() : g; n += q.attributes.position.count; return q; });
  const p = new Float32Array(n * 3), m = new Float32Array(n * 3); let o = 0;
  for (const g of gs) { p.set(g.attributes.position.array, o); m.set(g.attributes.normal.array, o); o += g.attributes.position.array.length; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(m, 3)); return g;
}
export const geo = (pos, nor) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); if (nor) g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals(); return g; };
/** Push vertices along their normals with noise, so that shapes look worn. */
export function worn(g, amp = .1, f = 1, seed = 0) {
  const p = g.attributes.position, n = g.attributes.normal, at = new Map(), own = new Array(p.count); // equal corners move together, so that no edge opens
  for (let i = 0; i < p.count; i++) { const k = (Math.round(p.getX(i) * 500) + 262144) * 17179869184 + (Math.round(p.getY(i) * 500) + 65536) * 131072 + Math.round(p.getZ(i) * 500) + 65536; let q = at.get(k); if (!q) at.set(k, q = [0, 0, 0]); q[0] += n.getX(i); q[1] += n.getY(i); q[2] += n.getZ(i); own[i] = q; }
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = own[i], l = Math.hypot(q[0], q[1], q[2]) || 1, k = (fbm(x * f + seed, y * f, z * f) - .5) * 2 * amp / l; p.setXYZ(i, x + q[0] * k, y + q[1] * k, z + q[2] * k); }
  g.computeVertexNormals(); return g;
}
/** Rock skin: ridged and warped fractal displacement along the normals. Equal corners stay together, so no gaps open. Give it a mesh with enough points. */
export function crust(g, amp = .2, f = .6, seed = 0, flat = .35) {
  const p = g.attributes.position, sum = new Map(), key = i => `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`; if (!g.attributes.normal) g.computeVertexNormals(); const n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { const k = key(i), q = sum.get(k) || [0, 0, 0, null]; q[0] += n.getX(i); q[1] += n.getY(i); q[2] += n.getZ(i); sum.set(k, q); }
  const at = new Array(p.count); for (let i = 0; i < p.count; i++) at[i] = sum.get(key(i));
  for (let i = 0; i < p.count; i++) { const q = at[i]; if (!q[3]) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), l = Math.hypot(q[0], q[1], q[2]) || 1, h = (ridge(x * f + seed, y * f * 1.3, z * f, 5) - .42) * 1.3 + (warp(x * f * .5, y * f * .5, z * f * .5 + seed) - .5) * 1.5, st = Math.round(h / .22) * .22, d = lerp(h, st, flat) * amp; q[3] = [x + q[0] / l * d, y + q[1] / l * d, z + q[2] / l * d]; } p.setXYZ(i, ...q[3]); }
  g.computeVertexNormals(); if (!g.index) { const N = g.attributes.normal, m = new Map(); for (let i = 0; i < p.count; i++) { const k = key(i), q = m.get(k) || [0, 0, 0]; q[0] += N.getX(i); q[1] += N.getY(i); q[2] += N.getZ(i); m.set(k, q); } for (let i = 0; i < p.count; i++) { const q = m.get(key(i)), l = Math.hypot(...q) || 1; N.setXYZ(i, q[0] / l, q[1] / l, q[2] / l); } } return g;
}
/** Natural boulder with broken faces, about r metres in radius. detail 2…5. */
const stones = new Map();
export function boulder(r = 1, seed = 0, detail = 3) {
  const s = Math.abs(Math.floor(seed * 977)) % 64, key = s * 100 + detail * 3; let u = stones.get(key); if (!u) { u = shape(s, detail); stones.set(key, u); } return u.clone().scale(r, r, r);
}
function shape(seed, detail) {
  const g = new T.IcosahedronGeometry(1, detail * 3), p = g.attributes.position, R = rng(seed * 131 + 3), cut = Array.from({ length: 9 }, () => { const a = R() * 6.283, y = R() * 1.7 - .7, q = Math.sqrt(Math.max(0, 1 - y * y)); return [Math.cos(a) * q, y, Math.sin(a) * q, .62 + R() * .3]; });
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); for (const c of cut) { const d = x * c[0] + y * c[1] + z * c[2] - c[3]; if (d > 0) { const k = d * .86; x -= c[0] * k; y -= c[1] * k; z -= c[2] * k; } } p.setXYZ(i, x, y * .82, z); }
  g.deleteAttribute('normal'); g.deleteAttribute('uv'); g.computeVertexNormals(); return crust(g, .16, 1.3, seed * 3.7, .2);
}
export const lathe = (pts, seg = 32) => new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), seg);
/** Vertical prism from an [x,z] polygon. */
export function prism(poly, y0, y1, holes = []) {
  const v = poly.map(p => new T.Vector2(p[0], p[1])); if (T.ShapeUtils.area(v) < 0) v.reverse();
  const hs = holes.map(h => { const q = h.map(p => new T.Vector2(p[0], p[1])); if (T.ShapeUtils.area(q) > 0) q.reverse(); return q; });
  const f = T.ShapeUtils.triangulateShape(v, hs), all = v.concat(...hs), pos = [], nor = [], ch = Math.min(.05, (y1 - y0) * .2), n0 = v.length;
  const top = all.map((q, i) => { if (i >= n0) return q; const a = v[(i + n0 - 1) % n0], b = v[(i + 1) % n0], l1 = Math.hypot(q.x - a.x, q.y - a.y) || 1, l2 = Math.hypot(b.x - q.x, b.y - q.y) || 1, c = Math.min(ch, l1 * .3, l2 * .3), n1 = [-(q.y - a.y) / l1, (q.x - a.x) / l1], n2 = [-(b.y - q.y) / l2, (b.x - q.x) / l2], k = c / Math.max(.35, 1 + n1[0] * n2[0] + n1[1] * n2[1]); return new T.Vector2(q.x + (n1[0] + n2[0]) * k, q.y + (n1[1] + n2[1]) * k); });
  for (const [a, b, c] of f) { for (const i of [a, c, b]) { pos.push(top[i].x, y1, top[i].y); nor.push(0, 1, 0); } for (const i of [a, b, c]) { pos.push(all[i].x, y0, all[i].y); nor.push(0, -1, 0); } }
  for (const r of [v, ...hs]) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = (b.y - a.y) / l, nz = -(b.x - a.x) / l;
    const e = r === v ? y1 - ch : y1; pos.push(a.x, y0, a.y, a.x, e, a.y, b.x, e, b.y, a.x, y0, a.y, b.x, e, b.y, b.x, y0, b.y); for (let k = 0; k < 6; k++) nor.push(nx, 0, nz);
    if (r === v) { const A = top[i], B = top[(i + 1) % n0]; pos.push(a.x, e, a.y, A.x, y1, A.y, B.x, y1, B.y, a.x, e, a.y, B.x, y1, B.y, b.x, e, b.y); nor.push(nx, 0, nz, 0, 1, 0, 0, 1, 0, nx, 0, nz, 0, 1, 0, nx, 0, nz); }
  }
  return geo(pos, nor);
}
export const tube = (pts, r, seg = 10, smoothing = false) => {
  const v = pts.map(p => new T.Vector3(...p));
  if (smoothing) return new T.TubeGeometry(new T.CatmullRomCurve3(v), pts.length * 8, r, seg);
  const c = new T.CurvePath(); for (let i = 0; i + 1 < v.length; i++) c.add(new T.LineCurve3(v[i], v[i + 1]));
  return merge(v.slice(1).map((b, i) => stick(v[i], b, r, seg)).concat(v.slice(1, -1).map(q => new T.SphereGeometry(r, seg, 8).translate(q.x, q.y, q.z))));
};
export function stick(a, b, r, seg = 8, r2 = r) {
  a = a.isVector3 ? a : new T.Vector3(...a); b = b.isVector3 ? b : new T.Vector3(...b); const d = b.clone().sub(a), l = d.length();
  const g = new T.CylinderGeometry(r2, r, l, seg); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return g;
}
/** Box with small chamfers: real edges always catch some light. */
function chamfer(w, h, d) {
  const mn = Math.min(w, h, d); if (mn < .05) return new T.BoxGeometry(w, h, d); const c = Math.min(.045, mn * .16), E = [w / 2, h / 2, d / 2], pos = [], nor = [];
  const V = (s, k) => [s.map((q, i) => q * (E[i] - (i === k ? 0 : c))), s.map((q, i) => i === k ? q : 0)];
  const t = (A, B, C) => { const u = B[0].map((q, i) => q - A[0][i]), v = C[0].map((q, i) => q - A[0][i]), n = A[1].map((q, i) => q + B[1][i] + C[1][i]), f = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2]; for (const q of f > 0 ? [A, B, C] : [A, C, B]) { pos.push(...q[0]); nor.push(...q[1]); } };
  const quad = (A, B, C, D) => { t(A, B, C); t(A, C, D); }, S = [-1, 1];
  for (let k = 0; k < 3; k++) { const i = (k + 1) % 3, j = (k + 2) % 3, at = (a, b, e, q = k) => { const s = [0, 0, 0]; s[k] = a; s[i] = b; s[j] = e; return V(s, q); };
    for (const a of S) { quad(at(a, -1, -1), at(a, 1, -1), at(a, 1, 1), at(a, -1, 1)); for (const b of S) quad(at(a, b, -1), at(a, b, 1), at(a, b, 1, i), at(a, b, -1, i)); } }
  for (const a of S) for (const b of S) for (const e of S) t(V([a, b, e], 0), V([a, b, e], 1), V([a, b, e], 2));
  return geo(pos, nor);
}
export const box = (w, h, d, x = 0, y = 0, z = 0, ry = 0) => chamfer(w, h, d).rotateY(ry).translate(x, y, z);
export const cyl = (r, h, x = 0, y = 0, z = 0, seg = 24, r2 = r) => new T.CylinderGeometry(r2, r, h, seg).translate(x, y, z);
export const ball = (r, x = 0, y = 0, z = 0, s = 16) => new T.SphereGeometry(r, s, Math.ceil(s * .7)).translate(x, y, z);
