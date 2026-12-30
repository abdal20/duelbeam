"""Mr. Freeze: a king penguin who never leaves the house without a tailcoat, gold and sunglasses."""
from parts import *

rig = Rig(shoulder=0.226, high=0.242, hip=0.108, neck=0.35, arm=0.27, fore=0.26, spread=40, knuckle=0.12, pit=0.175, eye=(0.064, 1.765, -0.128), jaw=(0, 1.775, -0.15), back=(0, 1.0, 0.17), tip=(0, 0.74, 0.235), sway='tail', prop='shades')
INK, WHITE, GOLD, AMBER, ICE = 0x15171f, 0xf7f5ee, 0xe9b248, 0xffa51f, 0x7fd0f2
BIG = 1.2

def front(f, x, y, out=0.0, back=False):
    z = np.linspace(-0.36, 0.05, 700, dtype=F) * (-1 if back else 1); d = f(np.stack([0 * z + x, 0 * z + y, z], -1)); return V(x, y, float(z[np.argmax(d < 0)]) + (out if back else -out))
def facing(f, c, e=0.004):
    g = V(*[float(f((V(*c) + V(*(k * e)))[None])[0] - f((V(*c) - V(*(k * e)))[None])[0]) for k in np.eye(3)]); g /= length(g); x = np.cross(V(0, 1, 0), -g); x /= length(x); y = np.cross(-g, x); return np.stack([x, y, -g], -1).astype(F)

# ---------------------------------------------------------------- head
def skull(p):
    q = fold(p); d = melt(0.07, egg(p, (0, 1.77, 0.012), (0.158, 0.14, 0.158)), egg(q, (0.078, 1.705, -0.03), (0.094, 0.08, 0.105)), limb(p, (0, 1.64, 0.018), (0, 1.44, 0.012), 0.108, 0.134)); return d
def head(p):
    q = fold(p); d = skull(p); d = smin(d, egg(p, (0, 1.712, -0.12), (0.055, 0.046, 0.05)), 0.03)
    d = smin(d, limb(q, (0.022, 1.816, -0.118), (0.106, 1.834, -0.082), 0.0125, 0.009), 0.022); d = smax(d, -egg(q, (0.064, 1.765, -0.15), (0.037, 0.034, 0.03)), 0.012)
    for x, z, h, r, l in ((0.0, -0.09, 0.05, 0.02, 0.13), (0.026, -0.07, 0.034, 0.018, 0.12), (-0.026, -0.072, 0.038, 0.018, 0.125), (0.012, -0.02, 0.052, 0.02, 0.14), (-0.014, -0.02, 0.046, 0.02, 0.15), (0.044, -0.03, 0.014, 0.017, 0.12), (-0.044, -0.03, 0.016, 0.017, 0.12)): d = smin(d, rope(p, [(x, 1.888 - abs(x) * 0.5, z), (x * 1.15, 1.903 + h * 0.55 - abs(x) * 0.5, z + l * 0.45), (x * 1.5, 1.893 + h - abs(x) * 0.6, z + l)], [r * 0.55, r * 0.85, 0.0015], 9, 0.006), 0.016)
    return d
def plumes(p, k=1.0):
    a = np.arctan2(p[:, 0], -p[:, 2] + 0.02); v = p[:, 1] * 58 * k + 1.3 * noise(p * 17) + 0.5 * np.sin(a * 9); r = np.floor(v); u = a * 13 * k + 0.5 * (r % 2) + 0.9 * noise(p * 14 + 3); fu, fv = u % 1 - 0.5, v % 1; return smooth(1.0, 0.25, np.hypot(fu * 1.9, (1 - fv) * 1.0)) * (0.75 + 0.25 * np.sin(fu * 30))
    a = np.arctan2(p[:, 0], -p[:, 2] + 0.02); v = p[:, 1] * 40 * k; r = np.floor(v); u = a * 12 * k + 0.5 * (r % 2) + 0.25 * noise(p * 20); fu, fv = u % 1 - 0.5, v % 1; return np.clip(1 - np.hypot(fu * 1.5, (1 - fv) * 0.9), 0, 1)
def head_fine(p): far = smooth(-0.14, -0.08, p[:, 2] + 0.3 * np.abs(p[:, 0])); return 0.0017 * plumes(p) * (0.2 + 0.8 * far) + 0.0016 * (noise(p * V(210, 38, 210)) - 0.5)
def patch(p):
    """The golden teardrop behind each cheek that runs into the collar."""
    q = fold(p); a = np.arctan2(q[:, 0], -q[:, 2] + 0.01); y = p[:, 1] + 0.006 * (noise(p * V(60, 30, 60)) - 0.5); w = 0.42 * np.clip((1.775 - y) / 0.06, 0, 1) ** 0.55 * (0.72 + 0.28 * smooth(1.60, 1.69, y)); return smooth(0.03, -0.03, np.abs(a - 1.42 + 0.9 * np.clip(1.70 - y, 0, 0.3) * 1.6) - w) * smooth(1.78, 1.765, y)
def head_look(p, n, i):
    t = smooth(0.1, 0.8, i['fine'] / 0.0018); c = blend(paint(p, 0x0c0e15), paint(p, 0x2a3040), 0.25 + 0.55 * t); c = blend(c, paint(p, 0x4b6a92), smooth(0.2, 0.9, n[:, 1]) * 0.28)
    g = blend(paint(p, 0xffd35c), paint(p, 0xff8a14), smooth(1.62, 1.75, p[:, 1]) * 0.9) * (0.82 + 0.25 * t)[:, None]; c = blend(c, g, patch(p)); a = np.abs(np.arctan2(p[:, 0], -p[:, 2] + 0.01)); bib = smooth(0.9, 0.75, a + 0.05 * noise(p * 40)) * smooth(1.63, 1.605, p[:, 1]) ; c = blend(c, blend(paint(p, WHITE), paint(p, 0xffd27a), smooth(1.55, 1.62, p[:, 1])) * (0.88 + 0.14 * t)[:, None], bib)
    q = fold(p); ringe = smooth(0.044, 0.038, np.hypot(q[:, 0] - 0.064, p[:, 1] - 1.765)) * smooth(-0.09, -0.11, p[:, 2]); c = blend(c, paint(p, 0x3c4356), ringe * 0.8); return c * (0.68 + 0.32 * smooth(-0.8, 0.0, i['curv']))[:, None], 0.52
LIP = lambda x, z: 1.699 + 0.024 * smooth(-0.2, -0.115, z) - 0.006 * smooth(-0.24, -0.3, z) + 0.1 * x * smooth(-0.26, -0.14, z)
def beak(p):
    q = fold(p); up = rope(p, [(0, 1.73, -0.105), (0, 1.735, -0.18), (0, 1.724, -0.26), (0, 1.698, -0.318)], [0.052, 0.037, 0.022, 0.0045], 14, 0.006); up = smax(up, np.abs(p[:, 0]) - 0.047 - 0.12 * (p[:, 2] + 0.12), 0.01); up = smax(up, LIP(p[:, 0], p[:, 2]) + 0.0012 - p[:, 1], 0.005)
    lo = rope(p, [(0, 1.7, -0.105), (0, 1.697, -0.18), (0, 1.699, -0.25), (0, 1.698, -0.288)], [0.034, 0.0185, 0.0085, 0.002], 14, 0.006); lo = smax(lo, p[:, 1] - LIP(p[:, 0], p[:, 2]) + 0.0014, 0.004); d = np.minimum(up, lo); return smax(d, -egg(q, (0.021, 1.748, -0.185), (0.0045, 0.0035, 0.013), turn(0.1, 0.2)), 0.002)
def beak_look(p, n, i):
    low = smooth(0.001, -0.001, p[:, 1] - LIP(p[:, 0], p[:, 2])); c = blend(paint(p, 0x1b1c26), paint(p, 0x3b3f52), smooth(0.2, 0.9, n[:, 1])); stripe = low * smooth(-0.262, -0.225, p[:, 2]); c = blend(c, blend(paint(p, 0xff6a2c), paint(p, 0xffb24a), smooth(-0.25, -0.12, p[:, 2])), stripe); return c * (0.6 + 0.4 * i['ao'])[:, None], 0.2
ec, er = (0.064, 1.765, -0.118), 0.031
ef, el = eye(ec, er, 0x9c5a18, 0xf6f2ea, 0.42, 0.7, (-0.05, -0.04))
def lid(p):
    q = local(p, ec, turn(0, 0, -0.12)); s = np.abs(length(q) - er - 0.003) - 0.0022; return smax(s, 0.0035 - q[:, 1], 0.003)
def lid_look(p, n, i): return paint(p, 0x3a4152) * (0.7 + 0.3 * i['ao'])[:, None], 0.6

# ---- sunglasses, on their own bone so he can look over them
LC, LR = V(0.0715, 1.77, -0.177), turn(0.1, -0.33, -0.07)
def lens2(q): 
    x, y = q[:, 0], q[:, 1]; w = 0.058 - 0.32 * np.clip(-y, 0, 1); return smax(smax(np.abs(x + 0.10 * y) - w, np.abs(y + 0.004) - 0.0415, 0.034), y - 0.028 - 0.1 * x, 0.012)
def bend_(q): return q[:, 2] - 2.6 * q[:, 0] ** 2
def shades(p):
    q = local(fold(p), LC, LR); s = lens2(q); lens = smax(s + 0.003, np.abs(bend_(q)) - 0.0024, 0.0015); rim = np.hypot(s, bend_(q)) - 0.0036; top = smax(smax(np.abs(q[:, 1] - 0.0285 - 0.1 * q[:, 0]) - 0.0088, np.abs(bend_(q)) - 0.0075, 0.004), np.abs(q[:, 0]) - 0.064, 0.005); d = np.minimum(np.minimum(lens, rim), top)
    f = fold(p); d = np.minimum(d, rope(f, [(0.0, 1.802, -0.1945), (0.012, 1.801, -0.193), (0.026, 1.797, -0.187)], 0.0062, 6)); d = np.minimum(d, rope(f, [(0.0, 1.784, -0.193), (0.014, 1.781, -0.191), (0.026, 1.775, -0.185)], 0.003, 6)); arm_ = rope(f, [(0.12, 1.797, -0.147), (0.152, 1.797, -0.1), (0.169, 1.79, -0.02), (0.163, 1.77, 0.045)], [0.0075, 0.0078, 0.0068, 0.005], 12); return np.minimum(d, arm_)
def shades_look(p, n, i):
    q = local(fold(p), LC, LR); s = lens2(q); L = smooth(-0.0022, -0.0034, s) * smooth(0.0052, 0.004, np.abs(bend_(q))); g = blend(paint(p, 0x3c6d96), paint(p, 0x05070d), smooth(-0.036, 0.012, q[:, 1])); streak = smooth(0.006, 0.0035, np.abs(q[:, 0] + 0.55 * q[:, 1] - 0.012)) + smooth(0.0026, 0.0014, np.abs(q[:, 0] + 0.55 * q[:, 1] - 0.024)); g = blend(g, paint(p, 0xbfe6ff), np.clip(streak, 0, 1) * 0.42); bar = np.clip(smooth(0.019, 0.0205, q[:, 1] - 0.1 * q[:, 0]) + (fold(p)[:, 0] > 0.128) + 0.0, 0, 1) * (1 - L); hinge = smooth(0.0035, 0.0025, np.abs(fold(p)[:, 0] - 0.139)) * bar; bar = bar * (1 - hinge); c = blend(paint(p, GOLD) * (0.7 + 0.3 * i['ao'])[:, None], g, L); c = blend(c, paint(p, 0x0d0f15), bar); return c, 0.2 - 0.15 * L - 0.08 * bar, (1 - L) * (1 - bar)

# ---------------------------------------------------------------- shirt, waistcoat, bow tie
def trunk(p):
    q = fold(p); d = melt(0.12, egg(p, (0, 1.30, 0.0), (0.172, 0.16, 0.135)), egg(p, (0, 1.06, -0.022), (0.23, 0.195, 0.212))); return smin(d, limb(q, (0.05, 1.40, 0.012), (0.2, 1.382, 0.004), 0.07, 0.072), 0.055)
def shirt(p):
    d = smin(trunk(p) - 0.002, limb(p, (0, 1.48, 0.01), (0, 1.36, 0.0), 0.138, 0.125), 0.02); return smax(smax(d, 1.12 - p[:, 1], 0.004), p[:, 1] - 1.47 + 1.0 * np.clip(p[:, 2], 0, 1), 0.004)
def collar(p):
    r = np.hypot(p[:, 0], p[:, 2] - 0.01) - 0.1455 + 0.16 * (p[:, 1] - 1.49); band = smax(np.abs(r) - 0.004, np.abs(p[:, 1] - 1.488 - 0.12 * p[:, 2]) - 0.028, 0.003); q = fold(p); band = smax(band, smax(0.012 - q[:, 0], p[:, 2], 0.001), 0.003)
    wing = brick(q, (0.044, 1.489, -0.1455), (0.0235, 0.0175, 0.0028), 0.002, turn(0.42, -0.3, -0.62)); return np.minimum(band, wing)
def shirt_fine(p): return -0.0015 * smooth(0.0022, 0.0006, np.abs((np.abs(p[:, 0]) - 0.02) % 0.0125 - 0.00625)) * (np.abs(p[:, 0]) > 0.017) * (p[:, 2] < 0) + 0.0008 * (clouds(p * 50) - 0.5)
LINEN = cloth(WHITE, 0x7f8aa0, 0.72, 0.05, 0.05)
STUDS = [front(shirt, 0, y, 0.0015) for y in (1.365, 1.318, 1.271)]
def studs(p):
    out = np.full(len(p), 9.0, F)
    for c in STUDS: out = np.minimum(out, egg(p, c, (0.0075, 0.0075, 0.005)))
    return out
def vest(p):
    d = smax(trunk(p) - 0.0095, -(trunk(p) - 0.002), 0.003); v = 0.026 + 0.42 * np.clip(p[:, 1] - 1.155, 0, 1); d = smax(d, -np.where(p[:, 2] < 0.03, smax(np.abs(p[:, 0]) - v, 1.15 - p[:, 1], 0.006), 9.0), 0.004); d = smax(d, p[:, 1] - 1.36, 0.004); low = 0.905 + 0.35 * np.clip(np.abs(p[:, 0]) - 0.0, 0, 0.2) ; return smax(smax(d, low - p[:, 1], 0.004), p[:, 2] - 0.02, 0.004)
def vest_look(p, n, i):
    c, r = cloth(0x1f3f63, 0x0a1626, 0.38, 0.06, 0.08)(p, n, i); u, v = p[:, 0] / 0.031, p[:, 1] / 0.045; u = u + 0.5 * (np.floor(v) % 2); a, b_ = u % 1 - 0.5, v % 1 - 0.5; h = np.hypot(a, b_ * 1.45); an = np.arctan2(b_ * 1.45, a); flake = np.maximum(smooth(0.05, 0.02, np.abs(np.sin(an * 3)) * h) * smooth(0.36, 0.32, h), smooth(0.035, 0.015, np.abs(h - 0.2)) * 0.7); c = blend(c, paint(p, ICE), flake * 0.75); edge = smooth(0.0045, 0.0025, np.abs(p[:, 0])) * (p[:, 1] < 1.16) * (p[:, 2] < 0); return c * (1 - 0.5 * edge)[:, None], r - 0.1 * flake
VB = [front(vest, 0.0125, y, 0.001) for y in (1.128, 1.08, 1.03, 0.98)]
def buttons(p):
    out = np.full(len(p), 9.0, F)
    for c in VB: out = np.minimum(out, disc(p, c, 0.0095, 0.004, 0.003, turn(np.pi / 2)))
    return out
def bow(p):
    q = fold(p); c = V(0, 1.437, -0.158); w = local(q, c + V(0.047, 0.0, 0.007), turn(0, -0.32)); h = 0.013 + 0.55 * np.clip(w[:, 0] + 0.045, 0, 1) * 0.42; d = smax(smax(np.abs(w[:, 1]) - h, np.abs(w[:, 0]) - 0.043, 0.012), np.abs(w[:, 2]) - 0.0135 - 0.004 * np.sin(w[:, 1] * 260) * smooth(0.02, -0.04, w[:, 0]), 0.012); return np.minimum(d, brick(p, c + V(0, 0, -0.004), (0.0135, 0.0165, 0.0145), 0.008))
def satin(c, d): return cloth(c, d, 0.42, 0.04, 0.12)
def bow_look(p, n, i): return satin(ICE, 0x1d4f78)(p, n, i)

# ---------------------------------------------------------------- tailcoat
def opening(p): y = p[:, 1]; return np.abs(p[:, 0]) - np.interp(y, [0.90, 0.98, 1.08, 1.16, 1.30, 1.42], [0.21, 0.135, 0.07, 0.072, 0.098, 0.112]).astype(F)
def coat(p):
    q = fold(p); pull = 0.006 * np.abs(np.sin((q[:, 0] * 0.8 + p[:, 1]) * 44)) * smooth(0.12, 0.19, q[:, 0]) * smooth(0.1, 0.03, np.abs(p[:, 1] - 1.26)); d = trunk(p) - 0.0185 - pull - 0.004 * (clouds(p * 12) - 0.5); d = smax(d, -(trunk(p) - 0.0105), 0.004); op = np.where(p[:, 2] < 0.03, opening(p), 1.0); d = smax(d, -op, 0.005)
    d = smax(d, 0.93 - p[:, 1], 0.006); lap = smax(np.abs(trunk(p) - 0.0215) - 0.0052, np.maximum(-op - 0.001, op - LAPEL(p)), 0.004); lap = smax(lap, np.maximum(1.075 - p[:, 1], p[:, 2] - 0.02), 0.004); d = smin(d, lap, 0.0025)
    col = smax(np.abs(np.hypot(p[:, 0], (p[:, 2] - 0.012)) - 0.156 - 0.25 * (1.465 - p[:, 1])) - 0.007, np.abs(p[:, 1] - 1.438 - 0.12 * p[:, 2]) - 0.05, 0.005); return smin(d, smax(col, -p[:, 2] - 0.03, 0.01), 0.006)
def LAPEL(p): y = p[:, 1]; return np.interp(y, [1.07, 1.14, 1.27, 1.345, 1.36, 1.43], [0.004, 0.030, 0.056, 0.066, 0.046, 0.040]).astype(F)
def coat_fine(p): return seam(np.where(p[:, 2] > 0, np.abs(p[:, 0]), 1.0), 0.0018, 0.0028) + seam(np.where(p[:, 2] > 0, np.abs(np.abs(p[:, 0]) - 0.075 - 0.25 * np.clip(p[:, 1] - 1.1, 0, 1)), 1.0), 0.0015, 0.0025) + 0.0009 * (clouds(p * 46) - 0.5) + stitches(p, np.where(p[:, 2] < 0.02, opening(p) - LAPEL(p) - 0.006, 1), p[:, 1], 0.009, 0.0009, 0.0004)
WOOL = cloth(0x2a3045, 0x0b0e18, 0.8, 0.12, 0.16)
def coat_look(p, n, i):
    c, r = WOOL(p, n, i); op = np.where(p[:, 2] < 0.02, opening(p), 9.0); L = smooth(0.001, -0.001, op - LAPEL(p)) * (p[:, 1] > 1.077) * smooth(0.0185, 0.0205, trunk(p)); neck_ = smooth(0.175, 0.17, np.hypot(p[:, 0], p[:, 2])) * (p[:, 1] > 1.418); L = np.clip(L + neck_, 0, 1); s = satin(0x39415a, 0x0c0f1a)(p, n, i); return blend(c, s[0], L), r * (1 - L) + s[1] * L
def gilt(p):
    """Everything on the coat that is gold: buttons, a watch chain and the snowflake pin."""
    out = np.full(len(p), 9.0, F)
    for s in (-1, 1):
        for y, x in ((1.105, 0.1), (1.045, 0.117)): c = front(coat, s * x, y, 0.001); out = np.minimum(out, disc(p, c, 0.0105, 0.005, 0.003, facing(trunk, c) @ turn(np.pi / 2)))
    for s in (-1, 1): c = front(coat, s * 0.05, 1.02, 0.001, True); out = np.minimum(out, disc(p, c, 0.0125, 0.005, 0.003, turn(np.pi / 2)))
    pts = [front(vest, x, y, 0.0035) for x, y in ((0.014, 1.03), (0.035, 1.004), (0.062, 0.998), (0.088, 1.02), (0.1, 1.045))]; cv = curve(pts, 26)
    for k in range(25): out = np.minimum(out, limb(p, cv[k], cv[k] + (cv[k + 1] - cv[k]) * 0.62, 0.0036 if k % 2 else 0.0028))
    c = PIN; R = facing(trunk, c)
    for a in range(3): v = R @ V(np.cos(a * np.pi / 3 + np.pi / 6), np.sin(a * np.pi / 3 + np.pi / 6), 0) * 0.0165; out = np.minimum(out, limb(p, c - v, c + v, 0.0021))
    for a in range(6):
        d_ = R @ V(np.cos(a * np.pi / 3 + np.pi / 6), np.sin(a * np.pi / 3 + np.pi / 6), 0)
        for t in (-0.55, 0.55): e = R @ V(np.cos(a * np.pi / 3 + np.pi / 6 + t), np.sin(a * np.pi / 3 + np.pi / 6 + t), 0); out = np.minimum(out, limb(p, c + d_ * 0.009, c + d_ * 0.009 + e * 0.0065, 0.0016))
    return np.minimum(out, egg(p, c, (0.0046, 0.0046, 0.0046)))
PIN = front(coat, 0.121, 1.318, 0.003)
def gilt_look(p, n, i): g = length(p - PIN) < 0.021; core = length(p - PIN) < 0.0056; c = blend(paint(p, GOLD), paint(p, 0xdff4ff), g * 1.0); return c * (0.62 + 0.38 * i['ao'])[:, None], np.where(core, 0.05, 0.2), 1.0 - 0.6 * core
SQ = front(coat, -0.163, 1.285, 0.001)
def hanky(p):
    q = local(p, SQ, facing(trunk, SQ)); out = None
    for x, a, h in ((-0.017, 0.32, 0.04), (0.001, 0.0, 0.052), (0.018, -0.3, 0.038)):
        r = q @ turn(0, 0, a) - V(x, 0, 0); d = smax(np.abs(r[:, 0]) - 0.0125 * np.clip(1.05 - r[:, 1] / h, 0, 1), np.maximum(np.abs(r[:, 2]) - 0.0035, -r[:, 1] - 0.012), 0.003); out = d if out is None else smin(out, d, 0.003)
    return out
def tails(p):
    q = fold(p); y = p[:, 1]; t = np.clip((1.0 - y) / 0.5, 0, 1); zc = 0.193 + 0.08 * t - 0.05 * t * t; bow_ = 0.55 * q[:, 0] ** 2 * (1 + 2.0 * (1 - t)); w = 0.168 - 0.082 * t ** 1.3; wave = 0.006 * np.sin(q[:, 0] * 60 + 2) * t; d = smax(np.abs(p[:, 2] - zc + bow_ + wave) - 0.0075, q[:, 0] - w, 0.006); d = smax(d, (0.0025 + 0.018 * t) - q[:, 0], 0.003); return smax(d, np.maximum(0.49 + 0.35 * np.clip(0.05 - q[:, 0], 0, 1) - y, y - 1.03), 0.006)
def tails_look(p, n, i):
    q = fold(p); t = np.clip((1.0 - p[:, 1]) / 0.5, 0, 1); zc = 0.193 + 0.08 * t - 0.05 * t * t - 0.55 * q[:, 0] ** 2 * (1 + 2.0 * (1 - t)); inside = smooth(0.002, -0.002, p[:, 2] - zc); c, r = WOOL(p, n, i); s = satin(0x2f86b4, 0x0f3350)(p, n, i); return blend(c, s[0], inside), r * (1 - inside) + s[1] * inside
def tail_bones(p): t = smooth(0.985, 0.93, p[:, 1]); e = smooth(0.8, 0.66, p[:, 1]); return dict(hips=1 - t, back=t * (1 - e), tip=t * e)
def lane(p): f = (p - rig.sh) @ turn(rz=rig.spread); return f, -f[:, 1], np.arctan2(f[:, 0], f[:, 2])
def sleeve(p):
    f, t, a = lane(p); rad = np.interp(t, [-0.08, 0, 0.14, 0.27, 0.36, 0.5], [0.06, 0.081, 0.073, 0.063, 0.061, 0.056]).astype(F); w = 2.4 * clouds(p * 8) + 0.9 * np.sin(a + 0.6); s = (0.5 + 0.5 * np.sin(t * 70 + w * 2.2)) ** 1.5; amt = 0.0085 * np.exp(-((t - 0.265) / 0.06) ** 2) + 0.006 * np.exp(-((t - 0.09) / 0.05) ** 2) + 0.004 * np.exp(-((t - 0.42) / 0.05) ** 2); d = (np.hypot(f[:, 0] - 0.003, f[:, 2]) - rad - amt * (s - 0.35) - 0.0035 * (clouds(p * 14) - 0.5)) * 0.93; d = smax(d, -t - 0.045, 0.05); d = smax(d, t - 0.47, 0.006); return smax(d, -smax(np.hypot(f[:, 0], f[:, 2]) - 0.05, 0.44 - t, 0.004), 0.004)
def sleeve_fine(p): f, t, a = lane(p); return 0.0009 * (clouds(p * 46) - 0.5) + seam(np.abs(t - 0.01 - 0.03 * np.cos(a)), 0.0016, 0.003)
def cuff(p): f, t, a = lane(p); return smax(np.abs(np.hypot(f[:, 0], f[:, 2]) - 0.0475) - 0.0035, np.abs(t - 0.479) - 0.021, 0.003)
def links(p):
    f, t, a = lane(p); out = np.minimum(disc(f, (0.0515, -0.487, 0.0), 0.0078, 0.005, 0.003, turn(0, 0, np.pi / 2)), 9.0)
    for k in range(3): out = np.minimum(out, disc(f, (0.0585, -0.41 - 0.022 * k, 0.018), 0.0072, 0.0045, 0.0025, turn(0, 0, np.pi / 2)))
    return out

# ---------------------------------------------------------------- trousers, spats, gloves, watch
X = rig.hip
def pants(p):
    q = fold(p); d = melt(0.05, egg(p, (0, 0.945, -0.01), (0.2, 0.105, 0.176)), limb(q, (X, 0.88, 0.0), (X + 0.01, 0.7, 0.002), 0.104, 0.095)); d = smin(d, limb(q, (X + 0.01, 0.7, 0.002), (X + 0.006, 0.47, -0.003), 0.095, 0.084), 0.03); d = smin(d, limb(q, (X + 0.006, 0.47, -0.003), (X, 0.2, 0.008), 0.084, 0.079), 0.03); d = d - bunch(p, X, 0.47, 0.06, 0.007, 60, 1.0) - bunch(p, X, 0.25, 0.05, 0.013, 74, 3.0) - bunch(p, X, 0.85, 0.05, 0.007, 56, 6.0); crease = 0.004 * np.exp(-((q[:, 0] - X) / 0.007) ** 2) * (p[:, 2] < 0) * smooth(0.85, 0.75, p[:, 1]); d = d - crease; d = smax(d, 0.158 + 0.25 * p[:, 2] * 0.3 - p[:, 1], 0.008); return smax(d, -limb(q, (X, 0.05, 0.004), (X, 0.19, 0.008), 0.066), 0.005)
def pants_look(p, n, i):
    q = fold(p); c, r = WOOL(p, n, i); band = smooth(0.0135, 0.0125, np.abs(p[:, 2])) * (q[:, 0] > X); s = satin(0x39415a, 0x0c0f1a)(p, n, i); return blend(c, s[0], band), r * (1 - band) + s[1] * band
def pants_fine(p): q = fold(p); return seam(np.abs(np.abs(p[:, 2]) - 0.0135) + 9 * (q[:, 0] < X), 0.0012, 0.002) + 0.0012 * (clouds(p * V(48, 26, 48)) - 0.5)
S = 1.3
def shoeq(p): return (p - V(X, 0, 0)) / S
def upper(q):
    toe = egg(q, (0.004, 0.034, -0.135), (0.05, 0.036, 0.062)); mid = egg(q, (0.001, 0.05, -0.05), (0.041, 0.046, 0.085)); heel = egg(q, (0, 0.055, 0.02), (0.038, 0.055, 0.045)); d = melt(0.04, toe, mid, heel); return smin(d, limb(q, (0, 0.07, 0.012), (0, 0.135, 0.008), 0.041, 0.043), 0.03)
def spat(q): return smax(upper(q) - 0.0048, np.maximum(0.045 + 0.75 * np.clip(-q[:, 2] - 0.02, 0, 1) ** 1.0 * 0.45 - q[:, 1], np.maximum(q[:, 1] - 0.139, -(q[:, 2] + 0.094))), 0.003)
def sole(q):
    plan = melt(0.08, np.hypot(q[:, 0] - 0.004, (q[:, 2] + 0.13) / 1.2) - 0.0465, np.hypot(q[:, 0], (q[:, 2] + 0.05) / 1.7) - 0.034, np.hypot(q[:, 0], (q[:, 2] - 0.022) / 1.1) - 0.037); base = smax(plan, np.abs(q[:, 1] - 0.0105 - 0.012 * smooth(0.0, -0.05, q[:, 2]) * smooth(-0.12, -0.05, q[:, 2])) - 0.0065, 0.003); heel = smax(np.hypot(q[:, 0], (q[:, 2] - 0.022) / 1.1) - 0.038, np.abs(q[:, 1] - 0.009) - 0.0095, 0.003); return np.minimum(base, heel)
def shoe(p): q = shoeq(p); up = smax(upper(q), 0.012 - q[:, 1], 0.004); up = smax(up, q[:, 1] - 0.13, 0.006); return np.minimum(np.minimum(up, spat(q)), sole(q)) * S
def shoe_look(p, n, i):
    q = shoeq(p); s = smooth(0.0012, 0.0, spat(q)); so = smooth(0.0012, 0.0, sole(q)); c = blend(paint(p, 0x0c0d13), paint(p, 0x3c4460), smooth(0.45, 1, n[:, 1]) * 0.5); cap = smooth(0.0012, 0.0004, np.abs(q[:, 2] + 0.128 + 2.2 * q[:, 0] ** 2)) * (1 - s); c = blend(c, paint(p, 0x000000), cap * 0.8); w = LINEN(p, n, i)[0]; c = blend(c, w, s); c = blend(c, paint(p, 0x3a2416), so); b_ = np.zeros(len(p), F)
    for k in range(4): b_ = np.maximum(b_, smooth(0.0042, 0.0032, np.hypot(q[:, 1] - 0.058 - 0.0215 * k, q[:, 2] + 0.008 - 0.004 * k)) * (q[:, 0] > 0))
    b_ = b_ * s; c = blend(c, paint(p, GOLD), b_); return c, np.where(b_ > 0.5, 0.25, 0.07 + 0.6 * s + 0.35 * so * (1 - s)), b_
def shoe_fine(p): return 0.0006 * (clouds(p * 60) - 0.5)
def glove(p):
    q = rig.hand(p) / BIG; d = hand(rig, 1.02, BIG, 4, 1.0)(p); c = smax(np.abs(np.hypot(q[:, 0], q[:, 2]) - 0.0335) - 0.0042, np.abs(q[:, 1] + 0.002) - 0.012, 0.004) * BIG; return smin(d, c, 0.004)
def glove_fine(p):
    q = rig.hand(p) / BIG; k = 0.0
    for z in (-0.0195, 0.0, 0.0195): k = k + 0.0022 * np.exp(-((q[:, 2] - z) / 0.0018) ** 2) * smooth(-0.085, -0.078, q[:, 1]) * smooth(-0.02, -0.03, q[:, 1]) * (q[:, 0] > 0)
    return k + 0.0007 * (clouds(p * 70) - 0.5)
def glove_look(p, n, i): return cloth(0xfbfaf6, 0x8d97ad, 0.5, 0.04, 0.05)(p, n, i)
def flat(p): return p * V(-1, 1, 1)
def watch(p):
    f, t, a = lane(flat(p)); r = np.hypot(f[:, 0], f[:, 2]); band = smax(np.abs(r - 0.0545) - 0.0035, np.abs(t - 0.497) - 0.009 - 0.0012 * np.sin(a * 22), 0.002); return np.minimum(band, disc(f, (0.06, -0.497, 0), 0.0205, 0.0062, 0.003, turn(0, 0, np.pi / 2)))
def watch_look(p, n, i):
    f, t, a = lane(flat(p)); u, v = f[:, 2], f[:, 1] + 0.497; r = np.hypot(u, v); face = (f[:, 0] > 0.0645) * smooth(0.0162, 0.0152, r); c = blend(paint(p, GOLD) * (0.6 + 0.4 * i['ao'])[:, None], paint(p, 0x12304a), face); an = np.arctan2(v, u); tick = smooth(0.011, 0.012, r) * smooth(0.93, 0.97, np.cos(an * 12)) * face; hands_ = np.maximum(smooth(0.0011, 0.0006, np.abs(u - 0.3 * v)) * (v > 0) * (r < 0.011), smooth(0.0012, 0.0007, np.abs(v - 0.2 * u)) * (u > 0) * (r < 0.0085)) * face; c = blend(c, paint(p, 0xf3f8ff), np.maximum(tick, hands_)); return c, np.where(face > 0.5, 0.07, 0.2), 1 - face

b = lambda *u: (lambda p: rig.weights(p, u))
def gold_plain(p, n, i): return paint(p, GOLD) * (0.6 + 0.4 * i['ao'])[:, None], 0.2, 1.0
pieces = [
    Piece('head', head, ((-0.19, 1.42, -0.18), (0.19, 1.99, 0.21)), head_look, b('head', 'neck', 'chest'), 3600, head_fine, 'skin', cell=0.0045, res=1.35),
    Piece('beak', beak, ((-0.06, 1.64, -0.34), (0.06, 1.79, -0.05)), beak_look, only('head'), 900, None, 'eye', cell=0.0025, res=1.25),
    Piece('eye', ef, ((0.025, 1.725, -0.155), (0.103, 1.805, -0.08)), el, sided('eye'), 180, None, 'eye', True, 0.003, 1.6),
    Piece('lid', lid, ((0.02, 1.72, -0.16), (0.108, 1.81, -0.075)), lid_look, sided('lid'), 160, None, 'plain', True, 0.0016, 0.8),
    Piece('shades', shades, ((-0.185, 1.71, -0.215), (0.185, 1.83, 0.06)), shades_look, only('jaw'), 2000, None, 'eye', cell=0.0022, res=1.4),
    Piece('shirt', shirt, ((-0.29, 1.1, -0.2), (0.29, 1.5, 0.19)), LINEN, b('body', 'arms'), 700, shirt_fine, 'knit', cell=0.005, res=0.85),
    Piece('collar', collar, ((-0.17, 1.44, -0.18), (0.17, 1.53, 0.18)), LINEN, only('chest'), 620, None, 'knit', cell=0.0026, res=0.8),
    Piece('studs', studs, ((-0.015, 1.255, -0.19), (0.015, 1.38, -0.1)), lambda p, n, i: (paint(p, 0x101319), 0.08, 0.0), only('chest'), 180, None, 'eye', cell=0.002, res=0.4),
    Piece('vest', vest, ((-0.27, 0.88, -0.27), (0.27, 1.37, 0.24)), vest_look, b('body', 'arms'), 1200, None, 'knit', cell=0.0045, res=1.0),
    Piece('buttons', buttons, ((0.0, 0.965, -0.27), (0.026, 1.142, -0.17)), gold_plain, b('body'), 260, None, 'plain', cell=0.002, res=0.5),
    Piece('bow', bow, ((-0.1, 1.39, -0.19), (0.1, 1.485, -0.11)), bow_look, only('chest'), 620, None, 'knit', cell=0.0028, res=1.1),
    Piece('coat', coat, ((-0.31, 0.915, -0.27), (0.31, 1.52, 0.25)), coat_look, b('body', 'arms'), 3600, coat_fine, 'canvas', cell=0.0045, res=1.1),
    Piece('gilt', gilt, ((-0.15, 0.98, -0.28), (0.15, 1.35, 0.25)), gilt_look, b('body'), 1500, None, 'plain', cell=0.0018, res=0.9),
    Piece('hanky', hanky, ((-0.22, 1.25, -0.2), (-0.11, 1.36, -0.02)), bow_look, only('chest'), 240, None, 'knit', cell=0.0024, res=0.8),
    Piece('tails', tails, ((-0.19, 0.47, 0.07), (0.19, 1.05, 0.28)), tails_look, tail_bones, 1000, None, 'canvas', cell=0.0045, res=0.8),
    Piece('sleeve', sleeve, ((0.13, 0.98, -0.11), (0.6, 1.5, 0.11)), WOOL, b('arms', 'body'), 1200, sleeve_fine, 'canvas', True, 0.0045, 0.8),
    Piece('cuff', cuff, ((0.45, 0.95, -0.06), (0.6, 1.1, 0.06)), LINEN, b('arms'), 240, None, 'knit', True, 0.0026, 0.6),
    Piece('links', links, ((0.45, 0.98, -0.02), (0.64, 1.16, 0.035)), gold_plain, b('arms'), 260, None, 'plain', True, 0.002, 0.5),
    Piece('watch', watch, ((-0.64, 0.93, -0.07), (-0.45, 1.1, 0.07)), watch_look, only('foreL'), 640, None, 'eye', cell=0.0022, res=1.1),
    Piece('glove', glove, ((0.42, 0.78, -0.13), (0.76, 1.1, 0.11)), glove_look, hand_bones(rig, BIG), 1300, glove_fine, 'canvas', True, 0.0027, 1.0),
    Piece('pants', pants, ((-0.25, 0.13, -0.2), (0.25, 1.06, 0.2)), pants_look, b('body', 'legs'), 1800, pants_fine, 'canvas', cell=0.005, res=0.75),
    Piece('shoe', shoe, ((X - 0.09, -0.01, -0.3), (X + 0.09, 0.2, 0.11)), shoe_look, foot_bones, 1300, shoe_fine, 'rubber', True, 0.0032, 1.0),
]
for q in pieces:
    if q.tris > 400: q.tris = int(q.tris * 0.7)
hero = Hero('penguin', rig, pieces, 0.08)
if __name__ == '__main__':
    import sys
    hero.make(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 1024, int(sys.argv[3]) if len(sys.argv) > 3 else 1)
