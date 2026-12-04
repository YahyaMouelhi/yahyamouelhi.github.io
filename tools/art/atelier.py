"""The Atelier: the home page's ASCII painting, generated.

Two hands come out of the dark. One holds a long brush and is finishing an
eclipse and a greatsword on a framed panel; the other steadies the panel.
The painter signs it in the corner.

Nothing here is traced from an image. The scene is built from geometry:
hands are chains of tapered capsules on a rounded palm, lit as a height
field (normals, ambient occlusion, a rim light); the panel, eclipse, sword
and brush are shapes with painted-stroke noise. Each 8x16-pixel cell of the
render is then matched against the actual shapes of the ASCII glyphs (not
only their density), so contours come out as / \\ | _ strokes and the result
reads like an engraving rather than a tone ramp.

Two compositions (wide for desktop, tall for phones) and two inks (dark:
light on black; light: ink on parchment), each written as five colour
layers (bone, steel, ash, gilt, crimson) of plain text, plus a per-cell
order map that the page uses to paint the picture in.

    python tools/art/atelier.py                       # writes _includes/ym/atelier.html
    python tools/art/atelier.py --preview OUT_DIR     # also writes PNG previews
    python tools/art/atelier.py --inks dark,light     # also the ink-on-paper plates

Needs numpy and Pillow, and a monospace TrueType font to read glyph shapes
from (Consolas by default on Windows; pass --font PATH elsewhere; DejaVu
Sans Mono or JetBrains Mono work). Deterministic: same seed, same picture.
"""

import argparse
import html
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

CW, CH = 8, 16          # pixels per character cell (cell aspect 1:2)
ROOT = Path(__file__).resolve().parents[2]

# Glyphs the matcher may use: the brief's density palette, plus strokes
# for contours. No braces (Liquid), nothing outside printable ASCII.
GLYPHS = " .,:;irsXA253hMHGScxe#9B&@'`-_~^\"!|/\\()[]<>+=*vcxzo0O%$"

LAYERS = ('ash', 'steel', 'bone', 'gilt', 'crim')
# relative luminance of each layer's colour, per ink: how much a full glyph
# in that colour contributes, so tone is carried by colour and glyph together
LUM = {
    'dark':  {'bone': 1.0, 'steel': 0.56, 'ash': 0.30, 'gilt': 0.66, 'crim': 0.55},
    'light': {'bone': 1.0, 'steel': 0.60, 'ash': 0.33, 'gilt': 0.70, 'crim': 0.70},
}

# materials
VOID, SKIN, PANEL, FRAME, DISK, CORONA, SWORD, WOOD, FERRULE, BRISTLE, PAINT, BEAD, RING = range(13)
WET = {DISK, CORONA, SWORD, BEAD, RING}       # painted during the performance


# ---------------------------------------------------------------- utilities

def box(a, r, axis):
    if r <= 0:
        return a
    pad = [(0, 0)] * a.ndim
    pad[axis] = (r + 1, r)
    p = np.pad(a, pad, mode='edge')
    c = np.cumsum(p, axis=axis, dtype=np.float64)
    n = a.shape[axis]
    hi = np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=axis)
    lo = np.take(c, np.arange(0, n), axis=axis)
    return ((hi - lo) / (2 * r + 1)).astype(np.float32)


def blur(a, r):
    for _ in range(3):
        a = box(box(a, r, 0), r, 1)
    return a


def vnoise(h, w, cell, seed):
    rng = np.random.default_rng(seed)
    gh, gw = h // cell + 3, w // cell + 3
    g = rng.random((gh, gw)).astype(np.float32)
    img = Image.fromarray(g, mode='F').resize((gw * cell, gh * cell), Image.BICUBIC)
    return np.asarray(img, dtype=np.float32)[:h, :w]


def fbm(h, w, cell, octaves, seed, pers=0.55):
    out = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        out += amp * vnoise(h, w, max(2, int(cell / 2 ** o)), seed + 17 * o)
        tot += amp
        amp *= pers
    return out / tot


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def rot(v, phi):
    c, s = math.cos(phi), math.sin(phi)
    return (v[0] * c - v[1] * s, v[0] * s + v[1] * c)


def to_local(X, Y, o, phi, s):
    c, sn = math.cos(phi), math.sin(phi)
    dx, dy = X - o[0], Y - o[1]
    return (c * dx + sn * dy) / s, (-sn * dx + c * dy) / s


def seg(px, py, a, b, ra, rb):
    """Round cone a->b: distance to axis, local radius, parameter."""
    bax, bay = b[0] - a[0], b[1] - a[1]
    t = np.clip(((px - a[0]) * bax + (py - a[1]) * bay) / (bax * bax + bay * bay), 0, 1)
    qx, qy = px - a[0] - bax * t, py - a[1] - bay * t
    return np.sqrt(qx * qx + qy * qy), ra + (rb - ra) * t, t


# -------------------------------------------------------------------- hands

# A right hand seen from the back, fingers along +y, thumb on +x, palm width 1.
# Each finger: knuckle and three joints, radii at each, height offset.
POSES = {
    'brush': {
        'fingers': [
            # index pinches the brush from above
            ([(0.33, 0.96), (0.38, 1.40), (0.36, 1.68), (0.27, 1.88)], [0.115, 0.105, 0.095, 0.082], 0.10),
            # middle runs along, slightly under
            ([(0.11, 0.99), (0.11, 1.50), (0.06, 1.80), (-0.03, 1.99)], [0.118, 0.108, 0.097, 0.084], 0.06),
            # ring and little finger curled into the palm (foreshortened)
            ([(-0.11, 0.98), (-0.15, 1.38), (-0.17, 1.57), (-0.13, 1.69)], [0.112, 0.102, 0.092, 0.080], 0.03),
            ([(-0.31, 0.93), (-0.37, 1.24), (-0.38, 1.40), (-0.33, 1.50)], [0.096, 0.088, 0.080, 0.070], 0.0),
        ],
        'thumb': ([(0.30, 0.22), (0.66, 0.66), (0.66, 1.10), (0.45, 1.42)], [0.17, 0.14, 0.12, 0.10], [0.0, 0.0, -0.04, -0.10]),
        # brush axis: grip point and direction (towards the tip)
        'brush': ((0.30, 1.62), (-0.46, 1.0)),
    },
    'open': {
        'fingers': [
            ([(0.33, 0.96), (0.39, 1.48), (0.42, 1.78), (0.44, 2.00)], [0.115, 0.105, 0.095, 0.082], 0.06),
            ([(0.11, 0.99), (0.12, 1.55), (0.13, 1.89), (0.13, 2.13)], [0.118, 0.108, 0.097, 0.084], 0.06),
            ([(-0.11, 0.98), (-0.16, 1.49), (-0.19, 1.81), (-0.21, 2.02)], [0.112, 0.102, 0.092, 0.080], 0.06),
            ([(-0.31, 0.93), (-0.41, 1.34), (-0.46, 1.58), (-0.49, 1.76)], [0.096, 0.088, 0.080, 0.070], 0.06),
        ],
        'thumb': ([(0.30, 0.22), (0.70, 0.62), (0.93, 0.90), (1.08, 1.13)], [0.17, 0.14, 0.12, 0.10], [0.02, 0.02, 0.02, 0.02]),
        'brush': None,
    },
}


def render_hand(X, Y, origin, phi, scale, side, pose_name, seed):
    """Height field, material, part ids and the along-arm coordinate of one hand."""
    pose = POSES[pose_name]
    lx, ly = to_local(X, Y, origin, phi, scale)
    lx = lx * side                       # side=-1 mirrors into a left hand
    shp = X.shape
    best = np.full(shp, -9.0, np.float32)
    mat = np.zeros(shp, np.int8)
    pid = np.zeros(shp, np.int16)
    crease = np.zeros(shp, np.float32)
    nail = np.zeros(shp, np.float32)
    n_part = [0]

    def put(h, inside, material, extra=None):
        n_part[0] += 1
        take = inside & (h > best)
        best[take] = h[take]
        mat[take] = material
        pid[take] = n_part[0]
        return take

    # body: forearm, palm, metacarpals and the thenar pad merged into one
    # organic mass (polynomial smooth max), so there is no cuff at the wrist
    def smax(x, y, k):
        hh = np.clip(0.5 + 0.5 * (x - y) / k, 0, 1)
        return y + (x - y) * hh + k * hh * (1 - hh)

    NEG = -1.0
    q, r, t = seg(lx, ly, (0.0, 0.15), (0.0, -3.6), 0.36, 0.56)
    body = np.where(q < r, 0.55 * np.sqrt(np.clip(r * r - q * q, 0, None)) - 0.04, NEG)
    ex, ey = lx / 0.47, (ly - 0.50) / 0.56
    e2 = ex * ex + ey * ey
    palm = np.where(e2 < 1, 0.27 * np.sqrt(np.clip(1 - e2, 0, 1)) ** 0.8, NEG)
    body = smax(body, palm, 0.10)
    for k in pose['fingers']:
        kx, ky = k[0][0]
        q2, r2, t2 = seg(lx, ly, (kx * 0.55, 0.22), (kx, ky - 0.02), 0.10, k[1][0] * 0.95)
        mc = np.where(q2 < r2, np.sqrt(np.clip(r2 * r2 - q2 * q2, 0, None)) + 0.10, NEG)
        body = smax(body, mc, 0.07)
    tp = pose['thumb'][0]
    q2, r2, t2 = seg(lx, ly, (tp[0][0] - 0.05, tp[0][1] - 0.05), tp[1], 0.20, 0.15)
    thenar = np.where(q2 < r2, np.sqrt(np.clip(r2 * r2 - q2 * q2, 0, None)) + 0.05, NEG)
    body = smax(body, thenar, 0.09)
    put(body, body > -0.5, SKIN)

    # thumb
    pts, rad, zs = pose['thumb']
    for i in range(1, 3):
        q, r, t = seg(lx, ly, pts[i], pts[i + 1], rad[i], rad[i + 1])
        z = zs[i] + (zs[i + 1] - zs[i]) * t
        h = np.sqrt(np.clip(r * r - q * q, 0, None)) + z + 0.08
        took = put(h, q < r, SKIN)
        if i > 0:
            crease[took] = np.maximum(crease[took], np.exp(-((t[took] * np.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])) / 0.03) ** 2))
        if i == 2:
            nail[took] = (smoothstep(0.45, 0.6, t[took]) * (q[took] < 0.62 * r[took]))

    # fingers, from the little finger up so the index lies on top
    for fi, (pts, rad, z0) in reversed(list(enumerate(pose['fingers']))):
        for i in range(3):
            q, r, t = seg(lx, ly, pts[i], pts[i + 1], rad[i], rad[i + 1])
            h = np.sqrt(np.clip(r * r - q * q, 0, None)) + z0 + 0.05 - 0.02 * i
            took = put(h, q < r, SKIN)
            L = math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])
            if i > 0:
                crease[took] = np.maximum(crease[took], np.exp(-((t[took] * L) / 0.028) ** 2) * (q[took] < 0.8 * r[took]))
            if i == 2:
                nail[took] = smoothstep(0.42, 0.58, t[took]) * (q[took] < 0.6 * r[took])

    # brush, under the fingers and over the thumb tip
    if pose['brush']:
        g, u = pose['brush']
        n = math.hypot(*u)
        u = (u[0] / n, u[1] / n)
        P = lambda s: (g[0] + u[0] * s, g[1] + u[1] * s)
        for (s0, s1, r0, r1, z, m) in [
            (-1.70, 0.42, 0.040, 0.052, 0.02, WOOD),
            (0.42, 0.68, 0.056, 0.060, 0.03, FERRULE),
            (0.68, 0.88, 0.062, 0.050, 0.03, BRISTLE),
            (0.88, 1.12, 0.050, 0.008, 0.03, PAINT),
        ]:
            q, r, t = seg(lx, ly, P(s0), P(s1), r0, r1)
            h = np.sqrt(np.clip(r * r - q * q, 0, None)) + z
            put(h, q < r, m)
        tip = P(1.12)
    else:
        tip = None

    inside = best > -9
    return best * scale, mat, pid, crease, nail, inside, ly, tip


# -------------------------------------------------------------------- scene

LAYOUTS = {
    # cols, rows; panel centre, height, width ratio, tilt; hands
    'wide': dict(cols=220, rows=86, panel=(0.53, 0.52, 0.90, 0.60, -3.0),
                 bead=22.0, brush_scale=0.215, brush_dir=-62.0,
                 guide=dict(scale=0.200, finger_dir=-47.0, touch_v=0.10, inset=0.035)),
    'tall': dict(cols=120, rows=100, panel=(0.47, 0.57, 0.56, 0.64, -2.5),
                 bead=30.0, brush_scale=0.27, brush_dir=-40.0,
                 guide=dict(scale=0.25, finger_dir=-50.0, touch_v=0.26, inset=0.04)),
}


def build(layout, seed=7):
    L = LAYOUTS[layout]
    W, H = L['cols'] * CW, L['rows'] * CH
    Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
    S = float(min(W, H))
    shp = (H, W)

    dark = np.zeros(shp, np.float32)      # brightness on black
    ink = np.zeros(shp, np.float32)       # ink on parchment
    mat = np.zeros(shp, np.int8)
    order = np.full(shp, -1.0, np.float32)

    # --- panel ---------------------------------------------------------------
    pcx, pcy, ph_r, pw_r, tilt = L['panel']
    PC = (pcx * W, pcy * H)
    ph = ph_r * H
    pw = pw_r * ph
    th = math.radians(tilt)
    u, v = to_local(X, Y, PC, th, 1.0)
    inp = (np.abs(u) < pw / 2) & (np.abs(v) < ph / 2)
    edge = np.minimum(pw / 2 - np.abs(u), ph / 2 - np.abs(v))
    weave = fbm(H, W, 6, 2, seed + 1) * 0.6 + 0.4 * (np.sin(u * 0.9) * np.sin(v * 0.45) > 0.6)
    grain = fbm(H, W, 90, 4, seed + 2)
    surf_dark = (0.06 * weave * grain ** 2) * smoothstep(0, 40, edge)
    surf_ink = 0.05 * weave * grain ** 2
    dark[inp] = surf_dark[inp]
    ink[inp] = surf_ink[inp]
    mat[inp] = PANEL
    # perimeter parameter for drawing order of the frame
    ang_p = (np.arctan2(v, u) + math.pi) / (2 * math.pi)
    order[inp] = 0.33 + 0.04 * grain[inp]

    frame = inp & (((edge > 3) & (edge < 9)) | ((edge > 22) & (edge < 26)))
    corner = inp & (np.abs(np.abs(u) - (pw / 2 - 14)) < 7) & (np.abs(np.abs(v) - (ph / 2 - 14)) < 7)
    fr = frame | corner
    dark[fr] = 0.62
    ink[fr] = 0.66
    mat[fr] = FRAME
    order[fr] = 0.27 + 0.08 * ang_p[fr]

    # --- the painting on the panel -------------------------------------------
    E = (0.0, -0.12 * ph)
    R = 0.31 * pw
    ex, ey = u - E[0], v - E[1]
    rr = np.sqrt(ex * ex + ey * ey)
    th_e = np.arctan2(ey, ex)
    inner = inp & (edge > 26)
    bead_a = math.radians(L['bead'])
    start_a = bead_a + math.pi
    sweep = np.mod(th_e - start_a, 2 * math.pi) / (2 * math.pi)       # 0..1, ends at the bead
    t_ring = 0.62 + 0.25 * sweep

    # corona: radial streaks
    streak = fbm(H, W, 3, 1, seed + 5)
    rays = vnoise(1, 2048, 18, seed + 6)[0]
    rays = rays[((th_e + math.pi) / (2 * math.pi) * 2047).astype(int)]
    rays2 = vnoise(1, 2048, 5, seed + 9)[0][((th_e + math.pi) / (2 * math.pi) * 2047).astype(int)]
    falloff = np.exp(-(rr - R) / (0.30 * R)) * (rr > R)
    spokes = smoothstep(0.45, 0.78, rays) * (0.6 + 0.4 * smoothstep(0.3, 0.8, rays2))
    falloff = np.where(rr > R, np.exp(-np.maximum(rr - R, 0) / (0.30 * R)), 0)
    glow = np.where(rr > R, np.exp(-np.maximum(rr - R, 0) / (0.07 * R)), 0)
    corona = np.clip(falloff * spokes * (1.0 + 0.35 * streak) + 0.9 * glow, 0, 1)
    cmask = inner & (corona > 0.05)
    dark[cmask] = np.maximum(dark[cmask], 0.95 * corona[cmask])
    ink[cmask] = np.maximum(ink[cmask], 0.80 * corona[cmask])
    mat[cmask] = CORONA
    order[cmask] = np.minimum(t_ring[cmask] + 0.05 * (rr[cmask] - R) / R, 0.91)

    disk = inner & (rr <= R)
    dark[disk] = 0.0
    ink[disk] = 0.30 + 0.22 * (np.mod(v[disk] + 0.6 * u[disk], 22) < 9) + 0.08 * streak[disk]   # hatched, not solid
    mat[disk] = DISK
    order[disk] = t_ring[disk] + 0.015
    ring = inner & (rr > R - 2) & (rr < R + 0.045 * R + 9)
    dark[ring] = 0.97
    ink[ring] = 0.95
    mat[ring] = RING
    order[ring] = t_ring[ring]

    # sword, in front of the eclipse
    yT, yB = -0.44 * ph, 0.41 * ph
    bw = 0.072 * pw                                         # blade half width
    sx = u
    blade = inner & (v > -0.225 * ph) & (v < 0.35 * ph) & (np.abs(sx) < bw)
    tipz = inner & (v >= 0.35 * ph) & (v < yB) & (np.abs(sx) < bw * (yB - v) / (yB - 0.35 * ph))
    bl = blade | tipz
    nx = sx / bw
    steel = np.where(nx < -0.55, 0.86, np.where(nx < 0.0, 0.62, np.where(nx < 0.55, 0.44, 0.26)))
    fuller = (np.abs(nx) < 0.12) & (v > -0.2 * ph) & (v < 0.16 * ph)
    steel = np.where(fuller, 0.12, steel)
    edge_l = (np.abs(nx + 0.98) < 0.06)
    steel = np.where(edge_l, 0.98, steel) * (0.85 + 0.3 * streak)
    dark[bl] = steel[bl]
    ink[bl] = np.clip(0.14 + 0.78 * (1 - steel[bl]), 0, 1)
    out_bl = bl & ((np.abs(np.abs(nx) - 0.97) < 0.07) | (fuller & (np.abs(np.abs(nx) - 0.12) < 0.06)))
    ink[out_bl] = 0.95
    mat[bl] = SWORD

    guard = inner & (np.abs(v + 0.238 * ph) < 0.016 * ph + 2 * (np.abs(sx) > 0.18 * pw) * (np.abs(sx) - 0.18 * pw) / (0.07 * pw)) & (np.abs(sx) < 0.25 * pw)
    gshade = np.where(v < -0.238 * ph, 0.82, 0.42)
    grip = inner & (v > -0.385 * ph) & (v < -0.254 * ph) & (np.abs(sx) < 0.026 * pw)
    wrap = (np.mod(v * 0.35 + sx * 0.6, 5.0) < 2.2)
    pc = (0.0, -0.415 * ph)
    pr = np.sqrt((sx - pc[0]) ** 2 + (v - pc[1]) ** 2)
    pommel = inner & (np.abs(pr - 0.042 * pw) < 0.015 * pw + 1.5)
    for m_, val in ((guard, gshade), (grip, np.where(wrap, 0.66, 0.30)), (pommel, np.where(sx < 0, 0.85, 0.45))):
        dark[m_] = (val * (0.85 + 0.3 * streak))[m_] if np.ndim(val) else val
        ink[m_] = np.clip(0.2 + 0.75 * (1 - dark[m_]), 0, 1)
        mat[m_] = SWORD
    hilt = guard | grip | pommel
    sw = bl | hilt
    order[sw] = 0.40 + 0.20 * np.clip((v[sw] - yT) / (yB - yT), 0, 1) + 0.01 * streak[sw]

    bead = inner & (np.hypot(ex - R * math.cos(bead_a), ey - R * math.sin(bead_a)) < 0.075 * R)
    dark[bead] = 0.9
    ink[bead] = 0.9
    mat[bead] = BEAD
    order[bead] = 0.90

    # --- hands ---------------------------------------------------------------
    lightv = np.array([-0.52, -0.62, 0.59], np.float32)
    lightv /= np.linalg.norm(lightv)
    halfv = lightv + np.array([0, 0, 1], np.float32)
    halfv /= np.linalg.norm(halfv)

    def shade_hand(hf, hm, hpid, crease, nail, inside, ly, scale, t0, t1, seed_):
        gy, gx = np.gradient(blur(hf, 1))
        n = np.stack([-gx, -gy, np.ones_like(gx)], -1)
        n /= np.linalg.norm(n, axis=-1, keepdims=True)
        diff = np.clip(n @ lightv, 0, 1)
        spec = np.clip(n @ halfv, 0, 1) ** 28
        rim = (1 - n[..., 2]) ** 1.5 * np.clip(n[..., 0] * 0.85 + n[..., 1] * 0.2, 0, 1)
        ao = np.clip(1 - (blur(np.where(inside, hf, hf.min()), 7) - hf) / (0.06 * scale), 0.25, 1)
        skin = 0.95 + 0.10 * fbm(H, W, 9, 2, seed_)
        fade = smoothstep(-1.15, 0.2, ly) ** 1.5
        b = (0.03 + 0.82 * diff ** 1.15 + 0.45 * spec) * ao * skin
        b = b * (1 - 0.55 * crease) + 0.18 * nail
        b = b + 0.30 * rim
        # contours: silhouette and where one part passes over another
        sil = inside & ~(np.roll(inside, 1, 0) & np.roll(inside, -1, 0) & np.roll(inside, 1, 1) & np.roll(inside, -1, 1))
        step = np.zeros_like(hf)
        for ax in (0, 1):
            for sh in (1, -1):
                o = (np.roll(hpid, sh, ax) != hpid) & (np.roll(hf, sh, ax) < hf - 0.018 * scale)
                step = np.maximum(step, o.astype(np.float32))
        cont = np.maximum(sil.astype(np.float32), step)
        cont = np.maximum(cont, blur(cont, 1) * 1.6).clip(0, 1)
        b = np.clip(b, 0, 1) ** 1.45
        cut = np.maximum(step, blur(step, 1) * 1.4).clip(0, 1)      # engraved gap where a finger passes over
        b = b * (1 - 0.92 * cut)
        d_ = np.clip(np.maximum(b, 0.30 * sil * (1 - cut)) * fade, 0, 1)
        i_ = np.clip((0.70 * (1 - np.clip(b, 0, 1)) ** 1.25 + 0.20 * crease) * fade, 0, 1)
        i_ = np.maximum(i_, 0.92 * cont * fade)
        orde = t0 + (t1 - t0) * np.clip((ly + 2.7) / 4.8, 0, 1)
        return d_, i_, orde

    S_b = L['brush_scale'] * S
    # painting hand: brush tip lands on the bead
    tip_panel = (E[0] + R * math.cos(bead_a), E[1] + R * math.sin(bead_a))
    tip_w = rot(tip_panel, th)
    tip_w = (PC[0] + tip_w[0], PC[1] + tip_w[1])
    g, ud = POSES['brush']['brush']
    want = math.radians(90 - L['brush_dir'])               # brush pointing down-left
    phi = math.atan2(math.sin(want), math.cos(want)) - math.atan2(ud[1], ud[0])
    n = math.hypot(*ud)
    tip_l = (g[0] + ud[0] / n * 1.12, g[1] + ud[1] / n * 1.12)
    off = rot(tip_l, phi)
    o_b = (tip_w[0] - off[0] * S_b, tip_w[1] - off[1] * S_b)
    hb = render_hand(X, Y, o_b, phi, S_b, 1, 'brush', seed + 11)

    # guiding hand: middle fingertip on the panel's left edge
    G = L['guide']
    S_g = G['scale'] * S
    fd = math.radians(G['finger_dir'])
    phi_g = math.atan2(math.sin(fd), math.cos(fd)) - math.pi / 2
    touch_panel = (-pw / 2 + G['inset'] * pw, G['touch_v'] * ph)
    tw = rot(touch_panel, th)
    tw = (PC[0] + tw[0], PC[1] + tw[1])
    mid_tip = (-POSES['open']['fingers'][1][0][3][0], POSES['open']['fingers'][1][0][3][1])
    off = rot(mid_tip, phi_g)
    o_g = (tw[0] - off[0] * S_g, tw[1] - off[1] * S_g)
    hg = render_hand(X, Y, o_g, phi_g, S_g, -1, 'open', seed + 21)

    # the hands cast a shadow on the panel (light from the upper left)
    occ = (hb[5] | hg[5]).astype(np.float32)
    sh = blur(np.roll(np.roll(occ, 14, 0), 10, 1), 6)
    sh = np.clip(np.maximum(sh * 1.6, blur(occ, 3) * 1.2), 0, 1)
    dark *= (1 - 0.9 * sh)
    for (hf, hm, hpid, crease, nail, inside, ly, _), sc, t0, t1, sd in (
            (hg, S_g, 0.02, 0.24, seed + 31), (hb, S_b, 0.05, 0.29, seed + 41)):
        d_, i_, o_ = shade_hand(hf, hm, hpid, crease, nail, inside, ly, sc, t0, t1, sd)
        dark[inside] = d_[inside]
        ink[inside] = i_[inside]
        mat[inside] = np.where(hm[inside] == SKIN, SKIN, hm[inside])
        order[inside] = o_[inside]
        for m_, gl in ((FERRULE, 1), (PAINT, 1)):
            sel = inside & (hm == m_)
            mat[sel] = m_

    # the brush's wet tip is the last thing to be touched
    wet_tip = mat == PAINT
    order[wet_tip] = 0.88

    return dict(W=W, H=H, cols=L['cols'], rows=L['rows'], dark=dark, ink=ink, mat=mat,
                order=order, panel=(PC, pw, ph, th))


# ---------------------------------------------------------------- to glyphs

def glyph_bank(font_path):
    big = 96
    font = ImageFont.truetype(font_path, big)
    adv = font.getlength('M')
    asc, desc = font.getmetrics()
    cell_w, cell_h = int(round(adv)), int(round(adv * 2))
    bank = []
    for ch in GLYPHS:
        im = Image.new('L', (cell_w, cell_h), 0)
        d = ImageDraw.Draw(im)
        y = (cell_h - (asc + desc)) / 2
        d.text((0, y), ch, fill=255, font=font)
        g = np.asarray(im.resize((CW, CH), Image.BOX), np.float32) / 255
        bank.append(g)
    return np.stack(bank)


def to_cells(img, rows, cols):
    return img.reshape(rows, CH, cols, CW).transpose(0, 2, 1, 3).reshape(rows * cols, CH * CW)


RAMP = " .-:;=+cxo#%&@"     # evenly spaced, visually monotonic; re-sorted by measured ink


def ramp_bank(bank):
    """The density ramp, ordered by each glyph's measured coverage."""
    idx = [GLYPHS.index(c) for c in RAMP]
    cov = bank[idx].mean(axis=(1, 2))
    order = np.argsort(cov, kind='stable')
    chars = [RAMP[i] for i in order]
    cov = cov[order] / cov.max()
    return chars, cov


def match(tone, mat, rows, cols, bank, lum, ink_mode):
    """Per cell: a colour layer, then a stroke where there is a real edge,
    otherwise the ramp glyph whose measured ink matches the tone."""
    P = to_cells(tone, rows, cols)
    M = to_cells(mat.astype(np.int16), rows, cols)
    mean = P.mean(1)
    peak = np.percentile(P, 85, axis=1)
    counts = np.stack([((M == k) * (P + 0.02)).sum(1) for k in range(13)], 1)
    dom = counts.argmax(1)

    # edges: difference of Gaussians, orientation from the structure tensor
    g1, g3 = blur(tone, 1), blur(tone, 4)
    dog = g1 - g3
    gy, gx = np.gradient(g1)
    edge_px = (dog > 0.06).astype(np.float32)
    frac = to_cells(edge_px, rows, cols).mean(1)
    jxx = to_cells(gx * gx, rows, cols).sum(1)
    jyy = to_cells(gy * gy, rows, cols).sum(1)
    jxy = to_cells(gx * gy, rows, cols).sum(1)
    coh = np.sqrt((jxx - jyy) ** 2 + 4 * jxy ** 2) / (jxx + jyy + 1e-6)
    ang_g = 0.5 * np.degrees(np.arctan2(2 * jxy, jxx - jyy))      # gradient direction
    ang_l = np.mod(ang_g + 90, 180)                                 # the edge itself
    # where in the cell the edge sits (for _ vs -)
    ey = to_cells(edge_px * (np.mgrid[0:tone.shape[0], 0:tone.shape[1]][0] % CH), rows, cols).sum(1) / (frac * CH * CW + 1e-6)

    rchars, rcov = ramp_bank(bank)
    out = np.empty(len(P), dtype='<U1')
    layer = np.empty(len(P), dtype=object)
    for i in range(len(P)):
        m, d = mean[i], dom[i]
        if d in (FRAME, FERRULE):
            ly = 'gilt' if m > 0.12 else 'ash'
        elif d in (BEAD, PAINT):
            ly = 'crim'
        elif d == PANEL:
            ly = 'ash'
        elif d == RING:
            m = max(m, peak[i])           # a thin bright line: judge it by its peak
            ly = 'bone' if m > 0.3 else 'steel'
        else:
            ly = 'bone' if m > 0.40 else ('steel' if m > 0.16 else 'ash')
        v = min(1.0, m / lum[ly])
        is_edge = frac[i] > 0.30 and coh[i] > 0.70 and peak[i] > 0.14 and m < 0.42 and d not in (PANEL, RING)
        if is_edge:
            a = ang_l[i]
            if a < 25 or a >= 155:
                ch = '_' if ey[i] > CH * 0.62 else '-'
            elif a < 70:
                ch = chr(92)
            elif a < 110:
                ch = '|'
            else:
                ch = '/'
            if ly == 'ash' and peak[i] > 0.3:
                ly = 'steel'
        else:
            v = v ** 1.15
            k = int(np.searchsorted(rcov, v * 0.98))
            k = min(k, len(rchars) - 1)
            if v < 0.05:
                k = 0
            ch = rchars[k]
        out[i] = ch
        layer[i] = ly if ch != ' ' else 'ash'
    return out.reshape(rows, cols), layer.reshape(rows, cols)


def signature(chars, layer, scene, text='4n7h4r4x'):
    """The painter signs the panel, bottom right, inside the frame."""
    PC, pw, ph, th = scene['panel']
    p = rot((pw / 2 - 30 - len(text) * CW, ph / 2 - 40), th)
    c0 = int(round((PC[0] + p[0]) / CW))
    r0 = int(round((PC[1] + p[1]) / CH))
    for i, ch in enumerate(text):
        chars[r0, c0 + i] = ch
        layer[r0, c0 + i] = 'gilt'
    return r0, c0, len(text)


# ------------------------------------------------------------------- output

B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'


def order_string(order, rows, cols, sig):
    o = order.reshape(rows, CH, cols, CW).max(axis=(1, 3))
    q = np.clip(np.round(o * 63), 0, 63).astype(int)
    r0, c0, n = sig
    q[r0, c0:c0 + n] = 62
    return ''.join(B64[x] for x in q.ravel())


def layers_text(chars, layer):
    out = {}
    for name in LAYERS:
        rows = []
        for r in range(chars.shape[0]):
            line = ''.join(c if layer[r, i] == name else ' ' for i, c in enumerate(chars[r]))
            rows.append(line.rstrip())
        while rows and not rows[-1]:
            rows.pop()
        out[name] = '\n'.join(rows)
    return out


def preview(chars, layer, path, mode):
    font = ImageFont.truetype(FONT_PATH, 15)
    pal = {'dark': {'bg': (10, 10, 11), 'bone': (232, 228, 217), 'steel': (142, 146, 152),
                    'ash': (82, 80, 77), 'gilt': (184, 148, 90), 'crim': (176, 38, 44)},
           'light': {'bg': (234, 226, 207), 'bone': (29, 26, 22), 'steel': (93, 87, 77),
                     'ash': (163, 154, 136), 'gilt': (138, 106, 44), 'crim': (139, 26, 26)}}[mode]
    rows, cols = chars.shape
    cw, ch = 9, 18
    im = Image.new('RGB', (cols * cw, rows * ch), pal['bg'])
    d = ImageDraw.Draw(im)
    for r in range(rows):
        for c in range(cols):
            if chars[r, c] != ' ':
                d.text((c * cw, r * ch), chars[r, c], fill=pal[layer[r, c]], font=font)
    im.save(path)


DESCRIPTION = ('An ASCII painting: two hands come out of the dark. One holds a long brush '
               'and finishes an eclipse pierced by a greatsword on a framed panel; '
               'the other steadies the panel. The panel is signed 4n7h4r4x.')


def main():
    global FONT_PATH
    ap = argparse.ArgumentParser()
    ap.add_argument('--font', default='C:/Windows/Fonts/consola.ttf')
    ap.add_argument('--preview')
    ap.add_argument('--out', default=str(ROOT / '_includes/ym/atelier.html'))
    ap.add_argument('--inks', default='dark',
                    help='comma-separated: dark (light on black, what the site shows in '
                         'both themes), light (ink on paper)')
    a = ap.parse_args()
    inks = [m for m in ('dark', 'light') if m in a.inks.split(',')] or ['dark']
    FONT_PATH = a.font
    bank = glyph_bank(a.font)

    parts = []
    stats = {}
    for layout in ('wide', 'tall'):
        sc = build(layout)
        rows, cols = sc['rows'], sc['cols']
        sig = None
        plates = {}
        for mode, tone in (('dark', sc['dark']), ('light', sc['ink'])):
            if mode not in inks and not (mode == 'dark' and a.preview):
                continue
            chars, layer = match(tone, sc['mat'], rows, cols, bank, LUM[mode], mode == 'light')
            sig = signature(chars, layer, sc)
            plates[mode] = layers_text(chars, layer)
            if mode == 'dark':
                stats[layout] = dict(cols=cols, rows=rows, glyphs=int((chars != ' ').sum()))
            if a.preview:
                Path(a.preview).mkdir(parents=True, exist_ok=True)
                preview(chars, layer, Path(a.preview) / f'atelier-{layout}-{mode}.png', mode)
        order = order_string(sc['order'], rows, cols, sig)
        # cells that are painted (and so first appear as wet ink): from the
        # earliest painted bucket on
        wet_from = int(round(0.40 * 63))
        for mode in inks:
            pres = ''.join(
                f'<pre class="atelier__layer atelier__layer--{name}">{html.escape(plates[mode][name], quote=False)}</pre>'
                for name in LAYERS)
            parts.append(
                f'<div class="atelier__plate atelier__plate--{layout} atelier__plate--{mode}" '
                f'style="--cols: {cols}; --rows: {rows}" data-cols="{cols}" data-rows="{rows}" '
                f'data-wet="{wet_from}" data-layout="{layout}">{pres}</div>')
        parts.append(f'<script type="text/plain" class="atelier__order" data-layout="{layout}">{order}</script>')
        print(f'{layout}: {cols}x{rows}', file=sys.stderr)

    body = '\n'.join(parts)
    head = ('{%- comment -%}\n  Generated by tools/art/atelier.py. Do not edit by hand: change the\n'
            '  scene in the script and run it again.\n{%- endcomment -%}\n')
    Path(a.out).write_text(head + '{% raw %}' + body + '{% endraw %}\n', encoding='utf-8', newline='\n')
    print(f'wrote {a.out} ({len(body) // 1024} KB)', file=sys.stderr)
    data = ROOT / '_data/atelier.yml'
    lines = ['# Written by tools/art/atelier.py: the size of each composition, for the',
             '# caption under the painting. Do not edit by hand.',
             f'description: "{DESCRIPTION}"']
    for k, v in stats.items():
        lines.append(f'{k}:')
        lines += [f'  {kk}: {vv}' for kk, vv in v.items()]
    data.write_text(chr(10).join(lines) + chr(10), encoding='utf-8', newline=chr(10))


FONT_PATH = None

if __name__ == '__main__':
    main()
