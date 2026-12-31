import { KNOWLEDGE_CATS } from './tshape.js'
import { useEffect, useState } from 'react'
import { supabase, MOOD, PERF, PLANS, RAG_LABEL, fmt, tenure, today, byRelevance } from '../lib.js'
import { useApp, OrgTag, Pill, Empty, BlockLink, link, Tabs, matchPerson, FigButton } from '../ui.jsx'
import Capacity from './Capacity.jsx'
import { ItemDialog, DueOrNote } from './ITPlan.jsx'

// Dashboards for managers, product owners and chapter leads.
// Each shows only the blocks and people the viewer is responsible for.
const SUBTABS = [['capacity', 'Capacity'], ['team', 'Team'], ['work', 'Work items'], ['knowledge', 'Knowledge'], ['performance', 'Performance']]
const inDays = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)

export function dashboardScope(d) {
  const P = d.perms, me = d.me
  const full = P.owner || P.vdr
  const poBlocks = d.bm.filter(m => m.person_id === me.id && m.role === 'Product owner').map(m => m.block_id)
  const myChapters = d.chapters.filter(c => c.lead_id === me.id)
  const tcs = P.has('tcs_manager')
  const people = d.people.filter(p => p.id !== me.id && (full || P.seePerson(p.id)))
  const peopleIds = new Set(people.map(p => p.id))
  const blockIds = new Set(full ? d.blocks.map(b => b.id) : [...poBlocks, ...d.bm.filter(m => peopleIds.has(m.person_id)).map(m => m.block_id)])
  const reasons = []
  if (full) reasons.push(P.owner ? 'the whole value domain (owner)' : 'the whole value domain (Value Domain Responsibility)')
  else {
    if (poBlocks.length) reasons.push(`${poBlocks.map(id => d.blocks.find(b => b.id === id)?.name).join(', ')} (product owner)`)
    if (myChapters.length) reasons.push(`chapter ${myChapters.map(c => c.name).join(', ')} (chapter lead)`)
    if (tcs) reasons.push('all TCS colleagues (TCS manager)')
  }
  return { full, people, peopleIds, blocks: d.blocks.filter(b => blockIds.has(b.id)), reasons }
}

// Who gets the Dashboards tab: managers, product owners, chapter leads and value-domain-wide roles
export const canSeeDashboards = d => {
  const P = d.perms, me = d.me
  return P.owner || P.vdr || P.has('tcs_manager') || me.func === 'Manager'
    || d.bm.some(m => m.person_id === me.id && m.role === 'Product owner') || d.chapters.some(c => c.lead_id === me.id)
}

export default function Dashboards({ sub = 'capacity' }) {
  const d = useApp()
  const base = dashboardScope(d)
  const tab = SUBTABS.some(([k]) => k === sub) ? sub : 'capacity'
  // Team filter: none selected = all your teams; one or more = only those
  const key = 'bc-dash-teams-' + d.me.id
  const [picked, setPicked] = useState(() => { try { return JSON.parse(localStorage.getItem(key) || '[]') } catch { return [] } })
  const valid = picked.filter(id => base.blocks.some(b => b.id === id))
  const save = ids => { setPicked(ids); try { localStorage.setItem(key, JSON.stringify(ids)) } catch { /* private mode */ } }
  const toggle = id => save(valid.includes(id) ? valid.filter(x => x !== id) : [...valid, id])
  let scope = base
  if (valid.length) {
    const sel = new Set(valid)
    const people = base.people.filter(p => d.bm.some(m => m.person_id === p.id && sel.has(m.block_id)))
    scope = { ...base, filtered: true, blocks: base.blocks.filter(b => sel.has(b.id)), people, peopleIds: new Set(people.map(p => p.id)) }
  }
  const teams = [...base.blocks].sort((x, y) => x.position - y.position || x.name.localeCompare(y.name))
  const filter = teams.length > 1 ? (
    <section className="band filterband">
      <div className="teamfilter" role="group" aria-label="Filter on teams">
          <span className="note">Teams:</span>
          <button type="button" className="chip" aria-pressed={!valid.length} onClick={() => save([])}>All {teams.length}</button>
          {teams.map(b => <button type="button" key={b.id} className="chip" aria-pressed={valid.includes(b.id)} onClick={() => toggle(b.id)}>{b.name}</button>)}
          {valid.length > 0 && <button type="button" className="link" onClick={() => save([])}>Clear ({valid.length} selected)</button>}
        </div>
    </section>
  ) : null
  return (<>
    <section className="band dash-head">
      <h1>Dashboards</h1>
      <p className="note">{base.reasons.length ? <>Showing {base.reasons.join(' · ')}: {scope.blocks.length} {scope.blocks.length === 1 ? 'block' : 'blocks'}, {scope.people.length} people{valid.length ? ' in the selected teams' : ''}.</> : 'You aren’t responsible for any blocks or people yet, so there is nothing to show.'}</p>
      <Tabs label="Dashboards" value={tab} hrefFor={k => link('dashboards/' + k)} items={SUBTABS.map(([k, l]) => [k, l, 0, k === 'performance' ? 'perf' : k])} />
    </section>
    {tab === 'capacity' && <Capacity scope={scope} filter={filter} />}
    {tab === 'team' && <Team scope={scope} filter={filter} />}
    {tab === 'work' && <Work scope={scope} filter={filter} />}
    {tab === 'knowledge' && <KnowledgeDash scope={scope} filter={filter} />}
    {tab === 'performance' && <PerformanceDash scope={scope} filter={filter} />}
  </>)
}

// People you're responsible for: where they work, how long, how they feel
function Team({ scope, filter }) {
  const d = useApp()
  const [q, setQ] = useState('')
  const bname = id => d.blocks.find(b => b.id === id)?.name
  const cname = id => d.chapters.find(c => c.id === id)?.name
  const list = scope.people.filter(p => p.active && matchPerson(d, p, q)).sort(byRelevance(d.rel, 'person'))
  const det = p => d.details[p.id] || {}
  const moods = list.map(p => det(p).mood).filter(Boolean)
  const low = list.filter(p => det(p).mood && det(p).mood <= 2)
  const t = today()
  const leaving = list.filter(p => det(p).end_date && det(p).end_date >= t && det(p).end_date <= inDays(91))
  const noLogin = list.filter(p => !p.user_id)
  // click a number to see only those people in the table below
  const [focus, setFocus] = useState(null)
  const sets = { low, leaving, noLogin, mood: list.filter(p => det(p).mood) }
  const titles = { low: 'Low or strained mood', leaving: 'Leaving within 3 months', noLogin: 'Without a login', mood: 'People with a mood score' }
  const shownList = focus ? sets[focus] : list
  const F = (k, children, big) => <FigButton big={big} on={focus === k} onClick={() => setFocus(f => (f === k ? null : k))}>{children}</FigButton>
  return (<>
    <section className="band hero">
      <div className="figs">
        {F(null, <><div className="big">{list.length}</div><span>people</span></>, true)}
        {F('mood', <><b>{moods.length ? (moods.reduce((a, b) => a + b, 0) / moods.length).toFixed(1) : '—'}</b><span>average mood (1–5)</span></>)}
        {F('low', <><b>{low.length}</b><span>low or strained mood</span></>)}
        {F('leaving', <><b>{leaving.length}</b><span>leaving within 3 months</span></>)}
        {F('noLogin', <><b>{noLogin.length}</b><span>without a login</span></>)}
      </div>
    </section>
    {filter}
    <section className="band">
      <div className="bar"><input className="grow" type="search" placeholder="Search name, title, block or chapter" aria-label="Search people" value={q} onChange={e => setQ(e.target.value)} /></div>
      {focus && <div className="drill-h focus"><b>{titles[focus]} · {shownList.length}</b><button type="button" className="link" onClick={() => setFocus(null)}>Show everyone</button></div>}
      {shownList.length ? (
        <div className="scroll"><table className="stack">
          <thead><tr><th>Name</th><th>Organisation</th><th>Blocks</th><th>Chapters</th><th className="num">At account</th><th>Mood</th><th>Leaves</th></tr></thead>
          <tbody>{shownList.map(p => {
            const x = det(p)
            return (
              <tr key={p.id} className={'click' + (d.rel.person(p.id) ? ' mine' : '')} tabIndex={0} onClick={() => { location.hash = '#/people/' + p.id }} onKeyDown={e => e.key === 'Enter' && (location.hash = '#/people/' + p.id)}>
                <td data-l="Name"><b>{p.name}</b>{p.title && <div className="note">{p.title}</div>}</td>
                <td data-l="Organisation"><OrgTag org={p.org} /></td>
                <td data-l="Blocks">{d.bm.filter(m => m.person_id === p.id).map(m => bname(m.block_id)).filter(Boolean).join(', ') || '—'}</td>
                <td data-l="Chapters">{d.cm.filter(m => m.person_id === p.id).map(m => cname(m.chapter_id)).filter(Boolean).join(', ') || '—'}</td>
                <td data-l="At account" className="num">{x.join_date ? tenure(x.join_date) : '—'}</td>
                <td data-l="Mood">{x.mood ? <Pill tone={x.mood <= 2 ? 'no' : ''}>{x.mood} · {MOOD[x.mood - 1]}</Pill> : <span className="note">—</span>}</td>
                <td data-l="Leaves">{x.end_date && x.end_date >= t ? fmt(x.end_date) : '—'}</td>
              </tr>
            )
          })}</tbody>
        </table></div>
      ) : <Empty title="Nobody here">{scope.people.length ? 'Nobody matches this search.' : 'There are no people you’re responsible for yet.'}</Empty>}
    </section>
  </>)
}

// Plan items of your blocks: what is overdue, due soon, red or not rated yet
function Work({ scope, filter }) {
  const d = useApp()
  const [open, setOpen] = useState(null)
  const t = today(), soon = inDays(91)
  const ids = new Set(scope.blocks.map(b => b.id))
  const rows = d.itb.filter(a => ids.has(a.block_id)).map(a => ({ a, i: d.items.find(x => x.id === a.item_id), b: d.blocks.find(x => x.id === a.block_id) })).filter(r => r.i)
  const done = r => r.a.rag === 'Black'
  const open_ = rows.filter(r => !done(r))
  const over = open_.filter(r => r.i.due_date && r.i.due_date < t)
  const near = open_.filter(r => r.i.due_date && r.i.due_date >= t && r.i.due_date <= soon)
  const red = open_.filter(r => r.a.rag === 'Red')
  const unrated = open_.filter(r => !r.a.rag)
  const attention = [...new Map([...over, ...red, ...near].map(r => [r.i.id + r.b.id, r])).values()]
    .sort((x, y) => (x.i.due_date || '9').localeCompare(y.i.due_date || '9'))
  const per = scope.blocks.slice().sort(byRelevance(d.rel, 'block')).map(b => {
    const r = open_.filter(x => x.b.id === b.id)
    return { b, total: rows.filter(x => x.b.id === b.id).length, over: r.filter(x => over.includes(x)).length, near: r.filter(x => near.includes(x)).length, red: r.filter(x => x.a.rag === 'Red').length, amber: r.filter(x => x.a.rag === 'Amber').length, unrated: r.filter(x => !x.a.rag).length, done: rows.filter(x => x.b.id === b.id && done(x)).length }
  })
  const plan = p => p === 'it' ? 'IT Plan' : PLANS[p]?.title || p
  // click a number to list exactly those items below
  const [focus, setFocus] = useState(null)
  const sets = { open: open_, over, near, red, unrated }
  const titles = { open: 'All open items', over: 'Overdue', near: 'Due within 3 months', red: 'Rated red', unrated: 'Not rated yet' }
  const listed = focus ? [...sets[focus]].sort((x, y) => (x.i.due_date || '9').localeCompare(y.i.due_date || '9')) : attention
  const F = (k, children, big) => <FigButton big={big} on={focus === k} onClick={() => { setFocus(f => (f === k ? null : k)); setTimeout(() => document.getElementById('work-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50) }}>{children}</FigButton>
  return (<>
    <section className="band hero">
      <div className="figs">
        {F('open', <><div className="big">{open_.length}</div><span>open items in your blocks</span></>, true)}
        {F('over', <><b>{over.length}</b><span>overdue</span></>)}
        {F('near', <><b>{near.length}</b><span>due within 3 months</span></>)}
        {F('red', <><b>{red.length}</b><span>rated red</span></>)}
        {F('unrated', <><b>{unrated.length}</b><span>not rated yet</span></>)}
      </div>
    </section>
    {filter}
    <section className="band">
      <h2>Per block</h2>
      {per.length ? (
        <div className="scroll"><table className="stack">
          <thead><tr><th>Block</th><th className="num">Items</th><th className="num">Overdue</th><th className="num">Due ≤ 3 months</th><th className="num">Red</th><th className="num">Amber</th><th className="num">Not rated</th><th className="num">Finished</th></tr></thead>
          <tbody>{per.map(r => (
            <tr key={r.b.id} className={d.rel.block(r.b.id) ? 'mine' : ''}>
              <td data-l="Block"><BlockLink id={r.b.id}><b>{r.b.name}</b></BlockLink></td>
              <td data-l="Items" className="num">{r.total}</td>
              <td data-l="Overdue" className="num">{r.over ? <b className="due over">{r.over}</b> : 0}</td>
              <td data-l="Due ≤ 3 months" className="num">{r.near ? <b className="due near">{r.near}</b> : 0}</td>
              <td data-l="Red" className="num">{r.red ? <span className="tallyv"><i className="rag Red" />{r.red}</span> : 0}</td>
              <td data-l="Amber" className="num">{r.amber ? <span className="tallyv"><i className="rag Amber" />{r.amber}</span> : 0}</td>
              <td data-l="Not rated" className="num">{r.unrated}</td>
              <td data-l="Finished" className="num">{r.done}</td>
            </tr>
          ))}</tbody>
        </table></div>
      ) : <Empty title="No blocks">You aren’t responsible for any blocks yet.</Empty>}

      <h2 className="mt" id="work-list">{focus ? titles[focus] : 'Needs attention'} <span className="n">{listed.length}</span>
        {focus && <button type="button" className="link small" onClick={() => setFocus(null)}>Back to needs attention</button>}</h2>
      <p className="note">{focus ? 'Click another number above to switch, or click it again to go back.' : 'Overdue, rated red, or due within 3 months — and not finished. Click a number above to list just those.'}</p>
      {listed.length ? (
        <div className="scroll"><table className="stack">
          <thead><tr><th>Due</th><th>Item</th><th>Plan</th><th>Block</th><th>Rating</th></tr></thead>
          <tbody>{listed.map(({ a, i, b }) => (
            <tr key={i.id + b.id} className="click" tabIndex={0} onClick={() => setOpen({ i, b })} onKeyDown={e => e.key === 'Enter' && setOpen({ i, b })}>
              <td data-l="Due" className="nowrap"><DueOrNote i={i} done={false} /></td>
              <td data-l="Item"><b>{i.title}</b>{i.theme && <div className="note">{i.theme}</div>}</td>
              <td data-l="Plan">{plan(i.plan)}</td>
              <td data-l="Block">{b.name}{a.code && <span className="note"> · {a.code}</span>}</td>
              <td data-l="Rating"><span className="tallyv"><i className={'rag ' + (a.rag || '')} />{a.rag ? RAG_LABEL[a.rag] : 'Not rated'}</span></td>
            </tr>
          ))}</tbody>
        </table></div>
      ) : <p className="empty">Nothing needs attention right now.</p>}
    </section>
    {open && <ItemDialog item={open.i} blockId={open.b.id} onClose={() => setOpen(null)} />}
  </>)
}

// Knowledge of the people you're responsible for: who knows what, at which level, and who wants to grow where
const KLEVELS = ['', 'Basic', 'Working', 'Advanced', 'Expert']
const KCATS = KNOWLEDGE_CATS
const noNum = a => (a || '').replace(/^\d · /, '')
function KnowledgeDash({ scope, filter }) {
  const d = useApp()
  const [rows, setRows] = useState(null)
  const [focus, setFocus] = useState(null)
  const [cat, setCat] = useState('')
  const [tag, setTag] = useState('')   // area
  const [goals, setGoals] = useState([])
  const [q, setQ] = useState('')
  const [min, setMin] = useState(0)
  const ids = scope.people.filter(p => p.active).map(p => p.id)
  const idKey = ids.join(',')
  useEffect(() => {
    if (!ids.length) { setRows([]); return }
    supabase.from('knowledge').select('*').in('person_id', ids).then(r => setRows(r.data || []))
    supabase.from('learning_goals').select('*').in('person_id', ids).eq('status', 'Active').then(r => setGoals(r.data || []))
  }, [idKey]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!rows) return <section className="band"><p className="note">Loading knowledge…</p></section>
  const pname = id => d.people.find(p => p.id === id)?.name || '—'
  const tags = [...new Set(rows.filter(k => !cat || k.category === cat).map(k => k.area).filter(Boolean))].sort()
  const match = k => (!cat || k.category === cat) && (!tag || k.area === tag) && k.level >= min
    && (!q || (k.title + ' ' + (k.area || '')).toLowerCase().includes(q.toLowerCase()))
  const list = rows.filter(match)
  // one line per topic (title · subtitle), with the people and their level
  const topics = {}
  for (const k of list) {
    const key = k.title
    ;(topics[key] ||= { key, category: k.category, area: k.area, people: [] }).people.push(k)
  }
  const T = Object.values(topics).sort((a, b) => b.people.length - a.people.length || a.key.localeCompare(b.key))
  const devs = goals.filter(g => (!cat || g.category === cat) && (!tag || g.area === tag)).sort((a, b) => pname(a.person_id).localeCompare(pname(b.person_id)))
  const goalTopics = new Set(devs.map(g => g.topic))
  const withK = new Set(rows.map(k => k.person_id)).size
  const experts = list.filter(k => k.level >= 3).length
  const singleT = T.filter(t => t.people.filter(k => k.level >= 3).length === 1)
  const single = singleT.length
  const shownT = focus === 'single' ? singleT : focus === 'experts' ? T.filter(t => t.people.some(k => k.level >= 3)) : focus === 'dev' ? T.filter(t => goalTopics.has(t.key)) : T
  const F = (k, children, big) => <FigButton big={big} on={focus === k} onClick={() => setFocus(f => (f === k ? null : k))}>{children}</FigButton>
  return (<>
    <section className="band hero">
      <div className="figs">
        {F(null, <><div className="big">{T.length}</div><span>topics</span></>, true)}
        <div className="fig"><b>{withK} / {ids.length}</b><span>people filled in their T-shape</span></div>
        {F('experts', <><b>{experts}</b><span>at level 3–4</span></>)}
        {F('single', <><b>{single}</b><span>topics with one expert only</span></>)}
        {F('dev', <><b>{devs.length}</b><span>active learning goals</span></>)}
      </div>
    </section>
    {filter}
    <section className="band">
      <div className="bar kfilters">
        <select aria-label="Category" value={cat} onChange={e => setCat(e.target.value)}><option value="">All categories</option>{KCATS.map(c => <option key={c}>{c}</option>)}</select>
        <select aria-label="Area" value={tag} onChange={e => setTag(e.target.value)}><option value="">All areas</option>{tags.map(t => <option key={t} value={t}>{noNum(t)}</option>)}</select>
        <select aria-label="Minimum level" value={min} onChange={e => setMin(Number(e.target.value))}>{KLEVELS.map((l, i) => <option key={i} value={i}>{i > 1 ? `Level ${i}+ (${l})` : 'Any level'}</option>)}</select>
        <input className="grow" type="search" placeholder="Search topic or area, e.g. Kafka" aria-label="Search knowledge" value={q} onChange={e => setQ(e.target.value)} />
      </div>
      <h2>Who knows what {focus && <span className="n">{shownT.length}</span>}</h2>
      {focus && <div className="drill-h focus"><b>{{ experts: 'Topics with someone at level 3–4', single: 'Topics with only one expert (level 3–4)', dev: 'Topics that are someone’s learning goal' }[focus]}</b><button type="button" className="link" onClick={() => setFocus(null)}>Show all topics</button></div>}
      {shownT.length ? (
        <div className="scroll"><table className="stack">
          <thead><tr><th>Topic</th><th>Category · area</th><th className="num">People</th><th>Levels 1–4</th><th>People and level</th></tr></thead>
          <tbody>{shownT.map(t => (
            <tr key={t.key}>
              <td data-l="Topic"><b>{t.key}</b></td>
              <td data-l="Category · area">{t.category}{t.area && <div className="note">{noNum(t.area)}</div>}</td>
              <td data-l="People" className="num">{t.people.length}</td>
              <td data-l="Levels"><span className="lvlbar">{[1, 2, 3, 4].map(i => { const n = t.people.filter(k => k.level === i).length; return <span key={i} className={'lv l' + i + (n ? '' : ' z')} title={`Level ${i} (${KLEVELS[i]}): ${n}`}>{n || ''}</span> })}</span></td>
              <td data-l="People and level">{t.people.sort((a, b) => b.level - a.level).map(k => (
                <a key={k.id} className="kp" href={link('people/' + k.person_id)} title={k.description || ''}>{pname(k.person_id)} <b>{k.level}</b>{goals.some(g => g.person_id === k.person_id && g.topic === k.title) ? ' ↗' : ''}</a>
              ))}</td>
            </tr>
          ))}</tbody>
        </table></div>
      ) : <Empty title="No knowledge yet">{rows.length ? 'Nothing matches these filters.' : 'The people you’re responsible for haven’t added knowledge yet. They do that on the T-shaped tab of their profile.'}</Empty>}
      <p className="note">↗ = learning goal. Click a name to open the profile.</p>

      <h2 className="mt">Learning goals</h2>
      {devs.length ? (
        <div className="scroll"><table className="stack">
          <thead><tr><th>Person</th><th>Topic</th><th className="num">Level now</th><th>How it’s going</th><th>Plan</th></tr></thead>
          <tbody>{devs.map(k => { const lv = rows.find(r => r.person_id === k.person_id && r.title === k.topic)?.level; return (
            <tr key={k.id} className="click" tabIndex={0} onClick={() => { location.hash = '#/people/' + k.person_id }} onKeyDown={e => e.key === 'Enter' && (location.hash = '#/people/' + k.person_id)}>
              <td data-l="Person"><b>{pname(k.person_id)}</b></td>
              <td data-l="Topic">{k.topic} <span className="note">{k.category}{k.area ? ' · ' + noNum(k.area) : ''}</span></td>
              <td data-l="Level now" className="num">{lv || '—'}</td>
              <td data-l="How it’s going"><span className={'ragdot r-' + k.rag}>{k.rag}</span></td>
              <td data-l="Plan">{k.goal || <span className="note">No plan written yet</span>}</td>
            </tr>
          ) })}</tbody>
        </table></div>
      ) : <p className="empty">No active learning goals{cat || tag ? ' for these filters' : ''}.</p>}
    </section>
  </>)
}

// Performance board: one lane per score, 5 at the top and 1 at the bottom.
// Drag a person to another lane (or use the arrows) to log their new performance score.
function PerformanceDash({ scope, filter }) {
  const d = useApp()
  const [scores, setScores] = useState(null)    // person id -> performance
  const [drag, setDrag] = useState(null)
  const [over, setOver] = useState(null)
  const [only, setOnly] = useState(null)   // show just one score row after clicking its number
  const [q, setQ] = useState('')
  const people = scope.people.filter(p => p.active)
  const ids = people.map(p => p.id)
  const idKey = ids.join(',')
  useEffect(() => {
    if (!ids.length) { setScores({}); return }
    supabase.from('person_assessment').select('person_id, performance').in('person_id', ids)
      .then(r => setScores(Object.fromEntries((r.data || []).map(a => [a.person_id, a.performance]))))
  }, [idKey]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!scores) return <section className="band"><p className="note">Loading performance…</p></section>
  const bname = pid => d.bm.filter(m => m.person_id === pid).map(m => d.blocks.find(b => b.id === m.block_id)?.name).filter(Boolean).join(', ')
  const shown = people.filter(p => matchPerson(d, p, q))
  const lane = v => shown.filter(p => (scores[p.id] || 0) === v).sort((a, b) => a.name.localeCompare(b.name))
  const rated = people.filter(p => scores[p.id]).length
  const move = async (p, v) => {
    if (!v || scores[p.id] === v) return
    const before = scores[p.id]
    setScores(s => ({ ...s, [p.id]: v }))   // show it at once; undo if saving fails
    const ok = await d.run(supabase.from('performance_log').insert({ person_id: p.id, performance: v, note: 'Moved on the performance board' }),
      `${p.name}: performance ${v} · ${PERF[v - 1]}.`, { reloadAfter: false })
    if (!ok) setScores(s => ({ ...s, [p.id]: before }))
  }
  const avg = rated ? (people.reduce((t, p) => t + (scores[p.id] || 0), 0) / rated).toFixed(1) : '—'
  const card = p => {
    const v = scores[p.id] || 0
    return (
      <div key={p.id} className={'pcard' + (drag === p.id ? ' dragging' : '')} draggable tabIndex={0}
        aria-label={`${p.name}, ${bname(p.id) || 'no block'}, performance ${v || 'not rated'}. Use arrow up or down to change.`}
        title="Drag to another row (or focus and press ↑ / ↓)"
        onKeyDown={e => { if (e.key === 'ArrowUp') { e.preventDefault(); move(p, Math.min(5, (v || 0) + 1)) } if (e.key === 'ArrowDown' && v > 1) { e.preventDefault(); move(p, v - 1) } }}
        onDragStart={e => { setDrag(p.id); e.dataTransfer.setData('text/plain', p.id); e.dataTransfer.effectAllowed = 'move' }}
        onDragEnd={() => { setDrag(null); setOver(null) }}>
        <span className="pname">{p.name}</span>
        <span className="pblock">{bname(p.id) || 'no block'}</span>
      </div>
    )
  }
  return (<>
    <section className="band hero">
      <div className="figs">
        <div><div className="big">{rated} / {people.length}</div><span>people with a performance score</span></div>
        <div className="fig"><b>{avg}</b><span>average (1–5)</span></div>
        {[5, 4, 3, 2, 1].map(v => <FigButton key={v} on={only === v} onClick={() => setOnly(o => (o === v ? null : v))}><b>{people.filter(p => scores[p.id] === v).length}</b><span>{v} · {PERF[v - 1]}</span></FigButton>)}
      </div>
    </section>
    {filter}
    <section className="band">
      <div className="bar"><input className="grow" type="search" placeholder="Search name, title, block or chapter" aria-label="Search people" value={q} onChange={e => setQ(e.target.value)} /></div>
      <p className="note">Drag someone to another row to log their new performance score (with the keyboard: focus a name and press ↑ or ↓). Every change is added to their performance history.</p>
      {people.length ? (
        <div className="pboard">
          {only && <div className="drill-h focus"><b>Only score {only} · {PERF[only - 1]}</b><button type="button" className="link" onClick={() => setOnly(null)}>Show all rows</button></div>}
          {[5, 4, 3, 2, 1, 0].filter(v => !only || v === only).map(v => {
            const list = lane(v)
            return (
              <div key={v} className={'plane pl' + v + (over === v ? ' over' : '')}
                onDragOver={e => { if (v && drag) { e.preventDefault(); setOver(v) } }}
                onDragLeave={() => setOver(o => (o === v ? null : o))}
                onDrop={e => { e.preventDefault(); setOver(null); const p = people.find(x => x.id === e.dataTransfer.getData('text/plain')); if (p && v) move(p, v) }}>
                <div className="plabel">{v ? <><b>{v}</b><span>{PERF[v - 1]}</span></> : <span>Not rated yet</span>}<span className="n">{list.length}</span></div>
                <div className="pcards">{list.length ? list.map(card) : <span className="note">{v ? 'Drop someone here' : 'Everyone has a score'}</span>}</div>
              </div>
            )
          })}
        </div>
      ) : <Empty title="Nobody here">There are no people you’re responsible for.</Empty>}
    </section>
  </>)
}
