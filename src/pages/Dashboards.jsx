import { useState } from 'react'
import { MOOD, PLANS, RAG_LABEL, fmt, tenure, today, byRelevance } from '../lib.js'
import { useApp, OrgTag, Pill, Empty, BlockLink, link } from '../ui.jsx'
import Capacity from './Capacity.jsx'
import { ItemDialog, DueOrNote } from './ITPlan.jsx'

// Dashboards for managers, product owners and chapter leads.
// Each shows only the blocks and people the viewer is responsible for.
const SUBTABS = [['capacity', 'Capacity'], ['team', 'Team'], ['work', 'Work items']]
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
      <nav className="subtabs" aria-label="Dashboards">
        {SUBTABS.map(([k, l]) => <a key={k} href={link('dashboards/' + k)} aria-current={tab === k ? 'page' : undefined}>{l}</a>)}
      </nav>
    </section>
    {tab === 'capacity' && <Capacity scope={scope} filter={filter} />}
    {tab === 'team' && <Team scope={scope} filter={filter} />}
    {tab === 'work' && <Work scope={scope} filter={filter} />}
  </>)
}

// People you're responsible for: where they work, how long, how they feel
function Team({ scope, filter }) {
  const d = useApp()
  const [q, setQ] = useState('')
  const bname = id => d.blocks.find(b => b.id === id)?.name
  const cname = id => d.chapters.find(c => c.id === id)?.name
  const list = scope.people.filter(p => p.active && (!q || (p.name + ' ' + (p.title || '')).toLowerCase().includes(q.toLowerCase()))).sort(byRelevance(d.rel, 'person'))
  const det = p => d.details[p.id] || {}
  const moods = list.map(p => det(p).mood).filter(Boolean)
  const low = list.filter(p => det(p).mood && det(p).mood <= 2)
  const t = today()
  const leaving = list.filter(p => det(p).end_date && det(p).end_date >= t && det(p).end_date <= inDays(91))
  const noLogin = list.filter(p => !p.user_id)
  return (<>
    <section className="band hero">
      <div className="figs">
        <div><div className="big">{list.length}</div><span>people</span></div>
        <div className="fig"><b>{moods.length ? (moods.reduce((a, b) => a + b, 0) / moods.length).toFixed(1) : '—'}</b><span>average mood (1–5)</span></div>
        <div className="fig"><b>{low.length}</b><span>low or strained mood</span></div>
        <div className="fig"><b>{leaving.length}</b><span>leaving within 3 months</span></div>
        <div className="fig"><b>{noLogin.length}</b><span>without a login</span></div>
      </div>
    </section>
    {filter}
    <section className="band">
      <div className="bar"><input className="grow" type="search" placeholder="Search name or title" aria-label="Search people" value={q} onChange={e => setQ(e.target.value)} /></div>
      {list.length ? (
        <div className="scroll"><table className="stack">
          <thead><tr><th>Name</th><th>Organisation</th><th>Blocks</th><th>Chapters</th><th className="num">At account</th><th>Mood</th><th>Leaves</th></tr></thead>
          <tbody>{list.map(p => {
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
  return (<>
    <section className="band hero">
      <div className="figs">
        <div><div className="big">{open_.length}</div><span>open items in your blocks</span></div>
        <div className="fig"><b>{over.length}</b><span>overdue</span></div>
        <div className="fig"><b>{near.length}</b><span>due within 3 months</span></div>
        <div className="fig"><b>{red.length}</b><span>rated red</span></div>
        <div className="fig"><b>{unrated.length}</b><span>not rated yet</span></div>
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

      <h2 className="mt">Needs attention</h2>
      <p className="note">Overdue, rated red, or due within 3 months — and not finished.</p>
      {attention.length ? (
        <div className="scroll"><table className="stack">
          <thead><tr><th>Due</th><th>Item</th><th>Plan</th><th>Block</th><th>Rating</th></tr></thead>
          <tbody>{attention.map(({ a, i, b }) => (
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
