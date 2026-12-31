from eng import *


def karst(s, key, x, y, r, h, kind, rng, haze=0.0, lean=(0, 0)):
    n = rng.randint(7, 9)
    ex = rng.uniform(0.8, 1.2)
    ts = [0, 0.18, 0.36, 0.54, 0.7, 0.83, 0.93]

    def prof(t):
        if kind == 'bullet':
            return (1 - t ** 3) ** 0.5
        if kind == 'thin':
            return (1 - t ** 6) ** 0.45 * (1 - 0.3 * t)
        if kind == 'dome':
            return (1 - t ** 2) ** 0.55
        if kind == 'cone':
            return (1 - t) ** 0.8 * 0.95 + 0.05
        if kind == 'waist':
            return (1 - t ** 3) ** 0.5 * (1 - 0.22 * math.sin(math.pi * min(t * 1.4, 1)))
        if kind == 'flare':
            return (1 - t ** 4) ** 0.5 * (0.65 + 0.35 * (1 - t) ** 3)
        return 1 - t
    greens = [('#9ccc6a', '#6aa84f', '#3f7a3a'), ('#8fc27a', '#5a9a5a', '#356b40'), ('#aacb6c', '#77a04a', '#4b7434')]
    g = greens[rng.randrange(3)]
    rock = ('#cfc8b2', '#a19a86', '#716b5e')
    gp = mixpal(g, '#bfdcd6', haze)
    rp = mixpal(rock, '#cbdcd8', haze)
    rockiness = rng.uniform(0.25, 0.6)
    jit = [1 + rng.uniform(-0.16, 0.12) for _ in range(n)]
    rings = []
    rot0 = rng.uniform(0, 6.3)
    for t in ts:
        k = prof(t)
        lx = lean[0] * t ** 1.6
        ly = lean[1] * t ** 1.6
        jj = [j * (1 + rng.uniform(-0.07, 0.07)) for j in jit]
        rings.append(ring(x + lx, y + ly, -0.6 + h * t, r * k * ex, r * k / ex, n, rot0 + t * rng.uniform(-0.4, 0.4), jj))
    rings.append([(x + lean[0] + rng.uniform(-0.3, 0.3) * r, y + lean[1], h)] * n)

    cols = set(i for i in range(12) if rng.random() < rockiness * 0.7)
    def mat(nv, c):
        steep = 1 - nv[2]
        a = int(((math.atan2(c[1] - y, c[0] - x) + math.pi) / (2 * math.pi)) * 12) % 12
        tz = c[2] / h
        if steep > 0.5 and a in cols and 0.15 < tz < 0.85:
            return rp
        if rng.random() < 0.04:
            return rp
        return gp
    s.loft(key, rings, mat, cap=False, jit=0.05)


def build():
    s = Scene(23)
    rng = s.rng
    # 江面：一條斜向流過的灕江
    L, R = [], []
    for i in range(15):
        t = -40 + i * 80 / 14
        cy = 7 * math.sin(t / 16) + 1
        w = 10 + 2.5 * math.sin(t / 9 + 1)
        L.append((t, cy - w + rng.uniform(-0.8, 0.8), 0))
        R.append((t, cy + w + rng.uniform(-0.8, 0.8), 0))
    blues = ['#56c1db', '#4db6d2', '#5fc8e0', '#52bcd8']
    for i in range(14):
        a, b, c, d = L[i], L[i + 1], R[i + 1], R[i]
        mcol = blues[rng.randrange(4)]
        s.add2((0, 0), [P(a), P(b), P(c)], mcol)
        s.add2((0, 0), [P(a), P(c), P(d)], blues[rng.randrange(4)])
    # 江心亮帶
    for i in range(0, 14, 2):
        a = L[i]; b = R[i]; a2 = L[i + 1]; b2 = R[i + 1]
        m1 = [(a[k] * 0.6 + b[k] * 0.4) for k in range(3)]
        m2 = [(a2[k] * 0.55 + b2[k] * 0.45) for k in range(3)]
        m3 = [(a2[k] * 0.45 + b2[k] * 0.55) for k in range(3)]
        s.add2((0, 1), [P(m1), P(m2), P(m3)], '#a6e6f0', 0.5)

    peaks = [
        # 後排（霧中）
        (-36, -22, 5, 20, 'cone', 0.5), (-27, -25, 6.5, 33, 'thin', 0.5), 
        (-5, -26, 5, 38, 'flare', 0.5), (6, -28, 7, 27, 'bullet', 0.52), (17, -25, 5.5, 34, 'thin', 0.5),
         (37, -20, 5, 26, 'waist', 0.5),
        # 中排
        (-31, -13, 6, 18, 'dome', 0.22), (-20, -14, 4.5, 29, 'bullet', 0.2), 
        (1, -15, 4, 31, 'thin', 0.18),  (22, -13, 4.5, 25, 'flare', 0.2),
        (33, -10, 6, 19, 'cone', 0.22),
        # 前排
        (-37, 1, 6.5, 22, 'bullet', 0),  (-40, 15, 4, 17, 'thin', 0),
        (24, 20, 5.5, 24, 'waist', 0), (35, 16, 7, 15, 'dome', 0), 
        (16, 9, 2.6, 7, 'dome', 0),
    ]
    for (x, y, r, h, kind, hz) in peaks:
        lean = (rng.uniform(-1, 1) * r * 0.25, rng.uniform(-1, 1) * r * 0.2)
        karst(s, (0, 2, x + y), x, y, r, h, kind, rng, hz, lean)

    # 竹筏＋漁夫＋鸕鶿
    g = s.sub()
    rx, ry = -8, 5
    bam = [('#ead793', '#cbb463', '#9c8545'), ('#dcca7c', '#bba553', '#8d7840')]
    for i in range(5):
        g.box((0,), rx - 5, ry - 1.6 + i * 0.64, 0, 10, 0.6, 0.45, bam[i % 2])
    g.box((0,), rx + 4.2, ry - 1.6, 0.45, 0.5, 3.2, 0.3, bam[1])
    # 漁夫
    fx, fy = rx - 1.5, ry - 0.2
    g.box((1,), fx - 0.6, fy - 0.2, 0.45, 0.45, 0.45, 2.0, ('#4a5a8a', '#36446e', '#252f50'))
    g.box((1,), fx + 0.15, fy - 0.2, 0.45, 0.45, 0.45, 2.0, ('#4a5a8a', '#36446e', '#252f50'))
    g.box((1,), fx - 0.75, fy - 0.35, 2.4, 1.5, 0.75, 2.2, ('#5b8fd0', '#3f6fb0', '#2c518a'))
    g.box((1,), fx - 0.4, fy - 0.3, 4.6, 0.8, 0.65, 0.95, ('#f6d2ac', '#e0b48a', '#b98d66'))
    hat = ring(fx, fy, 5.35, 1.9, 1.9, 8, 0.2)
    g.loft((1,), [hat, [(fx, fy, 6.6)] * 8], ('#f4df98', '#d6bb6a', '#a98e46'), cap=False)
    # 竹竿（細長面）
    a, b = P((fx + 0.9, fy + 0.3, 3.6)), P((fx + 7, fy + 1, -1.5))
    a2, b2 = P((fx + 0.9, fy + 0.3, 3.95)), P((fx + 7, fy + 1, -1.2))
    g.add2((2,), [a, b, b2, a2], '#8a6d3b', exp=0.02)
    # 鸕鶿
    cx, cy = rx + 3, ry - 0.5
    g.box((1,), cx - 0.6, cy - 0.3, 0.45, 1.3, 0.6, 0.9, ('#3b3f45', '#2a2d32', '#1b1d21'))
    g.box((1,), cx - 0.6, cy - 0.15, 1.3, 0.35, 0.3, 1.0, ('#3b3f45', '#2a2d32', '#1b1d21'))
    q = P((cx - 0.6, cy, 2.25))
    g.add2((2,), [q, (q[0] - 1.1, q[1] + 0.25), (q[0], q[1] + 0.35)], '#e6b23c', exp=0.02)
    pc = P((rx, ry, 0))
    s.group((0, 3, 0), g, anim_tr('0 0;3 1.6;0 0', 14), ' transform="translate(%s %s) scale(1.6) translate(%s %s)"' % (f2(pc[0]), f2(pc[1]), f2(-pc[0]), f2(-pc[1])))
    # 水波（特效，允許橢圓）
    p0 = P((rx, ry, 0))
    for i, bgn in enumerate((0, 1.6)):
        s.raw((0, 1.5), '<ellipse cx="%s" cy="%s" rx="3" ry="1.2" fill="none" opacity="0">%s%s%s</ellipse>'
              % (f2(p0[0]), f2(p0[1] + 1.2), '', '', ''))
    rip = ''
    for bgn in (0, 1.6):
        rip += ('<ellipse cx="%s" cy="%s" rx="4" ry="1.6" fill="#d8f4f8" opacity="0">'
                '<animate attributeName="rx" values="3;9" dur="3.2s" begin="%ss" repeatCount="indefinite"/>'
                '<animate attributeName="ry" values="1.2;3.6" dur="3.2s" begin="%ss" repeatCount="indefinite"/>'
                '<animate attributeName="opacity" values="0.55;0" dur="3.2s" begin="%ss" repeatCount="indefinite"/></ellipse>'
                % (f2(p0[0]), f2(p0[1] + 0.6), f2(bgn), f2(bgn), f2(bgn)))
    s.items = [it for it in s.items if 'fill="none"' not in it[1]]
    s.raw((0, 1.5), '<g>%s%s</g>' % (rip, anim_tr('0 0;5 2.6;0 0', 14)))
    return s.svg('桂林山水（2.5D，低多邊形）：灕江斜斜流過，兩岸一座座喀斯特石峰高矮胖瘦都不同：有細高的筍形峰、圓胖的饅頭峰、下寬上尖的錐形峰、中段內縮的腰形峰，各自略為歪斜、綠色植被間露出灰白岩壁，遠處的峰帶著霧氣變淡；江面上漁夫戴斗笠站在竹筏上撐竹竿，筏尾站著一隻鸕鶿，竹筏慢慢來回漂、水波一圈圈擴散（動畫）。光源左上，不描邊')
