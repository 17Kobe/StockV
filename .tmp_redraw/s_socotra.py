from eng import *

BARK = ('#d6c7ad', '#ad9d80', '#7d705a')
LEAF = [('#6f9e45', '#4c7a31', '#335622'), ('#669640', '#46722d', '#2f501f')]


def branch(s, key, p0, p1, r0, r1, n=5):
    s.loft(key, [ring(p0[0], p0[1], p0[2], r0, r0, n, 0.3), ring(p1[0], p1[1], p1[2], r1, r1, n, 0.3)], BARK, cap=True)


def build():
    s = Scene(21)
    rng = s.rng
    # 影子
    sh = [P((math.cos(a) * 9 + 4, math.sin(a) * 7 + 3, 0)) for a in [i * math.pi / 8 for i in range(16)]]
    s.add2((0, -100), sh, SHADOW, 0.2)
    # 樹幹：粗壯、略往上收
    TH = 6.0
    rings = []
    for i, (z, r) in enumerate([(0, 2.8), (1.0, 2.3), (3.0, 2.05), (5.0, 2.0), (TH, 2.2)]):
        rings.append(ring(0, 0, z, r, r, 9, 0.2, 0.08, rng))
    s.loft((1, 0, 0), rings, BARK, cap=False, jit=0.03)
    # 一分為二、再分為二的枝枒（龍血樹典型的叉狀分枝）
    ends = []
    g = s.sub()

    def grow(p, ang, tilt, r, depth):
        L = [5.6, 5.0, 4.4][depth]
        q = (p[0] + math.cos(ang) * L * math.sin(tilt), p[1] + math.sin(ang) * L * math.sin(tilt), p[2] + L * math.cos(tilt))
        branch(g, (0, q[0] + q[1], depth), p, q, r, r * 0.72)
        if depth == 2:
            ends.append(q)
            return
        for da in (-0.42, 0.42):
            grow(q, ang + da + rng.uniform(-0.1, 0.1), [0.3, 0.62, 0.9][depth + 1], r * 0.72, depth + 1)
    for i in range(5):
        a = 2 * math.pi * i / 5 + rng.uniform(-0.2, 0.2)
        grow((math.cos(a) * 0.9, math.sin(a) * 0.9, TH - 0.3), a, 0.3, 1.0, 0)
    # 樹冠：濃密的傘狀，上面圓拱、底面平
    cz = max(e[2] for e in ends) - 0.6
    R = max(math.hypot(e[0], e[1]) for e in ends) + 1.6
    n = 18
    prof = [(1.0, 0.0), (0.97, 0.9), (0.84, 1.8), (0.62, 2.5), (0.34, 2.9)]
    canopy = []
    for k, (u, v) in enumerate(prof):
        rr = ring(0, 0, cz + v, R * u, R * u * 0.92, n, 0.1 + k * 0.2, 0.07, rng)
        canopy.append([(p[0], p[1], p[2] + (rng.uniform(-0.3, 0.6) if k > 0 else 0)) for p in rr])
    canopy.append([(0, 0, cz + 3.0)] * n)

    def lmat(nv, c):
        return LEAF[rng.randrange(2)]
    O = (0, 0, cz - 25)
    for k in range(len(canopy) - 1):
        A, B = canopy[k], canopy[k + 1]
        for i in range(n):
            j = (i + 1) % n
            for tr in ([A[i], A[j], B[j]], [A[i], B[j], B[i]]):
                if tr[1] != tr[2]:
                    g.face((1, 0), tr, lmat, out=O, jit=0.06)
    # 底面邊緣一圈較暗的葉緣（看得到傘的厚度）
    under = ring(0, 0, cz - 0.9, R * 0.9, R * 0.9 * 0.92, n, 0.1, 0.05, rng)
    g.loft((0, 99), [under, canopy[0]], ('#5b8a39', '#406a28', '#2c4b1c'), cap=False)
    tp = P((0, 0, TH))
    s.group((1, 5), g, '<animateTransform attributeName="transform" type="rotate" values="-0.8 %s %s;0.8 %s %s;-0.8 %s %s" dur="7s" repeatCount="indefinite" calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1"/>' % ((f2(tp[0]), f2(tp[1])) * 3))
    # 樹皮滲出的暗紅色樹液（慢慢往下滴）
    drops = ''
    for (a, z) in [(0.6, 5.0), (1.3, 3.6), (0.2, 2.4)]:
        p = P((math.cos(a) * 2.0, math.sin(a) * 2.0, z))
        drops += '<path d="M%s %sL%s %sL%s %sL%s %sZ" fill="#a3161c"/>' % (f2(p[0] - 0.35), f2(p[1]), f2(p[0] + 0.35), f2(p[1]), f2(p[0] + 0.2), f2(p[1] + 1.1), f2(p[0] - 0.2), f2(p[1] + 1.1))
        drops += ('<path d="M%s %sL%s %sL%s %sZ" fill="#c0262c">%s%s</path>' % (
            f2(p[0] - 0.25), f2(p[1] + 1.1), f2(p[0] + 0.25), f2(p[1] + 1.1), f2(p[0]), f2(p[1] + 1.7),
            '<animateTransform attributeName="transform" type="translate" values="0 0;0 2.4" dur="3.5s" begin="%ss" repeatCount="indefinite"/>' % f2(z / 3),
            anim('opacity', '1;1;0', 3.5, z / 3)))
    s.raw((1, 1), '<g>%s</g>' % drops)
    return s.svg('索科特拉島龍血樹（2.5D，低多邊形）：一棵葉門索科特拉島的龍血樹，粗壯的灰白樹幹往上一分為二、再分為二地岔出一把把枝枒，撐起濃密的深綠色傘狀樹冠，上面圓拱、底面平，樹冠隨風輕擺，樹皮滲出暗紅色樹液慢慢往下滴（動畫）。光源左上，不描邊')
