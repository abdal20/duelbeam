"""Frost: a yeti who loves company and snowball fights. Knits his own scarves."""
from parts import *

rig = Rig(shoulder=0.284, high=0.232, hip=0.128, neck=0.33, arm=0.282, fore=0.272, spread=41, knuckle=0.132, pit=0.22, eye=(0.064, 1.7, -0.146), jaw=(0, 1.62, 0), ear=(0.165, 1.735, 0.01), back=(0, 1.53, 0.26), tip=(0, 1.28, 0.3), sway='cape')
SNOW, SHADE, SKIN, RUST, NAVY, CREAM = 0xf4f8ff, 0x86b4e4, 0x5b93c9, 0xe2562a, 0x24365e, 0xf6ecd8
BIG = 1.4
_r = np.random.default_rng(11)

# ---------------------------------------------------------------- long fur
def lock(p, a, way, l, r, bend=0.3):
    """One thick lock of fur that starts at a, points along way and hangs down at the end."""
    a, w = V(*a), V(*way); w = w / length(w); m = a + w * l * 0.55; e = a + w * l + V(0, -bend * l, 0); ab, bc = m - a, e - m; t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1); d1 = length(p - a - t[:, None] * ab) - (r * (1 - 0.25 * t)); t = np.clip(((p - m) @ bc) / (bc @ bc), 0, 1); return np.minimum(d1, length(p - m - t[:, None] * bc) - (r * 0.75 * (1 - t) + 0.001))
def shag(p, d, locks_, k=0.016):
    for a, w, l, r, c in locks_:
        near = ((p - V(*a)) ** 2).sum(-1) < (l * 1.6 + r + 0.05) ** 2
        if near.any(): d = d.copy() if d.base is not None else d; d[near] = smin(d[near], lock(p[near], a, w, l, r, c), k)
    return d
def strands(p, u, v):
    """Fine fur that runs down along v. u goes around."""
    a = u + 0.9 * noise(p * 15); b_ = v + 0.9 * np.sin(a * 2.1) + 0.8 * np.sin(a * 0.9 + 2); fu, fv = a % 1 - 0.5, b_ % 1; return smooth(0.0, 0.8, fv) * (1 - smooth(0.1, 0.5, np.abs(fu) / (0.35 + 0.65 * fv)))
def down(p, k=1.0): a = np.arctan2(p[:, 0], -p[:, 2] + 0.01); return strands(p, a * 8 * k, p[:, 1] * 19 * k)
def fur(p, n, i, t, blue=0.0):
    c = blend(paint(p, 0x9cc3ea), paint(p, SNOW), np.clip(0.42 + 0.55 * t + 0.25 * smooth(-0.4, 0.4, i['curv']), 0, 1)); c = blend(c, blend(paint(p, 0x3f78b8), paint(p, 0xa9d2f5), np.clip(0.2 + 0.7 * t + 0.4 * smooth(0, 0.6, i['curv']), 0, 1)), np.broadcast_to(blue, len(p))); return c * (0.72 + 0.28 * i['ao'])[:, None] * (0.8 + 0.2 * smooth(-0.8, 0.0, i['curv']))[:, None], 0.9

# ---------------------------------------------------------------- head
FACE = lambda p: (np.hypot(p[:, 0] / 0.122, (p[:, 1] - 1.672) / (0.092 + 0.02 * smooth(0.0, 0.07, np.abs(p[:, 0])) * (p[:, 1] > 1.672))) - 1) * 0.1
GRIN = lambda x: 1.613 + 4.2 * x * x - 0.10 * x
L_HEAD = []
for s in (-1, 1):
    for y, z, l, dx, dy in ((1.76, -0.03, 0.075, 1, 0.15), (1.72, -0.045, 0.09, 1, -0.1), (1.675, -0.05, 0.1, 1, -0.35), (1.63, -0.055, 0.105, 0.9, -0.7), (1.59, -0.075, 0.1, 0.6, -1), (1.735, 0.04, 0.085, 1, 0), (1.685, 0.05, 0.095, 1, -0.3), (1.635, 0.05, 0.095, 0.9, -0.6), (1.7, 0.1, 0.08, 0.8, -0.3)): L_HEAD.append(((s * (0.165 if y > 1.6 else 0.12), y, z), (s * dx, dy, 0.25), l, 0.032, 0.3))
for x, y, l in ((-0.075, 1.575, 0.075), (-0.035, 1.565, 0.095), (0.005, 1.56, 0.11), (0.042, 1.567, 0.09), (0.08, 1.578, 0.07)): L_HEAD.append(((x, y, -0.115), (x * 2, -1, -0.12), l, 0.027, 0.0))
for x, z, h, w in ((0.0, -0.04, 0.12, (0.15, 1, -0.25)), (0.045, -0.02, 0.1, (0.55, 1, 0.0)), (-0.045, -0.015, 0.11, (-0.4, 1, -0.05)), (0.012, 0.03, 0.115, (0.2, 1, 0.5)), (-0.03, 0.05, 0.1, (-0.3, 0.9, 0.7)), (0.07, 0.035, 0.085, (0.9, 0.9, 0.4)), (-0.075, 0.03, 0.085, (-0.9, 0.9, 0.35))): L_HEAD.append(((x, 1.855, z), w, h, 0.029, 0.12))
for x, y, l in ((-0.08, 1.8, 0.1), (0.0, 1.79, 0.11), (0.08, 1.8, 0.1), (-0.11, 1.72, 0.1), (-0.04, 1.71, 0.12), (0.045, 1.705, 0.12), (0.11, 1.72, 0.1), (-0.08, 1.63, 0.11), (0.0, 1.62, 0.12), (0.08, 1.63, 0.11)): L_HEAD.append(((x, y, 0.135 - abs(x) * 0.2), (x * 2, -0.75, 0.65), l, 0.033, 0.35))
def skull(p):
    q = fold(p); d = melt(0.07, egg(p, (0, 1.725, 0.012), (0.182, 0.155, 0.162)), egg(q, (0.09, 1.645, -0.03), (0.1, 0.085, 0.105)), egg(p, (0, 1.61, -0.075), (0.098, 0.06, 0.086))); return smin(d, limb(p, (0, 1.6, 0.03), (0, 1.44, 0.02), 0.145, 0.158), 0.08)
def head(p):
    q = fold(p); d = skull(p); inside = smooth(0.006, -0.012, FACE(p)) * smooth(-0.04, -0.08, p[:, 2]); d = d + 0.012 * inside; d = shag(p, d, L_HEAD)
    d = smin(d, egg(p, (0, 1.612, -0.125), (0.085, 0.043, 0.05)), 0.03); d = smin(d, egg(p, (0, 1.6, -0.15), (0.06, 0.024, 0.034)), 0.02); d = smax(d, -egg(q, (0.064, 1.701, -0.172), (0.0415, 0.0385, 0.034)), 0.012); d = smin(d, egg(q, (0.105, 1.648, -0.118), (0.034, 0.026, 0.026)), 0.02)
    for a, b_, r in (((0.018, 1.752, -0.166), (0.052, 1.775, -0.166), 0.0135), ((0.045, 1.768, -0.166), (0.092, 1.782, -0.145), 0.0145), ((0.075, 1.775, -0.152), (0.128, 1.772, -0.115), 0.012)): d = smin(d, limb(q, a, b_, r, r * 0.35), 0.008)
    y = p[:, 1] - GRIN(p[:, 0]); line = smooth(0.0062, 0.002, np.abs(y)) * smooth(0.074, 0.066, np.abs(p[:, 0])) * smooth(-0.1, -0.12, p[:, 2]); return d + 0.013 * line
def head_fine(p): f = smooth(-0.002, 0.006, np.maximum(FACE(p), p[:, 2] + 0.06)); return 0.0055 * (down(p, 1.1) - 0.3) * f + (0.0012 * (noise(p * V(240, 70, 240)) - 0.5)) + 0.0014 * (clouds(p * 60) - 0.5) * (1 - f)
def face_mask(p): return smooth(0.004, -0.004, FACE(p) + 0.014 * (noise(p * V(70, 30, 70)) - 0.5)) * smooth(-0.055, -0.08, p[:, 2])
def head_look(p, n, i):
    q = fold(p); t = smooth(0.1, 0.8, i['fine'] / 0.0055 + 0.3); tips = np.clip(smooth(0.17, 0.25, q[:, 0]) + smooth(1.56, 1.47, p[:, 1]) * (p[:, 2] < -0.05) + smooth(1.9, 1.98, p[:, 1]), 0, 1); c, r = fur(p, n, i, t, tips * 0.75); f = face_mask(p); brow = np.full(len(p), 9.0, F)
    for a, b_, r_ in (((0.018, 1.752, -0.166), (0.052, 1.775, -0.166), 0.0135), ((0.045, 1.768, -0.166), (0.092, 1.782, -0.145), 0.0145), ((0.075, 1.775, -0.152), (0.128, 1.772, -0.115), 0.012)): brow = np.minimum(brow, limb(q, a, b_, r_, r_ * 0.35))
    br = smooth(0.004, 0.0015, brow); s = blend(paint(p, SKIN), paint(p, 0x86bfe6), smooth(1.66, 1.6, p[:, 1]) * 0.7 + 0.25 * (clouds(p * 22) - 0.5)); s = blend(s, paint(p, 0x3a6aa0), smooth(0.052, 0.036, np.hypot(q[:, 0] - 0.064, p[:, 1] - 1.7)) * 0.75); s = blend(s, paint(p, 0xf08aa0), smooth(0.04, 0.0, np.hypot(q[:, 0] - 0.105, (p[:, 1] - 1.65) * 1.2)) * 0.55); s = s * (0.62 + 0.38 * smooth(-0.8, 0.05, i['curv']))[:, None]; m = smooth(0.0065, 0.003, np.abs(p[:, 1] - GRIN(p[:, 0]))) * smooth(0.074, 0.068, np.abs(p[:, 0])) * smooth(-0.1, -0.12, p[:, 2]); s = blend(s, paint(p, 0x1c2440), m * 0.92); f = f * (1 - br); return blend(c, s, f), r - 0.42 * f
def nose(p): q = fold(p); d = smin(egg(p, (0, 1.662, -0.19), (0.036, 0.0235, 0.026)), egg(q, (0.024, 1.655, -0.18), (0.019, 0.0155, 0.02)), 0.012); return smax(d, -egg(q, (0.0165, 1.6475, -0.204), (0.0075, 0.005, 0.009)), 0.003)
def nose_look(p, n, i): return blend(paint(p, 0x24395f), paint(p, 0x86a9d6), smooth(0.4, 0.95, n[:, 1]) * 0.7) * (0.6 + 0.4 * i['ao'])[:, None], 0.25
def tusks(p):
    d = rope(p, [(0.041, 1.612, -0.165), (0.047, 1.632, -0.179), (0.0465, 1.655, -0.182)], [0.0105, 0.0085, 0.0018], 8); return np.minimum(d, rope(p, [(-0.041, 1.616, -0.165), (-0.0465, 1.632, -0.177), (-0.046, 1.645, -0.18)], [0.0105, 0.0085, 0.0045], 8))
def ear(p): c = V(0.198, 1.728, 0.012); R = turn(0.1, 0.45, -0.25); q = local(p, c, R); d = egg(q, (0, 0, 0), (0.044, 0.05, 0.02)); d = smax(d, -egg(q, (0.002, -0.002, -0.019), (0.028, 0.033, 0.015)), 0.008); return smin(d, limb(p, c, (0.155, 1.725, 0.012), 0.022, 0.027), 0.015)
def ear_look(p, n, i): q = local(p, V(0.198, 1.728, 0.012), turn(0.1, 0.45, -0.25)); inn = smooth(0.034, 0.028, np.hypot(q[:, 0], q[:, 1] * 0.88)) * (q[:, 2] < 0.0); return blend(paint(p, SKIN), paint(p, 0x9a7fb0), inn) * (0.55 + 0.45 * i['ao'])[:, None], 0.5
ec, er = (0.064, 1.7, -0.134), 0.0365
ef, el = eye(ec, er, 0x38c6e8, 0xfbfdff, 0.38, 0.62, (-0.08, -0.02))
def lid(p): q = local(p, ec, turn(0, 0, 0.08)); s = np.abs(length(q) - er - 0.0034) - 0.0026; return smax(s, 0.0165 - q[:, 1], 0.003)
def lid_look(p, n, i): return paint(p, 0x3f74ad) * (0.7 + 0.3 * i['ao'])[:, None], 0.5

# ---- snow goggles, pushed up on his forehead
GC, GR = V(0, 1.842, -0.128), turn(0.62)
def gshape(q): x = np.abs(q[:, 0]); return smax(smax(x - 0.112, np.abs(q[:, 1]) - 0.043, 0.036), -q[:, 1] - 0.043 + 0.034 * smooth(0.03, 0.0, x), 0.02)
def gz(q): return q[:, 2] - 3.9 * q[:, 0] ** 2
def goggles(p):
    q = local(p, GC, GR); s = gshape(q); z = gz(q); lens = smax(s + 0.008, np.abs(z + 0.024 - 0.9 * (q[:, 0] ** 2 + 3 * q[:, 1] ** 2)) - 0.0035, 0.002); fr = smax(np.abs(s) - 0.0095, np.abs(z + 0.011) - 0.0175, 0.006); foam = smax(np.abs(s + 0.001) - 0.012, np.abs(z - 0.012) - 0.009, 0.006); return np.minimum(np.minimum(lens, fr), foam)
def goggles_look(p, n, i):
    q = local(p, GC, GR); s, z = gshape(q), gz(q); L = smooth(-0.0085, -0.01, s) * smooth(0.004, 0.0, z); u = q[:, 0] * 5 + q[:, 1] * 3; g = blend(paint(p, 0xff8a1c), paint(p, 0xf0387a), smooth(-0.5, 0.25, u)); g = blend(g, paint(p, 0x5a2bd0), smooth(0.1, 0.7, u)); st = np.clip(smooth(0.0075, 0.005, np.abs(q[:, 0] + 0.5 * q[:, 1] + 0.05)) + smooth(0.003, 0.0018, np.abs(q[:, 0] + 0.5 * q[:, 1] + 0.033)), 0, 1); g = blend(g, paint(p, 0xfff2dc), st * 0.5); fo = smooth(0.002, 0.005, z); c = blend(paint(p, 0xf4f7fa), paint(p, 0x22262f), fo) * (0.6 + 0.4 * i['ao'])[:, None]; return blend(c, g, L), 0.35 - 0.28 * L + 0.5 * fo * (1 - L), 0.55 * L
def band(p):
    d = np.full(len(p), 9.0, F); s = skull(p); pl = (p - V(0, 1.812, 0.0)) @ (turn(0.2) @ V(0, 1, 0)); d = smax(np.abs(s - 0.020) - 0.0045, np.abs(pl) - 0.0235, 0.004); return smax(d, -p[:, 2] - 0.085, 0.003)
def band_look(p, n, i): pl = (p - V(0, 1.812, 0.0)) @ (turn(0.2) @ V(0, 1, 0)); a = np.arctan2(p[:, 0], p[:, 2]); z_ = np.abs(((a * 6) % 1) - 0.5) * 0.034 - 0.0085; st = smooth(0.0055, 0.004, np.abs(pl - z_)); edge = smooth(0.0185, 0.0195, np.abs(pl)); return blend(blend(paint(p, RUST), paint(p, CREAM), st), paint(p, NAVY), edge) * (0.6 + 0.4 * i['ao'])[:, None], 0.8

# ---------------------------------------------------------------- padded vest
def trunk(p):
    q = fold(p); d = melt(0.12, egg(p, (0, 1.30, 0.012), (0.232, 0.17, 0.178)), egg(p, (0, 1.08, -0.012), (0.232, 0.19, 0.21))); return smin(d, limb(q, (0.05, 1.42, 0.02), (0.262, 1.372, 0.008), 0.1, 0.108), 0.07)
SEAMS = (0.925, 1.003, 1.082, 1.162, 1.243, 1.326, 1.41)
def quilt(y, k=0.5):
    d = np.full(len(y), 9.0, F)
    for s in SEAMS: d = np.minimum(d, np.abs(y - s))
    return d
def hole(p): q = fold(p); y = p[:, 1] - 1.35; return np.hypot(np.minimum(q[:, 0] - 0.3, 0), np.where(y > 0, y * 0.6, y * 0.82)) - 0.084
def vest(p):
    q = fold(p); a = np.arctan2(p[:, 0], -p[:, 2]); y = p[:, 1] + 0.004 * np.sin(a * 5); s = quilt(y); puff = 0.021 * np.sqrt(np.clip(s / 0.04, 0, 1)) + 0.005 * (clouds(p * V(16, 9, 16)) - 0.5) * 2; d = trunk(p) - 0.018 - puff; d = smax(d, 0.93 - p[:, 1], 0.012); d = smax(d, -(trunk(p) - 0.006), 0.006); d = smax(d, -hole(p), 0.012); roll = np.abs(hole(p) - 0.004); trim = smax(np.abs(trunk(p) - 0.022) - 0.013, roll - 0.0105, 0.008); d = smin(d, trim, 0.005); hem = smax(np.abs(trunk(p * V(1, 0, 1) + V(0, 0.975, 0)) - 0.017) - 0.0125, np.abs(p[:, 1] - 0.93) - 0.0215, 0.009); d = smin(d, hem, 0.006)
    r = np.hypot(p[:, 0], p[:, 2] - 0.022) - 0.196 - 0.1 * (p[:, 1] - 1.46); col = smax(np.abs(r) - 0.0185, np.abs(p[:, 1] - 1.462 - 0.16 * p[:, 2]) - 0.043, 0.016); d = smin(d, col, 0.012); d = smax(d, fold(p)[:, 0] - 0.292, 0.012); return smax(d, -smax(np.where(p[:, 2] < 0, np.abs(p[:, 0]), 9.0) - 0.0045 - 0.25 * np.clip(p[:, 1] - 1.36, 0, 1), -(trunk(p) - 0.02), 0.002), 0.004)
def vest_fine(p): a = np.arctan2(p[:, 0], -p[:, 2]); y = p[:, 1] + 0.004 * np.sin(a * 5); s = quilt(y); w = 0.003 * np.sin(a * 46 + 5 * noise(p * 16)) * smooth(0.032, 0.004, s) * smooth(0.0, 0.004, s); return w + 0.0016 * (clouds(p * V(60, 40, 60)) - 0.5) - 0.0015 * smooth(0.0025, 0.0, s)
VE, YO = cloth(RUST, 0x6b1a0a, 0.5, 0.08, 0.12), cloth(NAVY, 0x0a1230, 0.52, 0.08, 0.12)
def on_front(f, x, y, out=0.0):
    z = np.linspace(-0.36, 0.0, 700, dtype=F); d = f(np.stack([0 * z + x, 0 * z + y, z], -1)); return V(x, y, float(z[np.argmax(d < 0)]) - out)
def vest_look(p, n, i):
    q = fold(p); a = np.arctan2(p[:, 0], -p[:, 2]); y = p[:, 1] + 0.004 * np.sin(a * 5); c, r = VE(p, n, i); up = smooth(1.3255, 1.3265, y); c = blend(c, YO(p, n, i)[0], up); tr = np.clip(smooth(0.0165, 0.0155, np.abs(hole(p) - 0.004)) + smooth(0.9525, 0.951, p[:, 1]), 0, 1); c = blend(c, cloth(0xf3b13a, 0x7a4708, 0.7)(p, n, i)[0], tr); inn = smooth(-0.004, -0.012, np.hypot(p[:, 0], p[:, 2] - 0.022) - 0.196 - 0.1 * (p[:, 1] - 1.46)) * (p[:, 1] > 1.478); return blend(c, cloth(CREAM, 0x8d8068, 0.95)(p, n, i)[0], inn), r
def zipper(p):
    z = trunk(p) - 0.028; d = smax(np.where(p[:, 2] < 0, np.abs(p[:, 0]), 9.0) - 0.0085 - 0.0012 * np.sin(p[:, 1] * 900), np.abs(z) - 0.0065, 0.002); d = smax(d, np.abs(p[:, 1] - 1.14) - 0.225, 0.003); c = ZP; return np.minimum(d, np.minimum(brick(p, c, (0.011, 0.014, 0.006), 0.004), brick(p, c + V(0, -0.034, -0.004), (0.0065, 0.021, 0.0035), 0.003)))
ZP = on_front(trunk, 0, 1.345, 0.037)
PC = on_front(vest, 0.135, 1.285, -0.002)
def patch(p):
    q = local(p, PC, turn(-0.12, -0.52)); r = np.hypot(q[:, 0], q[:, 1]); return smax(r - 0.036, np.abs(q[:, 2] - 1.2 * r * r) - 0.006, 0.003)
def patch_look(p, n, i):
    q = local(p, PC, turn(-0.12, -0.52)); u, v = q[:, 0], q[:, 1]; r = np.hypot(u, v); c = blend(paint(p, 0xffd9a0), paint(p, 0x58b4ea), smooth(-0.015, 0.02, v)); m1 = smooth(0.001, -0.001, v - 0.017 + 1.25 * np.abs(u + 0.006)); m2 = smooth(0.001, -0.001, v - 0.001 + 1.1 * np.abs(u - 0.017)); c = blend(c, paint(p, 0x5f7fb4), m2); c = blend(c, paint(p, NAVY), m1); cap = m1 * smooth(0.0, 0.0015, v + 0.0015 - 0.006 * np.abs(np.sin(u * 420))); c = blend(c, paint(p, 0xffffff), cap); c = blend(c, paint(p, 0xf3b13a), smooth(0.0302, 0.0312, r)); return c * (0.6 + 0.4 * i['ao'])[:, None], 0.8

# ---------------------------------------------------------------- scarf: chunky knit with a pattern
SN = turn(-0.16)
def scarf(p):
    q = local(p, (0, 1.503, 0.006), SN); a = np.arctan2(q[:, 0], q[:, 2]); wob = 0.008 * np.sin(a * 3 + 1); r = np.hypot(q[:, 0], q[:, 2] * 1.03) - 0.2; s1 = np.hypot(r / 1.0, (q[:, 1] - wob) / 1.25) - 0.0335; s2 = np.hypot((r - 0.012) / 1.0, (q[:, 1] + 0.036 + wob * 0.6) / 1.1) - 0.0315; return np.minimum(s1, s2) - 0.004 * (clouds(p * 16) - 0.5)
def knit(a, v, k): return np.abs(np.sin(a * k + 1.5 * np.abs(((v * 95) % 1) - 0.5) * 2)) * 0.6 + 0.4 * np.abs(np.sin(v * 95 * np.pi))
def scarf_fine(p): q = local(p, (0, 1.503, 0.006), SN); a = np.arctan2(q[:, 0], q[:, 2]); return 0.0036 * (knit(a, q[:, 1], 46) - 0.5)
def pattern(p, u, v):
    """Snowflakes and stripes in cream on navy, like an old ski sweater. u and v count stitches."""
    x, y = (u % 14) - 7, v; ax = np.abs(x); fl = (ax + np.abs(y) < 1.2) | ((np.abs(ax - np.abs(y)) < 0.75) & (ax < 4.6)) | ((ax < 0.7) & (np.abs(y) < 5.5)) | ((np.abs(y) < 0.7) & (ax < 5.5)); return fl * 1.0
WN, WC, WR = cloth(NAVY, 0x0a1230, 0.96, 0.12, 0.05), cloth(CREAM, 0x8f8168, 0.96, 0.1, 0.04), cloth(0xd9412c, 0x5c120a, 0.96, 0.12, 0.05)
def scarf_look(p, n, i):
    q = local(p, (0, 1.503, 0.006), SN); a = np.arctan2(q[:, 0], q[:, 2]); r = np.hypot(q[:, 0], q[:, 2] * 1.03) - 0.2; low = (np.hypot(r - 0.012, (q[:, 1] + 0.036) / 1.1) < np.hypot(r, q[:, 1] / 1.25)); cy = np.where(low, q[:, 1] + 0.038, q[:, 1]); st = 0.0042; f = pattern(p, np.floor(a * 0.21 / st) * 1.0, np.floor(cy / st)); e = smooth(0.0235, 0.0245, np.abs(cy)); c, ro = WN(p, n, i); c = blend(c, WC(p, n, i)[0], f); c = blend(c, WR(p, n, i)[0], e); return c, ro
TC = V(-0.045, 1.4, 0.262)
def tailp(p): y = 1.53 - p[:, 1]; z = p[:, 2] - 0.232 - 0.065 * smooth(0.0, 0.12, y) + 0.05 * smooth(0.15, 0.4, y); return p[:, 0] + 0.05 + 0.02 * np.sin(y * 9), y, z
def scarf_end(p):
    u, y, z = tailp(p); d = smax(np.abs(z + 0.006 * np.sin(u * 40)) - 0.0115, np.maximum(np.abs(u) - 0.056, np.maximum(-y, y - 0.36)), 0.009); out = d
    for k in range(7): x = -0.048 + k * 0.016; w = (p[:, 0] + 0.05 + 0.02 * np.sin(y * 9) - x); out = smin(out, smax(np.hypot(w, z) - 0.0068 - 0.0015 * np.sin(y * 260), np.maximum(0.34 - y, y - 0.415 + 0.008 * (k % 2)), 0.004), 0.003)
    return out
def scarf_end_look(p, n, i):
    u, y, z = tailp(p); st = 0.0042; f = pattern(p, np.floor(u / st) + 7, np.floor(((y - 0.03) % 0.075 - 0.0375) / st)); c, r = WN(p, n, i); c = blend(c, WC(p, n, i)[0], f); s = np.clip(smooth(0.047, 0.048, np.abs(u)), 0, 1); c = blend(c, WR(p, n, i)[0], np.maximum(s, smooth(0.349, 0.351, y))); return c, r
def scarf_end_fine(p): u, y, z = tailp(p); return 0.003 * (knit(u * 5, y, 46) - 0.5) * (y < 0.35)
def end_bones(p): y = 1.53 - p[:, 1]; t = smooth(0.0, 0.09, y); e = smooth(0.14, 0.3, y); return dict(chest=1 - t, back=t * (1 - e), tip=t * e)

# ---------------------------------------------------------------- arms, mittens
def lane(p): f = (p - rig.sh) @ turn(rz=rig.spread); return f, -f[:, 1], np.arctan2(f[:, 0], f[:, 2])
def _arm_locks():
    out = []; R = turn(rz=rig.spread)
    for t, r, l, m in ((0.02, 0.1, 0.1, 7), (0.1, 0.1, 0.105, 7), (0.19, 0.092, 0.1, 6), (0.29, 0.092, 0.11, 7), (0.37, 0.095, 0.115, 7), (0.44, 0.088, 0.085, 7)):
        for k in range(m): a = (k + 0.5 * (int(t * 100) % 2)) / m * 2 * np.pi + _r.uniform(-0.2, 0.2); o = V(np.sin(a), 0, np.cos(a)); at = rig.sh + R @ (o * (r - 0.02) + V(0, -t, 0)); out.append((at, R @ (o * 0.55 + V(0, -1, 0)), l * _r.uniform(0.85, 1.12), 0.028, 0.12))
    return out
L_ARM = _arm_locks()
def arm(p): f, t, a = lane(p); rad = np.interp(t, [-0.1, 0, 0.12, 0.26, 0.38, 0.48, 0.53], [0.08, 0.108, 0.103, 0.088, 0.096, 0.078, 0.06]).astype(F); d = (np.hypot(f[:, 0] - 0.004, f[:, 2]) - rad) * 0.92; d = smax(smax(d, -t - 0.055, 0.05), t - 0.51, 0.03); return shag(p, d, L_ARM, 0.014)
def arm_fine(p): f, t, a = lane(p); return 0.005 * (strands(p, a * 2.1, -t * 21) - 0.3) + 0.0012 * (noise(p * V(200, 70, 200)) - 0.5)
def arm_look(p, n, i): f, t, a = lane(p); s = smooth(0.1, 0.8, i['fine'] / 0.005 + 0.3); return fur(p, n, i, s, smooth(0.3, 0.52, t + 0.04 * noise(p * 20)) * 0.7)
def mitt(p):
    q = rig.hand(p) / BIG; d = hand(rig, 1.3, BIG, 4, 0.92)(p); w = smax(d - 0.0042, -0.105 * BIG - q[:, 1] * BIG, 0.004); cuff = smax(np.abs(np.hypot(q[:, 0], q[:, 2]) - 0.0395) - 0.0085, np.abs(q[:, 1] - 0.004) - 0.0225, 0.007) * BIG; return smin(np.minimum(d, w), cuff, 0.005)
def wool(p): q = rig.hand(p) / BIG; return smooth(-0.1055, -0.1035, q[:, 1])
def mitt_fine(p): q = rig.hand(p) / BIG; a = np.arctan2(q[:, 0], q[:, 2]); w = wool(p); return w * 0.0026 * (np.where(q[:, 1] > -0.02, np.abs(np.sin(a * 13)), knit(q[:, 2] * 24 + q[:, 0] * 24, q[:, 1], 20)) - 0.5) + (1 - w) * 0.001 * (clouds(p * 60) - 0.5)
def mitt_look(p, n, i):
    q = rig.hand(p) / BIG; w = wool(p); st = 0.0036; f = pattern(p, np.floor(q[:, 2] / st) + 7, np.floor((q[:, 1] + 0.057) / st)) * (q[:, 0] > 0.004); c = blend(WR(p, n, i)[0], WC(p, n, i)[0], f); rib = smooth(-0.0195, -0.0175, q[:, 1]); c = blend(c, WN(p, n, i)[0], rib); s = blend(paint(p, SKIN), paint(p, 0x3d6fa6), smooth(0.3, -0.4, i['curv'])) * (0.6 + 0.4 * i['ao'])[:, None]; return blend(s, c, w), 0.5 + 0.45 * w

# ---------------------------------------------------------------- snow trousers and enormous boots
X = rig.hip
def pants(p):
    q = fold(p); r = np.hypot(q[:, 0] - X - 0.016, p[:, 2] - 0.0) - np.interp(p[:, 1], [0.3, 0.42, 0.6, 0.8, 0.95], [0.1, 0.106, 0.107, 0.114, 0.12]).astype(F); leg = smax(r * 0.96, np.maximum(0.3 - p[:, 1], p[:, 1] - 0.94), 0.04); d = smin(egg(p, (0, 0.95, -0.004), (0.216, 0.105, 0.186)), leg, 0.05); d = d - bunch(p, X, 0.48, 0.08, 0.013, 50, 1.0) - bunch(p, X, 0.36, 0.05, 0.02, 60, 3.0) - bunch(p, X, 0.82, 0.07, 0.012, 48, 6.0) - 0.006 * (clouds(p * 9) - 0.5); k = np.hypot((q[:, 0] - X - 0.012) / 0.066, (p[:, 1] - 0.52) / 0.075); return d - 0.009 * smooth(1.03, 0.97, k) * (p[:, 2] < -0.02)
def pants_fine(p): q = fold(p); a = np.arctan2(q[:, 0] - X, p[:, 2]); k = np.hypot((q[:, 0] - X - 0.012) / 0.066, (p[:, 1] - 0.52) / 0.075); return stitches(p, (np.abs(k - 0.88) + 9 * (p[:, 2] > -0.02)) * 0.07, np.arctan2(q[:, 0] - X, p[:, 1] - 0.52) * 0.07) + seam((np.abs(np.abs(a - 1.57) - 0.24)) * 0.11, 0.0018, 0.0025) + 0.0018 * (clouds(p * V(44, 24, 44)) - 0.5)
def pants_look(p, n, i): q = fold(p); a = np.arctan2(q[:, 0] - X, p[:, 2]); c, r = cloth(0x2b4680, 0x0c1534, 0.72, 0.12, 0.1)(p, n, i); st = smooth(0.24, 0.225, np.abs(a - 1.57)) * (p[:, 1] < 0.93); c = blend(c, cloth(0xf3b13a, 0x7a4708, 0.72)(p, n, i)[0], st); k = np.hypot((q[:, 0] - X - 0.012) / 0.066, (p[:, 1] - 0.52) / 0.075); return blend(c, cloth(0x1a2443, 0x070b1c, 0.6)(p, n, i)[0], smooth(1.02, 0.99, k) * (p[:, 2] < -0.02)), r
Z = 1.52
def bq(p): return (p - V(X, 0, 0)) / Z
def boot_up(q): return smin(melt(0.05, egg(q, (0.003, 0.058, -0.112), (0.058, 0.05, 0.078)), egg(q, (0, 0.07, -0.02), (0.05, 0.056, 0.08))), limb(q, (0, 0.08, 0.018), (0, 0.2, 0.004), 0.051, 0.0605), 0.035)
def shell_(q): return np.maximum(q[:, 1] - 0.062 - 0.016 * smooth(-0.06, -0.12, q[:, 2]) + 0.35 * np.clip(-q[:, 2] - 0.16, 0, 1), -9)
def lace(q):
    out = np.full(len(q), 9.0, F)
    for k in range(5):
        t = k / 4; y, z = 0.105 + 0.095 * t, -0.088 + 0.038 * t - 0.02 * t * t
        for s in (-1, 1): out = np.minimum(out, limb(q, (s * 0.03, y - 0.006, z + 0.012), (-s * 0.024, y + 0.012, z + 0.007), 0.0042))
        for s in (-1, 1): out = np.minimum(out, egg(q, (s * 0.031, y - 0.006, z + 0.013), (0.0066, 0.0066, 0.0055)))
    return out
def boot(p):
    q = bq(p); up = boot_up(q); a = np.arctan2(q[:, 0], q[:, 2]); up = up - 0.0045 * smooth(0.002, -0.002, shell_(q)) - 0.005 * bunch_(q, a); up = smax(up, q[:, 1] - 0.225, 0.012); up = smax(up, 0.018 - q[:, 1], 0.004); plan = melt(0.09, np.hypot(q[:, 0] - 0.003, (q[:, 2] + 0.12) / 1.15) - 0.064, np.hypot(q[:, 0], (q[:, 2] + 0.04) / 1.6) - 0.054, np.hypot(q[:, 0], (q[:, 2] - 0.03) / 1.1) - 0.056); lug = 0.005 * smooth(-0.1, 0.25, np.sin(np.arctan2(q[:, 0], q[:, 2] + 0.05) * 16)) * smooth(0.02, 0.017, q[:, 1]); sole = smax(plan - 0.002 - lug, np.abs(q[:, 1] - 0.0165 - 0.01 * smooth(-0.13, -0.2, q[:, 2])) - 0.0165, 0.006); tongue = brick(q, (0, 0.185, -0.066), (0.03, 0.055, 0.009), 0.009, turn(-0.22)); return np.minimum(np.minimum(smin(up, tongue, 0.004), sole), lace(q)) * Z
def bunch_(q, a): return np.exp(-((q[:, 1] - 0.115) / 0.022) ** 2) * (np.sin(q[:, 1] * 230 + 1.2 * np.sin(a * 2)) * 0.5)
def boot_look(p, n, i):
    q = bq(p); c, r = cloth(0xd9a566, 0x5a3716, 0.72, 0.14, 0.12)(p, n, i); sh = smooth(0.0015, -0.0015, shell_(q)); rub = cloth(0x2b6fae, 0x0b2346, 0.32, 0.05, 0.12)(p, n, i); c = blend(c, rub[0], sh); lo = smooth(0.0025, 0.0015, np.abs(shell_(q) + 0.006)); c = blend(c, paint(p, 0xf4f7fa), lo * 0.9); plan_y = q[:, 1] < 0.0335 + 0.01 * smooth(-0.13, -0.2, q[:, 2]); c = blend(c, blend(paint(p, 0xf4f1e8), paint(p, 0x1b2030), smooth(0.0185, 0.017, q[:, 1])) * (0.6 + 0.4 * i['ao'])[:, None], plan_y * 1.0); L = smooth(0.0016, 0.0006, lace(q)); hk = np.abs(np.abs(q[:, 0]) - 0.031) < 0.0068; c = blend(c, blend(paint(p, 0xd9412c), paint(p, 0xe8edf2), hk * 1.0) * (0.6 + 0.4 * i['ao'])[:, None], L); return c, r - 0.36 * sh * (1 - plan_y), L * hk
def boot_fine(p): q = bq(p); return stitches(p, np.abs(shell_(q) - 0.005) * Z, np.arctan2(q[:, 0], q[:, 2] + 0.05) * 0.1) + 0.0012 * (clouds(p * 55) - 0.5)
def _trim_locks():
    out = []
    for ring_, y, l in ((11, 0.352, 0.06), (11, 0.33, 0.065)):
        for k in range(ring_): a = (k + 0.5 * (y < 0.34)) / ring_ * 2 * np.pi; o = V(np.sin(a), 0, np.cos(a)); out.append((V(X, y, 0.004) + o * 0.093, o * 0.75 + V(0, -0.55, 0), l * _r.uniform(0.85, 1.2), 0.025, 0.35))
    return out
L_TRIM = _trim_locks()
def trim(p): r = np.hypot(p[:, 0] - X, p[:, 2] - 0.004); d = np.hypot(r - 0.09, p[:, 1] - 0.345) - 0.03; return shag(p, d, L_TRIM, 0.014)
def trim_look(p, n, i): return fur(p, n, i, smooth(0.1, 0.8, i['fine'] / 0.004 + 0.3), 0.0)
def trim_fine(p): a = np.arctan2(p[:, 0] - X, p[:, 2]); return 0.004 * (strands(p, a * 2.4, p[:, 1] * 24) - 0.3)
def boot_bones(p): k = smooth(0.17, 0.09, p[:, 1]); return dict(footR=k, shinR=1 - k)

b = lambda *u: (lambda p: rig.weights(p, u))
def ear_bones(p): t = smooth(0.16, 0.185, p[:, 0]); return dict(earR=t, head=1 - t)
pieces = [
    Piece('head', head, ((-0.33, 1.42, -0.23), (0.33, 2.06, 0.3)), head_look, b('head', 'neck', 'chest'), 5600, head_fine, 'fur', cell=0.0055, res=1.25),
    Piece('nose', nose, ((-0.05, 1.63, -0.225), (0.05, 1.695, -0.15)), nose_look, only('head'), 240, None, 'eye', cell=0.0026, res=1.0),
    Piece('tusks', tusks, ((-0.065, 1.59, -0.2), (0.065, 1.665, -0.15)), lambda p, n, i: (blend(paint(p, 0xd9c08a), paint(p, 0xfffaf0), smooth(1.61, 1.635, p[:, 1])), 0.25), only('head'), 240, None, 'eye', cell=0.002, res=0.7),
    Piece('ear', ear, ((0.13, 1.66, -0.05), (0.26, 1.8, 0.06)), ear_look, ear_bones, 260, None, 'skin', True, 0.0034, 0.8),
    Piece('eye', ef, ((0.02, 1.655, -0.18), (0.108, 1.745, -0.09)), el, sided('eye'), 240, None, 'eye', True, 0.0032, 2.2),
    Piece('lid', lid, ((0.015, 1.65, -0.185), (0.113, 1.75, -0.09)), lid_look, sided('lid'), 200, None, 'skin', True, 0.0018, 0.9),
    Piece('goggles', goggles, ((-0.14, 1.77, -0.21), (0.14, 1.91, -0.02)), goggles_look, only('head'), 1500, None, 'eye', cell=0.003, res=1.2),
    Piece('band', band, ((-0.22, 1.72, -0.1), (0.22, 1.9, 0.21)), band_look, only('head'), 520, None, 'knit', cell=0.0042, res=0.75),
    Piece('vest', vest, ((-0.33, 0.89, -0.29), (0.33, 1.54, 0.27)), vest_look, b('body'), 4000, vest_fine, 'canvas', cell=0.0052, res=1.0),
    Piece('zipper', zipper, ((-0.016, 0.9, -0.27), (0.016, 1.38, -0.13)), lambda p, n, i: (paint(p, 0xdfe5ec) * (0.55 + 0.45 * i['ao'])[:, None], 0.25, 1.0), b('body'), 420, None, 'plain', cell=0.0028, res=0.6),
    Piece('patch', patch, ((0.08, 1.23, -0.26), (0.19, 1.335, -0.12)), patch_look, only('chest'), 200, None, 'knit', cell=0.003, res=1.2),
    Piece('scarf', scarf, ((-0.26, 1.38, -0.25), (0.26, 1.6, 0.26)), scarf_look, only('chest'), 1300, scarf_fine, 'knit', cell=0.005, res=1.05),
    Piece('scarfend', scarf_end, ((-0.14, 1.1, 0.2), (0.05, 1.54, 0.33)), scarf_end_look, end_bones, 1000, scarf_end_fine, 'knit', cell=0.0038, res=0.95),
    Piece('arm', arm, ((0.13, 0.86, -0.2), (0.82, 1.56, 0.2)), arm_look, b('arms', 'body'), 2600, arm_fine, 'fur', True, 0.0062, 0.85),
    Piece('mitt', mitt, ((0.44, 0.74, -0.14), (0.86, 1.13, 0.13)), mitt_look, hand_bones(rig, BIG), 1300, mitt_fine, 'knit', True, 0.0029, 1.0),
    Piece('pants', pants, ((-0.3, 0.27, -0.22), (0.3, 1.07, 0.21)), pants_look, baggy(rig), 1700, pants_fine, 'canvas', cell=0.0055, res=0.75),
    Piece('boot', boot, ((X - 0.12, -0.01, -0.34), (X + 0.12, 0.38, 0.17)), boot_look, boot_bones, 1800, boot_fine, 'rubber', True, 0.0036, 1.0),
    Piece('trim', trim, ((X - 0.19, 0.24, -0.19), (X + 0.19, 0.4, 0.2)), trim_look, only('shinR'), 900, trim_fine, 'fur', True, 0.005, 0.7),
]
for q in pieces:
    if q.tris > 400: q.tris = int(q.tris * 0.8)
hero = Hero('yeti', rig, pieces, 0.1)
if __name__ == '__main__':
    import sys
    hero.make(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 1024, int(sys.argv[3]) if len(sys.argv) > 3 else 1)
