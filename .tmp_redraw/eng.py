# 2.5D 低多邊形 SVG 小引擎：等角投影、法向量上色、畫家演算法排序、自動縮放到 74x72
import math, random

C30 = math.cos(math.pi / 6)
VIEW = None


def norm(v):
    l = math.sqrt(sum(a * a for a in v)) or 1.0
    return [a / l for a in v]


VIEW = norm((1, 1, 1))


def P(p):
    x, y, z = p
    return ((x - y) * C30, (x + y) * 0.5 - z)


def h2r(c):
    c = c.lstrip('#')
    return [int(c[i:i + 2], 16) for i in (0, 2, 4)]


def r2h(c):
    return '#' + ''.join('%02x' % max(0, min(255, int(round(v)))) for v in c)


def mix(a, b, t):
    A, B = h2r(a), h2r(b)
    return r2h([A[i] + (B[i] - A[i]) * t for i in range(3)])


def mixpal(pal, other, t):
    return tuple(mix(c, other, t) for c in pal)


def bright(c, k):
    return r2h([v * k for v in h2r(c)])


def newell(pts):
    nx = ny = nz = 0.0
    n = len(pts)
    for i in range(n):
        x1, y1, z1 = pts[i]
        x2, y2, z2 = pts[(i + 1) % n]
        nx += (y1 - y2) * (z1 + z2)
        ny += (z1 - z2) * (x1 + x2)
        nz += (x1 - x2) * (y1 + y2)
    return norm((nx, ny, nz))


def cen(pts):
    n = len(pts)
    return [sum(p[i] for p in pts) / n for i in range(len(pts[0]))]


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def shade(n, pal):
    if isinstance(pal, str):
        return pal
    L, M, D = [h2r(c) for c in pal]
    t = max(n[2], 0) ** 2
    f = max(n[1], 0) ** 2
    s = max(n[0], 0) ** 2
    w = t + f + s
    if w < 1e-9:
        return pal[1]
    return r2h([(L[i] * t + M[i] * f + D[i] * s) / w for i in range(3)])


def f2(v):
    s = '%.2f' % v
    s = s.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


class Scene:
    def __init__(s, seed=1, pts=None, rng=None, sep=False):
        s.sep = sep
        s.items = []
        s.pts = pts if pts is not None else []
        s.rng = rng or random.Random(seed)

    def sub(s):
        return Scene(pts=s.pts, rng=s.rng, sep=s.sep)

    # 2D 多邊形（已投影座標）
    def path(s, pts2, fill, op=None, extra='', exp=0.13, track=True):
        n = len(pts2)
        cx = sum(p[0] for p in pts2) / n
        cy = sum(p[1] for p in pts2) / n
        out = []
        for x, y in pts2:
            dx, dy = x - cx, y - cy
            l = math.hypot(dx, dy) or 1
            out.append((x + dx / l * exp, y + dy / l * exp))
        if track:
            s.pts.extend(out)
        d = 'M' + 'L'.join(f2(x) + ' ' + f2(y) for x, y in out) + 'Z'
        o = '' if op is None else ' opacity="%s"' % f2(op)
        fa = '' if fill is None else ' fill="%s"' % fill
        return '<path d="%s"%s%s%s/>' % (d, fa, o, extra)

    def add2(s, key, pts2, fill, op=None, extra='', exp=0.13):
        s.items.append((tuple(key), s.path(pts2, fill, op, extra, exp)))

    def raw(s, key, svg, pts2=()):
        s.pts.extend(pts2)
        s.items.append((tuple(key), svg))

    # 3D 面：mat 可為三階色票、單色字串，或 callable(n, c) -> 色票
    def face(s, key, pts3, mat, cull=True, out=None, op=None, extra='', exp=0.13,
             dmode='xyz', jit=0.0, nofill=False):
        n = newell(pts3)
        c = cen(pts3)
        if out is not None:
            if dot(n, [c[i] - out[i] for i in range(3)]) < 0:
                n = [-v for v in n]
        else:
            if dot(n, VIEW) < 0:
                n = [-v for v in n]
        if cull and dot(n, VIEW) <= 0.02:
            return None
        pal = mat(n, c) if callable(mat) else mat
        col = shade(n, pal)
        if jit:
            col = bright(col, 1 + s.rng.uniform(-jit, jit))
        d = c[0] + c[1] + (c[2] if dmode == 'xyz' else 0)
        s.items.append((tuple(key) + ((0, d) if s.sep else (d,)), s.path([P(p) for p in pts3], None if nofill else col, op, extra, exp)))
        return col

    def box(s, key, x, y, z, dx, dy, dz, mat, jit=0.0, top=True):
        x1, y1, z1 = x + dx, y + dy, z + dz
        o = (x + dx / 2, y + dy / 2, z + dz / 2)
        F = [
            [(x, y, z1), (x1, y, z1), (x1, y1, z1), (x, y1, z1)] if top else None,
            [(x, y1, z), (x1, y1, z), (x1, y1, z1), (x, y1, z1)],
            [(x1, y, z), (x1, y1, z), (x1, y1, z1), (x1, y, z1)],
        ]
        for f in F:
            if f:
                s.face(key, f, mat, out=o, jit=jit)

    def loft(s, key, rings, mat, cap=True, jit=0.0, tri=True, capmat=None, axis=None):
        nr = len(rings)
        for k in range(nr - 1):
            A, B = rings[k], rings[k + 1]
            n = len(A)
            ca, cb = cen(A), cen(B)
            o = [(ca[i] + cb[i]) / 2 for i in range(3)]
            for i in range(n):
                j = (i + 1) % n
                q = [A[i], A[j], B[j], B[i]]
                if tri:
                    t1 = [A[i], A[j], B[j]]
                    t2 = [A[i], B[j], B[i]]
                    for t in (t1, t2):
                        if _area(t) > 1e-6:
                            s.face(key, t, mat, out=o, jit=jit)
                else:
                    q2 = [p for idx, p in enumerate(q) if p != q[idx - 1]]
                    if len(q2) >= 3:
                        s.face(key, q2, mat, out=o, jit=jit)
        if cap:
            T = rings[-1]
            if _area(T[:3]) > 1e-6 or len(T) > 3:
                ct = cen(T)
                s.face(key, T, capmat or mat, out=(ct[0], ct[1], ct[2] - 1), jit=jit)

    def group(s, key, sub, anim='', attrs=''):
        sub.items.sort(key=lambda t: t[0])
        inner = ''.join(t[1] for t in sub.items)
        s.items.append((tuple(key), '<g%s>%s%s</g>' % (attrs, inner, anim)))

    def svg(s, comment, pad=None):
        xs = [p[0] for p in s.pts]
        ys = [p[1] for p in s.pts]
        x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
        sc = min(74 / (x1 - x0), 72 / (y1 - y0))
        tx = 40 - (x0 + x1) / 2 * sc
        ty = 77 - y1 * sc
        s.items.sort(key=lambda t: t[0])
        body = '\n    '.join(t[1] for t in s.items)
        return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">\n'
                '  <!-- %s -->\n  <g transform="translate(%s %s) scale(%s)">\n    %s\n  </g>\n</svg>\n'
                % (comment, f2(tx), f2(ty), '%.3f' % sc, body))


def _area(t):
    a, b, c = t[0], t[1], t[2]
    u = [b[i] - a[i] for i in range(3)]
    v = [c[i] - a[i] for i in range(3)]
    cr = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
    return math.sqrt(dot(cr, cr))


def ring(cx, cy, z, rx, ry, n, rot=0.0, jit=None, rng=None):
    out = []
    for i in range(n):
        a = rot + 2 * math.pi * i / n
        k = 1.0
        if jit:
            k = jit[i] if isinstance(jit, list) else 1 + rng.uniform(-jit, jit)
        out.append((cx + math.cos(a) * rx * k, cy + math.sin(a) * ry * k, z))
    return out


def anim_tr(values, dur, begin=0.0):
    n = len(values.split(';')) - 1
    ks = ';'.join(['.45 0 .55 1'] * n)
    return ('<animateTransform attributeName="transform" type="translate" additive="sum" values="%s" '
            'dur="%ss" begin="%ss" repeatCount="indefinite" calcMode="spline" keySplines="%s"/>'
            % (values, f2(dur), f2(begin), ks))


def anim(attr, values, dur, begin=0.0):
    return ('<animate attributeName="%s" values="%s" dur="%ss" begin="%ss" repeatCount="indefinite"/>'
            % (attr, values, f2(dur), f2(begin)))


# 常用色票（亮／中／暗）
PINE = ('#5fa150', '#3f7d3d', '#2a5a2e')
TRUNK = ('#8a6a4a', '#6e5238', '#4f3a28')
SHADOW = '#000'


def pine(s, key, x, y, z, h, rng, pal=PINE, tiers=2):
    s.box(key, x - h * 0.05, y - h * 0.05, z, h * 0.1, h * 0.1, h * 0.3, TRUNK)
    r = h * 0.32
    zz = z + h * 0.2
    for t in range(tiers):
        th = h * (0.55 if tiers == 2 else 0.45)
        rr = r * (1 - t * 0.28)
        rot = rng.uniform(0, 1)
        base = ring(x, y, zz, rr, rr, 5, rot)
        tip = [(x, y, zz + th)] * 5
        s.loft(key, [base, tip], pal, cap=False)
        zz += th * 0.5


def blob_tree(s, key, x, y, z, h, pal, rng, trunk=True):
    """低多邊形闊葉樹：樹幹＋切面球樹冠"""
    if trunk:
        s.box(key, x - h * 0.06, y - h * 0.06, z, h * 0.12, h * 0.12, h * 0.45, TRUNK)
    r = h * 0.36
    cz = z + h * 0.62
    rot = rng.uniform(0, 1)
    rings = [ring(x, y, cz - r * 0.75, r * 0.55, r * 0.55, 6, rot, 0.15, rng),
             ring(x, y, cz, r, r, 6, rot + 0.5, 0.15, rng),
             ring(x, y, cz + r * 0.6, r * 0.6, r * 0.6, 6, rot, 0.15, rng),
             [(x, y, cz + r * 0.95)] * 6]
    s.loft(key, rings, pal, cap=False)


def cloud(s, key, cx, cy, w, rng, top='#ffffff', bot='#dde8f0', op=None):
    """2D 低多邊形雲（螢幕座標）"""
    out = []
    n = rng.randint(3, 4)
    for i in range(n):
        bx = cx + (i - (n - 1) / 2) * w * 0.28 + rng.uniform(-0.05, 0.05) * w
        r = w * rng.uniform(0.18, 0.26) * (1.25 if i in (1, 2) else 1)
        pts = []
        for k in range(7):
            a = math.pi + math.pi * k / 6
            pts.append((bx + math.cos(a) * r, cy + math.sin(a) * r * 0.8))
        out.append(pts)
    body = [(cx - w * 0.5, cy), (cx + w * 0.5, cy), (cx + w * 0.44, cy + w * 0.08), (cx - w * 0.44, cy + w * 0.08)]
    for p in out:
        s.add2(key, p, top, op)
    s.add2(key, body, bot, op)


class Tf:
    """以任意點轉換函式包住 Scene：先轉座標再上色、排序"""
    def __init__(s, sc, fn):
        s.sc, s.fn = sc, fn
        s.pts, s.rng, s.items = sc.pts, sc.rng, sc.items

    def t(s, p):
        return s.fn(p)

    def face(s, key, pts, mat, out=None, **kw):
        return s.sc.face(key, [s.fn(p) for p in pts], mat, out=s.fn(out) if out else None, **kw)

    def loft(s, key, rings, mat, cap=True, **kw):
        s.sc.loft(key, [[s.fn(p) for p in r] for r in rings], mat, cap=cap, **kw)

    def box(s, key, x, y, z, dx, dy, dz, mat, **kw):
        a = [(x, y, z), (x + dx, y, z), (x + dx, y + dy, z), (x, y + dy, z)]
        b = [(p[0], p[1], z + dz) for p in a]
        s.loft(key, [a, b], mat, cap=True, tri=False)

    def add2(s, *a, **kw):
        s.sc.add2(*a, **kw)

    def sub(s):
        return Tf(s.sc.sub(), s.fn)

    def group(s, key, sub, anim='', attrs=''):
        s.sc.group(key, sub.sc if isinstance(sub, Tf) else sub, anim, attrs)
