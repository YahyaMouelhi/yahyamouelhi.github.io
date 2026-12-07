"""The dithered portrait: the site's avatar as a 1-bit print.

The About picture (assets/images/about-portrait.webp, .jpg or .png; if there
is none, the avatar) is turned into Atkinson-dithered dots: each pixel is
either ink or nothing. The PNG holds only an alpha channel's worth of
information (white dots on transparency), so the page uses it as a CSS
mask and paints the dots in whatever colour the plate needs. Shown at
2x with crisp pixels, the dots stay visible as dots.

    python tools/art/portrait.py
      writes assets/img/portrait-dots.png

Needs numpy and Pillow. Deterministic.
"""

from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[2]
SOURCES = [ROOT / 'assets/images/about-portrait.webp',
           ROOT / 'assets/images/about-portrait.jpg',
           ROOT / 'assets/images/about-portrait.png',
           ROOT.parent / 'inspirations/pfp.jpg',
           ROOT / 'assets/images/avatar-4n7h4r4x.webp']
OUT = ROOT / 'assets/img/portrait-dots.png'
SIZE = 176            # dots across; shown at 2x


def atkinson(a):
    """Atkinson error diffusion on a 0..1 array; returns booleans (dot)."""
    a = a.copy()
    h, w = a.shape
    out = np.zeros_like(a, dtype=bool)
    for y in range(h):
        for x in range(w):
            old = a[y, x]
            new = 1.0 if old >= 0.5 else 0.0
            out[y, x] = new > 0
            err = (old - new) / 8.0
            for dx, dy in ((1, 0), (2, 0), (-1, 1), (0, 1), (1, 1), (0, 2)):
                xx, yy = x + dx, y + dy
                if 0 <= xx < w and yy < h:
                    a[yy, xx] += err
    return out


def main():
    src = next(p for p in SOURCES if p.exists())
    im = Image.open(src).convert('L')
    side = min(im.size)
    im = im.crop(((im.width - side) // 2, (im.height - side) // 2,
                  (im.width + side) // 2, (im.height + side) // 2))
    im = im.resize((SIZE, SIZE), Image.LANCZOS)
    im = ImageOps.autocontrast(im, cutoff=1)
    # half equalised: opens the photograph's flat shadows without
    # flattening the drawn half
    im = Image.blend(im, ImageOps.equalize(im), 0.5)
    im = im.filter(ImageFilter.UnsharpMask(radius=1.2, percent=90, threshold=2))
    a = np.asarray(im, np.float32) / 255.0
    a = a ** 1.1                        # a little more weight in the darks
    dots = atkinson(a)
    alpha = (dots * 255).astype(np.uint8)
    rgba = np.dstack([np.full_like(alpha, 255)] * 3 + [alpha])
    Image.fromarray(rgba, 'RGBA').save(OUT, optimize=True)
    print(f'{src.name} -> {OUT.relative_to(ROOT)}: {SIZE}px, {dots.mean():.0%} dots, '
          f'{OUT.stat().st_size / 1024:.1f} KB')


if __name__ == '__main__':
    main()
