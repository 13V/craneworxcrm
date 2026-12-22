import { useMemo, useState } from 'react'
import { CalendarPlus, Search, Phone, Mail, MapPin, Plus, FileText, AlertTriangle, Save } from 'lucide-react'
import NewJob from '../NewJob.jsx'
import { useStore, go } from '../store.jsx'
import { TODAY } from '../data.js'
import { money, fmtDay, dayLabel, time12, daysUntil, priceDocket } from '../logic.js'
import { PageHead, Card, Stat, Badge, StatusBadge, Alert, Field, Empty, Views, SortTh, sortRows, Modal } from '../ui.jsx'
import { quotePrice } from './Enquiries.jsx'
import { jobValue } from './Jobs.jsx'
import './Customers.css'

const tel = (p = '') => 'tel:' + p.replace(/\s/g, '')

function invoiceTotal(s, inv) {
  if (typeof inv.total === 'number') return inv.total
  if (typeof inv.amount === 'number') return inv.amount
  return (inv.jobIds || []).reduce((t, id) => {
    const j = s.job[id], a = j && s.asset[j.assetId]
    return t + (j?.docket && a ? priceDocket(j, a).total : 0)
  }, 0)
}

// Everything a customer owes: their unpaid invoices.
function accountOf(s, c) {
  const invs = s.invoices.filter((i) => i.customerId === c.id).map((i) => ({ ...i, amount: invoiceTotal(s, i), prior: false }))
  const all = [...invs].sort((a, b) => b.issued.localeCompare(a.issued))
  const unpaid = all.filter((i) => !['paid', 'void', 'draft'].includes(i.status))
  const owing = unpaid.reduce((t, i) => t + i.amount - (i.deposit || 0), 0)
  const overdue = unpaid.filter((i) => i.status === 'overdue' || (i.due && i.due < TODAY))
  const jobs = s.jobs.filter((j) => j.customerId === c.id).sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start))
  const past = jobs.filter((j) => j.date <= TODAY && j.status !== 'cancelled')
  return { all, owing, overdue, overdueAmt: overdue.reduce((t, i) => t + i.amount - (i.deposit || 0), 0), jobs, lastJob: past[0], overLimit: c.creditLimit > 0 && owing > c.creditLimit }
}

export default function Customers({ page, param }) {
  if (page === 'customer' && param) return <CustomerDetail key={param} id={param} />
  return <CustomerList />
}

/* ---------------- List ---------------- */

function CustomerList() {
  const s = useStore()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const [adding, setAdding] = useState(false)
  const rows = useMemo(() => s.customers.map((c) => ({ c, acc: accountOf(s, c) })), [s.customers, s.invoices, s.jobs, s.assets])
  const t = q.trim().toLowerCase()
  const shown = rows
    .filter(({ c }) => !t || [c.name, c.type, ...c.contacts.map((x) => x.name), ...c.sites.map((x) => x.address)].join(' ').toLowerCase().includes(t))
    .filter(({ acc }) => filter === 'all' || (filter === 'owing' ? acc.owing > 0 : acc.overdue.length > 0))
  const totalOwing = rows.reduce((x, r) => x + r.acc.owing, 0)
  const totalOverdue = rows.reduce((x, r) => x + r.acc.overdueAmt, 0)
  const active = rows.filter((r) => r.acc.jobs.some((j) => daysUntil(j.date) > -60)).length

  const [sort, setSort] = useState({ key: 'name', dir: 'asc' })
  const get = { name: (r) => r.c.name, type: (r) => r.c.type, terms: (r) => r.c.terms, jobs: (r) => r.acc.jobs.length, last: (r) => r.acc.lastJob?.date || '', contact: (r) => r.c.contacts[0]?.name, bal: (r) => r.acc.owing }
  const sorted = sortRows(shown, sort, get)
  return (
    <>
      <PageHead title="Customers" sub="Sites, contacts, jobs and what each one owes.">
        <button className="btn" onClick={() => setAdding(true)}><Plus size={15} />Add customer</button>
        <button className="btn primary" onClick={() => go('quote', 'new')}><Plus size={15} />New quote</button>
      </PageHead>
      {adding && <CustomerForm onClose={() => setAdding(false)} />}
      <div className="grid g4 cus-stats">
        <Stat k="Customers" v={rows.length} d={`${active} active in the last 60 days`} />
        <Stat k="Owing to you" v={money(totalOwing)} d="Unpaid invoices inc GST" />
        <Stat k="Overdue" v={money(totalOverdue)} d={`${rows.filter((r) => r.acc.overdue.length).length} customers`} hot={totalOverdue > 0} />
        <Stat k="Over credit limit" v={rows.filter((r) => r.acc.overLimit).length} d="Check before booking" />
      </div>
      <Views label="Saved views" value={filter} onChange={setFilter} options={[['all', 'All customers', rows.length], ['owing', 'Owing', rows.filter((r) => r.acc.owing > 0).length], ['overdue', 'Overdue', rows.filter((r) => r.acc.overdue.length).length]]} />
      <Card className="dg-card">
        <div className="dg-tools">
          <label className="dg-search">
            <Search size={14} />
            <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, contact or site" aria-label="Search customers" />
          </label>
          <div className="grow" />
          <span className="dg-sum small muted num">{sorted.length} customer{sorted.length === 1 ? '' : 's'}</span>
        </div>
        {sorted.length === 0 ? <Empty>{s.customers.length ? 'No customers match.' : 'No customers yet. Add one here, or they’re added when you quote someone new.'}</Empty> : (
          <div className="scroll"><table className="dg tbl-stack cus-tbl">
            <thead><tr>
              <SortTh k="name" sort={sort} setSort={setSort}>Customer</SortTh>
              <SortTh k="type" sort={sort} setSort={setSort}>Type</SortTh>
              <SortTh k="terms" sort={sort} setSort={setSort}>Terms</SortTh>
              <SortTh k="jobs" sort={sort} setSort={setSort} className="r">Jobs</SortTh>
              <SortTh k="last" sort={sort} setSort={setSort}>Last job</SortTh>
              <SortTh k="contact" sort={sort} setSort={setSort}>Main contact</SortTh>
              <th>Phone</th>
              <SortTh k="bal" sort={sort} setSort={setSort} className="r">Balance</SortTh>
            </tr></thead>
            <tbody>
              {sorted.map(({ c, acc }) => {
                const ct = c.contacts[0]
                return (
                  <tr key={c.id} className="click" onClick={() => go('customer', c.id)}>
                    <td className="dg-main"><a href={`#customer-${c.id}`} className="cus-name" onClick={(e) => e.stopPropagation()}>{c.name}</a></td>
                    <td className="hide-s dg-clip">{c.type}</td>
                    <td className="sub">{c.terms}<span className="only-phone">, {acc.jobs.length} job{acc.jobs.length === 1 ? '' : 's'}{acc.lastJob ? `, last ${dayLabel(acc.lastJob.date)}` : ''}</span></td>
                    <td className="hide-s r num">{acc.jobs.length}</td>
                    <td className="hide-s">{acc.lastJob ? dayLabel(acc.lastJob.date) : <span className="muted">None yet</span>}</td>
                    <td className="sub">{ct?.name}<span className="only-phone">{ct ? <>, <a className="cus-tel" href={tel(ct.phone)} onClick={(e) => e.stopPropagation()}>{ct.phone}</a></> : null}</span></td>
                    <td className="hide-s">{ct && <a className="cus-tel" href={tel(ct.phone)} onClick={(e) => e.stopPropagation()}>{ct.phone}</a>}</td>
                    <td className="r">
                      <span className={`num cus-bal${acc.overdue.length ? ' bad' : ''}`}>{acc.owing ? money(acc.owing) : '$0'}</span>
                      {acc.overLimit ? <Badge tone="red">Over limit</Badge> : acc.overdue.length ? <Badge tone="red">Overdue</Badge> : null}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table></div>
        )}
      </Card>
    </>
  )
}

/* ---------------- Detail ---------------- */

function CustomerDetail({ id }) {
  const s = useStore()
  const c = s.customer[id]
  const [siteSel, setSiteSel] = useState('')
  const [newAddr, setNewAddr] = useState('')
  const [note, setNote] = useState('')
  const [notes, setNotes] = useState(c?.notes || '')
  const [tab, setTab] = useState('overview')
  const [edit, setEdit] = useState(false)
  const [booking, setBooking] = useState(false)
  if (!c) return (
    <>
      <PageHead title="Customer not found" crumb={{ href: '#customers', label: 'Customers' }} />
      <Card><Empty>We couldn’t find that customer. <a href="#customers">Back to customers</a>.</Empty></Card>
    </>
  )
  const acc = accountOf(s, c)
  const quotes = s.quotes.filter((q) => q.customerId === c.id)
  const billed = acc.all.reduce((t, i) => t + i.amount, 0)
  const upcoming = acc.jobs.filter((j) => j.date >= TODAY && ['booked', 'confirmed', 'onsite'].includes(j.status))
  const target = siteSel || (c.sites[0]?.address ?? '__new')

  const addNote = (e) => {
    e.preventDefault()
    const text = note.trim()
    if (!text) return
    if (target === '__new') {
      if (!newAddr.trim()) return
      s.updateCustomer(c.id, { sites: [...c.sites, { address: newAddr.trim(), notes: text }] })
      s.notify(`Site saved for ${c.name}`)
      setSiteSel(newAddr.trim()); setNewAddr('')
    } else {
      s.updateCustomer(c.id, { sites: c.sites.map((st) => (st.address === target ? { ...st, notes: st.notes ? `${st.notes} ${text}` : text } : st)) })
      s.notify('Site note saved. Crews see it on every job at this address')
    }
    s.log(`Site note added for ${c.name}`)
    setNote('')
  }
  const saveNotes = () => { s.updateCustomer(c.id, { notes }); s.notify('Notes saved') }

  const tabs = [['overview', 'Overview'], ['jobs', `Jobs (${acc.jobs.length})`], ['sites', `Sites (${c.sites.length})`], ['money', 'Quotes & invoices']]
  return (
    <>
      <PageHead crumb={{ href: '#customers', label: 'Customers' }} title={c.name} badge={acc.overLimit ? <Badge tone="red">Over limit</Badge> : acc.overdue.length ? <Badge tone="red">Overdue</Badge> : <Badge tone="green">Account OK</Badge>}
        sub={<>{c.type}, customer since {c.since}, {c.terms}</>}>
        {c.contacts[0] && <a className="btn" href={tel(c.contacts[0].phone)}><Phone size={15} />Call {c.contacts[0].name.split(' ')[0]}</a>}
        <button className="btn" onClick={() => setEdit(true)}>Edit</button>
        <button className="btn" onClick={() => setBooking(true)}><CalendarPlus size={15} />New job</button>
        <button className="btn primary" onClick={() => go('quote', 'for-' + c.id)}><FileText size={15} />New quote</button>
      </PageHead>
      {booking && <NewJob customerId={c.id} onClose={() => setBooking(false)} onBooked={(id) => go('job', id)} />}
      {edit && <CustomerForm customer={c} onClose={() => setEdit(false)} />}

      {acc.overLimit && <div className="cus-alert"><Alert tone="red"><b>Over credit limit.</b> {money(acc.owing)} owing against a {money(c.creditLimit)} limit. Talk to accounts before booking more work.</Alert></div>}
      {acc.overdue.length > 0 && <div className="cus-alert"><Alert tone="amber"><b>{money(acc.overdueAmt)} overdue</b> on {acc.overdue.map((i) => i.id).join(', ')}. Oldest due {fmtDay(acc.overdue.map((i) => i.due).sort()[0])}.</Alert></div>}

      <div className="grid g4 cus-stats">
        <Stat k="Balance owing" v={money(acc.owing)} d={acc.overdue.length ? `${money(acc.overdueAmt)} overdue` : 'Nothing overdue'} hot={acc.overdue.length > 0} />
        <Stat k="Credit limit" v={c.creditLimit ? money(c.creditLimit) : 'None'} d={c.creditLimit ? `${Math.round((acc.owing / c.creditLimit) * 100)}% used` : 'Pays on completion'} />
        <Stat k="Jobs" v={acc.jobs.length} d={`${upcoming.length} coming up`} />
        <Stat k="Invoiced" v={money(billed)} d="On the system, inc GST" />
      </div>

      <div className="rec-tabs" role="tablist" aria-label="Customer sections">
        {tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
      </div>

      <div className="rec-grid">
        <div className="stack rec-body">
          {tab === 'overview' && <>
            <Card title="Recent jobs" action={<button className="btn sm ghost" onClick={() => setTab('jobs')}>All {acc.jobs.length} jobs</button>}>
            {acc.jobs.length === 0 ? <Empty>No jobs yet. <a href={`#quote-for-${c.id}`}>Quote their first lift</a>.</Empty> : (
              <div className="scroll"><table className="dg tbl-stack">
                <thead><tr><th>Job</th><th>Date</th><th>Crane</th><th>Status</th><th className="r">Value</th></tr></thead>
                <tbody>
                  {acc.jobs.slice(0, 6).map((j) => (
                    <tr key={j.id} className="click" onClick={() => go('job', j.id)}>
                      <td><a href={`#job-${j.id}`} className="cus-name" onClick={(e) => e.stopPropagation()}>{j.title}</a><div className="small muted num">{j.id}, {j.suburb}</div></td>
                      <td className="sub">{dayLabel(j.date)}, {time12(j.start)}</td>
                      <td className="sub">{s.asset[j.assetId]?.name || 'Not allocated'}</td>
                      <td className="sub"><StatusBadge status={j.status} /></td>
                      <td className="r num">{s.asset[j.assetId] ? money(jobValue(j, s.asset[j.assetId]).subtotal) : <span className="muted">Not priced</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </Card>

          </>}
          {tab === 'jobs' && <>
          <Card title="Job history" action={<span className="small muted">{acc.jobs.length} jobs</span>}>
            {acc.jobs.length === 0 ? <Empty>No jobs yet. <a href={`#quote-for-${c.id}`}>Quote their first lift</a>.</Empty> : (
              <div className="scroll"><table className="dg tbl-stack">
                <thead><tr><th>Job</th><th>Date</th><th>Crane</th><th>Status</th><th className="r">Value</th></tr></thead>
                <tbody>
                  {acc.jobs.map((j) => (
                    <tr key={j.id} className="click" onClick={() => go('job', j.id)}>
                      <td><a href={`#job-${j.id}`} className="cus-name" onClick={(e) => e.stopPropagation()}>{j.title}</a><div className="small muted num">{j.id}, {j.suburb}</div></td>
                      <td className="sub">{dayLabel(j.date)}, {time12(j.start)}</td>
                      <td className="sub">{s.asset[j.assetId]?.name || 'Not allocated'}</td>
                      <td className="sub"><StatusBadge status={j.status} /></td>
                      <td className="r num">{s.asset[j.assetId] ? money(jobValue(j, s.asset[j.assetId]).subtotal) : <span className="muted">Not priced</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </Card>

          </>}
          {tab === 'sites' && <>
          <Card title="Saved sites" action={<span className="small muted">Site memory</span>}>
            {c.sites.length === 0 ? <div className="card-body small muted">No sites saved yet. Add one below and every crew sent there sees the notes.</div> : (
              <div className="list">
                {c.sites.map((st) => (
                  <div key={st.address} className="li cus-site">
                    <MapPin size={18} className="cus-site-ic" />
                    <div className="grow">
                      <div className="t">{st.address}</div>
                      <div className="s cus-site-notes">{st.notes || 'No notes yet'}</div>
                    </div>
                    {/powerline|HV|induction|airport|permit/i.test(st.notes) && <AlertTriangle size={16} className="cus-site-warn" aria-label="Has a hazard note" />}
                  </div>
                ))}
              </div>
            )}
            <form className="card-body stack cus-site-form" onSubmit={addNote}>
              <div className="small muted">Add something the next crew should know: powerlines, rear gate, soft ground, who to ask for.</div>
              <div className="grid g2">
                <Field label="Site">
                  <select className="input" value={target} onChange={(e) => setSiteSel(e.target.value)}>
                    {c.sites.map((st) => <option key={st.address} value={st.address}>{st.address}</option>)}
                    <option value="__new">New site address</option>
                  </select>
                </Field>
                {target === '__new' && <Field label="Address"><input className="input" value={newAddr} onChange={(e) => setNewAddr(e.target.value)} placeholder="Street, suburb" /></Field>}
              </div>
              <Field label="Note"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Use the rear gate off the lane, overhead lines on the street side" /></Field>
              <div><button className="btn dark" type="submit" disabled={!note.trim() || (target === '__new' && !newAddr.trim())}><Plus size={16} />Add site note</button></div>
            </form>
          </Card>

          </>}
          {tab === 'money' && <>
          <div className="grid g2">
            <Card title="Quotes" className={quotes.length === 0 ? 'hide-phone' : ''}>
              {quotes.length === 0 ? <Empty>No quotes yet.</Empty> : (
                <div className="list">
                  {quotes.map((q) => (
                    <a key={q.id} href={`#quote-${q.id}`} className="li">
                      <div className="grow"><div className="t">{q.title}</div><div className="s num">{q.id}, {fmtDay(q.date)}</div></div>
                      <div className="cus-right"><div className="num">{money(quotePrice(s, q).total)}</div><Badge tone={{ sent: 'blue', accepted: 'green', lost: 'red', draft: '' }[q.status]}>{q.status[0].toUpperCase() + q.status.slice(1)}</Badge></div>
                    </a>
                  ))}
                </div>
              )}
            </Card>
            <Card title="Invoices">
              {acc.all.length === 0 ? <Empty>No invoices yet.</Empty> : (
                <div className="list">
                  {acc.all.map((i) => {
                    const late = !['paid', 'void'].includes(i.status) && (i.status === 'overdue' || i.due < TODAY)
                    return (
                      <a key={i.id} href="#billing" className="li">
                        <div className="grow"><div className="t num">{i.id}</div><div className="s">Issued {fmtDay(i.issued)}, due {fmtDay(i.due)}{i.prior ? ', older balance' : ''}</div></div>
                        <div className="cus-right"><div className="num">{money(i.amount)}</div><Badge tone={i.status === 'paid' ? 'green' : late ? 'red' : 'blue'}>{i.status === 'paid' ? 'Paid' : late ? 'Overdue' : 'Unpaid'}</Badge></div>
                      </a>
                    )
                  })}
                </div>
              )}
            </Card>
          </div>
          </>}
        </div>

        <aside className="stack rec-side">
          <Card title="Contacts" action={<button className="btn sm" onClick={() => setEdit(true)}>Edit</button>}>
            <div className="list">
              {c.contacts.length === 0 && <div className="card-body small muted">No contacts yet.</div>}
              {c.contacts.map((ct) => (
                <div key={ct.name + ct.role} className="li cus-contact">
                  <div className="grow">
                    <div className="t">{ct.name}</div>
                    <div className="s">{ct.role}</div>
                    <a className="cus-tel" href={tel(ct.phone)}><Phone size={14} />{ct.phone}</a>
                    {ct.email && <div className="s cus-email"><Mail size={13} />{ct.email}</div>}
                  </div>
                </div>
              ))}
            </div>
          </Card>
          <Card title="Account" className="hide-phone">
            <div className="card-body">
              <dl className="kv">
                <dt>Type</dt><dd>{c.type}</dd>
                <dt>Terms</dt><dd>{c.terms}</dd>
                <dt>Credit limit</dt><dd className="num">{c.creditLimit ? money(c.creditLimit) : 'None, pay on completion'}</dd>
                <dt>Owing</dt><dd className={`num${acc.overdue.length ? ' cus-bad' : ''}`}>{money(acc.owing)}</dd>
                <dt>Since</dt><dd>{c.since}</dd>
              </dl>
            </div>
          </Card>
          <Card title="Notes">
            <div className="card-body stack">
              <textarea className="input" value={notes} onChange={(e) => setNotes(e.target.value)} aria-label="Customer notes" />
              <div><button className="btn sm" onClick={saveNotes} disabled={notes === c.notes}><Save size={14} />Save notes</button></div>
            </div>
          </Card>
          {upcoming.length > 0 && (
            <Card title="Coming up" className="hide-phone">
              <div className="list">
                {upcoming.map((j) => (
                  <a key={j.id} href={`#job-${j.id}`} className="li">
                    <div className="grow"><div className="t">{j.title}</div><div className="s">{dayLabel(j.date)}, {time12(j.start)}, {j.suburb}</div></div>
                    <StatusBadge status={j.status} />
                  </a>
                ))}
              </div>
            </Card>
          )}
        </aside>
      </div>
    </>
  )
}

const TERMS = ['Pay on completion', '7 days', '14 days', '30 days', '30 days EOM']

// Add a customer or edit their details and contacts. Invoices and statements
// go to the contact whose role mentions "Accounts", otherwise the first contact.
export function CustomerForm({ customer, onClose }) {
  const s = useStore()
  const [f, setF] = useState({ name: customer?.name || '', type: customer?.type || '', terms: customer?.terms || TERMS[0], creditLimit: customer?.creditLimit || 0 })
  const [contacts, setContacts] = useState(() => (customer?.contacts.length ? customer.contacts.map((x) => ({ ...x })) : [{ name: '', role: '', phone: '', email: '' }]))
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const setC = (i, k) => (e) => setContacts((list) => list.map((x, n) => (n === i ? { ...x, [k]: e.target.value } : x)))
  const save = async () => {
    const doc = { name: f.name.trim(), type: f.type.trim() || 'Customer', terms: f.terms, creditLimit: Number(f.creditLimit) || 0,
      contacts: contacts.map((x) => ({ name: x.name.trim(), role: x.role.trim() || 'Contact', phone: x.phone.trim(), email: x.email.trim() })).filter((x) => x.name) }
    if (customer) { s.updateCustomer(customer.id, doc); s.log(`${doc.name} details updated`); s.notify(`${doc.name} saved`); onClose(); return }
    setBusy(true)
    const id = await s.addCustomer({ ...doc, since: TODAY.slice(0, 4), sites: [], notes: '' })
    setBusy(false)
    if (id) { s.log(`Customer ${doc.name} added`); s.notify(`${doc.name} added`); onClose(); go('customer', id) }
  }
  return (
    <Modal wide title={customer ? `Edit ${customer.name}` : 'Add a customer'} onClose={onClose}
      foot={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!f.name.trim() || busy} onClick={save}>{customer ? 'Save' : 'Add customer'}</button></>}>
      <div className="form-grid">
        <Field label="Customer or company name"><input className="input" value={f.name} onChange={set('name')} /></Field>
        <Field label="Type of business"><input className="input" value={f.type} onChange={set('type')} placeholder="e.g. Builder, Pool installer, Private" /></Field>
        <Field label="Payment terms"><select className="input" value={f.terms} onChange={set('terms')}>{[...new Set([...TERMS, f.terms])].map((t) => <option key={t}>{t}</option>)}</select></Field>
        <Field label="Credit limit ($, 0 for none)"><input className="input" type="number" min="0" step="500" value={f.creditLimit} onChange={set('creditLimit')} /></Field>
      </div>
      <div className="lab" style={{ fontSize: 13, fontWeight: 600 }}>Contacts</div>
      {contacts.map((x, i) => (
        <div key={i} className="form-grid">
          <Field label="Name"><input className="input" value={x.name} onChange={setC(i, 'name')} /></Field>
          <Field label="Role (use “Accounts” for who gets invoices)"><input className="input" value={x.role} onChange={setC(i, 'role')} /></Field>
          <Field label="Mobile"><input className="input" type="tel" value={x.phone} onChange={setC(i, 'phone')} /></Field>
          <Field label="Email"><input className="input" type="email" value={x.email} onChange={setC(i, 'email')} /></Field>
        </div>
      ))}
      <div><button className="btn sm" onClick={() => setContacts((l) => [...l, { name: '', role: '', phone: '', email: '' }])}><Plus size={14} />Add another contact</button></div>
    </Modal>
  )
}
