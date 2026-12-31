from eng import *

CON = ('#eeebe4', '#cfcac0', '#a39e93')
CON2 = ('#e2ded5', '#c2bdb2', '#958f84')
GATE = ('#5f6670', '#474d55', '#31363c')
GRN = [('#7fb257', '#5c9142', '#3f6c31'), ('#8cbd5f', '#69994a', '#4a7535')]
RED = ('#e0533f', '#bf3d2c', '#8c2b1f')
WATER = '#4aa9cf'
CONT = [('#e8533f', '#c43d2c', '#8f2c20'), ('#3f7fd0', '#2f63a8', '#22487a'), ('#f2b632', '#d0901c', '#9a6812'),
        ('#3cae7a', '#2c8c60', '#1f6545'), ('#f0f0f0', '#d0d0d0', '#a0a0a0')]


def UD(u, d, z=0.0):
    return (u, d, z)


def prism(s, key, u0, u1, d0, d1, z0, z1, mat, top=True):
    a = [UD(u0, d0, z0), UD(u1, d0, z0), UD(u1, d1, z0), UD(u0, d1, z0)]
    b = [UD(u0, d0, z1), UD(u1, d0, z1), UD(u1, d1, z1), UD(u0, d1, z1)]
    s.loft(key, [a, b], mat, cap=top, tri=False)


def wkey(u, d):
    return (1, round(u + d, 2), 0)


def build():
    s = Scene(44, sep=True)
    rng = s.rng
    L = [(-30, -10, 1.0), (-10, 10, 4.0), (10, 30, 7.0)]   # 三段閘室 (u0, u1, 水位)
    # 太平洋側（左）低處海面、右側高處的湖
    s.add2((0, -100), [P(UD(u, d)) for u, d in [(-42, -13), (-30, -13), (-30, 13), (-42, 13)]], '#4fb8d8')
    # 右端湖岸：綠色堤岸
    def hill(u0, u1, d0, d1, h):
        cu, cd = (u0 + u1) / 2, (d0 + d1) / 2
        rings = []
        for k, (sc, z) in enumerate(((1.0, 0), (0.95, h * 0.55), (0.7, h * 0.9), (0.35, h * 1.1))):
            rr = ring(cu, cd, z, (u1 - u0) / 2 * sc * 1.25, (d1 - d0) / 2 * sc * 1.25, 8, 0.39, 0.1, rng)
            rings.append(rr)
        rings.append([(cu, cd, h * 1.2)] * 8)
        s.loft(wkey(cu, cd) + (-1,), rings, lambda n, c: GRN[rng.randrange(2)], cap=False, jit=0.05)
    hill(32, 44, -18, -9, 9)
    hill(32, 44, 9, 18, 9.5)
    hill(33, 42, -1.6, 1.6, 7.4)
    # 每段閘室：兩條航道（d -8..-2 與 2..8），外牆與中央牆
    for i, (u0, u1, wl) in enumerate(L + [(30, 44, 7.0)]):
        top = wl + 2.0 if i < 3 else 8.6
        for lane, (d0, d1) in enumerate(((-8, -2), (2, 8))):
            # 閘室底與水
            if not (i == 1 and lane == 0):
                s.face((1, (u0 + u1) / 2 + (d0 + d1) / 2 - 0.5), [UD(u0, d0, wl), UD(u1, d0, wl), UD(u1, d1, wl), UD(u0, d1, wl)], WATER, cull=False)
        if i < 3:
            for (d0, d1) in ((-10, -8), (-2, 2), (8, 10)):
                nseg = 1 if i == 1 and d1 <= 2 else 4
                for k in range(nseg):
                    a0 = u0 + (u1 - u0) * k / nseg
                    a1 = u0 + (u1 - u0) * (k + 1) / nseg
                    kk = wkey((a0 + a1) / 2 if nseg > 1 else (u0 + u1) / 2, (d0 + d1) / 2)
                    prism(s, kk, a0, a1, d0, d1, 0, top, CON)
                for k in range(1, 4):
                    uu = u0 + (u1 - u0) * k / 4
                    kk = wkey(uu if nseg > 1 else (u0 + u1) / 2, (d0 + d1) / 2) + (5,)
                    s.face(kk, [UD(uu, d1 + 0.02, 0.3), UD(uu + 0.25, d1 + 0.02, 0.3), UD(uu + 0.25, d1 + 0.02, top - 0.3), UD(uu, d1 + 0.02, top - 0.3)], CON2, out=UD(uu, d0, 1))
    # 閘門（每段交界、兩條航道）
    for (u, zl, zh) in [(-10, 1.0, 6.0), (10, 4.0, 9.0), (30, 7.0, 9.2)]:
        for (d0, d1) in ((-8, -2), (2, 8)):
            prism(s, wkey(u, (d0 + d1) / 2) + (8,), u - 0.6, u + 0.6, d0, d1, zl - 1, zh, GATE)
    # 中間閘室（左航道）：水位與貨櫃船一起慢慢升降（動畫）
    g = s.sub()
    u0, u1 = -10, 10
    g.face((0,), [UD(u0, -8, 4.0), UD(u1, -8, 4.0), UD(u1, -2, 4.0), UD(u0, -2, 4.0)], WATER, cull=False)
    # 船身
    hu0, hu1 = -8, 8
    hull = [[UD(hu0 + 1.5, -5, 3.6), UD(hu1, -6.6, 3.6), UD(hu1, -3.4, 3.6), UD(hu0 + 1.5, -5, 3.6)],
            [UD(hu0, -5, 5.8), UD(hu1, -6.8, 5.8), UD(hu1, -3.2, 5.8), UD(hu0, -5, 5.8)]]
    hull = [[UD(hu0 + 1.6, -5.0, 3.7), UD(hu0 + 3, -6.6, 3.7), UD(hu1, -6.6, 3.7), UD(hu1, -3.4, 3.7), UD(hu0 + 3, -3.4, 3.7)],
            [UD(hu0, -5.0, 6.0), UD(hu0 + 2.6, -6.8, 6.0), UD(hu1, -6.8, 6.0), UD(hu1, -3.2, 6.0), UD(hu0 + 2.6, -3.2, 6.0)]]
    g.loft((1,), hull, ('#3a4250', '#2c333e', '#1f242c'), cap=True, tri=False)
    g.loft((1, 1), [[(p[0], p[1], 3.9) for p in hull[0]], [(p[0], p[1], 4.5) for p in hull[0]]], RED, cap=False, tri=False)
    # 貨櫃
    for k in range(6):
        cu = hu0 + 3.2 + k * 1.55
        for row in range(2):
            for lvl in range(rng.randint(1, 3)):
                c = CONT[rng.randrange(5)]
                prism(g, (2, k, row, lvl), cu, cu + 1.4, -6.4 + row * 1.6, -6.4 + row * 1.6 + 1.5, 6.0 + lvl * 1.1, 7.05 + lvl * 1.1, c)
    # 船尾艦橋
    prism(g, (3,), hu1 - 1.6, hu1 - 0.1, -6.6, -3.4, 6.0, 9.2, ('#ffffff', '#e1e6ea', '#b8c0c8'))
    prism(g, (3, 1), hu1 - 1.65, hu1 - 0.05, -6.65, -3.35, 8.4, 8.9, ('#4f7da8', '#3c6289', '#2b4865'))
    s.group((1, -5.2), g, anim_tr('0 0;0 -3;0 -3;0 0;0 0', 14))
    # 電動騾車（牆頂上沿軌道移動）
    for (d, b) in ((-9, 0), (0, 0)):
        m = s.sub()
        prism(m, (0,), -6, -3.6, d - 0.7, d + 0.7, 6.0, 7.4, ('#d9dde2', '#aab1b9', '#7d858e'))
        prism(m, (1,), -5.6, -4.0, d - 0.5, d + 0.5, 7.4, 8.0, ('#3cae7a', '#2c8c60', '#1f6545'))
        s.group(wkey(-4.8, d) + (9,), m, anim_tr('0 0;6 3.5;6 3.5;0 0;0 0', 14))
    # 控制塔：白牆紅瓦（中央牆上）
    from s_tiger import hip_roof
    ck = wkey(-20, 0) + (10,)
    x0, y0, _ = UD(-22, 0)
    s.box(ck, x0 - 1.6, y0 - 1.6, 3.0, 3.2, 3.2, 4.2, ('#ffffff', '#ece8df', '#c3bdb0'))
    for k in range(2):
        s.face(ck + (1,), [(x0 - 1 + k * 1.3, y0 + 1.62, 5.0), (x0 - 0.3 + k * 1.3, y0 + 1.62, 5.0), (x0 - 0.3 + k * 1.3, y0 + 1.62, 6.4), (x0 - 1 + k * 1.3, y0 + 1.62, 6.4)], '#4f7da8', out=(x0, y0, 5))
    hip_roof(s, ck + (2,), x0 - 1.6, y0 - 1.6, 7.2, 3.2, 3.2, 0.5, 1.4, RED)
    # 兩側熱帶樹
    for (u, d) in [(-26, -13), (-16, -13), (-4, -13), (14, -13), (22, 13), (6, 13), (-12, 13), (-24, 13)]:
        x, y, _ = UD(u, d)
        blob_tree(s, (1, x + y), x, y, 0, rng.uniform(4.5, 6), GRN[rng.randrange(2)], rng)
    return s.svg('巴拿馬運河（2.5D，低多邊形）：米拉弗洛雷斯式的三段船閘，兩條並排的航道從左邊低處的太平洋一階階升到右邊高處的湖面，混凝土閘牆分段、閘室之間是深灰色鋼閘門；中間閘室裡載著彩色貨櫃的巴拿馬極限型貨輪隨水位慢慢升上去再降下來，牆頂的電動騾車沿軌道跟著移動（動畫）；中央牆上是白牆紅瓦的控制塔，兩側是熱帶樹林。光源左上，不描邊')
