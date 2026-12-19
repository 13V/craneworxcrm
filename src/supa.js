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
