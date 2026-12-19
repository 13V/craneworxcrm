// Low-poly 3D models of the fleet, built from simple shapes so nothing has to be downloaded.
// Units are metres. +x is the front of the machine, +y is up, the wheels sit on y = 0.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.08, side: THREE.DoubleSide, ...o })
const M = {
  body: mat('#33475b'), dark: mat('#1b2530'), boom: mat('#e8670c', { roughness: 0.5 }), boom2: mat('#f08a3c', { roughness: 0.5 }),
  glass: mat('#a9cdea', { roughness: 0.15, metalness: 0.3 }), tyre: mat('#0f141a', { roughness: 0.9 }), hub: mat('#c9d2da', { metalness: 0.4, roughness: 0.4 }),
  steel: mat('#8d99a5', { metalness: 0.5, roughness: 0.45 }), weight: mat('#56626e'), deck: mat('#4a5a6a'), white: mat('#eef2f5'), lamp: mat('#ffb020', { emissive: '#ff9a00', emissiveIntensity: 0.6 }),
}

function box(g, w, h, d, m, x, y, z = 0, r = 0.06) {
  const geo = r > 0 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.2, h / 2.2, d / 2.2)) : new THREE.BoxGeometry(w, h, d)
  const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); g.add(mesh); return mesh
}
// A square beam between two points in the side view (same z).
function beam(g, a, b, t, m, z = 0, w = t) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy)
  const mesh = box(g, len, t, w, m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z, 0.03)
  mesh.rotation.z = Math.atan2(dy, dx); return mesh
}
function rod(g, a, b, r, m, z = 0) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy)
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), m)
  mesh.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z); mesh.rotation.z = Math.atan2(dy, dx) - Math.PI / 2; g.add(mesh); return mesh
}
function wheel(g, x, z, r = 0.6, w = 0.45) {
  const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 22), M.tyre); t.rotation.x = Math.PI / 2; t.position.set(x, r, z); g.add(t)
  const h = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, w + 0.04, 14), M.hub); h.rotation.x = Math.PI / 2; h.position.set(x, r, z); g.add(h)
}
const axle = (g, x, track, r, w) => { wheel(g, x, track / 2, r, w); wheel(g, x, -track / 2, r, w) }
function cab(g, l, h, w, x, y, z = 0) {
  box(g, l, h, w, M.body, x, y, z, 0.12)
  box(g, l * 0.5, h * 0.48, w + 0.03, M.glass, x + l * 0.12, y + h * 0.14, z, 0.05)          // side windows
  box(g, 0.05, h * 0.5, w * 0.84, M.glass, x + l / 2 + 0.005, y + h * 0.13, z, 0.02)          // windscreen
}
function hook(g, x, top, drop, z = 0) {
  rod(g, [x, top], [x, top - drop], 0.025, M.dark, z)
  box(g, 0.28, 0.34, 0.2, M.lamp, x, top - drop - 0.17, z, 0.05)
  const h = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.04, 8, 14, Math.PI * 1.4), M.steel); h.position.set(x, top - drop - 0.46, z); h.rotation.z = Math.PI * 0.8; g.add(h)
}
const beacon = (g, x, y, z = 0) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.12, 10), M.lamp); b.position.set(x, y, z); g.add(b) }
// A telescopic boom from a pivot point, at an angle (degrees above flat), returning where the tip is.
function telescopic(g, pivot, deg, lens, t, z = 0) {
  const a = (deg * Math.PI) / 180, dir = [Math.cos(a), Math.sin(a)]
  let at = 0, tip = pivot
  lens.forEach((len, i) => {
    const start = Math.max(0, at - (i ? 0.5 : 0)), end = at + len
    const p1 = [pivot[0] + dir[0] * start, pivot[1] + dir[1] * start], p2 = [pivot[0] + dir[0] * end, pivot[1] + dir[1] * end]
    beam(g, p1, p2, t * (1 - i * 0.17), i % 2 ? M.boom2 : M.boom, z); at = end; tip = p2
  })
  return tip
}

// Franna pick and carry: articulated, cab up front, boom reaching over the nose.
function franna(tonnes, pose) {
  const g = new THREE.Group(), big = tonnes >= 35, k = big ? 1.14 : tonnes >= 25 ? 1.04 : 1
  const r = 0.66, track = 2.0
  box(g, 3.5, 0.75, 2.2, M.body, -2.0, 1.2)                                   // rear frame
  box(g, 2.5, 0.8, 1.9, M.body, -2.4, 1.95, 0, 0.14)                          // engine cover
  box(g, 0.5, 0.95, 2.2, M.weight, -3.95, 1.5, 0, 0.1)                        // counterweight
  box(g, 3.0, 0.7, 2.2, M.body, 1.7, 1.15)                                    // front frame
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.9, 14), M.steel); pin.position.set(-0.05, 1.15, 0); g.add(pin)
  cab(g, 1.35, 1.35, 1.05, 1.0, 2.15, -0.55)
  beacon(g, 0.7, 2.9, -0.55)
  box(g, 0.25, 0.5, 2.3, M.dark, 3.25, 0.95, 0, 0.05)                         // front bumper
  box(g, 0.08, 0.16, 0.3, M.white, 3.38, 1.1, 0.8, 0.02); box(g, 0.08, 0.16, 0.3, M.white, 3.38, 1.1, -0.8, 0.02)
  axle(g, 2.2, track, r, 0.5); axle(g, -2.3, track, r, 0.5)
  if (big) axle(g, -3.75, track, r, 0.5)
  ;[2.2, -2.3].forEach((x) => { box(g, 1.7, 0.1, 0.56, M.dark, x, 1.42, 1.0, 0.03); box(g, 1.7, 0.1, 0.56, M.dark, x, 1.42, -1.0, 0.03) })
  const pivot = [-2.7, 2.55], deg = pose === 'travel' ? 7 : 16
  box(g, 0.7, 0.9, 0.9, M.body, -2.7, 2.3, 0.3, 0.08)                         // boom foot
  const tip = telescopic(g, pivot, deg, pose === 'travel' ? [5.6, 1.2] : [5.6, 2.6, 1.6], 0.56, 0.3)
  rod(g, [0.9, 1.5], [pivot[0] + 3.2 * Math.cos(deg * Math.PI / 180), pivot[1] + 3.2 * Math.sin(deg * Math.PI / 180) - 0.25], 0.11, M.steel, 0.3)
  hook(g, tip[0] - 0.15, tip[1] - 0.2, pose === 'travel' ? 0.5 : 1.5, 0.3)
  g.scale.setScalar(k); return g
}

// All-terrain slewing crane: long carrier, driving cab up front, slewing top with its own cab.
function allTerrain(tonnes, pose) {
  const g = new THREE.Group(), r = 0.68, track = 2.15
  box(g, 11.2, 0.8, 2.5, M.body, 0, 1.3)                                      // carrier
  box(g, 10.6, 0.12, 2.6, M.deck, -0.2, 1.76, 0, 0.03)
  cab(g, 2.0, 1.45, 2.5, 4.9, 1.95)
  beacon(g, 4.6, 2.75, 0.8); beacon(g, 4.6, 2.75, -0.8)
  box(g, 0.25, 0.5, 2.55, M.dark, 6.0, 1.0, 0, 0.05)
  ;(tonnes >= 80 ? [3.9, 2.4, -1.6, -3.1, -4.6] : [3.9, 2.3, -2.6, -4.1]).forEach((x) => axle(g, x, track, r, 0.52))
  ;[0.6, -5.2].forEach((x) => { box(g, 0.5, 0.45, 2.7, M.steel, x, 1.05, 0, 0.04); if (pose !== 'travel') [1.9, -1.9].forEach((z) => { box(g, 0.34, 0.34, 1.3, M.steel, x, 1.05, z, 0.03); box(g, 0.2, 0.95, 0.2, M.steel, x, 0.55, z * 1.3, 0.03); box(g, 0.7, 0.1, 0.7, M.dark, x, 0.06, z * 1.3, 0.02) }) })
  const top = new THREE.Group(); top.position.set(-1.3, 0, 0); g.add(top)
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.3, 24), M.steel); ring.position.y = 1.95; top.add(ring)
  box(top, 5.2, 0.95, 2.4, M.body, -0.9, 2.6, 0, 0.1)
  box(top, 1.3, 1.5, 2.6, M.weight, -3.6, 2.6, 0, 0.14)                        // counterweight
  cab(top, 1.5, 1.5, 0.95, 1.3, 2.95, -0.85)
  const deg = pose === 'travel' ? 4 : 28, pivot = [-2.6, 3.35]
  const tip = telescopic(top, pivot, deg, pose === 'travel' ? [9.2] : [9.2, 4.2, 3.4], 0.78, 0.25)
  const a = deg * Math.PI / 180
  rod(top, [0.4, 2.9], [pivot[0] + 4.6 * Math.cos(a), pivot[1] + 4.6 * Math.sin(a) - 0.35], 0.15, M.steel, 0.25)
  hook(top, tip[0] - 0.2, tip[1] - 0.3, pose === 'travel' ? 0.5 : 3.2, 0.25)
  return g
}

// Flat-top truck with a folding knuckle-boom crane behind the cab.
function hiabTruck(pose) {
  const g = new THREE.Group(), r = 0.52
  box(g, 8.6, 0.35, 1.0, M.dark, -0.4, 0.95, 0, 0.03)                         // chassis rails
  cab(g, 2.0, 2.0, 2.4, 3.2, 1.95)
  box(g, 0.2, 0.55, 2.45, M.dark, 4.25, 0.75, 0, 0.05)
  box(g, 0.08, 0.16, 0.34, M.white, 4.33, 0.95, 0.85, 0.02); box(g, 0.08, 0.16, 0.34, M.white, 4.33, 0.95, -0.85, 0.02)
  beacon(g, 3.0, 3.0)
  box(g, 6.2, 0.2, 2.45, M.deck, -1.65, 1.3, 0, 0.03)                         // tray
  box(g, 6.2, 0.12, 2.5, M.body, -1.65, 1.16, 0, 0.03)
  box(g, 0.12, 1.1, 2.45, M.body, 1.42, 1.9, 0, 0.03)                         // headboard
  axle(g, 3.1, 2.05, r, 0.34)
  ;[-2.6, -3.75].forEach((x) => { axle(g, x, 2.1, r, 0.3); axle(g, x, 1.45, r, 0.3) })
  box(g, 2.5, 0.08, 0.7, M.dark, -3.15, 1.1, 1.0, 0.02); box(g, 2.5, 0.08, 0.7, M.dark, -3.15, 1.1, -1.0, 0.02)
  box(g, 0.7, 0.5, 2.3, M.body, 1.85, 1.35, 0, 0.06)                          // crane base
  box(g, 0.42, 1.7, 0.42, M.boom, 1.85, 2.3, 0, 0.05)                         // column
  const p = pose === 'travel' ? [[1.85, 3.1], [0.3, 3.45], [1.5, 2.2]] : [[1.85, 3.1], [-0.9, 4.6], [-3.6, 3.9]]
  beam(g, p[0], p[1], 0.36, M.boom); beam(g, p[1], p[2], 0.3, M.boom2)
  rod(g, [1.85, 2.2], [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2 - 0.1], 0.08, M.steel, 0.28)
  if (pose !== 'travel') hook(g, p[2][0], p[2][1] - 0.1, 1.2)
  return g
}

// Articulating boom lift: small base, turret, Z-shaped boom and a basket.
function boomLift(pose) {
  const g = new THREE.Group(), r = 0.45
  box(g, 2.5, 0.55, 1.5, M.body, 0, 0.75, 0, 0.08)
  axle(g, 0.85, 2.0, r, 0.36); axle(g, -0.85, 2.0, r, 0.36)
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.16, 20), M.steel); ring.position.y = 1.1; g.add(ring)
  box(g, 2.3, 0.95, 1.3, M.boom, -0.2, 1.65, 0, 0.12)                         // turret
  box(g, 0.7, 0.8, 1.5, M.weight, -1.45, 1.6, 0, 0.1)
  const p = pose === 'travel' ? [[0.4, 2.1], [-1.0, 2.9], [2.6, 3.2], [3.3, 2.5]] : [[0.4, 2.1], [-1.2, 4.3], [2.9, 6.4], [3.9, 5.7]]
  beam(g, p[0], p[1], 0.3, M.body, 0.18); beam(g, [p[0][0] + 0.4, p[0][1]], [p[1][0] + 0.4, p[1][1]], 0.2, M.steel, -0.18)
  box(g, 0.5, 0.5, 0.7, M.body, p[1][0] + 0.15, p[1][1], 0, 0.06)
  beam(g, p[1], p[2], 0.32, M.boom); beam(g, p[2], p[3], 0.2, M.boom2)
  const [bx, by] = [p[3][0] + 0.45, p[3][1] - 0.55]                           // basket
  box(g, 0.9, 0.08, 1.7, M.deck, bx, by, 0, 0.02)
  ;[[0.42, 0.82], [0.42, -0.82], [-0.42, 0.82], [-0.42, -0.82]].forEach(([x, z]) => box(g, 0.06, 1.1, 0.06, M.steel, bx + x, by + 0.55, z, 0))
  ;[0.55, 1.08].forEach((h) => { box(g, 0.9, 0.06, 0.06, M.steel, bx, by + h, 0.82, 0); box(g, 0.9, 0.06, 0.06, M.steel, bx, by + h, -0.82, 0); box(g, 0.06, 0.06, 1.7, M.steel, bx + 0.42, by + h, 0, 0); box(g, 0.06, 0.06, 1.7, M.steel, bx - 0.42, by + h, 0, 0) })
  box(g, 0.2, 0.3, 0.5, M.dark, bx + 0.3, by + 1.15, 0, 0.03)
  return g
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
  const wrap = new THREE.Group(); wrap.add(g); return wrap
}
export const modelKey = (asset, pose = 'show') => `${modelKind(asset)}-${Number(asset?.tonnes) || 0}-${pose}`
