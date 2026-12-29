"""Glitch: an arcade screen that learned to walk, in a puffer jacket and a ponytail of cables."""
from parts import *

rig = Rig(shoulder=0.222, high=0.275, hip=0.098, neck=0.375, arm=0.27, fore=0.26, spread=40, knuckle=0.124, pit=0.165, back=(0, 1.8, 0.13), tip=(0, 1.66, 0.3), sway='ponytail')
SHELL, INK, PINK, CYAN, VIOLET = 0xeef0f6, 0x17171f, 0xff3f94, 0x35e4ff, 0x6a4bd8
BIG = 1.26
def box(p, c, h, k=4.2):
    """A cube with soft, slightly bulging sides."""
    q = np.abs(p - V(*c)) / V(*h); m = (q ** k).sum(-1) ** (1 / k); return (m - 1) * min(h)
HC = V(0, 1.7, -0.008)
def screen_at(p): return p[:, 0], p[:, 1] - 1.703
def rim(p, w, h): x, y = screen_at(p); return ((np.abs(x) / w) ** 4 + (np.abs(y) / h) ** 4) ** 0.25 - 1
def head(p):
    d = box(p, HC, (0.166, 0.139, 0.138)); d = smin(d, box(p, (0, 1.7, 0.075), (0.115, 0.1, 0.1), 3.2), 0.03)
    bezel = rim(p, 0.146, 0.118) * 0.12; d = d - 0.007 * smooth(0.012, 0.0, np.abs(bezel) - 0.004) * smooth(-0.05, -0.09, p[:, 2]); hole = smax(rim(p, 0.132, 0.104) * 0.11, p[:, 2] + 0.095, 0.004); d = smax(d, -hole, 0.005)
    q = fold(p); d = smin(d, disc(q, (0.166, 1.7, 0.0), 0.066, 0.02, 0.008, turn(0, 0, np.pi / 2)), 0.006); d = np.minimum(d, disc(q, (0.184, 1.7, 0.0), 0.053, 0.016, 0.01, turn(0, 0, np.pi / 2))); d = smax(d, -disc(q, (0.204, 1.7, 0.0), 0.03, 0.012, 0.003, turn(0, 0, np.pi / 2)), 0.003)
    band = smax(np.abs(np.hypot(p[:, 0] / 1.06, (p[:, 1] - 1.7)) - 0.163) - 0.011, np.abs(p[:, 2]) - 0.021, 0.006); band = smax(band, 1.72 - p[:, 1], 0.01); d = np.minimum(d, band)
    fin = smax(limb(p * V(1, 1, 1), (-0.168, 1.76, 0.018), (-0.212, 1.905, 0.05), 0.017, 0.007), -9 + 0 * d, 0.001); d = smin(d, fin, 0.006); d = np.minimum(d, ball(p, (-0.213, 1.91, 0.051), 0.0125)); d = smin(d, limb(p, (0.168, 1.76, 0.02), (0.186, 1.822, 0.034), 0.017, 0.011), 0.006)
    d = smin(d, brick(p, (0, 1.598, -0.075), (0.052, 0.02, 0.05), 0.014), 0.012); d = smin(d, disc(p, (0, 1.79, 0.125), 0.047, 0.03, 0.01, turn(0.9)), 0.012); return d
def head_fine(p):
    q = fold(p); line = np.abs(p[:, 2] - 0.03) + 9 * (q[:, 0] > 0.15); top = np.abs(q[:, 0] - 0.062) + 9 * (p[:, 1] < 1.79); vent = sum(np.exp(-((p[:, 1] - (1.655 + 0.017 * k)) / 0.0032) ** 2) for k in range(5)) * smooth(0.055, 0.048, q[:, 0]) * smooth(0.1, 0.13, p[:, 2]); return seam(line, 0.002, 0.0022) + seam(top, 0.0018, 0.002) - 0.005 * vent + 0.0004 * (noise(p * 300) - 0.5)
def head_look(p, n, i):
    q = fold(p); c = paint(p, SHELL) * (0.96 + 0.04 * clouds(p * 14))[:, None]; b = rim(p, 0.146, 0.118); bez = smooth(0.03, 0.0, b) * smooth(-0.07, -0.085, p[:, 2]); c = blend(c, paint(p, INK), bez)
    cup = smooth(0.142, 0.146, q[:, 0]) * smooth(0.07, 0.068, np.hypot(p[:, 1] - 1.7, p[:, 2])); c = blend(c, paint(p, VIOLET), cup); pad = smooth(0.178, 0.181, q[:, 0]) * cup; c = blend(c, paint(p, INK), pad); band = smooth(0.0265, 0.024, np.abs(p[:, 2])) * (np.hypot(p[:, 0] / 1.06, p[:, 1] - 1.7) > 0.1535) * (p[:, 1] > 1.725); c = blend(c, paint(p, VIOLET), band * 1.0)
    fin = smooth(0.004, 0.002, np.minimum(limb(p, (-0.168, 1.76, 0.018), (-0.212, 1.905, 0.05), 0.017, 0.007), limb(p, (0.168, 1.76, 0.02), (0.186, 1.822, 0.034), 0.017, 0.011))) * (q[:, 0] > 0.164); c = blend(c, paint(p, INK), fin); tip = smooth(0.016, 0.015, length(p - V(-0.213, 1.91, 0.051))); c = blend(c, paint(p, PINK), tip); chin = ((p[:, 1] < 1.6165) & (p[:, 2] < -0.0)) * 1.0; c = blend(c, paint(p, PINK), chin * (np.abs(p[:, 0]) < 0.06))
    stk = smooth(0.0015, 0.0, np.maximum(np.abs((p[:, 0] - 0.0) * 0.8 + (p[:, 2] - 0.03) * 0.6) - 0.02, np.abs(p[:, 0]) - 0.13)) * (p[:, 1] > 1.8) * (np.abs(p[:, 2]) > 0.025) * 0; port = smooth(0.05, 0.049, length(p - V(0, 1.795, 0.13))) * (p[:, 2] > 0.1); c = blend(c, paint(p, INK), port)
    edge = smooth(0.45, 0.9, i['curv']); chips = edge * smooth(0.55, 0.62, noise(p * 40)); c = blend(c, c * 0.55 + 0.05, chips * 0.5); c = c * (0.62 + 0.38 * smooth(-0.6, 0.0, i['curv']))[:, None]; return c, np.where(bez > 0.5, 0.25, 0.32 + 0.12 * noise(p * 24)), 0.0
def screen(p): return smax(np.abs(box(p, HC, (0.166, 0.139, 0.128)) ) - 0.004, np.maximum(rim(p, 0.136, 0.108) * 0.11, p[:, 2] + 0.05), 0.003)
def screen_look(p, n, i): return paint(p, 0x06060c), 0.08
def rings(p):
    q = fold(p); return ring(q, (0.2005, 1.7, 0.0), 0.0415, 0.0048, turn(0, 0, np.pi / 2))
def glow(c): return lambda p, n, i: (paint(p, c), 0.4)

# ---------------------------------------------------------------- cables
WIRES = [(-0.03, 0.0, 0.0115, PINK, 0.0), (0.03, 0.004, 0.0115, CYAN, 0.6), (0.0, -0.014, 0.013, INK, 1.4), (-0.016, 0.02, 0.0105, 0xffd23e, 2.2), (0.018, 0.022, 0.0125, VIOLET, 3.0), (-0.038, 0.016, 0.0085, INK, 3.9), (0.041, 0.02, 0.0085, PINK, 4.8)]
_w = []
for x, o, r, c, s in WIRES:
    e = 0.1 + 0.045 * np.sin(s * 1.7); _w.append((curve([(x * 0.6, 1.8 + o * 0.5, 0.135), (x * 0.9, 1.845 + o, 0.2), (x * 1.5, 1.8 + o, 0.275), (x * 2.2 + 0.012 * np.sin(s), 1.68 + o, 0.31), (x * 2.4 + 0.02 * np.cos(s), 1.55 + o, 0.29), (x * 2.9 + 0.02 * np.sin(s * 2), 1.45 - e + o, 0.315)], 20), r, c))
def wires(p):
    out = None
    for pts, r, c in _w:
        for k in range(len(pts) - 1): d = limb(p, pts[k], pts[k + 1], r); out = d if out is None else np.minimum(out, d)
        a = pts[-1]; ax = (pts[-1] - pts[-2]) / length(pts[-1] - pts[-2]); out = np.minimum(out, limb(p, a, a + ax * 0.03, r * 1.55)); out = np.minimum(out, limb(p, a + ax * 0.03, a + ax * 0.052, r * 0.75))
    tie = ring(p, (0, 1.822, 0.235), 0.034, 0.011, turn(1.75)); return np.minimum(out, smin(tie, ring(p, (0, 1.69, 0.306), 0.049, 0.01, turn(0.12)) , 0.002))
def wires_look(p, n, i):
    best = np.full(len(p), 9.0, F); c = paint(p, INK); me = np.zeros(len(p), F)
    for pts, r, col in _w:
        d = np.min(np.stack([limb(p, pts[k], pts[k + 1], r) for k in range(len(pts) - 1)]), 0); a = pts[-1]; ax = (pts[-1] - pts[-2]) / length(pts[-1] - pts[-2]); t = (p - a) @ ax; plug = (length(p - a - t[:, None] * ax) < r * 1.8) & (t > -0.006) & (t < 0.075)
        on = d < best; best = np.minimum(best, d); c = np.where(on[:, None], rgb(col), c); c = np.where(plug[:, None], np.where((t > 0.037)[:, None], rgb(0xe2b64a), rgb(0x24242e)), c); me = np.where(plug & (t > 0.037), 1.0, me)
    tie = np.minimum(ring(p, (0, 1.822, 0.235), 0.034, 0.011, turn(1.75)), ring(p, (0, 1.69, 0.306), 0.049, 0.01, turn(0.12))) < 0.0015; c = np.where(tie[:, None], rgb(0xf4f4fa), c); return c * (0.45 + 0.55 * i['ao'])[:, None], 0.38, me
def wire_bones(p):
    t = smooth(0.12, 0.2, p[:, 2]); e = smooth(1.76, 1.62, p[:, 1]) * t; return dict(head=1 - t, back=t - e, tip=e)

# ---------------------------------------------------------------- jacket
def trunk(p):
    q = fold(p); d = melt(0.08, egg(p, (0, 1.32, 0.0), (0.176, 0.155, 0.127)), egg(p, (0, 1.17, 0), (0.148, 0.12, 0.112))); return smin(d, limb(q, (0.04, 1.425, 0.012), (0.2, 1.41, 0.004), 0.068, 0.075), 0.05)
ROW = 0.066
def puffs(v, s=0.0125): return s * np.sqrt(np.abs(np.sin(v * np.pi / ROW)) + 1e-4)
def zipline(p): return p[:, 0] - 0.035 - 0.22 * (p[:, 1] - 1.25)
def jacket(p):
    q = fold(p); base = trunk(p) - 0.011 - puffs(p[:, 1] - 1.115 + 0.12 * q[:, 0], 0.014) * smooth(1.475, 1.43, p[:, 1]) - 0.006 * (clouds(p * V(15, 26, 15)) - 0.5); base = smax(base, 1.112 - p[:, 1], 0.016)
    z = zipline(p); base = base + 0.008 * np.exp(-(z / 0.0085) ** 2) * (p[:, 2] < 0); hem = smax(np.abs(trunk(p * V(1, 0, 1) + V(0, 1.13, 0)) - 0.004) - 0.011, np.abs(p[:, 1] - 1.106) - 0.019, 0.009); base = smin(base, hem, 0.006)
    c = p[:, 1] - 1.498 - 0.22 * (p[:, 2] - 0.0); r = np.hypot(p[:, 0], (p[:, 2] - 0.004) * 1.04) - 0.112 - 0.1 * c; col = smax(np.abs(r) - 0.017 - puffs(c - 0.002, 0.0055), np.abs(c) - 0.055, 0.015); gap = np.exp(-((p[:, 0] - 0.088) / 0.02) ** 2) * (p[:, 2] < 0) * smooth(1.47, 1.55, p[:, 1]); col = col + 0.03 * gap; return smin(base, col, 0.012)
def jacket_fine(p):
    q = fold(p); v = np.abs(((p[:, 1] - 1.115 + 0.12 * q[:, 0]) / ROW + 0.5) % 1 - 0.5) * ROW; z = zipline(p); teeth = 0.0022 * (0.5 + 0.5 * np.sin(p[:, 1] * 1150)) * smooth(0.0062, 0.0045, np.abs(z)) * (p[:, 2] < 0)
    return (seam(v, 0.002, 0.002) + 0.0024 * (clouds(p * V(36, 110, 36)) - 0.5) * smooth(0.028, 0.0, v)) * smooth(1.47, 1.45, p[:, 1]) + teeth + 0.0016 * (clouds(p * 50) - 0.5)
WHITE_, PURPLE = cloth(0xf0f0f7, 0x7d78a8, 0.42, 0.05, 0.02), cloth(VIOLET, 0x1f1358, 0.42, 0.1, 0.12)
def jacket_look(p, n, i):
    q = fold(p); c, r = WHITE_(p, n, i); pu = PURPLE(p, n, i)[0]; yoke = smooth(0.0015, -0.0015, 1.375 - 0.12 * q[:, 0] - p[:, 1] + 0.0) ; c = blend(c, pu, np.maximum(yoke, smooth(1.128, 1.1255, p[:, 1]))); inner = smooth(0.108, 0.103, np.hypot(p[:, 0], p[:, 2]) - 0.1 * (p[:, 1] - 1.498)) * (p[:, 1] > 1.45); c = blend(c, paint(p, PINK) * (0.4 + 0.6 * i['ao'])[:, None], inner)
    z = np.abs(zipline(p)); front = (p[:, 2] < 0) * 1.0; c = blend(c, paint(p, INK), smooth(0.0135, 0.0125, z) * front * (1 - inner)); c = blend(c, paint(p, 0xd9dde2), smooth(0.0062, 0.005, z) * front * (1 - inner))
    # a small pixel heart on the chest and stripes on the back
    gx, gy = np.floor((p[:, 0] + 0.1) / 0.0088), np.floor((p[:, 1] - 1.298) / 0.0088); pic = ["0110110", "1111111", "1111111", "0111110", "0011100", "0001000"]; heart = np.zeros(len(p), F)
    for yy, row in enumerate(pic):
        for xx, ch in enumerate(row): heart = np.maximum(heart, ((gx == xx) & (gy == 5 - yy)) * float(ch))
    c = blend(c, paint(p, PINK), heart * front); bar = np.zeros(len(p), F)
    for k, w in enumerate((0.07, 0.1, 0.045)): bar = np.maximum(bar, smooth(0.0085, 0.0075, np.abs(p[:, 1] - 1.31 + 0.03 * k)) * smooth(0.001, 0, np.abs(p[:, 0] + 0.02 * k - 0.02) - w))
    c = blend(c, blend(paint(p, PINK), paint(p, CYAN), (p[:, 1] < 1.295) * 1.0), bar * (p[:, 2] > 0)); return c, r + 0.1 * inner
def arm(p):
    f = (p - rig.sh) @ turn(rz=rig.spread); t = -f[:, 1]; rad = np.interp(t, [-0.08, 0, 0.14, 0.28, 0.42, 0.5], [0.05, 0.079, 0.083, 0.076, 0.068, 0.052]).astype(F); d = (np.hypot(f[:, 0] - 0.004, f[:, 2]) - rad - puffs(t - 0.02 + 0.006 * np.sin(np.arctan2(f[:, 0], f[:, 2]) * 2), 0.015)) * 0.9; d = smax(d, -t - 0.045, 0.05); d = smax(d, t - 0.468, 0.012)
    cuff = smax(np.abs(np.hypot(f[:, 0], f[:, 2]) - 0.0445) - 0.0125, np.abs(t - 0.485) - 0.026, 0.011); strap = smax(np.abs(np.hypot(f[:, 0] - 0.004, f[:, 2]) - 0.094) - 0.0055, np.abs(t - 0.118) - 0.0125, 0.004); return np.minimum(smin(d, cuff, 0.006), strap)
def arm_fine(p):
    f = (p - rig.sh) @ turn(rz=rig.spread); t = -f[:, 1]; v = np.abs(((t - 0.02) / ROW + 0.5) % 1 - 0.5) * ROW; a = np.arctan2(f[:, 0], f[:, 2]); return (seam(v, 0.002, 0.002) + 0.0024 * (clouds(p * V(60, 60, 60)) - 0.5) * smooth(0.03, 0.0, v)) * smooth(0.46, 0.45, t) + 0.0015 * np.sin(a * 26) * smooth(0.462, 0.466, t)
def arm_look(p, n, i):
    f = (p - rig.sh) @ turn(rz=rig.spread); t = -f[:, 1]; c, r = PURPLE(p, n, i); c = blend(c, WHITE_(p, n, i)[0], smooth(0.2165, 0.219, t) * smooth(0.3515, 0.349, t)); c = blend(c, paint(p, INK) * (0.7 + 0.5 * i['ao'])[:, None], np.maximum(smooth(0.459, 0.462, t), (np.abs(t - 0.118) < 0.0135) * (np.hypot(f[:, 0] - 0.004, f[:, 2]) > 0.0885))); return c, r
def bands(p):
    f = (p - rig.sh) @ turn(rz=rig.spread); t = -f[:, 1]; return smax(np.abs(np.hypot(f[:, 0] - 0.004, f[:, 2]) - 0.0995) - 0.0028, np.abs(t - 0.118) - 0.0045, 0.002)
def neck(p): return melt(0.02, limb(p, (0, 1.62, 0.0), (0, 1.44, 0.0), 0.062, 0.07))
def neck_fine(p): return -0.004 * np.abs(np.sin(p[:, 1] * 190))

# ---------------------------------------------------------------- trousers, boots, gloves
X = rig.hip
def pants(p):
    q = fold(p); d = melt(0.045, egg(p, (0, 0.975, 0.0), (0.146, 0.098, 0.118)), limb(q, (X, 0.9, 0.0), (X + 0.008, 0.72, 0.002), 0.086, 0.081), egg(p, (0, 1.08, 0), (0.124, 0.08, 0.1))); d = smin(d, limb(q, (X + 0.008, 0.72, 0.002), (X + 0.006, 0.47, -0.004), 0.081, 0.07), 0.03); d = smin(d, limb(q, (X + 0.006, 0.47, -0.004), (X, 0.25, 0.008), 0.069, 0.06), 0.03)
    d = d - bunch(p, X, 0.45, 0.07, 0.009, 66, 1.0) - bunch(p, X, 0.28, 0.05, 0.015, 78, 3.0) - bunch(p, X, 0.85, 0.06, 0.007, 58, 6.0); sh = np.maximum(np.abs(q[:, 0] - X - 0.006) - 0.044, np.abs(p[:, 1] - 0.505) - 0.064); pad = smax(sh, p[:, 2] + 0.018, 0.012); d = d - 0.014 * smooth(0.005, -0.006, pad)
    for y in (0.79, 0.665): d = d - 0.0065 * smooth(0.0135, 0.0115, np.abs(p[:, 1] - y - 0.1 * (q[:, 0] - X)))
    d = smin(d, brick(p, (0.198, 0.725, 0.0), (0.022, 0.07, 0.05), 0.014, turn(0, 0, 0.05)), 0.004); d = smin(d, brick(p, (0.203, 0.775, 0.0), (0.024, 0.024, 0.053), 0.007, turn(0, 0, 0.05)), 0.003); return smax(d, 0.225 - p[:, 1], 0.02)
def pants_fine(p):
    q = fold(p); sh = np.maximum(np.abs(q[:, 0] - X - 0.006) - 0.036, np.abs(p[:, 1] - 0.505) - 0.056) + 9 * (p[:, 2] > -0.02); side = np.abs(p[:, 2]) + 9 * (np.abs(q[:, 0] - X) < 0.045); return seam(np.abs(sh)) + seam(side) + stitches(p, side - 0.005, p[:, 1]) + 0.002 * (clouds(p * V(44, 24, 44)) - 0.5)
def pants_look(p, n, i):
    q = fold(p); c, r = cloth(0x23232f, 0x08080d, 0.7, 0.14, 0.12)(p, n, i); sh = np.maximum(np.abs(q[:, 0] - X - 0.006) - 0.044, np.abs(p[:, 1] - 0.505) - 0.064); pad = smooth(0.004, 0.0, smax(sh, p[:, 2] + 0.018, 0.012)); c = blend(c, WHITE_(p, n, i)[0], pad); band = np.zeros(len(p), F)
    for y in (0.79, 0.665): band = np.maximum(band, smooth(0.0125, 0.0115, np.abs(p[:, 1] - y - 0.1 * (q[:, 0] - X))))
    c = blend(c, paint(p, 0x3c3a52) * (0.6 + 0.4 * i['ao'])[:, None], band * (p[:, 0] < 0.17)); bag = smooth(0.002, 0.0, np.minimum(brick(p, (0.198, 0.725, 0.0), (0.022, 0.07, 0.05), 0.014, turn(0, 0, 0.05)), brick(p, (0.203, 0.775, 0.0), (0.024, 0.024, 0.053), 0.007, turn(0, 0, 0.05)))); c = blend(c, PURPLE(p, n, i)[0], bag); return c, r - 0.2 * pad
boot, boot_fine, boot_paint = sneaker(X, 1.34, 0.195)
boot_look = boot_paint(0xf0f0f7, PINK, VIOLET, 0x17171f, 0xf6f6fb, 0x35c9e4)
def glove(p):
    q = rig.hand(p) / BIG; d = hand(rig, 1.12, BIG)(p); d = d - 0.004 * smooth(0.004, 0.0, np.maximum(np.abs(q[:, 1] + 0.052) - 0.026, np.abs(q[:, 2]) - 0.024)) * smooth(0.0, 0.01, q[:, 0]); return d - 0.0035 * smooth(0.012, 0.009, np.abs(q[:, 1] - 0.014))
def glove_look(p, n, i):
    q = rig.hand(p) / BIG; k = n @ turn(rz=rig.spread); c, r = cloth(INK, 0x050508, 0.6, 0.1, 0.12)(p, n, i); plate = smooth(0.002, 0.0, np.maximum(np.abs(q[:, 1] + 0.052) - 0.0255, np.abs(q[:, 2]) - 0.0235)) * smooth(0.2, 0.5, k[:, 0]); c = blend(c, WHITE_(p, n, i)[0], plate); c = blend(c, paint(p, PINK), smooth(0.0115, 0.0105, np.abs(q[:, 1] - 0.014))); tips = smooth(-0.128, -0.131, q[:, 1]) * 0; return c, 0.55 - 0.2 * plate

b = lambda *u: (lambda p: rig.weights(p, u))
pieces = [
    Piece('head', head, ((-0.25, 1.55, -0.17), (0.25, 1.94, 0.2)), head_look, only('head'), 4300, head_fine, 'plain', cell=0.0042, res=1.35),
    Piece('screen', screen, ((-0.15, 1.58, -0.15), (0.15, 1.83, -0.03)), screen_look, only('head'), 260, None, 'screen', cell=0.004, res=0.4),
    Piece('rings', rings, ((0.19, 1.64, -0.055), (0.212, 1.76, 0.055)), glow(CYAN), only('head'), 200, None, 'glow', True, 0.0024, 0.3),
    Piece('wires', wires, ((-0.17, 1.24, 0.1), (0.17, 1.88, 0.36)), wires_look, wire_bones, 2600, None, 'rubber', cell=0.004, res=0.8),
    Piece('neck', neck, ((-0.09, 1.42, -0.09), (0.09, 1.66, 0.09)), lambda p, n, i: (paint(p, 0x22222c) * (0.5 + 0.5 * i['ao'])[:, None], 0.6), b('head', 'neck', 'chest'), 240, neck_fine, 'rubber', res=0.6),
    Piece('jacket', jacket, ((-0.3, 1.06, -0.19), (0.3, 1.58, 0.19)), jacket_look, b('body', 'arms'), 3300, jacket_fine, 'canvas', cell=0.0045, res=1.1),
    Piece('arm', arm, ((0.12, 0.97, -0.13), (0.62, 1.53, 0.13)), arm_look, b('arms', 'body'), 1600, arm_fine, 'canvas', True, 0.0045, 0.9),
    Piece('bands', bands, ((0.18, 1.2, -0.12), (0.42, 1.45, 0.12)), glow(CYAN), b('arms', 'body'), 260, None, 'glow', True, 0.0028, 0.2),
    Piece('glove', glove, ((0.4, 0.8, -0.12), (0.74, 1.13, 0.11)), glove_look, hand_bones(rig, BIG), 1500, None, 'canvas', True, 0.0026, 1.15),
    Piece('pants', pants, ((-0.25, 0.18, -0.17), (0.25, 1.17, 0.17)), pants_look, b('body', 'legs'), 2300, pants_fine, 'canvas', cell=0.0045, res=0.9),
    Piece('boot', boot, ((X - 0.11, -0.012, -0.3), (X + 0.11, 0.33, 0.13)), boot_look, foot_bones, 1500, boot_fine, 'rubber', True, 0.0033, 1.0),
]
hero = Hero('glitch', rig, pieces)
if __name__ == '__main__':
    import sys
    hero.make(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 1024, int(sys.argv[3]) if len(sys.argv) > 3 else 1)
