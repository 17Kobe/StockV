from eng import *

ROCKS = [('#c4b49a', '#9b8a72', '#6b5d4c'), ('#b8ab98', '#8f8272', '#635a4e'),
         ('#cbbd9f', '#a39274', '#74644e'), ('#ad9f8c', '#857866', '#5c5246')]
MOSS = ('#8fbf5a', '#679c45', '#467534')


def pillar(s, key, x, y, r, H, rng, haze=0.0, style='tier'):
    n = rng.randint(5, 7)
    base_j = [rng.uniform(0.7, 1.2) for _ in range(n)]
    rot = rng.uniform(0, 6.3)
    ex = rng.uniform(0.75, 1.3)
    nt = rng.randint(3, 6)
    hs = [rng.uniform(0.6, 1.4) for _ in range(nt)]
    tot = sum(hs)
    z = 0.0
    sc = 1.0
    ox = oy = 0.0
    ledges = []
    for k in range(nt):
        th = H * hs[k] / tot
        pal = mixpal(ROCKS[(k + rng.randrange(4)) % 4], '#dfe6ea', haze)
        if style == 'needle':
            s0, s1 = sc, sc * rng.uniform(0.85, 0.95)
        elif style == 'bulge':
            s0, s1 = sc, sc * rng.uniform(0.9, 1.15)
        else:
            s0, s1 = sc, sc * rng.uniform(0.88, 1.02)
        j0 = [b * (1 + rng.uniform(-0.08, 0.08)) for b in base_j]
        j1 = [b * (1 + rng.uniform(-0.08, 0.08)) for b in base_j]
        dx, dy = rng.uniform(-0.5, 0.5) * r * 0.25, rng.uniform(-0.5, 0.5) * r * 0.25
        mid = (z + th * rng.uniform(0.35, 0.65))
        smid = (s0 + s1) / 2 * rng.uniform(0.9, 1.06)
        rings = [ring(x + ox, y + oy, z, r * s0 * ex, r * s0 / ex, n, rot, j0),
                 ring(x + ox + dx / 2, y + oy + dy / 2, mid, r * smid * ex, r * smid / ex, n, rot, j1),
                 ring(x + ox + dx, y + oy + dy, z + th, r * s1 * ex, r * s1 / ex, n, rot, j1)]
        nsc = s1 * (rng.uniform(0.66, 0.78) if rng.random() < 0.35 else rng.uniform(0.9, 1.0))
        ledge = nsc < s1 * 0.85 or k == nt - 1
        s.loft(key, rings, pal, cap=True, capmat=mixpal(MOSS, '#dfe6ea', haze) if ledge else pal, jit=0.06)
        ox += dx
        oy += dy
        z += th
        if k < nt - 1 and nsc < s1 * 0.85:
            ledges.append((x + ox, y + oy, z, r * s1))
        sc = nsc
    top = (x + ox, y + oy, z, r * sc)
    pp = mixpal(PINE, '#dfe6ea', haze)
    # 柱頂松樹
    tx, ty, tz, tr = top
    for i in range(rng.randint(2, 4)):
        a = rng.uniform(0, 6.3)
        rr = tr * rng.uniform(0, 0.55)
        pine(s, key, tx + math.cos(a) * rr, ty + math.sin(a) * rr, tz - 0.1, rng.uniform(2.0, 3.2), rng, pp)
    for (lx, ly, lz, lr) in ledges:
        if rng.random() < 0.8:
            a = rng.uniform(-0.3, 1.8)
            pine(s, key, lx + math.cos(a) * lr * 0.75, ly + math.sin(a) * lr * 0.75, lz - 0.1, rng.uniform(1.4, 2.2), rng, pp)
    return top


def build():
    s = Scene(71)
    rng = s.rng
    spec = [
        (-22, -20, 3.2, 44, 0.45, 'needle'), (-10, -26, 4.5, 52, 0.45, 'tier'), (4, -24, 3.0, 38, 0.45, 'bulge'),
        (16, -22, 4.0, 47, 0.45, 'tier'), (28, -18, 2.8, 34, 0.45, 'needle'),
        (-26, -6, 4.8, 30, 0.15, 'tier'), (-13, -10, 2.4, 40, 0.15, 'needle'), (-1, -8, 5.6, 34, 0.12, 'bulge'),
        (12, -8, 3.0, 28, 0.15, 'tier'), (24, -4, 4.2, 42, 0.12, 'tier'),
        (-16, 8, 3.6, 22, 0, 'bulge'), (-3, 10, 2.6, 30, 0, 'needle'), (10, 8, 4.4, 24, 0, 'tier'), (20, 14, 2.4, 16, 0, 'needle'),
    ]
    for (x, y, r, H, hz, st) in spec:
        pillar(s, (0, x + y), x, y, r * 1.35, H * 0.85, rng, hz, st)
    # 雲霧：柱腳一整片雲海，山腰幾縷薄雲（緩慢飄移）
    for i, dd in enumerate((-36, -20, -4, 12, 26, 36)):
        g = s.sub()
        us = sorted(rng.uniform(-26, 26) for _ in range(5 if dd > 20 else 4))
        for u in us:
            px, py = P((dd / 2 + u, dd / 2 - u, rng.uniform(1, 6)))
            cloud(g, (0,), px, py, rng.uniform(12, 20), rng)
        s.group((0, dd + 5), g, anim_tr('0 0;3 0.6;0 0;-3 -0.6;0 0', 12 + i * 1.5, i * 1.3))
    for (xx, yy, zz, w, b) in [(-8, -14, 22, 12, 0), (14, -2, 18, 10, 3), (-18, 2, 14, 9, 6)]:
        g = s.sub()
        px, py = P((xx, yy, zz))
        cloud(g, (0,), px, py, w, rng, '#ffffff', '#e6eef4', 0.85)
        s.group((0, xx + yy + 3), g, anim_tr('0 0;4 0;0 0', 10, b))
    return s.svg('張家界石柱（2.5D，低多邊形）：湖南武陵源一根根高聳的石英砂岩石柱，每根粗細、高矮、斷面與節理都不一樣：有細長的針柱、中段鼓起的胖柱、一節一節往上收的階梯柱，各節岩色深淺不同、略為歪斜，節理平台上長出青苔與小松，柱頂長著松樹；遠處石柱隱在霧裡變淡，柱腳是一片雲海、山腰飄著薄雲，雲霧慢慢飄移（動畫）。光源左上，不描邊')
