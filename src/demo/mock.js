// In-browser stand-in for Supabase, used only by the demo build (npm run build:demo).
// It mirrors supabase/migrations/001_schema.sql: the same access rules, guards and history
// triggers, so the demo behaves like the real app. Data stays in this browser.
import { seed } from './seed.js'

const KEY = 'blocks-chapters-demo-v16'
const today = () => new Date().toISOString().slice(0, 10)
const now = () => new Date().toISOString()
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36))
const clone = x => JSON.parse(JSON.stringify(x))

let db, session = null
const listeners = new Set()
function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) { const s = JSON.parse(raw); db = s.db; session = s.session; return }
  } catch { /* storage unavailable */ }
  db = seed(); session = null
}
function persist() { try { localStorage.setItem(KEY, JSON.stringify({ db, session })) } catch { /* ignore */ } }
load()

export function resetDemo() {
  db = seed(); session = null; persist()
  listeners.forEach(cb => cb('SIGNED_OUT', null))
}

// ---------------------------------------------------------------- rule helpers (as in SQL)
const uid = () => session?.user?.id || null
const meRow = () => db.people.find(p => p.user_id && p.user_id === uid())
const myId = () => meRow()?.id || null
const hasRole = r => !!meRow()?.app_roles?.includes(r)
const isOwner = () => hasRole('owner')
const canSee = pid => !!uid() && (
  pid === myId() || isOwner()
  || (hasRole('tcs_manager') && db.people.some(p => p.id === pid && p.org === 'TCS'))
  || db.block_members.some(po => po.person_id === myId() && po.role === 'Product owner'
       && db.block_members.some(m => m.block_id === po.block_id && m.person_id === pid))
  || db.chapters.some(c => c.lead_id && c.lead_id === myId()
       && db.chapter_members.some(m => m.chapter_id === c.id && m.person_id === pid)))
const canManage = pid => canSee(pid) && (pid !== myId() || isOwner())
const isPO = bid => db.block_members.some(m => m.block_id === bid && m.person_id === myId() && m.role === 'Product owner')
const canEditBlock = bid => isOwner() || hasRole('block_manager') || hasRole('roadmap_manager') || isPO(bid)
const canEditBlockTeam = bid => isOwner() || hasRole('block_manager') || hasRole('capacity_manager') || isPO(bid)
const canEditChapter = cid => isOwner() || hasRole('capacity_manager') || db.chapters.some(c => c.id === cid && c.lead_id && c.lead_id === myId())
const managePeople = () => isOwner() || hasRole('capacity_manager')
const leadsChapterOf = pid => db.chapters.some(c => c.lead_id === myId() && db.chapter_members.some(m => m.chapter_id === c.id && m.person_id === pid))
const manageOnsite = pid => (isOwner() || hasRole('tcs_manager')) && db.people.find(x => x.id === pid)?.org === 'TCS'
const vdr = () => isOwner() || hasRole('value_domain')
const canPlanRoadmap = () => vdr() || hasRole('roadmap_manager') || hasRole('block_manager') || db.block_members.some(m => m.person_id === myId() && m.role === 'Product owner')
const canEditItem = iid => {
  if (vdr()) return true
  const i = db.it_items.find(x => x.id === iid)
  if (!i || i.plan === 'it') return false
  const asg = db.it_item_blocks.filter(a => a.item_id === iid)
  return hasRole('roadmap_manager') || hasRole('block_manager') || asg.some(a => canEditBlock(a.block_id)) || (i.created_by === myId() && !asg.length)
}
const canAssignItem = (iid, bid) => vdr() || ((db.it_items.find(x => x.id === iid)?.plan ?? 'it') !== 'it' && (hasRole('roadmap_manager') || hasRole('block_manager') || canEditBlock(bid)))

const yes = () => !!uid()
const P = {
  people: { read: yes, insert: () => managePeople(), update: r => managePeople() || r.user_id === uid() || (hasRole('tcs_manager') && r.org === 'TCS'), del: () => isOwner() },
  person_details: { read: r => canSee(r.person_id), insert: r => canSee(r.person_id) || managePeople(), update: r => canSee(r.person_id), del: () => false },
  person_assessment: { read: r => canManage(r.person_id), insert: r => canManage(r.person_id), update: r => canManage(r.person_id), del: r => canManage(r.person_id) },
  person_history: { read: r => canSee(r.person_id), insert: r => canSee(r.person_id), update: r => canSee(r.person_id), del: r => canSee(r.person_id) },
  mood_log: { read: r => canSee(r.person_id), insert: r => canSee(r.person_id), update: () => false, del: r => canSee(r.person_id) && (r.author_id === myId() || isOwner()) },
  performance_log: { read: r => canManage(r.person_id), insert: r => canManage(r.person_id), update: () => false, del: r => canManage(r.person_id) && (r.author_id === myId() || isOwner()) },
  appraisals: { read: r => canManage(r.person_id) || (r.person_id === myId() && (r.shared || r.self_added)), insert: r => canManage(r.person_id) || (r.person_id === myId() && r.self_added), update: r => canManage(r.person_id), del: r => canManage(r.person_id) || (r.person_id === myId() && r.self_added) },
  learning_goals: { read: r => canSee(r.person_id), insert: r => r.person_id === myId() || isOwner(), update: r => r.person_id === myId() || isOwner(), del: () => isOwner() },
  knowledge: { read: r => canSee(r.person_id), insert: r => r.person_id === myId() || isOwner(), update: r => r.person_id === myId() || isOwner() || leadsChapterOf(r.person_id), del: r => r.person_id === myId() || isOwner() },
  onsite_visits: { read: r => canSee(r.person_id), insert: r => manageOnsite(r.person_id), update: r => manageOnsite(r.person_id), del: () => isOwner() },
  onsite_log: { read: r => canSee(r.person_id), insert: () => false, update: () => false, del: () => false },
  external_feedback: { read: r => r.person_id === myId() || canManage(r.person_id), insert: r => r.person_id === myId() || canManage(r.person_id), update: () => false, del: r => r.created_by === myId() || isOwner() },
  peer_ratings: { read: r => canManage(r.person_id) || r.rater_id === myId(), insert: r => r.rater_id === myId() && r.person_id !== myId(), update: () => false, del: r => r.rater_id === myId() || isOwner() },
  blocks: { read: yes, insert: () => isOwner() || hasRole('block_manager'), update: r => canEditBlock(r.id), del: () => isOwner() || hasRole('block_manager') },
  it_items: { read: yes, insert: r => vdr() || (r.plan !== 'it' && canPlanRoadmap()), update: r => canEditItem(r.id), del: r => canEditItem(r.id) },
  it_item_blocks: { read: yes, insert: r => canAssignItem(r.item_id, r.block_id), update: r => vdr() || canEditBlock(r.block_id), del: r => canAssignItem(r.item_id, r.block_id) },
  it_item_log: { read: yes, insert: r => r.kind === 'note' && (vdr() || canEditBlock(r.block_id)), update: () => false, del: () => false },
  it_item_assignees: { read: yes, insert: r => (vdr() || canEditBlock(r.block_id)) && db.block_members.some(m => m.block_id === r.block_id && m.person_id === r.person_id), update: () => false, del: r => vdr() || canEditBlock(r.block_id) },
  chapter_goals: { read: yes, insert: r => canEditChapter(r.chapter_id), update: r => canEditChapter(r.chapter_id), del: r => canEditChapter(r.chapter_id) },
  chapter_goal_log: { read: yes, insert: r => r.kind === 'note' && canEditChapter(db.chapter_goals.find(g => g.id === r.goal_id)?.chapter_id), update: () => false, del: () => false },
  chapters: { read: yes, insert: () => managePeople(), update: r => canEditChapter(r.id), del: () => managePeople() },
  block_members: { read: yes, insert: r => canEditBlockTeam(r.block_id), update: r => canEditBlockTeam(r.block_id), del: r => canEditBlockTeam(r.block_id) },
  chapter_members: { read: yes, insert: r => canEditChapter(r.chapter_id), update: r => canEditChapter(r.chapter_id), del: r => canEditChapter(r.chapter_id) },
}
const KEYS = {
  people: ['id'], person_details: ['person_id'], person_assessment: ['person_id'], person_history: ['id'], mood_log: ['id'], performance_log: ['id'],
  appraisals: ['id'], peer_ratings: ['id'], external_feedback: ['id'], knowledge: ['id'], learning_goals: ['id'], onsite_visits: ['id'], onsite_log: ['id'], blocks: ['id'], chapters: ['id'],
  it_items: ['id'], it_item_blocks: ['item_id', 'block_id'], it_item_log: ['id'], chapter_goals: ['id'], chapter_goal_log: ['id'], it_item_assignees: ['item_id', 'block_id', 'person_id'],
  block_members: ['block_id', 'person_id', 'role'], chapter_members: ['chapter_id', 'person_id'],
}
const DEFAULTS = {
  people: () => ({ id: uuid(), user_id: null, username: null, title: null, func: 'Engineer', app_roles: [], active: true, must_change_password: false, created_at: now(), updated_at: now() }),
  person_details: () => ({ email: null, birthday: null, join_date: null, end_date: null, mood: null, mood_note: null, aspirations: null, updated_at: now() }),
  person_assessment: () => ({ performance: null, performance_note: null, updated_at: now() }),
  person_history: () => ({ id: uuid(), kind: 'Block', role: null, from_date: null, to_date: null, created_at: now() }),
  mood_log: () => ({ id: Date.now() + Math.random(), logged_on: today(), note: null, author_id: null, created_at: now() }),
  performance_log: () => ({ id: Date.now() + Math.random(), logged_on: today(), note: null, author_id: null, created_at: now() }),
  appraisals: () => ({ id: uuid(), appraisal_date: today(), period: null, rating: null, summary: null, shared: false, self_added: false, channel: null, attachment: null, author_id: null, created_at: now() }),
  learning_goals: () => ({ id: uuid(), area: null, goal: null, rag: 'Green', status: 'Active', started_on: today(), closed_on: null, created_at: now(), updated_at: now() }),
  knowledge: () => ({ id: uuid(), category: 'Technical', area: null, tags: [], title: '', subtitle: null, level: 1, description: null, develop: false, development_wish: null, created_at: now(), updated_at: now() }),
  onsite_visits: () => ({ id: uuid(), destination: 'NL', start_date: today(), end_date: null, status: 'Proposed', note: null, created_by: null, created_at: now(), updated_at: now() }),
  onsite_log: () => ({ id: uuid(), visit_id: null, status: null, destination: null, start_date: null, end_date: null, note: null, author_id: null, created_at: now() }),
  external_feedback: () => ({ id: uuid(), from_name: null, channel: null, received_on: today(), score: null, comment: null, attachment: null, created_by: null, created_at: now() }),
  peer_ratings: () => ({ id: uuid(), comment: null, created_at: now() }),
  blocks: () => ({ id: uuid(), position: 100, purpose: null, rag: 'Green', in_control: true, status_note: null, updated_at: now() }),
  it_items: () => ({ id: uuid(), plan: 'it', type: null, impact: null, theme: null, outcome: null, leading_block_id: null, exec_owner: null, platform: null, priority: null, due_note: null, impacted_note: null, rag: null, due_date: null, description: null, created_by: null, created_at: now(), updated_at: now() }),
  it_item_blocks: () => ({ rag: null, code: null, note: null, noted_at: null, rated_by: null, rated_at: null }),
  it_item_log: () => ({ id: Date.now() + Math.random(), kind: 'note', rag: null, note: null, author_id: null, created_at: now() }),
  chapters: () => ({ id: uuid(), expertise: null, org: null, lead_id: null, lead_since: null, updated_at: now() }),
  it_item_assignees: () => ({ assigned_by: null, assigned_at: now() }),
  chapter_goals: () => ({ id: uuid(), owner: null, impact: null, due_date: null, description: null, rag: null, note: null, noted_at: null, rated_by: null, rated_at: null, created_by: null, created_at: now(), updated_at: now() }),
  chapter_goal_log: () => ({ id: Date.now() + Math.random(), kind: 'note', rag: null, note: null, author_id: null, created_at: now() }),
  block_members: () => ({ since: today(), until: null }),
  chapter_members: () => ({ since: today(), until: null }),
}
const sameKey = (t, a, b) => KEYS[t].every(k => a[k] === b[k])
const rlsError = t => ({ message: `new row violates row-level security policy for table "${t}"` })

// ---------------------------------------------------------------- guards and triggers
function beforeWrite(t, row, old) {
  if (t === 'learning_goals') {
    if (old) { row.person_id = old.person_id; row.updated_at = now(); if (row.status !== 'Active' && old.status === 'Active') row.closed_on = today(); if (row.status === 'Active') row.closed_on = null }
    if (row.status === 'Active' && db.learning_goals.filter(g => g.person_id === row.person_id && g.status === 'Active' && g.id !== row.id).length >= 3) return 'You can have at most 3 active learning goals. Complete or cancel one first.'
  }
  if (t === 'knowledge') {
    if (!(row.level >= 1 && row.level <= 4)) return 'Level must be 1 to 4'
    const k = x => [x.person_id, x.category, (x.area || '').toLowerCase(), x.title.toLowerCase()].join('|')
    if (db.knowledge.some(x => x.id !== row.id && k(x) === k(row))) return 'This topic is already rated'
  }
  if (['people', 'person_details', 'person_assessment', 'blocks', 'chapters', 'it_items'].includes(t) && old) row.updated_at = now()
  if (t === 'it_items' && !old) row.created_by = myId() || row.created_by
  if (t === 'it_item_blocks') {
    if (old && uid() && !vdr()) { row.item_id = old.item_id; row.block_id = old.block_id }
    if ((!old && row.rag) || (old && row.rag !== old.rag)) { row.rated_by = myId() || row.rated_by; row.rated_at = now() }
  }
  if (t === 'it_item_assignees' && !old) row.assigned_by = myId() || row.assigned_by
  if (t === 'chapter_goals') {
    if (!old) row.created_by = myId() || row.created_by
    if (old && uid() && !managePeople()) row.chapter_id = old.chapter_id
    if ((!old && row.rag) || (old && row.rag !== old.rag)) { row.rated_by = myId() || row.rated_by; row.rated_at = now() }
    if (!String(row.title || '').trim()) return 'Title is required'
  }
  if (t === 'chapter_goal_log' && !old && row.kind === 'note') {
    if (!String(row.note || '').trim()) return 'A note cannot be empty'
    row.author_id = myId() || row.author_id
    row.rag = db.chapter_goals.find(g => g.id === row.goal_id)?.rag || null
  }
  if (t === 'it_item_log' && !old && row.kind === 'note') {
    if (!String(row.note || '').trim()) return 'A note cannot be empty'
    row.author_id = myId() || row.author_id
    row.rag = db.it_item_blocks.find(a => a.item_id === row.item_id && a.block_id === row.block_id)?.rag || null
  }
  if (t === 'it_items' && !String(row.title || '').trim()) return 'Title is required'
  if (t === 'it_items' && row.plan !== 'it' && row.type) return 'Only IT Plan items have a type'
  if (t === 'it_items' && row.priority && !(row.plan === 'roadmap' ? ['0', '1', '2', '3'] : ['H', 'M', 'L']).includes(row.priority)) return row.plan === 'roadmap' ? 'Priority must be 0, 1, 2 or 3' : 'Priority must be H, M or L'
  if (t === 'people' && old && uid()) {
    if (!isOwner()) { row.app_roles = old.app_roles; row.user_id = old.user_id; row.username = old.username }
    if (!managePeople()) { row.org = old.org; row.func = old.func; row.active = old.active; row.must_change_password = old.must_change_password && row.must_change_password }
    // a TCS manager only sets the location of TCS colleagues
    if (!managePeople() && old.user_id !== uid()) { row.name = old.name; row.title = old.title; row.must_change_password = old.must_change_password }
  }
  if (t === 'person_details' && uid() && !isOwner() && row.person_id === myId()) row.end_date = old ? old.end_date : null
  if (t === 'appraisals') row.author_id = old ? old.author_id : (myId() || row.author_id)
  if (t === 'external_feedback' && !old) row.created_by = myId() || row.created_by
  if (t === 'knowledge' && old) {
    row.updated_at = now()
    if (!isOwner() && old.person_id !== myId()) { const level = row.level; Object.assign(row, old, { level, updated_at: row.updated_at }) }  // chapter lead: level only
  }
  if (t === 'onsite_visits') { if (old) { row.person_id = old.person_id; row.updated_at = now() } else row.created_by = myId() || row.created_by }
  if ((t === 'mood_log' || t === 'performance_log') && !old) row.author_id = myId() || row.author_id
  // performance: only the last change of a day is kept
  if (t === 'performance_log' && !old) db.performance_log = db.performance_log.filter(x => !(x.person_id === row.person_id && x.logged_on === (row.logged_on || today())))
  if (t === 'chapters' && old && row.lead_id !== old.lead_id) {
    if (old.lead_id) history(old.lead_id, 'Chapter', old.name, 'Chapter lead', old.lead_since)
    row.lead_since = row.lead_id ? today() : null
  }
  if (t === 'people' && row.username && !/^[a-z0-9._-]{3,32}$/.test(row.username)) return 'Username has an invalid format'
  if ((t === 'people' || t === 'blocks' || t === 'chapters') && !String(row.name || '').trim()) return 'Name is required'
  if (t === 'peer_ratings' && row.person_id === row.rater_id) return 'You cannot rate yourself'
  return null
}
function history(person_id, kind, name, role, from_date, to_date) {
  db.person_history.push({ ...DEFAULTS.person_history(), person_id, kind, name, role, from_date: from_date || null, to_date: to_date || today() })
}
// Current mood / performance follow the latest log entry
function syncLog(t, pid) {
  const [k, target, nk] = t === 'mood_log' ? ['mood', 'person_details', 'mood_note'] : ['performance', 'person_assessment', 'performance_note']
  const last = db[t].filter(r => r.person_id === pid).sort((a, b) => (a.logged_on + a.created_at).localeCompare(b.logged_on + b.created_at)).pop()
  let cur = db[target].find(r => r.person_id === pid)
  if (!cur) { cur = { ...DEFAULTS[target](), person_id: pid }; db[target].push(cur) }
  cur[k] = last ? last[k] : null; cur[nk] = last ? last.note : null; cur.updated_at = now()
}
function logOnsite(v, note) { db.onsite_log.push({ ...DEFAULTS.onsite_log(), visit_id: v.id, person_id: v.person_id, status: v.status, destination: v.destination, start_date: v.start_date, end_date: v.end_date, note, author_id: myId() }) }
function afterInsert(t, row) {
  if (t === 'onsite_visits') logOnsite(row, 'Visit added')
  if (t === 'mood_log' || t === 'performance_log') syncLog(t, row.person_id)
  if (t === 'it_item_blocks' && row.rag) logRating(row)
  if (t === 'chapter_goals' && row.rag) logGoal(row)
  if (t === 'it_item_assignees') logAssign(row, true)
  if (t === 'it_items' && row.rag) logOverall(row)
  if (t === 'chapter_goal_log' && row.kind === 'note') {
    const g = db.chapter_goals.find(x => x.id === row.goal_id)
    if (g) { g.note = row.note; g.noted_at = row.created_at }
  }
  if (t === 'it_item_log' && row.kind === 'note') {
    const a = db.it_item_blocks.find(x => x.item_id === row.item_id && x.block_id === row.block_id)
    if (a) { a.note = row.note; a.noted_at = row.created_at }
  }
}
function logRating(a) { db.it_item_log.push({ ...DEFAULTS.it_item_log(), item_id: a.item_id, block_id: a.block_id, kind: 'rating', rag: a.rag, author_id: a.rated_by }) }
function logGoal(g) { db.chapter_goal_log.push({ ...DEFAULTS.chapter_goal_log(), goal_id: g.id, kind: 'rating', rag: g.rag, author_id: g.rated_by }) }
function logOverall(i) { db.it_item_log.push({ ...DEFAULTS.it_item_log(), item_id: i.id, block_id: null, kind: 'rating', rag: i.rag, author_id: myId() }) }
function afterUpdate(t, row, old) {
  if (t === 'onsite_visits' && (row.status !== old.status || row.start_date !== old.start_date || (row.end_date || null) !== (old.end_date || null) || row.destination !== old.destination))
    logOnsite(row, row.status !== old.status ? `Status ${old.status} → ${row.status}` : 'Dates or destination changed')
  if (t === 'it_items' && row.rag !== old.rag) logOverall(row)
  if (t === 'it_item_blocks' && (row.code || null) !== (old.code || null))
    db.it_item_log.push({ ...DEFAULTS.it_item_log(), item_id: row.item_id, block_id: row.block_id, kind: 'code', rag: row.rag, note: row.code?.trim() ? 'Status set to ' + row.code.trim() : 'Status cleared', author_id: myId() })
  if (t === 'it_item_blocks' && row.rag !== old.rag) logRating(row)
  if (t === 'chapter_goals' && row.rag !== old.rag) logGoal(row)
}
function logAssign(r, added) {
  const p = db.people.find(x => x.id === r.person_id), a = db.it_item_blocks.find(x => x.item_id === r.item_id && x.block_id === r.block_id)
  if (!p || !a) return
  db.it_item_log.push({ ...DEFAULTS.it_item_log(), item_id: r.item_id, block_id: r.block_id, kind: 'assign', rag: a.rag, note: (added ? 'Assigned to ' : 'No longer assigned: ') + p.name, author_id: myId() })
}
function afterDelete(t, row) {
  if (t === 'it_item_assignees') logAssign(row, false)
  if (t === 'mood_log' || t === 'performance_log') syncLog(t, row.person_id)
  if (t === 'block_members') { const b = db.blocks.find(x => x.id === row.block_id); if (b) history(row.person_id, 'Block', b.name, row.role, row.since, row.until) }
  if (t === 'chapter_members') { const c = db.chapters.find(x => x.id === row.chapter_id); if (c) history(row.person_id, 'Chapter', c.name, 'Member', row.since, row.until) }
}
function cascadeDelete(t, row) {
  if (t === 'it_items') { db.it_item_blocks = db.it_item_blocks.filter(r => r.item_id !== row.id); db.it_item_log = db.it_item_log.filter(r => r.item_id !== row.id); db.it_item_assignees = db.it_item_assignees.filter(r => r.item_id !== row.id) }
  if (t === 'it_item_blocks') { db.it_item_log = db.it_item_log.filter(r => !(r.item_id === row.item_id && r.block_id === row.block_id)); db.it_item_assignees = db.it_item_assignees.filter(r => !(r.item_id === row.item_id && r.block_id === row.block_id)) }
  if (t === 'blocks') {
    db.it_item_blocks = db.it_item_blocks.filter(r => r.block_id !== row.id)
    db.it_item_log = db.it_item_log.filter(r => r.block_id !== row.id)
    db.it_item_assignees = db.it_item_assignees.filter(r => r.block_id !== row.id)
    db.it_items.forEach(i => { if (i.leading_block_id === row.id) i.leading_block_id = null })
    db.block_members.filter(m => m.block_id === row.id).forEach(m => history(m.person_id, 'Block', row.name, m.role, m.since))
    db.block_members = db.block_members.filter(m => m.block_id !== row.id)
  }
  if (t === 'chapter_goals') db.chapter_goal_log = db.chapter_goal_log.filter(r => r.goal_id !== row.id)
  if (t === 'chapters') {
    const gids = new Set(db.chapter_goals.filter(g => g.chapter_id === row.id).map(g => g.id))
    db.chapter_goals = db.chapter_goals.filter(g => g.chapter_id !== row.id)
    db.chapter_goal_log = db.chapter_goal_log.filter(r => !gids.has(r.goal_id))
    db.chapter_members.filter(m => m.chapter_id === row.id).forEach(m => history(m.person_id, 'Chapter', row.name, 'Member', m.since))
    if (row.lead_id) history(row.lead_id, 'Chapter', row.name, 'Chapter lead', row.lead_since)
    db.chapter_members = db.chapter_members.filter(m => m.chapter_id !== row.id)
  }
  if (t === 'people') {
    for (const tt of ['person_details', 'person_assessment', 'person_history', 'mood_log', 'performance_log', 'appraisals', 'external_feedback', 'knowledge', 'learning_goals', 'onsite_visits', 'onsite_log', 'block_members', 'chapter_members']) db[tt] = db[tt].filter(r => r.person_id !== row.id)
    db.peer_ratings = db.peer_ratings.filter(r => r.person_id !== row.id && r.rater_id !== row.id)
    db.it_item_assignees = db.it_item_assignees.filter(r => r.person_id !== row.id)
    db.chapters.forEach(c => { if (c.lead_id === row.id) c.lead_id = null })
    db.appraisals.forEach(a => { if (a.author_id === row.id) a.author_id = null })
    db.it_item_blocks.forEach(a => { if (a.rated_by === row.id) a.rated_by = null })
    db.it_item_log.forEach(a => { if (a.author_id === row.id) a.author_id = null })
    if (row.user_id) db.users = db.users.filter(u => u.id !== row.user_id)
  }
}

// ---------------------------------------------------------------- query builder
class Query {
  constructor(t) { this.t = t; this.op = 'select'; this.filters = []; this.sorts = []; this.max = null; this.one = false; this.returning = false }
  select() { if (this.op === 'select') this.op = 'select'; else this.returning = true; return this }
  insert(rows) { this.op = 'insert'; this.payload = rows; return this }
  update(patch) { this.op = 'update'; this.payload = patch; return this }
  upsert(rows) { this.op = 'upsert'; this.payload = rows; return this }
  delete() { this.op = 'delete'; return this }
  eq(k, v) { this.filters.push(r => r[k] === v); return this }
  neq(k, v) { this.filters.push(r => r[k] !== v); return this }
  in(k, vs) { const set = new Set(vs); this.filters.push(r => set.has(r[k])); return this }
  match(o) { Object.entries(o).forEach(([k, v]) => this.eq(k, v)); return this }
  order(k, o = {}) { this.sorts.push({ k, asc: o.ascending !== false, nullsFirst: o.nullsFirst }); return this }
  limit(n) { this.max = n; return this }
  maybeSingle() { this.one = true; return this }
  single() { this.one = true; return this }
  then(res, rej) { return Promise.resolve().then(() => this.run()).then(res, rej) }
  run() {
    const t = this.t, pol = P[t]
    if (!db[t]) return { data: null, error: { message: `Unknown table ${t}` } }
    const match = r => this.filters.every(f => f(r))
    let out
    try {
      if (this.op === 'select') {
        out = db[t].filter(r => pol.read(r) && match(r))
        if (this.sorts.length) {
          out.sort((a, b) => {
            for (const { k, asc, nullsFirst } of this.sorts) {
              const x = a[k], y = b[k]
              if (x == null || y == null) { if (x == null && y == null) continue; return (x == null) === !!nullsFirst ? -1 : 1 }
              if (x !== y) return (x < y ? -1 : 1) * (asc ? 1 : -1)
            }
            return 0
          })
        }
        if (this.max) out = out.slice(0, this.max)
      } else if (this.op === 'insert' || this.op === 'upsert') {
        const rows = Array.isArray(this.payload) ? this.payload : [this.payload]
        out = []
        for (const input of rows) {
          const existing = this.op === 'upsert' ? db[t].find(r => sameKey(t, r, input)) : null
          if (existing) {
            if (!(pol.read(existing) && pol.update(existing))) return { data: null, error: rlsError(t) }
            const row = { ...existing, ...clone(input) }
            const e = beforeWrite(t, row, existing); if (e) return { data: null, error: { message: e } }
            if (!pol.update(row)) return { data: null, error: rlsError(t) }
            const prev = { ...existing }; Object.assign(existing, row); afterUpdate(t, existing, prev); out.push(existing)
          } else {
            const row = { ...DEFAULTS[t](), ...clone(input) }
            if (KEYS[t].length > 1 || t.startsWith('person_') && t !== 'person_history') {
              if (db[t].some(r => sameKey(t, r, row))) return { data: null, error: { message: 'duplicate key value violates unique constraint' } }
            }
            if (t === 'people' && row.username && db.people.some(p => p.username === row.username)) return { data: null, error: { message: 'That username is already taken' } }
            const e = beforeWrite(t, row, null); if (e) return { data: null, error: { message: e } }
            if (!pol.insert(row)) return { data: null, error: rlsError(t) }
            db[t].push(row); afterInsert(t, row); out.push(row)
          }
        }
        if (!this.returning) out = null
      } else if (this.op === 'update') {
        const targets = db[t].filter(r => pol.read(r) && pol.update(r) && match(r))
        out = []
        for (const old of targets) {
          const row = { ...old, ...clone(this.payload) }
          const e = beforeWrite(t, row, old); if (e) return { data: null, error: { message: e } }
          if (!pol.update(row)) return { data: null, error: rlsError(t) }
          const prev = { ...old }; Object.assign(old, row); afterUpdate(t, old, prev); out.push(old)
        }
        out = out.filter(r => pol.read(r))
        if (!this.returning) out = null
      } else if (this.op === 'delete') {
        const targets = db[t].filter(r => pol.read(r) && pol.del(r) && match(r))
        for (const r of targets) {
          cascadeDelete(t, r)
          db[t] = db[t].filter(x => x !== r)
          afterDelete(t, r)
        }
        out = this.returning ? targets : null
      }
    } catch (err) { return { data: null, error: { message: err.message } } }
    if (this.op !== 'select') persist()
    out = out == null ? out : clone(out)
    if (this.one) return { data: out?.[0] ?? null, error: null }
    return { data: out, error: null }
  }
}

// ---------------------------------------------------------------- functions (rpc)
const quarterStart = d => { const x = new Date(d + 'T00:00:00'); return new Date(x.getFullYear(), Math.floor(x.getMonth() / 3) * 3, 1) }
const qLabel = d => `${d.getFullYear()} Q${Math.floor(d.getMonth() / 3) + 1}`
const RPC = {
  knowledge_vocab() {
    const out = []
    for (const k of db.knowledge) {
      k.tags.forEach(t => out.push({ kind: 'tag', title: null, value: t }))
      out.push({ kind: 'title', title: k.category, value: k.title })
      if (k.subtitle) out.push({ kind: 'subtitle', title: k.title, value: k.subtitle })
    }
    return out
  },
  archive_ended_memberships() {
    const t = today(); let n = 0
    // people whose end date has passed no longer work on the account
    for (const det of db.person_details.filter(x => x.end_date && x.end_date < t)) {
      for (const tt of ['block_members', 'chapter_members']) db[tt].forEach(m => { if (m.person_id === det.person_id) m.until = m.until && m.until < det.end_date ? m.until : det.end_date })
      db.chapters.forEach(c => { if (c.lead_id === det.person_id) c.lead_id = null })
      const p = db.people.find(x => x.id === det.person_id); if (p?.active) { p.active = false; n++ }
    }
    for (const tt of ['block_members', 'chapter_members']) {
      const gone = db[tt].filter(m => m.until && m.until < t)
      db[tt] = db[tt].filter(m => !(m.until && m.until < t))
      gone.forEach(m => afterDelete(tt, m)); n += gone.length
    }
    if (n) persist()
    return n
  },
  my_feedback() {
    return db.peer_ratings.filter(r => r.person_id === myId()).sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(r => ({ id: r.id, score: r.score, comment: r.comment, created_at: r.created_at }))
  },
  headcount() {
    if (!vdr()) return []
    const t = today(), out = {}
    for (const p of db.people) {
      const d = db.person_details.find(x => x.person_id === p.id) || {}
      if (p.active && (!d.join_date || d.join_date <= t) && (!d.end_date || d.end_date > t)) out[p.org] = (out[p.org] || 0) + 1
    }
    return Object.entries(out).map(([org, total]) => ({ org, total }))
  },
  capacity_flow({ from_date, to_date }) {
    if (!vdr()) return []
    const rows = [], end = new Date(to_date + 'T00:00:00')
    for (let q = quarterStart(from_date); q <= end; q = new Date(q.getFullYear(), q.getMonth() + 3, 1)) {
      const label = qLabel(q), inQ = d => d && qLabel(quarterStart(d)) === label
      rows.push({ quarter: label, inflow: db.person_details.filter(d => inQ(d.join_date)).length, outflow: db.person_details.filter(d => inQ(d.end_date)).length })
    }
    return rows
  },
  capacity_upcoming() {
    if (!vdr()) return []
    const t = today(), out = []
    for (const p of db.people) {
      const d = db.person_details.find(x => x.person_id === p.id); if (!d) continue
      if (d.join_date > t) out.push({ person_id: p.id, name: p.name, org: p.org, change: 'Starts', on_date: d.join_date })
      if (d.end_date && d.end_date >= t) out.push({ person_id: p.id, name: p.name, org: p.org, change: 'Leaves', on_date: d.end_date })
    }
    return out.sort((a, b) => a.on_date.localeCompare(b.on_date))
  },
  mark_left({ pid, end_on }) {
    if (!managePeople()) throw new Error('Only owners and capacity managers can mark people as left')
    if (pid === myId()) throw new Error('You cannot mark yourself as left')
    let d = db.person_details.find(x => x.person_id === pid)
    if (!d) { d = { ...DEFAULTS.person_details(), person_id: pid }; db.person_details.push(d) }
    d.end_date = d.end_date || end_on || today()
    db.block_members.filter(m => m.person_id === pid).forEach(m => { db.block_members = db.block_members.filter(x => x !== m); afterDelete('block_members', m) })
    db.chapter_members.filter(m => m.person_id === pid).forEach(m => { db.chapter_members = db.chapter_members.filter(x => x !== m); afterDelete('chapter_members', m) })
    db.chapters.forEach(c => { if (c.lead_id === pid) { history(pid, 'Chapter', c.name, 'Chapter lead', c.lead_since); c.lead_id = null; c.lead_since = null } })
    const p = db.people.find(x => x.id === pid); if (p) p.active = false
    return null
  },
}

// ---------------------------------------------------------------- admin-users edge function
function tempPassword() {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ', lower = 'abcdefghijkmnopqrstuvwxyz', digits = '23456789', all = upper + lower + digits
  const pick = s => s[Math.floor(Math.random() * s.length)]
  const c = [pick(upper), pick(lower), pick(digits), ...Array.from({ length: 9 }, () => pick(all))]
  return c.sort(() => Math.random() - .5).join('')
}
function adminUsers(body) {
  if (!uid()) return [401, { error: 'Not logged in' }]
  if (!isOwner()) return [403, { error: 'Only owners can manage logins' }]
  const person = db.people.find(p => p.id === body.person_id)
  if (!person) return [404, { error: 'Person not found' }]
  if (body.action === 'create_login') {
    const username = String(body.username || '').trim().toLowerCase()
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) return [400, { error: 'Username: 3–32 characters, letters, digits, dot, dash or underscore' }]
    if (person.user_id) return [409, { error: 'This person already has a login' }]
    if (db.people.some(p => p.username === username && p.id !== person.id)) return [409, { error: 'That username is already taken' }]
    const password = tempPassword(), id = uuid()
    db.users.push({ id, username, password })
    Object.assign(person, { user_id: id, username, must_change_password: true })
    return [200, { username, password }]
  }
  if (body.action === 'reset_password') {
    if (!person.user_id) return [409, { error: 'This person has no login yet' }]
    const password = tempPassword()
    db.users.find(u => u.id === person.user_id).password = password
    person.must_change_password = true
    return [200, { username: person.username, password }]
  }
  if (body.action === 'remove_login') {
    if (person.id === myId()) return [400, { error: 'You cannot remove your own login' }]
    db.users = db.users.filter(u => u.id !== person.user_id)
    Object.assign(person, { user_id: null, must_change_password: false })
    return [200, { ok: true }]
  }
  return [400, { error: 'Unknown action' }]
}

// ---------------------------------------------------------------- client
const wait = () => new Promise(r => setTimeout(r, 120))
export const mockClient = {
  from: t => new Query(t),
  async rpc(name, args = {}) {
    await wait()
    try { const data = RPC[name](args); persist(); return { data: clone(data), error: null } }
    catch (e) { return { data: null, error: { message: e.message } } }
  },
  // Private screenshot storage: files are kept as data URLs, readable like the rows they belong to
  storage: {
    from: () => ({
      async upload(path, file) {
        await wait()
        const pid = path.split('/')[0]
        if (!(pid === myId() || canManage(pid))) return { data: null, error: { message: 'new row violates row-level security policy' } }
        if (file.size > 1.5 * 1024 * 1024) return { data: null, error: { message: 'In the demo, screenshots can be at most 1.5 MB' } }
        const url = await new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = fail; r.readAsDataURL(file) })
        ;(db.files ||= {})[path] = url; persist()
        return { data: { path }, error: null }
      },
      async createSignedUrl(path) {
        const pid = path.split('/')[0]
        const url = (pid === myId() || canManage(pid)) && db.files?.[path]
        return url ? { data: { signedUrl: url }, error: null } : { data: null, error: { message: 'Object not found' } }
      },
      async remove(paths) { for (const p of paths) delete db.files?.[p]; persist(); return { data: [], error: null } },
    }),
  },
  functions: {
    async invoke(name, { body }) {
      await wait()
      const [status, res] = name === 'admin-users' ? adminUsers(body) : [404, { error: 'Unknown function' }]
      persist()
      if (status >= 400) return { data: null, error: { message: 'Edge Function returned a non-2xx status code', context: { json: async () => res } } }
      return { data: res, error: null }
    },
  },
  auth: {
    async getSession() { return { data: { session } } },
    onAuthStateChange(cb) { listeners.add(cb); return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } } },
    async signInWithPassword({ email, password }) {
      await wait()
      const username = email.split('@')[0]
      const u = db.users.find(x => x.username === username && x.password === password)
      if (!u) return { data: null, error: { status: 400, message: 'Invalid login credentials' } }
      session = { user: { id: u.id } }; persist()
      listeners.forEach(cb => cb('SIGNED_IN', session))
      return { data: { session }, error: null }
    },
    async signOut() { session = null; persist(); listeners.forEach(cb => cb('SIGNED_OUT', null)); return { error: null } },
    async updateUser({ password }) {
      const u = db.users.find(x => x.id === uid())
      if (!u) return { error: { message: 'Not logged in' } }
      u.password = password; persist()
      return { data: {}, error: null }
    },
  },
}
