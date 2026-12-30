"""Sculpts smooth characters from distance fields and bakes them into one GLB file with textures, a skeleton and two levels of detail."""
import json, struct, io, sys, time
import numpy as np
import xatlas, fast_simplification
from skimage.measure import marching_cubes
from scipy.ndimage import distance_transform_edt, map_coordinates, gaussian_filter
from PIL import Image

F = np.float32
V = lambda *a: np.array(a, F)

# ---------- shapes. p is always an N x 3 array; the answer is the distance to the surface
def length(v): return np.sqrt((v * v).sum(-1))
def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
def smin(a, b, k):
    h = np.clip(k - np.abs(a - b), 0, None) / k
    return np.minimum(a, b) - h * h * k * 0.25
def smax(a, b, k): return -smin(-a, -b, k)
def melt(k, *ds):
    out = ds[0]
    for d in ds[1:]: out = smin(out, d, k)
    return out
def turn(rx=0, ry=0, rz=0):
    c, s = np.cos, np.sin
    X = np.array([[1, 0, 0], [0, c(rx), -s(rx)], [0, s(rx), c(rx)]])
    Y = np.array([[c(ry), 0, s(ry)], [0, 1, 0], [-s(ry), 0, c(ry)]])
    Z = np.array([[c(rz), -s(rz), 0], [s(rz), c(rz), 0], [0, 0, 1]])
    return (Y @ X @ Z).astype(F)
def local(p, c, r=None):
    q = p - V(*c)
    return q if r is None else q @ r
def ball(p, c, r): return length(p - V(*c)) - r
def egg(p, c, r, rot=None):
    q = local(p, c, rot); r = V(*r)
    k0 = length(q / r); k1 = length(q / (r * r))
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
def limb(p, a, b, ra, rb=None):
    a, b = V(*a), V(*b); rb = ra if rb is None else rb
    ab = b - a; t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return length(p - a - t[:, None] * ab) - (ra + (rb - ra) * t)
def brick(p, c, half, r=0.01, rot=None):
    q = np.abs(local(p, c, rot)) - (V(*half) - r)
    return length(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r
def ring(p, c, R, r, rot=None):
    q = local(p, c, rot)
    return np.hypot(np.hypot(q[:, 0], q[:, 2]) - R, q[:, 1]) - r
def disc(p, c, R, h, r=0.004, rot=None):
    q = local(p, c, rot)
    d = np.stack([np.hypot(q[:, 0], q[:, 2]) - R + r, np.abs(q[:, 1]) - h + r], -1)
    return length(np.maximum(d, 0)) + np.minimum(d.max(-1), 0) - r
def curve(points, n=24):
    pts = np.array(points, float); m = len(pts)
    ext = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]])
    out = []
    for u in np.linspace(0, m - 1, n):
        i = min(int(u), m - 2); t = u - i
        a, b, c, d = ext[i:i + 4]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out, F)
def rope(p, points, r, n=24, k=0.0):
    pts = curve(points, n); rs = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(np.atleast_1d(r))) if np.ndim(r) else [0, 1], r if np.ndim(r) else [r, r])
    out = None
    for i in range(n - 1):
        d = limb(p, pts[i], pts[i + 1], rs[i], rs[i + 1])
        out = d if out is None else (smin(out, d, k) if k else np.minimum(out, d))
    return out
def flip(p): return p * V(-1, 1, 1)
def fold(p): return np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], -1)

_rng = np.random.default_rng(7)
_lat = _rng.random((32, 32, 32)).astype(F)
def noise(p):
    i = np.floor(p).astype(np.int32); f = (p - i).astype(F); f = f * f * (3 - 2 * f); i &= 31; j = (i + 1) & 31
    g = lambda a, b, c: _lat[a, b, c]
    x0, y0, z0 = i.T; x1, y1, z1 = j.T; fx, fy, fz = f.T
    a = g(x0, y0, z0) * (1 - fx) + g(x1, y0, z0) * fx; b = g(x0, y1, z0) * (1 - fx) + g(x1, y1, z0) * fx
    c = g(x0, y0, z1) * (1 - fx) + g(x1, y0, z1) * fx; d = g(x0, y1, z1) * (1 - fx) + g(x1, y1, z1) * fx
    return (a * (1 - fy) + b * fy) * (1 - fz) + (c * (1 - fy) + d * fy) * fz
def clouds(p, n=3):
    s = 0; a = 0.5
    for k in range(n): s = s + a * noise(p * 2.03 ** k + 5.3 * k); a *= 0.5
    return s / (1 - 0.5 ** n)

def rgb(h): 
    c = np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], F) / 255
    return c
def blend(a, b, t): return a * (1 - np.asarray(t)[:, None]) + b * np.asarray(t)[:, None]
def paint(p, c): return np.broadcast_to(rgb(c) if isinstance(c, int) else c, (len(p), 3)).astype(F).copy()

# ---------- skeleton, shared with the game
BONES = ['hips', 'chest', 'head', 'gun', 'armL', 'armR', 'foreL', 'foreR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'back', 'handL', 'handR', 'curlL', 'curlR', 'jaw', 'eyeL', 'eyeR', 'lidL', 'lidR', 'earL', 'earR', 'tip']
class Rig:
    def __init__(s, shoulder=0.232, high=0.29, hip=0.1, neck=0.385, arm=0.27, fore=0.262, spread=40, **extra):
        s.shoulder, s.high, s.hip, s.neck, s.arm, s.fore = shoulder, high, hip, neck, arm, fore
        a = np.radians(spread); s.dir = V(np.sin(a), -np.cos(a), 0); s.spread = a
        s.hips = V(0, 0.975, 0); s.chest = V(0, 1.145, 0); s.head = V(0, 1.145 + neck, -0.005)
        s.sh = V(shoulder, 1.145 + high, 0); s.elbow = s.sh + s.dir * arm; s.wrist = s.elbow + s.dir * fore
        s.hipj = V(hip, 0.925, 0); s.knee = V(hip, 0.495, 0); s.ankle = V(hip, 0.075, 0)
        s.extra = extra
        s.back = V(*extra.get('back', (0, 0.995, 0.1)))
        s.tip = V(*extra.get('tip', s.back + V(0, -0.1, 0.2)))
    def world(s):
        """Where each bone sits while modelling: (position, 3x3 turn)."""
        I = np.eye(3, dtype=F); out = {}
        side = lambda v, k: V(v[0] * k, v[1], v[2])
        for n, v in dict(hips=s.hips, chest=s.chest, head=s.head, gun=V(0, 0, 0), back=s.back, tip=s.tip, jaw=V(*s.extra.get('jaw', s.head))).items(): out[n] = (v, I)
        for k, n in ((-1, 'L'), (1, 'R')):
            R = turn(rz=s.spread * k)
            for b, v in dict(arm=s.sh, fore=s.elbow, hand=s.wrist, curl=s.wrist + s.dir * s.extra.get('knuckle', 0.1)).items(): out[b + n] = (side(v, k), R)
            for b, v in dict(thigh=s.hipj, shin=s.knee, foot=s.ankle, eye=V(*s.extra.get('eye', s.head)), lid=V(*s.extra.get('eye', s.head)), ear=V(*s.extra.get('ear', s.head))).items(): out[b + n] = (side(v, k), I)
        return out
    # points in the right hand: y up to the wrist, palm to -x, thumb to -z
    def hand(s, p): return (p - s.wrist) @ turn(rz=s.spread)
    def along(s, p): return (p - s.sh) @ s.dir

    def weights(s, p, use):
        """Soft weights that follow the joints. use: any of body, legs, arms, head, neck."""
        n = len(p); w = {b: np.zeros(n, F) for b in BONES}
        side = p[:, 0] >= 0; q = fold(p)
        rest = np.ones(n, F)
        if 'head' in use:
            h = smooth(s.head[1] - 0.035, s.head[1] + 0.045, p[:, 1]) if 'neck' in use else np.ones(n, F)
            w['head'] = h; rest = rest - h
        if 'arms' in use:
            t = (q - s.sh) @ s.dir; off = q - s.sh - t[:, None] * s.dir; perp = length(off)
            a = smooth(-0.05, 0.07, t) * (smooth(s.extra.get('pit', 0.17), 0.09, perp) if 'body' in use else 1)
            f = smooth(s.arm - 0.05, s.arm + 0.05, t); h = smooth(s.arm + s.fore - 0.025, s.arm + s.fore + 0.02, t) if 'hands' in use else 0 * t
            if 'body' not in use: a = np.ones(n, F)
            m = rest * a; rest = rest - m
            for k, nme in ((True, 'R'), (False, 'L')):
                on = m * (side == k); w['arm' + nme] = on * (1 - f); w['fore' + nme] = on * f * (1 - h); w['hand' + nme] = on * h
        if 'legs' in use:
            l = smooth(0.965, 0.86, p[:, 1]) if 'body' in use or 'hips' in use else np.ones(n, F)
            k1 = smooth(0.545, 0.445, p[:, 1]); k2 = smooth(0.1, 0.05, p[:, 1]) if 'feet' in use else 0 * k1
            r = smooth(-0.025, 0.025, p[:, 0]); m = rest * l; rest = rest - m
            for r_, nme in ((r, 'R'), (1 - r, 'L')):
                w['thigh' + nme] = m * r_ * (1 - k1); w['shin' + nme] = m * r_ * k1 * (1 - k2); w['foot' + nme] = m * r_ * k1 * k2
        c = smooth(1.04, 1.18, p[:, 1]) if 'hips' not in use else 0 * rest
        if 'chest' in use: c = np.ones(n, F)
        w['chest'] += rest * c; w['hips'] += rest * (1 - c)
        return w

# ---------- one sculpted piece
KIND = dict(plain=0, knit=1, fur=2, canvas=3, rubber=4, screen=5, glow=6, eye=7, skin=8, lava=9)
class Piece:
    """f: shape; fine: small surface detail only for the textures; look: colors; bones: weights; mirror: also make the left one."""
    def __init__(s, name, f, box, look, bones, tris, fine=None, kind='plain', mirror=False, cell=0.005, res=1.0, detail=None):
        s.__dict__.update(name=name, f=f, box=box, look=look, bones=bones, tris=tris, fine=fine, kind=KIND[kind], mirror=mirror, cell=cell, res=res)
    def full(s, p): return s.f(p) - (s.fine(p) if s.fine else 0)
    def grad(s, f, p, e):
        g = np.stack([f(p + V(e, 0, 0)) - f(p - V(e, 0, 0)), f(p + V(0, e, 0)) - f(p - V(0, e, 0)), f(p + V(0, 0, e)) - f(p - V(0, 0, e))], -1)
        return g / np.maximum(length(g), 1e-9)[:, None]
    def build(s):
        lo, hi = V(*s.box[0]), V(*s.box[1]); n = np.ceil((hi - lo) / s.cell).astype(int) + 1
        xs = [lo[i] + np.arange(n[i], dtype=F) * s.cell for i in range(3)]
        vol = np.empty(n, F); per = max(1, 600000 // (n[1] * n[2]))
        for i in range(0, n[0], per):
            g = np.stack(np.meshgrid(xs[0][i:i + per], xs[1], xs[2], indexing='ij'), -1)
            vol[i:i + per] = s.f(g.reshape(-1, 3)).reshape(g.shape[:3])
        if vol.min() > 0: raise ValueError(s.name + ' is empty')
        for ax in range(3):
            for e in (0, -1):
                if np.take(vol, e, ax).min() < 0: print('  !', s.name, 'is cut by its box', 'xyz'[ax], e)
        v, t, _, _ = marching_cubes(np.pad(vol, 1, constant_values=1.0), 0)
        v = (v - 1) * s.cell + lo; t = t[:, ::-1]
        if len(t) > s.tris: v, t = fast_simplification.simplify(v.astype(F), t.astype(np.int32), target_count=s.tris, agg=4)
        v = v.astype(F)
        for _ in range(2):
            d = s.f(v); v = v - np.clip(d, -s.cell, s.cell)[:, None] * s.grad(s.f, v, 0.002)
        a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]; keep = length(np.cross(b - a, c - a)) > 1e-10; t = t[keep]
        nrm = s.grad(s.f, v, 0.003)
        fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
        if (fn * nrm[t[:, 0]]).sum(-1).mean() < 0: t = t[:, ::-1]
        s.v, s.t, s.n = v, t, nrm
        return s

class Hero:
    def __init__(s, name, rig, pieces, loose=0.05): s.name, s.rig, s.pieces, s.loose = name, rig, pieces, loose
    def make(s, out, size=1024, over=1, share=0.34):
        t0 = time.time()
        for p in s.pieces: p.build()
        print(s.name, 'triangles', sum(len(p.t) * (2 if p.mirror else 1) for p in s.pieces), {p.name: len(p.t) for p in s.pieces}, round(time.time() - t0), 's')
        at = xatlas.Atlas()
        for p in s.pieces: at.add_mesh(p.v * p.res * 10, p.t.astype(np.uint32), p.n)
        co = xatlas.ChartOptions(); co.max_iterations = 3; co.normal_deviation_weight = 1.4; co.max_cost = 3.2
        po = xatlas.PackOptions(); po.resolution = size; po.padding = 3; po.bilinear = True; po.create_image = False
        po.bruteForce = True
        at.generate(co, po)
        # pack to a square of the wanted size
        scale = 1.0
        for _ in range(14):
            if at.atlas_count == 1: break
            po.texels_per_unit = at.texels_per_unit * 0.96
            at2 = xatlas.Atlas()
            for p in s.pieces: at2.add_mesh(p.v * p.res * 10, p.t.astype(np.uint32), p.n)
            at2.generate(co, po); at = at2
        wide = max(at.width, at.height)
        print('  atlas', at.width, at.height, at.atlas_count, 'charts', at.chart_count, 'used', round(at.utilization, 2) if hasattr(at, 'utilization') else '')
        S = size * over
        col = np.zeros((S, S, 3), F); nor = np.zeros((S, S, 3), F); orm = np.zeros((S, S, 3), F); hit = np.zeros((S, S), bool)
        # the whole body as a coarse volume, for soft shading in creases
        cell = 0.012; lo, hi = V(-0.8, -0.05, -0.5), V(0.8, 2.15, 0.85); n = np.ceil((hi - lo) / cell).astype(int)
        g = np.stack(np.meshgrid(*[lo[i] + np.arange(n[i], dtype=F) * cell for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
        body = np.full(len(g), 9.0, F)
        for p in s.pieces:
            m = 0.12; b0, b1 = V(*p.box[0]) - m, V(*p.box[1]) + m
            for f in ([False, True] if p.mirror else [False]):
                q = flip(g) if f else g; on = ((q > b0) & (q < b1)).all(-1); body[on] = np.minimum(body[on], p.f(q[on]))
        body = body.reshape(n)
        probe = lambda q: map_coordinates(body, ((q - lo) / cell).T, order=1, mode='nearest')
        verts, norms, uvs, joints, weights, kinds, tris = [], [], [], [], [], [], []
        base = 0
        for k, p in enumerate(s.pieces):
            vm, idx, uv = at[k]; uv = uv * [at.width / wide, at.height / wide] if uv.max() <= 1.0001 else uv / wide
            v, nn = p.v[vm], p.n[vm]
            # ---- textures
            T = uv[idx] * S; P = v[idx]; N = nn[idx]
            rows = []
            for ti in range(len(idx)):
                a, b, c = T[ti]; x0, y0 = np.floor(T[ti].min(0) - 1).astype(int); x1, y1 = np.ceil(T[ti].max(0) + 1).astype(int)
                den = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
                if abs(den) < 1e-9: continue
                gx, gy = np.meshgrid(np.arange(max(0, x0), min(S, x1)), np.arange(max(0, y0), min(S, y1))); px, py = gx + 0.5, gy + 0.5
                w1 = ((px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1])) / den; w2 = ((b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1])) / den
                e = 0.7 / np.sqrt(abs(den)); on = (w1 > -e) & (w2 > -e) & (w1 + w2 < 1 + e)
                if on.any(): rows.append((gx[on], gy[on], np.full(on.sum(), ti), w1[on], w2[on]))
            gx, gy, ti, w1, w2 = [np.concatenate(r) for r in zip(*rows)]
            w0 = 1 - w1 - w2; bary = np.stack([w0, w1, w2], -1).astype(F)
            pos = (P[ti] * bary[..., None]).sum(1).astype(F); inter = (N[ti] * bary[..., None]).sum(1); inter /= length(inter)[:, None]
            dp1, dp2 = P[ti, 1] - P[ti, 0], P[ti, 2] - P[ti, 0]; d1, d2 = uv[idx][ti, 1] - uv[idx][ti, 0], uv[idx][ti, 2] - uv[idx][ti, 0]
            # the same frame that the game works out from the screen
            q1p, q0p = np.cross(dp2, inter), np.cross(inter, dp1)
            tan, bit = q1p * d1[:, :1] + q0p * d2[:, :1], q1p * d1[:, 1:] + q0p * d2[:, 1:]
            sc = 1 / np.sqrt(np.maximum(np.maximum((tan * tan).sum(-1), (bit * bit).sum(-1)), 1e-20)); tan, bit = tan * sc[:, None], bit * sc[:, None]
            for i in range(0, len(pos), 400000):
                j = slice(i, i + 400000); q = pos[j]
                for _ in range(2): q = q - np.clip(p.f(q), -0.012, 0.012)[:, None] * p.grad(p.f, q, 0.002)
                real = p.grad(p.full, q, 0.0011)
                M = np.stack([tan[j], bit[j], inter[j]], -1); t_ = np.linalg.solve(M + np.eye(3) * 1e-9, real[..., None])[..., 0]
                t_ /= np.maximum(length(t_), 1e-9)[:, None]; t_[:, 2] = np.maximum(t_[:, 2], 0.05)
                e = 0.007; lap = sum(p.f(q + e * V(*ax)) for ax in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))) - 6 * p.f(q)
                curv = np.clip(lap / (e * 1.2), -1, 1)
                ao = np.ones(len(q), F)
                for h, w in ((0.018, 0.34), (0.045, 0.3), (0.1, 0.24)): ao -= w * np.clip((h - probe(q + inter[j] * h)) / h, 0, 1)
                fine = p.fine(q) if p.fine else 0 * ao
                look = p.look(q, real, dict(curv=curv, ao=ao, fine=fine, n=inter[j].astype(F))); c, ro = look[0], np.broadcast_to(look[1], len(q)); me = np.broadcast_to(look[2] if len(look) > 2 else 0.0, len(q))
                X, Y = gx[j], gy[j]
                col[Y, X] = np.clip(c, 0, 1); nor[Y, X] = t_ * 0.5 + 0.5; orm[Y, X] = np.stack([np.clip(ao, 0.12, 1), np.clip(ro, 0.03, 1), np.clip(me, 0, 1)], -1); hit[Y, X] = True
            # ---- geometry
            for f in ([False, True] if p.mirror else [False]):
                w = p.bones(v)
                table = np.stack([w.get(b, np.zeros(len(v), F)) for b in BONES], -1)
                if f:
                    swap = [BONES.index(b[:-1] + {'L': 'R', 'R': 'L'}[b[-1]]) if b[-1] in 'LR' else i for i, b in enumerate(BONES)]; table = table[:, swap]
                best = np.argsort(-table, 1)[:, :4]; ww = np.take_along_axis(table, best, 1); ww = np.where(ww < 0.02, 0, ww); ww /= ww.sum(1, keepdims=True)
                best = np.where(ww > 0, best, 0)
                m = V(-1 if f else 1, 1, 1)
                verts.append(v * m); norms.append(nn * m); uvs.append(uv); joints.append(best); weights.append(ww); kinds.append(np.full(len(v), p.kind, F))
                tris.append((idx[:, ::-1] if f else idx) + base); base += len(v)
        near = distance_transform_edt(~hit, return_distances=False, return_indices=True)
        images = []
        for im in (col, nor, orm):
            im = im[near[0], near[1]]
            if over > 1: im = im.reshape(size, over, size, over, 3).mean((1, 3))
            images.append(im)
        nz = images[1] * 2 - 1; nz /= np.maximum(length(nz), 1e-6)[..., None]; images[1] = nz * 0.5 + 0.5
        s.data = dict(position=np.concatenate(verts).astype(F), normal=np.concatenate(norms).astype(F), uv=np.concatenate(uvs).astype(F), joint=np.concatenate(joints).astype(np.uint8), weight=np.concatenate(weights).astype(F), kind=np.concatenate(kinds), index=np.concatenate(tris).astype(np.uint32), images=images)
        s.far(); s.write(out); print('  done', round(time.time() - t0), 's')
    def far(s, share=0.3):
        """A lighter version for characters far away. It uses the same points, so it costs no extra memory for them."""
        import meshoptimizer as mo
        d = s.data; n = len(d['position']); src = d['index'].reshape(-1).astype(np.uint32)
        # points that sit in the same place are joined first, so seams don't stop the simplifier
        _, first, back = np.unique(np.round(d['position'] * 20000).astype(np.int64), axis=0, return_index=True, return_inverse=True); joined = first[back.reshape(-1)][src].astype(np.uint32)
        out = np.zeros(len(src), np.uint32); err = np.zeros(1, F); count = mo.simplify(out, joined, d['position'], len(src), n, 12, int(len(src) * share) // 3 * 3, s.loose, 0, err); d['far'] = s.reseam(out[:count], src, joined)
        print('  far', count // 3, 'triangles, error', float(err[0]))
    def reseam(s, tri, src, joined):
        """Gives every joined corner the texture point that fits its own triangle best."""
        uv, nor = s.data['uv'], s.data['normal']; same = {}
        for a, b in zip(joined, src): same.setdefault(int(a), set()).add(int(b))
        out = []
        for t in tri.reshape(-1, 3):
            opts = [list(same.get(int(a), {int(a)})) for a in t]; best = None
            for i in opts[0]:
                for j in opts[1]:
                    for k in opts[2]:
                        c = np.abs(uv[i] - uv[j]).sum() + np.abs(uv[j] - uv[k]).sum() + np.abs(uv[k] - uv[i]).sum()
                        if best is None or c < best[0]: best = (c, i, j, k)
            out.append(best[1:])
        return np.array(out, np.uint32)
    def write(s, out):
        d = s.data; blob = bytearray(); views = []; acc = []
        def put(a, target=None):
            while len(blob) % 4: blob.append(0)
            views.append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes if hasattr(a, 'nbytes') else len(a), **(dict(target=target) if target else {}))); blob.extend(a.tobytes() if hasattr(a, 'tobytes') else a); return len(views) - 1
        def add(a, ctype, kind, target=34962, **more):
            acc.append(dict(bufferView=put(a, target), componentType=ctype, count=len(a), type=kind, **more)); return len(acc) - 1
        pos = d['position']; w8 = np.round(d['weight'] * 255).astype(np.int32); w8[:, 0] += 255 - w8.sum(1)
        attr = dict(POSITION=add(pos, 5126, 'VEC3', min=pos.min(0).tolist(), max=pos.max(0).tolist()),
            NORMAL=add(np.pad(np.round(d['normal'] * 32767).astype(np.int16), ((0, 0), (0, 1))).copy(), 5122, 'VEC3', normalized=True),
            TEXCOORD_0=add(np.round(np.clip(d['uv'], 0, 1) * 65535).astype(np.uint16), 5123, 'VEC2', normalized=True),
            JOINTS_0=add(d['joint'], 5121, 'VEC4'), WEIGHTS_0=add(w8.astype(np.uint8), 5121, 'VEC4', normalized=True), _KIND=add(d['kind'].astype(F), 5126, 'SCALAR'))
        views[acc[attr['NORMAL']]['bufferView']]['byteStride'] = 8
        lod0 = add(d['index'].reshape(-1), 5125, 'SCALAR', 34963)
        meshes = [dict(name='near', primitives=[dict(attributes=attr, indices=lod0, material=0)])]
        if 'far' in d: meshes.append(dict(name='far', primitives=[dict(attributes=attr, indices=add(d['far'].reshape(-1), 5125, 'SCALAR', 34963), material=0)]))
        images = []
        for im, q in zip(d['images'], (86, 90, 84)):
            f = io.BytesIO(); Image.fromarray(np.round(im * 255).astype(np.uint8)).save(f, 'WEBP', quality=q, method=6); images.append(dict(bufferView=put(f.getvalue()), mimeType='image/webp'))
        world = s.rig.world(); nodes = []; inverse = []
        for b in BONES:
            at, R = world[b]; M = np.eye(4, dtype=F); M[:3, :3] = R; M[:3, 3] = at; inverse.append(np.linalg.inv(M).T)
            z = np.arctan2(R[1, 0], R[0, 0]); nodes.append(dict(name=b, translation=[float(x) for x in at], rotation=[0, 0, float(np.sin(z / 2)), float(np.cos(z / 2))]))
        skin = dict(joints=list(range(len(BONES))), inverseBindMatrices=add(np.array(inverse, F).reshape(-1, 16), 5126, 'MAT4', None))
        first = len(nodes)
        for i, m in enumerate(meshes): nodes.append(dict(name=m['name'], mesh=i, skin=0))
        doc = dict(asset=dict(version='2.0', generator='Beam Duel character tools', copyright='Beam Duel'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, skins=[skin], accessors=acc, bufferViews=views, buffers=[dict(byteLength=0)],
            extensionsUsed=['EXT_texture_webp'], extensionsRequired=['EXT_texture_webp'], images=images, samplers=[dict(magFilter=9729, minFilter=9987)], textures=[dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=i))) for i in range(3)],
            materials=[dict(name=s.name, pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicRoughnessTexture=dict(index=2)), normalTexture=dict(index=1), occlusionTexture=dict(index=2))],
            extras=dict(rig=dict(shoulder=s.rig.shoulder, high=s.rig.high, hip=s.rig.hip, neck=s.rig.neck, arm=s.rig.arm, fore=s.rig.fore, **{k: (list(map(float, v)) if np.ndim(v) else v) for k, v in s.rig.extra.items()})))
        while len(blob) % 4: blob.append(0)
        doc['buffers'][0]['byteLength'] = len(blob); js = json.dumps(doc, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
        with open(out, 'wb') as f: f.write(struct.pack('<4sIIII', b'glTF', 2, 28 + len(js) + len(blob), len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + blob)
        print('  wrote', out, round((28 + len(js) + len(blob)) / 1024), 'KB')
