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

// The video-encoding pipeline follows UDS's example (f1). Worker counts, timeouts and retry limits are illustrative.
const client = (extra: Partial<DNode> = {}) => node('client', 'client', 'Uploader', 0, 3, extra)
const gateway = (extra: Partial<DNode> = {}) => node('gw', 'gateway', 'API gateway', 3, 3, extra)
const queue = (extra: Partial<DNode> = {}) => node('q', 'queue', 'Encode queue', 6, 3, extra)
const worker = (n: 1 | 2, extra: Partial<DNode> = {}) =>
  node(`w${n}`, 'worker', `Encoder ${n}`, 10, n === 1 ? 1 : 5, extra)
const dlq = (extra: Partial<DNode> = {}) => node('dlq', 'queue', 'Dead-letter queue', 6, 7, { sub: 'parked, not lost', ...extra })
const ops = (extra: Partial<DNode> = {}) => node('ops', 'user', 'On-call engineer', 2, 7, extra)

const upload = (extra: Partial<DEdge> = {}) => edge('c-gw', 'client', 'gw', { label: 'upload video', ...extra })
const enqueue = (extra: Partial<DEdge> = {}) => edge('gw-q', 'gw', 'q', { label: 'encode job', style: 'async', ...extra })
const deliver = (n: 1 | 2, extra: Partial<DEdge> = {}) => edge(`q-w${n}`, 'q', `w${n}`, { style: 'async', ...extra })
const pipeline = (gwExtra: Partial<DNode> = {}) => [client(), gateway(gwExtra), queue()]
const pipeEdges = () => [upload(), enqueue()]

const lesson: Lesson = {
  num: 61,
  slug: 'dead-letter-queues',
  title: 'Poison messages, visibility timeouts & dead-letter queues',
  summary: 'See how a queue retries failed work with a visibility timeout, how one poison message can crash every worker, and how a retry limit plus a dead-letter queue keeps bad messages aside for inspection and replay instead of deleting them.',
  level: 'Intermediate',
  minutes: 11,
  prereqs: ['message-queues', 'delivery-guarantees'],
  learn: [
    'How a visibility timeout turns a crash into a retry',
    'Why a poison message can take down every worker',
    'Cap retries with a delivery counter',
    'Park bad messages in a dead-letter queue, then redrive',
    'Isolate a bad source before it builds a backlog',
  ],
  steps: [
    step({
      id: 'encode-pipeline',
      short: 'Jobs through a queue',
      kind: 'problem',
      title: 'Uploads become jobs on a queue',
      body: [
        'Users upload videos. The API gateway stores the file, puts an **encode job** with a link to it on a queue, and answers *202 Accepted* right away. Encoder workers pull jobs and do the slow work later.',
        'A job is removed from the queue only after an encoder finishes it. If an encoder fails to handle it, the job is still there, so it can be received and tried again.',
      ],
      callouts: [
        callout('key-idea', 'Delete after, not before', 'Delete a message before processing and a crash in between loses it. Delete after processing and a crash between finishing and deleting means it is read again, so make processing idempotent and delete last.', ['f4']),
      ],
      metrics: [metric('workers', 'Encoder workers', '2')],
      facts: ['f1', 'f4'],
      scene: scene(
        'The uploader sends a video to the API gateway, which puts an encode job on a queue that two encoder workers read from. Worker count is illustrative.',
        [client({ state: 'active' }), gateway({ state: 'active', badge: '202 Accepted' }), queue({ state: 'active' }), worker(1, { state: 'active' }), worker(2, { state: 'active' })],
        [upload({ active: true }), enqueue({ active: true }), deliver(1, { active: true }), deliver(2, { active: true })],
        [packet('c-gw'), packet('c-gw', { style: 'response', reverse: true, delayMs: 900 }), packet('gw-q', { style: 'async', delayMs: 900 }), packet('q-w1', { style: 'async', delayMs: 1800 }), packet('q-w2', { style: 'async', delayMs: 2300 })],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'visibility-timeout',
      short: 'Hide, then retry',
      kind: 'naive',
      title: 'First plan: let the queue retry forever',
      body: [
        'While Encoder 1 works on a job, the job stays in the queue but is **hidden** from other workers for a *visibility timeout*. If Encoder 1 crashes, the timeout runs out and the job becomes visible again, so any worker can receive it. In this example, Encoder 2 does.',
        'That feels like free reliability. A crash becomes a retry. So the first plan is simple: keep retrying until the job works.',
      ],
      callouts: [
        callout('good-to-know', 'A simplified model', 'This lesson assumes at-least-once delivery plus a visibility timeout. UDS notes these guarantees are similar to those of managed services such as Amazon SQS and Azure Queue Storage.', ['f3']),
      ],
      whatChanged: ['+ Visibility timeout (30 s, illustrative)'],
      metrics: [metric('timeout', 'Visibility timeout', '30 s')],
      facts: ['f2', 'f3'],
      scene: scene(
        'Encoder 1 crashes while holding a hidden job. After the visibility timeout the job is visible again, and in this example Encoder 2 receives it. The 30 s timeout is illustrative.',
        [...pipeline(), worker(1, { state: 'failed', badge: 'crashed' }), worker(2, { state: 'active', badge: 'got it after timeout' })],
        [...pipeEdges(), deliver(1, { label: 'hidden while working', broken: true }), deliver(2, { label: 'visible again', active: true })],
        [packet('q-w1', { style: 'async', dropAt: 0.8 }), packet('q-w2', { style: 'async', delayMs: 1500 })],
        ['async', 'error'],
      ),
    }),
    step({
      id: 'poison-message',
      short: 'One poison message',
      kind: 'break',
      title: 'A poison message crashes every worker',
      body: [
        'Now one video triggers a bug in the encoder. Encoder 1 crashes. When the timeout runs out, the job is visible again. In this example Encoder 2 receives it and crashes too. Then Encoder 1 restarts, receives it again, and crashes again.',
        'A message that fails *every* time is a **poison message**. Retrying cannot fix a bug in the code, and with no limit it can be received again and again forever.',
      ],
      callouts: [
        callout('anti-pattern', 'Catastrophic failover', 'A bank pricing system hit exactly this. One request type crashed each worker, its lock timed out, and the next worker picked it up and died. Nobody had set a retry limit.', ['f14']),
      ],
      metrics: [metric('deliveries', 'Deliveries of the bad job', 'no limit', [], true)],
      facts: ['f5', 'f12', 'f14'],
      scene: scene(
        'The same bad job bounces between the two encoders, crashing each one in turn.',
        [...pipeline(), queue({ state: 'slow', badge: 'bad job again' }), worker(1, { state: 'failed', badge: 'crash' }), worker(2, { state: 'failed', badge: 'crash' })],
        [...pipeEdges(), deliver(1, { style: 'error', active: true, label: 'bad job' }), deliver(2, { style: 'error', active: true, label: 'bad job' })],
        [packet('q-w1', { style: 'error', dropAt: 0.9, count: 2 }), packet('q-w2', { style: 'error', delayMs: 1000, dropAt: 0.9, count: 2 })],
        ['async', 'error'],
      ),
    }),
    step({
      id: 'backlog',
      short: 'Healthy jobs wait',
      kind: 'break',
      title: 'Healthy jobs wait while workers retry the bad one',
      body: [
        'Every attempt at the poison message burns encoder time. Healthy uploads keep arriving, but less capacity is left for them, so they wait longer and a **backlog** builds in the queue.',
        'If one producer keeps sending poison messages, the damage spreads to everyone sharing the queue. The goal is to deal with these messages early.',
      ],
      metrics: [
        metric('backlog', 'Jobs waiting', '4,800', [], true),
        metric('wait', 'Oldest job waiting', '25 min'),
      ],
      facts: ['f9', 'f10'],
      scene: scene(
        'Healthy jobs pile up in the queue while the encoders spend their time on repeated attempts at the poison message. Backlog numbers are illustrative.',
        [client({ state: 'active' }), gateway({ state: 'active' }), queue({ state: 'failed', badge: 'backlog growing' }), worker(1, { state: 'slow', badge: 'attempt 3: bad job' }), worker(2, { state: 'slow', badge: 'attempt 4: bad job' })],
        [upload({ active: true }), enqueue({ active: true }), deliver(1, { style: 'error', active: true }), deliver(2, { style: 'error', active: true })],
        [packet('c-gw', { count: 3 }), packet('gw-q', { style: 'async', count: 3, delayMs: 600 }), packet('q-w1', { style: 'error', dropAt: 0.9 }), packet('q-w2', { style: 'error', dropAt: 0.9, delayMs: 700 })],
        ['request', 'async', 'error'],
      ),
    }),
    step({
      id: 'just-delete',
      short: 'Just delete it?',
      kind: 'naive',
      title: 'Second try: throw the bad job away',
      body: [
        'A tempting fix: wrap the encoder so it catches the error, and then deletes the failing job and moves on. The workers stop crashing.',
        'But that job was a real user’s **encode request**. The video is still in the file store, yet it will never be encoded. Deleting the job is **data loss**, and it throws away the evidence you need to find the bug.',
      ],
      callouts: [
        callout('warning', 'Never delete unprocessed work', 'A consumer should not delete a message it could not process, because the data is then gone.', ['f7']),
      ],
      facts: ['f7'],
      scene: scene(
        'An encoder catches the error and deletes the failing job. The video stays in the file store but its encode request is gone.',
        [...pipeline(), worker(1, { state: 'active' }), worker(2, { state: 'active', badge: 'caught error, deleted job' }), node('lost', 'note', 'Encode request lost', 10, 7, { state: 'failed', sub: 'video never encoded' })],
        [...pipeEdges(), deliver(1, { active: true }), deliver(2, { active: true, style: 'error' }), edge('w2-lost', 'w2', 'lost', { style: 'error', broken: true })],
        [packet('q-w2', { style: 'error' }), packet('w2-lost', { style: 'error', delayMs: 900, dropAt: 0.5 })],
        ['async', 'error'],
      ),
    }),
    step({
      id: 'count-deliveries',
      short: 'Count deliveries',
      kind: 'technique',
      title: 'Count how many times each message is delivered',
      body: [
        'Stamp each message with a **delivery counter**. The broker adds one every time it hands the message to a worker. If the broker cannot do this, the consumer can track it itself.',
        'Now you can set a ceiling: after, say, 5 unsuccessful deliveries, this message has had its chance. In Amazon SQS that ceiling is `maxReceiveCount` in the queue’s **redrive policy**: the number of times a message can be received before SQS moves it to the dead-letter queue for you.',
      ],
      callouts: [
        callout('key-idea', 'Not too low', 'With a limit of 1, a single failure gives up on the message. Set it high enough for normal, temporary errors to get their retries.', ['f18']),
      ],
      whatChanged: ['+ Delivery counter on each message', '+ Max deliveries: 5 (illustrative)'],
      metrics: [
        metric('count', 'Deliveries so far', '5 of 5', [], true),
      ],
      facts: ['f6', 'f18'],
      scene: scene(
        'The bad job carries a delivery counter. Its fifth delivery has just failed, reaching the illustrative limit of 5.',
        [...pipeline(), queue({ state: 'active', badge: 'deliveries: 5/5' }), worker(1, { state: 'active' }), worker(2, { state: 'slow', badge: 'failed again' })],
        [...pipeEdges(), deliver(1, { active: true }), deliver(2, { active: true, style: 'error', label: 'delivery #5 failed' })],
        [packet('q-w1', { style: 'async' }), packet('q-w2', { style: 'error', delayMs: 600, dropAt: 0.9 })],
        ['async', 'error'],
      ),
    }),
    step({
      id: 'dead-letter',
      short: 'Park it in a DLQ',
      kind: 'technique',
      title: 'Move it to a dead-letter queue',
      body: [
        'When the limit is reached, the message is written to a **dead-letter queue** (DLQ) and only then removed from the main queue. If your broker cannot do this for you, the consumer does both steps itself. The message is kept aside for inspection and replay, as long as the DLQ’s retention allows.',
        'The bad job no longer takes encoder time. Healthy jobs get the full capacity again, and the backlog shrinks as long as the encoders process jobs faster than new ones arrive.',
      ],
      callouts: [
        callout('good-to-know', 'Other reasons to dead-letter', 'Depending on the system, messages can also be dead-lettered when a queue is full, a message is too large, or its time to live runs out.', ['f16']),
      ],
      whatChanged: ['+ Dead-letter queue', 'Bad job leaves the main queue'],
      metrics: [metric('backlog', 'Jobs waiting', 'shrinking if out > in', [], true)],
      facts: ['f7', 'f8', 'f9', 'f16', 'f18'],
      scene: scene(
        'After its fifth failed delivery (an illustrative limit) the bad job moves from the encode queue into the dead-letter queue, and both encoders process healthy jobs.',
        [...pipeline(), worker(1, { state: 'active' }), worker(2, { state: 'active' }), dlq({ state: 'new' })],
        [...pipeEdges(), deliver(1, { active: true }), deliver(2, { active: true }), edge('q-dlq', 'q', 'dlq', { style: 'error', active: true, label: 'retried too often' })],
        [packet('q-dlq', { style: 'error', once: true }), packet('q-w1', { style: 'async', delayMs: 600, count: 2 }), packet('q-w2', { style: 'async', delayMs: 900, count: 2 })],
        ['async', 'error'],
      ),
    }),
    step({
      id: 'inspect-redrive',
      short: 'Inspect and redrive',
      kind: 'technique',
      title: 'A human fixes the cause, then redrives',
      body: [
        'An alarm watches the DLQ. Here it is set to fire as soon as the DLQ is not empty. The on-call engineer reads the parked message and the logs, finds the encoder bug, and ships a fix.',
        'Then they **redrive**: move the parked messages back to the main queue, before the DLQ’s retention expires them, so they get processed for real. The user’s video is encoded, just late.',
      ],
      callouts: [
        callout('good-to-know', 'What to check', 'In a DLQ you can read the exceptions in the logs, look at the message contents, and ask whether the consumer simply had too little time.', ['f19']),
        callout('key-idea', 'Build the tooling', 'The bank team that met catastrophic failover built a “message hospital” with a UI to view failed messages and retry them.', ['f15']),
      ],
      whatChanged: ['+ Alarm on DLQ depth', '+ Redrive back to main queue'],
      facts: ['f8', 'f15', 'f17', 'f19', 'f21'],
      scene: scene(
        'The on-call engineer inspects the dead-letter queue, and after the fix the message is redriven back into the encode queue. The alarm threshold is an example.',
        [...pipeline(), worker(1, { state: 'active' }), worker(2, { state: 'active' }), dlq({ state: 'active', badge: 'alarm (example): ≥ 1 msg' }), ops({ state: 'active', tag: 'debugs, fixes' })],
        [...pipeEdges(), deliver(1, { active: true }), deliver(2, { active: true }), edge('ops-dlq', 'ops', 'dlq', { label: 'inspect', active: true, bidirectional: true }), edge('dlq-q', 'dlq', 'q', { style: 'async', active: true, label: 'redrive' })],
        [packet('ops-dlq'), packet('dlq-q', { style: 'async', delayMs: 1200 }), packet('q-w1', { style: 'async', delayMs: 2200 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'isolate-source',
      short: 'Isolate the source',
      kind: 'technique',
      title: 'Limit the damage one bad sender can do',
      body: [
        'Even with a DLQ, each poison message is tried several times first. If one user keeps sending them, that still wastes encoders.',
        'Tag messages with their **source**. When one user’s messages keep failing, move them to a separate low-priority queue without processing them, and read that queue less often. The workers are still shared, but the bad user now takes far less of their time, so the impact on everyone else shrinks.',
      ],
      callouts: [
        callout('good-to-know', 'A stronger option: bulkheads', 'A separate idea from the same book: partition the whole stack by user. In UDS’s example of 6 instances in 3 partitions, a poisonous user can impact only 33 percent of users.', ['f13']),
      ],
      whatChanged: ['+ Source id on each message', '+ Low-priority queue for failing sources'],
      metrics: [metric('blast', 'Bulkhead example: users hit', '33%', ['f13'])],
      facts: ['f10', 'f11', 'f13'],
      scene: scene(
        'Messages from one failing user are moved to a low-priority queue that Encoder 2 reads only now and then, while healthy messages flow normally.',
        [...pipeline(), worker(1, { state: 'active' }), worker(2, { state: 'active' }), node('lowq', 'queue', 'Low-priority queue', 6, 7, { state: 'new', sub: 'user 42 only' })],
        [...pipeEdges(), deliver(1, { active: true }), deliver(2, { active: true }), edge('w1-low', 'w1', 'lowq', { style: 'async', active: true, label: 'user 42 → aside' }), edge('low-w2', 'lowq', 'w2', { style: 'async', label: 'read rarely' })],
        [packet('q-w1', { style: 'async' }), packet('w1-low', { style: 'async', delayMs: 900 }), packet('q-w2', { style: 'async', delayMs: 400, count: 2 }), packet('low-w2', { style: 'async', delayMs: 2600, durationMs: 1600 })],
        ['async'],
      ),
    }),
    step({
      id: 'tradeoffs',
      short: 'Tune the knobs',
      kind: 'tradeoff',
      title: 'Choosing the limit, the order and the retention',
      body: [
        'A **low retry limit** parks messages that only hit a brief glitch. A **high limit** lets poison messages burn more worker time first and can grow a backlog. Pick a number that covers normal temporary errors.',
        'A DLQ **can break order**: the parked message is skipped while later ones go ahead. If exact order matters, such as a list of edits where each depends on the last, do not use one on a FIFO queue.',
        'Watch **retention**. In SQS standard queues a message keeps its original age, so give the DLQ a longer retention than the source queue. That lowers the risk of messages expiring before anyone looks.',
      ],
      callouts: [
        callout('warning', 'Retention example', 'A message that sat 1 day in the source queue lasts only 3 more days in a DLQ with 4-day retention.', ['f21']),
      ],
      metrics: [
        metric('src', 'Source retention', '4 days'),
        metric('dlqr', 'DLQ retention', '14 days'),
      ],
      facts: ['f10', 'f18', 'f20', 'f21'],
      scene: scene(
        'The encode queue feeds the dead-letter queue. Notes show the retry limit, ordering and retention choices. Retention values are illustrative.',
        [...pipeline(), worker(1, { state: 'active' }), worker(2, { state: 'active' }), dlq({ badge: 'retention > source' }), node('order', 'note', 'Order can break', 10, 7, { sub: 'later jobs go first', state: 'slow' })],
        [...pipeEdges(), deliver(1, { active: true }), deliver(2, { active: true }), edge('q-dlq', 'q', 'dlq', { style: 'error', label: 'after N tries' })],
        [packet('q-w1', { style: 'async' }), packet('q-dlq', { style: 'error', delayMs: 900 })],
        ['async', 'error'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Recap: retry, cap, park, fix',
      body: [
        'A visibility timeout turns a worker crash into a retry. That is great for temporary failures and terrible for a poison message, which fails every time.',
        'Count deliveries and cap them. When the cap is hit, move the message to a dead-letter queue instead of deleting it. Alarm on the DLQ, fix the root cause, and redrive within its retention period.',
        'Tag messages with their source so one bad sender’s messages can be moved aside, reducing the backlog it causes for everyone else.',
      ],
      facts: ['f2', 'f5', 'f6', 'f7', 'f8', 'f11', 'f17', 'f21'],
      scene: scene(
        'The full pipeline: gateway, encode queue, two encoders, and a dead-letter queue watched by the on-call engineer.',
        [...pipeline(), worker(1, { state: 'active' }), worker(2, { state: 'active' }), dlq({ state: 'active' }), ops()],
        [...pipeEdges(), deliver(1, { active: true }), deliver(2, { active: true }), edge('q-dlq', 'q', 'dlq', { style: 'error', label: 'max tries hit' }), edge('ops-dlq', 'ops', 'dlq', { label: 'alarm' }), edge('dlq-q', 'dlq', 'q', { style: 'async', label: 'redrive' })],
        [packet('q-w1', { style: 'async' }), packet('q-w2', { style: 'async', delayMs: 500 })],
        ['async', 'error'],
      ),
    }),
  ],
  wwh: {
    why: [
      'A queue makes failed work visible again for another attempt, so a message that always fails could be received forever, crashing workers and delaying healthy messages.',
      'Deleting a failed message loses data; a dead-letter queue keeps it, within its retention period, for debugging and reprocessing.',
    ],
    when: [
      'Any queue with at-least-once delivery where an unfinished message becomes visible again, as with a visibility timeout.',
      'When some messages can fail permanently because of bad input or a bug.',
    ],
    whenNot: [
      'On a FIFO queue whose consumers depend on the exact order of messages; skipping one can break the meaning of later ones.',
      'With a retry limit so low that one temporary glitch parks a healthy message.',
    ],
    how: [
      'Hide each message for a visibility timeout while a worker processes it, and delete it only after success.',
      'Count deliveries per message and set a maximum.',
      'When the maximum is reached, write the message to a dead-letter queue, then remove it from the main queue (or let the broker’s redrive policy do it).',
      'Alarm on the DLQ, fix the root cause, then redrive the messages back.',
      'Tag messages with their source and move a consistently failing source to a low-priority queue.',
    ],
    tradeoffs: [
      'Low retry limit: fewer wasted retries, but temporary failures get parked.',
      'High retry limit: more chances for temporary failures, but poison messages burn more worker time.',
      'A DLQ keeps data for as long as its retention allows, but can break message order and needs a human or tool to drain it.',
    ],
    facts: ['f2', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12', 'f14', 'f17', 'f18', 'f19', 'f20', 'f21'],
  },
  quiz: [
    {
      q: 'An encoder crashes halfway through a job. Why can another encoder receive the same job later?',
      options: [
        'The broker copies every job to all encoders',
        'The job was hidden for a visibility timeout and became visible again when it ran out',
        'The gateway notices the crash and resends the upload',
        'The crashed encoder deleted the job before starting',
      ],
      answer: 1,
      explain: 'The job stays in the queue while hidden. If the worker crashes, the timeout expires and the job is visible again, so another worker can receive it.',
      facts: ['f2'],
    },
    {
      q: 'One message crashes every encoder that touches it. What should happen after it fails the maximum number of deliveries?',
      options: [
        'Delete it so the workers stop crashing',
        'Keep retrying; more workers will eventually succeed',
        'Write it to a dead-letter queue, then remove it from the main queue',
        'Shut down the queue until someone fixes the bug',
      ],
      answer: 2,
      explain: 'Deleting it loses data. A dead-letter queue keeps it aside so a human can debug it and move it back after the fix.',
      facts: ['f7', 'f8'],
    },
    {
      q: 'An SQS **standard** queue and its DLQ both keep messages 4 days. A message spent 1 day in the source queue before it was dead-lettered. How long can it stay in the DLQ?',
      options: ['4 days', '5 days', '3 days', 'Forever'],
      answer: 2,
      explain: 'In SQS standard queues the expiry follows the original enqueue time, so only 3 days are left. (A FIFO queue resets the timestamp, giving the full 4 days.) Give the DLQ longer retention than the source.',
      facts: ['f21', 'f22'],
    },
  ],
  sources: [
    { id: 'f1', claim: "In UDS's example, an API gateway uploads a video to the file store, writes a message with a link to the uploaded file to a channel and answers 202 Accepted; the encoding service later reads the message, and because a request is deleted from the channel only once it is processed successfully, it is picked up again and retried if the encoding service fails to handle it.", cite: "UDS pp.236–237" },
    { id: 'f2', claim: "While a consumer instance processes a message, the message stays in the channel but other instances cannot read it for the length of a visibility timeout; if the instance crashes, the message becomes visible to other instances when the timeout triggers, and when the instance finishes it deletes the message from the channel.", cite: "UDS p.241" },
    { id: 'f3', claim: "These channel guarantees (at-least-once delivery plus a visibility timeout) are similar to those of managed services such as Amazon SQS and Azure Queue Storage.", cite: "UDS p.241" },
    { id: 'f4', claim: "Deleting a message before processing it risks losing it if the consumer crashes in between; deleting it only after processing risks reading it again if the consumer crashes before the delete, so the consumer should make processing idempotent and delete only after processing.", cite: "UDS p.241" },
    { id: 'f5', claim: "If processing a specific message fails with an error every time, the visibility timeout keeps handing it to another instance, so to stop it being picked up forever the number of times the same message can be read from the channel must be limited.", cite: "UDS p.242" },
    { id: 'f6', claim: "To enforce a maximum number of retries the broker can stamp each message with a counter of how many times it has been delivered; if the broker does not support this, the consumer can implement it.", cite: "UDS p.242" },
    { id: 'f7', claim: "A consumer should not delete a message it could not process, because that loses data; instead it can remove the message from the channel after writing it to a dead letter channel, a channel that buffers messages that were retried too many times.", cite: "UDS p.242" },
    { id: 'f8', claim: "Messages in the dead letter channel are set aside so they do not pollute the main channel and waste the consumer's resources; a human can inspect them to debug the failure and, once the root cause is fixed, move them back to the main channel to be reprocessed.", cite: "UDS p.242" },
    { id: 'f9', claim: "One cause of backlogs is a consumer that fails on a fraction of messages, which are picked up again until they end up in the dead letter channel; this wastes the consumer's resources and delays healthy messages.", cite: "UDS p.243" },
    { id: 'f10', claim: "A single producer that emits poisonous messages which repeatedly fail can degrade the consumer and create a backlog, because those messages are processed several times before they reach the dead-letter channel, so it is important to deal with them before that happens.", cite: "UDS p.243" },
    { id: 'f11', claim: "If messages carry an identifier of their source, the consumer can treat a source whose messages fail consistently, such as one user, differently: it moves those messages to a low-priority channel without processing them and reads that channel less often, isolating the damage one bad user can do to others.", cite: "UDS pp.243–244" },
    { id: 'f12', claim: "Requests that crash the servers handling them because of a bug are sometimes called poison pills; since the bug is in the code, deploying to more data centers or regions does not help if those requests can land anywhere.", cite: "UDS p.265" },
    { id: 'f13', claim: "Partitioning the stack by user limits the blast radius: with 6 service instances split into 3 partitions, a noisy or poisonous user can only affect 33 percent of users, and this use of partitions is called the bulkhead pattern.", cite: "UDS pp.265–266" },
    { id: 'f14', claim: "In a bank pricing system, a bug made one type of pricing request crash the worker; on a transacted queue the dead worker's lock timed out and the request went back on the queue for another worker to pick up and die, with no maximum retry limit configured, which Martin Fowler calls a catastrophic failover.", cite: "BM p.154" },
    { id: 'f15', claim: "The pricing team fixed the bug, configured a maximum retry, and built a message hospital (dead letter queue) where failed messages went, with a UI to view those messages and retry them.", cite: "BM p.154" },
    { id: 'f16', claim: "A dead letter queue stores messages that the messaging system cannot or should not deliver; reasons vary by system and include a full queue, a message that is too large, an expired time to live, or a message rejected more times than allowed.", cite: "Wikipedia: Dead letter queue" },
    { id: 'f17', claim: "Dead letter queues are usually managed with monitoring and alerting.", cite: "Wikipedia: Dead letter queue" },
    { id: 'f18', claim: "In Amazon SQS a redrive policy sets maxReceiveCount, the number of times a consumer can receive a message from the source queue before it is moved to the dead-letter queue; with a value of 1, a single failure moves the message, so it should be high enough to allow sufficient retries.", cite: "Docs: Amazon SQS Developer Guide, \"Using dead-letter queues in Amazon SQS\" § Using policies for dead-letter queues" },
    { id: 'f19', claim: "Once messages are in an SQS dead-letter queue you can examine logs for the exceptions that moved them, analyze their contents, check whether the consumer was given enough time to process them, and move them back out with dead-letter queue redrive.", cite: "Docs: Amazon SQS Developer Guide, \"Using dead-letter queues in Amazon SQS\"" },
    { id: 'f20', claim: "AWS advises against a dead-letter queue on a FIFO queue when you must not break the exact order of messages, for example edit instructions for a video editing suite where changing their order changes the meaning of later edits.", cite: "Docs: Amazon SQS Developer Guide, \"Using dead-letter queues in Amazon SQS\"" },
    { id: 'f21', claim: "For SQS standard queues a message's expiry follows its original enqueue timestamp, so a message that spent 1 day in the source queue is deleted after 3 days in a dead-letter queue with 4-day retention; AWS recommends making the dead-letter queue's retention longer than the source queue's.", cite: "Docs: Amazon SQS Developer Guide, \"Using dead-letter queues in Amazon SQS\" § Understanding message retention periods for dead-letter queues" },
    { id: 'f22', claim: "For SQS FIFO queues the enqueue timestamp resets when a message moves to the dead-letter queue, so in the same example the message stays the full 4 days.", cite: "Docs: Amazon SQS Developer Guide, \"Using dead-letter queues in Amazon SQS\" § Understanding message retention periods for dead-letter queues" },
  ],
}

export default lesson
