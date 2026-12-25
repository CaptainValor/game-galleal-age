"""Draws the plant and animal parts for the Galleal Age: four pictures side by side on a transparent card.
0 blade fan (parasol tree) | 1 curled frond (ferns) | 2 hanging strands (coil tree) | 3 ribbed sail (wings and fins)."""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
S, Q = 512, 3; W = S * Q; r = np.random.default_rng(77); atlas = Image.new('RGBA', (S * 4, S))
mix = lambda a, b, t: np.array(a, float) * (1 - t) + np.array(b, float) * t
col = lambda c, k=1: tuple(int(v) for v in np.clip(np.array(c) * k, 0, 255)) + (255,)
def ramp(cs, t): t = min(max(t, 0), .9999) * (len(cs) - 1); i = int(t); return mix(cs[i], cs[i + 1], t - i)
def leaf(d, x, y, a, L, w, cs, bend=0., k=1., n=16, fat=.45):
    """A leaf in two halves, one lighter than the other, coloured from the root to the tip."""
    P = [(x, y, a)]
    for i in range(n): a += bend / n; P.append((P[-1][0] + np.cos(a) * L / n, P[-1][1] - np.sin(a) * L / n, a))
    prof = lambda t: w * (np.sin(np.pi * min(1, t ** fat * .98 + .02)) ** .9) * (1 - t * .25)
    for i in range(n):
        p, q = P[i], P[i + 1]; t = i / n; c = ramp(cs, t) * k
        for s in (-1, 1):
            f = lambda p, t: (p[0] + np.sin(p[2]) * prof(t) * s, p[1] + np.cos(p[2]) * prof(t) * s); d.polygon([p[:2], q[:2], f(q, t + 1 / n), f(p, t)], fill=col(c, .8 if s < 0 else 1.12))
        d.line([p[:2], q[:2]], fill=col(c, 1.5 if t < .8 else 1.2), width=max(1, int(w * .16)))
    return P
def fan(d):
    cs = [(34, 52, 50), (52, 92, 88), (86, 132, 116), (134, 150, 112), (176, 112, 82)]
    for i in range(38): u = (r.random() - .5) * 2; k = .5 + .75 * i / 38; leaf(d, W * (.5 + u * .03), W * .995, np.pi / 2 - u * 1.12, W * (.62 + .3 * r.random()) * (1 - abs(u) * .24), W * .024 * (.8 + .5 * r.random()), cs, -u * .5 + (r.random() - .5) * .3, k)
def frond(d):
    st = [(74, 40, 52), (112, 66, 62), (150, 96, 70)]; cs = [(36, 66, 58), (78, 122, 84), (150, 164, 98)]; x, y, a = W * .5, W * .995, np.pi / 2; P = []
    for i in range(150): # the stem goes up and rolls in at the tip
        t = i / 150; a += .002 + max(0, t - .62) ** 1.5 * .62; q = W * .0092 * (1 - t * .55); x += np.cos(a) * q; y -= np.sin(a) * q; P.append((x, y, a, t))
    for i in range(6, 146, 4):
        x, y, a, t = P[i]; L = W * .34 * np.sin(np.pi * min(1, t * 1.02 + .12)) ** .8 * (1 - t) ** .35 + 6
        for s in (-1, 1): leaf(d, x, y, a + s * (1.25 - t * .3), L * (.9 + .2 * r.random()), max(4, L * .1), cs, -s * .45, .62 + .55 * r.random())
    for i in range(1, 150): d.line([P[i - 1][:2], P[i][:2]], fill=col(ramp(st, P[i][3])), width=max(4, int(22 * (1 - P[i][3]))))
def strands(d):
    cs = [(86, 60, 70), (140, 92, 74), (196, 150, 92)]
    for i in range(30):
        x = W * (.08 + .84 * r.random()); y = 0.; L = W * (.45 + .52 * r.random()); k = .5 + .7 * i / 30; ph = r.random() * 6; n = int(L / 26)
        for j in range(n):
            t = j / n; X = x + np.sin(ph + t * 4) * 16; Y = y + L * t; d.line([(X, Y), (x + np.sin(ph + (j + 1) / n * 4) * 16, y + L * (j + 1) / n)], fill=col((92, 60, 58), k), width=4)
            s = 1 if j % 2 else -1; leaf(d, X, Y, -np.pi / 2 + s * .75, 44 * (1.15 - t * .6), 10 * (1.2 - t * .5), cs, 0, k * (.8 + .4 * r.random()), 7)
        d.ellipse([X - 11, Y + 6, X + 11, Y + 32], fill=col((226, 186, 118), .7 + .4 * k))
def sail(d):
    cs = [(92, 52, 50), (156, 92, 70), (204, 158, 118), (222, 204, 172)]; O = (W * .5, W * .99); n = 9; A = np.linspace(-.62, .62, n); R = lambda a: W * .95 * (1 - .42 * abs(a) ** 1.6)
    edge = lambda u: R(np.interp(u, range(n), A)) * (1 - .10 * np.sin(np.pi * (u % 1)) ** .8) # the edge hangs in between two ribs
    for ring in range(60, 0, -1):
        f = ring / 60; pts = [(O[0] + np.sin(np.interp(u, range(n), A)) * edge(u) * f, O[1] - np.cos(np.interp(u, range(n), A)) * edge(u) * f) for u in np.linspace(0, n - 1, 120)]; d.polygon([O] + pts, fill=col(ramp(cs, f), 1 - .16 * (ring % 7 == 0) - (.35 if f > .985 else 0)))
    for i in range(170): # veins
        u = r.random() * (n - 1); f = .15 + .8 * r.random(); a = np.interp(u, range(n), A); p = [(O[0] + np.sin(a) * edge(u) * f, O[1] - np.cos(a) * edge(u) * f)]
        for _ in range(4): f = min(.97, f + .035); a += (r.random() - .5) * .06; p.append((O[0] + np.sin(a) * W * .9 * f * (1 - .42 * abs(a) ** 1.6), O[1] - np.cos(a) * W * .9 * f * (1 - .42 * abs(a) ** 1.6)))
        d.line(p, fill=col(ramp(cs, f), .74), width=3)
    for a in A: leaf(d, O[0], O[1], np.pi / 2 - a, R(a) * .995, 9, [(70, 40, 40), (120, 74, 58), (170, 126, 92)], 0, 1, 12)
for t, f in enumerate((fan, frond, strands, sail)):
    im = Image.new('RGBA', (W, W)); f(ImageDraw.Draw(im)); A = np.asarray(im.resize((S, S), Image.LANCZOS), float).copy(); al = A[..., 3:] / 255; rgb = A[..., :3]; m = (rgb * al).sum((0, 1)) / al.sum(); fill, w = rgb * al, al.copy()
    for _ in range(24): # colour runs over the edge, so that the edges stay clean
        fill, w = [sum(np.roll(q, s, x) for s, x in ((0, 0), (1, 0), (-1, 0), (1, 1), (-1, 1))) / 5 for q in (fill, w)]
    A[..., :3] = np.where(al > .9, rgb, np.where(w > 1e-6, fill / np.maximum(w, 1e-6), m)); atlas.paste(Image.fromarray(np.clip(A, 0, 255).astype('uint8')), (S * t, 0))
atlas.save(sys.argv[1], quality=88, method=6, exact=True)
bg = Image.new('RGBA', atlas.size, (150, 170, 190, 255)); bg.alpha_composite(atlas); bg.convert('RGB').resize((1400, 350)).save(sys.argv[2])
