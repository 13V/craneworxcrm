import { useRef, useState } from 'react'

// Pen strokes are kept as a line drawing in a 600 x 220 box, so a signature stays sharp at any size.
const W = 600, H = 220

// Sign with a finger or mouse, or type a name instead. onChange gets { d } or { text }, or null when empty.
export function SignatureInput({ name, onChange }) {
  const [typed, setTyped] = useState(false)
  const [d, setD] = useState('')
  const on = useRef(false), path = useRef(''), last = useRef(null)
  const at = (e) => { const r = e.currentTarget.getBoundingClientRect(); return [Math.round(((e.clientX - r.left) / r.width) * W), Math.round(((e.clientY - r.top) / r.height) * H)].map((v, i) => Math.max(0, Math.min(i ? H : W, v))) }
  const down = (e) => { e.currentTarget.setPointerCapture(e.pointerId); on.current = true; last.current = at(e); path.current += `M${last.current.join(' ')}` }
  const move = (e) => {
    if (!on.current) return
    const p = at(e), l = last.current
    if (Math.abs(p[0] - l[0]) + Math.abs(p[1] - l[1]) < 3 || path.current.length > 58000) return
    last.current = p; path.current += `L${p.join(' ')}`; setD(path.current)
  }
  const up = () => { if (!on.current) return; on.current = false; if (path.current.split('L').length > 5) onChange({ d: path.current }) }
  const reset = (t) => { path.current = ''; setD(''); setTyped(t); onChange(t ? { typed: true } : null) }
  return (
    <div className="sig-in">
      {typed ? <div className="sig-box sig-typed">{name || 'Your name'}</div> : (
        <svg className="sig-box" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Signature box. Draw with a finger or mouse, or use the button below to type your name instead." onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <line x1="30" x2="570" y1="172" y2="172" stroke="#c5cdd5" strokeWidth="2" />
          <path d={d || 'M0 0'} fill="none" stroke="#14305c" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      <div className="sig-acts">
        <button type="button" onClick={() => reset(!typed)}>{typed ? 'Draw it instead' : 'Type it instead'}</button>
        {!typed && d && <button type="button" onClick={() => reset(false)}>Clear</button>}
      </div>
    </div>
  )
}

export function SignatureMark({ sig, by }) {
  if (!sig) return null
  if (sig.text) return <div className="sig-typed">{sig.text}</div>
  return <svg className="sig-mark" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Signature of ${by}`}><path d={sig.d} fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></svg>
}
