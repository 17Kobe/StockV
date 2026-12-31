from eng import *
from s_tiger import hip_roof

GRANITE = [('#e3d3b0', '#c4b08a', '#93805f'), ('#d6cfc0', '#b3ab9a', '#857e70'), ('#e8d9b8', '#c9b38c', '#9a8464'),
           ('#cfc3a8', '#aea184', '#807560')]
ROOFT = [('#858a8f', '#64686d', '#474a4e'), ('#8c857c', '#6a645c', '#4b4640')]
GREEN = [('#8dbb5c', '#6a9944', '#4a7432'), ('#9cc468', '#77a24c', '#557937')]
WALLST = ('#c9bda2', '#a69a80', '#7a705c')


def stone_box(s, key, x, y, z, dx, dy, dz, rng, bh=1.1, bw=1.9):
    pal = GRANITE[rng.randrange(4)]
    s.box(key, x, y, z, dx, dy, dz, pal)
    k = key + (300,)
    rows = max(1, int(round(dz / bh)))
    for r in range(rows):
        z0 = z + r * dz / rows
        z1 = z0 + dz / rows
        for (L, ax) in ((dx, 'x'), (dy, 'y')):
            u = -(bw / 2 if r % 2 else 0) + rng.uniform(-0.2, 0.2)
            while u < L - 0.01:
                a, b = max(0, u) + 0.05, min(L, u + bw * rng.uniform(0.8, 1.2)) - 0.05
                if b - a > 0.25:
                    c = GRANITE[rng.randrange(4)]
                    if ax == 'x':
                        q = [(x + a, y + dy + 0.01, z0 + 0.05), (x + b, y + dy + 0.01, z0 + 0.05), (x + b, y + dy + 0.01, z1 - 0.05), (x + a, y + dy + 0.01, z1 - 0.05)]
                        s.face(k, q, c, out=(x + a, y, z0), jit=0.04)
                    else:
                        q = [(x + dx + 0.01, y + a, z0 + 0.05), (x + dx + 0.01, y + b, z0 + 0.05), (x + dx + 0.01, y + b, z1 - 0.05), (x + dx + 0.01, y + a, z1 - 0.05)]
                        s.face(k, q, c, out=(x, y + a, z0), jit=0.04)
                u = b + 0.05


def house(s, key, x, y, z, w, d, h, rng):
    stone_box(s, key, x, y, z, w, d, h, rng)
    k = key + (400,)
    # 小方窗（前、側），門
    nw = max(1, int(w / 2.4))
    for i in range(nw):
        wx = x + (i + 0.5) * w / nw - 0.45
        for wz in ((z + 1.0, z + h - 1.7) if h > 4 else (z + h - 1.8,)):
            s.face(k, [(wx, y + d + 0.03, wz), (wx + 0.9, y + d + 0.03, wz), (wx + 0.9, y + d + 0.03, wz + 0.9), (wx, y + d + 0.03, wz + 0.9)], '#3b3530', out=(wx, y, wz))
    if rng.random() < 0.6:
        dx0 = x + w * rng.uniform(0.25, 0.6)
        s.face(k, [(dx0, y + d + 0.04, z), (dx0 + 1.1, y + d + 0.04, z), (dx0 + 1.1, y + d + 0.04, z + 2.1), (dx0, y + d + 0.04, z + 2.1)], '#7a4b2e', out=(dx0, y, z))
        s.face(k, [(dx0 - 0.25, y + d + 0.05, z + 2.25), (dx0 + 1.35, y + d + 0.05, z + 2.25), (dx0 + 1.35, y + d + 0.05, z + 2.65), (dx0 - 0.25, y + d + 0.05, z + 2.65)], '#c8402f', out=(dx0, y, z))
    wy = y + d * 0.4
    s.face(k, [(x + w + 0.03, wy, z + h - 1.7), (x + w + 0.03, wy + 0.9, z + h - 1.7), (x + w + 0.03, wy + 0.9, z + h - 0.8), (x + w + 0.03, wy, z + h - 0.8)], '#3b3530', out=(x, wy, z))
    # 四坡瓦頂＋壓瓦石
    rp = ROOFT[rng.randrange(2)]
    b = hip_roof(s, key + (500,), x, y, z + h, w, d, 0.35, min(w, d) * 0.38, rp)
    rk = key + (600,)
    over = 0.35
    eave = [(x - over, y - over), (x + w + over, y - over), (x + w + over, y + d + over), (x - over, y + d + over)]
    for t in (0.35, 0.7):
        zz = z + h + (b[0][2] - z - h) * t
        # 前坡：沿 y+d 那一邊
        x0 = eave[3][0] + (b[3][0] - eave[3][0]) * t
        x1 = eave[2][0] + (b[2][0] - eave[2][0]) * t
        yy = eave[2][1] + (b[2][1] - eave[2][1]) * t
        n = max(2, int((x1 - x0) / 1.3))
        for i in range(n):
            px = x0 + (i + 0.5) * (x1 - x0) / n + rng.uniform(-0.2, 0.2)
            pp = P((px, yy, zz + 0.12))
            sz = rng.uniform(0.28, 0.4)
            s.add2(rk, [(pp[0] - sz, pp[1]), (pp[0], pp[1] - sz * 0.7), (pp[0] + sz, pp[1]), (pp[0], pp[1] + sz * 0.6)],
                   '#f1eee8' if rng.random() < 0.6 else '#bdb8af', exp=0.02)
        # 側坡
        y0 = eave[1][1] + (b[1][1] - eave[1][1]) * t
        y1 = eave[2][1] + (b[2][1] - eave[2][1]) * t
        xx = eave[1][0] + (b[1][0] - eave[1][0]) * t
        n = max(1, int((y1 - y0) / 1.4))
        for i in range(n):
            py = y0 + (i + 0.5) * (y1 - y0) / n
            pp = P((xx, py, zz + 0.12))
            sz = rng.uniform(0.25, 0.35)
            s.add2(rk, [(pp[0] - sz, pp[1]), (pp[0], pp[1] - sz * 0.7), (pp[0] + sz, pp[1]), (pp[0], pp[1] + sz * 0.6)], '#d9d5cd', exp=0.02)


def build():
    s = Scene(61, sep=True)
    rng = s.rng
    # 海灣
    sea = [(-30, 14, 0), (30, 14, 0), (34, 26, 0), (20, 36, 0), (-14, 36, 0), (-30, 28, 0)]
    def UD(u, d):
        return ((d + u) / 2, (d - u) / 2, 0)
    s.add2((0, -200), [P(UD(u, d)) for u, d in [(-50, 4), (46, 4), (44, 26), (24, 36), (-24, 36), (-48, 26)]], '#4fb8d8')
    for i in range(6):
        x0, y0, _ = UD(rng.uniform(-30, 30), rng.uniform(14, 36))
        s.add2((0, -199), [P((x0, y0, 0)), P((x0 + 5, y0, 0)), P((x0 + 2.5, y0 + 0.5, 0))], '#a9e3f0', 0.6)
    # 龜島
    tx, ty, _ = UD(-30, 22)
    tk = (1, tx + ty)
    rock = ('#a8a294', '#827c70', '#5d5850')
    s.loft(tk, [ring(tx, ty, -0.3, 4.2, 3.0, 8, 0.2, 0.12, rng), ring(tx, ty, 1.6, 3.2, 2.2, 8, 0.4, 0.12, rng),
                ring(tx, ty, 2.6, 1.6, 1.2, 8, 0.2, 0.12, rng), [(tx, ty, 3.1)] * 8], rock, cap=False, jit=0.05)
    hg = s.sub()
    hg.loft((0,), [ring(tx - 4.0, ty + 0.5, 0.3, 0.9, 0.8, 6, 0), ring(tx - 5.6, ty + 0.7, 1.4, 0.75, 0.65, 6, 0), [(tx - 6.6, ty + 0.8, 1.5)] * 6], rock, cap=False)
    s.group(tk + (999,), hg, anim_tr('0 0;-0.4 -0.25;0 0', 5))
    # 一座綠色山丘，面海的山坡上散落幾棟石屋
    noise = {}

    def nz(x, y):
        k = (round(x / 3), round(y / 3))
        if k not in noise:
            noise[k] = rng.uniform(-1, 1)
        return noise[k]
    cxm, cym = -8, -8

    def hf(x, y):
        r = math.hypot((x - cxm) / 1.0, (y - cym) / 1.0)
        h = 24 * max(0, 1 - r / 30) ** 1.7
        return max(0, h + nz(x, y) * 1.2 * min(1, h / 4))
    from s_kili import hfield

    def gcol(n, c):
        if n[2] < 0.6 and rng.random() < 0.4:
            return ('#b9b3a2', '#938d7c', '#6b6659')
        return GREEN[rng.randrange(2)]
    hfield(s, (1,), hf, -36, 20, -36, 20, 3.4, rng, gcol, cut=0.4, jit=0.05)
    spots = [(4, 8, 4.2, 3.6, 3.4), (11, 0, 4.2, 3.6, 3.4), (-6, 12, 4, 3.4, 3.2), (14, -9, 4, 3.4, 3.2),
             (3, -2, 4, 3.4, 3.4), (-5, 3, 4.2, 3.6, 3.2), (8, -10, 3.8, 3.2, 3.2), (-13, 9, 3.8, 3.2, 3.2), (-2, -9, 3.6, 3.2, 3.0)]
    for (x, y, w, d, h) in spots:
        zs = [hf(x + a, y + b) for a in (0, w) for b in (0, d)]
        z0 = max(zs) + 0.2
        key = (1, x + y + w / 2 + d / 2 + 1.5)
        stone_box(s, key + (0,), x - 0.4, y - 0.4, min(zs) - 0.6, w + 0.8, d + 0.8, z0 - min(zs) + 0.6, rng, bh=1.3, bw=2.4)
        house(s, key + (2,), x, y, z0, w, d, h, rng)
    for (x, y) in [(-14, 2), (9, 6), (0, 14), (-10, -14), (16, -2), (-2, 4), (6, -16)]:
        z = hf(x, y)
        blob_tree(s, (1, x + y + 1), x, y, z - 0.2, 3.4, GREEN[1], rng)
    return s.svg('馬祖北竿芹壁聚落（2.5D，低多邊形）：一座面海的綠色山丘，山坡上散落著幾棟閩東石頭厝：米黃與灰白相間的花崗岩石屋墊著石砌台基，開著小方窗、木門上有紅色門楣，四坡灰瓦屋頂上壓著白色石塊防風，屋旁有幾棵綠樹；山腳藍色海灣裡的龜島探出頭輕輕擺動（動畫）。光源左上，不描邊')
