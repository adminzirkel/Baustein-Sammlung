"""Erzeugt Vergleichsmuster der Ziffern 0-9 aus mehreren fetten Schriften.

Die Muster werden für die Erkennung von Schrittnummern in Bild-PDFs genutzt
(src/pdf/digit-templates.json). Dazu kommen die Mal-Zeichen „x“ (d=10) und
„×“ (d=11) für Mengenangaben in Teilelisten („12x“). Bei ihnen steht in „hr“
die Höhe und in „cy“ die Lage der Mitte, beides bezogen auf die Ziffernhöhe.
Aufruf: python3 scripts/gen-digit-templates.py
"""
import json
import os
from PIL import Image, ImageDraw, ImageFont

GW, GH = 12, 16
FONTS = [
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/opentype/inter/Inter-SemiBold.otf",
    "/usr/share/fonts/opentype/inter/Inter-Bold.otf",
    "/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf",
    "/usr/share/fonts/opentype/inter/Inter-Black.otf",
]
TARGET_H = 44  # typische Ziffernhöhe bei der Analyse (Pixel)


def glyph_vector(on, x0, y0, x1, y1):
    w, h = x1 - x0, y1 - y0
    v = [0.0] * (GW * GH)
    for y in range(y0, y1):
        gy = min(GH - 1, int((y - y0) / h * GH))
        for x in range(x0, x1):
            if on[y][x]:
                gx = min(GW - 1, int((x - x0) / w * GW))
                v[gy * GW + gx] += 1
    cell = (w / GW) * (h / GH)
    return [min(1.0, c / cell) for c in v]


out = []
for path in FONTS:
    if not os.path.exists(path):
        continue
    # Schriftgröße so wählen, dass die Ziffern etwa TARGET_H Pixel hoch sind
    font = ImageFont.truetype(path, 100)
    bbox = font.getbbox("0")
    size = round(100 * TARGET_H / (bbox[3] - bbox[1]))
    font = ImageFont.truetype(path, size)
    # Ziffernhöhe als Bezug für die Mal-Zeichen
    ref = Image.new("L", (size * 2, size * 2), 255)
    ImageDraw.Draw(ref).text((size // 2, size // 2), "0", font=font, fill=0)
    rpx = ref.load()
    rys = [y for y in range(ref.size[1]) for x in range(ref.size[0]) if rpx[x, y] < 75]
    ry0, ry1 = min(rys), max(rys) + 1
    for d, ch in [(i, str(i)) for i in range(10)] + [(10, "x"), (11, "\u00d7")]:
        img = Image.new("L", (size * 2, size * 2), 255)
        ImageDraw.Draw(img).text((size // 2, size // 2), ch, font=font, fill=0)
        px = img.load()
        W, H = img.size
        on = [[px[x, y] < 75 for x in range(W)] for y in range(H)]
        xs = [x for y in range(H) for x in range(W) if on[y][x]]
        ys = [y for y in range(H) for x in range(W) if on[y][x]]
        if not xs:
            continue
        x0, x1, y0, y1 = min(xs), max(xs) + 1, min(ys), max(ys) + 1
        v = glyph_vector(on, x0, y0, x1, y1)
        t = {
            "d": d,
            "ar": round((x1 - x0) / (y1 - y0), 3),
            "v": [round(c * 100) for c in v],
            "f": os.path.basename(path),
        }
        if d >= 10:
            t["hr"] = round((y1 - y0) / (ry1 - ry0), 3)
            t["cy"] = round(((y0 + y1) / 2 - ry0) / (ry1 - ry0), 3)
        out.append(t)

dest = os.path.join(os.path.dirname(__file__), "..", "src", "pdf", "digit-templates.json")
with open(dest, "w") as f:
    json.dump(out, f, separators=(",", ":"))
print(f"{len(out)} Muster geschrieben")
