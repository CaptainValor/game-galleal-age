// Level of detail: far things get simpler, and things that would cover only a few points on the screen are left out.
// Layer 0 = the main picture (and its shadows), layer 1 = the reflection in the water.
import { T, scene } from './core.js';

const near = [], items = [], v = new T.Vector3(); let at = 0, count = -1, fov = 0;
/** Two versions of the same thing: `a` is shown closer than `d` metres, `b` farther away. `end`: nothing is shown past this distance. */
export function pair(isl, a, b, x, z, r, d, end = 1e9) { near.push({ isl, a, b, x, z, r, d, end, s: null }); }
function collect() {
  items.length = 0; scene.traverse(o => { if (o.userData.pre) return; if (!o.layers.isEnabled(1)) o.layers.enable(1); if (!o.isMesh || o.isInstancedMesh || !o.geometry || o.name === 'land') return; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); const s = o.geometry.boundingSphere; if (s.radius > 12) return; items.push([o, s, o.material.emissiveIntensity > .5 || o.renderOrder === 4 ? .3 : 1]); });
}
/** Call once in each frame, before drawing. A part of the list is checked each time; all of it when the view jumps or zooms. */
export function detail(camera, n) {
  if (n !== count) { count = n; collect(); fov = 0; }
  const k = Math.tan(camera.fov * Math.PI / 360) / .6, p = camera.position, all = Math.abs(fov - camera.fov) > 4 || detail.p?.distanceTo(p) > 4; if (all) fov = camera.fov; (detail.p ??= new T.Vector3()).copy(p);
  for (const q of near) { const d = Math.max(0, Math.hypot(q.x + q.isl.ox - p.x, q.z + q.isl.oz - p.z) - q.r) * k, s = d > q.end ? 2 : d > q.d * (q.s === 1 ? .92 : 1) ? 1 : 0; if (s !== q.s) { q.s = s; q.a.visible = s === 0; q.b.visible = s === 1; } }
  const m = all ? items.length : Math.ceil(items.length / 12);
  for (let i = 0; i < m; i++) { const [o, s, w] = items[at = (at + 1) % items.length]; const e = o.matrixWorld, r = s.radius * e.getMaxScaleOnAxis(), d = v.copy(s.center).applyMatrix4(e).distanceTo(p) * k * w, a = r / Math.max(d, .01); a > .0022 ? o.layers.enable(0) : o.layers.disable(0); a > .011 ? o.layers.enable(1) : o.layers.disable(1); }
}
