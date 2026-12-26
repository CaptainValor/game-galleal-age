// Level of detail: far things get simpler, and things that would cover only a few points on the screen are left out.
// Layer 0 = the main picture (and its shadows), layer 1 = the reflection in the water.
import { T, scene, LIGHT } from './core.js';

const near = [], items = [], v = new T.Vector3(); let at = 0, count = -1, fov = 0;
/** Two versions of the same thing: `a` is shown closer than `d` metres, `b` farther away. `end`: nothing is shown past this distance. */
export function pair(isl, a, b, x, z, r, d, end = 1e9) { if (LIGHT) { d *= .5; if (end < 1e8) end *= .7; } near.push({ isl, a, b, x, z, r, d, end, s: null }); }
/** Light picture: the big fixed parts of an island get a second, simpler shape for far away. Corners in the same half metre that look the same way become one corner. */
const thin = [];
export function simpler(isl, cell = .5) {
  const L = []; isl.group.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || !o.material.userData.aged) return; const g = o.geometry, p = g.attributes.position, N = g.attributes.normal, ix = g.index, n = ix ? ix.count : p.count; if (n < 4500 || !N) return;
    const seen = new Map(), to = new Uint32Array(p.count), out = [], P = p.array, Q = N.array;
    for (let i = 0; i < p.count; i++) { const a = i * 3, x = Q[a], y = Q[a + 1], z = Q[a + 2], X = Math.abs(x), Y = Math.abs(y), Z = Math.abs(z), s = Y >= X && Y >= Z ? (y > 0 ? 0 : 1) : X > Z ? (x > 0 ? 2 : 3) : z > 0 ? 4 : 5, k = (((Math.round(P[a] / cell) + 512) * 1024 + Math.round(P[a + 2] / cell) + 512) * 1024 + Math.round(P[a + 1] / cell) + 512) * 8 + s; let r = seen.get(k); if (r === undefined) seen.set(k, r = i); to[i] = r; }
    for (let i = 0; i + 2 < n; i += 3) { const a = to[ix ? ix.getX(i) : i], b = to[ix ? ix.getX(i + 1) : i + 1], c = to[ix ? ix.getX(i + 2) : i + 2]; if (a !== b && b !== c && c !== a) out.push(a, b, c); }
    if (out.length > n * .7) return; const f = new T.BufferGeometry(); for (const k in g.attributes) f.setAttribute(k, g.attributes[k]); f.setIndex(out); if (!g.boundingSphere) g.computeBoundingSphere(); f.boundingSphere = g.boundingSphere; L.push([o, g, f]);
  });
  thin.push({ isl, L, far: false });
}
function collect() {
  items.length = 0; scene.traverse(o => { if (o.userData.pre) return; if (!o.layers.isEnabled(1)) o.layers.enable(1); if (!o.isMesh || o.isInstancedMesh || !o.geometry || o.name === 'land') return; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); const s = o.geometry.boundingSphere; if (s.radius > 12) return; items.push([o, s, o.material.emissiveIntensity > .5 || o.renderOrder === 4 ? .3 : 1]); });
}
/** Call once in each frame, before drawing. A part of the list is checked each time; all of it when the view jumps or zooms. */
export function detail(camera, n) {
  if (n !== count) { count = n; collect(); fov = 0; }
  const k = Math.tan(camera.fov * Math.PI / 360) / .6, p = camera.position, all = Math.abs(fov - camera.fov) > 4 || detail.p?.distanceTo(p) > 4; if (all) fov = camera.fov; (detail.p ??= new T.Vector3()).copy(p);
  for (const q of near) { const d = Math.max(0, Math.hypot(q.x + q.isl.ox - p.x, q.z + q.isl.oz - p.z) - q.r) * k, s = d > q.end ? 2 : d > q.d * (q.s === 1 ? .92 : 1) ? 1 : 0; if (s !== q.s) { q.s = s; q.a.visible = s === 0; q.b.visible = s === 1; } }
  for (const t of thin) { const far = Math.max(0, Math.hypot(t.isl.ox - p.x, t.isl.oz - p.z) - 60) * k > (t.far ? 26 : 32); if (far !== t.far) { t.far = far; for (const [o, g, f] of t.L) o.geometry = far ? f : g; } }
  const m = all ? items.length : Math.ceil(items.length / 12);
  for (let i = 0; i < m; i++) { const [o, s, w] = items[at = (at + 1) % items.length]; const e = o.matrixWorld, r = s.radius * e.getMaxScaleOnAxis(), d = v.copy(s.center).applyMatrix4(e).distanceTo(p) * k * w, a = r / Math.max(d, .01) / detail.cut; a > .0022 ? o.layers.enable(0) : o.layers.disable(0); a > .011 ? o.layers.enable(1) : o.layers.disable(1); }
}
/** How much larger a thing must look before it is drawn. More than 1 only in the light picture. */
detail.cut = LIGHT ? 2 : 1;
