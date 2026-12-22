import { useEffect, useRef } from 'react'

// Guards a half-filled form. A screen calls useUnsaved(ask) and marks itself touched as fields change.
// While it's touched, moving to another page calls ask({ leave, stay }) first, and closing the tab
// brings up the browser's own warning.
const state = { dirty: false, ask: null }
export const hasUnsaved = () => state.dirty

// Called by the router. Returns true when the move has been held for an answer.
export function holdMove(answers) {
  if (!state.dirty || !state.ask) return false
  state.ask(answers)
  return true
}

export function useUnsaved(ask) {
  const latest = useRef(ask)
  latest.current = ask
  useEffect(() => {
    const mine = (a) => latest.current(a)
    const warn = (e) => { if (state.dirty) { e.preventDefault(); e.returnValue = '' } }
    state.ask = mine
    addEventListener('beforeunload', warn)
    return () => { removeEventListener('beforeunload', warn); if (state.ask === mine) { state.ask = null; state.dirty = false } }
  }, [])
  return { touch: () => { state.dirty = true }, clear: () => { state.dirty = false }, isDirty: hasUnsaved }
}
