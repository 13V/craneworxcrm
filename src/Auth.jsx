import { useEffect, useState, useCallback } from 'react'
import logo from './assets/logo.webp'
import { supa, api } from './supa.js'
import { StoreProvider, Splash } from './store.jsx'

// Gate in front of the app: first-time setup, sign in, then load the signed-in person's profile.
export default function Auth({ children }) {
  const [session, setSession] = useState(undefined)
  const [me, setMe] = useState(undefined)
  const [needsSetup, setNeedsSetup] = useState(null)

  useEffect(() => {
    supa.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supa.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user?.id
  useEffect(() => {
    if (session === undefined) return
    if (!userId) { setMe(undefined); api('setup-status').then((r) => setNeedsSetup(!!r.needsSetup)); return }
    supa.from('profiles').select('*').eq('id', userId).maybeSingle().then(({ data }) => setMe(data && data.active ? data : null))
  }, [userId, session === undefined]) // eslint-disable-line react-hooks/exhaustive-deps

  const signOut = useCallback(() => { supa.auth.signOut() }, [])

  if (session === undefined) return <Splash>Loading Craneworx Yard…</Splash>
  if (!session) {
    if (needsSetup === null) return <Splash>Loading Craneworx Yard…</Splash>
    return needsSetup ? <Setup onDone={() => setNeedsSetup(false)} /> : <SignIn />
  }
  if (me === undefined) return <Splash>Loading Craneworx Yard…</Splash>
  if (me === null) return (
    <Frame title="This login isn’t active">
      <p className="auth-note">Ask the Craneworx office to switch your login back on.</p>
      <button className="btn" onClick={signOut}>Sign out</button>
    </Frame>
  )
  return <StoreProvider me={me} onSignOut={signOut}>{children}</StoreProvider>
}

function Frame({ title, children }) {
  return (
    <div className="auth">
      <div className="auth-card">
        <img src={logo} alt="Craneworx crane hire service" className="auth-logo" />
        <h1>{title}</h1>
        {children}
      </div>
    </div>
  )
}

function SignIn() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('')
    const { error } = await supa.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) setError(/invalid/i.test(error.message) ? 'That email and password don’t match.' : error.message)
  }
  return (
    <Frame title="Sign in to Craneworx Yard">
      <form onSubmit={submit} className="auth-form">
        <label className="field"><span className="lab">Email</span>
          <input className="input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="field"><span className="lab">Password</span>
          <input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {error && <p className="auth-err" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="auth-note">Forgotten your password? The office can set a new one in Settings → Logins.</p>
    </Frame>
  )
}

const setupErrors = { bad_code: 'That setup code isn’t right.', invalid: 'Check the name, email and password (8 characters or more).', already_set_up: 'Setup is already done. Sign in instead.' }

function Setup({ onDone }) {
  const [f, setF] = useState({ code: '', name: '', email: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('')
    const r = await api('setup', f)
    if (!r.ok) { setBusy(false); setError(setupErrors[r.error] || r.error); if (r.error === 'already_set_up') onDone(); return }
    const { error } = await supa.auth.signInWithPassword({ email: f.email.trim(), password: f.password })
    setBusy(false)
    if (error) onDone()
  }
  return (
    <Frame title="Set up Craneworx Yard">
      <p className="auth-note">Create the first office login. You can add everyone else from Settings once you’re in.</p>
      <form onSubmit={submit} className="auth-form">
        <label className="field"><span className="lab">Setup code</span>
          <input className="input" required autoComplete="off" value={f.code} onChange={set('code')} /></label>
        <label className="field"><span className="lab">Your name</span>
          <input className="input" required autoComplete="name" value={f.name} onChange={set('name')} /></label>
        <label className="field"><span className="lab">Email</span>
          <input className="input" type="email" required autoComplete="username" value={f.email} onChange={set('email')} /></label>
        <label className="field"><span className="lab">Password (8 characters or more)</span>
          <input className="input" type="password" required minLength={8} autoComplete="new-password" value={f.password} onChange={set('password')} /></label>
        {error && <p className="auth-err" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Setting up…' : 'Create login'}</button>
      </form>
    </Frame>
  )
}
