import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase, configured, makePerms, makeRelevance, DEMO } from './lib.js'
import { DemoBar } from './demo/DemoBar.jsx'
import logo from './assets/abn-amro-logo.png'
import { AppCtx } from './ui.jsx'
import Login from './pages/Login.jsx'
import ChangePassword from './pages/ChangePassword.jsx'
import { Blocks, BlockPage } from './pages/Blocks.jsx'
import { Chapters, ChapterPage } from './pages/Chapters.jsx'
import People from './pages/People.jsx'
import PersonPage from './pages/Person.jsx'
import Dashboards, { canSeeDashboards } from './pages/Dashboards.jsx'
import Admin from './pages/Admin.jsx'
import ITPlan, { RoadmapTab } from './pages/ITPlan.jsx'

function useRoute() {
  const read = () => (location.hash.replace(/^#\/?/, '') || 'blocks').split('/')
  const [r, setR] = useState(read)
  useEffect(() => {
    const on = () => { setR(read()); window.scrollTo(0, 0) }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return r
}

async function loadAll(userId) {
  // memberships whose end date has passed move to the people's history first
  await supabase.rpc('archive_ended_memberships').then(() => {}, () => {})
  const q = await Promise.all([
    supabase.from('blocks').select('*').order('position').order('name'),
    supabase.from('chapters').select('*').order('name'),
    supabase.from('people').select('*').order('name'),
    supabase.from('block_members').select('*'),
    supabase.from('chapter_members').select('*'),
    supabase.from('person_details').select('*'),
    supabase.from('it_items').select('*').order('due_date', { ascending: true, nullsFirst: false }),
    supabase.from('it_item_blocks').select('*'),
    supabase.from('it_item_log').select('*').order('created_at'),
    supabase.from('chapter_goals').select('*').order('due_date', { ascending: true, nullsFirst: false }),
    supabase.from('chapter_goal_log').select('*').order('created_at'),
    supabase.from('it_item_assignees').select('*'),
  ])
  const err = q.find(x => x.error)
  if (err) throw err.error
  const [blocks, chapters, people, bm, cm, details, items, itb, itlog, goals, goallog, assignees] = q.map(x => x.data)
  return {
    blocks, chapters, people, bm, cm, items, itb, itlog, goals, goallog, assignees,
    details: Object.fromEntries(details.map(d => [d.person_id, d])),
    me: people.find(p => p.user_id === userId) || null,
  }
}

export default function App() {
  const [session, setSession] = useState(undefined)
  useEffect(() => {
    if (!configured) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])
  if (!configured) return <Splash title="Not configured yet">Copy <code>.env.example</code> to <code>.env</code> and fill in your Supabase URL and anon key, then restart the app.</Splash>
  if (session === undefined) return <Splash title="Loading…" />
  if (!session) return <Login />
  return <Main session={session} />
}

function Splash({ title, children }) {
  return <div className="splash"><div className="panel"><img className="splash-logo" src={logo} alt="ABN AMRO" /><h1>Blocks &amp; Chapters</h1><h2>{title}</h2>{children && <p>{children}</p>}</div></div>
}

function Main({ session }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [toast, setToast] = useState('')
  const route = useRoute()

  const reload = useCallback(async () => {
    try { setData(await loadAll(session.user.id)); setError(null) } catch (e) { setError(e.message || 'Could not load data') }
  }, [session.user.id])
  useEffect(() => { reload() }, [reload])

  const say = useCallback(t => { setToast(t); clearTimeout(say.t); say.t = setTimeout(() => setToast(''), 3500) }, [])
  // Run a Supabase call, show errors, reload the shared data afterwards.
  // expectRows: an update that matched nothing means the database refused it.
  const run = useCallback(async (call, okMsg, { expectRows = false, reloadAfter = true } = {}) => {
    const { data: res, error: e } = await call
    if (e) { say(e.message); return null }
    if (expectRows && Array.isArray(res) && res.length === 0) { say('You don’t have permission to change this.'); return null }
    if (reloadAfter) await reload()
    if (okMsg) say(okMsg)
    return res ?? true
  }, [reload, say])

  const perms = useMemo(() => data && makePerms(data), [data])
  const rel = useMemo(() => data && makeRelevance(data), [data])
  const ctx = useMemo(() => data && { ...data, perms, rel, run, reload, say, session }, [data, perms, rel, run, reload, say, session])

  if (error) return <Splash title="Something went wrong">{error} <button className="btn ghost" onClick={reload}>Try again</button></Splash>
  if (!data) return <Splash title="Loading…" />
  if (!data.me) return (
    <Splash title="Your login isn’t linked to a person">
      Ask an owner of the app to check your account. <button className="btn ghost" onClick={() => supabase.auth.signOut()}>Log out</button>
    </Splash>
  )
  if (data.me.must_change_password) return <AppCtx.Provider value={ctx}><ChangePassword first /></AppCtx.Provider>

  const [view, id] = route
  const tabs = [['blocks', 'Blocks'], ['chapters', 'Chapters'], ['people', 'People'],
    ...(perms.roadmapTab ? [['roadmap', 'Strategic Roadmap']] : []),
    ...(perms.vdr ? [['itplan', 'IT Plan']] : []),
    ...(canSeeDashboards(ctx) ? [['dashboards', 'Dashboards']] : []),
    ['me', 'My profile'], ...(perms.owner ? [['admin', 'Users & roles']] : [])]
  const noAccess = <section className="band"><div className="panel empty-state"><h3>No access</h3><p className="note">This tab is only available to people with Value Domain Responsibility{view === 'roadmap' ? ' and roadmap managers' : ''}.</p></div></section>
  let page
  if (view === 'blocks') page = id ? <BlockPage id={id} /> : <Blocks />
  else if (view === 'chapters') page = id ? <ChapterPage id={id} /> : <Chapters />
  else if (view === 'people') page = id ? <PersonPage id={id} /> : <People />
  else if (view === 'dashboards' || view === 'capacity') page = canSeeDashboards(ctx) ? <Dashboards sub={view === 'capacity' ? 'capacity' : id} /> : <section className="band"><div className="panel empty-state"><h3>No access</h3><p className="note">Dashboards are for managers, product owners and chapter leads.</p></div></section>
  else if (view === 'itplan') page = perms.vdr ? <ITPlan /> : noAccess
  else if (view === 'roadmap') page = perms.roadmapTab ? <RoadmapTab /> : noAccess
  else if (view === 'me') page = <PersonPage id={data.me.id} mine />
  else if (view === 'admin' && perms.owner) page = <Admin />
  else if (view === 'password') page = <ChangePassword />
  else page = <Blocks />

  return (
    <AppCtx.Provider value={ctx}>
      {DEMO && <DemoBar />}
      <header className="top">
        <div className="brand">
          <a href="#/blocks" className="logo"><img src={logo} alt="ABN AMRO" /><span>Blocks &amp; Chapters</span></a>
          <span className="who">{data.me.name}{data.me.app_roles.length ? ' · ' + data.me.app_roles.map(r => r.replace('_', ' ')).join(', ') : ''}</span>
        </div>
        <nav className="tabs" aria-label="Main">
          {tabs.map(([k, l]) => <a key={k} href={'#/' + k} aria-current={view === k || (k === 'dashboards' && view === 'capacity') ? 'page' : undefined}>{l}</a>)}
        </nav>
        <div className="acct">
          <a href="#/password">Change password</a>
          <button className="btn ghost sm" onClick={() => supabase.auth.signOut()}>Log out</button>
        </div>
      </header>
      <main>{page}</main>
      <div className={'toast' + (toast ? ' on' : '')} role="status" aria-live="polite">{toast}</div>
    </AppCtx.Provider>
  )
}
