"""Small modelling kit for the fleet. Blender axes: +x front, +y left, +z up, metres, ground at z = 0."""
import bpy, bmesh, math
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

MATS = {  # colour, metalness, roughness, extras
    'yellow': ('#ffb300', 0.0, 0.4, dict(coat=0.45)), 'grey': ('#4d565e', 0.25, 0.34, dict(coat=0.7)), 'white': ('#eceeee', 0.0, 0.36, dict(coat=0.6)),
    'blue': ('#1668b3', 0.0, 0.36, dict(coat=0.6)), 'pale': ('#b9c0c6', 0.0, 0.42, dict(coat=0.3)), 'black': ('#15181b', 0.0, 0.5, dict(coat=0.25)), 'dark': ('#0c0e10', 0.0, 0.8, {}),
    'rubber': ('#17181a', 0.0, 0.88, {}), 'steel': ('#8d959c', 0.85, 0.42, {}), 'alloy': ('#d5d9dc', 1.0, 0.24, {}), 'chrome': ('#f2f4f5', 1.0, 0.08, {}),
    'rope': ('#5a5f63', 0.7, 0.5, {}), 'deck': ('#7d858b', 0.7, 0.55, {}), 'seat': ('#24272b', 0.0, 0.9, {}), 'red': ('#c4161c', 0.0, 0.35, dict(coat=0.5)),
    'glass': ('#1c2a33', 0.0, 0.04, dict(alpha=0.42)), 'lens': ('#f4f7f8', 0.1, 0.08, dict(glow=0.25)), 'redlens': ('#c20d12', 0.0, 0.12, dict(glow=0.35)), 'amber': ('#ff8a0a', 0.0, 0.14, dict(glow=0.5)),
    'decal': None,
}
NAMES = list(MATS)
V, F, FM, FUV = [], [], [], []     # the model so far
STACK = [Matrix.Identity(4)]
BVH = {}


class at:
    """Everything built inside the block is moved by this matrix."""
    def __init__(self, x=0, y=0, z=0, pitch=0, yaw=0, roll=0, s=1):
        self.m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Rotation(-math.radians(pitch), 4, 'Y') @ Matrix.Rotation(math.radians(roll), 4, 'X') @ Matrix.Scale(s, 4)
    def __enter__(self): STACK.append(STACK[-1] @ self.m)
    def __exit__(self, *a): STACK.pop()


def reset(): V.clear(); F.clear(); FM.clear(); FUV.clear(); del STACK[1:]

def put(bm, mat, fix=True, pick=None):
    """Adds a bmesh to the model. pick(face) may choose another material per face."""
    if fix: bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    n, m = len(V), STACK[-1]
    bm.verts.index_update()
    V.extend((m @ v.co)[:] for v in bm.verts)
    for f in bm.faces:
        F.append([n + v.index for v in f.verts]); FM.append(NAMES.index(pick(f) if pick else mat)); FUV.append(None)
    bm.free()

def fillet(pts, r, n=4):
    """Rounds the corners of a polygon. r may be one radius or one for each corner."""
    out, N = [], len(pts)
    for i, p in enumerate(pts):
        ri = r[i] if isinstance(r, (list, tuple)) else r
        p, a, b = Vector(p), Vector(pts[i - 1]), Vector(pts[(i + 1) % N])
        u, v = (a - p), (b - p); la, lb = u.length, v.length; u.normalize(); v.normalize()
        ang = u.angle(v)
        if ri <= 0 or ang > 3.1: out.append(tuple(p)); continue
        d = min(ri / math.tan(ang / 2), la * 0.48, lb * 0.48)
        s, e = p + u * d, p + v * d
        for k in range(n + 1):
            t = k / n; out.append(tuple(s * (1 - t) ** 2 + p * (2 * t * (1 - t)) + e * t * t))
    return out

AX = {'xz': Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))), 'yz': Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))), 'xy': Matrix.Identity(4)}

def solid(pts, lo, hi, plane='xz', bev=0.012, holes=(), res=0):
    """Extrudes a flat outline (with holes) into a bevelled solid, as a bmesh."""
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'
    t = abs(hi - lo); bev = min(bev, t * 0.45)
    c.extrude = t / 2 - bev; c.bevel_depth = bev; c.bevel_resolution = res; c.offset = -bev
    for loop in [pts, *holes]:
        s = c.splines.new('POLY'); s.points.add(len(loop) - 1); s.use_cyclic_u = True
        for q, p in zip(s.points, loop): q.co = (p[0], p[1], 0, 1)
    o = bpy.data.objects.new('c', c); me = bpy.data.meshes.new_from_object(o)
    bm = bmesh.new(); bm.from_mesh(me); bpy.data.objects.remove(o); bpy.data.curves.remove(c); bpy.data.meshes.remove(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=2e-5); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=1e-5)
    mid = (lo + hi) / 2 * (-1 if plane == 'xz' else 1)
    bm.transform(AX[plane] @ Matrix.Translation((0, 0, mid))); return bm

def plate(mat, pts, lo, hi, plane='xz', r=0.0, bev=0.012, holes=(), res=0): put(solid(fillet(pts, r) if r else pts, lo, hi, plane, bev, holes, res), mat)

def box(mat, x0, x1, y0, y1, z0, z1, bev=0.012, seg=1):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bm.transform(Matrix.Translation(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)) @ Matrix.Diagonal((abs(x1 - x0), abs(y1 - y0), abs(z1 - z0), 1)))
    b = min(bev, abs(x1 - x0) * .4, abs(y1 - y0) * .4, abs(z1 - z0) * .4)
    if b > 0.002: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, profile=0.5, affect='EDGES')
    put(bm, mat)
def cbox(mat, x, y, z, l, w, h, bev=0.012, seg=1): box(mat, x - l / 2, x + l / 2, y - w / 2, y + w / 2, z - h / 2, z + h / 2, bev, seg)

def lathe(mat, prof, p, axis='y', seg=24, flip=1, closed=False):
    """Spins (radius, offset along axis) points around an axis through p."""
    bm = bmesh.new(); rings = []
    for r, h in prof: rings.append([bm.verts.new((math.cos(a) * r, math.sin(a) * r, h * flip)) for a in (2 * math.pi * i / seg for i in range(seg))] if r > 1e-5 else [bm.verts.new((0, 0, h * flip))])
    if closed: rings.append(rings[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg; q = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]; q = list(dict.fromkeys(q))
            if len(q) > 2: bm.faces.new(q)
    if not closed:
        for r in (rings[0], rings[-1]):
            if len(r) > 1: bm.faces.new(r)
    R = {'y': Matrix.Rotation(-math.pi / 2, 4, 'X'), 'x': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'z': Matrix.Identity(4)}[axis]
    bm.transform(Matrix.Translation(p) @ R); put(bm, mat)

def bar(mat, p, q, r, r2=None, seg=14, ch=None):
    """A chamfered round bar between two points."""
    p, q = Vector(p), Vector(q); L = (q - p).length; r2 = r if r2 is None else r2; ch = min(r, r2, L) * 0.14 if ch is None else ch
    bm = bmesh.new(); prof = [(r - ch, 0), (r, ch), (r2, L - ch), (r2 - ch, L)] if ch > 0.0015 else [(r, 0), (r2, L)]
    rings = [[bm.verts.new((math.cos(2 * math.pi * i / seg) * a, math.sin(2 * math.pi * i / seg) * a, h)) for i in range(seg)] for a, h in prof]
    for a, b in zip(rings, rings[1:]):
        for i in range(seg): bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    bm.faces.new(rings[0]); bm.faces.new(rings[-1])
    bm.transform(Matrix.Translation(p) @ (q - p).to_track_quat('Z', 'Y').to_matrix().to_4x4()); put(bm, mat)
def pin(mat, x, y, z, r, w, seg=18): bar(mat, (x, y - w / 2, z), (x, y + w / 2, z), r, seg=seg)

def tube(mat, pts, r, seg=8, round_=0.0, closed=False):
    """A pipe through a list of points, with rounded bends."""
    P = [Vector(p) for p in pts]
    if round_ > 0:
        Q = [P[0]]
        for a, p, b in zip(P, P[1:], P[2:]):
            u, v = a - p, b - p; d = min(round_, u.length * .48, v.length * .48); s, e = p + u.normalized() * d, p + v.normalized() * d
            Q += [s * (1 - t) ** 2 + p * 2 * t * (1 - t) + e * t * t for t in (0, .25, .5, .75, 1)]
        P = Q + [P[-1]]
    n = len(P); bm = bmesh.new(); rings = []; up = None
    for i, p in enumerate(P):
        a, b = P[i - 1] if (i or closed) else p, P[(i + 1) % n] if (i < n - 1 or closed) else p
        t = (b - a).normalized()
        if up is None: up = t.orthogonal().normalized()
        up = (up - t * up.dot(t)).normalized(); s = t.cross(up)
        k = 1.0
        if 0 < i < n - 1 or closed:
            c = max(0.5, math.cos((p - a).angle(b - p, 0) / 2)); k = 1 / c
        rings.append([bm.verts.new(p + (up * math.cos(2 * math.pi * j / seg) + s * math.sin(2 * math.pi * j / seg)) * r * (k if round_ == 0 else 1)) for j in range(seg)])
    for i in range(n if closed else n - 1):
        a, b = rings[i], rings[(i + 1) % n]
        for j in range(seg): bm.faces.new((a[j], a[(j + 1) % seg], b[(j + 1) % seg], b[j]))
    if not closed: bm.faces.new(rings[0]); bm.faces.new(rings[-1])
    put(bm, mat)

def loft_bm(secs, seg=5, grow=0.0, zgrow=None):
    """Skins rounded rectangles stacked in z. Each is (z, x back, x front, y centre, half width, front radius, back radius)."""
    bm = bmesh.new(); rings = []
    for i, (z, xb, xf, yc, hw, rf, rb) in enumerate(secs):
        xb, xf, hw = xb - grow, xf + grow, hw + grow
        if i == 0: z -= grow
        if i == len(secs) - 1: z += grow
        c = []
        for cx, cy, r, a0 in ((xf, yc + hw, rf, 90), (xb, yc + hw, rb, 180 - 0), (xb, yc - hw, rb, 270), (xf, yc - hw, rf, 0)): pass
        for sx, sy, r, a0 in ((1, 1, rf, 0), (-1, 1, rb, 90), (-1, -1, rb, 180), (1, -1, rf, 270)):
            ox, oy = (xf - r if sx > 0 else xb + r), yc + sy * (hw - r)
            for k in range(seg + 1): a = math.radians(a0 + 90 * k / seg); c.append(bm.verts.new((ox + math.cos(a) * r, oy + math.sin(a) * r, z)))
        rings.append(c)
    n = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(rings[0]); bm.faces.new(rings[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); return bm
def loft(mat, secs, seg=5): put(loft_bm(secs, seg), mat)

def _obj(bm):
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(o); return o
def cut(bm, cutters):
    """Boolean difference: takes each cutter out of bm."""
    o = _obj(bm); cs = []
    for c in cutters:
        co = _obj(c); cs.append(co); m = o.modifiers.new('b', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = co; m.solver = 'EXACT'
    bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    out = bmesh.new(); out.from_mesh(me)
    for x in [o, *cs]: bpy.data.objects.remove(x)
    bmesh.ops.remove_doubles(out, verts=out.verts[:], dist=1e-4); return out

class Skin:
    """A shape that outlines, seams and signs can be pressed onto."""
    def __init__(self, bm): bm.normal_update(); self.t = BVHTree.FromBMesh(bm)
    def hit(self, p, face, off=0.0):
        d = {'r': Vector((0, 1, 0)), 'l': Vector((0, -1, 0)), 'f': Vector((-1, 0, 0)), 'b': Vector((1, 0, 0))}[face]
        o = Vector((p[0], -9 if face == 'r' else 9, p[1])) if face in 'rl' else Vector((19 if face == 'f' else -19, p[0], p[1]))
        h = self.t.ray_cast(o, d)
        return None if h[0] is None else h[0] - d * off
    def line(self, mat, pts, face, r, closed=True, off=0.0, step=0.08):
        P = []
        for a, b in zip(pts, pts[1:] + ([pts[0]] if closed else [])):
            a, b = Vector(a), Vector(b); n = max(1, int((b - a).length / step)); P += [a.lerp(b, i / n) for i in range(n)]
        if not closed: P.append(Vector(pts[-1]))
        H = [h for h in (self.hit(p, face, off) for p in P) if h]
        if len(H) > 2: tube(mat, H, r, 6, closed=closed and len(H) == len(P))
    def sign(self, name, cx, cz, w, face, off=0.006, tilt=0.0, h=None):
        u0, v0, u1, v1, asp = UV[name]; h = h or w * asp; nx, nz = max(2, int(w / 0.12)), max(1, int(h / 0.12)); g = []
        s = 1 if face in 'rf' else -1; c, sn = math.cos(math.radians(tilt)), math.sin(math.radians(tilt))
        for j in range(nz + 1):
            for i in range(nx + 1):
                a, b = (i / nx - .5) * w, (j / nz - .5) * h; a, b = a * c - b * sn, a * sn + b * c
                k = self.hit((cx + a * s, cz + b), face, off); g.append(k)
        for j in range(nz):
            for i in range(nx):
                q = [j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i]
                if any(g[k] is None for k in q): continue
                uv = [(u0 + (u1 - u0) * (k % (nx + 1)) / nx, v0 + (v1 - v0) * (k // (nx + 1)) / nz) for k in q]; quad([g[k] for k in q], uv)

UV = {}
def quad(p, uv):
    n, m = len(V), STACK[-1]; V.extend((m @ Vector(a))[:] for a in p); F.append(list(range(n, n + 4))); FM.append(NAMES.index('decal')); FUV.append(uv)
def sign(name, x, y, z, w, face, h=None, flip=False):
    """A flat sign, centred at x, y, z. face: r, l, f, b or t (which way it looks). h crops the artwork across to keep its shape."""
    u0, v0, u1, v1, asp = UV[name]
    if h is None: h = w * asp
    else: u1 = u0 + (u1 - u0) * min(1, (w * asp) / h)
    a, b = w / 2, h / 2
    X, Z = {'r': ((1, 0, 0), (0, 0, 1)), 'l': ((-1, 0, 0), (0, 0, 1)), 'f': ((0, 1, 0), (0, 0, 1)), 'b': ((0, -1, 0), (0, 0, 1)), 't': ((1, 0, 0), (0, 1, 0))}[face]
    X, Z, c = Vector(X), Vector(Z), Vector((x, y, z))
    if flip: X, Z = -X, -Z
    quad([c - X * a - Z * b, c + X * a - Z * b, c + X * a + Z * b, c - X * a + Z * b], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])


def finish(name, path, cell=0.24, ao=0.58):
    """Joins everything, bakes soft contact shading into the corners, and writes a .glb."""
    me = bpy.data.meshes.new(name); me.from_pydata(V, [], F)
    for n in NAMES: me.materials.append(bpy.data.materials[n])
    me.polygons.foreach_set('material_index', FM); uv = me.uv_layers.new(name='UVMap')
    for p, u in zip(me.polygons, FUV):
        if u:
            for li, c in zip(p.loop_indices, u): uv.data[li].uv = c
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    big = lambda: [f for f in bm.faces if f.calc_area() > cell * cell * .8]
    for ax in range(3):                                      # slice big panels so shading has somewhere to land
        n = Vector((0, 0, 0)); n[ax] = 1; fs = big(); lo, hi = min(v.co[ax] for v in bm.verts), max(v.co[ax] for v in bm.verts); k = math.ceil(lo / cell)
        while k * cell < hi:
            c = Vector((0, 0, 0)); c[ax] = k * cell; k += 1
            fs = [f for f in big() if min(v.co[ax] for v in f.verts) < c[ax] - .02 and max(v.co[ax] for v in f.verts) > c[ax] + .02]
            if fs: bmesh.ops.bisect_plane(bm, geom=list({*fs, *(e for f in fs for e in f.edges), *(v for f in fs for v in f.verts)}), plane_co=c, plane_no=n, dist=1e-4)
    for f in bm.faces: f.smooth = True
    for e in bm.edges:
        if len(e.link_faces) == 2: e.smooth = e.calc_face_angle(0) < math.radians(50)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); sc = bpy.context.scene; sc.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    col = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER'); me.color_attributes.active_color = col; me.color_attributes.render_color_index = 0
    bpy.ops.mesh.primitive_plane_add(size=80); ground = bpy.context.object
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 96; sc.cycles.device = 'CPU'; sc.world.light_settings.distance = 1.3
    glass = me.materials.find('glass')
    # Signs sit a few millimetres off the paint, so keep them out of the way while the shading is worked out.
    dec = me.materials.find('decal'); out = [v for p in me.polygons if p.material_index == dec for v in p.vertices]; home = {v: me.vertices[v].co.copy() for v in out}
    for v in out: me.vertices[v].co.z -= 500
    me.update(); bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    for v, c in home.items(): me.vertices[v].co = c
    me.update()
    vals = [0.0] * (len(col.data) * 4); col.data.foreach_get('color', vals)
    # Even out the grain: average each corner with its neighbours on the same smooth surface.
    ids, idx, val, cnt, near = {}, [0] * len(col.data), [], [], []
    for p in me.polygons:
        n = tuple(round(c * 4) for c in p.normal)
        for li in p.loop_indices:
            k = (me.loops[li].vertex_index, n); i = ids.setdefault(k, len(ids)); idx[li] = i
            if i == len(val): val.append(0.0); cnt.append(0); near.append(set())
            val[i] += vals[li * 4]; cnt[i] += 1
        q = [idx[li] for li in p.loop_indices]
        for a, b in zip(q, q[1:] + q[:1]): near[a].add(b); near[b].add(a)
    val = [a / b for a, b in zip(val, cnt)]
    for _ in range(3): val = [v * .5 + .5 * sum(val[j] for j in n) / len(n) for v, n in zip(val, near)]
    for li, i in enumerate(idx): vals[li * 4] = val[i]
    for p in me.polygons:
        skip = p.material_index in (glass, me.materials.find('decal'))
        for li in p.loop_indices:
            g = 1.0 if skip else 1 - ao * (1 - min(1, vals[li * 4] * 1.12))
            vals[li * 4:li * 4 + 4] = (g, g, g, 1)
    col.data.foreach_set('color', vals)
    bpy.data.objects.remove(ground)
    m = o.modifiers.new('n', 'WEIGHTED_NORMAL'); m.keep_sharp = True; m.weight = 60
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_apply=True, export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_image_format='WEBP', export_image_quality=88)
    tris = sum(len(p.vertices) - 2 for p in me.polygons); bpy.data.objects.remove(o); return tris

def materials(atlas):
    lin = lambda h: tuple((c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))) + (1,)
    for n, spec in MATS.items():
        m = bpy.data.materials.new(n); m.use_nodes = True; m.use_backface_culling = n not in ('glass',); b = m.node_tree.nodes['Principled BSDF']
        if spec is None:
            t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(atlas); m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color']); m.node_tree.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
            b.inputs['Roughness'].default_value = 0.4; m.surface_render_method = 'BLENDED'; continue
        c, me, ro, x = spec
        b.inputs['Base Color'].default_value = lin(c); b.inputs['Metallic'].default_value = me; b.inputs['Roughness'].default_value = ro
        if x.get('coat'): b.inputs['Coat Weight'].default_value = x['coat']; b.inputs['Coat Roughness'].default_value = 0.12
        if x.get('alpha'): b.inputs['Alpha'].default_value = x['alpha']; m.surface_render_method = 'BLENDED'
        if x.get('glow'): b.inputs['Emission Color'].default_value = lin(c); b.inputs['Emission Strength'].default_value = x['glow']
