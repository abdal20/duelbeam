"""Foxy: a fox with quick hands, a huge tail, and a jacket that costs more than your car."""
from parts import *

K, AT, DOWN = 1.14, (0, 1.6, 0), (0, -0.052, 0)
g = lambda *p: grown(p, K, AT, DOWN)
rig = Rig(shoulder=0.212, high=0.272, hip=0.098, neck=0.345, arm=0.27, fore=0.262, spread=39, knuckle=0.118, pit=0.165, eye=g(0.067, 1.735, -0.116), ear=g(0.095, 1.83, 0.012), jaw=(0, 1.62, 0), back=(0, 0.99, 0.12), tip=(0, 0.9, 0.42), sway='tail')
FUR, DEEP, CREAM, SOOT = 0xe8601c, 0x9c2f0c, 0xfff1df, 0x2a1a1c
COBALT, LIME, SHELL = 0x2c49c9, 0xc8f23c, 0x23252f
BIG = 1.18

# ---------------------------------------------------------------- head
SMIRK = lambda x, z: 1.6395 + 0.066 * smooth(-0.215, -0.1, z) + 0.2 * x * smooth(-0.23, -0.12, z)
def locks(p, k=1.0):
    a = np.arctan2(p[:, 0], -p[:, 2] + 0.02); u = a * 9 * k + 1.5 * noise(p * 15); v = p[:, 1] * 25 * k + 1.0 * np.sin(u * 2.1) + 0.9 * np.sin(u * 0.9 + 2); fu, fv = u % 1 - 0.5, v % 1; return smooth(0.0, 0.75, fv) * (1 - smooth(0.12, 0.5, np.abs(fu) / (0.35 + 0.65 * fv)))
def head(p):
    q = fold(p); d = melt(0.05, egg(p, (0, 1.735, 0.012), (0.132, 0.112, 0.128)), egg(q, (0.075, 1.69, -0.012), (0.075, 0.058, 0.08))); d = smin(d, limb(p, (0, 1.64, 0.025), (0, 1.45, 0.018), 0.075, 0.09), 0.06)
    d = smin(d, rope(p, [(0, 1.7, -0.08), (0, 1.688, -0.15), (0, 1.672, -0.215), (0, 1.664, -0.243)], [0.058, 0.039, 0.0245, 0.0165], 12, 0.012), 0.035); d = smin(d, rope(p, [(0, 1.645, -0.08), (0, 1.638, -0.15), (0, 1.643, -0.212)], [0.045, 0.0265, 0.0145], 10, 0.01), 0.012)
    for x, y, z, r, l, s in ((0.122, 1.705, 0.0, 0.034, 0.085, 0.5), (0.118, 1.672, -0.012, 0.033, 0.098, 0.72), (0.1, 1.64, -0.02, 0.03, 0.08, 1.05), (0.125, 1.69, 0.045, 0.032, 0.075, 0.6), (0.075, 1.618, -0.02, 0.026, 0.05, 1.7)): d = smin(d, limb(q, (x, y, z), (x + l * np.cos(s), y - l * np.sin(s), z + 0.018), r, 0.0015), 0.018)
    for x, z, h, l in ((0.004, -0.085, 0.04, -0.035), (0.026, -0.075, 0.05, 0.02), (-0.02, -0.07, 0.055, -0.045), (0.008, -0.045, 0.06, 0.03)): d = smin(d, rope(p, [(x, 1.832, z), (x + l * 0.25, 1.85 + h * 0.5, z - 0.018), (x + l, 1.846 + h, z - 0.002)], [0.019, 0.013, 0.0012], 7, 0.006), 0.016)
    d = smin(d, egg(q, (0.068, 1.735, -0.098), (0.044, 0.04, 0.026), turn(0, -0.42, -0.3)), 0.02); d = smax(d, -egg(q, (0.067, 1.7345, -0.141), (0.036, 0.029, 0.034), turn(0, -0.3, -0.32)), 0.009)
    brow = smin(limb(q, (0.027, 1.7585, -0.13), (0.075, 1.784, -0.121), 0.0062, 0.0088), limb(q, (0.075, 1.784, -0.121), (0.114, 1.79, -0.088), 0.0088, 0.0025), 0.008); d = smin(d, brow, 0.013)
    y = p[:, 1] - SMIRK(p[:, 0], p[:, 2]); line = np.exp(-(y / 0.0034) ** 2) * smooth(-0.088, -0.108, p[:, 2]); d = d + 0.0075 * line; return d
def head_fine(p): far = smooth(-0.15, -0.08, p[:, 2] + 0.3 * np.abs(p[:, 0])); return 0.0036 * (locks(p, 0.9) - 0.3) * far + 0.0011 * (noise(p * V(300, 80, 300)) - 0.5) + 0.0016 * (clouds(p * V(90, 40, 90)) - 0.5)
def fur_look(p, n, i, light, dark):
    tip = smooth(0.35, 0.85, i['fine'] / 0.0036 + 0.3); c = blend(paint(p, 0xb8400f), paint(p, FUR), np.clip(0.45 + 0.5 * tip + 0.2 * smooth(-0.3, 0.3, i['curv']), 0, 1)); c = blend(c, paint(p, 0xff9340), smooth(0.45, 0.85, clouds(p * 10)) * 0.4); w = blend(paint(p, 0xe8d3bd), paint(p, CREAM), np.clip(0.5 + 0.5 * tip, 0, 1)); c = blend(c, w, light); return blend(c, blend(paint(p, SOOT), paint(p, 0x54393a), tip * 0.7), dark)
def head_look(p, n, i):
    q = fold(p); jag = (noise(p * V(90, 40, 90)) - 0.5) * 0.02 + (clouds(p * 30) - 0.5) * 0.018; x, y, z = q[:, 0], p[:, 1] + jag, p[:, 2]; edge = 1.692 - 0.42 * np.clip(x - 0.02, 0, 1) + 0.33 * np.clip(x - 0.09, 0, 1) - 0.12 * np.clip(-z - 0.12, 0, 1); light = smooth(0.005, -0.005, y - edge) * smooth(0.05, 0.02, z); light = np.maximum(light, smooth(0.004, -0.003, (np.hypot((x - 0.062) / 0.02, (y - 1.79) / 0.0085) - 1) * 0.012) * (z < -0.09) * 0.85)
    dark = (0.9 * smooth(0.0035, 0.001, np.minimum(limb(q, (0.027, 1.7585, -0.13), (0.075, 1.784, -0.121), 0.0062, 0.0088), limb(q, (0.075, 1.784, -0.121), (0.114, 1.79, -0.088), 0.0088, 0.0025)))); c = fur_look(p, n, i, light, dark)
    liner = smooth(0.0425, 0.038, np.hypot((x - 0.067) * 0.9, (p[:, 1] - 1.7345) * 1.15)) * smooth(-0.1, -0.112, z); c = blend(c, paint(p, 0x1d1012), liner * 0.92); m = smooth(0.0048, 0.0018, np.abs(p[:, 1] - SMIRK(p[:, 0], p[:, 2]))) * smooth(-0.092, -0.108, z); c = blend(c, paint(p, 0x43160f), m * 0.9); return c * (0.7 + 0.3 * smooth(-0.8, 0.0, i['curv']))[:, None], 0.86
def nose(p): q = fold(p); d = smin(egg(p, (0, 1.6795, -0.253), (0.0175, 0.0125, 0.0135)), egg(p, (0, 1.669, -0.252), (0.009, 0.01, 0.01)), 0.008); return smax(d, -egg(q, (0.0085, 1.676, -0.265), (0.0036, 0.0026, 0.005)), 0.002)
def nose_look(p, n, i): return blend(paint(p, 0x140e12), paint(p, 0x6b5560), smooth(0.4, 0.95, n[:, 1]) * 0.7), 0.2
def fang(p): return limb(p, (0.0235, 1.6535, -0.185), (0.0245, 1.6355, -0.189), 0.0052, 0.0008)
def whiskers(p):
    q = fold(p); out = None
    for y0, y1, x1, z1 in ((1.672, 1.7, 0.165, -0.165), (1.664, 1.664, 0.18, -0.165)): d = rope(q, [(0.026, y0, -0.2), (0.095, (y0 + y1) / 2 + 0.01, -0.203), (x1, y1, z1)], [0.0017, 0.0008], 10); out = d if out is None else np.minimum(out, d)
    return out
EC, ER = V(0.112, 1.905, 0.014), turn(0.08, 0.36, -0.36)
def ear_h(q): h = (q[:, 1] + 0.1) / 0.2; return h, 0.071 * np.clip(1 - h, 0, 1) ** 0.72 * (1 - 0.1 * np.clip(0.3 - h, 0, 1)) + 0.001
def ear(p):
    q = local(p, EC, ER); h, wide = ear_h(q); b_ = smax(smax(np.abs(q[:, 0]) - wide, np.abs(q[:, 1]) - 0.103, 0.01), np.abs(q[:, 2] + 4.5 * q[:, 0] ** 2) - 0.0175 * (1.1 - 0.6 * h), 0.012); cup = smax(smax(np.abs(q[:, 0]) - wide * 0.74, np.abs(q[:, 1] + 0.014) - 0.08, 0.01), q[:, 2] + 0.0035, 0.006); d = smax(b_, -cup, 0.006); d = smin(d, limb(p, (0.085, 1.795, 0.008), EC + V(-0.028, -0.06, 0), 0.042, 0.036), 0.028)
    for a, b2, r in (((-0.022, -0.08, -0.006), (-0.012, 0.012, -0.026), 0.0095), ((-0.002, -0.082, -0.008), (0.012, -0.008, -0.03), 0.009), ((0.02, -0.078, -0.004), (0.036, -0.018, -0.018), 0.008)): d = smin(d, limb(q, a, b2, r, 0.001), 0.007)
    return d
def ear_look(p, n, i):
    q = local(p, EC, ER); h, wide = ear_h(q); jag = 0.05 * (noise(p * 60) - 0.5); inner = smooth(0.76, 0.68, np.abs(q[:, 0]) / np.maximum(wide, 0.004)) * smooth(0.003, -0.001, q[:, 2]) * smooth(0.9, 0.82, h); c = fur_look(p, n, i, 0 * h, np.maximum(smooth(0.6, 0.68, h + jag), smooth(0.004, 0.012, q[:, 2]) * smooth(0.42, 0.5, h + jag))); c = blend(c, paint(p, 0xf2a58c) * (0.55 + 0.45 * i['ao'])[:, None], inner); t = smooth(0.003, 0.0, np.minimum(np.minimum(limb(q, (-0.022, -0.08, -0.006), (-0.012, 0.012, -0.026), 0.0095, 0.001), limb(q, (-0.002, -0.082, -0.008), (0.012, -0.008, -0.03), 0.009, 0.001)), limb(q, (0.02, -0.078, -0.004), (0.036, -0.018, -0.018), 0.008, 0.001))); return blend(c, paint(p, CREAM), t), 0.86
def ear_fine(p): return 0.0014 * (noise(p * V(240, 70, 240)) - 0.5)
def hoops(p):
    out = None
    for u, v, r in ((0.051, -0.045, 0.0125), (0.046, -0.014, 0.011)): d = ring(p, EC + ER @ V(u, v, -0.004), r, 0.0028, turn(np.pi / 2 - 0.2, 0.5)); out = d if out is None else np.minimum(out, d)
    return out
ec, er = (0.067, 1.7355, -0.118), 0.0325
ef, el = eye(ec, er, 0xffb92e, 0xfff6e4, 0.42, 0.8, (0.04, -0.02), True)
def lid(p): q = local(p, ec, turn(0, 0, -0.34)); s = np.abs(length(q) - er - 0.003) - 0.0022; return smax(s, 0.0105 - q[:, 1], 0.003)
def lid_look(p, n, i): return paint(p, 0xa8431a) * (0.7 + 0.3 * i['ao'])[:, None], 0.6

# ---------------------------------------------------------------- hoodie underneath, jacket on top
def trunk(p):
    q = fold(p); d = melt(0.09, egg(p, (0, 1.32, 0.0), (0.17, 0.15, 0.122)), egg(p, (0, 1.14, 0), (0.142, 0.14, 0.112))); return smin(d, limb(q, (0.04, 1.42, 0.01), (0.19, 1.405, 0.004), 0.066, 0.072), 0.05)
def hoodie(p):
    d = trunk(p) - 0.009 - 0.006 * (0.5 + 0.5 * np.sin(p[:, 1] * 70 + 4 * clouds(p * 7))) ** 1.6 * np.exp(-((p[:, 1] - 1.05) / 0.06) ** 2); d = smax(d, 0.985 - p[:, 1], 0.012); hem = smax(np.abs(trunk(p * V(1, 0, 1) + V(0, 1.08, 0)) - 0.019) - 0.01, np.abs(p[:, 1] - 0.975) - 0.024, 0.009); d = smin(d, hem, 0.006); hood = ring(p, (0, 1.482, 0.02), 0.118, 0.034, turn(-0.36)) - 0.008 * (clouds(p * 14) - 0.5); bag = egg(p, (0, 1.43, 0.135), (0.112, 0.105, 0.062), turn(0.3)); bag = smax(bag, -egg(p, (0, 1.525, 0.108), (0.092, 0.088, 0.056)), 0.02); return smin(smin(d, hood, 0.018), bag, 0.03)
CR, CD = cloth(0xf3ead9, 0x8c7a66, 0.92, 0.1, 0.05), cloth(0xd9ccb5, 0x74634f, 0.92)
def hoodie_fine(p): a = np.arctan2(p[:, 0], p[:, 2]); return 0.0016 * np.sin(a * 70) * smooth(0.999, 0.995, p[:, 1]) + 0.0022 * (clouds(p * 44) - 0.5) + seam(p[:, 1] - 1.0, 0.0018, 0.0025) + (p[:, 2] > 0.1) * (seam(p[:, 0], 0.003, 0.004) + stitches(p, np.abs(p[:, 0]) - 0.009, p[:, 1]) + 0.005 * np.sin(p[:, 1] * 95 + 5 * clouds(p * 9) + 2 * np.abs(p[:, 0]) * 20) * smooth(0.12, 0.17, p[:, 2]))
def hoodie_look(p, n, i):
    c, r = CR(p, n, i); c = blend(c, CD(p, n, i)[0], smooth(1.0, 0.996, p[:, 1])); u, v = p[:, 0], p[:, 1] - 1.235; ears = np.maximum(np.abs(np.abs(u) - 0.034) - 0.02 * np.clip((0.062 - v) / 0.04, 0, 1), np.maximum(0.018 - v, v - 0.062)); fox = smooth(0.0015, -0.0005, np.minimum(np.maximum(np.abs(u) - 0.054 * np.clip((v + 0.045) / 0.062, 0, 1) ** 0.8, np.maximum(-v - 0.045, v - 0.024)), ears)) * (p[:, 2] < 0); eyes = smooth(0.0045, 0.0025, np.abs(v - 0.0 - 0.45 * (np.abs(u) - 0.022))) * smooth(0.009, 0.012, np.abs(u)) * smooth(0.036, 0.032, np.abs(u)); return blend(c, paint(p, FUR), fox * (1 - eyes)), r
def cords(p):
    out = None
    for s, y in ((-1, 1.3), (1, 1.275)): pts = [(s * 0.04, 1.435, -0.112), (s * 0.045, 1.39, -0.142), (s * 0.044, y, -0.151)]; d = np.minimum(rope(p, pts, 0.0048, 10), limb(p, pts[-1], (s * 0.044, y - 0.026, -0.152), 0.0068)); out = d if out is None else np.minimum(out, d)
    return out
def cords_look(p, n, i): tip = smooth(0.001, -0.001, p[:, 1] - np.where(p[:, 0] < 0, 1.296, 1.271)); return blend(paint(p, LIME) * (0.75 + 0.25 * np.sin(p[:, 1] * 900 + p[:, 0] * 500))[:, None], paint(p, 0xdfe5ea), tip), 0.6 - 0.35 * tip, tip
def opening(p): y = p[:, 1]; return np.abs(p[:, 0] + 0.01) - np.interp(y, [0.95, 1.1, 1.3, 1.42, 1.5], [0.088, 0.08, 0.086, 0.104, 0.12]).astype(F)
def shell(p): return melt(0.05, trunk(p) - 0.03, smax(np.hypot(p[:, 0] / 1.22, p[:, 2]) - 0.168 - 0.05 * np.clip(1.12 - p[:, 1], 0, 1), np.abs(p[:, 1] - 1.06) - 0.09, 0.05))
def yoke(p): q = fold(p); return p[:, 1] - 1.335 + 0.35 * np.clip(q[:, 0] - 0.05, 0, 1)
def jacket(p):
    q = fold(p); pull = 0.008 * np.abs(np.sin((q[:, 0] * 0.8 + p[:, 1]) * 42)) * smooth(0.1, 0.17, q[:, 0]) * smooth(0.1, 0.03, np.abs(p[:, 1] - 1.27)); puff = 0.012 * (0.5 + 0.5 * np.sin(p[:, 1] * 58 + 4.5 * clouds(p * V(8, 5, 8)))) ** 1.5 * np.exp(-((p[:, 1] - 1.035) / 0.06) ** 2); base = shell(p) - pull - puff - 0.006 * (clouds(p * 12) - 0.5); base = smax(base, 0.985 - p[:, 1], 0.014); base = base - 0.0035 * smooth(0.002, -0.002, -yoke(p)); band = smax(np.abs(shell(p * V(1, 0, 1) + V(0, 1.0, 0)) + 0.002) - 0.011, np.abs(p[:, 1] - 0.975) - 0.02, 0.009); base = smin(base, band, 0.005); d = smax(base, -(trunk(p) - 0.017), 0.005); d = smax(d, -np.where(p[:, 2] < 0.02, opening(p), 1.0), 0.007)
    r = np.hypot(p[:, 0], (p[:, 2] - 0.012)) - 0.152 - 0.35 * (p[:, 1] - 1.45); col = smax(np.abs(r) - 0.0095, np.abs(p[:, 1] - 1.462 - 0.15 * p[:, 2]) - 0.05, 0.009); a = np.abs(np.arctan2(p[:, 0], -(p[:, 2] - 0.012))); col = smax(col, (0.74 - a) * 0.14, 0.012); d = smin(d, col, 0.012)
    for s in (-1, 1): d = smin(d, smax(np.abs(base - 0.006) - 0.0115, np.maximum(np.abs(q[:, 0] - 0.148) - 0.036, np.abs(p[:, 1] - 1.125) - 0.047) + 9 * (p[:, 2] > 0), 0.009), 0.003); d = smin(d, smax(np.abs(base - 0.017) - 0.0045, np.maximum(np.abs(q[:, 0] - 0.148) - 0.039, np.abs(p[:, 1] - 1.165) - 0.014) + 9 * (p[:, 2] > 0), 0.004), 0.002)
    return d
def jacket_fine(p):
    q = fold(p); edge = np.where(p[:, 2] < 0.02, opening(p), 1.0); return seam(yoke(p), 0.0016, 0.0022) + stitches(p, yoke(p) - 0.007, p[:, 0]) + stitches(p, edge - 0.021, p[:, 1]) + 0.0012 * (clouds(p * 50) - 0.5) + 0.0005 * np.sin((p[:, 0] + p[:, 2]) * 900) * np.sin(p[:, 1] * 900)
NYLON, BLUE = cloth(SHELL, 0x07080c, 0.62, 0.1, 0.14), cloth(0x2a44b8, 0x0b1550, 0.6, 0.12, 0.12)
def jacket_look(p, n, i):
    q = fold(p); c, r = NYLON(p, n, i); up = smooth(-0.001, 0.001, yoke(p)); c = blend(c, BLUE(p, n, i)[0], up); tape = smooth(0.0062, 0.0052, np.abs(yoke(p) + 0.011)); c = blend(c, paint(p, 0xe8f0f6) * (0.6 + 0.4 * i['ao'])[:, None], tape); edge = np.where(p[:, 2] < 0.02, opening(p), 1.0); zip_ = smooth(0.0085, 0.0065, np.abs(edge - 0.004)) * (p[:, 1] < 1.5); c = blend(c, paint(p, LIME) * (0.7 + 0.3 * np.sin(p[:, 1] * 1100))[:, None], zip_); pocket = (np.abs(q[:, 0] - 0.148) < 0.04) & (np.abs(p[:, 1] - 1.165) < 0.0155) & (p[:, 2] < 0); c = blend(c, BLUE(p, n, i)[0], pocket * 1.0); label = smooth(0.0135, 0.0125, np.abs(q[:, 0] - 0.148)) * smooth(0.0052, 0.0042, np.abs(p[:, 1] - 1.165)) * (p[:, 2] < 0); c = blend(c, paint(p, LIME), label)
    # a big tail curl on the back
    u, v = p[:, 0], p[:, 1] - 1.195; rr = np.hypot(u, v); an = np.arctan2(v, u); w = 0.0165 * np.clip((an + 2.4) / 3.2, 0.12, 1); curl = smooth(0.0015, -0.0005, np.maximum(np.abs(rr - 0.05) - w, np.abs(an - 0.1) - 2.45)) * (p[:, 2] > 0); tipc = curl * (an > 1.65); c = blend(c, paint(p, FUR), curl); c = blend(c, paint(p, CREAM), tipc); return c, r
def lane(p): f = (p - rig.sh) @ turn(rz=rig.spread); return f, -f[:, 1], np.arctan2(f[:, 0], f[:, 2])
def sleeve(p):
    f, t, a = lane(p); rad = np.interp(t, [-0.08, 0, 0.12, 0.26, 0.36, 0.44, 0.5], [0.066, 0.092, 0.09, 0.085, 0.09, 0.078, 0.056]).astype(F); w = 2.4 * clouds(p * 7) + 0.9 * np.sin(a + 0.6); s = (0.5 + 0.5 * np.sin(t * 54 + w * 2.4)) ** 1.5; amt = 0.014 * np.exp(-((t - 0.27) / 0.075) ** 2) + 0.02 * np.exp(-((t - 0.425) / 0.055) ** 2) + 0.008 * np.exp(-((t - 0.1) / 0.05) ** 2); d = (np.hypot(f[:, 0] - 0.006, f[:, 2]) - rad - amt * (s - 0.35) - 0.006 * (clouds(p * 13) - 0.5)) * 0.9; d = smax(d, -t - 0.045, 0.05); d = smax(d, t - 0.463, 0.016)
    strap = smax(np.abs(np.hypot(f[:, 0], f[:, 2]) - 0.0465) - 0.0095, np.abs(t - 0.483) - 0.024, 0.008); pk = smax(np.abs(np.hypot(f[:, 0] - 0.006, f[:, 2]) - rad - 0.004) - 0.0075, np.maximum(np.abs(t - 0.155) - 0.036, np.abs(a - 1.45) - 0.42), 0.005); return smin(smin(d, strap, 0.005), pk, 0.004)
def sleeve_fine(p): f, t, a = lane(p); return seam(np.abs(t - 0.335 - 0.012 * np.cos(a)), 0.0016, 0.002) + 0.0012 * (clouds(p * 50) - 0.5) + stitches(p, np.abs(t - 0.343 - 0.012 * np.cos(a)), a * 0.09)
def sleeve_look(p, n, i):
    f, t, a = lane(p); c, r = BLUE(p, n, i); low = smooth(-0.001, 0.001, t - 0.335 - 0.012 * np.cos(a)); c = blend(c, NYLON(p, n, i)[0], low); band = smooth(0.0072, 0.0062, np.abs(t - 0.361 - 0.012 * np.cos(a))); c = blend(c, paint(p, 0xe8f0f6) * (0.6 + 0.4 * i['ao'])[:, None], band); pk = (np.abs(t - 0.155) < 0.036) & (np.abs(a - 1.45) < 0.4); u, v = (a - 1.45) * 0.09, t - 0.155; c = blend(c, paint(p, LIME), pk * smooth(0.0035, 0.0025, np.abs(np.hypot(u, v) - 0.014))); cuff = smooth(0.46, 0.463, t); return blend(c, paint(p, LIME) * (0.45 + 0.5 * i['ao'])[:, None], cuff * smooth(0.0085, 0.0075, np.abs(t - 0.483))), r
def chain(p):
    out = np.full(len(p), 9.0, F)
    for k in range(-15, 16):
        a = k * 0.098; c = V(0.118 * np.sin(a), 1.395 - 0.062 * np.cos(a) ** 3 * (abs(a) < 1.57), 0.004 - 0.151 * np.cos(a)); out = np.minimum(out, ring(p, c, 0.0072, 0.0026, turn(np.pi / 2 if k % 2 else 0.5, a, 0.3)))
    return out

# ---------------------------------------------------------------- cargo trousers, sneakers, bag, paws, tail
X = rig.hip
def leg_r(y): return np.interp(y, [0.12, 0.2, 0.3, 0.5, 0.7, 0.9], [0.062, 0.09, 0.102, 0.1, 0.1, 0.1]).astype(F)
def pants(p):
    q = fold(p); r = np.hypot(q[:, 0] - X - 0.02 * smooth(0.92, 0.75, p[:, 1]), (p[:, 2] - 0.002) * 1.02) - leg_r(p[:, 1]); leg = smax(r, np.maximum(0.165 - p[:, 1], p[:, 1] - 0.94), 0.03); d = smin(egg(p, (0, 0.955, 0.0), (0.146, 0.095, 0.114)), leg * 0.95, 0.045)
    d = d - bunch(p, X, 0.46, 0.08, 0.013, 48, 1.0) - bunch(p, X, 0.245, 0.06, 0.03, 60, 3.0) - bunch(p, X, 0.83, 0.07, 0.01, 50, 6.0) - 0.006 * (clouds(p * 9) - 0.5); cuff = smax(np.abs(np.hypot(q[:, 0] - X, p[:, 2] - 0.006) - 0.057) - 0.0095, np.abs(p[:, 1] - 0.19) - 0.022, 0.008); d = smin(d, cuff, 0.006); a = np.arctan2(q[:, 0] - X, p[:, 2]); pk = smax(smax(np.abs(r - 0.006) - 0.0165, np.maximum(np.abs(p[:, 1] - 0.62) - 0.062, (np.abs(a - 1.62) - 0.6) * 0.1), 0.01), -r - 0.03, 0.002); fl = smax(np.abs(r - 0.022) - 0.0055, np.maximum(np.abs(p[:, 1] - 0.672) - 0.021, (np.abs(a - 1.62) - 0.64) * 0.1), 0.004); return smin(smin(d, pk, 0.005), fl, 0.002)
def pants_fine(p): q = fold(p); a = np.arctan2(q[:, 0] - X, p[:, 2]); return stitches(p, np.abs(np.abs(a - 1.62) * 0.1 - 0.054) + 9 * (np.abs(p[:, 1] - 0.62) > 0.058), p[:, 1]) + stitches(p, np.abs(p[:, 1] - 0.568) + 9 * (np.abs(a - 1.62) > 0.55), a * 0.1) + seam(np.abs(a) * 0.1 + 0.0, 0.0018, 0.0025) + 0.0024 * (clouds(p * V(44, 24, 44)) - 0.5)
STONE = cloth(0x8d9176, 0x33362a, 0.9, 0.16, 0.12)
def pants_look(p, n, i):
    q = fold(p); c, r = STONE(p, n, i); a = np.arctan2(q[:, 0] - X, p[:, 2]); snap = smooth(0.0068, 0.0058, np.hypot((np.abs(a - 1.62) - 0.36) * 0.12, p[:, 1] - 0.668)) * (np.abs(p[:, 1] - 0.668) < 0.02); c = blend(c, paint(p, 0x1b1c22), snap); kn = smooth(0.0016, 0.0, np.abs(p[:, 1] - 0.515 - 0.02 * np.cos(a)) - 0.0008) * 0.5; return c * (1 - 0.5 * kn)[:, None], r
def straps(p):
    out = None
    for s, y0 in ((1, 0.55), (-1, 0.545)):
        q = p * V(s, 1, 1); d = brick(q, (X + 0.12, y0 - 0.08, 0.04), (0.003, 0.085, 0.0125), 0.002, turn(0, 0, 0.06)); out = d if out is None else np.minimum(out, d)
    return out
shoe, shoe_fine, shoe_paint = sneaker(X, 1.36, 0.15)
shoe_look = shoe_paint(0xf4f5f7, COBALT, SHELL, 0xc8f23c, 0xfafafa, 0xc8f23c)
STRAP = lambda p: 0.70 * p[:, 0] - 0.714 * (p[:, 1] - 1.225)
BAGC = V(-0.115, 1.09, -0.19)
def sling(p):
    d = smax(np.abs(shell(p) - 0.0095) - 0.0045, np.abs(STRAP(p)) - 0.0165, 0.003); d = smax(d, 1.06 - p[:, 1], 0.004); R = turn(0.05, 0.42, 0.42); bag = brick(p, BAGC, (0.066, 0.041, 0.027), 0.018, R); fl = brick(p, BAGC + R @ V(0, 0.012, -0.006), (0.06, 0.024, 0.026), 0.012, R); q = local(p, BAGC, R); loop = np.minimum(limb(q, (0.045, 0.0, -0.032), (0.045, -0.03, -0.034), 0.0032), ball(q, (0.045, -0.038, -0.034), 0.009)); return np.minimum(np.minimum(np.minimum(d, bag), fl), loop)
def sling_look(p, n, i):
    c, r = cloth(0x15161d, 0x030406, 0.5, 0.08, 0.16)(p, n, i); q = local(p, BAGC, turn(0.05, 0.42, 0.42)); on = (np.abs(q[:, 0]) < 0.07) & (np.abs(q[:, 1]) < 0.05) & (np.abs(q[:, 2]) < 0.05); z = on * smooth(0.0032, 0.0022, np.abs(q[:, 1] + 0.014)) * smooth(0.055, 0.052, np.abs(q[:, 0])) * (q[:, 2] < 0); c = blend(c, paint(p, LIME), z); charm = length(q - V(0.045, -0.038, -0.034)) < 0.0105; c = blend(c, paint(p, 0xff6a2a), charm * 1.0); lab = on * smooth(0.016, 0.015, np.abs(q[:, 0] + 0.02)) * smooth(0.0065, 0.0055, np.abs(q[:, 1] - 0.014)) * (q[:, 2] < -0.02); return blend(c, paint(p, 0xeef2f5), lab), np.where(charm, 0.2, r)
def paw(p): return hand(rig, 1.0, BIG, 4, 1.02)(p)
def paw_fine(p): return 0.0016 * (noise(p * V(230, 70, 230)) - 0.5) + 0.0018 * (clouds(p * 64) - 0.5)
def paw_look(p, n, i): k = i['n'] @ turn(rz=rig.spread); q = rig.hand(p) / BIG; up = smooth(0.02, 0.035, q[:, 1] + 0.012 * (noise(p * 90) - 0.5)); c = fur_look(p, n, i, 0 * up, 1 - up); pad = smooth(0.6, 0.78, -k[:, 0]) * smooth(-0.02, -0.03, q[:, 1]); return blend(c, paint(p, 0x8a5a5c), pad) * (0.55 + 0.45 * i['ao'])[:, None], 0.85
TAIL = [(0, 0.99, 0.07), (0.01, 0.93, 0.2), (0.03, 0.88, 0.36), (0.03, 0.93, 0.53), (0.0, 1.07, 0.64), (-0.04, 1.25, 0.65), (-0.06, 1.4, 0.58)]
_t = curve(TAIL, 30); _tl = np.concatenate([[0], np.cumsum(length(_t[1:] - _t[:-1]))]); _tr = np.interp(_tl / _tl[-1], [0, 0.12, 0.35, 0.62, 0.85, 1], [0.034, 0.05, 0.1, 0.128, 0.085, 0.006]).astype(F)
def tail_at(p):
    best = np.full(len(p), 9.0, F); s = np.zeros(len(p), F)
    for k in range(len(_t) - 1): a, ab = _t[k], _t[k + 1] - _t[k]; t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1); d = length(p - a - t[:, None] * ab) - (_tr[k] + (_tr[k + 1] - _tr[k]) * t); on = d < best; best = np.where(on, d, best); s = np.where(on, _tl[k] + t * (_tl[k + 1] - _tl[k]), s)
    return best, s
def tail_uv(p, s):
    k = np.clip(np.searchsorted(_tl, s) - 1, 0, len(_t) - 2); ax = _t[k + 1] - _t[k]; ax = ax / length(ax)[:, None]; c = _t[k] + ax * (s - _tl[k])[:, None]; v = p - c; up = np.cross(ax, V(1, 0, 0)); up /= length(up)[:, None]; return np.arctan2(v[:, 0], (v * up).sum(-1))
def tufts(p, s):
    a = tail_uv(p, s); u = a * 1.75 + 1.1 * noise(p * 9); v = -s * 11.5 + 0.9 * np.sin(u * 2.1) + 0.5 * np.sin(u * 0.9 + 2); fu, fv = u % 1 - 0.5, 1 - v % 1; big = smooth(0.0, 0.8, fv) * (1 - smooth(0.1, 0.5, np.abs(fu) / (0.35 + 0.65 * (1 - fv)))); u2 = a * 4.5 + 1.5 * noise(p * 16); v2 = -s * 26 + np.sin(u2 * 2.1); f2, g2 = u2 % 1 - 0.5, 1 - v2 % 1; return big, smooth(0.0, 0.8, g2) * (1 - smooth(0.1, 0.5, np.abs(f2) / (0.35 + 0.65 * (1 - g2))))
def tail(p): d, s = tail_at(p); on = np.interp(s / _tl[-1], [0, 0.15, 0.5, 0.9, 1], [0.1, 0.5, 1, 0.8, 0.3]); return (d - 0.021 * on * (tufts(p, s)[0] - 0.35)) * 0.85
def tail_fine(p): d, s = tail_at(p); return 0.0055 * (tufts(p, s)[1] - 0.3) + 0.0014 * (noise(p * V(200, 70, 200)) - 0.5)
def tail_look(p, n, i): d, s = tail_at(p); L = _tl[-1]; j = 0.05 * (noise(p * 28) - 0.5) + 0.03 * (tufts(p, s)[0] - 0.4); tip = smooth(L * 0.74, L * 0.76, s + j); pre = smooth(L * 0.6, L * 0.74, s + j) * (1 - tip) * 0.75; i = {**i, 'fine': i['fine'] * 0.75}; return fur_look(p, n, i, tip, pre) * (0.72 + 0.28 * i['ao'])[:, None], 0.88
def tail_bones(p): d, s = tail_at(p); t = smooth(0.02, 0.09, s); e = smooth(0.26, 0.5, s); return dict(hips=1 - t, back=t * (1 - e), tip=t * e)

b = lambda *u: (lambda p: rig.weights(p, u))
def ear_bones(p): t = smooth(0.0, 0.035, (p - V(0.09, 1.815, 0)) @ V(0.36, 0.93, 0)); return dict(earR=t, head=1 - t)
def steel(p, n, i): return paint(p, 0xe4e9ef) * (0.6 + 0.4 * i['ao'])[:, None], 0.2, 1.0
pieces = [
    Piece('head', head, ((-0.23, 1.44, -0.27), (0.23, 1.94, 0.17)), head_look, b('head', 'neck', 'chest'), 4300, head_fine, 'fur', cell=0.0042, res=1.55),
    Piece('nose', nose, ((-0.025, 1.65, -0.275), (0.025, 1.7, -0.23)), nose_look, only('head'), 240, None, 'eye', cell=0.0018, res=1.2),
    Piece('fang', fang, ((0.01, 1.63, -0.2), (0.035, 1.665, -0.17)), lambda p, n, i: (paint(p, 0xfffbf0), 0.2), only('head'), 60, None, 'eye', cell=0.0014, res=0.5),
    Piece('whiskers', whiskers, ((-0.2, 1.64, -0.22), (0.2, 1.72, -0.14)), lambda p, n, i: (paint(p, 0x2a1a1c), 0.4), only('head'), 440, None, 'plain', cell=0.0014, res=0.3),
    Piece('ear', ear, ((0.02, 1.72, -0.07), (0.24, 2.04, 0.08)), ear_look, ear_bones, 820, ear_fine, 'fur', True, 0.003, 1.05),
    Piece('hoops', hoops, ((0.11, 1.82, -0.05), (0.2, 1.93, 0.05)), lambda p, n, i: (paint(p, 0xffc244), 0.22, 1.0), only('earR'), 260, None, 'plain', cell=0.0016, res=0.5),
    Piece('eye', ef, ((0.025, 1.69, -0.155), (0.108, 1.775, -0.08)), el, sided('eye'), 220, None, 'eye', True, 0.003, 2.4),
    Piece('lid', lid, ((0.02, 1.685, -0.16), (0.113, 1.78, -0.08)), lid_look, sided('lid'), 200, None, 'plain', True, 0.0016, 1.0),
    Piece('hoodie', hoodie, ((-0.29, 0.94, -0.19), (0.29, 1.56, 0.22)), hoodie_look, b('body', 'arms'), 2300, hoodie_fine, 'knit', cell=0.005, res=0.95),
    Piece('cords', cords, ((-0.06, 1.23, -0.17), (0.06, 1.45, -0.1)), cords_look, only('chest'), 320, cell=0.0024, res=0.7),
    Piece('chain', chain, ((-0.13, 1.31, -0.165), (0.13, 1.41, 0.02)), steel, only('chest'), 1100, None, 'plain', cell=0.0021, res=0.45),
    Piece('jacket', jacket, ((-0.33, 0.94, -0.23), (0.33, 1.53, 0.23)), jacket_look, b('body', 'arms'), 3500, jacket_fine, 'canvas', cell=0.0045, res=1.15),
    Piece('sling', sling, ((-0.27, 1.0, -0.26), (0.27, 1.5, 0.22)), sling_look, only('chest'), 1300, None, 'canvas', cell=0.0036, res=0.8),
    Piece('sleeve', sleeve, ((0.11, 0.98, -0.13), (0.62, 1.54, 0.13)), sleeve_look, b('arms', 'body'), 1700, sleeve_fine, 'canvas', True, 0.0045, 0.95),
    Piece('paw', paw, ((0.4, 0.79, -0.13), (0.74, 1.13, 0.11)), paw_look, hand_bones(rig, BIG), 1200, paw_fine, 'fur', True, 0.0027, 0.95),
    Piece('pants', pants, ((-0.29, 0.14, -0.16), (0.29, 1.09, 0.16)), pants_look, baggy(rig), 2700, pants_fine, 'canvas', cell=0.0048, res=0.95),
    Piece('straps', straps, ((-0.25, 0.37, -0.0), (0.25, 0.57, 0.08)), lambda p, n, i: (paint(p, LIME) * (0.6 + 0.4 * i['ao'])[:, None], 0.6), b('legs'), 240, None, 'canvas', cell=0.0028, res=0.5),
    Piece('shoe', shoe, ((X - 0.11, -0.012, -0.31), (X + 0.11, 0.27, 0.13)), shoe_look, foot_bones, 1500, shoe_fine, 'rubber', True, 0.0032, 1.05),
    Piece('tail', tail, ((-0.24, 0.72, -0.01), (0.22, 1.5, 0.84)), tail_look, tail_bones, 1900, tail_fine, 'fur', cell=0.006, res=0.95),
]
for q in pieces[:8]: grow(q, K, AT, DOWN, q.name == 'ear')
for q in pieces:
    if q.tris > 400: q.tris = int(q.tris * 0.86)
hero = Hero('foxy', rig, pieces)
if __name__ == '__main__':
    import sys
    hero.make(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 1024, int(sys.argv[3]) if len(sys.argv) > 3 else 1)
