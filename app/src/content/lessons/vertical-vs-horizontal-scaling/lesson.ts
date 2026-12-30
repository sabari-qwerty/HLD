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
const db = node('db', 'database', 'Database', 11, 4, { sub: 'shared state' })

const lesson: Lesson = {
  num: 15,
  slug: 'vertical-vs-horizontal-scaling',
  title: 'Vertical vs horizontal scaling',
  summary: 'Buy a bigger machine or add more machines? See where scaling up stops and what scaling out costs.',
  level: 'Beginner',
  minutes: 10,
  prereqs: ['single-server-to-tiers'],
  learn: [
    'Define scaling up and scaling out',
    'Explain why scaling up is the easy first move',
    'Name the limits of a bigger machine',
    'Explain why stateless servers are easier to scale out',
    'Weigh the complexity scaling out adds',
  ],
  steps: [
    {
      id: 'full-server', short: 'The web tier is full', kind: 'problem', title: 'Your web server is running out of room',
      body: [
        'Your app already has a separate web tier and data tier. Traffic keeps growing, and the single web server is near its limit.',
        'There are two ways to add capacity. **Scale up** (vertical): give the server more CPU and RAM. **Scale out** (horizontal): add more servers to the pool.',
      ],
      facts: ['f1'],
      callouts: [], whatChanged: [],
      metrics: [{ id: 'cpu', label: 'Web server CPU', value: '90%', illustrative: true, facts: [] }],
      scene: {
        nodes: [users, node('web', 'server', 'Web server', 6, 4, { state: 'slow', sub: '1 machine' }), db],
        edges: [edge('in', 'users', 'web'), edge('q', 'web', 'db')],
        packets: [packet('in', 'request', { count: 3, durationMs: 1400 }), packet('q', 'request', { delayMs: 700 })],
        legend: ['request'],
        caption: 'Many requests reach one busy web server, which talks to the database. The CPU figure is illustrative.',
      },
    },
    {
      id: 'bigger-box', short: 'Buy a bigger box', kind: 'naive', title: 'Scale up: give the server more power',
      body: [
        'The first instinct is to buy a bigger machine. Nothing else in the design changes.',
        'When traffic is low, that is a great choice. Its main advantage is simplicity.',
        'Scaling up comes in many forms: more cores, more disks, more network cards, SSDs instead of spinning disks, or more memory.',
      ],
      facts: ['f2', 'f6'],
      callouts: [{ kind: 'good-to-know', body: 'Scaling up can go far. System Design Interview Vol. 1 notes that Stack Overflow in 2013 had over 10 million monthly unique visitors on one master database.', facts: ['f11'] }],
      whatChanged: ['Web server upgraded to a bigger machine'], metrics: [],
      scene: {
        nodes: [users, node('web', 'server', 'Bigger server', 6, 4, { state: 'new', badge: '+ CPU + RAM', sub: '1 machine' }), db],
        edges: [edge('in', 'users', 'web'), edge('q', 'web', 'db')],
        packets: [packet('in', 'request', { count: 3 }), packet('q', 'request', { delayMs: 500 })],
        legend: ['request'],
        caption: 'The same design with one upgraded web server.',
      },
    },
    {
      id: 'ceiling', short: 'Hit the ceiling', kind: 'break', title: 'A bigger box has a hard ceiling',
      body: [
        'You cannot add unlimited CPU and memory to one server. Once the hardware is maxed out, no amount of money gets you past that limit.',
        'Extra hardware only helps if the app can use it. Adding cores to a single-threaded app barely changes anything.',
      ],
      facts: ['f3', 'f7', 'f8', 'f22'],
      callouts: [], whatChanged: ['No bigger machine is available'], metrics: [],
      scene: {
        nodes: [users, node('web', 'server', 'Biggest server', 6, 4, { state: 'slow', badge: 'hardware maxed out' }), db],
        edges: [edge('in', 'users', 'web'), edge('q', 'web', 'db')],
        packets: [
          packet('in', 'request', { count: 4, durationMs: 1600 }),
          packet('in', 'error', { delayMs: 800, dropAt: 0.8 }),
        ],
        legend: ['request', 'error'],
        caption: 'Even the largest machine fills up, and some requests fail to get through.',
      },
    },
    {
      id: 'cost-and-failure', short: 'Cost and one failure', kind: 'break', title: 'Twice the hardware can cost more than twice as much',
      body: [
        'A machine with twice the CPUs, RAM and disk usually costs much more than twice as much. Because of bottlenecks, it may still handle less than twice the load.',
        'A bigger box is still one box. If it goes down, the whole app goes down with it: no failover, no redundancy.',
      ],
      facts: ['f4', 'f9', 'f10'],
      callouts: [{ kind: 'warning', body: 'Scaling up never removes the single point of failure.', facts: ['f4'] }],
      whatChanged: ['The one big server fails'], metrics: [],
      scene: {
        nodes: [users, node('web', 'server', 'Biggest server', 6, 4, { state: 'failed', badge: 'down' }), db],
        edges: [edge('in', 'users', 'web', { style: 'error', broken: true }), edge('q', 'web', 'db', { active: false })],
        packets: [packet('in', 'error', { dropAt: 0.7 })],
        legend: ['request', 'error'],
        caption: 'The single large server fails and every request is dropped.',
      },
    },
    {
      id: 'scale-out', short: 'Add more servers', kind: 'technique', title: 'Scale out: add more machines',
      body: [
        'Instead of one big server, run several ordinary ones. Each machine uses its own CPU, RAM and disk. They coordinate over a normal network, so no special hardware is needed.',
        'In theory, if one server has a certain capacity, two servers have twice that.',
        'That is why large-scale apps usually prefer scaling out.',
      ],
      facts: ['f5', 'f12', 'f18'],
      callouts: [{ kind: 'key-idea', body: 'Scaling out turns "how big can one machine get?" into "how many machines can we add?"', facts: ['f1', 'f18'] }],
      whatChanged: ['+ Server 2', '+ Server 3'], metrics: [],
      scene: {
        nodes: [
          users,
          node('w1', 'server', 'Server 1', 6, 1, { state: 'active' }),
          node('w2', 'server', 'Server 2', 6, 4, { state: 'new' }),
          node('w3', 'server', 'Server 3', 6, 7, { state: 'new' }),
          db,
        ],
        edges: [
          edge('i1', 'users', 'w1'), edge('i2', 'users', 'w2'), edge('i3', 'users', 'w3'),
          edge('q1', 'w1', 'db'), edge('q2', 'w2', 'db'), edge('q3', 'w3', 'db'),
        ],
        packets: [
          packet('i1', 'request'), packet('i2', 'request', { delayMs: 300 }), packet('i3', 'request', { delayMs: 600 }),
        ],
        legend: ['request'],
        caption: 'This illustrative setup spreads traffic across three web servers that share one database. The load balancing lesson shows how traffic gets split.',
      },
    },
    {
      id: 'stateless', short: 'Keep servers stateless', kind: 'technique', title: 'Stateless servers are easier to scale out',
      body: [
        'Adding stateless web servers is straightforward if the services they depend on, such as the database, can handle the added load.',
        'Scaling out a stateful data store is harder. When it replicates data, its nodes have to coordinate those copies.',
      ],
      facts: ['f15', 'f19'],
      callouts: [], whatChanged: ['State lives in the shared database'], metrics: [],
      scene: {
        nodes: [
          users,
          node('w1', 'server', 'Server 1', 6, 1, { sub: 'stateless' }),
          node('w2', 'server', 'Server 2', 6, 4, { sub: 'stateless' }),
          node('w3', 'server', 'Server 3', 6, 7, { sub: 'stateless' }),
          { ...db, state: 'active', badge: 'state lives here' },
        ],
        edges: [
          edge('i2', 'users', 'w2'),
          edge('q1', 'w1', 'db'), edge('q2', 'w2', 'db'), edge('q3', 'w3', 'db'),
        ],
        packets: [packet('i2', 'request'), packet('q2', 'request', { delayMs: 900 }), packet('q2', 'response', { reverse: true, delayMs: 1800 })],
        legend: ['request', 'response'],
        caption: 'Any stateless server can handle the request because the state is in the shared database.',
      },
    },
    {
      id: 'complexity', short: 'The price of many', kind: 'tradeoff', title: 'More machines, more moving parts',
      body: [
        'A system that fits on one machine is often simpler. Spreading work over many nodes adds complexity for the app. In some cases a simple single-threaded program beats a cluster with over 100 CPU cores.',
        'Distributing a stateful database is especially complex, so the common advice was to scale it up on one node until cost or availability forced a distributed setup.',
        'Real designs usually mix both. A few fairly powerful machines can be simpler and cheaper than many tiny ones.',
      ],
      facts: ['f13', 'f14', 'f15', 'f16', 'f20'],
      callouts: [{ kind: 'good-to-know', body: 'Some systems are **elastic**: they add machines automatically when load rises. Manual scaling is simpler and may have fewer operational surprises.', facts: ['f17'] }],
      whatChanged: ['Web tier scaled out', 'Database scaled up'], metrics: [],
      scene: {
        nodes: [
          users,
          node('w1', 'server', 'Server 1', 6, 2, { sub: 'scaled out' }),
          node('w2', 'server', 'Server 2', 6, 6, { sub: 'scaled out' }),
          { ...db, badge: 'one bigger node', sub: 'scaled up' },
        ],
        edges: [edge('i1', 'users', 'w1'), edge('i2', 'users', 'w2'), edge('q1', 'w1', 'db'), edge('q2', 'w2', 'db')],
        packets: [packet('i1', 'request'), packet('i2', 'request', { delayMs: 450 })],
        legend: ['request'],
        caption: 'A mixed design: stateless web servers scaled out, and a single database scaled up.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Scale up first, scale out when you must',
      body: [
        'Scaling up is simple and works well at low traffic. A single machine has a hardware ceiling, can be expensive to upgrade, and remains a single point of failure.',
        'Scaling out adds machines. A load balancer can route traffic to another web server when one fails. Adding stateless servers is easier than distributing a stateful system.',
      ],
      facts: ['f1', 'f2', 'f3', 'f4', 'f5', 'f9', 'f19', 'f20', 'f21'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [
          node('up', 'server', 'Scale up', 3, 4, { sub: 'one bigger machine' }),
          node('o1', 'server', 'Scale out', 8, 2, { sub: 'machine 1' }),
          node('o2', 'server', 'Scale out', 8, 6, { sub: 'machine 2' }),
        ],
        edges: [],
        packets: [],
        legend: ['request'],
        caption: 'Side by side: one bigger machine versus several ordinary machines.',
      },
    },
  ],
  wwh: {
    why: [
      'A single machine has a hard limit and no failover, so growth eventually needs more than one machine.',
      'High-end machines can get expensive enough that very heavy workloads often have to scale out.',
    ],
    when: [
      'Scale up while traffic is low: it is the simplest option.',
      'Scale out for large-scale apps, and first for stateless servers.',
    ],
    whenNot: [
      'Do not rush to distribute a stateful database; the common advice was to scale it up until cost or availability forced a change.',
      'Do not scale up a single-threaded app by adding cores; it cannot use them.',
    ],
    how: [
      'Scale up by adding CPU, memory, disks, SSDs or network cards to one machine.',
      'Scale out by adding servers that each use their own resources and keep shared state in dedicated services.',
    ],
    tradeoffs: [
      'Scaling up is simple. Hardware limits and potentially steep upgrade costs constrain a single machine, which remains a single point of failure.',
      'Scaling out can take capacity beyond one machine\'s limit. Shared dependencies and coordination can still limit throughput.',
    ],
    facts: ['f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f9', 'f12', 'f13', 'f15', 'f16', 'f19', 'f20'],
  },
  quiz: [
    {
      q: 'Your app is single-threaded. You quadruple only the number of CPU cores available to it. What should you expect?',
      options: ['About four times the throughput', 'Not much difference', 'Automatic failover'],
      answer: 1,
      explain: 'An app has to be able to use extra hardware. A single-threaded app cannot use the extra cores.',
      facts: ['f7'],
    },
    {
      q: 'Which problem does scaling up never solve?',
      options: ['Running out of RAM', 'Slow disk access', 'The single point of failure'],
      answer: 2,
      explain: 'A bigger server is still one server. If it goes down, the app goes down with it.',
      facts: ['f4'],
    },
    {
      q: 'Why is it easier to add stateless web servers than to scale out a database that replicates its data?',
      options: [
        'Stateless web servers can use an external state store. A replicated database has to coordinate its copies.',
        'Databases cannot run on more than one machine',
        'Web servers need special hardware',
      ],
      answer: 0,
      explain: 'Adding stateless web servers is straightforward if their dependencies can handle the extra load. Coordinating database replicas adds complexity.',
      facts: ['f15', 'f19'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Vertical scaling (\"scale up\") means adding more power, such as CPU and RAM, to a server; horizontal scaling (\"scale out\") means adding more servers to the pool of resources.", cite: "SDI1 p.9" },
    { id: 'f2', claim: "When traffic is low, vertical scaling is a great option, and its main advantage is simplicity.", cite: "SDI1 p.9" },
    { id: 'f3', claim: "Vertical scaling has a hard limit: you cannot add unlimited CPU and memory to a single server.", cite: "SDI1 p.9" },
    { id: 'f4', claim: "Vertical scaling gives no failover or redundancy: if the one server goes down, the website or app goes down with it.", cite: "SDI1 p.9" },
    { id: 'f5', claim: "Horizontal scaling is more desirable for large-scale applications because of the limits of vertical scaling.", cite: "SDI1 p.9" },
    { id: 'f6', claim: "Scaling up can mean more cores for more threads, more disks for disk throughput, more NICs for network throughput, SSDs for lower random-access latency, or more memory to reduce page faults.", cite: "UDS pp.158–159" },
    { id: 'f7', claim: "The application must be able to use the extra hardware: adding more cores to a single-threaded application will not make much difference.", cite: "UDS p.159" },
    { id: 'f8', claim: "Once the hardware is maxed out, the application hits a hard physical limit that no amount of money can overcome.", cite: "UDS p.159" },
    { id: 'f9', claim: "A machine with twice the CPUs, RAM and disk typically costs significantly more than twice as much, and because of bottlenecks it cannot necessarily handle twice the load.", cite: "DDIA p.164" },
    { id: 'f10', claim: "Powerful database servers are much more expensive, so the overall cost of vertical scaling is high.", cite: "SDI1 p.28" },
    { id: 'f11', claim: "The book cites Amazon RDS as an example of a database server with 24 TB of RAM. It also notes that in 2013 Stack Overflow had over 10 million monthly unique visitors and one master database.", cite: "SDI1 p.28" },
    { id: 'f12', claim: "In a shared-nothing (horizontal) architecture each node uses its own CPUs, RAM and disks, coordination happens in software over an ordinary network, and no special hardware is required.", cite: "DDIA p.164" },
    { id: 'f13', claim: "A system that can run on a single machine is often simpler, but high-end machines get very expensive, so very intensive workloads often cannot avoid scaling out.", cite: "DDIA p.37" },
    { id: 'f14', claim: "Good architectures usually mix approaches; for example, several fairly powerful machines can be simpler and cheaper than many small virtual machines.", cite: "DDIA p.37" },
    { id: 'f15', claim: "Distributing stateless services across machines is fairly straightforward, but taking a stateful data system from one node to a distributed setup can add a lot of complexity.", cite: "DDIA p.38" },
    { id: 'f16', claim: "Common wisdom until recently was to keep a database on a single node (scale up) until cost or high-availability needs force it to be distributed.", cite: "DDIA p.38" },
    { id: 'f17', claim: "Elastic systems add computing resources automatically when load increases; manually scaled systems are simpler and may have fewer operational surprises.", cite: "DDIA p.37" },
    { id: 'f18', claim: "The theory behind scaling out is that if one server has a certain capacity, two servers should in theory have twice that capacity.", cite: "UDS p.187" },
    { id: 'f19', claim: "Scaling out a stateless app is straightforward if its dependencies can scale too. A stateful data store that replicates state across nodes needs coordination, which adds complexity.", cite: "UDS p.187" },
    { id: 'f21', claim: "After a load balancer and a second web server are added, the web tier has failover: if server 1 goes offline, traffic is routed to server 2.", cite: "SDI1 p.10" },
    { id: 'f20', claim: "Shared-nothing systems usually add complexity for applications, and in some cases a simple single-threaded program can perform significantly better than a cluster with over 100 CPU cores.", cite: "DDIA p.165" },
    { id: 'f22', claim: "When a web server reaches its load limit, users may get slower responses or fail to connect.", cite: "SDI1 p.9" },
  ], // GENERATED
}

export default lesson
