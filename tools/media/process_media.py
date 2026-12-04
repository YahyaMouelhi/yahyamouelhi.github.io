"""Convert the supplied inspiration art into web-ready, grayscale WebP plates.

Run with:  python tools/media/process_media.py ../source-art assets/img/plates
(needs Pillow). The loop videos are made with ffmpeg: see docs/GUIDE.md.
The colour treatment (duotone tint, blend, opacity, masks) is applied in CSS,
so the files only carry luminance — smaller and theme-agnostic.
"""
import sys
from pathlib import Path
from PIL import Image, ImageOps, ImageEnhance, ImageFilter

SRC = Path(sys.argv[1])
OUT = Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)

# name -> (source file, widths, optional crop box as fractions l,t,r,b)
PLATES = {
    "writeups":  ("c10acb1130e8978e1eeac74c8ae2e427.jpg", (960, 560), None),
    "pentest":   ("da4409470f9c8b383acfa0a826c60a24.jpg", (960, 560), None),
    "projects":  ("252fc425bd40f75dbffc9dc73d42f0ae.jpg", (735, 480), None),
    "resources": ("132f21d3bb0988beb33d9d907646d3a5.jpg", (960, 560), None),
    "medium":    ("62ba27ba67c684b6f278107dafdba092.jpg", (735, 480), None),
    "spine":     ("51eb710b4cc6f47e5e17733958c0f5c7.jpg", (520,), None),
    # added with the home page's Plates gallery
    "beast":     ("43c16fa50049c753a61c6b55dc7d0f5d.jpg", (736, 480), None),
    "ascent":    ("cf6ea2aa79b3628006341a0e9237d509.jpg", (900, 520), None),
}

def treat(im: Image.Image) -> Image.Image:
    im = ImageOps.grayscale(im)
    im = ImageOps.autocontrast(im, cutoff=1)
    im = ImageEnhance.Contrast(im).enhance(1.08)
    return im.filter(ImageFilter.GaussianBlur(0.5))

for name, (fname, widths, crop) in PLATES.items():
    im = Image.open(SRC / fname)
    if crop:
        w, h = im.size
        l, t, r, b = crop
        im = im.crop((int(l * w), int(t * h), int(r * w), int(b * h)))
    im = treat(im)
    for i, width in enumerate(widths):
        width = min(width, im.width)
        height = round(im.height * width / im.width)
        resized = im.resize((width, height), Image.LANCZOS)
        suffix = "" if i == 0 else f"-{width}"
        path = OUT / f"plate-{name}{suffix}.webp"
        resized.save(path, "WEBP", quality=44, method=6)
        print(f"{path.name:32s} {width}x{height}  {path.stat().st_size // 1024} KB")
