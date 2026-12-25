// The land remembers: where rain runs, where hollows keep it, where stones fall, and where feet have worn the grass away.
// Everything is computed from the finished islands, so the marks always agree with the shapes, the doors and the machines.
import { T, clamp, lerp, smooth, noise, fbmN } from './core.js';
import { islands, walls, hots, doors, pads, ways } from './world.js';

/** Smallest first. */
class Heap { constructor() { this.a = []; } get n() { return this.a.length; } push(d, q) { const h = this.a; let i = h.length; h.push(0); while (i) { const p = (i - 1) >> 1; if (h[p][0] <= d) break; h[i] = h[p]; i = p; } h[i] = [d, q]; } pop() { const h = this.a, o = h[0], l = h.pop(); if (h.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= h.length) break; if (c + 1 < h.length && h[c + 1][0] < h[c][0]) c++; if (h[c][0] >= l[0]) break; h[i] = h[c]; i = c; } h[i] = l; } return o; } }
/** Water: the sea is filled first and the flood climbs inland, always at the lowest place. Backwards, that is the way of the rain: a branching net of streams without dead ends. Returns 0…1. */
function water({ H, nx, nz, res }) {
  const n = nx * nz, big = blur(blur(H.map(v => clamp(v, -.5, 2.2)), nx, nz, Math.round(5 / res)), nx, nz, Math.round(5 / res)), h = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i % nx) * res, z = (i / nx | 0) * res; h[i] = H[i] + big[i] * .8 + (fbmN(x * .13, 3, z * .13, 4) - .5) * 1.5; }
  const seen = new Uint8Array(n), to = new Int32Array(n).fill(-1), order = [], hp = new Heap(); for (let i = 0; i < n; i++) if (H[i] < .1) { seen[i] = 1; hp.push(-9 + H[i] * .01, i); }
  while (hp.n) { const [d, q] = hp.pop(), x = q % nx, z = q / nx | 0; if (H[q] >= .1) order.push(q); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const X = x + a, Z = z + b, k = Z * nx + X; if (X < 0 || Z < 0 || X >= nx || Z >= nz || seen[k]) continue; seen[k] = 1; to[k] = q; hp.push(Math.max(h[k] + (a && b ? .02 : 0), d + 1e-4), k); } }
  const A = new Float32Array(n).fill(res * res); for (let i = order.length - 1; i >= 0; i--) { const q = order[i]; if (to[q] >= 0) A[to[q]] += A[q]; }
  const f = new Float32Array(n); for (const q of order) { const s = smooth(2.4, 5.2, Math.log(A[q])); if (s < .02) continue; const r = Math.ceil((.25 + s * .9) / res) + 1, w = .3 + s * .95, x = q % nx, z = q / nx | 0; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const X = x + a, Z = z + b; if (X < 0 || Z < 0 || X >= nx || Z >= nz) continue; const e = Math.hypot(a, b) * res / w, k = Z * nx + X; f[k] = Math.max(f[k], (.35 + .65 * s) * Math.exp(-e * e)); } }
  return blur(f, nx, nz, 1);
}
/** Mean over a square of 2r+1 cells. */
function blur(f, nx, nz, r) { const pass = (g, a, b, sa, sb) => { const o = new Float32Array(g.length); for (let j = 0; j < b; j++) { let s = 0, c = 0; for (let i = 0; i < r; i++) { s += g[j * sb + Math.min(i, a - 1) * sa]; c++; } for (let i = 0; i < a; i++) { if (i + r < a) { s += g[j * sb + (i + r) * sa]; c++; } if (i - r - 1 >= 0) { s -= g[j * sb + (i - r - 1) * sa]; c--; } o[j * sb + i * sa] = s / c; } } return o; }; return pass(pass(f, nx, nz, 1, nx), nz, nx, nx, 1); }

/** Trails: the cheapest ways between the places that people use. A new way joins an old one where that is easier, so a branching net grows by itself. */
function trails(isl, { H, nx, nz, x0, z0, res }) {
  const n = nx * nz, bad = new Uint8Array(n), cost = new Float32Array(n);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = j * nx + i, a = H[q], sx = Math.abs(H[j * nx + Math.min(i + 1, nx - 1)] - H[j * nx + Math.max(i - 1, 0)]), sz = Math.abs(H[Math.min(j + 1, nz - 1) * nx + i] - H[Math.max(j - 1, 0) * nx + i]), s = Math.hypot(sx, sz) / (2 * res); if (a < .45 || s > .85) bad[q] = 1; cost[q] = 1 + (s * 4) ** 2 + 1.5 * noise(i * res * .22, 8, j * res * .22) + (a < 1.1 ? 3 : 0); }
  for (const w of walls) { const ax = w.ax - isl.ox - x0, az = w.az - isl.oz - z0, bx = w.bx - isl.ox - x0, bz = w.bz - isl.oz - z0, R = w.r + .45, i0 = Math.max(0, Math.floor((Math.min(ax, bx) - R) / res)), i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx) + R) / res)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - R) / res)), j1 = Math.min(nz - 1, Math.ceil((Math.max(az, bz) + R) / res)), ex = bx - ax, ez = bz - az, L = ex * ex + ez * ez || 1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = j * nx + i; if (bad[q] || H[q] + 1.6 < w.y0 || H[q] + .4 > w.y1) continue; const X = i * res - ax, Z = j * res - az, t = clamp((X * ex + Z * ez) / L); if (Math.hypot(X - ex * t, Z - ez * t) < R) bad[q] = 1; } }
  const goal = [], v = new T.Vector3(), add = (x, y, z) => { x -= isl.ox; z -= isl.oz; if (x < x0 || z < z0 || x > x0 + (nx - 1) * res || z > z0 + (nz - 1) * res) return; const g = isl.at(x, z); if (y < g - 1.2 || y > g + 3.4 || goal.some(q => Math.hypot(q[0] - x, q[1] - z) < 3.2)) return; let best = -1, bd = 5.5; const ci = Math.round((x - x0) / res), cj = Math.round((z - z0) / res), r = Math.ceil(5.5 / res); for (let j = Math.max(0, cj - r); j <= Math.min(nz - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(nx - 1, ci + r); i++) { const d = Math.hypot(i - ci, j - cj) * res; if (d < bd && !bad[j * nx + i]) { bd = d; best = j * nx + i; } } if (best >= 0) goal.push([x, z, best]); };
  for (const p of Object.values(pads)) if (p.isl === isl) add(p.x + isl.ox, p.y ?? 0, p.z + isl.oz); isl.group.updateMatrixWorld(true);
  for (const o of hots) { let q = o; while (q && q !== isl.group) q = q.parent; if (q) { o.getWorldPosition(v); add(v.x, v.y, v.z); } } for (const d of doors) add(d.x, d.y, d.z); for (const e of ways) add(e[0], e[1], e[2]);
  if (goal.length < 2) return null;
  const net = new Uint8Array(n), lines = [], D = new Float64Array(n), from = new Int32Array(n); net[goal[0][2]] = 1; const todo = goal.slice(1).map(g => g[2]);
  while (todo.length) { // grow from the whole net to the nearest place that is not joined yet
    D.fill(1e9); from.fill(-1); const hp = new Heap(); for (let q = 0; q < n; q++) if (net[q]) { D[q] = 0; hp.push(0, q); } let hit = -1;
    while (hp.n) { const [d, q] = hp.pop(); if (d > D[q]) continue; if (todo.includes(q)) { hit = q; break; } const x = q % nx, z = q / nx | 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const X = x + a, Z = z + b, k = Z * nx + X; if ((!a && !b) || X < 0 || Z < 0 || X >= nx || Z >= nz || bad[k]) continue; const e = d + Math.hypot(a, b) * cost[k]; if (e < D[k]) { D[k] = e; from[k] = q; hp.push(e, k); } } }
    if (hit < 0) { net[todo.shift()] = 1; continue; } todo.splice(todo.indexOf(hit), 1); let q = hit, L = []; while (q >= 0) { L.push([x0 + (q % nx) * res, z0 + (q / nx | 0) * res]); net[q] = 1; q = from[q]; }
    if (L.length > 2) { L = L.filter((_, i) => i % 3 === 0 || i === L.length - 1); for (let k = 0; k < 2; k++) L = L.flatMap((p, i) => i ? [[lerp(L[i - 1][0], p[0], .25), lerp(L[i - 1][1], p[1], .25)], [lerp(L[i - 1][0], p[0], .75), lerp(L[i - 1][1], p[1], .75)]] : [p]).concat([L[L.length - 1]]); lines.push(L); }
  }
  const f = new Float32Array(n), W = 1.25, R = 2.6; for (const L of lines) for (let k = 0; k + 1 < L.length; k++) { const [ax, az] = L[k], ex = L[k + 1][0] - ax, ez = L[k + 1][1] - az, l = ex * ex + ez * ez || 1; for (let j = Math.max(0, Math.floor((Math.min(az, az + ez) - R - z0) / res)); j <= Math.min(nz - 1, Math.ceil((Math.max(az, az + ez) + R - z0) / res)); j++) for (let i = Math.max(0, Math.floor((Math.min(ax, ax + ex) - R - x0) / res)); i <= Math.min(nx - 1, Math.ceil((Math.max(ax, ax + ex) + R - x0) / res)); i++) { const X = x0 + i * res - ax, Z = z0 + j * res - az, t = clamp((X * ex + Z * ez) / l), d = Math.hypot(X - ex * t, Z - ez * t); f[j * nx + i] = Math.max(f[j * nx + i], Math.exp(-(d / W) * (d / W))); } }
  isl.trailLines = lines; isl.goals = goal; isl.bad = bad; return f;
}
/** Marks for one island. Also gives isl.flowAt, trailAt and hollowAt (0…1 at a place) to whoever plants things. */
function mark(isl) {
  const L = isl.land, { H, nx, nz, x0, z0, res, o } = L, n = nx * nz, fl = water(L), m = blur(blur(H, nx, nz, Math.round(1.8 / res)), nx, nz, Math.round(1.8 / res)), tr = trails(isl, L) || new Float32Array(n), ho = new Float32Array(n), foot = new Float32Array(n), r = Math.round(2.4 / res), F = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) ho[i] = clamp((m[i] - H[i]) * 2.2, -1, 1);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let s = 0; for (let k = 0; k < 12; k++) { const a = k * .5236, d = k % 2 ? r : r * .5, X = clamp(Math.round(i + Math.cos(a) * d), 0, nx - 1), Z = clamp(Math.round(j + Math.sin(a) * d), 0, nz - 1); s = Math.max(s, (H[Z * nx + X] - H[j * nx + i]) / (d * res)); } foot[j * nx + i] = smooth(.55, 1.5, s); }
  const ft = blur(foot, nx, nz, 1); for (let i = 0; i < n; i++) F.set([fl[i], tr[i], ho[i], ft[i]], i * 4); o.geometry.setAttribute('aF', new T.BufferAttribute(F, 4));
  const get = f => (x, z) => { const u = clamp((x - x0) / res, 0, nx - 1.001), v = clamp((z - z0) / res, 0, nz - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, q = j * nx + i; return lerp(lerp(f[q], f[q + 1], a), lerp(f[q + nx], f[q + nx + 1], a), b); };
  isl.flowAt = get(fl); isl.trailAt = get(tr); isl.hollowAt = get(ho); isl.footAt = get(ft);
}
/** Height above the ground for each corner of the fixed parts: earth and damp gather there. */
function feet(isl) {
  const at = isl.ground || isl.at; if (!at) return; for (const o of isl.group.children) { if (!o.isMesh || o.isInstancedMesh || !o.userData.solid || o.name === 'land' || !o.material.userData.aged || o.geometry.attributes.aG) continue; const p = o.geometry.attributes.position, a = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const h = p.getY(i) - at(p.getX(i), p.getZ(i)); if (h > -1.6) { a[i * 2] = h; a[i * 2 + 1] = 1; } } o.geometry.setAttribute('aG', new T.BufferAttribute(a, 2)); }
}
/** Cliff skins are separate from the ground: earth and fallen stones gather at their feet, and streams wet them. */
function skins(isl) { for (const o of isl.group.children) { const g = o.geometry; if (o.name !== 'land' || g.attributes.aF) continue; const p = g.attributes.position, F = new Float32Array(p.count * 4), Y = isl.floorY ?? 2; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i); F[i * 4] = isl.flowAt(x, z) * .7; F[i * 4 + 3] = smooth(Y + 1.5, Y - .2, y); } g.setAttribute('aF', new T.BufferAttribute(F, 4)); } }
export function landscape() { for (const isl of Object.values(islands)) { if (isl.land) { mark(isl); skins(isl); } feet(isl); } }
