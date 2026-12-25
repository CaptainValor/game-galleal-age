// Islands, floors, walls, caves, moving parts and the walker.
import { T, U, scene, merge, geo, box, cyl, clamp, lerp, mat, M, glow, inkMat, sdPoly, noise, canvasTex, prism, lathe, worn, tube, stick, ball, fbm } from './core.js';

const floors = [], walls = [], springs = [], ticks = [], lamps = [];
export const doors = [], hots = [], probe = { on: false };
export const islands = {};
export { lamps, walls, floors }; export const ways = [];

/** A flame that turns to the viewer and burns with moving noise. */
function fire(color) {
  const k = { value: 0 }, m = new T.ShaderMaterial({ uniforms: { k, uTime: U.uTime, uNz: U.uNz, c: { value: new T.Color(color) }, s: { value: Math.random() } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    vertexShader: `varying vec2 u;void main(){u=uv;vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz),r=normalize(cross(up,-c.xyz));float sy=length(modelMatrix[1].xyz);gl_Position=projectionMatrix*vec4(c.xyz+r*position.x+up*position.y*sy,1.);}`,
    fragmentShader: `varying vec2 u;uniform float k,uTime,s;uniform vec3 c;uniform sampler2D uNz;void main(){float t=uTime;float a=texture(uNz,vec2(u.x*.10+s,u.y*.13-t*.34+s)).r-.5,b=texture(uNz,vec2(u.x*.26-s,u.y*.27-t*.62)).g-.5;float x=(u.x-.5)*2.+(a*1.5+b*.5)*u.y*1.1;float y=u.y;
     float w=.40*pow(max(1.-y,0.),.75)*smoothstep(-.06,.2,y);float d=1.-abs(x)/max(w,1e-3)+(b*.9)*y;float f=smoothstep(0.,.55,d)*smoothstep(1.,.55,y+a*.5);float h=smoothstep(.35,1.15,d)*(1.-y*.7);
     vec3 q=mix(c*vec3(1.,.42,.14),mix(c,vec3(1.,.9,.62),.6),h)*(1.2+h*5.5);q+=vec3(.08,.16,.5)*smoothstep(.16,.02,y)*f*.8;float hal=exp(-dot(vec2(x*1.1,(y-.34)*2.6),vec2(x*1.1,(y-.34)*2.6))*2.6)*smoothstep(1.,.6,abs(u.x-.5)*2.)*smoothstep(0.,.12,y);gl_FragColor=vec4((q*f+c*vec3(1.,.55,.25)*hal*.16)*k,1.);}` });
  Object.defineProperty(m, 'emissiveIntensity', { get: () => k.value, set: v => { k.value = v; } }); return m;
}

export class Island {
  constructor(name, ox, oz, realm = 'main') {
    Object.assign(this, { name, ox, oz, realm, parts: new Map() });
    this.group = new T.Group(); this.group.position.set(ox, 0, oz); this.group.name = name; scene.add(this.group); islands[name] = this;
  }
  /** Map pixels of the 1008-pixel drawings to local metres (10 pixels = 1 m, north is up). */
  P(mx, my) { return [(mx - 504) * .1, (my - 389) * .1]; }
  poly(list) { return list.map(([x, y, ...r]) => [...this.P(x, y), ...r]); }
  add(g, m, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sc = 1) {
    if (rx || rz) g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, 0, rz)));
    if (sc !== 1) g.scale(sc, sc, sc); if (ry) g.rotateY(ry); if (x || y || z) g.translate(x, y, z);
    if (!this.parts.has(m)) this.parts.set(m, []); this.parts.get(m).push(g); return g;
  }
  /** A part that can move or be clicked. */
  dyn(g, m, x = 0, y = 0, z = 0, parent = this.group) {
    const o = g.isObject3D ? g : new T.Mesh(g, m); o.position.set(x, y, z); if (o.isMesh) o.castShadow = o.receiveShadow = true; parent.add(o); return o;
  }
  node(x = 0, y = 0, z = 0, ry = 0, parent = this.group) { const o = new T.Group(); o.position.set(x, y, z); o.rotation.y = ry; parent.add(o); return o; }
  decal(t, w, h, x, y, z, ry = 0, { color = 0x1b140e, emi = 0, op = .85, rx = 0, rz = 0, parent = this.group } = {}) {
    const o = new T.Mesh(new T.PlaneGeometry(w, h), inkMat(t, color, emi, op)); o.position.set(x, y, z); o.rotation.set(rx, ry, rz, 'YXZ'); o.renderOrder = 2; parent.add(o); return o;
  }
  bake() {
    for (const [m, list] of this.parts) { const o = new T.Mesh(merge(list), m); o.castShadow = !m.userData.noShadow; o.receiveShadow = true; o.userData.solid = 1; this.group.add(o); }
    this.parts.clear();
  }
  /* ----- walking surfaces, in local coordinates ----- */
  floor(fn, [x0, z0, x1, z1], tag = {}) { const f = { x0: x0 + this.ox, z0: z0 + this.oz, x1: x1 + this.ox, z1: z1 + this.oz, fn: (x, z, y) => fn(x - this.ox, z - this.oz, y), ...tag }; floors.push(f); return f; }
  flat(poly, y, tag) { const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]); return this.floor((x, z) => sdPoly(poly, x, z) < 0 ? y : null, [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], tag); }
  disc(x, z, r, y, tag) { const f = typeof y === 'function' ? y : () => y; return this.floor((a, b, c) => Math.hypot(a - x, b - z) < r ? f(a, b, c) : null, [x - r, z - r, x + r, z + r], tag); }
  /** Ramp or stairs between two centre points. */
  ramp([ax, az], ya, [bx, bz], yb, w, tag) {
    const l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l, m = w / 2 + .1;
    return this.floor((x, z) => { const t = (x - ax) * ux + (z - az) * uz, s = Math.abs((x - ax) * uz - (z - az) * ux); return t > -.15 && t < l + .15 && s < m ? lerp(ya, yb, clamp(t / l)) : null; },
      [Math.min(ax, bx) - m, Math.min(az, bz) - m, Math.max(ax, bx) + m, Math.max(az, bz) + m], tag);
  }
  steps([ax, az], ya, [bx, bz], yb, w, m, n = Math.ceil(Math.abs(yb - ya) / .2)) {
    const l = Math.hypot(bx - ax, bz - az), ry = Math.atan2(-(bz - az), bx - ax), low = Math.min(ya, yb) - .4;
    for (let i = 0; i < n; i++) { const t = (i + .5) / n, y = lerp(ya, yb, yb > ya ? (i + 1) / n : i / n); this.add(box(l / n + .04, y - low, w), m, lerp(ax, bx, t), (y + low) / 2, lerp(az, bz, t), ry); }
    this.ramp([ax, az], ya, [bx, bz], yb, w);
  }
  wall(ax, az, bx, bz, y0 = -50, y1 = 50, r = .1, on = null) { const w = { ax: ax + this.ox, az: az + this.oz, bx: bx + this.ox, bz: bz + this.oz, y0, y1, r, on }; walls.push(w); return w; }
  block(x, z, r, y0, y1, on) { return this.wall(x, z, x, z, y0, y1, r, on); }
  ring(poly, y0, y1, r = .1, on) { for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; this.wall(a[0], a[1], b[0], b[1], y0, y1, r, on); } }
  /** Built wall along a centre line, with mitred corners. */
  wallLine(pts, { y = 0, h = 3, t = 1, m = M.rock, closed = false, cap = true, solid = true, lean = 0 }) {
    if (m === M.cut) { m = M.block; if (cap === true) cap = M.cut; }
    const n = pts.length, L = [], R = [];
    for (let i = 0; i < n; i++) {
      const a = pts[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = pts[i], c = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      const d1 = [b[0] - a[0], b[1] - a[1]], d2 = [c[0] - b[0], c[1] - b[1]], l1 = Math.hypot(...d1) || 1, l2 = Math.hypot(...d2) || 1;
      const u1 = Math.hypot(...d1) ? [d1[0] / l1, d1[1] / l1] : [d2[0] / l2, d2[1] / l2], u2 = Math.hypot(...d2) ? [d2[0] / l2, d2[1] / l2] : u1;
      let nx = -(u1[1] + u2[1]), nz = u1[0] + u2[0]; const q = Math.hypot(nx, nz) || 1; nx /= q; nz /= q; const k = Math.min(1.8, 1 / Math.max(.4, nx * -u1[1] + nz * u1[0]));
      L.push([b[0] + nx * t / 2 * k, b[1] + nz * t / 2 * k]); R.push([b[0] - nx * t / 2 * k, b[1] - nz * t / 2 * k]);
    }
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const j = (i + 1) % n, len = Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]), k = lean ? Math.max(1, Math.round(len / 2)) : 1, H = (Array.isArray(h) ? h : [h, h]);
      for (let e = 0; e < k; e++) { const f = (p, q, s) => [lerp(p[0], q[0], s), lerp(p[1], q[1], s)]; this.add(prism([f(L[i], L[j], e / k), f(L[i], L[j], (e + 1) / k), f(R[i], R[j], (e + 1) / k), f(R[i], R[j], e / k)], y, y + H[0] + (lean ? noise(i * 3.1 + e, 2.2) * lean : 0)), m); }
      if (solid) this.wall(pts[i][0], pts[i][1], pts[j][0], pts[j][1], y - 1, y + H[0], t / 2);
    }
    if (cap) for (let i = 0; i < (closed ? n : n - 1); i++) { const j = (i + 1) % n, f = (a, b) => [b[0] + (a[0] - b[0]) * 1.18, b[1] + (a[1] - b[1]) * 1.18]; if (!lean) this.add(prism([f(L[i], R[i]), f(L[j], R[j]), f(R[j], L[j]), f(R[i], L[i])], y + (Array.isArray(h) ? h[0] : h), y + (Array.isArray(h) ? h[0] : h) + .22), typeof cap === 'object' ? cap : m); }
  }
  /** Height-field land. h(x,z) gives the height; skip() cuts holes for doors. */
  terrain([x0, z0, x1, z1], res, h, m, skip = null, tag = {}) {
    const nx = Math.ceil((x1 - x0) / res) + 1, nz = Math.ceil((z1 - z0) / res) + 1, H = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) H[j * nx + i] = h(x0 + i * res, z0 + j * res);
    const pos = new Float32Array(nx * nz * 3), idx = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) pos.set([x0 + i * res, H[j * nx + i], z0 + j * res], (j * nx + i) * 3);
    for (let j = 0; j + 1 < nz; j++) for (let i = 0; i + 1 < nx; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1, X = x0 + (i + .5) * res, Z = z0 + (j + .5) * res, ys = [H[a], H[b], H[c], H[d]];
      if (Math.max(...ys) < -5.4 || (skip && skip(X, Z, Math.min(...ys), Math.max(...ys)))) continue;
      Math.abs(H[a] - H[d]) < Math.abs(H[b] - H[c]) ? idx.push(a, c, d, a, d, b) : idx.push(a, c, b, b, c, d);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    { const N = g.attributes.normal; for (let k = 0; k < nx * nz; k++) { const q = 1 - N.getY(k); if (q < .14) continue; const X = pos[k * 3], Y = pos[k * 3 + 1], Z = pos[k * 3 + 2], w = clamp((q - .14) * 2.2) * ((fbm(X * .55, Y * .9, Z * .55) - .5) * 1.1 + (Math.abs(noise(X * 1.3, Y * 1.6, Z * 1.3) - .5) - .25) * .5) * Math.min(1, res * 2); pos[k * 3] += N.getX(k) * w; pos[k * 3 + 1] += N.getY(k) * w * .4; pos[k * 3 + 2] += N.getZ(k) * w; } g.computeVertexNormals(); }
    const o = this.dyn(g, m); o.userData.solid = 1; o.name = 'land';
    const at = (x, z) => { const u = clamp((x - x0) / res, 0, nx - 1.001), v = clamp((z - z0) / res, 0, nz - 1.001), i = u | 0, j = v | 0, f = u - i, k = v - j, q = j * nx + i; return lerp(lerp(H[q], H[q + 1], f), lerp(H[q + nx], H[q + nx + 1], f), k); };
    this.floor((x, z) => { const y = at(x, z); return y < .12 || (tag.no && tag.no(x, z)) ? null : y; }, [x0, z0, x1, z1], tag);
    this.at = at; this.land = { o, H, nx, nz, x0, z0, res }; return at;
  }
  /** Hollow space. d(x,z) < 0 is inside; floor(x,z) and ceil(x,z,d) give the heights. */
  cave({ d, floor, ceil, bounds: [x0, z0, x1, z1], res = .5, mf = M.cave, mw = M.cave, walk = true, tag = {}, margin = .4, noCeil = null, noWall = null }) {
    const fp = [], fn = [], cp = [], cn = [], wp = [], wn = [], e = .15;
    const gd = (x, z) => { let a = d(x + e, z) - d(x - e, z), b = d(x, z + e) - d(x, z - e); const l = Math.hypot(a, b) || 1; return [a / l, b / l]; };
    const nF = (f, x, z, s) => { const a = (f(x + e, z) - f(x - e, z)) / (2 * e), b = (f(x, z + e) - f(x, z - e)) / (2 * e), l = Math.hypot(a, 1, b); return [-a / l * s, s / l, -b / l * s]; };
    const C = (x, z) => ceil(x, z, Math.min(0, d(x, z)));
    for (let z = z0; z < z1; z += res) for (let x = x0; x < x1; x += res) {
      const c = [[x, z], [x + res, z], [x + res, z + res], [x, z + res]], v = c.map(p => d(p[0], p[1])); if (v.every(q => q > 0)) continue;
      const out = [];
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; if (v[i] <= 0) out.push([...c[i], 0]); if ((v[i] <= 0) !== (v[j] <= 0)) { const t = v[i] / (v[i] - v[j]); out.push([lerp(c[i][0], c[j][0], t), lerp(c[i][1], c[j][1], t), 1]); } }
      for (let i = 1; i + 1 < out.length; i++) {
        for (const k of [0, i + 1, i]) { const p = out[k]; fp.push(p[0], floor(p[0], p[1]), p[1]); fn.push(...nF(floor, p[0], p[1], 1)); }
        const mx = (out[0][0] + out[i][0] + out[i + 1][0]) / 3, mz = (out[0][1] + out[i][1] + out[i + 1][1]) / 3;
        if (!noCeil || !noCeil(mx, mz)) for (const k of [0, i, i + 1]) { const p = out[k]; cp.push(p[0], C(p[0], p[1]), p[1]); cn.push(...nF(C, p[0], p[1], -1)); }
      }
      for (let i = 0; i < out.length; i++) { const a = out[i], b = out[(i + 1) % out.length]; if (a[2] && b[2] && !(noWall && noWall((a[0] + b[0]) / 2, (a[1] + b[1]) / 2))) {
        const q = [[a, floor(a[0], a[1]) - .2], [a, C(a[0], a[1]) + .02], [b, C(b[0], b[1]) + .02], [b, floor(b[0], b[1]) - .2]];
        const g0 = gd((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), flip = (b[1] - a[1]) * g0[0] - (b[0] - a[0]) * g0[1] > 0; for (const k of flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) { const [p, y] = q[k], g = gd(p[0], p[1]); wp.push(p[0], y, p[1]); wn.push(-g[0], 0, -g[1]); } } }
    }
    const gw = geo(wp.concat(cp), wn.concat(cn)), aG = new Float32Array(gw.attributes.position.count * 2); for (let i = 0; i < wp.length / 3; i++) { aG[i * 2] = wp[i * 3 + 1] - floor(wp[i * 3], wp[i * 3 + 2]); aG[i * 2 + 1] = 1; } gw.setAttribute('aG', new T.BufferAttribute(aG, 2));
    const f = this.dyn(geo(fp, fn), mf), w = this.dyn(gw, mw); mw.side = T.DoubleSide; f.castShadow = false; f.userData.solid = w.userData.solid = 1;
    if (walk) this.floor((x, z) => d(x, z) < -margin ? floor(x, z) : null, [x0, z0, x1, z1], tag);
    return [f, w];
  }
  lamp(x, y, z, { color = 0xffb060, i = 14, r = 11, on = null, flame = false, size = .13, bulb = true } = {}) {
    let b = null, mt = null;
    if (bulb) { mt = flame ? fire(color) : glow(color, 3); b = this.dyn(flame ? new T.PlaneGeometry(size * 5, size * 9).translate(0, size * 2.6, 0) : ball(size), mt, x, y, z); b.castShadow = b.receiveShadow = false; if (flame) b.renderOrder = 4; }
    const l = { x: x + this.ox, y, z: z + this.oz, color: new T.Color(color), i, r, on, flame, b, mt, realm: this.realm, k: 0, seed: Math.random() * 9 }; lamps.push(l); return l;
  }
}

/* ---------- moving parts ---------- */
/** apply(v) follows target() smoothly. This is how every machine moves, and how a saved game is restored. */
export function spring(target, apply, rate = 2.5, linear = false) { const s = { target, apply, rate, linear, v: null }; springs.push(s); return s; }
export const onTick = f => { ticks.push(f); return f; };
export const settle = () => { for (const s of springs) s.v = null; };
export function step(dt, t) {
  for (const s of springs) {
    const g = +s.target(); if (s.v === null) { s.v = g; s.apply(g, 0); continue; } if (s.v === g) continue;
    const o = s.v; if (s.linear) s.v = Math.abs(g - o) <= s.rate * dt ? g : o + Math.sign(g - o) * s.rate * dt; else { s.v = lerp(o, g, 1 - Math.exp(-s.rate * dt)); if (Math.abs(g - s.v) < 5e-4) s.v = g; }
    s.apply(s.v, s.v - o);
  }
  for (const f of ticks) f(dt, t);
}
export function hot(o, label, fn, { range = 4.2, when = null } = {}) { o.userData.hot = { label, fn, range, when }; hots.push(o); return o; }

/* ---------- walking ---------- */
export const me = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, eye: 1.65, vy: 0, floor: null, ground: 0 };
export function floorAt(x, z, y) {
  let best = null, bf = null;
  for (const f of floors) { if (x < f.x0 || x > f.x1 || z < f.z0 || z > f.z1 || (f.on && !f.on())) continue; const h = f.fn(x, z, y); if (h !== null && h !== undefined && h <= y + .56 && (best === null || h > best)) { best = h; bf = f; } }
  return best === null ? null : [best, bf];
}
function push(p, y) {
  for (let it = 0; it < 2; it++) for (const w of walls) {
    if (y + 1.6 < w.y0 || y + .35 > w.y1 || (w.on && !w.on())) continue;
    const R = w.r + .32; if (p[0] < Math.min(w.ax, w.bx) - R || p[0] > Math.max(w.ax, w.bx) + R || p[1] < Math.min(w.az, w.bz) - R || p[1] > Math.max(w.az, w.bz) + R) continue;
    const ex = w.bx - w.ax, ez = w.bz - w.az, t = clamp(((p[0] - w.ax) * ex + (p[1] - w.az) * ez) / (ex * ex + ez * ez || 1)), dx = p[0] - w.ax - ex * t, dz = p[1] - w.az - ez * t, d = Math.hypot(dx, dz);
    if (d < R) { const k = d > 1e-4 ? (R - d) / d : 0; p[0] += dx * k; p[1] += dz * k; }
  }
  return p;
}
function attempt(dx, dz) {
  const p = push([me.x + dx, me.z + dz], me.y); if (Math.hypot(p[0] - me.x, p[1] - me.z) > .5) return false;
  const f = floorAt(p[0], p[1], me.y); if (!f || f[0] < me.y - 3.4) return false;
  me.x = p[0]; me.z = p[1]; me.ground = f[0]; me.floor = f[1]; return true;
}
export function walk(dx, dz) {
  const l = Math.hypot(dx, dz); if (l < 1e-6) return 0; const x0 = me.x, z0 = me.z, n = Math.ceil(l / .14);
  for (let i = 0; i < n; i++) { const a = dx / n, b = dz / n; if (attempt(a, b)) continue; let ok = false;
    for (const q of [.5, -.5, 1, -1, 1.35, -1.35]) { const c = Math.cos(q), s = Math.sin(q); if (attempt((a * c - b * s) * c, (a * s + b * c) * c)) { ok = true; break; } } if (!ok) break; }
  return Math.hypot(me.x - x0, me.z - z0);
}
export function fall(dt) {
  const f = floorAt(me.x, me.z, me.y); if (f) { me.ground = f[0]; me.floor = f[1]; }
  if (me.y < me.ground) { me.y = lerp(me.y, me.ground, 1 - Math.exp(-14 * dt)); me.vy = 0; } else { me.vy = me.y > me.ground + .02 ? me.vy - 14 * dt : 0; if (me.y - me.ground < .6) me.y = lerp(me.y, me.ground, 1 - Math.exp(-14 * dt)); else me.y = Math.max(me.ground, me.y + me.vy * dt); }
}

/* ---------- things that several islands share ---------- */
/** Lever on a small post. */
export function lever(isl, x, y, z, ry, label, get, act, { m = M.brass, base = M.dark, when = null, range } = {}) {
  const g = isl.node(x, y, z, ry); isl.dyn(box(.5, .95, .34, 0, .47, 0), base, 0, 0, 0, g); isl.dyn(cyl(.2, .4, 0, 0, 0, 16).rotateZ(Math.PI / 2), m, 0, .95, 0, g);
  const h = isl.node(0, .95, 0, 0, g); const a = isl.dyn(cyl(.035, .7, 0, .35, 0, 8), m, 0, 0, 0, h), b = isl.dyn(ball(.09, 0, .74, 0), m, 0, 0, 0, h);
  spring(() => get() ? 1 : 0, v => { h.rotation.x = lerp(-.8, .8, v); }, 7); const hit = isl.dyn(box(.7, 1.9, .9, 0, .9, 0), new T.MeshBasicMaterial({ visible: false }), 0, 0, 0, g);
  hot(hit, label, act, { when, range }); isl.block(x, z, .25, y - .5, y + 1.4); return g;
}
/** Arched stone frame with a leaf that drops into the ground. */
export function door(isl, x, y, z, ry, { w = 2, h = 2.7, open, m = M.cut, leaf = M.brass, sign = null, depth = .7, act = null, label = 'Door' }) {
  const g = isl.node(x, y, z, ry), f = (a, b, c, px, py) => isl.dyn(box(a, b, c, px, py, 0), m, 0, 0, 0, g);
  f(.55, h + .5, depth, -w / 2 - .27, h / 2 - .1); f(.55, h + .5, depth, w / 2 + .27, h / 2 - .1); f(w + 1.6, .6, depth + .25, 0, h + .3); f(w * .5, .3, depth + .1, 0, h + .75);
  const lf = isl.node(0, 0, 0, 0, g); isl.dyn(box(w + .1, h, .16, 0, h / 2, 0), leaf, 0, 0, 0, lf); for (const s of [-1, 1]) { isl.dyn(box(w + .06, .1, .24, 0, h * (.5 + s * .3), 0), M.dark, 0, 0, 0, lf); }
  if (sign) for (const s of [0, Math.PI]) isl.decal(sign, 1.1, 1.1, Math.sin(s) * .1, h * .5, Math.cos(s) * .1, s, { color: 0x160f08, parent: lf });
  const s = spring(() => open() ? 1 : 0, v => { lf.position.y = -v * (h + .06); lf.visible = v < .995; }, 1.1, true), c = Math.cos(ry), q = Math.sin(ry), e = w / 2 + .1, k = w / 2 + .55;
  isl.wall(x - c * e, z + q * e, x + c * e, z - q * e, y - .5, y + h, .1, () => s.v < .8 && !(probe.on && open())); isl.block(x - c * k, z + q * k, .28, y - .5, y + h); isl.block(x + c * k, z - q * k, .28, y - .5, y + h);
  doors.push({ isl, x: x + isl.ox, y, z: z + isl.oz, ry, w, h, open }); if (act) hot(lf.children[0], label, act, { when: () => !open() }); return g;
}
/** Stepped power house with two round lamps, as drawn on the maps. */
export function powerHouse(isl, x, y, z, ry, on, { s = 1, m = M.cut, col = 0xffc46a } = {}) {
  const lobe = []; for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283, r = (3.1 + .28 * Math.sin(a * 3 + 1) + .2 * Math.cos(a * 5)) * s; lobe.push([Math.cos(a) * r, Math.sin(a) * r]); }
  isl.add(prism(lobe, -1.5, 1.5 * s), m, x, y, z, ry); isl.add(prism(lobe.map(p => [p[0] * .93, p[1] * .93]), 1.5 * s, 1.75 * s), M.dark, x, y, z, ry);
  const T1 = [[-1.6, -1.4], [.5, -1.4], [.5, -2.2], [2.2, -2.2], [2.2, -.5], [1.2, -.5], [1.2, 1.5], [-.4, 1.5], [-.4, 2.3], [-1.9, 2.3], [-1.9, .4], [-1.2, .4], [-1.2, -.4], [-1.6, -.4]].map(p => [p[0] * s, p[1] * s]);
  isl.add(prism(T1, 1.6 * s, 2.7 * s), M.copper, x, y, z, ry); isl.add(prism(T1.map(p => [p[0] * .72, p[1] * .72]), 2.7 * s, 3.1 * s), M.brass, x, y, z, ry);
  const big = k => lobe.map(p => [p[0] * k, p[1] * k]), wide = k => T1.map(p => [p[0] * k, p[1] * k]); isl.add(prism(big(1.05), -1.5, .16 * s), m, x, y, z, ry); isl.add(prism(big(1.025), 1.22 * s, 1.34 * s), M.brass, x, y, z, ry); isl.add(prism(wide(1.035), 2.56 * s, 2.72 * s), M.dark, x, y, z, ry); isl.add(prism(wide(1.03), 1.74 * s, 1.86 * s), M.dark, x, y, z, ry);
  { const st = [], c = Math.cos(ry), q = Math.sin(ry); for (let i = 0; i < 18; i++) { const p = lobe[i], k = 1.03; st.push(new T.SphereGeometry(.045 * s, 7, 5).translate(x + (p[0] * c + p[1] * q) * k, y + 1.28 * s, z + (p[1] * c - p[0] * q) * k)); } isl.add(merge(st), M.brass); }
  const g = isl.node(x, y, z, ry), mt = glow(col, 0); for (const k of [-.45, .45]) { isl.dyn(new T.TorusGeometry(.26 * s, .07 * s, 8, 20).rotateX(Math.PI / 2), M.brass, k * s, 3.12 * s, 0, g); isl.dyn(ball(.24 * s), mt, k * s, 3.12 * s, 0, g); }
  for (const k of [-.4, .4]) isl.dyn(ball(.2 * s), mt, k * s, .95 * s, 3.05 * s, g);
  spring(() => on() ? 1 : 0, v => { mt.emissiveIntensity = v * 3.2; }, 2); isl.block(x, z, 3 * s, y - 2, y + 3); return g;
}
/** Overhead conduit on hoops. */
export function conduit(isl, pts, r = .28, m = M.copper) { isl.add(tube(pts, r, 12), m); for (let i = 0; i + 1 < pts.length; i++) { const a = new T.Vector3(...pts[i]), b = new T.Vector3(...pts[i + 1]), l = a.distanceTo(b), n = Math.max(1, Math.round(l / 2.6)); for (let k = 0; k <= n; k++) { const p = a.clone().lerp(b, k / n), q = a.clone().lerp(b, Math.min(1, k / n + .01)); if (k === n) q.copy(p).add(b.clone().sub(a).multiplyScalar(.01)); const d = q.sub(p).normalize().multiplyScalar(.09); isl.add(stick(p.clone().sub(d), p.clone().add(d), r * 1.35, 12), M.brass); } } }

const curl = (c, x, y, a, s) => { c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.arc(0, 0, s, -1.1, 1.1); c.stroke(); c.beginPath(); c.moveTo(-s * 1.1, 0); c.lineTo(s * .1, 0); c.stroke(); c.restore(); };
function padArt(kind, n, glowing) {
  return canvasTex(1024, 1024, (c, W) => {
    c.fillStyle = glowing ? '#000' : '#b08a4c'; c.fillRect(0, 0, W, W); const o = W / 2; c.translate(o, o); c.lineCap = 'round';
    if (!glowing) for (let i = 0; i < n; i++) { const a = i / n * 6.283; c.beginPath(); c.moveTo(0, 0); if (kind === 'whirl') { const L = e => Array.from({ length: 13 }, (_, k) => { const r = lerp(.2, 1, k / 12) * o, q = a + e * 6.283 / n + k / 12 * .73; return [Math.cos(q) * r, Math.sin(q) * r]; }); for (const q of [...L(0), ...L(1).reverse()]) c.lineTo(...q); } else c.arc(0, 0, o, a, a + 6.283 / n); c.fillStyle = i % 2 ? '#a07b40' : '#b9924f'; c.fill(); }
    c.strokeStyle = glowing ? '#ffd9a0' : '#241a10'; c.lineWidth = glowing ? 7 : 9;
    for (const r of kind === 'sun' ? [.3, .68, .965] : [.2, .965]) { c.beginPath(); c.arc(0, 0, o * r, 0, 7); c.stroke(); }
    for (let i = 0; i < n; i++) { const a = i / n * 6.283, m = a + 3.1416 / n; c.beginPath();
      if (kind === 'whirl') { for (let k = 0; k <= 12; k++) { const r = lerp(.2, .965, k / 12) * o, q = a + k / 12 * .7; c[k ? 'lineTo' : 'moveTo'](Math.cos(q) * r, Math.sin(q) * r); } } else { const s = kind === 'sun' ? .3 : .2; c.moveTo(Math.cos(a) * o * s, Math.sin(a) * o * s); c.lineTo(Math.cos(a) * o * .965, Math.sin(a) * o * .965); } c.stroke();
      if (kind === 'six') { curl(c, Math.cos(m) * o * .66, Math.sin(m) * o * .66, m, 42); } else if (kind === 'sun') { curl(c, Math.cos(m) * o * .82, Math.sin(m) * o * .82, m, 30); if (i % 2) { c.beginPath(); c.moveTo(Math.cos(m) * o * .4, Math.sin(m) * o * .4); c.lineTo(Math.cos(m) * o * .56, Math.sin(m) * o * .56); c.stroke(); } }
      else if (kind === 'hook') { const f = r => [Math.cos(m) * o * r, Math.sin(m) * o * r]; c.beginPath(); c.moveTo(...f(.45)); c.lineTo(...f(.8)); c.stroke(); c.beginPath(); c.arc(Math.cos(m - .06) * o * .8, Math.sin(m - .06) * o * .8, 18, m, m + 3.6); c.stroke(); }
      else if (kind === 'whirl') for (let k = 0; k < 4; k++) { const q = m + (.35 + k * .17) * .7, r = o * (.4 + k * .15); c.beginPath(); c.moveTo(Math.cos(q) * r * .97, Math.sin(q) * r * .97); c.lineTo(Math.cos(q + .1) * r * 1.03, Math.sin(q + .1) * r * 1.03); c.stroke(); } }
  });
}
export const pads = {};
/** Portal pad: a worn stone collar, an inlaid disc, steps, and blades that rise when it works. */
export function pad(isl, id, x, y, z, r, { kind = 'sun', n = 16, h = .85, stair = null, rim = 1.3, stone = M.rock, power = () => false, hub = null, use = null, sink = null } = {}) {
  const g = isl.node(x, y, z), top = h;
  if (rim) isl[sink ? 'dyn' : 'add'](worn(lathe([[r + rim * 1.25, -1.6], [r + rim * 1.15, h * .35], [r + rim * .85, h * .9], [r + rim * .4, h + .06], [r + .05, h + .05], [r + .02, h - .1]], 72), .16, .9, r), stone, ...(sink ? [0, 0, 0, g] : [x, y, z]));
  const art = padArt(kind, n, false), lit = padArt(kind, n, true), dm = mat({ a: 0xffffff, b: 0xb8b0a4, tx: 'brass', sat: .35, metal: .8, map: art }); dm.emissiveMap = lit; dm.emissive.set(0xffc070); dm.emissiveIntensity = 0;
  const side = isl.dyn(cyl(r, h + 1, 0, (h - 1) / 2 - .01, 0, 64), M.dark, 0, 0, 0, g); const disc = isl.dyn(new T.CircleGeometry(r, 72).rotateX(-Math.PI / 2), dm, 0, top, 0, g); disc.castShadow = false;
  const hr = r * (kind === 'sun' ? .27 : .19), hm = isl.dyn(cyl(hr, .1, 0, 0, 0, 40, hr * .94), M.brass, 0, top + .05, 0, g), gem = glow(0xffc070, 0);
  isl.dyn(new T.TorusGeometry(hr * .93, .04, 8, 48).rotateX(Math.PI / 2), gem, 0, top + .11, 0, g);
  if (hub) isl.decal(hub, hr * 1.35, hr * 1.35, 0, top + .115, 0, 0, { rx: -Math.PI / 2, parent: g });
  spring(() => power() ? 1 : 0, v => { dm.emissiveIntensity = v * 1.1; gem.emissiveIntensity = v * 3; }, 1.6);
  const cage = isl.node(0, 0, 0, 0, g), bl = [], bn = Math.min(16, Math.max(8, n)), br = Math.min(r * .62, 4.2), bh = 3.6, prof = [];
  for (let k = 0; k <= 8; k++) { const t = k / 8; prof.push([Math.sin(t * 1.35) * -1.5, t * bh, .46 * (1 - t * t * .85)]); }
  const p = []; for (let k = 0; k < 8; k++) { const [a, ya, wa] = prof[k], [b, yb, wb] = prof[k + 1]; p.push(a, ya, -wa, a, ya, wa, b, yb, wb, a, ya, -wa, b, yb, wb, b, yb, -wb); }
  const bg = geo(p), bm = M.brass.clone(); bm.onBeforeCompile = M.brass.onBeforeCompile; bm.customProgramCacheKey = M.brass.customProgramCacheKey; bm.side = T.DoubleSide;
  for (let i = 0; i < bn; i++) { const b = isl.node(0, 0, 0, i / bn * 6.283, cage); const q = isl.dyn(bg, bm, br, 0, 0, b); bl.push(q); }
  const P = pads[id] = { isl, x, y, z, r, top, rise: 0, power, use, cage, sink, g, face: 0 };
  P.set = v => { P.rise = v; cage.visible = v > .001; cage.rotation.y = v * 1.2; for (const b of bl) b.position.y = top - bh - .1 + v * bh; }; P.set(0);
  const lift = sink || (() => 0), R = r + rim;
  isl.floor((a, b) => { const d = Math.hypot(a - x, b - z); return d < R ? y + top + lift() + (d < hr ? .1 : 0) : null; }, [x - R, z - R, x + R, z + R]);
  if (stair) { const [ang, w, L = h * 2.1] = stair, c = Math.cos(ang), s = Math.sin(ang), a = r + rim * .55, st = Math.max(3, Math.round(h / .17)); isl.ramp([x + c * (a + L), z + s * (a + L)], y, [x + c * a, z + s * a], y + top, w);
    for (let i = 0; i < st; i++) { const yy = top * (i + 1) / st, t = a + L * (1 - (i + .5) / st); isl.add(box(L / st + .05, yy + .5, w), M.cut, x + c * t, y + yy / 2 - .25, z + s * t, -ang); } }
  if (rim && h > .5) for (let i = 0; i < 28; i++) { const a = i / 28 * 6.2832, b = (i + 1) / 28 * 6.2832, m = (a + b) / 2; if (stair && Math.abs(Math.atan2(Math.sin(m - stair[0]), Math.cos(m - stair[0]))) < (stair[1] / 2 + .25) / R) continue; isl.wall(x + Math.cos(a) * (R - .2), z + Math.sin(a) * (R - .2), x + Math.cos(b) * (R - .2), z + Math.sin(b) * (R - .2), y - 1, y + h - .45, .12); }
  if (use) hot(hm, 'Portal pad', () => use(P), { range: 5 });
  if (sink) spring(sink, v => { g.position.y = y + v; }, 20);
  return P;
}
/** Slow spiral water in a basin. */
export function whirlpool(isl, x, y, z, r, tint = 0x2b6f78) {
  const m = new T.ShaderMaterial({ transparent: true, uniforms: { t: { value: 0 }, c: { value: new T.Color(tint) }, k: { value: 0 }, uNz: U.uNz, uWv: U.uWv, uHor: U.uHor }, vertexShader: `varying vec2 u;uniform float t;void main(){u=uv*2.-1.;vec3 p=position;float r=length(u);p.y-=.75*exp(-r*r*7.);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying vec2 u;uniform float t,k;uniform vec3 c;uniform sampler2D uNz,uWv;uniform vec3 uHor;void main(){float r=length(u),a=atan(u.y,u.x)/6.28318,l=log(r+.02);vec2 q=vec2(a*2.+l*.75+t*.16,l*.55+t*.13);vec2 q2=vec2(a*3.+l*1.1+t*.22,l*1.2+t*.2);
     vec2 dx=dFdx(u)*.6/(r+.05),dy=dFdy(u)*.6/(r+.05);float f=textureGrad(uNz,q,dx,dy).b,g=textureGrad(uNz,q2*.5,dx,dy).r;vec3 n=textureGrad(uWv,q2,dx,dy).xyz;float arm=.5+.5*sin((a*2.+l*1.05+t*.38)*6.28318+g*3.);
     float w=smoothstep(.28,.85,f*1.1+arm*.42-.1)*smoothstep(1.02,.5,r);vec3 b=c*(.35+.5*n.z+.3*arm);b=mix(b,uHor*.8,smoothstep(.62,.95,n.x)*.35);b=mix(b,vec3(.78,.88,.88)*max(uHor.g,.3),w*.75);b=mix(b,vec3(.004,.01,.014),smoothstep(.24,.02,r));b+=vec3(1.,.75,.4)*k*smoothstep(.42,0.,r);gl_FragColor=vec4(b,smoothstep(1.,.82,r+(g-.5)*.12));
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   }` });
  const o = isl.dyn(new T.CircleGeometry(r, 48, 0, 6.2832).rotateX(-Math.PI / 2), m, x, y, z), g = new T.RingGeometry(.01, r, 48, 14).rotateX(-Math.PI / 2); o.geometry = g; o.castShadow = o.receiveShadow = false; o.renderOrder = 3; onTick((dt, t) => { m.uniforms.t.value = t; }); return o;
}
/** Suspension bridge; breakAt stops the deck part way. */
export function bridge(isl, a, b, w = 2, { sag = 1.4, from = 0, to = 1, posts = [1, 1], m = M.wood } = {}) { for (const e of [a, b]) ways.push([e[0] + isl.ox, e[1], e[2] + isl.oz]);
  const A = new T.Vector3(...a), B = new T.Vector3(...b), l = A.distanceTo(B), n = Math.round(l / .42), d = B.clone().sub(A), ry = Math.atan2(-d.z, d.x), nx = -d.z / Math.hypot(d.x, d.z), nz = d.x / Math.hypot(d.x, d.z);
  const at = t => { const p = A.clone().lerp(B, t); p.y -= sag * 4 * t * (1 - t); return p; }; const list = [];
  for (let i = Math.ceil(from * n); i <= to * n; i++) { const p = at(i / n); isl.add(box(.34, .08, w, 0, 0, 0), m, p.x, p.y, p.z, ry + (noise(i, 3) - .5) * .06); list.push([p.x, p.z, p.y]); }
  for (const s of [-1, 1]) { const q = [], r = []; for (let i = 0; i <= 24; i++) { const t = lerp(from, to, i / 24), p = at(t), hh = 1.1 + 1.1 * Math.pow(Math.abs(t * 2 - 1), 3); q.push([p.x + nx * w / 2 * s, p.y + hh, p.z + nz * w / 2 * s]); r.push([p.x + nx * w / 2 * s, p.y, p.z + nz * w / 2 * s]); } isl.add(tube(q, .035, 5), M.dark); isl.add(tube(r, .035, 5), M.dark); for (let i = 1; i < 24; i++) isl.add(stick(q[i], r[i], .015, 4), M.dark); }
  [[a, posts[0]], [b, posts[1]]].forEach(([p, on]) => { if (on) for (const s of [-1, 1]) { const X = p[0] + nx * w / 2 * s, Z = p[2] + nz * w / 2 * s; isl.add(cyl(.17, 5, X, p[1], Z, 8, .11), m); isl.add(ball(.2, X, p[1] + 2.55, Z, 10), M.brass); } });
  { const k = Math.hypot(d.x, d.z), u = [d.x / k, d.z / k]; if (posts[0]) ends.push({ isl, p: a, u: [-u[0], -u[1]], w, m }); if (posts[1]) ends.push({ isl, p: b, u, w, m }); }
  if (to - from > .2 || from === 0) { const hw = w / 2 - .3, xs = list.map(q => q[0]), zs = list.map(q => q[1]); isl.floor((x, z) => { const t = ((x - a[0]) * d.x + (z - a[2]) * d.z) / (d.x * d.x + d.z * d.z); if (t < from || t > to) return null; const s = Math.abs((x - a[0]) * nx + (z - a[2]) * nz); return s < hw ? at(t).y + .04 : null; }, [Math.min(...xs) - w, Math.min(...zs) - w, Math.max(...xs) + w, Math.max(...zs) + w]); }
}
/** Wooden landings: they join each bridge end to the real shore. Call after all islands exist. */
const ends = [];
export function landings() {
  for (const { isl, p, u, w, m } of ends) {
    const X = p[0] + isl.ox, Z = p[2] + isl.oz; let L = 0, y = 0;
    for (let s = .3; s < 9; s += .1) { const f = floorAt(X + u[0] * s, Z + u[1] * s, p[1] + .4); if (f && f[0] > .75 && Math.abs(f[0] - p[1]) < s * .5 + .12) { L = s + .7; const g = floorAt(X + u[0] * L, Z + u[1] * L, p[1] + .5); y = (g || f)[0] + .03; break; } }
    if (!L) { console.warn('no shore for a bridge', X, Z); continue; }
    const ry = Math.atan2(-u[1], u[0]), n = Math.ceil((L + .1) / .4), tilt = Math.atan2(y - p[1], L);
    for (let i = 0; i < n; i++) { const t = (i + .5) / n; isl.add(box(L / n - .03, .08, w).rotateZ(tilt), m, p[0] + u[0] * L * t, lerp(p[1], y, t), p[2] + u[1] * L * t, ry + (noise(i, 7) - .5) * .05); }
    for (const s of [-1, 1]) { const o = [-u[1] * s * (w / 2 - .12), u[0] * s * (w / 2 - .12)]; isl.dyn(stick([p[0] + o[0], p[1] - .1, p[2] + o[1]], [p[0] + u[0] * L + o[0], y - .1, p[2] + u[1] * L + o[1]], .07, 6), m); }
    isl.ramp([p[0] - u[0] * .4, p[2] - u[1] * .4], p[1] + .04, [p[0] + u[0] * L, p[2] + u[1] * L], y + .02, w - .5); isl.bake();
  }
}
/** Tapered torch with a flame. */
export function torch(isl, x, y, z, ry = 0, opt = {}) { const g = isl.node(x, y, z, ry); isl.dyn(merge([stick([0, -.3, -.05], [0, .25, .3], .05, 9, .09), stick([0, -.24, -.62], [0, -.24, .02], .035, 8), stick([0, .06, -.62], [0, .06, .17], .028, 8), lathe([[0, .20], [.10, .22], [.135, .31], [.12, .33], [0, .30]], 14).translate(0, .02, .3), ball(.055, 0, -.32, -.06, 10), box(.2, .52, .06, 0, -.09, -.1)]), M.dark, 0, 0, 0, g); const c = Math.cos(ry), s = Math.sin(ry); return isl.lamp(x + s * .33, y + .48, z + c * .33, { flame: true, i: 11, r: 9, size: .11, ...opt }); }
export function brazier(isl, x, y, z, opt = {}) { isl.add(lathe([[.05, 0], [.5, 0], [.42, .15], [.22, .3], [.2, .7], [.62, 1.0], [.66, 1.08], [.5, 1.02], [0, .95]], 20), opt.m || M.dark, x, y, z); isl.block(x, z, .5, y - .5, y + 1.2); return isl.lamp(x, y + 1.35, z, { flame: true, size: .24, i: 18, r: 13, ...opt }); }
