import type { DEdge, DiagramScene, DNode, Packet } from '@/content/schema/diagram'
import type { Callout, Lesson, Metric, Step } from '@/content/schema/lesson'

const node = (id: string, kind: DNode['kind'], label: string, x: number, y: number, extra: Partial<DNode> = {}): DNode =>
  ({ id, kind, label, x, y, state: 'idle', ...extra })
const edge = (id: string, from: string, to: string, extra: Partial<DEdge> = {}): DEdge =>
  ({ id, from, to, style: 'request', bidirectional: false, active: false, broken: false, ...extra })
const packet = (on: string, extra: Partial<Packet> = {}): Packet =>
  ({ edge: on, style: 'request', reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...extra })
const scene = (caption: string, nodes: DNode[], edges: DEdge[] = [], packets: Packet[] = [], legend: DiagramScene['legend'] = ['async', 'request']): DiagramScene =>
  ({ nodes, edges, packets, legend, caption })
const callout = (kind: Callout['kind'], title: string, body: string, facts: string[]): Callout =>
  ({ kind, title, body, facts })
const metric = (id: string, label: string, value: string, facts: string[] = [], emphasis = false): Metric =>
  ({ id, label, value, emphasis, illustrative: facts.length === 0, facts })
const step = (s: Pick<Step, 'id' | 'short' | 'kind' | 'title' | 'body' | 'scene' | 'facts'> & Partial<Step>): Step =>
  ({ callouts: [], whatChanged: [], metrics: [], ...s })

// The "order paid → credit loyalty points" scenario is illustrative; the delete-before / delete-after
// reasoning follows UDS §23.2 (f3–f5). Point values, IDs and balances are illustrative.
const shop = (extra: Partial<DNode> = {}) => node('shop', 'service', 'Checkout', 1, 4, { state: 'active', ...extra })
const queue = (extra: Partial<DNode> = {}) => node('q', 'queue', 'Payments queue', 4, 4, { state: 'active', ...extra })
const worker = (extra: Partial<DNode> = {}) => node('w', 'worker', 'Points worker', 7, 4, { state: 'active', ...extra })
const db = (extra: Partial<DNode> = {}) => node('db', 'database', 'Points DB', 11, 4, extra)
const shopToQ = (extra: Partial<DEdge> = {}) => edge('s-q', 'shop', 'q', { style: 'async', label: 'order 7 paid', active: true, ...extra })
const qToW = (extra: Partial<DEdge> = {}) => edge('q-w', 'q', 'w', { style: 'async', active: true, ...extra })
const wToDb = (extra: Partial<DEdge> = {}) => edge('w-db', 'w', 'db', { label: '+100 points', active: true, ...extra })
const base = (w: Partial<DNode> = {}, d: Partial<DNode> = {}, q: Partial<DNode> = {}) => [shop(), queue(q), worker(w), db(d)]

const lesson: Lesson = {
  num: 60,
  slug: 'delivery-guarantees',
  title: 'Delivery guarantees: at-most / at-least / exactly-once',
  summary: 'A consumer can crash before or after it tells the queue it is done. See why that forces a choice between possibly losing a message and possibly repeating it, and how idempotence or an atomic commit gives an exactly-once effect.',
  level: 'Intermediate',
  minutes: 12,
  prereqs: ['message-queues', 'idempotency-keys-safe-retries'],
  learn: [
    'Why the moment you acknowledge matters',
    'At-most-once: a crash can lose a message',
    'At-least-once: a retry can repeat a message',
    'Exactly-once effects via idempotence',
    'Atomic commit of output and acknowledgement',
  ],
  steps: [
    step({
      id: 'credit-points',
      short: 'Credit points once',
      kind: 'problem',
      title: 'Each paid order must add points exactly once',
      body: [
        'When an order is paid, checkout puts a message on a queue. A worker reads it and adds 100 loyalty points to the customer.',
        'Two ways to get this wrong: the customer **never** gets the points, or gets them **twice**. A worker can crash before or after it tells the queue it is done, and an acknowledgement can be lost in the network, so both can happen.',
      ],
      metrics: [metric('want', 'Points per order', '100, once')],
      facts: ['f1', 'f3', 'f4', 'f8', 'f10'],
      scene: scene(
        'Checkout puts an "order 7 paid" message on a queue; a points worker reads it and adds 100 points to the database. The scenario is illustrative.',
        base({}, { state: 'active' }),
        [shopToQ(), qToW(), wToDb()],
        [packet('s-q', { style: 'async' }), packet('q-w', { style: 'async', delayMs: 900 }), packet('w-db', { delayMs: 1800 })],
      ),
    }),
    step({
      id: 'delete-first',
      short: 'Delete it, then work',
      kind: 'naive',
      title: 'First try: take the message off the queue right away',
      body: [
        'The simplest setup: the queue is configured to remove a message as soon as the worker reads it (FoSA calls this **auto acknowledge** mode). Then the worker adds the points.',
        'This queue entry is delivered only once, because once read it is gone. That sounds safe.',
      ],
      whatChanged: ['Message deleted as soon as it is read'],
      facts: ['f3', 'f6'],
      scene: scene(
        'The queue deletes the message the moment the worker reads it, and the worker then updates the database.',
        base({}, { state: 'active' }, { badge: 'deleted on read' }),
        [shopToQ(), qToW({ label: '1. read + delete' }), wToDb({ label: '2. +100 points' })],
        [packet('s-q', { style: 'async' }), packet('q-w', { style: 'async', delayMs: 900 }), packet('w-db', { delayMs: 1800 })],
      ),
    }),
    step({
      id: 'crash-after-delete',
      short: 'Crash: message lost',
      kind: 'break',
      title: 'The worker crashes after the delete: the points never arrive',
      body: [
        'The worker reads the message, the queue deletes it, and then the worker **crashes** before writing to the database.',
        'The message is gone for good. The customer paid but gets zero points. This is **at-most-once** delivery: a message can be lost, but this entry is never redelivered.',
      ],
      callouts: [
        callout('good-to-know', 'Sometimes that is fine', 'For periodic sensor readings or metrics, a lost value is soon replaced by the next one. When you are counting things, every lost message makes the count wrong.', ['f8']),
      ],
      metrics: [metric('given', 'Points credited', '0', [], true)],
      facts: ['f3', 'f8'],
      scene: scene(
        'The queue has already deleted the message; the worker crashes before its database write, so the points are lost.',
        base({ state: 'failed', badge: 'crashed' }, { state: 'idle', badge: 'balance unchanged' }, { badge: 'already deleted' }),
        [shopToQ(), qToW({ label: 'read + delete' }), wToDb({ style: 'error', broken: true })],
        [packet('q-w', { style: 'async' }), packet('w-db', { style: 'error', delayMs: 900, dropAt: 0.3 })],
        ['async', 'error'],
      ),
    }),
    step({
      id: 'ack-after',
      short: 'Work, then delete',
      kind: 'technique',
      title: 'Delete only after the work is done (at-least-once)',
      body: [
        'Flip the order. The worker reads the message but the queue **keeps** it, hidden from other workers until a **visibility timeout** expires. After the points are written, the worker **acknowledges** and the queue deletes the message.',
        'If the worker crashes mid-way, no acknowledgement comes. When the timeout triggers, the message becomes visible again and a live worker picks it up. An accepted message that the broker retains is not lost.',
      ],
      callouts: [
        callout('key-idea', 'Make the producer side safe too', 'A message can also be lost before it reaches the queue or if the broker goes down. Use a persisted queue, and have the producer do a synchronous send that waits until the broker confirms the message is persisted.', ['f7']),
      ],
      whatChanged: ['Message hidden, not deleted, while in work', 'Delete after the DB write'],
      facts: ['f2', 'f4', 'f6', 'f7'],
      scene: scene(
        'The worker reads a message that stays hidden in the queue until a visibility timeout, writes the points to the database, then sends an acknowledgement so the queue deletes it.',
        base({}, { state: 'active' }, { badge: 'hidden until timeout' }),
        [shopToQ(), qToW({ label: '1. read (hidden)', bidirectional: true }), wToDb({ label: '2. +100 points' })],
        [packet('q-w', { style: 'async' }), packet('w-db', { delayMs: 900 }), packet('q-w', { style: 'response', reverse: true, delayMs: 1900 })],
        ['async', 'request', 'response'],
      ),
    }),
    step({
      id: 'lost-ack',
      short: 'Lost ack: duplicate',
      kind: 'break',
      title: 'The points are written, but the ack is lost: 200 points',
      body: [
        'Now the worker adds the points, then **crashes** (or the network drops the acknowledgement) before the queue hears back.',
        'The queue cannot tell this apart from a crash before the work. So it redelivers the message, and the next worker adds 100 points **again**. This is **at-least-once**: a retained message is not lost, but a retry can repeat it.',
      ],
      callouts: [
        callout('warning', 'No exactly-once delivery', 'Delete first and a crash can lose the message. Delete after and a crash can repeat it. When deleting and processing are two separate steps, no ordering avoids both, so UDS says exactly-once **delivery** does not exist. The ways out change what “once” means: an idempotent effect, or committing the acknowledgement together with the effects.', ['f3', 'f4', 'f5', 'f16', 'f17']),
      ],
      metrics: [metric('given', 'Points credited', '200', [], true)],
      facts: ['f4', 'f5', 'f10', 'f16', 'f17'],
      scene: scene(
        'The worker wrote the points, but its acknowledgement is lost; the queue redelivers the message and the database receives a second +100.',
        base({ badge: 'ack lost' }, { state: 'failed', badge: '+100 twice' }, { badge: 'redelivers' }),
        [shopToQ(), qToW({ label: 'redelivered', bidirectional: true }), wToDb({ label: '+100 again' })],
        [packet('w-db'), packet('q-w', { style: 'response', reverse: true, delayMs: 900, dropAt: 0.5 }), packet('q-w', { style: 'async', delayMs: 1800 }), packet('w-db', { delayMs: 2700 })],
        ['async', 'request', 'response'],
      ),
    }),
    step({
      id: 'idempotent',
      short: 'Make it idempotent',
      kind: 'technique',
      title: 'Exactly-once effect: make processing idempotent',
      body: [
        'You cannot stop duplicates from **arriving**, but you can stop them from **counting**. An operation is **idempotent** when doing it twice has the same effect as doing it once.',
        '“Add 100 points” is not idempotent. So give each payment event a stable **event ID** and store it **in the same database write** as the points update, so the check and the credit cannot be split apart. When an event comes in, check its ID: already applied? Skip it.',
        'With Kafka you could store the message **offset** instead, but offsets only count up within one partition, so the record must say which topic and partition it came from, and messages must be processed in order.',
        'At-least-once delivery plus idempotent processing gives an **exactly-once effect**.',
      ],
      callouts: [
        callout('good-to-know', 'Set, do not add', 'Setting a key to a fixed value is naturally idempotent. Incrementing a counter is not, because a repeat increments it twice.', ['f11']),
      ],
      whatChanged: ['+ Event ID stored with the update', 'Duplicates skipped'],
      metrics: [metric('given', 'Points credited', '100', [], true)],
      facts: ['f5', 'f11', 'f12', 'f13', 'f22', 'f23'],
      scene: scene(
        'A duplicate of event 7 reaches the worker; the database stored event 7 with the original points update, so the second update is skipped.',
        base({ badge: 'seen event 7?' }, { state: 'active', badge: 'event 7 applied ✓' }, { badge: 'redelivers' }),
        [shopToQ(), qToW({ label: 'event 7 (again)' }), wToDb({ label: '+100 and event 7, one write' })],
        [packet('q-w', { style: 'async' }), packet('w-db', { delayMs: 900 }), packet('w-db', { style: 'response', reverse: true, delayMs: 1800 })],
        ['async', 'request', 'response'],
      ),
    }),
    step({
      id: 'idempotence-assumptions',
      short: 'What idempotence needs',
      kind: 'tradeoff',
      title: 'Idempotence has fine print',
      body: [
        'DDIA spells out what the offset-based design relies on: a restarted task replays the **same messages in the same order** (a log-based broker does this), the processing is **deterministic**, and no other node updates the same value at the same time.',
        'During failover, a node thought dead may still be running. **Fencing** may be needed to stop it from writing.',
      ],
      facts: ['f13', 'f23'],
      scene: scene(
        'An old worker that was presumed dead is still writing while a new worker has taken over; the database must fence off the stale writer.',
        [
          shop(),
          queue(),
          node('w', 'worker', 'New worker', 7, 2, { state: 'active' }),
          node('old', 'worker', 'Old worker', 7, 6, { state: 'slow', badge: 'thought dead' }),
          db({ state: 'active', badge: 'fence old writer' }),
        ],
        [shopToQ(), qToW(), wToDb(), edge('old-db', 'old', 'db', { style: 'error', label: 'stale write', active: true })],
        [packet('q-w', { style: 'async' }), packet('w-db', { delayMs: 900 }), packet('old-db', { style: 'error', delayMs: 600, dropAt: 0.85 })],
        ['async', 'request', 'error'],
      ),
    }),
    step({
      id: 'atomic-commit',
      short: 'Commit ack + write',
      kind: 'technique',
      title: 'Or commit the write and the ack together',
      body: [
        'The other route: make **all** effects of handling a message happen atomically, or none. The database write and the acknowledgement (or moving the consumer offset) commit in **one transaction**.',
        'This only works if the queue and the database take part in the **same atomic commit protocol**. If either side fails, the transaction aborts and the message stays eligible for redelivery. It may be retried a few times but takes effect exactly once.',
        'Acknowledging *after* the database commit, without a shared transaction, is not the same thing: an ack lost after the commit still causes a repeat.',
      ],
      callouts: [
        callout('warning', 'Side effects outside the transaction', 'Every system involved must speak the same atomic commit protocol. If handling the message also sends an email through a server without two-phase commit, a retry can send that email twice.', ['f18']),
      ],
      whatChanged: ['+ One transaction: DB write + ack'],
      facts: ['f4', 'f10', 'f16', 'f17', 'f18', 'f19'],
      scene: scene(
        'A single transaction box spans the queue acknowledgement and the points update; the email service sits outside the box and can still send twice.',
        [
          shop(),
          node('txn', 'region', 'One transaction', 7, 1, { state: 'new', sub: 'shared atomic commit' }),
          queue({ badge: 'ack in txn', parent: 'txn' }),
          worker({ badge: 'one transaction', parent: 'txn' }),
          db({ state: 'active', badge: 'write in txn', parent: 'txn' }),
          node('mail', 'service', 'Email service', 9, 7, { state: 'slow', badge: 'no 2PC: may repeat' }),
        ],
        [shopToQ(), qToW({ label: 'ack', bidirectional: true }), wToDb({ label: 'commit together' }), edge('w-mail', 'w', 'mail', { label: 'thank-you email', active: true })],
        [packet('w-db'), packet('q-w', { style: 'response', reverse: true }), packet('w-mail', { delayMs: 900 })],
        ['async', 'request', 'response'],
      ),
    }),
    step({
      id: 'stream-frameworks',
      short: 'Stream frameworks',
      kind: 'case',
      title: 'Case: “exactly-once” stream processors',
      body: [
        'Batch frameworks such as MapReduce show the idea: they discard a failed task’s output and rerun it, so the output looks as if each record was processed once. That is **exactly-once semantics**.',
        'Stream processors such as Spark Streaming (microbatches) and Flink (checkpoints) offer the same thing, but only **inside** the framework. A write to an outside database, a message to another broker, or an email that already went out before a failure can happen again when the task is retried, unless it is idempotent or part of an atomic commit.',
      ],
      facts: ['f11', 'f14', 'f15', 'f16'],
      scene: scene(
        'Inside a stream processor, a failed microbatch is discarded and rerun, but a write to an external database that escaped before the failure can repeat.',
        [
          node('log', 'topic', 'Input log', 1, 4, { state: 'active' }),
          node('sp', 'worker', 'Stream processor', 5, 4, { state: 'active', sub: 'checkpoints', badge: 'exactly-once inside' }),
          node('ext', 'database', 'External DB', 10, 2, { state: 'slow', badge: 'may see repeats' }),
          node('mail', 'service', 'Email', 10, 6, { state: 'slow', badge: 'may send twice' }),
        ],
        [edge('log-sp', 'log', 'sp', { style: 'async', active: true }), edge('sp-ext', 'sp', 'ext', { active: true }), edge('sp-mail', 'sp', 'mail', { active: true })],
        [packet('log-sp', { style: 'async' }), packet('sp-ext', { delayMs: 900, count: 2 }), packet('sp-mail', { delayMs: 1200, count: 2 })],
      ),
    }),
    step({
      id: 'choose',
      short: 'Choosing a guarantee',
      kind: 'tradeoff',
      title: 'Which guarantee should you pick?',
      body: [
        '**At-most-once**: if you can afford to lose some messages, you can probably get more throughput and lower latency on the same hardware, since durability costs disk writes and replication. It can fit periodic metrics that get refreshed soon anyway.',
        '**At-least-once** fits work that must not be lost, such as notifications, which may be delayed or reordered but not lost. Pair it with deduplication by event ID.',
        '**Exactly-once effects** need idempotence or atomic commits. Distributed transactions have a cost: DDIA cites a report that MySQL’s distributed transactions are over **10× slower** than its single-node ones.',
      ],
      metrics: [metric('xa', 'MySQL distributed txn', '> 10× slower (reported)', ['f20'])],
      facts: ['f8', 'f9', 'f16', 'f17', 'f20', 'f21', 'f22'],
      scene: scene(
        'Three consumers of the payment events: a metrics counter takes at-most-once, the thank-you notification takes at-least-once with dedupe, and the points credit takes idempotent or transactional processing.',
        [
          node('src', 'queue', 'Payment events', 1, 4, { state: 'active' }),
          node('m', 'worker', 'Orders-per-min chart', 8, 1, { state: 'active', tag: 'at-most-once' }),
          node('n', 'worker', 'Thank-you notice', 8, 4, { state: 'active', tag: 'at-least-once + dedupe' }),
          node('p', 'worker', 'Points worker', 8, 7, { state: 'active', tag: 'exactly-once effect' }),
        ],
        [edge('src-m', 'src', 'm', { style: 'async', active: true }), edge('src-n', 'src', 'n', { style: 'async', active: true }), edge('src-p', 'src', 'p', { style: 'async', active: true })],
        [packet('src-m', { style: 'async', dropAt: 0.6 }), packet('src-n', { style: 'async', delayMs: 300, count: 2 }), packet('src-p', { style: 'async', delayMs: 600 })],
        ['async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Recap: deliver at least once, get an exactly-once effect',
      body: [
        'Delete before processing and a crash can lose the message (at-most-once). Delete after and a crash or lost ack can repeat it (at-least-once).',
        'With delete and process as separate steps, exactly-once delivery is not possible, but an exactly-once **effect** is: make processing idempotent, for example by storing the event ID in the same write as the update, or commit the output and the acknowledgement atomically.',
        'Watch for side effects outside your control, like emails, that can still repeat.',
      ],
      facts: ['f3', 'f4', 'f5', 'f10', 'f12', 'f16', 'f17', 'f18'],
      scene: scene(
        'The final design: the worker acknowledges after processing and the database skips event IDs it has already applied.',
        base({}, { state: 'active', badge: 'skips seen event IDs' }, { badge: 'ack after work' }),
        [shopToQ(), qToW({ bidirectional: true }), wToDb({ label: 'apply once per event ID' })],
        [packet('s-q', { style: 'async' }), packet('q-w', { style: 'async', delayMs: 900 }), packet('w-db', { delayMs: 1800 }), packet('q-w', { style: 'response', reverse: true, delayMs: 2700 })],
        ['async', 'request', 'response'],
      ),
    }),
  ],
  wwh: {
    why: [
      'A consumer can crash before or after it acknowledges a message, so with separate delete and process steps you must choose between possibly losing a message and possibly repeating it.',
      'Lost messages make counters wrong; repeated messages can apply a non-idempotent update, like adding points, twice.',
    ],
    when: [
      'At-most-once: losing an occasional message is fine, such as periodic metrics.',
      'At-least-once: messages must not be lost, such as notifications or orders.',
      'Exactly-once effect: duplicates would be wrong, such as counters, balances and points.',
    ],
    whenNot: [
      'Do not rely on a framework’s exactly-once claim for side effects that leave it, like emails or external writes.',
      'Avoid distributed transactions when the systems involved do not share an atomic commit protocol, or when their cost is too high.',
    ],
    how: [
      'Use a persisted queue and a synchronous send, so the producer waits until the broker confirms the message is persisted.',
      'Acknowledge (delete) only after processing; rely on a visibility timeout for redelivery.',
      'Make processing idempotent: store a stable event ID in the same write as the update (or a Kafka offset keyed by topic and partition, with in-order processing), and skip ones already applied.',
      'Or commit the output and the acknowledgement in one atomic transaction, if every system shares the same atomic commit protocol.',
    ],
    tradeoffs: [
      'At-most-once may buy throughput and latency, but can lose messages.',
      'At-least-once does not lose retained messages, but can repeat them.',
      'Offset-based idempotence relies on ordered replay, deterministic processing and fencing; distributed transactions are criticized as slow and operationally heavy.',
    ],
    facts: ['f2', 'f3', 'f4', 'f5', 'f7', 'f8', 'f9', 'f12', 'f13', 'f15', 'f16', 'f17', 'f18', 'f20', 'f21', 'f23'],
  },
  quiz: [
    {
      q: 'The queue removes each message as soon as the worker reads it (auto acknowledge), then the worker processes it. What can go wrong?',
      options: [
        'The same message can be processed twice',
        'A crash after the delete loses the message for good',
        'Messages will be processed out of order',
        'Nothing; this gives exactly-once delivery',
      ],
      answer: 1,
      explain: 'Deleting first means a crash between the delete and the processing loses the message. That is at-most-once.',
      facts: ['f3', 'f6'],
    },
    {
      q: 'The worker wrote to the database, but its acknowledgement was lost. What does the broker do?',
      options: [
        'Nothing, it knows the work is done',
        'It deletes the message after a timeout',
        'It redelivers the message, so the work may happen twice',
        'It sends the message to every consumer',
      ],
      answer: 2,
      explain: 'Without an acknowledgement the broker assumes the message was not processed and redelivers it, even though the work was actually done.',
      facts: ['f4', 'f10'],
    },
    {
      q: 'Which change turns “add 100 points” into a safe operation under at-least-once delivery?',
      options: [
        'Process messages faster',
        'Use a bigger queue',
        'Store a stable event ID in the same write as the update, and skip IDs already applied',
        'Delete messages before processing them',
      ],
      answer: 2,
      explain: 'Recording which event caused the update, in the same write, makes the operation idempotent: a duplicate is detected and skipped.',
      facts: ['f11', 'f12', 'f22'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Brokers make different trade-offs, and one of them is the delivery guarantee they offer, such as at-most-once or at-least-once; others include durability, latency and support for competing consumers.", cite: "UDS p.240" },
    { id: 'f2', claim: "Under UDS's assumptions a channel delivers each message at least once; while one consumer processes a message it stays in the channel but is hidden from others for a visibility timeout, so it reappears if that consumer crashes, and the consumer deletes it when done.", cite: "UDS p.241" },
    { id: 'f3', claim: "If a consumer deletes a message before processing it, a crash between the delete and the processing loses the message for good.", cite: "UDS p.241" },
    { id: 'f4', claim: "If a consumer deletes a message only after processing it, a crash after processing but before the delete means the same message is read again later.", cite: "UDS p.241" },
    { id: 'f5', claim: "Because of this, with deletion and processing as separate steps, UDS concludes there is no such thing as exactly-once message delivery; the best a consumer can do is simulate exactly-once processing by making messages idempotent and deleting them only after processing.", cite: "UDS p.241" },
    { id: 'f6', claim: "In FoSA's description, by default a de-queued message is removed from the queue immediately (auto acknowledge mode); client acknowledge mode keeps the message in the queue, tagged with the client ID so no other consumer reads it, so it survives if the consumer crashes.", cite: "FoSA p.169" },
    { id: 'f7', claim: "A message can be lost before it reaches the queue, or when the broker goes down; persisted queues (guaranteed delivery) store each message on disk as well as in memory, and a synchronous send blocks the producer until the broker confirms the message is persisted.", cite: "FoSA pp.168–169" },
    { id: 'f8', claim: "Whether losing messages is acceptable depends on the application: an occasional missing sensor reading or periodic metric may not matter because a fresh value follows shortly, but when counting events every lost message makes the counter wrong.", cite: "DDIA p.450" },
    { id: 'f9', claim: "If you can afford to lose messages sometimes, you can probably get higher throughput and lower latency on the same hardware; durability needs disk writes and/or replication, which cost something.", cite: "DDIA p.450" },
    { id: 'f10', claim: "Brokers use acknowledgements and redeliver a message to another consumer when a connection closes or times out without one, but the message may actually have been fully processed with only the acknowledgement lost in the network; DDIA says handling that case requires an atomic commit protocol.", cite: "DDIA p.453" },
    { id: 'f11', claim: "An idempotent operation has the same effect whether you perform it once or many times: setting a key to a fixed value is idempotent, but incrementing a counter is not, because a repeat increments it twice.", cite: "DDIA p.483" },
    { id: 'f12', claim: "A non-idempotent operation can often be made idempotent with a little metadata: when consuming from Kafka, store the message's offset with the value you write to a database, so you can tell whether that update was already applied.", cite: "DDIA pp.483–484" },
    { id: 'f13', claim: "Relying on idempotence assumes that a restarted task replays the same messages in the same order (a log-based broker does this), that processing is deterministic, and that no other node updates the same value concurrently; failover may need fencing against a node thought dead but still alive.", cite: "DDIA p.484" },
    { id: 'f14', claim: "Batch frameworks such as MapReduce discard the output of a failed task and rerun it, so even though records may be processed more than once, the visible output is as if every record were processed exactly once, with none skipped and none duplicated (exactly-once semantics).", cite: "DDIA p.482" },
    { id: 'f15', claim: "Microbatching (Spark Streaming) and checkpointing (Flink) give exactly-once semantics inside the stream processing framework, but once output leaves it, for example a database write, a message to an external broker or an email, a restarted task makes that side effect happen twice.", cite: "DDIA pp.482–483" },
    { id: 'f16', claim: "For exactly-once processing, all outputs and side effects of processing an event, including database writes, messages sent and the acknowledgement or consumer offset move, must take effect atomically or not at all.", cite: "DDIA p.483" },
    { id: 'f17', claim: "A distributed transaction can acknowledge a queue message if and only if the database transaction that processed it commits, so the message is effectively processed exactly once even after a few retries.", cite: "DDIA p.373" },
    { id: 'f18', claim: "Such a transaction only works if every affected system supports the same atomic commit protocol; if processing sends an email through a server without two-phase commit, the email may go out two or more times on retry.", cite: "DDIA p.373" },
    { id: 'f19', claim: "FoSA prevents loss between the consumer and the database with an ACID commit plus last participant support, which removes the message from the persisted queue only after the data has been persisted.", cite: "FoSA p.169" },
    { id: 'f20', claim: "Distributed transactions are criticized for operational problems and poor performance; MySQL's distributed transactions are reported to be over 10 times slower than single-node ones, and many cloud services do not implement them.", cite: "DDIA p.372" },
    { id: 'f21', claim: "A notification system must not lose notifications, though they may be delayed or reordered, so it persists notification data in a database and implements a retry mechanism; when a third-party service fails to send, the notification is put back on the message queue for retrying.", cite: "SDI1 pp.160–161" },
    { id: 'f22', claim: "Recipients cannot be guaranteed a notification exactly once: duplicates are possible, so the system checks each incoming event's ID and discards events it has already seen.", cite: "SDI1 p.160" },
    { id: 'f23', claim: "In a log-based broker the offset is assigned within each partition: the broker gives every message in a partition a monotonically increasing sequence number, and there is no ordering guarantee across partitions.", cite: "DDIA p.455" },
  ],
}

export default lesson
