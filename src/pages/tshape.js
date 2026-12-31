// T-shaped profile: the fixed list of topics everyone rates themselves on (level 1–4).
// Category → area → topics. Each topic says what level 4 (expert) looks like.
// People can also add their own topic inside an area.
const T = (t, l4) => ({ t, l4 })

export const TSHAPE = [
  {
    cat: 'Functional',
    hint: 'The steps of the investment chain, from client to report, and the products and rules around them.',
    areas: [
      { area: '1 · Client onboarding & profiling', topics: [
        T('Client onboarding & KYC', 'You know every step of onboarding an investment client, the KYC and due-diligence checks, and how they show up in our systems and data.'),
        T('Investor profile & suitability', 'You can explain how the investor profile and suitability test work, which rules drive them and how they block or allow orders and advice.'),
        T('Client agreements & service types', 'You know which agreements and service types exist (execution only, advice, management) and what each means for processes and systems.'),
      ] },
      { area: '2 · Advice & portfolio management', topics: [
        T('Investment advice process', 'You understand the advice process end to end, including advice reports and checks, and can spot functional gaps in it.'),
        T('Discretionary management', 'You know how managed portfolios work: mandates, model portfolios and how decisions turn into orders.'),
        T('Model portfolios & rebalancing', 'You can explain how rebalancing is triggered, calculated and turned into bulk orders, including the edge cases.'),
      ] },
      { area: '3 · Order processing', topics: [
        T('Order intake (channels)', 'You know how orders come in through every channel (app, web, advisor, bulk) and how they are validated.'),
        T('Pre-trade checks', 'You know all pre-trade checks (balance, suitability, limits, product rules) and why each exists.'),
        T('Order routing', 'You can explain how orders are routed to brokers and venues, including the routing rules and fallbacks.'),
        T('Execution & best execution', 'You understand order types, execution and best-execution obligations, and can analyse execution issues.'),
        T('Order status & life cycle', 'You know every order status, how changes and cancellations work and how clients are informed.'),
      ] },
      { area: '4 · Clearing & settlement', topics: [
        T('Trade confirmation & matching', 'You know how trades are confirmed and matched with counterparties, and what happens when they do not match.'),
        T('Clearing', 'You can explain the role of clearing houses and how clearing affects our processes and positions.'),
        T('Settlement', 'You know settlement cycles, delivery versus payment and the settlement flows in our systems, end to end.'),
        T('Failed settlements & exceptions', 'You can investigate and solve failed settlements and know the follow-up processes and their impact on clients.'),
      ] },
      { area: '5 · Custody & asset servicing', topics: [
        T('Safekeeping & positions', 'You know how positions are kept and reconciled with custodians and how differences are solved.'),
        T('Corporate actions', 'You understand mandatory and voluntary corporate actions and how they are processed and booked.'),
        T('Income: dividends & coupons', 'You know how dividends and coupons are received, taxed and paid out to clients.'),
      ] },
      { area: '6 · Cash, fees & costs', topics: [
        T('Cash accounts & payments', 'You know how investment-related cash bookings and payments flow and how they link to orders and settlements.'),
        T('Currency exchange (FX)', 'You understand FX on investment orders and income and how rates and costs are applied.'),
        T('Fee calculation & billing', 'You can explain every fee type and how it is calculated, billed and corrected.'),
        T('Cost transparency (ex-ante & ex-post)', 'You know the cost-transparency rules and how cost overviews before and after a trade are produced.'),
      ] },
      { area: '7 · Reporting', topics: [
        T('Portfolio reporting', 'You know what clients see in portfolio reports, how returns are calculated and where the data comes from.'),
        T('Tax reporting', 'You understand the annual tax overviews and the data and rules behind them.'),
        T('Regulatory transaction reporting', 'You know which transactions are reported to regulators, how and when, and how errors are handled.'),
      ] },
      { area: 'Products', topics: [
        T('Equities & ETFs', 'You know how equities and ETFs work, how they are traded and their impact throughout the chain.'),
        T('Bonds', 'You understand bonds, accrued interest and coupon processing, and how they differ from equities in the chain.'),
        T('Investment funds', 'You know how funds are ordered, priced (NAV), settled and serviced.'),
        T('Derivatives & options', 'You understand options and other derivatives, their risks and the specific processes they need.'),
        T('Structured products', 'You know how structured products work and what is special about their life cycle.'),
      ] },
      { area: 'Regulation', topics: [
        T('MiFID II', 'You know the MiFID II rules that apply to our services and can translate them into requirements.'),
        T('PRIIPs & KID', 'You know when a key information document is required and how it is provided to clients.'),
        T('SFDR & sustainability', 'You understand sustainability preferences and SFDR and their effect on products and advice.'),
        T('KYC & AML', 'You know the anti-money-laundering and KYC rules and how they are monitored in investment processes.'),
        T('Market abuse', 'You understand market-abuse rules and how suspicious orders are detected and reported.'),
      ] },
    ],
  },
  {
    cat: 'Technical',
    hint: 'The technical skills behind our systems.',
    areas: [
      { area: 'Mainframe', topics: [
        T('COBOL', 'You write and review complex COBOL programs, solve hard production issues and coach others.'),
        T('JCL', 'You design and optimise job streams and solve JCL problems quickly for the team.'),
        T('DB2', 'You design DB2 tables, tune queries and help others with performance and data issues.'),
        T('CICS', 'You build and troubleshoot CICS transactions and know how they connect to other systems.'),
        T('IMS', 'You work independently on IMS databases and transactions and help others with them.'),
        T('Batch scheduling', 'You know the batch chain and its dependencies, and can plan, change and recover it.'),
        T('Mainframe tooling (ISPF, Endevor)', 'You use and configure the mainframe tooling efficiently and help others work faster with it.'),
      ] },
      { area: 'Java backend', topics: [
        T('Core Java', 'You write clean, efficient modern Java, review others’ code and coach on good practices.'),
        T('Spring Boot', 'You design Spring Boot services, solve complex configuration and performance issues and set standards.'),
        T('REST API design', 'You design consistent, versioned and secure APIs and review API designs for others.'),
        T('Messaging (Kafka, MQ)', 'You design event and message flows, handle ordering, retries and failures, and coach others.'),
        T('Databases & SQL', 'You design data models, write efficient SQL and solve performance issues.'),
        T('Microservices', 'You split and design services well, handle resilience and observability, and guide the team.'),
      ] },
      { area: 'Java frontend', topics: [
        T('Angular', 'You build and structure large Angular applications and set the frontend patterns for the team.'),
        T('TypeScript', 'You write strongly typed, maintainable TypeScript and help others with complex typing.'),
        T('HTML & CSS', 'You build responsive, consistent layouts and solve tricky styling issues for others.'),
        T('Accessibility', 'You know the accessibility guidelines, test for them and make sure the team meets them.'),
        T('Frontend testing', 'You set up a solid frontend test approach and coach others in writing good tests.'),
      ] },
      { area: 'Testing', topics: [
        T('Test strategy', 'You define the test strategy for a product and decide what to test where and how much.'),
        T('Unit testing', 'You write meaningful unit tests, practise test-driven development and coach others in it.'),
        T('Integration & API testing', 'You set up reliable integration and API tests, including test environments and mocks.'),
        T('Test automation', 'You build and maintain automated test suites in the pipeline and help the team use them.'),
        T('Performance testing', 'You design and run performance tests, analyse the results and advise on improvements.'),
        T('Test data management', 'You organise safe, realistic test data and help others get the data they need.'),
      ] },
      { area: 'Security', topics: [
        T('Secure coding (OWASP)', 'You know the common vulnerabilities, prevent them in your code and review others’ code for them.'),
        T('Identity & access management', 'You design authentication and authorisation correctly and advise others on it.'),
        T('Vulnerability management', 'You assess and solve findings from scans and pentests and drive follow-up in the team.'),
        T('Secrets & key management', 'You handle secrets, certificates and keys safely and set the standard for the team.'),
        T('Security in CI/CD', 'You build security checks into the pipeline and help teams act on the results.'),
      ] },
      { area: 'Architecture', topics: [
        T('Solution design', 'You create and defend solution designs that fit the bank’s architecture and coach others in doing so.'),
        T('Integration patterns', 'You choose the right integration pattern for each case and explain the trade-offs.'),
        T('Cloud architecture', 'You design cloud solutions that are secure, resilient and cost-aware.'),
        T('Event-driven architecture', 'You design event-driven solutions and guide teams through their pitfalls.'),
        T('Non-functional requirements', 'You define and safeguard performance, availability and security requirements.'),
        T('Architecture documentation', 'You document architecture clearly (diagrams, decision records) and keep it up to date with the team.'),
      ] },
    ],
  },
  {
    cat: 'Soft Skills',
    hint: 'What it takes to work well as a DevOps engineer.',
    areas: [
      { area: 'Ownership', topics: [
        T('Taking responsibility', 'You take ownership of problems and results without being asked, and others follow your example.'),
        T('Delivering on commitments', 'You are reliable: you deliver what you promise or raise it early when that is not possible.'),
        T('Asking for help in time', 'You know when to ask for help and make it easy for others to ask you.'),
      ] },
      { area: 'Communication', topics: [
        T('Clear communication', 'You explain complex things simply, in writing and verbally, to any audience.'),
        T('Engaging in discussions', 'You enter discussions openly, bring arguments, challenge respectfully and help the group reach a decision.'),
        T('Active listening', 'You really listen, ask good questions and make sure everyone is heard.'),
        T('Communicating with stakeholders', 'You manage expectations of stakeholders and keep them informed without being asked.'),
      ] },
      { area: 'Feedback & learning', topics: [
        T('Giving feedback', 'You give honest, specific and kind feedback regularly, also to senior people.'),
        T('Receiving feedback', 'You ask for feedback yourself, take it on board and show what you did with it.'),
        T('Learning from mistakes (blameless)', 'You treat mistakes as learning moments, lead blameless retrospectives and share the lessons.'),
        T('Curiosity & continuous learning', 'You keep learning new things and inspire others to do the same.'),
        T('Sharing knowledge', 'You actively share knowledge through pairing, demos and documentation, so the team does not depend on you.'),
      ] },
      { area: 'Collaboration', topics: [
        T('Teamwork between development and operations', 'You bridge development and operations and make the whole team responsible for running what it builds.'),
        T('Working across ABN AMRO and TCS', 'You work smoothly across organisations, locations and cultures and help others do the same.'),
        T('Empathy', 'You understand what drives colleagues and clients and take it into account.'),
        T('Customer focus', 'You keep the end client in mind in every decision and help the team do the same.'),
      ] },
      { area: 'Way of working', topics: [
        T('Problem solving', 'You break down complex problems, find root causes and come up with good solutions.'),
        T('Adaptability', 'You deal well with change and help others through it.'),
        T('Prioritising & time management', 'You focus on what matters most and help the team make choices.'),
        T('Staying calm during incidents', 'You stay calm and structured during incidents and take the lead when needed.'),
      ] },
    ],
  },
  {
    cat: 'Organization',
    hint: 'How the organisations around you work.',
    areas: [
      { area: 'ABN AMRO', topics: [
        T('How ABN AMRO is organised', 'You know the bank’s structure, the main departments and who decides what, and can explain it to newcomers.'),
        T('Value stream & value domain Investments', 'You know the value stream, its value domains and blocks, and how they work together.'),
        T('Roles: product owner, chapter lead, DevOps coach', 'You know what each role does and who to go to for what.'),
        T('Risk & compliance processes', 'You know the risk and compliance processes that affect our work and apply them without help.'),
      ] },
      { area: 'TCS', topics: [
        T('How TCS is organised', 'You know how TCS is organised on this account and can explain it to others.'),
        T('TCS roles & reporting lines', 'You know the TCS roles and reporting lines and who to involve for what.'),
        T('Working onsite and offshore', 'You know how onsite and offshore work together and help make that collaboration smooth.'),
      ] },
      { area: 'DevOps at the bank', topics: [
        T('DevOps way of working', 'You know how DevOps works within the bank and help others apply it.'),
        T('Blocks & chapters', 'You understand how blocks and chapters work and use them to get things done.'),
        T('Change & release process', 'You know the change and release process inside out and help others through it.'),
        T('Incident & problem management', 'You know how incidents and problems are handled and can lead them.'),
      ] },
      { area: 'Meeting structures', topics: [
        T('Team rituals (stand-up, refinement, retro)', 'You know the purpose of each ritual and can facilitate them well.'),
        T('Quarterly planning', 'You understand the quarterly planning cycle and contribute to it actively.'),
        T('Chapter meetings', 'You know how chapter meetings work and use them to share and grow knowledge.'),
        T('Escalation routes', 'You know which escalation routes and decision forums exist and when to use them.'),
      ] },
    ],
  },
]
export const KNOWLEDGE_CATS = TSHAPE.map(c => c.cat)
export const LEVELS = ['', 'Basic', 'Working', 'Advanced', 'Expert']   // index = level 1–4
export const LEVEL_HELP = [
  '',
  'Basic: you know what it is and can follow along',
  'Working: you can do it yourself with some help',
  'Advanced: you do it independently and help others',
  'Expert: you are the go-to person and coach others',
]
export const MAX_GOALS = 3
export const GOAL_RAG = ['Green', 'Amber', 'Red']
