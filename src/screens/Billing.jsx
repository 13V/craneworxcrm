import { useMemo, useState } from 'react'
import { Receipt, CheckCircle2, Send, FileText, Clock, Camera, RefreshCw, Mail, Check } from 'lucide-react'
import logo from '../assets/logo.webp'
import { useStore, sendResult } from '../store.jsx'
import { invoiceEmail, reminderEmail, statementEmail } from '../emails.js'
import { TODAY, company, rateCard, ymd } from '../data.js'
import { money, fmtDay, time12, parseDay, daysUntil, docketHours, priceDocket, pctText, depositHeld, amountDue } from '../logic.js'
import { PageHead, Card, Stat, Badge, Alert, Modal, Seg, Empty } from '../ui.jsx'
import './Billing.css'

const addDays = (s, n) => { const d = parseDay(s); d.setDate(d.getDate() + n); return ymd(d) }
const daysBetween = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 86400000)
const longDate = (s) => fmtDay(s, { day: 'numeric', month: 'short', year: 'numeric' })

// Due date from the customer's terms: "14 days", "30 days EOM" or "Pay on completion".
function dueFor(terms = '', issued = TODAY) {
  const n = parseInt(terms, 10) || 0
  if (/EOM/i.test(terms)) { const d = parseDay(issued); const end = new Date(d.getFullYear(), d.getMonth() + 1, 0, 12); end.setDate(end.getDate() + n); return ymd(end) }
  if (n) return addDays(issued, n)
  return issued
}

const accountsOf = (c) => c?.contacts.find((x) => /account/i.test(x.role)) || c?.contacts[0]

// An invoice with its lines and totals frozen from the signed dockets, so later
// rate changes never alter what was billed.
function buildInvoice(s, g, issued = TODAY) {
  const c = s.customer[g.customerId]
  const jobs = g.jobIds.map((id) => {
    const j = s.job[id]; const p = priceDocket(j, s.asset[j.assetId])
    return { id: j.id, title: j.title, address: j.address, date: j.date, po: j.po || '',
      docket: { start: j.docket.start, finish: j.docket.finish, signedBy: j.docket.signedBy },
      lines: p.lines.map((l) => ({ label: l.label, qty: l.qty, unit: l.unit, rate: l.rate, amount: l.amount, note: l.note || '' })),
      subtotal: p.subtotal, gst: p.gst, total: p.total }
  })
  const subtotal = jobs.reduce((t, j) => t + j.subtotal, 0), gst = jobs.reduce((t, j) => t + j.gst, 0)
  const total = subtotal + gst, held = g.jobIds.reduce((t, id) => t + depositHeld(s.job[id].deposit), 0)
  const deposit = Math.min(held, Math.round(total * 100) / 100)
  return { ...(deposit ? { deposit, ...(held > deposit ? { depositOver: Math.round((held - deposit) * 100) / 100 } : {}) } : {}), customerId: g.customerId, jobIds: g.jobIds, issued, due: dueFor(c?.terms, issued), terms: c?.terms || '', jobs, subtotal, gst, total }
}

export default function Billing() {
  const s = useStore()
  const [tab, setTab] = useState('ready')
  const [sel, setSel] = useState([])
  const [preview, setPreview] = useState(null) // { groups: [{ customerId, jobIds }] }
  const [reminder, setReminder] = useState(null)
  const [statement, setStatement] = useState(null)
  const [view, setView] = useState(null)
  const [busy, setBusy] = useState(false)

  const priced = (j) => priceDocket(j, s.asset[j.assetId])
  const jobTotal = (id) => { const j = s.job[id]; return j?.docket ? priced(j).total : 0 }
  const invAmount = (inv) => inv.total ?? inv.jobIds.reduce((t, id) => t + jobTotal(id), 0)
  const invOwing = (inv) => (inv.total != null ? amountDue(inv) : invAmount(inv))
  const invStatus = (inv) => (inv.status !== 'paid' && daysUntil(inv.due) < 0 ? 'overdue' : inv.status)

  const ready = s.jobs.filter((j) => j.status === 'completed' && j.docket).sort((a, b) => a.date.localeCompare(b.date))
  const readyValue = ready.reduce((t, j) => t + priced(j).total, 0)
  const invoices = [...s.invoices].sort((a, b) => b.issued.localeCompare(a.issued) || b.id.localeCompare(a.id))

  const stats = useMemo(() => {
    const month = TODAY.slice(0, 7)
    const thisMonth = s.invoices.filter((i) => i.issued.slice(0, 7) === month)
    const overdueInv = s.invoices.filter((i) => invStatus(i) === 'overdue')
    const gaps = []
    s.invoices.forEach((inv) => inv.jobIds.forEach((id) => { const d = s.job[id]?.docket?.signedAt; if (d) gaps.push(Math.max(0, daysBetween(d.slice(0, 10), inv.issued))) }))
    return {
      monthCount: thisMonth.length, monthValue: thisMonth.reduce((t, i) => t + invAmount(i), 0),
      overdueCount: overdueInv.length,
      overdueValue: overdueInv.reduce((t, i) => t + invOwing(i), 0),
      avgDays: gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0,
    }
  }, [s.invoices, s.jobs, s.assets]) // eslint-disable-line react-hooks/exhaustive-deps

  // Debtors: unpaid invoices by how late they are.
  const debtors = useMemo(() => {
    const open = s.invoices.filter((i) => i.status !== 'paid').map((i) => ({ id: i.id, customerId: i.customerId, amount: invOwing(i), issued: i.issued, due: i.due }))
    const by = {}
    open.forEach((o) => {
      const late = -daysUntil(o.due)
      const b = late <= 0 ? 'current' : late <= 30 ? 'd30' : late <= 60 ? 'd60' : 'd90'
      const row = by[o.customerId] ||= { customerId: o.customerId, current: 0, d30: 0, d60: 0, d90: 0, total: 0, items: [] }
      row[b] += o.amount; row.total += o.amount; row.items.push({ ...o, late })
    })
    const rows = Object.values(by).sort((a, b) => b.total - a.total)
    const tot = rows.reduce((t, r) => ({ current: t.current + r.current, d30: t.d30 + r.d30, d60: t.d60 + r.d60, d90: t.d90 + r.d90, total: t.total + r.total }), { current: 0, d30: 0, d60: 0, d90: 0, total: 0 })
    return { rows, tot }
  }, [s.invoices, s.jobs, s.assets]) // eslint-disable-line react-hooks/exhaustive-deps

  const selCustomer = sel.length ? s.job[sel[0]]?.customerId : null
  const toggle = (id) => setSel((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]))
  const groupsAll = () => {
    const g = {}
    ready.forEach((j) => { (g[j.customerId] ||= []).push(j.id) })
    return Object.entries(g).map(([customerId, jobIds]) => ({ customerId, jobIds }))
  }

  const xeroOn = !!s.xero?.connected
  // Email an invoice to the customer's accounts contact. Resolves to the message to show.
  const emailInvoice = async (inv) => {
    const c = s.customer[inv.customerId], acc = accountsOf(c)
    const m = invoiceEmail({ inv, customer: c, contact: acc, from: s.me.name })
    const r = await s.sendEmail(acc?.email || '', m.subject, m, inv.id)
    if (r.ok) s.updateInvoice(inv.id, { emailedOn: TODAY, emailedTo: acc.email }, `Invoice ${inv.id} emailed to ${acc.email}`)
    return { ok: r.ok, text: sendResult(r, 'Email', acc?.name || c?.name) }
  }
  const pushXero = async (inv) => {
    const r = await s.xeroCall('push', { invoiceId: inv.id })
    if (r.ok) await s.reload()
    return { ok: r.ok, text: r.ok ? `${inv.id} sent to Xero` : `${inv.id} not sent to Xero: ${r.error}` }
  }
  const act = async (fn) => { if (busy) return; setBusy(true); try { const r = await fn(); s.notify(r.text, r.ok ? 'ok' : 'err') } finally { setBusy(false) } }

  const create = async () => {
    if (busy) return
    setBusy(true)
    const made = [], notes = []
    for (const g of preview.groups) {
      const c = s.customer[g.customerId]
      const built = buildInvoice(s, g), settled = !!built.deposit && amountDue(built) === 0
      const id = await s.addInvoice({ ...built, status: 'sent', xero: false }, (n) => `Invoice ${n} created for ${c.name} (${g.jobIds.join(', ')})`)
      if (!id) break
      made.push(id)
      if (settled) s.updateInvoice(id, { status: 'paid', paidOn: TODAY }, `${id} fully covered by the deposit`)
      if (built.depositOver) notes.push(`${id}: refund ${money(built.depositOver, true)} of the deposit in Stripe`)
      if (xeroOn && built.deposit) notes.push(`Record the ${money(built.deposit, true)} deposit against ${id} in Xero`)
      const inv = { ...buildInvoice(s, g), id }
      if (s.links?.email) { const r = await emailInvoice(inv); if (!r.ok) notes.push(r.text) }
      if (xeroOn) { const r = await pushXero(inv); if (!r.ok) notes.push(r.text) }
    }
    setBusy(false)
    if (!made.length) return
    const base = made.length === 1 ? `Invoice ${made[0]} created` : `${made.length} invoices created (${made[0]} to ${made[made.length - 1]})`
    const sent = [s.links?.email && 'emailed', xeroOn && 'sent to Xero'].filter(Boolean).join(' and ')
    s.notify(notes.length ? `${base}. ${notes.join('. ')}` : sent ? `${base}, ${sent}` : base, notes.length ? 'err' : 'ok')
    setPreview(null); setSel([]); setTab('invoices')
  }
  const syncPayments = () => act(async () => {
    const r = await s.xeroCall('sync')
    if (r.ok) await s.reload()
    return { ok: r.ok, text: r.ok ? (r.paid?.length ? `Marked paid from Xero: ${r.paid.join(', ')}` : 'Xero checked. No new payments') : `Xero sync failed: ${r.error}` }
  })

  const customersReady = [...new Set(ready.map((j) => j.customerId))]

  return (
    <div className="bill">
      <PageHead title="Invoices" sub="Signed dockets ready to invoice, and invoices sent.">
        {ready.length > 0 && <button className="btn primary" onClick={() => setPreview({ groups: groupsAll() })}><Receipt size={16} />Create all ({ready.length})</button>}
      </PageHead>

      <div className="grid g4 bill-stats">
        <Stat k="Ready to invoice" v={money(readyValue)} d={`${ready.length} signed docket${ready.length === 1 ? '' : 's'}, inc GST`} hot />
        <Stat k="Invoiced this month" v={money(stats.monthValue)} d={`${stats.monthCount} invoice${stats.monthCount === 1 ? '' : 's'}, inc GST`} />
        <Stat k="Overdue" v={money(stats.overdueValue)} d={`${stats.overdueCount} invoice${stats.overdueCount === 1 ? '' : 's'} past due`} />
        <Stat k="Docket to invoice" v={`${stats.avgDays.toFixed(1)} days`} d="Average from signed docket to invoice" />
      </div>

      <div className="grid g-main bill-main">
        <div className="stack">
          <div className="bill-tabs">
            <Seg label="Billing views" value={tab} onChange={setTab}
              options={[['ready', `Ready to invoice (${ready.length})`], ['invoices', 'Invoices'], ['debtors', 'Debtors']]} />
          </div>

          {tab === 'ready' && (
            <>
              {ready.length === 0 && <Card><Empty>All signed dockets are invoiced. New ones appear here as soon as the customer signs on site.</Empty></Card>}
              {ready.length > 0 && <p className="small muted bill-hint">Tick dockets for one customer to put them on one invoice.</p>}
              {customersReady.map((cid) => {
                const c = s.customer[cid]
                const list = ready.filter((j) => j.customerId === cid)
                const blocked = selCustomer && selCustomer !== cid
                return (
                  <section key={cid} className="bill-cust">
                    <div className="bill-cust-head">
                      <div>
                        <a href={`#customer-${cid}`} className="bill-cust-name">{c.name}</a>
                        <div className="small muted">{c.terms}, {list.length} docket{list.length === 1 ? '' : 's'}</div>
                      </div>
                      <div className="row">
                        <button className="btn sm" disabled={blocked} onClick={() => setSel(list.map((j) => j.id))}>Select all</button>
                        <button className="btn sm primary" onClick={() => setPreview({ groups: [{ customerId: cid, jobIds: list.map((j) => j.id) }] })}>Invoice {list.length > 1 ? 'all' : ''}</button>
                      </div>
                    </div>
                    {list.map((j) => <DocketCard key={j.id} j={j} p={priced(j)} checked={sel.includes(j.id)} disabled={!!blocked} onToggle={() => toggle(j.id)} />)}
                  </section>
                )
              })}
              {sel.length > 0 && (
                <div className="bill-selbar" role="region" aria-label="Selected dockets">
                  <div>
                    <b>{sel.length} docket{sel.length === 1 ? '' : 's'}, {s.customer[selCustomer]?.name}</b>
                    <div className="small">{money(sel.reduce((t, id) => t + jobTotal(id), 0), true)} inc GST</div>
                  </div>
                  <div className="row nowrap">
                    <button className="btn ghost bill-selbar-clear" onClick={() => setSel([])}>Clear</button>
                    <button className="btn primary" onClick={() => setPreview({ groups: [{ customerId: selCustomer, jobIds: sel }] })}><Receipt size={16} />Create invoice</button>
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'invoices' && (
            <Card>
              <table className="tbl-stack bill-inv">
                <thead><tr><th>Invoice</th><th>Jobs</th><th>Issued</th><th>Due</th><th>Status</th><th>Xero</th><th className="r">Amount</th><th className="r"><span className="sr">Actions</span></th></tr></thead>
                <tbody>
                  {invoices.map((inv) => {
                    const c = s.customer[inv.customerId]
                    const st = invStatus(inv)
                    const amt = invAmount(inv)
                    return (
                      <tr key={inv.id}>
                        <td><button className="link bill-strong" onClick={() => setView(inv)}>{inv.id}</button><div className="small muted">{c?.name}</div></td>
                        <td className="sub">{inv.jobIds.map((id, i) => <span key={id}>{i ? ', ' : ''}<a href={`#job-${id}`}>{id}</a></span>)}</td>
                        <td className="sub"><span className="only-phone">Issued </span>{fmtDay(inv.issued)}</td>
                        <td className="sub"><span className="only-phone">Due </span>{fmtDay(inv.due)}{st !== 'paid' && <span className={daysUntil(inv.due) < 0 ? 'bill-late' : 'muted'}>, {daysUntil(inv.due) < 0 ? `${-daysUntil(inv.due)}d late` : `in ${daysUntil(inv.due)}d`}</span>}</td>
                        <td className="sub"><InvBadge st={st} />{inv.emailedOn ? <span className="small muted"> Emailed {fmtDay(inv.emailedOn)}</span> : st !== 'paid' && <span className="small bill-late"> Not emailed</span>}{inv.reminded && <span className="small muted"> Reminded {fmtDay(inv.reminded)}</span>}</td>
                        <td className="sub">{inv.xero ? <span className="bill-xero"><Check size={14} />Synced</span> : xeroOn && inv.jobs ? <button className="btn sm ghost" disabled={busy} onClick={() => act(() => pushXero(inv))}>Send to Xero</button> : <span className="muted">Not synced</span>}</td>
                        <td className="r num bill-strong">{money(amt, true)}{inv.deposit > 0 && st !== 'paid' && <div className="small muted">{money(invOwing(inv), true)} to pay</div>}</td>
                        <td className="sub bill-acts">
                          {st !== 'paid' ? (
                            <div className="row nowrap">
                              <button className="btn sm" onClick={() => { s.updateInvoice(inv.id, { status: 'paid', paidOn: TODAY }, `Payment received for ${inv.id}, ${money(invOwing(inv), true)} inc GST`); s.notify(`${inv.id} marked as paid`) }}><CheckCircle2 size={14} />Mark paid</button>
                              <button className="btn sm ghost" onClick={() => setReminder(inv)}><Send size={14} />Reminder</button>
                            </div>
                          ) : <span className="small muted">Paid{inv.paidOn ? ` ${fmtDay(inv.paidOn)}` : ''}</span>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </Card>
          )}

          {tab === 'debtors' && (
            <>
              <div className="grid g4 bill-aged">
                {[['Current', 'current'], ['1–30 days', 'd30'], ['31–60 days', 'd60'], ['60+ days', 'd90']].map(([l, k]) => (
                  <div key={k} className={`card bill-age ${k}`}><span className="small muted">{l}</span><b className="num">{money(debtors.tot[k])}</b>
                    <div className="bar"><i style={{ width: `${debtors.tot.total ? (debtors.tot[k] / debtors.tot.total) * 100 : 0}%` }} /></div></div>
                ))}
              </div>
              <Card title={`Owed to Craneworx: ${money(debtors.tot.total, true)}`}>
                {debtors.rows.length === 0 ? <Empty>Nobody owes you money. Nice.</Empty> : (
                  <table className="tbl-stack bill-debt">
                    <thead><tr><th>Customer</th><th className="r">Current</th><th className="r">1–30</th><th className="r">31–60</th><th className="r">60+</th><th className="r">Total</th><th className="r"><span className="sr">Actions</span></th></tr></thead>
                    <tbody>
                      {debtors.rows.map((r) => {
                        const c = s.customer[r.customerId]
                        const over = r.d30 + r.d60 + r.d90
                        return (
                          <tr key={r.customerId}>
                            <td><a className="bill-strong" href={`#customer-${r.customerId}`}>{c?.name}</a><div className="small muted">{c?.terms}, {r.items.length} open</div></td>
                            {['current', 'd30', 'd60', 'd90'].map((k) => <td key={k} className={`r num hide-phone${k !== 'current' && r[k] ? ' bill-late' : ''}`}>{r[k] ? money(r[k]) : '–'}</td>)}
                            <td className="sub only-phone">{over ? <span className="bill-late">{money(over)} overdue</span> : 'Nothing overdue'}{r.current ? `, ${money(r.current)} current` : ''}</td>
                            <td className="r num bill-strong">{money(r.total)}</td>
                            <td className="sub bill-acts"><button className="btn sm" onClick={() => setStatement(r)}><Mail size={14} />Send statement</button></td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )}
              </Card>
            </>
          )}
        </div>

        <div className="stack">
          <Card title="Billing rules applied automatically" className="bill-rules hide-phone">
            <ul className="bill-rule-list">
              <li><b>{rateCard.minHours} hour minimum</b> per crane hire, charged even on short lifts</li>
              <li><b>Travel yard to yard</b>, Wingfield to site and back, at the crane rate</li>
              <li><b>After hours and Saturday +{pctText(rateCard.afterHours)}</b> (before 6am or after 6pm weekdays)</li>
              <li><b>Sunday and public holidays +{pctText(rateCard.sunday)}</b></li>
              <li><b>Dogman {money(rateCard.dogman)}/hr</b> for site time plus travel, with the same loadings</li>
              <li><b>Permits at cost</b>, such as council road occupancy</li>
              <li><b>GST {rateCard.gst * 100}%</b> added to every invoice</li>
            </ul>
            <div className="card-body bill-rules-foot"><a href="#settings">Change rates and rules in settings →</a></div>
          </Card>
          <Card pad className="bill-xero-card hide-phone">
            {xeroOn ? <>
              <div className="row nowrap"><RefreshCw size={18} /><b>Xero connected</b><Badge tone="green">{s.xero.org || 'Connected'}</Badge></div>
              <p className="small muted">New invoices go to Xero as approved sales invoices. When a customer pays in Xero, check for payments and the invoice and its jobs are marked paid here.</p>
              <button className="btn sm" disabled={busy} onClick={syncPayments}><RefreshCw size={14} />Check Xero for payments</button>
            </> : <>
              <div className="row nowrap"><RefreshCw size={18} /><b>Xero not connected</b></div>
              <p className="small muted">Invoices stay here only. Connect Xero in <a href="#settings">Settings</a> to send them across and pull payments back.</p>
            </>}
          </Card>
        </div>
      </div>

      {preview && <InvoicePreview groups={preview.groups} busy={busy} xeroOn={xeroOn} onClose={() => setPreview(null)} onConfirm={create} />}
      {view && <InvoiceView inv={s.invoices.find((i) => i.id === view.id) || view} busy={busy} onEmail={(inv) => act(() => emailInvoice(inv))} onClose={() => setView(null)} />}
      {reminder && <ReminderModal inv={reminder} amount={invOwing(reminder)} onClose={() => setReminder(null)} />}
      {statement && <StatementModal row={statement} onClose={() => setStatement(null)} />}
    </div>
  )
}

function InvBadge({ st }) {
  const m = { paid: ['green', 'Paid'], sent: ['blue', 'Sent'], overdue: ['red', 'Overdue'], draft: ['', 'Draft'] }[st] || ['', st]
  return <Badge tone={m[0]} dot>{m[1]}</Badge>
}

function DocketCard({ j, p, checked, disabled, onToggle }) {
  const s = useStore()
  const d = j.docket
  const op = s.person[j.operatorId], dog = s.person[j.dogmanId]
  const [open, setOpen] = useState(false)
  return (
    <article className={`card bill-docket${checked ? ' on' : ''}${open ? ' open' : ''}`}>
      <div className="bill-docket-head">
        <label className={`check bill-check${disabled ? ' off' : ''}`} title={disabled ? 'Invoices are for one customer at a time' : undefined}>
          <input type="checkbox" checked={checked} disabled={disabled} onChange={onToggle} aria-label={`Select ${j.id}`} />
        </label>
        <div className="grow">
          <div className="bill-strong"><a href={`#job-${j.id}`}>{j.id}</a>, {j.title}</div>
          <div className="small muted">{fmtDay(j.date)}, {j.suburb}, {s.asset[j.assetId]?.name}, {[op?.name, dog?.name].filter(Boolean).join(' and ')}</div>
        </div>
        <div className="bill-docket-total num">{money(p.total, true)}<span className="small muted">inc GST</span></div>
      </div>
      <button className="bill-docket-toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span><CheckCircle2 size={14} /> Signed by {d.signedBy}, {time12(d.start)}–{time12(d.finish)}</span><b>{open ? 'Hide docket' : 'Show docket'}</b>
      </button>
      <div className="bill-docket-body">
        <div className="bill-sum">
          <div><span>On site</span><b className="num">{time12(d.start)}–{time12(d.finish)}</b></div>
          <div><span>Breaks</span><b className="num">{d.breaks || 0} min</b></div>
          <div><span>Hours</span><b className="num">{docketHours(d).toFixed(2)}</b></div>
          <div><span>Travel</span><b className="num">{p.travel.toFixed(2)} hrs</b></div>
          <div><span>PO</span><b>{j.po || 'None'}</b></div>
        </div>
        <div className="bill-signed">
          <CheckCircle2 size={15} />Signed by {d.signedBy}{d.signedAt ? `, ${fmtDay(d.signedAt.slice(0, 10))} ${time12(d.signedAt.slice(11))}` : ''}
          {d.photos ? <span className="muted">, <Camera size={13} /> {d.photos} photo{d.photos === 1 ? '' : 's'}</span> : null}
          {d.signature && <img src={d.signature} alt={`Signature of ${d.signedBy}`} className="bill-sig" />}
        </div>
        {d.notes && <p className="small bill-note">“{d.notes}”</p>}
        {!j.po && /PO/i.test(s.customer[j.customerId]?.notes || '') && <Alert tone="amber">This customer asks for a PO on every invoice.</Alert>}
        <Lines p={p} />
      </div>
    </article>
  )
}

function Lines({ p, compact }) {
  return (
    <div className={`bill-lines${compact ? ' compact' : ''}`}>
      {p.lines.map((l, i) => (
        <div key={i} className="bill-line">
          <div>
            <div>{l.label}</div>
            <div className="small muted">{l.unit ? `${+l.qty.toFixed(2)} ${l.unit} × ${money(l.rate, true)}` : 'At cost'}{l.note ? <span className="bill-line-note">, {l.note}</span> : null}</div>
          </div>
          <div className="num">{money(l.amount, true)}</div>
        </div>
      ))}
      {!compact && (
        <div className="bill-totals">
          <div><span>Subtotal</span><span className="num">{money(p.subtotal, true)}</span></div>
          <div><span>GST</span><span className="num">{money(p.gst, true)}</span></div>
          <div className="bill-total"><span>Total</span><span className="num">{money(p.total, true)}</span></div>
        </div>
      )}
    </div>
  )
}

function InvoicePreview({ groups, busy, xeroOn, onClose, onConfirm }) {
  const s = useStore()
  const many = groups.length > 1
  const built = groups.map((g, i) => ({ ...buildInvoice(s, g), id: `INV-${s.seq.invoice + i}` }))
  const totalAll = built.reduce((t, b) => t + b.total, 0)
  const noEmail = built.filter((b) => !accountsOf(s.customer[b.customerId])?.email).map((b) => s.customer[b.customerId]?.name)
  return (
    <Modal wide title={many ? `Create ${groups.length} invoices` : 'Invoice preview'} onClose={onClose}
      foot={<>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" disabled={busy} onClick={onConfirm}><Send size={16} />{busy ? 'Creating…' : many ? `Create ${groups.length} invoices` : 'Create invoice'}</button>
      </>}>
      <Alert tone={s.links?.email ? 'blue' : 'amber'}>
        {many ? `One invoice per customer, ${money(totalAll, true)} inc GST in total. ` : ''}
        {s.links?.email ? 'Each invoice is emailed to the customer’s accounts contact as soon as it’s created' : 'Email isn’t connected yet, so the invoice is saved here but not sent to the customer'}
        {xeroOn ? ' and goes to Xero as an approved sales invoice.' : '. Xero isn’t connected, so it isn’t sent there.'}
        {s.links?.email && noEmail.length > 0 && <> <b>No email address on file for {noEmail.join(', ')}.</b></>}
      </Alert>
      {built.map((b) => <InvoiceDoc key={b.customerId} inv={b} />)}
    </Modal>
  )
}

function InvoiceView({ inv, busy, onEmail, onClose }) {
  const s = useStore()
  const acc = accountsOf(s.customer[inv.customerId])
  return (
    <Modal wide title={`Invoice ${inv.id}`} onClose={onClose}
      foot={<>
        <button className="btn" onClick={() => window.print()}>Print</button>
        {inv.jobs && <button className="btn primary" disabled={busy || !s.links?.email || !acc?.email} onClick={() => onEmail(inv)}><Mail size={16} />{inv.emailedOn ? 'Email again' : 'Email to customer'}</button>}
      </>}>
      {!s.links?.email && <Alert tone="amber">Email isn’t connected yet. Set it up in <a href="#settings">Settings</a> to send invoices from here.</Alert>}
      {inv.jobs ? <InvoiceDoc inv={inv} /> : <Alert tone="amber">This invoice has no saved lines.</Alert>}
    </Modal>
  )
}

function InvoiceDoc({ inv }) {
  const s = useStore()
  const c = s.customer[inv.customerId]
  const acc = accountsOf(c)
  const pos = [...new Set(inv.jobs.map((j) => j.po).filter(Boolean))]
  return (
    <div className="bill-doc">
      <div className="bill-doc-band">
        <img src={logo} alt="Craneworx" />
        <div className="bill-doc-co">{company.yard}<br />{company.phone}, {company.email}{company.abn && <><br />ABN {company.abn}</>}</div>
      </div>
      <div className="bill-doc-meta">
        <div>
          <div className="display bill-doc-title">Tax invoice</div>
          <div className="small muted">Bill to</div>
          <div className="bill-strong">{c?.name}</div>
          <div className="small">{acc?.name}{acc?.email ? `, ${acc.email}` : ''}</div>
        </div>
        <dl className="kv bill-doc-kv">
          <dt>Invoice no.</dt><dd className="num">{inv.id}</dd>
          <dt>Issued</dt><dd>{longDate(inv.issued)}</dd>
          <dt>Due</dt><dd>{longDate(inv.due)}</dd>
          <dt>Terms</dt><dd>{inv.terms || c?.terms}</dd>
          <dt>PO</dt><dd>{pos.length ? pos.join(', ') : 'Not supplied'}</dd>
        </dl>
      </div>
      {inv.jobs.map((j) => (
        <div key={j.id} className="bill-doc-job">
          <div className="bill-doc-job-h"><FileText size={14} />{j.id}, {j.title}, {j.address}, {fmtDay(j.date)}{j.po ? `, PO ${j.po}` : ''}</div>
          <div className="small muted bill-doc-dk"><Clock size={12} /> Docket {time12(j.docket.start)}–{time12(j.docket.finish)}, signed by {j.docket.signedBy}</div>
          <Lines p={j} compact />
        </div>
      ))}
      <div className="bill-totals bill-doc-totals">
        <div><span>Subtotal (ex GST)</span><span className="num">{money(inv.subtotal, true)}</span></div>
        <div><span>GST 10%</span><span className="num">{money(inv.gst, true)}</span></div>
        {inv.deposit > 0 && <><div><span>Total inc GST</span><span className="num">{money(inv.total, true)}</span></div>
          <div><span>Less deposit paid by card</span><span className="num">{money(-inv.deposit, true)}</span></div></>}
        <div className="bill-total"><span>{inv.deposit > 0 ? 'Balance' : 'Total'} due {fmtDay(inv.due)}</span><span className="num">{money(amountDue(inv), true)}</span></div>
      </div>
      <p className="small muted bill-doc-foot">Pay by EFT{company.bank ? ` to ${company.bank}` : ''}, quoting {inv.id}.</p>
    </div>
  )
}

function ReminderModal({ inv, amount, onClose }) {
  const s = useStore()
  const c = s.customer[inv.customerId]
  const acc = accountsOf(c)
  const late = -daysUntil(inv.due)
  const [busy, setBusy] = useState(false)
  const m = reminderEmail({ inv, amount, contact: acc, late, from: s.me.name })
  const send = async () => {
    setBusy(true)
    const r = await s.sendEmail(acc?.email || '', m.subject, m, inv.id)
    setBusy(false)
    if (r.ok) s.updateInvoice(inv.id, { reminded: TODAY }, `Payment reminder for ${inv.id} sent to ${acc.email}`)
    s.notify(sendResult(r, 'Email', acc?.name || c?.name), r.ok ? 'ok' : 'err')
    if (r.ok) onClose()
  }
  return (
    <Modal title={`Payment reminder for ${inv.id}`} onClose={onClose}
      foot={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || !s.links?.email || !acc?.email} onClick={send}><Send size={16} />{busy ? 'Sending…' : 'Send reminder'}</button></>}>
      <dl className="kv"><dt>To</dt><dd>{acc?.email || <span className="bill-late">No email address for this customer</span>}</dd><dt>Subject</dt><dd>{m.subject}</dd></dl>
      <div className="bill-email">
        <p>Hi {acc?.name?.split(' ')[0]},</p>
        <p>{m.body}</p>
        <p>If it's already been paid, thanks and please ignore this email.</p>
        <p>{s.me.name}<br />Craneworx, {company.phone}</p>
      </div>
      {!s.links?.email && <Alert tone="amber">Email isn’t connected yet. Set it up in <a href="#settings">Settings</a> to send reminders.</Alert>}
    </Modal>
  )
}

function StatementModal({ row, onClose }) {
  const s = useStore()
  const c = s.customer[row.customerId]
  const acc = accountsOf(c)
  const [busy, setBusy] = useState(false)
  const items = [...row.items].sort((a, b) => a.due.localeCompare(b.due))
  const send = async () => {
    setBusy(true)
    const m = statementEmail({ customer: c, contact: acc, items, total: row.total, asAt: TODAY, from: s.me.name })
    const r = await s.sendEmail(acc?.email || '', m.subject, m, c.id)
    setBusy(false)
    if (r.ok) s.log(`Statement sent to ${c.name} (${acc.email}), ${money(row.total, true)} owing`)
    s.notify(sendResult(r, 'Email', acc?.name || c.name), r.ok ? 'ok' : 'err')
    if (r.ok) onClose()
  }
  return (
    <Modal title={`Statement for ${c.name}`} onClose={onClose}
      foot={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || !s.links?.email || !acc?.email} onClick={send}><Mail size={16} />{busy ? 'Sending…' : 'Send statement'}</button></>}>
      <dl className="kv"><dt>To</dt><dd>{acc?.email || <span className="bill-late">No email address for this customer</span>}</dd><dt>As at</dt><dd>{longDate(TODAY)}</dd></dl>
      <table className="tbl-stack">
        <thead><tr><th>Invoice</th><th>Issued</th><th>Due</th><th className="r">Amount</th></tr></thead>
        <tbody>
          {items.map((o) => (
            <tr key={o.id}>
              <td className="bill-strong">{o.id}</td>
              <td className="sub">Issued {fmtDay(o.issued)}</td>
              <td className="sub">Due {fmtDay(o.due)}{o.late > 0 && <span className="bill-late">, {o.late} days overdue</span>}</td>
              <td className="r num">{money(o.amount, true)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="bill-totals"><div className="bill-total"><span>Balance owing</span><span className="num">{money(row.total, true)}</span></div></div>
      {!s.links?.email && <Alert tone="amber">Email isn’t connected yet. Set it up in <a href="#settings">Settings</a> to send statements.</Alert>}
    </Modal>
  )
}
