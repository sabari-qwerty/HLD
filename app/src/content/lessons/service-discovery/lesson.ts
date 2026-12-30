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

const lb = node('lb', 'loadbalancer', 'Load balancer', 2, 4, { state: 'active' })
const registry = node('reg', 'service', 'Registry', 6, 1, { sub: 'etcd / ZooKeeper' })
const a = node('a', 'server', 'Server A', 10, 3, { sub: 'example IP .11' })
const b = node('b', 'server', 'Server B', 10, 6, { sub: 'example IP .12' })
const c = node('c', 'server', 'Server C', 10, 8, { sub: 'example IP .13', state: 'new' })

const lesson: Lesson = {
  num: 17,
  slug: 'service-discovery',
  title: 'Service discovery',
  summary: 'Servers come and go. Service discovery helps load balancers and clients find their current addresses.',
  level: 'Beginner',
  minutes: 10,
  prereqs: ['load-balancing'],
  learn: [
    'Explain the service discovery problem',
    'See why a static IP list breaks',
    'Register servers with a TTL',
    'Push changes to routers',
    'Know when DNS is good enough',
  ],
  steps: [
    {
      id: 'where-is-it', short: 'Which IP is it?', kind: 'problem', title: 'The balancer needs to know where the servers are',
      body: [
        'A load balancer can only route to servers it knows about. To reach a service, something has to answer: **which IP address do I connect to?**',
        'That question is **service discovery**. Any software reached over a network has it, especially when it runs on several machines.',
      ],
      facts: ['f1', 'f3', 'f4'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [{ ...lb, badge: 'where are they?' }, a, b],
        edges: [edge('ta', 'lb', 'a', { active: false, label: '?' }), edge('tb', 'lb', 'b', { active: false, label: '?' })],
        packets: [],
        legend: ['request'],
        caption: 'The load balancer does not yet know the addresses of servers A and B. The IP labels are examples.',
      },
    },
    {
      id: 'static-file', short: 'Hard-code the list', kind: 'naive', title: 'Write the IPs in a config file',
      body: [
        'The first idea: keep a config file with every server\'s IP. The balancer routes to whatever the file lists.',
        'That is fine while the servers never change.',
      ],
      facts: ['f5'],
      callouts: [], whatChanged: ['+ Static file: A, B'], metrics: [],
      scene: {
        nodes: [
          { ...lb, badge: 'servers.conf: A, B' },
          a, b,
        ],
        edges: [edge('ta', 'lb', 'a'), edge('tb', 'lb', 'b')],
        packets: [packet('ta', 'request'), packet('tb', 'request', { delayMs: 450 })],
        legend: ['request'],
        caption: 'The load balancer reads the fixed list and routes requests to the servers it lists.',
      },
    },
    {
      id: 'stale-file', short: 'The list goes stale', kind: 'break', title: 'Servers come and go, the file does not',
      body: [
        'In the cloud, virtual machines keep coming and going. You often do not know their IPs ahead of time.',
        'Server B is replaced and server C starts. The file still says A and B. Requests go to a dead address while C sits idle. Keeping the file up to date by hand is painful.',
      ],
      facts: ['f2', 'f5'],
      callouts: [], whatChanged: ['Server B gone', '+ Server C (not in the file)'], metrics: [],
      scene: {
        nodes: [
          { ...lb, badge: 'servers.conf: A, B' },
          a,
          { ...b, state: 'failed', badge: 'gone' },
          { ...c, badge: 'unknown to LB' },
        ],
        edges: [
          edge('ta', 'lb', 'a'),
          edge('tb', 'lb', 'b', { style: 'error', broken: true }),
          edge('tc', 'lb', 'c', { active: false }),
        ],
        packets: [packet('ta', 'request'), packet('tb', 'error', { dropAt: 0.8, delayMs: 450 })],
        legend: ['request', 'error'],
        caption: 'Requests to the removed server B are lost, while the new server C never gets traffic.',
      },
    },
    {
      id: 'register', short: 'Servers register', kind: 'technique', title: 'Each server signs itself in',
      body: [
        'Run a fault-tolerant **registry**, such as etcd, ZooKeeper or Consul.',
        'When a server starts, it registers its address with the registry. Other parts of the system look it up there instead of in a file.',
      ],
      facts: ['f6', 'f8', 'f9'],
      callouts: [], whatChanged: ['+ Registry', 'Servers register on start-up'], metrics: [],
      scene: {
        nodes: [lb, { ...registry, state: 'new' }, a, { ...c, badge: 'register me' }],
        edges: [
          edge('ra', 'a', 'reg', { label: 'register' }),
          edge('rc', 'c', 'reg', { label: 'register' }),
        ],
        packets: [packet('ra', 'request'), packet('rc', 'request', { delayMs: 450 })],
        legend: ['request'],
        caption: 'Servers A and C send their addresses to the registry when they start.',
      },
    },
    {
      id: 'ttl', short: 'Renew or drop out', kind: 'technique', title: 'A registration expires unless it is renewed',
      body: [
        'Each registration has a **TTL** (time to live). A healthy server keeps renewing it.',
        'If a server unregisters, it leaves the pool. If it stops renewing, its entry stays until the TTL expires.',
      ],
      facts: ['f7'],
      callouts: [{ kind: 'key-idea', body: 'Renewing keeps the registration active. If renewals stop, the entry expires when its TTL runs out.', facts: ['f7'] }],
      whatChanged: ['Server B\'s TTL expired', 'B removed from the pool'],
      metrics: [{ id: 'ttl', label: 'Registration TTL', value: '10 s', illustrative: true, facts: [] }],
      scene: {
        nodes: [
          lb, { ...registry, badge: 'A, C' },
          { ...a, badge: 'renew' },
          { ...b, state: 'failed', badge: 'TTL expired' },
          { ...c, state: 'idle', badge: 'renew' },
        ],
        edges: [
          edge('ra', 'a', 'reg', { label: 'renew' }),
          edge('rb', 'b', 'reg', { style: 'error', broken: true }),
          edge('rc', 'c', 'reg', { label: 'renew' }),
        ],
        packets: [packet('ra', 'request', { count: 2, durationMs: 1200 }), packet('rc', 'request', { count: 2, durationMs: 1200, delayMs: 300 })],
        legend: ['request', 'error'],
        caption: 'A and C keep renewing. B stopped, so its entry expired and it left the pool. The TTL value is illustrative.',
      },
    },
    {
      id: 'notify', short: 'Push the changes', kind: 'technique', title: 'The registry tells the routers what changed',
      body: [
        'The load balancer **subscribes** to the registry. When a node is added or removed, the registry notifies it, and the balancer updates its pool.',
        'A router that misses an update can keep sending requests to a removed server. In a partitioned database, routers also need to agree on which node owns each partition.',
        'This is also how the cloud does **autoscaling**: servers are added to and removed from the pool as load changes.',
      ],
      facts: ['f10', 'f11', 'f12'],
      callouts: [], whatChanged: ['LB subscribes to the registry'], metrics: [],
      scene: {
        nodes: [{ ...lb, badge: 'pool: A, C' }, registry, a, c],
        edges: [
          edge('sub', 'reg', 'lb', { style: 'async', label: 'pool changed' }),
          edge('ta', 'lb', 'a'),
          edge('tc', 'lb', 'c'),
        ],
        packets: [
          packet('sub', 'async'),
          packet('ta', 'request', { delayMs: 900 }), packet('tc', 'request', { delayMs: 1200 }),
        ],
        legend: ['request', 'async'],
        caption: 'The registry notifies the load balancer of the change. The balancer updates its pool and routes to A and C.',
      },
    },
    {
      id: 'chat-case', short: 'Case: chat servers', kind: 'case', title: 'Picking a chat server at login',
      body: [
        'In *System Design Interview*\'s chat design, ZooKeeper holds every available chat server.',
        'When a user logs in and is authenticated, service discovery picks the best chat server, using criteria like location and capacity, and returns it. The client then opens a WebSocket to that server.',
        'If that chat server goes offline, service discovery hands clients a new one.',
      ],
      facts: ['f18', 'f19', 'f20'],
      callouts: [], whatChanged: ['+ Chat servers registered in ZooKeeper'], metrics: [],
      scene: {
        nodes: [
          node('user', 'client', 'User A', 1, 4),
          node('chat-lb', 'loadbalancer', 'Load balancer', 3, 6),
          node('api', 'server', 'API servers', 6, 6, { sub: 'login' }),
          node('zk', 'service', 'Service discovery', 5, 1, { sub: 'ZooKeeper', badge: 'pick server 2' }),
          node('c1', 'server', 'Chat server 1', 10, 2),
          node('c2', 'server', 'Chat server 2', 10, 6, { state: 'active' }),
        ],
        edges: [
          edge('login', 'user', 'chat-lb', { label: 'log in' }),
          edge('login-api', 'chat-lb', 'api', { label: 'forward login' }),
          edge('pick', 'api', 'zk', { label: 'best server?' }),
          edge('ws', 'user', 'c2', { label: 'WebSocket', style: 'handshake' }),
        ],
        packets: [
          packet('login', 'request', { durationMs: 600 }),
          packet('login-api', 'request', { durationMs: 600, delayMs: 600 }),
          packet('pick', 'request', { durationMs: 600, delayMs: 1200 }),
          packet('pick', 'response', { reverse: true, durationMs: 600, delayMs: 1800 }),
          packet('login-api', 'response', { reverse: true, durationMs: 600, delayMs: 2400 }),
          packet('login', 'response', { reverse: true, durationMs: 600, delayMs: 3000 }),
          packet('ws', 'handshake', { delayMs: 3600 }),
        ],
        legend: ['request', 'response', 'handshake'],
        caption: 'User A logs in, service discovery picks chat server 2, and the client opens a WebSocket to it.',
      },
    },
    {
      id: 'tradeoffs', short: 'Registry or DNS?', kind: 'tradeoff', title: 'A registry is one more dependency',
      body: [
        'ZooKeeper usually runs on a fixed cluster of 3 or 5 nodes. It suits slow-changing coordination data, such as which node leads a partition. Frequently changing application state belongs in a store designed for it.',
        'If addresses change slowly, **DNS** is often enough. Its answers can be a little stale, and being reliably available matters more than being perfectly fresh.',
        'The DNS TTL is the dial: long means clients see changes late; short means more load on name servers.',
      ],
      facts: ['f13', 'f14', 'f15', 'f16', 'f17'],
      callouts: [{ kind: 'good-to-know', body: 'Some databases skip the registry: nodes **gossip** cluster changes to each other. That moves the complexity into the nodes.', facts: ['f13'] }],
      whatChanged: [], metrics: [],
      scene: {
        nodes: [
          node('client', 'client', 'Client', 1, 4),
          node('dns', 'dns', 'DNS', 6, 1, { sub: 'cached, maybe stale' }),
          node('zk', 'service', 'ZooKeeper', 6, 7, { sub: 'usually 3 or 5 nodes' }),
          node('svc', 'server', 'Service', 11, 4),
        ],
        edges: [
          edge('viaDns', 'client', 'dns', { label: 'slow-changing' }),
          edge('viaZk', 'client', 'zk', { label: 'dynamic pool', style: 'async' }),
          edge('call', 'client', 'svc'),
        ],
        packets: [packet('viaDns', 'request'), packet('call', 'request', { delayMs: 900 })],
        legend: ['request', 'async'],
        caption: 'Two ways to find a service: DNS for slow-changing addresses, or a registry when servers come and go often.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Keep a live list, not a fixed one',
      body: [
        'Servers come and go, so a hand-edited list goes stale. Servers renew their registrations to stay in the pool. If renewals stop, the registration expires when its TTL runs out.',
        'Routers subscribe to the registry so they stay up to date. When addresses change slowly, DNS can do the job.',
      ],
      facts: ['f2', 'f5', 'f7', 'f11', 'f14'],
      callouts: [{ kind: 'good-to-know', body: 'In microservices, service discovery often lives in the API layer or the service mesh. You will meet both in the gateway and mesh lesson.', facts: ['f21'] }], whatChanged: [], metrics: [],
      scene: {
        nodes: [lb, registry, a, { ...c, state: 'idle' }],
        edges: [
          edge('ra', 'a', 'reg', { label: 'renew' }),
          edge('rc', 'c', 'reg', { label: 'renew' }),
          edge('sub', 'reg', 'lb', { style: 'async', label: 'updates' }),
          edge('ta', 'lb', 'a'),
          edge('tc', 'lb', 'c'),
        ],
        packets: [
          packet('ra', 'request'), packet('rc', 'request', { delayMs: 300 }),
          packet('sub', 'async', { delayMs: 900 }),
          packet('ta', 'request', { delayMs: 1800 }), packet('tc', 'request', { delayMs: 2100 }),
        ],
        legend: ['request', 'async'],
        caption: 'Servers renew with the registry, the registry updates the load balancer, and the load balancer routes to live servers.',
      },
    },
  ],
  wwh: {
    why: [
      'In the cloud, machines keep coming and going, so you often do not know service IPs ahead of time.',
      'A static list of IPs is painful to keep up to date and sends traffic to servers that are gone.',
    ],
    when: [
      'Use a registry when servers change often, for example with autoscaling.',
      'Use DNS when addresses change slowly and slightly stale answers are acceptable.',
    ],
    whenNot: ['Use ZooKeeper for slow-changing coordination data. Keep fast-changing application state in a store designed for it.'],
    how: [
      'Servers register their address with a TTL when they start and keep renewing it.',
      'Entries that are not renewed expire and leave the pool.',
      'Load balancers and routing tiers subscribe and get notified when the pool changes.',
    ],
    tradeoffs: [
      'A registry is an external coordination service the system now depends on.',
      'DNS is traditional and reliably available, but its answers can be stale, and its TTL trades freshness against name-server load.',
      'Gossip between nodes avoids a registry but puts more complexity in each node.',
    ],
    facts: ['f2', 'f5', 'f6', 'f7', 'f10', 'f11', 'f13', 'f14', 'f15', 'f16', 'f17'],
  },
  quiz: [
    {
      q: 'A registered server crashes and stops renewing its registration. What happens?',
      options: [
        'It stays in the pool until someone edits the config',
        'Its TTL expires and it is removed from the pool',
        'The load balancer restarts it',
      ],
      answer: 1,
      explain: 'Registrations carry a TTL. If the server does not renew, the TTL expires and it is removed.',
      facts: ['f7'],
    },
    {
      q: 'What is the main problem with a static file of server IPs?',
      options: ['It is too slow to read', 'It needs consensus', 'It is painful to keep up to date as servers change'],
      answer: 2,
      explain: 'Servers come and go, so a hand-maintained list quickly goes stale.',
      facts: ['f2', 'f5'],
    },
    {
      q: 'When is DNS often enough for service discovery?',
      options: [
        'When addresses change slowly and slightly stale answers are fine',
        'When servers change thousands of times per second',
        'When every router must see a change instantly',
      ],
      answer: 0,
      explain: 'DNS caches answers, so they can be a little stale. That is fine when addresses do not change quickly.',
      facts: ['f14', 'f15'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Service discovery is the problem of finding which IP address you need to connect to in order to reach a particular service.", cite: "DDIA p.384" },
    { id: 'f2', claim: "In cloud data centers, virtual machines continually come and go, so you often don't know your services' IP addresses ahead of time.", cite: "DDIA p.384" },
    { id: 'f3', claim: "Any piece of software reachable over a network has the service discovery problem, especially if it runs redundantly on multiple machines.", cite: "DDIA p.227" },
    { id: 'f4', claim: "Service discovery is the mechanism a load balancer uses to find the pool of servers it can route requests to.", cite: "UDS p.190" },
    { id: 'f5', claim: "A naive implementation is a static configuration file listing every server's IP address, which is painful to manage and keep up to date.", cite: "UDS p.190" },
    { id: 'f6', claim: "A more flexible solution is a fault-tolerant coordination service such as etcd or ZooKeeper that manages the list of servers.", cite: "UDS p.190" },
    { id: 'f7', claim: "When a new server comes online, it registers itself with the coordination service with a TTL; when it unregisters, or its TTL expires because it did not renew, it is removed from the pool.", cite: "UDS p.190" },
    { id: 'f8', claim: "Services can be configured to register their network endpoint in a service registry when they start up, where other services can then find them.", cite: "DDIA p.384" },
    { id: 'f9', claim: "ZooKeeper, etcd and Consul are often used for service discovery.", cite: "DDIA p.384" },
    { id: 'f10', claim: "Adding and removing servers dynamically from the load balancer's pool is key to how cloud providers implement autoscaling.", cite: "UDS p.190" },
    { id: 'f11', claim: "Other components, such as a routing tier, can subscribe to ZooKeeper; when a node is added or removed, ZooKeeper notifies them so they keep their routing information up to date.", cite: "DDIA p.228" },
    { id: 'f12', claim: "In partition-aware routing, the component making routing decisions has to learn about changes to partition ownership. If participants disagree about which node owns a partition, requests can go to the wrong node.", cite: "DDIA p.228" },
    { id: 'f13', claim: "Cassandra and Riak avoid an external coordination service by having nodes spread cluster changes with a gossip protocol, which puts more complexity in the database nodes.", cite: "DDIA p.229" },
    { id: 'f14', claim: "When addresses do not change quickly, it is often sufficient to use DNS to find the machines to connect to.", cite: "DDIA p.229" },
    { id: 'f15', claim: "DNS is the traditional way to look up a service's IP address; it uses multiple layers of caching, its reads can be a little stale, and being reliably available matters more than being perfectly fresh.", cite: "DDIA p.384" },
    { id: 'f16', claim: "Every DNS record has a TTL; a long TTL means clients see changes late, while a short TTL adds load on name servers and makes clients resolve more often.", cite: "UDS p.51" },
    { id: 'f17', claim: "ZooKeeper runs on a fixed number of nodes (usually 3 or 5) and is meant for slow-changing data, not for application state that changes thousands of times per second.", cite: "DDIA p.384" },
    { id: 'f18', claim: "In the chat system design, service discovery recommends the best chat server for a client based on criteria such as location and server capacity; ZooKeeper registers all available chat servers.", cite: "SDI1 p.190" },
    { id: 'f19', claim: "In the chat login flow, a load balancer forwards the login request to the API servers. After authentication, service discovery picks chat server 2 in the example. Its connection information is returned to the client, which connects over WebSocket.", cite: "SDI1 p.190" },
    { id: 'f20', claim: "If a chat server goes offline, service discovery (ZooKeeper) gives clients a new chat server to connect to.", cite: "SDI1 p.198" },
    { id: 'f21', claim: "In microservices, an API layer is often used to host service discovery, and architects often include service discovery in the service mesh.", cite: "FoSA p.214" },
  ], // GENERATED
}

export default lesson
