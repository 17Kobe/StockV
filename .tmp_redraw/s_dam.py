from eng import *
from s_kili import hfield

CON = ('#eeece6', '#cfccc3', '#a09c92')
CON2 = ('#e2dfd7', '#bfbbb1', '#8f8b82')
DARK = ('#6f747a', '#565a60', '#3e4146')
CRANE = ('#f2b632', '#d08f1c', '#9a6812')
HILL = [('#8cbf5e', '#689b45', '#467233'), ('#7fb357', '#5c8f40', '#3e6a30'), ('#9fc56a', '#78a04c', '#557a37')]
ROCKG = ('#b9b4a6', '#918c80', '#69655c')


def build():
    s = Scene(33)
    rng = s.rng
    ZR, ZD = 12.5, 0.6     # 水庫、下游水位
    XL, XR = -24, 24       # 壩體兩端
    # 水庫（後方）與下游河道（前方）
    s.add2((0, -100), [P(p) for p in [(XL - 6, -34, ZR), (XR + 6, -34, ZR), (XR + 6, -2, ZR), (XL - 6, -2, ZR)]], '#4fb3d6')
    for i in range(5):
        x0, y0 = rng.uniform(-20, 16), rng.uniform(-30, -6)
        s.add2((0, -99), [P((x0, y0, ZR)), P((x0 + 6, y0, ZR)), P((x0 + 3, y0 + 0.6, ZR))], '#a6e0ef', 0.6)
    s.add2((0, -100), [P(p) for p in [(XL - 6, 9, ZD), (XR + 6, 9, ZD), (XR + 6, 34, ZD), (XL - 6, 34, ZD)]], '#58c0dc')
    # 兩岸青山
    noise = {}

    def nz(x, y):
        k = (round(x / 2), round(y / 2))
        if k not in noise:
            noise[k] = rng.uniform(-1, 1)
        return noise[k]

    def hf(x, y):
        ax = abs(x)
        if ax < XR - 1:
            return 0
        u = min(1, (ax - (XR - 2)) / 14)
        h = 30 * u ** 0.8 * (0.8 + 0.2 * math.cos(y / 8 + (1 if x > 0 else 3)))
        h *= 1.35 if x > 0 else 1.0
        h -= max(0, (y - 20)) * 0.7
        return max(0, h + nz(x, y) * 2.2)

    def col(n, c):
        if n[2] < 0.55 and rng.random() < 0.55:
            return ROCKG
        return HILL[rng.randrange(3)]
    for (x0, x1) in ((-40, XL + 2), (XR - 2, 40)):
        hfield(s, (1,), hf, x0, x1, -30, 30, 3.4, rng, col, cut=ZD + 0.4, jit=0.05)

    # 壩體：上游面垂直、下游面斜坡；中段洩洪道，兩側電廠
    def segment(x, w, kind):
        key = (1, x + w / 2 + 3)
        o = (x + w / 2, 3, 7)
        top = 15.5
        s.face(key, [(x, -2, top), (x + w, -2, top), (x + w, 2, top), (x, 2, top)], ('#f4f2ec', '#d9d6cd', '#aaa69c'), out=o)
        s.face(key, [(x, 2, top), (x + w, 2, top), (x + w, 11, ZD), (x, 11, ZD)], CON if kind != 'spill' else CON2, out=o, jit=0.02)
        if x + w >= XR - 0.01:
            s.face(key, [(x + w, -2, 0), (x + w, 11, 0), (x + w, 11, ZD), (x + w, 2, top), (x + w, -2, top)], CON, out=o)
        if kind == 'spill':
            # 閘墩
            for i in range(3):
                px = x + i * w / 3
                s.face(key + (500,), [(px, 2, top), (px + 0.9, 2, top), (px + 0.9, 11.5, ZD), (px, 11.5, ZD)], ('#ffffff', '#e8e6df', '#b9b5aa'), out=(px, -10, -10))
                s.face(key + (500,), [(px + 0.9, 2, top), (px + 0.9, 2, top + 1.2), (px + 0.9, 11.5, ZD + 1.2), (px + 0.9, 11.5, ZD)], ('#ffffff', '#e8e6df', '#b9b5aa'), out=(px, 6, 0))
                s.face(key + (500,), [(px, 2, top + 1.2), (px + 0.9, 2, top + 1.2), (px + 0.9, 11.5, ZD + 1.2), (px, 11.5, ZD + 1.2)], ('#ffffff', '#e8e6df', '#b9b5aa'), out=(px, -10, -10))
        else:
            # 進水口與壓力鋼管的深色條
            for i in range(2):
                px = x + 0.9 + i * w / 2
                s.face(key + (400,), [(px, 2.6, top - 0.8), (px + 0.9, 2.6, top - 0.8), (px + 0.9, 8.5, top - 12.3), (px, 8.5, top - 12.3)], DARK, out=(px, -10, -10))
        # 壩頂欄杆小柱
        for i in range(int(w / 1.2)):
            px = x + 0.3 + i * 1.2
            s.box(key + (600,), px, 1.6, top, 0.35, 0.35, 0.7, ('#ffffff', '#dedbd2', '#a9a59b'))

    w = 4
    x = XL
    while x < XR - 0.01:
        kind = 'spill' if -8 <= x < 8 else 'power'
        segment(x, w, kind)
        x += w
    # 壩腳電廠廠房
    for (x0, x1) in ((XL + 1, -9), (9, XR - 1)):
        key = (1, (x0 + x1) / 2 + 26)
        s.box(key, x0, 9.5, ZD, x1 - x0, 3.5, 4.2, ('#e9e7e0', '#cbc8be', '#9b978c'))
        for i in range(int((x1 - x0) / 1.6)):
            px = x0 + 0.5 + i * 1.6
            s.face(key + (500,), [(px, 13.02, ZD + 1.8), (px + 0.9, 13.02, ZD + 1.8), (px + 0.9, 13.02, ZD + 3.4), (px, 13.02, ZD + 3.4)], '#4e7397', out=(px, 0, 0))
    # 壩頂門式起重機
    for cx in (-15, 15):
        key = (1, cx + 6 + 50)
        for dx in (0, 3.2):
            for dy in (-1.6, 1.2):
                s.box(key, cx + dx, dy, 15.5, 0.4, 0.4, 4.2, CRANE)
        s.box(key, cx - 0.2, -1.8, 19.7, 4, 3.6, 0.8, CRANE)
        s.box(key, cx + 1, -0.6, 20.5, 1.6, 1.4, 1.1, ('#ffffff', '#e5e2da', '#b5b0a5'))
    # 洩洪水瀑（動畫）
    g = s.sub()
    for i in range(4):
        px = -8 + i * 4 + 0.9
        p = [(px + 0.2, 2.2, 15.6), (px + 2.9, 2.2, 15.6), (px + 2.9, 11.6, ZD + 0.1), (px + 0.2, 11.6, ZD + 0.1)]
        g.add2((0, px), [P(q) for q in p], '#ffffff', 0.9)
        for k in range(3):
            q0 = [(px + 0.4 + k * 0.9, 2.4, 15.4), (px + 0.9 + k * 0.9, 2.4, 15.4), (px + 0.9 + k * 0.9, 4.8, 11.4), (px + 0.4 + k * 0.9, 4.8, 11.4)]
            pts = [P(q) for q in q0]
            dx = P((0, 6.5, -10.8))
            g.items.append(((1, px), '<path d="M%sZ" fill="#bfe6f3" opacity="0">%s%s</path>' % (
                'L'.join('%s %s' % (f2(a), f2(b)) for a, b in pts),
                '<animateTransform attributeName="transform" type="translate" values="0 0;%s %s" dur="1.4s" begin="%ss" repeatCount="indefinite"/>' % (f2(dx[0]), f2(dx[1]), f2(k * 0.45 + i * 0.1)),
                anim('opacity', '0;0.9;0', 1.4, k * 0.45 + i * 0.1))))
    s.group((1, 9, 900), g)
    # 水霧
    mist = ''
    for i in range(5):
        p = P((-8 + i * 4, 12.5, ZD))
        b = i * 0.5
        mist += ('<ellipse cx="%s" cy="%s" rx="3" ry="1.4" fill="#ffffff" opacity="0.5">'
                 '<animate attributeName="rx" values="2.5;4.2;2.5" dur="2.4s" begin="%ss" repeatCount="indefinite"/>'
                 '<animate attributeName="opacity" values="0.75;0.3;0.75" dur="2.4s" begin="%ss" repeatCount="indefinite"/></ellipse>'
                 % (f2(p[0]), f2(p[1]), f2(b), f2(b)))
    s.raw((1, 30), '<g>%s</g>' % mist)
    # 下游浪花
    for i in range(6):
        x0, y0 = rng.uniform(-14, 14), rng.uniform(16, 30)
        s.add2((0, -98), [P((x0, y0, ZD)), P((x0 + 5, y0, ZD)), P((x0 + 2.5, y0 + 0.6, ZD))], '#bfeaf4', 0.6)
    return s.svg('三峽大壩（2.5D，低多邊形）：灰白色混凝土重力壩橫跨長江兩岸青山，上游面垂直、下游面是長長的斜坡，壩頂有一排欄杆與兩座黃色門式起重機；中段洩洪道以白色閘墩分隔，沖下四道白色水瀑並在壩腳揚起水霧（動畫），兩側是壓力鋼管與壩腳的電廠廠房；後方是高水位的水庫，前方是下游河道。光源左上，不描邊')
