import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { cls, fmt, newId, RAG_LABEL } from './lib.js'

export const AppCtx = createContext(null)
export const useApp = () => useContext(AppCtx)

export const OrgTag = ({ org }) => org ? <span className={'org ' + (org === 'TCS' ? 'tcs' : 'abn')}>{org}</span> : null
export const Pill = ({ children, tone }) => <span className={'pill ' + cls(tone ?? children)}>{children}</span>
export const Rag = ({ rag }) => <span className={'rag ' + (rag || '')} title={'RAG: ' + (rag || 'not set')} />
export const Impact = ({ v }) => v ? <span className={'impact i' + v.split('/').pop()} title={'Impact ' + v}>{v}</span> : <span className="impact none" title="Impact not set">–</span>

// RAG dot that opens a small picker; grey = not rated
export function RagPicker({ value, onPick, disabled, label = 'Rating' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = e => { if (!ref.current?.contains(e.target)) setOpen(false) }
    const esc = e => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])
  if (disabled) return <span className="ragpick ro" title={value ? RAG_LABEL[value] : 'Not rated'}><span className={'rag ' + (value || '')} /></span>
  return (
    <span className="ragpick" ref={ref}>
      <button type="button" className="ragbtn" aria-label={`${label}: ${value ? RAG_LABEL[value] : 'not rated'} — change`} aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <span className={'rag ' + (value || '')} />
      </button>
      {open && (
        <span className="ragmenu" role="menu">
          {['Green', 'Amber', 'Red', 'Black', null].map(r => (
            <button type="button" role="menuitem" key={r || 'none'} aria-current={value === r} onClick={() => { setOpen(false); if (r !== value) onPick(r) }}>
              <span className={'rag ' + (r || '')} />{r ? RAG_LABEL[r] : 'Not rated'}{r === 'Black' && <span className="note"> · black</span>}
            </button>
          ))}
        </span>
      )}
    </span>
  )
}
export const Empty = ({ title, children }) => (
  <div className="panel empty-state"><h3>{title}</h3><p className="note">{children}</p></div>
)
export const link = to => '#/' + to
// Link to a block page, or plain text for people who may not open that block
export function BlockLink({ id, className = '', children, ...rest }) {
  const d = useApp()
  return d.perms.openBlock(id)
    ? <a className={className} href={link('blocks/' + id)} {...rest}>{children}</a>
    : <span className={(className + ' locked').trim()} title="Only people in this block and people with a value-domain role can open it">{children}</span>
}
export const MineTag = ({ reason }) => reason ? <span className="mine-tag">{reason}</span> : null

// Text, date, textarea or select that saves when it loses focus or changes
export function Field({ label, value, type = 'text', options, disabled, onSave, wide, placeholder }) {
  const [v, setV] = useState(value ?? '')
  useEffect(() => setV(value ?? ''), [value])
  const commit = nv => { if ((nv ?? '') !== (value ?? '')) onSave(nv === '' ? null : nv) }
  let input
  if (disabled) {
    const opt = Array.isArray(options) ? options.find(o => (Array.isArray(o) ? o[0] : o) === value) : undefined
    const shown = Array.isArray(options) ? (Array.isArray(opt) ? opt[1] : opt ?? value) : type === 'date' ? fmt(value) : value
    input = <div className="ro">{shown || '—'}</div>
  } else if (Array.isArray(options)) {
    input = (
      <select value={v} onChange={e => { setV(e.target.value); commit(e.target.value) }}>
        <option value="">—</option>
        {options.map(o => { const [ov, ol] = Array.isArray(o) ? o : [o, o]; return <option key={ov} value={ov}>{ol}</option> })}
      </select>
    )
  } else if (type === 'area') {
    input = <textarea value={v} placeholder={placeholder} onChange={e => setV(e.target.value)} onBlur={() => commit(v)} />
  } else {
    input = <input type={type} value={v} placeholder={placeholder} onChange={e => setV(e.target.value)} onBlur={() => commit(v)}
      onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} />
  }
  return <label className={'f' + (wide || type === 'area' ? ' wide' : '')}><span>{label}</span>{input}</label>
}

export function Scale({ labels, value, onPick, disabled }) {
  return (
    <div className="scale" role="group">
      {labels.map((l, i) => (
        <button key={l} type="button" aria-pressed={value === i + 1} disabled={disabled} onClick={() => onPick(i + 1)}>
          {i + 1} · {l}
        </button>
      ))}
    </div>
  )
}

// Table of items with inline status changes, remove and an add form
export function ListEditor({ spec, items = [], editable, onChange, note }) {
  const formRef = useRef(null)
  const dateField = spec.fields.find(f => f[2] === 'date')
  const rows = [...items].sort((a, b) => dateField ? (a[dateField[0]] || '9').localeCompare(b[dateField[0]] || '9') : 0)
  const setItem = (id, k, val) => onChange(items.map(i => i.id === id ? { ...i, [k]: val } : i))
  const add = e => {
    e.preventDefault()
    const v = Object.fromEntries(new FormData(e.currentTarget))
    onChange([...items, { id: newId(), ...v }])
    formRef.current.reset()
  }
  return (
    <section className="sec">
      <h3>{spec.title} <span className="n">{items.length}</span></h3>
      {note}
      {rows.length ? (
        <div className="scroll"><table className="stack">
          <thead><tr>{spec.fields.map(f => <th key={f[0]}>{f[1]}</th>)}{editable && <th><span className="sr">Remove</span></th>}</tr></thead>
          <tbody>{rows.map(r => (
            <tr key={r.id}>
              {spec.fields.map(([k, l, t]) => (
                <td key={k} data-l={l}>
                  {Array.isArray(t)
                    ? editable
                      ? <select aria-label={l} value={r[k] || ''} onChange={e => setItem(r.id, k, e.target.value)}>{t.map(o => <option key={o}>{o}</option>)}</select>
                      : <Pill>{r[k] || '—'}</Pill>
                    : t === 'date' ? <span className="nowrap">{fmt(r[k])}</span> : (r[k] || '—')}
                </td>
              ))}
              {editable && <td className="num"><button className="x" aria-label="Remove" onClick={() => onChange(items.filter(i => i.id !== r.id))}>×</button></td>}
            </tr>
          ))}</tbody>
        </table></div>
      ) : <p className="empty">Nothing recorded yet.</p>}
      {editable && (
        <form className="add" ref={formRef} onSubmit={add}>
          {spec.fields.map(([k, l, t]) => Array.isArray(t)
            ? <select key={k} name={k} aria-label={l} defaultValue={t[0]}>{t.map(o => <option key={o}>{o}</option>)}</select>
            : <input key={k} name={k} type={t} placeholder={l} aria-label={l} required={k === 'title'} />)}
          <button className="btn">Add</button>
        </form>
      )}
    </section>
  )
}

export function Dialog({ title, onClose, children }) {
  useEffect(() => {
    const k = e => e.key === 'Escape' && onClose()
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="overlay" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={title}>
        <div className="dialog-head"><h2>{title}</h2><button className="x" aria-label="Close" onClick={onClose}>×</button></div>
        {children}
      </div>
    </div>
  )
}

export async function copyText(text, el) {
  try { await navigator.clipboard.writeText(text); return true } catch {
    if (el) { el.select(); try { return document.execCommand('copy') } catch { return false } }
    return false
  }
}

// ---------------------------------------------------------------- tabs with simple icons
// Line icons (24×24, stroke) drawn for this app; one per tab key.
const ICONS = {
  about: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></>,
  teams: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  work: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8l1.5 1.5L12 7M8 14l1.5 1.5L12 13M14.5 8.5H17M14.5 14.5H17" /></>,
  knowledge: <><path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z" /><path d="M4 20a2 2 0 0 0 2 1h13v-3M9 7h6M9 11h5" /></>,
  mood: <><circle cx="12" cy="12" r="9" /><path d="M8.5 14.5c1 1.3 2.2 2 3.5 2s2.5-.7 3.5-2M9 9.5v.5M15 9.5v.5" /></>,
  onsite: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z" /></>,
  perf: <><circle cx="12" cy="9" r="6" /><path d="M8.5 13.8L7 21l5-2.5 5 2.5-1.5-7.2" /></>,
  feedback: <path d="M4 5h16v11H9l-5 4z" />,
  admin: <><circle cx="8" cy="15" r="4" /><path d="M11 12l9-9M16 7l2.5 2.5M18.5 4.5L21 7" /></>,
  status: <path d="M3 12h4l3-7 4 14 3-7h4" />,
  team: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5" /><circle cx="17" cy="9" r="2.5" /><path d="M17 14c2.3 0 4 1.5 4.5 4" /></>,
  members: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5" /><circle cx="17" cy="9" r="2.5" /><path d="M17 14c2.3 0 4 1.5 4.5 4" /></>,
  milestone: <path d="M5 21V4M5 4h11l-2 4 2 4H5" />,
  roadmap: <><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" /><path d="M9 4v14M15 6v14" /></>,
  it: <><rect x="3" y="4" width="18" height="7" rx="1.5" /><rect x="3" y="13" width="18" height="7" rx="1.5" /><path d="M7 7.5h.01M7 16.5h.01M11 7.5h6M11 16.5h6" /></>,
  expertise: <path d="M3 17l6-6 4 4 8-8M15 7h6v6" />,
  capacity: <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />,
}
export function Tabs({ items, value, onPick, label, hrefFor }) {
  return (
    <nav className="itabs" role="tablist" aria-label={label}>
      {items.map(([k, l, n, icon]) => {
        const inner = <>
          <span className="ti"><svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[icon || k] || ICONS.info}</svg>{n ? <span className="tn">{n}</span> : null}</span>
          <span className="sr">{l}{n ? ` (${n})` : ''}</span>
        </>
        return hrefFor
          ? <a key={k} role="tab" href={hrefFor(k)} title={l} aria-selected={value === k} aria-current={value === k ? 'page' : undefined} className={value === k ? 'on' : ''}>{inner}</a>
          : <button key={k} type="button" role="tab" title={l} aria-selected={value === k} className={value === k ? 'on' : ''} onClick={() => onPick(k)}>{inner}</button>
      })}
    </nav>
  )
}

// Searching colleagues: every word must appear in their name, title, function, blocks or chapters
export function matchPerson(d, p, q) {
  const words = (q || '').toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const blocks = d.bm.filter(m => m.person_id === p.id).map(m => d.blocks.find(b => b.id === m.block_id)?.name)
  const chapters = [...d.cm.filter(m => m.person_id === p.id).map(m => d.chapters.find(c => c.id === m.chapter_id)?.name),
    ...d.chapters.filter(c => c.lead_id === p.id).map(c => c.name)]
  const hay = [p.name, p.func, p.title, p.org, ...blocks, ...chapters].filter(Boolean).join(' ').toLowerCase()
  return words.every(w => hay.includes(w))
}

// A summary number on a dashboard that can be clicked to show the data behind it
export function FigButton({ on, onClick, big, children }) {
  return <button type="button" className={(big ? 'figbig' : 'fig') + ' figbtn'} aria-pressed={!!on} onClick={onClick}>{children}</button>
}
