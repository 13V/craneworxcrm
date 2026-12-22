import { useState } from 'react'
import { useStore } from './store.jsx'
import { useUnsaved } from './unsaved.js'
import { day } from './data.js'
import { checkAllocation, priceEstimate, money, ticketOf, expiryState, newCustomerDoc, suburbOf } from './logic.js'
import { Modal, Field, Alert } from './ui.jsx'

const LEVELS = [['Level 1', 'Level 1, routine'], ['Level 2', 'Level 2, standard'], ['Level 3', 'Level 3, complex or critical']]

// Book a job straight in, without a quote: for regulars who ring up.
// Same hard blocks as Allocate (expired licence, crane in workshop, clash) stop it being booked.
export default function NewJob({ onClose, onBooked, customerId = '' }) {
  const s = useStore()
  const siteFor = (c) => ({ contact: c?.contacts[0]?.name || '', address: c?.sites[0]?.address || '' })
  const [f, setF] = useState(() => ({ customerId, newName: '', newPhone: '', newEmail: '', ...siteFor(s.customer[customerId]), title: '', po: '',
    date: day(1), start: '07:00', estHours: 4, travel: 1, assetId: '', operatorId: '', dogmanId: '', loadDesc: '', weight: '', radius: '', liftPlan: 'Level 1', siteNotes: '' }))
  const [busy, setBusy] = useState(false)
  const DISCARD = 'Discard this job? What you’ve filled in will be lost.'
  const unsaved = useUnsaved(({ leave, stay }) => (window.confirm(DISCARD) ? leave() : stay()))
  const close = () => { if (!busy && (!unsaved.isDirty() || window.confirm(DISCARD))) onClose() }

  const set = (k) => (e) => {
    const v = e.target.value
    unsaved.touch()
    setF((x) => {
      const n = { ...x, [k]: v }
      if (k === 'customerId') {
        const typed = x.address && !s.customer[x.customerId]?.sites.some((st) => st.address === x.address)
        const next = siteFor(s.customer[v])
        n.contact = next.contact
        if (!typed) n.address = next.address
      }
      if (k === 'operatorId' && v && v === x.dogmanId) n.dogmanId = ''
      return n
    })
  }

  const cust = s.customer[f.customerId], isNew = f.customerId === 'new'
  const asset = s.asset[f.assetId], operator = s.person[f.operatorId], dogman = s.person[f.dogmanId]
  const siteNote = cust?.sites.find((st) => st.address === f.address)?.notes
  const job = {
    customerId: f.customerId, contact: f.contact, title: f.title.trim(), address: f.address.trim(), suburb: suburbOf(f.address),
    date: f.date, start: f.start, estHours: Math.max(1, Number(f.estHours) || 0), travel: Number(f.travel) || 0,
    assetId: f.assetId || null, operatorId: f.operatorId || null, dogmanId: f.dogmanId || null, status: 'booked', po: f.po.trim(),
    load: { desc: f.loadDesc.trim(), weight: Number(f.weight) || 0, radius: Number(f.radius) || 0 }, liftPlan: f.liftPlan, swms: false, permits: [], siteNotes: f.siteNotes.trim(),
  }
  const check = f.date && f.start ? checkAllocation({ job, asset, operator, dogman, jobs: s.jobs }) : { ok: true, blocks: [], warnings: [] }
  const price = asset && f.date && f.start ? priceEstimate({ asset, estHours: job.estHours, travel: job.travel, dogman: !!dogman, date: f.date, start: f.start }) : null
  const missing = [!(isNew ? f.newName.trim() : cust) && 'a customer', !job.title && 'a job title', !job.address && 'a site address', !(f.date && f.start) && 'a date and time'].filter(Boolean)
  const why = missing.length ? `Still needs ${missing.join(', ').replace(/, ([^,]*)$/, ' and $1')}` : !check.ok ? `Can’t book: ${check.blocks[0]}` : ''
  const opLabel = (p) => {
    const bad = asset?.needs.find((t) => { const tk = ticketOf(p, t); return !tk || expiryState(tk.exp).state === 'expired' })
    return bad ? `${p.name} (no current ${bad})` : p.name
  }

  const book = async () => {
    if (busy || why) return
    setBusy(true)
    try {
      let id = f.customerId
      if (isNew) {
        id = await s.addCustomer(newCustomerDoc(f, 'Added when booking a job.'))
        if (!id) return
        setF((x) => ({ ...x, customerId: id }))
      }
      const jobId = await s.addJob({ ...job, customerId: id })
      if (!jobId) return
      unsaved.clear()
      s.notify(`${jobId} booked${asset && operator ? '' : ', still to allocate a crane and crew'}`)
      onClose(); onBooked?.(jobId, job.date)
    } finally { setBusy(false) }
  }

  return (
    <Modal title="New job" wide onClose={close}
      foot={<>{why && <p className="alloc-why" style={missing.length ? { color: "var(--muted)", fontWeight: 500 } : undefined}>{why}</p>}<button className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={!!why || busy} onClick={book}>{busy ? 'Booking…' : 'Book job'}</button></>}>
      <div className="grid g2">
        <Field label="Customer">
          <select className="input" value={f.customerId} onChange={set('customerId')}>
            <option value="">Choose a customer</option>
            <option value="new">New customer</option>
            {[...s.customers].sort((a, b) => a.name.localeCompare(b.name)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Contact on the day">
          {cust?.contacts.length ? (
            <select className="input" value={f.contact} onChange={set('contact')}>{cust.contacts.map((c) => <option key={c.name} value={c.name}>{c.name}, {c.role}</option>)}</select>
          ) : <input className="input" value={f.contact} onChange={set('contact')} />}
        </Field>
      </div>
      {isNew && <div className="grid g3">
        <Field label="Customer or company name"><input className="input" value={f.newName} onChange={set('newName')} /></Field>
        <Field label="Phone"><input className="input" type="tel" value={f.newPhone} onChange={set('newPhone')} placeholder="04xx xxx xxx" /></Field>
        <Field label="Email"><input className="input" type="email" value={f.newEmail} onChange={set('newEmail')} /></Field>
      </div>}
      <div className="grid g2">
        <Field label="Job title"><input className="input" value={f.title} onChange={set('title')} placeholder="e.g. 2 AC units onto a roof" /></Field>
        <Field label="Site address">
          <input className="input" list="nj-sites" value={f.address} onChange={set('address')} placeholder="Street, suburb" />
          <datalist id="nj-sites">{(cust?.sites || []).map((st) => <option key={st.address} value={st.address} />)}</datalist>
        </Field>
      </div>
      {siteNote && <Alert tone="amber"><b>Site memory:</b> {siteNote}</Alert>}
      <div className="grid g2">
        <Field label="Date"><input className="input" type="date" value={f.date} onChange={set('date')} /></Field>
        <Field label="Start"><input className="input" type="time" value={f.start} onChange={set('start')} /></Field>
        <Field label="Hours on site"><input className="input" type="number" min="1" step="0.5" inputMode="decimal" value={f.estHours} onChange={set('estHours')} /></Field>
        <Field label="Travel hours (yard to yard)"><input className="input" type="number" min="0" step="0.25" inputMode="decimal" value={f.travel} onChange={set('travel')} /></Field>
      </div>
      <div className="grid g3">
        <Field label="Crane or truck">
          <select className="input" value={f.assetId} onChange={set('assetId')}>
            <option value="">Allocate later</option>
            {s.assets.map((a) => <option key={a.id} value={a.id}>{a.name}{a.status === 'workshop' ? ', in workshop' : ''}</option>)}
          </select>
        </Field>
        <Field label="Operator">
          <select className="input" value={f.operatorId} onChange={set('operatorId')}>
            <option value="">Allocate later</option>
            {s.crew.filter((p) => !/Dogman/.test(p.role)).map((p) => <option key={p.id} value={p.id}>{opLabel(p)}</option>)}
          </select>
        </Field>
        <Field label="Dogman / rigger">
          <select className="input" value={f.dogmanId} onChange={set('dogmanId')}>
            <option value="">None</option>
            {s.crew.filter((p) => p.id !== f.operatorId && ticketOf(p, 'DG')).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
      </div>
      {check.blocks.map((b) => <Alert key={b} tone="red"><b>Can’t book:</b> {b}</Alert>)}
      {check.warnings.filter((w) => !/^SWMS/.test(w)).map((w) => <Alert key={w} tone="amber">{w}</Alert>)}
      {price && <div className="small"><b className="num">{money(price.subtotal)}</b> <span className="muted">ex GST estimated from your rate card{price.loading.pct ? `, ${price.loading.label}` : ''}. The invoice uses the hours on the signed docket.</span></div>}
      <details>
        <summary>Load, PO number and site notes (optional)</summary>
        <div className="stack" style={{ marginTop: 12 }}>
          <div className="grid g2">
            <Field label="Load description"><input className="input" value={f.loadDesc} onChange={set('loadDesc')} /></Field>
            <Field label="PO number"><input className="input" value={f.po} onChange={set('po')} /></Field>
          </div>
          <div className="grid g3">
            <Field label="Weight (kg)"><input className="input" type="number" min="0" step="10" inputMode="numeric" value={f.weight} onChange={set('weight')} /></Field>
            <Field label="Radius (m)"><input className="input" type="number" min="0" step="0.5" inputMode="decimal" value={f.radius} onChange={set('radius')} /></Field>
            <Field label="Lift plan"><select className="input" value={f.liftPlan} onChange={set('liftPlan')}>{LEVELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          </div>
          <Field label="Site notes for the crew"><textarea className="input" value={f.siteNotes} onChange={set('siteNotes')} /></Field>
        </div>
      </details>
    </Modal>
  )
}
