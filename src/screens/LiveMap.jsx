import { useEffect, useMemo, useRef, useState } from 'react'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import * as THREE from 'three'
import { Navigation, Maximize2, MapPin, Radio } from 'lucide-react'
import { useStore } from '../store.jsx'
import { supa } from '../supa.js'
import { PageHead, Badge } from '../ui.jsx'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { buildModel } from '../three/models.js'
import './LiveMap.css'

// Free street map with building heights (OpenStreetMap data served by OpenFreeMap, no key needed).
const STYLE = 'https://tiles.openfreemap.org/styles/liberty'
export const YARD = [138.5591, -34.8361] // Millers Road, Wingfield
const LIVE_FOR = 3 * 60 * 1000           // a truck counts as live for 3 minutes after its last position
const SHOW_FOR = 12 * 60 * 60 * 1000     // and stays on the map as "last seen" for 12 hours

const ago = (ms) => (ms < 45000 ? 'just now' : ms < 3600000 ? `${Math.round(ms / 60000)} min ago` : `${Math.round(ms / 3600000)} hr ago`)
let shadowTex = null
function shadowDisc() {
  if (!shadowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128
    const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 6, 64, 64, 62)
    g.addColorStop(0, 'rgba(15,23,32,.42)'); g.addColorStop(1, 'rgba(15,23,32,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128)
    shadowTex = new THREE.CanvasTexture(c)
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(13, 6.5), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, depthTest: false }))
  m.rotation.x = -Math.PI / 2; m.position.y = 0.03; m.renderOrder = -1; return m
}
const turn = (from, to, t) => from + ((((to - from) % 360) + 540) % 360 - 180) * t

/* ---------------- The map itself: give it trucks, it draws and animates them ---------------- */
// trucks: [{ id, lng, lat, heading, at (ms), live, asset, name, sub }]
export function MapView({ trucks, followId, onFollow }) {
  const box = useRef(null)
  const ref = useRef({ map: null, items: new Map(), follow: null, locked: false, raf: 0 })
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const onFollowRef = useRef(onFollow); onFollowRef.current = onFollow

  useEffect(() => {
    const R = ref.current
    let map
    try {
      map = new maplibregl.Map({ container: box.current, style: STYLE, center: YARD, zoom: 12.4, pitch: 58, bearing: -14, maxPitch: 80, attributionControl: { compact: true } })
    } catch { setFailed(true); return }
    R.map = map
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right')
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left')
    const yard = document.createElement('div'); yard.className = 'lm-yard'; yard.textContent = 'Craneworx yard'
    new maplibregl.Marker({ element: yard, anchor: 'bottom' }).setLngLat(YARD).addTo(map)

    const scene = new THREE.Scene(), camera = new THREE.Camera()
    scene.add(new THREE.HemisphereLight(0xffffff, 0x77808a, 1.7))
    const sun = new THREE.DirectionalLight(0xffffff, 2.0); sun.position.set(5, 12, 7); scene.add(sun)
    let renderer
    // Where a truck is right now, between its last two reports.
    const spot = (it, now) => {
      const t = it.dur ? Math.min(1, (now - it.t0) / it.dur) : 1
      return { lng: it.from.lng + (it.to.lng - it.from.lng) * t, lat: it.from.lat + (it.to.lat - it.from.lat) * t, heading: turn(it.from.heading, it.to.heading, t), moving: t < 1 }
    }
    R.spot = spot; R.scene = scene
    const layer = {
      id: 'trucks-3d', type: 'custom', renderingMode: '3d',
      onAdd(m, gl) { renderer = new THREE.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true }); renderer.autoClear = false
        // Reflections for the paint and chrome. The map shares this drawing context, so hand it back clean.
        try { const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.7; pm.dispose() } catch { /* plain lighting */ }
        renderer.resetState()
      },
      render(gl, args) {
        const main = new THREE.Matrix4().fromArray(args?.defaultProjectionData?.mainMatrix || args)
        const now = performance.now(), c = map.getCenter()
        const mpp = (40075016.686 * Math.cos((c.lat * Math.PI) / 180)) / (512 * 2 ** map.getZoom())
        const grow = Math.max(2.4, (64 * mpp) / 8)   // keep trucks big enough to see from city height
        renderer.resetState()
        renderer.clearDepth()                         // trucks stay visible even with a tower in the way
        R.items.forEach((it) => { it.group.visible = false })
        R.items.forEach((it) => {
          const p = spot(it, now), mc = maplibregl.MercatorCoordinate.fromLngLat([p.lng, p.lat], 0), s = mc.meterInMercatorCoordinateUnits()
          const local = new THREE.Matrix4().makeTranslation(mc.x, mc.y, mc.z).scale(new THREE.Vector3(s, -s, s)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))
          it.group.rotation.y = ((90 - p.heading) * Math.PI) / 180; it.group.scale.setScalar(grow)
          camera.projectionMatrix = main.clone().multiply(local)
          it.group.visible = true; renderer.render(scene, camera); it.group.visible = false
        })
        renderer.resetState()
      },
    }
    map.on('load', () => {
      // Tidy the street map: no shop and cafe icons, softer buildings that fade in, and a sky at the horizon.
      map.getStyle().layers.forEach((l) => { if (l.id.startsWith('poi')) map.setLayoutProperty(l.id, 'visibility', 'none') })
      if (map.getLayer('building-3d')) {
        map.setPaintProperty('building-3d', 'fill-extrusion-color', ['interpolate', ['linear'], ['get', 'render_height'], 0, '#eef1f4', 30, '#dbe2e9', 120, '#bcc8d4'])
        map.setPaintProperty('building-3d', 'fill-extrusion-opacity', ['interpolate', ['linear'], ['zoom'], 14, 0, 15.2, 0.9])
        map.setPaintProperty('building-3d', 'fill-extrusion-vertical-gradient', true)
      }
      if (map.getLayer('background')) map.setPaintProperty('background', 'background-color', '#f3f5f7')
      if (map.getLayer('water')) map.setPaintProperty('water', 'fill-color', '#a9cdea')
      try {
        map.setSky({ 'sky-color': '#8fc1ee', 'horizon-color': '#e6f0f8', 'fog-color': '#eef3f7', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.55, 'atmosphere-blend': 0.6 })
        map.setLight({ anchor: 'viewport', position: [1.3, 210, 35], intensity: 0.35 })
      } catch { /* older browsers: plain sky */ }
      map.addLayer(layer); setReady(true)
    })
    const giveUp = setTimeout(() => { if (!map.isStyleLoaded()) setFailed(true) }, 20000)
    map.on('dragstart', () => { if (R.follow) onFollowRef.current?.(null) })

    // Every frame: slide the labels along, and keep the camera behind the truck being followed.
    const frame = () => {
      R.raf = requestAnimationFrame(frame)
      const now = performance.now(); let busy = false
      R.items.forEach((it, id) => {
        const p = spot(it, now)
        if (p.moving || it.dirty) { it.marker.setLngLat([p.lng, p.lat]); it.pulse.setLngLat([p.lng, p.lat]); busy = true; it.dirty = false }
        if (R.follow === id && R.locked && !map.isEasing()) map.jumpTo({ center: [p.lng, p.lat], bearing: turn(map.getBearing(), p.heading, 0.06) })
      })
      if (busy || (R.follow && R.locked)) map.triggerRepaint()
    }
    R.raf = requestAnimationFrame(frame)
    const ro = new ResizeObserver(() => map.resize()); ro.observe(box.current)
    return () => { clearTimeout(giveUp); cancelAnimationFrame(R.raf); ro.disconnect(); R.items.forEach((it) => { it.marker.remove(); it.pulse.remove() }); R.items.clear(); map.remove(); R.map = null }
  }, [])

  // Take in new positions.
  useEffect(() => {
    const R = ref.current
    if (!ready || !R.map) return
    const now = performance.now(), seen = new Set()
    trucks.forEach((t) => {
      seen.add(t.id)
      let it = R.items.get(t.id)
      const heading = Number.isFinite(t.heading) ? t.heading : it?.to.heading ?? 0
      const to = { lng: t.lng, lat: t.lat, heading }
      if (!it) {
        const group = buildModel(t.asset, 'travel'); group.add(shadowDisc()); R.scene.add(group); group.visible = false
        const el = document.createElement('button'); el.type = 'button'; el.className = 'lm-tag'
        el.addEventListener('click', () => onFollowRef.current?.(t.id))
        const marker = new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, -46] }).setLngLat([t.lng, t.lat]).addTo(R.map)
        const dot = document.createElement('div'); dot.className = 'lm-pulse'
        const pulse = new maplibregl.Marker({ element: dot, anchor: 'center', pitchAlignment: 'map' }).setLngLat([t.lng, t.lat]).addTo(R.map)
        it = { group, el, marker, pulse, dot, from: to, to, t0: now, dur: 0, at: t.at, dirty: true }
        R.items.set(t.id, it)
      } else if (it.at !== t.at) {
        const here = R.spot(it, now)
        // Glide to the new spot over roughly the gap between reports, so it drives rather than jumps.
        it.from = { lng: here.lng, lat: here.lat, heading: here.heading }; it.to = to; it.t0 = now
        it.dur = Math.max(800, Math.min(9000, t.at - it.at)); it.at = t.at
      }
      it.el.className = `lm-tag${t.live ? '' : ' stale'}${followId === t.id ? ' on' : ''}`
      it.dot.className = `lm-pulse${t.live ? '' : ' off'}`
      it.el.innerHTML = ''
      const b = document.createElement('b'); b.textContent = t.name
      const sm = document.createElement('small'); sm.textContent = t.sub
      it.el.append(b, sm)
    })
    R.items.forEach((it, id) => { if (!seen.has(id)) { it.marker.remove(); it.pulse.remove(); R.scene.remove(it.group); R.items.delete(id) } })
    R.map.triggerRepaint()
  }, [trucks, ready, followId])

  // Follow one truck from behind, like a sat-nav.
  useEffect(() => {
    const R = ref.current
    R.follow = followId; R.locked = false
    if (!ready || !R.map || !followId) return
    const it = R.items.get(followId)
    if (!it) return
    const p = R.spot(it, performance.now())
    R.map.flyTo({ center: [p.lng, p.lat], zoom: 17.6, pitch: 72, bearing: p.heading, duration: 1800, essential: true })
    const lock = () => { if (R.follow === followId) R.locked = true }
    R.map.once('moveend', lock)
    return () => { R.map?.off('moveend', lock) }
  }, [followId, ready])

  const overview = () => {
    const R = ref.current
    onFollow?.(null)
    const b = new maplibregl.LngLatBounds(YARD, YARD)
    trucks.forEach((t) => b.extend([t.lng, t.lat]))
    R.map?.fitBounds(b, { padding: 90, maxZoom: 14.5, pitch: 55, bearing: -14, duration: 1200 })
  }

  return (
    <div className="lm-map">
      <div ref={box} className="lm-canvas" />
      {failed && <div className="lm-over">The map couldn’t load. Check the internet connection and reload the page.</div>}
      <button type="button" className="btn sm lm-overview" onClick={overview}><Maximize2 size={14} />Show all</button>
    </div>
  )
}

/* ---------------- The screen: live positions from the crew's phones ---------------- */
export default function LiveMap() {
  const s = useStore()
  const [rows, setRows] = useState([])
  const [follow, setFollow] = useState(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    const load = () => supa.from('positions').select('*').gte('updated_at', new Date(Date.now() - SHOW_FOR).toISOString()).then(({ data }) => { if (alive && data) setRows(data) })
    load()
    const ch = supa.channel('live-map').on('postgres_changes', { event: '*', schema: 'public', table: 'positions' }, (e) => {
      setRows((list) => (e.eventType === 'DELETE' ? list.filter((r) => r.crew_id !== e.old.crew_id) : [...list.filter((r) => r.crew_id !== e.new.crew_id), e.new]))
    }).subscribe()
    const t = setInterval(() => setTick((n) => n + 1), 20000)   // keeps "2 min ago" fresh
    const back = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', back)
    return () => { alive = false; clearInterval(t); supa.removeChannel(ch); document.removeEventListener('visibilitychange', back) }
  }, [])

  const trucks = useMemo(() => rows.map((r) => {
    const at = new Date(r.updated_at).getTime(), age = Date.now() - at
    const person = s.person[r.crew_id], job = s.job[r.job_id], asset = s.asset[r.asset_id] || s.asset[job?.assetId]
    const live = age < LIVE_FOR, kmh = r.speed > 0.8 ? Math.round(r.speed * 3.6) : 0
    return { id: r.crew_id, lng: r.lng, lat: r.lat, heading: r.heading, at, age, live, kmh, asset, person, job,
      name: asset?.name || person?.name || 'Truck',
      sub: `${person ? person.name.split(' ')[0] : 'Crew'}, ${live ? (kmh ? `${kmh} km/h` : 'stopped') : `last seen ${ago(age)}`}` }
  }).filter((t) => t.age < SHOW_FOR).sort((a, b) => a.name.localeCompare(b.name)), [rows, s.person, s.job, s.asset, tick])
  const liveCount = trucks.filter((t) => t.live).length

  return (
    <div className="page lm-page">
      <PageHead title="Live map" sub={trucks.length ? `${liveCount} live now, ${trucks.length - liveCount} last seen earlier.` : 'Where the trucks are, from the crew’s phones.'} />
      <div className="lm-wrap">
        <MapView trucks={trucks} followId={follow} onFollow={setFollow} />
        <aside className="lm-side">
          <div className="lm-side-h"><Radio size={15} />Trucks</div>
          {trucks.length === 0 && (
            <p className="lm-empty">No trucks are sharing their location right now. A truck appears here when its operator taps <b>Start travel</b> on a job, and stays live while the Craneworx app is open on their phone.</p>
          )}
          {trucks.map((t) => (
            <div key={t.id} className={`lm-row${follow === t.id ? ' on' : ''}`}>
              <div className="lm-row-main">
                <div className="lm-row-name">{t.name}</div>
                <div className="small muted">{t.person?.name || 'Crew member'}{t.job ? <>, <a href={`#job-${t.job.id}`}>{t.job.id}</a> {t.job.title}</> : ''}</div>
                <div className="small">{t.live ? <Badge tone="green" dot>{t.kmh ? `Moving, ${t.kmh} km/h` : 'Live, stopped'}</Badge> : <Badge dot>Last seen {ago(t.age)}</Badge>}</div>
              </div>
              <button type="button" className={`btn sm${follow === t.id ? ' primary' : ''}`} onClick={() => setFollow(follow === t.id ? null : t.id)}>
                {follow === t.id ? <><MapPin size={14} />Following</> : <><Navigation size={14} />Follow</>}
              </button>
            </div>
          ))}
          <p className="lm-foot small muted">Positions come from the crew’s phones between Start travel and the signed docket. A phone only reports while the app is on screen, so a locked phone shows as “last seen”.</p>
        </aside>
      </div>
    </div>
  )
}
