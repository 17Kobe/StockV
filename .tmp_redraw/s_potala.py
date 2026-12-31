from eng import *
from s_kili import hfield

WHITE = ('#ffffff', '#efede6', '#cdc8bb')
RED = ('#b8392d', '#962c23', '#6e2019')
PENMA = ('#7a2d24', '#5e231c', '#431812')
GOLD = ('#ffd76a', '#e8a930', '#b07a18')
ROCK = [('#c7b48c', '#a59169', '#78684a'), ('#b9a985', '#988863', '#6e6247')]
GRN = ('#93ab62', '#738c49', '#536636')
WIN = '#2a2420'


def battered(s, key, x0, x1, y0, y1, z0, z1, pal, bat=1.0):
    """收分牆：底部往外放大、往上收"""
    a = [(x0 - bat, y0 - bat, z0), (x1 + bat, y0 - bat, z0), (x1 + bat, y1 + bat, z0), (x0 - bat, y1 + bat, z0)]
    b = [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    s.loft(key, [a, b], pal, cap=True, tri=False)


def windows(s, key, x0, x1, y1, z0, z1, rows, bat, cols=None, side=False, red=False):
    """在（收分）立面上排窗：黑色梯形窗、外框"""
    L = x1 - x0
    n = cols or max(2, int(L / 2.4))
    frame = '#e8e2d4' if red else '#3a302a'
    for r in range(rows):
        zz = z0 + (r + 0.6) * (z1 - z0) / (rows + 0.4)
        off = bat * (1 - (zz - z0) / (z1 - z0)) + 0.05 if z1 > z0 else 0.05
        for i in range(n):
            u = x0 + (i + 0.5) * L / n
            w, h = 0.5, 0.75
            pts = [(u - w * 0.6, zz), (u + w * 0.6, zz), (u + w * 0.45, zz + h), (u - w * 0.45, zz + h)]
            if side:
                q = [(y1 + off, u0, z) for u0, z in pts]
                q = [(y1 + off, pu, z) for (pu, z) in pts]
            else:
                q = [(pu, y1 + off, z) for (pu, z) in pts]
            s.face(key, q, WIN, out=(q[0][0] - (5 if side else 0), q[0][1] - (0 if side else 5), zz))


def gold_roof(s, key, cx, cy, z, w, rng):
    a = [(cx - w, cy - w * 0.8, z), (cx + w, cy - w * 0.8, z), (cx + w, cy + w * 0.8, z), (cx - w, cy + w * 0.8, z)]
    b = [(cx - w * 0.35, cy - w * 0.2, z + w * 0.7), (cx + w * 0.35, cy - w * 0.2, z + w * 0.7), (cx + w * 0.35, cy + w * 0.2, z + w * 0.7), (cx - w * 0.35, cy + w * 0.2, z + w * 0.7)]
    s.loft(key, [a, b], GOLD, cap=True, tri=False)
    for dx in (-w * 0.35, 0, w * 0.35):
        s.loft(key + (1,), [ring(cx + dx, cy, z + w * 0.7, 0.3, 0.3, 5, 0.3), [(cx + dx, cy, z + w * 0.7 + 1.0)] * 5], GOLD, cap=False)


def build():
    s = Scene(48, sep=True)
    rng = s.rng
    noise = {}

    def nz(x, y):
        k = (round(x / 3), round(y / 3))
        if k not in noise:
            noise[k] = rng.uniform(-1, 1)
        return noise[k]

    # 紅山：後方較高、前方往下
    def hf(x, y):
        r = math.hypot(x / 38, (y + 8) / 20)
        h = 22 * max(0, 1 - r) ** 0.9 - max(0, y - 2) * 0.5
        return max(0, h + nz(x, y) * 1.4)

    def hcol(n, c):
        return GRN if (c[2] < 3 and rng.random() < 0.6) else ROCK[rng.randrange(2)]
    hfield(s, (1, -500), hf, -38, 38, -28, 20, 3.6, rng, hcol, cut=0.4, jit=0.04)
    # 白宮東翼（右）與西翼（左），從山坡往上的收分白牆
    parts = [
        # (x0, x1, y0, y1, z0, z1, pal, rows)
        (-32, 32, 4, 9, 0, 6, WHITE, 2),      # 山腳一整排長長的白色宮牆
        (-30, -10, -8, 4, 4, 14, WHITE, 4),   # 西側白宮
        (10, 30, -10, 4, 4, 17, WHITE, 5),    # 東側白宮（主體）
    ]
    for i, (x0, x1, y0, y1, z0, z1, pal, rows) in enumerate(parts):
        key = (2, (x0 + x1) / 2 + (y0 + y1) / 2, 0)
        battered(s, key, x0, x1, y0, y1, z0, z1, pal, 1.0)
        battered(s, key + (1,), x0, x1, y0, y1, z1, z1 + 1.3, PENMA, 0.0)
        s.box(key + (2,), x0 - 0.2, y0 - 0.2, z1 + 1.3, x1 - x0 + 0.4, y1 - y0 + 0.4, 0.4, ('#d8d1c2', '#bdb5a5', '#968e7f'))
        windows(s, key + (3,), x0, x1, y1, z0, z1, rows, 1.0)
        windows(s, key + (3,), y0, y1, x1, z0, z1, rows, 1.0, side=True)
    # 正面之字形大階梯（白色斜帶）
    for (x0, dirn) in ((-26, 1), (14, 1)):
        for k in range(2):
            za, zb = 0.4 + k * 2.8, 0.4 + (k + 1) * 2.8
            xa = x0 + dirn * (0 if k % 2 == 0 else 10)
            xb = x0 + dirn * (10 if k % 2 == 0 else 0)
            yy = 9 + 1.0 - za / 6 * 1.0
            q = [(xa, yy + 0.1, za), (xb, yy + 0.1, zb), (xb, yy + 0.1, zb + 1.3), (xa, yy + 0.1, za + 1.3)]
            s.face((2, 13 + 1, 5), q, ('#fffdf6', '#f3efe4', '#d0cabb'), out=(0, 0, 0))
            s.face((2, 13 + 1, 4), [(p[0], p[1], p[2] - 0.6) for p in q], '#8f877a', out=(0, 0, 0))
    # 紅宮：中央最高，暗紅色收分牆、頂上邊瑪草牆帶與金頂
    rk = (2, -4, 0)
    battered(s, rk, -10, 10, -12, 2, 8, 28, RED, 1.2)
    battered(s, rk + (1,), -10, 10, -12, 2, 28, 30, PENMA, 0.0)
    s.box(rk + (2,), -10.3, -12.3, 30, 20.6, 14.6, 0.5, ('#d8d1c2', '#bdb5a5', '#968e7f'))
    windows(s, rk + (3,), -10, 10, 2, 8, 28, 6, 1.2, cols=8, red=True)
    windows(s, rk + (3,), -12, 2, 10, 8, 28, 6, 1.2, side=True, red=True)
    # 紅宮正中的黃色曬佛牆
    s.face(rk + (4,), [(-2.2, 3.15, 15), (2.2, 3.15, 15), (2.0, 2.9, 27.5), (-2.0, 2.9, 27.5)], ('#f2d06a', '#d8b14a', '#a88530'), out=(0, -5, 20))
    for (gx, gy, w) in [(-4, -8, 2.4), (3, -9, 2.8), (6.5, -5, 2.0)]:
        gold_roof(s, rk + (5, gx + gy), gx, gy, 30.5, w, rng)
    # 紅宮西側的黃色小樓
    battered(s, (2, -20, 0), -13, -10, -10, -1, 14, 24, ('#f2d06a', '#d8b14a', '#a88530'), 0.5)
    battered(s, (2, -20, 1), -13, -10, -10, -1, 24, 25.2, PENMA, 0.0)
    return s.svg('布達拉宮（2.5D，低多邊形）：西藏拉薩紅山上的宮堡，赭黃色帶草的紅山往前緩降；兩側是一階階的白宮，白色收分牆往上收、頂上一圈深紅色邊瑪草牆帶，牆面開滿黑色梯形小窗，山腳一整排長長的白色宮牆上斜斜爬著之字形的白色大階梯；中央最高的是暗紅色的紅宮，正中一面黃色曬佛牆，頂上是金色歇山屋頂與金幢，西側一座黃色小樓。光源左上，不描邊')
