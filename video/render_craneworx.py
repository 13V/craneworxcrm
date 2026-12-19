"""Craneworx launch video: motion graphics pitching a Yard Agent for a crane hire business.
Same standard as the MM Prestige HQ v2 and Proven videos (light and dark scenes, one idea at a time,
a typed agent prompt, an end card), with crane and lifting transitions in place of pixels or tiles:
a spreader beam hoisted up through the frame, a lattice boom slewing across it, and steel beams lowered
on cables to cover the cut and lifted off again.
The spine: the agent texts a new enquiry, qualifies the lift, gets the quote approved and books the job
into the schedule. Then the money (dockets invoiced, overdue chased) and the time saved.
Screens are the real Craneworx demo build (sample data). Every figure is a sample figure.
1920x1080, 30 fps, 56 s, cut to 120 bpm (one beat = 0.5 s). Audio is synthesised here: no samples, no licensed music.

Usage:
  python3 render_craneworx.py frames <out.mp4> [start end]
  python3 render_craneworx.py still <t> <out.png>
  python3 render_craneworx.py audio <out.wav>
  python3 render_craneworx.py all <out.mp4>
"""
import math, os, subprocess, sys, wave
from functools import lru_cache
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
SCREENS = os.path.join(HERE, 'screens')

W, H, FPS, DUR = 1920, 1080, 30, 56.0
BEAT = 0.5

# Craneworx demo palette (src/pro.css): slate header, light grey canvas, Craneworx orange, link blue as the 10%
SLATE = (28, 40, 52)
SLATE_LINE = (40, 54, 68)
SLATE_2 = (52, 68, 84)
BG = (238, 241, 244)
BG_LINE = (226, 230, 235)
WHITE = (255, 255, 255)
ORANGE = (232, 103, 12)
ORANGE_DK = (196, 86, 10)
ORANGE_SOFT = (253, 237, 225)
HIVIS = (255, 194, 26)
HIVIS_DK = (214, 158, 0)
BLUE = (26, 98, 176)
BLUE_SOFT = (228, 238, 250)
INK = SLATE
MUTED = (91, 103, 114)
LINE = (216, 222, 228)
SOFT = (241, 243, 246)
OK = (30, 125, 72)
OK_SOFT = (231, 246, 236)
AMBER = (150, 98, 0)
AMBER_SOFT = (255, 247, 226)
RED = (196, 43, 43)
STEEL = (120, 132, 144)

# ---------------------------------------------------------------- basics


@lru_cache(None)
def F(size, w=600):
    name = {400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold'}[w]
    return ImageFont.truetype(f'/usr/share/fonts/opentype/inter/Inter-{name}.otf', int(size))


@lru_cache(None)
def DISP(size):
    return ImageFont.truetype('/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf', int(size))


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def ease_out(x):
    x = clamp(x)
    return 1 - (1 - x) ** 3


def ease_in(x):
    x = clamp(x)
    return x ** 3


def ease_io(x):
    x = clamp(x)
    return 4 * x ** 3 if x < 0.5 else 1 - (-2 * x + 2) ** 3 / 2


def back_out(x):
    x = clamp(x)
    c1, c3 = 1.5, 2.5
    return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2


def prog(t, start, dur):
    return clamp((t - start) / dur)


def lerp(a, b, k):
    return a + (b - a) * k


def mix(c1, c2, k):
    return tuple(int(lerp(a, b, k)) for a, b in zip(c1, c2))


def rgba(c, a=255):
    return (c[0], c[1], c[2], int(clamp(a / 255) * 255))


def drop(t, t_land, dur=0.7, height=900):
    """Offset (px, negative = above) of a load lowered on a cable: comes down, overshoots a touch, settles."""
    if t >= t_land:
        x = t - t_land
        return 16 * math.exp(-x * 6) * math.sin(x * 15)  # the cable stretches a touch and settles
    k = ease_out(prog(t, t_land - dur, dur))
    return -(1 - k) * height


def sway(t, t0, amp=3.0, damp=2.2, freq=5.0):
    """Pendulum angle (degrees) of a hung load released at t0."""
    if t < t0:
        return amp
    x = t - t0
    return amp * math.exp(-x * damp) * math.cos(x * freq)


@lru_cache(None)
def background(kind):
    """Plain ground with a faint set-out grid and small cross marks, like a site plan."""
    light = kind == 'light'
    im = Image.new('RGB', (W, H), BG if light else SLATE)
    d = ImageDraw.Draw(im)
    col = BG_LINE if light else SLATE_LINE
    step = 120
    for x in range(0, W + 1, step):
        d.line([x, 0, x, H], fill=col, width=1)
    for y in range(60, H + 1, step):
        d.line([0, y, W, y], fill=col, width=1)
    mark = (214, 219, 225) if light else (58, 74, 90)
    for x in range(0, W + 1, step):
        for y in range(60, H + 1, step):
            d.line([x - 6, y, x + 6, y], fill=mark, width=2)
            d.line([x, y - 6, x, y + 6], fill=mark, width=2)
    return im


def new_frame(kind):
    return background(kind).copy()


def paste(dst, src, x, y, alpha=1.0):
    if alpha <= 0:
        return
    if alpha < 1:
        src = src.copy()
        a = src.getchannel('A').point(lambda v: int(v * alpha))
        src.putalpha(a)
    dst.paste(src, (int(round(x)), int(round(y))), src)


def scaled(img, k):
    if abs(k - 1) < 1e-3:
        return img
    w, h = max(1, int(img.width * k)), max(1, int(img.height * k))
    return img.resize((w, h), Image.BICUBIC)


def paste_center(dst, src, cx, cy, alpha=1.0, k=1.0):
    s = scaled(src, k)
    paste(dst, s, cx - s.width / 2, cy - s.height / 2, alpha)


def text_img(txt, font, color, alpha=255):
    l, t, r, b = font.getbbox(txt)
    im = Image.new('RGBA', (r - l + 4, b - t + 4), (0, 0, 0, 0))
    ImageDraw.Draw(im, "RGBA").text((2 - l, 2 - t), txt, font=font, fill=rgba(color, alpha))
    return im


def wrap(txt, font, width):
    words, lines, cur = txt.split(), [], ''
    for w in words:
        nxt = (cur + ' ' + w).strip()
        if font.getlength(nxt) <= width:
            cur = nxt
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def shadow_card(w, h, r=24, fill=WHITE, shadow=True):
    m = 60 if shadow else 0
    im = Image.new('RGBA', (w + 2 * m, h + 2 * m), (0, 0, 0, 0))
    if shadow:
        sh = Image.new('L', im.size, 0)
        ImageDraw.Draw(sh).rounded_rectangle([m, m + 16, m + w, m + h + 16], r, fill=60)
        sh = sh.filter(ImageFilter.GaussianBlur(24))
        im = Image.composite(Image.new('RGBA', im.size, (14, 20, 26, 255)), Image.new('RGBA', im.size, (0, 0, 0, 0)), sh)
    d = ImageDraw.Draw(im, "RGBA")
    d.rounded_rectangle([m, m, m + w - 1, m + h - 1], r, fill=fill)
    return im, m


def chip(d, x, y, txt, fg, bg, size=24, pad=14, h=40):
    f = F(size, 600)
    w = f.getlength(txt) + pad * 2
    d.rounded_rectangle([x, y, x + w, y + h], h // 2, fill=bg)
    d.text((x + pad, y + h / 2), txt, font=f, fill=fg, anchor='lm')
    return w


def button(d, x, y, w, h, label, dark=True, pressed=0.0):
    fill = mix(ORANGE, ORANGE_DK, pressed) if dark else SOFT
    d.rounded_rectangle([x, y, x + w, y + h], 12, fill=fill)
    d.text((x + w / 2, y + h / 2), label, font=F(26, 600), fill=WHITE if dark else INK, anchor='mm')


def done_badge(d, x, y, w, h, label, k=1.0):
    d.rounded_rectangle([x, y, x + w, y + h], 12, fill=mix(WHITE, OK_SOFT, k))
    d.text((x + w / 2, y + h / 2), label, font=F(25, 700), fill=mix(WHITE, OK, k), anchor='mm')


def tick(d, cx, cy, r, k, col=OK):
    if k <= 0:
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=LINE, width=3)
        return
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=mix(SOFT, col, k))
    pts = [(cx - r * 0.45, cy + r * 0.02), (cx - r * 0.1, cy + r * 0.38), (cx + r * 0.5, cy - r * 0.35)]
    d.line(pts, fill=rgba(WHITE, 255 * k), width=max(3, int(r * 0.22)), joint='curve')


def cursor(dst, x, y, press=0.0):
    k = 1 - 0.18 * press
    pts = [(0, 0), (0, 34), (9, 26), (15, 40), (21, 37), (15, 24), (27, 24)]
    pts = [(x + px * k * 1.3, y + py * k * 1.3) for px, py in pts]
    d = ImageDraw.Draw(dst, "RGBA")
    d.polygon(pts, fill=WHITE, outline=INK)
    d.line(pts + pts[:1], fill=INK, width=3)


def ripple(dst, x, y, p):
    if p <= 0 or p >= 1:
        return
    d = ImageDraw.Draw(dst, "RGBA")
    r = 14 + 46 * ease_out(p)
    d.ellipse([x - r, y - r, x + r, y + r], outline=rgba(ORANGE, 255 * (1 - p)), width=4)


def cursor_click(dst, t, tx, ty, t_press, approach=0.6, from_xy=(W + 50, H - 80)):
    kc = ease_io(prog(t, t_press - approach - 0.15, approach))
    ko = ease_io(prog(t, t_press + 0.2, 0.5))
    press = clamp(1 - abs(t - t_press) / 0.12)
    if kc > 0 and ko < 1:
        px, py = lerp(from_xy[0], tx - 4, kc), lerp(from_xy[1], ty - 2, kc)
        px, py = lerp(px, W + 80, ko), lerp(py, py + 220, ko)
        cursor(dst, px, py, press)
    ripple(dst, tx, ty, prog(t, t_press, 0.45))
    return press


def settle_text(dst, parts, cx, cy, t, size=120, weight=600, stagger=0.028, rise=46, dur=0.42):
    font = F(size, weight)
    full = ''.join(p for p, _ in parts)
    total = font.getlength(full)
    x0 = cx - total / 2
    layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer, "RGBA")
    i = 0
    for txt, col in parts:
        for ch in txt:
            k = ease_out(prog(t, i * stagger, dur))
            if k > 0:
                x = x0 + font.getlength(full[:i])
                d.text((x, cy + (1 - k) * rise), ch, font=font, fill=rgba(col, 255 * k), anchor='ls')
            i += 1
    dst.paste(layer, (0, 0), layer)


def kinetic_word(dst, word, t, t_in, t_out, cx, cy, size=190, color=INK, weight=600):
    """A word lowered in from above on the beat, then hoisted out."""
    if t < t_in or t > t_out + 0.3:
        return
    font = F(size, weight)
    k_in = ease_out(prog(t, t_in, 0.3))
    k_out = ease_in(prog(t, t_out, 0.22))
    dy = -(1 - k_in) * 110 - k_out * 140
    a = k_in * (1 - k_out)
    img = text_img(word, font, color, 255 * a)
    paste(dst, img, cx - img.width / 2, cy - img.height / 2 + dy)

# ---------------------------------------------------------------- crane parts


def hazard(d, x0, y0, x1, y1, a=255, cols=(HIVIS, SLATE), step=36):
    """Hi-vis and black diagonal stripes in a box."""
    d.rectangle([x0, y0, x1, y1], fill=rgba(cols[0], a))
    h = y1 - y0
    x = x0 - h
    i = 0
    while x < x1:
        if i % 2:
            pts = [(x, y1), (x + h, y0), (x + h + step / 2, y0), (x + step / 2, y1)]
            pts = [(clamp(px, x0, x1), py) for px, py in pts]
            d.polygon(pts, fill=rgba(cols[1], a))
        x += step / 2
        i += 1


def hook(d, x, y, s=1.0, col=HIVIS, a=255):
    """Hook block hanging at (x, y) = where the cable meets the block. Returns the bowl's lowest point."""
    bw, bh = 30 * s, 64 * s
    d.rounded_rectangle([x - bw, y, x + bw, y + bh], int(9 * s), fill=rgba(col, a))
    d.rectangle([x - bw, y + bh * 0.62, x + bw, y + bh * 0.8], fill=rgba(SLATE, a))
    d.ellipse([x - 9 * s, y + 12 * s, x + 9 * s, y + 30 * s], fill=rgba(SLATE, a))
    d.line([x, y + bh, x, y + bh + 22 * s], fill=rgba(STEEL, a), width=max(2, int(9 * s)))
    r = 24 * s
    cx, cy = x - r, y + bh + 22 * s
    d.arc([cx - r, cy - r, cx + r, cy + r], 0, 232, fill=rgba(STEEL, a), width=max(3, int(11 * s)))
    return (cx, cy + r)


def cable(d, x0, y0, x1, y1, a=255, w=3, col=(70, 80, 90)):
    d.line([x0, y0, x1, y1], fill=rgba(col, a), width=w)


def boom(d, x0, y0, x1, y1, width=60, col=HIVIS, a=255, lw=5):
    """A lattice boom from (x0, y0) to (x1, y1): two chords and zig-zag lacing."""
    L = math.hypot(x1 - x0, y1 - y0)
    if L < 1:
        return
    ux, uy = (x1 - x0) / L, (y1 - y0) / L
    nx, ny = -uy, ux
    hw = width / 2
    a1 = (x0 + nx * hw, y0 + ny * hw)
    a2 = (x0 - nx * hw, y0 - ny * hw)
    d.line([a1, (x1 + nx * hw, y1 + ny * hw)], fill=rgba(col, a), width=lw + 2)
    d.line([a2, (x1 - nx * hw, y1 - ny * hw)], fill=rgba(col, a), width=lw + 2)
    n = int(L / width)
    for i in range(n):
        p0 = i * width
        p1 = (i + 1) * width
        s = 1 if i % 2 == 0 else -1
        q0 = (x0 + ux * p0 + nx * hw * s, y0 + uy * p0 + ny * hw * s)
        q1 = (x0 + ux * p1 - nx * hw * s, y0 + uy * p1 - ny * hw * s)
        d.line([q0, q1], fill=rgba(col, a), width=lw)


def ibeam(d, x0, y0, x1, y1, col, a=255):
    """A steel beam seen side on: flanges top and bottom, a web between."""
    h = y1 - y0
    fl = max(6, h * 0.16)
    d.rectangle([x0, y0, x1, y1], fill=rgba(mix(col, (0, 0, 0), 0.22), a))
    d.rectangle([x0, y0, x1, y0 + fl], fill=rgba(col, a))
    d.rectangle([x0, y1 - fl, x1, y1], fill=rgba(col, a))
    d.line([x0, y0 + fl, x1, y0 + fl], fill=rgba(mix(col, WHITE, 0.35), a), width=2)
    for x in np.arange(x0 + 90, x1, 240):
        d.rectangle([x, y0 + fl, x + 10, y1 - fl], fill=rgba(mix(col, (0, 0, 0), 0.32), a))


def hang(dst, load, cx, load_top, t, t0=0.0, amp=0.0, sling_h=150, hook_s=1.0, alpha=1.0, lugs=None):
    """Draw `load` (RGBA) hanging from a hook by two slings, cable going up off the frame.
    The whole rig swings about a point above the frame by sway() degrees."""
    ang = sway(t, t0, amp) if amp else 0.0
    lw, lh = load.size
    bowl_y = load_top - sling_h
    hook_y = bowl_y - (64 + 22 + 48) * hook_s
    pad = 40
    top = int(min(0, hook_y) - 40)
    lay_h = int(load_top + lh + pad - top)
    lay_w = int(max(lw, 200) + 2 * pad)
    if lay_h <= 0:
        return
    layer = Image.new('RGBA', (lay_w, lay_h), (0, 0, 0, 0))
    ox, oy = cx - lay_w / 2, top
    d = ImageDraw.Draw(layer, "RGBA")
    lx = lay_w / 2 + 24 * hook_s  # cable x (hook block centre)
    cable(d, lx, 0, lx, hook_y - oy, w=max(2, int(4 * hook_s)))
    bx, by = hook(d, lx, hook_y - oy, hook_s)
    if lugs is None:
        lugs = (lw * 0.14, lw * 0.86)
    x_left = lay_w / 2 - lw / 2
    for lgx in lugs:
        cable(d, bx, by, x_left + lgx, load_top - oy, w=max(2, int(4 * hook_s)), col=(60, 70, 80))
    layer.alpha_composite(load, (int(x_left), int(load_top - oy)))
    if abs(ang) > 0.05:
        pivot = (lay_w / 2, -400 - oy)
        big = Image.new('RGBA', (lay_w + 400, lay_h), (0, 0, 0, 0))
        big.paste(layer, (200, 0))
        layer = big.rotate(ang, resample=Image.BICUBIC, center=(pivot[0] + 200, pivot[1]))
        ox -= 200
    paste(dst, layer, ox, oy, alpha)


@lru_cache(None)
def logo_img():
    return Image.open(os.path.join(SCREENS, 'logo.webp')).convert('RGBA')


@lru_cache(None)
def logo_plate(w=720):
    """The real Craneworx logo on a slate plate with lifting lugs and a hazard edge."""
    lg = logo_img()
    k = (w - 120) / lg.width
    lg = lg.resize((int(lg.width * k), int(lg.height * k)), Image.LANCZOS)
    h = lg.height + 110
    m = 40
    im = Image.new('RGBA', (w + 2 * m, h + 2 * m + 30), (0, 0, 0, 0))
    sh = Image.new('L', im.size, 0)
    ImageDraw.Draw(sh).rounded_rectangle([m, m + 30 + 14, m + w, m + 30 + h + 14], 18, fill=90)
    sh = sh.filter(ImageFilter.GaussianBlur(18))
    im = Image.composite(Image.new('RGBA', im.size, (0, 0, 0, 255)), im, sh)
    d = ImageDraw.Draw(im, "RGBA")
    y0 = m + 30
    for lx in (w * 0.14, w * 0.86):
        d.ellipse([m + lx - 16, y0 - 26, m + lx + 16, y0 + 6], outline=STEEL, width=8)
    d.rounded_rectangle([m, y0, m + w, y0 + h], 18, fill=SLATE)
    d.rounded_rectangle([m, y0, m + w, y0 + h], 18, outline=(64, 80, 96), width=3)
    hz = Image.new('RGBA', (w - 36, 16), (0, 0, 0, 0))
    hazard(ImageDraw.Draw(hz, "RGBA"), 0, 0, w - 36, 15, step=28)
    im.alpha_composite(hz, (m + 18, y0 + h - 30))
    im.alpha_composite(lg, (m + (w - lg.width) // 2, y0 + 36))
    return im, m, m + 30


def plate_load(w=720):
    im, mx, my = logo_plate(w)
    return im, (mx + w * 0.14, mx + w * 0.86), my


def mobile_crane(d, x, y, s, luff, ext, col=HIVIS, a=255):
    """A side-on mobile crane: carrier on wheels, cab, turret and a telescopic boom luffed `luff` degrees.
    (x, y) = ground under the turret. Returns the boom tip."""
    c_dark = mix(col, (0, 0, 0), 0.35)
    # carrier
    d.rounded_rectangle([x - 260 * s, y - 110 * s, x + 220 * s, y - 50 * s], int(10 * s), fill=rgba(col, a))
    d.rectangle([x - 260 * s, y - 70 * s, x + 220 * s, y - 50 * s], fill=rgba(c_dark, a))
    # cab
    d.rounded_rectangle([x + 140 * s, y - 175 * s, x + 245 * s, y - 100 * s], int(12 * s), fill=rgba(col, a))
    d.rectangle([x + 175 * s, y - 162 * s, x + 233 * s, y - 128 * s], fill=rgba(SLATE_2, a))
    # wheels
    for wx in (-200, -110, 60, 160):
        r = 34 * s
        d.ellipse([x + wx * s - r, y - r - 2, x + wx * s + r, y + r - 2], fill=rgba((24, 28, 32), a))
        d.ellipse([x + wx * s - r * 0.45, y - r * 0.45 - 2, x + wx * s + r * 0.45, y + r * 0.45 - 2], fill=rgba(STEEL, a))
    # outrigger pads
    for ox in (-250, 210):
        d.rectangle([x + ox * s, y - 60 * s, x + (ox + 12) * s, y + 10 * s], fill=rgba(c_dark, a))
        d.rectangle([x + (ox - 18) * s, y + 4 * s, x + (ox + 30) * s, y + 14 * s], fill=rgba(c_dark, a))
    # turret
    d.rounded_rectangle([x - 120 * s, y - 175 * s, x + 30 * s, y - 108 * s], int(8 * s), fill=rgba(col, a))
    px, py = x - 70 * s, y - 160 * s
    th = math.radians(luff)
    L = (520 + 380 * ext) * s
    tx, ty = px + math.cos(th) * L, py - math.sin(th) * L
    # boom: base section wide, top section narrower
    nx, ny = math.sin(th), math.cos(th)
    for frac, wd, cc in ((0.62, 34, col), (1.0, 22, mix(col, WHITE, 0.15))):
        ex, ey = px + math.cos(th) * L * frac, py - math.sin(th) * L * frac
        hw = wd * s
        poly = [(px + nx * hw, py + ny * hw), (ex + nx * hw * 0.8, ey + ny * hw * 0.8), (ex - nx * hw * 0.8, ey - ny * hw * 0.8), (px - nx * hw, py - ny * hw)]
        d.polygon(poly, fill=rgba(cc, a))
    # luffing ram
    rx, ry = px + math.cos(th) * L * 0.3, py - math.sin(th) * L * 0.3
    d.line([x - 10 * s, y - 110 * s, rx, ry], fill=rgba(STEEL, a), width=max(4, int(16 * s)))
    d.ellipse([tx - 14 * s, ty - 14 * s, tx + 14 * s, ty + 14 * s], fill=rgba(c_dark, a))
    return tx, ty

# ---------------------------------------------------------------- screens


@lru_cache(None)
def screen(name):
    return Image.open(os.path.join(SCREENS, name + '.png')).convert('RGB')


def crop_css(name, x0, y0, x1, y1):
    s = 1.5
    return screen(name).crop((int(x0 * s), int(y0 * s), int(x1 * s), int(y1 * s)))


@lru_cache(None)
def window(name, w, box=None):
    """A browser window around a real screen (optionally cropped, css px box). Returns (rgba, margin, bar_h, k)."""
    img = crop_css(name, *box) if box else screen(name)
    k = w / img.width
    img = img.resize((w, int(img.height * k)), Image.LANCZOS)
    bar = 40
    card, m = shadow_card(w, img.height + bar, 16, fill=(250, 251, 252))
    d = ImageDraw.Draw(card, "RGBA")
    for i, c in enumerate([(236, 106, 94), (244, 191, 79), (98, 197, 84)]):
        d.ellipse([m + 18 + i * 22, m + 14, m + 30 + i * 22, m + 26], fill=c)
    d.rounded_rectangle([m + w / 2 - 190, m + 9, m + w / 2 + 190, m + 31], 11, fill=(236, 239, 243))
    d.text((m + w / 2, m + 20), 'Craneworx demo · sample data', font=F(15, 500), fill=MUTED, anchor='mm')
    mask = Image.new('L', img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, -20, img.width - 1, img.height - 1], 16, fill=255)
    card.paste(img, (m, m + bar), mask)
    return card, m, bar, k

# ---------------------------------------------------------------- prompt card


def prompt_card(dst, t, prompt, t_type, t_click, cx=W / 2, cy=880, show_cursor=True):
    cw, ch = 1080, 124
    k_in = ease_out(prog(t, t_type - 0.55, 0.5))
    if k_in <= 0:
        return
    y = cy + (1 - k_in) * 160
    card, m = shadow_card(cw, ch, 62)
    paste(dst, card, cx - cw / 2 - m, y - ch / 2 - m, k_in)
    d = ImageDraw.Draw(dst, "RGBA")
    x0, y0 = cx - cw / 2, y - ch / 2
    # agent badge: a small hook on an orange disc
    d.ellipse([x0 + 34, y0 + 34, x0 + 90, y0 + 90], fill=rgba(ORANGE, 255 * k_in))
    hook(d, x0 + 66, y0 + 44, 0.27, col=WHITE, a=255 * k_in)
    n = int(len(prompt) * clamp((t - t_type) / max(0.1, (t_click - 0.35 - t_type))))
    shown = prompt[:n]
    f = F(38, 500)
    if n == 0:
        d.text((x0 + 112, y0 + ch / 2), 'Ask the Yard Agent…', font=f, fill=rgba(MUTED, 255 * k_in), anchor='lm')
    else:
        d.text((x0 + 112, y0 + ch / 2), shown, font=f, fill=INK, anchor='lm')
    if t < t_click + 0.1 and int(t * 2.6) % 2 == 0 and k_in >= 1:
        cxp = x0 + 112 + f.getlength(shown) + 4
        d.rectangle([cxp, y0 + ch / 2 - 24, cxp + 3, y0 + ch / 2 + 24], fill=ORANGE)
    bx, by = x0 + cw - 36 - 72, y0 + (ch - 72) / 2
    press = clamp(1 - abs(t - t_click) / 0.12)
    ready = n == len(prompt)
    bcol = ORANGE if ready else (200, 204, 210)
    r = 36 * (1 - 0.12 * press)
    d.ellipse([bx + 36 - r, by + 36 - r, bx + 36 + r, by + 36 + r], fill=bcol)
    ax, ay = bx + 36, by + 36
    d.line([ax, ay + 14, ax, ay - 14], fill=WHITE, width=5)
    d.line([ax - 12, ay - 2, ax, ay - 14, ax + 12, ay - 2], fill=WHITE, width=5, joint='curve')
    ripple(dst, ax, ay, prog(t, t_click, 0.45))
    if show_cursor:
        k_c = ease_io(prog(t, t_click - 0.75, 0.62))
        k_out = ease_io(prog(t, t_click + 0.25, 0.5))
        if 0 < k_c and k_out < 1:
            sx, sy = W + 60, H + 80
            px, py = lerp(sx, ax - 4, k_c), lerp(sy, ay - 2, k_c)
            px, py = lerp(px, W + 80, k_out), lerp(py, py + 260, k_out)
            cursor(dst, px, py, press)


def prompt_stage(f, t, prompt, t_type, t_click):
    lifted = ease_io(prog(t, t_click + 0.2, 0.5))
    return lambda: prompt_card(f, t, prompt, t_type, t_click, cy=lerp(H / 2 + 40, 960, lifted))

# ---------------------------------------------------------------- scenes


def s_open(t):
    f = new_frame('dark')
    d = ImageDraw.Draw(f, "RGBA")
    # a boom reaching in from the top left
    boom(d, -120, 330, 1160, -40, width=64, col=SLATE_2, lw=4)
    load, lugs, ltop = plate_load(720)
    land = 1.15
    oy = drop(t, land, 1.0, 900)
    hang(f, load, W / 2, H / 2 - 250 + oy, t, t0=land, amp=2.6, sling_h=120, lugs=lugs)
    a = ease_out(prog(t, 1.5, 0.5))
    if a:
        img = text_img('The crane hire CRM, with an AI agent built in', F(40, 600), WHITE, 255 * a)
        paste(f, img, W / 2 - img.width / 2, H / 2 + 120 + (1 - a) * 20)
        img = text_img('A concept demo by Lumen', F(26, 500), (150, 162, 174), 255 * a)
        paste(f, img, W / 2 - img.width / 2, H / 2 + 184 + (1 - a) * 20)
    return f


WORDS = [('Missed calls.', 3.0), ('Slow quotes.', 3.75), ('Lost lifts.', 4.5), ('Late invoices.', 5.25)]


def s_words(t):
    f = new_frame('light')
    a = ease_out(prog(t, 3.1, 0.4))
    img = text_img('Every enquiry you miss is a lift someone else does.', F(38, 500), MUTED, 255 * a)
    paste(f, img, W / 2 - img.width / 2, 300)
    for i, (w, st) in enumerate(WORDS):
        end = WORDS[i + 1][1] - 0.2 if i + 1 < len(WORDS) else 6.15
        kinetic_word(f, w, t, st, end, W / 2, H / 2 + 40, size=190, color=ORANGE if w == 'Lost lifts.' else INK)
    return f


def s_meet(t):
    f = new_frame('light')
    settle_text(f, [('Meet ', INK), ('Craneworx Yard.', ORANGE)], W / 2, H / 2 + 20, t - 0.1, size=150)
    a = ease_out(prog(t, 0.9, 0.5))
    if a:
        img = text_img('The crane hire CRM. With an AI agent inside.', F(42, 500), MUTED, 255 * a)
        paste(f, img, W / 2 - img.width / 2, H / 2 + 80 + (1 - a) * 20)
    return f


def crm_tag(f, text, x, y, t):
    """A small slate pill that says which part of the CRM the agent is working in."""
    a = ease_out(prog(t, 0.0, 0.4))
    if a <= 0:
        return
    fnt = F(24, 600)
    w = int(fnt.getlength(text) + 74)
    im = Image.new('RGBA', (w, 46), (0, 0, 0, 0))
    d = ImageDraw.Draw(im, "RGBA")
    d.rounded_rectangle([0, 0, w - 1, 45], 23, fill=SLATE)
    d.ellipse([18, 15, 34, 31], fill=ORANGE)
    d.text((46, 23), text, font=fnt, fill=WHITE, anchor='lm')
    paste(f, im, x, y + (1 - a) * 12, a)


# --- the product: one CRM for the whole yard, real screens
SYS_MODULES = [
    ('Jobs', 'Every lift, docket and site photo', 'jobs'),
    ('Schedule', 'Cranes and crew by day, drag to move', 'board-before'),
    ('Quotes', 'Priced from your own rate card', 'quote'),
    ('Invoices', 'Signed dockets to invoice, synced to Xero', 'billing-before'),
    ('Fleet', 'Cranes, servicing and CraneSafe', 'fleet'),
    ('Crew', 'Tickets, licences and timesheets', 'crew'),
    ('Compliance', 'Checked every time a job is booked', 'compliance'),
]
SYS_START, SYS_STEP = 0.5, 0.72


def s_system(t):
    f = new_frame('light')
    d = ImageDraw.Draw(f, "RGBA")
    a = ease_out(prog(t, 0.0, 0.4))
    img = text_img('One CRM for the whole yard', F(56, 700), INK, 255 * a)
    paste(f, img, 104, 104 + (1 - a) * 20)
    img = text_img('Craneworx Yard · real demo screens, sample data', F(26, 500), MUTED, 255 * a)
    paste(f, img, 106, 184 + (1 - a) * 20)
    i = int((t - SYS_START) / SYS_STEP) if t >= SYS_START else -1
    i = min(i, len(SYS_MODULES) - 1)
    for j, (lab, desc, _) in enumerate(SYS_MODULES):
        kr = ease_out(prog(t, 0.1 + j * 0.06, 0.35))
        if kr <= 0:
            continue
        y = 270 + j * 96 + (1 - kr) * 20
        on = j == i
        if on:
            ka = ease_out(prog(t - (SYS_START + j * SYS_STEP), 0, 0.2))
            d.rounded_rectangle([96, y - 14, 690, y + 78], 14, fill=rgba(WHITE, 255 * ka))
            d.rounded_rectangle([96, y - 14, 104, y + 78], 4, fill=rgba(ORANGE, 255 * ka))
        d.text((128, y), lab, font=F(32, 700 if on else 600), fill=rgba(INK if (on or i < 0) else (120, 130, 140), 255 * kr))
        d.text((128, y + 42), desc, font=F(23, 500), fill=rgba(MUTED if on else (150, 158, 166), 255 * kr))
    wx, wy, ww = 760, 236, 1060
    if i < 0:
        win, m, _, _ = window(SYS_MODULES[0][2], ww)
        k = ease_out(prog(t, 0.1, 0.4))
        paste(f, win, wx - m, wy - m + (1 - k) * 40, k)
    else:
        lt = t - (SYS_START + i * SYS_STEP)
        k = ease_out(prog(lt, 0, 0.3))
        if i > 0 and k < 1:
            prev, m, _, _ = window(SYS_MODULES[i - 1][2], ww)
            paste(f, prev, wx - m, wy - m)
        win, m, _, _ = window(SYS_MODULES[i][2], ww)
        if i == 0:
            k = 1.0
        paste(f, win, wx - m, wy - m + (1 - k) * 36, k)
    return f


def s_does(t):
    f = new_frame('dark')
    settle_text(f, [('And a ', WHITE), ('Yard Agent', HIVIS), (' that works inside it.', WHITE)], W / 2, H / 2 + 30, t - 0.05, size=92, stagger=0.016)
    return f


# --- the spine, part 1: the enquiry is texted and qualified
SMS = [  # (who, text, time)
    ('agent', "Hi Adam, it's Craneworx. Thanks for the enquiry. How heavy is each AC unit, roughly?", 0.4),
    ('them', 'About 450 kg each', 1.3),
    ('agent', 'Thanks. How far from the truck to where they go on the roof? Any power lines?', 1.95),
    ('them', 'About 12 m. No lines, access off The Parade', 2.75),
    ('agent', 'A Franna AT-20 is free Thursday 9am. 4 hrs plus travel is $1,265 inc GST. Reply YES to lock it in.', 4.35),
    ('them', 'YES', 5.25),
]
QUAL = [  # (label, value, time ticked)
    ('Date', 'Thursday 17 Dec, morning', 0.8),
    ('Load', '2 AC units, about 450 kg each', 1.6),
    ('Reach', '12 m from the truck, single storey', 3.0),
    ('Site', 'Access off The Parade, no power lines', 3.15),
    ('Crane', 'Franna AT-20 (20 t), free Thu 9am', 3.35),
]
SMS_APPROVE = 4.0


def bubble(d, x, y, txt, mine, maxw=340, k=1.0):
    f = F(25, 500)
    lines = wrap(txt, f, maxw - 40)
    lh = 33
    bw = max(f.getlength(l) for l in lines) + 40
    bh = len(lines) * lh + 26
    bx = x - bw if mine else x
    fill = BLUE if mine else (226, 231, 237)
    fg = WHITE if mine else INK
    d.rounded_rectangle([bx, y, bx + bw, y + bh], 22, fill=rgba(fill, 255 * k))
    for i, l in enumerate(lines):
        d.text((bx + 20, y + 13 + i * lh), l, font=f, fill=rgba(fg, 255 * k))
    return bh


def bubble_h(txt, maxw=340):
    f = F(25, 500)
    return len(wrap(txt, f, maxw - 40)) * 33 + 26


def phone_sms(t, pw=500, ph=940):
    """A phone with the SMS thread between the Yard Agent and Adam."""
    m = 50
    im = Image.new('RGBA', (pw + 2 * m, ph + 2 * m), (0, 0, 0, 0))
    sh = Image.new('L', im.size, 0)
    ImageDraw.Draw(sh).rounded_rectangle([m, m + 20, m + pw, m + ph + 20], 64, fill=80)
    sh = sh.filter(ImageFilter.GaussianBlur(24))
    im = Image.composite(Image.new('RGBA', im.size, (10, 14, 18, 255)), im, sh)
    d = ImageDraw.Draw(im, "RGBA")
    d.rounded_rectangle([m, m, m + pw, m + ph], 64, fill=(22, 26, 30))
    sx0, sy0, sx1, sy1 = m + 14, m + 14, m + pw - 14, m + ph - 14
    scr = Image.new('RGBA', (sx1 - sx0, sy1 - sy0), WHITE)
    sd = ImageDraw.Draw(scr, "RGBA")
    sw, shh = scr.size
    # header
    sd.rectangle([0, 0, sw, 150], fill=(247, 248, 250))
    sd.line([0, 150, sw, 150], fill=LINE, width=2)
    sd.text((40, 30), '9:41', font=F(22, 600), fill=INK)
    sd.ellipse([sw / 2 - 30, 52, sw / 2 + 30, 112], fill=(206, 213, 221))
    sd.text((sw / 2, 82), 'AF', font=F(24, 700), fill=INK, anchor='mm')
    sd.text((sw / 2, 132), 'Adam Feretti', font=F(20, 600), fill=INK, anchor='mm')
    # messages, scrolled so the newest stays in view
    top, bottom = 170, shh - 96
    area = bottom - top
    total = 0
    items = []
    for who, txt, ts in SMS:
        k = ease_out(prog(t, ts, 0.3))
        if k <= 0:
            continue
        hgt = bubble_h(txt) + 16
        items.append((who, txt, ts, k, total))
        total += hgt * k
    # typing dots before each reply
    typing = None
    for who, txt, ts in SMS:
        if who == 'them' and ts - 0.55 <= t < ts:
            typing = ts
    if typing:
        total += 66
    off = min(0, area - total)
    content = Image.new('RGBA', (sw, area), (0, 0, 0, 0))
    cd = ImageDraw.Draw(content, "RGBA")
    for who, txt, ts, k, y in items:
        yy = y + off + (1 - k) * 30
        mine = who == 'agent'
        bubble(cd, sw - 22 if mine else 22, yy, txt, mine, k=k)
    if typing:
        yy = total - 66 + off
        cd.rounded_rectangle([22, yy, 112, yy + 50], 25, fill=(226, 231, 237))
        for j in range(3):
            ph_ = (t * 3 - j * 0.3) % 1
            r = 6 + 2 * math.sin(ph_ * math.pi * 2)
            cd.ellipse([44 + j * 23 - r, yy + 25 - r, 44 + j * 23 + r, yy + 25 + r], fill=MUTED)
    scr.alpha_composite(content, (0, top))
    # bar at the bottom: label who is replying
    sd.rectangle([0, shh - 84, sw, shh], fill=(247, 248, 250))
    sd.line([0, shh - 84, sw, shh - 84], fill=LINE, width=2)
    sd.rounded_rectangle([24, shh - 66, sw - 24, shh - 20], 23, outline=LINE, width=2, fill=WHITE)
    sd.text((48, shh - 43), 'Replies by the Yard Agent', font=F(20, 500), fill=MUTED, anchor='lm')
    mask = Image.new('L', scr.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, sw - 1, shh - 1], 52, fill=255)
    im.paste(scr, (sx0, sy0), mask)
    d.rounded_rectangle([m + pw / 2 - 70, m + 22, m + pw / 2 + 70, m + 52], 15, fill=(22, 26, 30))
    return im, m


def s_sms(t):
    f = new_frame('light')
    d = ImageDraw.Draw(f, "RGBA")
    crm_tag(f, 'Inside Craneworx Yard: Enquiries', 130, 36, t)
    # enquiry card
    k1 = back_out(prog(t, 0.0, 0.45))
    if k1 > 0:
        cw, ch = 820, 236
        card, m = shadow_card(cw, ch)
        cd = ImageDraw.Draw(card, "RGBA")
        x, y = m + 34, m + 28
        w1 = chip(cd, x, y, 'Website enquiry · today 7:12am', BLUE, BLUE_SOFT, size=22, h=38)
        kr = ease_out(prog(t, 0.45, 0.3))
        if kr > 0:
            chip(cd, x + w1 + 12, y, 'Texted back in 40 sec', mix(WHITE, OK, kr), mix(WHITE, OK_SOFT, kr), size=22, h=38)
        cd.text((x, y + 62), 'Adam Feretti', font=F(40, 700), fill=INK)
        cd.text((x + 280, y + 74), 'Feretti Builders · Rooftop plant', font=F(25, 500), fill=MUTED)
        for i, l in enumerate(wrap('"Norwood, next Thursday. 2 AC units onto a single storey roof."', F(27, 500), cw - 70)):
            cd.text((x, y + 128 + i * 36), l, font=F(27, 500), fill=(60, 72, 84))
        paste(f, card, 130 - m, 110 - m + (1 - k1) * 40, clamp(k1 * 1.4))
    # qualifying checklist
    k2 = back_out(prog(t, 0.3, 0.45))
    if k2 > 0:
        cw, ch = 820, 372
        card, m = shadow_card(cw, ch)
        cd = ImageDraw.Draw(card, "RGBA")
        x, y = m + 34, m + 26
        cd.text((x, y), 'Qualifying the lift', font=F(30, 700), fill=INK)
        done = sum(1 for q in QUAL if t >= q[2])
        cd.text((m + cw - 34, y + 4), f'{done} of {len(QUAL)}', font=F(24, 600), fill=OK if done == len(QUAL) else MUTED, anchor='ra')
        for i, (lab, val, ts) in enumerate(QUAL):
            yy = y + 70 + i * 56
            kk = ease_out(prog(t, ts, 0.3))
            tick(cd, x + 18, yy + 18, 17, kk)
            cd.text((x + 54, yy + 18), lab, font=F(26, 600), fill=INK, anchor='lm')
            if kk > 0:
                cd.text((x + 170, yy + 18 + (1 - kk) * 10), val, font=F(26, 500), fill=rgba((52, 64, 76), 255 * kk), anchor='lm')
            else:
                cd.text((x + 170, yy + 18), 'Asking…' if i > 0 else 'From the enquiry…', font=F(26, 500), fill=(170, 178, 186), anchor='lm')
        paste(f, card, 130 - m, 378 - m + (1 - k2) * 40, clamp(k2 * 1.4))
    # quote approval
    k3 = back_out(prog(t, 3.4, 0.45))
    if k3 > 0:
        cw, ch = 820, 196
        card, m = shadow_card(cw, ch)
        cd = ImageDraw.Draw(card, "RGBA")
        x, y = m + 34, m + 26
        cd.text((x, y), 'Text the quote to Adam', font=F(30, 700), fill=INK)
        chip(cd, x + 380, y - 2, '$1,265 inc GST · sample', ORANGE_DK, ORANGE_SOFT, size=22, h=38)
        if t > SMS_APPROVE + 0.05:
            done_badge(cd, x, y + 84, 520, 62, 'Approved. Demo: nothing sent', ease_out(prog(t, SMS_APPROVE + 0.05, 0.3)))
        else:
            cd.text((x, y + 50), 'Franna AT-20, Thu 17 Dec 9am, 4 hrs plus travel.', font=F(24, 500), fill=MUTED)
            button(cd, x, y + 96, 200, 60, 'Approve', True, clamp(1 - abs(t - SMS_APPROVE) / 0.12))
            button(cd, x + 216, y + 96, 160, 60, 'Edit', False)
        paste(f, card, 130 - m, 784 - m + (1 - k3) * 40, clamp(k3 * 1.4))
        if t < SMS_APPROVE + 0.9:
            cursor_click(f, t, 130 + 34 + 100, 784 + 26 + 126, SMS_APPROVE, approach=0.5)
    # the phone
    kp = ease_out(prog(t, 0.1, 0.5))
    ph, pm = phone_sms(t)
    paste(f, ph, 1380 - ph.width / 2, 70 - pm + (1 - kp) * 120, kp)
    # "booked" stamp when Adam says yes
    ks = back_out(prog(t, 5.5, 0.35))
    if ks > 0:
        st, sm = shadow_card(440, 84, 42, fill=OK)
        sd = ImageDraw.Draw(st, "RGBA")
        sd.text((sm + 220, sm + 42), 'Quote accepted · booking it', font=F(28, 700), fill=WHITE, anchor='mm')
        paste_center(f, st, 1380, 160 + (1 - clamp(ks)) * -60, clamp(ks))
    return f


# --- the spine, part 2: the job goes onto the schedule
BOARD_BOX = (10, 200, 1092, 596)       # css px of the dispatch board crop: Mon to Sat, unallocated, AT-20, MAC 25
CHIP_CSS = (739.140625, 420.09375, 158.703125, 67.890625)   # Adam's job on the board once booked (rects2.json)
BOOK_LAND = 2.2


def s_book(t):
    f = new_frame('light')
    d = ImageDraw.Draw(f, "RGBA")
    a = ease_out(prog(t, 0.0, 0.4))
    img = text_img('Booked straight into the Craneworx schedule', F(50, 700), INK, 255 * a)
    paste(f, img, 64, 46 + (1 - a) * 20)
    img = text_img('Craneworx Yard schedule · real demo screen, sample jobs', F(24, 500), MUTED, 255 * a)
    paste(f, img, 66, 112 + (1 - a) * 20)
    ww = 1500
    before, m, bar, k = window('board-before', ww, BOARD_BOX)
    after = window('board-booked', ww, BOARD_BOX)[0]
    wx, wy = 60, 160
    kw = ease_out(prog(t, 0.05, 0.45))
    xfade = ease_io(prog(t, BOOK_LAND, 0.2))
    win = before if xfade <= 0 else (after if xfade >= 1 else Image.blend(before, after, xfade))
    paste(f, win, wx - m, wy - m + (1 - kw) * 50, kw)
    # target cell on Thursday, Franna AT-20
    s = 1.5 * k
    cx0 = wx + (CHIP_CSS[0] - BOARD_BOX[0]) * s
    cy0 = wy + bar + (CHIP_CSS[1] - BOARD_BOX[1]) * s
    cw_, ch_ = CHIP_CSS[2] * s, CHIP_CSS[3] * s
    kz = prog(t, 0.6, 0.3) * (1 - prog(t, BOOK_LAND, 0.15))
    if kz > 0:
        pulse = 0.6 + 0.4 * math.sin(t * 9)
        dd = ImageDraw.Draw(f, "RGBA")
        for j in range(0, int(2 * (cw_ + ch_)), 14):
            pass
        dd.rounded_rectangle([cx0 - 4, cy0 - 4, cx0 + cw_ + 4, cy0 + ch_ + 4], 8, outline=rgba(ORANGE, 255 * kz * pulse), width=4)
        dd.rounded_rectangle([cx0, cy0, cx0 + cw_, cy0 + ch_], 6, fill=rgba(ORANGE, 40 * kz))
    # the job card, cut from the real booked board, lowered onto the cell
    if t < BOOK_LAND + 0.2:
        chipimg = crop_css('board-booked', CHIP_CSS[0] - 2, CHIP_CSS[1] - 2, CHIP_CSS[0] + CHIP_CSS[2] + 2, CHIP_CSS[1] + CHIP_CSS[3] + 2)
        chipimg = chipimg.resize((int(chipimg.width * k * 1.0), int(chipimg.height * k * 1.0)), Image.LANCZOS).convert('RGBA')
        big = 1.0 + 0.5 * (1 - ease_out(prog(t, BOOK_LAND - 0.9, 0.9)))
        ci = scaled(chipimg, big)
        sh = Image.new('RGBA', (ci.width + 40, ci.height + 40), (0, 0, 0, 0))
        shm = Image.new('L', sh.size, 0)
        ImageDraw.Draw(shm).rounded_rectangle([20, 26, 20 + ci.width, 26 + ci.height], 8, fill=110)
        shm = shm.filter(ImageFilter.GaussianBlur(10))
        sh = Image.composite(Image.new('RGBA', sh.size, (0, 0, 0, 255)), sh, shm)
        sh.alpha_composite(ci, (20, 20))
        oy = drop(t, BOOK_LAND, 1.1, 820)
        hang(f, sh, cx0 + cw_ / 2, cy0 - 20 - (ci.height - chipimg.height) / 2 + oy, t, t0=BOOK_LAND - 0.5, amp=3.0, sling_h=110, hook_s=0.8,
             lugs=(20 + ci.width * 0.12, 20 + ci.width * 0.88), alpha=1 - prog(t, BOOK_LAND, 0.2))
    # hook goes back up after landing
    if BOOK_LAND <= t < BOOK_LAND + 1.0:
        ku = ease_in(prog(t, BOOK_LAND + 0.1, 0.8))
        hy = cy0 - 20 - 110 - (64 + 22 + 48) * 0.8 - ku * 700
        dd = ImageDraw.Draw(f, "RGBA")
        lx = cx0 + cw_ / 2 + 24 * 0.8
        cable(dd, lx, 0, lx, hy, w=3)
        hook(dd, lx, hy, 0.8)
    # ring where it landed
    rp = prog(t, BOOK_LAND, 0.6)
    if 0 < rp < 1:
        dd = ImageDraw.Draw(f, "RGBA")
        g = 30 * ease_out(rp)
        dd.rounded_rectangle([cx0 - g, cy0 - g, cx0 + cw_ + g, cy0 + ch_ + g], 12, outline=rgba(OK, 255 * (1 - rp)), width=5)
    # what got booked
    facts = [('When', 'Thu 17 Dec, 9:00am'), ('Crane', 'Franna AT-20 · Tom Harding'), ('Checked', 'Tickets and clashes OK')]
    for i, (lab, val) in enumerate(facts):
        kf = back_out(prog(t, BOOK_LAND + 0.35 + i * 0.15, 0.45))
        if kf <= 0:
            continue
        cw, ch = 440, 140
        card, m2 = shadow_card(cw, ch, 20)
        cd = ImageDraw.Draw(card, "RGBA")
        tick(cd, m2 + 46, m2 + 52, 20, 1.0)
        cd.text((m2 + 82, m2 + 52), lab, font=F(24, 600), fill=MUTED, anchor='lm')
        cd.text((m2 + 30, m2 + 100), val, font=F(29, 700), fill=INK, anchor='lm')
        paste(f, card, 60 + i * 470 - m2, 840 - m2 + (1 - kf) * 40, clamp(kf * 1.4))
    return f


def s_beats(t):
    if t < 0.67:
        f = new_frame('light')
        settle_text(f, [('Texted.', INK)], W / 2, H / 2 + 50, t, size=170, stagger=0.03)
    elif t < 1.33:
        f = new_frame('dark')
        settle_text(f, [('Qualified.', WHITE)], W / 2, H / 2 + 50, t - 0.67, size=170, stagger=0.03)
    else:
        f = new_frame('light')
        settle_text(f, [('Booked.', ORANGE)], W / 2, H / 2 + 50, t - 1.33, size=170, stagger=0.03)
    return f


# --- makes more money
MONEY_PROMPT = "Invoice today's signed dockets"
MONEY_T, MONEY_CLICK = 0.35, 1.85
MONEY_APPROVE = 4.2


def s_money(t):
    f = new_frame('light')
    crm_tag(f, 'Inside Craneworx Yard: Invoices', 1000, 50, t)
    reveal = prompt_stage(f, t, MONEY_PROMPT, MONEY_T, MONEY_CLICK)
    r0 = MONEY_CLICK + 0.4
    # real invoice modal from the demo, lowered in on slings
    win, m, bar, k = window('billing-after', 800, (260, 20, 1180, 740))
    if t > r0 - 1.0:
        oy = drop(t, r0 + 0.35, 0.8, 900)
        hang(f, win, 110 + 400 + m - m, 150 - m + oy, t, t0=r0 + 0.35, amp=1.8, sling_h=90, hook_s=0.8,
             lugs=(m + 800 * 0.12, m + 800 * 0.88))
    k1 = back_out(prog(t, r0 + 0.5, 0.5))
    if k1 > 0:
        cw, ch = 820, 270
        card, m2 = shadow_card(cw, ch)
        cd = ImageDraw.Draw(card, "RGBA")
        x, y = m2 + 34, m2 + 28
        cd.text((x, y), 'Signed dockets, invoiced the same day', font=F(30, 700), fill=INK)
        cd.text((x, y + 60), '$4,104.83', font=DISP(84), fill=ORANGE)
        cd.text((x + 430, y + 92), 'inc GST', font=F(28, 600), fill=MUTED)
        cd.text((x, y + 176), '3 invoices, synced to Xero · sample figures', font=F(25, 500), fill=MUTED)
        paste(f, card, 1000 - m2 + (1 - k1) * 60, 140 - m2, clamp(k1 * 1.4))
    k2 = back_out(prog(t, r0 + 0.85, 0.5))
    if k2 > 0:
        cw, ch = 820, 290
        card, m2 = shadow_card(cw, ch)
        cd = ImageDraw.Draw(card, "RGBA")
        x, y = m2 + 34, m2 + 28
        cd.text((x, y), 'Chase overdue invoices', font=F(30, 700), fill=INK)
        chip(cd, x + 390, y - 2, '3 invoices · $13,804', RED, (252, 233, 233), size=22, h=38)
        cd.text((x, y + 58), 'A polite reminder drafted for each customer,', font=F(25, 500), fill=(60, 72, 84))
        cd.text((x, y + 92), 'with the invoice and signed docket attached.', font=F(25, 500), fill=(60, 72, 84))
        if t > MONEY_APPROVE + 0.05:
            done_badge(cd, x, y + 160, 520, 62, 'Approved. Demo: nothing sent', ease_out(prog(t, MONEY_APPROVE + 0.05, 0.3)))
        else:
            button(cd, x, y + 160, 200, 60, 'Approve', True, clamp(1 - abs(t - MONEY_APPROVE) / 0.12))
            button(cd, x + 216, y + 160, 160, 60, 'Edit', False)
        paste(f, card, 1000 - m2 + (1 - k2) * 60, 460 - m2, clamp(k2 * 1.4))
        cursor_click(f, t, 1000 + 34 + 100, 460 + 28 + 190, MONEY_APPROVE)
    reveal()
    return f


# --- saves time
TIME_PROMPT = "Sort this week's admin"
TIME_T, TIME_CLICK = 0.35, 1.7
TIME_ROWS = [
    ('Timesheets', '64.5 crew hours checked, ready for payroll'),
    ('Monday', "ETA texts drafted for all 5 of Monday's jobs"),
    ('Tickets', '2 expired tickets flagged before they get booked'),
    ('CraneSafe', 'Franna MAC 25 due in 22 days: inspection request drafted'),
    ('SWMS', '5 upcoming jobs missing a SWMS: requests drafted'),
]


def s_time(t):
    f = new_frame('light')
    crm_tag(f, 'Inside Craneworx Yard: timesheets, fleet and compliance', 140, 44, t)
    reveal = prompt_stage(f, t, TIME_PROMPT, TIME_T, TIME_CLICK)
    r0 = TIME_CLICK + 0.4
    # hours back ring
    k1 = back_out(prog(t, r0, 0.5))
    if k1 > 0:
        cw, ch = 560, 640
        card, m = shadow_card(cw, ch)
        cd = ImageDraw.Draw(card, "RGBA")
        cxr, cyr, R = m + cw / 2, m + 300, 190
        cd.text((m + cw / 2, m + 50), 'Hours back this week', font=F(32, 700), fill=INK, anchor='mm')
        cd.ellipse([cxr - R, cyr - R, cxr + R, cyr + R], outline=SOFT, width=34)
        kr = ease_io(prog(t, r0 + 0.3, 1.6))
        if kr > 0:
            cd.arc([cxr - R, cyr - R, cxr + R, cyr + R], -90, -90 + 360 * 0.79 * kr, fill=ORANGE, width=34)
        hrs = 9.5 * kr
        cd.text((cxr, cyr - 10), f'{hrs:.1f}', font=DISP(120), fill=INK, anchor='mm')
        cd.text((cxr, cyr + 74), 'hours', font=F(30, 600), fill=MUTED, anchor='mm')
        cd.text((m + cw / 2, m + 560), 'Sample figure for the demo', font=F(25, 500), fill=MUTED, anchor='mm')
        paste(f, card, 140 - m, 130 - m + (1 - k1) * 40, clamp(k1 * 1.4))
    k2 = back_out(prog(t, r0 + 0.2, 0.5))
    if k2 > 0:
        cw, ch = 1060, 640
        card, m = shadow_card(cw, ch)
        cd = ImageDraw.Draw(card, "RGBA")
        x, y = m + 40, m + 34
        cd.text((x, y), 'Done this week', font=F(32, 700), fill=INK)
        chip(cd, m + cw - 40 - 370, y - 2, 'Nothing sent without your OK', AMBER, AMBER_SOFT, size=22, h=38)
        for i, (lab, val) in enumerate(TIME_ROWS):
            ts = r0 + 0.55 + i * 0.32
            kk = ease_out(prog(t, ts, 0.3))
            yy = y + 92 + i * 104
            if i:
                cd.line([x, yy - 22, m + cw - 40, yy - 22], fill=LINE, width=2)
            tick(cd, x + 22, yy + 30, 21, kk)
            cd.text((x + 66, yy + 6), lab, font=F(24, 600), fill=ORANGE_DK)
            cd.text((x + 66, yy + 40), val, font=F(28, 500), fill=rgba(INK, 90 + 165 * kk))
        paste(f, card, 720 - m + (1 - k2) * 60, 130 - m, clamp(k2 * 1.4))
    reveal()
    return f


def s_crane(t):
    f = new_frame('dark')
    d = ImageDraw.Draw(f, "RGBA")
    d.rectangle([0, 930, W, H], fill=(22, 32, 42))
    hazard(d, 0, 930, W, 944, step=40)
    lift = ease_io(prog(t, 0.1, 1.2))
    luff = lerp(30, 42, lift)
    tx, ty = mobile_crane(d, 300, 930, 1.0, luff, lerp(0.5, 1.0, lift))
    words = 'Less admin.' if t < 1.5 else 'More lifts booked.'
    col = WHITE if t < 1.5 else HIVIS
    font = F(92, 700)
    tw = font.getlength(words)
    pw, ph = int(tw + 110), 176
    plate = Image.new('RGBA', (pw, ph), (0, 0, 0, 0))
    pd = ImageDraw.Draw(plate, "RGBA")
    pd.rounded_rectangle([0, 0, pw - 1, ph - 1], 18, fill=SLATE_2)
    pd.rounded_rectangle([0, 0, pw - 1, ph - 1], 18, outline=(80, 98, 116), width=3)
    kt = ease_out(prog(t, 1.5, 0.3)) if t >= 1.5 else 1.0
    pd.text((pw / 2, ph / 2 + 4), words, font=font, fill=rgba(col, 255 * kt), anchor='mm')
    sling = 120
    top = min(930 - ph, ty + 134 + sling + 60)
    cx = tx - 24
    hook_y = top - sling - (64 + 22 + 48)
    cable(d, tx, ty, tx, hook_y, w=4, col=(150, 160, 170))
    hang_noline(f, plate, cx, top, t, sling_h=sling, t0=0.0, amp=1.0)
    return f


def hang_noline(dst, load, cx, load_top, t, sling_h=150, t0=0.0, amp=0.0):
    """Like hang() but without the vertical cable (the crane draws its own)."""
    ang = sway(t, t0, amp) if amp else 0.0
    lw, lh = load.size
    bowl_y = load_top - sling_h
    hook_y = bowl_y - (64 + 22 + 48)
    pad = 40
    top = int(hook_y - 20)
    layer = Image.new('RGBA', (lw + 2 * pad, int(load_top + lh + pad - top)), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer, "RGBA")
    lx = layer.width / 2 + 24
    bx, by = hook(d, lx, hook_y - top, 1.0)
    for lgx in (lw * 0.14, lw * 0.86):
        cable(d, bx, by, pad + lgx, load_top - top, w=4, col=(150, 160, 170))
    layer.alpha_composite(load, (pad, int(load_top - top)))
    if abs(ang) > 0.05:
        layer = layer.rotate(ang, resample=Image.BICUBIC, center=(lx, 0))
    paste(dst, layer, cx - layer.width / 2, top)


MONTAGE = [('home', 'Today'), ('board-booked', 'Schedule'), ('enquiries', 'Enquiries'),
           ('job', 'Job record'), ('customer', 'Customers'), ('operator-phone', 'Operator app')]
SEG = 5.5 / 6


@lru_cache(None)
def phone_shot(name, w=360):
    img = screen(name)
    k = (w - 24) / img.width
    img = img.resize((w - 24, int(img.height * k)), Image.LANCZOS)
    h = img.height + 24
    m = 40
    im = Image.new('RGBA', (w + 2 * m, h + 2 * m), (0, 0, 0, 0))
    sh = Image.new('L', im.size, 0)
    ImageDraw.Draw(sh).rounded_rectangle([m, m + 18, m + w, m + h + 18], 48, fill=80)
    sh = sh.filter(ImageFilter.GaussianBlur(20))
    im = Image.composite(Image.new('RGBA', im.size, (10, 14, 18, 255)), im, sh)
    d = ImageDraw.Draw(im, "RGBA")
    d.rounded_rectangle([m, m, m + w, m + h], 48, fill=(22, 26, 30))
    mask = Image.new('L', img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, img.width - 1, img.height - 1], 38, fill=255)
    im.paste(img, (m + 12, m + 12), mask)
    return im, m


def s_montage(t):
    i = min(len(MONTAGE) - 1, int(t / SEG))
    lt = t - i * SEG
    dark = i % 2 == 1
    f = new_frame('dark' if dark else 'light')
    name, label = MONTAGE[i]
    land = 0.32
    oy = drop(lt, land, 0.32, 760)
    if name == 'operator-phone':
        img, m = phone_shot(name, 330)
        hang(f, img, 1290, 250 - m + oy, lt, t0=land, amp=2.2, sling_h=90, hook_s=0.75, lugs=(m + 330 * 0.2, m + 330 * 0.8))
    else:
        img, m, bar, k = window(name, 1080)
        hang(f, img, 1260, 250 - m + oy, lt, t0=land, amp=1.6, sling_h=90, hook_s=0.75, lugs=(m + 1080 * 0.12, m + 1080 * 0.88))
    col = WHITE if dark else INK
    kw = ease_out(prog(lt, 0.05, 0.3))
    w = text_img(label, F(88, 600), col, 255 * kw)
    paste(f, w, 140, 470 + (1 - kw) * 60)
    d = ImageDraw.Draw(f, "RGBA")
    d.text((144, 380), 'Craneworx Yard', font=F(30, 600), fill=(150, 162, 174) if dark else MUTED)
    d.text((144, 430), f'{i + 1:02d} / {len(MONTAGE):02d}', font=F(30, 600), fill=ORANGE)
    n_t = int(6 * ease_out(prog(lt, 0.15, 0.45)) + 0.5)
    hz = HIVIS if dark else ORANGE
    for j in range(n_t):
        d.rectangle([144 + j * 24, 600, 144 + j * 24 + 16, 608], fill=hz)
    return f


def s_one(t):
    f = new_frame('light')
    settle_text(f, [('Your whole yard in one CRM.', INK)], W / 2, H / 2 - 20, t, size=100, stagger=0.016)
    settle_text(f, [('With an agent that books the work.', ORANGE)], W / 2, H / 2 + 110, t - 0.8, size=84, stagger=0.014)
    return f


def s_logo(t):
    f = new_frame('light')
    d = ImageDraw.Draw(f, "RGBA")
    boom(d, -100, 250, 1300, -60, width=60, col=(214, 220, 227), lw=4)
    load, lugs, ltop = plate_load(760)
    land = 0.9
    oy = drop(t, land, 0.9, 900)
    hang(f, load, W / 2, H / 2 - 230 + oy, t, t0=land, amp=2.4, sling_h=110, lugs=lugs)
    a = ease_out(prog(t, 1.6, 0.6))
    if a:
        img = text_img('Craneworx Yard: the crane hire CRM, with an agent that answers, quotes and books.', F(36, 600), INK, 255 * a)
        paste(f, img, W / 2 - img.width / 2, H / 2 + 150 + (1 - a) * 20)
        img = text_img('Concept demo by Lumen. Sample jobs, names and figures. Nothing was sent.', F(26, 500), MUTED, 255 * a)
        paste(f, img, W / 2 - img.width / 2, H / 2 + 218 + (1 - a) * 20)
    return f


# ---------------------------------------------------------------- timeline
TIMELINE = [
    (0.0, 3.0, s_open, 'rel'),
    (3.0, 6.5, s_words, 'abs'),
    (6.5, 9.0, s_meet, 'rel'),
    (9.0, 15.0, s_system, 'rel'),
    (15.0, 16.5, s_does, 'rel'),
    (16.5, 23.0, s_sms, 'rel'),
    (23.0, 28.0, s_book, 'rel'),
    (28.0, 30.0, s_beats, 'rel'),
    (30.0, 35.0, s_money, 'rel'),
    (35.0, 40.0, s_time, 'rel'),
    (40.0, 43.0, s_crane, 'rel'),
    (43.0, 48.5, s_montage, 'rel'),
    (48.5, 51.5, s_one, 'rel'),
    (51.5, 56.0, s_logo, 'rel'),
]
# crane transitions centred on these cuts
#   stack = steel beams lowered on cables to cover the frame, then lifted off showing the next scene
#   lift  = a hazard-striped spreader beam hoisted up through the frame, the next scene below it
#   slew  = a lattice boom slewing up from the bottom left, the next scene in its sweep
TRANSITIONS = [
    (3.0, 'stack'),
    (6.5, 'slew'),
    (9.0, 'lift'),
    (15.0, 'stack'),
    (16.5, 'lift'),
    (23.0, 'slew'),
    (30.0, 'stack'),
    (35.0, 'lift'),
    (40.0, 'slew'),
    (43.0, 'stack'),
    (48.5, 'lift'),
    (51.5, 'slew'),
]
TR_DUR = {'stack': 1.0, 'lift': 0.8, 'slew': 0.8}


def scene_at(t):
    for st, en, fn, mode in TIMELINE:
        if st <= t < en or (en == DUR and t >= st):
            return fn(t if mode == 'abs' else t - st)
    return new_frame('light')


def scene_of(idx, t):
    st, en, fn, mode = TIMELINE[idx]
    return fn(t if mode == 'abs' else t - st)


_ANG = None


def slew_angle():
    global _ANG
    if _ANG is None:
        yy, xx = np.mgrid[0:H, 0:W]
        _ANG = np.degrees(np.arctan2((H + 60) - yy, xx - (-80)))
    return _ANG


def tr_lift(a_img, b_img, p):
    k = ease_io(p)
    by = int(lerp(H + 90, -260, k))
    img = a_img.copy()
    if by < H:
        img.paste(b_img.crop((0, max(0, by), W, H)), (0, max(0, by)))
    d = ImageDraw.Draw(img, "RGBA")
    bh = 64
    y0 = by - bh // 2
    # slings up to a hook, cable off the top
    hx, hy = W / 2, y0 - 330
    bx, bb = hook(d, hx + 24 * 1.4, hy, 1.4)
    for sx in (W * 0.22, W * 0.78):
        d.line([bx, bb, sx, y0], fill=(60, 70, 80), width=6)
        d.ellipse([sx - 14, y0 - 14, sx + 14, y0 + 14], outline=STEEL, width=6)
    d.line([hx + 24 * 1.4, -10, hx + 24 * 1.4, hy], fill=(60, 70, 80), width=6)
    d.rectangle([-10, y0 - 4, W + 10, y0 + bh + 4], fill=(18, 22, 26))
    hazard(d, -10, y0, W + 10, y0 + bh, step=60)
    return img


def tr_slew(a_img, b_img, p):
    k = ease_io(p)
    theta = lerp(-4, 94, k)
    mask = Image.fromarray(((slew_angle() < theta) * 255).astype('uint8'), 'L')
    img = Image.composite(b_img, a_img, mask)
    d = ImageDraw.Draw(img, "RGBA")
    px, py = -80, H + 60
    th = math.radians(theta)
    L = 2700
    tx, ty = px + math.cos(th) * L, py - math.sin(th) * L
    boom(d, px, py, tx, ty, width=90, col=HIVIS, lw=7)
    # a hook hanging from a point along the boom
    hd = 1350
    hx, hy = px + math.cos(th) * hd, py - math.sin(th) * hd
    if -100 < hx < W + 100 and -400 < hy < H:
        d.line([hx, hy, hx, hy + 220], fill=(60, 70, 80), width=5)
        hook(d, hx, hy + 220, 1.1)
    return img


def tr_stack(img, p):
    d = ImageDraw.Draw(img, "RGBA")
    n = 6
    bh = H / n
    cols = [ORANGE, SLATE_2, HIVIS, ORANGE, SLATE_2, HIVIS]
    for i in range(n):
        target = H - (i + 1) * bh
        if p < 0.5:
            k = ease_out(prog(p, i * 0.055, 0.17))
            if k <= 0:
                continue
            y = lerp(-bh - 120, target, k)
        else:
            j = n - 1 - i
            k = ease_in(prog(p, 0.5 + j * 0.055, 0.17))
            if k >= 1:
                continue
            y = lerp(target, -bh - 140, k)
        ibeam(d, -10, y, W + 10, y + bh + 1, cols[i])
        for cx in (W * 0.3, W * 0.7):
            d.line([cx, -10, cx, y], fill=(50, 58, 66), width=5)
            d.ellipse([cx - 12, y - 6, cx + 12, y + 14], fill=STEEL)
    return img


def frame(t):
    img = None
    for wt, kind in TRANSITIONS:
        if kind in ('lift', 'slew'):
            p = (t - (wt - TR_DUR[kind] / 2)) / TR_DUR[kind]
            if 0 < p < 1:
                ib = next(i for i, s in enumerate(TIMELINE) if abs(s[0] - wt) < 1e-6)
                a_img = scene_of(ib - 1, t).convert('RGB')
                b_img = scene_of(ib, t).convert('RGB')
                img = tr_lift(a_img, b_img, p) if kind == 'lift' else tr_slew(a_img, b_img, p)
    if img is None:
        img = scene_at(t).convert('RGB')
    for wt, kind in TRANSITIONS:
        if kind == 'stack':
            p = (t - (wt - TR_DUR[kind] / 2)) / TR_DUR[kind]
            if 0 < p < 1:
                img = tr_stack(img, p)
    if t < 0.25 or t > DUR - 0.6:
        k = clamp(t / 0.25) if t < 0.25 else clamp((DUR - t) / 0.6)
        img = Image.blend(Image.new('RGB', (W, H), (0, 0, 0)), img.convert('RGB'), k)
    return img.convert('RGB')


# ---------------------------------------------------------------- audio (synthesised here, no samples)
SR = 44100
def _start(fn):
    return next(st for st, _, f, _ in TIMELINE if f is fn)


T_SMS, T_BOOK, T_MONEY, T_TIME, T_MONT, T_SYS = (_start(x) for x in (s_sms, s_book, s_money, s_time, s_montage, s_system))
CLICKS = [T_SMS + SMS_APPROVE, T_MONEY + MONEY_CLICK, T_MONEY + MONEY_APPROVE, T_TIME + TIME_CLICK]
POPS = [T_SMS + ts for _, _, ts in SMS]
TICKS = ([T_SMS + q[2] for q in QUAL] + [T_TIME + TIME_CLICK + 0.4 + 0.55 + i * 0.32 for i in range(len(TIME_ROWS))]
         + [T_SYS + SYS_START + i * SYS_STEP for i in range(len(SYS_MODULES))])
LANDINGS = [1.15, T_BOOK + BOOK_LAND, T_MONEY + MONEY_CLICK + 0.4 + 0.35, 51.5 + 0.9] + [T_MONT + i * SEG + 0.32 for i in range(len(MONTAGE))]


def audio(path):
    n = int(SR * DUR)
    L = np.zeros(n)
    R = np.zeros(n)
    tt = np.arange(n) / SR
    rng = np.random.default_rng(7)

    def add(sig, start, gain=1.0, pan=0.0):
        i0 = int(start * SR)
        if i0 >= n or i0 < 0:
            return
        sig = sig[: n - i0]
        L[i0:i0 + len(sig)] += sig * gain * (1 - max(0, pan))
        R[i0:i0 + len(sig)] += sig * gain * (1 + min(0, pan))

    def kick():
        m = int(0.32 * SR)
        x = np.arange(m) / SR
        f = 44 + 100 * np.exp(-x * 30)
        return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x * 9) * 0.9

    def hat(d=0.035):
        m = int(d * SR)
        s = np.diff(np.concatenate([[0], rng.standard_normal(m)]))
        return s * np.exp(-np.arange(m) / SR * 90) * 0.18

    def clap():
        m = int(0.18 * SR)
        s = rng.standard_normal(m)
        x = np.arange(m) / SR
        e = np.exp(-x * 22) + 0.6 * np.exp(-np.maximum(0, x - 0.012) * 40) * (x > 0.012)
        b = np.convolve(s, np.ones(6) / 6, 'same') - np.convolve(s, np.ones(40) / 40, 'same')
        return b * e * 0.5

    def clank(pitch=1.0, dur=0.35):
        """Steel on steel: inharmonic partials that ring, plus a short knock."""
        m = int(dur * SR)
        x = np.arange(m) / SR
        body = sum(a * np.sin(2 * np.pi * f0 * pitch * x) * np.exp(-x * dk) for f0, a, dk in
                   [(520, 0.5, 9), (1310, 0.4, 14), (2190, 0.3, 20), (3470, 0.18, 28)])
        s = rng.standard_normal(m)
        knock = (s - np.convolve(s, np.ones(10) / 10, 'same')) * np.exp(-x * 200) * 0.7
        return (body + knock) * 0.3

    def winch(dur=0.6, f0=180, f1=320):
        """A hydraulic winch whine rising in pitch."""
        m = int(dur * SR)
        x = np.arange(m) / SR
        fr = f0 + (f1 - f0) * (x / dur)
        ph = 2 * np.pi * np.cumsum(fr) / SR
        s = np.sin(ph) * 0.5 + 0.25 * np.sin(2 * ph) + 0.12 * np.sin(3 * ph)
        nz = np.convolve(rng.standard_normal(m), np.ones(30) / 30, 'same') * 0.4
        e = np.minimum(1, x / 0.08) * np.minimum(1, (dur - x) / 0.12)
        return (s + nz) * e * 0.22

    def thud():
        m = int(0.35 * SR)
        x = np.arange(m) / SR
        s = np.sin(2 * np.pi * (50 + 40 * np.exp(-x * 20)) * x) * np.exp(-x * 11)
        nz = np.convolve(rng.standard_normal(m), np.ones(60) / 60, 'same') * np.exp(-x * 30) * 2
        return (s + nz) * 0.6

    def pop():
        m = int(0.07 * SR)
        x = np.arange(m) / SR
        return np.sin(2 * np.pi * (1100 + 900 * x / 0.07) * x) * np.exp(-x * 60) * 0.4

    def tone(freq, dur, kind='saw', decay=None, attack=0.01):
        m = int(dur * SR)
        x = np.arange(m) / SR
        if kind == 'saw':
            s = sum(np.sin(2 * np.pi * freq * k * x) / k for k in range(1, 9))
        else:
            s = np.sin(2 * np.pi * freq * x) + 0.3 * np.sin(4 * np.pi * freq * x)
        e = np.minimum(1, x / attack) * (np.exp(-x / decay) if decay else 1)
        rel = np.minimum(1, (dur - x) / 0.05)
        return s * e * rel

    # chords per 2 s bar: Em C G D (a different key from the MM and Proven tracks)
    roots = [82.41, 65.41, 98.0, 73.42]
    chords = [[329.6, 392.0, 493.9], [261.6, 329.6, 392.0], [293.7, 392.0, 493.9], [293.7, 370.0, 440.0]]
    music_end = 51.5
    for bar in range(int(DUR / 2)):
        st = bar * 2.0
        ch = chords[bar % 4]
        g = 0.045 if st < 3 else 0.06
        if st >= 51.5:
            ch = chords[0]
        for fr in ch:
            add(tone(fr, 2.15 if st < 51.5 else 4.5, 'sine', attack=0.35), st, g, pan=0.25 if fr == ch[1] else -0.15)
        if st >= 51.5:
            break
    for b in range(int(DUR / BEAT)):
        st = b * BEAT
        if 3.0 <= st < music_end and not (40.0 <= st < 41.0):
            add(kick(), st, 0.8)
        if 6.5 <= st < music_end:
            add(hat(), st + BEAT / 2, 0.9, pan=0.3)
            if 9.0 <= st and b % 2 == 1:
                add(clap(), st, 0.55, pan=-0.1)
            if st >= 30.0:
                add(hat(0.02), st + BEAT / 4, 0.4, pan=0.4)
                add(hat(0.02), st + 3 * BEAT / 4, 0.4, pan=0.4)
    for e8 in range(int(DUR / (BEAT / 2))):
        st = e8 * BEAT / 2
        if 6.5 <= st < music_end:
            add(tone(roots[int(st / 2) % 4], 0.22, 'saw', decay=0.09), st, 0.11)
    # transitions: winch rise into the cut, a clank and a low thud on it
    for wt, kind in TRANSITIONS:
        add(winch(0.55, 160, 300 if kind != 'stack' else 260), wt - 0.5, 1.0, pan=-0.2)
        if kind == 'stack':
            for j in range(6):
                add(clank(0.9 + 0.05 * j, 0.25), wt - 0.5 + j * 0.055 + 0.15, 0.32, pan=-0.5 + j * 0.2)
        else:
            add(clank(1.0), wt, 0.45)
        add(thud(), wt, 0.55)
    for c in LANDINGS:
        add(winch(0.5, 260, 150), c - 0.55, 0.6, pan=0.2)
        add(clank(1.15, 0.3), c, 0.35)
        add(thud(), c, 0.35)
    for c in POPS:
        add(pop(), c, 0.55, pan=0.35)
    for c in TICKS:
        add(pop() * 0.6, c, 0.4, pan=-0.3)
    for c in CLICKS:
        m = int(0.03 * SR)
        x = np.arange(m) / SR
        add(np.sin(2 * np.pi * 2400 * x) * np.exp(-x * 220) * 0.5, c, 0.7)
    add(kick(), 51.5, 1.0)
    mixd = np.stack([L, R], 1)
    mixd = np.tanh(mixd * 1.6) / np.tanh(1.6)
    fade = np.minimum(1, (DUR - tt) / 1.0)[:, None]
    mixd = mixd * fade * 0.72
    pcm = (mixd * 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


# ---------------------------------------------------------------- output


def render_range(out, a, b):
    p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                          '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', out], stdin=subprocess.PIPE)
    for i in range(int(round(a * FPS)), int(round(b * FPS))):
        p.stdin.write(frame(i / FPS).tobytes())
    p.stdin.close()
    p.wait()


def _chunk(args):
    render_range(*args)
    return args[0]


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'still':
        frame(float(sys.argv[2])).save(sys.argv[3])
    elif cmd == 'audio':
        audio(sys.argv[2])
    elif cmd == 'frames':
        a, b = (float(sys.argv[3]), float(sys.argv[4])) if len(sys.argv) > 4 else (0, DUR)
        render_range(sys.argv[2], a, b)
    elif cmd == 'all':
        from multiprocessing import Pool
        out = sys.argv[2]
        tmp = os.path.join('/tmp', 'cranev')
        os.makedirs(tmp, exist_ok=True)
        n = 8
        bounds = [(os.path.join(tmp, f'part{i}.mp4'), DUR * i / n, DUR * (i + 1) / n) for i in range(n)]
        with Pool(4) as pool:
            parts = pool.map(_chunk, bounds)
        lst = os.path.join(tmp, 'list.txt')
        with open(lst, 'w') as fh:
            fh.writelines(f"file '{p}'\n" for p in parts)
        wav = os.path.join(tmp, 'music.wav')
        audio(wav)
        subprocess.check_call(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lst, '-i', wav, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out])
        print('wrote', out)
