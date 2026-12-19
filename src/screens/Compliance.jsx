import { useMemo, useState } from 'react'
import { ShieldCheck, HardHat, Truck, CalendarCheck, FileWarning, ChevronRight, CheckCircle2 } from 'lucide-react'
import { useStore } from '../store.jsx'
import { TODAY, ymd, ticketTypes } from '../data.js'
import { parseDay, fmtDay, daysUntil, expiryState } from '../logic.js'
import { PageHead, Card, Stat, Badge, ExpiryBadge, Alert, Modal, Field } from '../ui.jsx'
import './Compliance.css'

const addDays = (s, n) => { const d = parseDay(s); d.setDate(d.getDate() + n); return ymd(d) }
const plusYear = (s) => { const d = parseDay(s); d.setFullYear(d.getFullYear() + 1); return ymd(d) }
const fmtFull = (s) => fmtDay(s, { day: 'numeric', month: 'short', year: 'numeric' })

function ticketLabel(t) {
  const tt = ticketTypes[t]
  if (tt.hrw) return `${tt.short} licence`
  if (t === 'HR' || t === 'HC') return `${tt.short} driver licence`
  if (t === 'FA') return 'First aid certificate'
  if (t === 'TC') return 'Traffic controller ticket'
  return tt.short
}

const ASSET_ITEMS = [
  { field: 'annualDue', label: 'annual inspection', type: 'Annual inspection', action: 'Record inspection', ref: (a) => a.plantReg },
  { field: 'craneSafe', label: 'CraneSafe', type: 'CraneSafe assessment', action: 'Record inspection', ref: () => '' },
  { field: 'regoExpiry', label: 'registration', type: 'Registration', action: 'Record renewal', ref: (a) => a.rego },
  { field: 'plantRegExpiry', label: 'plant registration', type: 'Plant registration', action: 'Record renewal', ref: (a) => a.plantReg },
]

const CHECKS = [
  ['Licence class per crane', 'Each machine lists the licence classes its operator must hold, such as CN for a Franna or C6 for a 60 tonne slewing crane.'],
  ['Licence expiry', 'An expired high risk work licence blocks the booking. Under 30 days shows a warning.'],
  ['Annual inspection', 'A crane past its annual inspection cannot be booked.'],
  ['Registration', 'Expired rego blocks the crane or truck from going out.'],
  ['Workshop status', 'Anything marked in the workshop is off the board until it is released.'],
  ['Clashes', 'The same crane, operator or dogman can’t be on two jobs at once, travel included.'],
  ['CraneSafe and service', 'CraneSafe due within 14 days and a service due within 20 hours show as warnings.'],
  ['NHVR metro travel curfew', 'Warns when a Franna would travel in metro Adelaide 7–9am or 4–6pm on a weekday.'],
  ['Pending permits', 'Council, City Works or airport permits still pending are flagged on the job.'],
  ['SWMS', 'Warns when no safe work method statement is attached.'],
]

export default function Compliance() {
  const s = useStore()
  const [filter, setFilter] = useState('action')
  const [book, setBook] = useState(null)
  const [form, setForm] = useState({ date: TODAY, next: '', note: '' })

  const items = useMemo(() => {
    const r = []
    s.crew.forEach((p) => p.tickets.forEach((t) => {
      if (!t.exp || ticketTypes[t.t]?.noExpiry) return
      r.push({ key: `${p.id}-${t.t}`, kind: 'crew', name: `${p.name} – ${ticketLabel(t.t)}`, sub: p.role, href: `#person-${p.id}`,
        type: ticketTypes[t.t].hrw ? 'High risk work licence' : 'Ticket', ref: t.no, due: t.exp, days: daysUntil(t.exp), action: 'Book renewal', person: p, ticket: t })
    }))
    s.assets.forEach((a) => ASSET_ITEMS.forEach((it) => {
      const due = a[it.field]
      if (!due) return
      r.push({ key: `${a.id}-${it.field}`, kind: 'asset', name: `${a.name} – ${it.label}`, sub: a.status === 'workshop' ? 'In the workshop' : `${a.type}, ${a.code}`, href: `#asset-${a.id}`,
        type: it.type, ref: it.ref(a), due, days: daysUntil(due), action: it.action, asset: a, field: it.field })
    }))
    return r.sort((a, b) => a.days - b.days)
  }, [s.crew, s.assets])

  const shown = items.filter((i) => filter === 'all' || (filter === 'action' ? i.days <= 30 : filter === 'crew' ? i.kind === 'crew' : i.kind === 'asset'))
  const expired = items.filter((i) => i.days < 0).length
  const due30 = items.filter((i) => i.days >= 0 && i.days <= 30).length
  const due90 = items.filter((i) => i.days > 30 && i.days <= 90).length
  const currentPct = items.length ? Math.round(((items.length - expired) / items.length) * 100) : 100

  const upcoming = s.jobs.filter((j) => j.date >= TODAY && ['booked', 'confirmed', 'onsite'].includes(j.status)).sort((a, b) => (a.date + a.start < b.date + b.start ? -1 : 1))
  const noSwms = upcoming.filter((j) => !j.swms)
  const pending = upcoming.filter((j) => (j.permits || []).some((p) => /pending/i.test(p)))

  const openBook = (it) => { setForm(it.kind === 'asset' ? { date: TODAY, next: plusYear(TODAY), note: '' } : { date: addDays(TODAY, 3), note: '' }); setBook(it) }
  const newDue = form.next
  const save = () => {
    if (book.kind === 'asset') {
      const patch = { [book.field]: newDue }
      if (book.field === 'annualDue') patch.annual = form.date
      s.updateAsset(book.asset.id, patch, `${book.name} done ${fmtFull(form.date)}${form.note ? ` (${form.note})` : ''}. Next due ${fmtFull(newDue)}`)
      s.notify(`${book.asset.name}: ${book.type.toLowerCase()} recorded. Next due ${fmtFull(newDue)}`)
    } else {
      // Remember the renewal booking on the ticket. The licence stays flagged until the new card is entered.
      const p = s.person[book.person.id]
      s.updatePerson(p.id, { tickets: p.tickets.map((x) => (x.t === book.ticket.t ? { ...x, renewal: form.date } : x)) },
        `Renewal booked: ${book.name}, ${fmtFull(form.date)}${form.note ? ` (${form.note})` : ''}`)
      s.notify(`Renewal booked for ${book.person.name}`)
    }
    setBook(null)
  }

  const chips = [['action', `Needs action (${expired + due30})`], ['crew', 'Licences'], ['asset', 'Cranes'], ['all', `All (${items.length})`]]

  return (
    <div className="stack comp" style={{ gap: 18 }}>
      <PageHead title="Compliance" sub="Licences, tickets, inspections and registrations. Checked each time a job is booked or moved." />

      <div className="grid g4">
        <Stat k="Expired" v={expired} d={expired ? 'Blocked from bookings' : 'Nothing expired'} hot={expired > 0} />
        <Stat k="Due in 30 days" v={due30} d="Book these now" />
        <Stat k="Due in 90 days" v={due90} d="31 to 90 days out" />
        <div className="card stat">
          <span className="k">All current</span>
          <span className="v num">{currentPct}%</span>
          <div className="bar" aria-hidden="true"><i style={{ width: `${currentPct}%`, background: currentPct === 100 ? 'var(--green)' : undefined }} /></div>
          <span className="d">{items.length - expired} of {items.length} items in date</span>
        </div>
      </div>

      <div className="grid g-main">
        <Card title="Compliance register" action={<span className="small muted">Sorted by days left</span>}>
          <div className="card-body comp-filters">
            <div className="chips" role="tablist" aria-label="Filter register">
              {chips.map(([v, l]) => <button key={v} role="tab" aria-selected={filter === v} className={`chip${filter === v ? ' on' : ''}`} onClick={() => setFilter(v)}>{l}</button>)}
            </div>
          </div>
          <div className="scroll">
            <table className="tbl-stack comp-table">
              <thead><tr><th>Item</th><th className="comp-type">Type</th><th className="comp-ref-h">Reference</th><th>Due</th><th>Status</th><th className="r"><span className="sr">Action</span></th></tr></thead>
              <tbody>
                {shown.map((it) => {
                  const e = expiryState(it.due)
                  const rec = it.ticket?.renewal
                  return (
                    <tr key={it.key} className={`comp-${e.state}`}>
                      <td className="comp-item">
                        <span className="comp-ico" aria-hidden="true">{it.kind === 'crew' ? <HardHat size={15} /> : <Truck size={15} />}</span>
                        <div><a href={it.href} className="comp-name">{it.name}</a><div className="small muted">{it.sub}</div></div>
                      </td>
                      <td className="sub hide-s comp-type">{it.type}</td>
                      <td className="sub comp-ref num">{it.ref}</td>
                      <td className="sub num">{fmtFull(it.due)}<span className="only-phone">, {it.type}</span></td>
                      <td className="comp-badge"><ExpiryBadge date={it.due} />{rec && <Badge tone="blue">Renewal booked {fmtDay(rec)}</Badge>}</td>
                      <td className="r">
                        <button className={`btn sm${e.state === 'expired' ? ' dark' : ''}`} onClick={() => openBook(it)}>
                          <CalendarCheck size={14} />{it.action}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="stack" style={{ gap: 16 }}>
          <Card className="hide-phone" title={<span className="row" style={{ gap: 8 }}><ShieldCheck size={17} className="comp-orange" />Checked before every booking</span>}>
            <ol className="comp-checks">
              {CHECKS.map(([t, d]) => <li key={t}><CheckCircle2 size={16} /><div><b>{t}</b><span>{d}</span></div></li>)}
            </ol>
            <p className="comp-note">Licence classes and renewal rules here are a guide. Confirm SA high risk work licence requirements with SafeWork SA.</p>
          </Card>

          <Card title={<span className="row" style={{ gap: 8 }}><FileWarning size={17} className="comp-orange" />Job paperwork</span>}>
            <div className="comp-paper">
              <div><span className="display num">{noSwms.length}</span><small>upcoming jobs missing a SWMS</small></div>
              <div><span className="display num">{pending.length}</span><small>with permits still pending</small></div>
            </div>
            <div className="list">
              {[...noSwms.map((j) => ({ j, why: 'No SWMS attached', tone: 'amber' })), ...pending.map((j) => ({ j, why: j.permits.filter((p) => /pending/i.test(p)).map((p) => p.replace(/ \(pending\)/i, '')).join(', ') + ' pending', tone: 'red' }))].map(({ j, why, tone }) => (
                <a key={j.id + why} href={`#job-${j.id}`} className="li">
                  <div className="grow">
                    <div className="t">{j.id}, {j.title}</div>
                    <div className="s">{fmtDay(j.date)}, {s.customer[j.customerId]?.name}</div>
                  </div>
                  <Badge tone={tone}>{why}</Badge>
                  <ChevronRight size={16} className="muted" />
                </a>
              ))}
              {noSwms.length + pending.length === 0 && <div className="li muted">All upcoming jobs have their paperwork.</div>}
            </div>
          </Card>
        </div>
      </div>

      {book && (
        <Modal title={book.action} onClose={() => setBook(null)}
          foot={<><button className="btn" onClick={() => setBook(null)}>Cancel</button><button className="btn primary" onClick={save} disabled={!form.date || (book.kind === 'asset' && !form.next)}>Save</button></>}>
          <div className="comp-mhead"><b>{book.name}</b><span className="small muted">{book.type}, {book.ref}, due {fmtFull(book.due)}</span><ExpiryBadge date={book.due} /></div>
          {book.kind === 'asset' ? (
            <div className="form-grid">
              <Field label="Date it was done"><input className="input" type="date" value={form.date} max={TODAY} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value, next: e.target.value ? plusYear(e.target.value) : f.next }))} /></Field>
              <Field label="Next due"><input className="input" type="date" value={form.next} onChange={(e) => setForm((f) => ({ ...f, next: e.target.value }))} /></Field>
            </div>
          ) : (
            <Field label="Renewal booked for"><input className="input" type="date" value={form.date} min={TODAY} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} /></Field>
          )}
          <Field label="Note">
            <textarea className="input" value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
              placeholder={book.kind === 'asset' ? 'e.g. Inspector and report number' : 'e.g. Renewal paperwork lodged, assessor booked'} />
          </Field>
          {book.kind === 'asset'
            ? <Alert tone="blue">Only record this once it has actually been done. The next due date becomes <b>{newDue ? fmtFull(newDue) : 'not set'}</b> and the crane clears on the board.</Alert>
            : <Alert tone="blue">This notes the booking against {book.person.name}. The licence stays flagged until the new card’s expiry is entered on <a href={book.href}>their crew page</a>.</Alert>}
        </Modal>
      )}
    </div>
  )
}
