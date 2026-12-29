"""Gnash: a hammerhead who lifts, wears a street vest and one gold tooth."""
from parts import *

rig = Rig(shoulder=0.258, high=0.272, hip=0.108, neck=0.36, arm=0.272, fore=0.262, spread=42, knuckle=0.129, eye=(0.128, 1.726, -0.152), jaw=(0, 1.62, 0.0), back=(0, 1.0, 0.12), tip=(0, 0.875, 0.31), sway='tail')
TOP, BELLY, DEEP = 0x3f6f8f, 0xeadfcd, 0x1f3a52
BIG = 1.3

# ---------------------------------------------------------------- head
def mouth(p):
    x = p[:, 0] - 0.004; y = p[:, 1] - (1.596 + x * x * 3.0 + 0.10 * x * smooth(-0.02, 0.09, x)); return x, y
def head(p):
    q = fold(p)
    core = egg(p, (0, 1.675, 0.0), (0.108, 0.115, 0.13))
    neck = limb(p, (0.0, 1.64, 0.035), (0, 1.42, 0.018), 0.082, 0.12)
    out = smin(core, neck, 0.09)
    out = smin(out, limb(q, (0.05, 1.47, 0.045), (0.2, 1.425, 0.025), 0.06, 0.05), 0.07)
    b = p.copy(); b[:, 2] = b[:, 2] - 1.5 * p[:, 0] ** 2; b[:, 1] = b[:, 1] + 0.42 * p[:, 0] ** 2
    ham = egg(b, (0, 1.735, -0.105), (0.262, 0.05, 0.085))
    ham = ham - 0.006 * np.cos(b[:, 0] * 46) * smooth(-0.13, -0.18, b[:, 2])
    out = smin(out, ham, 0.05)
    out = smin(out, ball(q, (0.226, 1.708, -0.02), 0.043), 0.045)
    jaw = egg(p, (0, 1.602, -0.092), (0.108, 0.062, 0.1)); out = smin(out, jaw, 0.045)
    out = smin(out, egg(q, (0.075, 1.625, -0.095), (0.04, 0.034, 0.05)), 0.03)
    # heavy brows give him his look
    brow = limb(q, (0.05, 1.742, -0.187), (0.158, 1.778, -0.152), 0.014, 0.012); out = smin(out, brow, 0.05)
    sock = ball(q, (0.128, 1.722, -0.171), 0.037); out = smax(out, -sock, 0.012)
    out = smin(out, limb(q, (0.09, 1.683, -0.166), (0.165, 1.688, -0.138), 0.009, 0.009), 0.034)
    x, y = mouth(p); half = 0.0215 * np.sqrt(np.clip(1 - (x / 0.088) ** 2, 0, 1)) + 0.0005
    cut = smax(np.abs(y) - half, np.abs(x) - 0.088, 0.008); cut = smax(cut, p[:, 2] + 0.128, 0.004); out = smax(out, -cut, 0.007)
    for s in (-1, 1): out = smax(out, -egg(p, (s * 0.024, 1.683, -0.192), (0.008, 0.0045, 0.014), turn(0, 0, s * -0.4)), 0.006)
    fin = p - V(0, 1.77, 0.03)
    u, v = fin[:, 2], fin[:, 1]; blade = smax(smax(np.hypot(u - 0.13, v + 0.04) - 0.155, -(np.hypot(u - 0.215, v - 0.085) - 0.115), 0.012), -(v + 0.09), 0.02); blade = smax(blade, u - 0.128, 0.02)
    fin = smax(blade, np.abs(fin[:, 0]) - 0.0145 * smooth(0.13, -0.05, v) - 0.004, 0.012); out = smin(out, fin, 0.03)
    nick = ball(p, (0, 1.863, 0.128), 0.015); out = smax(out, -nick, 0.006)
    lean = p[:, 2] + 0.25 * (p[:, 1] - 1.55); gill = sum(np.exp(-((lean - 0.0 - 0.026 * k) / 0.0052) ** 2) for k in range(3)) * smooth(1.488, 1.51, p[:, 1]) * smooth(1.605, 1.58, p[:, 1]) * smooth(0.05, 0.065, q[:, 0]) * smooth(0.13, 0.115, q[:, 0])
    out = out + 0.0105 * gill
    return out
def head_look(p, n, i):
    q = fold(p); wob = (clouds(p * 16) - 0.5) * 0.026
    n = i['n']; mx, my = mouth(p); front = smooth(0.02, -0.05, p[:, 2] + wob)
    under = smooth(0.006, -0.006, np.where(np.abs(mx) < 0.1, my, 1.632 + 1.1 * (p[:, 2] + 0.1) - 0 * mx - p[:, 1]) * np.where(np.abs(mx) < 0.1, 1, -1) + wob * 0.4) * smooth(0.06, 0.03, p[:, 2] + wob) * smooth(0.135, 0.12, q[:, 0])
    low = smooth(1.57, 1.54, p[:, 1]); neck = smooth(0.125, 0.105, q[:, 0] + 0.55 * np.clip(p[:, 2] + 0.02, 0, 1) + wob); under = under * (1 - low) + low * neck * smooth(0.05, 0.02, p[:, 2])
    under = np.maximum(under, smooth(-0.5, -0.72, n[:, 1] + 3 * wob) * smooth(0.12, 0.14, q[:, 0]) * (p[:, 1] > 1.6))
    top = blend(paint(p, TOP), paint(p, 0x5b93ad), smooth(0.35, 0.75, clouds(p * 9)) * 0.55); top = blend(top, paint(p, DEEP), smooth(0.55, 0.95, n[:, 1]) * 0.5 + 0.35 * smooth(1.78, 1.9, p[:, 1]))
    spots = smooth(0.7, 0.76, noise(p * 62 + 3)) * smooth(0.2, 0.7, n[:, 1] + 0.3); top = blend(top, paint(p, 0x86b7c6), spots * 0.45)
    out = blend(top, paint(p, BELLY) * (0.95 + 0.1 * clouds(p * 14))[:, None], under)
    x, y = mouth(p); inside = smooth(0.0235, 0.017, np.abs(y)) * smooth(0.091, 0.085, np.abs(x)) * smooth(-0.075, -0.09, p[:, 2]) * smooth(0.25, 0.55, 1 - i['ao'] + 0.35 * (np.abs(y) < 0.014))
    out = blend(out, paint(p, 0x5a1420), inside)
    out = out * (0.62 + 0.38 * smooth(-0.75, 0.05, i['curv']))[:, None]; out = out + (smooth(0.35, 0.9, i['curv']) * 0.07)[:, None]
    rough = 0.5 - 0.1 * under + 0.12 * (clouds(p * 40) - 0.5)
    return out, np.where(inside > 0.5, 0.25, rough)
def head_fine(p):
    return 0.0007 * (noise(p * V(420, 260, 420)) - 0.5) + 0.0016 * (clouds(p * 55) - 0.5) - 0.0012 * smooth(0.012, 0, np.abs(((p[:, 1] - 1.5) * 26 + 0.5) % 1 - 0.5) * 0.04) * smooth(0.05, 0.09, p[:, 2]) * smooth(1.6, 1.5, p[:, 1])
def head_bones(p):
    w = rig.weights(p, ('head', 'neck', 'chest')); return w

def fang_row():
    out = []
    for up in (1, -1):
        for k in range(8 if up > 0 else 7):
            t = (k + 0.5) / (8 if up > 0 else 7) * 2 - 1; x = 0.004 + t * 0.077; out.append((up, x, t, k))
    return out
def teeth(p):
    out = None
    for up, x, t, k in fang_row():
        yc = 1.596 + (x - .004) ** 2 * 3.0 + 0.1 * (x - .004) * smooth(-0.02, 0.09, np.array([x - .004]))[0]; half = 0.0215 * np.sqrt(max(0.05, 1 - t * t * 0.76)); zz = -0.169 + 4.7 * x * x
        a = (x, yc + up * (half + 0.004), zz + 0.004); b = (x + 0.0006, yc + up * (half - (0.022 if up > 0 else 0.0155) * (1 - 0.35 * abs(t))), zz - 0.003)
        q = p.copy(); d = limb(p, a, b, 0.0112 * (1 - 0.25 * abs(t)), 0.0014); out = d if out is None else np.minimum(out, d)
    return smin(out, np.minimum(limb(p, (-0.06, 1.63, -0.12), (0.066, 1.634, -0.12), 0.007), limb(p, (-0.06, 1.578, -0.12), (0.06, 1.58, -0.12), 0.007)), 0.004)
def teeth_look(p, n, i):
    gold = smooth(0.0125, 0.0105, np.abs(p[:, 0] - (0.004 + (5.5 / 8 * 2 - 1) * 0.077))) * (p[:, 1] > 1.6)
    c = blend(paint(p, 0xf6efdd) * (0.75 + 0.25 * i['ao'])[:, None], paint(p, 0xffb62e), gold); return c, 0.2 + 0 * gold, gold

# ---------------------------------------------------------------- body
def torso(p):
    q = fold(p)
    d = melt(0.09, egg(p, (0, 1.30, 0.0), (0.205, 0.17, 0.135)), egg(p, (0, 1.12, 0.0), (0.148, 0.17, 0.112)), egg(p, (0, 1.0, 0.0), (0.142, 0.1, 0.115)))
    d = smin(d, egg(q, (0.085, 1.345, -0.093), (0.096, 0.072, 0.058), turn(0.1, 0.25, 0.12)), 0.022)
    d = smin(d, egg(q, (0.165, 1.27, 0.03), (0.075, 0.14, 0.085)), 0.05)
    return smin(d, limb(q, (0.05, 1.45, 0.03), (0.2, 1.42, 0.02), 0.06, 0.065), 0.05)
def chest(p):
    d = torso(p); q = fold(p)
    for r in range(3):
        y = 1.225 - r * 0.052; d = smin(d, egg(q, (0.032, y, -0.108 + r * 0.004), (0.034, 0.028, 0.0215)), 0.009)
    return smax(d, np.abs(p[:, 0]) - 0.15, 0.02)
def skin_look(p, n, i):
    under = smooth(0.1, -0.35, n[:, 2] + 0.25 * (clouds(p * 12) - 0.5)); top = blend(paint(p, TOP), paint(p, 0x5b93ad), clouds(p * 9) * 0.5)
    c = blend(top, paint(p, BELLY) * (0.95 + 0.1 * clouds(p * 14))[:, None], under); return c * (0.5 + 0.5 * smooth(-0.6, 0.0, i['curv']))[:, None] + (smooth(0.2, 0.7, i['curv']) * 0.05)[:, None], 0.5

def arm(p):
    a = lambda t, x=0, z=0: rig.sh + rig.dir * t + turn(rz=rig.spread) @ V(x, 0, z)
    d = egg(p, a(0.0, 0.012), (0.083, 0.094, 0.083), turn(rz=rig.spread)); d = smin(d, egg(p, a(0.045, 0.028), (0.062, 0.09, 0.068), turn(rz=rig.spread)), 0.03)
    d = smin(d, limb(p, a(0.05), a(0.27), 0.058, 0.043), 0.04); d = smin(d, egg(p, a(0.155, -0.004, -0.024), (0.049, 0.078, 0.046), turn(rz=rig.spread)), 0.022)
    d = smin(d, egg(p, a(0.135, 0.01, 0.026), (0.046, 0.085, 0.04), turn(rz=rig.spread)), 0.024); d = smin(d, limb(p, a(0.27), a(0.53), 0.044, 0.034), 0.03)
    d = smin(d, egg(p, a(0.335, 0.016, -0.004), (0.045, 0.082, 0.049), turn(rz=rig.spread)), 0.03); d = smin(d, egg(p, a(0.33, -0.014, 0.008), (0.038, 0.07, 0.042), turn(rz=rig.spread)), 0.026)
    fin = p - a(0.36, 0, 0.0); f = fin @ turn(rz=rig.spread); u, v = f[:, 2], f[:, 1]
    blade = smax(smax(np.hypot(u - 0.02, v + 0.03) - 0.088, -(np.hypot(u - 0.075, v + 0.09) - 0.072), 0.01), -(u - 0.02), 0.01); return smin(d, smax(blade, np.abs(f[:, 0] - 0.012) - 0.007, 0.007), 0.018)
def arm_look(p, n, i):
    m = turn(rz=rig.spread); k = n @ m; f = (p - rig.sh) @ m
    under = smooth(0.2, 0.36, -(i['n'] @ m)[:, 0] + 0.4 * (clouds(p * 11) - 0.5) + 0.05); top = blend(paint(p, TOP), paint(p, 0x5b93ad), smooth(0.3, 0.75, clouds(p * 10)) * 0.6)
    top = blend(top, paint(p, DEEP), smooth(0.35, 0.9, k[:, 0]) * 0.3); c = blend(top, paint(p, BELLY), under)
    band = smooth(0.0125, 0.0105, np.abs(-f[:, 1] - 0.205)) + smooth(0.0045, 0.0025, np.abs(-f[:, 1] - 0.226)); c = blend(c, paint(p, 0x14283a), np.clip(band, 0, 1) * 0.9)
    c = c * (0.58 + 0.42 * smooth(-0.6, 0.02, i['curv']))[:, None] + (smooth(0.4, 0.9, i['curv']) * 0.05)[:, None]; return c, 0.5
glove = hand(rig, 1.12, BIG)
def glove_edge(p):
    q = rig.hand(p) / BIG; return q[:, 1] + 0.108
def gloved(p):
    d = glove(p); return d - 0.0026 * smooth(-0.001, 0.002, glove_edge(p)) - 0.003 * smooth(0.006, 0.0, np.abs((rig.hand(p) / BIG)[:, 1] - 0.012) - 0.012)
def glove_look(p, n, i):
    q = rig.hand(p) / BIG; cloth_c, r = cloth(0x23262d, 0x0c0d11, 0.7)(p, n, i); on = smooth(-0.001, 0.001, glove_edge(p)); skin = blend(paint(p, TOP) * 0.95, paint(p, BELLY), smooth(-0.1, 0.4, -(n @ turn(rz=rig.spread))[:, 0]))
    skin = skin * (0.55 + 0.45 * smooth(-0.6, 0, i['curv']))[:, None]
    pad = smooth(0.0165, 0.015, np.maximum(np.abs(q[:, 2] - 0.0) - 0.013, np.abs(q[:, 1] + 0.055) - 0.011) + 0.008) * smooth(0.2, 0.6, (n @ turn(rz=rig.spread))[:, 0]); cloth_c = blend(cloth_c, paint(p, 0xff6a2b), pad)
    strap = smooth(0.0125, 0.0115, np.abs(q[:, 1] - 0.012)); cloth_c = blend(cloth_c, paint(p, 0xff6a2b) * 0.95, strap)
    nail = smooth(0.0, 0.3, 0) if False else 0; return blend(skin, cloth_c, on), np.where(on > 0.5, 0.68, 0.48)

# ---------------------------------------------------------------- clothes
def shell(p): return smin(torso(p), egg(p, (0, 1.435, 0.075), (0.15, 0.075, 0.07)), 0.07) - 0.016
def vest_area(p):
    q = fold(p); gap = 0.02 + 0.075 * smooth(1.13, 1.47, p[:, 1]); gap = np.where(p[:, 2] < 0.02, q[:, 0] - gap, 1)
    hole = np.where(q[:, 0] > 0.12, np.hypot((q[:, 1] - 1.385) / 1.12, q[:, 2] - 0.004) - 0.097, 0.1); d = smax(-hole, 1.052 + 0.006 * np.cos(p[:, 0] * 22) - p[:, 1], 0.01); return smax(d, -gap, 0.014)
def collar(p):
    c = p[:, 1] - 1.475 - 0.35 * (p[:, 2] - 0.02); r = np.hypot(p[:, 0] * 0.96, p[:, 2] - 0.022) - 0.139 - 0.12 * c; a = np.abs(np.arctan2(p[:, 0], -(p[:, 2] - 0.02)))
    s = smax(np.abs(r) - 0.0165 - 0.006 * np.cos(c * 60), np.abs(c) - 0.038, 0.016); return smax(s, (0.72 - a) * 0.13, 0.016)
def vest(p):
    puff = 0.0095 * np.sqrt(np.abs(np.sin((p[:, 1] - 1.06) * np.pi / 0.074))) * smooth(1.46, 1.4, p[:, 1]); wr = 0.004 * (clouds(p * V(17, 34, 17)) - 0.5)
    return smin(smax(shell(p) - 0.012 - puff - wr, vest_area(p), 0.014), collar(p), 0.012)
def vest_fine(p):
    line = np.abs(((p[:, 1] - 1.06) / 0.074 + 0.5) % 1 - 0.5) * 0.074; wr = 0.0022 * (clouds(p * V(34, 90, 34)) - 0.5) * smooth(0.03, 0.0, line)
    return seam(line, 0.0022, 0.0022) + wr + stitches(p, line - 0.005, np.arctan2(p[:, 0], p[:, 2]) * 0.17) + 0.0004 * (noise(p * 600) - 0.5)
def vest_look(p, n, i):
    c, r = cloth(0x272c3a, 0x0b0d14, 0.5, 0.1, 0.09)(p, n, i); q = fold(p); org = cloth(0xff6a2b, 0x7c2208, 0.5, 0.06, 0.08)(p, n, i)[0]; v = p[:, 1] + 0.05 * q[:, 0]
    neck = smooth(0.004, 0.0, collar(p)); c = blend(c, org, np.clip(smooth(1.354, 1.3565, v) * smooth(0.0, 0.004, p[:, 2] - 0.02 + 9 * (p[:, 1] > 1.44)) + neck, 0, 1)); c = blend(c, paint(p, 0xe9ecef) * (0.6 + 0.4 * i['ao'])[:, None], smooth(0.0115, 0.0095, np.abs(v - 1.318)) * (1 - neck))
    trim = smooth(0.0065, 0.005, np.abs(vest_area(p) + 0.004)) * (1 - neck); return blend(c, paint(p, 0x11131a), trim), 0.44
def gear(p):
    q = fold(p); base = shell(p) - 0.012
    belt = smax(np.abs(base) - 0.0075, np.abs(p[:, 1] - 1.05) - 0.017, 0.005)
    out = np.minimum(belt, brick(p, (0, 1.05, -0.158), (0.034, 0.021, 0.008), 0.006))
    out = np.minimum(out, brick(p, (0.142, 1.03, -0.095), (0.036, 0.048, 0.024), 0.012, turn(0, -0.75, 0))); out = np.minimum(out, brick(p, (0.142, 1.063, -0.099), (0.039, 0.018, 0.026), 0.007, turn(0, -0.75, 0)))
    return np.minimum(out, brick(p, (-0.158, 1.03, -0.062), (0.03, 0.043, 0.024), 0.011, turn(0, 1.05, 0)))
def gear_look(p, n, i):
    c, r = cloth(0x4b4f3f, 0x1c1d16, 0.78)(p, n, i); belt = smooth(0.0185, 0.0175, np.abs(p[:, 1] - 1.05)) * (length(p - V(0.142, 1.04, -0.1)) > 0.056) * (length(p - V(-0.158, 1.03, -0.062)) > 0.052); c = blend(c, paint(p, 0x17181d), belt); b = (np.abs(p[:, 0]) < 0.036) & (p[:, 2] < -0.1) & (np.abs(p[:, 1] - 1.05) < 0.024); c = blend(c, paint(p, 0xd9dde2) * (0.7 + 0.3 * i['ao'])[:, None], b * 1.0); return c, np.where(b, 0.28, 0.75), b * 1.0

def pants(p):
    q = fold(p); x = rig.hip
    d = melt(0.05, egg(p, (0, 0.99, 0.002), (0.18, 0.115, 0.146)), limb(q, (x, 0.9, 0.002), (x + 0.012, 0.72, 0.004), 0.103, 0.098)); d = smin(d, limb(q, (x + 0.012, 0.72, 0.004), (x + 0.008, 0.47, -0.004), 0.097, 0.086), 0.03)
    d = smin(d, limb(q, (x + 0.008, 0.47, -0.004), (x + 0.004, 0.24, 0.01), 0.086, 0.081), 0.03); d = smin(d, limb(q, (x + 0.004, 0.24, 0.01), (x, 0.165, 0.005), 0.08, 0.057), 0.03)
    d = d - bunch(p, x, 0.47, 0.075, 0.012, 58) - bunch(p, x, 0.225, 0.06, 0.022, 74, 2.0) - bunch(p, x, 0.85, 0.06, 0.009, 52, 5.0) - 0.008 * (clouds(p * V(14, 7, 14)) - 0.5)
    cuff = np.abs(np.hypot(q[:, 0] - x, (p[:, 2] - 0.004)) - 0.05) - 0.011; cuff = smax(cuff, np.abs(p[:, 1] - 0.148) - 0.026, 0.008); d = smin(d, cuff, 0.006)
    pocket = brick(q, (x + 0.099, 0.665, 0.004), (0.02, 0.075, 0.058), 0.014, turn(0, 0, 0.03)); d = smin(d, pocket, 0.006); d = smin(d, brick(q, (x + 0.103, 0.725, 0.004), (0.023, 0.022, 0.062), 0.007, turn(0, 0, 0.03)), 0.003)
    return smax(d, p[:, 1] - 1.045, 0.01)
def pants_fine(p):
    q = fold(p); s = np.abs(q[:, 0] - rig.hip - 0.02) + 9 * (q[:, 0] < rig.hip); side = np.abs(p[:, 2] - 0.004); rib = 0.0016 * np.sin(np.arctan2(q[:, 0] - rig.hip, p[:, 2]) * 34) * smooth(0.176, 0.17, p[:, 1])
    knee = np.abs(np.hypot((q[:, 0] - rig.hip) / 0.9, (p[:, 1] - 0.51) / 1.3) - 0.062) + 9 * (p[:, 2] > -0.02)
    return rib + seam(knee) + stitches(p, knee - 0.004, np.arctan2(q[:, 0] - rig.hip, p[:, 1] - 0.51) * 0.07) + seam(side + 9 * (np.abs(q[:, 0] - rig.hip) < 0.05)) + 0.0022 * (clouds(p * V(48, 26, 48)) - 0.5)
def pants_look(p, n, i):
    c, r = cloth(0xb59a72, 0x5a4330, 0.9, 0.16, 0.08)(p, n, i); cuff = smooth(0.178, 0.174, p[:, 1]); c = blend(c, cloth(0x2b2d35, 0x101116)(p, n, i)[0], cuff); q = fold(p)
    tag = (np.abs(q[:, 0] - 0.231) < 0.02) & (np.abs(p[:, 1] - 0.722) < 0.009) & (np.abs(p[:, 2] + 0.03) < 0.014) & (p[:, 0] > 0); return blend(c, paint(p, 0xff6a2b), tag * 1.0), r

X = rig.hip
shoe, shoe_fine, shoe_paint = sneaker(X, 1.27)
shoe_look = shoe_paint(0xf1ede4, 0xff6a2b, 0x272c3a)
def tail(p):
    d = rope(p, [(0, 0.99, 0.06), (0, 0.955, 0.16), (0, 0.885, 0.29), (0, 0.835, 0.40), (0, 0.85, 0.47)], [0.085, 0.07, 0.048, 0.031, 0.02], 16, 0.02); d = np.where(True, d, d)
    u, v = p[:, 2] - 0.43, p[:, 1] - 0.85; flat = np.stack([0 * u, v, u], -1)
    up = rope(flat, [(0, -0.02, -0.02), (0, 0.07, 0.045), (0, 0.17, 0.135), (0, 0.235, 0.2)], [0.044, 0.043, 0.026, 0.006], 12); dn = rope(flat, [(0, 0.0, -0.01), (0, -0.07, 0.03), (0, -0.135, 0.085)], [0.04, 0.03, 0.006], 10); fin = smin(up, dn, 0.03)
    return smin(d, smax(fin, np.abs(p[:, 0]) - 0.0075 - 0.05 * np.clip(-fin, 0, 0.04), 0.01), 0.03)
def tail_look(p, n, i):
    under = smooth(-0.1, -0.3, i['n'][:, 1] + 0.4 * (clouds(p * 12) - 0.5)) * smooth(0.42, 0.36, p[:, 2]); top = blend(paint(p, TOP), paint(p, DEEP), smooth(0.36, 0.5, p[:, 2]) * 0.6); return blend(top, paint(p, BELLY), under) * (0.6 + 0.4 * smooth(-0.6, 0, i['curv']))[:, None], 0.5
def tail_bones(p):
    t = smooth(0.09, 0.15, p[:, 2]); e = smooth(0.25, 0.36, p[:, 2]); return dict(hips=1 - t, back=t * (1 - e), tip=t * e)
def chain_pts():
    a = np.linspace(-2.7, 2.7, 46); pts = np.array([(0.118 * np.sin(t), 1.455 - 0.052 * (1 + np.cos(t)), 0.02 - 0.15 * np.cos(t)) for t in a], F); both = lambda p: smin(chest(p), limb(p, (0.0, 1.64, 0.035), (0, 1.42, 0.018), 0.082, 0.12), 0.05)
    for _ in range(12): e = 0.003; g = np.stack([both(pts + V(*(e * k))) - both(pts - V(*(e * k))) for k in np.eye(3)], -1); g /= length(g)[:, None]; pts = pts - (both(pts) - 0.0068)[:, None] * g
    return pts.astype(F)
_c = chain_pts(); _m = _c[len(_c) // 2]
def chain(p):
    out = np.full(len(p), 9.0, F)
    for k in range(len(_c) - 1): out = np.minimum(out, limb(p, _c[k], _c[k + 1], 0.0058 + 0.0028 * (k % 2)))
    return smin(out, limb(p, _m + V(0, -0.01, -0.004), _m + V(0.002, -0.058, -0.004), 0.0145, 0.002), 0.004)
def chain_look(p, n, i):
    t = smooth(_m[1] - 0.017, _m[1] - 0.019, p[:, 1]); return blend(paint(p, 0xffb93a) * (0.55 + 0.45 * i['ao'])[:, None], paint(p, 0xf6efdd), t), 0.24 + 0.1 * t, 1 - t
ec, er = (0.128, 1.722, -0.158), 0.0385
ef, el = eye(ec, er, 0xffa51f, 0xf3ecd8, 0.3, 0.6, (-0.1, -0.05))
def lid(p):
    q = local(p, ec, turn(0, 0, -0.34)); s = np.abs(length(q) - er - 0.0036) - 0.0026; return smax(s, 0.004 - q[:, 1], 0.003)
def lid_look(p, n, i): return paint(p, 0x34617f) * (0.7 + 0.3 * i['ao'])[:, None], 0.45

b = lambda *u: (lambda p: rig.weights(p, u))
pieces = [
    Piece('head', head, ((-0.33, 1.38, -0.27), (0.33, 1.94, 0.25)), head_look, head_bones, 5000, head_fine, 'skin', cell=0.0045, res=1.5),
    Piece('teeth', teeth, ((-0.1, 1.55, -0.19), (0.11, 1.68, -0.08)), teeth_look, only('head'), 620, cell=0.002, res=1.5),
    Piece('eye', ef, ((0.08, 1.67, -0.21), (0.18, 1.77, -0.1)), el, sided('eye'), 220, None, 'eye', True, 0.003, 2.2),
    Piece('lid', lid, ((0.075, 1.67, -0.215), (0.185, 1.775, -0.1)), lid_look, sided('lid'), 200, None, 'skin', True, 0.0016, 1.0),
    Piece('chest', chest, ((-0.17, 1.0, -0.18), (0.17, 1.5, 0.12)), skin_look, b('body'), 700, None, 'skin', cell=0.006, res=0.8),
    Piece('arm', arm, ((0.14, 0.98, -0.15), (0.68, 1.55, 0.16)), arm_look, b('arms', 'body'), 1000, head_fine, 'skin', True, 0.005, 1.0),
    Piece('hand', gloved, ((0.46, 0.78, -0.12), (0.78, 1.13, 0.1)), glove_look, hand_bones(rig, BIG), 1500, None, 'canvas', True, 0.0026, 1.25),
    Piece('vest', vest, ((-0.3, 1.0, -0.23), (0.3, 1.56, 0.25)), vest_look, b('body', 'arms'), 2300, vest_fine, 'canvas', cell=0.0045, res=1.0),
    Piece('chain', chain, ((-0.17, 1.27, -0.2), (0.17, 1.5, 0.2)), chain_look, only('chest'), 900, cell=0.0026, res=0.8),
    Piece('gear', gear, ((-0.24, 0.96, -0.2), (0.24, 1.1, 0.2)), gear_look, b('body'), 700, None, 'canvas', cell=0.0045, res=0.8),
    Piece('pants', pants, ((-0.27, 0.11, -0.2), (0.27, 1.06, 0.2)), pants_look, b('body', 'legs', 'hips0'), 2600, pants_fine, 'canvas', cell=0.005, res=0.95),
    Piece('shoe', shoe, ((X - 0.1, -0.012, -0.28), (X + 0.1, 0.24, 0.12)), shoe_look, foot_bones, 1500, shoe_fine, 'rubber', True, 0.0032, 1.05),
    Piece('tail', tail, ((-0.12, 0.66, -0.04), (0.12, 1.12, 0.68)), tail_look, tail_bones, 800, head_fine, 'skin', cell=0.005, res=0.8),
]
hero = Hero('gnash', rig, pieces)
if __name__ == '__main__':
    import sys
    hero.make(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 1024, int(sys.argv[3]) if len(sys.argv) > 3 else 1)
