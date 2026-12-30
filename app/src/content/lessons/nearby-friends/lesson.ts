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

// The names Ana, Ben, Cy and Dee are an illustrative cast; the flow follows SDI2 ch18 Figures 7 and 8.
const ana = (extra: Partial<DNode> = {}) => node('ana', 'mobile', 'Ana', 0, 4, { sub: 'moves', state: 'active', ...extra })
const ws1 = (extra: Partial<DNode> = {}) => node('ws1', 'server', 'WebSocket server', 3, 4, { sub: 'Ana’s connection', ...extra })
const hub = (extra: Partial<DNode> = {}) => node('hub', 'topic', 'Pub/sub', 6, 4, { sub: 'Ana’s channel', ...extra })
const ws2 = (extra: Partial<DNode> = {}) => node('ws2', 'server', 'WebSocket server', 9, 4, { sub: 'friends’ handlers', ...extra })
const friend = (id: string, label: string, y: number, extra: Partial<DNode> = {}) => node(id, 'mobile', label, 12, y, extra)
const cache = (extra: Partial<DNode> = {}) => node('cache', 'cache', 'Location cache', 3, 1, { sub: 'user → lat, lng, time (TTL)', ...extra })
const history = (extra: Partial<DNode> = {}) => node('hist', 'database', 'Location history', 3, 7, { sub: 'write-heavy', ...extra })

const lesson: Lesson = {
  num: 103,
  slug: 'nearby-friends',
  title: 'Nearby friends',
  summary: 'Push friends’ location updates to phones: keep one WebSocket per client, store only the latest position with a TTL, fan updates out through cheap per-user pub/sub channels, and scale the pub/sub tier with a hash ring.',
  level: 'Intermediate',
  minutes: 15,
  prereqs: ['real-time-updates', 'pub-sub-log-based-streaming', 'geospatial-indexes'],
  learn: [
    'Why this design pushes updates instead of having phones ask',
    'Keep one WebSocket per client and a TTL location cache',
    'Fan out updates through a channel per user',
    'Size the pub/sub tier: why the book expects CPU, not memory, to limit it',
    'Shard channels with a hash ring and resize with care',
  ],
  steps: [
    step({
      id: 'friends-move',
      short: 'Friends keep moving',
      kind: 'problem',
      title: 'Show which friends are near you, right now',
      body: [
        'An opted-in user wants a list of friends who are close by. Each entry shows a distance and when it was last updated. The list should refresh every few seconds.',
        'This looks like the proximity service, but businesses stay put. Friends walk around, so their locations change all the time.',
        'In the book’s scope, “nearby” means within 5 miles (configurable), measured in a straight line. Inactive friends (the scope discussion mentions 10 minutes) are no longer shown.',
      ],
      callouts: [
        callout('good-to-know', 'Losing a point is OK', 'The system must be reliable overall, but losing an occasional location point is acceptable, and a few seconds of delay between replicas is fine.', ['f5']),
      ],
      facts: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f9'],
      scene: scene(
        'Ana reports her location (every 30 s in the book’s estimate); a shared backend forwards the update to nearby friends Ben and Cy with little delay, and their lists refresh every few seconds. Names and the 1.2 mi and 3.0 mi distances are illustrative.',
        [ana(), node('backend', 'server', 'Backend', 6, 4, { sub: '?' }), friend('ben', 'Ben', 2, { tag: '1.2 mi' }), friend('cy', 'Cy', 6, { tag: '3.0 mi' })],
        [edge('a-b', 'ana', 'backend', { label: 'my location', active: true }), edge('b-ben', 'backend', 'ben', { style: 'response' }), edge('b-cy', 'backend', 'cy', { style: 'response' })],
        [packet('a-b'), packet('b-ben', { style: 'response', delayMs: 900 }), packet('b-cy', { style: 'response', delayMs: 900 })],
      ),
    }),
    step({
      id: 'size-it',
      short: 'Size the update stream',
      kind: 'problem',
      title: 'How many updates is that?',
      body: [
        'The book assumes each phone reports every 30 seconds, because walking (about 3–4 mph) covers little ground in that time.',
        'With 100 million daily users and 10% online at once, that is 10 million concurrent users and about 334,000 location updates per second.',
        'Each user has 400 friends on average. If about 10% are online and nearby, every update goes to about 40 friends, so the backend forwards about 14 million updates per second to friends’ phones.',
        'That 14 million counts deliveries to phones, after the distance filter. Inside the backend, pub/sub first hands each update to **every online friend’s handler**, nearby or not. If the 100 active friends per user that the book assumes in its memory estimate were all subscribed and online, that stage would be our conditional estimate of 334K × 100 ≈ 33.4 million handler deliveries per second.',
      ],
      metrics: [
        metric('in', 'Location updates in', '~334K/s', ['f7']),
        metric('out', 'Updates to phones', '~14M/s', ['f10'], true),
        { id: 'redis', label: 'Pub/sub → handlers (our conditional estimate)', value: '~33.4M/s', emphasis: false, illustrative: true, facts: ['f7', 'f23', 'f31'] },
      ],
      facts: ['f6', 'f7', 'f10', 'f20', 'f23', 'f31'],
      scene: scene(
        'About 334 thousand updates per second come in and, by the book’s estimate, about 14 million per second reach friends’ phones.',
        [
          node('phones', 'mobile', '10M online users', 0, 4, { state: 'active', sub: 'every 30 s' }),
          node('backend', 'server', 'Backend', 6, 4, { state: 'slow', badge: '×40 fan-out' }),
          node('friends', 'mobile', 'Friends’ phones', 12, 4, { state: 'active' }),
        ],
        [edge('p-b', 'phones', 'backend', { label: '~334K/s', active: true }), edge('b-f', 'backend', 'friends', { label: '~14M/s', active: true, style: 'response' })],
        [packet('p-b', { count: 2 }), packet('b-f', { style: 'response', delayMs: 900, count: 4 })],
      ),
    }),
    step({
      id: 'peer-to-peer',
      short: 'Phone to phone',
      kind: 'naive',
      title: 'Beginner idea: connect the phones directly',
      body: [
        'Each user wants updates from every active friend nearby. The most direct idea is peer-to-peer: every phone keeps a persistent connection to each active friend in the area and sends its location straight to them.',
        'There is no server in the middle and no extra hop. On a whiteboard it looks clean.',
      ],
      whatChanged: ['+ Direct phone-to-phone links'],
      facts: ['f8'],
      scene: scene(
        'A mesh of phones, each holding a persistent connection to every nearby friend. Names are illustrative.',
        [
          node('p1', 'mobile', 'Ana', 1, 1, { state: 'active' }),
          node('p2', 'mobile', 'Ben', 6, 0, { state: 'active' }),
          node('p3', 'mobile', 'Cy', 11, 2, { state: 'active' }),
          node('p4', 'mobile', 'Dee', 3, 7, { state: 'active' }),
          node('p5', 'mobile', 'Eli', 10, 7, { state: 'active' }),
        ],
        [
          edge('e12', 'p1', 'p2', { bidirectional: true, style: 'handshake', active: true }),
          edge('e13', 'p1', 'p3', { bidirectional: true, style: 'handshake', active: true }),
          edge('e14', 'p1', 'p4', { bidirectional: true, style: 'handshake', active: true }),
          edge('e25', 'p2', 'p5', { bidirectional: true, style: 'handshake' }),
          edge('e35', 'p3', 'p5', { bidirectional: true, style: 'handshake' }),
          edge('e45', 'p4', 'p5', { bidirectional: true, style: 'handshake' }),
        ],
        [packet('e12', { style: 'handshake' }), packet('e13', { style: 'handshake', delayMs: 300 }), packet('e14', { style: 'handshake', delayMs: 600 })],
        ['handshake'],
      ),
    }),
    step({
      id: 'mesh-breaks',
      short: 'Where it breaks',
      kind: 'break',
      title: 'Phones are bad at holding many connections',
      body: [
        'Phones have sometimes-flaky connections and a tight power budget. Keeping a persistent link open to every active friend nearby is not practical on a device like that.',
        'The book calls the idea impractical for mobile devices but useful as a direction. What we need is a **shared backend** that does three things: receive every update, find the active friends who should get it, and skip any friend who is beyond the distance threshold.',
      ],
      callouts: [
        callout('key-idea', 'Not plain request/response', 'The server must push each friend’s new location as it happens, so the client-server protocol might not be straightforward HTTP. That is why the book designs the high-level flow before the API.', ['f11']),
      ],
      facts: ['f8', 'f9', 'f11'],
      scene: scene(
        'The same mesh after people move: several links break and low-battery phones drop out.',
        [
          node('p1', 'mobile', 'Ana', 1, 1, { state: 'active' }),
          node('p2', 'mobile', 'Ben', 6, 0, { state: 'slow', badge: 'low battery' }),
          node('p3', 'mobile', 'Cy', 11, 2, { state: 'active' }),
          node('p4', 'mobile', 'Dee', 3, 7, { state: 'failed', badge: 'network switch' }),
          node('p5', 'mobile', 'Eli', 10, 7, { state: 'slow' }),
        ],
        [
          edge('e12', 'p1', 'p2', { broken: true, style: 'error' }),
          edge('e13', 'p1', 'p3', { bidirectional: true, style: 'handshake', active: true }),
          edge('e14', 'p1', 'p4', { broken: true, style: 'error' }),
          edge('e25', 'p2', 'p5', { broken: true, style: 'error' }),
          edge('e35', 'p3', 'p5', { bidirectional: true, style: 'handshake' }),
          edge('e45', 'p4', 'p5', { broken: true, style: 'error' }),
        ],
        [packet('e12', { style: 'error', dropAt: 0.5 }), packet('e14', { style: 'error', dropAt: 0.4, delayMs: 300 }), packet('e45', { style: 'error', dropAt: 0.5, delayMs: 600 }), packet('e13', { style: 'handshake', delayMs: 200 })],
        ['handshake', 'error'],
      ),
    }),
    step({
      id: 'websocket-cache',
      short: 'WebSocket + TTL cache',
      kind: 'technique',
      title: 'Keep a WebSocket open and remember only the latest spot',
      body: [
        'A load balancer fronts two clusters. Stateless REST servers handle chores like adding friends and editing profiles. Stateful WebSocket servers hold one persistent, two-way connection per client (see the real-time updates lesson).',
        'The latest location of each active user goes in a **location cache** with a TTL. Every update refreshes the TTL. When it expires, the user counts as inactive and the entry disappears, so later batch reads of friends’ locations simply don’t return them.',
        'The current location doesn’t need durable storage. If the cache dies, a fresh one can refill as updates stream in, and users could miss an update cycle or two while it warms. History goes to a separate write-heavy store, such as Cassandra or a relational database sharded by user ID.',
      ],
      whatChanged: ['+ WebSocket servers (stateful)', '+ Location cache with TTL', '+ Location history DB'],
      facts: ['f12', 'f13', 'f14', 'f15', 'f16', 'f19'],
      scene: scene(
        'Ana’s phone keeps a WebSocket open; the server writes her latest location to the TTL cache and appends it to the history database.',
        [ana(), ws1({ state: 'active' }), cache({ state: 'active' }), history()],
        [
          edge('a-w', 'ana', 'ws1', { label: 'WebSocket', bidirectional: true, active: true }),
          edge('w-c', 'ws1', 'cache', { label: 'set + refresh TTL', active: true }),
          edge('w-h', 'ws1', 'hist', { label: 'append', style: 'async' }),
        ],
        [packet('a-w'), packet('w-c', { delayMs: 900 }), packet('w-h', { style: 'async', delayMs: 900 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'channel-per-user',
      short: 'A channel per user',
      kind: 'technique',
      title: 'Publish to your own channel; friends subscribe',
      body: [
        'Give every user of the feature a pub/sub channel. Channels are very cheap to create, and a modern server with GBs of memory could hold millions of them (the pub/sub lesson covers the pattern).',
        'When Ana moves, her WebSocket server updates the cache and history and publishes to **Ana’s channel**. These steps can run in parallel. Pub/sub delivers the message to **every online friend’s handler**, nearby or not.',
        'Each handler receives the message, calculates the distance to its own user, and sends the new location and timestamp only if it is within the radius. Otherwise it drops the update on the server. Dropping one update does not by itself remove Ana from a list Dee’s phone already shows.',
      ],
      callouts: [
        callout('key-idea', 'The filter runs at the edge', 'Ana’s message carries her location. Each subscriber’s handler already holds its own user’s location in a variable, so it can decide locally whether to forward.', ['f18', 'f19']),
      ],
      whatChanged: ['+ Pub/sub: one channel per user', 'Handlers filter by distance'],
      metrics: [metric('fan', 'Forwards per update (estimate)', '~40', ['f20'])],
      facts: ['f17', 'f18', 'f19', 'f20', 'f31'],
      scene: scene(
        'Ana’s update is published to her channel and reaches all three friends’ handlers; Ben’s and Cy’s handlers forward it, while Dee’s handler drops it on the server because Dee is too far, so nothing is sent to Dee. Names and distances are illustrative.',
        [
          ana(),
          ws1({ state: 'active' }),
          hub({ state: 'active' }),
          ws2({ state: 'active', badge: 'Dee: dropped' }),
          friend('ben', 'Ben', 1, { state: 'active', tag: '1.2 mi' }),
          friend('cy', 'Cy', 4, { state: 'active', tag: '3.0 mi' }),
          friend('dee', 'Dee', 7, { state: 'dimmed', tag: '40 mi: not sent' }),
        ],
        [
          edge('a-w', 'ana', 'ws1', { active: true }),
          edge('w-h', 'ws1', 'hub', { label: 'publish', active: true }),
          edge('h-w2', 'hub', 'ws2', { label: 'to subscribers', active: true }),
          edge('w2-ben', 'ws2', 'ben', { style: 'response', active: true }),
          edge('w2-cy', 'ws2', 'cy', { style: 'response', active: true }),
        ],
        [
          packet('a-w'),
          packet('w-h', { delayMs: 800 }),
          packet('h-w2', { delayMs: 1600 }),
          packet('w2-ben', { style: 'response', delayMs: 2400 }),
          packet('w2-cy', { style: 'response', delayMs: 2400 }),
        ],
        ['request', 'response', 'error'],
      ),
    }),
    step({
      id: 'init',
      short: 'Opening the app',
      kind: 'technique',
      title: 'What happens when a phone connects',
      body: [
        'When the WebSocket opens, the client sends its latitude, longitude and timestamp. The handler stores the location in the cache and in a local handler variable. It loads the friend list, then batch-reads the friends’ locations from the cache. Inactive friends have expired, so they simply don’t come back.',
        'It sends the friends within the radius, with their locations and last-updated timestamps, to the phone, subscribes to every friend’s channel, and publishes the user’s own location.',
        'Why subscribe to inactive friends too? An idle channel uses a little memory but no CPU or I/O until the friend comes online. The book trades memory for a simpler design, with no subscribe or unsubscribe each time a friend comes and goes.',
        'Subscriptions change only when the friend graph or sharing changes. When a friend is added or removed, or opts in or out of location sharing, a client callback asks the WebSocket server to subscribe to or unsubscribe from that friend’s channel.',
      ],
      facts: ['f21', 'f22', 'f32'],
      scene: scene(
        'On connect, the server reads friends’ locations from the cache in one batch and subscribes to each friend’s channel.',
        [ana({ sub: 'just opened the app' }), ws1({ state: 'active' }), cache({ state: 'active', badge: 'batch read' }), hub({ state: 'active', sub: 'friends’ channels' }), node('udb', 'database', 'User DB', 3, 7, { sub: 'friend list' })],
        [
          edge('a-w', 'ana', 'ws1', { label: 'init(lat, lng, time)', active: true, bidirectional: true }),
          edge('w-u', 'ws1', 'udb', { label: 'load friends', active: true }),
          edge('w-c', 'ws1', 'cache', { label: 'friends’ spots', active: true, bidirectional: true }),
          edge('w-h', 'ws1', 'hub', { label: 'subscribe all', active: true }),
        ],
        [packet('a-w'), packet('w-u', { delayMs: 800 }), packet('w-c', { delayMs: 1500 }), packet('w-h', { delayMs: 2200 }), packet('a-w', { style: 'response', reverse: true, delayMs: 2600 })],
      ),
    }),
    step({
      id: 'cpu-not-memory',
      short: 'CPU is the limit',
      kind: 'tradeoff',
      title: 'Sizing pub/sub: memory is fine, CPU is not',
      body: [
        'Memory: under the book’s assumptions (100 million channels × 100 active friends each × about 20 bytes per subscriber), subscriber bookkeeping takes about 200 GB. That is about 2 servers with 100 GB each.',
        'CPU: the book reuses its ~14 million per second, picks a conservative 100,000 pushes per server per second, and gets about 140 servers, adding that the real number is likely lower and hard to pin down without benchmarking.',
        'Note the stage mismatch: 14 million counts deliveries to phones, but pub/sub pushes to every online friend’s handler before the distance filter. Under our conditional ~33.4 million per second, the same rate would mean about 334 servers (our derivation). Either way one server can’t do it, so the pub/sub tier has to be a distributed cluster, and CPU is the likely bottleneck until a benchmark says otherwise.',
      ],
      metrics: [
        metric('mem', 'Servers by memory', '~2', ['f23']),
        metric('cpu', 'Servers by CPU (conservative)', '~140', ['f24'], true),
      ],
      facts: ['f7', 'f23', 'f24', 'f31'],
      scene: scene(
        'The memory estimate needs about two pub/sub servers; the CPU estimate needs about 140. Both are the book’s estimates, pending a benchmark.',
        [
          node('m', 'note', 'Memory: ~200 GB', 2, 2, { sub: '≈ 2 servers' }),
          node('c', 'note', 'CPU: ~14M pushes/s', 2, 6, { sub: '≈ 140 servers' }),
          node('p1', 'topic', 'Pub/sub 1', 7, 1, { state: 'active' }),
          node('p2', 'topic', 'Pub/sub 2', 7, 4, { state: 'active' }),
          node('pn', 'topic', 'Pub/sub …n', 7, 7, { state: 'slow', badge: 'CPU-bound' }),
          node('ws', 'server', 'WebSocket tier', 11, 4),
        ],
        [edge('p1-w', 'p1', 'ws', { active: true }), edge('p2-w', 'p2', 'ws', { active: true }), edge('pn-w', 'pn', 'ws', { active: true })],
        [packet('p1-w', { count: 2 }), packet('p2-w', { count: 2, delayMs: 300 }), packet('pn-w', { count: 2, delayMs: 600 })],
        ['request'],
      ),
    }),
    step({
      id: 'hash-ring',
      short: 'Hash ring of channels',
      kind: 'technique',
      title: 'Spread channels over servers with a hash ring',
      body: [
        'Channels are independent, so you can shard them by the publisher’s user ID. Keep a hash ring of the active pub/sub servers in a service discovery store such as etcd or ZooKeeper (see the consistent hashing lesson).',
        'Each WebSocket server caches the ring and subscribes to changes. To publish or subscribe, it hashes the channel name and talks to the server that owns that range.',
      ],
      callouts: [
        callout('warning', 'This cluster is stateful', 'Messages are not stored, but each channel’s subscriber list lives on its server. Resizing the ring moves many channels at once and triggers a wave of resubscriptions, during which some updates may be missed. Over-provision, and resize at the quietest time of day.', ['f26']),
      ],
      whatChanged: ['+ Service discovery (hash ring)', 'Channels sharded by publisher ID'],
      facts: ['f25', 'f26', 'f27'],
      scene: scene(
        'The WebSocket server reads the hash ring from service discovery and publishes Ana’s update to the pub/sub server that owns her channel.',
        [
          ana(),
          ws1({ state: 'active', sub: 'cached ring' }),
          node('sd', 'service', 'Service discovery', 3, 0, { sub: '/config/pub_sub_ring' }),
          node('ps1', 'topic', 'Pub/sub p_1', 8, 1, { state: 'active', badge: 'owns Ana’s channel' }),
          node('ps2', 'topic', 'Pub/sub p_2', 8, 4),
          node('ps3', 'topic', 'Pub/sub p_3', 8, 7),
        ],
        [
          edge('a-w', 'ana', 'ws1', { active: true }),
          edge('sd-w', 'sd', 'ws1', { style: 'async', label: 'ring updates' }),
          edge('w-p1', 'ws1', 'ps1', { label: 'hash(channel)', active: true }),
          edge('w-p2', 'ws1', 'ps2'),
          edge('w-p3', 'ws1', 'ps3'),
        ],
        [packet('a-w'), packet('sd-w', { style: 'async', delayMs: 200 }), packet('w-p1', { delayMs: 900 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'operate',
      short: 'Drain, replace, extend',
      kind: 'case',
      title: 'Running it: draining, replacing, and strangers nearby',
      body: [
        'WebSocket servers are stateful too. Before removing one, mark it “draining” at the load balancer, so it gets no new connections, and let the existing ones close. The location cache shards easily by user ID, because each user’s location is independent.',
        'Replacing one dead pub/sub server is much less risky than resizing. The replacement takes the dead server’s position in the ring, so only its channels move, and handlers re-subscribe just those.',
        'Extension: to show opted-in strangers nearby, add a channel per geohash cell. A user publishes to their cell’s channel, and every client could subscribe to its own cell plus the 8 around it as candidate coverage for people near a border (see the geospatial lesson). When the user moves into a new cell, those subscriptions would need refreshing (our addition).',
      ],
      callouts: [
        callout('good-to-know', 'Many friends, spread-out load', 'Friendships are two-way and capped (5,000 in the book’s example), so one user’s subscribers spread across many WebSocket servers and the extra load is unlikely to create a hotspot. Each publisher’s channel still lives on one pub/sub server.', ['f25', 'f30']),
      ],
      facts: ['f25', 'f27', 'f28', 'f29', 'f30'],
      scene: scene(
        'One WebSocket server is draining while new connections go to the others; a geohash-cell channel serves strangers nearby.',
        [
          node('lb', 'loadbalancer', 'Load balancer', 2, 4, { state: 'active' }),
          node('wa', 'server', 'WebSocket A', 6, 1, { state: 'dimmed', badge: 'draining' }),
          node('wb', 'server', 'WebSocket B', 6, 4, { state: 'active' }),
          node('wc', 'server', 'WebSocket C', 6, 7, { state: 'active' }),
          node('cell', 'topic', 'Cell channel', 10, 4, { sub: 'geohash 9q8znd', state: 'new' }),
        ],
        [
          edge('l-a', 'lb', 'wa', { label: 'no new conns', broken: true }),
          edge('l-b', 'lb', 'wb', { active: true }),
          edge('l-c', 'lb', 'wc', { active: true }),
          edge('b-cell', 'wb', 'cell', { label: 'publish by cell', active: true }),
        ],
        [packet('l-b'), packet('l-c', { delayMs: 300 }), packet('b-cell', { delayMs: 1000 })],
        ['request'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Push location updates to the friends who care',
      body: [
        'This design pushes updates instead of having phones ask. Each client holds one WebSocket. The latest location lives in a TTL cache, and history goes to a write-heavy store.',
        'Each user publishes to their own cheap channel. Friends’ handlers filter by distance and forward. In the book’s estimate the pub/sub tier is CPU-bound, so shard it with a hash ring, treat it as stateful, and resize rarely and carefully.',
      ],
      facts: ['f13', 'f14', 'f16', 'f18', 'f19', 'f24', 'f25', 'f26'],
      scene: scene(
        'The complete flow: phone, WebSocket server, cache and history, pub/sub channel, friends’ handlers, friends’ phones.',
        [
          ana(),
          ws1({ state: 'active' }),
          cache({ state: 'active' }),
          history(),
          hub({ state: 'active' }),
          ws2({ state: 'active' }),
          friend('ben', 'Ben', 2, { state: 'active' }),
          friend('cy', 'Cy', 6, { state: 'active' }),
        ],
        [
          edge('a-w', 'ana', 'ws1', { active: true, bidirectional: true }),
          edge('w-c', 'ws1', 'cache', { active: true }),
          edge('w-hi', 'ws1', 'hist', { style: 'async' }),
          edge('w-h', 'ws1', 'hub', { active: true }),
          edge('h-w2', 'hub', 'ws2', { active: true }),
          edge('w2-ben', 'ws2', 'ben', { style: 'response', active: true }),
          edge('w2-cy', 'ws2', 'cy', { style: 'response', active: true }),
        ],
        [packet('a-w'), packet('w-h', { delayMs: 800 }), packet('h-w2', { delayMs: 1600 }), packet('w2-ben', { style: 'response', delayMs: 2400 }), packet('w2-cy', { style: 'response', delayMs: 2400 })],
        ['request', 'response', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Friends’ locations change frequently, so the book chooses to push updates over WebSockets instead of waiting to be asked.',
      'Peer-to-peer connections don’t suit phones with flaky networks and tight battery budgets.',
    ],
    when: [
      'Live location sharing among a bounded, two-way set of contacts that should refresh every few seconds.',
      'When losing an occasional point and a few seconds of delay are acceptable.',
    ],
    whenNot: [
      'For static places such as business addresses, which don’t move; see the proximity service lesson.',
      'If you need every location point delivered; this design accepts occasional loss.',
    ],
    how: [
      'Keep one WebSocket per client; store the latest location in a cache with a TTL, and history in a write-heavy store.',
      'Publish each update to the user’s own channel; each friend’s handler checks the distance and forwards or drops it.',
      'Shard channels across a pub/sub cluster with a hash ring held in service discovery.',
    ],
    tradeoffs: [
      'Subscribing to all friends, even inactive ones, spends memory to keep the design simple.',
      'A non-durable location cache is fast, but replacing it could cost a missed update cycle or two.',
      'Stateful WebSocket and pub/sub tiers need draining and careful resizing, unlike stateless servers.',
    ],
    facts: ['f2', 'f4', 'f5', 'f8', 'f13', 'f14', 'f15', 'f16', 'f18', 'f22', 'f25', 'f26', 'f28', 'f30'],
  },
  quiz: [
    {
      q: 'Why does each user subscribe to every friend’s channel, even friends who are offline?',
      options: [
        'Offline friends still publish their last location every 30 seconds',
        'Idle channels cost a little memory but no CPU, and it avoids subscribing and unsubscribing as friends come and go',
        'The pub/sub server rejects subscriptions created later',
        'It makes the location cache durable',
      ],
      answer: 1,
      explain: 'Inactive friends take a small amount of memory but no CPU or I/O until they come online. The book trades memory for a simpler design.',
      facts: ['f22'],
    },
    {
      q: 'Using the book’s estimates, what limits the size of the pub/sub cluster?',
      options: [
        'Memory: 200 GB of subscriber pointers',
        'Disk: messages are persisted for replay',
        'CPU: millions of pushes per second',
        'The number of WebSocket connections per phone',
      ],
      answer: 2,
      explain: 'Under the book’s assumptions memory fits in about 2 servers, while its ~14 million pushes per second need about 140 servers at a conservative rate. Counting pushes to every online friend’s handler before filtering could raise that (our conditional ~33.4M/s). CPU is the likely bottleneck, pending a benchmark.',
      facts: ['f7', 'f23', 'f24', 'f31'],
    },
    {
      q: 'A friend closed the app a while ago and stopped sending updates. Why are they missing when another user opens the app and loads nearby friends?',
      options: [
        'A nightly job deletes inactive users',
        'The user database marks them offline',
        'Their location-cache entry expires when its TTL runs out',
        'The pub/sub server deletes their channel',
      ],
      answer: 2,
      explain: 'Every update refreshes the TTL. When updates stop, the entry expires, so the initialization batch read from the cache no longer returns that friend. Expiry by itself does not push a removal to a list that is already open.',
      facts: ['f14', 'f21'],
    },
  ],
  sources: [
    { id: 'f1', claim: "The \"nearby friends\" feature shows an opted-in user, who grants location access, a list of friends who are geographically nearby.", cite: "SDI2 ch18" },
    { id: 'f2', claim: "Unlike a proximity service, where business addresses are static, nearby-friends data is more dynamic because user locations change frequently.", cite: "SDI2 ch18" },
    { id: 'f3', claim: "In the chapter's scope, \"nearby\" means within 5 miles (configurable), measured as straight-line distance; location history is stored; and when the candidate asks about friends inactive for more than 10 minutes, the interviewer agrees inactive friends will no longer be shown.", cite: "SDI2 ch18" },
    { id: 'f4', claim: "Functional requirements: each entry in the nearby friend list has a distance and a timestamp of when it was last updated, and the lists should update every few seconds.", cite: "SDI2 ch18" },
    { id: 'f5', claim: "Non-functional requirements: low latency for friends' location updates; reliability overall, though occasional data point loss is acceptable; and eventual consistency, where a few seconds of delay between replicas is acceptable.", cite: "SDI2 ch18" },
    { id: 'f6', claim: "The estimate assumes a 30-second location refresh interval, because walking speed (average 3–4 mph) changes little in 30 seconds.", cite: "SDI2 ch18" },
    { id: 'f7', claim: "The estimate assumes 100 million DAU for the feature, 10% concurrent (10 million users) and 400 friends per user on average; location update QPS = 10 million / 30 ≈ 334,000.", cite: "SDI2 ch18" },
    { id: 'f8', claim: "In theory a user could keep a persistent peer-to-peer connection to every active nearby friend, but this is not practical for mobile devices with sometimes flaky connections and a tight power budget.", cite: "SDI2 ch18" },
    { id: 'f9', claim: "A more practical design uses a shared backend that receives location updates from all active users, finds the active friends who should receive each update and forwards it to their devices, and does not forward it if the distance exceeds a threshold.", cite: "SDI2 ch18" },
    { id: 'f10', claim: "If roughly 10% of a user's 400 friends are online and nearby, the backend forwards 334K × 400 × 10% ≈ 14 million location updates per second.", cite: "SDI2 ch18" },
    { id: 'f11', claim: "The design discusses the high-level design before the API, because pushing location data to all friends means the client-server protocol might not be straightforward HTTP.", cite: "SDI2 ch18" },
    { id: 'f12', claim: "A load balancer sits in front of stateless RESTful API servers, which handle tasks such as adding or removing friends and updating profiles, and stateful, bi-directional WebSocket servers.", cite: "SDI2 ch18" },
    { id: 'f13', claim: "Each client keeps one persistent WebSocket connection to a WebSocket server, which sends it updates from friends within the search radius and seeds the client with nearby online friends' locations at initialization.", cite: "SDI2 ch18" },
    { id: 'f14', claim: "A Redis location cache stores the latest location (latitude, longitude, timestamp) per active user with a TTL; every update refreshes the TTL, and when it expires the user is treated as inactive and the entry is expunged.", cite: "SDI2 ch18" },
    { id: 'f15', claim: "The current location does not need durable storage: if the Redis instance goes down, it can be replaced with an empty one that refills as updates stream in, and users may miss an update cycle or two, which the book calls an acceptable tradeoff.", cite: "SDI2 ch18" },
    { id: 'f16', claim: "The location history database needs to handle a heavy write workload and scale horizontally; Cassandra is a good candidate, or a relational database sharded by user ID.", cite: "SDI2 ch18" },
    { id: 'f17', claim: "Redis pub/sub is a lightweight message bus whose channels are very cheap to create; a modern Redis server with GBs of memory could hold millions of channels.", cite: "SDI2 ch18" },
    { id: 'f18', claim: "Each location update is published to the user's own channel. Each active friend's WebSocket connection handler subscribes to it, recomputes the distance on each update, and sends the new location and timestamp to the friend's client only if it is within the radius.", cite: "SDI2 ch18" },
    { id: 'f19', claim: "Periodic update flow: the WebSocket server saves the location to the history database, updates the location cache (refreshing the TTL) and a variable in the connection handler, and publishes to the user's channel; these three steps can run in parallel.", cite: "SDI2 ch18" },
    { id: 'f20', claim: "With 400 friends and 10% assumed online and nearby, each location update leads to about 40 updates to forward.", cite: "SDI2 ch18" },
    { id: 'f21', claim: "On initialization, the client sends its latitude, longitude and timestamp; the handler updates the cache, saves the location in a handler variable, loads the user's friends, batch-fetches their locations from the cache (inactive friends have expired), returns friends within the radius with their location and last-updated timestamp, subscribes to every friend's channel, and publishes the user's location.", cite: "SDI2 ch18" },
    { id: 'f22', claim: "Each user of the feature gets a unique channel. The user subscribes to all friends' channels, active or inactive, because channels are cheap: inactive friends use a little memory but no CPU or I/O until they come online. This trades higher memory for a simpler design.", cite: "SDI2 ch18" },
    { id: 'f23', claim: "Memory estimate: 100 million channels, 100 active friends each and about 20 bytes per subscriber is about 200 GB, or about 2 servers with 100 GB each.", cite: "SDI2 ch18" },
    { id: 'f24', claim: "CPU estimate: about 14 million pushes per second at a conservative 100,000 pushes per server per second needs about 140 Redis servers, likely an overestimate, though the book notes push capacity is hard to estimate accurately without benchmarking; the bottleneck is CPU, not memory, so a distributed pub/sub cluster is needed.", cite: "SDI2 ch18" },
    { id: 'f25', claim: "Channels are independent, so they can be spread by sharding on the publisher's user ID. A hash ring of the active pub/sub servers is kept in a service discovery component such as etcd or ZooKeeper, which publishers and subscribers use to determine the pub/sub server for each channel; WebSocket servers cache a copy and subscribe to updates.", cite: "SDI2 ch18" },
    { id: 'f26', claim: "The pub/sub cluster should be treated as stateful because each channel's subscriber list lives on its server. Resizing moves many channels and triggers mass resubscription, during which some updates might be missed, so the cluster is normally over-provisioned and resized at the lowest-usage time of day.", cite: "SDI2 ch18" },
    { id: 'f27', claim: "Replacing a single failed pub/sub server is much lower risk: the replacement takes the failed server's position in the hash ring (Fig. 11 swaps p_1 for p_1_new), so only that server's channels move, and handlers re-subscribe the affected channels on the new server.", cite: "SDI2 ch18" },
    { id: 'f28', claim: "WebSocket servers are stateful, so before removing a node it is marked \"draining\" at the load balancer and existing connections are allowed to close; the location cache can be sharded by user ID because each user's location is independent.", cite: "SDI2 ch18" },
    { id: 'f29', claim: "For a \"nearby random person\" extension, the design can add a pub/sub channel per geohash grid; a user publishes to their grid's channel, and every client could subscribe to its own grid and the eight surrounding grids to handle borders.", cite: "SDI2 ch18" },
    { id: 'f30', claim: "Friendships are bi-directional with a hard cap (5,000 in the book's example), so a user's subscribers spread across many WebSocket servers and the extra load is unlikely to cause hotspots.", cite: "SDI2 ch18" },
    { id: 'f31', claim: "When Redis pub/sub receives an update on a user's channel, it broadcasts it to all subscribers, which are the WebSocket connection handlers of all the user's online friends; each handler then computes the distance and drops the update if it exceeds the search radius (Fig. 7, steps 6–8).", cite: "SDI2 ch18" },
    { id: 'f32', claim: "When a friend is added or removed, a client callback asks the WebSocket server to subscribe to or unsubscribe from that friend's channel (subscribing also returns the friend's latest location and timestamp if they are active); the same callback can be used when a friend opts in or out of location sharing.", cite: "SDI2 ch18" },
  ],
}

export default lesson
