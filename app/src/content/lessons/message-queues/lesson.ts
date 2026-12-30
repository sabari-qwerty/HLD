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

// The video-upload scenario follows UDS ch23 (f1, f4). Worker counts, queue depths and times are illustrative.
const user = (extra: Partial<DNode> = {}) => node('user', 'client', 'Uploader', 1, 4, extra)
const gateway = (extra: Partial<DNode> = {}) => node('gw', 'gateway', 'API gateway', 4, 4, { state: 'active', ...extra })
const queue = (extra: Partial<DNode> = {}) => node('q', 'queue', 'Encode queue', 7, 4, { state: 'new', ...extra })
const store = (extra: Partial<DNode> = {}) => node('files', 'storage', 'File store', 4, 1, extra)
const worker = (n: number, extra: Partial<DNode> = {}) => node(`w${n}`, 'worker', `Encoder ${n + 1}`, 10, 2 + n * 2, extra)
const userToGw = (label: string, extra: Partial<DEdge> = {}) => edge('u-gw', 'user', 'gw', { label, active: true, ...extra })
const gwToQ = (label: string, extra: Partial<DEdge> = {}) => edge('gw-q', 'gw', 'q', { style: 'async', label, active: true, ...extra })
const qToW = (n: number, extra: Partial<DEdge> = {}) => edge(`q-w${n}`, 'q', `w${n}`, { style: 'async', ...extra })

const lesson: Lesson = {
  num: 58,
  slug: 'message-queues',
  title: 'Message queues: why decouple',
  summary: 'Hand slow work to a queue instead of calling the worker directly, so an accepted request survives a worker crash, workers scale out, and spikes get smoothed. Then see what the queue costs and how scheduled jobs differ.',
  level: 'Intermediate',
  minutes: 12,
  prereqs: ['single-server-to-tiers', 'idempotency-keys-safe-retries'],
  learn: [
    'Why a fire-and-forget call loses work',
    'How a queue buffers work and retries it',
    'Queue a link to big files, not the file',
    'Competing consumers and watching the backlog',
    'Schedule-driven vs event-driven background jobs',
  ],
  steps: [
    step({
      id: 'slow-upload',
      short: 'Encoding is slow',
      kind: 'problem',
      title: 'A video upload can need minutes of work',
      body: [
        'Users upload videos. Each video must be encoded into formats for phones, tablets and TVs. Encoding can take **minutes**.',
        'Nobody wants to stare at a spinner that long. The gateway should hand off the encoding and reply without waiting for the encode result.',
      ],
      metrics: [metric('wait', 'Encoding time', 'minutes', ['f1'], true)],
      facts: ['f1'],
      scene: scene(
        'An uploader sends a video to the API gateway, which calls a single encoding service and waits for it.',
        [user({ state: 'active', tag: 'waiting…' }), gateway(), worker(1, { label: 'Encoder', state: 'slow', badge: 'busy for minutes' })],
        [userToGw('upload video'), edge('gw-w1', 'gw', 'w1', { label: 'encode, then reply', active: true })],
        [packet('u-gw'), packet('gw-w1', { delayMs: 900, durationMs: 2400 })],
      ),
    }),
    step({
      id: 'fire-and-forget',
      short: 'Fire and forget',
      kind: 'naive',
      title: 'First try: send the job and stop waiting',
      body: [
        'The beginner fix: the gateway sends the encode request straight to an encoder instance and replies to the user without waiting for the encode result. Nothing tracks the request after that. This is *fire-and-forget*.',
        'It is fast. The user gets an answer at once, and the encoder works in the background.',
      ],
      whatChanged: ['Gateway no longer waits for the encoder'],
      facts: ['f1'],
      scene: scene(
        'The gateway sends the encode request directly to the encoder and immediately replies to the uploader.',
        [user({ state: 'active' }), gateway(), worker(1, { label: 'Encoder', state: 'active' })],
        [userToGw('upload video', { bidirectional: true }), edge('gw-w1', 'gw', 'w1', { label: 'encode (no wait)', active: true })],
        [packet('u-gw'), packet('gw-w1', { delayMs: 900 }), packet('u-gw', { style: 'response', reverse: true, delayMs: 1000 })],
      ),
    }),
    step({
      id: 'crash-loses-job',
      short: 'A crash loses the job',
      kind: 'break',
      title: 'The encoder crashes, and the job is gone',
      body: [
        'Halfway through job 42, the encoder instance handling it crashes. Nothing tracked the request, so nobody retries it. The user was already told the upload went through, but video 42 will never be encoded.',
      ],
      callouts: [
        callout('good-to-know', 'Offline at send time', 'Direct messaging between producer and consumer generally assumes both stay online. A consumer that is offline can miss messages sent while it was unreachable.', ['f31']),
      ],
      facts: ['f1', 'f31'],
      scene: scene(
        'Job 42 reaches the encoder, which crashes while working on it; nothing tracked the request, so video 42 is never encoded.',
        [user({ tag: 'told it went through' }), gateway(), worker(1, { label: 'Encoder', state: 'failed', badge: 'crashed mid-job 42', sub: 'job 42 lost' })],
        [userToGw('upload video'), edge('gw-w1', 'gw', 'w1', { label: 'encode job 42', active: true })],
        [packet('u-gw'), packet('gw-w1', { delayMs: 900, once: true })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'add-queue',
      short: 'Put a queue between',
      kind: 'technique',
      title: 'Write the job to a queue first',
      body: [
        'Put a **message queue** (a broker) between the gateway and the encoder. The gateway writes a message such as “encode video 42”, waits only for the broker to confirm it has buffered it, and the upload API answers **202 Accepted**: accepted for processing, not finished.',
        'The encoder reads the message when it is ready. In this setup the message is deleted only **after** encoding succeeds. If the encoder crashes mid-job, the accepted message is still in the queue, so it is picked up again and retried.',
      ],
      callouts: [
        callout('key-idea', 'Neither side has to be up at the same time', 'The producer can post while the consumer is down, and the consumer can keep reading while the producer is down.', ['f13']),
        callout('good-to-know', 'Commands and events', 'A message has a header with metadata (for example a unique message ID) and a body. It is usually a *command* (“encode this”) or an *event* (“a video was uploaded”).', ['f3']),
        callout('warning', 'Buffered is not always durable', 'Some brokers keep messages only in memory; others, depending on configuration, write them to disk so they survive a broker crash. Check which one you have.', ['f29']),
      ],
      whatChanged: ['+ Message queue', 'Gateway answers 202 Accepted', 'Delete only after success'],
      facts: ['f2', 'f3', 'f4', 'f13', 'f15', 'f29'],
      scene: scene(
        'The gateway writes an encode message to the queue, the broker confirms it, and only then does the gateway reply 202 Accepted; the encoder pulls the message later and deletes it only after finishing.',
        [user({ state: 'active', tag: '202 Accepted' }), gateway(), queue({ badge: 'kept until done' }), worker(1, { label: 'Encoder', state: 'active' })],
        [userToGw('upload video', { bidirectional: true }), gwToQ('encode video 42', { bidirectional: true }), qToW(1, { label: 'pull, delete after success', active: true })],
        [packet('u-gw'), packet('gw-q', { style: 'async', delayMs: 900 }), packet('gw-q', { style: 'response', reverse: true, delayMs: 1800 }), packet('u-gw', { style: 'response', reverse: true, delayMs: 2700 }), packet('q-w1', { style: 'async', delayMs: 3000 })],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'claim-check',
      short: 'Queue a link (claim)',
      kind: 'technique',
      title: 'Queue a link to the file, not the file',
      body: [
        'Most brokers are designed for **small** messages, and even a photo can be several megabytes. So the gateway first uploads the video to a file store, then queues a message that holds only a **link** to it.',
        'The encoder reads the link and fetches the file itself. Large media stays out of the broker; only a small reference travels through the queue.',
      ],
      callouts: [
        callout('warning', 'Two channels can race', 'If the file store is not linearizable, the queue message can arrive before the store has replicated the file, and the worker may read an old version or nothing at all.', ['f12']),
      ],
      whatChanged: ['+ File store', 'Message carries a link'],
      facts: ['f4', 'f11', 'f12'],
      scene: scene(
        'The gateway uploads the video to the file store, queues a message holding only its link, and the encoder fetches the file using that link.',
        [user(), gateway(), store({ state: 'new', badge: 'video 42' }), queue({ state: 'active' }), worker(1, { label: 'Encoder', state: 'active' })],
        [
          userToGw('upload video'),
          edge('gw-files', 'gw', 'files', { label: '1. store file', active: true }),
          gwToQ('2. link to video 42'),
          qToW(1, { label: '3. read link', active: true }),
          edge('w1-files', 'w1', 'files', { label: '4. fetch file', active: true }),
        ],
        [packet('u-gw'), packet('gw-files', { delayMs: 900 }), packet('gw-q', { style: 'async', delayMs: 1600 }), packet('q-w1', { style: 'async', delayMs: 2300 }), packet('w1-files', { delayMs: 3000 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'competing-consumers',
      short: 'Competing consumers',
      kind: 'technique',
      title: 'Add workers that compete for messages',
      body: [
        'One encoder is not enough at peak. Start several encoder instances that all read from the **same** queue and compete for messages. Each delivery of a message goes to one of them, so they share the work. If that worker fails, a retry can reach a different worker. This is the **competing consumers** pattern.',
        'Need more throughput? Add workers. Queue mostly empty? Remove some. The producer does not change at all.',
      ],
      callouts: [
        callout('good-to-know', 'Point-to-point vs publish-subscribe', 'Here each message is delivered to one consumer instance (point-to-point). In a publish-subscribe channel, each consumer instance gets its own copy. That is the next lesson.', ['f7']),
      ],
      whatChanged: ['+ 3 encoder instances (an illustrative count)'],
      metrics: [metric('workers', 'Encoder instances', '3')],
      facts: ['f4', 'f5', 'f14', 'f17', 'f18', 'f19'],
      scene: scene(
        'Three encoder instances pull different messages from one shared queue, each taking its own jobs. The worker count is illustrative.',
        [user(), gateway(), queue({ state: 'active' }), ...[0, 1, 2].map((n) => worker(n, { state: 'active', sub: ['job 41', 'job 42', 'job 43'][n] }))],
        [userToGw('uploads'), gwToQ('jobs'), ...[0, 1, 2].map((n) => qToW(n, { active: true }))],
        [packet('gw-q', { style: 'async', count: 3 }), packet('q-w0', { style: 'async', delayMs: 900 }), packet('q-w1', { style: 'async', delayMs: 1300 }), packet('q-w2', { style: 'async', delayMs: 1700 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'backlog',
      short: 'The backlog grows',
      kind: 'break',
      title: 'When uploads outrun the workers, a backlog builds',
      body: [
        'The queue absorbs a spike: the gateway keeps accepting while workers drain at their own pace. That is the point.',
        'But if messages keep arriving faster than workers delete them, a backlog builds. The system flips into a degraded mode, and the longer the backlog builds, the more time and/or resources it takes to drain.',
        'There is more than one cause: more uploads arriving, slower workers, or workers failing on some messages that keep coming back. Only the first two are fixed by adding capacity.',
      ],
      callouts: [
        callout('key-idea', 'Watch how long messages wait', 'Track the number of queued messages and the average time a message waits before it is first read. If workers are simply too slow for the load, add more. If they keep failing on some messages, more workers mostly retry those failures faster.', ['f21', 'f23', 'f28']),
      ],
      metrics: [
        metric('depth', 'Messages waiting', '12,000'),
        metric('age', 'Avg wait before first read', '25 min', [], true),
      ],
      facts: ['f5', 'f15', 'f21', 'f22', 'f23', 'f28'],
      scene: scene(
        'Uploads pour into the queue faster than two slow encoders can take them, so the queue turns slow and its backlog grows. Queue depth and wait time are illustrative.',
        [user({ state: 'active' }), gateway({ state: 'active' }), queue({ state: 'slow', badge: 'backlog growing' }), worker(0, { state: 'slow' }), worker(1, { state: 'slow' })],
        [userToGw('upload spike'), gwToQ('many jobs'), qToW(0, { active: true }), qToW(1, { active: true })],
        [packet('u-gw', { count: 4, durationMs: 600 }), packet('gw-q', { style: 'async', count: 4, durationMs: 600, delayMs: 400 }), packet('q-w0', { style: 'async', delayMs: 1400, durationMs: 2000 }), packet('q-w1', { style: 'async', delayMs: 2400, durationMs: 2000 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'queue-per-type',
      short: 'One queue per job type',
      kind: 'case',
      title: 'Case: a notification system with a queue per channel',
      body: [
        'A notification system sends iOS pushes, Android pushes, SMS and email through different third-party services. It gives each notification type its **own queue**; for example, iOS push events go to the iOS push queue. Workers pull from the queues and call the providers.',
        'If the SMS provider goes down, an outage there does not affect the other notification types. Pushes and emails keep flowing.',
      ],
      callouts: [
        callout('anti-pattern', 'One shared queue for everything', 'With a single queue, jobs for a broken provider can keep failing and being retried. That wastes the workers and can delay the healthy jobs.', ['f20', 'f28']),
      ],
      whatChanged: ['+ Separate queue per notification type'],
      facts: ['f20', 'f21', 'f28', 'f30'],
      scene: scene(
        'A notification server feeds separate iOS push, Android push, SMS and email queues; the SMS provider is down, so only its queue backs up. Worker pools are shown per queue.',
        [
          node('ns', 'server', 'Notifier', 1, 4, { state: 'active' }),
          node('qp', 'queue', 'iOS push queue', 5, 0, { state: 'active' }),
          node('qa', 'queue', 'Android queue', 5, 2.7, { state: 'active' }),
          node('qs', 'queue', 'SMS queue', 5, 5.3, { state: 'slow', badge: 'backing up' }),
          node('qe', 'queue', 'Email queue', 5, 8, { state: 'active' }),
          node('wp', 'worker', 'iOS workers', 9, 0, { state: 'active' }),
          node('wa', 'worker', 'Android workers', 9, 2.7, { state: 'active' }),
          node('ws', 'worker', 'SMS workers', 9, 5.3, { state: 'failed', badge: 'provider down' }),
          node('we', 'worker', 'Email workers', 9, 8, { state: 'active' }),
        ],
        [
          edge('ns-qp', 'ns', 'qp', { style: 'async', active: true }),
          edge('ns-qa', 'ns', 'qa', { style: 'async', active: true }),
          edge('ns-qs', 'ns', 'qs', { style: 'async', active: true }),
          edge('ns-qe', 'ns', 'qe', { style: 'async', active: true }),
          edge('qp-wp', 'qp', 'wp', { style: 'async', active: true }),
          edge('qa-wa', 'qa', 'wa', { style: 'async', active: true }),
          edge('qs-ws', 'qs', 'ws', { style: 'error', broken: true }),
          edge('qe-we', 'qe', 'we', { style: 'async', active: true }),
        ],
        [packet('ns-qp', { style: 'async' }), packet('ns-qs', { style: 'async', delayMs: 300 }), packet('ns-qe', { style: 'async', delayMs: 600 }), packet('ns-qa', { style: 'async', delayMs: 150 }), packet('qp-wp', { style: 'async', delayMs: 900 }), packet('qa-wa', { style: 'async', delayMs: 1100 }), packet('qe-we', { style: 'async', delayMs: 1500 })],
        ['async', 'error'],
      ),
    }),
    step({
      id: 'scheduled-jobs',
      short: 'Event vs schedule jobs',
      kind: 'case',
      title: 'Background jobs: triggered by events or by a clock',
      body: [
        'Everything so far was **event-driven**: the upload is the trigger, and the queue hands the job to a worker.',
        'Some work runs on a **schedule** instead: garbage collection every few minutes, or periodic data analysis. That is the job of **cron**, which launches jobs at set times or intervals.',
        'A single cron machine is a single point of failure: if it is down, no job starts, and its launches are fire-and-forget with no tracking. A scheduled job can still put work on a queue, so the two styles mix.',
      ],
      callouts: [
        callout('warning', 'Skipped or doubled runs', 'Some jobs, like garbage collection, are safe to launch twice, and one running every five minutes may be able to skip a launch. A newsletter must not go out twice, and a monthly payroll job should not be skipped. Google’s cron prefers to skip a launch rather than risk a double one.', ['f26']),
        callout('anti-pattern', 'Everybody at midnight', 'When many teams schedule daily jobs for midnight, they all start at once. Google’s cron added a `?` value meaning any value in that field is fine; hashing the job’s configuration over the allowed range picks one, spreading launches out.', ['f27']),
      ],
      facts: ['f24', 'f25', 'f26', 'f27'],
      scene: scene(
        'A scheduler launches a cleanup job on a timer, while an upload event in the queue triggers an encoder; two ways to start background work. The 5-minute interval is illustrative.',
        [
          node('cron', 'server', 'Scheduler', 1, 1, { state: 'active', sub: 'cron', badge: 'every 5 min' }),
          node('gc', 'worker', 'Cleanup job', 6, 1, { state: 'active' }),
          gateway({ x: 1, y: 6 }),
          queue({ x: 6, y: 6, state: 'active', sub: 'event-driven' }),
          worker(1, { x: 10, y: 6, label: 'Encoder', state: 'active' }),
        ],
        [
          edge('cron-gc', 'cron', 'gc', { label: 'clock tick', active: true }),
          edge('gw-q', 'gw', 'q', { style: 'async', label: 'video uploaded', active: true }),
          qToW(1, { active: true }),
        ],
        [packet('cron-gc', { durationMs: 1200 }), packet('gw-q', { style: 'async', delayMs: 400 }), packet('q-w1', { style: 'async', delayMs: 1300 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'costs',
      short: 'What the queue costs',
      kind: 'tradeoff',
      title: 'What you pay for the queue',
      body: [
        'The broker is **one more service** to run, monitor and keep available.',
        'Every message takes an **extra hop**, so the time until work gets *processed* goes up, much more so when a backlog builds. The upload response can still come back sooner, because it only waits for the broker to accept the message.',
        'Many brokers delete messages once they are successfully delivered, so they are not a database: they expect short queues, and throughput may degrade when they must buffer a lot.',
        'Reading messages in **batches** of up to N at a time greatly improves throughput, but each message can wait longer.',
      ],
      metrics: [metric('hops', 'Hops per job', '2 instead of 1', [], true)],
      facts: ['f6', 'f8', 'f15', 'f16'],
      scene: scene(
        'The queue adds a hop between gateway and encoder and is one more service to operate; the encoder pulls a batch of messages at once.',
        [user(), gateway(), queue({ state: 'active', badge: '+1 service to run' }), worker(1, { label: 'Encoder', state: 'active', badge: 'batch of N' })],
        [userToGw('upload'), gwToQ('+1 hop'), qToW(1, { label: 'fetch N at once', active: true })],
        [packet('gw-q', { style: 'async' }), packet('q-w1', { style: 'async', count: 3, delayMs: 900, durationMs: 700 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Recap: decouple slow work with a queue',
      body: [
        'A fire-and-forget call can lose a job when the worker handling it crashes. A queue that deletes a message only after it is processed keeps an accepted job until a worker finishes it.',
        'Queue a link to big payloads, run competing consumers to scale out, and watch queue depth and average wait time.',
        'Event-driven jobs start from a trigger such as an upload; schedule-driven jobs start from a clock and need care about skipped and doubled runs.',
      ],
      facts: ['f1', 'f4', 'f5', 'f11', 'f18', 'f21', 'f22', 'f23', 'f24', 'f26'],
      scene: scene(
        'The final design: uploads go to a file store and a queue of links, and a pool of encoders competes for the jobs.',
        [user(), gateway(), store({ state: 'idle' }), queue({ state: 'active' }), ...[0, 1, 2].map((n) => worker(n, { state: 'active' }))],
        [userToGw('upload', { bidirectional: true }), edge('gw-files', 'gw', 'files', { label: 'file' }), gwToQ('link'), ...[0, 1, 2].map((n) => qToW(n, { active: true }))],
        [packet('gw-q', { style: 'async' }), packet('q-w0', { style: 'async', delayMs: 900 }), packet('q-w1', { style: 'async', delayMs: 1200 }), packet('q-w2', { style: 'async', delayMs: 1500 })],
        ['request', 'response', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'A fire-and-forget call can lose the job if the worker handling it crashes; a queue that deletes only after processing keeps an accepted message until it succeeds.',
      'The producer and consumer no longer need to be up at the same time, and the producer does not need to know the consumer’s address.',
      'The consumer reads at its own pace, so a queue smooths load spikes.',
    ],
    when: [
      'Work that takes long, like encoding or image processing, and can finish after the user gets a reply.',
      'When you want to scale workers independently of the front end.',
      'Recurring work such as garbage collection or periodic analysis: use a scheduler (cron), which may itself enqueue jobs.',
    ],
    whenNot: [
      'When the caller needs the result right away: the extra hop adds latency.',
      'As long-term storage: many brokers delete messages after successful delivery and expect short queues.',
    ],
    how: [
      'The producer writes a small message: a command or event, with metadata such as a unique ID. An upload API can then reply 202 Accepted.',
      'Store big payloads elsewhere and queue a link to them.',
      'Consumers delete a message only after processing it; run several competing consumers on one queue.',
      'Monitor queue depth and average wait time; add workers when the bottleneck is processing capacity, not failing messages.',
    ],
    tradeoffs: [
      'One more service to operate, and a longer time until each job is processed.',
      'Batching raises throughput but each message can wait longer.',
      'Backlogs can grow, and draining a long one takes time and/or resources.',
    ],
    facts: ['f1', 'f3', 'f4', 'f5', 'f6', 'f8', 'f9', 'f11', 'f13', 'f14', 'f15', 'f16', 'f18', 'f21', 'f22', 'f23', 'f24', 'f28'],
  },
  quiz: [
    {
      q: 'The gateway sends an encode request directly to the encoder and replies without waiting. The encoder crashes mid-job. What happens?',
      options: [
        'The broker redelivers the job to another encoder',
        'The job is lost, because no one kept a copy',
        'The gateway automatically retries after a timeout',
        'The user is told the upload failed',
      ],
      answer: 1,
      explain: 'Nothing tracked the request, so a crash in the encoder handling it loses it. A queue that deletes the message only after successful processing fixes this.',
      facts: ['f1', 'f4'],
    },
    {
      q: 'Why does the gateway put a link to the video on the queue instead of the video itself?',
      options: [
        'Links are encrypted and videos are not',
        'Most brokers are designed for small messages, and media files can be several megabytes or more',
        'Queues can only hold text',
        'So that the encoder can skip the file store',
      ],
      answer: 1,
      explain: 'Brokers are designed for small messages. Keep large media out of the broker: store it in file storage and queue a link to it.',
      facts: ['f4', 'f11'],
    },
    {
      q: 'Queued messages keep rising because uploads arrive faster than healthy workers can process them. What is the usual fix?',
      options: [
        'Delete the oldest messages',
        'Make the producer wait for each job to finish',
        'Add more consumer workers on the same queue',
        'Switch to fire-and-forget calls',
      ],
      answer: 2,
      explain: 'When processing capacity is the bottleneck, competing consumers scale out: add workers reading from the same queue. If the backlog came from messages that keep failing, more workers would not fix the cause.',
      facts: ['f14', 'f21', 'f28'],
    },
  ],
  sources: [
    { id: 'f1', claim: "An uploaded video must be encoded into formats for devices such as TVs, phones and tablets; encoding can take minutes, so the API gateway should hand the request to the encoding service without waiting for the result; a naive fire-and-forget call loses the request if the encoding instance handling it crashes or fails.", cite: "UDS p.235" },
    { id: 'f2', claim: "A message channel (or message broker) sits between a producer and a consumer and acts as a temporary buffer for the receiver; messaging is asynchronous, and sending a message does not need the receiving service to be online.", cite: "UDS pp.235–236" },
    { id: 'f3', claim: "A message has a header with metadata such as a unique message ID and a body with the content; it is usually either a command (an operation the receiver should run) or an event (news that something happened at the sender).", cite: "UDS p.236" },
    { id: 'f4', claim: "In UDS's example the gateway uploads the video to a file store, writes a message with a link to the file, and answers 202 Accepted (accepted for processing, not yet done); the request is deleted from the channel only when it has been processed successfully, so if the encoding service fails to handle it, it is eventually picked up again and retried.", cite: "UDS pp.236–237" },
    { id: 'f5', claim: "With a channel in between, the producer can send even if the consumer is temporarily unavailable, requests can be load-balanced across a pool of consumer instances so the consuming side scales out easily, and the consumer reads at its own pace so load spikes are smoothed out.", cite: "UDS p.237" },
    { id: 'f6', claim: "Most brokers let a client fetch up to N messages in one read; batching makes each message slower to process but greatly improves throughput.", cite: "UDS p.237" },
    { id: 'f7', claim: "In a point-to-point channel each message goes to exactly one consumer instance; in a publish-subscribe channel each consumer instance gets its own copy.", cite: "UDS p.237" },
    { id: 'f8', claim: "A message channel adds complexity: the broker is one more service to maintain and operate, and the extra hop raises latency, even more so when there is a large backlog.", cite: "UDS p.237" },
    { id: 'f9', claim: "A message broker can buffer messages when the recipient is unavailable or overloaded, redeliver messages to a process that crashed, spare the sender from knowing the recipient's IP address and port, send one message to several recipients, and logically decouple sender from recipient.", cite: "DDIA p.155" },
    { id: 'f10', claim: "Message passing is usually one-way: the sender does not wait for the message to be delivered, which is what makes it asynchronous; a reply, if any, normally travels on a separate channel.", cite: "DDIA p.155" },
    { id: 'f11', claim: "In DDIA's thumbnail example the web server does not put the photo on the queue, because most brokers are designed for small messages and a photo may be several megabytes; it writes the photo to file storage first and then queues the instruction for the resizer.", cite: "DDIA p.344" },
    { id: 'f12', claim: "If the file storage is not linearizable, the queue may deliver the instruction faster than the storage replicates the photo, so the resizer may see an old version of the image or nothing at all.", cite: "DDIA p.344" },
    { id: 'f13', claim: "A message queue decouples producers and consumers: the producer can post a message while the consumer is unavailable, and the consumer can read messages while the producer is unavailable.", cite: "SDI1 p.25" },
    { id: 'f14', claim: "In SDI1's photo-processing example web servers publish jobs to a queue and workers process them asynchronously; producers and consumers scale independently, adding workers when the queue grows large and removing them when it is mostly empty.", cite: "SDI1 p.25" },
    { id: 'f15', claim: "A producer normally waits only for the broker to confirm that it has buffered the message, not for consumers to process it; delivery happens at some later point, often within a fraction of a second but sometimes much later if there is a backlog.", cite: "DDIA p.451" },
    { id: 'f16', claim: "Most message brokers automatically delete a message once it has been successfully delivered to its consumers, so they are not suited to long-term storage and assume short queues; if they must buffer many messages for slow consumers, each message takes longer and overall throughput may degrade.", cite: "DDIA p.452" },
    { id: 'f17', claim: "In the load-balancing pattern each message goes to one of the consumers, which share the work; this helps when messages are expensive to process and you want to add consumers to parallelize.", cite: "DDIA p.452" },
    { id: 'f18', claim: "The competing consumer pattern brings up several worker instances that compete for messages, which suits scaling out a list of independent jobs; the aim is to avoid two workers seeing the same message, and a standard broker queue handles that.", cite: "BM p.148" },
    { id: 'f19', claim: "In BM's MusicCorp example new songs are put on a common work queue and several Song Transcoder instances consume from it; adding transcoder instances increases throughput.", cite: "BM p.525" },
    { id: 'f20', claim: "In SDI1's notification system each notification type has its own message queue, so an outage at one third-party service does not affect the other notification types.", cite: "SDI1 p.159" },
    { id: 'f21', claim: "A key metric for a notification system is the number of queued notifications; if it is large, workers are not keeping up and more workers are needed.", cite: "SDI1 p.161" },
    { id: 'f22', claim: "All is well while messages arrive no faster than they are deleted; when the consumer cannot keep up a backlog builds, the system enters a degraded mode, and the longer the backlog builds the more resources and/or time it takes to drain.", cite: "UDS pp.242–243" },
    { id: 'f23', claim: "To detect backlogs you can measure the average time a message waits in the channel before it is first read, by comparing the timestamp the broker attached when it was written with the time the consumer reads it.", cite: "UDS p.243" },
    { id: 'f24', claim: "Cron launches jobs at user-defined times or intervals, such as once a day at noon or every hour, and runs work such as garbage collection and periodic data analysis.", cite: "SRE ch \"Distributed Periodic Scheduling with Cron\" § Introduction" },
    { id: 'f25', claim: "A single-machine cron's failure domain is that one machine: if it is down, neither the scheduler nor its jobs run, and its launches are fire-and-forget with no tracking.", cite: "SRE ch \"Distributed Periodic Scheduling with Cron\" § Reliability Perspective" },
    { id: 'f26', claim: "Some cron jobs, like garbage collection, are safe to launch twice, while others, like an email newsletter, must not be; a five-minute garbage collection can skip a run but a monthly payroll job should not, and Google's cron prefers skipping a launch over risking a double launch.", cite: "SRE ch \"Distributed Periodic Scheduling with Cron\" § Cron Jobs and Idempotency" },
    { id: 'f27', claim: "Many teams setting their daily jobs to run at midnight cause a thundering herd; Google's cron added a \"?\" value meaning any value in that field is acceptable, and the value is chosen by hashing the job's configuration over the allowed range (for example 0..23 for the hour), which spreads launches more evenly.", cite: "SRE ch \"Distributed Periodic Scheduling with Cron\" § Running Large Cron" },
    { id: 'f28', claim: "A backlog also builds when the consumer fails on a fraction of messages: they are retried until they reach the dead letter channel, wasting consumer resources and delaying healthy messages.", cite: "UDS p.243" },
    { id: 'f29', claim: "Some message brokers keep messages only in memory, while others (depending on configuration) write them to disk so they are not lost if the broker crashes.", cite: "DDIA p.451" },
    { id: 'f30', claim: "In SDI1's notification flow each notification event is sent to the queue for its type; for instance, an iOS push notification event goes to the iOS PN queue, and workers pull events from the queues and send them to third-party services.", cite: "SDI1 p.159" },
    { id: 'f31', claim: "Direct messaging systems generally assume producers and consumers stay online; a consumer that is offline may miss messages sent while it is unreachable.", cite: "DDIA p.451" },
  ],
}

export default lesson
