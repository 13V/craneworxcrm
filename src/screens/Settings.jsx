import { useEffect, useState, useCallback } from 'react'
import { Smartphone, Link2, CheckCircle2, UserPlus, Pencil } from 'lucide-react'
import { useStore } from '../store.jsx'
import { supa } from '../supa.js'
import { rateCard, company, deposits } from '../data.js'
import { money } from '../logic.js'
import { PageHead, Card, Badge, Avatar, Modal, Alert, Field } from '../ui.jsx'
import { Silhouette } from './Fleet.jsx'
import './Settings.css'

function RateInput({ asset }) {
  const s = useStore()
  const [v, setV] = useState(String(asset.rate))
  const commit = () => {
    const n = Math.round(Number(v))
    if (!n || n < 0) { setV(String(asset.rate)); return }
    if (n !== asset.rate) { s.updateAsset(asset.id, { rate: n }, `${asset.code} wet hire rate changed to ${money(n)}/hr`); s.notify(`${asset.code} now ${money(n)}/hr + GST`) }
    setV(String(n))
  }
  return (
    <div className="set-rate">
      <span>$</span>
      <input className="input num" type="number" inputMode="numeric" min="0" step="5" value={v} aria-label={`${asset.name} hourly rate`}
        onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      <span className="muted small">/hr</span>
    </div>
  )
}

function RateCardForm() {
  const s = useStore()
  const [f, setF] = useState(() => ({ ...rateCard, afterHours: rateCard.afterHours * 100, sunday: rateCard.sunday * 100 }))
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const n = (v) => Number(v) || 0
  const save = () => {
    s.saveSetting('rateCard', { ...rateCard, minHours: n(f.minHours), dogman: n(f.dogman), rigger: n(f.rigger), trafficController: n(f.trafficController), pilotVehicle: n(f.pilotVehicle),
      afterHours: n(f.afterHours) / 100, sunday: n(f.sunday) / 100, cancellation: String(f.cancellation).trim(), quoteValidDays: n(f.quoteValidDays) }, 'Rate card updated')
    s.notify('Rate card saved. New quotes and invoices use it from now on')
  }
  const num = (label, k, step = 5) => <Field label={label}><input className="input num" type="number" min="0" step={step} value={f[k]} onChange={set(k)} /></Field>
  return (
    <div className="card-body stack">
      <div className="form-grid">
        {num('Minimum hire (hours)', 'minHours', 0.5)}
        {num('Dogman ($/hr)', 'dogman')}
        {num('Rigger ($/hr)', 'rigger')}
        {num('Traffic controller ($/hr)', 'trafficController')}
        {num('Pilot vehicle ($/hr)', 'pilotVehicle')}
        {num('After hours and Saturday loading (%)', 'afterHours')}
        {num('Sunday and public holiday loading (%)', 'sunday')}
        {num('Quotes valid for (days)', 'quoteValidDays', 1)}
        <div className="full"><Field label="Cancellation terms (printed on quotes)"><input className="input" value={f.cancellation} onChange={set('cancellation')} /></Field></div>
      </div>
      <div className="small muted">All rates are ex GST; {rateCard.gst * 100}% GST is added on quotes and invoices. After hours means weekdays before 6am or after 6pm. Invoices already created keep the rates they were issued at.</div>
      <div><button className="btn primary" onClick={save}>Save rate card</button></div>
    </div>
  )
}

function DepositForm() {
  const s = useStore()
  const [f, setF] = useState({ ...deposits })
  const save = () => {
    s.saveSetting('deposits', { pct: Math.min(100, Math.max(0, Math.round(Number(f.pct) || 0))), terms: String(f.terms).trim() }, 'Deposit settings updated')
    s.notify('Deposit settings saved. Quotes you send from now on use them')
  }
  return (
    <div className="card-body stack">
      <Field label="Deposit on quotes (%)"><input className="input num" style={{ maxWidth: 140 }} type="number" min="0" max="100" step="5" value={f.pct} onChange={(e) => setF((x) => ({ ...x, pct: e.target.value }))} /></Field>
      <Field label="Refund terms (printed on quotes that ask for a deposit)"><textarea className="input" value={f.terms} onChange={(e) => setF((x) => ({ ...x, terms: e.target.value }))} /></Field>
      <div className="small muted">Asked for by default when the customer pays on completion. You can change it on each quote as you send it. Set it to 0 to stop asking.</div>
      <div><button className="btn primary" onClick={save}>Save deposit settings</button></div>
    </div>
  )
}

function CompanyForm() {
  const s = useStore()
  const [f, setF] = useState(() => ({ ...company }))
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const save = () => { s.saveSetting('company', Object.fromEntries(Object.entries(f).map(([k, v]) => [k, String(v).trim()])), 'Company details updated'); s.notify('Company details saved') }
  return (
    <div className="card-body stack">
      <div className="form-grid">
        <Field label="Business name"><input className="input" value={f.name} onChange={set('name')} /></Field>
        <Field label="ABN (printed on invoices)"><input className="input" value={f.abn} onChange={set('abn')} placeholder="00 000 000 000" /></Field>
        <div className="full"><Field label="Yard address"><input className="input" value={f.yard} onChange={set('yard')} /></Field></div>
        <Field label="Phone (customers are told to call this)"><input className="input" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Email (customer replies come here)"><input className="input" type="email" value={f.email} onChange={set('email')} /></Field>
        <div className="full"><Field label="Bank details for EFT (printed on invoices)"><input className="input" value={f.bank} onChange={set('bank')} placeholder="e.g. Craneworx Pty Ltd, BSB 000-000, Acc 00000000" /></Field></div>
        <div className="full"><Field label="Service area"><input className="input" value={f.serviceArea} onChange={set('serviceArea')} /></Field></div>
      </div>
      {!f.abn && <Alert tone="amber">Add the ABN before sending tax invoices.</Alert>}
      <div><button className="btn primary" onClick={save}>Save company details</button></div>
    </div>
  )
}

function Numbering() {
  const s = useStore()
  const rows = [['jobs', 'Next job', 'J-', s.seq.job], ['quotes', 'Next quote', 'Q-', s.seq.quote], ['invoices', 'Next invoice', 'INV-', s.seq.invoice]]
  const [v, setV] = useState({})
  const commit = (key, cur) => {
    const n = Math.floor(Number(v[key]))
    if (!n || n === cur) { setV((x) => ({ ...x, [key]: undefined })); return }
    if (n < cur && !window.confirm('Going back to a lower number can clash with numbers already used. Continue?')) { setV((x) => ({ ...x, [key]: undefined })); return }
    s.setNextNumber(key, n); s.notify('Numbering updated'); setV((x) => ({ ...x, [key]: undefined }))
  }
  return (
    <div className="card-body stack">
      <div className="form-grid">
        {rows.map(([key, label, prefix, cur]) => (
          <Field key={key} label={`${label} (${prefix})`}>
            <input className="input num" type="number" min="1" value={v[key] ?? cur ?? ''} onChange={(e) => setV((x) => ({ ...x, [key]: e.target.value }))} onBlur={() => v[key] !== undefined && commit(key, cur)} />
          </Field>
        ))}
      </div>
      <div className="small muted">Set the next invoice number to carry on from your existing invoices before you create the first one here.</div>
    </div>
  )
}

const userErrors = { invalid: 'Check the name and email address.', short_password: 'The password needs 8 characters or more.', not_yourself: 'You can’t switch off or demote your own login.', office_only: 'Only office logins can do this.' }

function Logins() {
  const s = useStore()
  const [users, setUsers] = useState(null)
  const [form, setForm] = useState(null) // { id?, name, email, password, role, crewId, active }
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => { s.server('users').then((r) => r.ok && setUsers(r.users)) }, [s.server])
  useEffect(() => { load() }, [load])
  const set = (k) => (e) => setForm((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  const blank = { name: '', email: '', password: '', role: 'operator', crewId: '', active: true }
  const pickCrew = (e) => { const p = s.person[e.target.value]; setForm((x) => ({ ...x, crewId: e.target.value, name: x.name || p?.name || '' })) }
  const save = async () => {
    setBusy(true)
    const body = { name: form.name, role: form.role, crewId: form.role === 'operator' ? form.crewId : '' }
    const r = form.id
      ? await s.server('user-update', { id: form.id, ...body, active: form.active, ...(form.password ? { password: form.password } : {}) })
      : await s.server('user-create', { ...body, email: form.email, password: form.password })
    setBusy(false)
    if (!r.ok) { s.notify(userErrors[r.error] || r.error, 'err'); return }
    s.log(form.id ? `Login for ${form.name} updated` : `Login created for ${form.name} (${form.role === 'office' ? 'office' : 'crew'})`)
    s.notify(form.id ? 'Login saved' : `Login created. Give ${form.name.split(' ')[0]} the email and password`)
    setForm(null); load()
  }
  const linked = new Set((users || []).filter((u) => u.crew_id && u.active).map((u) => u.crew_id))
  const noLogin = s.crew.filter((p) => !linked.has(p.id))
  return (
    <>
      <div className="list">
        {users === null && <div className="li muted">Loading…</div>}
        {(users || []).map((u) => (
          <div key={u.id} className="li">
            <Avatar name={u.name} o={u.role === 'office'} />
            <div className="grow"><div className="t">{u.name}</div><div className="s">{u.email}{u.role === 'operator' ? `, ${s.person[u.crew_id]?.name ? `phone app as ${s.person[u.crew_id].name}` : 'not linked to a crew member'}` : ''}</div></div>
            {!u.active ? <Badge tone="red">Off</Badge> : <Badge tone={u.role === 'office' ? 'green' : ''}>{u.role === 'office' ? 'Office' : 'Crew'}</Badge>}
            <button className="btn sm ghost" aria-label={`Edit ${u.name}`} onClick={() => setForm({ id: u.id, name: u.name, email: u.email, password: '', role: u.role, crewId: u.crew_id || '', active: u.active })}><Pencil size={14} /></button>
          </div>
        ))}
      </div>
      <div className="card-body stack">
        {noLogin.length > 0 && <div className="small muted"><Smartphone size={13} /> No phone app login yet: {noLogin.map((p) => p.name).join(', ')}.</div>}
        <div><button className="btn" onClick={() => setForm(blank)}><UserPlus size={16} />Add a login</button></div>
      </div>
      {form && (
        <Modal title={form.id ? `Login for ${form.name}` : 'Add a login'} onClose={() => setForm(null)}
          foot={<><button className="btn" onClick={() => setForm(null)}>Cancel</button><button className="btn primary" disabled={busy || !form.name.trim() || (!form.id && (!form.email.trim() || form.password.length < 8))} onClick={save}>{form.id ? 'Save' : 'Create login'}</button></>}>
          <Field label="Access">
            <select className="input" value={form.role} onChange={set('role')}>
              <option value="operator">Crew: phone app only, sees their own jobs</option>
              <option value="office">Office: everything</option>
            </select>
          </Field>
          {form.role === 'operator' && (
            <Field label="Crew member">
              <select className="input" value={form.crewId} onChange={pickCrew}>
                <option value="">Choose a crew member</option>
                {s.crew.map((p) => <option key={p.id} value={p.id}>{p.name}, {p.role}</option>)}
              </select>
            </Field>
          )}
          {form.role === 'operator' && s.crew.length === 0 && <Alert tone="amber">Add the crew member on the <a href="#crew">Crew</a> page first, then link their login here.</Alert>}
          <div className="form-grid">
            <Field label="Name"><input className="input" value={form.name} onChange={set('name')} /></Field>
            <Field label="Email (their sign-in)"><input className="input" type="email" value={form.email} disabled={!!form.id} onChange={set('email')} autoComplete="off" /></Field>
          </div>
          <Field label={form.id ? 'Set a new password (leave blank to keep the current one)' : 'Password (8 characters or more)'}>
            <input className="input" type="text" value={form.password} onChange={set('password')} autoComplete="off" />
          </Field>
          {form.id && <label className="check"><input type="checkbox" checked={form.active} onChange={set('active')} />Login is switched on</label>}
          <div className="small muted">Tell them the email and password yourself. They can change the password after signing in.</div>
        </Modal>
      )}
    </>
  )
}

function Connections() {
  const s = useStore()
  const L = s.links, X = s.xero
  const [busy, setBusy] = useState(false)
  // Coming back from Xero's sign-in lands on #settings; refresh the status.
  useEffect(() => {
    s.reloadLinks()
    const note = new URLSearchParams(location.search).get('xero')
    if (!note) return
    history.replaceState(null, '', location.pathname + location.hash)
    s.notify({ cancelled: 'Xero sign-in was cancelled', no_organisation: 'That Xero login has no organisation to connect' }[note] || 'Xero didn’t connect. Try again.', 'err')
  }, [s.reloadLinks]) // eslint-disable-line react-hooks/exhaustive-deps
  const connectXero = async () => {
    setBusy(true)
    const r = await s.xeroCall('connect', { returnTo: location.origin + location.pathname + '#settings' })
    setBusy(false)
    if (r.ok && r.url) location.href = r.url; else s.notify(`Couldn’t start the Xero connection: ${r.error}`, 'err')
  }
  const disconnectXero = async () => {
    if (!window.confirm('Disconnect Xero? Invoices will stop being sent across.')) return
    setBusy(true); await s.xeroCall('disconnect'); await s.reloadLinks(); setBusy(false); s.notify('Xero disconnected')
  }
  const row = (name, on, desc, action) => (
    <div className="li set-int">
      <span className="avatar set-ic">{on ? <CheckCircle2 size={16} /> : <Link2 size={16} />}</span>
      <div className="grow"><div className="t">{name}</div><div className="s">{desc}</div></div>
      {action || (on ? <Badge tone="green">Connected</Badge> : <Badge tone="amber">Not connected</Badge>)}
    </div>
  )
  if (!L) return <div className="card-body muted">Checking connections…</div>
  return (
    <div className="list">
      {row('Website enquiry form', L.website, L.website ? 'Enquiries from craneworx.net.au land in Enquiries as well as being emailed to the yard.' : 'The form on craneworx.net.au still only emails the yard.')}
      {row('Email', L.email, L.email ? `Quotes, invoices, reminders, statements and signed dockets go out from ${L.emailFrom}. Replies come to ${company.email}.` : 'Needs a Resend key and a verified Craneworx sending address. Until then nothing is emailed to customers.')}
      {row('SMS', !!L.sms, L.sms ? `ETA texts, quotes and crew job details send through ${L.sms === 'twilio' ? 'Twilio' : 'ClickSend'} from ${L.smsFrom}.` : 'Needs a Twilio or ClickSend account and a sending number or registered sender name. Until then no texts are sent.')}
      {row('Card payments', !!s.cards?.on, s.cards?.on ? `Deposits are taken through Stripe on the quote link${s.cards.test ? '. Test mode: no real money moves' : ''}.` : 'Needs a Stripe key and webhook secret. Until then customers can sign quotes but not pay deposits.', s.cards?.on && s.cards.test ? <Badge tone="amber">Test mode</Badge> : null)}
      {row('Xero', !!X?.connected, X?.connected ? `Connected to ${X.org || 'your Xero organisation'}. New invoices go across as approved sales invoices; payments are pulled back from the Invoices page.`
        : L.xeroKeys ? 'Ready to connect. Sign in to Xero as someone who can approve invoices.' : 'Needs a Xero app set up for Craneworx first (client ID and secret).',
        X?.connected ? <button className="btn sm" disabled={busy} onClick={disconnectXero}>Disconnect</button> : L.xeroKeys ? <button className="btn sm primary" disabled={busy} onClick={connectXero}>Connect Xero</button> : null)}
      {X?.connected && (
        <div className="li set-int"><span className="avatar set-ic" /><div className="grow"><XeroAccount /></div></div>
      )}
      {row('Assistant', !!s.ai, s.ai ? 'Ask anything about jobs, money, crew and fleet from the orange button at the bottom of any page. Each question is billed to your Anthropic account.' : 'Needs an Anthropic API key. Until then the Ask button explains it isn’t connected.')}
      {row('Payroll', false, 'Not connected. Approved timesheets download as a spreadsheet from the Timesheets page.', <Badge>Spreadsheet</Badge>)}
    </div>
  )
}

function XeroAccount() {
  const s = useStore()
  const [v, setV] = useState(company.xeroSalesAccount || '200')
  const commit = () => { const code = v.trim(); if (code && code !== company.xeroSalesAccount) { s.saveSetting('company', { ...company, xeroSalesAccount: code }, `Xero sales account set to ${code}`); s.notify('Xero sales account saved') } }
  return <Field label="Xero sales account code for crane hire income"><input className="input num" style={{ maxWidth: 140 }} value={v} onChange={(e) => setV(e.target.value)} onBlur={commit} /></Field>
}

function Messages() {
  const [rows, setRows] = useState(null)
  useEffect(() => { supa.from('messages').select('*').order('at', { ascending: false }).limit(15).then(({ data }) => setRows(data || [])) }, [])
  if (!rows) return <div className="card-body muted">Loading…</div>
  if (!rows.length) return <div className="card-body small muted">Nothing sent yet. Every text and email the system sends is listed here.</div>
  return (
    <div className="list">
      {rows.map((m) => (
        <div key={m.id} className="li">
          <div className="grow"><div className="t">{m.kind === 'sms' ? 'Text' : 'Email'} to {m.recipient}{m.ref ? `, ${m.ref}` : ''}</div>
            <div className="s">{new Date(m.at).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}, {m.actor_name}{m.subject ? `, “${m.subject}”` : ''}{m.error ? `. ${m.error}` : ''}</div></div>
          <Badge tone={m.status === 'sent' ? 'green' : m.status === 'failed' ? 'red' : 'amber'}>{m.status === 'sent' ? 'Sent' : m.status === 'failed' ? 'Failed' : 'Not connected'}</Badge>
        </div>
      ))}
    </div>
  )
}

export default function Settings() {
  const s = useStore()
  return (
    <>
      <PageHead title="Rate card & settings" sub="Rates, company details, logins and connections." />
      <div className="chips set-jump only-phone" role="group" aria-label="Jump to">
        {['Rates', 'Labour', 'Deposits', 'Company', 'Numbering', 'Logins', 'Connections', 'Messages'].map((l, i) => <button key={l} className="chip" onClick={() => document.querySelectorAll('.set-grid .card')[i]?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{l}</button>)}
      </div>
      <div className="grid g-main set-grid">
        <div className="stack" style={{ gap: 16 }}>
          <Card title="Wet hire rates (with operator)" action={<Badge>Ex GST</Badge>}>
            <div className="list">
              {s.assets.map((a) => (
                <div key={a.id} className="li set-asset">
                  <span className="set-sil hide-phone"><Silhouette asset={a} size={64} /></span>
                  <div className="grow"><div className="t">{a.name}</div><div className="s">{a.code}, {a.tonnes >= 1 ? `${a.tonnes}t` : 'Platform'}, {a.type}</div></div>
                  <RateInput key={a.rate} asset={a} />
                </div>
              ))}
            </div>
            <div className="card-body small muted set-note">Check these against your real rates. Changes flow straight into new quotes. Add or remove machines on the <a href="#fleet">Fleet</a> page.</div>
          </Card>
          <Card title="Labour, loadings and terms"><RateCardForm key={JSON.stringify(s.settings.rateCard)} /></Card>
          <Card title="Deposits"><DepositForm key={JSON.stringify(s.settings.deposits)} /></Card>
          <Card title="Company details"><CompanyForm key={JSON.stringify(s.settings.company)} /></Card>
          <Card title="Numbering"><Numbering /></Card>
        </div>

        <div className="stack" style={{ gap: 16, alignContent: 'start' }}>
          <Card title="Logins"><Logins /></Card>
          <Card title="Connections"><Connections /></Card>
          <Card title="Recent texts and emails"><Messages /></Card>
        </div>
      </div>
    </>
  )
}
