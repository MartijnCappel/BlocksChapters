import { useEffect, useState } from 'react'
import { supabase, fmt, byRelevance } from '../lib.js'
import { useApp, OrgTag, Pill, link, BlockLink } from '../ui.jsx'
import { teamOf } from './Blocks.jsx'

export default function Capacity() {
  const d = useApp()
  const [hc, setHc] = useState([])
  const [flow, setFlow] = useState([])
  const [upcoming, setUpcoming] = useState([])
  useEffect(() => {
    const now = new Date()
    const from = new Date(now.getFullYear(), now.getMonth() - 15, 1).toISOString().slice(0, 10)
    const to = new Date(now.getFullYear(), now.getMonth() + 6, 1).toISOString().slice(0, 10)
    supabase.rpc('headcount').then(r => setHc(r.data || []))
    supabase.rpc('capacity_flow', { from_date: from, to_date: to }).then(r => setFlow(r.data || []))
    supabase.rpc('capacity_upcoming').then(r => setUpcoming(r.data || []))
  }, [d.people])

  const n = org => hc.find(h => h.org === org)?.total || 0
  const engineers = d.people.filter(p => p.active && p.func === 'Engineer').length
  const mx = Math.max(1, ...flow.flatMap(f => [f.inflow, f.outflow]))
  const rows = [...d.blocks].sort(byRelevance(d.rel, 'block')).map(b => {
    const t = teamOf(d, b.id)
    return { b, total: t.length, abn: t.filter(m => m.p.org === 'ABN AMRO').length, tcs: t.filter(m => m.p.org === 'TCS').length, en: t.filter(m => m.role === 'Engineer').length }
  })
  const bmax = Math.max(1, ...rows.map(r => r.total))
  const ins = upcoming.filter(u => u.change === 'Starts').length, outs = upcoming.filter(u => u.change === 'Leaves').length

  return (<>
    <section className="band hero">
      <div className="figs">
        <div><div className="big">{n('ABN AMRO') + n('TCS')}</div><span>people at the account now</span></div>
        <div className="fig"><b>{n('ABN AMRO')} / {n('TCS')}</b><span>ABN AMRO / TCS</span></div>
        <div className="fig"><b>{engineers}</b><span>engineers</span></div>
        {d.perms.seeCapacityNames && <div className="fig"><b>+{ins} / −{outs}</b><span>planned inflow / outflow</span></div>}
      </div>
    </section>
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
          ) : <p className="empty">{d.perms.seeCapacityNames ? 'No planned starts or departures.' : 'No planned starts or departures among the people you’re responsible for.'}</p>}
        </div>
        <div>
          <h2>People per block</h2>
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
