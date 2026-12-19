import { useState } from 'react'
import { RotateCcw, Smartphone, Link2, CheckCircle2 } from 'lucide-react'
import { useStore } from '../store.jsx'
import { rateCard, users } from '../data.js'
import { money } from '../logic.js'
import { PageHead, Card, Badge, Avatar, Modal, Alert } from '../ui.jsx'
import { Silhouette } from './Fleet.jsx'
import './Settings.css'

const integrations = [
  { id: 'xero', name: 'Xero', desc: 'Invoices and payments sync both ways. Customers matched by name.', on: true },
  { id: 'sms', name: 'SMS', desc: 'ETA texts to customers and job sheets to operators.', on: true },
  { id: 'web', name: 'Website enquiry form', desc: 'The “Your lift” form on craneworx.net.au lands in Enquiries.', on: true },
  { id: 'cal', name: 'Google or Outlook calendar', desc: 'Show the dispatch board in Daniel’s and Nick’s calendars.', on: false },
  { id: 'payroll', name: 'Xero Payroll or KeyPay', desc: 'Send approved timesheets for pay runs.', on: false },
]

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

export default function Settings() {
  const s = useStore()
  const [resetOpen, setResetOpen] = useState(false)
  const [connected, setConnected] = useState(() => Object.fromEntries(integrations.map((i) => [i.id, i.on])))
  const r = rateCard
  const terms = [
    ['Minimum hire', `${r.minHours} hours, plus travel`],
    ['Dogman', `${money(r.dogman)}/hr`],
    ['Rigger', `${money(r.rigger)}/hr`],
    ['Traffic controller', `${money(r.trafficController)}/hr`],
    ['Pilot vehicle', `${money(r.pilotVehicle)}/hr`],
    ['After hours and Saturday', `+${r.afterHours * 100}% (weekdays before 6am or after 6pm)`],
    ['Sunday and public holidays', `+${r.sunday * 100}%`],
    ['Cancellation', r.cancellation],
    ['Quotes valid for', `${r.quoteValidDays} days`],
    ['GST', `${r.gst * 100}%, added to all rates shown`],
  ]

  return (
    <>
      <PageHead title="Rate card & settings" sub="What quotes and invoices are priced from, who uses the system and what it connects to." />
      <div className="grid g-main">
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
            <div className="card-body small muted set-note">Sample rates for the demo. Craneworx sets its own. Changes flow straight into new quotes.</div>
          </Card>

          <Card title="Labour, loadings and terms">
            <div className="card-body">
              <dl className="kv set-kv">{terms.map(([k, v]) => <div key={k} className="set-kv-row"><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            </div>
          </Card>
        </div>

        <div className="stack" style={{ gap: 16, alignContent: 'start' }}>
          <Card title="Users">
            <div className="list">
              {users.map((u) => (
                <div key={u.id} className="li"><Avatar name={u.name} o /><div className="grow"><div className="t">{u.name}</div><div className="s">{u.role}</div></div><Badge tone="green">Admin</Badge></div>
              ))}
              <a href="#operator" className="li">
                <span className="avatar set-ic"><Smartphone size={16} /></span>
                <div className="grow"><div className="t">Operators and dogmen</div><div className="s">{s.crew.length} crew use the phone app: job sheets, pre-starts, dockets and signatures</div></div>
              </a>
            </div>
          </Card>

          <Card title="Integrations">
            <div className="list">
              {integrations.map((i) => (
                <div key={i.id} className="li set-int">
                  <span className="avatar set-ic">{connected[i.id] ? <CheckCircle2 size={16} /> : <Link2 size={16} />}</span>
                  <div className="grow"><div className="t">{i.name}</div><div className="s">{i.desc}</div></div>
                  {connected[i.id] ? <Badge tone="green">Connected (demo)</Badge> : (
                    <button className="btn sm" onClick={() => { setConnected((c) => ({ ...c, [i.id]: true })); s.notify(`${i.name} shown as connected. Demo: nothing was connected.`) }}>Connect</button>
                  )}
                </div>
              ))}
            </div>
          </Card>

          <Card title="Demo data">
            <div className="card-body stack">
              <div className="small muted">Puts every job, quote, crane and ticket back to how the demo started. Anything you changed on this device is cleared.</div>
              <button className="btn danger" onClick={() => setResetOpen(true)}><RotateCcw size={16} />Reset demo data</button>
            </div>
          </Card>
        </div>
      </div>

      {resetOpen && (
        <Modal title="Reset demo data?" onClose={() => setResetOpen(false)}
          foot={<><button className="btn" onClick={() => setResetOpen(false)}>Cancel</button><button className="btn primary" onClick={() => { s.reset(); setResetOpen(false) }}>Reset</button></>}>
          <Alert tone="amber">Jobs, quotes, invoices, rates and crane changes made in this demo will go back to the sample data.</Alert>
        </Modal>
      )}
    </>
  )
}
