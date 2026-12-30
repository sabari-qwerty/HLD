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

// The product catalog + search example follows UDS §13.1 (f1, f2). Product names, prices and counts are illustrative.
const admin = (extra: Partial<DNode> = {}) => node('admin', 'client', 'Catalog admin', 0, 4, extra)
const svc = (extra: Partial<DNode> = {}) => node('svc', 'service', 'Catalog service', 3, 4, extra)
const db = (extra: Partial<DNode> = {}) => node('db', 'database', 'Catalog DB', 6, 2, { sub: 'products', ...extra })
const outbox = (extra: Partial<DNode> = {}) => node('outbox', 'database', 'Outbox table', 6, 6, { sub: 'same database', ...extra })
const relay = (extra: Partial<DNode> = {}) => node('relay', 'worker', 'Relay', 9, 6, extra)
const search = (extra: Partial<DNode> = {}) => node('search', 'service', 'Search service', 12, 2, extra)
const channel = (extra: Partial<DNode> = {}) => node('chan', 'topic', 'Message channel', 12, 6, extra)

const edit = (extra: Partial<DEdge> = {}) => edge('a-s', 'admin', 'svc', { label: 'price → $25', ...extra })
const toDb = (extra: Partial<DEdge> = {}) => edge('s-db', 'svc', 'db', { label: 'UPDATE product', ...extra })
const toSearchDirect = (extra: Partial<DEdge> = {}) => edge('s-search', 'svc', 'search', { label: 'update index', ...extra })
const toOutbox = (extra: Partial<DEdge> = {}) => edge('s-ob', 'svc', 'outbox', { label: 'INSERT message', ...extra })
const readOutbox = (extra: Partial<DEdge> = {}) => edge('ob-r', 'outbox', 'relay', { style: 'async', label: 'poll new rows', ...extra })
const relayToSearch = (extra: Partial<DEdge> = {}) => edge('r-search', 'relay', 'search', { style: 'async', ...extra })

const lesson: Lesson = {
  num: 63,
  slug: 'transactional-outbox',
  title: 'Transactional outbox',
  summary: 'A service must update its database and tell another system. Writing to both directly can drift out of sync; writing the message into an outbox table in the same local transaction, then relaying it until it is delivered, lets the other system catch up eventually.',
  level: 'Advanced',
  minutes: 11,
  prereqs: ['delivery-guarantees', 'idempotency-keys-safe-retries', 'distributed-transactions'],
  learn: [
    'Why writing to two systems directly goes wrong',
    'Why 2PC is often a poor fit here',
    'Commit the change and the message together',
    'How a relay delivers messages at least once',
    'Deduplicate with an idempotency key',
  ],
  steps: [
    step({
      id: 'two-stores',
      short: 'Two copies of data',
      kind: 'problem',
      title: 'One change, two systems to update',
      body: [
        'A product catalog lives in a relational database. This catalog needs more advanced full-text search than the database offers, so shoppers search it through a separate **search service**.',
        'Every time a product is added, changed or removed, both systems must hear about it. Otherwise search shows a price or product that no longer exists.',
      ],
      metrics: [metric('stores', 'Copies of each product', '2')],
      facts: ['f1', 'f2'],
      scene: scene(
        'The catalog service sits in front of a catalog database and must also keep a separate search service up to date. The price edit is illustrative.',
        [admin({ state: 'active' }), svc({ state: 'active' }), db(), search()],
        [edit({ active: true }), toDb(), toSearchDirect({ style: 'async' })],
        [packet('a-s')],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'dual-write',
      short: 'Write to both',
      kind: 'naive',
      title: 'First try: write to the database, then to search',
      body: [
        'The obvious code: save the change to the database, then call the search service with the same change. This is called a **dual write**.',
        'When both writes succeed and nobody else edits the same product at the same moment, both systems end up with the new price.',
      ],
      whatChanged: ['App writes both systems itself'],
      facts: ['f3'],
      scene: scene(
        'The catalog service writes the new price to the database, then sends it to the search service. Prices are illustrative.',
        [admin({ state: 'active' }), svc({ state: 'active' }), db({ state: 'active', badge: '$25' }), search({ state: 'active', badge: '$25' })],
        [edit({ active: true }), toDb({ active: true }), toSearchDirect({ active: true })],
        [packet('a-s'), packet('s-db', { delayMs: 900 }), packet('s-search', { delayMs: 1800 })],
      ),
    }),
    step({
      id: 'crash-between',
      short: 'Crash in between',
      kind: 'break',
      title: 'A crash between the two writes',
      body: [
        'The database write commits. Then the service crashes before it calls search. The database says **$25**; search still says **$30**.',
        'Nothing in the dual-write code repairs this. One write succeeded and the other never happened. Making them both succeed or both fail is the *atomic commit* problem, and it is expensive to solve.',
      ],
      metrics: [
        metric('dbp', 'Database price', '$25'),
        metric('sp', 'Search price', '$30', [], true),
      ],
      facts: ['f2', 'f5'],
      scene: scene(
        'The database has the new price, the service crashes, and the search update is lost. Prices are illustrative.',
        [admin(), svc({ state: 'failed', badge: 'crashed' }), db({ state: 'active', badge: '$25' }), search({ state: 'failed', badge: 'still $30' })],
        [edit(), toDb({ active: true }), toSearchDirect({ broken: true, style: 'error' })],
        [packet('s-db'), packet('s-search', { style: 'error', delayMs: 900, dropAt: 0.3 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'race',
      short: 'Writes race',
      kind: 'break',
      title: 'Even without a crash, writes can cross',
      body: [
        'Two admins edit the same product at once. One sets **A**, the other sets **B**. Each writes to the database, then to search.',
        'With unlucky timing, the database sees A then B, but search sees B then A. The database ends at B and search ends at A. No error was raised, and the two copies stay different for good.',
      ],
      callouts: [
        callout('anti-pattern', 'Silent divergence', 'Without extra concurrency tracking, such as version vectors, the write path will not even notice. One value just overwrites the other, and no failure is needed.', ['f4']),
      ],
      facts: ['f4'],
      scene: scene(
        'Two admins’ writes reach the database and the search service in opposite orders, leaving them with different final values.',
        [admin({ state: 'active', label: 'Admin 1', tag: 'set A' }), node('admin2', 'client', 'Admin 2', 0, 7, { state: 'active', tag: 'set B' }), svc({ state: 'active' }), db({ badge: 'final: B' }), search({ state: 'failed', badge: 'final: A' })],
        [edit({ active: true, label: 'set A' }), edge('a2-s', 'admin2', 'svc', { active: true, label: 'set B' }), toDb({ active: true, label: 'A, then B' }), toSearchDirect({ active: true, style: 'error', label: 'B, then A' })],
        [packet('a-s'), packet('a2-s', { delayMs: 200 }), packet('s-db', { delayMs: 900, count: 2 }), packet('s-search', { style: 'error', delayMs: 1100, count: 2 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'why-not-2pc',
      short: 'Why not 2PC?',
      kind: 'break',
      title: 'Two-phase commit does not fit here',
      body: [
        'You could wrap both writes in a distributed transaction with **2PC**. But the search service does not support the XA standard that the database supports, so you would have to implement the 2PC protocol for search yourself.',
        '2PC also **blocks**: if search is slow or down, the transaction cannot make progress. 2PC is usually combined with a locking protocol such as 2PL, so the catalog database can keep holding locks while it waits. Yet here, search being temporarily behind is acceptable. You need *eventual* consistency, not blocking.',
      ],
      callouts: [
        callout('key-idea', 'The real requirement', 'Every change must reach search exactly as it happened in the database, sooner or later. Not necessarily at the same instant.', ['f7']),
      ],
      facts: ['f6', 'f7'],
      scene: scene(
        'A 2PC coordinator waits on an unavailable search service, so the catalog write is blocked.',
        [admin({ state: 'active' }), svc({ state: 'slow', badge: 'waiting on 2PC' }), db({ state: 'slow', badge: 'locks held' }), search({ state: 'failed', badge: 'no XA, or down' })],
        [edit({ active: true }), toDb({ active: true, label: 'prepare' }), toSearchDirect({ broken: true, style: 'error', label: 'prepare?' })],
        [packet('s-db'), packet('s-search', { style: 'error', dropAt: 0.6 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'outbox-table',
      short: 'Write to an outbox',
      kind: 'technique',
      title: 'Commit the change and the message together',
      body: [
        'Add an **outbox table** to the catalog database. In the *same local transaction* that updates the product, insert a row describing the change, such as “product 17 price is now $25” (an illustrative example).',
        'The database is ACID, so either both rows commit or neither does. A crash can no longer leave a committed product change with no message recorded for it.',
      ],
      callouts: [
        callout('key-idea', 'If and only if', 'The message is appended exactly when the catalog change commits, and never when it aborts.', ['f8']),
      ],
      whatChanged: ['+ Outbox table in the same database', 'One transaction writes both'],
      facts: ['f8'],
      scene: scene(
        'The catalog service writes the product change and an outbox row inside one database transaction. The search service is not called directly.',
        [admin({ state: 'active' }), svc({ state: 'active' }), db({ state: 'active', badge: 'BEGIN … COMMIT' }), outbox({ state: 'new', badge: '+1 message' }), search({ state: 'dimmed' })],
        [edit({ active: true }), toDb({ active: true }), toOutbox({ active: true })],
        [packet('a-s'), packet('s-db', { delayMs: 900 }), packet('s-ob', { delayMs: 900 })],
      ),
    }),
    step({
      id: 'relay',
      short: 'Relay sends it',
      kind: 'technique',
      title: 'A relay reads the outbox and delivers',
      body: [
        'A separate **relay** process monitors the outbox, for example by polling it. When it finds a new row, it sends the message to the search service.',
        'It deletes the row only after search **acknowledges** it. If search is down, the row waits in the outbox and the relay tries again later. A search outage need not block catalog writes; it delays search updates until the relay gets through.',
      ],
      whatChanged: ['+ Relay process', 'Delete row only after ack'],
      metrics: [metric('lag', 'Search lag behind DB', 'until relay delivers', [], true)],
      facts: ['f7', 'f9'],
      scene: scene(
        'The relay reads the outbox, sends the message to search, and removes the row after the acknowledgment. The pending count is illustrative.',
        [admin(), svc(), db({ badge: '$25' }), outbox({ state: 'active', badge: '1 pending' }), relay({ state: 'active' }), search({ state: 'active', badge: '$25' })],
        [toOutbox(), readOutbox({ active: true }), relayToSearch({ active: true, label: 'price → $25', bidirectional: true })],
        [packet('ob-r', { style: 'async' }), packet('r-search', { style: 'async', delayMs: 900 }), packet('r-search', { style: 'response', reverse: true, delayMs: 1800 })],
        ['async', 'response'],
      ),
    }),
    step({
      id: 'duplicates',
      short: 'Dedupe duplicates',
      kind: 'technique',
      title: 'The relay may send twice, so deduplicate',
      body: [
        'The relay can crash after sending a message but before deleting its row. When it restarts, it sends the same message again. Delivery is **at least once**.',
        'Give each message a stable **idempotency key**. The search service records the keys it has applied and ignores a repeat. Recording the key and applying the change must happen atomically: if search stored the key and crashed before updating, the change would be skipped for good.',
      ],
      callouts: [
        callout('good-to-know', 'Same idea as safe retries', 'This is the idempotency-key technique from safe API retries, applied to messages, including its rule that the key and the effect are stored together.', ['f10', 'f15']),
      ],
      whatChanged: ['+ Idempotency key on each message', 'Search stores key + change atomically'],
      facts: ['f10', 'f15'],
      scene: scene(
        'The relay crashes after sending, restarts and resends. The search service sees the same key and ignores the duplicate.',
        [outbox({ state: 'active', badge: 'row still there' }), relay({ state: 'slow', badge: 'restarted' }), search({ state: 'active', badge: 'key seen: skip' }), svc({ state: 'dimmed' }), db({ state: 'dimmed' }), admin({ state: 'dimmed' })],
        [readOutbox({ active: true }), relayToSearch({ active: true, label: 'key msg-17 (again)' })],
        [packet('ob-r', { style: 'async' }), packet('r-search', { style: 'async', delayMs: 900, count: 2 })],
        ['async'],
      ),
    }),
    step({
      id: 'via-channel',
      short: 'Through a channel',
      kind: 'case',
      title: 'In practice: relay into a message channel',
      body: [
        'Real relays usually do not call each destination. They forward outbox messages to a **message channel** such as Kafka, which delivers them to one or more destinations in the order they were appended. Now the relay deletes a row once the channel confirms it has stored the message; applying the event to search is the consumer’s job.',
        'Kafka keeps order only within a partition. Route every event for one product by its product ID, so each product’s events land in one partition and are read in order.',
        'You do not have to write the relay yourself. **Debezium** is an open-source relay that does this job.',
      ],
      callouts: [
        callout('good-to-know', 'It is replication', 'Squint and this looks like state machine replication: the products are the state, and the outbox table is the log of operations that replication follows.', ['f12']),
      ],
      whatChanged: ['+ Message channel', 'Events keyed by product ID'],
      facts: ['f11', 'f12', 'f13', 'f16'],
      scene: scene(
        'The relay forwards outbox messages to a message channel, keyed by product, and the search service consumes them.',
        [admin(), svc({ state: 'active' }), db({ state: 'active' }), outbox({ state: 'active' }), relay({ state: 'active', sub: 'e.g. Debezium' }), channel({ state: 'new', sub: 'ordered per partition' }), search({ state: 'active' })],
        [toDb({ active: true }), toOutbox({ active: true }), readOutbox({ active: true, label: 'new rows' }), edge('r-chan', 'relay', 'chan', { style: 'async', active: true, label: 'key: product ID' }), edge('chan-search', 'chan', 'search', { style: 'async', active: true, label: 'subscribe' })],
        [packet('s-ob'), packet('ob-r', { style: 'async', delayMs: 900 }), packet('r-chan', { style: 'async', delayMs: 1800 }), packet('chan-search', { style: 'async', delayMs: 2700 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'tradeoffs',
      short: 'What it costs',
      kind: 'tradeoff',
      title: 'What the outbox costs you',
      body: [
        '**Eventual, not instant.** The catalog change and its outbox row commit atomically, but search catches up only after the relay delivers. For a while, a shopper can see the old price.',
        '**More moving parts.** An outbox table, a relay to run and monitor, and consumers that must deduplicate.',
        '**One local transaction.** It works only because a single local atomic transaction covers both the change and the outbox row.',
      ],
      callouts: [
        callout('good-to-know', 'Like a bank check', 'A check transfer is atomic as long as the check is neither lost nor deposited twice, yet the two accounts disagree while it is in transit. The outbox has the same shape.', ['f14']),
      ],
      facts: ['f7', 'f8', 'f9', 'f10', 'f14'],
      scene: scene(
        'For a short time the database shows the new price while search still shows the old one, until the relay delivers. Prices and counts are illustrative.',
        [admin(), svc(), db({ state: 'active', badge: '$25' }), outbox({ state: 'active', badge: '1 pending' }), relay({ state: 'slow' }), search({ state: 'slow', badge: 'still $30 for now' })],
        [toOutbox(), readOutbox({ active: true }), relayToSearch({ active: true })],
        [packet('ob-r', { style: 'async' }), packet('r-search', { style: 'async', delayMs: 1200, durationMs: 1600 })],
        ['async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Recap: one transaction, then relay',
      body: [
        'Writing to two systems directly can fail in two ways: a crash between the writes, or concurrent writes arriving in different orders. 2PC fixes atomicity, but an unavailable participant stops it from making progress, and every participant must implement it.',
        'The outbox writes the change and a message in one local transaction. A relay delivers the message, usually through a channel keyed by product, deletes it only after an ack, and retries. Destinations deduplicate with an idempotency key stored atomically with the change.',
      ],
      facts: ['f2', 'f4', 'f6', 'f8', 'f9', 'f10', 'f11', 'f15', 'f16'],
      scene: scene(
        'The complete outbox flow: one transaction writes the product and the outbox row, the relay forwards it through a channel, and search applies it once.',
        [admin({ state: 'active' }), svc({ state: 'active' }), db({ state: 'active' }), outbox({ state: 'active' }), relay({ state: 'active' }), channel({ state: 'active' }), search({ state: 'active' })],
        [edit({ active: true }), toDb({ active: true }), toOutbox({ active: true }), readOutbox({ active: true }), edge('r-chan', 'relay', 'chan', { style: 'async', active: true }), edge('chan-search', 'chan', 'search', { style: 'async', active: true })],
        [packet('a-s'), packet('s-db', { delayMs: 900 }), packet('s-ob', { delayMs: 900 }), packet('ob-r', { style: 'async', delayMs: 1800 }), packet('r-chan', { style: 'async', delayMs: 2700 }), packet('chan-search', { style: 'async', delayMs: 3600 })],
        ['request', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'A service that writes its database and then another system can crash between the two writes, or have concurrent writes arrive in different orders, leaving the copies permanently different.',
      '2PC would make the writes atomic, but a slow or unavailable participant stops it from making progress, and every participant must implement the protocol.',
    ],
    when: [
      'A service must publish an event or update another store whenever its own database changes, such as keeping a search index in sync with a catalog.',
      'Temporary inconsistency between the two systems is acceptable.',
    ],
    whenNot: [
      'When both systems must show the change at the same instant; the outbox is only eventually consistent.',
      'When there is no local ACID transaction that can cover both the change and the outbox row.',
    ],
    how: [
      'In one local transaction, change the data and insert a message into an outbox table in the same database.',
      'Run a relay that reads new outbox rows, sends them, and deletes each row only after it is acknowledged.',
      'Usually forward the messages to a message channel such as Kafka, keyed by entity (here, product ID) so each one’s events stay in order.',
      'Put an idempotency key on every message; destinations record it atomically with applying the change, and drop repeats.',
    ],
    tradeoffs: [
      'The change and the outbox row commit atomically and a search outage need not block writes, but readers of search can see stale data for a while.',
      'At-least-once delivery means every consumer must deduplicate.',
      'An extra table and a relay process to operate and monitor.',
    ],
    facts: ['f2', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f14', 'f15', 'f16'],
  },
  quiz: [
    {
      q: 'The service updates the database, then crashes before calling search. What is the result with dual writes?',
      options: [
        'Both writes are rolled back',
        'Search is updated when the service restarts',
        'The database has the change and search does not, and nothing in the dual-write path repairs it',
        'The database rejects the write',
      ],
      answer: 2,
      explain: 'The first write committed and the second never happened. Dual writes leave the two systems inconsistent.',
      facts: ['f2', 'f5'],
    },
    {
      q: 'Writing the message into an outbox table in the same local transaction as the product change rules out which failure?',
      options: [
        'The relay sending the same message twice',
        'A committed product change with no message recorded for it',
        'Search being briefly out of date',
        'The search service being down',
      ],
      answer: 1,
      explain: 'The message is appended if and only if the local transaction commits, so every committed change has its message. Duplicates and temporary lag can still happen.',
      facts: ['f8', 'f10'],
    },
    {
      q: 'The relay crashes after sending a message but before deleting its row. What protects the search service?',
      options: [
        'Nothing; it will apply the change twice',
        'The relay never resends a message',
        'An idempotency key that search records atomically with applying the change, so it drops the duplicate',
        'A visibility timeout on the outbox table',
      ],
      answer: 2,
      explain: 'The relay will resend the row after it restarts. The idempotency key lets search spot the repeat, provided it stores the key in the same atomic step as the change.',
      facts: ['f10', 'f15'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A common pattern is to replicate the same data to several data stores built for different uses; for example, a product catalog service backed by a relational database may use a dedicated service such as Elasticsearch for advanced full-text search.", cite: "UDS p.146" },
    { id: 'f2', claim: "To integrate with search, the catalog service must update both the relational database and the search service whenever a product is added, modified or deleted; if it updates the database first and crashes before updating search, the system is left inconsistent.", cite: "UDS pp.146–147" },
    { id: 'f3', claim: "Dual writes are when application code explicitly writes to each system when data changes, for example first the database, then the search index, then invalidating cache entries.", cite: "DDIA pp.459–460" },
    { id: 'f4', claim: "Dual writes have a race condition: two clients setting the same item to A and to B can have their writes reach the database and the search index in opposite orders, leaving the database at B and the index at A, permanently inconsistent even though no error occurred.", cite: "DDIA p.460" },
    { id: 'f5', claim: "Another dual-write problem is that one write may fail while the other succeeds; making both succeed or both fail is the atomic commit problem, which is expensive to solve.", cite: "DDIA p.460" },
    { id: 'f6', claim: "2PC is a synchronous blocking protocol: if the coordinator or any participant is slow or unavailable, the transaction cannot make progress; because of this it is generally combined with a blocking concurrency control protocol such as 2PL, so participants hold locks while waiting for the coordinator.", cite: "UDS p.145" },
    { id: 'f7', claim: "For the catalog, 2PC is unattractive: the relational database supports the X/Open XA standard but the search service does not, and the catalog service should not block when search is temporarily unavailable; temporary inconsistency is acceptable, so eventual consistency is enough.", cite: "UDS p.147" },
    { id: 'f8', claim: "In the outbox pattern, the same local transaction that changes the product catalog appends a message to a dedicated outbox table; because the relational database supports ACID transactions, the message is appended if and only if the transaction commits.", cite: "UDS p.147" },
    { id: 'f9', claim: "A dedicated relay process monitors the outbox table, sends each new message to its destination, and deletes the message from the table only after receiving an acknowledgment that it was delivered.", cite: "UDS p.147" },
    { id: 'f10', claim: "The same outbox message can be delivered more than once, for example when the relay crashes after sending it but before removing it from the table, so the message carries an idempotency key that lets the destination deduplicate it.", cite: "UDS p.147" },
    { id: 'f11', claim: "In practice the relay forwards outbox messages to a message channel such as Kafka or Azure Event Hubs, which delivers them to one or more destinations in the order they were appended; Debezium is an open source relay service that does this.", cite: "UDS p.148" },
    { id: 'f12', claim: "The outbox is conceptually similar to state machine replication: the catalog's products are the state, and replication happens through a log of operations, the outbox table.", cite: "UDS p.148" },
    { id: 'f13', claim: "Broadcast messaging, where a producer writes to a publish-subscribe channel so all consumers receive the message, is generally used to notify a group of processes that an event occurred, as in the outbox pattern.", cite: "UDS p.238" },
    { id: 'f14', claim: "A fund transfer by cashier's check works only if the check is neither lost nor deposited more than once; such an asynchronous transaction is atomic but not isolated, because the two accounts are inconsistent while the check is in transit.", cite: "UDS p.146" },
    { id: 'f15', claim: "To detect duplicates a server stores the idempotency keys it has seen; if it records a key and crashes before doing the work, retries are wrongly skipped, so recording the key and processing must happen atomically, which ACID transactions guarantee when keys and data live in the same database.", cite: "UDS pp.65–66" },
    { id: 'f16', claim: "Kafka partitions a channel into sub-channels and routes each message by its partition key; order is easy to enforce within one partition, and keeping it end to end requires a single consumer process per partition.", cite: "UDS p.240" },
  ],
}

export default lesson
