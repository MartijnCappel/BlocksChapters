import { useEffect, useState } from 'react'
import { supabase, fmt } from '../lib.js'
import { useApp, Pill } from '../ui.jsx'

// Knowledge per person: category, tags, title / subtitle (pick from the list or add a new one),
// level 0–4, a description by the engineer, and optionally a development point with a wish.
export const KNOWLEDGE_CATS = ['Technical', 'Functional', 'Soft Skills', 'Other']
const BASE_TAGS = ['Mainframe', 'Java BE', 'Java FE', 'Test QA', 'Security']
const LEVELS = ['None', 'Basic', 'Working', 'Advanced', 'Expert']

function useVocab(items) {
  const [v, setV] = useState([])
  useEffect(() => { supabase.rpc('knowledge_vocab').then(r => setV(r.data || []), () => setV([])) }, [items.length])
  const all = [...v, ...items.flatMap(k => [...k.tags.map(t => ({ kind: 'tag', value: t })), { kind: 'title', title: k.category, value: k.title }, k.subtitle && { kind: 'subtitle', title: k.title, value: k.subtitle }].filter(Boolean))]
  const uniq = xs => [...new Set(xs.filter(Boolean))].sort((a, b) => a.localeCompare(b))
  return {
    tags: uniq([...BASE_TAGS, ...all.filter(x => x.kind === 'tag').map(x => x.value)]),
    titles: cat => uniq(all.filter(x => x.kind === 'title' && (!cat || x.title === cat)).map(x => x.value)),
    subtitles: title => uniq(all.filter(x => x.kind === 'subtitle' && x.title?.toLowerCase() === (title || '').trim().toLowerCase()).map(x => x.value)),
  }
}

export default function Knowledge({ p, items, reload, editable, canLevel }) {
  const d = useApp()
  const vocab = useVocab(items)
  const [editing, setEditing] = useState(null)      // id, or 'new'
  const [cat, setCat] = useState('')
  const self = p.id === d.me.id
  const first = p.name.split(' ')[0]
  const shown = items.filter(k => !cat || k.category === cat)
  const devs = items.filter(k => k.develop)
  const save = async (row, id) => {
    const call = id ? supabase.from('knowledge').update(row).eq('id', id) : supabase.from('knowledge').insert({ ...row, person_id: p.id })
    if (await d.run(call, id ? 'Knowledge saved.' : 'Knowledge added.', { reloadAfter: false })) { setEditing(null); reload() }
  }
  const remove = async k => { if (await d.run(supabase.from('knowledge').delete().eq('id', k.id), 'Knowledge removed.', { reloadAfter: false })) reload() }

  return (
    <section className="sec"><h3>Knowledge</h3>
      <p className="note">{self ? 'Your' : `${first}’s`} knowledge and skills, each with a level from 0 (none) to 4 (expert).
        {editable ? ' Mark a topic as development point to add what you would like to learn.' : canLevel ? ` As ${first}’s chapter lead you can set the levels; ${first} keeps the rest.` : ` Only ${first}, their chapter lead (levels) or an owner can change it.`}</p>

      {devs.length > 0 && (
        <div className="devbox">
          <b>Development points · {devs.length}</b>
          <ul>{devs.map(k => <li key={k.id}><b>{k.title}</b>{k.subtitle && ` · ${k.subtitle}`} <span className="note">(level {k.level})</span>{k.development_wish && <> — {k.development_wish}</>}</li>)}</ul>
        </div>
      )}

      <div className="bar kbar">
        <div className="seg" role="radiogroup" aria-label="Category">
          {[['', 'All'], ...KNOWLEDGE_CATS.map(c => [c, c])].map(([v, l]) => (
            <button key={l} type="button" role="radio" aria-checked={cat === v} onClick={() => setCat(v)}>
              {l}{v ? ` ${items.filter(k => k.category === v).length}` : ` ${items.length}`}</button>
          ))}
        </div>
        <span className="grow" />
        {editable && editing !== 'new' && <button className="btn" onClick={() => setEditing('new')}>+ Add knowledge</button>}
      </div>

      {editing === 'new' && <KnowledgeForm vocab={vocab} init={{ category: cat || 'Technical' }} onSave={row => save(row)} onCancel={() => setEditing(null)} />}

      {shown.length ? (
        <div className="klist">
          {KNOWLEDGE_CATS.filter(c => shown.some(k => k.category === c)).map(c => (
            <div key={c}>
              {!cat && <h4 className="subh">{c}</h4>}
              {shown.filter(k => k.category === c).sort((a, b) => b.level - a.level || a.title.localeCompare(b.title)).map(k => editing === k.id
                ? <KnowledgeForm key={k.id} vocab={vocab} init={k} onSave={row => save(row, k.id)} onCancel={() => setEditing(null)} />
                : (
                  <div className={'krow' + (k.develop ? ' dev' : '')} key={k.id}>
                    <div className="kmain">
                      <div className="ktitle"><b>{k.title}</b>{k.subtitle && <span> · {k.subtitle}</span>}
                        {k.develop && <Pill tone="">Development point</Pill>}</div>
                      {k.tags.length > 0 && <div className="ktags">{k.tags.map(t => <span key={t} className="lab">{t}</span>)}</div>}
                      {k.description && <p className="kdesc">{k.description}</p>}
                      {k.develop && k.development_wish && <p className="kwish"><b>Wish:</b> {k.development_wish}</p>}
                      <span className="note">Updated {fmt(k.updated_at)}</span>
                    </div>
                    {!editable && canLevel ? <LevelPicker v={k.level} onPick={async v => { if (v !== k.level && await d.run(supabase.from('knowledge').update({ level: v }).eq('id', k.id), `Level set to ${v}.`, { reloadAfter: false })) reload() }} /> : <Level v={k.level} />}
                    {editable && <div className="kact">
                      <button className="btn ghost sm" onClick={() => setEditing(k.id)}>Edit</button>
                      <button className="x" aria-label={'Remove ' + k.title} onClick={() => remove(k)}>×</button>
                    </div>}
                  </div>
                ))}
            </div>
          ))}
        </div>
      ) : editing !== 'new' && <p className="empty">{items.length ? 'Nothing in this category.' : editable ? 'No knowledge added yet. Start with “+ Add knowledge”.' : 'No knowledge added yet.'}</p>}
    </section>
  )
}

const Level = ({ v }) => (
  <div className="klevel" title={`Level ${v} · ${LEVELS[v]}`} aria-label={`Level ${v} of 4, ${LEVELS[v]}`}>
    <span className="kdots">{[1, 2, 3, 4].map(i => <i key={i} className={i <= v ? 'on' : ''} />)}</span>
    <span className="note">{v} · {LEVELS[v]}</span>
  </div>
)

// For chapter leads: set the level with one click
const LevelPicker = ({ v, onPick }) => (
  <div className="klevel">
    <div className="seg" role="radiogroup" aria-label="Level">{LEVELS.map((l, i) => (
      <button type="button" key={i} role="radio" aria-checked={v === i} title={l} onClick={() => onPick(i)}>{i}</button>
    ))}</div>
    <span className="note">{v} · {LEVELS[v]}</span>
  </div>
)

function KnowledgeForm({ vocab, init, onSave, onCancel }) {
  const [f, setF] = useState({ category: 'Technical', tags: [], title: '', subtitle: '', level: 1, description: '', develop: false, development_wish: '', ...init })
  const [newTag, setNewTag] = useState('')
  const set = (k, v) => setF(x => ({ ...x, [k]: v }))
  const toggleTag = t => set('tags', f.tags.includes(t) ? f.tags.filter(x => x !== t) : [...f.tags, t])
  const addTag = () => {
    const t = newTag.trim(); if (!t) return
    const known = [...vocab.tags, ...f.tags].find(x => x.toLowerCase() === t.toLowerCase()) || t
    if (!f.tags.includes(known)) set('tags', [...f.tags, known]); setNewTag('')
  }
  const tags = [...new Set([...vocab.tags, ...f.tags])]
  const titles = vocab.titles(f.category), subs = vocab.subtitles(f.title)
  const submit = e => {
    e.preventDefault()
    const title = f.title.trim(); if (!title) return
    const match = (list, v) => list.find(x => x.toLowerCase() === v.toLowerCase()) || v
    onSave({
      category: f.category, tags: f.tags, title: match(vocab.titles(), title), subtitle: f.subtitle.trim() ? match(subs, f.subtitle.trim()) : null,
      level: Number(f.level), description: f.description.trim() || null, develop: f.develop, development_wish: f.develop ? (f.development_wish.trim() || null) : null,
    })
  }
  const lid = 'kt-' + (init.id || 'new')
  return (
    <form className="kform" onSubmit={submit}>
      <div className="form2">
        <label className="f"><span>Category</span>
          <select value={f.category} onChange={e => set('category', e.target.value)}>{KNOWLEDGE_CATS.map(c => <option key={c}>{c}</option>)}</select></label>
        <label className="f"><span>Title — pick or type a new one</span>
          <input list={lid + '-t'} value={f.title} required placeholder="e.g. COBOL, Spring Boot, Stakeholder management" onChange={e => set('title', e.target.value)} />
          <datalist id={lid + '-t'}>{titles.map(t => <option key={t} value={t} />)}</datalist></label>
        <label className="f"><span>Subtitle — pick or type a new one (optional)</span>
          <input list={lid + '-s'} value={f.subtitle || ''} placeholder={subs.length ? 'Choose or type' : 'e.g. DB2, Batch, Kafka'} onChange={e => set('subtitle', e.target.value)} />
          <datalist id={lid + '-s'}>{subs.map(t => <option key={t} value={t} />)}</datalist></label>
        <div className="f"><span>Level</span>
          <div className="seg" role="radiogroup" aria-label="Level">{LEVELS.map((l, i) => (
            <button type="button" key={i} role="radio" aria-checked={Number(f.level) === i} title={l} onClick={() => set('level', i)}>{i}</button>
          ))}</div>
          <span className="note">{f.level} · {LEVELS[f.level]}</span>
        </div>
      </div>
      <div className="f"><span>Tags</span>
        <div className="ktagpick">
          {tags.map(t => <button type="button" key={t} className="chip" aria-pressed={f.tags.includes(t)} onClick={() => toggleTag(t)}>{t}</button>)}
          <span className="row-in"><input value={newTag} placeholder="New tag" aria-label="New tag" onChange={e => setNewTag(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag() } }} />
            <button type="button" className="btn ghost sm" onClick={addTag}>Add tag</button></span>
        </div>
      </div>
      <label className="f"><span>Description</span>
        <textarea rows={3} value={f.description || ''} placeholder="What do you know or do with this? Projects, certificates, experience…" onChange={e => set('description', e.target.value)} /></label>
      <label className="check"><input type="checkbox" checked={f.develop} onChange={e => set('develop', e.target.checked)} /> This is a development point</label>
      {f.develop && <label className="f"><span>What would you like to develop?</span>
        <textarea rows={2} value={f.development_wish || ''} placeholder="e.g. Reach level 3 by Q3 through the Spring Boot course and pairing with the chapter" onChange={e => set('development_wish', e.target.value)} /></label>}
      <div className="bar"><button className="btn">{init.id ? 'Save' : 'Add knowledge'}</button><button type="button" className="btn ghost" onClick={onCancel}>Cancel</button></div>
    </form>
  )
}
