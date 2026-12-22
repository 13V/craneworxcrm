import { lazy, Suspense, useMemo, useState } from 'react'
import { Wrench, Gauge, CheckCircle2, AlertTriangle, CalendarClock, Plus, Pencil, Trash2 } from 'lucide-react'
import { useStore, go } from '../store.jsx'
import { TODAY, ymd, ticketTypes } from '../data.js'
import { expiryState, fmtDay, dayLabel, time12, parseDay, docketHours, money } from '../logic.js'
import { PageHead, Card, Badge, StatusBadge, ExpiryBadge, Alert, Modal, Field, Seg, Empty } from '../ui.jsx'
import { still } from '../three/kind.js'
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
const Model3D = lazy(() => import('../three/Model3D.jsx'))

// The 3D model, with the flat drawing shown while it loads or if the device can't do 3D.
export function Machine({ asset, spin = 'hover' }) {
  const flat = <img className="m3d-still" src={still(asset)} alt="" loading="lazy" />
  // On a phone the list shows still pictures: nothing to hover, and it saves several megabytes of mobile data.
  if (spin === 'hover' && window.matchMedia('(max-width: 900px), (hover: none)').matches) return flat
  if (typeof WebGLRenderingContext === 'undefined') return flat
  return <Suspense fallback={flat}><Model3D asset={asset} spin={spin} fallback={flat} /></Suspense>
}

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
  const hours = asset.hours || 0
  if (!asset.nextService) return (
    <div className="fleet-meter">
      <div className="spread small"><span className="row" style={{ gap: 6 }}><Gauge size={14} /><b className="num">{hours.toLocaleString('en-AU')} h</b></span><span className="muted">No service set</span></div>
      <div className="bar fleet-bar"><i style={{ width: 0 }} /></div>
    </div>
  )
  const left = asset.nextService - hours
  const pct = Math.min(100, Math.max(0, 100 - (left / SERVICE_INTERVAL) * 100))
  const tone = left <= 0 ? 'red' : left <= 20 ? 'amber' : ''
  return (
    <div className="fleet-meter">
      <div className="spread small"><span className="row" style={{ gap: 6 }}><Gauge size={14} /><b className="num">{hours.toLocaleString('en-AU')} h</b></span>
        <span className={`muted fleet-left ${tone}`}>{left <= 0 ? `Service overdue ${-left} h` : `${left} h to service`}</span></div>
      <div className={`bar fleet-bar ${tone}`}><i style={{ width: `${pct}%` }} /></div>
    </div>
  )
}

const TYPES = { 'Pick and carry': 'crane', Slewing: 'crane', Transport: 'truck', 'Work platform': 'platform' }

// Add a machine or edit its details, registration and inspection dates.
function AssetForm({ asset, onClose }) {
  const s = useStore()
  const [f, setF] = useState(() => ({ name: '', code: '', type: 'Pick and carry', tonnes: '', year: '', rate: '', rego: '', regoExpiry: '', plantReg: '', plantRegExpiry: '',
    annual: '', annualDue: '', craneSafe: '', major10: '', hours: '', nextService: '', ...Object.fromEntries(Object.entries(asset || {}).map(([k, v]) => [k, v ?? ''])), needs: asset?.needs || ['CN'] }))
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const toggleNeed = (t) => setF((x) => ({ ...x, needs: x.needs.includes(t) ? x.needs.filter((n) => n !== t) : [...x.needs, t] }))
  const ok = f.name.trim() && f.code.trim() && Number(f.rate) > 0
  const save = async () => {
    const d = (v) => v || null
    const doc = { name: f.name.trim(), code: f.code.trim().toUpperCase(), type: f.type, kind: TYPES[f.type], tonnes: Number(f.tonnes) || 0, year: Number(f.year) || null, rate: Number(f.rate),
      color: TYPES[f.type] === 'crane' ? '#ed6d0f' : '#7b7b70', needs: f.needs, rego: f.rego.trim(), regoExpiry: d(f.regoExpiry), plantReg: f.plantReg.trim(), plantRegExpiry: d(f.plantRegExpiry),
      annual: d(f.annual), annualDue: d(f.annualDue), craneSafe: d(f.craneSafe), major10: f.major10.trim(), hours: Number(f.hours) || 0, nextService: Number(f.nextService) || null }
    if (asset) { s.updateAsset(asset.id, doc, `${doc.code} details updated`); s.notify(`${doc.name} saved`); onClose(); return }
    setBusy(true)
    const id = await s.addAsset({ ...doc, status: 'available', notes: '', defects: [] }, `${doc.name} added to the fleet`)
    setBusy(false)
    if (id) { s.notify(`${doc.name} added`); onClose(); go('asset', id) }
  }
  return (
    <Modal wide title={asset ? `Edit ${asset.name}` : 'Add a machine'} onClose={onClose}
      foot={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!ok || busy} onClick={save}>{asset ? 'Save' : 'Add machine'}</button></>}>
      <div className="form-grid">
        <Field label="Name"><input className="input" value={f.name} onChange={set('name')} placeholder="e.g. Franna MAC 25" /></Field>
        <Field label="Short code (shown on the board)"><input className="input" value={f.code} onChange={set('code')} placeholder="e.g. F25" /></Field>
        <Field label="Type"><select className="input" value={f.type} onChange={set('type')}>{Object.keys(TYPES).map((t) => <option key={t}>{t}</option>)}</select></Field>
        <Field label="Capacity (tonnes)"><input className="input" type="number" min="0" step="0.5" value={f.tonnes} onChange={set('tonnes')} /></Field>
        <Field label="Wet hire rate ($/hr ex GST)"><input className="input" type="number" min="0" step="5" value={f.rate} onChange={set('rate')} /></Field>
        <Field label="Year"><input className="input" type="number" value={f.year} onChange={set('year')} /></Field>
        <div className="field full"><span className="lab">Licences the operator must hold</span>
          <div className="chips">{Object.entries(ticketTypes).filter(([, t]) => t.hrw || t.short === 'HR' || t.short === 'HC').map(([k, t]) => (
            <button key={k} type="button" className={`chip${f.needs.includes(k) ? ' on' : ''}`} onClick={() => toggleNeed(k)} title={t.name}>{t.short}</button>))}</div>
        </div>
        <Field label="Registration"><input className="input" value={f.rego} onChange={set('rego')} /></Field>
        <Field label="Registration expires"><input className="input" type="date" value={f.regoExpiry} onChange={set('regoExpiry')} /></Field>
        <Field label="Plant item registration no."><input className="input" value={f.plantReg} onChange={set('plantReg')} /></Field>
        <Field label="Plant registration expires"><input className="input" type="date" value={f.plantRegExpiry} onChange={set('plantRegExpiry')} /></Field>
        <Field label="Last annual inspection"><input className="input" type="date" value={f.annual} onChange={set('annual')} /></Field>
        <Field label="Next annual inspection due"><input className="input" type="date" value={f.annualDue} onChange={set('annualDue')} /></Field>
        <Field label="CraneSafe expires"><input className="input" type="date" value={f.craneSafe} onChange={set('craneSafe')} /></Field>
        <Field label="10-year major inspection"><input className="input" value={f.major10} onChange={set('major10')} placeholder="e.g. 2031-03, or “2026-12 (due)”" /></Field>
        <Field label="Hour meter now"><input className="input" type="number" min="0" value={f.hours} onChange={set('hours')} /></Field>
        <Field label="Next service at (hours)"><input className="input" type="number" min="0" value={f.nextService} onChange={set('nextService')} /></Field>
      </div>
      <div className="small muted">Leave a date blank if it doesn’t apply. A crane with an overdue annual inspection or expired registration can’t be put on the board.</div>
    </Modal>
  )
}

export default function Fleet({ param, page }) {
  if (page === 'asset' && param) return <AssetDetail key={param} id={param} />
  return <FleetList />
}

function FleetList() {
  const s = useStore()
  const [adding, setAdding] = useState(false)
  const unset = s.assets.filter((a) => !a.regoExpiry && !a.annualDue).length
  const statuses = s.assets.map((a) => liveStatus(a, s.jobs))
  const count = (k) => statuses.filter((x) => x.key === k).length
  return (
    <>
      <PageHead title="Fleet" sub={`${s.assets.length} machines, ${count('available')} available, ${count('job')} on a job today, ${count('workshop')} in the workshop`}>
        <button className="btn primary" onClick={() => setAdding(true)}><Plus size={16} />Add machine</button>
      </PageHead>
      {unset > 0 && <div style={{ marginBottom: 16 }}><Alert tone="amber"><b>{unset} machine{unset === 1 ? ' has' : 's have'} no registration or inspection dates yet.</b> Open each one and choose Edit to enter them, so the compliance checks can do their job.</Alert></div>}
      {adding && <AssetForm onClose={() => setAdding(false)} />}
      <div className="grid g3">
        {s.assets.map((a, i) => {
          const st = statuses[i]
          const defects = (a.defects || []).length
          return (
            <a key={a.id} href={`#asset-${a.id}`} className="card fleet-card">
              <div className="fleet-card-top">
                <Machine asset={a} />
                <Badge tone={st.tone} dot>{st.label}</Badge>
                {a.tonnes >= 1 && <span className="fleet-tonnes num">{a.tonnes}<small>t</small></span>}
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
  const [edit, setEdit] = useState(false)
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
  const majorDue = /due/i.test(a.major10 || '')
  const used = s.jobs.some((j) => j.assetId === a.id)
  const removeIt = async () => {
    if (!window.confirm(`Remove ${a.name} from the fleet?`)) return
    if (await s.removeAsset(a.id, `${a.name} removed from the fleet`)) { s.notify(`${a.name} removed`); go('fleet') }
  }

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
        <button className="btn" onClick={() => setEdit(true)}><Pencil size={16} />Edit</button>
        <button className="btn primary" onClick={() => setSvc(true)}><Wrench size={16} />Log service</button>
      </PageHead>

      {a.status === 'workshop' && <div style={{ marginBottom: 16 }}><Alert tone="red">In the workshop. The dispatch board blocks this machine until it’s marked available.</Alert></div>}

      <div className="grid g-main fleet-main">
        <div className="stack" style={{ gap: 16 }}>
          <Card title="Details and compliance">
            <div className="card-body">
              <dl className="kv fleet-kv">
                <dt>Year</dt><dd>{a.year || <span className="muted">Not set</span>}</dd>
                <dt>Registration</dt><dd>{a.rego || a.regoExpiry ? <span className="fleet-dd">{a.rego} <ExpiryBadge date={a.regoExpiry} /></span> : <span className="rec-miss">Not entered</span>}</dd>
                <dt>Plant item registration</dt><dd>{a.plantRegExpiry ? <span className="fleet-dd">{a.plantReg} <ExpiryBadge date={a.plantRegExpiry} /></span> : <span className="muted">Not required</span>}</dd>
                <dt>Annual inspection</dt><dd>{a.annualDue ? <span className="fleet-dd">Last {fmtYear(a.annual)}, next {fmtYear(a.annualDue)} <ExpiryBadge date={a.annualDue} /></span> : <span className="rec-miss">Not entered</span>}</dd>
                <dt>CraneSafe</dt><dd>{a.craneSafe ? <span className="fleet-dd">{fmtYear(a.craneSafe)} <ExpiryBadge date={a.craneSafe} /></span> : <span className="muted">Not applicable</span>}</dd>
                <dt>10-year major inspection</dt><dd>{majorDue ? <span className="fleet-dd">{a.major10.replace(/ ?\(due\)/, '')} <Badge tone="amber">Due</Badge></span> : a.major10 || <span className="muted">Not set</span>}</dd>
                <dt>Hour meter</dt><dd className="num">{(a.hours || 0).toLocaleString('en-AU')} h</dd>
                <dt>Next service</dt><dd className="num">{a.nextService ? `${a.nextService.toLocaleString('en-AU')} h` : <span className="muted">Not set</span>}</dd>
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
              <div className="fleet-hero-sil fleet-hero-3d"><Machine asset={a} spin="drag" /><span className="small muted fleet-hero-hint">Drag to turn</span></div>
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
      {!used && <p style={{ marginTop: 16 }}><button className="btn ghost danger sm" onClick={removeIt}><Trash2 size={14} />Remove this machine</button></p>}
      {svc && <ServiceModal asset={a} onClose={() => setSvc(false)} />}
      {edit && <AssetForm asset={a} onClose={() => setEdit(false)} />}
    </>
  )
}

function ServiceModal({ asset, onClose }) {
  const s = useStore()
  const [hours, setHours] = useState(String(asset.hours || 0))
  const [next, setNext] = useState(String(Math.max(asset.nextService || 0, asset.hours || 0) + SERVICE_INTERVAL))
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
      <div className="small muted row" style={{ gap: 6 }}><CalendarClock size={14} />The next service defaults to {SERVICE_INTERVAL} hours on. Change it to suit the machine.</div>
    </Modal>
  )
}
