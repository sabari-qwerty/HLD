import type { DEdge, DiagramScene, DNode, Packet } from '@/content/schema/diagram'
import type { Callout, Lesson, Metric, Step } from '@/content/schema/lesson'

const node = (id: string, kind: DNode['kind'], label: string, x: number, y: number, extra: Partial<DNode> = {}): DNode =>
  ({ id, kind, label, x, y, state: 'idle', ...extra })
const edge = (id: string, from: string, to: string, extra: Partial<DEdge> = {}): DEdge =>
  ({ id, from, to, style: 'async', bidirectional: false, active: false, broken: false, ...extra })
const packet = (on: string, extra: Partial<Packet> = {}): Packet =>
  ({ edge: on, style: 'async', reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...extra })
const scene = (caption: string, nodes: DNode[], edges: DEdge[] = [], packets: Packet[] = [], legend: DiagramScene['legend'] = ['async']): DiagramScene =>
  ({ nodes, edges, packets, legend, caption })
const callout = (kind: Callout['kind'], title: string, body: string, facts: string[]): Callout =>
  ({ kind, title, body, facts })
const metric = (id: string, label: string, value: string, facts: string[] = [], emphasis = false): Metric =>
  ({ id, label, value, emphasis, illustrative: facts.length === 0, facts })
const step = (s: Pick<Step, 'id' | 'short' | 'kind' | 'title' | 'body' | 'scene' | 'facts'> & Partial<Step>): Step =>
  ({ callouts: [], whatChanged: [], metrics: [], ...s })

// The auction scenario and the Bid Capture / Tracking / Analytics / History services come from FoSA pp.26–28 (f3–f5).
// Partition counts, offsets and lag values are illustrative.
const producer = (extra: Partial<DNode> = {}) => node('bids', 'service', 'Bid Producer', 1, 4, { state: 'active', ...extra })
const consumerNames = ['Bid Capture', 'Bid Tracking', 'Bid Analytics', 'Bid History']
const consumer = (n: number, extra: Partial<DNode> = {}) =>
  node(`c${n}`, 'service', consumerNames[n], 10, 1 + n * 2, extra)
const queueFor = (n: number, extra: Partial<DNode> = {}) =>
  node(`q${n}`, 'queue', `Queue ${n + 1}`, 6, 1 + n * 2, extra)
const topic = (extra: Partial<DNode> = {}) => node('topic', 'topic', 'bids topic', 5, 4, { state: 'new', ...extra })
const partition = (n: number, extra: Partial<DNode> = {}) =>
  node(`p${n}`, 'topic', `Partition ${n}`, 5, 1 + n * 3, extra)

const lesson: Lesson = {
  num: 59,
  slug: 'pub-sub-log-based-streaming',
  title: 'Pub/sub & log-based streaming (Kafka-style)',
  summary: 'Broadcast one event to many services with a topic, then see why keeping messages in an append-only, partitioned log lets consumer groups scale out, keep order within each partition, and replay retained history.',
  level: 'Intermediate',
  minutes: 13,
  prereqs: ['message-queues', 'sharding'],
  learn: [
    'Point-to-point queues vs publish-subscribe topics',
    'How classic brokers drop history and can reorder',
    'An append-only log with offsets',
    'Partitions and consumer groups',
    'Replay, retention and consumer lag',
  ],
  steps: [
    step({
      id: 'one-event-many',
      short: 'One event, many uses',
      kind: 'problem',
      title: 'One bid, three services that need it',
      body: [
        'An online auction gets a new bid. The Bid Producer sends it to three services: Bid Capture, Bid Tracking and Bid Analytics.',
        'Each of them needs **its own copy** of every bid. In a point-to-point channel, each message is delivered to just one consumer instance, so one shared queue will not do.',
      ],
      facts: ['f1', 'f3'],
      scene: scene(
        'A bid producer has one bid event that three different services each need to receive.',
        [producer({ badge: 'new bid' }), ...[0, 1, 2].map((n) => consumer(n, { state: 'idle', tag: 'needs every bid' }))],
      ),
    }),
    step({
      id: 'queue-per-consumer',
      short: 'A queue per consumer',
      kind: 'naive',
      title: 'First try: one queue for each consumer',
      body: [
        'Give each service its own point-to-point queue. The producer connects to all three and writes every bid into each queue.',
        'It works. In this example each queue feeds one service, so every service gets every bid.',
      ],
      whatChanged: ['+ 3 queues', 'Producer writes every bid 3 times'],
      metrics: [metric('conns', 'Producer connections', '3', ['f3'])],
      facts: ['f1', 'f3'],
      scene: scene(
        'The bid producer connects to three separate queues, each feeding one service.',
        [producer(), ...[0, 1, 2].map((n) => queueFor(n, { state: 'active' })), ...[0, 1, 2].map((n) => consumer(n, { state: 'active' }))],
        [...[0, 1, 2].map((n) => edge(`b-q${n}`, 'bids', `q${n}`, { active: true })), ...[0, 1, 2].map((n) => edge(`q${n}-c${n}`, `q${n}`, `c${n}`, { active: true }))],
        [0, 1, 2].flatMap((n) => [packet(`b-q${n}`, { delayMs: n * 200 }), packet(`q${n}-c${n}`, { delayMs: 900 + n * 200 })]),
      ),
    }),
    step({
      id: 'new-consumer-change',
      short: 'Adding a reader hurts',
      kind: 'break',
      title: 'A new service means changing the producer',
      body: [
        'Product wants a **Bid History** service. Now you need a fourth queue, and the Bid Producer has to be modified to add a connection to it.',
        'The producer knows exactly who uses its data and how. Each new kind of reader means changing the producer.',
      ],
      metrics: [metric('conns', 'Producer connections', '4', ['f3', 'f4'])],
      facts: ['f3', 'f4'],
      scene: scene(
        'Adding a Bid History service needs a fourth queue and a change to the producer, which now has four connections.',
        [producer({ state: 'slow', badge: 'must be modified' }), ...[0, 1, 2].map((n) => queueFor(n, { state: 'active' })), queueFor(3, { state: 'new' }), ...[0, 1, 2].map((n) => consumer(n, { state: 'active' })), consumer(3, { state: 'new' })],
        [...[0, 1, 2, 3].map((n) => edge(`b-q${n}`, 'bids', `q${n}`, { active: n === 3 })), ...[0, 1, 2, 3].map((n) => edge(`q${n}-c${n}`, `q${n}`, `c${n}`))],
        [packet('b-q3')],
      ),
    }),
    step({
      id: 'topic-fanout',
      short: 'Publish to a topic',
      kind: 'technique',
      title: 'Publish once to a topic; subscribers each get a copy',
      body: [
        'Instead, the producer publishes each bid **once** to a **topic**. Each subscription gets its own copy of every bid. This is **publish-subscribe** (pub/sub), also called fan-out. (Workers that *share* one subscription split its messages between them instead.)',
        'Bid History just subscribes to the existing topic. The producer does not change and does not even know who is listening.',
      ],
      callouts: [
        callout('warning', 'Topics have costs too', 'In FoSA’s example anyone can access the bidding data on a topic, so it is easy to wiretap, while a queue’s data reaches only its consumer. Every subscriber must accept the same contract. And in that topic model you cannot monitor a per-consumer message count to auto-scale each one, though FoSA notes this depends on the technology.', ['f5']),
        callout('good-to-know', 'Notify, do not poll', 'Consumers could poll a database for new events, but for low-delay processing polling gets expensive when the store is not built for it: the more often you poll, the fewer polls find anything new. A broker notifies consumers when events arrive.', ['f6']),
      ],
      whatChanged: ['+ bids topic', 'Producer has one connection'],
      metrics: [metric('conns', 'Producer connections', '1', ['f3'])],
      facts: ['f2', 'f3', 'f4', 'f7'],
      scene: scene(
        'The producer publishes each bid once to a topic, and four subscribing services, including the new Bid History service, each receive a copy.',
        [producer(), topic({ x: 5 }), ...[0, 1, 2, 3].map((n) => consumer(n, { state: n === 3 ? 'new' : 'active' }))],
        [edge('b-t', 'bids', 'topic', { label: 'publish once', active: true }), ...[0, 1, 2, 3].map((n) => edge(`t-c${n}`, 'topic', `c${n}`, { active: true }))],
        [packet('b-t'), ...[0, 1, 2, 3].map((n) => packet(`t-c${n}`, { delayMs: 900 }))],
      ),
    }),
    step({
      id: 'gone-and-reordered',
      short: 'Deleted and reordered',
      kind: 'break',
      title: 'Classic brokers delete messages, and redelivery reorders them',
      body: [
        'A classic (JMS/AMQP-style) broker removes a message from a queue once a consumer of that queue acknowledges it. So a newly added consumer typically only sees bids from **now on**. Earlier bids are gone, and you cannot rerun the same consumer and expect the same result.',
        'Ordering can suffer too, when redelivery is combined with load balancing. Two analytics workers share one subscription. Worker 2 crashes while handling **m3**, so the broker redelivers m3 to worker 1, which has already moved on to **m4**. Worker 1 handles m4, m3, m5: out of order.',
      ],
      metrics: [metric('order', 'Processed order', 'm4, m3, m5', ['f9'], true)],
      facts: ['f8', 'f9', 'f10'],
      scene: scene(
        'An analytics worker crashes on message m3; the broker redelivers m3 to the other worker after m4, so messages are processed out of order.',
        [
          producer(),
          node('broker', 'queue', 'Classic broker', 5, 4, { state: 'active', sub: 'deletes on ack' }),
          node('w1', 'worker', 'Analytics 1', 10, 2, { state: 'active', badge: 'm4 → m3 → m5' }),
          node('w2', 'worker', 'Analytics 2', 10, 6, { state: 'failed', badge: 'crashed on m3' }),
        ],
        [
          edge('b-br', 'bids', 'broker', { active: true }),
          edge('br-w1', 'broker', 'w1', { active: true, label: 'm3 redelivered' }),
          edge('br-w2', 'broker', 'w2', { style: 'error', broken: true }),
        ],
        [packet('b-br'), packet('br-w2', { style: 'error', delayMs: 600, dropAt: 0.8 }), packet('br-w1', { delayMs: 1400, count: 2 })],
        ['async', 'error'],
      ),
    }),
    step({
      id: 'append-only-log',
      short: 'An append-only log',
      kind: 'technique',
      title: 'Keep messages in an append-only log',
      body: [
        'A **log-based broker** (Kafka-style) keeps messages instead of deleting them on delivery. The producer **appends** each message to the end of a log on disk. Each consumer reads the log **in order**, like `tail -f` on a file.',
        'Every message gets an increasing number, its **offset** (with partitions, offsets increase within each partition). Reading does not remove anything, so many consumers can read the same log independently. Fan-out comes for free.',
      ],
      callouts: [
        callout('key-idea', 'Track one number, not every message', 'Because a partition is consumed in order, every message below a consumer’s current offset has already been processed. The broker only needs to record consumer offsets periodically, instead of an acknowledgement per message.', ['f18']),
      ],
      whatChanged: ['Topic is now an append-only log', 'Each consumer keeps an offset'],
      facts: ['f11', 'f12', 'f14', 'f18'],
      scene: scene(
        'The producer appends bids to the end of a log; Bid Capture has read up to offset 9 and Bid History up to offset 4, each at its own pace. Offsets are illustrative.',
        [
          producer(),
          node('log', 'topic', 'bids log', 5, 4, { state: 'active', sub: 'offsets 0…9', badge: 'append →' }),
          consumer(0, { y: 2, state: 'active', tag: 'at offset 9' }),
          consumer(3, { y: 6, state: 'active', tag: 'at offset 4' }),
        ],
        [edge('b-log', 'bids', 'log', { label: 'append', active: true }), edge('log-c0', 'log', 'c0', { label: 'read in order', active: true }), edge('log-c3', 'log', 'c3', { label: 'read in order', active: true })],
        [packet('b-log'), packet('log-c0', { delayMs: 900 }), packet('log-c3', { delayMs: 1300, durationMs: 1400 })],
      ),
    }),
    step({
      id: 'partitions-groups',
      short: 'Partitions + groups',
      kind: 'technique',
      title: 'Split the log into partitions; give each worker whole partitions',
      body: [
        'One disk cannot take all the writes, so the topic is split into **partitions** on different machines. Each message goes to a partition chosen by its **partition key**, such as the auction ID.',
        'Messages are totally ordered **within** a partition, with no ordering across partitions. So bids for one auction stay in append order, as long as that auction ID keeps mapping to the same partition and the consumer processes them in order.',
        'To share the work, a **consumer group** assigns whole partitions to its workers. Each worker reads its partitions sequentially; to keep order end to end, only one consumer of the group reads a given partition.',
      ],
      callouts: [
        callout('good-to-know', 'Fast and durable', 'Kafka, Amazon Kinesis Streams and Twitter’s DistributedLog write every message to disk. DDIA reports they reach millions of messages per second in total by partitioning across machines, and get fault tolerance by replicating messages.', ['f13']),
      ],
      whatChanged: ['+ 3 partitions (an illustrative count)', 'Key: auction ID', '+ Consumer group of 3'],
      metrics: [metric('parts', 'Partitions', '3')],
      facts: ['f12', 'f13', 'f14', 'f24'],
      scene: scene(
        'Bids are routed by auction ID to three partitions; a consumer group of three analytics workers each reads one partition in order. The counts are illustrative.',
        [
          producer({ sub: 'key = auction ID' }),
          ...[0, 1, 2].map((n) => partition(n, { state: 'active' })),
          ...[0, 1, 2].map((n) => node(`g${n}`, 'worker', `Analytics ${n + 1}`, 10, 1 + n * 3, { state: 'active', tag: `reads P${n}` })),
        ],
        [...[0, 1, 2].map((n) => edge(`b-p${n}`, 'bids', `p${n}`, { active: true })), ...[0, 1, 2].map((n) => edge(`p${n}-g${n}`, `p${n}`, `g${n}`, { active: true }))],
        [0, 1, 2].flatMap((n) => [packet(`b-p${n}`, { delayMs: n * 300 }), packet(`p${n}-g${n}`, { delayMs: 900 + n * 300 })]),
      ),
    }),
    step({
      id: 'replay',
      short: 'Replay from an offset',
      kind: 'technique',
      title: 'Replay: rewind the offset and run again',
      body: [
        'Reading leaves the log unchanged. Besides whatever output the consumer writes, the only side effect is that its offset moves forward, and the consumer controls that offset.',
        'Found a bug in analytics? Start a copy of the consumer (an independent reader, such as a separate consumer group) from **yesterday’s offsets**, write its output to a different location, and reprocess the last day of bids. You can repeat this as often as you like, but only over segments the log still retains; deleted segments cannot be replayed.',
      ],
      callouts: [
        callout('warning', 'Failover can repeat work', 'If a worker dies, another one in the group takes its partitions from the last **saved** offset. Messages it handled after that save get processed again.', ['f19']),
      ],
      facts: ['f10', 'f14', 'f19', 'f20', 'f23'],
      scene: scene(
        'A copy of the analytics consumer starts reading partition 0 from yesterday’s offset and writes to a separate output, while the live consumer continues at the head. Offsets are illustrative.',
        [
          producer(),
          partition(0, { y: 4, state: 'active', sub: 'offsets 0…5000' }),
          node('live', 'worker', 'Analytics (live)', 10, 1, { state: 'active', tag: 'at 5000' }),
          node('copy', 'worker', 'Analytics v2', 10, 7, { state: 'new', tag: 'from yesterday: 3200' }),
          node('out', 'storage', 'New output', 7, 7, { state: 'new' }),
        ],
        [edge('b-p0', 'bids', 'p0', { active: true }), edge('p0-live', 'p0', 'live', { active: true }), edge('p0-copy', 'p0', 'copy', { label: 'replay', active: true }), edge('copy-out', 'copy', 'out', { style: 'request', active: true })],
        [packet('b-p0'), packet('p0-live', { delayMs: 900 }), packet('p0-copy', { delayMs: 300, count: 3, durationMs: 600 }), packet('copy-out', { style: 'request', delayMs: 1500 })],
        ['async', 'request'],
      ),
    }),
    step({
      id: 'partition-limits',
      short: 'Partition limits',
      kind: 'tradeoff',
      title: 'Partitions cap your parallelism',
      body: [
        'When whole partitions are assigned to workers and each one is read sequentially, a consumer group can use **at most as many workers as there are partitions**. With 3 partitions, a fourth worker in the same group sits idle.',
        'In that model a slow message also blocks the ones behind it in the same partition (**head-of-line blocking**).',
        'Separately, a partition can get so much traffic that its consumer cannot keep up. UDS notes the channel may then need rebalancing by adding partitions, which can degrade the broker while messages are shuffled.',
      ],
      callouts: [
        callout('key-idea', 'Pick the right broker style', 'Classic queues suit expensive messages you want to parallelize one by one, where order matters little. A log suits high throughput, fast-to-process messages, and cases where order matters.', ['f17']),
      ],
      metrics: [metric('idle', 'Workers idle', '1 of 4')],
      facts: ['f15', 'f16', 'f17', 'f25'],
      scene: scene(
        'Three partitions feed four workers, so one worker is idle; partition 1 has a slow message holding up everything behind it. Counts are illustrative.',
        [
          producer(),
          ...[0, 1, 2].map((n) => partition(n, { state: n === 1 ? 'slow' : 'active', badge: n === 1 ? 'stuck behind slow msg' : undefined })),
          ...[0, 1, 2].map((n) => node(`g${n}`, 'worker', `Analytics ${n + 1}`, 10, 1 + n * 3, { state: n === 1 ? 'slow' : 'active' })),
          node('g3', 'worker', 'Analytics 4', 8, 8, { state: 'dimmed', badge: 'no partition left' }),
        ],
        [...[0, 1, 2].map((n) => edge(`b-p${n}`, 'bids', `p${n}`, { active: true })), ...[0, 1, 2].map((n) => edge(`p${n}-g${n}`, `p${n}`, `g${n}`, { active: n !== 1 }))],
        [packet('b-p0'), packet('b-p1', { delayMs: 200 }), packet('b-p2', { delayMs: 400 }), packet('p0-g0', { delayMs: 900 }), packet('p2-g2', { delayMs: 1300 })],
      ),
    }),
    step({
      id: 'retention-lag',
      short: 'Retention and lag',
      kind: 'tradeoff',
      title: 'The log is big, but not infinite',
      body: [
        'To free disk space the log is cut into **segments**, and old segments get deleted or archived. It behaves like a huge ring buffer on disk.',
        'How big? DDIA’s back-of-the-envelope example: a 6 TB drive written flat out at 150 MB/s fills in about **11 hours**. Real deployments rarely use the full write bandwidth, so a log can typically keep **several days or even weeks** of messages. The real figure depends on disk capacity, write rate and configuration.',
        'A consumer that falls behind past a deleted segment misses messages. So watch each consumer’s **lag** behind the head and alert early. A lagging consumer only hurts itself, not the others.',
      ],
      metrics: [
        metric('fill', 'Drive fills in', '≈ 11 h', ['f21']),
        metric('keep', 'Possible retention', 'days to weeks', ['f21'], true),
      ],
      facts: ['f20', 'f21', 'f22'],
      scene: scene(
        'The oldest log segment is deleted; a fast consumer reads at the head while a lagging consumer is close to the deleted segment and raises an alert. Lag values are illustrative.',
        [
          producer(),
          node('old', 'storage', 'Old segment', 4, 1, { state: 'dimmed', badge: 'deleted' }),
          node('log', 'topic', 'bids log', 5, 4, { state: 'active', sub: 'recent segments' }),
          consumer(0, { y: 2, state: 'active', tag: 'lag: 0' }),
          consumer(2, { y: 6, state: 'slow', tag: 'lag: hours', badge: 'alert' }),
        ],
        [edge('b-log', 'bids', 'log', { active: true }), edge('log-old', 'log', 'old', { style: 'error', broken: true }), edge('log-c0', 'log', 'c0', { active: true }), edge('log-c2', 'log', 'c2', { active: true })],
        [packet('b-log'), packet('log-c0', { delayMs: 900 }), packet('log-c2', { delayMs: 900, durationMs: 2000 })],
        ['async', 'error'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Recap: topics and logs',
      body: [
        'A point-to-point queue delivers each message to one consumer instance; a topic gives every subscription a copy, so new subscribers need no producer change.',
        'A log-based broker appends messages, keeps them, and lets each consumer track its own offset per partition: fan-out, order within a partition, and replay of retained messages.',
        'Partitions cap a group’s parallelism, a slow message blocks its partition, and retention is finite, so watch consumer lag.',
      ],
      facts: ['f1', 'f3', 'f4', 'f12', 'f14', 'f15', 'f16', 'f20', 'f22', 'f23'],
      scene: scene(
        'The final design: bids are appended to a partitioned log, and independent consumer groups each read every partition at their own offsets.',
        [
          producer(),
          ...[0, 1, 2].map((n) => partition(n, { state: 'active' })),
          node('ga', 'worker', 'Analytics group', 10, 2, { state: 'active' }),
          node('gh', 'worker', 'History group', 10, 6, { state: 'active' }),
        ],
        [...[0, 1, 2].map((n) => edge(`b-p${n}`, 'bids', `p${n}`, { active: true })), ...[0, 1, 2].flatMap((n) => [edge(`p${n}-ga`, `p${n}`, 'ga', { active: true }), edge(`p${n}-gh`, `p${n}`, 'gh', { active: true })])],
        [packet('b-p0'), packet('b-p1', { delayMs: 300 }), packet('b-p2', { delayMs: 600 }), packet('p1-ga', { delayMs: 1200 }), packet('p1-gh', { delayMs: 1400 })],
      ),
    }),
  ],
  wwh: {
    why: [
      'Several services need every event; with a topic the producer publishes once and does not need to know who is listening.',
      'Classic brokers remove a queue’s messages after acknowledgement, so new consumers typically cannot see the past and the same consumer cannot be rerun; a log keeps messages.',
      'A partitioned log spreads throughput across machines and keeps messages totally ordered within each partition.',
    ],
    when: [
      'Broadcasting events to a group of independent services.',
      'High throughput of fast-to-process messages where order per key matters.',
      'When you want to replay or reprocess past events.',
    ],
    whenNot: [
      'When each message is expensive and you want to spread work message by message with little concern for order: a classic queue fits better.',
      'When each consumer must see only the data meant for it, or needs its own contract: a topic exposes the same data and contract to all subscribers.',
    ],
    how: [
      'Producers append messages to a topic split into partitions, routed by a partition key.',
      'Each message gets an offset within its partition; consumers read each partition in order and the broker records their offsets periodically.',
      'A consumer group assigns whole partitions to its workers; separate groups each read everything.',
      'Old segments are deleted after retention; monitor consumer lag.',
    ],
    tradeoffs: [
      'Parallelism is capped by the number of partitions.',
      'A slow message blocks its partition (head-of-line blocking).',
      'After a failover, messages since the last saved offset are processed again.',
      'Topics need one shared contract for every subscriber.',
    ],
    facts: ['f3', 'f4', 'f5', 'f10', 'f12', 'f13', 'f14', 'f15', 'f16', 'f17', 'f18', 'f19', 'f20', 'f22', 'f23', 'f24'],
  },
  quiz: [
    {
      q: 'You add a Bid History service. With a pub/sub topic, what has to change in the Bid Producer?',
      options: [
        'Add a new queue connection',
        'Nothing; Bid History subscribes to the existing topic',
        'Write each bid one more time',
        'Add the new service’s address',
      ],
      answer: 1,
      explain: 'A topic decouples the producer from its readers. A new subscriber joins without any change to the producer.',
      facts: ['f3', 'f4'],
    },
    {
      q: 'A topic has 4 partitions. One consumer group has 6 workers, and the broker assigns whole partitions to workers. At most how many of those workers get a partition?',
      options: ['6', '4', '1', '24'],
      answer: 1,
      explain: 'With whole-partition assignment, the number of workers in a group sharing the topic can be at most the number of partitions: 4. The other 2 sit idle.',
      facts: ['f14', 'f15'],
    },
    {
      q: 'You fixed a bug in a consumer and want to recompute yesterday’s results from a log-based broker. How?',
      options: [
        'Ask producers to resend yesterday’s messages',
        'It is impossible; messages are deleted when read',
        'Start a copy of the consumer from yesterday’s offsets and write to a new output',
        'Restore the broker from a backup',
      ],
      answer: 2,
      explain: 'Reading a log is non-destructive. The consumer controls its offset, so a copy can start from yesterday’s offsets and write to a new output, as long as those segments are still retained.',
      facts: ['f23', 'f20'],
    },
  ],
  sources: [
    { id: 'f1', claim: "In a point-to-point channel a message goes to exactly one consumer instance, while in a publish-subscribe channel every consumer instance receives a copy.", cite: "UDS p.237" },
    { id: 'f2', claim: "Broadcast messaging writes a message to a publish-subscribe channel to reach all consumers, and is generally used to tell a group of processes that some event has happened.", cite: "UDS p.238" },
    { id: 'f3', claim: "In FoSA's auction example the Bid Producer sends each bid to the Bid Capture, Bid Tracking and Bid Analytics services. With point-to-point queues the Bid Producer must connect to three separate queues, but with a topic it needs only one connection, and a new Bid History service could subscribe to the existing topic with no change to the system.", cite: "FoSA pp.26–28" },
    { id: 'f4', claim: "With queues, adding the Bid History service needs a new queue and a change to the Bid Producer; with a topic the producer does not know who uses the bids or how, so it is less coupled.", cite: "FoSA p.28" },
    { id: 'f5', claim: "Topic trade-offs in FoSA's example: with a topic anyone can access the bidding data, so it is easy to wiretap, while queue data reaches only its consumer; all services receiving the data must accept the same contract; and the topic model in the example does not support monitoring message counts to auto-scale each consumer, a trade-off FoSA calls technology specific (AMQP separates exchanges from queues).", cite: "FoSA p.28" },
    { id: 'f6', claim: "Consumers can poll a datastore for new events, but for continual processing with low delays polling becomes expensive if the datastore is not designed for it: the more often you poll, the lower the share of requests that return new events, so it is better to notify consumers when events appear.", cite: "DDIA p.449" },
    { id: 'f7', claim: "With multiple consumers, load balancing delivers each message to one consumer, while fan-out delivers every message to all consumers; the two combine when two groups each subscribe to a topic, so each group gets every message but only one node within a group receives it.", cite: "DDIA pp.452–453" },
    { id: 'f8', claim: "Brokers use acknowledgements: a consumer must tell the broker it has finished a message before the broker removes it, and if the connection closes or times out without an acknowledgement the broker delivers the message again to another consumer.", cite: "DDIA p.453" },
    { id: 'f9', claim: "Load balancing combined with redelivery reorders messages: in DDIA's example consumer 2 crashes on m3, which is redelivered to consumer 1, so consumer 1 processes m4, m3, m5, even though JMS and AMQP otherwise try to preserve order.", cite: "DDIA p.454" },
    { id: 'f10', claim: "In AMQP/JMS-style messaging, receiving is destructive if processing causes the message to be deleted from the broker, so you cannot rerun the same consumer and expect the same result, and a newly added consumer typically only receives messages sent after it registered.", cite: "DDIA p.455" },
    { id: 'f11', claim: "A log is an append-only sequence of records on disk; a log-based broker lets producers append to the end of the log and consumers read it sequentially, waiting for a notification when they reach the end, much like Unix tail -f.", cite: "DDIA p.455" },
    { id: 'f12', claim: "To go beyond the throughput of one disk the log is partitioned, partitions are hosted on different machines and grouped into a topic, and each message in a partition gets a monotonically increasing offset; messages are totally ordered within a partition, with no ordering across partitions.", cite: "DDIA p.455" },
    { id: 'f13', claim: "Kafka, Amazon Kinesis Streams and Twitter's DistributedLog are log-based brokers that write every message to disk; DDIA reports they reach throughput of millions of messages per second by partitioning across multiple machines, and fault tolerance by replicating messages.", cite: "DDIA p.455" },
    { id: 'f14', claim: "A log trivially supports fan-out, because several consumers read it independently; for load balancing the broker assigns whole partitions to the nodes of a consumer group, and each node reads its partitions sequentially.", cite: "DDIA p.456" },
    { id: 'f15', claim: "The number of nodes sharing the work of consuming a topic can be at most the number of partitions in that topic.", cite: "DDIA p.456" },
    { id: 'f16', claim: "If one message is slow to process, it holds up the messages after it in the same partition, a form of head-of-line blocking.", cite: "DDIA p.457" },
    { id: 'f17', claim: "JMS/AMQP-style brokers are preferable when messages are expensive to process, you want to parallelize message by message, and ordering matters little; log-based brokers work very well when throughput is high, each message is fast to process, and ordering is important.", cite: "DDIA p.457" },
    { id: 'f18', claim: "Because a partition is read sequentially, everything below a consumer's offset has been processed, so the broker only needs to record consumer offsets periodically instead of tracking an acknowledgement for each message, which helps throughput.", cite: "DDIA p.457" },
    { id: 'f19', claim: "If a consumer node fails, another node in its group takes over its partitions and starts at the last recorded offset, so messages it processed after that offset are processed a second time.", cite: "DDIA p.457" },
    { id: 'f20', claim: "The log is split into segments and old segments are deleted or archived, so a consumer that falls behind past a deleted segment misses messages; the log acts as a bounded buffer that discards old messages (a ring buffer), but on disk.", cite: "DDIA pp.457–458" },
    { id: 'f21', claim: "DDIA's back-of-the-envelope figure: a 6 TB drive written sequentially at 150 MB/s fills in about 11 hours, and since real deployments rarely use the full write bandwidth the log can usually keep days or even weeks of messages.", cite: "DDIA p.458" },
    { id: 'f22', claim: "You can monitor how far a consumer is behind the head of the log and alert on it; a consumer that falls too far behind only affects itself and does not disrupt other consumers.", cite: "DDIA p.458" },
    { id: 'f23', claim: "Consuming from a log is a read-only operation that does not change the log; besides the consumer's output, the only side effect is that its offset moves forward, and the consumer controls the offset, so you can start a copy of a consumer with yesterday's offsets, write its output to a different location, and reprocess the last day of messages as many times as you like.", cite: "DDIA p.458" },
    { id: 'f24', claim: "Kafka splits a channel into partitions and routes each message by its partition key; ordering within one partition is easy, but to keep order end to end only one consumer process may read from a partition.", cite: "UDS p.240" },
    { id: 'f25', claim: "A partition can get so hot that its consumer cannot keep up, and adding partitions to rebalance can degrade the broker while messages are shuffled; not guaranteeing order makes a broker much simpler to build.", cite: "UDS p.240" },
  ],
}

export default lesson
