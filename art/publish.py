"""The paintings in the sizes the site uses."""
import glob, os
from PIL import Image
R = os.path.dirname(os.path.abspath(__file__)); O = os.path.join(R, "../docs/media/art")
def fit(im, w, h):
    s = max(w / im.width, h / im.height); im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x, y = (im.width - w) // 2, (im.height - h) // 2; return im.crop((x, y, x + w, y + h))
for f in sorted(glob.glob(os.path.join(R, "out/*.png"))):
    n, im = os.path.basename(f)[:-4], Image.open(f).convert("RGB")
    if n == "hero-wide":
        fit(im, 1280, 720).save(f"{O}/hero.webp", quality=48); fit(im, 720, 720).save(f"{O}/hero-sm.webp", quality=42)
    elif n.endswith("-wide"): fit(im, 1600, 900).save(f"{O}/{n}.webp", quality=70)
    else: fit(im, 360, 240).save(f"{O}/{n}.webp", quality=78)
