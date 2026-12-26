// Grass, low plants, stones, conifers, and the growth map that says where things grow. The leaf pictures are drawn by tools/bake_galleal.py.
import { T, clamp, lerp, smooth, rng, fbm, noise, ridge, warp, tile, mat, M, geo, LOW, LIGHT, U, outdoors } from './core.js';
import { doors, hots, pads } from './world.js';
import { views } from './game.js';
import { noMirror } from './post.js';
import { pair } from './lod.js';

const plants = tile('plants', true); plants.wrapS = plants.wrapT = T.ClampToEdgeWrapping;
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), UP = V(0, 1, 0);
const WX = .848, WZ = .53; // the wind blows this way
export const wind = [WX, WZ];
/** Leaves and blades: always lit from above, a little light passes through, and the wind moves them. */
export function leafMat({ sway = .1, far = 0, cut = .38, up = 1, map = plants, hw = 'abs(position.x)', tint = false, soft = 0 } = {}) {
  const m = new T.MeshStandardMaterial({ map, alphaTest: cut, side: T.DoubleSide, roughness: .82, alphaToCoverage: true, vertexColors: tint });
  m.onBeforeCompile = s => {
    s.uniforms.uTime = U.uTime; s.uniforms.uSunD = U.uSun; outdoors(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime;varying float vRoot;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vRoot=uv.y;
      #ifdef USE_INSTANCING
      vec3 ip=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;float dw=distance(ip,cameraPosition);${far ? `float fr=fract(sin(dot(ip.xz,vec2(12.98,78.23)))*43758.5);transformed*=1.-smoothstep(${(far * .45).toFixed(1)},${far.toFixed(1)},dw+fr*${(far * .4).toFixed(1)});` : ''}
      #else
      vec3 ip=(modelMatrix*vec4(position,1.)).xyz;
      #endif
      float g=sin(uTime*1.3+ip.x*.35+ip.z*.22)*.6+sin(uTime*3.1+ip.x*1.7+ip.z)*.25;${far ? 'float hw=uv.y*uv.y;' : `float hw=${hw};`}transformed.xz+=vec2(.8,.5)*g*hw*${sway.toFixed(3)};`);
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'float nd=length(vViewPosition);if(nd<1.25&&smoothstep(.75,1.25,nd)<fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))))discard;/* leaves dissolve before they touch the eye */\n#include <map_fragment>\ndiffuseColor.rgb*=1.55;' + (soft ? `\n{vec4 bl=texture2D(map,vMapUv,2.6);diffuseColor.rgb=mix(diffuseColor.rgb,diffuse*bl.rgb/max(bl.a,.75)*1.55,${soft.toFixed(2)});diffuseColor.r-=max(0.,diffuseColor.r-diffuseColor.g*.9)*.85;diffuseColor.b*=.8;}` : '')).replace('#include <common>', '#include <common>\nvarying float vRoot;uniform vec3 uSunD;').replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\nnormal=normalize(${up ? 'vNormal' : 'normal'});`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n{vec3 sv=(viewMatrix*vec4(uSunD,0.)).xyz;float bk=pow(max(dot(-geometryViewDir,sv),0.),3.);reflectedLight.directDiffuse+=reflectedLight.directDiffuse*vec3(.9,1.,.35)*bk*1.6;}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${far ? 'float rt=mix(.32,1.,smoothstep(0.,.55,vRoot));reflectedLight.indirectDiffuse*=rt;reflectedLight.directDiffuse*=mix(.55,1.,rt);' : ''}`);
  };
  m.customProgramCacheKey = () => ['leaf', sway, far, up, hw, tint, soft].join(); return m;
}
/** Small solid plant parts with their colours in the points. A travelling wave of wind bends what stands high. */
function bladeMat(bend, rough = .86) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: rough });
  m.onBeforeCompile = s => {
    s.uniforms.uTime = U.uTime; s.uniforms.uSunD = U.uSun; outdoors(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      {vec3 ip=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;float ph=dot(ip.xz,vec2(${WX},${WZ}))*.62-uTime*1.75+sin(ip.x*.17-ip.z*.23)*2.;
      float gust=(sin(ph)*.5+.5)*(sin(ph*.31+ip.z*.11)*.35+.65)+.12*sin(uTime*3.3+ip.x*3.1+ip.z*2.3);float hh=max(position.y,0.);
      vec3 wd=normalize(vec3(${WX},0.,${WZ})*mat3(instanceMatrix));transformed+=wd*gust*hh*hh*${bend.toFixed(2)};transformed.y-=gust*gust*hh*hh*${(bend * .25).toFixed(2)};}
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunD;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{vec3 sv=(viewMatrix*vec4(uSunD,0.)).xyz;float bk=pow(max(dot(-geometryViewDir,sv),0.),3.);reflectedLight.directDiffuse+=reflectedLight.directDiffuse*vec3(.9,1.,.4)*bk*1.3;}');
  };
  m.customProgramCacheKey = () => 'blade' + bend + rough; return m;
}
/** A list of triangles with a normal and a colour for each corner. */
const soup = () => { const p = [], n = [], c = []; return { p, n, c, tri(a, b, d, na, ca, cb = ca, cd = ca) { p.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z); for (let i = 0; i < 3; i++) n.push(na.x, na.y, na.z); c.push(...ca, ...cb, ...cd); }, add(g, col, m4) { const q = g.index ? g.toNonIndexed() : g; if (m4) q.applyMatrix4(m4); const P = q.attributes.position, N = q.attributes.normal; for (let i = 0; i < P.count; i++) { p.push(P.getX(i), P.getY(i), P.getZ(i)); n.push(N.getX(i), N.getY(i), N.getZ(i)); c.push(...(typeof col === 'function' ? col(P.getY(i), P.getX(i), P.getZ(i)) : col)); } }, make() { const g = geo(p, n); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); return g; } }; };
const inst = (isl, g, m, list, put, shadow = false) => { const o = new T.Object3D(), c = new T.Color(), im = new T.InstancedMesh(g, m, list.length); o.rotation.order = 'YXZ'; list.forEach((q, i) => { o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.setScalar(1); c.set(0xffffff); put(q, o, c, i); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c); }); im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere(); isl.group.add(im); noMirror.push(im); return im; };
const squares = (L, S, gx = q => q[0], gz = q => q[2]) => { const Q = new Map(); for (const q of L) { const k = Math.floor(gx(q) / S) + '_' + Math.floor(gz(q) / S); if (!Q.has(k)) Q.set(k, []); Q.get(k).push(q); } return [...Q].map(([k, l]) => [...k.split('_').map(v => (+v + .5) * S), l]); };

/* ---------- what is built, where people walk, and how the ground lies ---------- */
/** Marks each half metre of an island that has something built on it, so that no plant stands in a machine or on a path to one. */
export function survey(isl) {
  const at = isl.at, K = .5, top = new Map(), key = (x, z) => Math.floor(x / K) * 4096 + Math.floor(z / K), a = V(), b = V(), c = V(), inv = new T.Matrix4(), mx = new T.Matrix4(); isl.group.updateMatrixWorld(true); inv.copy(isl.group.matrixWorld).invert();
  isl.group.traverse(o => { if (!o.isMesh || o.isInstancedMesh || o.name === 'land' || o.userData.plant || !o.geometry?.attributes.position) return; const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count, g = i => ix ? ix.getX(i) : i; mx.multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i + 2 < n; i += 3) { a.fromBufferAttribute(p, g(i)).applyMatrix4(mx); b.fromBufferAttribute(p, g(i + 1)).applyMatrix4(mx); c.fromBufferAttribute(p, g(i + 2)).applyMatrix4(mx); const s = Math.min(160, Math.ceil(Math.sqrt(Math.max(a.distanceToSquared(b), b.distanceToSquared(c), c.distanceToSquared(a))) / .45) || 1);
      for (let u = 0; u <= s; u++) for (let v = 0; u + v <= s; v++) { const f = u / s, h = v / s, e = 1 - f - h, x = a.x * e + b.x * f + c.x * h, y = a.y * e + b.y * f + c.y * h, z = a.z * e + b.z * f + c.z * h; if (y < at(x, z) - .4) continue; const k = key(x, z); if (!(top.get(k) > y)) top.set(k, y); } } });
  const spots = hots.filter(o => { let r = o; while (r && r !== isl.group) r = r.parent; return r; }).map(o => { const w = o.getWorldPosition(V()); let l = o.userData.hot.label; try { l = typeof l === 'function' ? l() : l; } catch { l = ''; } return [w.x - isl.ox, w.z - isl.oz, l === 'Telescope' ? 15 : /dial/i.test(l) ? 8 : 4]; });
  const nodes = spots.map(q => [q[0], q[1]]), near = [...spots];
  for (const d of doors) if (d.isl === isl) { const q = [d.x - isl.ox + Math.sin(d.ry) * 2, d.z - isl.oz + Math.cos(d.ry) * 2]; near.push([...q, 6]); nodes.push(q); } for (const q of Object.values(pads)) if (q.isl === isl) { near.push([q.x, q.z, q.r + 3]); nodes.push([q.x, q.z]); }
  // the ways that feet have worn: the shortest net of straight lines between pads, doors and machines
  const ways = [], D = nodes.map((q, i) => i ? Math.hypot(q[0] - nodes[0][0], q[1] - nodes[0][1]) : 0), from = nodes.map(() => 0), used = new Set([0]);
  for (let k = 1; k < nodes.length; k++) { let m = -1; for (let i = 0; i < nodes.length; i++) if (!used.has(i) && (m < 0 || D[i] < D[m])) m = i; used.add(m); if (D[m] > 1) ways.push([nodes[from[m]], nodes[m]]); for (let i = 0; i < nodes.length; i++) { const d = Math.hypot(nodes[i][0] - nodes[m][0], nodes[i][1] - nodes[m][1]); if (!used.has(i) && d < D[i]) { D[i] = d; from[i] = m; } } }
  const way = (x, z) => { if (isl.trailAt) { const t = isl.trailAt(x, z); return (t > .012 ? 1.25 * Math.sqrt(-Math.log(Math.min(1, t))) : 3.4) + (noise(x * .7, 4, z * .7) - .5) * .7; } let d = 99; for (const [[ax, az], [bx, bz]] of ways) { const ex = bx - ax, ez = bz - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)); d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t)); } return d + (noise(x * .7, 4, z * .7) - .5) * .8; };
  /** True if a round place is free. `quiet`: also away from machines, doors and the views of the sketches. */
  const free = (x, z, r, quiet = true) => { for (let i = -r; i <= r; i += K) for (let j = -r; j <= r; j += K) if (i * i + j * j <= r * r && top.has(key(x + i, z + j))) return false; if (!quiet) return true; if (near.some(q => Math.hypot(x - q[0], z - q[1]) < q[2])) return false;
    for (const v of views) { if (v.env !== 'main') continue; const dx = x + isl.ox - v.x, dz = z + isl.oz - v.z, l = Math.hypot(dx, dz); if (l < 90 && (l < 5 || Math.abs(Math.atan2(Math.sin(Math.atan2(-dx, -dz) - v.yaw), Math.cos(Math.atan2(-dx, -dz) - v.yaw))) < (v.fov * .62 + 8) * Math.PI / 180 + 2.5 / l)) return false; } return true; };
  const slope = (x, z) => Math.hypot(at(x + .6, z) - at(x - .6, z), at(x, z + .6) - at(x, z - .6)) / 1.2;
  return { at, free, slope, way, flow: isl.flowAt || (() => 0), built: (x, z) => top.has(key(x, z)), top: (x, z) => { let y = -9; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) y = Math.max(y, top.get(key(x + i * K, z + j * K)) ?? -9); return y; } };
}
/** The growth map at one place: damp (hollows, shade of trees), dry (ridges, the wind side), and how near a wall of rock stands. */
export function habitat(G, x, z, y = G.at(x, z), trees = []) {
  let mean = 0, high = y; for (let k = 0; k < 8; k++) { const a = k * .785, c = Math.cos(a), s = Math.sin(a); mean += G.at(x + c * 3.5, z + s * 3.5) / 8; high = Math.max(high, G.at(x + c * 1.8, z + s * 1.8)); }
  const hollow = mean - y, foot = clamp((high - y - .7) / 1.2), open = clamp((y - G.at(x - WX * 6, z - WZ * 6)) * .5); let shade = 0; for (const t of trees) shade = Math.max(shade, 1 - smooth(1.2, 4.2, Math.hypot(x - t[0], z - t[2])));
  const n = warp(x * .075, 2, z * .075, 1.5, 3) - .5, moist = clamp(.45 + G.flow(x, z) * .45 + hollow * .9 + n * 1.5 + shade * .25 + foot * .2 - open * .3), dry = clamp(.3 - hollow * 1.2 + open * .6 - n * 1.6 - shade * .5);
  return { moist, dry, foot, shade };
}

/* ---------- grass ---------- */
/** One clump of real blades, one metre wide measure. Dark at the root, pale at the tip. */
function clump(seed, { n, h: [h0, h1], w, r, arch, seeds = 0 }) {
  const R = rng(seed), S = soup(), grey = k => [k, k, k * .92];
  const blade = (bx, bz, a, H, W, A, tip) => { const c = Math.cos(a), s = Math.sin(a), o = V(bx, -.02, bz), m = V(bx + c * H * A * .3, H * .62, bz + s * H * A * .3), e = V(bx + c * H * A, H * (1 - A * .28), bz + s * H * A), side = V(-s * W, 0, c * W), nor = V(c * .35, 1, s * .35).normalize();
    const a0 = o.clone().add(side), b0 = o.clone().sub(side), a1 = m.clone().addScaledVector(side, .72), b1 = m.clone().addScaledVector(side, -.72), lo = grey(.5), mid = grey(1.02), hi = [tip * 1.08, tip, tip * .7];
    S.tri(a0, b0, b1, nor, lo, lo, mid); S.tri(a0, b1, a1, nor, lo, mid, mid); S.tri(a1, b1, e, nor, mid, mid, hi); };
  for (let i = 0; i < n; i++) { const a = i * 2.4 + R(), d = Math.sqrt((i + .3) / n) * r, H = lerp(h0, h1, R()) * (1 - d / r * .3); blade(Math.cos(a) * d, Math.sin(a) * d, a + (R() - .5) * 1.4, H, w * (.7 + R() * .6), arch * (.4 + R() * .9), 1.3 + R() * .35); }
  for (let i = 0; i < seeds; i++) { const a = R() * 6.28, d = R() * r * .6, H = h1 * (1.15 + R() * .4), c = Math.cos(a), s = Math.sin(a), o = V(c * d, 0, s * d), e = V(c * (d + H * .18), H, s * (d + H * .18)), side = V(-s * .006, 0, c * .006), nor = V(0, 1, 0), st = [1.05, .98, .62];
    /* the stem keeps its width up to the last seed, and each seed is a slim husk that sits on it */
    const e0 = e.clone().addScaledVector(side, .55), e1 = e.clone().addScaledVector(side, -.55); S.tri(o.clone().add(side), o.clone().sub(side), e1, nor, grey(.6), grey(.6), st); S.tri(o.clone().add(side), e1, e0, nor, grey(.6), st, st);
    for (let k = 0; k < 6; k++) { const g = k % 2 ? 1 : -1, p = o.clone().lerp(e, 1 - k * .055), dir = V(c * .3 - s * g * .5, 1, s * .3 + c * g * .5).normalize(), l = .034 + R() * .014, m = p.clone().addScaledVector(dir, l * .45), q = p.clone().addScaledVector(dir, l), wv = side.clone().multiplyScalar(.95); S.tri(p, m.clone().add(wv), m.clone().sub(wv), nor, st, [1.4, 1.2, .8], [1.4, 1.2, .8]); S.tri(m.clone().add(wv), q, m.clone().sub(wv), nor, [1.4, 1.2, .8], [1.7, 1.45, 1.05], [1.4, 1.2, .8]); } }
  return S.make();
}
const BLADES = [clump(5, { n: 17, h: [.2, .4], w: .017, r: .17, arch: .55 }), clump(9, { n: 10, h: [.3, .55], w: .012, r: .11, arch: .35, seeds: 4 }), clump(13, { n: 19, h: [.1, .25], w: .011, r: .2, arch: .95 })], bladeM = bladeMat(.55);
const card = (n, uv0, w, h) => { const p = [], u = [], q = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI, c = Math.cos(a) * w / 2, s = Math.sin(a) * w / 2, o = (i - 1) * .06; const A = [-c + s * o, 0, -s, 0, 0], B = [c + s * o, 0, s, 1, 0], C = [c * 1.12, h, s * 1.12, 1, 1], D = [-c * 1.12, h, -s * 1.12, 0, 1]; for (const v of [A, B, C, A, C, D]) { p.push(v[0], v[1], v[2]); u.push((uv0 + .004 + v[3] * .992) / 4, .004 + v[4] * .99); q.push(0, 1, 0); } } const g = geo(p, q); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); return g; };
const GR = [card(2, 0, 1, 1), card(2, 1, 1, 1)], grassM = leafMat({ sway: .14, far: 64 });

/* stones: broken lumps with flat faces */
const stoneAt = n => [0, 1, 2, 3].map(k => { const g = new T.IcosahedronGeometry(1, n), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); let r = .72 + fbm(x * 1.1 + k * 9, y * 1.1, z * 1.1) * .62 + (ridge(x * 2 + k, y * 2.6, z * 2, 3) - .35) * .14; for (let c = 0; c < 7; c++) { const a = c * 2.4 + k, b = Math.sin(c * 1.7 + k * 3) * .8, d = x * Math.cos(a) * Math.cos(b) + y * Math.sin(b) + z * Math.sin(a) * Math.cos(b); if (d > .62) r *= lerp(1, .62 / d, .85); } p.setXYZ(i, x * r, y * r * .72, z * r); } g.computeVertexNormals(); return g; }), stoneG = stoneAt(LIGHT ? 1 : 3), stoneL = stoneAt(1);
const stoneM = mat({ a: 0x9b8f7e, b: 0x6d6358, moss: .5, sc: 1.6 });

const queue = [];
/** Grass and loose stones on suitable ground. They are sown later, when all is built and the trees stand. */
export function tufts(isl, at, n, box, ok, opt = {}) { queue.push({ isl, box, ok, opt }); }
/** Sow the grass of one island. G is its survey, trees are [x, y, z] of the trunks. */
export function sow(isl, G, trees = []) {
  for (const { box: [x0, z0, x1, z1], ok, opt: { col = 0x8a9250, seed = 3 } } of queue.filter(q => q.isl === isl)) {
    const R = rng(seed), at = G.at, base = new T.Color(col), hsl = {}; base.getHSL(hsl);
    const L = [], step = LIGHT ? .78 : LOW ? .66 : .42;
    for (let gz = z0; gz < z1; gz += step) for (let gx = x0; gx < x1; gx += step) {
      const x = gx + R() * step, z = gz + R() * step, y = at(x, z), a = R(), b = R(), pick = R(); if (y < 1.02 || y > 40) continue;
      const patch = warp(x * .115, 7, z * .115, 1.3, 3) + (noise(x * .8, 2, z * .8) - .5) * .16; if (patch < .36 || G.slope(x, z) > .56 || G.built(x, z) || !ok(x, z, y)) continue;
      const h = habitat(G, x, z, y, trees), way = G.way(x, z), walked = 1 - smooth(.5, 1.5, way), core = smooth(.4, .62, patch + (h.moist - .5) * .22);
      if (pick > core * (1 - walked * .72) * (1 - h.shade * .35) + .04) continue;
      const kind = walked > .35 || h.dry > .62 || core < .3 ? 2 : (core > .75 && h.moist > .42 && b < .5) || h.foot > .6 && b < .7 ? 1 : 0;
      L.push([x, y, z, kind, (.55 + core * .6 + h.moist * .25) * (.72 + a * .55) * (1 - walked * .5), clamp(h.dry + (noise(x * .13 + 40, 1, z * .13) - .5) * .9), h.moist, a, b]);
    }
    const q = new T.Quaternion(), n = V(), tint = (c, d, m, b, k) => c.setHSL(lerp(hsl.h + .045 * (m - .45), .115, d * .75) + (b - .5) * .025, hsl.s * lerp(.95, .72, d), hsl.l * (k + d * .34 + (b - .5) * .25));
    const lay = (o, x, y, z, a) => { const e = .45; n.set(at(x - e, z) - at(x + e, z), 2 * e, at(x, z - e) - at(x, z + e)).normalize(); o.quaternion.setFromUnitVectors(UP, n); o.quaternion.multiply(q.setFromAxisAngle(UP, a * 40)); o.position.set(x, y - .025, z); };
    for (const [cx, cz, l] of squares(L, 16)) {
      const near = new T.Group(); isl.group.add(near);
      if (!LIGHT) for (let k = 0; k < 3; k++) { const s = l.filter(p => p[3] === k); if (!s.length) continue; const im = inst(isl, BLADES[k], bladeM, s, ([x, y, z, , sz, d, m, a, b], o, c) => { lay(o, x, y, z, a); o.scale.set(sz * 1.12, sz * (.8 + b * .45), sz * 1.12); tint(c, d, m, b, 1.02); }); near.add(im); }
      // farther away: every third clump, as a wider flat picture
      const s = l.filter((_, i) => LIGHT || i % 3 === 0), far = new T.Group(); isl.group.add(far);
      for (const d of [0, 1]) { const t = s.filter(p => (p[5] > .55 ? 1 : 0) === d); if (!t.length) continue; far.add(inst(isl, GR[d], grassM, t, ([x, y, z, , sz, dr, m, a, b], o, c) => { lay(o, x, y, z, a); o.scale.set(sz * .72, sz * (.38 + b * .2), sz * .72); c.setHSL(hsl.h + (b - .5) * .04, hsl.s * .5, .62 + a * .22); })); }
      pair(isl, near, far, cx, cz, 9, LIGHT ? -1 : 17, 62);
    }
    /* stones: many small, few large, more near the shore, under slopes and at the foot of rock */
    const ST = []; for (let i = 0; i < (x1 - x0) * (z1 - z0) * .6; i++) { const x = lerp(x0, x1, R()), z = lerp(z0, z1, R()), y = at(x, z); if (y < -.7 || y > 30 || G.built(x, z) || !ok(x, z, y)) continue; const g = Math.abs(at(x + 1, z) - y) + Math.abs(at(x, z + 1) - y), foot = clamp((Math.max(at(x + 1.4, z), at(x - 1.4, z), at(x, z + 1.4), at(x, z - 1.4)) - y - .6)), w = (y < 1 ? .55 : .07) + clamp(g - .5) * .4 + foot * .7; if (g > 1.1 || R() > w || noise(x * .3, 9, z * .3) < .42) continue; const s = .045 + Math.pow(R(), 5) * (y < .7 ? .75 : .42 + foot * .25); ST.push([x, y - s * .2, z, s, R(), R()]); if (s > .22) for (let k = 0; k < 4; k++) { const a = R() * 6.28, d = s * (1.1 + R()), X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d, r = s * (.14 + R() * .22); if (!G.built(X, Z) && ok(X, Z, at(X, Z))) ST.push([X, at(X, Z) - r * .2, Z, r, R(), R()]); } }
    for (const [cx, cz, l] of squares(ST, 24)) for (let k = 0; k < 2; k++) { const s = l.filter((_, i) => i % 2 === k); if (!s.length) continue; const v = (Math.floor(cx + cz * 3) + k * 2 & 7) % 4, put = ([x, y, z, sz, a, b], o) => { o.position.set(x, y, z); o.rotation.set(a * .7, b * 6.3, b * .6); o.scale.set(sz, sz * (.55 + a * .6), sz * (.65 + b * .6)); };
      const im = inst(isl, stoneG[v], stoneM, s, put, true), far = new T.InstancedMesh(stoneL[v], stoneM, s.length); far.instanceMatrix = im.instanceMatrix; far.receiveShadow = true; far.computeBoundingSphere(); isl.group.add(far); noMirror.push(far); pair(isl, im, far, cx, cz, 17, 16, 60 + Math.max(...s.map(q => q[3])) * 260); }
  }
}

/* ---------- small alien ground plants ---------- */
/* cushion moss: a few tight domes with a rough skin and, on some, thin stalks with pale beads */
const cushionG = [0, 1, 2].map(v => { const R = rng(61 + v), S = soup(), m = new T.Matrix4();
  for (let i = 0; i < 4 + v; i++) { const a = i * 2.4 + R(), d = i ? .1 + R() * .24 : 0, r = i ? .07 + R() * .1 : .2, g = new T.IcosahedronGeometry(1, LIGHT ? 1 : 3), p = g.attributes.position, nr = g.attributes.normal;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), s = 1 + (noise(x * 4.5 + i, y * 4.5, z * 4.5) - .5) * .55 + (noise(x * 11, y * 11, z * 11 + i) - .5) * .5; p.setXYZ(k, x * r * s, y * r * s * .5, z * r * s); nr.setXYZ(k, x, y + .35, z); }
    const hue = R(); S.add(g, (y, x, z) => { const t = clamp(y / r * 1.9 + .2), f = noise(x * 70, y * 70, z * 70) * .8 + .55, c = hue > .93 ? [.15, .115, .07] : hue > .5 ? [.09, .17, .09] : [.13, .21, .08]; return [lerp(.02, c[0], t) * f, lerp(.035, c[1], t) * f, lerp(.025, c[2], t) * f]; }, m.makeTranslation(Math.cos(a) * d, r * .06, Math.sin(a) * d));
    /* short shoots break the round outline */
    for (let k = 0; k < 70 * (r / .2) + 14; k++) { const u = R() * 6.283, q = Math.sqrt(R()), dir = V(Math.cos(u) * q, Math.sqrt(1 - q * q * .96), Math.sin(u) * q), o = V(Math.cos(a) * d + dir.x * r, r * .06 + dir.y * r * .48, Math.sin(a) * d + dir.z * r), sd = V(-Math.sin(u), 0, Math.cos(u)).multiplyScalar(.004 + R() * .004), h = .014 + R() * .024, g2 = .7 + R() * .6, c = hue > .5 ? [.12, .24, .1] : [.19, .27, .09]; S.tri(o.clone().add(sd), o.clone().sub(sd), o.clone().addScaledVector(dir, h).add(V((R() - .5) * .012, .008, (R() - .5) * .012)), dir, c.map(w => w * .45), c.map(w => w * g2)); } }
  if (v) for (let i = 0; i < 9; i++) { const a = R() * 6.28, d = R() * .18, x = Math.cos(a) * d, z = Math.sin(a) * d, h = .2 + R() * .12, n = V(0, 1, 0); S.tri(V(x - .004, .06, z), V(x + .004, .06, z), V(x + .02, h, z + .01), n, [.2, .12, .06]); S.add(new T.OctahedronGeometry(.012).scale(1, 1.6, 1).translate(x + .02, h + .012, z + .01), v === 1 ? [.8, .62, .4] : [.75, .3, .2]); }
  return S.make(); }), cushionM = bladeMat(0, .95);
/* seed-head reeds that stand in shallow water */
const reedG = [0, 1, 2].map(v => { const R = rng(83 + v), S = soup(), up = V(0, 1, 0);
  for (let i = 0; i < 13; i++) { const a = i * 2.4 + R(), d = Math.sqrt(R()) * .34, x = Math.cos(a) * d, z = Math.sin(a) * d, h = .75 + R() * .85, lx = Math.cos(a) * h * (.06 + R() * .16), lz = Math.sin(a) * h * (.06 + R() * .16), w = .014, side = V(-Math.sin(a) * w, 0, Math.cos(a) * w), o = V(x, 0, z), m = V(x + lx * .35, h * .6, z + lz * .35), e = V(x + lx, h, z + lz), nor = V(Math.cos(a) * .5, 1, Math.sin(a) * .5).normalize(), lo = [.05, .07, .035], hi = [.3, .3, .12];
    S.tri(o.clone().add(side), o.clone().sub(side), m.clone().sub(side), nor, lo); S.tri(o.clone().add(side), m.clone().sub(side), m.clone().add(side), nor, lo); S.tri(m.clone().add(side), m.clone().sub(side), e, nor, hi);
    if (i % 2 === 0) { for (let k = 0; k < 4; k++) { const t = k / 4, r = .046 * (1 - t * .6); S.add(new T.OctahedronGeometry(r, 1).scale(1, 1.25, 1).translate(e.x + lx * t * .18, e.y + k * .058 - t * t * .05, e.z + lz * t * .18), v === 2 ? [.45, .16, .2] : [.62, .34, .12]); } S.tri(V(e.x, e.y + .22, e.z), V(e.x + lx * .25, e.y + .38, e.z + lz * .25), V(e.x + .006, e.y + .22, e.z), up, [.6, .5, .3]); }
    else if (i % 3 === 0) { const q = m.clone().add(V(lx * 1.4, -h * .12, lz * 1.4)); S.tri(m.clone().add(side.clone().multiplyScalar(2)), m.clone().sub(side), q, nor, hi); } }
  return S.make(); }), reedM = bladeMat(.09);

/** A vine that climbs the rock along the edges of the land mesh, so that it lies on the stone everywhere. */
function vines(isl, G, R, n) { const all = isl.group.children.filter(o => o.name === 'land'), rock = all.length > 1 ? all.slice(1) : all; for (const o of rock) climb(isl, G, R, Math.ceil(n / rock.length), o, all.length < 2); }
/** Triangles without shared corners: gives the first corner at each place as the index. */
function weld(p) { const m = new Map(), q = new Uint32Array(p.count); for (let i = 0; i < p.count; i++) { const k = Math.round(p.getX(i) * 200) + '_' + Math.round(p.getY(i) * 200) + '_' + Math.round(p.getZ(i) * 200); if (!m.has(k)) m.set(k, i); q[i] = m.get(k); } return q; }
function climb(isl, G, R, n, land, open) {
  const p = land.geometry.attributes.position, N = land.geometry.attributes.normal, ix = land.geometry.index ? land.geometry.index.array : weld(p), S = soup(), P = k => V(p.getX(k), p.getY(k), p.getZ(k)), Nm = k => V(N.getX(k), N.getY(k), N.getZ(k));
  const next = new Map(), tie = (a, b) => { let q = next.get(a); if (!q) next.set(a, q = []); if (!q.includes(b)) q.push(b); };
  for (let k = 0; k < ix.length; k += 3) for (let e = 0; e < 3; e++) { const a = ix[k + e], b = ix[k + (e + 1) % 3]; tie(a, b); tie(b, a); }
  const clear = k => { const x = p.getX(k), z = p.getZ(k), y = p.getY(k); if (!next.has(k) || y >= 11 || y <= .35 || open && N.getY(k) > .74 || doors.some(d => d.isl === isl && Math.hypot(d.x - isl.ox - x, d.z - isl.oz - z) < d.w / 2 + .9)) return false; if (G.built(x, z) && G.top(x, z) > y + .7) return false; return G.way(x, z) > 1 || y > floor_(k) + 2.3; };
  /* the height of the ground just in front of the rock at vertex k */
  const floor_ = k => G.at(p.getX(k) + N.getX(k) * .7, p.getZ(k) + N.getZ(k) * .7);
  /* the point of the rock that is nearest to q, looked for round the corners in near */
  const tr = new T.Triangle(), c_ = V(), stick_ = (q, near) => { let best = 1e9; const at = V(), nor = V(0, 1, 0), seen = new Set(); for (const k of near) for (const j of [k, ...next.get(k) || []]) { if (seen.has(j)) continue; seen.add(j); const ring = next.get(j) || []; for (let u = 0; u < ring.length; u++) for (let v = u + 1; v < ring.length; v++) { const a = ring[u], b = ring[v]; if (!next.get(a).includes(b)) continue; tr.set(P(j), P(a), P(b)); tr.closestPointToPoint(q, c_); const d = c_.distanceToSquared(q); if (d < best) { best = d; at.copy(c_); const w = tr.getBarycoord(c_, V()); if (w) nor.set(0, 0, 0).addScaledVector(Nm(j), w.x).addScaledVector(Nm(a), w.y).addScaledVector(Nm(b), w.z).normalize(); } } } return [at, nor]; };
  /* one leaf: a pointed heart, folded along its midrib */
  const leaf = (c, nr, dir, s, col) => { const e = V().crossVectors(nr, dir).normalize(), q = (u, v, h) => c.clone().addScaledVector(dir, s * u).addScaledVector(e, s * v).addScaledVector(nr, s * h), m = q(.46, 0, .05), tip = q(1, 0, .1), dk = col.map(v => v * .5), mid = col.map(v => v * .8), hi = col.map(v => v * 1.2);
    for (const g of [1, -1]) { const nn = nr.clone().addScaledVector(e, -g * .4).normalize(), a = q(-.02, g * .26, .13), b = q(.24, g * .46, .24), d = q(.64, g * .32, .19), k = g > 0 ? col : mid; S.tri(c, a, m, nn, dk, k, dk); S.tri(a, b, m, nn, k, hi, dk); S.tri(b, d, m, nn, hi, hi, dk); S.tri(d, tip, m, nn, hi, k, dk); } };
  const grow = (k, len, w, seed, lean, from) => {
    const path = [k], seen = new Set(path); let flat = 0;
    for (let i = 0; i < len; i++) { const na = Nm(k), a = P(k), up = V(0, 1, 0).addScaledVector(na, -na.y); if (up.lengthSq() < .02) up.set(-na.x, 0, -na.z); up.normalize(); const side = V().crossVectors(na, up), th = clamp(lean + (noise(i * .33, seed, 4) - .5) * 3.4, -1.35, 1.35), h = up.multiplyScalar(Math.cos(th)).addScaledVector(side, Math.sin(th));
      let j = -1, best = .15; for (const o of next.get(k)) { if (seen.has(o) || !clear(o)) continue; const d = P(o).sub(a), l = d.length(); if (l > 1.3) continue; const s = d.dot(h) / (l || 1); if (s > best) best = s, j = o; }
      if (j < 0) break; flat = N.getY(j) > .8 ? flat + 1 : 0; if (flat > 2 || N.getY(j) < -.3) break; path.push(j); seen.add(j); k = j; }
    if (path.length < 4) return;
    let pts = path.map(P); if (from) pts[0] = from.clone(); for (let pass = 0; pass < 2; pass++) pts = pts.map((q, i) => i && i < pts.length - 1 ? q.clone().multiplyScalar(2).add(pts[i - 1]).add(pts[i + 1]).multiplyScalar(.25) : q);
    const curve = new T.CatmullRomCurve3(pts, false, 'centripetal'), L = curve.getLength(), m = Math.max(4, Math.round(L / .11)), at = [];
    for (let i = 0; i <= m; i++) { const t = i / m, s = t * L, q = curve.getPointAt(t), tg = curve.getTangentAt(t), v = Math.min(path.length - 1, Math.round(curve.getUtoTmapping(t) * (path.length - 1))), side = V().crossVectors(Nm(path[v]), tg).normalize();
      q.addScaledVector(side, ((noise(s * 1.6, seed, 1) - .5) * .5 + (noise(s * 5.5, seed, 9) - .5) * .13) * Math.min(1, s / .5)); const [c, nr] = stick_(q, [path[v], path[Math.max(0, v - 1)], path[Math.min(path.length - 1, v + 1)]]); at.push([i || !from ? c.addScaledVector(nr, .022) : from, nr, path[v]]); }
    const wd = t => w * (1 - .82 * t) + .0035, ring = (i) => { const [c, nr] = at[i], d = at[Math.min(m, i + 1)][0].clone().sub(at[Math.max(0, i - 1)][0]).normalize(), side = V().crossVectors(nr, d).normalize(), r = wd(i / m) * (.72 + noise(i * .7, seed, 21) * .62); return [c.clone().addScaledVector(side, r), c.clone().addScaledVector(nr, r * .9), c.clone().addScaledVector(side, -r), side, d]; };
    let A = ring(0);
    for (let i = 0; i < m; i++) { const B = ring(i + 1), t = i / m, nr = at[i][1], wood = [lerp(.15, .12, t), lerp(.095, .15, t), lerp(.055, .055, t)], lo = wood.map(v => v * .6);
      if (at[i][0].y > floor_(at[i][2]) - .06) for (const [x, y] of [[0, 1], [1, 2]]) { const nn = nr.clone().addScaledVector(A[3], x ? -.8 : .8).normalize(), ca = x ? wood : lo, cb = x ? lo : wood; S.tri(A[x], A[y], B[y], nn, ca, cb, cb); S.tri(A[x], B[y], B[x], nn, ca, cb, ca); }
      /* leaves come in clumps, with bare wood between them */
      const [c, , k0] = at[i + 1], dense = smooth(.24, .6, noise(i * .19, seed, 7)) * (from ? 1 : smooth(0, .14, t) * .6 + .4), red = noise(c.x * .4, 3, c.z * .4) > .56;
      const count = c.y < floor_(k0) ? 0 : Math.max(i % 2, Math.floor(dense * 4.4 + R() * 1.3)) + (i === m - 1 ? 3 : 0);
      for (let q = 0; q < count; q++) { const g = R() < .5 ? 1 : -1, nl = at[i + 1][1].clone().add(V(R() - .5, R() - .3, R() - .5).multiplyScalar(.5)).normalize(), dir = B[4].clone().multiplyScalar(R() * .9 - .4).addScaledVector(B[3], g * (.5 + R() * .7)).addScaledVector(V(0, -1, 0), .7).projectOnPlane(nl).normalize(), v = .65 + R() * .7, h = R(), turned = red && R() < .75;
        const col = turned ? [lerp(.2, .26, h) * v, lerp(.055, .12, h) * v, .045 * v] : [lerp(.045, .15, h * h) * v, lerp(.17, .23, h) * v, lerp(.1, .045, h) * v];
        leaf(c.clone().lerp(at[i][0], R()).addScaledVector(B[3], g * R() * .11).addScaledVector(nl, .012 + R() * .035), nl, dir, (.068 + R() * .062) * (1 - t * .4), col); if (R() < .012) S.add(new T.OctahedronGeometry(.018).translate(c.x + nl.x * .06, c.y + nl.y * .06, c.z + nl.z * .06), [1.1, .85, .55]); }
      if (!from && i > 4 && i < m - 6 && i % 9 === 4 && R() < .6) grow(k0, 4 + Math.floor(R() * len * .4), w * .55, seed + i * .37, (R() < .5 ? -1 : 1) * (.7 + R() * .5), c);
      A = B; }
  };
  /* a vine is rooted: from the chosen place, go down the rock to its foot */
  const foot = k => { for (let i = 0; i < 30 && p.getY(k) > floor_(k) + .1; i++) { let j = k; for (const o of next.get(k)) if (clear(o) && p.getY(o) < p.getY(j)) j = o; if (j === k) break; k = j; } return k; };
  const done = [];
  for (let i = 0; i < 90000 && done.length < n; i++) { const k = Math.floor(R() * p.count), x = p.getX(k), z = p.getZ(k); if (!next.has(k) || !clear(k) || N.getY(k) > .72 || N.getY(k) < .1 || p.getY(k) > 6 || p.getY(k) < 1.1 || noise(x * .14, 6, z * .14) < .5 || done.some(q => Math.hypot(q[0] - x, q[1] - z) < 1.8)) continue; done.push([x, z]);
    const strands = 1 + Math.floor(R() * 2.4); let s = k;
    for (let q = 0; q < strands; q++) { grow(foot(s), Math.floor((q ? 8 : 14) + R() * 12), (q ? .016 : .027) * (.8 + R() * .4), x * 3.1 + z + q * 5.3, (R() - .5) * 1.1);
      for (let h = 1 + Math.floor(R() * 4); h > 0; h--) { const near = next.get(s).filter(clear); if (near.length) s = near[Math.floor(R() * near.length)]; } } }
  if (!S.p.length) return; const g = S.make(), o = new T.Mesh(g, cushionM); o.receiveShadow = true; o.userData.plant = 1; o.name = 'vines'; isl.group.add(o); noMirror.push(o);
}
/** Cushion moss at the foot of rock and in shade, reeds at the shore, vines on the rock. */
export function ground(isl, G, box, seed, trees, { moss = 130, reeds = 70, vine = 26, extra = [] } = {}) {
  const R = rng(seed + 900), [x0, z0, x1, z1] = box, moses = [...extra], wet = [];
  for (let i = 0; i < 30000 && moses.length < moss; i++) { const x = lerp(x0, x1, R()), z = lerp(z0, z1, R()), y = G.at(x, z); if (y < .8 || y > 14 || G.slope(x, z) > .55 || G.built(x, z) || G.way(x, z) < 1.1) continue; const h = habitat(G, x, z, y, trees); if (R() > h.foot * .9 + h.shade * .25 + (h.moist > .72 ? .2 : 0) || noise(x * .28, 11, z * .28) < .45) continue;
    const s = .5 + R() * .8 + h.foot * .3; moses.push([x, y - .04 * s, z, s]); for (let k = 0; k < 3 && R() < .7; k++) { const X = x + (R() - .5) * 1.2, Z = z + (R() - .5) * 1.2; if (!G.built(X, Z) && G.slope(X, Z) < .55) moses.push([X, G.at(X, Z) - .03, Z, s * (.3 + R() * .35)]); } }
  for (let i = 0; i < 24000 && wet.length < reeds; i++) { const x = lerp(x0 - 4, x1 + 4, R()), z = lerp(z0 - 4, z1 + 4, R()), y = G.at(x, z); if (y < -.62 || y > .08 || noise(x * .11, seed, z * .11) < .6 || !G.free(x, z, .7)) continue;
    wet.push([x, y - .05, z, .8 + R() * .45]); for (let k = 0; k < 4; k++) { const X = x + (R() - .5) * 2, Z = z + (R() - .5) * 2, Y = G.at(X, Z); if (Y > -.65 && Y < .15 && G.free(X, Z, .4)) wet.push([X, Y - .05, Z, .45 + R() * .5]); } }
  for (const [L, gs, m, far] of [[moses, cushionG, cushionM, 55], [wet, reedG, reedM, 110]]) for (const [cx, cz, l] of squares(L, 32)) { const all = new T.Group(), none = new T.Group(); isl.group.add(all, none);
    gs.forEach((g, v) => { const s = l.filter((_, i) => i % 3 === v); if (s.length) all.add(inst(isl, g, m, s, ([x, y, z, sc], o, c, i) => { o.position.set(x, y, z); o.rotation.y = (x * 7 + z * 13 + i) % 6.28; o.scale.set(sc, sc * (.85 + noise(x * 3, 1, z * 3) * .35), sc); const k = .75 + noise(x * .9, 2, z * .9) * .6; c.setRGB(k * (.9 + noise(x * .2, 5, z * .2) * .3), k, k * .95); }, m === reedM)); }); pair(isl, all, none, cx, cz, 23, far); }
  vines(isl, G, R, vine);
}

/* ---------- stems, branches and roots ---------- */
/** A tapering round shape along a curve, with bark ridges that run and turn along it. rad(t, metres) gives the radius; the tip is closed. */
export function bough(pts, rad, { seg = 8, rings = 8, rough = .2, twist = .3, seed = 0, flare = 0, lobes = 5, jag = 0 } = {}) {
  const c = pts.length > 2 ? new T.CatmullRomCurve3(pts, false, 'centripetal') : new T.LineCurve3(pts[0], pts[1]), len = c.getLength(), pos = [], idx = [], T0 = c.getTangentAt(0), nr = Math.abs(T0.y) < .9 ? V(0, 1, 0) : V(1, 0, 0); nr.addScaledVector(T0, -nr.dot(T0)).normalize(); const bi = V(), r0 = rad(0, 0);
  for (let i = 0; i <= rings; i++) { const t = i / rings, o = c.getPointAt(t), tg = c.getTangentAt(t), m = t * len, r = rad(t, m); nr.addScaledVector(tg, -nr.dot(tg)).normalize(); bi.crossVectors(tg, nr);
    for (let j = 0; j < seg; j++) { const a = j / seg * 6.2832, w = a + m * twist; let k = 1 + rough * ((ridge(Math.cos(w) * 2.3 + seed, Math.sin(w) * 2.3, m * .55 / Math.max(.6, r0 * 4), 3) - .42) * 1.5 + (noise(Math.cos(a) * 1.3 + seed, Math.sin(a) * 1.3, m * 2.2) - .5) * .9);
      if (flare) { const f = Math.exp(-m / (r0 * 2.1)); k *= 1 + flare * f * (.35 + 1.1 * Math.max(0, Math.cos(a * lobes + seed)) ** 3); }
      const e = jag && i === rings ? (noise(j * 1.7, seed, 2) - .3) * jag : 0; pos.push(o.x + (nr.x * Math.cos(a) + bi.x * Math.sin(a)) * r * k + tg.x * e, o.y + (nr.y * Math.cos(a) + bi.y * Math.sin(a)) * r * k + tg.y * e, o.z + (nr.z * Math.cos(a) + bi.z * Math.sin(a)) * r * k + tg.z * e); } }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg; idx.push(a, b, a + seg, b, b + seg, a + seg); }
  const end = c.getPointAt(1).addScaledVector(c.getTangentAt(1), jag ? -jag * .5 : rad(1, len) * .5), n = (rings + 1) * seg; pos.push(end.x, end.y, end.z); for (let j = 0; j < seg; j++) idx.push(rings * seg + j, rings * seg + (j + 1) % seg, n);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** A root that leaves the foot of a trunk, runs along the ground and dives into it. */
export function root(at, x, y, z, a, len, r, seed) {
  const P = []; for (let i = 0; i <= 5; i++) { const t = i / 5, d = t * len, b = a + Math.sin(t * 4 + seed) * .35 * t, X = x + Math.cos(b) * d, Z = z + Math.sin(b) * d; P.push(V(X, i ? Math.min(at(X, Z), y + .35) + r * (.55 - t * 1.5) : y + r * 1.7, Z)); }
  return bough(P, t => lerp(r, r * .16, t ** .8), { seg: 6, rings: 8, rough: .3, seed });
}

/* ---------- conifers ---------- */
/* a needle branch: a folded card that hangs from the trunk along +x */
const branch = n => { const p = [], u = [], q = []; const P = (t, s) => { const x = t, y = -.10 * t * t - Math.abs(s) * .10, z = s * .5; return [[x, y, z], [(2.004 + t * .99) / 4, .5 + s * .48], [t * .5, .8, s * .55]]; }; for (let i = 0; i < n; i++) for (const s of [-1, 0]) { const A = P(i / n, s), B = P((i + 1) / n, s), C = P((i + 1) / n, s + 1), D = P(i / n, s + 1); for (const v of [A, D, C, A, C, B]) { p.push(...v[0]); u.push(...v[1]); q.push(...new T.Vector3(...v[2]).normalize().toArray()); } } const g = geo(p, q); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); return g; }, brG = branch(4), brL = branch(1), needleM = leafMat({ sway: .035, cut: .3 });
/** Conifers with real branches. list: [x, y, z, height]. */
export function pines(isl, list, seed = 1) {
  const R = rng(seed), at = isl.at || (() => -99);
  list.forEach(([x, y, z, h], k) => {
    const young = h < 3.5, r = young ? .025 + h * .018 : .05 + h * .025, a0 = R() * 6.28, bend = young ? .05 : .1 + R() * .22, broken = !young && k % 6 === 4;
    const P = [V(x, y - .35, z), V(x + Math.cos(a0) * bend * .5, y + h * .25, z + Math.sin(a0) * bend * .5), V(x + Math.cos(a0 + 1.9) * bend, y + h * .6, z + Math.sin(a0 + 1.9) * bend), V(x + WX * bend * .7, y + h * (broken ? .93 : 1), z + WZ * bend * .7)];
    const trunk = new T.CatmullRomCurve3(P, false, 'centripetal'), tr = t => lerp(r, broken ? r * .3 : .012, Math.pow(t, .8));
    isl.add(bough(P, tr, { seg: young ? 7 : 13, rings: young ? 8 : 26, rough: .24, twist: .12 + R() * .3, seed: k * 3.1 + seed, flare: young ? .3 : .75, jag: broken ? .5 : 0 }), M.bark);
    if (!young) { if (isl.at) for (let i = 0; i < 5; i++) { const a = a0 + i * 1.26 + R() * .5; isl.add(root(at, x, y, z, a, .5 + h * .07 * (.6 + R()), r * .55, i + k), M.bark); }
      for (let i = 0; i < 5; i++) { const t = .07 + R() * .2, o = trunk.getPointAt(t), a = R() * 6.28, l = .2 + R() * .55; isl.add(bough([o, V(o.x + Math.cos(a) * l * .6, o.y - .02, o.z + Math.sin(a) * l * .6), V(o.x + Math.cos(a) * l, o.y - .1 - R() * .1, o.z + Math.sin(a) * l)], t => lerp(.035, .008, t), { seg: 5, rings: 4, rough: .3, seed: i }), M.bark); } }
    const L = [], n = Math.round(young ? 18 + h * 18 : h * 14), lo = young ? .14 : .2 + R() * .1, wide = .3 + R() * .1; for (let i = 0; i < n; i++) { const t = lo + (.99 - lo) * Math.pow(i / n, .85); if (broken && t > .86) break; const az = i * 2.4 + R() * .8, lee = 1 + .22 * (Math.cos(az) * WX - Math.sin(az) * WZ), gap = noise(k * 7.3, t * 11, 2) < .34 ? .55 : 1, o = trunk.getPointAt(t); L.push([o.x, o.y, o.z, az, lerp(-.42, .6, t * t) + (R() - .5) * .28, (Math.pow(1 - t, .75) * wide * h + .2) * (.68 + R() * .55) * lee * gap * (young ? 1.35 : 1), R()]); }
    // near: all branches, curved. far: half of them, flat and a little wider
    const build = (g, B, w) => { const o = new T.Object3D(), c = new T.Color(); o.rotation.order = 'YXZ'; const im = new T.InstancedMesh(g, needleM, B.length); B.forEach(([x, y, z, a, e, l, r], i) => { o.position.set(x, y, z); o.rotation.set((r - .5) * .7, a, e); o.scale.set(l, l, l * 1.15 * w); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.setHSL(.24 + r * .05 + (k % 5) * .012, .12, (young ? .72 : .54) + (k % 3) * .05 + r * .26)); }); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); isl.group.add(im); return im; };
    pair(isl, build(brG, L, 1), build(brL, L.filter((_, i) => i % 2 === 0), 1.7), x, z, 0, 38); });
}
/** Clumps of broad leaves. list: [x, y, z, size]. */
export function leaves(isl, list, seed = 1) {
  const R = rng(seed), g = card(2, 3, 1, 1).translate(0, -.5, 0), im = new T.InstancedMesh(g, leafMat({ sway: .05, cut: .4 }), list.length), o = new T.Object3D(), c = new T.Color();
  list.forEach(([x, y, z, s], i) => { o.position.set(x, y, z); o.rotation.set(R() * 1.4 - .7, R() * 6.3, R() * 1.4 - .7); o.scale.setScalar(s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); const k = .5 + R() * .45; im.setColorAt(i, c.setRGB(k, k * .93, k * .8)); }); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; isl.group.add(im); return im;
}
export { soup, squares, cushionM };
