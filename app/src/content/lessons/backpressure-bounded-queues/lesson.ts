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

// The order-event pipeline, its rates and queue sizes are an illustrative scenario. The 1.1 s queueing example is SRE's (f23).
const producer = (n: 1 | 2, extra: Partial<DNode> = {}) =>
  node(`p${n}`, 'server', `Checkout ${n}`, 1, n === 1 ? 2 : 6, extra)
const queue = (extra: Partial<DNode> = {}) => node('q', 'queue', 'Order events', 6, 4, extra)
const consumer = (extra: Partial<DNode> = {}) => node('c', 'worker', 'Order writer', 10, 4, extra)
const toQueue = (n: 1 | 2, extra: Partial<DEdge> = {}) => edge(`p${n}-q`, `p${n}`, 'q', { style: 'async', ...extra })
const toConsumer = (extra: Partial<DEdge> = {}) => edge('q-c', 'q', 'c', { style: 'async', ...extra })
const flow = (pExtra: Partial<DEdge> = {}, cExtra: Partial<DEdge> = {}) =>
  [toQueue(1, { active: true, ...pExtra }), toQueue(2, { active: true, ...pExtra }), toConsumer({ active: true, ...cExtra })]

const lesson: Lesson = {
  num: 62,
  slug: 'backpressure-bounded-queues',
  title: 'Backpressure & bounded queues',
  summary: 'When producers outrun consumers you can buffer, drop or push back, or combine them. See why an unbounded queue only hides overload, and how bounded queues, backpressure and load shedding keep latency and memory in check.',
  level: 'Intermediate',
  minutes: 11,
  prereqs: ['message-queues', 'latency-throughput'],
  learn: [
    'The three choices: buffer, drop or push back',
    'Why an unbounded queue hides overload',
    'Bound the queue and choose a full-queue policy',
    'Shed load fast when the server is full',
    'Watch queue wait time and scale out',
  ],
  steps: [
    step({
      id: 'too-fast',
      short: 'Producers outrun you',
      kind: 'problem',
      title: 'Producers are faster than the consumer',
      body: [
        'Two checkout servers publish an event for every order. One order writer reads the events and saves them. On a normal day it keeps up easily.',
        'Then a flash sale starts. Orders arrive at 3,000 per second, but the writer can handle only 1,000. Something has to give.',
        'Broadly there are three responses: **buffer** the extra messages, **drop** them, or **push back** and make the producers slow down. Real systems often combine them.',
      ],
      callouts: [
        callout('key-idea', 'Three options', 'When producers send faster than consumers can process, a system can drop messages, buffer them in a queue, or apply backpressure.', ['f1']),
      ],
      metrics: [
        metric('in', 'Arriving', '3,000/s', [], true),
        metric('out', 'Processed', '1,000/s'),
      ],
      facts: ['f1'],
      scene: scene(
        'Two checkout servers send order events into a queue faster than the single order writer can read them. Rates are illustrative.',
        [producer(1, { state: 'active' }), producer(2, { state: 'active' }), queue({ state: 'active' }), consumer({ state: 'slow', badge: '1,000/s max' })],
        flow({ label: 'orders' }),
        [packet('p1-q', { style: 'async', count: 3 }), packet('p2-q', { style: 'async', count: 3, delayMs: 300 }), packet('q-c', { style: 'async', durationMs: 1800 })],
        ['async'],
      ),
    }),
    step({
      id: 'unbounded',
      short: 'Buffer everything',
      kind: 'naive',
      title: 'First try: an unbounded queue absorbs it',
      body: [
        'The easy answer is to let the queue grow. Producers wait only for the broker to confirm it stored each event, not for it to be processed. Nothing is dropped, and after the sale the writer catches up, as long as it then has spare capacity. Message brokers generally allow this when consumers are slow.',
        'For a short spike, it works. The queue smooths the peak and the consumer reads at its own pace.',
      ],
      callouts: [
        callout('good-to-know', 'Broker default', 'Faced with slow consumers, message brokers generally allow unbounded queueing, though it can depend on configuration.', ['f5']),
      ],
      whatChanged: ['Queue has no size limit'],
      metrics: [metric('depth', 'Queue depth', '20,000', [], true)],
      facts: ['f5', 'f6', 'f11', 'f20'],
      scene: scene(
        'The queue grows to hold every extra order event while the writer keeps reading at its own pace. Depth is illustrative.',
        [producer(1, { state: 'active' }), producer(2, { state: 'active' }), queue({ state: 'active', badge: 'no limit' }), consumer({ state: 'active' })],
        flow(),
        [packet('p1-q', { style: 'async', count: 3 }), packet('p2-q', { style: 'async', count: 3, delayMs: 300 }), packet('q-c', { style: 'async', durationMs: 1800 })],
        ['async'],
      ),
    }),
    step({
      id: 'latency-grows',
      short: 'Waiting is latency',
      kind: 'break',
      title: 'Every queued message is waiting time',
      body: [
        'In this example the sale lasts an hour, not a minute. Arrivals stay above what the writer can delete, so the backlog keeps growing. Even when arrivals fall back to equal the writer’s rate, the backlog only stops growing. It shrinks only once the writer has spare capacity.',
        'A message at the back of a long queue waits for everything ahead of it. Delivery that normally takes a fraction of a second can now take much longer. SRE’s example: with a queue 10× the thread count and 100 ms per request, a request admitted when the queue is full waits for ten rounds ahead of it and takes **1.1 seconds**, mostly waiting. (Servers usually reject new arrivals once the queue is full.)',
      ],
      callouts: [
        callout('key-idea', 'Bimodal', 'With no backlog the system works as expected. With a backlog it is degraded, and the longer it builds, the more time or resources it takes to drain.', ['f13']),
      ],
      metrics: [
        metric('work', 'Work per request', '100 ms', ['f23']),
        metric('total', 'Admitted at full queue', '1.1 s', ['f23'], true),
      ],
      facts: ['f6', 'f12', 'f13', 'f22', 'f23'],
      scene: scene(
        'The queue keeps growing because arrivals exceed what the writer processes, and each new message waits longer.',
        [producer(1, { state: 'active' }), producer(2, { state: 'active' }), queue({ state: 'slow', badge: 'backlog growing' }), consumer({ state: 'slow' })],
        flow({}, { label: 'oldest first' }),
        [packet('p1-q', { style: 'async', count: 3 }), packet('p2-q', { style: 'async', count: 3, delayMs: 300 }), packet('q-c', { style: 'async', durationMs: 2600 })],
        ['async'],
      ),
    }),
    step({
      id: 'memory-runs-out',
      short: 'Memory runs out',
      kind: 'break',
      title: 'An unbounded queue eventually breaks',
      body: [
        'The queue lives somewhere. In this example it is in memory: about 20 minutes into the sale it reaches 2.4 million events, no longer fits, and the broker crashes. A broker that spills to disk instead may survive, but each message can take longer and overall throughput can **drop**, right when you need more.',
        'Worse, in this example the producers never noticed. Each send was confirmed, so the unbounded queue hid the overload until it failed.',
      ],
      callouts: [
        callout('warning', 'Ask the question early', 'If you buffer in a queue, know what happens as it grows: a crash when it no longer fits in memory, or slower processing when it spills to disk.', ['f3']),
      ],
      metrics: [metric('depth', 'Queue depth at minute 20', '2.4 M', [], true)],
      facts: ['f3', 'f7'],
      scene: scene(
        'In this illustrative example the queue runs out of memory and fails at minute 20 (2,000 extra events per second), while the producers keep sending into it.',
        [producer(1, { state: 'active', tag: 'unaware' }), producer(2, { state: 'active', tag: 'unaware' }), queue({ state: 'failed', badge: 'out of memory' }), consumer({ state: 'dimmed' })],
        [toQueue(1, { active: true, style: 'error' }), toQueue(2, { active: true, style: 'error' }), toConsumer({ broken: true })],
        [packet('p1-q', { style: 'error', count: 3, dropAt: 0.9 }), packet('p2-q', { style: 'error', count: 3, delayMs: 300, dropAt: 0.9 })],
        ['async', 'error'],
      ),
    }),
    step({
      id: 'bounded-backpressure',
      short: 'Bound it, push back',
      kind: 'technique',
      title: 'Give the queue a limit, then decide what “full” means',
      body: [
        'Put a **cap** on the queue, say 5,000 messages. A cap alone does not decide what happens when it is full: you configure a policy. One policy is to make the producer **wait** before it can add more. That waiting is **backpressure**: the slow consumer’s pace travels back up to the producer. The other common policy is to reject or drop, which the next step covers.',
        'With blocking, overload becomes visible where it starts. The checkout servers slow down, nothing is deliberately dropped at this queue, and the queue never grows past what you planned for. The wait does not vanish, though: it moves upstream to whoever called the checkout servers.',
      ],
      callouts: [
        callout('good-to-know', 'A possible mitigation', 'FoSA gives adding a queue for back pressure as one example of a straightforward refactoring that can ease a throughput bottleneck.', ['f26']),
        callout('good-to-know', 'You already use this', 'DDIA notes that Unix pipes and TCP use backpressure: a small fixed-size buffer, and when it is full the sender is blocked until the reader takes data out.', ['f2']),
      ],
      whatChanged: ['+ Queue limit: 5,000 (illustrative)', 'Full-queue policy: block'],
      metrics: [metric('depth', 'Queue depth', '5,000 max', [], true)],
      facts: ['f1', 'f2', 'f26'],
      scene: scene(
        'The queue is full at its limit, so it signals the checkout servers to wait before sending more.',
        [producer(1, { state: 'slow', badge: 'waiting' }), producer(2, { state: 'slow', badge: 'waiting' }), queue({ state: 'active', badge: 'full: 5,000/5,000' }), consumer({ state: 'active' })],
        [...flow(), edge('bp1', 'q', 'p1', { style: 'response', label: 'wait', active: true }), edge('bp2', 'q', 'p2', { style: 'response', label: 'wait', active: true })],
        [packet('bp1', { style: 'response' }), packet('bp2', { style: 'response', delayMs: 300 }), packet('q-c', { style: 'async', durationMs: 1800 })],
        ['async', 'response'],
      ),
    }),
    step({
      id: 'shed-load',
      short: 'Fail fast with 503',
      kind: 'technique',
      title: 'When a server is full, reject quickly',
      body: [
        'A server has little control over how many requests reach it, and under extreme load it typically runs out of memory, threads or sockets before the OS connection queue fills. So a server at capacity should **reject** the excess fast with a *503 Service Unavailable*, so it can spend its resources on the work it already accepted. That is **load shedding**.',
        'Be picky about what you drop. You can reject low-priority work first, or the oldest requests, since those will be the first to time out and be retried. Rejecting a new arrival is different from expiring work that is already queued, which needs to know each request’s deadline.',
      ],
      callouts: [
        callout('good-to-know', 'Stale requests are worthless', 'If a search has waited 10 seconds in a queue, the user has probably refreshed. Switching to LIFO or using CoDel can help remove such requests, and works well combined with propagating deadlines.', ['f25']),
        callout('warning', 'Rejecting is not free', 'The server may still pay for the TLS handshake and reading the request. If load keeps rising, even rejecting becomes too expensive.', ['f19']),
      ],
      whatChanged: ['+ Concurrency counter', '+ 503 when over the limit'],
      facts: ['f16', 'f17', 'f18', 'f19', 'f22', 'f25'],
      scene: scene(
        'An external caller hits a full API server and is turned away immediately with a 503 while accepted work continues. The in-flight limit is illustrative.',
        [node('user', 'client', 'Shopper', 0, 4, { state: 'active' }), node('api', 'server', 'Checkout API', 4, 4, { state: 'active', badge: 'in flight: 200/200' }), consumer({ state: 'active', label: 'Order writer' })],
        [edge('u-api', 'user', 'api', { active: true, label: 'new order' }), edge('api-c', 'api', 'c', { style: 'async', active: true, label: 'accepted work' })],
        [packet('u-api'), packet('u-api', { style: 'error', reverse: true, delayMs: 900 }), packet('api-c', { style: 'async', count: 2 })],
        ['request', 'async', 'error'],
      ),
    }),
    step({
      id: 'size-the-queue',
      short: 'Size the queue',
      kind: 'technique',
      title: 'How big should the queue be?',
      body: [
        'For fairly steady traffic, it is usually better to keep the queue **small** compared with the thread pool, for example half its size or less. The server then rejects requests early, as soon as it cannot sustain the incoming rate, instead of letting them wait.',
        'Bursty traffic is different. It may do better with a queue sized from how many threads are busy, how long each request takes, and how big and frequent the bursts are, as long as the extra wait is acceptable to callers.',
      ],
      callouts: [
        callout('good-to-know', 'No queue at all', 'Gmail often uses queueless servers and relies on failing over to other server tasks when threads are full.', ['f24']),
      ],
      metrics: [
        metric('threads', 'Worker threads', '100'),
        metric('qmax', 'Queue limit', '50', [], true),
      ],
      facts: ['f22', 'f24'],
      scene: scene(
        'A server with a thread pool and a short queue in front of it. Thread and queue sizes are illustrative.',
        [producer(1, { state: 'active', label: 'Requests' }), queue({ label: 'Request queue', badge: '≤ 50% of threads' }), consumer({ label: 'Thread pool', state: 'active', sub: '100 threads' })],
        [toQueue(1, { active: true }), toConsumer({ active: true })],
        [packet('p1-q', { style: 'async', count: 2 }), packet('q-c', { style: 'async', delayMs: 400, count: 2 })],
        ['async'],
      ),
    }),
    step({
      id: 'watch-age',
      short: 'Watch message age',
      kind: 'technique',
      title: 'Measure how long messages wait, then scale',
      body: [
        'Watch how long messages **wait**, not just how many there are: compare the time the broker wrote each message with the time it was first read, and track the average. A rising wait is an early warning that a backlog is forming.',
        'Backpressure and shedding protect a service, but protection alone does not add capacity. To handle more load the service must scale out, which is why they are usually paired with **autoscaling**. In this example, the policy adds a writer when the wait rises.',
      ],
      callouts: [
        callout('good-to-know', 'Clocks are not perfect', 'The two timestamps come from different clocks, but the wait time is still a good warning sign.', ['f15']),
        callout('warning', 'Draining looks like a spike', 'A consumer that restarts after a minute and drains its backlog sees a burst of work, even though the real request rate never changed.', ['f8']),
      ],
      whatChanged: ['+ Alarm on queue wait time', '+ Autoscale consumers (example policy)'],
      metrics: [metric('age', 'Average wait in queue', '2 s', [], true)],
      facts: ['f8', 'f14', 'f15', 'f21'],
      scene: scene(
        'In this example, an alarm on average queue wait adds a second order writer, and the two writers drain the queue together.',
        [producer(1, { state: 'active' }), producer(2, { state: 'active' }), queue({ state: 'active', badge: 'wait alarm' }), consumer({ state: 'active' }), node('c2', 'worker', 'Order writer 2', 10, 7, { state: 'new' })],
        [...flow(), edge('q-c2', 'q', 'c2', { style: 'async', active: true, label: 'scaled out' })],
        [packet('p1-q', { style: 'async', count: 2 }), packet('p2-q', { style: 'async', count: 2, delayMs: 300 }), packet('q-c', { style: 'async' }), packet('q-c2', { style: 'async', delayMs: 450 })],
        ['async'],
      ),
    }),
    step({
      id: 'which-option',
      short: 'Block, drop or buffer',
      kind: 'tradeoff',
      title: 'Three responses to overload: which fits?',
      body: [
        '**Drop**: an occasional drop can be fine for periodic samples when a newer value will come soon and the application tolerates gaps. It is wrong when every message counts, like events for accepted orders or counters. (Rejecting a new order *before* accepting it is a different thing: the shopper can retry.)',
        '**Buffer**: smooths short spikes, but it adds latency and must have a limit, or it just delays the failure. Once that limit is reached, you are back to dropping or blocking.',
        '**Block**: avoids deliberate drops at this queue and protects its memory, but the producer has to wait for room, and that wait can spread upstream. It does not by itself make messages durable or bound end-to-end latency.',
      ],
      callouts: [
        callout('warning', 'Silent drops', 'Even where dropping is acceptable, if many messages vanish the metrics can be wrong without anyone noticing at first.', ['f4']),
      ],
      facts: ['f1', 'f2', 'f4', 'f11', 'f20', 'f23'],
      scene: scene(
        'Three responses to overload: buffer up to the limit, then block the producer or drop the message.',
        [producer(1, { state: 'slow', badge: 'block' }), producer(2, { state: 'active' }), queue({ state: 'active', badge: 'buffer to limit' }), consumer({ state: 'active' }), node('drop', 'note', 'Drop', 6, 7, { sub: 'only if a newer value comes', state: 'dimmed' })],
        [...flow(), edge('bp1', 'q', 'p1', { style: 'response', label: 'wait', active: true }), edge('q-drop', 'q', 'drop', { style: 'error', label: 'shed' })],
        [packet('bp1', { style: 'response' }), packet('p2-q', { style: 'async' }), packet('q-drop', { style: 'error', delayMs: 600, dropAt: 0.7 }), packet('q-c', { style: 'async', delayMs: 300 })],
        ['async', 'response', 'error'],
      ),
    }),
    step({
      id: 'tcp-case',
      short: 'TCP does it already',
      kind: 'case',
      title: 'Case: TCP flow control is backpressure',
      body: [
        'The receiver keeps data the application has not read yet in a **receive buffer**. With every acknowledgment, it tells the sender how much data it can take, based on that buffer: the *receive window*.',
        'A sender that follows the protocol avoids sending more than fits. When the application reads slowly, the window shrinks and the sender pauses new data. UDS compares this to service-level rate limiting, except it applies per connection rather than per API key or IP address.',
      ],
      metrics: [metric('window', 'Receive window left', '16 KB', [], true)],
      facts: ['f9', 'f10'],
      scene: scene(
        'A sender sends data to a receiver, and each acknowledgment carries the receive buffer size the sender may fill. The window size is illustrative.',
        [node('snd', 'server', 'Sender', 2, 4, { state: 'active' }), node('rcv', 'server', 'Receiver', 10, 4, { state: 'active', badge: 'buffer: 16 KB free' })],
        [edge('s-r', 'snd', 'rcv', { active: true, label: 'segments', bidirectional: true })],
        [packet('s-r', { count: 2 }), packet('s-r', { style: 'response', reverse: true, delayMs: 1000 })],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Recap: every queue needs a limit',
      body: [
        'When producers outrun consumers, you can buffer, drop or push back, or combine them. An unbounded queue just postpones the failure and adds latency while it waits.',
        'Bound the queue and choose what happens when it is full. Inside your system, blocking producers is one option. At the edge, shed load fast with a 503. For steady traffic, short queues usually work better.',
        'Watch how long messages wait in the queue, and add consumers when it rises. Protection buys time, but protection alone does not add capacity.',
      ],
      facts: ['f1', 'f2', 'f3', 'f7', 'f13', 'f15', 'f17', 'f21', 'f24'],
      scene: scene(
        'A bounded queue between checkout servers and order writers, with backpressure to producers and autoscaled consumers.',
        [producer(1, { state: 'active' }), producer(2, { state: 'active' }), queue({ state: 'active', badge: 'bounded' }), consumer({ state: 'active' }), node('c2', 'worker', 'Order writer 2', 10, 7, { state: 'active' })],
        [...flow(), edge('bp1', 'q', 'p1', { style: 'response', label: 'wait when full' }), edge('q-c2', 'q', 'c2', { style: 'async', active: true })],
        [packet('p1-q', { style: 'async' }), packet('p2-q', { style: 'async', delayMs: 300 }), packet('q-c', { style: 'async' }), packet('q-c2', { style: 'async', delayMs: 450 })],
        ['async', 'response'],
      ),
    }),
  ],
  wwh: {
    why: [
      'If producers send faster than consumers process, messages must be buffered, dropped or pushed back; ignoring it lets the queue grow until latency, memory or throughput fail.',
      'Backpressure makes overload visible at its source instead of hiding it in an ever-growing queue.',
    ],
    when: [
      'Bound in-memory queues and buffers, and choose a full-queue policy; blocking producers is one option inside systems you control.',
      'Shed load with fast rejections at a server that is at capacity.',
      'Use a larger, still bounded, queue for bursty traffic and short spikes when clients do not need a prompt reply and the extra wait is acceptable.',
    ],
    whenNot: [
      'Do not rely on queueing alone when the consumer can never catch up; the backlog only grows.',
      'Do not drop messages where every one counts, such as events for accepted orders or counters.',
    ],
    how: [
      'Set a maximum queue length and decide what happens when it is full.',
      'One full-queue policy is to block or slow the producer (backpressure), as TCP flow control and Unix pipes do; another is to reject or drop.',
      'At the edge, count in-flight requests and return 503 over a threshold, optionally rejecting low-priority or oldest requests first.',
      'Alarm on how long messages wait in the queue, and autoscale consumers.',
    ],
    tradeoffs: [
      'Buffer: smooths spikes, but adds latency and memory use, and must still be bounded.',
      'Drop: protects the system, but loses data; only for data that tolerates gaps.',
      'Block: no deliberate drops at that queue, but producers must wait and the wait can spread upstream.',
    ],
    facts: ['f1', 'f2', 'f3', 'f4', 'f7', 'f9', 'f11', 'f12', 'f13', 'f15', 'f17', 'f18', 'f20', 'f21', 'f23', 'f24'],
  },
  quiz: [
    {
      q: 'When a queue is full and backpressure is the chosen policy, what happens?',
      options: [
        'Drops the newest messages',
        'Blocks the producer from sending more until there is room',
        'Writes overflow messages to disk',
        'Sends every message twice to be safe',
      ],
      answer: 1,
      explain: 'Backpressure blocks the producer. DDIA gives Unix pipes and TCP as examples, with a small fixed-size buffer.',
      facts: ['f1', 'f2'],
    },
    {
      q: 'A server queue holds 10× as many requests as threads, and each request takes 100 ms on a thread. A request is admitted when the queue is full. Roughly how long does it take?',
      options: ['100 ms', '200 ms', '1.1 s', '10 s'],
      answer: 2,
      explain: 'It waits for the ten rounds ahead of it, then is processed itself: about 1.1 seconds, mostly in the queue.',
      facts: ['f23'],
    },
    {
      q: 'Load shedding and backpressure are in place, but traffic keeps climbing for days. The order writers are the bottleneck. Which action adds capacity?',
      options: [
        'A bigger, unbounded queue',
        'A longer visibility timeout',
        'Scaling out, usually with autoscaling',
        'Switching the queue from LIFO to FIFO',
      ],
      answer: 2,
      explain: 'These mechanisms protect a service from overload, but protection alone does not add capacity. Scaling out the writers does.',
      facts: ['f21'],
    },
  ],
  sources: [
    { id: 'f1', claim: "When producers send messages faster than consumers can process them, a system broadly has three options: drop messages, buffer them in a queue, or apply backpressure, which blocks the producer from sending more.", cite: "DDIA p.449" },
    { id: 'f2', claim: "Unix pipes and TCP use backpressure: they have a small fixed-size buffer, and when it fills up the sender is blocked until the recipient takes data out of the buffer.", cite: "DDIA pp.449–450" },
    { id: 'f3', claim: "If messages are buffered in a queue, you need to know what happens as the queue grows: does the system crash when the queue no longer fits in memory, or does it write messages to disk, and how does that affect performance?", cite: "DDIA p.450" },
    { id: 'f4', claim: "Whether losing messages is acceptable depends on the application: an occasional missing sensor reading or periodic metric matters little because a newer value soon follows, but when counting events every lost message makes a counter wrong.", cite: "DDIA p.450" },
    { id: 'f5', claim: "Faced with slow consumers, message brokers generally allow unbounded queueing rather than dropping messages or applying backpressure, although this can depend on configuration.", cite: "DDIA p.451" },
    { id: 'f6', claim: "A producer usually waits only for the broker to confirm it has buffered a message; delivery to consumers often happens within a fraction of a second, but sometimes significantly later if there is a queue backlog.", cite: "DDIA p.451" },
    { id: 'f7', claim: "Most message brokers assume their queues are short; if a broker must buffer many messages because consumers are slow, perhaps spilling them to disk, each message takes longer to process and overall throughput may degrade.", cite: "DDIA p.452" },
    { id: 'f8', claim: "After a stream processor is shut down for a minute during a redeploy, it processes the backlog when it returns; measured by processing time this looks like a sudden spike of requests although the real request rate was steady.", cite: "DDIA pp.475–476" },
    { id: 'f9', claim: "In TCP flow control the receiver keeps incoming segments not yet read by the application in a receive buffer and tells the sender the buffer's size whenever it acknowledges a segment; a sender that follows the protocol avoids sending more data than fits in that buffer.", cite: "UDS pp.38–39" },
    { id: 'f10', claim: "TCP flow control is similar to rate-limiting at the service level, except that TCP limits each connection rather than an API key or IP address.", cite: "UDS p.39" },
    { id: 'f11', claim: "A channel between producer and consumer lets the consumer read at its own pace, so it smooths out load spikes; the extra hop raises latency, more so when the channel has a large backlog.", cite: "UDS p.237" },
    { id: 'f12', claim: "As long as messages arrive no faster than they are deleted, everything is fine; when the consumer cannot keep up with the producer, a backlog builds up.", cite: "UDS pp.242–243" },
    { id: 'f13', claim: "A messaging channel makes a system bimodal: with no backlog it works as expected, with a backlog it is degraded, and the longer the backlog builds, the more resources or time it takes to drain.", cite: "UDS p.243" },
    { id: 'f14', claim: "Backlogs can come from more or faster producers, a consumer whose processing has slowed, or a consumer repeatedly failing on some messages.", cite: "UDS p.243" },
    { id: 'f15', claim: "To detect backlogs, measure how long a message waits in the channel before its first read, by comparing the broker's write timestamp with the time it was read; the two clocks are not perfectly synchronized, but this is generally a good warning sign.", cite: "UDS p.243" },
    { id: 'f16', claim: "The operating system has a per-port connection queue with limited capacity, but under extreme load a server usually crawls to a halt before that limit as it runs out of memory, threads, sockets or files, so response times grow until it becomes unavailable.", cite: "UDS p.279" },
    { id: 'f17', claim: "A server at capacity should reject excess requests; it can count concurrent requests, compare the count with a threshold near its capacity, and fail fast with a 503 (Service Unavailable), which is called load shedding.", cite: "UDS pp.279–280" },
    { id: 'f18', claim: "When shedding load, a server can reject only low-priority requests, or reject the oldest requests first because they will be the first to time out and be retried.", cite: "UDS p.280" },
    { id: 'f19', claim: "Rejecting a request still costs something, such as opening a TLS connection and reading the request, so if load keeps rising the cost of rejecting eventually degrades the server.", cite: "UDS p.280" },
    { id: 'f20', claim: "Load leveling puts a messaging channel between clients and a service when clients do not expect a prompt response; it handles short-lived spikes well, but if the service never catches up a large backlog builds.", cite: "UDS p.280" },
    { id: 'f21', claim: "Load shedding and load leveling protect a service from overload but do not handle more load; for that the service must scale out, which is why they are usually combined with autoscaling.", cite: "UDS pp.280–281" },
    { id: 'f22', claim: "Many thread-per-request servers put a queue in front of a thread pool; threads take requests off the queue, and usually a server rejects new requests when the queue is full.", cite: "SRE ch \"Addressing Cascading Failures\" § Queue Management" },
    { id: 'f23', claim: "Queued requests consume memory and add latency: if the queue holds 10 times as many requests as there are threads and each request takes 100 milliseconds on a thread, a request arriving at a full queue takes 1.1 seconds, mostly spent waiting.", cite: "SRE ch \"Addressing Cascading Failures\" § Queue Management" },
    { id: 'f24', claim: "For fairly steady traffic it is usually better to keep the queue small relative to the thread pool (for example 50% or less) so the server rejects requests early; Gmail often uses queueless servers and fails over to other tasks when threads are full, while bursty systems may size the queue from threads in use, processing time and the size and frequency of bursts.", cite: "SRE ch \"Addressing Cascading Failures\" § Queue Management" },
    { id: 'f25', claim: "Switching the queue from FIFO to LIFO, or using controlled delay (CoDel), can shed requests unlikely to be worth processing; if a search request has waited 10 seconds in a queue, the user has probably refreshed and the original answer will be ignored; this works well combined with propagating RPC deadlines through the stack.", cite: "SRE ch \"Addressing Cascading Failures\" § Load Shedding and Graceful Degradation" },
    { id: 'f26', claim: "An architecture risk can sometimes be mitigated by a straightforward refactoring such as adding a queue for back pressure to reduce a throughput bottleneck.", cite: "FoSA p.245" },
  ],
}

export default lesson
