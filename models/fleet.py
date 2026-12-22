"""The Craneworx machines, modelled from the photos on craneworx.net.au."""
import math
from kit import *

lerp = lambda a, b, t: tuple(x + (y - x) * t for x, y in zip(a, b))
def arc(cx, cz, r, a0, a1, n=12): return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cz + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]

# ---------- shared parts ----------
def lug_wheel(x, y, r=0.72, w=0.5, rim='yellow'):
    """Big rough-terrain tyre with chunky angled lugs on a deep dished rim."""
    s, h = (1 if y > 0 else -1), w / 2
    with at(x, y, r):
        lathe('rubber', [(.56 * r, -h * .84), (.62 * r, -h * .96), (.78 * r, -h), (.9 * r, -h * .94), (.935 * r, -h * .8), (.945 * r, 0), (.935 * r, h * .8), (.9 * r, h * .94), (.78 * r, h), (.62 * r, h * .96), (.56 * r, h * .84)], (0, 0, 0), seg=40, closed=True)
        for q in (1, -1): lathe('rubber', [(.7 * r, h * .985), (.715 * r, h * 1.03), (.73 * r, h * .985)], (0, 0, 0), seg=40, flip=q, closed=True)
        n = 19
        for i in range(n):
            for q in (1, -1):
                a = 360 * (i + (0 if q > 0 else .5)) / n
                with at(pitch=a):
                    with at(x=r * .965, y=q * h * .52, yaw=0, roll=q * 24): cbox('rubber', 0, 0, 0, r * .085, h * 1.02, r * .135, .012)
                    with at(x=r * .885, y=q * h * .97): cbox('rubber', 0, 0, r * .04 * 1, r * .14, .035, r * .11, .008)
        lathe(rim, [(.575 * r, -h * .84), (.6 * r, -h * .9), (.6 * r, -h * .82), (.5 * r, -h * .74), (.5 * r, h * .5), (.55 * r, h * .7), (.575 * r, h * .84), (.605 * r, h * .9), (.62 * r, h * .84)], (0, 0, 0), seg=36, flip=s, closed=True)
        lathe(rim, [(.5 * r, .05), (.44 * r, .1), (.3 * r, .16), (.26 * r, .16), (0, .16)], (0, 0, 0), seg=28, flip=s)
        lathe('pale', [(.24 * r, .16), (.24 * r, .2), (.2 * r, .235), (.13 * r, .25), (0, .25)], (0, 0, 0), seg=20, flip=s)
        for i in range(10):
            a = 2 * math.pi * i / 10; bar('steel', (math.cos(a) * r * .285, s * .15, math.sin(a) * r * .285), (math.cos(a) * r * .285, s * .195, math.sin(a) * r * .285), .019, seg=6)
        bar('steel', (.5 * r * .7, s * h * .8, .3 * r), (.5 * r * .7, s * h * .98, .32 * r), .008, seg=5)

def road_wheel(x, y, r=0.5, w=0.29, dual=False, face=1):
    """Highway tyre with ribbed tread on a polished ten-stud alloy. face -1 is the hollow back of a dual pair."""
    s, h = (1 if y > 0 else -1), w / 2
    with at(x, y, r):
        g = .955 * r; rib = []
        for k in range(5):
            c = (-.72 + k * .36) * h; rib += [(g, c - .15 * h), (r * .992, c - .135 * h), (r * .992, c + .135 * h), (g, c + .15 * h)]
        lathe('rubber', [(.57 * r, -h * .8), (.64 * r, -h * .97), (.8 * r, -h), (.93 * r, -h * .93), *rib, (.93 * r, h * .93), (.8 * r, h), (.64 * r, h * .97), (.57 * r, h * .8)], (0, 0, 0), seg=36, closed=True)
        lathe('rubber', [(.72 * r, h * .985), (.735 * r, h * 1.03), (.75 * r, h * .985)], (0, 0, 0), seg=36, flip=s, closed=True)
        d = h * (.62 if face > 0 else -.2)
        lathe('alloy', [(.55 * r, -h * .8), (.55 * r, h * .5), (.565 * r, h * .82), (.6 * r, h * .9), (.615 * r, h * .84)], (0, 0, 0), seg=36, flip=s, closed=True)
        lathe('alloy', [(.55 * r, d * .6), (.5 * r, d * .8), (.42 * r, d + .012), (.3 * r, d + .02), (0, d + .02)], (0, 0, 0), seg=36, flip=s)
        for i in range(10):
            a = 2 * math.pi * i / 10; ca, sa = math.cos(a), math.sin(a)
            bar('chrome', (ca * r * .34, s * (d + .01), sa * r * .34), (ca * r * .34, s * (d + .065), sa * r * .34), .017, .012, seg=8)
            a += math.pi / 10; ca, sa = math.cos(a), math.sin(a); bar('dark', (ca * r * .455, s * (d * .8), sa * r * .455), (ca * r * .455, s * (d + .012), sa * r * .455), .03, seg=10, ch=0)
        lathe('chrome', [(.25 * r, d + .015), (.245 * r, d + .07), (.2 * r, d + .11), (.1 * r, d + .135), (0, d + .14)], (0, 0, 0), seg=20, flip=s)

def ram(p, q, r, t=.55, mat='yellow'):
    """Hydraulic ram: painted barrel, chrome rod, clevis pins."""
    m, g = lerp(p, q, t), lerp(p, q, t + .03 / max(.3, math.dist(p, q)) * 2)
    bar(mat, p, m, r, seg=20); bar('dark', lerp(p, q, t - .02), g, r * 1.12, seg=20); bar('chrome', m, q, r * .62, seg=18)
    for e in (p, q): pin('steel', *e, r * 1.05, r * 3.0); pin('chrome', *e, r * .5, r * 3.3, 12)
    d = [b - a for a, b in zip(p, q)]; o = (0, r + .02, 0)
    a, b = lerp(p, q, .06), lerp(p, q, t - .05); tube('steel', [(a[0], a[1] + o[1], a[2]), (b[0], b[1] + o[1], b[2])], .014, 6)

def beacon(x, y, z):
    lathe('dark', [(.085, 0), (.085, .03), (.07, .045)], (x, y, z), 'z', 18); lathe('amber', [(.068, .045), (.07, .11), (.055, .15), (.03, .165), (0, .168)], (x, y, z), 'z', 18)
def headlamp(x, y, z, w=.2, h=.16):
    cbox('dark', x, y, z, .07, w + .03, h + .03, .02); cbox('lens', x + .025, y, z, .05, w, h, .02, 2)
def tail(x, y, z, w=.34):
    """Tail light cluster facing back."""
    cbox('dark', x, y, z, .05, w + .03, .15, .012)
    for i, m in enumerate(('redlens', 'amber', 'lens')): cbox(m, x - .02, y + (i - 1) * w / 3 * (1 if y > 0 else -1) * -1, z, .04, w / 3 - .012, .12, .01)
def louvres(axis, a0, a1, b0, b1, c, n, out=1, mat='dark', frame='black'):
    """A vent: dark recess with angled slats. axis 'x' faces front/back, 'y' faces the sides. a = across, b = height, c = position."""
    P = (lambda a, b, d: (c + out * d, a, b)) if axis == 'x' else (lambda a, b, d: (a, c + out * d, b))
    def bx(m, a0, a1, b0, b1, d0, d1, bev=.006): p, q = P(a0, b0, d0), P(a1, b1, d1); box(m, *(v for u in zip(map(min, p, q), map(max, p, q)) for v in u), bev)
    bx(mat, a0, a1, b0, b1, 0, .008, .002); t = .03
    for q in ((a0 - t, a0, b0 - t, b1 + t), (a1, a1 + t, b0 - t, b1 + t), (a0, a1, b0 - t, b0), (a0, a1, b1, b1 + t)): bx(frame, *q, 0, .035)
    for i in range(n): z = b0 + (i + .5) * (b1 - b0) / n; bx(frame, a0, a1, z - (b1 - b0) / n * .28, z + (b1 - b0) / n * .16, .004, .03)
def grip(x, y0, z0, z1, off, mat='black', r=.014): tube(mat, [(x, y0, z0), (x, y0 + off, z0), (x, y0 + off, z1), (x, y0, z1)], r, 8, .04)
def step(x, y, z, l=.5, d=.24): 
    cbox('deck', x, y, z, l, d, .035, .008)
    for i in range(5): cbox('dark', x + (i - 2) * l / 5.4, y, z + .017, .03, d * .8, .006, 0)
def handle(x, y, z, s): cbox('dark', x, y, z, .15, .02, .07, .006); cbox('black', x, y + s * .018, z, .12, .022, .03, .006)
def latch(x, y, z): cbox('chrome', x, y, z, .05, .02, .07, .006)
def hose(pts, r=.02): tube('dark', pts, r, 7, .12)
def bolts(mat, cx, cy, cz, R, n, r=.016, h=.03): 
    for i in range(n): a = 2 * math.pi * i / n; bar(mat, (cx + R * math.cos(a), cy + R * math.sin(a), cz), (cx + R * math.cos(a), cy + R * math.sin(a), cz + h), r, seg=6, ch=0)

def seat(x, y, z):
    loft('seat', [(z, x - .2, x + .24, y, .22, .07, .05), (z + .1, x - .22, x + .27, y, .24, .08, .05), (z + .14, x - .2, x + .24, y, .21, .08, .05)], 3)
    with at(x - .2, y, z + .1, pitch=12): loft('seat', [(0, -.06, .06, 0, .21, .04, .04), (.45, -.06, .05, 0, .22, .04, .04), (.58, -.05, .03, 0, .15, .03, .03)], 3); cbox('seat', 0, 0, .69, .08, .25, .15, .03)
    cbox('dark', x, y, z - .12, .3, .3, .24, .02)

def cab(secs, side, screen, rear=None, mat='yellow', top=None, seats=(0,), wheel=None, arch=None, seams=(), top_line=None, xmid=None):
    """A cab with real window openings, glass, rubber seals and an interior. secs as in loft; side windows are x,z outlines, front and back ones y,z."""
    outer, inner = loft_bm(secs, 6), loft_bm(secs, 6, -.055); skin = Skin(outer.copy())
    xm = xmid if xmid is not None else (min(s[1] for s in secs) + max(s[2] for s in secs)) / 2
    yc = secs[0][3]; hw = max(s[4] for s in secs) + .3
    cutters = [inner] + [solid(w, yc - hw, yc + hw, 'xz', 0) for w in side]
    cutters += [solid([(yc + a, b) for a, b in screen], xm, 20, 'yz', 0)] if screen else []
    cutters += [solid([(yc + a, b) for a, b in rear], -20, xm - .2, 'yz', 0)] if rear else []
    if arch: cutters.append(solid(arch, yc - hw, yc + hw, 'xz', 0))
    shell = cut(outer, cutters)
    if top:
        (xa, za), (xb, zb) = top_line; n = Vector((-(zb - za), 0, xb - xa)).normalized()
        bmesh.ops.bisect_plane(shell, geom=shell.verts[:] + shell.edges[:] + shell.faces[:], plane_co=(xa, 0, za), plane_no=n, dist=1e-4)
        paint = lambda c: top if (c - Vector((xa, 0, za))).dot(n) > 0 else mat
    else: paint = lambda c: mat
    def pick(f):                                             # trim inside, paint outside
        c = f.calc_center_median(); d = skin.t.find_nearest(c)[3]; return 'seat' if d is not None and d > .035 else paint(c)
    put(shell, mat, pick=pick)
    zs = [p[1] for w in side for p in w] + [p[1] for p in screen or []]
    lo, hi = min(zs) - .05, max(zs) + .04
    def slab(z):                                             # cross-section at a height, for the glass
        for a, b in zip(secs, secs[1:]):
            if a[0] <= z <= b[0]: t = (z - a[0]) / (b[0] - a[0]); return (z, *(u + (v - u) * t for u, v in zip(a[1:], b[1:])))
        return (z, *secs[-1][1:])
    g = loft_bm([slab(lo)] + [s for s in secs if lo + .02 < s[0] < hi - .02] + [slab(hi)], 6, -.022)
    bmesh.ops.delete(g, geom=[f for f in g.faces if abs(f.normal.z) > .9], context='FACES'); put(g, 'glass', fix=False)
    for w in side:
        for f in 'rl': skin.line('dark', w, f, .017, off=.002)
    if screen: skin.line('dark', [(yc + a, b) for a, b in screen], 'f', .019, off=.002)
    if rear: skin.line('dark', [(yc + a, b) for a, b in rear], 'b', .015)
    for w in seams:
        for f in 'rl': skin.line('dark', w, f, .0075, off=.001)
    fx = slab(lo)[2]; sx = wheel if wheel is not None else fx - .85
    for y in seats: seat(sx, yc + y, lo - .42)
    loft('dark', [(lo - .3, fx - .5, fx - .1, yc, secs[0][4] - .1, .05, .05), (lo + .06, fx - .42, fx - .1, yc, secs[0][4] - .1, .05, .08), (lo + .12, fx - .3, fx - .14, yc, secs[0][4] - .16, .05, .05)], 3)
    with at(fx - .5, yc + seats[0], lo + .16, pitch=-28):
        lathe('dark', [(.2, -.014), (.216, 0), (.2, .014), (.184, 0)], (0, 0, 0), 'z', 22, closed=True); cbox('dark', 0, 0, 0, .06, .36, .02, .005); bar('dark', (0, 0, 0), (.02, 0, -.35), .025, seg=8)
    return skin

def mirror(x, y, z, s, arm=.2, h=.42):
    tube('dark', [(x - .1, y, z + h * .4), (x + .06, y + s * arm, z + h * .42), (x + .06, y + s * arm, z - h * .42), (x - .1, y, z - h * .4)], .014, 7, .05)
    loft('black', [(z - h / 2, x - .02, x + .08, y + s * (arm + .05), .1, .03, .012), (z + h / 2, x - .02, x + .08, y + s * (arm + .05), .1, .03, .012)], 3); cbox('chrome', x - .022, y + s * (arm + .05), z, .008, .17, h - .06, .002)
def wiper(skin, y0, z0, y1, z1):
    a, b = skin.hit((y0, z0), 'f', .02), skin.hit((y1, z1), 'f', .02)
    if a and b: bar('dark', a, b, .009, seg=6); c = lerp(a, b, .55); d = [v * .5 for v in (0, .22, .46)]; e = skin.hit((y1 - .1, z1 + .2), 'f', .012), skin.hit((y1 + .06, z1 - .24), 'f', .012); (e[0] and e[1]) and bar('black', e[0], e[1], .011, seg=6)

def boom(pivot, deg, main, stages, h, w, y=0, mats=('black',), head='white', logo=True, ext=1.0, tag=None, heel=.55):
    """Telescopic boom. stages are the lengths showing of each inner section. Returns a function giving points along it."""
    x0, z0 = pivot
    with at(x0, y, z0, pitch=deg):
        r = min(h, w) * .16
        plate('yellow', [(-heel, -h * .2), (-heel, h * .34), (-heel + .12, h * .5), (main, h * .5), (main, -h * .5), (main * .32, -h * .5), (.1, -h * .42)], -w / 2 + .012, w / 2 - .012, r=.04, bev=.045, res=1)
        for s in (1, -1):
            box('yellow', main * .3, main - .3, s * (w / 2 - .012), s * (w / 2 + .012), -h * .44, -h * .34, .008); box('yellow', .1, main - .3, s * (w / 2 - .012), s * (w / 2 + .012), h * .34, h * .42, .008)
            plate('yellow', arc(0, 0, h * .42, 0, 360, 20)[:-1], s * w / 2, s * (w / 2 + .04), bev=.01)
            if logo: L = main * .62; sign('logo', main * .62, s * (w / 2 + .006), -.02, min(L, h * .8 / UV['logo'][4]), 'r' if s < 0 else 'l')
            if tag: sign(tag, main * .16, s * (w / 2 + .006), .03, h * .55 / UV[tag][4] if h * .55 / UV[tag][4] < main * .2 else main * .2, 'r' if s < 0 else 'l')
        pin('steel', 0, 0, 0, h * .2, w + .3, 22); pin('chrome', 0, 0, 0, h * .1, w + .36, 14)
        d, k = main, 1.0
        for i, L in enumerate([0] + [q * ext for q in stages]):
            if i:
                m = mats[(i - 1) % len(mats)]; hh, ww = h * k, w * k
                bm = solid(fillet([(-ww / 2, -hh / 2), (ww / 2, -hh / 2), (ww / 2, hh / 2), (-ww / 2, hh / 2)], ww * .16, 2), d - .5, d + L, 'yz', .006); put(bm, m)
                for q in (1, -1): box('steel', d, d + L - .05, q * ww * .5 - .003, q * ww * .5 + .004, -.012, .012, 0)
                d += L
            hh, ww = h * k + .07, w * k + .07; last = i == len(stages)
            if not last:                                     # collar with red and white markers
                plate('white', [(-ww / 2, -hh / 2), (ww / 2, -hh / 2), (ww / 2, hh / 2), (-ww / 2, hh / 2)], d - .2, d + .02, 'yz', .035, .014, holes=[])
                for q in (1, -1): cbox('red', d - .14, q * (ww / 2 + .001), hh * .24, .08, .008, hh * .4, .003); cbox('red', d - .05, q * (ww / 2 + .001), -hh * .22, .08, .008, hh * .4, .003); cbox('steel', d + .01, q * ww * .28, hh * .4, .06, .07, .05, .008); cbox('steel', d + .01, q * ww * .28, -hh * .4, .06, .07, .05, .008)
            k *= .82
        k /= .82; hh, ww = h * k, w * k
        with at(d):
            for q in (1, -1):
                plate(head, [(-.25, -hh * .58), (-.25, hh * .58), (.1, hh * .78), (.36, hh * .66), (.46, .0), (.42, -hh * .85), (.16, -hh * .95)], q * (ww * .5 - .005), q * (ww * .5 + .03), r=.05, bev=.009); cbox('red', -.14, q * (ww * .5 + .031), hh * .2, .12, .008, hh * .4, .003); cbox('red', 0, q * (ww * .5 + .031), -hh * .24, .12, .008, hh * .4, .003)
            cbox(head, -.12, 0, 0, .2, ww * .98, hh * 1.1, .02)
            for px, pz, pr in ((.24, hh * .32, hh * .36), (.27, -hh * .5, hh * .33)):
                for yy in (-ww * .2, ww * .2): lathe('steel', [(pr * .3, -.035), (pr, -.035), (pr * .84, -.012), (pr * .84, .012), (pr, .035), (pr * .3, .035)], (px, yy, pz), seg=22)
                pin('chrome', px, 0, pz, pr * .22, ww + .14, 12)
        # hose reel, cable and top rails
        for q in (1, -1): tube('dark', [(.3, q * w * .3, h * .5 + .015), (main - .3, q * w * .3, h * .5 + .015)], .013, 6)
        for i in range(int(main / .7)): cbox('steel', .45 + i * .7, 0, h * .5 + .012, .05, w * .74, .02, .004)
    a = math.radians(deg); f = lambda t, o=0.0, dy=0.0: (x0 + math.cos(a) * t - math.sin(a) * o, y + dy, z0 + math.sin(a) * t + math.cos(a) * o)
    f.tip = f(d + .27, -hh * .5 - hh * .3); f.top = f(d + .24, hh * .7); f.len = d; return f

def hook(tip, drop, s=1.0, falls=2):
    x, y, z = tip; b = z - drop
    for i in range(falls): bar('rope', (x, y + (i - (falls - 1) / 2) * .1 * s, z), (x, y + (i - (falls - 1) / 2) * .1 * s, b), .011, seg=6, ch=0)
    with at(x, y, b, s=s):
        for q in (1, -1):
            plate('yellow', [(-.15, .12), (.15, .12), (.2, -.1), (.13, -.34), (-.13, -.34), (-.2, -.1)], q * .075, q * .115, r=.05, bev=.01); cbox('red', 0, q * .116, -.2, .3, .006, .06, 0)
        lathe('steel', [(.05, -.05), (.16, -.05), (.13, -.015), (.13, .015), (.16, .05), (.05, .05)], (0, 0, -.03), seg=22); pin('chrome', 0, 0, -.03, .035, .28, 12)
        bar('steel', (0, 0, -.3), (0, 0, -.5), .055, seg=14); tube('red', [(0, 0, -.48), (0, 0, -.58), (.1, 0, -.7), (.1, 0, -.82), (0, 0, -.9), (-.11, 0, -.86), (-.14, 0, -.74)], .042, 10, .09); bar('steel', (-.13, 0, -.73), (0, 0, -.56), .012, seg=6)

def outrigger(x, s, y0, reach, z, out, r=.09, pad=.34, mat='yellow', marks=True):
    """Beam, jack and float on one side. out=False is stowed."""
    y = s * (y0 + (reach if out else .02))
    if out:
        box(mat, x - .16, x + .16, *sorted((s * (y0 - .4), y)), z - .15, z + .15, .015)
        if marks:
            for q in (1, -1): sign('hazard', x + q * .163, s * (y0 + reach * .5), z, reach * .92, 'f' if q > 0 else 'b', h=.22)
    bar(mat, (x, y, z - .3), (x, y, z + .42), r + .035, seg=20); bar('steel', (x, y, z + .42), (x, y, z + .46), r + .02, seg=16)
    foot = 0 if out else z - .52
    bar('chrome', (x, y, z - .25), (x, y, foot + .1), r * .72, seg=16); bar('steel', (x, y, foot + .06), (x, y, foot + .16), r * 1.2, r * .8, seg=16); bar('dark', (x, y, foot), (x, y, foot + .06), pad, pad * .94, seg=28)

# ---------- Franna pick and carry ----------
def franna(kind, travel):
    R, Tr = .72, .99; big = kind == 'at40'; crew = kind != 'at20'; xf = 2.55; xr = [-2.35, -3.95] if big else [-2.6]; back = -5.85 if big else -4.65
    for s in (1, -1):
        lug_wheel(xf, s * Tr, R, .5); [lug_wheel(x, s * Tr, R, .5) for x in xr]
        lo, hi = sorted((s * .74, s * 1.25))
        # front guard, with the angular cut over the wheel
        plate('yellow', [(.18, .66), (.18, 1.7), (3.3, 1.7), (3.86, 1.28), (3.86, .92), (3.62, .92), (3.28, 1.47), (3.12, 1.55), (1.95, 1.55), (1.8, 1.47), (1.4, .66)], lo, hi, r=.05, bev=.018)
        plate('dark', [(1.36, .7), (1.76, 1.5), (1.93, 1.59), (3.14, 1.59), (3.32, 1.5), (3.64, .96), (3.56, .96), (3.24, 1.43), (3.1, 1.5), (1.97, 1.5), (1.84, 1.43), (1.46, .7)], s * .8 if s > 0 else s * 1.262, s * 1.262 if s > 0 else s * .8, bev=.006)
        # rear guard
        a, b = xr[0], xr[-1]
        plate('yellow', [(-.22, .64), (-.22, 1.36), (-.5, 1.73), (back, 1.73), (back - .02, .84), (b - 1.0, .84), (b - .78, 1.44), (b - .6, 1.58), (a + .62, 1.58), (a + .8, 1.46), (a + 1.3, .64)], lo, hi, r=.05, bev=.018)
        plate('dark', [(a + 1.34, .68), (a + .84, 1.5), (a + .64, 1.62), (b - .62, 1.62), (b - .82, 1.48), (b - 1.04, .86), (b - .96, .86), (b - .75, 1.4), (b - .58, 1.53), (a + .6, 1.53), (a + .76, 1.42), (a + 1.24, .68)], s * .8 if s > 0 else s * 1.262, s * 1.262 if s > 0 else s * .8, bev=.006)
        face = 'l' if s > 0 else 'r'
        if s > 0: plate('yellow', [(.32, .8), (1.05, .8), (1.4, 1.5), (.32, 1.5)], *sorted((s * 1.245, s * 1.262)), r=.05, bev=.005); latch(.95, s * 1.265, 1.2)
        sign('hazard', (a + 1.3 - .3) / 2 + .02, s * 1.256, .75, .7, face, h=.1)
        ram((-1.05, s * .42, .98), (.75, s * .42, .98), .06, .5, 'black')
        headlamp(3.86, s * 1.0, 1.12, .26, .17); cbox('amber', 3.85, s * .76, 1.12, .05, .12, .14, .012)
        tail(back - .05, s * 1.0, 1.42); cbox('dark', b - 1.02, s * 1.0, .66, .02, .46, .42, .004)
        bar('dark', (.5, s * 1.0, .72), (.5, s * 1.0, .56), .02, seg=6)
    for x in [xf, *xr]:
        bar('black', (x, -.8, R), (x, .8, R), .13, seg=16); lathe('black', [(.1, -.3), (.27, -.14), (.27, .14), (.1, .3)], (x, 0, R), seg=20)
    box('black', .2, 3.25, -.74, .74, .78, 1.62, .03); box('black', back + .1, -.25, -.74, .74, .78, 1.68, .03)
    box('yellow', .2, 3.3, -1.24, 1.24, 1.66, 1.715, .012); box('yellow', back + .02, -.5, -1.24, 1.24, 1.69, 1.74, .012)
    for i in range(9): box('deck', 2.05 + i * .13, 2.13 + i * .13, .5, 1.2, 1.715, 1.722, 0); 
    # nose, bumper, tow lugs
    plate('yellow', [(3.28, 1.7), (3.86, 1.28), (3.86, .8), (3.2, .8)], -.76, .76, r=.04, bev=.018); box('black', 3.84, 3.98, -1.22, 1.22, .72, .95, .03); sign('hazard', 3.985, 0, .835, 2.3, 'f', h=.15)
    for y in (-.32, .32): plate('black', [(3.8, .98), (4.12, 1.04), (4.12, 1.16), (3.8, 1.24)], y - .035, y + .035, r=.04)
    sign('plate', 3.866, 0, 1.12, .4, 'f')
    # articulation joint
    for z in (.92, 1.5): box('black', -.5, .5, -.34, .34, z - .06, z + .06, .02)
    bar('steel', (0, 0, .78), (0, 0, 1.66), .16, seg=24); [hose([(-.4, y, 1.55), (0, y * 1.4, 1.75), (.45, y, 1.55)], .022) for y in (-.5, -.42, .5, .42)]
    # engine hood, sloping up to the back
    H = [(-2.15 if not big else -2.7, 1.74), (-2.25 if not big else -2.8, 2.05), (back + .95, 2.68), (back + .12, 2.68), (back + .05, 1.74)]
    plate('yellow', H, -.62, .62, r=.1, bev=.05, res=2)
    louvres('x', -.5, .5, 1.85, 2.55, back + .05, 9, -1)
    for s in (1, -1): louvres('y', back + .35, back + .95, 1.95, 2.4, s * .615, 6, s); [latch(x, s * .625, 1.95) for x in (-2.75, -3.2)]
    # counterweight and rear bumper
    plate('yellow', [(back - .02, .7), (back - .34, .78), (back - .4, .95), (back - .4, 1.3), (back - .02, 1.36)], -1.24, 1.24, r=.05, bev=.03, res=1)
    sign('hazard', back - .405, 0, 1.13, 2.3, 'b', h=.2); box('black', back - .5, back - .3, -1.2, 1.2, .74, .86, .02); sign('overtake', back - .045 - .01, 0, 1.58, 1.25, 'b')
    # hydraulic tank on the right, muffler, air cleaner and rail on the left
    tx = -.72
    loft('yellow', [(1.74, tx - 1.55, tx, -.94, .3, .06, .06), (2.4, tx - 1.55, tx, -.94, .3, .06, .06), (2.48, tx - 1.47, tx - .08, -.94, .23, .05, .05)], 4)
    for x in (tx - .35, tx - 1.2): cbox('dark', x, -1.245, 1.98, .12, .02, .1, .008)
    bar('black', (tx - .3, -.94, 2.46), (tx - .3, -.94, 2.56), .07, seg=16); bar('chrome', (tx - 1.0, -1.243, 2.1), (tx - 1.0, -1.252, 2.1), .05, seg=14)
    bar('alloy', (-1.7, .92, 1.85), (-1.7, .92, 2.62), .15, seg=24); [bar('steel', (-1.7, .92, z), (-1.7, .92, z + .03), .158, seg=24) for z in (1.86, 2.1, 2.34, 2.58)]; tube('chrome', [(-1.7, .92, 2.6), (-1.7, .92, 3.0), (-1.86, .92, 3.1)], .05, 12, .1)
    bar('black', (-3.35, .95, 2.02), (-2.65, .95, 2.02), .17, seg=22); bar('black', (-2.95, .95, 2.18), (-2.95, .95, 2.42), .06, seg=14); lathe('black', [(.11, 0), (.12, .06), (.05, .1), (0, .11)], (-2.95, .95, 2.4), 'z', 16); [cbox('steel', x, .95, 1.86, .05, .34, .26, .01) for x in (-2.8, -3.2)]
    rx = back + .12
    tube('yellow', [(-.72, 1.18, 1.72), (-.95, 1.18, 2.62), (rx, 1.18, 2.62), (rx, 1.18, 1.72)], .022, 8, .12); tube('yellow', [(-.83, 1.18, 2.17), (rx, 1.18, 2.17)], .018, 7)
    for x in (-1.9, -3.0): tube('yellow', [(x, 1.18, 1.72), (x, 1.18, 2.62)], .02, 7)
    [cbox('deck', .44, 1.3, z, .4, .16, .03, .006) for z in (.7, 1.02, 1.34)]
    beacon(back + .3, -.35, 2.68); headlamp(back + .2, .4, 2.76, .16, .1)
    # cab on the right-hand side
    x0 = .28 if crew else .72; Y, hw = -.7, .54
    S = [(.9, x0, 1.42, Y, hw, .05, .05), (1.1, x0, 1.55, Y, hw, .06, .06), (1.74, x0, 1.98, Y, hw, .1, .06), (1.98, x0, 2.02, Y, hw, .12, .06), (2.78, x0 + .04, 1.66, Y, hw - .035, .12, .07), (2.93, x0 + .08, 1.56, Y, hw - .07, .12, .08), (2.985, x0 + .2, 1.42, Y, hw - .17, .1, .08)]
    door = [(1.06, 1.98), (1.86, 1.98), (1.58, 2.74), (1.06, 2.74)]; first = [(x0 + .1, 1.98), (.94, 1.98), (.94, 2.74), (x0 + .13, 2.74)]
    win = [fillet(door, .07)] + ([fillet(first, .07)] if crew else [])
    seams = [fillet([(1.0, 1.74), (1.9, 1.74), (1.94, 1.93), (1.63, 2.82), (1.0, 2.82)], .06)] + ([fillet([(x0 + .05, 1.74), (.97, 1.74), (.97, 2.82), (x0 + .08, 2.82)], .06)] if crew else [])
    sk = cab(S, win, fillet([(-.44, 2.02), (.44, 2.02), (.41, 2.76), (-.41, 2.76)], .08), fillet([(-.4, 2.05), (.4, 2.05), (.38, 2.7), (-.38, 2.7)], .07), seams=seams, seats=(0,), wheel=1.12)
    handle(1.12, -1.262, 1.6, -1); crew and handle(.86, -1.262, 1.6, -1)
    tube('dark', [(x0 + .06, -1.25, 1.69), (x0 + .06, -1.25, .84), (1.32, -1.25, .84), (1.66, -1.25, 1.69)], .008, 6, .05); crew and tube('dark', [(.985, -1.25, 1.69), (.985, -1.25, .84)], .008, 6)
    sign('logo', .86 if crew else 1.03, -1.257, 1.32, .98 if crew else .6, 'r'); mirror(1.86, Y - hw, 2.28, -1, .16, .36); wiper(sk, Y - .1, 2.02, Y + .12, 2.4); grip(1.0, Y - hw, 2.05, 2.55, -.05); beacon(1.0, Y, 2.98)
    step(1.0, -1.32, .62, .8, .2); [bar('black', (x, -1.3, .64), (x, -1.18, .95), .016, seg=6) for x in (.65, 1.35)]
    for y in (-.22, .22): headlamp(1.5, Y + y, 3.0, .15, .09)
    # boom, its tower and lift ram
    by, pv = .3, (-1.0, 2.5)
    for y in (by - .33, by + .33): plate('yellow', [(.95, 1.68), (-.05, 1.68), (-1.22, 2.36), (-1.24, 2.64), (-.98, 2.76), (-.72, 2.6), (.3, 1.98)], y - .035, y + .035, r=.08, bev=.012)
    box('black', -.35, .5, by - .3, by + .3, 1.7, 1.95, .03)
    f = boom(pv, 6 if travel else 21, 5.3 if not big else 5.9, [1.9, 1.5] if not travel else [.12, .1], .56, .42, by, tag=kind, heel=.45)
    ram((2.2, by, 1.86), f(3.55, -.36), .125, .62 if travel else .55); [plate('yellow', [(1.98, 1.7), (2.42, 1.7), (2.32, 1.98), (2.08, 1.98)], by + q * .2 - .025, by + q * .2 + .025, r=.05) for q in (1, -1)]
    [plate('yellow', [(f(t, -.26)[0], f(t, -.26)[2]) for t in (3.3, 3.85)] + [(f(3.55, -.46)[0], f(3.55, -.46)[2])], by + q * .18 - .02, by + q * .18 + .02, r=.03) for q in (1, -1)]
    wx, _, wz = f(-.25, -.42); lathe('black', [(.1, -.2), (.27, -.2), (.27, -.17), (.19, -.16), (.19, .16), (.27, .17), (.27, .2), (.1, .2)], (wx, by, wz), seg=26); lathe('rope', [(.1, -.15), (.23, -.15), (.23, .15), (.1, .15)], (wx, by, wz), seg=26)
    hose([(-.3, by - .25, 1.8), (-.7, by - .28, 2.25), f(.5, -.2, -.24), f(1.6, -.25, -.24)], .02)
    hook(f.tip, .22 if travel else 1.25, .95)

# ---------- eight-wheel flat-top with folding crane ----------
def truck(travel):
    R = .51; front, back = (3.62, 1.72), (-2.55, -3.86)
    for s in (1, -1):
        for x in front: road_wheel(x, s * 1.06, R, .31)
        for x in back: road_wheel(x, s * 1.08, R, .28); road_wheel(x, s * .75, R, .28, face=-1)
        box('black', -5.0, 4.5, *sorted((s * .38, s * .46)), .82, 1.08, .01)
        for x in (1.72, *back):                              # polished mudguards
            a = arc(x, R, R + .1, 12, 168, 14); b = arc(x, R, R + .085, 168, 12, 14); plate('alloy', a + b, *sorted((s * .6 if x < 0 else s * .88, s * 1.25)), bev=.003); cbox('dark', x - R - .14, s * .95, .5, .015, .5, .5, .003)
        # stainless toolboxes and air tanks
        for x0, x1, m in ((-1.72, -.95, 'alloy'), (-.9, -.05, 'alloy')):
            box(m, x0, x1, *sorted((s * .72, s * 1.22)), .5, .98, .02); box('alloy', x0 + .03, x1 - .03, *sorted((s * 1.215, s * 1.232)), .53, .95, .008); [latch(x, s * 1.24, .72) for x in (x0 + .2, x1 - .2)]
        # tray side rail with tie-down slots
        n = 13; x0, x1 = -5.35, 1.0; W = (x1 - x0) / n
        plate('yellow', [(x0, 1.13), (x1, 1.13), (x1, 1.4), (x0, 1.4)], *sorted((s * 1.2, s * 1.255)), r=.02, bev=.008, holes=[fillet([(x0 + i * W + .09, 1.165), (x0 + (i + 1) * W - .09, 1.165), (x0 + (i + 1) * W - .09, 1.255), (x0 + i * W + .09, 1.255)], .03, 2) for i in range(n)])
        box('dark', x0 + .02, x1 - .02, *sorted((s * 1.13, s * 1.2)), 1.13, 1.38, .005)
        for i in range(5): cbox('amber', -4.7 + i * 1.3, s * 1.258, 1.33, .1, .02, .04, .006)
        sign('web', -2.9, s * 1.259, 1.335, 1.15, 'l' if s > 0 else 'r', h=.085)
        tail(-5.42, s * .93, .92, .42); cbox('dark', -5.38, s * .93, 1.08, .04, .4, .2, .01)
        bar('alloy', (.72, s * .6, .72), (.72, s * 1.2, .72), .16, seg=24)
    for i in range(7): box('black', 3.0 - i * 1.25, 3.1 - i * 1.25, -.4, .4, .86, 1.04, .008)
    for x in front: bar('black', (x, -.95, R), (x, .95, R), .07, seg=12)
    for x in back: bar('black', (x, -.7, R), (x, .7, R), .12, seg=16); lathe('black', [(.08, -.28), (.24, -.12), (.24, .12), (.08, .28)], (x, 0, R), seg=20)
    bar('steel', (2.2, 0, .8), (-2.4, 0, .6), .05, seg=12); bar('steel', (-2.6, 0, .6), (-3.8, 0, .55), .045, seg=12)
    # deck: checker plate with cross ribs, headboard
    box('deck', -5.4, 1.0, -1.21, 1.21, 1.33, 1.392, .006)
    for i in range(21): box('steel', -5.25 + i * .3, -5.225 + i * .3, -1.15, 1.15, 1.39, 1.4, 0)
    for y in (-.7, 0, .7): box('steel', -5.3, .9, y - .05, y + .05, 1.39, 1.405, 0)
    box('yellow', -5.46, -5.38, -1.25, 1.25, 1.12, 1.4, .012); sign('redwhite', -5.465, 0, 1.26, 2.3, 'b', h=.13); box('black', -5.44, -5.34, -1.2, 1.2, .55, .7, .015); sign('hazard', -5.445, 0, .625, 2.2, 'b', h=.1); sign('plate', -5.445, 0, .92, .4, 'b')
    for s in (1, -1): bar('black', (-5.38, s * .5, .62), (-5.1, s * .42, .95), .03, seg=8)
    tube('yellow', [(.95, -1.18, 1.36), (.95, -1.18, 2.42), (.95, 1.18, 2.42), (.95, 1.18, 1.36)], .04, 10, .14); tube('yellow', [(.95, -1.18, 1.9), (.95, 1.18, 1.9)], .028, 8)
    for i in range(1, 8): tube('yellow', [(.95, -1.18 + i * .295, 1.38), (.95, -1.18 + i * .295, 2.4)], .014, 6)
    # cab
    S = [(.98, 2.62, 4.72, 0, 1.2, .16, .06), (1.35, 2.6, 4.79, 0, 1.225, .2, .07), (1.92, 2.6, 4.78, 0, 1.225, .26, .08), (2.1, 2.6, 4.73, 0, 1.22, .28, .08), (2.8, 2.63, 4.43, 0, 1.15, .28, .1), (2.96, 2.68, 4.3, 0, 1.09, .27, .12), (3.05, 2.8, 4.1, 0, .95, .25, .14), (3.08, 3.0, 3.9, 0, .75, .2, .14)]
    win = fillet([(3.02, 2.06), (4.3, 1.94), (4.36, 2.06), (4.16, 2.76), (3.02, 2.76)], .09)
    arch_ = arc(3.62, R, .72, -10, 190, 18)
    sk = cab(S, [win], fillet([(-1.0, 2.02), (1.0, 2.02), (.95, 2.8), (-.95, 2.8)], .14), None, 'yellow', 'grey', (-.58, .58), 3.7, arch_, [fillet([(2.93, 1.25), (4.02, 1.25), (4.4, 1.1), (4.46, 1.9), (4.22, 2.84), (2.93, 2.84)], .09)], ((2.6, 2.02), (4.8, 1.72)))
    for s in (1, -1):
        a, b = arc(3.62, R, .78, 2, 178, 20), arc(3.62, R, .69, 178, 2, 20); plate('black', a + b, *sorted((s * .75, s * 1.262)), bev=.014)
        f = 'l' if s > 0 else 'r'; sk.sign('logo', 3.5, 1.78, 1.32, f, tilt=6 * s * -1); sk.sign('web', 3.56, 1.46, .92, f, tilt=0)
        handle(3.08, s * 1.232, 1.62, s); mirror(4.42, s * 1.18, 2.35, s, .2, .5); grip(2.8, s * 1.19, 1.5, 2.5, s * .05)
        box('black', 4.05, 4.62, *sorted((s * .92, s * 1.2)), .42, .95, .03); [step(4.32, s * 1.1, z, .5, .24) for z in (.42, .7)]
        # bumper corner with lamps
        cbox('dark', 4.92, s * .93, .72, .06, .42, .3, .03); headlamp(4.93, s * .93, .76, .34, .17); cbox('amber', 4.935, s * .93, .625, .05, .34, .05, .008); cbox('amber', 4.74, s * 1.215, 1.12, .12, .02, .05, .006); bar('lens', (4.93, s * .56, .58), (4.965, s * .56, .58), .06, seg=16)
    loft('yellow', [(.42, 4.45, 4.9, 0, 1.18, .1, .04), (.52, 4.45, 4.95, 0, 1.22, .13, .04), (.92, 4.45, 4.95, 0, 1.22, .13, .04), (.98, 4.45, 4.88, 0, 1.18, .12, .04)], 6)
    louvres('x', -.72, .72, 1.12, 1.64, 4.795, 5, 1); box('chrome', 4.79, 4.825, -.74, .74, 1.7, 1.73, .006); louvres('x', -.45, .45, .56, .8, 4.955, 3, 1); sign('plate', 4.985, 0, .68, .42, 'f')
    wiper(sk, -.75, 2.0, -.35, 2.3); wiper(sk, .15, 2.0, .5, 2.3)
    plate('black', [(4.36, 2.86), (4.5, 2.82), (4.52, 2.85), (4.34, 2.96)], -.98, .98, r=.03, bev=.008)
    box('grey', 3.5, 3.74, -.62, .62, 3.06, 3.12, .02); beacon(3.62, .52, 3.11); beacon(3.62, -.52, 3.11); [bar('chrome', (3.3, y, 3.14), (3.75, y, 3.14), .025, .06, seg=14) for y in (-.15, .15)]; tube('dark', [(3.0, .95, 3.0), (2.8, .98, 3.75)], .007, 5)
    bar('black', (2.44, .98, .9), (2.44, .98, 2.2), .1, seg=20); tube('chrome', [(2.44, .98, 2.18), (2.44, .98, 3.0), (2.32, .98, 3.12)], .055, 12, .1); bar('black', (2.42, -.95, 1.3), (2.42, -.95, 2.5), .13, seg=18)
    # folding crane between cab and tray
    cx = 1.72; Yc = 'yellow'
    box('black', cx - .3, cx + .3, -1.2, 1.2, 1.12, 1.4, .03); loft(Yc, [(1.38, cx - .36, cx + .36, 0, .42, .08, .08), (1.72, cx - .28, cx + .28, 0, .3, .1, .1)], 4)
    lathe('black', [(.3, 0), (.3, .12), (.25, .14)], (cx, 0, 1.7), 'z', 28); bolts('chrome', cx, 0, 1.8, .27, 14, .014, .03)
    loft(Yc, [(1.8, cx - .24, cx + .24, 0, .23, .1, .1), (2.6, cx - .19, cx + .19, 0, .19, .08, .08), (3.05, cx - .2, cx + .2, 0, .2, .08, .08)], 5)
    for s in (1, -1): outrigger(cx, s, 1.16, 1.0, 1.24, not travel, .06, .2)
    p = [(cx, 3.0), (.05, 3.28), (1.35, 2.2)] if travel else [(cx, 3.0), (-.75, 4.75), (-3.35, 4.3)]
    def arm(a, b, h0, h1, w, m, over=.22):
        L = math.dist(a, b); an = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
        with at(a[0], 0, a[1], pitch=an): plate(m, [(-over, -h0 * .45), (-over, h0 * .45), (L * .3, h0 * .62), (L + over, h1 * .5), (L + over, -h1 * .5), (L * .35, -h0 * .5)], -w / 2, w / 2, r=.07, bev=.025, res=1); [sign('logo', L * .52, s * (w / 2 + .005), .02, min(L * .6, 1.25), 'l' if s > 0 else 'r', flip=abs(an) > 90) for s in (1, -1)] if L > 2 else None
        return L, an
    arm(p[0], p[1], .4, .32, .28, Yc); L2, an = arm(p[1], p[2], .34, .27, .24, Yc)
    for x, z in p[:2]:
        pin('black', x, 0, z, .2, .36, 26); pin('chrome', x, 0, z, .07, .44, 14)
        for s in (1, -1): plate(Yc, arc(x, z, .25, 0, 360, 22)[:-1], s * .15, s * .185, bev=.01)
    ram((cx - .3, 0, 2.05), tuple(v for v in (lerp(p[0], p[1], .52)[0], 0, lerp(p[0], p[1], .52)[1] - .2)), .085, .55, 'black')
    q1, q2 = lerp(p[0], p[1], .4), lerp(p[1], p[2], .28); sg = -1 if travel else 1; ram((q1[0], 0, q1[1] + .3), (q2[0], 0, q2[1] + (.0 if travel else .26)), .07, .55, 'black')
    with at(p[1][0], 0, p[1][1], pitch=an):
        if not travel:
            k = L2
            for i, L in enumerate((.95, .8)): w = .19 - i * .04; box('black' if i % 2 else 'grey', k - .4, k + L, -w / 2, w / 2, -w * .6, w * .6, .015); box('black', k + L - .06, k + L + .02, -w * .62, w * .62, -w * .75, w * .75, .012); k += L
        hose([(-.1, .16, .1), (.6, .17, .18), (L2 * .8, .15, .14)], .016); hose([(-.1, .19, .05), (.6, .2, .13), (L2 * .8, .18, .09)], .016)
    if not travel: a = math.radians(an); hook((p[1][0] + math.cos(a) * (k - .02), 0, p[1][1] + math.sin(a) * (k - .02) - .1), .7, .7, 1)
    hose([(cx + .1, .22, 1.8), (cx + .28, .24, 2.4), (cx + .05, .2, 3.05), (cx - .5, .16, 3.4)], .018)
    box('black', cx - .1, cx + .2, .5, .95, 1.4, 1.75, .02); [bar('chrome', (cx - .05 + i * .05, .75, 1.75), (cx - .07 + i * .05, .78, 1.95), .008, seg=5) or bar('red', (cx - .07 + i * .05, .78, 1.94), (cx - .072 + i * .05, .784, 1.98), .016, seg=8) for i in range(5)]

# ---------- 60 tonne all-terrain ----------
def allterrain(travel):
    R = .69; ax = (3.75, 2.1, -2.55, -4.2)
    for s in (1, -1):
        for x in ax:
            lug_wheel(x, s * 1.06, R, .46, 'white')
        lo, hi = sorted((s * .8, s * 1.32)); f = 'l' if s > 0 else 'r'
        def skirt(x0, x1, z0=1.18, z1=1.62): box('white', x0, x1, lo, hi, z0, z1, .02)
        # white side bodies with arches over each axle pair
        for a, b in ((ax[0], ax[1]), (ax[2], ax[3])):
            plate('white', [(a + .98, 1.02), (a + .92, 1.62), (b - .92, 1.62), (b - .98, 1.02), (b - .82, 1.02), (b - .66, 1.36), (b - .5, 1.48), (a + .5, 1.48), (a + .66, 1.36), (a + .82, 1.02)], lo, hi, r=.05, bev=.014); plate('dark', [(a + .8, 1.03), (a + .64, 1.33), (a + .49, 1.45), (b - .49, 1.45), (b - .64, 1.33), (b - .8, 1.03), (b - .86, 1.05), (b - .68, 1.38), (b - .52, 1.5), (a + .52, 1.5), (a + .68, 1.38), (a + .86, 1.05)], *sorted((s * .84, s * 1.33)), bev=.004)
        skirt(-1.55, 1.1, .74); [plate('white', [(x, .8), (x + .78, .8), (x + .78, 1.56), (x, 1.56)], *sorted((s * 1.318, s * 1.334)), r=.04, bev=.005) for x in (-1.48, -.62, .24)]; [latch(x, s * 1.338, 1.2) for x in (-.8, .06, .92)]
        sign('logo', -.22, s * 1.34, 1.2, 1.5, f); skirt(-5.9, -5.16, .9); sign('hazard', -2.9, s * 1.324, 1.55, 3.0, f, h=.1)
        for x in (1.42, -5.55): outrigger(x, s, 1.22, 1.7, 1.12, not travel, .1, .36)
        tail(-5.98, s * 1.05, 1.36, .44); [cbox('amber', x, s * 1.33, 1.08, .1, .02, .05, .006) for x in (-5.6, -1.4)]
        [step(4.95, s * 1.36, z, .5, .2) for z in (.55, .85)]
    for x in ax: bar('black', (x, -.85, R), (x, .85, R), .13, seg=14); lathe('black', [(.1, -.3), (.26, -.13), (.26, .13), (.1, .3)], (x, 0, R), seg=18)
    box('black', -5.9, 4.7, -.72, .72, .82, 1.6, .03); box('white', -5.95, 4.1, -1.32, 1.32, 1.6, 1.68, .015)
    for i in range(12): box('deck', -5.8 + i * .16, -5.68 + i * .16, -1.2, 1.2, 1.68, 1.688, 0)
    for x in (1.42, -5.55): box('yellow', x - .26, x + .26, -1.33, 1.33, .9, 1.34, .02)
    box('white', -6.0, -5.86, -1.32, 1.32, .72, 1.6, .02); sign('hazard', -6.005, 0, .85, 2.5, 'b', h=.2); sign('overtake', -6.005, 0, 1.12, 1.3, 'b'); sign('plate', -6.005, 0, 1.4, .42, 'b')
    # low driving cab
    S = [(.62, 4.42, 6.12, 0, 1.24, .2, .06), (.95, 4.4, 6.22, 0, 1.3, .26, .06), (1.6, 4.4, 6.2, 0, 1.31, .3, .06), (1.76, 4.4, 6.15, 0, 1.3, .32, .06), (2.42, 4.44, 5.78, 0, 1.22, .3, .08), (2.56, 4.5, 5.62, 0, 1.15, .28, .1), (2.62, 4.62, 5.45, 0, 1.0, .24, .1)]
    sk = cab(S, [fillet([(4.62, 1.7), (5.68, 1.7), (5.72, 1.78), (5.5, 2.4), (4.62, 2.4)], .08)], fillet([(-1.08, 1.68), (1.08, 1.68), (1.0, 2.44), (-1.0, 2.44)], .13), None, 'yellow', None, (-.62, .62), 5.05, None, [fillet([(4.54, .85), (5.72, .85), (5.82, 1.62), (5.56, 2.48), (4.54, 2.48)], .08)])
    for s in (1, -1): handle(4.72, s * 1.318, 1.42, s); mirror(5.78, s * 1.26, 2.05, s, .2, .44); headlamp(6.2, s * .92, .92, .36, .18); cbox('amber', 6.2, s * .62, .92, .06, .12, .16, .01); sk.sign('t60', 5.15, 1.25, .62, 'l' if s > 0 else 'r')
    loft('black', [(.42, 5.6, 6.2, 0, 1.24, .2, .05), (.52, 5.6, 6.3, 0, 1.3, .26, .05), (.72, 5.6, 6.3, 0, 1.3, .26, .05), (.76, 5.6, 6.24, 0, 1.26, .24, .05)], 6); sign('hazard', 6.306, 0, .62, 1.9, 'f', h=.13); louvres('x', -.5, .5, 1.02, 1.36, 6.2, 4, 1); sk.sign('logo', 0, 1.52, 1.0, 'f'); wiper(sk, -.8, 1.68, -.4, 1.96); wiper(sk, .1, 1.68, .5, 1.96)
    loft('white', [(1.66, 2.75, 4.3, 0, 1.2, .1, .1), (2.2, 2.8, 4.28, 0, 1.18, .12, .12), (2.3, 2.9, 4.18, 0, 1.08, .1, .1)], 4); [louvres('y', 3.0, 4.05, 1.8, 2.12, s * 1.19, 5, s) for s in (1, -1)]; bar('alloy', (2.6, .95, 1.7), (2.6, .95, 2.4), .13, seg=22); tube('chrome', [(2.6, .95, 2.4), (2.6, .95, 2.75), (2.48, .95, 2.85)], .06, 12, .1)
    [beacon(4.75, y, 2.62) for y in (-.8, .8)]
    # slewing upper
    with at(-1.15):
        lathe('steel', [(1.02, 0), (1.02, .22), (.9, .24)], (0, 0, 1.68), 'z', 44); lathe('black', [(1.1, 0), (1.1, .07), (1.0, .08)], (0, 0, 1.68), 'z', 44); bolts('chrome', 0, 0, 1.75, 1.05, 32, .016, .03)
        plate('yellow', [(-3.0, 1.98), (1.5, 1.98), (1.72, 2.1), (1.72, 2.26), (-3.0, 2.34)], -1.14, 1.14, r=.05, bev=.02)
        for y in (-.4, .4): plate('yellow', [(-2.75, 2.3), (.95, 2.28), (.6, 2.62), (-1.6, 3.35), (-2.0, 3.62), (-2.45, 3.62), (-2.75, 3.3)], y - .05, y + .05, r=.12, bev=.014, holes=[fillet([(-2.35, 2.55), (-1.4, 2.55), (-1.5, 2.95), (-2.35, 3.15)], .1)])
        loft('yellow', [(2.3, -2.3, .5, .82, .32, .08, .08), (3.0, -2.3, .5, .82, .32, .1, .1), (3.1, -2.2, .4, .82, .23, .08, .08)], 4); louvres('y', -2.05, -.9, 2.5, 2.92, 1.14, 6, 1); sign('logo', -.2, 1.146, 2.7, 1.1, 'l')
        loft('yellow', [(2.3, -2.3, -.35, -.82, .32, .08, .08), (2.85, -2.3, -.35, -.82, .32, .1, .1), (2.94, -2.2, -.45, -.82, .23, .08, .08)], 4); [cbox('dark', x, -1.145, 2.6, .1, .015, .08, .006) for x in (-1.9, -1.0)]
        for i in range(4): loft('yellow' if i < 3 else 'white', [(2.0 + i * .34, -3.95, -2.98, 0, 1.3, .06, .2), (2.31 + i * .34, -3.95, -2.98, 0, 1.3, .06, .2)], 5)
        sign('hazard', -3.955, 0, 2.17, 2.0, 'b', h=.22); [cbox('redlens', -3.95, s * .9, 2.55, .04, .2, .1, .01) for s in (1, -1)]; [plate('steel', arc(-3.45, 3.36, .13, 0, 180, 8) + arc(-3.45, 3.36, .07, 180, 0, 8), y - .03, y + .03, bev=.006) for y in (-.9, .9)]
        lathe('black', [(.15, -.42), (.4, -.42), (.4, -.38), (.26, -.37), (.26, .37), (.4, .38), (.4, .42), (.15, .42)], (-2.98, 0, 3.72), seg=30); lathe('rope', [(.2, -.36), (.33, -.36), (.33, .36), (.2, .36)], (-2.98, 0, 3.72), seg=30); box('black', -3.3, -2.7, -.5, .5, 3.3, 3.45, .02)
        tube('yellow', [(.4, 1.1, 3.05), (.4, 1.1, 3.75), (-2.2, 1.1, 3.75), (-2.2, 1.1, 3.05)], .02, 8, .1); tube('yellow', [(.4, 1.1, 3.42), (-2.2, 1.1, 3.42)], .016, 7); tube('yellow', [(-.9, 1.1, 3.05), (-.9, 1.1, 3.75)], .018, 7)
        # operator's cab
        S = [(2.02, .35, 1.75, -.88, .43, .08, .06), (2.3, .3, 1.98, -.88, .45, .12, .07), (2.75, .3, 2.08, -.88, .45, .14, .07), (3.5, .32, 1.68, -.88, .43, .14, .1), (3.64, .4, 1.56, -.88, .38, .12, .1), (3.69, .5, 1.4, -.88, .28, .1, .1)]
        sk = cab(S, [fillet([(.98, 2.42), (1.86, 2.42), (1.92, 2.7), (1.6, 3.44), (.98, 3.44)], .08), fillet([(.42, 2.75), (.88, 2.75), (.88, 3.44), (.42, 3.44)], .07)], fillet([(-.34, 2.42), (.34, 2.42), (.33, 3.46), (-.33, 3.46)], .08), None, 'yellow', 'white', (0,), 1.05, None, [fillet([(.93, 2.12), (1.72, 2.12), (1.93, 2.4), (1.98, 2.72), (1.66, 3.5), (.93, 3.5)], .07)], ((0, 3.55), (2, 3.55)))
        handle(1.05, -1.342, 2.3, -1); mirror(1.8, -1.3, 2.95, -1, .14, .34); wiper(sk, -.95, 2.46, -.75, 2.8); [headlamp(1.45, -.88 + y, 3.72, .15, .09) for y in (-.2, .2)]; beacon(.8, -.88, 3.68); step(1.2, -1.42, 1.95, .7, .2)
        f = boom((-2.2, 3.3), 2.5 if travel else 27, 8.6, [.14, .12, .1] if travel else [3.2, 2.8, 2.4], .82, .62, 0, mats=('white', 'white', 'pale'), head='yellow', heel=.6)
        ram((.95, 0, 2.42), f(4.6, -.52), .17, .6 if travel else .52); [plate('yellow', [(f(t, o)[0], f(t, o)[2]) for t, o in ((4.2, -.4), (5.0, -.4), (4.7, -.66), (4.5, -.66))], y - .03, y + .03, r=.05) for y in (-.26, .26)]
        for y in (-.1, .1): bar('rope', (-2.98, y, 4.05), tuple(a + b for a, b in zip(f.top, (0, y, 0))), .011, seg=5, ch=0)
        hook(f.tip, .35 if travel else 2.6, 1.35, 3)

# ---------- articulating boom lift ----------
def platform(travel):
    R = .46
    for s in (1, -1):
        for x in (.98, -.98): lug_wheel(x, s * .98, R, .36, 'white')
        loft('pale', [(.55, -.62, .62, s * .62, .2, .06, .06), (.98, -.62, .62, s * .62, .2, .06, .06)], 3); cbox('dark', 0, s * .825, .78, .7, .02, .22, .01)
    loft('pale', [(.5, -1.35, 1.35, 0, .52, .1, .1), (.95, -1.4, 1.4, 0, .56, .1, .1), (1.02, -1.3, 1.3, 0, .5, .1, .1)], 4)
    for x in (.98, -.98): bar('black', (x, -.85, R), (x, .85, R), .1, seg=16); lathe('black', [(.08, -.24), (.2, -.1), (.2, .1), (.08, .24)], (x, 0, R), seg=18)
    lathe('steel', [(.58, 0), (.58, .12), (.5, .13)], (0, 0, 1.0), 'z', 34); bolts('chrome', 0, 0, 1.12, .54, 20, .013, .025); [sign('hazard', x * 1.405, 0, .74, .9, 'f' if x > 0 else 'b', h=.12) for x in (1, -1)]
    # turret
    plate('pale', [(-1.65, 1.14), (.9, 1.14), (.9, 1.28), (-1.65, 1.34)], -.72, .72, r=.04, bev=.015)
    for s in (1, -1):
        loft('blue', [(1.22, -1.2, .82, s * .58, .25, .14, .06), (1.8, -1.2, .72, s * .58, .26, .2, .06), (2.02, -1.2, .4, s * .56, .23, .2, .08), (2.08, -1.12, .3, s * .54, .15, .12, .08)], 5); louvres('y', -.95, -.35, 1.45, 1.78, s * .838, 5, s); latch(.3, s * .845, 1.5); sign('logo', .22, s * .846, 1.68, .95, 'l' if s > 0 else 'r'); [cbox('dark', x, s * .84, 1.34, .1, .015, .05, .004) for x in (-1.0, .5)]
    loft('pale', [(1.2, -1.95, -1.22, 0, .8, .06, .28), (1.95, -1.95, -1.22, 0, .8, .06, .28), (2.05, -1.88, -1.26, 0, .7, .05, .25)], 6); sign('hazard', -1.955, 0, 1.4, .9, 'b', h=.14); beacon(-1.55, .45, 2.05)
    box('black', .55, .85, -.2, .2, 1.3, 1.75, .03)
    # arms
    p = [(.25, 1.62), (-1.05, 2.72), (2.75, 3.0), (3.35, 2.25)] if travel else [(.25, 1.62), (-1.1, 4.05), (3.0, 6.15), (4.0, 5.55)]
    def beam(a, b, h0, h1, w, m, y=0, over=.1, bev=.016):
        L = math.dist(a, b); an = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
        with at(a[0], y, a[1], pitch=an): plate(m, [(-over, -h0 / 2), (-over, h0 / 2), (L + over, h1 / 2), (L + over, -h1 / 2)], -w / 2, w / 2, r=.04, bev=bev)
        return L, an
    off = lambda q, dx, dz: (q[0] + dx, q[1] + dz)
    beam(p[0], p[1], .24, .24, .3, 'blue')
    for y in (.13, -.13): beam(off(p[0], .4, .12), off(p[1], .4, .12), .13, .13, .06, 'blue', y)
    for q in (p[0], off(p[0], .4, .12), p[1], off(p[1], .4, .12)): pin('steel', q[0], 0, q[1], .07, .46, 18); pin('chrome', q[0], 0, q[1], .035, .5, 12)
    for y in (.2, -.2): plate('black', [(p[1][0] - .22, p[1][1] - .16), (p[1][0] + .58, p[1][1] - .02), (p[1][0] + .58, p[1][1] + .26), (p[1][0] + .1, p[1][1] + .36), (p[1][0] - .22, p[1][1] + .2)], y - .02, y + .02, r=.07)
    ram((p[0][0] + .55, 0, p[0][1] - .12), (lerp(p[0], p[1], .55)[0] + .18, 0, lerp(p[0], p[1], .55)[1] + .02), .07, .52, 'black')
    a1 = off(p[1], .05, .18); mid = lerp(a1, p[2], .6); L, an = beam(a1, mid, .34, .3, .27, 'blue'); L3, _ = beam(lerp(a1, p[2], .45), p[2], .22, .22, .2, 'white')
    with at(a1[0], 0, a1[1], pitch=an):
        [sign('z45', L * .55, s * .139, 0, .5, 'l' if s > 0 else 'r') for s in (1, -1)]; box('black', L + .0, L + .12, -.16, .16, -.19, .19, .02)
        T = L / .6; tube('dark', [(.3, .17, -.02), (T - .3, .17, -.02)], .028, 8); [cbox('steel', .5 + i * .5, .155, -.02, .04, .05, .09, .006) for i in range(int(T / .5) - 1)]
    q = lerp(a1, p[2], .36); ram((p[1][0] + .42, 0, p[1][1] - .02), (q[0] + .1, 0, q[1] - .2), .06, .55, 'black')
    pin('black', p[2][0], 0, p[2][1], .14, .3, 22); pin('chrome', p[2][0], 0, p[2][1], .05, .36, 12)
    for o in ((0, .07), (0, -.09)): [beam(off(p[2], *o), off(p[3], *o), .08, .08, .04, 'blue', y, .04, .008) for y in (.09, -.09)]
    ram((p[2][0] + .05, 0, p[2][1] - .16), (lerp(p[2], p[3], .75)[0], 0, lerp(p[2], p[3], .75)[1] - .14), .035, .5, 'black')
    # basket
    bx, bz = p[3][0] + .62, p[3][1] - .62; l, w = .42, .9
    box('black', p[3][0] - .06, p[3][0] + .16, -.2, .2, bz - .02, p[3][1] + .18, .03)
    box('black', bx - l, bx + l, -w, w, bz - .05, bz - .01, .008)
    for i in range(16): box('deck', bx - l + .02, bx + l - .02, -w + .04 + i * .115, -w + .1 + i * .115, bz - .01, bz, 0)
    loop = lambda z, r: tube('pale', fillet([(bx - l, -w), (bx + l, -w), (bx + l, w), (bx - l, w)], .1, 3) and [(a, b, z) for a, b in fillet([(bx - l, -w), (bx + l, -w), (bx + l, w), (bx - l, w)], .1, 3)], r, 8, closed=True)
    loop(bz + 1.1, .024); loop(bz + .58, .017)
    for s in (1, -1):
        box('blue', bx - l, bx + l, *sorted((s * w, s * (w + .015))), bz - .04, bz + .13, .004); box('blue', bx + s * l, bx + s * (l + .015), -w, w, bz - .04, bz + .13, .004)
        for y in (-w + .08, -.45, 0, .45, w - .08): bar('pale', (bx + s * l, y, bz), (bx + s * l, y, bz + 1.1), .017, seg=8, ch=0)
        bar('pale', (bx, s * w, bz), (bx, s * w, bz + 1.1), .017, seg=8, ch=0)
    with at(bx + l - .12, 0, bz + 1.08, pitch=-20): box('black', -.13, .13, -.32, .32, -.1, .12, .03); [bar('dark', (0, y, .12), (0, y, .24), .012, seg=6) or bar('dark', (0, y, .22), (0, y, .28), .026, seg=10) for y in (-.18, .05)]; bar('red', (.02, .22, .12), (.02, .22, .15), .035, seg=14)
    sign('load', bx + l + .018, 0, bz + .045, .32, 'f', h=.1)

BUILD = {'franna20': lambda t: franna('at20', t), 'franna25': lambda t: franna('mac25', t), 'franna40': lambda t: franna('at40', t), 'slewing': allterrain, 'truck': truck, 'platform': platform}
