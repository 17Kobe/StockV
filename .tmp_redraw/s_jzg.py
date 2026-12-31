from eng import *
from s_kili import hfield

AUT = [('#f28a3c', '#d96a24', '#a84e1a'), ('#f6c445', '#dba22c', '#a8781d'), ('#e8553e', '#c63f2c', '#922d20'),
       ('#c9d65a', '#a3b33e', '#78852c')]
CON = ('#4f8a4a', '#336b3a', '#22502b')
TRAV = ('#efe3c2', '#d6c79f', '#ab9c76')
MOSSY = ('#8db45a', '#6b9142', '#4c6c30')


def build():
    s = Scene(88)
    rng = s.rng
    noise = {}

    def nz(x, y):
        k = (round(x), round(y))
        if k not in noise:
            noise[k] = rng.uniform(-1, 1)
        return noise[k]

    patch = {}
    # 後方山：秋色山林＋雪峰
    def hf(x, y):
        h = 10 + 15 * max(0, (-y - 16) / 18) ** 0.9 * (0.75 + 0.25 * math.cos(x / 9))
        h += 13 * max(0, 1 - math.hypot(x - 8, y + 34) / 12)
        return h + nz(x, y) * 1.2

    def mcol(n, c):
        z = c[2]
        if z > 31 + rng.uniform(-1.5, 1.5):
            return ('#ffffff', '#e3edf5', '#b9c9d8')
        if z > 26:
            return ('#a9a39a', '#857f77', '#605b55')
        cell = (int((c[0] + 40) // 9), int((c[1] + 40) // 7))
        if cell not in patch:
            patch[cell] = rng.random()
        r = patch[cell]
        if r < 0.55 or rng.random() < 0.15:
            return CON
        return AUT[int(r * 97) % 4]
    hfield(s, (0,), hf, -34, 34, -36, -16, 4, rng, mcol, cut=0, jit=0.05)

    # 上層台地：湖＋鈣華邊
    ZU = 10
    edge = [(x, -6 + rng.uniform(-1.2, 1.2), ZU) for x in range(-34, 35, 4)]
    back = [(p[0], -16, ZU) for p in edge]
    for i in range(len(edge) - 1):
        a, b, c, d = edge[i], edge[i + 1], back[i + 1], back[i]
        s.face((0, a[0] + a[1] - 8), [a, b, c, d], MOSSY, jit=0.05)
    # 上層湖（藍綠）
    ul = [(-22, -14.5), (-8, -15.5), (12, -15), (22, -13), (20, -8.5), (4, -7.8), (-14, -8), (-24, -10)]
    s.add2((0, -20 + 1), [P((x, y, ZU + 0.05)) for x, y in ul], '#3fc4c9')
    s.add2((0, -20 + 1.1), [P((x * 0.75 - 1, y * 0.85 - 1.5, ZU + 0.05)) for x, y in ul], '#2a92c9')
    # 台地前緣崖面（瀑布在這裡）
    for i in range(len(edge) - 1):
        a, b = edge[i], edge[i + 1]
        s.face((0, a[0] + a[1] + 0.5), [(a[0], a[1], 0), (b[0], b[1], 0), b, a], TRAV if -16 <= a[0] < 14 else MOSSY, jit=0.05)
    s.face((0, 34 - 6), [(34, edge[-1][1], 0), (34, -16, 0), (34, -16, ZU), (34, edge[-1][1], ZU)], MOSSY)
    # 諾日朗式寬瀑布：多條白色水簾往下流
    g = s.sub()
    for i in range(len(edge) - 1):
        a, b = edge[i], edge[i + 1]
        if not (-16 <= a[0] < 14):
            continue
        for k in range(3):
            t0 = k / 3 + rng.uniform(0, 0.08)
            t1 = t0 + 0.28
            p0 = [a[j] + (b[j] - a[j]) * t0 for j in range(3)]
            p1 = [a[j] + (b[j] - a[j]) * t1 for j in range(3)]
            g.add2((0, p0[0]), [P((p0[0], p0[1] + 0.1, ZU)), P((p1[0], p1[1] + 0.1, ZU)), P((p1[0], p1[1] + 0.1, 0)), P((p0[0], p0[1] + 0.1, 0))],
                   '#ffffff' if k != 1 else '#d4f1f8', 0.95)
    s.group((0, 0, 0.6), g)
    # 水流條紋動畫
    st = ''
    for i in range(10):
        x = -15 + i * 2.9 + rng.uniform(-0.5, 0.5)
        y = -6 + rng.uniform(-0.6, 0.6)
        a = P((x, y + 0.2, ZU - 1))
        st += ('<path d="M%s %sL%s %sL%s %sL%s %sZ" fill="#b6e6f2" opacity="0.9">%s%s</path>' % (
            f2(a[0]), f2(a[1]), f2(a[0] + 0.6), f2(a[1]), f2(a[0] + 0.6), f2(a[1] + 2.6), f2(a[0]), f2(a[1] + 2.6),
            '<animateTransform attributeName="transform" type="translate" values="0 0;0 8" dur="1.6s" begin="%ss" repeatCount="indefinite"/>' % f2(i * 0.17),
            anim('opacity', '0;0.9;0', 1.6, i * 0.17)))
    s.raw((0, 0, 0.7), '<g>%s</g>' % st)
    # 下層五花海：淺黃綠岸、碧綠、深藍三層
    ll = [(-30, 0), (-14, -3.5), (8, -3.5), (28, -1), (32, 8), (24, 20), (4, 24), (-16, 22), (-30, 14)]
    for k, (sc, col) in enumerate(((1.0, '#b9d98c'), (0.86, '#55d1c2'), (0.66, '#2fa6cf'), (0.42, '#2477bd'))):
        cx, cy = 0, 10
        s.add2((0, -60 + k * 0.1), [P((cx + (x - cx) * sc, cy + (y - cy) * sc, 0)) for x, y in ll], col)
    # 水下沉木
    for (x, y, l) in [(-6, 9, 6), (6, 14, 5)]:
        s.add2((0, -59), [P((x, y, 0)), P((x + l, y + 1, 0)), P((x + l, y + 1.6, 0)), P((x, y + 0.6, 0))], '#a08b5c', 0.55)
    # 湖面水波
    for (x, y, b) in [(-4, 16, 0), (10, 6, 1.5)]:
        p = P((x, y, 0))
        s.raw((0, -58), '<ellipse cx="%s" cy="%s" rx="2" ry="0.8" fill="#e6fbff" opacity="0">'
              '<animate attributeName="rx" values="1;6" dur="3.6s" begin="%ss" repeatCount="indefinite"/>'
              '<animate attributeName="ry" values="0.4;2.4" dur="3.6s" begin="%ss" repeatCount="indefinite"/>'
              '<animate attributeName="opacity" values="0.6;0" dur="3.6s" begin="%ss" repeatCount="indefinite"/></ellipse>'
              % (f2(p[0]), f2(p[1]), f2(b), f2(b), f2(b)))
    # 樹：台地上、湖岸邊
    trees = []
    for x in range(-32, 34, 3):
        if -17 <= x < 14 and rng.random() < 0.5:
            continue
        trees.append((x + rng.uniform(-1, 1), -8 - rng.uniform(0, 6), ZU))
    for (x, y) in [(-32, 4), (-31, 10), (-28, 17), (-22, 22), (-12, 25), (16, 23), (26, 18), (31, 10), (32, 2), (-33, -2), (30, -3)]:
        trees.append((x, y, 0))
    for (x, y, z) in trees:
        h = rng.uniform(3.5, 5.5)
        if rng.random() < 0.45:
            pine(s, (0, x + y), x, y, z, h * 1.2, rng, CON, tiers=3)
        else:
            blob_tree(s, (0, x + y), x, y, z, h, AUT[rng.randrange(4)], rng)
    return s.svg('九寨溝（2.5D，低多邊形）：後方是秋色斑斕的山林與雪峰，中段台地上一面藍綠色的高山湖，湖水沿著寬寬的米黃色鈣華崖化成一整排白色水簾往下流（諾日朗瀑布式，水流動畫）；下方是五花海，湖岸淺黃綠、往中心變成碧綠再到深藍，水底看得見沉木，湖面水波擴散；岸邊是深綠的冷杉與橘、黃、紅、黃綠的秋色樹。光源左上，不描邊')
