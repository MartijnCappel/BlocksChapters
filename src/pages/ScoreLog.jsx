import { useState } from 'react'
import { fmt } from '../lib.js'
import { Dialog, Scale } from '../ui.jsx'

// Pick a score, add an optional note, save it as a new log entry
export function ScoreLogger({ labels, current, onSave, noun }) {
  const [v, setV] = useState(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  async function save(e) {
    e.preventDefault()
    if (!v) return
    setBusy(true)
    if (await onSave(v, note.trim() || null)) { setV(null); setNote('') }
    setBusy(false)
  }
  return (
    <form className="logger" onSubmit={save}>
      <div className="logger-now">Current {noun}: <b>{current ? `${current} · ${labels[current - 1]}` : 'not logged yet'}</b></div>
      <Scale labels={labels} value={v} onPick={setV} />
      <div className="add">
        <input className="grow3" value={note} onChange={e => setNote(e.target.value)} placeholder="Note (optional) — what is behind this score?" aria-label={`Note with this ${noun}`} />
        <button className="btn" disabled={!v || busy}>{busy ? 'Saving…' : `Save ${noun} to log`}</button>
      </div>
    </form>
  )
}

// Bars of the scores over time; clicking opens the full history
export function ScoreGraph({ entries, labels, title, onOpen }) {
  if (!entries.length) return <p className="empty">No {title.toLowerCase()} logged yet.</p>
  const shown = entries.slice(-20)
  const lastE = entries[entries.length - 1]
  const avg = (entries.reduce((a, e) => a + e.score, 0) / entries.length).toFixed(1)
  return (
    <button type="button" className="graph" onClick={onOpen} aria-label={`${title}: show history of ${entries.length} entries`}>
      <span className="graph-bars" aria-hidden="true">
        {shown.map((e, i) => (
          <i key={e.id ?? i} className={'s' + e.score} style={{ height: e.score * 20 + '%' }} title={`${fmt(e.date)}: ${e.score} · ${labels[e.score - 1]}`} />
        ))}
      </span>
      <span className="graph-cap">
        <span><b>{title}</b> · latest {lastE.score} · {labels[lastE.score - 1]} · average {avg} · {entries.length} {entries.length === 1 ? 'entry' : 'entries'} since {fmt(entries[0].date)}</span>
        <span className="graph-link">Show history →</span>
      </span>
    </button>
  )
}

// Full log, newest first; rows can be removed by whoever logged them (or an owner)
export function HistoryDialog({ title, entries, labels, onClose, onDelete, byLabel = 'Logged by' }) {
  const rows = [...entries].reverse()
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="scroll"><table className="stack">
        <thead><tr><th>Date</th><th>Score</th><th>Note</th><th>{byLabel}</th>{onDelete && <th><span className="sr">Remove</span></th>}</tr></thead>
        <tbody>{rows.map(e => (
          <tr key={e.id}>
            <td data-l="Date" className="nowrap">{fmt(e.date)}</td>
            <td data-l="Score" className="nowrap"><span className={'score s' + e.score}>{e.score}</span> {labels[e.score - 1]}</td>
            <td data-l="Note">{e.note || '—'}</td>
            <td data-l={byLabel}>{e.by || '—'}</td>
            {onDelete && <td className="num">{e.canDelete && <button className="x" aria-label="Remove entry" onClick={() => onDelete(e)}>×</button>}</td>}
          </tr>
        ))}</tbody>
      </table></div>
      <p className="note">You can remove entries you logged yourself; the current score then falls back to the previous entry.</p>
    </Dialog>
  )
}
