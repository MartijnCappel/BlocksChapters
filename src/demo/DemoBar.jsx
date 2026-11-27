import { useState } from 'react'
import { supabase } from '../lib.js'
import { useApp } from '../ui.jsx'
import { DEMO_ACCOUNTS } from './seed.js'
import { resetDemo } from './mock.js'

export function DemoAccounts({ pick }) {
  return (
    <div className="demo-accounts">
      <p><b>Demo:</b> pick an account to try each role. Password for all: <code>demo</code></p>
      {DEMO_ACCOUNTS.map(([u, desc]) => (
        <button key={u} type="button" className="demo-acc" onClick={() => pick(u)}><b>{u}</b><span>{desc}</span></button>
      ))}
      <button type="button" className="btn ghost sm" onClick={() => { resetDemo(); location.hash = '' }}>Reset demo data</button>
    </div>
  )
}

export function DemoBar() {
  const { me } = useApp()
  const [confirm, setConfirm] = useState(false)
  return (
    <div className="demo-bar">
      <span><b>Demo</b> · made-up data, saved only in this browser · logged in as <b>{me.username}</b></span>
      <span className="grow" />
      <button className="btn ghost sm" onClick={() => supabase.auth.signOut()}>Switch account</button>
      <button className="btn ghost sm" onClick={() => { if (!confirm) return setConfirm(true); resetDemo(); location.hash = '' }}>{confirm ? 'Click again to reset' : 'Reset demo data'}</button>
    </div>
  )
}
