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

// Node positions shared by most steps. The bot, user names and server labels are illustrative.
const user = (extra: Partial<DNode> = {}) => node('user', 'client', 'User', 1, 2, { state: 'active', ...extra })
const bot = (extra: Partial<DNode> = {}) => node('bot', 'client', 'Bot script', 1, 6, { ...extra })
const limiter = (extra: Partial<DNode> = {}) => node('lim', 'gateway', 'Rate limiter', 5, 4, { sub: 'middleware', state: 'active', ...extra })
const api = (extra: Partial<DNode> = {}) => node('api', 'server', 'API servers', 10, 4, extra)
const redis = (extra: Partial<DNode> = {}) => node('redis', 'cache', 'Redis', 5, 7, { sub: 'counters', ...extra })

const lesson: Lesson = {
  num: 94,
  slug: 'rate-limiter',
  title: 'Rate limiter',
  summary: 'Design a server-side API rate limiter end to end: where it sits, where the counters live, how rules and 429 responses work, and what breaks when many servers share one limit.',
  level: 'Beginner',
  minutes: 14,
  prereqs: ['rate-limiting-algorithms', 'caching-patterns'],
  learn: [
    'Why the limit belongs on the server side',
    'Put a middleware or gateway in front of the API',
    'Keep counters in an in-memory store like Redis',
    'Fix the read-then-write race on the counter',
    'Share one limit across many limiter servers',
  ],
  steps: [
    step({
      id: 'flooded-api',
      short: 'One client floods',
      kind: 'problem',
      title: 'One client can drown your API',
      body: [
        'Your API serves real users. Then a bot starts calling it as fast as it can. Every extra call costs servers, and if your API calls a paid service per request, it costs money too.',
        'A **rate limiter** caps how many requests a client may send in a period. Calls above the cap are blocked. The limit is a rule like “a user can write no more than 2 posts per second”.',
      ],
      callouts: [
        callout('key-idea', 'Three reasons to limit', 'Stop resource starvation from denial-of-service floods, whether deliberate or accidental. Cut cost. Keep bots and misbehaving users from overloading the servers.', ['f3']),
      ],
      metrics: [metric('limit', 'Example rule', '2 posts / s', ['f2'])],
      facts: ['f1', 'f2', 'f3', 'f4'],
      scene: scene(
        'A bot floods the API servers while a real user sends a few requests. The bot is illustrative.',
        [user(), bot({ state: 'failed', badge: 'calls nonstop' }), api({ state: 'slow', badge: 'overloaded' })],
        [
          edge('u-api', 'user', 'api', { active: true }),
          edge('b-api', 'bot', 'api', { active: true, style: 'error' }),
        ],
        [packet('u-api'), packet('b-api', { style: 'error', count: 4, durationMs: 700 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'client-side',
      short: 'Limit in the app',
      kind: 'naive',
      title: 'First try: make the app slow itself down',
      body: [
        'The quickest fix looks like this: ship a check inside your mobile app. In this illustrative version, the app counts its own requests before each call and waits if it has sent too many.',
        'No new servers and no additional server-side storage: the count lives in the app. Your own app now behaves politely.',
      ],
      whatChanged: ['+ Counter inside the client app'],
      facts: ['f6'],
      scene: scene(
        'The user’s app checks its own request count before calling the API. The in-app check is an illustrative implementation.',
        [
          node('user', 'mobile', 'Your app', 1, 2, { state: 'active', badge: 'counts its own calls' }),
          api({ state: 'active' }),
        ],
        [edge('u-api', 'user', 'api', { active: true, label: 'polite calls' })],
        [packet('u-api'), packet('u-api', { style: 'response', reverse: true, delayMs: 900 })],
      ),
    }),
    step({
      id: 'forged-calls',
      short: 'Clients can be forged',
      kind: 'break',
      title: 'The attacker never runs your app',
      body: [
        'A malicious client simply skips your app and sends raw HTTP requests. Client requests are easy to forge, and you often do not control the client code at all.',
        'So the client is generally an unreliable place to enforce a limit. The check has to live on a machine you control.',
      ],
      callouts: [
        callout('anti-pattern', 'Trusting the caller', 'A limit that the caller enforces on itself is a request, not a rule.', ['f6']),
      ],
      facts: ['f6'],
      scene: scene(
        'The polite app sends a few calls, but a forged script goes straight to the API and overloads it.',
        [
          node('user', 'mobile', 'Your app', 1, 2, { state: 'active', badge: 'counts its own calls' }),
          bot({ state: 'failed', badge: 'raw HTTP, no check' }),
          api({ state: 'failed', badge: 'overloaded' }),
        ],
        [
          edge('u-api', 'user', 'api', { active: true }),
          edge('b-api', 'bot', 'api', { active: true, style: 'error', label: 'forged requests' }),
        ],
        [packet('u-api'), packet('b-api', { style: 'error', count: 4, durationMs: 700 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'middleware',
      short: 'Middleware + 429',
      kind: 'technique',
      title: 'Put a rate limiter in front of the API',
      body: [
        'Every request now passes through a **rate limiter middleware** before it reaches the API servers. In the book’s example the API allows 2 requests per second. A client sends 3 in one second: the first two go through, the third gets **HTTP 429 Too Many Requests**.',
        'Which counting rule decides “too many”? That is the algorithm choice: token bucket, leaking bucket, fixed window, sliding log or sliding counter. Lesson 84 compares them. Here we design the system around whichever one you pick.',
      ],
      callouts: [
        callout('good-to-know', 'Gateway or your own code?', 'In microservices this usually lives in an API gateway, which also handles SSL termination and authentication. There is no absolute answer: your own code gives full control of the algorithm, and a commercial gateway saves engineering time.', ['f8', 'f9']),
      ],
      whatChanged: ['+ Rate limiter middleware', 'Throttled calls get 429'],
      metrics: [
        metric('allowed', 'Allowed', '2 req / s', ['f7']),
        metric('sent', 'Sent', '3 in 1 s', ['f7']),
        metric('blocked', 'Throttled', '1 → 429', ['f7'], true),
      ],
      facts: ['f7', 'f8', 'f9', 'f10'],
      scene: scene(
        'Three requests reach the limiter in one second. Two go on to the API servers, and the third is answered with 429.',
        [bot({ state: 'active', label: 'Client' }), limiter(), api({ state: 'active' })],
        [
          edge('b-lim', 'bot', 'lim', { active: true, label: '3 requests in 1 s' }),
          edge('lim-api', 'lim', 'api', { active: true, label: '2 allowed' }),
          edge('lim-b', 'lim', 'bot', { style: 'error', active: true, label: '429' }),
        ],
        [
          packet('b-lim', { count: 3, durationMs: 700 }),
          packet('lim-api', { count: 2, delayMs: 800 }),
          packet('lim-b', { style: 'error', delayMs: 1600 }),
        ],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'counter-store',
      short: 'Counters in Redis',
      kind: 'technique',
      title: 'Keep the counters in memory, not on disk',
      body: [
        'The basic idea is a **counter** per user, IP address or other key. If the counter is over the limit, the request is refused. Take the simplest case, a fixed-window counter for one rule and one client. Real rules often need more: one user may need a separate bucket per API endpoint.',
        'Where do counters live? The book advises against a database, because disk access is slow. An in-memory cache such as **Redis** is fast and supports time-based expiry: `INCR` adds 1 to a counter, and `EXPIRE` sets a timeout (TTL) on the key, after which Redis deletes the counter and the next window starts fresh. This is the cache idea from lesson 19 used as a scratch pad.',
      ],
      whatChanged: ['+ Redis holds a fixed-window counter per rule and client', 'Limiter checks, then increments'],
      facts: ['f10', 'f11', 'f12', 'f13', 'f27'],
      scene: scene(
        'The limiter reads the client’s fixed-window counter for this rule from Redis, forwards the request because it is under the limit, and increments the counter. EXPIRE sets the key’s TTL.',
        [
          user({ label: 'Client', y: 4 }),
          limiter(),
          api({ state: 'active' }),
          redis({ state: 'active', badge: 'INCR / EXPIRE' }),
          node('db', 'database', 'Database', 10, 7, { state: 'dimmed', tag: 'slow disk access' }),
        ],
        [
          edge('u-lim', 'user', 'lim', { active: true }),
          edge('lim-r', 'lim', 'redis', { active: true, bidirectional: true, label: 'read, then +1' }),
          edge('lim-api', 'lim', 'api', { active: true, label: 'under limit' }),
        ],
        [packet('u-lim'), packet('lim-r', { delayMs: 800 }), packet('lim-api', { delayMs: 1600 })],
      ),
    }),
    step({
      id: 'rules-headers',
      short: 'Rules and headers',
      kind: 'technique',
      title: 'Rules in config, answers in headers',
      body: [
        'Limits are **rules**, generally written in configuration files and saved on disk, for example Lyft’s “at most 5 logins per minute”. Workers frequently copy the rules into a cache so the limiter can read them fast.',
        'The limiter tells clients where they stand with headers: `X-Ratelimit-Remaining`, `X-Ratelimit-Limit` and, once throttled, `X-Ratelimit-Retry-After`. A throttled request gets 429 and is dropped or, depending on the use case, put on a queue to be processed later.',
      ],
      callouts: [
        callout('good-to-know', 'Queue instead of drop', 'If orders are throttled during an overload, you may keep them and process them later rather than lose them. A queued request has been accepted for later processing, so tell the client: if it only sees a 429 and retries, the same order can be submitted twice.', ['f15', 'f17']),
      ],
      whatChanged: ['+ Rules on disk, copied to a cache by workers', '+ Rate-limit headers', '+ Optional queue for throttled requests'],
      metrics: [metric('rule', 'Example rule', '5 logins / min', ['f14'])],
      facts: ['f14', 'f15', 'f16', 'f17', 'f28'],
      scene: scene(
        'Workers copy rules from disk into a cache. The limiter reads rules and counters, forwards allowed requests, and answers a throttled one with 429 and X-Ratelimit-Retry-After; where the use case allows, the throttled request is kept on a queue.',
        [
          node('user', 'client', 'Client', 1, 4, { state: 'active' }),
          node('lim', 'gateway', 'Rate limiter', 4, 4, { sub: 'middleware', state: 'active' }),
          node('api', 'server', 'API servers', 8, 1, { state: 'active' }),
          node('rc', 'cache', 'Cached rules', 8, 4),
          node('wk', 'worker', 'Workers', 11, 4),
          node('rules', 'storage', 'Rules on disk', 11, 7),
          node('redis', 'cache', 'Redis', 4, 7, { sub: 'counters' }),
          node('q', 'queue', 'Throttled queue', 8, 7, { sub: 'optional' }),
        ],
        [
          edge('u-lim', 'user', 'lim', { active: true }),
          edge('lim-api', 'lim', 'api', { active: true, label: 'allowed' }),
          edge('lim-rc', 'lim', 'rc', { style: 'response', active: true, label: 'load rules' }),
          edge('wk-rc', 'wk', 'rc', { style: 'async', active: true }),
          edge('wk-rules', 'wk', 'rules', { style: 'async', label: 'pull', active: true }),
          edge('lim-r', 'lim', 'redis', { bidirectional: true, active: true }),
          edge('lim-q', 'lim', 'q', { style: 'async', label: 'throttled', active: true }),
          edge('lim-u', 'lim', 'user', { style: 'error', label: '429 + X-Ratelimit-Retry-After' }),
        ],
        [
          packet('wk-rules', { style: 'async' }),
          packet('wk-rc', { style: 'async', delayMs: 900 }),
          packet('u-lim', { delayMs: 300 }),
          packet('lim-api', { delayMs: 1200 }),
          packet('lim-q', { style: 'async', delayMs: 1500 }),
        ],
        ['request', 'response', 'async', 'error'],
      ),
    }),
    step({
      id: 'race',
      short: 'Counter race',
      kind: 'break',
      title: 'Two requests read the same counter',
      body: [
        'The check is three moves: read the counter, see whether +1 passes the limit, write the new value. Under heavy concurrency two requests can interleave.',
        'Say the counter is 3 and the limit is 4 (an illustrative limit). Both requests read 3 before either writes, and both see that 3 + 1 is within the limit, so both are admitted. Both write 4. The true count is 5, so one admitted request went uncounted and the limit was exceeded.',
      ],
      metrics: [
        metric('stored', 'Counter stored', '4', ['f18']),
        metric('true', 'Correct value', '5', ['f18'], true),
      ],
      facts: ['f18'],
      scene: scene(
        'Two concurrent requests each read 3, both pass the illustrative limit of 4, and both write back 4, so Redis ends at 4 instead of 5.',
        [
          node('ta', 'service', 'Request A', 2, 2, { state: 'active', badge: 'read 3' }),
          node('tb', 'service', 'Request B', 2, 6, { state: 'active', badge: 'read 3' }),
          node('redis', 'cache', 'Redis', 9, 4, { state: 'failed', badge: 'counter = 4 (should be 5)' }),
        ],
        [
          edge('a-r', 'ta', 'redis', { active: true, bidirectional: true, label: 'read 3, write 4' }),
          edge('b-r', 'tb', 'redis', { active: true, bidirectional: true, label: 'read 3, write 4', style: 'error' }),
        ],
        [packet('a-r'), packet('b-r', { delayMs: 150 }), packet('b-r', { style: 'error', delayMs: 1100 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'atomic',
      short: 'Make it atomic',
      kind: 'technique',
      title: 'Do the check and the update as one step',
      body: [
        'A lock would fix the race, but the book warns that locks significantly slow the system down; the cost grows when many requests contend for the same counter. That hurts a component that must not add latency.',
        'The fix is to make read, check and update **one atomic operation**. The book names two commonly used strategies, **Lua scripts** and Redis **sorted sets**, and leaves the details to its references. The diagram illustrates a Lua script that reads, checks and increments the counter inside Redis, so no other request can slip in between. A sorted set alone is not enough: a sorted-set log still needs its prune, count and add done as one atomic operation.',
      ],
      callouts: [
        callout('key-idea', 'Low latency is a requirement', 'The limiter sits on every request, so the design targets low latency and little memory from the start.', ['f5']),
      ],
      whatChanged: ['Read, check and update run as one atomic operation in Redis (a Lua script here)'],
      metrics: [metric('stored', 'Counter stored', '5', ['f18'], true)],
      facts: ['f5', 'f18', 'f19'],
      scene: scene(
        'Both requests call one Lua script in Redis that increments and checks atomically. The counter ends at the correct value of 5; with the illustrative limit of 4, request A (4) is admitted and request B (5) is refused.',
        [
          node('ta', 'service', 'Request A', 2, 2, { state: 'active', badge: 'gets 4' }),
          node('tb', 'service', 'Request B', 2, 6, { state: 'failed', badge: 'gets 5: over limit' }),
          node('redis', 'cache', 'Redis', 9, 4, { state: 'active', badge: 'counter = 5', sub: 'Lua: check + INCR' }),
        ],
        [
          edge('a-r', 'ta', 'redis', { active: true, bidirectional: true, label: 'check and increment' }),
          edge('b-r', 'tb', 'redis', { active: true, bidirectional: true, label: 'check and increment' }),
        ],
        [packet('a-r'), packet('b-r', { delayMs: 450 }), packet('a-r', { style: 'response', reverse: true, delayMs: 900 }), packet('b-r', { style: 'response', reverse: true, delayMs: 1350 })],
      ),
    }),
    step({
      id: 'local-counters',
      short: 'Many limiters',
      kind: 'break',
      title: 'Add a second limiter and the counts split',
      body: [
        'With millions of users, one limiter server might not be enough, so you run several. The web tier is stateless, so a client’s requests can land on a different limiter each time.',
        'If each limiter keeps its own counters, limiter 1 knows nothing about the calls client 2 made through limiter 2. Each one sees only part of the traffic, and the limit stops working properly.',
      ],
      whatChanged: ['+ Rate limiter 2', 'Each limiter counts on its own'],
      metrics: [
        metric('l1', 'Limiter 1 sees', '1 call'),
        metric('l2', 'Limiter 2 sees', '1 call'),
        metric('real', 'Client really sent', '2 calls', [], true),
      ],
      facts: ['f20'],
      scene: scene(
        'Client 2’s calls alternate between two limiters, and each limiter counts only the calls it saw. The call counts are illustrative.',
        [
          node('c1', 'client', 'Client 1', 1, 2, { state: 'active' }),
          node('c2', 'client', 'Client 2', 1, 6, { state: 'active' }),
          node('l1', 'gateway', 'Rate limiter 1', 6, 2, { state: 'slow', badge: 'client 2: 1' }),
          node('l2', 'gateway', 'Rate limiter 2', 6, 6, { state: 'slow', badge: 'client 2: 1' }),
          api({ x: 11, state: 'active' }),
        ],
        [
          edge('c1-l1', 'c1', 'l1', { active: true }),
          edge('c2-l1', 'c2', 'l1', { active: true }),
          edge('c2-l2', 'c2', 'l2', { active: true }),
          edge('l1-api', 'l1', 'api', { active: true }),
          edge('l2-api', 'l2', 'api', { active: true }),
        ],
        [packet('c2-l1'), packet('c2-l2', { delayMs: 500 }), packet('l1-api', { delayMs: 900 }), packet('l2-api', { delayMs: 1400 })],
        ['request'],
      ),
    }),
    step({
      id: 'shared-store',
      short: 'One shared store',
      kind: 'technique',
      title: 'Every limiter reads one shared counter store',
      body: [
        'Move the counters out of the limiters into a **centralized store** such as Redis. Any limiter can serve any request, because they all read and update the same counter for client 2.',
        'It is the same Redis idea from earlier, now shared by every limiter instead of living inside one. Continuing the illustrative example, the shared counter now holds both of client 2’s calls.',
      ],
      callouts: [
        callout('anti-pattern', 'Sticky sessions', 'Pinning each client to one limiter would avoid sharing, but the book calls it neither scalable nor flexible.', ['f21']),
      ],
      whatChanged: ['Counters move to one shared Redis'],
      facts: ['f21'],
      scene: scene(
        'Both limiters read and update client 2’s counter in one shared Redis, so it holds the full count. The count of 2 continues the earlier illustrative example.',
        [
          node('c1', 'client', 'Client 1', 1, 2, { state: 'active' }),
          node('c2', 'client', 'Client 2', 1, 6, { state: 'active' }),
          node('l1', 'gateway', 'Rate limiter 1', 5, 2, { state: 'active' }),
          node('l2', 'gateway', 'Rate limiter 2', 5, 6, { state: 'active' }),
          node('redis', 'cache', 'Redis', 10, 4, { state: 'active', sub: 'shared counters', badge: 'client 2: 2' }),
        ],
        [
          edge('c1-l1', 'c1', 'l1', { active: true }),
          edge('c2-l1', 'c2', 'l1', { active: true }),
          edge('c2-l2', 'c2', 'l2', { active: true }),
          edge('l1-r', 'l1', 'redis', { active: true, bidirectional: true }),
          edge('l2-r', 'l2', 'redis', { active: true, bidirectional: true }),
        ],
        [packet('c2-l1'), packet('l1-r', { delayMs: 900 }), packet('c2-l2', { delayMs: 500 }), packet('l2-r', { delayMs: 1400 })],
        ['request'],
      ),
    }),
    step({
      id: 'regions-monitoring',
      short: 'Regions and tuning',
      kind: 'tradeoff',
      title: 'Near the user, roughly in sync, and watched',
      body: [
        'Users far from your data center pay extra latency on every request, so a multi-data-center setup matters. Traffic is routed to the nearest edge server, and data between locations can sync with an **eventual consistency** model (lesson 97 explains it).',
        'There is a catch. If each site admits requests against its own counters and syncs them only eventually, a client hitting two sites at once can go over a **hard** global limit before the counts catch up. The book does not say how to place stores per site; the diagram shows one illustrative layout.',
        'After launch, measure. If the rules are too strict and many valid requests are dropped, relax them. If a flash sale makes the limiter ineffective, you may switch to an algorithm that supports bursts; token bucket is a good fit.',
      ],
      callouts: [
        callout('good-to-know', 'Hard or soft', 'A hard limit never lets requests exceed the threshold. A soft limit lets them exceed it for a short period.', ['f24']),
        callout('good-to-know', 'Other layers', 'This design limits at the HTTP layer (layer 7). You can also limit by IP address at layer 3, for example with iptables.', ['f25']),
      ],
      whatChanged: ['+ A limiter and counter store per data center (illustrative layout)', 'Counters sync eventually, so a hard global limit can overshoot'],
      facts: ['f22', 'f23', 'f24', 'f25'],
      scene: scene(
        'Each user reaches the nearest data center’s limiter, and the two counter stores sync with each other eventually. The two regions and one counter store per region are illustrative choices.',
        [
          node('ua', 'client', 'User in region A', 1, 2, { state: 'active' }),
          node('ub', 'client', 'User in region B', 1, 6, { state: 'active' }),
          node('la', 'gateway', 'Limiter A', 5, 2, { state: 'active', tag: 'nearby' }),
          node('lb', 'gateway', 'Limiter B', 5, 6, { state: 'active', tag: 'nearby' }),
          node('ra', 'cache', 'Counters A', 10, 2),
          node('rb', 'cache', 'Counters B', 10, 6),
        ],
        [
          edge('ua-la', 'ua', 'la', { active: true }),
          edge('ub-lb', 'ub', 'lb', { active: true }),
          edge('la-ra', 'la', 'ra', { active: true, bidirectional: true }),
          edge('lb-rb', 'lb', 'rb', { active: true, bidirectional: true }),
          edge('ra-rb', 'ra', 'rb', { style: 'replication', bidirectional: true, active: true, label: 'eventual sync' }),
        ],
        [packet('ua-la'), packet('ub-lb', { delayMs: 300 }), packet('ra-rb', { style: 'replication', delayMs: 1000 })],
        ['request', 'replication'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'The whole rate limiter',
      body: [
        'Enforce the limit on the server, in a middleware or gateway. Keep counters in a fast in-memory store and update them atomically. Share that store across limiters so any limiter can serve any request.',
        'Load rules from config, reply with 429 and `X-Ratelimit-Retry-After` plus the other rate-limit headers, and drop throttled calls or, where the use case allows, queue them for later; tell the client a queued call was accepted so it does not resubmit it. Then monitor whether the rules and the algorithm are doing their job.',
      ],
      callouts: [
        callout('good-to-know', 'Be a good client', 'When you call someone else’s API: cache responses, stay within the limit, handle errors gracefully, and add enough back-off to your retries (lesson 83).', ['f26']),
      ],
      facts: ['f6', 'f7', 'f8', 'f9', 'f12', 'f15', 'f16', 'f17', 'f19', 'f21', 'f23', 'f28'],
      scene: scene(
        'The full design: client, rate limiter middleware, API servers, shared Redis counters, cached rules and an optional queue for throttled requests.',
        [
          node('user', 'client', 'Client', 1, 4, { state: 'active' }),
          node('lim', 'gateway', 'Rate limiter', 4, 4, { sub: 'middleware', state: 'active' }),
          node('api', 'server', 'API servers', 8, 1, { state: 'active' }),
          node('rc', 'cache', 'Cached rules', 8, 4),
          node('wk', 'worker', 'Workers', 11, 4),
          node('redis', 'cache', 'Redis', 4, 7, { sub: 'shared counters', state: 'active' }),
          node('q', 'queue', 'Throttled queue', 8, 7, { sub: 'optional' }),
        ],
        [
          edge('u-lim', 'user', 'lim', { active: true }),
          edge('lim-api', 'lim', 'api', { active: true, label: 'allowed' }),
          edge('lim-rc', 'lim', 'rc', { style: 'response' }),
          edge('wk-rc', 'wk', 'rc', { style: 'async' }),
          edge('lim-r', 'lim', 'redis', { bidirectional: true, active: true, label: 'atomic check' }),
          edge('lim-q', 'lim', 'q', { style: 'async' }),
          edge('lim-u', 'lim', 'user', { style: 'error', label: '429 + X-Ratelimit-Retry-After' }),
        ],
        [packet('u-lim'), packet('lim-r', { delayMs: 800 }), packet('lim-api', { delayMs: 1600 })],
        ['request', 'response', 'async', 'error'],
      ),
    }),
  ],
  wwh: {
    why: [
      'A rate limiter blocks calls over a threshold, which prevents resource starvation from floods, cuts server and third-party API costs, and keeps bots from overloading servers.',
      'Clients can be forged, so the limit is enforced on servers you control.',
    ],
    when: [
      'When bots or misbehaving users could overload your servers with excess requests.',
      'In front of expensive per-call third-party APIs, to control cost.',
      'When you already run an API gateway, it can be a natural place to add rate limiting.',
    ],
    whenNot: [
      'As a client-side check alone: malicious callers skip it.',
      'Do not build your own if you lack the engineering resources; a commercial API gateway may be a better option.',
    ],
    how: [
      'Route requests through a rate limiter middleware or API gateway that answers 429 when a limit is hit.',
      'Keep counters in an in-memory store such as Redis, for example a fixed-window counter per rule and client, and set the key’s TTL with EXPIRE so the window resets.',
      'Make read, check and update one atomic operation, for example a Lua script in Redis, instead of a lock; a sorted-set log also needs its prune, count and add done atomically.',
      'Share the counter store across all limiter servers rather than pinning clients with sticky sessions.',
      'Load rules from config through a cache, and return X-Ratelimit headers so clients can back off.',
    ],
    tradeoffs: [
      'A database is a poor fit for counters because disk access is slow; an in-memory store is fast and supports time-based expiry.',
      'Locks fix the counter race but significantly slow the system, more so under heavy contention; Lua scripts and Redis sorted sets are the commonly used alternatives.',
      'A multi-data-center setup cuts latency for distant users, but data between sites syncs eventually; sites that admit requests against their own lagging counters can overshoot a hard global limit.',
      'Rules that are too strict drop many valid requests, so monitor them and relax them when needed.',
    ],
    facts: ['f3', 'f6', 'f7', 'f8', 'f9', 'f11', 'f12', 'f14', 'f16', 'f17', 'f19', 'f21', 'f22', 'f23', 'f24'],
  },
  quiz: [
    {
      q: 'Why is the mobile app a poor place to enforce the rate limit?',
      options: [
        'Phones do not have accurate clocks',
        'Malicious callers can forge requests and skip the app’s check entirely',
        'HTTP 429 cannot be returned to a phone',
        'Counting on the client uses too much battery',
      ],
      answer: 1,
      explain: 'Client requests are easy to forge, and you may not control the client code, so the limit must live on the server side.',
      facts: ['f6'],
    },
    {
      q: 'The counter in Redis is 3. Two requests read it at the same moment and each writes back 4. What does the book suggest instead of a lock?',
      options: [
        'Store counters in a relational database',
        'Make the read, check and increment one atomic operation, for example with a Lua script in Redis',
        'Pin every client to one limiter with sticky sessions',
        'Raise the limit by one to absorb the error',
      ],
      answer: 1,
      explain: 'Locks would significantly slow the system. The book names Lua scripts and Redis sorted sets as the common strategies; either way the read, check and update must run as one atomic operation, which a Lua script does inside Redis.',
      facts: ['f18', 'f19'],
    },
    {
      q: 'You run three rate limiter servers behind a stateless web tier. What is the better way to keep one client’s limit correct?',
      options: [
        'Sticky sessions so a client always hits the same limiter',
        'Let each limiter keep its own counters',
        'Keep the counters in a centralized store such as Redis',
        'Move the limit back into the client app',
      ],
      answer: 2,
      explain: 'Without shared data, each limiter sees only part of a client’s calls. Sticky sessions are neither scalable nor flexible; a centralized store is the better approach.',
      facts: ['f20', 'f21'],
    },
  ],
  sources: [
    { id: 'f1', claim: "In HTTP, a rate limiter caps how many client requests may be sent over a given period; once the count passes the threshold, the excess calls are blocked.", cite: "SDI1 p.51" },
    { id: 'f2', claim: "The book's example rules include a user writing no more than 2 posts per second and at most 10 accounts per day from the same IP address.", cite: "SDI1 p.51" },
    { id: 'f3', claim: "The benefits listed are preventing resource starvation from denial-of-service attacks (intentional or not), reducing cost (fewer servers, and fewer calls to paid per-call third-party APIs), and keeping servers from being overloaded by bots or misbehaving users.", cite: "SDI1 p.51" },
    { id: 'f4', claim: "The chapter designs a server-side API rate limiter that supports flexible throttle rules (by IP, user ID or other properties), handles a large number of requests, works in a distributed environment, and informs throttled users.", cite: "SDI1 p.52" },
    { id: 'f5', claim: "The requirements are: limit excessive requests accurately, low latency, as little memory as possible, limits shared across multiple servers or processes, clear exceptions for throttled users, and high fault tolerance so that a problem such as a cache server going offline does not affect the entire system.", cite: "SDI1 p.52" },
    { id: 'f6', claim: "The client is generally an unreliable place to enforce rate limits, because malicious actors can easily forge client requests and the client implementation may not be under your control.", cite: "SDI1 p.53" },
    { id: 'f7', claim: "Besides building it into the API servers, the rate limiter can be a middleware in front of them; in the book's example the API allows 2 requests per second, a client sends 3 in one second, the first two reach the API servers and the third is throttled with HTTP 429 (too many requests).", cite: "SDI1 p.53" },
    { id: 'f8', claim: "In cloud microservices, rate limiting is usually implemented in an API gateway, a middleware that can also handle SSL termination, authentication and IP whitelisting.", cite: "SDI1 p.54" },
    { id: 'f9', claim: "There is no absolute answer to server-side versus gateway: it depends on your technology stack, engineering resources and goals; your own server-side code gives full control of the algorithm, a third-party gateway may limit that choice, and a commercial gateway is a better option if you lack the engineering resources to build your own.", cite: "SDI1 p.54" },
    { id: 'f10', claim: "The popular algorithms listed are token bucket, leaking bucket, fixed window counter, sliding window log and sliding window counter.", cite: "SDI1 p.54" },
    { id: 'f11', claim: "The basic idea is a counter per user, IP address or similar key; if the counter is larger than the limit, the request is disallowed.", cite: "SDI1 p.62" },
    { id: 'f12', claim: "Storing counters in a database is not a good idea because disk access is slow; an in-memory cache is chosen because it is fast and supports time-based expiration, and Redis is a popular option with INCR (increase a counter by 1) and EXPIRE (set a timeout after which the counter is deleted).", cite: "SDI1 p.62" },
    { id: 'f13', claim: "In the high-level design, the middleware fetches the counter from Redis and rejects the request if the limit is reached; otherwise the request goes to the API servers and the counter is incremented and saved back to Redis.", cite: "SDI1 pp.62–63" },
    { id: 'f14', claim: "Lyft's open-source rate limiter expresses rules in configuration, for example at most 5 marketing messages per day, or no more than 5 logins per minute; rules are generally written in configuration files and saved on disk.", cite: "SDI1 p.64" },
    { id: 'f15', claim: "A rate-limited request gets HTTP 429; depending on the use case, rate-limited requests may be enqueued to be processed later, for example orders throttled during an overload.", cite: "SDI1 p.64" },
    { id: 'f16', claim: "The rate limiter can return headers X-Ratelimit-Remaining (requests left in the window), X-Ratelimit-Limit (calls allowed per window) and X-Ratelimit-Retry-After (seconds to wait before calling again without being throttled).", cite: "SDI1 p.64" },
    { id: 'f17', claim: "In the detailed design, workers frequently pull rules from disk into a cache; the middleware loads rules from that cache and fetches counters and the last request timestamp from Redis, then either forwards the request to the API servers or returns 429 and drops the request or sends it to a queue.", cite: "SDI1 p.65" },
    { id: 'f18', claim: "A race condition can happen under high concurrency: if the counter is 3 and two requests both read it before either writes back, both write 4, while the correct value is 5.", cite: "SDI1 p.66" },
    { id: 'f19', claim: "Locks are the most obvious fix for the race but will significantly slow the system down; two commonly used strategies are Lua scripts and Redis sorted sets.", cite: "SDI1 p.66" },
    { id: 'f20', claim: "One rate limiter server might not be enough for millions of users; with several, a stateless web tier lets a client's requests reach a different limiter each time, so without synchronization one limiter has no data about a client that another limiter has seen.", cite: "SDI1 pp.66–67" },
    { id: 'f21', claim: "Sticky sessions that pin a client to one rate limiter are not advisable because they are neither scalable nor flexible; a better approach is a centralized data store such as Redis.", cite: "SDI1 p.67" },
    { id: 'f22', claim: "For performance, a multi-data-center setup matters because latency is high for users far from the data center, with traffic routed to the closest edge server; data between them can be synchronized with an eventual consistency model.", cite: "SDI1 pp.67–68" },
    { id: 'f23', claim: "After launch, analytics should check that the algorithm and rules are effective: if rules are too strict and many valid requests are dropped, relax them; if the limiter becomes ineffective during sudden bursts such as flash sales, an algorithm that supports bursts, such as token bucket, is a good fit.", cite: "SDI1 p.68" },
    { id: 'f24', claim: "Hard rate limiting never lets requests exceed the threshold, while soft rate limiting lets them exceed it for a short period.", cite: "SDI1 p.69" },
    { id: 'f25', claim: "The chapter covers rate limiting at the application level (HTTP, layer 7), but limits can also be applied at other layers, for example by IP address with iptables (layer 3).", cite: "SDI1 p.69" },
    { id: 'f26', claim: "To avoid being rate limited, clients can cache responses, stay within the limit, catch errors so they recover gracefully, and add sufficient back-off time to retry logic.", cite: "SDI1 p.69" },
    { id: 'f27', claim: "How many buckets are needed depends on the rules: different API endpoints usually need different buckets (a user allowed 1 post per second, 150 friends per day and 5 likes per second needs 3 buckets), each IP address needs its own bucket when throttling by IP, and a system-wide limit can use one global bucket.", cite: "SDI1 p.57" },
    { id: 'f28', claim: "When a user has sent too many requests, a 429 too many requests error and the X-Ratelimit-Retry-After header are returned to the client.", cite: "SDI1 p.64" },
  ],
}

export default lesson
