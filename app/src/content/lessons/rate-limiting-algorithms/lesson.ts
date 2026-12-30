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

// Client → rate limiter middleware → API servers. Each algorithm step reuses that algorithm's own
// worked example from SDI1 ch4; the client and API names are illustrative.
const client = (extra: Partial<DNode> = {}) => node('cl', 'client', 'API client', 0, 4, extra)
const limiter = (label: string, extra: Partial<DNode> = {}) => node('rl', 'gateway', label, 5, 4, { state: 'active', ...extra })
const api = (extra: Partial<DNode> = {}) => node('api', 'server', 'API servers', 10, 4, extra)
const c2l = (extra: Partial<DEdge> = {}) => edge('c-l', 'cl', 'rl', { active: true, ...extra })
const l2a = (extra: Partial<DEdge> = {}) => edge('l-a', 'rl', 'api', { active: true, ...extra })
const flow = (caption: string, rl: DNode, opts: { cl?: Partial<DNode>; api?: Partial<DNode>; c2l?: Partial<DEdge>; l2a?: Partial<DEdge>; packets?: Packet[]; legend?: DiagramScene['legend']; extra?: DNode[]; extraEdges?: DEdge[] } = {}) =>
  scene(
    caption,
    [client(opts.cl), rl, api(opts.api), ...(opts.extra ?? [])],
    [c2l(opts.c2l), l2a(opts.l2a), ...(opts.extraEdges ?? [])],
    opts.packets ?? [packet('c-l', { count: 3 }), packet('l-a', { delayMs: 900, count: 2 })],
    opts.legend ?? ['request', 'response', 'error'],
  )
// Allowed requests pass; the rest bounce back with an error packet.
const allowAndReject = (allowed = 2) => [
  packet('c-l', { count: allowed + 1 }),
  packet('l-a', { delayMs: 900, count: allowed }),
  packet('c-l', { style: 'error', reverse: true, delayMs: 1300 }),
]

const lesson: Lesson = {
  num: 84,
  slug: 'rate-limiting-algorithms',
  title: 'Rate-limiting algorithms: token/leaky bucket, fixed/sliding window',
  summary: 'Cap how fast each client can call your API. Compare fixed windows, sliding logs, sliding window counters, token buckets and leaky buckets, then share the counters across servers.',
  level: 'Intermediate',
  minutes: 14,
  prereqs: ['api-contracts', 'caching-patterns'],
  learn: [
    'Why the limit belongs on the server side',
    'Fixed window and its edge burst',
    'Sliding log vs sliding window counter',
    'Token bucket (bursts) vs leaky bucket (steady)',
    'Shared counters, races and 429 responses',
  ],
  steps: [
    step({
      id: 'runaway-client',
      short: 'A runaway client',
      kind: 'problem',
      title: 'One client floods the API',
      body: [
        'A partner’s script has a bug and calls your photo API in a tight loop. Every call costs CPU, and some cost money because they call a paid third-party API.',
        'A **rate limiter** caps how many requests a client may send in a period, such as “no more than 2 posts per second per user”. Calls above the limit are blocked.',
      ],
      callouts: [
        callout('anti-pattern', 'Don’t enforce it in the client', 'Client requests can easily be forged, and you may not control the client code. Put the limiter on the server side, often in middleware or an API gateway.', ['f7']),
      ],
      facts: ['f1', 'f2', 'f7'],
      scene: flow(
        'A buggy client sends a flood of requests straight through to the API servers, which are overloaded. The client and its bug are illustrative.',
        node('rl', 'gateway', 'No limiter yet', 5, 4, { state: 'dimmed' }),
        { cl: { badge: 'tight loop' }, api: { state: 'failed', badge: 'overloaded' }, packets: [packet('c-l', { count: 5 }), packet('l-a', { count: 5, delayMs: 600 })], legend: ['request'] },
      ),
    }),
    step({
      id: 'fixed-window',
      short: 'Count per minute',
      kind: 'naive',
      title: 'First try: count requests in each minute',
      body: [
        'The obvious idea is the **fixed window counter**. Cut time into fixed windows, such as one minute, and keep a counter for each. Every request adds one. Once the counter hits the limit, drop new requests until the next window starts.',
        'It is easy to understand and cheap on memory. A limit that resets on the minute also suits some use cases.',
      ],
      whatChanged: ['+ Rate limiter middleware', '+ One counter per window'],
      metrics: [metric('limit', 'Limit (SDI1 example)', '5 / minute', ['f18'], true)],
      facts: ['f17', 'f18', 'f19'],
      scene: flow(
        'The limiter counts requests in the current one-minute window. With a limit of 5, the first five requests in a window pass; once the count reaches 5, new requests are dropped until the next window starts. The current count of 3 is illustrative.',
        limiter('Fixed window', { sub: '2:00–2:01', badge: 'count 3 / 5' }),
        { packets: [packet('c-l', { count: 2 }), packet('l-a', { delayMs: 900, count: 2 })] },
      ),
    }),
    step({
      id: 'edge-burst',
      short: 'Burst at the edge',
      kind: 'break',
      title: 'Twice the limit slips through at the window edge',
      body: [
        'Suppose the limit is 5 per minute and resets on the round minute. A client sends 5 requests just before 2:01:00 and 5 more just after it. Each window sees only 5, so all 10 pass.',
        'But in the one-minute stretch from 2:00:30 to 2:01:30, **10 requests** got through: twice the limit.',
      ],
      metrics: [metric('passed', 'Passed in one minute', '10 (limit 5)', ['f18'], true)],
      facts: ['f18', 'f19'],
      scene: flow(
        'A burst of five requests just before the 2:01:00 reset passes, the counter resets, and a second burst of five just after also passes, so ten reach the API within one minute, following SDI1’s example.',
        limiter('Fixed window', { state: 'slow', sub: 'reset at 2:01:00', badge: '5 + 5 passed' }),
        { api: { state: 'slow', badge: '10 in 60 s' }, extra: [node('reset', 'note', 'Counter resets at 2:01:00', 5, 7)], packets: [packet('c-l', { count: 5 }), packet('l-a', { count: 5, delayMs: 600 }), packet('c-l', { count: 5, delayMs: 2000 }), packet('l-a', { count: 5, delayMs: 2600 })], legend: ['request'] },
      ),
    }),
    step({
      id: 'sliding-log',
      short: 'Sliding window log',
      kind: 'technique',
      title: 'Sliding window log: remember every timestamp',
      body: [
        'Keep a **log of request timestamps**, often in a Redis sorted set. On each request, drop timestamps older than the window, add the new one, and accept the request if the log is at or under the limit.',
        'With a limit of 2 per minute: 1:00:01 and 1:00:30 pass. 1:00:50 is rejected (the log reaches 3). At 1:01:40, the two entries before 1:00:40 expire, so that request passes.',
      ],
      callouts: [
        callout('warning', 'Accurate, but memory-hungry', 'It enforces the rolling limit on admitted requests: no rolling window ever admits more than the limit. In SDI1’s variant, rejected requests also leave timestamps in the log, which costs memory and can make it stricter: a request can be rejected even when fewer than the limit were actually admitted. The log also grows with the number of requests.', ['f10', 'f21', 'f22']),
      ],
      whatChanged: ['− Per-window counter', '+ Log of timestamps per client'],
      metrics: [metric('limit', 'Limit (SDI1 example)', '2 / minute', ['f21'], true)],
      facts: ['f20', 'f21', 'f22'],
      scene: flow(
        'The limiter keeps a timestamp log for the client. The request at 1:00:50 makes the log size 3, so it is rejected, following SDI1’s example.',
        limiter('Sliding log', { sub: '1:00:01 · 1:00:30 · 1:00:50', badge: 'size 3 > 2' }),
        { extra: [node('log', 'cache', 'Redis sorted set', 5, 7, { sub: 'timestamps' })], extraEdges: [edge('l-log', 'rl', 'log', { active: true, bidirectional: true })], packets: allowAndReject(2) },
      ),
    }),
    step({
      id: 'sliding-counter',
      short: 'Sliding window counter',
      kind: 'technique',
      title: 'Sliding window counter: two counters and a weighted guess',
      body: [
        'Keep just two numbers: the count in the **previous** window and in the **current** one. Estimate the rolling window as current + previous × (how much of the rolling window still overlaps the previous one).',
        'SDI1’s example: limit 7 per minute, 5 requests last minute, 3 so far this minute, and a new request arrives 30% into the minute. Before the new request is counted, the estimate is 3 + 5 × 0.7 = 6.5, rounded down to 6 here, so it passes. Admitting it makes the current count 4 and the estimate 4 + 3.5 = 7.5, so the limit is reached and another request at the same moment is blocked.',
      ],
      callouts: [
        callout('good-to-know', 'An approximation that works', 'It assumes last minute’s requests were spread evenly. SDI1 cites Cloudflare experiments where only 0.003% of 400 million requests were wrongly allowed or limited.', ['f25']),
        callout('key-idea', 'Same idea, from buckets', 'UDS builds it from time buckets: weight each bucket by its overlap with the window. With one-minute buckets that is just two counters per API key, and smaller buckets cut the error.', ['f26', 'f27']),
      ],
      whatChanged: ['− Timestamp log', '+ Two counters per client'],
      metrics: [metric('est', 'Estimate before admission', '3 + 5 × 0.7 = 6.5', ['f24'], true)],
      facts: ['f23', 'f24', 'f25', 'f26', 'f27'],
      scene: flow(
        'Before admitting the new request, the limiter weights the previous minute’s 5 requests by 0.7 and adds the current minute’s 3, giving 6.5, under the limit of 7, following SDI1’s example.',
        limiter('Sliding counter', { sub: 'prev 5 · curr 3', badge: '6.5 < 7' }),
        { packets: [packet('c-l'), packet('l-a', { delayMs: 900 })] },
      ),
    }),
    step({
      id: 'token-bucket',
      short: 'Token bucket',
      kind: 'technique',
      title: 'Token bucket: spend a token per request',
      body: [
        'A bucket holds up to a fixed number of **tokens**, and a refiller adds tokens at a steady rate. When the bucket is full, extra tokens overflow. Each request takes one token. No token left? The request is dropped.',
        'In SDI1’s figure, the bucket holds 4 and the refiller adds 2 every second. A request can go through as long as tokens are left, so a full bucket allows a short **burst**. After that, requests pass only as fast as tokens are refilled.',
      ],
      callouts: [
        callout('good-to-know', 'Widely used', 'SDI1 says Amazon and Stripe use token buckets to throttle API requests. It is simple and memory efficient, but its two knobs, bucket size and refill rate, can be hard to tune.', ['f11', 'f13']),
        callout('key-idea', 'How many buckets?', 'Often one per endpoint per user: a user allowed 1 post per second, 150 friend adds per day and 5 likes per second needs 3 buckets. You can also have one bucket per IP, or one global bucket.', ['f14']),
      ],
      whatChanged: ['+ Bucket: size 4, refill 2/s (SDI1 figure)'],
      metrics: [metric('tokens', 'Tokens (SDI1 figure)', 'capacity 4, +2/s', ['f12'], true)],
      facts: ['f11', 'f12', 'f13', 'f14'],
      scene: flow(
        'A refiller adds tokens to the bucket. The client’s burst of requests passes while tokens last, and the next request is dropped when the bucket is empty.',
        limiter('Token bucket', { sub: 'size 4', badge: 'tokens: 0 left' }),
        { extra: [node('ref', 'worker', 'Refiller', 5, 1, { sub: '+2 tokens/s' })], extraEdges: [edge('ref-rl', 'ref', 'rl', { style: 'async', active: true })], packets: [...allowAndReject(4), packet('ref-rl', { style: 'async', delayMs: 400 })], legend: ['request', 'async', 'error'] },
      ),
    }),
    step({
      id: 'leaky-bucket',
      short: 'Leaky bucket',
      kind: 'technique',
      title: 'Leaky bucket: a queue drained at a fixed rate',
      body: [
        'The **leaking bucket** is a FIFO queue. A request joins the queue if there is room and is dropped if the queue is full. Requests are pulled off at regular intervals, a **fixed rate**.',
        'While the queue has work, the API behind it sees a steady outflow even when arrivals are bursty. An empty queue sends nothing. SDI1 says Shopify uses leaky buckets for rate limiting.',
      ],
      callouts: [
        callout('warning', 'Old requests can block new ones', 'A burst fills the queue with old requests. If they are not processed in time, recent requests get rate limited. Queue size and outflow rate also need tuning.', ['f16']),
      ],
      whatChanged: ['− Tokens', '+ FIFO queue with a fixed outflow'],
      facts: ['f15', 'f16'],
      scene: flow(
        'Requests wait in a full FIFO queue and leave at a steady rate. A new request is dropped because the queue is full. The queue size is illustrative.',
        node('rl', 'queue', 'Leaky bucket', 5, 4, { state: 'slow', sub: 'FIFO queue', badge: 'full' }),
        { packets: [packet('c-l', { count: 3 }), packet('c-l', { style: 'error', reverse: true, delayMs: 1200 }), packet('l-a', { delayMs: 300, durationMs: 1400 }), packet('l-a', { delayMs: 1700, durationMs: 1400 })] },
      ),
    }),
    step({
      id: 'shared-counter',
      short: 'Share the counters',
      kind: 'technique',
      title: 'Many limiters, one shared store',
      body: [
        'One limiter server is not enough at scale. With several, a client’s requests can land on any of them, and a limiter that holds no data about that client cannot limit it properly. Sticky sessions are neither scalable nor flexible. Use a **central store**. SDI1 picks an in-memory store such as Redis over a database because disk access is slow, with `INCR` to count and `EXPIRE` to clear old counters; it is a common latency-conscious choice.',
        'Watch for a **race**: read the counter, check it, then write it back. Two requests read the counter as 3 and both write 4, but the right answer is 5. Locks fix it but slow everything down. The check and the update need to be one atomic step: SDI1 points to Lua scripts or Redis sorted sets; UDS replaces fetch-update-write with an atomic get-and-increment, so base the admission decision on the count the increment returns, not on an earlier separate read.',
      ],
      callouts: [
        callout('key-idea', 'Batch, and keep serving', 'UDS batches counter updates in memory and flushes them asynchronously, trading some accuracy for much less load on the store. If the store is unreachable, it keeps serving based on the last state it read.', ['f31']),
      ],
      whatChanged: ['+ 2 limiter servers (illustrative)', '+ Shared Redis counters'],
      facts: ['f28', 'f29', 'f30', 'f31'],
      scene: scene(
        'Two limiter servers read the same client counter with a separate GET, check it, and SET it back in a shared Redis store. Both read 3 at once, so both write 4 instead of 5. The server count is illustrative.',
        [
          client(), node('rl', 'gateway', 'Limiter 1', 5, 2, { state: 'active', badge: 'read 3 → write 4' }), node('rl2', 'gateway', 'Limiter 2', 5, 6, { state: 'active', badge: 'read 3 → write 4' }),
          node('redis', 'cache', 'Redis', 10, 4, { state: 'slow', sub: 'GET → SET', badge: 'should be 5' }),
        ],
        [edge('c-l', 'cl', 'rl', { active: true }), edge('c-l2', 'cl', 'rl2', { active: true }), edge('l-r', 'rl', 'redis', { active: true, bidirectional: true }), edge('l2-r', 'rl2', 'redis', { active: true, bidirectional: true })],
        [packet('c-l'), packet('c-l2'), packet('l-r', { delayMs: 900 }), packet('l2-r', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'tell-the-client',
      short: 'Say 429, and when',
      kind: 'technique',
      title: 'Reject clearly: 429 and Retry-After',
      body: [
        'In SDI1’s example, the API allows 2 requests per second. A client sends 3 in one second: two reach the API, and the limiter answers the third with **HTTP 429 Too Many Requests**.',
        'Help well-behaved clients slow down. UDS says the response should name the quota that ran out and by how much, and can include a `Retry-After` header saying how long to wait. SDI1’s limiter design sends `X-Ratelimit-Remaining`, `X-Ratelimit-Limit` and `X-Ratelimit-Retry-After` headers.',
      ],
      callouts: [
        callout('good-to-know', 'Check it first', 'APISEC makes rate limiting the very first decision on a request, before costly steps like authentication, ideally at a load balancer or reverse proxy, with per-server limits as a backstop.', ['f8']),
      ],
      whatChanged: ['+ 429 response with rate-limit headers'],
      metrics: [metric('limit', 'Limit (SDI1 example)', '2 / second', ['f4'], true)],
      facts: ['f4', 'f5', 'f6', 'f8'],
      scene: flow(
        'Two of three requests pass to the API, and the third gets a 429 response, following SDI1’s example.',
        limiter('Rate limiter', { badge: '2 / s' }),
        { c2l: { label: '429' }, packets: allowAndReject(2) },
      ),
    }),
    step({
      id: 'choosing',
      short: 'Choosing one',
      kind: 'tradeoff',
      title: 'Pick the algorithm that fits the traffic',
      body: [
        '**Token bucket**: allows bursts; good when traffic is spiky. **Leaky bucket**: steady outflow while the queue has work; good when the backend needs a stable rate. **Fixed window**: simple, but leaks at window edges. **Sliding log**: enforces the rolling limit on admitted requests, but costly in memory. **Sliding counter**: cheap and smooth, but approximate.',
        'Monitor the limiter after launch. If the rules turn out to be too strict, so many valid requests are dropped, relax them. If it falls short during bursts like flash sales, a burst-friendly algorithm such as the token bucket can help.',
      ],
      callouts: [
        callout('warning', 'Not a full DDoS shield', 'Throttled clients can keep sending after a 429, and each rejection still costs something, such as a TLS handshake and reading the API key.', ['f33']),
        callout('good-to-know', 'Hard vs soft limits', 'A hard limit never lets requests exceed the threshold. A soft limit lets them exceed it for a short period.', ['f34']),
      ],
      facts: ['f13', 'f16', 'f19', 'f22', 'f25', 'f32', 'f33', 'f34'],
      scene: flow(
        'The rate limiter in front of the API servers, now with a chosen algorithm. The choice shown is illustrative.',
        limiter('Rate limiter', { sub: 'token bucket?' }),
        { extra: [node('mon', 'note', 'Monitor: too strict? too loose?', 5, 7)], packets: allowAndReject(2) },
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Recap: five ways to count',
      body: [
        'Rate limit **on the server side**, before the expensive work.',
        '**Fixed window** is simple but can allow twice the limit at the edges. **Sliding log** enforces the rolling limit on admitted requests but is costly in memory. **Sliding counter** uses two counters and a weighted estimate.',
        '**Token bucket** allows bursts. **Leaky bucket** drains queued requests at a steady pace.',
        'Share counters in a central store, make the check and update atomic, and answer with **429**, optionally with retry information.',
      ],
      facts: ['f7', 'f8', 'f9', 'f18', 'f22', 'f23', 'f27', 'f13', 'f16', 'f29', 'f30', 'f31', 'f5'],
      scene: flow(
        'Recap: the rate limiter between client and API servers lets allowed requests through and answers the rest with 429.',
        limiter('Rate limiter', { badge: '429 above quota' }),
        { packets: allowAndReject(2) },
      ),
    }),
  ],
  wwh: {
    why: [
      'Rate limiting prevents resource starvation from intentional or accidental floods, reduces cost, and keeps servers from being overloaded by bots or misbehaving users (f2).',
      'Quotas per user, API key or IP address help stop well-behaved clients from monopolising a service by mistake; they only partly protect against attacks (f3, f5, f33).',
    ],
    when: [
      'When clients can send more than your service, or a paid downstream API, should accept (f2).',
      'Use a token bucket when short bursts are fine; use a leaky bucket when the backend needs a stable rate, drained at a fixed pace while the queue has work (f13, f15, f16).',
      'Use a sliding window counter when memory matters and an approximation is acceptable (f25).',
    ],
    whenNot: [
      'Don’t rely on client-side limits: requests can be forged (f7).',
      'Don’t treat rate limiting as full DDoS protection: throttled clients can keep sending, and rejections still cost resources (f33).',
    ],
    how: [
      'Put a limiter in middleware or an API gateway, early in request handling (f7, f8).',
      'Pick one of the five algorithms: token bucket, leaking bucket, fixed window, sliding log, sliding counter (f9).',
      'Keep counters in a shared store; an in-memory store such as Redis is a common latency-conscious choice. Make the check and update one atomic step to avoid races (f28, f29, f30, f31).',
      'Reject with 429, say which quota ran out, and optionally tell the client the limit, what remains, and when to retry (f5, f6).',
    ],
    tradeoffs: [
      'Fixed windows can allow twice the quota across a window edge (f18).',
      'Sliding logs enforce the rolling limit on admitted requests but can keep even rejected timestamps in memory, which costs memory and can make them stricter (f21, f22).',
      'Sliding counters are approximate because they assume the previous window was evenly spread (f25).',
      'Token and leaky buckets each have two parameters that can be hard to tune (f13, f16).',
    ],
    facts: ['f2', 'f3', 'f5', 'f6', 'f7', 'f8', 'f9', 'f13', 'f15', 'f16', 'f18', 'f21', 'f22', 'f25', 'f28', 'f29', 'f30', 'f31', 'f33'],
  },
  quiz: [
    {
      q: 'A fixed window limit is 5 requests per minute, resetting on the minute. A client sends 5 requests just before 2:01:00 and 5 just after. How many pass within that one-minute stretch?',
      options: ['5', '6', '10', '0'],
      answer: 2,
      explain: 'Each window sees only 5, so all 10 pass, twice the limit in the minute from 2:00:30 to 2:01:30. That is the fixed window’s edge problem.',
      facts: ['f18'],
    },
    {
      q: 'Limit 7 per minute. Last minute had 5 requests, this minute has 3, and a request arrives 30% into the minute. What does the sliding window counter estimate?',
      options: ['8', '6.5', '3', '5'],
      answer: 1,
      explain: 'Before the new request is counted, current + previous × overlap = 3 + 5 × 0.7 = 6.5. In SDI1’s example it is rounded down to 6, under 7, so the request passes.',
      facts: ['f23', 'f24'],
    },
    {
      q: 'Which algorithm lets a quiet client send a short burst, then holds it to a steady refill rate?',
      options: ['Leaky bucket', 'Token bucket', 'Fixed window counter', 'Sliding window log'],
      answer: 1,
      explain: 'A token bucket allows a burst while tokens are left, then requests pass only as fast as the refiller adds tokens. A leaky bucket instead processes queued requests at a fixed rate while the queue has work.',
      facts: ['f12', 'f13', 'f15'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A rate limiter controls the rate of traffic sent by a client or service; in HTTP it limits how many client requests can be sent over a specified period, and calls above the threshold are blocked. Examples: no more than 2 posts per second per user, or at most 10 accounts per day from one IP address.", cite: "SDI1 p.51" },
    { id: 'f2', claim: "SDI1 lists benefits of an API rate limiter: preventing resource starvation from intentional or unintentional denial-of-service, reducing cost (especially with paid per-call third-party APIs), and preventing servers being overloaded by bots or users' misbehavior.", cite: "SDI1 p.51" },
    { id: 'f3', claim: "Rate-limiting, or throttling, rejects a request when a specific quota is exceeded; quotas are typically applied to specific users, API keys or IP addresses. In UDS's example, a quota of 10 requests per second per API key with an average of 12 requests per second from one key rejects, on average, 2 requests per second from that key.", cite: "UDS p.281" },
    { id: 'f4', claim: "In SDI1's example, an API allows 2 requests per second and a client sends 3 within a second; the first two reach the API servers, while the rate limiter middleware throttles the third and returns HTTP 429, meaning the user has sent too many requests.", cite: "SDI1 p.53" },
    { id: 'f5', claim: "A rate-limited HTTP response most commonly uses status 429 (Too Many Requests), should say which quota was exhausted and by how much, and can include a Retry-After header saying how long to wait. If the client plays by the rules, it stops hammering the service for some time, shielding the service from non-malicious users monopolizing it by mistake.", cite: "UDS p.282" },
    { id: 'f6', claim: "SDI1's rate limiter returns headers telling the client the requests remaining in the window (X-Ratelimit-Remaining), the calls allowed per window (X-Ratelimit-Limit), and the seconds to wait before retrying without being throttled (X-Ratelimit-Retry-After).", cite: "SDI1 pp.64–65" },
    { id: 'f7', claim: "SDI1 calls the client an unreliable place to enforce rate limiting because client requests can easily be forged by malicious actors and the client implementation may not be under your control; a server-side limiter or a rate limiter middleware, often in an API gateway, is used instead.", cite: "SDI1 pp.53–54" },
    { id: 'f8', claim: "APISEC says rate limiting should be the very first security decision for a request, applied before authentication and other costly processing, ideally at a load balancer or reverse proxy, with per-server limits as well for defense in depth.", cite: "APISEC pp.87–88" },
    { id: 'f9', claim: "SDI1 lists five popular rate-limiting algorithms: token bucket, leaking bucket, fixed window counter, sliding window log and sliding window counter.", cite: "SDI1 p.54" },
    { id: 'f10', claim: "A naive single-process limiter keeps a list of request timestamps per API key and purges entries older than the window; it works, but the memory per key grows with the number of requests received.", cite: "UDS p.283" },
    { id: 'f11', claim: "The token bucket is widely used, simple and well understood; SDI1 says Amazon and Stripe use it to throttle API requests.", cite: "SDI1 pp.54–55" },
    { id: 'f12', claim: "A token bucket has a predefined capacity and a refiller adds tokens at a preset rate; once the bucket is full, extra tokens overflow. Each request consumes one token: if a token is available the request goes through, otherwise it is dropped. In SDI1's figure, the capacity is 4 and the refiller adds 2 tokens every second.", cite: "SDI1 p.55" },
    { id: 'f13', claim: "The token bucket takes two parameters, bucket size and refill rate; it is easy to implement, memory efficient, and allows short bursts of traffic as long as tokens are left, but the two parameters can be challenging to tune.", cite: "SDI1 pp.57–58" },
    { id: 'f14', claim: "How many buckets are needed depends on the rules: usually different buckets per API endpoint (a user allowed 1 post per second, 150 friend adds per day and 5 likes per second needs 3 buckets), a bucket per IP address for IP-based throttling, or a single global bucket for a system-wide limit such as 10,000 requests per second.", cite: "SDI1 p.57" },
    { id: 'f15', claim: "The leaking bucket is like the token bucket except that requests are processed at a fixed rate; it is usually a FIFO queue: an arriving request joins the queue if it is not full and is dropped otherwise, and requests are pulled from the queue and processed at regular intervals. SDI1 says Shopify uses leaky buckets for rate limiting.", cite: "SDI1 p.58" },
    { id: 'f16', claim: "The leaking bucket's parameters are bucket (queue) size and outflow rate; it is memory efficient and suits use cases that need a stable outflow rate, but a burst fills the queue with old requests and, if they are not processed in time, recent requests are rate limited.", cite: "SDI1 p.58" },
    { id: 'f17', claim: "The fixed window counter divides the timeline into fixed-size windows, each with a counter; each request increments it, and once the counter reaches the threshold new requests are dropped until the next window starts.", cite: "SDI1 p.58" },
    { id: 'f18', claim: "In SDI1's example, a limit of 5 requests per minute resets on the round minute; five requests between 2:00:00 and 2:01:00 and five more between 2:01:00 and 2:02:00, with SDI1's figure placing them in the second half of the first minute and the first half of the next, mean that 10 requests pass in the one-minute window from 2:00:30 to 2:01:30, twice the allowed quota.", cite: "SDI1 p.59" },
    { id: 'f19', claim: "The fixed window counter is memory efficient, easy to understand, and resetting the quota at the end of a window fits certain use cases, but traffic spikes at window edges can let more requests than the quota through.", cite: "SDI1 pp.59–60" },
    { id: 'f20', claim: "The sliding window log keeps request timestamps, usually in a cache such as Redis sorted sets; on each request it removes timestamps older than the start of the current window, adds the new timestamp, and accepts the request if the log size is at or below the allowed count.", cite: "SDI1 p.60" },
    { id: 'f21', claim: "In SDI1's example with a limit of 2 requests per minute, requests at 1:00:01 and 1:00:30 are allowed, a request at 1:00:50 is rejected because the log size becomes 3 (its timestamp stays in the log), and a request at 1:01:40 is accepted after the two timestamps before 1:00:40 are removed.", cite: "SDI1 pp.60–61" },
    { id: 'f22', claim: "The sliding window log is very accurate, since requests never exceed the limit in any rolling window, but it consumes a lot of memory because even rejected requests' timestamps might stay in memory.", cite: "SDI1 p.61" },
    { id: 'f23', claim: "The sliding window counter combines the fixed window counter and the sliding window log; it estimates requests in the rolling window as requests in the current window plus requests in the previous window times the rolling window's overlap with the previous window.", cite: "SDI1 p.61" },
    { id: 'f24', claim: "In SDI1's example, the limit is 7 requests per minute, with 5 requests in the previous minute and 3 in the current one; for a new request arriving 30% into the current minute, the requests already in the rolling window are estimated as 3 + 5 × 0.7 = 6.5 (before the new request is counted), rounded down to 6 in the example, so the request goes through, but the limit will be reached after one more request.", cite: "SDI1 pp.61–62" },
    { id: 'f25', claim: "The sliding window counter smooths out spikes because it uses the previous window's average rate and is memory efficient, but it is an approximation that assumes requests in the previous window were evenly distributed; SDI1 cites Cloudflare experiments where only 0.003% of 400 million requests were wrongly allowed or rate limited.", cite: "SDI1 p.62" },
    { id: 'f26', claim: "UDS builds the same idea from time buckets: each bucket counts the requests seen in a fixed interval, such as one minute, and a sliding window's count is a weighted sum of the bucket counters, weighting each bucket by its overlap with the window; smaller buckets (for example 30 seconds) reduce the approximation error.", cite: "UDS pp.283–285" },
    { id: 'f27', claim: "With a one-minute window and one-minute buckets, the sliding window overlaps at most 2 buckets, so the approach needs only two counters per API key, much less memory than storing a list of requests per key.", cite: "UDS p.285" },
    { id: 'f28', claim: "Storing counters in a database is not a good idea because disk access is slow; an in-memory cache such as Redis is used because it is fast and supports time-based expiration, with INCR to increase a counter and EXPIRE to delete it after a timeout.", cite: "SDI1 p.62" },
    { id: 'f29', claim: "In a distributed limiter, two requests can read the same counter (say 3) concurrently and each write back 4 when the correct value is 5; locks would solve this but significantly slow the system, so Lua scripts and Redis sorted sets are commonly used instead.", cite: "SDI1 p.66" },
    { id: 'f30', claim: "When several limiter instances run, they need shared state; sticky sessions are neither scalable nor flexible, so SDI1 recommends a centralized data store like Redis.", cite: "SDI1 pp.66–67" },
    { id: 'f31', claim: "UDS suggests replacing a fetch-update-write transaction with an atomic get-and-increment (or compare-and-swap), batching bucket updates in memory and flushing them asynchronously to reduce load on the store at some cost in accuracy, and continuing to serve requests from the last state read if the store is unreachable.", cite: "UDS pp.286–287" },
    { id: 'f32', claim: "SDI1 suggests monitoring the limiter: if rules are too strict, many valid requests are dropped and rules should be relaxed, and if the limiter becomes ineffective during sudden bursts such as flash sales, switching to an algorithm that supports bursts, such as the token bucket, can help.", cite: "SDI1 p.68" },
    { id: 'f33', claim: "Rate-limiting only partly protects against DDoS: throttled clients can keep sending requests after receiving 429s, and rejected requests still cost something, such as opening a TLS connection and reading part of the request to find the API key.", cite: "UDS p.282" },
    { id: 'f34', claim: "SDI1 distinguishes hard rate limiting, where requests cannot exceed the threshold, from soft rate limiting, where requests can exceed it for a short period.", cite: "SDI1 p.69" },
    { id: 'f35', claim: "Lyft's open-source rate limiter expresses rules in configuration, for example allowing at most 5 marketing messages per day, or no more than 5 logins per minute; SDI1 says rules are generally written in configuration files and saved on disk.", cite: "SDI1 p.64" },
  ],
}

export default lesson
