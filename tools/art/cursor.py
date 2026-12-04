"""
Sword cursors: a small greatsword, point up-left, drawn at 16x and
downsampled so the 32px (1x) and 64px (2x) images stay crisp.

    python tools/art/cursor.py assets/img/cursor

Four looks: dark / light theme x rest / ready (over something clickable).
The hotspot is the point of the blade: (2, 2) in CSS pixels.
"""

import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

K = 16           # drawing scale
SIZE = 32        # cursor size in CSS pixels
ANGLE = -45      # degrees: point towards the top-left corner

THEMES = {
    "dark": dict(blade="#e8e4d9", edge="#b9b4a8", hilt="#c6a15b", grip="#3a2a1e",
                 fuller="#8b0000", line="#0b0b0c", ready_blade="#f3efe6", ready_fuller="#e06055"),
    "light": dict(blade="#2a2621", edge="#4a4d52", hilt="#6f5218", grip="#1d1a16",
                  fuller="#8b0000", line="#f3efe6", ready_blade="#1d1a16", ready_fuller="#b3120a"),
}


def sword_polys(ready):
    """Polygons in local units: u along the sword from the point (0), v across."""
    L = 40.0
    hw = 2.9
    blade = [(0, 0), (5.5, -hw), (26, -hw + 0.25), (26, hw - 0.25), (5.5, hw)]
    guard = [(25.6, -7.2), (28.0, -7.6), (28.0, 7.6), (25.6, 7.2)]
    grip = [(28, -1.45), (35, -1.25), (35, 1.25), (28, 1.45)]
    pommel = (37.3, 0, 2.6)
    fuller = [(8, -0.55), (23.5, -0.55), (23.5, 0.55), (8, 0.55)]
    return blade, guard, grip, pommel, fuller, L


def to_px(points, ox, oy, ang, length=0.85):
    c, s = math.cos(math.radians(ang)), math.sin(math.radians(ang))
    out = []
    for u, v in points:
        u *= length
        # local u runs "up" the screen from the point; rotate into place
        x, y = v, u
        out.append(((ox + x * c - y * s) * K, (oy + x * s + y * c) * K))
    return out


def draw(theme, ready, px):
    col = THEMES[theme]
    blade, guard, grip, (pu, pv, pr), fuller, L = sword_polys(ready)
    ang = ANGLE + (6 if ready else 0)  # ready: the sword tips forward
    # origin chosen so the point lands on the hotspot (2, 2)
    ox, oy = 2.0, 2.0
    canvas = Image.new("RGBA", (SIZE * K, SIZE * K), (0, 0, 0, 0))

    def shape_layer(fill_lookup):
        layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        d.polygon(to_px(guard, ox, oy, ang), fill=fill_lookup("hilt"))
        d.polygon(to_px(grip, ox, oy, ang), fill=fill_lookup("grip"))
        (cx, cy), = to_px([(pu, pv)], ox, oy, ang)
        d.ellipse([cx - pr * K, cy - pr * K, cx + pr * K, cy + pr * K], fill=fill_lookup("hilt"))
        d.polygon(to_px(blade, ox, oy, ang), fill=fill_lookup("blade"))
        return layer

    # outline: the silhouette, grown by ~1.3px, in the contrasting colour
    sil = shape_layer(lambda _: col["line"])
    alpha = sil.getchannel("A").filter(ImageFilter.MaxFilter(int(1.3 * K) * 2 + 1))
    outline = Image.new("RGBA", canvas.size, col["line"])
    outline.putalpha(alpha)
    canvas.alpha_composite(outline)

    blade_key = "ready_blade" if ready else "blade"
    canvas.alpha_composite(shape_layer(lambda k: col[blade_key] if k == "blade" else col[k]))
    # one bevel edge, a shade darker, gives the blade a ridge
    d = ImageDraw.Draw(canvas)
    b = blade
    half = [(b[0][0], b[0][1]), b[1], b[2], (26, 0), (0, 0)]
    edge = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    ImageDraw.Draw(edge).polygon(to_px(half, ox, oy, ang), fill=col["edge"])
    edge.putalpha(edge.getchannel("A").point(lambda a: a * 0.55))
    canvas.alpha_composite(edge)
    d.polygon(to_px(fuller, ox, oy, ang), fill=col["ready_fuller" if ready else "fuller"])

    return canvas.resize((px, px), Image.LANCZOS)


if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for theme in THEMES:
        for ready in (False, True):
            name = f"sword-{theme}{'-ready' if ready else ''}"
            draw(theme, ready, SIZE).save(out / f"{name}.png", optimize=True)
            draw(theme, ready, SIZE * 2).save(out / f"{name}@2x.png", optimize=True)
            print(name)
