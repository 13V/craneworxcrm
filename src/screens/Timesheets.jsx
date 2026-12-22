import { useMemo, useState } from 'react'
import { CheckCircle2, Send } from 'lucide-react'
import { useStore } from '../store.jsx'
import { TODAY } from '../data.js'
import { awardSplit, docketHours, fmtDay, money, time12, toMin } from '../logic.js'
import { holidayOn } from '../holidays.js'
import { PageHead, Card, Badge, Avatar, Modal, Seg, Alert, Stat } from '../ui.jsx'
import { weekOf } from './Fleet.jsx'
import './Timesheets.css'

// Mobile Crane Hiring Award allowances (weekly / per occasion). Review these when the award rates change each July.
const ALLOW = { industry: 63.79, meal: 19.74, fares: 22.41, mealAfter: 9.5 }
const DONE = ['completed', 'invoiced', 'paid']

const fmtH = (n) => (Math.round(n * 100) / 100).toLocaleString('en-AU', { maximumFractionDigits: 2 })
const dash = (n) => (n ? fmtH(n) : '–')

function buildSheet(person, jobs, week) {
  const days = []
  for (const date of week) {
    const js = jobs.filter((j) => j.status !== 'cancelled' && j.date === date && (j.operatorId === person.id || j.dogmanId === person.id))
      .sort((a, b) => a.start.localeCompare(b.start))
    if (!js.length) continue
    let hours = 0, est = false, start = null
    const items = js.map((j) => {
      const actual = DONE.includes(j.status) && j.docket
      const h = actual ? docketHours(j.docket) + (j.docket.travelOut || 0) + (j.docket.travelBack || 0) : j.estHours + (j.travel || 0)
      const st = actual ? j.docket.start : j.start
      if (!start || toMin(st) < toMin(start)) start = st
      hours += h
      if (!actual) est = true
      return { job: j, hours: h, actual, start: st }
    })
    const split = awardSplit(date, start, hours)
    days.push({ date, items, hours, est, start, ...split, meal: hours > ALLOW.mealAfter ? ALLOW.meal : 0, fares: ALLOW.fares })
  }
  const sum = (k) => days.reduce((t, d) => t + d[k], 0)
  const industry = days.length ? ALLOW.industry : 0
  const tot = { hours: sum('hours'), ord: sum('ord'), ot15: sum('ot15'), ot20: sum('ot20'), meal: sum('meal'), fares: sum('fares'), industry,
    estHours: days.reduce((t, d) => t + d.items.filter((i) => !i.actual).reduce((x, i) => x + i.hours, 0), 0) }
  tot.allow = tot.meal + tot.fares + tot.industry
  return { person, days, tot }
}

export default function Timesheets() {
  const s = useStore()
  const [openTs, setOpenTs] = useState({})
  const [offset, setOffset] = useState(0)
  const [exporting, setExporting] = useState(false)
  const week = useMemo(() => weekOf(offset), [offset])
  const hols = week.filter((d) => holidayOn(d)).map((d) => { const h = holidayOn(d); return `${fmtDay(d)} (${h.name}${h.from ? ', from 7pm' : ''})` })
  const sheets = useMemo(() => s.crew.map((p) => buildSheet(p, s.jobs, week)), [s.crew, s.jobs, week])
  const working = sheets.filter((x) => x.days.length)
  const idle = sheets.filter((x) => !x.days.length)
  const crew = ['hours', 'ord', 'ot15', 'ot20', 'allow', 'estHours'].reduce((o, k) => ({ ...o, [k]: working.reduce((t, x) => t + x.tot[k], 0) }), {})
  const approvedWeeks = s.settings.approvedWeeks || {}
  const isApproved = approvedWeeks[week[0]]
  const range = `${fmtDay(week[0], { day: 'numeric', month: 'short' })} to ${fmtDay(week[6], { day: 'numeric', month: 'short' })}`

  const approve = () => {
    s.saveSetting('approvedWeeks', { ...approvedWeeks, [week[0]]: { by: s.me.name, on: TODAY } }, `Timesheets approved for the week of ${range}`)
    s.notify(`Week of ${range} approved`)
  }
  // A spreadsheet file the bookkeeper can key or import into payroll.
  const download = () => {
    const rows = [['Week starting', 'Crew member', 'Role', 'Ordinary hrs', 'Time and a half hrs', 'Double time hrs', 'Total hrs', 'Industry allowance', 'Meal allowance', 'Fares allowance', 'Estimated hrs not yet on a docket']]
    working.forEach(({ person: p, tot }) => rows.push([week[0], p.name, p.role, tot.ord, tot.ot15, tot.ot20, tot.hours, tot.industry, tot.meal, tot.fares, tot.estHours].map((v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v))))
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `craneworx-timesheets-${week[0]}.csv`; a.click()
    URL.revokeObjectURL(a.href)
    s.log(`Timesheets for the week of ${range} downloaded for payroll`)
    setExporting(false)
  }

  return (
    <>
      <PageHead title="Timesheets" sub={`Hours from signed dockets, split under the award. Week of ${range}.`}>
        <Seg label="Week" value={offset} options={[[0, 'This week'], [-1, 'Last week']]} onChange={setOffset} />
      </PageHead>

      <div className="grid g4" style={{ marginBottom: 16 }}>
        <Stat k="Crew hours" v={fmtH(crew.hours)} d={crew.estHours ? `${fmtH(crew.estHours)} still estimated` : 'All from signed dockets'} />
        <Stat k="Ordinary" v={fmtH(crew.ord)} d="Up to 7.6 hrs a weekday" />
        <Stat k="Overtime" v={fmtH(crew.ot15 + crew.ot20)} d={`${fmtH(crew.ot15)} at time and a half, ${fmtH(crew.ot20)} double`} hot={crew.ot15 + crew.ot20 > 0} />
        <Stat k="Allowances" v={money(crew.allow, true)} d="Industry, meal and fares" />
      </div>

      <div className="ts-actions">
        {isApproved ? <Badge tone="green"><CheckCircle2 size={13} />Approved by {isApproved.by}</Badge> : <span className="small muted">{working.length} crew with shifts this week</span>}
        <div className="row">
          <button className="btn" onClick={approve} disabled={isApproved}><CheckCircle2 size={16} />{isApproved ? 'Approved' : 'Approve week'}</button>
          <button className="btn primary" onClick={() => setExporting(true)}><Send size={16} />Export to payroll</button>
        </div>
      </div>

      <div className="stack" style={{ gap: 16 }}>
        {working.map(({ person: p, days, tot }) => (
          <Card key={p.id} className={`ts-card${openTs[p.id] ? ' open' : ''}`}>
            <div className="ts-head">
              <a href={`#person-${p.id}`} className="row nowrap ts-who"><Avatar name={p.name} o={/operator/i.test(p.role)} /><div><div className="ts-name">{p.name}</div><div className="small muted">{p.role}, level {p.level}</div></div></a>
              <div className="ts-tot"><span className="display num">{fmtH(tot.hours)}</span><span className="small muted">hrs</span></div>
            </div>
            <button className="ts-toggle only-phone" aria-expanded={!!openTs[p.id]} onClick={() => setOpenTs((o) => ({ ...o, [p.id]: !o[p.id] }))}>
              <span className="num">Ord {dash(tot.ord)}, ×1.5 {dash(tot.ot15)}, ×2 {dash(tot.ot20)}, {money(tot.allow, true)}</span>
              <span className="ts-toggle-l">{openTs[p.id] ? 'Hide shifts' : `${days.length} shift${days.length === 1 ? '' : 's'}`}</span>
            </button>
            <div className="ts-table" role="table" aria-label={`${p.name} timesheet`}>
              <div className="ts-row ts-th" role="row">
                <span role="columnheader">Day</span><span role="columnheader">Job</span><span role="columnheader" className="r">Hours</span>
                <span role="columnheader" className="r">Ordinary</span><span role="columnheader" className="r">×1.5</span><span role="columnheader" className="r">×2</span><span role="columnheader" className="r">Allowances</span>
              </div>
              {days.map((d) => (
                <div key={d.date} className={`ts-row${d.est ? ' ts-est' : ''}`} role="row">
                  <span className="ts-day" role="cell"><b>{fmtDay(d.date, { weekday: 'short', day: 'numeric' })}</b><span className="small muted">{time12(d.start)}{d.date === TODAY ? ', today' : ''}</span></span>
                  <span className="ts-jobs" role="cell">
                    {d.items.map((i) => (
                      <a key={i.job.id} href={`#job-${i.job.id}`} className="ts-job">{i.job.id}, {i.job.title}<span className="muted">, {i.job.operatorId === p.id ? 'operator' : 'dogman'}, {fmtH(i.hours)} h {i.actual ? 'docket' : 'estimated'}</span></a>
                    ))}
                  </span>
                  <span className="r ts-hours num" role="cell">{fmtH(d.hours)}{d.est && <small> est</small>}</span>
                  <span className="ts-splits"><span className="r num ts-split" role="cell"><i className="ts-lab">Ord </i>{dash(d.ord)}</span>
                  <span className="r num ts-split" role="cell"><i className="ts-lab">×1.5 </i>{dash(d.ot15)}</span>
                  <span className="r num ts-split" role="cell"><i className="ts-lab">×2 </i>{dash(d.ot20)}</span></span>
                  <span className="r num ts-allow" role="cell">{money(d.fares + d.meal, true)}<small className="muted">{d.meal ? 'fares + meal' : 'fares'}</small></span>
                </div>
              ))}
              <div className="ts-row ts-foot" role="row">
                <span className="ts-day" role="cell"><b>Week</b></span>
                <span className="ts-jobs small muted" role="cell">Industry allowance {money(tot.industry, true)}{tot.meal ? `, meal ${money(tot.meal, true)}` : ''}, fares {money(tot.fares, true)}</span>
                <span className="r num ts-hours" role="cell">{fmtH(tot.hours)}</span>
                <span className="ts-splits"><span className="r num ts-split" role="cell"><i className="ts-lab">Ord </i>{dash(tot.ord)}</span>
                <span className="r num ts-split" role="cell"><i className="ts-lab">×1.5 </i>{dash(tot.ot15)}</span>
                <span className="r num ts-split" role="cell"><i className="ts-lab">×2 </i>{dash(tot.ot20)}</span></span>
                <span className="r num ts-allow" role="cell"><b>{money(tot.allow, true)}</b></span>
              </div>
            </div>
          </Card>
        ))}
        {working.length === 0 && <Card pad><span className="muted">No shifts in this week.</span></Card>}
        {idle.length > 0 && <div className="small muted">No shifts this week: {idle.map((x) => x.person.name).join(', ')}.</div>}
      </div>

      <div style={{ marginTop: 16 }}>
        {hols.length > 0 && <div style={{ marginBottom: 10 }}><Alert tone="amber"><b>Public holiday this week:</b> {hols.join(', ')}. Public holiday pay isn’t worked out here, so those shifts are split as if it were a normal day of the week. Adjust them before paying.</Alert></div>}
        <Alert tone="amber">These are simplified Mobile Crane Hiring Award rules and the allowance amounts are fixed figures, not a payroll calculation. Check them against the current award before paying. Weekdays: first 7.6 hours ordinary, next 2 at time and a half, then double time. Saturday: first 2 at time and a half, then double. Sunday: double time. Hours include travel to and from the yard.</Alert>
      </div>

      {exporting && (
        <Modal title="Export to payroll" onClose={() => setExporting(false)}
          foot={<><button className="btn" onClick={() => setExporting(false)}>Close</button><button className="btn primary" disabled={!working.length} onClick={download}><Send size={16} />Download spreadsheet</button></>}>
          <Alert tone="blue">This downloads the week as a spreadsheet (CSV) to key or import into your payroll. There is no direct payroll connection yet.</Alert>
          <div className="small muted">Week of {range}, {working.length} crew{isApproved ? ', approved' : ', not approved yet'}</div>
          <table className="tbl-stack">
            <thead><tr><th>Crew</th><th className="r">Ord</th><th className="r">×1.5</th><th className="r">×2</th><th className="r">Allowances</th></tr></thead>
            <tbody>
              {working.map(({ person: p, tot }) => (
                <tr key={p.id}>
                  <td><b>{p.name}</b></td>
                  <td className="r num hide-s">{dash(tot.ord)}</td><td className="r num hide-s">{dash(tot.ot15)}</td><td className="r num hide-s">{dash(tot.ot20)}</td>
                  <td className="sub only-phone">{fmtH(tot.ord)} ord, {fmtH(tot.ot15)} ×1.5, {fmtH(tot.ot20)} ×2</td>
                  <td className="r num">{money(tot.allow, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Modal>
      )}
    </>
  )
}
