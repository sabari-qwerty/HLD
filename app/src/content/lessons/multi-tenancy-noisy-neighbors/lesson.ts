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

// The accounting SaaS follows AWS's tenant example (f1). Tenant names, counts and tiers are illustrative.
const tenant = (id: string, label: string, y: number, extra: Partial<DNode> = {}) =>
  node(id, 'client', label, 1, y, { state: 'active', ...extra })
const tenants = (extra: (id: string) => Partial<DNode> = () => ({})) => [
  tenant('ta', 'Tenant A', 1, extra('ta')),
  tenant('tb', 'Tenant B', 4, extra('tb')),
  tenant('tc', 'Tenant C', 7, extra('tc')),
]
const sharedApp = (extra: Partial<DNode> = {}) => node('app', 'server', 'Shared app', 6, 4, { state: 'active', sub: 'shared by all tenants', ...extra })
const sharedDb = (extra: Partial<DNode> = {}) => node('db', 'database', 'Shared DB', 11, 4, { sub: 'rows keyed by tenant_id', ...extra })
const toApp = (extra: (id: string) => Partial<DEdge> = () => ({})) =>
  ['ta', 'tb', 'tc'].map((id) => edge(`${id}-app`, id, 'app', { active: true, ...extra(id) }))

const lesson: Lesson = {
  num: 77,
  slug: 'multi-tenancy-noisy-neighbors',
  title: 'Multi-tenancy & noisy neighbors (silo / pool / bridge)',
  summary: 'Serve many customers from shared infrastructure without letting one of them slow, crash or see the others, and choose how much to share: silo, pool or bridge.',
  level: 'Advanced',
  minutes: 13,
  prereqs: ['service-based-microservices', 'sharding'],
  learn: [
    'What a tenant is and why sharing saves money',
    'Noisy neighbors and poison pills in a shared pool',
    'Quotas, bulkheads, shuffle sharding and cells',
    'Silo, pool and bridge isolation models',
    'Keeping tenant data apart',
  ],
  steps: [
    step({
      id: 'tenants',
      short: 'Many customers',
      kind: 'problem',
      title: 'One product, many customer companies',
      body: [
        'You sell an accounting service to other companies, following AWS’s tenant example. Each company that signs up is a **tenant**, with its own users and data.',
        'Every app instance carries some memory and processing overhead, which adds up across many small customers. Serving them all from one shared deployment spreads that overhead out. That is **multi-tenancy**. The shared app can still run as many replicas, scaling with the tenants’ actual load.',
      ],
      metrics: [metric('tenants', 'Tenants', '3')],
      facts: ['f1', 'f2', 'f3', 'f11', 'f15'],
      scene: scene(
        'Three customer companies use the same accounting product. The tenant count is illustrative.',
        [...tenants(), sharedApp({ state: 'idle', sub: 'accounting SaaS' })],
        toApp(),
        [packet('ta-app'), packet('tb-app', { delayMs: 300 }), packet('tc-app', { delayMs: 600 })],
        ['request'],
      ),
    }),
    step({
      id: 'share-all',
      short: 'Share everything',
      kind: 'naive',
      title: 'First try: everyone shares one app and one database',
      body: [
        'Run one app and one database for everyone. Every tenant-owned row carries a `tenant_id`, and every query on those rows must filter by the requesting tenant’s ID.',
        'It is cost efficient and simpler to run: one deploy and one view of every tenant. Capacity can scale with the actual load of all tenants.',
      ],
      whatChanged: ['+ tenant_id on tenant-owned rows'],
      facts: ['f15', 'f17', 'f22'],
      scene: scene(
        'All three tenants send requests to one shared app, which stores everyone’s rows in one database.',
        [...tenants(), sharedApp(), sharedDb({ state: 'active' })],
        [...toApp(), edge('app-db', 'app', 'db', { active: true, label: 'WHERE tenant_id = ?' })],
        [packet('ta-app'), packet('tb-app', { delayMs: 300 }), packet('tc-app', { delayMs: 600 }), packet('app-db', { delayMs: 1200 })],
        ['request'],
      ),
    }),
    step({
      id: 'noisy',
      short: 'A noisy neighbor',
      kind: 'break',
      title: 'Tenant C runs year-end close, and everyone slows down',
      body: [
        'Tenant C kicks off a huge job. Its requests need far more resources than anyone else’s, and they can degrade performance for every other user. That is the **noisy neighbor** effect.',
        'Worse, a tenant that sends malformed requests that crash servers (a **poison pill**) can hit every server, because its requests can land anywhere. In a fully shared pool, the blast radius is the whole application.',
      ],
      callouts: [
        callout('good-to-know', 'Also at the hardware level', 'Clouds share network links and even CPUs between customers. With no control over others’ usage, delays can vary a lot when a neighbor is busy.', ['f4']),
      ],
      metrics: [metric('hit', 'Tenants affected', '3 of 3', [], true)],
      facts: ['f4', 'f6', 'f7', 'f16', 'f23'],
      scene: scene(
        'Tenant C floods the shared app, and requests from tenants A and B slow down too.',
        [
          ...tenants((id) => (id === 'tc' ? { state: 'failed', badge: 'huge job' } : { state: 'slow', badge: 'slow' })),
          sharedApp({ state: 'slow', badge: 'CPU saturated' }),
          sharedDb({ state: 'slow' }),
        ],
        [...toApp((id) => (id === 'tc' ? { style: 'error' } : {})), edge('app-db', 'app', 'db', { active: true })],
        [packet('tc-app', { style: 'error', count: 4, durationMs: 700 }), packet('ta-app', { durationMs: 2000 }), packet('tb-app', { durationMs: 2000, delayMs: 400 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'quotas',
      short: 'Per-tenant quotas',
      kind: 'technique',
      title: 'First defence: a quota per tenant',
      body: [
        'Give each tenant a **quota** and rate-limit requests above it. In UDS’s simplified example, with a quota of 10 requests per second, a key sending a steady 12 per second has about 2 per second rejected. The limiter caps how many requests it admits, not how many the client sends.',
        'For HTTP APIs, the most common response is **429 Too Many Requests**, optionally with a `Retry-After` header. The same quotas can also enforce pricing tiers: tenants who want more resources pay more.',
      ],
      whatChanged: ['+ Quota per tenant (API key)', '+ 429 for excess requests'],
      metrics: [
        metric('quota', 'Quota (UDS example)', '10 req/s', ['f24']),
        metric('sent', 'Sent, steady (UDS example)', '12 req/s', ['f24']),
        metric('rej', 'Rejected', '≈2 req/s', ['f24'], true),
      ],
      facts: ['f24', 'f25', 'f26'],
      scene: scene(
        'A rate limiter admits up to 10 of tenant C’s requests per second and returns 429 for the excess.',
        [
          ...tenants((id) => (id === 'tc' ? { badge: '12 req/s' } : {})),
          node('rl', 'gateway', 'Rate limiter', 4, 4, { state: 'new', sub: 'quota per tenant' }),
          sharedApp({ x: 8 }),
          sharedDb({ x: 11, y: 7 }),
        ],
        [
          edge('ta-rl', 'ta', 'rl', { active: true }),
          edge('tb-rl', 'tb', 'rl', { active: true }),
          edge('tc-rl', 'tc', 'rl', { active: true, bidirectional: true, label: '429 over quota' }),
          edge('rl-app', 'rl', 'app', { active: true }),
          edge('app-db', 'app', 'db'),
        ],
        [packet('tc-rl', { count: 3 }), packet('tc-rl', { style: 'error', reverse: true, delayMs: 900 }), packet('ta-rl', { delayMs: 300 }), packet('rl-app', { delayMs: 1200 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'bulkheads',
      short: 'Partitions and cells',
      kind: 'technique',
      title: 'Contain the damage: partitions, shuffle sharding, cells',
      body: [
        'Quotas cap how many of a tenant’s requests are admitted. To also limit *where* its requests can do damage, partition the servers by tenant. In UDS’s example, 6 instances in 3 partitions mean a bad tenant can hurt only 33% of users, assuming users are spread evenly across partitions. Like a ship’s **bulkheads**, the leak stays in one compartment.',
        '**Shuffle sharding** gives each tenant its own fixed, randomly chosen pair of instances instead. Six instances make 15 possible pairs, not 3, so two tenants are much less likely to share the same pair, though different pairs can still overlap on one instance. Go further with **cells**: whole copies of the stack, with a gateway routing each tenant to its cell.',
      ],
      callouts: [
        callout('key-idea', 'Cap the cell', 'Give each cell a maximum size, test and benchmark it at that size, and add a new cell to grow instead of pushing one cell past the size you tested.', ['f10']),
      ],
      whatChanged: ['+ 3 partitions of 2 instances', 'Tenant → one partition'],
      metrics: [metric('blast', 'Users hit (UDS example)', '33%', ['f8'], true), metric('combos', 'Pairs from 6 (UDS example)', '15', ['f9'])],
      facts: ['f7', 'f8', 'f9', 'f10'],
      scene: scene(
        'A gateway routes each tenant to its own partition, so tenant C’s failure stays in partition 3.',
        [
          ...tenants((id) => (id === 'tc' ? { state: 'failed', badge: 'poison pill' } : {})),
          node('gw', 'gateway', 'Gateway', 4, 4, { state: 'active', sub: 'tenant → partition' }),
          node('p1', 'server', 'Partition 1', 8, 1, { state: 'active', sub: '2 instances' }),
          node('p2', 'server', 'Partition 2', 8, 4, { state: 'active', sub: '2 instances' }),
          node('p3', 'server', 'Partition 3', 8, 7, { state: 'failed', sub: '2 instances', badge: 'contained' }),
        ],
        [
          edge('ta-gw', 'ta', 'gw', { active: true }),
          edge('tb-gw', 'tb', 'gw', { active: true }),
          edge('tc-gw', 'tc', 'gw', { active: true, style: 'error' }),
          edge('gw-p1', 'gw', 'p1', { active: true }),
          edge('gw-p2', 'gw', 'p2', { active: true }),
          edge('gw-p3', 'gw', 'p3', { active: true, style: 'error' }),
        ],
        [packet('ta-gw'), packet('gw-p1', { delayMs: 900 }), packet('tb-gw', { delayMs: 300 }), packet('gw-p2', { delayMs: 1200 }), packet('tc-gw', { style: 'error' }), packet('gw-p3', { style: 'error', delayMs: 900 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'silo-pool',
      short: 'Silo or pool',
      kind: 'technique',
      title: 'How much to share: silo or pool',
      body: [
        'The AWS SaaS Lens names the extremes. **Silo:** each tenant gets dedicated resources, such as its own full stack or its own database. **Pool:** tenants share resources, the classic form of multi-tenancy.',
        'Even siloed tenants still share one identity, onboarding and operations layer. That is what keeps it SaaS rather than a separate product install per customer.',
      ],
      whatChanged: ['Tenant A → silo (own app + DB)', 'Tenants B, C → pool'],
      facts: ['f11', 'f12'],
      scene: scene(
        'Tenant A sends requests to its own app and database. Tenants B and C share a pooled app and database. A shared identity and operations layer onboards, deploys and monitors both sides.',
        [
          ...tenants((id) => (id === 'ta' ? { tag: 'silo' } : { tag: 'pool' })),
          node('appA', 'server', 'App (A only)', 6, 1, { state: 'active' }),
          node('dbA', 'database', 'DB (A only)', 10, 1),
          node('pool', 'server', 'Pooled app', 6, 6, { state: 'active' }),
          node('dbP', 'database', 'Pooled DB', 10, 6),
          node('ops', 'service', 'Shared identity + ops', 10, 3.5, { state: 'active', sub: 'onboard, deploy, monitor' }),
        ],
        [
          edge('ta-a', 'ta', 'appA', { active: true }),
          edge('tb-p', 'tb', 'pool', { active: true }),
          edge('tc-p', 'tc', 'pool', { active: true }),
          edge('a-db', 'appA', 'dbA', { active: true }),
          edge('p-db', 'pool', 'dbP', { active: true }),
          edge('ops-a', 'ops', 'appA', { style: 'async', label: 'manage' }),
          edge('ops-p', 'ops', 'pool', { style: 'async', label: 'manage' }),
        ],
        [packet('ta-a'), packet('a-db', { delayMs: 900 }), packet('tb-p', { delayMs: 300 }), packet('tc-p', { delayMs: 600 }), packet('p-db', { delayMs: 1200 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'silo-vs-pool',
      short: 'Weigh silo vs pool',
      kind: 'tradeoff',
      title: 'Isolation costs money; sharing costs isolation',
      body: [
        '**Silo** gives no noisy neighbor concerns, easier compliance, simple per-tenant cost tracking, and a failure inside one tenant’s silo likely stays in that environment. But you pay for idle resources, onboarding builds new infrastructure each time, and with an account per tenant, AWS says a thousand tenants would likely start to hurt operational efficiency and agility.',
        '**Pool** can be cheaper because it scales with actual load, and you manage every tenant through one view. But one heavy tenant can affect others, per-tenant costs are harder to track, and an outage in a pooled component will likely hit every tenant that shares it.',
      ],
      callouts: [
        callout('good-to-know', 'The same trade-off, lower down', 'DDIA: dedicated hardware can give latency guarantees but wastes capacity. Shared resources are cheaper but bring variable delays.', ['f5']),
      ],
      facts: ['f5', 'f13', 'f14', 'f15', 'f16'],
      scene: scene(
        'An outage in the pooled app hits both pooled tenants, while the siloed tenant keeps working.',
        [
          ...tenants((id) => (id === 'ta' ? { tag: 'silo', badge: 'fine' } : { tag: 'pool', state: 'failed' })),
          node('appA', 'server', 'App (A only)', 7, 1, { state: 'active', badge: 'idle at night' }),
          node('pool', 'server', 'Pooled app', 7, 6, { state: 'failed', badge: 'outage' }),
        ],
        [
          edge('ta-a', 'ta', 'appA', { active: true }),
          edge('tb-p', 'tb', 'pool', { style: 'error', broken: true }),
          edge('tc-p', 'tc', 'pool', { style: 'error', broken: true }),
        ],
        [packet('ta-a'), packet('tb-p', { style: 'error', dropAt: 0.7 }), packet('tc-p', { style: 'error', dropAt: 0.7, delayMs: 300 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'bridge',
      short: 'Bridge: mix per part',
      kind: 'technique',
      title: 'Bridge: choose silo or pool for each part',
      body: [
        'Many real systems mix the two. In AWS’s **bridge** example, the web tier is pooled for everyone, while each tenant gets its own siloed app tier and storage.',
        'With microservices, decide per service. A service holding regulated data, or one prone to noisy neighbors, might be siloed. Another whose cost and access patterns suit sharing might stay pooled.',
      ],
      callouts: [
        callout('good-to-know', 'Isolation as a tier', 'In AWS’s tier example, Silver tenants run pooled while a Premium tier gets a dedicated silo, likely at a substantially higher price. Providers often keep that silo on the same product version as the pool.', ['f20']),
      ],
      whatChanged: ['Web tier: pooled', 'Billing service: siloed per tenant (illustrative)'],
      facts: ['f11', 'f18', 'f19', 'f20'],
      scene: scene(
        'All tenants share one web tier, which routes each tenant to its own billing service and storage. The service split is illustrative.',
        [
          ...tenants(),
          node('web', 'server', 'Pooled web tier', 5, 4, { state: 'active', sub: 'shared' }),
          node('bA', 'service', 'Billing A', 8, 1, { state: 'active', sub: 'silo' }),
          node('bB', 'service', 'Billing B', 8, 4, { state: 'active', sub: 'silo' }),
          node('bC', 'service', 'Billing C', 8, 7, { state: 'active', sub: 'silo' }),
          node('sA', 'database', 'Store A', 11, 1, { sub: 'silo' }),
          node('sB', 'database', 'Store B', 11, 4, { sub: 'silo' }),
          node('sC', 'database', 'Store C', 11, 7, { sub: 'silo' }),
        ],
        [
          edge('ta-w', 'ta', 'web', { active: true }),
          edge('tb-w', 'tb', 'web', { active: true }),
          edge('tc-w', 'tc', 'web', { active: true }),
          edge('w-a', 'web', 'bA', { active: true }),
          edge('w-b', 'web', 'bB', { active: true }),
          edge('w-c', 'web', 'bC', { active: true }),
          edge('a-s', 'bA', 'sA', { active: true }),
          edge('b-s', 'bB', 'sB', { active: true }),
          edge('c-s', 'bC', 'sC', { active: true }),
        ],
        [packet('ta-w'), packet('w-a', { delayMs: 900 }), packet('a-s', { delayMs: 1800 }), packet('tc-w', { delayMs: 300 }), packet('w-c', { delayMs: 1200 }), packet('c-s', { delayMs: 2100 })],
        ['request'],
      ),
    }),
    step({
      id: 'data-isolation',
      short: 'Keep data apart',
      kind: 'tradeoff',
      title: 'Never let a tenant see another tenant’s data',
      body: [
        'AWS calls tenant isolation foundational: a tenant reaching another tenant’s resources could be a significant and potentially unrecoverable event for the business. In a pool, typical network and IAM boundaries can’t separate tenants for you, so the risk of cross-tenant access goes up.',
        'Data can be split three ways: a database per tenant (strongest isolation, highest cost), a shared database with a schema per tenant, or shared tables with a `tenant_id` column (densest, but the burden of isolation falls on the application layer).',
      ],
      callouts: [
        callout('warning', 'One deploy, every tenant', 'With a single shared instance, one update may cause downtime for every tenant, even if only one tenant asked for the change.', ['f27']),
      ],
      facts: ['f17', 'f21', 'f22', 'f27'],
      scene: scene(
        'Tenant A’s signed-in identity travels with the request. An isolation check scopes every query to tenant A, so it reads tenant A’s rows and blocks tenant B’s. The check placement is illustrative.',
        [
          tenant('ta', 'Tenant A', 2),
          sharedApp({ x: 4, y: 2 }),
          node('iso', 'gateway', 'Isolation check', 7, 4, { state: 'new', sub: 'tenant = A (from sign-in)' }),
          node('rowsA', 'database', 'Rows: tenant A', 11, 2, { state: 'active' }),
          node('rowsB', 'database', 'Rows: tenant B', 11, 6, { badge: 'must never leak' }),
        ],
        [
          edge('ta-app', 'ta', 'app', { active: true, label: 'signed in as A' }),
          edge('app-iso', 'app', 'iso', { active: true }),
          edge('iso-a', 'iso', 'rowsA', { active: true, label: 'tenant_id = A' }),
          edge('iso-b', 'iso', 'rowsB', { style: 'error', broken: true, label: 'blocked' }),
        ],
        [packet('ta-app'), packet('app-iso', { delayMs: 900 }), packet('iso-a', { delayMs: 1800 }), packet('iso-b', { style: 'error', delayMs: 1800, dropAt: 0.4 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Share by default, isolate on purpose',
      body: [
        'Pooling tenants is cheap and simple to run, but shared resources invite noisy neighbors and a wider blast radius. Use per-tenant quotas, then partitions, shuffle sharding or cells to contain the damage.',
        'Choose **silo** where compliance or noisy-neighbor risk demands it, **pool** where cost and agility matter most, and **bridge** to mix them per tier or per service. In every model, keep each tenant’s data walled off.',
      ],
      facts: ['f7', 'f9', 'f10', 'f11', 'f13', 'f15', 'f16', 'f18', 'f21', 'f24', 'f26'],
      scene: scene(
        'Tenants pass through a rate limiter into pooled partitions, while one tenant runs in a silo.',
        [
          ...tenants((id) => (id === 'ta' ? { tag: 'silo' } : { tag: 'pool' })),
          node('rl', 'gateway', 'Quotas + routing', 4, 4, { state: 'active' }),
          node('silo', 'server', 'Silo: tenant A', 9, 1, { state: 'active' }),
          node('p1', 'server', 'Pool partition 1', 9, 4, { state: 'active' }),
          node('p2', 'server', 'Pool partition 2', 9, 7, { state: 'active' }),
        ],
        [
          edge('ta-rl', 'ta', 'rl', { active: true }),
          edge('tb-rl', 'tb', 'rl', { active: true }),
          edge('tc-rl', 'tc', 'rl', { active: true }),
          edge('rl-s', 'rl', 'silo', { active: true }),
          edge('rl-1', 'rl', 'p1', { active: true }),
          edge('rl-2', 'rl', 'p2', { active: true }),
        ],
        [packet('ta-rl'), packet('rl-s', { delayMs: 900 }), packet('tb-rl', { delayMs: 300 }), packet('rl-1', { delayMs: 1200 }), packet('tc-rl', { delayMs: 600 }), packet('rl-2', { delayMs: 1500 })],
        ['request'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Sharing one deployment spreads its overhead over many customers, and pooled resources scale with actual load.',
      'Shared resources let one tenant slow or crash things for others, so you must contain noisy neighbors and poison pills.',
      'Keeping tenants out of each other’s data is foundational for any SaaS business.',
    ],
    when: [
      'Pool: many tenants where cost, agility and one operational view matter most.',
      'Silo: tenants with strict compliance needs, or who will not accept noisy-neighbor risk.',
      'Bridge: when different tiers or services have different isolation needs.',
    ],
    whenNot: [
      'Don’t silo every tenant by default; with an account per tenant, AWS says a thousand tenants would likely start to hurt operational efficiency and agility.',
      'Don’t rely on network or IAM boundaries alone to separate pooled tenants.',
    ],
    how: [
      'Tag each request with the authenticated tenant, carry a tenant ID on tenant-owned rows, and scope every query on those rows to it.',
      'Apply quotas per tenant or API key, commonly returning HTTP 429 for the excess requests.',
      'Partition instances by tenant (bulkheads), use shuffle sharding, or route tenants to size-capped cells.',
      'Pick silo, pool or bridge per tier or per service.',
    ],
    tradeoffs: [
      'Silo: no noisy neighbors and failures likely contained to one tenant, but idle cost, heavy onboarding and harder operations.',
      'Pool: cheap and simple to run, but noisy neighbors, harder cost tracking and outages in shared components that likely hit every tenant using them.',
      'Shared tables: highest density, but the burden of isolation falls on the application layer.',
    ],
    facts: ['f3', 'f6', 'f7', 'f8', 'f9', 'f10', 'f13', 'f14', 'f15', 'f16', 'f17', 'f18', 'f19', 'f21', 'f22', 'f24', 'f25'],
  },
  quiz: [
    {
      q: 'Six stateless instances are split into 3 partitions, each tenant is assigned to one, and users are spread evenly. What share of users can a poison-pill tenant affect?',
      options: ['All of them', 'About 33%', 'About 15%', 'Only that tenant’s own users, 0% of others'],
      answer: 1,
      explain: 'The tenant can only reach its own partition, one of three, so at most about a third of users are affected.',
      facts: ['f8'],
    },
    {
      q: 'Which is a listed downside of the silo model?',
      options: [
        'Noisy neighbors',
        'An outage will likely hit every tenant',
        'Cost and idle resources, plus heavier onboarding per tenant',
        'Per-tenant cost is hard to track',
      ],
      answer: 2,
      explain: 'Silos avoid noisy neighbors and usually keep a failure inside one tenant’s environment, but each tenant’s dedicated resources can sit idle, and onboarding provisions new infrastructure each time.',
      facts: ['f13', 'f14'],
    },
    {
      q: 'In UDS’s simplified example, a tenant has a quota of 10 requests per second and sends a steady 12 per second. What happens?',
      options: [
        'All 12 succeed but slowly',
        'About 2 per second are rejected, usually with HTTP 429',
        'The tenant is moved to a silo',
        'All requests are rejected until it slows down',
      ],
      answer: 1,
      explain: 'Rate-limiting rejects only the requests above the quota, about 2 per second here, and HTTP services commonly return 429 Too Many Requests.',
      facts: ['f24', 'f25'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A tenant is any customer that signs up to use a SaaS environment; in AWS's example of an accounting service sold to other companies, each company is a tenant, and an update to the shared system is typically applied to all tenants.", cite: "Docs: AWS Well-Architected SaaS Lens, \"Tenant\"" },
    { id: 'f2', claim: "Software multitenancy is an architecture in which a single instance of software serves multiple tenants, each a group of users with shared access; it contrasts with multi-instance architectures, where separate instances serve different tenants.", cite: "Wikipedia: Multitenancy" },
    { id: 'f3', claim: "Multitenancy can save cost by spreading an application instance's memory and processing overhead over many customers, which matters most when customers are small.", cite: "Wikipedia: Multitenancy § Economics of multitenancy" },
    { id: 'f4', claim: "In public clouds and multitenant datacenters, network links, switches and even each machine's network interface and CPUs can be shared among many customers; with no control over others' usage, network delays can be highly variable if a noisy neighbor uses a lot of resources.", cite: "DDIA p.297" },
    { id: 'f5', claim: "Latency guarantees are achievable with statically partitioned resources such as dedicated hardware, but at the cost of reduced utilization; multitenancy with dynamic resource partitioning gives better utilization, so it is cheaper, but has variable delays.", cite: "DDIA p.300" },
    { id: 'f6', claim: "If one user's requests need a lot more resources than others, they can degrade performance for every other user, the noisy neighbor effect; a user whose malformed requests crash servers is sending poison pills.", cite: "UDS p.265" },
    { id: 'f7', claim: "When requests can land anywhere, the blast radius of poison pills and noisy neighbors is the entire application; partitioning the stack by user means a user's requests can only affect its assigned partition.", cite: "UDS p.265" },
    { id: 'f8', claim: "In UDS's example, 6 stateless instances divided into 3 partitions mean a noisy or poisonous user can only impact 33 percent of users, and more partitions shrink the blast radius further; this is the bulkhead pattern.", cite: "UDS p.266" },
    { id: 'f9', claim: "Shuffle sharding assigns each user a virtual partition made of a random but permanent subset of instances; with 6 instances and partitions of 2 there are 15 combinations instead of 3, so two users are much less likely to share a partition, though virtual partitions partially overlap.", cite: "UDS pp.266–267" },
    { id: 'f10', claim: "A cellular architecture partitions the whole stack, including load balancers, compute and storage, by user into independent cells, with a gateway routing requests to the right cell; capping a cell's size lets you test it at that size and add new cells to scale.", cite: "UDS pp.268–269" },
    { id: 'f11', claim: "The AWS SaaS Lens groups SaaS footprints into three models: silo (tenants get dedicated resources, such as a fully independent stack or a separate database), pool (tenants share resources, the classic notion of multi-tenancy) and bridge (a mix of the two).", cite: "Docs: AWS Well-Architected SaaS Lens, \"Silo, Pool, and Bridge Models\"" },
    { id: 'f12', claim: "Even a silo environment still relies on shared identity, onboarding and operations for all tenants, which is what distinguishes SaaS from a managed service running separate versions per customer.", cite: "Docs: AWS Well-Architected SaaS Lens, \"Silo, Pool, and Bridge Models\"" },
    { id: 'f13', claim: "Silo pros: support for strict compliance, no noisy neighbor concerns, simpler per-tenant cost tracking, and a reduced scope of impact since failures are likely constrained to one tenant's environment.", cite: "Docs: AWS Well-Architected SaaS Lens, \"Silo isolation\"" },
    { id: 'f14', claim: "Silo cons: scaling and account limits (20 siloed accounts might be manageable, a thousand tenants would likely hurt operational efficiency), cost and idle resources, reduced agility, and heavier onboarding that provisions new infrastructure per tenant.", cite: "Docs: AWS Well-Architected SaaS Lens, \"Silo isolation\"" },
    { id: 'f15', claim: "Pool pros: agility, cost efficiency because infrastructure scales with the tenants' actual load, simplified management through one view of all tenants, and faster innovation.", cite: "Docs: AWS Well-Architected SaaS Lens, \"Pool isolation\"" },
    { id: 'f16', claim: "Pool cons: noisy neighbor (the more is shared, the more one tenant can affect another), harder tenant cost tracking, increased scope of impact (an outage will likely affect all tenants), and compliance pushback.", cite: "Docs: AWS Well-Architected SaaS Lens, \"Pool isolation\"" },
    { id: 'f17', claim: "In a pool, storage can be shared as a table indexed by tenant identifier; typical networking and IAM constructs cannot be relied on as tenant boundaries, and the shared model increases the chance of cross-tenant access.", cite: "Docs: AWS Well-Architected SaaS Lens, \"Pool isolation\"" },
    { id: 'f18', claim: "In the bridge model, AWS's example has a pooled web tier shared by all tenants while each tenant has its own siloed application tier and storage; in a microservice system, each service can use a different mix of silo and pool.", cite: "Docs: AWS Well-Architected SaaS Lens, \"The bridge model\"" },
    { id: 'f19', claim: "A service's regulatory profile and noisy neighbor attributes might steer it to a silo model, while agility, access patterns and cost might tip another toward pool.", cite: "Docs: AWS Well-Architected SaaS Lens, \"Silo, Pool, and Bridge Models\"" },
    { id: 'f20', claim: "Tiers can offer different isolation: in AWS's example, Silver-tier tenants run pooled while a Premium tier gets a dedicated silo, likely at a substantially higher price; providers often require such tenants to run the same product version as the pool.", cite: "Docs: AWS Well-Architected SaaS Lens, \"Tier-based isolation\"" },
    { id: 'f21', claim: "Ensuring one tenant cannot access another tenant's resources is foundational; crossing that boundary would be a significant and potentially unrecoverable event for a SaaS business.", cite: "Docs: AWS Well-Architected SaaS Lens, \"Tenant Isolation\"" },
    { id: 'f22', claim: "Three tenant data approaches are commonly described: separate databases (strongest isolation, highest cost per tenant), a shared database with separate schemas, and a shared schema with a tenant-ID column (highest density, but isolation rests on the application layer).", cite: "Wikipedia: Multitenancy § Data architecture" },
    { id: 'f23', claim: "Noisy neighbor has expanded relevance in multi-tenant environments where tenants consume shared resources and workloads can be unpredictable, so SaaS architectures need their own strategies to limit noisy tenants.", cite: "Docs: AWS Well-Architected SaaS Lens, \"Noisy Neighbor\"" },
    { id: 'f24', claim: "Rate-limiting rejects a request when a quota is exceeded; quotas are typically applied to specific users, API keys or IP addresses, and with a quota of 10 requests per second, an API key averaging 12 per second sees about 2 per second rejected.", cite: "UDS p.281" },
    { id: 'f25', claim: "Rate-limited HTTP requests most commonly get status 429 (Too Many Requests), optionally with a Retry-After header; rate-limiting is also used to enforce pricing tiers, so users who want more resources pay more.", cite: "UDS p.282" },
    { id: 'f26', claim: "Listed noisy-neighbor mitigations include per-tenant rate limiting, resource quotas, and isolating high-demand tenants onto dedicated resources.", cite: "Wikipedia: Multitenancy § Challenges" },
    { id: 'f27', claim: "In a multitenant system, one update to the single shared instance may cause downtime for all tenants, even if only one tenant asked for it.", cite: "Wikipedia: Multitenancy § Release management" },
    { id: 'f28', claim: "Newman says pooling all workloads in one Kubernetes cluster would likely give higher utilization and lower cost, but Kubernetes has limits on how multitenanted it is, so organizations use platforms such as OpenShift or a federated model of multiple clusters.", cite: "BM p.333" },
  ],
}

export default lesson
