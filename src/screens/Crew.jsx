import { useMemo, useState } from 'react'
import { Phone, CheckCircle2, XCircle, MessageSquare, Plus, Pencil, Trash2 } from 'lucide-react'
import { useStore, go } from '../store.jsx'
import { ticketTypes } from '../data.js'
import { expiryState, fmtDay, dayLabel, time12, ticketOf } from '../logic.js'
import { PageHead, Card, Badge, StatusBadge, ExpiryBadge, Avatar, Alert, Modal, Empty, Field } from '../ui.jsx'
import { weekOf } from './Fleet.jsx'
import './Crew.css'

const toneOf = (exp) => ({ expired: 'red', soon: 'amber', ok: 'green', none: '' }[expiryState(exp).state])
const fmtYear = (d) => (d ? fmtDay(d, { day: 'numeric', month: 'short', year: 'numeric' }) : 'No expiry')
const tel = (p) => `tel:${p.replace(/\s/g, '')}`
const sms = (p) => `sms:${p.replace(/\s/g, '')}`
const live = (j) => j.status !== 'cancelled'

const ROLES = ['Crane operator', 'Dogman', 'Rigger', 'Truck driver', 'Yard hand']

// Add a crew member or edit their details.
function PersonForm({ person, onClose }) {
  const s = useStore()
  const [f, setF] = useState({ name: person?.name || '', role: person?.role || ROLES[0], phone: person?.phone || '', level: person?.level || '', start: person?.start || '' })
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const save = async () => {
    const doc = { name: f.name.trim(), role: f.role, phone: f.phone.trim(), level: f.level.trim(), start: f.start.trim() }
    if (person) { s.updatePerson(person.id, doc, `${doc.name}’s details updated`); s.notify(`${doc.name} saved`); onClose(); return }
    setBusy(true)
    const id = await s.addPerson({ ...doc, tickets: [] }, `${doc.name} added to the crew`)
    setBusy(false)
    if (id) { s.notify(`${doc.name} added. Now add their tickets`); onClose(); go('person', id) }
  }
  return (
    <Modal title={person ? `Edit ${person.name}` : 'Add a crew member'} onClose={onClose}
      foot={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!f.name.trim() || busy} onClick={save}>{person ? 'Save' : 'Add crew member'}</button></>}>
      <div className="form-grid">
        <Field label="Full name"><input className="input" value={f.name} onChange={set('name')} autoComplete="off" /></Field>
        <Field label="Role"><select className="input" value={f.role} onChange={set('role')}>{[...new Set([...ROLES, f.role])].map((r) => <option key={r}>{r}</option>)}</select></Field>
        <Field label="Mobile"><input className="input" type="tel" value={f.phone} onChange={set('phone')} placeholder="04xx xxx xxx" /></Field>
        <Field label="Award level"><input className="input" value={f.level} onChange={set('level')} placeholder="e.g. MCE4" /></Field>
        <Field label="Started (year)"><input className="input" value={f.start} onChange={set('start')} placeholder="e.g. 2019" /></Field>
      </div>
    </Modal>
  )
}

// Add or update one ticket: the number and expiry as printed on the card.
function TicketForm({ person, ticket, onClose }) {
  const s = useStore()
  const held = person.tickets.map((t) => t.t)
  const [f, setF] = useState({ t: ticket?.t || Object.keys(ticketTypes).find((k) => !held.includes(k)) || '', no: ticket?.no || '', exp: ticket?.exp || '' })
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const type = ticketTypes[f.t]
  // One high risk work licence card covers every class on it, so the same card number renews together.
  const same = ticket && type?.hrw ? person.tickets.filter((x) => x.t !== ticket.t && ticketTypes[x.t]?.hrw && x.no && x.no === ticket.no) : []
  const save = () => {
    const row = { t: f.t, no: f.no.trim(), ...(type?.noExpiry || !f.exp ? {} : { exp: f.exp }) }
    const tickets = ticket
      ? person.tickets.map((x) => (x.t === ticket.t ? row : same.some((y) => y.t === x.t) ? { ...x, no: row.no, ...(row.exp ? { exp: row.exp } : {}) } : x))
      : [...person.tickets, row]
    s.updatePerson(person.id, { tickets }, `${type.short} ${ticket ? 'updated' : 'added'} for ${person.name}${row.exp ? `, valid to ${fmtYear(row.exp)}` : ''}`)
    s.notify(`${type.short} saved for ${person.name.split(' ')[0]}`)
    onClose()
  }
  return (
    <Modal title={ticket ? `Update ${type.short}` : 'Add a ticket'} onClose={onClose}
      foot={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!f.t || (!type?.noExpiry && !f.exp)} onClick={save}>Save</button></>}>
      {!ticket && <Field label="Ticket or licence"><select className="input" value={f.t} onChange={set('t')}>{Object.entries(ticketTypes).filter(([k]) => !held.includes(k)).map(([k, t]) => <option key={k} value={k}>{t.name}</option>)}</select></Field>}
      {ticket && <div><b>{person.name}</b>, {type.name}</div>}
      <div className="form-grid">
        <Field label="Card or licence number"><input className="input" value={f.no} onChange={set('no')} /></Field>
        {!type?.noExpiry && <Field label="Expiry date on the card"><input className="input" type="date" value={f.exp} onChange={set('exp')} /></Field>}
      </div>
      {same.length > 0 && <div className="small">The same card also covers {same.map((x) => ticketTypes[x.t].short).join(' and ')}, so those are updated too.</div>}
      <div className="small muted">The dispatch board uses the new date straight away.</div>
    </Modal>
  )
}

// Licences the board checks (high risk work) that have lapsed.
function blockers(p) {
  return p.tickets.filter((t) => ticketTypes[t.t]?.hrw && t.exp && expiryState(t.exp).state === 'expired')
}

function canDrive(p, asset) {
  const missing = asset.needs.filter((t) => { const tk = ticketOf(p, t); return !tk || (tk.exp && expiryState(tk.exp).state === 'expired') })
  return { ok: missing.length === 0, missing }
}

export default function Crew({ param, page }) {
  if (page === 'person' && param) return <PersonDetail key={param} id={param} />
  return <CrewList />
}

function CrewList() {
  const s = useStore()
  const people = s.crew
  const [adding, setAdding] = useState(false)
  const week = useMemo(() => weekOf(0), [])
  const weekCount = (p) => s.jobs.filter((j) => live(j) && week.includes(j.date) && (j.operatorId === p.id || j.dogmanId === p.id)).length
  const blocked = people.map((p) => [p, blockers(p)]).filter(([, b]) => b.length)
  const expiringSoon = people.reduce((n, p) => n + p.tickets.filter((t) => t.exp && expiryState(t.exp).state !== 'ok').length, 0)

  return (
    <>
      <PageHead title="Crew & tickets" sub={`${people.length} crew, ${expiringSoon} ticket${expiringSoon === 1 ? '' : 's'} expired or due in the next 30 days`}>
        <button className="btn primary" onClick={() => setAdding(true)}><Plus size={16} />Add crew member</button>
      </PageHead>
      {adding && <PersonForm onClose={() => setAdding(false)} />}
      {people.length === 0 && <Card><Empty>No crew yet. Add each operator and dogman with their tickets, then give them a login in Settings so they can use the phone app.</Empty></Card>}
      {blocked.map(([p, b]) => (
        <div key={p.id} style={{ marginBottom: 12 }}>
          <Alert tone="red"><b>{p.name}</b>: {b.map((t) => ticketTypes[t.t].short).join(' and ')} licence expired {-expiryState(b[0].exp).days} days ago, so the dispatch board blocks {p.name.split(' ')[0]} from crane jobs until a new card is recorded. <a href={`#person-${p.id}`}>Open {p.name.split(' ')[0]}’s tickets</a></Alert>
        </div>
      ))}
      <div className="grid g3 crew-grid">
        {people.map((p) => {
          const n = weekCount(p)
          const bad = blockers(p).length > 0
          return (
            <article key={p.id} className={`card crew-card${bad ? ' crew-bad' : ''}`}>
              <a href={`#person-${p.id}`} className="crew-head">
                <Avatar name={p.name} lg o={/operator/i.test(p.role)} />
                <div className="grow">
                  <div className="crew-name">{p.name}</div>
                  <div className="small muted">{p.role}{p.level ? `, Award level ${p.level}` : ''}</div>
                </div>
                <div className="crew-week"><b className="num">{n}</b><span>job{n === 1 ? '' : 's'} this week</span></div>
              </a>
              <div className="crew-chips">
                {p.tickets.map((t) => <Badge key={t.t} tone={toneOf(t.exp)}>{ticketTypes[t.t]?.short || t.t}</Badge>)}
              </div>
              <div className="crew-foot">
                <a className="btn sm" href={tel(p.phone || '')}><Phone size={14} />{p.phone}</a>
                <a className="btn sm ghost" href={sms(p.phone || '')} aria-label={`Text ${p.name}`}><MessageSquare size={14} />Text</a>
              </div>
            </article>
          )
        })}
      </div>
      <p className="small muted" style={{ marginTop: 16 }}>Green is current, amber expires within 30 days, red has expired. High risk work licences (CN, C6, DG and so on) are issued by SafeWork SA and renewed every 5 years.</p>
    </>
  )
}

function PersonDetail({ id }) {
  const s = useStore()
  const p = s.person[id]
  const [edit, setEdit] = useState(false)
  const [ticket, setTicket] = useState(null) // 'new' or a ticket row
  const week = useMemo(() => weekOf(0), [])
  if (!p) return <><PageHead title="Not found" crumb={{ href: '#crew', label: 'Crew' }} /><Empty>That person isn’t on the crew list.</Empty></>

  const b = blockers(p)
  const jobs = s.jobs.filter((j) => live(j) && week.includes(j.date) && (j.operatorId === p.id || j.dogmanId === p.id))
    .sort((x, y) => (x.date + x.start).localeCompare(y.date + y.start))
  const cranes = s.assets.map((a) => ({ a, ...canDrive(p, a) }))

  const used = s.jobs.some((j) => j.operatorId === p.id || j.dogmanId === p.id)
  const removeTicket = (t) => {
    if (!window.confirm(`Remove ${ticketTypes[t.t]?.short || t.t} from ${p.name}?`)) return
    s.updatePerson(p.id, { tickets: p.tickets.filter((x) => x.t !== t.t) }, `${ticketTypes[t.t]?.short || t.t} removed from ${p.name}`)
  }
  const removeIt = async () => {
    if (!window.confirm(`Remove ${p.name} from the crew list?`)) return
    if (await s.removePerson(p.id, `${p.name} removed from the crew`)) { s.notify(`${p.name} removed`); go('crew') }
  }

  return (
    <>
      <PageHead title={p.name} crumb={{ href: '#crew', label: 'Crew & tickets' }} sub={[p.role, p.level && `Award level ${p.level}`, p.start && `with Craneworx since ${p.start}`].filter(Boolean).join(', ')}>
        <button className="btn" onClick={() => setEdit(true)}><Pencil size={16} />Edit</button>
        <a className="btn" href={sms(p.phone || '')}><MessageSquare size={16} />Text</a>
        <a className="btn primary" href={tel(p.phone || '')}><Phone size={16} />Call {p.phone}</a>
      </PageHead>

      {b.length > 0 && <div style={{ marginBottom: 16 }}><Alert tone="red"><b>{b.map((t) => ticketTypes[t.t].short).join(' and ')} licence expired {-expiryState(b[0].exp).days} days ago.</b> The dispatch board blocks {p.name.split(' ')[0]} from any crane that needs it. Upload the new card below once SafeWork SA has renewed it.</Alert></div>}

      <div className="grid g-main">
        <div className="stack" style={{ gap: 16 }}>
          <Card title="Tickets and licences" action={<button className="btn sm" onClick={() => setTicket('new')}><Plus size={14} />Add ticket</button>}>
            {p.tickets.length === 0 && <Empty>No tickets recorded. Add each licence with the expiry printed on the card.</Empty>}
            <table className="tbl-stack crew-tbl">
              <thead><tr><th>Ticket</th><th>Number</th><th>Expiry</th><th>Status</th><th className="r"><span className="sr">Action</span></th></tr></thead>
              <tbody>
                {p.tickets.map((t) => (
                  <tr key={t.t}>
                    <td><b>{ticketTypes[t.t]?.name || t.t}</b></td>
                    <td className="sub num">{t.no}</td>
                    <td className="sub">{fmtYear(t.exp)}</td>
                    <td className="crew-status">{t.exp ? <ExpiryBadge date={t.exp} /> : <Badge tone="green">Current</Badge>}</td>
                    <td className="r"><div className="row nowrap" style={{ justifyContent: 'flex-end' }}><button className="btn sm" onClick={() => setTicket(t)}><Pencil size={14} /><span className="hide-phone">Update</span></button><button className="btn sm ghost" onClick={() => removeTicket(t)} aria-label={`Remove ${ticketTypes[t.t]?.short || t.t}`}><Trash2 size={14} /></button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card title="This week’s jobs" action={<a className="btn sm ghost" href="#timesheets">Timesheet</a>}>
            {jobs.length === 0 ? <Empty>No jobs this week{b.length ? ' while the licence is expired' : ''}.</Empty> : (
              <div className="list">
                {jobs.map((j) => (
                  <a key={j.id} className="li" href={`#job-${j.id}`}>
                    <div className="crew-date"><b>{dayLabel(j.date)}</b><span>{time12(j.start)}</span></div>
                    <div className="grow"><div className="t">{j.title}</div><div className="s">{j.id}, {j.suburb}, {j.operatorId === p.id ? 'Operator' : 'Dogman'}{j.assetId ? `, ${s.asset[j.assetId]?.code}` : ''}</div></div>
                    <span className="hide-phone"><StatusBadge status={j.status} /></span>
                  </a>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="stack" style={{ gap: 16, alignContent: 'start' }}>
          <Card title="Licensed for">
            <div className="list">
              {cranes.map(({ a, ok, missing }) => (
                <a key={a.id} href={`#asset-${a.id}`} className="li crew-crane">
                  {ok ? <CheckCircle2 size={18} color="var(--green)" /> : <XCircle size={18} color="var(--muted)" />}
                  <div className="grow"><div className="t">{a.name}</div><div className="s">{ok ? `Holds ${a.needs.map((t) => ticketTypes[t].short).join(' + ')}` : `Needs current ${missing.map((t) => ticketTypes[t].short).join(' + ')}`}</div></div>
                </a>
              ))}
            </div>
          </Card>
          <Card title="Contact">
            <div className="card-body">
              <dl className="kv">
                <dt>Mobile</dt><dd><a href={tel(p.phone || '')}>{p.phone}</a></dd>
                <dt>Role</dt><dd>{p.role}</dd>
                <dt>Award</dt><dd>{p.level ? `Mobile Crane Hiring Award, level ${p.level}` : <span className="muted">Not set</span>}</dd>
                <dt>Started</dt><dd>{p.start || <span className="muted">Not set</span>}</dd>
                <dt>Phone app</dt><dd><a href="#settings">Logins are managed in Settings</a></dd>
              </dl>
            </div>
          </Card>
        </div>
      </div>

      {!used && <p style={{ marginTop: 16 }}><button className="btn ghost danger sm" onClick={removeIt}><Trash2 size={14} />Remove from crew</button></p>}
      {edit && <PersonForm person={p} onClose={() => setEdit(false)} />}
      {ticket && <TicketForm person={p} ticket={ticket === 'new' ? null : ticket} onClose={() => setTicket(null)} />}
    </>
  )
}
