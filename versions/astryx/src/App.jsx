import { Button as AButton } from '@astryxdesign/core/Button'
import { useMemo, useState } from 'react'
import { LayoutDashboard, CalendarRange, Inbox, Briefcase, Users, Truck, HardHat, ShieldCheck, Receipt, Clock, Smartphone, Search, Menu, Settings as Cog, RotateCcw, MoreHorizontal } from 'lucide-react'
import logo from './assets/logo.webp'
import { useStore, useRoute, go } from './store.jsx'
import { expiryState } from './logic.js'
import { Avatar } from './ui.jsx'
import Today from './screens/Today.jsx'
import Board from './screens/Board.jsx'
import Enquiries from './screens/Enquiries.jsx'
import Jobs from './screens/Jobs.jsx'
import Customers from './screens/Customers.jsx'
import Fleet from './screens/Fleet.jsx'
import Crew from './screens/Crew.jsx'
import Compliance from './screens/Compliance.jsx'
import Billing from './screens/Billing.jsx'
import Timesheets from './screens/Timesheets.jsx'
import Operator from './screens/Operator.jsx'
import Settings from './screens/Settings.jsx'

const screens = {
  today: Today, board: Board, enquiries: Enquiries, quote: Enquiries, jobs: Jobs, job: Jobs,
  customers: Customers, customer: Customers, fleet: Fleet, asset: Fleet, crew: Crew, person: Crew,
  compliance: Compliance, billing: Billing, timesheets: Timesheets, settings: Settings,
}
const parent = { quote: 'enquiries', job: 'jobs', customer: 'customers', asset: 'fleet', person: 'crew' }

export default function App() {
  const s = useStore()
  const { page, param } = useRoute()
  const [menu, setMenu] = useState(false)
  const [q, setQ] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)

  const counts = useMemo(() => {
    const newEnq = s.enquiries.filter((e) => e.status === 'new').length
    const toInvoice = s.jobs.filter((j) => j.status === 'completed').length
    let comp = 0
    s.crew.forEach((p) => p.tickets.forEach((t) => { if (t.exp && expiryState(t.exp).state !== 'ok') comp++ }))
    s.assets.forEach((a) => [a.annualDue, a.regoExpiry, a.craneSafe].forEach((d) => { if (d && expiryState(d).state !== 'ok') comp++ }))
    const unalloc = s.jobs.filter((j) => !j.assetId && !['cancelled'].includes(j.status)).length
    return { newEnq, toInvoice, comp, unalloc }
  }, [s.enquiries, s.jobs, s.crew, s.assets])

  const results = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (t.length < 2) return []
    const r = []
    s.jobs.forEach((j) => { if ((j.id + j.title + j.address + (s.customer[j.customerId]?.name || '')).toLowerCase().includes(t)) r.push({ href: `#job-${j.id}`, t: `${j.id}, ${j.title}`, s: `${s.customer[j.customerId]?.name}, ${j.suburb}` }) })
    s.customers.forEach((c) => { if ((c.name + c.contacts.map((x) => x.name).join(' ')).toLowerCase().includes(t)) r.push({ href: `#customer-${c.id}`, t: c.name, s: c.type }) })
    s.crew.forEach((p) => { if (p.name.toLowerCase().includes(t)) r.push({ href: `#person-${p.id}`, t: p.name, s: p.role }) })
    s.assets.forEach((a) => { if ((a.name + a.rego + a.code).toLowerCase().includes(t)) r.push({ href: `#asset-${a.id}`, t: a.name, s: a.rego }) })
    s.quotes.forEach((x) => { if ((x.id + x.title).toLowerCase().includes(t)) r.push({ href: `#quote-${x.id}`, t: `${x.id}, ${x.title}`, s: s.customer[x.customerId]?.name }) })
    return r.slice(0, 10)
  }, [q, s])

  if (page === 'operator') return <Operator param={param} />

  const Screen = screens[page] || Today
  const active = parent[page] || (screens[page] ? page : 'today')

  const nav = [
    ['Work', [
      ['today', 'Today', LayoutDashboard], ['board', 'Dispatch board', CalendarRange, counts.unalloc],
      ['enquiries', 'Enquiries & quotes', Inbox, counts.newEnq], ['jobs', 'Jobs', Briefcase], ['customers', 'Customers', Users],
    ]],
    ['Yard', [
      ['fleet', 'Fleet', Truck], ['crew', 'Crew & tickets', HardHat], ['compliance', 'Compliance', ShieldCheck, counts.comp],
    ]],
    ['Money', [
      ['billing', 'Dockets & invoices', Receipt, counts.toInvoice], ['timesheets', 'Timesheets', Clock],
    ]],
  ]

  return (
    <div className="shell">
      <aside className={`side${menu ? ' open' : ''}`} onClick={(e) => e.target.closest('a') && setMenu(false)}>
        <div className="brand"><img src={logo} alt="Craneworx crane hire service" /><span>Yard, bookings, crews and compliance</span></div>
        {nav.map(([g, items]) => (
          <div key={g}>
            <div className="group">{g}</div>
            {items.map(([id, label, Icon, count]) => (
              <a key={id} href={`#${id}`} className={`nav-a${active === id ? ' on' : ''}`}><Icon size={18} />{label}{count ? <span className="count">{count}</span> : null}</a>
            ))}
          </div>
        ))}
        <div className="group">Field</div>
        <a href="#operator" className="nav-a"><Smartphone size={18} />Operator app</a>
        <div className="foot">
          <a href="#settings" className={`nav-a${active === 'settings' ? ' on' : ''}`}><Cog size={18} />Rate card & settings</a>
          <div className="me"><Avatar name="Daniel Lockwood" o /><div>Daniel Lockwood<small>Bookings and dispatch</small></div></div>
        </div>
      </aside>
      <div className="main">
        <div className="demo-strip"><b>Demo:</b> sample data for Craneworx, made by Lumen on Meta’s Astryx design system. Nothing here sends texts, emails or invoices. <button onClick={s.reset} style={{ background: 'none', border: 0, color: '#f6f4eb', textDecoration: 'underline', cursor: 'pointer', fontSize: 12 }}><RotateCcw size={11} /> Reset</button></div>
        <header className="top">
          <button className="icon-btn only-phone" onClick={() => setMenu(true)} aria-label="Open menu"><Menu size={18} /></button>
          <img className="only-phone" src={logo} alt="Craneworx" style={{ height: 30, width: 'auto' }} />
          <div className={`search${searchOpen ? ' open' : ''}`}>
            <Search size={17} />
            <input value={q} onChange={(e) => setQ(e.target.value)} onBlur={() => setTimeout(() => { setQ(''); setSearchOpen(false) }, 200)} placeholder="Search jobs, customers, cranes, crew" aria-label="Search" />
            {results.length > 0 && <div className="search-pop">{results.map((r) => <a key={r.href} href={r.href}><div><div style={{ fontWeight: 600 }}>{r.t}</div><div className="small muted">{r.s}</div></div></a>)}</div>}
          </div>
          <div className="grow" />
          <button className="icon-btn only-phone" onClick={() => setSearchOpen(true)} aria-label="Search"><Search size={18} /></button>
          <span className="hide-phone"><AButton href="#operator" variant="secondary" icon={<Smartphone size={16} />} label="Operator app" /></span>
          <AButton variant="primary" onClick={() => go('quote', 'new')} label="New quote" className="ax-quote" />
        </header>
        <main className="content"><Screen param={param} page={page} /></main>
      </div>
      <nav className="tabbar" aria-label="Main">
        {[['today', 'Today', LayoutDashboard], ['board', 'Board', CalendarRange, counts.unalloc], ['enquiries', 'Quotes', Inbox, counts.newEnq], ['jobs', 'Jobs', Briefcase]].map(([id, l, Icon, c]) => (
          <a key={id} href={`#${id}`} className={active === id ? 'on' : ''}><Icon size={21} />{l}{c ? <span className="count">{c}</span> : null}</a>
        ))}
        <a href="#more" onClick={(e) => { e.preventDefault(); setMenu(true) }}><MoreHorizontal size={21} />More</a>
      </nav>
      {s.toast && <div className="toast" role="status">{s.toast.text}</div>}
    </div>
  )
}
