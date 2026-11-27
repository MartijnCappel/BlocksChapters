import { useState } from 'react'
import { supabase } from '../lib.js'
import { useApp } from '../ui.jsx'
import logo from '../assets/abn-amro-logo.png'

export default function ChangePassword({ first }) {
  const { me, reload, say } = useApp()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault(); setError('')
    if (pw.length < 10) return setError('Use at least 10 characters.')
    if (pw !== pw2) return setError('The two passwords are not the same.')
    setBusy(true)
    const { error: err } = await supabase.auth.updateUser({ password: pw })
    if (err) { setError(err.message); setBusy(false); return }
    if (me.must_change_password) await supabase.from('people').update({ must_change_password: false }).eq('id', me.id)
    setBusy(false); setPw(''); setPw2('')
    await reload()
    say('Your password has been changed.')
    if (!first) location.hash = '#/blocks'
  }

  return (
    <div className={first ? 'splash' : 'band'}>
      <form className="panel login-card" onSubmit={submit}>
        {first && <img className="splash-logo" src={logo} alt="ABN AMRO" />}
        <h1>{first ? `Welcome, ${me.name.split(' ')[0]}` : 'Change password'}</h1>
        {first && <p>You logged in with a temporary password. Choose your own password to continue.</p>}
        <label className="f"><span>New password</span>
          <input type="password" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} required minLength={10} autoFocus />
        </label>
        <label className="f"><span>Repeat new password</span>
          <input type="password" autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)} required />
        </label>
        <p className="note">At least 10 characters.</p>
        {error && <p className="err" role="alert">{error}</p>}
        <button className="btn big" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
        {first && <button type="button" className="btn ghost" onClick={() => supabase.auth.signOut()}>Log out</button>}
      </form>
    </div>
  )
}
