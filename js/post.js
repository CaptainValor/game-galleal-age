// Final picture: water reflection, contact shadows, bloom, sun rays, tone curve. Quality follows the speed of the computer, but edges always stay smooth.
import { detail } from './lod.js';
import { T, scene, camera, renderer, U, sea, sun, LOW, LIGHT } from './core.js';

export const Q = { tier: LOW ? 1 : 2, pr: devicePixelRatio > 1.4 ? .72 : 1, auto: !/shot/.test(location.hash), ms: 0, n: 0 };
const quad = new T.Mesh(new T.PlaneGeometry(2, 2)), flat = new T.Scene(), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; flat.add(quad);
const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (fs, u) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 v;\n' + fs, uniforms: u, depthTest: false, depthWrite: false });
const V = x => ({ value: x }), rt = (o = {}) => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false, ...o });
let main = null; const refl = rt({ depthBuffer: true, samples: LOW ? 0 : 4, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), aoA = rt({ type: T.UnsignedByteType }), aoB = rt({ type: T.UnsignedByteType }), mips = Array.from({ length: LOW ? 4 : 6 }, () => rt());
function target() {
  main?.dispose(); main?.depthTexture?.dispose(); const depth = new T.DepthTexture(4, 4); depth.type = T.UnsignedIntType;
  main = rt({ depthBuffer: true, samples: LOW ? 2 : 4, depthTexture: depth }); size();
}
const hist = [rt(), rt()], rayT = rt(); let hi = 0, fresh = true;
/* The world is drawn with fewer pixels (W x H). The picture on the screen (OW x OH) is then built from several frames. */
let W = 0, H = 0, OW = 0, OH = 0;
export function size() {
  const s = renderer.getDrawingBufferSize(new T.Vector2()); OW = s.x; OH = s.y; W = Math.max(64, Math.round(OW * Q.pr)); H = Math.max(64, Math.round(OH * Q.pr)); U.uLod.value = Math.max(.5, Q.pr); fresh = true;
  main?.setSize(W, H); hist.forEach(h => h.setSize(OW, OH)); refl.setSize(W * .6 | 0, H * .6 | 0); aoA.setSize(W >> 1, H >> 1); aoB.setSize(W >> 1, H >> 1); rayT.setSize(OW >> 2, OH >> 2); mips.forEach((m, i) => m.setSize(Math.max(2, OW >> (i + 1)), Math.max(2, OH >> (i + 1))));
}

/* ---------- contact shadows ---------- */
const DEP = `uniform sampler2D tD;uniform vec2 nf,tl;float lin(float d){return nf.x*nf.y/(nf.y-d*(nf.y-nf.x));}
vec3 at(vec2 u){float z=lin(textureLod(tD,u,0.).x);return vec3((u*2.-1.)*tl*z,-z);}`;
const aoM = pass(`${DEP}uniform vec2 px;uniform float R;
 void main(){vec3 p=at(v);if(-p.z>160.){gl_FragColor=vec4(1.);return;}
  vec3 r=at(v+vec2(px.x,0.)),l=at(v-vec2(px.x,0.)),u=at(v+vec2(0.,px.y)),d=at(v-vec2(0.,px.y));
  vec3 dx=abs(r.z-p.z)<abs(l.z-p.z)?r-p:p-l,dy=abs(u.z-p.z)<abs(d.z-p.z)?u-p:p-d;vec3 n=normalize(cross(dx,dy));
  float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832,o=0.,o2=0.;float s=min(R/(-p.z*tl.y*2.),.22),asp=tl.y/tl.x;
  for(int i=0;i<14;i++){float f=(float(i)+.5)/14.;float q=a+float(i)*2.39996;vec2 e=vec2(cos(q)*asp,sin(q))*s*f*f;vec3 w=at(v+e)-p;float dd=dot(w,w);float h=max(dot(w,n)-.012-.0016*-p.z,0.)/(sqrt(dd)+.02);o+=h*smoothstep(R*R,0.,dd);}
  float k=1.-clamp(o/14.*2.6,0.,1.);gl_FragColor=vec4(mix(k,1.,smoothstep(70.,160.,-p.z)),0.,0.,1.);}`, { tD: V(null), nf: V(new T.Vector2()), tl: V(new T.Vector2()), px: V(new T.Vector2()), R: V(1.5) });
const blurM = pass(`${DEP}uniform sampler2D tA;uniform vec2 dir;void main(){float z=lin(textureLod(tD,v,0.).x),s=0.,w=0.;for(int i=-3;i<=3;i++){vec2 u=v+dir*float(i);float k=exp(-abs(lin(textureLod(tD,u,0.).x)-z)/(z*.02+.02))*(1.-abs(float(i))*.18);s+=texture(tA,u).r*k;w+=k;}gl_FragColor=vec4(s/w,0.,0.,1.);}`, { tD: V(null), nf: aoM.uniforms.nf, tl: aoM.uniforms.tl, tA: V(null), dir: V(new T.Vector2()) });
/* ---------- bloom ---------- */
const downM = pass(`uniform sampler2D t;uniform vec2 px;uniform float first;vec3 s(float x,float y){vec3 c=min(texture(t,v+px*vec2(x,y)).rgb,vec3(24.));return first>.5?c/(1.+max(c.r,max(c.g,c.b))*.25):c;}
 void main(){vec3 c=s(0.,0.)*.125+(s(-2.,-2.)+s(2.,-2.)+s(-2.,2.)+s(2.,2.))*.03125+(s(0.,-2.)+s(0.,2.)+s(-2.,0.)+s(2.,0.))*.0625+(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125;
 if(first>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.7,2.2,l);}gl_FragColor=vec4(c,1.);}`, { t: V(null), px: V(new T.Vector2()), first: V(0) });
const upM = pass(`uniform sampler2D t;uniform vec2 px;vec3 s(float x,float y){return texture(t,v+px*vec2(x,y)).rgb;}void main(){gl_FragColor=vec4((s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.)+2.*(s(0.,-1.)+s(0.,1.)+s(-1.,0.)+s(1.,0.))+4.*s(0.,0.))/16.,1.);}`, { t: V(null), px: V(new T.Vector2()) }); upM.blending = T.AdditiveBlending; upM.transparent = true;
/* ---------- smooth edges: each frame moves by a part of a pixel, and is mixed with the frames before it ---------- */
const taaM = pass(`uniform sampler2D t,tD,tH;uniform mat4 M;uniform vec2 px,rp,J;uniform float keep;
 vec3 tk(vec3 c){c=max(c,0.);c/=1.+max(c.r,max(c.g,c.b));return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25)));}
 vec3 un(vec3 y){float a=y.x-y.z;vec3 c=clamp(vec3(a+y.y,y.x+y.z,a-y.y),0.,.99);return c/(1.-max(c.r,max(c.g,c.b)));}
 vec3 old(vec2 u){vec2 s=u/px,c=floor(s-.5)+.5,f=s-c,a=f*(-.5+f*(1.-.5*f)),b=1.+f*f*(-2.5+1.5*f),d=f*(.5+f*(2.-1.5*f)),e=f*f*(-.5+.5*f),g=b+d,m=(c+d/g)*px,p0=(c-1.)*px,p3=(c+2.)*px;
  vec4 r=vec4(texture(tH,vec2(m.x,p0.y)).rgb,1.)*g.x*a.y+vec4(texture(tH,vec2(p0.x,m.y)).rgb,1.)*a.x*g.y+vec4(texture(tH,m).rgb,1.)*g.x*g.y+vec4(texture(tH,vec2(p3.x,m.y)).rgb,1.)*e.x*g.y+vec4(texture(tH,vec2(m.x,p3.y)).rgb,1.)*g.x*e.y;return r.rgb/r.a;}
 void main(){vec2 vj=v-J,sp0=vj/rp,near=(floor(sp0)+.5)*rp;vec3 raw=texture(t,vj).rgb,c=tk(raw);if(keep<=0.){gl_FragColor=vec4(raw,1.);return;}
  vec3 s=vec3(0.),q=vec3(0.);float z=1.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 d=vec2(x,y)*rp;vec3 k=tk(textureLod(t,near+d,0.).rgb);s+=k;q+=k*k;float e=textureLod(tD,near+d,0.).x;if(e<z){z=e;}}
  s/=9.;q=sqrt(max(q/9.-s*s,0.));vec2 cu=v;vec4 p=M*vec4(cu*2.-1.,z*2.-1.,1.);vec2 u=v-(cu-(p.xy/p.w*.5+.5));
  if(p.w<=0.||any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.)))){gl_FragColor=vec4(raw,1.);return;}
  vec3 h=tk(old(u)),w=q*1.05+.0015,d=h-s;float a=max(abs(d.x/w.x),max(abs(d.y/w.y),abs(d.z/w.z)));if(a>1.)h=s+d/a;
  vec2 e2=fract(sp0)-.5;float near1=exp(-dot(e2,e2)*3.2*(rp.x/px.x-.6)),mv=clamp(length((u-v)/px)*.08,0.,1.),al=(1.-keep)*mix(near1*1.5,1.6,mv);gl_FragColor=vec4(un(mix(h,c,clamp(al,.02,1.))),1.);}`, { t: V(null), tD: V(null), tH: V(null), M: V(new T.Matrix4()), px: V(new T.Vector2()), rp: V(new T.Vector2()), J: V(new T.Vector2()), keep: V(.9) });
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = i / b | 0; } return r; }, JIT = Array.from({ length: 16 }, (_, i) => [halton(i + 1, 2) - .5, halton(i + 1, 3) - .5]);
const P0 = new T.Matrix4(), VP = new T.Matrix4(), VPold = new T.Matrix4(), IV = new T.Matrix4(), cOld = new T.Vector3(1e9, 0, 0);
/* ---------- all together ---------- */
const rayM = pass(`uniform sampler2D tS;uniform vec3 sp,sc;void main(){vec3 g=vec3(0.);if(sp.z>0.){vec2 d=(sp.xy-v)/26.;float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec2 u=v+d*n;float k=1.;for(int i=0;i<20;i++){g+=min(textureLod(tS,u,0.).rgb,vec3(3.))*k;k*=.92;u+=d;}g*=sc*sp.z*.016;}gl_FragColor=vec4(g,1.);}`, { tS: V(null), sp: V(new T.Vector3()), sc: V(new T.Color()) });
const endM = pass(`uniform sampler2D t,tA,tB,tR;uniform float ao,bl,tm;uniform vec2 px;
 void main(){vec3 c=texture(t,v).rgb;vec3 b=(texture(t,v+vec2(px.x,0.)).rgb+texture(t,v-vec2(px.x,0.)).rgb+texture(t,v+vec2(0.,px.y)).rgb+texture(t,v-vec2(0.,px.y)).rgb)*.25;c=max(c+clamp(c-b,-.15,.15)*.55,0.);
  if(ao>0.){float a=mix(1.,texture(tA,v).r,ao);float l=dot(c,vec3(.3,.5,.2));c*=mix(vec3(a),vec3(1.),clamp(l*.35,0.,.6));}
  c+=texture(tB,v).rgb*bl;
  c+=texture(tR,v).rgb;
  vec2 q=v-.5;c*=1.-dot(q,q)*.55;c=mix(vec3(dot(c,vec3(.3,.55,.15))),c,1.06);
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(fract(sin(dot(gl_FragCoord.xy+tm,vec2(12.9898,78.233)))*43758.5453)-.5)*.018;}`, { t: V(null), tA: V(null), tB: V(null), tR: V(null), ao: V(1), bl: V(.1), tm: V(0), px: V(new T.Vector2()) });
const draw = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(flat, cam); };

/* ---------- the world in the water ---------- */
const mc = new T.PerspectiveCamera(), rot = new T.Matrix4(), up = new T.Vector3(), look = new T.Vector3(), pl = new T.Plane(), cp = new T.Vector4(), qv = new T.Vector4(), wp = new T.Vector3();
export const noMirror = [];
function mirror() {
  camera.updateMatrixWorld(); wp.setFromMatrixPosition(camera.matrixWorld); if (wp.y < .05) return false; rot.extractRotation(camera.matrixWorld);
  look.set(0, 0, -1).applyMatrix4(rot); mc.position.set(wp.x, -wp.y, wp.z); mc.up.set(0, 1, 0).applyMatrix4(rot); mc.up.y *= -1; mc.up.negate(); up.set(wp.x + look.x, -wp.y - look.y, wp.z + look.z); mc.lookAt(up); mc.far = camera.far; mc.near = camera.near; mc.layers.set(1); mc.updateMatrixWorld(); mc.projectionMatrix.copy(camera.projectionMatrix);
  U.uTM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(mc.projectionMatrix).multiply(mc.matrixWorldInverse);
  pl.setFromNormalAndCoplanarPoint(new T.Vector3(0, 1, 0), new T.Vector3(0, -.04, 0)).applyMatrix4(mc.matrixWorldInverse); cp.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const e = mc.projectionMatrix.elements;
  qv.set((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(qv)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w; mc.projectionMatrixInverse.copy(mc.projectionMatrix).invert();
  const vis = noMirror.map(o => o.visible); noMirror.forEach(o => { o.visible = false; }); sea.visible = false; renderer.shadowMap.autoUpdate = false; U.uMir.value = 1; renderer.setRenderTarget(refl); renderer.clear(); renderer.render(scene, mc); U.uMir.value = 0; sea.visible = true; noMirror.forEach((o, i) => { o.visible = vis[i]; }); return true;
}
/** Depth first: the big solid parts are drawn once without colour, so that rock hidden behind other rock is never shaded. */
const depthM = [T.FrontSide, T.BackSide, T.DoubleSide].map(side => new T.MeshBasicMaterial({ side, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }));
export function depthFirst() { const L = []; scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.material?.userData?.aged && !o.material.transparent && !o.material.userData.cut && o.material.visible !== false && !o.userData.plant && (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) > 1800) L.push(o); }); for (let i = L.length; i--;) { const g = L[i].geometry; if (!g.boundingSphere) g.computeBoundingSphere(); if (g.boundingSphere.radius <= 12) L.splice(i, 1); /* smaller things can be left out by the level of detail */ } for (const o of L) { const d = new T.Mesh(o.geometry, depthM[o.material.side]); d.renderOrder = -20; d.userData.pre = 1; d.raycast = () => {}; d.frustumCulled = o.frustumCulled; o.add(d); } depthFirst.on = v => L.forEach(o => { o.children.find(c => c.userData.pre).visible = v; }); }
/** The picture has a limit on its number of pixels; on slow computers the limit goes down first, then the effects. */
export function ratio() { const w = innerWidth, h = innerHeight; if (LIGHT) { renderer.setPixelRatio(Math.min(1, Math.sqrt(1.1e6 / (w * h))) * Q.pr); renderer.setSize(w, h, false); return; } renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt((LOW ? 1.6e6 : 5e6) / (w * h)))); renderer.setSize(w, h, false); size(); }
/** Speed control. Steps: 0 = best. It goes down only when that makes the game faster, and it goes up again. Smooth edges stay on in each step. */
const STEPS = (devicePixelRatio > 1.4 ? [.72, .62, .54, .48, .42] : [1, .85, .74, .66, .58]).map((p, i) => [p, i > 3 ? 1 : 2]), SP = { i: 0, wait: 4, low: 0, high: 0, from: 0, stop: false, ups: 0 };
const setStep = i => { SP.i = i; const [p, t] = STEPS[i]; Q.pr = p; Q.tier = LOW ? 1 : t; ratio(); Q.ms = Q.n = SP.low = SP.high = 0; SP.wait = .7; };
function pace(dt) {
  if (document.hidden || !document.hasFocus() || dt >= .5) { Q.ms = Q.n = 0; SP.wait = Math.max(SP.wait, 1); return; } if (SP.wait > 0) { SP.wait -= dt; return; }
  Q.ms += dt; if (++Q.n < 50 && Q.ms < 2) return; const f = Q.n / Q.ms; Q.n = Q.ms = 0; Q.fps = f;
  if (SP.from) { const useful = f > SP.from * 1.06; SP.from = 0; if (!useful) { SP.stop = true; setStep(Math.max(0, SP.i - 1)); return; } }
  SP.low = f < 40 ? SP.low + 1 : 0; SP.high = f > 56 ? SP.high + 1 : 0;
  if (SP.low >= 2 && !SP.stop && SP.i < STEPS.length - 1) { setStep(SP.i + 1); SP.from = f; } else if (SP.high >= 5 && SP.i > 0 && SP.ups < 3) { SP.ups++; setStep(SP.i - 1); }
}
/** The light picture: one pass, straight to the screen. The shadows are drawn again only when the walker has moved on, or now and then. The speed control changes the number of pixels, and at the end it also leaves out more of the small things. */
const LS = { steps: [1, .85, .72, .6, .5, .42], i: 1, low: 0, high: 0, from: 0, stop: false, ups: 0, wait: 3, sh: 0, x: 1e9, z: 0 };
const setLight = i => { LS.i = i; Q.pr = LS.steps[i]; detail.cut = i > 3 ? 3 : 2; ratio(); Q.ms = Q.n = LS.low = LS.high = 0; LS.wait = .5; };
function paceLight(dt) {
  if (document.hidden || !document.hasFocus() || dt >= 3) { Q.ms = Q.n = 0; LS.wait = 1; return; } if (LS.wait > 0) { LS.wait -= dt; return; }
  Q.ms += dt; if (++Q.n < 40 && Q.ms < 1.5) return; const f = Q.n / Q.ms; Q.n = Q.ms = 0; Q.fps = f;
  if (LS.from) { const useful = f > LS.from * 1.04; LS.from = 0; if (!useful) { LS.stop = true; setLight(LS.i - 1); return; } }
  LS.low = f < 27 ? LS.low + 1 : 0; LS.high = f > 50 ? LS.high + 1 : 0;
  if (LS.low >= 2 && !LS.stop && LS.i < LS.steps.length - 1) { setLight(LS.i + 1); LS.from = f; } else if (LS.high >= 4 && LS.i > 0 && LS.ups < 3) { LS.ups++; setLight(LS.i - 1); }
}
function renderLight(dt) {
  if (Q.auto) paceLight(dt); detail(camera, scene.children.length); const p = sun.target.position; LS.sh++;
  if (sun.intensity > .3 && (LS.x > 1e8 || LS.sh > 45 || LS.sh > 8 && (p.x !== LS.x || p.z !== LS.z))) { LS.sh = 0; LS.x = p.x; LS.z = p.z; renderer.shadowMap.needsUpdate = true; }
  renderer.info.autoReset = true; renderer.setRenderTarget(null); renderer.render(scene, camera);
}
if (LIGHT) Q.pr = LS.steps[LS.i];
let fr = 0, mok = false; const sv = new T.Vector3(), tn = new T.Vector3();
export function render(dt) {
  if (LIGHT) { renderLight(dt); return; }
  if (!main) target(); const info = renderer.info; info.autoReset = false; info.reset();
  if (Q.auto) pace(dt);
  detail(camera, scene.children.length + info.memory.geometries * 0);
  // the reflection and the shadows take turns, so that each frame has about the same work
  const all = !Q.auto || fresh; fr++; camera.updateMatrixWorld(); const want = sea.visible && camera.position.y < 90; if (!want) mok = false; else if (all || !mok || SP.i < 2 || fr % 2) { U.tRefl.value = null; U.uRefl.value = 0; mok = mirror(); } U.tRefl.value = mok ? refl.texture : null; U.uRefl.value = mok ? 1 : 0;
  P0.copy(camera.projectionMatrix); VP.multiplyMatrices(P0, camera.matrixWorldInverse); const jump = fresh || cOld.distanceTo(camera.position) > 2.5; cOld.copy(camera.position); const j = JIT[fr % 16]; camera.projectionMatrix.elements[8] += j[0] * 2 / W; camera.projectionMatrix.elements[9] += j[1] * 2 / H; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  renderer.shadowMap.autoUpdate = all || SP.i < 1 || fr % 2 === 0; renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera); camera.projectionMatrix.copy(P0); camera.projectionMatrixInverse.copy(P0).invert();
  { const u = taaM.uniforms; u.t.value = main.texture; u.tD.value = main.depthTexture; u.tH.value = hist[hi].texture; u.M.value.copy(VPold).multiply(IV.copy(VP).invert()); u.px.value.set(1 / OW, 1 / OH); u.rp.value.set(1 / W, 1 / H); u.J.value.set(j[0] / W, j[1] / H); u.keep.value = jump ? 0 : .88; hi ^= 1; draw(taaM, hist[hi]); VPold.copy(VP); fresh = false; }
  const n = camera.near, f = camera.far, h = Math.tan(camera.fov * Math.PI / 360) / camera.zoom, ph = 1 / H, pw = 1 / W;
  if (Q.tier > 0) { aoM.uniforms.tD.value = blurM.uniforms.tD.value = main.depthTexture; aoM.uniforms.nf.value.set(n, f); aoM.uniforms.tl.value.set(h * camera.aspect, h); aoM.uniforms.px.value.set(pw * 2, ph * 2); draw(aoM, aoA); blurM.uniforms.tA.value = aoA.texture; blurM.uniforms.dir.value.set(pw * 2, 0); draw(blurM, aoB); blurM.uniforms.tA.value = aoB.texture; blurM.uniforms.dir.value.set(0, ph * 2); draw(blurM, aoA); }
  let src = hist[hi]; mips.forEach((m, i) => { downM.uniforms.t.value = src.texture; downM.uniforms.px.value.set(1 / src.width, 1 / src.height); downM.uniforms.first.value = i ? 0 : 1; draw(downM, m); src = m; });
  renderer.autoClear = false; for (let i = mips.length - 1; i > 0; i--) { upM.uniforms.t.value = mips[i].texture; upM.uniforms.px.value.set(1 / mips[i].width, 1 / mips[i].height); draw(upM, mips[i - 1]); } renderer.autoClear = true;
  sv.copy(U.uSun.value).multiplyScalar(500).add(camera.position); tn.set(0, 0, -1).transformDirection(camera.matrixWorld); const front = tn.dot(U.uSun.value); sv.project(camera); const e = endM.uniforms, y = rayM.uniforms, off = Math.max(Math.abs(sv.x), Math.abs(sv.y));
  y.sp.value.set(sv.x * .5 + .5, sv.y * .5 + .5, front > 0 && sun.intensity > .3 && sea.visible ? T.MathUtils.smoothstep(1.7 - off, 0, .9) : 0); y.sc.value.copy(U.uGlow.value); e.t.value = hist[hi].texture; e.tA.value = aoA.texture; e.tB.value = mips[0].texture; y.tS.value = mips[Math.min(2, mips.length - 1)].texture; draw(rayM, rayT); e.tR.value = rayT.texture; e.ao.value = Q.tier > 0 ? .92 : 0; e.bl.value = .16; e.tm.value = performance.now() % 997; e.px.value.set(1 / OW, 1 / OH);
  draw(endM, null);
}
addEventListener('resize', () => setTimeout(ratio, 0)); ratio();
