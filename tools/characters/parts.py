"""Body parts that every character shares: hands, shoes, trousers, eyes, and ways to color cloth."""
from sculpt import *

def only(name): return lambda p: {name: np.ones(len(p), F)}
def sided(name): return lambda p: {name + 'R': np.ones(len(p), F)}

def cloth(c, dark=None, rough=0.86, soft=0.16, edge=0.12, tint=9.0):
    """Hand-painted looking cloth: darker in folds, lighter on edges, slightly uneven."""
    a = rgb(c); b = rgb(dark) if dark is not None else a * V(0.42, 0.4, 0.5)
    def look(p, n, i):
        t = np.clip(0.5 + 0.5 * i['curv'], 0, 1); k = clouds(p * tint) - 0.5
        out = blend(np.broadcast_to(b, (len(p), 3)), np.broadcast_to(a, (len(p), 3)), smooth(0.05, 0.5, t) * smooth(0.0, 0.62, i['ao']))
        out = out * (1 + k * soft)[:, None] * (0.93 + 0.12 * smooth(-0.6, 0.9, n[:, 1]))[:, None]
        return out + (smooth(0.62, 0.95, t) * edge)[:, None] * (0.35 + out), rough - 0.1 * smooth(0.6, 1, t)
    return look

def hand(rig, thick=1.0, big=1.2, fingers=4, long=1.0):
    """A right hand, half closed as if holding something. Fingers bend toward the palm (-x)."""
    def parts(p):
        q = rig.hand(p) / big
        palm = brick(q, (0.002, -0.052, 0.002), (0.0165 * thick, 0.042, 0.037), 0.015)
        palm = smin(palm, egg(q, (-0.008, -0.036, -0.022), (0.015, 0.028, 0.017)), 0.016)
        palm = smin(palm, egg(q, (-0.007, -0.048, 0.026), (0.013, 0.03, 0.013)), 0.014)
        palm = smin(palm, limb(q, (0, 0.03, 0), (0, -0.02, 0), 0.0245 * thick, 0.026 * thick), 0.022)
        gap = 0.0755 / fingers; row = None
        for i in range(fingers):
            z = -0.0378 + gap * (i + 0.5); k = [0.95, 1.08, 1.02, 0.84][i] if fingers == 4 else [1.0, 1.06, 0.92][i]
            r = gap * 0.545 * (0.94 if i == fingers - 1 else 1); a = V(0.002, -0.089 - 0.004 * (i in (1, 2)), z); pts = [a]
            for ang, L in ((32, 0.041), (92, 0.029), (138, 0.021)): pts.append(pts[-1] + V(-np.sin(np.radians(ang)), -np.cos(np.radians(ang)), 0) * L * k * long)
            f = limb(q, pts[0], pts[1], r * 1.04, r); f = smin(f, limb(q, pts[1], pts[2], r, r * 0.95), 0.004); f = smin(f, limb(q, pts[2], pts[3], r * 0.95, r * 0.86), 0.004)
            row = f if row is None else smin(row, f, 0.0016)
        th = limb(q, (-0.006, -0.018, -0.026), (-0.019, -0.047, -0.05), 0.0165 * thick, 0.0135); th = smin(th, limb(q, (-0.019, -0.047, -0.05), (-0.04, -0.076, -0.047), 0.013, 0.0112), 0.005)
        return smin(smin(palm, row, 0.0075), th, 0.011) * big
    return parts

def hand_bones(rig, big=1.2):
    def w(p):
        q = rig.hand(p) / big; c = smooth(-0.078, -0.1, q[:, 1]) * smooth(-0.047, -0.03, q[:, 2] - (q[:, 1] + 0.1) * 0.0 + 0.02 * (q[:, 1] < -0.085)); h = smooth(0.045, 0.0, q[:, 1])
        return dict(curlR=c * h, handR=(1 - c) * h, foreR=1 - h)
    return w

def foot_bones(p):
    k = smooth(0.15, 0.08, p[:, 1]); return dict(footR=k, shinR=1 - k)

def sneaker(X, size=1.2, high=0.15):
    """A chunky high-top. Returns its shape and masks for the panels. The ankle stays in place."""
    def q_(p): return (p - V(X, 0, 0)) / size
    def upper(q):
        up = melt(0.045, egg(q, (0.003, 0.052, -0.118), (0.046, 0.04, 0.066)), egg(q, (0, 0.066, -0.04), (0.041, 0.05, 0.082)), limb(q, (0, 0.06, 0.026), (0, high - 0.03, 0.014), 0.042, 0.043))
        return up
    def masks(q):
        toe = smooth(0.0015, -0.0015, q[:, 2] + 0.122 + 0.55 * (q[:, 1] - 0.05)); heel = smooth(0.0015, -0.0015, 0.03 - q[:, 2] + 0.25 * (q[:, 1] - 0.05)) * smooth(high - 0.028, high - 0.032, q[:, 1])
        slope = 0.55 * (q[:, 1] - 0.085); stay = smooth(0.0145, 0.0125, np.abs(np.abs(q[:, 0]) - 0.026)) * smooth(0.05, 0.048, np.abs(q[:, 2] + 0.058 - slope)) * smooth(0.052, 0.056, q[:, 1])
        collar = smooth(high - 0.03, high - 0.027, q[:, 1]); return toe, heel, stay, collar
    def laces(q):
        out = None
        for k in range(5):
            t = k / 4; y, z = 0.083 + 0.037 * t, -0.098 + 0.056 * t
            for s in (-1, 1):
                d = smin(limb(q, (s * 0.024, y - 0.003, z + 0.004), (0, y + 0.0065, z - 0.001), 0.0046), limb(q, (0, y + 0.0065, z - 0.001), (-s * 0.004, y + 0.0065, z + 0.003), 0.0046), 0.002); out = d if out is None else np.minimum(out, d)
        return out
    def bottom(q):
        plan = melt(0.09, np.hypot(q[:, 0] - 0.005, (q[:, 2] + 0.125) / 1.12) - 0.054, np.hypot(q[:, 0], (q[:, 2] + 0.045) / 1.6) - 0.046, np.hypot(q[:, 0], (q[:, 2] - 0.032) / 1.1) - 0.047)
        lift = 0.014 * smooth(-0.12, -0.2, q[:, 2]); step = 0.0035 * smooth(0.0165, 0.0145, q[:, 1] - lift); a = np.arctan2(q[:, 0], q[:, 2] + 0.05)
        return smax(plan - 0.002 - step, np.abs(q[:, 1] - 0.0185 - lift) - 0.0185, 0.009)
    def f(p):
        q = q_(p); up = upper(q); toe, heel, stay, collar = masks(q)
        up = up - 0.0032 * np.clip(toe + heel + stay, 0, 1) - 0.006 * collar * smooth(high + 0.004, high - 0.01, q[:, 1]); up = smax(up, 0.018 - q[:, 1], 0.004); up = smax(up, q[:, 1] - high - 0.12 * np.clip(q[:, 2], -0.1, 0.05), 0.012)
        up = smin(up, brick(q, (0, high - 0.012, -0.04), (0.026, 0.036, 0.0075), 0.0075, turn(-0.42)), 0.004); return np.minimum(np.minimum(up, laces(q)), bottom(q)) * size
    def fine(p):
        q = q_(p); a = np.arctan2(q[:, 0], q[:, 2] + 0.05); toe = np.abs(q[:, 2] + 0.122 + 0.55 * (q[:, 1] - 0.05)); heel = np.abs(0.03 - q[:, 2] + 0.25 * (q[:, 1] - 0.05)); on = q[:, 1] > 0.04
        tread = -0.0022 * smooth(0.3, 0.42, np.abs(((a * 7) % 1) - 0.5)) * smooth(0.016, 0.013, q[:, 1]); return on * (stitches(p, toe - 0.004, q[:, 0] * size) + stitches(p, heel - 0.004, q[:, 1] * size) + 0.0009 * (clouds(p * 60) - 0.5)) + tread
    def color(main, accent, dark, lace=0xfff7ea, base=0xf7f3ea, grip=None):
        def look(p, n, i):
            q = q_(p); toe, heel, stay, collar = masks(q); c = cloth(main, None, 0.55, 0.05, 0.04)(p, n, i)[0]; ac = cloth(accent, None, 0.5, 0.05, 0.05)(p, n, i)[0]; da = cloth(dark, None, 0.6, 0.05, 0.05)(p, n, i)[0]
            tongue = ((np.abs(q[:, 0]) < 0.0275) & (q[:, 1] > 0.112) & (q[:, 2] < -0.024)) * 1.0; c = blend(c, da, np.clip(stay + collar + tongue, 0, 1)); c = blend(c, ac, np.clip(toe + heel, 0, 1)); L = smooth(0.0014, 0.0006, laces(q)); c = blend(c, paint(p, lace) * (0.6 + 0.4 * i['ao'])[:, None], L)
            foot = smooth(0.0014, 0.0004, bottom(q)); lift = 0.014 * smooth(-0.12, -0.2, q[:, 2]); under = blend(paint(p, base) * (0.72 + 0.28 * i['ao'])[:, None], paint(p, grip or accent), smooth(0.0162, 0.015, q[:, 1] - lift)); return blend(c, under, foot), 0.55 - 0.12 * foot
        return look
    return f, fine, color

def bunch(p, x, y, r, deep, k=62, seed=0.0):
    """Cloth that bunches up around height y of a trouser leg or sleeve."""
    a = np.arctan2(p[:, 0] - np.sign(p[:, 0]) * x, p[:, 2]); w = 2.6 * clouds(p * V(9, 5, 9) + seed) + 0.7 * np.sin(a + seed) + 0.35 * np.sin(a * 2 + 2 * seed)
    s = 0.5 + 0.5 * np.sin((p[:, 1] - y) * k + w * 2.2); return deep * np.exp(-((p[:, 1] - y) / r) ** 2) * (s ** 1.5 - 0.35) * (0.6 + 0.8 * noise(p * V(11, 7, 11) + 3 + seed))

def eye(c, r, iris, white=0xf4efe4, pupil=0.4, wide=0.62, look=(0, 0), slit=False):
    """A glossy eyeball that looks forward, with a shaded iris and a painted highlight."""
    c = V(*c)
    def f(p): return ball(p, c, r)
    def color(p, n, i):
        q = (p - c) / r; ox, oy = q[:, 0] - look[0], q[:, 1] - look[1]; d = np.hypot(ox, oy); front = q[:, 2] < 0
        out = paint(p, white) * (0.8 + 0.2 * smooth(0.9, 0.1, q[:, 1]))[:, None]; ir = rgb(iris)
        ang = np.arctan2(oy, ox); ray = 0.86 + 0.14 * np.sin(ang * 26 + 3 * np.sin(ang * 7))
        ring_ = ir * (0.62 + 0.75 * smooth(0.35, -0.5, oy / wide))[:, None] * ray[:, None]
        t = smooth(wide, wide - 0.05, d) * front; out = blend(out, ring_, t); out = blend(out, ir * 0.16, smooth(wide - 0.13, wide - 0.03, d) * smooth(wide + 0.02, wide - 0.02, d) * front)
        pd = np.hypot(ox * (2.4 if slit else 1), oy * (0.72 if slit else 1)); out = blend(out, V(0.012, 0.01, 0.016), smooth(pupil, pupil - 0.05, pd) * front)
        for hx, hy, hr in ((-0.2, 0.26, 0.15), (0.2, -0.24, 0.07)): out = blend(out, V(1, 1, 1), smooth(hr, hr - 0.06, np.hypot(q[:, 0] - hx, q[:, 1] - hy)) * front)
        return out, 0.06
    return f, color

def stitches(p, d, along, gap=0.0085, wide=0.0011, high=0.0007):
    """Small raised stitches on the line where d is zero."""
    return high * smooth(wide * 1.6, wide * 0.5, np.abs(d)) * smooth(0.25, 0.45, np.abs(((along / gap) % 1) - 0.5) * -2 + 1.15)
def seam(d, deep=0.0014, wide=0.0024): return -deep * np.exp(-(d / wide) ** 2)

def grow(piece, k, center, move=(0, 0, 0), own_bones=False):
    """Makes a finished piece bigger around a point, and moves it. Colors and small detail come along."""
    c, m = V(*center), V(*move); back = lambda p: (p - m - c) / k + c; f, fine, look, bones = piece.f, piece.fine, piece.look, piece.bones
    piece.f = lambda p: f(back(p)) * k
    if fine: piece.fine = lambda p: fine(back(p)) * k
    piece.look = lambda p, n, i: look(back(p), n, {**i, 'fine': i['fine'] / k})
    if own_bones: piece.bones = lambda p: bones(back(p))
    piece.box = tuple(tuple(float(x) for x in (V(*b) - c) * k + c + m) for b in piece.box); return piece
def grown(p, k, center, move=(0, 0, 0)): return tuple(float(x) for x in (V(*p) - V(*center)) * k + V(*center) + V(*move))

def cells(p, seed=0.0):
    """Cracked rock: how far a point is from the nearest crack, and a random number for its stone."""
    i = np.floor(p).astype(np.int32); f = (p - i).astype(F); a = np.full(len(p), 9.0, F); b = a.copy(); who = np.zeros(len(p), F)
    from sculpt import _lat
    s = int(seed)
    for x in (-1, 0, 1):
        for y in (-1, 0, 1):
            for z in (-1, 0, 1):
                j = i + (x, y, z); g = lambda k: _lat[(j[:, 0] + k + s) & 31, (j[:, 1] + 7 * k) & 31, (j[:, 2] + 13 * k) & 31]
                d = np.sqrt((x + g(1) * 0.86 + 0.07 - f[:, 0]) ** 2 + (y + g(2) * 0.86 + 0.07 - f[:, 1]) ** 2 + (z + g(3) * 0.86 + 0.07 - f[:, 2]) ** 2); on = d < a; b = np.where(on, a, np.minimum(b, d)); who = np.where(on, g(4), who); a = np.where(on, d, a)
    return b - a, who
def column(p, a, b, r, slant=0.0):
    """A six-sided basalt column from a to b."""
    a, b = V(*a), V(*b); L = float(length(b - a)); y = (b - a) / L; x = np.cross(y, V(0.2, 0.1, 1.0)); x /= length(x); z = np.cross(x, y); q = p - a; u, t, w = q @ x, q @ y, q @ z
    h = np.maximum(np.maximum(np.abs(u), np.abs(0.5 * u + 0.866 * w)), np.abs(0.5 * u - 0.866 * w)) - r * (1 - 0.12 * np.clip(t / L, 0, 1)); return smax(h, np.maximum(-t, t - L + slant * u), 0.004)

def baggy(rig):
    """Weights for wide trousers: each leg belongs to its own side right up to the middle, so they never pull on each other."""
    def w(p):
        out = rig.weights(p, ('body', 'legs')); k = smooth(0.9, 0.82, p[:, 1]); r = smooth(-0.004, 0.004, p[:, 0])
        for b in ('thigh', 'shin'): both = out[b + 'L'] + out[b + 'R']; out[b + 'R'] = out[b + 'R'] * (1 - k) + both * r * k; out[b + 'L'] = out[b + 'L'] * (1 - k) + both * (1 - r) * k
        return out
    return w
