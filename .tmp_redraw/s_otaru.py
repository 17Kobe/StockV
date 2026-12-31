from eng import *

STONES = [('#c9bba4', '#a6977f', '#77695a'), ('#bfb4a5', '#9b8f80', '#6d6459'), ('#cdbf9f', '#a8987a', '#7a6c55')]
ROOF = ('#5b6169', '#43484f', '#2c3035')
SNOW = ('#ffffff', '#e8eff6', '#c2cfdc')
DOOR = '#3c2f27'
IVY = ('#7fae52', '#5d8c3d', '#3f672c')
WALK = ('#b9b3a8', '#9d978c', '#7b766d')
WATER = '#3f8fb5'


def warehouse(s, x, w, d, h, rng, pal, ivy=False):
    y0, y1 = -d, 0.0
    key = (1, x + w / 2 - d / 2)
    s.box(key + (0,), x, y0, 0, w, d, h, pal)
    # 石塊：正面切成交錯的石塊
    k = key + (300,)
    rows = int(h / 1.2)
    for r in range(rows):
        z0, z1 = r * h / rows, (r + 1) * h / rows
        u = -(0.9 if r % 2 else 0)
        while u < w:
            a, b = max(u, 0) + 0.06, min(u + 1.8, w) - 0.06
            if b - a > 0.3:
                s.face(k, [(x + a, y1 + 0.01, z0 + 0.06), (x + b, y1 + 0.01, z0 + 0.06), (x + b, y1 + 0.01, z1 - 0.06), (x + a, y1 + 0.01, z1 - 0.06)], pal, out=(x, -5, 0), jit=0.06)
            u += 1.8
    # 側面山牆
    ridge = h + d * 0.42
    s.face(key + (10,), [(x + w, y0, h), (x + w, y1, h), (x + w, (y0 + y1) / 2, ridge)], pal, out=(x, (y0 + y1) / 2, h))
    # 屋頂（前坡可見）＋積雪
    ov = 0.6
    fr = [(x - ov, y1 + ov, h - 0.3), (x + w + ov, y1 + ov, h - 0.3), (x + w + ov, (y0 + y1) / 2, ridge + 0.3), (x - ov, (y0 + y1) / 2, ridge + 0.3)]
    s.face(key + (20,), fr, ROOF, out=(x + w / 2, (y0 + y1) / 2, 0))
    s.face(key + (20,), [(x + w + ov, y1 + ov, h - 0.3), (x + w + ov, (y0 + y1) / 2, ridge + 0.3), (x + w + ov, (y0 + y1) / 2, ridge), (x + w + ov, y1 + ov, h - 0.55)], ROOF, out=(x, 0, 0))
    # 積雪：靠屋脊一大片，下緣鋸齒
    sn = [(x - ov, (y0 + y1) / 2, ridge + 0.32), (x + w + ov, (y0 + y1) / 2, ridge + 0.32)]
    n = int(w / 1.4) + 1
    for i in range(n, -1, -1):
        t = rng.uniform(0.55, 0.85)
        px = x - ov + (w + 2 * ov) * i / n
        py = (y0 + y1) / 2 + ((y1 + ov) - (y0 + y1) / 2) * t
        pz = ridge + 0.32 + ((h - 0.3) - (ridge + 0.3)) * t
        sn.append((px, py, pz))
    s.face(key + (21,), sn, SNOW, out=(x + w / 2, (y0 + y1) / 2, 0))
    # 拱門與拱窗
    k2 = key + (400,)
    nd = max(1, int(w / 5))
    for i in range(nd):
        cx = x + (i + 0.5) * w / nd
        dw = 1.8
        pts = [(cx - dw / 2, 0.03, 0), (cx + dw / 2, 0.03, 0), (cx + dw / 2, 0.03, 2.4), (cx + dw * 0.3, 0.03, 3.0), (cx, 0.03, 3.15), (cx - dw * 0.3, 0.03, 3.0), (cx - dw / 2, 0.03, 2.4)]
        s.face(k2, pts, DOOR, out=(cx, -5, 0))
        for j in range(1):
            wx = cx + (w / nd) * 0.0
            wz = h * 0.68
            pts = [(wx - 0.55, 0.03, wz - 0.7), (wx + 0.55, 0.03, wz - 0.7), (wx + 0.55, 0.03, wz + 0.4), (wx, 0.03, wz + 0.75), (wx - 0.55, 0.03, wz + 0.4)]
            s.face(k2, pts, '#2c3440', out=(wx, -5, 0))
            # 窗內暖光（動畫）
            p = [P(q) for q in [(wx - 0.4, 0.05, wz - 0.55), (wx + 0.4, 0.05, wz - 0.55), (wx + 0.4, 0.05, wz + 0.3), (wx - 0.4, 0.05, wz + 0.3)]]
            s.raw(k2 + (1,), '<path d="M%sZ" fill="#ffcf73">%s</path>' % ('L'.join('%s %s' % (f2(a), f2(b)) for a, b in p),
                                                                         anim('opacity', '0.9;0.55;0.9', rng.uniform(2.5, 4), rng.uniform(0, 2))))
    if ivy:
        # 牆角常春藤
        for i in range(5):
            ax = x + w - 0.3 - i * 0.7 + rng.uniform(-0.2, 0.2)
            top = rng.uniform(1.8, h * 0.8)
            s.face(k2 + (2,), [(ax - 0.5, 0.04, 0), (ax + 0.5, 0.04, 0), (ax + 0.3, 0.04, top), (ax - 0.3, 0.04, top - 0.4)], IVY, out=(ax, -5, 0), jit=0.1)
        for i in range(3):
            s.face(k2 + (2,), [(x + w + 0.04, -0.2 - i * 0.8, 0), (x + w + 0.04, -1.1 - i * 0.8, 0), (x + w + 0.04, -0.9 - i * 0.8, rng.uniform(2, h * 0.7)), (x + w + 0.04, -0.3 - i * 0.8, rng.uniform(1.5, h * 0.6))], IVY, out=(x, -1, 0), jit=0.1)


def lamp(s, x, y, rng):
    key = (3, x + y)
    s.box(key, x - 0.18, y - 0.18, 0, 0.36, 0.36, 4.6, ('#3e434a', '#2c3035', '#1d2024'))
    s.box(key, x - 0.45, y - 0.45, 4.6, 0.9, 0.9, 1.0, ('#fff2c4', '#ffd877', '#e8b24f'))
    s.loft(key, [ring(x, y, 5.6, 0.75, 0.75, 4, 0.785), [(x, y, 6.2)] * 4], ('#3e434a', '#2c3035', '#1d2024'), cap=False)
    p = P((x, y, 5.1))
    b = rng.uniform(0, 2)
    s.raw(key + (99,), '<ellipse cx="%s" cy="%s" rx="2.2" ry="2.2" fill="#ffe3a0" opacity="0.35">%s</ellipse>' % (f2(p[0]), f2(p[1]), anim('opacity', '0.4;0.15;0.4', rng.uniform(2.5, 3.5), b)), [])
    # 水中倒影
    q = P((x, y - 3.4, -1.4))
    s.raw((0, 5), '<path d="M%s %sL%s %sL%s %sL%s %sZ" fill="#ffd36b" opacity="0.4">%s</path>' % (
        f2(q[0] - 0.5), f2(q[1]), f2(q[0] + 0.5), f2(q[1]), f2(q[0] + 0.25), f2(q[1] + 3.5), f2(q[0] - 0.25), f2(q[1] + 3.5),
        anim('opacity', '0.45;0.15;0.45', 2.2, b)))


def build():
    s = Scene(52)
    rng = s.rng
    XA, XB = -30, 32
    # 運河水面（低於河岸）
    s.add2((0, 0), [P(p) for p in [(XA, 0, -1.4), (XB, 0, -1.4), (XB, 10, -1.4), (XA, 10, -1.4)]], WATER)
    # 倉庫在水裡的倒影（深色）
    s.add2((0, 1), [P(p) for p in [(XA, 0, -1.4), (XB, 0, -1.4), (XB, 4.5, -1.4), (XA, 4.5, -1.4)]], '#2f6f90', 0.7)
    # 後岸石砌護岸（看得到朝 +Y 的一面）
    for xx in range(XA, XB, 4):
        s.face((0, 2), [(xx, 0, -1.4), (xx + 4, 0, -1.4), (xx + 4, 0, 0), (xx, 0, 0)], STONES[(xx // 4) % 3], out=(xx, -3, 0), jit=0.06)
    # 前岸步道（窄條石板）與護岸頂
    s.face((2, -50), [(XA, 10, 0), (XB, 10, 0), (XB, 14, 0), (XA, 14, 0)], WALK)
    s.face((2, -50), [(XB, 10, -1.4), (XB, 14, -1.4), (XB, 14, 0), (XB, 10, 0)], WALK, out=(0, 12, -0.7))
    s.face((2, -50), [(XA, 14, -1.4), (XB, 14, -1.4), (XB, 14, 0), (XA, 14, 0)], WALK, out=(0, 12, -0.7))
    for xx in range(XA, XB, 2):
        s.face((2, -49), [(xx + 0.05, 10.05, 0), (xx + 1.95, 10.05, 0), (xx + 1.95, 13.95, 0), (xx + 0.05, 13.95, 0)], WALK, jit=0.05)
    # 一排石造倉庫
    x = XA + 1
    for (w, d, h, ivy) in [(13, 9, 6.5, False), (10, 8, 7.5, True), (15, 10, 6.8, False), (12, 8.5, 8.2, True), (8, 8, 6.2, False)]:
        warehouse(s, x, w, d, h, rng, STONES[rng.randrange(3)], ivy)
        x += w + 0.6
    # 煤氣燈
    for lx in (-24, -12, 0, 12, 24):
        lamp(s, lx, 12, rng)
    # 遊船
    b = s.sub()
    bx, by = -20, 4.5
    b.box((0,), bx, by, -1.4, 6, 1.8, 0.7, ('#a67b52', '#86603d', '#5f432a'))
    b.box((0,), bx + 0.3, by + 0.2, -0.7, 5.4, 1.4, 0.1, ('#c79b6c', '#a67b52', '#7c5a3b'))
    b.box((1,), bx + 3, by + 0.6, -0.6, 0.7, 0.6, 1.3, ('#e65b4a', '#c43f31', '#902d23'))
    b.box((1,), bx + 3, by + 0.6, 0.7, 0.7, 0.6, 0.6, ('#f6d2ac', '#e0b48a', '#b98d66'))
    b.add2((2,), [P((bx - 2.5, by + 0.9, -1.4)), P((bx, by + 0.2, -1.4)), P((bx, by + 1.6, -1.4))], '#a9dbeb', 0.6)
    s.group((0, 6), b, anim_tr('0 0;22 11;22 11;0 0;0 0', 16))
    # 雪花
    fl = ''
    for i in range(10):
        p = P((rng.uniform(XA, XB), rng.uniform(-6, 12), rng.uniform(10, 18)))
        d = rng.uniform(5, 8)
        fl += ('<circle cx="%s" cy="%s" r="0.35" fill="#ffffff" opacity="0.9">'
               '<animateTransform attributeName="transform" type="translate" values="0 0;-1.5 14" dur="%ss" begin="%ss" repeatCount="indefinite"/>'
               '%s</circle>' % (f2(p[0]), f2(p[1]), f2(d), f2(rng.uniform(0, d)), anim('opacity', '0;0.9;0.9;0', d, 0)))
    s.raw((9,), '<g>%s</g>' % fl)
    return s.svg('小樽運河（2.5D，低多邊形）：北海道小樽運河，後岸一排高低長短不同的石造倉庫，牆面是交錯的石塊，深灰色屋頂上積著白雪，正面有拱形大門與拱窗、窗裡透出暖光，牆角爬著常春藤；倉庫倒映在低於河岸的運河裡，前岸窄窄的石板步道上一排煤氣燈亮著、光暈與水中倒影一明一暗，木造遊船沿著運河慢慢划過，雪花飄落（動畫）。光源左上，不描邊')
