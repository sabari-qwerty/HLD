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

// Order-flow processors follow FoSA's retail example (f7). The comment timings are FoSA's own example (f17).
const user = (extra: Partial<DNode> = {}) => node('user', 'user', 'Shopper', 1, 4, { state: 'active', ...extra })
const placement = (extra: Partial<DNode> = {}) => node('place', 'service', 'OrderPlacement', 4, 4, { state: 'active', ...extra })
const topic = (extra: Partial<DNode> = {}) => node('topic', 'topic', 'order-created', 7, 4, { ...extra })
const proc = (id: string, label: string, y: number, extra: Partial<DNode> = {}) => node(id, 'worker', label, 11, y, extra)
const processors = (extra: (id: string) => Partial<DNode> = () => ({})) => [
  proc('notify', 'Notification', 1, extra('notify')),
  proc('payment', 'Payment', 4, extra('payment')),
  proc('inventory', 'Inventory', 7, extra('inventory')),
]
const topicTo = (extra: (id: string) => Partial<DEdge> = () => ({})) =>
  ['notify', 'payment', 'inventory'].map((id) => edge(`t-${id}`, 'topic', id, { style: 'async', active: true, ...extra(id) }))

// Space-based scene: three processing units, a data pump and a database. Unit counts are illustrative.
const pu = (n: number, extra: Partial<DNode> = {}) =>
  node(`pu${n}`, 'server', `Processing unit ${n}`, 6, 1 + (n - 1) * 3, { state: 'active', sub: 'app + in-memory grid', ...extra })

const lesson: Lesson = {
  num: 75,
  slug: 'event-driven-space-based-architecture',
  title: 'Event-driven & space-based architecture',
  summary: 'Answer users fast and let work happen asynchronously: chain processors with a broker or steer them with a mediator, and when the database itself is the limit, keep the data in memory.',
  level: 'Advanced',
  minutes: 14,
  prereqs: ['message-queues', 'pub-sub-log-based-streaming'],
  learn: [
    'Responsiveness vs performance with async messaging',
    'Broker topology: processors react to events',
    'Mediator topology: one component owns the flow',
    'Space-based: in-memory grids instead of a central DB',
    'Data collisions and other costs of eventual consistency',
  ],
  steps: [
    step({
      id: 'slow-work',
      short: 'Slow work',
      kind: 'problem',
      title: 'Some work is just slow',
      body: [
        'In FoSA’s example, posting a product review comment runs several checks: bad words, grammar, and whether it is about the product at all. The comment service takes 3,000 ms of processing to do that.',
        'Some requests are plain lookups, like “show my orders for the last six months.” Others are **events** the system must react to, like a new bid in an auction or a new comment.',
      ],
      metrics: [metric('post', 'Comment work (FoSA example)', '3,000 ms', ['f17'])],
      facts: ['f2', 'f3', 'f17'],
      scene: scene(
        'A user posts a comment, and the comment service spends 3,000 ms of processing on three checks.',
        [
          node('user', 'user', 'Reviewer', 1, 4, { state: 'active' }),
          node('svc', 'service', 'Comment service', 6, 4, { state: 'slow', sub: 'words · grammar · topic' }),
          node('db', 'database', 'Comments', 11, 4),
        ],
        [edge('u-s', 'user', 'svc', { active: true, label: 'post comment' }), edge('s-db', 'svc', 'db')],
        [packet('u-s')],
        ['request'],
      ),
    }),
    step({
      id: 'sync-wait',
      short: 'Wait for everything',
      kind: 'naive',
      title: 'First try: make the user wait for all of it',
      body: [
        'Call the comment service with a normal synchronous REST call. 50 ms to get there, 3,000 ms of checks, 50 ms back.',
        'The user stares at a spinner for 3,100 ms: the 3,000 ms of processing plus the trip there and back. If all they need is “thanks, got it,” that wait buys them nothing.',
      ],
      metrics: [metric('wait', 'User waits (example)', '3,100 ms', ['f17'], true)],
      facts: ['f17', 'f18'],
      scene: scene(
        'The synchronous call holds the user for 50 + 3,000 + 50 ms before a response arrives.',
        [
          node('user', 'user', 'Reviewer', 1, 4, { state: 'slow', badge: 'waiting…' }),
          node('svc', 'service', 'Comment service', 6, 4, { state: 'slow', sub: '3,000 ms' }),
          node('db', 'database', 'Comments', 11, 4),
        ],
        [edge('u-s', 'user', 'svc', { active: true, bidirectional: true, label: '50 ms each way' }), edge('s-db', 'svc', 'db', { active: true })],
        [packet('u-s'), packet('s-db', { delayMs: 900 }), packet('u-s', { style: 'response', reverse: true, delayMs: 3000 })],
      ),
    }),
    step({
      id: 'async-ack',
      short: 'Acknowledge fast',
      kind: 'technique',
      title: 'Accept the event, process it later',
      body: [
        'Put a message queue in front. The user’s post becomes a message, and the reply is just an acknowledgement. In FoSA’s example, that takes 25 ms.',
        'Compare the two clocks. The acknowledgement now takes 25 ms instead of 3,100 ms. The processing still takes 3,000 ms, so the comment is posted 3,025 ms after it arrives. When the user needs nothing back yet, this improves **responsiveness** (telling them it was accepted), not **performance** (the end-to-end processing time).',
      ],
      callouts: [
        callout('warning', 'Where do errors go?', 'If the comment is rejected later, the user already got “thanks,” and the request path is gone. You need a separate response path, such as messaging the registered user about the problem. Error handling is the main issue with async messaging.', ['f19']),
      ],
      whatChanged: ['+ Message queue', 'Reply = acknowledgement'],
      metrics: [metric('wait', 'User waits (example)', '25 ms', ['f17'], true), metric('total', 'Time to post (example)', '3,025 ms', ['f17'])],
      facts: ['f1', 'f17', 'f18', 'f19'],
      scene: scene(
        'The user gets an acknowledgement right away while the comment waits in a queue for the slow service.',
        [
          node('user', 'user', 'Reviewer', 1, 4, { state: 'active', badge: 'got it ✓' }),
          node('q', 'queue', 'Comment queue', 5, 4, { state: 'new' }),
          node('svc', 'service', 'Comment service', 8, 4, { state: 'slow', sub: 'still 3,000 ms' }),
          node('db', 'database', 'Comments', 11, 4),
        ],
        [
          edge('u-q', 'user', 'q', { active: true, bidirectional: true, label: 'ack' }),
          edge('q-s', 'q', 'svc', { style: 'async', active: true }),
          edge('s-db', 'svc', 'db', { active: true }),
        ],
        [packet('u-q', { durationMs: 400 }), packet('u-q', { style: 'response', reverse: true, delayMs: 500, durationMs: 400 }), packet('q-s', { style: 'async', delayMs: 600 }), packet('s-db', { delayMs: 2200 })],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'broker',
      short: 'Broker topology',
      kind: 'technique',
      title: 'Broker topology: processors react to each other',
      body: [
        'Now an order. OrderPlacement saves it, returns an order ID, and publishes **order-created** to a topic. Notification, Payment and Inventory each react to it in parallel. Payment then publishes payment-applied or payment-denied.',
        'There is no boss. FoSA compares it to a relay race: once a processor passes the baton, it is done. Each processor can scale independently, and the topics act as a back-pressure point if one slows down.',
      ],
      callouts: [
        callout('good-to-know', 'Announce what you did', 'Publish an event even if no one listens yet. Later, a new processor can subscribe without changing any existing one.', ['f6']),
      ],
      whatChanged: ['+ Topic: order-created', '+ 3 independent processors'],
      facts: ['f4', 'f5', 'f6', 'f7', 'f8'],
      scene: scene(
        'OrderPlacement publishes order-created to a topic, and three subscribers each process it independently.',
        [user(), placement(), topic({ state: 'active' }), ...processors(() => ({ state: 'active' }))],
        [
          edge('u-p', 'user', 'place', { active: true, bidirectional: true, label: 'order ID' }),
          edge('p-t', 'place', 'topic', { style: 'async', active: true, label: 'publish' }),
          ...topicTo(),
        ],
        [
          packet('u-p'),
          packet('u-p', { style: 'response', reverse: true, delayMs: 900 }),
          packet('p-t', { style: 'async', delayMs: 900 }),
          packet('t-notify', { style: 'async', delayMs: 1800 }),
          packet('t-payment', { style: 'async', delayMs: 1800 }),
          packet('t-inventory', { style: 'async', delayMs: 1800 }),
        ],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'nobody-knows',
      short: 'Nobody is in charge',
      kind: 'break',
      title: 'Payment crashes, and nobody owns the order',
      body: [
        'In FoSA’s example, the Payment processor crashes before finishing. No mediator monitors the whole order, so no component owns end-to-end recovery and, as FoSA puts it, no one in the system is aware. The order stalls until some automated or manual intervention.',
        'Meanwhile Inventory has already decremented the count for the book, and Notification, which reacted in parallel, has emailed the customer. Replaying the original order event would repeat those completed effects, and no component owns the request’s state or knows where it left off. You can add monitoring, retries and explicit recovery state, but the broker topology does not give you them.',
      ],
      metrics: [metric('done', 'Is the order complete?', 'unknown')],
      facts: ['f7', 'f9', 'f10'],
      scene: scene(
        'Payment has failed while Inventory and Notification carry on as if the order were fine.',
        [user(), placement(), topic({ state: 'active' }), ...processors((id) => (id === 'payment' ? { state: 'failed', badge: 'crashed' } : { state: 'active', badge: 'carried on' }))],
        [
          edge('p-t', 'place', 'topic', { style: 'async', active: true }),
          ...topicTo((id) => (id === 'payment' ? { style: 'error', broken: true } : {})),
        ],
        [packet('t-payment', { style: 'error', dropAt: 0.7 }), packet('t-notify', { style: 'async' }), packet('t-inventory', { style: 'async' })],
        ['async', 'error'],
      ),
    }),
    step({
      id: 'mediator',
      short: 'Mediator topology',
      kind: 'technique',
      title: 'Mediator topology: one component owns the steps',
      body: [
        'Send the initiating event to an initiating event queue, read by an **event mediator**. It knows the steps and sends **commands** (“charge the card”, “fulfil the order”) to dedicated queues. Each processor usually reports back when done.',
        'Because the mediator holds the workflow state, it can handle errors. In FoSA’s example, if the card has expired, it knows the order cannot be fulfilled (step 3) until payment is applied, so it stops, records the state, and resumes at the start of step 3 once payment goes through.',
      ],
      callouts: [
        callout('key-idea', 'Events vs commands', 'In the broker topology, a processing event says something *happened* and can be ignored. In the mediator topology, it is a command that *must* be processed.', ['f15']),
        callout('good-to-know', 'Usually more than one', 'Most implementations run several mediators, usually one per domain or group of events, such as customer and order. That reduces the single point of failure.', ['f13']),
      ],
      whatChanged: ['+ Event mediator', 'Topic → point-to-point queues', 'Processors report back'],
      facts: ['f12', 'f13', 'f14', 'f15'],
      scene: scene(
        'The mediator reads the order from its queue, sends a command over Payment’s queue, gets a failure back, and saves its state: waiting for payment before fulfillment.',
        [
          user(),
          node('inq', 'queue', 'Order queue', 3, 4, { state: 'active' }),
          node('med', 'server', 'Order mediator', 6, 4, { state: 'active', badge: 'waiting for payment', sub: 'next: fulfillment' }),
          node('pq', 'queue', 'Payment queue', 9, 4, { state: 'active' }),
          node('state', 'database', 'Workflow state', 6, 8),
          ...processors((id) => (id === 'payment' ? { state: 'failed', badge: 'card expired' } : {})),
        ],
        [
          edge('u-q', 'user', 'inq', { active: true }),
          edge('q-m', 'inq', 'med', { style: 'async', active: true }),
          edge('m-notify', 'med', 'notify', { label: 'queue' }),
          edge('m-pq', 'med', 'pq', { style: 'async', active: true, label: 'charge card' }),
          edge('pq-payment', 'pq', 'payment', { style: 'async', active: true, bidirectional: true }),
          edge('m-inventory', 'med', 'inventory', { label: 'queue' }),
          edge('m-state', 'med', 'state', { active: true, label: 'save' }),
        ],
        [packet('u-q'), packet('q-m', { style: 'async', delayMs: 600 }), packet('m-pq', { style: 'async', delayMs: 1200 }), packet('pq-payment', { style: 'async', delayMs: 1800 }), packet('pq-payment', { style: 'error', reverse: true, delayMs: 2500 }), packet('m-state', { delayMs: 3200 })],
        ['request', 'async', 'error'],
      ),
    }),
    step({
      id: 'broker-vs-mediator',
      short: 'Broker vs mediator',
      kind: 'tradeoff',
      title: 'Control or speed: pick per workflow',
      body: [
        '**Broker:** highly decoupled, scalable, responsive and fault tolerant. But no component controls the whole workflow, so error handling, recovery and restart are hard, and data can become inconsistent.',
        '**Mediator:** workflow control, error handling, recoverability and better data consistency. But processors are more coupled, and the mediator must scale too and occasionally becomes a bottleneck.',
      ],
      callouts: [
        callout('key-idea', 'When to use events at all', 'FoSA recommends plain requests for well-structured, data-driven lookups that need certainty and control. Use events for action-based work that needs high responsiveness and scale.', ['f20']),
      ],
      facts: ['f11', 'f16', 'f20', 'f21'],
      scene: scene(
        'A broker topic fans out on the left; a mediator sends commands over queues on the right.',
        [
          node('topic', 'topic', 'Broker topic', 2, 2, { state: 'active', tag: 'speed' }),
          node('b1', 'worker', 'Processor', 1, 6),
          node('b2', 'worker', 'Processor', 4, 6),
          node('med', 'server', 'Mediator', 9, 2, { state: 'active', tag: 'control' }),
          node('m1', 'worker', 'Processor', 8, 6),
          node('m2', 'worker', 'Processor', 11, 6),
        ],
        [
          edge('t-b1', 'topic', 'b1', { style: 'async', active: true }),
          edge('t-b2', 'topic', 'b2', { style: 'async', active: true }),
          edge('m-m1', 'med', 'm1', { active: true, bidirectional: true, label: 'queue' }),
          edge('m-m2', 'med', 'm2', { active: true, bidirectional: true, label: 'queue' }),
        ],
        [packet('t-b1', { style: 'async' }), packet('t-b2', { style: 'async' }), packet('m-m1'), packet('m-m2', { delayMs: 900 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'db-wall',
      short: 'The database wall',
      kind: 'problem',
      title: 'A spike hits, and the database is the wall',
      body: [
        'Concert tickets go on sale. FoSA describes users usually spiking from several hundred to several thousand, possibly tens of thousands, all trying to buy at once.',
        'Add web servers and, in most cases, the bottleneck just moves to the application servers. Add those, and it usually moves to the database, which is the hardest part to scale. With heavy concurrent load, the database is usually the final limit.',
      ],
      metrics: [metric('users', 'Concurrent buyers', 'hundreds → thousands', ['f33'])],
      facts: ['f22', 'f33'],
      scene: scene(
        'Many web and app servers all funnel into one database, which is overloaded. Server counts are illustrative.',
        [
          node('lb', 'loadbalancer', 'Load balancer', 1, 4, { state: 'active' }),
          node('w1', 'server', 'Web', 4, 1, { state: 'active' }),
          node('w2', 'server', 'Web', 4, 4, { state: 'active' }),
          node('w3', 'server', 'Web', 4, 7, { state: 'active' }),
          node('a1', 'server', 'App', 7, 2, { state: 'active' }),
          node('a2', 'server', 'App', 7, 6, { state: 'active' }),
          node('db', 'database', 'Ticket DB', 11, 4, { state: 'failed', badge: 'bottleneck' }),
        ],
        [
          edge('lb-w1', 'lb', 'w1', { active: true }),
          edge('lb-w2', 'lb', 'w2', { active: true }),
          edge('lb-w3', 'lb', 'w3', { active: true }),
          edge('w1-a1', 'w1', 'a1', { active: true }),
          edge('w3-a2', 'w3', 'a2', { active: true }),
          edge('a1-db', 'a1', 'db', { style: 'error', active: true }),
          edge('a2-db', 'a2', 'db', { style: 'error', active: true }),
        ],
        [packet('lb-w1'), packet('lb-w3', { delayMs: 200 }), packet('w1-a1', { delayMs: 900 }), packet('a1-db', { style: 'error', delayMs: 1800, count: 3 }), packet('a2-db', { style: 'error', delayMs: 1900, count: 3 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'space-based',
      short: 'Keep data in memory',
      kind: 'technique',
      title: 'Space-based: take the database off the request path',
      body: [
        'Each **processing unit** holds the app code plus an **in-memory data grid** (for example Hazelcast). Units that share the same named grid replicate it to each other asynchronously, so any of them can serve a request for that data. FoSA says this usually completes in under 100 ms, but real latency depends on the network and distance, and replicas may briefly disagree.',
        'In normal processing, requests don’t wait on the database. A **data pump** (usually a message queue) carries each change to a **data writer**, which updates the database later. A deployment manager starts more units as load rises and stops them as it falls.',
      ],
      callouts: [
        callout('good-to-know', 'When is the database read?', 'Data readers load from the database only when every unit of a cache crashed or was redeployed, or to fetch archive data that is not in memory.', ['f29']),
      ],
      whatChanged: ['+ Processing units with in-memory grids', '+ Data pump and data writer', '− Database on the request path'],
      metrics: [metric('repl', 'Grid replication (FoSA guidance)', '< 100 ms (varies)', ['f27', 'f35'])],
      facts: ['f23', 'f24', 'f25', 'f26', 'f27', 'f28', 'f35'],
      scene: scene(
        'A messaging grid sends a request to unit 2, which replicates its update out to the other units with the same named grid, and a data pump updates the database in the background.',
        [
          node('mg', 'loadbalancer', 'Messaging grid', 2, 4, { state: 'active' }),
          pu(1),
          pu(2),
          pu(3),
          node('pump', 'queue', 'Data pump', 9, 4, { state: 'new' }),
          node('writer', 'worker', 'Data writer', 11, 7, { state: 'new' }),
          node('db', 'database', 'Ticket DB', 11, 1, { tag: 'off the hot path' }),
        ],
        [
          edge('mg-1', 'mg', 'pu1', { active: true }),
          edge('mg-2', 'mg', 'pu2', { active: true }),
          edge('mg-3', 'mg', 'pu3', { active: true }),
          edge('r12', 'pu1', 'pu2', { style: 'replication', active: true, bidirectional: true }),
          edge('r23', 'pu2', 'pu3', { style: 'replication', active: true, bidirectional: true }),
          edge('pu2-pump', 'pu2', 'pump', { style: 'async', active: true }),
          edge('pump-w', 'pump', 'writer', { style: 'async', active: true }),
          edge('w-db', 'writer', 'db', { style: 'async', active: true }),
        ],
        [
          packet('mg-2'),
          packet('r12', { style: 'replication', reverse: true, delayMs: 900 }),
          packet('r23', { style: 'replication', delayMs: 900 }),
          packet('pu2-pump', { style: 'async', delayMs: 1200 }),
          packet('pump-w', { style: 'async', delayMs: 2100 }),
          packet('w-db', { style: 'async', delayMs: 3000 }),
        ],
        ['request', 'replication', 'async'],
      ),
    }),
    step({
      id: 'collisions',
      short: 'Data collisions',
      kind: 'tradeoff',
      title: 'Two copies, one update window: data collisions',
      body: [
        'In FoSA’s example, blue widgets start at 500. Service A sells 10 and sets 490. Before that replicates, Service B sells 5 and sets 495. Replication then swaps the values. Both caches end up wrong: the real count is 485.',
        'FoSA estimates the risk from update rate, number of instances, cache size and replication latency. With 20 updates/s, 5 instances, 50,000 rows and 100 ms latency, that is about 14.4 collisions out of 72,000 updates an hour (0.02%).',
      ],
      callouts: [
        callout('warning', 'Pick the cache per data', 'Replicated caches are faster and more fault tolerant. FoSA’s distributed model keeps the data on a central cache server, which is more consistent but slower and a single point of failure unless mirrored. FoSA suggests it for inventory counts, and replicated caches for profiles and reference data. Even with one authoritative copy, concurrent stock sales still need an atomic decrement or reservation, not read-modify-write.', ['f32']),
      ],
      metrics: [
        metric('upd', 'Updates/hour (example)', '72,000', ['f31']),
        metric('coll', 'Collisions/hour (example)', '14.4', ['f31'], true),
      ],
      facts: ['f30', 'f31', 'f32', 'f36'],
      scene: scene(
        'Two processing units update the same inventory row during replication and overwrite each other.',
        [
          node('pu1', 'server', 'Service A', 2, 3, { state: 'failed', badge: '495 ✗', sub: 'set 490' }),
          node('pu2', 'server', 'Service B', 10, 3, { state: 'failed', badge: '490 ✗', sub: 'set 495' }),
          node('truth', 'note', 'Should be 485', 6, 7),
        ],
        [edge('r', 'pu1', 'pu2', { style: 'replication', active: true, bidirectional: true, label: 'replicating…' })],
        [packet('r', { style: 'replication' }), packet('r', { style: 'replication', reverse: true, delayMs: 200 })],
        ['replication'],
      ),
    }),
    step({
      id: 'cost-of-space',
      short: 'Price of elasticity',
      kind: 'case',
      title: 'Where space-based fits, and what it costs',
      body: [
        'It fits spiky, unpredictable loads such as concert ticketing and online auctions. The deployment manager can start many processing units shortly before tickets go on sale.',
        'FoSA rates it top for elasticity, scalability and performance, but very complicated. The database is only eventually consistent, testing at peak load is hard so most high-volume testing happens in production, and caching licences plus high resource use make it relatively expensive.',
      ],
      facts: ['f33', 'f34'],
      scene: scene(
        'Before a sale starts, the deployment manager adds processing units to meet the spike. Unit counts are illustrative.',
        [
          node('dm', 'server', 'Deployment manager', 2, 4, { state: 'active', sub: 'watches load' }),
          pu(1),
          pu(2, { state: 'new', badge: 'started' }),
          pu(3, { state: 'new', badge: 'started' }),
          node('db', 'database', 'Ticket DB', 11, 4, { sub: 'eventually consistent' }),
        ],
        [
          edge('dm-1', 'dm', 'pu1', { style: 'async' }),
          edge('dm-2', 'dm', 'pu2', { style: 'async', active: true, label: 'start' }),
          edge('dm-3', 'dm', 'pu3', { style: 'async', active: true }),
          edge('p-db', 'pu2', 'db', { style: 'async' }),
        ],
        [packet('dm-2', { style: 'async' }), packet('dm-3', { style: 'async', delayMs: 300 })],
        ['async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'React to events, and move the bottleneck',
      body: [
        'Event-driven systems answer quickly and do the work asynchronously. Use a **broker** when speed and decoupling matter, and a **mediator** when you need to control the workflow and recover from errors.',
        'When the database itself is the limit, **space-based** architecture keeps data in replicated memory grids and writes to the database through data pumps. You pay with eventual consistency for asynchronously propagated state, collisions to plan for, and a lot of complexity.',
      ],
      facts: ['f4', 'f8', 'f14', 'f18', 'f21', 'f24', 'f28', 'f30', 'f34'],
      scene: scene(
        'An event fans out through a topic to processors that each react independently.',
        [
          placement(),
          topic({ state: 'active' }),
          proc('payment', 'Payment', 2, { state: 'active' }),
          proc('inventory', 'Inventory', 6, { state: 'active' }),
        ],
        [
          edge('p-t', 'place', 'topic', { style: 'async', active: true }),
          edge('t-payment', 'topic', 'payment', { style: 'async', active: true }),
          edge('t-inventory', 'topic', 'inventory', { style: 'async', active: true }),
        ],
        [packet('p-t', { style: 'async' }), packet('t-payment', { style: 'async', delayMs: 900 }), packet('t-inventory', { style: 'async', delayMs: 900 })],
        ['async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'When the user only needs an acknowledgement, asynchronous events let them get it right away while slow work continues, improving responsiveness rather than performance.',
      'Decoupled processors can each scale on their own, and new ones can subscribe without changing old ones.',
      'Under extreme concurrent load the database is usually the last bottleneck; space-based architecture takes it off the request path.',
    ],
    when: [
      'Events: flexible, action-based work that needs high responsiveness and scale.',
      'Broker topology: relatively simple flows that need no central orchestration, where speed and decoupling matter most.',
      'Mediator topology: workflows that need error handling, recovery and restart.',
      'Space-based: variable, unpredictable spikes such as ticket sales or online auctions.',
    ],
    whenNot: [
      'Well-structured, data-driven lookups where you need certainty and control over the workflow: FoSA recommends the request-based model.',
      'Space-based, when you cannot accept eventual consistency or the cost and testing complexity.',
    ],
    how: [
      'Broker: processors publish what they did to topics, and others subscribe and react.',
      'Mediator: usually one mediator per domain or event group reads an initiating queue, sends commands to queues and keeps workflow state.',
      'Space-based: processing units with replicated in-memory grids; data pumps and writers update the database asynchronously.',
    ],
    tradeoffs: [
      'Broker: scalable and fault tolerant, but no component owns the whole workflow, so error handling and restart are hard.',
      'Mediator: control and recoverability, but more coupling and a mediator that must scale.',
      'Space-based: elastic and fast, but asynchronously replicated data is eventually consistent and collision-prone, and it is hard to test and relatively expensive.',
    ],
    facts: ['f4', 'f5', 'f6', 'f8', 'f9', 'f10', 'f11', 'f12', 'f13', 'f14', 'f15', 'f16', 'f18', 'f20', 'f21', 'f22', 'f23', 'f24', 'f28', 'f30', 'f33', 'f34'],
  },
  quiz: [
    {
      q: 'Moving the comment post onto a queue cut the user’s wait from 3,100 ms to 25 ms. What improved?',
      options: [
        'Performance: the comment now posts faster end to end',
        'Responsiveness: the user is told it was accepted, though processing still takes 3,000 ms',
        'Consistency: the comment is now guaranteed to be saved',
        'Nothing; the numbers are the same',
      ],
      answer: 1,
      explain: 'The acknowledgement now arrives in 25 ms, but the comment service still spends 3,000 ms processing in both versions. When the user needs only an acknowledgement, that is a responsiveness gain, not a performance gain.',
      facts: ['f17', 'f18'],
    },
    {
      q: 'In the broker topology the Payment processor crashes mid-order. What happens?',
      options: [
        'The broker retries the whole order automatically',
        'No one in the system is aware, and other processors carry on',
        'The mediator restarts the order from the payment step',
        'Inventory rolls back its update',
      ],
      answer: 1,
      explain: 'In FoSA’s example no mediator monitors the whole order, so no component owns end-to-end recovery. The order stalls until some automated or manual intervention, while other processors carry on.',
      facts: ['f9', 'f10'],
    },
    {
      q: 'Why can a space-based system serve requests without waiting on the database?',
      options: [
        'It uses a faster database',
        'Processing units keep the data they need in replicated in-memory grids and write to the database asynchronously',
        'It caches only static pages',
        'It shards the database across processing units',
      ],
      answer: 1,
      explain: 'Units sharing the same named grid hold that data in memory, and data pumps update the database later, so the database is off the request path. Replicas can briefly disagree.',
      facts: ['f24', 'f27', 'f28'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Event-driven architecture is a distributed asynchronous architecture style made up of decoupled event processing components that asynchronously receive and process events; it is used to produce highly scalable, high-performance applications.", cite: "FoSA p.148" },
    { id: 'f2', claim: "In the request-based model, a request orchestrator (typically a user interface, or an API layer) deterministically and synchronously directs a request to request processors; retrieving a customer's order history is FoSA's example of such a data-driven request.", cite: "FoSA p.148" },
    { id: 'f3', claim: "An event-based model reacts to a situation and takes action; FoSA's example is submitting a bid in an online auction, which the system must compare with other bids received at the same time.", cite: "FoSA p.148" },
    { id: 'f4', claim: "The two primary topologies of event-driven architecture are the mediator topology, commonly used when you need control over the workflow, and the broker topology, used when you need high responsiveness and dynamic control over event processing.", cite: "FoSA p.149" },
    { id: 'f5', claim: "The broker topology has no central mediator: an event processor accepts the initiating event, does its task, then asynchronously advertises what it did by publishing a processing event, and other processors react in a chain; it is useful for relatively simple event flows that need no central orchestration, and brokers usually use topics with publish-and-subscribe.", cite: "FoSA p.149" },
    { id: 'f6', claim: "In the broker topology it is good practice for each processor to advertise what it did even if no one is listening yet, so a new processor (for example one that analyzes sent emails) can be added later without changing the others.", cite: "FoSA pp.150–151" },
    { id: 'f7', claim: "In FoSA's retail example, OrderPlacement inserts the order, returns an order ID and publishes order-created; Notification, Payment and Inventory all react to it in parallel, and Payment publishes payment-applied or payment-denied.", cite: "FoSA pp.151–153" },
    { id: 'f8', claim: "FoSA compares the broker topology to a relay race: once a processor hands off the event it is no longer involved with it, each processor can scale independently, and topics provide a back-pressure point if a processor slows down.", cite: "FoSA p.153" },
    { id: 'f9', claim: "In FoSA's broker example no mediator monitors or controls the business transaction, so no one knows when it is complete; if the Payment processor crashes, no one in the system is aware of that crash, the process gets stuck without some automated or manual intervention, and other processors carry on as though everything is fine (Inventory still decrements the inventory).", cite: "FoSA p.153" },
    { id: 'f10', claim: "FoSA says the broker topology does not support restarting a business transaction: other actions have already been taken asynchronously, so the initiating event cannot simply be resubmitted, and no component owns the state of the original request or knows where it left off.", cite: "FoSA p.153" },
    { id: 'f11', claim: "FoSA lists the broker topology's advantages as highly decoupled processors, high scalability, responsiveness, performance and fault tolerance, and its disadvantages as workflow control, error handling, recoverability, restart capabilities and data inconsistency.", cite: "FoSA p.154" },
    { id: 'f12', claim: "In the mediator topology, the initiating event goes to an event queue and an event mediator, which knows the steps, sends processing events to dedicated channels (usually queues, point-to-point), and processors usually report back to the mediator.", cite: "FoSA p.154" },
    { id: 'f13', claim: "Most mediator implementations have multiple mediators, usually one per domain or group of events (for example customer and order), which reduces the single point of failure issue and increases throughput.", cite: "FoSA p.155" },
    { id: 'f14', claim: "Because the mediator controls the workflow, it can maintain event state and manage error handling, recoverability and restart; if a payment fails because a card expired, it can stop, record the state, and restart from where it left off once payment is applied.", cite: "FoSA p.162" },
    { id: 'f15', claim: "In the mediator topology processing events are commands (things that need to happen, such as place-order) that must be processed, while in the broker topology they are events (things that already happened) that can be ignored.", cite: "FoSA p.163" },
    { id: 'f16', claim: "FoSA lists the mediator topology's advantages as workflow control, error handling, recoverability, restart capabilities and better data consistency, and its disadvantages as more coupling of event processors, lower scalability, performance and fault tolerance, and difficulty modeling complex workflows; the mediator itself must scale and occasionally becomes a bottleneck, and the choice is workflow control and error handling versus high performance and scalability.", cite: "FoSA p.163" },
    { id: 'f17', claim: "In FoSA's example, the comment service takes 3,000 ms to post a product review comment because it runs a bad word checker, a grammar checker and a context checker; synchronously the user waits 50 ms + 3,000 ms + 50 ms = 3,100 ms, while with asynchronous messaging the user gets an acknowledgement in 25 ms although the comment still takes 3,025 ms to post (25 ms to receive the message plus 3,000 ms to post).", cite: "FoSA p.164" },
    { id: 'f18', claim: "When the user needs nothing back but an acknowledgement, FoSA asks why make them wait: responsiveness is about notifying the user that the action has been accepted and will be processed, while performance is about making the end-to-end process faster; the comment service takes 3,000 ms in both versions, so the asynchronous path improves responsiveness, not performance.", cite: "FoSA p.164" },
    { id: 'f19', claim: "On the asynchronous path the user has only an acknowledgement, so if the comment is later rejected there is no direct way back through that path; FoSA suggests a registered user could be sent a separate message about the problem, and says the main issue with asynchronous communication is error handling.", cite: "FoSA pp.164–165" },
    { id: 'f20', claim: "FoSA recommends the request-based model for well-structured, data-driven requests where certainty and control over the workflow are needed, and the event-based model for flexible, action-based events that need high responsiveness and scale.", cite: "FoSA p.173" },
    { id: 'f21', claim: "FoSA's table of event-driven model trade-offs (compared with the request-based model) lists only supporting eventual consistency, less control over processing flow, less certainty over the outcome of the event flow, and being difficult to test and debug.", cite: "FoSA pp.173–174" },
    { id: 'f22', claim: "In a typical web topology, scaling out web servers usually just moves the bottleneck to the application servers and then to the database, which is the hardest to scale; in a high-volume application with large concurrent load, the database is usually the final limiting factor.", cite: "FoSA p.177" },
    { id: 'f23', claim: "Space-based architecture is designed for high scalability, elasticity and concurrency, and suits applications with variable and unpredictable concurrent user volumes.", cite: "FoSA p.177" },
    { id: 'f24', claim: "Space-based architecture removes the central database as a synchronous constraint: application data is kept in replicated in-memory data grids in every active processing unit, and updates are sent asynchronously to the database, usually via messaging with persistent queues.", cite: "FoSA p.178" },
    { id: 'f25', claim: "Space-based architecture's components are processing units (application code plus an in-memory data grid, such as Hazelcast, Apache Ignite or Oracle Coherence), virtualized middleware, data pumps, data writers and data readers.", cite: "FoSA pp.178–179" },
    { id: 'f26', claim: "The virtualized middleware consists of a messaging grid (forwards requests to an available processing unit), the data grid, an optional processing grid (orchestrates requests that span processing units) and a deployment manager (starts and stops processing units as load changes).", cite: "FoSA pp.179–184" },
    { id: 'f27', claim: "Because the messaging grid can forward a request to any available processing unit, FoSA says each unit must contain the same data in its in-memory data grid; replication is asynchronous and very quick, usually completing in under 100 milliseconds, and data is synchronized between processing units that contain the same named data grid.", cite: "FoSA pp.180–181" },
    { id: 'f28', claim: "Data pumps are always asynchronous, giving eventual consistency between the in-memory cache and the database; they are usually implemented with messaging, which can support guaranteed delivery and FIFO message order and lets processing continue if the data writer is unavailable.", cite: "FoSA pp.184–185" },
    { id: 'f29', claim: "Data readers are invoked only when all instances of a named cache crash, when all are redeployed, or to retrieve archive data not in the cache; they read from the database and send data back through a reverse data pump.", cite: "FoSA p.187" },
    { id: 'f30', claim: "A data collision happens when two cache instances update the same data during replication; in FoSA's example, inventory of 500 is set to 490 by Service A and 495 by Service B, replication swaps them, and both end up wrong when the true count is 485.", cite: "FoSA p.189" },
    { id: 'f31', claim: "In FoSA's collision example (20 updates per second, 5 instances, 50,000 rows, 100 ms replication latency), there are 72,000 updates per hour and about 14.4 likely collisions per hour, or 0.02%.", cite: "FoSA pp.189–190" },
    { id: 'f32', claim: "Replicated caching is very fast and fault tolerant, but internal caches over 100 MB or very high update rates can cause problems; FoSA's distributed caching model holds the data on a central cache server accessed remotely, giving better consistency but lower performance and fault tolerance (mirroring helps fault tolerance but can lose data on failover). FoSA suggests a distributed cache for inventory counts and a replicated one for profiles or reference data.", cite: "FoSA pp.193–195" },
    { id: 'f33', claim: "FoSA says space-based architecture suits applications with high spikes in volume, such as online concert ticketing (when tickets go on sale, users usually spike from several hundred to several thousand, possibly tens of thousands) and online auctions.", cite: "FoSA p.196" },
    { id: 'f34', claim: "Space-based architecture maximizes elasticity, scalability and performance, but it is very complicated because of caching and eventual consistency with the database, testing at peak load is hard so most high-volume testing occurs in production, and it is relatively expensive.", cite: "FoSA pp.197–198" },
    { id: 'f35', claim: "Replication latency depends on factors such as the type of network and the physical distance between processing units, so it must be derived from measurements in production; FoSA calls 100 ms a good planning number when the actual value is not available.", cite: "FoSA p.190" },
    { id: 'f36', claim: "The lost update problem occurs when two clients concurrently read, modify and write back a value such as a counter; atomic update operations (for example UPDATE counters SET value = value + 1) avoid it and are usually the best choice where they apply.", cite: "DDIA p.256" },
  ],
}

export default lesson
