import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { buildModel, modelKey } from './models.js'

// One WebGL renderer draws every model and the picture is copied onto each card's own canvas,
// so a page of machines never runs into the browser's limit on 3D canvases.
let shared = null
function stage() {
  if (shared) return shared
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setClearColor(0x000000, 0)
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap
  const scene = new THREE.Scene()
  // A studio room for the paint, chrome and glass to reflect.
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.75; pmrem.dispose()
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a94a0, 0.55))
  const sun = new THREE.DirectionalLight(0xfff4e6, 2.6); sun.position.set(7, 14, 9); sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 50 }); scene.add(sun)
  const fill = new THREE.DirectionalLight(0xdfe9f5, 0.5); fill.position.set(-8, 4, -6); scene.add(fill)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.22 }))
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor)
  // Soft shadow on the ground.
  const c = document.createElement('canvas'); c.width = c.height = 128
  const x = c.getContext('2d'), grad = x.createRadialGradient(64, 64, 4, 64, 64, 62)
  grad.addColorStop(0, 'rgba(15,23,32,.26)'); grad.addColorStop(1, 'rgba(15,23,32,0)'); x.fillStyle = grad; x.fillRect(0, 0, 128, 128)
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }))
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.01; scene.add(shadow)
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 400)
  shared = { renderer, scene, camera, shadow, cache: new Map() }
  return shared
}
function modelFor(asset) {
  const st = stage(), key = modelKey(asset)
  if (!st.cache.has(key)) {
    const model = buildModel(asset), boxed = new THREE.Box3().setFromObject(model)
    const centre = boxed.getCenter(new THREE.Vector3()), size = boxed.getSize(new THREE.Vector3())
    model.position.set(-centre.x, 0, -centre.z)
    const holder = new THREE.Group(); holder.add(model)
    st.cache.set(key, { holder, size, radius: Math.max(size.x, size.z) / 2, height: size.y })
  }
  return st.cache.get(key)
}

export function webglOk() {
  try { stage(); return true } catch { return false }
}

function draw(canvas, asset, yaw, tilt) {
  const st = stage(), m = modelFor(asset)
  const w = canvas.clientWidth, h = canvas.clientHeight
  if (!w || !h) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr) }
  st.renderer.setPixelRatio(1); st.renderer.setSize(canvas.width, canvas.height, false)
  st.scene.add(m.holder); m.holder.rotation.y = yaw
  st.shadow.scale.set(m.size.x * 1.25, m.size.z * 2.1, 1); st.shadow.rotation.z = yaw
  // Frame the whole machine whatever shape the canvas is.
  const cam = st.camera; cam.aspect = w / h
  const vFov = (cam.fov * Math.PI) / 180, hFov = 2 * Math.atan(Math.tan(vFov / 2) * cam.aspect)
  // Wide enough for the length when it's side-on, tall enough for the boom, plus room for depth.
  const dist = Math.max(m.radius / Math.tan(hFov / 2), (m.height * 0.56) / Math.tan(vFov / 2)) * 1.06 + m.radius * 0.55
  cam.position.set(0, m.height / 2 + dist * Math.sin(tilt), dist * Math.cos(tilt)); cam.lookAt(0, m.height * 0.46, 0); cam.updateProjectionMatrix()
  st.renderer.render(st.scene, cam)
  st.scene.remove(m.holder)
  const ctx = canvas.getContext('2d'); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(st.renderer.domElement, 0, 0)
}

const REST = -0.62 // three-quarter view, nose towards the viewer's right

// spin: 'hover' turns while the pointer is over it, 'drag' can be turned by hand and drifts slowly.
export default function Model3D({ asset, spin = 'hover', className = '', label }) {
  const ref = useRef(null)
  const key = modelKey(asset)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let yaw = REST, raf = 0, over = false, dragging = null, alive = true, idle = spin === 'drag'
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const paint = () => { try { draw(canvas, asset, yaw, 0.2) } catch { /* no 3D on this device */ } }
    const tick = () => {
      raf = 0
      if (!alive) return
      if (dragging) { paint(); return }
      if (over || (idle && !still)) { yaw += over && spin === 'hover' ? 0.02 : 0.004; paint(); raf = requestAnimationFrame(tick) }
      else if (spin === 'hover' && Math.abs(yaw - REST) > 0.01) {       // ease back to the resting angle
        const full = Math.PI * 2, d = ((((REST - yaw) % full) + full + Math.PI) % full) - Math.PI
        yaw += d * 0.14; if (Math.abs(d) < 0.012) yaw = REST
        paint(); raf = requestAnimationFrame(tick)
      }
    }
    const kick = () => { if (!raf) raf = requestAnimationFrame(tick) }
    const enter = () => { over = true; if (!still) kick() }
    const leave = () => { over = false; kick() }
    const down = (e) => { if (spin !== 'drag') return; dragging = { x: e.clientX, yaw }; idle = false; canvas.setPointerCapture?.(e.pointerId) }
    const move = (e) => { if (!dragging) return; yaw = dragging.yaw + (e.clientX - dragging.x) * 0.012; paint() }
    const up = () => { dragging = null }
    canvas.addEventListener('pointerenter', enter); canvas.addEventListener('pointerleave', leave)
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)
    const ro = new ResizeObserver(() => paint()); ro.observe(canvas)
    paint(); if (idle && !still) kick()
    return () => {
      alive = false; cancelAnimationFrame(raf); ro.disconnect()
      canvas.removeEventListener('pointerenter', enter); canvas.removeEventListener('pointerleave', leave)
      canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up)
    }
  }, [key, spin]) // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={ref} className={`m3d ${spin === 'drag' ? 'm3d-drag' : ''} ${className}`} role="img" aria-label={label || `3D model of ${asset.name}`} />
}
