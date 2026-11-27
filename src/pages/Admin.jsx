import { useState } from 'react'
import { supabase, APP_ROLES, byRelevance } from '../lib.js'
import { useApp, OrgTag, Pill, MineTag } from '../ui.jsx'
import { AddPersonDialog, InviteDialog, adminCall } from './Invite.jsx'

export default function Admin() {
  const d = useApp()
  const [adding, setAdding] = useState(false)
  const [invite, setInvite] = useState(null)
  const [busy, setBusy] = useState('')
  const [q, setQ] = useState('')
  const list = d.people.filter(p => p.active && (!q || p.name.toLowerCase().includes(q.toLowerCase()))).sort(byRelevance(d.rel, 'person'))

  async function reset(p) {
    setBusy(p.id)
    try { const res = await adminCall('reset_password', { person_id: p.id }); setInvite({ name: p.name, email: d.details[p.id]?.email, ...res, reset: true }) } catch (e) { d.say(e.message) }
    setBusy('')
  }
  const toggleRole = (p, r, on) => d.run(supabase.from('people').update({ app_roles: on ? [...p.app_roles, r] : p.app_roles.filter(x => x !== r) }).eq('id', p.id).select('id'), null, { expectRows: true })

  return (
    <section className="band">
      <h1>Users &amp; roles</h1>
      <p className="note">Add people, create logins with a temporary password and give roles. Only owners see this page.</p>
      <div className="cols">
        <div className="panel">
          <h3>What roles can do</h3>
          <dl className="roles-legend">{APP_ROLES.map(([r, l, desc]) => <div key={r}><dt>{l}</dt><dd>{desc}</dd></div>)}</dl>
          <p className="note">Without a role, people see blocks, chapters and the people list, and edit their own personal details. Product owners also manage the people in their block, and chapter leads the people in their chapter.</p>
        </div>
        <div className="panel">
          <h3>Logins</h3>
          <dl className="kv">
            <dt>With a login</dt><dd>{d.people.filter(p => p.user_id).length}</dd>
            <dt>On a temporary password</dt><dd>{d.people.filter(p => p.user_id && p.must_change_password).length}</dd>
            <dt>Without a login</dt><dd>{d.people.filter(p => p.active && !p.user_id).length}</dd>
          </dl>
        </div>
      </div>
      <div className="bar mt">
        <input className="grow" type="search" placeholder="Search people" aria-label="Search people" value={q} onChange={e => setQ(e.target.value)} />
        <button className="btn" onClick={() => setAdding(true)}>Add person</button>
      </div>
      <div className="scroll"><table className="stack">
        <thead><tr><th>Name</th><th>Organisation</th><th>Login</th>{APP_ROLES.map(r => <th key={r[0]} className="center">{r[1]}</th>)}<th /></tr></thead>
        <tbody>{list.map(p => (
          <tr key={p.id} className={d.rel.person(p.id) ? 'mine' : ''}>
            <td data-l="Name"><a href={'#/people/' + p.id}><b>{p.name}</b></a> <MineTag reason={d.rel.person(p.id)} /></td>
            <td data-l="Organisation"><OrgTag org={p.org} /></td>
            <td data-l="Login">{p.user_id ? <>{p.username}{p.must_change_password && <> <Pill tone="">temporary</Pill></>}</> : <a href={'#/people/' + p.id}>Create login</a>}</td>
            {APP_ROLES.map(([r, l]) => (
              <td key={r} data-l={l} className="center">
                <input type="checkbox" aria-label={`${l} for ${p.name}`} checked={p.app_roles.includes(r)} disabled={p.id === d.me.id && r === 'owner'} onChange={e => toggleRole(p, r, e.target.checked)} />
              </td>
            ))}
            <td className="num">{p.user_id && <button className="btn ghost sm" disabled={busy === p.id} onClick={() => reset(p)}>New password</button>}</td>
          </tr>
        ))}</tbody>
      </table></div>
      {adding && <AddPersonDialog onClose={() => setAdding(false)} />}
      {invite && <InviteDialog {...invite} onClose={() => setInvite(null)} />}
    </section>
  )
}
