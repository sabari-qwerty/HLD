import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

function node(id: string, kind: DNode['kind'], label: string, x: number, y: number, options: Partial<DNode> = {}): DNode {
  return { id, kind, label, x, y, state: 'idle', ...options }
}

function edge(id: string, from: string, to: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edge: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const user = node('user', 'client', 'Browser', 1, 4, { tag: 'you' })
const dns = node('dns', 'dns', 'DNS', 4, 1, { sub: 'third-party service' })
const box = node('box', 'server', 'One server', 8, 4, { sub: 'web app + DB + cache', state: 'active' })
const web = node('web', 'server', 'Web server', 6, 4, { sub: 'web tier', state: 'active' })
const db = node('db', 'database', 'Database', 10, 4, { sub: 'data tier', state: 'active' })

const lesson: Lesson = {
  num: 14,
  slug: 'single-server-to-tiers',
  title: 'Single server → separate web tier and DB',
  summary: 'Start with everything on one box, see why it stops working, and split the web tier from the data tier.',
  level: 'Beginner',
  minutes: 9,
  prereqs: ['request-lifecycle', 'dns-deep-dive'],
  learn: [
    'Trace a request to a single-server setup',
    'Explain why one box slows down as traffic grows',
    'Spot the single point of failure',
    'Split the web tier from the data tier',
    'Say what the split does not fix yet',
  ],
  steps: [
    {
      id: 'one-box', short: 'Everything on one box', kind: 'problem', title: 'Your whole app runs on one server',
      body: [
        'A new app starts small. One server runs the web app, the database and the cache together.',
        'That is a fine place to begin. A single server can be enough for a proof of concept.',
      ],
      facts: ['f1', 'f4'],
      callouts: [{ kind: 'key-idea', body: 'Starting on one server is normal. The skill is knowing **when** it stops being enough.', facts: ['f4', 'f8'] }],
      whatChanged: ['+ One server running web app, database and cache'], metrics: [],
      scene: {
        nodes: [user, box],
        edges: [],
        packets: [],
        legend: ['request', 'response'],
        caption: 'A browser and a single server that runs the web app, the database and the cache.',
      },
    },
    {
      id: 'request-flow', short: 'Follow one request', kind: 'naive', title: 'A request goes straight to that box',
      body: [
        'The browser asks DNS for the domain. DNS is usually a paid third-party service, not something on your server.',
        'DNS returns an IP address, like `15.125.23.214`. The browser then sends HTTP requests straight to your server, which answers with HTML or JSON.',
        'The beginner plan for growth: keep this box and hope it keeps up.',
      ],
      facts: ['f2', 'f3'],
      callouts: [], whatChanged: ['+ DNS lookup', '+ HTTP request to the server'], metrics: [],
      scene: {
        nodes: [user, dns, { ...box, badge: '15.125.23.214' }],
        edges: [
          edge('lookup', 'user', 'dns', { label: 'IP for the domain?' }),
          edge('http', 'user', 'box', { label: 'HTTP request' }),
        ],
        packets: [
          packet('lookup', 'request'),
          packet('lookup', 'response', { reverse: true, delayMs: 900 }),
          packet('http', 'request', { delayMs: 1800 }),
          packet('http', 'response', { reverse: true, delayMs: 2700 }),
        ],
        legend: ['request', 'response'],
        caption: 'The browser gets the IP address from DNS, then sends its HTTP request directly to the one server.',
      },
    },
    {
      id: 'contention', short: 'Traffic grows', kind: 'break', title: 'The web app and the database fight over one machine',
      body: [
        'More users means more requests. The server needs more CPU, memory, disk and network until it reaches its capacity. Then its performance starts to degrade.',
        'The database makes it worse. As it stores more data and serves more queries, it slows down because it shares the same machine with the app.',
      ],
      facts: ['f5', 'f6'],
      callouts: [{ kind: 'warning', body: 'Once a server hits its load limit, users usually see slow responses or cannot connect at all.', facts: ['f15'] }],
      whatChanged: ['The server is saturated'],
      metrics: [
        { id: 'users', label: 'Users online', value: '10×', illustrative: true, facts: [] },
        { id: 'cpu', label: 'Server CPU', value: '100%', illustrative: true, facts: [] },
      ],
      scene: {
        nodes: [
          node('u1', 'client', 'User', 1, 1),
          { ...user, label: 'User', tag: undefined },
          node('u3', 'client', 'User', 1, 7),
          { ...box, state: 'slow', badge: 'App and DB compete' },
        ],
        edges: [
          edge('r1', 'u1', 'box'),
          edge('r2', 'user', 'box'),
          edge('r3', 'u3', 'box'),
        ],
        packets: [
          packet('r1', 'request', { count: 3, durationMs: 1600 }),
          packet('r2', 'request', { count: 3, durationMs: 1600, delayMs: 300 }),
          packet('r3', 'request', { count: 3, durationMs: 1600, delayMs: 600 }),
        ],
        legend: ['request'],
        caption: 'Many users send requests to one server, which slows down because the app and database share its resources. User counts are illustrative.',
      },
    },
    {
      id: 'outage', short: 'The box goes down', kind: 'break', title: 'One server is one point of failure',
      body: [
        'Users connect to this server directly. If it goes offline, nobody can reach the website.',
        'In the book\'s large-scale chat example, that single point of failure is the biggest reason to move beyond one server.',
      ],
      facts: ['f7', 'f8'],
      callouts: [], whatChanged: ['The only server is offline'], metrics: [],
      scene: {
        nodes: [user, { ...box, state: 'failed', badge: 'Offline' }],
        edges: [edge('http', 'user', 'box', { label: 'HTTP request', style: 'error', broken: true })],
        packets: [packet('http', 'error', { dropAt: 0.6 })],
        legend: ['request', 'error'],
        caption: 'The request never reaches the offline server, so the whole site is down.',
      },
    },
    {
      id: 'split', short: 'Split web and data', kind: 'technique', title: 'Move the database to its own server',
      body: [
        'Use two servers. One handles web and mobile traffic: the **web tier**. The other runs the database: the **data tier**.',
        'Now the app and the database stop competing for one machine, so both get more capacity.',
      ],
      facts: ['f3', 'f9', 'f11'],
      callouts: [{ kind: 'good-to-know', body: 'Splitting an app into parts that each have one clear job is called **functional decomposition**.', facts: ['f12'] }],
      whatChanged: ['+ Web server (web tier)', '+ Database server (data tier)'], metrics: [],
      scene: {
        nodes: [user, web, db],
        edges: [
          edge('http', 'user', 'web', { label: 'HTTP request' }),
          edge('query', 'web', 'db', { label: 'query' }),
        ],
        packets: [
          packet('http', 'request'),
          packet('query', 'request', { delayMs: 900 }),
          packet('query', 'response', { reverse: true, delayMs: 1800 }),
          packet('http', 'response', { reverse: true, delayMs: 2700 }),
        ],
        legend: ['request', 'response'],
        caption: 'The browser talks to the web server, and the web server queries a separate database server.',
      },
    },
    {
      id: 'independent', short: 'Scale each tier', kind: 'technique', title: 'Each tier can now grow on its own',
      body: [
        'Separate tiers can be scaled independently. If the web tier is the bottleneck, you change the web tier. If queries are slow, you work on the data tier.',
        'The next lessons do exactly that: scale a tier, then add more web servers behind a load balancer.',
      ],
      facts: ['f10'],
      callouts: [], whatChanged: ['Web tier and data tier scale separately'], metrics: [],
      scene: {
        nodes: [
          user,
          { ...web, badge: 'scale the web tier' },
          { ...db, badge: 'scale the data tier' },
        ],
        edges: [
          edge('http', 'user', 'web'),
          edge('query', 'web', 'db'),
        ],
        packets: [packet('http', 'request'), packet('query', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'The web tier and the data tier each carry their own scaling decision.',
      },
    },
    {
      id: 'still-single', short: 'What is still fragile', kind: 'tradeoff', title: 'Two servers, but still no backup for either',
      body: [
        'Splitting the tiers makes the system more complex: there are now two machines to run instead of one.',
        'It also leaves the old weakness in place twice. Users still hit one web server directly, so if it goes offline the site is down. With one database, the data tier has no failover either.',
      ],
      facts: ['f7', 'f13', 'f14'],
      callouts: [{ kind: 'warning', body: 'Two tiers are not redundancy. Each tier still has exactly one machine.', facts: ['f7', 'f14'] }],
      whatChanged: ['More parts to operate', 'Each tier is still a single point of failure'], metrics: [],
      scene: {
        nodes: [
          user,
          { ...web, state: 'failed', badge: 'still one' },
          { ...db, state: 'slow', badge: 'no failover' },
        ],
        edges: [
          edge('http', 'user', 'web', { style: 'error', broken: true }),
          edge('query', 'web', 'db', { active: false }),
        ],
        packets: [packet('http', 'error', { dropAt: 0.6 })],
        legend: ['request', 'error'],
        caption: 'When the single web server fails, the request is dropped. The single database has no failover either.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Start simple, then split by responsibility',
      body: [
        'One server is a fine start. It slows down when the app and database compete for resources, and it takes the whole site down when it fails.',
        'Splitting into a web tier and a data tier removes the competition and lets each tier scale on its own. Redundancy comes next.',
      ],
      facts: ['f2', 'f3', 'f4', 'f6', 'f7', 'f9', 'f10', 'f11', 'f14'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [user, dns, web, db],
        edges: [
          edge('lookup', 'user', 'dns', { label: 'IP?' }),
          edge('http', 'user', 'web', { label: 'HTTP' }),
          edge('query', 'web', 'db', { label: 'query' }),
        ],
        packets: [
          packet('lookup', 'request'),
          packet('http', 'request', { delayMs: 900 }),
          packet('query', 'request', { delayMs: 1800 }),
        ],
        legend: ['request'],
        caption: 'The full two-tier flow: DNS lookup, HTTP to the web tier, and a query to the data tier.',
      },
    },
  ],
  wwh: {
    why: [
      'On one server the app and the database compete for CPU, memory, disk and network, so both slow down as load grows.',
      'One server is a single point of failure: when it goes offline, users cannot reach the site.',
    ],
    when: [
      'Split the tiers once the user base grows and one server is no longer enough.',
      'Start on one server for a proof of concept or an app that does not yet need to scale.',
    ],
    whenNot: ['A proof of concept may not need it. Not every application has to be highly available and scalable from day one.'],
    how: [
      'Put web and mobile traffic on one server (the web tier) and the database on another (the data tier).',
      'Scale each tier on its own when it becomes the bottleneck.',
    ],
    tradeoffs: [
      'More machines make the system more complex to run.',
      'Each tier still has one machine, so neither tier has failover or redundancy yet.',
    ],
    facts: ['f4', 'f5', 'f6', 'f7', 'f9', 'f10', 'f13', 'f14'],
  },
  quiz: [
    {
      q: 'Why does moving the database to its own machine help while the web tier still has one server?',
      options: [
        'The app and the database stop competing for the same resources',
        'The database no longer needs a network',
        'DNS can now cache the database',
      ],
      answer: 0,
      explain: 'On one box the database competes with the app server. On its own machine, both get more capacity.',
      facts: ['f6', 'f11'],
    },
    {
      q: 'Users connect directly to your only web server. What happens when it goes offline?',
      options: ['DNS sends them to the database', 'Users cannot reach the website', 'Requests queue until it returns'],
      answer: 1,
      explain: 'With a direct connection to one server, there is nowhere else for the request to go.',
      facts: ['f7'],
    },
    {
      q: 'What is the main benefit of separating the web tier from the data tier?',
      options: ['It removes all single points of failure', 'It makes the app simpler', 'Each tier can be scaled independently'],
      answer: 2,
      explain: 'The split lets each tier scale on its own. It adds complexity, and each tier is still one machine.',
      facts: ['f10', 'f13', 'f14'],
    },
  ],
  sources: [
    { id: 'f1', claim: "The simplest starting design runs everything on one server: the web app, the database and the cache.", cite: "SDI1 p.6" },
    { id: 'f2', claim: "Users reach the site by domain name; DNS (usually a paid third-party service, not hosted on our servers) returns an IP address, such as 15.125.23.214 in the book's example.", cite: "SDI1 p.7" },
    { id: 'f3', claim: "Once the client has the IP address, it sends HTTP requests directly to the web server, which returns HTML pages or a JSON response.", cite: "SDI1 p.7" },
    { id: 'f4', claim: "A single-server architecture is good enough for a proof of concept, and not every application needs to be highly available and scalable.", cite: "UDS p.158" },
    { id: 'f5', claim: "As requests grow, the application server needs more CPU, memory, disk and network, eventually reaches its capacity, and its performance starts to degrade.", cite: "UDS p.158" },
    { id: 'f6', claim: "As the database stores more data and serves more queries, it slows down because it competes for resources with the application server.", cite: "UDS p.158" },
    { id: 'f7', claim: "When users connect directly to one web server, they cannot reach the website if that server is offline.", cite: "SDI1 p.9" },
    { id: 'f8', claim: "In the chat-system example, one server is an acceptable starting point. At the target scale, the single point of failure is the biggest reason to move beyond one server.", cite: "SDI1 p.185" },
    { id: 'f9', claim: "When the user base grows, one server is not enough, so the design uses one server for web and mobile traffic (the web tier) and another for the database (the data tier).", cite: "SDI1 p.8" },
    { id: 'f10', claim: "Separating the web tier and the data tier lets each one be scaled independently.", cite: "SDI1 p.8" },
    { id: 'f11', claim: "Moving the database to a dedicated machine increases the capacity of both the application server and the database, because they no longer compete for resources.", cite: "UDS p.159" },
    { id: 'f12', claim: "Breaking an application into separate components, each with its own well-defined responsibility, is called functional decomposition.", cite: "UDS p.159" },
    { id: 'f13', claim: "Distributing an application across multiple nodes makes it more complex.", cite: "UDS p.159" },
    { id: 'f14', claim: "With a single database, the data tier still has no failover or redundancy.", cite: "SDI1 pp.10–11" },
    { id: 'f15', claim: "If many users access the web server at once and it reaches its load limit, users generally get slower responses or fail to connect.", cite: "SDI1 p.9" },
  ], // GENERATED
}

export default lesson
