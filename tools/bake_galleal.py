"""Bakes tileable textures for the Galleal Age. Everything is computed here; no photographs are used.
Each material gives two files: NAME_a.webp (colour detail, mean 0.5) and NAME_n.webp (normal x, normal y, roughness)."""
import sys, os
import numpy as np
from PIL import Image, ImageDraw
from concurrent.futures import ProcessPoolExecutor
N = 1024
OUT = sys.argv[1]
fx = np.fft.fftfreq(N) * N; KX, KY = np.meshgrid(fx, fx); KR = np.hypot(KX, KY); KR[0, 0] = 1
def norm(h): h = h - h.min(); return h / h.max()
def std(h): return (h - h.mean()) / (h.std() + 1e-9)
def spec(seed, beta=2.0, lo=2, hi=400, ax=1.0, ay=1.0):
    r = np.random.default_rng(seed); w = np.fft.fft2(r.standard_normal((N, N))); k = np.hypot(KX * ay, KY * ax); k[0, 0] = 1
    return std(np.real(np.fft.ifft2(w * k ** (-beta / 2 - .5) * (k >= lo) * np.exp(-(k / hi) ** 2))))
def blur(h, s): return np.real(np.fft.ifft2(np.fft.fft2(h) * np.exp(-2 * (np.pi * KR * s / N) ** 2)))
def samp(h, x, y):
    x = x % N; y = y % N; i = np.floor(x).astype(int); j = np.floor(y).astype(int); u = x - i; v = y - j; a = (i + 1) % N; b = (j + 1) % N; i %= N; j %= N
    if h.ndim == 3: u = u[..., None]; v = v[..., None]
    return (h[j, i] * (1 - u) + h[j, a] * u) * (1 - v) + (h[b, i] * (1 - u) + h[b, a] * u) * v
Y, X = np.mgrid[0:N, 0:N].astype(float)
def warp(h, dx, dy): return samp(h, X + dx, Y + dy)
def worley(seed, n, ny=None, dx=0, dy=0, plane=False):
    """Tileable cells: distance to nearest and second nearest point, cell id, and tilted facet height."""
    ny = ny or n; r = np.random.default_rng(seed); px = r.random((ny, n)); py = r.random((ny, n)); idv = r.random((ny, n)); tx = r.normal(size=(ny, n)); ty = r.normal(size=(ny, n))
    u = ((X + dx) % N) / N * n; v = ((Y + dy) % N) / N * ny; cu = np.floor(u).astype(int); cv = np.floor(v).astype(int); f1 = np.full((N, N), 9.); f2 = f1.copy(); ids = np.zeros((N, N)); pl = np.zeros((N, N))
    for j in range(-2, 3):
        for i in range(-2, 3):
            a = (cu + i) % n; b = (cv + j) % ny; qx = cu + i + px[b, a] - u; qy = cv + j + py[b, a] - v; d = np.hypot(qx, qy); m = d < f1; f2 = np.where(m, f1, np.minimum(f2, d)); f1 = np.where(m, d, f1); ids = np.where(m, idv[b, a], ids); pl = np.where(m, tx[b, a] * qx + ty[b, a] * qy, pl)
    return f1, f2, ids, pl
def sst(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def ao(h, k=1.0): # cavity light at three sizes
    o = np.zeros_like(h)
    for s, w in ((3, .5), (10, .8), (34, 1.)): o += np.clip(blur(h, s) - h, 0, None) * w
    return 1 / (1 + o * k)
def mixc(a, b, t): t = np.clip(t, 0, 1)[..., None]; return np.asarray(a, float) * (1 - t) + np.asarray(b, float) * t
def save(name, col, h, rough, px_m, bump=1.0):
    """h in metres, px_m = pixels in one metre."""
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * px_m / 2 * bump; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * px_m / 2 * bump; l = np.sqrt(gx * gx + gy * gy + 1)
    n = np.dstack([-gx / l * .5 + .5, -gy / l * .5 + .5, np.clip(rough, 0, 1)]); m = col.mean((0, 1)); c = np.clip(col / m.mean() * .42, 0, 1)
    Image.fromarray((c * 255).astype('uint8')).save(f'{OUT}/{name}_a.webp', quality=84, method=6); Image.fromarray((n * 255).astype('uint8')).save(f'{OUT}/{name}_n.webp', quality=88, method=6)
    lam = np.clip((-gx * -.5 - gy * -.55 + .7) / l, 0, 1.3); Image.fromarray((np.clip(c * (.18 + lam[..., None] * 1.05), 0, 1) ** .8 * 255).astype('uint8')).resize((512, 512)).save(f'{OUT}/_p_{name}.png')

def facets(seed, scales=((5, .5), (11, .26), (23, .12), (47, .05)), sy=1.0, wamp=26):
    a = spec(seed, 2.2, 1, 60) * wamp; b = spec(seed + 1, 2.2, 1, 60) * wamp; h = np.zeros((N, N)); cr = np.zeros((N, N))
    for i, (n, w) in enumerate(scales):
        f1, f2, idv, pl = worley(seed + 10 + i, n, max(2, int(n * sy)), a / (i + 1), b / (i + 1)); h += w * (idv - .5 + pl * .7); cr = np.maximum(cr, sst(.07, 0, f2 - f1) * w * 2)
    return h, np.clip(cr, 0, 1)

def cliff(): # weathered layered stone, 4 m tile, vertical = image y
    s = spec(1, 1.8, 1, 200); wv = spec(2, 2.4, 1, 12); lay = Y / N * 9 + wv * .2 + s * .05 + spec(17, 2.2, 3, 40, .5, 2) * .1; k = np.floor(lay); fr = lay - k; rr = np.random.default_rng(3); hd = rr.random(9)[(k % 9).astype(int)]
    ledge = (1 - sst(.55, 1, fr) * .8) * sst(0, .22, fr) * (.15 + .85 * hd) * (.55 + .45 * norm(spec(18, 2, 1, 14))); f, cr = facets(5, ((5, .6), (11, .36), (23, .2), (49, .1), (90, .05)), .62, 40); er = np.abs(spec(8, 1.9, 2, 90, 1, .22)); run = np.exp(-er * 3)
    h = ledge * .13 + f * .2 + s * .03 - cr * .012 + spec(9, 1.1, 40, 420) * .008 - run * .03; h -= blur(h, 260); o = ao(h, 6)
    c = mixc((.60, .48, .35), (.44, .37, .31), sst(-1, 1.2, spec(11, 2.2, 1, 40))); c = mixc(c, (.52, .30, .17), sst(.5, 1.9, spec(12, 2, 2, 60)) * .4); c = mixc(c, (.74, .66, .54), hd * .5); c *= (.72 + .32 * norm(s))[..., None]; c = mixc(c, (.16, .13, .11), run * .3 + cr * .14); li = sst(1.15, 1.7, spec(14, 1.2, 8, 200)); c = mixc(c, (.62, .62, .52), li * .6)
    save('cliff', c * o[..., None] ** 1.3, h, .86 + .1 * norm(s) - .2 * run * .3, N / 4)
def rock(): # broken grey rock, 3 m tile
    f, cr = facets(21, ((4, .5), (9, .32), (20, .16), (43, .08), (80, .035)), 1, 34); s = spec(24, 1.6, 2, 300); h = f * .2 + s * .02 - cr * .025 + spec(25, .9, 60, 450) * .005; h -= blur(h, 260); o = ao(h, 10)
    c = mixc((.45, .43, .40), (.33, .30, .28), sst(-1, 1, spec(26, 2, 1, 50))); c = mixc(c, (.47, .36, .25), sst(.7, 1.8, spec(27, 2, 2, 40)) * .6); c = mixc(c, (.66, .64, .59), sst(1.3, 2, spec(28, 1.2, 10, 220)) * .5); c *= (.75 + .4 * norm(spec(29, 1, 20, 400)))[..., None]; c = mixc(c, (.16, .15, .13), cr * .3)
    save('rock', c * o[..., None] ** 1.3, h, .8 + .16 * norm(s), N / 3)
def sand(): # 2 m tile
    r = np.random.default_rng(31); w = spec(32, 2.6, 1, 9); rip = np.sin((Y / N * 17 + X / N * 2 + w * .9) * 2 * np.pi); rip = np.where(rip > 0, rip, rip * .6); g = r.standard_normal((N, N)); g = std(blur(g, .8)); h = rip * .006 * (.5 + .5 * norm(spec(33, 2.4, 1, 8))) + g * .0011 + spec(34, 2, 2, 60) * .006; pb = np.zeros((N, N)); pid = np.zeros((N, N))
    for sd, n, th in ((35, 26, .2), (36, 58, .24)):
        f1, _, idv, _ = worley(sd, n); R = (idv - .72) * 1.2; m = f1 < R; pb = np.where(m, np.maximum(pb, np.sqrt(np.clip(R * R - f1 * f1, 0, None)) * 2 / n * .6), pb); pid = np.where(m, idv, pid)
    h = h + pb; o = ao(h, 60); c = mixc((.78, .66, .48), (.66, .53, .37), sst(-1, 1, spec(37, 1.8, 1, 60))); c *= (.86 + .1 * np.clip(g, -2, 2))[..., None]; c = mixc(c, (.42, .39, .36), (pb > 0) * (.5 + .5 * np.sin(pid * 90))); c = mixc(c, (.9, .87, .8), (pb > 0) * (np.sin(pid * 333) > .6))
    save('sand', c * o[..., None], h, .93 - (pb > 0) * .25, N / 2)
def grass(): # soil with short blades drawn one by one, 1.6 m tile
    r = np.random.default_rng(41); S = 1024; im = Image.new('RGB', (S, S), (62, 50, 34)); hm = Image.new('L', (S, S), 20); so = spec(42, 1.6, 3, 200); a = np.asarray(im, float) * (.8 + .22 * so[..., None]); im = Image.fromarray(np.clip(a, 0, 255).astype('uint8')); d = ImageDraw.Draw(im); dh = ImageDraw.Draw(hm); den = norm(spec(43, 2.4, 1, 10)); PAL = [(98, 112, 48), (120, 128, 58), (74, 94, 42), (142, 134, 74), (88, 104, 60), (158, 142, 90), (60, 82, 40)]
    n = 46000
    for i in range(n):
        x, y = r.random(2) * S; lv = i / n
        if den[int(y), int(x)] < .3 * r.random() + .12: continue
        L = (10 + 34 * r.random()) * (.6 + .5 * lv); an = r.random() * 6.283; bend = (r.random() - .5) * 1.4; pts = [(x, y)]
        for k in range(4): an += bend / 4; pts.append((pts[-1][0] + np.cos(an) * L / 4, pts[-1][1] + np.sin(an) * L / 4))
        c = np.array(PAL[r.integers(0, 7)]) * (.42 + .75 * lv) * (.8 + .4 * r.random()); w = 1 + int(r.random() * 2.6)
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                if -60 < x + ox < S + 60 and -60 < y + oy < S + 60:
                    q = [(p[0] + ox, p[1] + oy) for p in pts]; d.line(q[:4], fill=tuple(int(v) for v in c), width=w); d.line(q[2:], fill=tuple(int(min(255, v * 1.12)) for v in c), width=max(1, w - 1)); dh.line(q, fill=int(50 + 200 * lv), width=w)
    c = np.asarray(im, float) / 255; h = blur(np.asarray(hm, float) / 255, .7) * .022; save('grass', c * (ao(h, 34)[..., None]), h, .82 + .1 * den, N / 1.6, .8)
def stone(): # dressed stone, fine and pitted, 2 m tile
    s = spec(51, 1.7, 1, 300); f1, _, idv, _ = worley(52, 60); pit = sst(.26, .05, f1) * (idv > .7); g = spec(53, .7, 90, 480); ch = np.abs(spec(54, 1.5, 6, 200, 1, .35)); chis = np.exp(-ch * 7) * sst(-.4, .8, spec(55, 2, 2, 12)); h = s * .003 - pit * .007 + g * .0009 - chis * .002; o = ao(h, 90); c = mixc((.68, .61, .5), (.55, .48, .39), sst(-1, 1.2, spec(56, 2, 1, 30))); c *= (.86 + .07 * g)[..., None]; c = mixc(c, (.34, .29, .23), sst(.8, 2, spec(57, 1.9, 1, 60, 1, .3)) * .55 + pit * .5); c = mixc(c, (.5, .5, .36), sst(1.1, 1.9, spec(58, 1.4, 5, 200)) * .5)
    save('stone', c * o[..., None], h, .74 + .12 * norm(s) + .1 * pit, N / 2)
def masonry(): # big fitted blocks, 4 m tile, vertical = image y
    r = np.random.default_rng(61); H = np.zeros((N, N)); idb = np.zeros((N, N)); ed = np.full((N, N), 99.); w1 = spec(62, 2.2, 3, 60) * 2.2; w2 = spec(63, 2.2, 3, 60) * 2.2; xx = (X + w1) % N; yy = (Y + w2) % N; rows = [0, 158, 300, 470, 610, 760, 880, 1024]
    for j in range(7):
        a, b = rows[j], rows[j + 1]; n = r.integers(3, 6); cut = np.sort((np.arange(n) + r.random(n) * .62) / n * N); m = (yy >= a) & (yy < b); k = np.searchsorted(cut, xx) ; lo = np.where(k > 0, cut[np.clip(k - 1, 0, n - 1)], cut[-1] - N); hi = np.where(k < n, cut[np.clip(k, 0, n - 1)], cut[0] + N); e = np.minimum(np.minimum(xx - lo, hi - xx), np.minimum(yy - a, b - yy)); ed = np.where(m, e, ed); v = r.random(n + 1); v[n] = v[0]; idb = np.where(m, v[k], idb)
    chip = spec(64, 1.6, 8, 160) * 3.2; e = ed + chip; prof = sst(0, 10, e); f, cr = facets(65, ((9, .3), (21, .16), (46, .07)), 1, 12); s = spec(67, 1.6, 2, 300); tilt = (idb - .5) * .03; h = prof * .036 + tilt * prof + f * .03 * prof + s * .004 - cr * .008; o = ao(h, 22)
    c = mixc((.60, .56, .48), (.46, .43, .38), idb); c *= (.8 + .3 * norm(s))[..., None]; c = mixc(c, (.27, .25, .2), (1 - prof) * .55); st = sst(.5, 1.8, spec(68, 1.9, 1, 80, 1, .2)); c = mixc(c, (.24, .23, .19), st * .5); mo = sst(.55, 1.5, spec(69, 1.6, 3, 160) + (1 - prof) * .9); c = mixc(c, (.34, .42, .2), mo * .4)
    save('masonry', c * o[..., None] ** 1.2, h + mo * .004, .8 + .14 * mo, N / 4)
def iron(): # riveted sea plates with rust runs, 3 m tile
    r = np.random.default_rng(71); s = spec(72, 1.6, 1, 300); p = std(spec(73, 1.9, 2, 200) + .7 * spec(74, 2, 1, 40, 1, .16)); rust = sst(-.1, 1.5, p); sc = sst(.1, .3, p) * sst(.6, .3, p) * .6; pits = np.clip(spec(75, .9, 30, 420) - .9, 0, None) * rust; h = -rust * .0022 + sc * .0028 - pits * .0016 + s * .0012; c = mixc((.23, .235, .24), (.30, .29, .27), norm(s)); c = mixc(c, (.31, .2, .14), rust); c = mixc(c, (.43, .28, .17), rust * sst(.2, 1.6, spec(76, 1.2, 8, 260))); c = mixc(c, (.16, .08, .05), rust * sst(.6, 1.8, spec(77, 1.5, 4, 200)))
    for x0 in (0, N // 2):
        d = np.abs((X - x0 + N / 2) % N - N / 2); h -= sst(5, 1, d) * .006; c = mixc(c, (.1, .06, .04), sst(7, 1, d) * .8)
        for y0 in np.arange(16) * 64 + 32:
            for off in (-22, 22):
                q = np.hypot((X - x0 - off + N / 2) % N - N / 2, (Y - y0 + N / 2) % N - N / 2); h += np.sqrt(np.clip(1 - (q / 8.5) ** 2, 0, None)) * .011; c = mixc(c, (.13, .07, .05), sst(13, 9, q) * sst(7, 9.5, q) * .7)
    d = np.abs((Y + N / 2) % N - N / 2); h -= sst(5, 1, d) * .006; c = mixc(c, (.1, .06, .04), sst(7, 1, d) * .8); save('iron', c * ao(h, 60)[..., None], h, .42 + .5 * rust - .1 * norm(s), N / 3)
def metal(name, seed, base, base2, tar, tar2, rough, amt, sy=.35): # beaten metal with patina, 1.5 m tile
    s = spec(seed, 1.9, 1, 260); f1, _, _, _ = worley(seed + 1, 22); dent = sst(.6, 0, f1); p = std(spec(seed + 2, 1.8, 1, 260) + .8 * spec(seed + 3, 1.9, 1, 60, 1, sy)); pt = sst(amt, amt + 1.9, p); sc = np.zeros((N, N)); r = np.random.default_rng(seed + 4); im = Image.new('L', (N, N), 0); d = ImageDraw.Draw(im)
    for i in range(900): x, y = r.random(2) * N; a = r.random() * 6.283; L = 10 + r.random() ** 3 * 160; d.line([(x, y), (x + np.cos(a) * L, y + np.sin(a) * L)], fill=int(60 + 190 * r.random()), width=1)
    sc = np.asarray(im, float) / 255; h = -dent * .0016 + s * .0008 + pt * (.0009 + .0005 * spec(seed + 5, 1, 30, 420)) - sc * .0003; c = mixc(base, base2, norm(s)); c *= (1 + sc * .16)[..., None]; c = mixc(c, tar, pt * (.75 + .25 * norm(spec(seed + 6, 1.3, 4, 200)))); c = mixc(c, tar2, pt * sst(.3, 1.6, spec(seed + 7, 1.5, 3, 200)) * .8); save(name, c * ao(h, 90)[..., None], h, rough + .5 * pt + .1 * spec(seed + 8, 1.4, 3, 200) * .5 - sc * .04, N / 1.5)
def wood(): # weathered planks along image x, 2 m tile
    r = np.random.default_rng(91); n = 8; pw = N // n; k = (Y // pw).astype(int); off = r.integers(0, N, n)[k]; g = spec(92, 1.5, 2, 420, .06, 1); w = spec(93, 2.2, 1, 30, .25, 1) * 16; gr = samp(g, X + off, Y + w); ring = np.sin((samp(spec(94, 2.4, 1, 16, .12, 1), X + off, Y) * 3.2) * 5) ; e = np.minimum(Y % pw, pw - Y % pw); gap = sst(6, 1.5, e + gr * .8); crack = np.exp(-np.abs(samp(spec(95, 1.6, 2, 200, .05, 1), X + off, Y)) * 16) * sst(.3, 1.3, spec(96, 2, 1, 20)); h = gr * .0016 + ring * .0009 - gap * .02 - crack * .005 + (r.random(n)[k] - .5) * .006; tone = r.random(n)[k]; c = mixc((.52, .42, .31), (.38, .29, .2), tone); c = mixc(c, (.58, .54, .47), sst(-.4, 1.4, spec(97, 1.9, 1, 60, .3, 1)) * .75); c *= (.84 + .13 * gr + .06 * ring)[..., None]; c = mixc(c, (.09, .07, .05), np.clip(gap + crack * .8, 0, 1)); save('wood', np.clip(c, .02, 1) * ao(h, 50)[..., None], h, .84 - .05 * gr, N / 2)
def bark(): # deep fissures along image y, 2 m tile
    a = spec(101, 2.2, 1, 50, 1, .3) * 36; f1, f2, idv, pl = worley(102, 11, 2, a, spec(103, 2, 1, 30) * 40); g1, g2, _, _ = worley(104, 27, 8, a * .8, 0); rid = sst(0, .42, f2 - f1); r2 = sst(0, .4, g2 - g1); fib = spec(105, 1.4, 3, 420, 1, .1); h = rid * .035 * (.6 + .6 * idv) + r2 * .012 + fib * .005; o = ao(h, 24); c = mixc((.35, .28, .23), (.5, .41, .33), rid * .6 + r2 * .25 + fib * .07); c = mixc(c, (.6, .5, .4), sst(.2, 1.6, fib) * rid * .5); c = mixc(c, (.4, .42, .28), sst(1, 1.8, spec(107, 1.5, 3, 160)) * .45); save('bark', c * o[..., None] ** .6, h, .9 - .06 * rid, N / 2)
def moss(): # 1.2 m tile
    f1, _, idv, _ = worley(111, 48); g1, _, _, _ = worley(112, 110); s = spec(113, 1.8, 2, 200); h = sst(.8, 0, f1) * .012 + sst(.7, 0, g1) * .006 + s * .004; c = mixc((.2, .26, .1), (.42, .47, .2), norm(sst(.8, 0, g1) + s * .3)); c = mixc(c, (.5, .44, .22), sst(1, 2, spec(114, 1.8, 2, 80)) * .6); save('moss', c * ao(h, 50)[..., None], h, .95 + 0 * s, N / 1.2)
def water(): # wind sea: tileable height field from a wave spectrum
    out = []
    for sd, kp, ang in ((121, 5, .5), (131, 9, 2.0)):
        r = np.random.default_rng(sd); w = np.fft.fft2(r.standard_normal((N, N))); th = np.arctan2(KY, KX) - ang; P = np.exp(-1.25 * (kp / KR) ** 2) / KR ** 3.4 * (.12 + np.cos(th) ** 2 * (np.cos(th) > 0)) * np.exp(-(KR / 230) ** 2); h = std(np.real(np.fft.ifft2(w * np.sqrt(P)))); out.append(h)
    h = out[0] - .16 * out[0] ** 2 + .22 * np.abs(out[0]); h2 = out[1]; enc = lambda q: ((np.roll(q, -1, 1) - np.roll(q, 1, 1)), (np.roll(q, -1, 0) - np.roll(q, 1, 0))); a = enc(h); b = enc(h2); k = .5 / max(np.percentile(np.abs(a[0]), 99.7), np.percentile(np.abs(b[0]), 99.7)); Image.fromarray((np.clip(np.dstack([a[0] * k + .5, a[1] * k + .5, norm(h)]), 0, 1) * 255).astype('uint8')).save(f'{OUT}/sea_n.webp', quality=92, method=6)
    f1, f2, _, _ = worley(140, 14, 14, spec(141, 2, 1, 30) * 26, spec(142, 2, 1, 30) * 26); g1, g2, _, _ = worley(143, 34, 34, spec(144, 2, 1, 40) * 12, 0); fo = np.clip(sst(.2, .0, f2 - f1) * .8 + sst(.24, 0, g2 - g1) * .6, 0, 1) * norm(spec(145, 1.6, 2, 100)); c1, _, _, _ = worley(146, 6); c2, _, _, _ = worley(147, 13); c3, _, _, _ = worley(148, 28); cl = 1 - (c1 * .6 + c2 * .28 + c3 * .14); Image.fromarray((np.dstack([norm(spec(149, 1.9, 1, 200)), norm(cl), norm(fo)]) * 255).astype('uint8')).save(f'{OUT}/noise.webp', quality=92, method=6)
def cards(): # plants on transparent cards, 4 kinds side by side
    S = 512; r = np.random.default_rng(151); atlas = Image.new('RGBA', (S * 4, S), (0, 0, 0, 0)); Q = 2
    def blade(d, x, y, a, L, w, c0, c1, bend, n=9):
        p = [(x, y)]
        for k in range(n): a += bend / n; p.append((p[-1][0] + np.cos(a) * L / n, p[-1][1] - np.sin(a) * L / n))
        for k in range(n):
            t = k / n; c = tuple(int(c0[i] * (1 - t) + c1[i] * t) for i in range(3)) + (255,); ww = max(1, w * (1 - t) ** .7); d.line([p[k], p[k + 1]], fill=c, width=int(round(ww))); d.ellipse([p[k][0] - ww / 2, p[k][1] - ww / 2, p[k][0] + ww / 2, p[k][1] + ww / 2], fill=c)
        return p
    for t in range(4):
        im = Image.new('RGBA', (S * Q, S * Q), (0, 0, 0, 0)); d = ImageDraw.Draw(im); W = S * Q
        if t < 2: # grass: green, dry
            for i in range(95 if t == 0 else 70):
                x = W * (.5 + (r.random() - .5) * .62); s = .45 + .75 * r.random(); L = W * (.35 + .55 * r.random()) * (1 - abs(x / W - .5) * .7); k = i / 95; c0 = np.array((78, 88, 46) if t == 0 else (112, 98, 60)) * (.65 + .6 * k); c1 = np.array((176, 182, 108) if t == 0 else (218, 200, 146)) * (.6 + .5 * k); blade(d, x, W, np.pi / 2 - (x / W - .5) * 1.5 + (r.random() - .5) * .35, L, 7 + 7 * r.random(), c0, c1, -(x / W - .5) * 2.4 + (r.random() - .5) * 1.1)
                if t == 1 and r.random() < .3:
                    pass
        elif t == 2: # needle branch, stem along +x from the left
            def twig(x, y, a, L, lv):
                p = blade(d, x, y, a, L, 13 if lv == 0 else 6, (70, 48, 32), (84, 66, 40), (r.random() - .5) * .3, 14)
                for k in range(1, 15):
                    q = p[k]
                    if lv == 0 and k % 1 == 0 and k < 14:
                        for s in (-1, 1): twig(q[0], q[1], a + s * (.85 + r.random() * .3), L * .42 * (1 - k / 16) + 20, 1)
                    else:
                        for s in (-1, 1):
                            for m in range(4): c = np.array((62, 82, 52)) * (.65 + .8 * r.random()); u = r.random(); o = (p[k - 1][0] * u + q[0] * (1 - u), p[k - 1][1] * u + q[1] * (1 - u)); blade(d, o[0], o[1], a + s * (.5 + r.random() * .7), 26 + 14 * r.random(), 4, c * .7, c * 1.35 + 8, 0, 2)
            twig(8, W * .5, 0, W * .94, 0)
        else: # broad leaves
            for i in range(230):
                a = r.random() * 6.283; R = np.sqrt(r.random()) * W * .4; x = W / 2 + np.cos(a) * R; y = W / 2 + np.sin(a) * R; b = r.random() * 6.283; L = W * .075 * (.7 + .6 * r.random()); c = np.array([(150, 86, 40), (176, 116, 50), (112, 84, 40), (132, 62, 34)][r.integers(0, 4)]) * (.45 + .75 * i / 230); w = L * .3; pts = [(x + np.cos(b) * L * u * 2 - np.sin(b) * w * np.sin(np.pi * u) ** .8 * s, y + np.sin(b) * L * u * 2 + np.cos(b) * w * np.sin(np.pi * u) ** .8 * s) for s, us in ((1, np.linspace(0, 1, 9)), (-1, np.linspace(1, 0, 9))) for u in us]; d.polygon(pts, fill=tuple(int(v) for v in c) + (255,)); d.line([(x, y), (x + np.cos(b) * L * 2, y + np.sin(b) * L * 2)], fill=tuple(int(v * .7) for v in c) + (255,), width=3)
        A = np.asarray(im.resize((S, S), Image.LANCZOS), float).copy(); al = A[..., 3:] / 255; rgb = A[..., :3]; m = (rgb * al).sum((0, 1)) / al.sum()
        fill = rgb * al; wsum = al.copy() # bleed colour outside the shape so that edges stay clean
        for _ in range(24): fill = (fill + np.roll(fill, 1, 0) + np.roll(fill, -1, 0) + np.roll(fill, 1, 1) + np.roll(fill, -1, 1)); wsum = (wsum + np.roll(wsum, 1, 0) + np.roll(wsum, -1, 0) + np.roll(wsum, 1, 1) + np.roll(wsum, -1, 1)); z = np.maximum(wsum.max(), 1); fill /= z; wsum /= z
        ex = np.where(wsum > 1e-6, fill / np.maximum(wsum, 1e-6), m); A[..., :3] = np.where(al > .9, rgb, ex); atlas.paste(Image.fromarray(np.clip(A, 0, 255).astype('uint8')), (S * t, 0))
    atlas.save(f'{OUT}/plants.webp', quality=88, method=6, exact=True); bg = Image.new('RGBA', atlas.size, (150, 170, 190, 255)); bg.alpha_composite(atlas); bg.convert('RGB').resize((1024, 256)).save(f'{OUT}/_p_plants.png')
def brass(): metal('brass', 161, (.74, .57, .32), (.62, .46, .24), (.33, .25, .15), (.27, .29, .22), .24, .35)
def copper(): metal('copper', 171, (.36, .27, .21), (.29, .22, .18), (.32, .43, .38), (.47, .56, .50), .36, -.7, .22)
def dark(): metal('dark', 181, (.30, .30, .32), (.22, .22, .24), (.27, .2, .16), (.17, .13, .11), .38, .6)
def run(n): globals()[n](); return n
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); J = sys.argv[2].split(',') if len(sys.argv) > 2 else ['cards', 'grass', 'cliff', 'rock', 'sand', 'stone', 'masonry', 'iron', 'brass', 'copper', 'dark', 'wood', 'bark', 'moss', 'water']
    with ProcessPoolExecutor(5) as ex:
        for n in ex.map(run, J): print(n, end=' ', flush=True)
