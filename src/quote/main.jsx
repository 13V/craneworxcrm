import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import { Phone, CheckCircle2, MessageSquare } from 'lucide-react'
import logo from '../assets/logo.webp'
import { URL, KEY } from '../config.js'
import { applySettings, company } from '../data.js'
import { money, fmtLong, time12 } from '../logic.js'
import QuoteDoc from '../QuoteDoc.jsx'
import './quote.css'

const token = () => location.hash.slice(1)
async function call(action, body = {}) {
  try {
    const r = await fetch(`${URL}/functions/v1/quote`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: `Bearer ${KEY}` }, body: JSON.stringify({ action, token: token(), ...body }) })
    return await r.json()
  } catch { return { ok: false, error: 'offline' } }
}

const ENDED = {
  accepted: ['This job is booked', 'You’re all set. Call us if anything changes.'],
  declined: ['You’ve declined this quote', 'Changed your mind? Give us a call and we’ll send it again.'],
  replaced: ['There’s a newer version of this quote', 'Use the latest link we sent you, or call us and we’ll send it again.'],
  changed: ['We’re updating this quote', 'We’ve changed something since sending this. A new link is on the way, or call us now.'],
  closed: ['This quote is no longer open', 'Give us a call and we’ll put together a new one.'],
  not_found: ['We couldn’t find that quote', 'Check you opened the whole link, or call us and we’ll send it again.'],
}

function Page() {
  const [d, setD] = useState(null)
  const [mode, setMode] = useState(null) // null, 'accept' or 'decline'
  const [f, setF] = useState({ name: '', po: '', note: '', reason: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [justNow, setJustNow] = useState(false)

  const load = async () => {
    setD(null)
    const r = await call('view')
    if (r.ok) { applySettings({ company: r.company, rateCard: r.view?.rate }); if (r.view) setF((x) => ({ ...x, name: x.name || r.view.contact || '' })) }
    setD(r.ok ? r : { state: r.error === 'not_found' ? 'not_found' : 'offline' })
  }
  useEffect(() => { load(); addEventListener('hashchange', load); return () => removeEventListener('hashchange', load) }, [])

  const answer = async (e) => {
    e.preventDefault()
    if (busy) return
    if (mode === 'accept' && f.name.trim().length < 2) { setErr('Add your name so we know who accepted.'); return }
    setBusy(true); setErr('')
    const r = await call(mode, mode === 'accept' ? { name: f.name, po: f.po, note: f.note } : { reason: f.reason })
    setBusy(false)
    if (!r.ok) { setErr(`That didn’t go through. Check your connection and try again, or call us on ${company.phone}.`); return }
    setMode(null); setJustNow(true); window.scrollTo(0, 0)
    // If the quote moved on while the page was open, show where it stands instead.
    setD((x) => ({ ...x, state: r.state, by: r.state === 'accepted' ? f.name.trim() : x.by }))
  }
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const tel = company.phone.replace(/\s/g, '')

  if (!d) return <Shell><p className="q-msg" role="status">Loading your quote…</p></Shell>
  if (d.state === 'offline') return <Shell><Msg t="We couldn’t load your quote" s="Check your connection and try again."><button className="q-btn" onClick={load}>Try again</button></Msg></Shell>

  const v = d.view, open = d.state === 'open', booked = d.state === 'accepted'
  const end = ENDED[d.state]
  return (
    <Shell>
      {booked && justNow ? (
        <Msg good t={`Thanks ${(d.by || '').split(' ')[0]}, that’s accepted`} s={`We’ve got you down for ${fmtLong(v.f.date)} at ${time12(v.f.start)}. We’ll be in touch to confirm the crane and crew.`} />
      ) : end ? <Msg good={booked} t={end[0]} s={booked && v ? `${v.f.title}, ${fmtLong(v.f.date)} at ${time12(v.f.start)}. Call us if anything changes.` : end[1]} /> : null}
      {d.state === 'expired' && <Msg t="This quote has expired" s="Give us a call and we’ll check the price and date for you." />}
      {open && <div className="q-top"><h1>{v.f.title}</h1><p>{fmtLong(v.f.date)}, {time12(v.f.start)} start{v.f.address ? `, ${v.f.address}` : ''}</p></div>}
      {!open && <Contact tel={tel} />}
      {v && !['declined'].includes(d.state) && <QuoteDoc {...v} />}
      {open && <Contact tel={tel} />}

      {open && !mode && (
        <div className="q-bar"><div>
          <div className="q-price"><b>{money(v.price.total, true)}</b><span>inc GST, valid to {v.valid}</span></div>
          <button className="q-btn ghost" onClick={() => { setErr(''); setMode('decline') }}>Decline</button>
          <button className="q-btn go" onClick={() => { setErr(''); setMode('accept') }}>Accept quote</button>
        </div></div>
      )}
      {open && mode && (
        <div className="q-sheet" role="dialog" aria-modal="true" aria-labelledby="q-h" onKeyDown={(e) => e.key === 'Escape' && !busy && setMode(null)}>
          <form onSubmit={answer}>
            <h2 id="q-h">{mode === 'accept' ? 'Accept this quote' : 'Decline this quote'}</h2>
            {mode === 'accept' ? <>
              <p>{money(v.price.total, true)} inc GST for {fmtLong(v.f.date)} at {time12(v.f.start)}.</p>
              <label>Your name<input autoFocus value={f.name} onChange={set('name')} autoComplete="name" maxLength={120} /></label>
              <label>PO number <i>(optional)</i><input value={f.po} onChange={set('po')} maxLength={60} /></label>
              <label>Anything we should know? <i>(optional)</i><textarea rows={2} value={f.note} onChange={set('note')} maxLength={1000} placeholder="Gate codes, access, who to ask for" /></label>
              <p className="q-fine">By accepting you agree to the price and terms on the quote. We’ll confirm the crane and crew with you.</p>
            </> : <label>Would you mind telling us why? <i>(optional)</i><textarea autoFocus rows={3} value={f.reason} onChange={set('reason')} maxLength={500} /></label>}
            {err && <p className="q-err" role="alert">{err}</p>}
            <div className="q-acts">
              <button type="button" className="q-btn ghost" disabled={busy} onClick={() => setMode(null)}>Go back</button>
              <button className={`q-btn ${mode === 'accept' ? 'go' : 'no'}`} disabled={busy}>{busy ? 'Sending…' : mode === 'accept' ? 'Accept and book' : 'Decline quote'}</button>
            </div>
          </form>
        </div>
      )}
    </Shell>
  )
}

const Shell = ({ children }) => <><header className="q-hdr"><img src={logo} alt="Craneworx crane hire service" /></header><main className="q-main">{children}</main></>
const Msg = ({ good, t, s, children }) => <section className={`q-end${good ? ' good' : ''}`} role="status">{good && <CheckCircle2 size={34} />}<h1>{t}</h1><p>{s}</p>{children}</section>
const Contact = ({ tel }) => <div className="q-contact"><a className="q-btn ghost" href={`tel:${tel}`}><Phone size={17} />Call {company.phone}</a><a className="q-btn ghost" href={`sms:${tel}`}><MessageSquare size={17} />Text us</a></div>

createRoot(document.getElementById('root')).render(<Page />)
