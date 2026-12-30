"""Cat: an orange tabby with a varsity jacket, a torn ear and no respect for your things."""
from parts import *

K, AT, DOWN = 1.17, (0, 1.6, 0), (0, -0.04, 0)
g = lambda *p: grown(p, K, AT, DOWN)
rig = Rig(shoulder=0.228, high=0.268, hip=0.1, neck=0.362, arm=0.27, fore=0.26, spread=40, knuckle=0.122, pit=0.168, eye=g(0.0665, 1.712, -0.136), ear=g(0.09, 1.8, 0.0), jaw=(0, 1.62, 0), back=(0, 1.0, 0.1), tip=(0, 1.0, 0.36), sway='tail')
FUR, DARK, CREAM, PINK = 0xee8a35, 0xa8480f, 0xfff0d8, 0xf08d93
TEAL, WINE, INK = 0x15616a, 0xc4313f, 0x1c1d27
BIG = 1.24

# ---------------------------------------------------------------- head
SMIRK = lambda x: 1.6215 + 5.6 * x * x * (0.55 + 0.45 * (x < 0)) - 0.12 * x
def locks(p, k=1.0):
    a = np.arctan2(p[:, 0], -p[:, 2] + 0.02); u = a * 9 * k + 1.5 * noise(p * 15); v = p[:, 1] * 27 * k + 1.0 * np.sin(u * 2.1) + 0.9 * np.sin(u * 0.9 + 2); fu, fv = u % 1 - 0.5, v % 1; return smooth(0.0, 0.75, fv) * (1 - smooth(0.12, 0.5, np.abs(fu) / (0.35 + 0.65 * fv)))
def skull(p):
    q = fold(p); d = melt(0.055, egg(p, (0, 1.715, 0.008), (0.146, 0.124, 0.132)), egg(q, (0.085, 1.665, -0.028), (0.074, 0.062, 0.082))); return smin(d, limb(p, (0, 1.62, 0.02), (0, 1.44, 0.018), 0.082, 0.096), 0.06)
def head(p):
    q = fold(p); d = skull(p)
    for x, y, z, r, l in ((0.135, 1.672, -0.03, 0.027, 0.062), (0.13, 1.636, -0.028, 0.026, 0.055), (0.112, 1.608, -0.03, 0.024, 0.045), (0.14, 1.65, 0.03, 0.027, 0.05)): d = smin(d, limb(q, (x, y, z), (x + l, y - l * 0.62, z + 0.016), r, 0.0015), 0.018)
    for x, z, h in ((-0.018, -0.07, 0.034), (0.012, -0.075, 0.05), (0.036, -0.055, 0.032)): d = smin(d, limb(p, (x, 1.826, z), (x - 0.012, 1.832 + h, z - 0.028), 0.019, 0.0015), 0.022)
    d = smin(d, egg(p, (0, 1.655, -0.128), (0.045, 0.045, 0.042)), 0.03); d = smin(d, egg(q, (0.0265, 1.6405, -0.152), (0.0315, 0.0255, 0.0245)), 0.01); d = smin(d, egg(p, (0, 1.608, -0.126), (0.034, 0.021, 0.028)), 0.018); d = smin(d, limb(p, (0, 1.72, -0.125), (0, 1.672, -0.158), 0.021, 0.0165), 0.024)
    d = smin(d, egg(q, (0.07, 1.712, -0.112), (0.046, 0.045, 0.026), turn(0, -0.42, -0.2)), 0.02); d = smax(d, -egg(q, (0.0665, 1.711, -0.152), (0.0365, 0.0335, 0.034), turn(0, -0.3, -0.24)), 0.01)
    brow = smin(limb(q, (0.024, 1.7345, -0.146), (0.07, 1.757, -0.142), 0.0115, 0.0145), limb(q, (0.07, 1.757, -0.142), (0.112, 1.767, -0.112), 0.0145, 0.005), 0.008); d = smin(d, brow, 0.014)
    x = p[:, 0]; y = p[:, 1] - SMIRK(x); line = np.exp(-(y / 0.0036) ** 2) * smooth(0.052, 0.046, np.abs(x + 0.004)) * smooth(-0.115, -0.135, p[:, 2]); line = np.maximum(line, np.exp(-(x / 0.003) ** 2) * smooth(1.617, 1.624, p[:, 1]) * smooth(1.66, 1.65, p[:, 1]) * smooth(-0.14, -0.16, p[:, 2])); return d + 0.0075 * line
def head_fine(p):
    far = smooth(-0.165, -0.095, p[:, 2] + 0.3 * np.abs(p[:, 0])); return 0.0045 * (locks(p) - 0.3) * far + 0.0011 * (noise(p * V(300, 80, 300)) - 0.5) + 0.0018 * (clouds(p * V(90, 40, 90)) - 0.5)
def stripes(p, x, y, slope, w): return smooth(w, w * 0.45, np.abs(p[:, 1] - y - slope * (np.abs(p[:, 0]) - x)))
def fur_look(p, n, i, light, dark):
    tip = smooth(0.35, 0.85, i['fine'] / 0.0045 + 0.3); c = blend(paint(p, 0xc4631c), paint(p, FUR), np.clip(0.45 + 0.5 * tip + 0.2 * smooth(-0.3, 0.3, i['curv']), 0, 1)); c = blend(c, paint(p, 0xffb262), smooth(0.5, 0.85, clouds(p * 11)) * 0.35); c = blend(c, paint(p, DARK) * (0.85 + 0.3 * tip)[:, None], dark); w = blend(paint(p, 0xd9bfa0), paint(p, CREAM), np.clip(0.5 + 0.5 * tip, 0, 1)); return blend(c, w, light)
def head_look(p, n, i):
    q = fold(p); jag = (noise(p * V(90, 40, 90)) - 0.5) * 0.016 + (clouds(p * 32) - 0.5) * 0.014; x, y, z = q[:, 0], p[:, 1] + jag, p[:, 2]
    muzzle = smooth(0.004, -0.004, (np.hypot(x / 0.062, (y - 1.63) / 0.043) - 1) * 0.05 + jag * 0.3) * smooth(-0.075, -0.1, z); chin = smooth(1.612, 1.6, y - 0.25 * x) * smooth(0.0, -0.05, z); eye_ring = smooth(0.004, -0.002, (np.hypot((x - 0.066) / 0.049, (y - 1.711) / 0.042) - 1) * 0.045) * smooth(-0.09, -0.11, z); bib = smooth(1.56, 1.54, y) * smooth(0.02, -0.03, z); light = np.clip(muzzle + chin + eye_ring * 0.85 + bib, 0, 1)
    top = smooth(1.755, 1.775, y); dark = top * smooth(0.0075, 0.0045, np.abs(x)) ; dark = np.maximum(dark, top * smooth(0.0085, 0.005, np.abs(x - 0.031 - 0.12 * (y - 1.76)))); dark = np.maximum(dark, top * smooth(0.008, 0.0045, np.abs(x - 0.064 - 0.3 * (y - 1.76)))); side = smooth(0.098, 0.112, x)
    for yy in (1.722, 1.687, 1.652): dark = np.maximum(dark, side * smooth(0.0095, 0.0055, np.abs(y - yy + 0.42 * (x - 0.12) + 0.25 * np.clip(z, 0, 1))))
    back = smooth(0.03, 0.06, z); dark = np.maximum(dark, back * smooth(0.1, 0.35, np.sin(y * 150 + 2 * np.sin(p[:, 0] * 20)))); dark = np.maximum(dark, smooth(0.0035, 0.001, limb(q, (0.024, 1.7345, -0.146), (0.07, 1.757, -0.142), 0.0115, 0.0145)) * 0.9); dark = np.maximum(dark, smooth(0.0035, 0.001, limb(q, (0.07, 1.757, -0.142), (0.112, 1.767, -0.112), 0.0145, 0.005)) * 0.9); c = fur_look(p, n, i, light, dark * (1 - light * 0.8))
    lidline = smooth(0.0415, 0.0375, np.hypot((x - 0.0665) * 0.92, (p[:, 1] - 1.711) * 1.05)) * smooth(-0.115, -0.125, z); c = blend(c, paint(p, 0x2c1510), lidline * 0.9); mouth = smooth(0.0055, 0.002, np.abs(p[:, 1] - SMIRK(p[:, 0]))) * smooth(0.052, 0.047, np.abs(p[:, 0] + 0.004)) * smooth(-0.12, -0.14, z); c = blend(c, paint(p, 0x4a1c14), mouth * 0.85)
    dots = np.zeros(len(p), F)
    for dx, dy in ((0.024, 1.648), (0.034, 1.638), (0.043, 1.65), (0.036, 1.654)): dots = np.maximum(dots, smooth(0.0028, 0.0016, np.hypot(x - dx, p[:, 1] - dy)))
    c = blend(c, paint(p, 0x7a4a34), dots * smooth(-0.13, -0.15, z) * 0.8); return c * (0.7 + 0.3 * smooth(-0.8, 0.0, i['curv']))[:, None], 0.86
def nose(p):
    q = fold(p); d = smin(egg(p, (0, 1.6655, -0.1755), (0.0185, 0.0105, 0.0095)), egg(p, (0, 1.6575, -0.1755), (0.0085, 0.0095, 0.008)), 0.008); return smax(d, -egg(q, (0.0085, 1.6625, -0.185), (0.0035, 0.0024, 0.004)), 0.002)
def nose_look(p, n, i): return blend(paint(p, 0xd9626e), paint(p, 0xffb0b2), smooth(0.4, 0.95, n[:, 1]) * 0.6), 0.28
def whiskers(p):
    q = fold(p); out = None
    for y0, y1, x1, z1 in ((1.652, 1.69, 0.215, -0.115), (1.645, 1.652, 0.232, -0.118), (1.637, 1.612, 0.212, -0.12)): d = rope(q, [(0.044, y0, -0.158), (0.12, (y0 + y1) / 2 + 0.012, -0.163), (x1, y1, z1)], [0.0019, 0.0009], 12); out = d if out is None else np.minimum(out, d)
    return out
EC, ER = V(0.112, 1.846, 0.004), turn(0.12, 0.34, -0.52)
def ear(p):
    q = local(p, EC, ER); h = (q[:, 1] + 0.075) / 0.147; wide = 0.071 * np.clip(1 - h, 0, 1) ** 0.86 + 0.001; body_ = smax(smax(np.abs(q[:, 0]) - wide, np.abs(q[:, 1] - 0.002) - 0.078, 0.01), np.abs(q[:, 2] + 0.35 * q[:, 0] ** 2 * 14) - 0.0165 * (1.1 - 0.55 * h), 0.012); cup = smax(smax(np.abs(q[:, 0]) - wide * 0.72, np.abs(q[:, 1] + 0.012) - 0.058, 0.01), q[:, 2] + 0.0035, 0.006); d = smax(body_, -cup, 0.006); d = smin(d, limb(p, (0.08, 1.775, 0.0), EC + V(-0.022, -0.045, 0), 0.04, 0.034), 0.025)
    for a, b_, r in (((-0.02, -0.055, -0.006), (-0.004, 0.02, -0.022), 0.009), ((0.0, -0.058, -0.008), (0.014, 0.0, -0.026), 0.008), ((0.018, -0.055, -0.004), (0.03, -0.005, -0.016), 0.007)): d = smin(d, limb(q, a, b_, r, 0.001), 0.007)
    return d
def ear_look(p, n, i):
    q = local(p, EC, ER); h = (q[:, 1] + 0.075) / 0.147; wide = 0.071 * np.clip(1 - h, 0, 1) ** 0.86; inner = smooth(0.74, 0.66, np.abs(q[:, 0]) / np.maximum(wide, 0.004)) * smooth(0.003, -0.001, q[:, 2]) * smooth(0.86, 0.78, h); c = fur_look(p, n, i, 0 * h, smooth(0.8, 0.95, h) * 0.9); c = blend(c, paint(p, PINK) * (0.6 + 0.4 * i['ao'])[:, None], inner); tuft = smooth(0.003, 0.0, np.minimum(limb(q, (-0.02, -0.055, -0.006), (-0.004, 0.02, -0.022), 0.009, 0.001), limb(q, (0.0, -0.058, -0.008), (0.014, 0.0, -0.026), 0.008, 0.001))); return blend(c, paint(p, CREAM), tuft), 0.86
def ear_fine(p): return 0.0014 * (noise(p * V(240, 70, 240)) - 0.5)
def earring(p):
    c = V(-0.1595, 1.858, 0.004); return ring(p, c, 0.0165, 0.0036, turn(np.pi / 2 - 0.2, 0.9))
ec, er = (0.0665, 1.712, -0.129), 0.0345
ef, el = eye(ec, er, 0xb9e04a, 0xe9f0b8, 0.46, 0.86, (0.05, -0.02), True)
def lid(p):
    q = local(p, ec, turn(0, 0, -0.26)); s = np.abs(length(q) - er - 0.0032) - 0.0024; return smax(s, 0.011 - q[:, 1], 0.003)
def lid_look(p, n, i): return paint(p, 0xb85a1a) * (0.7 + 0.3 * i['ao'])[:, None], 0.7

# ---------------------------------------------------------------- jacket
def trunk(p):
    q = fold(p); d = melt(0.09, egg(p, (0, 1.31, 0.0), (0.182, 0.16, 0.132)), egg(p, (0, 1.14, 0), (0.155, 0.13, 0.12))); return smin(d, limb(q, (0.04, 1.42, 0.012), (0.205, 1.402, 0.004), 0.07, 0.077), 0.05)
def shirt(p): return smax(smin(trunk(p) - 0.002, limb(p, (0, 1.47, 0.012), (0, 1.36, 0.0), 0.083, 0.1), 0.02), 1.03 - p[:, 1], 0.004)
def shirt_look(p, n, i):
    s = smooth(-0.15, 0.15, np.sin(p[:, 1] * 118)); c = blend(cloth(0xf6f0e2, 0x8f8278, 0.9)(p, n, i)[0], cloth(WINE, 0x4a0c14, 0.9)(p, n, i)[0], s); return c, 0.9
def opening(p): return np.abs(p[:, 0] - 0.004) - (0.016 + 0.135 * smooth(1.12, 1.45, p[:, 1]))
def jacket(p):
    q = fold(p); pull = 0.0075 * np.abs(np.sin((q[:, 0] * 0.8 + p[:, 1]) * 45)) * smooth(0.1, 0.17, q[:, 0]) * smooth(0.1, 0.03, np.abs(p[:, 1] - 1.27)); fold_ = 0.008 * (0.5 + 0.5 * np.sin(p[:, 1] * 74 + 4 * clouds(p * V(8, 5, 8)))) ** 1.6 * np.exp(-((p[:, 1] - 1.115) / 0.05) ** 2); base = trunk(p) - 0.0175 - pull - fold_ - 0.005 * (clouds(p * 13) - 0.5); base = smax(base, 1.072 - p[:, 1], 0.012)
    hem = smax(np.abs(trunk(p * V(1, 0, 1) + V(0, 1.1, 0)) - 0.014) - 0.0125, np.abs(p[:, 1] - 1.062) - 0.026, 0.01); base = smin(base, hem, 0.006); inside = trunk(p) - 0.004; d = smax(base, -inside, 0.006); d = smax(d, -np.where(p[:, 2] < 0.02, opening(p), 1.0), 0.008)
    c = p[:, 1] - 1.462 - 0.25 * (p[:, 2] - 0.0); r = np.hypot(p[:, 0], (p[:, 2] - 0.008) * 1.02) - 0.115 - 0.25 * np.abs(c); col = smax(np.abs(r) - 0.0135, np.abs(c) - 0.03, 0.012); a = np.abs(np.arctan2(p[:, 0], -(p[:, 2] - 0.008))); col = smax(col, (0.62 - a) * 0.11, 0.012); d = smin(d, col, 0.008)
    for s in (-1, 1): d = smin(d, smax(np.abs(base) - 0.0035, np.maximum(np.abs(q[:, 0] - 0.105 - 0.4 * (p[:, 1] - 1.16)) - 0.0085, np.abs(p[:, 1] - 1.165) - 0.042) + 9 * (p[:, 2] > 0), 0.003), 0.003)
    return d
def snaps(p):
    out = np.full(len(p), 9.0, F)
    for y in (1.105, 1.155, 1.205, 1.255):
        x = -(0.016 + 0.135 * float(smooth(1.12, 1.45, np.array([y]))[0])) - 0.012; z = np.linspace(-0.3, 0, 400, dtype=F); d = trunk(np.stack([0 * z + x, 0 * z + y, z], -1)) - 0.021; zz = float(z[np.argmax(d < 0)]); out = np.minimum(out, disc(p, (x, y, zz), 0.0085, 0.004, 0.003, turn(np.pi / 2, 0.35)))
    return out
def jacket_fine(p):
    q = fold(p); a = np.arctan2(p[:, 0], p[:, 2]); ribs = 0.0017 * np.sin(a * 84); c = p[:, 1] - 1.462 - 0.25 * p[:, 2]; neck_ = (np.hypot(p[:, 0], p[:, 2]) < 0.142) * smooth(1.425, 1.43, p[:, 1]); edge = np.where(p[:, 2] < 0.02, opening(p), 1.0); return ribs * np.clip(smooth(1.089, 1.085, p[:, 1]) + neck_, 0, 1) + 0.0022 * (clouds(p * 46) - 0.5) + seam(p[:, 1] - 1.09, 0.0018, 0.0025) + stitches(p, edge - 0.02, p[:, 1])
WOOL, LEATHER, RED = cloth(TEAL, 0x062328, 0.93, 0.14, 0.07), cloth(0xf3e6cb, 0x84674a, 0.48, 0.08, 0.05), cloth(WINE, 0x4a0c14, 0.9, 0.1, 0.06)
def rib_color(p, n, i, v): return blend(RED(p, n, i)[0], cloth(0xf6f0e2, 0x8f8278)(p, n, i)[0], np.maximum(smooth(0.0035, 0.0025, np.abs(v - 0.009)), smooth(0.0035, 0.0025, np.abs(v + 0.009))))
def jacket_look(p, n, i):
    q = fold(p); c, r = WOOL(p, n, i); c = blend(c, rib_color(p, n, i, p[:, 1] - 1.062), smooth(1.0905, 1.088, p[:, 1])); neck_ = (np.hypot(p[:, 0], p[:, 2]) < 0.146) * smooth(1.426, 1.43, p[:, 1] - 0.2 * p[:, 2]); c = blend(c, rib_color(p, n, i, p[:, 1] - 1.466 - 0.25 * p[:, 2]), neck_); pocket = smooth(0.0095, 0.0085, np.abs(q[:, 0] - 0.105 - 0.4 * (p[:, 1] - 1.16))) * smooth(0.043, 0.042, np.abs(p[:, 1] - 1.165)) * (p[:, 2] < 0); c = blend(c, LEATHER(p, n, i)[0], pocket)
    # a fish skeleton on the chest, and a big paw on the back
    u, v = (p[:, 0] + 0.158) * 1.1 + (p[:, 1] - 1.318) * 0.2, (p[:, 1] - 1.318) * 0.95 - (p[:, 0] + 0.158) * 0.2; bone = smooth(0.0032, 0.0018, np.maximum(np.abs(v) - 0.001, np.abs(u) - 0.03))
    for k, h in ((-0.012, 0.0125), (-0.001, 0.0145), (0.010, 0.0125), (0.019, 0.009)): bone = np.maximum(bone, smooth(0.0028, 0.0015, np.maximum(np.abs(u - k - 0.3 * np.abs(v)), np.abs(v) - h)))
    headf = smooth(0.0012, 0, np.maximum((np.hypot(u + 0.031, v * 0.95) - 0.0145), 0 * u - 1)); hole = smooth(0.0034, 0.0022, np.hypot(u + 0.0345, v - 0.003)); tailf = smooth(0.0012, 0, np.maximum(np.abs(v) - 0.9 * (u - 0.026), np.maximum(u - 0.043, 0.026 - u))); fish = np.clip(np.maximum(np.maximum(bone, headf), tailf) - hole, 0, 1) * (p[:, 2] < 0); c = blend(c, paint(p, 0xf6f0e2), fish)
    u, v = p[:, 0], p[:, 1] - 1.30; paw = np.hypot(u / 0.047, (v + 0.018) / 0.036) - 1
    for x, y in ((-0.05, 0.028), (-0.018, 0.052), (0.018, 0.052), (0.05, 0.028)): paw = np.minimum(paw, np.hypot((u - x) / 0.0165, (v - y) / 0.0215) - 1)
    c = blend(c, LEATHER(p, n, i)[0], smooth(0.06, 0.0, paw) * (p[:, 2] > 0)); return c, r
def lane(p): f = (p - rig.sh) @ turn(rz=rig.spread); return f, -f[:, 1], np.arctan2(f[:, 0], f[:, 2])
def arm(p):
    f, t, a = lane(p); rad = np.interp(t, [-0.08, 0, 0.14, 0.27, 0.36, 0.44, 0.5], [0.06, 0.083, 0.08, 0.071, 0.075, 0.066, 0.05]).astype(F); w = 2.4 * clouds(p * 8) + 0.9 * np.sin(a + 0.6); s = (0.5 + 0.5 * np.sin(t * 66 + w * 2.2)) ** 1.5; amt = 0.011 * np.exp(-((t - 0.27) / 0.075) ** 2) + 0.016 * np.exp(-((t - 0.425) / 0.05) ** 2) + 0.007 * np.exp(-((t - 0.09) / 0.05) ** 2); d = (np.hypot(f[:, 0] - 0.004, f[:, 2]) - rad - amt * (s - 0.35) - 0.005 * (clouds(p * 14) - 0.5)) * 0.92; d = smax(d, -t - 0.045, 0.05); d = smax(d, t - 0.462, 0.014)
    cuff = smax(np.abs(np.hypot(f[:, 0], f[:, 2]) - 0.0455) - 0.0125, np.abs(t - 0.487) - 0.028, 0.011); return smin(d, cuff, 0.006)
def arm_fine(p):
    f, t, a = lane(p); return 0.0016 * np.sin(a * 28) * smooth(0.462, 0.467, t) + 0.0012 * (clouds(p * 60) - 0.5) + seam(np.abs(t - 0.01 - 0.03 * np.cos(a)), 0.0018, 0.003) + stitches(p, np.abs(t - 0.017 - 0.03 * np.cos(a)), a * 0.1)
def arm_look(p, n, i):
    f, t, a = lane(p); c, r = LEATHER(p, n, i); crack = smooth(0.62, 0.7, noise(p * 70)) * smooth(0.1, 0.6, i['curv']); c = blend(c, paint(p, 0xb99c74), crack * 0.35); c = blend(c, WOOL(p, n, i)[0], smooth(0.012, 0.008, t - 0.03 * np.cos(a))); cuff = smooth(0.4615, 0.464, t); return blend(c, rib_color(p, n, i, t - 0.487), cuff), r + 0.4 * cuff
def bell(p):
    d = ring(p, (0, 1.487, 0.006), 0.0925, 0.0085, turn(-0.16)); d = np.minimum(d, ball(p, (0, 1.452, -0.108), 0.0225)); d = np.minimum(d, ring(p, (0, 1.4545, -0.108), 0.0222, 0.0026)); return smax(d, -np.minimum(brick(p, (0, 1.437, -0.13), (0.0025, 0.012, 0.02), 0.001), ball(p, (0, 1.446, -0.1305), 0.0048)), 0.0015)
def bell_look(p, n, i):
    g = (length(p - V(0, 1.452, -0.108)) < 0.0262) * 1.0; return blend(RED(p, n, i)[0], paint(p, 0xffbd36) * (0.55 + 0.45 * i['ao'])[:, None], g), np.where(g > 0.5, 0.2, 0.6), g

# ---------------------------------------------------------------- joggers, shoes, paws, tail
X = rig.hip
def pants(p):
    q = fold(p); d = melt(0.045, egg(p, (0, 0.985, 0.0), (0.156, 0.105, 0.126)), limb(q, (X, 0.9, 0.0), (X + 0.01, 0.72, 0.002), 0.091, 0.086)); d = smin(d, limb(q, (X + 0.01, 0.72, 0.002), (X + 0.008, 0.47, -0.004), 0.086, 0.075), 0.03); d = smin(d, limb(q, (X + 0.008, 0.47, -0.004), (X + 0.002, 0.27, 0.008), 0.075, 0.066), 0.03)
    d = d - bunch(p, X, 0.46, 0.07, 0.01, 62, 1.0) - bunch(p, X, 0.275, 0.05, 0.018, 76, 3.0) - bunch(p, X, 0.85, 0.06, 0.008, 56, 6.0); cuff = smax(np.abs(np.hypot(q[:, 0] - X, p[:, 2] - 0.006) - 0.054) - 0.011, np.abs(p[:, 1] - 0.213) - 0.028, 0.009); d = smax(d, 0.232 - p[:, 1], 0.02); return smin(d, cuff, 0.006)
def pants_fine(p):
    q = fold(p); s = np.abs(p[:, 2]) + 9 * (q[:, 0] < X); a = np.arctan2(q[:, 0] - X, p[:, 2]); return seam(np.abs(s - 0.0185)) + 0.0016 * np.sin(a * 34) * smooth(0.241, 0.237, p[:, 1]) + 0.0022 * (clouds(p * V(48, 26, 48)) - 0.5)
def pants_look(p, n, i):
    q = fold(p); c, r = cloth(0x2a2c3a, 0x090a10, 0.88, 0.14, 0.1)(p, n, i); band = smooth(0.0185, 0.0175, np.abs(p[:, 2])) * (q[:, 0] > X) * (p[:, 1] > 0.24); inner = smooth(0.0075, 0.0065, np.abs(p[:, 2])); c = blend(c, blend(RED(p, n, i)[0], paint(p, 0xf6f0e2) * (0.6 + 0.4 * i['ao'])[:, None], inner), band); return c, r
shoe, shoe_fine, shoe_paint = sneaker(X, 1.28, 0.165)
shoe_look = shoe_paint(0xf6efe0, WINE, TEAL, 0xfff7ea, 0xf7f3ea, 0x15616a)
def paw(p): return hand(rig, 1.2, BIG, 4, 0.95)(p)
def paw_fine(p): return 0.0016 * (noise(p * V(230, 70, 230)) - 0.5) + 0.002 * (clouds(p * 64) - 0.5)
def paw_look(p, n, i):
    k = i['n'] @ turn(rz=rig.spread); q = rig.hand(p) / BIG; sock = smooth(-0.045, -0.06, q[:, 1] + 0.012 * (noise(p * 90) - 0.5)); c = fur_look(p, n, i, sock, smooth(0.0055, 0.003, np.abs(q[:, 1] + 0.022)) * (k[:, 0] > -0.2)); pad = smooth(0.6, 0.78, -k[:, 0]) * smooth(-0.02, -0.03, q[:, 1]); return blend(c, paint(p, PINK), pad) * (0.55 + 0.45 * i['ao'])[:, None], 0.85
TAIL = [(0, 0.99, 0.06), (0, 0.94, 0.18), (0, 0.96, 0.31), (0, 1.07, 0.41), (0, 1.2, 0.44), (0, 1.31, 0.41), (0, 1.38, 0.35)]
_t = curve(TAIL, 30); _tl = np.concatenate([[0], np.cumsum(length(_t[1:] - _t[:-1]))]); _tr = np.interp(_tl / _tl[-1], [0, 0.25, 0.7, 0.92, 1], [0.038, 0.037, 0.041, 0.033, 0.013]).astype(F)
def tail_at(p):
    best = np.full(len(p), 9.0, F); s = np.zeros(len(p), F)
    for k in range(len(_t) - 1):
        a, ab = _t[k], _t[k + 1] - _t[k]; t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1); d = length(p - a - t[:, None] * ab) - (_tr[k] + (_tr[k + 1] - _tr[k]) * t); on = d < best; best = np.where(on, d, best); s = np.where(on, _tl[k] + t * (_tl[k + 1] - _tl[k]), s)
    return best, s
def tail(p): d, s = tail_at(p); return d - 0.004 * (locks(p + V(0, 0, -0.3), 1.6) - 0.3)
def tail_look(p, n, i):
    d, s = tail_at(p); s = s + 0.012 * (noise(p * 70) - 0.5); rings_ = smooth(-0.1, 0.25, np.sin(s * 92 + 0.6)) * smooth(0.06, 0.1, s); tip = smooth(_tl[-1] - 0.085, _tl[-1] - 0.075, s); return fur_look(p, n, i, tip, rings_ * (1 - tip)) * (0.65 + 0.35 * i['ao'])[:, None], 0.87
def tail_bones(p): d, s = tail_at(p); t = smooth(0.02, 0.09, s); e = smooth(0.24, 0.42, s); return dict(hips=1 - t, back=t * (1 - e), tip=t * e)

b = lambda *u: (lambda p: rig.weights(p, u))
def ear_bones(p): t = smooth(0.0, 0.03, (p - V(0.085, 1.8, 0)) @ V(0.45, 0.89, 0)); return dict(earR=t, head=1 - t)
pieces = [
    Piece('head', head, ((-0.22, 1.42, -0.2), (0.22, 1.92, 0.17)), head_look, b('head', 'neck', 'chest'), 4500, head_fine, 'fur', cell=0.0042, res=1.55),
    Piece('nose', nose, ((-0.03, 1.64, -0.195), (0.03, 1.682, -0.155)), nose_look, only('head'), 240, None, 'eye', cell=0.0018, res=1.3),
    Piece('whiskers', whiskers, ((-0.25, 1.6, -0.18), (0.25, 1.71, -0.1)), lambda p, n, i: (paint(p, 0xfff8ea), 0.4), only('head'), 720, None, 'plain', cell=0.0015, res=0.3),
    Piece('ear', ear, ((0.02, 1.72, -0.07), (0.25, 1.96, 0.07)), ear_look, ear_bones, 760, ear_fine, 'fur', True, 0.003, 1.1),
    Piece('earring', earring, ((-0.2, 1.83, -0.03), (-0.12, 1.89, 0.04)), lambda p, n, i: (paint(p, 0xffc244), 0.22, 1.0), only('earL'), 220, None, 'plain', cell=0.0018, res=0.5),
    Piece('eye', ef, ((0.025, 1.665, -0.17), (0.108, 1.755, -0.085)), el, sided('eye'), 240, None, 'eye', True, 0.003, 2.4),
    Piece('lid', lid, ((0.02, 1.66, -0.175), (0.113, 1.76, -0.085)), lid_look, sided('lid'), 200, None, 'fur', True, 0.0016, 1.0),
    Piece('shirt', shirt, ((-0.3, 1.02, -0.16), (0.3, 1.57, 0.16)), shirt_look, b('body', 'arms'), 900, None, 'knit', cell=0.0055, res=0.85),
    Piece('jacket', jacket, ((-0.32, 1.02, -0.2), (0.32, 1.53, 0.2)), jacket_look, b('body', 'arms'), 3300, jacket_fine, 'knit', cell=0.0045, res=1.15),
    Piece('snaps', snaps, ((-0.12, 1.08, -0.19), (0.0, 1.28, -0.08)), lambda p, n, i: (paint(p, 0xe9ecef) * (0.6 + 0.4 * i['ao'])[:, None], 0.25, 1.0), only('chest'), 260, None, 'plain', cell=0.002, res=0.5),
    Piece('bell', bell, ((-0.115, 1.42, -0.14), (0.115, 1.52, 0.115)), bell_look, only('chest'), 900, None, 'plain', cell=0.0026, res=0.9),
    Piece('arm', arm, ((0.12, 0.96, -0.12), (0.62, 1.52, 0.12)), arm_look, b('arms', 'body'), 1600, arm_fine, 'canvas', True, 0.0045, 0.95),
    Piece('paw', paw, ((0.4, 0.79, -0.13), (0.76, 1.13, 0.11)), paw_look, hand_bones(rig, BIG), 1300, paw_fine, 'fur', True, 0.0027, 1.1),
    Piece('pants', pants, ((-0.25, 0.17, -0.17), (0.25, 1.11, 0.17)), pants_look, b('body', 'legs'), 2100, pants_fine, 'canvas', cell=0.0048, res=0.9),
    Piece('shoe', shoe, ((X - 0.1, -0.012, -0.3), (X + 0.1, 0.26, 0.12)), shoe_look, foot_bones, 1500, shoe_fine, 'rubber', True, 0.0032, 1.05),
    Piece('tail', tail, ((-0.08, 0.86, -0.02), (0.08, 1.43, 0.52)), tail_look, tail_bones, 1300, paw_fine, 'fur', cell=0.0042, res=0.9),
]
for q in pieces[:7]: grow(q, K, AT, DOWN, q.name == 'ear')
hero = Hero('cat', rig, pieces)
if __name__ == '__main__':
    import sys
    hero.make(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 1024, int(sys.argv[3]) if len(sys.argv) > 3 else 1)
