import { Children, cloneElement, isValidElement, useEffect, useRef, useState } from 'react'
import { X, CheckCircle2, AlertTriangle, ShieldAlert, Info } from 'lucide-react'
import { expiryState, statusMeta, initials } from './logic.js'
import { supa } from './supa.js'

export function PageHead({ title, sub, children, crumb, eyebrow, badge }) {
  return (
    <div className="page-head">
      <div className="ph-main">
        <nav className={`bc${crumb ? ' has-up' : ''}`} aria-label="Breadcrumb">
          <a href="#today">Home</a>
          {crumb && <><span aria-hidden="true">/</span><a className="bc-up" href={crumb.href}>{crumb.label}</a></>}
          <span aria-hidden="true">/</span><b>{eyebrow || title}</b>
        </nav>
        <div className="ph-title">{eyebrow && <span className="ph-id">{eyebrow}</span>}<h1>{title}</h1>{badge}</div>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div className="row ph-actions">{children}</div>}
    </div>
  )
}

// Saved views as a tab strip with counts.
export function Views({ value, options, onChange, label }) {
  return (
    <div className="views" role="tablist" aria-label={label}>
      {options.map(([v, l, n]) => (
        <button key={v} role="tab" aria-selected={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {l}{n != null && <span className="views-n">{n}</span>}
        </button>
      ))}
    </div>
  )
}

// Sortable column header. sort = { key, dir }
export function SortTh({ k, sort, setSort, children, className = '' }) {
  const on = sort.key === k
  const next = () => setSort({ key: k, dir: on && sort.dir === 'asc' ? 'desc' : 'asc' })
  return (
    <th className={`${className} sort${on ? ' on' : ''}`} aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={next}>{children}<span className="sort-ic" aria-hidden="true">{on ? (sort.dir === 'asc' ? '▲' : '▼') : '▲▼'}</span></button>
    </th>
  )
}

export function sortRows(rows, sort, get) {
  const f = get[sort.key]
  if (!f) return rows
  const m = sort.dir === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    const x = f(a), y = f(b)
    if (typeof x === 'number' && typeof y === 'number') return (x - y) * m
    return String(x ?? '').localeCompare(String(y ?? ''), 'en', { numeric: true }) * m
  })
}

export function Pager({ page, size, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / size))
  const from = total ? page * size + 1 : 0, to = Math.min(total, (page + 1) * size)
  return (
    <div className="pager">
      <span className="num">{from}–{to} of {total}</span>
      <div className="row nowrap">
        <button className="btn sm" disabled={page === 0} onClick={() => onPage(page - 1)} aria-label="Previous page">‹</button>
        <span className="small muted num">Page {page + 1} of {pages}</span>
        <button className="btn sm" disabled={page >= pages - 1} onClick={() => onPage(page + 1)} aria-label="Next page">›</button>
      </div>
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
  return <span className={`badge ${tone}`}>{dot && <i className="dot" />}{children}</span>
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
  return <div className={`alert ${tone}`}><Icon size={17} /><div>{children}</div></div>
}

export function Modal({ title, onClose, children, foot, wide }) {
  const box = useRef(null)
  // Move into the window when it opens, keep Tab inside it, and go back to where they were on close.
  useEffect(() => {
    const from = document.activeElement, el = box.current
    if (el && !el.contains(from)) el.focus()
    return () => { if (from?.isConnected) from.focus?.() }
  }, [])
  const trap = (e) => {
    if (e.key !== 'Tab') return
    const f = [...box.current.querySelectorAll('a[href], button, input, select, textarea, [tabindex="0"]')].filter((x) => !x.disabled && x.offsetParent !== null)
    if (!f.length) return
    const first = f[0], last = f[f.length - 1], at = document.activeElement
    if (e.shiftKey && (at === first || at === box.current)) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus() }
  }
  useEffect(() => {
    const f = (e) => e.key === 'Escape' && onClose()
    addEventListener('keydown', f)
    document.body.style.overflow = 'hidden'
    return () => { removeEventListener('keydown', f); document.body.style.overflow = '' }
  }, [onClose])
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={box} tabIndex={-1} onKeyDown={trap} style={{ outline: 'none' }}>
        <div className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <div className="modal-body">{children}</div>
        {foot && <div className="modal-foot">{foot}</div>}
      </div>
    </div>
  )
}

export function Field({ label, children }) {
  // Name the input after its label, so screen readers and voice control can find it.
  const named = typeof label !== 'string' ? children : Children.map(children, (c) => (isValidElement(c) && ['input', 'select', 'textarea'].includes(c.type) && !c.props['aria-label'] ? cloneElement(c, { 'aria-label': label }) : c))
  return <div className="field"><span className="lab">{label}</span>{named}</div>
}

export function Seg({ value, options, onChange, label }) {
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

// Site photos stored against a job. Shows thumbnails that open full size.
export function Photos({ paths, className = 'photo-grid' }) {
  const [urls, setUrls] = useState([])
  const key = (paths || []).join('|')
  useEffect(() => {
    let live = true
    if (!key) { setUrls([]); return }
    supa.storage.from('job-photos').createSignedUrls(key.split('|'), 3600).then(({ data }) => { if (live) setUrls((data || []).filter((d) => d.signedUrl).map((d) => d.signedUrl)) })
    return () => { live = false }
  }, [key])
  if (!urls.length) return null
  return <div className={className}>{urls.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="Site photo" loading="lazy" /></a>)}</div>
}
