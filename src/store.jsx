import { createContext, useContext, useEffect, useMemo, useState, useCallback, useRef } from 'react'
import { supa, api as server, xero as xeroCall, assistant, quoteLinks } from './supa.js'
import { TODAY, day, pad, applySettings } from './data.js'
import { hasUnsaved, holdMove } from './unsaved.js'

const TABLES = ['jobs', 'quotes', 'enquiries', 'invoices', 'assets', 'crew', 'customers']
const num = (id) => Number(String(id).replace(/\D/g, '')) || 0
const byNum = (a, b) => num(a.id) - num(b.id)
const stamp = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
const actRow = (r) => ({ id: r.id, at: stamp(new Date(r.at)), text: r.text, by: r.actor_name || '' })
// JSON drops undefined, so send null to really clear a field.
const clean = (patch) => Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v === undefined ? null : v]))

const empty = { jobs: [], quotes: [], enquiries: [], invoices: [], assets: [], crew: [], customers: [], activity: [],
  settings: {}, seq: { job: 0, quote: 0, invoice: 0 }, links: null, xero: null, ai: null, cards: null }

const Ctx = createContext(null)

export function StoreProvider({ me, onSignOut, children }) {
  const [state, setState] = useState(empty)
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState(null)
  const [toast, setToast] = useState(null)
  const office = me.role === 'office'
  const ref = useRef(state)
  ref.current = state

  const notify = useCallback((text, tone = 'ok') => {
    setToast({ text, tone, id: Date.now() })
    setTimeout(() => setToast((t) => (t && Date.now() - t.id > 3200 ? null : t)), 3500)
  }, [])

  const loadSeq = useCallback(async () => {
    if (!office) return
    const { data } = await supa.from('counters').select('key, value')
    if (data) { const c = Object.fromEntries(data.map((r) => [r.key, r.value])); setState((s) => ({ ...s, seq: { job: c.jobs, quote: c.quotes, invoice: c.invoices } })) }
  }, [office])

  const loadLinks = useCallback(async () => {
    if (!office) return
    const [links, xs, ai, cards] = await Promise.all([server('status'), xeroCall('status'), assistant('status'), quoteLinks('status')])
    setState((s) => ({ ...s, links: links.ok ? links : s.links, xero: xs.ok ? xs : s.xero, ai: ai.ok ? ai.connected : s.ai, cards: cards.ok ? { on: !!cards.cards, test: !!cards.test } : s.cards }))
  }, [office])

  const loadAll = useCallback(async () => {
    const reads = await Promise.all([
      ...TABLES.map((t) => supa.from(t).select('id, doc')),
      supa.from('settings').select('key, value'),
      office ? supa.from('activity').select('*').order('at', { ascending: false }).limit(60) : Promise.resolve({ data: [] }),
    ])
    const bad = reads.find((r) => r.error)
    if (bad) { setLoadError(bad.error.message); return }
    const next = {}
    TABLES.forEach((t, i) => { next[t] = reads[i].data.map((r) => r.doc).sort(byNum) })
    const settings = Object.fromEntries(reads[TABLES.length].data.map((r) => [r.key, r.value]))
    applySettings(settings)
    setState((s) => ({ ...s, ...next, settings, activity: reads[TABLES.length + 1].data.map(actRow) }))
    setLoadError(null); setLoaded(true)
  }, [office])

  useEffect(() => {
    loadAll(); loadSeq(); loadLinks()
    // Live updates: anything another person changes shows up here without a refresh.
    const ch = supa.channel('yard')
    TABLES.forEach((t) => ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, (p) => {
      setState((s) => {
        if (p.eventType === 'DELETE') return { ...s, [t]: s[t].filter((x) => x.id !== p.old.id) }
        const doc = p.new.doc
        if (t === 'quotes' && doc.acceptedVia === 'link' && s.quotes.some((x) => x.id === doc.id && x.status === 'sent')) setTimeout(() => notify(`${doc.acceptedBy} accepted ${doc.id}. It’s booked as ${doc.jobId}`))
        return { ...s, [t]: s[t].some((x) => x.id === doc.id) ? s[t].map((x) => (x.id === doc.id ? doc : x)) : [...s[t], doc].sort(byNum) }
      })
    }))
    ch.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity' }, (p) => {
      setState((s) => (s.activity.some((a) => a.id === p.new.id) ? s : { ...s, activity: [actRow(p.new), ...s.activity.filter((a) => a.id || a.text !== p.new.text)].slice(0, 60) }))
    })
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, (p) => {
      if (!p.new?.key) return
      setState((s) => { const settings = { ...s.settings, [p.new.key]: p.new.value }; applySettings(settings); return { ...s, settings } })
    })
    ch.subscribe()
    // Coming back to the tab: catch up on anything missed, and roll over to a new day.
    const wake = () => { if (document.visibilityState !== 'visible') return; if (day(0) !== TODAY && !hasUnsaved()) location.reload(); else { loadAll(); loadSeq() } }
    document.addEventListener('visibilitychange', wake)
    return () => { supa.removeChannel(ch); document.removeEventListener('visibilitychange', wake) }
  }, [loadAll, loadSeq, loadLinks, notify])

  const api = useMemo(() => {
    const local = (t, id, patch) => setState((s) => ({ ...s, [t]: s[t].map((x) => (x.id === id ? { ...x, ...patch } : x)) }))
    const saveFailed = (error) => { console.error(error); notify('That change could not be saved. Check your connection and try again.', 'err'); loadAll() }
    const log = (text) => {
      if (!text) return
      setState((s) => ({ ...s, activity: [{ at: stamp(new Date()), text, by: me.name }, ...s.activity].slice(0, 60) }))
      supa.from('activity').insert({ text, actor_name: me.name }).then(({ error }) => error && console.error(error))
    }
    // Change a few fields on one record. Shows straight away, then saves.
    const patch = (t, id, change, msg) => {
      local(t, id, change)
      supa.rpc('patch_doc', { tbl: t, rec_id: id, patch: clean(change) }).then(({ error }) => error && saveFailed(error))
      log(msg)
    }
    // Create a record; the database hands out the next number.
    const create = async (t, doc, msg) => {
      const { data: id, error } = await supa.rpc('create_doc', { tbl: t, body: clean(doc) })
      if (error) { saveFailed(error); return null }
      setState((s) => (s[t].some((x) => x.id === id) ? s : { ...s, [t]: [...s[t], { ...doc, id }].sort(byNum) }))
      loadSeq()
      log(typeof msg === 'function' ? msg(id) : msg)
      return id
    }
    const remove = async (t, id, msg) => {
      const { error } = await supa.from(t).delete().eq('id', id)
      if (error) { saveFailed(error); return false }
      setState((s) => ({ ...s, [t]: s[t].filter((x) => x.id !== id) }))
      log(msg)
      return true
    }
    return {
      updateJob: (id, change, msg) => patch('jobs', id, change, msg),
      addJob: (job, msg) => create('jobs', job, msg || ((id) => `Job ${id} booked`)),
      updateQuote: (id, change, msg) => patch('quotes', id, change, msg),
      // Marks a quote as sent and makes the customer's link. Resolves to the link, or null if it failed.
      async sendQuoteLink(id, { sent, view, job, expires, deposit, email }, msg) {
        const { data: linkUrl, error } = await supa.rpc('send_quote_link', { rec_id: id, sent: clean(sent), view: clean(view), job: clean(job), expires, site: location.origin, deposit_cents: Math.round(deposit * 100), email: email || '' })
        if (error) { console.error(error); notify('The quote is saved but wasn’t sent: its link couldn’t be made. Try again.', 'err'); loadAll(); return null }
        local('quotes', id, { ...clean(sent), status: 'sent', sentSnap: clean(sent), linkUrl, linkExpires: expires, linkViewedAt: null, lostReason: null, deposit, signedAt: null, signedBy: null, depositHold: null })
        log(msg)
        return linkUrl
      },
      async signedCopy(id) {
        const { data, error } = await supa.rpc('quote_signed_copy', { rec_id: id })
        if (error) console.error(error)
        return data
      },
      addQuote: (q) => create('quotes', q, (id) => `Quote ${id} drafted`),
      updateEnquiry: (id, change) => patch('enquiries', id, change),
      async addInvoice(inv, msg) {
        const id = await create('invoices', inv, msg || ((n) => `Invoice ${n} created`))
        if (id) inv.jobIds.forEach((j) => patch('jobs', j, { status: 'invoiced', invoiceId: id }))
        return id
      },
      updateInvoice(id, change, msg) {
        patch('invoices', id, change, msg)
        if (change.status === 'paid') ref.current.jobs.filter((j) => j.invoiceId === id).forEach((j) => patch('jobs', j.id, { status: 'paid' }))
      },
      updateAsset(id, change, msg) {
        if (office) return patch('assets', id, change, msg)
        // Operators can only report defects against a crane.
        local('assets', id, change)
        if (change.defects) supa.rpc('report_defects', { asset_id: id, defects: change.defects }).then(({ error }) => error && saveFailed(error))
        log(msg)
      },
      addAsset: (a, msg) => create('assets', a, msg),
      removeAsset: (id, msg) => remove('assets', id, msg),
      updateCustomer: (id, change) => patch('customers', id, change),
      addCustomer: (c) => create('customers', c),
      updatePerson: (id, change, msg) => patch('crew', id, change, msg),
      addPerson: (p, msg) => create('crew', p, msg),
      removePerson: (id, msg) => remove('crew', id, msg),
      async saveSetting(key, value, msg) {
        setState((s) => { const settings = { ...s.settings, [key]: value }; applySettings(settings); return { ...s, settings } })
        const { error } = await supa.from('settings').upsert({ key, value, updated_at: new Date().toISOString() })
        if (error) saveFailed(error); else log(msg)
      },
      async setNextNumber(key, value) {
        const { error } = await supa.from('counters').update({ value }).eq('key', key)
        if (error) saveFailed(error); else loadSeq()
      },
      log,
      // Send a real text or email. Resolves to { ok } or { ok: false, error }.
      sendSms: (to, text, refId) => server('send', { kind: 'sms', to, text, ref: refId }),
      sendEmail: (to, subject, { html, text }, refId) => server('send', { kind: 'email', to, subject, html, text, ref: refId }),
      server, xeroCall, reloadLinks: loadLinks, reload: loadAll,
    }
  }, [notify, loadAll, loadSeq, loadLinks, office, me.name])

  const value = useMemo(() => {
    const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]))
    return { ...state, ...api, notify, toast, me, office, signOut: () => { if (!hasUnsaved() || window.confirm('Sign out? What you’ve filled in and not saved will be lost.')) onSignOut() },
      asset: byId(state.assets), person: byId(state.crew), customer: byId(state.customers), job: byId(state.jobs) }
  }, [state, api, notify, toast, me, office, onSignOut])

  if (loadError) return <Splash>Couldn’t load Craneworx Yard: {loadError}. <button className="btn sm" onClick={loadAll}>Try again</button></Splash>
  if (!loaded) return <Splash>Loading Craneworx Yard…</Splash>
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function Splash({ children }) {
  return <div className="splash"><p>{children}</p></div>
}

export const useStore = () => useContext(Ctx)

// What to tell the user after a send attempt. kind = 'Text' or 'Email'.
export function sendResult(r, kind, who) {
  if (r.ok) return `${kind} sent to ${who}`
  if (r.error === 'not_configured') return `${kind} not sent: ${kind === 'Text' ? 'SMS' : 'email'} isn’t connected yet (Settings → Connections)`
  if (r.error === 'bad_number') return `${kind} not sent: ${who} has no valid mobile number`
  if (r.error === 'bad_address') return `${kind} not sent: ${who} has no email address`
  if (r.error === 'offline') return `${kind} not sent: no connection`
  return `${kind} not sent: ${r.error}`
}

// Hash routing: #page or #page-id (ids use letters, digits, hyphens only).
export function useRoute() {
  const get = () => (location.hash || '#today').slice(1)
  const [route, setRoute] = useState(get)
  const shown = useRef(route)
  useEffect(() => {
    const show = (r) => { shown.current = r; setRoute(r); window.scrollTo(0, 0) }
    const f = () => {
      const next = get()
      if (next === shown.current) return
      // A half-filled form gets to ask first. Staying puts the address back to the page still on screen.
      const held = holdMove({ leave: () => show(get()), stay: () => history.replaceState(null, '', `#${shown.current}`) })
      if (!held) show(next)
    }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  const i = route.indexOf('-')
  return i < 0 ? { page: route, param: null } : { page: route.slice(0, i), param: route.slice(i + 1) }
}
export const go = (page, param) => { location.hash = param ? `${page}-${param}` : page }
