import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

function node(id: string, kind: DNode['kind'], label: string, x: number, y: number, options: Partial<DNode> = {}): DNode {
  return { id, kind, label, x, y, state: 'idle', ...options }
}

function edge(id: string, from: string, to: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edgeId: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge: edgeId, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const userEast = (o: Partial<DNode> = {}) => node('ue', 'user', 'User near US-East', 1, 1, { ...o })
const userWest = (o: Partial<DNode> = {}) => node('uw', 'user', 'User near US-West', 11, 1, { ...o })
const dns = (o: Partial<DNode> = {}) => node('dns', 'dns', 'geoDNS', 6, 1, { ...o })
const east = (o: Partial<DNode> = {}) => node('east', 'region', 'US-East', 2, 5, { ...o })
const west = (o: Partial<DNode> = {}) => node('west', 'region', 'US-West', 10, 5, { ...o })
const appE = (o: Partial<DNode> = {}) => node('appE', 'server', 'App', 1.5, 4.5, { parent: 'east', ...o })
const dbE = (o: Partial<DNode> = {}) => node('dbE', 'database', 'DB', 3, 6.5, { parent: 'east', ...o })
const appW = (o: Partial<DNode> = {}) => node('appW', 'server', 'App', 9.5, 4.5, { parent: 'west', ...o })
const dbW = (o: Partial<DNode> = {}) => node('dbW', 'database', 'DB', 11, 6.5, { parent: 'west', ...o })

const lesson: Lesson = {
  num: 41,
  slug: 'multi-region',
  title: 'Multi-region / multi-data-center & geo-routing',
  summary: 'Run the service in more than one data center so users get a nearby copy and a whole site can fail without taking the app down.',
  level: 'Intermediate',
  minutes: 13,
  prereqs: ['dns-deep-dive', 'leader-follower-replication', 'multi-leader-replication', 'dynamo-repair'],
  learn: [
    'Explain why one data center limits latency and availability',
    'Route users to the nearest healthy site with geoDNS',
    'Compare single-leader and multi-leader across regions',
    'Pick sync vs. async replication by distance',
    'Know when multi-region is worth the cost',
  ],
  steps: [
    {
      id: 'one-site', short: 'One data center', kind: 'problem', title: 'Everyone talks to one data center',
      body: [
        'The whole app runs in US-East. For a user on the other side of the world, the response time is over 100 ms from network latency alone. The speed of light sets that floor, not the servers.',
        'All the servers also share one building. A fiber cut or an electrical storm can take them all down together.',
      ],
      facts: ['f1', 'f2', 'f4'],
      callouts: [], whatChanged: [],
      metrics: [{ id: 'far', label: 'Far-away response', value: '> 100 ms', illustrative: false, facts: ['f1'] }],
      scene: {
        nodes: [userEast(), node('far', 'user', 'User far away', 11, 1, { state: 'slow' }), east(), appE({ state: 'active' }), dbE()],
        edges: [edge('near', 'ue', 'appE', { label: 'short trip' }), edge('long', 'far', 'appE', { label: 'long trip' })],
        packets: [packet('near', 'request', { durationMs: 500 }), packet('long', 'request', { durationMs: 2000 })],
        legend: ['request'],
        caption: 'A nearby user and a far-away user both reach the single US-East data center; the far user’s request takes much longer.',
      },
    },
    {
      id: 'copy-app', short: 'Copy the app servers', kind: 'naive', title: 'First idea: add a second site with app servers',
      body: [
        'A beginner adds US-West with its own app servers and sends nearby users there. The trip from those users to the app servers is now shorter.',
        'But there is still one database, and its leader lives in US-East. Every write from the US-West app must cross the link to reach it.',
      ],
      facts: ['f1', 'f5', 'f6'],
      callouts: [], whatChanged: ['+ US-West app servers', 'Database still only in US-East'], metrics: [],
      scene: {
        nodes: [userWest(), east(), appE(), dbE({ badge: 'leader', state: 'active' }), west(), appW({ state: 'active' })],
        edges: [
          edge('uw-app', 'uw', 'appW', { label: 'nearby' }),
          edge('cross', 'appW', 'dbE', { label: 'every write crosses', style: 'request' }),
        ],
        packets: [packet('uw-app', 'request', { durationMs: 500 }), packet('cross', 'request', { delayMs: 500, durationMs: 1800 })],
        legend: ['request'],
        caption: 'The US-West app server must send each write all the way to the database leader in US-East.',
      },
    },
    {
      id: 'link-breaks', short: 'The link breaks', kind: 'break', title: 'The cross-region link is the weak spot',
      body: [
        'Traffic between data centers usually crosses the public internet, which may be less reliable than a local network. With one leader, writes travel over that link synchronously.',
        'When the link is cut, US-West users cannot write at all. A local follower can still serve reads if one is available, but those reads may be stale.',
      ],
      facts: ['f6', 'f7', 'f20'],
      callouts: [{ kind: 'warning', body: 'Writes sent from a region without a leader depend on the cross-region link.', facts: ['f7'] }],
      whatChanged: ['The link between regions is broken.'], metrics: [],
      scene: {
        nodes: [userWest({ badge: 'write fails' }), east(), appE(), dbE({ badge: 'leader' }), west(), appW({ state: 'active', badge: 'leader unreachable' })],
        edges: [
          edge('uw-app', 'uw', 'appW'),
          edge('cross', 'appW', 'dbE', { label: 'link cut', style: 'error', broken: true }),
        ],
        packets: [packet('uw-app', 'request', { durationMs: 500 }), packet('cross', 'request', { delayMs: 500, dropAt: 0.5 })],
        legend: ['request', 'error'],
        caption: 'The link between US-West and US-East is cut, so writes from US-West never reach the leader.',
      },
    },
    {
      id: 'geodns', short: 'Geo-routing', kind: 'technique', title: 'Send each user to the nearest site',
      body: [
        'First, routing. **geoDNS** answers a name lookup based on where the user is. A user near US-West gets US-West’s address, and a user near US-East gets US-East’s.',
        'Global DNS load balancing works the same way. It infers location from the client’s IP and returns the closest clusters, also weighing congestion and cluster health.',
      ],
      facts: ['f11', 'f15'],
      callouts: [], whatChanged: ['+ geoDNS in front of both regions'],
      metrics: [
        { id: 'splitE', label: 'Traffic to US-East', value: 'x%', illustrative: false, facts: ['f11'] },
        { id: 'splitW', label: 'Traffic to US-West', value: '(100 – x)%', illustrative: false, facts: ['f11'] },
      ],
      scene: {
        nodes: [userEast(), dns({ state: 'active' }), userWest(), east(), appE({ state: 'active' }), dbE(), west(), appW({ state: 'active' }), dbW()],
        edges: [
          edge('qE', 'ue', 'dns', { label: 'where?', style: 'handshake' }),
          edge('qW', 'uw', 'dns', { label: 'where?', style: 'handshake' }),
          edge('toE', 'ue', 'appE', { label: 'US-East' }),
          edge('toW', 'uw', 'appW', { label: 'US-West' }),
        ],
        packets: [packet('qE', 'handshake'), packet('qW', 'handshake'), packet('toE', 'request', { delayMs: 900 }), packet('toW', 'request', { delayMs: 900 })],
        legend: ['handshake', 'request'],
        caption: 'Each user asks geoDNS for an address and is sent to the closer region.',
      },
    },
    {
      id: 'multi-leader', short: 'A leader per region', kind: 'technique', title: 'Give each region its own leader',
      body: [
        'Next, the data. With **multi-leader replication**, each region has its own leader. Inside a region, normal leader–follower replication runs. Between regions, each leader sends its changes to the others.',
        'A write is now handled in the user’s own region and copied to the other region asynchronously. The user no longer waits on the cross-region trip.',
      ],
      facts: ['f6', 'f8', 'f21'],
      callouts: [{ kind: 'good-to-know', body: 'Leaderless stores do something similar: Cassandra sends each write to replicas in every data center but usually waits only for a quorum in the local one.', facts: ['f19'] }],
      whatChanged: ['+ Leader in US-West', '+ Async replication between regions'], metrics: [],
      scene: {
        nodes: [userEast(), userWest(), east(), appE(), dbE({ badge: 'leader' }), west(), appW(), dbW({ badge: 'leader', state: 'new' })],
        edges: [
          edge('wE', 'ue', 'appE', { label: 'local write' }),
          edge('wW', 'uw', 'appW', { label: 'local write' }),
          edge('dE', 'appE', 'dbE'),
          edge('dW', 'appW', 'dbW'),
          edge('repl', 'dbE', 'dbW', { label: 'async changes', style: 'replication', bidirectional: true }),
        ],
        packets: [
          packet('wE', 'request', { durationMs: 500 }), packet('wW', 'request', { durationMs: 500 }),
          packet('dE', 'request', { delayMs: 500, durationMs: 400 }), packet('dW', 'request', { delayMs: 500, durationMs: 400 }),
          packet('repl', 'replication', { delayMs: 1200, durationMs: 1600 }),
        ],
        legend: ['request', 'replication'],
        caption: 'Each region writes to its own leader, and the two leaders exchange changes in the background.',
      },
    },
    {
      id: 'failover', short: 'Region failover', kind: 'technique', title: 'When a region goes dark, send everyone to the other',
      body: [
        'A whole data center can fail from a power cut, a network outage or a natural disaster. In SDI1’s example US-West goes offline, and the load balancer routes 100% of traffic to US-East.',
        'With a leader in each region, US-East keeps running on its own. When US-West comes back, replication catches up.',
      ],
      facts: ['f3', 'f9', 'f12'],
      callouts: [], whatChanged: ['US-West is offline; all traffic goes to US-East.'],
      metrics: [{ id: 'east', label: 'Traffic to US-East', value: '100%', illustrative: false, facts: ['f12'] }],
      scene: {
        nodes: [userEast(), node('lb', 'loadbalancer', 'Load balancer', 6, 1, { state: 'active', badge: 'US-West unhealthy' }), userWest(), east(), appE({ state: 'active' }), dbE({ badge: 'leader' }), west({ state: 'failed' }), appW({ state: 'failed' }), dbW({ state: 'failed' })],
        edges: [
          edge('toE', 'ue', 'appE'),
          edge('reroute', 'uw', 'appE', { label: 'rerouted' }),
          edge('repl', 'dbE', 'dbW', { style: 'replication', broken: true, active: false }),
        ],
        packets: [packet('toE', 'request'), packet('reroute', 'request', { durationMs: 1500 })],
        legend: ['request', 'replication'],
        caption: 'With US-West down, both users are routed to US-East, which keeps serving on its own.',
      },
    },
    {
      id: 'conflicts', short: 'Write conflicts', kind: 'tradeoff', title: 'Two leaders can change the same thing',
      body: [
        'Local writes have a price. The same record can be changed in both regions at once, and those conflicting writes must be resolved.',
        'Failover has a trap too. Traffic might be routed to a data center where the user’s data is not available. A common answer is to replicate data across data centers. SDI1 cites Netflix doing it asynchronously.',
      ],
      facts: ['f10', 'f14'],
      callouts: [{ kind: 'warning', body: 'Multi-leader replication means you must have a plan for conflicting writes.', facts: ['f10'] }],
      whatChanged: [], metrics: [],
      scene: {
        nodes: [userEast({ badge: 'title = A' }), userWest({ badge: 'title = B' }), east(), appE(), dbE({ badge: 'A', state: 'slow' }), west(), appW(), dbW({ badge: 'B', state: 'slow' })],
        edges: [
          edge('wE', 'ue', 'appE', { label: 'set A' }),
          edge('wW', 'uw', 'appW', { label: 'set B' }),
          edge('repl', 'dbE', 'dbW', { label: 'conflict!', style: 'error', bidirectional: true }),
        ],
        packets: [packet('wE', 'request'), packet('wW', 'request'), packet('repl', 'replication', { delayMs: 1000 }), packet('repl', 'replication', { delayMs: 1000, reverse: true })],
        legend: ['request', 'replication', 'error'],
        caption: 'Two users set the same field to different values in different regions; replication brings the clash to light.',
      },
    },
    {
      id: 'zones', short: 'Zones vs. regions', kind: 'tradeoff', title: 'Distance changes the cost of synchronous replication',
      body: [
        'Cloud providers split a region into several data centers called **Availability Zones**. They are far enough apart to limit shared failures, but close enough that synchronous replication between them is affordable.',
        'In this design, regions replicate state asynchronously to keep cross-region latency off the write path. To survive a whole region, duplicate the full stack in another region and spread traffic with global DNS load balancing.',
      ],
      facts: ['f16', 'f17'],
      callouts: [], whatChanged: ['+ Availability Zones in each region'], metrics: [],
      scene: {
        nodes: [
          east(), node('za', 'database', 'Zone A', 1.5, 4.5, { parent: 'east' }), node('zb', 'replica', 'Zone B', 3, 6.5, { parent: 'east' }),
          west(), node('zc', 'database', 'Zone A', 9.5, 4.5, { parent: 'west' }), node('zd', 'replica', 'Zone B', 11, 6.5, { parent: 'west' }),
        ],
        edges: [
          edge('syncE', 'za', 'zb', { label: 'sync', style: 'replication' }),
          edge('syncW', 'zc', 'zd', { label: 'sync', style: 'replication' }),
          edge('async', 'za', 'zc', { label: 'async across regions', style: 'async' }),
        ],
        packets: [packet('syncE', 'replication', { durationMs: 400 }), packet('syncW', 'replication', { durationMs: 400 }), packet('async', 'async', { delayMs: 500, durationMs: 1800 })],
        legend: ['replication', 'async'],
        caption: 'Illustrative layout: each region has two zones using synchronous replication. The regions exchange changes asynchronously.',
      },
    },
    {
      id: 'stamps', short: 'Stamps and cells', kind: 'case', title: 'Case: deployment stamps and cells',
      body: [
        'Some systems go one step further and split the whole stack into independent **cells**. A gateway routes each request to the right cell. Azure Storage calls each storage cluster a **stamp**.',
        'Cells can be split by user, but also by physical location or any other dimension that suits the app.',
      ],
      facts: ['f22', 'f23'],
      callouts: [], whatChanged: ['+ Gateway routing to independent cells'], metrics: [],
      scene: {
        nodes: [
          node('gw', 'gateway', 'Gateway', 6, 1, { state: 'active' }),
          node('c1', 'region', 'Cell 1', 2, 5), node('c1s', 'service', 'Full stack', 2, 5, { parent: 'c1' }),
          node('c2', 'region', 'Cell 2', 6, 5), node('c2s', 'service', 'Full stack', 6, 5, { parent: 'c2' }),
          node('c3', 'region', 'Cell 3', 10, 5), node('c3s', 'service', 'Full stack', 10, 5, { parent: 'c3' }),
        ],
        edges: [edge('r1', 'gw', 'c1s'), edge('r2', 'gw', 'c2s'), edge('r3', 'gw', 'c3s')],
        packets: [packet('r2', 'request')],
        legend: ['request'],
        caption: 'Illustrative layout: the gateway routes each request to its assigned cell. Each of the three cells runs its own copy of the application stack.',
      },
    },
    {
      id: 'worth-it', short: 'Is it worth it?', kind: 'tradeoff', title: 'Count the cost before going multi-region',
      body: [
        'The permanent destruction of a whole region is extremely unlikely. UDS gives data residency requirements as a more common reason to operate in several regions.',
        'And it is real work. You need tools to redirect traffic, a way to keep data in sync, and testing and automated deployment at every location.',
      ],
      facts: ['f10', 'f13', 'f14', 'f18'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [
          node('route', 'note', 'Traffic redirection', 2, 3, { sub: 'geoDNS' }),
          node('sync', 'note', 'Data sync', 6, 6, { sub: 'replication, conflicts' }),
          node('deploy', 'note', 'Test & deploy', 10, 3, { sub: 'every location' }),
        ],
        edges: [], packets: [], legend: [],
        caption: 'The three challenges of a multi-data-center setup.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Near users, independent sites',
      body: [
        'One site means long trips for distant users and one shared failure. **geoDNS** uses location, and health-aware global DNS load balancing also considers availability. A **leader per region** keeps writes local and survives a cut link, at the cost of resolving conflicts. Low latency makes **synchronous replication across zones** practical. **Asynchronous replication across regions** keeps the longer network trip off the write path.',
      ],
      facts: ['f1', 'f4', 'f6', 'f10', 'f11', 'f15', 'f16', 'f17', 'f20'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [userEast(), dns(), userWest(), east(), appE(), dbE({ badge: 'leader' }), west(), appW(), dbW({ badge: 'leader' })],
        edges: [
          edge('toE', 'ue', 'appE'),
          edge('toW', 'uw', 'appW'),
          edge('repl', 'dbE', 'dbW', { style: 'replication', bidirectional: true }),
        ],
        packets: [packet('toE', 'request'), packet('toW', 'request'), packet('repl', 'replication', { delayMs: 900, durationMs: 1600 })],
        legend: ['request', 'replication'],
        caption: 'Each user reaches the nearer region, and the two regional leaders replicate to each other.',
      },
    },
  ],
  wwh: {
    why: [
      'Distance adds latency that faster servers cannot remove.',
      'Servers in one data center can fail together, so surviving a site outage needs more than one site.',
    ],
    when: [
      'Users are spread far apart and need lower latency.',
      'The app must keep running when a whole data center fails.',
      'Laws require some data to stay in a particular region.',
    ],
    whenNot: [
      'Building for the permanent loss of a region needs a strong reason. A multi-zone deployment can already tolerate a single data center outage.',
    ],
    how: [
      'Use geoDNS to route by location, and use health-aware global DNS load balancing to account for site health.',
      'With multi-leader replication, give each region a leader and replicate changes asynchronously. In a leaderless store configured for local acknowledgements, send writes to replicas across regions and wait only for a local quorum.',
      'Use synchronous replication across zones when the latency fits, and direct traffic to a healthy region during failover.',
    ],
    tradeoffs: [
      'Leaders in several regions can accept conflicting writes that must be resolved.',
      'After a failover, users can land in a data center where their data is not available unless it was replicated there.',
      'Every site needs consistent testing and automated deployment.',
    ],
    facts: ['f1', 'f2', 'f3', 'f4', 'f6', 'f10', 'f11', 'f12', 'f13', 'f14', 'f15', 'f16', 'f17', 'f18', 'f19'],
  },
  quiz: [
    {
      q: 'With a single database leader in US-East, why do writes from US-West users suffer?',
      options: [
        'Writes from the US-West app must cross the link to the leader in US-East',
        'geoDNS cannot route users to US-West',
        'Followers in US-West reject all reads',
      ],
      answer: 0,
      explain: 'All writes go through the leader. For the US-West app, that adds a cross-region trip and makes writes depend on the link.',
      facts: ['f6'],
    },
    {
      q: 'What does geoDNS use to choose which data center a user reaches?',
      options: [
        'The size of the request',
        'The user’s location',
        'Which data center has the newest data',
      ],
      answer: 1,
      explain: 'geoDNS resolves a name to addresses based on where the user is, so users go to the closest data center.',
      facts: ['f11'],
    },
    {
      q: 'Why is replication between regions usually asynchronous, while replication between zones can be synchronous?',
      options: [
        'Regions use different databases',
        'Zones cannot reach each other directly',
        'Zones are close enough for low latency; regions are far apart with high latency',
      ],
      answer: 2,
      explain: 'Zones are designed with latency low enough for synchronous replication. Between regions the latency is high, so state is replicated asynchronously.',
      facts: ['f16', 'f17'],
    },
  ],
  sources: [
    { id: 'f1', claim: "If a client is on the other side of the world from the server, the response time is over 100 ms from network latency alone, because the speed of light limits it.", cite: "UDS p.170" },
    { id: 'f2', claim: "Two reasons to put database replicas in several datacenters are to tolerate the failure of a whole datacenter and to be closer to users.", cite: "DDIA p.184" },
    { id: 'f3', claim: "A data center outage can be caused by a power outage, a network outage or a natural disaster; to survive one, data is replicated across multiple data centers so users can still reach it through the others.", cite: "SDI1 p.103" },
    { id: 'f4', claim: "Servers in the same data center can fail together from one cause, such as a fiber cut or an electrical storm; such correlated failures limit availability, so reducing them means using more than one data center.", cite: "UDS pp.262–263" },
    { id: 'f5', claim: "With normal leader-based replication across datacenters, the leader must be in one datacenter and all writes must go through it.", cite: "DDIA p.184" },
    { id: 'f6', claim: "In a single-leader deployment, writes sent from another datacenter must cross the link to the leader's datacenter, adding latency. With multi-leader replication, the local leader processes the write and replicates it asynchronously to other datacenters.", cite: "DDIA pp.184–185" },
    { id: 'f7', claim: "Traffic between datacenters usually crosses the public internet, which may be less reliable than a datacenter's local network; a single-leader setup is very sensitive to problems on that link because writes go over it synchronously.", cite: "DDIA p.185" },
    { id: 'f8', claim: "In a multi-leader configuration, each datacenter has its own leader, uses leader–follower replication inside the datacenter, and replicates its changes to the leaders in other datacenters.", cite: "DDIA p.184" },
    { id: 'f9', claim: "If a datacenter fails, single-leader replication can fail over by promoting a follower in another datacenter, while in a multi-leader setup each datacenter keeps operating independently and catches up when the failed one returns.", cite: "DDIA pp.184–185" },
    { id: 'f10', claim: "The big downside of multi-leader replication is that the same data may be modified concurrently in two datacenters, and those write conflicts must be resolved.", cite: "DDIA p.185" },
    { id: 'f11', claim: "geoDNS resolves a domain name to IP addresses based on the user's location; in SDI1's example users are geo-routed to the closest data center, with x% of traffic in US-East and (100 – x)% in US-West.", cite: "SDI1 p.23" },
    { id: 'f12', claim: "In SDI1's example, when the US-West data center goes offline, the load balancer routes 100% of traffic to the healthy US-East data center.", cite: "SDI1 pp.23–24" },
    { id: 'f13', claim: "SDI1 lists three challenges for a multi-data-center setup: redirecting traffic to the correct data center, keeping data synchronized, and testing and deploying consistently at every location.", cite: "SDI1 p.24" },
    { id: 'f14', claim: "After a failover, traffic might be routed to a data center where the user's data is not available; a common strategy is to replicate data across data centers, and SDI1 cites Netflix's asynchronous multi-data-center replication.", cite: "SDI1 p.24" },
    { id: 'f15', claim: "Global DNS load balancing infers a client's location from its IP and returns the geographically closest clusters, also taking network congestion and cluster health into account.", cite: "UDS p.170" },
    { id: 'f16', claim: "Cloud regions are made of several data centers called Availability Zones, linked by high-speed networks, far enough apart to limit correlated failures but close enough for latency low enough to run synchronous replication; running instances behind a shared load balancer can protect a stateless service from a zone outage, while a stateful service also needs cross-zone replication.", cite: "UDS p.263" },
    { id: 'f17', claim: "To survive the loss of a whole region, the application stack is duplicated in several regions, traffic is spread with global DNS load balancing, and state is replicated asynchronously across regions because of the high latency between them.", cite: "UDS p.263" },
    { id: 'f18', claim: "The chance of an entire region being destroyed is extremely low; an application is more likely to need several regions for legal compliance, for example laws requiring European customers' data to be processed and stored in Europe.", cite: "UDS pp.263–264" },
    { id: 'f19', claim: "In Cassandra and Voldemort's leaderless multi-datacenter mode, each write goes to replicas in all datacenters, but the client usually waits only for a quorum in its local datacenter, and the writes to other datacenters often happen asynchronously.", cite: "DDIA p.200" },
    { id: 'f20', claim: "If the network between two datacenters is cut, a multi-leader database keeps working in each datacenter and queues writes to exchange later, while with a single leader, clients in the other datacenter can make no writes or linearizable reads, only stale reads from a follower.", cite: "DDIA p.348" },
    { id: 'f21', claim: "Multi-leader replication is often a good choice for replication across datacenters.", cite: "DDIA p.348" },
    { id: 'f22', claim: "In a cellular architecture, the whole application stack is partitioned into independent cells and a gateway routes each request to the right cell; Azure Storage calls each such storage cluster a stamp.", cite: "UDS p.268" },
    { id: 'f23', claim: "Partitioning cells by user is just one example; cells can also be partitioned by physical location or another dimension.", cite: "UDS p.268" },
  ],
}

export default lesson
