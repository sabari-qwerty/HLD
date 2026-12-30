import type { DEdge, DiagramScene, DNode, Packet } from '@/content/schema/diagram'
import type { Callout, Lesson, Metric, Step } from '@/content/schema/lesson'

const node = (id: string, kind: DNode['kind'], label: string, x: number, y: number, extra: Partial<DNode> = {}): DNode =>
  ({ id, kind, label, x, y, state: 'idle', ...extra })
const edge = (id: string, from: string, to: string, extra: Partial<DEdge> = {}): DEdge =>
  ({ id, from, to, style: 'request', bidirectional: false, active: false, broken: false, ...extra })
const packet = (on: string, extra: Partial<Packet> = {}): Packet =>
  ({ edge: on, style: 'request', reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...extra })
const scene = (caption: string, nodes: DNode[], edges: DEdge[] = [], packets: Packet[] = [], legend: DiagramScene['legend'] = ['request', 'response']): DiagramScene =>
  ({ nodes, edges, packets, legend, caption })
const callout = (kind: Callout['kind'], title: string, body: string, facts: string[]): Callout =>
  ({ kind, title, body, facts })
const metric = (id: string, label: string, value: string, facts: string[] = [], emphasis = false): Metric =>
  ({ id, label, value, emphasis, illustrative: facts.length === 0, facts })
const step = (s: Pick<Step, 'id' | 'short' | 'kind' | 'title' | 'body' | 'scene' | 'facts'> & Partial<Step>): Step =>
  ({ callouts: [], whatChanged: [], metrics: [], ...s })

// The six-instance service and three partitions follow UDS's example (f5, f9). User names,
// instance numbers and the shuffle-shard assignments are illustrative.
const POS: [number, number][] = [[7, 1], [10, 1], [7, 4], [10, 4], [7, 7], [10, 7]]
const PART = ['A', 'B', 'C']
const inst = (n: number, extra: Partial<DNode> = {}) =>
  node(`i${n}`, 'server', `Instance ${n + 1}`, POS[n][0], POS[n][1], extra)
const insts = (extra: (n: number) => Partial<DNode> = () => ({})) => [0, 1, 2, 3, 4, 5].map((n) => inst(n, extra(n)))
const partitions = () => [0, 1, 2].map((p) => node(`p${p}`, 'region', `Partition ${PART[p]}`, 8.5, 1 + p * 3))
const toInst = (n: number, extra: Partial<DEdge> = {}) => edge(`l-i${n}`, 'lb', `i${n}`, extra)
const toInsts = (extra: (n: number) => Partial<DEdge> = () => ({})) => [0, 1, 2, 3, 4, 5].map((n) => toInst(n, extra(n)))
const lb = (extra: Partial<DNode> = {}) => node('lb', 'loadbalancer', 'Load balancer', 3, 4, extra)
const bad = (extra: Partial<DNode> = {}) => node('bad', 'user', 'User P', 0, 2, { tag: 'poison pill', ...extra })
const good = (extra: Partial<DNode> = {}) => node('good', 'user', 'Other users', 0, 6, extra)
const userEdges = (badLabel = 'malformed request') => [
  edge('b-l', 'bad', 'lb', { label: badLabel, active: true, style: 'error' }),
  edge('g-l', 'good', 'lb', { active: true }),
]

// Cells laid out left to right: an app server on top and its own database below.
const CELL_X = [5, 8, 11]
const cellNodes = (n: number, extra: { cell?: Partial<DNode>; app?: Partial<DNode>; db?: Partial<DNode> } = {}) => [
  node(`c${n}`, 'region', `Cell ${PART[n]}`, CELL_X[n], 4, extra.cell),
  node(`c${n}a`, 'server', 'App', CELL_X[n], 2, { parent: `c${n}`, ...extra.app }),
  node(`c${n}d`, 'database', 'DB', CELL_X[n], 6, { parent: `c${n}`, ...extra.db }),
]
const cellEdges = (n: number, extra: Partial<DEdge> = {}) => [
  edge(`gw-c${n}`, 'gw', `c${n}a`, extra),
  edge(`c${n}-db`, `c${n}a`, `c${n}d`, { bidirectional: true }),
]

const lesson: Lesson = {
  num: 82,
  slug: 'fault-isolation',
  title: 'Fault isolation: bulkheads, shuffle sharding, cells',
  summary: 'Stop one bad user or one slow dependency from taking down everyone: split the system into bulkheads, shuffle-shard stateless services, and build independent cells.',
  level: 'Intermediate',
  minutes: 12,
  prereqs: ['redundancy-failover', 'sharding'],
  learn: [
    'Why copies alone cannot stop a poison pill',
    'Bulkheads: shrink the blast radius by partitioning',
    'Shuffle sharding: random overlapping partitions',
    'Cells: independent copies of the whole stack',
    'Separate connection pools per dependency',
  ],
  steps: [
    step({
      id: 'one-bad-user',
      short: 'One bad request',
      kind: 'problem',
      title: 'One user’s request crashes a server',
      body: [
        'A stateless API runs on six identical instances behind a load balancer. One user, **User P**, sends a request in a shape nobody expected. A bug in the code makes the instance that handles it crash.',
        'A request like this is sometimes called a **poison pill**. A gentler cousin is the **noisy neighbour**: a user whose requests are so expensive that everyone else gets slower.',
      ],
      callouts: [
        callout('good-to-know', 'Neighbours in the cloud too', 'In public clouds, links, switches and even CPUs can be shared with other customers. If someone nearby uses a lot of resources, your network delays can vary widely.', ['f16']),
      ],
      metrics: [metric('instances', 'Service instances', '6', ['f5'])],
      facts: ['f1', 'f2', 'f3', 'f5'],
      scene: scene(
        'User P sends a malformed request through the load balancer, and the instance that handles it crashes. Names and the chosen instance are illustrative.',
        [bad(), good(), lb({ state: 'active' }), ...insts((n) => (n === 0 ? { state: 'failed', badge: 'crashed' } : {}))],
        [...userEdges(), ...toInsts((n) => ({ active: n === 0, style: n === 0 ? 'error' : 'request' }))],
        [packet('b-l', { style: 'error' }), packet('l-i0', { style: 'error', delayMs: 900 }), packet('g-l', { delayMs: 300 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'add-copies',
      short: 'Add more copies',
      kind: 'naive',
      title: 'First try: more servers, more regions',
      body: [
        'The usual answer to failure is redundancy. Spread the six instances over two regions (and add more if needed), so that when one instance dies, the others are still there.',
        'That is the right tool for infrastructure faults, where one machine failing does not mean the others will.',
      ],
      whatChanged: ['+ Instances spread over two regions (illustrative)'],
      facts: ['f1'],
      scene: scene(
        'The same six instances are redistributed across two illustrative regions. User P’s retry is sent to a different instance.',
        [
          bad(), good(), lb({ state: 'active' }),
          node('r1', 'region', 'Region 1', 7, 4), node('r2', 'region', 'Region 2', 10, 4),
          ...insts((n) => ({ parent: n % 2 === 0 ? 'r1' : 'r2', state: n === 0 ? 'failed' : n === 3 ? 'active' : 'idle' })),
        ],
        [...userEdges('retry'), ...toInsts((n) => ({ active: n === 3 }))],
        [packet('b-l', { style: 'error' }), packet('l-i3', { style: 'error', delayMs: 900 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'everyone-down',
      short: 'Every copy has the bug',
      kind: 'break',
      title: 'The bug is in the code, so every copy has it',
      body: [
        'User P keeps retrying, and each attempt can land on any instance. The bug is the same everywhere, so each instance it reaches crashes. Adding datacenters or regions does not help: a request that can land anywhere can hurt everywhere.',
        'These failures are highly **correlated**. The **blast radius** is the whole application, and the other users go down with User P.',
      ],
      metrics: [metric('radius', 'Blast radius', 'Whole app', ['f4'], true)],
      facts: ['f1', 'f4'],
      scene: scene(
        'Every instance in both regions has crashed, so the other users’ requests fail too.',
        [
          bad(), good({ badge: 'errors' }), lb({ state: 'slow' }),
          node('r1', 'region', 'Region 1', 7, 4), node('r2', 'region', 'Region 2', 10, 4),
          ...insts((n) => ({ parent: n % 2 === 0 ? 'r1' : 'r2', state: 'failed' })),
        ],
        [...userEdges('retry, retry…'), ...toInsts(() => ({ broken: true, style: 'error' }))],
        [packet('g-l'), packet('l-i2', { delayMs: 900, dropAt: 0.6 }), packet('l-i5', { delayMs: 1200, dropAt: 0.6 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'bulkheads',
      short: 'Bulkheads',
      kind: 'technique',
      title: 'Split users into partitions: bulkheads',
      body: [
        'Partition the stack **by user**. Pair the six instances into three partitions and pin each user to one of them. User P’s requests can now only ever reach Partition A.',
        'When Partition A crashes, B and C keep serving. Only the users assigned to Partition A are hit: in UDS’s example of three partitions that is about a third of users, assuming users are spread evenly. More partitions shrink that further.',
      ],
      callouts: [
        callout('key-idea', 'Named after a ship', 'A ship’s hull is split into compartments. If one floods, the water stays there instead of sinking the whole ship. Partitions used this way are called the **bulkhead pattern**.', ['f6']),
      ],
      whatChanged: ['+ 3 partitions of 2 instances', 'Each user pinned to one partition'],
      metrics: [metric('radius', 'Users P can affect (even spread)', 'about one third', ['f5'], true)],
      facts: ['f4', 'f5', 'f6'],
      scene: scene(
        'Instances are paired into Partitions A, B and C. User P is pinned to Partition A, which crashes while B and C keep serving. The user assignment is illustrative.',
        [bad(), good(), lb({ state: 'active' }), ...partitions(), ...insts((n) => ({ parent: `p${Math.floor(n / 2)}`, state: n < 2 ? 'failed' : 'active' }))],
        [...userEdges(), ...toInsts((n) => ({ active: n === 0 || n === 2 || n === 5, style: n < 2 ? 'error' : 'request', broken: n === 1 }))],
        [packet('b-l', { style: 'error' }), packet('l-i0', { style: 'error', delayMs: 900 }), packet('g-l', { delayMs: 300 }), packet('l-i2', { delayMs: 1200 }), packet('l-i5', { delayMs: 1500 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'unlucky-neighbours',
      short: 'Unlucky neighbours',
      kind: 'break',
      title: 'Everyone else on Partition A still goes down',
      body: [
        'User N did nothing wrong. They just happen to be assigned to Partition A as well. When User P takes that partition down, User N is down too.',
        'In this example there are only three partitions, so with users spread evenly, roughly a third of users share one with any given troublemaker. Can we make sharing a whole partition much rarer without buying more servers?',
      ],
      facts: ['f7'],
      scene: scene(
        'User N shares Partition A with User P, so User N’s requests also fail. User N is illustrative.',
        [
          bad(), node('nbr', 'user', 'User N', 0, 6, { tag: 'also on A', badge: 'errors' }), lb({ state: 'active' }),
          ...partitions(), ...insts((n) => ({ parent: `p${Math.floor(n / 2)}`, state: n < 2 ? 'failed' : 'idle' })),
        ],
        [
          edge('b-l', 'bad', 'lb', { active: true, style: 'error' }),
          edge('n-l', 'nbr', 'lb', { active: true }),
          ...toInsts((n) => ({ active: n < 2, broken: n < 2, style: n < 2 ? 'error' : 'request' })),
        ],
        [packet('n-l'), packet('l-i1', { delayMs: 900, dropAt: 0.7 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'shuffle-sharding',
      short: 'Shuffle sharding',
      kind: 'technique',
      title: 'Shuffle sharding: give each user a random pair',
      body: [
        'Instead of fixed pairs, give every user a **virtual partition**: a random but permanent pick of two instances. Six instances can be paired in **15** different ways (6! / (2! · 4!)), not just 3.',
        'In this illustrative assignment, User P gets instances 1 and 4, and User N gets 4 and 5. They overlap on instance 4 only. When User P crashes 1 and 4, User N’s first request may still reach instance 4 before the load balancer removes it. User N retries, and the load balancer sends the retry to instance 5.',
      ],
      callouts: [
        callout('warning', 'Overlap is partial, not zero', 'Virtual partitions can still share instances. Shuffle sharding pays off when it is combined with a load balancer that removes faulty instances and clients that retry failed requests.', ['f10']),
      ],
      whatChanged: ['− Fixed partitions', '+ Each user gets a random pair of instances'],
      metrics: [metric('combos', 'Possible partitions', '15', ['f9'], true)],
      facts: ['f8', 'f9', 'f10'],
      scene: scene(
        'User P’s pair is instances 1 and 4, which crash. User N’s pair is 4 and 5: User N’s first request reaches the crashed instance 4 and fails, then User N retries through the load balancer, which sends it to instance 5. The pairs are illustrative.',
        [
          bad(), node('nbr', 'user', 'User N', 0, 6), lb({ state: 'active' }),
          ...insts((n) => {
            if (n === 0) return { state: 'failed', badge: 'P' }
            if (n === 3) return { state: 'failed', badge: 'P + N' }
            if (n === 4) return { state: 'active', badge: 'N' }
            return {}
          }),
        ],
        [
          edge('b-l', 'bad', 'lb', { active: true, style: 'error' }),
          edge('n-l', 'nbr', 'lb', { active: true, label: 'request, then retry' }),
          ...toInsts((n) => ({ active: n === 3 || n === 4, broken: n === 0 || n === 3, style: n === 0 || n === 3 ? 'error' : 'request', label: n === 4 ? 'retry' : undefined })),
        ],
        [packet('n-l'), packet('l-i3', { style: 'error', delayMs: 900 }), packet('n-l', { delayMs: 1900 }), packet('l-i4', { delayMs: 2800 }), packet('l-i4', { style: 'response', reverse: true, delayMs: 3700 })],
        ['request', 'response', 'error'],
      ),
    }),
    step({
      id: 'cells',
      short: 'Cells',
      kind: 'technique',
      title: 'Cells: partition the whole stack',
      body: [
        'Shuffle sharding suits stateless services. To go further, partition the **entire stack** into **cells**: each cell has its own servers, load balancers and storage, and shares nothing with the other cells.',
        'A routing **gateway** sends each request to its user’s cell. A poison pill in Cell A cannot touch the databases in B or C.',
      ],
      callouts: [
        callout('good-to-know', 'Not only by user', 'Cells can also be split by physical location, by workload, or by any other dimension that suits the application. Azure Storage works this way: each storage cluster, or *stamp*, is a cell, and accounts are spread across them.', ['f12', 'f13']),
      ],
      whatChanged: ['+ Gateway that routes users to cells', '+ Each cell has its own app and database'],
      facts: ['f11', 'f12', 'f13'],
      scene: scene(
        'A gateway routes User P to Cell A and other users to Cells B and C. Each cell has its own app server and database. The three-cell layout is illustrative.',
        [
          node('bad', 'user', 'User P', 0, 1, { tag: 'poison pill' }), node('good', 'user', 'Other users', 0, 7),
          node('gw', 'gateway', 'Gateway', 2, 4, { state: 'active', sub: 'user → cell' }),
          ...cellNodes(0, { app: { state: 'failed' } }), ...cellNodes(1, { app: { state: 'active' } }), ...cellNodes(2, { app: { state: 'active' } }),
        ],
        [
          edge('b-g', 'bad', 'gw', { active: true, style: 'error' }), edge('g-g', 'good', 'gw', { active: true }),
          ...cellEdges(0, { style: 'error', active: true }), ...cellEdges(1, { active: true }), ...cellEdges(2, { active: true }),
        ],
        [packet('b-g', { style: 'error' }), packet('gw-c0', { style: 'error', delayMs: 900 }), packet('g-g', { delayMs: 300 }), packet('gw-c1', { delayMs: 1200 }), packet('gw-c2', { delayMs: 1500 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'slow-ads',
      short: 'One slow dependency',
      kind: 'case',
      title: 'Case: one slow ad service sank a website',
      body: [
        'Bulkheads also matter **inside** one process. Sam Newman describes an outage at a company he calls AdvertCorp. One of the oldest, least maintained ad services started answering very slowly.',
        'All outbound calls shared **one HTTP connection pool**. Calls to the slow service held workers for a long time. New requests waiting for a worker simply hung, because the pool’s wait timeout was off by default. Within five minutes the site went from its usual 40 or so concurrent connections to around 800, and it went down.',
      ],
      callouts: [
        callout('anti-pattern', 'A small feature took down everything', 'The slow service powered functionality used by less than 5% of customers, yet one shared pool let it exhaust every worker while all the other dependencies were healthy.', ['f18']),
      ],
      metrics: [metric('conns', 'Concurrent connections', '40 → ~800', ['f17'], true)],
      facts: ['f17', 'f18'],
      scene: scene(
        'The web app’s single shared connection pool is full of calls waiting on the slow ad service, so calls to the healthy services cannot get a worker. Service names other than the ad service are illustrative.',
        [
          node('web', 'server', 'Web app', 1, 4, { state: 'slow' }),
          node('pool', 'gateway', 'Shared HTTP pool', 4, 4, { state: 'failed', badge: 'no free workers' }),
          node('ads', 'service', 'Turnip ads', 9, 1, { state: 'slow', badge: 'very slow' }),
          node('cat', 'service', 'Catalog', 9, 4), node('pay', 'service', 'Checkout', 9, 7),
        ],
        [
          edge('w-p', 'web', 'pool', { active: true }),
          edge('p-ads', 'pool', 'ads', { active: true, label: 'all workers waiting' }),
          edge('p-cat', 'pool', 'cat', { broken: true }), edge('p-pay', 'pool', 'pay', { broken: true }),
        ],
        [packet('w-p', { count: 3 }), packet('p-ads', { delayMs: 900, durationMs: 2600 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'pool-per-dependency',
      short: 'A pool per dependency',
      kind: 'technique',
      title: 'Give each dependency its own pool',
      body: [
        'The fix Newman suggests is a separate connection pool **per downstream service**. If the ad pool runs dry, only ad calls wait. Catalog and Checkout calls still get workers from their own pools.',
        'He calls separate pools per downstream connection the minimum place to start. Separate pools isolate pool exhaustion. Splitting features into separate services is another bulkhead: service boundaries can reduce the chance that an outage in one area spreads to another.',
      ],
      callouts: [
        callout('key-idea', 'Prevent the squeeze', 'Timeouts and circuit breakers free resources once they are running short. Bulkheads can stop them running short in the first place, which is why Newman calls bulkheads in many ways the most important of these patterns.', ['f21']),
        callout('good-to-know', 'Cap one client’s share', 'Google’s SRE book suggests a related idea for shared backends: limit in-flight requests per client, for example letting no single client hold more than 25% of the threads.', ['f22']),
      ],
      whatChanged: ['− Shared pool', '+ One pool per downstream service'],
      facts: ['f19', 'f20', 'f21', 'f22'],
      scene: scene(
        'The web app has three separate pools. The ad pool is exhausted, while the Catalog and Checkout pools keep serving. Pool sizes and the extra services are illustrative.',
        [
          node('web', 'server', 'Web app', 1, 4, { state: 'active' }),
          node('pa', 'gateway', 'Ads pool', 5, 1, { state: 'failed', badge: 'full' }),
          node('pc', 'gateway', 'Catalog pool', 5, 4, { state: 'active' }),
          node('pp', 'gateway', 'Checkout pool', 5, 7, { state: 'active' }),
          node('ads', 'service', 'Turnip ads', 9, 1, { state: 'slow' }),
          node('cat', 'service', 'Catalog', 9, 4, { state: 'active' }), node('pay', 'service', 'Checkout', 9, 7, { state: 'active' }),
        ],
        [
          edge('w-pa', 'web', 'pa'), edge('w-pc', 'web', 'pc', { active: true }), edge('w-pp', 'web', 'pp', { active: true }),
          edge('pa-ads', 'pa', 'ads', { label: 'waiting' }), edge('pc-cat', 'pc', 'cat', { active: true, bidirectional: true }), edge('pp-pay', 'pp', 'pay', { active: true, bidirectional: true }),
        ],
        [packet('w-pc'), packet('pc-cat', { delayMs: 900 }), packet('pc-cat', { style: 'response', reverse: true, delayMs: 1800 }), packet('w-pp', { delayMs: 400 }), packet('pp-pay', { delayMs: 1300 })],
      ),
    }),
    step({
      id: 'cell-size',
      short: 'Costs and limits',
      kind: 'tradeoff',
      title: 'Isolation has limits you design for',
      body: [
        'Every option still hurts *someone*. Users on a broken partition are affected, and shuffle-sharded users can still overlap a little.',
        'Cells bring a useful twist. Give each cell a **maximum size**. When you need more capacity, add a new cell rather than growing an old one. Because a cell never gets bigger than that size, you can test and benchmark it at full size and avoid a surprise wall later.',
        'Some designs go further and pre-allocate configuration slots for the maximum number of users a cell supports. That caps users per cell, but a limit exists either way.',
      ],
      whatChanged: ['+ Cell C added when A and B are full'],
      facts: ['f7', 'f10', 'f14', 'f15'],
      scene: scene(
        'Cells A and B are at their maximum size, so a new Cell C is added instead of growing them. The cell count is illustrative.',
        [
          node('gw', 'gateway', 'Gateway', 2, 4, { state: 'active' }),
          ...cellNodes(0, { cell: { tag: 'at max size' } }), ...cellNodes(1, { cell: { tag: 'at max size' } }),
          ...cellNodes(2, { cell: { state: 'new', tag: 'new cell' }, app: { state: 'new' }, db: { state: 'new' } }),
        ],
        [...cellEdges(0), ...cellEdges(1), ...cellEdges(2, { active: true, label: 'new users' })],
        [packet('gw-c2'), packet('c2-db', { delayMs: 900 })],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Recap: contain the blast',
      body: [
        '**Redundancy** handles independent faults, but a poison pill or noisy neighbour can reach every copy.',
        '**Bulkheads** partition users so a bad one hurts only its own partition: about a third of users with three evenly loaded partitions.',
        '**Shuffle sharding** gives each user a random set of instances, so two users rarely share the whole set.',
        '**Cells** copy the whole stack, behind a gateway, at a fixed and tested size.',
        'Inside a process, give each dependency **its own connection pool**.',
      ],
      facts: ['f1', 'f5', 'f8', 'f11', 'f14', 'f19'],
      scene: scene(
        'Recap: the gateway routes each user to an independent cell. The layout is illustrative.',
        [node('gw', 'gateway', 'Gateway', 2, 4, { state: 'active' }), ...cellNodes(0, { app: { state: 'failed' } }), ...cellNodes(1, { app: { state: 'active' } }), ...cellNodes(2, { app: { state: 'active' } })],
        [...cellEdges(0, { style: 'error' }), ...cellEdges(1, { active: true }), ...cellEdges(2, { active: true })],
        [packet('gw-c1'), packet('gw-c2', { delayMs: 400 })],
        ['request', 'error'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Some failures are correlated: a bug triggered by one user’s requests can crash every copy, so redundancy alone cannot contain it (f1).',
      'Poison pills and noisy neighbours otherwise have the whole application as their blast radius (f2, f3, f4).',
      'One slow dependency sharing a resource with healthy ones can exhaust that resource for everyone, as in Newman’s AdvertCorp outage (f17, f18).',
    ],
    when: [
      'When one user, tenant or request type can harm the others, partition by user so the harm stays in one partition (f4).',
      'For stateless services, use shuffle sharding to make sharing a full partition much less likely (f8).',
      'When dependencies such as storage must be isolated too, use cells behind a gateway (f11).',
      'Inside a service, give each downstream dependency its own connection pool (f19).',
    ],
    whenNot: [
      'Partitioning targets correlated failures. For infrastructure faults, UDS turns to redundancy first (f1).',
    ],
    how: [
      'Partition users across groups of instances: with 6 instances in 3 partitions and users spread evenly, one bad user reaches about a third of users (f5).',
      'Shuffle-shard: assign each user a random but permanent subset of instances, and pair it with a load balancer that removes unhealthy instances and with client retries (f8, f10).',
      'Cells: copy the whole stack, route with a gateway, cap the cell size and add cells to scale (f11, f14).',
    ],
    tradeoffs: [
      'Users who share a partition with a bad user are still affected (f7).',
      'Virtual partitions partially overlap, so shuffle sharding relies on a load balancer that removes faulty instances and on client retries (f10).',
      'A fixed cell size caps users per cell, though some limit exists anyway (f15).',
    ],
    facts: ['f1', 'f2', 'f3', 'f4', 'f5', 'f7', 'f8', 'f10', 'f11', 'f14', 'f15', 'f17', 'f18', 'f19'],
  },
  quiz: [
    {
      q: 'Six instances of a stateless service are split into three partitions, and users are spread evenly, each pinned to one partition. About what share of users can one poison-pill user affect?',
      options: ['All of them', 'About two thirds', 'About one third', 'Exactly one user'],
      answer: 2,
      explain: 'The poison pill only reaches its own partition, so with three evenly loaded partitions it can impact about a third of users (UDS’s example gives 33%).',
      facts: ['f5'],
    },
    {
      q: 'Why does shuffle sharding isolate users better than three fixed partitions on the same six instances?',
      options: [
        'It adds more instances',
        'Users get random subsets, so there are 15 possible pairs and two users rarely share the whole subset',
        'It removes the need for a load balancer',
        'It makes the bug impossible to trigger',
      ],
      answer: 1,
      explain: 'Random but permanent pairs of instances give 15 virtual partitions instead of 3, which makes it much less likely that two users land on the same one. The pairs can still overlap partly.',
      facts: ['f8', 'f9', 'f10'],
    },
    {
      q: 'What is one benefit of giving each cell a maximum size?',
      options: [
        'Cells never fail',
        'You can test and benchmark a cell at that size, and scale by adding cells',
        'The gateway is no longer needed',
        'There is no limit on users per cell',
      ],
      answer: 1,
      explain: 'Because a cell never grows beyond its maximum size, you can test it at that size and avoid surprise limits. To grow, you add a new cell.',
      facts: ['f14'],
    },
  ],
  sources: [
    { id: 'f1', claim: "UDS addresses infrastructure faults with redundancy, but some failures cannot be tolerated with redundancy alone because they are highly correlated: if a bug makes servers crash on one user's malformed requests, and those requests can land anywhere, adding datacenters or regions does not help because every one of them can be affected.", cite: "UDS p.265" },
    { id: 'f2', claim: "Requests like these, which crash the servers that handle them, are sometimes called poison pills.", cite: "UDS p.265" },
    { id: 'f3', claim: "If one user's requests need far more resources than other users' requests, they can degrade performance for everyone else; this is called the noisy neighbor effect.", cite: "UDS p.265" },
    { id: 'f4', claim: "With poison pills and noisy neighbors the blast radius is the whole application; to shrink it, the application stack can be partitioned by user so that one user's requests can only ever affect the partition that user is assigned to.", cite: "UDS pp.265–266" },
    { id: 'f5', claim: "In UDS's example, 6 instances of a stateless service behind a load balancer are divided into 3 partitions, so a noisy or poisonous user can only impact 33 percent of users, and the blast radius shrinks further as the number of partitions grows.", cite: "UDS p.266" },
    { id: 'f6', claim: "Using partitions for fault isolation is also called the bulkhead pattern, after the compartments of a ship's hull: if one compartment is damaged and floods, the leak stays in that compartment instead of spreading to the rest of the ship.", cite: "UDS p.266" },
    { id: 'f7', claim: "The problem with partitioning is that the other users who happen to be assigned to a degraded partition are impacted as well.", cite: "UDS p.266" },
    { id: 'f8', claim: "Shuffle sharding is a variation of partitioning for stateless services: it builds virtual partitions out of random but permanent subsets of service instances, which makes it much less likely that two users are allocated to the same partition.", cite: "UDS pp.266–267" },
    { id: 'f9', claim: "In UDS's example, 6 instances can form 15 different virtual partitions of 2 instances each (6! / (2! · 4!) = 15), compared with only 3 physical partitions.", cite: "UDS p.267" },
    { id: 'f10', claim: "Virtual partitions partially overlap, but combining shuffle sharding with a load balancer that removes faulty instances and clients that retry failed requests gives much better fault isolation than physical partitions alone.", cite: "UDS p.267" },
    { id: 'f11', claim: "A cellular architecture partitions the entire application stack, including its dependencies such as load balancers, compute and storage services, into cells; each cell is completely independent of the others, and a gateway service routes each request to the right cell.", cite: "UDS p.268" },
    { id: 'f12', claim: "Partitioning cells by user is just one example; cells could also be partitioned by physical location, workload, or any other dimension that makes sense for the application.", cite: "UDS p.268" },
    { id: 'f13', claim: "Azure Storage is an example of a cellular architecture: each storage cluster (stamp) is a cell, and accounts are partitioned across the storage clusters.", cite: "UDS p.268" },
    { id: 'f14', claim: "If each cell has a maximum capacity, the system scales out by adding a new cell instead of growing existing ones, and because a cell has a maximum size it can be thoroughly tested and benchmarked at that size, avoiding unexpected limits later.", cite: "UDS p.269" },
    { id: 'f15', claim: "Pre-allocating empty configuration slots for the maximum number of supported users is typically used in cellular architectures, where a single cell has a well-defined maximum size and the system is scaled out by creating new cells; this limits the number of users, but a limit exists either way.", cite: "UDS p.289" },
    { id: 'f16', claim: "In public clouds and multitenant datacenters, network links, switches, network interfaces and even CPUs can be shared between customers, so network delays can be highly variable if a noisy neighbor nearby is using a lot of resources.", cite: "DDIA p.297" },
    { id: 'f17', claim: "In Newman's AdvertCorp outage, one of the oldest and least maintained downstream ad services started responding very slowly; workers took a long time to time out, new requests waiting for a worker hung because the pool's wait timeout was disabled by default, and the application went from its normal 40 or so concurrent connections to a peak of around 800 within five minutes, which brought the system down.", cite: "BM pp.491–492" },
    { id: 'f18', claim: "AdvertCorp shared a single HTTP connection pool for all outbound requests, so one slow downstream service could use up every available worker by itself, even while everything else was healthy; that service's functionality was used by less than 5% of customers.", cite: "BM p.493" },
    { id: 'f19', claim: "Newman says AdvertCorp should have used a separate connection pool for each downstream connection, so that exhausting one pool would not affect the others, and suggests separate pools per downstream connection as a minimum starting point for bulkheads.", cite: "BM p.497" },
    { id: 'f20', claim: "Splitting functionality into separate microservices is also a way to build bulkheads: service boundaries become natural bulkheads, which reduces the chance that an outage in one area affects another.", cite: "BM pp.43, 497" },
    { id: 'f21', claim: "Newman considers bulkheads in many ways the most important of these resiliency patterns: timeouts and circuit breakers free up resources once they are becoming constrained, while bulkheads can stop them from becoming constrained in the first place.", cite: "BM p.497" },
    { id: 'f22', claim: "When a shared resource can be exhausted by one keyspace or client, SRE suggests limiting in-flight requests per keyspace, for example allowing any one client to occupy at most 25% of a backend's threads, to keep things fair when a single client misbehaves.", cite: "SRE ch \"Addressing Cascading Failures\" § Bimodal latency" },
  ],
}

export default lesson
