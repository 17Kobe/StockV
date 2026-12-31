from eng import *
from s_kili import hfield
from s_tc import Xf

YEL = [('#ffe14d', '#f2c71f', '#c99e12'), ('#ffe866', '#f5d136', '#cfa81c')]
GRN = [('#9ccf6a', '#78ad4c', '#568537'), ('#8cc264', '#6aa046', '#4b7a33')]
WHITEC = ('#ffffff', '#ebe8e1', '#c6c1b6')
GOLD = ('#f5c64f', '#d89e2c', '#a5701b')


def chorten(s, key, x, y):
    z = 0
    for (w, h) in ((6, 0.9), (5, 0.9), (4.2, 1.0), (3.4, 0.8)):
        s.box(key, x - w / 2, y - w / 2, z, w, w, h, WHITEC)
        z += h
    prof = [(1.45, 0), (1.75, 0.6), (1.8, 1.3), (1.55, 2.0), (1.0, 2.5), (0.5, 2.7)]
    rings = [ring(x, y, z + v, u, u, 8, 0.2) for u, v in prof]
    s.loft(key, rings, WHITEC, cap=True)
    z += 2.7
    s.box(key, x - 0.6, y - 0.6, z, 1.2, 1.2, 0.6, WHITEC)
    z += 0.6
    rings = [ring(x, y, z + i * 0.55, 0.55 - i * 0.05, 0.55 - i * 0.05, 6, 0.2) for i in range(7)]
    s.loft(key, rings, GOLD, cap=True)
    z += 3.3
    s.loft(key, [ring(x, y, z, 0.6, 0.6, 6, 0.2), [(x, y, z + 0.7)] * 6], GOLD, cap=False)
    return (x, y, z + 0.6)


def sheep(s, key, x, y, rng):
    W = ('#ffffff', '#ece9e2', '#c5c0b5')
    for dx in (0.1, 1.1):
        for dy in (0.1, 0.6):
            s.box(key, x + dx, y + dy, 0, 0.22, 0.22, 0.6, ('#4a4440', '#3a3532', '#2a2624'))
    s.box(key, x - 0.1, y - 0.1, 0.55, 1.7, 1.1, 0.9, W)
    s.box(key, x - 0.6, y + 0.2, 0.9, 0.6, 0.5, 0.6, ('#4a4440', '#3a3532', '#2a2624'))


def UD(u, d, z=0):
    return ((d + u) / 2, (d - u) / 2, z)


def build():
    s = Scene(73, sep=True)
    rng = s.rng
    noise = {}

    def nz(x, y):
        k = (round(x / 2.5), round(y / 2.5))
        if k not in noise:
            noise[k] = rng.uniform(-1, 1)
        return noise[k]

    # 後方（-X、-Y 兩側）一圈 L 形的雪山
    def hf(x, y):
        e = min(x + 24, y + 24)          # 離後方兩條邊的距離
        if e > 10 or e < -2:
            return 0
        ridge = 13 + 4 * math.sin((x - y) / 6) + 2.5 * math.sin((x + y) / 3.4)
        t = max(0, 1 - abs(e - 2) / 8)
        return max(0, ridge * t ** 1.1 + nz(x, y) * 1.2 * t)

    def mcol(n, c):
        z = c[2]
        if z > 11 + rng.uniform(-1, 1):
            return ('#ffffff', '#e3edf5', '#b9c9d8')
        if z > 6:
            return ('#a99f88', '#857c67', '#615a4b')
        return GRN[rng.randrange(2)]
    hfield(s, (1,), hf, -26, 24, -26, 24, 3.4, rng, mcol, cut=0.8, jit=0.05)
    # 湖：沿兩軸放的不規則湖面，岸邊淺、湖心深
    cx, cy = -2, -4
    pts = []
    for i in range(20):
        a = 2 * math.pi * i / 20
        r = 1 + 0.08 * math.sin(a * 3 + 1) + rng.uniform(-0.04, 0.04)
        pts.append((cx + math.cos(a) * 17 * r, cy + math.sin(a) * 14 * r))
    for k, (sc, col) in enumerate(((1.0, '#8fd8e3'), (0.92, '#3fb3d6'), (0.74, '#2486c4'), (0.48, '#1f6fb0'))):
        s.add2((0, -100 + k), [P((cx + (x - cx) * sc, cy + (y - cy) * sc, 0)) for x, y in pts], col)
    s.add2((0, -95), [P(p) for p in [(2, -10, 0), (7, -10, 0), (8, -7, 0), (3, -7, 0)]], '#e6d7a8')
    for i in range(8):
        x0, y0 = rng.uniform(-12, 8), rng.uniform(-14, 4)
        s.raw((0, -94), '<path d="M%sZ" fill="#d6f3fa" opacity="0.7">%s</path>' % (
            'L'.join('%s %s' % (f2(a), f2(b)) for a, b in [P((x0, y0, 0)), P((x0 + 3, y0, 0)), P((x0 + 1.5, y0 + 0.4, 0))]),
            anim('opacity', '0.7;0.15;0.7', rng.uniform(2.5, 4.5), rng.uniform(0, 3))))
    # 前方（+X、+Y）一塊塊方正的油菜花田與青草田
    for (x0, y0, w, d) in [(14, -12, 6, 6), (14, -6, 6, 6), (14, 0, 6, 6), (14, 6, 6, 6), (8, 12, 6, 6), (2, 12, 6, 6),
                           (-4, 12, 6, 6), (-10, 12, 6, 6), (20, -12, 4, 6), (20, -6, 4, 6), (20, 0, 4, 6), (20, 6, 4, 6),
                           (8, 18, 6, 4), (2, 18, 6, 4), (-4, 18, 6, 4), (14, 12, 6, 6), (20, 12, 4, 6), (14, 18, 6, 4)]:
        yel = rng.random() < 0.7
        pal = YEL[rng.randrange(2)] if yel else GRN[rng.randrange(2)]
        q = [(x0 + 0.15, y0 + 0.15, 0.1), (x0 + w - 0.15, y0 + 0.15, 0.1), (x0 + w - 0.15, y0 + d - 0.15, 0.1), (x0 + 0.15, y0 + d - 0.15, 0.1)]
        s.face((0, -60), q, pal)
        if yel:
            for k in range(3):
                yy = y0 + (k + 0.5) * d / 3
                s.add2((0, -59), [P((x0 + 0.4, yy - 0.12, 0.12)), P((x0 + w - 0.4, yy - 0.12, 0.12)), P((x0 + w - 0.4, yy + 0.12, 0.12)), P((x0 + 0.4, yy + 0.12, 0.12))], '#fff4a6', 0.9, exp=0)
    # 田埂之間的草地底
    s.add2((0, -70), [P(p) for p in [(14, -12, 0), (24, -12, 0), (24, 22, 0), (-10, 22, 0), (-10, 12, 0), (14, 12, 0)]], GRN[0][1])
    # 白塔與經幡
    bx, by = -7, 15
    top = chorten(Xf(s, bx, by, 1.6), (1, bx + by), bx, by)
    top = (top[0], top[1], top[2] * 1.6)
    pole = (8, 12, 0)
    s.box((1, pole[0] + pole[1]), pole[0] - 0.15, pole[1] - 0.15, 0, 0.3, 0.3, 9, TRUNK)
    a = P((top[0], top[1], top[2] - 1.5))
    b = P((pole[0], pole[1], 9))
    g = s.sub()
    g.add2((0,), [a, b, (b[0], b[1] + 0.18), (a[0], a[1] + 0.18)], '#6b5a48', exp=0.0)
    cols = ['#3a7bd5', '#ffffff', '#e04a3a', '#3cae5a', '#f2c230']
    for i in range(1, 14):
        tt = i / 14
        px = a[0] + (b[0] - a[0]) * tt
        py = a[1] + (b[1] - a[1]) * tt + math.sin(tt * math.pi) * 1.8
        f1 = 'M%s %sL%s %sL%s %sZ' % (f2(px), f2(py), f2(px + 1.0), f2(py + 0.1), f2(px + 0.35), f2(py + 1.3))
        f3 = 'M%s %sL%s %sL%s %sZ' % (f2(px), f2(py), f2(px + 1.1), f2(py + 0.45), f2(px + 0.7), f2(py + 1.25))
        g.items.append(((1,), '<path d="%s" fill="%s">%s</path>' % (f1, cols[i % 5], anim('d', ';'.join([f1, f3, f1]), 1.5 + (i % 3) * 0.3, i * 0.12))))
    s.group((2,), g)
    # 羊群（湖邊草地）
    for (x, y) in [(10, 3), (12, 7), (16, 4), (6, 9)]:
        sheep(s, (1, x + y), x, y, rng)
    # 白塔旁的影子
    s.add2((0, -58), [P(p) for p in [(bx + 3, by - 3, 0), (bx + 7, by - 1, 0), (bx + 7, by + 3, 0), (bx + 3, by + 3, 0)]], SHADOW, 0.18)
    # 水鳥盤旋
    bird = '<path d="M0 0L1.3 -0.8L1.7 0L2.1 -0.8L3.4 0L1.7 0.5Z" fill="#ffffff"/>'
    for (bxx, byy, d) in [(-6, -8, 11), (4, -14, 13)]:
        p = P((bxx, byy, 7))
        s.raw((3,), '<g transform="translate(%s %s)">%s%s</g>' % (f2(p[0]), f2(p[1]), bird, anim_tr('0 0;6 -1.5;12 0;6 1.5;0 0', d)))
    return s.svg('青海湖（2.5D，低多邊形）：中國最大的鹹水湖，湖面由岸邊的淺藍綠往湖心漸深成寶藍色，湖中有一座小沙島，波光一閃一閃；湖的後方兩側是一圈頂上覆雪的祁連山；湖前方是一塊塊方正的金黃色油菜花田與青草田，白色藏式佛塔頂著金色塔剎，五色經幡從塔頂拉到木桿上隨風飄動，湖邊草地上有幾隻綿羊，白色水鳥在湖上盤旋（動畫）。光源左上，不描邊')
