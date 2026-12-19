import { useEffect, useMemo, useState } from 'react'
import { Zap, Inbox, FileText, BellRing, HardHat, Receipt, Star, ShieldCheck, Sunrise, Mail, MessageSquare, ChevronDown, Play, RefreshCw } from 'lucide-react'
import { useStore } from '../store.jsx'
import { company } from '../data.js'
import { supa, automations as server } from '../supa.js'
import { PageHead, Card, Stat, Badge, Alert, Empty } from '../ui.jsx'
import './Automations.css'

const hours = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => [from + i, `${((from + i + 11) % 12) + 1}${from + i < 12 ? 'am' : 'pm'}`])
const DAYS = [[1, 'Monday'], [2, 'Tuesday'], [3, 'Wednesday'], [4, 'Thursday'], [5, 'Friday']]

// Each automation: what sets it off, what it does, and the few things the office can tune.
const RULES = [
  { id: 'enquiry_ack', group: 'Customers', Icon: Inbox, channel: 'either', title: 'Acknowledge website enquiries',
    when: 'A new enquiry arrives from the website', does: 'Emails (or texts, if there’s no email) to say it’s been received and you’ll call back.', timing: 'Within five minutes, any time of day.', fresh: true },
  { id: 'quote_followup', group: 'Customers', Icon: FileText, channel: 'email', title: 'Follow up quotes with no answer',
    when: 'A sent quote has had no answer', does: 'Emails the contact once, asking if they have questions or want to lock in a date.', timing: 'Weekdays, 9am to 4pm.', fresh: true,
    fields: [{ k: 'days', label: 'Days after sending', type: 'num', d: 3, min: 1, max: 30 }] },
  { id: 'customer_reminder', group: 'Customers', Icon: BellRing, channel: 'sms', title: 'Remind customers the day before',
    when: 'A booked job is on tomorrow', does: 'Texts the site contact the crane, date, start time and address.', timing: 'The afternoon before.',
    fields: [{ k: 'hour', label: 'Send from', type: 'pick', d: 15, options: hours(8, 19) }] },
  { id: 'job_thanks', group: 'Customers', Icon: Star, channel: 'email', title: 'Thank customers and ask for a review',
    when: 'A job has been completed', does: 'Emails a thank-you to the site contact, with your Google review link if you add one.', timing: 'Monday to Saturday, 9am to 4pm.', fresh: true,
    fields: [{ k: 'days', label: 'Days after the job', type: 'num', d: 1, min: 0, max: 14 }, { k: 'reviewUrl', label: 'Google review link (optional)', type: 'text', d: '', ph: 'https://g.page/r/...', wide: true }] },
  { id: 'invoice_overdue', group: 'Money', Icon: Receipt, channel: 'email', title: 'Chase overdue invoices',
    when: 'An invoice is unpaid past its due date', does: 'Emails the accounts contact a reminder and marks the invoice as reminded.', timing: 'Weekdays, 9am to 4pm. Stops the moment the invoice is marked paid.',
    warn: 'This covers invoices that are already overdue, so check the preview before switching it on.',
    fields: [{ k: 'days', label: 'First reminder, days overdue', type: 'num', d: 7, min: 1, max: 90 }, { k: 'repeat', label: 'Then every (days)', type: 'num', d: 7, min: 3, max: 60 }, { k: 'max', label: 'Reminders at most', type: 'num', d: 3, min: 1, max: 6 }] },
  { id: 'crew_reminder', group: 'Crew and yard', Icon: HardHat, channel: 'sms', title: 'Text the crew tomorrow’s job',
    when: 'A crew member is on a job tomorrow', does: 'Texts the operator and dogman the job, address, start time and crane.', timing: 'The afternoon before.',
    fields: [{ k: 'hour', label: 'Send from', type: 'pick', d: 15, options: hours(8, 19) }] },
  { id: 'compliance_digest', group: 'Crew and yard', Icon: ShieldCheck, channel: 'email', office: true, title: 'Weekly compliance list',
    when: 'Tickets, registrations or inspections are close to running out', does: 'Emails the office one list of everything expired or about to expire. Nothing is sent in a clear week.', timing: 'Once a week.',
    fields: [{ k: 'dow', label: 'Day', type: 'pick', d: 1, options: DAYS }, { k: 'hour', label: 'Send from', type: 'pick', d: 7, options: hours(5, 12) }, { k: 'within', label: 'Look ahead (days)', type: 'num', d: 30, min: 7, max: 120 }, { k: 'to', label: 'Send to', type: 'text', d: '', ph: 'office email', wide: true }] },
  { id: 'daily_summary', group: 'Crew and yard', Icon: Sunrise, channel: 'email', office: true, title: 'Morning summary',
    when: 'Each working morning', does: 'Emails the office today’s jobs with crane and operator, anything unallocated this week, and what’s waiting: enquiries, quotes, unbilled jobs, overdue invoices.', timing: 'Monday to Saturday.',
    fields: [{ k: 'hour', label: 'Send from', type: 'pick', d: 6, options: hours(4, 12) }, { k: 'to', label: 'Send to', type: 'text', d: '', ph: 'office email', wide: true }] },
]
const GROUPS = ['Customers', 'Money', 'Crew and yard']
const nowStamp = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Australia/Adelaide', dateStyle: 'short', timeStyle: 'short' }).format(new Date())
const when = (iso) => new Intl.DateTimeFormat('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

function Switch({ on, onChange, label, disabled }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} className={`au-switch${on ? ' on' : ''}`} onClick={() => onChange(!on)}><i /></button>
}

function Rule({ rule, cfg, links, preview, sentCount, save }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState({})
  const on = !!cfg.on, { Icon } = rule
  const p = preview?.[rule.id]
  const val = (f) => draft[f.k] ?? cfg[f.k] ?? (f.k === 'to' ? company.email : f.d)
  const needs = rule.channel === 'either' ? (!links?.email && !links?.sms ? 'email or SMS' : null) : rule.channel === 'email' ? (!links?.email ? 'email' : null) : (!links?.sms ? 'SMS' : null)
  const commit = (f, raw) => {
    let v = raw
    if (f.type === 'num') { v = Math.round(Number(raw)); if (!Number.isFinite(v)) return; v = Math.min(f.max, Math.max(f.min, v)) }
    if (f.type === 'pick') v = Number(raw)
    if (f.type === 'text') v = String(raw).trim()
    setDraft((d) => { const n = { ...d }; delete n[f.k]; return n })
    if (v !== (cfg[f.k] ?? f.d)) save(rule, { ...cfg, [f.k]: v }, `${rule.title}: ${f.label.toLowerCase()} changed`)
  }
  const toggle = (next) => save(rule, { ...cfg, on: next, ...(next ? { since: nowStamp() } : {}) }, `Automation ${next ? 'switched on' : 'switched off'}: ${rule.title}`)
  return (
    <div className={`au-rule${on ? ' on' : ''}${open ? ' open' : ''}`}>
      <div className="au-top">
        <span className="au-ic"><Icon size={18} /></span>
        <div className="grow">
          <div className="au-title">{rule.title}</div>
          <div className="au-flow"><b>When</b> {rule.when.charAt(0).toLowerCase() + rule.when.slice(1)}. <b>Then</b> {rule.does.charAt(0).toLowerCase() + rule.does.slice(1)}</div>
          <div className="au-meta">
            <span className="au-chan">{rule.channel !== 'sms' && <><Mail size={13} />Email</>}{rule.channel === 'either' && ' or '}{rule.channel !== 'email' && <><MessageSquare size={13} />Text</>}{rule.office ? ' to the office' : ''}</span>
            <span>{rule.timing}</span>
            {sentCount > 0 && <span>{sentCount} sent so far</span>}
          </div>
        </div>
        <div className="au-side">
          <Switch on={on} onChange={toggle} label={`${rule.title}: ${on ? 'on' : 'off'}`} />
          {on ? (needs ? <Badge tone="amber">Waiting for {needs}</Badge> : <Badge tone="green" dot>Running</Badge>) : <Badge>Off</Badge>}
        </div>
      </div>
      {on && needs && <Alert tone="amber">This is switched on but can’t send yet: {needs} isn’t connected. Nothing is queued up; it starts from when {needs} is connected in <a href="#settings">Settings</a>.</Alert>}
      {rule.warn && !on && <div className="au-warn">{rule.warn}</div>}
      <button type="button" className="au-more" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <ChevronDown size={15} className={open ? 'flip' : ''} />
        {p ? (p.count ? `${p.count} would send right now` : rule.fresh && !on ? 'Only applies to new ones after you switch it on' : 'Nothing to send right now') : 'Settings and preview'}
      </button>
      {open && (
        <div className="au-open">
          {rule.fields && (
            <div className="au-fields">
              {rule.fields.map((f) => (
                <label key={f.k} className={`au-field${f.wide ? ' wide' : ''}`}><span>{f.label}</span>
                  {f.type === 'pick' ? <select className="input" value={val(f)} onChange={(e) => commit(f, e.target.value)}>{f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                    : <input className="input" type={f.type === 'num' ? 'number' : 'text'} min={f.min} max={f.max} placeholder={f.ph} value={val(f)}
                      onChange={(e) => setDraft((d) => ({ ...d, [f.k]: e.target.value }))} onBlur={(e) => commit(f, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.target.blur()} />}
                </label>
              ))}
            </div>
          )}
          {p?.items?.length > 0 ? (
            <div className="au-prev">
              <div className="au-prev-h">{on ? 'Next to go' : 'Would go if switched on'}{p.count > p.items.length ? ` (first ${p.items.length} of ${p.count})` : ''}</div>
              {p.items.map((m, i) => (
                <div key={i} className="au-msg">
                  <div className="au-msg-to">{m.channel === 'sms' ? <MessageSquare size={13} /> : <Mail size={13} />}<b>{m.who}</b><span>{m.to}</span><span className="au-ref">{m.ref}</span></div>
                  {m.subject && <div className="au-msg-sub">{m.subject}</div>}
                  <div className="au-msg-body">{m.text}</div>
                </div>
              ))}
            </div>
          ) : <div className="small muted">{p ? 'Nothing matches right now, so there’s no example to show.' : 'Loading the preview…'}</div>}
        </div>
      )}
    </div>
  )
}

export default function Automations() {
  const s = useStore()
  const [preview, setPreview] = useState(null)
  const [runs, setRuns] = useState(null)
  const [busy, setBusy] = useState(false)
  const rules = s.settings.automations?.rules || {}
  const links = s.links

  const load = async () => {
    const [p, r] = await Promise.all([server('preview'), supa.from('automation_runs').select('*').order('at', { ascending: false }).limit(200)])
    if (p.ok) setPreview(p.preview)
    setRuns(r.data || [])
  }
  useEffect(() => { s.reloadLinks(); load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (rule, next, msg) => {
    await s.saveSetting('automations', { rules: { ...rules, [rule.id]: next } }, msg)
    load()
  }
  const runNow = async () => {
    setBusy(true)
    const r = await server('run')
    setBusy(false)
    s.notify(!r.ok ? 'Couldn’t run the automations. Try again.' : r.sent ? `${r.sent} message${r.sent === 1 ? '' : 's'} sent${r.failed ? `, ${r.failed} failed` : ''}` : r.failed ? `${r.failed} failed to send` : 'Nothing was due', r.ok && !r.failed ? 'ok' : 'err')
    load()
  }
  const sentBy = useMemo(() => { const m = {}; (runs || []).forEach((r) => { if (r.status === 'sent') m[r.rule] = (m[r.rule] || 0) + 1 }); return m }, [runs])
  const onCount = RULES.filter((r) => rules[r.id]?.on).length
  const week = (runs || []).filter((r) => r.status === 'sent' && Date.now() - new Date(r.at) < 7 * 864e5).length
  const failed = (runs || []).filter((r) => r.status === 'failed').length
  const title = Object.fromEntries(RULES.map((r) => [r.id, r.title]))

  return (
    <div className="stack au" style={{ gap: 18 }}>
      <PageHead title="Automations" sub="Jobs the system does on its own. Each one stays off until you switch it on, and you can see exactly what it would send first.">
        <button className="btn" onClick={load}><RefreshCw size={15} />Refresh</button>
        <button className="btn primary" disabled={busy || !onCount} onClick={runNow}><Play size={15} />{busy ? 'Running…' : 'Run now'}</button>
      </PageHead>
      <div className="grid g4">
        <Stat k="Switched on" v={`${onCount} of ${RULES.length}`} d="Checked every five minutes" />
        <Stat k="Sent this week" v={week} d="Emails and texts sent for you" />
        <Stat k="Email" v={links ? (links.email ? 'Connected' : 'Not connected') : '…'} d={links?.email ? `From ${links.emailFrom}` : 'Email automations wait until it is'} />
        <Stat k="SMS" v={links ? (links.sms ? 'Connected' : 'Not connected') : '…'} d={links?.sms ? `From ${links.smsFrom}` : 'Text automations wait until it is'} />
      </div>
      {links && !links.email && !links.sms && <Alert tone="amber"><b>Nothing can send yet.</b> Email and SMS aren’t connected, so automations you switch on will wait. Connect them in <a href="#settings">Settings</a>; the previews below already work.</Alert>}
      {GROUPS.map((g) => (
        <Card key={g} title={g} pad={false}>
          <div className="au-list">{RULES.filter((r) => r.group === g).map((r) => <Rule key={r.id} rule={r} cfg={rules[r.id] || {}} links={links} preview={preview} sentCount={sentBy[r.id] || 0} save={save} />)}</div>
        </Card>
      ))}
      <Card title="Recent activity" action={failed ? <Badge tone="red">{failed} failed</Badge> : null} pad={false}>
        {!runs ? <Empty>Loading…</Empty> : runs.length === 0 ? <Empty><Zap size={18} /> Nothing has been sent automatically yet. Everything an automation sends is listed here.</Empty> : (
          <div className="au-table"><table className="tbl-stack">
            <thead><tr><th>When</th><th>Automation</th><th>What happened</th><th>To</th><th>Result</th></tr></thead>
            <tbody>{runs.slice(0, 50).map((r) => (
              <tr key={r.id}><td className="nowrap">{when(r.at)}</td><td>{title[r.rule] || r.rule}</td><td>{r.summary}</td><td className="sub">{r.recipient}</td>
                <td>{r.status === 'sent' ? <Badge tone="green">Sent</Badge> : r.status === 'failed' ? <span title={r.error || ''}><Badge tone="red">Failed</Badge></span> : <Badge>Sending</Badge>}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
    </div>
  )
}
