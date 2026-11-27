import { useState } from 'react'
import { supabase, IMPACT } from '../lib.js'
import { useApp, Dialog, Impact, RagPicker } from '../ui.jsx'
import { Due, NoteForm, when } from './ITPlan.jsx'

// Expertise development of a chapter, shown like the Strategic Roadmap on a block page
export function ChapterGoals({ c }) {
  const d = useApp()
  const [open, setOpen] = useState(null)
  const can = d.perms.editChapter(c.id)
  const goals = d.goals.filter(g => g.chapter_id === c.id).sort((a, b) => (a.due_date || '9').localeCompare(b.due_date || '9'))
  const rate = (g, rag) => d.run(supabase.from('chapter_goals').update({ rag }).eq('id', g.id).select('id'), 'Rating saved.', { expectRows: true })
  const addNote = (g, note) => d.run(supabase.from('chapter_goal_log').insert({ goal_id: g.id, kind: 'note', note }), 'Note added.')
  return (
    <section className="sec">
      <h3>Expertise development <span className="n">{goals.length}</span>
        {can && <><span className="grow" /><button className="btn sm" onClick={() => setOpen('new')}>New focus area</button></>}
      </h3>
      <p className="note">{can
        ? 'Rate each focus area with the dot in front of it: green, amber, red, or black when done (grey means not rated yet). Add dated notes; click an item for its history.'
        : 'Kept by the chapter lead. Click an item for its history.'}</p>
      {goals.length ? (
        <div className="itlist">
          {goals.map(g => (
            <div className="itrow" key={g.id}>
              <RagPicker value={g.rag} disabled={!can} label={g.title} onPick={r => rate(g, r)} />
              <Impact v={g.impact} />
              <div className="itmain">
                <button type="button" className="linkbtn" onClick={() => setOpen(g)}><b>{g.title}</b></button>
                {g.owner && <span className="note"> · {g.owner}</span>}
                <GoalNote g={g} />
                {can && <NoteForm onAdd={note => addNote(g, note)} />}
              </div>
              <Due due={g.due_date} done={g.rag === 'Black'} />
            </div>
          ))}
        </div>
      ) : <p className="empty">No focus areas for this chapter yet.</p>}
      {open === 'new' && <GoalForm c={c} onClose={() => setOpen(null)} />}
      {open && open !== 'new' && <GoalDialog goal={open} onClose={() => setOpen(null)} />}
    </section>
  )
}

function GoalNote({ g }) {
  const d = useApp()
  if (!g.note) return <div className="latest none">No note yet</div>
  const entry = d.goallog.filter(l => l.goal_id === g.id && l.kind === 'note').pop()
  const by = entry && d.people.find(p => p.id === entry.author_id)?.name
  return <div className="latest"><span className="nd">{when(g.noted_at)}{by ? ' · ' + by : ''}</span> {g.note}</div>
}

function GoalDialog({ goal, onClose }) {
  const d = useApp()
  const [editing, setEditing] = useState(false)
  const g = d.goals.find(x => x.id === goal.id) || goal
  const can = d.perms.editChapter(g.chapter_id)
  if (editing) return <GoalForm c={{ id: g.chapter_id }} goal={g} onClose={() => setEditing(false)} onDeleted={onClose} />
  const log = d.goallog.filter(l => l.goal_id === g.id).slice().reverse()
  const nameOf = pid => d.people.find(p => p.id === pid)?.name || '—'
  return (
    <Dialog title={g.title} onClose={onClose}>
      <p className="chips"><Impact v={g.impact} /> <span>Expertise development</span> · <span>Target <Due due={g.due_date} done={g.rag === 'Black'} /></span>
        {g.owner && <span className="note">· owner {g.owner}</span>}
        {can && <><span className="grow" /><button className="btn ghost sm" onClick={() => setEditing(true)}>Edit</button></>}</p>
      {g.description && <p>{g.description}</p>}
      <section className="sec"><h3>Now</h3>
        <div className="itrow">
          <RagPicker value={g.rag} disabled={!can} label={g.title} onPick={rag => d.run(supabase.from('chapter_goals').update({ rag }).eq('id', g.id).select('id'), 'Rating saved.', { expectRows: true })} />
          <div className="itmain">
            <GoalNote g={g} />
            {can && <NoteForm onAdd={note => d.run(supabase.from('chapter_goal_log').insert({ goal_id: g.id, kind: 'note', note }), 'Note added.')} />}
          </div>
        </div>
      </section>
      <section className="sec"><h3>History <span className="n">{log.length}</span></h3>
        {log.length ? <ul className="timeline">{log.map(l => (
          <li key={l.id}>
            <span className={'rag ' + (l.rag || '')} />
            <div>
              <div className="tl-head"><b>{when(l.created_at)}</b><span className="note"> · {nameOf(l.author_id)}</span></div>
              {l.kind === 'note' ? <div>{l.note}</div> : <div className="note">{l.rag === 'Black' ? 'Marked as done' : l.rag ? `Rating set to ${l.rag.toLowerCase()}` : 'Rating removed'}</div>}
            </div>
          </li>
        ))}</ul> : <p className="empty">No notes or rating changes yet.</p>}
      </section>
    </Dialog>
  )
}

function GoalForm({ c, goal, onClose, onDeleted }) {
  const d = useApp()
  const [f, setF] = useState({ title: goal?.title || '', owner: goal?.owner || '', impact: goal?.impact || 'M', due_date: goal?.due_date || '', description: goal?.description || '' })
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const set = (k, v) => setF(x => ({ ...x, [k]: v }))
  const owners = d.people.filter(p => p.active && (d.cm.some(m => m.chapter_id === c.id && m.person_id === p.id) || d.chapters.some(x => x.id === c.id && x.lead_id === p.id)))
  async function save(e) {
    e.preventDefault(); setBusy(true)
    const body = { title: f.title.trim(), owner: f.owner || null, impact: f.impact, due_date: f.due_date || null, description: f.description || null }
    const ok = goal
      ? await d.run(supabase.from('chapter_goals').update(body).eq('id', goal.id).select('id'), 'Focus area updated.', { expectRows: true })
      : await d.run(supabase.from('chapter_goals').insert({ ...body, chapter_id: c.id }), 'Focus area added.')
    setBusy(false); if (ok) onClose()
  }
  async function del() {
    if (!confirm) return setConfirm(true)
    if (await d.run(supabase.from('chapter_goals').delete().eq('id', goal.id), 'Focus area deleted.')) (onDeleted || onClose)()
  }
  return (
    <Dialog title={goal ? 'Edit focus area' : 'New focus area'} onClose={onClose}>
      <form className="form2" onSubmit={save}>
        <label className="f wide"><span>Focus area</span><input value={f.title} onChange={e => set('title', e.target.value)} required autoFocus={!goal} /></label>
        <label className="f"><span>Owner</span>
          <input list="goal-owners" value={f.owner} onChange={e => set('owner', e.target.value)} placeholder="Name" />
          <datalist id="goal-owners">{owners.map(p => <option key={p.id} value={p.name} />)}</datalist>
        </label>
        <label className="f"><span>Target date</span><input type="date" value={f.due_date} onChange={e => set('due_date', e.target.value)} required /></label>
        <div className="f wide"><span>Impact</span>
          <div className="seg" role="radiogroup" aria-label="Impact">{IMPACT.map(v => (
            <button type="button" key={v} role="radio" aria-checked={f.impact === v} onClick={() => set('impact', v)}>{v}</button>
          ))}</div>
        </div>
        <label className="f wide"><span>Description</span><textarea value={f.description} onChange={e => set('description', e.target.value)} /></label>
        <div className="bar wide">
          <button className="btn" disabled={busy}>{busy ? 'Saving…' : goal ? 'Save changes' : 'Add focus area'}</button>
          <button type="button" className="btn ghost" onClick={onClose}>{goal ? 'Back' : 'Cancel'}</button>
          <span className="grow" />
          {goal && <button type="button" className="btn danger" onClick={del}>{confirm ? 'Click again to delete' : 'Delete'}</button>}
        </div>
      </form>
    </Dialog>
  )
}
