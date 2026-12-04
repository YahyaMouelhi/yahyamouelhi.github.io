"""Paper grain tiles for the page background.

The grain used to be an inline SVG feTurbulence filter on a fixed,
mix-blend-mode layer. Browsers re-composite such a layer every frame, and
measured on the home page it doubled frame times. These are the same noise
baked into two small tiles, already coloured for each theme, so the layer
can use plain alpha blending:

  assets/img/grain-dark.png   pale specks (what `screen` used to give)
  assets/img/grain-light.png  brown specks (what `multiply` used to give)

    python tools/art/grain.py
"""

from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
S = 192


def tile_noise(seed):
    """Fractal value noise that wraps, so the tile repeats without seams."""
    rng = np.random.default_rng(seed)
    out = np.zeros((S, S), np.float32)
    amp, tot = 1.0, 0.0
    for cells in (96, 48, 24):                 # fine grain, like baseFrequency .85
        g = rng.random((cells, cells)).astype(np.float32)
        g = np.tile(g, (3, 3))
        big = Image.fromarray(g, 'F').resize((S * 3, S * 3), Image.BICUBIC)
        out += amp * np.asarray(big, np.float32)[S:2 * S, S:2 * S]
        tot += amp
        amp *= 0.5
    return out / tot


def main():
    n = tile_noise(11)
    n = (n - n.mean()) / (n.std() + 1e-6)
    alpha = np.clip(0.5 + 0.45 * n, 0, 1) ** 1.6       # specks, mostly faint
    for name, rgb in (('dark', (214, 204, 184)), ('light', (110, 92, 66))):
        a = (alpha * 255).astype(np.uint8)
        img = np.dstack([np.full_like(a, c) for c in rgb] + [a])
        Image.fromarray(img, 'RGBA').save(ROOT / f'assets/img/grain-{name}.png', optimize=True)
        print(name, (ROOT / f'assets/img/grain-{name}.png').stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
