import { useEffect, useState } from 'react'
import { supabase, fmt, today, byRelevance } from '../lib.js'
import { useApp, OrgTag, Pill, link, BlockLink } from '../ui.jsx'
import { teamOf } from './Blocks.jsx'

const ymd = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
const qStart = s => { const x = new Date(s + 'T00:00:00'); return ymd(new Date(x.getFullYear(), Math.floor(x.getMonth() / 3) * 3, 1)) }
const qLabel = s => { const x = new Date(s + 'T00:00:00'); return `${x.getFullYear()} Q${Math.floor(x.getMonth() / 3) + 1}` }

// Capacity for a scope: the whole value domain (Value Domain Responsibility, from counts in the database)
// or the people and blocks a product owner, chapter lead or manager is responsible for (from their details).
export default function Capacity({ scope, filter = null }) {
  const d = useApp()
  const whole = !scope || (scope.full && d.perms.vdr && !scope.filtered)
  const [srv, setSrv] = useState({ hc: [], flow: [], upcoming: [] })
  const [sel, setSel] = useState(null)        // what was clicked: 'now' | 'abn' | 'tcs' | 'eng' | 'planned' | quarter label
  const [hist, setHist] = useState({})        // person id -> last block from their history
  const pick = k => setSel(s => (s === k ? null : k))
  const now = new Date()
  const from = ymd(new Date(now.getFullYear(), now.getMonth() - 15, 1)), to = ymd(new Date(now.getFullYear(), now.getMonth() + 6, 1))
  useEffect(() => {
    if (!whole) return
    Promise.all([supabase.rpc('headcount'), supabase.rpc('capacity_flow', { from_date: from, to_date: to }), supabase.rpc('capacity_upcoming')])
      .then(([a, b, c]) => setSrv({ hc: a.data || [], flow: b.data || [], upcoming: c.data || [] }))
  }, [d.people, whole, from, to])

  const people = whole ? d.people : scope.people
  const inScope = whole ? () => true : pid => scope.peopleIds.has(pid)
  let hc = srv.hc, flow = srv.flow, upcoming = srv.upcoming
  if (!whole) {
    const t = today(), det = p => d.details[p.id] || {}
    const here = people.filter(p => p.active && (!det(p).join_date || det(p).join_date <= t) && (!det(p).end_date || det(p).end_date > t))
    hc = ['ABN AMRO', 'TCS'].map(org => ({ org, total: here.filter(p => p.org === org).length }))
    flow = []
    for (let q = qStart(from); q <= to; q = ymd(new Date(new Date(q + 'T00:00:00').getFullYear(), new Date(q + 'T00:00:00').getMonth() + 3, 1))) {
      flow.push({ quarter: qLabel(q), inflow: people.filter(p => det(p).join_date && qStart(det(p).join_date) === q).length, outflow: people.filter(p => det(p).end_date && qStart(det(p).end_date) === q).length })
    }
    upcoming = [
      ...people.filter(p => det(p).join_date > t).map(p => ({ person_id: p.id, name: p.name, org: p.org, change: 'Starts', on_date: det(p).join_date })),
      ...people.filter(p => det(p).end_date >= t).map(p => ({ person_id: p.id, name: p.name, org: p.org, change: 'Leaves', on_date: det(p).end_date })),
    ].sort((a, b) => a.on_date.localeCompare(b.on_date))
  }
  const n = org => hc.find(h => h.org === org)?.total || 0
  const engineers = people.filter(p => p.active && p.func === 'Engineer').length
  const mx = Math.max(1, ...flow.flatMap(f => [f.inflow, f.outflow]))
  const rows = (whole ? [...d.blocks] : scope.blocks).sort(byRelevance(d.rel, 'block')).map(b => {
    const t = teamOf(d, b.id).filter(m => inScope(m.p.id))
    return { b, total: t.length, abn: t.filter(m => m.p.org === 'ABN AMRO').length, tcs: t.filter(m => m.p.org === 'TCS').length, en: t.filter(m => m.role === 'Engineer').length }
  })
  const bmax = Math.max(1, ...rows.map(r => r.total))

  // Who is behind each number (only people whose details you may see)
  const t0 = today(), det = p => d.details[p.id] || {}
  const pool = (whole ? d.people : people)
  const hereNow = pool.filter(p => p.active && (!det(p).join_date || det(p).join_date <= t0) && (!det(p).end_date || det(p).end_date > t0))
  const leavers = pool.filter(p => det(p).end_date)
  const leaverKey = leavers.map(p => p.id).join(',')
  useEffect(() => {   // last block of people who left: from their history
    const ids = leavers.filter(p => !d.bm.some(m => m.person_id === p.id)).map(p => p.id)
    if (!ids.length) return
    supabase.from('person_history').select('person_id, name, to_date').eq('kind', 'Block').in('person_id', ids)
      .then(r => { const h = {}; for (const x of (r.data || []).sort((a, b) => (a.to_date || '').localeCompare(b.to_date || ''))) h[x.person_id] = x.name; setHist(h) })
  }, [leaverKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const blockOf = pid => d.bm.filter(m => m.person_id === pid).map(m => d.blocks.find(b => b.id === m.block_id)?.name).filter(Boolean).join(', ') || (hist[pid] ? hist[pid] + ' (last)' : '—')
  const qOf = s => s && qLabel(qStart(s))
  const detail = !sel ? null
    : sel === 'now' ? { title: 'People at the account now', rows: hereNow.map(p => ({ p, date: det(p).join_date, label: 'Joined' })) }
    : sel === 'abn' ? { title: 'ABN AMRO at the account now', rows: hereNow.filter(p => p.org === 'ABN AMRO').map(p => ({ p, date: det(p).join_date, label: 'Joined' })) }
    : sel === 'tcs' ? { title: 'TCS at the account now', rows: hereNow.filter(p => p.org === 'TCS').map(p => ({ p, date: det(p).join_date, label: 'Joined' })) }
    : sel === 'eng' ? { title: 'Engineers', rows: pool.filter(p => p.active && p.func === 'Engineer').map(p => ({ p, date: det(p).join_date, label: 'Joined' })) }
    : sel === 'planned' ? { title: 'Planned starts and departures', rows: upcoming.map(u => ({ p: d.people.find(x => x.id === u.person_id) || { id: u.person_id, name: u.name, org: u.org }, date: u.on_date, label: u.change })) }
    : { title: `${sel}: inflow and outflow`, rows: [
        ...pool.filter(p => qOf(det(p).join_date) === sel).map(p => ({ p, date: det(p).join_date, label: 'Starts' })),
        ...pool.filter(p => qOf(det(p).end_date) === sel).map(p => ({ p, date: det(p).end_date, label: 'Leaves' })),
      ] }
  const Detail = () => detail && (
    <div className="drill">
      <div className="drill-h"><b>{detail.title} · {detail.rows.length}</b><button type="button" className="link" onClick={() => setSel(null)}>Close</button></div>
      {detail.rows.length ? (
        <div className="scroll"><table className="stack">
          <thead><tr><th>Name</th><th>Organisation</th><th>Block</th><th></th><th className="num">Date</th></tr></thead>
          <tbody>{detail.rows.sort((a, b) => (a.date || '9').localeCompare(b.date || '9')).map(r => (
            <tr key={r.p.id + r.label} className="click" onClick={() => { location.hash = '#/people/' + r.p.id }}>
              <td data-l="Name"><b>{r.p.name}</b>{r.p.title && <div className="note">{r.p.title}</div>}</td>
              <td data-l="Organisation"><OrgTag org={r.p.org} /></td>
              <td data-l="Block">{blockOf(r.p.id)}</td>
              <td><Pill tone={r.label === 'Leaves' ? 'no' : ''}>{r.label}</Pill></td>
              <td data-l="Date" className="num">{r.date ? fmt(r.date) : '—'}</td>
            </tr>
          ))}</tbody>
        </table></div>
      ) : <p className="empty">{whole && !d.perms.owner ? 'Names are only shown for people whose details you may see.' : 'Nobody.'}</p>}
    </div>
  )
  const Fig = ({ k, big, children }) => <button type="button" className={(big ? 'figbig' : 'fig') + ' figbtn'} aria-pressed={sel === k} onClick={() => pick(k)}>{children}</button>
  const ins = upcoming.filter(u => u.change === 'Starts').length, outs = upcoming.filter(u => u.change === 'Leaves').length

  return (<>
    <section className="band hero">
      <div className="figs">
        <Fig k="now" big><div className="big">{n('ABN AMRO') + n('TCS')}</div><span>{whole ? 'people at the account now' : 'of your people at the account now'}</span></Fig>
        <Fig k="abn"><b>{n('ABN AMRO')}</b><span>ABN AMRO</span></Fig>
        <Fig k="tcs"><b>{n('TCS')}</b><span>TCS</span></Fig>
        <Fig k="eng"><b>{engineers}</b><span>engineers</span></Fig>
        <Fig k="planned"><b>+{ins} / −{outs}</b><span>planned inflow / outflow</span></Fig>
      </div>
      {sel && !/Q\d$/.test(sel) && <Detail />}
    </section>
    {filter}
    <section className="band">
      <div className="cols">
        <div>
          <h2>Inflow and outflow</h2>
          <p className="note">People joining and leaving the account per quarter. Counts only.</p>
          <div className="legend"><span><i className="i-in" />Inflow</span><span><i className="i-out" />Outflow</span></div>
          <div className="qs" style={{ gridTemplateColumns: `repeat(${flow.length || 1}, minmax(0,1fr))` }}>
            {flow.map(f => (
              <button type="button" key={f.quarter} className={'q' + (sel === f.quarter ? ' on' : '')} title={`${f.quarter}: +${f.inflow} / −${f.outflow} — click for the people`} aria-label={`${f.quarter}: ${f.inflow} in, ${f.outflow} out`} aria-pressed={sel === f.quarter} onClick={() => pick(f.quarter)}>
                <i className="i-in" style={{ height: f.inflow / mx * 100 + '%' }} /><i className="i-out" style={{ height: f.outflow / mx * 100 + '%' }} />
              </button>
            ))}
          </div>
          <div className="ql" style={{ gridTemplateColumns: `repeat(${flow.length || 1}, minmax(0,1fr))` }}>
            {flow.map(f => <span key={f.quarter}>{f.quarter.slice(2)}<br /><b>+{f.inflow} −{f.outflow}</b></span>)}
          </div>
          <p className="note">Click a quarter for the people who start or leave.</p>
          {sel && /Q\d$/.test(sel) && <Detail />}
          <h3 className="mt">Coming up</h3>
          {upcoming.length ? (
            <div className="scroll"><table className="stack">
              <thead><tr><th>Name</th><th>Organisation</th><th>Block</th><th>Change</th><th className="num">Date</th></tr></thead>
              <tbody>{upcoming.map(u => (
                <tr key={u.person_id + u.change} className={'click' + (d.rel.person(u.person_id) ? ' mine' : '')} onClick={() => { location.hash = '#/people/' + u.person_id }}>
                  <td data-l="Name">{u.name}</td><td data-l="Organisation"><OrgTag org={u.org} /></td><td data-l="Block">{blockOf(u.person_id)}</td>
                  <td data-l="Change"><Pill tone={u.change === 'Leaves' ? 'no' : ''}>{u.change}</Pill></td><td data-l="Date" className="num">{fmt(u.on_date)}</td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <p className="empty">{whole ? 'No planned starts or departures.' : 'No planned starts or departures among the people you’re responsible for.'}</p>}
        </div>
        <div>
          <h2>People per block</h2>
          {!whole && <p className="note">Only the people you’re responsible for are counted.</p>}
          <div className="legend"><span><i className="i-abn" />ABN AMRO</span><span><i className="i-tcs" />TCS</span></div>
          <div className="rows">
            {rows.map(r => (
              <BlockLink key={r.b.id} id={r.b.id} className={'row' + (d.rel.block(r.b.id) ? ' mine' : '')}>
                <span>{r.b.name}</span>
                <div className="track" title={`${r.abn} ABN AMRO, ${r.tcs} TCS`}><i className="i-abn" style={{ width: r.abn / bmax * 100 + '%' }} /><i className="i-tcs" style={{ width: r.tcs / bmax * 100 + '%' }} /></div>
                <span className="nowrap">{r.total} <span className="note">· {r.en} eng.</span></span>
              </BlockLink>
            ))}
            {!rows.length && <p className="empty">No blocks yet.</p>}
          </div>
        </div>
      </div>
    </section>
  </>)
}
