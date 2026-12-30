"""Dino: a small tyrant in a yellow raincoat. Big smile, bad temper, claws instead of shoes."""
from parts import *

K, AT, DOWN = 1.14, (0, 1.58, 0.02), (0, -0.018, 0)
g = lambda *p: grown(p, K, AT, DOWN)
rig = Rig(shoulder=0.234, high=0.262, hip=0.118, neck=0.35, arm=0.268, fore=0.258, spread=42, knuckle=0.126, pit=0.175, eye=g(0.098, 1.79, -0.078), jaw=(0, 1.6, 0), back=(0, 0.99, 0.12), tip=(0, 0.82, 0.36), sway='tail')
SKIN, DEEP, BELLY, SPIKE, COAT = 0x46a96c, 0x1c6350, 0xf6e6a8, 0xff7a2e, 0xffc21f
BIG = 1.28

# ---------------------------------------------------------------- head
MY = lambda z, x: 1.6225 - 0.30 * (z + 0.2) * smooth(-0.24, -0.05, z) + 0.125 * smooth(-0.15, 0.0, z)
def head(p):
    q = fold(p); d = melt(0.07, egg(p, (0, 1.735, 0.02), (0.142, 0.128, 0.142)), egg(p, (0, 1.675, -0.115), (0.118, 0.079, 0.142)), egg(p, (0, 1.605, -0.075), (0.105, 0.062, 0.132))); d = smin(d, limb(p, (0, 1.64, 0.05), (0, 1.42, 0.025), 0.105, 0.125), 0.08)
    d = smin(d, egg(q, (0.058, 1.703, -0.212), (0.045, 0.036, 0.04)), 0.03); d = smin(d, egg(q, (0.098, 1.79, -0.05), (0.052, 0.055, 0.058)), 0.03); d = smin(d, egg(q, (0.108, 1.66, -0.02), (0.05, 0.055, 0.07)), 0.05)
    brow = limb(q, (0.05, 1.818, -0.108), (0.145, 1.846, -0.05), 0.0185, 0.014); d = smin(d, brow, 0.02); d = smax(d, -ball(q, (0.098, 1.788, -0.09), 0.0385), 0.011)
    d = smax(d, -egg(q, (0.036, 1.722, -0.247), (0.0125, 0.008, 0.012), turn(0, 0, 0.5)), 0.006); wr = np.exp(-(((p[:, 2] + 0.165 + 0.3 * (p[:, 1] - 1.75)) % 0.026 - 0.013) / 0.004) ** 2) * smooth(1.725, 1.745, p[:, 1]) * smooth(-0.19, -0.18, p[:, 2]) * smooth(-0.1, -0.12, p[:, 2]) * smooth(0.06, 0.04, q[:, 0]); d = d + 0.003 * wr
    y = p[:, 1] - MY(p[:, 2], p[:, 0]); open_ = 0.0175 * smooth(0.0, -0.12, p[:, 2]) + 0.0025; cut = smax(np.abs(y) - open_, p[:, 2] - 0.012, 0.006); inner = smax(np.abs(p[:, 0]) - 0.3, -(d + 0.032), 0.004); d = smax(d, -smax(cut, inner, 0.004), 0.006); dim = egg(q, (0.123, 1.669, 0.006), (0.016, 0.022, 0.02)); return smax(d, -dim, 0.012)
def scales(p):
    a = np.arctan2(p[:, 0], p[:, 2] + 0.02); u, v = a * 11, p[:, 1] * 62; r = np.floor(v); fu = (u + 0.5 * (r % 2)) % 1 - 0.5; fv = v % 1 - 0.5; return 1 - np.clip(np.hypot(fu * 1.6, fv * 1.6), 0, 1)
def head_fine(p): return 0.0018 * scales(p) * smooth(-0.12, -0.02, p[:, 2]) + 0.0012 * (clouds(p * 62) - 0.5) - 0.0012 * smooth(0.6, 0.72, noise(p * 120))
def skin_color(p, n, i, belly, stripe):
    k = clouds(p * 10); c = blend(paint(p, SKIN), paint(p, 0x7fcf6a), smooth(0.45, 0.75, k) * 0.5); c = blend(c, paint(p, DEEP), stripe * 0.85); spots = smooth(0.66, 0.73, noise(p * 44 + 7)); c = blend(c, paint(p, 0xa8e27c), spots * 0.45 * (1 - stripe)); c = blend(c, paint(p, BELLY) * (0.93 + 0.12 * clouds(p * 16))[:, None], belly); return c * (0.6 + 0.4 * smooth(-0.7, 0.05, i['curv']))[:, None] + (smooth(0.35, 0.9, i['curv']) * 0.06)[:, None]
def head_look(p, n, i):
    q = fold(p); w = (clouds(p * 18) - 0.5) * 0.022; y = p[:, 1] - MY(p[:, 2], p[:, 0]); belly = smooth(0.006, -0.006, y + w * 0.5 + 0.35 * np.clip(p[:, 2] + 0.02, 0, 1)) * smooth(0.075, 0.05, p[:, 2]); z = p[:, 2] + 0.25 * (p[:, 1] - 1.75); stripe = smooth(0.25, 0.6, np.sin(z * 78 + 1.2 * np.sin(q[:, 0] * 30) + 6 * w * 10 * 0.2)) * smooth(-0.03, 0.02, p[:, 2]) * smooth(0.03, 0.06, y) * smooth(0.02, 0.06, q[:, 0]); c = skin_color(p, n, i, belly, stripe)
    blush = smooth(0.04, 0.0, length(q - V(0.128, 1.685, -0.085)) - 0.012); c = blend(c, paint(p, 0xff9d6a), blush * 0.55 * (1 - belly)); open_ = 0.0165 * smooth(-0.02, -0.12, p[:, 2]) + 0.0025; inside = smooth(open_ + 0.001, open_ - 0.003, np.abs(y)) * smooth(0.014, 0.004, p[:, 2]) * smooth(0.95, 0.75, i['ao']); c = blend(c, paint(p, 0x7a1f35), inside); return c, np.where(inside > 0.5, 0.25, 0.46 + 0.1 * (k_(p) - 0.5))
def k_(p): return clouds(p * 40)
def edge_pts(n, up):
    """Points along the lip, from the left corner of the mouth around the front to the right one."""
    out = []
    for t in np.linspace(-1, 1, n):
        a = t * 1.95; x, z = 0.1 * np.sin(a) * (1.0 if abs(t) > 0.3 else 1.0), -0.115 - 0.118 * np.cos(a); out.append((x, float(MY(np.array([z]), 0)[0]), z, t))
    return out
def teeth(p):
    out = np.full(len(p), 9.0, F)
    for up, n, long_ in ((1, 13, 0.0265), (-1, 11, 0.0185)):
        for x, y, z, t in edge_pts(n, up):
            pt = V(x, y + up * 0.018, z); o = V(x, 0, z + 0.1); o = o / length(o); g = V(0, 0, 0)
            for _ in range(10):
                e = 0.004; v = float(head(pt[None])[0]); gr = np.array([float(head((pt + V(*(e * k)))[None])[0]) - float(head((pt - V(*(e * k)))[None])[0]) for k in np.eye(3)], F); gr[1] = 0; gr /= max(1e-6, float(length(gr))); pt = pt - (v + 0.0125) * gr
            big = 1 - 0.35 * abs(t); wob = 1 + 0.25 * np.sin(x * 260 + up); out = np.minimum(out, limb(p, pt, pt + V(0, -up * long_ * big * wob, 0) + gr * 0.004, 0.0105 * big, 0.0016))
    return out
def teeth_look(p, n, i): return paint(p, 0xfffaea) * (0.7 + 0.3 * i['ao'])[:, None], 0.22
def tongue(p): return egg(p, (0, 1.6, -0.12), (0.05, 0.014, 0.085))
SPIKES = [((0, 1.853, -0.035), 0.05, 0.7), ((0, 1.866, 0.045), 0.066, 0.95), ((0, 1.828, 0.122), 0.074, 1.0), ((0, 1.745, 0.166), 0.07, 0.95), ((0, 1.655, 0.172), 0.055, 0.8)]
def spike(p, at, h, w):
    c = V(*at); axis = c - V(0, 1.72, 0.02); axis[0] = 0; axis = axis / length(axis); along = V(0, -axis[2], axis[1]); q = p - c + axis * 0.02; u, v = q @ along, q @ axis; lean = u + 0.55 * np.clip(v, 0, 1) ** 1.3 * -1.0; t = np.clip(v / (h + 0.02), 0, 1); return smax(smax(np.abs(lean) - 0.036 * w * (1 - t) ** 0.8, np.maximum(-v, v - h - 0.02), 0.008), np.abs(p[:, 0]) - 0.0145 * (1 - 0.65 * t), 0.008)
def crest(p):
    out = None
    for at, h, w in SPIKES: d = spike(p, at, h, w); out = d if out is None else np.minimum(out, d)
    return out
def horn_look(p, n, i): return blend(paint(p, 0xc93a12), paint(p, SPIKE), smooth(-0.4, 0.5, i['curv'] + 0.8 * (noise(p * V(60, 60, 60)) - 0.5) + 0.3)) * (0.55 + 0.45 * i['ao'])[:, None], 0.42
ec, er = (0.098, 1.79, -0.071), 0.0405
ef, el = eye(ec, er, 0xffb01c, 0xfff6e2, 0.32, 0.62, (-0.1, 0.02))
def lid(p):
    q = local(p, ec, turn(0, 0, -0.26)); s = np.abs(length(q) - er - 0.0036) - 0.0028; return smax(s, 0.0225 - q[:, 1], 0.003)
def lid_look(p, n, i): return paint(p, 0x2f8a63) * (0.7 + 0.3 * i['ao'])[:, None], 0.45

# ---------------------------------------------------------------- raincoat
def trunk(p):
    q = fold(p); d = melt(0.1, egg(p, (0, 1.30, 0.0), (0.198, 0.165, 0.15)), egg(p, (0, 1.12, -0.004), (0.192, 0.16, 0.162))); return smin(d, limb(q, (0.05, 1.42, 0.012), (0.212, 1.396, 0.006), 0.08, 0.084), 0.06)
def flare(p):
    y = p[:, 1]; a = np.arctan2(p[:, 0], p[:, 2]); r = 0.205 + 0.17 * np.clip(1.1 - y, 0, 1); wave = 0.0105 * np.sin(a * 7 + 1.0) * smooth(1.08, 0.9, y); return (np.hypot(p[:, 0] / 1.06, p[:, 2] / 0.92) - r - wave) * 0.9
def coat(p):
    q = fold(p); pull = 0.007 * np.abs(np.sin((q[:, 0] * 0.8 + p[:, 1]) * 42)) * smooth(0.11, 0.18, q[:, 0]) * smooth(0.1, 0.03, np.abs(p[:, 1] - 1.26)); skirt = smax(flare(p), p[:, 1] - 1.12, 0.05); d = smin(trunk(p) - 0.016, skirt, 0.05) - pull - 0.006 * (clouds(p * 11) - 0.5) - 0.006 * (0.5 + 0.5 * np.sin(p[:, 1] * 58 + 4 * clouds(p * 7))) ** 2 * np.exp(-((p[:, 1] - 1.13) / 0.06) ** 2); inside = smax(flare(p) + 0.014, p[:, 1] - 1.0, 0.03); d = smax(d, 0.858 - p[:, 1], 0.008); d = smax(d, -inside, 0.006)
    d = smax(d, -(limb(p, (0, 1.6, 0.0), (0, 1.35, 0.0), 0.1, 0.09)), 0.01); flap = smooth(0.029, 0.026, np.abs(p[:, 0] - 0.012)) * (p[:, 2] < 0) * smooth(1.45, 1.43, p[:, 1]); d = d - 0.0055 * flap; hem = smooth(0.0125, 0.0105, np.abs(p[:, 1] - 0.873)); d = d - 0.003 * hem
    for s in (-1, 1): d = smin(d, smax(np.abs(d) - 0.006, np.maximum(np.abs(q[:, 0] - 0.122) - 0.052, np.abs(p[:, 1] - 1.013) - 0.021) + 9 * (p[:, 2] > 0), 0.004), 0.003)
    d = smin(d, egg(p, (0, 1.405, 0.085), (0.165, 0.05, 0.085)), 0.03); d = smax(d, -(limb(p, (0, 1.6, 0.0), (0, 1.4, 0.0), 0.1, 0.09)), 0.01)
    hood = ring(p, (0, 1.468, 0.028), 0.142, 0.038, turn(-0.34)) - 0.006 * (clouds(p * 14) - 0.5); bag = egg(p, (0, 1.385, 0.165), (0.125, 0.115, 0.062), turn(0.25)); bag = smax(bag, -egg(p, (0, 1.485, 0.135), (0.088, 0.07, 0.036)), 0.02); return smin(smin(d, hood, 0.02), bag, 0.035)
def coat_fine(p):
    q = fold(p); return stitches(p, p[:, 1] - 0.888, np.arctan2(p[:, 0], p[:, 2]) * 0.25) + (stitches(p, np.abs(p[:, 0] - 0.012) - 0.023, p[:, 1]) + seam(np.abs(p[:, 0] - 0.012) - 0.0285, 0.0016, 0.002)) * (p[:, 2] < 0) + 0.0012 * (clouds(p * 40) - 0.5) + 0.0006 * smooth(0.72, 0.8, noise(p * 170))
RUBBER, LINING = cloth(COAT, 0xa65a00, 0.3, 0.05, 0.07), cloth(0x2f5fa8, 0x0c1f45, 0.8, 0.1, 0.05)
def coat_look(p, n, i):
    c, r = RUBBER(p, n, i); lining = np.clip(smooth(0.004, 0.0, egg(p, (0, 1.485, 0.135), (0.092, 0.074, 0.04))) * (p[:, 1] > 1.38) + smooth(0.134, 0.126, np.hypot(p[:, 0], p[:, 2] - 0.028 + 0.34 * (p[:, 1] - 1.468))) * (p[:, 1] > 1.42) + smooth(-0.0065, -0.0085, flare(p)) * smooth(1.02, 1.0, p[:, 1]), 0, 1); c = blend(c, LINING(p, n, i)[0], lining); hem = smooth(0.0125, 0.0115, np.abs(p[:, 1] - 0.873)) * (1 - lining); c = blend(c, paint(p, 0xf3f5f5) * (0.6 + 0.4 * i['ao'])[:, None], hem); drops = smooth(0.74, 0.78, noise(p * 170)) * (1 - lining); return blend(c, paint(p, 0xfff0a8), drops * 0.5), r + 0.45 * lining - 0.12 * drops
def surface(x, y, out=0.0):
    z = np.linspace(-0.35, 0, 500, dtype=F); d = coat(np.stack([0 * z + x, 0 * z + y, z], -1)); return V(x, y, float(z[np.argmax(d < 0)]) - out)
TOG = [surface(0.012, y, 0.004) for y in (1.345, 1.235, 1.125)]
def toggles(p):
    out = np.full(len(p), 9.0, F)
    for c in TOG:
        out = np.minimum(out, limb(p, c + V(-0.022, 0, -0.006), c + V(0.022, 0, -0.006), 0.0095)); out = np.minimum(out, limb(p, c + V(-0.05, 0, 0.004), c + V(0.05, 0, 0.004), 0.0045))
        for s in (-1, 1): out = np.minimum(out, brick(p, c + V(s * 0.052, 0, 0.005), (0.014, 0.013, 0.006), 0.004, turn(0, s * -0.25)))
    return out
def toggles_look(p, n, i):
    c = paint(p, 0x5b3a22); 
    for t in TOG:
        c = blend(c, blend(paint(p, 0x8a5a30), paint(p, 0xc08a50), smooth(0.4, 0.7, noise(p * V(60, 400, 400)))), (limb(p, t + V(-0.022, 0, -0.006), t + V(0.022, 0, -0.006), 0.0105) < 0) * 1.0)
    return c * (0.55 + 0.45 * i['ao'])[:, None], 0.5
def lane(p): f = (p - rig.sh) @ turn(rz=rig.spread); return f, -f[:, 1], np.arctan2(f[:, 0], f[:, 2])
def sleeve(p):
    f, t, a = lane(p); rad = np.interp(t, [-0.08, 0, 0.14, 0.28, 0.38], [0.065, 0.092, 0.09, 0.092, 0.099]).astype(F); w = 2.4 * clouds(p * 8) + 0.9 * np.sin(a + 0.6); s = (0.5 + 0.5 * np.sin(t * 60 + w * 2.2)) ** 1.5; amt = 0.011 * np.exp(-((t - 0.26) / 0.07) ** 2) + 0.007 * np.exp(-((t - 0.09) / 0.05) ** 2); d = (np.hypot(f[:, 0] - 0.004, f[:, 2]) - rad - amt * (s - 0.35) - 0.005 * (clouds(p * 13) - 0.5)) * 0.92; d = smax(d, -t - 0.045, 0.05); d = smax(d, t - 0.372, 0.008); d = smax(d, -smax(np.hypot(f[:, 0] - 0.004, f[:, 2]) - 0.079, 0.3 - t, 0.004), 0.006); return d - 0.0045 * smooth(0.0155, 0.013, np.abs(t - 0.35))
def sleeve_fine(p):
    f, t, a = lane(p); return stitches(p, t - 0.329, a * 0.09) + seam(np.abs(t - 0.01 - 0.03 * np.cos(a)), 0.0016, 0.003) + 0.0012 * (clouds(p * 40) - 0.5) + 0.0006 * smooth(0.72, 0.8, noise(p * 170))
def sleeve_look(p, n, i):
    f, t, a = lane(p); c, r = RUBBER(p, n, i); inner = (np.hypot(f[:, 0] - 0.004, f[:, 2]) < 0.083) * (t > 0.295) * 1.0; c = blend(c, LINING(p, n, i)[0], inner); drops = smooth(0.74, 0.78, noise(p * 170)) * (1 - inner); return blend(c, paint(p, 0xfff0a8), drops * 0.5), r + 0.4 * inner
def fore(p):
    a = lambda t, x=0, z=0: rig.sh + rig.dir * t + turn(rz=rig.spread) @ V(x, 0, z)
    d = limb(p, a(0.2), a(0.32), 0.052, 0.054); d = smin(d, egg(p, a(0.35, 0.006, 0), (0.054, 0.09, 0.056), turn(rz=rig.spread)), 0.03); return smin(d, limb(p, a(0.36), a(0.53), 0.05, 0.037), 0.03)
def fore_look(p, n, i):
    k = i['n'] @ turn(rz=rig.spread); f, t, a = lane(p); belly = smooth(0.25, 0.5, -k[:, 0] + 0.4 * (clouds(p * 12) - 0.5)); stripe = smooth(0.35, 0.65, np.sin(t * 95 + 1.5 * np.sin(a))) * smooth(-0.1, 0.4, k[:, 0]); return skin_color(p, n, i, belly, stripe), 0.46
def claw_tips(p):
    q = rig.hand(p) / BIG; return q
def claws_hand(p): return hand(rig, 1.22, BIG, 3, 0.94)(p)
def hand_look(p, n, i):
    q = rig.hand(p) / BIG; k = i['n'] @ turn(rz=rig.spread); belly = smooth(0.45, 0.7, -k[:, 0]) * smooth(0.0, -0.02, q[:, 1]); c = skin_color(p, n, i, belly, 0 * belly); nail = smooth(-0.03, -0.034, q[:, 0]) * smooth(-0.128, -0.135, q[:, 1]) * smooth(-0.04, -0.03, q[:, 2]); return blend(c, paint(p, 0xfff3d6), nail), 0.46 - 0.15 * nail

# ---------------------------------------------------------------- shorts, legs, feet, tail
X = rig.hip
def shorts(p):
    q = fold(p); d = melt(0.05, egg(p, (0, 0.96, 0.0), (0.176, 0.1, 0.142)), limb(q, (X, 0.88, 0.0), (X + 0.012, 0.7, 0.002), 0.105, 0.108)); d = d - bunch(p, X, 0.82, 0.08, 0.009, 52, 6.0) - 0.006 * (clouds(p * 13) - 0.5); d = smax(d, 0.585 - p[:, 1], 0.01); r = np.hypot(q[:, 0] - X - 0.012, p[:, 2] - 0.002); cuff = smax(np.abs(r - 0.112) - 0.011, np.abs(p[:, 1] - 0.6) - 0.028, 0.009); d = smax(d, -smax(r - 0.093, p[:, 1] - 0.63, 0.004), 0.006); return smin(d, cuff, 0.005)
def shorts_fine(p):
    q = fold(p); s = np.abs(p[:, 2]) + 9 * (q[:, 0] < X); return seam(s) + stitches(p, s - 0.006, p[:, 1]) + 0.0016 * (noise(p * V(500, 120, 500)) - 0.5) + 0.0022 * (clouds(p * V(44, 24, 44)) - 0.5)
def shorts_look(p, n, i):
    c, r = cloth(0x3f679f, 0x132340, 0.9, 0.2, 0.14)(p, n, i); worn = smooth(0.5, 0.72, clouds(p * 14)) * 0.35 + smooth(0.4, 0.9, i['curv']) * 0.3; c = blend(c, paint(p, 0xa9c2de), worn); cuff = smooth(0.6295, 0.627, p[:, 1]); return blend(c, cloth(0x9fb7d3, 0x4a5f80, 0.9)(p, n, i)[0], cuff * 0.85), r
def leg(p):
    q = p; x = X; d = limb(q, (x + 0.012, 0.74, 0.0), (x + 0.008, 0.5, -0.004), 0.088, 0.078); d = smin(d, egg(q, (x + 0.008, 0.44, 0.016), (0.075, 0.13, 0.085)), 0.05); d = smin(d, limb(q, (x + 0.004, 0.36, 0.01), (x, 0.1, 0.006), 0.062, 0.055), 0.04); d = smin(d, egg(q, (x + 0.008, 0.5, -0.05), (0.052, 0.05, 0.042)), 0.03)
    d = smin(d, egg(q, (x, 0.055, -0.035), (0.064, 0.05, 0.092)), 0.04)
    for dx, dz, l in ((-0.048, -0.088, 0.088), (0.004, -0.105, 0.105), (0.054, -0.086, 0.086)): d = smin(d, limb(q, (x + dx * 0.45, 0.056, -0.06), (x + dx, 0.037, -0.03 - l * 1.35), 0.039, 0.0325), 0.016)
    d = smin(d, limb(q, (x, 0.06, 0.05), (x + 0.004, 0.034, 0.088), 0.036, 0.027), 0.02); return smax(d, 0.002 - p[:, 1], 0.012)
def leg_fine(p): return head_fine(p + V(0, 0, 0.3)) * 0.8 - 0.002 * np.exp(-(((p[:, 1] - 0.12) % 0.03 - 0.015) / 0.004) ** 2) * smooth(0.2, 0.16, p[:, 1]) * smooth(0.08, 0.1, p[:, 1])
def leg_look(p, n, i):
    belly = smooth(0.35, 0.6, i['n'][:, 2] * 0.6 + 0.3 * (clouds(p * 11) - 0.5)) * smooth(0.12, 0.2, p[:, 1]); a = np.arctan2(p[:, 0] - X, p[:, 2]); stripe = smooth(0.35, 0.65, np.sin(p[:, 1] * 74 + 1.4 * np.sin(a * 2))) * smooth(0.14, 0.2, p[:, 1]) * smooth(0.0, 0.3, i['n'][:, 0]); c = skin_color(p, n, i, belly, stripe); return blend(c, paint(p, 0x2a5a48), smooth(0.02, 0.012, p[:, 1]) * 0.6), 0.48
def nails(p):
    out = np.full(len(p), 9.0, F)
    for dx, l in ((-0.048, 0.088), (0.004, 0.105), (0.054, 0.086)): a = V(X + dx, 0.04, -0.03 - l * 1.35 - 0.012); out = np.minimum(out, limb(p, a, a + V(dx * 0.12, -0.022, -0.052), 0.0225, 0.004))
    out = np.minimum(out, limb(p, (X + 0.004, 0.036, 0.098), (X + 0.006, 0.014, 0.132), 0.017, 0.003)); return smax(out, 0.002 - p[:, 1], 0.004)
def leg_bones(p):
    k1 = smooth(0.545, 0.445, p[:, 1]); k2 = smooth(0.13, 0.07, p[:, 1]); return dict(thighR=1 - k1, shinR=k1 * (1 - k2), footR=k1 * k2)
TAIL = [(0, 0.965, 0.04), (0, 0.9, 0.2), (0, 0.79, 0.38), (0, 0.715, 0.55), (0, 0.74, 0.7), (0, 0.82, 0.79)]
_t = curve(TAIL, 26); _tl = np.concatenate([[0], np.cumsum(length(_t[1:] - _t[:-1]))]); _tr = np.interp(_tl / _tl[-1], [0, 0.2, 0.5, 0.8, 1], [0.118, 0.105, 0.07, 0.038, 0.012]).astype(F)
def tail_at(p):
    best = np.full(len(p), 9.0, F); s = np.zeros(len(p), F)
    for k in range(len(_t) - 1):
        a, ab = _t[k], _t[k + 1] - _t[k]; t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1); d = length(p - a - t[:, None] * ab) - (_tr[k] + (_tr[k + 1] - _tr[k]) * t); on = d < best; best = np.where(on, d, best); s = np.where(on, _tl[k] + t * (_tl[k + 1] - _tl[k]), s)
    return best, s
def tail(p): return tail_at(p)[0]
def tail_look(p, n, i):
    d, s = tail_at(p); belly = smooth(0.25, 0.5, -i['n'][:, 1] + 0.4 * (clouds(p * 11) - 0.5)); stripe = smooth(0.2, 0.55, np.sin(s * 62 + 0.5)) * smooth(-0.3, 0.2, i['n'][:, 1]); return skin_color(p, n, i, belly, stripe) * (0.7 + 0.3 * i['ao'])[:, None], 0.46
def tail_fine(p): return 0.8 * head_fine(p + V(0, 0, 0.2))
def tail_bones(p): d, s = tail_at(p); t = smooth(0.05, 0.13, s); e = smooth(0.32, 0.5, s); return dict(hips=1 - t, back=t * (1 - e), tip=t * e)
_ts = []
for s, h in ((0.2, 0.062), (0.32, 0.062), (0.44, 0.055), (0.55, 0.046), (0.65, 0.036), (0.74, 0.026)):
    k = int(np.searchsorted(_tl, s)) - 1; f = (s - _tl[k]) / (_tl[k + 1] - _tl[k]); at = _t[k] + (_t[k + 1] - _t[k]) * f; ax = (_t[k + 1] - _t[k]) / length(_t[k + 1] - _t[k]); up = np.cross(ax, V(1, 0, 0)); up = up if up[1] > 0 else -up; _ts.append((at + up * (np.interp(s, _tl, _tr) - 0.012), up.astype(F), ax, h))
def tail_spikes(p):
    out = np.full(len(p), 9.0, F)
    for at, up, ax, h in _ts:
        q = p - at; u, v = q @ ax, q @ up; t = np.clip(v / h, 0, 1); lean = u - 0.5 * np.clip(v, 0, 1); out = np.minimum(out, smax(smax(np.abs(lean) - h * 0.52 * (1 - t) ** 0.8, np.maximum(-v - 0.01, v - h), 0.006), np.abs(p[:, 0]) - 0.0115 * (1 - 0.6 * t), 0.006))
    return out

b = lambda *u: (lambda p: rig.weights(p, u))
pieces = [
    Piece('head', head, ((-0.21, 1.38, -0.29), (0.21, 1.9, 0.19)), head_look, b('head', 'neck', 'chest'), 4700, head_fine, 'skin', cell=0.0045, res=1.4),
    Piece('teeth', teeth, ((-0.13, 1.56, -0.27), (0.13, 1.7, 0.02)), teeth_look, only('head'), 1100, cell=0.0024, res=1.0),
    Piece('tongue', tongue, ((-0.06, 1.57, -0.22), (0.06, 1.63, -0.02)), lambda p, n, i: (paint(p, 0xe8607a) * (0.6 + 0.4 * i['ao'])[:, None], 0.3), only('head'), 160, None, 'eye', cell=0.004, res=0.5),
    Piece('crest', crest, ((-0.03, 1.6, -0.09), (0.03, 1.98, 0.27)), horn_look, only('head'), 760, None, 'skin', cell=0.003, res=0.9),
    Piece('eye', ef, ((0.05, 1.74, -0.12), (0.145, 1.84, -0.02)), el, sided('eye'), 240, None, 'eye', True, 0.003, 2.0),
    Piece('lid', lid, ((0.045, 1.735, -0.125), (0.15, 1.845, -0.02)), lid_look, sided('lid'), 200, None, 'skin', True, 0.0018, 1.0),
    Piece('coat', coat, ((-0.36, 0.83, -0.28), (0.36, 1.54, 0.28)), coat_look, b('body', 'arms'), 4000, coat_fine, 'rubber', cell=0.005, res=1.0),
    Piece('toggles', toggles, ((-0.07, 1.1, -0.25), (0.09, 1.37, -0.12)), toggles_look, only('chest'), 800, None, 'plain', cell=0.0026, res=0.8),
    Piece('sleeve', sleeve, ((0.12, 1.05, -0.14), (0.6, 1.52, 0.14)), sleeve_look, b('arms', 'body'), 1500, sleeve_fine, 'rubber', True, 0.0048, 0.9),
    Piece('fore', fore, ((0.28, 0.98, -0.09), (0.66, 1.34, 0.09)), fore_look, b('arms'), 420, head_fine, 'skin', True, 0.005, 0.8),
    Piece('hand', claws_hand, ((0.42, 0.78, -0.13), (0.76, 1.13, 0.11)), hand_look, hand_bones(rig, BIG), 1200, None, 'skin', True, 0.0028, 1.0),
    Piece('shorts', shorts, ((-0.26, 0.56, -0.18), (0.26, 1.07, 0.18)), shorts_look, b('body', 'legs'), 1500, shorts_fine, 'canvas', cell=0.005, res=0.8),
    Piece('leg', leg, ((X - 0.12, -0.012, -0.24), (X + 0.13, 0.84, 0.15)), leg_look, leg_bones, 1700, leg_fine, 'skin', True, 0.0045, 0.95),
    Piece('nails', nails, ((X - 0.09, -0.004, -0.26), (X + 0.1, 0.075, 0.15)), lambda p, n, i: (paint(p, 0xfff3d6) * (0.6 + 0.4 * i['ao'])[:, None], 0.3), only('footR'), 420, None, 'plain', True, 0.0024, 0.6),
    Piece('tail', tail, ((-0.13, 0.66, -0.09), (0.13, 1.1, 0.82)), tail_look, tail_bones, 1000, tail_fine, 'skin', cell=0.0055, res=0.8),
    Piece('tailspikes', tail_spikes, ((-0.02, 0.72, 0.1), (0.02, 1.08, 0.8)), horn_look, tail_bones, 620, None, 'skin', cell=0.003, res=0.6),
]
for q in pieces[:6]: grow(q, K, AT, DOWN)
hero = Hero('dino', rig, pieces)
if __name__ == '__main__':
    import sys
    hero.make(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 1024, int(sys.argv[3]) if len(sys.argv) > 3 else 1)
