"""Inferno: a small volcano that learned to walk. Obsidian skin, lava inside, armor forged in his own chest."""
from parts import *

rig = Rig(shoulder=0.298, high=0.262, hip=0.126, neck=0.335, arm=0.275, fore=0.268, spread=44, knuckle=0.134, pit=0.225, eye=(0.057, 1.694, -0.129), jaw=(0, 1.62, -0.02), sway='', embers=[0, 1.86, 0.0])
ROCK, SHINE, HOT, IRON, BRASS = 0x1c1920, 0x544a63, 0xff7a18, 0x3d3b45, 0xb87633
BIG = 1.42

# ---------------------------------------------------------------- rock with lava in its cracks
def crack(p, size, wide=0.075, seed=0):
    """0 on the stones, 1 in the middle of a crack. Some cracks are closed."""
    w = p * size + 0.45 * (clouds(p * size * 0.9 + 9) - 0.5)[:, None]; e, who = cells(w, seed); open_ = smooth(0.38, 0.66, clouds(p * 7.5 + 4)); k = wide * (0.22 + 1.0 * open_); return smooth(k, k * 0.35, e) * (0.12 + 0.88 * open_), e, who
def rock_fine(size, seed=0, deep=0.0075):
    def f(p): c, e, who = crack(p, size, 0.09, seed); return -deep * smooth(0.16, 0.0, e) + 0.0035 * (who - 0.5) + 0.0028 * (noise(p * 70) - 0.5) + 0.0045 * (np.abs(noise(p * 26) - 0.5) - 0.2)
    return f
def rock(size, seed=0, more=None):
    def look(p, n, i):
        c, e, who = crack(p, size, 0.09, seed); h = c * 1.0
        if more: h = np.maximum(h, more(p, n, i))
        base = blend(paint(p, 0x131117), paint(p, 0x37303f), np.clip(0.25 + 0.5 * who + 0.5 * smooth(-0.2, 0.5, i['curv']), 0, 1)); base = blend(base, paint(p, SHINE), smooth(0.45, 0.9, i['curv']) * 0.6); warm = smooth(0.3, 0.05, e) * (1 - h) * smooth(0.0, 0.35, c + 0.12); base = blend(base, paint(p, 0x7a2408), warm * 0.55); base = base * (0.5 + 0.5 * i['ao'])[:, None]
        return blend(base, blend(paint(p, 0xe0320a), paint(p, 0xffc04a), smooth(0.35, 1.0, h)), smooth(0.05, 0.4, h)), 0.34 + 0.3 * noise(p * 40), h
    return look

# ---------------------------------------------------------------- head: a crater with a crown of basalt
MOUTH = lambda x: 1.606 + 3.2 * x * x * (0.6 + 0.4 * (x > 0)) + 0.08 * x
def head(p):
    q = fold(p); d = melt(0.05, egg(p, (0, 1.715, 0.012), (0.135, 0.115, 0.14)), brick(p, (0, 1.61, -0.05), (0.124, 0.06, 0.1), 0.045)); d = smin(d, limb(p, (0, 1.6, 0.04), (0, 1.46, 0.025), 0.118, 0.175), 0.06); d = smin(d, limb(p, (0, 1.78, 0.012), (0, 1.825, 0.012), 0.115, 0.108), 0.03)
    d = smin(d, limb(q, (0.0, 1.727, -0.142), (0.105, 1.766, -0.098), 0.024, 0.021), 0.014); d = smin(d, limb(q, (0.105, 1.766, -0.098), (0.152, 1.8, -0.03), 0.021, 0.008), 0.014); d = smin(d, limb(q, (0.075, 1.653, -0.118), (0.13, 1.69, -0.03), 0.026, 0.03), 0.022); d = smin(d, brick(p, (0, 1.672, -0.142), (0.02, 0.027, 0.018), 0.01, turn(0.2)), 0.014)
    d = smax(d, -egg(q, (0.057, 1.696, -0.152), (0.034, 0.0225, 0.034), turn(0, -0.25, -0.24)), 0.008); d = smax(d, -limb(p, (0, 1.835, 0.012), (0, 1.95, 0.012), 0.086, 0.1), 0.012)
    for x, y, z, l in ((0.028, 1.556, -0.13, 0.045), (0.07, 1.565, -0.105, 0.036), (0.115, 1.615, -0.04, 0.05), (0.118, 1.64, 0.02, 0.045)): d = smin(d, limb(q, (x, y, z), (x * 1.25, y - l, z - 0.012), 0.022, 0.004), 0.012)
    y = p[:, 1] - MOUTH(p[:, 0]); cut = smax(np.abs(y) - 0.017 * smooth(0.098, 0.06, q[:, 0]) - 0.001, p[:, 2] + 0.075, 0.006); return smax(d, -smax(cut, -(d + 0.034), 0.004), 0.005)
def mouth_heat(p, n, i):
    y = np.abs(p[:, 1] - MOUTH(p[:, 0])); inside = smooth(0.0175, 0.013, y) * smooth(-0.07, -0.08, p[:, 2]) * smooth(0.1, 0.09, np.abs(p[:, 0])) * smooth(0.9, 0.7, i['ao']); pool = smooth(0.094, 0.08, np.hypot(p[:, 0], p[:, 2] - 0.012)) * smooth(1.79, 1.81, p[:, 1]) * smooth(0.25, 0.7, n[:, 1] + 0.3 * noise(p * 30)); return np.maximum(inside * 0.95, pool * (0.6 + 0.4 * noise(p * 45)))
def teeth(p):
    out = np.full(len(p), 9.0, F)
    for x, up, l in ((-0.07, 1, 0.017), (-0.043, 1, 0.022), (-0.012, 1, 0.016), (0.02, 1, 0.021), (0.052, 1, 0.017), (0.078, 1, 0.014), (-0.056, -1, 0.024), (-0.026, -1, 0.018), (0.006, -1, 0.02), (0.037, -1, 0.027), (0.066, -1, 0.017)):
        z = -0.139 + 2.6 * x * x; y = float(MOUTH(np.array([x], F))[0]) + up * 0.017; q = local(p, (x, y, z), turn(0, x * 5, 0)); h = np.clip(-up * q[:, 1] / l, 0, 1); out = np.minimum(out, smax(np.maximum(np.abs(q[:, 0]) * 0.94 + np.abs(q[:, 2]) * 0.34, np.abs(q[:, 2])) - 0.0118 * (1 - 0.75 * h), np.abs(q[:, 1] + up * l * 0.32) - l * 0.7, 0.002))
    return out
def tooth_look(p, n, i): h = smooth(0.006, 0.02, np.abs(p[:, 1] - MOUTH(p[:, 0]))); return blend(paint(p, 0x8a7a74), paint(p, 0x3a3038), h) * (0.6 + 0.4 * i['ao'])[:, None], 0.35
_r = np.random.default_rng(5); COLS = []
for k in range(13):
    a = k / 13 * 2 * np.pi + _r.uniform(-0.1, 0.1); back = (1 + np.cos(a)) / 2; R = 0.106 + _r.uniform(-0.012, 0.014); h = 0.028 + 0.125 * back ** 1.3 + _r.uniform(-0.02, 0.05); o = V(np.sin(a), 0, np.cos(a)); COLS.append((V(0, 1.775, 0.012) + o * (R - 0.012), V(0, 1.835 + h, 0.012) + o * (R + 0.03 + 0.3 * h), _r.uniform(0.019, 0.036), _r.uniform(-0.7, 0.7)))
def crown(p):
    out = np.full(len(p), 9.0, F)
    for a, b_, r, s in COLS: out = np.minimum(out, column(p, a, b_, r, s))
    return out
def crown_heat(p, n, i): return smooth(0.55, 0.15, i['ao']) * smooth(1.9, 1.8, p[:, 1]) * 0.9
def basalt(p, n, i):
    c = blend(paint(p, 0x17141b), paint(p, 0x3b3443), smooth(-0.3, 0.4, i['curv']) * 0.7 + 0.3 * noise(p * V(30, 90, 30))); c = blend(c, paint(p, 0x7d7090), smooth(0.35, 0.85, i['curv']) * 0.6); h = smooth(0.62, 0.3, i['ao']) * 0.85; c = c * (0.45 + 0.55 * i['ao'])[:, None]; return blend(c, blend(paint(p, 0xe0320a), paint(p, 0xffb03a), h), smooth(0.05, 0.5, h)), 0.36, h
def basalt_fine(p): return 0.0016 * (noise(p * V(40, 150, 40)) - 0.5) + 0.002 * (noise(p * 60) - 0.5)
ec, er = (0.057, 1.694, -0.1185), 0.0285
ef, el = eye(ec, er, 0xfff3b8, 0xffa01e, 0.0, 0.8, (-0.12, -0.12))
def lid(p): q = local(p, ec, turn(0, 0, -0.34)); s = np.abs(length(q) - er - 0.0032) - 0.0026; return smax(s, 0.0055 - q[:, 1], 0.003)
def lid_look(p, n, i): return paint(p, 0x2a2430) * (0.7 + 0.3 * i['ao'])[:, None], 0.4

# ---------------------------------------------------------------- body
def trunk(p):
    q = fold(p); d = melt(0.09, egg(p, (0, 1.335, 0.004), (0.262, 0.165, 0.184)), egg(p, (0, 1.10, 0.0), (0.15, 0.165, 0.126)), egg(p, (0, 0.98, 0.0), (0.17, 0.1, 0.142))); d = smin(d, limb(q, (0.05, 1.475, 0.03), (0.275, 1.418, 0.004), 0.104, 0.104), 0.06); d = smin(d, egg(q, (0.1, 1.335, -0.115), (0.105, 0.075, 0.07)), 0.04); return d
def body(p):
    q = fold(p); d = trunk(p)
    for y in (1.175, 1.105, 1.04): d = smin(d, egg(q, (0.05, y, -0.128), (0.045, 0.031, 0.026)), 0.012)
    return d - 0.006 * (clouds(p * 14) - 0.5)
def lane(p): f = (p - rig.sh) @ turn(rz=rig.spread); return f, -f[:, 1], np.arctan2(f[:, 0], f[:, 2])
def arm(p):
    f, t, a = lane(p); rad = np.interp(t, [-0.1, 0, 0.12, 0.23, 0.275, 0.36, 0.46, 0.56], [0.085, 0.12, 0.118, 0.094, 0.088, 0.112, 0.086, 0.062]).astype(F); d = (np.hypot(f[:, 0] - 0.004, f[:, 2]) - rad - 0.010 * (clouds(p * 13) - 0.5)) * 0.92; elbow = limb(f, (0, -0.275, 0.05), (0, -0.262, 0.105), 0.035, 0.008); d = smin(d, elbow, 0.02); return smax(smax(d, -t - 0.055, 0.05), t - 0.56, 0.02)
X = rig.hip
def leg(p):
    d = melt(0.04, limb(p, (X, 0.93, 0.0), (X + 0.018, 0.71, -0.004), 0.122, 0.114), limb(p, (X + 0.018, 0.71, -0.004), (X + 0.008, 0.5, -0.006), 0.112, 0.084)); d = smin(d, limb(p, (X + 0.008, 0.5, -0.006), (X + 0.006, 0.34, 0.016), 0.084, 0.094), 0.03); d = smin(d, limb(p, (X + 0.006, 0.34, 0.016), (X, 0.12, 0.004), 0.094, 0.066), 0.04); return smax(d - 0.008 * (clouds(p * 12) - 0.5), p[:, 1] - 0.97, 0.03)
def foot(p):
    q = p - V(X, 0, 0); d = melt(0.045, egg(q, (0.0, 0.055, -0.05), (0.082, 0.062, 0.125)), limb(q, (0, 0.08, 0.02), (0, 0.17, 0.004), 0.083, 0.082), egg(q, (0, 0.045, 0.055), (0.068, 0.05, 0.055)))
    for dx, l in ((-0.056, 0.118), (0.0, 0.142), (0.056, 0.114)): d = smin(d, brick(q, (dx * 1.05, 0.041, -l), (0.029, 0.034, 0.05), 0.018, turn(-0.1, -dx * 4)), 0.012)
    return smax(d, 0.001 - p[:, 1], 0.006)
def foot_heat(p, n, i): return smooth(0.026, 0.004, p[:, 1]) * 0.75 * smooth(0.35, 0.6, noise(p * 40))
def claws(p):
    out = np.full(len(p), 9.0, F)
    for dx, l in ((-0.056, 0.118), (0.0, 0.142), (0.056, 0.114)): out = np.minimum(out, limb(p, (X + dx * 1.12, 0.036, -l - 0.04), (X + dx * 1.3, 0.016, -l - 0.088), 0.022, 0.003))
    return smax(out, 0.002 - p[:, 1], 0.003)
def fist(p): return hand(rig, 1.45, BIG, 4, 0.9)(p)
def fist_heat(p, n, i): q = rig.hand(p) / BIG; return smooth(0.55, 0.25, i['ao']) * smooth(-0.06, -0.08, q[:, 1]) * 0.8

# ---------------------------------------------------------------- armor
def iron(p, n, i, trim=0.0):
    c = blend(paint(p, 0x17161c), paint(p, 0x4a4753), np.clip(0.35 + 0.5 * smooth(-0.5, 0.4, i['curv']) + 0.35 * (clouds(p * 26) - 0.5), 0, 1)); c = blend(c, paint(p, 0x9b97a8), smooth(0.35, 0.8, i['curv']) * 0.75); soot = smooth(0.55, 0.75, clouds(p * 9 + 3)); c = blend(c, paint(p, 0x0f0d11), soot * 0.45); g = blend(paint(p, 0x5b3212), paint(p, 0xd98d42), np.clip(0.4 + 0.6 * smooth(-0.4, 0.5, i['curv']) + 0.3 * (noise(p * 60) - 0.5), 0, 1)); return blend(c, g, trim + np.zeros(len(p), F)) * (0.5 + 0.5 * i['ao'])[:, None], 0.38 + 0.12 * noise(p * 60) - 0.06 * trim, np.full(len(p), 0.92, F)
def forged(p): return 0.0016 * (clouds(p * 55) - 0.5) - 0.0022 * smooth(0.62, 0.75, noise(p * 34 + 5))
CORE = V(0, 1.318, 0.0)
def plate_edge(p):
    """Below zero inside the outline of the breastplate."""
    q = fold(p); y = p[:, 1]; low = 1.205 + 0.28 * np.clip(q[:, 0] - 0.0, 0, 1) ** 1.2 - 0.035 * smooth(0.06, 0.0, q[:, 0]); neck_ = np.hypot(p[:, 0], (y - 1.52) * 0.95) - 0.108; arm_ = np.hypot(q[:, 0] - 0.33, (y - 1.36) * 0.75) - 0.115; return np.maximum(np.maximum(low - y, -neck_), np.maximum(-arm_, y - 1.485))
def chest(p):
    q = fold(p); e = plate_edge(p); t = trunk(p); d = smax(np.abs(t - 0.0235) - 0.0085, e, 0.006); d = smin(d, smax(np.abs(t - 0.0265) - 0.0115, np.abs(e + 0.009) - 0.0085, 0.004), 0.003); ridge = smax(np.abs(t - 0.031) - 0.010, np.maximum(np.abs(q[:, 0] * 0.8 - 0.14 * np.clip(p[:, 1] - 1.32, 0, 1) * 1.0 - 0.062 - 0.35 * np.clip(p[:, 1] - 1.35, 0, 1)) - 0.0065, np.maximum(1.355 - p[:, 1], e + 0.01)), 0.004); d = smin(d, np.where(p[:, 2] < 0, ridge, 9.0), 0.004)
    f = np.where(p[:, 2] < 0, np.hypot(p[:, 0], p[:, 1] - CORE[1]), 9.0); d = smax(d, -smax(f - 0.044, -(t - 0.0) - 0.05, 0.002), 0.004); rim = smax(np.abs(f - 0.052) - 0.0105, np.abs(t - 0.03) - 0.016, 0.005); return smin(d, rim, 0.004)
def rivets(p):
    out = np.full(len(p), 9.0, F)
    for c in RV: out = np.minimum(out, egg(p, c, (0.0075, 0.0075, 0.0055)))
    return out
def on_front(f, x, y, out=0.0, back=False):
    z = np.linspace(-0.36, 0.0, 700, dtype=F) * (-1 if back else 1); d = f(np.stack([0 * z + x, 0 * z + y, z], -1)); return V(x, y, float(z[np.argmax(d < 0)]) + (out if back else -out))
RV = [on_front(trunk, s * x, y, 0.034) for s in (-1, 1) for x, y in ((0.045, 1.238), (0.1, 1.253), (0.155, 1.284), (0.135, 1.445))]
def chest_look(p, n, i): e = plate_edge(p); f = np.where(p[:, 2] < 0, np.hypot(p[:, 0], p[:, 1] - CORE[1]), 9.0); return iron(p, n, i, np.clip(smooth(0.0195, 0.018, -e) + smooth(0.0635, 0.062, f), 0, 1))
def core(p):
    t = trunk(p); f = np.hypot(p[:, 0], p[:, 1] - CORE[1]); d = smax(f - 0.047, np.abs(t - 0.012) - 0.01, 0.004); return smax(d, p[:, 2], 0.001) - 0.006 * smooth(0.045, 0.0, f) * (p[:, 2] < 0)
def core_look(p, n, i): f = np.hypot(p[:, 0], p[:, 1] - CORE[1]); a = np.arctan2(p[:, 1] - CORE[1], p[:, 0]); h = np.clip(0.55 + 0.45 * np.sin(a * 5 + f * 160) * smooth(0.0, 0.02, f) + 0.6 * smooth(0.022, 0.0, f), 0.25, 1); return blend(paint(p, 0xe0320a), paint(p, 0xffd060), h), 0.5, h
def grille(p):
    t = trunk(p); out = np.full(len(p), 9.0, F)
    for k in (-1, 0, 1): out = np.minimum(out, smax(np.abs(p[:, 0] - k * 0.0235) - 0.0042, np.abs(t - 0.031) - 0.0045, 0.002))
    return smax(smax(out, np.hypot(p[:, 0], p[:, 1] - CORE[1]) - 0.049, 0.002), p[:, 2], 0.001)
def lames(p):
    """Three bands around his waist, each tucked under the one above."""
    out = np.full(len(p), 9.0, F); t = trunk(p)
    for k, y in enumerate((1.165, 1.105, 1.045)):
        v = p[:, 1] - y + 0.022 * smooth(0.12, 0.0, np.abs(p[:, 0])) * (p[:, 2] < 0); o = 0.019 - 0.12 * v; band = smax(np.abs(t - o) - 0.0062, np.abs(v) - 0.037, 0.004); out = np.minimum(out, band)
    return out
def lames_look(p, n, i):
    tr = np.zeros(len(p), F)
    for y in (1.165, 1.105, 1.045): v = p[:, 1] - y + 0.022 * smooth(0.12, 0.0, np.abs(p[:, 0])) * (p[:, 2] < 0); tr = np.maximum(tr, smooth(0.0065, 0.0055, np.abs(v + 0.0315)))
    return iron(p, n, i, tr)
SC = rig.sh + V(0.022, 0.022, 0.0)
def shoulder(p):
    out = None
    for k, (dy, r, cut) in enumerate(((0.0, 1.0, 0.012), (-0.034, 0.95, -0.042), (-0.07, 0.885, -0.086))):
        q = local(p, SC, turn(rz=0.42)); s = egg(q, (0.0, dy * 0.4, 0), (0.15 * r + 0.012 * (k == 0), 0.136 * r, 0.156 * r)); d = smax(np.abs(s) - 0.0075, cut - q[:, 1] + 0.10 * np.clip(np.abs(q[:, 2]), 0, 1), 0.006); lip = smax(np.abs(s) - 0.0125, np.abs(q[:, 1] - cut - 0.10 * np.clip(np.abs(q[:, 2]), 0, 1) - 0.009) - 0.0085, 0.004); d = smin(d, lip, 0.003); d = smax(d, -q[:, 0] - 0.085, 0.006); out = d if out is None else np.minimum(out, d)
    return out
def shoulder_look(p, n, i):
    tr = np.zeros(len(p), F); q = local(p, SC, turn(rz=0.42))
    for dy, r, cut in ((0.0, 1.0, 0.012), (-0.034, 0.95, -0.042), (-0.07, 0.885, -0.086)): tr = np.maximum(tr, smooth(0.0095, 0.0085, np.abs(q[:, 1] - cut - 0.10 * np.clip(np.abs(q[:, 2]), 0, 1) - 0.009)))
    return iron(p, n, i, tr)
def spikes(p):
    R = turn(rz=0.42); out = np.full(len(p), 9.0, F)
    for x, z, l, r, lean in ((0.035, -0.052, 0.1, 0.0255, 0.1), (0.055, 0.004, 0.135, 0.031, 0.2), (0.03, 0.058, 0.105, 0.027, 0.15), (0.095, -0.03, 0.065, 0.02, 0.5), (0.1, 0.035, 0.07, 0.021, 0.55)): a = SC + R @ V(x, 0.075 - 3.5 * x * x, z); d_ = R @ V(0.25 + lean, 1, z * 3); d_ = d_ / length(d_); out = np.minimum(out, column(p, a, a + d_ * l * 1.05, r, 0.45 * np.sign(z + 0.01)))
    return out
def bracer(p):
    f, t, a = lane(p); r = np.hypot(f[:, 0], f[:, 2]); R = np.interp(t, [0.3, 0.36, 0.48, 0.52], [0.138, 0.126, 0.094, 0.097]).astype(F); d = smax(np.abs(r - R) - 0.0075, np.abs(t - 0.41) - 0.098, 0.004); d = smin(d, smax(np.abs(r - R - 0.003) - 0.0105, np.minimum(np.abs(t - 0.32), np.abs(t - 0.498)) - 0.0095, 0.004), 0.003); fin = np.full(len(p), 9.0, F)
    for k in range(3): fin = np.minimum(fin, column(f, (0.092, -0.345 - 0.052 * k, 0.0), (0.168 - 0.014 * k, -0.33 - 0.052 * k, 0.012), 0.0165 - 0.002 * k, 0.4))
    return smin(d, fin, 0.003)
def bracer_look(p, n, i): f, t, a = lane(p); return iron(p, n, i, np.clip(smooth(0.0105, 0.0095, np.minimum(np.abs(t - 0.32), np.abs(t - 0.498))), 0, 1) * (np.hypot(f[:, 0], f[:, 2]) < 0.15))
def belt(p):
    t = trunk(p); d = smax(np.abs(t - 0.018) - 0.0125, np.abs(p[:, 1] - 0.985) - 0.0285, 0.007); z = on_front(trunk, 0, 0.985)[2]; h = np.maximum(np.maximum(np.abs(p[:, 1] - 0.982), np.abs(0.5 * (p[:, 1] - 0.982) + 0.866 * p[:, 0])), np.abs(0.5 * (p[:, 1] - 0.982) - 0.866 * p[:, 0])); b1 = smax(h - 0.054, np.abs(p[:, 2] - z + 0.031) - 0.0135, 0.005); b1 = smax(b1, -smax(h - 0.039, p[:, 2] - z + 0.034, 0.003), 0.003); return np.minimum(d, b1)
def belt_look(p, n, i):
    z = on_front(trunk, 0, 0.985)[2]; h = np.maximum(np.maximum(np.abs(p[:, 1] - 0.982), np.abs(0.5 * (p[:, 1] - 0.982) + 0.866 * p[:, 0])), np.abs(0.5 * (p[:, 1] - 0.982) - 0.866 * p[:, 0])); on = (h < 0.056) & (p[:, 2] < z - 0.012); c, r, m = iron(p, n, i, (h > 0.0375) * 1.0); L = cloth(0x4a2c1c, 0x140a06, 0.62, 0.16, 0.16)(p, n, i); c = blend(L[0], c, on * 1.0); return c, np.where(on, r, L[1]), on * 0.92
def gem(p):
    z = on_front(trunk, 0, 0.985)[2]; u, v = p[:, 0], p[:, 1] - 0.982; cone = np.maximum(np.abs(u) - 0.006 - 0.62 * np.clip(0.016 - v, 0, 1), np.maximum(v - 0.016, -v - 0.02)); return smax(cone, np.abs(p[:, 2] - z + 0.034) - 0.006, 0.002)
def skirt(p):
    out = None
    for a0, w, l in ((0.62, 0.085, 0.17), (1.45, 0.095, 0.185), (2.35, 0.09, 0.17)):
        c = V(np.sin(a0) * 0.2, 0.965, -np.cos(a0) * 0.175); q = local(p, c, turn(0, -a0, 0)); y = -q[:, 1]; bend_ = q[:, 2] + 0.02 + 0.26 * y - 2.2 * q[:, 0] ** 2; point = l + 0.028 - 0.6 * np.abs(q[:, 0]); d = smax(np.abs(bend_) - 0.0068, np.maximum(np.abs(q[:, 0]) - w * (0.86 + 0.6 * y), np.maximum(-y - 0.01, y - point)), 0.005); lip = smax(np.abs(bend_) - 0.0112, np.maximum(np.abs(np.maximum(np.abs(q[:, 0]) - w * (0.86 + 0.6 * y), y - point) + 0.009) - 0.0075, -y), 0.004); d = smin(d, lip, 0.003); out = d if out is None else np.minimum(out, d)
    return out
def skirt_look(p, n, i):
    tr = np.zeros(len(p), F); best = np.full(len(p), 9.0, F)
    for a0, w, l in ((0.62, 0.085, 0.17), (1.45, 0.095, 0.185), (2.35, 0.09, 0.17)):
        c = V(np.sin(a0) * 0.2, 0.965, -np.cos(a0) * 0.175); q = local(p, c, turn(0, -a0, 0)); y = -q[:, 1]; b_ = np.abs(q[:, 2] + 0.02 + 0.26 * y - 2.2 * q[:, 0] ** 2) + np.clip(np.abs(q[:, 0]) - w * 1.05, 0, 1) * 3; e = np.maximum(np.abs(q[:, 0]) - w * (0.86 + 0.6 * y), y - (l + 0.028 - 0.6 * np.abs(q[:, 0]))); on = b_ < best; best = np.where(on, b_, best); tr = np.where(on, smooth(0.0175, 0.0165, -e) * (y > 0), tr)
    return iron(p, n, i, tr)
def skirt_bones(p): k = 0.6 * smooth(0.97, 0.85, p[:, 1]); return dict(hips=1 - k, thighR=k)
def greave(p):
    t = leg(p); a = np.arctan2(p[:, 0] - X, -(p[:, 2] - 0.0)); e = np.maximum(np.maximum(0.125 - p[:, 1], p[:, 1] - 0.375 - 0.055 * np.cos(a)), (np.abs(a) - 1.62) * 0.09); d = smax(np.abs(t - 0.0155) - 0.0068, e, 0.005); d = smin(d, smax(np.abs(t - 0.0185) - 0.0105, np.abs(e + 0.0085) - 0.008, 0.004), 0.003); shin = smax(np.abs(p[:, 0] - X) - 0.012 - 0, np.maximum(np.abs(t - 0.026) - 0.012, e + 0.012), 0.006); d = smin(d, np.where(p[:, 2] < 0, shin, 9.0), 0.008); c = V(X + 0.008, 0.505, -0.082); k = egg(p, c, (0.074, 0.078, 0.046)); k = smax(k, -egg(p, c + V(0, 0, 0.022), (0.072, 0.076, 0.046)), 0.004); sp = column(p, c + V(0, 0.0, -0.03), c + V(0, 0.022, -0.105), 0.023, 0.3); return np.minimum(d, smin(k, sp, 0.005))
def greave_look(p, n, i):
    a = np.arctan2(p[:, 0] - X, -(p[:, 2] - 0.0)); e = np.maximum(np.maximum(0.125 - p[:, 1], p[:, 1] - 0.375 - 0.055 * np.cos(a)), (np.abs(a) - 1.62) * 0.09); c = V(X + 0.008, 0.505, -0.082); r = np.hypot((p[:, 0] - c[0]) / 0.074, (p[:, 1] - c[1]) / 0.078); return iron(p, n, i, np.where(p[:, 1] > 0.432, smooth(0.8, 0.83, r), smooth(0.018, 0.017, -e) * (p[:, 1] < 0.45)))
def greave_bones(p): k = smooth(0.45, 0.5, p[:, 1]); return dict(shinR=1 - 0.5 * k, thighR=0.5 * k)
def ridge(p):
    """Basalt that grows out of his back."""
    out = np.full(len(p), 9.0, F)
    for x, y, l, r, s in ((0.0, 1.44, 0.15, 0.036, 0.4), (-0.062, 1.42, 0.11, 0.031, -0.3), (0.064, 1.41, 0.125, 0.032, 0.3), (0.0, 1.355, 0.12, 0.034, -0.4), (-0.055, 1.33, 0.085, 0.028, 0.3), (0.058, 1.325, 0.075, 0.029, 0.2), (0.0, 1.27, 0.08, 0.029, 0.3)): out = np.minimum(out, column(p, (x, y - 0.03, 0.12), (x * 1.5, y + 0.045 + l * 0.35, 0.17 + l), r, s))
    return out

b = lambda *u: (lambda p: rig.weights(p, u))
pieces = [
    Piece('head', head, ((-0.22, 1.42, -0.2), (0.22, 1.9, 0.2)), rock(17, 3, mouth_heat), b('head', 'neck', 'chest'), 3300, rock_fine(17, 3), 'lava', cell=0.0045, res=1.4),
    Piece('teeth', teeth, ((-0.1, 1.57, -0.165), (0.1, 1.66, -0.09)), tooth_look, only('head'), 420, None, 'skin', cell=0.0022, res=0.7),
    Piece('crown', crown, ((-0.24, 1.75, -0.22), (0.24, 2.09, 0.25)), basalt, only('head'), 1000, basalt_fine, 'lava', cell=0.0075, res=0.8),
    Piece('eye', ef, ((0.02, 1.655, -0.155), (0.095, 1.73, -0.08)), el, sided('eye'), 180, None, 'glow', True, 0.003, 1.6),
    Piece('lid', lid, ((0.015, 1.65, -0.16), (0.1, 1.735, -0.075)), lid_look, sided('lid'), 160, None, 'plain', True, 0.0018, 0.8),
    Piece('body', body, ((-0.4, 0.86, -0.22), (0.4, 1.57, 0.22)), rock(11, 1), b('body', 'arms'), 2100, rock_fine(11, 1, 0.009), 'lava', cell=0.0065, res=0.85),
    Piece('ridge', ridge, ((-0.15, 1.2, 0.08), (0.15, 1.58, 0.35)), basalt, only('chest'), 520, basalt_fine, 'lava', cell=0.0085, res=0.6),
    Piece('chest', chest, ((-0.31, 1.13, -0.27), (0.31, 1.52, 0.23)), chest_look, only('chest'), 2300, forged, 'plain', cell=0.0045, res=0.95),
    Piece('core', core, ((-0.055, 1.26, -0.23), (0.055, 1.38, -0.12)), core_look, only('chest'), 200, None, 'lava', cell=0.004, res=0.9),
    Piece('grille', grille, ((-0.055, 1.26, -0.25), (0.055, 1.38, -0.15)), lambda p, n, i: iron(p, n, i), only('chest'), 260, None, 'plain', cell=0.0028, res=0.6),
    Piece('rivets', rivets, ((-0.18, 1.22, -0.26), (0.18, 1.46, -0.08)), lambda p, n, i: iron(p, n, i, np.ones(len(p), F)), only('chest'), 420, None, 'plain', cell=0.0026, res=0.4),
    Piece('lames', lames, ((-0.24, 0.98, -0.2), (0.24, 1.22, 0.2)), lames_look, b('body'), 1300, forged, 'plain', cell=0.0045, res=0.75),
    Piece('arm', arm, ((0.13, 0.88, -0.17), (0.78, 1.58, 0.18)), rock(13, 6), b('arms', 'body'), 1300, rock_fine(13, 6, 0.0085), 'lava', True, 0.006, 0.85),
    Piece('shoulder', shoulder, ((0.15, 1.27, -0.19), (0.54, 1.65, 0.19)), shoulder_look, lambda p: dict(armR=np.full(len(p), 0.55, F), chest=np.full(len(p), 0.45, F)), 1500, forged, 'plain', True, 0.0045, 0.85),
    Piece('spikes', spikes, ((0.2, 1.44, -0.17), (0.56, 1.78, 0.18)), basalt, lambda p: dict(armR=np.full(len(p), 0.55, F), chest=np.full(len(p), 0.45, F)), 420, basalt_fine, 'lava', True, 0.0045, 0.6),
    Piece('bracer', bracer, ((0.4, 0.92, -0.16), (0.8, 1.35, 0.16)), bracer_look, b('arms'), 900, forged, 'plain', True, 0.0045, 0.8),
    Piece('fist', fist, ((0.44, 0.74, -0.15), (0.88, 1.15, 0.13)), rock(26, 9, fist_heat), hand_bones(rig, BIG), 1200, rock_fine(26, 9, 0.004), 'lava', True, 0.003, 0.9),
    Piece('belt', belt, ((-0.23, 0.92, -0.22), (0.23, 1.045, 0.2)), belt_look, b('hips'), 900, forged, 'canvas', cell=0.004, res=0.75),
    Piece('gem', gem, ((-0.035, 0.955, -0.21), (0.035, 1.005, -0.17)), lambda p, n, i: (blend(paint(p, 0xe0320a), paint(p, 0xffc850), smooth(0.965, 1.0, p[:, 1])), 0.4, 0.4 + 0.6 * smooth(0.965, 1.0, p[:, 1])), b('hips'), 100, None, 'lava', cell=0.0022, res=0.6),
    Piece('skirt', skirt, ((0.0, 0.72, -0.3), (0.32, 1.0, 0.3)), skirt_look, skirt_bones, 1000, forged, 'plain', True, 0.0045, 0.75),
    Piece('leg', leg, ((X - 0.15, 0.03, -0.14), (X + 0.16, 1.0, 0.15)), rock(12, 12), lambda p: (lambda k1: dict(thighR=1 - k1, shinR=k1))(smooth(0.545, 0.445, p[:, 1])), 1100, rock_fine(12, 12, 0.0085), 'lava', True, 0.006, 0.75),
    Piece('greave', greave, ((X - 0.13, 0.1, -0.22), (X + 0.15, 0.62, 0.13)), greave_look, greave_bones, 1200, forged, 'plain', True, 0.0045, 0.75),
    Piece('foot', foot, ((X - 0.12, -0.005, -0.21), (X + 0.12, 0.26, 0.13)), rock(17, 15, foot_heat), foot_bones, 900, rock_fine(17, 15, 0.006), 'lava', True, 0.0045, 0.8),
    Piece('claws', claws, ((X - 0.12, 0.0, -0.25), (X + 0.12, 0.065, -0.12)), lambda p, n, i: basalt(p, n, {**i, 'ao': np.maximum(i['ao'], 0.7)}), only('footR'), 240, None, 'plain', True, 0.003, 0.5),
]
for q in pieces:
    if q.tris > 400: q.tris = int(q.tris * 0.76)
hero = Hero('inferno', rig, pieces)
if __name__ == '__main__':
    import sys
    hero.make(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 1024, int(sys.argv[3]) if len(sys.argv) > 3 else 1)
