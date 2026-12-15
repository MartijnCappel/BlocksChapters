import { useCallback, useEffect, useState } from 'react'
import { supabase, ORGS, FUNCS, MOOD, PERF, APP_ROLES, BLOCK_ROLES, fmt, tenure, today } from '../lib.js'
import { useApp, OrgTag, Pill, Field, Scale, Empty, MineTag, link, BlockLink } from '../ui.jsx'
import { adminCall, InviteDialog, suggestUsername } from './Invite.jsx'
import { ScoreLogger, ScoreGraph, HistoryDialog } from './ScoreLog.jsx'
import { ItemDialog, Due } from './ITPlan.jsx'

const FEEDBACK = ['Concern', 'Needs work', 'Solid', 'Strong', 'Excellent']

// Data only some people may read; row-level security returns nothing to others
function usePrivate(pid, enabled, self) {
  const [s, setS] = useState({ history: [], moods: [], perfs: [], assessment: null, appraisals: [], ratings: [], received: [], external: [], onsite: [], onsiteLog: [] })
  const load = useCallback(async () => {
    if (!enabled) return
    const [h, m, pl, a, ap, r, rc, x, os, ol] = await Promise.all([
      supabase.from('person_history').select('*').eq('person_id', pid).order('to_date', { ascending: false, nullsFirst: true }),
      supabase.from('mood_log').select('*').eq('person_id', pid).order('logged_on').order('created_at'),
      supabase.from('performance_log').select('*').eq('person_id', pid).order('logged_on').order('created_at'),
      supabase.from('person_assessment').select('*').eq('person_id', pid).maybeSingle(),
      supabase.from('appraisals').select('*').eq('person_id', pid).order('appraisal_date', { ascending: false }),
      supabase.from('peer_ratings').select('*').eq('person_id', pid).order('created_at', { ascending: false }),
      // feedback about yourself: score, comment and date only, never who gave it
      self ? supabase.rpc('my_feedback') : Promise.resolve({ data: [] }),
      supabase.from('external_feedback').select('*').eq('person_id', pid).order('received_on', { ascending: false }),
      supabase.from('onsite_visits').select('*').eq('person_id', pid).order('start_date', { ascending: false }),
      supabase.from('onsite_log').select('*').eq('person_id', pid).order('created_at', { ascending: false }),
    ])
    setS({ history: h.data || [], moods: m.data || [], perfs: pl.data || [], assessment: a.data, appraisals: ap.data || [], ratings: r.data || [], received: rc.data || [], external: x.data || [], onsite: os.data || [], onsiteLog: ol.data || [] })
  }, [pid, enabled, self])
  useEffect(() => { load() }, [load])
  return [s, load]
}

export default function PersonPage({ id, mine }) {
  const d = useApp()
  const p = d.people.find(x => x.id === id)
  const P = d.perms
  const see = !!p && P.seePerson(p.id)
  const manage = !!p && P.managePerson(p.id)
  const self = p?.id === d.me.id
  const [priv, reloadPriv] = usePrivate(id, !!p, self)
  const [invite, setInvite] = useState(null)
  const [confirm, setConfirm] = useState('')
  if (!p) return <section className="band"><Empty title="Person not found"><a href="#/people">Back to people</a></Empty></section>

  const det = d.details[p.id] || {}
  const bname = bid => d.blocks.find(b => b.id === bid)?.name || 'Removed block'
  const cname = cid => d.chapters.find(c => c.id === cid)?.name || 'Removed chapter'
  const myBlocks = d.bm.filter(m => m.person_id === p.id)
  const myChapters = d.cm.filter(m => m.person_id === p.id)
  const nameOf = pid => d.people.find(x => x.id === pid)?.name || 'Someone'

  const savePerson = patch => d.run(supabase.from('people').update(patch).eq('id', p.id).select('id'), null, { expectRows: true })
  const saveDetails = patch => d.run(supabase.from('person_details').upsert({ person_id: p.id, ...patch }, { onConflict: 'person_id' }).select('person_id'), null, { expectRows: true })
  const priv_ = async (call, msg) => { const ok = await d.run(call, msg, { reloadAfter: false }); if (ok) await reloadPriv(); return ok }

  // Saving a score adds a log entry; the database keeps the current value in step
  const logScore = async (table, k, v, note, msg) => {
    const ok = await d.run(supabase.from(table).insert({ person_id: p.id, [k]: v, note }), msg)
    if (ok) await reloadPriv()
    return ok
  }
  const removeEntry = async (table, e) => { if (await d.run(supabase.from(table).delete().eq('id', e.id), 'Entry removed.')) reloadPriv() }
  const canDel = author => author === d.me.id || P.owner
  const asEntries = (rows, k) => rows.map(r => ({ id: r.id, date: r.logged_on, score: r[k], note: r.note, by: nameOf(r.author_id), canDelete: canDel(r.author_id) }))
  const moodEntries = asEntries(priv.moods, 'mood')
  const perfEntries = asEntries(priv.perfs, 'performance')
  const fbEntries = [...priv.ratings].sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map(r => ({ id: r.id, date: r.created_at.slice(0, 10), score: r.score, note: r.comment, by: nameOf(r.rater_id), canDelete: canDel(r.rater_id) }))
  const [open, setOpen] = useState(null)

  async function markLeft() {
    if (confirm !== 'left') return setConfirm('left')
    setConfirm('')
    if (await d.run(supabase.rpc('mark_left', { pid: p.id }), `${p.name} marked as left; memberships moved to history.`)) reloadPriv()
  }
  async function login(action) {
    if (action === 'remove_login' && confirm !== 'remove') return setConfirm('remove')
    setConfirm('')
    try {
      const res = await adminCall(action, { person_id: p.id, username: action === 'create_login' ? (p.username || '') : undefined })
      await d.reload()
      if (res?.password) setInvite({ name: p.name, email: det.email, ...res, reset: action === 'reset_password' })
      else d.say('Login removed.')
    } catch (e) { d.say(e.message) }
  }
  async function deletePerson() {
    if (confirm !== 'delete') return setConfirm('delete')
    if (await d.run(supabase.from('people').delete().eq('id', p.id), `${p.name} deleted.`)) location.hash = '#/people'
  }

  const myRatings = priv.ratings.filter(r => r.rater_id === d.me.id)
  const editBasics = self || P.managePeople

  return (
    <section className="band page">
      {!mine && <a className="back" href="#/people">← All people</a>}
      {!self && <MineTag reason={d.rel.person(p.id)} />}
      <h1>{p.name}{self && !mine && <span className="note"> (you)</span>}</h1>
      {p.title && <p className="jobtitle">{p.title}</p>}
      <p className="chips"><OrgTag org={p.org} /> <span>{p.func}</span>{see && det.join_date && <span className="note">· at the account {tenure(det.join_date)}</span>}{!p.active && <Pill tone="no">Left</Pill>}
        {p.app_roles.map(r => <span key={r} className="lab">{APP_ROLES.find(x => x[0] === r)?.[1] || r}</span>)}</p>

      <section className="sec"><h3>Basics</h3>
        <div className="form2">
          <Field label="Name" value={p.name} disabled={!editBasics} onSave={v => v && savePerson({ name: v })} />
          <Field label="Title" value={p.title} disabled={!editBasics} placeholder={self ? 'Your job title, e.g. Senior Java Engineer' : 'Job title'} onSave={v => savePerson({ title: v })} />
          <Field label="Colleague of" value={p.org} options={ORGS} disabled={!P.managePeople} onSave={v => v && savePerson({ org: v })} />
          <Field label="Function" value={p.func} options={FUNCS} disabled={!P.managePeople} onSave={v => v && savePerson({ func: v })} />
          <LocationField value={p.location} disabled={!editBasics && !P.manageOnsite(p.id)} onSave={v => savePerson({ location: v })} />
        </div>
      </section>

      <WorkItems p={p} />

      <section className="sec"><h3>Blocks &amp; chapters now</h3>
        {myBlocks.map(m => (
          <div className="mem" key={m.block_id + m.role}>
            <BlockLink id={m.block_id} className="nm">{bname(m.block_id)}</BlockLink><Pill tone="">{m.role}</Pill><span className="note nowrap">since {fmt(m.since)}</span>
            {P.editBlockTeam(m.block_id) && <button className="x" aria-label="Leave block" onClick={() => d.run(supabase.from('block_members').delete().match({ block_id: m.block_id, person_id: p.id, role: m.role }), 'Moved to history.').then(reloadPriv)}>×</button>}
          </div>
        ))}
        {myChapters.map(m => (
          <div className="mem" key={m.chapter_id}>
            <a className="nm" href={link('chapters/' + m.chapter_id)}>{cname(m.chapter_id)}</a><Pill tone="">Chapter member</Pill><span className="note nowrap">since {fmt(m.since)}</span>
            {P.editChapter(m.chapter_id) && <button className="x" aria-label="Leave chapter" onClick={() => d.run(supabase.from('chapter_members').delete().match({ chapter_id: m.chapter_id, person_id: p.id }), 'Moved to history.').then(reloadPriv)}>×</button>}
          </div>
        ))}
        {d.chapters.filter(c => c.lead_id === p.id).map(c => (
          <div className="mem" key={'l' + c.id}><a className="nm" href={link('chapters/' + c.id)}>{c.name}</a><Pill tone="">Chapter lead</Pill><span className="note nowrap">since {fmt(c.lead_since)}</span></div>
        ))}
        {!myBlocks.length && !myChapters.length && !d.chapters.some(c => c.lead_id === p.id) && <p className="empty">Not in a block or chapter.</p>}
        {p.active && <JoinForms p={p} />}
      </section>

      {see ? <>
        <section className="sec"><h3>Personal</h3>
          <p className="note">Visible to {self ? 'you, ' : ''}the product owner of their block, their chapter lead{p.org === 'TCS' ? ', TCS managers' : ''} and owners.</p>
          <div className="form2">
            <Field label="Email" type="email" value={det.email} onSave={v => saveDetails({ email: v })} />
            <Field label="Birthday" type="date" value={det.birthday} onSave={v => saveDetails({ birthday: v })} />
            <Field label="Joined the account" type="date" value={det.join_date} onSave={v => saveDetails({ join_date: v })} />
            <Field label="End date (leaving)" type="date" value={det.end_date} disabled={self && !P.owner} onSave={v => saveDetails({ end_date: v })} />
          </div>
        </section>
        <section className="sec"><h3>Mood</h3>
          <ScoreGraph entries={moodEntries} labels={MOOD} title="Mood" onOpen={() => setOpen('mood')} />
          <ScoreLogger labels={MOOD} current={det.mood} noun="mood" onSave={(v, note) => logScore('mood_log', 'mood', v, note, 'Mood saved to the log.')} />
        </section>
        <section className="sec"><h3>Aspirations</h3>
          <div className="form2"><Field label="What would they like to do or grow into?" type="area" value={det.aspirations} onSave={v => saveDetails({ aspirations: v })} /></div>
        </section>
        {p.org === 'TCS' && <Onsite p={p} visits={priv.onsite} log={priv.onsiteLog} priv={priv_} />}
        <History p={p} items={priv.history} reload={reloadPriv} />
      </> : (
        <section className="sec"><h3>Personal</h3><p className="note">Personal details are only visible to {p.name.split(' ')[0]}, their product owner, chapter lead{p.org === 'TCS' ? ', TCS managers' : ''} and owners.</p></section>
      )}

      {manage && <>
        <section className="sec"><h3>Performance</h3><p className="note">Not visible to {self ? 'the person themself' : p.name.split(' ')[0]}.</p>
          <ScoreGraph entries={perfEntries} labels={PERF} title="Performance" onOpen={() => setOpen('perf')} />
          <ScoreLogger labels={PERF} current={priv.assessment?.performance} noun="performance" onSave={(v, note) => logScore('performance_log', 'performance', v, note, 'Performance saved to the log.')} />
        </section>
        <Appraisals p={p} items={priv.appraisals} priv={priv_} editable self={self} />
      </>}
      {!manage && self && <Appraisals p={p} items={priv.appraisals} priv={priv_} self />}

      <section className="sec"><h3>Peer feedback</h3>
        {manage && <ScoreGraph entries={fbEntries} labels={FEEDBACK} title="Peer feedback" onOpen={() => setOpen('fb')} />}
        {self && <ReceivedFeedback items={priv.received} />}
        {(self || manage) && <ExternalFeedback p={p} items={priv.external} priv={priv_} self={self} />}
        {!manage && !self && <p className="note">{p.name.split(' ')[0]} reads your feedback without your name. {p.name.split(' ')[0]}’s product owner, chapter lead{p.org === 'TCS' ? ', TCS managers' : ''} and owners read it with your name.</p>}
        {!manage && myRatings.length > 0 && myRatings.map(r => (
          <div className="mem" key={r.id}><span className="nm">Your feedback · {r.score}/5</span><span className="note">{r.comment}</span><span className="note">{fmt(r.created_at)}</span>
            <button className="x" aria-label="Remove your feedback" onClick={() => priv_(supabase.from('peer_ratings').delete().eq('id', r.id), 'Feedback removed.')}>×</button></div>
        ))}
        {!self && p.active && (
          <form className="add" onSubmit={async e => {
            e.preventDefault(); const v = Object.fromEntries(new FormData(e.currentTarget)); const f = e.currentTarget
            if (await priv_(supabase.from('peer_ratings').insert({ person_id: p.id, rater_id: d.me.id, score: Number(v.score), comment: v.comment || null }), 'Thanks — feedback saved.')) f.reset()
          }}>
            <select name="score" aria-label="Score" defaultValue="4">{[5, 4, 3, 2, 1].map(v => <option key={v} value={v}>{v} · {FEEDBACK[v - 1]}</option>)}</select>
            <input name="comment" placeholder="What stood out? (optional)" aria-label="Comment" className="grow3" />
            <button className="btn">Give feedback</button>
          </form>
        )}
      </section>

      {(P.owner || P.managePeople) && (
        <section className="sec admin-box"><h3>Administration</h3>
          {P.owner && <>
            <div className="mem"><span className="nm">Login</span>
              {p.user_id ? <><span>Username <b>{p.username}</b>{p.must_change_password && <span className="note"> · still on a temporary password</span>}</span>
                <button className="btn ghost sm" onClick={() => login('reset_password')}>New temporary password</button>
                {!self && <button className="btn ghost sm danger-text" onClick={() => login('remove_login')}>{confirm === 'remove' ? 'Click again to remove login' : 'Remove login'}</button>}</>
                : <LoginCreate p={p} onCreated={res => setInvite({ name: p.name, email: det.email, ...res })} />}
            </div>
            <div className="roles">{APP_ROLES.map(([r, l, desc]) => (
              <label key={r} className="role" title={desc}>
                <input type="checkbox" checked={p.app_roles.includes(r)} disabled={self && r === 'owner'}
                  onChange={e => savePerson({ app_roles: e.target.checked ? [...p.app_roles, r] : p.app_roles.filter(x => x !== r) })} />
                <span><b>{l}</b><br /><span className="note">{desc}</span></span>
              </label>
            ))}</div>
          </>}
          <div className="bar" style={{ marginTop: 14 }}>
            {P.managePeople && (p.active
              ? !self && <button className="btn ghost" onClick={markLeft}>{confirm === 'left' ? 'Click again: mark as left' : 'Mark as left'}</button>
              : <button className="btn ghost" onClick={() => savePerson({ active: true })}>Mark as current again</button>)}
            {P.owner && !self && <button className="btn danger" onClick={deletePerson}>{confirm === 'delete' ? 'Click again to delete permanently' : 'Delete person'}</button>}
          </div>
          <p className="note">Mark people who leave as left to keep their history. Delete only removes records added by mistake.</p>
        </section>
      )}
      {invite && <InviteDialog {...invite} onClose={() => setInvite(null)} />}
      {open === 'mood' && <HistoryDialog title={`Mood history · ${p.name}`} entries={moodEntries} labels={MOOD} onClose={() => setOpen(null)} onDelete={e => removeEntry('mood_log', e)} />}
      {open === 'perf' && <HistoryDialog title={`Performance history · ${p.name}`} entries={perfEntries} labels={PERF} onClose={() => setOpen(null)} onDelete={e => removeEntry('performance_log', e)} />}
      {open === 'fb' && <HistoryDialog title={`Peer feedback · ${p.name}`} entries={fbEntries} labels={FEEDBACK} byLabel="From" onClose={() => setOpen(null)} onDelete={e => removeEntry('peer_ratings', e)} />}
    </section>
  )
}

// Work items (milestones, roadmap, IT Plan) this person is assigned to
const PLAN_LABEL = { milestone: 'Milestone', roadmap: 'Strategic Roadmap', it: 'IT Plan' }
function WorkItems({ p }) {
  const d = useApp()
  const [open, setOpen] = useState(null)
  const rows = d.assignees.filter(a => a.person_id === p.id)
    .map(a => ({ a, i: d.items.find(x => x.id === a.item_id), r: d.itb.find(x => x.item_id === a.item_id && x.block_id === a.block_id), b: d.blocks.find(x => x.id === a.block_id) }))
    .filter(x => x.i && x.r && x.b)
    .sort((x, y) => (x.r.rag === 'Black') - (y.r.rag === 'Black') || (x.i.due_date || '9').localeCompare(y.i.due_date || '9'))
  if (!rows.length) return null
  return (
    <section className="sec"><h3>Work items <span className="n">{rows.filter(x => x.r.rag !== 'Black').length} open</span></h3>
      <div className="itlist">
        {rows.map(({ a, i, r, b }) => (
          <div className="itrow wi" key={i.id + b.id}>
            <span className="ragpick ro" title={r.rag || 'Not rated'}><span className={'rag ' + (r.rag || '')} /></span>
            <div className="itmain">
              <button type="button" className="linkbtn" onClick={() => setOpen({ i, b })}><b>{i.title}</b></button>
              <div className="note">{PLAN_LABEL[i.plan]} · <a href={link('blocks/' + b.id)}>{b.name}</a></div>
            </div>
            <Due due={i.due_date} done={r.rag === 'Black'} />
          </div>
        ))}
      </div>
      {open && <ItemDialog item={open.i} blockId={open.b.id} onClose={() => setOpen(null)} />}
    </section>
  )
}

function LoginCreate({ p, onCreated }) {
  const d = useApp()
  const [u, setU] = useState(p.username || suggestUsername(p.name))
  const [busy, setBusy] = useState(false)
  return (
    <form className="inline" onSubmit={async e => {
      e.preventDefault(); setBusy(true)
      try { const res = await adminCall('create_login', { person_id: p.id, username: u }); await d.reload(); onCreated(res) } catch (err) { d.say(err.message) }
      setBusy(false)
    }}>
      <input aria-label="Username" value={u} onChange={e => setU(e.target.value.toLowerCase())} pattern="[a-z0-9._\-]{3,32}" required />
      <button className="btn sm" disabled={busy}>{busy ? 'Creating…' : 'Create login'}</button>
    </form>
  )
}

function JoinForms({ p }) {
  const d = useApp()
  const blocks = d.blocks.filter(b => d.perms.editBlockTeam(b.id))
  const chapters = d.chapters.filter(c => d.perms.editChapter(c.id) && !d.cm.some(m => m.chapter_id === c.id && m.person_id === p.id))
  return <>
    {blocks.length > 0 && (
      <form className="add" onSubmit={async e => {
        e.preventDefault(); const v = Object.fromEntries(new FormData(e.currentTarget))
        await d.run(supabase.from('block_members').insert({ block_id: v.block_id, person_id: p.id, role: v.role }), 'Added to the block.')
      }}>
        <select name="block_id" aria-label="Block" required defaultValue=""><option value="" disabled>Block</option>{blocks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
        <select name="role" aria-label="Role" defaultValue={BLOCK_ROLES.includes(p.func) ? p.func : 'Engineer'}>{BLOCK_ROLES.map(r => <option key={r}>{r}</option>)}</select>
        <button className="btn">Add to block</button>
      </form>
    )}
    {chapters.length > 0 && (
      <form className="add" onSubmit={async e => {
        e.preventDefault(); const v = Object.fromEntries(new FormData(e.currentTarget))
        await d.run(supabase.from('chapter_members').insert({ chapter_id: v.chapter_id, person_id: p.id }), 'Added to the chapter.')
      }}>
        <select name="chapter_id" aria-label="Chapter" required defaultValue=""><option value="" disabled>Chapter</option>{chapters.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <button className="btn">Add to chapter</button>
      </form>
    )}
  </>
}

function History({ p, items, reload }) {
  const d = useApp()
  const add = async e => {
    e.preventDefault(); const f = e.currentTarget; const v = Object.fromEntries(new FormData(f))
    const ok = await d.run(supabase.from('person_history').insert({ person_id: p.id, kind: v.kind, name: v.name, role: v.role || null, from_date: v.from_date || null, to_date: v.to_date || null }), 'Added to history.', { reloadAfter: false })
    if (ok) { f.reset(); reload() }
  }
  return (
    <section className="sec"><h3>Previous blocks, chapters &amp; roles <span className="n">{items.length}</span></h3>
      {items.length ? <ul className="hist">{items.map(h => (
        <li key={h.id}><b>{h.name}</b> <span className="note">{h.kind}{h.role ? ' · ' + h.role : ''}</span>
          <button className="x" aria-label="Remove history entry" onClick={async () => { if (await d.run(supabase.from('person_history').delete().eq('id', h.id), null, { reloadAfter: false })) reload() }}>×</button>
          <br /><span className="note">{fmt(h.from_date)} – {fmt(h.to_date)}</span></li>
      ))}</ul> : <p className="empty">Nothing recorded yet. Leaving a block or chapter is added here automatically.</p>}
      <form className="add" onSubmit={add}>
        <select name="kind" aria-label="Type" defaultValue="Block">{['Block', 'Chapter', 'Other'].map(k => <option key={k}>{k}</option>)}</select>
        <input name="name" placeholder="Block, chapter or team" aria-label="Name" required />
        <input name="role" placeholder="Role" aria-label="Role" />
        <input name="from_date" type="date" aria-label="From" />
        <input name="to_date" type="date" aria-label="To" />
        <button className="btn">Add</button>
      </form>
    </section>
  )
}

// Feedback you received from colleagues, without their names
function ReceivedFeedback({ items }) {
  if (!items.length) return <p className="empty">No feedback received yet.</p>
  const avg = items.reduce((t, r) => t + r.score, 0) / items.length
  return (<>
    <p className="note">Feedback you received from colleagues · {items.length} × · average {avg.toFixed(1)} / 5. You don’t see who gave it.</p>
    <div className="fbl">{items.map(r => (
      <div className="mem" key={r.id}><span className="nm"><Pill tone="">{r.score}/5 · {FEEDBACK[r.score - 1]}</Pill></span><span>{r.comment || <span className="note">No comment</span>}</span><span className="note">{fmt(r.created_at)}</span></div>
    ))}</div>
  </>)
}

// ---------------------------------------------------------------- location
// Mumbai, Bangalore and NL first; any other place typed once joins the list for everyone
const LOCATIONS = ['Mumbai', 'Bangalore', 'NL']
function LocationField({ value, disabled, onSave }) {
  const d = useApp()
  const [other, setOther] = useState(false)
  const [txt, setTxt] = useState('')
  const extra = [...new Set(d.people.map(p => p.location).filter(l => l && !LOCATIONS.includes(l)))].sort()
  const all = [...LOCATIONS, ...extra]
  if (disabled) return <label className="f"><span>Location</span><div className="ro">{value || '—'}</div></label>
  if (other) return (
    <label className="f"><span>Location (other)</span>
      <span className="row-in">
        <input autoFocus value={txt} placeholder="e.g. Pune, Chennai, Hyderabad" onChange={e => setTxt(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); const v = txt.trim(); if (v) { onSave(all.find(a => a.toLowerCase() === v.toLowerCase()) || v); setOther(false); setTxt('') } } if (e.key === 'Escape') setOther(false) }} />
        <button type="button" className="btn sm" onClick={() => { const v = txt.trim(); if (v) { onSave(all.find(a => a.toLowerCase() === v.toLowerCase()) || v); setOther(false); setTxt('') } }}>Save</button>
        <button type="button" className="btn ghost sm" onClick={() => setOther(false)}>Cancel</button>
      </span>
    </label>
  )
  return (
    <label className="f"><span>Location</span>
      <select value={value || ''} onChange={e => e.target.value === '__other' ? setOther(true) : onSave(e.target.value || null)}>
        <option value="">—</option>
        {all.map(l => <option key={l} value={l}>{l}</option>)}
        <option value="__other">Other…</option>
      </select>
    </label>
  )
}

// ---------------------------------------------------------------- onsite visits (TCS colleagues)
const ONSITE_STATUS = ['Proposed', 'Approved', 'VISA', 'Planned', 'In progress', 'Ended', 'Cancelled']
const CLOSED = ['Ended', 'Cancelled']
const onsiteTone = s => s === 'Cancelled' ? 'no' : s === 'Ended' ? '' : s === 'In progress' ? 'ok' : ''
function Onsite({ p, visits, log, priv }) {
  const d = useApp()
  const can = d.perms.manageOnsite(p.id)
  const first = p.name.split(' ')[0]
  const open = visits.filter(v => !CLOSED.includes(v.status))
  const closed = visits.filter(v => CLOSED.includes(v.status))
  const nameOf = id => d.people.find(x => x.id === id)?.name || '—'
  const upd = (v, patch, msg) => priv(supabase.from('onsite_visits').update(patch).eq('id', v.id), msg)
  const add = async e => {
    e.preventDefault(); const f = e.currentTarget; const x = Object.fromEntries(new FormData(f))
    if (!x.start) return priv(Promise.resolve({ error: { message: 'Choose a start date.' } }))
    if (x.end && x.end < x.start) return priv(Promise.resolve({ error: { message: 'The end date is before the start date.' } }))
    if (await priv(supabase.from('onsite_visits').insert({ person_id: p.id, destination: x.destination || 'NL', start_date: x.start, end_date: x.end || null, status: x.status || 'Proposed', note: x.note || null }), 'Onsite visit added.')) f.reset()
  }
  return (
    <section className="sec"><h3>Onsite</h3>
      <p className="note">Onsite visits of {first}. Kept by TCS managers and owners{can ? '' : '; you can only read them'}. Every change is logged.</p>
      {open.map(v => (
        <div className="onsite" key={v.id}>
          <div className="os-top"><b>{v.destination}</b><Pill tone={onsiteTone(v.status)}>{v.status}</Pill><span className="note">{fmt(v.start_date)} – {v.end_date ? fmt(v.end_date) : 'no end date yet'}</span></div>
          {can ? <>
            <div className="seg wrap" role="radiogroup" aria-label="Onsite status">{ONSITE_STATUS.map(s => (
              <button type="button" key={s} role="radio" aria-checked={v.status === s} onClick={() => v.status !== s && upd(v, { status: s }, CLOSED.includes(s) ? `Visit ${s.toLowerCase()} and logged.` : 'Status saved.')}>{s}</button>
            ))}</div>
            <div className="form2">
              <Field label="Destination" value={v.destination} onSave={x => x && upd(v, { destination: x })} />
              <Field label="Start date" type="date" value={v.start_date} onSave={x => x && upd(v, { start_date: x })} />
              <Field label="End date (optional)" type="date" value={v.end_date} onSave={x => upd(v, { end_date: x })} />
              <Field label="Note" value={v.note} onSave={x => upd(v, { note: x })} />
            </div>
          </> : v.note && <p>{v.note}</p>}
        </div>
      ))}
      {!open.length && <p className="empty">No current onsite visit.</p>}
      {can && (
        <details className="selfadd">
          <summary>+ Add an onsite visit</summary>
          <form className="add" onSubmit={add}>
            <input name="destination" defaultValue="NL" aria-label="Destination" placeholder="Destination" />
            <label className="file"><span>Start</span><input name="start" type="date" aria-label="Start date" required /></label>
            <label className="file"><span>End (optional)</span><input name="end" type="date" aria-label="End date" /></label>
            <select name="status" aria-label="Status" defaultValue="Proposed">{ONSITE_STATUS.filter(s => !CLOSED.includes(s)).map(s => <option key={s}>{s}</option>)}</select>
            <input name="note" placeholder="Note, e.g. purpose of the visit" aria-label="Note" className="grow3" />
            <button className="btn">Add visit</button>
          </form>
        </details>
      )}
      {(closed.length > 0 || log.length > 0) && (
        <details className="oslog">
          <summary>Onsite history · {closed.length} ended or cancelled · {log.length} changes</summary>
          {closed.length > 0 && <div className="scroll"><table className="stack">
            <thead><tr><th>Destination</th><th>From</th><th>To</th><th>Outcome</th><th>Note</th></tr></thead>
            <tbody>{closed.map(v => (
              <tr key={v.id}><td data-l="Destination">{v.destination}</td><td data-l="From">{fmt(v.start_date)}</td><td data-l="To">{v.end_date ? fmt(v.end_date) : '—'}</td>
                <td data-l="Outcome"><Pill tone={onsiteTone(v.status)}>{v.status}</Pill></td><td data-l="Note">{v.note || '—'}</td></tr>
            ))}</tbody>
          </table></div>}
          <ul className="loglist">{log.map(l => (
            <li key={l.id}><span className="note nowrap">{fmt(l.created_at)}</span> <Pill tone={onsiteTone(l.status)}>{l.status}</Pill> {l.note} <span className="note">· {l.destination} {fmt(l.start_date)}{l.end_date ? ' – ' + fmt(l.end_date) : ''} · by {nameOf(l.author_id)}</span></li>
          ))}</ul>
        </details>
      )}
    </section>
  )
}

// ---------------------------------------------------------------- received through another channel
// Screenshots live in the private storage bucket 'attachments' under <person id>/
const BUCKET = 'attachments'
async function uploadShot(pid, file) {
  if (!file || !file.size) return null
  if (file.size > 5 * 1024 * 1024) throw new Error('The screenshot is larger than 5 MB.')
  if (!/^image\/|^application\/pdf$/.test(file.type)) throw new Error('Use an image (PNG, JPG, GIF, WebP) or a PDF.')
  const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'png'
  const path = `${pid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false })
  if (error) throw new Error('Upload failed: ' + error.message)
  return path
}
// Deletes the row, then its screenshot; returns a result the page's run() understands
async function removeWithFile(table, row) {
  const res = await supabase.from(table).delete().eq('id', row.id)
  if (!res.error && row.attachment) await supabase.storage.from(BUCKET).remove([row.attachment])
  return res
}
function Attachment({ path }) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    let live = true
    if (path) supabase.storage.from(BUCKET).createSignedUrl(path, 3600).then(({ data }) => live && setUrl(data?.signedUrl || null))
    return () => { live = false }
  }, [path])
  if (!path) return <span className="note">—</span>
  if (!url) return <span className="note">Loading…</span>
  return /\.pdf$/i.test(path)
    ? <a href={url} target="_blank" rel="noreferrer">📎 Open PDF</a>
    : <a href={url} target="_blank" rel="noreferrer" title="Open screenshot"><img className="shot" src={url} alt="Screenshot" /></a>
}

// Employees add an appraisal or feedback they received elsewhere (email, Teams, Workday ...), with a screenshot
function SelfAdd({ kind, p, priv }) {
  const [busy, setBusy] = useState(false)
  const appraisal = kind === 'appraisal'
  const submit = async e => {
    e.preventDefault(); const f = e.currentTarget; const v = Object.fromEntries(new FormData(f))
    if (!appraisal && !v.comment && !v.score && !v.file?.size) return priv(Promise.resolve({ error: { message: 'Add what they said, a score or a screenshot.' } }))
    setBusy(true)
    try {
      const attachment = await uploadShot(p.id, v.file)
      const call = appraisal
        ? supabase.from('appraisals').insert({ person_id: p.id, self_added: true, shared: true, appraisal_date: v.date || today(), period: v.period || null, rating: v.rating || null, summary: v.summary || null, channel: v.channel || null, attachment })
        : supabase.from('external_feedback').insert({ person_id: p.id, from_name: v.from || null, channel: v.channel || null, received_on: v.date || today(), score: v.score ? Number(v.score) : null, comment: v.comment || null, attachment })
      if (await priv(call, appraisal ? 'Appraisal added.' : 'Feedback added.')) f.reset()
      else if (attachment) await supabase.storage.from(BUCKET).remove([attachment])
    } catch (err) {
      await priv(Promise.resolve({ error: { message: err.message } }))
    } finally { setBusy(false) }
  }
  return (
    <details className="selfadd">
      <summary>{appraisal ? '+ Add an appraisal you received elsewhere' : '+ Add feedback you received elsewhere'}</summary>
      <p className="note">{appraisal ? 'Got your appraisal by email, in Workday or on paper? Add it here with a screenshot.' : 'Got feedback by email, Teams or in a review tool? Add it here with a screenshot.'} Your product owner, chapter lead{p.org === 'TCS' ? ', TCS managers' : ''} and owners can see it.</p>
      <form className="add" onSubmit={submit}>
        <input name="date" type="date" aria-label={appraisal ? 'Date of the appraisal' : 'Date received'} defaultValue={today()} />
        {appraisal ? <>
          <input name="period" placeholder="Period, e.g. H1 2027" aria-label="Period" />
          <select name="rating" aria-label="Rating" defaultValue=""><option value="">Rating (optional)</option>{PERF.map(r => <option key={r}>{r}</option>)}</select>
          <input name="summary" placeholder="Summary" aria-label="Summary" className="grow3" />
        </> : <>
          <input name="from" placeholder="From (name)" aria-label="From" />
          <select name="score" aria-label="Score" defaultValue=""><option value="">Score (optional)</option>{[5, 4, 3, 2, 1].map(x => <option key={x} value={x}>{x} · {FEEDBACK[x - 1]}</option>)}</select>
          <input name="comment" placeholder="What did they say?" aria-label="Comment" className="grow3" />
        </>}
        <input name="channel" placeholder="Received via, e.g. email" aria-label="Received via" list="channels" />
        <datalist id="channels">{['Email', 'Teams', 'Workday', 'Performance tool', 'Meeting', 'Paper'].map(c => <option key={c} value={c} />)}</datalist>
        <label className="file"><span>Screenshot</span><input name="file" type="file" accept="image/*,application/pdf" /></label>
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : appraisal ? 'Add appraisal' : 'Add feedback'}</button>
      </form>
    </details>
  )
}

// Feedback received through another channel: visible to the person and to those responsible for them
function ExternalFeedback({ p, items, priv, self }) {
  const d = useApp()
  return (<>
    {items.length > 0 && <>
      <h4 className="subh">Received through other channels <span className="n">{items.length}</span></h4>
      <div className="scroll"><table className="stack">
        <thead><tr><th>Date</th><th>From</th><th>Via</th><th>Score</th><th>Feedback</th><th>Screenshot</th><th><span className="sr">Remove</span></th></tr></thead>
        <tbody>{items.map(x => (
          <tr key={x.id}>
            <td data-l="Date" className="nowrap">{fmt(x.received_on)}</td>
            <td data-l="From">{x.from_name || '—'}</td>
            <td data-l="Via">{x.channel || '—'}</td>
            <td data-l="Score">{x.score ? <Pill tone="">{x.score}/5 · {FEEDBACK[x.score - 1]}</Pill> : '—'}</td>
            <td data-l="Feedback">{x.comment || '—'}{!self && x.created_by === p.id && <div className="note">Added by {p.name.split(' ')[0]}</div>}</td>
            <td data-l="Screenshot"><Attachment path={x.attachment} /></td>
            <td className="num">{(x.created_by === d.me.id || d.perms.owner) && <button className="x" aria-label="Remove feedback" onClick={() => priv(removeWithFile('external_feedback', x), 'Feedback removed.')}>×</button>}</td>
          </tr>
        ))}</tbody>
      </table></div>
    </>}
    {self && <SelfAdd kind="feedback" p={p} priv={priv} />}
  </>)
}

function Appraisals({ p, items, priv, editable, self }) {
  const d = useApp()
  const nameOf = pid => d.people.find(x => x.id === pid)?.name || '—'
  const add = async e => {
    e.preventDefault(); const f = e.currentTarget; const v = Object.fromEntries(new FormData(f))
    if (await priv(supabase.from('appraisals').insert({ person_id: p.id, appraisal_date: v.date || today(), period: v.period || null, rating: v.rating, summary: v.summary || null, shared: v.shared === 'on' }), 'Appraisal saved.')) f.reset()
  }
  return (
    <section className="sec"><h3>{editable ? 'Appraisals' : 'Your appraisals'} <span className="n">{items.length}</span></h3>
      {items.length ? (
        <div className="scroll"><table className="stack">
          <thead><tr><th>Date</th><th>Period</th><th>Rating</th><th>Summary</th><th>Screenshot</th>{editable ? <><th>By</th><th>Shared</th></> : null}<th><span className="sr">Remove</span></th></tr></thead>
          <tbody>{items.map(a => (
            <tr key={a.id}>
              <td data-l="Date" className="nowrap">{fmt(a.appraisal_date)}</td><td data-l="Period">{a.period || '—'}</td><td data-l="Rating"><Pill tone="">{a.rating || '—'}</Pill></td><td data-l="Summary">{a.summary || '—'}{a.self_added && <div className="note">Added by {self ? 'you' : p.name.split(' ')[0]}{a.channel ? ' · received via ' + a.channel : ''}</div>}</td>
              <td data-l="Screenshot"><Attachment path={a.attachment} /></td>
              {editable && <>
                <td data-l="By">{a.self_added ? <Pill tone="">{self ? 'You' : p.name.split(' ')[0]}</Pill> : nameOf(a.author_id)}</td>
                <td data-l="Shared">{a.self_added ? '—' : <label className="check"><input type="checkbox" checked={a.shared} onChange={e => priv(supabase.from('appraisals').update({ shared: e.target.checked }).eq('id', a.id), e.target.checked ? `Shared with ${p.name.split(' ')[0]}.` : 'No longer shared.')} /> {a.shared ? 'Yes' : 'No'}</label>}</td>
              </>}
              <td className="num">{(editable || (self && a.self_added)) && <button className="x" aria-label="Remove appraisal" onClick={() => priv(removeWithFile('appraisals', a), 'Appraisal removed.')}>×</button>}</td>
            </tr>
          ))}</tbody>
        </table></div>
      ) : <p className="empty">{editable ? 'No appraisals yet.' : 'No appraisals shared with you yet.'}</p>}
      {self && <SelfAdd kind="appraisal" p={p} priv={priv} />}
      {editable && (
        <form className="add" onSubmit={add}>
          <input name="date" type="date" aria-label="Date" defaultValue={today()} />
          <input name="period" placeholder="Period, e.g. H1 2027" aria-label="Period" />
          <select name="rating" aria-label="Rating" defaultValue="Solid">{PERF.map(r => <option key={r}>{r}</option>)}</select>
          <input name="summary" placeholder="Summary" aria-label="Summary" className="grow3" />
          <label className="check"><input type="checkbox" name="shared" /> Share with {p.name.split(' ')[0]}</label>
          <button className="btn">Add appraisal</button>
        </form>
      )}
    </section>
  )
}
