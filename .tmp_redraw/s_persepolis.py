from eng import *

ST = [('#ead9b8', '#cdb68f', '#9c8663'), ('#e2cfac', '#c4ab83', '#937c5a'), ('#efe0c2', '#d4bf99', '#a38e6b')]
DARK = ('#a48c66', '#86704e', '#5f4f37')
RELIEF = '#a88f68'


def stone_wall(s, key, x0, x1, y, z0, z1, rng, face='y', bh=0.9):
    """台基正面切成一塊塊石塊"""
    rows = int((z1 - z0) / bh)
    L = x1 - x0
    for r in range(rows):
        za, zb = z0 + r * (z1 - z0) / rows, z0 + (r + 1) * (z1 - z0) / rows
        u = -rng.uniform(0, 1.5)
        while u < L:
            b = min(L, u + rng.uniform(1.6, 3.0))
            a = max(0, u)
            if b - a > 0.4:
                if face == 'y':
                    q = [(x0 + a + 0.05, y + 0.02, za + 0.05), (x0 + b - 0.05, y + 0.02, za + 0.05), (x0 + b - 0.05, y + 0.02, zb - 0.05), (x0 + a + 0.05, y + 0.02, zb - 0.05)]
                    s.face(key, q, ST[rng.randrange(3)], out=(x0, y - 5, za), jit=0.03)
                else:
                    q = [(y + 0.02, x0 + a + 0.05, za + 0.05), (y + 0.02, x0 + b - 0.05, za + 0.05), (y + 0.02, x0 + b - 0.05, zb - 0.05), (y + 0.02, x0 + a + 0.05, zb - 0.05)]
                    s.face(key, q, ST[rng.randrange(3)], out=(y - 5, x0, za), jit=0.03)
            u = b


def column(s, key, x, y, z, H, rng, capital=True):
    # 方形柱礎＋鐘形座＋細長的凹槽柱身
    s.box(key, x - 1.1, y - 1.1, z, 2.2, 2.2, 0.5, ST[0])
    s.loft(key, [ring(x, y, z + 0.5, 0.95, 0.95, 10, 0), ring(x, y, z + 1.2, 0.7, 0.7, 10, 0)], ST[1], cap=True)

    def fl(n, c):
        a = int(((math.atan2(c[1] - y, c[0] - x) + math.pi) / (2 * math.pi)) * 10) % 2
        return ST[2] if a == 0 else ST[1]
    s.loft(key, [ring(x, y, z + 1.2, 0.62, 0.62, 10, 0), ring(x, y, z + H, 0.55, 0.55, 10, 0)], fl, cap=not capital)
    if capital:
        zc = z + H
        s.loft(key, [ring(x, y, zc, 0.6, 0.6, 8, 0.39), ring(x, y, zc + 0.8, 0.95, 0.95, 8, 0.39), ring(x, y, zc + 1.4, 0.75, 0.75, 8, 0.39)], ST[0], cap=True)
        # 雙牛頭柱頭：一條橫向的牛身，兩端是往下彎的牛頭
        s.box(key + (1,), x - 2.2, y - 0.6, zc + 1.4, 4.4, 1.2, 1.3, ST[1])
        for sx in (-1, 1):
            hx = x + sx * 2.2
            s.loft(key + (2,), [ring(hx, y, zc + 1.6, 0.6, 0.55, 6, 0.3), ring(hx + sx * 0.9, y, zc + 1.2, 0.45, 0.42, 6, 0.3)], ST[0], cap=True)
            for hy in (-0.35, 0.35):
                s.loft(key + (3,), [ring(hx + sx * 0.2, y + hy, zc + 2.6, 0.12, 0.12, 4, 0), [(hx + sx * 0.7, y + hy * 1.6, zc + 3.3)] * 4], DARK, cap=False)
            s.box(key + (2,), hx - 0.3, y - 0.5, zc + 0.3, 0.6, 1.0, 1.1, ST[2])
            s.box(key + (2,), hx - 0.3, y - 0.5, zc + 2.6, 0.6, 1.0, 0.25, DARK)


def lamassu(s, key, x, yf, z, rng, flip=1):
    # 在門柱正面刻出人面有翼公牛（浮雕）
    def q(pts):
        return [(x + u * flip, yf + 0.03, z + v) for u, v in pts]
    body = [(-1.6, 1.0), (1.4, 1.0), (1.6, 3.4), (-1.5, 3.6)]
    s.face(key, q(body), DARK, out=(x, yf - 5, z))
    for lx in (-1.4, -0.7, 0.8, 1.3):
        s.face(key, q([(lx, 0), (lx + 0.45, 0), (lx + 0.45, 1.1), (lx, 1.1)]), DARK, out=(x, yf - 5, z))
    wing = [(-1.2, 3.4), (1.4, 3.2), (1.7, 6.0), (0.9, 5.4), (0.2, 5.8), (-0.5, 5.0)]
    s.face(key, q(wing), ('#b9a27b', '#9a835f', '#6f5d42'), out=(x, yf - 5, z))
    for i in range(3):
        s.face(key, q([(-0.8 + i * 0.7, 3.6), (-0.6 + i * 0.7, 3.6), (0.0 + i * 0.7, 5.4), (-0.2 + i * 0.7, 5.4)]), '#7d6a4d', out=(x, yf - 5, z))
    head = [(-2.4, 3.2), (-1.5, 3.2), (-1.4, 5.2), (-2.3, 5.4)]
    s.face(key, q(head), DARK, out=(x, yf - 5, z))
    s.face(key, q([(-2.5, 5.3), (-1.4, 5.1), (-1.5, 6.1), (-2.4, 6.2)]), '#6f5d42', out=(x, yf - 5, z))


def build():
    s = Scene(37, sep=True)
    rng = s.rng
    X0, X1, Y0, Y1, TZ = -24, 22, -18, 12, 4.0
    # 大台基
    s.box((1, -100, 0), X0, Y0, 0, X1 - X0, Y1 - Y0, TZ, ST[1])
    stone_wall(s, (1, -100, 1), X0, X1, Y1, 0, TZ, rng, 'y')
    stone_wall(s, (1, -100, 1), Y0, Y1, X1, 0, TZ, rng, 'x')
    # 台基頂面的石板縫
    for xx in range(X0 + 4, X1, 4):
        s.add2((1, -100, 2), [P((xx, Y0, TZ)), P((xx + 0.12, Y0, TZ)), P((xx + 0.12, Y1, TZ)), P((xx, Y1, TZ))], '#c9b48e', exp=0)
    # 正面左側的雙向大階梯（兩道階梯往中間平台匯合）
    for (sx0, dirn) in ((-21, 1), (-9, -1)):
        for i in range(8):
            t0 = i / 8
            xa = sx0 + dirn * t0 * 5
            z = TZ * (i + 1) / 8
            xs = sorted([xa, xa + dirn * 5 / 8])
            s.box((1, -50, xs[0]), xs[0], Y1, 0, xs[1] - xs[0], 3.2, z, ST[0])
    s.box((1, -50, -16), -16, Y1, 0, 2, 3.2, TZ, ST[0])
    # 階梯旁的朝貢浮雕帶（一排小人）
    for i in range(16):
        x = 0 + i * 1.35
        s.face((1, -100, 3), [(x, Y1 + 0.05, 0.9), (x + 0.5, Y1 + 0.05, 0.9), (x + 0.55, Y1 + 0.05, 2.6), (x + 0.2, Y1 + 0.05, 2.9), (x - 0.05, Y1 + 0.05, 2.6)], RELIEF, out=(x, 0, 1))
    s.face((1, -100, 3), [(-0.3, Y1 + 0.04, 0.6), (X1 - 0.3, Y1 + 0.04, 0.6), (X1 - 0.3, Y1 + 0.04, 0.75), (-0.3, Y1 + 0.04, 0.75)], RELIEF, out=(0, 0, 1))
    s.face((1, -100, 3), [(-0.3, Y1 + 0.04, 3.1), (X1 - 0.3, Y1 + 0.04, 3.1), (X1 - 0.3, Y1 + 0.04, 3.25), (-0.3, Y1 + 0.04, 3.25)], RELIEF, out=(0, 0, 1))
    # 萬國之門：兩對高大的門柱，正面刻拉瑪蘇公牛
    gx, gy = -15, 2
    for (px, py, flip) in ((gx - 4, gy + 3, -1), (gx + 2, gy + 3, 1), (gx - 4, gy - 4, -1), (gx + 2, gy - 4, 1)):
        k = (2, px + py + 2)
        s.box(k, px, py, TZ, 2.4, 3.2, 13, ST[0])
        s.box(k + (1,), px - 0.2, py - 0.2, TZ + 13, 2.8, 3.6, 0.8, ST[2])
        if py > gy:
            lamassu(s, k + (2,), px + 1.2, py + 3.2, TZ + 0.5, rng, flip)
    for (cx, cy) in ((gx - 1.2, gy - 1.2), (gx + 0.6, gy + 0.4)):
        column(s, (2, cx + cy + 1), cx, cy, TZ, 14, rng, capital=False)
    # 阿帕達納大殿：一大片柱礎與幾根還站著的高柱
    for i in range(5):
        for j in range(4):
            cx, cy = -2 + i * 4.6, -14 + j * 4.6
            standing = (i, j) in ((0, 0), (1, 1), (3, 0), (4, 2), (2, 3), (4, 0), (1, 3))
            if standing:
                h = rng.uniform(16, 19)
                column(s, (2, cx + cy + 1), cx, cy, TZ, h, rng, capital=(i + j) % 2 == 0)
            else:
                hb = rng.choice((0.6, 1.2, 2.4, 4.0))
                column(s, (2, cx + cy + 1), cx, cy, TZ, hb, rng, capital=False)
    # 塔查拉宮：幾座單獨立著的石門框
    for (dx, dy) in ((-10, -13), (-6, -15), (-12, -8)):
        k = (2, dx + dy + 2)
        s.box(k, dx, dy, TZ, 0.9, 1.2, 6, ST[2])
        s.box(k, dx + 2.6, dy, TZ, 0.9, 1.2, 6, ST[2])
        s.box(k + (1,), dx - 0.2, dy - 0.1, TZ + 6, 3.9, 1.4, 1.0, ST[0])
        s.box(k + (2,), dx - 0.4, dy - 0.2, TZ + 7.0, 4.3, 1.6, 0.4, ST[1])
    # 影子
    s.add2((0, -200), [P(p) for p in [(X1, Y0, 0), (X1 + 4, Y0 + 2, 0), (X1 + 4, Y1 + 3, 0), (X1, Y1, 0)]], SHADOW, 0.2)
    # 盤旋的鳥
    bird = '<path d="M0 0L1.2 -0.7L1.6 0L2 -0.7L3.2 0L1.6 0.5Z" fill="#3a3a3a"/>'
    p = P((0, -10, 30))
    s.raw((9,), '<g transform="translate(%s %s)">%s%s</g>' % (f2(p[0]), f2(p[1]), bird, anim_tr('0 0;6 1.5;12 0;6 -1.5;0 0', 12)), [p])
    return s.svg('波斯波利斯（2.5D，低多邊形）：古波斯阿契美尼德帝國的儀典首都遺址，巨大的石造台基以一塊塊石塊砌成，正面左側是兩道往中間匯合的雙向大階梯，旁邊刻著朝貢隊伍的浮雕帶；台上萬國之門的兩對高大門柱正面刻著人面有翼公牛拉瑪蘇，阿帕達納大殿只剩一大片柱礎與幾根細高的凹槽石柱，部分柱頂是雙牛頭柱頭；後方塔查拉宮剩下幾座單獨立著的石門框，鳥兒在遺址上空盤旋（動畫）。光源左上，不描邊')
