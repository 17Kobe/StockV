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
        for t in (0.12, 0.55):
            def L(u, z):
                return (a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, z)
            q = [L(t, 0.3), L(t + 0.16, 0.3), L(min(t + 0.42, 1), H - 0.1), L(min(t + 0.28, 0.98), H - 0.1)]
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


def build():
    s = Scene(5)
    rng = s.rng
    # 背後與左側的港灣水面
    water = [(-40, -46, -0.3), (22, -46, -0.3), (22, -28, -0.3), (-40, -28, -0.3)]
    s.add2((0, 0), [P(p) for p in water], '#4fb4d4')
    for i in range(7):
        x0, y0 = rng.uniform(-38, 14), rng.uniform(-44, -31)
        s.add2((0, 1), [P((x0, y0, 0)), P((x0 + 5, y0, 0)), P((x0 + 2.5, y0 + 0.5, 0))], '#a8e0ee', 0.6)
    # 音浪塔（海音館右後方），由一顆顆六角柱單元堆疊
    tx, ty = 12, -16
    r, h = 2.9, 4.2
    dx = r * 1.5
    dy = r * math.sqrt(3) / 2
    # 蜂巢座標 (q, r) -> 平面座標
    def hx(q, rr):
        return tx + q * dx, ty + (rr + q / 2) * 2 * dy
    levels = []
    ccq, ccr = 0.0, 0.0
    for lv in range(9):
        rad = 1.0 + 1.2 * math.sin(math.pi * min(1, (lv + 1) / 8)) + (0.4 if lv > 5 else 0)
        ccq += rng.uniform(-0.4, 0.4)
        ccr += rng.uniform(-0.4, 0.4)
        cells = set()
        for q in range(-3, 4):
            for rr in range(-3, 4):
                d = (abs(q - ccq) + abs(rr - ccr) + abs(q + rr - ccq - ccr)) / 2
                if d <= rad + rng.uniform(-0.3, 0.3):
                    cells.add((q, rr))
        levels.append(cells)
    for lv, cells in enumerate(levels):
        for (q, rr) in cells:
            cx, cy = hx(q, rr)
            top = lv == len(levels) - 1 or (q, rr) not in levels[lv + 1]
            module(s, (1, round(cx + cy, 2), lv), cx, cy, lv * h, r, h, top)
    # 右側的綠色玻璃量體
    s.box((1, 23 - 2), 19, -6, 0, 8, 7, 5, GLASSG)
    for i in range(4):
        s.face((1, 23 - 2, 900), [(19 + i * 2 + 0.2, 1.02, 0.3), (19 + i * 2 + 0.4, 1.02, 0.3), (19 + i * 2 + 0.4, 1.02, 4.7), (19 + i * 2 + 0.2, 1.02, 4.7)], '#e8f7f0', out=(20, -5, 2))
    # 海音館：低矮的橢圓形鼓狀建築，深灰斜鰭立面＋白色六角形鼓起的屋頂
    rx, ry, H = 17, 13, 6.5
    drum(s, (1, 40), rx, ry, H, rng)
    hexgrid_roof(s, (1, 41), rx * 1.03, ry * 1.03, H + 0.2, 3.6, 2.2, rng)
    # 前方沿岸的白色迴廊（細長低矮）
    for i in range(6):
        x = -14 + i * 6
        s.box((1, x + 17 + 40), x, 16, 0, 5.4, 2.2, 1.2, WHITE)
        s.box((1, x + 17 + 40.5), x + 0.2, 16.2, 1.2, 0.4, 0.4, 1.4, WHITE)
    # 塔上的燈：幾個三角洞輪流亮起（動畫）
    lights = ''
    LED = ['#ffd35c', '#7ad7ff', '#ff7eb6', '#b892ff']
    for i in range(8):
        lv = rng.randint(1, 6)
        p = P((tx + rng.uniform(-3, 5), ty + 2 * dy + r * 0.7 + rng.uniform(-1, 1), lv * h + 1.8))
        c = LED[i % 4]
        lights += '<path d="M%s %sL%s %sL%s %sZ" fill="%s" opacity="0">%s</path>' % (
            f2(p[0] - 0.8), f2(p[1] + 0.6), f2(p[0] + 0.8), f2(p[1] + 0.6), f2(p[0]), f2(p[1] - 0.9), c,
            anim('opacity', '0;0.9;0', rng.uniform(2.5, 4.5), rng.uniform(0, 4)))
    s.raw((1, 39), '<g>%s</g>' % lights)
    # 渡輪
    f = s.sub()
    bx, by = -20, -40
    f.box((0,), bx, by, -0.3, 8, 3, 1.2, ('#ffffff', '#e1e6ea', '#b8c0c8'))
    f.box((0,), bx, by, -0.3, 8, 3, 0.4, ('#e45a4a', '#c43e33', '#922c25'))
    f.box((0,), bx + 2, by + 0.5, 0.9, 4.5, 2, 1.2, ('#ffffff', '#dfe5ea', '#b5bec6'))
    f.box((0,), bx + 2.3, by + 0.5, 1.4, 3.9, 2.05, 0.5, ('#5d8db8', '#3f6c96', '#2d4f70'))
    s.group((0, 2), f, anim_tr('0 0;26 13;26 13;0 0;0 0', 16))
    return s.svg('高雄流行音樂中心（2.5D，低多邊形）：高雄港邊的海音館是低矮的橢圓形鼓狀建築，立面是深灰色、斜向排列的白色鰭片，屋頂鋪滿一片片微微鼓起的白色六角形瓦；右後方是音浪塔，由一顆顆白色六角柱格架單元高低錯落地堆疊而成，面上開著三角形洞，洞裡的燈輪流亮起；右側是綠色玻璃量體，前方是白色迴廊，港內渡輪來回（動畫）。光源左上，不描邊')
