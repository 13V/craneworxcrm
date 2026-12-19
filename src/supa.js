import { createClient } from '@supabase/supabase-js'

// Public values: the database only answers to signed-in staff.
const URL = 'https://zgycuxfpiphybgoabrrl.supabase.co'
const KEY = 'sb_publishable_jsqynEG92Tb9FUXtlszjkw_k5sp5ioH'

export const supa = createClient(URL, KEY)

async function post(fn, body) {
  const { data } = await supa.auth.getSession()
  const token = data.session?.access_token
  try {
    const r = await fetch(`${URL}/functions/v1/${fn}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: `Bearer ${token || KEY}` },
      body: JSON.stringify(body),
    })
    return await r.json()
  } catch {
    return { ok: false, error: 'offline' }
  }
}

// Server actions: setup, users, sending email and SMS.
export const api = (action, body = {}) => post('api', { action, ...body })
// Xero connection, invoice push and payment sync.
export const xero = (action, body = {}) => post('xero', { action, ...body })
// The assistant: status check, and a question whose answer arrives a few words at a time.
export const assistant = (action) => post('assistant', { action })
export async function ask(messages, onText, signal) {
  const { data } = await supa.auth.getSession()
  const r = await fetch(`${URL}/functions/v1/assistant`, {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: `Bearer ${data.session?.access_token || KEY}` },
    body: JSON.stringify({ messages }),
  })
  if ((r.headers.get('Content-Type') || '').includes('json')) { const j = await r.json(); throw new Error(j.error || 'failed') }
  if (!r.ok || !r.body) throw new Error('failed')
  const reader = r.body.getReader(), dec = new TextDecoder()
  for (;;) { const { done, value } = await reader.read(); if (done) break; onText(dec.decode(value, { stream: true })) }
}
// Automations: preview what would send, or run them now.
export const automations = (action) => post('automations', { action })
