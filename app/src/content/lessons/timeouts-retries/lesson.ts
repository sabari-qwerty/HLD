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

// An illustrative shop: a product page calls a Reviews service. Service names, thread counts and
// latencies are illustrative unless a metric cites a fact.
const user = (extra: Partial<DNode> = {}) => node('user', 'client', 'Shopper', 0, 4, extra)
const page = (extra: Partial<DNode> = {}) => node('page', 'server', 'Product page', 4, 4, extra)
const reviews = (extra: Partial<DNode> = {}) => node('rev', 'service', 'Reviews', 9, 4, extra)
const u2p = (extra: Partial<DEdge> = {}) => edge('u-p', 'user', 'page', { active: true, ...extra })
const p2r = (extra: Partial<DEdge> = {}) => edge('p-r', 'page', 'rev', { active: true, ...extra })

// A four-layer chain used for retry amplification (SRE's example has 3 retrying layers above a database).
const chain = (states: Partial<Record<'js' | 'fe' | 'be' | 'db', Partial<DNode>>> = {}) => [
  node('js', 'client', 'Browser JS', 0, 4, states.js),
  node('fe', 'server', 'Frontend', 4, 4, states.fe),
  node('be', 'service', 'Backend', 8, 4, states.be),
  node('db', 'database', 'Database', 11, 4, states.db),
]
const chainEdges = (extra: (id: string) => Partial<DEdge> = () => ({})) => [
  edge('js-fe', 'js', 'fe', { active: true, ...extra('js-fe') }),
  edge('fe-be', 'fe', 'be', { active: true, ...extra('fe-be') }),
  edge('be-db', 'be', 'db', { active: true, ...extra('be-db') }),
]

// Three clients retrying the same degraded service, for the herd and jitter steps.
const clients = (extra: Partial<DNode> = {}) => [0, 1, 2].map((n) => node(`c${n}`, 'client', `Client ${n + 1}`, 1, 1 + n * 3, extra))
const clientEdges = (extra: Partial<DEdge> = {}) => [0, 1, 2].map((n) => edge(`c${n}-s`, `c${n}`, 'svc', { active: true, ...extra }))

// Circuit-breaker scenes: the page calls Reviews through a breaker.
const breaker = (label: string, extra: Partial<DNode> = {}) => node('cb', 'gateway', 'Circuit breaker', 6, 4, { sub: label, ...extra })
const cbScene = (caption: string, state: string, cb: Partial<DNode>, rev: Partial<DNode>, toRev: Partial<DEdge>, packets: Packet[], legend: DiagramScene['legend'] = ['request', 'response', 'error']) =>
  scene(caption, [page({ x: 2, state: 'active' }), breaker(state, cb), reviews({ x: 10, ...rev })], [edge('p-cb', 'page', 'cb', { active: true }), edge('cb-r', 'cb', 'rev', toRev)], packets, legend)

const lesson: Lesson = {
  num: 83,
  slug: 'timeouts-retries',
  title: 'Timeouts, retries (backoff + jitter), circuit breakers',
  summary: 'Protect a service from slow or failing dependencies: set timeouts and deadlines, retry with capped backoff and jitter at one layer only, and stop calling a broken dependency with a circuit breaker.',
  level: 'Intermediate',
  minutes: 14,
  prereqs: ['cascading-failures', 'idempotency-keys-safe-retries'],
  learn: [
    'Why every network call needs a timeout',
    'Pick a timeout from a percentile and pass deadlines down',
    'Retry with capped exponential backoff and jitter',
    'Avoid retry amplification across layers',
    'Circuit breakers: closed, open, half-open',
  ],
  steps: [
    step({
      id: 'hanging-call',
      short: 'A call that hangs',
      kind: 'problem',
      title: 'The Reviews service stops answering',
      body: [
        'A product page calls a **Reviews** service before it renders. Today Reviews is in trouble: requests go in, and no answers come back.',
        'In this illustrative page server, each request holds a worker thread while it waits (a blocking thread-per-request design). A call that never returns quietly **leaks** those resources.',
      ],
      facts: ['f1'],
      scene: scene(
        'The product page has sent a request to the Reviews service and is still waiting for an answer. The services are illustrative.',
        [user(), page({ state: 'slow', badge: 'waiting…' }), reviews({ state: 'slow', badge: 'no reply' })],
        [u2p(), p2r({ label: 'GET /reviews' })],
        [packet('u-p'), packet('p-r', { delayMs: 900, durationMs: 3000 })],
        ['request'],
      ),
    }),
    step({
      id: 'just-wait',
      short: 'Just wait for it',
      kind: 'naive',
      title: 'First try: just wait, it will answer eventually',
      body: [
        'Some network APIs set no timeout by default. JavaScript’s `XMLHttpRequest` defaults to a timeout of zero (no timeout). Python’s `requests` uses infinity by default, and Go’s HTTP package sets no timeout by default either.',
        'So the beginner’s code does not set one. Surely Reviews will reply soon.',
      ],
      callouts: [
        callout('warning', 'Defaults are not safe', 'Check what your HTTP client does when you set nothing. Several popular ones set no timeout at all, so a call that never returns can keep you waiting indefinitely.', ['f3']),
      ],
      facts: ['f3'],
      scene: scene(
        'The product page’s call to Reviews has no timeout. The call is labelled “timeout: none”.',
        [user(), page({ state: 'slow' }), reviews({ state: 'slow' })],
        [u2p(), p2r({ label: 'timeout: none' })],
        [packet('p-r', { durationMs: 3000 })],
        ['request'],
      ),
    }),
    step({
      id: 'threads-pile-up',
      short: 'Threads pile up',
      kind: 'break',
      title: 'Waiting threads pile up until the page falls over',
      body: [
        'Each new shopper adds another stuck thread. Soon the page has no threads left, and it cannot serve anyone, even though only one dependency is broken.',
        'This really happens. In Sam Newman’s AdvertCorp outage, workers waiting on one slow ad service filled the pool, new requests hung waiting for a worker, and connections went from about 40 to around 800 in five minutes before the site went down.',
      ],
      metrics: [metric('conns', 'AdvertCorp connections', '40 → ~800', ['f36'], true)],
      facts: ['f1', 'f2', 'f36'],
      scene: scene(
        'Many shoppers’ requests are stuck at the product page, which has run out of threads. The fault in Reviews has cascaded upstream.',
        [user({ badge: 'page never loads' }), page({ state: 'failed', badge: 'no free threads' }), reviews({ state: 'slow' })],
        [u2p({ style: 'error' }), p2r({ label: 'all threads waiting' })],
        [packet('u-p', { count: 4, style: 'error', dropAt: 0.8 }), packet('p-r', { count: 3, durationMs: 3000 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'set-timeout',
      short: 'Set a timeout',
      kind: 'technique',
      title: 'Set a timeout from the response-time percentile',
      body: [
        'Give every network call a **timeout**. Its job is to detect the fault and stop it spreading: after the timeout the caller stops waiting and can release its thread. The work downstream may still go on.',
        'How long? One method starts from the false-timeout rate you can accept. If you accept that 0.1% of calls that would eventually have returned a response time out, base the timeout on the dependency’s measured **99.9th-percentile** response time, as a starting point.',
      ],
      callouts: [
        callout('warning', 'A timeout is not an answer', 'When a call times out, you do not know whether the other side got it. The request may still be sitting in a queue and be processed later.', ['f4']),
        callout('good-to-know', 'Wrap it once', 'Put the timeout and monitoring in one library function, or in a sidecar proxy, so no call is forgotten.', ['f7']),
      ],
      whatChanged: ['+ Timeout on the Reviews call'],
      metrics: [metric('to', 'Timeout set at', 'p99.9', ['f6'], true)],
      facts: ['f1', 'f2', 'f4', 'f6', 'f7'],
      scene: scene(
        'The call to Reviews now gives up at the timeout, so the page renders without reviews instead of hanging. The p99.9 rule is from UDS; the page behaviour is illustrative.',
        [user(), page({ state: 'active' }), reviews({ state: 'slow' })],
        [u2p({ bidirectional: true }), p2r({ label: 'timeout = p99.9', style: 'error' })],
        [packet('u-p'), packet('p-r', { delayMs: 900, dropAt: 0.55, style: 'error' }), packet('u-p', { style: 'response', reverse: true, delayMs: 1900 })],
        ['request', 'response', 'error'],
      ),
    }),
    step({
      id: 'deadlines',
      short: 'Pass the deadline down',
      kind: 'technique',
      title: 'Share one deadline down the call chain',
      body: [
        'A timeout per call is not enough when calls are chained. Set one **deadline** at the top and pass it down. If A picks 30 seconds and spends 7 before calling B, B gets the remaining 23. If B spends 4 more, C gets 19.',
        'Each server checks the time left before each stage of work. Once the deadline has passed, the client has given up and the work earns no credit, so the server should usually skip it.',
      ],
      callouts: [
        callout('key-idea', 'Budgets, not guesses', 'Newman’s version: if a page must render in 1,000 ms and 300 ms is already gone when you call the ad service, wait no more than 700 ms for the remaining calls.', ['f10']),
      ],
      whatChanged: ['+ Absolute deadline sent with each RPC'],
      metrics: [metric('left', 'Deadline left at C', '19 s', ['f11'], true)],
      facts: ['f10', 'f11', 'f12'],
      scene: scene(
        'Server A starts with a 30-second deadline, B receives 23 seconds and C receives 19 seconds, following the SRE book’s example.',
        [node('a', 'server', 'Server A', 1, 4, { state: 'active', badge: '30 s' }), node('b', 'service', 'Server B', 6, 4, { state: 'active', badge: '23 s left' }), node('c', 'service', 'Server C', 11, 4, { state: 'active', badge: '19 s left' })],
        [edge('a-b', 'a', 'b', { active: true, label: 'after 7 s' }), edge('b-c', 'b', 'c', { active: true, label: 'after 4 s' })],
        [packet('a-b'), packet('b-c', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'retry-now',
      short: 'Just retry',
      kind: 'break',
      title: 'Retrying without backing off feeds the overload',
      body: [
        'A failed call can be retried. If a short network blip caused the failure, a retry after a short wait will probably work. But if the dependency is **overwhelmed**, retrying straight away only adds load.',
        'In the SRE book’s example, a backend can take 10,000 QPS per task and gets 10,100. It rejects 100, those 100 are retried every second, and it now sees 10,200. The retries keep growing. If the task cannot cope, it can crash, and its load moves onto the other tasks.',
      ],
      metrics: [metric('qps', 'Backend load', '10,100 → 10,200 QPS', ['f25'], true)],
      facts: ['f13', 'f25'],
      scene: scene(
        'The frontend retries rejected requests, so the overloaded backend receives even more traffic and starts to fail. In the SRE example retries go out every 1,000 ms; the animation timing is illustrative.',
        [node('fe', 'server', 'Frontend', 2, 4, { state: 'active' }), node('be', 'service', 'Backend', 9, 4, { state: 'failed', badge: 'over limit' })],
        [edge('f-b', 'fe', 'be', { active: true, label: 'retry' })],
        [packet('f-b', { count: 3 }), packet('f-b', { style: 'error', reverse: true, delayMs: 900 }), packet('f-b', { count: 3, delayMs: 1200 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'backoff',
      short: 'Exponential backoff',
      kind: 'technique',
      title: 'Back off: wait longer after each failure',
      body: [
        'Slow retries down. Use **capped exponential backoff**: delay = min(cap, initial · 2^attempt), where attempt is 0 for the first retry. With a 2-second start and an 8-second cap, the waits are 2, 4 and 8 seconds, and then 8 every time after.',
        'Stop when you reach a maximum number of retries, or when enough time has passed since the first request.',
      ],
      callouts: [
        callout('anti-pattern', 'Don’t retry what can’t succeed', 'If the error will not go away (say, the caller is not authorized), fail fast. A 404 is unlikely to be worth a retry; a 503 or 504 may be temporary. And if a non-idempotent call actually succeeded but its reply was lost, a retry can perform it twice, unless the server deduplicates.', ['f17', 'f18', 'f19']),
      ],
      whatChanged: ['+ Delay grows 2 s → 4 s → 8 s, then capped'],
      metrics: [metric('delays', 'Retry delays', '2 s, 4 s, 8 s, 8 s…', ['f15'], true)],
      facts: ['f14', 'f15', 'f17', 'f18', 'f19'],
      scene: scene(
        'The client sends the request, then retries after waits of 2, 4 and then 8 seconds, using UDS’s example values. The animation compresses the waits.',
        [node('cl', 'client', 'Client', 1, 4, { state: 'active', badge: '1 try + 3 retries' }), node('svc', 'service', 'Service', 10, 4, { state: 'slow' })],
        [edge('c-s', 'cl', 'svc', { active: true, label: 'wait 2 s, 4 s, 8 s' })],
        [packet('c-s', { once: true }), packet('c-s', { delayMs: 700, once: true }), packet('c-s', { delayMs: 1700, once: true }), packet('c-s', { delayMs: 3700, once: true })],
        ['request'],
      ),
    }),
    step({
      id: 'jitter',
      short: 'Add jitter',
      kind: 'technique',
      title: 'Add jitter so clients don’t retry together',
      body: [
        'Backoff alone has a catch. When a service degrades, many clients fail at about the same moment, so their retries also tend to land **at about the same time**. Each wave hits the service with a fresh spike.',
        'Add **random jitter**: delay = random(0, min(cap, initial · 2^attempt)), with attempt again 0 for the first retry. Retries spread out over time, and the load smooths out.',
      ],
      whatChanged: ['+ Random delay between 0 and the backoff'],
      facts: ['f16', 'f24'],
      scene: scene(
        'Three clients retry the degraded service at different random times instead of all at once. The number of clients is illustrative.',
        [...clients({ state: 'active' }), node('svc', 'service', 'Service', 10, 4, { state: 'slow', sub: 'recovering' })],
        clientEdges({ label: undefined }),
        [packet('c0-s', { delayMs: 0 }), packet('c1-s', { delayMs: 1100 }), packet('c2-s', { delayMs: 2300 })],
        ['request'],
      ),
    }),
    step({
      id: 'amplification',
      short: 'Retries multiply',
      kind: 'break',
      title: 'Retries at every layer multiply',
      body: [
        'Now every layer retries. The browser, the frontend and the backend each make up to 4 attempts (1 try + 3 retries). If the database is overloaded, one click can become 4 × 4 × 4 = **64** attempts on it.',
        'The deeper a service sits in the chain, the more load it can see from this retry amplification.',
      ],
      metrics: [metric('attempts', 'DB attempts per click', '64', ['f23'], true)],
      facts: ['f22', 'f23'],
      scene: scene(
        'Browser, frontend and backend each retry, so attempts multiply on the way down to the overloaded database, following the SRE book’s example.',
        [...chain({ js: { state: 'active', badge: '×4' }, fe: { state: 'active', badge: '×4' }, be: { state: 'slow', badge: '×4' }, db: { state: 'failed', badge: '64 attempts' } })],
        chainEdges((id) => ({ style: id === 'be-db' ? 'error' : 'request' })),
        [packet('js-fe', { count: 2 }), packet('fe-be', { count: 3, delayMs: 600 }), packet('be-db', { count: 5, delayMs: 1200, style: 'error' })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'one-layer',
      short: 'Retry at one layer',
      kind: 'technique',
      title: 'Retry at one layer, with a budget',
      body: [
        'With long chains, pick **one** layer to retry and let every other layer fail fast. In Google’s practice, that is the layer just above the one rejecting requests. When it gives up, it returns an “overloaded; don’t retry” error, or a degraded response, so the layers above do not retry.',
        'Add **retry budgets**. When a client gets a “task overloaded” error, Google allows up to three attempts per request, and retries only while retries stay below 10% of that client’s requests. In the worst case, three attempts alone let load approach 3×; with the 10% budget, growth in the general case is about 1.1×.',
      ],
      callouts: [
        callout('good-to-know', 'A process-wide budget', 'The SRE book also suggests a server-wide retry budget, such as 60 retries per minute in a process. Past that, fail the request instead of retrying.', ['f24']),
      ],
      whatChanged: ['− Retries in browser and frontend', '+ Backend retries, within a budget', '+ “Overloaded; don’t retry” error upward'],
      metrics: [metric('growth', 'Load growth with 10% budget', '~1.1×', ['f26'], true)],
      facts: ['f22', 'f24', 'f26', 'f27'],
      scene: scene(
        'Only the backend, the layer just above the database, retries. It sends “don’t retry” back up, so the frontend and browser fail fast.',
        [...chain({ js: { badge: 'fail fast' }, fe: { badge: 'fail fast' }, be: { state: 'active', badge: 'retries < 10%' }, db: { state: 'slow' } })],
        [
          edge('js-fe', 'js', 'fe', { active: true }), edge('fe-be', 'fe', 'be', { active: true, label: 'overloaded; don’t retry', style: 'error' }),
          edge('be-db', 'be', 'db', { active: true }),
        ],
        [packet('js-fe'), packet('fe-be', { delayMs: 600 }), packet('be-db', { delayMs: 1200 }), packet('fe-be', { style: 'error', reverse: true, delayMs: 2200 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'breaker-closed',
      short: 'Breaker: closed → open',
      kind: 'technique',
      title: 'Circuit breaker: stop calling a dependency that keeps failing',
      body: [
        'Retries make sense when the next call will **probably succeed**. When Reviews stays down, every retry and timeout just slows the page. A **circuit breaker** helps when the next call will **probably fail**.',
        'While **closed**, the breaker passes calls through and counts failures such as errors and timeouts. When failures exceed a threshold within a time window, it trips **open**. Calls then fail immediately, without touching the network.',
      ],
      callouts: [
        callout('key-idea', 'Degrade, don’t die', 'If the dependency is not critical, carry on without it. When Amazon’s recommendation service is unavailable, the front page renders without recommendations.', ['f31']),
      ],
      whatChanged: ['+ Circuit breaker between page and Reviews'],
      facts: ['f28', 'f29', 'f30', 'f31'],
      scene: cbScene(
        'The circuit breaker has counted too many failed calls to Reviews and is now open, so calls fail immediately and never reach Reviews.',
        'open: fail fast',
        { state: 'failed', badge: 'tripped' },
        { state: 'failed' },
        { broken: true, label: 'no calls sent' },
        [packet('p-cb'), packet('p-cb', { style: 'error', reverse: true, delayMs: 900 })],
      ),
    }),
    step({
      id: 'half-open',
      short: 'Breaker: half-open',
      kind: 'technique',
      title: 'Half-open: test whether it has recovered',
      body: [
        'After a while, the breaker moves to **half-open** and lets the next call through as a test. If it succeeds, the breaker **closes** and traffic flows again. If it fails, the breaker goes back to **open**.',
        'Newman’s variant sends a few requests through and resets after enough healthy answers. For HTTP, he has commonly counted a timeout or some 5XX codes as a failure.',
      ],
      callouts: [
        callout('good-to-know', 'One breaker per dependency', 'At AdvertCorp, Newman’s team gave each downstream legacy system its own breaker. When one blew, the site said it could not show, say, turnip ads, and everything else kept working.', ['f34']),
      ],
      whatChanged: ['+ Trial call through a half-open breaker'],
      facts: ['f32', 'f33', 'f34'],
      scene: cbScene(
        'The breaker is half-open and lets one trial call through to Reviews. The call succeeds, so the breaker will close.',
        'half-open: one trial',
        { state: 'slow', badge: 'testing' },
        { state: 'active', badge: 'recovered' },
        { active: true, bidirectional: true, label: 'trial call' },
        [packet('p-cb'), packet('cb-r', { delayMs: 900 }), packet('cb-r', { style: 'response', reverse: true, delayMs: 1800 })],
      ),
    }),
    step({
      id: 'tuning',
      short: 'Tuning is hard',
      kind: 'tradeoff',
      title: 'Every knob has a cost',
      body: [
        '**Timeouts:** too long and users wait, too short and you risk treating a call that was only slow as failed. Newman’s AdvertCorp team found a 30-second timeout on a call that normally took well under a second. With pages targeting 4–6 seconds, they cut it to 1 second.',
        '**Retries** add waiting time: Newman’s example of a 500 ms timeout with three retries one second apart can take up to 3.5 seconds. That total holds when the four attempts start one second apart; waiting a full second after each 500 ms timeout would stretch it to 5 seconds. **Breakers** need a failure threshold and a wait before half-open. UDS says these depend on context and are best chosen from data about past failures.',
      ],
      metrics: [metric('worst', 'Worst-case wait (BM, attempts start 1 s apart)', '3.5 s', ['f21'], true)],
      facts: ['f5', 'f8', 'f9', 'f21', 'f32'],
      scene: scene(
        'One call and three retries, each with a 500 ms timeout and starting one second apart, can take up to 3.5 seconds, following Newman’s example.',
        [node('cl', 'client', 'Caller', 1, 4, { state: 'slow', badge: 'up to 3.5 s' }), node('svc', 'service', 'Dependency', 10, 4, { state: 'slow' })],
        [edge('c-s', 'cl', 'svc', { active: true, label: '500 ms timeout, attempts start 1 s apart' })],
        [packet('c-s', { dropAt: 0.6, style: 'error' }), packet('c-s', { delayMs: 1000, dropAt: 0.6, style: 'error' }), packet('c-s', { delayMs: 2000, dropAt: 0.6, style: 'error' }), packet('c-s', { delayMs: 3000, dropAt: 0.6, style: 'error' })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Recap: fail fast, retry carefully',
      body: [
        '**Timeout** every network call, and pass one **deadline** down the chain.',
        '**Retry** only errors that are likely transient, and only when the call is safe to repeat, with capped **exponential backoff** plus **jitter**.',
        'Retry at **one layer**, inside a **retry budget**, and send “don’t retry” upward.',
        'Use a **circuit breaker** (closed → open → half-open) when the next call will probably fail, and degrade gracefully when the dependency is non-critical.',
      ],
      facts: ['f1', 'f11', 'f16', 'f17', 'f22', 'f26', 'f27', 'f29', 'f30', 'f31'],
      scene: cbScene(
        'Recap: the page calls Reviews through a closed circuit breaker with a timeout.',
        'closed: pass-through',
        { state: 'active' },
        { state: 'active' },
        { active: true, bidirectional: true, label: 'timeout + backoff' },
        [packet('p-cb'), packet('cb-r', { delayMs: 900 }), packet('cb-r', { style: 'response', reverse: true, delayMs: 1800 })],
        ['request', 'response'],
      ),
    }),
  ],
  wwh: {
    why: [
      'A network call without a timeout may never return and leaks resources; timeouts stop connectivity faults from cascading (f1, f2).',
      'Naive retries add load to a service that is already overloaded, and the retry volume can grow until it crashes (f13, f25).',
      'When a dependency stays down, waiting and retrying makes the caller slow for its own clients (f28).',
    ],
    when: [
      'Always set a timeout on network calls and on anything that might never return (f1, f2).',
      'Retry when the failure is likely short-lived, such as a brief connectivity issue (f13).',
      'Use a circuit breaker when failures are not transient and the next call is expected to fail (f29).',
    ],
    whenNot: [
      'Don’t retry errors that won’t go away, such as an unauthorized caller; a 404 is usually a poor retry candidate (f17, f18).',
      'Be careful retrying non-idempotent calls: a lost acknowledgement can make a retry run the action twice unless it is deduplicated (f17, f19).',
      'Don’t retry at every layer of a long chain; retry at one and fail fast elsewhere (f22).',
    ],
    how: [
      'Base timeouts on a measured response-time percentile, such as p99.9 for a 0.1% false-timeout rate, as a starting point (f6).',
      'Propagate one absolute deadline and check the time left before each stage (f11, f12).',
      'Backoff: delay = random(0, min(cap, initial · 2^attempt)), with attempt = 0 for the first retry (f15, f16).',
      'Limit attempts per request and add a retry budget per client or process; Google’s 10% client budget applies to “task overloaded” errors (f24, f26).',
      'Circuit breaker: count failures while closed, fail fast while open, and trial one call while half-open (f30, f32).',
    ],
    tradeoffs: [
      'Short timeouts detect faults faster but risk declaring a merely slow node dead; long ones keep users waiting (f5).',
      'Retries add up to the total wait: a 500 ms timeout with three retries starting one second apart can reach 3.5 s (f21).',
      'Breaker thresholds and wait times depend on context and are best tuned from past-failure data (f32).',
    ],
    facts: ['f1', 'f2', 'f5', 'f6', 'f11', 'f12', 'f13', 'f15', 'f16', 'f17', 'f18', 'f19', 'f21', 'f22', 'f24', 'f25', 'f26', 'f28', 'f29', 'f30', 'f32'],
  },
  quiz: [
    {
      q: 'With capped exponential backoff, an initial backoff of 2 s and a cap of 8 s, what are the first four retry delays (before jitter)?',
      options: ['2, 2, 2, 2 s', '2, 4, 6, 8 s', '2, 4, 8, 8 s', '2, 4, 8, 16 s'],
      answer: 2,
      explain: 'With attempt = 0 for the first retry, delay = min(cap, initial · 2^attempt) gives 2 s, then doubles each time until it reaches the 8-second cap, so 2, 4, 8, then 8 again.',
      facts: ['f15'],
    },
    {
      q: 'The browser, frontend and backend each make up to 4 attempts (1 + 3 retries). How many attempts can one user action create on an overloaded database?',
      options: ['4', '12', '16', '64'],
      answer: 3,
      explain: 'Attempts multiply layer by layer: 4 × 4 × 4 = 64. That is why the SRE book advises against retrying at multiple levels.',
      facts: ['f23'],
    },
    {
      q: 'A circuit breaker is half-open and the trial call fails. What happens next?',
      options: ['It closes', 'It goes back to open', 'It stays half-open forever', 'It retries immediately with no limit'],
      answer: 1,
      explain: 'In the half-open state, a successful call closes the breaker and a failed call sends it back to open.',
      facts: ['f32'],
    },
  ],
  sources: [
    { id: 'f1', claim: "When a network call is made, it is best practice to configure a timeout that fails the call if no response arrives in time; a call made without a timeout might never return, and calls that never return leak resources.", cite: "UDS p.271" },
    { id: 'f2', claim: "The role of timeouts is to detect connectivity faults and stop them from cascading from one component to another; in general, timeouts are a must-have for any operation that could potentially never return, like acquiring a mutex.", cite: "UDS p.271" },
    { id: 'f3', claim: "Some network APIs have no timeout configured by default: JavaScript's XMLHttpRequest defaults to a timeout of zero (no timeout), Python's popular requests library uses a default timeout of infinity, and Go's HTTP package does not use timeouts by default.", cite: "UDS pp.271–272" },
    { id: 'f4', claim: "When a timeout occurs, the sender still does not know whether the remote node got the request, and if the request is still queued somewhere it may still be delivered to the recipient even though the sender has given up.", cite: "DDIA p.293" },
    { id: 'f5', claim: "A long timeout means a long wait until a node is declared dead, while a short timeout detects faults faster but carries a higher risk of declaring a node dead when it only suffered a temporary slowdown, such as a load spike.", cite: "DDIA p.295" },
    { id: 'f6', claim: "One way to choose a timeout is to base it on the desired false-timeout rate: if a service is willing to accept that 0.1% of downstream requests that would eventually have returned a response time out (a 0.1% false-timeout rate), it can configure the timeout based on the 99.9th percentile of the downstream service's response time.", cite: "UDS p.273" },
    { id: 'f7', claim: "Ideally a network call is wrapped in a library function that sets a timeout and monitors the request, or a co-located reverse proxy (sidecar) enforces timeouts and monitors calls on the process's behalf.", cite: "UDS p.273" },
    { id: 'f8', claim: "In Newman's AdvertCorp case, downstream calls to an ad service had a 30-second timeout even though the service normally answered in much less than a second and pages had a 4–6 second render target; the team set the call timeout to 1 second and added a 1-second timeout on waiting for an HTTP worker.", cite: "BM pp.494–495" },
    { id: 'f9', claim: "Newman advises putting timeouts on all out-of-process calls, picking a default timeout for everything, logging timeouts, and using normal healthy response times to guide the threshold.", cite: "BM p.495" },
    { id: 'f10', claim: "Beyond a timeout per call, an overall operation can have a time budget that is passed downstream: if a page must render within 1,000 ms and 300 ms has already passed when the ad service is called, the remaining calls should wait no longer than 700 ms.", cite: "BM p.495" },
    { id: 'f11', claim: "With deadline propagation, a deadline is set high in the stack and every RPC in the resulting tree shares the same absolute deadline: if A picks a 30-second deadline and spends 7 seconds before calling B, the RPC to B gets 23 seconds, and if B then spends 4 seconds before calling C, C gets 19 seconds.", cite: "SRE ch \"Addressing Cascading Failures\" § Deadline propagation" },
    { id: 'f12', claim: "A server should check the deadline left before each stage of a request; work done after the client has already given up earns no credit, and a common theme in many cascading outages is servers spending resources on requests that will exceed their client's deadline.", cite: "SRE ch \"Addressing Cascading Failures\" § Missing deadlines" },
    { id: 'f13', claim: "When a request fails or times out, the client can fail fast or retry; if a short-lived connectivity issue caused the failure, retrying after some backoff time has a high probability of succeeding, but if the downstream service is overwhelmed, retrying immediately only makes matters worse.", cite: "UDS pp.273–274" },
    { id: 'f14', claim: "Retries should be slowed down with increasingly longer delays until either a maximum number of retries is reached or enough time has passed since the initial request.", cite: "UDS p.274" },
    { id: 'f15', claim: "Capped exponential backoff computes delay = min(cap, initial-backoff · 2^attempt); in UDS's example, with an 8-second cap and a 2-second initial backoff, the first retry delay is 2 seconds, the second 4 seconds, the third 8 seconds, and every further delay is capped at 8 seconds (so the first retry uses attempt = 0).", cite: "UDS p.274" },
    { id: 'f16', claim: "Even with exponential backoff, clients that see failures at about the same time retry at about the same time, hitting a degraded service with load spikes that degrade it further; adding random jitter, delay = random(0, min(cap, initial-backoff · 2^attempt)), spreads retries out over time.", cite: "UDS p.274" },
    { id: 'f17', claim: "Not every retryable call should be retried: if the error is not short-lived, such as the process not being authorized for the endpoint, the request will fail again and should fail fast, and retrying a non-idempotent call can have side effects that affect correctness.", cite: "UDS p.275" },
    { id: 'f18', claim: "Newman notes that HTTP status codes help decide whether to retry: a 404 Not Found is unlikely to be worth retrying, while a 503 Service Unavailable or a 504 Gateway Time-out could be temporary and could justify a retry.", cite: "BM p.496" },
    { id: 'f19', claim: "If a transaction actually succeeded but the acknowledgement was lost in the network, the client thinks it failed and a retry performs it twice, unless an application-level deduplication mechanism is in place.", cite: "DDIA p.245" },
    { id: 'f20', claim: "If a transaction error is due to overload, retrying makes the problem worse; DDIA suggests limiting the number of retries, using exponential backoff, and handling overload errors differently from other errors where possible.", cite: "DDIA p.246" },
    { id: 'f21', claim: "Retries should account for the timeout: with a 500 ms timeout and up to three retries one second apart, a caller could wait up to 3.5 seconds before giving up.", cite: "BM p.496" },
    { id: 'f22', claim: "In a chain where a client calls A, A calls B and B calls C, retries at several levels amplify each other, and the deeper a service sits in the chain, the higher the load it can see from retry amplification; with long chains, UDS suggests retrying at a single level and failing fast in all the others.", cite: "UDS pp.275–276" },
    { id: 'f23', claim: "If the backend, frontend and JavaScript layers all issue 3 retries (4 attempts), a single user action may create 64 attempts (4^3) on an overloaded database.", cite: "SRE ch \"Addressing Cascading Failures\" § Retries" },
    { id: 'f24', claim: "SRE recommends always using randomized exponential backoff, limiting retries per request, and considering a server-wide retry budget, for example only 60 retries per minute in a process, beyond which requests simply fail instead of retrying.", cite: "SRE ch \"Addressing Cascading Failures\" § Retries" },
    { id: 'f25', claim: "In SRE's retry example, a backend limited to 10,000 QPS per task receives 10,100 QPS; the 100 rejected QPS are retried every 1,000 ms, so the backend sees 10,200 QPS, and the retry volume keeps growing until the backend can crash and push its load onto the remaining tasks.", cite: "SRE ch \"Addressing Cascading Failures\" § Retries" },
    { id: 'f26', claim: "When a client receives a \"task overloaded\" error, Google uses a per-request budget of up to three attempts and a per-client budget that only allows a retry while retries are below 10% of requests; in the worst case the per-request limit alone lets load grow to just under 3x, while the 10% per-client budget reduces the growth to about 1.1x in the general case.", cite: "SRE ch \"Handling Overload\" § Deciding to Retry" },
    { id: 'f27', claim: "In a deep stack, requests should be retried only at the layer immediately above the layer that rejects them; once that layer gives up it returns an \"overloaded; don't retry\" error or a degraded response, which avoids a combinatorial retry explosion.", cite: "SRE ch \"Handling Overload\" § Deciding to Retry" },
    { id: 'f28', claim: "If failures are not transient and a dependency stays unresponsive, retrying makes a service slower for its own clients and that slowness can spread; a circuit breaker detects long-term degradation and stops new requests from being sent downstream, with the goal of letting a sub-system fail without slowing down the caller.", cite: "UDS p.276" },
    { id: 'f29', claim: "Retries help when the next call is expected to succeed, while circuit breakers, which prevent network calls entirely, help when the next call is expected to fail.", cite: "UDS p.277" },
    { id: 'f30', claim: "A circuit breaker can be implemented as a state machine with closed, open and half-open states; when closed it passes calls through and counts failures such as errors and timeouts, and if failures exceed a threshold within a time interval, it trips and opens.", cite: "UDS p.277" },
    { id: 'f31', claim: "When the circuit is open, calls are not attempted and fail immediately; if the dependency is non-critical, the service should degrade gracefully, for example Amazon's front page renders without recommendations if the recommendation service is unavailable.", cite: "UDS pp.277–278" },
    { id: 'f32', claim: "After some time the breaker moves to half-open and lets the next call through; if it succeeds the breaker closes, and if it fails the breaker opens again. How many failures should trip it and how long to wait before half-open depend on context and are best chosen from data about past failures.", cite: "UDS p.278" },
    { id: 'f33', claim: "Newman has commonly treated a timeout or a subset of 5XX HTTP codes as a failure for an HTTP circuit breaker; after a certain period in the open state the client sends a few requests through and resets the breaker if it gets enough healthy responses.", cite: "BM pp.498–499" },
    { id: 'f34', claim: "In AdvertCorp, Newman's team scoped one circuit breaker per downstream legacy system, and when a breaker blew the website showed that it could not currently display, say, turnip ads, while the rest of the site kept working.", cite: "BM pp.499–500" },
    { id: 'f35', claim: "Newman recommends mandating circuit breakers for all synchronous downstream calls; they let an application fail fast, which is always better than failing slow.", cite: "BM pp.498, 501" },
    { id: 'f36', claim: "In Newman's AdvertCorp outage, a slow downstream ad service held HTTP workers while they waited to time out; new requests then hung waiting for a worker because the pool's wait timeout was disabled by default, and the application went from about 40 concurrent connections to around 800 in five minutes, which brought it down.", cite: "BM p.492" },
  ],
}

export default lesson
