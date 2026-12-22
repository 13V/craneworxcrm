// The 3D fleet. The machines are modelled in Blender (see /models) and downloaded one at a time, when first needed.
// Units are metres. +x is the front of the machine, +y is up, the wheels sit on y = 0.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

const FILES = import.meta.glob('../assets/models/*.glb', { query: '?url', import: 'default', eager: true })
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const loads = new Map()

function modelKind(asset) {
  const t = Number(asset?.tonnes) || 0
  if (asset?.type === 'Slewing') return 'slewing'
  if (asset?.kind === 'platform') return 'platform'
  if (asset?.kind === 'crane') return t >= 35 ? 'franna40' : t >= 25 ? 'franna25' : 'franna20'
  return 'truck'
}
// pose: 'show' has the boom up for the fleet pages, 'travel' has it stowed for the road.
export const modelKey = (asset, pose = 'show') => `${modelKind(asset)}-${pose}`

function prepare(scene) {
  scene.traverse((o) => {
    if (!o.isMesh) return
    const m = o.material, clear = m.transparent
    o.castShadow = !clear; o.receiveShadow = !clear
    if (m.map) { m.map.anisotropy = 8; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.depthWrite = false; o.renderOrder = 1 }
    else if (clear) { m.depthWrite = false; m.side = THREE.DoubleSide; m.envMapIntensity = 1.6; o.renderOrder = 2 }
  })
  return scene
}
// Resolves to a fresh copy that shares its shapes and paint with every other copy.
export function loadModel(asset, pose = 'show') {
  const key = modelKey(asset, pose)
  if (!loads.has(key)) {
    const p = loader.loadAsync(FILES[`../assets/models/${key}.glb`]).then((g) => prepare(g.scene))
    p.catch(() => loads.delete(key))   // a dropped connection shouldn't stop the next try
    loads.set(key, p)
  }
  return loads.get(key).then((scene) => scene.clone())
}

// A photo studio for the paint, chrome and glass to reflect: long softboxes overhead and at the sides, dark floor.
export function studio(renderer) {
  const room = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer)
  const add = (geo, color, i, pos, look) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...pos); if (look) m.lookAt(0, 0, 0); room.add(m) }
  const dome = new THREE.SphereGeometry(40, 32, 24), c = [], p = dome.attributes.position, col = new THREE.Color()
  for (let i = 0; i < p.count; i++) { const h = p.getY(i) / 40; col.set(h < -0.04 ? '#5b6066' : '#aab6c2').lerp(new THREE.Color(h < -0.04 ? '#33373b' : '#e6edf4'), Math.min(1, Math.abs(h) * 1.4)); c.push(col.r, col.g, col.b) }
  dome.setAttribute('color', new THREE.Float32BufferAttribute(c, 3))
  room.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })))
  for (const x of [-13, 0, 13]) add(new THREE.PlaneGeometry(6, 30), '#ffffff', 2.4, [x, 22, 0], true)
  add(new THREE.PlaneGeometry(26, 7), '#fff6ea', 2.2, [8, 9, 26], true)
  add(new THREE.PlaneGeometry(18, 6), '#eaf2ff', 2, [-24, 8, -12], true)
  add(new THREE.PlaneGeometry(4, 14), '#ffffff', 3, [28, 8, 4], true)
  const t = pm.fromScene(room, 0.015).texture; pm.dispose(); room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose() })
  return t
}
