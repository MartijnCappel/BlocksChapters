import { useState } from 'react'
import { Fragment } from 'react'
import { ORGS, FUNCS, byRelevance } from '../lib.js'
import { useApp, OrgTag, Empty, MineTag } from '../ui.jsx'
import { AddPersonDialog } from './Invite.jsx'

export default function People() {
  const d = useApp()
  const [q, setQ] = useState('')
  const [org, setOrg] = useState('')
  const [fn, setFn] = useState('')
  const [blk, setBlk] = useState('')   // block id, or 'none' for people without a block
  const [left, setLeft] = useState(false)
  const [adding, setAdding] = useState(false)
  const bname = id => d.blocks.find(b => b.id === id)?.name
  const cname = id => d.chapters.find(c => c.id === id)?.name
  const inBlock = p => !blk || (blk === 'none' ? !d.bm.some(m => m.person_id === p.id) : d.bm.some(m => m.person_id === p.id && m.block_id === blk))
  const list = d.people.filter(p => (left ? !p.active : p.active) && (!org || p.org === org) && (!fn || p.func === fn) && inBlock(p)
    && (!q || (p.name + ' ' + p.func + ' ' + (p.title || '')).toLowerCase().includes(q.toLowerCase()))).sort(byRelevance(d.rel, 'person'))
  const nRel = list.filter(p => d.rel.person(p.id)).length
  const cols = 5

  return (
    <section className="band">
      <h1>People</h1>
      <p className="note">{list.length} shown. People relevant to you come first, in green. Open a person for more.</p>
      <div className="bar">
        <input className="grow" type="search" placeholder="Search name, title or function" aria-label="Search people" value={q} onChange={e => setQ(e.target.value)} />
        <select aria-label="Organisation" value={org} onChange={e => setOrg(e.target.value)}><option value="">All organisations</option>{ORGS.map(o => <option key={o}>{o}</option>)}</select>
        <select aria-label="Block" value={blk} onChange={e => setBlk(e.target.value)}>
          <option value="">All blocks</option>
          {[...d.blocks].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name)).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          <option value="none">No block</option>
        </select>
        <select aria-label="Function" value={fn} onChange={e => setFn(e.target.value)}><option value="">All functions</option>{FUNCS.map(o => <option key={o}>{o}</option>)}</select>
        <select aria-label="Status" value={left ? '1' : ''} onChange={e => setLeft(!!e.target.value)}><option value="">Current</option><option value="1">Left</option></select>
        {d.perms.managePeople && <button className="btn" onClick={() => setAdding(true)}>Add person</button>}
      </div>
      {list.length ? (
        <div className="scroll"><table className="stack">
          <thead><tr><th>Name</th><th>Organisation</th><th>Function</th><th>Blocks</th><th>Chapters</th></tr></thead>
          <tbody>{list.map((p, i) => {
            const why = d.rel.person(p.id)
            const head = i === 0 && nRel ? `Relevant to you · ${nRel}` : i === nRel && nRel ? 'Everyone else' : null
            return (
              <Fragment key={p.id}>
              {head && <tr className="group"><td colSpan={cols}>{head}</td></tr>}
              <tr className={'click' + (why ? ' mine' : '')} tabIndex={0} onClick={() => { location.hash = '#/people/' + p.id }} onKeyDown={e => e.key === 'Enter' && (location.hash = '#/people/' + p.id)}>
                <td data-l="Name"><b>{p.name}</b> <MineTag reason={why} />{p.title && <div className="note">{p.title}</div>}</td>
                <td data-l="Organisation"><OrgTag org={p.org} /></td>
                <td data-l="Function">{p.func}</td>
                <td data-l="Blocks">{d.bm.filter(m => m.person_id === p.id).map(m => bname(m.block_id)).filter(Boolean).join(', ') || '—'}</td>
                <td data-l="Chapters">{d.cm.filter(m => m.person_id === p.id).map(m => cname(m.chapter_id)).filter(Boolean).join(', ') || '—'}</td>
              </tr>
              </Fragment>
            )
          })}</tbody>
        </table></div>
      ) : <Empty title="Nobody here">No people match these filters.</Empty>}
      {adding && <AddPersonDialog onClose={() => setAdding(false)} />}
    </section>
  )
}
