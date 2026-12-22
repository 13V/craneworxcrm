import { rateCard, ticketTypes, TODAY } from './data.js'
import { holidayOn } from './holidays.js'

export const money = (n, cents = false) =>
  (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-AU', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })

export const parseDay = (s) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d, 12) }
export const daysUntil = (s) => Math.round((parseDay(s) - parseDay(TODAY)) / 86400000)
export const fmtDay = (s, opts = { weekday: 'short', day: 'numeric', month: 'short' }) => parseDay(s).toLocaleDateString('en-AU', opts)
export const fmtLong = (s) => fmtDay(s, { weekday: 'long', day: 'numeric', month: 'long' })
export const dayLabel = (s) => {
  const n = daysUntil(s)
  if (n === 0) return 'Today'
  if (n === 1) return 'Tomorrow'
  if (n === -1) return 'Yesterday'
  return fmtDay(s)
}
export const time12 = (t) => {
  if (!t) return ''
  const [h, m] = t.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`
}
export const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
export const initials = (name = '') => name.split(' ').map((w) => w[0]).slice(0, 2).join('')

// Status of a dated item (licence, inspection, rego): expired / soon (<=30 days) / ok.
export function expiryState(date, soon = 30) {
  if (!date) return { state: 'none', days: null, label: 'No expiry' }
  const days = daysUntil(date)
  if (days < 0) return { state: 'expired', days, label: `Expired ${-days} day${days === -1 ? '' : 's'} ago` }
  if (days <= soon) return { state: 'soon', days, label: days === 0 ? 'Expires today' : `${days} day${days === 1 ? '' : 's'} left` }
  return { state: 'ok', days, label: `Valid to ${fmtDay(date, { day: 'numeric', month: 'short', year: 'numeric' })}` }
}

export const pctText = (v) => `${+(v * 100).toFixed(1)}%`

// Loading for a job start: weekday daytime 0, after hours / Saturday, then Sunday / SA public holidays.
export function loadingFor(date, start = '07:00') {
  const dow = parseDay(date).getDay(), hol = holidayOn(date, start)
  if (hol) return { pct: rateCard.sunday, label: `Public holiday (${hol.name}) +${pctText(rateCard.sunday)}`, holiday: hol.name }
  if (dow === 0) return { pct: rateCard.sunday, label: `Sunday +${pctText(rateCard.sunday)}` }
  if (dow === 6) return { pct: rateCard.afterHours, label: `Saturday +${pctText(rateCard.afterHours)}` }
  const m = toMin(start)
  if (m < 360 || m >= 1080) return { pct: rateCard.afterHours, label: `After hours +${pctText(rateCard.afterHours)}` }
  return { pct: 0, label: 'Ordinary hours' }
}

// Price a quote or an estimated job.
export function priceEstimate({ asset, estHours, travel = 0, dogman = false, pilot = false, permitsCost = 0, date, start }) {
  const lines = []
  if (!asset) return { lines, subtotal: 0, gst: 0, total: 0 }
  const load = loadingFor(date, start)
  const hireHours = Math.max(rateCard.minHours, estHours)
  const rate = asset.rate * (1 + load.pct)
  lines.push({ label: `${asset.name} with operator`, qty: hireHours, unit: 'hrs', rate, amount: hireHours * rate,
    note: estHours < rateCard.minHours ? `${rateCard.minHours} hour minimum applies` : load.pct ? load.label : '' })
  if (travel) lines.push({ label: 'Travel, yard to site and return', qty: travel, unit: 'hrs', rate: asset.rate, amount: travel * asset.rate })
  if (dogman) { const r = rateCard.dogman * (1 + load.pct); lines.push({ label: 'Dogman', qty: hireHours + travel, unit: 'hrs', rate: r, amount: (hireHours + travel) * r }) }
  if (pilot) lines.push({ label: 'Pilot vehicle', qty: travel, unit: 'hrs', rate: rateCard.pilotVehicle, amount: travel * rateCard.pilotVehicle })
  if (permitsCost) lines.push({ label: 'Permits (at cost)', qty: 1, unit: '', rate: permitsCost, amount: permitsCost })
  const subtotal = lines.reduce((s, l) => s + l.amount, 0)
  const gst = subtotal * rateCard.gst
  return { lines, subtotal, gst, total: subtotal + gst, loading: load }
}

// Money already taken for a job or quote, less anything refunded.
export const depositHeld = (d) => (d ? Math.max(0, Math.round((d.amount - (d.refunded || 0)) * 100) / 100) : 0)
// What's left to pay on an invoice once any deposit is taken off.
export const amountDue = (inv) => Math.max(0, Math.round(((inv.total || 0) - (inv.deposit || 0)) * 100) / 100)
export const stripeUrl = (d) => `https://dashboard.stripe.com/${d.test ? 'test/' : ''}payments/${d.paymentId}`
// Customers on trading terms sign only; everyone else can be asked for a deposit.
export const hasAccount = (c) => !!c?.terms && c.terms !== 'Pay on completion'

// The suburb is whatever follows the last comma in the address.
export const suburbOf = (address) => (address || '').split(',').map((x) => x.trim()).filter(Boolean).pop() || 'Adelaide'

// A first record for a customer typed into a quote or a new job.
export const newCustomerDoc = (f, notes) => ({
  name: f.newName.trim(), type: f.newName === f.contact ? 'Private' : 'New customer', terms: 'Pay on completion', creditLimit: 0, since: TODAY.slice(0, 4),
  contacts: [{ name: f.contact || f.newName.trim(), role: 'Contact', phone: f.newPhone, email: f.newEmail.trim() }],
  sites: f.address ? [{ address: f.address, notes: '' }] : [], notes,
})

// Hours on site from a docket, less breaks.
export function docketHours(d) {
  if (!d?.start || !d?.finish) return 0
  return Math.max(0, (toMin(d.finish) - toMin(d.start) - (d.breaks || 0)) / 60)
}

// Invoice lines built from a signed docket using the billing rules.
export function priceDocket(job, asset) {
  const d = job.docket
  const onsite = docketHours(d)
  const travel = (d.travelOut || 0) + (d.travelBack || 0)
  const est = priceEstimate({ asset, estHours: onsite, travel, dogman: !!job.dogmanId, date: job.date, start: d.start,
    permitsCost: (job.permits || []).some((p) => /council/i.test(p)) ? 180 : 0 })
  return { ...est, onsite, travel }
}

export function ticketOf(person, t) { return person?.tickets.find((x) => x.t === t) }

// Check an allocation. Blocks are hard stops, warnings let you go ahead.
export function checkAllocation({ job, asset, operator, dogman, jobs }) {
  const blocks = [], warnings = []
  if (asset) {
    if (asset.status === 'workshop') blocks.push(`${asset.name} is in the workshop`)
    const ann = expiryState(asset.annualDue)
    if (ann.state === 'expired') blocks.push(`${asset.name}: annual inspection overdue (${ann.label.toLowerCase()})`)
    const rego = expiryState(asset.regoExpiry)
    if (rego.state === 'expired') blocks.push(`${asset.name}: registration expired`)
    if (asset.craneSafe) { const cs = expiryState(asset.craneSafe, 14); if (cs.state !== 'ok') warnings.push(`${asset.name}: CraneSafe ${cs.label.toLowerCase()}`) }
    if (asset.nextService && asset.hours >= asset.nextService - 20) warnings.push(`${asset.name}: service due in ${Math.max(0, asset.nextService - asset.hours)} hours`)
    if (job.load?.weight && asset.kind === 'crane' && job.load.weight / 1000 > asset.tonnes * 0.5)
      warnings.push(`Load is ${(job.load.weight / 1000).toFixed(1)}t at ${job.load.radius}m. Check the ${asset.tonnes}t chart and lift plan`)
    const clash = jobs.find((j) => j.id !== job.id && j.assetId === asset.id && j.date === job.date && overlaps(j, job))
    if (clash) blocks.push(`${asset.name} is already on ${clash.id} (${clash.title}) at ${time12(clash.start)}`)
    if (asset.type === 'Pick and carry' && !['Tanunda', 'Nuriootpa', 'Angaston'].includes(job.suburb)) {
      const m = toMin(job.start), dow = parseDay(job.date).getDay()
      if (dow >= 1 && dow <= 5 && ((m >= 420 && m < 540) || (m >= 960 && m < 1080)))
        warnings.push('Franna travel in metro Adelaide is restricted 7–9am and 4–6pm on weekdays (NHVR notice). Check the travel time')
    }
  }
  if (operator) {
    const needs = asset?.needs || []
    for (const t of needs) {
      const tk = ticketOf(operator, t)
      if (!tk) blocks.push(`${operator.name} doesn't hold a ${ticketTypes[t].short} licence for the ${asset.name}`)
      else { const s = expiryState(tk.exp); if (s.state === 'expired') blocks.push(`${operator.name}'s ${ticketTypes[t].short} licence expired ${-s.days} days ago`)
        else if (s.state === 'soon') warnings.push(`${operator.name}'s ${ticketTypes[t].short} licence expires in ${s.days} days`) }
    }
    const clash = jobs.find((j) => j.id !== job.id && (j.operatorId === operator.id || j.dogmanId === operator.id) && j.date === job.date && overlaps(j, job))
    if (clash) blocks.push(`${operator.name} is already on ${clash.id} at ${time12(clash.start)}`)
  }
  if (dogman) {
    const dg = ticketOf(dogman, 'DG')
    if (!dg) blocks.push(`${dogman.name} has no dogging ticket`)
    else if (expiryState(dg.exp).state === 'expired') blocks.push(`${dogman.name}'s dogging ticket has expired`)
    const fa = ticketOf(dogman, 'FA')
    if (fa && expiryState(fa.exp).state === 'expired') warnings.push(`${dogman.name}'s first aid certificate has expired`)
    const clash = jobs.find((j) => j.id !== job.id && (j.operatorId === dogman.id || j.dogmanId === dogman.id) && j.date === job.date && overlaps(j, job))
    if (clash) blocks.push(`${dogman.name} is already on ${clash.id} at ${time12(clash.start)}`)
  }
  if ((job.permits || []).some((p) => /pending/i.test(p))) warnings.push('Permits still pending for this job')
  if (!job.swms) warnings.push('SWMS not attached yet')
  return { blocks, warnings, ok: blocks.length === 0 }
}

export function overlaps(a, b) {
  const as = toMin(a.start), ae = as + (a.estHours + (a.travel || 0)) * 60
  const bs = toMin(b.start), be = bs + (b.estHours + (b.travel || 0)) * 60
  return as < be && bs < ae
}

// Rough Mobile Crane Hiring Award split for a shift. A guide for payroll, check against the award.
export function awardSplit(date, start, hours) {
  const dow = parseDay(date).getDay()
  if (dow === 0) return { ord: 0, ot15: 0, ot20: hours }
  if (dow === 6) return { ord: 0, ot15: Math.min(2, hours), ot20: Math.max(0, hours - 2) }
  const ord = Math.min(7.6, hours)
  const rest = hours - ord
  return { ord, ot15: Math.min(2, rest), ot20: Math.max(0, rest - 2) }
}

export const statusMeta = {
  booked: { label: 'Booked', tone: 'blue' },
  confirmed: { label: 'Confirmed', tone: 'ink' },
  onsite: { label: 'On site', tone: 'hi' },
  completed: { label: 'Docket signed', tone: 'green' },
  invoiced: { label: 'Invoiced', tone: 'grey' },
  paid: { label: 'Paid', tone: 'grey' },
  cancelled: { label: 'Cancelled', tone: 'red' },
}
