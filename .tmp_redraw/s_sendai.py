from eng import *

BR = ('#7d9686', '#587262', '#3a5045')     # 青銅（帶銅綠）
BRD = ('#5d7466', '#425649', '#2c3a32')
STONE = ('#e4e0d6', '#c7c1b3', '#9c9585')
STONE2 = ('#d8d3c7', '#b9b2a3', '#8d8676')
GOLD = ('#ffe07a', '#f0b93a', '#b88520')
SAKURA = ('#ffd3e2', '#f6a9c4', '#d97fa0')


class Rot:
    """局部座標（+Y 為馬頭方向）轉成世界座標：馬頭朝 -X（畫面左上），側面 +Y 朝向觀眾"""
    def __init__(s, sc, k=1.0, z0=0.0):
        s.sc, s.k, s.z0 = sc, k, z0
        s.pts, s.rng, s.items = sc.pts, sc.rng, sc.items

    def t(s, p):
        return (-p[1] * s.k, p[0] * s.k, s.z0 + (p[2] - s.z0) * s.k)

    def loft(s, key, rings, mat, cap=True, **kw):
        s.sc.loft(key, [[s.t(p) for p in r] for r in rings], mat, cap=cap, **kw)

    def face(s, key, pts, mat, out=None, **kw):
        s.sc.face(key, [s.t(p) for p in pts], mat, out=s.t(out) if out else None, **kw)

    def box(s, key, x, y, z, dx, dy, dz, mat):
        a = [(x, y, z), (x + dx, y, z), (x + dx, y + dy, z), (x, y + dy, z)]
        b = [(p[0], p[1], z + dz) for p in a]
        s.loft(key, [a, b], mat, cap=True, tri=False)

    def sub(s):
        return Rot(s.sc.sub(), s.k, s.z0)

    def group(s, key, sub, anim='', attrs=''):
        s.sc.group(key, sub.sc, anim, attrs)


def tube(s, key, pts, rads, mat, n=6):
    """沿折線的低多邊形管（腿、脖子、尾巴）"""
    rings = []
    for i, (p, r) in enumerate(zip(pts, rads)):
        rings.append(ring(p[0], p[1], p[2], r, r, n, 0.3))
    # 讓每一環落在水平面上即可（形體近似）
    s.loft(key, rings, mat, cap=True)


def build():
    s = Scene(8)
    rng = s.rng
    # 台座：花崗岩，分段收進
    key = (1, 0)
    z = 0
    for (w, h, pal) in ((17, 1.2, STONE2), (14.5, 1.1, STONE), (11.5, 6.5, STONE), (13, 1.2, STONE2)):
        s.box(key + (z,), -w / 2, -w / 2, z, w, w, h, pal)
        z += h
    # 台座正面的銘板
    s.face(key + (z, 900), [(-3.2, 5.77, 3.2), (3.2, 5.77, 3.2), (3.2, 5.77, 7.0), (-3.2, 5.77, 7.0)], ('#a59d8b', '#8b8473', '#6c6658'), out=(0, 0, 5))
    Z = z
    W = s
    s = Rot(W, 1.35, Z)
    # 馬：身體沿 +Y（朝左下），左前腳抬起
    k = (2, 0)
    body = []
    for (y, rx, rz, zc) in ((-4.8, 0.9, 1.1, 6.0), (-3.9, 1.8, 1.9, 6.2), (-1.3, 2.05, 2.1, 6.0), (1.3, 2.0, 2.2, 6.1), (3.3, 1.7, 2.0, 6.6), (4.3, 1.1, 1.5, 7.0)):
        r = ring(0, y, 0, rx, rz, 8, 0.0)
        # ring 是 xy 平面；換成 xz 平面的截面
        body.append([(p[0], y, Z + zc + (p[1] - y)) for p in r])
    s.loft(k, body, BR, cap=True)
    # 腿：後腿兩支直立、右前腳著地、左前腳抬起彎曲
    legs = [
        [(-1.0, -3.6, Z + 5.0), (-1.1, -4.2, Z + 2.6), (-1.0, -3.9, Z + 0.0)],
        [(1.0, -3.6, Z + 5.0), (1.1, -3.4, Z + 2.6), (1.0, -3.0, Z + 0.0)],
        [(1.0, 3.2, Z + 5.0), (1.0, 3.4, Z + 2.6), (1.0, 3.5, Z + 0.0)],
        [(-1.0, 3.2, Z + 5.0), (-1.0, 4.6, Z + 3.2), (-1.0, 4.4, Z + 1.6)],
    ]
    for L in legs:
        tube(s, k + (L[0][0],), L, [0.8, 0.5, 0.45], BRD if L[0][0] < 0 else BR)
    # 脖子＋頭（往前上方）
    tube(s, k + (9,), [(0, 3.8, Z + 7.2), (0, 4.9, Z + 8.7), (0, 5.5, Z + 9.7)], [1.25, 1.0, 0.8], BR)
    head = [(0, 5.4, Z + 10.3), (0, 6.6, Z + 9.6), (0, 7.5, Z + 8.8)]
    tube(s, k + (10,), head, [0.75, 0.6, 0.42], BR)
    # 耳朵
    for ex in (-0.35, 0.35):
        s.loft(k + (11,), [ring(ex, 5.3, Z + 10.6, 0.18, 0.18, 4, 0), [(ex, 5.1, Z + 11.3)] * 4], BR, cap=False)
    # 鬃毛
    s.face(k + (12,), [(0, 3.3, Z + 8.0), (0, 5.3, Z + 10.4), (0.05, 4.8, Z + 10.7), (0.05, 2.8, Z + 8.5)], BRD, cull=False)
    # 尾巴（輕擺動畫）
    tg = s.sub()
    tube(tg, (0,), [(0, -5.3, Z + 6.5), (0, -6.4, Z + 5.0), (0.2, -6.6, Z + 2.8)], [0.45, 0.35, 0.15], BRD, n=5)
    tp = P(s.t((0, -5.3, Z + 6.5)))
    s.group(k + (-1,), tg, '<animateTransform attributeName="transform" type="rotate" values="-4 %s %s;4 %s %s;-4 %s %s" dur="4s" repeatCount="indefinite"/>' % ((f2(tp[0]), f2(tp[1])) * 3))
    # 騎士：鎧甲、雙腿跨在馬側
    rk = (3, 0)
    for sx in (-1, 1):
        tube(s, rk + (sx,), [(sx * 1.9, 0.6, Z + 8.0), (sx * 2.1, 1.3, Z + 6.6), (sx * 2.0, 0.9, Z + 5.2)], [0.6, 0.5, 0.4], BRD if sx < 0 else BR)
    s.loft(rk, [ring(0, 0.4, Z + 7.9, 2.1, 1.6, 6, 0.5), ring(0, 0.4, Z + 9.2, 1.7, 1.2, 6, 0.5)], BRD, cap=True)   # 草摺
    s.loft(rk, [ring(0, 0.4, Z + 9.2, 1.4, 1.0, 6, 0.5), ring(0, 0.5, Z + 12.0, 1.7, 1.1, 6, 0.5)], BR, cap=True)  # 胴
    # 肩甲
    s.box(rk + (1,), -2.3, -0.3, Z + 11.0, 1.0, 1.6, 1.1, BRD)
    s.box(rk + (1,), 1.3, -0.3, Z + 11.0, 1.0, 1.6, 1.1, BRD)
    # 手臂往前握韁繩
    tube(s, rk + (2,), [(1.8, 0.6, Z + 11.2), (1.7, 2.0, Z + 10.0), (0.6, 3.1, Z + 9.9)], [0.42, 0.36, 0.3], BR)
    tube(s, rk + (2,), [(-1.8, 0.6, Z + 11.2), (-1.7, 2.0, Z + 10.0), (-0.6, 3.1, Z + 9.9)], [0.42, 0.36, 0.3], BRD)
    # 頭與頭盔
    s.box(rk + (3,), -0.55, 0.05, Z + 12.0, 1.1, 1.1, 1.2, BR)
    helm = [ring(0, 0.6, Z + 12.9, 1.15, 1.15, 8, 0.2), ring(0, 0.6, Z + 13.7, 1.0, 1.0, 8, 0.2), [(0, 0.55, Z + 14.3)] * 8]
    s.loft(rk + (4,), helm, BRD, cap=False)
    s.loft(rk + (4,), [ring(0, 0.6, Z + 12.7, 1.6, 1.6, 8, 0.2), ring(0, 0.6, Z + 12.95, 1.5, 1.5, 8, 0.2)], BRD, cap=True)   # 吹返
    # 前立：金色大弦月（左長右短，略不對稱）
    pts_o, pts_i = [], []
    yy = 1.8
    for i in range(17):
        a = math.pi * i / 16
        reach = 3.4 if i < 8 else 4.6
        sa = math.sin(a)
        ox, oz = math.cos(a) * reach, Z + 13.3 + (1 - sa) * 2.4
        pts_o.append((ox, yy, oz))
        pts_i.append((ox * (1 - 0.14 * sa), yy, oz + 0.75 * sa))
    pts_i.reverse()
    cres = pts_o + pts_i
    cp = [P(s.t(p)) for p in cres]
    s.pts.extend(cp)
    d = 'M' + 'L'.join('%s %s' % (f2(a), f2(b)) for a, b in cp) + 'Z'
    s.items.append(((3, 0, 9),
                    '<path d="%s" fill="%s"/><path d="%s" fill="#fff6c8" opacity="0">%s</path>' % (d, GOLD[1], d, anim('opacity', '0;0;0.8;0', 5, 1))))
    s = W
    # 影子
    s.add2((0, -100), [P(p) for p in [(8.5, -8.5, 0), (15, -6, 0), (15, 11, 0), (8.5, 8.5, 0)]], SHADOW, 0.2)
    # 櫻花樹（右前方，花瓣飄落）
    blob_tree(s, (1, 18), 12, 8, 0, 7, SAKURA, rng)
    pet = ''
    for i in range(6):
        p = P((11 + rng.uniform(-3, 3), 7 + rng.uniform(-3, 3), 6))
        dd = rng.uniform(4, 6)
        pet += ('<path d="M%s %sL%s %sL%s %sZ" fill="#ffc2d6" opacity="0">'
                '<animateTransform attributeName="transform" type="translate" values="0 0;-2 9" dur="%ss" begin="%ss" repeatCount="indefinite"/>%s</path>'
                % (f2(p[0]), f2(p[1]), f2(p[0] + 0.6), f2(p[1] + 0.2), f2(p[0] + 0.2), f2(p[1] + 0.6), f2(dd), f2(rng.uniform(0, dd)), anim('opacity', '0;1;1;0', dd, 0)))
    s.raw((4,), '<g>%s</g>' % pet)
    return s.svg('仙台城跡・伊達政宗騎馬像（2.5D，低多邊形）：仙台城本丸跡的高大花崗岩台座上，立著帶銅綠的青銅騎馬像；馬身朝左前方、抬起左前腳，伊達政宗身穿鎧甲、雙手握韁，頭盔前立是左長右短的金色大弦月（閃光動畫），馬尾輕擺；旁邊一棵櫻花樹，花瓣緩緩飄落（動畫）。依印象畫、可能與實景不符。光源左上，不描邊')
