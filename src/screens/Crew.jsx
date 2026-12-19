import { useMemo, useRef, useState } from 'react'
import { Phone, Upload, CheckCircle2, XCircle, MessageSquare } from 'lucide-react'
import { useStore } from '../store.jsx'
import { TODAY, ticketTypes } from '../data.js'
import { expiryState, fmtDay, dayLabel, time12, ticketOf } from '../logic.js'
import { PageHead, Card, Badge, StatusBadge, ExpiryBadge, Avatar, Alert, Modal, Empty } from '../ui.jsx'
import { weekOf } from './Fleet.jsx'
import './Crew.css'

// New cards recorded in this session. Used when the store has no updatePerson action.
const overrides = {}

const toneOf = (exp) => ({ expired: 'red', soon: 'amber', ok: 'green', none: '' }[expiryState(exp).state])
const fmtYear = (d) => (d ? fmtDay(d, { day: 'numeric', month: 'short', year: 'numeric' }) : 'No expiry')
const tel = (p) => `tel:${p.replace(/\s/g, '')}`
const sms = (p) => `sms:${p.replace(/\s/g, '')}`
const live = (j) => j.status !== 'cancelled'

function usePeople() {
  const s = useStore()
  const [, bump] = useState(0)
  const people = s.crew.map((p) => (overrides[p.id] ? { ...p, tickets: p.tickets.map((t) => (overrides[p.id][t.t] ? { ...t, exp: overrides[p.id][t.t] } : t)) } : p))
  return { people, refresh: () => bump((n) => n + 1) }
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
  const { people } = usePeople()
  const week = useMemo(() => weekOf(0), [])
  const weekCount = (p) => s.jobs.filter((j) => live(j) && week.includes(j.date) && (j.operatorId === p.id || j.dogmanId === p.id)).length
  const blocked = people.map((p) => [p, blockers(p)]).filter(([, b]) => b.length)
  const expiringSoon = people.reduce((n, p) => n + p.tickets.filter((t) => t.exp && expiryState(t.exp).state !== 'ok').length, 0)

  return (
    <>
      <PageHead title="Crew & tickets" sub={`${people.length} crew, ${expiringSoon} ticket${expiringSoon === 1 ? '' : 's'} expired or due in the next 30 days`} />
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
                  <div className="small muted">{p.role}, Award level {p.level}</div>
                </div>
                <div className="crew-week"><b className="num">{n}</b><span>job{n === 1 ? '' : 's'} this week</span></div>
              </a>
              <div className="crew-chips">
                {p.tickets.map((t) => <Badge key={t.t} tone={toneOf(t.exp)}>{ticketTypes[t.t]?.short || t.t}</Badge>)}
              </div>
              <div className="crew-foot">
                <a className="btn sm" href={tel(p.phone)}><Phone size={14} />{p.phone}</a>
                <a className="btn sm ghost" href={sms(p.phone)} aria-label={`Text ${p.name}`}><MessageSquare size={14} />Text</a>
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
  const { people, refresh } = usePeople()
  const p = people.find((x) => x.id === id)
  const fileRef = useRef(null)
  const [pending, setPending] = useState(null) // { t, file }
  const week = useMemo(() => weekOf(0), [])
  if (!p) return <><PageHead title="Not found" crumb={{ href: '#crew', label: 'Crew' }} /><Empty>That person isn’t on the crew list.</Empty></>

  const b = blockers(p)
  const jobs = s.jobs.filter((j) => live(j) && week.includes(j.date) && (j.operatorId === p.id || j.dogmanId === p.id))
    .sort((x, y) => (x.date + x.start).localeCompare(y.date + y.start))
  const cranes = s.assets.map((a) => ({ a, ...canDrive(p, a) }))

  const pick = (t) => { setPending({ t }); fileRef.current.value = ''; fileRef.current.click() }
  const chosen = (e) => { const f = e.target.files?.[0]; if (f && pending) setPending({ ...pending, file: f.name }) ; else setPending(null) }
  const years = (t) => (['FA', 'TC'].includes(t) ? 3 : 5)
  const newExp = (t) => { const [y, m, d] = TODAY.split('-'); return `${Number(y) + years(t)}-${m}-${d}` }
  // One high risk work licence card covers every class on it, so renew them together.
  const covered = (t) => {
    const tk = ticketOf(p, t)
    return ticketTypes[t]?.hrw ? p.tickets.filter((x) => ticketTypes[x.t]?.hrw && x.no === tk.no).map((x) => x.t) : [t]
  }
  const names = (ts) => ts.map((x) => ticketTypes[x].short).join(' and ')
  const confirm = () => {
    const ts = covered(pending.t)
    const exp = newExp(pending.t)
    if (s.updatePerson) {
      s.updatePerson(p.id, { tickets: s.person[p.id].tickets.map((x) => (ts.includes(x.t) ? { ...x, exp } : x)) })
    } else {
      overrides[p.id] = { ...(overrides[p.id] || {}), ...Object.fromEntries(ts.map((x) => [x, exp])) }
      refresh()
    }
    s.log?.(`New ${names(ts)} card recorded for ${p.name}, valid to ${fmtYear(exp)}`)
    s.notify(`${names(ts)} recorded for ${p.name.split(' ')[0]}, valid to ${fmtYear(exp)}`)
    setPending(null)
  }

  return (
    <>
      <PageHead title={p.name} crumb={{ href: '#crew', label: 'Crew & tickets' }} sub={`${p.role}, Award level ${p.level}, with Craneworx since ${p.start}`}>
        <a className="btn" href={sms(p.phone)}><MessageSquare size={16} />Text</a>
        <a className="btn primary" href={tel(p.phone)}><Phone size={16} />Call {p.phone}</a>
      </PageHead>

      {b.length > 0 && <div style={{ marginBottom: 16 }}><Alert tone="red"><b>{b.map((t) => ticketTypes[t.t].short).join(' and ')} licence expired {-expiryState(b[0].exp).days} days ago.</b> The dispatch board blocks {p.name.split(' ')[0]} from any crane that needs it. Upload the new card below once SafeWork SA has renewed it.</Alert></div>}

      <div className="grid g-main">
        <div className="stack" style={{ gap: 16 }}>
          <Card title="Tickets and licences">
            <table className="tbl-stack crew-tbl">
              <thead><tr><th>Ticket</th><th>Number</th><th>Expiry</th><th>Status</th><th className="r"><span className="sr">Action</span></th></tr></thead>
              <tbody>
                {p.tickets.map((t) => (
                  <tr key={t.t}>
                    <td><b>{ticketTypes[t.t]?.name || t.t}</b></td>
                    <td className="sub num">{t.no}</td>
                    <td className="sub">{fmtYear(t.exp)}</td>
                    <td className="crew-status">{t.exp ? <ExpiryBadge date={t.exp} /> : <Badge tone="green">Current</Badge>}</td>
                    <td className="r">{!ticketTypes[t.t]?.noExpiry && <button className="btn sm" onClick={() => pick(t.t)}><Upload size={14} /><span className="hide-phone">Upload new card</span><span className="only-phone">New card</span></button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <input ref={fileRef} type="file" accept="image/*,application/pdf" className="sr" onChange={chosen} tabIndex={-1} aria-hidden="true" />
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
                <dt>Mobile</dt><dd><a href={tel(p.phone)}>{p.phone}</a></dd>
                <dt>Role</dt><dd>{p.role}</dd>
                <dt>Award</dt><dd>Mobile Crane Hiring Award, level {p.level}</dd>
                <dt>Started</dt><dd>{p.start}</dd>
                <dt>Phone app</dt><dd><a href="#operator">Operator app</a></dd>
              </dl>
            </div>
          </Card>
        </div>
      </div>

      {pending?.file && (
        <Modal title={`Record new ${ticketTypes[pending.t].short} card`} onClose={() => setPending(null)}
          foot={<><button className="btn" onClick={() => setPending(null)}>Cancel</button><button className="btn primary" onClick={confirm}>Save new card</button></>}>
          <div><b>{p.name}</b>, {ticketTypes[pending.t].name}</div>
          <div className="small muted">Photo or scan: {pending.file}</div>
          {covered(pending.t).length > 1 && <div className="small">This high risk work licence card also covers {names(covered(pending.t).filter((x) => x !== pending.t))}, so those are updated too.</div>}
          <Alert tone="green">New expiry will be set to {fmtYear(newExp(pending.t))} ({years(pending.t)} years from today). {s.updatePerson ? 'The dispatch board will use it straight away.' : 'Saved for this session of the demo.'}</Alert>
          <div className="small muted">Demo: the file stays on this device and nothing is sent to SafeWork SA.</div>
        </Modal>
      )}
    </>
  )
}
