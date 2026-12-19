import { useEffect, useRef, useState } from 'react'
import { supa } from './supa.js'

const metres = (a, b) => {
  const R = 6371000, rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}
const bearing = (a, b) => {
  const rad = Math.PI / 180, y = Math.sin((b.lng - a.lng) * rad) * Math.cos(b.lat * rad)
  const x = Math.cos(a.lat * rad) * Math.sin(b.lat * rad) - Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos((b.lng - a.lng) * rad)
  return (Math.atan2(y, x) / rad + 360) % 360
}

// Shares the phone's location with the office while a crew member is on a job.
// A web app can only do this while it is open on the screen, so the screen is kept awake.
// Returns 'off', 'on', 'denied' (location permission refused) or 'unavailable'.
export function useTracking({ enabled, crewId, assetId, jobId }) {
  const [state, setState] = useState('off')
  const last = useRef(null)
  useEffect(() => {
    if (!enabled || !crewId) { setState('off'); return }
    if (!('geolocation' in navigator)) { setState('unavailable'); return }
    let lock = null, stopped = false
    const keepAwake = async () => { try { lock = await navigator.wakeLock?.request('screen') } catch { /* not supported or not allowed */ } }
    const onVisible = () => { if (document.visibilityState === 'visible') keepAwake() }
    keepAwake(); document.addEventListener('visibilitychange', onVisible)

    const send = (pos) => {
      if (stopped) return
      const c = pos.coords, now = Date.now(), here = { lat: c.latitude, lng: c.longitude }
      const prev = last.current
      if (prev) {
        const moved = metres(prev, here), waited = now - prev.at
        if (waited < 4000 || (moved < 12 && waited < 30000)) return
      }
      // Phones only report a heading while moving; otherwise work it out from the last point.
      let heading = Number.isFinite(c.heading) && c.speed > 0.5 ? c.heading : null
      if (heading === null && prev && metres(prev, here) > 12) heading = bearing(prev, here)
      if (heading === null) heading = prev?.heading ?? null
      last.current = { ...here, at: now, heading }
      setState('on')
      supa.from('positions').upsert({ crew_id: crewId, asset_id: assetId || null, job_id: jobId || null, lat: here.lat, lng: here.lng,
        heading, speed: Number.isFinite(c.speed) ? c.speed : null, accuracy: c.accuracy ?? null, updated_at: new Date(now).toISOString() }).then(() => {})
    }
    const fail = (e) => setState(e.code === 1 ? 'denied' : 'unavailable')
    const id = navigator.geolocation.watchPosition(send, fail, { enableHighAccuracy: true, maximumAge: 3000, timeout: 30000 })
    return () => { stopped = true; navigator.geolocation.clearWatch(id); document.removeEventListener('visibilitychange', onVisible); lock?.release?.().catch(() => {}) }
  }, [enabled, crewId, assetId, jobId])
  return state
}
