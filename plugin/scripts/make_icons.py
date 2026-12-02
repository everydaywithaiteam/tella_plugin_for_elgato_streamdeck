"""Generate the plugin's key images in the style of the user's Tella title icons.
Key art stays inside the top 70% (y < 101 of 144) so Stream Deck titles at the bottom stay readable."""
import math, os
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), "..", "com.local.tellarecorder.sdPlugin", "imgs")
BG = (22, 5, 38, 255)          # sampled from tella-*-title.png
RED = (252, 5, 78, 255)
LILAC = (213, 169, 252, 255)
INK = (29, 0, 66, 255)
WHITE = (253, 253, 253, 255)
GREY = (112, 100, 128, 255)
CX, CY = 72, 50                # art centre; art spans y≈4..96
S = 8                          # supersample factor

def canvas(bg=BG):
    return Image.new("RGBA", (144 * S, 144 * S), bg)

def c(v): return v * S

def circle(d, cx, cy, r, fill=None, outline=None, width=0):
    d.ellipse([c(cx - r), c(cy - r), c(cx + r), c(cy + r)], fill=fill, outline=outline, width=c(width))

def rrect(d, cx, cy, w, h, rad, fill):
    d.rounded_rectangle([c(cx - w / 2), c(cy - h / 2), c(cx + w / 2), c(cy + h / 2)], radius=c(rad), fill=fill)

def with_alpha(col, a): return col[:3] + (int(255 * a),)

def mix(col, a, base=BG):
    """Pre-blend col over base at opacity a (ImageDraw replaces pixels instead of compositing)."""
    return tuple(round(col[i] * a + base[i] * (1 - a)) for i in range(3)) + (255,)

def save(img, name, sizes=(144, 288)):
    for px in sizes:
        suffix = "" if px == sizes[0] else "@2x"
        img.resize((px, px), Image.LANCZOS).save(os.path.join(OUT, "actions", f"{name}{suffix}.png"))

def record_dot(colour=RED):
    im = canvas(); d = ImageDraw.Draw(im)
    circle(d, CX, CY, 30, fill=colour)
    return im

def stop_button(ring_alpha=0.0, ring_r=40.0, colour=RED):
    im = canvas()
    if ring_alpha > 0:
        ring = Image.new("RGBA", im.size, (0, 0, 0, 0)); rd = ImageDraw.Draw(ring)
        circle(rd, CX, CY, ring_r, outline=with_alpha(colour, ring_alpha), width=5)
        ring = ring.filter(ImageFilter.GaussianBlur(c(1.2)))
        im.alpha_composite(ring)
    d = ImageDraw.Draw(im)
    circle(d, CX, CY, 30, fill=colour)
    rrect(d, CX, CY, 24, 24, 3, WHITE)
    return im

def busy_button():
    im = canvas(); d = ImageDraw.Draw(im)
    circle(d, CX, CY, 30, outline=RED, width=5)
    for dx in (-11, 0, 11):
        circle(d, CX + dx, CY, 4, fill=WHITE)
    return im

def lilac_tile(glyph, tile=LILAC, ink=INK):
    im = canvas(); d = ImageDraw.Draw(im)
    rrect(d, CX, CY, 68, 68, 16, tile)
    if glyph in ("pause", "pauseplay"):
        x0 = CX - 12 if glyph == "pause" else CX - 18
        for x in (x0, x0 + 14):
            rrect(d, x + 4, CY, 8, 30, 2, ink)
    if glyph in ("play", "pauseplay"):
        ox = CX - 9 if glyph == "play" else CX + 4
        w = 26 if glyph == "play" else 16
        h = 30 if glyph == "play" else 20
        d.polygon([(c(ox), c(CY - h / 2)), (c(ox), c(CY + h / 2)), (c(ox + w), c(CY))], fill=ink)
    return im

def list_icon(kind):
    """Monochrome white-on-transparent icons for the action list / category."""
    im = Image.new("RGBA", (40 * S, 40 * S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    k = lambda v: v * S
    if kind == "startstop":
        d.ellipse([k(4), k(4), k(36), k(36)], outline="white", width=k(3))
        d.ellipse([k(11), k(11), k(29), k(29)], fill="white")
    elif kind == "pauseresume":
        d.rounded_rectangle([k(8), k(9), k(14), k(31)], radius=k(1.5), fill="white")
        d.rounded_rectangle([k(17), k(9), k(23), k(31)], radius=k(1.5), fill="white")
        d.polygon([(k(26), k(9)), (k(26), k(31)), (k(37), k(20))], fill="white")
    return im

os.makedirs(os.path.join(OUT, "actions"), exist_ok=True)
os.makedirs(os.path.join(OUT, "plugin"), exist_ok=True)

# Start / Stop key
save(record_dot(), "startstop-idle")
save(stop_button(), "startstop-paused")                      # steady stop square
save(busy_button(), "startstop-busy")
save(record_dot(GREY), "startstop-unknown")
FRAMES = 8
for i in range(FRAMES):                                       # pulsing red ring
    t = (1 - math.cos(2 * math.pi * i / FRAMES)) / 2          # 0..1..0
    save(stop_button(ring_alpha=0.25 + 0.75 * t, ring_r=37 + 7 * t), f"startstop-rec-{i}")

# Pause / Resume key
dim = lilac_tile("pause", tile=mix(LILAC, 0.26), ink=mix(LILAC, 0.55))
save(dim, "pauseresume-disabled")
save(lilac_tile("pause"), "pauseresume-pause")
save(lilac_tile("play"), "pauseresume-resume")
save(lilac_tile("pauseplay", tile=GREY), "pauseresume-unknown")

# Action-list and category icons (20/40 px) and plugin icon (256/512)
for kind in ("startstop", "pauseresume"):
    im = list_icon(kind)
    im.resize((20, 20), Image.LANCZOS).save(os.path.join(OUT, "actions", f"{kind}-list.png"))
    im.resize((40, 40), Image.LANCZOS).save(os.path.join(OUT, "actions", f"{kind}-list@2x.png"))
cat = list_icon("startstop")
cat.resize((28, 28), Image.LANCZOS).save(os.path.join(OUT, "plugin", "category.png"))
cat.resize((56, 56), Image.LANCZOS).save(os.path.join(OUT, "plugin", "category@2x.png"))
big = stop_button(ring_alpha=1, ring_r=42)
big.resize((256, 256), Image.LANCZOS).save(os.path.join(OUT, "plugin", "marketplace.png"))
big.resize((512, 512), Image.LANCZOS).save(os.path.join(OUT, "plugin", "marketplace@2x.png"))
print("ok")
