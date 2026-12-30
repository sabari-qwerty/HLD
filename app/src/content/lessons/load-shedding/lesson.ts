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

// An illustrative ticket shop during a big on-sale. Names, the in-flight limit and traffic levels
// are illustrative unless a metric cites a fact.
const crowd = (extra: Partial<DNode> = {}) => node('crowd', 'user', 'Shoppers', 0, 4, extra)
const lb = (extra: Partial<DNode> = {}) => node('lb', 'loadbalancer', 'Load balancer', 3, 4, extra)
const srv = (extra: Partial<DNode> = {}) => node('srv', 'server', 'Ticket API', 7, 4, extra)
const db = (extra: Partial<DNode> = {}) => node('db', 'database', 'Orders DB', 11, 4, extra)
const base = (o: { crowd?: Partial<DNode>; lb?: Partial<DNode>; srv?: Partial<DNode>; db?: Partial<DNode> } = {}) =>
  [crowd(o.crowd), lb(o.lb), srv(o.srv), db(o.db)]
const baseEdges = (o: { in?: Partial<DEdge>; lb?: Partial<DEdge>; db?: Partial<DEdge> } = {}) => [
  edge('c-l', 'crowd', 'lb', { active: true, ...o.in }),
  edge('l-s', 'lb', 'srv', { active: true, ...o.lb }),
  edge('s-d', 'srv', 'db', { active: true, bidirectional: true, ...o.db }),
]

// Control plane → data plane for the constant-work steps.
const ctrl = (extra: Partial<DNode> = {}) => node('cp', 'service', 'Config store', 1, 4, { sub: 'control plane', ...extra })
const gws = (extra: Partial<DNode> = {}) => [0, 1, 2].map((n) => node(`g${n}`, 'gateway', `API gateway ${n + 1}`, 10, 1 + n * 3, { sub: 'data plane', ...extra }))

const lesson: Lesson = {
  num: 85,
  slug: 'load-shedding',
  title: 'Load shedding, load leveling, constant work',
  summary: 'Keep a service alive when more requests arrive than it can handle: reject the excess early, prefer the requests that matter, smooth spikes with a queue, and design work that stays the same under stress.',
  level: 'Intermediate',
  minutes: 13,
  prereqs: ['cascading-failures', 'message-queues', 'rate-limiting-algorithms'],
  learn: [
    'Why an overloaded server slows to a halt',
    'Load shedding: fail fast with 503 at capacity',
    'Shed the right requests: priority and age',
    'Load leveling: a queue that absorbs spikes',
    'Constant work: propagation effort that doesn’t grow with the number of changes',
  ],
  steps: [
    step({
      id: 'on-sale',
      short: 'Tickets go on sale',
      kind: 'problem',
      title: 'Tickets go on sale and traffic explodes',
      body: [
        'At 10:00 a popular concert goes on sale. Traffic to the Ticket API jumps far above what its servers were sized for, and a server has very little say in how many requests arrive.',
        'The operating system will refuse new connections once its connection queue is full. But typically, the server grinds to a halt well before that point.',
      ],
      metrics: [metric('load', 'Traffic vs capacity', '5×')],
      facts: ['f1', 'f30'],
      scene: scene(
        'A crowd of shoppers sends far more requests than the Ticket API can handle. The on-sale scenario and the 5× figure are illustrative.',
        base({ crowd: { badge: '10:00 on-sale' }, srv: { state: 'slow', badge: 'over capacity' } }),
        baseEdges(),
        [packet('c-l', { count: 5 }), packet('l-s', { count: 5, delayMs: 500 })],
        ['request'],
      ),
    }),
    step({
      id: 'accept-everything',
      short: 'Accept everything',
      kind: 'naive',
      title: 'First try: accept every request and do your best',
      body: [
        'The beginner instinct: never turn a customer away. Accept every request, queue whatever cannot run yet, and work through the pile.',
        'Queues feel safe. Nothing is rejected, so surely nobody is unhappy?',
      ],
      whatChanged: ['+ Unbounded queue in front of the workers'],
      facts: ['f9'],
      scene: scene(
        'The Ticket API accepts every request and puts the excess into a long queue in front of its worker threads.',
        [...base({ srv: { state: 'slow', badge: 'accepting all' } }), node('q', 'queue', 'Request queue', 7, 7, { state: 'slow', badge: 'growing' })],
        [...baseEdges(), edge('s-q', 'srv', 'q', { active: true, label: 'wait your turn' })],
        [packet('c-l', { count: 4 }), packet('l-s', { count: 4, delayMs: 500 }), packet('s-q', { count: 3, delayMs: 1000 })],
        ['request'],
      ),
    }),
    step({
      id: 'grinds-to-halt',
      short: 'Everyone times out',
      kind: 'break',
      title: 'Everything gets slow, then nothing works',
      body: [
        'Queued requests use memory and add waiting time. In the SRE book’s example, with a queue 10× the thread count and 100 ms per request, once the queue is full, a request that gets through it takes **1.1 seconds**, almost all of it spent waiting behind the requests ahead of it.',
        'As load climbs, the server runs out of memory, threads, sockets or files. Response times rise until it is unavailable to everyone, including the shoppers who got in early.',
      ],
      callouts: [
        callout('warning', 'Wasted work', 'UDS notes that the oldest queued requests will be the first to time out and be retried. The SRE book adds that a user whose request sat in a queue for 10 seconds has probably given up and refreshed, so answering it is wasted work.', ['f4', 'f8']),
      ],
      metrics: [metric('wait', 'Time for a request through a full queue (SRE)', '1.1 s', ['f9'], true)],
      facts: ['f1', 'f9'],
      scene: scene(
        'The Ticket API has run out of resources. Requests in the queue time out and shoppers see errors.',
        [...base({ crowd: { badge: 'errors' }, srv: { state: 'failed', badge: 'out of memory' } }), node('q', 'queue', 'Request queue', 7, 7, { state: 'failed', badge: 'huge' })],
        [...baseEdges({ in: { style: 'error' } }), edge('s-q', 'srv', 'q', { active: true, broken: true })],
        [packet('c-l', { count: 4, style: 'error', dropAt: 0.9 }), packet('l-s', { count: 3, delayMs: 500, dropAt: 0.7 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'shed-503',
      short: 'Shed with 503',
      kind: 'technique',
      title: 'Load shedding: reject the excess, fast',
      body: [
        'When the server is at capacity, it should **reject** extra requests so its resources go to the requests it is already handling. A simple signal is a counter of requests in flight, compared with a threshold close to the server’s capacity.',
        'Over the threshold, fail fast with **HTTP 503 Service Unavailable**. This is **load shedding**. The goal is to keep the server from running out of RAM, failing health checks or slowing to a crawl, while still doing as much useful work as it can.',
      ],
      callouts: [
        callout('good-to-know', 'Other signals', 'Shedding can also be based on CPU, memory or queue length. A short queue is itself a form of shedding: for steady traffic, the SRE book suggests a queue of about 50% of the thread pool or less, so excess is rejected early.', ['f7', 'f10']),
      ],
      whatChanged: ['+ In-flight counter with a limit', '+ 503 when over the limit'],
      metrics: [metric('inflight', 'In-flight limit', '200'), metric('served', 'Served at capacity', 'steady')],
      facts: ['f2', 'f3', 'f6', 'f7', 'f10'],
      scene: scene(
        'The Ticket API counts in-flight requests. Requests under the limit are served; the excess is rejected at once with 503. The limit of 200 is illustrative.',
        base({ srv: { state: 'active', badge: 'in flight 200 / 200' }, db: { state: 'active' } }),
        baseEdges({ in: { bidirectional: true } }),
        [packet('c-l', { count: 4 }), packet('l-s', { count: 2, delayMs: 500 }), packet('l-s', { style: 'error', reverse: true, delayMs: 1300 }), packet('s-d', { delayMs: 1300 })],
        ['request', 'response', 'error'],
      ),
    }),
    step({
      id: 'shed-smart',
      short: 'Shed the right ones',
      kind: 'technique',
      title: 'Shed the requests that matter least',
      body: [
        'Not all requests are equal. Reject **low-priority** work first, or reject the **oldest** requests, which UDS notes will be the first to time out and be retried. The SRE book adds that switching the queue from FIFO to **LIFO** (newest first), or using an algorithm such as CoDel, can reduce load by removing requests unlikely to be worth processing, and that this works well combined with propagating deadlines through the stack.',
        'Google tags each request with a **criticality**: CRITICAL_PLUS, CRITICAL, SHEDDABLE_PLUS (the default for batch jobs, which can retry minutes or even hours later) and SHEDDABLE. An overloaded task rejects lower criticalities sooner. By default, the requests a task makes while handling a request inherit that request’s criticality; it can be overridden at specific points where that makes sense.',
      ],
      whatChanged: ['+ Priority on each request', 'Batch traffic shed first'],
      facts: ['f4', 'f8', 'f13', 'f14', 'f15'],
      scene: scene(
        'Checkout requests are served while a background batch job’s requests are rejected first. The two traffic types are illustrative.',
        [
          node('buy', 'user', 'Checkout', 0, 2, { tag: 'CRITICAL' }), node('batch', 'worker', 'Recs batch job', 0, 6, { tag: 'SHEDDABLE_PLUS' }),
          lb(), srv({ state: 'active', badge: 'near limit' }), db({ state: 'active' }),
        ],
        [
          edge('b-l', 'buy', 'lb', { active: true }), edge('j-l', 'batch', 'lb', { active: true, style: 'error', label: '503 first' }),
          edge('l-s', 'lb', 'srv', { active: true }), edge('s-d', 'srv', 'db', { active: true, bidirectional: true }),
        ],
        [packet('b-l'), packet('l-s', { delayMs: 900 }), packet('j-l', { style: 'error', reverse: true, delayMs: 400 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'degrade',
      short: 'Degrade gracefully',
      kind: 'technique',
      title: 'Do less work per request',
      body: [
        '**Graceful degradation** goes one step further: instead of rejecting a request, do less work to answer it. A search might look only at data already in an in-memory cache, or use a faster, less accurate ranking.',
        'Google’s products do this under overload. Blogger goes read-only and disables comments, Web Search serves with fewer features, and DNS servers answer as many requests as they can but are designed not to crash under any amount of load.',
      ],
      callouts: [
        callout('warning', 'The path you never use often doesn’t work', 'Degraded modes rarely run, so they rot. Keep a small set of servers running near overload to exercise the path, and alert when too many servers enter it.', ['f12']),
      ],
      whatChanged: ['+ Cheaper “degraded” answers under load'],
      facts: ['f11', 'f12', 'f29'],
      scene: scene(
        'Under load, the Ticket API answers seat-map requests from a cache instead of the orders database. The cache and seat-map feature are illustrative.',
        [...base({ srv: { state: 'active', badge: 'degraded mode' }, db: { state: 'dimmed' } }), node('cache', 'cache', 'Seat-map cache', 7, 7, { state: 'active', sub: 'slightly stale' })],
        [...baseEdges({ in: { bidirectional: true }, db: { active: false } }), edge('s-c', 'srv', 'cache', { active: true, bidirectional: true })],
        [packet('c-l', { count: 2 }), packet('l-s', { count: 2, delayMs: 500 }), packet('s-c', { delayMs: 1200 }), packet('s-c', { style: 'response', reverse: true, delayMs: 1800 })],
      ),
    }),
    step({
      id: 'rejecting-costs',
      short: 'Rejecting costs too',
      kind: 'break',
      title: 'Saying no is not free',
      body: [
        'Each rejected request still costs something. Depending on how rejection is done, the server may still open a TLS connection and read the request just to say no.',
        'If load keeps climbing, the cost of **rejecting** eventually takes over and the server degrades anyway. Shedding protects a server; it does not make it bigger.',
      ],
      facts: ['f5'],
      scene: scene(
        'Load keeps rising, and the Ticket API spends most of its effort sending 503s.',
        base({ crowd: { badge: 'still rising' }, srv: { state: 'slow', badge: 'busy saying 503' } }),
        baseEdges({ in: { style: 'error' } }),
        [packet('c-l', { count: 6 }), packet('l-s', { count: 5, delayMs: 400 }), packet('l-s', { style: 'error', reverse: true, delayMs: 1200, count: 4 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'load-leveling',
      short: 'Load leveling',
      kind: 'technique',
      title: 'Load leveling: let a queue absorb the spike',
      body: [
        'If clients do not need an answer right away, put a **messaging channel** between them and the service. Clients drop requests in, and the service works through them **at its own pace**. The load sent no longer has to match the service’s capacity.',
        'This suits **short spikes**, which the channel smooths out. If the service never catches up, though, a large backlog builds up, and that brings its own problems.',
      ],
      callouts: [
        callout('key-idea', 'Then add capacity', 'Shedding and leveling protect a service but do not handle more load. For sustained demand the service needs more capacity; UDS says it has to scale out, which is why both are typically combined with autoscaling. The SRE Workbook suggests setting thresholds so autoscaling triggers before shedding does, so you don’t drop traffic you could have served. Shedding still protects the service once its own threshold is reached.', ['f19', 'f20']),
      ],
      whatChanged: ['+ Message queue between orders and workers', '+ Workers drain at a steady rate'],
      facts: ['f17', 'f18', 'f19', 'f20'],
      scene: scene(
        'Order requests go into a message queue. Order workers take them off at a steady pace and write to the database. The order flow is illustrative.',
        [
          crowd(), node('api', 'server', 'Order intake', 3, 4, { state: 'active', sub: '“we got it”' }),
          node('mq', 'queue', 'Order queue', 6, 4, { state: 'active', badge: 'absorbs the spike' }),
          node('wk', 'worker', 'Order workers', 9, 4, { state: 'active', sub: 'own pace' }), db({ x: 12 }),
        ],
        [
          edge('c-a', 'crowd', 'api', { active: true }), edge('a-q', 'api', 'mq', { active: true, style: 'async' }),
          edge('q-w', 'mq', 'wk', { active: true, style: 'async' }), edge('w-d', 'wk', 'db', { active: true }),
        ],
        [packet('c-a', { count: 5 }), packet('a-q', { style: 'async', count: 5, delayMs: 400 }), packet('q-w', { style: 'async', delayMs: 900, durationMs: 1600 }), packet('w-d', { delayMs: 2600 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'dressy',
      short: 'When shedding attacks',
      kind: 'case',
      title: 'Case: load shedding fooled the load balancer',
      body: [
        'The SRE Workbook tells the story of a fictional shop, Dressy, running in three regions. During a rush, region A hit its CPU threshold first and started shedding: 10% of requests, then 20%, then 50%. CPU stayed flat while more requests failed.',
        'The load balancer measured CPU per request. To it, region A suddenly looked ten times more efficient, so it sent A *even more* traffic, while B and C sat nearly empty. Most requests to A got 503s.',
      ],
      callouts: [
        callout('key-idea', 'Treat shedding as part of one system', 'Nobody had looked at load shedding and load balancing together. Adding error handling to the load balancer would have fixed it: in the Workbook’s example, each error counts as a synthetic 120% CPU in the balancer’s calculation (any number over 100 works), so A looks overloaded and traffic spreads to B and C.', ['f22']),
      ],
      facts: ['f21', 'f22'],
      scene: scene(
        'The load balancer sends most traffic to region A, which is shedding with 503s, while regions B and C are nearly idle, as in the SRE Workbook’s fictional Dressy case.',
        [
          node('lb', 'loadbalancer', 'Load balancer', 2, 4, { state: 'active', sub: 'CPU-aware' }),
          node('ra', 'server', 'Region A', 9, 1, { state: 'failed', badge: 'mostly 503s' }),
          node('rb', 'server', 'Region B', 9, 4, { state: 'dimmed', badge: 'nearly idle' }),
          node('rc', 'server', 'Region C', 9, 7, { state: 'dimmed', badge: 'nearly idle' }),
        ],
        [
          edge('l-a', 'lb', 'ra', { active: true, label: '“so efficient!”' }),
          edge('l-b', 'lb', 'rb'), edge('l-c', 'lb', 'rc'),
        ],
        [packet('l-a', { count: 5 }), packet('l-a', { style: 'error', reverse: true, delayMs: 1000, count: 3 }), packet('l-b', { delayMs: 600 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'config-flood',
      short: 'A flood of updates',
      kind: 'break',
      title: 'Overload changes how a system behaves',
      body: [
        'Overload is a common reason for a system to switch into a different **mode** of behaviour, and some modes can trigger rare bugs. UDS’s rule of thumb: keep the number of modes small, and ideally make the worst case look like the average case.',
        'Example: a config store (the control plane) pushes each quota change to the API gateways (the data plane) as its own message. The gateways do work in proportion to the number of changes. If a business decision changes quotas for most users at once, every gateway can be flooded with updates.',
      ],
      facts: ['f23', 'f24', 'f25'],
      scene: scene(
        'The config store sends a flood of individual update messages to every API gateway after a mass quota change. The three gateways are illustrative.',
        [ctrl({ state: 'active', badge: 'mass quota change' }), ...gws({ state: 'slow', badge: 'flooded' })],
        [0, 1, 2].map((n) => edge(`cp-g${n}`, 'cp', `g${n}`, { active: true, style: 'async', label: n === 0 ? 'one msg per change' : undefined })),
        [0, 1, 2].map((n) => packet(`cp-g${n}`, { style: 'async', count: 5, delayMs: n * 200 })),
        ['async'],
      ),
    }),
    step({
      id: 'constant-work',
      short: 'Constant work',
      kind: 'technique',
      title: 'Constant work: do the same job every time',
      body: [
        'The **constant work** pattern aims to make the system do the same amount of work per unit of time under high load as under average load. UDS applies it to config propagation.',
        'Here, the config store periodically dumps **every** user’s settings, changed or not, to a file in a highly available file store. Each gateway periodically reads the whole file. However many settings change, the propagation work is the same. The dump still grows with the number of users, unless you pre-allocate slots for the maximum number of users, which keeps the work stable as users are added.',
      ],
      callouts: [
        callout('key-idea', 'It heals itself', 'If a dump gets corrupted, the next valid dump replaces it. If a faulty update was pushed by mistake, you revert it by publishing a corrected dump. Reading and writing a whole file is also simpler to get right than sending only what changed.', ['f27']),
      ],
      whatChanged: ['− One message per change', '+ Full dump on a timer', '+ Gateways read it on a timer'],
      facts: ['f24', 'f26', 'f27', 'f31'],
      scene: scene(
        'The config store writes a full settings dump to a file store on a timer, and each API gateway reads the whole dump on a timer.',
        [ctrl({ state: 'active', badge: 'dump all, every period' }), node('fs', 'storage', 'File store', 5, 4, { state: 'active', sub: 'settings dump' }), ...gws({ state: 'active', badge: 'read all, every period' })],
        [edge('cp-fs', 'cp', 'fs', { active: true, style: 'async' }), ...[0, 1, 2].map((n) => edge(`fs-g${n}`, 'fs', `g${n}`, { active: true, style: 'async' }))],
        [packet('cp-fs', { style: 'async' }), ...[0, 1, 2].map((n) => packet(`fs-g${n}`, { style: 'async', delayMs: 1000 + n * 150 }))],
        ['async'],
      ),
    }),
    step({
      id: 'tradeoffs',
      short: 'What each one costs',
      kind: 'tradeoff',
      title: 'Each tool has a price',
      body: [
        '**Load shedding** turns users away, and rejecting still costs work. **Graceful degradation** adds a code path that rarely runs. **Load leveling** only works when callers can wait, and if the service never catches up, a large backlog builds up. **Constant work** does more work than strictly needed. UDS still calls it often worth it for the reliability and simplicity it buys.',
        'The SRE book’s goal for each task: if it was provisioned for some rate, keep serving that rate without significant extra latency and without crashing, even when traffic goes somewhere above 2× or even 10× that rate.',
      ],
      metrics: [metric('goal', 'Survive excess traffic (SRE)', 'above 2×, even 10×', ['f16'], true)],
      facts: ['f5', 'f12', 'f16', 'f18', 'f28'],
      scene: scene(
        'The Ticket API keeps serving its provisioned rate while excess traffic is shed.',
        base({ crowd: { badge: 'excess traffic' }, srv: { state: 'active', badge: 'steady at capacity' }, db: { state: 'active' } }),
        baseEdges({ in: { bidirectional: true } }),
        [packet('c-l', { count: 4 }), packet('l-s', { count: 2, delayMs: 500 }), packet('l-s', { style: 'error', reverse: true, delayMs: 1300 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Recap: protect the core under pressure',
      body: [
        '**Load shedding**: at capacity, reject the excess fast with 503. Prefer dropping low-priority requests, or old ones that UDS notes will be the first to time out.',
        '**Graceful degradation**: answer with less work when overloaded.',
        '**Load leveling**: put a queue in front when callers can wait, so the service works at its own pace.',
        '**Constant work**: propagate config as periodic full dumps, so the work doesn’t depend on how many settings change.',
        'Pair shedding and leveling with **autoscaling**, and check how shedding interacts with load balancing.',
      ],
      facts: ['f3', 'f4', 'f11', 'f17', 'f24', 'f26', 'f19', 'f22'],
      scene: scene(
        'Recap: the Ticket API serves at capacity, sheds the excess with 503, and hands slow work to a queue.',
        [...base({ srv: { state: 'active' }, db: { state: 'active' } }), node('q', 'queue', 'Work queue', 7, 7, { state: 'active' })],
        [...baseEdges({ in: { bidirectional: true } }), edge('s-q', 'srv', 'q', { active: true, style: 'async' })],
        [packet('c-l', { count: 3 }), packet('l-s', { count: 2, delayMs: 500 }), packet('l-s', { style: 'error', reverse: true, delayMs: 1300 }), packet('s-q', { style: 'async', delayMs: 1400 })],
        ['request', 'async', 'error'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Under extreme load a server typically runs out of memory, threads, sockets or files and slows until it is unavailable to everyone (f1).',
      'Rejecting the excess lets it dedicate resources to requests already in progress (f2).',
      'Rare modes triggered by overload can expose rare bugs, so keeping behaviour the same under stress makes systems more predictable (f23, f24).',
    ],
    when: [
      'Shed load when a server reaches capacity, measured by in-flight requests, CPU, memory or queue length (f2, f7).',
      'Use load leveling when clients don’t expect a prompt response and spikes are short-lived (f17, f18).',
      'Use constant work for things like config propagation, where the amount of work could otherwise jump with the number of changes (f25, f26).',
    ],
    whenNot: [
      'Don’t count on shedding when load keeps rising: the cost of rejecting eventually takes over, so you need to scale out (f5, f19).',
      'Don’t use load leveling if the service may never catch up: the backlog keeps growing (f18).',
      'Don’t set the shedding threshold below the autoscaling threshold; set autoscaling to trigger first, or you may drop traffic you could have served (f20).',
    ],
    how: [
      'Count in-flight requests and return 503 above a threshold close to capacity (f2, f3, f7).',
      'Reject low-priority or old requests first; tag requests with a criticality, which outgoing requests inherit by default (f4, f13, f14).',
      'Degrade gracefully by doing cheaper work, and exercise that path regularly (f11, f12).',
      'Put a messaging channel in front of the service for work that can wait (f17).',
      'Replace per-change messages with periodic full dumps, so propagation work doesn’t depend on the number of changes (f26).',
    ],
    tradeoffs: [
      'Rejected requests still cost resources (f5).',
      'Load shedding can confuse a load balancer that is not designed with it in mind (f21, f22).',
      'Constant work costs more than doing only what changed, but it brings reliability and simplicity (f28).',
    ],
    facts: ['f1', 'f2', 'f3', 'f4', 'f5', 'f7', 'f11', 'f12', 'f13', 'f14', 'f17', 'f18', 'f19', 'f20', 'f21', 'f22', 'f23', 'f24', 'f25', 'f26', 'f28'],
  },
  quiz: [
    {
      q: 'A server is at capacity. Which requests does UDS suggest it could reject first, besides low-priority ones?',
      options: ['The newest requests', 'The oldest requests', 'Requests from paying users', 'Health checks'],
      answer: 1,
      explain: 'UDS’s reasoning: the oldest requests will be the first to time out and be retried, so handling them might be wasted work.',
      facts: ['f4'],
    },
    {
      q: 'When does load leveling with a messaging channel fit best?',
      options: [
        'When clients need an immediate answer',
        'For short-lived spikes when clients don’t expect a prompt response',
        'When the service can never keep up with average load',
        'To replace autoscaling',
      ],
      answer: 1,
      explain: 'The channel lets the service work at its own pace and smooths short spikes. If the service never catches up, a large backlog builds up.',
      facts: ['f17', 'f18'],
    },
    {
      q: 'In the constant work pattern for config changes, what does the control plane do?',
      options: [
        'Sends one message per changed setting',
        'Sends nothing until a gateway asks',
        'Periodically writes a dump of all users’ settings, changed or not',
        'Rate-limits the gateways',
      ],
      answer: 2,
      explain: 'The control plane periodically dumps every user’s settings to a file store, and the data plane reads the whole dump on its own schedule, so the propagation work stays the same however many settings change.',
      facts: ['f26'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A server has very little control over how many requests it receives; the operating system's per-port connection queue rejects new connections once it is full, but typically, under extreme load, the server crawls to a halt before that limit as it runs out of memory, threads, sockets or files, so response times rise until the server becomes unavailable.", cite: "UDS p.279" },
    { id: 'f2', claim: "When a server operates at capacity, it should reject excess requests so it can dedicate its resources to the requests it is already processing; for example, a counter of concurrent requests, compared with a threshold approximating capacity, tells the server when it is overloaded.", cite: "UDS pp.279–280" },
    { id: 'f3', claim: "An overloaded server can reject incoming requests by failing fast with HTTP 503 (Service Unavailable); this is called load shedding.", cite: "UDS p.280" },
    { id: 'f4', claim: "A server does not have to reject arbitrary requests: with different priorities it could reject only low-priority ones, or it could reject the oldest requests first, because they will be the first to time out and be retried.", cite: "UDS p.280" },
    { id: 'f5', claim: "Rejecting a request does not fully shield the server from its cost: depending on the implementation it may still pay for opening a TLS connection and reading the request, so if load keeps increasing, the cost of rejecting requests eventually takes over and degrades the server.", cite: "UDS p.280" },
    { id: 'f6', claim: "Load shedding drops some proportion of traffic as the server approaches overload, to keep it from running out of RAM, failing health checks or serving with extremely high latency, while still doing as much useful work as it can.", cite: "SRE ch \"Addressing Cascading Failures\" § Load Shedding and Graceful Degradation" },
    { id: 'f7', claim: "One straightforward way to shed load is per-task throttling based on CPU, memory or queue length; for example, returning HTTP 503 to any incoming request when more than a given number of client requests are in flight.", cite: "SRE ch \"Addressing Cascading Failures\" § Load Shedding and Graceful Degradation" },
    { id: 'f8', claim: "Switching the queue from FIFO to LIFO, or using an algorithm such as CoDel, can reduce load by removing requests that are unlikely to be worth processing: if a search RPC has been queued for 10 seconds, the user has probably given up and refreshed, so answering the first request is wasted work; this strategy works well when combined with propagating RPC deadlines throughout the stack.", cite: "SRE ch \"Addressing Cascading Failures\" § Load Shedding and Graceful Degradation" },
    { id: 'f9', claim: "Queued requests consume memory and add latency: if the queue holds 10 times as many requests as there are threads and each request takes 100 ms on a thread, then when the queue is full a request takes 1.1 seconds to handle, most of it spent waiting in the queue.", cite: "SRE ch \"Addressing Cascading Failures\" § Queue Management" },
    { id: 'f10', claim: "For fairly steady traffic it is usually better to keep queues small relative to the thread pool (for example 50% or less) so the server rejects requests early, while systems with bursty traffic may do better with a queue sized from the threads in use, per-request processing time, and burst size and frequency.", cite: "SRE ch \"Addressing Cascading Failures\" § Queue Management" },
    { id: 'f11', claim: "Graceful degradation goes a step further than load shedding by reducing the work needed per request, for example searching only data in an in-memory cache instead of the full on-disk database, or using a less accurate but faster ranking algorithm when overloaded.", cite: "SRE ch \"Addressing Cascading Failures\" § Load Shedding and Graceful Degradation" },
    { id: 'f12', claim: "Graceful degradation should not trigger often; a code path that is rarely used often does not work, so it can be kept working by regularly running a small subset of servers near overload, and operators should be alerted when too many servers enter these modes.", cite: "SRE ch \"Addressing Cascading Failures\" § Load Shedding and Graceful Degradation" },
    { id: 'f13', claim: "Google's SRE book describes four criticality values for requests: CRITICAL_PLUS, CRITICAL, SHEDDABLE_PLUS (the default for batch jobs, which can retry minutes or hours later) and SHEDDABLE.", cite: "SRE ch \"Handling Overload\" § Criticality" },
    { id: 'f14', claim: "When a Google task is itself overloaded, it rejects requests of lower criticality sooner, and by default the outgoing requests made while handling a request use that request's criticality; the criticality is set close to the client and only overridden at specific points in the stack where it makes sense.", cite: "SRE ch \"Handling Overload\" § Criticality" },
    { id: 'f15', claim: "Google bases task-level overload protection on utilization signals local to the task, such as CPU rate or memory use; as utilization approaches configured thresholds, tasks start rejecting requests based on criticality, with higher thresholds for higher criticalities.", cite: "SRE ch \"Handling Overload\" § Utilization Signals" },
    { id: 'f16', claim: "The SRE book's goal for an individual task is that, if it is provisioned for a certain traffic rate, it keeps serving that rate without significant latency impact however much excess traffic arrives, and does not crash, up to somewhere above 2x or even 10x its provisioned rate.", cite: "SRE ch \"Handling Overload\" § Conclusions" },
    { id: 'f17', claim: "When clients don't expect a prompt response, load leveling puts a messaging channel between clients and the service; the channel decouples the load sent to the service from its capacity, so the service can process requests at its own pace.", cite: "UDS p.280" },
    { id: 'f18', claim: "Load leveling is well suited to short-lived spikes, which the channel smooths out, but if the service never catches up a large backlog builds up, with its own problems.", cite: "UDS p.280" },
    { id: 'f19', claim: "Load shedding and load leveling don't address an increase in load directly; they protect a service from overload, and to handle more load the service has to scale out, which is why these mechanisms are typically combined with autoscaling.", cite: "UDS p.281" },
    { id: 'f20', claim: "The SRE Workbook suggests setting thresholds so that a system autoscales before load shedding kicks in; otherwise it might shed traffic it could have served had it scaled up first.", cite: "SREW ch \"Managing Load\" § Combining Strategies to Manage Load" },
    { id: 'f21', claim: "In the SRE Workbook's fictional Dressy case, servers in region A shed requests once CPU reached a threshold, rejecting 10%, then 20%, then 50% of requests while CPU stayed constant, and the majority of requests to region A returned 503 errors; the utilization-aware load balancer read the errors as cheap requests, judged region A ten times more efficient, and sent it even more traffic while regions B and C sat nearly empty.", cite: "SREW ch \"Managing Load\" § Combining Strategies to Manage Load" },
    { id: 'f22', claim: "The Workbook's lesson is that load shedding and load balancing were never examined as one system: adding error handling to the load balancer, for example counting each error response as 120% CPU utilization (any number over 100 works), would have made region A look overloaded and spread requests to B and C.", cite: "SREW ch \"Managing Load\" § Combining Strategies to Manage Load" },
    { id: 'f23', claim: "When overload, configuration changes or faults force an application to behave differently from usual, it has multi-modal behavior; some modes can trigger rare bugs and make operators' mental model invalid, so as a rule of thumb the number of modes should be minimized.", cite: "UDS p.287" },
    { id: 'f24', claim: "Overload is a common reason for a system to change behavior, and ideally worst-case and average-case behavior should not differ; the constant work pattern aims for that by having the system do the same amount of work per unit time under high load as under average load.", cite: "UDS p.288" },
    { id: 'f25', claim: "In UDS's example, a control plane broadcasting every individual quota change to API gateways makes the data plane do work proportional to the number of changes, and a mass change, such as quotas changed for most users by a business decision, can flood every data-plane instance with update messages.", cite: "UDS p.288" },
    { id: 'f26', claim: "The constant-work fix is for the control plane to periodically dump all users' settings, changed or not, to a file in a scalable, highly available file store, and for data-plane instances to periodically read the whole dump and refresh their local view, so the same work happens no matter how many settings change.", cite: "UDS pp.288–289" },
    { id: 'f27', claim: "Periodically writing and reading a whole dump is simpler to implement correctly than sending only what changed, and it self-heals: a corrupted dump is fixed by the next one, and a faulty update can be reverted by creating a new dump.", cite: "UDS p.289" },
    { id: 'f28', claim: "Performing constant work is more expensive than doing only the necessary work, but it is often worth considering for the reliability and reduced complexity it brings.", cite: "UDS p.289" },
    { id: 'f29', claim: "Many Google services degrade under overload: Blogger serves read-only and disables comments, Web Search keeps serving with a reduced feature set, and DNS servers answer as many requests as they can but are designed not to crash under any amount of load.", cite: "BSRS ch10 § Graceful Degradation" },
    { id: 'f30', claim: "In the SRE Workbook's examples, a site that suddenly gets a five-fold increase in traffic would prefer to serve the requests it can, so it implements load shedding to drop excess traffic.", cite: "SREW ch \"Managing Load\" § Combining Strategies to Manage Load" },
    { id: 'f31', claim: "We can take constant work to the extreme by pre-allocating empty configuration slots for the maximum number of supported users, so the work required to propagate changes stays stable as the number of users grows.", cite: "UDS p.289" },
  ],
}

export default lesson
