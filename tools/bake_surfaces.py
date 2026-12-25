"""Bakes the tileable surface pictures of the Galleal Age (second pass: fractal and process based).
usage: bake_surfaces.py OUTDIR name,name  -  writes NAME_a.webp (sRGB colour) and NAME_n.webp (normal x, normal y, roughness).
Everything is computed; no photographs. All noise, cells, strokes and flows wrap, so that the pictures tile."""
import sys, os, subprocess, time
import numpy as np
from PIL import Image, ImageDraw
from scipy import fft as sf
from scipy.ndimage import maximum_filter
F = np.float32

# picture size, mean colour, mean roughness, rms normal length, webp quality colour / normal (means measured on the first pictures)
TGT = dict(cliff=(2048, (.503, .421, .330), .892, 0.71, 62, 44), rock=(2048, (.454, .419, .381), .878, 0.73, 58, 40), masonry=(2048, (.456, .434, .364), .826, .37, 68, 52),
           grass=(1536, (.477, .497, .271), .864, 0.59, 46, 48), sand=(1024, (.515, .429, .311), .909, 0.41, 72, 74), stone=(1024, (.480, .428, .346), .801, 0.375, 78, 78),
           iron=(1024, (.470, .413, .372), .494, 0.14, 82, 85), brass=(1024, (.578, .438, .239), .300, 0.08, 72, 80), copper=(1024, (.449, .438, .368), .566, 0.128, 80, 83),
           dark=(1024, (.413, .408, .433), .418, 0.074, 72, 80), wood=(1024, (.509, .422, .323), .840, 0.425, 80, 82), bark=(1024, (.506, .416, .334), .867, 0.645, 78, 80),
           moss=(1024, (.475, .552, .227), .947, 0.69, 66, 66))
# wanted spread of the brightness
CON = dict(cliff=.115, rock=.11, masonry=.095, grass=.158, sand=.095, stone=.07, iron=.09, brass=.065, copper=.1, dark=.055, wood=.14, bark=.085, moss=.12)
N = 1024; X = Y = KX = KY = KR = None
def size(n):
    global N, X, Y, KX, KY, KR
    N = n; Y, X = np.mgrid[0:N, 0:N].astype(F); ky = (sf.fftfreq(N) * N).astype(F); kx = (sf.rfftfreq(N) * N).astype(F); KX, KY = np.meshgrid(kx, ky); KR = np.hypot(KX, KY); KR[0, 0] = 1

def R(seed): return np.random.default_rng(seed)
def std(h): return (h - h.mean()) / (h.std() + 1e-9)
def norm(h): h = h - h.min(); return h / (h.max() + 1e-9)
def sst(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def spec(seed, beta=2.0, lo=2, hi=400, ax=1.0, ay=1.0):
    """Periodic fractal noise, unit deviation. lo/hi in waves per tile; ax<1 stretches the features along x."""
    w = sf.rfft2(R(seed).standard_normal((N, N)).astype(F)); k = np.hypot(KX * ay, KY * ax); k[0, 0] = 1
    w *= k ** F(-beta / 2 - .5) * (k >= lo) * np.exp(-(k / F(hi)) ** 2); return std(sf.irfft2(w, s=(N, N))).astype(F)
def blur(h, s): return sf.irfft2(sf.rfft2(h) * np.exp(-2 * (np.pi * KR * F(s) / N) ** 2), s=(N, N)).astype(F)
def samp(h, x, y):
    x = x % N; y = y % N; i = x.astype(np.int32); j = y.astype(np.int32); u = x - i; v = y - j; i %= N; j %= N; a = (i + 1) % N; b = (j + 1) % N
    return (h[j, i] * (1 - u) + h[j, a] * u) * (1 - v) + (h[b, i] * (1 - u) + h[b, a] * u) * v
def warp(h, dx, dy): return samp(h, X + dx, Y + dy)
def ridged(seed, f0, octs, gain=.55, ax=1.0, ay=1.0, wx=None, wy=None):
    """Ridged multifractal: sharp crests, fine detail gathers on the crests. 0..1."""
    out = np.zeros((N, N), F); w = np.ones((N, N), F); a = 1.0; tot = 0.0
    for o in range(octs):
        f = f0 * 2 ** o; n = spec(seed + o * 7, 0.0, f * .7, f * 1.5, ax, ay)
        if wx is not None: n = warp(n, wx, wy)
        r = np.clip(1 - np.abs(n) / 2.0, 0, 1) ** 2; out += a * r * w; w = np.clip(r * 1.6, .15, 1); tot += a; a *= gain
    return out / tot
def lines(seed, f, width, ax=1.0, ay=1.0, wx=None, wy=None, beta=2.6):
    """Thin branching lines (zero crossings of bent noise). width in pixels, 1 on the line."""
    n = spec(seed, beta, f * .6, f * 5, ax, ay)
    if wx is not None: n = warp(n, wx, wy)
    gx = (np.roll(n, -1, 1) - np.roll(n, 1, 1)) * .5; gy = (np.roll(n, -1, 0) - np.roll(n, 1, 0)) * .5
    d = np.abs(n) / (np.hypot(gx, gy) + 1e-4); return 1 - sst(width * .4, width * 1.3, d)
def cells(seed, nx, ny=None, dx=0, dy=0, jit=1.0, wsz=0.0):
    """Periodic cells. Returns f1, f2 (in cell units), cell random numbers a,b,c and the offset from the site.
    wsz>0 gives the sites different weights, so that the cells are of unequal size."""
    ny = ny or nx; r = R(seed); px = (.5 + (r.random((ny, nx)) - .5) * jit).astype(F); py = (.5 + (r.random((ny, nx)) - .5) * jit).astype(F)
    A, B, C = (r.random((ny, nx)).astype(F) for _ in range(3)); W = (r.random((ny, nx)).astype(F) ** 2 * wsz).astype(F)
    u = ((X + dx) % N) * F(nx / N); v = ((Y + dy) % N) * F(ny / N); cu = np.floor(u).astype(np.int32); cv = np.floor(v).astype(np.int32); fu = u - cu; fv = v - cv
    f1 = np.full((N, N), 9, F); f2 = f1.copy(); a = np.zeros((N, N), F); b = a.copy(); c = a.copy(); ox = a.copy(); oy = a.copy()
    for j in (-1, 0, 1):
        for i in (-1, 0, 1):
            k = ((cv + j) % ny) * nx + (cu + i) % nx; qx = fu - i - px.ravel()[k]; qy = fv - j - py.ravel()[k]; d = np.sqrt(qx * qx + qy * qy) - W.ravel()[k]; m = d < f1
            f2 = np.where(m, f1, np.minimum(f2, d)); f1 = np.where(m, d, f1); a = np.where(m, A.ravel()[k], a); b = np.where(m, B.ravel()[k], b); c = np.where(m, C.ravel()[k], c); ox = np.where(m, qx, ox); oy = np.where(m, qy, oy)
    return f1, f2, a, b, c, ox, oy
def ao(h, k, radii=(.0025, .008, .028), w=(.5, .8, 1.0)):
    """Soft cavity light from the height field (metres); radii are shares of the tile."""
    o = np.zeros_like(h)
    for s, q in zip(radii, w): o += np.clip(blur(h, s * N) - h, 0, None) * q
    return 1 / (1 + o * k)
def mix(c, col, t): t = np.clip(t, 0, 1)[..., None]; return c * (1 - t) + np.asarray(col, F) * t
def fill(col): return np.ones((N, N, 3), F) * np.asarray(col, F)

def flow(seed, n, steps, h=None, steer=1.0, wander=.5, speed=2.0, fade=True, sy=None, sx=None):
    """Drops that run down the picture (+row) and turn towards the lower side of h. Returns a density 0..~1."""
    r = R(seed); x = (r.random(n) * N).astype(F) if sx is None else sx.astype(F).copy(); y = (r.random(n) * N).astype(F) if sy is None else sy.astype(F).copy(); n = len(x)
    gx = None
    if h is not None: s = blur(h, N / 340); gx = (np.roll(s, -1, 1) - np.roll(s, 1, 1)); gx /= np.abs(gx).std() + 1e-9
    out = np.zeros(N * N, np.float64); vx = np.zeros(n, F); w = (.35 + r.random(n) ** 2).astype(F); life = (steps * (.25 + .75 * r.random(n))).astype(F)
    for k in range(steps):
        i = x.astype(np.int32) % N; j = y.astype(np.int32) % N
        if gx is not None: vx = vx * .82 - gx[j, i] * F(.18 * steer)
        vx += (r.random(n).astype(F) - .5) * F(wander * .5); vx *= .93; np.clip(vx, -.9, .9, out=vx)
        x += vx * speed; y += speed; t = k / life; a = w * (np.clip(t * 6, 0, 1) * np.clip(1 - t, 0, 1) if fade else 1)
        u = x % N; v = y % N; i0 = u.astype(np.int32) % N; j0 = v.astype(np.int32) % N; du = u - np.floor(u); i1 = (i0 + 1) % N
        out += np.bincount(j0 * N + i0, weights=a * (1 - du), minlength=N * N) + np.bincount(j0 * N + i1, weights=a * du, minlength=N * N)
    d = out.reshape(N, N).astype(F); d = blur(d, 1.0); return d / (np.percentile(d, 98.5) + 1e-9)

def wrapdraw(d, pts, **kw):
    """Draw a polyline or polygon in every tile copy that it touches."""
    kind = kw.pop('kind', 'line'); xs = [p[0] for p in pts]; ys = [p[1] for p in pts]; pad = 8
    for ox in (-N, 0, N):
        if max(xs) + ox < -pad or min(xs) + ox > N + pad: continue
        for oy in (-N, 0, N):
            if max(ys) + oy < -pad or min(ys) + oy > N + pad: continue
            getattr(d, kind)([(p[0] + ox, p[1] + oy) for p in pts], **kw)
def layer(): im = Image.new('F', (N, N), 0); return im, ImageDraw.Draw(im)
def arr(im): return np.array(im, F)

def finish(out, name, col, h, rough, px_m, flat=.8, flat_s=.07):
    """h in metres, px_m = pixels in one metre."""
    n, mean, rmean, nrms, qa, qn = TGT[name]; col = np.clip(col, .004, 1).astype(F); h = h.astype(F)
    if flat: # take out slow changes of light and hue: the eye finds those again in the next repeat
        lum = col @ np.asarray((.3, .5, .2), F); low = blur(lum, N * flat_s); col *= ((lum.mean() / np.maximum(low, .02)) ** F(flat))[..., None]
        for k in range(3):
            q = col[..., k] - (col @ np.asarray((.3, .5, .2), F)); col[..., k] -= (blur(q, N * flat_s) - q.mean()) * F(flat * .6)
        h = h - blur(h, N * flat_s * 1.6) * F(min(1, flat))
    for it in range(3):
        lum = col @ np.asarray((.3, .5, .2), F); m_ = lum.mean(); g_ = min(1.15, CON[name] / (lum.std() + 1e-6)); col = np.clip(col * (np.maximum(m_ + (lum - m_) * F(g_), .01) / np.maximum(lum, .01))[..., None], 0, 1)
        col = np.clip(col * (np.asarray(mean, F) / col.mean((0, 1))), 0, 1)
    for it in range(3): col = np.clip(col * (np.asarray(mean, F) / col.mean((0, 1))), 0, 1)
    rough = np.clip(rough, 0, 1).astype(F)
    for it in range(4): rough = np.clip(rough + F(rmean) - rough.mean(), 0, 1)
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * F(px_m / 2); gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * F(px_m / 2)
    lo, hi = 1e-2, 40.0
    for it in range(14):
        m = (lo * hi) ** .5; s = (gx * gx + gy * gy) * F(m * m); v = float(np.sqrt((s / (1 + s)).mean()))
        lo, hi = (m, hi) if v < nrms else (lo, m)
    gx *= F(m); gy *= F(m); l = np.sqrt(gx * gx + gy * gy + 1)
    nm = np.dstack([-gx / l * .5 + .5, -gy / l * .5 + .5, rough])
    for suf, im, q in (('a', col, qa), ('n', nm, qn)):
        png = f'{out}/_{name}_{suf}.png'; Image.fromarray((im * 255 + .5).astype('uint8')).save(png, compress_level=1)
        subprocess.run(['cwebp', '-quiet', '-q', str(q), '-m', '5', '-sharp_yuv', png, '-o', f'{out}/{name}_{suf}.webp'], check=True); os.remove(png)

# ---------------------------------------------------------------- rock faces
def cliff(out): # tilted folded strata, faulted and jointed; 5 m tile, image y is height
    px = N / 5.0; r = R(3); TAU = F(2 * np.pi)
    wx = spec(2, 2.6, 2, 40); wy = spec(4, 2.6, 2, 40)
    # fault steps: upright-leaning breaks where the beds jump a little
    lean = spec(5, 2.4, 3, 30) * F(.018 * N) + (Y * 0); fx = (X + lean + spec(6, 1.8, 20, 200) * F(.004 * N)) % N
    nf = 6; cuts = np.sort(r.random(nf)) * N; seg = np.searchsorted(cuts, fx) % nf; off = ((r.random(nf) - .5) * .05 * N).astype(F)[seg]
    yy = (Y + off + F(N * .010) * np.sin(TAU * X / N + 1.3) + wy * F(.022 * N) + spec(7, 2.0, 10, 160) * F(.0055 * N)) % N
    th = np.exp(r.normal(0, .8, 17)); th = th / th.sum() * N; edge = np.concatenate([[0], np.cumsum(th)]).astype(F); nb = len(th)
    bed = np.clip(np.searchsorted(edge, yy, 'right') - 1, 0, nb - 1); top = edge[bed]; hgt = th.astype(F)[bed]; fr = (yy - top) / hgt; du = (yy - top) / F(px); dd = (top + hgt - yy) / F(px); hm = hgt / F(px)
    hard = r.random(nb).astype(F); hard[hgt.ravel()[:0].astype(int)] = 0; hard = np.clip(hard + (th > N / nb) * .15, 0, 1).astype(F)
    H = hard[bed]; tone = r.random(nb).astype(F)[bed]; hue = r.random(nb).astype(F)[bed]
    # blocks inside each bed: joints of the bed only, so that they do not line up
    bx = (X + wx * F(.006 * N) + (yy - top - hgt * .5) * (r.normal(0, .22, nb).astype(F)[bed])) % N
    blk = np.zeros((N, N), F); tlt = np.zeros((N, N), F); gap = np.full((N, N), 1e3, F); rnd2 = np.zeros((N, N), F)
    for k in range(nb):
        m = bed == k
        if not m.any(): continue
        n = int(np.clip(N / (th[k] * r.uniform(1.0, 3.2)), 4, 44)); c = np.sort((np.arange(n) + r.random(n) * .9) / n * N).astype(F); v = bx[m]; i = np.searchsorted(c, v); lo = np.where(i > 0, c[i - 1], c[-1] - N); hi = np.where(i < n, c[i % n], c[0] + N); ii = i % n
        dep = r.random(n).astype(F); dep = np.where(r.random(n) < .1, -.55, dep).astype(F); tx = r.normal(size=n).astype(F); blk[m] = dep[ii]; rnd2[m] = r.random(n).astype(F)[ii]
        gap[m] = np.minimum(v - lo, hi - v) / F(px); tlt[m] = tx[ii] * ((v - (lo + hi) * .5) / F(px))
    proud = .02 + .065 * H + .07 * blk
    lip = sst(0, .035, du) * .55 + .45 * sst(0, .11, du); under = sst(0, .012, dd) * .5 + .5 * sst(0, .06, dd)
    seen = sst(-.7, .9, spec(55, 2.2, 3, 30))   # a ledge shows in places only
    h = proud * (1 - (1 - lip * under) * (.2 + .8 * seen)) + tlt * .09 - (1 - sst(.0, .022, gap + spec(8, 1.6, 30, 300) * .004)) * .022
    lam = spec(9, 1.6, 20, 500, .05, 1); lam = warp(lam, 0, -(Y - yy)); h += np.tanh(lam * 1.6) * .0022 * (1 - H * .75)
    wxx = wx * F(.012 * N); wyy = wy * F(.012 * N)
    rg = ridged(20, 9, 6, .58, 1, 1.9, wxx, wyy); h += (rg - .45) * .10 * (.5 + .5 * norm(spec(21, 2.2, 2, 14)))
    # broken faces: two sizes of facets inside the blocks
    for sd, n, ny, amp in ((30, 13, 22, .036), (31, 41, 60, .012)):
        f1, f2, a, b, c, ox, oy = cells(sd, n, ny, wx * F(N / n * .5), wy * F(N / ny * .5), 1, .25)
        h += amp * (np.clip((a - .5) + (b - .5) * ox * 2.2 + (c - .5) * oy * 2.2, -1, 1))
        h -= amp * .25 * (1 - sst(.0, .06, f2 - f1)) * sst(.2, 1.2, spec(sd + 40, 2, 6, 60))
    f1, f2, a, b, c, ox, oy = cells(56, 6, 8, wx * F(N * .035), wy * F(N * .035), 1, .6)
    h += .09 * np.clip((a - .5) * .7 + (b - .5) * ox * 1.8 + (c - .5) * oy * 1.8, -.9, .9)
    h += (ridged(57, 5, 4, .5, 1.4, 1, wxx * 2, wyy * 2) - .45) * .07
    cr = lines(33, 14, 1.5, 1, .25, wxx * .4, wyy * .4, 3.6) * sst(.2, 1.2, spec(34, 2, 8, 60)); cr2 = lines(35, 36, 1.0, 1, .4, wxx * .2, wyy * .2, 3.6) * sst(.8, 1.7, spec(36, 2, 10, 90))
    h -= cr * .010 + cr2 * .002
    grain = spec(37, .4, 150, 1000); h += spec(38, 1.2, 90, 420) * .0018 + grain * .0004
    fl = flow(40, 26000, 260, h, 1.6, .6, 2.6); h -= np.clip(fl, 0, 1) * .006
    o = ao(h, 7.0); led = np.clip(blur(h, N / 160) - np.roll(blur(h, N / 160), int(.03 * px), 0), 0, None)
    pal = np.array([(.60, .47, .33), (.52, .41, .32), (.63, .53, .39), (.45, .38, .33), (.57, .43, .31), (.54, .50, .45), (.68, .60, .47)], F)
    c = pal[(np.minimum(hue * 7, 6.99)).astype(int)] * (.93 + .14 * tone[..., None]); c = c * .6 + np.asarray((.55, .45, .35), F) * .4
    c = mix(c, (.40, .34, .31), sst(-.2, 1.6, spec(41, 2.0, 7, 90)) * .55); c = mix(c, (.62, .45, .29), sst(.9, 2.4, spec(42, 1.9, 12, 180, 1, 1.6)) * .5)
    c = mix(c, (.72, .66, .55), sst(.9, 2.2, spec(43, 1.6, 20, 260, .3, 1)) * .45); c = mix(c, (.36, .33, .36), sst(1.0, 2.4, spec(44, 1.8, 12, 120)) * .5)
    c *= (1 + .11 * np.clip(warp(lam, wx * 3, wy * 3), -2, 2) * (1.1 - H) * .6 + .06 * np.clip(spec(45, .9, 60, 700), -2.5, 2.5))[..., None]
    c *= (.8 + .4 * rnd2)[..., None]
    c = mix(c, (.33, .28, .25), sst(.6, 1.9, warp(spec(54, 2.0, 4, 40), wx * 30, wy * 30)) * .4)
    sp = spec(46, .3, 250, 900); c = mix(c, (.80, .74, .62), sst(1.7, 2.6, sp) * .6); c = mix(c, (.18, .15, .13), sst(1.7, 2.6, -sp) * .55)
    c = mix(c, (.17, .13, .11), np.clip(cr * .5 + cr2 * .15, 0, 1)); c = mix(c, (.20, .16, .13), np.clip(fl - .25, 0, 1) * .45 * sst(-.6, .8, spec(47, 2, 6, 40)))
    pale = flow(48, 7000, 200, h, 1.2, .4, 2.4); c = mix(c, (.76, .71, .60), np.clip(pale - .3, 0, 1) * .35)
    c = mix(c, (.20, .15, .11), sst(0, .012, led) * .15)
    # lichen: small rosettes that gather in groups
    g = sst(.5, 1.7, spec(50, 1.6, 6, 60))
    for sd, n, col in ((51, 90, (.66, .68, .55)), (52, 130, (.73, .62, .30)), (53, 70, (.36, .40, .24))):
        f1, f2, a, b, c2, ox, oy = cells(sd, n, n, wx * 9, wy * 9, 1, .0); li = sst(.06, -.04, f1 + spec(sd + 3, 1.0, 150, 700) * .13 - .15 - .3 * a) * (b < g * (.75 if sd < 53 else .9)); c = mix(c, col, li * (.55 + .25 * c2)); h += li * .0012
    c *= (o ** .85)[..., None]
    finish(out, 'cliff', c, h, .87 + .07 * np.clip(grain, -1.5, 1.5) - .12 * np.clip(fl, 0, 1) + .05 * (1 - o), px, flat=.75, flat_s=.09)

def rock(out): # broken grey rock, 3.4 m tile: unequal fractured faces, fine cracks
    px = N / 3.4
    wx = spec(201, 2.5, 3, 80); wy = spec(202, 2.5, 3, 80); W = F(.011 * N)
    h = (ridged(203, 4, 7, .52, 1, 1.35, wx * W, wy * W) - .45) * .075 + spec(204, 2.6, 4, 40) * .012
    # fracture faces at three sizes; sites of unequal weight, the lattice bent and sheared
    edges = np.zeros((N, N), F)
    for sd, nx, ny, amp, bend in ((210, 5, 7, .125, .24), (220, 13, 17, .052, .2), (230, 37, 43, .013, .22)):
        f1, f2, a, b, c, ox, oy = cells(sd, nx, ny, wx * F(N / nx * bend) + Y * F(nx and N / nx / N * 0), wy * F(N / ny * bend), 1, .75)
        face = (a - .5) * .7 + (b - .5) * ox * 1.7 + (c - .5) * oy * 1.7; sel = sst(-.3, .9, spec(sd + 1, 2.2, 3, 30))
        h += amp * np.clip(face, -.9, .9) * (.35 + .65 * sel)
        e = (1 - sst(.0, .035, f2 - f1)) * sst(.1, 1.0, spec(sd + 2, 2.0, 5, 70)); h -= e * amp * .25; edges = np.maximum(edges, e * (.9 if sd < 230 else .5))
    # cracks that branch and stop, at three widths
    c1 = lines(240, 6, 2.0, 1, 1.5, wx * W * .5, wy * W * .5, 3.6) * sst(.3, 1.3, spec(241, 2, 4, 40)); c2 = lines(242, 16, 1.3, 1.4, 1, wx * W * .25, wy * W * .25, 3.6) * sst(.8, 1.7, spec(243, 2, 8, 80)); c3 = lines(244, 55, 1.0, 1, 1, None, None, 3.4) * sst(1.0, 2.0, spec(245, 2, 12, 100))
    h -= c1 * .013 + c2 * .005 + c3 * .001
    grain = spec(246, .4, 180, 1000); h += spec(247, 1.3, 60, 400) * .0024 + grain * .0004
    f1, f2, a, b, c, ox, oy = cells(248, 150, 150, wx * 6, wy * 6); pit = sst(.28, .08, f1 + spec(249, 1, 200, 800) * .06) * (a > .82); h -= pit * .0035
    fl = flow(250, 16000, 230, h, 2.2, .8, 2.4)
    o = ao(h, 8.0)
    col = fill((.46, .43, .39)); col = mix(col, (.34, .32, .31), sst(-.6, 1.4, spec(260, 2.0, 5, 90))); col = mix(col, (.55, .50, .42), sst(.2, 1.8, spec(261, 1.8, 7, 120)))
    col = mix(col, (.53, .40, .28), sst(.8, 2.2, spec(262, 1.9, 6, 140)) * .7); col = mix(col, (.37, .40, .42), sst(.7, 2.2, spec(263, 1.7, 14, 200)) * .6); col = mix(col, (.50, .38, .38), sst(1.2, 2.6, spec(264, 1.7, 14, 200)) * .5)
    sp = spec(265, .25, 220, 900); col = mix(col, (.78, .76, .70), sst(1.4, 2.4, sp) * .7); col = mix(col, (.15, .14, .14), sst(1.4, 2.4, -sp) * .65); col = mix(col, (.60, .46, .36), sst(1.5, 2.5, spec(266, .3, 130, 600)) * .6)
    col *= (1 + .08 * np.clip(spec(267, .9, 40, 500), -2.5, 2.5))[..., None]
    vein = lines(268, 5, 2.6, 1, 2.2, wx * W * 1.3, wy * W * 1.3) * sst(.5, 1.5, spec(269, 2, 4, 30)); col = mix(col, (.74, .72, .66), vein * .6 * norm(spec(270, 1, 60, 500)))
    col = mix(col, (.14, .13, .12), np.clip(c1 * .4 + c2 * .25 + c3 * .1 + edges * .42 + pit * .45, 0, .85))
    col = mix(col, (.22, .19, .15), np.clip(fl - .3, 0, 1) * .4 * sst(-.4, 1, spec(271, 2, 5, 40)))
    col = mix(col, (.60, .53, .43), sst(.002, .012, h - blur(h, N / 90)) * .28)
    g = sst(.4, 1.7, spec(272, 1.6, 6, 70))
    for sd, n, cc in ((273, 80, (.64, .66, .56)), (274, 140, (.72, .60, .28)), (275, 60, (.38, .42, .26))):
        f1, f2, a, b, c, ox, oy = cells(sd, n, n, wx * 10, wy * 10); li = sst(.06, -.05, f1 + spec(sd + 9, 1.0, 150, 700) * .13 - .13 - .3 * a) * (b < g * .7); col = mix(col, cc, li * (.5 + .3 * c)); h += li * .001
    col *= (o ** .85)[..., None]
    finish(out, 'rock', col, h, .84 + .08 * np.clip(grain, -1.5, 1.5) + .1 * (1 - o) - .08 * (vein > .3), px, flat=.65, flat_s=.1)

# ---------------------------------------------------------------- built stone
def masonry(out): # courses of unequal height and length, chipped, tooled, with thin joints; used at 3.4 m
    px = N / 3.4; r = R(61)
    heights = np.array((.50, .37, .44, .33, .53, .40, .46, .37)); heights = heights / heights.sum() * N; rows = np.concatenate([[0], np.cumsum(heights)]).astype(F)
    wx = spec(62, 2.4, 6, 90); wy = spec(63, 2.4, 6, 90); xx = (X + wx * F(.006 * px)) % N; yy = (Y + wy * F(.006 * px) + spec(60, 2.4, 3, 20) * F(.008 * px)) % N
    ID = np.zeros((N, N), np.int32); U0 = np.zeros((N, N), F); U1 = U0.copy(); V0 = U0.copy(); V1 = U0.copy(); blocks = []
    prev = []
    for j in range(len(heights)):
        a, b = rows[j], rows[j + 1]
        for attempt in range(60):
            L = []
            while sum(L) < 3.4 - .3: L.append(r.uniform(.38, .74))
            L = np.array(L) / sum(L) * N; cut = (np.cumsum(L) + r.random() * N) % N
            if not prev or min(min(abs(p - q), N - abs(p - q)) for p in cut for q in prev) > .09 * px: break
        cut = np.sort(cut).astype(F); prev = list(cut); n = len(cut); m = (yy >= a) & (yy < b); v = xx[m]; i = np.searchsorted(cut, v); lo = np.where(i > 0, cut[i - 1], cut[-1] - N); hi = np.where(i < n, cut[i % n], cut[0] + N)
        base = len(blocks); ID[m] = base + i % n; U0[m] = (v - lo); U1[m] = (hi - v); V0[m] = yy[m] - a; V1[m] = b - yy[m]
        blocks += [None] * n
    nb = len(blocks); rep = set(r.choice(nb, 6, replace=False).tolist()); rv = r.random((nb, 8)).astype(F)
    A = lambda k: rv[:, k][ID]
    isrep = np.isin(ID, list(rep)).astype(F)
    U0, U1, V0, V1 = (q / F(px) for q in (U0, U1, V0, V1))
    # distance to the block edge with rounded, broken corners
    chip = spec(64, 2.0, 25, 400); chip2 = spec(65, 2.2, 8, 80)
    d = np.minimum(np.minimum(U0, U1), np.minimum(V0, V1)); du = np.minimum(U0, U1); dv = np.minimum(V0, V1)
    cid = (U0 > U1).astype(int) + 2 * (V0 > V1).astype(int); rc = R(66).random((nb, 4)).astype(F) ** 2
    rad = (.012 + .075 * rc[ID, cid]) * (1 - .8 * isrep)
    corner = rad - np.hypot(np.clip(rad - du, 0, None), np.clip(rad - dv, 0, None)); d = np.minimum(d, np.where((du < rad) & (dv < rad), corner, d))
    d = d + chip * .0028 * (1 - .7 * isrep) + np.minimum(chip2, 0) * .006 * (1 - isrep)
    jw = .0052 + .0025 * norm(spec(67, 2, 5, 40)); face = sst(jw, jw + .006, d); bev = sst(jw, jw + .022 + .022 * A(0), d)
    # face shape: tilt, bulge and pitched roughness that differs from block to block
    cu = (U0 - U1) * .5; cv = (V0 - V1) * .5
    rg = ridged(68, 9, 5, .55, 1, 1.3, wx * 14, wy * 14); quarry = (rg - .45) * (.004 + .022 * A(1) ** 2) * (1 - isrep)
    for sd, n, amp in ((69, 14, .009), (70, 33, .004)):
        f1, f2, a, b, c, ox, oy = cells(sd, n, n, wx * 20, wy * 20, 1, .4); quarry += amp * np.clip((a - .5) + (b - .5) * ox * 2 + (c - .5) * oy * 2, -1, 1) * A(2) * (1 - isrep)
    # tool marks: each block has its own chisel direction and spacing
    ang = (A(3) - .5) * 1.7 + .7 * np.where(A(4) < .5, -1, 1); sp = (.014 + .016 * A(5))
    t = (cu * np.cos(ang) + cv * np.sin(ang) + wx * .0022) / sp; along = (-cu * np.sin(ang) + cv * np.cos(ang))
    groove = (1 - np.abs((t % 1) - .5) * 2) ** 3; brk = sst(-.4, .7, warp(spec(71, 1.6, 30, 260), ang * 90, sp * 3000))
    tool = groove * brk * (.0030 + .0015 * isrep) * sst(-1, .4, spec(72, 2, 7, 60)) * (A(6) > .18)
    punch = sst(.30, .08, cells(73, 120, 120, wx * 5, wy * 5)[0]) * (A(6) <= .18) * .004
    margin = (1 - sst(.028, .036, d)) * (A(7) > .45)   # smooth drafted margin round some blocks
    grain = spec(74, .5, 160, 1000)
    h = face * .012 + bev * .010 * (1 - .6 * isrep) + (A(0) - .5) * .008 + cu * (A(2) - .5) * .02 + cv * (A(4) - .5) * .02 + (quarry - tool - punch) * face * (1 - .7 * margin) + spec(75, 1.3, 60, 400) * .0011 + grain * .0004
    cr = lines(76, 7, 1.3, 1.6, 1, wx * 8, wy * 8, 3.8) * sst(1.4, 2.2, spec(77, 2, 4, 30)) * face; h -= cr * .006
    f1, f2, a, b, c, ox, oy = cells(78, 90, 90, wx * 8, wy * 8); pit = sst(.3, .06, f1 + spec(79, 1, 200, 700) * .07) * (a > .86) * face; h -= pit * .004
    h = h * 1.0 + (1 - face) * spec(80, 1, 80, 500) * .0022
    fl = flow(81, 9000, 230, h, 1.0, .35, 2.2)
    o = ao(h, 16.0)
    pal = np.array([(.60, .55, .46), (.55, .52, .45), (.64, .57, .45), (.50, .49, .46), (.58, .50, .41), (.62, .59, .52)], F)
    c = pal[(np.minimum(A(2) * 6, 5.99)).astype(int)] * (.77 + .44 * A(5))[..., None]
    c = mix(c, (.34, .33, .29), sst(.5, 1.8, warp(spec(98, 2.0, 4, 50, 1.6, 1), wx * 30, wy * 30)) * .45)
    c = mix(c, (.67, .55, .42), isrep * .65)
    c = mix(c, (.45, .42, .37), sst(-.3, 1.5, warp(spec(82, 2.0, 6, 90), A(1) * N, A(3) * N)) * .5)
    c = mix(c, (.60, .46, .32), sst(.8, 2.1, warp(spec(83, 1.9, 8, 140, 1, 1.7), A(4) * N, A(0) * N)) * .5)
    c = mix(c, (.42, .45, .46), sst(1.0, 2.3, spec(84, 1.8, 12, 160)) * .4)
    bedl = warp(spec(85, 1.8, 10, 400, .12, 1), A(6) * N, A(7) * N + (U0 - U1) * (A(1) - .5) * 260); c *= (1 + .07 * np.clip(bedl, -2, 2) * (A(3) > .4))[..., None]
    sps = spec(86, .25, 230, 900); c = mix(c, (.80, .77, .68), sst(1.6, 2.5, sps) * .55); c = mix(c, (.22, .20, .17), sst(1.6, 2.5, -sps) * .5)
    c *= (1 + .07 * np.clip(spec(87, .9, 50, 500), -2.5, 2.5))[..., None]
    c = mix(c, (.72, .68, .57), np.clip(tool / .0035, 0, 1) * .2); c = mix(c, (.34, .30, .24), np.clip(cr * .6 + pit * .55, 0, 1))
    worn = (1 - sst(jw + .004, jw + .016, d)) * face; c = mix(c, (.72, .68, .58), worn * sst(-.2, 1.2, spec(88, 1.6, 30, 260)) * .5)
    # mortar and dirt in the joints; repaired blocks have new pale mortar
    mort = mix(fill((.38, .33, .26)), (.50, .46, .38), sst(-.5, 1.2, spec(89, 1.4, 20, 300))); mort = mix(mort, (.30, .26, .20), sst(.2, 1.4, spec(90, 2, 6, 60))); mort *= (1 + .16 * np.clip(grain, -2, 2))[..., None]
    mort = mix(mort, (.68, .64, .55), isrep * .8)
    c = c * face[..., None] + mort * (1 - face[..., None])
    # damp streaks that start at the joints, and a little moss on the upper edge of the joints
    damp = np.clip(fl - .25, 0, 1) * sst(-.3, 1.1, spec(91, 2, 4, 30)); c = mix(c, (.26, .25, .19), damp * .55)
    drip = (1 - sst(0, .05 + .06 * A(1), V0)) * sst(.1, 1.3, spec(92, 1.8, 10, 120, 3, 1)); c = mix(c, (.33, .28, .20), drip * .4)
    mo = sst(.4, 1.4, spec(93, 1.8, 4, 90) + spec(94, 1.0, 100, 600) * .45) * sst(.06, .0, d + spec(99, 1.2, 60, 400) * .014); c = mix(c, (.33, .39, .17), mo * .75); h += mo * .004
    g = sst(.7, 1.9, spec(95, 1.6, 6, 60))
    for sd, n, cc in ((96, 90, (.68, .69, .58)), (97, 140, (.70, .60, .30))):
        f1, f2, a, b, c2, ox, oy = cells(sd, n, n, wx * 10, wy * 10); li = sst(.06, -.05, f1 + spec(sd + 9, 1.0, 150, 700) * .13 - .12 - .3 * a) * (b < g * .65); c = mix(c, cc, li * (.45 + .3 * c2))
    c *= (o ** .8)[..., None]
    finish(out, 'masonry', c, h, .81 + .07 * np.clip(grain, -1.5, 1.5) + .1 * mo + .08 * (1 - face) - .06 * A(7), px, flat=.3, flat_s=.13)

def stone(out): # dressed slab stone with fossils, veins and pits; 2 m tile
    px = N / 2.0; r = R(51); wx = spec(52, 2.4, 5, 80); wy = spec(53, 2.4, 5, 80)
    h = spec(54, 2.2, 4, 60) * .0016 + spec(55, 1.4, 50, 420) * .0007 + spec(56, .5, 150, 500) * .0003
    # bush-hammered face: many small blunt marks
    f1, f2, a, b, c, ox, oy = cells(57, 90, 90, wx * 4, wy * 4, 1, .2); h += (sst(.1, .7, f1) - .6) * .0011 * (.4 + .6 * norm(spec(58, 2, 4, 30)))
    f1, f2, a, b, c, ox, oy = cells(59, 46, 46, wx * 10, wy * 10, 1, .1); pit = sst(.26, .04, f1 + spec(60, 1.2, 100, 500) * .1 + (1 - b) * .12) * (a > .8); h -= pit * .006
    # chisel strokes in patches of different direction
    for k, (ax, ay) in enumerate(((1, .2), (.2, 1), (.5, .25))):
        st = np.exp(-np.abs(warp(spec(62 + k, 1.6, 12, 260, ax, ay), wx * 8, wy * 8)) * 6) * sst(.5, 1.4, spec(66 + k, 2.2, 4, 24)); h -= st * .0015
    im, d = layer(); ip, dp = layer()  # fossils: spiral shells, ribbed fans, stem rings
    cellsz = N / 9
    for gy in range(9):
        for gx in range(9):
            if r.random() > .3: continue
            x = (gx + r.random()) * cellsz; y = (gy + r.random()) * cellsz; kind = (0, 1, 3)[r.integers(0, 3)]; s = px * (.012 + .026 * r.random() ** 2); a0 = r.random() * 6.283; hand = r.choice((-1, 1)); v = float(.45 + .55 * r.random())
            if kind == 0: # coil
                t = np.linspace(0, 2.6 * 6.283, 90); rr = s * np.exp((t - t[-1]) * .16); P = [(x + q * np.cos(hand * u + a0), y + q * np.sin(hand * u + a0)) for u, q in zip(t, rr)]
                wrapdraw(d, P, fill=v, width=2)
                for k in range(30, 90, 4): u = t[k]; q0 = rr[k]; q1 = rr[k] * .45; wrapdraw(d, [(x + q * np.cos(hand * u + a0), y + q * np.sin(hand * u + a0)) for q in (q0, q1)], fill=v * .8, width=1)
            elif kind == 1: # fan shell
                for k in range(11): u = a0 + (k - 5) * .19; wrapdraw(d, [(x, y), (x + np.cos(u) * s, y + np.sin(u) * s)], fill=v * .8, width=2)
                wrapdraw(d, [(x + np.cos(a0 + u) * s, y + np.sin(a0 + u) * s) for u in np.linspace(-1, 1, 14)], fill=v, width=3)
            elif kind == 2: # stem rings
                q = s * .38
                for m in range(r.integers(1, 6)):
                    cx = x + np.cos(a0) * q * 1.7 * m; cy = y + np.sin(a0) * q * 1.7 * m; ring = [(cx + np.cos(u) * q, cy + np.sin(u) * q) for u in np.linspace(0, 6.3, 14)]; wrapdraw(d, ring, fill=v, width=2); wrapdraw(dp, [(cx - 1, cy), (cx + 1, cy)], fill=1.0, width=3)
            else: # broken shell arcs
                for m in range(3): wrapdraw(d, [(x + m * 4 + np.cos(a0 + u) * s, y + m * 5 + np.sin(a0 + u) * s * .6) for u in np.linspace(-.9, .9, 10)], fill=v * (1 - m * .2), width=2)
    fos = np.clip(blur(maximum_filter(arr(im), 3, mode='wrap'), .9) * 1.25, 0, 1); fos *= .55 + .45 * sst(-1.2, .6, spec(68, 1.8, 6, 60)); h += fos * .0028 - arr(ip) * .003
    cr = lines(70, 4, 1.2, 1, 2, wx * 50, wy * 50) * sst(.9, 1.8, spec(71, 2, 4, 30)); h -= cr * .002
    o = ao(h, 70.0)
    col = fill((.63, .56, .45)); col = mix(col, (.58, .51, .41), sst(-1, 1.3, spec(72, 2.0, 6, 80))); col = mix(col, (.72, .66, .54), sst(.1, 1.8, spec(73, 1.8, 8, 160))); col = mix(col, (.59, .55, .48), sst(.8, 2.2, spec(74, 1.9, 7, 90)))
    col = mix(col, (.62, .45, .30), sst(1.0, 2.3, spec(75, 1.7, 9, 200)) * .55)
    bed = warp(spec(76, 2.0, 6, 300, .1, 1), wx * 16, wy * 16); col *= (1 + .045 * np.clip(bed, -2, 2))[..., None]
    sp = spec(77, .25, 130, 480); col = mix(col, (.84, .79, .66), sst(1.3, 2.4, sp) * .6); col = mix(col, (.28, .23, .18), sst(1.4, 2.4, -sp) * .55)
    col = mix(col, (.86, .81, .68), np.clip(fos * 1.3, 0, 1) * .28); col = mix(col, (.40, .32, .23), np.clip(blur(fos, 3) * 2 - fos * 2, 0, 1) * .25); col = mix(col, (.34, .28, .21), arr(ip) * .5)
    v1 = lines(78, 5, 2.0, 1.8, 1, wx * 60, wy * 60) * sst(.1, 1.2, spec(79, 2, 4, 30)); v2 = lines(80, 14, 1.1, 1, 1.6, wx * 30, wy * 30) * sst(.6, 1.6, spec(81, 2, 7, 50))
    col = mix(col, (.82, .78, .66), v1 * .55); col = mix(col, (.56, .38, .26), v2 * .4)
    col = mix(col, (.42, .36, .27), np.clip(pit * .3 + cr * .4, 0, 1)); col = mix(col, (.50, .50, .36), sst(1.3, 2.3, spec(82, 1.4, 10, 260)) * .45)
    col *= (1 + .045 * np.clip(spec(83, .8, 60, 420), -2.5, 2.5))[..., None] * o[..., None]
    finish(out, 'stone', col, h, .79 + .06 * np.clip(spec(84, 1, 60, 400), -2, 2) + .1 * pit - .08 * np.clip(v1 + fos, 0, 1), px, flat=.85, flat_s=.08)

# ---------------------------------------------------------------- ground
def stamp(h, col, mask, cx, cy, rad, height, colour, rough_shape=0.0, sq=1.0, ang=0.0, noise=None, kind='dome'):
    """Put one small rounded body (pebble, grain, leaf cushion) into the height and colour."""
    R0 = int(rad * 1.4) + 2; ix = int(cx); iy = int(cy); yy, xx = np.mgrid[-R0:R0 + 1, -R0:R0 + 1].astype(F); xx -= F(cx - ix); yy -= F(cy - iy)
    ca, sa = np.cos(ang), np.sin(ang); u = (xx * ca + yy * sa) / rad; v = (-xx * sa + yy * ca) / (rad * sq); J = (np.arange(-R0, R0 + 1) + iy) % N; I = (np.arange(-R0, R0 + 1) + ix) % N; G = np.ix_(J, I)
    q = np.sqrt(u * u + v * v)
    if noise is not None: q = q + noise[G] * F(rough_shape)
    a = np.clip((1 - q) * rad / 1.2, 0, 1); z = F(height) * np.sqrt(np.clip(1 - q * q, 0, 1)); base = h[G]; new = base * (1 - a) + (mask + z) * a; top = a > 0
    h[G] = np.where(top, np.maximum(base, new), base); a = a * (new >= base)
    col[G] = col[G] * (1 - a[..., None]) + np.asarray(colour, F) * ((.82 + .3 * np.clip(1 - q, 0, 1))[..., None] if kind == 'dome' else 1) * a[..., None]

def sand(out): # 2.4 m tile: crossing ripples, grains, shell pieces, pebbles
    px = N / 2.4; r = R(31); wx = spec(32, 2.6, 2, 30); wy = spec(33, 2.6, 2, 30); TAU = F(2 * np.pi)
    def ripple(kx, ky, sd, warpk):
        ph = (X * kx + Y * ky) / N + wx * warpk + wy * warpk * .5 + spec(sd, 2.4, 6, 60) * .035; s = np.sin(ph * TAU); s2 = np.sin(ph * TAU + .7 * np.cos(ph * TAU)); return np.where(s2 > 0, np.abs(s2) ** 1.3, -np.abs(s2) ** 1.8 * .55).astype(F)
    m1 = sst(-.8, .9, spec(34, 2.4, 2, 14)); h = ripple(3, 19, 35, .17) * (.2 + .8 * m1) * .0075 + ripple(14, 9, 36, .15) * (.15 + .85 * (1 - m1)) * .0042
    g1 = blur(R(37).standard_normal((N, N)).astype(F), .7); g1 = std(g1); g2 = spec(38, .8, 90, 420)
    h += g1 * .0006 + g2 * .0009 + spec(39, 2, 5, 90) * .0035
    col = fill((.74, .61, .44)); col = mix(col, (.66, .52, .36), sst(-.8, 1.4, spec(40, 1.8, 6, 90))); col = mix(col, (.82, .72, .54), sst(0, 1.8, spec(41, 1.8, 8, 120))); col = mix(col, (.70, .50, .34), sst(.9, 2.2, spec(42, 1.6, 12, 200)) * .5)
    col *= (1 + .09 * np.clip(g1, -2.5, 2.5))[..., None]
    for sd, th, c in ((43, 1.7, (.93, .89, .78)), (44, 1.8, (.30, .25, .20)), (45, 2.0, (.62, .33, .22))): col = mix(col, c, sst(th, th + .5, std(blur(R(sd).standard_normal((N, N)).astype(F), .9))) * .75)
    low = sst(.001, -.004, h - blur(h, N / 60)); col = mix(col, (.50, .42, .32), low * sst(-.3, 1.3, g2) * .18)   # dark heavy grains gather in the troughs
    hh = h.copy(); nz = spec(46, 1.2, 40, 300); base = blur(h, 4)
    PEB = [(.55, .50, .44), (.42, .39, .36), (.66, .58, .46), (.58, .40, .30), (.78, .73, .64), (.33, .31, .30), (.62, .55, .50)]
    def scatter(n, rmin, rmax, pw, colfn, hk, sqr, rs):
        g = int(np.sqrt(n)) + 1; step = N / g
        for j in range(g):
            for i in range(g):
                if r.random() > n / (g * g): continue
                x = (i + r.random()) * step; y = (j + r.random()) * step; rad = px * (rmin + (rmax - rmin) * r.random() ** pw); stamp(hh, col, base[int(y) % N, int(x) % N] - .0004, x, y, rad, rad / px * hk, colfn(), rs, sqr + r.random() * (1 - sqr), r.random() * 3.14, nz)
    scatter(3200, .003, .010, 2, lambda: np.array(PEB[r.integers(0, 7)]) * r.uniform(.8, 1.2), .6, .55, .16)
    scatter(260, .010, .030, 2.5, lambda: np.array(PEB[r.integers(0, 7)]) * r.uniform(.85, 1.15), .5, .5, .1)
    scatter(650, .006, .018, 2, lambda: np.array((.90, .84, .73)) * r.uniform(.82, 1.08) * np.array((1, r.uniform(.9, 1.02), r.uniform(.82, 1.02))), .18, .25, .38)
    # shell halves with ribs, and short bits of dry weed
    im, d = layer(); ih, dh = layer()
    for i in range(110):
        x, y = r.random(2) * N; s = px * r.uniform(.016, .040); a0 = r.random() * 6.283; fan = r.uniform(.8, 1.4)
        P = [(x, y)] + [(x + np.cos(a0 + u) * s, y + np.sin(a0 + u) * s) for u in np.linspace(-fan, fan, 12)]; wrapdraw(d, P, fill=1.0, kind='polygon')
        for u in np.linspace(-fan * .9, fan * .9, r.integers(5, 10)): wrapdraw(dh, [(x, y), (x + np.cos(a0 + u) * s * .95, y + np.sin(a0 + u) * s * .95)], fill=1.0, width=2)
    sh = arr(im); rib = arr(ih) * sh; hh += blur(sh, 2) * .004 + blur(rib, 1) * .0015; col = mix(col, (.88, .80, .68), sh * .85); col = mix(col, (.66, .50, .40), rib * .5)
    iw, dw = layer()
    for i in range(520):
        x, y = r.random(2) * N; a = r.random() * 6.283; P = [(x, y)]
        for k in range(4): a += r.normal(0, .5); P.append((P[-1][0] + np.cos(a) * px * .008, P[-1][1] + np.sin(a) * px * .008))
        wrapdraw(dw, P, fill=float(r.uniform(.4, 1)), width=int(r.integers(1, 4)))
    w = arr(iw); hh += w * .0016; col = mix(col, (.34, .27, .16), w * .8)
    o = ao(hh, 110.0)
    finish(out, 'sand', col * (o ** .35)[..., None], hh, .92 + .04 * np.clip(g1, -2, 2) - .2 * sh - .12 * sst(.0015, .004, hh - h), px, flat=.8, flat_s=.07)

def grass(out): # soil, thatch, short blades in tufts, small leaves and clover cushions; 1.9 m tile
    px = N / 1.9; r = R(41); wx = spec(42, 2.4, 4, 60); wy = spec(43, 2.4, 4, 60)
    # soil with crumbs and small stones
    f1, f2, a, b, c, ox, oy = cells(44, 130, 130, wx * 6, wy * 6, 1, .3); crumb = np.sqrt(np.clip(1 - (f1 * 1.7) ** 2, 0, None)) * (.3 + .7 * a)
    hs = crumb * .006 + spec(45, 1.6, 8, 500) * .002
    soil = fill((.32, .27, .16)); soil = mix(soil, (.46, .37, .24), sst(-.5, 1.5, spec(46, 1.8, 8, 200))); soil = mix(soil, (.22, .17, .11), sst(.1, 1.4, spec(47, 1.6, 12, 300)))
    soil *= (.75 + .45 * crumb * (.6 + .8 * b))[..., None]; soil = mix(soil, (.58, .52, .42), (b > .93) * crumb)
    col = Image.fromarray((np.clip(soil, 0, 1) * 255).astype('uint8')); hmap = Image.fromarray((np.clip(.08 + hs * 8, 0, 1) * 255).astype('uint8')); d = ImageDraw.Draw(col); dh = ImageDraw.Draw(hmap)
    den = norm(spec(48, 2.2, 3, 24)); mood = spec(49, 2.0, 3, 40); dry = spec(50, 1.8, 4, 60)
    def at(m, x, y): return float(m[int(y) % N, int(x) % N])
    def poly(P, c, z, outline=None):
        wrapdraw(d, P, fill=c, kind='polygon'); wrapdraw(dh, P, fill=z, kind='polygon')
    def rgb(c, k): return tuple(int(min(255, max(0, v * k))) for v in c)
    def blade(x, y, ang, L, w, c, z0, z1, bend):
        P = [(x, y)]; A = ang
        for k in range(5): A += bend / 5; P.append((P[-1][0] + np.cos(A) * L / 5, P[-1][1] + np.sin(A) * L / 5))
        left = []; right = []; mid = []
        for k in range(6):
            t = k / 5; p = P[k]; q = P[min(k + 1, 5)]; o = P[max(k - 1, 0)]; tx, ty = q[0] - o[0], q[1] - o[1]; l = (tx * tx + ty * ty) ** .5 or 1; ww = w * (1 - t ** 2.2) * (.55 + .45 * min(1, t * 3)) * .5
            left.append((p[0] - ty / l * ww, p[1] + tx / l * ww)); right.append((p[0] + ty / l * ww, p[1] - tx / l * ww)); mid.append(p)
        z = int(z0 + (z1 - z0) * .6)
        poly(left + right[::-1], rgb(c, .93), z); poly(left + mid[::-1], rgb(c, 1.03), min(255, z + 10))
        wrapdraw(d, mid[2:], fill=rgb(c, 1.14), width=1); wrapdraw(dh, mid[3:], fill=int(z1), width=max(1, int(w * .4)))
    STRAW = [(138, 118, 76), (116, 92, 58), (152, 134, 94), (92, 72, 44)]
    for i in range(15000): # thatch: dead stems lying flat
        x, y = r.random(2) * N; a = r.random() * 6.283; L = px * r.uniform(.012, .05); c = STRAW[r.integers(0, 4)]; k = r.uniform(.6, 1.0); P = [(x, y), (x + np.cos(a) * L * .5, y + np.sin(a) * L * .5), (x + np.cos(a + r.normal(0, .4)) * L, y + np.sin(a + r.normal(0, .4)) * L)]
        w = int(r.integers(1, 4)); wrapdraw(d, P, fill=rgb(c, k), width=w); wrapdraw(dh, P, fill=int(40 + 30 * r.random()), width=w)
    GREEN = [(96, 114, 48), (114, 126, 58), (78, 100, 40), (130, 130, 68), (88, 110, 56), (102, 122, 46), (68, 92, 42)]
    DRY = [(158, 142, 80), (166, 148, 92), (134, 114, 62)]
    def tuft(x, y, lv):
        base = GREEN[r.integers(0, 7)]; dr = at(dry, x, y) > .9 and r.random() < .6 or r.random() < .08
        if dr: base = DRY[r.integers(0, 3)]
        flowdir = at(wx, x, y) * 2.4 + r.normal(0, .8); n = int(r.integers(5, 19))
        for k in range(n):
            a = r.random() * 6.283 if r.random() < .08 else flowdir + r.normal(0, .42); L = px * r.uniform(.015, .058) * (.7 + .5 * lv); off = px * .011
            c = rgb(base, r.uniform(.78, 1.22) * (.68 + .36 * lv) * (.66 + .36 * k / n + .16))
            blade(x + r.normal(0, off), y + r.normal(0, off), a, L, px * r.uniform(.0028, .0058), c, 55 + 90 * lv, 90 + 165 * lv * (.5 + .5 * k / n), r.normal(0, .9))
    def clover(x, y, s, lv):
        base = [(92, 126, 52), (112, 142, 62), (72, 108, 46), (130, 146, 66)][r.integers(0, 4)]; n = int(r.integers(5, 16))
        for k in range(n):
            cx = x + r.normal(0, s * 1.5); cy = y + r.normal(0, s * 1.5); a0 = r.random() * 6.283; L = s * r.uniform(.6, 1.1); z = int(100 + 110 * lv + 30 * k / n); c = rgb(base, r.uniform(.8, 1.2) * (.8 + .35 * k / n))
            wrapdraw(d, [(cx + 3, cy + 4), (cx, cy)], fill=rgb(base, .4), width=2)
            for m in range(3):
                a = a0 + m * 2.094; P = []
                for u, q in ((0, 0), (-.62, .7), (-.42, 1.0), (0, .82), (.42, 1.0), (.62, .7)): P.append((cx + np.cos(a + u) * L * q, cy + np.sin(a + u) * L * q))
                poly(P, c, z); wrapdraw(d, [(cx, cy), (cx + np.cos(a) * L * .8, cy + np.sin(a) * L * .8)], fill=rgb(c, 1.28), width=1)
                wrapdraw(d, [P[2], P[3], P[4]], fill=rgb(c, 1.14), width=2)
    def leaf(x, y, L, a, c, z):
        w = L * r.uniform(.28, .48); S = [(u, np.sin(np.pi * u) ** .8) for u in np.linspace(0, 1, 9)]; ca, sa = np.cos(a), np.sin(a)
        one = [(x + ca * L * u - sa * w * s, y + sa * L * u + ca * w * s) for u, s in S]; two = [(x + ca * L * u + sa * w * s, y + sa * L * u - ca * w * s) for u, s in S]
        spine = [(x + ca * L * u, y + sa * L * u) for u, s in S]
        wrapdraw(d, [(p[0] + 4, p[1] + 5) for p in one], fill=rgb(c, .32), width=2)
        poly(one + spine[::-1], rgb(c, 1.08), int(z)); poly(two + spine[::-1], rgb(c, .84), int(z) - 8); wrapdraw(d, spine, fill=rgb(c, 1.35), width=1); wrapdraw(dh, spine, fill=int(z) - 14, width=2)
    order = []
    def grid(n, fn):
        g = int(n ** .5); step = N / g
        for j in range(g):
            for i in range(g): order.append(((i + r.random()) * step, (j + r.random()) * step, fn))
    grid(2000, 'tuft'); grid(1600, 'tuft2'); grid(260, 'clover'); grid(1500, 'leaf'); grid(800, 'tuft3')
    phase = dict(tuft=0, tuft2=1, clover=2, leaf=2, tuft3=3)
    order.sort(key=lambda q: phase[q[2]] + r.random() * .9)
    for x, y, kind in order:
        ph = phase[kind]; lv = ph / 3; dn = at(den, x, y)
        if kind.startswith('tuft'):
            if ph > 0 and r.random() < .42 - dn * .55: continue
            tuft(x, y, min(1, lv + r.uniform(-.1, .2)))
        elif kind == 'clover':
            if at(mood, x, y) > -.1: clover(x, y, px * r.uniform(.011, .022), r.uniform(.3, .9))
        else:
            if at(mood, x, y) < .9:
                c = [(104, 128, 50), (134, 140, 62), (80, 112, 50), (160, 128, 66), (132, 96, 52)][r.choice(5, p=(.36, .3, .2, .08, .06))]; leaf(x, y, px * r.uniform(.014, .042), r.random() * 6.283, rgb(c, r.uniform(.72, 1.02)), 90 + 130 * r.random())
    for i in range(130): # tiny flower heads and seed heads
        x, y = r.random(2) * N; s = px * r.uniform(.0028, .0048); c = [(226, 220, 186), (220, 190, 76), (176, 150, 100)][r.integers(0, 3)]
        for m in range(5):
            a = m * 1.2566 + i; P = [(x + np.cos(a) * s + np.cos(u) * s * .55, y + np.sin(a) * s + np.sin(u) * s * .55) for u in np.linspace(0, 6.3, 8)]; poly(P, c, 235)
    cc = np.asarray(col, F) / 255; hh = blur(np.asarray(hmap, F) / 255, .9) * .03 + spec(52, 1.6, 40, 700) * .0004
    o = ao(hh, 45.0, (.003, .008, .022), (.6, .8, .8))
    cc = mix(cc, (.56, .58, .22), sst(.3, 2.0, spec(53, 1.8, 8, 90)) * .28); cc = mix(cc, (.30, .42, .30), sst(.6, 2.0, spec(54, 1.8, 8, 90)) * .25)
    clump = warp(spec(56, 1.6, 7, 36), wx * 12, wy * 12); hh += np.clip(clump, -2, 2) * .006
    cc *= (o ** .7)[..., None] * (.9 + .24 * sst(.1, .8, np.asarray(hmap, F) / 255))[..., None] * (1 + .24 * np.clip(clump, -1.8, 1.8))[..., None]
    cc = mix(cc, (.52, .46, .24), sst(.5, 2.0, spec(57, 1.8, 5, 40)) * .35); cc = mix(cc, (.20, .34, .14), sst(.5, 2.0, spec(58, 1.8, 5, 40)) * .3)
    lum = cc @ np.asarray((.3, .5, .2), F); med = lum.mean(); cc *= (np.where(lum > med, med + (lum - med) * .62, lum) / np.maximum(lum, 1e-3))[..., None]
    finish(out, 'grass', cc, hh, .84 + .06 * np.clip(spec(55, 1.2, 20, 500), -2, 2) + .08 * (1 - o), px, flat=.55, flat_s=.11)

def moss(out): # fine cushions of many sizes, 1.2 m tile
    px = N / 1.2; wx = spec(110, 2.2, 6, 120); wy = spec(109, 2.2, 6, 120)
    h = spec(108, 2.4, 3, 30) * .004; tone = np.zeros((N, N), F); tip = np.zeros((N, N), F)
    for sd, n, amp, k in ((111, 17, .022, .35), (112, 37, .011, .35), (113, 80, .0045, .3)):
        f1, f2, a, b, c, ox, oy = cells(sd, n, n, wx * F(N / n * .12), wy * F(N / n * .12), .9, .3)
        dome = np.sqrt(np.clip(1 - (f1 * 1.2) ** 2, 0, 1)) * (.35 + .65 * a); h += dome * amp; tone += (b - .5) * amp * 45
    f1, f2, a, b, c, ox, oy = cells(114, 230, 230, wx * 3, wy * 3); star = np.clip(1 - f1 * 1.5, 0, 1) * (.3 + .7 * a) * (.8 + .5 * np.cos(np.arctan2(oy, ox) * 5 + b * 30)); h += star * .0042; h += spec(115, .8, 140, 500) * .0006
    o = ao(h, 110.0)
    col = fill((.31, .40, .13)); col = mix(col, (.50, .55, .18), sst(-.4, 1.4, tone + spec(116, 1.8, 6, 90) * .7)); col = mix(col, (.18, .28, .11), sst(.1, 1.5, -tone + spec(117, 1.8, 7, 90) * .7)); col = mix(col, (.55, .46, .20), sst(1.0, 2.2, spec(118, 1.8, 8, 120)) * .65); col = mix(col, (.36, .25, .13), sst(1.3, 2.4, spec(119, 1.6, 10, 200)) * .6); col = mix(col, (.30, .46, .26), sst(1.1, 2.4, spec(120, 1.6, 9, 150)) * .5)
    col *= (.55 + .95 * star * (.6 + .7 * c))[..., None]; col = mix(col, (.74, .76, .34), sst(.45, .8, star) * (b > .62) * .7)
    f1, _, a, b, c, ox, oy = cells(121, 100, 100, wx * 14, wy * 14); cap = sst(.17, .08, f1) * (a > .82) * sst(.0, 1.2, spec(122, 1.8, 6, 50)); col = mix(col, (.66, .40, .20), cap * .85); h += cap * .003
    finish(out, 'moss', col * (o ** .8)[..., None], h, .95 + .03 * np.clip(spec(123, 1, 40, 300), -2, 2), px, flat=.75, flat_s=.07)

# ---------------------------------------------------------------- timber
def wood(out): # weathered planks along image x, 2 m tile
    px = N / 2.0; r = R(91)
    w = np.array((.27, .22, .31, .24, .19, .28, .25, .24)); w = w / w.sum() * N; rows = np.concatenate([[0], np.cumsum(w)]).astype(F)
    wy = spec(92, 2.4, 2, 30, .25, 1); yy = (Y + wy * F(.0035 * px)) % N; k = np.clip(np.searchsorted(rows, yy, 'right') - 1, 0, len(w) - 1); v = (yy - rows[k]) / F(px); pw = w.astype(F)[k] / F(px)
    # boards end at butt joints, one or two per plank
    ID = np.zeros((N, N), np.int32); du = np.full((N, N), 9, F); nid = 0; ends = []
    for j in range(len(w)):
        m = k == j; n = int(r.integers(1, 3)); c = np.sort((np.arange(n) + r.uniform(0, 1) + r.random(n) * .35) / n * N % N).astype(F); xx = (X[m] + wy[m] * 1.5 + spec(93, 1.6, 30, 300)[m] * 1.5) % N; i = np.searchsorted(c, xx); lo = np.where(i > 0, c[i - 1], c[-1] - N); hi = np.where(i < n, c[i % n], c[0] + N)
        ID[m] = nid + i % n; du[m] = np.minimum(xx - lo, hi - xx) / F(px); ends += [(j, q) for q in c]; nid += n
    rv = r.random((nid, 6)).astype(F); A = lambda q: rv[:, q][ID]
    # grain: growth rings cut by the face, pushed aside by knots
    gx = X + A(0) * N * 7; vv = v * F(px) + spec(94, 3.0, 2, 12, .3, 1) * (5 + 12 * A(1)) + warp(spec(95, 2.8, 2, 30, .2, 1), A(2) * N, A(3) * N) * 1.6
    knot = np.zeros((N, N), F); kring = np.zeros((N, N), F); halo = np.zeros((N, N), F)
    for i in range(20):
        j = int(r.integers(0, len(w))); cx = r.random() * N; cy = rows[j] + r.uniform(.2, .8) * w[j]; a = px * r.uniform(.008, .026); b = a * r.uniform(.45, .8)
        dx = (X - F(cx) + N / 2) % N - N / 2; dy = yy - F(cy); m = (k == j)
        q = np.sqrt((dx / F(a)) ** 2 + (dy / F(b)) ** 2); push = np.sign(dy) * F(b) * np.exp(-(dx / F(a * 3.4)) ** 2) * np.exp(-np.abs(dy) / F(b * 2.6)) * 1.5
        vv = vv - np.where(m, push, 0); kk = sst(1.05, .7, q + spec(96, 1.5, 30, 200) * .06 if i == 0 else q) * m; knot = np.maximum(knot, kk); kring = np.where(kk > 0, np.sin(q * 16), kring); halo = np.maximum(halo, np.exp(-(q - 1) ** 2 * 3) * m)
    per = (.014 + .016 * A(4)) * px
    ph = vv / F(1) / per + warp(spec(97, 2.6, 2, 24, .15, 1), A(5) * N, 0) * .8 + A(2) * 9
    ring = (ph % 1.0); late = sst(.45, .86, ring) * sst(1.0, .9, ring)
    fib = warp(spec(98, 1.3, 4, 420, .04, 1), gx % N - X, vv - (v * F(px))); fib2 = warp(spec(99, .9, 8, 480, .025, 1), A(3) * N, (vv - v * F(px)) * 1.0)
    check = warp(lines(100, 9, 1.6, .05, 1, None, None, 2.0), A(1) * N, (vv - v * F(px)) * .7) * sst(.2, 1.3, warp(spec(101, 2, 4, 40, .3, 1), A(0) * N, A(4) * N))
    endw = sst(.07, .0, du) ; check = np.maximum(check, warp(lines(102, 24, 1.8, .06, 1), A(5) * N, 0) * sst(.14, .02, du))
    edge = np.minimum(v, pw - v) + spec(103, 1.8, 12, 200, .15, 1) * .0022 + fib * .0006
    gap = 1 - sst(.0015, .006, edge); egap = 1 - sst(.0012, .0048, du + spec(104, 1.5, 30, 300) * .002); gap = np.maximum(gap, egap)
    nail = np.zeros((N, N), F); stain = np.zeros((N, N), F)
    for j, q in ends:
        for side in (-1, 1):
            for f in (.24, .76):
                cx = q + side * px * .035 + r.normal(0, 2); cy = rows[j] + w[j] * f + r.normal(0, 3); dx = (X - F(cx) + N / 2) % N - N / 2; dy = (yy - F(cy) + N / 2) % N - N / 2; d = np.hypot(dx, dy)
                nail = np.maximum(nail, sst(6.5, 4.5, d)); stain = np.maximum(stain, sst(17, 4, d) * .7 + np.exp(-(dy / 7) ** 2) * np.exp(-np.abs(dx) / 40) * .5)
    h = late * .0014 + fib * .0007 + fib2 * .0005 - gap * .014 - check * .004 + (A(1) - .5) * .004 + (v - pw / 2) * (A(2) - .5) * .02 - endw * .002 * (1 + spec(105, 1.4, 30, 300, .2, 1)) + knot * .002 + nail * .002 - sst(.02, 0, edge) * .0025
    o = ao(h, 35.0)
    pal = np.array([(.55, .42, .29), (.47, .36, .26), (.60, .48, .33), (.42, .33, .26), (.56, .40, .27)], F)
    col = pal[(np.minimum(A(0) * 5, 4.99)).astype(int)] * (.9 + .22 * A(3))[..., None]
    col *= (1.1 - .42 * late + .075 * np.clip(fib, -2, 2) + .045 * np.clip(fib2, -2, 2))[..., None]
    silver = sst(-.5, 1.4, warp(spec(106, 1.9, 4, 90, .3, 1), A(4) * N, A(1) * N) + (A(2) - .5) * 1.6); col = mix(col, (.60, .57, .50), silver * (.55 + .2 * np.clip(fib2, -1, 1) - .3 * late))
    col = mix(col, (.62, .46, .28), sst(1.1, 2.3, spec(107, 1.8, 6, 90, .4, 1)) * .4); col = mix(col, (.34, .37, .26), sst(1.3, 2.3, spec(108, 1.5, 10, 220)) * .45)
    col = mix(col, (.25, .15, .08), np.clip(knot * (.85 + .15 * kring) + halo * .35, 0, 1)); col = mix(col, (.20, .14, .09), np.clip(stain, 0, 1) * .5); col = mix(col, (.17, .14, .13), nail)
    col = mix(col, (.70, .64, .52), sst(.028, .008, edge) * (1 - gap) * sst(0, 1.4, spec(110, 1.6, 20, 200, .2, 1)) * .5)
    col = mix(col, (.33, .26, .20), endw * sst(-.3, 1.2, spec(111, 1.6, 30, 260, .25, 1)) * .35)
    col = mix(col, (.10, .075, .05), np.clip(gap + check * .85, 0, 1))
    col *= o[..., None]
    finish(out, 'wood', col, h, .84 - .05 * late + .05 * silver - .25 * nail + .04 * np.clip(fib, -2, 2), px, flat=.6, flat_s=.1)

def bark(out): # plated ridges that fork and join, along image y; 2 m tile
    px = N / 2.0; wx = spec(101, 3.2, 3, 60, 1, .5); wy = spec(102, 3.0, 3, 60)
    sway = spec(103, 3.6, 1, 7, 1, .6) * F(.014 * N)
    f1, f2, a, b, c, ox, oy = cells(104, 15, 4, sway + wx * F(N / 15 * .22), wy * 16, 1, .35); w1 = .2 + .16 * norm(spec(105, 2, 5, 40))
    r1 = sst(0, 1, (f2 - f1 + spec(118, 2, 20, 200) * .03) / (w1 * 1.6)) ** .7
    g1, g2, a2, b2, c2, ox2, oy2 = cells(106, 34, 11, sway + wx * F(N / 34 * .25), wy * 6, 1, .3); r2 = sst(0, .28, g2 - g1)
    k1, k2, a3, b3, c3, ox3, oy3 = cells(107, 26, 40, sway + wx * 10, wy * 12, 1, .3); brk = (1 - sst(0, .09, k2 - k1)) * sst(-.2, 1.0, spec(108, 2, 6, 60)) * (np.abs(oy3) > np.abs(ox3))
    fib = warp(spec(109, 1.3, 3, 450, 1, .06), sway + wx * 4, 0); fib2 = warp(spec(110, .8, 8, 480, 1, .07), sway + wx * 4, 0)
    h = r1 * .034 * (.65 + .55 * a) + r2 * .013 * r1 + (b - .5) * .012 * r1 + ((a2 - .5) * .006 + ox2 * (b2 - .5) * .008) * r1 - brk * r1 * .009 + fib * .0028 + fib2 * .0011 + spec(111, 1.4, 40, 400) * .0012
    o = ao(h, 22.0)
    col = fill((.38, .30, .23)); col = mix(col, (.51, .43, .34), r1 * (.6 + .4 * r2)); col = mix(col, (.62, .56, .48), r1 * sst(-.2, 1.5, spec(112, 1.8, 7, 100, 1, .5)) * .7)
    col = mix(col, (.55, .36, .24), (1 - r1) * sst(-.3, 1.3, spec(113, 1.8, 6, 80)) * .5 + sst(1.3, 2.3, spec(114, 1.6, 10, 160, 1, .5)) * .4)
    col = mix(col, (.20, .15, .12), np.clip((1 - r1) * .65 + brk * .5 + (1 - r2) * .25, 0, .85)); col *= (1 + .13 * np.clip(fib, -2, 2) + .08 * np.clip(fib2, -2, 2) + (c2 - .5) * .14)[..., None]
    col = mix(col, (.74, .68, .58), sst(.5, 2.0, fib) * r1 * .35)
    g = sst(.5, 1.7, spec(115, 1.6, 7, 70))
    for sd, n, cc in ((116, 60, (.62, .66, .54)), (117, 90, (.40, .46, .24))):
        e1, e2, a4, b4, c4, o1, o2 = cells(sd, n, n, wx * 10, wy * 10); li = sst(.07, -.05, e1 + spec(sd + 9, 1, 100, 500) * .13 - .15 - .3 * a4) * (b4 < g * .7) * r1; col = mix(col, cc, li * (.55 + .3 * c4)); h += li * .0012
    finish(out, 'bark', col * (o ** .65)[..., None], h, .88 - .05 * r1 + .08 * (1 - o) + .03 * np.clip(fib2, -2, 2), px, flat=.75, flat_s=.08)

# ---------------------------------------------------------------- metals
def iron(out): # rolled sea plates, lap seams, rivets, welds, rust that runs; 3 m tile
    px = N / 3.0; r = R(71); wx = spec(72, 2.4, 4, 60)
    cols = np.array((1.72, 1.28)); cols = cols / cols.sum() * N; vx = np.concatenate([[0], np.cumsum(cols)]) + 61
    xl = (X - 61) % N; k = np.clip(np.searchsorted((vx - 61).astype(F), xl, 'right') - 1, 0, 1)
    seamh = [(.13, .71), (.41, .88)]
    dv = np.minimum(xl - (vx - 61).astype(F)[k], (vx - 61).astype(F)[k + 1] - xl) ; dh = np.full((N, N), 1e3, F); pid = np.zeros((N, N), np.int32); above = np.zeros((N, N), F)
    for c in range(2):
        m = k == c; a, b = (q * N for q in seamh[c]); y = Y[m]; dh[m] = np.minimum(np.abs((y - F(a) + N / 2) % N - N / 2), np.abs((y - F(b) + N / 2) % N - N / 2)); pid[m] = c * 2 + ((y >= a) & (y < b))
        above[m] = np.minimum((y - F(a)) % N, (y - F(b)) % N)
    A = R(73).random((6, 4)).astype(F); P = lambda q: A[:, q][pid]
    h = (P(0) - .5) * .003 + spec(74, 2.6, 2, 20) * .0014 + spec(75, 1.6, 30, 300) * .00025
    roll = warp(spec(76, 1.6, 20, 400, .04, 1), P(1) * N, P(2) * N); roll2 = warp(spec(77, 1.6, 20, 400, 1, .04), P(2) * N, P(3) * N); rl = np.where(P(3) > .5, roll, roll2); h += rl * .00012
    # lap edges: the upper plate lies over the lower one
    step_h = sst(14, 0, above) * .0 + sst(20, 6, dh) * .0025; h += step_h - np.exp(-((dh - 21) / 2.2) ** 2) * .002
    h += sst(18, 6, dv) * .0022 - np.exp(-((dv - 19) / 2.2) ** 2) * .002
    # rivets: spacing changes from seam to seam
    rv = np.zeros((N, N), F); ring = np.zeros((N, N), F); hole = np.zeros((N, N), F); src_x = []; src_y = []
    def rivet(cx, cy, s, miss):
        nonlocal h
        R0 = int(s * 2.4); ix = int(cx) % N; iy = int(cy) % N; J = (np.arange(-R0, R0 + 1) + iy) % N; I = (np.arange(-R0, R0 + 1) + ix) % N; G = np.ix_(J, I); yy, xx = np.mgrid[-R0:R0 + 1, -R0:R0 + 1].astype(F); q = np.hypot(xx, yy) / F(s)
        if miss: h[G] -= sst(1.0, .6, q) * .004; hole[G] = np.maximum(hole[G], sst(1.05, .8, q))
        else: h[G] += np.sqrt(np.clip(1 - q * q, 0, 1)) * F(s / px * .75) - np.exp(-((q - 1.15) / .12) ** 2) * .0008; rv[G] = np.maximum(rv[G], sst(1.05, .9, q))
        ring[G] = np.maximum(ring[G], np.exp(-((q - 1.2) / .3) ** 2))
        if r.random() < (.9 if miss else .38): src_x.append(cx); src_y.append(cy + s * .8)
    for c in range(2):
        x0 = vx[c]
        for off, sp in ((24 if c == 0 else -24, r.uniform(.11, .15) * px),):
            n = int(N / sp)
            for i in range(n): rivet(x0 + off + r.normal(0, 1.2), i * N / n + 17 * c + r.normal(0, 2), r.uniform(7.2, 8.6), r.random() < .03)
        for a in seamh[c]:
            x1, x2 = vx[c] + 48, vx[c + 1] - 48; sp = r.uniform(.09, .13) * px; n = int((x2 - x1) / sp)
            for i in range(n + 1): rivet(x1 + (x2 - x1) * i / n + r.normal(0, 1), a * N + (13 if c != 1 else -13) + r.normal(0, 1), r.uniform(6, 7.4), r.random() < .03)
    # weld beads on a patch and on a crack repair
    weld = np.zeros((N, N), F)
    def bead(pts):
        nonlocal h
        for (x0, y0), (x1, y1) in zip(pts[:-1], pts[1:]):
            L = np.hypot(x1 - x0, y1 - y0); n = int(L / 4.2)
            for i in range(n):
                t = i / n; cx = x0 + (x1 - x0) * t + r.normal(0, .9); cy = y0 + (y1 - y0) * t + r.normal(0, .9); s = r.uniform(4.6, 6.4); R0 = int(s) + 2; J = (np.arange(-R0, R0 + 1) + int(cy)) % N; I = (np.arange(-R0, R0 + 1) + int(cx)) % N; G = np.ix_(J, I); yy, xx = np.mgrid[-R0:R0 + 1, -R0:R0 + 1].astype(F); q = np.hypot(xx, yy) / F(s)
                weld[G] = np.maximum(weld[G], sst(1.1, .7, q)); h[G] = np.maximum(h[G], h[G] * (q >= 1) + np.sqrt(np.clip(1 - q * q, 0, 1)) * .0028)
    X0, Y0 = vx[0] + 190, .28 * N; bead([(X0, Y0), (X0 + 150, Y0 - 6), (X0 + 156, Y0 + 118), (X0 + 6, Y0 + 124), (X0, Y0)])
    X1, Y1 = vx[1] + 150, .72 * N; bead([(X1, Y1), (X1 + 60, Y1 + 30), (X1 + 70, Y1 + 90), (X1 + 140, Y1 + 120)])
    # rust: along seams, round rivets, in pitted colonies, and running down from them
    seam = np.maximum(np.exp(-((dh - 21) / 7) ** 2), np.exp(-((dv - 19) / 7) ** 2))
    nz = spec(78, 1.8, 8, 300); nz2 = spec(79, 1.2, 40, 400)
    patchy = sst(.85, 1.85, spec(80, 2.1, 3, 120) + nz2 * .25)
    srcm = (seam * sst(.0, 1.2, spec(81, 1.8, 8, 90))) > .5; ys, xs = np.nonzero(srcm); pick = r.choice(len(xs), min(1500, len(xs)), replace=False)
    sx = np.concatenate([np.repeat(np.asarray(src_x), 14) + r.normal(0, 2.2, 14 * len(src_x)), xs[pick], r.random(500) * N]); sy = np.concatenate([np.repeat(np.asarray(src_y), 14), ys[pick], r.random(500) * N])
    run = flow(82, len(sx), 110, None, 0, .12, 1.7, True, sy, sx)
    rust = np.clip(patchy + seam * sst(-.3, 1.0, nz) * .9 + ring * sst(-.4, .9, nz) * .8, 0, 1)
    scale = sst(.25, .55, rust) * sst(.95, .65, rust); pits = sst(1.1, 2.0, spec(83, .5, 110, 450)) * sst(.2, .8, rust); h += scale * .0007 * (1 + nz2) - pits * .001 - rust * .0004
    o = ao(h, 90.0)
    col = fill((.255, .26, .27)); col = mix(col, (.33, .31, .28), sst(-.8, 1.4, spec(84, 1.9, 5, 90))); col = mix(col, (.22, .24, .27), sst(.2, 1.8, spec(85, 1.8, 7, 140))); col *= (.9 + .22 * P(2))[..., None]; col *= (1 + .07 * np.clip(rl, -2, 2) + .05 * np.clip(spec(86, .6, 100, 480), -2.5, 2.5))[..., None]
    paint = sst(.55, .75, spec(87, 2.0, 7, 220) + nz2 * .2) * (1 - seam); col = mix(col, (.36, .39, .37), paint * .55); h += paint * .00035
    f1, f2, a, b, c, ox, oy = cells(88, 140, 140); col = mix(col, (.18, .14, .12), sst(.25, .05, f1) * (a > .93) * .8)
    sc, d = layer()
    for i in range(420):
        x, y = r.random(2) * N; a = r.normal(.3, .5) + (3.14 if r.random() < .5 else 0); L = 6 + r.random() ** 3 * 120; wrapdraw(d, [(x, y), (x + np.cos(a) * L, y + np.sin(a) * L)], fill=float(r.uniform(.2, 1)), width=1)
    sc = arr(sc); col = mix(col, (.55, .56, .57), sc * .45); h -= sc * .0002
    col = mix(col, (.40, .25, .15), np.clip(run * .8 - .05, 0, .85))
    rc = fill((.38, .22, .13)); rc = mix(rc, (.50, .30, .17), sst(-.2, 1.5, nz2)); rc = mix(rc, (.22, .11, .07), sst(0, 1.5, spec(89, 1.5, 20, 300))); rc = mix(rc, (.60, .45, .22), sst(1.2, 2.3, spec(90, 1.3, 30, 400)))
    col = col * (1 - sst(.15, .8, rust)[..., None]) + rc * sst(.15, .8, rust)[..., None]
    col = mix(col, (.42, .41, .40), rv * sst(.2, 1.4, spec(91, 1.4, 40, 300)) * .5); col = mix(col, (.31, .28, .26), weld * (1 - rust) * .7); col = mix(col, (.08, .05, .04), np.clip(hole + pits * .6, 0, 1))
    col = mix(col, (.12, .08, .06), np.clip(np.exp(-((dh - 22) / 2) ** 2) + np.exp(-((dv - 20) / 2) ** 2), 0, 1) * .75)
    col = mix(col, (.60, .58, .55), np.clip(np.exp(-((dh - 16) / 2) ** 2) + np.exp(-((dv - 14) / 2) ** 2), 0, 1) * sst(.1, 1.2, spec(92, 1.6, 30, 300)) * .3)
    finish(out, 'iron', col * (o ** .8)[..., None], h, .40 + .48 * sst(.15, .8, rust) + .18 * np.clip(run - .2, 0, 1) + .1 * paint - .12 * sc + .05 * np.clip(spec(93, 1.5, 10, 200), -2, 2), px, flat=.35, flat_s=.13)

def scratches(seed, n, lmin, lmax, arcs=.3):
    r = R(seed); im, d = layer(); base = r.random() * 3.14
    for i in range(n):
        x, y = r.random(2) * N; a = r.random() * 6.283 if r.random() < .6 else base + r.normal(0, .25); L = lmin + r.random() ** 3 * (lmax - lmin); curl = r.normal(0, .9) if r.random() < arcs else 0; P = [(x, y)]
        for k in range(6): a += curl / 6; P.append((P[-1][0] + np.cos(a) * L / 6, P[-1][1] + np.sin(a) * L / 6))
        wrapdraw(d, P, fill=float(r.uniform(.25, 1)), width=1 if r.random() < .94 else 2)
    return arr(im)

def brass(out): # hand-worn cast brass, 1.5 m tile
    px = N / 1.5; wx = spec(162, 2.4, 4, 60); wy = spec(163, 2.4, 4, 60)
    h = spec(161, 2.4, 3, 40) * .0009
    f1, f2, a, b, c, ox, oy = cells(164, 26, 26, wx * 14, wy * 14, 1, .35); h += (sst(.1, .9, f1) - .5) * .0012 * (.4 + .6 * a)
    f1, f2, a, b, c, ox, oy = cells(165, 190, 190); cast = spec(166, .8, 100, 460); h += cast * .00018; pore = sst(.25, .05, f1) * (a > .9) * sst(-.2, 1, spec(167, 2, 6, 50)); h -= pore * .0007
    sc = blur(maximum_filter(scratches(168, 1100, 8, 190), 2, mode='wrap'), .6); h -= sc * .0003
    hi = sst(-.00012, .00045, h - blur(h, N / 50)); lo = sst(.00005, -.0004, h - blur(h, N / 70))
    fl = flow(169, 5000, 90, h * 8, 1.0, .5, 1.8)
    col = fill((.72, .55, .29)); col = mix(col, (.66, .50, .26), sst(-.8, 1.4, spec(170, 1.9, 5, 90)) * .55); col = mix(col, (.79, .63, .35), sst(.2, 1.8, spec(171, 1.8, 6, 120))); col = mix(col, (.70, .47, .25), sst(.9, 2.3, spec(172, 1.8, 7, 100)) * .45); col = mix(col, (.64, .57, .32), sst(.9, 2.3, spec(173, 1.7, 8, 130)) * .5)
    tar = sst(.55, 2.1, spec(174, 1.7, 7, 260) + lo * .9 - hi * .4); col = mix(col, (.48, .36, .19), tar * .45)
    ver = sst(1.0, 1.9, spec(175, 1.5, 14, 300) + lo * 1.0 + spec(176, .8, 100, 400) * .3); col = mix(col, (.42, .46, .30), ver * .35)
    # drying rings and finger smears
    f1, f2, a, b, c, ox, oy = cells(177, 9, 9, wx * 50, wy * 50); rr = .12 + .2 * b; ringm = np.exp(-((f1 - rr + spec(178, 1.6, 30, 200) * .012) / .012) ** 2) * (a > .5) * sst(-.5, 1, spec(179, 2, 10, 80))
    col = mix(col, (.45, .34, .18), ringm * .5); col = mix(col, (.56, .42, .22), sst(.7, 2.0, warp(spec(180, 1.6, 10, 200, .25, 1), wx * 40, wy * 40)) * .35)
    col = mix(col, (.46, .35, .18), np.clip(fl - .35, 0, 1) * .4)
    col = mix(col, (.95, .83, .55), sc * .6 + hi * .2); col = mix(col, (.30, .22, .12), pore * .7)
    col *= (1 + .045 * np.clip(cast, -2.5, 2.5) + .035 * np.clip(spec(181, .3, 250, 480), -2.5, 2.5))[..., None] * ao(h, 140.0)[..., None]
    finish(out, 'brass', col, h, .27 + .3 * tar + .4 * ver - .12 * sc - .08 * hi + .07 * np.clip(spec(182, 1.6, 8, 200), -2, 2) + .12 * ringm, px, flat=.8, flat_s=.07)

def copper(out): # beaten copper with verdigris that follows the water, 1.8 m tile
    px = N / 1.8; wx = spec(172, 2.4, 4, 60); wy = spec(173, 2.4, 4, 60); r = R(174)
    h = spec(171, 2.4, 3, 40) * .0007
    f1, f2, a, b, c, ox, oy = cells(175, 24, 24, wx * 12, wy * 12, 1, .4); h += (sst(.05, .95, f1) - .5) * .0016 * (.5 + .5 * a)
    f1, f2, a, b, c, ox, oy = cells(176, 55, 55, wx * 8, wy * 8, 1, .3); h += (sst(.05, .9, f1) - .5) * .00045
    h += spec(177, 1.0, 80, 460) * .00012; sc = scratches(178, 700, 5, 90); h -= sc * .00018
    lo = sst(.00008, -.0006, h - blur(h, N / 60)); hi = sst(.0, .0006, h - blur(h, N / 50))
    src = (spec(179, 1.8, 6, 90) > .8); ys, xs = np.nonzero(src); pick = r.choice(len(xs), 2600); run = flow(180, 2600, 200, h * 6, 1.4, .35, 1.9, True, ys[pick].astype(F), xs[pick].astype(F))
    run2 = flow(181, 3500, 90, h * 6, 1.0, .5, 1.6)
    crust = spec(182, 1.1, 40, 460); grow = spec(183, 2.3, 3, 200)
    ver = sst(.3, 1.3, grow * .95 + lo * 1.1 + np.clip(run, 0, 1.3) * 1.5 + run2 * .5 + crust * .22 - hi * .8 - .2)
    col = fill((.46, .29, .20)); col = mix(col, (.33, .23, .20), sst(-.6, 1.4, spec(184, 1.9, 5, 90))); col = mix(col, (.60, .36, .23), sst(.2, 1.8, spec(185, 1.8, 7, 140)) + hi * .5); col = mix(col, (.30, .22, .28), sst(1.0, 2.2, spec(186, 1.8, 8, 100)) * .6); col = mix(col, (.24, .20, .15), lo * .6 + sst(.9, 2, spec(187, 1.6, 12, 260)) * .5)
    col = mix(col, (.82, .57, .40), sc * .45)
    col = mix(col, (.34, .34, .25), sst(.02, .55, ver) * .7)
    vc = fill((.35, .46, .39)); vc = mix(vc, (.48, .57, .48), sst(-.2, 1.6, spec(188, 1.4, 20, 300))); vc = mix(vc, (.27, .37, .35), sst(.0, 1.6, spec(189, 1.6, 10, 220))); vc = mix(vc, (.60, .65, .54), sst(1.0, 2.2, spec(190, 1.0, 60, 460))); vc = mix(vc, (.40, .46, .25), sst(1.1, 2.3, spec(191, 1.5, 14, 240)))
    col = col * (1 - sst(.35, 1.15, ver)[..., None] * .92) + vc * sst(.35, 1.15, ver)[..., None] * .92
    f1, f2, a, b, c, ox, oy = cells(192, 150, 150); bloom = sst(.3, .08, f1) * (a > .86); col = mix(col, (.54, .64, .55), bloom * sst(.1, .5, ver))
    col = mix(col, (.20, .14, .10), np.exp(-((ver - .06) / .05) ** 2) * .3)
    h += sst(.3, .9, ver) * (.00035 + .00018 * crust) + bloom * ver * .0002
    col *= (1 + .045 * np.clip(crust, -2.5, 2.5))[..., None] * ao(h, 130.0)[..., None]
    finish(out, 'copper', col, h, .36 + .48 * sst(.15, .8, ver) - .1 * sc - .08 * hi + .06 * np.clip(spec(193, 1.6, 8, 200), -2, 2), px, flat=.35, flat_s=.12)

def dark(out): # dark cast and forged steel, 1.5 m tile
    px = N / 1.5; wx = spec(182, 2.4, 4, 60); wy = spec(183, 2.4, 4, 60)
    h = spec(184, 2.4, 3, 40) * .0007
    f1, f2, a, b, c, ox, oy = cells(185, 34, 34, wx * 10, wy * 10, 1, .35); h += (sst(.1, .9, f1) - .5) * .00085 * (.4 + .6 * a)
    cast = spec(186, .9, 90, 460); h += cast * .00022
    f1, f2, a, b, c, ox, oy = cells(187, 170, 170); pore = sst(.3, .06, f1) * (a > .87); h -= pore * .0006
    sc = blur(maximum_filter(scratches(188, 800, 8, 200, .2), 2, mode='wrap'), .6); h -= sc * .00028
    hi = sst(-.0001, .0004, h - blur(h, N / 50)); lo = sst(.00005, -.0004, h - blur(h, N / 70))
    col = fill((.31, .31, .34)); col = mix(col, (.27, .27, .30), sst(-.8, 1.4, spec(189, 1.9, 5, 90)) * .6); col = mix(col, (.37, .38, .43), sst(.2, 1.8, spec(190, 1.8, 6, 120))); col = mix(col, (.30, .27, .36), sst(1.0, 2.3, spec(191, 1.8, 7, 100)) * .7); col = mix(col, (.25, .31, .35), sst(1.0, 2.3, spec(192, 1.8, 8, 100)) * .7)
    rst = sst(.9, 2.0, spec(193, 1.6, 9, 260) + lo * .9 + spec(194, .8, 100, 420) * .3); col = mix(col, (.36, .26, .20), rst * .45)
    rc, d = None, None
    fl = flow(195, 4000, 100, h * 8, 1.0, .4, 1.8); col = mix(col, (.30, .22, .18), np.clip(fl - .35, 0, 1) * .4)
    f1, f2, a, b, c, ox, oy = cells(196, 10, 10, wx * 50, wy * 50); ringm = np.exp(-((f1 - .12 - .2 * b + spec(197, 1.6, 30, 200) * .012) / .012) ** 2) * (a > .55) * sst(-.5, 1, spec(198, 2, 10, 80)); col = mix(col, (.43, .39, .37), ringm * .4)
    col = mix(col, (.55, .55, .59), hi * .28 + sc * .7); col = mix(col, (.14, .12, .12), pore * .7)
    col *= (1 + .07 * np.clip(cast, -2.5, 2.5) + .05 * np.clip(spec(199, .3, 250, 480), -2.5, 2.5))[..., None] * ao(h, 150.0)[..., None]
    finish(out, 'dark', col, h, .39 + .35 * rst - .14 * sc - .1 * hi + .08 * np.clip(spec(200, 1.6, 8, 200), -2, 2) + .12 * pore, px, flat=.8, flat_s=.07)

if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for n in sys.argv[2].split(','):
        t = time.time(); size(TGT[n][0]); globals()[n](out); print(n, f'{time.time() - t:.1f}s', flush=True)
