import { useMemo, useState } from 'react'
import { LayoutDashboard, CalendarRange, Inbox, Briefcase, Users, Truck, HardHat, ShieldCheck, Receipt, Clock, Smartphone, Search, Menu, Settings as Cog, RotateCcw, MoreHorizontal, Bell, Plus, X, ChevronDown } from 'lucide-react'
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
  const [bell, setBell] = useState(false)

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
    ['today', 'Home', LayoutDashboard], ['board', 'Schedule', CalendarRange, counts.unalloc],
    ['enquiries', 'Enquiries & quotes', Inbox, counts.newEnq], ['jobs', 'Jobs', Briefcase], ['customers', 'Customers', Users],
    ['fleet', 'Fleet', Truck], ['crew', 'Crew', HardHat], ['compliance', 'Compliance', ShieldCheck, counts.comp],
    ['billing', 'Invoices', Receipt, counts.toInvoice], ['timesheets', 'Timesheets', Clock],
  ]
  const groups = [['Work', nav.slice(0, 5)], ['Yard', nav.slice(5, 8)], ['Money', nav.slice(8)]]
  const recent = [...s.activity].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 8)

  return (
    <div className="shell">
      <div className="demo-strip"><b>Demo:</b> sample data for Craneworx, made by Lumen. Nothing here sends texts, emails or invoices. <button onClick={s.reset} className="demo-reset"><RotateCcw size={11} /> Reset</button></div>
      <header className="hdr">
        <button className="hdr-btn only-phone" onClick={() => setMenu(true)} aria-label="Open menu"><Menu size={20} /></button>
        <a href="#today" className="hdr-logo"><img src={logo} alt="Craneworx crane hire service" /></a>
        <div className={`hdr-search${searchOpen ? ' open' : ''}`}>
          <Search size={15} />
          <input value={q} onChange={(e) => setQ(e.target.value)} onBlur={() => setTimeout(() => { setQ(''); setSearchOpen(false) }, 200)} placeholder="Search jobs, customers, cranes, crew" aria-label="Search" />
          {results.length > 0 && <div className="search-pop">{results.map((r) => <a key={r.href} href={r.href}><div><div style={{ fontWeight: 600 }}>{r.t}</div><div className="small muted">{r.s}</div></div></a>)}</div>}
        </div>
        <div className="grow" />
        <button className="hdr-btn only-phone" onClick={() => setSearchOpen(true)} aria-label="Search"><Search size={19} /></button>
        <button className="hdr-new" onClick={() => go('quote', 'new')}><Plus size={15} /><span className="hide-phone">New quote</span></button>
        <a className="hdr-btn hide-phone" href="#operator" title="Operator app" aria-label="Operator app"><Smartphone size={18} /></a>
        <div className="hdr-pop-wrap hide-phone">
          <button className="hdr-btn" onClick={() => setBell((v) => !v)} aria-label="Recent activity" aria-expanded={bell}><Bell size={18} />{counts.newEnq ? <span className="hdr-dot" /> : null}</button>
          {bell && (
            <div className="hdr-pop" onMouseLeave={() => setBell(false)}>
              <div className="hdr-pop-h">Recent activity</div>
              {recent.map((x, i) => <div key={i} className="hdr-pop-i"><div>{x.text}</div><span>{x.at.slice(11, 16) ? `${x.at.slice(5, 10).split('-').reverse().join('/')} ${x.at.slice(11, 16)}` : ''}</span></div>)}
            </div>
          )}
        </div>
        <a className={`hdr-btn hide-phone${active === 'settings' ? ' on' : ''}`} href="#settings" title="Rate card and settings" aria-label="Settings"><Cog size={18} /></a>
        <div className="hdr-me hide-phone"><Avatar name="Daniel Lockwood" o /><div>Daniel Lockwood<small>Craneworx, Wingfield</small></div><ChevronDown size={14} /></div>
      </header>
      <nav className="mnav" aria-label="Main">
        {nav.map(([id, label, Icon, count]) => (
          <a key={id} href={`#${id}`} className={active === id ? 'on' : ''}><Icon size={15} />{label}{count ? <span className="count">{count}</span> : null}</a>
        ))}
      </nav>
      <aside className={`side${menu ? ' open' : ''}`} onClick={(e) => e.target.closest('a') && setMenu(false)}>
        <div className="brand"><img src={logo} alt="Craneworx" /><button className="hdr-btn" onClick={() => setMenu(false)} aria-label="Close menu"><X size={20} /></button></div>
        {groups.map(([g, items]) => (
          <div key={g}>
            <div className="group">{g}</div>
            {items.map(([id, label, Icon, count]) => (
              <a key={id} href={`#${id}`} className={`nav-a${active === id ? ' on' : ''}`}><Icon size={17} />{label}{count ? <span className="count">{count}</span> : null}</a>
            ))}
          </div>
        ))}
        <div className="group">Field</div>
        <a href="#operator" className="nav-a"><Smartphone size={17} />Operator app</a>
        <div className="foot">
          <a href="#settings" className={`nav-a${active === 'settings' ? ' on' : ''}`}><Cog size={17} />Rate card & settings</a>
          <div className="me"><Avatar name="Daniel Lockwood" o /><div>Daniel Lockwood<small>Bookings and dispatch</small></div></div>
        </div>
      </aside>
      <main className="content"><Screen param={param} page={page} /></main>
      <nav className="tabbar" aria-label="Main">
        {[['today', 'Home', LayoutDashboard], ['board', 'Schedule', CalendarRange, counts.unalloc], ['enquiries', 'Quotes', Inbox, counts.newEnq], ['jobs', 'Jobs', Briefcase]].map(([id, l, Icon, c]) => (
          <a key={id} href={`#${id}`} className={active === id ? 'on' : ''}><Icon size={21} />{l}{c ? <span className="count">{c}</span> : null}</a>
        ))}
        <a href="#more" onClick={(e) => { e.preventDefault(); setMenu(true) }}><MoreHorizontal size={21} />More</a>
      </nav>
      {s.toast && <div className="toast" role="status">{s.toast.text}</div>}
    </div>
  )
}
