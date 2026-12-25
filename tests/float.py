"""Finds floating parts: groups of surfaces that touch nothing which is joined to the ground.
usage: python3 float.py PORT ISLAND [max lines]"""
import sys, os, json, numpy as np
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components as cc
port, isl = sys.argv[1:3]; top = int(sys.argv[3]) if len(sys.argv) > 3 else 60
meta = json.load(open(f'{OUT}/f_{port}_{isl}.json')); D = np.fromfile(f'{OUT}/f_{port}_{isl}.bin', np.float32).reshape(-1, 3)
STEP, VOX = .035, .045
tris, who, inst, o = [], [], [], 0
for i, m in enumerate(meta):
    a = D[o:o + m['n']]; o += m['n']
    if m.get('inst'): inst.append((i, a)); continue
    if m['mat'] == 'flame/shader': continue
    tris.append(a.reshape(-1, 3, 3)); who.append(np.full(len(a) // 3, i))
T = np.concatenate(tris).astype(np.float64); W = np.concatenate(who)
k = np.round(T.reshape(-1, 3) * 1000).astype(np.int64); key = (k[:, 0] + 2**20) * 2**42 + (k[:, 1] + 2**20) * 2**21 + (k[:, 2] + 2**20)
# weld inside one mesh
key = key ^ (np.repeat(W, 3).astype(np.int64) * 0x9E3779B97F4A7C1 % (2**62)); _, v = np.unique(key, return_inverse=True); v = v.reshape(-1, 3)
n = v.max() + 1; g = coo_matrix((np.ones(2 * len(v)), (np.r_[v[:, 0], v[:, 1]], np.r_[v[:, 1], v[:, 2]])), shape=(n, n)); _, lab = cc(g, directed=False); comp = lab[v[:, 0]]; nc = lab.max() + 1
area = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) / 2; ca = np.bincount(comp, area, nc)
lo = np.full((nc, 3), 1e9); hi = np.full((nc, 3), -1e9); np.minimum.at(lo, comp, T.min(1)); np.maximum.at(hi, comp, T.max(1)); cm = np.zeros(nc, int); cm[comp] = W
# sample all surfaces on a fine grid of cells
E = np.max(np.linalg.norm(T - np.roll(T, 1, 1), axis=2), axis=1); N = np.maximum(1, np.ceil(E / STEP)).astype(int); keep = area > 1e-9
KEY, CMP = [], []
def push(P, c):
    q = np.floor(P / VOX).astype(np.int64) + 2**20; kk = q[:, 0] * 2**42 + q[:, 1] * 2**21 + q[:, 2]; u = np.unique(np.c_[kk, c], axis=0) if len(kk) < 4e5 else None
    if u is None:
        o = np.lexsort((c, kk)); kk, c = kk[o], c[o]; f = np.r_[True, (kk[1:] != kk[:-1]) | (c[1:] != c[:-1])]; KEY.append(kk[f]); CMP.append(c[f])
    else: KEY.append(u[:, 0]); CMP.append(u[:, 1])
for m in np.unique(np.minimum(N[keep], 400)):
    s = np.where(keep & (np.minimum(N, 400) == m))[0]; i, j = np.meshgrid(np.arange(m + 1), np.arange(m + 1), indexing='ij'); f = (i + j) <= m; a, b = i[f] / m, j[f] / m; B = np.stack([1 - a - b, a, b], 1); ch = max(1, int(3e6 // len(B)))
    for q in range(0, len(s), ch): t = s[q:q + ch]; push(np.einsum('kb,tbc->tkc', B, T[t]).reshape(-1, 3), np.repeat(comp[t], len(B)))
K = np.concatenate(KEY); C = np.concatenate(CMP); o = np.lexsort((C, K)); K, C = K[o], C[o]; f = np.r_[True, (K[1:] != K[:-1]) | (C[1:] != C[:-1])]; K, C = K[f], C[f]
ea, eb = [C[:-1][K[1:] == K[:-1]]], [C[1:][K[1:] == K[:-1]]]; uk, first = np.unique(K, return_index=True)
for dx in (-1, 0, 1):
    for dy in (-1, 0, 1):
        for dz in (-1, 0, 1):
            d = dx * 2**42 + dy * 2**21 + dz
            if d <= 0: continue
            p = np.searchsorted(uk, uk + d); p[p == len(uk)] = 0; h = uk[p] == uk + d; ea.append(C[first[h]]); eb.append(C[first[p[h]]])
ea, eb = np.concatenate(ea), np.concatenate(eb); _, grp = cc(coo_matrix((np.ones(len(ea)), (ea, eb)), shape=(nc, nc)), directed=False)
root = grp[np.argmax(ca)]; sup = {root} | {grp[c] for c in range(nc) if meta[cm[c]]['name'] == 'land' or (meta[cm[c]].get('solid') and ca[c] > 60)}
L = []
for q in np.unique(grp):
    if q in sup: continue
    c = np.where(grp == q)[0]; A, B = lo[c].min(0), hi[c].max(0); L.append((ca[c].sum(), len(c), (A + B) / 2, B - A, sorted({(meta[cm[i]]['mat'] + ('*' if meta[cm[i]]['mov'] else '')) for i in c})))
L.sort(key=lambda q: -q[0]); print(f'{isl}: {nc} parts, {len(L)} floating groups (gap more than about 6 cm; * = moving part, can be correct)')
for a, k_, c, s, m in L[:top]: print(f'  area {a:7.2f} parts {k_:3d} centre {c[0]:7.2f},{c[1]:6.2f},{c[2]:7.2f} size {s[0]:.2f}x{s[1]:.2f}x{s[2]:.2f} {" ".join(m)}')
from scipy.spatial import cKDTree
P = np.stack([(uk >> 42) - 2**20, ((uk >> 21) & (2**21 - 1)) - 2**20, (uk & (2**21 - 1)) - 2**20], 1) * VOX; t = cKDTree(P)
for i, a in inst:
    d, _ = t.query(a); bad = d > .25
    if bad.any(): w = a[bad][:3].round(1).tolist(); print(f'  copies {meta[i]["name"] or meta[i]["mat"]}: {bad.sum()} of {len(a)} start more than 25 cm from a surface, worst {d.max():.2f} m, e.g. {w}')
