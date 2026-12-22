import logo from './assets/logo.webp'
import { company, rateCard, TODAY } from './data.js'
import { money, fmtDay, fmtLong, time12 } from './logic.js'
import { SignatureMark } from './Signature.jsx'
import './QuoteDoc.css'

// The quote as the customer sees it: the office preview and the customer's own page both use this.
export default function QuoteDoc({ id, custName, contact, phone, f, craneName, price, valid, terms, issued = TODAY, deposit, signed }) {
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
          <div className="enq-doc-meta num">{id}, issued {fmtDay(issued, { day: 'numeric', month: 'short', year: 'numeric' })}</div>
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
      {price.loading?.pct > 0 && <div className="enq-doc-note">Rates include the {price.loading.label.replace('After', 'after').replace('Public', 'public')} loading for the start time.</div>}
      <div className="enq-doc-totals num">
        <div><span>Subtotal</span><span>{money(price.subtotal, true)}</span></div>
        <div><span>GST 10%</span><span>{money(price.gst, true)}</span></div>
        <div className="enq-doc-total"><span>Total inc GST</span><span>{money(price.total, true)}</span></div>
        {deposit && <div><span>Deposit to lock in the date</span><span>{money(deposit.amount, true)}</span></div>}
      </div>
      {f.notes && <div className="enq-doc-notes"><b>Notes</b><p>{f.notes}</p></div>}
      <div className="enq-doc-terms">
        <b>Terms</b>
        <ul>
          <li>Minimum hire is {rateCard.minHours} hours on site{craneName ? ` for the ${craneName}` : ''}, charged from arrival on site.</li>
          <li>Travel is charged yard to yard from {company.yard.split(',')[1]?.trim() || 'Wingfield'}.</li>
          <li>Cancellation: {rateCard.cancellation.toLowerCase()}.</li>
          <li>Payment terms: {terms && terms !== 'Pay on completion' ? `${terms} on your account` : 'payment on completion'}. Extra time on site is charged at the hourly rate.</li>
          {deposit && <li>Deposit: {money(deposit.amount, true)} ({deposit.pct}%) books the date and comes off the final invoice. {deposit.terms}</li>}
          <li>The customer provides safe access and ground able to take the crane’s outrigger or wheel loads.</li>
        </ul>
      </div>
      {signed && (
        <div className="enq-doc-sign">
          <div><span>Accepted and signed by</span><b>{signed.by}</b><div>{fmtDay(signed.at, { day: 'numeric', month: 'long', year: 'numeric' })}, {time12(signed.at.slice(11))} Adelaide time</div>
            {signed.po && <div>PO {signed.po}</div>}{signed.paid > 0 && <div>Deposit paid: {money(signed.paid, true)}</div>}</div>
          <SignatureMark sig={signed.signature} by={signed.by} />
        </div>
      )}
      <footer className="enq-doc-foot">{company.name}, {company.serviceArea}</footer>
    </article>
  )
}
