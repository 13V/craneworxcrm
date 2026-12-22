"""Draws the signwriting the models share: the logo, hazard stripes, model names."""
from PIL import Image, ImageDraw, ImageFont
import json, os, sys
here = os.path.dirname(os.path.abspath(__file__)); W = 1024
img = Image.new('RGBA', (W, W), (0, 0, 0, 0)); uv = {}; y = 4
def place(name, im):
    global y
    img.paste(im, (4, y)); uv[name] = [4 / W, 1 - (y + im.height) / W, (4 + im.width) / W, 1 - y / W, im.height / im.width]; y += im.height + 8
def stripes(a, b, h=44, w=1016, step=52):
    s = Image.new('RGBA', (w * 2, h * 2), a); d = ImageDraw.Draw(s)
    for x in range(-h * 2, w * 2 + h * 2, step * 4): d.polygon([(x, h * 2), (x + step * 2, h * 2), (x + step * 2 + h * 2, 0), (x + h * 2, 0)], b)
    return s.resize((w, h), Image.LANCZOS)
logo = Image.open(os.path.join(here, '../src/assets/logo.webp')).convert('RGBA'); logo = logo.crop(logo.getbbox())
place('logo', logo.resize((900, round(logo.height * 900 / logo.width)), Image.LANCZOS))
place('hazard', stripes('#c4161c', '#f2b10c')); place('redwhite', stripes('#c4161c', '#f1f1ee')); place('blackyellow', stripes('#15181b', '#f2b10c'))
fp = sys.argv[1] if len(sys.argv) > 1 else '/usr/share/fonts/opentype/inter/Inter-Bold.otf'
def words(name, t, col, h=44, bg=None):
    f = ImageFont.truetype(fp, h); b = f.getbbox(t); im = Image.new('RGBA', (b[2] - b[0] + 24, h + 16), bg or (0, 0, 0, 0)); ImageDraw.Draw(im).text((12 - b[0], 4), t, font=f, fill=col); place(name, im)
for n, t in (('at20', 'AT-20'), ('mac25', 'MAC 25'), ('at40', 'AT-40'), ('t60', '60t'), ('z45', 'Z-45')): words(n, t, '#15181b')
words('web', 'www.craneworx.net.au', '#15181b', 40); words('overtake', 'DO NOT OVERTAKE TURNING VEHICLE', '#15181b', 40, '#f2b10c')
place('plate', Image.new('RGBA', (120, 40), '#e9ebe6')); words('load', '250 kg', '#15181b', 40)
assert y < W, y
img.save(sys.argv[2] if len(sys.argv) > 2 else os.path.join(here, 'atlas.png')); json.dump(uv, open(os.path.join(here, 'atlas.json'), 'w')); print(y)
