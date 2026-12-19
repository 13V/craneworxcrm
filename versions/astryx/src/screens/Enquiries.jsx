import { useMemo, useState } from 'react'
import { Phone, Globe, FileText, Send, CheckCircle2, XCircle, Save, ArrowRight, Settings as Cog, Plus, Clock } from 'lucide-react'
import logo from '../assets/logo.webp'
import { useStore, go } from '../store.jsx'
import { company, rateCard, day, TODAY } from '../data.js'
import { money, fmtDay, fmtLong, dayLabel, time12, daysUntil, priceEstimate } from '../logic.js'
import { PageHead, Card, Stat, Badge, Alert, Modal, Field, Seg, Empty } from '../ui.jsx'
import Allocate from '../Allocate.jsx'
import './Enquiries.css'

const enqTone = { new: ['hi', 'New'], contacted: ['blue', 'Contacted'], quoted: ['green', 'Quoted'], lost: ['', 'Lost'] }
const qCols = [['draft', 'Draft'], ['sent', 'Sent'], ['accepted', 'Accepted'], ['lost', 'Lost']]
const tel = (p = '') => 'tel:' + p.replace(/\s/g, '')

export function quotePrice(s, q) {
  return priceEstimate({ asset: s.asset[q.assetId], estHours: Number(q.estHours) || 0, travel: Number(q.travel) || 0, dogman: !!q.dogman,
    pilot: !!q.pilot, permitsCost: Number(q.permitsCost) || 0, date: q.date || TODAY, start: q.start || '07:00' })
}

const ageLabel = (d) => { const n = -daysUntil(d); return n <= 0 ? 'Created today' : n === 1 ? 'Created yesterday' : `Created ${n} days ago` }

export default function Enquiries({ page, param }) {
  if (page === 'quote') return <QuoteBuilder key={param || 'new'} param={param || 'new'} />
  return <EnquiryList initial={param === 'quotes' ? 'quotes' : 'web'} />
}

/* ---------------- Enquiries and quotes list ---------------- */

function EnquiryList({ initial }) {
  const s = useStore()
  const [tab, setTab] = useState(initial)
  const newCount = s.enquiries.filter((e) => e.status === 'new').length
  const openQuotes = s.quotes.filter((q) => ['draft', 'sent'].includes(q.status)).length
  return (
    <>
      <PageHead title="Enquiries & quotes" sub="Website enquiries land here the moment they are sent. Turn one into a priced quote in a couple of minutes, then into a booked job.">
        <button className="btn primary" onClick={() => go('quote', 'new')}><Plus size={16} />New quote</button>
      </PageHead>
      <div className="enq-tabs">
        <Seg label="Enquiries or quotes" value={tab} onChange={setTab}
          options={[['web', `Website enquiries${newCount ? ` (${newCount})` : ''}`], ['quotes', `Quotes${openQuotes ? ` (${openQuotes})` : ''}`]]} />
      </div>
      {tab === 'web' ? <WebEnquiries /> : <QuotePipeline />}
    </>
  )
}

function WebEnquiries() {
  const s = useStore()
  const [filter, setFilter] = useState('open')
  const list = s.enquiries.filter((e) => filter === 'all' || (filter === 'open' ? ['new', 'contacted'].includes(e.status) : e.status === filter))
  const count = (st) => s.enquiries.filter((e) => e.status === st).length
  const mark = (e, status, msg) => { s.updateEnquiry(e.id, { status }); s.log(`${e.id} from ${e.name} marked ${status}`); s.notify(msg) }
  return (
    <div className="stack">
      <Alert tone="blue"><b>Straight from the Your lift form on your website.</b> Every enquiry sent from craneworx.net.au drops in here with the same fields the form collects, so nothing gets lost in an inbox.</Alert>
      <div className="grid g4">
        <Stat k="New" v={count('new')} d="Not contacted yet" hot={count('new') > 0} />
        <Stat k="Contacted" v={count('contacted')} d="Waiting on details" />
        <Stat k="Quoted" v={count('quoted')} d="Quote sent" />
        <Stat k="Lost" v={count('lost')} d="Went elsewhere" />
      </div>
      <div className="chips" role="group" aria-label="Filter enquiries">
        {[['open', 'Open'], ['new', 'New'], ['contacted', 'Contacted'], ['quoted', 'Quoted'], ['lost', 'Lost'], ['all', 'All']].map(([v, l]) => (
          <button key={v} className={`chip${filter === v ? ' on' : ''}`} onClick={() => setFilter(v)}>{l}</button>
        ))}
      </div>
      {list.length === 0 && <Card><Empty>No enquiries here. New ones from the website will show up straight away.</Empty></Card>}
      <div className="enq-cards">
        {list.map((e) => {
          const [tone, label] = enqTone[e.status] || ['', e.status]
          return (
            <Card key={e.id} className={`enq-card${e.status === 'new' ? ' is-new' : ''}`}>
              <div className="card-body stack">
                <div className="spread">
                  <span className="small muted row nowrap"><Globe size={14} />{dayLabel(e.received)} {time12(e.received.slice(11, 16))}, {e.id}</span>
                  <Badge tone={tone} dot>{label}</Badge>
                </div>
                <div>
                  <div className="enq-name">{e.name}</div>
                  <div className="small muted">{e.company || 'Private customer'}</div>
                </div>
                <a className="enq-phone" href={tel(e.phone)}><Phone size={16} />{e.phone}</a>
                <dl className="kv">
                  <dt>Service</dt><dd>{e.service}</dd>
                  <dt>Lift type</dt><dd>{e.liftType}</dd>
                  <dt>Where</dt><dd className="enq-where">{e.where}</dd>
                </dl>
                <div className="enq-actions">
                  {e.status === 'new' && <button className="btn" onClick={() => mark(e, 'contacted', `${e.name} marked as contacted`)}><Phone size={15} />Mark contacted</button>}
                  {e.status !== 'lost' && <button className="btn primary" onClick={() => go('quote', 'from-' + e.id)}><FileText size={15} />{e.status === 'quoted' ? 'Quote again' : 'Start quote'}</button>}
                  {!['lost', 'quoted'].includes(e.status) && <button className="btn ghost danger" onClick={() => mark(e, 'lost', `${e.id} marked as lost`)}>Mark lost</button>}
                  {e.status === 'lost' && <button className="btn ghost" onClick={() => mark(e, 'new', `${e.id} reopened`)}>Reopen</button>}
                </div>
              </div>
            </Card>
          )
        })}
      </div>
    </div>
  )
}

function QuotePipeline() {
  const s = useStore()
  const priced = useMemo(() => s.quotes.map((q) => ({ ...q, price: quotePrice(s, q) })), [s.quotes, s.assets])
  const col = (st) => priced.filter((q) => q.status === st)
  const sum = (list) => list.reduce((t, q) => t + q.price.total, 0)
  const won = col('accepted').length, lost = col('lost').length
  const winRate = won + lost ? Math.round((won / (won + lost)) * 100) : 0
  return (
    <div className="stack">
      <div className="grid g4">
        <Stat k="Open pipeline" v={money(sum([...col('draft'), ...col('sent')]))} d="Draft and sent, inc GST" hot />
        <Stat k="Waiting on a reply" v={col('sent').length} d="Quotes sent" />
        <Stat k="Won" v={money(sum(col('accepted')))} d={`${won} accepted`} />
        <Stat k="Win rate" v={`${winRate}%`} d={`${won} won, ${lost} lost`} />
      </div>
      <div className="enq-pipe" aria-label="Quote pipeline">
        {qCols.map(([st, label]) => {
          const list = col(st)
          return (
            <section key={st} className={`enq-col enq-col-${st}`}>
              <header className="enq-col-head">
                <span className="row nowrap"><b>{label}</b><span className="badge">{list.length}</span></span>
                <span className="num small">{money(sum(list))}</span>
              </header>
              <div className="enq-col-body">
                {list.length === 0 && <div className="small muted enq-col-empty">No quotes</div>}
                {list.map((q) => (
                  <a key={q.id} href={`#quote-${q.id}`} className="enq-qcard">
                    <div className="spread"><span className="small muted num">{q.id}</span><b className="num">{money(q.price.total)}</b></div>
                    <div className="enq-qtitle">{q.title}</div>
                    <div className="small">{s.customer[q.customerId]?.name || 'New customer'}</div>
                    <div className="spread small muted"><span>Lift {dayLabel(q.date)}</span><span className="row nowrap"><Clock size={12} />{ageLabel(q.created)}</span></div>
                  </a>
                ))}
              </div>
            </section>
          )
        })}
      </div>
      <div className="small muted only-phone">Swipe sideways to see every column.</div>
    </div>
  )
}

/* ---------------- Quote builder ---------------- */

const blankForm = () => ({
  customerId: '', newName: '', newPhone: '', contact: '', title: '', address: '', date: day(3), start: '07:00',
  assetId: 'A2', estHours: 4, travel: 1, dogman: false, pilot: false, permitsCost: 0, loadDesc: '', weight: '', radius: '', notes: '', enquiryId: null,
})

function initForm(s, param) {
  const f = blankForm()
  if (param.startsWith('from-')) {
    const e = s.enquiries.find((x) => x.id === param.slice(5))
    if (e) {
      const match = s.customers.find((c) => e.company && c.name.toLowerCase() === e.company.toLowerCase())
      Object.assign(f, {
        customerId: match ? match.id : 'new', newName: e.company || e.name, newPhone: e.phone, contact: e.name,
        title: `${e.liftType} lift`, loadDesc: e.liftType, notes: e.where, enquiryId: e.id,
        assetId: e.service === 'Transport' ? 'A6' : /container|machinery/i.test(e.liftType) ? 'A3' : 'A2',
      })
    }
    return { f, quote: null }
  }
  if (param.startsWith('for-')) {
    const c = s.customer[param.slice(4)]
    if (c) Object.assign(f, { customerId: c.id, contact: c.contacts[0]?.name || '', address: c.sites[0]?.address || '' })
    return { f, quote: null }
  }
  const q = s.quotes.find((x) => x.id === param)
  if (q) {
    Object.assign(f, {
      customerId: q.customerId, contact: q.contact || '', title: q.title, address: q.address || '', date: q.date, start: q.start,
      assetId: q.assetId, estHours: q.estHours, travel: q.travel, dogman: !!q.dogman, pilot: !!q.pilot, permitsCost: q.permitsCost || 0,
      loadDesc: q.load?.desc || '', weight: q.load?.weight || '', radius: q.load?.radius || '', notes: q.notes || '', enquiryId: q.enquiryId || null,
    })
    return { f, quote: q }
  }
  return { f, quote: null }
}

function QuoteBuilder({ param }) {
  const s = useStore()
  const [init] = useState(() => initForm(s, param))
  const [f, setF] = useState(init.f)
  const [quoteId, setQuoteId] = useState(init.quote?.id || null)
  const [sendOpen, setSendOpen] = useState(false)
  const [allocJob, setAllocJob] = useState(null)
  const quote = s.quotes.find((q) => q.id === quoteId)
  const status = quote?.status || 'draft'
  const missingQuote = !init.quote && !['new'].includes(param) && !param.startsWith('from-') && !param.startsWith('for-')

  const set = (k) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value
    setF((x) => {
      const n = { ...x, [k]: v }
      if (k === 'customerId' && s.customer[v]) {
        const c = s.customer[v]
        n.contact = c.contacts[0]?.name || ''
        const prevSite = s.customer[x.customerId]?.sites.some((st) => st.address === x.address)
        if (!x.address || prevSite) n.address = c.sites[0]?.address || ''
      }
      return n
    })
  }

  const cust = s.customer[f.customerId]
  const custName = f.customerId === 'new' ? f.newName || 'New customer' : cust?.name || 'Choose a customer'
  const contact = cust?.contacts.find((c) => c.name === f.contact) || cust?.contacts[0]
  const contactPhone = f.customerId === 'new' ? f.newPhone : contact?.phone
  const asset = s.asset[f.assetId]
  const price = quotePrice(s, f)
  const displayId = quoteId || `Q-${s.seq.quote}`
  const valid = fmtDay(day(rateCard.quoteValidDays), { day: 'numeric', month: 'long', year: 'numeric' })
  const canSave = (f.customerId && (f.customerId !== 'new' || f.newName.trim())) && f.title.trim() && asset

  // Writes the quote (and a new customer if needed). Returns the quote id.
  const persist = (patch = {}, msg) => {
    let customerId = f.customerId
    if (customerId === 'new') {
      const predicted = `C${s.customers.length + 1}`
      customerId = s.addCustomer({
        name: f.newName.trim(), type: f.newName === f.contact ? 'Private' : 'New customer', terms: 'Pay on completion', creditLimit: 0, since: TODAY.slice(0, 4),
        contacts: [{ name: f.contact || f.newName, role: 'Contact', phone: f.newPhone, email: '' }],
        sites: f.address ? [{ address: f.address, notes: '' }] : [], notes: f.enquiryId ? `Came in through the website (${f.enquiryId}).` : 'Added from a quote.',
      }) || predicted
      setF((x) => ({ ...x, customerId }))
    }
    const data = {
      customerId, contact: f.contact, title: f.title.trim(), address: f.address, date: f.date, start: f.start, assetId: f.assetId,
      estHours: Number(f.estHours) || 0, travel: Number(f.travel) || 0, dogman: !!f.dogman, pilot: !!f.pilot, permitsCost: Number(f.permitsCost) || 0,
      load: { desc: f.loadDesc, weight: Number(f.weight) || 0, radius: Number(f.radius) || 0 }, notes: f.notes, enquiryId: f.enquiryId, ...patch,
    }
    let id = quoteId
    if (id) s.updateQuote(id, data, msg)
    else {
      const predicted = `Q-${s.seq.quote}`
      id = s.addQuote({ status: 'draft', created: TODAY, ...data }) || predicted
      setQuoteId(id)
      if (msg) s.log(msg.replace('this quote', id))
    }
    if (f.enquiryId && patch.status !== 'lost') s.updateEnquiry(f.enquiryId, { status: 'quoted' })
    return { id, customerId, data }
  }

  const saveDraft = () => { const { id } = persist({}, null); s.notify(`${id} saved as a draft`); if (!quoteId) go('quote', id) }
  const send = () => { const { id } = persist({ status: 'sent', sentOn: TODAY }, `Quote ${quoteId || 'this quote'} sent to ${custName}`); setSendOpen(true); s.notify(`${id} marked as sent`) }
  const lose = () => { const { id } = persist({ status: 'lost' }, `Quote ${quoteId || 'this quote'} marked lost`); s.notify(`${id} marked as lost`) }
  const accept = () => {
    const predictedJob = `J-${s.seq.job}`
    const { id, customerId, data } = persist({ status: 'accepted' })
    const parts = (f.address || '').split(',').map((x) => x.trim()).filter(Boolean)
    const job = {
      customerId, contact: data.contact, title: data.title, address: data.address, suburb: parts[parts.length - 1] || 'Adelaide',
      date: data.date, start: data.start, estHours: Math.max(1, data.estHours), travel: data.travel, assetId: data.assetId, operatorId: null, dogmanId: null,
      status: 'booked', po: '', load: data.load, liftPlan: 'Level 1', swms: false, permits: [], quoteId: id, siteNotes: data.notes,
    }
    const jobId = s.addJob(job, `${id} accepted, booked as ${predictedJob}`) || predictedJob
    s.updateQuote(id, { jobId })
    s.notify(`${id} accepted. ${jobId} created, now allocate a crane and crew`)
    setAllocJob({ ...job, id: jobId })
  }

  const msgText = `Hi ${(f.contact || custName).split(' ')[0]}, here is your Craneworx quote ${displayId} for "${f.title || 'your lift'}" on ${fmtLong(f.date)} at ${time12(f.start)}: ${money(price.total, true)} inc GST. The quote is valid until ${valid}. Reply YES to lock in the date, or call Daniel on ${company.phone}. Thanks, Craneworx`

  if (missingQuote) return (
    <>
      <PageHead title="Quote not found" crumb={{ href: '#enquiries-quotes', label: 'Quotes' }} />
      <Card><Empty>We couldn’t find quote {param}. <a href="#quote-new">Start a new quote</a>.</Empty></Card>
    </>
  )

  return (
    <>
      <PageHead title={quoteId ? `Quote ${quoteId}` : 'New quote'} crumb={{ href: '#enquiries-quotes', label: 'Quotes' }}
        sub={f.enquiryId ? `Started from website enquiry ${f.enquiryId}. Check the details, pick a crane and the price updates as you go.` : 'Fill in the job and the quote prices itself from your rate card as you type.'}>
        {quote && <Badge tone={{ draft: '', sent: 'blue', accepted: 'green', lost: 'red' }[status]} dot>{status[0].toUpperCase() + status.slice(1)}</Badge>}
        {quote?.jobId && <a className="btn sm" href={`#job-${quote.jobId}`}>Open job {quote.jobId}<ArrowRight size={14} /></a>}
      </PageHead>

      <div className="enq-builder">
        <div className="stack">
          <Card title="Customer">
            <div className="card-body stack">
              <Field label="Customer">
                <select className="input" value={f.customerId} onChange={set('customerId')}>
                  <option value="">Choose a customer</option>
                  <option value="new">New customer</option>
                  {s.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              {f.customerId === 'new' && (
                <div className="grid g2">
                  <Field label="Customer or company name"><input className="input" value={f.newName} onChange={set('newName')} placeholder="e.g. Feretti Builders" /></Field>
                  <Field label="Phone"><input className="input" type="tel" value={f.newPhone} onChange={set('newPhone')} placeholder="04xx xxx xxx" /></Field>
                </div>
              )}
              <Field label="Contact">
                {cust ? (
                  <select className="input" value={f.contact} onChange={set('contact')}>
                    {cust.contacts.map((c) => <option key={c.name} value={c.name}>{c.name}, {c.role}</option>)}
                  </select>
                ) : <input className="input" value={f.contact} onChange={set('contact')} placeholder="Who we deal with on the day" />}
              </Field>
              {cust && cust.creditLimit > 0 && <div className="small muted">{cust.terms}, credit limit {money(cust.creditLimit)}, <a href={`#customer-${cust.id}`}>customer record</a></div>}
            </div>
          </Card>

          <Card title="The job">
            <div className="card-body stack">
              <Field label="Job title"><input className="input" value={f.title} onChange={set('title')} placeholder="e.g. 2 AC units onto a single storey roof" /></Field>
              <Field label="Site address">
                <input className="input" list="enq-sites" value={f.address} onChange={set('address')} placeholder="Street, suburb" />
                <datalist id="enq-sites">{(cust?.sites || []).map((st) => <option key={st.address} value={st.address} />)}</datalist>
              </Field>
              {cust?.sites.find((st) => st.address === f.address)?.notes && <Alert tone="amber"><b>Site memory:</b> {cust.sites.find((st) => st.address === f.address).notes}</Alert>}
              <div className="grid g2">
                <Field label="Date"><input className="input" type="date" value={f.date} onChange={set('date')} /></Field>
                <Field label="Start time"><input className="input" type="time" value={f.start} onChange={set('start')} /></Field>
              </div>
            </div>
          </Card>

          <Card title="Crane and hours" action={<a className="btn sm ghost" href="#settings"><Cog size={14} />Rate card</a>}>
            <div className="card-body stack">
              <Field label="Crane or truck">
                <select className="input" value={f.assetId} onChange={set('assetId')}>
                  {s.assets.map((a) => <option key={a.id} value={a.id}>{a.name}, {money(a.rate)}/hr{a.status === 'workshop' ? ', in workshop' : ''}</option>)}
                </select>
              </Field>
              <div className="grid g2">
                <Field label="Hours on site"><input className="input" type="number" min="0" step="0.5" inputMode="decimal" value={f.estHours} onChange={set('estHours')} /></Field>
                <Field label="Travel hours (yard to yard)"><input className="input" type="number" min="0" step="0.25" inputMode="decimal" value={f.travel} onChange={set('travel')} /></Field>
              </div>
              <div className="grid g2">
                <label className="check"><input type="checkbox" checked={f.dogman} onChange={set('dogman')} />Dogman ({money(rateCard.dogman)}/hr)</label>
                <label className="check"><input type="checkbox" checked={f.pilot} onChange={set('pilot')} />Pilot vehicle ({money(rateCard.pilotVehicle)}/hr)</label>
              </div>
              <Field label="Permits (at cost, $)"><input className="input" type="number" min="0" step="10" inputMode="decimal" value={f.permitsCost} onChange={set('permitsCost')} /></Field>
              <div className="small muted">Prices come from your <a href="#settings">rate card</a>: {rateCard.minHours} hour minimum, after hours and Saturday +25%, Sunday +50%.</div>
            </div>
          </Card>

          <Card title="Load">
            <div className="card-body stack">
              <Field label="Load description"><input className="input" value={f.loadDesc} onChange={set('loadDesc')} placeholder="e.g. 2 x rooftop AC units" /></Field>
              <div className="grid g2">
                <Field label="Weight (kg)"><input className="input" type="number" min="0" step="10" inputMode="numeric" value={f.weight} onChange={set('weight')} /></Field>
                <Field label="Radius (m)"><input className="input" type="number" min="0" step="0.5" inputMode="decimal" value={f.radius} onChange={set('radius')} /></Field>
              </div>
              {asset?.kind === 'crane' && Number(f.weight) / 1000 > asset.tonnes * 0.5 && (
                <Alert tone="amber">{(Number(f.weight) / 1000).toFixed(1)}t is more than half the {asset.name}’s rated capacity. Check the load chart at {f.radius || '?'}m before you send this.</Alert>
              )}
              <Field label="Notes for the customer"><textarea className="input" value={f.notes} onChange={set('notes')} placeholder="Access, timing, anything the customer should know" /></Field>
            </div>
          </Card>

          <div className="enq-btns">
            <button className="btn" disabled={!canSave} onClick={saveDraft}><Save size={16} />Save draft</button>
            <button className="btn primary" disabled={!canSave} onClick={send}><Send size={16} />{status === 'sent' ? 'Send again' : 'Send to customer'}</button>
            <button className="btn dark" disabled={!canSave || status === 'accepted'} onClick={accept}><CheckCircle2 size={16} />Mark accepted</button>
            <button className="btn ghost danger" disabled={!canSave || status === 'lost'} onClick={lose}><XCircle size={16} />Mark lost</button>
          </div>
          {!canSave && <div className="small muted">Choose a customer, add a job title and pick a crane to save or send.</div>}
        </div>

        <div className="enq-preview-wrap">
          <div className="small muted enq-preview-label">Live preview, what the customer sees</div>
          <QuoteDoc id={displayId} custName={custName} contact={f.contact} phone={contactPhone} f={f} asset={asset} price={price} valid={valid} terms={cust?.terms} />
        </div>
      </div>

      {sendOpen && (
        <Modal title={`Quote ${displayId} sent`} onClose={() => setSendOpen(false)}
          foot={<button className="btn primary" onClick={() => setSendOpen(false)}>Done</button>}>
          <Alert tone="amber"><b>Demo: nothing was sent.</b> In the real system this goes out by text and email with the PDF attached.</Alert>
          <div className="small muted">Text message to {f.contact || custName}{contactPhone ? `, ${contactPhone}` : ''}</div>
          <div className="enq-sms">{msgText}</div>
          <div className="small muted">Email to {contact?.email || 'the customer'}, subject “Craneworx quote {displayId}: {f.title}”, Quote {displayId}.pdf attached</div>
        </Modal>
      )}
      {allocJob && <Allocate job={allocJob} title="Allocate crane and crew" onClose={() => { setAllocJob(null); go('job', allocJob.id) }} />}
    </>
  )
}

function QuoteDoc({ id, custName, contact, phone, f, asset, price, valid, terms }) {
  return (
    <article className="enq-doc" aria-label={`Quote ${id} preview`}>
      <header className="enq-doc-head">
        <img src={logo} alt="Craneworx crane hire service" />
        <div className="enq-doc-co">
          <div>{company.yard}</div>
          <div>{company.phone}, {company.email}</div>
        </div>
      </header>
      <div className="enq-doc-title">
        <div>
          <div className="display enq-doc-h">Quote</div>
          <div className="enq-doc-meta num">{id}, issued {fmtDay(TODAY, { day: 'numeric', month: 'short', year: 'numeric' })}</div>
        </div>
        <div className="enq-doc-valid">Valid for {rateCard.quoteValidDays} days<br /><b>until {valid}</b></div>
      </div>
      <div className="enq-doc-grid">
        <div><span>Prepared for</span><b>{custName}</b>{contact && <div>{contact}{phone ? `, ${phone}` : ''}</div>}</div>
        <div><span>Job</span><b>{f.title || 'Job title'}</b><div>{f.address || 'Site address'}</div><div>{fmtLong(f.date)}, {time12(f.start)} start</div></div>
      </div>
      {(f.loadDesc || f.weight) && (
        <div className="enq-doc-load">Load: {f.loadDesc || 'not described'}{Number(f.weight) ? `, ${Number(f.weight).toLocaleString('en-AU')} kg` : ''}{Number(f.radius) ? ` at ${f.radius} m radius` : ''}</div>
      )}
      <table className="enq-doc-lines">
        <thead><tr><th>Item</th><th className="r">Qty</th><th className="r">Rate</th><th className="r">Amount</th></tr></thead>
        <tbody>
          {price.lines.length === 0 && <tr><td colSpan={4} className="enq-doc-empty">Pick a crane to price the job.</td></tr>}
          {price.lines.map((l) => (
            <tr key={l.label}>
              <td>{l.label}{l.note && <small>{l.note}</small>}</td>
              <td className="r num">{l.unit ? `${l.qty} ${l.unit}` : l.qty}</td>
              <td className="r num">{money(l.rate, true)}</td>
              <td className="r num">{money(l.amount, true)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {price.loading?.pct > 0 && <div className="enq-doc-note">Rates include {price.loading.label.toLowerCase()} loading for the start time.</div>}
      <div className="enq-doc-totals num">
        <div><span>Subtotal</span><span>{money(price.subtotal, true)}</span></div>
        <div><span>GST 10%</span><span>{money(price.gst, true)}</span></div>
        <div className="enq-doc-total"><span>Total inc GST</span><span>{money(price.total, true)}</span></div>
      </div>
      {f.notes && <div className="enq-doc-notes"><b>Notes</b><p>{f.notes}</p></div>}
      <div className="enq-doc-terms">
        <b>Terms</b>
        <ul>
          <li>Minimum hire is {rateCard.minHours} hours on site{asset ? ` for the ${asset.name}` : ''}, charged from arrival on site.</li>
          <li>Travel is charged yard to yard from {company.yard.split(',')[1]?.trim() || 'Wingfield'}.</li>
          <li>Cancellation: {rateCard.cancellation.toLowerCase()}.</li>
          <li>Payment terms: {terms && terms !== 'Pay on completion' ? `${terms} on your account` : 'payment on completion'}. Extra time on site is charged at the hourly rate.</li>
          <li>The customer provides safe access and ground able to take the crane’s outrigger or wheel loads.</li>
        </ul>
      </div>
      <footer className="enq-doc-foot">{company.name}, {company.serviceArea}</footer>
    </article>
  )
}
