import { useMemo, useRef, useState } from 'react'
import { Plus, ChevronLeft, ChevronRight, Move, Moon, AlertTriangle, CalendarX, Truck, Users, Hand, Lock } from 'lucide-react'
import { useStore, go } from '../store.jsx'
import { TODAY, ymd, ticketTypes } from '../data.js'
import { parseDay, fmtDay, time12, toMin, expiryState, checkAllocation, loadingFor, initials } from '../logic.js'
import { holidayOn } from '../holidays.js'
import { PageHead, Badge, StatusBadge, Avatar, Alert, Modal, Seg } from '../ui.jsx'
import Allocate from '../Allocate.jsx'
import NewJob from '../NewJob.jsx'
import './Board.css'

const addDays = (s, n) => { const d = parseDay(s); d.setDate(d.getDate() + n); return ymd(d) }
// Monday of the working week. On a Sunday the board opens on the week ahead.
const weekStartFor = (s) => { const dow = parseDay(s).getDay(); return addDays(s, dow === 0 ? 1 : 1 - dow) }
const MOVABLE = ['booked', 'confirmed']
const LEGEND = [['booked', 'Booked'], ['confirmed', 'Confirmed'], ['onsite', 'On site'], ['completed', 'Docket signed'], ['invoiced', 'Invoiced or paid']]
const shortName = (n = '') => n.replace(/ (Pty Ltd|Services|Fabrications|Engineering|Logistics|SA)$/,'').split(' ').slice(0, 2).join(' ')

function assetFlag(a) {
  if (a.status === 'workshop') return { tone: 'red', text: 'Workshop' }
  let worst = null
  for (const [l, d] of [['Annual', a.annualDue], ['Rego', a.regoExpiry], ['CraneSafe', a.craneSafe]]) {
    const e = expiryState(d)
    if (e.state === 'expired') return { tone: 'red', text: `${l} overdue` }
    if (e.state === 'soon' && (!worst || e.days < worst.days)) worst = { tone: 'amber', text: `${l} ${e.days}d`, days: e.days }
  }
  return worst
}
function personFlag(p) {
  let worst = null
  for (const t of p.tickets) {
    if (!t.exp || !ticketTypes[t.t]?.hrw) continue
    const e = expiryState(t.exp)
    if (e.state === 'expired') return { tone: 'red', text: `${ticketTypes[t.t].short} expired` }
    if (e.state === 'soon' && (!worst || e.days < worst.days)) worst = { tone: 'amber', text: `${ticketTypes[t.t].short} ${e.days}d`, days: e.days }
  }
  return worst
}
function hoursTag(j) {
  const dow = parseDay(j.date).getDay()
  if (holidayOn(j.date, j.start)) return 'Public holiday'
  if (dow === 0) return 'Sunday'
  if (dow === 6) return 'Saturday'
  return loadingFor(j.date, j.start).pct ? 'After hours' : null
}

export default function Board() {
  const s = useStore()
  const baseStart = weekStartFor(TODAY)
  const [week, setWeek] = useState(0)
  const [view, setView] = useState('assets')
  const [editing, setEditing] = useState(null)
  const [result, setResult] = useState(null)
  const [over, setOver] = useState(null)
  const [dragging, setDragging] = useState(null)
  const [phoneDay, setPhoneDay] = useState(null)
  const drag = useRef(null)

  const start = addDays(baseStart, week * 7)
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  const live = useMemo(() => s.jobs.filter((j) => j.status !== 'cancelled'), [s.jobs])
  const inWeek = live.filter((j) => days.includes(j.date))
  const unallocAll = live.filter((j) => !j.assetId && j.date >= TODAY).sort((a, b) => (a.date + a.start < b.date + b.start ? -1 : 1))
  const unallocOutside = unallocAll.filter((j) => !days.includes(j.date))

  // The catch-all row only takes up space when something in this week needs it.
  const loose = inWeek.some((j) => (view === 'assets' ? !j.assetId : !j.operatorId))
  const rows = view === 'assets'
    ? [...(loose ? [{ id: 'none', name: 'Unallocated' }] : []), ...s.assets]
    : [...(loose ? [{ id: 'none', name: 'No operator' }] : []), ...s.crew]
  const inCell = (row, d) => inWeek.filter((j) => j.date === d && (view === 'assets'
    ? (row.id === 'none' ? !j.assetId : j.assetId === row.id)
    : (row.id === 'none' ? !j.operatorId : j.operatorId === row.id || j.dogmanId === row.id))).sort((a, b) => toMin(a.start) - toMin(b.start))
  const rowName = (id) => (id === 'none' ? (view === 'assets' ? 'Unallocated' : 'no operator') : view === 'assets' ? s.asset[id]?.name : s.person[id]?.name)

  const weekLabel = `${fmtDay(days[0], { day: 'numeric', month: 'short' })} to ${fmtDay(days[6], { day: 'numeric', month: 'short', year: 'numeric' })}`
  const [adding, setAdding] = useState(false)
  const jumpTo = (date) => { const ws = weekStartFor(date); setWeek(Math.round((parseDay(ws) - parseDay(baseStart)) / 604800000)); setPhoneDay(date) }

  // Drag and drop
  const onDragStart = (e, job, rowId) => {
    const role = view === 'crew' && rowId !== 'none' && job.dogmanId === rowId && job.operatorId !== rowId ? 'dogman' : 'operator'
    drag.current = { id: job.id, role }
    setDragging(job.id)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', job.id)
  }
  const onDragEnd = () => { drag.current = null; setDragging(null); setOver(null) }
  const onDrop = (e, rowId, date) => {
    e.preventDefault()
    setOver(null); setDragging(null)
    const d = drag.current; drag.current = null
    const job = d && s.job[d.id]
    if (!job) return
    const patch = { date }
    if (view === 'assets') patch.assetId = rowId === 'none' ? null : rowId
    else patch[d.role === 'dogman' ? 'dogmanId' : 'operatorId'] = rowId === 'none' ? null : rowId
    const changed = Object.keys(patch).some((k) => (job[k] || null) !== (patch[k] || null))
    if (!changed) return
    const moved = { ...job, ...patch }
    const check = checkAllocation({ job: moved, asset: s.asset[moved.assetId], operator: s.person[moved.operatorId], dogman: s.person[moved.dogmanId], jobs: s.jobs })
    const blocks = [...check.blocks]
    if (date < TODAY) blocks.unshift('That day has already gone. Move it to today or later')
    if (moved.operatorId && moved.operatorId === moved.dogmanId) blocks.unshift(`${s.person[moved.operatorId].name} can't be the operator and the dogman on the same job`)
    const target = `${rowName(rowId)}, ${fmtDay(date)}`
    if (blocks.length) { setResult({ kind: 'block', job, target, blocks, warnings: check.warnings }); return }
    const what = view === 'assets' ? (patch.assetId ? s.asset[patch.assetId].name : 'unallocated') : `${d.role} ${patch[d.role === 'dogman' ? 'dogmanId' : 'operatorId'] ? s.person[patch[d.role === 'dogman' ? 'dogmanId' : 'operatorId']].name : 'removed'}`
    s.updateJob(job.id, patch, `${job.id} moved on the board: ${what}, ${fmtDay(date)} ${time12(job.start)}`)
    if (check.warnings.length) setResult({ kind: 'warn', job, target, warnings: check.warnings })
    else s.notify(`${job.id} moved to ${target}. Licences and times check out`)
  }

  const openJob = (j) => (MOVABLE.includes(j.status) ? setEditing(j) : go('job', j.id))

  const chip = (j, rowId) => {
    const movable = MOVABLE.includes(j.status)
    const op = s.person[j.operatorId], tag = hoursTag(j)
    const asDogman = view === 'crew' && rowId !== 'none' && j.dogmanId === rowId && j.operatorId !== rowId
    return (
      <div key={j.id} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openJob(j) } }} className={`board-chip st-${j.status}${dragging === j.id ? ' dragging' : ''}${movable ? '' : ' locked'}`}
        draggable={movable} onDragStart={(e) => onDragStart(e, j, rowId)} onDragEnd={onDragEnd} onClick={() => openJob(j)}
        title={`${j.id}, ${j.title}, ${s.customer[j.customerId]?.name}, ${j.suburb}${movable ? ', drag to move, click to edit' : ''}`}>
        <span className="board-chip-top">
          <b className="num">{time12(j.start)}</b>
          {view === 'assets'
            ? (op ? <span className="board-ini" title={op.name}>{initials(op.name)}</span> : <span className="board-ini none" title="No operator">?</span>)
            : <span className="board-code">{s.asset[j.assetId]?.code || 'No crane'}</span>}
        </span>
        <span className="board-chip-t">{j.title}</span>
        <span className="board-chip-s">{shortName(s.customer[j.customerId]?.name)}, {j.suburb}</span>
        {(tag || asDogman || j.status === 'onsite' || !movable) && (
          <span className="board-chip-tags">
            {j.status === 'onsite' && <span className="board-tag live">On site</span>}
            {tag && <span className="board-tag ah"><Moon size={10} />{tag}</span>}
            {asDogman && <span className="board-tag">Dogman</span>}
            {!movable && j.status !== 'onsite' && <span className="board-tag"><Lock size={9} />Done</span>}
          </span>
        )}
      </div>
    )
  }

  const rowHead = (row) => {
    if (row.id === 'none') return <div className="board-rh none"><CalendarX size={16} /><div><b>{row.name}</b><span>{view === 'assets' ? 'Needs a crane' : 'Needs an operator'}</span></div></div>
    if (view === 'assets') {
      const f = assetFlag(row)
      return (
        <a className="board-rh" href={`#asset-${row.id}`}>
          <div className="grow">
            <b>{row.name}</b>
            <span>{row.tonnes >= 1 ? `${row.tonnes}t` : 'Platform'}, <span className="mono">{row.rego}</span></span>
            {f && <span className={`board-flag ${f.tone}`}><AlertTriangle size={11} />{f.text}</span>}
          </div>
        </a>
      )
    }
    const f = personFlag(row)
    return (
      <a className="board-rh" href={`#person-${row.id}`}>
        <Avatar name={row.name} />
        <div className="grow">
          <b>{row.name}</b>
          <span>{row.role}</span>
          {f && <span className={`board-flag ${f.tone}`}><AlertTriangle size={11} />{f.text}</span>}
        </div>
      </a>
    )
  }

  // Phone
  const pDay = phoneDay && days.includes(phoneDay) ? phoneDay : days.includes(TODAY) ? TODAY : days[0]
  const dayJobs = inWeek.filter((j) => j.date === pDay && j.assetId).sort((a, b) => toMin(a.start) - toMin(b.start))
  const byAsset = s.assets.map((a) => ({ a, jobs: dayJobs.filter((j) => j.assetId === a.id) }))
  const idle = byAsset.filter((x) => !x.jobs.length)

  const phoneCard = (j, urgent) => {
    const op = s.person[j.operatorId], tag = hoursTag(j), movable = MOVABLE.includes(j.status)
    return (
      <div key={j.id} className={`board-pcard st-${j.status}${urgent ? ' urgent' : ''}`}>
        <div className="spread" style={{ gap: 8 }}>
          <span className="board-pcard-time num">{urgent ? `${fmtDay(j.date)}, ` : ''}{time12(j.start)}<span className="muted">, {j.estHours}h</span></span>
          {j.status === 'onsite' ? <Badge tone="hi" dot>On site</Badge> : <StatusBadge status={j.status} />}
        </div>
        <a href={`#job-${j.id}`} className="board-pcard-t">{j.title}</a>
        <div className="small muted">{s.customer[j.customerId]?.name}, {j.suburb}, <span className="mono">{j.id}</span></div>
        <div className="row small" style={{ gap: 8 }}>
          {op ? <span className="row" style={{ gap: 6 }}><Avatar name={op.name} />{op.name}</span> : <span className="board-pcard-none">No operator</span>}
          {tag && <span className="board-tag ah"><Moon size={10} />{tag}</span>}
        </div>
        {movable
          ? <button className={`btn block ${urgent ? 'primary' : ''}`} onClick={() => setEditing(j)}><Move size={16} />{urgent ? 'Allocate a crane and crew' : 'Move / allocate'}</button>
          : <a className="btn block" href={`#job-${j.id}`}>Open job</a>}
      </div>
    )
  }

  return (
    <div className="board">
      <PageHead title="Schedule" sub={<>Cranes and crew by day. <span className="hide-phone">Drag a job to move it; tickets and clashes are checked.</span></>}>
        <div className="board-weeknav">
          <button className="icon-btn" onClick={() => setWeek((w) => w - 1)} aria-label="Previous week"><ChevronLeft size={18} /></button>
          <button className={`btn${week === 0 ? ' dark' : ''}`} onClick={() => { setWeek(0); setPhoneDay(null) }}>This week</button>
          <button className="icon-btn" onClick={() => setWeek((w) => w + 1)} aria-label="Next week"><ChevronRight size={18} /></button>
        </div>
        <span className="hide-phone"><Seg value={view} onChange={setView} label="Board rows" options={[['assets', <span key="a" className="row" style={{ gap: 6 }}><Truck size={14} />Fleet</span>], ['crew', <span key="c" className="row" style={{ gap: 6 }}><Users size={14} />Crew</span>]]} /></span>
        <button className="btn primary" onClick={() => setAdding(true)}><Plus size={15} />New job</button>
      </PageHead>
      {adding && <NewJob onClose={() => setAdding(false)} onBooked={(id, date) => jumpTo(date)} />}

      <div className="board-week-label"><b>{weekLabel}</b><span className="muted">, {inWeek.length} job{inWeek.length === 1 ? '' : 's'}</span></div>

      {unallocOutside.length > 0 && (
        <div className="board-banner hide-phone">
          <CalendarX size={18} />
          <div className="grow"><b>{unallocOutside.length} job{unallocOutside.length === 1 ? '' : 's'} still need a crane</b> outside this week: {unallocOutside.map((j) => `${j.id} (${fmtDay(j.date)})`).join(', ')}</div>
          <button className="btn sm dark" onClick={() => jumpTo(unallocOutside[0].date)}>Show me</button>
        </div>
      )}

      {/* Desktop grid */}
      <div className="hide-phone">
        <div className="board-hint"><Hand size={15} /><span><b>Drag a job onto a crane</b> or another day to move it. Click a job to edit the crew and times.</span></div>
        <div className="card board-card">
          <div className="scroll">
            <div className="board-grid" style={{ '--rows': rows.length }}>
              <div className="board-corner">{view === 'assets' ? 'Fleet' : 'Crew'}</div>
              {days.map((d) => {
                const n = inWeek.filter((j) => j.date === d).length
                const dow = parseDay(d).getDay(), hol = holidayOn(d)
                return (
                  <div key={d} className={`board-dh${d === TODAY ? ' today' : ''}${dow === 0 || dow === 6 ? ' wkend' : ''}`}>
                    <span>{fmtDay(d, { weekday: 'short' })}</span><b className="num">{parseDay(d).getDate()}</b>
                    {d === TODAY ? <em>Today</em> : n ? <em>{n} job{n === 1 ? '' : 's'}</em> : hol ? null : <em>&nbsp;</em>}
                    {hol && <em className="board-hol" title={hol.from ? `${hol.name}, public holiday from 7pm` : `${hol.name}, public holiday`}>{hol.name}{hol.from ? ', from 7pm' : ''}</em>}
                  </div>
                )
              })}
              {rows.map((row) => (
                <div key={row.id} className={`board-row${row.id === 'none' ? ' none' : ''}${view === 'assets' && row.status === 'workshop' ? ' workshop' : ''}`}>
                  {rowHead(row)}
                  {days.map((d) => {
                    const key = `${row.id}|${d}`
                    const jobs = inCell(row, d)
                    return (
                      <div key={d} className={`board-cell${d === TODAY ? ' today' : ''}${over === key ? ' over' : ''}${d < TODAY ? ' past' : ''}`}
                        onDragOver={(e) => { if (!drag.current) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (over !== key) setOver(key) }}
                        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver((o) => (o === key ? null : o)) }}
                        onDrop={(e) => onDrop(e, row.id, d)}>
                        {jobs.map((j) => chip(j, row.id))}
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="board-legend small muted">
          {LEGEND.map(([k, l]) => <span key={k}><i className={`st-${k}`} />{l}</span>)}
          <span><Moon size={12} />After hours, weekend or public holiday (loading applies)</span>
          <span><span className="board-flag red" style={{ margin: 0 }}><AlertTriangle size={11} />Flag</span>Workshop, inspection or rego issue</span>
        </div>
      </div>

      {/* Phone list */}
      <div className="only-phone">
        <div className="board-strip" role="tablist" aria-label="Day">
          {days.map((d) => {
            const n = inWeek.filter((j) => j.date === d).length
            return (
              <button key={d} role="tab" aria-selected={d === pDay} className={`board-pill${d === pDay ? ' on' : ''}${d === TODAY ? ' today' : ''}`} onClick={() => setPhoneDay(d)}>
                <span>{d === TODAY ? 'Today' : fmtDay(d, { weekday: 'short' })}</span>
                <b className="num">{parseDay(d).getDate()}</b>
                <em>{n ? `${n} job${n === 1 ? '' : 's'}` : 'Free'}</em>
              </button>
            )
          })}
        </div>

        {unallocAll.length > 0 && (
          <section className="board-pinned">
            <div className="board-pinned-h"><CalendarX size={18} /><div><b>{unallocAll.length} job{unallocAll.length === 1 ? '' : 's'} with no crane or crew</b><span>Allocate before the customer rings to check.</span></div></div>
            <div className="stack" style={{ gap: 10 }}>{unallocAll.map((j) => phoneCard(j, true))}</div>
          </section>
        )}

        <h2 className="board-phone-day">{fmtDay(pDay, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
        {dayJobs.length === 0 && <div className="card board-empty">Nothing booked on the fleet this day.</div>}
        {byAsset.filter((x) => x.jobs.length).map(({ a, jobs }) => {
          const f = assetFlag(a)
          return (
            <section key={a.id} className="board-group">
              <div className="board-group-h"><Truck size={16} /><b>{a.name}</b><span className="muted small">{a.tonnes >= 1 ? `${a.tonnes}t` : 'Platform'}</span>{f && <span className={`board-flag ${f.tone}`}>{f.text}</span>}</div>
              <div className="stack" style={{ gap: 10 }}>{jobs.map((j) => phoneCard(j, false))}</div>
            </section>
          )
        })}
        {idle.length > 0 && (
          <div className="board-idle small">
            <b>No jobs:</b> {idle.map(({ a }) => `${a.name}${a.status === 'workshop' ? ' (workshop)' : ''}`).join(', ')}
          </div>
        )}
      </div>

      {editing && <Allocate job={s.job[editing.id] || editing} onClose={() => setEditing(null)} title="Move or allocate" />}

      {result?.kind === 'block' && (
        <Modal title="Can't move this job" onClose={() => setResult(null)}
          foot={<><button className="btn" onClick={() => { const j = result.job; setResult(null); setEditing(j) }}>Open allocation</button><button className="btn primary" onClick={() => setResult(null)}>Leave it where it was</button></>}>
          <div className="board-mv"><b>{result.job.id}, {result.job.title}</b><span className="muted">to {result.target}</span></div>
          {result.blocks.map((b) => <Alert key={b} tone="red"><b>Blocked:</b> {b}</Alert>)}
          {result.warnings.map((w) => <Alert key={w} tone="amber">{w}</Alert>)}
          <p className="small muted" style={{ margin: 0 }}>Nothing was changed. Pick another crane, operator or day.</p>
        </Modal>
      )}
      {result?.kind === 'warn' && (
        <Modal title="Moved, with warnings" onClose={() => setResult(null)}
          foot={<><a className="btn" href={`#job-${result.job.id}`}>Open job</a><button className="btn primary" onClick={() => setResult(null)}>Got it</button></>}>
          <Alert tone="green">{result.job.id}, {result.job.title} moved to {result.target}.</Alert>
          {result.warnings.map((w) => <Alert key={w} tone="amber">{w}</Alert>)}
        </Modal>
      )}
    </div>
  )
}
