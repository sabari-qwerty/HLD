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

// Channels in the book's design. The calling services (billing, shipping) are illustrative examples.
type Channel = 'ios' | 'android' | 'sms' | 'email'
const channels: Channel[] = ['ios', 'android', 'sms', 'email']
const channelLabel: Record<Channel, string> = { ios: 'iOS push', android: 'Android push', sms: 'SMS', email: 'Email' }
const providerLabel: Record<Channel, string> = { ios: 'APNS', android: 'FCM', sms: 'SMS vendor', email: 'Email vendor' }
const rowY = (i: number) => i * 2

const billing = (extra: Partial<DNode> = {}) => node('svc', 'service', 'Billing service', 0, 4, { state: 'active', sub: 'service 1…N', ...extra })
const provider = (c: Channel, i: number, extra: Partial<DNode> = {}) =>
  node(`p-${c}`, 'service', providerLabel[c], 11, rowY(i), { sub: 'third party', ...extra })
const queue = (c: Channel, i: number, extra: Partial<DNode> = {}) =>
  node(`q-${c}`, 'queue', `${channelLabel[c]} queue`, 5.5, rowY(i), extra)
const worker = (c: Channel, i: number, extra: Partial<DNode> = {}) =>
  node(`w-${c}`, 'worker', 'Workers', 8.5, rowY(i), extra)
const notif = (extra: Partial<DNode> = {}) =>
  node('ns', 'server', 'Notification servers', 2.5, 4, { state: 'active', sub: 'auto-scaled', ...extra })

// The decoupled pipeline: service → notification servers → per-channel queue → workers → provider.
function pipeline(opts: {
  caption: string
  workerState?: (c: Channel) => DNode['state']
  providerState?: (c: Channel) => DNode['state']
  queueExtra?: (c: Channel) => Partial<DNode>
  extraNodes?: DNode[]
  extraEdges?: DEdge[]
  packets?: Packet[]
  activeChannels?: Channel[]
  brokenProvider?: Channel
  legend?: DiagramScene['legend']
  nsExtra?: Partial<DNode>
}): DiagramScene {
  const active = opts.activeChannels ?? channels
  return scene(
    opts.caption,
    [
      billing(),
      notif(opts.nsExtra),
      ...channels.flatMap((c, i) => [
        queue(c, i, { state: active.includes(c) ? 'active' : 'idle', ...opts.queueExtra?.(c) }),
        worker(c, i, { state: opts.workerState?.(c) ?? (active.includes(c) ? 'active' : 'idle') }),
        provider(c, i, { state: opts.providerState?.(c) ?? 'idle' }),
      ]),
      ...(opts.extraNodes ?? []),
    ],
    [
      edge('svc-ns', 'svc', 'ns', { active: true }),
      ...channels.flatMap((c) => [
        edge(`ns-q-${c}`, 'ns', `q-${c}`, { style: 'async', active: active.includes(c) }),
        edge(`q-w-${c}`, `q-${c}`, `w-${c}`, { style: 'async', active: active.includes(c) }),
        edge(`w-p-${c}`, `w-${c}`, `p-${c}`, {
          active: active.includes(c),
          broken: opts.brokenProvider === c,
          style: opts.brokenProvider === c ? 'error' : 'request',
        }),
      ]),
      ...(opts.extraEdges ?? []),
    ],
    opts.packets ?? [],
    opts.legend ?? ['request', 'async'],
  )
}

const lesson: Lesson = {
  num: 96,
  slug: 'notification-system',
  title: 'Notification system',
  summary: 'Send millions of push, SMS and email notifications a day: start with one server, then split it with per-channel queues and workers, and add the retries, dedupe, opt-outs and limits that keep it reliable.',
  level: 'Beginner',
  minutes: 14,
  prereqs: ['message-queues', 'idempotency-keys-safe-retries', 'dead-letter-queues', 'timeouts-retries'],
  learn: [
    'Know the three channels and their third-party providers',
    'Why one notification server breaks down',
    'Decouple with one queue per channel and workers',
    'Avoid losing notifications: persist, retry with limits, and reduce duplicates',
    'Respect users: opt-in settings and rate limits',
  ],
  steps: [
    step({
      id: 'three-channels',
      short: 'Push, SMS, email',
      kind: 'problem',
      title: 'Tell millions of users something, on three channels',
      body: [
        'Your app sends breaking news, payment reminders and delivery updates. A notification can arrive as a **mobile push**, an **SMS** or an **email**.',
        'Delivery is usually handed to third parties. iOS pushes go through Apple’s **APNS** using a device token. Android commonly uses **FCM**. SMS commonly goes through services such as Twilio, and many companies send email through commercial services such as Sendgrid.',
      ],
      callouts: [
        callout('good-to-know', 'Soft real time', 'In this design users should get notifications as soon as possible, but a slight delay is acceptable when the system is under high workload.', ['f2']),
      ],
      metrics: [
        metric('push', 'Push / day', '10 million', ['f3']),
        metric('sms', 'SMS / day', '1 million', ['f3']),
        metric('email', 'Email / day', '5 million', ['f3']),
      ],
      facts: ['f1', 'f2', 'f3', 'f4', 'f5', 'f7'],
      scene: scene(
        'Your backend hands each notification to the right third party: APNS, FCM, an SMS vendor or an email vendor, which deliver to devices.',
        [
          node('svc', 'server', 'Your backend', 1, 4, { state: 'active' }),
          ...channels.map((c, i) => provider(c, i, { x: 6, state: 'active' })),
          node('phone', 'mobile', 'Phone', 11, 2, { tag: 'push, SMS' }),
          node('laptop', 'client', 'Laptop', 11, 6, { tag: 'email' }),
        ],
        [
          ...channels.map((c) => edge(`svc-p-${c}`, 'svc', `p-${c}`, { active: true })),
          edge('ios-phone', 'p-ios', 'phone', { style: 'async', active: true }),
          edge('and-phone', 'p-android', 'phone', { style: 'async' }),
          edge('sms-phone', 'p-sms', 'phone', { style: 'async' }),
          edge('email-laptop', 'p-email', 'laptop', { style: 'async', active: true }),
        ],
        [packet('svc-p-ios'), packet('ios-phone', { style: 'async', delayMs: 900 }), packet('svc-p-email', { delayMs: 300 }), packet('email-laptop', { style: 'async', delayMs: 1200 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'contact-info',
      short: 'Collect contact info',
      kind: 'problem',
      title: 'First, know where to send',
      body: [
        'To push to a phone you need its **device token**. For SMS and email you need a phone number and an address. The API servers collect these when a user installs the app or signs up, and store them in the database.',
        'Emails and phone numbers go in a user table. Device tokens go in a separate device table, because one user can have several devices and a push can go to all of them.',
      ],
      whatChanged: ['+ user table: email, phone', '+ device table: device tokens'],
      facts: ['f4', 'f6'],
      scene: scene(
        'At sign-up, the phone sends its device token and the user’s contact info to the API servers, which store them in the database.',
        [
          node('phone', 'mobile', 'New user', 1, 4, { state: 'active', tag: 'installs app' }),
          node('api', 'server', 'API servers', 6, 4, { state: 'active' }),
          node('db', 'database', 'Contact DB', 11, 4, { state: 'new', sub: 'user + device tables' }),
        ],
        [
          edge('p-api', 'phone', 'api', { active: true, label: 'token, email, phone' }),
          edge('api-db', 'api', 'db', { active: true }),
        ],
        [packet('p-api'), packet('api-db', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'one-server',
      short: 'One notification box',
      kind: 'naive',
      title: 'First design: one notification server does it all',
      body: [
        'Any service (a microservice, a cron job, a billing system sending payment reminders) calls one **notification server**. It provides the APIs those services call and builds the notification payloads for the third-party services.',
        'It is simple. One box, and every channel handled in one place.',
      ],
      whatChanged: ['+ One notification server between services and providers'],
      facts: ['f7'],
      scene: scene(
        'The billing service calls one notification server, which calls all four third-party providers itself.',
        [
          billing(),
          node('ns', 'server', 'Notification server', 5, 4, { state: 'active', sub: 'one box' }),
          ...channels.map((c, i) => provider(c, i, { x: 10, state: 'active' })),
        ],
        [
          edge('svc-ns', 'svc', 'ns', { active: true }),
          ...channels.map((c) => edge(`ns-p-${c}`, 'ns', `p-${c}`, { active: true })),
        ],
        [packet('svc-ns'), ...channels.map((c, i) => packet(`ns-p-${c}`, { delayMs: 900 + i * 200 }))],
        ['request'],
      ),
    }),
    step({
      id: 'one-server-breaks',
      short: 'Single box breaks',
      kind: 'break',
      title: 'Peak hour, and the one box falls over',
      body: [
        'Building HTML emails and waiting for slow third-party responses takes time. At peak hours one server handling all of it can overload. If it dies, no new notifications can be sent through it: it is a single point of failure. Messages a provider already accepted may still be delivered.',
        'It is also hard to scale. The database, cache and each channel’s processing all live in one system, so scaling any of them independently is challenging.',
      ],
      callouts: [
        callout('anti-pattern', 'Everything in one box', 'Building HTML pages and waiting for third-party responses all happen on the same server, so the heavy work can overload it for every channel.', ['f9']),
      ],
      facts: ['f9'],
      scene: scene(
        'The single notification server is overloaded and failing, so new sends to every provider stop.',
        [
          billing({ state: 'slow' }),
          node('ns', 'server', 'Notification server', 5, 4, { state: 'failed', badge: 'overloaded' }),
          ...channels.map((c, i) => provider(c, i, { x: 10, state: c === 'email' ? 'slow' : 'dimmed' })),
        ],
        [
          edge('svc-ns', 'svc', 'ns', { active: true, style: 'error' }),
          ...channels.map((c) => edge(`ns-p-${c}`, 'ns', `p-${c}`, { broken: true, style: 'error' })),
        ],
        [packet('svc-ns', { style: 'error', count: 3, dropAt: 0.9 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'queues',
      short: 'Queue per channel',
      kind: 'technique',
      title: 'Split the work with queues and workers',
      body: [
        'Move the database and cache out, run several **notification servers** with automatic horizontal scaling, and put **message queues** between the steps (lesson 58).',
        'The servers validate the request, fetch the user’s data, and drop an event on the queue for that channel. **Workers** pull events and call the third party. The queues buffer bursts, and the workers, not the servers, wait on the vendors.',
      ],
      callouts: [
        callout('key-idea', 'One queue per channel', 'Each notification type gets its own queue and workers, so an outage at one third-party service backs up only that type’s queue. The other types stay isolated only while their own workers have capacity and the shared notification servers, cache and database stay healthy.', ['f13']),
      ],
      whatChanged: ['+ Several notification servers (auto-scaled)', '+ One queue per channel', '+ Workers per queue', 'DB and cache moved out'],
      facts: ['f10', 'f11', 'f13', 'f14'],
      scene: pipeline({
        caption: 'Notification servers put each event on its channel’s queue; workers pull events and call that channel’s provider.',
        packets: [
          packet('svc-ns'),
          packet('ns-q-ios', { style: 'async', delayMs: 800 }),
          packet('q-w-ios', { style: 'async', delayMs: 1500 }),
          packet('w-p-ios', { delayMs: 2200 }),
          packet('ns-q-email', { style: 'async', delayMs: 1000 }),
          packet('q-w-email', { style: 'async', delayMs: 1700 }),
          packet('w-p-email', { delayMs: 2400 }),
        ],
      }),
    }),
    step({
      id: 'send-flow',
      short: 'One push, end to end',
      kind: 'case',
      title: 'Follow one iOS push through the system',
      body: [
        '1. The billing service calls the notification API. 2. A notification server reads the user’s info, device token and settings from the **cache** or the database (lesson 19). 3. It puts an event on the **iOS PN queue**.',
        '4. A worker pulls the event. 5. It sends it to APNS. 6. APNS delivers it to the phone.',
      ],
      callouts: [
        callout('good-to-know', 'Locked-down API', 'The notification API is only open to internal or verified clients, to prevent spam. It also checks basic things like email and phone formats.', ['f11']),
      ],
      whatChanged: ['+ Cache: user, device and template data'],
      facts: ['f4', 'f7', 'f12', 'f15'],
      scene: pipeline({
        caption: 'One iOS push: the server reads the cache, enqueues on the iOS queue, a worker sends to APNS.',
        activeChannels: ['ios'],
        providerState: (c) => (c === 'ios' ? 'active' : 'idle'),
        extraNodes: [node('cache', 'cache', 'Cache', 2.5, 7, { state: 'active', sub: 'user, device, templates' })],
        extraEdges: [edge('ns-cache', 'ns', 'cache', { active: true, bidirectional: true, label: 'device token?' })],
        packets: [
          packet('svc-ns'),
          packet('ns-cache', { delayMs: 800 }),
          packet('ns-q-ios', { style: 'async', delayMs: 1600 }),
          packet('q-w-ios', { style: 'async', delayMs: 2300 }),
          packet('w-p-ios', { delayMs: 3000 }),
        ],
        legend: ['request', 'async'],
      }),
    }),
    step({
      id: 'vendor-down',
      short: 'A vendor fails',
      kind: 'break',
      title: 'The SMS vendor times out mid-send',
      body: [
        'Third parties fail. A worker hands an SMS to the vendor and gets an error back, or times out with no answer. The failure only loses the message if the worker then discards or acknowledges the event without a durable record to recover it from. A timeout is also ambiguous: the vendor may have accepted the message before the answer was lost.',
        'Losing it is not acceptable here: one of the most important requirements is that the system cannot lose data. Notifications can usually be **delayed or re-ordered**, but they must **never be lost**.',
      ],
      callouts: [
        callout('good-to-know', 'Plug and unplug', 'A provider may not exist in a new market: the chapter notes that FCM is unavailable in China, where services such as Jpush are used. Design the provider layer so services can be swapped easily.', ['f8']),
      ],
      facts: ['f8', 'f13', 'f16', 'f21'],
      scene: pipeline({
        caption: 'The worker’s call to the SMS vendor fails; if the worker now drops the event with no durable record, the message is lost. Other channels keep flowing on their own queues and workers.',
        activeChannels: ['ios', 'sms'],
        brokenProvider: 'sms',
        providerState: (c) => (c === 'sms' ? 'failed' : c === 'ios' ? 'active' : 'idle'),
        workerState: (c) => (c === 'sms' ? 'slow' : c === 'ios' ? 'active' : 'idle'),
        packets: [
          packet('q-w-sms', { style: 'async' }),
          packet('w-p-sms', { style: 'error', delayMs: 700, dropAt: 0.6 }),
          packet('w-p-ios', { delayMs: 300 }),
        ],
        legend: ['request', 'async', 'error'],
      }),
    }),
    step({
      id: 'retry-dedupe',
      short: 'Persist, retry, dedupe',
      kind: 'technique',
      title: 'Log it, retry it, and drop duplicates',
      body: [
        'Persist every notification in a **notification log** database, and do not let an event leave the queue until it is recorded. When a send fails, put the event back on the queue and let workers retry a predefined number of times. If the problem persists, alert the developers. The book stops there. A sensible addition is to keep the event in the log after the last retry, so it can be resent once the cause is fixed rather than silently dropped.',
        'Retries can send a message twice, and so can a timeout after the vendor already accepted it. Exactly-once delivery is not guaranteed: it happens most of the time, but duplicates can occur. To **reduce** them, the book adds a simple dedupe: check each arriving event’s ID and discard it if it has been seen before (the idempotency idea from lesson 11). Beyond the book: mark an ID as done only after the provider accepts the send, so a retry of a failed send is not thrown away as a duplicate. Even then, a worker that crashes after the provider accepts but before it records that can still cause a duplicate.',
      ],
      whatChanged: ['+ Notification log DB', 'Failed sends go back on the queue (bounded retries, then alert)', 'Dedupe by event ID (already sent?)'],
      metrics: [metric('tries', 'Retry limit', '3 tries')],
      facts: ['f16', 'f17', 'f21', 'f25'],
      scene: pipeline({
        caption: 'The SMS worker logs the event, checks whether its ID was already sent, and puts it back on the queue after a failure. Where the dedupe check runs and the retry limit shown are illustrative.',
        activeChannels: ['sms'],
        providerState: (c) => (c === 'sms' ? 'slow' : 'idle'),
        extraNodes: [node('log', 'database', 'Notification log', 8.5, 8, { state: 'new', sub: 'persisted notifications' })],
        extraEdges: [
          edge('w-q-retry', 'w-sms', 'q-sms', { style: 'async', active: true, label: 'retry' }),
          edge('w-log', 'w-sms', 'log', { active: true, bidirectional: true, label: 'already sent?' }),
        ],
        queueExtra: (c) => (c === 'sms' ? { badge: 'retry pending' } : {}),
        packets: [
          packet('q-w-sms', { style: 'async' }),
          packet('w-log', { delayMs: 600 }),
          packet('w-p-sms', { delayMs: 1200 }),
          packet('w-q-retry', { style: 'async', delayMs: 2000 }),
        ],
        legend: ['request', 'async'],
      }),
    }),
    step({
      id: 'respect-users',
      short: 'Opt-in and limits',
      kind: 'technique',
      title: 'Respect the user: settings, limits and templates',
      body: [
        'Before sending, check the **notification setting** table (`user_id`, `channel`, `opt_in`). A user who opted out of a channel gets nothing on it. The servers check before they enqueue. As an extra safeguard (our suggestion, not the book’s), the worker can check again just before it sends, so an event that was queued before the user opted out is dropped rather than delivered.',
        'Then cap how many notifications each user gets. Too many and users may turn notifications off entirely. That is the rate limiter from lesson 94, pointed at your own users. **Templates** with parameters keep messages consistent and reduce errors.',
      ],
      callouts: [
        callout('good-to-know', 'Secure the senders', 'For iOS and Android apps, an appKey and appSecret are used to secure the push APIs, so only authenticated or verified clients can send pushes. Keep these send credentials on trusted backends: a secret shipped inside a mobile app can be extracted.', ['f22']),
      ],
      whatChanged: ['+ Opt-in check per channel (before enqueue and before send)', '+ Per-user rate limit', '+ Templates', '+ Authenticated send API'],
      facts: ['f12', 'f15', 'f18', 'f19', 'f20', 'f22'],
      scene: pipeline({
        caption: 'The notification servers check the user’s settings and rate limit. This user has opted out of SMS, so only the email is queued, and the email worker re-checks the setting before it sends.',
        activeChannels: ['email'],
        nsExtra: { badge: 'auth + rate limit' },
        queueExtra: (c) => (c === 'sms' ? { state: 'dimmed', tag: 'opted out' } : {}),
        extraNodes: [node('set', 'database', 'Settings', 2.5, 7, { state: 'active', sub: 'opt_in per channel' })],
        extraEdges: [
          edge('ns-set', 'ns', 'set', { active: true, bidirectional: true, label: 'opted in?' }),
          edge('w-set', 'w-email', 'set', { active: true, bidirectional: true, label: 'still opted in?' }),
        ],
        packets: [
          packet('svc-ns'),
          packet('ns-set', { delayMs: 800 }),
          packet('ns-q-email', { style: 'async', delayMs: 1600 }),
          packet('q-w-email', { style: 'async', delayMs: 2300 }),
          packet('w-set', { delayMs: 3000 }),
          packet('w-p-email', { delayMs: 3800 }),
        ],
      }),
    }),
    step({
      id: 'monitor',
      short: 'Watch the queues',
      kind: 'tradeoff',
      title: 'Watch queue depth, and track what users do',
      body: [
        'Queues hide slowness. A key metric is the **total number of queued notifications**. If it keeps growing, work is arriving faster than it completes. Find out why before you act: if the workers are the bottleneck, add more of them. If a provider is failing or throttling, more workers will not help; failed sends go back on the queue, and the persistent failure should alert the developers.',
        'Track events too: pending, sent, error, delivered, clicked, unsubscribed. Open rate, click rate and engagement go to an **analytics service** and help you understand how users behave.',
      ],
      callouts: [
        callout('key-idea', 'The trade', 'Queues decouple components and isolate each channel’s backlog. Under high workload events wait in the queue, and this soft real-time design accepts a slight delay.', ['f2', 'f13']),
      ],
      whatChanged: ['+ Queue-depth monitoring', '+ Analytics events'],
      metrics: [metric('depth', 'Push queue depth', '250 and rising', [], true)],
      facts: ['f21', 'f23', 'f24'],
      scene: pipeline({
        caption: 'The iOS push queue is backing up while APNS is healthy, so the workers are the bottleneck and more are added. The queue depth is illustrative.',
        queueExtra: (c) => (c === 'ios' ? { state: 'slow', badge: 'depth rising' } : {}),
        workerState: (c) => (c === 'ios' ? 'new' : 'active'),
        extraNodes: [node('an', 'service', 'Analytics', 0, 7.8, { sub: 'open, click, unsubscribe' })],
        extraEdges: [edge('ns-an', 'ns', 'an', { style: 'async', active: true, label: 'events' })],
        packets: [packet('ns-q-ios', { style: 'async', count: 4, durationMs: 600 }), packet('ns-an', { style: 'async', delayMs: 600 })],
      }),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'The whole notification system',
      body: [
        'Services call authenticated, auto-scaled notification servers. They check settings and rate limits, read data from the cache, and drop each event on its channel’s queue. Workers send to the third parties.',
        'Reliability comes from a notification log, a limited number of retries back through the queue with an alert if failures persist, and a dedupe by event ID that reduces duplicates. A growing queue means work is arriving faster than it completes: add workers when they are the bottleneck, and check for a failing provider first.',
      ],
      facts: ['f10', 'f12', 'f13', 'f15', 'f16', 'f17', 'f19', 'f20', 'f21', 'f22', 'f23', 'f25'],
      scene: pipeline({
        caption: 'The full design: services, notification servers with cache and settings, one queue per channel, workers with a notification log, and the third-party providers.',
        nsExtra: { badge: 'auth + rate limit' },
        providerState: () => 'active',
        extraNodes: [
          node('cache', 'cache', 'Cache', 2.5, 7, { sub: 'user, device, templates' }),
          node('log', 'database', 'Notification log', 8.5, 8),
        ],
        extraEdges: [
          edge('ns-cache', 'ns', 'cache', { bidirectional: true }),
          edge('w-log', 'w-email', 'log', { bidirectional: true }),
        ],
        packets: [
          packet('svc-ns'),
          ...channels.map((c, i) => packet(`ns-q-${c}`, { style: 'async', delayMs: 800 + i * 150 })),
          ...channels.map((c, i) => packet(`w-p-${c}`, { delayMs: 1800 + i * 150 })),
        ],
      }),
    }),
  ],
  wwh: {
    why: [
      'One notification server is a single point of failure, is hard to scale, and can overload while waiting on third parties.',
      'Notifications can be delayed or re-ordered but must not be lost, so the design needs persistence and retries.',
    ],
    when: [
      'When many internal services need to reach users by push, SMS and email.',
      'When volume is high and bursty, and a slight delay under load is acceptable (soft real time).',
    ],
    whenNot: [
      'Do not promise exactly-once delivery; duplicates can still happen, so dedupe to reduce them.',
      'Do not send without checking the user’s opt-in setting for that channel.',
    ],
    how: [
      'Collect device tokens, phone numbers and emails at install or sign-up.',
      'Run auto-scaled notification servers that authenticate callers, validate input and read data from a cache.',
      'Give each channel its own queue and workers, so a failing provider backs up only its own channel (the notification servers, cache and database are still shared).',
      'Persist notifications, retry failures through the queue a limited number of times, alert when failures persist, and dedupe on event IDs that were already sent.',
      'Check opt-in settings, rate-limit per user, and monitor queue depth.',
    ],
    tradeoffs: [
      'Separate queues and workers isolate each channel’s backlog and buffer bursts; under high workload events wait, which this soft real-time design accepts.',
      'Persistence and retries protect against loss, but delivery is not always exactly once; dedupe reduces duplicates but cannot rule them all out.',
      'Third-party providers do the delivery, but you must plan for their outages and for markets where one is unavailable.',
    ],
    facts: ['f2', 'f6', 'f8', 'f9', 'f10', 'f11', 'f13', 'f16', 'f17', 'f19', 'f20', 'f21', 'f23', 'f25'],
  },
  quiz: [
    {
      q: 'Why does the design give each notification type (iOS, Android, SMS, email) its own message queue?',
      options: [
        'Queues can only hold one message format',
        'So an outage at one third-party service backs up only that type’s queue, not the others',
        'To guarantee exactly-once delivery',
        'Because each provider requires its own database',
      ],
      answer: 1,
      explain: 'With a distinct queue and workers per type, a broken SMS vendor backs up only the SMS queue. Push and email keep flowing as long as their own workers have capacity and the shared notification servers, cache and database stay healthy.',
      facts: ['f13'],
    },
    {
      q: 'A worker retries a failed push and the user may get it twice. What does the book add to reduce duplicates?',
      options: [
        'A second notification server',
        'Bigger message queues',
        'A dedupe check that discards events whose event ID has been seen before',
        'Turning off retries',
      ],
      answer: 2,
      explain: 'Exactly-once is not guaranteed, so a simple dedupe checks each arriving event’s ID and discards repeats. It reduces duplicates rather than removing them, and it should only skip IDs already sent, not a legitimate retry of a failed send.',
      facts: ['f17', 'f21'],
    },
    {
      q: 'The iOS queue’s total count keeps growing while APNS is answering normally. What is the most likely fix?',
      options: [
        'Users have opted out, so nothing is needed',
        'Workers are not processing events fast enough, so add more workers',
        'Shrink the cache',
        'Turn off retries',
      ],
      answer: 1,
      explain: 'A growing queue means work arrives faster than it completes. With the provider healthy, the workers are the bottleneck, so adding workers avoids delivery delays. If APNS were failing or throttling, more workers would only produce more retries.',
      facts: ['f21', 'f23'],
    },
  ],
  sources: [
    { id: 'f1', claim: "The three notification formats in the chapter are mobile push notification, SMS message and email.", cite: "SDI1 p.151" },
    { id: 'f2', claim: "The chapter's scope: push, SMS and email; a soft real-time system where users should get notifications as soon as possible but a slight delay is acceptable under high workload; iOS, Android and laptop/desktop devices; notifications triggered by client applications or scheduled on the server side; and users who opt out no longer receive them.", cite: "SDI1 p.152" },
    { id: 'f3', claim: "The interviewer's scale is 10 million mobile push notifications, 1 million SMS messages and 5 million emails each day.", cite: "SDI1 p.152" },
    { id: 'f4', claim: "An iOS push needs a provider that builds and sends requests to the Apple Push Notification Service (APNS), with a device token (a unique identifier for sending push notifications) and a JSON payload; APNS propagates the push to the iOS device. Android commonly uses Firebase Cloud Messaging (FCM) instead of APNS.", cite: "SDI1 p.153" },
    { id: 'f5', claim: "SMS commonly goes through third-party, mostly commercial, services such as Twilio and Nexmo; many companies choose commercial email services such as Sendgrid and Mailchimp, which offer a better delivery rate and data analytics.", cite: "SDI1 p.154" },
    { id: 'f6', claim: "When a user installs the app or signs up for the first time, API servers collect contact info (device tokens, phone numbers, email addresses) and store it in the database; emails and phone numbers sit in a user table and device tokens in a device table, and a user can have multiple devices.", cite: "SDI1 pp.155–156" },
    { id: 'f7', claim: "In the initial design, services 1 to N (a microservice, a cron job or a distributed system, such as a billing service emailing payment reminders or a shopping website texting that packages will arrive tomorrow) call one notification server, which provides APIs and builds payloads for the third-party services.", cite: "SDI1 pp.156–157" },
    { id: 'f8', claim: "Third-party integrations need good extensibility, so a service can be easily plugged in or unplugged; a third-party service might be unavailable in new markets, for example FCM is unavailable in China, where alternatives such as Jpush and PushY are used.", cite: "SDI1 p.157" },
    { id: 'f9', claim: "The initial single-server design has three problems: a single notification server is a single point of failure; it is hard to scale databases, caches and processing components independently; and processing and sending (such as building HTML pages and waiting for third-party responses) can overload the system, especially at peak hours.", cite: "SDI1 p.157" },
    { id: 'f10', claim: "The improved design moves the database and cache out of the notification server, adds more notification servers with automatic horizontal scaling, and introduces message queues to decouple the components.", cite: "SDI1 p.157" },
    { id: 'f11', claim: "Notification servers provide APIs only to internal or verified clients to prevent spam, carry out basic validation of emails and phone numbers, query the database or cache for the data needed to render a notification, and put notification data on message queues for parallel processing.", cite: "SDI1 p.158" },
    { id: 'f12', claim: "User info, device info and notification templates are cached; the database stores data about users, notifications and settings.", cite: "SDI1 p.159" },
    { id: 'f13', claim: "Message queues remove dependencies between components and act as buffers when high volumes are sent; each notification type gets its own queue, so an outage in one third-party service does not affect the other notification types. In Figure 10-10 each queue has its own workers, while the notification servers, cache and database are shared by all types.", cite: "SDI1 pp.158–159" },
    { id: 'f14', claim: "Workers are servers that pull notification events from the message queues and send them to the corresponding third-party services.", cite: "SDI1 p.159" },
    { id: 'f15', claim: "The send flow: a service calls the notification servers' API; the servers fetch metadata such as user info, device token and notification setting from cache or database; an event goes to the matching queue (an iOS push to the iOS PN queue); workers pull events and send them to third-party services, which deliver them to user devices.", cite: "SDI1 p.159" },
    { id: 'f16', claim: "A notification system cannot lose data: notifications can usually be delayed or re-ordered, but never lost; to achieve this it persists notification data in a notification log database and implements a retry mechanism.", cite: "SDI1 p.160" },
    { id: 'f17', claim: "Recipients will not always receive a notification exactly once: delivery is exactly once most of the time, but the distributed nature can cause duplicates; to reduce duplication the design adds a dedupe mechanism and handles each failure case carefully, and a simple dedupe checks each arriving event's ID when it first arrives and discards it if it has been seen before.", cite: "SDI1 p.160" },
    { id: 'f18', claim: "Notification templates are preformatted notifications customized with parameters, styling and tracking links; they keep the format consistent, reduce the margin of error and save time.", cite: "SDI1 p.161" },
    { id: 'f19', claim: "Users can feel overwhelmed by too many notifications, so many apps give fine-grained control through a notification setting table (user_id, channel, opt_in); before any notification is sent, the system checks that the user has opted in to that type.", cite: "SDI1 p.161" },
    { id: 'f20', claim: "The system can rate-limit how many notifications a user receives, which matters because users could turn notifications off completely if they are sent too often.", cite: "SDI1 p.161" },
    { id: 'f21', claim: "When a third-party service fails to send a notification, it is added back to the message queue for retrying; if the problem persists, an alert is sent to developers.", cite: "SDI1 p.161" },
    { id: 'f22', claim: "For iOS and Android apps, an appKey and appSecret are used to secure the push notification APIs; only authenticated or verified clients are allowed to send push notifications using the APIs.", cite: "SDI1 p.161" },
    { id: 'f23', claim: "A key metric is the total number of queued notifications; if it is large, the notification events are not being processed fast enough by workers, and to avoid delay in delivery more workers are needed.", cite: "SDI1 p.161" },
    { id: 'f24', claim: "Notification metrics such as open rate, click rate and engagement help in understanding customer behavior, so the notification system usually integrates with an analytics service; Figure 10-13 tracks events such as pending, sent, error, deliver, click and unsubscribe.", cite: "SDI1 p.162" },
    { id: 'f25', claim: "The updated design adds authentication and rate limiting to the notification servers, a retry mechanism where failed notifications go back on the queue and workers retry a predefined number of times, notification templates, and monitoring and tracking.", cite: "SDI1 p.163" },
  ],
}

export default lesson
