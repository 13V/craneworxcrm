import { createContext, useContext, useEffect, useMemo, useState, useCallback, useRef } from 'react'
import * as seed from './data.js'

const KEY = 'craneworx-yard-demo-v2'
const fresh = () => ({
  jobs: structuredClone(seed.jobs),
  quotes: structuredClone(seed.quotes),
  enquiries: structuredClone(seed.enquiries),
  invoices: structuredClone(seed.invoices),
  assets: structuredClone(seed.assets),
  crew: structuredClone(seed.crew),
  customers: structuredClone(seed.customers),
  activity: structuredClone(seed.activity),
  seq: { job: 2520, quote: 1055, invoice: 3330, customer: 0 },
})

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) { const s = JSON.parse(raw); if (s.seededOn === seed.TODAY) return s }
  } catch { /* storage may be blocked */ }
  return { ...fresh(), seededOn: seed.TODAY }
}

const Ctx = createContext(null)

export function StoreProvider({ children }) {
  const [state, setState] = useState(load)
  const [toast, setToast] = useState(null)
  const ref = useRef(state)
  ref.current = state
  const take = (key) => { const seq = { ...ref.current.seq }; const n = seq[key] || 0; seq[key] = n + 1; ref.current = { ...ref.current, seq }; return n }

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* ignore */ } }, [state])

  const notify = useCallback((text, tone = 'ok') => {
    setToast({ text, tone, id: Date.now() })
    setTimeout(() => setToast((t) => (t && Date.now() - t.id > 3200 ? null : t)), 3500)
  }, [])

  const now = () => { const d = new Date(); return `${seed.TODAY} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }

  const api = useMemo(() => {
    const log = (s, text) => ({ ...s, activity: [{ at: now(), text }, ...s.activity].slice(0, 40) })
    return {
      updateJob(id, patch, msg) {
        setState((s) => { let n = { ...s, jobs: s.jobs.map((j) => (j.id === id ? { ...j, ...patch } : j)) }; return msg ? log(n, msg) : n })
      },
      addJob(job, msg) {
        const id = `J-${take('job')}`
        setState((s) => { const n = { ...s, seq: { ...s.seq, job: Math.max(s.seq.job, Number(id.slice(2)) + 1) }, jobs: [...s.jobs, { ...job, id }] }; return log(n, msg || `Job ${id} booked`) })
        return id
      },
      updateQuote(id, patch, msg) {
        setState((s) => { const n = { ...s, quotes: s.quotes.map((q) => (q.id === id ? { ...q, ...patch } : q)) }; return msg ? log(n, msg) : n })
      },
      addQuote(q) {
        const id = `Q-${take('quote')}`
        setState((s) => log({ ...s, seq: { ...s.seq, quote: Math.max(s.seq.quote, Number(id.slice(2)) + 1) }, quotes: [{ ...q, id }, ...s.quotes] }, `Quote ${id} drafted`))
        return id
      },
      updateEnquiry(id, patch) { setState((s) => ({ ...s, enquiries: s.enquiries.map((e) => (e.id === id ? { ...e, ...patch } : e)) })) },
      addInvoice(inv, msg) {
        const id = `INV-${take('invoice')}`
        setState((s) => {
          const n = { ...s, seq: { ...s.seq, invoice: Math.max(s.seq.invoice, Number(id.slice(4)) + 1) }, invoices: [{ ...inv, id }, ...s.invoices],
            jobs: s.jobs.map((j) => (inv.jobIds.includes(j.id) ? { ...j, status: 'invoiced', invoiceId: id } : j)) }
          return log(n, msg || `Invoice ${id} created`)
        })
        return id
      },
      updateInvoice(id, patch, msg) {
        setState((s) => { const n = { ...s, invoices: s.invoices.map((i) => (i.id === id ? { ...i, ...patch } : i)),
          jobs: patch.status === 'paid' ? s.jobs.map((j) => (j.invoiceId === id ? { ...j, status: 'paid' } : j)) : s.jobs }
          return msg ? log(n, msg) : n })
      },
      updateAsset(id, patch, msg) { setState((s) => { const n = { ...s, assets: s.assets.map((a) => (a.id === id ? { ...a, ...patch } : a)) }; return msg ? log(n, msg) : n }) },
      updateCustomer(id, patch) { setState((s) => ({ ...s, customers: s.customers.map((c) => (c.id === id ? { ...c, ...patch } : c)) })) },
      addCustomer(c) { const id = `C${seed.customers.length + 1 + take('customer')}`; setState((s) => ({ ...s, seq: { ...s.seq, customer: (s.seq.customer || 0) + 1 }, customers: [...s.customers, { ...c, id }] })); return id },
      updatePerson(id, patch, msg) { setState((s) => { const n = { ...s, crew: s.crew.map((p) => (p.id === id ? { ...p, ...patch } : p)) }; return msg ? log(n, msg) : n }) },
      log(text) { setState((s) => log(s, text)) },
      reset() { setState({ ...fresh(), seededOn: seed.TODAY }); notify('Demo data reset') },
    }
  }, [notify])

  const value = useMemo(() => {
    const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]))
    return { ...state, ...api, notify, toast,
      asset: byId(state.assets), person: byId(state.crew), customer: byId(state.customers), job: byId(state.jobs) }
  }, [state, api, notify, toast])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useStore = () => useContext(Ctx)

// Hash routing: #page or #page-id (ids use letters, digits, hyphens only).
export function useRoute() {
  const get = () => (location.hash || '#today').slice(1)
  const [route, setRoute] = useState(get)
  useEffect(() => { const f = () => { setRoute(get()); window.scrollTo(0, 0) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  const i = route.indexOf('-')
  return i < 0 ? { page: route, param: null } : { page: route.slice(0, i), param: route.slice(i + 1) }
}
export const go = (page, param) => { location.hash = param ? `${page}-${param}` : page }
