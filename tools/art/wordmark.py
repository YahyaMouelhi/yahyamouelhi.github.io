"""The 4N7H4R4X wordmark font: Road Rage cut down to the glyphs it uses.

Road Rage is now only the wordmark (header, footer), so the site ships
a subset holding the six glyphs of "4N7H4R4X" instead of the whole ASCII
face. Outlining it into an SVG path was tried first and is larger (the
brush strokes are very detailed); the subset is a few kilobytes.

    python tools/art/wordmark.py
      reads  assets/fonts/road-rage/road-rage.woff2   (the ASCII subset)
      writes assets/fonts/road-rage/road-rage-mark.woff2

Needs fontTools and brotli (pip install fonttools brotli). Road Rage is by
Youssef Habchi, free for personal use: assets/fonts/road-rage/LICENSE.txt.
"""

from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'assets/fonts/road-rage/road-rage.woff2'
OUT = ROOT / 'assets/fonts/road-rage/road-rage-mark.woff2'
TEXT = '4N7H4R4X'


def main():
    font = TTFont(SRC)
    opts = subset.Options()
    opts.flavor = 'woff2'
    opts.layout_features = []      # no ligatures or kerning needed
    opts.name_IDs = ['*']          # keep the licence and copyright names
    opts.notdef_outline = False
    sub = subset.Subsetter(opts)
    sub.populate(text=TEXT)
    sub.subset(font)
    font.flavor = 'woff2'
    font.save(OUT)
    print(f'wrote {OUT.relative_to(ROOT)}: {OUT.stat().st_size / 1024:.1f} KB '
          f'(from {SRC.stat().st_size / 1024:.0f} KB)')


if __name__ == '__main__':
    main()
