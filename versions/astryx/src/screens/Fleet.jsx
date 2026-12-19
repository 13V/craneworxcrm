import { useMemo, useState } from 'react'
import { Wrench, Gauge, CheckCircle2, AlertTriangle, CalendarClock } from 'lucide-react'
import { useStore } from '../store.jsx'
import { TODAY, ymd, ticketTypes } from '../data.js'
import { expiryState, fmtDay, dayLabel, time12, parseDay, docketHours, money } from '../logic.js'
import { PageHead, Card, Badge, StatusBadge, ExpiryBadge, Alert, Modal, Field, Seg, Empty } from '../ui.jsx'
import './Fleet.css'

const SERVICE_INTERVAL = 500
const WEEK_CAPACITY = 50 // 5 weekdays x 10 hours

export function weekOf(offset = 0) {
  const t = parseDay(TODAY)
  t.setDate(t.getDate() - ((t.getDay() + 6) % 7) + offset * 7)
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(t); d.setDate(t.getDate() + i); return ymd(d) })
}

const toneOf = (date, soon = 30) => ({ expired: 'red', soon: 'amber', ok: 'green', none: '' }[expiryState(date, soon).state])
const live = (j) => j.status !== 'cancelled'
const jobHours = (j) => (j.docket ? docketHours(j.docket) + (j.docket.travelOut || 0) + (j.docket.travelBack || 0) : j.estHours + (j.travel || 0))
const fmtYear = (d) => (d ? fmtDay(d, { day: 'numeric', month: 'short', year: 'numeric' }) : '—')

function liveStatus(asset, jobs) {
  if (asset.status === 'workshop') return { key: 'workshop', label: 'Workshop', tone: 'red' }
  const today = jobs.find((j) => live(j) && j.assetId === asset.id && j.date === TODAY && !['completed', 'invoiced', 'paid'].includes(j.status))
  if (today) return { key: 'job', label: 'On a job today', tone: 'hi', job: today }
  return { key: 'available', label: 'Available', tone: 'green' }
}

function compliance(a) {
  return [
    ['Rego', a.regoExpiry],
    ['Annual', a.annualDue],
    ['CraneSafe', a.craneSafe],
    ['Plant reg', a.plantRegExpiry],
  ].filter(([, d]) => d)
}

// Simple drawn silhouettes so the cards read at a glance.
export function Silhouette({ asset, size = 120 }) {
  const boom = 'var(--orange)'
  const wheel = (cx, r = 7) => <g key={cx}><circle cx={cx} cy="52" r={r} fill="currentColor" /><circle cx={cx} cy="52" r={r * 0.4} fill="var(--panel)" /></g>
  let body
  if (asset.type === 'Pick and carry') {
    body = <>
      <line x1="98" y1="33" x2="22" y2="10" stroke={boom} strokeWidth="6" strokeLinecap="round" />
      <line x1="22" y1="10" x2="22" y2="25" stroke="currentColor" strokeWidth="1.5" />
      <path d="M19 25h6v3a3 3 0 0 1-6 0z" fill="currentColor" />
      <rect x="12" y="38" width="46" height="9" rx="2" fill="currentColor" />
      <rect x="15" y="27" width="15" height="12" rx="2" fill="currentColor" opacity=".85" />
      <rect x="18" y="29.5" width="9" height="5" rx="1" fill="var(--panel)" opacity=".7" />
      <rect x="58" y="34" width="54" height="13" rx="2" fill="currentColor" />
      {[24, 46, 84, 104].map((x) => wheel(x))}
    </>
  } else if (asset.type === 'Slewing') {
    body = <>
      <line x1="62" y1="30" x2="112" y2="4" stroke={boom} strokeWidth="6" strokeLinecap="round" />
      <line x1="112" y1="4" x2="112" y2="22" stroke="currentColor" strokeWidth="1.5" />
      <path d="M109 22h6v3a3 3 0 0 1-6 0z" fill="currentColor" />
      <rect x="48" y="26" width="26" height="12" rx="2" fill="currentColor" opacity=".85" />
      <rect x="6" y="38" width="108" height="9" rx="2" fill="currentColor" />
      <rect x="8" y="27" width="14" height="12" rx="2" fill="currentColor" />
      <rect x="10.5" y="29.5" width="9" height="5" rx="1" fill="var(--panel)" opacity=".7" />
      {[18, 34, 74, 90, 106].map((x) => wheel(x, 6.5))}
    </>
  } else if (asset.kind === 'truck') {
    body = <>
      <rect x="6" y="22" width="22" height="25" rx="3" fill="currentColor" />
      <rect x="10" y="26" width="13" height="8" rx="1" fill="var(--panel)" opacity=".7" />
      <rect x="30" y="20" width="6" height="20" fill="currentColor" opacity=".85" />
      <path d="M33 22 L50 12 L62 20" stroke={boom} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="30" y="38" width="84" height="7" rx="1.5" fill="currentColor" />
      {[18, 84, 100].map((x) => wheel(x))}
    </>
  } else {
    body = <>
      <path d="M50 34 L74 14 L98 22" stroke={boom} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="94" y="12" width="18" height="12" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <rect x="36" y="32" width="30" height="10" rx="2" fill="currentColor" opacity=".85" />
      <rect x="22" y="40" width="70" height="7" rx="2" fill="currentColor" />
      {[32, 82].map((x) => wheel(x))}
    </>
  }
  return <svg className="fleet-sil" viewBox="0 0 120 62" width={size} height={size * 0.52} aria-hidden="true">{body}</svg>
}

function HourMeter({ asset }) {
  const left = asset.nextService - asset.hours
  const pct = Math.min(100, Math.max(0, 100 - (left / SERVICE_INTERVAL) * 100))
  const tone = left <= 0 ? 'red' : left <= 20 ? 'amber' : ''
  return (
    <div className="fleet-meter">
      <div className="spread small"><span className="row" style={{ gap: 6 }}><Gauge size={14} /><b className="num">{asset.hours.toLocaleString('en-AU')} h</b></span>
        <span className={`muted fleet-left ${tone}`}>{left <= 0 ? `Service overdue ${-left} h` : `${left} h to service`}</span></div>
      <div className={`bar fleet-bar ${tone}`}><i style={{ width: `${pct}%` }} /></div>
    </div>
  )
}

export default function Fleet({ param, page }) {
  if (page === 'asset' && param) return <AssetDetail key={param} id={param} />
  return <FleetList />
}

function FleetList() {
  const s = useStore()
  const statuses = s.assets.map((a) => liveStatus(a, s.jobs))
  const count = (k) => statuses.filter((x) => x.key === k).length
  return (
    <>
      <PageHead title="Fleet" sub={`${s.assets.length} machines, ${count('available')} available, ${count('job')} on a job today, ${count('workshop')} in the workshop`} />
      <div className="grid g3">
        {s.assets.map((a, i) => {
          const st = statuses[i]
          const defects = (a.defects || []).length
          return (
            <a key={a.id} href={`#asset-${a.id}`} className="card fleet-card">
              <div className="fleet-card-top">
                <Silhouette asset={a} />
                <Badge tone={st.tone} dot>{st.label}</Badge>
              </div>
              <div>
                <div className="fleet-name">{a.name}</div>
                <div className="small muted">{a.code}, {a.tonnes >= 1 ? `${a.tonnes}t` : 'Platform'}, {a.type}, <span className="mono">{a.rego}</span></div>
                {st.job && <div className="small fleet-onjob">{st.job.id}, {st.job.title}, {st.job.suburb} at {time12(st.job.start)}</div>}
              </div>
              <HourMeter asset={a} />
              <div className="fleet-chips">
                {compliance(a).map(([k, d]) => <Badge key={k} tone={toneOf(d)}>{k}</Badge>)}
                {defects > 0 && <Badge tone="red"><Wrench size={11} />{defects} defect{defects === 1 ? '' : 's'}</Badge>}
              </div>
            </a>
          )
        })}
      </div>
      <p className="small muted" style={{ marginTop: 16 }}>Chips go amber 30 days before something falls due and red once it has lapsed. A crane with an overdue annual inspection or expired rego can’t be put on the board.</p>
    </>
  )
}

function AssetDetail({ id }) {
  const s = useStore()
  const a = s.asset[id]
  const [svc, setSvc] = useState(false)
  const [notes, setNotes] = useState(a?.notes || '')
  const week = useMemo(() => weekOf(0), [])
  if (!a) return <><PageHead title="Not found" crumb={{ href: '#fleet', label: 'Fleet' }} /><Empty>That machine isn’t in the fleet list.</Empty></>

  const st = liveStatus(a, s.jobs)
  const upcoming = s.jobs.filter((j) => live(j) && j.assetId === a.id && j.date >= TODAY && !['completed', 'invoiced', 'paid'].includes(j.status))
    .sort((x, y) => (x.date + x.start).localeCompare(y.date + y.start))
  const weekJobs = s.jobs.filter((j) => live(j) && j.assetId === a.id && week.includes(j.date))
  const weekHrs = weekJobs.reduce((t, j) => t + jobHours(j), 0)
  const util = Math.min(100, Math.round((weekHrs / WEEK_CAPACITY) * 100))
  const defects = a.defects || []
  const majorDue = /due/i.test(a.major10)

  const setStatus = (v) => {
    if (v === a.status) return
    s.updateAsset(a.id, { status: v }, `${a.name} marked ${v === 'workshop' ? 'in the workshop' : 'available'}`)
    s.notify(v === 'workshop' ? `${a.code} moved to the workshop. The board won’t allocate it.` : `${a.code} is available for jobs`)
  }
  const fixDefect = (i) => {
    const d = defects[i]
    s.updateAsset(a.id, { defects: defects.filter((_, k) => k !== i) }, `${a.code} defect fixed: ${d.item}`)
    s.notify('Defect marked fixed')
  }
  const saveNotes = () => { if (notes !== (a.notes || '')) { s.updateAsset(a.id, { notes }); s.notify('Notes saved') } }

  return (
    <>
      <PageHead title={a.name} crumb={{ href: '#fleet', label: 'Fleet' }} sub={`${a.code}, ${a.type}, ${a.tonnes >= 1 ? a.tonnes + ' tonne' : 'work platform'}, ${a.rego}`}>
        <Seg label="Machine status" value={a.status} options={[['available', 'Available'], ['workshop', 'Workshop']]} onChange={setStatus} />
        <button className="btn primary" onClick={() => setSvc(true)}><Wrench size={16} />Log service</button>
      </PageHead>

      {a.status === 'workshop' && <div style={{ marginBottom: 16 }}><Alert tone="red">In the workshop. The dispatch board blocks this machine until it’s marked available.</Alert></div>}

      <div className="grid g-main">
        <div className="stack" style={{ gap: 16 }}>
          <Card title="Details and compliance">
            <div className="card-body">
              <dl className="kv fleet-kv">
                <dt>Year</dt><dd>{a.year}</dd>
                <dt>Registration</dt><dd><span className="fleet-dd">{a.rego} <ExpiryBadge date={a.regoExpiry} /></span></dd>
                <dt>Plant item registration</dt><dd>{a.plantRegExpiry ? <span className="fleet-dd">{a.plantReg} <ExpiryBadge date={a.plantRegExpiry} /></span> : <span className="muted">Not required</span>}</dd>
                <dt>Annual inspection</dt><dd><span className="fleet-dd">Last {fmtYear(a.annual)}, next {fmtYear(a.annualDue)} <ExpiryBadge date={a.annualDue} /></span></dd>
                <dt>CraneSafe</dt><dd>{a.craneSafe ? <span className="fleet-dd">{fmtYear(a.craneSafe)} <ExpiryBadge date={a.craneSafe} /></span> : <span className="muted">Not applicable</span>}</dd>
                <dt>10-year major inspection</dt><dd>{majorDue ? <span className="fleet-dd">{a.major10.replace(/ ?\(due\)/, '')} <Badge tone="amber">Due</Badge></span> : a.major10}</dd>
                <dt>Hour meter</dt><dd className="num">{a.hours.toLocaleString('en-AU')} h</dd>
                <dt>Next service</dt><dd className="num">{a.nextService.toLocaleString('en-AU')} h</dd>
                <dt>Wet hire rate</dt><dd>{money(a.rate)}/hr + GST <span className="muted small">with operator</span></dd>
                <dt>Licence needed</dt><dd>{a.needs.map((t) => ticketTypes[t]?.name || t).join(' + ')}</dd>
              </dl>
            </div>
          </Card>

          <Card title={`Defects${defects.length ? ` (${defects.length})` : ''}`}>
            {defects.length === 0 ? <div className="card-body row small muted"><CheckCircle2 size={16} color="var(--green)" />No open defects. Operators report defects from the pre-start in the phone app.</div> : (
              <div className="list">
                {defects.map((d, i) => (
                  <div key={i} className="li fleet-defect">
                    <AlertTriangle size={18} color="var(--red)" />
                    <div className="grow"><div className="t">{d.item}</div><div className="s">{d.note || 'No note'}{d.date ? `, reported ${dayLabel(d.date.slice(0, 10)).toLowerCase()}` : ''}</div></div>
                    <button className="btn sm" onClick={() => fixDefect(i)}>Mark fixed</button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Upcoming jobs" action={<a className="btn sm ghost" href="#board">Dispatch board</a>}>
            {upcoming.length === 0 ? <Empty>Nothing booked on this machine.</Empty> : (
              <div className="list">
                {upcoming.map((j) => (
                  <a key={j.id} className="li" href={`#job-${j.id}`}>
                    <div className="fleet-date"><b>{dayLabel(j.date)}</b><span>{time12(j.start)}</span></div>
                    <div className="grow"><div className="t">{j.title}</div><div className="s">{j.id}, {s.customer[j.customerId]?.name}, {j.suburb}{j.operatorId ? `, ${s.person[j.operatorId]?.name}` : ''}</div></div>
                    <span className="hide-phone"><StatusBadge status={j.status} /></span>
                  </a>
                ))}
              </div>
            )}
          </Card>

          <Card title="What the inspections mean">
            <div className="card-body stack small fleet-explain">
              <p><b>Annual inspection (AS 2550).</b> The Australian Standard for the safe use of cranes calls for a yearly inspection by a competent person: structure, wire ropes, hook, brakes, limits and safety devices. An overdue annual stops the crane being booked.</p>
              <p><b>CraneSafe.</b> An industry assessment scheme run by the Crane Industry Council of Australia. An independent assessor checks the crane and issues a sticker, usually renewed each year. Many builders and principal contractors won’t let a crane on site without a current one.</p>
              <p><b>10-year major inspection.</b> At the end of a crane’s design life, about 10 years, it needs a strip-down major inspection, with crack testing of the structure and an overhaul, before it keeps working.</p>
              <p><b>Plant item registration.</b> Mobile cranes over 10 tonnes have to be registered as plant items with SafeWork SA.</p>
            </div>
          </Card>
        </div>

        <div className="stack" style={{ gap: 16, alignContent: 'start' }}>
          <Card className="fleet-hero">
            <div className="card-body stack">
              <div className="fleet-hero-sil"><Silhouette asset={a} size={220} /></div>
              <div className="spread"><Badge tone={st.tone} dot>{st.label}</Badge>{st.job && <a className="small" href={`#job-${st.job.id}`}>{st.job.id} at {time12(st.job.start)}</a>}</div>
              <HourMeter asset={a} />
            </div>
          </Card>
          <Card title="Utilisation this week">
            <div className="card-body stack">
              <div className="spread"><span className="display fleet-big">{util}%</span><span className="small muted num">{Math.round(weekHrs * 10) / 10} of {WEEK_CAPACITY} hrs</span></div>
              <div className="bar"><i style={{ width: `${util}%` }} /></div>
              <div className="small muted">{weekJobs.length} job{weekJobs.length === 1 ? '' : 's'} Monday to Sunday, including travel. Based on a 10-hour weekday.</div>
            </div>
          </Card>
          <Card title="Notes">
            <div className="card-body stack">
              <textarea className="input" value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={saveNotes} placeholder="Gear kept on board, quirks, setup tips" aria-label="Notes" />
              <div className="small muted">Saves when you click away.</div>
            </div>
          </Card>
        </div>
      </div>
      {svc && <ServiceModal asset={a} onClose={() => setSvc(false)} />}
    </>
  )
}

function ServiceModal({ asset, onClose }) {
  const s = useStore()
  const [hours, setHours] = useState(String(asset.hours))
  const [next, setNext] = useState(String(Math.max(asset.nextService, asset.hours) + SERVICE_INTERVAL))
  const [date, setDate] = useState(TODAY)
  const [note, setNote] = useState('')
  const h = Number(hours), n = Number(next)
  const ok = h > 0 && n > h
  const save = () => {
    s.updateAsset(asset.id, { hours: h, nextService: n, lastService: date },
      `${asset.code} serviced at ${h.toLocaleString('en-AU')} h${note ? ` (${note})` : ''}. Next service ${n.toLocaleString('en-AU')} h`)
    s.notify(`Service logged for ${asset.code}`)
    onClose()
  }
  return (
    <Modal title={`Log service, ${asset.code}`} onClose={onClose}
      foot={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!ok} onClick={save}>Save service</button></>}>
      <div className="grid g3">
        <Field label="Date"><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Hour meter now"><input className="input" type="number" inputMode="numeric" value={hours} onChange={(e) => setHours(e.target.value)} /></Field>
        <Field label="Next service at"><input className="input" type="number" inputMode="numeric" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
      </div>
      <Field label="Work done"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. 500 h service, oils and filters" /></Field>
      {!ok && <Alert tone="amber">Next service has to be after the current hour meter reading.</Alert>}
      <div className="small muted row" style={{ gap: 6 }}><CalendarClock size={14} />Service interval for this demo is {SERVICE_INTERVAL} hours.</div>
    </Modal>
  )
}
