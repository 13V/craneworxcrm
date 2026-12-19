import { useMemo, useState } from 'react'
import { useStore } from './store.jsx'
import { checkAllocation, ticketOf, expiryState, time12, fmtLong } from './logic.js'
import { Modal, Field, Alert } from './ui.jsx'

// Book or re-allocate a job: date, start, crane, operator, dogman, with live compliance checks.
// Hard blocks (expired licence, crane in workshop, clash) disable Save.
export default function Allocate({ job, onClose, onSaved, title = 'Allocate job' }) {
  const s = useStore()
  const [f, setF] = useState({ date: job.date, start: job.start, estHours: job.estHours, assetId: job.assetId || '', operatorId: job.operatorId || '', dogmanId: job.dogmanId || '' })
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const [tell, setTell] = useState(false)
  const asset = s.asset[f.assetId], operator = s.person[f.operatorId], dogman = s.person[f.dogmanId]
  const draft = { ...job, ...f, estHours: Number(f.estHours) || job.estHours }
  const check = useMemo(() => checkAllocation({ job: draft, asset, operator, dogman, jobs: s.jobs }), [JSON.stringify(f), s.jobs])

  const opLabel = (p) => {
    if (!asset) return p.name
    const bad = asset.needs.find((t) => { const tk = ticketOf(p, t); return !tk || expiryState(tk.exp).state === 'expired' })
    return bad ? `${p.name} (no current ${bad})` : p.name
  }
  const save = () => {
    s.updateJob(job.id, { ...f, estHours: Number(f.estHours), assetId: f.assetId || null, operatorId: f.operatorId || null, dogmanId: f.dogmanId || null },
      `${job.id} allocated: ${asset?.name || 'no crane'}${operator ? ', ' + operator.name : ''}, ${f.date} ${time12(f.start)}`)
    s.notify(`${job.id} saved to the board`)
    if (tell) {
      const people = [operator, dogman].filter(Boolean)
      Promise.all(people.map((p) => s.sendSms(p.phone || '', `Hi ${p.name.split(' ')[0]}, you're on ${job.id}: ${job.title}, ${job.address}. ${fmtLong(f.date)}, ${time12(f.start)} start${asset ? `, ${asset.name}` : ''}. The job sheet is in the Craneworx app.`, job.id)))
        .then((rs) => { const bad = rs.filter((r) => !r.ok).length; s.notify(bad ? `${bad} job sheet text${bad === 1 ? '' : 's'} could not be sent` : `Job sheet texted to ${people.map((p) => p.name.split(' ')[0]).join(' and ')}`, bad ? 'err' : 'ok') })
    }
    onSaved?.(); onClose()
  }

  return (
    <Modal title={`${title}, ${job.id}`} onClose={onClose}
      foot={<>{!check.ok && <p className="alloc-why">Can’t save: {check.blocks[0]}</p>}<button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!check.ok} onClick={save}>Save to board</button></>}>
      <div className="small muted">{job.title}, {s.customer[job.customerId]?.name}, {job.address}</div>
      <div className="grid g3">
        <Field label="Date"><input className="input" type="date" value={f.date} onChange={set('date')} /></Field>
        <Field label="Start"><input className="input" type="time" value={f.start} onChange={set('start')} /></Field>
        <Field label="Hours on site"><input className="input" type="number" min="1" step="0.5" value={f.estHours} onChange={set('estHours')} /></Field>
      </div>
      <Field label="Crane or truck">
        <select className="input" value={f.assetId} onChange={set('assetId')}>
          <option value="">Not allocated</option>
          {s.assets.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.tonnes >= 1 ? a.tonnes + 't' : 'platform'}){a.status === 'workshop' ? ', in workshop' : ''}</option>)}
        </select>
      </Field>
      <div className="grid g2">
        <Field label="Operator">
          <select className="input" value={f.operatorId} onChange={set('operatorId')}>
            <option value="">Not allocated</option>
            {s.crew.filter((p) => !/Dogman/.test(p.role)).map((p) => <option key={p.id} value={p.id}>{opLabel(p)}</option>)}
          </select>
        </Field>
        <Field label="Dogman / rigger">
          <select className="input" value={f.dogmanId} onChange={set('dogmanId')}>
            <option value="">None</option>
            {s.crew.filter((p) => p.id !== f.operatorId && ticketOf(p, 'DG')).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
      </div>
      {s.links?.sms && (operator || dogman) && <label className="check"><input type="checkbox" checked={tell} onChange={(e) => setTell(e.target.checked)} />Text the job details to {[operator, dogman].filter(Boolean).map((p) => p.name.split(' ')[0]).join(' and ')}</label>}
      {job.load && <div className="small muted">Load: {job.load.desc}, {(job.load.weight / 1000).toFixed(1)}t at {job.load.radius}m radius, {job.liftPlan} lift plan</div>}
      {check.blocks.map((b) => <Alert key={b} tone="red"><b>Can’t book:</b> {b}</Alert>)}
      {check.warnings.map((w) => <Alert key={w} tone="amber">{w}</Alert>)}
      {check.ok && check.warnings.length === 0 && asset && operator && <Alert tone="green">All licences, inspections and times check out.</Alert>}
    </Modal>
  )
}
