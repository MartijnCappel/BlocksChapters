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
  const ins = upcoming.filter(u => u.change === 'Starts').length, outs = upcoming.filter(u => u.change === 'Leaves').length

  return (<>
    <section className="band hero">
      <div className="figs">
        <div><div className="big">{n('ABN AMRO') + n('TCS')}</div><span>{whole ? 'people at the account now' : 'of your people at the account now'}</span></div>
        <div className="fig"><b>{n('ABN AMRO')} / {n('TCS')}</b><span>ABN AMRO / TCS</span></div>
        <div className="fig"><b>{engineers}</b><span>engineers</span></div>
        <div className="fig"><b>+{ins} / −{outs}</b><span>planned inflow / outflow</span></div>
      </div>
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
              <div key={f.quarter} className="q" title={`${f.quarter}: +${f.inflow} / −${f.outflow}`}>
                <i className="i-in" style={{ height: f.inflow / mx * 100 + '%' }} /><i className="i-out" style={{ height: f.outflow / mx * 100 + '%' }} />
              </div>
            ))}
          </div>
          <div className="ql" style={{ gridTemplateColumns: `repeat(${flow.length || 1}, minmax(0,1fr))` }}>
            {flow.map(f => <span key={f.quarter}>{f.quarter.slice(2)}<br /><b>+{f.inflow} −{f.outflow}</b></span>)}
          </div>
          <h3 className="mt">Coming up</h3>
          {upcoming.length ? (
            <div className="scroll"><table className="stack">
              <thead><tr><th>Name</th><th>Organisation</th><th>Change</th><th className="num">Date</th></tr></thead>
              <tbody>{upcoming.map(u => (
                <tr key={u.person_id + u.change} className={'click' + (d.rel.person(u.person_id) ? ' mine' : '')} onClick={() => { location.hash = '#/people/' + u.person_id }}>
                  <td data-l="Name">{u.name}</td><td data-l="Organisation"><OrgTag org={u.org} /></td>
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
