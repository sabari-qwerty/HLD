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

// The book's design (SDI2 ch29). Prices and share counts in labels come from the book's Apple order-book example.
const broker = (extra: Partial<DNode> = {}) => node('broker', 'client', 'Broker', 0, 4, { sub: 'Robinhood, etc.', ...extra })
const gateway = (extra: Partial<DNode> = {}) => node('gw', 'gateway', 'Client gateway', 2, 4, { sub: 'auth, validate', ...extra })
const orderMgr = (extra: Partial<DNode> = {}) => node('om', 'service', 'Order manager', 5, 4, { sub: 'risk + wallet', ...extra })
const sequencer = (extra: Partial<DNode> = {}) => node('seq', 'queue', 'Sequencer', 8, 4, { sub: 'stamps IDs', ...extra })
const engine = (extra: Partial<DNode> = {}) => node('me', 'server', 'Matching engine', 11, 4, { sub: 'order book', ...extra })
const mdp = (extra: Partial<DNode> = {}) => node('mdp', 'worker', 'Market data publisher', 11, 1, { sub: 'books, candles', ...extra })
const dataSvc = (extra: Partial<DNode> = {}) => node('data', 'service', 'Data service', 5, 1, extra)
const reporter = (extra: Partial<DNode> = {}) => node('rep', 'worker', 'Reporter', 5, 7, { sub: 'not latency-critical', ...extra })
const reportDb = (extra: Partial<DNode> = {}) => node('repdb', 'database', 'Reports DB', 8, 7, { sub: 'orders, executions', ...extra })

const tradeEdges = (o: Partial<Record<string, Partial<DEdge>>> = {}) => [
  edge('b-g', 'broker', 'gw', { label: 'order / fills', bidirectional: true, ...o['b-g'] }),
  edge('g-o', 'gw', 'om', { bidirectional: true, ...o['g-o'] }),
  edge('o-s', 'om', 'seq', { bidirectional: true, ...o['o-s'] }),
  edge('s-m', 'seq', 'me', { bidirectional: true, ...o['s-m'] }),
]
const sideEdges = (o: Partial<Record<string, Partial<DEdge>>> = {}) => [
  edge('m-p', 'me', 'mdp', { label: 'orders, fills', style: 'async', ...o['m-p'] }),
  edge('p-d', 'mdp', 'data', { style: 'async', ...o['p-d'] }),
  edge('o-r', 'om', 'rep', { style: 'async', ...o['o-r'] }),
  edge('r-db', 'rep', 'repdb', { style: 'async', ...o['r-db'] }),
]
const allNodes = (o: Partial<Record<string, Partial<DNode>>> = {}) => [
  broker(o.broker), gateway(o.gw), orderMgr(o.om), sequencer(o.seq), engine(o.me), mdp(o.mdp), dataSvc(o.data), reporter(o.rep), reportDb(o.repdb),
]

const lesson: Lesson = {
  num: 116,
  slug: 'stock-exchange',
  title: 'Stock exchange',
  summary: 'The final case study: match buy and sell orders with a sequenced, deterministic matching engine, keep the critical path short enough for microsecond latency, and fail over in seconds with near-zero data loss.',
  level: 'Advanced',
  minutes: 18,
  prereqs: ['latency-throughput', 'time-ordering', 'consensus-leader-election', 'digital-wallet'],
  learn: [
    'Order books, limit orders, and how a match produces two fills',
    'How a sequencer and a deterministic engine make matching replayable',
    'Keeping the critical path short: one server, pinned threads, mmap',
    'Hot-warm engines, Raft and near-zero data loss',
    'Fair market data: multicast and ring buffers',
  ],
  steps: [
    step({
      id: 'match-orders',
      short: 'Match buyers, sellers',
      kind: 'problem',
      title: 'Match buyers and sellers, fast and fairly',
      body: [
        'An exchange matches buyers and sellers. The book’s exchange trades stocks only, supports placing and canceling **limit orders**, and shows the order book and trades in real time. It serves at least 100 symbols and billions of orders a day.',
        'Over a 6.5-hour trading day, 1 billion orders is about **43,000 orders per second** on average. Trading is much busier right after the open and before the close, so the book assumes the peak is 5× the average and plans for **215,000 QPS**. Latency has to stay at the millisecond level, watching the 99th percentile, with at least 99.99% availability.',
      ],
      callouts: [
        callout('good-to-know', 'Limit vs market order', 'A limit order names the worst price you will accept, so it might wait or only partly fill. The book calls a market order one that gives up price to guarantee execution. That is shorthand: a market order still needs orders on the other side, and it can fill across several prices, as in the order-book example later.', ['f6', 'f19']),
        callout('good-to-know', 'L1, L2 and L3 data', 'L1 shows the best bid and ask with their quantities. L2 adds more price levels, each with one total size. L3 goes further and lists each queued order at every level.', ['f7']),
      ],
      metrics: [
        metric('avg', 'Average QPS', '~43,000', ['f5']),
        metric('peak', 'Peak QPS (5× assumption)', '215,000', ['f5'], true),
      ],
      facts: ['f1', 'f2', 'f4', 'f5', 'f6', 'f7', 'f19'],
      scene: scene(
        'Buyers and sellers send orders through brokers to the exchange, which matches them. The two order prices are illustrative.',
        [
          node('buyer', 'user', 'Buyer', 0, 2, { tag: 'buy @ 100.10' }),
          node('seller', 'user', 'Seller', 0, 6, { tag: 'sell @ 100.10' }),
          broker({ x: 4, y: 4, state: 'active' }),
          node('ex', 'server', 'Exchange', 9, 4, { state: 'active', sub: 'match' }),
        ],
        [
          edge('bu-br', 'buyer', 'broker', { active: true }),
          edge('se-br', 'seller', 'broker', { active: true }),
          edge('br-ex', 'broker', 'ex', { label: 'orders', active: true, bidirectional: true }),
        ],
        [packet('bu-br'), packet('se-br', { delayMs: 300 }), packet('br-ex', { delayMs: 900 }), packet('br-ex', { style: 'response', reverse: true, delayMs: 1800 })],
      ),
    }),
    step({
      id: 'db-matcher',
      short: 'Match in a database',
      kind: 'naive',
      title: 'First try: a web service matching orders in a database',
      body: [
        'A beginner’s version: a pool of web servers takes orders, writes each one into an orders table, and runs a query to find a matching order on the other side. Several servers handle orders in parallel to keep up.',
        'It sounds like any other web app. But an exchange is not like any other web app.',
      ],
      whatChanged: ['+ Web servers in parallel', '+ Orders table'],
      facts: [],
      scene: scene(
        'An illustrative beginner design: parallel servers write orders to a database and query for matches.',
        [broker({ state: 'active' }), node('web1', 'server', 'Web server 1', 5, 2, { state: 'active' }), node('web2', 'server', 'Web server 2', 5, 6, { state: 'active' }), node('db', 'database', 'Orders DB', 10, 4, { sub: 'find match' })],
        [edge('b-w1', 'broker', 'web1', { active: true }), edge('b-w2', 'broker', 'web2', { active: true }), edge('w1-db', 'web1', 'db', { label: 'insert + query', active: true }), edge('w2-db', 'web2', 'db', { label: 'insert + query', active: true })],
        [packet('b-w1'), packet('b-w2', { delayMs: 200 }), packet('w1-db', { delayMs: 900 }), packet('w2-db', { delayMs: 1000 })],
        ['request'],
      ),
    }),
    step({
      id: 'slow-unfair',
      short: 'Slow and unreplayable',
      kind: 'break',
      title: 'Too slow, and no one can say who was first',
      body: [
        'Every hop adds up. The book does not measure this beginner design, but it does estimate a close cousin: critical-path components on separate servers. There, a network round trip is about 500 microseconds, network time adds up to single-digit milliseconds, and disk access in the sequencer takes **tens of milliseconds**. End to end, that is tens of milliseconds, and the book says exchanges have since moved far lower.',
        'Worse, nothing fixes the order in which orders get processed. Without a fixed order, replaying a crashed day is not guaranteed to produce the same trades, which hurts both fairness and recovery.',
      ],
      callouts: [
        callout('warning', 'Determinism is the foundation', 'A highly available matching engine must produce the same executions from the same sequence of orders when replayed.', ['f13']),
      ],
      metrics: [metric('e2e', 'Book estimate, separate servers', 'tens of ms', ['f23'], true)],
      facts: ['f13', 'f23', 'f24'],
      scene: scene(
        'Network hops and disk writes slow every order, and parallel servers may see orders in different orders. The badges are illustrative.',
        [broker(), node('web1', 'server', 'Web server 1', 5, 2, { state: 'slow', badge: 'saw order #2 first' }), node('web2', 'server', 'Web server 2', 5, 6, { state: 'slow', badge: 'saw order #1 first' }), node('db', 'database', 'Orders DB', 10, 4, { state: 'failed', badge: 'disk: tens of ms' })],
        [edge('b-w1', 'broker', 'web1'), edge('b-w2', 'broker', 'web2'), edge('w1-db', 'web1', 'db', { style: 'error', active: true }), edge('w2-db', 'web2', 'db', { style: 'error', active: true })],
        [packet('w1-db', { style: 'error', durationMs: 2000 }), packet('w2-db', { style: 'error', durationMs: 2000, delayMs: 300 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'order-book',
      short: 'The order book',
      kind: 'technique',
      title: 'The order book: price levels with queues of orders',
      body: [
        'At the center of the exchange is the **order book**: buy and sell orders for one symbol, grouped by price level. The best bid is the highest price a buyer will pay, and the best ask is the lowest a seller will take. The book’s example: best bid 100.08, and best ask 100.10 with four queued sell orders of 200, 400, 1,100 and 100 shares (1,800 in total). The next level, 100.11, queues 900, 700 and 400.',
        'A **match** turns into two executions (fills), one for the buyer and one for the seller. A market buy for 2,700 shares takes all four orders at 100.10 (1,800) and then the first order at 100.11 (900). That is five fills across two price levels. Afterwards 1,100 shares are left at 100.11, which is the new best ask, and the spread is wider.',
      ],
      callouts: [
        callout('key-idea', 'O(1) per queue operation', 'Each price level keeps its orders in a doubly-linked list. New orders go on the tail and each fill takes one order off the head. A map from order ID to order lets a cancel unlink an order without scanning the list. Each of these steps is O(1). Matching a whole order still costs one step per fill and per price level it crosses.', ['f19', 'f20']),
      ],
      whatChanged: ['+ Order book per symbol', 'Price level = linked list of orders'],
      metrics: [
        metric('ask', 'Best ask', '100.10', ['f19']),
        metric('bid', 'Best bid', '100.08', ['f19']),
        metric('after', 'Best ask after 2,700 buy', '100.11', ['f19'], true),
        metric('left', 'Shares left at 100.11', '1,100', ['f19']),
      ],
      facts: ['f7', 'f12', 'f18', 'f19', 'f20', 'f21'],
      scene: scene(
        'The book’s Apple order book: a 2,700-share market buy consumes the 100.10 sell queue and the first order at 100.11.',
        [
          node('buy', 'user', 'Market buy', 0, 4, { tag: '2,700 shares' }),
          engine({ x: 4, y: 4, state: 'active' }),
          node('a11', 'note', 'Ask 100.11', 9, 1, { sub: '900 filled; 1,100 left (700, 400)', state: 'active' }),
          node('a10', 'note', 'Ask 100.10 (best)', 9, 3, { sub: '200, 400, 1,100, 100 → all filled', state: 'failed' }),
          node('b08', 'note', 'Bid 100.08 (best)', 9, 6, { sub: 'buy side untouched' }),
        ],
        [
          edge('bu-me', 'buy', 'me', { active: true }),
          edge('me-a10', 'me', 'a10', { label: 'fill 1,800', active: true }),
          edge('me-a11', 'me', 'a11', { label: 'fill 900', active: true }),
          edge('me-b08', 'me', 'b08'),
        ],
        [packet('bu-me'), packet('me-a10', { delayMs: 900, count: 2 }), packet('me-a11', { delayMs: 1800 })],
        ['request'],
      ),
    }),
    step({
      id: 'sequencer',
      short: 'The sequencer',
      kind: 'technique',
      title: 'Stamp every order with a sequence number',
      body: [
        'The **sequencer** fixes the input order. It stamps every incoming order with a sequence ID before matching, and every outgoing pair of executions too. Inbound and outbound have their own sequences of consecutive numbers, so a gap is easy to spot. The book’s matching code rejects any event that is not the next expected number.',
        'Replay needs two things: the same ordered input, and an engine that always gives the same output for that input. With both, replaying the sequence rebuilds the same trades. The book lists fairness, fast recovery and an exactly-once guarantee as reasons for sequencing. Numbers help with exactly-once, but the engine must also skip duplicates and durably record how far it got. In the high-level design the sequencer also stores these events, much like two Kafka streams. See lesson 36 on time and ordering.',
      ],
      whatChanged: ['+ Inbound sequencer', '+ Outbound sequencer'],
      metrics: [metric('seq', 'Next inbound ID', '#1042')],
      facts: ['f13', 'f14', 'f15', 'f40'],
      scene: scene(
        'The order manager sends orders through an inbound sequencer to the matching engine; executions return through an outbound sequencer. The sequence number is illustrative.',
        [orderMgr({ x: 2, state: 'active' }), node('in', 'queue', 'Inbound sequencer', 6, 2, { state: 'new', badge: '#1041, #1042…' }), node('out', 'queue', 'Outbound sequencer', 6, 6, { state: 'new', badge: 'fills #881…' }), engine({ x: 10, state: 'active' })],
        [edge('om-in', 'om', 'in', { label: 'orders', active: true }), edge('in-me', 'in', 'me', { active: true }), edge('me-out', 'me', 'out', { label: 'executions', active: true }), edge('out-om', 'out', 'om', { active: true })],
        [packet('om-in'), packet('in-me', { delayMs: 900 }), packet('me-out', { style: 'response', delayMs: 1800 }), packet('out-om', { style: 'response', delayMs: 2700 })],
      ),
    }),
    step({
      id: 'three-flows',
      short: 'Three flows',
      kind: 'technique',
      title: 'Only the trading flow is on the critical path',
      body: [
        'The book splits the exchange into three flows. In the **trading flow**, the broker sends the order to the **client gateway** (authentication, validation, rate limiting), then to the **order manager** (risk checks, and does the wallet have the funds?), then through the sequencer to the **matching engine**, and the fills go back. This path must be fast.',
        'The **market data flow** (orders and executions → market data publisher → candlesticks and order books → data service) and the **reporting flow** (orders and executions → reporter → database) are not on the critical path, so they can afford more latency.',
      ],
      callouts: [
        callout('key-idea', 'Keep the gateway thin', 'The gateway sits on the critical path, so it should stay lightweight. The book leaves complicated functions to the matching engine and risk checks.', ['f16']),
      ],
      whatChanged: ['+ Client gateway, order manager', '+ Market data publisher', '+ Reporter'],
      facts: ['f3', 'f10', 'f11', 'f16'],
      scene: scene(
        'The book’s high-level design: orders run left to right and fills come back the same way; market data and reporting branch off asynchronously.',
        allNodes({ gw: { state: 'active' }, om: { state: 'active' }, seq: { state: 'active' }, me: { state: 'active' } }),
        [...tradeEdges({ 'b-g': { active: true }, 'g-o': { active: true }, 'o-s': { active: true }, 's-m': { active: true } }), ...sideEdges()],
        [packet('b-g'), packet('g-o', { delayMs: 500 }), packet('o-s', { delayMs: 1000 }), packet('s-m', { delayMs: 1500 }), packet('s-m', { style: 'response', reverse: true, delayMs: 2400 }), packet('o-s', { style: 'response', reverse: true, delayMs: 2900 }), packet('g-o', { style: 'response', reverse: true, delayMs: 3400 }), packet('b-g', { style: 'response', reverse: true, delayMs: 3900 }), packet('m-p', { style: 'async', delayMs: 2400 }), packet('o-r', { style: 'async', delayMs: 2400 })],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'single-server',
      short: 'One server, no hops',
      kind: 'technique',
      title: 'Put the critical path on one server',
      body: [
        'Latency is the sum of the time spent on every task along the critical path. So remove tasks from it (even logging comes off) and shorten each one, mostly by cutting network and disk access. A time-tested design puts the gateway, order manager, sequencer and matching engine **on a single server**. The book says exchanges have used ideas like this to reach **tens of microseconds**.',
        'Each component runs an **application loop**: one thread pinned to its own CPU core. Only that thread updates the component’s state, so the state needs no locks. The book also assumes the core is given fully to the loop, so it avoids context switches. Pinning alone does not stop the OS from running other work on that core. Components talk over **mmap** on a memory-backed file in /dev/shm, with no disk access, and the book says a message takes under a microsecond. Orders and executions on this path are not stored in a database: trades run in memory, and events are kept for fast recovery and archived after the market closes. /dev/shm is memory, so it does not survive the host failing. That is why the event store is also replicated to other servers.',
      ],
      callouts: [
        callout('good-to-know', 'The cost of pinning', 'Code gets more complicated: engineers have to check how long each task takes, because a slow one blocks everything behind it on that thread.', ['f25']),
      ],
      whatChanged: ['All critical components on one server', 'Pinned single-threaded loops', '+ mmap message bus'],
      metrics: [metric('e2e', 'Critical-path latency', 'tens of µs', ['f24'], true)],
      facts: ['f17', 'f22', 'f24', 'f25', 'f26', 'f32'],
      scene: scene(
        'Order manager, matching engine and market data publisher share one server and exchange messages over an mmap bus.',
        [
          node('srv', 'region', 'One server', 6, 4, { sub: 'no network hops' }),
          node('om1', 'service', 'Order manager', 3, 2, { parent: 'srv', state: 'active', badge: 'CPU 1' }),
          node('me1', 'server', 'Matching engine', 6, 2, { parent: 'srv', state: 'active', badge: 'CPU 2' }),
          node('mdp1', 'worker', 'Market data', 9, 2, { parent: 'srv', badge: 'CPU 3' }),
          node('bus', 'topic', 'mmap bus', 6, 6, { parent: 'srv', state: 'new', sub: '/dev/shm, < 1 µs' }),
        ],
        [
          edge('om-bus', 'om1', 'bus', { active: true, bidirectional: true }),
          edge('me-bus', 'me1', 'bus', { active: true, bidirectional: true }),
          edge('mdp-bus', 'mdp1', 'bus', { bidirectional: true }),
        ],
        [packet('om-bus', { durationMs: 400 }), packet('me-bus', { reverse: true, delayMs: 400, durationMs: 400 }), packet('mdp-bus', { reverse: true, delayMs: 800, durationMs: 400 })],
        ['request'],
      ),
    }),
    step({
      id: 'event-store',
      short: 'Event store + 1 writer',
      kind: 'technique',
      title: 'One event store, one sequencer writing to it',
      body: [
        'Use **event sourcing** (lesson 68). Brokers talk to the exchange in FIX, a vendor-neutral protocol for securities transactions. The gateway turns incoming FIX messages into compact **NewOrderEvents** and hands them to its local ring buffer. The sequencer stamps them and appends them to the mmap event store. The order manager, now a library inside the matching engine, reads each sequenced NewOrderEvent from the store, validates it and sends it to matching. A match produces an **OrderFilledEvent**, which goes back through the sequencer into the store. The market data publisher and reporter subscribe and build their own views.',
        'There is exactly **one sequencer** per event store, acting as the single writer. Several writers would fight over writes and waste time on lock contention. It pulls events from each component’s ring buffer, stamps a sequence ID, and appends them. Backup sequencers can stand by.',
      ],
      callouts: [
        callout('key-idea', 'Same events, same state', 'Every component keeps its own order states. The book says event sourcing makes those states identical and replayable. That holds when each component applies the same events deterministically: two components that have read the same prefix of the log hold the same state.', ['f13', 'f28']),
      ],
      whatChanged: ['+ mmap event store', 'Sequencer = single writer'],
      facts: ['f9', 'f13', 'f27', 'f28', 'f29'],
      scene: scene(
        'The gateway and matching engine hand events to a single sequencer, which appends them to the mmap event store; the matching engine reads sequenced orders back, and other components subscribe.',
        [
          gateway({ x: 1, y: 2, state: 'active' }),
          engine({ x: 1, y: 6, state: 'active', sub: 'embedded order manager' }),
          node('seq1', 'queue', 'Sequencer', 5, 4, { state: 'active', sub: 'single writer' }),
          node('store', 'topic', 'Event store', 8, 4, { state: 'new', sub: 'mmap' }),
          mdp({ x: 11, y: 2 }),
          reporter({ x: 11, y: 6 }),
        ],
        [
          edge('g-s', 'gw', 'seq1', { label: 'NewOrderEvent', active: true }),
          edge('m-s', 'me', 'seq1', { label: 'OrderFilledEvent', active: true }),
          edge('s-st', 'seq1', 'store', { label: 'stamp + append', active: true }),
          edge('st-me', 'store', 'me', { label: 'sequenced order', active: true }),
          edge('st-mdp', 'store', 'mdp', { style: 'async' }),
          edge('st-rep', 'store', 'rep', { style: 'async' }),
        ],
        [packet('g-s'), packet('s-st', { delayMs: 600 }), packet('st-me', { delayMs: 1200 }), packet('m-s', { delayMs: 1800 }), packet('s-st', { delayMs: 2400 }), packet('st-mdp', { style: 'async', delayMs: 3000 }), packet('st-rep', { style: 'async', delayMs: 3000 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'engine-dies',
      short: 'The engine dies',
      kind: 'break',
      title: 'One matching engine is one point of failure',
      body: [
        '99.99% availability leaves only **8.64 seconds** of downtime per day. The book says a failure of the matching engine could be a disaster for the exchange.',
        'Stateless parts like the client gateway are easy: add more servers. But the order manager and matching engine hold state, so a replacement has to have exactly the same state, and quickly.',
      ],
      metrics: [metric('budget', 'Downtime allowed per day', '8.64 s', ['f30'], true)],
      facts: ['f30'],
      scene: scene(
        'The only matching engine fails and orders stop flowing.',
        allNodes({ me: { state: 'failed', badge: 'down' }, seq: { state: 'slow' }, om: { state: 'slow' } }),
        [...tradeEdges({ 's-m': { broken: true, style: 'error' } }), ...sideEdges()],
        [packet('b-g'), packet('g-o', { delayMs: 500 }), packet('o-s', { delayMs: 1000 }), packet('s-m', { style: 'error', delayMs: 1500, dropAt: 0.5 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'hot-warm-raft',
      short: 'Hot-warm + Raft',
      kind: 'technique',
      title: 'Warm standbys replay the same events, and Raft picks a leader',
      body: [
        'Run a **hot** matching engine and a **warm** one. The warm engine processes exactly the same events but sends nothing to the event store. If the hot one goes down, the warm one can take over right away. A restarted instance rebuilds all its state from the event store. Heartbeats help spot a struggling primary.',
        'To survive a whole server or data center going down, replicate the event store from the hot server to warm servers elsewhere, and use **Raft** (lesson 54) to choose the leader. The book’s example has 5 servers, each with its own event store. A majority is ⌊N/2⌋ + 1, so **3** of 5. An event is committed once a majority has stored it. Events still in flight may not be on every server yet. So a new leader should take over only once it holds every committed event, and the old primary must be fenced off so it cannot keep sending fills.',
        'The book’s targets: an RTO of seconds, which requires automatic failover, and an RPO near zero, because losing trades is not acceptable.',
      ],
      callouts: [
        callout('warning', 'What does “down” mean?', 'False alarms cause needless failovers, and the bug that crashed the primary might crash the backup too. The book suggests manual failover at first, automating once you trust it, and chaos engineering to find edge cases.', ['f33']),
      ],
      whatChanged: ['+ Warm matching engine', '+ 5-server Raft cluster'],
      metrics: [
        metric('votes', 'Votes needed of 5', '3', ['f34']),
        metric('rpo', 'Data loss allowed (RPO)', '≈ 0', ['f35'], true),
      ],
      facts: ['f31', 'f32', 'f33', 'f34', 'f35'],
      scene: scene(
        'The book’s five-server Raft cluster: the hot leader replicates events to four warm followers, each with its own event store. An event is committed once 3 of 5 servers hold it.',
        [
          node('hot', 'server', 'Matching engine', 2, 4, { state: 'active', tag: 'hot (leader)' }),
          node('w1', 'replica', 'Warm 1', 7, 1, { tag: 'own event store' }),
          node('w2', 'replica', 'Warm 2', 11, 2, { tag: 'own event store' }),
          node('w3', 'replica', 'Warm 3', 11, 6, { tag: 'own event store' }),
          node('w4', 'replica', 'Warm 4', 7, 7, { tag: 'own event store' }),
        ],
        [
          edge('h-w1', 'hot', 'w1', { style: 'replication', active: true }),
          edge('h-w2', 'hot', 'w2', { style: 'replication', active: true }),
          edge('h-w3', 'hot', 'w3', { style: 'replication', active: true }),
          edge('h-w4', 'hot', 'w4', { style: 'replication', active: true }),
        ],
        [packet('h-w1', { style: 'replication' }), packet('h-w2', { style: 'replication', delayMs: 200 }), packet('h-w3', { style: 'replication', delayMs: 400 }), packet('h-w4', { style: 'replication', delayMs: 600 })],
        ['replication'],
      ),
    }),
    step({
      id: 'fair-market-data',
      short: 'Fair market data',
      kind: 'case',
      title: 'Market data should reach everyone fairly',
      body: [
        'In trading, being faster than everyone else is like seeing the future. If the market data publisher sent updates to subscribers in the order they connected, clients would race to connect first. The book says a regulated exchange should get data to everyone at the same time, and suggests **multicast over reliable UDP**, or a random subscriber order.',
        'Multicast sends one update to the whole group, so no subscriber is always served first. The book notes that equal receipt is only in theory: receivers can still see different arrival times, and a lost UDP datagram has to be retransmitted. A random order does not remove the gap. It only changes who gets the head start.',
        'The publisher rebuilds order books and candlestick charts from the orders and matched results it receives. The candlestick charts live in **ring buffers**: fixed-size, pre-allocated queues with no object creation and no locks. In the book’s figure, each candlestick interval keeps its most recent 100 ticks.',
      ],
      callouts: [
        callout('good-to-know', 'Latency determinism', 'Fast on average is not enough. Each trade should see nearly the same latency. The book measures this at p99 or even p99.99, and suggests HdrHistogram. Look at the whole spread of latencies too, since one percentile can hide a wide range. Spikes like Java stop-the-world garbage collection need investigating. See lesson 6 on tail latency.', ['f36']),
      ],
      whatChanged: ['+ Multicast to subscribers', '+ Ring buffers in the publisher'],
      facts: ['f8', 'f11', 'f36', 'f37', 'f38'],
      scene: scene(
        'The market data publisher multicasts one update to all subscribers; arrival times can still differ slightly.',
        [
          engine({ x: 1, y: 4, state: 'active' }),
          mdp({ x: 5, y: 4, state: 'active', sub: 'books + candle ring buffers' }),
          node('s1', 'client', 'Subscriber 1', 10, 1),
          node('s2', 'client', 'Subscriber 2', 10, 4),
          node('s3', 'client', 'Subscriber 3', 10, 7),
        ],
        [
          edge('m-p', 'me', 'mdp', { label: 'orders, matched results', active: true }),
          edge('p-s1', 'mdp', 's1', { label: 'multicast', style: 'async', active: true }),
          edge('p-s2', 'mdp', 's2', { style: 'async', active: true }),
          edge('p-s3', 'mdp', 's3', { style: 'async', active: true }),
        ],
        [packet('m-p'), packet('p-s1', { style: 'async', delayMs: 900 }), packet('p-s2', { style: 'async', delayMs: 950 }), packet('p-s3', { style: 'async', delayMs: 1000 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'tradeoffs',
      short: 'Trade-offs',
      kind: 'tradeoff',
      title: 'Speed and determinism, paid for with complexity',
      body: [
        '**One big server** removes network hops and can help bring latency down to tens of microseconds, but now you need warm replicas on other servers and Raft to avoid a single point of failure. **Pinned single-threaded loops** avoid locks, because one thread owns the state, and avoid context switches when the core is dedicated to the loop. But the code is harder to write because any slow task blocks the loop.',
        '**Kafka** could serve as the event store if there were no strict latency requirement. The book swaps it for mmap because Kafka’s latency is not low or predictable enough. Some exchanges indeed run everything on a single gigantic server, or even one process, while many crypto exchanges run on the cloud.',
      ],
      facts: ['f15', 'f24', 'f25', 'f31', 'f32', 'f34', 'f39'],
      scene: scene(
        'The single-server design is fast, and warm replicas on other servers keep it available.',
        [
          node('main', 'server', 'Main server', 3, 4, { state: 'active', sub: 'all critical components' }),
          node('warm', 'replica', 'Warm server', 9, 4, { sub: 'replicated event store' }),
        ],
        [edge('m-w', 'main', 'warm', { label: 'replicate events', style: 'replication', active: true })],
        [packet('m-w', { style: 'replication', count: 2 })],
        ['replication'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Recap: deterministic matching on a short path',
      body: [
        'The order book keeps each price level as a queue, so adding, cancelling and taking one fill are each O(1). The sequencer gives every order and fill a number, which fixes the input order and exposes gaps. With a deterministic engine, replaying that sequence rebuilds the same trades.',
        'The critical path is gateway → order manager → sequencer → matching engine and back, squeezed onto one server with pinned loops and an mmap event store. Warm replicas on other servers and Raft handle failover. Market data and reporting consume orders and fills off the critical path.',
      ],
      whatChanged: ['Order book', 'Sequencer', 'Single-server critical path', 'Hot-warm + Raft'],
      facts: ['f10', 'f11', 'f13', 'f14', 'f20', 'f24', 'f25', 'f26', 'f31', 'f34'],
      scene: scene(
        'The full exchange: the trading flow on the critical path, with market data and reporting off to the side.',
        allNodes({ gw: { state: 'active' }, om: { state: 'active' }, seq: { state: 'active' }, me: { state: 'active' }, mdp: { state: 'active' } }),
        [...tradeEdges({ 'b-g': { active: true }, 'g-o': { active: true }, 'o-s': { active: true }, 's-m': { active: true } }), ...sideEdges({ 'm-p': { active: true } })],
        [packet('b-g'), packet('g-o', { delayMs: 400 }), packet('o-s', { delayMs: 800 }), packet('s-m', { delayMs: 1200 }), packet('s-m', { style: 'response', reverse: true, delayMs: 1800 }), packet('o-s', { style: 'response', reverse: true, delayMs: 2200 }), packet('g-o', { style: 'response', reverse: true, delayMs: 2600 }), packet('b-g', { style: 'response', reverse: true, delayMs: 3000 }), packet('m-p', { style: 'async', delayMs: 2000 })],
        ['request', 'response', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'An exchange must match orders in a fair, repeatable order, and do it with low and stable latency.',
      'Recovery after a crash only works if replaying the same orders gives exactly the same trades.',
    ],
    when: [
      'Matching engines, order books and any system where order of arrival decides the outcome.',
      'When the p99 latency matters more than average throughput.',
    ],
    whenNot: [
      'If there is no strict latency requirement, the book notes Kafka could serve as the event store instead of a custom mmap bus.',
      'Market data and reporting flows are not on the critical path and have different latency requirements, so they do not need the trading flow’s optimizations.',
    ],
    how: [
      'Keep an order book per symbol with price levels as doubly-linked lists and an order-ID map, so each add, cancel or single fill is O(1).',
      'Stamp every order and execution with sequence IDs to fix the input order and expose gaps, and keep the matching engine deterministic so replay gives the same trades.',
      'Shrink the critical path to gateway → order manager → sequencer → matching engine, ideally on one server over mmap.',
      'Run warm replicas on other servers fed by the same events, use Raft to elect a leader, and promote only a replica that has every committed event, with the old primary fenced off.',
    ],
    tradeoffs: [
      'One server removes network hops but needs replicas and failover to avoid a single point of failure.',
      'One thread per dedicated core avoids locks and context switches but makes code harder, since a slow task blocks the loop.',
      'Automatic failover meets a seconds-level RTO, but false alarms and shared bugs can make failover itself risky.',
    ],
    facts: ['f11', 'f13', 'f14', 'f15', 'f20', 'f22', 'f24', 'f25', 'f31', 'f32', 'f33', 'f34', 'f35', 'f36'],
  },
  quiz: [
    {
      q: 'Why does the exchange stamp every incoming order with a sequence ID before matching?',
      options: [
        'To compress orders before they reach the engine',
        'So the engine sees orders in one fixed order, which a deterministic engine can replay to the same executions',
        'So orders can be stored in a relational database',
        'To let several sequencers write to the event store in parallel',
      ],
      answer: 1,
      explain: 'Sequencing fixes one input order and makes gaps visible. Because the engine is also deterministic, the same input sequence yields the same executions, which supports fairness, replay and recovery.',
      facts: ['f13', 'f14', 'f40'],
    },
    {
      q: 'The sell book holds orders of 200, 400, 1,100 and 100 shares at 100.10, then 900, 700 and 400 at 100.11. The best bid is 100.08. A market buy for 2,700 shares arrives. What is the best ask afterwards?',
      options: ['100.08', '100.10', '100.11', '100.13'],
      answer: 2,
      explain: 'The order takes all 1,800 shares at 100.10 and the first 900-share order at 100.11. The 700 and 400 orders (1,100 shares) are left at 100.11, so the best ask moves up to 100.11 and the spread widens.',
      facts: ['f19'],
    },
    {
      q: 'Why does the event store have exactly one sequencer?',
      options: [
        'Raft only allows one writer per cluster',
        'Multiple sequencers would fight to write and waste time on lock contention',
        'Sequence IDs must be random',
        'The reporter can only read from one source',
      ],
      answer: 1,
      explain: 'A single writer avoids contention; backup sequencers can stand by for high availability.',
      facts: ['f29'],
    },
  ],
  sources: [
    { id: 'f1', claim: "The basic function of an exchange is to match buyers and sellers efficiently; the book says NYSE trades billions of matches per day and HKEX about 200 billion shares per day.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f2', claim: "In the book's interview the exchange trades only stocks, supports placing and canceling limit orders during normal trading hours, lets clients see matched trades and the order book in real time, serves at least tens of thousands of concurrent users and at least 100 symbols, and handles billions of orders per day.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f3', claim: "The book's exchange runs simple risk checks (for example a user can trade at most 1 million shares of Apple a day) and checks the wallet: users need sufficient funds, and funds for an order waiting in the order book are withheld to prevent overspending.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f4', claim: "The book's non-functional requirements are at least 99.99% availability, fault tolerance with fast recovery, millisecond-level round-trip latency with a particular focus on the 99th percentile, and security including KYC checks and DDoS protection for public resources.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f5', claim: "The book's estimate: 100 symbols and 1 billion orders a day over NYSE's 6.5 trading hours gives about 43,000 QPS on average, and peak QPS of 5 × QPS = 215,000, since volume is much higher just after the open and before the close.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f6', claim: "A limit order is a buy or sell order with a fixed price that might not match immediately or might only partly match; the book describes a market order as having no price and executing immediately at the prevailing price, sacrificing cost in order to guarantee execution.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f7', claim: "L1 market data shows the best bid (highest price a buyer will pay) and best ask (lowest price a seller will accept) with quantities; L2 adds more price levels, with one total quantity per level (Figure 3 shows 1,800 at 100.10); L3 shows the queued quantity at each price level, and Figure 4 lists each queued order separately (200, 400, 1,100 and 100 at 100.10).", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f8', claim: "A candlestick shows the open, close, high and low price for a time interval, commonly one minute, five minutes, one hour, one day, one week or one month.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f9', claim: "Most retail clients trade through a broker such as Charles Schwab or Robinhood; FIX (Financial Information eXchange), created in 1991, is a vendor-neutral protocol for exchanging securities transaction information.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f10', claim: "In the book's trading flow, a broker sends the order to the client gateway (input validation, rate limiting, authentication, normalization), the order manager runs risk checks and verifies wallet funds, the matching engine matches it, and executions return to the client; this flow (steps 1 to 14) is the critical path with strict latency requirements.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f11', claim: "In the market data flow, the matching engine streams executions to the market data publisher, which builds candlestick charts and order books from the stream of executions and orders (Figures 10 and 24 label the input 'orders, matched results') and sends them to the data service that brokers read; the reporter collects fields from orders and executions and writes consolidated records to a database; neither flow is on the critical path.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f12', claim: "The matching engine (also called the cross engine) keeps an order book per symbol, matches buy and sell orders, and distributes the execution stream as market data; a match produces two executions (fills), one for the buy side and one for the sell side.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f13', claim: "The book says a highly available matching engine must be deterministic: given the same sequence of orders as input, it must produce the same sequence of executions when replayed, and this determinism is a foundation of high availability.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f14', claim: "The sequencer stamps every incoming order and every outgoing pair of executions with sequence IDs, using separate inbound and outbound sequences of consecutive numbers so missing numbers are easy to detect; the reasons the book lists are timeliness and fairness, fast recovery and replay, and an exactly-once guarantee.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f15', claim: "In the high-level design the sequencer also acts as a message queue and event store for orders and executions, similar to two Kafka streams, and the book says Kafka could have been used if its latency were lower and more predictable.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f16', claim: "The client gateway is on the critical path and should stay lightweight; the book's guideline is to leave complicated functions to the matching engine and risk checks; market makers need very low latency, and a colocation engine runs on servers rented by the broker in the exchange's data center.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f17', claim: "On the critical trading path, orders and executions are not stored in a database; trades execute in memory, with hard disk or shared memory used to persist and share orders and executions, which are stored in the sequencer for fast recovery and archived after the market closes.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f18', claim: "An order book is a list of buy and sell orders for a security organized by price level; it needs constant-time lookup, fast add/cancel/execute (preferably O(1)), fast replace, a best bid/ask query, and iteration over price levels.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f19', claim: "In the book's example (Figure 13) the sell book holds orders of 200, 400, 1,100 and 100 shares at the best ask of 100.10 (1,800 in total) and 900, 700 and 400 at 100.11, and the best bid is 100.08; a market buy order for 2,700 Apple shares fills all four orders at 100.10 and the first order (900) at 100.11, after which the best ask rises to 100.11 and the bid/ask spread widens.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f20', claim: "To make add, match and cancel O(1), each price level holds orders in a doubly-linked list (placing adds an order at the tail, matching deletes an order from the head), and a map from order ID to order lets a cancel find and unlink the order without scanning the list; Figure 14 shows each of these as one operation on a price level's list.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f21', claim: "The book's matching pseudocode uses FIFO: the first order at a price level is matched first; other algorithms exist, such as FIFO with a Lead Market Maker allocation, and they are commonly used in futures trading.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f22', claim: "The book says latency is the sum of execution times along the critical path (gateway, order manager, sequencer, matching engine), and can be cut by removing tasks from that path (even logging is removed) or by shortening each task, mainly by reducing network and disk use.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f23', claim: "With critical-path components on separate servers, the book estimates a network round trip at about 500 microseconds, network latency adding up to single-digit milliseconds, disk access in the sequencer in tens of milliseconds, and total end-to-end latency of tens of milliseconds.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f24', claim: "The book says exchanges over time cut critical-path latency to tens of microseconds, mostly by reducing network and disk access, and that a time-tested design puts everything on one server, where components talk through mmap as an event store.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f25', claim: "Each application loop is single-threaded and pinned to a fixed CPU core; the book says this gives no context switch because the core is fully allocated to that loop, and no locks or lock contention because only one thread updates the state, both of which help a low 99th percentile latency; the trade-off is more complicated code, because a long task can block later ones.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f26', claim: "mmap over a file in /dev/shm (a memory-backed file system) shares memory between processes without any disk access, and the book says sending a message on this mmap bus takes under a microsecond.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f27', claim: "In the book's event-sourcing design, the gateway turns FIX into FIX over Simple Binary Encoding and sends each order as a NewOrderEvent via the event store client; the order manager embedded in the matching engine receives the NewOrderEvent from the event store, validates it and sends it to the matching core, a match sends an OrderFilledEvent to the event store, and other components such as the market data publisher and reporter subscribe to the store.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f28', claim: "In that design the order manager becomes a library embedded in several components, which keep their own order states that event sourcing guarantees are identical and replayable.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f29', claim: "There is one sequencer per event store, as a single writer, because several sequencers would fight over writes and waste time on lock contention; it pulls events from each component's local ring buffer, stamps a sequence ID and writes them to the event store, and backup sequencers can be kept for high availability.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f30', claim: "The book says 99.99% availability allows only 8.64 seconds of downtime per day; stateless services like the client gateway scale horizontally, while stateful ones like the order manager and matching engine need state copied across replicas.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f31', claim: "In the hot-warm design, the warm matching engine processes the exact same events as the hot one but sends nothing to the event store, and can take over immediately if the primary goes down; a restarted warm instance recovers all state from the event store; heartbeats help detect problems in the primary.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f32', claim: "Hot-warm on one server is not enough, so the book extends it across machines or data centers, replicating the whole event store from the hot server to warm replicas, for example with reliable UDP.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f33', claim: "The book warns that failure detection can raise false alarms, and that a bug that crashes the primary could also crash the backup after failover; it suggests failing over manually at first and automating only after gaining confidence, with chaos engineering to surface edge cases.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f34', claim: "The book uses Raft for leader election: Figure 21 shows five servers, each with its own mmap event store, with the leader sending new events to followers over AppendEntries RPCs; the minimum votes needed is N/2 + 1 = 3, followers that miss heartbeats start an election, and the book says Raft keeps many copies of the data and reaches state consensus, so a new leader should be able to function immediately.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f35', claim: "The book says a stock exchange needs a second-level RTO (recovery time objective), which requires automatic failover, and a near-zero RPO (recovery point objective), because data loss is not acceptable.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f36', claim: "Latency determinism means nearly the same latency for every trade, measured by the 99th or even 99.99th percentile; large latency fluctuations, such as Java Stop-the-World garbage collection, should be investigated.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f37', claim: "To be fair, a regulated exchange should ensure all receivers get market data at the same time; if subscribers were served in connection order, clients would race to connect first, so the book suggests multicast over reliable UDP or a random subscriber order; multicast receivers in theory get data at the same time, but UDP datagrams might not reach every receiver and need retransmission.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f38', claim: "The market data publisher uses ring buffers, fixed-size pre-allocated queues with no object creation and lock-free access, and in the book's figure a ring buffer holds the recent 100 ticks for each candlestick interval.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f39', claim: "The book's wrap-up says some exchanges indeed put everything on a single gigantic server or even one process, while many crypto exchanges run on cloud infrastructure.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
    { id: 'f40', claim: "The book's matching pseudocode first checks that an order event's sequence ID equals the next expected sequence, and otherwise returns an OUT_OF_ORDER error.", cite: "SDI2 p.29 (ch29 Stock Exchange)" },
  ],
}

export default lesson
