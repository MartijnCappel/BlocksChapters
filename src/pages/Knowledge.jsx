import { useState } from 'react'
import { supabase, fmt } from '../lib.js'
import { useApp } from '../ui.jsx'
import { TSHAPE, LEVELS, LEVEL_HELP, MAX_GOALS, GOAL_RAG } from './tshape.js'

export { KNOWLEDGE_CATS } from './tshape.js'

// T-shaped profile: everyone rates themselves 1–4 on a fixed list of topics (category → area → topic),
// can add their own topics, and turns up to 3 topics at a time into learning goals they track with RAG.
const low = s => (s || '').toLowerCase()
const keyOf = (c, a, t) => [c, a || '', t].map(low).join('|')

export default function Knowledge({ p, items, goals = [], reload, editable, canLevel }) {
  const d = useApp()
  const self = p.id === d.me.id
  const first = p.name.split(' ')[0]
  const [openTopic, setOpenTopic] = useState(null)
  const byKey = new Map(items.map(k => [keyOf(k.category, k.area, k.title), k]))
  const active = goals.filter(g => g.status === 'Active')
  const closed = goals.filter(g => g.status !== 'Active').sort((a, b) => (b.closed_on || '').localeCompare(a.closed_on || ''))
  const goalFor = (c, a, t) => active.find(g => keyOf(g.category, g.area, g.topic) === keyOf(c, a, t))
  const run = async (call, msg) => { if (await d.run(call, msg, { reloadAfter: false })) { reload(); return true } return false }

  const rate = (cat, area, title, level) => {
    const row = byKey.get(keyOf(cat, area, title))
    if (row) return row.level === level ? null : run(supabase.from('knowledge').update({ level }).eq('id', row.id), `${title}: level ${level}.`)
    if (!editable) return null
    return run(supabase.from('knowledge').insert({ person_id: p.id, category: cat, area, title, level, tags: [] }), `${title}: level ${level}.`)
  }
  const clear = row => run(supabase.from('knowledge').delete().eq('id', row.id), `${row.title} cleared.`)
  const startGoal = (cat, area, topic) => run(supabase.from('learning_goals').insert({ person_id: p.id, category: cat, area, topic }), `${topic} is now a learning goal.`)
  const updGoal = (g, patch, msg) => run(supabase.from('learning_goals').update(patch).eq('id', g.id), msg)

  // Topics per area: the fixed list plus the person's own topics
  const tree = TSHAPE.map(c => {
    const known = new Set(c.areas.map(a => low(a.area)))
    const areas = c.areas.map(a => {
      const fixed = new Set(a.topics.map(x => low(x.t)))
      const own = items.filter(k => k.category === c.cat && low(k.area) === low(a.area) && !fixed.has(low(k.title)))
        .map(k => ({ t: k.title, own: true })).sort((x, y) => x.t.localeCompare(y.t))
      return { area: a.area, topics: [...a.topics, ...own] }
    })
    const loose = items.filter(k => k.category === c.cat && !known.has(low(k.area)))
    if (loose.length) areas.push({ area: 'Other topics', loose: true, topics: loose.map(k => ({ t: k.title, own: true, realArea: k.area })) })
    return { ...c, areas }
  })
  const areaOf = (a, x) => (a.loose ? x.realArea : a.area)
  const rowFor = (cat, a, x) => byKey.get(keyOf(cat, areaOf(a, x), x.t))

  // T-shape summary: depth = strongest area, breadth = areas with at least one rated topic
  const areaStats = tree.flatMap(c => c.areas.filter(a => !a.loose).map(a => {
    const r = a.topics.map(x => rowFor(c.cat, a, x)).filter(Boolean)
    return { area: a.area, n: r.length, total: a.topics.length, avg: r.length ? r.reduce((s, k) => s + k.level, 0) / r.length : 0, top: Math.max(0, ...r.map(k => k.level)) }
  }))
  const deep = areaStats.filter(a => a.n).sort((a, b) => b.top - a.top || b.avg - a.avg)[0]
  const broad = areaStats.filter(a => a.n).length
  const totalTopics = areaStats.reduce((s, a) => s + a.total, 0)
  const canRate = editable || canLevel
  const full = active.length >= MAX_GOALS

  return (
    <section className="sec tshape">
      <h3>T-shaped</h3>
      <p className="tintro">
        {self ? 'This is all about your development.' : `This is all about ${first}’s development.`} A T-shaped engineer goes <b>deep</b> in one area
        (the vertical bar of the T) and is <b>broad</b> enough to work across the whole team (the horizontal bar).
        {editable ? ' Rate yourself from 1 to 4 on each topic. Click a topic to see what level 4 looks like, and make it one of your learning goals.' : canLevel ? ` As ${first}’s chapter lead you can adjust the levels ${first} gave.` : ''}
      </p>

      <div className="tsum">
        <div className="tviz" aria-hidden="true"><i className="th" style={{ opacity: .35 + Math.min(1, broad / 8) * .65 }} /><i className="tv" style={{ opacity: .35 + (deep ? deep.top / 4 : 0) * .65 }} /></div>
        <div><b>{deep ? deep.area.replace(/^\d · /, '') : '—'}</b><span>depth{deep ? ` · up to level ${deep.top}` : ''}</span></div>
        <div><b>{broad} of {areaStats.length}</b><span>areas with experience (breadth)</span></div>
        <div><b>{items.length} of {totalTopics}</b><span>topics rated</span></div>
      </div>

      {/* Learning goals: max 3 active, tracked with RAG, completed or cancelled */}
      <div className="goals">
        <h4>Learning goals <span className="n">{active.length} / {MAX_GOALS}</span></h4>
        {active.length ? active.map(g => (
          <div key={g.id} className={'goal rag-' + g.rag}>
            <div className="goal-h">
              <div><b>{g.topic}</b><div className="note">{g.category}{g.area ? ' · ' + g.area.replace(/^\d · /, '') : ''} · since {fmt(g.started_on)}{byKey.get(keyOf(g.category, g.area, g.topic)) ? ` · now level ${byKey.get(keyOf(g.category, g.area, g.topic)).level}` : ''}</div></div>
              {editable ? (
                <div className="seg ragpick" role="radiogroup" aria-label={`How is ${g.topic} going?`}>{GOAL_RAG.map(r => (
                  <button key={r} type="button" role="radio" aria-checked={g.rag === r} className={'r-' + r} onClick={() => g.rag !== r && updGoal(g, { rag: r }, `${g.topic}: ${r}.`)}>{r}</button>
                ))}</div>
              ) : <span className={'ragdot r-' + g.rag}>{g.rag}</span>}
            </div>
            {editable
              ? <textarea rows={2} defaultValue={g.goal || ''} aria-label={`Plan for ${g.topic}`} placeholder="What do you want to reach, and how? e.g. level 3 by Q3 via a course and pairing with the chapter" onBlur={e => (e.target.value.trim() || null) !== (g.goal || null) && updGoal(g, { goal: e.target.value.trim() || null }, 'Plan saved.')} />
              : g.goal && <p className="kdesc">{g.goal}</p>}
            {editable && <div className="bar goal-act">
              <button type="button" className="btn sm" onClick={() => updGoal(g, { status: 'Completed' }, `Well done — ${g.topic} completed.`)}>✓ Completed</button>
              <button type="button" className="btn ghost sm" onClick={() => updGoal(g, { status: 'Cancelled' }, `${g.topic} cancelled.`)}>Cancel goal</button>
            </div>}
          </div>
        )) : <p className="note">{editable ? 'No learning goals yet. Open a topic below and click “Make this a learning goal”. You can work on up to 3 at the same time.' : 'No active learning goals.'}</p>}
        {closed.length > 0 && (
          <details className="goal-hist"><summary>Finished and cancelled goals · {closed.length}</summary>
            {closed.map(g => <div key={g.id} className="mem"><span className="nm">{g.topic}</span><span className={'pill ' + (g.status === 'Completed' ? 'ok' : 'Done')}>{g.status}</span><span className="note">{fmt(g.started_on)} – {fmt(g.closed_on)}</span>{g.goal && <span className="note">{g.goal}</span>}</div>)}
          </details>
        )}
      </div>

      <p className="note tlegend">Levels: {[1, 2, 3, 4].map(i => <span key={i}><b>{i}</b> {LEVELS[i]}{i < 4 ? ' · ' : ''}</span>)}. Hover a number for what it means.</p>

      {tree.map(c => {
        const rated = c.areas.reduce((s, a) => s + a.topics.filter(x => rowFor(c.cat, a, x)).length, 0)
        const total = c.areas.reduce((s, a) => s + a.topics.length, 0)
        const ng = active.filter(g => g.category === c.cat).length
        return (
          <details key={c.cat} className="tcat">
            <summary><span className="tname">{c.cat}</span><span className="note">{c.hint}</span><span className="tcount">{rated}/{total} rated{ng ? ` · ${ng} goal${ng > 1 ? 's' : ''}` : ''}</span></summary>
            {c.areas.map(a => {
              const r = a.topics.map(x => rowFor(c.cat, a, x)).filter(Boolean)
              const avg = r.length ? r.reduce((s, k) => s + k.level, 0) / r.length : 0
              return (
                <details key={a.area} className="tarea">
                  <summary><span className="tname">{a.area}</span>
                    <span className="tmeter" title={r.length ? `Average level ${avg.toFixed(1)}` : 'Not rated yet'}><i style={{ width: avg / 4 * 100 + '%' }} /></span>
                    <span className="tcount">{r.length}/{a.topics.length}</span></summary>
                  <div className="ttopics">
                    {a.topics.map(x => {
                      const row = rowFor(c.cat, a, x), area = areaOf(a, x)
                      const g = goalFor(c.cat, area, x.t)
                      const k = keyOf(c.cat, area, x.t), isOpen = openTopic === k
                      return (
                        <div key={x.t} className={'ttopic' + (row ? '' : ' unrated') + (g ? ' dev' : '') + (isOpen ? ' open' : '')}>
                          <button type="button" className="tt" aria-expanded={isOpen} onClick={() => setOpenTopic(isOpen ? null : k)}>
                            <span className="tchev" aria-hidden="true">›</span><span>{x.t}</span>{x.own && <span className="note"> · own topic</span>}{g && <span className="goaltag">Learning goal</span>}
                          </button>
                          {canRate && (editable || row) ? (
                            <div className="seg tlv" role="radiogroup" aria-label={`Level for ${x.t}`}>{[1, 2, 3, 4].map(i => (
                              <button type="button" key={i} role="radio" aria-checked={row?.level === i} title={LEVEL_HELP[i]} onClick={() => rate(c.cat, area, x.t, i)}>{i}</button>
                            ))}</div>
                          ) : <span className="tlvro">{row ? <><b>{row.level}</b> {LEVELS[row.level]}</> : <span className="note">—</span>}</span>}
                          <div className="tact">{editable && row && <button type="button" className="x" aria-label={`Clear ${x.t}`} title="Clear rating" onClick={() => clear(row)}>×</button>}</div>
                          {isOpen && (
                            <div className="tinfo">
                              <p><b>What level 4 (Expert) looks like:</b> {x.l4 || 'You are the go-to person for this topic, solve the hardest questions and coach others.'}</p>
                              <p className="note">{LEVEL_HELP.slice(1).join(' · ')}</p>
                              {editable && (g
                                ? <p className="note">This is one of your learning goals — track it at the top of this tab.</p>
                                : <div className="bar"><button type="button" className="btn sm" disabled={full} onClick={() => startGoal(c.cat, area, x.t)}>↗ Make this a learning goal</button>
                                  {full && <span className="note">You already have {MAX_GOALS} learning goals. Complete or cancel one first.</span>}</div>)}
                            </div>
                          )}
                        </div>
                      )
                    })}
                    {editable && !a.loose && <OwnTopic onAdd={(title, level) => rate(c.cat, a.area, title, level)} exists={t => a.topics.some(x => low(x.t) === low(t))} />}
                  </div>
                </details>
              )
            })}
          </details>
        )
      })}
    </section>
  )
}

function OwnTopic({ onAdd, exists }) {
  const [v, setV] = useState('')
  const [lv, setLv] = useState(1)
  const add = async e => {
    e.preventDefault(); const t = v.trim(); if (!t || exists(t)) return
    if (await onAdd(t, lv)) { setV(''); setLv(1) }
  }
  return (
    <form className="towntopic" onSubmit={add}>
      <input value={v} onChange={e => setV(e.target.value)} placeholder="Add your own topic" aria-label="Own topic" />
      <div className="seg tlv" role="radiogroup" aria-label="Level">{[1, 2, 3, 4].map(i => <button type="button" key={i} role="radio" aria-checked={lv === i} title={LEVEL_HELP[i]} onClick={() => setLv(i)}>{i}</button>)}</div>
      <button className="btn ghost sm" disabled={!v.trim() || exists(v.trim())}>Add</button>
    </form>
  )
}
