// Shared constants for Craneworx Yard. Records (jobs, customers, crew, fleet)
// live in the database; this file only holds reference lists and the settings
// defaults that the database overrides on load.

export const pad = (n) => String(n).padStart(2, '0')
export const ymd = (dt) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`
export const day = (offset = 0) => { const t = new Date(); t.setHours(12, 0, 0, 0); t.setDate(t.getDate() + offset); return ymd(t) }
export const TODAY = day(0)

// Company details and the rate card are edited in Settings. These two objects
// are updated in place when settings load, so every screen reads the live values.
export const company = {
  name: 'Craneworx',
  yard: '11–15 Millers Road, Wingfield SA 5013',
  phone: '0430 041 135',
  email: 'daniel@craneworx.net.au',
  serviceArea: 'Adelaide, Angle Vale, Gawler and the Barossa',
  abn: '',
  bank: '',
  xeroSalesAccount: '200',
}

export const rateCard = {
  minHours: 4,
  dogman: 105,
  rigger: 110,
  trafficController: 95,
  pilotVehicle: 110,
  afterHours: 0.25, // weekday before 6am / after 6pm, and Saturday
  sunday: 0.5, // Sunday and public holidays
  cancellation: 'Full minimum charge if cancelled within 24 hours of start',
  quoteValidDays: 14,
  gst: 0.1,
}

// Deposits asked for on quotes to customers without an account.
export const deposits = {
  pct: 25,
  terms: 'We refund it in full if we can’t do the job, or if you cancel more than 24 hours before the start.',
}

export function applySettings(settings) {
  if (settings.deposits) Object.assign(deposits, settings.deposits)
  if (settings.company) Object.assign(company, settings.company)
  if (settings.rateCard) Object.assign(rateCard, settings.rateCard)
}

// Licence and ticket types. hrw = high risk work licence (SafeWork SA, 5-year renewal).
export const ticketTypes = {
  CN: { name: 'Non-slewing mobile crane (CN)', hrw: true, short: 'CN' },
  C2: { name: 'Slewing mobile crane up to 20t (C2)', hrw: true, short: 'C2' },
  C6: { name: 'Slewing mobile crane up to 60t (C6)', hrw: true, short: 'C6' },
  C1: { name: 'Slewing mobile crane up to 100t (C1)', hrw: true, short: 'C1' },
  CV: { name: 'Vehicle loading crane (CV)', hrw: true, short: 'CV' },
  DG: { name: 'Dogging (DG)', hrw: true, short: 'DG' },
  RB: { name: 'Basic rigging (RB)', hrw: true, short: 'RB' },
  RI: { name: 'Intermediate rigging (RI)', hrw: true, short: 'RI' },
  WP: { name: 'Boom-type EWP 11m+ (WP)', hrw: true, short: 'WP' },
  HR: { name: 'Heavy rigid driver licence', short: 'HR' },
  HC: { name: 'Heavy combination driver licence', short: 'HC' },
  WC: { name: 'White Card (general construction induction)', short: 'White Card', noExpiry: true },
  FA: { name: 'First aid (HLTAID011)', short: 'First aid' },
  TC: { name: 'Traffic controller', short: 'Traffic' },
}

export const preStartItems = [
  'Walk-around: no damage, leaks or loose parts',
  'Tyres and wheel nuts',
  'Engine oil, coolant, hydraulic oil levels',
  'Hook, safety latch and hook block',
  'Wire rope and sheaves: no kinks, broken wires or crushing',
  'Rated capacity indicator: tested and correct duty selected',
  'Articulation and boom limits working',
  'Horn, lights, beacons and reversing alarm',
  'Load chart, logbook and registration in cab',
  'Fire extinguisher and first aid kit',
  'Lifting gear tagged and in date (slings, shackles)',
]
