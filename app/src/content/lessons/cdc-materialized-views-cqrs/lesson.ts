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

// The shop, product X, consumer names and layout are an illustrative scenario built on DDIA's dual-write and CDC examples (f3, f4, f7).
const app = (extra: Partial<DNode> = {}) => node('app', 'server', 'Shop app', 1, 4, { state: 'active', ...extra })
const db = (extra: Partial<DNode> = {}) => node('db', 'database', 'Products DB', 4, 4, { sub: 'system of record', ...extra })
const search = (extra: Partial<DNode> = {}) => node('search', 'service', 'Search index', 11, 1, extra)
const cache = (extra: Partial<DNode> = {}) => node('cache', 'cache', 'Cache', 11, 4, extra)
const dwh = (extra: Partial<DNode> = {}) => node('dwh', 'storage', 'Warehouse', 11, 7, { sub: 'analytics', ...extra })
const cdc = (extra: Partial<DNode> = {}) => node('cdc', 'worker', 'CDC connector', 4, 7, { sub: 'reads the DB log', ...extra })
const log = (extra: Partial<DNode> = {}) => node('log', 'topic', 'Change log', 8, 4, { sub: 'ordered', ...extra })
const consumers = (extra: Partial<DNode> = {}) => [search(extra), cache(extra), dwh(extra)]
const appToDb = (label: string, extra: Partial<DEdge> = {}) => edge('a-db', 'app', 'db', { label, active: true, ...extra })
const cdcEdges = (extra: Partial<DEdge> = {}) => [
  edge('db-cdc', 'db', 'cdc', { style: 'async', label: 'replication log', active: true, ...extra }),
  edge('cdc-log', 'cdc', 'log', { style: 'async', active: true, ...extra }),
  edge('log-search', 'log', 'search', { style: 'async', active: true, ...extra }),
  edge('log-cache', 'log', 'cache', { style: 'async', active: true, ...extra }),
  edge('log-dwh', 'log', 'dwh', { style: 'async', active: true, ...extra }),
]
const cdcPackets = (start = 900) => [
  packet('db-cdc', { style: 'async', delayMs: start }),
  packet('cdc-log', { style: 'async', delayMs: start + 900 }),
  packet('log-search', { style: 'async', delayMs: start + 1800 }),
  packet('log-cache', { style: 'async', delayMs: start + 1800 }),
  packet('log-dwh', { style: 'async', delayMs: start + 1800 }),
]

const lesson: Lesson = {
  num: 67,
  slug: 'cdc-materialized-views-cqrs',
  title: 'CDC, materialized views & CQRS',
  summary: 'Keep a search index, cache and warehouse in sync with one database by streaming its change log, treat each copy as a materialized view, and split the write model from the read views with CQRS.',
  level: 'Advanced',
  minutes: 13,
  prereqs: ['leader-follower-replication', 'pub-sub-log-based-streaming', 'transactional-outbox'],
  learn: [
    'Why dual writes leave copies out of sync',
    'Change data capture: follow the database log',
    'Bootstrap a new copy with snapshots and log compaction',
    'Derived stores as materialized views',
    'CQRS: one write model, many read views',
  ],
  steps: [
    step({
      id: 'many-copies',
      short: 'One fact, four copies',
      kind: 'problem',
      title: 'The same data lives in four places',
      body: [
        'A shop keeps its products in a database. Search needs a full-text index, the home page needs a cache, and analysts need a data warehouse. Each one holds its own copy of the products, shaped for its own job.',
        'When a product’s price changes, every copy has to change too. Warehouses are usually fed by a batch ETL process, often one that takes a full copy of the database, transforms it and bulk-loads it. In this illustrative shop that runs nightly, and search and the cache need fresher data than that.',
      ],
      metrics: [metric('copies', 'Copies of each product', '4')],
      facts: ['f1', 'f2'],
      scene: scene(
        'The shop app writes to the products database. A search index, a cache and a warehouse each need their own copy. The shop and the set of stores are illustrative.',
        [app(), db({ state: 'active' }), ...consumers({ state: 'dimmed', badge: 'needs a copy' })],
        [appToDb('set price')],
        [packet('a-db')],
        ['request'],
      ),
    }),
    step({
      id: 'dual-writes',
      short: 'Write to every store',
      kind: 'naive',
      title: 'First try: the app writes to every store',
      body: [
        'The obvious fix is **dual writes**: when data changes, the application code writes to each system itself. First it writes the new value to the database, then it writes the new value to the search index, then it **invalidates** the cache entry, which deletes the stale copy so a later read reloads it.',
        'It looks simple: the application code updates or invalidates each copy itself.',
      ],
      whatChanged: ['+ App writes to DB, search and cache directly'],
      facts: ['f3'],
      scene: scene(
        'The app writes the new value to the database, writes it to the search index, then invalidates the cache entry. The warehouse’s nightly batch refresh is illustrative.',
        [app(), db({ state: 'active' }), search({ state: 'active' }), cache({ state: 'active' }), dwh({ state: 'dimmed', sub: 'nightly batch' })],
        [
          appToDb('1. write'),
          edge('a-search', 'app', 'search', { label: '2. index', active: true }),
          edge('a-cache', 'app', 'cache', { label: '3. invalidate', active: true }),
        ],
        [packet('a-db'), packet('a-search', { delayMs: 900 }), packet('a-cache', { delayMs: 1800 })],
        ['request'],
      ),
    }),
    step({
      id: 'race',
      short: 'Writes cross paths',
      kind: 'break',
      title: 'Two writers, two different answers',
      body: [
        'Two admins edit product X at the same moment. Admin 1 sets it to A, admin 2 sets it to B. The database sees A then B, so it keeps **B**. The search index happens to receive them the other way round, so it keeps **A**.',
        'Nothing failed and no error was logged. The two stores now disagree permanently. And if the second write fails outright while the first succeeds, they drift apart again. Making both succeed or both fail is the atomic commit problem, which is expensive to solve.',
      ],
      callouts: [
        callout('anti-pattern', 'Silent drift', 'Without extra concurrency tracking you will not even notice that two writes raced. One value simply overwrites the other.', ['f4']),
      ],
      metrics: [metric('db', 'DB says', 'X = B', [], true), metric('idx', 'Search says', 'X = A')],
      facts: ['f4', 'f5'],
      scene: scene(
        'Each admin writes the database first and the search index second. Admin 1’s index write is slow, so it lands after admin 2’s: the database ends with B, the search index with A, and the two never reconcile.',
        [
          node('admin1', 'client', 'Admin 1', 1, 1, { tag: 'X = A' }),
          node('admin2', 'client', 'Admin 2', 1, 7, { tag: 'X = B' }),
          db({ state: 'active', badge: 'final: X = B' }),
          search({ state: 'failed', badge: 'final: X = A' }),
        ],
        [
          edge('a1-db', 'admin1', 'db', { label: 'A first', active: true }),
          edge('a2-db', 'admin2', 'db', { label: 'B second', active: true }),
          edge('a1-s', 'admin1', 'search', { label: 'A arrives last', style: 'error', active: true }),
          edge('a2-s', 'admin2', 'search', { label: 'B arrives first', active: true }),
        ],
        [packet('a1-db'), packet('a2-db', { delayMs: 400 }), packet('a1-s', { style: 'error', delayMs: 1000, durationMs: 1800 }), packet('a2-s', { delayMs: 1400 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'capture-the-log',
      short: 'Capture the DB log',
      kind: 'technique',
      title: 'Change data capture: let the database decide the order',
      body: [
        'Stop writing to every store. The app writes **only to the database**. A **change data capture (CDC)** connector watches every change the database commits and publishes it to a change log in the order it was written.',
        'The search index, cache and warehouse become consumers of that log. If each applies the changes in the same order, then once it has caught up, it reflects the data it derives from the database. In effect the database is the leader and the other stores are its followers.',
      ],
      callouts: [
        callout('key-idea', 'Order within a partition', 'A log-based broker keeps messages in order within each partition, but makes no promise across partitions. In this example all changes to product X sit in one partition, so every consumer applies X = A and then X = B, just like the database did.', ['f8', 'f24']),
      ],
      whatChanged: ['− Dual writes', '+ CDC connector', '+ Ordered change log', 'Stores become followers'],
      facts: ['f6', 'f7', 'f8', 'f24'],
      scene: scene(
        'The app writes only to the database. A CDC connector reads its log and publishes each change, in order, to a change log. The search index and cache have applied X = B; the warehouse is still catching up.',
        [app(), db({ state: 'active' }), cdc({ state: 'active' }), log({ state: 'active', badge: 'X=A, X=B' }), search({ state: 'active', badge: 'X = B' }), cache({ state: 'active', badge: 'X = B' }), dwh({ state: 'slow', badge: 'catching up' })],
        [appToDb('write once'), ...cdcEdges()],
        [packet('a-db'), ...cdcPackets()],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'how-to-capture',
      short: 'Triggers or the log',
      kind: 'technique',
      title: 'How the connector sees every change',
      body: [
        'One way is **triggers**: the database copies each change into a changelog table. Triggers tend to be fragile and add significant performance overhead.',
        'The more robust way is to **parse the database’s own replication log**. Debezium and Maxwell read the MySQL binlog, Bottled Water decodes the PostgreSQL write-ahead log, and Mongoriver reads the MongoDB oplog. One challenge is coping with schema changes.',
        'CDC is usually **asynchronous**. The database commits without waiting for the consumers, so adding a slow consumer does not slow down the source database. The price is replication lag: a consumer can be behind.',
      ],
      callouts: [
        callout('warning', 'Lag, and a retention limit', 'Every problem you know from replication lag applies to CDC consumers too, such as reading a stale value just after a write. The log is also a bounded buffer: a consumer that falls behind past the retained segments misses changes, so monitor how far behind each one is.', ['f11', 'f25']),
      ],
      metrics: [metric('waits', 'Commit waits for consumers (async CDC)', 'No', ['f11'], true)],
      facts: ['f9', 'f10', 'f11', 'f25'],
      scene: scene(
        'The connector tails the database’s replication log. The warehouse consumer is slow and lags behind, while the database keeps committing.',
        [app(), db({ state: 'active', badge: 'binlog / WAL' }), cdc({ state: 'active', sub: 'parses the log' }), log({ state: 'active' }), search({ state: 'active' }), cache({ state: 'active' }), dwh({ state: 'slow', badge: 'lagging' })],
        [appToDb('commit, no waiting'), ...cdcEdges()],
        [packet('a-db', { count: 3 }), ...cdcPackets(), packet('log-dwh', { style: 'async', delayMs: 3600, durationMs: 2200 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'new-consumer',
      short: 'Add a new copy',
      kind: 'technique',
      title: 'Starting a brand-new copy: snapshot or compacted log',
      body: [
        'A new recommendation index needs **every** product, not just recent changes. Keeping every change forever usually takes too much disk and replaying it takes too long, so the log gets truncated.',
        'Option 1: take a consistent **snapshot** of the database that matches a known offset in the change log, load it, then apply changes from that offset.',
        'Option 2: **log compaction**. This works if every change carries the product’s key and each update replaces the previous value for that key. In the background, the broker discards older values per key, so the topic always holds the latest value for every key (and maybe some older ones). A new consumer reads it from offset 0 and gets a full copy without a new snapshot of the source database. Kafka supports this.',
      ],
      whatChanged: ['+ Recommendations index', 'Compacted topic: latest value per key'],
      facts: ['f12', 'f13'],
      scene: scene(
        'A new recommendations index reads the compacted, keyed change log from offset 0 and ends up with the latest value of every product. The index is illustrative.',
        [
          app({ state: 'idle' }), db({ state: 'idle' }), cdc({ state: 'idle' }),
          log({ state: 'active', sub: 'compacted: latest per key', badge: 'offset 0 →' }),
          search({ state: 'dimmed' }), cache({ state: 'dimmed' }),
          node('reco', 'service', 'Recommendations', 11, 7, { state: 'new', tag: 'new consumer' }),
        ],
        [
          appToDb('', { active: false }),
          edge('db-cdc', 'db', 'cdc', { style: 'async' }),
          edge('cdc-log', 'cdc', 'log', { style: 'async' }),
          edge('log-search', 'log', 'search', { style: 'async' }),
          edge('log-cache', 'log', 'cache', { style: 'async' }),
          edge('log-reco', 'log', 'reco', { style: 'async', label: 'replay from 0', active: true }),
        ],
        [packet('log-reco', { style: 'async', count: 4 })],
        ['async'],
      ),
    }),
    step({
      id: 'materialized-views',
      short: 'Copies are views',
      kind: 'technique',
      title: 'Derived stores work like materialized views',
      body: [
        'In a relational database, a **materialized view** is the stored result of a query, written to disk, rather than a query that is expanded every time. Because it is a denormalized copy, it has to be updated when the underlying data changes.',
        'DDIA uses the term more broadly. Keeping a cache, search index or warehouse up to date from a change stream is maintaining a materialized view: an alternative view of the data, shaped to be queried efficiently. The stored data is the view, and the consumer that applies each change is what maintains it. The shop’s three stores are examples.',
      ],
      callouts: [
        callout('key-idea', 'Source of truth vs derived data', 'The database is the system of record. Everything fed from its change log is derived. You can rebuild a view if you still have the full change history, or a snapshot plus the changes after it, or a compacted keyed log.', ['f7', 'f12', 'f13', 'f15']),
      ],
      whatChanged: ['Search, cache, warehouse = example views'],
      facts: ['f12', 'f13', 'f14', 'f15'],
      scene: scene(
        'Consumers of the same change log maintain three example views of the products, each tagged as a materialized view.',
        [app(), db({ state: 'active' }), cdc({ state: 'active' }), log({ state: 'active' }), ...consumers({ state: 'active', tag: 'materialized view' })],
        [appToDb('write'), ...cdcEdges()],
        [packet('a-db'), ...cdcPackets()],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'cqrs',
      short: 'Split reads and writes',
      kind: 'technique',
      title: 'CQRS: one model for writing, many for reading',
      body: [
        '**Command query responsibility segregation (CQRS)** handles writes and reads with **separate models**. The two can be deployed as separate units, so reads and writes scale independently. DDIA describes the same idea as separating the form data is written in from the forms it is read in, with several read views allowed.',
        'One way to build it, shown here, is to derive each read view from the write model’s change log. That is an implementation choice, not part of the definition. Because the translation keeps the view up to date, it is reasonable to denormalize the view heavily.',
      ],
      callouts: [
        callout('good-to-know', 'Often paired, not required', 'CQRS is often used together with event sourcing (next lesson), but it does not have to be.', ['f19']),
        callout('good-to-know', 'A looser use of the name', 'UDS also applies the label to HTTP caching: treating the read path (GET) differently from the write path because reads far outnumber writes. That is an analogy, not a separate read model.', ['f21']),
      ],
      whatChanged: ['+ Commands go to the write model', '+ Queries go to read views'],
      facts: ['f16', 'f17', 'f19'],
      scene: scene(
        'Commands from the app go to the write model. Its change log feeds two denormalized read views, and queries from the app go only to those views. View names are illustrative.',
        [
          node('cmd', 'client', 'Admin UI', 1, 2, { tag: 'commands' }),
          node('qry', 'client', 'Shoppers', 1, 6, { tag: 'queries' }),
          node('write', 'database', 'Write model', 4, 2, { state: 'active', sub: 'normalized' }),
          log({ state: 'active', x: 8, y: 2 }),
          node('view1', 'cache', 'Product page view', 11, 4, { state: 'active', sub: 'denormalized' }),
          node('view2', 'service', 'Search view', 7, 6, { state: 'active', sub: 'denormalized' }),
        ],
        [
          edge('c-w', 'cmd', 'write', { label: 'update price', active: true }),
          edge('w-log', 'write', 'log', { style: 'async', active: true }),
          edge('log-v1', 'log', 'view1', { style: 'async', active: true }),
          edge('log-v2', 'log', 'view2', { style: 'async', active: true }),
          edge('q-v2', 'qry', 'view2', { label: 'search', active: true, bidirectional: true }),
        ],
        [packet('c-w'), packet('w-log', { style: 'async', delayMs: 900 }), packet('log-v1', { style: 'async', delayMs: 1800 }), packet('log-v2', { style: 'async', delayMs: 1800 }), packet('q-v2', { delayMs: 300 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'new-view',
      short: 'A view per feature',
      kind: 'case',
      title: 'New feature? Build a new view next to the old ones',
      body: [
        'Twitter’s home timelines are a read view. They are heavily denormalized, since each tweet is copied into the timeline of every follower, and a fan-out service keeps those copies in sync.',
        'The same trick helps you evolve. To show existing data in a new way, build a separate read view from the log and run it alongside the old systems. That is often easier than a risky schema migration. When the old view is no longer needed, shut it down.',
      ],
      whatChanged: ['+ New view built side by side'],
      facts: ['f18', 'f23'],
      scene: scene(
        'The change log feeds the existing product view and a new view that is being built next to it. The feature is illustrative.',
        [
          node('write', 'database', 'Write model', 2, 4, { state: 'active' }),
          log({ state: 'active', x: 6, y: 4 }),
          node('old', 'cache', 'Product page view', 10, 2, { state: 'active', tag: 'old' }),
          node('new', 'cache', 'Price-history view', 10, 6, { state: 'new', tag: 'new feature' }),
        ],
        [
          edge('w-log', 'write', 'log', { style: 'async', active: true }),
          edge('log-old', 'log', 'old', { style: 'async', active: true }),
          edge('log-new', 'log', 'new', { style: 'async', active: true, label: 'build from log' }),
        ],
        [packet('w-log', { style: 'async' }), packet('log-old', { style: 'async', delayMs: 900 }), packet('log-new', { style: 'async', delayMs: 900, count: 3 })],
        ['async'],
      ),
    }),
    step({
      id: 'stale-read',
      short: 'Reading your own write',
      kind: 'tradeoff',
      title: 'The price: views lag, and the pattern is heavy',
      body: [
        'Consumers of the log are usually asynchronous. An admin saves a new price, reloads the product page, and still sees the old one, because the view has not caught up yet. One fix is to update the view synchronously with the append. That needs a transaction combining both writes, so the log and the view live in the same store or use a distributed transaction.',
        'CQRS is also hard to run well. If you are simply read-constrained, a read replica may be a significantly less risky and faster first step.',
      ],
      callouts: [
        callout('warning', 'Try the easy fix first', 'Newman calls CQRS one of the harder forms of scaling. If reads are the bottleneck, consider a read replica before splitting the models.', ['f20']),
      ],
      metrics: [metric('view', 'Page view shows', 'old price', [], true)],
      facts: ['f11', 'f20', 'f22'],
      scene: scene(
        'The admin’s write has reached the write model, but the read view still shows the old price because its update is still in flight.',
        [
          node('cmd', 'client', 'Admin', 1, 2, { tag: 'just saved' }),
          node('write', 'database', 'Write model', 5, 2, { state: 'active', badge: 'new price' }),
          log({ state: 'active', x: 9, y: 2 }),
          node('view1', 'cache', 'Product page view', 9, 6, { state: 'slow', badge: 'old price' }),
        ],
        [
          edge('c-w', 'cmd', 'write', { label: 'save', active: true }),
          edge('w-log', 'write', 'log', { style: 'async', active: true }),
          edge('log-v1', 'log', 'view1', { style: 'async', active: true }),
          edge('c-v1', 'cmd', 'view1', { label: 'reload page', style: 'error', active: true }),
        ],
        [packet('c-w'), packet('w-log', { style: 'async', delayMs: 900 }), packet('log-v1', { style: 'async', delayMs: 1800, durationMs: 2400 }), packet('c-v1', { style: 'error', delayMs: 1200 })],
        ['request', 'async', 'error'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Write once, derive the rest',
      body: [
        'Dual writes race and partially fail, so copies drift apart. With CDC the app writes once, and the database’s own change log, ordered within each partition, feeds every other store.',
        'Each derived store works like a materialized view. A new one starts from a snapshot plus the later changes, or from a compacted keyed topic. CQRS makes the split deliberate: separate write and read models. Views fed asynchronously lag behind the writes.',
      ],
      facts: ['f4', 'f5', 'f7', 'f8', 'f12', 'f13', 'f15', 'f16', 'f19', 'f22', 'f24'],
      scene: scene(
        'The full pipeline: the app writes to the database, CDC publishes the ordered change log, and three materialized views consume it.',
        [app(), db({ state: 'active' }), cdc({ state: 'active' }), log({ state: 'active' }), ...consumers({ state: 'active' })],
        [appToDb('write once'), ...cdcEdges()],
        [packet('a-db'), ...cdcPackets()],
        ['request', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Real applications keep the same data in a database, cache, search index and warehouse, and every copy has to stay in sync.',
      'Dual writes from the application can race or half-fail, which leaves the copies permanently inconsistent.',
      'CDC applies the database’s own changes to each copy in the order they were written, so each copy reflects the database once it has caught up.',
    ],
    when: [
      'When one system of record feeds several derived stores, such as search, caches or analytics.',
      'When you need a new read shape for a feature and want to build it beside the existing system instead of migrating.',
      'CQRS when reads and writes need separate models or must scale independently, and the extra complexity is worth it.',
    ],
    whenNot: [
      'When every read must reflect the latest write and you can neither update views synchronously nor route those reads to the source.',
      'CQRS when you are only read-constrained: a read replica is a less risky first step.',
    ],
    how: [
      'Write only to the system of record.',
      'Capture changes by parsing its replication log (Debezium, Maxwell, Bottled Water) rather than with triggers.',
      'Publish them to a log-based broker, which orders messages within each partition; bootstrap new consumers from a snapshot at a known offset plus later changes, or from a compacted keyed topic.',
      'Treat each derived store as a materialized view maintained by its consumer, and denormalize it for its queries.',
    ],
    tradeoffs: [
      'Asynchronous capture keeps consumers off the source’s commit path, so a slow consumer does not slow the database, but it brings replication lag to every view and a retention limit for lagging consumers.',
      'Log parsing is robust but must cope with schema changes.',
      'CQRS gives flexible, independently scaled read views at the cost of a complex pattern to run well.',
    ],
    facts: ['f1', 'f4', 'f5', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12', 'f13', 'f15', 'f17', 'f18', 'f19', 'f20', 'f22', 'f24', 'f25'],
  },
  quiz: [
    {
      q: 'Two clients update the same item at the same time using dual writes. Nothing errors. What can happen?',
      options: [
        'Both stores reject the second write',
        'The database ends with one value and the search index with the other, permanently',
        'The search index always matches because it is written second',
        'The write is retried until both stores agree',
      ],
      answer: 1,
      explain: 'The writes can reach the two stores in opposite orders, so each keeps a different final value, and nothing notices.',
      facts: ['f4'],
    },
    {
      q: 'The CDC change log has been truncated, so only recent changes remain. A new search index needs every product. How can it get a complete starting copy?',
      options: [
        'Apply the retained recent changes; they cover every product',
        'Load a consistent snapshot that matches a known log offset, then apply the changes after that offset',
        'Read a compacted topic where each keyed change replaces the previous value for that key, from offset 0',
        'Either a snapshot at a known offset plus later changes, or a compacted keyed topic',
      ],
      answer: 3,
      explain: 'Recent changes alone miss products that have not changed lately. Both a snapshot tied to a log offset and a compacted keyed topic give a full copy.',
      facts: ['f12', 'f13'],
    },
    {
      q: 'What does CQRS separate?',
      options: [
        'Primary keys from secondary indexes',
        'The model used for writes from the model(s) used for reads',
        'Hot data from cold data',
        'Clients from servers',
      ],
      answer: 1,
      explain: 'CQRS handles writes and reads with separate models, which can be scaled independently. Deriving read views from a change log is one way to build it.',
      facts: ['f16', 'f19'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Most non-trivial applications combine several technologies, such as an OLTP database to serve user requests, a cache for common requests, a full-text index for search and a data warehouse for analytics, and each one holds its own copy of the data in a representation optimized for its purpose.", cite: "DDIA p.459" },
    { id: 'f2', claim: "When the same data lives in several places it must be kept in sync; data warehouses are usually fed by ETL processes, often by taking a full copy of the database, transforming it and bulk-loading it, in other words a batch process.", cite: "DDIA p.459" },
    { id: 'f3', claim: "If periodic full dumps are too slow, an alternative is dual writes: the application code explicitly writes to each system when data changes, for example first the database, then the search index, then invalidating cache entries.", cite: "DDIA pp.459–460" },
    { id: 'f4', claim: "Dual writes can race: if two clients concurrently set X to A and to B, the database can end with B while the search index ends with A, leaving the two permanently inconsistent even though no error occurred.", cite: "DDIA p.460" },
    { id: 'f5', claim: "With dual writes one write can also fail while the other succeeds; making both succeed or both fail is the atomic commit problem, which is expensive to solve.", cite: "DDIA p.460" },
    { id: 'f6', claim: "Change data capture (CDC) is the process of observing all data changes written to a database and extracting them in a form that can be replicated to other systems, which is especially interesting if the changes are available as a stream as soon as they are written.", cite: "DDIA p.461" },
    { id: 'f7', claim: "If the captured changes are applied to a search index in the same order they were written, the index can be expected to match the database; the search index and other derived data systems are just consumers of the change stream.", cite: "DDIA p.461" },
    { id: 'f8', claim: "CDC in effect makes one database the leader and turns the other systems into followers; a log-based message broker suits transporting the change events because it preserves the order of messages.", cite: "DDIA p.462" },
    { id: 'f9', claim: "Database triggers can implement CDC but tend to be fragile and have significant performance overheads; parsing the replication log is more robust, though it has challenges such as handling schema changes.", cite: "DDIA p.462" },
    { id: 'f10', claim: "Maxwell and Debezium implement CDC for MySQL by parsing the binlog, Bottled Water decodes the PostgreSQL write-ahead log, and Mongoriver reads the MongoDB oplog.", cite: "DDIA p.462" },
    { id: 'f11', claim: "CDC is usually asynchronous: the source database commits without waiting for consumers, so adding a slow consumer does not slow it down, but all the problems of replication lag apply.", cite: "DDIA p.462" },
    { id: 'f12', claim: "Keeping every change forever often needs too much disk space and takes too long to replay, so building a new derived system such as a full-text index starts from a consistent snapshot that corresponds to a known offset in the change log.", cite: "DDIA pp.462–463" },
    { id: 'f13', claim: "If every CDC change carries a primary key and each update replaces the previous value for that key, log compaction can keep just the most recent write per key; compaction runs periodically in the background, so the compacted topic holds the latest value for every key (and maybe some older values), and a new consumer that reads it from offset 0 gets a full copy of the database without another snapshot; Apache Kafka supports this.", cite: "DDIA p.463" },
    { id: 'f14', claim: "A materialized view is an actual copy of a query's results written to disk, unlike a virtual view, which is only a shortcut for writing queries; because it is a denormalized copy, it must be updated when the underlying data changes.", cite: "DDIA p.120" },
    { id: 'f15', claim: "Keeping caches, search indexes and data warehouses up to date from a change stream are specific cases of maintaining materialized views: deriving an alternative view of a dataset that can be queried efficiently, and updating it whenever the underlying data changes.", cite: "DDIA p.473" },
    { id: 'f16', claim: "Separating the form in which data is written from the form in which it is read, and allowing several different read views, is sometimes known as command query responsibility segregation (CQRS).", cite: "DDIA p.468" },
    { id: 'f17', claim: "If data is translated from a write-optimized log into read-optimized views, it is entirely reasonable to denormalize the read views, because the translation process keeps them up to date.", cite: "DDIA p.468" },
    { id: 'f18', claim: "A new feature that presents existing data in a new way can get its own read-optimized view built from the log and run alongside the existing systems, which is often easier than a complicated schema migration.", cite: "DDIA p.468" },
    { id: 'f19', claim: "In CQRS, reads and writes are handled by separate models, which could be deployed as separate units so reads and writes scale independently; CQRS is often, though not always, used together with event sourcing.", cite: "BM p.538" },
    { id: 'f20', claim: "Newman calls CQRS a complex pattern to execute well and one of the harder forms of scaling; if you are simply read-constrained, a read replica may be a significantly less risky and faster approach.", cite: "BM p.539" },
    { id: 'f21', claim: "Treating the read path (GET) differently from the write path, because reads are expected to outnumber writes by several orders of magnitude, is a common pattern referred to as CQRS.", cite: "UDS p.166" },
    { id: 'f22', claim: "Because log consumers are usually asynchronous, a user may write and then read from a log-derived view that does not yet reflect the write; updating the view synchronously needs a transaction that combines the log append and the view update.", cite: "DDIA p.469" },
    { id: 'f23', claim: "Twitter's home timelines are read-optimized state: they are highly denormalized because each tweet is copied into the timelines of all followers, and a fan-out service keeps those copies in sync.", cite: "DDIA pp.468–469" },
    { id: 'f24', claim: "A log-based broker partitions a topic; messages within one partition are totally ordered by offset, but there is no ordering guarantee across different partitions.", cite: "DDIA p.455" },
    { id: 'f25', claim: "A log keeps a bounded buffer: old segments are deleted or archived, so a consumer that falls so far behind that its offset points to a deleted segment misses messages; you can monitor how far a consumer is behind and alert.", cite: "DDIA pp.457–458" },
  ],
}

export default lesson
