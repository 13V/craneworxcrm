import { useEffect, useRef } from 'react'

// Guards a half-filled form. A screen calls useUnsaved(ask) and marks itself touched as fields change.
// While it's touched, moving to another page calls ask({ leave, stay }) first, and closing the tab
// brings up the browser's own warning.
// A pop-up form can open over a half-filled page, so each form keeps its own entry; the newest is asked first.
const forms = []
export const hasUnsaved = () => forms.some((f) => f.dirty)

// Called by the router. Returns true when the move has been held for an answer.
export function holdMove(answers) {
  const form = forms.findLast((f) => f.dirty)
  if (!form) return false
  form.ask(answers)
  return true
}

export function useUnsaved(ask) {
  const mine = useRef(null)
  if (!mine.current) mine.current = { dirty: false }
  mine.current.ask = ask
  useEffect(() => {
    const form = mine.current
    const warn = (e) => { if (form.dirty) { e.preventDefault(); e.returnValue = '' } }
    forms.push(form)
    addEventListener('beforeunload', warn)
    return () => { removeEventListener('beforeunload', warn); forms.splice(forms.indexOf(form), 1); form.dirty = false }
  }, [])
  return { touch: () => { mine.current.dirty = true }, clear: () => { mine.current.dirty = false }, isDirty: () => mine.current.dirty }
}
