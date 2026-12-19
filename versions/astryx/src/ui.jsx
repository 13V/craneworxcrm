import { useEffect, useRef, useState } from 'react'
import { X, CheckCircle2, AlertTriangle, ShieldAlert, Info } from 'lucide-react'
import { expiryState, statusMeta, initials } from './logic.js'
import { Badge as ABadge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { StatusDot } from '@astryxdesign/core/StatusDot'

const BADGE = { hi: 'yellow', green: 'success', red: 'error', amber: 'warning', blue: 'info', ink: 'neutral', grey: 'neutral', orange: 'orange', '': 'neutral' }
const DOT = { hi: 'warning', green: 'success', red: 'error', amber: 'warning', blue: 'neutral', ink: 'neutral', grey: 'neutral', orange: 'accent', '': 'neutral' }

export function PageHead({ title, sub, children, crumb }) {
  return (
    <div className="page-head">
      <div>
        {crumb && <a className="crumb" href={crumb.href}>← {crumb.label}</a>}
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div className="row">{children}</div>}
    </div>
  )
}

export function Card({ title, action, children, pad, className = '', ...rest }) {
  return (
    <section className={`card ${className}`} {...rest}>
      {title && <div className="card-head"><h2>{title}</h2>{action}</div>}
      {pad ? <div className="card-body">{children}</div> : children}
    </section>
  )
}

export function Stat({ k, v, d, hot }) {
  return <div className={`card stat${hot ? ' hot' : ''}`}><span className="k">{k}</span><span className="v num">{v}</span>{d && <span className="d">{d}</span>}</div>
}

export function Badge({ tone = '', children, dot }) {
  const t = String(tone).split(' ')[0]
  return <ABadge className={`ax-badge t-${t || 'none'}`} variant={BADGE[t] || 'neutral'} label={children}
    icon={dot ? <StatusDot variant={DOT[t] || 'neutral'} label={typeof children === 'string' ? children : 'status'} isPulsing={t === 'hi'} /> : undefined} />
}

export function StatusBadge({ status }) {
  const m = statusMeta[status] || { label: status, tone: '' }
  return <Badge tone={m.tone} dot>{m.label}</Badge>
}

export function ExpiryBadge({ date, soon = 30, prefix = '' }) {
  const e = expiryState(date, soon)
  const tone = { expired: 'red', soon: 'amber', ok: 'green', none: '' }[e.state]
  return <Badge tone={tone}>{prefix}{e.label}</Badge>
}

export function Avatar({ name, o, lg }) {
  return <span className={`avatar${o ? ' o' : ''}${lg ? ' lg' : ''}`} title={name}>{initials(name)}</span>
}

export function Alert({ tone = 'blue', children }) {
  const Icon = { red: ShieldAlert, amber: AlertTriangle, green: CheckCircle2, blue: Info }[tone]
  const status = { red: 'error', amber: 'warning', green: 'success', blue: 'info' }[tone] || 'info'
  return <Banner className="ax-banner" status={status} title={children} />
}

export function Modal({ title, onClose, children, foot, wide }) {
  useEffect(() => {
    const f = (e) => e.key === 'Escape' && onClose()
    addEventListener('keydown', f)
    document.body.style.overflow = 'hidden'
    return () => { removeEventListener('keydown', f); document.body.style.overflow = '' }
  }, [onClose])
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <div className="modal-body">{children}</div>
        {foot && <div className="modal-foot">{foot}</div>}
      </div>
    </div>
  )
}

export function Field({ label, children }) {
  return <div className="field"><span className="lab">{label}</span>{children}</div>
}

export function Seg({ value, options, onChange, label }) {
  const opts = options.map((o) => (Array.isArray(o) ? o : [o, o]))
  if (opts.every(([, l]) => typeof l === 'string' || typeof l === 'number')) {
    return (
      <SegmentedControl className="ax-seg" value={String(value)} onChange={(v) => { const hit = opts.find(([k]) => String(k) === v); onChange(hit ? hit[0] : v) }} label={label || 'View'}>
        {opts.map(([v, l]) => <SegmentedControlItem key={v} value={String(v)} label={String(l)} />)}
      </SegmentedControl>
    )
  }
  return (
    <div className="seg" role="tablist" aria-label={label}>
      {options.map((o) => {
        const [v, l] = Array.isArray(o) ? o : [o, o]
        return <button key={v} role="tab" aria-selected={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>
      })}
    </div>
  )
}

export function Empty({ children }) { return <div className="empty">{children}</div> }

// Finger or mouse signature pad. onChange gets a PNG data URL, or null when cleared.
export function SignaturePad({ onChange }) {
  const ref = useRef(null)
  const drawing = useRef(false)
  const [has, setHas] = useState(false)
  useEffect(() => {
    const c = ref.current
    const size = () => {
      const r = c.getBoundingClientRect(); const dpr = devicePixelRatio || 1
      c.width = r.width * dpr; c.height = r.height * dpr
      const x = c.getContext('2d'); x.scale(dpr, dpr); x.lineWidth = 2.4; x.lineCap = 'round'; x.lineJoin = 'round'
      x.strokeStyle = getComputedStyle(c).color
    }
    size()
    const ro = new ResizeObserver(size); ro.observe(c)
    return () => ro.disconnect()
  }, [])
  const pos = (e) => { const r = ref.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
  const down = (e) => { drawing.current = true; ref.current.setPointerCapture(e.pointerId); const x = ref.current.getContext('2d'); x.beginPath(); x.moveTo(...pos(e)) }
  const move = (e) => { if (!drawing.current) return; const x = ref.current.getContext('2d'); x.lineTo(...pos(e)); x.stroke(); if (!has) setHas(true) }
  const up = () => { if (!drawing.current) return; drawing.current = false; if (has || true) onChange?.(ref.current.toDataURL('image/png')) }
  const clear = () => { const c = ref.current; c.getContext('2d').clearRect(0, 0, c.width, c.height); setHas(false); onChange?.(null) }
  return (
    <div className="stack" style={{ gap: 6 }}>
      <canvas ref={ref} className="sig" style={{ color: 'var(--ink)' }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} aria-label="Signature pad" />
      <div className="spread small muted"><span>{has ? 'Signed' : 'Sign here with a finger'}</span><button className="btn sm ghost" onClick={clear} type="button">Clear</button></div>
    </div>
  )
}

export function Toast() { return null }
