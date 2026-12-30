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

const users = node('users', 'client', 'Users', 1, 4)
const lb = node('lb', 'loadbalancer', 'Load balancer', 5, 4, { sub: 'public IP', state: 'active' })
const s1 = node('s1', 'server', 'Server 1', 10, 1, { sub: 'private IP' })
const s2 = node('s2', 'server', 'Server 2', 10, 4, { sub: 'private IP' })
const s3 = node('s3', 'server', 'Server 3', 10, 7, { sub: 'private IP' })

const pool = (opts: { s1?: Partial<DNode>; s2?: Partial<DNode>; s3?: Partial<DNode> } = {}) => [
  { ...s1, ...opts.s1 }, { ...s2, ...opts.s2 }, { ...s3, ...opts.s3 },
]
const fanOut = (opts: Partial<DEdge> = {}) => [
  edge('in', 'users', 'lb', { label: 'HTTP' }),
  edge('to1', 'lb', 's1', opts), edge('to2', 'lb', 's2', opts), edge('to3', 'lb', 's3', opts),
]

const lesson: Lesson = {
  num: 16,
  slug: 'load-balancing',
  title: 'Load balancing: DNS / L4 / L7, health checks',
  summary: 'Spread requests over many servers, skip the broken ones, and choose between DNS, L4 and L7 balancing.',
  level: 'Beginner',
  minutes: 12,
  prereqs: ['vertical-vs-horizontal-scaling', 'dns-deep-dive'],
  learn: [
    'Explain what a load balancer does',
    'Compare passive and active health checks',
    'Pick a balancing algorithm',
    'Tell DNS, L4 and L7 balancing apart',
    'Avoid making the balancer a new weak spot',
  ],
  steps: [
    {
      id: 'one-server', short: 'One server, too much', kind: 'problem', title: 'Three servers, but one front door',
      body: [
        'You scaled out: there are now three web servers. But every user is still pointed at server 1.',
        'If everyone keeps hitting a single server, that server will eventually fall over as requests keep growing.',
      ],
      facts: ['f1'],
      callouts: [], whatChanged: ['+ Server 2', '+ Server 3'], metrics: [],
      scene: {
        nodes: [users, ...pool({ s1: { state: 'slow', badge: 'all traffic', sub: undefined }, s2: { sub: undefined }, s3: { sub: undefined } })],
        edges: [edge('hit', 'users', 's1')],
        packets: [packet('hit', 'request', { count: 4, durationMs: 1600 })],
        legend: ['request'],
        caption: 'In this illustrative three-server setup, all requests go to server 1 while the other two sit idle.',
      },
    },
    {
      id: 'dns-rr', short: 'List every IP in DNS', kind: 'naive', title: 'Put every server\'s IP in the DNS record',
      body: [
        'A simple idea: give each server a public IP and list all of them in the DNS record. Each client picks one when it resolves the name.',
        'This is **DNS load balancing**, and it does work.',
      ],
      facts: ['f17'],
      callouts: [], whatChanged: ['+ DNS record with three IPs'], metrics: [],
      scene: {
        nodes: [
          users,
          node('dns', 'dns', 'DNS', 5, 1, { badge: '3 IPs' }),
          ...pool({ s1: { sub: 'public IP' }, s2: { sub: 'public IP' }, s3: { sub: 'public IP' } }),
        ],
        edges: [
          edge('ask', 'users', 'dns', { label: 'IP?' }),
          edge('d1', 'users', 's1'), edge('d2', 'users', 's2'), edge('d3', 'users', 's3'),
        ],
        packets: [
          packet('ask', 'request'), packet('ask', 'response', { reverse: true, delayMs: 900 }),
          packet('d1', 'request', { delayMs: 1800 }), packet('d2', 'request', { delayMs: 2100 }), packet('d3', 'request', { delayMs: 2400 }),
        ],
        legend: ['request', 'response'],
        caption: 'In this illustrative setup, DNS returns three server IPs and different clients connect to different servers.',
      },
    },
    {
      id: 'dns-dead', short: 'DNS sends to the dead', kind: 'break', title: 'DNS keeps handing out a dead server',
      body: [
        'Server 2 crashes. DNS does not know. It keeps giving out server 2\'s IP, and some users connect to nothing.',
        'Even if you remove the IP from the record, clients have it cached. The fix takes time to reach them.',
      ],
      facts: ['f17'],
      callouts: [{ kind: 'good-to-know', body: 'In practice, DNS balancing is used to spread traffic across **data centers in different regions**.', facts: ['f18'] }],
      whatChanged: ['Server 2 is down, but DNS still lists it'], metrics: [],
      scene: {
        nodes: [
          users,
          node('dns', 'dns', 'DNS', 5, 1, { badge: 'still 3 IPs' }),
          ...pool({ s1: { sub: 'public IP' }, s2: { sub: 'public IP', state: 'failed', badge: 'down' }, s3: { sub: 'public IP' } }),
        ],
        edges: [
          edge('ask', 'users', 'dns'),
          edge('d1', 'users', 's1'), edge('d2', 'users', 's2', { style: 'error', broken: true }), edge('d3', 'users', 's3'),
        ],
        packets: [packet('d1', 'request'), packet('d2', 'error', { dropAt: 0.8 }), packet('d3', 'request', { delayMs: 300 })],
        legend: ['request', 'error'],
        caption: 'In the same illustrative DNS setup, requests to the crashed server 2 fail because DNS and client caches still list its IP.',
      },
    },
    {
      id: 'add-lb', short: 'Add a load balancer', kind: 'technique', title: 'One address in front, many servers behind',
      body: [
        'Put a **load balancer** in front. Users connect to its public IP. It spreads traffic across the servers in its pool.',
        'The servers now use private IPs that clients cannot reach over the internet. Clients no longer need to know them.',
        'If server 2 goes offline, traffic goes to the others. If traffic grows, add a server to the pool and the balancer starts using it.',
      ],
      facts: ['f2', 'f3', 'f4', 'f5'],
      callouts: [], whatChanged: ['+ Load balancer with a public IP', 'Servers moved to private IPs'], metrics: [],
      scene: {
        nodes: [users, lb, ...pool()],
        edges: fanOut(),
        packets: [
          packet('in', 'request', { count: 3, durationMs: 1200 }),
          packet('to1', 'request', { delayMs: 900 }), packet('to2', 'request', { delayMs: 1300 }), packet('to3', 'request', { delayMs: 1700 }),
        ],
        legend: ['request'],
        caption: 'In this illustrative setup, the load balancer forwards each request to one of three servers on private IPs.',
      },
    },
    {
      id: 'availability', short: 'Why two beat one', kind: 'technique', title: 'More servers, more nines',
      body: [
        'Assume the load balancer stays up and can send all traffic to either healthy server. If the two servers fail independently and each is 99% available, the chance both are down is 0.01 × 0.01.',
        'So the theoretical availability is 1 − 0.0001 = **99.99%**.',
        'Real availability can differ. Removing a broken server takes time, failures can be linked, and surviving servers may struggle under the extra load.',
      ],
      facts: ['f6', 'f7'],
      callouts: [], whatChanged: [],
      metrics: [
        { id: 'one', label: 'One server', value: '99%', illustrative: false, facts: ['f6'] },
        { id: 'two', label: 'Two independent servers', value: '99.99%', illustrative: false, emphasis: true, facts: ['f6'] },
      ],
      scene: {
        nodes: [users, lb, { ...s1, y: 2 }, { ...s2, y: 6, badge: 'either can serve' }],
        edges: [edge('in', 'users', 'lb'), edge('to1', 'lb', 's1'), edge('to2', 'lb', 's2')],
        packets: [packet('in', 'request'), packet('to1', 'request', { delayMs: 900 }), packet('to2', 'request', { delayMs: 1200 })],
        legend: ['request'],
        caption: 'Two independent servers at 99% each give 99.99% theoretical availability if the balancer stays up and either server can carry the traffic.',
      },
    },
    {
      id: 'health', short: 'Health checks', kind: 'technique', title: 'Health checks pull bad servers out of the pool',
      body: [
        '**Passive check:** while routing real traffic, the balancer can take a server out of the pool if it is unreachable, times out, or returns a status like 503.',
        '**Active check:** the balancer calls each server\'s health endpoint on a schedule. `200` means ready. A `5xx` or a timeout counts as a failed check. The balancer can use that result to decide whether to take the server out of the pool.',
        'The same trick allows zero-downtime deploys: a few servers at a time report unavailable, finish their in-flight requests, and restart.',
      ],
      facts: ['f13', 'f14', 'f16'],
      callouts: [{ kind: 'warning', body: 'If a health check is buggy, **every** server can fail it. A smart balancer then ignores the checks instead of emptying the pool.', facts: ['f15'] }],
      whatChanged: ['+ Health checks', 'Server 2 removed from the pool'], metrics: [],
      scene: {
        nodes: [users, lb, ...pool({ s2: { state: 'failed', badge: '503' } })],
        edges: [
          edge('in', 'users', 'lb'),
          edge('to1', 'lb', 's1', { label: 'GET /health' }),
          edge('to2', 'lb', 's2', { label: 'GET /health', style: 'error', broken: true }),
          edge('to3', 'lb', 's3', { label: 'GET /health' }),
        ],
        packets: [
          packet('to1', 'request'), packet('to1', 'response', { reverse: true, delayMs: 900 }),
          packet('to2', 'error', { dropAt: 0.9 }),
          packet('to3', 'request'), packet('to3', 'response', { reverse: true, delayMs: 900 }),
        ],
        legend: ['request', 'response', 'error'],
        caption: 'The load balancer polls each server\'s health endpoint. Server 2 answers 503 and is taken out of the pool. The /health path and the choice of 503 for this active check are illustrative.',
      },
    },
    {
      id: 'algorithms', short: 'Pick a server', kind: 'technique', title: 'Which server gets the next request?',
      body: [
        'Algorithms range from simple **round robin** to **consistent hashing** to ones that look at server load.',
        'Round robin ignores cost. At Google it led to up to a 2x CPU spread between the least and most loaded tasks, partly because some requests cost 1000x more than others.',
        'Balancing on stale load numbers can backfire: a new server reports zero load and gets flooded. A trick that works remarkably well in practice: pick **two servers at random** and send the request to the less loaded one.',
      ],
      facts: ['f8', 'f9', 'f10', 'f11', 'f12'],
      callouts: [], whatChanged: ['Balancer picks the less loaded of two random servers'], metrics: [],
      scene: {
        nodes: [
          users, lb,
          ...pool({ s1: { badge: 'busy' }, s2: { badge: 'picked', state: 'active' }, s3: { state: 'dimmed', sub: 'not sampled' } }),
        ],
        edges: [
          edge('in', 'users', 'lb'),
          edge('to1', 'lb', 's1', { active: false, label: 'sampled' }),
          edge('to2', 'lb', 's2', { label: 'less loaded' }),
          edge('to3', 'lb', 's3', { active: false }),
        ],
        packets: [packet('in', 'request'), packet('to2', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'Two servers are sampled at random. The request goes to server 2, the less loaded of the two.',
      },
    },
    {
      id: 'l4-l7', short: 'L4 or L7?', kind: 'technique', title: 'Balance TCP connections or HTTP requests',
      body: [
        '**L4 (transport layer):** clients connect to a virtual IP. The balancer picks a server per TCP connection, often by hashing the connection\'s addresses and ports, and just forwards packets. Very fast, but it only moves bytes without understanding them, so it generally cannot terminate TLS.',
        '**L7 (application layer):** an HTTP reverse proxy. It reads each request, so it can terminate TLS, rate-limit by header, or route a session by cookie.',
        'L7 can do more but has lower throughput. An L7 balancer can sit behind an L4 balancer that takes the traffic from the internet.',
      ],
      facts: ['f19', 'f20', 'f21', 'f22', 'f23', 'f25'],
      callouts: [], whatChanged: ['+ L4 balancer (VIP)', '+ L7 balancer (HTTP proxy)'], metrics: [],
      scene: {
        nodes: [
          users,
          node('l4', 'loadbalancer', 'L4 balancer', 4, 4, { sub: 'TCP, VIP', state: 'active' }),
          node('l7', 'loadbalancer', 'L7 balancer', 7, 4, { sub: 'HTTP proxy', state: 'new' }),
          { ...s1, x: 11 }, { ...s2, x: 11 }, { ...s3, x: 11 },
        ],
        edges: [
          edge('tcp', 'users', 'l4', { label: 'TCP' }),
          edge('fwd', 'l4', 'l7'),
          edge('to1', 'l7', 's1', { label: 'HTTP' }), edge('to2', 'l7', 's2'), edge('to3', 'l7', 's3'),
        ],
        packets: [
          packet('tcp', 'request'), packet('fwd', 'request', { delayMs: 900 }), packet('to2', 'request', { delayMs: 1800 }),
        ],
        legend: ['request'],
        caption: 'Traffic passes a fast L4 balancer first, then an L7 HTTP proxy that routes each request to a server.',
      },
    },
    {
      id: 'tradeoffs', short: 'New weak spots', kind: 'tradeoff', title: 'The balancer itself can become the problem',
      body: [
        'All traffic now goes through the load balancer. If it goes down, the app behind it goes down too.',
        'One fix is a secondary balancer that becomes active when the first fails. Balancers usually watch each other with a periodic heartbeat.',
        'Sticky sessions send requests from the same logical session to the same server. This can create hotspots when some sessions are much more expensive than others.',
      ],
      facts: ['f23', 'f24', 'f26', 'f27'],
      callouts: [{ kind: 'anti-pattern', body: 'A single dedicated load balancer is a single point of failure.', facts: ['f26', 'f27'] }],
      whatChanged: ['+ Standby load balancer', 'Heartbeat between balancers'], metrics: [],
      scene: {
        nodes: [
          users,
          { ...lb, y: 2, state: 'failed', badge: 'down' },
          node('lb2', 'loadbalancer', 'Standby LB', 5, 6, { state: 'new', badge: 'takes over' }),
          ...pool(),
        ],
        edges: [
          edge('in', 'users', 'lb', { style: 'error', broken: true }),
          edge('hb', 'lb2', 'lb', { style: 'async', label: 'heartbeat', active: false }),
          edge('in2', 'users', 'lb2'),
          edge('b1', 'lb2', 's1'), edge('b2', 'lb2', 's2'), edge('b3', 'lb2', 's3'),
        ],
        packets: [
          packet('in', 'error', { dropAt: 0.7 }),
          packet('in2', 'request', { delayMs: 600 }), packet('b2', 'request', { delayMs: 1500 }),
        ],
        legend: ['request', 'async', 'error'],
        caption: 'The active load balancer fails. The standby notices the missing heartbeat and takes over the traffic.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'One front door, healthy servers behind it',
      body: [
        'A load balancer gives clients one address and spreads requests across a pool. Health checks help the balancer decide which servers to remove.',
        'Use DNS to spread traffic across regions, L4 for fast connection balancing, and L7 when you need to read HTTP. A standby can take over if the active balancer fails.',
      ],
      facts: ['f2', 'f3', 'f5', 'f13', 'f14', 'f18', 'f19', 'f21', 'f22', 'f23', 'f26', 'f27'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [users, lb, ...pool()],
        edges: fanOut(),
        packets: [
          packet('in', 'request', { count: 3, durationMs: 1200 }),
          packet('to1', 'request', { delayMs: 900 }), packet('to2', 'request', { delayMs: 1300 }), packet('to3', 'request', { delayMs: 1700 }),
        ],
        legend: ['request'],
        caption: 'Users reach one load balancer that spreads requests across a pool of healthy servers.',
      },
    },
  ],
  wwh: {
    why: [
      'One server eventually falls over as requests grow, and clients need one address that does not depend on any single server.',
      'A load balancer can take faulty servers out of the pool, which raises availability.',
    ],
    when: [
      'Use one when several interchangeable servers handle the same requests.',
      'Use DNS balancing to spread traffic across regions. Use L4 to balance connections and L7 when routing depends on HTTP.',
    ],
    whenNot: [
      'Do not rely on DNS alone to balance servers: it keeps serving dead IPs and changes are slowed by caching.',
      'Avoid sticky sessions unless you need them: they can create hotspots.',
    ],
    how: [
      'Clients connect to the balancer\'s public IP or VIP; servers sit on private IPs in a pool.',
      'Passive and active health checks help the balancer decide whether to remove a server that times out or returns errors.',
      'Choose an algorithm such as round robin, consistent hashing, or "least loaded of two random picks".',
    ],
    tradeoffs: [
      'L4 is very fast but only moves bytes without inspecting HTTP; L7 can terminate TLS, rate-limit by HTTP header, and route a session to the same server by cookie, but has lower throughput.',
      'When all traffic passes through one dedicated balancer, that balancer is a single point of failure. A standby can take over if it fails.',
      'A buggy health check can mark every server unhealthy.',
    ],
    facts: ['f1', 'f3', 'f5', 'f8', 'f10', 'f13', 'f14', 'f15', 'f17', 'f18', 'f19', 'f21', 'f23', 'f24', 'f25', 'f26', 'f27'],
  },
  quiz: [
    {
      q: 'A plain DNS record lists three server IPs. Server 2 crashes. What can happen while DNS or client caches still list its IP?',
      options: [
        'DNS removes server 2 instantly',
        'Some clients keep connecting to server 2, and even a fixed record takes time to reach cached clients',
        'DNS instructs every client to retry server 1',
      ],
      answer: 1,
      explain: 'DNS does not know the server is down, and DNS entries are cached, so changes take time to propagate.',
      facts: ['f17'],
    },
    {
      q: 'Two servers are each 99% available and fail independently. An always-available load balancer can immediately route all traffic to either healthy server. What is the theoretical availability?',
      options: ['99%', '99.5%', '99.99%'],
      answer: 2,
      explain: 'Independent failures give a 0.01 × 0.01 = 0.0001 chance that both servers are down. Under the stated assumptions, availability is 1 − 0.0001 = 99.99%.',
      facts: ['f6', 'f7'],
    },
    {
      q: 'You need to terminate TLS and rate-limit requests by an HTTP header. Which balancer do you need?',
      options: ['An L7 (application layer) balancer', 'An L4 (transport layer) balancer', 'DNS round robin'],
      answer: 0,
      explain: 'L4 balancers only shuffle bytes and generally cannot terminate TLS. An L7 balancer reads HTTP, so it can.',
      facts: ['f21', 'f23'],
    },
  ],
  sources: [
    { id: 'f1', claim: "With a single application server, the server will eventually fall over if the number of requests directed at it keeps increasing.", cite: "UDS p.187" },
    { id: 'f2', claim: "A load balancer distributes incoming traffic among the web servers in a load-balanced set.", cite: "SDI1 p.10" },
    { id: 'f3', claim: "Users connect to the load balancer's public IP, the web servers are no longer reachable directly by clients, and the load balancer talks to them over private IPs.", cite: "SDI1 p.10" },
    { id: 'f4', claim: "With a load balancer and a second web server, if server 1 goes offline all traffic is routed to server 2; if traffic grows, you add servers to the pool and the load balancer starts sending requests to them.", cite: "SDI1 p.10" },
    { id: 'f5', claim: "Because clients do not need to know individual server addresses, servers behind a load balancer can be added or removed transparently, and the load balancer can take faulty servers out of the pool.", cite: "UDS p.188" },
    { id: 'f6', claim: "If two servers fail independently, are each 99% available, and either can carry the load, the backend pool's theoretical availability is 1 − (0.01 · 0.01) = 99.99%, assuming the load balancer stays up and routes around failures.", cite: "UDS p.188" },
    { id: 'f7', claim: "That availability figure is only theoretical: faulty servers are not removed immediately, failures may not be independent, and the remaining servers may degrade under the extra load.", cite: "UDS pp.188–189" },
    { id: 'f8', claim: "Load-balancing algorithms range from round-robin to consistent hashing to ones that take server load into account.", cite: "UDS p.189" },
    { id: 'f9', claim: "Using cached or delayed load metrics can backfire: a new server reporting load 0 gets hammered until its load is next sampled, so it alternates between very busy and idle.", cite: "UDS p.189" },
    { id: 'f10', claim: "Picking two servers at random and sending the request to the less loaded of the two works remarkably well in practice.", cite: "UDS p.189" },
    { id: 'f11', claim: "Google found that simple round robin can cause up to a 2x spread in CPU use between the least and the most loaded backend task.", cite: "SRE ch \"Load Balancing in the Datacenter\" § Simple Round Robin" },
    { id: 'f12', claim: "At Google, the most expensive requests of many services consume 1000x (or more) CPU than the cheapest ones.", cite: "SRE ch \"Load Balancing in the Datacenter\" § Varying query costs" },
    { id: 'f13', claim: "A passive health check happens as the load balancer routes requests: if a server is unreachable, times out, or returns a non-retriable status such as 503, it can be taken out of the pool.", cite: "UDS p.190" },
    { id: 'f14', claim: "An active health check queries a dedicated health endpoint on each server periodically; it returns 200 if the server can serve requests or a 5xx if it is overloaded, and a timeout also counts as an error.", cite: "UDS p.190" },
    { id: 'f15', claim: "If a health check threshold is misconfigured or buggy, every server may fail it; a smart load balancer then treats the checks as unreliable and ignores them instead of emptying the pool.", cite: "UDS p.191" },
    { id: 'f16', claim: "With health checks, servers can be updated without downtime: a rolling set reports unavailable, the load balancer stops sending them requests, and in-flight requests drain before restart.", cite: "UDS p.191" },
    { id: 'f17', claim: "DNS load balancing puts several servers' public IPs in the DNS record and lets clients pick one; if a server goes down, DNS keeps serving its IP, and removing it takes time to propagate because DNS entries are cached.", cite: "UDS pp.192–193" },
    { id: 'f18', claim: "In practice, DNS is used to load-balance traffic across data centers in different regions (global DNS load balancing).", cite: "UDS p.193" },
    { id: 'f19', claim: "A transport-layer (L4) load balancer exposes a virtual IP (VIP); when a client opens a TCP connection to it, the balancer picks a server and shuttles that connection's packets back and forth.", cite: "UDS pp.193–194" },
    { id: 'f20', claim: "An L4 load balancer usually hashes the connection tuple (source IP/port, destination IP/port) to a server, for example with consistent hashing, to limit disruption when servers join or leave.", cite: "UDS p.194" },
    { id: 'f21', claim: "L4 balancing is very fast, but because it only moves bytes without understanding them, it generally cannot do things like terminating TLS.", cite: "UDS p.196" },
    { id: 'f22', claim: "An application-layer (L7) load balancer is an HTTP reverse proxy: it receives an HTTP request, inspects it and sends it to a backend, with separate TCP connections on each side.", cite: "UDS p.196" },
    { id: 'f23', claim: "An L7 load balancer can rate-limit by HTTP headers, terminate TLS, and route requests of the same logical session to the same backend, for example by cookie.", cite: "UDS p.196" },
    { id: 'f24', claim: "Sticky sessions can create hotspots, because some sessions are much more expensive than others.", cite: "UDS p.197" },
    { id: 'f25', claim: "L7 load balancers have more capabilities but lower throughput than L4 ones, which makes L4 better suited to protect against some DDoS attacks such as SYN floods; an L7 balancer can be used as the backend of an L4 balancer.", cite: "UDS p.197" },
    { id: 'f26', claim: "With a dedicated load balancer, all traffic goes through it, so if it goes down the application behind it does too.", cite: "UDS p.197" },
    { id: 'f27', claim: "A secondary load balancer can take over if the active one fails; load balancers often watch each other with a periodic heartbeat.", cite: "SDI1 p.260" },
  ], // GENERATED
}

export default lesson
