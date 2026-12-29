import { useState, useEffect } from 'react'
import { supabase, BLOCK_ROLES, RAG_LABEL, MOOD, fmt, today, byRelevance } from '../lib.js'
import { useApp, Rag, Pill, OrgTag, Empty, Field, MineTag, link, BlockLink, Tabs } from '../ui.jsx'
import { BlockPlan } from './ITPlan.jsx'

export function teamOf(d, bid) {
  return d.bm.filter(m => m.block_id === bid)
    .map(m => ({ ...m, p: d.people.find(p => p.id === m.person_id) }))
    .filter(m => m.p && m.p.active)
}

export function Blocks() {
  const d = useApp()
  const [q, setQ] = useState('')
  const B = d.blocks
  const inC = B.filter(b => b.in_control).length
  const rag = k => B.filter(b => b.rag === k).length
  const active = d.people.filter(p => p.active)
  const engineers = new Set(d.bm.filter(m => m.role === 'Engineer').map(m => m.person_id))
  const list = B.filter(b => !q || (b.name + ' ' + (b.purpose || '')).toLowerCase().includes(q.toLowerCase())).sort(byRelevance(d.rel, 'block'))

  async function create() {
    const res = await d.run(supabase.from('blocks').insert({ name: 'New block' }).select('id'))
    if (res?.[0]) location.hash = '#/blocks/' + res[0].id
  }

  return (<>
    <section className="band hero">
      <p className="lede">Blocks deliver value for the value domain. Each has a product owner, business developers and engineers.</p>
      <div className="figs">
        <div><div className="big">{inC}/{B.length}</div><span>blocks in control</span></div>
        <div className="fig"><b>{rag('Green')} · {rag('Amber')} · {rag('Red')}</b><span>green · amber · red</span></div>
        <div className="fig"><b>{engineers.size}</b><span>engineers in blocks</span></div>
        <div className="fig"><b>{active.filter(p => p.org === 'ABN AMRO').length} / {active.filter(p => p.org === 'TCS').length}</b><span>ABN AMRO / TCS colleagues</span></div>
      </div>
    </section>
    <section className="band">
      <div className="bar">
        <input className="grow" type="search" placeholder="Search blocks" aria-label="Search blocks" value={q} onChange={e => setQ(e.target.value)} />
        {d.perms.createBlock && <button className="btn" onClick={create}>New block</button>}
      </div>
      {list.length ? <div className="grid">{list.map(b => <BlockCard key={b.id} b={b} />)}</div>
        : <Empty title="No blocks yet">Add a block to start tracking its team, status, milestones and backlog.</Empty>}
    </section>
  </>)
}

function BlockCard({ b }) {
  const d = useApp()
  const t = teamOf(d, b.id)
  const by = r => t.filter(m => m.role === r)
  const en = by('Engineer')
  const ms = new Map(d.items.filter(i => i.plan === 'milestone').map(i => [i.id, i]))
  const next = d.itb.filter(a => a.block_id === b.id && ms.has(a.item_id) && a.rag !== 'Black').map(a => ms.get(a.item_id))
    .filter(i => i.due_date && i.due_date >= today()).sort((a, c) => a.due_date.localeCompare(c.due_date))[0]
  const ratings = plan => {
    const ids = new Set(d.items.filter(i => i.plan === plan).map(i => i.id))
    return d.itb.filter(a => a.block_id === b.id && ids.has(a.item_id)).map(a => a.rag)
  }
  return (
    <BlockLink id={b.id} className={'card' + (d.rel.block(b.id) ? ' mine' : '')}>
      <MineTag reason={d.rel.block(b.id)} />
      <div className="ch"><Rag rag={b.rag} /><h3>{b.name}</h3></div>
      {b.purpose && <p className="sub">{b.purpose}</p>}
      <dl className="kv">
        <dt>Product owner</dt><dd>{by('Product owner').map(m => m.p.name).join(', ') || '—'}</dd>
        <dt>Business dev.</dt><dd>{by('Business developer').map(m => m.p.name).join(', ') || '—'}</dd>
        <dt>Engineers</dt><dd>{en.length} <span className="note">({en.filter(m => m.p.org === 'TCS').length} TCS · {en.filter(m => m.p.org === 'ABN AMRO').length} ABN AMRO)</span></dd>
        <dt>Next milestone</dt><dd>{next ? <>{next.title} <span className="note nowrap">{fmt(next.due_date)}</span></> : '—'}</dd>
      </dl>
      <div className="counts">
        <StatusCount label="IT Plan" n="item" rags={ratings('it')} />
        <StatusCount label="Strategic Roadmap" n="item" rags={ratings('roadmap')} />
        <StatusCount label="Milestones" rags={ratings('milestone')} />
      </div>
      <div className="chips"><Pill tone={b.in_control ? '' : 'no'}>{b.in_control ? 'In control' : 'Not in control'}</Pill></div>
    </BlockLink>
  )
}

// "5 IT Plan" followed by a coloured circle per status with its count inside
const ORDER = ['Green', 'Amber', 'Red', 'Black', null]
export function StatusCount({ label, rags }) {
  const word = r => r ? RAG_LABEL[r] : 'Not rated'
  const parts = ORDER.map(r => [r, rags.filter(x => (x ?? null) === r).length]).filter(([, n]) => n)
  return (
    <div className="count-row" title={parts.map(([r, n]) => `${n} ${word(r).toLowerCase()}`).join(', ')}>
      <span className="count-label"><b>{rags.length}</b> {label}</span>
      <span className="count-dots">
        {parts.length ? parts.map(([r, n]) => <span key={r || 'none'} className={'cdot ' + (r || 'none')} aria-label={`${n} ${word(r).toLowerCase()}`}>{n}</span>)
          : <span className="note">none</span>}
      </span>
    </div>
  )
}

const BLOCK_TABS = [['status', 'Status'], ['team', 'Team'], ['milestone', 'Milestones'], ['roadmap', 'Roadmap'], ['it', 'IT Plan']]
export function BlockPage({ id }) {
  const d = useApp()
  const [confirm, setConfirm] = useState(false)
  // Tabs: the chosen tab is remembered while you move between blocks
  const [tab, setTab] = useState(() => { try { return sessionStorage.getItem('bc-block-tab') || 'status' } catch { return 'status' } })
  const pickTab = k => { setTab(k); try { sessionStorage.setItem('bc-block-tab', k) } catch { /* private mode */ } }
  const b = d.blocks.find(x => x.id === id)
  if (!b) return <section className="band"><Empty title="Block not found">It may have been deleted. <a href="#/blocks">Back to blocks</a></Empty></section>
  const P = d.perms
  if (!P.openBlock(b.id)) return <section className="band"><Empty title={b.name}>Only the people working in this block and people with a value-domain-wide role can open it. <a href="#/blocks">Back to blocks</a></Empty></section>
  const status = P.editBlockStatus(b.id), road = P.editRoadmap(b.id), team = P.editBlockTeam(b.id)
  const t = teamOf(d, b.id)
  // open (not finished) items of this block per plan, for the numbers on the tabs
  const open_ = pl => d.itb.filter(a => a.block_id === b.id && a.rag !== 'Black' && d.items.some(i => i.id === a.item_id && i.plan === pl)).length
  const save = patch => d.run(supabase.from('blocks').update(patch).eq('id', b.id).select('id'), null, { expectRows: true })

  async function addMember(e) {
    e.preventDefault()
    const v = Object.fromEntries(new FormData(e.currentTarget))
    if (!v.person_id) return
    await d.run(supabase.from('block_members').insert({ block_id: b.id, person_id: v.person_id, role: v.role }), 'Added to the block.')
    e.target.reset()
  }
  const removeMember = m => d.run(supabase.from('block_members').delete().match({ block_id: b.id, person_id: m.person_id, role: m.role }), `${m.p.name} moved to history.`)
  async function del() {
    if (!confirm) return setConfirm(true)
    const ok = await d.run(supabase.from('blocks').delete().eq('id', b.id), 'Block deleted; members moved to their history.')
    if (ok) location.hash = '#/blocks'
  }

  return (
    <section className="band page">
      <a className="back" href="#/blocks">← All blocks</a>
      <MineTag reason={d.rel.block(b.id)} />
      <div className="ch"><Rag rag={b.rag} /><h1>{b.name}</h1></div>
      <p className="note">Block · last updated {fmt(b.updated_at)}</p>

      <Tabs label="Block sections" value={tab} onPick={pickTab} items={BLOCK_TABS.map(([k, l]) => [k, l, k === 'status' ? 0 : k === 'team' ? t.length : open_(k)])} />

      {tab === 'status' && <><section className="sec"><h3>Status</h3>
        <div className="form2">
          <Field label="Name" value={b.name} disabled={!status} onSave={v => v && save({ name: v })} />
          <Field label="RAG status" value={b.rag} options={['Green', 'Amber', 'Red']} disabled={!status} onSave={v => v && save({ rag: v })} />
          <Field label="In control?" value={b.in_control ? 'Yes' : 'No'} options={['Yes', 'No']} disabled={!status} onSave={v => v && save({ in_control: v === 'Yes' })} />
          <Field label="Value it delivers" value={b.purpose} disabled={!status} onSave={v => save({ purpose: v })} />
          {d.perms.createBlock && <Field label="Display order" type="number" value={String(b.position ?? '')} onSave={v => save({ position: Number(v) || 100 })} />}
          <Field label="Status note" type="area" value={b.status_note} disabled={!status} onSave={v => save({ status_note: v })} />
        </div>
      </section>
      <section className="sec"><h3>At a glance</h3>
        <div className="counts">
          {['milestone', 'roadmap', 'it'].map(pl => <StatusCount key={pl} label={BLOCK_TABS.find(x => x[0] === pl)[1]} rags={d.itb.filter(a => a.block_id === b.id && d.items.some(i => i.id === a.item_id && i.plan === pl)).map(a => a.rag)} />)}
        </div>
      </section>
      {P.createBlock && (
        <section className="sec">
          <button className="btn danger" onClick={del}>{confirm ? 'Click again to delete this block' : 'Delete block'}</button>
          <p className="note">Members are moved to their history.</p>
        </section>
      )}
      </>}

      {tab === 'team' && <section className="sec"><h3>Team <span className="n">{t.length}</span></h3>
        {BLOCK_ROLES.map(r => {
          const x = t.filter(m => m.role === r).sort((a, c) => byRelevance(d.rel, 'person')(a.p, c.p))
          return (
            <div key={r} className="role-group">
              <div className="note">{r}s · {x.length}</div>
              {x.length ? x.map(m => (
                <div className={'mem' + (d.rel.person(m.p.id) ? ' mine' : '')} key={m.person_id + r}>
                  <span className="nm"><a href={link('people/' + m.p.id)}>{m.p.name}</a>{m.p.title && <span className="note"> · {m.p.title}</span>}</span><MineTag reason={d.rel.person(m.p.id)} /><OrgTag org={m.p.org} />
                  <span className="note nowrap">since {fmt(m.since)}</span>
                  {team && <button className="x" aria-label={`Remove ${m.p.name}`} onClick={() => removeMember(m)}>×</button>}
                </div>
              )) : <p className="empty">None</p>}
            </div>
          )
        })}
        <TeamPulse t={t} />
        {team && (
          <form className="add" onSubmit={addMember}>
            <select name="person_id" aria-label="Person" required defaultValue="">
              <option value="" disabled>Choose a person</option>
              {d.people.filter(p => p.active).sort(byRelevance(d.rel, 'person')).map(p => <option key={p.id} value={p.id}>{p.name} · {p.org} · {p.func}</option>)}
            </select>
            <select name="role" aria-label="Role" defaultValue="Engineer">{BLOCK_ROLES.map(r => <option key={r}>{r}</option>)}</select>
            <button className="btn">Add to block</button>
          </form>
        )}
      </section>}

      {tab === 'milestone' && <BlockPlan b={b} plan="milestone" />}
      {tab === 'roadmap' && <BlockPlan b={b} plan="roadmap" />}
      {tab === 'it' && <BlockPlan b={b} plan="it" />}
    </section>
  )
}

// Team tab: mood, aspirations and current or upcoming onsite per person (only people whose details you may see)
function TeamPulse({ t }) {
  const d = useApp()
  const people = [...new Map(t.map(m => [m.p.id, m.p])).values()].filter(p => d.perms.seePerson(p.id)).sort((a, b) => a.name.localeCompare(b.name))
  const ids = people.map(p => p.id).join(',')
  const [visits, setVisits] = useState([])
  useEffect(() => {
    const list = ids ? ids.split(',') : []
    if (!list.some(id => d.people.find(p => p.id === id)?.org === 'TCS')) { setVisits([]); return }
    const t0 = today()
    supabase.from('onsite_visits').select('*').in('person_id', list).then(r =>
      setVisits((r.data || []).filter(v => !['Ended', 'Cancelled'].includes(v.status) && (!v.end_date || v.end_date >= t0))
        .sort((a, b) => (a.start_date || '').localeCompare(b.start_date || ''))))
  }, [ids]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!people.length) return null
  const t0 = today()
  return (
    <div className="pulse">
      <h3 className="mt">Mood, aspirations &amp; onsite</h3>
      <p className="note">Onsite shows current and planned visits only, not past ones.</p>
      <div className="scroll"><table className="stack">
        <thead><tr><th>Name</th><th>Mood</th><th>Aspirations</th><th>Onsite (now or planned)</th></tr></thead>
        <tbody>{people.map(p => {
          const x = d.details[p.id] || {}
          const vs = visits.filter(v => v.person_id === p.id)
          return (
            <tr key={p.id}>
              <td data-l="Name"><a href={link('people/' + p.id)}><b>{p.name}</b></a> <OrgTag org={p.org} /></td>
              <td data-l="Mood">{x.mood ? <Pill tone={x.mood <= 2 ? 'no' : x.mood >= 4 ? 'ok' : ''}>{x.mood} · {MOOD[x.mood - 1]}</Pill> : <span className="note">—</span>}
                {x.mood_note && <div className="note">{x.mood_note}</div>}</td>
              <td data-l="Aspirations">{x.aspirations || <span className="note">—</span>}</td>
              <td data-l="Onsite">{vs.length ? vs.map(v => (
                <div key={v.id} className="nowrap">
                  <Pill tone={v.start_date <= t0 ? 'ok' : ''}>{v.status}{v.start_date <= t0 ? ' · now' : ''}</Pill>{' '}
                  {v.destination || 'NL'} · {fmt(v.start_date)}{v.end_date ? ' – ' + fmt(v.end_date) : ''}
                </div>
              )) : <span className="note">{p.org === 'TCS' ? 'None planned' : '—'}</span>}</td>
            </tr>
          )
        })}</tbody>
      </table></div>
    </div>
  )
}
