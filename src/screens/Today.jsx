import { useMemo, useState } from 'react'
import { ArrowRight, Smartphone, ShieldAlert, Inbox, FileText, Receipt, CalendarX, Truck, Wrench, HardHat, CheckCircle2, CalendarRange, ChevronRight, ClipboardCheck, PenLine } from 'lucide-react'
import { useStore } from '../store.jsx'
import { TODAY, ymd, ticketTypes } from '../data.js'
import { money, parseDay, fmtDay, time12, toMin, expiryState, priceEstimate, priceDocket, docketHours, daysUntil, amountDue } from '../logic.js'
import { PageHead, Card, Stat, Badge, StatusBadge, Avatar, Empty } from '../ui.jsx'
import { AskHome } from '../Assistant.jsx'
import './Today.css'

const addDays = (s, n) => { const d = parseDay(s); d.setDate(d.getDate() + n); return ymd(d) }
// Monday of the working week. On a Sunday the dispatcher is looking at the week ahead.
const workWeekStart = (s = TODAY) => { const dow = parseDay(s).getDay(); return addDays(s, dow === 0 ? 1 : 1 - dow) }
const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
const CRANE_DAY_HOURS = 9

function jobValue(j, asset) {
  if (!asset) return { amount: 0, docket: false }
  if (j.docket) return { amount: priceDocket(j, asset).subtotal, docket: true }
  return { amount: priceEstimate({ asset, estHours: j.estHours, travel: j.travel, dogman: !!j.dogmanId, date: j.date, start: j.start }).subtotal, docket: false }
}

export default function Today() {
  const s = useStore()
  const [allAtt, setAllAtt] = useState(false)
  const [clock] = useState(() => { const d = new Date(); return { hour: d.getHours(), min: d.getHours() * 60 + d.getMinutes() } })
  const nowMin = clock.min, hour = clock.hour
  const part = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'

  const data = useMemo(() => {
    const live = s.jobs.filter((j) => j.status !== 'cancelled')
    const today = live.filter((j) => j.date === TODAY).sort((a, b) => toMin(a.start) - toMin(b.start))

    // Utilisation, Mon to Fri, cranes only
    const ws = workWeekStart()
    const weekDays = Array.from({ length: 7 }, (_, i) => addDays(ws, i))
    const weekdays = weekDays.slice(0, 5)
    let craneHours = 0
    live.forEach((j) => {
      const a = s.asset[j.assetId]
      if (!a || a.kind !== 'crane' || !weekdays.includes(j.date)) return
      craneHours += (j.docket ? docketHours(j.docket) : j.estHours) + (j.travel || 0)
    })
    const capacity = s.assets.filter((a) => a.kind === 'crane').length * CRANE_DAY_HOURS * 5
    const util = capacity ? Math.round((craneHours / capacity) * 100) : 0

    // Unbilled dockets
    const unbilled = live.filter((j) => j.status === 'completed' && j.docket)
    const unbilledValue = unbilled.reduce((t, j) => t + priceDocket(j, s.asset[j.assetId]).total, 0)

    // Overdue debtors
    const overdue = s.invoices.filter((i) => i.status !== 'paid' && daysUntil(i.due) < 0).map((i) => ({
      id: i.id, customerId: i.customerId, due: i.due,
      amount: i.total != null ? amountDue(i) : i.jobIds.reduce((t, id) => { const j = s.job[id]; return j?.docket ? t + priceDocket(j, s.asset[j.assetId]).total : t }, 0),
    }))
    const overdueValue = overdue.reduce((t, i) => t + i.amount, 0)
    const oldest = overdue.reduce((m, i) => Math.max(m, -daysUntil(i.due)), 0)

    // Revenue per day this week
    const revenue = weekDays.map((d) => {
      let docket = 0, est = 0
      live.filter((j) => j.date === d).forEach((j) => { const v = jobValue(j, s.asset[j.assetId]); if (v.docket) docket += v.amount; else est += v.amount })
      return { d, docket, est, total: docket + est }
    })

    // Needs attention
    const att = []
    live.filter((j) => !j.assetId && j.date >= TODAY).forEach((j) => att.push({ tone: 'red', Icon: CalendarX, href: `#job-${j.id}`,
      t: `${j.id} has no crane or operator`, sub: `${j.title}, ${s.customer[j.customerId]?.name}, ${fmtDay(j.date)}`, cta: 'Allocate' }))
    live.filter((j) => j.acceptedOnline && j.assetId && !j.operatorId && j.date >= TODAY).forEach((j) => att.push({ tone: 'orange', Icon: FileText, href: `#job-${j.id}`,
      t: `${j.id} accepted online, needs a crew`, sub: `${j.title}, ${s.customer[j.customerId]?.name}, ${fmtDay(j.date)}`, cta: 'Allocate' }))
    s.quotes.filter((q) => q.depositHold).forEach((q) => att.push({ tone: 'red', Icon: Receipt, href: `#quote-${q.id}`,
      t: `${q.id}: deposit paid but no job booked`, sub: `${q.title}, ${s.customer[q.customerId]?.name}`, cta: 'Sort out' }))
    s.enquiries.filter((e) => e.status === 'new').forEach((e) => att.push({ tone: 'orange', Icon: Inbox, href: '#enquiries',
      t: `New enquiry from ${e.name}`, sub: [e.liftType, e.where].filter(Boolean).join(', '), cta: 'Reply' }))
    s.crew.forEach((p) => {
      const bad = p.tickets.filter((t) => t.exp && expiryState(t.exp).state !== 'ok')
      if (!bad.length) return
      const expired = bad.filter((t) => expiryState(t.exp).state === 'expired')
      const soon = bad.filter((t) => expiryState(t.exp).state === 'soon')
      const parts = []
      if (expired.length) parts.push(`${expired.map((t) => ticketTypes[t.t].short).join(', ')} expired`)
      if (soon.length) parts.push(`${soon.map((t) => ticketTypes[t.t].short).join(', ')} due in ${pl(Math.min(...soon.map((t) => daysUntil(t.exp))), 'day')}`)
      att.push({ tone: expired.length ? 'red' : 'amber', Icon: HardHat, href: `#person-${p.id}`, t: `${p.name}: ${parts.join('; ')}`, sub: p.role, cta: 'Tickets' })
    })
    s.assets.forEach((a) => {
      const items = [['annual inspection', a.annualDue], ['registration', a.regoExpiry], ['CraneSafe', a.craneSafe]]
        .map(([l, d]) => ({ l, e: expiryState(d) })).filter((x) => x.e.state === 'expired' || x.e.state === 'soon')
      items.forEach((x) => att.push({ tone: x.e.state === 'expired' ? 'red' : 'amber', Icon: Wrench, href: `#asset-${a.id}`,
        t: `${a.name}: ${x.l} ${x.e.state === 'expired' ? `overdue by ${pl(-x.e.days, 'day')}` : `due in ${pl(x.e.days, 'day')}`}`,
        sub: a.status === 'workshop' ? 'In the workshop, blocked from bookings' : a.rego, cta: 'Fleet' }))
    })
    s.quotes.filter((q) => q.status === 'sent').forEach((q) => att.push({ tone: 'blue', Icon: FileText, href: `#quote-${q.id}`,
      t: `${q.id} sent ${daysUntil(q.created) === 0 ? 'today' : pl(-daysUntil(q.created), 'day') + ' ago'}, ${q.signedAt ? 'signed, deposit not paid' : `${q.linkViewedAt ? 'opened, ' : ''}no answer`}`, sub: `${q.title}, ${s.customer[q.customerId]?.name}`, cta: 'Follow up' }))
    overdue.forEach((i) => att.push({ tone: 'red', Icon: Receipt, href: '#billing',
      t: `${i.id} overdue ${pl(-daysUntil(i.due), 'day')}, ${money(i.amount)}`, sub: s.customer[i.customerId]?.name, cta: 'Chase' }))
    const rank = { red: 0, orange: 1, amber: 2, blue: 3 }
    att.sort((a, b) => rank[a.tone] - rank[b.tone])

    // Fleet right now
    const fleet = s.assets.map((a) => {
      const mine = today.filter((j) => j.assetId === a.id)
      const on = mine.find((j) => j.status === 'onsite')
      const later = mine.find((j) => ['booked', 'confirmed'].includes(j.status))
      if (a.status === 'workshop') return { a, tone: 'red', label: 'Workshop' }
      if (on) return { a, tone: 'orange', label: 'On job now', job: on }
      if (later) return { a, tone: 'blue', label: toMin(later.start) > nowMin ? `Booked ${time12(later.start)}` : `Booked today ${time12(later.start)}`, job: later }
      return { a, tone: 'green', label: 'Available' }
    })

    const activity = [...s.activity].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 6)
    return { today, util, craneHours, capacity, weekDays, unbilled, unbilledValue, overdue, overdueValue, oldest, revenue, att, fleet, activity }
  }, [s.jobs, s.assets, s.crew, s.enquiries, s.quotes, s.invoices, s.activity, s.asset, s.job, s.customer, nowMin])

  const onSite = data.today.filter((j) => j.status === 'onsite').length
  const toGo = data.today.filter((j) => ['booked', 'confirmed'].includes(j.status)).length
  const maxRev = Math.max(1, ...data.revenue.map((r) => r.total))
  const weekRev = data.revenue.reduce((t, r) => t + r.total, 0)
  const ws = data.weekDays[0], we = data.weekDays[4]
  const hero = data.today.find((j) => j.status === 'onsite') || data.today.find((j) => ['booked', 'confirmed'].includes(j.status) && toMin(j.start) >= nowMin) || null
  const urgent = data.att.filter((x) => x.tone === 'red').length
  const shownAtt = allAtt ? data.att : data.att.slice(0, 8)
  const avail = data.fleet.filter((f) => f.tone === 'green').length
  const shop = data.fleet.filter((f) => f.tone === 'red').length

  const revenueCard = (
    <Card className="today-rev" title="Revenue this week" action={<span className="small muted num">{money(weekRev)} ex GST</span>}>
            <div className="card-body">
              <div className="today-bars" role="img" aria-label={`Revenue by day: ${data.revenue.map((r) => `${fmtDay(r.d, { weekday: 'short' })} ${money(r.total)}`).join(', ')}`}>
                {data.revenue.map((r) => (
                  <div key={r.d} className={`today-bar${r.d === TODAY ? ' now' : ''}`}>
                    <span className="today-bar-v num">{r.total ? money(Math.round(r.total / 100) * 100).replace(/,000$/, 'k').replace(/,(\d)00$/, '.$1k') : ''}</span>
                    <div className="today-bar-track">
                      <i className="est" style={{ height: `${(r.total / maxRev) * 100}%` }} />
                      <i className="done" style={{ height: `${(r.docket / maxRev) * 100}%` }} />
                    </div>
                    <span className="today-bar-d">{fmtDay(r.d, { weekday: 'short' })}</span>
                  </div>
                ))}
              </div>
              <div className="today-legend small muted"><span><i className="done" />Signed dockets</span><span><i className="est" />Booked, estimated</span></div>
            </div>
          </Card>
  )

  return (
    <div className="stack today" style={{ gap: 18 }}>
      <AskHome />
      <div className="page-head today-head">
        <div className="ph-main">
          <nav className="bc" aria-label="Breadcrumb"><b>Home</b><span aria-hidden="true">/</span><span>Dashboard</span></nav>
          <div className="ph-title"><h1>Good {part}, {s.me.name.split(' ')[0]}</h1></div>
          <p>{fmtDay(TODAY, { weekday: 'long', day: 'numeric', month: 'long' })}. {pl(data.today.length, 'job')} today, {onSite} on site now.</p>
        </div>
        <div className="row ph-actions hide-phone">
          <a className="btn" href="#operator"><Smartphone size={15} />Operator app</a>
          <a className="btn" href="#compliance"><ShieldAlert size={15} />Compliance</a>
          <a className="btn primary" href="#board"><CalendarRange size={15} />Schedule</a>
        </div>
      </div>

      <div className="kpis">
        <a href="#board"><span>Jobs today</span><b className="num">{data.today.length}</b><small>{onSite} on site, {toGo} to go</small></a>
        <a href="#board"><span>Crane hours booked</span><b className="num">{data.util}%</b><small>{fmtDay(ws, { day: 'numeric', month: 'short' })} to {fmtDay(we, { day: 'numeric', month: 'short' })}</small></a>
        <a href="#fleet" className="hide-phone"><span>Fleet available</span><b className="num">{avail} of {data.fleet.length}</b><small>{shop ? `${shop} in the workshop` : 'None in the workshop'}</small></a>
        <a href="#billing"><span>Ready to invoice</span><b className="num">{money(data.unbilledValue)}</b><small>{pl(data.unbilled.length, 'signed docket')}, inc GST</small></a>
        <a href="#billing" className="bad"><span>Overdue</span><b className="num">{money(data.overdueValue)}</b><small>{pl(data.overdue.length, 'invoice')}, oldest {pl(data.oldest, 'day')}</small></a>
      </div>

      <section className="yard" aria-labelledby="yard-h">
        <div className="yard-head">
          <h2 id="yard-h">Schedule today</h2>
          <div className="yard-key" aria-hidden="true"><span><i className="k-live" />On site</span><span><i className="k-booked" />Booked</span><span><i className="k-done" />Finished</span></div>
        </div>
        <div className="yard-rows">
          <div className="yard-row yard-scale" aria-hidden="true">
            <div className="yard-label" />
            <div className="yard-track">{[6, 8, 10, 12, 14, 16].map((h) => <span key={h} style={{ left: `${((h - 6) / 12) * 100}%` }}>{h % 12 || 12}{h < 12 ? 'am' : 'pm'}</span>)}</div>
          </div>
          {s.assets.map((a) => {
            const jobs = data.today.filter((j) => j.assetId === a.id)
            const live = jobs.find((j) => j.status === 'onsite')
            const next = jobs.find((j) => ['booked', 'confirmed'].includes(j.status) && toMin(j.start) + j.estHours * 60 > nowMin) || jobs.find((j) => ['booked', 'confirmed'].includes(j.status))
            const focus = live || next
            const state = a.status === 'workshop' ? 'In the workshop' : live ? `On site in ${live.suburb}` : next ? `Next at ${time12(next.start)}, ${next.suburb}` : 'Free all day'
            return (
              <div key={a.id} className={`yard-row${a.status === 'workshop' ? ' shop' : ''}${live ? ' is-live' : ''}`}>
                <a className="yard-label" href={`#asset-${a.id}`}>
                  <b>{a.name}</b>
                  <span>{a.tonnes >= 1 ? `${a.tonnes} t` : 'Platform'}, {state}</span>
                  {focus && <span className="yard-job only-phone">{focus.title}, {s.person[focus.operatorId]?.name || 'no operator'}</span>}
                </a>
                <div className="yard-track">
                  {jobs.map((j) => {
                    const st = toMin(j.start), end = st + j.estHours * 60
                    const shownEnd = j.status === 'onsite' ? Math.max(end, Math.min(nowMin, 1080)) : end
                    const left = Math.min(93, Math.max(0, (st - 360) / 720) * 100)   // night jobs sit at the end of the row
                    const width = Math.max(3, (Math.min(shownEnd, 1080) - Math.max(st, 360)) / 720 * 100)
                    const over = j.status === 'onsite' && nowMin > end ? ((nowMin - end) / (shownEnd - Math.max(st, 360))) * 100 : 0
                    const op = s.person[j.operatorId]
                    const cls = j.status === 'onsite' ? 'live' : j.status === 'completed' ? 'done' : 'booked'
                    return (
                      <a key={j.id} href={`#job-${j.id}`} className={`yard-block ${cls}`} style={{ left: `${left}%`, width: `${width}%`, '--over': `${Math.min(100, over)}%` }}
                        title={`${j.title}, ${s.customer[j.customerId]?.name}, ${j.suburb}, ${time12(j.start)}`}>
                        <span className="t">{j.title}</span>
                        <span className="s">{time12(j.start)}{op ? `, ${op.name.split(' ')[0]}` : ''}</span>
                      </a>
                    )
                  })}
                  {nowMin >= 360 && nowMin <= 1080 && <i className="yard-now" style={{ left: `${((nowMin - 360) / 720) * 100}%` }} />}
                </div>
              </div>
            )
          })}
        </div>
      </section>

      <div className="grid g-main">
        <div className="stack" style={{ gap: 16 }}>
          <Card title={<>Needs attention <span className="today-count">{data.att.length}</span></>} action={urgent ? <span className="small today-urgent">{urgent} urgent</span> : null}>
            {data.att.length === 0 ? <Empty><CheckCircle2 size={18} /> All clear.</Empty> : (
              <div className={`list${allAtt ? '' : ' att-short'}`}>
                {shownAtt.map((x, i) => (
                  <a key={i} href={x.href} className="li today-att">
                    <span className={`today-att-ico ${x.tone}`}><x.Icon size={17} /></span>
                    <div className="grow"><div className="t">{x.t}</div><div className="s today-clip">{x.sub}</div></div>
                    <span className="today-att-cta hide-phone">{x.cta}</span>
                    <ChevronRight size={18} className="only-phone muted" />
                  </a>
                ))}
                {data.att.length > 4 && <button className={`today-more${data.att.length > 8 ? '' : ' only-phone-block'}`} onClick={() => setAllAtt((v) => !v)}>{allAtt ? 'Show fewer' : `Show all ${data.att.length}`}</button>}
              </div>
            )}
          </Card>

          <div className="only-phone-block">{revenueCard}</div>

          <div className="list card today-quick only-phone-block">
            <a href="#fleet" className="li"><Truck size={18} /><div className="grow"><div className="t">Fleet</div><div className="s">{avail} available{shop ? `, ${shop} in the workshop` : ''}</div></div><ChevronRight size={18} className="muted" /></a>
            <a href="#operator" className="li"><Smartphone size={18} /><div className="grow"><div className="t">Operator app</div><div className="s">What the crew sees on their phone</div></div><ChevronRight size={18} className="muted" /></a>
          </div>
        </div>

        <div className="stack today-side" style={{ gap: 16 }}>
          {revenueCard}

          <Card title="Recent activity">
            <div className="list">
              {data.activity.map((x, i) => (
                <div key={i} className="li today-act">
                  <span className="today-act-dot" aria-hidden="true" />
                  <div className="grow"><div className="today-act-t">{x.text}</div><div className="s">{x.at.slice(0, 10) === TODAY ? 'Today' : fmtDay(x.at)}, {time12(x.at.slice(11, 16))}</div></div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
