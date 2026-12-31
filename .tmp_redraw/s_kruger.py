from eng import *


def acacia(s, key, x, y, h, rng):
    # 合歡樹：細高樹幹往上分岔，頂著扁平寬大的傘狀樹冠
    s.loft(key, [ring(x, y, 0, 0.45, 0.45, 5, 0.3), ring(x + 0.2, y, h * 0.55, 0.3, 0.3, 5, 0.3)], TRUNK, cap=True)
    for (dx, dy) in ((-1.6, 0.4), (1.5, -0.3), (0.3, 1.4)):
        s.loft(key, [ring(x + 0.2, y, h * 0.5, 0.25, 0.25, 4, 0.3), ring(x + dx, y + dy, h * 0.86, 0.16, 0.16, 4, 0.3)], TRUNK, cap=True)
    r = h * 0.85
    z = h * 0.85
    pal = ('#9bb84f', '#78953a', '#56702a')
    a = ring(x, y, z, r, r * 0.8, 9, 0.2, 0.12, rng)
    b = ring(x, y, z + h * 0.12, r * 0.92, r * 0.74, 9, 0.5, 0.1, rng)
    c = ring(x, y, z + h * 0.2, r * 0.55, r * 0.45, 9, 0.2, 0.1, rng)
    s.loft(key + (5,), [a, b, c], pal, cap=True, jit=0.05)

GREY = ('#b3aea6', '#8d8880', '#66625c')
GREYD = ('#9b968e', '#78736c', '#56524d')
TAN = ('#e8b765', '#c9963f', '#97702c')
MANE = ('#b8692a', '#94511e', '#6b3a15')
GIR = ('#f2c25c', '#d9a23c', '#a8782a')
ZW = ('#ffffff', '#e8e6e0', '#bdb9b0')
ROCK = ('#c4b8a2', '#9d917b', '#716857')


def UD(u, d, z=0.0):
    return ((d + u) / 2, (d - u) / 2, z)


def xring(cx, cy, cz, ry, rz, n=8, rot=0.0):
    return [(cx, cy + math.cos(rot + 2 * math.pi * i / n) * ry, cz + math.sin(rot + 2 * math.pi * i / n) * rz) for i in range(n)]


def leg(s, key, x, y, z0, z1, r, pal):
    s.loft(key, [ring(x, y, z0, r * 0.85, r * 0.85, 5, 0.3), ring(x, y, z1, r, r, 5, 0.3)], pal, cap=True)


def elephant(s, key, x, y, rng):
    # 頭朝 -X（畫面左上），右側 +Y 面向觀眾
    for (dx, dy) in ((0.8, -1.1), (0.8, 1.1), (5.0, -1.1), (5.0, 1.1)):
        leg(s, key, x + dx, y + dy, 0, 4.0, 0.9, GREYD if dy < 0 else GREY)
    body = [xring(x + 6.4, y, 5.6, 1.4, 1.6), xring(x + 5.4, y, 5.8, 2.3, 2.5), xring(x + 2.8, y, 6.0, 2.5, 2.7),
            xring(x + 0.4, y, 6.2, 2.2, 2.5), xring(x - 0.4, y, 6.4, 1.4, 1.8)]
    s.loft(key, body, GREY, cap=True)
    # 頭
    head = [xring(x - 0.2, y, 7.0, 1.5, 1.7), xring(x - 1.6, y, 7.2, 1.3, 1.5), xring(x - 2.4, y, 6.6, 0.8, 0.9)]
    s.loft(key + (1,), head, GREY, cap=True)
    # 象鼻：往下垂、末端微捲
    tr = [(x - 2.5, y, 6.2), (x - 3.1, y, 4.4), (x - 3.2, y, 2.6), (x - 2.8, y, 1.4)]
    s.loft(key + (2,), [ring(p[0], p[1], p[2], r, r, 5, 0.3) for p, r in zip(tr, (0.6, 0.48, 0.38, 0.3))], GREY, cap=True)
    # 象牙
    for sy in (-0.6, 0.6):
        s.loft(key + (2, sy), [ring(x - 2.2, y + sy, 5.6, 0.2, 0.2, 4, 0), [(x - 3.4, y + sy * 1.1, 5.3)] * 4], ZW, cap=False)
    # 大耳朵（+Y 側那一片）
    ear = [(x - 0.2, y + 1.6, 8.4), (x + 1.6, y + 2.0, 8.0), (x + 2.0, y + 2.1, 6.2), (x + 1.2, y + 1.9, 4.8), (x - 0.1, y + 1.7, 5.4)]
    eg = s.sub()
    eg.face((0,), ear, ('#a59f97', '#8a857d', '#6a665f'), cull=False, out=(x + 1, y, 6.5))
    ep = P((x - 0.2, y + 1.6, 7.0))
    s.group(key + (3,), eg, '<animateTransform attributeName="transform" type="rotate" values="0 %s %s;-6 %s %s;0 %s %s" dur="3s" repeatCount="indefinite"/>' % ((f2(ep[0]), f2(ep[1])) * 3))
    # 眼
    e = P((x - 1.3, y + 1.35, 7.5))
    s.raw(key + (4,), '<circle cx="%s" cy="%s" r="0.22" fill="#2b2622"/>' % (f2(e[0]), f2(e[1])))


def giraffe(s, key, x, y, rng):
    for (dx, dy) in ((0, -0.5), (0, 0.5), (2.4, -0.5), (2.4, 0.5)):
        leg(s, key, x + dx, y + dy, 0, 4.4, 0.3, GIR)
    body = [xring(x + 3.0, y, 4.6, 0.6, 0.6), xring(x + 2.4, y, 4.9, 1.0, 1.1), xring(x + 0.2, y, 5.3, 1.0, 1.2), xring(x - 0.4, y, 5.6, 0.7, 0.8)]
    s.loft(key, body, GIR, cap=True)
    nk = [(x - 0.2, y, 5.8), (x - 1.0, y, 8.5), (x - 1.6, y, 11.0)]
    s.loft(key + (1,), [ring(p[0], p[1], p[2], r, r, 5, 0.3) for p, r in zip(nk, (0.65, 0.42, 0.32))], GIR, cap=True)
    s.loft(key + (2,), [xring(x - 1.4, y, 11.2, 0.38, 0.4, 6), xring(x - 2.9, y, 10.8, 0.25, 0.28, 6)], GIR, cap=True)
    for sy in (-0.2, 0.2):
        s.loft(key + (3,), [ring(x - 1.3, y + sy, 11.5, 0.08, 0.08, 4, 0), [(x - 1.2, y + sy, 12.1)] * 4], MANE, cap=False)
    # 斑塊（貼在 +Y 側）
    for (dx, dz) in ((0.0, 5.4), (1.0, 5.0), (2.0, 5.2), (1.5, 5.9), (0.5, 6.0), (-0.6, 7.2), (-1.0, 8.6), (-1.35, 9.9)):
        p = P((x + dx, y + 1.0 if dx >= 0 else y + 0.45, dz))
        sz = 0.32
        s.add2(key + (9,), [(p[0] - sz, p[1]), (p[0], p[1] - sz), (p[0] + sz, p[1] + sz * 0.3), (p[0] + sz * 0.2, p[1] + sz)], '#a8692a', exp=0.0)


def zebra(s, key, x, y, rng):
    for (dx, dy) in ((0.2, -0.45), (0.2, 0.45), (2.6, -0.45), (2.6, 0.45)):
        leg(s, key, x + dx, y + dy, 0, 2.4, 0.28, ZW)
    s.box(key, x - 0.4, y - 0.8, 2.3, 3.6, 1.6, 1.6, ZW)
    s.loft(key + (1,), [ring(x - 0.1, y, 3.4, 0.55, 0.5, 5, 0.3), ring(x - 0.9, y, 5.0, 0.4, 0.35, 5, 0.3)], ZW, cap=True)
    s.box(key + (2,), x - 2.1, y - 0.3, 4.4, 1.5, 0.6, 0.7, ZW)
    # 條紋：側面 +Y、頸部
    k = key + (9,)
    for i in range(7):
        x0 = x - 0.3 + i * 0.5
        s.face(k, [(x0, y + 0.82, 2.35), (x0 + 0.22, y + 0.82, 2.35), (x0 + 0.38, y + 0.82, 3.88), (x0 + 0.16, y + 0.82, 3.88)], '#2a2725', out=(x0, y, 3))
        s.face(k, [(x0, y - 0.8, 3.92), (x0 + 0.22, y - 0.8, 3.92), (x0 + 0.22, y + 0.8, 3.92), (x0, y + 0.8, 3.92)], '#2a2725', out=(x0, y, 0))
    for i in range(3):
        p0, p1 = P((x - 0.2 - i * 0.25, y + 0.5, 3.7 + i * 0.45)), P((x - 0.2 - i * 0.25, y + 0.5, 3.9 + i * 0.45))
        s.add2(k, [(p0[0] - 0.5, p0[1]), (p0[0] + 0.5, p0[1] + 0.3), (p1[0] + 0.5, p1[1] + 0.3), (p1[0] - 0.5, p1[1])], '#2a2725', exp=0)
    s.box(k + (1,), x - 2.15, y - 0.32, 4.4, 0.4, 0.64, 0.5, ('#4a4542', '#3a3532', '#2a2624'))
    # 鬃
    s.face(k + (2,), [(x - 0.1, y, 4.0), (x - 0.9, y, 5.4), (x - 0.7, y, 5.6), (x + 0.1, y, 4.3)], '#2a2725', cull=False)


def lion(s, key, x, y, z, rng):
    # 趴在岩丘上的公獅（頭朝 -X）
    s.box(key, x, y - 0.9, z, 4.2, 1.8, 1.6, TAN)
    for dx in (-1.0, -0.3):
        s.box(key + (1,), x + dx - 0.4, y + 0.1 + (dx + 0.7) * 0.0, z, 1.6, 0.55, 0.5, TAN)
    mane = [ring(x - 0.1, y, z + 0.6, 1.5, 1.5, 7, 0.2), ring(x - 0.3, y, z + 2.2, 1.6, 1.6, 7, 0.4), ring(x - 0.4, y, z + 3.2, 1.0, 1.0, 7, 0.2), [(x - 0.4, y, z + 3.6)] * 7]
    s.loft(key + (2,), mane, MANE, cap=False)
    s.box(key + (3,), x - 1.7, y - 0.6, z + 1.0, 1.4, 1.2, 1.3, TAN)
    s.box(key + (3,), x - 2.2, y - 0.35, z + 1.0, 0.6, 0.7, 0.6, ('#f2cd8a', '#d8ab62', '#a37d42'))
    e = P((x - 1.75, y + 0.5, z + 1.9))
    s.raw(key + (4,), '<circle cx="%s" cy="%s" r="0.16" fill="#2b2622"/>' % (f2(e[0]), f2(e[1])))
    # 甩尾巴
    tg = s.sub()
    a, b = P((x + 4.2, y, z + 1.2)), P((x + 6.0, y + 0.6, z + 0.4))
    tg.add2((0,), [a, b, (b[0], b[1] + 0.3), (a[0], a[1] + 0.3)], TAN[1], exp=0)
    tg.add2((1,), [(b[0] - 0.3, b[1] - 0.2), (b[0] + 0.4, b[1]), (b[0], b[1] + 0.6)], MANE[1], exp=0)
    s.group(key + (5,), tg, '<animateTransform attributeName="transform" type="rotate" values="0 %s %s;-14 %s %s;0 %s %s" dur="2.6s" repeatCount="indefinite"/>' % ((f2(a[0]), f2(a[1])) * 3))


def build():
    s = Scene(31, sep=True)
    rng = s.rng
    # 水塘
    pond = []
    for i in range(14):
        a = 2 * math.pi * i / 14
        r = 1 + rng.uniform(-0.1, 0.1)
        pond.append(UD(math.cos(a) * 14 * r, 6 + math.sin(a) * 5.5 * r))
    s.add2((0, -100), [P(p) for p in pond], '#c7b27a')
    s.add2((0, -99), [P(UD((p[0] - p[1]) * 0.88, 6 + ((p[0] + p[1]) - 6) * 0.82)) for p in pond], '#5bb8cf')
    for (u, d, b) in [(-4, 6, 0), (6, 7, 1.6)]:
        p = P(UD(u, d))
        s.raw((0, -98), '<ellipse cx="%s" cy="%s" rx="2" ry="0.8" fill="#e6fbff" opacity="0">'
              '<animate attributeName="rx" values="1;5" dur="3.4s" begin="%ss" repeatCount="indefinite"/>'
              '<animate attributeName="ry" values="0.4;2" dur="3.4s" begin="%ss" repeatCount="indefinite"/>'
              '<animate attributeName="opacity" values="0.6;0" dur="3.4s" begin="%ss" repeatCount="indefinite"/></ellipse>' % (f2(p[0]), f2(p[1]), f2(b), f2(b), f2(b)))
    # 岩丘（科普耶）＋獅子
    rx, ry, _ = UD(20, -10)
    rk = (1, rx + ry)
    s.loft(rk, [ring(rx, ry, 0, 6.5, 5.0, 8, 0.2, 0.15, rng), ring(rx, ry, 2.4, 5.4, 4.0, 8, 0.5, 0.15, rng),
                ring(rx, ry, 3.6, 3.6, 2.8, 8, 0.2, 0.1, rng), [(rx, ry, 4.0)] * 8], ROCK, cap=False, jit=0.05)
    lion(s, rk + (9,), rx - 1.4, ry + 0.5, 3.7, rng)
    # 合歡樹
    for (u, d, h) in [(-24, -10, 7.5), (4, -16, 6.0), (28, 8, 5.0)]:
        x, y, _ = UD(u, d)
        acacia(s, (1, x + y), x, y, h, rng)
    # 動物
    x, y, _ = UD(13, 2)
    elephant(s, (1, x + y + 3), x, y, rng)
    x, y, _ = UD(-16, -5)
    giraffe(s, (1, x + y + 1.5), x, y, rng)
    for (u, d) in [(-4, 14), (-10, 16)]:
        x, y, _ = UD(u, d)
        zebra(s, (1, x + y + 1.5), x, y, rng)
    # 草叢
    for i in range(14):
        u, d = rng.uniform(-28, 28), rng.uniform(-14, 20)
        if abs(u) < 15 and 0 < d < 12:
            continue
        p = P(UD(u, d))
        s.add2((0.5, d), [(p[0] - 0.9, p[1]), (p[0] - 0.3, p[1] - 1.4), (p[0], p[1] - 0.4), (p[0] + 0.4, p[1] - 1.6), (p[0] + 0.9, p[1])], '#c9b24f', exp=0)
    # 影子（動物與樹各自的小影子）
    for (u, d, w) in [(13, 2, 5), (-16, -5, 2.6), (-4, 14, 2.2), (-10, 16, 2.2)]:
        x, y, _ = UD(u, d)
        s.add2((0.4,), [P((x + 0.5, y - 1.5, 0)), P((x + w + 2, y - 0.5, 0)), P((x + w + 2, y + 2, 0)), P((x + 0.5, y + 1.5, 0))], SHADOW, 0.18)
    return s.svg('克留格爾國家公園（2.5D，低多邊形）：南非莽原上的水塘邊，一頭朝左的非洲象垂著象鼻、搧著大耳朵（動畫），左邊一隻長頸鹿站在合歡樹旁，水塘前兩匹斑馬，右後方的岩丘上趴著一頭甩尾巴的公獅（動畫）；四周是扁平傘狀的合歡樹與一叢叢金黃色的草，水面泛起水波。光源左上，不描邊')
