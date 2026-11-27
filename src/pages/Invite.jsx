import { useEffect, useRef, useState } from 'react'
import { supabase, ORGS, FUNCS, APP_URL, today } from '../lib.js'
import { useApp, Dialog, copyText } from '../ui.jsx'

// Calls the owner-only admin-users edge function
export async function adminCall(action, payload) {
  const { data, error } = await supabase.functions.invoke('admin-users', { body: { action, ...payload } })
  if (error) {
    let msg = error.message
    try { msg = (await error.context.json()).error || msg } catch { /* keep generic message */ }
    throw new Error(msg)
  }
  return data
}

export const suggestUsername = name => {
  const parts = name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z\s-]/g, '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return ''
  return (parts.length > 1 ? parts[0] + '.' + parts.slice(1).join('').replace(/-/g, '') : parts[0]).slice(0, 32)
}

export function inviteText({ name, username, password, sender, reset }) {
  const first = name.split(' ')[0]
  return reset
    ? `Hi ${first},

Your password for Blocks & Chapters has been reset.

Open: ${APP_URL()}
Username: ${username}
Temporary password: ${password}

You'll be asked to choose your own password when you log in.

Kind regards,
${sender}`
    : `Hi ${first},

You now have access to Blocks & Chapters, where we keep track of our blocks, chapters and team.

Open: ${APP_URL()}
Username: ${username}
Temporary password: ${password}

You'll be asked to choose your own password the first time you log in.

Kind regards,
${sender}`
}

// Shows the invite message and puts it on the clipboard
export function InviteDialog({ name, email, username, password, reset, onClose }) {
  const { me } = useApp()
  const text = inviteText({ name, username, password, sender: me.name, reset })
  const ref = useRef(null)
  const [copied, setCopied] = useState(null)
  useEffect(() => { copyText(text, ref.current).then(setCopied) }, [text])
  const subject = reset ? 'Your new Blocks & Chapters password' : 'Your access to Blocks & Chapters'
  const mailto = `mailto:${encodeURIComponent(email || '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`
  return (
    <Dialog title={reset ? 'New temporary password' : 'Login created'} onClose={onClose}>
      <p>{copied ? <b>The message below is on your clipboard.</b> : 'Copy the message below and email it.'} Paste it into an email to {name}{email ? ` (${email})` : ''}.</p>
      <textarea ref={ref} className="invite" readOnly value={text} rows={12} onFocus={e => e.target.select()} />
      <div className="bar">
        <button className="btn" onClick={async () => { setCopied(await copyText(text, ref.current)) }}>{copied ? 'Copied ✓' : 'Copy message'}</button>
        <a className="btn ghost" href={mailto}>Open in email</a>
        <span className="grow" />
        <button className="btn ghost" onClick={onClose}>Done</button>
      </div>
      <p className="note">The temporary password is shown only now. If it gets lost, reset the password to create a new one.</p>
    </Dialog>
  )
}

export function AddPersonDialog({ onClose }) {
  const d = useApp()
  const owner = d.perms.owner
  const [f, setF] = useState({ name: '', title: '', org: 'ABN AMRO', func: 'Engineer', email: '', join_date: today(), username: '', login: owner })
  const [userTouched, setUserTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [invite, setInvite] = useState(null)
  const set = (k, v) => setF(x => ({ ...x, [k]: v, ...(k === 'name' && !userTouched ? { username: suggestUsername(v) } : {}) }))

  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('')
    const { data: rows, error: e1 } = await supabase.from('people').insert({ name: f.name.trim(), title: f.title.trim() || null, org: f.org, func: f.func }).select('id')
    if (e1) { setError(e1.message); setBusy(false); return }
    const pid = rows[0].id
    const { error: e2 } = await supabase.from('person_details').insert({ person_id: pid, email: f.email || null, join_date: f.join_date || null })
    if (e2) setError('Person added, but details could not be saved: ' + e2.message)
    if (owner && f.login) {
      try {
        const res = await adminCall('create_login', { person_id: pid, username: f.username })
        await d.reload()
        setInvite({ name: f.name.trim(), email: f.email, ...res })
      } catch (err) {
        await d.reload()
        setError(`Person added, but the login could not be created: ${err.message}. You can try again from Users & roles.`)
      }
    } else {
      await d.reload(); d.say(`${f.name} added.`); onClose()
    }
    setBusy(false)
  }

  if (invite) return <InviteDialog {...invite} onClose={onClose} />
  return (
    <Dialog title="Add a person" onClose={onClose}>
      <form className="form2" onSubmit={submit}>
        <label className="f wide"><span>Full name</span><input value={f.name} onChange={e => set('name', e.target.value)} required autoFocus /></label>
        <label className="f wide"><span>Title (optional — people can fill this in themselves)</span><input value={f.title} onChange={e => set('title', e.target.value)} placeholder="e.g. Senior Java Engineer" /></label>
        <label className="f"><span>Colleague of</span><select value={f.org} onChange={e => set('org', e.target.value)}>{ORGS.map(o => <option key={o}>{o}</option>)}</select></label>
        <label className="f"><span>Function</span><select value={f.func} onChange={e => set('func', e.target.value)}>{FUNCS.map(o => <option key={o}>{o}</option>)}</select></label>
        <label className="f"><span>Email (for the invite)</span><input type="email" value={f.email} onChange={e => set('email', e.target.value)} /></label>
        <label className="f"><span>Joined the account</span><input type="date" value={f.join_date} onChange={e => set('join_date', e.target.value)} /></label>
        {owner && <>
          <label className="f check wide"><input type="checkbox" checked={f.login} onChange={e => set('login', e.target.checked)} /> <span>Create a login with a temporary password</span></label>
          {f.login && <label className="f"><span>Username</span>
            <input value={f.username} pattern="[a-z0-9._\-]{3,32}" title="3–32 lowercase letters, digits, dot, dash or underscore" required
              onChange={e => { setUserTouched(true); set('username', e.target.value.toLowerCase()) }} /></label>}
        </>}
        {error && <p className="err wide" role="alert">{error}</p>}
        <div className="bar wide"><button className="btn" disabled={busy}>{busy ? 'Saving…' : f.login && owner ? 'Add and create login' : 'Add person'}</button><button type="button" className="btn ghost" onClick={onClose}>Cancel</button></div>
      </form>
    </Dialog>
  )
}
