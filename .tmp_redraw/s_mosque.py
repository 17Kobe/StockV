from eng import *

CREAM = ('#fbf4e4', '#eadcbf', '#c4b08c')
CREAM2 = ('#f4e9d2', '#dccaa6', '#b29d78')
ARCH = '#6b5a44'
GREEN = ('#5fcf7a', '#2fa553', '#1d7a3b')
GOLD = ('#ffe07a', '#f0b93a', '#b88520')
MARBLE = '#f7f4ee'
CANVAS = ('#ffffff', '#eceae4', '#c9c5bb')


def arch_pts(x0, w, z0, h):
    """尖拱（只用直線段）"""
    return [(x0, z0), (x0 + w, z0), (x0 + w, z0 + h * 0.62), (x0 + w * 0.8, z0 + h * 0.88), (x0 + w / 2, z0 + h), (x0 + w * 0.2, z0 + h * 0.88), (x0, z0 + h * 0.62)]


def minaret(s, key, x, y, H, rng):
    s.box(key, x - 1.3, y - 1.3, 0, 2.6, 2.6, H * 0.3, CREAM)
    s.box(key, x - 1.5, y - 1.5, H * 0.3, 3.0, 3.0, 0.5, CREAM2)
    z = H * 0.3 + 0.5
    for (r, h, bal) in ((1.0, H * 0.22, 1.5), (0.85, H * 0.18, 1.3), (0.7, H * 0.12, 1.1)):
        s.loft(key, [ring(x, y, z, r, r, 8, 0.39), ring(x, y, z + h, r * 0.96, r * 0.96, 8, 0.39)], CREAM, cap=True)
        z += h
        s.loft(key, [ring(x, y, z - 0.3, r, r, 8, 0.39), ring(x, y, z, bal, bal, 8, 0.39), ring(x, y, z + 0.35, bal, bal, 8, 0.39)], CREAM2, cap=True)
        z += 0.35
    # 尖頂與新月
    s.loft(key, [ring(x, y, z, 0.6, 0.6, 8, 0.39), ring(x, y, z + 1.0, 0.7, 0.7, 8, 0.39), ring(x, y, z + 2.2, 0.35, 0.35, 8, 0.39), [(x, y, z + 3.6)] * 8], ('#d8dde0', '#aeb6bb', '#80888e'), cap=False)
    p = P((x, y, z + 4.1))
    s.add2(key + (99,), [(p[0] - 0.5, p[1] - 0.4), (p[0], p[1] + 0.5), (p[0] + 0.5, p[1] - 0.4), (p[0], p[1] + 0.15)], GOLD[1], exp=0)


def umbrella(s, key, x, y, rng, r=3.4, H=7.5):
    # 白色大傘：四角往上翹、四邊往下垂的方形傘面
    s.loft(key, [ring(x, y, 0, 0.25, 0.25, 5, 0.3), ring(x, y, H, 0.2, 0.2, 5, 0.3)], ('#e8e8e8', '#bfbfbf', '#8f8f8f'), cap=True)
    c = (x, y, H + 0.4)
    corners = [(x - r, y - r, H + 1.0), (x + r, y - r, H + 1.0), (x + r, y + r, H + 1.0), (x - r, y + r, H + 1.0)]
    mids = [(x, y - r * 0.92, H - 0.2), (x + r * 0.92, y, H - 0.2), (x, y + r * 0.92, H - 0.2), (x - r * 0.92, y, H - 0.2)]
    for i in range(4):
        a, m, b = corners[i], mids[i], corners[(i + 1) % 4]
        s.face(key + (1,), [c, a, m], CANVAS, out=(x, y, -20))
        s.face(key + (1,), [c, m, b], CANVAS, out=(x, y, -20))


def build():
    s = Scene(66, sep=True)
    rng = s.rng
    X0, X1, Y0, Y1, H = -16, 16, -14, 4, 6.5
    # 前方白色大理石廣場
    s.face((0, -100), [(X0 - 2, Y1, 0), (X1 + 2, Y1, 0), (X1 + 2, Y1 + 20, 0), (X0 - 2, Y1 + 20, 0)], MARBLE)
    for i in range(1, 6):
        yy = Y1 + i * 3
        s.add2((0, -99), [P((X0 - 2, yy, 0)), P((X1 + 2, yy, 0)), P((X1 + 2, yy + 0.12, 0)), P((X0 - 2, yy + 0.12, 0))], '#e6e1d6', exp=0)
    # 主體：米白色兩層拱廊
    key = (1, 0)
    s.box(key + (0,), X0, Y0, 0, X1 - X0, Y1 - Y0, H, CREAM)
    s.box(key + (1,), X0 - 0.2, Y0 - 0.2, H, X1 - X0 + 0.4, Y1 - Y0 + 0.4, 0.5, CREAM2)
    # 正面（+Y）與右側（+X）的兩層尖拱
    for (face, L, n) in (('y', X1 - X0, 14), ('x', Y1 - Y0, 8)):
        w = L / n
        for i in range(n):
            for (z0, h) in ((0.3, 3.0), (3.7, 2.2)):
                pts = arch_pts(i * w + w * 0.18, w * 0.64, z0, h)
                if face == 'y':
                    q = [(X0 + u, Y1 + 0.03, z) for u, z in pts]
                else:
                    q = [(X1 + 0.03, Y1 - u, z) for u, z in pts]
                s.face(key + (2,), q, ('#8a775c', ARCH, '#4f4232'), out=(0, -5, 3))
    # 屋頂的城垛與一排排小圓頂
    for i in range(int((X1 - X0) / 1.6)):
        s.box(key + (3,), X0 + i * 1.6, Y1 - 0.4, H + 0.5, 0.8, 0.4, 0.6, CREAM)
    for i in range(int((Y1 - Y0) / 1.6)):
        s.box(key + (3,), X1 - 0.4, Y0 + i * 1.6, H + 0.5, 0.4, 0.8, 0.6, CREAM)
    for gx in range(6):
        for gy in range(3):
            cx, cy = X0 + 3 + gx * 4.6, Y0 + 3 + gy * 5
            if cx > 0 and cy > -8:
                continue
            k = key + (4, cx + cy)
            s.loft(k, [ring(cx, cy, H + 0.5, 1.6, 1.6, 8, 0.39), ring(cx, cy, H + 1.3, 1.35, 1.35, 8, 0.39), ring(cx, cy, H + 1.9, 0.8, 0.8, 8, 0.39), [(cx, cy, H + 2.15)] * 8], CREAM2, cap=False)
    # 綠色圓頂（先知墓上方），在東南角
    gx, gy = 6, -2
    gk = (1, 0, 6)
    s.box(gk, gx - 4, gy - 4, H, 8, 8, 2.4, CREAM)
    for (u0, v0) in ((-4, -4), (2.6, -4), (-4, 2.6), (2.6, 2.6)):
        s.box(gk + (1,), gx + u0, gy + v0, H + 2.4, 1.4, 1.4, 1.2, CREAM2)
    prof = [(2.9, 0), (3.0, 1.6), (3.5, 2.4), (3.6, 3.6), (3.1, 5.0), (2.0, 6.3), (0.9, 7.2), (0.25, 7.9)]
    z0 = H + 2.4
    rings = [ring(gx, gy, z0 + v, u, u, 12, 0.26) for u, v in prof] + [[(gx, gy, z0 + 8.3)] * 12]
    ribs = {}

    def gmat(n, c):
        a = int(((math.atan2(c[1] - gy, c[0] - gx) + math.pi) / (2 * math.pi)) * 24) % 2
        return GREEN if a == 0 else tuple(bright(x, 0.9) for x in GREEN)
    s.loft(gk + (2,), rings, gmat, cap=False)
    # 鼓座上的窗
    for i in range(12):
        a = 2 * math.pi * (i + 0.5) / 12
        if math.cos(a) + math.sin(a) < 0.2:
            continue
        cx, cy = gx + math.cos(a) * 2.98, gy + math.sin(a) * 2.98
        tx, ty = -math.sin(a) * 0.45, math.cos(a) * 0.45
        s.face(gk + (3,), [(cx - tx, cy - ty, z0 + 0.3), (cx + tx, cy + ty, z0 + 0.3), (cx + tx, cy + ty, z0 + 1.2), (cx, cy, z0 + 1.45), (cx - tx, cy - ty, z0 + 1.2)], '#1f5f36', cull=False)
    # 金色新月尖頂
    tip = P((gx, gy, z0 + 8.3))
    s.add2(gk + (4,), [(tip[0] - 0.18, tip[1]), (tip[0] + 0.18, tip[1]), (tip[0] + 0.12, tip[1] - 1.6), (tip[0] - 0.12, tip[1] - 1.6)], GOLD[1], exp=0)
    t2 = (tip[0], tip[1] - 2.2)
    s.add2(gk + (4,), [(t2[0] - 0.75, t2[1] - 0.55), (t2[0], t2[1] + 0.6), (t2[0] + 0.75, t2[1] - 0.55), (t2[0], t2[1] + 0.2)], GOLD[0], exp=0)
    # 宣禮塔：四角與正面中間
    for (x, y, h) in [(X0, Y0, 30), (X1, Y0, 30), (X0, Y1, 30), (X1, Y1, 30), (-8, Y1, 27), (0, Y1, 27)]:
        minaret(s, (1, x + y + 0.5), x, y, h, rng)
    # 廣場上的白色大傘
    for ux in (-11, -3.5, 4, 11.5):
        for uy in (Y1 + 8, Y1 + 15):
            umbrella(s, (2, ux + uy), ux, uy, rng)
    # 朝聖者（小人）
    for (x, y) in [(-6, 14), (1, 17), (8, 15), (-12, 19)]:
        s.box((2, x + y + 0.1), x - 0.25, y - 0.25, 0, 0.5, 0.5, 1.6, ('#ffffff', '#e8e8e8', '#c4c4c4'))
    return s.svg('麥地那先知寺（2.5D，低多邊形）：伊斯蘭教第二聖地，米白色的大清真寺立面是兩層尖拱拱廊、屋頂有城垛與一排排小圓頂；東南角方形基座上是有稜線的綠色圓頂，鼓座開著小窗、頂端金色新月；四角與正面立著六座細高的白色宣禮塔，一層層陽台、銀色尖頂掛新月；前方白色大理石廣場上撐著一把把四角翹起的白色大傘，朝聖者走在傘下。光源左上，不描邊')
