import { useMemo, useState } from 'react'
import { Receipt, CheckCircle2, Send, FileText, Clock, Camera, RefreshCw, Mail, Check } from 'lucide-react'
import logo from '../assets/logo.webp'
import { useStore } from '../store.jsx'
import { TODAY, company, rateCard, priorBalances, ymd } from '../data.js'
import { money, fmtDay, time12, parseDay, daysUntil, docketHours, priceDocket } from '../logic.js'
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

export default function Billing() {
  const s = useStore()
  const [tab, setTab] = useState('ready')
  const [sel, setSel] = useState([])
  const [preview, setPreview] = useState(null) // { groups: [{ customerId, jobIds }] }
  const [reminder, setReminder] = useState(null)
  const [statement, setStatement] = useState(null)

  const priced = (j) => priceDocket(j, s.asset[j.assetId])
  const jobTotal = (id) => { const j = s.job[id]; return j?.docket ? priced(j).total : 0 }
  const invAmount = (inv) => inv.jobIds.reduce((t, id) => t + jobTotal(id), 0)
  const invStatus = (inv) => (inv.status !== 'paid' && daysUntil(inv.due) < 0 ? 'overdue' : inv.status)

  const ready = s.jobs.filter((j) => j.status === 'completed' && j.docket).sort((a, b) => a.date.localeCompare(b.date))
  const readyValue = ready.reduce((t, j) => t + priced(j).total, 0)
  const invoices = [...s.invoices].sort((a, b) => b.issued.localeCompare(a.issued) || b.id.localeCompare(a.id))

  const stats = useMemo(() => {
    const month = TODAY.slice(0, 7)
    const thisMonth = s.invoices.filter((i) => i.issued.slice(0, 7) === month)
    const overdueInv = s.invoices.filter((i) => invStatus(i) === 'overdue')
    const overduePrior = priorBalances.filter((p) => daysUntil(p.due) < 0)
    const gaps = []
    s.invoices.forEach((inv) => inv.jobIds.forEach((id) => { const d = s.job[id]?.docket?.signedAt; if (d) gaps.push(Math.max(0, daysBetween(d.slice(0, 10), inv.issued))) }))
    return {
      monthCount: thisMonth.length, monthValue: thisMonth.reduce((t, i) => t + invAmount(i), 0),
      overdueCount: overdueInv.length + overduePrior.length,
      overdueValue: overdueInv.reduce((t, i) => t + invAmount(i), 0) + overduePrior.reduce((t, p) => t + p.amount, 0),
      avgDays: gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0,
    }
  }, [s.invoices, s.jobs, s.assets]) // eslint-disable-line react-hooks/exhaustive-deps

  // Debtors: unpaid invoices plus balances carried over from before.
  const debtors = useMemo(() => {
    const open = [
      ...s.invoices.filter((i) => i.status !== 'paid').map((i) => ({ id: i.id, customerId: i.customerId, amount: invAmount(i), issued: i.issued, due: i.due })),
      ...priorBalances.filter((p) => p.status !== 'paid').map((p) => ({ ...p, prior: true })),
    ]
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

  const create = () => {
    let seq = s.seq.invoice
    const made = preview.groups.map((g) => {
      const id = `INV-${seq++}`
      const c = s.customer[g.customerId]
      s.addInvoice({ customerId: g.customerId, jobIds: g.jobIds, issued: TODAY, due: dueFor(c.terms), status: 'sent', xero: true },
        `Invoice ${id} created for ${c.name} (${g.jobIds.join(', ')}) and synced to Xero`)
      return id
    })
    s.notify(made.length === 1 ? `Invoice ${made[0]} created and synced to Xero (demo)` : `${made.length} invoices created (${made[0]} to ${made[made.length - 1]}) and synced to Xero (demo)`)
    setPreview(null); setSel([]); setTab('invoices')
  }

  const customersReady = [...new Set(ready.map((j) => j.customerId))]

  return (
    <div className="bill">
      <PageHead title="Dockets & invoices" sub="Signed dockets come in from the operator app and turn into invoices in two taps. Minimums, travel and loadings are worked out for you.">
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
                        <td><div className="bill-strong">{inv.id}</div><div className="small muted">{c?.name}</div></td>
                        <td className="sub">{inv.jobIds.map((id, i) => <span key={id}>{i ? ', ' : ''}<a href={`#job-${id}`}>{id}</a></span>)}</td>
                        <td className="sub"><span className="only-phone">Issued </span>{fmtDay(inv.issued)}</td>
                        <td className="sub"><span className="only-phone">Due </span>{fmtDay(inv.due)}{st !== 'paid' && <span className={daysUntil(inv.due) < 0 ? 'bill-late' : 'muted'}>, {daysUntil(inv.due) < 0 ? `${-daysUntil(inv.due)}d late` : `in ${daysUntil(inv.due)}d`}</span>}</td>
                        <td className="sub"><InvBadge st={st} />{inv.reminded && <span className="small muted"> Reminded {fmtDay(inv.reminded)}</span>}</td>
                        <td className="sub">{inv.xero ? <span className="bill-xero"><Check size={14} />Synced</span> : <span className="muted">Not synced</span>}</td>
                        <td className="r num bill-strong">{money(amt, true)}</td>
                        <td className="sub bill-acts">
                          {st !== 'paid' ? (
                            <div className="row nowrap">
                              <button className="btn sm" onClick={() => { s.updateInvoice(inv.id, { status: 'paid', paidOn: TODAY }, `Payment received for ${inv.id}, ${money(amt, true)} inc GST`); s.notify(`${inv.id} marked as paid`) }}><CheckCircle2 size={14} />Mark paid</button>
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
              <li><b>After hours and Saturday +{rateCard.afterHours * 100}%</b> (before 6am or after 6pm weekdays)</li>
              <li><b>Sunday and public holidays +{rateCard.sunday * 100}%</b></li>
              <li><b>Dogman {money(rateCard.dogman)}/hr</b> for site time plus travel, with the same loadings</li>
              <li><b>Permits at cost</b>, such as council road occupancy</li>
              <li><b>GST {rateCard.gst * 100}%</b> added to every invoice</li>
            </ul>
            <div className="card-body bill-rules-foot"><a href="#settings">Change rates and rules in settings →</a></div>
          </Card>
          <Card pad className="bill-xero-card hide-phone">
            <div className="row nowrap"><RefreshCw size={18} /><b>Xero connected</b><Badge tone="green">Demo</Badge></div>
            <p className="small muted">Invoices, customers and payments sync both ways. When a customer pays in Xero the job here is marked paid. Demo: no data leaves this page.</p>
          </Card>
        </div>
      </div>

      {preview && <InvoicePreview groups={preview.groups} onClose={() => setPreview(null)} onConfirm={create} />}
      {reminder && <ReminderModal inv={reminder} amount={invAmount(reminder)} onClose={() => setReminder(null)} />}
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
        <span><CheckCircle2 size={14} /> Signed by {d.signedBy}</span><b>{open ? 'Hide docket' : 'Show docket'}</b>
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

function InvoicePreview({ groups, onClose, onConfirm }) {
  const s = useStore()
  const many = groups.length > 1
  const totalAll = groups.reduce((t, g) => t + g.jobIds.reduce((u, id) => u + priceDocket(s.job[id], s.asset[s.job[id].assetId]).total, 0), 0)
  return (
    <Modal wide title={many ? `Create ${groups.length} invoices` : 'Invoice preview'} onClose={onClose}
      foot={<>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={onConfirm}><Send size={16} />{many ? `Create ${groups.length} invoices` : 'Create invoice'}</button>
      </>}>
      {many && <Alert tone="blue">One invoice per customer, {money(totalAll, true)} inc GST in total. Each is emailed to the customer's accounts contact and synced to Xero (demo: nothing is sent).</Alert>}
      {groups.map((g, i) => <InvoiceDoc key={g.customerId} g={g} no={`INV-${s.seq.invoice + i}`} />)}
    </Modal>
  )
}

function InvoiceDoc({ g, no }) {
  const s = useStore()
  const c = s.customer[g.customerId]
  const acc = accountsOf(c)
  const jobs = g.jobIds.map((id) => s.job[id])
  const priced = jobs.map((j) => ({ j, p: priceDocket(j, s.asset[j.assetId]) }))
  const subtotal = priced.reduce((t, x) => t + x.p.subtotal, 0)
  const gst = priced.reduce((t, x) => t + x.p.gst, 0)
  const due = dueFor(c.terms)
  const pos = [...new Set(jobs.map((j) => j.po).filter(Boolean))]
  return (
    <div className="bill-doc">
      <div className="bill-doc-band">
        <img src={logo} alt="Craneworx" />
        <div className="bill-doc-co">{company.yard}<br />{company.phone}, {company.email}<br />ABN 00 000 000 000 (sample)</div>
      </div>
      <div className="bill-doc-meta">
        <div>
          <div className="display bill-doc-title">Tax invoice</div>
          <div className="small muted">Bill to</div>
          <div className="bill-strong">{c.name}</div>
          <div className="small">{acc?.name}{acc?.email ? `, ${acc.email}` : ''}</div>
        </div>
        <dl className="kv bill-doc-kv">
          <dt>Invoice no.</dt><dd className="num">{no}</dd>
          <dt>Issued</dt><dd>{longDate(TODAY)}</dd>
          <dt>Due</dt><dd>{longDate(due)}</dd>
          <dt>Terms</dt><dd>{c.terms}</dd>
          <dt>PO</dt><dd>{pos.length ? pos.join(', ') : 'Not supplied'}</dd>
        </dl>
      </div>
      {priced.map(({ j, p }) => (
        <div key={j.id} className="bill-doc-job">
          <div className="bill-doc-job-h"><FileText size={14} />{j.id}, {j.title}, {j.address}, {fmtDay(j.date)}{j.po ? `, PO ${j.po}` : ''}</div>
          <div className="small muted bill-doc-dk"><Clock size={12} /> Docket {time12(j.docket.start)}–{time12(j.docket.finish)}, signed by {j.docket.signedBy}</div>
          <Lines p={p} compact />
        </div>
      ))}
      <div className="bill-totals bill-doc-totals">
        <div><span>Subtotal (ex GST)</span><span className="num">{money(subtotal, true)}</span></div>
        <div><span>GST 10%</span><span className="num">{money(gst, true)}</span></div>
        <div className="bill-total"><span>Total due {fmtDay(due)}</span><span className="num">{money(subtotal + gst, true)}</span></div>
      </div>
      <p className="small muted bill-doc-foot">Pay by EFT, quoting {no}. Signed dockets and site photos are attached to the emailed copy.</p>
    </div>
  )
}

function ReminderModal({ inv, amount, onClose }) {
  const s = useStore()
  const c = s.customer[inv.customerId]
  const acc = accountsOf(c)
  const late = -daysUntil(inv.due)
  const send = () => {
    s.updateInvoice(inv.id, { reminded: TODAY }, `Payment reminder for ${inv.id} sent to ${acc?.email}`)
    s.notify(`Reminder sent to ${acc?.name} (demo: nothing was sent)`)
    onClose()
  }
  return (
    <Modal title={`Payment reminder for ${inv.id}`} onClose={onClose}
      foot={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={send}><Send size={16} />Send reminder</button></>}>
      <dl className="kv"><dt>To</dt><dd>{acc?.email}</dd><dt>Subject</dt><dd>{late > 0 ? 'Overdue' : 'Upcoming'} invoice {inv.id} from Craneworx</dd></dl>
      <div className="bill-email">
        <p>Hi {acc?.name?.split(' ')[0]},</p>
        <p>A friendly reminder that invoice {inv.id} for {money(amount, true)} inc GST {late > 0 ? `was due on ${longDate(inv.due)} and is now ${late} day${late === 1 ? '' : 's'} overdue` : `is due on ${longDate(inv.due)}`}. A copy is attached with the signed dockets.</p>
        <p>If it's already been paid, thanks and please ignore this email.</p>
        <p>Daniel Lockwood<br />Craneworx, {company.phone}</p>
      </div>
      <p className="small muted">Demo: nothing is sent. In the live system this goes from your Craneworx email address.</p>
    </Modal>
  )
}

function StatementModal({ row, onClose }) {
  const s = useStore()
  const c = s.customer[row.customerId]
  const acc = accountsOf(c)
  const send = () => {
    s.log(`Statement sent to ${c.name} (${acc?.email}), ${money(row.total, true)} owing`)
    s.notify(`Statement sent to ${acc?.name} (demo: nothing was sent)`)
    onClose()
  }
  return (
    <Modal title={`Statement for ${c.name}`} onClose={onClose}
      foot={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={send}><Mail size={16} />Send statement</button></>}>
      <dl className="kv"><dt>To</dt><dd>{acc?.email}</dd><dt>As at</dt><dd>{longDate(TODAY)}</dd></dl>
      <table className="tbl-stack">
        <thead><tr><th>Invoice</th><th>Issued</th><th>Due</th><th className="r">Amount</th></tr></thead>
        <tbody>
          {[...row.items].sort((a, b) => a.due.localeCompare(b.due)).map((o) => (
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
      <p className="small muted">Demo: nothing is sent.</p>
    </Modal>
  )
}
