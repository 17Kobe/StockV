from eng import *

SKIN = ('#8a5a3c', '#6e452c', '#4f301e')
HAIR = ('#2a201c', '#1d1613', '#120d0b')
YEL = ('#ffe03a', '#f5c518', '#c99a0a')
GRN = ('#2fa35a', '#1f8546', '#155f32')
BLUE = ('#3f6fd0', '#2c55ad', '#1f3d80')
WHITE = ('#ffffff', '#e8e8e8', '#bdbdbd')
BOOT = ('#3a3a3a', '#262626', '#151515')


def limb(s, key, pts, rads, pal, n=6):
    s.loft(key, [ring(p[0], p[1], p[2], r, r * 0.9, n, 0.3) for p, r in zip(pts, rads)], pal, cap=True)


def build():
    s = Scene(10, sep=True)
    rng = s.rng
    # 影子
    s.add2((0, -100), [P((math.cos(a) * 4 + 1.5, math.sin(a) * 3 + 1.5, 0)) for a in [i * math.pi / 6 for i in range(12)]], SHADOW, 0.2)
    # 足球（腳邊）
    g0 = s.sub()
    bx, by = 4.5, 3.5
    rings = [ring(bx, by, 0.05, 0.6, 0.6, 6, 0), ring(bx, by, 0.6, 1.0, 1.0, 6, 0.52), ring(bx, by, 1.4, 1.0, 1.0, 6, 0), ring(bx, by, 1.95, 0.6, 0.6, 6, 0.52), [(bx, by, 2.0)] * 6]
    k = 0
    for a in range(len(rings) - 1):
        A, B = rings[a], rings[a + 1]
        for i in range(6):
            j = (i + 1) % 6
            for tr in ([A[i], A[j], B[j]], [A[i], B[j], B[i]]):
                if tr[1] != tr[2]:
                    k += 1
                    g0.face((0,), tr, BOOT if (k % 3 == 0) else WHITE, out=(bx, by, 1.0))
    s.group((1, 9), g0)
    # 人：跳起來、右拳高舉慶祝（動畫：整個人上下彈跳）
    R2 = math.sqrt(0.5)
    TF = lambda p: ((p[0] + p[1]) * R2, (p[1] - p[0]) * R2, p[2])
    g = Tf(s.sub(), TF)
    # 球鞋＋白襪＋小腿
    for sx in (-0.9, 0.9):
        x = sx
        g.box((0, sx), x - 0.55, -0.6, 0, 1.1, 1.8, 0.8, BOOT)
        limb(g, (0, sx, 1), [(x, 0, 0.8), (x, 0, 4.2)], [0.55, 0.62], WHITE)
        g.loft((0, sx, 2), [ring(x, 0, 3.6, 0.66, 0.6, 6, 0.3), ring(x, 0, 4.1, 0.68, 0.62, 6, 0.3)], GRN, cap=True)   # 襪口綠條
        limb(g, (0, sx, 3), [(x, 0, 4.2), (x * 1.05, 0, 6.8)], [0.6, 0.72], SKIN)
    # 藍色短褲
    g.loft((1,), [ring(0, 0, 6.4, 2.2, 1.35, 8, 0.39), ring(0, 0, 8.9, 2.0, 1.3, 8, 0.39)], BLUE, cap=True)
    # 黃色球衣
    g.loft((2,), [ring(0, 0, 8.6, 2.15, 1.35, 8, 0.39), ring(0, 0, 11.4, 2.25, 1.4, 8, 0.39), ring(0, 0, 13.2, 2.05, 1.3, 8, 0.39)], YEL, cap=True)
    # 綠色圓領
    g.loft((3,), [ring(0, 0.05, 13.1, 0.95, 0.75, 8, 0.39), ring(0, 0.05, 13.5, 0.9, 0.7, 8, 0.39)], GRN, cap=False)
    # 胸前 10 號（綠色）＋左胸隊徽
    def rect(x0, z0, w, h, yy=1.42):
        return [(x0, yy, z0), (x0 + w, yy, z0), (x0 + w, yy, z0 + h), (x0, yy, z0 + h)]
    num = [rect(-1.15, 9.6, 0.38, 2.0),                         # 1
           rect(-0.35, 9.6, 1.3, 0.38), rect(-0.35, 11.22, 1.3, 0.38), rect(-0.35, 9.6, 0.38, 2.0), rect(0.57, 9.6, 0.38, 2.0)]  # 0
    for q in num:
        g.face((4,), q, GRN, out=(0, 0, 10))
    g.face((4,), [(0.9, 1.38, 12.1), (1.5, 1.33, 12.1), (1.5, 1.33, 12.75), (1.2, 1.35, 12.95), (0.9, 1.38, 12.75)], BLUE, out=(0, 0, 12))
    # 左手自然下垂
    limb(g, (5,), [(-2.3, 0, 12.6), (-2.6, 0.2, 10.4), (-2.6, 0.4, 8.6)], [0.75, 0.62, 0.55], SKIN)
    g.loft((5, 1), [ring(-2.3, 0, 11.6, 0.85, 0.8, 6, 0.3), ring(-2.25, 0, 13.0, 0.85, 0.8, 6, 0.3)], YEL, cap=True)  # 短袖
    g.loft((5, 2), [ring(-2.32, 0, 11.5, 0.88, 0.82, 6, 0.3), ring(-2.32, 0, 11.85, 0.88, 0.82, 6, 0.3)], GRN, cap=False)
    # 右拳高舉（揮拳動畫）
    arm = g.sub()
    limb(arm, (0,), [(2.3, 0, 12.6), (2.9, 0.3, 15.0), (3.1, 0.4, 17.6)], [0.75, 0.62, 0.55], SKIN)
    arm.loft((1,), [ring(2.35, 0, 11.9, 0.85, 0.8, 6, 0.3), ring(2.6, 0.1, 13.6, 0.85, 0.8, 6, 0.3)], YEL, cap=True)
    arm.loft((1, 1), [ring(2.58, 0.1, 13.4, 0.88, 0.82, 6, 0.3), ring(2.62, 0.1, 13.75, 0.88, 0.82, 6, 0.3)], GRN, cap=False)
    arm.box((2,), 2.55, -0.25, 17.4, 1.15, 1.2, 1.15, SKIN)
    sp = P(TF((2.3, 0, 12.6)))
    g.group((6,), arm, '<animateTransform attributeName="transform" type="rotate" values="0 %s %s;-10 %s %s;0 %s %s" dur="1.2s" repeatCount="indefinite" calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1"/>' % ((f2(sp[0]), f2(sp[1])) * 3))
    # 脖子與頭
    limb(g, (7,), [(0, 0, 13.0), (0, 0, 14.2)], [0.62, 0.6], SKIN)
    hz = 14.0
    head = [ring(0, 0, hz, 0.9, 0.85, 8, 0.39), ring(0, 0.05, hz + 0.9, 1.35, 1.3, 8, 0.39), ring(0, 0.05, hz + 2.1, 1.45, 1.4, 8, 0.39),
            ring(0, 0, hz + 3.0, 1.25, 1.2, 8, 0.39)]
    g.loft((8,), head, SKIN, cap=False)
    # 短捲髮（貼頭的黑色髮蓋）
    hair = [ring(0, -0.1, hz + 2.7, 1.5, 1.45, 8, 0.39), ring(0, -0.1, hz + 3.4, 1.3, 1.25, 8, 0.39), ring(0, -0.1, hz + 3.85, 0.6, 0.6, 8, 0.39), [(0, -0.1, hz + 3.95)] * 8]
    g.loft((9,), hair, HAIR, cap=False)
    # 耳朵
    g.box((8, 1), 1.38, -0.3, hz + 1.3, 0.3, 0.6, 0.8, SKIN)
    # 五官：畫在 +Y 臉上
    def fp(x, z, yy=1.42):
        return P(TF((x, yy, z)))
    face = s.sub()
    for ex in (-0.55, 0.55):
        p = fp(ex, hz + 2.05)
        face.items.append(((0,), '<ellipse cx="%s" cy="%s" rx="0.2" ry="0.26" fill="#1a120e"/>' % (f2(p[0]), f2(p[1]))))
        a, b = fp(ex - 0.32, hz + 2.45), fp(ex + 0.32, hz + 2.5 if ex < 0 else hz + 2.45)
        face.add2((0,), [a, b, (b[0], b[1] + 0.16), (a[0], a[1] + 0.16)], '#120d0b', exp=0)
    # 開懷大笑（嘴＋牙）
    m = [fp(-0.7, hz + 1.15), fp(0.7, hz + 1.15), fp(0.45, hz + 0.6), fp(0, hz + 0.45), fp(-0.45, hz + 0.6)]
    face.add2((1,), m, '#4a1a14', exp=0)
    tth = [fp(-0.62, hz + 1.12), fp(0.62, hz + 1.12), fp(0.5, hz + 0.9), fp(-0.5, hz + 0.9)]
    face.add2((2,), tth, '#ffffff', exp=0)
    nose = [fp(-0.25, hz + 1.45), fp(0.25, hz + 1.45), fp(0, hz + 1.95)]
    face.add2((2,), nose, SKIN[2], exp=0)
    g.group((10,), face)
    s.group((1, 5), g, anim_tr('0 0;0 -1.6;0 0;0 0', 1.2))
    return s.svg('球王比利（2.5D，低多邊形）：巴西足球傳奇比利穿著 1970 年世界盃的黃色球衣（綠色圓領與袖口、胸前綠色 10 號）、藍色短褲、白襪綠條，短捲黑髮、咧嘴大笑，右拳高舉慶祝進球，整個人跟著節奏蹦跳、拳頭一下下揮動（動畫），腳邊放著一顆黑白足球。光源左上，不描邊')
