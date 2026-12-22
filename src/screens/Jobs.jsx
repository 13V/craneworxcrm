import { useMemo, useState } from 'react'
import { Plus, Search, Truck, MessageSquare, Smartphone, XCircle, Phone, MapPin, FileCheck2, RotateCcw, ArrowRight } from 'lucide-react'
import { useStore, go, sendResult } from '../store.jsx'
import { company, ticketTypes, TODAY } from '../data.js'
import { money, fmtDay, fmtLong, dayLabel, time12, daysUntil, priceEstimate, priceDocket, docketHours, checkAllocation, ticketOf, statusMeta, depositHeld, stripeUrl } from '../logic.js'
import { PageHead, Card, Badge, StatusBadge, ExpiryBadge, Alert, Modal, Field, Empty, Avatar, Views, SortTh, sortRows, Pager, Photos } from '../ui.jsx'
import Allocate from '../Allocate.jsx'
import NewJob from '../NewJob.jsx'
import './Jobs.css'

const tel = (p = '') => 'tel:' + p.replace(/\s/g, '')
const ACTIVE = ['booked', 'confirmed', 'onsite']
const DONE = ['completed', 'invoiced', 'paid']

export function jobValue(job, asset) {
  if (job.docket && asset) return priceDocket(job, asset)
  return priceEstimate({ asset, estHours: job.estHours, travel: job.travel || 0, dogman: !!job.dogmanId, date: job.date, start: job.start })
}

export default function Jobs({ page, param }) {
  if (page === 'job' && param) return <JobDetail key={param} id={param} />
  return <JobList />
}

/* ---------------- List ---------------- */

const filters = [
  ['upcoming', 'Upcoming', (j) => ACTIVE.includes(j.status) && j.date >= TODAY],
  ['today', 'Today', (j) => j.date === TODAY && j.status !== 'cancelled'],
  ['needs', 'Needs allocation', (j) => ACTIVE.includes(j.status) && (!j.assetId || !j.operatorId)],
  ['completed', 'Completed', (j) => j.status === 'completed'],
  ['invoiced', 'Invoiced', (j) => ['invoiced', 'paid'].includes(j.status)],
  ['all', 'All', () => true],
]

const PAGE = 25
const STATUSES = ['booked', 'confirmed', 'onsite', 'completed', 'invoiced', 'paid', 'cancelled']

function JobList() {
  const s = useStore()
  const [filter, setFilter] = useState('upcoming')
  const [q, setQ] = useState('')
  const [cust, setCust] = useState('')
  const [crane, setCrane] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState({ key: 'when', dir: 'asc' })
  const [pg, setPg] = useState(0)
  const [adding, setAdding] = useState(false)
  const get = {
    id: (j) => Number(j.id.slice(2)), title: (j) => j.title, when: (j) => j.date + j.start, cust: (j) => s.customer[j.customerId]?.name,
    suburb: (j) => j.suburb, crane: (j) => s.asset[j.assetId]?.name || '~', op: (j) => s.person[j.operatorId]?.name || '~',
    status: (j) => STATUSES.indexOf(j.status), value: (j) => (s.asset[j.assetId] ? jobValue(j, s.asset[j.assetId]).subtotal : -1),
  }
  const rows = useMemo(() => {
    const fn = filters.find((f) => f[0] === filter)[2]
    const t = q.trim().toLowerCase()
    const list = s.jobs.filter(fn)
      .filter((j) => !cust || j.customerId === cust).filter((j) => !crane || j.assetId === crane).filter((j) => !status || j.status === status)
      .filter((j) => !t || [j.id, j.title, j.address, j.suburb, s.customer[j.customerId]?.name, j.po].join(' ').toLowerCase().includes(t))
    return sortRows(list, sort, get)
  }, [s.jobs, s.customer, s.asset, s.person, filter, q, cust, crane, status, sort])
  const counts = Object.fromEntries(filters.map(([k, , fn]) => [k, s.jobs.filter(fn).length]))
  const total = rows.reduce((t, j) => t + jobValue(j, s.asset[j.assetId]).subtotal, 0)
  const pageRows = rows.slice(pg * PAGE, (pg + 1) * PAGE)
  const reset = (f) => (v) => { f(v); setPg(0) }
  const pickView = (v) => { setFilter(v); setPg(0); setSort({ key: 'when', dir: ['completed', 'invoiced', 'all'].includes(v) ? 'desc' : 'asc' }) }
  const narrowed = cust || crane || status || q

  return (
    <>
      <PageHead title="Jobs" sub="Every lift from booking to paid.">
        <button className="btn hide-phone" onClick={() => go('quote', 'new')}>New quote</button>
        <button className="btn primary" onClick={() => setAdding(true)}><Plus size={15} />New job</button>
      </PageHead>
      {adding && <NewJob onClose={() => setAdding(false)} onBooked={(id) => go('job', id)} />}
      <Views label="Saved views" value={filter} onChange={pickView} options={filters.map(([k, l]) => [k, l, counts[k]])} />
      <Card className="dg-card">
        <div className="dg-tools">
          <label className="dg-search">
            <Search size={14} />
            <input className="input" type="search" value={q} onChange={(e) => reset(setQ)(e.target.value)} placeholder="Search job, customer, suburb, PO" aria-label="Search jobs" />
          </label>
          <select className="input dg-sel" value={cust} onChange={(e) => reset(setCust)(e.target.value)} aria-label="Customer">
            <option value="">Customer: All</option>
            {[...s.customers].sort((a, b) => a.name.localeCompare(b.name)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select className="input dg-sel" value={crane} onChange={(e) => reset(setCrane)(e.target.value)} aria-label="Crane">
            <option value="">Crane: All</option>
            {s.assets.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <select className="input dg-sel hide-phone" value={status} onChange={(e) => reset(setStatus)(e.target.value)} aria-label="Status">
            <option value="">Status: All</option>
            {STATUSES.map((x) => <option key={x} value={x}>{statusMeta[x]?.label || x}</option>)}
          </select>
          {narrowed && <button className="btn sm ghost" onClick={() => { setQ(''); setCust(''); setCrane(''); setStatus(''); setPg(0) }}>Clear</button>}
          <div className="grow" />
          <span className="dg-sum small muted num">{rows.length} job{rows.length === 1 ? '' : 's'}, {money(total)} ex GST</span>
        </div>
        {rows.length === 0 ? <Empty>{s.jobs.length ? 'No jobs match. Try another view or clear the filters.' : 'No jobs yet. Book one with New job, or mark a quote as accepted.'}</Empty> : (
          <div className="scroll"><table className="dg tbl-stack jobs-tbl">
            <thead><tr>
              <SortTh k="id" sort={sort} setSort={setSort}>Job #</SortTh>
              <SortTh k="title" sort={sort} setSort={setSort}>Description</SortTh>
              <SortTh k="when" sort={sort} setSort={setSort}>Date</SortTh>
              <SortTh k="cust" sort={sort} setSort={setSort}>Customer</SortTh>
              <SortTh k="suburb" sort={sort} setSort={setSort}>Suburb</SortTh>
              <SortTh k="crane" sort={sort} setSort={setSort}>Crane</SortTh>
              <SortTh k="op" sort={sort} setSort={setSort}>Operator</SortTh>
              <SortTh k="status" sort={sort} setSort={setSort}>Status</SortTh>
              <SortTh k="value" sort={sort} setSort={setSort} className="r">Est. value</SortTh>
            </tr></thead>
            <tbody>
              {pageRows.map((j) => {
                const a = s.asset[j.assetId], op = s.person[j.operatorId], v = jobValue(j, a)
                return (
                  <tr key={j.id} className="click" onClick={() => go('job', j.id)}>
                    <td className="hide-s"><a href={`#job-${j.id}`} className="dg-link num" onClick={(e) => e.stopPropagation()}>{j.id}</a></td>
                    <td className="dg-main"><a href={`#job-${j.id}`} className="jobs-title" onClick={(e) => e.stopPropagation()}>{j.title}</a></td>
                    <td className="sub"><span className="jobs-when">{dayLabel(j.date)}, {time12(j.start)}</span><span className="only-phone">, {j.suburb}</span></td>
                    <td className="hide-s dg-clip">{s.customer[j.customerId]?.name}</td>
                    <td className="hide-s">{j.suburb}</td>
                    <td className="sub">{a ? a.name : <Badge tone="amber">Needs a crane</Badge>}<span className="only-phone">{op ? `, ${op.name}` : a ? ', no operator' : ''}</span></td>
                    <td className="hide-s">{op ? op.name : <span className="muted">Not allocated</span>}</td>
                    <td className="hide-s"><StatusBadge status={j.status} /></td>
                    <td className="r"><div className="jobs-val num">{a ? money(v.subtotal) : <span className="muted">Not priced</span>}</div><div className="only-phone jobs-val-badge"><StatusBadge status={j.status} /></div></td>
                  </tr>
                )
              })}
            </tbody>
          </table></div>
        )}
        {rows.length > 0 && <Pager page={pg} size={PAGE} total={rows.length} onPage={setPg} />}
      </Card>
    </>
  )
}

/* ---------------- Detail ---------------- */

const liftLevels = [
  ['Level 1', 'Routine lift', 'Simple, repeat lifts well inside the chart. Covered by the operator’s assessment, the SWMS and a Take 5.'],
  ['Level 2', 'Standard lift', 'Needs a written lift plan: crane set-up, load chart check at the working radius, rigging and exclusion zone.'],
  ['Level 3', 'Complex or critical lift', 'Engineered lift plan signed off before the day: near live HV, over people or buildings, high chart use, tandem or blind lifts.'],
]

const AIRPORT = /CBD|Adelaide$|Mawson Lakes|Parafield|Grenfell|Waymouth/i

function JobDetail({ id }) {
  const s = useStore()
  const job = s.job[id]
  const [modal, setModal] = useState(null)
  const [eta, setEta] = useState(30)
  const [reason, setReason] = useState('Customer postponed')
  const [tab, setTab] = useState('overview')
  const [sending, setSending] = useState(false)
  if (!job) return (
    <>
      <PageHead title="Job not found" crumb={{ href: '#jobs', label: 'Jobs' }} />
      <Card><Empty>We couldn’t find job {id}. <a href="#jobs">Back to jobs</a>.</Empty></Card>
    </>
  )

  const cust = s.customer[job.customerId]
  const contact = cust?.contacts.find((c) => c.name === job.contact) || cust?.contacts[0]
  const asset = s.asset[job.assetId], operator = s.person[job.operatorId], dogman = s.person[job.dogmanId]
  const check = checkAllocation({ job, asset, operator, dogman, jobs: s.jobs })
  const site = cust?.sites.find((st) => st.address === job.address)
  const est = jobValue({ ...job, docket: null }, asset)
  const cancelled = job.status === 'cancelled'
  const soon = daysUntil(job.date) <= 1 && daysUntil(job.date) >= 0

  // Document pack
  const docs = job.docs || {}
  const pastSite = ['onsite', ...DONE].includes(job.status)
  const needsInduction = (job.permits || []).some((p) => /induction/i.test(p)) || /induction/i.test(site?.notes || '')
  const needsAirport = AIRPORT.test(job.suburb) || AIRPORT.test(job.address)
  const powerline = /powerline|HV/i.test((job.siteNotes || '') + (site?.notes || '') + job.title + (job.permits || []).join(' '))
  const pack = [
    { k: 'swms', label: 'SWMS attached', done: !!job.swms, note: 'Safe work method statement for this lift' },
    { k: 'liftPlan', label: `${job.liftPlan || 'Level 1'} lift plan`, done: docs.liftPlan ?? (job.liftPlan === 'Level 1' || !!job.swms), note: job.liftPlan === 'Level 3' ? 'Engineered plan, signed off' : job.liftPlan === 'Level 2' ? 'Written plan sent to the customer' : 'Operator’s assessment on the day' },
    { k: 'take5', label: 'Take 5 on site', done: docs.take5 ?? pastSite, note: 'Done by the operator in the app before the first lift' },
    ...(needsInduction ? [{ k: 'induction', label: 'Site induction', done: docs.induction ?? pastSite, note: 'Customer site induction booked for the crew' }] : []),
    ...(needsAirport ? [{ k: 'airport', label: 'Airport crane check', done: docs.airport ?? (job.permits || []).some((p) => /airport/i.test(p) && !/pending/i.test(p)), note: 'Adelaide or Parafield airport notified for crane height' }] : []),
    { k: 'powerline', label: 'Powerline check', done: docs.powerline ?? pastSite, note: powerline ? 'Overhead lines noted at this site. Spotter and exclusion zone' : 'Look up and live before set-up' },
  ]
  const permits = job.permits || []
  const packTotal = pack.length + permits.length
  const packDone = pack.filter((p) => p.done).length + permits.filter((p) => !/pending/i.test(p)).length

  const togglePack = (item) => {
    if (item.k === 'swms') s.updateJob(job.id, { swms: !job.swms }, `${job.id}: SWMS ${job.swms ? 'removed' : 'attached'}`)
    else s.updateJob(job.id, { docs: { ...docs, [item.k]: !item.done } })
  }
  const togglePermit = (p) => {
    const pending = /pending/i.test(p)
    const next = pending ? p.replace(/\s*\(pending\)/i, '') : `${p} (pending)`
    s.updateJob(job.id, { permits: permits.map((x) => (x === p ? next : x)) }, pending ? `${job.id}: ${next} received` : null)
  }

  // ETA
  const etaAt = (() => { const d = new Date(); d.setMinutes(d.getMinutes() + eta); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` })()
  const etaText = `Hi ${(job.contact || 'there').split(' ')[0]}, your Craneworx crane is on the way. ${operator ? operator.name.split(' ')[0] : 'Our operator'} is bringing the ${asset?.name || 'crane'} to ${job.address}, ETA about ${time12(etaAt)} (${eta} min). Please make sure the set-up area is clear. Any questions call ${company.phone}. Craneworx`
  const sendEta = async () => {
    if (sending) return
    setSending(true)
    const r = await s.sendSms(contact?.phone || '', etaText, job.id)
    setSending(false)
    if (r.ok) {
      const now = new Date(); const t = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      s.updateJob(job.id, { etaSentAt: `${TODAY} ${t}`, eta: etaAt }, `ETA text sent to ${job.contact} (${cust?.name}) for ${job.id}`)
    }
    s.notify(sendResult(r, 'Text', job.contact || 'the customer'), r.ok ? 'ok' : 'err')
    if (r.ok) setModal(null)
  }
  const saveDetails = (patch) => { s.updateJob(job.id, patch, `${job.id} details updated`); s.notify(`${job.id} saved`); setModal(null) }
  const cancel = () => {
    s.updateJob(job.id, { status: 'cancelled', cancelReason: reason, prevStatus: job.status }, `${job.id} cancelled: ${reason}`)
    s.notify(`${job.id} cancelled`); setModal(null)
  }
  const reinstate = () => { s.updateJob(job.id, { status: job.prevStatus || 'booked', cancelReason: null }, `${job.id} reinstated`); s.notify(`${job.id} back on the board`) }

  // Timeline
  const inv = s.invoices.find((i) => i.id === job.invoiceId)
  const d = job.docket
  const timeline = [
    { t: job.quoteId ? `${job.acceptedOnline ? 'Accepted online' : 'Booked'} from quote ${job.quoteId}` : 'Job booked', done: true, href: job.quoteId ? `#quote-${job.quoteId}` : null },
    { t: asset && operator ? `Allocated: ${asset.name}, ${operator.name}${dogman ? ` and ${dogman.name}` : ''}` : 'Crane and crew allocated', done: !!(asset && operator) },
    { t: 'ETA text sent to the customer', done: !!job.etaSentAt || pastSite, at: job.etaSentAt ? time12(job.etaSentAt.slice(11)) : null },
    { t: 'Arrived on site', done: !!(job.live?.arrived || d?.start), at: job.live?.arrived ? time12(job.live.arrived) : d?.start ? time12(d.start) : null },
    { t: d ? `Docket signed by ${d.signedBy}` : 'Docket signed on the phone', done: !!d?.signedBy, at: d?.signedAt ? `${dayLabel(d.signedAt)} ${time12(d.signedAt.slice(11))}` : null },
    { t: inv ? `Invoiced (${inv.id})${inv.xero ? ', sent to Xero' : ''}` : 'Invoiced', done: !!inv || ['invoiced', 'paid'].includes(job.status), at: inv ? fmtDay(inv.issued) : null },
    { t: 'Paid', done: job.status === 'paid' },
  ]

  const log = s.activity.filter((x) => x.text.includes(job.id)).sort((x, y) => (x.at < y.at ? 1 : -1))
  const tabs = [['overview', 'Overview'], ['crew', 'Crane & crew'], ['lift', 'Load & lift'], ['docket', 'Docket'], ['docs', `Documents ${packDone}/${packTotal}`], ['activity', 'Activity']]

  const detailsCard = (
    <Card title="Site and contact" action={!cancelled && <button className="btn sm" onClick={() => setModal('edit')}>Edit</button>}>
      <div className="card-body">
        <dl className="kv">
          <dt>Site</dt><dd><MapPin size={13} className="jobs-ic" />{job.address}</dd>
          {(job.siteNotes || site?.notes) && <><dt>Site notes</dt><dd className="jobs-note">{job.siteNotes || site.notes}</dd></>}
          <dt>Contact</dt><dd>{job.contact}{contact?.phone && <>, <a className="jobs-tel" href={tel(contact.phone)}><Phone size={13} />{contact.phone}</a></>}</dd>
          <dt>Customer</dt><dd><a href={`#customer-${job.customerId}`}>{cust?.name}</a></dd>
          <dt>PO</dt><dd>{job.po || <span className="muted">None yet</span>}</dd>
          <dt>Load</dt><dd>{job.load?.desc || 'Not described'}{job.load?.weight ? `, ${(job.load.weight / 1000).toFixed(1)}t` : ''}{job.load?.radius ? ` at ${job.load.radius} m` : ''}</dd>
        </dl>
      </div>
    </Card>
  )

  const crewCard = (
    <Card title="Crane and crew" action={!cancelled && <button className="btn sm" onClick={() => setModal('alloc')}>Change</button>}>
      <div className="list">
        <CrewRow label="Crane" empty="No crane allocated">
          {asset && <><a href={`#asset-${asset.id}`} className="jobs-strong">{asset.name}</a><div className="small muted">{asset.type}, {asset.tonnes >= 1 ? `${asset.tonnes}t` : 'platform'}{asset.rego ? `, ${asset.rego}` : ''}</div></>}
        </CrewRow>
        <CrewRow label="Operator" empty="No operator allocated" person={operator}>
          {operator && <>
            <a href={`#person-${operator.id}`} className="jobs-strong">{operator.name}</a>
            <div className="jobs-tix">
              {(asset?.needs || []).map((t) => { const tk = ticketOf(operator, t); return tk ? <ExpiryBadge key={t} date={tk.exp} prefix={`${ticketTypes[t].short}: `} /> : <Badge key={t} tone="red">No {ticketTypes[t].short} licence</Badge> })}
              {!asset && <span className="small muted">Pick a crane to check licences</span>}
            </div>
          </>}
        </CrewRow>
        <CrewRow label="Dogman" empty="No dogman on this job" person={dogman}>
          {dogman && <>
            <a href={`#person-${dogman.id}`} className="jobs-strong">{dogman.name}</a>
            <div className="jobs-tix">
              {ticketOf(dogman, 'DG') ? <ExpiryBadge date={ticketOf(dogman, 'DG').exp} prefix="DG: " /> : <Badge tone="red">No dogging ticket</Badge>}
              {ticketOf(dogman, 'FA') && <ExpiryBadge date={ticketOf(dogman, 'FA').exp} prefix="First aid: " />}
            </div>
          </>}
        </CrewRow>
      </div>
      {!cancelled && (check.blocks.length > 0 || check.warnings.length > 0 || (asset && operator)) && (
        <div className="card-body stack jobs-checks">
          {check.blocks.map((b) => <Alert key={b} tone="red"><b>Problem:</b> {b}</Alert>)}
          {check.warnings.map((w) => <Alert key={w} tone="amber">{w}</Alert>)}
          {check.ok && check.warnings.length === 0 && asset && operator && <Alert tone="green">Licences, inspections and times all check out.</Alert>}
        </div>
      )}
    </Card>
  )

  const liftCard = (
    <Card title="Load and lift">
      <div className="card-body stack">
        <dl className="kv">
          <dt>Load</dt><dd>{job.load?.desc || 'Not described'}</dd>
          <dt>Weight</dt><dd className="num">{job.load?.weight ? `${job.load.weight.toLocaleString('en-AU')} kg (${(job.load.weight / 1000).toFixed(1)}t)` : '—'}</dd>
          <dt>Radius</dt><dd className="num">{job.load?.radius ? `${job.load.radius} m` : '—'}</dd>
          <dt>Lift plan</dt><dd>{job.liftPlan || 'Level 1'}</dd>
        </dl>
        <div className="jobs-levels" aria-label="CICA lift plan levels">
          {liftLevels.map(([lv, name, text]) => (
            <div key={lv} className={`jobs-level${(job.liftPlan || 'Level 1') === lv ? ' on' : ''}`}>
              <div className="jobs-level-h"><b>{lv}</b>, {name}</div>
              <div className="small">{text}</div>
            </div>
          ))}
        </div>
        <div className="small muted">Lift plan levels follow the CICA (Crane Industry Council of Australia) approach.</div>
      </div>
    </Card>
  )

  const docketCard = (
    <Card title="Docket" action={d && <Badge tone="green">Signed</Badge>}>
      {d ? <Docket job={job} asset={asset} /> : (
        <div className="card-body">
          <Empty>
            <FileCheck2 size={24} className="jobs-empty-ic" />
            <div>Waiting for the operator’s docket.</div>
            <div className="small">The operator fills in times and gets the customer’s signature on the phone. It lands here priced and ready to invoice.</div>
            <a className="btn sm jobs-empty-btn" href={`#operator-${job.id}`}>See it in the operator app<ArrowRight size={14} /></a>
          </Empty>
        </div>
      )}
    </Card>
  )

  const docsCard = (
    <Card title="Document pack" action={<span className="small muted num">{packDone} of {packTotal}</span>}>
      <div className="card-body jobs-pack-bar"><div className="bar"><i style={{ width: `${packTotal ? (packDone / packTotal) * 100 : 0}%` }} /></div></div>
      <div className="list">
        {pack.map((p) => (
          <label key={p.k} className="jobs-check">
            <input type="checkbox" checked={!!p.done} onChange={() => togglePack(p)} disabled={cancelled} />
            <span><b>{p.label}</b><span className="small muted">{p.note}</span></span>
          </label>
        ))}
        {permits.map((p) => {
          const pending = /pending/i.test(p)
          return (
            <label key={p} className="jobs-check">
              <input type="checkbox" checked={!pending} onChange={() => togglePermit(p)} disabled={cancelled} />
              <span><b>{p.replace(/\s*\(pending\)/i, '')}</b><span className="small muted">{pending ? 'Permit pending, chase before the day' : 'Permit in hand'}</span></span>
              {pending && <Badge tone="amber">Pending</Badge>}
            </label>
          )
        })}
        {permits.length === 0 && <div className="li small muted">No permits needed for this job.</div>}
      </div>
    </Card>
  )

  const progress = (
    <ol className="jobs-tl">
      {timeline.map((e) => (
        <li key={e.t} className={e.done ? 'done' : ''}>
          <i aria-hidden="true" />
          <div>
            {e.href ? <a href={e.href}>{e.t}</a> : <span>{e.t}</span>}
            {e.at && <span className="small muted">, {e.at}</span>}
          </div>
        </li>
      ))}
    </ol>
  )

  return (
    <>
      <PageHead crumb={{ href: '#jobs', label: 'Jobs' }} eyebrow={job.id} title={job.title} badge={<StatusBadge status={job.status} />}
        sub={<><a href={`#customer-${job.customerId}`}>{cust?.name}</a>, {job.suburb}, {fmtLong(job.date)} at {time12(job.start)}</>}>
        {!cancelled && <button className="btn primary" onClick={() => setModal('alloc')}><Truck size={15} />{asset && operator ? 'Change allocation' : 'Allocate'}</button>}
        {!cancelled && !DONE.includes(job.status) && <button className="btn" onClick={() => setModal('eta')}><MessageSquare size={15} />Send ETA text</button>}
        <a className="btn hide-phone" href={`#operator-${job.id}`}><Smartphone size={15} />Operator view</a>
        {!cancelled && !DONE.includes(job.status) && <button className="btn ghost danger" onClick={() => setModal('cancel')}><XCircle size={15} />Cancel</button>}
        {cancelled && <button className="btn" onClick={reinstate}><RotateCcw size={15} />Reinstate job</button>}
      </PageHead>

      {cancelled && <div className="rec-alert"><Alert tone="red">Cancelled{job.cancelReason ? `: ${job.cancelReason}` : ''}.</Alert></div>}
      {job.deposit && <div className="rec-alert"><Alert tone={cancelled && depositHeld(job.deposit) ? 'amber' : 'green'}>{depositHeld(job.deposit) ? <><b>{money(depositHeld(job.deposit), true)} deposit held.</b> {cancelled ? 'This job is cancelled. Refund it in Stripe if your terms say so.' : 'It comes off the invoice automatically.'}</> : 'The deposit was refunded.'} <a href={stripeUrl(job.deposit)} target="_blank" rel="noreferrer">Open in Stripe</a></Alert></div>}
      {job.notes && <div className="rec-alert"><Alert tone="blue">{job.notes}</Alert></div>}

      <div className="rec-tabs" role="tablist" aria-label="Job sections">
        {tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
      </div>

      <div className="rec-grid">
        <div className="stack rec-body">
          {tab === 'overview' && <>{detailsCard}{crewCard}</>}
          {tab === 'crew' && crewCard}
          {tab === 'lift' && liftCard}
          {tab === 'docket' && docketCard}
          {tab === 'docs' && docsCard}
          {tab === 'activity' && (
            <Card title="Activity">
              {log.length === 0 ? <div className="card-body small muted">No changes logged for {job.id} yet. Allocations, ETA texts, dockets and invoices show here.</div> : (
                <table className="dg">
                  <thead><tr><th>When</th><th>What happened</th><th>By</th></tr></thead>
                  <tbody>{log.map((x, i) => <tr key={i}><td className="num nowrap">{dayLabel(x.at)}, {time12(x.at.slice(11, 16))}</td><td>{x.text}</td><td className="muted">{x.by}</td></tr>)}</tbody>
                </table>
              )}
              <div className="card-head rec-sub"><h2>Progress</h2></div>
              {progress}
            </Card>
          )}
        </div>

        <aside className="stack rec-side">
          <Card title="Job summary">
            <dl className="rec-kv">
              <dt>Status</dt><dd><StatusBadge status={job.status} /></dd>
              <dt>Date</dt><dd>{dayLabel(job.date)}, {fmtDay(job.date)}</dd>
              <dt>Start</dt><dd className="num">{time12(job.start)}, {job.estHours} hrs on site</dd>
              <dt>Travel</dt><dd className="num">{job.travel || 0} hrs yard to yard</dd>
              <dt>Crane</dt><dd>{asset ? <a href={`#asset-${asset.id}`}>{asset.name}</a> : <span className="rec-miss">Not allocated</span>}</dd>
              <dt>Operator</dt><dd>{operator ? <a href={`#person-${operator.id}`}>{operator.name}</a> : <span className="rec-miss">Not allocated</span>}</dd>
              <dt>Dogman</dt><dd>{dogman ? <a href={`#person-${dogman.id}`}>{dogman.name}</a> : <span className="muted">None</span>}</dd>
              <dt>Lift plan</dt><dd>{job.liftPlan || 'Level 1'}</dd>
              <dt>Documents</dt><dd className="num">{packDone} of {packTotal} done</dd>
              <dt>Est. value</dt><dd className="num rec-val">{asset ? <>{money(est.subtotal)} <span className="muted">ex GST</span></> : <span className="muted">Not priced</span>}</dd>
            </dl>
          </Card>
          {tab !== 'activity' && <Card title="Progress" action={<button className="btn sm ghost" onClick={() => setTab('activity')}>Activity</button>}>{progress}</Card>}
        </aside>
      </div>

      {modal === 'edit' && <EditJob job={job} cust={cust} onClose={() => setModal(null)} onSave={saveDetails} />}
      {modal === 'alloc' && <Allocate job={job} title={asset && operator ? 'Change allocation' : 'Allocate job'} onClose={() => setModal(null)} />}
      {modal === 'eta' && (
        <Modal title="Send ETA text" onClose={() => setModal(null)}
          foot={<><button className="btn" onClick={() => setModal(null)}>Cancel</button><button className="btn primary" disabled={sending || !s.links?.sms} onClick={sendEta}><MessageSquare size={16} />{sending ? 'Sending…' : 'Send text'}</button></>}>
          <div className="small muted">To {job.contact}{contact?.phone ? `, ${contact.phone}` : ''} ({cust?.name})</div>
          <Field label="Arriving in">
            <div className="chips">{[15, 30, 45, 60].map((m) => <button key={m} className={`chip${eta === m ? ' on' : ''}`} onClick={() => setEta(m)}>{m} min</button>)}</div>
          </Field>
          <div className="jobs-sms">{etaText}</div>
          {!s.links?.sms && <Alert tone="amber"><b>SMS isn’t connected yet.</b> Set it up in <a href="#settings">Settings</a> to send texts from here. Until then, call {job.contact} on {contact?.phone || 'their number'}.</Alert>}
        </Modal>
      )}
      {modal === 'cancel' && (
        <Modal title={`Cancel ${job.id}?`} onClose={() => setModal(null)}
          foot={<><button className="btn" onClick={() => setModal(null)}>Keep job</button><button className="btn primary" onClick={cancel}>Cancel job</button></>}>
          <div>{job.title} for {cust?.name}, {fmtLong(job.date)} at {time12(job.start)}.</div>
          <Field label="Reason">
            <select className="input" value={reason} onChange={(e) => setReason(e.target.value)}>
              {['Customer postponed', 'Weather', 'Site not ready', 'Customer went elsewhere', 'Booked in error'].map((r) => <option key={r}>{r}</option>)}
            </select>
          </Field>
          {soon && <Alert tone="amber">This job is within 24 hours. Your terms allow the full minimum charge.</Alert>}
          {depositHeld(job.deposit) > 0 && <Alert tone="amber">A {money(depositHeld(job.deposit), true)} deposit is held. Cancelling here doesn’t refund it. Do that in Stripe if your terms say so.</Alert>}
          {(asset || operator) && <div className="small muted">The crane and crew will be freed up on the dispatch board.</div>}
        </Modal>
      )}
    </>
  )
}

function EditJob({ job, cust, onClose, onSave }) {
  const [f, setF] = useState({ title: job.title || '', address: job.address || '', suburb: job.suburb || '', contact: job.contact || '', po: job.po || '',
    travel: job.travel || 0, liftPlan: job.liftPlan || 'Level 1', siteNotes: job.siteNotes || '', permits: (job.permits || []).join('\n') })
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const save = () => onSave({ ...f, title: f.title.trim(), travel: Number(f.travel) || 0, permits: f.permits.split('\n').map((x) => x.trim()).filter(Boolean) })
  return (
    <Modal title={`Edit ${job.id}`} onClose={onClose}
      foot={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!f.title.trim()} onClick={save}>Save</button></>}>
      <Field label="Job title"><input className="input" value={f.title} onChange={set('title')} /></Field>
      <div className="form-grid">
        <Field label="Site address"><input className="input" value={f.address} onChange={set('address')} /></Field>
        <Field label="Suburb"><input className="input" value={f.suburb} onChange={set('suburb')} /></Field>
        <Field label="Site contact">
          {cust?.contacts.length ? <select className="input" value={f.contact} onChange={set('contact')}>{!cust.contacts.some((c) => c.name === f.contact) && <option value={f.contact}>{f.contact}</option>}{cust.contacts.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}</select>
            : <input className="input" value={f.contact} onChange={set('contact')} />}
        </Field>
        <Field label="Customer PO"><input className="input" value={f.po} onChange={set('po')} /></Field>
        <Field label="Travel hours (yard to yard)"><input className="input" type="number" min="0" step="0.25" value={f.travel} onChange={set('travel')} /></Field>
        <Field label="Lift plan"><select className="input" value={f.liftPlan} onChange={set('liftPlan')}>{['Level 1', 'Level 2', 'Level 3'].map((l) => <option key={l}>{l}</option>)}</select></Field>
      </div>
      <Field label="Site notes for the crew"><textarea className="input" value={f.siteNotes} onChange={set('siteNotes')} /></Field>
      <Field label="Permits, one per line. Add “(pending)” to any not yet received"><textarea className="input" value={f.permits} onChange={set('permits')} /></Field>
    </Modal>
  )
}

function CrewRow({ label, empty, person, children }) {
  const has = Array.isArray(children) ? children.some(Boolean) : !!children
  return (
    <div className="li jobs-crew">
      {person ? <Avatar name={person.name} /> : <span className="jobs-crew-ic">{label === 'Crane' ? <Truck size={16} /> : <Avatar name="?" />}</span>}
      <div className="grow">
        <div className="small muted">{label}</div>
        {has ? children : <div className="muted">{empty}</div>}
      </div>
    </div>
  )
}

function Docket({ job, asset }) {
  const d = job.docket
  const p = asset ? priceDocket(job, asset) : null
  const hrs = docketHours(d)
  return (
    <div className="card-body stack">
      <div className="grid g4 jobs-dk-stats">
        <div><span className="small muted">Start</span><b className="num">{time12(d.start)}</b></div>
        <div><span className="small muted">Finish</span><b className="num">{time12(d.finish)}</b></div>
        <div><span className="small muted">Breaks</span><b className="num">{d.breaks || 0} min</b></div>
        <div><span className="small muted">On site</span><b className="num">{hrs.toFixed(2)} hrs</b></div>
      </div>
      <dl className="kv">
        <dt>Travel</dt><dd className="num">{d.travelOut || 0} hrs out, {d.travelBack || 0} hrs back</dd>
        <dt>Signed by</dt><dd>{d.signedBy}{d.signedAt && <span className="muted">, {dayLabel(d.signedAt)} {time12(d.signedAt.slice(11))}</span>}</dd>
        <dt>Photos</dt><dd>{d.photos || 0} from site</dd>
        {d.notes && <><dt>Notes</dt><dd className="jobs-note">{d.notes}</dd></>}
      </dl>
      <Photos paths={d.photoPaths} />
      {d.signature && <img src={d.signature} alt={`Signature of ${d.signedBy}`} className="bill-sig" />}
      {p && (
        <div className="jobs-lines">
          <div className="small muted">Invoice lines from the docket and rate card</div>
          <table>
            <tbody>
              {p.lines.map((l) => (
                <tr key={l.label}>
                  <td>{l.label}<div className="small muted num">{l.unit ? `${+l.qty.toFixed(2)} ${l.unit} × ${money(l.rate, true)}` : 'At cost'}{l.note ? `, ${l.note}` : ''}</div></td>
                  <td className="r num">{money(l.amount, true)}</td>
                </tr>
              ))}
              <tr><td className="muted">Subtotal</td><td className="r num">{money(p.subtotal, true)}</td></tr>
              <tr><td className="muted">GST</td><td className="r num">{money(p.gst, true)}</td></tr>
              <tr className="jobs-total"><td>Total inc GST</td><td className="r num">{money(p.total, true)}</td></tr>
            </tbody>
          </table>
          {job.status === 'completed' && <a className="btn sm" href="#billing">Invoice this in Dockets & invoices<ArrowRight size={14} /></a>}
        </div>
      )}
    </div>
  )
}
