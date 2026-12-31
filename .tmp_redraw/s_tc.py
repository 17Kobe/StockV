from eng import *

CLAY = [('#d9a272', '#b57d52', '#855a3b'), ('#cf9868', '#ab744b', '#7c5236'), ('#d6a77e', '#b2845d', '#835f42'),
        ('#c98f60', '#a36b45', '#764d31')]
EARTH = ('#c9a77a', '#a98759', '#7c6340')
EARTH_TOP = ('#b89a6c', '#977b52', '#6f5a3b')
FLOOR = '#9d8a6e'


class Xf:
    def __init__(s, sc, ox, oy, k):
        s.sc, s.ox, s.oy, s.k = sc, ox, oy, k

    def t(s, p):
        return (s.ox + (p[0] - s.ox) * s.k, s.oy + (p[1] - s.oy) * s.k, p[2] * s.k)

    def box(s, key, x, y, z, dx, dy, dz, mat):
        a = s.t((x, y, z))
        s.sc.box(key, a[0], a[1], a[2], dx * s.k, dy * s.k, dz * s.k, mat)

    def face(s, key, pts, mat, out=None, **kw):
        return s.sc.face(key, [s.t(p) for p in pts], mat, out=s.t(out) if out else None, **kw)

    def loft(s, key, rings, mat, cap=True, **kw):
        s.sc.loft(key, [[s.t(p) for p in r] for r in rings], mat, cap=cap, **kw)


def warrior(s0, key, x, y, rng, tall=1.0, kneel=False, S=1.7):
    s = Xf(s0, x, y, S)
    pal = CLAY[rng.randrange(4)]
    dark = tuple(bright(c, 0.8) for c in pal)
    head = tuple(bright(c, 1.05) for c in pal)
    k = tall
    if not kneel:
        s.box(key, x - 0.55, y - 0.25, 0, 0.45, 0.5, 1.4 * k, dark)
        s.box(key, x + 0.1, y - 0.25, 0, 0.45, 0.5, 1.4 * k, dark)
        z = 1.3 * k
    else:
        s.box(key, x - 0.6, y - 0.5, 0, 1.2, 1.2, 0.6, dark)
        z = 0.6
    # 下襬（上窄下寬）
    s.loft(key, [ring(x, y, z, 0.95, 0.7, 6, 0.52), ring(x, y, z + 1.1 * k, 0.8, 0.55, 6, 0.52)], pal, cap=False)
    z += 1.1 * k
    # 鎧甲身軀
    s.box(key, x - 0.75, y - 0.45, z, 1.5, 0.9, 1.4 * k, dark)
    # 鎧甲甲片（前面兩排）
    for r in range(3):
        for c in range(3):
            px = x - 0.65 + c * 0.45
            pz = z + 0.15 + r * 0.42 * k
            s.face(key + (900,), [(px, y + 0.47, pz), (px + 0.38, y + 0.47, pz), (px + 0.38, y + 0.47, pz + 0.3), (px, y + 0.47, pz + 0.3)],
                   pal, out=(px, y, pz))
    # 手臂（垂在兩側，前臂往前）
    s.box(key, x - 1.15, y - 0.25, z + 0.2, 0.4, 0.5, 1.2 * k, pal)
    s.box(key, x + 0.75, y - 0.25, z + 0.2, 0.4, 0.5, 1.2 * k, pal)
    s.box(key, x + 0.75, y + 0.2, z + 0.2, 0.4, 0.6, 0.35, pal)
    z += 1.4 * k
    s.box(key, x - 0.22, y - 0.2, z, 0.44, 0.4, 0.25, pal)
    z += 0.25
    s.box(key, x - 0.38, y - 0.35, z, 0.76, 0.7, 0.8, head)
    # 髮髻（偏右的髻）
    s.box(key, x - 0.4, y - 0.37, z + 0.8, 0.8, 0.74, 0.18, dark)
    s.box(key, x + 0.02, y - 0.25, z + 0.95, 0.35, 0.35, 0.35, dark)


def build():
    s = Scene(12)
    rng = s.rng
    # 俑坑：長廊沿 y 方向，夯土隔牆分隔；坑底是青磚地面
    walls = [-17, -5, 7, 19]
    Y0, Y1 = -16, 16
    s.add2((0, -100), [P(p) for p in [(-17, Y0, 0), (21, Y0, 0), (21, Y1, 0), (-17, Y1, 0)]], FLOOR)
    # 磚縫亮線
    for yy in range(Y0 + 3, Y1, 3):
        s.add2((0, -99), [P((-17, yy, 0)), P((21, yy, 0)), P((21, yy + 0.2, 0)), P((-17, yy + 0.2, 0))], '#ad9a7d', exp=0)
    # 後牆
    for xx in range(-17, 21, 4):
        s.box((1, xx + Y0 - 2), xx, Y0 - 3, 0, 4, 3, 3, EARTH)
    # 隔牆（切段以便前後遮擋正確）
    for wx in walls:
        for yy in range(Y0, Y1, 4):
            h = 2.6 + rng.uniform(-0.2, 0.2)
            s.box((1, wx + 1 + yy + 2), wx, yy, 0, 2, 4, h, EARTH)
            # 牆頂覆土與棚木殘段
            s.face((1, wx + 1 + yy + 2, 50), [(wx - 0.1, yy, h), (wx + 2.1, yy, h), (wx + 2.1, yy + 4, h), (wx - 0.1, yy + 4, h)], EARTH_TOP)
    # 兵俑：每條長廊兩列
    for wi in range(len(walls) - 1):
        cx = walls[wi] + 2 + (walls[wi + 1] - walls[wi] - 2) / 2
        for col in (-2.6, 2.6):
            for r in range(4):
                yy = Y0 + 4 + r * 7.5
                x = cx + col + rng.uniform(-0.15, 0.15)
                if rng.random() < 0.06:
                    continue
                kneel = (r == 3 and wi == 1 and col > 0)
                warrior(s, (1, x + yy + 0.5), x, yy, rng, rng.uniform(0.95, 1.08), kneel)
    # 右前一匹陶馬（朝左）
    hp = CLAY[1]
    hx, hy = 22, 2
    key = (1, hx + hy + 3)
    s0 = s
    s = Xf(s0, hx, hy, 1.6)
    for dx in (0, 3.0):
        for dy in (0, 1.0):
            s.box(key, hx + dx, hy + dy, 0, 0.5, 0.5, 2.4, hp)
    s.box(key, hx - 0.3, hy - 0.1, 2.3, 4.2, 1.7, 1.8, hp)
    s.loft(key, [ring(hx + 0.1, hy + 0.75, 3.6, 0.6, 0.6, 4, 0.78), ring(hx - 0.8, hy + 0.75, 5.4, 0.45, 0.45, 4, 0.78)], hp, cap=True)
    s.box(key, hx - 2.2, hy + 0.4, 4.6, 1.8, 0.7, 0.8, hp)
    s = s0
    # 影子
    s.add2((0, -101), [P(p) for p in [(21, Y0 - 2, 0), (25, Y0, 0), (25, Y1 + 2, 0), (21, Y1, 0)]], SHADOW, 0.2)
    return s.svg('兵馬俑（2.5D，低多邊形）：秦始皇陵一號坑，青磚坑底被夯土隔牆分成三道長廊，每道裡排著兩列朝前的陶色兵俑，各俑陶色深淺與高矮略有不同，穿著前襬外擴的戰袍、胸前是一片片甲片，雙臂垂在兩側、頭頂偏右梳著髮髻，有一尊跪射俑；坑的右前方站著一匹朝左的陶馬。光源左上，不描邊')
