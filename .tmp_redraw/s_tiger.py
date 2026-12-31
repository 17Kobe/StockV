from eng import *

ROCK = [('#b9b6ad', '#8f8c85', '#64625d'), ('#aeaba3', '#86837c', '#5c5a55'), ('#c2beb3', '#97938a', '#6a6761')]
WALL = ('#fdfaf2', '#ece5d4', '#c9bfa9')
MAROON = ('#a8402c', '#86301f', '#5f2116')
GOLD = ('#f5c64f', '#d89e2c', '#a5701b')
WIN = '#3a2a22'


def hip_roof(s, key, x, y, z, w, d, over, rise, pal, top=True):
    a = [(x - over, y - over, z), (x + w + over, y - over, z), (x + w + over, y + d + over, z), (x - over, y + d + over, z)]
    ins = min(w, d) * 0.32
    b = [(x + ins, y + ins, z + rise), (x + w - ins, y + ins, z + rise), (x + w - ins, y + d - ins, z + rise), (x + ins, y + d - ins, z + rise)]
    s.loft(key, [a, b], pal, cap=top, tri=False)
    return b


def temple(s, key, x, y, z, w, d, h, rng, tiers=1):
    s.box(key, x, y, z, w, d, h - 1.3, WALL)
    s.box(key, x, y, z + h - 1.3, w, d, 1.3, MAROON)
    # 前立面與側立面的窗
    k = key + (500,)
    nwin = max(1, int(w / 2.2))
    for i in range(nwin):
        wx = x + (i + 0.5) * w / nwin - 0.5
        for wz in (z + h * 0.32, z + h * 0.32 + 1.6) if h > 4.5 else (z + h * 0.35,):
            s.face(k, [(wx - 0.15, y + d + 0.02, wz - 0.15), (wx + 1.15, y + d + 0.02, wz - 0.15), (wx + 1.15, y + d + 0.02, wz + 1.2), (wx - 0.15, y + d + 0.02, wz + 1.2)], MAROON, out=(wx, y, wz))
            s.face(k + (1,), [(wx, y + d + 0.04, wz), (wx + 1, y + d + 0.04, wz), (wx + 1, y + d + 0.04, wz + 1.05), (wx, y + d + 0.04, wz + 1.05)], WIN, out=(wx, y, wz))
    nside = max(1, int(d / 2.4))
    for i in range(nside):
        wy = y + (i + 0.5) * d / nside - 0.5
        wz = z + h * 0.36
        s.face(k + (1,), [(x + w + 0.04, wy, wz), (x + w + 0.04, wy + 1, wz), (x + w + 0.04, wy + 1, wz + 1.05), (x + w + 0.04, wy, wz + 1.05)], WIN, out=(x, wy, wz))
    b = hip_roof(s, key, x, y, z + h, w, d, 0.7, 1.3, GOLD)
    if tiers > 1:
        cx, cy = (b[0][0] + b[2][0]) / 2, (b[0][1] + b[2][1]) / 2
        ww = b[1][0] - b[0][0]
        dd = b[2][1] - b[1][1]
        s.box(key, cx - ww / 2 + 0.2, cy - dd / 2 + 0.2, z + h + 1.3, ww - 0.4, dd - 0.4, 1.0, MAROON)
        b2 = hip_roof(s, key, cx - ww / 2 + 0.2, cy - dd / 2 + 0.2, z + h + 2.3, ww - 0.4, dd - 0.4, 0.6, 1.1, GOLD)
        c2 = cen(b2)
        s.loft(key, [ring(c2[0], c2[1], c2[2], 0.35, 0.35, 5), [(c2[0], c2[1], c2[2] + 1.6)] * 5], GOLD, cap=False)


def build():
    s = Scene(9)
    rng = s.rng
    # 懸崖：後方一塊縱向的岩壁（比以前窄，留出寺院的分量）
    n = 9
    jit = [rng.uniform(0.75, 1.15) for _ in range(n)]
    cx, cy = -2, -10
    zs = [0, 7, 14, 21, 28, 34, 40]
    rings = []
    for k, z in enumerate(zs):
        sc = 1 - 0.1 * math.sin(k * 0.9) + (0.1 if k == 2 else 0)
        rings.append(ring(cx + rng.uniform(-0.8, 0.8), cy + rng.uniform(-0.6, 0.6), z, 14 * sc, 8 * sc, n, 0.3,
                          [j * rng.uniform(0.92, 1.06) for j in jit]))

    def rmat(nv, c):
        return ROCK[rng.randrange(3)]
    rings[-1] = [(px, py, pz + rng.uniform(-2.5, 1.5)) for (px, py, pz) in rings[-1]]
    s.loft((0, -20), rings, rmat, cap=False, jit=0.05)
    T = rings[-1]
    ct = cen(T)
    apex = (ct[0] + 2, ct[1] - 1, ct[2] + 2)
    for i in range(n):
        s.face((0, -20), [T[i], T[(i + 1) % n], apex], ('#6f9e4c', '#4f7f3b', '#36602c'), jit=0.06)
    tz = zs[-1]
    for i in range(14):
        a = rng.uniform(0, 6.3)
        r = rng.uniform(0, 0.8)
        pine(s, (0, -20), cx + math.cos(a) * 11 * r, cy + math.sin(a) * 6 * r, tz + 0.5 - 1.5 * r, rng.uniform(2.6, 3.8), rng)
    # 寺院：貼著崖面、一層層錯落的殿堂
    plats = [(-10, -2, 15, 9, 5), (1, -1, 13, 11, 6), (9, 1, 19, 8, 5), (-4, 3, 9, 8, 4.5)]
    for (x, y, z, w, d) in plats:
        # 托住殿堂的岩台（往下收）
        r0 = ring(x + w / 2, y + d / 2, z - 7, w * 0.35, d * 0.35, 6, 0.4, 0.15, rng)
        r1 = ring(x + w / 2, y + d / 2, z, w * 0.62, d * 0.62, 6, 0.4, 0.08, rng)
        s.loft((0, x + y + d - 1), [r0, r1], rmat, cap=True, jit=0.05)
    temple(s, (0, -10 + -2 + 6), -10, -2, 15, 9, 5, 5.5, rng)
    temple(s, (0, 1 + -1 + 8), 1, -1, 19, 9, 6, 6.5, rng, tiers=2)
    temple(s, (0, 9 + 1 + 6), 9, 1, 13, 7, 5, 5, rng)
    temple(s, (0, -4 + 3 + 6), -4, 3, 9, 7, 4.5, 4.5, rng)
    # 經幡：從寺院往左下拉
    g = s.sub()
    cols = ['#3a7bd5', '#ffffff', '#e04a3a', '#3cae5a', '#f2c230']
    a = P((-10, 3, 14))
    b = P((-26, 18, 2))
    g.add2((0,), [a, b, (b[0], b[1] + 0.25), (a[0], a[1] + 0.25)], '#6b5a48', exp=0.0)
    for i in range(1, 12):
        t = i / 12
        px = a[0] + (b[0] - a[0]) * t
        py = a[1] + (b[1] - a[1]) * t + math.sin(t * math.pi) * 1.5
        c = cols[i % 5]
        flag = '<path d="M%s %sL%s %sL%s %sZ" fill="%s">%s</path>' % (
            f2(px), f2(py), f2(px + 1.1), f2(py + 0.2), f2(px + 0.3), f2(py + 1.4), c,
            anim('d', 'M%s %sL%s %sL%s %sZ;M%s %sL%s %sL%s %sZ;M%s %sL%s %sL%s %sZ' % (
                f2(px), f2(py), f2(px + 1.1), f2(py + 0.2), f2(px + 0.3), f2(py + 1.4),
                f2(px), f2(py), f2(px + 1.2), f2(py + 0.5), f2(px + 0.7), f2(py + 1.4),
                f2(px), f2(py), f2(px + 1.1), f2(py + 0.2), f2(px + 0.3), f2(py + 1.4)), 1.6 + (i % 3) * 0.3, i * 0.15))
        s.pts.extend([(px, py), (px + 1.2, py + 1.4)])
        g.items.append(((1,), flag))
    s.group((0, 40), g)
    # 崖下雲霧
    for i, (dd, zz) in enumerate(((-8, 5), (14, 3), (30, 1))):
        c = s.sub()
        for u in sorted(rng.uniform(-14, 14) for _ in range(3)):
            px, py = P((dd / 2 + u, dd / 2 - u, zz))
            cloud(c, (0,), px, py, rng.uniform(10, 15), rng, op=0.95)
        s.group((0, dd + 3), c, anim_tr('0 0;4 0.6;0 0;-4 -0.6;0 0', 12 + i * 2, i * 1.5))
    # 盤旋的鳥
    bird = '<path d="M0 0L1.2 -0.7L1.6 0L2 -0.7L3.2 0L1.6 0.5Z" fill="#3a3a3a"/>'
    s.raw((9,), '<g transform="translate(-22 -36)">%s%s</g>' % (bird, anim_tr('0 0;8 2;16 0;8 -2;0 0', 12)), [(-22, -36)])
    return s.svg('虎穴寺（帕羅塔克桑寺，2.5D，低多邊形）：不丹帕羅山谷上方，灰色花崗岩懸崖頂長著松樹；懸崖半腰的突岩上錯落著四座白牆、紅色簷帶、深色窗戶的殿堂，屋頂是金色歇山頂，主殿是兩層金頂加寶頂；五色經幡從寺院往山谷拉下、隨風飄動，雲霧在崖下緩緩流動，鳥兒在崖前盤旋（動畫）。依印象畫、可能與實景不符。光源左上，不描邊')
