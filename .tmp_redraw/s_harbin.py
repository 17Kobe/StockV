from eng import *

ICE = [('#f2fbff', '#c6ebf8', '#93cfe8'), ('#eef6ff', '#c3dcf7', '#8fb4e6'), ('#f0fff9', '#c2f0e3', '#8cd3c4'),
       ('#f8f0ff', '#dccbf6', '#ad97e0')]
GLOW = ['#ff7ad9', '#7aa8ff', '#6ff2d0', '#ffd36b', '#b78cff']


def brick_box(s, key, x, y, z, dx, dy, dz, pal, rng, bh=1.4, bw=2.2):
    """冰磚牆：正面、側面切成一塊塊、亮度略有差異"""
    s.box(key, x, y, z, dx, dy, dz, pal)
    k = key + (300,)
    rows = max(1, int(round(dz / bh)))
    for r in range(rows):
        z0 = z + r * dz / rows
        z1 = z0 + dz / rows
        off = (bw / 2) if r % 2 else 0
        u = -off
        while u < dx - 0.01:
            a, b = max(0, u) + 0.08, min(dx, u + bw) - 0.08
            if b - a > 0.2:
                s.face(k, [(x + a, y + dy + 0.01, z0 + 0.08), (x + b, y + dy + 0.01, z0 + 0.08), (x + b, y + dy + 0.01, z1 - 0.08), (x + a, y + dy + 0.01, z1 - 0.08)],
                       pal, out=(x + a, y, z0), jit=0.05)
            u += bw
        u = -off
        while u < dy - 0.01:
            a, b = max(0, u) + 0.08, min(dy, u + bw) - 0.08
            if b - a > 0.2:
                s.face(k, [(x + dx + 0.01, y + a, z0 + 0.08), (x + dx + 0.01, y + b, z0 + 0.08), (x + dx + 0.01, y + b, z1 - 0.08), (x + dx + 0.01, y + a, z1 - 0.08)],
                       pal, out=(x, y + a, z0), jit=0.05)
            u += bw


def crenel(s, key, x, y, z, dx, dy, pal, step=1.6):
    k = key + (400,)
    n = int(dx / step)
    for i in range(n):
        if i % 2 == 0:
            s.box(k, x + i * step, y + dy - 0.8, z, step, 0.8, 0.9, pal)
    n = int(dy / step)
    for i in range(n):
        if i % 2 == 0:
            s.box(k, x + dx - 0.8, y + i * step, z, 0.8, step, 0.9, pal)


def spire(s, key, cx, cy, z, r, h, pal, n=8):
    s.loft(key + (500,), [ring(cx, cy, z, r, r, n, 0.2), [(cx, cy, z + h)] * n], pal, cap=False)


def onion(s, key, cx, cy, z, r, pal, n=8):
    prof = [(0.55, 0), (1.0, 0.35), (1.05, 0.7), (0.8, 1.05), (0.35, 1.4), (0.0, 1.9)]
    rings = [ring(cx, cy, z + v * r, max(u, 0.001) * r, max(u, 0.001) * r, n, 0.2) for u, v in prof]
    s.loft(key + (500,), rings, pal, cap=False)


def glow_overlay(s, key, faces, colors, dur, begin):
    g = s.sub()
    for f in faces:
        g.add2((0,), [P(p) for p in f], None, exp=0.0)
    s.group(key + (800,), g, anim('fill', ';'.join(colors + [colors[0]]), dur, begin), ' fill="%s" opacity="0.32"' % colors[0])


def box_faces(x, y, z, dx, dy, dz):
    return [[(x, y + dy, z), (x + dx, y + dy, z), (x + dx, y + dy, z + dz), (x, y + dy, z + dz)],
            [(x + dx, y, z), (x + dx, y + dy, z), (x + dx, y + dy, z + dz), (x + dx, y, z + dz)]]


def tower(s, key, x, y, w, h, pal, rng, top='spire', gi=0):
    brick_box(s, key, x, y, 0, w, w, h, pal, rng)
    crenel(s, key, x, y, h, w, w, pal)
    c = (x + w / 2, y + w / 2)
    s.box(key + (450,), c[0] - w * 0.32, c[1] - w * 0.32, h, w * 0.64, w * 0.64, 2.2, pal)
    if top == 'spire':
        spire(s, key, c[0], c[1], h + 2.2, w * 0.45, w * 1.6, ICE[(gi + 1) % 4])
    else:
        onion(s, key, c[0], c[1], h + 2.2, w * 0.42, ICE[(gi + 3) % 4])
    cols = GLOW[gi % 5:] + GLOW[:gi % 5]
    glow_overlay(s, key, box_faces(x, y, 0, w, w, h), cols, 6 + gi, gi * 0.8)


def build():
    s = Scene(19)
    rng = s.rng
    # 影子
    s.add2((0, -100), [P(p) for p in [(-12, -12, 0), (20, -12, 0), (24, -6, 0), (24, 22, 0), (16, 22, 0), (-12, 18, 0)]], SHADOW, 0.2)
    # 主堡：三層往上收
    tiers = [(-8, -8, 16, 12), (-5.5, -5.5, 11, 9), (-3.5, -3.5, 7, 7)]
    z = 0
    key = (1, 0)
    for i, (x, y, w, h) in enumerate(tiers):
        pal = ICE[i % 2]
        brick_box(s, key + (i,), x, y, z, w, w, h, pal, rng)
        crenel(s, key + (i,), x, y, z + h, w, w, pal)
        glow_overlay(s, key + (i,), box_faces(x, y, z, w, w, h), GLOW[i:] + GLOW[:i], 7, i * 1.2)
        # 拱門／拱窗（深藍半透明）
        aw = w * 0.22
        ax = x + w / 2 - aw / 2
        ah = h * (0.55 if i == 0 else 0.4)
        arch = [(ax, y + w + 0.03, z), (ax + aw, y + w + 0.03, z), (ax + aw, y + w + 0.03, z + ah), (ax + aw * 0.8, y + w + 0.03, z + ah + aw * 0.35),
                (ax + aw / 2, y + w + 0.03, z + ah + aw * 0.5), (ax + aw * 0.2, y + w + 0.03, z + ah + aw * 0.35), (ax, y + w + 0.03, z + ah)]
        if i > 0:
            arch = [(p[0], p[1], p[2] + h * 0.25) for p in arch]
        s.face(key + (i, 350), arch, '#3d6fa8', out=(ax, y, z), op=0.75)
        z += h
    spire(s, key + (3,), 0, 0, z, 3.4, 13, ICE[3])
    # 四角塔
    tower(s, (1, -40), -18, -18, 5, 16, ICE[2], rng, 'onion', 0)
    tower(s, (1, -10), 12, -18, 5, 19, ICE[3], rng, 'spire', 1)
    tower(s, (1, -10.5), -18, 12, 5, 19, ICE[1], rng, 'spire', 2)
    tower(s, (1, 30), 12, 12, 5, 14, ICE[0], rng, 'onion', 3)
    # 城牆（後牆、左右牆、前牆分段）
    for (x, y, dx, dy, k) in [(-13, -17, 25, 3, -35), (-17, -13, 3, 25, -36), (13, -13, 3, 25, 5), (-13, 13, 25, 3, 6)]:
        segs = 5
        for i in range(segs):
            if dx > dy:
                sx, sy, sdx, sdy = x + i * dx / segs, y, dx / segs, dy
            else:
                sx, sy, sdx, sdy = x, y + i * dy / segs, dx, dy / segs
            kk = (1, sx + sy + sdx / 2 + sdy / 2)
            brick_box(s, kk, sx, sy, 0, sdx, sdy, 6, ICE[1], rng)
            crenel(s, kk, sx, sy, 6, sdx, sdy, ICE[1])
    # 前牆城門
    s.face((1, 16, 900), [(-2, 16.03, 0), (3, 16.03, 0), (3, 16.03, 3.4), (1.8, 16.03, 4.6), (0.5, 16.03, 5), (-0.8, 16.03, 4.6), (-2, 16.03, 3.4)], '#2f5f98', op=0.8)
    # 閃爍的小燈點
    for i in range(14):
        x, y, z = rng.uniform(-8, 8), 8.05, rng.uniform(1, 30)
        if z > 12:
            y = -5.5 + 11.05 if z < 21 else -3.5 + 7.05
            x = rng.uniform(-5, 5) if z < 21 else rng.uniform(-3, 3)
        p = P((x, y, z))
        c = GLOW[i % 5]
        s.raw((1, 0, 99), '<path d="M%s %sL%s %sL%s %sL%s %sZ" fill="%s">%s</path>' % (
            f2(p[0]), f2(p[1] - 0.5), f2(p[0] + 0.4), f2(p[1]), f2(p[0]), f2(p[1] + 0.5), f2(p[0] - 0.4), f2(p[1]), c,
            anim('opacity', '1;0.2;1', rng.uniform(1.2, 2.4), rng.uniform(0, 2))))
    return s.svg('哈爾濱冰雪大世界（2.5D，低多邊形）：用一塊塊冰磚砌成的冰城堡，三層往上收的主堡頂著高聳的冰尖塔，四角是淡藍、淡綠、淡紫的冰塔，頂著冰尖頂或洋蔥頂；城牆有城垛與拱門，冰磚亮度深淺不一，燈光在粉紅、藍、青、金、紫之間慢慢變色，小燈點閃爍（動畫）。光源左上，不描邊')
