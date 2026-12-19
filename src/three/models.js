// Detailed 3D models of the fleet, built in code so nothing has to be downloaded.
// Units are metres. +x is the front of the machine, +y is up, the wheels sit on y = 0.
// Each machine is assembled from hundreds of small parts, then baked down to one mesh per
// material so it stays cheap to draw.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const paint = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.36, metalness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.22, ...o })
const flat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.1, ...o })
const glow = (color, e, i = 0.9) => flat(color, { emissive: e, emissiveIntensity: i, roughness: 0.25 })

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t
}
const M = {
  paint: paint('#2c4259'), paint2: paint('#3a536e'), orange: paint('#ee6a0a'), orange2: paint('#f78b33'), white: paint('#f1f3f5'), yellow: paint('#f5b50f'),
  weight: paint('#454f5a', { clearcoat: 0.25, roughness: 0.55 }),
  frame: flat('#1a2027', { roughness: 0.5, metalness: 0.35 }), black: flat('#11151a', { roughness: 0.6 }), rubber: flat('#0b0d10', { roughness: 0.96, side: THREE.DoubleSide }),
  rim: flat('#d9dee3', { metalness: 0.9, roughness: 0.26 }), chrome: flat('#f3f6f8', { metalness: 1, roughness: 0.1 }), steel: flat('#8792a0', { metalness: 0.75, roughness: 0.38 }),
  rope: flat('#3b424a', { metalness: 0.6, roughness: 0.5 }), deck: flat('#333c46', { roughness: 0.88 }), wood: flat('#7d6248', { roughness: 0.9 }), seat: flat('#23272d', { roughness: 0.85 }),
  guard: flat('#12161b', { roughness: 0.7, side: THREE.DoubleSide }),
  glass: new THREE.MeshPhysicalMaterial({ color: '#0f1b27', roughness: 0.04, metalness: 0.3, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }),
  amber: glow('#ffab1a', '#ff8a00'), red: glow('#d91a1a', '#b00000', 0.7), lens: glow('#ffffff', '#fff3d0', 0.8), plate: flat('#f4f4ee', { roughness: 0.4 }),
}
let lazy = null
// Textures need a canvas, so they are made the first time a model is built.
function tex() {
  if (lazy) return lazy
  const name = canvasTex(1024, 160, (x, w, h) => {
    x.font = 'italic 900 128px "Inter Variable", Inter, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'
    x.fillStyle = '#ffffff'; x.fillText('CRANEWORX', w / 2, h / 2 + 6)
  })
  const hazard = canvasTex(512, 64, (x, w, h) => {
    x.fillStyle = '#f5b50f'; x.fillRect(0, 0, w, h); x.fillStyle = '#11151a'
    for (let i = -h; i < w + h; i += 64) { x.beginPath(); x.moveTo(i, h); x.lineTo(i + 32, h); x.lineTo(i + 32 + h, 0); x.lineTo(i + h, 0); x.fill() }
  })
  lazy = {
    name: new THREE.MeshStandardMaterial({ map: name, transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide }),
    hazard: new THREE.MeshStandardMaterial({ map: hazard, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide }),
  }
  return lazy
}

const rad = (d) => (d * Math.PI) / 180
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const add = (g, geo, m, x = 0, y = 0, z = 0) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); g.add(mesh); return mesh }

function box(g, w, h, d, m, x, y, z = 0, r = 0.05) {
  const small = Math.min(w, h, d)
  const geo = r > 0 && small > 0.07 ? new RoundedBoxGeometry(w, h, d, 3, Math.min(r, small / 2.2)) : new THREE.BoxGeometry(w, h, d)
  return add(g, geo, m, x, y, z)
}
// A cylinder lying along the given axis.
function cyl(g, r, len, m, x, y, z = 0, axis = 'y', seg = 18, r2 = r) {
  const mesh = add(g, new THREE.CylinderGeometry(r2, r, len, seg), m, x, y, z)
  if (axis === 'z') mesh.rotation.x = Math.PI / 2; else if (axis === 'x') mesh.rotation.z = -Math.PI / 2
  return mesh
}
// A round bar between two points in space.
function rod3(g, p, q, r, m, seg = 8) {
  const a = new THREE.Vector3(...p), b = new THREE.Vector3(...q), d = b.clone().sub(a), len = d.length()
  const mesh = add(g, new THREE.CylinderGeometry(r, r, len, seg), m)
  mesh.position.copy(a).addScaledVector(d, 0.5); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return mesh
}
const rod = (g, a, b, r, m, z = 0) => rod3(g, [a[0], a[1], z], [b[0], b[1], z], r, m)
const rail = (g, pts, r = 0.02, m = M.steel) => { for (let i = 1; i < pts.length; i++) rod3(g, pts[i - 1], pts[i], r, m) }
// A square beam between two points in the side view (same z).
function beam(g, a, b, t, m, z = 0, w = t, r = 0.04) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy)
  const mesh = box(g, len, t, w, m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z, r)
  mesh.rotation.z = Math.atan2(dy, dx); return mesh
}
// A hydraulic ram: painted barrel, chrome rod, a pin through each end.
function ram(g, a, b, r, z = 0, m = M.frame) {
  const mid = lerp(a, b, 0.56)
  rod3(g, [a[0], a[1], z], [mid[0], mid[1], z], r, m, 14); rod3(g, [mid[0], mid[1], z], [b[0], b[1], z], r * 0.55, M.chrome, 12)
  const gl = lerp(a, b, 0.55), g2 = lerp(a, b, 0.585); rod3(g, [gl[0], gl[1], z], [g2[0], g2[1], z], r * 1.18, M.steel, 14)
  cyl(g, r * 1.15, r * 3, M.steel, a[0], a[1], z, 'z', 12); cyl(g, r * 0.95, r * 3, M.steel, b[0], b[1], z, 'z', 12)
}
// A flat sign facing along x (dir 1 or -1) or along z.
function sign(g, m, w, h, x, y, z, face, dir = 1) {
  const p = add(g, new THREE.PlaneGeometry(w, h), m, x, y, z)
  if (face === 'x') p.rotation.y = (dir * Math.PI) / 2; else if (dir < 0) p.rotation.y = Math.PI
  return p
}

function wheel(g, x, z, r = 0.6, w = 0.45, out = Math.sign(z) || 1) {
  const wg = new THREE.Group(); wg.position.set(x, r, z); g.add(wg)
  const h = w / 2
  const profile = [[0.55, -0.84], [0.8, -1], [0.94, -0.93], [1, -0.66], [1, 0.66], [0.94, 0.93], [0.8, 1], [0.55, 0.84]].map(([a, b]) => new THREE.Vector2(a * r, b * h))
  add(wg, new THREE.LatheGeometry(profile, 40), M.rubber).rotation.x = Math.PI / 2
  const n = Math.round((Math.PI * 2 * r) / 0.17)                                    // tread blocks, two staggered rows
  for (let i = 0; i < n; i++) for (const s of [1, -1]) {
    const a = ((i + (s > 0 ? 0 : 0.5)) / n) * Math.PI * 2
    const b = add(wg, new THREE.BoxGeometry(0.1, 0.03, w * 0.4), M.rubber, Math.cos(a) * (r - 0.004), Math.sin(a) * (r - 0.004), s * w * 0.24)
    b.rotation.z = a + Math.PI / 2; b.rotateY(s * 0.3)
  }
  cyl(wg, r * 0.57, w * 0.8, M.rim, 0, 0, 0, 'z', 28)
  add(wg, new THREE.TorusGeometry(r * 0.56, 0.022, 8, 32), M.rim, 0, 0, out * h * 0.84)
  cyl(wg, r * 0.5, 0.03, M.frame, 0, 0, out * h * 0.74, 'z', 28)                    // dished face
  cyl(wg, r * 0.3, 0.1, M.rim, 0, 0, out * h * 0.8, 'z', 20)
  cyl(wg, r * 0.17, 0.16, M.steel, 0, 0, out * (h * 0.8 + 0.06), 'z', 16, r * 0.13)
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; cyl(wg, 0.02, 0.05, M.chrome, Math.cos(a) * r * 0.24, Math.sin(a) * r * 0.24, out * (h * 0.8 + 0.06), 'z', 6) }
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; cyl(wg, r * 0.055, 0.02, M.black, Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42, out * (h * 0.74 + 0.012), 'z', 10) }
}
// Mudguard: an arch of sheet over the top of a wheel.
function arch(g, x, z, r, w, m = M.guard) {
  const a = add(g, new THREE.CylinderGeometry(r, r, w, 24, 1, true, Math.PI * 0.56, Math.PI * 0.88), m, x, r - 0.14, z); a.rotation.x = Math.PI / 2
}
function beacon(g, x, y, z = 0) {
  cyl(g, 0.085, 0.04, M.black, x, y + 0.02, z, 'y', 12); cyl(g, 0.07, 0.11, M.amber, x, y + 0.095, z, 'y', 12, 0.055)
}
function lamp(g, x, y, z, dir = 1, m = M.lens, r = 0.075) {
  cyl(g, r * 1.25, 0.06, M.black, x, y, z, 'x', 14); cyl(g, r, 0.03, m, x + dir * 0.03, y, z, 'x', 14)
}
function steps(g, x, yTop, z, n = 2, w = 0.5, out = Math.sign(z) || 1) {
  for (let i = 0; i < n; i++) box(g, w, 0.035, 0.24, M.steel, x, yTop - 0.3 - i * 0.32, z, 0)
  for (const s of [1, -1]) rod3(g, [x + (s * w) / 2, yTop, z - out * 0.1], [x + (s * w) / 2, yTop - 0.3 - (n - 1) * 0.32, z - out * 0.1], 0.018, M.steel)
}

// A cab with real pillars, glazing all round, a seat, wheel, mirrors and door furniture.
function cab(g, { x, y, z = 0, l, h, w, rake = 0.2, low = 0.44, m = M.paint, seats = [0], rearGlass = true }) {
  const c = new THREE.Group(); c.position.set(x, y, z); g.add(c)
  const hl = h * low, t = 0.075, fx = l / 2
  box(c, l, hl, w, m, 0, hl / 2, 0, 0.08)
  box(c, l - rake + 0.04, 0.09, w, m, -rake / 2, h - 0.045, 0, 0.04)
  box(c, l - rake - 0.2, 0.03, w - 0.3, M.black, -rake / 2, h + 0.012, 0, 0)        // roof liner
  for (const s of [1, -1]) {
    const zz = s * (w / 2 - t / 2)
    box(c, t, h - hl, t, m, -fx + t / 2, (h + hl) / 2, zz, 0.02)
    beam(c, [fx - t / 2, hl - 0.02], [fx - rake - t / 2, h - 0.04], t, m, zz, t, 0.02)
    if (l > 1.7) box(c, t * 0.9, h - hl, t * 0.6, M.black, -fx + l * 0.36, (h + hl) / 2, zz, 0)
    box(c, l - rake * 0.55 - t * 2, h - hl - 0.1, 0.02, M.glass, -rake * 0.28, (h + hl) / 2 - 0.02, s * (w / 2 - 0.03), 0)
    box(c, l - rake * 0.55 - t, 0.035, 0.03, M.black, -rake * 0.28, hl + 0.01, s * (w / 2 + 0.004), 0)   // window rubber
    for (const dx of [-0.34, 0.3]) box(c, 0.014, hl * 0.86, 0.012, M.black, l * dx, hl * 0.52, s * (w / 2 + 0.003), 0)   // door seams
    box(c, 0.15, 0.03, 0.035, M.chrome, l * 0.2, hl * 0.84, s * (w / 2 + 0.02), 0)
    rod3(c, [fx - rake * 0.5, hl + 0.2, s * (w / 2)], [fx - rake * 0.3 + 0.14, hl + 0.3, s * (w / 2 + 0.26)], 0.014, M.black)
    rod3(c, [fx - rake * 0.8, hl + 0.55, s * (w / 2)], [fx - rake * 0.3 + 0.14, hl + 0.5, s * (w / 2 + 0.26)], 0.014, M.black)
    box(c, 0.05, 0.34, 0.17, M.black, fx - rake * 0.3 + 0.15, hl + 0.4, s * (w / 2 + 0.28), 0.02)
    box(c, 0.012, 0.3, 0.14, M.chrome, fx - rake * 0.3 + 0.12, hl + 0.4, s * (w / 2 + 0.28), 0)
  }
  beam(c, [fx - 0.035, hl], [fx - rake - 0.035, h - 0.07], 0.02, M.glass, 0, w - t * 2, 0)                // windscreen
  for (const s of [1, -1]) if (w > 1.4 || s > 0) {                                                        // wipers
    const zz = w > 1.4 ? s * w * 0.22 : 0
    rod3(c, [fx + 0.005, hl + 0.03, zz], [fx - rake * 0.42, hl + (h - hl) * 0.45, zz + 0.12], 0.009, M.black, 5)
  }
  if (rearGlass) box(c, 0.02, (h - hl) * 0.62, w - t * 2 - 0.08, M.glass, -fx + 0.03, hl + (h - hl) * 0.52, 0, 0)
  else box(c, 0.05, h - hl - 0.05, w - t, m, -fx + 0.04, (h + hl) / 2, 0, 0.02)
  box(c, 0.26, 0.2, w - 0.2, M.black, fx - 0.26, hl + 0.04, 0, 0.04)                                       // dash
  seats.forEach((sz) => {
    box(c, 0.44, 0.12, 0.44, M.seat, -l * 0.1, hl * 0.72, sz, 0.04); box(c, 0.12, 0.62, 0.44, M.seat, -l * 0.1 - 0.22, hl * 0.72 + 0.34, sz, 0.04)
    box(c, 0.09, 0.16, 0.24, M.seat, -l * 0.1 - 0.22, hl * 0.72 + 0.72, sz, 0.03)
  })
  const sw = add(c, new THREE.TorusGeometry(0.16, 0.018, 6, 20), M.black, fx - 0.5, hl + 0.2, seats[0]); sw.rotation.y = Math.PI / 2; sw.rotation.z = 0.5
  rod3(c, [fx - 0.5, hl + 0.2, seats[0]], [fx - 0.3, hl + 0.02, seats[0]], 0.02, M.black)
  return c
}

// A telescopic boom built along its own axis, then tilted up from the pivot.
function boom(g, pivot, deg, lens, t, z = 0, { w = t * 0.84, name = true } = {}) {
  const b = new THREE.Group(); b.position.set(pivot[0], pivot[1], z); b.rotation.z = rad(deg); g.add(b)
  let at = 0, k = 1
  lens.forEach((len, i) => {
    k = 1 - i * 0.13
    const start = i ? at - 0.3 : -0.55, end = at + len, m = i % 2 ? M.orange2 : M.orange
    box(b, end - start, t * k, w * k, m, (start + end) / 2, 0, 0, 0.06)
    box(b, end - start - 0.3, 0.03, w * k * 0.4, m, (start + end) / 2, (t * k) / 2 + 0.012, 0, 0)       // top stiffener
    box(b, end - start - 0.3, 0.03, w * k * 0.4, m, (start + end) / 2, -(t * k) / 2 - 0.012, 0, 0)
    box(b, 0.2, t * k + 0.07, w * k + 0.07, M.black, end - 0.1, 0, 0, 0.03)                               // collar
    for (const s of [1, -1]) for (const v of [1, -1]) box(b, 0.1, 0.08, 0.02, M.steel, end - 0.1, v * t * k * 0.28, s * ((w * k) / 2 + 0.04), 0)   // wear pads
    at = end
  })
  for (const s of [1, -1]) {                                                                              // boom head
    box(b, 0.62, t * k * 1.3, 0.04, M.black, at + 0.2, -t * k * 0.08, s * w * k * 0.44, 0.02)
    if (name) sign(b, tex().name, lens[0] * 0.56, lens[0] * 0.56 * 0.156, lens[0] * 0.46, 0, s * (w / 2 + 0.004), 'z', s)
  }
  cyl(b, t * k * 0.34, w * k * 0.7, M.steel, at + 0.34, t * k * 0.14, 0, 'z', 20); cyl(b, t * k * 0.3, w * k * 0.7, M.steel, at + 0.32, -t * k * 0.42, 0, 'z', 20)
  cyl(b, 0.05, w * k + 0.16, M.chrome, at + 0.34, t * k * 0.14, 0, 'z', 10); cyl(b, 0.05, w * k + 0.16, M.chrome, at + 0.32, -t * k * 0.42, 0, 'z', 10)
  cyl(b, t * 0.2, w + 0.34, M.steel, 0, 0, 0, 'z', 16)                                                    // pivot pin
  box(b, at * 0.9, 0.05, 0.07, M.black, at * 0.47, (t / 2) * 0.3, w / 2 + 0.03, 0)                        // hose tray
  const a = rad(deg), world = (d, off = 0) => [pivot[0] + Math.cos(a) * d - Math.sin(a) * off, pivot[1] + Math.sin(a) * d + Math.cos(a) * off]
  return { len: at, at: world, tip: world(at + 0.32, -t * k * 0.42 - t * k * 0.3), top: world(at + 0.34, t * k * 0.48) }
}

function hookBlock(g, x, top, drop, z = 0, s = 1) {
  const by = top - drop
  for (const dx of [-0.07, 0.07]) rod3(g, [x + dx * s, top, z], [x + dx * s, by + 0.1 * s, z], 0.013, M.rope, 6)
  for (const q of [1, -1]) {
    box(g, 0.36 * s, 0.5 * s, 0.045 * s, M.yellow, x, by - 0.12 * s, z + q * 0.1 * s, 0.03)
    box(g, 0.37 * s, 0.09 * s, 0.05 * s, M.black, x, by - 0.2 * s, z + q * 0.102 * s, 0)
  }
  cyl(g, 0.17 * s, 0.14 * s, M.steel, x, by - 0.03 * s, z, 'z', 18); cyl(g, 0.04 * s, 0.3 * s, M.chrome, x, by - 0.03 * s, z, 'z', 8)
  cyl(g, 0.06 * s, 0.16 * s, M.steel, x, by - 0.44 * s, z, 'y', 12)
  const pts = [[0, 0], [0, -0.14], [0.09, -0.28], [0.04, -0.42], [-0.1, -0.42], [-0.16, -0.3], [-0.14, -0.22]].map(([a, b]) => new THREE.Vector3(x + a * s, by - 0.5 * s + b * s, z))
  add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.042 * s, 10), M.steel)
}

// Franna pick and carry: articulated, cab on the left of the front half, boom reaching over the nose.
function franna(tonnes, pose) {
  const g = new THREE.Group(), k = tonnes >= 35 ? 1.14 : tonnes >= 25 ? 1.05 : 1
  const r = 0.68, track = 2.05, travel = pose === 'travel', H = tex().hazard
  // Rear half: engine, counterweight
  box(g, 3.0, 0.6, 1.3, M.frame, -2.6, 1.15)
  box(g, 2.5, 0.95, 1.9, M.paint, -2.55, 1.95, 0, 0.16)
  box(g, 1.7, 0.03, 1.3, M.paint2, -2.55, 2.435, 0, 0)
  for (const s of [1, -1]) {
    for (let i = 0; i < 8; i++) box(g, 0.05, 0.5, 0.02, M.black, -3.35 + i * 0.2, 1.98, s * 0.955, 0)
    box(g, 0.4, 0.04, 0.03, M.chrome, -1.85, 2.2, s * 0.96, 0)
    for (const x of [2.0, -2.6]) { wheel(g, x, (s * track) / 2, r, 0.56, s); arch(g, x, (s * track) / 2, r + 0.13, 0.64) }
    ram(g, [-2.0, 1.02], [-0.15, 1.02], 0.065, s * 0.5)                                                   // steering rams
    box(g, 0.05, 0.13, 0.2, M.red, -4.38, 2.0, s * 0.85, 0.02); box(g, 0.05, 0.13, 0.12, M.amber, -4.38, 2.0, s * 0.66, 0.02)
    box(g, 0.12, 0.16, 0.06, M.steel, -4.1, 2.18, s * 0.6, 0.02)                                          // lifting lugs
    lamp(g, 3.52, 1.32, s * 0.86); lamp(g, 3.52, 1.32, s * 0.66, 1, M.lens, 0.06); box(g, 0.05, 0.08, 0.14, M.amber, 3.5, 1.32, s * 1.02, 0.02)
    box(g, 0.55, 0.34, 0.07, M.yellow, 3.62, 0.98, s * 0.26, 0.03)                                        // front lug plates
  }
  for (const x of [2.0, -2.6]) cyl(g, 0.13, track - 0.4, M.frame, x, r, 0, 'z', 12)
  for (let i = 0; i < 3; i++) box(g, 0.52, 0.34, 2.15, M.weight, -4.1, 1.22 + i * 0.36, 0, 0.07)
  sign(g, H, 1.9, 0.24, -4.365, 1.4, 0, 'x', -1); box(g, 0.02, 0.13, 0.42, M.plate, -4.37, 1.08, 0, 0)
  cyl(g, 0.085, 0.55, M.black, -1.55, 2.7, 0.72); cyl(g, 0.055, 0.6, M.chrome, -1.55, 3.2, 0.72); box(g, 0.14, 0.02, 0.12, M.chrome, -1.5, 3.51, 0.72, 0)
  cyl(g, 0.16, 0.5, M.black, -1.6, 2.68, -0.7); cyl(g, 0.19, 0.06, M.steel, -1.6, 2.95, -0.7)
  beacon(g, -3.5, 2.43, 0)
  // Articulation
  cyl(g, 0.3, 0.95, M.steel, -0.9, 1.15, 0, 'y', 20); box(g, 1.0, 0.1, 0.9, M.frame, -0.9, 1.55, 0, 0.03); box(g, 1.0, 0.1, 0.9, M.frame, -0.9, 0.76, 0, 0.03)
  // Front half
  box(g, 4.0, 0.6, 1.3, M.frame, 1.3, 1.15)
  box(g, 3.9, 0.08, 2.2, M.deck, 1.3, 1.49, 0, 0.02)
  box(g, 0.32, 0.72, 2.2, M.paint, 3.36, 1.2, 0, 0.1)
  cyl(g, 0.05, 0.75, M.chrome, 3.7, 0.98, 0, 'z', 10)
  sign(g, H, 1.2, 0.16, 3.525, 0.98, 0, 'x', 1)
  cab(g, { x: 1.6, y: 1.53, z: -0.58, l: 1.5, h: 1.45, w: 1.0, rake: 0.24 })
  beacon(g, 1.2, 2.99, -0.58)
  for (const dz of [-0.25, 0.25]) { box(g, 0.1, 0.11, 0.16, M.black, 2.05, 3.05, -0.58 + dz, 0.02); box(g, 0.02, 0.08, 0.12, M.lens, 2.105, 3.05, -0.58 + dz, 0) }
  steps(g, 1.45, 1.5, -1.2, 2, 0.5, -1)
  rail(g, [[0.7, 1.53, -1.06], [0.7, 2.5, -1.06]], 0.02, M.yellow)
  box(g, 1.25, 0.62, 0.62, M.paint, 2.0, 1.84, 0.76, 0.07); cyl(g, 0.07, 0.05, M.chrome, 2.3, 2.17, 0.76)       // hydraulic tank
  box(g, 0.9, 0.46, 0.6, M.black, 0.8, 1.76, 0.78, 0.05); box(g, 0.2, 0.03, 0.03, M.chrome, 0.8, 1.85, 1.085, 0)   // toolbox
  rail(g, [[2.6, 1.53, 1.06], [2.6, 2.45, 1.06], [0.35, 2.45, 1.06], [0.35, 1.53, 1.06]], 0.02, M.yellow)
  rail(g, [[2.6, 2.0, 1.06], [0.35, 2.0, 1.06]], 0.015, M.yellow); rail(g, [[1.5, 1.53, 1.06], [1.5, 2.45, 1.06]], 0.018, M.yellow)
  // Boom tower, boom, rams, rope and hook
  for (const s of [1, -1]) { box(g, 1.0, 1.55, 0.08, M.paint, -0.3, 2.28, 0.22 + s * 0.34, 0.04); beam(g, [0.6, 1.55], [-0.1, 2.9], 0.12, M.paint, 0.22 + s * 0.34, 0.08) }
  box(g, 0.5, 0.3, 0.6, M.paint, -0.55, 1.75, 0.22, 0.04)
  const pivot = [-0.35, 2.8], deg = travel ? 5 : 17
  const B = boom(g, pivot, deg, travel ? [4.3, 0.35] : [4.3, 2.3, 1.7], 0.5, 0.22)
  for (const s of [1, -1]) ram(g, [1.75, 1.62], B.at(2.55, -0.27), 0.085, 0.22 + s * 0.17, M.paint2)
  cyl(g, 0.2, 0.46, M.steel, -0.72, 3.22, 0.22, 'z', 18); for (const s of [1, -1]) cyl(g, 0.27, 0.03, M.frame, -0.72, 3.22, 0.22 + s * 0.24, 'z', 18)
  rod3(g, [-0.72, 3.42, 0.22], [...B.top, 0.22], 0.012, M.rope, 6)
  hookBlock(g, B.tip[0], B.tip[1], travel ? 0.42 : 1.5, 0.22, 1)
  g.scale.setScalar(k); return g
}

// All-terrain slewing crane: long carrier with a driving cab, slewing top with its own cab.
function allTerrain(tonnes, pose) {
  const g = new THREE.Group(), r = 0.7, track = 2.2, travel = pose === 'travel', H = tex().hazard
  const axles = tonnes >= 80 ? [3.9, 2.35, -1.7, -3.2, -4.7] : [3.9, 2.35, -2.7, -4.2]
  box(g, 11.9, 0.7, 1.5, M.frame, -0.3, 1.2)
  box(g, 11.6, 0.1, 2.55, M.deck, -0.5, 1.72, 0, 0.03)
  axles.forEach((x) => cyl(g, 0.13, track - 0.4, M.frame, x, r, 0, 'z', 12))
  for (const s of [1, -1]) {
    box(g, 11.6, 0.26, 0.5, M.paint, -0.5, 1.56, s * 1.03, 0.06)
    axles.forEach((x) => { wheel(g, x, (s * track) / 2, r, 0.54, s); arch(g, x, (s * track) / 2, r + 0.12, 0.6) })
    const mid = (axles[1] + axles[2]) / 2
    box(g, 1.3, 0.55, 0.46, M.paint2, mid + 0.9, 1.08, s * 1.02, 0.06); box(g, 0.22, 0.03, 0.03, M.chrome, mid + 0.9, 1.2, s * 1.26, 0)
    if (s > 0) { cyl(g, 0.3, 1.2, M.steel, mid - 0.7, 1.02, 0.95, 'x', 20); for (const dx of [-0.35, 0.35]) cyl(g, 0.31, 0.05, M.black, mid - 0.7 + dx, 1.02, 0.95, 'x', 20) }
    else box(g, 1.1, 0.5, 0.45, M.black, mid - 0.7, 1.05, -1.02, 0.05)
    lamp(g, 6.06, 1.02, s * 0.95); lamp(g, 6.06, 1.02, s * 0.74, 1, M.lens, 0.06); box(g, 0.05, 0.09, 0.16, M.amber, 6.04, 1.02, s * 1.14, 0.02)
    box(g, 0.05, 0.14, 0.26, M.red, -6.27, 1.25, s * 0.95, 0.02); box(g, 0.05, 0.14, 0.14, M.amber, -6.27, 1.25, s * 0.72, 0.02)
    steps(g, 4.9, 1.2, s * 1.3, 2, 0.55, s)
    rail(g, [[2.9, 1.77, s * 1.24], [2.9, 2.6, s * 1.24], [3.75, 2.6, s * 1.24]], 0.02, M.yellow)
    // Outriggers
    for (const x of [1.05, -5.85]) {
      const out = travel ? 1.22 : 2.8
      if (!travel) { box(g, 0.4, 0.34, 1.7, M.steel, x, 1.1, s * 1.95, 0.03); box(g, 0.3, 0.26, 1.2, M.chrome, x, 1.1, s * 2.25, 0.02) }
      cyl(g, 0.13, 0.62, M.paint, x, 1.18, s * out, 'y', 16); cyl(g, 0.15, 0.06, M.steel, x, 0.86, s * out, 'y', 16)
      cyl(g, 0.065, travel ? 0.2 : 0.78, M.chrome, x, travel ? 0.78 : 0.47, s * out, 'y', 12)
      cyl(g, 0.36, 0.07, M.black, x, travel ? 0.66 : 0.05, s * out, 'y', 22); cyl(g, 0.2, 0.05, M.steel, x, travel ? 0.71 : 0.1, s * out, 'y', 16)
    }
  }
  for (const x of [1.05, -5.85]) box(g, 0.62, 0.52, 2.56, M.paint, x, 1.1, 0, 0.05)
  // Driving cab
  cab(g, { x: 4.85, y: 1.22, l: 2.0, h: 1.55, w: 2.5, rake: 0.32, seats: [-0.6, 0.6] })
  box(g, 0.3, 0.46, 2.52, M.black, 5.92, 1.0, 0, 0.08); sign(g, H, 1.2, 0.14, 6.075, 0.88, 0, 'x', 1); box(g, 0.02, 0.13, 0.42, M.plate, 6.075, 1.08, 0, 0)
  box(g, 0.34, 0.05, 2.3, M.black, 5.62, 2.74, 0, 0.02)
  for (let i = 0; i < 4; i++) box(g, 0.03, 0.035, 1.3, M.chrome, 5.86, 1.32 + i * 0.07, 0, 0)
  beacon(g, 4.4, 2.78, 0.9); beacon(g, 4.4, 2.78, -0.9)
  box(g, 1.5, 0.55, 2.2, M.paint, 3.05, 2.05, 0, 0.1)                                                     // carrier engine cover
  for (let i = 0; i < 6; i++) for (const s of [1, -1]) box(g, 0.05, 0.3, 0.02, M.black, 2.6 + i * 0.18, 2.05, s * 1.105, 0)
  cyl(g, 0.09, 0.6, M.black, 3.55, 2.6, 1.0); cyl(g, 0.06, 0.7, M.chrome, 3.55, 3.15, 1.0)
  sign(g, H, 2.2, 0.2, -6.255, 1.0, 0, 'x', -1); box(g, 0.02, 0.13, 0.42, M.plate, -6.26, 1.28, 0, 0)
  // Slewing top
  const top = new THREE.Group(); top.position.set(-1.3, 0, 0); g.add(top)
  cyl(top, 1.05, 0.3, M.steel, 0, 1.92, 0, 'y', 36); cyl(top, 1.12, 0.06, M.frame, 0, 1.8, 0, 'y', 36)
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; cyl(top, 0.03, 0.05, M.chrome, Math.cos(a) * 0.96, 2.08, Math.sin(a) * 0.96, 'y', 6) }
  box(top, 5.2, 0.44, 2.3, M.paint, -0.8, 2.29, 0, 0.1)
  box(top, 4.2, 0.36, 0.9, M.paint2, -1.2, 2.68, 0, 0.06)
  box(top, 2.6, 0.78, 0.72, M.paint, -0.9, 2.9, 0.78, 0.1)                                                // machinery house
  for (let i = 0; i < 9; i++) box(top, 0.05, 0.42, 0.02, M.black, -1.8 + i * 0.22, 2.95, 1.145, 0)
  cyl(top, 0.07, 0.5, M.chrome, -1.9, 3.5, 0.9)
  rail(top, [[0.4, 3.29, 1.12], [0.4, 3.9, 1.12], [-2.1, 3.9, 1.12], [-2.1, 3.29, 1.12]], 0.02, M.yellow); rail(top, [[-0.85, 3.29, 1.12], [-0.85, 3.9, 1.12]], 0.018, M.yellow)
  for (let i = 0; i < 4; i++) box(top, 1.25, 0.32, 2.7, M.weight, -4.05, 2.24 + i * 0.34, 0, 0.08)        // counterweight slabs
  for (const s of [1, -1]) { box(top, 0.14, 0.18, 0.07, M.steel, -4.05, 3.5, s * 0.9, 0.02); box(top, 0.9, 1.25, 0.09, M.paint, -2.75, 3.1, s * 0.42, 0.04); box(top, 0.05, 0.14, 0.2, M.red, -4.69, 3.2, s * 1.1, 0.02) }
  sign(top, H, 2.4, 0.22, -4.68, 2.58, 0, 'x', -1)
  cyl(top, 0.3, 0.8, M.steel, -3.75, 3.82, 0, 'z', 22); for (const s of [1, -1]) cyl(top, 0.4, 0.04, M.frame, -3.75, 3.82, s * 0.42, 'z', 22)
  box(top, 0.5, 0.3, 1.0, M.frame, -3.75, 3.56, 0, 0.04)
  cab(top, { x: 1.3, y: 2.5, z: -0.96, l: 1.6, h: 1.6, w: 0.9, rake: 0.34 })
  beacon(top, 0.9, 4.12, -0.96)
  for (const dz of [-0.22, 0.22]) { box(top, 0.1, 0.11, 0.16, M.black, 1.75, 4.17, -0.96 + dz, 0.02); box(top, 0.02, 0.08, 0.12, M.lens, 1.805, 4.17, -0.96 + dz, 0) }
  steps(top, 1.3, 2.5, -1.52, 1, 0.5, -1)
  const deg = travel ? 3 : 30, pivot = [-2.6, 3.4]
  const B = boom(top, pivot, deg, travel ? [9.4, 0.4] : [9.4, 3.4, 3.0, 2.6], 0.78, 0)
  ram(top, [0.95, 2.86], B.at(4.7, -0.42), 0.17, 0, M.paint2)
  rod3(top, [-3.75, 4.12, 0], [...B.top, 0], 0.014, M.rope, 6)
  hookBlock(top, B.tip[0], B.tip[1], travel ? 0.5 : 3.6, 0, 1.5)
  return g
}

// Flat-top truck with a folding knuckle-boom crane behind the cab.
function hiabTruck(pose) {
  const g = new THREE.Group(), r = 0.52, travel = pose === 'travel', H = tex().hazard
  for (const s of [1, -1]) {
    box(g, 8.9, 0.26, 0.1, M.frame, -0.5, 0.95, s * 0.42, 0)
    wheel(g, 3.2, s * 1.04, r, 0.34, s); arch(g, 3.2, s * 1.04, r + 0.1, 0.4, M.guard)
    for (const x of [-2.6, -3.8]) { wheel(g, x, s * 1.05, r, 0.3, s); wheel(g, x, s * 0.72, r, 0.3, s); arch(g, x, s * 0.88, r + 0.1, 0.72) }
    box(g, 0.02, 0.46, 0.66, M.rubber, -4.55, 0.72, s * 0.88, 0)                                          // mud flaps
    steps(g, 3.3, 0.95, s * 1.2, 1, 0.6, s)
    lamp(g, 4.44, 0.74, s * 0.9); lamp(g, 4.44, 0.74, s * 0.7, 1, M.lens, 0.055); box(g, 0.05, 0.09, 0.16, M.amber, 4.42, 0.74, s * 1.1, 0.02)
    box(g, 0.05, 0.13, 0.26, M.red, -4.93, 1.08, s * 0.98, 0.02); box(g, 0.05, 0.13, 0.14, M.amber, -4.93, 1.08, s * 0.76, 0.02)
    box(g, 6.4, 0.14, 0.06, M.white, -1.7, 1.27, s * 1.23, 0.02)                                          // tray edge
    box(g, 6.3, 0.3, 0.04, M.white, -1.7, 1.5, s * 1.22, 0.015)                                           // drop side
    rail(g, [[1.4, 1.08, s * 1.25], [-4.8, 1.08, s * 1.25]], 0.015)                                       // tie rail
    for (let i = 0; i < 7; i++) rod3(g, [1.2 - i * 0.97, 1.08, s * 1.25], [1.2 - i * 0.97, 1.2, s * 1.25], 0.012, M.steel, 5)
    for (let i = 0; i < 4; i++) box(g, 0.06, 0.34, 0.05, M.white, 1.3 - i * 2.0, 1.5, s * 1.245, 0.01)
  }
  for (let i = 0; i < 6; i++) box(g, 0.08, 0.2, 0.84, M.frame, 3.4 - i * 1.6, 0.95, 0, 0)
  cyl(g, 0.1, 1.9, M.frame, 3.2, r, 0, 'z', 10); for (const x of [-2.6, -3.8]) { cyl(g, 0.11, 1.9, M.frame, x, r, 0, 'z', 10); cyl(g, 0.22, 0.3, M.frame, x, r, 0, 'x', 14) }
  rod3(g, [2.2, 0.7, 0], [-2.5, r, 0], 0.045, M.steel)                                                    // tailshaft
  // Cab
  cab(g, { x: 3.25, y: 0.9, l: 2.0, h: 2.1, w: 2.4, rake: 0.14, low: 0.5, m: M.white, seats: [-0.6, 0.6] })
  box(g, 0.05, 0.55, 1.5, M.black, 4.26, 1.33, 0, 0.02)
  for (let i = 0; i < 5; i++) box(g, 0.03, 0.035, 1.4, M.chrome, 4.29, 1.13 + i * 0.1, 0, 0)
  box(g, 0.02, 0.08, 0.5, M.chrome, 4.27, 1.72, 0, 0)
  box(g, 0.26, 0.38, 2.46, M.black, 4.3, 0.72, 0, 0.08); box(g, 0.02, 0.12, 0.4, M.plate, 4.435, 0.62, 0, 0)
  box(g, 0.36, 0.05, 2.3, M.black, 4.24, 2.98, 0, 0.02)
  box(g, 0.24, 0.07, 1.1, M.black, 3.2, 3.04, 0, 0.02); beacon(g, 3.2, 3.07, 0.42); beacon(g, 3.2, 3.07, -0.42)
  cyl(g, 0.3, 1.2, M.rim, 0.75, 0.72, -0.88, 'x', 22); for (const dx of [-0.35, 0.35]) cyl(g, 0.31, 0.05, M.black, 0.75 + dx, 0.72, -0.88, 'x', 22)   // fuel tank
  cyl(g, 0.05, 0.05, M.chrome, 0.9, 1.03, -0.88)
  box(g, 0.8, 0.46, 0.5, M.black, 0.55, 0.75, 0.9, 0.05)                                                  // battery box
  for (const y of [0.62, 0.86]) cyl(g, 0.11, 0.8, M.steel, -0.6, y, 0.92, 'x', 14)                        // air tanks
  cyl(g, 0.09, 1.3, M.black, 2.08, 2.0, 1.0); cyl(g, 0.06, 0.6, M.chrome, 2.08, 2.9, 1.0)                 // exhaust stack
  box(g, 0.9, 0.48, 0.5, M.white, -0.95, 0.8, -0.92, 0.05); box(g, 0.2, 0.03, 0.03, M.chrome, -0.95, 0.9, -1.18, 0)
  // Tray
  box(g, 6.4, 0.14, 1.0, M.frame, -1.7, 1.15, 0, 0)
  box(g, 6.4, 0.1, 2.44, M.wood, -1.7, 1.29, 0, 0.01)
  for (let i = 1; i < 10; i++) box(g, 6.4, 0.006, 0.014, M.black, -1.7, 1.341, -1.22 + i * 0.244, 0)
  box(g, 0.04, 0.3, 2.44, M.white, -4.9, 1.5, 0, 0.015)
  box(g, 0.09, 1.15, 0.09, M.white, 1.46, 1.9, 1.17, 0.02); box(g, 0.09, 1.15, 0.09, M.white, 1.46, 1.9, -1.17, 0.02); box(g, 0.09, 0.09, 2.44, M.white, 1.46, 2.46, 0, 0.02)
  for (let i = 1; i < 12; i++) rod3(g, [1.46, 1.34, -1.17 + i * 0.195], [1.46, 2.44, -1.17 + i * 0.195], 0.012, M.steel, 5)
  box(g, 0.1, 0.12, 2.3, M.frame, -4.86, 0.6, 0, 0.02); sign(g, H, 2.2, 0.1, -4.915, 0.6, 0, 'x', -1); box(g, 0.02, 0.12, 0.4, M.plate, -4.93, 0.86, 0, 0)
  // Crane
  const cx = 1.87
  box(g, 0.34, 0.26, 2.42, M.black, cx, 1.02, 0, 0.03); box(g, 0.62, 0.42, 1.2, M.black, cx, 1.24, 0, 0.06)
  for (const s of [1, -1]) {
    const out = travel ? 1.12 : 1.8
    if (!travel) box(g, 0.22, 0.18, 0.75, M.chrome, cx, 1.02, s * 1.5, 0.02)
    cyl(g, 0.09, 0.6, M.orange, cx, 1.1, s * out, 'y', 14); cyl(g, 0.05, travel ? 0.2 : 0.75, M.chrome, cx, travel ? 0.72 : 0.44, s * out, 'y', 10)
    cyl(g, 0.2, 0.05, M.black, cx, travel ? 0.6 : 0.04, s * out, 'y', 16)
  }
  cyl(g, 0.3, 0.34, M.black, cx, 1.6, 0, 'y', 20); cyl(g, 0.2, 1.5, M.orange, cx, 2.4, 0, 'y', 18); box(g, 0.5, 0.36, 0.5, M.orange, cx, 3.1, 0, 0.06)
  box(g, 0.3, 0.4, 0.16, M.black, cx + 0.05, 1.9, 0.3, 0.03)                                              // valve bank
  for (let i = 0; i < 5; i++) rod3(g, [cx - 0.05 + i * 0.05, 2.1, 0.34], [cx - 0.05 + i * 0.05, 2.26, 0.4], 0.008, M.chrome, 4)
  const p = travel ? [[cx, 3.1], [0.3, 3.45], [1.45, 2.25]] : [[cx, 3.1], [-0.9, 4.6], [-3.5, 3.95]]
  beam(g, p[0], p[1], 0.34, M.orange, 0, 0.3); beam(g, p[1], p[2], 0.28, M.orange2, 0, 0.25)
  p.slice(0, 2).forEach(([x, y]) => { cyl(g, 0.21, 0.42, M.black, x, y, 0, 'z', 16); cyl(g, 0.06, 0.5, M.chrome, x, y, 0, 'z', 8) })
  ram(g, [cx - 0.3, 2.05], lerp(p[0], p[1], travel ? 0.6 : 0.5).map((v, i) => v - (i ? 0.2 : 0)), 0.075, 0, M.frame)
  const up = (q, d) => [q[0], q[1] + d]
  ram(g, up(lerp(p[0], p[1], 0.45), 0.26), up(lerp(p[1], p[2], 0.3), travel ? -0.26 : 0.26), 0.06, 0, M.frame)
  const lean = Math.atan2(p[0][1] - p[1][1], p[0][0] - p[1][0])
  for (const q of [1, -1]) sign(g, tex().name, 1.5, 0.23, ...lerp(p[0], p[1], 0.5), q * 0.153, 'z', q).rotation.z = q * lean
  if (!travel) {
    const d = [p[2][0] - p[1][0], p[2][1] - p[1][1]], n = Math.hypot(...d), e = [p[2][0] + (d[0] / n) * 1.1, p[2][1] + (d[1] / n) * 1.1]
    beam(g, lerp(p[1], p[2], 0.7), e, 0.2, M.orange, 0, 0.18); box(g, 0.14, 0.34, 0.3, M.black, p[2][0], p[2][1], 0, 0.02)
    hookBlock(g, e[0], e[1] - 0.1, 0.9, 0, 0.75)
  }
  return g
}

// Articulating boom lift: compact base, turret, riser, telescopic boom, jib and a basket.
function boomLift(pose) {
  const g = new THREE.Group(), r = 0.46, travel = pose === 'travel'
  box(g, 2.6, 0.5, 1.4, M.frame, 0, 0.74, 0, 0.08)
  for (const x of [0.9, -0.9]) { cyl(g, 0.1, 1.9, M.frame, x, r, 0, 'z', 10); for (const s of [1, -1]) wheel(g, x, s * 1.02, r, 0.38, s) }
  for (const s of [1, -1]) { box(g, 0.9, 0.3, 0.3, M.frame, 0, 0.8, s * 0.82, 0.04); ram(g, [0.3, 0.62], [0.85, 0.62], 0.04, s * 0.55) }
  cyl(g, 0.62, 0.16, M.steel, 0, 1.08, 0, 'y', 28)
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; cyl(g, 0.022, 0.04, M.chrome, Math.cos(a) * 0.55, 1.17, Math.sin(a) * 0.55, 'y', 6) }
  box(g, 2.2, 0.16, 1.5, M.frame, -0.2, 1.24, 0, 0.04)
  for (const s of [1, -1]) {                                                                              // turret covers
    box(g, 1.9, 0.82, 0.42, M.orange, -0.25, 1.72, s * 0.56, 0.12)
    for (let i = 0; i < 6; i++) box(g, 0.05, 0.3, 0.02, M.black, -0.8 + i * 0.16, 1.75, s * 0.775, 0)
    box(g, 0.2, 0.03, 0.03, M.chrome, 0.35, 1.9, s * 0.78, 0)
    sign(g, tex().name, 0.9, 0.14, -0.3, 2.0, s * 0.772, 'z', s)
  }
  box(g, 0.62, 0.82, 1.56, M.weight, -1.5, 1.7, 0, 0.12)
  beacon(g, -1.5, 2.11, 0.5)
  const p = travel ? [[0.3, 1.7], [-1.0, 2.75], [2.6, 3.05], [3.25, 2.35]] : [[0.3, 1.7], [-1.25, 4.1], [2.9, 6.3], [3.85, 5.6]]
  for (const dz of [0.14, -0.14]) { beam(g, p[0], p[1], 0.2, M.paint, dz, 0.16); beam(g, [p[0][0] + 0.42, p[0][1] + 0.06], [p[1][0] + 0.42, p[1][1] + 0.06], 0.14, M.paint2, dz, 0.12) }
  ram(g, [p[0][0] + 0.7, p[0][1] - 0.2], lerp([p[0][0] + 0.2, p[0][1]], [p[1][0] + 0.2, p[1][1]], 0.62), 0.07, 0)
  box(g, 0.7, 0.62, 0.56, M.paint, p[1][0] + 0.2, p[1][1] + 0.05, 0, 0.08)
  const split = lerp(p[1], p[2], 0.62)
  beam(g, p[1], split, 0.34, M.orange, 0, 0.3); beam(g, lerp(p[1], p[2], 0.5), p[2], 0.25, M.orange2, 0, 0.22)
  const c1 = lerp(p[1], p[2], 0.6); box(g, 0.14, 0.4, 0.36, M.black, c1[0], c1[1], 0, 0.03).rotation.z = Math.atan2(p[2][1] - p[1][1], p[2][0] - p[1][0])
  ram(g, [p[1][0] + 0.5, p[1][1] - 0.22], [lerp(p[1], p[2], 0.42)[0], lerp(p[1], p[2], 0.42)[1] - 0.2], 0.065, 0)
  rod3(g, [p[1][0], p[1][1] + 0.2, 0.17], [p[2][0], p[2][1] + 0.16, 0.17], 0.025, M.black, 6)             // cable track
  cyl(g, 0.17, 0.36, M.black, p[2][0], p[2][1], 0, 'z', 14)
  beam(g, p[2], p[3], 0.16, M.paint, 0.09, 0.07); beam(g, p[2], p[3], 0.16, M.paint, -0.09, 0.07)
  ram(g, [p[2][0] + 0.1, p[2][1] - 0.2], lerp(p[2], p[3], 0.8), 0.04, 0)
  const bx = p[3][0] + 0.5, by = p[3][1] - 0.6, bw = 1.7, bl = 0.9                                         // basket
  box(g, 0.3, 0.5, 0.4, M.black, p[3][0] + 0.02, p[3][1] - 0.25, 0, 0.04)
  box(g, bl, 0.06, bw, M.deck, bx, by, 0, 0.01)
  for (const s of [1, -1]) {
    box(g, bl, 0.14, 0.02, M.orange, bx, by + 0.1, (s * bw) / 2, 0); box(g, 0.02, 0.14, bw, M.orange, bx + (s * bl) / 2, by + 0.1, 0, 0)
    for (const q of [1, -1]) rod3(g, [bx + (q * bl) / 2, by, (s * bw) / 2], [bx + (q * bl) / 2, by + 1.1, (s * bw) / 2], 0.022, M.orange)
    for (const y of [0.55, 1.1]) { rod3(g, [bx - bl / 2, by + y, (s * bw) / 2], [bx + bl / 2, by + y, (s * bw) / 2], 0.02, M.orange); rod3(g, [bx + (s * bl) / 2, by + y, -bw / 2], [bx + (s * bl) / 2, by + y, bw / 2], 0.02, M.orange) }
    for (const dz of [-0.42, 0, 0.42]) rod3(g, [bx + (s * bl) / 2, by, dz], [bx + (s * bl) / 2, by + 1.1, dz], 0.014, M.orange, 5)
  }
  box(g, 0.24, 0.3, 0.5, M.black, bx + 0.32, by + 1.16, 0, 0.04); for (const dz of [-0.12, 0.12]) rod3(g, [bx + 0.3, by + 1.3, dz], [bx + 0.26, by + 1.42, dz], 0.012, M.chrome, 5)
  return g
}

// Fold every part into one mesh per material.
function bake(root) {
  root.updateMatrixWorld(true)
  const by = new Map()
  root.traverse((o) => {
    if (!o.isMesh) return
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
    geo.applyMatrix4(o.matrixWorld)
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k)
    if (!by.has(o.material)) by.set(o.material, [])
    by.get(o.material).push(geo); o.geometry.dispose()
  })
  const out = new THREE.Group()
  for (const [m, geos] of by) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), m); geos.forEach((x) => x.dispose())
    mesh.castShadow = !m.transparent; mesh.receiveShadow = !m.transparent; if (m.transparent) mesh.renderOrder = 2
    out.add(mesh)
  }
  return out
}

export function modelKind(asset) {
  if (asset?.type === 'Pick and carry') return 'franna'
  if (asset?.type === 'Slewing') return 'slewing'
  if (asset?.kind === 'truck') return 'truck'
  if (asset?.kind === 'platform') return 'platform'
  return asset?.kind === 'crane' ? 'franna' : 'truck'
}

// pose: 'show' has the boom up for the fleet pages, 'travel' has it stowed for the road.
export function buildModel(asset, pose = 'show') {
  const kind = modelKind(asset), t = Number(asset?.tonnes) || 0
  const g = kind === 'franna' ? franna(t, pose) : kind === 'slewing' ? allTerrain(t, pose) : kind === 'platform' ? boomLift(pose) : hiabTruck(pose)
  const wrap = new THREE.Group(); wrap.add(bake(g)); return wrap
}
export const modelKey = (asset, pose = 'show') => `${modelKind(asset)}-${Number(asset?.tonnes) || 0}-${pose}`
