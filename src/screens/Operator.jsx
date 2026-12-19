import { useEffect, useMemo, useRef, useState } from 'react'
import { MapPin, Phone, Truck, HardHat, Camera, ChevronLeft, ChevronRight, CheckCircle2, AlertTriangle,
  MessageSquare, Navigation, Coffee, FileSignature, Weight, FileText, Users, Check, Play, IdCard, ClipboardCheck, LogOut } from 'lucide-react'
import logo from '../assets/logo.webp'
import { useTracking } from '../tracking.js'
import { useStore, go, sendResult } from '../store.jsx'
import { supa } from '../supa.js'
import { docketEmail } from '../emails.js'
import { TODAY, company, preStartItems, ticketTypes } from '../data.js'
import { dayLabel, fmtLong, time12, toMin, docketHours, daysUntil } from '../logic.js'
import { StatusBadge, ExpiryBadge, Avatar, Alert, SignaturePad, Photos } from '../ui.jsx'
import './Operator.css'

const pad = (n) => String(n).padStart(2, '0')
const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}` }
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() }
const fromMin = (m) => { m = ((Math.round(m) % 1440) + 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}` }
const dur = (mins) => { mins = Math.max(0, Math.round(mins)); const h = Math.floor(mins / 60); return h ? `${h}h ${pad(mins % 60)}m` : `${mins}m` }
const first = (name = '') => name.split(' ')[0]
// Phone photos are large. Scale to 1600px on the long side before uploading.
async function shrink(file) {
  try {
    const img = await createImageBitmap(file)
    const k = Math.min(1, 1600 / Math.max(img.width, img.height))
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
    return await new Promise((res) => c.toBlob((b) => res(b || file), 'image/jpeg', 0.82))
  } catch { return file }
}
const mapsUrl = (addr) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr + ', SA')}`
const telUrl = (p = '') => `tel:${p.replace(/\s/g, '')}`

// Pre-start items that stop the crane if they fail. The rest are reported but don't stop work.
const MINOR = new Set([7, 9])
const STEPS = ['Job sheet', 'Pre-start', 'On site', 'Docket']

function useTick(ms = 15000) {
  const [, set] = useState(0)
  useEffect(() => { const t = setInterval(() => set((n) => n + 1), ms); return () => clearInterval(t) }, [ms])
}

export default function Operator({ param }) {
  const s = useStore()
  const paramJob = param ? s.job[param] : null
  // Crew see their own jobs. The office can look at the app as any crew member.
  const [pick, setOpId] = useState(() => (paramJob ? paramJob.operatorId || paramJob.dogmanId : null) || s.crew[0]?.id || '')
  const opId = s.office ? pick : s.me.crew_id || ''
  const scrollRef = useRef(null)

  // Opening a job link straight from the office switches to the person on that job.
  useEffect(() => {
    if (paramJob) {
      const mine = paramJob.operatorId === opId || paramJob.dogmanId === opId
      if (s.office && !mine && (paramJob.operatorId || paramJob.dogmanId)) setOpId(paramJob.operatorId || paramJob.dogmanId)
    }
  }, [param]) // eslint-disable-line react-hooks/exhaustive-deps

  const me = s.person[opId]
  const job = paramJob

  // While one of this person's jobs is under way, their phone shares its location with the office map.
  const underway = !s.office && s.jobs.find((j) => (j.operatorId === opId || j.dogmanId === opId) && j.live?.travelStart && !['completed', 'invoiced', 'paid', 'cancelled'].includes(j.status))
  const tracking = useTracking({ enabled: !!underway, crewId: opId, assetId: underway?.assetId, jobId: underway?.id })

  useEffect(() => { scrollRef.current?.scrollTo?.(0, 0) }, [param, job?.live?.step, job?.status])

  const crew = s.crew

  return (
    <div className="op-wrap">
      {s.office && (
        <aside className="op-note">
          <img src={logo} alt="Craneworx crane hire service" />
          <p className="display op-note-title">This is what {first(me?.name) || 'the crew'} sees on their phone</p>
          <p>Jobs for today and tomorrow, the job sheet, the pre-start check, an on-site timer and a docket the customer signs with a finger. The office sees each step as it happens.</p>
          <p className="op-note-tip">Each crew member signs in with their own login and only sees their own jobs. Add logins in Settings.</p>
          <a className="op-back" href="#today">← Back to the office</a>
        </aside>
      )}

      <div className="op-phone">
        <div className="op-scroll" ref={scrollRef}>
          <header className="op-head">
            {job ? (
              <a className="op-icon" href="#operator" aria-label="Back to my jobs"><ChevronLeft size={24} /></a>
            ) : s.office ? <a className="op-icon op-only-phone" href="#today" aria-label="Back to the office"><ChevronLeft size={24} /></a> : null}
            <img src={logo} alt="Craneworx" className="op-logo" />
            <div className="op-grow" />
            {me && <Avatar name={me.name} o />}
            {!s.office && <button className="op-icon" onClick={s.signOut} aria-label="Sign out" title="Sign out"><LogOut size={20} /></button>}
          </header>

          {tracking !== 'off' && (
            <div className={`op-track${tracking === 'on' ? '' : ' warn'}`} role="status">
              <MapPin size={14} />
              {tracking === 'on' ? `Sharing your location with the office while ${underway?.id || 'this job'} is under way. Keep this app open.`
                : tracking === 'denied' ? 'Location is switched off for this app, so the office can’t see the truck on the map. Allow location in your phone’s settings.'
                  : 'Waiting for a GPS fix…'}
            </div>
          )}
          {job ? (
            <JobFlow key={job.id} job={job} me={me} />
          ) : (
            <MyJobs me={me} opId={opId} setOpId={setOpId} crew={crew} />
          )}
        </div>
        {s.toast && <div className="op-toast" role="status">{s.toast.text}</div>}
      </div>
    </div>
  )
}

/* ---------------- My jobs ---------------- */

function MyJobs({ me, opId, setOpId, crew }) {
  const s = useStore()
  const mine = useMemo(() => s.jobs
    .filter((j) => (j.operatorId === opId || j.dogmanId === opId) && j.status !== 'cancelled')
    .filter((j) => { const d = daysUntil(j.date); return d === 0 || d === 1 })
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)), [s.jobs, opId])
  const groups = [TODAY, ...new Set(mine.map((j) => j.date))].filter((d, i, a) => a.indexOf(d) === i)

  return (
    <div className="op-body">
      {!s.office && !me && <Alert tone="amber">Your login isn’t linked to a crew member yet. Ask the office to link it in Settings.</Alert>}
      {s.office && <label className="op-picker">
        <span>Viewing as</span>
        <select value={opId} onChange={(e) => setOpId(e.target.value)} aria-label="Crew member">
          {crew.map((p) => <option key={p.id} value={p.id}>{p.name}, {p.role}</option>)}
        </select>
      </label>}

      <h1 className="display op-h1">My jobs</h1>
      {groups.map((d) => {
        const list = mine.filter((j) => j.date === d)
        return (
          <section key={d} className="op-group">
            <h2 className="op-day">{dayLabel(d)} <span>{fmtLong(d)}</span></h2>
            {list.length === 0 && <div className="op-empty">No jobs {daysUntil(d) === 0 ? 'today' : 'tomorrow'}. The office will text you if that changes.</div>}
            {list.map((j) => <JobCard key={j.id} j={j} opId={opId} />)}
          </section>
        )
      })}
      {!mine.some((j) => daysUntil(j.date) === 1) && (
        <section className="op-group">
          <h2 className="op-day">Tomorrow</h2>
          <div className="op-empty">Nothing booked yet.</div>
        </section>
      )}

      {me && (
        <section className="op-card op-lic">
          <div className="op-lic-head">
            <IdCard size={22} />
            <div>
              <div className="op-lic-title">My licences</div>
              <div className="op-sub">Show at site induction</div>
            </div>
          </div>
          <div className="op-lic-name">{me.name}<span>{me.role}, {me.level}</span></div>
          <ul className="op-lic-list">
            {me.tickets.map((t) => (
              <li key={t.t}>
                <div>
                  <div className="op-lic-t">{ticketTypes[t.t]?.name || t.t}</div>
                  <div className="op-sub num">{t.no}</div>
                </div>
                <ExpiryBadge date={t.exp} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function JobCard({ j, opId }) {
  const s = useStore()
  const a = s.asset[j.assetId]
  const c = s.customer[j.customerId]
  const step = j.status === 'completed' ? null : j.live?.step
  return (
    <a className={`op-card op-job${j.status === 'onsite' ? ' live' : ''}`} href={`#operator-${j.id}`}>
      <div className="op-job-time">
        <span className="display">{time12(j.start)}</span>
        <StatusBadge status={j.status} />
      </div>
      <div className="op-job-title">{j.title}</div>
      <div className="op-job-meta"><MapPin size={16} />{j.suburb}</div>
      <div className="op-job-meta"><Truck size={16} />{a ? a.name : 'Crane not allocated yet'}</div>
      <div className="op-job-meta"><Users size={16} />{c?.name}{j.dogmanId === opId ? ', you are the dogman' : ''}</div>
      <div className="op-job-foot">
        <span>{j.status === 'completed' ? 'Docket signed' : step ? `Up to: ${STEPS[step - 1]}` : `${j.id}, open job sheet`}</span>
        <ChevronRight size={20} />
      </div>
    </a>
  )
}

/* ---------------- Job flow ---------------- */

function JobFlow({ job, me }) {
  const s = useStore()
  const live = job.live || {}
  const step = job.status === 'completed' || job.status === 'invoiced' || job.status === 'paid' ? 5
    : live.step || (job.status === 'onsite' ? 3 : 1)
  const setLive = (patch, msg) => s.updateJob(job.id, { live: { ...live, ...patch } }, msg)
  const goStep = (n) => setLive({ step: n })

  return (
    <div className="op-flow">
      {step <= 4 && (
        <ol className="op-steps" aria-label="Progress">
          {STEPS.map((l, i) => {
            const n = i + 1
            const st = n < step ? 'done' : n === step ? 'on' : ''
            return (
              <li key={l} className={st}>
                <button type="button" disabled={n > step} onClick={() => n < step && goStep(n)} aria-current={n === step ? 'step' : undefined}>
                  <i>{n < step ? <Check size={14} strokeWidth={3} /> : n}</i><span>{l}</span>
                </button>
              </li>
            )
          })}
        </ol>
      )}
      {step === 1 && <JobSheet job={job} me={me} live={live} setLive={setLive} />}
      {step === 2 && <PreStart job={job} me={me} live={live} setLive={setLive} />}
      {step === 3 && <OnSite job={job} me={me} live={live} setLive={setLive} />}
      {step === 4 && <Docket job={job} me={me} live={live} setLive={setLive} />}
      {step === 5 && <Done job={job} />}
    </div>
  )
}

function contactFor(s, job) {
  const c = s.customer[job.customerId]
  return { customer: c, contact: c?.contacts.find((x) => x.name === job.contact) || c?.contacts[0] }
}

function ppeFor(job) {
  const list = ['Hard hat', 'Hi-vis shirt or vest', 'Steel-cap boots', 'Gloves', 'Safety glasses']
  if ((job.permits || []).some((p) => /HV/i.test(p))) list.push('Arc-rated clothing (HV site)')
  if (/Adelaide CBD|Grenfell|Waymouth/i.test(job.suburb + job.address)) list.push('Traffic control vest')
  if (job.load?.radius >= 12) list.push('Two-way radio for the dogman')
  return list
}

function JobSheet({ job, me, live, setLive }) {
  const s = useStore()
  const { customer, contact } = contactFor(s, job)
  const asset = s.asset[job.assetId]
  const op = s.person[job.operatorId], dog = s.person[job.dogmanId]
  const site = customer?.sites.find((x) => x.address === job.address)
  const notes = [job.siteNotes, site?.notes, job.notes].filter(Boolean)
  const eta = fromMin(Math.max(nowMin() + (job.travel || 1) * 30, toMin(job.start) - 15))

  const etaMsg = (at) => `Hi ${first(contact?.name)}, ${first(me?.name)} from Craneworx here. I’m on the way with the ${asset?.name || 'crane'} and should be at ${job.address.split(',')[0]} about ${time12(at)}.`
  const [sending, setSending] = useState(false)
  const sendEta = async () => {
    if (sending) return
    setSending(true)
    const r = await s.sendSms(contact?.phone || '', etaMsg(eta), job.id)
    setSending(false)
    if (r.ok) setLive({ etaSent: nowHM(), eta }, `ETA text sent to ${contact?.name} (${customer?.name}) for ${job.id}`)
    s.notify(sendResult(r, 'Text', first(contact?.name) || 'the customer'), r.ok ? 'ok' : 'err')
  }
  const startTravel = () => {
    setLive({ step: 2, travelStart: nowHM() }, `${first(me?.name)} started travel to ${job.suburb} (${job.id})`)
  }

  return (
    <>
      <div className="op-body">
        <div className="op-sheet-head">
          <div className="op-sub">{job.id}, {dayLabel(job.date)}, start {time12(job.start)}</div>
          <h1 className="display op-h1">{job.title}</h1>
          <StatusBadge status={job.status} />
        </div>

        <section className="op-card">
          <div className="op-row-ic"><MapPin size={20} />
            <div className="op-grow">
              <div className="op-strong">{job.address}</div>
              <a className="op-btn op-btn-line" href={mapsUrl(job.address)} target="_blank" rel="noreferrer"><Navigation size={18} />Open in Maps</a>
            </div>
          </div>
          <div className="op-row-ic"><Phone size={20} />
            <div className="op-grow">
              <div className="op-strong">{contact?.name}<span className="op-sub">, {customer?.name}</span></div>
              <a className="op-tel" href={telUrl(contact?.phone)}>{contact?.phone}</a>
            </div>
          </div>
        </section>

        <section className="op-card">
          <h3 className="op-card-h">The lift</h3>
          <dl className="op-kv">
            <dt><Truck size={16} />Crane</dt><dd>{asset ? `${asset.name}${asset.rego ? ` (${asset.rego})` : ''}` : 'Not allocated'}</dd>
            <dt><Weight size={16} />Load</dt><dd>{job.load?.desc}<br /><b className="num">{(job.load?.weight || 0).toLocaleString('en-AU')} kg</b></dd>
            <dt><Navigation size={16} />Radius</dt><dd className="num">{job.load?.radius} m</dd>
            <dt><FileText size={16} />Lift plan</dt><dd>{job.liftPlan}{job.swms ? ', SWMS attached' : ', SWMS to come'}</dd>
            <dt><FileText size={16} />PO</dt><dd>{job.po || 'None given'}</dd>
          </dl>
        </section>

        {notes.length > 0 && (
          <section className="op-card op-notes">
            <h3 className="op-card-h"><AlertTriangle size={18} />Site notes</h3>
            {notes.map((n, i) => <p key={i}>{n}</p>)}
          </section>
        )}

        <section className="op-card">
          <h3 className="op-card-h">Permits</h3>
          {(job.permits || []).length ? (
            <ul className="op-ticks">{job.permits.map((p) => <li key={p} className={/pending/i.test(p) ? 'warn' : ''}>{/pending/i.test(p) ? <AlertTriangle size={16} /> : <Check size={16} />}{p}</li>)}</ul>
          ) : <p className="op-sub">No permits needed for this job.</p>}
        </section>

        <section className="op-card">
          <h3 className="op-card-h">Crew</h3>
          {[[op, 'Operator'], [dog, 'Dogman']].filter(([p]) => p).map(([p, r]) => (
            <div className="op-crew" key={p.id}>
              <Avatar name={p.name} o={p.id === me?.id} />
              <div className="op-grow"><div className="op-strong">{p.name}{p.id === me?.id ? ' (you)' : ''}</div><div className="op-sub">{r}</div></div>
              {p.id !== me?.id && <a className="op-tel sm" href={telUrl(p.phone)}>{p.phone}</a>}
            </div>
          ))}
          {!dog && <p className="op-sub">No dogman on this job.</p>}
        </section>

        <section className="op-card">
          <h3 className="op-card-h"><HardHat size={18} />Required PPE</h3>
          <ul className="op-chips">{ppeFor(job).map((p) => <li key={p}>{p}</li>)}</ul>
        </section>

        <section className="op-card">
          <button className="op-btn op-btn-dark" disabled={sending} onClick={sendEta}><MessageSquare size={20} />{sending ? 'Sending…' : live.etaSent ? 'Send ETA text again' : 'Send ETA text'}</button>
          {live.etaSent && (
            <div className="op-sent">
              <div className="op-sub">Sent {time12(live.etaSent)} to {contact?.name}</div>
              <p>“{etaMsg(live.eta)}”</p>
            </div>
          )}
        </section>
      </div>
      <div className="op-action">
        <button className="op-btn op-btn-primary" onClick={startTravel}><Play size={20} />Start travel</button>
      </div>
    </>
  )
}

function PreStart({ job, me, live, setLive }) {
  const s = useStore()
  const asset = s.asset[job.assetId]
  const pre = live.pre || { r: {}, n: {} }
  const setPre = (patch, msg) => setLive({ pre: { ...pre, ...patch } }, msg)
  const answered = preStartItems.filter((_, i) => pre.r[i]).length
  const defects = preStartItems.map((item, i) => ({ item, i })).filter(({ i }) => pre.r[i] === 'defect')
  const critical = defects.filter(({ i }) => !MINOR.has(i))
  const missingNotes = defects.some(({ i }) => !(pre.n[i] || '').trim())
  const allDone = answered === preStartItems.length

  const toggle = (i, v) => setPre({ r: { ...pre.r, [i]: v }, reported: false })
  const note = (i, v) => setPre({ n: { ...pre.n, [i]: v } })

  const report = () => {
    const list = defects.map(({ item, i }) => ({ item, note: pre.n[i].trim(), date: TODAY, by: me?.name, job: job.id }))
    if (asset) s.updateAsset(asset.id, { defects: [...(asset.defects || []), ...list] })
    setPre({ reported: true },
      critical.length
        ? `${first(me?.name)} reported a defect on the ${asset?.name}: ${(critical[0] ? critical[0].item : list[0].item).split(':')[0]}. Don't operate, workshop notified (${job.id})`
        : `${first(me?.name)} reported ${list.length} minor defect${list.length > 1 ? 's' : ''} on the ${asset?.name} (${job.id})`)
    s.notify(critical.length ? 'Workshop notified' : 'Defect reported to the workshop')
  }
  const finish = () => {
    setLive({ step: 3, pre: { ...pre, passedAt: nowHM() } },
      `${first(me?.name)} completed pre-start on the ${asset?.name || 'crane'}: passed${defects.length ? ` with ${defects.length} minor defect${defects.length > 1 ? 's' : ''}` : ''}. Take 5 signed (${job.id})`)
  }

  let action
  if (!allDone) action = <button className="op-btn op-btn-primary" disabled>Check every item ({answered} of {preStartItems.length})</button>
  else if (missingNotes) action = <button className="op-btn op-btn-primary" disabled>Add a note for each defect</button>
  else if (defects.length && !pre.reported) action = <button className="op-btn op-btn-danger" onClick={report}><AlertTriangle size={20} />Report defect{defects.length > 1 ? 's' : ''} to workshop</button>
  else if (critical.length) action = <a className="op-btn op-btn-dark" href={telUrl(company.phone)}><Phone size={20} />Call the yard {company.phone}</a>
  else action = <button className="op-btn op-btn-primary" disabled={!pre.signed} onClick={finish}>{pre.signed ? <>Continue to site<ChevronRight size={20} /></> : 'Tick the Take 5 sign-off'}</button>

  return (
    <>
      <div className="op-body">
        <div className="op-sheet-head">
          <div className="op-sub">{[job.id, asset?.name, asset?.rego].filter(Boolean).join(', ')}</div>
          <h1 className="display op-h1">Pre-start check</h1>
          <p className="op-sub">Check each item before you drive or set up. A defect on a critical item stops the crane.</p>
          <div className="op-progress"><i style={{ width: `${(answered / preStartItems.length) * 100}%` }} /></div>
        </div>

        <ul className="op-checks">
          {preStartItems.map((item, i) => (
            <li key={i} className={`op-card op-check ${pre.r[i] || ''}`}>
              <div className="op-check-t">
                <span>{item}</span>
                {!MINOR.has(i) && <em>Critical</em>}
              </div>
              <div className="op-pd">
                <button type="button" className={pre.r[i] === 'pass' ? 'on pass' : ''} aria-pressed={pre.r[i] === 'pass'} onClick={() => toggle(i, 'pass')}><Check size={20} />Pass</button>
                <button type="button" className={pre.r[i] === 'defect' ? 'on defect' : ''} aria-pressed={pre.r[i] === 'defect'} onClick={() => toggle(i, 'defect')}><AlertTriangle size={20} />Defect</button>
              </div>
              {pre.r[i] === 'defect' && (
                <textarea className="op-input" rows={2} placeholder="What's wrong? (required)" aria-label={`Defect note for ${item}`}
                  value={pre.n[i] || ''} onChange={(e) => note(i, e.target.value)} />
              )}
            </li>
          ))}
        </ul>

        {critical.length > 0 && pre.reported && (
          <Alert tone="red"><b>Don't operate. Workshop notified.</b><br />The {asset?.name} is tagged out with {critical.length} critical defect{critical.length > 1 ? 's' : ''}. Call the yard on {company.phone} to sort a replacement crane.</Alert>
        )}
        {critical.length > 0 && !pre.reported && allDone && (
          <Alert tone="amber">A critical item failed. Add a note and report it. You can't operate this crane until the workshop clears it.</Alert>
        )}
        {allDone && !critical.length && (!defects.length || pre.reported) && (
          <section className="op-card op-passed">
            <div className="op-passed-h"><CheckCircle2 size={26} />Pre-start passed{defects.length ? ` with ${defects.length} minor defect${defects.length > 1 ? 's' : ''} reported` : ''}</div>
            <label className="op-checkbox">
              <input type="checkbox" checked={!!pre.signed} onChange={(e) => setPre({ signed: e.target.checked })} />
              <span>I've read the SWMS and done my Take 5 for this site. Hazards checked: powerlines, ground conditions, exclusion zone, weather.</span>
            </label>
          </section>
        )}
        {critical.length > 0 && pre.reported && (
          <button className="op-btn op-btn-line" onClick={() => setLive({ pre: { r: {}, n: {} } })}>Start a new check (replacement crane)</button>
        )}
      </div>
      <div className="op-action">{action}</div>
    </>
  )
}

function OnSite({ job, me, live, setLive }) {
  const s = useStore()
  useTick(15000)
  const fileRef = useRef(null)
  const [notes, setNotes] = useState(live.variations || '')
  const { contact } = contactFor(s, job)

  const breakNow = live.breakStart ? Math.max(0, nowMin() - toMin(live.breakStart)) : 0
  const breakMins = (live.breakMins || 0) + breakNow
  const onSite = live.arrived ? Math.max(0, nowMin() - toMin(live.arrived)) : 0

  const arrive = () => s.updateJob(job.id, { status: 'onsite', live: { ...live, arrived: nowHM() } },
    `${first(me?.name)} arrived at ${job.suburb} for ${job.id}`)
  const toggleBreak = () => {
    if (live.breakStart) setLive({ breakStart: null, breakMins: (live.breakMins || 0) + breakNow })
    else setLive({ breakStart: nowHM() })
  }
  const [uploading, setUploading] = useState(false)
  const addPhotos = async (e) => {
    const files = [...(e.target.files || [])]
    e.target.value = ''
    if (!files.length) return
    setUploading(true)
    const saved = []
    for (const f of files) {
      const blob = await shrink(f)
      const path = `${job.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`
      const { error } = await supa.storage.from('job-photos').upload(path, blob, { contentType: 'image/jpeg' })
      if (error) { s.notify('A photo could not be uploaded. Check your signal and try again.', 'err'); break }
      saved.push(path)
    }
    setUploading(false)
    if (saved.length) setLive({ photoPaths: [...(live.photoPaths || []), ...saved], photos: (live.photos || 0) + saved.length })
  }
  const finish = () => setLive({ step: 4, variations: notes, breakStart: null, breakMins: Math.round(breakMins) })
  const photoCount = live.photos || 0

  return (
    <>
      <div className="op-body">
        <div className="op-sheet-head">
          <div className="op-sub">{job.id}, {job.address}</div>
          <h1 className="display op-h1">On site</h1>
        </div>

        <section className="op-card op-timer">
          {live.arrived ? (
            <>
              <div className="op-timer-k">Time on site</div>
              <div className="display op-timer-v num">{dur(onSite)}</div>
              <div className="op-timer-grid">
                <div><span>Arrived</span><b>{time12(live.arrived)}</b></div>
                <div><span>Breaks</span><b>{dur(breakMins)}</b></div>
                <div><span>Booked</span><b>{job.estHours} hrs</b></div>
              </div>
              <button className={`op-btn ${live.breakStart ? 'op-btn-primary' : 'op-btn-line'}`} onClick={toggleBreak}>
                <Coffee size={20} />{live.breakStart ? `End break (started ${time12(live.breakStart)})` : 'Start break'}
              </button>
            </>
          ) : (
            <>
              <div className="op-timer-k">Not on site yet</div>
              <p className="op-sub">Tap when you've arrived. {contact?.name} and the office see it straight away.</p>
              <button className="op-btn op-btn-primary op-big" onClick={arrive}><MapPin size={22} />Arrived on site</button>
            </>
          )}
        </section>

        <section className="op-card">
          <h3 className="op-card-h">Variations and extra work</h3>
          <textarea className="op-input" rows={3} placeholder="E.g. extra lift requested by the customer, standby waiting for the truck"
            value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== (live.variations || '') && setLive({ variations: notes })} />
          <p className="op-sub">These go on the docket for the customer to sign.</p>
        </section>

        <section className="op-card">
          <h3 className="op-card-h"><Camera size={18} />Site photos</h3>
          <input ref={fileRef} className="op-file" type="file" accept="image/*" capture="environment" multiple onChange={addPhotos} aria-label="Take site photos" />
          <button className="op-btn op-btn-line" disabled={uploading} onClick={() => fileRef.current?.click()}><Camera size={20} />{uploading ? 'Uploading…' : 'Take photo'}</button>
          <Photos paths={live.photoPaths} className="photo-grid op-photos" />
          <p className="op-sub">{photoCount ? `${photoCount} photo${photoCount > 1 ? 's' : ''} attached to this job.` : 'Set-up, load and landed photos protect you if there is a damage claim.'}</p>
        </section>
      </div>
      <div className="op-action">
        <button className="op-btn op-btn-primary" disabled={!live.arrived} onClick={finish}>
          <FileSignature size={20} />{live.arrived ? 'Finish and fill docket' : 'Tap "Arrived on site" first'}
        </button>
      </div>
    </>
  )
}

function Docket({ job, me, live, setLive }) {
  const s = useStore()
  const { customer, contact } = contactFor(s, job)
  const asset = s.asset[job.assetId]
  const [d, setD] = useState(() => {
    const start = live.arrived || job.start
    let finish = nowHM()
    if (toMin(finish) <= toMin(start)) finish = fromMin(toMin(start) + job.estHours * 60)
    const half = Math.round(((job.travel || 0) / 2) * 100) / 100
    return { start, finish, breaks: live.breakMins || 0, travelOut: half, travelBack: half, signedBy: job.contact || '', notes: live.variations || '' }
  })
  const [sig, setSig] = useState(null)
  const set = (k) => (e) => setD({ ...d, [k]: e.target.type === 'number' ? Number(e.target.value) : e.target.value })
  const hours = docketHours(d)

  const submit = () => {
    const docket = { start: d.start, finish: d.finish, breaks: d.breaks, travelOut: d.travelOut, travelBack: d.travelBack,
      signedBy: d.signedBy.trim(), signedAt: `${TODAY} ${nowHM()}`, photos: live.photos || 0, photoPaths: live.photoPaths || [], notes: d.notes.trim(), signature: sig }
    s.updateJob(job.id, { status: 'completed', docket, live: { ...live, step: 5 } }, `Docket ${job.id} signed by ${docket.signedBy}`)
    s.notify('Docket sent to the office')
    // Copy to the customer, if we have an address for them and email is connected.
    if (contact?.email) {
      const m = docketEmail({ job, asset, docket, hours: docketHours(docket), operator: s.person[job.operatorId]?.name })
      s.sendEmail(contact.email, m.subject, m, job.id).then((r) => { if (r.ok) s.updateJob(job.id, { docketEmailedTo: contact.email }) })
    }
  }

  return (
    <>
      <div className="op-body">
        <div className="op-sheet-head">
          <div className="op-sub">{job.id}, {customer?.name}</div>
          <h1 className="display op-h1">Docket and signature</h1>
          <p className="op-sub">Check the times with the customer, then hand them the phone to sign.</p>
        </div>

        <section className="op-card">
          <h3 className="op-card-h"><ClipboardCheck size={18} />Docket</h3>
          <dl className="op-kv">
            <dt>Job</dt><dd>{job.title}</dd>
            <dt>Site</dt><dd>{job.address}</dd>
            <dt>Crane</dt><dd>{asset?.name}</dd>
            <dt>Crew</dt><dd>{[s.person[job.operatorId]?.name, s.person[job.dogmanId]?.name].filter(Boolean).join(', ')}</dd>
            <dt>PO</dt><dd>{job.po || 'None given'}</dd>
          </dl>
          <div className="op-times">
            <label><span>Start</span><input className="op-input" type="time" value={d.start} onChange={set('start')} /></label>
            <label><span>Finish</span><input className="op-input" type="time" value={d.finish} onChange={set('finish')} /></label>
            <label><span>Breaks (min)</span><input className="op-input" type="number" inputMode="numeric" min="0" step="5" value={d.breaks} onChange={set('breaks')} /></label>
            <label><span>Travel out (hrs)</span><input className="op-input" type="number" inputMode="decimal" min="0" step="0.25" value={d.travelOut} onChange={set('travelOut')} /></label>
            <label><span>Travel back (hrs)</span><input className="op-input" type="number" inputMode="decimal" min="0" step="0.25" value={d.travelBack} onChange={set('travelBack')} /></label>
            <div className="op-hours"><span>Hours on site</span><b className="display num">{hours.toFixed(2)}</b></div>
          </div>
          {hours < 4 && <p className="op-sub">Under 4 hours. The office applies the 4 hour minimum on the invoice.</p>}
          <label className="op-field"><span>Notes and variations</span>
            <textarea className="op-input" rows={2} value={d.notes} onChange={set('notes')} placeholder="Anything the customer should see" /></label>
          <p className="op-sub">{live.photos ? `${live.photos} photo${live.photos > 1 ? 's' : ''} attached.` : 'No photos attached.'}</p>
        </section>

        <section className="op-card">
          <h3 className="op-card-h"><FileSignature size={18} />Customer sign-off</h3>
          <label className="op-field"><span>Customer name</span>
            <input className="op-input" value={d.signedBy} onChange={set('signedBy')} autoComplete="name" /></label>
          <SignaturePad onChange={setSig} />
          <p className="op-sub">By signing, the customer agrees the hours above are correct.</p>
        </section>
      </div>
      <div className="op-action">
        <button className="op-btn op-btn-primary" disabled={!sig || !d.signedBy.trim() || hours <= 0} onClick={submit}>
          {!d.signedBy.trim() ? 'Add the customer name' : !sig ? 'Customer to sign above' : <><Check size={20} />Submit docket</>}
        </button>
      </div>
    </>
  )
}

function Done({ job }) {
  const s = useStore()
  const { contact } = contactFor(s, job)
  const d = job.docket || {}
  return (
    <div className="op-body op-done">
      <div className="op-done-ic"><CheckCircle2 size={56} /></div>
      <h1 className="display op-h1">Docket sent to the office</h1>
      <p>{job.docketEmailedTo ? `A copy was emailed to ${job.docketEmailedTo}.` : 'The office has it now and can invoice from it.'}</p>
      <section className="op-card">
        <dl className="op-kv">
          <dt>Job</dt><dd>{job.id}, {job.title}</dd>
          <dt>Hours</dt><dd className="num">{time12(d.start)} to {time12(d.finish)}, {docketHours(d).toFixed(2)} hrs on site</dd>
          <dt>Breaks</dt><dd className="num">{d.breaks || 0} min</dd>
          <dt>Travel</dt><dd className="num">{((d.travelOut || 0) + (d.travelBack || 0)).toFixed(2)} hrs</dd>
          <dt>Signed</dt><dd>{d.signedBy}{d.signedAt ? `, ${time12(d.signedAt.slice(11))}` : ''}</dd>
        </dl>
        {d.signature && <img className="op-sig-img" src={d.signature} alt={`Signature of ${d.signedBy}`} />}
      </section>
      <button className="op-btn op-btn-primary" onClick={() => go('operator')}>Back to my jobs</button>
    </div>
  )
}

