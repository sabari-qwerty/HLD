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

// The $100 transfer and the $500 balances are an illustrative scenario built on UDS's money-transfer example (f21).
const app = (extra: Partial<DNode> = {}) => node('app', 'server', 'Payments API', 1, 4, { state: 'active', ...extra })
const db = (extra: Partial<DNode> = {}) => node('db', 'database', 'Bank DB', 6, 4, extra)
const acctA = (sub: string, extra: Partial<DNode> = {}) => node('a', 'note', 'Account A', 10, 2, { sub, ...extra })
const acctB = (sub: string, extra: Partial<DNode> = {}) => node('b', 'note', 'Account B', 10, 6, { sub, ...extra })
const toDb = (label: string, extra: Partial<DEdge> = {}) => edge('app-db', 'app', 'db', { label, active: true, ...extra })
const toA = (extra: Partial<DEdge> = {}) => edge('db-a', 'db', 'a', extra)
const toB = (extra: Partial<DEdge> = {}) => edge('db-b', 'db', 'b', extra)

const lesson: Lesson = {
  num: 48,
  slug: 'acid-transaction-boundaries',
  title: 'ACID & transaction boundaries',
  summary: 'Group writes so they succeed or fail together, learn what each ACID letter really promises, and decide where a transaction should begin and end.',
  level: 'Intermediate',
  minutes: 13,
  prereqs: ['data-models', 'storage-engines'],
  learn: [
    'Why two separate writes can leave money half-moved',
    'Atomicity: a confirmed abort undoes every write',
    'What C, I and D promise, and what they do not',
    'Keep a transaction inside one request and one store',
    'What to reach for when a change spans data stores',
  ],
  steps: [
    step({
      id: 'transfer',
      short: 'Move $100',
      kind: 'problem',
      title: 'A transfer is two writes',
      body: [
        'A user moves $100 from account A to account B (the amounts here are illustrative). The database has to take $100 out of A **and** put $100 into B.',
        'If the withdrawal happens but the deposit does not, the money has to go back to A. Either both writes happen, or neither does.',
      ],
      metrics: [metric('a', 'Account A', '$500'), metric('b', 'Account B', '$500'), metric('total', 'Total', '$1,000', [], true)],
      facts: ['f21'],
      scene: scene(
        'The Payments API must change two account rows in the bank database. The balances are illustrative.',
        [app(), db({ state: 'active' }), acctA('$500'), acctB('$500')],
        [toDb('move $100 A → B'), toA(), toB()],
        [packet('app-db')],
        ['request'],
      ),
    }),
    step({
      id: 'two-writes',
      short: 'Two plain writes',
      kind: 'naive',
      title: 'First try: send two updates, one after the other',
      body: [
        'The simplest code sends two statements: `UPDATE accounts SET balance = balance - 100 WHERE id = \'A\'`, then the same `+ 100` for `id = \'B\'`. With no `BEGIN`, each statement commits on its own.',
        'On a good day this works. Both rows change, and the total stays at $1,000.',
      ],
      whatChanged: ['Two updates, each its own commit'],
      metrics: [metric('a', 'Account A', '$400'), metric('b', 'Account B', '$600'), metric('total', 'Total', '$1,000', [], true)],
      facts: ['f14', 'f21'],
      scene: scene(
        'Two separate updates to the accounts table, each committed on its own, reach account A and then account B. The balances are illustrative.',
        [app(), db({ state: 'active' }), acctA('$500 → $400', { state: 'active' }), acctB('$500 → $600', { state: 'active' })],
        [toDb('2 UPDATEs, 2 commits'), toA({ active: true }), toB({ active: true })],
        [packet('app-db'), packet('db-a', { delayMs: 900 }), packet('db-b', { delayMs: 1500 })],
        ['request'],
      ),
    }),
    step({
      id: 'crash-midway',
      short: 'Crash in the middle',
      kind: 'break',
      title: 'A crash between the writes loses the $100',
      body: [
        'The process crashes, the network drops or the disk fills **after** the withdrawal and **before** the deposit. A is down $100, B never got it, and $100 has vanished.',
        'Worse, the app cannot tell which update took effect. Retrying the whole transfer might take $100 from A a second time.',
      ],
      callouts: [
        callout('warning', 'Partial failure', 'Without atomicity it is hard to know which changes happened, and a retry risks applying the same change twice.', ['f6']),
      ],
      metrics: [metric('a', 'Account A', '$400'), metric('b', 'Account B', '$500'), metric('total', 'Total', '$900', [], true)],
      facts: ['f5', 'f6'],
      scene: scene(
        'The withdrawal reached account A, but the deposit to account B was lost in a crash. The $100 and the balances are illustrative.',
        [app({ state: 'failed', badge: 'crashed' }), db(), acctA('$400', { state: 'active' }), acctB('$500', { state: 'failed', badge: 'never credited' })],
        [toDb('UPDATE A … ✗', { style: 'error' }), toA({ active: true }), toB({ broken: true, style: 'error' })],
        [packet('db-a'), packet('db-b', { style: 'error', delayMs: 900, dropAt: 0.4 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'atomicity',
      short: 'Atomic: all or none',
      kind: 'technique',
      title: 'Wrap both writes in one transaction',
      body: [
        'Put `BEGIN` before the two updates and `COMMIT` after them. On a relational database, everything between them on that connection is one **transaction**.',
        'If a fault means the transaction cannot commit, the database **aborts** it and throws away every write it made. Once the abort is **confirmed**, nothing changed, so a retry will not take $100 twice. Whether to retry automatically still depends on the error and on side effects outside the database (see the retry step).',
      ],
      callouts: [
        callout('key-idea', 'Atomicity means abortability', 'ACID atomicity is not about concurrency. It is the promise that an aborted transaction is undone completely, so it left nothing behind to clean up.', ['f5', 'f6']),
      ],
      whatChanged: ['+ BEGIN … COMMIT around both updates'],
      metrics: [metric('a', 'Account A', '$500'), metric('b', 'Account B', '$500'), metric('total', 'Total', '$1,000', [], true)],
      facts: ['f1', 'f5', 'f6', 'f14'],
      scene: scene(
        'The deposit fails before commit, so the database aborts and rolls back the withdrawal; both accounts keep their illustrative original balances.',
        [app({ tag: 'abort confirmed' }), db({ state: 'active', badge: 'ROLLBACK' }), acctA('back to $500', { state: 'active' }), acctB('$500')],
        [toDb('BEGIN … COMMIT', { bidirectional: true }), toA({ active: true, style: 'response' }), toB({ broken: true, style: 'error' })],
        [packet('app-db'), packet('db-b', { style: 'error', delayMs: 900, dropAt: 0.5 }), packet('db-a', { style: 'response', delayMs: 1500 }), packet('app-db', { style: 'response', reverse: true, delayMs: 2200 })],
        ['request', 'response', 'error'],
      ),
    }),
    step({
      id: 'wal',
      short: 'The write-ahead log',
      kind: 'technique',
      title: 'One way to undo work: a write-ahead log',
      body: [
        'Here is one recovery design (UDS describes it; DDIA says “a write-ahead log or similar”). Before it changes a row, the data store writes a record to a **write-ahead log** on durable storage: which transaction, which row, the old value and the new value. The log record reaches disk before the matching data change does.',
        'Normally nobody reads the log. After an abort or a crash, it has enough information to **undo** an unfinished transaction and **redo** a committed one.',
      ],
      whatChanged: ['+ Write-ahead log on disk'],
      facts: ['f11', 'f22'],
      scene: scene(
        'In this example design, each change is logged to disk with its old and new value before the account rows are touched. The balances are illustrative.',
        [app(), db({ state: 'active' }), node('wal', 'storage', 'WAL', 6, 8, { state: 'new', sub: 'txid, row, old, new' }), acctA('$500 → $400'), acctB('$500 → $600')],
        [toDb('BEGIN … COMMIT'), edge('db-wal', 'db', 'wal', { style: 'async', label: 'log first', active: true }), toA({ active: true }), toB({ active: true })],
        [packet('app-db'), packet('db-wal', { style: 'async', delayMs: 900 }), packet('db-a', { delayMs: 1700 }), packet('db-b', { delayMs: 1700 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'durability',
      short: 'Durable after commit',
      kind: 'technique',
      title: 'D: once committed, it stays committed',
      body: [
        '**Durability** means that after the database says “committed”, the data survives a crash or a hardware fault. On one machine that means non-volatile storage plus the log. On a replicated database it can mean copies on several nodes.',
        'So the database must finish whichever writes its durability guarantee promises **before** it replies “ok”. Even then, no single technique is perfect: disks, replicas and backups each reduce the risk, and they work best together.',
      ],
      callouts: [
        callout('good-to-know', 'One disk is not enough', 'To survive the loss of a storage device, durability also needs replication.', ['f28']),
      ],
      whatChanged: ['+ Replica copy before the ok (one setup)'],
      facts: ['f11', 'f12', 'f28'],
      scene: scene(
        'One example setup with synchronous replication: the commit is acknowledged only after the log is on disk and a replica has the change. What the ok waits for depends on the configured durability guarantee.',
        [app({ tag: 'gets ok last' }), db({ state: 'active' }), node('wal', 'storage', 'WAL', 6, 8, { sub: 'on disk' }), node('rep', 'replica', 'Replica', 10, 4, { state: 'new' })],
        [toDb('COMMIT', { bidirectional: true }), edge('db-wal', 'db', 'wal', { style: 'async', active: true }), edge('db-rep', 'db', 'rep', { style: 'replication', active: true })],
        [packet('app-db'), packet('db-wal', { style: 'async', delayMs: 900 }), packet('db-rep', { style: 'replication', delayMs: 900 }), packet('app-db', { style: 'response', reverse: true, delayMs: 2000 })],
        ['request', 'response', 'replication'],
      ),
    }),
    step({
      id: 'isolation',
      short: 'Isolation: no toes',
      kind: 'technique',
      title: 'I: concurrent transactions must not step on each other',
      body: [
        'Two clients add 1 to a counter at the same moment. Each reads 42, adds 1 and writes 43. Two increments happened, but the counter shows 43 instead of 44.',
        '**Isolation** is the promise that concurrent transactions do not interfere. In textbooks it means **serializability**: the result is as if they had run one after another. In practice full serializability is rarely used because it costs performance, which is why the next two lessons look at the weaker levels.',
      ],
      callouts: [
        callout('warning', 'Names can lie', 'Oracle 11g has a level called “serializable” that actually gives the weaker snapshot isolation.', ['f10']),
      ],
      metrics: [metric('want', 'Expected counter', '44', ['f9']), metric('got', 'Actual counter', '43', ['f9'], true)],
      facts: ['f8', 'f9', 'f10'],
      scene: scene(
        'Two clients both read 42 from the database and both write back 43, so one increment is lost.',
        [node('c1', 'client', 'Client 1', 1, 2, { badge: 'read 42, write 43' }), node('c2', 'client', 'Client 2', 1, 6, { badge: 'read 42, write 43' }), node('ctr', 'database', 'Counter', 7, 4, { state: 'failed', badge: '43, not 44' })],
        [edge('c1-ctr', 'c1', 'ctr', { active: true, bidirectional: true }), edge('c2-ctr', 'c2', 'ctr', { active: true, bidirectional: true })],
        [packet('c1-ctr'), packet('c2-ctr', { delayMs: 200 }), packet('c1-ctr', { style: 'error', delayMs: 1300 }), packet('c2-ctr', { style: 'error', delayMs: 1500 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'consistency',
      short: 'C is your job',
      kind: 'technique',
      title: 'C: the rules belong to your application',
      body: [
        '**Consistency** in ACID means your own rules always hold. For a bank: money is never created or destroyed, so the total stays the same after every transfer.',
        'The database cannot know that rule. It can enforce a few kinds, such as foreign keys and unique columns, but your transaction code has to keep the rest. Atomicity and isolation help; the rule itself is yours.',
      ],
      callouts: [
        callout('good-to-know', 'Marketing words', 'One database’s “ACID” is not another’s, so ask which guarantees you actually get. “BASE” is vaguer still: it mostly means “not ACID”.', ['f3', 'f4']),
      ],
      metrics: [metric('total', 'Invariant: total', '$1,000', [], true)],
      facts: ['f3', 'f4', 'f7'],
      scene: scene(
        'The application holds the invariant that the total is unchanged; the database can only check simple constraints. The balances are illustrative.',
        [app({ badge: 'rule: total unchanged' }), db({ state: 'active', sub: 'checks FK, UNIQUE' }), acctA('$400'), acctB('$600')],
        [toDb('transfer keeps total'), toA({ active: true }), toB({ active: true })],
        [packet('app-db'), packet('db-a', { delayMs: 900 }), packet('db-b', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'boundary',
      short: 'Draw the boundary',
      kind: 'tradeoff',
      title: 'Where a transaction should start and stop',
      body: [
        'Keep the boundary small. Almost all OLTP apps avoid waiting for a human inside a transaction. On the web, finish each transaction **within its HTTP request**: it does not span requests, and a new request starts a new transaction.',
        'Put inside it the writes that must agree: rows linked by foreign keys, a denormalized copy such as an unread counter, and the indexes the database updates for you. If the change is a single row, an atomic operation such as an increment may be all you need.',
      ],
      callouts: [
        callout('anti-pattern', '“Lightweight transactions”', 'An atomic increment or compare-and-set on one object removes a read-modify-write cycle and is useful, but it is not a transaction. A transaction groups several operations on several objects.', ['f16']),
      ],
      whatChanged: ['Boundary inside the request'],
      facts: ['f13', 'f15', 'f16', 'f17', 'f20'],
      scene: scene(
        'Within one HTTP request, a transaction covers the email insert and the unread-counter update and commits before the response.',
        [node('user', 'user', 'User', 0, 4), node('api', 'server', 'Mail API', 4, 4, { state: 'active', badge: 'BEGIN … COMMIT' }), node('mail', 'note', 'emails row', 9, 2, { sub: 'insert' }), node('cnt', 'note', 'unread counter', 9, 6, { sub: '+1' })],
        [edge('u-api', 'user', 'api', { label: 'one HTTP request', active: true }), edge('api-mail', 'api', 'mail', { active: true }), edge('api-cnt', 'api', 'cnt', { active: true })],
        [packet('u-api'), packet('api-mail', { delayMs: 900 }), packet('api-cnt', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'retries',
      short: 'Retry with care',
      kind: 'tradeoff',
      title: 'An abort is only useful if you retry well',
      body: [
        'The whole point of an abort is a safe retry, yet popular ORMs such as Rails’ ActiveRecord and Django do not retry; they show the user an error.',
        'Tell two cases apart. A **confirmed abort** undid everything, so retrying it cannot double the transfer. An **apparent failure** is different: if the commit worked but the “ok” was lost, the app thinks it failed, and a retry runs it twice unless you deduplicate. Retrying an overloaded database makes it worse, so cap retries and back off. Retry only transient errors such as a deadlock or a failover, not a constraint violation, and remember that an email sent inside the transaction is not unsent by an abort.',
      ],
      callouts: [
        callout('warning', 'Side effects escape', 'Anything outside the database, like sending an email, can happen even if the transaction aborts.', ['f18']),
      ],
      facts: ['f18', 'f19'],
      scene: scene(
        'The commit succeeded but its acknowledgment was lost, so a blind retry would apply the illustrative transfer twice.',
        [app({ state: 'slow', badge: 'timeout: retry?' }), db({ state: 'active', badge: 'already committed' }), acctA('$400'), acctB('$600')],
        [toDb('COMMIT', { bidirectional: true }), toA(), toB()],
        [packet('app-db'), packet('app-db', { style: 'response', reverse: true, delayMs: 900, dropAt: 0.5 })],
        ['request', 'response'],
      ),
    }),
    step({
      id: 'two-stores',
      short: 'Across two stores',
      kind: 'case',
      title: 'When the boundary crosses data stores',
      body: [
        'Now A and B live in **two different banks** with separate databases. Each one’s log only protects its own writes. Two local transactions can still leave the money half-moved if the second one fails.',
        'Three tools, three different guarantees. **Two-phase commit** (a later lesson) coordinates one commit: every store commits, or all abort. An **outbox** commits the local change and a message together; a relay delivers the message later, possibly more than once, and the receiver deduplicates it, so the stores agree **eventually**. A **saga** runs local transactions one by one, and if a later step fails, it runs **compensating** transactions afterwards, like a business apology, to undo the earlier ones.',
      ],
      callouts: [
        callout('key-idea', 'Atomic, not isolated', 'An asynchronous transfer completes both effects eventually, as long as the message is not lost and is applied exactly once, but others can see the in-between state while it is in flight.', ['f26']),
      ],
      whatChanged: ['+ Bank B DB', '+ Outbox and relay'],
      facts: ['f23', 'f24', 'f25', 'f26', 'f27', 'f31'],
      scene: scene(
        'Bank A commits the illustrative withdrawal and an outbox message together; later, a relay carries the message to Bank B, which deduplicates it.',
        [app(), node('dba', 'database', 'Bank A DB', 5, 2, { state: 'active', sub: '+ outbox table' }), node('relay', 'queue', 'Relay', 8, 5, { state: 'new' }), node('dbb', 'database', 'Bank B DB', 11, 2, { state: 'active', sub: 'dedupe by key' })],
        [edge('app-dba', 'app', 'dba', { label: 'withdraw + message', active: true }), edge('dba-relay', 'dba', 'relay', { style: 'async', active: true }), edge('relay-dbb', 'relay', 'dbb', { style: 'async', label: 'deposit', active: true })],
        [packet('app-dba'), packet('dba-relay', { style: 'async', delayMs: 900 }), packet('relay-dbb', { style: 'async', delayMs: 1800 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Decide what must succeed together',
      body: [
        'A transaction turns many failure cases into one: a confirmed abort that left nothing behind. Atomicity undoes partial work, durability keeps committed work, isolation keeps concurrent work apart, and consistency is the rule your code maintains. Retry transient errors with care, because a lost acknowledgment can hide a commit that already happened.',
        'Draw the boundary around the writes that must agree, finish it within the request, and keep it in one data store. Across stores, pick by guarantee: two-phase commit for one coordinated commit, an outbox for eventual delivery, or a saga with compensating steps. Some apps that only read and write single records can skip transactions; trading them away buys performance or availability at the cost of harder error handling.',
      ],
      facts: ['f1', 'f2', 'f5', 'f7', 'f8', 'f11', 'f17', 'f18', 'f20', 'f23', 'f25', 'f27', 'f29', 'f31'],
      scene: scene(
        'Within a request, one transaction in one database: both illustrative account rows change together or not at all.',
        [app(), db({ state: 'active', badge: 'all or nothing' }), acctA('$400', { state: 'active' }), acctB('$600', { state: 'active' })],
        [toDb('BEGIN … COMMIT', { bidirectional: true }), toA({ active: true }), toB({ active: true })],
        [packet('app-db'), packet('db-a', { delayMs: 900 }), packet('db-b', { delayMs: 900 }), packet('app-db', { style: 'response', reverse: true, delayMs: 1800 })],
      ),
    }),
  ],
  wwh: {
    why: [
      'A transaction lets the app ignore partial failure: either every write commits, or the whole group aborts and its writes are undone.',
      'Without atomicity, a fault halfway through leaves you unsure which writes happened, and a retry can apply a change twice.',
    ],
    when: [
      'Whenever several writes must agree: a transfer between accounts (both or neither), rows linked by foreign keys, or a denormalized counter.',
      'When concurrent clients read and write the same records and must not interfere, which is what isolation promises.',
    ],
    whenNot: [
      'An app that only reads and writes single records can probably manage without multi-object transactions.',
      'Do not hold a transaction open across user think time or several HTTP requests.',
      'Do not expect one store’s local transaction to cover writes in another data store.',
    ],
    how: [
      'Wrap related writes in BEGIN … COMMIT, typically on one connection; if a fault prevents the commit, the database aborts and undoes them.',
      'One common design logs each change in a write-ahead log on durable storage before applying it; the commit is confirmed only after the writes its durability guarantee requires.',
      'Finish each transaction within its request; across services use 2PC for one coordinated commit, an outbox for eventual delivery, or a saga with compensations.',
    ],
    tradeoffs: [
      'Weakening or dropping transactions can buy performance or availability, but error handling gets much harder.',
      'Serializable isolation is the textbook ideal but is often avoided for its performance cost.',
      'Retry only transient errors after a confirmed abort; a lost acknowledgment needs deduplication, and side effects outside the database are not undone.',
      'Asynchronous cross-store transactions complete both effects eventually but give up isolation.',
    ],
    facts: ['f1', 'f2', 'f5', 'f6', 'f8', 'f10', 'f11', 'f13', 'f14', 'f17', 'f18', 'f20', 'f21', 'f22', 'f23', 'f24', 'f25', 'f26', 'f27', 'f29', 'f30', 'f31'],
  },
  quiz: [
    {
      q: 'A fault after a transaction’s first write means it cannot commit, and the database aborts it. What does ACID atomicity guarantee?',
      options: [
        'The second write is retried automatically until it succeeds',
        'The first write stays and the app must undo it by hand',
        'The first write is discarded, so the aborted transaction changed nothing',
        'Other transactions are prevented from reading the row',
      ],
      answer: 2,
      explain: 'Atomicity is about faults, not concurrency: an aborted transaction’s writes are undone. Whether to retry then depends on the error type and on any side effects outside the database.',
      facts: ['f5', 'f6', 'f18'],
    },
    {
      q: 'Which ACID property depends on the application rather than the database?',
      options: ['Atomicity', 'Consistency', 'Isolation', 'Durability'],
      answer: 1,
      explain: 'Consistency means your invariants hold, like balanced accounts. The database can check only some constraints; your transactions must preserve the rest.',
      facts: ['f7'],
    },
    {
      q: 'The two accounts now live in two separate data stores. Why is a local transaction in each store not enough?',
      options: [
        'Local transactions cannot write more than one row',
        'Each store’s write-ahead log only guarantees atomicity within that store, so the second transaction can fail alone',
        'Durability is impossible across two machines',
        'The SQL standard forbids it',
      ],
      answer: 1,
      explain: 'WAL-based recovery protects one data store. Across stores, two-phase commit coordinates one commit, an outbox commits locally and delivers a deduplicated message later, and a saga undoes earlier steps with compensating transactions.',
      facts: ['f23', 'f24', 'f25', 'f27', 'f31'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A transaction groups several reads and writes into one logical unit that either succeeds as a whole (commit) or fails as a whole (abort, rollback), and a failed transaction can safely be retried, so the application does not have to handle partial failure.", cite: "DDIA p.236" },
    { id: 'f2', claim: "Transactions were created to simplify the programming model for applications: the database takes care of certain error scenarios and concurrency issues (safety guarantees), but not every application needs them, and weakening or dropping them can buy higher performance or availability.", cite: "DDIA p.236" },
    { id: 'f3', claim: "ACID stands for Atomicity, Consistency, Isolation and Durability; the term was coined in 1983 by Härder and Reuter, but one database's ACID implementation does not equal another's, and the term has become mostly a marketing term.", cite: "DDIA p.237" },
    { id: 'f4', claim: "Systems that do not meet ACID are sometimes called BASE (Basically Available, Soft state, Eventual consistency), which is even vaguer; its only sensible definition is \"not ACID\".", cite: "DDIA p.237" },
    { id: 'f5', claim: "ACID atomicity is not about concurrency: it covers a fault (a process crash, a network interruption, a full disk or a violated integrity constraint) that happens after some of a transaction's writes; if the fault means the transaction cannot be completed (committed), the transaction is aborted and the database must discard or undo the writes it has made so far.", cite: "DDIA p.238" },
    { id: 'f6', claim: "Without atomicity, after an error part way through several changes it is hard to know which changes took effect, and retrying risks making the same change twice; with atomicity an aborted transaction changed nothing and can be retried safely, so DDIA says \"abortability\" would have been a better name.", cite: "DDIA p.238" },
    { id: 'f7', claim: "ACID consistency means application-specific invariants that must always hold, such as credits and debits balancing; it is the application's responsibility to write transactions that preserve them, the database can check only some kinds (such as foreign key or uniqueness constraints), so consistency is a property of the application rather than the database.", cite: "DDIA p.239" },
    { id: 'f8', claim: "ACID isolation means concurrently running transactions cannot step on each other's toes; textbooks formalize it as serializability, where the committed result is the same as if the transactions had run one after another.", cite: "DDIA p.239" },
    { id: 'f9', claim: "In DDIA's race-condition example, two clients each read a counter of 42, add 1 and write back 43, so the counter ends at 43 instead of 44.", cite: "DDIA pp.239–240" },
    { id: 'f10', claim: "In practice serializable isolation is rarely used because of its performance penalty; Oracle 11g's level called \"serializable\" actually implements the weaker snapshot isolation.", cite: "DDIA p.240" },
    { id: 'f11', claim: "Durability promises that data a committed transaction wrote will not be forgotten, even after a hardware fault or a crash; on one node that usually means non-volatile storage plus a write-ahead log, on a replicated database it may mean copies on some number of nodes, and the database must wait for those writes before reporting the commit as successful.", cite: "DDIA p.240" },
    { id: 'f12', claim: "Perfect durability does not exist; there are only risk-reduction techniques, such as writing to disk, replicating to remote machines and taking backups, which should be used together.", cite: "DDIA pp.240–241" },
    { id: 'f13', claim: "In DDIA's email example an unread counter is stored separately from the emails (denormalization); without isolation a user can see a new unread email while the counter still shows zero, and with atomicity a failed counter update rolls back the inserted email too.", cite: "DDIA pp.242–243" },
    { id: 'f14', claim: "In relational databases, the operations of one transaction are typically grouped by the client's TCP connection: everything between BEGIN TRANSACTION and COMMIT on that connection is one transaction; if the connection drops after the client asks to commit but before the server acknowledges, the client does not know whether it committed. A multi-put in many non-relational stores may succeed for some keys and fail for others, leaving a partial update.", cite: "DDIA p.243" },
    { id: 'f15', claim: "Storage engines almost universally aim to provide atomicity and isolation for a single object on one node (for example a 20 kB JSON document); atomicity can be implemented with a log for crash recovery and isolation with a lock on each object.", cite: "DDIA pp.243–244" },
    { id: 'f16', claim: "Some databases offer single-object atomic operations such as an increment, which removes the need for a read-modify-write cycle, or compare-and-set; they help prevent lost updates but are not transactions in the usual sense, which group multiple operations on multiple objects, and calling them \"lightweight transactions\" or \"ACID\" is misleading.", cite: "DDIA p.244" },
    { id: 'f17', claim: "Writes to several objects often need to be coordinated: rows that reference each other through foreign keys, denormalized fields in several documents, and secondary indexes that must change along with the value; such apps can be built without transactions, but error handling becomes much more complicated without atomicity.", cite: "DDIA pp.244–245" },
    { id: 'f18', claim: "Retrying an aborted transaction is not perfect: if the transaction actually succeeded but the network failed while the server acknowledged the commit, the client thinks it failed and a retry performs it twice unless the app deduplicates; retrying an overload makes it worse (limit retries, use exponential backoff); only transient errors such as deadlock, isolation violation, network interruption or failover are worth retrying, not permanent ones such as a constraint violation; and side effects outside the database, such as sending an email, may happen even if the transaction aborts.", cite: "DDIA pp.245–246" },
    { id: 'f19', claim: "Popular ORMs such as Rails' ActiveRecord and Django do not retry aborted transactions, so the error usually reaches the user even though aborts exist to enable safe retries.", cite: "DDIA p.245" },
    { id: 'f20', claim: "Almost all OLTP applications keep transactions short and avoid waiting for a user inside one; on the web a transaction is committed within the same HTTP request and does not span multiple requests.", cite: "DDIA p.266" },
    { id: 'f21', claim: "A money transfer must be atomic: if the withdrawal succeeds but the deposit fails, the funds have to go back to the source account, so both operations are wrapped in one transaction.", cite: "UDS p.130" },
    { id: 'f22', claim: "UDS describes this recovery design: to guarantee atomicity and durability, the data store records every change in a write-ahead log (WAL) persisted on disk before applying it, each entry holding the transaction id, the object id and the old and new values; normally the log is not read, but after an abort or a crash it has enough information to redo changes and to undo the changes of a failed transaction.", cite: "UDS pp.137–138" },
    { id: 'f23', claim: "WAL-based recovery guarantees atomicity only within a single data store; if the two accounts live in different data stores, two separate local transactions can leave the system inconsistent when the second one fails.", cite: "UDS p.138" },
    { id: 'f24', claim: "Atomically updating data that lives in several data stores needs a distributed transaction, which is much harder to implement and common in microservice architectures where each service has its own store.", cite: "UDS p.129" },
    { id: 'f25', claim: "In the outbox pattern a local ACID transaction appends a message to an outbox table if and only if the business change commits; a relay process later sends it and deletes it only after an acknowledgment, so it may deliver the same message more than once, and the receiver deduplicates it with an idempotency key; the two stores are kept eventually consistent, accepting temporary inconsistency.", cite: "UDS p.147" },
    { id: 'f26', claim: "A fund transfer by cashier's check is an asynchronous, non-blocking atomic transaction only if the check is not lost and is deposited exactly once; neither bank waits on the other, but the accounts are inconsistent while the check is in transit, so asynchronous transactions are atomic but not isolated.", cite: "UDS p.146" },
    { id: 'f27', claim: "A saga is a set of local transactions T1…Tn, each with a compensating local transaction Ci that undoes its changes; either all local transactions succeed or the compensations undo the partial execution. Each local transaction assumes the others will succeed, and when that guess is wrong the compensation acts like an apology, as when an overbooked flight is cancelled.", cite: "UDS pp.148–149" },
    { id: 'f28', claim: "Durability in the face of storage-device failures also requires replication, not only writing to one disk.", cite: "UDS p.131" },
    { id: 'f29', claim: "Many NoSQL systems dropped transactions for scalability, availability and performance, which leaves applications either building their own transaction management (hard to get right) or accepting approximate data; an app that only reads and writes single records can probably manage without transactions.", cite: "DDIA p.279" },
    { id: 'f30', claim: "Many distributed datastores abandoned multi-object transactions because they are hard to implement across partitions and can get in the way of very high availability or performance, but nothing fundamentally prevents transactions in a distributed database.", cite: "DDIA p.244" },
    { id: 'f31', claim: "Two-phase commit (2PC) is a protocol for atomic transaction commits across multiple processes: a coordinator asks every participant to prepare, and sends commit only if all of them are ready, otherwise abort.", cite: "UDS p.138" },
  ],
}

export default lesson
