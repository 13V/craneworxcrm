import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Zap, Map as MapIcon, LayoutDashboard, CalendarRange, Inbox, Briefcase, Users, Truck, HardHat, ShieldCheck, Receipt, Clock, Smartphone, Search, Settings as Cog, MoreHorizontal, Bell, Plus, X, ChevronDown, LogOut, KeyRound, Sparkles, FileText, UserPlus } from 'lucide-react'
import { flushSync } from 'react-dom'
import logo from './assets/logo.webp'
import { useStore, useRoute, go } from './store.jsx'
import { expiryState } from './logic.js'
import { Avatar, Modal, Field } from './ui.jsx'
import { supa } from './supa.js'
import Today from './screens/Today.jsx'
import Board from './screens/Board.jsx'
import Enquiries from './screens/Enquiries.jsx'
import Jobs from './screens/Jobs.jsx'
import Customers, { CustomerForm } from './screens/Customers.jsx'
import Fleet from './screens/Fleet.jsx'
import Crew from './screens/Crew.jsx'
import Compliance from './screens/Compliance.jsx'
import Billing from './screens/Billing.jsx'
import Timesheets from './screens/Timesheets.jsx'
import Operator from './screens/Operator.jsx'
import Settings from './screens/Settings.jsx'
import Automations from './screens/Automations.jsx'
import NewJob from './NewJob.jsx'
import Assistant, { AskProvider } from './Assistant.jsx'

// The map and 3D libraries are big, so they only load when the map is opened.
const LiveMap = lazy(() => import('./screens/LiveMap.jsx'))

const screens = {
  today: Today, board: Board, enquiries: Enquiries, quote: Enquiries, jobs: Jobs, job: Jobs,
  customers: Customers, customer: Customers, fleet: Fleet, asset: Fleet, crew: Crew, person: Crew,
  compliance: Compliance, billing: Billing, timesheets: Timesheets, settings: Settings, map: LiveMap, automations: Automations,
}
const parent = { quote: 'enquiries', job: 'jobs', customer: 'customers', asset: 'fleet', person: 'crew' }

export default function App() {
  const s = useStore()
  const { page, param } = useRoute()
  const [menu, setMenu] = useState(false)
  const [q, setQ] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [bell, setBell] = useState(false)
  const [meOpen, setMeOpen] = useState(false)
  const [pwOpen, setPwOpen] = useState(false)
  const [more, setMore] = useState(null)
  const [askOpen, setAskOpen] = useState(false)
  const [add, setAdd] = useState(null) // phone + button: 'pick', then 'job' or 'customer'
  const find = useRef(null)

  // The page behind the menu shouldn't scroll while it's open.
  useEffect(() => {
    if (!menu) return
    const esc = (e) => e.key === 'Escape' && setMenu(false)
    addEventListener('keydown', esc); document.body.style.overflow = 'hidden'
    return () => { removeEventListener('keydown', esc); document.body.style.overflow = '' }
  }, [menu])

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

  if (page === 'operator' || !s.office) return <Operator param={page === 'operator' ? param : null} />

  const Screen = screens[page] || Today
  const active = parent[page] || (screens[page] ? page : 'today')

  const nav = [
    ['today', 'Home', LayoutDashboard], ['board', 'Schedule', CalendarRange, counts.unalloc],
    ['enquiries', 'Enquiries & quotes', Inbox, counts.newEnq], ['jobs', 'Jobs', Briefcase], ['customers', 'Customers', Users],
    ['map', 'Live map', MapIcon], ['fleet', 'Fleet', Truck], ['crew', 'Crew', HardHat], ['compliance', 'Compliance', ShieldCheck, counts.comp],
    ['billing', 'Invoices', Receipt, counts.toInvoice], ['timesheets', 'Timesheets', Clock], ['automations', 'Automations', Zap],
  ]
  // On smaller screens these fold into More so the menu never runs off the edge.
  const folded = ['compliance', 'timesheets', 'automations']
  const tabs = ['today', 'board', 'enquiries', 'jobs'] // on the phone's bottom bar
  const foldedCount = nav.filter(([id]) => folded.includes(id)).reduce((t, n) => t + (n[3] || 0), 0)
  const groups = [['Work', nav.slice(0, 6)], ['Yard', nav.slice(6, 9)], ['Money', nav.slice(9, 11)], ['Office', nav.slice(11)]]
  const recent = [...s.activity].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 8)

  return (
    <AskProvider>
    <div className="shell">
      <header className="hdr">
        <a href="#today" className="hdr-logo"><img src={logo} alt="Craneworx crane hire service" /></a>
        <div className={`hdr-search${searchOpen ? ' open' : ''}`}>
          <Search size={15} />
          <input ref={find} type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} onBlur={() => setTimeout(() => { setQ(''); setSearchOpen(false) }, 200)} placeholder="Search jobs, customers, cranes, crew" aria-label="Search" />
          {results.length > 0 && <div className="search-pop">{results.map((r) => <a key={r.href} href={r.href}><div><div style={{ fontWeight: 600 }}>{r.t}</div><div className="small muted">{r.s}</div></div></a>)}</div>}
        </div>
        <div className="grow" />
        <button className="hdr-btn hdr-ask only-phone" onClick={() => setAskOpen(true)} aria-label="Ask the assistant"><Sparkles size={18} /></button>
        <button className="hdr-btn only-phone" onClick={() => { flushSync(() => setSearchOpen(true)); find.current?.focus() }} aria-label="Search"><Search size={20} /></button>
        <button className="hdr-new only-phone" aria-label="Add a quote, job or customer" onClick={() => setAdd('pick')}><Plus size={19} /></button>
        <button className="hdr-new hide-phone" onClick={() => go('quote', 'new')}><Plus size={15} />New quote</button>
        <a className="hdr-btn hide-phone" href="#operator" title="Operator app" aria-label="Operator app"><Smartphone size={18} /></a>
        <div className="hdr-pop-wrap hide-phone">
          <button className="hdr-btn" onClick={() => setBell((v) => !v)} aria-label="Recent activity" aria-expanded={bell}><Bell size={18} />{counts.newEnq ? <span className="hdr-dot" /> : null}</button>
          {bell && (
            <div className="hdr-pop" onMouseLeave={() => setBell(false)}>
              <div className="hdr-pop-h">Recent activity</div>
              {recent.map((x, i) => <div key={i} className="hdr-pop-i"><div>{x.text}</div><span>{x.at.slice(11, 16) ? `${x.at.slice(5, 10).split('-').reverse().join('/')} ${x.at.slice(11, 16)}` : ''}{x.by ? `, ${x.by}` : ''}</span></div>)}
            </div>
          )}
        </div>
        <a className={`hdr-btn hide-phone${active === 'settings' ? ' on' : ''}`} href="#settings" title="Rate card and settings" aria-label="Settings"><Cog size={18} /></a>
        <div className="hdr-pop-wrap hide-phone">
          <button className="hdr-me" onClick={() => setMeOpen((v) => !v)} aria-expanded={meOpen}><Avatar name={s.me.name} o /><div>{s.me.name}<small>Craneworx, Wingfield</small></div><ChevronDown size={14} /></button>
          {meOpen && (
            <div className="hdr-pop me-pop" onMouseLeave={() => setMeOpen(false)}>
              <div className="hdr-pop-h">{s.me.email}</div>
              <div className="me-pop-body">
                <button className="btn sm ghost" onClick={() => { setMeOpen(false); setPwOpen(true) }}><KeyRound size={15} />Change password</button>
                <button className="btn sm ghost" onClick={s.signOut}><LogOut size={15} />Sign out</button>
              </div>
            </div>
          )}
        </div>
      </header>
      <nav className="mnav" aria-label="Main">
        {nav.map(([id, label, Icon, count]) => (
          <a key={id} href={`#${id}`} className={`${active === id ? 'on' : ''}${folded.includes(id) ? ' nav-x' : ''}`}><Icon size={15} />{label}{count ? <span className="count">{count}</span> : null}</a>
        ))}
        <button type="button" className={`mnav-more${folded.includes(active) ? ' on' : ''}`} aria-expanded={!!more}
          onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMore(more ? null : { left: Math.min(r.left, window.innerWidth - 216) }) }}>
          <MoreHorizontal size={15} />More{foldedCount ? <span className="count">{foldedCount}</span> : null}
        </button>
        {more && (
          <div className="mnav-pop" style={{ left: more.left }} onMouseLeave={() => setMore(null)} onClick={() => setMore(null)}>
            {nav.filter(([id]) => folded.includes(id)).map(([id, label, Icon, count]) => (
              <a key={id} href={`#${id}`} className={active === id ? 'on' : ''}><Icon size={15} />{label}{count ? <span className="count">{count}</span> : null}</a>
            ))}
          </div>
        )}
      </nav>
      {menu && <div className="side-scrim" onClick={() => setMenu(false)} />}
      <aside className={`side${menu ? ' open' : ''}`} onClick={(e) => e.target.closest('a') && setMenu(false)}>
        <div className="brand"><img src={logo} alt="Craneworx" /><button className="hdr-btn" onClick={() => setMenu(false)} aria-label="Close menu"><X size={20} /></button></div>
        {groups.map(([g, items]) => (
          <div key={g}>
            <div className="group">{g}</div>
            {items.map(([id, label, Icon, count]) => (
              <a key={id} href={`#${id}`} className={`nav-a${active === id ? ' on' : ''}${tabs.includes(id) ? ' hide-phone' : ''}`}><Icon size={17} />{label}{count ? <span className="count">{count}</span> : null}</a>
            ))}
          </div>
        ))}
        <div className="group">Field</div>
        <a href="#operator" className="nav-a"><Smartphone size={17} />Operator app</a>
        <div className="foot">
          <a href="#settings" className={`nav-a${active === 'settings' ? ' on' : ''}`}><Cog size={17} />Rate card & settings</a>
          <div className="me"><Avatar name={s.me.name} o /><div>{s.me.name}<small>{s.me.email}</small></div></div>
          <button className="nav-a" onClick={() => setPwOpen(true)}><KeyRound size={17} />Change password</button>
          <button className="nav-a" onClick={s.signOut}><LogOut size={17} />Sign out</button>
        </div>
      </aside>
      <main className="content"><Suspense fallback={<p className="muted" style={{ padding: 24 }}>Loading…</p>}><Screen param={param} page={page} /></Suspense></main>
      <nav className="tabbar" aria-label="Main">
        {[['today', 'Home', LayoutDashboard], ['board', 'Schedule', CalendarRange, counts.unalloc], ['enquiries', 'Quotes', Inbox, counts.newEnq], ['jobs', 'Jobs', Briefcase]].map(([id, l, Icon, c]) => (
          <a key={id} href={`#${id}`} className={active === id ? 'on' : ''}><Icon size={21} />{l}{c ? <span className="count">{c}</span> : null}</a>
        ))}
        <button type="button" className={menu || !tabs.includes(active) ? 'on' : ''} aria-expanded={menu} onClick={() => setMenu(true)}><MoreHorizontal size={21} />More{counts.comp + counts.toInvoice ? <i className="tab-dot" /> : null}</button>
      </nav>
      {s.toast && <div className={`toast${s.toast.tone === 'err' ? ' err' : ''}`} role="status">{s.toast.text}</div>}
      {pwOpen && <PasswordModal onClose={() => setPwOpen(false)} />}
      <Assistant fab={active !== 'today'} open={askOpen} setOpen={setAskOpen} />
      {add === 'pick' && (
        <Modal title="Add" onClose={() => setAdd(null)}>
          <div className="add-list">
            <button onClick={() => { setAdd(null); go('quote', 'new') }}><FileText size={20} /><span><b>Quote</b>Price a lift and send it to the customer</span></button>
            <button onClick={() => setAdd('job')}><Briefcase size={20} /><span><b>Job</b>Book a lift straight in, no quote</span></button>
            <button onClick={() => setAdd('customer')}><UserPlus size={20} /><span><b>Customer</b>Company, contacts and terms</span></button>
          </div>
        </Modal>
      )}
      {add === 'job' && <NewJob onClose={() => setAdd(null)} onBooked={(id) => go('job', id)} />}
      {add === 'customer' && <CustomerForm onClose={() => setAdd(null)} />}
    </div>
    </AskProvider>
  )
}

export function PasswordModal({ onClose }) {
  const s = useStore()
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    const { error } = await supa.auth.updateUser({ password: pw })
    setBusy(false)
    if (error) { s.notify(error.message, 'err'); return }
    s.notify('Password changed'); onClose()
  }
  return (
    <Modal title="Change password" onClose={onClose}
      foot={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || pw.length < 8} onClick={save}>Save password</button></>}>
      <Field label="New password (8 characters or more)"><input className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
    </Modal>
  )
}
