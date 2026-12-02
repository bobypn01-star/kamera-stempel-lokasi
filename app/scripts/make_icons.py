"""Membuat ikon aplikasi (PNG) dari kode, agar repo tidak perlu file biner.
Jalankan: python3 scripts/make_icons.py   (butuh Pillow)"""
from pathlib import Path
from PIL import Image, ImageDraw

GREEN = (11, 122, 67, 255)
WHITE = (255, 255, 255, 255)
YELLOW = (255, 193, 7, 255)
OUT = Path(__file__).resolve().parent.parent / "assets"
OUT.mkdir(exist_ok=True)
S = 1024


def draw_symbol(d, scale, fg, lens_bg, pin):
    """Kamera + pin lokasi, berpusat di kanvas 1024, diperkecil `scale`."""
    c = S / 2
    f = lambda v: c + (v - c) * scale
    box = lambda x0, y0, x1, y1: [f(x0), f(y0), f(x1), f(y1)]
    d.rounded_rectangle(box(392, 250, 632, 340), radius=40 * scale, fill=fg)      # jendela atas
    d.rounded_rectangle(box(192, 300, 832, 760), radius=90 * scale, fill=fg)      # badan kamera
    d.ellipse(box(352, 370, 672, 690), fill=lens_bg)                               # lensa luar
    d.ellipse(box(402, 420, 622, 640), fill=fg)                                    # lensa dalam
    if pin:                                                                        # pin lokasi
        d.ellipse(box(452, 450, 572, 570), fill=pin)
        d.polygon([(f(462), f(535)), (f(562), f(535)), (f(512), f(615))], fill=pin)
        d.ellipse(box(492, 490, 532, 530), fill=fg)


def icon(size, bg, fg, lens_bg, pin, scale):
    img = Image.new("RGBA", (S, S), bg)
    draw_symbol(ImageDraw.Draw(img), scale, fg, lens_bg, pin)
    return img.resize((size, size), Image.LANCZOS)


icon(1024, GREEN, WHITE, GREEN, YELLOW, 1.0).save(OUT / "icon.png")
icon(48, GREEN, WHITE, GREEN, YELLOW, 1.0).save(OUT / "favicon.png")
icon(1024, (0, 0, 0, 0), WHITE, GREEN, YELLOW, 0.62).save(OUT / "android-icon-foreground.png")
Image.new("RGBA", (S, S), GREEN).save(OUT / "android-icon-background.png")
icon(1024, (0, 0, 0, 0), WHITE, (0, 0, 0, 0), None, 0.62).save(OUT / "android-icon-monochrome.png")
icon(1024, (0, 0, 0, 0), GREEN, WHITE, YELLOW, 0.8).save(OUT / "splash-icon.png")
print("Ikon dibuat di", OUT)
