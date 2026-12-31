from eng import *

WHITE = ('#ffffff', '#e9eef3', '#c4cdd7')
FACADE = ('#8a929b', '#666e77', '#454b53')
FIN = ('#d9dee3', '#b6bdc4', '#8d959d')
HOLE = '#566270'
GLASSG = ('#cfeee0', '#a5d8c4', '#7bb8a2')


def hexgrid_roof(s, key, rx, ry, H, dome, size, rng):
    def zf(x, y):
        u = 1 - (x / rx) ** 2 - (y / ry) ** 2
        return H + dome * max(u, 0) ** 0.6

    # 屋頂底面（六角瓦片下的淺灰底）
    n = 24
    edge = [(math.cos(2 * math.pi * i / n) * rx, math.sin(2 * math.pi * i / n) * ry) for i in range(n)]
    top = (0, 0, zf(0, 0) - 0.2)
    for i in range(n):
        a, b = edge[i], edge[(i + 1) % n]
        s.face(key + (0,), [(a[0], a[1], H), (b[0], b[1], H), top], ('#d7dde3', '#bfc6ce', '#9aa3ad'))
    # 一片片微微鼓起的六角形瓦
    w = size * math.sqrt(3)
    row = 0
    y = -ry
    while y <= ry:
        x = -rx + (w / 2 if row % 2 else 0)
        while x <= rx:
            if (x / rx) ** 2 + (y / ry) ** 2 < 0.86:
                vs = []
                for k in range(6):
                    a = math.pi / 6 + k * math.pi / 3
                    vx, vy = x + math.cos(a) * size * 0.93, y + math.sin(a) * size * 0.93
                    vs.append((vx, vy, zf(vx, vy) + 0.05))
                c = (x, y, zf(x, y) + 0.55)
                for k in range(6):
                    s.face(key + (1, x + y), [vs[k], vs[(k + 1) % 6], c], WHITE, out=(x, y, -50))
            x += w
        y += size * 1.5
        row += 1


def drum(s, key, rx, ry, H, rng):
    n = 22
    pts = [(math.cos(2 * math.pi * i / n) * rx, math.sin(2 * math.pi * i / n) * ry) for i in range(n)]
    for i in range(n):
        a, b = pts[i], pts[(i + 1) % n]
        col = s.face(key + (0,), [(a[0], a[1], 0), (b[0], b[1], 0), (b[0], b[1], H), (a[0], a[1], H)], FACADE, out=(0, 0, H / 2))
        if col is None:
            continue
        # 斜向的白色鰭片
        def L(u, z):
            return (a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, z)
        for t in (0.0, 0.5):
            if i % 2 == 0:
                q = [L(t + 0.02, 0.3), L(t + 0.14, 0.3), L(t + 0.48, H - 0.2), L(t + 0.36, H - 0.2)]
            else:
                q = [L(t + 0.36, 0.3), L(t + 0.48, 0.3), L(t + 0.14, H - 0.2), L(t + 0.02, H - 0.2)]
            q = [(p[0] * 1.012, p[1] * 1.012, p[2]) for p in q]
            s.face(key + (0, 500), q, FIN, out=(0, 0, H / 2))
    # 屋簷：外挑一圈
    for i in range(n):
        a, b = pts[i], pts[(i + 1) % n]
        s.face(key + (0, 600), [(a[0] * 1.04, a[1] * 1.04, H - 0.6), (b[0] * 1.04, b[1] * 1.04, H - 0.6), (b[0] * 1.04, b[1] * 1.04, H + 0.2), (a[0] * 1.04, a[1] * 1.04, H + 0.2)], WHITE, out=(0, 0, H / 2))


def module(s, key, cx, cy, z, r, h, top=True):
    """音浪塔的六角柱單元：白色格架，面上開三角形洞"""
    ring0 = ring(cx, cy, z, r, r, 6, 0)
    ring1 = ring(cx, cy, z + h, r, r, 6, 0)
    o = (cx, cy, z + h / 2)
    for i in range(6):
        a0, b0, a1, b1 = ring0[i], ring0[(i + 1) % 6], ring1[i], ring1[(i + 1) % 6]
        col = s.face(key, [a0, b0, b1, a1], WHITE, out=o)
        if col is None:
            continue

        def L(u, v):
            return tuple(a0[k] + (b0[k] - a0[k]) * u + (a1[k] - a0[k]) * v for k in range(3))
        hc = mix(HOLE, col, 0.2)
        s.face(key + (500,), [L(0.5, 0.1), L(0.86, 0.72), L(0.14, 0.72)], hc, out=o)
        s.face(key + (500,), [L(0.5, 0.9), L(0.14, 0.28), L(0.86, 0.28)], hc, out=o)
    if top:
        s.face(key + (900,), ring1, WHITE, out=(cx, cy, z))


def honeycomb(s, key, F, o, R):
    col = s.face(key, F, WHITE, out=o)
    if col is None:
        return
    n = newell(F)
    if dot(n, [F[0][i] - o[i] for i in range(3)]) < 0:
        n = [-v for v in n]
    hole = shade(n, ('#93a0ae', '#6f7c8a', '#4f5966'))
    O = F[0]
    U = [F[1][i] - O[i] for i in range(3)]
    V = [F[3][i] - O[i] for i in range(3)]
    W = math.sqrt(dot(U, U))
    Hh = math.sqrt(dot(V, V))
    U = [c / W for c in U]
    V = [c / Hh for c in V]

    def at(u, v):
        return P([O[i] + U[i] * u + V[i] * v for i in range(3)])
    w = math.sqrt(3) * R

    def clip(poly):
        for (axis, lim, keep_ge) in ((0, 0.0, True), (0, W, False), (1, 0.0, True), (1, Hh, False)):
            out = []
            n = len(poly)
            for i in range(n):
                A, B = poly[i], poly[(i + 1) % n]
                ina = (A[axis] >= lim) if keep_ge else (A[axis] <= lim)
                inb = (B[axis] >= lim) if keep_ge else (B[axis] <= lim)
                if ina:
                    out.append(A)
                if ina != inb:
                    tt = (lim - A[axis]) / (B[axis] - A[axis])
                    out.append((A[0] + (B[0] - A[0]) * tt, A[1] + (B[1] - A[1]) * tt))
            poly = out
            if len(poly) < 3:
                return None
        return poly

    def put(k, pts, colr):
        c = clip(pts)
        if c:
            s.add2(k, [at(a, b) for a, b in c], colr, exp=0)
    row = 0
    v = 0.0
    while v < Hh + R:
        u = (w / 2 if row % 2 else 0)
        while u < W + w:
            def poly(sc, ks, rot=0.0):
                return [(u + math.cos(math.pi / 2 + rot + k * 2 * math.pi / ks) * R * sc, v + math.sin(math.pi / 2 + rot + k * 2 * math.pi / ks) * R * sc) for k in range(ks)]
            put(key + (1,), poly(0.8, 6), hole)
            put(key + (2,), poly(0.8, 3), col)
            put(key + (2,), poly(0.8, 3, math.pi), col)
            put(key + (3,), poly(0.5, 3), hole)
            put(key + (3,), poly(0.5, 3, math.pi), hole)
            u += w
        v += R * 1.5
        row += 1


HOLE = ('#8796a6', '#66727f', '#4a535e')


def _put_lattice(s, key, tris, n, col, hole):
    for tri in tris:
        c = [sum(p[i] for p in tri) / 3 for i in range(3)]
        s.add2(key + (1,), [P([c[i] + (p[i] - c[i]) * 0.66 for i in range(3)]) for p in tri], hole, exp=0)


def trilattice_hex(s, key, F, ctr, o, R, n=3):
    col = s.face(key, F, WHITE, out=o)
    if col is None:
        return
    nrm = newell(F)
    if dot(nrm, [F[0][i] - o[i] for i in range(3)]) < 0:
        nrm = [-v for v in nrm]
    hole = shade(nrm, HOLE)
    tris = []
    for k in range(6):
        A, B = F[k], F[(k + 1) % 6]
        # 把 (ctr, A, B) 這個正三角形切成 n*n 個小三角形
        def pt(i, j):
            return [ctr[m] + (A[m] - ctr[m]) * i / n + (B[m] - ctr[m]) * j / n for m in range(3)]
        for i in range(n):
            for j in range(n - i):
                tris.append([pt(i, j), pt(i + 1, j), pt(i, j + 1)])
                if i + j < n - 1:
                    tris.append([pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)])
    _put_lattice(s, key, tris, n, col, hole)


def trilattice_rect(s, key, F, o, R):
    col = s.face(key, F, WHITE, out=o)
    if col is None:
        return
    nrm = newell(F)
    if dot(nrm, [F[0][i] - o[i] for i in range(3)]) < 0:
        nrm = [-v for v in nrm]
    hole = shade(nrm, HOLE)
    A, B, C, D = F   # A-B 為六角邊（長 R），B-C 沿深度
    L = math.sqrt(sum((C[i] - B[i]) ** 2 for i in range(3)))
    m = max(1, int(round(L / (R / 2))))
    nn = 2
    tris = []

    def pt(u, v):
        return [A[i] + (B[i] - A[i]) * u + (D[i] - A[i]) * v for i in range(3)]
    for j in range(m):
        for i in range(nn):
            u0, u1 = i / nn, (i + 1) / nn
            v0, v1 = j / m, (j + 1) / m
            if (i + j) % 2 == 0:
                tris.append([pt(u0, v0), pt(u1, v0), pt((u0 + u1) / 2, v1)])
            else:
                tris.append([pt(u0, v1), pt(u1, v1), pt((u0 + u1) / 2, v0)])
    _put_lattice(s, key, tris, nn, col, hole)


def build():
    s = Scene(5, sep=True)
    rng = s.rng
    # 背後與左側的港灣水面
    water = [(-36, -44, -0.3), (2, -44, -0.3), (2, -18, -0.3), (-36, -18, -0.3)]
    s.add2((0, 0), [P(p) for p in water], '#4fb4d4')
    for i in range(7):
        x0, y0 = rng.uniform(-34, -6), rng.uniform(-42, -20)
        s.add2((0, 1), [P((x0, y0, 0)), P((x0 + 5, y0, 0)), P((x0 + 2.5, y0 + 0.5, 0))], '#a8e0ee', 0.6)
    # 音浪塔（海音館右後方）：一根根橫放的六角柱（軸朝觀眾）像蜂巢一樣疊起來，下窄上寬；
    # 端面與側面都是白色三角形格架、格子裡透出深色
    R = 5.4
    TX, TY = 12, -16
    cells = [(0, 0, 7), (1, 0, 6), (0, 1, 8), (1, 1, 7), (-1, 1, 5), (0, 2, 7), (1, 2, 8), (-1, 2, 6), (2, 2, 5),
             (0, 3, 8), (1, 3, 6), (-1, 3, 7), (2, 3, 6), (0, 4, 6), (1, 4, 7), (-1, 4, 5), (2, 4, 4), (0, 5, 5)]
    hexes = []
    for (c, r, dep) in cells:
        cx = TX + c * 1.5 * R
        cz = R * math.sqrt(3) / 2 + (r + (0.5 if c % 2 else 0)) * R * math.sqrt(3) - (R * math.sqrt(3) / 2 if r == 0 and c % 2 == 0 else 0) * 0
        cz = R * math.sqrt(3) / 2 * 0.0 + r * R * math.sqrt(3) + (R * math.sqrt(3) / 2 if c % 2 else 0) + R * 0.6
        y1 = TY + dep / 2 + (r % 2) * 1.2
        y0 = y1 - dep
        hexes.append((cx + cz + (y0 + y1) / 2, cx, cz, y0, y1))
    hexes.sort()
    for (dkey, cx, cz, y0, y1) in hexes:
        key = (1, -20, dkey)
        V = [(cx + math.cos(k * math.pi / 3) * R, cz + math.sin(k * math.pi / 3) * R) for k in range(6)]
        o = (cx, (y0 + y1) / 2, cz)
        # 側面（六個長方形）
        for k in range(6):
            a0, a1 = V[k], V[(k + 1) % 6]
            F = [(a0[0], y1, a0[1]), (a1[0], y1, a1[1]), (a1[0], y0, a1[1]), (a0[0], y0, a0[1])]
            trilattice_rect(s, key + (k,), F, o, R)
        # 前端六角面
        F = [(v[0], y1, v[1]) for v in V]
        trilattice_hex(s, key + (9,), F, (cx, y1, cz), o, R)
    # 右側的綠色玻璃量體
    s.box((1, 23 - 2), 19, -6, 0, 8, 7, 5, GLASSG)
    for i in range(4):
        s.face((1, 23 - 2, 900), [(19 + i * 2 + 0.2, 1.02, 0.3), (19 + i * 2 + 0.4, 1.02, 0.3), (19 + i * 2 + 0.4, 1.02, 4.7), (19 + i * 2 + 0.2, 1.02, 4.7)], '#e8f7f0', out=(20, -5, 2))
    # 海音館：低矮的橢圓形鼓狀建築，深灰斜鰭立面＋白色六角形鼓起的屋頂
    rx, ry, H = 17, 13, 6.5
    drum(s, (1, 40), rx, ry, H, rng)
    hexgrid_roof(s, (1, 41), rx * 1.03, ry * 1.03, H + 0.2, 3.2, 3.0, rng)
    # 前方沿岸的白色迴廊（細長低矮）
    for i in range(6):
        x = -14 + i * 6
        s.box((1, x + 17 + 40), x, 16, 0, 5.4, 2.2, 1.2, WHITE)
        s.box((1, x + 17 + 40.5), x + 0.2, 16.2, 1.2, 0.4, 0.4, 1.4, WHITE)
    # 塔上的燈：幾個三角洞輪流亮起（動畫）
    lights = ''
    LED = ['#ffd35c', '#7ad7ff', '#ff7eb6', '#b892ff']
    for i in range(8):
        hh = hexes[rng.randrange(len(hexes))]
        p = P((hh[1] + rng.uniform(-2, 2), hh[4] + 0.05, hh[2] + rng.uniform(-2, 2)))
        c = LED[i % 4]
        lights += '<path d="M%s %sL%s %sL%s %sZ" fill="%s" opacity="0">%s</path>' % (
            f2(p[0] - 0.8), f2(p[1] + 0.6), f2(p[0] + 0.8), f2(p[1] + 0.6), f2(p[0]), f2(p[1] - 0.9), c,
            anim('opacity', '0;0.9;0', rng.uniform(2.5, 4.5), rng.uniform(0, 4)))
    s.raw((1, 39), '<g>%s</g>' % lights)
    # 渡輪
    f = s.sub()
    bx, by = -32, -36
    f.box((0,), bx, by, -0.3, 8, 3, 1.2, ('#ffffff', '#e1e6ea', '#b8c0c8'))
    f.box((0,), bx, by, -0.3, 8, 3, 0.4, ('#e45a4a', '#c43e33', '#922c25'))
    f.box((0,), bx + 2, by + 0.5, 0.9, 4.5, 2, 1.2, ('#ffffff', '#dfe5ea', '#b5bec6'))
    f.box((0,), bx + 2.3, by + 0.5, 1.4, 3.9, 2.05, 0.5, ('#5d8db8', '#3f6c96', '#2d4f70'))
    s.group((0, 2), f, anim_tr('0 0;14 7;14 7;0 0;0 0', 16))
    return s.svg('高雄流行音樂中心（2.5D，低多邊形）：高雄港邊的海音館是低矮的橢圓形鼓狀建築，立面是深灰色、斜向排列的白色鰭片，屋頂鋪滿一片片微微鼓起的白色六角形瓦；右後方是音浪塔，一根根橫放的六角柱像蜂巢一樣疊起來、下窄上寬，輪廓呈鋸齒狀，端面與側面都是白色三角形格架、格子裡透出深色，格裡的燈輪流亮起；右側是綠色玻璃量體，前方是白色迴廊，港內渡輪來回（動畫）。光源左上，不描邊')
