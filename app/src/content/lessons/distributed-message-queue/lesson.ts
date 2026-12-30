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

// Broker, partition and consumer counts follow the book's figures (SDI2 ch20) where it gives them; otherwise they are illustrative.
const producer = (extra: Partial<DNode> = {}) => node('prod', 'client', 'Producer', 1, 4, { state: 'active', ...extra })
const broker = (n: number, y: number, extra: Partial<DNode> = {}) => node(`b${n}`, 'server', `Broker ${n}`, 6, y, extra)
const consumer = (n: number, y: number, extra: Partial<DNode> = {}) => node(`c${n}`, 'worker', `Consumer ${n}`, 11, y, extra)

const lesson: Lesson = {
  num: 107,
  slug: 'distributed-message-queue',
  title: 'Distributed message queue',
  summary: 'Design a Kafka-style queue: partitioned topics on brokers, an append-only log on disk, consumer groups, replication with in-sync replicas, and configurable delivery guarantees.',
  level: 'Advanced',
  minutes: 16,
  prereqs: ['message-queues', 'pub-sub-log-based-streaming', 'delivery-guarantees', 'dead-letter-queues', 'backpressure-bounded-queues'],
  learn: [
    'Split topics into partitions across brokers',
    'Store messages in an append-only log on disk',
    'Consumer groups, offsets and rebalancing',
    'Replicas, ISR and the ACK setting',
    'Map at-most / at-least / exactly-once to configs',
  ],
  steps: [
    step({
      id: 'scope',
      short: 'Scope the queue',
      kind: 'problem',
      title: 'A queue that also keeps history',
      body: [
        'Producers send messages, consumers read them. Lessons 58–62 covered why a queue decouples services. Here you build the queue itself.',
        'The book’s version asks for more than a classic queue: kilobyte-sized text messages, **kept for two weeks**, read again by different consumers, consumed **in the order they were produced**, with delivery guarantees you can configure. It must persist data on disk, replicate it, and absorb sudden surges.',
        'One spoiler: the design will keep that order **within each partition** of a topic, not across a whole topic. You will see what a partition is in a moment.',
      ],
      callouts: [
        callout('good-to-know', 'Queue or streaming platform?', 'Strictly, Kafka and Pulsar are event streaming platforms, but the two kinds of system are converging. Long retention and replay are streaming features, and they make the design more complicated.', ['f2']),
      ],
      metrics: [metric('retention', 'Retention (book scope)', '2 weeks', ['f3'], true)],
      facts: ['f1', 'f2', 'f3', 'f4', 'f7'],
      scene: scene(
        'A producer sends messages to the queue and a consumer reads them.',
        [producer(), node('q', 'queue', 'Message queue', 6, 4, { state: 'active', sub: 'keeps 2 weeks' }), consumer(1, 4, { state: 'active' })],
        [edge('p-q', 'prod', 'q', { label: 'produce', active: true }), edge('q-c', 'q', 'c1', { label: 'consume', active: true })],
        [packet('p-q', { count: 2 }), packet('q-c', { delayMs: 900, count: 2 })],
        ['request'],
      ),
    }),
    step({
      id: 'one-server-db',
      short: 'One server, one table',
      kind: 'naive',
      title: 'First try: one server writing rows to a database',
      body: [
        'Run one queue server. For each topic, make a table and insert every message as a row. Consumers select the rows they haven’t read yet.',
        'It works for a demo. Every message has a home, and a database already knows how to store things safely.',
      ],
      whatChanged: ['+ One queue server', '+ A database table per topic'],
      facts: ['f11'],
      scene: scene(
        'One queue server writes every message as a row in a database table.',
        [producer(), node('srv', 'server', 'Queue server', 5, 4, { state: 'active' }), node('db', 'database', 'Messages table', 9, 4, { sub: 'one row per message' }), consumer(1, 7)],
        [edge('p-s', 'prod', 'srv', { active: true }), edge('s-db', 'srv', 'db', { label: 'INSERT', active: true, bidirectional: true }), edge('s-c', 'srv', 'c1', { label: 'SELECT unread' })],
        [packet('p-s'), packet('s-db', { delayMs: 900 }), packet('s-c', { delayMs: 1800, style: 'response' })],
      ),
    }),
    step({
      id: 'db-bottleneck',
      short: 'Server and DB choke',
      kind: 'break',
      title: 'Heavy writes and heavy reads on one box',
      body: [
        'Queue traffic is write-heavy **and** read-heavy at the same time. It never updates or deletes, and it reads and writes mostly in sequence.',
        'A general-purpose database is hard to design for both heavy writes and heavy reads at large scale, so it could become the bottleneck: requests queue up and consumers fall behind. And when one topic grows too big for one server, there is nowhere to put the extra load.',
      ],
      facts: ['f6', 'f11'],
      scene: scene(
        'Producers flood the single server and the database slows down, so a backlog builds. The book only says the database could become a bottleneck; the dropped messages shown here are an illustrative worst case.',
        [producer({ badge: 'traffic surge' }), node('srv', 'server', 'Queue server', 5, 4, { state: 'failed', badge: 'one box' }), node('db', 'database', 'Messages table', 9, 4, { state: 'slow' }), consumer(1, 7, { state: 'slow' })],
        [edge('p-s', 'prod', 'srv', { active: true, style: 'error' }), edge('s-db', 'srv', 'db', { active: true, style: 'error' }), edge('s-c', 'srv', 'c1')],
        [packet('p-s', { count: 3, style: 'error', dropAt: 0.85 }), packet('s-db', { delayMs: 900, style: 'error', dropAt: 0.7 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'partitions',
      short: 'Partitions on brokers',
      kind: 'technique',
      title: 'Split each topic into partitions on many brokers',
      body: [
        'Divide a topic into **partitions**, like shards, and spread them across servers called **brokers**. To grow a topic, add partitions.',
        'Each partition is a first-in, first-out queue, so order holds **within** a partition. A message’s position in it is its **offset**. Messages with the same key, such as a user ID, go to the same partition, using hash(key) % numPartitions by default. Messages without a key go to a random partition.',
        'That per-key order only holds while the key-to-partition mapping stays the same. If you later add partitions, old messages stay where they are, but numPartitions changes, so new messages for the same key may land in a different partition and that key’s history is split.',
      ],
      callouts: [
        callout('key-idea', 'Order is per partition', 'There is no global order across a topic. If all of one user’s events must stay in order, give them the same key so they share a partition, and avoid changing the partition count for that topic.', ['f7', 'f16', 'f27']),
      ],
      whatChanged: ['+ Topic → partitions', '+ Brokers hold partitions', '+ Key → partition'],
      facts: ['f6', 'f7', 'f16', 'f27', 'f33'],
      scene: scene(
        'The producer hashes each message key to pick a partition. Topic A has two partitions on two brokers, as in the book’s Figure 5; the user keys are illustrative.',
        [producer({ sub: 'hash(key) % 2' }), broker(1, 2, { state: 'active', sub: 'topic A · partition 1' }), broker(2, 6, { state: 'active', sub: 'topic A · partition 2' }), consumer(1, 2), consumer(2, 6)],
        [
          edge('p-b1', 'prod', 'b1', { label: 'key = user 7', active: true }),
          edge('p-b2', 'prod', 'b2', { label: 'key = user 3', active: true }),
          edge('b1-c1', 'b1', 'c1'),
          edge('b2-c2', 'b2', 'c2'),
        ],
        [packet('p-b1'), packet('p-b2', { delayMs: 400 }), packet('b1-c1', { delayMs: 1200 }), packet('b2-c2', { delayMs: 1600 })],
        ['request'],
      ),
    }),
    step({
      id: 'wal',
      short: 'Append-only log',
      kind: 'technique',
      title: 'Store each partition as an append-only log',
      body: [
        'Instead of a database, write each partition to a plain **write-ahead log** file: new messages are only appended at the tail, with increasing offsets. Writes are sequential, and each reader scans forward in sequence too. Several consumers at different offsets can interleave their reads, but each one still moves forward through the file.',
        'A file cannot grow forever, so the log is split into **segments**. Only the active segment takes appends. Older segments only serve reads. Single messages are never updated or deleted, but whole old segments are truncated once they pass the retention or size limit.',
      ],
      callouts: [
        callout('good-to-know', 'Spinning disks are fine here', 'Disks are slow at random access, not sequential access. In sequential use, modern disks in RAID could comfortably reach several hundred MB/s, and modern operating systems aggressively cache disk data in free memory.', ['f14']),
        callout('key-idea', 'Batch everything', 'Producers, brokers and consumers all work in batches. That spreads the cost of each network round trip and gives the disk long sequential writes. Bigger batches mean more throughput but more latency.', ['f17']),
      ],
      whatChanged: ['− Database table', '+ Segmented WAL per partition', '+ Batching end to end'],
      metrics: [metric('disk', 'Sequential disk I/O (book)', 'several 100 MB/s', ['f14'], true)],
      facts: ['f12', 'f13', 'f14', 'f17'],
      scene: scene(
        'A broker appends a batch to the active segment of a partition log; older segments are read-only. Segment names are illustrative.',
        [
          producer({ badge: 'batch' }),
          broker(1, 4, { state: 'active', sub: 'partition 1' }),
          node('seg1', 'storage', 'Segment 1', 10, 1, { sub: 'read-only', state: 'dimmed' }),
          node('seg2', 'storage', 'Segment 2', 10, 4, { sub: 'read-only' }),
          node('seg3', 'storage', 'Segment 3', 10, 7, { sub: 'active · append', state: 'new' }),
        ],
        [
          edge('p-b', 'prod', 'b1', { label: 'batch of messages', active: true }),
          edge('b-s1', 'b1', 'seg1'),
          edge('b-s2', 'b1', 'seg2'),
          edge('b-s3', 'b1', 'seg3', { label: 'append at tail', active: true }),
        ],
        [packet('p-b'), packet('b-s3', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'consumer-groups',
      short: 'Consumer groups',
      kind: 'technique',
      title: 'Consumer groups: share the work, keep the order',
      body: [
        'A **consumer group** is a set of consumers that share a topic. Each group tracks its own offsets, so a billing group and an analytics group can read the same messages independently. That is publish-subscribe.',
        'If two consumers in a group read the same partition, its order can no longer be guaranteed. So inside one group, each partition is assigned to only one consumer **at a time**, which keeps the order within that partition. Put every consumer in one group and each message goes to just one consumer in it, which is point-to-point. One owner at a time does not mean exactly once, though: after a crash or rebalance, the next owner restarts from the last committed offset and can see some messages again. A consumer beyond the partition count gets no data. The book allocates enough partitions up front, so handling more load just means adding consumers.',
      ],
      callouts: [
        callout('key-idea', 'Pull, not push', 'Consumers **pull** messages starting just after their last committed offset. They control their own pace, can catch up after a backlog, and can batch. Idle pulling wastes resources, so many queues use long polling. Most message queues choose pull.', ['f19', 'f22']),
      ],
      whatChanged: ['+ Consumer groups', '+ Per-group offsets in state storage', '+ Pull model'],
      facts: ['f5', 'f8', 'f9', 'f19', 'f20', 'f22'],
      scene: scene(
        'Two groups read the same topic. In group 1, each partition goes to one consumer. Group 2 reads both partitions with one consumer. Billing A’s last consumed offset is 6, as in Figure 21, so it fetches from 7. Group membership is illustrative.',
        [
          broker(1, 2, { sub: 'partition 1', state: 'active' }),
          broker(2, 6, { sub: 'partition 2', state: 'active' }),
          node('ca', 'worker', 'Billing A', 11, 1, { tag: 'group 1' }),
          node('cb', 'worker', 'Billing B', 11, 4, { tag: 'group 1' }),
          node('cc', 'worker', 'Analytics', 11, 7, { tag: 'group 2' }),
          node('state', 'database', 'State storage', 2, 4, { sub: 'offsets per group' }),
        ],
        [
          edge('b1-a', 'b1', 'ca', { label: 'last = 6 · fetch from 7', active: true }),
          edge('b2-b', 'b2', 'cb', { active: true }),
          edge('b1-c', 'b1', 'cc', { active: true }),
          edge('b2-c', 'b2', 'cc', { active: true }),
          edge('s-b1', 'state', 'b1', { style: 'async' }),
          edge('s-b2', 'state', 'b2', { style: 'async' }),
        ],
        [packet('b1-a', { style: 'response' }), packet('b2-b', { style: 'response', delayMs: 300 }), packet('b1-c', { style: 'response', delayMs: 600 }), packet('b2-c', { style: 'response', delayMs: 900 })],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'rebalance',
      short: 'Consumer crash',
      kind: 'case',
      title: 'A consumer crashes: rebalance',
      body: [
        'Each group has a **coordinator** broker, found by hashing the group name. Consumers send it heartbeats. If one stays silent past a set timeout, the coordinator marks it dead.',
        'Then it triggers a **rebalance**. The group’s elected leader makes a new plan for which consumer reads which partition. The surviving consumer reads the **last consumed offset** for that partition from state storage and continues from the next message. Any work the dead consumer did after its last commit is not recorded, so those messages are delivered again.',
      ],
      whatChanged: ['+ Group coordinator', '+ Heartbeats and rebalancing'],
      facts: ['f20', 'f21', 'f22'],
      scene: scene(
        'Consumer A stops sending heartbeats. The coordinator rebalances, and consumer B takes over both partitions, continuing after the stored offsets. The book’s Figure 20 uses four partitions; two are shown here for simplicity.',
        [
          node('coord', 'server', 'Coordinator', 6, 1, { sub: 'broker for group 1', state: 'active' }),
          broker(1, 4, { sub: 'partition 1' }),
          broker(2, 7, { sub: 'partition 2' }),
          node('ca', 'worker', 'Consumer A', 11, 2, { state: 'failed', badge: 'no heartbeat' }),
          node('cb', 'worker', 'Consumer B', 11, 6, { state: 'active', badge: 'now reads 1 + 2' }),
        ],
        [
          edge('a-co', 'ca', 'coord', { label: 'heartbeat', broken: true, style: 'error' }),
          edge('b-co', 'cb', 'coord', { label: 'rejoin', active: true, bidirectional: true }),
          edge('b1-b', 'b1', 'cb', { active: true }),
          edge('b2-b', 'b2', 'cb', { active: true }),
        ],
        [packet('a-co', { style: 'error', dropAt: 0.4 }), packet('b-co', { delayMs: 900 }), packet('b1-b', { style: 'response', delayMs: 1800 }), packet('b2-b', { style: 'response', delayMs: 2100 })],
        ['request', 'response', 'error'],
      ),
    }),
    step({
      id: 'replication',
      short: 'Replicas and ISR',
      kind: 'technique',
      title: 'Replicate each partition; track who is in sync',
      body: [
        'Disks fail, so in the book’s example each partition has **3 replicas** on different brokers. Producers write only to the **leader**. Followers pull from the leader.',
        'Replicas that are caught up within the configured lag are **in-sync replicas (ISR)**, and the leader always counts as one. A message is committed once every ISR has it. A follower that falls behind drops out of the ISR until it catches up. Waiting on every replica would let one slow replica make the whole partition slow or unavailable, so the ISR is the book’s trade-off between performance and durability.',
      ],
      callouts: [
        callout('warning', 'Spread the replicas', 'If every replica of a partition is lost, that partition’s data is gone for good. Keep replicas on different nodes. Copies in other data centers are safer but add much more latency and cost.', ['f26', 'f32']),
      ],
      whatChanged: ['+ 3 replicas per partition (book example)', '+ Leader / followers', '+ ISR list'],
      metrics: [metric('replicas', 'Replicas per partition (book)', '3', ['f23'], true)],
      facts: ['f23', 'f24', 'f26', 'f32'],
      scene: scene(
        'The producer writes to the leader on broker 1. Broker 2’s follower is in sync; broker 3’s follower is lagging and out of the ISR. Committed offset 13 is borrowed from the book’s Figure 24, which shows four replicas; this three-replica version is illustrative.',
        [
          producer(),
          broker(1, 4, { state: 'active', sub: 'leader', badge: 'committed = 13' }),
          node('f2', 'replica', 'Broker 2', 10, 2, { state: 'active', sub: 'follower · in ISR' }),
          node('f3', 'replica', 'Broker 3', 10, 6, { state: 'slow', sub: 'follower · lagging' }),
        ],
        [
          edge('p-b1', 'prod', 'b1', { label: 'produce', active: true }),
          edge('f2-b1', 'f2', 'b1', { style: 'replication', label: 'fetch', active: true, bidirectional: true }),
          edge('f3-b1', 'f3', 'b1', { style: 'replication', label: 'not caught up' }),
        ],
        [packet('p-b1'), packet('f2-b1', { style: 'replication', reverse: true, delayMs: 900 }), packet('f3-b1', { style: 'replication', reverse: true, delayMs: 1200, durationMs: 2400 })],
        ['request', 'replication'],
      ),
    }),
    step({
      id: 'acks',
      short: 'ACK=0 / 1 / all',
      kind: 'tradeoff',
      title: 'How long should the producer wait?',
      body: [
        '**ACK=all:** wait until every ISR has the message. Of the three settings, this is the slowest and gives the strongest durability. But the ISR can shrink, even down to just the leader, so also set a **minimum number of ISRs** a message must reach before it counts as committed. Higher is safer but slower. A message stays safe only while at least one in-sync copy survives and the new leader is chosen from in-sync replicas.',
        '**ACK=1:** wait only for the leader to persist it. Here persist means the leader has stored it in its own log, not that followers have it. It is faster, but if the leader dies right after acknowledging and before followers copy it, the message is lost. **ACK=0:** don’t wait and never retry. This has the lowest latency and can lose messages, which may be fine for metrics or logs.',
      ],
      metrics: [
        metric('all', 'ACK=all', 'most durable of 3, slow', ['f25']),
        metric('one', 'ACK=1', 'leader only', ['f25']),
        metric('zero', 'ACK=0', 'fast, lossy', ['f25'], true),
      ],
      facts: ['f24', 'f25', 'f31'],
      scene: scene(
        'With ACK=all, the acknowledgement returns only after the in-sync follower has fetched the message.',
        [
          producer({ badge: 'ACK=all' }),
          broker(1, 4, { state: 'active', sub: 'leader' }),
          node('f2', 'replica', 'Broker 2', 10, 2, { state: 'active', sub: 'in ISR' }),
          node('f3', 'replica', 'Broker 3', 10, 6, { state: 'dimmed', sub: 'not in ISR' }),
        ],
        [
          edge('p-b1', 'prod', 'b1', { active: true, bidirectional: true }),
          edge('f2-b1', 'f2', 'b1', { style: 'replication', active: true }),
          edge('f3-b1', 'f3', 'b1', { style: 'replication' }),
        ],
        [
          packet('p-b1'),
          packet('f2-b1', { style: 'replication', reverse: true, delayMs: 900 }),
          packet('p-b1', { style: 'response', reverse: true, delayMs: 1800 }),
        ],
        ['request', 'response', 'replication'],
      ),
    }),
    step({
      id: 'delivery',
      short: 'Delivery semantics',
      kind: 'technique',
      title: 'Pick a delivery guarantee per use case',
      body: [
        '**At-most once:** ACK=0, no retries, and the consumer commits its offset **before** processing. Messages may be lost but never repeat, which suits monitoring metrics.',
        '**At-least once:** ACK=1 or all, retry on failure, and commit **after** processing. The goal is that no message is lost, but that only holds while the broker keeps the message: with ACK=1 a leader crash before replication can still lose it, so use ACK=all for the stronger promise. Duplicates can appear at both ends: a producer retry can write a message to the broker twice, and a crash between processing and committing replays it to the consumer.',
        'So consumers should deduplicate. Give each message a **unique ID** (separate from the partitioning key, which many messages share) and let the database reject a second write with the same ID. **Exactly once** is the hardest and costliest. Keep it for payments and trading, where duplicates are unacceptable and the downstream service cannot make repeated writes harmless (idempotent).',
      ],
      callouts: [
        callout('key-idea', 'It is all about ordering two steps', 'Commit first, process second: you may lose a message. Process first, commit second: you may see it twice. See lesson 60 for the details.', ['f20', 'f28', 'f29']),
      ],
      facts: ['f25', 'f28', 'f29', 'f30'],
      scene: scene(
        'The consumer processes a message and then commits its offset. A crash between the two would replay the message (at-least once).',
        [
          broker(1, 4, { sub: 'partition 1', state: 'active' }),
          consumer(1, 4, { state: 'active', x: 6, y: 7, badge: 'process, then commit' }),
          node('state', 'database', 'State storage', 11, 4, { sub: 'last offset' }),
          node('db', 'database', 'Payments DB', 11, 7, { sub: 'unique message ID dedupes' }),
        ],
        [
          edge('b-c', 'b1', 'c1', { label: 'fetch', active: true }),
          edge('c-db', 'c1', 'db', { label: '① process', active: true }),
          edge('c-s', 'c1', 'state', { label: '② commit offset', active: true }),
        ],
        [packet('b-c', { style: 'response' }), packet('c-db', { delayMs: 900 }), packet('c-s', { delayMs: 1800 })],
      ),
    }),
    step({
      id: 'scale-ops',
      short: 'Add brokers safely',
      kind: 'case',
      title: 'Growing the cluster without losing data',
      body: [
        '**Adding a broker:** the controller temporarily allows an extra replica. The new broker copies from the leader, and only after it catches up is the old replica removed. This avoids data loss while adding brokers.',
        '**Adding a partition** needs no migration: old messages stay where they are, and new ones spread over all partitions. **Removing one** is slower. It keeps serving consumers until its retention period ends, and only then do groups rebalance.',
      ],
      whatChanged: ['+ Temporary extra replica during moves'],
      facts: ['f26', 'f27'],
      scene: scene(
        'A new broker 4 copies partition 2 from its leader. Broker 1’s replica of partition 2 is removed only after broker 4 catches up, as in the book’s Figure 29.',
        [
          node('b2', 'server', 'Broker 2', 2, 4, { state: 'active', sub: 'leader · partition 2' }),
          node('b1', 'replica', 'Broker 1', 7, 1, { state: 'dimmed', sub: 'old replica · remove after' }),
          node('b3', 'replica', 'Broker 3', 7, 4, { sub: 'follower' }),
          node('b4', 'replica', 'Broker 4', 7, 7, { state: 'new', sub: 'catching up' }),
          node('ctrl', 'service', 'Controller', 11, 4, { sub: 'replica plan' }),
        ],
        [
          edge('b4-b2', 'b4', 'b2', { style: 'replication', active: true, label: 'copy' }),
          edge('b3-b2', 'b3', 'b2', { style: 'replication' }),
          edge('b1-b2', 'b1', 'b2', { style: 'replication' }),
          edge('c-b4', 'ctrl', 'b4', { style: 'async', label: 'new plan (2,3,4)' }),
        ],
        [packet('c-b4', { style: 'async' }), packet('b4-b2', { style: 'replication', reverse: true, delayMs: 900, count: 3 })],
        ['replication', 'async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'The whole design',
      body: [
        'Topics are split into **partitions** on **brokers**, and each partition is an **append-only log** of segments. Producers batch messages and route them by key in the client library. Consumers in **groups** pull from their last consumed offsets.',
        'Each partition has a leader and followers. The **ISR** and the **ACK** setting trade durability for latency. Following the book’s Figure 22, ZooKeeper holds the metadata and the consumer state (offsets), tracks live brokers and elects the controller, so the brokers only store messages.',
      ],
      facts: ['f6', 'f8', 'f10', 'f12', 'f13', 'f16', 'f17', 'f18', 'f19', 'f22', 'f23', 'f24', 'f25', 'f34'],
      scene: scene(
        'The final design, as in Figure 22: producers, brokers that store only message logs, consumer groups, and ZooKeeper holding metadata, consumer state and coordination.',
        [
          producer({ sub: 'buffer + routing' }),
          broker(1, 2, { state: 'active', sub: 'message logs · leaders + followers' }),
          broker(2, 6, { state: 'active', sub: 'message logs · leaders + followers' }),
          node('coord', 'service', 'ZooKeeper', 6, 0, { sub: 'metadata · state · coordination' }),
          node('grp', 'worker', 'Consumer groups', 11, 4, { state: 'active' }),
        ],
        [
          edge('p-b1', 'prod', 'b1', { active: true }),
          edge('p-b2', 'prod', 'b2', { active: true }),
          edge('b1-g', 'b1', 'grp', { active: true }),
          edge('b2-g', 'b2', 'grp', { active: true }),
          edge('b1-b2', 'b1', 'b2', { style: 'replication', bidirectional: true }),
          edge('co-b1', 'coord', 'b1', { style: 'async' }),
          edge('co-g', 'coord', 'grp', { style: 'async', label: 'offsets' }),
        ],
        [packet('p-b1'), packet('p-b2', { delayMs: 300 }), packet('b1-g', { delayMs: 1200, style: 'response' }), packet('b2-g', { delayMs: 1500, style: 'response' })],
        ['request', 'response', 'replication', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Decouple producers from consumers so each can change and scale on its own.',
      'Partitions spread one topic across brokers, so capacity grows by adding partitions.',
      'A sequential append-only log fits the write-heavy, read-heavy, no-update traffic better than a general database.',
    ],
    when: [
      'Many producers and consumers need the same stream, sometimes more than once (replay, retention).',
      'Per-key ordering matters, such as all events for one user in order.',
      'Throughput or latency must be tunable per use case, from log aggregation to classic work queues.',
    ],
    whenNot: [
      'If you only need a traditional queue (no retention, no ordering, no replay), the design gets much simpler.',
      'Exactly-once delivery is costly; don’t default to it when at-least once plus deduplication will do.',
    ],
    how: [
      'Partition each topic; route by hash(key) % numPartitions in the producer client library, not a separate routing layer.',
      'Persist partitions as segmented WAL files and batch everywhere.',
      'Use consumer groups where each partition has one consumer at a time, and keep offsets in state storage.',
      'Replicate partitions, track the ISR, and let producers choose ACK=0, 1 or all.',
    ],
    tradeoffs: [
      'Bigger batches: more throughput, more latency.',
      'ACK=all: the most durable of the three settings, as long as enough in-sync replicas (a minimum ISR count) hold each message, but you wait for the slowest one.',
      'Order is only per partition (and per key only while the partition count stays fixed), and adding consumers beyond the partition count does not help.',
    ],
    facts: ['f1', 'f2', 'f3', 'f4', 'f6', 'f7', 'f8', 'f11', 'f12', 'f13', 'f16', 'f17', 'f18', 'f22', 'f24', 'f25', 'f27', 'f29', 'f30', 'f31'],
  },
  quiz: [
    {
      q: 'A consumer group has 4 consumers reading a topic with 3 partitions. What happens?',
      options: [
        'All 4 share every partition, so throughput rises',
        'One consumer gets no data, because each partition goes to only one consumer in a group',
        'The topic automatically gains a 4th partition',
        'Messages are delivered twice',
      ],
      answer: 1,
      explain: 'Two consumers reading one partition could no longer guarantee its order, so a partition is assigned to only one consumer in a group at a time. When there are more consumers than partitions, the extra consumer sits idle.',
      facts: ['f8'],
    },
    {
      q: 'With ACK=1, when can an acknowledged message still be lost?',
      options: [
        'Never; ACK=1 is fully durable',
        'If the leader fails after acknowledging but before followers replicate it',
        'Only if the consumer crashes',
        'Whenever a follower is in the ISR',
      ],
      answer: 1,
      explain: 'ACK=1 waits only for the leader to store the message in its own log. If the leader dies before followers copy it, the message is gone. ACK=all with a sensible minimum ISR count closes most of that gap.',
      facts: ['f25', 'f31'],
    },
    {
      q: 'Why does the book store messages in an append-only log instead of a database?',
      options: [
        'Databases cannot store text',
        'Queue traffic is heavy sequential writes and reads with no updates, which a log handles well and a database struggles to do at scale',
        'Logs support SQL joins',
        'Logs never need disk space',
      ],
      answer: 1,
      explain: 'A database is hard to design for both heavy writes and heavy reads at large scale, so it could become a bottleneck. A WAL appends at the tail and each reader scans forward, which plays to the strengths of disks and the OS cache.',
      facts: ['f11', 'f12', 'f14'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Message queues bring decoupling (components can be updated independently), improved scalability (producers and consumers scale independently, for example adding consumers at peak hours), and better performance through asynchronous communication.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f2', claim: "Strictly speaking, Kafka and Pulsar are event streaming platforms rather than message queues, but the features are converging; the book's design adds streaming-platform features such as long data retention and repeated consumption, which make it more complicated.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f3', claim: "In the book's scope, messages are text in the kilobyte range, can be consumed repeatedly by different consumers, are consumed in the order they were produced, are retained for two weeks, and delivery semantics (at-most-once, at-least-once, exactly-once) are configurable; it notes that a traditional queue does not retain a delivered message and does not usually guarantee order.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f4', claim: "Non-functional requirements: high throughput or low latency configurable per use case, scalable and able to absorb a sudden surge in message volume, and persistent and durable, with data persisted on disk and replicated across multiple nodes.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f5', claim: "In the point-to-point model a message is consumed by one and only one consumer and is removed once acknowledged; in publish-subscribe a message sent to a topic is received by all consumers subscribing to it. The book's design implements pub-sub with topics and simulates point-to-point with consumer groups.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f6', claim: "When a topic is too large for one server, it is divided into partitions (sharding) spread evenly across the servers in the cluster, called brokers; topic capacity scales by adding partitions.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f7', claim: "Each partition works as a FIFO queue, so order is kept inside a partition, and a message's position in the partition is its offset; messages with the same optional key (for example a user ID) go to the same partition, and without a key the partition is chosen randomly.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f8', claim: "A consumer group is a set of consumers working together on topics, each group keeping its own consuming offsets (for example one group for billing and one for accounting); if two consumers in a group read the same partition, the consumption order of that partition can no longer be guaranteed, so the book adds the constraint that a single partition can only be consumed by one consumer in the same group, and consumers beyond the partition count get no data from the topic.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f9', claim: "Putting all consumers in one group gives point-to-point behaviour; since a partition is the smallest storage unit, the book allocates enough partitions in advance and handles high scale by adding consumers.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f10', claim: "In the high-level design, brokers hold partitions (data storage) and consumer state (state storage); metadata storage keeps topic configuration; a coordination service handles service discovery and elects one active controller that assigns partitions, commonly with ZooKeeper or etcd.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f11', claim: "The message traffic pattern is write-heavy and read-heavy, with no updates or deletes and predominantly sequential access; a relational or NoSQL database can store it but is hard to design for both heavy writes and heavy reads at scale, and could become a bottleneck.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f12', claim: "The book recommends persisting messages as write-ahead log (WAL) files on disk: append-only, purely sequential reads and writes, new messages appended at the tail with a monotonically increasing offset.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f13', claim: "Because a file cannot grow forever, each partition's log is divided into segments: only the active segment receives appends, inactive segments only serve reads, and old segments can be truncated when they exceed the retention or capacity limit.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f14', claim: "Rotational disks are slow mainly for random access; with a sequential pattern, modern disks in a RAID configuration could comfortably achieve several hundred MB/s of read and write, and modern operating systems aggressively cache disk data in free memory, which the WAL also benefits from.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f15', claim: "The message structure is a contract shared by producers, queue and consumers so messages pass through without modification, avoiding expensive copying; fields include key, value, topic, partition, offset, timestamp, size and CRC, and a message is found by topic, partition and offset.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f16', claim: "Without a key the partition is chosen randomly; otherwise it is hash(key) % numPartitions, unless the producer defines its own mapping algorithm.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f17', claim: "Batching in the producer, consumer and queue is critical to performance: it amortizes network round trips and lets the broker write the log in large chunks for greater sequential disk throughput; larger batches raise throughput but add latency, and producers can tune batch size per use case.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f18', claim: "A separate routing layer between producers and brokers adds network latency and hops and ignores batching; the improved design wraps routing and a buffer into the producer client library, giving fewer hops, producer-side partition choice, and larger batches.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f19', claim: "Push gives low latency but can overwhelm consumers whose rate falls below the production rate; with pull, consumers control their rate, can scale out or catch up, and can batch aggressively, while idle pulling wastes resources, which many queues address with long polling. Based on these considerations most message queues choose pull.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f20', claim: "A consumer finds its group coordinator broker by hashing the group name; the coordinator assigns partitions, and the consumer fetches from its last consumed offset (kept in state storage), processes the messages and commits the offset. The order of processing and committing affects delivery semantics.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f21', claim: "Consumer rebalancing reassigns partitions when a consumer joins, leaves or crashes, or when partitions change; if the coordinator gets no heartbeat from a consumer within a specified time, it marks it dead and triggers a rebalance in which the group's elected leader produces a new partition dispatch plan.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f22', claim: "State storage holds the partition-to-consumer mapping and each group's last consumed offset per partition; in Figure 21 group 1's last consumed offset is 6, which means all messages before and at offset 6 are already consumed, and if a consumer crashes, another consumer in the same group resumes by reading the last consumed offset from state storage.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f23', claim: "In the book's example each partition has 3 replicas on different brokers; producers send only to the leader replica, followers pull new messages from the leader, and the leader acknowledges the producer once enough replicas have synchronized; one elected broker writes the replica distribution plan to metadata storage.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f24', claim: "In-sync replicas (ISR) are replicas that are caught up with the leader per the topic's configured lag, and the leader is an ISR by default; the committed offset means all messages up to and at it are synchronized to every ISR (in Figure 24 the committed offset is 13, replica-2 and replica-3 are in the ISR and replica-4 has not caught up). ISR reflects a trade-off between performance and durability, because waiting for all replicas means one slow replica can make the whole partition slow or unavailable.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f25', claim: "With ACK=all the producer is acknowledged when all ISRs have the message: slowest, strongest durability. With ACK=1 it is acknowledged once the leader persists it, so a leader failure before replication loses the message. With ACK=0 the producer never waits or retries: lowest latency, possible loss, which may suit metrics or logging.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f26', claim: "When a broker crashes, the broker controller generates a new distribution plan and new replicas catch up as followers; if all replicas of a partition crash its data is lost forever, and replicas should not share a node. When adding a broker, the controller can temporarily keep extra replicas and remove the redundant one after the new replica catches up, which avoids data loss.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f27', claim: "Adding a partition needs no data migration (old messages stay put and new messages go to all partitions); removing one is more complicated because the decommissioned partition keeps serving consumers until its retention period passes, after which consumer groups rebalance.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f28', claim: "At-most once: the producer sends without waiting for an ack (ack=0) and does not retry, and the consumer commits the offset before processing, so messages may be lost but are not redelivered; it suits cases like monitoring metrics where a small loss is acceptable.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f29', claim: "At-least once: the producer uses ack=1 or ack=all and keeps retrying, and the consumer commits only after processing, so no message should be lost, but a crash after processing and before committing causes duplicates, and a message might be delivered more than once to the brokers and to consumers; it is usually good enough when duplicates are not a big issue or consumers can deduplicate, for example with a unique key in each message.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f30', claim: "Exactly once is the most difficult semantic to implement and has a high cost in performance and complexity; it suits financial use cases (payment, trading, accounting), especially when duplicates are unacceptable and downstream does not support idempotency.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f31', claim: "The minimum number of ISRs specifies how many replicas the producer must receive before a message is considered successfully committed; the higher the number, the safer, but latency and safety must be balanced.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f32', claim: "It is safer to distribute replicas across data centers, but this incurs much more latency and cost to synchronize data between replicas; data mirroring across data centers is out of the book's scope.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f33', claim: "Figure 5 shows Topic-A divided into two partitions, Partition-1 and Partition-2, with messages delivered evenly across them.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
    { id: 'f34', claim: "In the simplified design of Figure 22, ZooKeeper holds metadata storage and state storage and provides the coordination service, including leader election of the broker cluster, so the broker only maintains the data storage for messages; the book notes Kafka has since moved offset storage from ZooKeeper to the brokers.", cite: "SDI2 p.20 (ch20 Distributed Message Queue)" },
  ],
}

export default lesson
