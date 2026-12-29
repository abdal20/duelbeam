"""Bamboo: a heavyweight panda in a worn green hoodie. Snacks on his ammunition."""
from parts import *

rig = Rig(shoulder=0.262, high=0.255, hip=0.118, neck=0.35, arm=0.272, fore=0.262, spread=42, knuckle=0.129, pit=0.2, eye=(0.072, 1.705, -0.158), ear=(0.128, 1.815, 0.0), jaw=(0, 1.6, 0), back=(0, 1.4, 0.2), sway='')
WHITE, BLACK = 0xf3ede0, 0x1d1b22
BIG = 1.36

def tufts(p, scale=1.0):
    """Fur carved into soft locks that hang down, like a clay sculpture."""
    a = np.arctan2(p[:, 0], -p[:, 2] + 0.02); u = a * 7.5 * scale + 1.4 * noise(p * 13); v = p[:, 1] * 21 * scale + 0.9 * np.sin(u * 2.1) + 1.1 * np.sin(u * 0.9 + 2)
    fu, fv = u % 1 - 0.5, v % 1; point = smooth(0.0, 0.75, fv) * (1 - smooth(0.12, 0.5, np.abs(fu) / (0.35 + 0.65 * fv))); return point

SMIRK = lambda x: 1.612 + 7.5 * x * x * (0.4 + 0.6 * (x > 0)) + 0.16 * x
def head(p):
    q = fold(p)
    d = melt(0.06, egg(p, (0, 1.70, 0.0), (0.186, 0.158, 0.158)), egg(q, (0.105, 1.648, -0.045), (0.088, 0.075, 0.09)))
    d = smin(d, egg(p, (0, 1.79, 0.0), (0.135, 0.085, 0.125)), 0.05); d = smin(d, limb(p, (0, 1.6, 0.02), (0, 1.44, 0.02), 0.115, 0.13), 0.06)
    for x, y, z, r in ((0.163, 1.662, -0.02, 0.03), (0.15, 1.618, -0.03, 0.03), (0.172, 1.708, 0.005, 0.026), (0.155, 1.635, 0.05, 0.03), (0.165, 1.69, 0.05, 0.028)):
        d = smin(d, limb(q, (x, y, z), (x + 0.046, y - 0.036, z + 0.014), r, 0.002), 0.02)
    for x, z, h in ((-0.022, -0.075, 0.035), (0.012, -0.085, 0.045), (0.04, -0.07, 0.03)): d = smin(d, limb(p, (x, 1.845, z), (x + 0.015, 1.86 + h, z - 0.03), 0.022, 0.002), 0.024)
    muzzle = egg(p, (0, 1.635, -0.148), (0.068, 0.045, 0.05)); d = smin(d, muzzle, 0.035); d = smin(d, egg(q, (0.03, 1.628, -0.178), (0.034, 0.028, 0.026)), 0.014); d = smin(d, egg(p, (0.0, 1.592, -0.15), (0.045, 0.024, 0.032)), 0.022)
    d = smin(d, egg(q, (0.078, 1.700, -0.128), (0.048, 0.055, 0.028), turn(0, -0.3, 0.45)), 0.022); d = smax(d, -ball(q, (0.071, 1.706, -0.168), 0.0325), 0.012)
    brow = smin(limb(q, (0.028, 1.744, -0.166), (0.078, 1.768, -0.152), 0.015, 0.018), limb(q, (0.078, 1.768, -0.152), (0.118, 1.757, -0.123), 0.018, 0.008), 0.01); d = smin(d, brow, 0.016)
    x = p[:, 0]; y = p[:, 1] - SMIRK(x); line = np.exp(-(y / 0.0042) ** 2) * smooth(0.066, 0.058, np.abs(x - 0.004)) * smooth(-0.13, -0.15, p[:, 2]); line = np.maximum(line, np.exp(-(x / 0.0036) ** 2) * smooth(1.607, 1.614, p[:, 1]) * smooth(1.652, 1.645, p[:, 1]) * smooth(-0.15, -0.17, p[:, 2])); return d + 0.009 * line
def head_fine(p):
    s = tufts(p, 1.15); far = smooth(-0.19, -0.11, p[:, 2] + 0.3 * np.abs(p[:, 0])); return 0.0065 * (s - 0.3) * far + 0.0014 * (noise(p * V(260, 60, 260)) - 0.5) + 0.0022 * (clouds(p * V(80, 34, 80)) - 0.5)
def head_look(p, n, i):
    q = fold(p); jag = (noise(p * V(95, 40, 95)) - 0.5) * 0.02 + (clouds(p * 30) - 0.5) * 0.02
    e = local(q, (0.082, 1.692, -0.13), turn(0, 0, 0.5)); patch = smooth(0.005, -0.005, (np.hypot(e[:, 0] / 0.047, e[:, 1] / 0.07) - 1) * 0.05 + jag * 0.5) * smooth(-0.04, -0.07, p[:, 2]); low = smooth(1.545, 1.525, p[:, 1] + jag)
    tip = smooth(0.35, 0.85, i['fine'] / 0.0065 + 0.3); w = blend(paint(p, 0xb9aea6), paint(p, WHITE), np.clip(0.42 + 0.5 * tip + 0.2 * smooth(-0.3, 0.3, i['curv']), 0, 1)); w = w * (0.94 + 0.08 * clouds(p * 8))[:, None]
    warm = smooth(0.07, 0.0, length(p - V(0, 1.625, -0.19)) - 0.03); w = blend(w, w * V(1.0, 0.93, 0.84), warm * 0.8); b = blend(paint(p, BLACK), paint(p, 0x4b4552), 0.35 * tip + 0.3 * smooth(0.2, 0.7, i['curv']))
    brow = smooth(0.004, 0.0, np.minimum(limb(q, (0.028, 1.744, -0.166), (0.078, 1.768, -0.152), 0.015, 0.018), limb(q, (0.078, 1.768, -0.152), (0.118, 1.757, -0.123), 0.018, 0.008)) - 0.0035); w = blend(w, b, np.clip(patch + low + brow, 0, 1))
    mouth = smooth(0.0065, 0.0025, np.abs(p[:, 1] - SMIRK(p[:, 0]))) * smooth(0.066, 0.06, np.abs(p[:, 0] - 0.004)) * smooth(-0.14, -0.155, p[:, 2]); w = blend(w, paint(p, 0x3a1f22), mouth * 0.85); return w * (0.72 + 0.28 * smooth(-0.8, 0.0, i['curv']))[:, None], 0.88
def nose(p):
    d = smin(egg(p, (0, 1.664, -0.2), (0.0265, 0.0155, 0.015)), egg(p, (0, 1.652, -0.198), (0.0125, 0.013, 0.012)), 0.01); q = fold(p); return smax(d, -egg(q, (0.012, 1.6575, -0.2145), (0.0055, 0.0035, 0.006)), 0.003)
def nose_look(p, n, i): return blend(paint(p, 0x17131a), paint(p, 0x5d4a55), smooth(0.4, 0.95, n[:, 1]) * 0.7), 0.22
def ear(p):
    c = V(0.137, 1.852, 0.008); R = turn(0.12, 0.25, -0.62); q = local(p, c, R); d = egg(q, (0, 0, 0), (0.063, 0.062, 0.03)); d = smax(d, -egg(q, (0, 0.002, -0.029), (0.04, 0.04, 0.022)), 0.012); d = smin(d, limb(p, c, (0.105, 1.8, 0.0), 0.03, 0.036), 0.02)
    a = np.arctan2(q[:, 1], q[:, 0]); d = d - 0.006 * np.abs(np.sin(a * 6.5 + q[:, 2] * 20)) * smooth(0.035, 0.06, np.hypot(q[:, 0], q[:, 1]))
    return smin(d, limb(q, (-0.01, -0.03, -0.012), (0.004, 0.022, -0.032), 0.013, 0.002), 0.016)
def ear_look(p, n, i): return blend(paint(p, BLACK), paint(p, 0x54495a), smooth(0.25, 0.8, i['curv'] + 0.5 * noise(p * V(220, 60, 220))) * 0.6) * (0.55 + 0.45 * i['ao'])[:, None], 0.9
def ear_fine(p): return 0.0018 * (noise(p * V(230, 60, 230)) - 0.5)
def sprig(p):
    d = rope(p, [(0.042, 1.618, -0.186), (0.085, 1.60, -0.232), (0.135, 1.6, -0.272)], [0.0075, 0.007, 0.005], 10); d = np.minimum(d, ball(p, (0.083, 1.601, -0.23), 0.0095))
    for a, b, w in (((0.13, 1.6, -0.268), (0.185, 1.655, -0.3), 0.016), ((0.135, 1.6, -0.272), (0.205, 1.592, -0.318), 0.018), ((0.09, 1.602, -0.236), (0.112, 1.655, -0.262), 0.013)):
        a, b = V(*a), V(*b); ax = (b - a) / length(b - a); t = (p - a) @ ax / length(b - a); up = V(0.3, 0.2, 0.9); nn = np.cross(ax, up); nn /= length(nn); s2 = np.cross(nn, ax); r = p - a; u, v = r @ s2, r @ nn - 0.012 * np.sin(np.clip(t, 0, 1) * 3.1)
        leaf = smax(np.abs(u) - w * np.sin(np.clip(t, 0.02, 0.98) * np.pi) ** 0.8, np.maximum(np.abs(v) - 0.0022, np.maximum(-t, t - 1) * length(b - a)), 0.003); d = np.minimum(d, leaf)
    return d
def sprig_look(p, n, i): return blend(paint(p, 0x5f9f38), paint(p, 0x9fd45a), smooth(1.6, 1.65, p[:, 1])) * (0.8 + 0.2 * noise(p * 160))[:, None], 0.45

# ---------------------------------------------------------------- hoodie
def trunk(p):
    q = fold(p); d = melt(0.1, egg(p, (0, 1.17, -0.016), (0.218, 0.2, 0.192)), egg(p, (0, 1.335, 0.0), (0.222, 0.15, 0.158)), egg(p, (0, 1.05, 0), (0.198, 0.11, 0.168))); return smin(d, limb(q, (0.05, 1.42, 0.02), (0.24, 1.392, 0.01), 0.085, 0.09), 0.06)
def sleeve(p):
    a = lambda t, x=0, z=0: rig.sh + rig.dir * t + turn(rz=rig.spread) @ V(x, 0, z)
    d = melt(0.04, limb(p, a(-0.02, 0.006), a(0.14, 0.004), 0.103, 0.099), limb(p, a(0.14, 0.004), a(0.3), 0.099, 0.088), limb(p, a(0.3), a(0.455, 0.002), 0.088, 0.077)); return d
def sleeve_folds(p):
    f = (p - rig.sh) @ turn(rz=rig.spread); t = -f[:, 1]; a = np.arctan2(f[:, 0], f[:, 2]); w = 2.4 * clouds(p * 8) + 0.9 * np.sin(a + 0.6)
    s = (0.5 + 0.5 * np.sin(t * 62 + w * 2.2)) ** 1.5; amt = 0.011 * np.exp(-((t - 0.275) / 0.075) ** 2) + 0.019 * np.exp(-((t - 0.44) / 0.055) ** 2) + 0.007 * np.exp(-((t - 0.09) / 0.05) ** 2); return amt * (s - 0.35) * (0.55 + 0.9 * noise(p * 10 + 9))
def arm(p):
    f = (p - rig.sh) @ turn(rz=rig.spread); t = -f[:, 1]; d = sleeve(p) - sleeve_folds(p) - 0.006 * (clouds(p * 13) - 0.5); d = smax(d, t - 0.478, 0.02)
    cuff = smax(np.abs(np.hypot(f[:, 0], f[:, 2]) - 0.053) - 0.0135, np.abs(t - 0.502) - 0.03, 0.012); return smin(d, cuff, 0.007)
def rib(a, t, k): return 0.0017 * np.sin(a * k)
def arm_fine(p):
    f = (p - rig.sh) @ turn(rz=rig.spread); t = -f[:, 1]; a = np.arctan2(f[:, 0], f[:, 2]); return rib(a, t, 30) * smooth(0.477, 0.482, t) + 0.0026 * (clouds(p * 42) - 0.5) + seam(t - 0.478, 0.002, 0.003) + seam(np.abs(t - 0.012 - 0.03 * np.cos(a)), 0.0016, 0.003) + stitches(p, np.abs(t - 0.018 - 0.03 * np.cos(a)), a * 0.1)
def hood(p):
    q = p - V(0, 1.492, 0.03); roll = ring(q, (0, 0, 0), 0.15, 0.047, turn(-0.3)); roll = roll - 0.007 * (clouds(p * V(12, 12, 12) + 2) - 0.5) * 2
    bag = egg(p, (0, 1.405, 0.165), (0.128, 0.118, 0.066), turn(0.25)); bag = smax(bag, -egg(p, (0, 1.505, 0.125), (0.09, 0.09, 0.058)), 0.03); return smin(roll, bag, 0.045)
def body(p):
    q = fold(p); fold_ = 0.0095 * (0.5 + 0.5 * np.sin(p[:, 1] * 66 + 4.2 * clouds(p * V(7, 4, 7)) + 1.2 * np.sin(np.arctan2(p[:, 0], p[:, 2]) * 2))) ** 1.6 * np.exp(-((p[:, 1] - 1.055) / 0.055) ** 2)
    pull = 0.008 * np.abs(np.sin((q[:, 0] * 0.75 + p[:, 1]) * 46)) * smooth(0.12, 0.19, q[:, 0]) * smooth(0.1, 0.03, np.abs(p[:, 1] - 1.27)); d = trunk(p) - fold_ - pull - 0.006 * (clouds(p * 11) - 0.5)
    pocket = smax(smax(np.abs(p[:, 0]) - 0.128 + 0.5 * np.clip(p[:, 1] - 1.115, 0, 1), np.abs(p[:, 1] - 1.115) - 0.068, 0.02), p[:, 2] + 0.03, 0.01); d = d - 0.0115 * smooth(0.004, -0.004, pocket) - 0.008 * smooth(0.0, -0.05, pocket)
    d = smax(d, 0.978 - p[:, 1], 0.014); hem = smax(np.abs(trunk(p * V(1, 0, 1) + V(0, 1.02, 0)) + 0.0) - 0.013, np.abs(p[:, 1] - 0.972) - 0.03, 0.013); d = smin(d, hem, 0.007); d = smin(d, hood(p), 0.016)
    for s in (-1, 1): d = smin(d, limb(p, (s * 0.044, 1.405, -0.148), (s * 0.045, 1.404, -0.158), 0.0085, 0.006), 0.003)
    return d
def body_fine(p):
    q = fold(p); a = np.arctan2(p[:, 0], p[:, 2]); pocket = smax(smax(np.abs(p[:, 0]) - 0.128 + 0.5 * np.clip(p[:, 1] - 1.115, 0, 1), np.abs(p[:, 1] - 1.115) - 0.068, 0.02), p[:, 2] + 0.03, 0.01)
    return rib(a, 0, 78) * smooth(1.003, 0.998, p[:, 1]) + 0.0026 * (clouds(p * 42) - 0.5) + stitches(p, pocket + 0.009, p[:, 0] + p[:, 1]) + seam(p[:, 1] - 1.002, 0.002, 0.003) + stitches(p, p[:, 1] - 1.009, a * 0.2)
GREEN = cloth(0x3f8a56, 0x123324, 0.93, 0.14, 0.07); INNER = cloth(0xe8c65a, 0x6d4d12, 0.9, 0.1, 0.05); RIBS = cloth(0x2f6b43, 0x0d281b, 0.93)
def body_look(p, n, i):
    c, r = GREEN(p, n, i); c = blend(c, RIBS(p, n, i)[0], smooth(1.003, 1.0, p[:, 1])); c = blend(c, INNER(p, n, i)[0], np.clip(smooth(0.006, 0.0, egg(p, (0, 1.505, 0.125), (0.094, 0.094, 0.062))) * (p[:, 1] > 1.41) + smooth(0.142, 0.132, np.hypot(p[:, 0], p[:, 2] - 0.03 + 0.3 * (p[:, 1] - 1.49))) * (p[:, 1] > 1.45), 0, 1))
    hole = smooth(0.0105, 0.0095, np.hypot(np.abs(p[:, 0]) - 0.045, p[:, 1] - 1.404)) * (p[:, 2] < 0); c = blend(c, paint(p, 0xd9dde2), hole)
    return c, np.where(hole > 0.5, 0.3, r), hole
def arm_look(p, n, i):
    f = (p - rig.sh) @ turn(rz=rig.spread); t = -f[:, 1]; c, r = GREEN(p, n, i); band = np.maximum(smooth(0.0125, 0.011, np.abs(t - 0.155)), smooth(0.0052, 0.004, np.abs(t - 0.183))); c = blend(c, INNER(p, n, i)[0], band); return blend(c, RIBS(p, n, i)[0], smooth(0.476, 0.479, t)), r
def cords(p):
    out = None
    for s, y in ((-1, 1.268), (1, 1.29)):
        pts = [(s * 0.045, 1.404, -0.158), (s * 0.05, 1.375, -0.178), (s * 0.053, 1.33, -0.19), (s * 0.05, y, -0.205)]; d = rope(p, pts, 0.0056, 12); d = np.minimum(d, limb(p, pts[-1], (s * 0.05, y - 0.028, -0.208), 0.0078, 0.0078)); out = d if out is None else np.minimum(out, d)
    return out
def cords_look(p, n, i):
    t = np.where(p[:, 0] < 0, 1.264, 1.286); tip = smooth(0.001, -0.001, p[:, 1] - t); return blend(paint(p, 0xf0d376) * (0.75 + 0.25 * np.sin(p[:, 1] * 900 + p[:, 0] * 500))[:, None], paint(p, 0xd9dde2), tip), 0.7 - 0.45 * tip, tip
# ---------------------------------------------------------------- straps and the bamboo on his back
def front(x, y, out=0.0):
    """The point on his belly in front of (x, y)."""
    z = np.linspace(-0.3, 0, 400, dtype=F); d = trunk(np.stack([0 * z + x, 0 * z + y, z], -1)); return (x, y, float(z[np.argmax(d < 0)]) - out)
STRAP = lambda p: 0.782 * p[:, 0] + 0.623 * p[:, 1] - 0.8
PADS = [front(0.09, 1.171, 0.012), front(0.03, 1.2465, 0.012)]; BUCKLE = front(-0.045, 1.3406, 0.017)
def rigging(p):
    d = smax(np.abs(trunk(p) - 0.0135) - 0.0072, np.abs(STRAP(p)) - 0.0215, 0.005); d = smax(d, 0.995 - p[:, 1], 0.004)
    for c in PADS:
        R = turn(0.05, -c[0] * 3.2, 0.672); d = np.minimum(d, brick(p, c, (0.031, 0.03, 0.021), 0.01, R)); d = np.minimum(d, brick(p, V(*c) + R @ V(0, 0.017, -0.003), (0.034, 0.014, 0.022), 0.006, R))
    return np.minimum(d, brick(p, BUCKLE, (0.031, 0.024, 0.007), 0.005, turn(0.2, 0.1, 0.672)))
def rigging_look(p, n, i):
    c, r = cloth(0x4a3a2c, 0x17100b, 0.6, 0.12, 0.12)(p, n, i); b = (brick(p, BUCKLE, (0.032, 0.025, 0.008), 0.005, turn(0.2, 0.1, 0.672)) < 0.001) & (brick(p, BUCKLE, (0.019, 0.013, 0.02), 0.002, turn(0.2, 0.1, 0.672)) > 0); c = blend(c, paint(p, 0xe0b04a) * (0.6 + 0.4 * i['ao'])[:, None], b * 1.0)
    for k in PADS: c = blend(c, paint(p, 0xe0b04a), smooth(0.0065, 0.0055, length(p - V(*k) - V(0.0, 0.004, -0.024))))
    return c, np.where(b, 0.3, 0.6), b * 1.0
def stalks(p):
    out = None
    for (x, z, r, top) in ((-0.052, 0.222, 0.031, 1.60), (0.012, 0.236, 0.034, 1.68), (0.07, 0.216, 0.028, 1.55)):
        a, b = V(x + 0.06, 1.0, z - 0.012), V(x - 0.075, top, z + 0.012); ax = (b - a) / length(b - a); t = (p - a) @ ax; rad = length(p - a - t[:, None] * ax); node = np.abs((t + 0.02) % 0.115 - 0.0575); rr = r + 0.0045 * np.exp(-((node - 0.0) / 0.006) ** 2) - 0.0025 * np.exp(-((node - 0.012) / 0.006) ** 2)
        d = smax(rad - rr, np.maximum(-t, t - length(b - a)), 0.006); d = smax(d, -limb(p, b - ax * 0.03, b + ax * 0.05, r * 0.68), 0.004); out = d if out is None else np.minimum(out, d)
    for y in (1.1, 1.37): out = np.minimum(out, smax(np.abs(brick(p, (0.0 - (y - 1.2) * 0.24, y, 0.213), (0.103, 0.019, 0.05), 0.019, turn(0, 0, 0.22)) ), 0 * p[:, 0] - 1, 0.001) - 0.0035)
    return out
def stalks_look(p, n, i):
    y = p[:, 1]; band = np.minimum(np.abs(y - 1.1 - 0.22 * p[:, 0]), np.abs(y - 1.37 - 0.22 * (p[:, 0] + 0.04))) < 0.024; c = blend(paint(p, 0x8dbb45), paint(p, 0xc9c25f), smooth(0.35, 0.75, noise(p * V(18, 6, 18)))) * (0.6 + 0.4 * smooth(-0.6, 0.2, i['curv']))[:, None]; c = blend(c, paint(p, 0xf0e3b0), smooth(0.65, 0.9, (n * V(-0.2, 0.97, 0.04)).sum(-1))); return blend(c, cloth(0x4a3a2c, 0x17100b)(p, n, i)[0], band * 1.0), np.where(band, 0.65, 0.38)

# ---------------------------------------------------------------- trousers, boots, paws, eyes
X = rig.hip
def pants(p):
    q = fold(p); d = melt(0.05, egg(p, (0, 0.95, 0.0), (0.2, 0.11, 0.168)), limb(q, (X, 0.88, 0.0), (X + 0.012, 0.7, 0.002), 0.113, 0.106)); d = smin(d, limb(q, (X + 0.012, 0.7, 0.002), (X + 0.01, 0.46, -0.004), 0.106, 0.096), 0.03); d = smin(d, limb(q, (X + 0.01, 0.46, -0.004), (X + 0.004, 0.27, 0.006), 0.096, 0.092), 0.03)
    d = d - bunch(p, X, 0.47, 0.075, 0.013, 58, 1.0) - bunch(p, X, 0.29, 0.06, 0.024, 70, 3.0) - bunch(p, X, 0.83, 0.06, 0.01, 52, 6.0); pad = smax(np.hypot((q[:, 0] - X - 0.006) / 0.062, (p[:, 1] - 0.505) / 0.082) * 0.07 - 0.07, p[:, 2] + 0.02, 0.01); d = d - 0.011 * smooth(0.003, -0.003, pad); return smax(d, 0.225 - p[:, 1], 0.03)
def pants_fine(p):
    q = fold(p); pad = np.abs(np.hypot((q[:, 0] - X - 0.006) / 0.062, (p[:, 1] - 0.505) / 0.082) * 0.07 - 0.063) + 9 * (p[:, 2] > -0.02); side = np.abs(p[:, 2] - 0.0) + 9 * (np.abs(q[:, 0] - X) < 0.05); return seam(side) + stitches(p, side - 0.005, p[:, 1]) + stitches(p, pad, np.arctan2(q[:, 0] - X, p[:, 1] - 0.505) * 0.07) + 0.0022 * (clouds(p * V(44, 24, 44)) - 0.5)
def pants_look(p, n, i):
    q = fold(p); c, r = cloth(0x3a3f4c, 0x11131a, 0.88, 0.16, 0.1)(p, n, i); pad = smooth(0.003, 0.0, smax(np.hypot((q[:, 0] - X - 0.006) / 0.062, (p[:, 1] - 0.505) / 0.082) * 0.07 - 0.07, p[:, 2] + 0.02, 0.01)); return blend(c, cloth(0x6b5a45, 0x241a11)(p, n, i)[0], pad), r
boot, boot_fine, boot_paint = sneaker(X, 1.4, 0.185)
boot_look = boot_paint(0xa9713c, 0x6e4424, 0x3b2a1e, 0xe8c65a, 0x3a332d, 0x17140f)
def paw(p):
    d = hand(rig, 1.35, BIG, 4, 0.92)(p); return d
def paw_fine(p): return 0.002 * (noise(p * V(220, 70, 220)) - 0.5) + 0.0025 * (clouds(p * 60) - 0.5)
def paw_look(p, n, i):
    k = (i['n'] @ turn(rz=rig.spread)); q = rig.hand(p) / BIG; pad = smooth(0.55, 0.75, -k[:, 0]) * smooth(-0.02, -0.03, q[:, 1]); c = blend(paint(p, BLACK), paint(p, 0x4b4552), 0.5 * smooth(0.2, 0.8, i['curv'] + 0.4 * noise(p * V(200, 60, 200)))); return blend(c, paint(p, 0x8a6a70), pad) * (0.55 + 0.45 * i['ao'])[:, None], 0.85
ec, er = (0.071, 1.706, -0.156), 0.0335
ef, el = eye(ec, er, 0x8a5a22, 0xf7f1e6, 0.36, 0.64, (-0.06, -0.02))
def lid(p):
    q = local(p, ec, turn(0, 0, -0.2)); s = np.abs(length(q) - er - 0.0034) - 0.0025; return smax(s, 0.0085 - q[:, 1], 0.003)
def lid_look(p, n, i): return paint(p, 0x2a2630) * (0.7 + 0.3 * i['ao'])[:, None], 0.7

b = lambda *u: (lambda p: rig.weights(p, u))
def ear_bones(p): t = smooth(0.0, 0.03, (p - V(0.115, 1.815, 0)) @ V(0.6, 0.8, 0)); return dict(earR=t, head=1 - t)
def cord_bones(p): return dict(chest=np.ones(len(p), F))
pieces = [
    Piece('head', head, ((-0.26, 1.42, -0.24), (0.26, 1.95, 0.2)), head_look, b('head', 'neck', 'chest'), 4300, head_fine, 'fur', cell=0.0045, res=1.5),
    Piece('nose', nose, ((-0.04, 1.63, -0.225), (0.04, 1.69, -0.17)), nose_look, only('head'), 260, None, 'eye', cell=0.002, res=1.2),
    Piece('ear', ear, ((0.06, 1.75, -0.06), (0.24, 1.95, 0.06)), ear_look, ear_bones, 620, ear_fine, 'fur', True, 0.0032, 1.0),
    Piece('sprig', sprig, ((0.03, 1.57, -0.34), (0.225, 1.68, -0.17)), sprig_look, only('head'), 420, cell=0.002, res=1.0),
    Piece('eye', ef, ((0.03, 1.66, -0.2), (0.112, 1.75, -0.11)), el, sided('eye'), 200, None, 'eye', True, 0.003, 2.2),
    Piece('lid', lid, ((0.025, 1.66, -0.205), (0.117, 1.75, -0.11)), lid_look, sided('lid'), 180, None, 'plain', True, 0.0016, 1.0),
    Piece('body', body, ((-0.35, 0.92, -0.25), (0.35, 1.56, 0.26)), body_look, b('body', 'arms'), 4200, body_fine, 'knit', cell=0.0048, res=1.0),
    Piece('arm', arm, ((0.13, 0.96, -0.14), (0.68, 1.53, 0.14)), arm_look, b('arms', 'body'), 1500, arm_fine, 'knit', True, 0.005, 0.95),
    Piece('cords', cords, ((-0.08, 1.22, -0.23), (0.08, 1.42, -0.14)), cords_look, cord_bones, 420, cell=0.0026, res=1.0),
    Piece('rigging', rigging, ((-0.3, 0.98, -0.26), (0.3, 1.55, 0.24)), rigging_look, b('body'), 1100, None, 'rubber', cell=0.0045, res=0.85),
    Piece('stalks', stalks, ((-0.16, 0.97, 0.15), (0.17, 1.74, 0.3)), stalks_look, only('chest'), 1300, None, 'rubber', cell=0.0045, res=0.8),
    Piece('paw', paw, ((0.44, 0.76, -0.13), (0.82, 1.13, 0.12)), paw_look, hand_bones(rig, BIG), 1300, paw_fine, 'fur', True, 0.0028, 1.1),
    Piece('pants', pants, ((-0.3, 0.18, -0.21), (0.3, 1.07, 0.21)), pants_look, b('body', 'legs'), 2100, pants_fine, 'canvas', cell=0.005, res=0.85),
    Piece('boot', boot, ((X - 0.11, -0.012, -0.31), (X + 0.11, 0.33, 0.13)), boot_look, foot_bones, 1500, boot_fine, 'rubber', True, 0.0034, 1.0),
]
hero = Hero('bamboo', rig, pieces)
if __name__ == '__main__':
    import sys
    hero.make(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 1024, int(sys.argv[3]) if len(sys.argv) > 3 else 1)
