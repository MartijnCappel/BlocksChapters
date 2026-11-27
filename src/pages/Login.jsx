import { useState } from 'react'
import { supabase, LOGIN_DOMAIN, DEMO } from '../lib.js'
import { DemoAccounts } from '../demo/DemoBar.jsx'
import logo from '../assets/abn-amro-logo.png'
import Illustration from '../Illustration.jsx'

export default function Login() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError('')
    const email = `${username.trim().toLowerCase()}@${LOGIN_DOMAIN}`
    const { error: err } = await supabase.auth.signInWithPassword({ email, password })
    if (err) setError(err.status === 400 ? 'Username or password is incorrect.' : err.message)
    setBusy(false)
  }

  return (
    <div className="login">
      <div className="login-side">
        <img className="login-logo" src={logo} alt="ABN AMRO" />
        <Illustration />
        <p className="login-tag">Blocks deliver value. Chapters grow expertise. One place for the whole value domain.</p>
      </div>
      <form className="login-card" onSubmit={submit}>
        <h1>Blocks &amp; Chapters</h1>
        <p className="note">Log in with the username and password you received.</p>
        <label className="f"><span>Username</span>
          <input autoComplete="username" autoCapitalize="none" value={username} onChange={e => setUsername(e.target.value)} required autoFocus />
        </label>
        <label className="f"><span>Password</span>
          <input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required />
        </label>
        {error && <p className="err" role="alert">{error}</p>}
        <button className="btn big" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
        <p className="note">Forgot your password? Ask an owner of the app for a new temporary password.</p>
        {DEMO && <DemoAccounts pick={u => { setUsername(u); setPassword('demo'); setError('') }} />}
      </form>
    </div>
  )
}
