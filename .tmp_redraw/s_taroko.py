from eng import *
from s_kili import hfield
from s_tiger import hip_roof
from s_tc import Xf

MARBLE = [('#e6e3dc', '#bfbbb1', '#8e8a80'), ('#d9d6cf', '#b0aca3', '#837f76'), ('#ece9e2', '#c9c5bb', '#9a968c')]
GRN = [('#7fb257', '#5c9142', '#3f6c31'), ('#6ea64c', '#4f863b', '#36622c')]
RED = ('#e0533f', '#bf3d2c', '#8c2b1f')
ROOFO = ('#ffb347', '#e98d23', '#b06516')
CREAM = ('#fff8e8', '#ece2c8', '#c7b99a')


def UD(u, d, z=0.0):
    return ((d + u) / 2, (d - u) / 2, z)


def build():
    s = Scene(14)
    rng = s.rng
    noise = {}

    def nz(x, y):
        k = (round(x / 2.2), round(y / 2.2))
        if k not in noise:
            noise[k] = rng.uniform(-1, 1)
        return noise[k]

    LZ = 9.0  # 長春祠平台高度

    def hf(x, y):
        d, u = x + y, x - y
        if abs(u) > 46:
            return 0
        top = 19 + 4 * math.sin(u / 7) + 2.5 * math.sin(u / 3.1)
        top *= min(1, (46 - abs(u)) / 10)
        if d < -18:
            h = top
        elif d < -12:
            h = top * ((-12 - d) / 6) ** 0.3
        else:
            h = 0
        # 長春祠所在的突出岩台
        if abs(u + 2) < 13 and -16 <= d < -1:
            return max(h, LZ) if d < -13 else LZ
        return max(0, h + nz(x, y) * (1.6 if h > 2 else 0))

    def col(n, c):
        if n[2] > 0.8 and c[2] > 12:
            return GRN[rng.randrange(2)]
        if n[2] > 0.85 and c[2] > 6:
            return GRN[0]
        if rng.random() < 0.12:
            return GRN[1]
        return MARBLE[rng.randrange(3)]
    hfield(s, (1,), hf, -50, 18, -50, 18, 3.0, rng, col, cut=0.3, jit=0.04)
    # 立霧溪：藍綠色河水
    s.add2((0, -100), [P(UD(u, d)) for u, d in [(-48, -5), (48, -5), (48, 12), (-48, 12)]], '#5ec4c9')
    s.add2((0, -99), [P(UD(u, d)) for u, d in [(-48, 0), (48, 1), (48, 7), (-48, 6)]], '#79d3d4', 0.7)
    for i in range(7):
        x0, y0, _ = UD(rng.uniform(-40, 40), rng.uniform(-2, 10))
        s.raw((0, -98), '<path d="M%sZ" fill="#e8fbfb" opacity="0.7">%s</path>' % (
            'L'.join('%s %s' % (f2(a), f2(b)) for a, b in [P((x0, y0, 0)), P((x0 + 4, y0 - 4, 0)), P((x0 + 2.5, y0 - 2, 0.3))]),
            anim('opacity', '0.7;0.1;0.7', rng.uniform(2, 3.5), rng.uniform(0, 2))))
    # 河中大理石塊
    for (u, d, r) in [(-20, 4, 2.2), (14, 8, 1.8), (30, 2, 2.6)]:
        x, y, _ = UD(u, d)
        s.loft((1, x + y), [ring(x, y, -0.2, r, r * 0.8, 6, 0.3, 0.2, rng), ring(x, y, r * 0.5, r * 0.6, r * 0.5, 6, 0.6, 0.2, rng), [(x, y, r * 0.8)] * 6], MARBLE[0], cap=False)
    # 長春祠：橘黃琉璃瓦、紅柱、米白牆
    cx, cy, _ = UD(-2, -8)
    key = (1, cx + cy + 2)
    S0 = s
    K = 1.8
    s = Xf(S0, cx, cy, K)
    LZ0 = LZ
    LZ = LZ / K
    w, d = 6.5, 5.0
    x0, y0 = cx - w / 2, cy - d / 2
    s.box(key + (0,), x0 - 0.6, y0 - 0.6, LZ, w + 1.2, d + 1.2, 0.6, ('#f1eee6', '#d6d1c4', '#a9a395'))
    s.box(key + (1,), x0 + 0.4, y0 + 0.4, LZ + 0.6, w - 0.8, d - 0.8, 3.6, CREAM)
    for (px, py) in [(x0, y0 + d), (x0 + w / 2 - 0.2, y0 + d), (x0 + w - 0.4, y0 + d), (x0 + w - 0.4, y0), (x0 + w - 0.4, y0 + d / 2)]:
        s.box(key + (2,), px, py - 0.4, LZ + 0.6, 0.4, 0.4, 3.6, RED)
    s.face(key + (3,), [(x0 + 2.2, y0 + d - 0.38, LZ + 0.6), (x0 + 4.2, y0 + d - 0.38, LZ + 0.6), (x0 + 4.2, y0 + d - 0.38, LZ + 3.0), (x0 + 2.2, y0 + d - 0.38, LZ + 3.0)], RED, out=(cx, cy, LZ))
    b = hip_roof(s, key + (4,), x0, y0, LZ + 4.2, w, d, 0.9, 1.6, ROOFO)
    hip_roof(s, key + (5,), b[0][0] - 0.2, b[0][1] - 0.2, LZ + 5.8, b[1][0] - b[0][0] + 0.4, b[2][1] - b[1][1] + 0.4, 0.5, 1.3, ROOFO)
    # 屋脊兩端翹起
    for ex in (b[0][0] - 0.4, b[1][0] + 0.4):
        p = P(s.t((ex, (b[0][1] + b[2][1]) / 2, LZ + 7.2)))
        S0.add2(key + (6,), [(p[0], p[1]), (p[0] + (0.6 if ex > cx else -0.6), p[1] - 1.0), (p[0] + (0.5 if ex > cx else -0.5), p[1] + 0.2)], ROOFO[1], exp=0.02)
    s = S0
    LZ = LZ0
    # 祠下兩道瀑布（水流動畫）
    g = s.sub()
    st = ''
    for (u, wid) in [(-9, 3.0), (2, 2.4)]:
        q = [UD(u, -1.0, LZ), UD(u + wid, -1.0, LZ), UD(u + wid + 0.6, 0.4, 0.1), UD(u - 0.4, 0.4, 0.1)]
        g.add2((0,), [P(p) for p in q], '#ffffff', 0.92)
        for k in range(3):
            a = P(UD(u + 0.4 + k * wid / 3, -0.8, LZ - 0.4))
            st += ('<path d="M%s %sL%s %sL%s %sL%s %sZ" fill="#bfe8f2">%s%s</path>' % (
                f2(a[0]), f2(a[1]), f2(a[0] + 0.4), f2(a[1]), f2(a[0] + 0.4), f2(a[1] + 2.2), f2(a[0]), f2(a[1] + 2.2),
                '<animateTransform attributeName="transform" type="translate" values="0 0;0 %s" dur="1.3s" begin="%ss" repeatCount="indefinite"/>' % (f2(LZ - 1.5), f2(k * 0.4)),
                anim('opacity', '0;1;0', 1.3, k * 0.4)))
        foot = P(UD(u + wid / 2, 0.8, 0))
        st += ('<ellipse cx="%s" cy="%s" rx="1.8" ry="0.7" fill="#ffffff" opacity="0.6">%s</ellipse>' % (
            f2(foot[0]), f2(foot[1]), anim('rx', '1.4;2.4;1.4', 2, 0)))
    s.group((1, 60), g)
    s.raw((1, 61), '<g>%s</g>' % st)
    # 平台上與崖頂的樹
    for (u, d, z, h) in [(-13, -13, LZ, 4.0), (9, -13, LZ, 3.4), (8, -4, LZ, 3.6), (-12, -4, LZ, 3.2)]:
        x, y, _ = UD(u, d)
        blob_tree(s, (1, x + y + 1), x, y, z, h, GRN[rng.randrange(2)], rng)
    return s.svg('太魯閣・長春祠（2.5D，低多邊形）：立霧溪畔高聳的灰白大理石峭壁，崖頂與岩縫長滿綠樹；峭壁前突出的岩台上立著長春祠，橘黃色琉璃瓦的重簷屋頂、屋脊兩端翹起，紅柱、米白牆；祠下岩壁湧出兩道白色瀑布流進藍綠色的溪水（水流動畫），溪中散著大理石塊、波光閃動。依印象畫、可能與實景不符。光源左上，不描邊')
