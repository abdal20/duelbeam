"""Astronaut: a scruffy explorer. Two bright eyes live behind the visor, and the gold sun shade is the eyelid."""
from parts import *

HC, R = V(0, 1.722, 0.0), 0.183
rig = Rig(shoulder=0.246, high=0.258, hip=0.112, neck=0.36, arm=0.27, fore=0.262, spread=42, knuckle=0.131, pit=0.185, eye=(0, 1.722, 0), sway='')
WHITE, ORANGE, NAVY, GOLD, STEEL = 0xf3f1ea, 0xff7a1f, 0x23305a, 0xffb52e, 0xb9c1cb
BIG = 1.33

# ---------------------------------------------------------------- helmet
def visor_edge(p):
    x, y = p[:, 0], p[:, 1] - 1.716; return ((np.abs(x) / 0.143) ** 2.7 + (np.abs(y) / 0.112) ** 2.7) ** (1 / 2.7) - 1
def side(p, r, h, x, round_=0.006): return disc(fold(p), (x, 1.722, 0.0), r, h, round_, turn(0, 0, np.pi / 2))
def helmet(p):
    q = p - HC; d = egg(p, HC, (R, R * 0.985, R * 1.02)); d = smin(d, egg(p, (0, 1.70, 0.085), (0.12, 0.115, 0.13)), 0.05); e = visor_edge(p) * 0.115; front = smooth(-0.02, -0.06, p[:, 2])
    d = d - 0.0125 * smooth(0.021, 0.013, np.abs(e - 0.004)) * front; hole = smax(e + 0.008, p[:, 2] + 0.045, 0.004); d = smax(d, -hole, 0.006)
    d = smin(d, side(p, 0.068, 0.02, 0.176), 0.012); d = np.minimum(d, side(p, 0.05, 0.016, 0.194)); d = smax(d, -side(p, 0.028, 0.012, 0.211, 0.003), 0.004)
    ridge = smax(np.abs(np.hypot(q[:, 1], q[:, 2]) - R * 1.0) - 0.0095, np.abs(p[:, 0]) - 0.03, 0.007); ridge = smax(ridge, 0.03 - q[:, 2] - 0.4 * (q[:, 1] - 0.12), 0.01); d = smin(d, ridge, 0.008)
    d = smin(d, limb(p, (0.182, 1.785, 0.03), (0.196, 1.85, 0.05), 0.0125, 0.009), 0.006); lamp = smin(brick(p, (-0.176, 1.812, -0.03), (0.024, 0.026, 0.042), 0.012, turn(0, 0.12, 0.45)), limb(p, (-0.16, 1.77, -0.01), (-0.176, 1.812, -0.02), 0.014), 0.008); d = smin(d, lamp, 0.006)
    d = d + 0.004 * np.exp(-(length(p - V(0.095, 1.86, 0.07)) / 0.026) ** 2) + 0.0035 * np.exp(-(length(p - V(-0.12, 1.65, 0.12)) / 0.03) ** 2); d = smin(d, limb(p, (0, 1.6, 0.0), (0, 1.5, 0.0), 0.108, 0.104), 0.02); return smax(d, 1.52 - p[:, 1], 0.006)
SCRATCH = [((-0.11, 1.80, 0.12), 0.5), ((0.05, 1.84, 0.13), -0.7), ((0.14, 1.66, 0.08), 0.3)]
def helmet_fine(p):
    q = p - HC; line = np.abs(np.abs(p[:, 0]) - 0.052) + 9 * (q[:, 2] < 0.03); back = np.abs(q[:, 1] + 0.03) + 9 * (q[:, 2] < 0.06); return seam(line, 0.0018, 0.002) + seam(back, 0.0018, 0.002) + 0.0005 * (noise(p * 260) - 0.5) - 0.0006 * smooth(0.72, 0.8, noise(p * V(60, 320, 60)))
def helmet_look(p, n, i):
    q = p - HC; f = fold(p); c = paint(p, WHITE) * (0.95 + 0.06 * clouds(p * 12))[:, None]; dirt = smooth(0.52, 0.8, clouds(p * 7 + 3)) * smooth(1.76, 1.62, p[:, 1]); c = blend(c, paint(p, 0xb9ab98), 0.35 * dirt)
    e = visor_edge(p) * 0.115; rim = smooth(0.0265, 0.0245, e) * smooth(-0.074, -0.078, p[:, 2]); c = blend(c, paint(p, ORANGE), rim); inner = smooth(-0.005, -0.008, e) * smooth(-0.03, -0.045, p[:, 2]); c = blend(c, paint(p, 0x15151d), inner)
    cup = smooth(0.169, 0.172, f[:, 0]) * smooth(0.072, 0.0705, np.hypot(q[:, 1], q[:, 2])); c = blend(c, paint(p, NAVY), cup); c = blend(c, paint(p, STEEL), smooth(0.187, 0.189, f[:, 0]) * smooth(0.052, 0.051, np.hypot(q[:, 1], q[:, 2]))); stripe = smooth(0.0315, 0.0305, f[:, 0]) * (np.hypot(q[:, 1], q[:, 2]) > R * 1.012) * (p[:, 2] > -0.02); c = blend(c, paint(p, ORANGE), stripe)
    rod = smooth(0.003, 0.001, limb(p, (0.186, 1.80, 0.035), (0.196, 1.85, 0.05), 0.0125, 0.009)); c = blend(c, paint(p, NAVY), rod); box_ = smooth(0.003, 0.001, brick(p, (-0.176, 1.812, -0.03), (0.024, 0.026, 0.042), 0.012, turn(0, 0.12, 0.45))); c = blend(c, paint(p, NAVY), box_)
    # a hand-drawn star and a strip of tape on the back of the helmet
    u, v = p[:, 0] + 0.075, p[:, 1] - 1.80; a = np.arctan2(u, v); star = smooth(0.0015, -0.0005, np.hypot(u, v) - 0.026 * (0.62 + 0.38 * np.cos(a * 5))) * (p[:, 2] > 0.02); c = blend(c, paint(p, NAVY), star); u, v = (p[:, 0] - 0.1) * 0.8 + (p[:, 1] - 1.67) * 0.6, (p[:, 1] - 1.67) * 0.8 - (p[:, 0] - 0.1) * 0.6; tape = smooth(0.001, 0, np.maximum(np.abs(u) - 0.038, np.abs(v) - 0.0125)) * (p[:, 2] > 0.02); c = blend(c, paint(p, 0x9aa3ad), tape)
    gaiter = smooth(1.572, 1.568, p[:, 1]); c = blend(c, paint(p, 0x2b2f3d) * (0.8 + 0.2 * np.sin(p[:, 1] * 700))[:, None], gaiter)
    edge = (1 - gaiter) * smooth(0.6, 0.95, i['curv']) * smooth(0.6, 0.68, noise(p * 46)); c = blend(c, paint(p, 0x8c8f97), edge * 0.45); c = c * (0.62 + 0.38 * smooth(-0.6, 0.0, i['curv']))[:, None]; m = smooth(0.187, 0.189, f[:, 0]) * smooth(0.052, 0.051, np.hypot(q[:, 1], q[:, 2])); return c, np.where(cup > 0.5, 0.38, 0.3 + 0.2 * dirt), m * 0.9
def glass(p): return smax(smax(egg(p, HC, (R - 0.011, R - 0.013, R - 0.008)), visor_edge(p) * 0.115 + 0.0045, 0.002), p[:, 2] + 0.055, 0.002)
def glass_look(p, n, i):
    q = (p - HC) / R; c = blend(paint(p, 0x070a18), paint(p, 0x24386e), smooth(-0.1, 0.75, q[:, 1] + 0.3 * q[:, 0])); band = smooth(0.05, 0.02, np.abs(q[:, 1] * 0.8 + q[:, 0] * 0.55 - 0.42)) * 0.5 + smooth(0.02, 0.005, np.abs(q[:, 1] * 0.8 + q[:, 0] * 0.55 - 0.52)) * 0.4; c = blend(c, paint(p, 0x8fb8ff), band)
    dots = smooth(0.8, 0.86, noise(p * 210)) * smooth(-0.2, 0.5, -q[:, 1]) * 0.6; return blend(c, paint(p, 0xcfe0ff), dots), 0.05
def eyes(p):
    q = fold(p) - HC; oval = (np.hypot((q[:, 0] - 0.051) / 0.0255, (q[:, 1] - 0.0) / 0.047) - 1) * 0.027; return smax(np.abs(egg(p, HC, (R - 0.0085, R - 0.0105, R - 0.0055))) - 0.0022, np.maximum(oval, p[:, 2] + 0.05), 0.002)
def eyes_look(p, n, i):
    q = fold(p) - HC; oval = np.hypot((q[:, 0] - 0.051) / 0.0255, q[:, 1] / 0.047); return blend(paint(p, 0xfff3c4), paint(p, 0xffb63a), smooth(0.55, 1.0, oval)), 0.4
def shade(p):
    q = p - HC; el = np.arctan2(q[:, 1], -q[:, 2]); s = np.abs(egg(p, HC, (R + 0.0125, R + 0.0095, R + 0.0155)) - 0.0065) - 0.0036; s = smax(s, (0.50 + 1.1 * q[:, 0] ** 2 * 4 - el) * 0.17, 0.004); s = smax(s, (el - 1.62) * 0.17, 0.006); return smax(s, np.abs(p[:, 0]) - 0.158, 0.008)
def shade_look(p, n, i):
    q = p - HC; el = np.arctan2(q[:, 1], -q[:, 2]) - 1.1 * q[:, 0] ** 2 * 4; c = paint(p, GOLD) * (0.7 + 0.35 * smooth(0.5, 1.6, el))[:, None]; lip = smooth(0.6, 0.585, el); c = blend(c, paint(p, 0x5c3a08), lip * 0.8); wear = smooth(0.55, 0.62, noise(p * 40)) * smooth(0.3, 0.8, i['curv']); return blend(c, paint(p, 0xfff0c8), wear * 0.6) * (0.6 + 0.4 * i['ao'])[:, None], 0.2 + 0.2 * noise(p * 30), 0.92
def lamps(p): return np.minimum(ball(p, (0.198, 1.856, 0.052), 0.0125), brick(p, (-0.1755, 1.8125, -0.0725), (0.0165, 0.018, 0.004), 0.004, turn(0, 0.12, 0.45)))
def lamps_look(p, n, i): return blend(paint(p, 0xfff2cf), paint(p, 0xff4b2e), (p[:, 0] > 0) * 1.0), 0.4

# ---------------------------------------------------------------- suit
def rings(d, y, r, h): return smax(np.abs(d) - r, np.abs(y) - h, min(r, h) * 0.8)
def trunk(p):
    q = fold(p); d = melt(0.1, egg(p, (0, 1.32, 0.0), (0.212, 0.165, 0.155)), egg(p, (0, 1.13, 0.0), (0.178, 0.15, 0.142))); return smin(d, limb(q, (0.05, 1.425, 0.01), (0.225, 1.405, 0.006), 0.082, 0.088), 0.06)
def suit(p):
    q = fold(p); roll = 0.0085 * np.sqrt(np.abs(np.sin((p[:, 1] - 1.03) * np.pi / 0.046)) + 1e-4) * smooth(1.19, 1.165, p[:, 1]) * smooth(1.02, 1.04, p[:, 1]); pull = 0.008 * np.abs(np.sin((q[:, 0] * 0.8 + p[:, 1]) * 44)) * smooth(0.11, 0.18, q[:, 0]) * smooth(0.1, 0.03, np.abs(p[:, 1] - 1.27))
    d = trunk(p) - roll - pull - 0.006 * (clouds(p * 12) - 0.5); d = smax(d, 1.0 - p[:, 1], 0.014); yoke = 0.0075 * smooth(0.004, -0.004, 1.352 - 0.2 * q[:, 0] - p[:, 1]) ; d = d - yoke
    r = np.hypot(p[:, 0], p[:, 2] * 1.03); d = smin(d, smax(np.abs(r - 0.121) - 0.026, np.abs(p[:, 1] - 1.51) - 0.026, 0.014), 0.014); d = np.minimum(d, smax(np.abs(r - 0.13) - 0.0165, np.abs(p[:, 1] - 1.547) - 0.0145, 0.008)); return d
def suit_fine(p):
    q = fold(p); y = 1.352 - 0.2 * q[:, 0] - p[:, 1]; mid = np.abs(p[:, 0]) + 9 * (p[:, 2] > 0); return stitches(p, y - 0.007, p[:, 0] + p[:, 2]) + seam(y, 0.0018, 0.002) + 0.0022 * (clouds(p * V(40, 40, 40)) - 0.5) + seam(mid, 0.0014, 0.002) * smooth(1.2, 1.18, p[:, 1])
SUIT, TRIM, BLUE = cloth(WHITE, 0x7e7a86, 0.72, 0.07, 0.03), cloth(ORANGE, 0x8a2c06, 0.7, 0.08, 0.07), cloth(NAVY, 0x080c1e, 0.7, 0.12, 0.1)
def dusty(c, p, amount): return blend(c, paint(p, 0xa89c8c), amount * smooth(0.4, 0.75, clouds(p * 9 + 2)))
def suit_look(p, n, i):
    q = fold(p); c, r = SUIT(p, n, i); y = p[:, 1] - 1.352 + 0.2 * q[:, 0]; c = blend(c, BLUE(p, n, i)[0], smooth(-0.001, 0.001, y) * (p[:, 1] < 1.487)); c = blend(c, TRIM(p, n, i)[0], smooth(0.0075, 0.0065, np.abs(y + 0.0155))); rr = np.hypot(p[:, 0], p[:, 2] * 1.03)
    metal = smooth(1.533, 1.535, p[:, 1]) * (rr > 0.1); c = blend(c, paint(p, STEEL) * (0.65 + 0.35 * i['ao'])[:, None], metal); neck_ = smooth(1.485, 1.489, p[:, 1]) * (1 - metal); c = blend(c, TRIM(p, n, i)[0], neck_)
    # a planet patch on the chest
    u, v = p[:, 0] + 0.128, p[:, 1] - 1.39; rad = np.hypot(u, v); on = smooth(0.027, 0.0262, rad) * (p[:, 2] < 0); ring_ = np.abs(np.hypot((u * 0.9 + v * 0.43) / 0.024, (v * 0.9 - u * 0.43) / 0.0065) - 1) < 0.2; ball_ = rad < 0.0125; patch = blend(blend(paint(p, 0x3e57a8), paint(p, 0xffe08a), smooth(0.3, 0.15, np.abs(np.hypot((u * 0.9 + v * 0.43) / 0.024, (v * 0.9 - u * 0.43) / 0.0065) - 1))), paint(p, ORANGE), smooth(0.0132, 0.0118, rad)); patch = blend(patch, paint(p, 0xf6efdd), smooth(0.0232, 0.0244, rad)); c = blend(c, patch, on)
    return dusty(c, p, 0.25 * smooth(1.2, 1.05, p[:, 1])), np.where(metal > 0.5, 0.28, r), metal
PACK = V(0.0, 1.235, -0.172)
def pack(p):
    d = brick(p, PACK, (0.098, 0.066, 0.034), 0.017, turn(0.08)); d = smax(d, -brick(p, PACK + V(-0.03, 0.02, -0.036), (0.046, 0.024, 0.006), 0.004, turn(0.08)), 0.002); d = np.minimum(d, disc(p, PACK + V(0.056, 0.022, -0.036), 0.0205, 0.011, 0.004, turn(np.pi / 2 + 0.08))); d = np.minimum(d, brick(p, PACK + V(0.056, 0.022, -0.049), (0.0045, 0.0165, 0.005), 0.003, turn(0.08, 0, 0.6)))
    for k, x in enumerate((-0.062, -0.032, -0.002)): d = np.minimum(d, disc(p, PACK + V(x, -0.031, -0.034), 0.0105, 0.0095, 0.004, turn(np.pi / 2 + 0.08)))
    d = np.minimum(d, brick(p, PACK + V(0.056, -0.034, -0.034), (0.022, 0.011, 0.009), 0.004, turn(0.08)))
    for s in (-1, 1): d = np.minimum(d, disc(p, PACK + V(s * 0.1, -0.02, 0.0), 0.019, 0.013, 0.005, turn(0, 0, np.pi / 2)))
    return np.minimum(d, smax(np.abs(trunk(p) - 0.011) - 0.0065, np.maximum(np.abs(p[:, 1] - 1.235) - 0.019, -p[:, 2] - 0.2), 0.005))
def pack_look(p, n, i):
    q = p - PACK; c = paint(p, 0xdfe2e4) * (0.6 + 0.4 * i['ao'])[:, None]; front = (q[:, 2] < -0.02); scr = front & (np.abs(q[:, 0] + 0.03) < 0.045) & (np.abs(q[:, 1] - 0.02) < 0.023); c = blend(c, paint(p, 0x0c1f1c), scr * 1.0); wave = np.abs(q[:, 1] - 0.02 - 0.012 * np.sin(q[:, 0] * 190) * np.exp(-((q[:, 0] + 0.03) / 0.02) ** 2)) < 0.0022; c = blend(c, paint(p, 0x7dffc0), scr * wave * 1.0)
    knob = np.hypot(q[:, 0] - 0.056, q[:, 1] - 0.022) < 0.0215; c = blend(c, paint(p, NAVY), knob * front * 1.0); c = blend(c, paint(p, 0xffffff), front * (brick(p, PACK + V(0.056, 0.022, -0.049), (0.0055, 0.0175, 0.006), 0.003, turn(0.08, 0, 0.6)) < 0) * 1.0)
    for x, col in ((-0.062, 0xff4b2e), (-0.032, 0xffc93e), (-0.002, 0x41d1ff)): c = blend(c, paint(p, col), front * (np.hypot(q[:, 0] - x, q[:, 1] + 0.031) < 0.0115) * 1.0)
    c = blend(c, paint(p, ORANGE), front * (np.maximum(np.abs(q[:, 0] - 0.056) - 0.023, np.abs(q[:, 1] + 0.034) - 0.012) < 0) * 1.0); strap = (np.abs(q[:, 0]) > 0.101) & (np.abs(q[:, 1]) < 0.0205) & (np.hypot(q[:, 1] + 0.02, q[:, 2]) > 0.021); c = blend(c, BLUE(p, n, i)[0], strap * 1.0); edge = smooth(0.5, 0.9, i['curv']) * smooth(0.5, 0.6, noise(p * 60)); return blend(c, paint(p, 0x7d828b), edge * 0.6 * ~strap), np.where(scr, 0.12, np.where(strap, 0.8, 0.42)), 0.0
def tanks(p):
    q = fold(p); d = brick(p, (0, 1.29, 0.212), (0.135, 0.15, 0.056), 0.035); d = smin(d, limb(q, (0.076, 1.175, 0.268), (0.076, 1.4, 0.268), 0.053), 0.012); d = np.minimum(d, limb(q, (0.076, 1.43, 0.268), (0.076, 1.468, 0.268), 0.022, 0.018))
    for y in (1.2, 1.36): d = np.minimum(d, smax(np.abs(limb(q, (0.076, 1.1, 0.268), (0.076, 1.5, 0.268), 0.0545)) - 0.0055, np.abs(p[:, 1] - y) - 0.0105, 0.004))
    d = np.minimum(d, smax(np.hypot(q[:, 0] - 0.076, p[:, 2] - 0.268) - 0.034 + 0.35 * (p[:, 1] - 1.12), np.abs(p[:, 1] - 1.112) - 0.022, 0.005)); fin = smax(np.maximum(np.abs(p[:, 1] - 1.27 + 0.9 * (q[:, 0] - 0.16)) - 0.05, np.abs(q[:, 0] - 0.165) - 0.04), np.abs(p[:, 2] - 0.235) - 0.009, 0.007); return np.minimum(d, fin)
def tanks_look(p, n, i):
    q = fold(p); c = paint(p, WHITE) * (0.55 + 0.45 * i['ao'])[:, None]; t = limb(q, (0.076, 1.175, 0.268), (0.076, 1.4, 0.268), 0.053) < 0.003; c = blend(c, paint(p, ORANGE) * (0.6 + 0.4 * i['ao'])[:, None], (t & (p[:, 2] > 0.235)) * 1.0); band = (np.minimum(np.abs(p[:, 1] - 1.2), np.abs(p[:, 1] - 1.36)) < 0.0112) & (limb(q, (0.076, 1.1, 0.268), (0.076, 1.5, 0.268), 0.0545) > -0.003); noz = (p[:, 1] < 1.1345) | (p[:, 1] > 1.443); steel = (band | noz) * 1.0; c = blend(c, paint(p, STEEL) * (0.5 + 0.5 * i['ao'])[:, None], steel)
    fin = ((q[:, 0] > 0.137) & (np.abs(p[:, 2] - 0.235) < 0.012)) * 1.0; c = blend(c, paint(p, NAVY), fin); chips = smooth(0.5, 0.9, i['curv']) * smooth(0.5, 0.6, noise(p * 50)); c = blend(c, paint(p, 0x9a9da3), chips * 0.6); return c, 0.36 + 0.1 * noise(p * 30), steel
HOSES = [[(s * 0.1, 1.215, -0.17), (s * 0.165, 1.185, -0.17), (s * 0.232, 1.215, -0.075), (s * 0.236, 1.27, 0.06), (s * 0.15, 1.235, 0.2)] for s in (-1, 1)]
_h = [curve(h, 26) for h in HOSES]; _hl = [np.concatenate([[0], np.cumsum(length(h[1:] - h[:-1]))]) for h in _h]
def hoses(p):
    out = np.full(len(p), 9.0, F)
    for pts, ln in zip(_h, _hl):
        for k in range(len(pts) - 1):
            a, b_ = pts[k], pts[k + 1]; ab = b_ - a; t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1); s = ln[k] + t * (ln[k + 1] - ln[k]); out = np.minimum(out, length(p - a - t[:, None] * ab) - 0.0135 - 0.0022 * np.sin(s * 520))
    return out
def hoses_look(p, n, i): return paint(p, 0x3a4152) * (0.45 + 0.55 * i['ao'])[:, None], 0.5
def lane(p): f = (p - rig.sh) @ turn(rz=rig.spread); return f, -f[:, 1], np.arctan2(f[:, 0], f[:, 2])
def arm(p):
    f, t, a = lane(p); rad = np.interp(t, [-0.09, 0.0, 0.1, 0.2, 0.27, 0.34, 0.44, 0.5], [0.06, 0.099, 0.097, 0.086, 0.078, 0.083, 0.077, 0.06]).astype(F); joint = 0.0085 * np.sqrt(np.abs(np.sin((t - 0.205) * np.pi / 0.034)) + 1e-4) * smooth(0.195, 0.21, t) * smooth(0.345, 0.33, t); d = (np.hypot(f[:, 0] - 0.004, f[:, 2]) - rad - joint - 0.0075 * (clouds(p * V(15, 15, 15) + 4) - 0.5) - 0.004 * np.abs(np.sin(t * 52 + 3 * clouds(p * 8))) * smooth(0.2, 0.1, np.abs(t - 0.1))) * 0.92; d = smax(d, -t - 0.05, 0.05); d = smax(d, t - 0.462, 0.012)
    cuff = smax(np.abs(np.hypot(f[:, 0], f[:, 2]) - 0.062) - 0.016, np.abs(t - 0.478) - 0.024, 0.01); band = smax(np.abs(np.hypot(f[:, 0] - 0.004, f[:, 2]) - 0.0945) - 0.0075, np.abs(t - 0.152) - 0.0155, 0.005); return np.minimum(smin(d, cuff, 0.004), band)
def arm_fine(p):
    f, t, a = lane(p); return 0.0022 * (clouds(p * 42) - 0.5) + seam(np.abs(t - 0.02 - 0.03 * np.cos(a)), 0.0016, 0.002) + stitches(p, np.abs(t - 0.026 - 0.03 * np.cos(a)), a * 0.1)
def arm_look(p, n, i):
    f, t, a = lane(p); c, r = SUIT(p, n, i); joint = smooth(0.2, 0.204, t) * smooth(0.344, 0.34, t); c = blend(c, blend(paint(p, 0xd4d2d2), paint(p, 0x8d8b96), smooth(0.1, -0.5, i['curv'])) * (0.6 + 0.4 * i['ao'])[:, None], joint); band = smooth(0.0165, 0.0155, np.abs(t - 0.152)) * (np.hypot(f[:, 0] - 0.004, f[:, 2]) > 0.089); c = blend(c, TRIM(p, n, i)[0], band); cuff = smooth(0.4535, 0.4555, t); c = blend(c, paint(p, STEEL) * (0.55 + 0.45 * i['ao'])[:, None], cuff); return dusty(c, p, 0.25 * smooth(0.3, 0.45, t) * (1 - cuff)), np.where(cuff > 0.5, 0.3, r), cuff
def glove(p):
    q = rig.hand(p) / BIG; d = hand(rig, 1.32, BIG)(p); d = d - 0.0045 * smooth(0.004, 0.0, np.maximum(np.abs(q[:, 1] + 0.05) - 0.028, np.abs(q[:, 2]) - 0.028)) * smooth(0.0, 0.01, q[:, 0]); return d - 0.004 * smooth(0.013, 0.01, np.abs(q[:, 1] - 0.012))
def glove_look(p, n, i):
    q = rig.hand(p) / BIG; k = n @ turn(rz=rig.spread); c, r = cloth(NAVY, 0x080c1e, 0.75, 0.1, 0.1)(p, n, i); plate = smooth(0.002, 0.0, np.maximum(np.abs(q[:, 1] + 0.05) - 0.0275, np.abs(q[:, 2]) - 0.0275)) * smooth(0.2, 0.5, k[:, 0]); c = blend(c, SUIT(p, n, i)[0], plate); c = blend(c, TRIM(p, n, i)[0], smooth(0.0125, 0.0115, np.abs(q[:, 1] - 0.012))); grip = smooth(0.4, 0.7, -k[:, 0]) * smooth(-0.02, -0.03, q[:, 1]); c = blend(c, paint(p, 0x4a5374), grip * 0.8); return c, r
X = rig.hip
def waist(p): return smin(trunk(p), egg(p, (0, 0.965, 0.0), (0.188, 0.108, 0.158)), 0.04)
def pants(p):
    q = fold(p); d = melt(0.05, egg(p, (0, 0.965, 0.0), (0.188, 0.108, 0.158)), limb(q, (X, 0.89, 0.0), (X + 0.012, 0.71, 0.0), 0.108, 0.102)); d = smin(d, limb(q, (X + 0.012, 0.71, 0.0), (X + 0.01, 0.46, -0.004), 0.1, 0.088), 0.03); d = smin(d, limb(q, (X + 0.01, 0.46, -0.004), (X + 0.004, 0.29, 0.006), 0.09, 0.088), 0.03)
    roll = 0.0085 * np.sqrt(np.abs(np.sin((p[:, 1] - 0.41) * np.pi / 0.036)) + 1e-4) * smooth(0.402, 0.415, p[:, 1]) * smooth(0.6, 0.585, p[:, 1]) * smooth(-0.02, 0.01, p[:, 2]); d = d - roll - bunch(p, X, 0.3, 0.05, 0.015, 74, 3.0) - bunch(p, X, 0.82, 0.07, 0.009, 50, 6.0); pad = smax(np.maximum(np.abs(q[:, 0] - X - 0.008) - 0.056, np.abs(p[:, 1] - 0.51) - 0.073), p[:, 2] + 0.02, 0.02); d = d - 0.016 * smooth(0.006, -0.008, pad)
    d = d - 0.0075 * smooth(0.0165, 0.0145, np.abs(p[:, 1] - 0.752)); d = smin(d, brick(q, (X + 0.112, 0.7, -0.01), (0.021, 0.056, 0.05), 0.013, turn(0, 0, 0.05)), 0.005); d = smin(d, brick(q, (X + 0.116, 0.742, -0.01), (0.023, 0.02, 0.053), 0.007, turn(0, 0, 0.05)), 0.003); belt = smax(np.abs(waist(p) - 0.013) - 0.0085, np.abs(p[:, 1] - 1.012) - 0.021, 0.006); belt = np.minimum(belt, brick(p, (0, 1.012, -0.177), (0.033, 0.027, 0.009), 0.007)); d = np.minimum(d, belt); return smax(d, 0.24 - p[:, 1], 0.03)
def pants_fine(p):
    q = fold(p); s = np.abs(p[:, 2]) + 9 * (np.abs(q[:, 0] - X) < 0.05); pad = np.abs(np.maximum(np.abs(q[:, 0] - X - 0.008) - 0.046, np.abs(p[:, 1] - 0.51) - 0.063)) + 9 * (p[:, 2] > -0.03); return seam(s) + stitches(p, s - 0.005, p[:, 1]) + seam(pad) + 0.0022 * (clouds(p * 42) - 0.5)
def pants_look(p, n, i):
    q = fold(p); c, r = SUIT(p, n, i); pad = smooth(0.003, 0.0, smax(np.maximum(np.abs(q[:, 0] - X - 0.008) - 0.056, np.abs(p[:, 1] - 0.51) - 0.073), p[:, 2] + 0.02, 0.02)); c = blend(c, BLUE(p, n, i)[0], pad); c = blend(c, TRIM(p, n, i)[0], smooth(0.0155, 0.0145, np.abs(p[:, 1] - 0.752)) * (q[:, 0] < X + 0.096)); belt = (np.abs(p[:, 1] - 1.012) < 0.022) * (waist(p) > 0.004); c = blend(c, paint(p, 0x2a2f3c) * (0.6 + 0.4 * i['ao'])[:, None], belt * 1.0); clip = (brick(p, (0, 1.012, -0.177), (0.034, 0.028, 0.01), 0.007) < 0) * 1.0; c = blend(c, paint(p, GOLD) * (0.6 + 0.4 * i['ao'])[:, None], clip); bag = smooth(0.002, 0.0, np.minimum(brick(q, (X + 0.112, 0.7, -0.01), (0.021, 0.056, 0.05), 0.013, turn(0, 0, 0.05)), brick(q, (X + 0.116, 0.742, -0.01), (0.023, 0.02, 0.053), 0.007, turn(0, 0, 0.05)))); c = blend(c, BLUE(p, n, i)[0], bag); return dusty(c, p, 0.75 * smooth(0.75, 0.3, p[:, 1])), np.where(clip > 0.5, 0.25, r), clip
def boot_parts(p):
    q = (p - V(X, 0, 0)) / 1.32; up = melt(0.05, egg(q, (0.002, 0.062, -0.108), (0.056, 0.048, 0.074)), egg(q, (0, 0.075, -0.035), (0.052, 0.06, 0.082)), limb(q, (0, 0.08, 0.018), (0, 0.185, 0.01), 0.056, 0.058)); return q, up
def strap_(q, up): return smax(smax(np.abs(up) - 0.0065, np.abs(q[:, 1] - 0.112 - 0.2 * (q[:, 2] + 0.05)) - 0.0105, 0.004), q[:, 2] - 0.05, 0.004)
def boot(p):
    q, up = boot_parts(p); up = up - 0.006 * np.sqrt(np.abs(np.sin((q[:, 1] - 0.095) * np.pi / 0.031)) + 1e-4) * smooth(0.088, 0.1, q[:, 1]) - 0.004 * smooth(0.0, 0.003, 0.07 - q[:, 1] - 0.12 * (q[:, 2] + 0.05)); up = smax(up, 0.02 - q[:, 1], 0.004); up = smax(up, q[:, 1] - 0.212, 0.012); top = smax(np.abs(np.hypot(q[:, 0], q[:, 2] - 0.01) - 0.06) - 0.0095, np.abs(q[:, 1] - 0.205) - 0.013, 0.007); up = smin(up, top, 0.004)
    up = np.minimum(up, strap_(q, boot_parts(p)[1] - 0.004)); up = np.minimum(up, brick(q, (0.057, 0.111, -0.045), (0.0075, 0.0145, 0.016), 0.004)); plan = melt(0.09, np.hypot(q[:, 0], (q[:, 2] + 0.115) / 1.1) - 0.066, np.hypot(q[:, 0], (q[:, 2] + 0.035) / 1.6) - 0.058, np.hypot(q[:, 0], (q[:, 2] - 0.03) / 1.1) - 0.058); a = np.arctan2(q[:, 0], q[:, 2] + 0.04)
    sole = smax(plan - 0.003 * smooth(-0.2, 0.2, np.sin(a * 16)), np.abs(q[:, 1] - 0.021 - 0.01 * smooth(-0.11, -0.19, q[:, 2])) - 0.021, 0.007); return np.minimum(up, sole) * 1.32
def boot_fine(p): return 0.0016 * (clouds(p * 50) - 0.5)
def boot_look(p, n, i):
    q, up = boot_parts(p); c, r = SUIT(p, n, i); toe = smooth(0.0, 0.002, 0.07 - q[:, 1] - 0.12 * (q[:, 2] + 0.05)); c = blend(c, BLUE(p, n, i)[0], toe); c = blend(c, TRIM(p, n, i)[0], np.maximum(smooth(0.19, 0.192, q[:, 1]), smooth(0.0012, 0.0004, strap_(q, up - 0.004)) * smooth(0.007, 0.008, up))); sole = smooth(0.0425, 0.0415, q[:, 1] - 0.012 * smooth(-0.11, -0.19, q[:, 2])); c = blend(c, paint(p, 0x3d4250) * (0.5 + 0.5 * i['ao'])[:, None], sole); buckle = brick(q, (0.057, 0.111, -0.045), (0.0085, 0.0155, 0.017), 0.004) < 0; c = blend(c, paint(p, STEEL), buckle * 1.0); return dusty(c, p, 0.95), np.where(sole > 0.5, 0.85, r), buckle * 1.0

b = lambda *u: (lambda p: rig.weights(p, u))
pieces = [
    Piece('helmet', helmet, ((-0.26, 1.5, -0.23), (0.26, 1.95, 0.25)), helmet_look, only('head'), 4200, helmet_fine, 'plain', cell=0.0045, res=1.2),
    Piece('glass', glass, ((-0.16, 1.58, -0.2), (0.16, 1.85, -0.04)), glass_look, only('head'), 420, None, 'eye', cell=0.004, res=0.7),
    Piece('eyes', eyes, ((-0.09, 1.66, -0.19), (0.09, 1.79, -0.13)), eyes_look, only('eyeR'), 420, None, 'glow', cell=0.0022, res=0.7),
    Piece('shade', shade, ((-0.18, 1.72, -0.22), (0.18, 1.95, 0.05)), shade_look, only('lidR'), 900, None, 'eye', cell=0.0026, res=0.8),
    Piece('lamps', lamps, ((-0.21, 1.78, -0.09), (0.22, 1.88, 0.07)), lamps_look, only('head'), 160, None, 'glow', cell=0.003, res=0.3),
    Piece('suit', suit, ((-0.35, 0.97, -0.2), (0.35, 1.59, 0.2)), suit_look, b('body', 'arms'), 3300, suit_fine, 'canvas', cell=0.0048, res=1.0),
    Piece('pack', pack, ((-0.24, 1.13, -0.25), (0.24, 1.33, 0.19)), pack_look, only('chest'), 1500, None, 'rubber', cell=0.0034, res=1.1),
    Piece('tanks', tanks, ((-0.23, 1.06, 0.13), (0.23, 1.51, 0.35)), tanks_look, only('chest'), 1700, None, 'plain', cell=0.0045, res=0.8),
    Piece('hoses', hoses, ((-0.27, 1.15, -0.2), (0.27, 1.31, 0.23)), hoses_look, only('chest'), 1300, None, 'rubber', cell=0.0036, res=0.6),
    Piece('arm', arm, ((0.13, 0.96, -0.14), (0.67, 1.53, 0.14)), arm_look, b('arms', 'body'), 1700, arm_fine, 'canvas', True, 0.0048, 0.95),
    Piece('glove', glove, ((0.42, 0.76, -0.14), (0.8, 1.12, 0.12)), glove_look, hand_bones(rig, BIG), 1300, None, 'canvas', True, 0.0028, 1.05),
    Piece('pants', pants, ((-0.29, 0.2, -0.21), (0.29, 1.08, 0.21)), pants_look, b('body', 'legs'), 2300, pants_fine, 'canvas', cell=0.005, res=0.9),
    Piece('boot', boot, ((X - 0.12, -0.012, -0.29), (X + 0.12, 0.31, 0.13)), boot_look, foot_bones, 1700, boot_fine, 'rubber', True, 0.0036, 1.0),
]
hero = Hero('astro', rig, pieces)
if __name__ == '__main__':
    import sys
    hero.make(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 1024, int(sys.argv[3]) if len(sys.argv) > 3 else 1)
