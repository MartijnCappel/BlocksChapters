// Made-up demo data. Every demo login uses the password "demo".
const d = (offsetDays) => { const x = new Date(); x.setDate(x.getDate() + offsetDays); return x.toISOString().slice(0, 10) }
let n = 0
const id = p => `${p}-${++n}`

export const DEMO_ACCOUNTS = [
  ['martijn', 'Owner — sees and manages everything, creates logins'],
  ['thomas', 'Value Domain Responsibility — IT Plan and Capacity'],
  ['sanne', 'Product owner of OP1'],
  ['joost', 'Chapter lead Backend & Java'],
  ['ravi', 'TCS manager — sees all TCS colleagues'],
  ['deepa', 'Chapter lead Cloud & DevOps, capacity manager'],
  ['rahul', 'Engineer — sees only his own details'],
  ['arjun', 'New joiner — must change his temporary password'],
]

export function seed() {
  n = 0
  const B = [
    ['b1', 'OP1', null, 'Green', true],
    ['b2', 'OP2A', null, 'Amber', true],
    ['b3', 'OP2B', null, 'Red', false],
    ['b4', 'OP3', null, 'Green', true],
    ['b5', 'Core Depths', null, 'Green', true],
    ['b8', 'Core Focal', null, 'Green', true],
    ['b6', 'Core Data Reporting', null, 'Green', true],
    ['b7', 'Client Asset Interfaces', null, 'Amber', true],
    ['b9', 'IDTM Support', null, 'Green', true],
  ]
  const blocks = B.map(([bid, name, purpose, rag, in_control], i) => ({ id: bid, name, position: i + 1, purpose, rag, in_control, status_note: rag === 'Red' ? 'Regulatory fix at risk; extra engineer requested.' : null, updated_at: new Date().toISOString() }))

  // [id, name, org, func, join offset days, username, roles, blocks [[bid, role]], chapters]
  const P = [
    ['p0', 'Martijn Cappel', 'ABN AMRO', 'Manager', -2900, 'martijn', ['owner'], [], []],
    ['p1', 'Sanne de Vries', 'ABN AMRO', 'Product owner', -2460, 'sanne', [], [['b1', 'Product owner']], []],
    ['p2', 'Rahul Mehta', 'TCS', 'Engineer', -1990, 'rahul', [], [['b1', 'Engineer']], ['c1']],
    ['p3', 'Priya Nair', 'TCS', 'Engineer', -1780, null, [], [['b1', 'Engineer']], ['c3']],
    ['p4', 'Joost Bakker', 'ABN AMRO', 'Engineer', -3010, 'joost', [], [['b1', 'Engineer']], ['c1']],
    ['p5', 'Eva Jansen', 'ABN AMRO', 'Product owner', -2490, null, [], [['b2', 'Product owner']], []],
    ['p6', 'Karthik Iyer', 'TCS', 'Engineer', -1330, null, [], [['b2', 'Engineer']], ['c2']],
    ['p7', 'Lotte Visser', 'ABN AMRO', 'Business developer', -1850, null, [], [['b2', 'Business developer'], ['b3', 'Business developer']], []],
    ['p8', 'Ananya Rao', 'TCS', 'Engineer', -1010, null, [], [['b2', 'Engineer']], ['c4']],
    ['p9', 'Mark Smit', 'ABN AMRO', 'Product owner', -3480, null, [], [['b3', 'Product owner']], []],
    ['p10', 'Vikram Singh', 'TCS', 'Engineer', -2310, null, [], [['b3', 'Engineer']], ['c1']],
    ['p11', 'Noor El Amrani', 'ABN AMRO', 'Engineer', -1550, null, [], [['b4', 'Engineer']], ['c3']],
    ['p12', 'Deepa Krishnan', 'TCS', 'Chapter lead', -2610, 'deepa', ['capacity_manager'], [['b4', 'Engineer']], ['c3']],
    ['p13', 'Ravi Kumar', 'TCS', 'Manager', -3300, 'ravi', ['tcs_manager'], [], []],
    ['p17', 'Thomas Vermeer', 'ABN AMRO', 'Manager', -4100, 'thomas', ['value_domain'], [], []],
    ['p14', 'Arjun Patel', 'TCS', 'Engineer', -3, 'arjun', [], [['b4', 'Engineer']], ['c3']],
    ['p15', 'Femke de Boer', 'ABN AMRO', 'Engineer', -2430, null, [], [['b3', 'Engineer']], ['c2']],
  ]
  const users = [], people = [], person_details = [], block_members = [], chapter_members = []
  for (const [pid, name, org, func, join, username, roles, bl, ch] of P) {
    const user_id = username ? 'u-' + username : null
    if (username) users.push({ id: user_id, username, password: 'demo' })
    people.push({ id: pid, user_id, username, name, org, func, app_roles: roles, location: org === 'TCS' ? (pid.charCodeAt(1) % 2 ? 'Mumbai' : 'Bangalore') : 'NL', active: true, must_change_password: username === 'arjun', created_at: d(join) + 'T09:00:00Z', updated_at: new Date().toISOString() })
    person_details.push({ person_id: pid, email: username ? `${username}@example.com` : null, birthday: null, join_date: d(join), end_date: pid === 'p3' ? d(66) : null, mood: null, mood_note: null, aspirations: null, updated_at: new Date().toISOString() })
    bl.forEach(([block_id, role]) => block_members.push({ block_id, person_id: pid, role, since: d(Math.max(join, -700)) }))
    ch.forEach(chapter_id => chapter_members.push({ chapter_id, person_id: pid, since: d(Math.max(join, -600)) }))
  }
  const TITLES = { p0: 'Head of Value Domain Investments', p1: 'Product Owner OP1', p2: 'Senior Java Engineer', p3: 'DevOps Engineer', p4: 'Lead Java Engineer',
    p5: 'Product Owner OP2A', p6: 'Frontend Engineer', p7: 'Senior Business Developer', p9: 'Product Owner OP2B', p10: 'Senior Full-stack Engineer',
    p11: 'Platform Engineer', p12: 'Cloud Architect', p13: 'TCS Delivery Manager', p15: 'Senior Frontend Engineer', p17: 'Value Domain Lead' }
  for (const p of people) p.title = TITLES[p.id] || null
  // an upcoming joiner
  people.push({ id: 'p16', user_id: null, username: null, title: null, name: 'Meera Joshi', org: 'TCS', func: 'Engineer', app_roles: [], active: true, must_change_password: false, created_at: new Date().toISOString(), updated_at: new Date().toISOString() })
  person_details.push({ person_id: 'p16', email: null, birthday: null, join_date: d(40), end_date: null, mood: null, mood_note: null, aspirations: null, updated_at: new Date().toISOString() })

  const det = pid => person_details.find(x => x.person_id === pid)
  Object.assign(det('p2'), { birthday: '1991-04-12', aspirations: 'Grow into a solution architect role' })
  Object.assign(det('p3'), { aspirations: 'Role at TCS Chennai, closer to family' })
  Object.assign(det('p6'), { aspirations: 'Interested in mobile development' })
  Object.assign(det('p10'), { aspirations: 'Become a chapter lead' })
  Object.assign(det('p11'), { aspirations: 'Specialise in platform engineering' })
  Object.assign(det('p4'), { aspirations: 'Keep coaching the backend chapter' })

  // [person, [[days ago, score, note, author]]] — current values follow the latest entry
  const moodLogs = [
    ['p2', [[170, 3, 'Settling into the new block', 'p2'], [120, 3, null, 'p1'], [75, 4, 'Happy with the fraud scoring launch', 'p2'], [30, 4, 'Enjoys the payments domain', 'p1']]],
    ['p3', [[140, 4, null, 'p3'], [80, 3, 'Thinking about moving back to India', 'p12'], [25, 2, 'Leaving end of January', 'p12']]],
    ['p6', [[90, 3, null, 'p6'], [20, 4, 'Likes the mobile work', 'p6']]],
    ['p10', [[160, 4, null, 'p9'], [110, 3, 'Workload rising', 'p9'], [60, 2, 'Too many incidents, evenings', 'p10'], [15, 3, 'Extra engineer helps', 'p9']]],
    ['p11', [[120, 4, null, 'p11'], [60, 5, null, 'p11'], [10, 5, 'Loves the platform work', 'p12']]],
    ['p4', [[45, 4, null, 'p4']]],
  ]
  const perfLogs = [
    ['p2', [[180, 3, 'Ramping up', 'p1'], [150, 4, 'Delivered fraud scoring', 'p1'], [60, 4, null, 'p4'], [12, 4, 'Strong delivery on fraud scoring', 'p1']]],
    ['p3', [[150, 3, null, 'p1'], [40, 3, 'Handing over before leaving', 'p12']]],
    ['p6', [[100, 3, null, 'p5']]],
    ['p10', [[200, 4, null, 'p9'], [150, 5, 'Key engineer on OP2B', 'p13'], [70, 5, null, 'p9'], [18, 5, 'Carries the Angular upgrade', 'p9']]],
    ['p11', [[90, 3, 'Learning Databricks', 'p12'], [30, 4, 'Owns the Unity Catalog setup', 'p12']]],
    ['p4', [[120, 4, null, 'p1']]],
  ]
  const toLog = (rows, k) => rows.flatMap(([pid, es]) => es.map(([ago, v, note, author], i) => ({ id: id('l'), person_id: pid, logged_on: d(-ago), [k]: v, note, author_id: author, created_at: d(-ago) + 'T10:0' + i + ':00Z' })))
  const mood_log = toLog(moodLogs, 'mood'), performance_log = toLog(perfLogs, 'performance')
  const last = (log, pid) => log.filter(l => l.person_id === pid).pop()
  for (const [pid] of moodLogs) { const l = last(mood_log, pid); Object.assign(det(pid), { mood: l.mood, mood_note: l.note }) }
  const person_assessment = perfLogs.map(([pid]) => { const l = last(performance_log, pid); return { person_id: pid, performance: l.performance, performance_note: l.note, updated_at: new Date().toISOString() } })
  const appraisals = [
    { id: id('a'), person_id: 'p2', appraisal_date: d(-150), period: 'H1 2026', rating: 'Strong', summary: 'Delivered the fraud scoring service; next step: lead a design.', shared: true, author_id: 'p1', created_at: d(-150) },
    { id: id('a'), person_id: 'p2', appraisal_date: d(-10), period: 'H2 2026 draft', rating: 'Strong', summary: 'Draft — to discuss in December.', shared: false, author_id: 'p1', created_at: d(-10) },
    { id: id('a'), person_id: 'p10', appraisal_date: d(-150), period: 'H1 2026', rating: 'Outstanding', summary: 'Key engineer on OP2B.', shared: true, author_id: 'p13', created_at: d(-150) },
  ]
  const peer_ratings = [
    { id: id('r'), person_id: 'p2', rater_id: 'p3', score: 3, comment: 'Could share more in stand-ups', created_at: d(-140) },
    { id: id('r'), person_id: 'p2', rater_id: 'p1', score: 4, comment: 'Good ownership of the fraud service', created_at: d(-95) },
    { id: id('r'), person_id: 'p2', rater_id: 'p4', score: 5, comment: 'Always helps reviewing pull requests', created_at: d(-20) },
    { id: id('r'), person_id: 'p2', rater_id: 'p12', score: 4, comment: null, created_at: d(-12) },
    { id: id('r'), person_id: 'p10', rater_id: 'p7', score: 4, comment: 'Explains technical choices clearly', created_at: d(-60) },
    { id: id('r'), person_id: 'p10', rater_id: 'p15', score: 5, comment: 'Calm under pressure', created_at: d(-5) },
    { id: id('r'), person_id: 'p11', rater_id: 'p12', score: 4, comment: 'Great Databricks knowledge', created_at: d(-25) },
  ]
  const person_history = [
    ['p2', 'Block', 'OP2A', 'Engineer', d(-1990), d(-820)],
    ['p10', 'Block', 'OP1', 'Engineer', d(-2310), d(-1430)],
    ['p10', 'Chapter', 'Test Automation', 'Member', d(-2310), d(-1600)],
    ['p4', 'Block', 'OP3', 'Engineer', d(-3010), d(-1700)],
  ].map(([person_id, kind, name, role, from_date, to_date]) => ({ id: id('h'), person_id, kind, name, role, from_date, to_date, created_at: to_date }))

  const chapters = [
    { id: 'c1', name: 'Backend & Java', expertise: 'Java 21, Spring Boot, event-driven design', lead_id: 'p4', lead_since: d(-700) },
    { id: 'c2', name: 'Frontend & Mobile', expertise: 'Angular, accessibility, design system', lead_id: 'p15', lead_since: d(-700) },
    { id: 'c3', name: 'Cloud & DevOps', expertise: 'Azure, infrastructure as code, observability', lead_id: 'p12', lead_since: d(-700) },
    { id: 'c4', name: 'Test Automation', expertise: 'Contract testing, test pyramid, performance tests', lead_id: 'p8', lead_since: d(-400) },
  ].map(c => ({ ...c, updated_at: new Date().toISOString() }))

  // Expertise development: [id, chapter, title, owner, impact, target offset, description, rag, rated by, [[days ago, 'r'|'n', rag|note]]]
  const GOALS = [
    ['g1', 'c1', 'Event sourcing guild sessions', 'Joost Bakker', 'M', 125, 'Monthly guild with hands-on sessions.', 'Green', 'p4', [[60, 'r', 'Green'], [60, 'n', 'First two sessions held'], [14, 'n', 'Session 3: snapshots and projections']]],
    ['g2', 'c1', 'Java 21 knowledge for all members', 'Joost Bakker', 'S', 60, null, 'Amber', 'p4', [[30, 'r', 'Amber'], [30, 'n', '3 of 6 members done']]],
    ['g3', 'c1', 'Spring Boot 3 migration guide', 'Rahul Mehta', 'S', -15, null, 'Black', 'p4', [[50, 'r', 'Green'], [16, 'r', 'Black'], [16, 'n', 'Published on Confluence']]],
    ['g4', 'c2', 'WCAG 2.2 accessibility training', 'Femke de Boer', 'M', 94, null, null, null, []],
    ['g5', 'c2', 'Shared design system components', 'Karthik Iyer', 'L', 180, null, 'Green', 'p15', [[20, 'r', 'Green']]],
    ['g6', 'c3', 'Azure certification for all members', 'Deepa Krishnan', 'L', 216, 'AZ-204 or AZ-400 for every member.', 'Amber', 'p12', [[90, 'r', 'Green'], [40, 'r', 'Amber'], [40, 'n', 'Exam budget not approved yet'], [8, 'n', 'Budget approved for 3 people']]],
    ['g7', 'c3', 'Observability standard (OpenTelemetry)', 'Noor El Amrani', 'M', 75, null, 'Green', 'p12', [[25, 'r', 'Green'], [25, 'n', 'Pilot in OP3']]],
    ['g8', 'c4', 'Contract testing in every block', 'Ananya Rao', 'XL', 156, null, 'Red', 'p8', [[45, 'r', 'Amber'], [10, 'r', 'Red'], [10, 'n', 'No time in OP2B']]],
  ]
  const gts = (ago, i) => d(-ago) + `T08:${String(10 + i).padStart(2, '0')}:00Z`
  const chapter_goals = GOALS.map(([gid, chapter_id, title, owner, impact, due, description, rag, by, hist]) => {
    const lastNote = hist.filter(h => h[1] === 'n').pop(), lastRate = hist.filter(h => h[1] === 'r').pop()
    return { id: gid, chapter_id, title, owner, impact, due_date: d(due), description, rag, note: lastNote?.[2] || null, noted_at: lastNote ? gts(lastNote[0], hist.indexOf(lastNote)) : null,
      rated_by: rag ? by : null, rated_at: lastRate ? gts(lastRate[0], hist.indexOf(lastRate)) : null, created_by: by, created_at: d(-120), updated_at: d(-5) }
  })
  const chapter_goal_log = GOALS.flatMap(([gid, , , , , , , , by, hist]) => hist.map(([ago, k, v], i) => ({ id: id('gl'), goal_id: gid, kind: k === 'r' ? 'rating' : 'note',
    rag: k === 'r' ? v : (hist.slice(0, i).filter(h => h[1] === 'r').pop()?.[2] || null), note: k === 'n' ? v : null, author_id: by, created_at: gts(ago, i) })))

  // IT Plan: [id, type, title, impact, due offset or null, description, [[block, rag|null, rated by, [[days ago, kind, rag|note]]]]]
  // History per block, oldest first: ['r', rag] = rating change, ['n', text] = note
  // IT Plan (examples from the IT Plan sheet):
  // [id, overall topic, item, general information, platform, priority, due offset|date|null, due note, blocks note, [[block, code]]]
  const B_ = { OP1: 'b1', OP2A: 'b2', OP2B: 'b3', OP3: 'b4', 'Core Depths': 'b5', 'Core Focal': 'b8', 'Core Data Reporting': 'b6', 'Client Asset Interfaces': 'b7', 'IDTM Support': 'b9' }
  const codes = str => str.split(',').map(x => x.trim()).filter(Boolean).map(x => { const m = x.match(/^(.*\S)\s+(\S+)$/); return [B_[m[1]], m[2]] })
  const IT = [
    ['it1', 'TLS 1.3', '108. Inventorize TLS usage', 'Step 1: inventory infrastructure/application TLS usage in preparation for TLS 1.3', 'Not specified', null, null, 'Unknown/TBD', null,
      codes('OP1 ?, OP2A ?, OP2B Y, OP3 N, Core Depths ?, Core Focal ?, Core Data Reporting ?, Client Asset Interfaces ?')],
    ['it2', 'TLS 1.3', '108. Support TLS 1.3', 'Step 2: migrate infrastructure/applications to TLS 1.3 support', 'Not specified', null, '2027-07-01', null, null,
      codes('OP1 ?, OP2A ?, OP2B ?, OP3 ?, Core Depths ?, Core Focal ?, Core Data Reporting ?, Client Asset Interfaces ?, IDTM Support ?')],
    ['it3', 'DORA', 'Resolve NSF incompliancy', 'DORA priority remediation', 'Not specified', 'H', null, null, 'No block mapping supplied', []],
    ['it4', 'DORA / Pentesting', '45. DORA Pentesting CIF Applications 2026', 'Request pentest for CIF applications', 'Not specified', 'H', null, 'Unknown/TBD', null,
      codes('OP1 C, OP2A C, OP3 Y, Core Depths Y, Core Focal C')],
    ['it5', 'DORA / Pentesting', 'Periodic pentesting by CISO', 'Annual for CIF-supporting assets; every 2 years for highly sensitive assets; every 3 years for sensitive/non-sensitive assets using risk-based approach', 'All relevant IT assets', 'H', null, 'Periodic', null,
      codes('OP1 C, OP2A C, OP2B C, OP3 P17/P20, Core Depths P19/P20, Core Focal C, Core Data Reporting C, Client Asset Interfaces C')],
  ]
  // Strategic Roadmap: [id, sub-topic, theme, outcome, leading block, executive owner, priority, due offset|null, impacted note, overall RAG, [[block, rag, by, hist]]]
  const RM = [
    ['rm1', 'UK Residents', 'Wealth Products / Regulatory', 'Regulatory compliance for UK residents', null, 'Erno', null, null, 'Core / CDR / CAI as applicable', null,
      [['b1', null, null, []], ['b2', null, null, []], ['b3', null, null, []], ['b4', null, null, []]]],
    ['rm2', 'Tefra C/D', 'Wealth Products / Regulatory', 'TEFRA compliance', null, 'Erno', null, null, 'Multiple Wealth teams', null, []],
    ['rm3', 'Further roll-out Market Impact API', 'Wealth Products / Regulatory', 'Extend Market Impact API adoption', 'b2', null, null, null, null, null, [['b2', null, null, []]]],
  ]
  // Important milestones: same shape as roadmap items, usually for one block
  const MS = [
    ['ms1', 'New fraud scoring live', 'M', -30, null, [['b1', 'Black', 'p1', [[70, 'r', 'Green'], [30, 'r', 'Black'], [30, 'n', 'Live without incidents']]]]],
    ['ms2', 'ISO 20022 migration go-live', 'L', 20, 'Go-live of the ISO 20022 payment messages.', [['b1', 'Green', 'p1', [[40, 'r', 'Amber'], [40, 'n', 'Chain test delayed one week'], [12, 'r', 'Green'], [12, 'n', 'Chain test passed']]]]],
    ['ms3', 'Instant payments EU regulation', 'XL', 95, null, [['b1', null, null, []]]],
    ['ms4', 'New ID verification vendor live', 'M', 66, null, [['b2', 'Amber', 'p5', [[25, 'r', 'Amber'], [25, 'n', 'Vendor contract not signed yet']]]]],
    ['ms5', 'MiFID suitability fix', 'L', -10, 'Regulatory fix for the suitability check.', [['b3', 'Red', 'p9', [[50, 'r', 'Amber'], [12, 'r', 'Red'], [12, 'n', 'Missed the date; new date with the regulator agreed']]]]],
    ['ms6', 'Advisor dashboard release', 'S', 60, null, [['b3', 'Amber', 'p9', [[20, 'r', 'Amber']]]]],
    ['ms7', 'Robo-advice MVP go/no-go', 'M', 126, null, [['b3', null, null, []]]],
    ['ms8', 'Data mesh: first 5 data products', 'L', 81, null, [['b4', 'Green', 'p12', [[30, 'r', 'Green'], [30, 'n', '3 of 5 products done']]]]],
  ]
  const ts = (ago, i) => d(-ago) + `T09:${String(10 + i).padStart(2, '0')}:00Z`
  const it_items = [
    ...IT.map(([iid, theme, title, description, platform, priority, due, due_note, note]) => ({ id: iid, plan: 'it', type: null, impact: null, title, theme, description, platform, priority, due_date: due, due_note, impacted_note: note, outcome: null, leading_block_id: null, exec_owner: null, rag: null, created_by: 'p17', created_at: d(-60), updated_at: d(-10) })),
    ...RM.map(([iid, title, theme, outcome, lead, exec, priority, due, note, rag]) => ({ id: iid, plan: 'roadmap', type: null, title, theme, outcome, leading_block_id: lead, exec_owner: exec, priority, impacted_note: note, rag, impact: null, due_date: due == null ? null : d(due), description: null, created_by: 'p17', created_at: d(-30), updated_at: d(-10) })),
    ...MS.map(([iid, title, impact, due, description]) => ({ id: iid, plan: 'milestone', type: null, title, impact, due_date: d(due), description, created_by: 'p1', created_at: d(-100), updated_at: d(-10) })),
  ]
  const it_item_log = [], it_item_blocks = []
  const allAsg = [...RM.map(x => [x[0], x[10]]), ...MS.map(x => [x[0], x[5]])]
  for (const [iid, bl] of allAsg) for (const [block_id, rag, by, hist] of bl) {
    hist.forEach(([ago, k, v], i) => it_item_log.push({ id: id('x'), item_id: iid, block_id, kind: k === 'r' ? 'rating' : 'note', rag: k === 'r' ? v : (hist.slice(0, i).filter(h => h[1] === 'r').pop()?.[2] || null), note: k === 'n' ? v : null, author_id: by, created_at: ts(ago, i) }))
    const lastNote = hist.filter(h => h[1] === 'n').pop(), lastRate = hist.filter(h => h[1] === 'r').pop()
    it_item_blocks.push({ item_id: iid, block_id, rag, code: null, note: lastNote?.[2] || null, noted_at: lastNote ? ts(lastNote[0], hist.indexOf(lastNote)) : null, rated_by: by, rated_at: lastRate ? ts(lastRate[0], hist.indexOf(lastRate)) : null })
  }

  for (const [iid, , , , , , , , , bl] of IT) for (const [block_id, code] of bl)
    it_item_blocks.push({ item_id: iid, block_id, rag: null, code, note: null, noted_at: null, rated_by: null, rated_at: null })

  // Assigned people: [item, block, [people]] — always members of that block
  const ASG = [['it1', 'b1', ['p3']], ['it4', 'b4', ['p11']], ['it5', 'b4', ['p12']],
    ['rm3', 'b2', ['p7', 'p8']], ['ms2', 'b1', ['p2', 'p3']], ['ms5', 'b3', ['p10']], ['ms8', 'b4', ['p11', 'p12']]]
  const it_item_assignees = ASG.flatMap(([item_id, block_id, ps]) => ps.map(person_id => ({ item_id, block_id, person_id, assigned_by: null, assigned_at: d(-20) })))

  // One onsite visit for Rahul, with its history
  const onsite_visits = [{ id: 'os1', person_id: 'p2', destination: 'NL', start_date: d(40), end_date: d(130), status: 'VISA', note: 'Knowledge transfer fraud scoring', created_by: 'p0', created_at: d(-30) + 'T09:00:00Z', updated_at: d(-5) + 'T09:00:00Z' }]
  const onsite_log = [
    { id: 'ol1', visit_id: 'os1', person_id: 'p2', status: 'Proposed', destination: 'NL', start_date: d(40), end_date: d(130), note: 'Visit added', author_id: 'p0', created_at: d(-30) + 'T09:00:00Z' },
    { id: 'ol2', visit_id: 'os1', person_id: 'p2', status: 'Approved', destination: 'NL', start_date: d(40), end_date: d(130), note: 'Status Proposed → Approved', author_id: 'p0', created_at: d(-20) + 'T09:00:00Z' },
    { id: 'ol3', visit_id: 'os1', person_id: 'p2', status: 'VISA', destination: 'NL', start_date: d(40), end_date: d(130), note: 'Status Approved → VISA', author_id: 'p0', created_at: d(-5) + 'T09:00:00Z' },
  ]
  const kn = (id, person_id, category, area, title, level, description = null) =>
    ({ id, person_id, category, area, tags: [], title, subtitle: null, level, description, develop: false, development_wish: null, created_at: d(-60) + 'T09:00:00Z', updated_at: d(-10) + 'T09:00:00Z' })
  const knowledge = [
    kn('k1', 'p2', 'Technical', 'Java backend', 'Spring Boot', 4, 'Built the fraud scoring service; mentors two juniors.'),
    kn('k2', 'p2', 'Technical', 'Java backend', 'Messaging (Kafka, MQ)', 2),
    kn('k3', 'p2', 'Technical', 'Java backend', 'Core Java', 4),
    kn('k4', 'p2', 'Functional', '3 · Order processing', 'Order routing', 3),
    kn('k5', 'p2', 'Functional', '4 · Clearing & settlement', 'Settlement', 2),
    kn('k6', 'p2', 'Soft Skills', 'Communication', 'Engaging in discussions', 2),
    kn('k7', 'p2', 'Soft Skills', 'Feedback & learning', 'Giving feedback', 3),
    kn('k8', 'p2', 'Organization', 'TCS', 'Working onsite and offshore', 3),
    kn('k9', 'p6', 'Technical', 'Mainframe', 'COBOL', 3, 'Batch programs for settlements.'),
    kn('k10', 'p6', 'Technical', 'Mainframe', 'DB2', 2),
  ]
  const learning_goals = [
    { id: 'lg1', person_id: 'p2', category: 'Technical', area: 'Java backend', topic: 'Messaging (Kafka, MQ)', goal: 'Reach level 3: Confluent course in Q1 and own the topic design for the new stream.', rag: 'Amber', status: 'Active', started_on: d(-40), closed_on: null, created_at: d(-40) + 'T09:00:00Z', updated_at: d(-5) + 'T09:00:00Z' },
    { id: 'lg2', person_id: 'p2', category: 'Soft Skills', area: 'Communication', topic: 'Engaging in discussions', goal: 'Bring my own proposal to two refinements per sprint.', rag: 'Green', status: 'Active', started_on: d(-20), closed_on: null, created_at: d(-20) + 'T09:00:00Z', updated_at: d(-20) + 'T09:00:00Z' },
    { id: 'lg3', person_id: 'p2', category: 'Technical', area: 'Java backend', topic: 'Spring Boot', goal: 'Get to expert level on the fraud service.', rag: 'Green', status: 'Completed', started_on: d(-200), closed_on: d(-60), created_at: d(-200) + 'T09:00:00Z', updated_at: d(-60) + 'T09:00:00Z' },
  ]
  return { knowledge, learning_goals, external_feedback: [], files: {}, onsite_visits, onsite_log, it_item_assignees, chapter_goals, chapter_goal_log, it_items, it_item_blocks, it_item_log, users, people, person_details, person_assessment, person_history, mood_log, performance_log, appraisals, peer_ratings, blocks, chapters, block_members, chapter_members }
}
