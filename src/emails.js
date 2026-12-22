// Plain, table-based emails for quotes, invoices, reminders, statements and dockets.
// Each builder returns { subject, html, text }.
import { company, rateCard } from './data.js'
import { money, fmtLong, fmtDay, time12, amountDue } from './logic.js'

const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const first = (n = '') => n.trim().split(' ')[0] || 'there'
const longDate = (d) => fmtDay(d, { day: 'numeric', month: 'long', year: 'numeric' })

function wrap(inner) {
  const foot = [company.name, company.yard, company.phone, company.email, company.abn && `ABN ${company.abn}`].filter(Boolean).map(esc).join(' · ')
  return `<div style="font:15px/1.55 Arial,Helvetica,sans-serif;color:#1a1a17;max-width:640px">${inner}<p style="margin:28px 0 0;padding-top:12px;border-top:1px solid #ddd;font-size:12px;color:#666">${foot}</p></div>`
}
const p = (t) => `<p style="margin:0 0 14px">${t}</p>`
const td = 'padding:7px 10px;border-bottom:1px solid #e6e6e6;vertical-align:top'
const r = 'text-align:right;white-space:nowrap'

function linesTable(lines) {
  const rows = lines.map((l) => `<tr><td style="${td}">${esc(l.label)}${l.note ? `<br><span style="font-size:12px;color:#666">${esc(l.note)}</span>` : ''}</td><td style="${td};${r}">${l.unit ? `${+Number(l.qty).toFixed(2)} ${esc(l.unit)}` : ''}</td><td style="${td};${r}">${l.unit ? money(l.rate, true) : ''}</td><td style="${td};${r}">${money(l.amount, true)}</td></tr>`).join('')
  return `<table style="border-collapse:collapse;width:100%;margin:0 0 6px;font-size:14px"><tr><th style="${td};text-align:left">Item</th><th style="${td};${r}">Qty</th><th style="${td};${r}">Rate</th><th style="${td};${r}">Amount</th></tr>${rows}</table>`
}
function totals(subtotal, gst, total, label = 'Total inc GST') {
  const row = (k, v, b) => `<tr><td style="padding:4px 10px;${r}${b ? ';font-weight:bold' : ''}">${k}</td><td style="padding:4px 10px;${r};width:120px${b ? ';font-weight:bold' : ''}">${money(v, true)}</td></tr>`
  return `<table style="border-collapse:collapse;width:100%;margin:0 0 18px;font-size:14px">${row('Subtotal', subtotal)}${row('GST 10%', gst)}${row(label, total, true)}</table>`
}
const linesText = (lines) => lines.map((l) => `  ${l.label}${l.unit ? `, ${+Number(l.qty).toFixed(2)} ${l.unit} x ${money(l.rate, true)}` : ''}: ${money(l.amount, true)}`).join('\n')

export function quoteEmail({ id, contact, f, price, valid, terms, from, link, deposit }) {
  const subject = `Craneworx quote ${id}: ${f.title}`
  const when = `${fmtLong(f.date)}, ${time12(f.start)} start`
  const termLines = [
    `Minimum hire is ${rateCard.minHours} hours on site, charged from arrival on site.`,
    'Travel is charged yard to yard from Wingfield.',
    `Cancellation: ${rateCard.cancellation.toLowerCase()}.`,
    `Payment terms: ${terms && terms !== 'Pay on completion' ? `${terms} on your account` : 'payment on completion'}. Extra time on site is charged at the hourly rate.`,
    ...(deposit ? [`Deposit: ${money(deposit.amount, true)} (${deposit.pct}%) books the date and comes off the final invoice. ${deposit.terms}`] : []),
    'The customer provides safe access and ground able to take the crane’s outrigger or wheel loads.',
  ]
  const html = wrap(
    p(`Hi ${esc(first(contact))},`) +
    p(`Here is your quote for <b>${esc(f.title)}</b>${f.address ? ` at ${esc(f.address)}` : ''}, ${esc(when)}.`) +
    linesTable(price.lines) + totals(price.subtotal, price.gst, price.total) +
    (f.notes ? p(`<b>Notes:</b> ${esc(f.notes)}`) : '') +
    (link ? `<p style="margin:0 0 18px"><a href="${esc(link)}" style="display:inline-block;background:#c0560a;color:#fff;text-decoration:none;font-weight:bold;padding:13px 22px;border-radius:8px">${deposit ? 'View, sign and pay the deposit' : 'View and sign this quote'}</a></p>` : '') +
    p(`This quote (${esc(id)}) is valid until ${esc(valid)}. ${link ? 'Sign it with the button above' : 'To lock in the date'}, reply to this email or call us on ${esc(company.phone)}.`) +
    `<p style="margin:0 0 6px;font-size:13px"><b>Terms</b></p><ul style="margin:0 0 14px;padding-left:18px;font-size:13px;color:#444">${termLines.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` +
    p(`Thanks,<br>${esc(from)}<br>Craneworx`))
  const text = `Hi ${first(contact)},\n\nHere is your quote for ${f.title}${f.address ? ` at ${f.address}` : ''}, ${when}.\n\n${linesText(price.lines)}\n\n  Subtotal: ${money(price.subtotal, true)}\n  GST: ${money(price.gst, true)}\n  Total inc GST: ${money(price.total, true)}\n\n${f.notes ? `Notes: ${f.notes}\n\n` : ''}This quote (${id}) is valid until ${valid}. ${link ? `${deposit ? 'Sign it and pay the deposit' : 'Sign it'} here: ${link}\nOr` : 'To lock in the date,'} reply to this email or call us on ${company.phone}.\n\nTerms\n${termLines.map((t) => `- ${t}`).join('\n')}\n\nThanks,\n${from}\nCraneworx`
  return { subject, html, text }
}

// inv carries its own frozen lines: inv.jobs = [{ id, title, address, date, po, docket, lines, subtotal, gst, total }]
export function invoiceEmail({ inv, customer, contact, from }) {
  const subject = `Tax invoice ${inv.id} from Craneworx`
  const pay = company.bank ? `Pay by EFT to ${company.bank}, quoting ${inv.id}.` : `Pay by EFT, quoting ${inv.id}.`
  const blocks = inv.jobs.map((j) =>
    `<p style="margin:16px 0 6px;font-size:14px"><b>${esc(j.id)}, ${esc(j.title)}</b><br><span style="color:#666;font-size:13px">${esc(j.address)}, ${esc(fmtDay(j.date))}${j.po ? `, PO ${esc(j.po)}` : ''}${j.docket ? `. Docket ${time12(j.docket.start)} to ${time12(j.docket.finish)}, signed by ${esc(j.docket.signedBy)}` : ''}</span></p>` + linesTable(j.lines)).join('')
  const html = wrap(
    p(`Hi ${esc(first(contact?.name))},`) +
    p(`Please find tax invoice <b>${esc(inv.id)}</b> for ${esc(customer.name)} below.`) +
    `<table style="border-collapse:collapse;margin:0 0 8px;font-size:14px"><tr><td style="padding:2px 14px 2px 0;color:#666">Issued</td><td>${esc(longDate(inv.issued))}</td></tr><tr><td style="padding:2px 14px 2px 0;color:#666">Due</td><td>${esc(longDate(inv.due))}</td></tr><tr><td style="padding:2px 14px 2px 0;color:#666">Terms</td><td>${esc(customer.terms || '')}</td></tr></table>` +
    blocks + totals(inv.subtotal, inv.gst, inv.total, inv.deposit ? 'Total inc GST' : `Total due ${fmtDay(inv.due)}`) +
    (inv.deposit ? p(`Less deposit paid by card: ${money(inv.deposit, true)}<br><b>Balance due ${esc(fmtDay(inv.due))}: ${money(amountDue(inv), true)}</b>`) : '') +
    p(esc(pay)) + p(`Thanks,<br>${esc(from)}<br>Craneworx`))
  const text = `Hi ${first(contact?.name)},\n\nTax invoice ${inv.id} for ${customer.name}\nIssued ${longDate(inv.issued)}, due ${longDate(inv.due)}\n\n${inv.jobs.map((j) => `${j.id}, ${j.title}, ${j.address}, ${fmtDay(j.date)}${j.po ? `, PO ${j.po}` : ''}\n${linesText(j.lines)}`).join('\n\n')}\n\n  Subtotal: ${money(inv.subtotal, true)}\n  GST: ${money(inv.gst, true)}\n  ${inv.deposit ? `Total inc GST: ${money(inv.total, true)}\n  Less deposit paid: ${money(inv.deposit, true)}\n  Balance due: ${money(amountDue(inv), true)}` : `Total due: ${money(inv.total, true)}`}\n\n${pay}\n\nThanks,\n${from}\nCraneworx`
  return { subject, html, text }
}

export function reminderEmail({ inv, amount, contact, late, from }) {
  const subject = `${late > 0 ? 'Overdue' : 'Upcoming'} invoice ${inv.id} from Craneworx`
  const body = `A friendly reminder that invoice ${inv.id} for ${money(amount, true)} inc GST ${late > 0 ? `was due on ${longDate(inv.due)} and is now ${late} day${late === 1 ? '' : 's'} overdue` : `is due on ${longDate(inv.due)}`}.`
  const pay = company.bank ? `Pay by EFT to ${company.bank}, quoting ${inv.id}.` : `Pay by EFT, quoting ${inv.id}.`
  const html = wrap(p(`Hi ${esc(first(contact?.name))},`) + p(esc(body)) + p(esc(pay)) + p('If it’s already been paid, thanks and please ignore this email.') + p(`${esc(from)}<br>Craneworx, ${esc(company.phone)}`))
  const text = `Hi ${first(contact?.name)},\n\n${body}\n\n${pay}\n\nIf it's already been paid, thanks and please ignore this email.\n\n${from}\nCraneworx, ${company.phone}`
  return { subject, html, text, body }
}

export function statementEmail({ customer, contact, items, total, asAt, from }) {
  const subject = `Statement from Craneworx as at ${longDate(asAt)}`
  const rows = items.map((o) => `<tr><td style="${td}">${esc(o.id)}</td><td style="${td}">${esc(fmtDay(o.issued))}</td><td style="${td}">${esc(fmtDay(o.due))}${o.late > 0 ? `, ${o.late} days overdue` : ''}</td><td style="${td};${r}">${money(o.amount, true)}</td></tr>`).join('')
  const html = wrap(p(`Hi ${esc(first(contact?.name))},`) + p(`Here is the statement for ${esc(customer.name)} as at ${esc(longDate(asAt))}.`) +
    `<table style="border-collapse:collapse;width:100%;font-size:14px"><tr><th style="${td};text-align:left">Invoice</th><th style="${td};text-align:left">Issued</th><th style="${td};text-align:left">Due</th><th style="${td};${r}">Amount</th></tr>${rows}<tr><td colspan="3" style="${td};${r};font-weight:bold">Balance owing</td><td style="${td};${r};font-weight:bold">${money(total, true)}</td></tr></table>` +
    p('') + p(`${esc(from)}<br>Craneworx, ${esc(company.phone)}`))
  const text = `Hi ${first(contact?.name)},\n\nStatement for ${customer.name} as at ${longDate(asAt)}\n\n${items.map((o) => `  ${o.id}, issued ${fmtDay(o.issued)}, due ${fmtDay(o.due)}${o.late > 0 ? ` (${o.late} days overdue)` : ''}: ${money(o.amount, true)}`).join('\n')}\n\n  Balance owing: ${money(total, true)}\n\n${from}\nCraneworx, ${company.phone}`
  return { subject, html, text }
}

export function docketEmail({ job, asset, docket, hours, operator }) {
  const subject = `Craneworx docket ${job.id}: ${job.title}`
  const rows = [['Job', `${job.id}, ${job.title}`], ['Site', job.address], ['Date', fmtLong(job.date)], ['Crane', asset?.name || ''], ['Operator', operator || ''],
    ['On site', `${time12(docket.start)} to ${time12(docket.finish)}${docket.breaks ? `, ${docket.breaks} min breaks` : ''}`], ['Hours on site', `${hours.toFixed(2)} hrs`],
    ['Travel', `${(docket.travelOut || 0) + (docket.travelBack || 0)} hrs`], ['Signed by', `${docket.signedBy}, ${docket.signedAt}`], ['Notes', docket.notes || '']].filter((x) => x[1])
  const html = wrap(p(`Hi ${esc(first(docket.signedBy))},`) + p('Here is a copy of the docket you signed on site. Your invoice is worked out from these times.') +
    `<table style="border-collapse:collapse;font-size:14px">${rows.map(([k, v]) => `<tr><td style="padding:4px 14px 4px 0;color:#666;vertical-align:top">${esc(k)}</td><td style="padding:4px 0">${esc(v)}</td></tr>`).join('')}</table>` +
    p('') + p('Thanks,<br>Craneworx'))
  const text = `Hi ${first(docket.signedBy)},\n\nHere is a copy of the docket you signed on site. Your invoice is worked out from these times.\n\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nThanks,\nCraneworx`
  return { subject, html, text }
}
