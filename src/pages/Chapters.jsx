import { useState } from 'react'
import { supabase, fmt, byRelevance } from '../lib.js'
import { useApp, OrgTag, Empty, Field, MineTag, link } from '../ui.jsx'
import { ChapterGoals } from './Goals.jsx'
import { StatusCount } from './Blocks.jsx'

const membersOf = (d, cid) => d.cm.filter(m => m.chapter_id === cid)
  .map(m => ({ ...m, p: d.people.find(p => p.id === m.person_id) })).filter(m => m.p && m.p.active)

export function Chapters() {
  const d = useApp()
  const C = [...d.chapters].sort(byRelevance(d.rel, 'chapter'))
  const inChapter = new Set(d.cm.map(m => m.person_id))
  const engNoChapter = d.people.filter(p => p.active && p.func === 'Engineer' && !inChapter.has(p.id)).length
  async function create() {
    const res = await d.run(supabase.from('chapters').insert({ name: 'New chapter' }).select('id'))
    if (res?.[0]) location.hash = '#/chapters/' + res[0].id
  }
  return (<>
    <section className="band hero">
      <p className="lede">Chapters cut across blocks and work on the professionalism of their members, each around an area of expertise.</p>
      <div className="figs">
        <div><div className="big">{C.length}</div><span>chapters</span></div>
        <div className="fig"><b>{inChapter.size}</b><span>people in a chapter</span></div>
        <div className="fig"><b>{engNoChapter}</b><span>engineers without a chapter</span></div>
        <div className="fig"><b>{d.goals.filter(g => g.rag !== 'Black').length}</b><span>focus areas open</span></div>
      </div>
    </section>
    <section className="band">
      <div className="bar"><span className="grow" />{d.perms.managePeople && <button className="btn" onClick={create}>New chapter</button>}</div>
      {C.length ? <div className="grid">{C.map(c => {
        const m = membersOf(d, c.id), lead = d.people.find(p => p.id === c.lead_id)
        const cg = d.goals.filter(x => x.chapter_id === c.id)
        const g = cg.filter(x => x.rag !== 'Black')
        return (
          <a key={c.id} className={'card' + (d.rel.chapter(c.id) ? ' mine' : '')} href={link('chapters/' + c.id)}>
            {c.org && <span className="card-org"><OrgTag org={c.org} /></span>}
            <MineTag reason={d.rel.chapter(c.id)} />
            <h3>{c.name}</h3>
            {c.expertise && <p className="sub">{c.expertise}</p>}
            <dl className="kv">
              <dt>Chapter lead</dt><dd>{lead?.name || '—'}</dd>
              <dt>Members</dt><dd>{m.length} <span className="note">({m.filter(x => x.p.org === 'TCS').length} TCS · {m.filter(x => x.p.org === 'ABN AMRO').length} ABN AMRO)</span></dd>
              <dt>Focus</dt><dd>{g.slice(0, 2).map(x => x.title).join(', ') || '—'}</dd>
            </dl>
            <div className="counts"><StatusCount label="Expertise development" rags={cg.map(x => x.rag)} /></div>
          </a>
        )
      })}</div> : <Empty title="No chapters yet">Add chapters such as Backend, Frontend or Cloud &amp; DevOps, then add a lead and members.</Empty>}
    </section>
  </>)
}

const CHAPTER_TABS = [['about', 'About'], ['members', 'Members'], ['expertise', 'Expertise']]
export function ChapterPage({ id }) {
  const d = useApp()
  const [confirm, setConfirm] = useState(false)
  // Tabs: the chosen tab is remembered while you move between chapters
  const [tab, setTab] = useState(() => { try { return sessionStorage.getItem('bc-chapter-tab') || 'about' } catch { return 'about' } })
  const pickTab = k => { setTab(k); try { sessionStorage.setItem('bc-chapter-tab', k) } catch { /* private mode */ } }
  const c = d.chapters.find(x => x.id === id)
  if (!c) return <section className="band"><Empty title="Chapter not found"><a href="#/chapters">Back to chapters</a></Empty></section>
  const ed = d.perms.editChapter(c.id)
  const m = membersOf(d, c.id).sort((a, b) => byRelevance(d.rel, 'person')(a.p, b.p))
  const save = patch => d.run(supabase.from('chapters').update(patch).eq('id', c.id).select('id'), null, { expectRows: true })
  const blocksOf = pid => d.bm.filter(x => x.person_id === pid).map(x => d.blocks.find(b => b.id === x.block_id)?.name).filter(Boolean).join(', ')
  async function add(e) {
    e.preventDefault()
    const v = Object.fromEntries(new FormData(e.currentTarget))
    if (v.person_id) await d.run(supabase.from('chapter_members').insert({ chapter_id: c.id, person_id: v.person_id }), 'Member added.')
    e.target.reset()
  }
  async function del() {
    if (!confirm) return setConfirm(true)
    if (await d.run(supabase.from('chapters').delete().eq('id', c.id), 'Chapter deleted; members moved to their history.')) location.hash = '#/chapters'
  }
  return (
    <section className="band page">
      <a className="back" href="#/chapters">← All chapters</a>
      <MineTag reason={d.rel.chapter(c.id)} />
      <h1>{c.name} <OrgTag org={c.org} /></h1>
      <p className="note">{c.org ? c.org + ' chapter' : 'Chapter'} · last updated {fmt(c.updated_at)}</p>

      <nav className="ptabs" role="tablist" aria-label="Chapter sections">
        {CHAPTER_TABS.map(([k, l]) => {
          const n = k === 'members' ? m.length : k === 'expertise' ? d.goals.filter(g => g.chapter_id === c.id && g.rag !== 'Black').length : 0
          return <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => pickTab(k)}>{l}{n ? <span className="n">{n}</span> : null}</button>
        })}
      </nav>

      {tab === 'about' && <><section className="sec"><h3>About</h3>
        <div className="form2">
          <Field label="Name" value={c.name} disabled={!ed} onSave={v => v && save({ name: v })} />
          <Field label="ABN AMRO or TCS chapter" value={c.org} disabled={!ed} options={['ABN AMRO', 'TCS']} onSave={v => save({ org: v || null })} />
          <Field label="Chapter lead" value={c.lead_id} disabled={!ed}
            options={d.people.filter(p => p.active).sort(byRelevance(d.rel, 'person')).map(p => [p.id, `${p.name} · ${p.org}`])} onSave={v => save({ lead_id: v })} />
          <Field label="Expertise the chapter works on" type="area" value={c.expertise} disabled={!ed} onSave={v => save({ expertise: v })} />
        </div>
        {c.lead_id && <p className="note">Lead since {fmt(c.lead_since)}. Changing the lead moves the previous lead’s role to their history.</p>}
      </section>
      {d.perms.managePeople && (
        <section className="sec"><button className="btn danger" onClick={del}>{confirm ? 'Click again to delete this chapter' : 'Delete chapter'}</button></section>
      )}
      </>}

      {tab === 'members' && <section className="sec"><h3>Members <span className="n">{m.length}</span></h3>
        {m.length ? m.map(x => (
          <div className={'mem' + (d.rel.person(x.p.id) ? ' mine' : '')} key={x.person_id}>
            <span className="nm"><a href={link('people/' + x.p.id)}>{x.p.name}</a>{x.p.title && <span className="note"> · {x.p.title}</span>}</span><MineTag reason={d.rel.person(x.p.id)} /><OrgTag org={x.p.org} />
            <span className="note">{blocksOf(x.person_id) || 'no block'}</span>
            {ed && <button className="x" aria-label={`Remove ${x.p.name}`} onClick={() => d.run(supabase.from('chapter_members').delete().match({ chapter_id: c.id, person_id: x.person_id }), `${x.p.name} moved to history.`)}>×</button>}
          </div>
        )) : <p className="empty">No members yet.</p>}
        {ed && (
          <form className="add" onSubmit={add}>
            <select name="person_id" aria-label="Person" required defaultValue="">
              <option value="" disabled>Choose a person</option>
              {d.people.filter(p => p.active && !m.some(x => x.person_id === p.id)).sort(byRelevance(d.rel, 'person')).map(p => <option key={p.id} value={p.id}>{p.name} · {p.org} · {p.func}</option>)}
            </select>
            <button className="btn">Add member</button>
          </form>
        )}
      </section>}

      {tab === 'expertise' && <ChapterGoals c={c} />}
    </section>
  )
}
