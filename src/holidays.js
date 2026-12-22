// South Australian public holidays, worked out from the rules published by SafeWork SA
// (Public Holidays Act 2023), so no yearly list has to be kept up to date.
const iso = (y, m, d) => { const x = new Date(Date.UTC(y, m - 1, d)); return x.toISOString().slice(0, 10) }
const dowOf = (s) => new Date(`${s}T00:00:00Z`).getUTCDay()
const plus = (s, n) => { const [y, m, d] = s.split('-').map(Number); return iso(y, m, d + n) }
const nthMonday = (y, m, n) => iso(y, m, 1 + ((8 - dowOf(iso(y, m, 1))) % 7) + (n - 1) * 7)

// Easter Sunday (Gregorian computus).
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114
  return iso(y, Math.floor(n / 31), (n % 31) + 1)
}

const cache = {}
// { 'YYYY-MM-DD': { name, from? } }. `from` is set when only the evening is a holiday (7pm to midnight).
export function holidaysIn(y) {
  if (cache[y]) return cache[y]
  const out = {}, add = (d, name, from) => { out[d] ??= from ? { name, from } : { name } }
  const weekend = (d) => [0, 6].includes(dowOf(d))
  const nextMonday = (d) => plus(d, dowOf(d) === 6 ? 2 : 1)

  const ny = iso(y, 1, 1), aus = iso(y, 1, 26), xmas = iso(y, 12, 25), proc = iso(y, 12, 26), es = easter(y)
  add(ny, 'New Year’s Day'); if (weekend(ny)) add(nextMonday(ny), 'New Year’s Day holiday')
  add(weekend(aus) ? nextMonday(aus) : aus, 'Australia Day')          // moves to the Monday
  add(nthMonday(y, 3, 2), 'Adelaide Cup Day')
  add(plus(es, -2), 'Good Friday'); add(plus(es, -1), 'Easter Saturday'); add(es, 'Easter Sunday'); add(plus(es, 1), 'Easter Monday')
  add(iso(y, 4, 25), 'ANZAC Day')                                     // no substitute day
  add(nthMonday(y, 6, 2), 'King’s Birthday')
  add(nthMonday(y, 10, 1), 'Labour Day')
  add(iso(y, 12, 24), 'Christmas Eve', '19:00')
  add(xmas, 'Christmas Day'); if (weekend(xmas)) add(nextMonday(xmas), 'Christmas Day holiday')
  add(proc, 'Proclamation Day')
  if (dowOf(proc) === 6) add(plus(proc, 2), 'Proclamation Day holiday')
  if (dowOf(proc) === 0) add(plus(proc, 2), 'Proclamation Day holiday')
  if (dowOf(proc) === 1) add(plus(proc, 1), 'Proclamation Day holiday')
  add(iso(y, 12, 31), 'New Year’s Eve', '19:00')
  return (cache[y] = out)
}

// The holiday on a date, or null. Pass a start time to rule out part-day evenings that haven't begun.
export function holidayOn(date, start) {
  if (!date) return null
  const h = holidaysIn(Number(date.slice(0, 4)))[date.slice(0, 10)]
  return !h || (h.from && start !== undefined && start < h.from) ? null : h
}
