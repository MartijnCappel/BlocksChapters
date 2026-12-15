import { Fragment, useEffect, useRef, useState } from 'react'
import { supabase, IT_TYPES, IT_TYPE_LABEL, IMPACT, IMPACT_RM, PRIORITY, PRIORITY_IT, BLOCK_CODES, RAG_LABEL, PLANS, fmt, today, byRelevance } from '../lib.js'
import { useApp, Dialog, Empty, Impact, Rag, RagPicker, link, BlockLink } from '../ui.jsx'

const IMPACT_ORDER = Object.fromEntries(IMPACT.map((v, i) => [v, i]))
const PRIO_ORDER = { 0: 0, 1: 1, 2: 2, 3: 3 }
const prioList = plan => plan === 'roadmap' ? PRIORITY : PRIORITY_IT
export const Priority = ({ v, plan = 'roadmap' }) => v
  ? <span className={'prio ' + (plan === 'roadmap' ? 'p' : 'h') + v} title={prioList(plan).find(p => p[0] === v)?.[1]}>{v}</span>
  : <span className="prio none" title="No priority">–</span>
// The block's short status for an IT Plan item (?, Y, N, C, P17/P20 ...)
function CodeInput({ value, can, onSave }) {
  const [v, setV] = useState(value || '')
  useEffect(() => setV(value || ''), [value])
  if (!can) return value ? <span className="codebox ro" title="Status for this block">{value}</span> : null
  return (
    <span className="codebox">
      <input value={v} maxLength={20} list="block-codes" aria-label="Status for this block" placeholder="Status"
        onChange={e => setV(e.target.value)} onBlur={() => (v.trim() || null) !== (value || null) && onSave(v.trim() || null)} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} />
      <datalist id="block-codes">{BLOCK_CODES.map(c => <option key={c} value={c} />)}</datalist>
    </span>
  )
}

// Due date, or a text such as 'Unknown/TBD' or 'Periodic' when there is no date
export const DueOrNote = ({ i, done }) => i.due_date ? <Due due={i.due_date} done={done} /> : <span className="due none">{i.due_note || 'No due date'}</span>
// Block chip as in the sheet: block's own RAG dot, name and status code
const BlockChip = ({ name, a, lead }) => (
  <span className={'blk' + (lead ? ' lead' : '')} title={`${name}: ${a.rag ? RAG_LABEL[a.rag] : 'not rated'}${a.code ? ' · status ' + a.code : ''}${a.note ? ' — ' + a.note : ''}`}>
    <i className={'rag ' + (a.rag || '')} />{name}{a.code && <b className={'code c' + a.code.replace(/[^A-Za-z?]/g, '').replace('?', 'Q')}>{a.code}</b>}
  </span>
)
const inDays = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)
// Red when overdue, amber within 3 months, green when further away
const dueState = due => !due ? '' : due < today() ? 'over' : due <= inDays(91) ? 'near' : 'far'
const DUE_TITLE = { over: 'Overdue', near: 'Due within 3 months', far: 'Due in more than 3 months' }
export const Due = ({ due, done }) => due
  ? <span className={'due ' + (done ? 'done' : dueState(due))} title={done ? 'Finished' : DUE_TITLE[dueState(due)]}>{fmt(due)}</span>
  : <span className="due none">No due date</span>

const ratingText = l => {
  const what = l.block_id == null ? 'Overall RAG' : 'Rating'
  if (l.rag === 'Black') return l.block_id == null ? 'Overall RAG set to finished' : 'Marked as finished'
  return l.rag ? `${what} set to ${l.rag.toLowerCase()}` : `${what} removed`
}
export const when = ts => ts ? fmt(ts.slice(0, 10)) : ''

function useItPlan() {
  const d = useApp()
  const rate = (item_id, block_id, rag) =>
    d.run(supabase.from('it_item_blocks').update({ rag }).match({ item_id, block_id }).select('item_id'), 'Rating saved.', { expectRows: true })
  const setCode = (item_id, block_id, code) =>
    d.run(supabase.from('it_item_blocks').update({ code }).match({ item_id, block_id }).select('item_id'), 'Status saved.', { expectRows: true })
  const addNote = (item_id, block_id, note) =>
    d.run(supabase.from('it_item_log').insert({ item_id, block_id, kind: 'note', note }), 'Note added.')
  const nameOf = pid => d.people.find(p => p.id === pid)?.name || '—'
  return { d, rate, addNote, setCode, nameOf }
}

// ---------------------------------------------------------------- overview tab
// Overview tab for a plan: IT Plan (plan = 'it') or Strategic Roadmap (plan = 'roadmap')
const OVERVIEW = {
  it: { lede: 'IT Plan: lifecycle management, keep-the-lights-on and technical debt, assigned to blocks. Each block rates its own items and keeps notes.', count: 'IT Plan items', search: 'Search items' },
  roadmap: { lede: 'Strategic Roadmap: the strategic items of the value domain, assigned to blocks. Each block rates its own items and keeps notes.', count: 'roadmap items', search: 'Search roadmap items' },
}
export default function ITPlan() { return <PlanOverview plan="it" /> }
export function RoadmapTab() { return <PlanOverview plan="roadmap" /> }

function PlanOverview({ plan }) {
  const { d } = useItPlan()
  const T = OVERVIEW[plan]
  const [q, setQ] = useState('')
  const [type, setType] = useState('')
  const [blockF, setBlockF] = useState('')
  const [themeF, setThemeF] = useState('')
  const [prioF, setPrioF] = useState('')
  const road = plan === 'roadmap'
  const sheet = plan === 'roadmap' || plan === 'it'
  const [open, setOpen] = useState(null)
  const blocks = [...d.blocks].sort(byRelevance(d.rel, 'block'))
  const itItems = d.items.filter(i => i.plan === plan)
  const itIds = new Set(itItems.map(i => i.id))
  const asg = iid => d.itb.filter(a => a.item_id === iid)
  const themes = [...new Set(itItems.map(i => i.theme).filter(Boolean))].sort()
  const list = itItems.filter(i => (!type || i.type === type)
    && (!q || [i.title, i.outcome, i.theme, i.exec_owner, i.impacted_note].join(' ').toLowerCase().includes(q.toLowerCase()))
    && (!blockF || asg(i.id).some(a => a.block_id === blockF) || i.leading_block_id === blockF)
    && (!themeF || (i.theme || '') === themeF) && (!prioF || i.priority === prioF))
  const hasType = itItems.some(i => i.type)
  const dated = list.filter(i => i.due_date).sort((a, b) => a.due_date.localeCompare(b.due_date) || (IMPACT_ORDER[b.impact] ?? -1) - (IMPACT_ORDER[a.impact] ?? -1))
  const undated = list.filter(i => !i.due_date).sort((a, b) => (IMPACT_ORDER[b.impact] ?? -1) - (IMPACT_ORDER[a.impact] ?? -1))
  const all = d.itb.filter(a => itIds.has(a.item_id))
  // An item every block has marked finished is no longer overdue
  const finished = i => road ? i.rag === 'Black' : (() => { const a = asg(i.id); return a.length > 0 && a.every(x => x.rag === 'Black') })()
  const open_ = itItems.filter(i => !finished(i))
  const overdue = open_.filter(i => dueState(i.due_date) === 'over').length
  const near = open_.filter(i => dueState(i.due_date) === 'near').length
  const count = (rows, r) => rows.filter(a => a.rag === r).length
  const who = (iid, bid) => { const n = d.assignees.filter(a => a.item_id === iid && a.block_id === bid).map(a => d.people.find(p => p.id === a.person_id)?.name).filter(Boolean); return n.length ? ' · ' + n.join(', ') : '' }

  const row = i => {
    const a = asg(i.id)
    const mine = a.some(x => d.rel.block(x.block_id))
    return (
      <tr key={i.id} className={'click' + (mine ? ' mine' : '')} tabIndex={0} onClick={() => setOpen(i)} onKeyDown={e => e.key === 'Enter' && setOpen(i)}>
        <td className="nowrap"><Due due={i.due_date} done={finished(i)} /></td>
        <td><b>{i.title}</b>{plan === 'it' && <><br /><span className="note">{IT_TYPE_LABEL[i.type]}</span></>}{plan !== 'it' && i.description && <><br /><span className="note">{i.description}</span></>}</td>
        <td className="center"><Impact v={i.impact} /></td>
        {blocks.map(b => {
          const x = a.find(y => y.block_id === b.id)
          return <td key={b.id} className="center cell">{x ? <span className={'rag ' + (x.rag || '')} title={`${b.name}: ${x.rag ? RAG_LABEL[x.rag] : 'not rated'}${x.note ? ' — ' + x.note : ''}${who(i.id, b.id)}`} /> : <span className="na" aria-label="not assigned">·</span>}</td>
        })}
      </tr>
    )
  }

  return (<>
    <section className="band hero">
      <p className="lede">{T.lede}</p>
      <div className="figs">
        <div><div className="big">{itItems.length}</div><span>{T.count}</span></div>
        <div className="fig"><b>{overdue} · {near}</b><span>overdue · due within 3 months</span></div>
        {road ? <>
          <div className="fig"><b>{count(itItems, 'Green')} · {count(itItems, 'Amber')} · {count(itItems, 'Red')}</b><span>green · amber · red (overall RAG)</span></div>
          <div className="fig"><b>{count(itItems, 'Black')}</b><span>finished</span></div>
          <div className="fig"><b>{itItems.filter(i => !i.rag).length}</b><span>no RAG yet</span></div>
        </> : <>
          <div className="fig"><b>{count(all, 'Green')} · {count(all, 'Amber')} · {count(all, 'Red')}</b><span>green · amber · red ratings</span></div>
          <div className="fig"><b>{count(all, 'Black')}</b><span>finished</span></div>
          <div className="fig"><b>{all.filter(a => !a.rag).length}</b><span>not rated yet</span></div>
        </>}
      </div>
    </section>

    <section className="band">
      <h2>RAG status per block</h2>
      <div className="blockrag">
        {blocks.map(b => {
          const rows = all.filter(a => a.block_id === b.id)
          return (
            <BlockLink key={b.id} id={b.id} className={'brag' + (d.rel.block(b.id) ? ' mine' : '')}>
              <span className="ch"><Rag rag={b.rag} /><b>{b.name}</b></span>
              <span className="tally">
                {['Green', 'Amber', 'Red', 'Black'].map(r => <span key={r} title={RAG_LABEL[r]}><i className={'rag ' + r} />{count(rows, r)}</span>)}
                <span><i className="rag" />{rows.filter(a => !a.rag).length}</span>
              </span>
              <span className="note">{rows.length} items · block status {b.rag?.toLowerCase()}{b.in_control ? ', in control' : ', not in control'}</span>
            </BlockLink>
          )
        })}
      </div>

      <div className="bar mt">
        <input className="grow" type="search" placeholder={T.search} aria-label={T.search} value={q} onChange={e => setQ(e.target.value)} />
        {plan === 'it' && hasType && <select aria-label="Type" value={type} onChange={e => setType(e.target.value)}><option value="">All types</option>{IT_TYPES.map(x => <option key={x} value={x}>{IT_TYPE_LABEL[x]}</option>)}</select>}
        {sheet && <select aria-label={road ? 'Strategic theme' : 'Overall topic'} value={themeF} onChange={e => setThemeF(e.target.value)}><option value="">{road ? 'All themes' : 'All topics'}</option>{themes.map(t => <option key={t}>{t}</option>)}</select>}
        {sheet && <select aria-label="Priority" value={prioF} onChange={e => setPrioF(e.target.value)}><option value="">All priorities</option>{prioList(plan).map(([k, l]) => <option key={k} value={k}>{k} · {l}</option>)}</select>}
        <select aria-label="Block" value={blockF} onChange={e => setBlockF(e.target.value)}><option value="">All blocks</option>{blocks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
        {d.perms.assignAnyBlock(plan) && <button className="btn" onClick={() => setOpen('new')}>New item</button>}
      </div>
      <div className="legend">
        {plan === 'roadmap' && <span>Priority 0–3 · Impact S / M / H</span>}
        {plan === 'it' && <span>Priority: H high · M medium · L low</span>}
        {plan === 'it' && <span>Block status: ? to check · Y yes · N no · C … (as in the sheet)</span>}
        <span><i className="rag Green" />Green</span><span><i className="rag Amber" />Amber</span><span><i className="rag Red" />Red</span><span><i className="rag Black" />Finished</span><span><i className="rag" />Not rated</span><span>· not assigned</span>
        <span>Due: <b className="due over">overdue</b> · <b className="due near">within 3 months</b> · <b className="due far">later</b></span>
        <span>Click an item for its history</span>
      </div>

      {sheet && list.length ? <SheetTable plan={plan} list={list} blocks={blocks} finished={finished} onOpen={setOpen} /> : list.length ? (
        <div className="scroll"><table className="matrix">
          <thead><tr><th>Due</th><th>Item</th><th className="center">Impact</th>
            {blocks.map(b => <th key={b.id} className="center bh"><span className="ch"><Rag rag={b.rag} />{b.name}</span></th>)}</tr></thead>
          <tbody>
            {dated.length > 0 && <tr className="group"><td colSpan={3 + blocks.length}>With a due date · {dated.length}</td></tr>}
            {dated.map(row)}
            {undated.length > 0 && <tr className="group"><td colSpan={3 + blocks.length}>No due date · {undated.length}</td></tr>}
            {undated.map(row)}
          </tbody>
        </table></div>
      ) : <Empty title="No items">{itItems.length ? 'No items match these filters.' : 'Create the first IT Plan item and assign it to one or more blocks.'}</Empty>}
    </section>
    {open === 'new' && <ItemForm plan={plan} onClose={() => setOpen(null)} />}
    {open && open !== 'new' && <ItemDialog item={open} onClose={() => setOpen(null)} />}
  </>)
}

// Overview laid out like the sheets: Strategic Roadmap grouped by Strategic Theme, IT Plan by Overall topic.
// Every column header opens a menu to sort on that column (choose again to reverse) and to filter on its values.
const PRIO_IT_ORDER = { H: 0, M: 1, L: 2 }
const DUE_GROUP = { over: 'Overdue', near: 'Within 3 months', far: 'Later' }
const EMPTY = '(empty)'
const cmp = (a, b) => a == null && b == null ? 0 : a == null ? 1 : b == null ? -1
  : typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' })

function sheetColumns(plan, d, finished) {
  const road = plan === 'roadmap'
  const po = road ? PRIO_ORDER : PRIO_IT_ORDER
  const bname = id => d.blocks.find(b => b.id === id)?.name
  const pos = Object.fromEntries(d.blocks.map((b, i) => [b.name, i]))
  const blocksOf = i => d.itb.filter(x => x.item_id === i.id).map(x => bname(x.block_id)).filter(Boolean)
  const due = {
    key: 'due', label: 'Due date',
    values: i => [i.due_date ? (finished(i) ? 'Finished' : DUE_GROUP[dueState(i.due_date)]) : (i.due_note || 'No due date')],
    order: ['Overdue', 'Within 3 months', 'Later', 'Finished'],
    sort: i => i.due_date || (i.due_note ? '9999 ' + i.due_note : null),
  }
  const prio = { key: 'priority', label: 'Priority', center: true, values: i => [i.priority || EMPTY], order: Object.keys(po), sort: i => po[i.priority] ?? null }
  const text = (key, label, get) => ({ key, label, values: i => [get(i) || EMPTY], sort: i => get(i) || null })
  const blocks = (key, label) => ({
    key, label, values: i => { const b = blocksOf(i); return b.length ? b : ['No block'] },
    order: [...d.blocks].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name)).map(b => b.name),
    sort: i => blocksOf(i).length || null,
  })
  const theme = text('theme', road ? 'Strategic theme' : 'Overall topic', i => i.theme)
  return road ? [
    text('title', 'Sub-topic', i => i.title), text('outcome', 'Outcome', i => i.outcome),
    { ...text('lead', 'Leading block', i => bname(i.leading_block_id)), sort: i => i.leading_block_id ? pos[bname(i.leading_block_id)] : null },
    text('exec', 'Executive owner', i => i.exec_owner), prio,
    { key: 'impact', label: 'Impact', center: true, values: i => [i.impact || EMPTY], sort: i => i.impact ? ({ S: 0, M: 1, H: 2 })[i.impact.split('/').pop()] + i.impact.length / 10 : null },
    due,
    { key: 'rag', label: 'RAG', center: true, values: i => [i.rag ? RAG_LABEL[i.rag] : 'No RAG yet'], order: ['Green', 'Amber', 'Red', 'Finished', 'No RAG yet'].map(r => RAG_LABEL[r] || r), sort: i => i.rag ? ['Red', 'Amber', 'Green', 'Black'].indexOf(i.rag) : null },
    blocks('blocks', 'Impacted teams'), theme,
  ] : [
    text('title', 'Item', i => i.title), text('description', 'General information', i => i.description),
    text('platform', 'Platform', i => i.platform), prio, due, blocks('blocks', 'Blocks affected'), theme,
  ]
}

// Header menu: sort on this column (again = reverse) and tick the values to show
function ColumnMenu({ col, rows, sort, filter, onSort, onClearSort, onFilter, onClose, anchor }) {
  const ref = useRef(null)
  const [q, setQ] = useState('')
  useEffect(() => {
    const away = e => { if (ref.current && !ref.current.contains(e.target) && !anchor.contains(e.target)) onClose() }
    const esc = e => e.key === 'Escape' && (onClose(), anchor.focus())
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc) }
  }, [onClose, anchor])
  const counts = new Map()
  for (const i of rows) for (const v of new Set(col.values(i))) counts.set(v, (counts.get(v) || 0) + 1)
  const rank = v => { const k = col.order?.indexOf(v) ?? -1; return k < 0 ? 999 : k }
  const all = [...counts.keys()].sort((a, b) => (a === EMPTY) - (b === EMPTY) || rank(a) - rank(b) || cmp(a, b))
  const shown = all.filter(v => !q || v.toLowerCase().includes(q.toLowerCase()))
  const on = v => !filter || filter.has(v)
  const toggle = v => { const n = new Set(filter || all); n.has(v) ? n.delete(v) : n.add(v); onFilter(n.size === all.length ? null : n) }
  const only = v => onFilter(new Set([v]))
  const r = anchor.getBoundingClientRect()
  const left = Math.max(8, Math.min(r.left, window.innerWidth - 300))
  const active = sort?.key === col.key
  return (
    <div ref={ref} className="colmenu" role="dialog" aria-label={col.label + ' sort and filter'} style={{ top: r.bottom + 4, left }}>
      <button type="button" className="sortbtn" onClick={onSort} autoFocus>
        {active ? (sort.dir === 1 ? '↓ Reverse sort (Z → A)' : '↑ Reverse sort (A → Z)') : '↑ Sort on ' + col.label.toLowerCase()}
      </button>
      {active && <button type="button" className="link" onClick={onClearSort}>Back to default order</button>}
      <hr />
      <div className="cm-head"><b>Filter</b><span className="grow" />
        <button type="button" className="link" onClick={() => onFilter(null)} disabled={!filter}>All</button>
        <button type="button" className="link" onClick={() => onFilter(new Set())}>None</button></div>
      {all.length > 8 && <input type="search" placeholder="Search values" aria-label="Search values" value={q} onChange={e => setQ(e.target.value)} />}
      <ul>
        {shown.map(v => (
          <li key={v}><label><input type="checkbox" checked={on(v)} onChange={() => toggle(v)} /> <span className="grow">{v}</span><span className="note">{counts.get(v)}</span></label>
            <button type="button" className="link only" onClick={() => only(v)} title={'Show only ' + v}>only</button></li>
        ))}
        {!shown.length && <li className="note">No values</li>}
      </ul>
    </div>
  )
}

function SheetTable({ plan, list, blocks, finished, onOpen }) {
  const d = useApp()
  const road = plan === 'roadmap'
  const none = road ? 'No theme' : 'No topic'
  const cols = sheetColumns(plan, d, finished)
  const [sort, setSort] = useState(null)          // { key, dir: 1 | -1 }
  const [filters, setFilters] = useState({})      // key -> Set of values shown
  const [menu, setMenu] = useState(null)          // { key, anchor }
  useEffect(() => { setSort(null); setFilters({}); setMenu(null) }, [plan])
  const passes = (i, skip) => cols.every(c => c.key === skip || !filters[c.key] || c.values(i).some(v => filters[c.key].has(v)))
  const rows = list.filter(i => passes(i))
  const active = cols.filter(c => filters[c.key])
  const po = road ? PRIO_ORDER : PRIO_IT_ORDER
  const defaultOrder = (a, b) => (po[a.priority] ?? 9) - (po[b.priority] ?? 9) || (a.due_date || '9').localeCompare(b.due_date || '9')
  const scol = sort && cols.find(c => c.key === sort.key)
  const sorted = scol ? [...rows].sort((a, b) => {
    const x = scol.sort(a), y = scol.sort(b)
    if (x == null || y == null) return cmp(x, y)   // empty values always last
    return sort.dir * cmp(x, y) || defaultOrder(a, b)
  }) : null
  const groups = {}
  if (!sorted) for (const i of rows) (groups[i.theme || none] ||= []).push(i)
  const order = Object.keys(groups).sort((a, b) => (a === none) - (b === none) || a.localeCompare(b))
  const bname = id => d.blocks.find(b => b.id === id)?.name
  // chips follow the blocks' own order (OP1, OP2A, ...), not the relevance order of the columns
  const blockOrder = Object.fromEntries(d.blocks.map((b, i) => [b.id, i]))
  const shownCols = cols.filter(c => c.key !== 'theme')
  const width = shownCols.length
  const header = c => {
    const s = sort?.key === c.key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''
    const f = !!filters[c.key]
    return (
      <th key={c.key} className={(c.center ? 'center ' : '') + 'colh' + (f || s ? ' on' : '')} aria-sort={s ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
        <button type="button" aria-haspopup="dialog" aria-expanded={menu?.key === c.key}
          onClick={e => setMenu(menu?.key === c.key ? null : { key: c.key, anchor: e.currentTarget })}>
          {c.label}{s}<span className={'funnel' + (f ? ' on' : '')} aria-hidden="true">▾</span>{f && <span className="sr">(filtered)</span>}
        </button>
      </th>
    )
  }
  const mcol = menu && cols.find(c => c.key === menu.key)
  const cells = i => {
    const a = d.itb.filter(x => x.item_id === i.id).sort((x, y) => blockOrder[x.block_id] - blockOrder[y.block_id])
    return !road ? <>
      <td data-l="Item"><b>{i.title}</b>{i.type && <div className="note">{IT_TYPE_LABEL[i.type]}</div>}{sorted && i.theme && <div className="note">{i.theme}</div>}</td>
      <td data-l="General information">{i.description || '—'}</td>
      <td data-l="Platform">{i.platform || '—'}</td>
      <td data-l="Priority" className="center"><Priority v={i.priority} plan="it" /></td>
      <td data-l="Due date" className="nowrap"><DueOrNote i={i} done={finished(i)} /></td>
      <td data-l="Blocks affected">
        <span className="blks">{a.map(x => <BlockChip key={x.block_id} name={bname(x.block_id)} a={x} />)}</span>
        {i.impacted_note && <div className="note impacted-note">{i.impacted_note}</div>}
        {!a.length && !i.impacted_note && '—'}
      </td>
    </> : <>
      <td data-l="Sub-topic"><b>{i.title}</b>{sorted && i.theme && <div className="note">{i.theme}</div>}</td>
      <td data-l="Outcome">{i.outcome || '—'}</td>
      <td data-l="Leading block">{i.leading_block_id ? <span className="blk lead">{bname(i.leading_block_id)}</span> : '—'}</td>
      <td data-l="Executive owner">{i.exec_owner || '—'}</td>
      <td data-l="Priority" className="center"><Priority v={i.priority} /></td>
      <td data-l="Impact" className="center"><Impact v={i.impact} /></td>
      <td data-l="Due date" className="nowrap"><DueOrNote i={i} done={finished(i)} /></td>
      <td data-l="RAG" className="center"><span className={'rag big-dot ' + (i.rag || '')} title={i.rag ? RAG_LABEL[i.rag] : 'No RAG yet'} /></td>
      <td data-l="Impacted teams">
        <span className="blks">{a.map(x => <span key={x.block_id} className="blk" title={`${bname(x.block_id)}: ${x.rag ? RAG_LABEL[x.rag] : 'not rated'}${x.note ? ' — ' + x.note : ''}`}><i className={'rag ' + (x.rag || '')} />{bname(x.block_id)}</span>)}</span>
        {i.impacted_note && <div className="note impacted-note">{i.impacted_note}</div>}
        {!a.length && !i.impacted_note && '—'}
      </td>
    </>
  }
  const row = i => {
    const mine = d.itb.some(x => x.item_id === i.id && d.rel.block(x.block_id)) || (i.leading_block_id && d.rel.block(i.leading_block_id))
    return <tr key={i.id} className={'click' + (mine ? ' mine' : '')} tabIndex={0} onClick={() => onOpen(i)} onKeyDown={e => e.key === 'Enter' && onOpen(i)}>{cells(i)}</tr>
  }
  const themeCol = cols.find(c => c.key === 'theme')
  return (<>
    {(active.length > 0 || sort) && <div className="colstate">
      {sort && <span className="pill">Sorted on {scol.label.toLowerCase()} {sort.dir === 1 ? '▲' : '▼'} <button type="button" className="x" aria-label="Clear sort" onClick={() => setSort(null)}>×</button></span>}
      {active.map(c => <span key={c.key} className="pill">{c.label}: {[...filters[c.key]].join(', ') || 'none'} <button type="button" className="x" aria-label={'Clear filter ' + c.label} onClick={() => setFilters(f => { const n = { ...f }; delete n[c.key]; return n })}>×</button></span>)}
      <span className="note">{rows.length} of {list.length} items</span>
      <button type="button" className="link" onClick={() => { setSort(null); setFilters({}) }}>Clear all</button>
    </div>}
    <div className="scroll"><table className="roadmap">
      <thead><tr>{shownCols.map(header)}</tr></thead>
      <tbody>
        {sorted ? sorted.map(row) : order.map(theme => (<Fragment key={theme}>
          <tr className="group theme"><td colSpan={width}>
            <button type="button" className="themeh" onClick={e => setMenu(menu?.key === 'theme' ? null : { key: 'theme', anchor: e.currentTarget })} title={'Sort or filter on ' + themeCol.label.toLowerCase()}>{theme} · {groups[theme].length}</button>
          </td></tr>
          {groups[theme].sort(defaultOrder).map(row)}
        </Fragment>))}
        {!rows.length && <tr><td colSpan={width} className="note">No items match these column filters.</td></tr>}
      </tbody>
    </table></div>
    {mcol && <ColumnMenu col={mcol} anchor={menu.anchor} rows={list.filter(i => passes(i, mcol.key))} sort={sort} filter={filters[mcol.key]}
      onSort={() => setSort(sort?.key === mcol.key ? { key: mcol.key, dir: -sort.dir } : { key: mcol.key, dir: 1 })}
      onClearSort={() => setSort(null)}
      onFilter={set => setFilters(f => { const n = { ...f }; if (set) n[mcol.key] = set; else delete n[mcol.key]; return n })}
      onClose={() => setMenu(null)} />}
  </>)
}

// ---------------------------------------------------------------- item: status per block and history
export function ItemDialog({ item: initial, onClose, blockId }) {
  const { d, rate, addNote, setCode, nameOf } = useItPlan()
  const [editing, setEditing] = useState(false)
  const [only, setOnly] = useState(blockId || '')
  const item = d.items.find(i => i.id === initial.id) || initial
  if (editing) return <ItemForm item={item} onClose={() => setEditing(false)} onDeleted={onClose} />
  const pos = Object.fromEntries(d.blocks.map((b, i) => [b.id, i]))
  const asg = d.itb.filter(a => a.item_id === item.id).sort((x, y) => (pos[x.block_id] ?? 99) - (pos[y.block_id] ?? 99))
  const bname = id => d.blocks.find(b => b.id === id)?.name || 'Removed block'
  const log = d.itlog.filter(l => l.item_id === item.id && (!only || l.block_id === only || l.block_id == null)).slice().reverse()
  const strategic = item.plan === 'roadmap'
  const setOverall = rag => d.run(supabase.from('it_items').update({ rag }).eq('id', item.id).select('id'), 'Overall RAG saved.', { expectRows: true })
  return (
    <Dialog title={item.title} onClose={onClose}>
      {strategic ? (<>
        <div className="chips">{item.theme && <span className="pill">{item.theme}</span>}<span className="grow" />
          {d.perms.editItem(item) && <button className="btn ghost sm" onClick={() => setEditing(true)}>Edit item</button>}</div>
        <dl className="kv facts">
          <dt>Outcome</dt><dd>{item.outcome || '—'}</dd>
          <dt>Leading block</dt><dd>{item.leading_block_id ? bname(item.leading_block_id) : '—'}</dd>
          <dt>Executive owner</dt><dd>{item.exec_owner || '—'}</dd>
          <dt>Priority</dt><dd><Priority v={item.priority} /></dd>
          <dt>Impact</dt><dd><Impact v={item.impact} /></dd>
          <dt>Due date</dt><dd><DueOrNote i={item} done={item.rag === 'Black'} /></dd>
          <dt>Impacted teams</dt><dd>{asg.map(a => bname(a.block_id)).join(', ') || '—'}{item.impacted_note ? (asg.length ? ' · ' : '') + item.impacted_note : ''}</dd>
          <dt>RAG</dt><dd className="ragline"><RagPicker value={item.rag} disabled={!d.perms.editItem(item)} label="Overall RAG" onPick={setOverall} /> <span className="note">{item.rag ? RAG_LABEL[item.rag] : 'not set'} · overall status of this item</span></dd>
        </dl>
      </>) : item.plan === 'it' ? (<>
        <div className="chips">{item.theme && <span className="pill">{item.theme}</span>}{item.type && <span className="note">{IT_TYPE_LABEL[item.type]}</span>}{item.impact && <Impact v={item.impact} />}<span className="grow" />
          {d.perms.editItem(item) && <button className="btn ghost sm" onClick={() => setEditing(true)}>Edit item</button>}</div>
        <dl className="kv facts">
          <dt>General information</dt><dd>{item.description || '—'}</dd>
          <dt>Platform</dt><dd>{item.platform || '—'}</dd>
          <dt>Priority</dt><dd><Priority v={item.priority} plan="it" /> {PRIORITY_IT.find(p => p[0] === item.priority)?.[1] || ''}</dd>
          <dt>Due date</dt><dd><DueOrNote i={item} /></dd>
          <dt>Blocks affected</dt><dd><span className="blks">{asg.map(a => <BlockChip key={a.block_id} name={bname(a.block_id)} a={a} />)}</span>{item.impacted_note && <div className="note">{item.impacted_note}</div>}{!asg.length && !item.impacted_note && '—'}</dd>
        </dl>
      </>) : (
      <p className="chips"><Impact v={item.impact} /> <span>{item.plan === 'it' ? IT_TYPE_LABEL[item.type] : PLANS[item.plan].title}</span> · <span>{item.plan === 'it' ? 'Due' : 'Date'} <Due due={item.due_date} /></span>
        {d.perms.editItem(item) && <><span className="grow" /><button className="btn ghost sm" onClick={() => setEditing(true)}>Edit item</button></>}</p>)}
      {item.description && item.plan !== 'it' && <p>{item.description}</p>}

      <section className="sec"><h3>{strategic ? 'Per impacted block' : item.plan === 'it' ? 'Per affected block' : 'Now per block'}</h3>
        {!asg.length && <p className="empty">No blocks linked yet.</p>}
        {asg.map(a => {
          const can = d.perms.rateItem(a.block_id)
          return (
            <div className="itrow" key={a.block_id}>
              <RagPicker value={a.rag} disabled={!can} label={bname(a.block_id)} onPick={r => rate(item.id, a.block_id, r)} />
              <div className="itmain">
                <BlockLink id={a.block_id} onClick={onClose}><b>{bname(a.block_id)}</b></BlockLink>
                {item.plan === 'it' && <CodeInput value={a.code} can={can} onSave={c => setCode(item.id, a.block_id, c)} />}
                <Assignees itemId={item.id} blockId={a.block_id} can={can} />
                <LatestNote a={a} />
                {can && <NoteForm onAdd={note => addNote(item.id, a.block_id, note)} />}
              </div>
            </div>
          )
        })}
      </section>

      <section className="sec"><h3>History <span className="n">{log.length}</span>
        {asg.length > 1 && <><span className="grow" /><select aria-label="Show history of" value={only} onChange={e => setOnly(e.target.value)}>
          <option value="">All blocks</option>{asg.map(a => <option key={a.block_id} value={a.block_id}>{bname(a.block_id)}</option>)}</select></>}
      </h3>
        {log.length ? <ul className="timeline">{log.map(l => (
          <li key={l.id}>
            <span className={'rag ' + (l.rag || '')} />
            <div>
              <div className="tl-head"><b>{when(l.created_at)}</b>{l.block_id == null ? <span> · Overall</span> : !only && <span> · {bname(l.block_id)}</span>}<span className="note"> · {nameOf(l.author_id)}</span></div>
              {l.kind === 'note' ? <div>{l.note}</div> : (l.kind === 'assign' || l.kind === 'code') ? <div className="note">{l.note}</div> : <div className="note">{ratingText(l)}</div>}
            </div>
          </li>
        ))}</ul> : <p className="empty">No notes or rating changes yet.</p>}
      </section>
    </Dialog>
  )
}

// People from the block assigned to this item; whoever keeps the block's items can change it
const initials = n => n.split(/\s+/).filter(Boolean).map(w => w[0]).filter(c => c === c.toUpperCase()).slice(0, 2).join('')
export function Assignees({ itemId, blockId, can }) {
  const d = useApp()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = e => { if (!ref.current?.contains(e.target)) setOpen(false) }
    const esc = e => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])
  const cur = d.assignees.filter(a => a.item_id === itemId && a.block_id === blockId)
  const person = id => d.people.find(p => p.id === id)
  const memberIds = [...new Set(d.bm.filter(m => m.block_id === blockId).map(m => m.person_id))]
  const members = memberIds.map(person).filter(p => p && p.active).sort((a, b) => a.name.localeCompare(b.name))
  const toggle = (pid, on) => on
    ? d.run(supabase.from('it_item_assignees').insert({ item_id: itemId, block_id: blockId, person_id: pid }), `${person(pid)?.name} assigned.`)
    : d.run(supabase.from('it_item_assignees').delete().match({ item_id: itemId, block_id: blockId, person_id: pid }), `${person(pid)?.name} no longer assigned.`)
  if (!cur.length && !can) return null
  return (
    <div className="assignees" ref={ref}>
      {cur.map(a => { const p = person(a.person_id); return p && (
        <a key={a.person_id} className="pchip" href={link('people/' + p.id)} title={p.name + (p.title ? ' · ' + p.title : '')}><i>{initials(p.name)}</i>{p.name.split(' ')[0]}</a>
      ) })}
      {can && <button type="button" className="pchip add" aria-expanded={open} onClick={() => setOpen(o => !o)}>{cur.length ? 'Change' : '+ Assign people'}</button>}
      {open && (
        <div className="pmenu" role="menu" aria-label="Assign people from this block">
          <div className="note">People in this block</div>
          {members.map(p => {
            const on = cur.some(a => a.person_id === p.id)
            return <label key={p.id} className="pmenu-row"><input type="checkbox" checked={on} onChange={e => toggle(p.id, e.target.checked)} /><i>{initials(p.name)}</i><span>{p.name}<small>{p.title || p.func}</small></span></label>
          })}
          {!members.length && <p className="empty">Nobody in this block yet.</p>}
        </div>
      )}
    </div>
  )
}

// The latest note stays visible until a newer one is added
function LatestNote({ a }) {
  const d = useApp()
  if (!a.note) return <div className="latest none">No note yet</div>
  const entry = d.itlog.filter(l => l.item_id === a.item_id && l.block_id === a.block_id && l.kind === 'note').pop()
  const by = entry && d.people.find(p => p.id === entry.author_id)?.name
  return <div className="latest"><span className="nd">{when(a.noted_at)}{by ? ' · ' + by : ''}</span> {a.note}</div>
}

export function NoteForm({ onAdd }) {
  const [v, setV] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form className="noteform" onSubmit={async e => {
      e.preventDefault(); if (!v.trim()) return
      setBusy(true); if (await onAdd(v.trim())) setV(''); setBusy(false)
    }}>
      <input value={v} onChange={e => setV(e.target.value)} placeholder="Add a new note (today's date is added)" aria-label="New note" />
      <button className="btn sm" disabled={!v.trim() || busy}>Add note</button>
    </form>
  )
}

// ---------------------------------------------------------------- create / edit (Value Domain Responsibility)
export function ItemForm({ item, onClose, onDeleted, preset = [], plan: planProp = 'it' }) {
  const { d } = useItPlan()
  const plan = item?.plan || planProp
  const road = plan !== 'it'
  const strategic = plan === 'roadmap'
  const anyBlock = d.perms.assignAnyBlock(plan)
  const choosable = d.blocks.filter(b => anyBlock || (road && d.perms.planRoadmap(b.id)))
  const itp = plan === 'it'
  const [f, setF] = useState({ title: item?.title || '', type: item ? item.type || '' : '', impact: item ? item.impact || '' : (road && !strategic ? 'M' : ''), due_date: item?.due_date || '', description: item?.description || '',
    platform: item?.platform || '', due_note: item?.due_note || '',
    theme: item?.theme || '', outcome: item?.outcome || '', leading_block_id: item?.leading_block_id || (strategic && !item && preset.length === 1 ? preset[0] : ''),
    exec_owner: item?.exec_owner || '', priority: item?.priority || '', impacted_note: item?.impacted_note || '' })
  const themes = [...new Set(d.items.filter(i => i.plan === plan).map(i => i.theme).filter(Boolean))].sort()
  const platforms = [...new Set(['Not specified', 'All relevant IT assets', ...d.items.map(i => i.platform).filter(Boolean)])]
  const current = item ? d.itb.filter(a => a.item_id === item.id) : []
  const [sel, setSel] = useState(new Set(item ? current.map(a => a.block_id) : preset))
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const set = (k, v) => setF(x => ({ ...x, [k]: v }))
  const toggle = id => setSel(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })

  async function save(e) {
    e.preventDefault()
    if (!sel.size && !((strategic || itp) && f.impacted_note.trim())) return d.say(strategic ? 'Choose at least one impacted block, or describe the impacted teams.' : itp ? 'Choose at least one affected block, or add a note such as "No block mapping supplied".' : 'Assign the item to at least one block.')
    setBusy(true)
    // The leading block is always one of the impacted blocks, so it can rate and keep notes
    if (strategic && f.leading_block_id && choosable.some(b => b.id === f.leading_block_id)) sel.add(f.leading_block_id)
    const body = { title: f.title.trim(), plan, type: road ? null : f.type || null, impact: f.impact || null, due_date: f.due_date || null, description: f.description || null,
      ...(itp ? { theme: f.theme.trim() || null, platform: f.platform.trim() || null, priority: f.priority || null, due_note: f.due_date ? null : f.due_note.trim() || null, impacted_note: f.impacted_note.trim() || null } : {}),
      ...(strategic ? { theme: f.theme.trim() || null, outcome: f.outcome.trim() || null, leading_block_id: f.leading_block_id || null, exec_owner: f.exec_owner.trim() || null,
        priority: f.priority || null, due_note: f.due_date ? null : f.due_note.trim() || null, impacted_note: f.impacted_note.trim() || null } : {}) }
    let id = item?.id
    if (item) {
      if (!await d.run(supabase.from('it_items').update(body).eq('id', id).select('id'), null, { expectRows: true, reloadAfter: false })) return setBusy(false)
    } else {
      const res = await d.run(supabase.from('it_items').insert(body).select('id'), null, { reloadAfter: false })
      if (!res) return setBusy(false)
      id = res[0].id
    }
    const before = new Set(current.map(a => a.block_id))
    const allowed = new Set(choosable.map(b => b.id))
    const add = [...sel].filter(b => !before.has(b) && allowed.has(b)), remove = [...before].filter(b => !sel.has(b) && allowed.has(b))
    if (add.length) await supabase.from('it_item_blocks').insert(add.map(block_id => ({ item_id: id, block_id })))
    for (const block_id of remove) await supabase.from('it_item_blocks').delete().match({ item_id: id, block_id })
    await d.reload()
    d.say(item ? 'Item updated.' : 'Item created.')
    setBusy(false); onClose()
  }
  async function del() {
    if (!confirm) return setConfirm(true)
    if (await d.run(supabase.from('it_items').delete().eq('id', item.id), 'Item deleted.')) (onDeleted || onClose)()
  }

  return (
    <Dialog title={(item ? 'Edit ' : 'New ') + PLANS[plan].one} onClose={onClose}>
      <form className="form2" onSubmit={save}>
        {itp && <label className="f wide"><span>Overall topic</span>
          <input list="topics" value={f.theme} onChange={e => set('theme', e.target.value)} placeholder="e.g. TLS 1.3, DORA, DORA / Pentesting" />
          <datalist id="topics">{themes.map(t => <option key={t} value={t} />)}</datalist></label>}
        <label className="f wide"><span>{strategic ? 'Sub-topic' : itp ? 'Item' : 'Title'}</span><input value={f.title} onChange={e => set('title', e.target.value)} required autoFocus={!item} /></label>
        {strategic && <>
          <label className="f wide"><span>Strategic theme</span>
            <input list="themes" value={f.theme} onChange={e => set('theme', e.target.value)} placeholder="e.g. Wealth Products / Regulatory" />
            <datalist id="themes">{themes.map(t => <option key={t} value={t} />)}</datalist></label>
          <label className="f wide"><span>Outcome</span><input value={f.outcome} onChange={e => set('outcome', e.target.value)} placeholder="What will be achieved" /></label>
          <label className="f"><span>Leading block</span>
            <select value={f.leading_block_id} onChange={e => set('leading_block_id', e.target.value)}>
              <option value="">—</option>{d.blocks.filter(b => choosable.some(c => c.id === b.id) || b.id === f.leading_block_id).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select></label>
          <label className="f"><span>Executive owner</span>
            <input list="exec-owners" value={f.exec_owner} onChange={e => set('exec_owner', e.target.value)} placeholder="Name" />
            <datalist id="exec-owners">{[...new Set([...d.items.map(i => i.exec_owner).filter(Boolean), ...d.people.filter(p => p.active).map(p => p.name)])].map(n => <option key={n} value={n} />)}</datalist></label>
          <div className="f"><span>Priority</span>
            <div className="seg" role="radiogroup" aria-label="Priority">{PRIORITY.map(([k, l]) => (
              <button type="button" key={k} role="radio" aria-checked={f.priority === k} title={l} onClick={() => set('priority', f.priority === k ? '' : k)}>{k}</button>
            ))}</div>
            <span className="note">0–3 · click again to clear</span>
          </div>
          <div className="f"><span>Impact</span>
            <div className="seg" role="group" aria-label="Impact">{IMPACT_RM.map(v => {
              const parts = f.impact ? f.impact.split('/') : []
              return <button type="button" key={v} aria-pressed={parts.includes(v)} onClick={() => set('impact', (parts.includes(v) ? parts.filter(x => x !== v) : IMPACT_RM.filter(x => x === v || parts.includes(x))).join('/'))}>{v}</button>
            })}</div>
            <span className="note">Choose one, or two for a range such as S/M</span>
          </div>
        </>}
        {itp && <>
          <label className="f wide"><span>General information</span><textarea value={f.description} onChange={e => set('description', e.target.value)} /></label>
          <label className="f"><span>Platform</span>
            <input list="platforms" value={f.platform} onChange={e => set('platform', e.target.value)} placeholder="e.g. Not specified" />
            <datalist id="platforms">{platforms.map(t => <option key={t} value={t} />)}</datalist></label>
          <div className="f"><span>Priority</span>
            <div className="seg" role="radiogroup" aria-label="Priority">{PRIORITY_IT.map(([k, l]) => (
              <button type="button" key={k} role="radio" aria-checked={f.priority === k} title={l} onClick={() => set('priority', f.priority === k ? '' : k)}>{k}</button>
            ))}</div>
            <span className="note">H high · M medium · L low · none = —</span>
          </div>
        </>}
        {!road && <label className="f"><span>Type (optional)</span><select value={f.type} onChange={e => set('type', e.target.value)}><option value="">—</option>{IT_TYPES.map(x => <option key={x} value={x}>{IT_TYPE_LABEL[x]}</option>)}</select></label>}
        <label className="f"><span>{road && !strategic ? 'Date' : 'Due date'}</span><input type="date" value={f.due_date} onChange={e => set('due_date', e.target.value)} required={road && !strategic} /></label>
        {(itp || strategic) && !f.due_date && <label className="f"><span>No date? Describe it</span>
          <input list="due-notes" value={f.due_note} onChange={e => set('due_note', e.target.value)} placeholder="e.g. Unknown/TBD or Periodic" />
          <datalist id="due-notes"><option value="Unknown/TBD" /><option value="Periodic" /></datalist></label>}
        {!strategic && <div className="f wide"><span>{itp ? 'Impact (optional)' : 'Impact'}</span>
          <div className="seg" role="radiogroup" aria-label="Impact">{IMPACT.map(v => (
            <button type="button" key={v} role="radio" aria-checked={f.impact === v} onClick={() => set('impact', itp && f.impact === v ? '' : v)}>{v}</button>
          ))}</div>
        </div>}
        {!itp && <label className="f wide"><span>Description</span><textarea value={f.description} onChange={e => set('description', e.target.value)} /></label>}
        <div className="f wide"><span>{strategic ? 'Impacted teams (blocks)' : itp ? 'Blocks affected' : 'Assigned to blocks'}</span>
          <div className="checks">{d.blocks.filter(b => sel.has(b.id) || choosable.some(c => c.id === b.id)).map(b => (
            <label key={b.id} className={'checkchip' + (sel.has(b.id) ? ' on' : '')}><input type="checkbox" checked={sel.has(b.id)} disabled={!choosable.some(c => c.id === b.id)} onChange={() => toggle(b.id)} /> {b.name}</label>
          ))}</div>
          {(strategic || itp) && <input value={f.impacted_note} onChange={e => set('impacted_note', e.target.value)} placeholder={strategic ? 'Other impacted teams, e.g. Core / CDR / CAI as applicable' : 'Note, e.g. No block mapping supplied'} aria-label="Other impacted teams" style={{ marginTop: 6 }} />}
          {itp && <span className="note">Each block sets its own status (?, Y, N, C, P17/P20 …) on the item.</span>}
          {item && <span className="note">Removing a block also removes that block's rating and notes for this item.</span>}
        </div>
        <div className="bar wide">
          <button className="btn" disabled={busy}>{busy ? 'Saving…' : item ? 'Save changes' : 'Create item'}</button>
          <button type="button" className="btn ghost" onClick={onClose}>{item ? 'Back' : 'Cancel'}</button>
          <span className="grow" />
          {item && <button type="button" className="btn danger" onClick={del}>{confirm ? 'Click again to delete' : 'Delete item'}</button>}
        </div>
      </form>
    </Dialog>
  )
}

// ---------------------------------------------------------------- on a block page (IT Plan or Strategic Roadmap)
export function BlockPlan({ b, plan }) {
  const { d, rate, addNote, setCode } = useItPlan()
  const [open, setOpen] = useState(null)
  const road = plan !== 'it'
  const can = road ? d.perms.planRoadmap(b.id) : d.perms.rateItem(b.id)
  const canAdd = road ? d.perms.planRoadmap(b.id) : d.perms.vdr
  const rows = d.itb.filter(a => a.block_id === b.id)
    .map(a => ({ a, i: d.items.find(x => x.id === a.item_id && x.plan === plan) })).filter(x => x.i)
    .sort((x, y) => (x.i.due_date || '9').localeCompare(y.i.due_date || '9'))
  return (
    <section className="sec">
      <h3>{PLANS[plan].title} <span className="n">{rows.length}</span>
        {(canAdd || (plan === 'it' && d.perms.vdr) || (plan === 'roadmap' && d.perms.roadmapTab)) && <span className="grow" />}
        {plan === 'it' && d.perms.vdr && <a className="btn ghost sm" href="#/itplan">Open IT Plan</a>}
        {plan === 'roadmap' && d.perms.roadmapTab && <a className="btn ghost sm" href="#/roadmap">Open Strategic Roadmap</a>}
        {canAdd && <button className="btn sm" onClick={() => setOpen('new')}>{PLANS[plan].add}</button>}
      </h3>
      <p className="note">{can
        ? 'Rate each item with the dot in front of it: green, amber, red, or black when finished (grey means not rated yet). Add dated notes; click an item for its history.'
        : 'Ratings and notes are kept by the product owner of this block. Click an item for its history.'}</p>
      {rows.length ? (
        <div className="itlist">
          {rows.map(({ a, i }) => (
            <div className="itrow" key={i.id}>
              <RagPicker value={a.rag} disabled={!can} label={i.title} onPick={r => rate(i.id, b.id, r)} />
              {plan === 'roadmap' ? <Priority v={i.priority} /> : plan === 'it' ? <Priority v={i.priority} plan="it" /> : <Impact v={i.impact} />}
              <div className="itmain">
                <button type="button" className="linkbtn" onClick={() => setOpen(i)}><b>{i.title}</b></button>
                {!road && <>
                  {i.theme && <span className="note"> · {i.theme}</span>}
                  <CodeInput value={a.code} can={can} onSave={c => setCode(i.id, b.id, c)} />
                  {i.description && <div className="outcome">{i.description}</div>}
                  {i.platform && i.platform !== 'Not specified' && <div className="note">Platform: {i.platform}</div>}
                </>}
                {plan === 'roadmap' && <>
                  {i.leading_block_id === b.id && <span className="lead-tag">Leading</span>}
                  {i.theme && <span className="note"> · {i.theme}</span>}
                  {i.outcome && <div className="outcome">{i.outcome}</div>}
                  <div className="note">Overall RAG <span className={'rag inline ' + (i.rag || '')} /> {i.rag ? RAG_LABEL[i.rag].toLowerCase() : 'not set'}{i.exec_owner ? ' · executive owner ' + i.exec_owner : ''}</div>
                </>}
                <Assignees itemId={i.id} blockId={b.id} can={can} />
                <LatestNote a={a} />
                {can && <NoteForm onAdd={note => addNote(i.id, b.id, note)} />}
              </div>
              <DueOrNote i={i} done={a.rag === 'Black'} />
            </div>
          ))}
        </div>
      ) : <p className="empty">{PLANS[plan].empty}</p>}
      {open === 'new' && <ItemForm plan={plan} preset={[b.id]} onClose={() => setOpen(null)} />}
      {open && open !== 'new' && <ItemDialog item={open} blockId={b.id} onClose={() => setOpen(null)} />}
    </section>
  )
}
