from eng import *

SAV = ('#d6c873', '#b5a752', '#857b3a')
FOR = ('#78b552', '#52903f', '#33652d')
HEA = ('#a9a66b', '#838153', '#5d5c3c')
ROK = ('#b8a089', '#8f7966', '#665447')
ROK2 = ('#a08a78', '#7b6758', '#56473d')
SNOW = ('#ffffff', '#e4eef6', '#bccbd9')


def hfield(s, key0, hf, x0, x1, y0, y1, step, rng, colfn, cut=0.4, jit=0.0):
    nx = int((x1 - x0) / step) + 1
    ny = int((y1 - y0) / step) + 1
    G = {}
    for i in range(nx):
        for j in range(ny):
            x = x0 + i * step + (rng.uniform(-0.35, 0.35) * step if 0 < i < nx - 1 else 0)
            y = y0 + j * step + (rng.uniform(-0.35, 0.35) * step if 0 < j < ny - 1 else 0)
            G[i, j] = (x, y, hf(x, y))
    for i in range(nx - 1):
        for j in range(ny - 1):
            a, b, c, d = G[i, j], G[i + 1, j], G[i + 1, j + 1], G[i, j + 1]
            tris = [(a, b, c), (a, c, d)] if (i + j) % 2 else [(a, b, d), (b, c, d)]
            for t in tris:
                if max(p[2] for p in t) < cut:
                    continue
                s.face(key0, list(t), colfn, cull=True, dmode='xy', jit=jit)
    return G


def acacia(s, key, x, y, h, rng):
    s.box(key, x - 0.25, y - 0.25, 0, 0.5, 0.5, h * 0.7, TRUNK)
    s.box(key, x + 0.1, y - 0.2, h * 0.45, 1.4, 0.4, 0.4, TRUNK)
    r = h * 0.75
    z = h * 0.72
    rot = rng.uniform(0, 1)
    pal = ('#8fae4a', '#6d8f38', '#4d6a2a')
    a = ring(x + 0.3, y, z, r, r * 0.8, 7, rot, 0.15, rng)
    b = ring(x + 0.3, y, z + h * 0.28, r * 0.85, r * 0.7, 7, rot, 0.1, rng)
    s.loft(key, [a, b], pal, cap=True)


def giraffe(s, key, x, y, rng):
    Y = ('#f0c25a', '#d9a23c', '#a8782a')
    for dx in (0, 1.6):
        for dy in (0, 0.6):
            s.box(key, x + dx, y + dy, 0, 0.3, 0.3, 2.4, Y)
    s.box(key, x - 0.2, y - 0.1, 2.3, 2.4, 1.1, 1.2, Y)
    # 脖子往左上（朝左）
    s.loft(key, [ring(x - 0.1, y + 0.45, 3.2, 0.45, 0.4, 4, 0.78),
                 ring(x - 1.0, y + 0.45, 6.3, 0.3, 0.3, 4, 0.78)], Y, cap=False)
    s.box(key, x - 1.9, y + 0.15, 6.0, 1.3, 0.6, 0.6, Y)
    for (dx, dy) in ((0.3, 0.2), (1.2, 0.5)):
        p = P((x + dx, y + 1.0, 3.1 - dy * 0.2))
        s.add2(key + (99,), [(p[0], p[1]), (p[0] + 0.35, p[1] - 0.1), (p[0] + 0.2, p[1] + 0.3)], '#8a5a24', exp=0.02)


def build():
    s = Scene(41)
    rng = s.rng
    R = 34.0
    noise = {}

    def nz(x, y, k=1.0):
        ix, iy = round(x * 2) / 2, round(y * 2) / 2
        if (ix, iy) not in noise:
            noise[ix, iy] = rng.uniform(-1, 1)
        return noise[ix, iy] * k

    def hf(x, y):
        r = math.hypot(x, y * 1.08)
        u = max(0.0, 1 - r / R)
        h = 44 * u ** 1.25
        if h > 32:  # 基博峰頂平台
            h = 32 + (h - 32) * 0.15
        # 火山口淺凹
        if r < 4:
            h -= (4 - r) * 0.35
        # 馬文濟峰（右後方，鋸齒狀）
        d = math.hypot(x - 15, y + 11)
        h += 9 * max(0, 1 - d / 8) ** 1.4 * (1 + 0.5 * abs(nz(x, y)))
        # 舊火山希拉（左前，較平）
        d2 = math.hypot(x + 14, y - 6)
        h += 3 * max(0, 1 - d2 / 10)
        return max(0.0, h + nz(x, y, 0.6) * min(1, u * 3))

    def col(n, c):
        z = c[2] + rng.uniform(-1.2, 1.2)
        if z > 31.5 or (z > 27 and n[2] > 0.6 and rng.random() < 0.55):
            return SNOW
        if z > 21:
            return ROK if rng.random() < 0.7 else ROK2
        if z > 14:
            return HEA
        if z > 5:
            return FOR
        return SAV
    hfield(s, (0,), hf, -36, 36, -36, 36, 3.6, rng, col, cut=1.6, jit=0.04)
    # 冰河：火山口邊緣一層層白色冰崖（階梯狀）
    for (x, y, w) in [(-4, 3, 4.5), (1, 4.5, 3.5), (-6.5, -1, 3)]:
        z = hf(x, y)
        s.box((0, x + y + 0.6), x, y, z - 0.3, w, 1.6, 1.4, SNOW)
    # 合歡樹與長頸鹿（山腳前方）
    for (x, y, h) in [(-20, 26, 3.4), (4, 31, 3.0), (24, 18, 3.6), (-30, 14, 2.8)]:
        acacia(s, (0, x + y + 2), x, y, h, rng)
    giraffe(s, (0, 33), -10, 31, rng)
    # 山腰雲帶（慢慢飄）
    for i, (dd, zz) in enumerate(((-14, 19), (6, 15), (30, 11))):
        g = s.sub()
        for u in sorted(rng.uniform(-20, 20) for _ in range(3)):
            px, py = P((dd / 2 + u, dd / 2 - u, zz))
            cloud(g, (0,), px, py, rng.uniform(10, 15), rng, op=0.92)
        s.group((0, dd + 4), g, anim_tr('0 0;4 0.5;0 0;-4 -0.5;0 0', 13 + i * 2, i * 2))
    return s.svg('吉力馬札羅山（2.5D，低多邊形）：坦尚尼亞的非洲最高峰，寬廣緩升的盾狀火山，頂端是平坦的基博峰火山口，口緣覆著白雪與階梯狀冰河，右後方是鋸齒狀的馬文濟峰；山體由上而下分成雪頂、紅褐色高山荒原、橄欖色石楠帶、綠色雨林與金黃色莽原，山腰雲帶慢慢飄，山腳有合歡樹與一隻朝左的長頸鹿（動畫）。光源左上，不描邊')
