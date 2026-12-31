from eng import *
from s_tc import Xf

SAND = ('#fff1c9', '#ecd9a4', '#c4ad78')
PINK = ('#ff8fb8', '#e8679a', '#b44a74')
ORANGE = ('#ffa25a', '#ef7f34', '#b85c20')
PURPLE = ('#c49cff', '#9f74e8', '#7552b4')
TABLE = ('#d9c98a', '#b8a865', '#8a7c47')
BRAIN = ('#e6e07a', '#c7bf52', '#958e35')
SHELL = ('#a8834f', '#86653a', '#5f4727')
TSKIN = ('#9bc77a', '#78a65a', '#55793f')


def UD(u, d, z=0.0):
    return ((d + u) / 2, (d - u) / 2, z)


def staghorn(s, key, x, y, z, pal, rng, n=5, h=2.2):
    for i in range(n):
        a = 2 * math.pi * i / n + rng.uniform(-0.3, 0.3)
        tilt = rng.uniform(0.25, 0.6)
        L = h * rng.uniform(0.75, 1.1)
        top = (x + math.cos(a) * L * tilt, y + math.sin(a) * L * tilt, z + L)
        mid = (x + math.cos(a) * L * tilt * 0.4, y + math.sin(a) * L * tilt * 0.4, z + L * 0.5)
        s.loft(key, [ring(x, y, z, 0.35, 0.35, 5, 0.3), ring(mid[0], mid[1], mid[2], 0.28, 0.28, 5, 0.3), ring(top[0], top[1], top[2], 0.2, 0.2, 5, 0.3)], pal, cap=True)


def table(s, key, x, y, z, r, rng):
    s.loft(key, [ring(x, y, z, 0.5, 0.5, 5, 0.3), ring(x, y, z + 1.4, 0.4, 0.4, 5, 0.3)], TABLE, cap=True)
    a = ring(x, y, z + 1.4, r, r * 0.9, 9, 0.2, 0.1, rng)
    b = ring(x, y, z + 1.9, r * 0.95, r * 0.85, 9, 0.4, 0.1, rng)
    s.loft(key, [a, b], TABLE, cap=True, jit=0.05)


def brain(s, key, x, y, z, r, rng):
    rings = [ring(x, y, z, r, r * 0.9, 8, 0.2, 0.08, rng), ring(x, y, z + r * 0.5, r * 0.9, r * 0.8, 8, 0.5, 0.08, rng),
             ring(x, y, z + r * 0.85, r * 0.5, r * 0.45, 8, 0.2, 0.08, rng), [(x, y, z + r)] * 8]
    s.loft(key, rings, BRAIN, cap=False, jit=0.06)


def palm(s, key, x, y, z, h, rng, lean=1.0):
    pts = [(x, y, z), (x + 0.5 * lean, y, z + h * 0.5), (x + 1.3 * lean, y + 0.2, z + h)]
    s.loft(key, [ring(p[0], p[1], p[2], r, r, 5, 0.3) for p, r in zip(pts, (0.4, 0.32, 0.25))], ('#c9a77a', '#a6855a', '#7a603f'), cap=True)
    tx, ty, tz = pts[-1]
    for i in range(6):
        a = 2 * math.pi * i / 6 + 0.3
        e = (tx + math.cos(a) * h * 0.55, ty + math.sin(a) * h * 0.55, tz - h * 0.18)
        m = (tx + math.cos(a + 0.25) * h * 0.25, ty + math.sin(a + 0.25) * h * 0.25, tz + 0.25)
        m2 = (tx + math.cos(a - 0.25) * h * 0.25, ty + math.sin(a - 0.25) * h * 0.25, tz + 0.1)
        s.face(key + (1,), [(tx, ty, tz + 0.1), m, e, m2], ('#6fbf4a', '#4f9a36', '#376e26'), cull=False)


def build():
    s = Scene(15, sep=True)
    rng = s.rng
    ZF = 0.0   # 礁台（畫在同一平面，用半透明水面蓋住表示在水下）
    # 外圍深海與礁台
    outer, inner = [], []
    for i in range(18):
        a = 2 * math.pi * i / 18
        r = 1 + rng.uniform(-0.06, 0.06)
        outer.append(UD(math.cos(a) * 40 * r, 2 + math.sin(a) * 19 * r, 0))
        r2 = 1 + rng.uniform(-0.1, 0.1) + 0.08 * math.sin(a * 3)
        inner.append(UD(math.cos(a) * 32 * r2, 2 + math.sin(a) * 14 * r2, ZF))
    s.add2((0, -300), [P(p) for p in outer], '#1f78b4')
    s.add2((0, -299), [P(p) for p in inner], '#9fe3dc')     # 礁台淺水底
    s.add2((0, -298), [P((p[0] * 0.8, p[1] * 0.8 + 0.4, ZF)) for p in inner], '#c9f2ea', 0.9)
    # 心形礁（心型珊瑚礁）
    heart = []
    for i in range(24):
        tt = 2 * math.pi * i / 24
        hx = 16 * math.sin(tt) ** 3
        hy = 13 * math.cos(tt) - 5 * math.cos(2 * tt) - 2 * math.cos(3 * tt) - math.cos(4 * tt)
        heart.append(UD(-12 + hx * 0.42, 6 - hy * 0.42, ZF))
    s.add2((0, -297), [P(p) for p in heart], '#5fa86a')
    cxh = sum(p[0] for p in heart) / 24
    cyh = sum(p[1] for p in heart) / 24
    s.add2((0, -296), [P((cxh + (p[0] - cxh) * 0.7, cyh + (p[1] - cyh) * 0.7, 0)) for p in heart], '#8fcf72')
    # 珊瑚叢（在水面下）
    corals = [('s', 4, 6, PINK), ('t', 10, -1, 1.7), ('b', -4, -5, 1.6), ('s', 16, 8, PURPLE), ('s', -26, -2, ORANGE),
              ('t', -10, -7, 1.5), ('b', 18, -3, 1.8), ('s', 26, 4, PINK), ('b', 4, 13, 1.4), ('s', -4, 14, ORANGE), ('t', 20, 12, 1.4),
              ('s', -20, -8, PURPLE), ('b', -28, 6, 1.5), ('s', 10, 14, PURPLE), ('s', -2, -10, PINK)]
    for c in corals:
        x, y, _ = UD(c[1], c[2])
        key = (1, x + y)
        S = Xf(s, x, y, 1.5)
        if c[0] == 's':
            staghorn(S, key, x, y, ZF, c[3], rng)
        elif c[0] == 't':
            table(S, key, x, y, ZF, c[3], rng)
        else:
            brain(S, key, x, y, ZF, c[3], rng)
    # 海龜（水面下慢慢游，朝左）
    tg0 = s.sub()
    tg = tg0
    tx, ty, _ = UD(4, 2)
    tz = 0.1
    tg = Xf(tg, tx, ty, 1.5)
    shell = [ring(tx, ty, tz, 2.2, 1.7, 8, 0.2), ring(tx, ty, tz + 0.7, 1.8, 1.4, 8, 0.4), ring(tx, ty, tz + 1.1, 0.9, 0.7, 8, 0.2), [(tx, ty, tz + 1.25)] * 8]
    for (dx, dy, sx) in ((-1.4, 1.3, 1), (-1.4, -1.3, -1)):
        tg.face((0,), [(tx + dx, ty + dy * 0.8, tz + 0.2), (tx + dx - 1.6, ty + dy * 1.9, tz + 0.1), (tx + dx + 0.4, ty + dy * 1.4, tz + 0.2)], TSKIN, cull=False)
    tg.loft((1,), shell, SHELL, cap=False, jit=0.06)
    tg.loft((2,), [ring(tx - 2.0, ty, tz + 0.4, 0.5, 0.45, 6, 0.3), ring(tx - 3.0, ty, tz + 0.5, 0.45, 0.4, 6, 0.3)], TSKIN, cap=True)
    s.group((2.5, 0), tg0, anim_tr('0 0;-6 -1.5;-12 0;-6 1.5;0 0', 16))
    # 小丑魚
    for (u, d, b) in [(8, 4, 0), (12, 6, 1.5), (-20, 0, 0.8)]:
        p = P(UD(u, d, ZF + 2.2))
        fish = ('<g transform="translate(%s %s)">%s<path d="M-1 0L0 -0.6L1 0L0 0.6Z" fill="#ff7a1a"/>'
                '<path d="M-0.2 -0.55L0.1 -0.55L0.1 0.55L-0.2 0.55Z" fill="#ffffff"/>'
                '<path d="M1 0L1.6 -0.5L1.6 0.5Z" fill="#ff7a1a"/></g>') % (f2(p[0]), f2(p[1]), anim_tr('0 0;-3 -0.6;0 0;3 0.6;0 0', 6, b))
        s.raw((1, 50), fish, [p])
    # 水面：半透明藍綠，讓珊瑚像在水下
    s.add2((2, 0), [P((p[0], p[1], 0)) for p in inner], '#22c3d6', 0.32)
    # 水面波光
    for i in range(10):
        x0, y0, _ = UD(rng.uniform(-28, 28), rng.uniform(-8, 14))
        s.raw((2, 1), '<path d="M%sZ" fill="#e9fdff" opacity="0.7">%s</path>' % (
            'L'.join('%s %s' % (f2(a), f2(b)) for a, b in [P((x0, y0, 0)), P((x0 + 2.5, y0 - 2.5, 0)), P((x0 + 1.6, y0 - 1.2, 0))]),
            anim('opacity', '0.7;0.1;0.7', rng.uniform(2.5, 4.5), rng.uniform(0, 3))))
    # 礁上的小沙洲與椰子樹（露出水面）
    cx, cy, _ = UD(24, -6)
    s.loft((3, 0), [ring(cx, cy, -0.2, 6, 4, 9, 0.2, 0.1, rng), ring(cx, cy, 0.6, 4.6, 3.0, 9, 0.4, 0.1, rng), ring(cx, cy, 1.0, 2.6, 1.6, 9, 0.2, 0.1, rng)], SAND, cap=True, jit=0.03)
    palm(s, (3, 1), cx - 1, cy, 1.0, 5.5, rng, -1)
    palm(s, (3, 2), cx + 1.2, cy + 0.6, 0.9, 4.6, rng, 1)
    # 外緣白浪
    for i in range(18):
        a, b = inner[i], inner[(i + 1) % 18]
        pa, pb = P((a[0], a[1], 0)), P((b[0], b[1], 0))
        s.raw((2, 2), '<path d="M%s %sL%s %sL%s %sZ" fill="#ffffff" opacity="0.6">%s</path>' % (
            f2(pa[0]), f2(pa[1]), f2(pb[0]), f2(pb[1]), f2((pa[0] + pb[0]) / 2), f2((pa[1] + pb[1]) / 2 + 0.6),
            anim('opacity', '0.6;0.15;0.6', 3, i * 0.2)))
    return s.svg('大堡礁（2.5D，低多邊形）：澳洲外海深藍色的大海中，一片淺水礁台透出碧綠的海水，水下是淺沙底與一叢叢粉紅、紫、橘色的鹿角珊瑚、桌形珊瑚與黃色腦珊瑚，中間是著名的心形礁；海龜在水下慢慢游、小丑魚來回穿梭，水面波光閃動、礁台邊緣白浪拍打，礁上一座小沙洲長著兩棵椰子樹（動畫）。光源左上，不描邊')
