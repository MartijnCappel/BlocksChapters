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
