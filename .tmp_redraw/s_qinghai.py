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
    s = Scene(73)
    rng = s.rng
    # 後方雪山
    noise = {}

    def nz(x, y):
        k = (round(x / 2.5), round(y / 2.5))
        if k not in noise:
            noise[k] = rng.uniform(-1, 1)
        return noise[k]

    def hf(x, y):
        d, u = x + y, x - y
        t = (-d - 44) / 18
        if t <= 0 or abs(u) > 66 or d < -72:
            return 0
        ridge = 9 + 3.5 * math.sin(u / 11 + 1) + 2.5 * math.sin(u / 5.3)
        ridge *= min(1, (66 - abs(u)) / 14)
        return max(0, ridge * min(1, t) ** 0.8 * (1.1 - 0.25 * max(0, t - 1)) + nz(x, y) * 1.3)

    def mcol(n, c):
        z = c[2]
        if z > 9.5 + rng.uniform(-1, 1):
            return ('#ffffff', '#e3edf5', '#b9c9d8')
        if z > 5.5:
            return ('#a99f88', '#857c67', '#615a4b')
        return GRN[rng.randrange(2)]
    hfield(s, (0,), hf, -70, 12, -70, 12, 4, rng, mcol, cut=0.6, jit=0.05)
    # 湖面：深藍，近岸漸淺
    pts = []
    for i in range(20):
        a = 2 * math.pi * i / 20
        r = 1 + 0.07 * math.sin(a * 3 + 1) + rng.uniform(-0.03, 0.03)
        pts.append((math.cos(a) * 58 * r, -20 + math.sin(a) * 22 * r))
    for k, (sc, col) in enumerate(((1.0, '#8fd8e3'), (0.93, '#3fb3d6'), (0.76, '#2486c4'), (0.5, '#1f6fb0'))):
        s.add2((0, -100 + k), [P(UD(u * sc, -20 + (d + 20) * sc)) for u, d in pts], col)
    # 湖心沙島（鳥島）
    s.add2((0, -95), [P(p) for p in [UD(14, -24), UD(22, -25), UD(25, -21), UD(17, -20)]], '#e6d7a8')
    for i in range(8):
        x0, y0, _ = UD(rng.uniform(-40, 40), rng.uniform(-32, -8))
        s.raw((0, -94), '<path d="M%sZ" fill="#d6f3fa" opacity="0.7">%s</path>' % (
            'L'.join('%s %s' % (f2(a), f2(b)) for a, b in [P((x0, y0, 0)), P((x0 + 5, y0, 0)), P((x0 + 2.5, y0 + 0.5, 0))]),
            anim('opacity', '0.7;0.15;0.7', rng.uniform(2.5, 4.5), rng.uniform(0, 3))))
    # 前景：油菜花田與青草田，一條一條
    d = 6.0
    i = 0
    s.face((0, -60), [UD(-60, 0), UD(60, 0), UD(60, 6.2), UD(-60, 6.2)], GRN[0])
    while d < 34:
        w = rng.uniform(3.0, 4.6)
        pal = YEL[i % 2] if i % 3 != 2 else GRN[i % 2]
        lim = 60 - (d - 6) * 0.6
        for uu in range(-60, 60, 12):
            if uu + 12 < -lim or uu > lim:
                continue
            q = [UD(uu, d + rng.uniform(-0.3, 0.3)), UD(uu + 12, d + rng.uniform(-0.3, 0.3)), UD(uu + 12, d + w), UD(uu, d + w)]
            s.face((0, -50 + d), q, pal, jit=0.04)
        if pal in YEL:
            for k in range(7):
                p = P(UD(rng.uniform(-lim, lim), d + rng.uniform(0.5, w - 0.5), 0.05))
                s.add2((0, -50 + d + 0.1), [(p[0] - 0.6, p[1]), (p[0], p[1] - 0.3), (p[0] + 0.6, p[1]), (p[0], p[1] + 0.3)], '#fff4a6', 0.9, exp=0)
        d += w
        i += 1
    # 白塔與經幡
    cx, cy, _ = UD(-34, 14)
    top = chorten(Xf(s, cx, cy, 1.7), (1, cx + cy), cx, cy)
    top = (top[0], top[1], top[2] * 1.7)
    pole = UD(-6, 20)
    pk = (1, 20)
    s.box(pk, pole[0] - 0.15, pole[1] - 0.15, 0, 0.3, 0.3, 9, TRUNK)
    a = P((top[0], top[1], top[2] - 1.5))
    b = P((pole[0], pole[1], 9))
    g = s.sub()
    g.add2((0,), [a, b, (b[0], b[1] + 0.18), (a[0], a[1] + 0.18)], '#6b5a48', exp=0.0)
    cols = ['#3a7bd5', '#ffffff', '#e04a3a', '#3cae5a', '#f2c230']
    for i in range(1, 16):
        t = i / 16
        px = a[0] + (b[0] - a[0]) * t
        py = a[1] + (b[1] - a[1]) * t + math.sin(t * math.pi) * 2.2
        c = cols[i % 5]
        f1 = 'M%s %sL%s %sL%s %sZ' % (f2(px), f2(py), f2(px + 1.1), f2(py + 0.1), f2(px + 0.4), f2(py + 1.5))
        f2_ = 'M%s %sL%s %sL%s %sZ' % (f2(px), f2(py), f2(px + 1.2), f2(py + 0.5), f2(px + 0.8), f2(py + 1.4))
        g.items.append(((1,), '<path d="%s" fill="%s">%s</path>' % (f1, c, anim('d', ';'.join([f1, f2_, f1]), 1.5 + (i % 3) * 0.3, i * 0.12))))
    s.group((1, 40), g)
    # 羊群
    for (x, y, _) in [UD(10, 18), UD(16, 22), UD(22, 17), UD(28, 24), UD(13, 27)]:
        sheep(s, (1, x + y), x, y, rng)
    # 水鳥盤旋
    bird = '<path d="M0 0L1.3 -0.8L1.7 0L2.1 -0.8L3.4 0L1.7 0.5Z" fill="#ffffff"/>'
    for (bx, by, d) in [(-10, -24, 11), (6, -30, 13)]:
        p = P((bx, by, 6))
        s.raw((2,), '<g transform="translate(%s %s)">%s%s</g>' % (f2(p[0]), f2(p[1]), bird, anim_tr('0 0;6 -1.5;12 0;6 1.5;0 0', d)))
    return s.svg('青海湖（2.5D，低多邊形）：中國最大的鹹水湖，湖面由岸邊的淺藍綠往湖心漸深成寶藍色，湖中有一座小沙島，波光一閃一閃；湖後方是一列頂上覆雪的祁連山；前景是一條條金黃色油菜花田與青草田，白色藏式佛塔頂著金色塔剎，五色經幡從塔頂拉到木桿上隨風飄動，田邊有幾隻綿羊，白色水鳥在湖上盤旋（動畫）。光源左上，不描邊')
