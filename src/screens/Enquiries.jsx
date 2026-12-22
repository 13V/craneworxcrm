import { useMemo, useRef, useState } from 'react'
import { Phone, Globe, FileText, Send, CheckCircle2, XCircle, Save, ArrowRight, Settings as Cog, Plus, Clock, Eye, Link2, Copy, FileSignature } from 'lucide-react'
import { useStore, go, sendResult } from '../store.jsx'
import { quoteEmail } from '../emails.js'
import { company, rateCard, deposits, day, TODAY } from '../data.js'
import { money, fmtDay, fmtLong, dayLabel, time12, daysUntil, priceEstimate, pctText, newCustomerDoc, suburbOf, depositHeld, hasAccount, stripeUrl } from '../logic.js'
import { useUnsaved } from '../unsaved.js'
import { PageHead, Card, Stat, Badge, Alert, Modal, Field, Seg, Empty } from '../ui.jsx'
import Allocate from '../Allocate.jsx'
import QuoteDoc from '../QuoteDoc.jsx'
import './Enquiries.css'

const enqTone = { new: ['hi', 'New'], contacted: ['blue', 'Contacted'], quoted: ['green', 'Quoted'], lost: ['', 'Lost'] }
const qCols = [['draft', 'Draft'], ['sent', 'Sent'], ['accepted', 'Accepted'], ['lost', 'Lost']]
const tel = (p = '') => 'tel:' + p.replace(/\s/g, '')

export function quotePrice(s, q) {
  const est = priceEstimate({ asset: s.asset[q.assetId], estHours: Number(q.estHours) || 0, travel: Number(q.travel) || 0, dogman: !!q.dogman,
    pilot: !!q.pilot, permitsCost: Number(q.permitsCost) || 0, date: q.date || TODAY, start: q.start || '07:00' })
  // Once a quote has gone out, its total stays what the customer was sent, even if rates change later.
  return q.sentTotal != null && q.status && q.status !== 'draft' ? { ...est, total: q.sentTotal } : est
}

// The parts of a sent quote the customer agreed to. If any differ from what was sent, their link is on hold.
const changedSinceSent = (q) => q.status === 'sent' && !!q.sentSnap && Object.entries(q.sentSnap).some(([k, v]) => {
  const now = q[k]
  return v && typeof v === 'object' ? Object.keys(v).some((x) => v[x] !== now?.[x]) : (v ?? null) !== (now ?? null)
})
const stampText = (at) => (at ? `${dayLabel(at)} ${time12(at.slice(11))}` : '')
// The booking a quote turns into, whether the office or the customer accepts it.
const jobFrom = (id, d, deposit) => ({
  customerId: d.customerId, contact: d.contact, title: d.title, address: d.address, suburb: suburbOf(d.address),
  date: d.date, start: d.start, estHours: Math.max(1, d.estHours), travel: d.travel, assetId: d.assetId, operatorId: null, dogmanId: null,
  status: 'booked', po: '', load: d.load, liftPlan: 'Level 1', swms: false, permits: [], quoteId: id, siteNotes: d.notes, ...(deposit ? { deposit } : {}),
})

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
      <PageHead title="Enquiries & quotes" sub="Website enquiries, quotes sent and quotes won.">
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
      {s.links && !s.links.website && <Alert tone="amber"><b>The website form isn’t linked yet.</b> Once it is, every enquiry sent from craneworx.net.au drops in here as well as being emailed to the yard.</Alert>}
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
                  {e.liftType && <><dt>Lift type</dt><dd>{e.liftType}</dd></>}
                  {e.weight && <><dt>Weight</dt><dd>{e.weight}</dd></>}
                  {e.access && <><dt>Access</dt><dd>{e.access}</dd></>}
                  {e.where && <><dt>Details</dt><dd className="enq-where">{e.where}</dd></>}
                  {e.email && <><dt>Email</dt><dd className="enq-where"><a href={`mailto:${e.email}`}>{e.email}</a></dd></>}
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
                    <div className="spread small muted"><span>Lift {dayLabel(q.date)}</span><span className="row nowrap">{st === 'sent' && q.signedAt ? <><FileSignature size={12} />Signed, awaiting deposit</> : st === 'sent' && q.linkViewedAt ? <><Eye size={12} />Opened {stampText(q.linkViewedAt)}</> : <><Clock size={12} />{ageLabel(q.created)}</>}</span></div>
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
  customerId: '', newName: '', newPhone: '', newEmail: '', contact: '', title: '', address: '', date: day(3), start: '07:00',
  assetId: '', estHours: 4, travel: 1, dogman: false, pilot: false, permitsCost: 0, loadDesc: '', weight: '', radius: '', notes: '', enquiryId: null,
})

function initForm(s, param) {
  const f = blankForm()
  const pick = (test) => (s.assets.find(test) || s.assets[0])?.id || ''
  f.assetId = pick((a) => a.kind === 'crane')
  if (param.startsWith('from-')) {
    const e = s.enquiries.find((x) => x.id === param.slice(5))
    if (e) {
      const match = s.customers.find((c) => e.company && c.name.toLowerCase() === e.company.toLowerCase())
      Object.assign(f, {
        customerId: match ? match.id : 'new', newName: e.company || e.name, newPhone: e.phone, newEmail: e.email || '', contact: e.name,
        title: e.liftType ? `${e.liftType} lift` : e.service || '', loadDesc: [e.liftType, e.weight].filter(Boolean).join(', '), notes: e.where, enquiryId: e.id,
        assetId: /transport/i.test(e.service || '') ? pick((a) => a.kind === 'truck') : f.assetId,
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
  const preview = useRef(null)
  const [sendOpen, setSendOpen] = useState(false)
  const [sendTo, setSendTo] = useState({ sms: false, phone: '', email: false, address: '', deposit: false })
  const [copyOpen, setCopyOpen] = useState(null)
  const [busy, setBusy] = useState(false)
  const [allocJob, setAllocJob] = useState(null)
  const [leaving, setLeaving] = useState(null)
  const unsaved = useUnsaved(setLeaving)
  const quote = s.quotes.find((q) => q.id === quoteId)
  const status = quote?.status || 'draft'
  const missingQuote = !init.quote && !['new'].includes(param) && !param.startsWith('from-') && !param.startsWith('for-')

  const set = (k) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value
    unsaved.touch()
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
  const contactEmail = f.customerId === 'new' ? f.newEmail : contact?.email
  const asset = s.asset[f.assetId]
  const price = quotePrice(s, f)
  const displayId = quoteId || `Q-${s.seq.quote}`
  const valid = fmtDay(day(rateCard.quoteValidDays), { day: 'numeric', month: 'long', year: 'numeric' })
  const canSave = (f.customerId && (f.customerId !== 'new' || f.newName.trim())) && f.title.trim() && asset

  // Writes the quote (and a new customer if needed). Resolves to the ids, or null if saving failed.
  const persist = async (patch = {}, msg) => {
    let customerId = f.customerId
    if (customerId === 'new') {
      customerId = await s.addCustomer(newCustomerDoc(f, f.enquiryId ? `Came in through the website (${f.enquiryId}).` : 'Added from a quote.'))
      if (!customerId) return null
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
      id = await s.addQuote({ status: 'draft', created: TODAY, ...data })
      if (!id) return null
      setQuoteId(id)
      if (msg) s.log(msg.replace('this quote', id))
    }
    unsaved.clear()
    if (f.enquiryId && patch.status !== 'lost') s.updateEnquiry(f.enquiryId, { status: 'quoted' })
    return { id, customerId, data }
  }

  const guard = (fn) => async () => { if (busy) return; setBusy(true); try { await fn() } finally { setBusy(false) } }
  const saveDraft = guard(async () => { const r = await persist({}, null); if (!r) return; s.notify(status === 'draft' ? `${r.id} saved as a draft` : `${r.id} saved`); if (!quoteId) go('quote', r.id) })
  const saveAndLeave = guard(async () => { const r = await persist({}, null); if (!r) return; s.notify(`${r.id} saved`); leaving.leave() })
  const stay = () => { leaving.stay(); setLeaving(null) }
  const lose = guard(async () => { const r = await persist({ status: 'lost' }, `Quote ${quoteId || 'this quote'} marked lost`); if (r) s.notify(`${r.id} marked as lost`) })
  const held = depositHeld(quote?.depositPaid)
  const canDeposit = !!s.cards?.on && deposits.pct > 0 && !quote?.depositPaid
  const depositAmount = Math.round(price.total * deposits.pct) / 100
  const showCopy = guard(async () => { const c = await s.signedCopy(quoteId); if (c) setCopyOpen(c); else s.notify('Couldn’t load the signed copy. Try again', 'err') })
  const openSend = () => { setSendTo({ sms: !!contactPhone && !!s.links?.sms, phone: contactPhone || '', email: !!contactEmail && !!s.links?.email, address: contactEmail || '', deposit: canDeposit && !hasAccount(cust) }); setSendOpen(true) }
  // Saves the quote, makes the customer's link with the price frozen at what they're shown, then texts and emails it.
  const send = guard(async () => {
    const r = await persist({}, null)
    if (!r) return
    const { id, customerId, data } = r
    const who = f.contact || custName
    const view = {
      id, custName, contact: f.contact, craneName: asset.name, price, valid, terms: cust?.terms || null, issued: TODAY,
      f: { title: data.title, address: f.address, date: f.date, start: f.start, loadDesc: f.loadDesc, weight: f.weight, radius: f.radius, notes: f.notes },
      company: { name: company.name, yard: company.yard, phone: company.phone, email: company.email, serviceArea: company.serviceArea },
      rate: { minHours: rateCard.minHours, quoteValidDays: rateCard.quoteValidDays, cancellation: rateCard.cancellation },
      ...(sendTo.deposit ? { deposit: { amount: depositAmount, pct: deposits.pct, terms: deposits.terms } } : {}),
    }
    const linkUrl = await s.sendQuoteLink(id, { sent: { ...data, customerId, sentOn: TODAY, sentTotal: price.total }, view, job: jobFrom(id, data, quote?.depositPaid),
      expires: day(rateCard.quoteValidDays), deposit: sendTo.deposit ? depositAmount : 0, email: sendTo.address || contactEmail }, `Quote ${id} sent to ${custName}`)
    if (!linkUrl) return
    const out = []
    if (sendTo.sms) out.push(sendResult(await s.sendSms(sendTo.phone, smsFor(id, linkUrl, sendTo.deposit), id), 'Text', who))
    if (sendTo.email) {
      const m = quoteEmail({ id, contact: who, f, price, valid, terms: cust?.terms, from: s.me.name, link: linkUrl, deposit: view.deposit })
      out.push(sendResult(await s.sendEmail(sendTo.address, m.subject, m, id), 'Email', who))
    }
    s.notify(out.length ? out.join('. ') : `${id} marked as sent. Copy the link to share it`, out.some((x) => /not sent/.test(x)) ? 'err' : 'ok')
    setSendOpen(false)
    if (!quoteId) go('quote', id)
  })
  const copy = async (text, done) => {
    try { await navigator.clipboard.writeText(text); s.notify(done) } catch { s.notify('Couldn’t copy. Press and hold the link to copy it', 'err') }
  }
  const accept = guard(async () => {
    const r = await persist({ status: 'accepted' })
    if (!r) return
    const { id, data } = r
    const job = jobFrom(id, data, quote?.depositPaid)
    const jobId = await s.addJob(job, (n) => `${id} accepted, booked as ${n}`)
    if (!jobId) return
    s.updateQuote(id, { jobId, depositHold: null })
    s.notify(`${id} accepted. ${jobId} created, now allocate a crane and crew`)
    setAllocJob({ ...job, id: jobId })
  })

  const smsFor = (id, link, dep) => `Hi ${(f.contact || custName).split(' ')[0]}, your Craneworx quote ${id} for "${f.title || 'your lift'}" on ${fmtLong(f.date)} at ${time12(f.start)} is ${money(price.total, true)} inc GST, valid until ${valid}. See it and ${dep ? 'sign it and pay the deposit' : 'sign it'} here: ${link} Questions? Call ${company.phone}. Craneworx`
  const msgText = smsFor(displayId, `${location.host}/q#…`, sendTo.deposit)
  const isAccepted = status === 'accepted' || !!quote?.jobId
  const paused = !!quote && changedSinceSent(quote)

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
          {quote?.linkUrl && status !== 'draft' && (
            <Card title="Customer’s link" action={status === 'sent' && !paused && <span className="row nowrap" style={{ gap: 6 }}>
              <button className="btn sm" onClick={() => copy(quote.linkUrl, 'Link copied')}><Link2 size={14} />Copy link</button>
              <button className="btn sm" onClick={() => copy(smsFor(quoteId, quote.linkUrl, quote.deposit > 0), 'Message copied, paste it into a text')}><Copy size={14} />Copy message</button></span>}>
              <div className="card-body stack">
                {quote.depositHold && <Alert tone="red"><b>Deposit paid, but no job booked.</b> The quote had changed or closed before the payment arrived. Call the customer, then mark it accepted, send a new version or refund it.</Alert>}
                {quote.acceptedVia === 'link' ? <Alert tone="green"><b>Signed and accepted</b> by {quote.acceptedBy}, {stampText(quote.acceptedAt)}. Booked as <a href={`#job-${quote.jobId}`}>{quote.jobId}</a>. Check the crane is free and allocate a crew.</Alert>
                  : status === 'accepted' ? <div className="small muted">Accepted. The customer’s link now says the job is booked.</div>
                  : status === 'lost' ? <Alert tone="red">{quote.lostVia === 'link' ? <><b>Declined online.</b> {quote.lostReason || 'No reason given.'}</> : 'Marked lost. The customer’s link no longer works.'} You can send the quote again if things change.</Alert>
                  : paused ? <Alert tone="amber"><b>The link is on hold.</b> This quote has changed since it was sent, so the customer can’t accept the old version. Send it again to give them a new link.</Alert>
                  : <>
                    <a className="enq-link" href={quote.linkUrl} onClick={(e) => { e.preventDefault(); copy(quote.linkUrl, 'Link copied') }}>{quote.linkUrl.replace(/^https?:\/\//, '')}</a>
                    <div className="small muted">{quote.signedAt ? <><b>Signed by {quote.signedBy}</b>, {stampText(quote.signedAt)}. The {money(quote.deposit, true)} deposit isn’t paid yet, so the job isn’t booked.</> : quote.linkViewedAt ? `Opened ${stampText(quote.linkViewedAt)}, no answer yet.` : 'Not opened yet.'}{quote.deposit > 0 && !quote.signedAt ? ` Asks for a ${money(quote.deposit, true)} deposit.` : ''} The customer can use the link until {fmtDay(quote.linkExpires < quote.date ? quote.linkExpires : quote.date)}.</div>
                  </>}
                {(quote.signedAt || quote.depositPaid) && <div className="row">
                  {quote.signedAt && <button className="btn sm" disabled={busy} onClick={showCopy}><FileSignature size={14} />Signed copy</button>}
                  {quote.depositPaid && <a className="btn sm" href={stripeUrl(quote.depositPaid)} target="_blank" rel="noreferrer">{money(held, true)} deposit{quote.depositPaid.refunded ? ' after refund' : ' paid'}{quote.depositPaid.test ? ' (test)' : ''}</a>}
                </div>}
              </div>
            </Card>
          )}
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
                <>
                  <Field label="Customer or company name"><input className="input" value={f.newName} onChange={set('newName')} /></Field>
                  <div className="grid g2">
                    <Field label="Phone"><input className="input" type="tel" value={f.newPhone} onChange={set('newPhone')} placeholder="04xx xxx xxx" /></Field>
                    <Field label="Email"><input className="input" type="email" value={f.newEmail} onChange={set('newEmail')} /></Field>
                  </div>
                </>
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
              <div className="small muted">Prices come from your <a href="#settings">rate card</a>: {rateCard.minHours} hour minimum, after hours and Saturday +{pctText(rateCard.afterHours)}, Sunday and public holidays +{pctText(rateCard.sunday)}.</div>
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
            <button className="btn" disabled={!canSave || busy} onClick={saveDraft}><Save size={16} />{status === 'draft' ? 'Save draft' : 'Save changes'}</button>
            <button className="btn primary hide-phone" disabled={!canSave || busy || isAccepted} onClick={openSend}><Send size={16} />{status === 'sent' ? 'Send again' : 'Send to customer'}</button>
            <button className="btn dark" disabled={!canSave || busy || isAccepted} onClick={accept}><CheckCircle2 size={16} />Mark accepted</button>
            <button className="btn ghost danger" disabled={!canSave || busy || status === 'lost'} onClick={lose}><XCircle size={16} />Mark lost</button>
          </div>
          {!canSave && <div className="small muted">Choose a customer, add a job title and pick a crane to save or send.</div>}
        </div>

        <div className="enq-preview-wrap" ref={preview}>
          <div className="small muted enq-preview-label">Live preview, what the customer sees</div>
          <QuoteDoc id={displayId} custName={custName} contact={f.contact} phone={contactPhone} f={f} craneName={asset?.name} price={price} valid={valid} terms={cust?.terms} deposit={sendOpen && sendTo.deposit ? { amount: depositAmount, pct: deposits.pct, terms: deposits.terms } : quote?.deposit > 0 && !paused ? { amount: quote.deposit, pct: deposits.pct, terms: deposits.terms } : null} />
        </div>
      </div>

      {!isAccepted && (
        <div className="enq-bar only-phone"><div>
          <div className="enq-bar-sum">{canSave ? <><b className="num">{money(price.total, true)}</b><span>inc GST</span></> : <span>{!asset ? 'Pick a crane' : !f.title.trim() ? 'Add a job title' : 'Choose a customer'} to send</span>}</div>
          <button className="btn" onClick={() => preview.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>Preview</button>
          <button className="btn primary" disabled={!canSave || busy} onClick={openSend}><Send size={16} />{status === 'sent' ? 'Send again' : 'Send'}</button>
        </div></div>
      )}

      {leaving && (
        <Modal title="Save this quote first?" onClose={stay}
          foot={<><button className="btn ghost danger" disabled={busy} onClick={() => { unsaved.clear(); leaving.leave() }}>Discard changes</button><button className="btn" disabled={busy} onClick={stay}>Keep editing</button><button className="btn primary" disabled={!canSave || busy} onClick={saveAndLeave}><Save size={16} />{quoteId ? 'Save and leave' : 'Save draft and leave'}</button></>}>
          <p style={{ margin: 0 }}>{quoteId ? `Your changes to ${quoteId} haven’t been saved.` : 'This quote hasn’t been saved yet.'} If you leave now, that work is lost.</p>
          {!canSave && <div className="small muted">To save it, go back and add a customer, a job title and a crane.</div>}
        </Modal>
      )}

      {sendOpen && (
        <Modal title={`Send quote ${displayId}`} onClose={() => setSendOpen(false)}
          foot={<><button className="btn" onClick={() => setSendOpen(false)}>Cancel</button><button className="btn primary" disabled={busy} onClick={send}><Send size={16} />{busy ? 'Sending…' : sendTo.sms || sendTo.email ? 'Send now' : 'Mark as sent'}</button></>}>
          {!s.links?.sms && !s.links?.email && <Alert tone="amber"><b>Texts and email aren’t connected yet.</b> Mark it as sent, then copy the customer’s link and text it from your own phone. Set up sending in <a href="#settings">Settings</a>.</Alert>}
          <label className="check"><input type="checkbox" checked={sendTo.sms} onChange={(e) => setSendTo((x) => ({ ...x, sms: e.target.checked }))} />Text it to {f.contact || custName}{!s.links?.sms && ' (SMS not connected)'}</label>
          {sendTo.sms && <>
            <Field label="Mobile"><input className="input" type="tel" value={sendTo.phone} onChange={(e) => setSendTo((x) => ({ ...x, phone: e.target.value }))} /></Field>
            <div className="enq-sms">{msgText}</div>
          </>}
          <label className="check"><input type="checkbox" checked={sendTo.email} onChange={(e) => setSendTo((x) => ({ ...x, email: e.target.checked }))} />Email the full quote{!s.links?.email && ' (email not connected)'}</label>
          {sendTo.email && <>
            <Field label="Email address"><input className="input" type="email" value={sendTo.address} onChange={(e) => setSendTo((x) => ({ ...x, address: e.target.value }))} /></Field>
            <div className="small muted">Subject “Craneworx quote {displayId}: {f.title}”. The email has every line of the quote and a button to sign it, and replies come to {company.email}.</div>
          </>}
          {quote?.depositPaid ? <div className="small muted">A {money(held, true)} deposit is already paid. It carries over to the job.</div> : <>
            <label className="check"><input type="checkbox" checked={sendTo.deposit} disabled={!canDeposit} onChange={(e) => setSendTo((x) => ({ ...x, deposit: e.target.checked }))} />Ask for a {deposits.pct}% deposit, {money(depositAmount, true)}{!s.cards?.on && ' (card payments not connected)'}</label>
            {canDeposit && <div className="small muted">{sendTo.deposit ? 'The job is booked once they’ve signed and paid.' : 'The job is booked as soon as they sign.'}{hasAccount(cust) && !sendTo.deposit ? ' This customer has an account, so no deposit is asked for.' : ''}</div>}
          </>}
        </Modal>
      )}
      {copyOpen && (
        <Modal wide title={`Signed copy of ${quoteId}`} onClose={() => setCopyOpen(null)} foot={<><button className="btn" onClick={() => window.print()}>Print</button><button className="btn primary" onClick={() => setCopyOpen(null)}>Done</button></>}>
          <QuoteDoc {...copyOpen.view} signed={copyOpen.signed} />
          {copyOpen.signed.from?.ip && <div className="small muted">Signed on the customer’s link from {copyOpen.signed.from.ip}. {copyOpen.signed.from.device}</div>}
        </Modal>
      )}
      {allocJob && <Allocate job={allocJob} title="Allocate crane and crew" onClose={() => { setAllocJob(null); go('job', allocJob.id) }} />}
    </>
  )
}
