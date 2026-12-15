import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const DEMO = import.meta.env.MODE === 'demo'
export const configured = DEMO || Boolean(url && key)
// The demo build swaps Supabase for an in-browser stand-in with the same access rules
export const supabase = DEMO ? (await import('./demo/mock.js')).mockClient : configured ? createClient(url, key) : null
export const LOGIN_DOMAIN = import.meta.env.VITE_LOGIN_DOMAIN || 'login.blocks-chapters.app'
export const APP_URL = () => import.meta.env.MODE === 'demo' ? 'https://<your app address>' : import.meta.env.VITE_APP_URL || window.location.origin + window.location.pathname

export const ORGS = ['ABN AMRO', 'TCS']
export const FUNCS = ['Product owner', 'Business developer', 'Engineer', 'Chapter lead', 'Manager', 'Other']
export const BLOCK_ROLES = ['Product owner', 'Business developer', 'Engineer', 'Other']
export const MOOD = ['Low', 'Strained', 'OK', 'Good', 'Great']
export const PERF = ['Below', 'Developing', 'Solid', 'Strong', 'Outstanding']
export const APP_ROLES = [
  ['owner', 'Owner', 'Overarching: sees and manages everything, creates logins'],
  ['tcs_manager', 'TCS manager', 'Sees and manages details of all TCS colleagues'],
  ['block_manager', 'Block manager', 'Edits every block and its team'],
  ['roadmap_manager', 'Roadmap manager', 'Edits roadmap and milestones of every block'],
  ['capacity_manager', 'Capacity manager', 'Adds people, manages chapters and memberships'],
  ['value_domain', 'Value Domain Responsibility', 'Opens the IT Plan and Capacity tabs; creates IT Plan items and assigns them to blocks'],
]
export const IT_TYPES = ['LCM', 'KLO', 'Tech debt']
// The three kinds of plan items shown on a block page
export const PLANS = {
  milestone: { title: 'Important milestones', one: 'milestone', add: 'New milestone', empty: 'No milestones for this block yet.' },
  roadmap: { title: 'Strategic Roadmap', one: 'Strategic Roadmap item', add: 'New roadmap item', empty: 'No roadmap items for this block yet.' },
  it: { title: 'IT Plan', one: 'IT Plan item', add: 'New item for this block', empty: 'No IT Plan items assigned to this block.' },
}
export const IT_TYPE_LABEL = { LCM: 'Lifecycle management', KLO: 'Keep the lights on', 'Tech debt': 'Technical debt' }
export const IMPACT = ['XS', 'S', 'M', 'L', 'XL']
// Strategic Roadmap priority as in the sheet: 0-3
export const PRIORITY = [['0', 'Priority 0'], ['1', 'Priority 1'], ['2', 'Priority 2'], ['3', 'Priority 3']]
// Strategic Roadmap impact as in the sheet: S, M, H or a range such as S/M
export const IMPACT_RM = ['S', 'M', 'H']
// IT Plan priority
export const PRIORITY_IT = [['H', 'High'], ['M', 'Medium'], ['L', 'Low']]
// Short status per block in the IT Plan sheet (free text; these are suggestions)
export const BLOCK_CODES = ['?', 'Y', 'N', 'C']
export const RAGS = ['Green', 'Amber', 'Red', 'Black']
export const RAG_LABEL = { Green: 'Green', Amber: 'Amber', Red: 'Red', Black: 'Finished' }
export const roleLabel = r => APP_ROLES.find(x => x[0] === r)?.[1] || r

// Editable lists stored as JSON on blocks and chapters
export const LISTS = {
}

export const today = () => new Date().toISOString().slice(0, 10)
export const fmt = d => d ? new Date(d.length === 10 ? d + 'T00:00:00' : d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'
export const tenure = d => {
  if (!d) return '—'
  const m = Math.round((Date.now() - new Date(d + 'T00:00:00')) / 2629746e3)
  if (m < 0) return 'starts ' + fmt(d)
  return m < 12 ? `${m} mo` : `${Math.floor(m / 12)} y ${m % 12} mo`
}
export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2))
export const cls = v => String(v || '').replace(/[^A-Za-z]+/g, '-')

// Mirrors the database rules so the interface only offers what will be accepted.
// The database enforces them regardless of what the interface shows.
export function makePerms(d) {
  const me = d.me, roles = me?.app_roles || []
  const has = r => roles.includes(r)
  const owner = has('owner')
  const isPO = bid => d.bm.some(m => m.block_id === bid && m.person_id === me?.id && m.role === 'Product owner')
  const p = {
    owner, has,
    managePeople: owner || has('capacity_manager'),
    // Onsite visits of TCS colleagues are kept by TCS managers and owners
    manageOnsite: pid => (owner || has('tcs_manager')) && d.people.find(x => x.id === pid)?.org === 'TCS',
    // A block opens for the people working in it and for anyone with a value-domain-wide role
    openBlock: bid => roles.length > 0 || d.bm.some(m => m.block_id === bid && m.person_id === me?.id),
    seePerson(pid) {
      if (!me) return false
      if (pid === me.id || owner) return true
      const person = d.people.find(x => x.id === pid)
      if (has('tcs_manager') && person?.org === 'TCS') return true
      const myPoBlocks = d.bm.filter(m => m.person_id === me.id && m.role === 'Product owner').map(m => m.block_id)
      if (d.bm.some(m => m.person_id === pid && myPoBlocks.includes(m.block_id))) return true
      const myChapters = d.chapters.filter(c => c.lead_id === me.id).map(c => c.id)
      return d.cm.some(m => m.person_id === pid && myChapters.includes(m.chapter_id))
    },
    managePerson: pid => p.seePerson(pid) && (pid !== me?.id || owner),
    editBlockStatus: bid => owner || has('block_manager') || isPO(bid),
    editRoadmap: bid => owner || has('block_manager') || has('roadmap_manager') || isPO(bid),
    editBlockTeam: bid => owner || has('block_manager') || has('capacity_manager') || isPO(bid),
    createBlock: owner || has('block_manager'),
    editChapter: cid => owner || has('capacity_manager') || d.chapters.some(c => c.id === cid && c.lead_id === me?.id),
    vdr: owner || has('value_domain'),
    roadmapTab: owner || has('value_domain') || has('roadmap_manager'),
    rateItem: bid => owner || has('value_domain') || has('block_manager') || has('roadmap_manager') || isPO(bid),
    planRoadmap: bid => owner || has('value_domain') || has('block_manager') || has('roadmap_manager') || isPO(bid),
    assignAnyBlock: plan => plan === 'it' ? owner || has('value_domain') : owner || has('value_domain') || has('block_manager') || has('roadmap_manager'),
    editItem: item => {
      if (owner || has('value_domain')) return true
      if (item.plan === 'it') return false
      return has('roadmap_manager') || has('block_manager') || d.itb.some(a => a.item_id === item.id && isPO(a.block_id))
    },
  }
  return p
}

// What is relevant to the person logged in: highlighted and listed first.
// Person reasons in priority order: You, You manage, Your block, Your chapter.
export function makeRelevance(d) {
  const me = d.me
  if (!me) return { block: () => null, chapter: () => null, person: () => null, rank: () => 9 }
  const roles = me.app_roles || []
  const myBlocks = d.bm.filter(m => m.person_id === me.id)
  const myBlockIds = new Set(myBlocks.map(m => m.block_id))
  const poBlocks = new Set(myBlocks.filter(m => m.role === 'Product owner').map(m => m.block_id))
  const leadChapters = new Set(d.chapters.filter(c => c.lead_id === me.id).map(c => c.id))
  const myChapterIds = new Set([...d.cm.filter(m => m.person_id === me.id).map(m => m.chapter_id), ...leadChapters])
  const ORDER = ['You', 'You manage', 'Your block', 'Your chapter']
  const person = pid => {
    if (pid === me.id) return 'You'
    const p = d.people.find(x => x.id === pid)
    const theirBlocks = d.bm.filter(m => m.person_id === pid).map(m => m.block_id)
    const theirChapters = d.cm.filter(m => m.person_id === pid).map(m => m.chapter_id)
    if (theirBlocks.some(b => poBlocks.has(b)) || theirChapters.some(c => leadChapters.has(c)) || (roles.includes('tcs_manager') && p?.org === 'TCS')) return 'You manage'
    if (theirBlocks.some(b => myBlockIds.has(b)) || d.chapters.some(c => c.lead_id === pid && myChapterIds.has(c.id))) return 'Your block'
    if (theirChapters.some(c => myChapterIds.has(c))) return 'Your chapter'
    return null
  }
  const block = bid => {
    const mine = myBlocks.filter(m => m.block_id === bid)
    return mine.length ? (mine.some(m => m.role === 'Product owner') ? 'Your block · product owner' : 'Your block') : null
  }
  const chapter = cid => leadChapters.has(cid) ? 'Your chapter · lead' : myChapterIds.has(cid) ? 'Your chapter' : null
  const rank = pid => { const r = person(pid); return r ? ORDER.indexOf(r) : 9 }
  return { block, chapter, person, rank }
}
// Relevant first, then alphabetical
export const byRelevance = (rel, kind, key = 'id') => (a, b) => {
  if (kind === 'person') return rel.rank(a[key]) - rel.rank(b[key]) || a.name.localeCompare(b.name)
  const ra = rel[kind](a[key]) ? 0 : 1, rb = rel[kind](b[key]) ? 0 : 1
  return ra - rb || (a.position ?? 0) - (b.position ?? 0) || a.name.localeCompare(b.name)
}
