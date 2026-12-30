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

// Layout follows the book's high-level design (SDI2 ch22, Figures 3, 4, 11, 28): log watcher → queue → aggregation → queue → DB writer → DBs → query service.
const logs = (extra: Partial<DNode> = {}) => node('logs', 'server', 'Log watcher', 1, 4, { sub: 'click logs', state: 'active', ...extra })
const q1 = (extra: Partial<DNode> = {}) => node('q1', 'queue', 'Click queue', 3, 4, extra)
const agg = (extra: Partial<DNode> = {}) => node('agg', 'worker', 'Aggregation', 6, 4, { sub: 'every minute', ...extra })
const q2 = (extra: Partial<DNode> = {}) => node('q2', 'queue', 'Result queue', 9, 4, extra)
const aggdb = (extra: Partial<DNode> = {}) => node('aggdb', 'database', 'Aggregates DB', 11, 6, extra)
const rawdb = (extra: Partial<DNode> = {}) => node('rawdb', 'database', 'Raw clicks DB', 3, 7, extra)
const dash = (extra: Partial<DNode> = {}) => node('dash', 'client', 'Dashboard', 11, 1, { sub: 'query service', ...extra })

const lesson: Lesson = {
  num: 109,
  slug: 'ad-click-event-aggregation',
  title: 'Ad click event aggregation',
  summary: 'Count a billion ad clicks a day, correctly enough to bill on: a decoupled streaming pipeline, MapReduce-style aggregation, event-time windows with watermarks, and exactly-once with reconciliation.',
  level: 'Advanced',
  minutes: 16,
  prereqs: ['stream-processing', 'lambda-vs-kappa', 'bloom-filters-sketches', 'delivery-guarantees'],
  learn: [
    'Keep raw and aggregated data, for different jobs',
    'Decouple the pipeline with two queues',
    'Map → Aggregate → Reduce for counts and top N',
    'Event time, tumbling and overlapping windows, watermarks',
    'Exactly-once, snapshots and reconciliation',
  ],
  steps: [
    step({
      id: 'scope',
      short: 'Scope the problem',
      kind: 'problem',
      title: 'Count clicks, then bill on the counts',
      body: [
        'Aggregated click data affects how much advertisers pay, and click-through and conversion rates are built on it too. The counts feed billing and reporting, and they can also inform real-time bidding (RTB) decisions. So they must be **correct**, not just fast.',
        'In the book’s scope: 1 billion clicks per day across 2 million ads, growing 30% a year. The system must answer “clicks for ad X in the last M minutes” and “top 100 ads in the last minute”, with filters by country, IP, or user. A few minutes of delay is fine. Late and duplicate events must be handled.',
      ],
      callouts: [
        callout('good-to-know', 'Not the bidding path', 'Real-time bidding (the auction that picks which ad to show) usually finishes in under a second. Click aggregation runs beside it, not inside it: its results are mainly used for billing and reporting, so a few minutes of end-to-end latency is acceptable.', ['f4']),
      ],
      metrics: [
        metric('avg', 'Avg clicks/s (book est.)', '10,000', ['f5']),
        metric('peak', 'Peak clicks/s (book est.)', '50,000', ['f5'], true),
        metric('store', 'Raw storage (book est.)', '100 GB/day', ['f5']),
      ],
      facts: ['f1', 'f2', 'f3', 'f4', 'f5'],
      scene: scene(
        'Click logs from app servers must become per-ad counts and top-ad lists on a dashboard. 1 B clicks/day is the book’s scope.',
        [logs({ badge: '1 B clicks/day' }), dash({ x: 10, y: 4, sub: 'counts, top 100' })],
        [edge('l-d', 'logs', 'dash', { style: 'async', label: 'per-ad counts?' })],
        [packet('l-d', { style: 'async', count: 3 })],
        ['async'],
      ),
    }),
    step({
      id: 'sync-pipeline',
      short: 'One synchronous chain',
      kind: 'naive',
      title: 'First try: watcher → aggregator → database, in one call chain',
      body: [
        'A log watcher pushes each click straight to an aggregation service. Every minute it works out each ad’s click count and the top 100 most clicked ads, and writes both to a database. A query service behind the dashboard reads from there.',
        'It is short and easy to follow, and on a quiet day it works.',
      ],
      whatChanged: ['+ Aggregation service', '+ Database', 'Direct, synchronous calls'],
      facts: ['f27', 'f9'],
      scene: scene(
        'The log watcher pushes clicks directly to the aggregation service, which writes straight to the database.',
        [logs(), agg({ x: 5, state: 'active' }), node('db', 'database', 'Database', 9, 4), dash()],
        [edge('l-a', 'logs', 'agg', { label: 'push', active: true }), edge('a-db', 'agg', 'db', { active: true, label: 'counts + top 100' }), edge('d-db', 'dash', 'db', { label: 'query' })],
        [packet('l-a', { count: 2 }), packet('a-db', { delayMs: 1200 })],
      ),
    }),
    step({
      id: 'sync-breaks',
      short: 'Surge breaks the chain',
      kind: 'break',
      title: 'A traffic spike takes the whole chain down',
      body: [
        'Producer and consumer capacity are not always equal. When clicks surge far beyond what the aggregator can handle, it can run out of memory or shut down unexpectedly.',
        'Because the chain is synchronous, one component going down stops the whole system: aggregation pauses and the dashboard stops getting new counts. Worse, nothing holds the clicks durably in between. If the watcher moves past clicks it could not hand off, and there is no way to replay them, those clicks can be lost, and lost clicks mean wrong bills.',
      ],
      facts: ['f9'],
      scene: scene(
        'A spike of clicks overloads the aggregation service and it goes down, so aggregation pauses and the dashboard goes stale. With no durable handoff or replay, clicks the watcher has already moved past can be dropped.',
        [logs({ badge: 'traffic spike' }), agg({ x: 5, state: 'failed', badge: 'out of memory' }), node('db', 'database', 'Database', 9, 4, { state: 'dimmed', badge: 'no new counts' }), dash({ state: 'dimmed' })],
        [edge('l-a', 'logs', 'agg', { style: 'error', active: true, label: 'no durable handoff' }), edge('a-db', 'agg', 'db', { broken: true }), edge('d-db', 'dash', 'db', { label: 'stale' })],
        [packet('l-a', { style: 'error', count: 4, dropAt: 0.8 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'two-queues',
      short: 'Two queues, two stores',
      kind: 'technique',
      title: 'Decouple with queues, keep raw and aggregated data',
      body: [
        'Put a message queue such as Kafka **before** the aggregator so producers and consumers are decoupled and can scale independently. Put a second queue **after** it. The book says this second queue is needed for end-to-end exactly-once, and draws an “atomic commit” box around the click queue, the aggregator and the result queue: the aggregator publishes its results and records how far it has read (its offset) as one unit. Database writers drain both queues from outside that box, so they should read only committed results and make their writes idempotent, for example by storing the offset with each row, so a retry cannot count twice.',
        'Store **both** kinds of data. Raw clicks are the backup for debugging and recalculation, and old ones can move to cold storage. Aggregated counts are the active data that dashboards query. The raw side is write-heavy, so a write-optimized store such as Cassandra fits.',
      ],
      callouts: [
        callout('key-idea', 'Raw is truth, aggregates are speed', 'Aggregates are smaller and fast but lose detail (10 rows become 1). Raw data is huge and slow to query but lets you recompute after a bug.', ['f7']),
      ],
      whatChanged: ['+ Click queue', '+ Result queue', '+ Raw DB and aggregates DB'],
      facts: ['f7', 'f8', 'f9', 'f10', 'f11', 'f28', 'f29'],
      scene: scene(
        'Clicks flow into the click queue; one writer stores raw events, the aggregator reads the same queue and publishes per-minute results to a second queue. The atomic commit covers the aggregator’s output and offset; the writer into the aggregates database sits outside it.',
        [logs(), q1({ state: 'new' }), rawdb(), agg({ state: 'active' }), q2({ state: 'new' }), aggdb(), dash()],
        [
          edge('l-q1', 'logs', 'q1', { active: true }),
          edge('q1-raw', 'q1', 'rawdb', { style: 'async', label: 'raw writer' }),
          edge('q1-a', 'q1', 'agg', { active: true }),
          edge('a-q2', 'agg', 'q2', { active: true, label: 'counts + top N' }),
          edge('q2-db', 'q2', 'aggdb', { style: 'async', label: 'idempotent writer' }),
          edge('d-db', 'dash', 'aggdb'),
        ],
        [packet('l-q1', { count: 2 }), packet('q1-raw', { style: 'async', delayMs: 900 }), packet('q1-a', { delayMs: 900 }), packet('a-q2', { delayMs: 1800 }), packet('q2-db', { style: 'async', delayMs: 2700 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'mapreduce',
      short: 'Map, aggregate, reduce',
      kind: 'technique',
      title: 'Inside the aggregator: Map → Aggregate → Reduce',
      body: [
        'Model the work as a small graph of nodes. A **Map** node cleans events and routes them by ad_id, for example ad_id % 3, so every click for one ad reaches the same **Aggregate** node. That node counts clicks per ad in memory every minute.',
        'For **top N**, each Aggregate node keeps a heap of its own top ads, and a **Reduce** node merges those short lists. In the book’s top-3 example, it merges 9 candidates down to the final 3: ad3, ad1 and ad2.',
        'Merging short lists is safe only because each ad lives on exactly one node, so every count in a list is that ad’s **complete** count for the whole window being asked about. If you merged per-minute winners to answer “top ads over 3 minutes”, or merged a hot ad’s partial counts as if they were totals, an ad that is never a local winner but wins overall could go missing.',
      ],
      callouts: [
        callout('good-to-know', 'Filters as dimensions', 'To answer “clicks in the USA only”, also pre-aggregate by chosen filter fields such as country, so filtered reads are just lookups. The book calls this the star schema, and the filter fields dimensions. The cost is more buckets and records as filter criteria grow, and storing combinations of dimensions can multiply them.', ['f14']),
      ],
      whatChanged: ['+ Map node (route by ad_id)', '+ Aggregate nodes (per-minute counts, heaps)', '+ Reduce node (merge top N)'],
      facts: ['f12', 'f13', 'f14'],
      scene: scene(
        'A Map node routes clicks by ad_id to three Aggregate nodes; a Reduce node merges their top-3 lists. The ads and counts follow the book’s Figure 9 example.',
        [
          node('map', 'worker', 'Map', 2, 4, { state: 'active', sub: 'ad_id % 3' }),
          node('a0', 'worker', 'Aggregate 1', 6, 1, { state: 'active', sub: 'ad3, 6, 9, 12, 15', badge: 'ad3:12 ad6:5 ad9:3' }),
          node('a1', 'worker', 'Aggregate 2', 6, 4, { state: 'active', sub: 'ad1, 4, 7, 10, 13', badge: 'ad1:9 ad4:4 ad7:3' }),
          node('a2', 'worker', 'Aggregate 3', 6, 7, { state: 'active', sub: 'ad2, 5, 8, 11, 14', badge: 'ad2:8 ad5:4 ad8:3' }),
          node('red', 'worker', 'Reduce', 10, 4, { state: 'new', badge: 'top 3: ad3, ad1, ad2' }),
        ],
        [
          edge('m-a0', 'map', 'a0', { active: true }),
          edge('m-a1', 'map', 'a1', { active: true }),
          edge('m-a2', 'map', 'a2', { active: true }),
          edge('a0-r', 'a0', 'red', { active: true }),
          edge('a1-r', 'a1', 'red', { active: true }),
          edge('a2-r', 'a2', 'red', { active: true }),
        ],
        [packet('m-a0'), packet('m-a1', { delayMs: 200 }), packet('m-a2', { delayMs: 400 }), packet('a0-r', { delayMs: 1200 }), packet('a1-r', { delayMs: 1400 }), packet('a2-r', { delayMs: 1600 })],
        ['request'],
      ),
      metrics: [metric('candidates', 'Reduce input → output (book)', '9 → 3', ['f13'], true)],
    }),
    step({
      id: 'late-events',
      short: 'Late clicks',
      kind: 'break',
      title: 'Which minute does a late click belong to?',
      body: [
        'Every click has two times: **event time**, when the user clicked, and **processing time**, when the aggregator sees it. Network delays and the queue can push them far apart. The book’s figure shows one event arriving 5 hours late.',
        'Count by processing time and a late click lands in the wrong minute. Count by event time and you must decide how long to wait for stragglers. Event time is more accurate but trusts client clocks, which can be wrong or faked. Because billing needs accuracy, the book picks event time.',
      ],
      facts: ['f17'],
      scene: scene(
        'A click made in minute 1 reaches the aggregator after minute 1’s window has already closed. The timestamps are illustrative.',
        [
          node('phone', 'mobile', 'Click at 00:00:58', 1, 4, { state: 'active', tag: 'event time' }),
          q1({ x: 5 }),
          node('w1', 'worker', 'Minute 1 window', 9, 2, { state: 'dimmed', badge: 'closed' }),
          node('w2', 'worker', 'Minute 2 window', 9, 6, { state: 'active', badge: 'wrong bucket?' }),
        ],
        [
          edge('p-q', 'phone', 'q1', { active: true, label: 'network delay' }),
          edge('q-w1', 'q1', 'w1', { broken: true, style: 'error' }),
          edge('q-w2', 'q1', 'w2', { active: true }),
        ],
        [packet('p-q', { durationMs: 2000 }), packet('q-w1', { style: 'error', delayMs: 2000, dropAt: 0.7 }), packet('q-w2', { delayMs: 2000 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'windows-watermark',
      short: 'Windows + watermark',
      kind: 'technique',
      title: 'Event-time windows, and how long to wait for stragglers',
      body: [
        'Use a **tumbling window**, back-to-back 1-minute buckets that never overlap, for per-ad counts. For “top N ads in the last M minutes”, the book uses a 3-minute window recomputed every minute and calls it a sliding window. Under the four window types the book lists, a fixed-length window that moves forward one minute at a time is a **hopping window**. Lesson 66 covers windows in depth.',
        'A **watermark** tracks how far event time has got: it is the signal that clicks older than some time are no longer expected, so a window can be closed. The book’s example waits an extra 15 seconds (adjustable) before closing each minute. Treat that as a lateness policy. The bucket boundaries do not move: a click at 00:00:58 still belongs to minute 1. Minute 1 is just finished later.',
        'Waiting longer catches more stragglers but delays every result. Waiting less is faster but less accurate. Clicks that are very late are left for the end-of-day reconciliation.',
      ],
      metrics: [
        metric('wm', 'Extra wait before closing (book example)', '+15 s', ['f18'], true),
        metric('ready', 'Minute 1 result ready at (illustrative)', '00:01:15, not 00:01:00'),
      ],
      whatChanged: ['+ Event-time tumbling windows', '+ Hopping window for top N', '+ Watermark and lateness wait'],
      facts: ['f18', 'f19', 'f31', 'f32'],
      scene: scene(
        'Minute 1’s bucket still ends at 00:01:00 in event time. The aggregator waits an extra 15 seconds (the book’s example value) before closing it, so the click that arrives at 00:01:07 is counted in minute 1, and minute 1’s result comes out 15 seconds later. The timestamps are illustrative.',
        [
          node('phone', 'mobile', 'Click at 00:00:58', 1, 4, { state: 'active', tag: 'event time' }),
          q1({ x: 5 }),
          node('w1', 'worker', 'Minute 1 window', 9, 2, { state: 'active', sub: '00:00–00:01', badge: 'closes after +15 s wait' }),
          node('w2', 'worker', 'Minute 2 window', 9, 6, { sub: '00:01–00:02' }),
          node('wm', 'note', 'Watermark', 5, 1, { sub: 'event-time progress' }),
        ],
        [
          edge('p-q', 'phone', 'q1', { active: true }),
          edge('q-w1', 'q1', 'w1', { active: true, label: 'arrives at 00:01:07' }),
          edge('q-w2', 'q1', 'w2'),
          edge('wm-w1', 'wm', 'w1', { style: 'async', label: 'close minute 1' }),
        ],
        [packet('p-q', { durationMs: 2000 }), packet('q-w1', { delayMs: 2000 }), packet('wm-w1', { style: 'async', delayMs: 3200 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'exactly-once',
      short: 'Exactly-once offsets',
      kind: 'technique',
      title: 'Why “at least once” isn’t good enough here',
      body: [
        'At-least once is usually fine when a few duplicates are acceptable. Here, a few percent off could mean millions of dollars in billing errors, so the book asks for **exactly once**.',
        'Where do duplicates come from? The aggregator sends minute results downstream, then crashes before saving its new upstream offset. Its replacement re-reads from the old offset and counts those clicks again. Saving the offset first has the opposite problem: a crash before sending loses the clicks. The book’s fix is to wrap “send result, save offset, get ack” in **one distributed transaction**, so they succeed or fail together.',
        'Be clear about where that transaction ends. It covers the aggregator’s output and its offset, nothing more. In practice that means committing the results to the result queue and the new offset together, and having downstream readers see only committed results. An ordinary file write to HDFS or S3 cannot join a Kafka transaction on its own. Everything after the queue, such as the database writer and billing, needs its own protection: idempotent writes (store the offset with each row) or a transaction that every system involved supports.',
      ],
      callouts: [
        callout('warning', 'Duplicates from clients too', 'Clients can resend the same click, and exactly-once offsets do not catch that: the resend is a new message at a new offset. Give each click a stable event ID and drop IDs you have already seen. Malicious repeats are best handled by a separate fraud or risk-control component.', ['f21', 'f30']),
      ],
      whatChanged: ['+ Offset store (HDFS / S3)', '+ Distributed transaction around send + save', '+ Idempotent or transactional writes downstream'],
      facts: ['f20', 'f21', 'f22', 'f28', 'f29', 'f30', 'f34'],
      scene: scene(
        'The aggregator sends its result downstream and saves its offset inside one transaction, so a crash between those steps cannot double-count or drop events. The transaction ends at the result queue; whatever reads from it must be idempotent too. Offsets 100 and 110 follow the book’s example.',
        [
          q1({ x: 1, sub: 'upstream' }),
          agg({ x: 5, state: 'active', badge: 'events 100–110' }),
          node('off', 'storage', 'Offset store', 5, 7, { sub: 'HDFS / S3' }),
          q2({ x: 10, sub: 'downstream' }),
          node('tx', 'note', 'One transaction', 8, 1, { sub: 'send + save + ack' }),
          node('wr', 'worker', 'DB writer', 10, 7, { sub: 'outside the transaction', badge: 'idempotent' }),
        ],
        [
          edge('q1-a', 'q1', 'agg', { label: 'from offset 100', active: true }),
          edge('a-q2', 'agg', 'q2', { label: '① send result', active: true }),
          edge('a-off', 'agg', 'off', { label: '② save offset 110', active: true }),
          edge('q2-a', 'q2', 'agg', { style: 'response', label: '③ ack' }),
          edge('q2-wr', 'q2', 'wr', { style: 'async', label: 'committed results only' }),
        ],
        [packet('q1-a'), packet('a-q2', { delayMs: 900 }), packet('a-off', { delayMs: 1300 }), packet('q2-a', { style: 'response', delayMs: 1800 })],
      ),
    }),
    step({
      id: 'scale-hotspot',
      short: 'Scale and hot ads',
      kind: 'case',
      title: 'Growth and the one ad everyone clicks',
      body: [
        'Each part scales on its own. Partition Kafka by ad_id, and pre-allocate enough partitions, because changing the count can move an ad to a different partition. Add consumers carefully: rebalancing hundreds of them can take minutes, so do it off-peak.',
        'Some ads get far more clicks than others, and the node that owns one becomes a **hotspot**. In the book’s example, an aggregation node that can handle 100 events receives 300 for one ad. It asks a resource manager for two more nodes and splits the events into three groups of 100. The three partial counts are merged first and the merged result is written back to the original node. Only then does that ad’s single, complete count go on to the main Reduce node, so the final top-N merge never sees half-counted ads.',
      ],
      metrics: [metric('hot', 'Hot ad events / node cap (book)', '300 / 100', ['f24'], true)],
      facts: ['f23', 'f24'],
      scene: scene(
        'An overloaded aggregation node gets two extra nodes from the resource manager and splits a hot ad’s 300 events into three groups of 100. A local reduce merges the three partial counts and writes the result back to the original node, which then sends one complete count to the main Reduce node, as in the book’s Figure 25.',
        [
          node('map', 'worker', 'Map', 1, 4, { state: 'active' }),
          node('hot', 'worker', 'Aggregate', 4, 4, { state: 'slow', badge: 'ad1: 300 events', sub: 'keeps 100' }),
          node('rm', 'service', 'Resource manager', 4, 1),
          node('x1', 'worker', 'Extra node', 7, 2, { state: 'new', sub: '100 events' }),
          node('x2', 'worker', 'Extra node', 7, 6, { state: 'new', sub: '100 events' }),
          node('lr', 'worker', 'Local reduce', 10, 1, { state: 'new', sub: 'merge 3 partials' }),
          node('red', 'worker', 'Reduce', 11, 6, { sub: 'final top N' }),
        ],
        [
          edge('m-h', 'map', 'hot', { active: true }),
          edge('h-rm', 'hot', 'rm', { label: 'need help', style: 'async' }),
          edge('h-x1', 'hot', 'x1', { active: true, label: 'split' }),
          edge('h-x2', 'hot', 'x2', { active: true }),
          edge('h-lr', 'hot', 'lr', { style: 'response' }),
          edge('x1-lr', 'x1', 'lr', { style: 'response' }),
          edge('x2-lr', 'x2', 'lr', { style: 'response' }),
          edge('lr-h', 'lr', 'hot', { style: 'response', label: 'written back' }),
          edge('h-r', 'hot', 'red', { label: 'ad1: one count' }),
        ],
        [packet('m-h', { count: 3 }), packet('h-rm', { style: 'async', delayMs: 600 }), packet('h-x1', { delayMs: 1200 }), packet('h-x2', { delayMs: 1200 }), packet('x1-lr', { style: 'response', delayMs: 2200 }), packet('x2-lr', { style: 'response', delayMs: 2200 }), packet('h-lr', { style: 'response', delayMs: 2200 }), packet('lr-h', { style: 'response', delayMs: 3200 }), packet('h-r', { delayMs: 4200 })],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'fault-reconcile',
      short: 'Snapshots, reconcile',
      kind: 'tradeoff',
      title: 'Recover fast, then double-check at night',
      body: [
        '**Snapshots:** counts live in memory, so a crashed node loses them. Replaying Kafka from the beginning is slow. Instead, each node periodically snapshots its upstream offset and in-flight state, such as the current top-N lists. A replacement node loads the latest snapshot and replays only the newer events.',
        '**Reconciliation:** there is no third party to check against. So an end-of-day batch job re-counts the raw clicks by event time and compares the result with the aggregates already stored. Late events mean the two may not match exactly. Watch the pipeline too: per-stage latency, and for Kafka the records-lag metric, which shows how many records a consumer has not read yet.',
        '**Recalculation:** after a bug, a batch job reads the retained raw clicks and sends them to a dedicated copy of the aggregation service, so live counting is not slowed down. Its corrected results go through the result queue and on into the aggregates database, the same way live results do. That is the kappa design.',
      ],
      callouts: [
        callout('key-idea', 'Kappa, not lambda', 'Lambda keeps a separate batch path and a streaming path, so you maintain two codebases. Kappa runs both live processing and reprocessing through one stream engine. Lesson 69 compares them.', ['f15']),
      ],
      whatChanged: ['+ Snapshot storage', '+ Recalculation service', '+ Reconciliation job', '+ Lag monitoring'],
      facts: ['f15', 'f16', 'f25', 'f26', 'f33'],
      scene: scene(
        'A new aggregation node restores from a snapshot after the primary fails. Below, recalculation replays raw clicks through a dedicated aggregator and publishes corrected results via the result queue, while the end-of-day reconciliation job compares raw-derived counts with the stored aggregates.',
        [
          node('dead', 'worker', 'Aggregator', 2, 1, { state: 'failed' }),
          node('snap', 'storage', 'Snapshots', 6, 1, { sub: 'offset + top N' }),
          node('fresh', 'worker', 'New aggregator', 10, 1, { state: 'new' }),
          rawdb({ x: 1, y: 5 }),
          node('recalc', 'worker', 'Recalculation', 4, 4, { state: 'active', sub: 'batch replay' }),
          node('ragg', 'worker', 'Aggregation', 7, 4, { state: 'active', sub: 'recalculation only' }),
          q2({ x: 10, y: 4 }),
          aggdb({ x: 10, y: 7 }),
          node('rec', 'worker', 'Reconciliation', 5, 7, { state: 'active', sub: 'end of day, by event time', badge: 'compare' }),
        ],
        [
          edge('d-s', 'dead', 'snap', { style: 'async', label: 'periodic snapshot' }),
          edge('s-f', 'snap', 'fresh', { active: true, label: 'restore' }),
          edge('r-rc', 'rawdb', 'recalc', { active: true }),
          edge('rc-ra', 'recalc', 'ragg', { active: true }),
          edge('ra-q', 'ragg', 'q2', { active: true, label: 'corrected results' }),
          edge('q-adb', 'q2', 'aggdb', { style: 'async', label: 'writer' }),
          edge('r-rec', 'rawdb', 'rec', { style: 'async', label: 'raw-derived counts' }),
          edge('adb-rec', 'aggdb', 'rec', { style: 'async', label: 'stored aggregates' }),
        ],
        [packet('s-f', { delayMs: 300 }), packet('r-rc', { delayMs: 900 }), packet('rc-ra', { delayMs: 1500 }), packet('ra-q', { delayMs: 2100 }), packet('q-adb', { style: 'async', delayMs: 2700 }), packet('r-rec', { style: 'async', delayMs: 3300 }), packet('adb-rec', { style: 'async', delayMs: 3300 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'The whole design',
      body: [
        'Log watcher → **click queue** → Map/Aggregate/Reduce on **event-time windows with a watermark** → **result queue** → aggregates DB → dashboard. Raw clicks are stored alongside as the source of truth.',
        'The aggregator commits its results and offsets together, and the writers after the result queue are idempotent, so a crash does not double-count. Snapshots make recovery fast. Nightly **reconciliation** detects discrepancies, and **recalculation** recomputes from the retained raw events, by event time, through a dedicated aggregator.',
      ],
      facts: ['f7', 'f10', 'f11', 'f12', 'f16', 'f17', 'f18', 'f22', 'f25', 'f26', 'f29'],
      scene: scene(
        'The final design: two queues around the aggregation service, raw and aggregate databases, a query service, and a reconciliation path.',
        [logs(), q1({ state: 'active' }), rawdb(), agg({ state: 'active' }), q2({ state: 'active' }), aggdb(), dash({ state: 'active' }), node('rec', 'worker', 'Reconcile', 7, 7, { sub: 'end of day' })],
        [
          edge('l-q1', 'logs', 'q1', { active: true }),
          edge('q1-raw', 'q1', 'rawdb', { style: 'async' }),
          edge('q1-a', 'q1', 'agg', { active: true }),
          edge('a-q2', 'agg', 'q2', { active: true }),
          edge('q2-db', 'q2', 'aggdb', { style: 'async' }),
          edge('d-db', 'dash', 'aggdb', { active: true }),
          edge('raw-rec', 'rawdb', 'rec', { style: 'async' }),
          edge('rec-db', 'aggdb', 'rec', { style: 'async', label: 'compare' }),
        ],
        [packet('l-q1'), packet('q1-a', { delayMs: 900 }), packet('a-q2', { delayMs: 1800 }), packet('q2-db', { style: 'async', delayMs: 2700 })],
        ['request', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Billing depends on these counts, so correctness (no loss, no double counting) matters more than sub-second latency.',
      'Queues absorb bursts and let collection, aggregation and storage scale and fail independently.',
      'Keeping raw data makes recalculation and reconciliation possible after bugs or late events.',
    ],
    when: [
      'High-volume event streams that must be rolled up per key per time window, like the book’s ad clicks.',
      'A few minutes of end-to-end latency is acceptable, but accuracy is required.',
    ],
    whenNot: [
      'If a small percentage of duplicates is fine, at-least-once is simpler than exactly-once.',
      'Don’t pre-aggregate every possible filter; more filter criteria mean many more buckets and records.',
    ],
    how: [
      'Log watcher → click queue → aggregation service → result queue → database writers.',
      'Route by ad_id in Map nodes; count per minute in Aggregate nodes; merge top-N heaps in Reduce.',
      'Use event time with tumbling windows for counts and an overlapping window for top N, plus a watermark and a short lateness wait for slightly late events.',
      'Commit result + offset atomically; make the writers after the result queue idempotent; dedupe client resends by event ID; snapshot state for fast failover; reconcile daily from raw data.',
    ],
    tradeoffs: [
      'Longer lateness wait: more accurate counts, but every window’s result comes out later.',
      'Event time is accurate but trusts client clocks; processing time is reliable but misplaces late events.',
      'Exactly-once avoids double counting, but deduplication at scale is hard; the book calls exactly-once processing an advanced topic.',
      'Pre-aggregating by filter dimensions makes filtered reads fast but adds buckets, and storing combinations of dimensions multiplies them.',
    ],
    facts: ['f4', 'f7', 'f9', 'f10', 'f11', 'f12', 'f13', 'f14', 'f17', 'f18', 'f19', 'f20', 'f22', 'f25', 'f26', 'f29', 'f30', 'f31', 'f32'],
  },
  quiz: [
    {
      q: 'Why does the book recommend storing both raw clicks and aggregated counts?',
      options: [
        'Raw data answers dashboard queries faster',
        'Raw data is the backup for debugging and recalculation; aggregates are small and fast for queries',
        'Aggregated data cannot be stored in a database',
        'To double the write throughput',
      ],
      answer: 1,
      explain: 'Aggregates lose detail, so raw data lets you recompute after a bug. Raw data is huge and slow to query, so dashboards read the aggregates.',
      facts: ['f7'],
    },
    {
      q: 'You raise the extra wait before closing each one-minute window from 15 seconds to 60 seconds. What changes?',
      options: [
        'More late clicks are counted, but every minute’s result comes out later',
        'Results come out sooner and are more accurate',
        'Duplicate clicks are removed',
        'Each minute’s bucket now covers 2 minutes of event time',
      ],
      answer: 0,
      explain: 'The bucket boundaries stay the same; you only wait longer before declaring a minute finished. That catches more stragglers but delays every result. Very late clicks are still left to reconciliation.',
      facts: ['f18', 'f31'],
    },
    {
      q: 'An aggregator sends its minute result downstream, then crashes before saving its new upstream offset. What happens without exactly-once?',
      options: [
        'The events are lost',
        'A replacement re-consumes from the old offset, and the replay can count the same events again downstream',
        'Kafka deletes the events',
        'Nothing; offsets are irrelevant',
      ],
      answer: 1,
      explain: 'The new offset was never saved, so the replacement starts from the old one and resends results for events already sent. Unless downstream dedupes, that double-counts. Committing the output and the offset together prevents this inside the aggregator; the writers after the result queue still need idempotent or transactional writes.',
      facts: ['f21', 'f22', 'f28', 'f29'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Ad click aggregation plays a critical role in measuring how effective online advertising is, which essentially impacts how much money advertisers pay; key metrics such as click-through rate (CTR) and conversion rate (CVR) depend on aggregated click data.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f2', claim: "In the book's scope, click events (ad_id, click_timestamp, user_id, ip, country) are appended to log files on different servers; the volume is 1 billion clicks per day across 2 million ads, growing 30% year over year.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f3', claim: "The system must return the click count for an ad in the last M minutes, return the top 100 most clicked ads in the past minute (both parameters configurable, aggregation every minute), and support filtering by ip, user_id or country.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f4', claim: "Non-functional requirements: correctness matters because results are used for RTB and billing; delayed and duplicate events must be handled; the system must be resilient to partial failures; and end-to-end latency should be a few minutes at most, unlike RTB, which usually takes less than a second; a few minutes is acceptable because ad click aggregation is primarily used for ad billing and reporting.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f5', claim: "The book's estimate: 1 billion clicks per day is about 10,000 QPS on average (10^9 / 10^5 seconds); assuming peak is 5 times average gives 50,000 QPS; assuming 0.1 KB per event gives 100 GB per day, about 3 TB per month.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f6', claim: "Two APIs cover the three use cases, because filtering is a query parameter: GET /v1/ads/{:ad_id}/aggregated_count (from, to, filter) and GET /v1/ads/popular_ads (count, window, filter).", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f7', claim: "Storing only raw data keeps the full dataset and supports filtering and recalculation but needs huge storage and is slow to query; storing only aggregated data is smaller and fast but loses data (for example 10 entries aggregated to 1). The book recommends storing both: raw data as backup for debugging and recalculation (old raw data can move to cold storage), aggregated data as active data tuned for queries.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f8', claim: "Raw data is write-heavy (10,000 average and up to 50,000 peak write QPS) and rarely read; relational databases can do the job but scaling writes can be challenging, so write- and time-range-optimized stores such as Cassandra or InfluxDB fit better; aggregated data is both read-heavy (2 million ads queried every minute) and write-heavy.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f9', claim: "A synchronous pipeline is not good because producer and consumer capacity are not always equal: a traffic surge can give consumers out-of-memory errors or unexpected shutdowns, and if one component in the synchronous link is down, the whole system stops working. A message queue such as Kafka decouples them so each can scale independently.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f10', claim: "In the high-level design the log watcher, aggregation service and database are decoupled by two message queues; database writers poll the queues and write raw events and aggregated results (per-minute counts and top-N lists) to their databases.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f11', claim: "The book writes aggregated results to a second message queue rather than straight to the database, because the second queue is needed to achieve end-to-end exactly-once semantics (atomic commit); its Figure 4 draws the atomic-commit boundary around the first message queue, the aggregation service and the second message queue, with the database writers and databases outside it.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f12', claim: "The aggregation service is modelled as a MapReduce-style DAG of Map, Aggregate and Reduce nodes: a Map node filters and transforms events and routes them by ad_id (for example ad_id % 3), Aggregate nodes count clicks per ad in memory every minute, and a Reduce node merges results.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f13', claim: "For top N, each Aggregate node keeps a heap of its top ads and the Reduce node merges those lists; in the book's Figure 9 top-3 example, events for ad3, ad6, ad9, ad12, ad15 go to one node (top 3: ad3:12, ad6:5, ad9:3), events for ad1, ad4, ad7, ad10, ad13 to another (ad1:9, ad4:4, ad7:3), and events for ad2, ad5, ad8, ad11, ad14 to the third (ad2:8, ad5:4, ad8:3); the Reduce node reduces these 9 ads to the top 3 most clicked ads: ad3, ad1 and ad2.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f14', claim: "To support filtering, the book pre-defines filter criteria and aggregates by them; its Table 16 example stores each ad's per-minute count split by country (USA, GPB, others). The book calls this technique the star schema, widely used in data warehouses, with the filter fields called dimensions; it is simple, reuses the aggregation service and makes filtered reads fast, but creates many more buckets and records, especially when there are many filter criteria.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f15', claim: "A system with separate batch and streaming paths is the lambda architecture, whose disadvantage is two codebases to maintain; kappa architecture handles real-time processing and reprocessing with a single stream processing engine, and the book's design uses kappa.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f16', claim: "To recalculate after a bug (historical data replay), a recalculation batch job reads raw data and sends it to a dedicated aggregation service, so real-time processing is not impacted, and the results go to the second queue and then the aggregation database; the recalculation reuses the aggregation service code but with a different data source (the raw data).", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f17', claim: "Event time (when the click happens) gives more accurate results but depends on client timestamps that can be wrong or forged; processing time (the aggregation server's clock) is more reliable but inaccurate for events that arrive much later, and the gap can be large (the book's figure shows an event arriving 5 hours late). Because accuracy matters, the book recommends event time.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f18', claim: "With one-minute tumbling windows on event time, slightly late events miss their window; the book calls an extra 15-second (adjustable) extension of each aggregation window a watermark, which in its Figure 14 lets window 1 include event 2 and window 3 include event 5. A long watermark catches later events but adds latency; a short one adds less latency but is less accurate; watermarks do not handle long delays, which end-of-day reconciliation can correct.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f19', claim: "Citing DDIA, the book lists four window types (tumbling, hopping, sliding, session): a tumbling window splits time into equal, non-overlapping chunks and fits per-minute counts; for top N ads in the last M minutes the book uses what it calls a sliding window, which can overlap, and its Figure 16 example is a 3-minute window run every minute.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f20', claim: "At-least once is good enough in most circumstances if a small percentage of duplicates is acceptable, but not here, where differences of a few percent could mean discrepancies of millions of dollars, so the book recommends exactly-once.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f21', claim: "Duplicates commonly come from clients resending events (malicious ones are best left to fraud/risk control) and from server outages: if the aggregator sends results downstream but crashes before committing the new upstream offset, a replacement re-consumes from the old offset and aggregates the same events again.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f22', claim: "Saving the offset to external storage (HDFS or S3) before sending results can lose events if the aggregator dies in between; saving it only after the downstream ack can resend events if it dies before the save; for exactly-once, the book's Figure 20 puts sending the result, saving the offset and the ack in one distributed transaction that rolls back if any step fails; the book notes that deduping data in large-scale systems is not easy and that exactly-once processing is an advanced topic.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f23', claim: "The message queue, aggregation service and database are decoupled and scaled independently: use ad_id as the Kafka partition key, pre-allocate enough partitions because changing the count can move an ad_id to a different partition, and add consumers carefully because rebalancing hundreds of consumers can take a few minutes or more, ideally off-peak.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f24', claim: "A hotspot is a shard or service that receives much more data than others, for example ads from big-budget advertisers clicked far more often; in the book's Figure 25 example, an aggregation node with 300 events for one ad (capacity 100) asks a resource manager for more resources, gets two more aggregation nodes, splits the events into 3 groups of 100, and the three partial results are reduced and written back to the original aggregation node, which then feeds the main Reduce node.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f25', claim: "Aggregation happens in memory, so a failed node loses its results; replaying Kafka from the beginning is slow, so the node periodically snapshots its system status (upstream offset plus data such as the top N ads in the past M minutes), and a replacement node restores the latest snapshot and replays only newer events from Kafka.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f26', claim: "The book suggests monitoring per-stage latency via timestamps, message queue size (because Kafka is a distributed commit log, it says to monitor Kafka's records-lag metrics instead) and node resources such as CPU, disk and JVM; reconciliation has no third party to compare against, so an end-of-day batch job sorts events by event time in every partition and reconciles the result with the real-time aggregation results, which may not match exactly because some events arrive late; Figure 28 shows the reconciliation service reading both the raw data database and the aggregation database.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f27', claim: "In the book's first, synchronous workflow (Figure 2), the log watcher pushes data to the aggregation service, which aggregates ad counts and the top 100 most clicked ads every minute and writes them to a database that the query service queries.", cite: "SDI2 p.22 (ch22 Ad Click Event Aggregation)" },
    { id: 'f28', claim: "For exactly-once processing, all outputs and side effects of processing an event, including database writes, messages sent and the acknowledgement or consumer offset move, must take effect atomically or not at all.", cite: "DDIA p.483" },
    { id: 'f29', claim: "A non-idempotent operation can often be made idempotent with a little metadata: when consuming from Kafka, store the message's offset with the value you write to a database, so you can tell whether that update was already applied.", cite: "DDIA pp.483–484" },
    { id: 'f30', claim: "In SDI1's notification system, duplicates are possible, so when an event arrives the system checks its event ID and discards it if it has been seen before.", cite: "SDI1 p.160" },
    { id: 'f31', claim: "A low watermark can signal that no more messages with a timestamp earlier than t will arrive, and consumers can wait for it to declare a window ready; but with client-generated timestamps stragglers older than the watermark are still possible.", cite: "DDIA p.477" },
    { id: 'f32', claim: "A hopping window has a fixed length but allows windows to overlap to provide some smoothing; a 5-minute window with a 1-minute hop covers 10:03:00–10:07:59, then 10:04:00–10:08:59, and can be built from 1-minute tumbling windows aggregated over adjacent windows; a sliding window instead groups events that occur within some interval of each other, without fixed boundaries.", cite: "DDIA p.478" },
    { id: 'f33', claim: "Consuming a log-based broker is read-only and does not remove messages from the log; you can monitor how far a consumer is behind the head of the log and alert on it.", cite: "DDIA p.458" },
    { id: 'f34', claim: "A distributed transaction only works if every affected system supports the same atomic commit protocol; if processing sends an email through a server without two-phase commit, the email may go out two or more times on retry.", cite: "DDIA p.373" },
  ],
}

export default lesson
