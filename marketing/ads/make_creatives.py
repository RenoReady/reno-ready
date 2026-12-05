"""
Builds the Facebook / Instagram ad images for the first homeowner campaign.

    python3 marketing/ads/make_creatives.py

Writes to marketing/ads/creatives/:
  proof-4x5.jpg        feed (1080x1350): before -> Reno Ready preview -> finished job
  before-after-1x1.jpg feed (1080x1080): before -> Reno Ready preview
  story-9x16.jpg       Stories / Reels (1080x1920): before over preview

The photos are a real bathroom: Braiden's sample before, its Reno Ready preview
(rug changed to a plain mat), and the finished renovation.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "marketing/ads/creatives"
BEFORE = ROOT / "marketing/showreel/assets/before.jpg"
PREVIEW = ROOT / "marketing/showreel/assets/preview-teal.jpg"
FINAL = ROOT / "public/final-build-sample.jpg"

CHARCOAL, TERRACOTTA, SAND, WHITE = (44, 62, 80), (210, 125, 94), (247, 243, 236), (255, 255, 255)
F = "/usr/share/fonts/opentype/inter/"
font = lambda w, s: ImageFont.truetype(F + {"x": "InterDisplay-ExtraBold.otf", "b": "InterDisplay-Bold.otf", "m": "Inter-Medium.otf", "s": "Inter-SemiBold.otf"}[w], s)


def cover(path, w, h, focus_y=0.5):
    im = Image.open(path).convert("RGB")
    r = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * r), round(im.height * r)), Image.LANCZOS)
    left = (im.width - w) // 2
    top = int((im.height - h) * focus_y)
    return im.crop((left, top, left + w, top + h))


def label(img, text, accent, size=30):
    d = ImageDraw.Draw(img)
    f = font("b", size)
    tw = d.textlength(text, font=f)
    pad_x, pad_y = int(size * 0.6), int(size * 0.4)
    box = (18, 18, 18 + tw + 2 * pad_x, 18 + size + 2 * pad_y + 4)
    d.rounded_rectangle(box, radius=int(size * 0.45), fill=TERRACOTTA if accent else CHARCOAL)
    d.text((18 + pad_x, 18 + pad_y - 2), text, fill=WHITE, font=f)
    return img


def centred(d, y, text, f, fill, width):
    d.text(((width - d.textlength(text, font=f)) / 2, y), text, fill=fill, font=f)


def wordmark(d, y, width):
    """'Reno Ready' in charcoal with a terracotta site address under it"""
    centred(d, y, "Reno Ready", font("x", 44), CHARCOAL, width)
    centred(d, y + 54, "renoready.com.au", font("s", 26), TERRACOTTA, width)


def proof_4x5():
    W, H = 1080, 1350
    c = Image.new("RGB", (W, H), SAND)
    d = ImageDraw.Draw(c)
    centred(d, 52, "See your bathroom renovated", font("x", 64), CHARCOAL, W)
    centred(d, 128, "before you spend a cent.", font("x", 64), TERRACOTTA, W)
    centred(d, 214, "A real bathroom: the photo, the Reno Ready preview, the finished job.", font("m", 30), (95, 105, 118), W)
    gap, pw, ph, top = 12, (W - 2 * 40 - 2 * 12) // 3, 860, 282
    for i, (p, t, a, fy) in enumerate([(BEFORE, "BEFORE", 0, 0.55), (PREVIEW, "PREVIEW", 1, 0.5), (FINAL, "FINISHED", 0, 0.5)]):
        c.paste(label(cover(p, pw, ph, fy), t, a, 26), (40 + i * (pw + gap), top))
    centred(d, top + ph + 40, "Upload a photo · pick your finishes · see it in 30 seconds", font("s", 32), CHARCOAL, W)
    wordmark(d, H - 120, W)
    return c


def before_after_1x1():
    W = H = 1080
    c = Image.new("RGB", (W, H), SAND)
    d = ImageDraw.Draw(c)
    centred(d, 48, "Your bathroom, renovated in 30 seconds", font("x", 50), CHARCOAL, W)
    pw, ph, top = (W - 80 - 14) // 2, 820, 140
    c.paste(label(cover(BEFORE, pw, ph, 0.55), "BEFORE", 0), (40, top))
    c.paste(label(cover(PREVIEW, pw, ph), "RENO READY PREVIEW", 1), (40 + pw + 14, top))
    centred(d, top + ph + 34, "First preview free · renoready.com.au", font("s", 32), CHARCOAL, W)
    return c


def story_9x16():
    W, H = 1080, 1920
    c = Image.new("RGB", (W, H), SAND)
    d = ImageDraw.Draw(c)
    # keeps clear of the Stories/Reels top bar (~270px) and reply/CTA area (~380px)
    centred(d, 280, "This was the bathroom.", font("x", 60), CHARCOAL, W)
    pw, ph = W - 120, 500
    c.paste(label(cover(BEFORE, pw, ph, 0.6), "BEFORE", 0, 32), (60, 370))
    centred(d, 892, "This is what Reno Ready showed them.", font("x", 50), TERRACOTTA, W)
    c.paste(label(cover(PREVIEW, pw, ph, 0.45), "RENO READY PREVIEW", 1, 32), (60, 970))
    centred(d, 1492, "Try it on your own bathroom, free", font("s", 36), CHARCOAL, W)
    return c


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name, fn in [("proof-4x5", proof_4x5), ("before-after-1x1", before_after_1x1), ("story-9x16", story_9x16)]:
        fn().save(OUT / f"{name}.jpg", quality=88, optimize=True, progressive=True)
        print("wrote", OUT / f"{name}.jpg")
