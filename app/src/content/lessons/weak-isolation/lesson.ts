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

// Two clients (top and bottom) share one database (middle). The examples are DDIA's (x = 2 → 3, Alice's $500 accounts, the car sale, the counter).
const t1 = (label: string, extra: Partial<DNode> = {}) => node('t1', 'client', label, 1, 2, { state: 'active', ...extra })
const t2 = (label: string, extra: Partial<DNode> = {}) => node('t2', 'client', label, 1, 6, { state: 'active', ...extra })
const db = (extra: Partial<DNode> = {}) => node('db', 'database', 'Database', 6, 4, extra)
const row = (id: string, label: string, y: number, sub: string, extra: Partial<DNode> = {}) => node(id, 'note', label, 11, y, { sub, ...extra })
const e1 = (label: string, extra: Partial<DEdge> = {}) => edge('t1-db', 't1', 'db', { label, active: true, ...extra })
const e2 = (label: string, extra: Partial<DEdge> = {}) => edge('t2-db', 't2', 'db', { label, active: true, ...extra })
const toRow = (id: string, extra: Partial<DEdge> = {}) => edge(`db-${id}`, 'db', id, extra)

const lesson: Lesson = {
  num: 49,
  slug: 'weak-isolation',
  title: 'Weak isolation: read committed, snapshot isolation/MVCC, lost updates',
  summary: 'See which race conditions read committed and snapshot isolation stop, how MVCC keeps old versions for readers, and four ways to stop lost updates.',
  level: 'Advanced',
  minutes: 15,
  prereqs: ['acid-transaction-boundaries'],
  learn: [
    'Dirty reads and dirty writes, and how read committed stops them',
    'Read skew: why a backup can see money vanish',
    'Snapshot isolation and how MVCC keeps versions',
    'The lost update, and four ways to prevent it',
    'Why level names like “repeatable read” mislead',
  ],
  steps: [
    step({
      id: 'shared-rows',
      short: 'Two at once',
      kind: 'problem',
      title: 'Two transactions, the same rows',
      body: [
        'Transactions that touch different data can run side by side safely. Trouble starts when they overlap: one reads data another is changing (a row, or the result of a search), or both change the same data at once.',
        'These bugs only show up with unlucky timing, so tests rarely catch them. Full serializable isolation would hide them all, but it costs performance, so databases commonly run a **weaker** level. Read committed is the default in PostgreSQL, Oracle 11g and SQL Server 2012.',
      ],
      callouts: [
        callout('warning', '“ACID” is not a shield', 'Weak-isolation bugs have lost real money and corrupted customer data, and many popular relational databases use weak isolation too.', ['f4']),
      ],
      facts: ['f1', 'f2', 'f3', 'f4', 'f7', 'f12'],
      scene: scene(
        'Two transactions read and write the same row in one database at the same time. Row x starts at 2, as in DDIA’s Figure 7-4.',
        [t1('Txn 1'), t2('Txn 2'), db({ state: 'active' }), row('x', 'row x', 4, 'x = 2')],
        [e1('write x'), e2('read x'), toRow('x', { active: true })],
        [packet('t1-db'), packet('t2-db', { delayMs: 300 }), packet('db-x', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'no-isolation',
      short: 'See every write',
      kind: 'naive',
      title: 'Suppose readers could see uncommitted writes',
      body: [
        'Imagine a database with no protection for reads: any reader sees a write at once, committed or not.',
        'Transaction 1 sets `x = 3` but has not committed. Transaction 2 reads `x` and gets 3. Then transaction 1 **aborts**, and its write is rolled back. Transaction 2 acted on a value that was **never committed**. That is a **dirty read**.',
      ],
      whatChanged: ['Hypothetical: no read protection'],
      metrics: [metric('seen', 'Txn 2 read x', '3'), metric('real', 'x after abort', '2', [], true)],
      facts: ['f7', 'f8'],
      scene: scene(
        'Hypothetical: transaction 2 reads transaction 1’s uncommitted x = 3, and transaction 1 then aborts.',
        [t1('Txn 1', { badge: 'set x = 3 … ABORT', state: 'failed' }), t2('Txn 2', { badge: 'read x = 3 ✗', state: 'slow' }), db({ state: 'active' }), row('x', 'row x', 4, '3, then rolled back to 2', { state: 'failed' })],
        [e1('x = 3 (uncommitted)'), e2('read x', { bidirectional: true, style: 'error' }), toRow('x', { active: true })],
        [packet('t1-db'), packet('t2-db', { delayMs: 900 }), packet('t2-db', { style: 'error', reverse: true, delayMs: 1700 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'dirty-write',
      short: 'Writes get mixed',
      kind: 'break',
      title: 'Uncommitted writes overwrite each other',
      body: [
        'Alice and Bob buy the same used car at the same moment. Each purchase writes two rows: the **listing** (who bought it) and the **invoice** (who pays).',
        'With no protection, a later write overwrites an uncommitted one: a **dirty write**. The writes interleave, so the listing ends up saying Bob while the invoice goes to Alice.',
      ],
      callouts: [
        callout('key-idea', 'Partial views mislead', 'A dirty read lets another transaction see half of a multi-row update, or data that is later rolled back.', ['f8']),
      ],
      metrics: [metric('buyer', 'Listing buyer', 'Bob'), metric('payer', 'Invoice to', 'Alice', [], true)],
      facts: ['f9', 'f10'],
      scene: scene(
        'Alice’s and Bob’s writes interleave, so the listing names Bob and the invoice names Alice.',
        [t1('Alice'), t2('Bob'), db({ state: 'slow' }), row('listing', 'Listing 1234', 2, 'buyer = Bob', { state: 'failed' }), row('invoice', 'Invoice 1234', 6, 'recipient = Alice', { state: 'failed' })],
        [e1('buyer, recipient = Alice'), e2('buyer, recipient = Bob'), toRow('listing', { active: true, style: 'error' }), toRow('invoice', { active: true, style: 'error' })],
        [packet('t1-db'), packet('t2-db', { delayMs: 200 }), packet('db-listing', { style: 'error', delayMs: 1100 }), packet('db-invoice', { style: 'error', delayMs: 1300 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'read-committed',
      short: 'Read committed',
      kind: 'technique',
      title: 'Read committed: no dirty reads, no dirty writes',
      body: [
        'The most basic isolation level makes two promises. You only **read** committed data, and you only **overwrite** committed data.',
        'Those two guarantees hold however it is built. A **common implementation**: for writes, the database takes a **row lock** and holds it until the transaction commits or aborts, so Bob’s write waits for Alice’s to finish. For reads, most databases keep the old committed value next to the new one and hand readers the old value until the writer commits. A few use read locks instead.',
      ],
      callouts: [
        callout('good-to-know', 'Why not read locks?', 'Making readers take locks lets one long write transaction stall many reads. Keeping the old value avoids that, though IBM DB2 and SQL Server (with read_committed_snapshot=off) do use read locks.', ['f13']),
      ],
      whatChanged: ['+ Row locks held to commit/abort', '+ Old value kept for readers'],
      metrics: [metric('seen', 'Txn 2 reads x', '2 until commit', ['f7'])],
      facts: ['f5', 'f7', 'f9', 'f12', 'f13'],
      scene: scene(
        'In the common implementation, transaction 1 holds the row lock on x until it commits; transaction 2 reads the old committed value 2 until then.',
        [t1('Txn 1', { badge: 'set x = 3 (holds lock)' }), t2('Txn 2', { badge: 'reads x = 2' }), db({ state: 'active' }), row('x', 'row x', 4, 'committed 2 · pending 3', { state: 'active', badge: 'locked' })],
        [e1('x = 3'), e2('read x', { bidirectional: true, style: 'response' }), toRow('x', { active: true })],
        [packet('t1-db'), packet('db-x', { delayMs: 900 }), packet('t2-db', { delayMs: 300 }), packet('t2-db', { style: 'response', reverse: true, delayMs: 1200 })],
      ),
    }),
    step({
      id: 'read-skew',
      short: 'Read skew',
      kind: 'break',
      title: 'Alice sees $100 vanish',
      body: [
        'Alice has $500 in each of two accounts. A transfer moves $100 from account 2 to account 1. Alice reads account 1 **before** the transfer commits and account 2 **after**.',
        'Every value she saw was committed, so read committed allows it. Yet she sees $500 + $400 = $900. This is **read skew**, also called a non-repeatable read.',
      ],
      callouts: [
        callout('warning', 'When it hurts', 'A reload most likely fixes Alice’s view. But a backup that takes hours can capture the mixed state, and restoring it makes the inconsistency permanent. Analytics scans and integrity checks get misleading results.', ['f15', 'f16']),
      ],
      metrics: [metric('a1', 'Account 1 seen', '$500', ['f14']), metric('a2', 'Account 2 seen', '$400', ['f14']), metric('sum', 'Total Alice sees', '$900', ['f14'], true)],
      facts: ['f14', 'f15', 'f16'],
      scene: scene(
        'Alice reads account 1 before the transfer and account 2 after it, so the balances add up to $900.',
        [t1('Alice', { badge: 'sees $500 + $400' }), t2('Transfer', { badge: '+100 to 1, −100 from 2' }), db({ state: 'active' }), row('acc1', 'Account 1', 2, '$500 → $600'), row('acc2', 'Account 2', 6, '$500 → $400', { state: 'active' })],
        [e1('read 1, then 2', { bidirectional: true, style: 'error' }), e2('transfer $100'), toRow('acc1', { active: true }), toRow('acc2', { active: true })],
        [packet('t1-db'), packet('t2-db', { delayMs: 500 }), packet('db-acc2', { delayMs: 1300 }), packet('t1-db', { style: 'error', reverse: true, delayMs: 1900 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'snapshot',
      short: 'Snapshot isolation',
      kind: 'technique',
      title: 'Snapshot isolation: read one frozen moment',
      body: [
        'With **snapshot isolation**, each transaction reads from a consistent snapshot: everything that was committed at one point in time. Changes committed later stay invisible to it.',
        'Alice’s snapshot is taken before the transfer commits, so she sees $500 and $500 for the whole transaction. Writes typically still take locks against other writes, but reads need none. **Readers never block writers, and writers never block readers**, so a long backup can run alongside normal traffic.',
      ],
      callouts: [
        callout('good-to-know', 'Widely supported', 'PostgreSQL, MySQL with InnoDB, Oracle and SQL Server all support snapshot isolation.', ['f18']),
      ],
      whatChanged: ['+ Each transaction reads its snapshot'],
      metrics: [metric('sum', 'Total in Alice’s pre-transfer snapshot', '$1,000', ['f14', 'f17'], true)],
      facts: ['f14', 'f17', 'f18', 'f34'],
      scene: scene(
        'Alice’s transaction started before the transfer committed, so it reads both accounts from that earlier snapshot while the transfer commits alongside.',
        [t1('Alice', { badge: 'snapshot: $500 + $500' }), t2('Transfer', { badge: 'commits normally' }), db({ state: 'active', sub: 'keeps old versions' }), row('acc1', 'Account 1', 2, 'v old $500 · v new $600'), row('acc2', 'Account 2', 6, 'v old $500 · v new $400')],
        [e1('read 1, read 2', { bidirectional: true, style: 'response' }), e2('transfer $100'), toRow('acc1', { active: true }), toRow('acc2', { active: true })],
        [packet('t1-db'), packet('t2-db', { delayMs: 300 }), packet('db-acc1', { delayMs: 1100 }), packet('db-acc2', { delayMs: 1100 }), packet('t1-db', { style: 'response', reverse: true, delayMs: 1800 })],
      ),
    }),
    step({
      id: 'mvcc',
      short: 'MVCC versions',
      kind: 'technique',
      title: 'A PostgreSQL-style example: versions tagged by transaction ID',
      body: [
        'In the PostgreSQL-style design DDIA describes, every transaction gets an increasing **transaction ID**. Each row version records which transaction **created** it and which one **deleted** it. An update is a delete of the old version plus a create of a new one, so the database can keep several versions of a row. Later, garbage collection removes versions nobody can see.',
        'A version is visible if its **creator** had committed before the reader started, and it is either not deleted or its **deleter** had not committed before the reader started. Writes from transactions still running at the start, from aborted ones and from later IDs are ignored. So when transaction 13 changes account 2 from $500 to $400, transaction 12 still sees $500: 13’s delete of the old version and its new version are both invisible to 12.',
      ],
      callouts: [
        callout('warning', 'Names do not match', 'Snapshot isolation is called “serializable” in Oracle and “repeatable read” in PostgreSQL and MySQL, while DB2 uses “repeatable read” for serializability. Check what your database actually does.', ['f24']),
      ],
      whatChanged: ['+ created by / deleted by on each row version'],
      metrics: [metric('reader', 'Txn 12 sees', '$500', ['f21']), metric('writer', 'Txn 13 wrote', '$400', ['f21'])],
      facts: ['f19', 'f20', 'f21', 'f22', 'f23', 'f24'],
      scene: scene(
        'Account 2 holds two versions: $500 created by 5 and deleted by 13, and $400 created by 13. Transaction 12 still sees $500, because both of 13’s changes are invisible to it.',
        [
          t1('Txn 12', { badge: 'reads $500' }),
          t2('Txn 13', { badge: 'writes $400' }),
          db({ state: 'active', sub: 'filters by txid' }),
          row('old', 'Acct 2 · $500', 2, 'created 5 · deleted 13', { state: 'dimmed' }),
          row('new', 'Acct 2 · $400', 6, 'created 13 · deleted —', { state: 'new' }),
        ],
        [e1('read acct 2', { bidirectional: true, style: 'response' }), e2('update acct 2'), toRow('old', { active: true, style: 'response' }), toRow('new', { active: true })],
        [packet('t2-db'), packet('db-new', { delayMs: 900 }), packet('t1-db', { delayMs: 400 }), packet('db-old', { style: 'response', delayMs: 1200 }), packet('t1-db', { style: 'response', reverse: true, delayMs: 1900 })],
      ),
    }),
    step({
      id: 'lost-update',
      short: 'Lost update',
      kind: 'break',
      title: 'Read, modify, write: one change disappears',
      body: [
        'Two clients increment a counter, as in DDIA’s Figure 7-1. Each reads 42, adds 1 and writes 43. The second write happens after the first one committed, so it is not a dirty write, and read committed does not stop it. One increment is simply **lost**.',
        'Any **read-modify-write** cycle has this risk: updating a balance, adding an item to a list inside a JSON document, or two people saving a whole wiki page.',
      ],
      metrics: [metric('want', 'Expected', '44', ['f37']), metric('got', 'Stored', '43', ['f37'], true)],
      facts: ['f11', 'f26', 'f37'],
      scene: scene(
        'Both clients read 42 and write 43, so the second write clobbers the first increment.',
        [t1('Client 1', { badge: 'read 42 → write 43' }), t2('Client 2', { badge: 'read 42 → write 43' }), db(), row('ctr', 'counter', 4, '43 (should be 44)', { state: 'failed' })],
        [e1('read, then write', { bidirectional: true }), e2('read, then write', { bidirectional: true }), toRow('ctr', { active: true, style: 'error' })],
        [packet('t1-db'), packet('t2-db', { delayMs: 200 }), packet('db-ctr', { style: 'error', delayMs: 1200 }), packet('db-ctr', { style: 'error', delayMs: 1500 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'atomic-and-lock',
      short: 'Atomic op or lock',
      kind: 'technique',
      title: 'Fix 1 and 2: an atomic operation, or an explicit lock',
      body: [
        'Best, where it fits: let the database do the whole cycle. `UPDATE counters SET value = value + 1 WHERE key = \'foo\'` is safe in most relational databases, and MongoDB and Redis have similar atomic operations. One usual implementation locks the object exclusively from the read until the update is applied.',
        'When the logic is too rich for one statement, like checking that a game move follows the rules, lock the rows yourself: inside the same transaction that will do the update, run `SELECT … FOR UPDATE`, check, update, then commit. The lock is held until commit or abort, so a second transaction must wait.',
      ],
      callouts: [
        callout('anti-pattern', 'Easy to get wrong', 'ORMs make it easy to write an unsafe read-modify-write by accident, and it is easy to forget a FOR UPDATE somewhere.', ['f28', 'f29']),
      ],
      whatChanged: ['+ value = value + 1 in the database', '+ SELECT … FOR UPDATE'],
      metrics: [metric('got', 'Stored', '44', ['f37'], true)],
      facts: ['f27', 'f28', 'f29', 'f37'],
      scene: scene(
        'Both clients send an atomic increment on the Figure 7-1 counter; the database applies them one after the other and it reaches 44.',
        [t1('Client 1', { badge: 'value + 1' }), t2('Client 2', { badge: 'waits, then + 1' }), db({ state: 'active', badge: 'exclusive lock' }), row('ctr', 'counter', 4, '42 → 43 → 44', { state: 'active' })],
        [e1('UPDATE … + 1'), e2('UPDATE … + 1'), toRow('ctr', { active: true })],
        [packet('t1-db'), packet('t2-db', { delayMs: 200 }), packet('db-ctr', { delayMs: 1000 }), packet('db-ctr', { delayMs: 2000 })],
      ),
    }),
    step({
      id: 'detect-cas',
      short: 'Detect or compare',
      kind: 'technique',
      title: 'Fix 3 and 4: detect it, or compare-and-set',
      body: [
        'A database can also let both cycles run, **detect** the lost update and abort one transaction so it retries. PostgreSQL’s repeatable read, Oracle’s serializable and SQL Server’s snapshot isolation do this. MySQL/InnoDB’s repeatable read does not. Because it is automatic, you cannot forget it.',
        'Without transactions, use **compare-and-set** with a version number: “write version 43 only if it is still version 42.” If someone else got there first, the write simply has no effect, and you retry the read-modify-write cycle; there is no transaction to abort.',
      ],
      callouts: [
        callout('warning', 'Check your CAS', 'If the database evaluates the WHERE condition against an old snapshot, or replicas accept writes asynchronously so there is no single current value, a compare-and-set may not prevent lost updates.', ['f31']),
      ],
      whatChanged: ['+ Lost-update detection', '+ Version check on write'],
      metrics: [metric('read', 'Version read', '42', ['f33']), metric('write', 'Version written', '43', ['f33'])],
      facts: ['f30', 'f31', 'f32', 'f33'],
      scene: scene(
        'Client 1’s versioned write succeeds; client 2’s write finds the version already changed, has no effect, and client 2 retries its cycle.',
        [t1('Client 1', { badge: 'if v = 42 → ok' }), t2('Client 2', { badge: 'if v = 42 → retry', state: 'slow' }), db({ state: 'active' }), row('ctr', 'counter', 4, 'version 43', { state: 'active' })],
        [e1('write if v = 42', { bidirectional: true, style: 'response' }), e2('write if v = 42', { bidirectional: true, style: 'error' }), toRow('ctr', { active: true })],
        [packet('t1-db'), packet('db-ctr', { delayMs: 900 }), packet('t2-db', { delayMs: 600 }), packet('t2-db', { style: 'error', reverse: true, delayMs: 1600 })],
        ['request', 'response', 'error'],
      ),
    }),
    step({
      id: 'replicas',
      short: 'With many leaders',
      kind: 'case',
      title: 'When several replicas accept writes',
      body: [
        'With multi-leader or leaderless replication, two replicas can accept writes to the same value at the same time. There is no single up-to-date copy, so locks and compare-and-set do not help.',
        'Instead, keep the conflicting versions (siblings) and merge them, or use **commutative** operations like increments, which give the same result in any order. **Last write wins**, the default in many replicated databases, is prone to losing updates.',
      ],
      facts: ['f32'],
      scene: scene(
        'Two replicas each accept an increment; a commutative merge keeps both instead of letting one overwrite the other.',
        [
          t1('Client 1'),
          t2('Client 2'),
          node('r1', 'replica', 'Replica A', 6, 2, { state: 'active', sub: '+1' }),
          node('r2', 'replica', 'Replica B', 6, 6, { state: 'active', sub: '+1' }),
          node('merge', 'note', 'merged', 11, 4, { sub: 'both +1 kept' }),
        ],
        [
          edge('t1-r1', 't1', 'r1', { label: 'increment', active: true }),
          edge('t2-r2', 't2', 'r2', { label: 'increment', active: true }),
          edge('r1-r2', 'r1', 'r2', { style: 'replication', bidirectional: true, active: true }),
          edge('r1-m', 'r1', 'merge', { style: 'async' }),
          edge('r2-m', 'r2', 'merge', { style: 'async' }),
        ],
        [packet('t1-r1'), packet('t2-r2'), packet('r1-r2', { style: 'replication', delayMs: 900 }), packet('r1-m', { style: 'async', delayMs: 1700 }), packet('r2-m', { style: 'async', delayMs: 1700 })],
        ['request', 'replication', 'async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Know what your level does not stop',
      body: [
        '**Read committed** stops dirty reads and dirty writes, and it is the default in PostgreSQL, Oracle 11g and SQL Server 2012. **Snapshot isolation**, built on MVCC, also stops read skew. Some snapshot implementations detect lost updates; others do not.',
        'Pick the level on purpose, or the database picks it for you. Under snapshot isolation, reads typically take no locks. For read-modify-write code, use an atomic operation, a FOR UPDATE lock, lost-update detection or a versioned compare-and-set. The next lesson shows the races that even these levels miss.',
      ],
      facts: ['f5', 'f12', 'f17', 'f18', 'f27', 'f29', 'f30', 'f31', 'f33', 'f35', 'f36'],
      scene: scene(
        'Each transaction reads its own snapshot while writes to the same row take turns.',
        [t1('Txn 1', { badge: 'snapshot read' }), t2('Txn 2', { badge: 'atomic write' }), db({ state: 'active', sub: 'MVCC + row locks' }), row('x', 'row x', 4, 'versions kept', { state: 'active' })],
        [e1('read', { bidirectional: true, style: 'response' }), e2('UPDATE … + 1'), toRow('x', { active: true })],
        [packet('t1-db'), packet('t2-db', { delayMs: 300 }), packet('db-x', { delayMs: 1100 }), packet('t1-db', { style: 'response', reverse: true, delayMs: 1700 })],
      ),
    }),
  ],
  wwh: {
    why: [
      'Concurrent transactions on the same data cause races that are rare, timing-dependent and hard to test for.',
      'Full serializability costs performance, so databases ship weaker levels, and you need to know what each one stops.',
    ],
    when: [
      'Read committed: the common default; enough when brief read skew is harmless, like a balance page that most likely looks right after a reload.',
      'Snapshot isolation: backups, which would otherwise make inconsistencies permanent on restore, and analytics or integrity checks that would otherwise give misleading results.',
      'An atomic operation, lock or compare-and-set: any read-modify-write on shared data.',
    ],
    whenNot: [
      'Do not rely on read committed for backups or long scans; they can capture an inconsistent mix of old and new data.',
      'Do not assume “repeatable read” means the same thing in two databases.',
      'Locks and compare-and-set do not apply when several replicas accept writes concurrently; last write wins is prone to losing updates.',
    ],
    how: [
      'Read committed (common implementation): hold row locks for writes until commit or abort, and serve readers the last committed value.',
      'Snapshot isolation (PostgreSQL-style example): tag row versions with created-by and deleted-by transaction IDs; a reader sees a version whose creator committed before it started, unless its deleter also had.',
      'Lost updates: use an atomic update, SELECT … FOR UPDATE inside the writing transaction, automatic lost-update detection, or a versioned compare-and-set against the current value.',
    ],
    tradeoffs: [
      'Read locks would stop dirty reads but let one long writer stall many readers; keeping old values avoids that.',
      'MVCC can keep several versions per row and needs garbage collection to remove old ones.',
      'Lost-update detection aborts a transaction, and a failed compare-and-set has no effect; either way the work must be retried.',
    ],
    facts: ['f2', 'f3', 'f12', 'f13', 'f15', 'f16', 'f17', 'f18', 'f20', 'f22', 'f24', 'f27', 'f29', 'f30', 'f31', 'f32', 'f33'],
  },
  quiz: [
    {
      q: 'Alice reads one account before a transfer commits and the other after it, and sees $100 missing. Which level prevents this?',
      options: ['Read uncommitted', 'Read committed', 'Snapshot isolation', 'None; it cannot be prevented'],
      answer: 2,
      explain: 'This is read skew. Read committed allows it because each value was committed when read. Snapshot isolation reads both accounts from one consistent point in time.',
      facts: ['f14', 'f15', 'f17'],
    },
    {
      q: 'Under snapshot isolation, transaction 12 started before transaction 13. Transaction 13 changes account 2 from $500 to $400 and commits. Transaction 12, still using its snapshot, now reads account 2. What does it see?',
      options: [
        '$400, because 13 has committed',
        '$500, because 13 has a later transaction ID, so its changes are invisible to 12',
        'It waits for 13’s row lock to be released',
        'An error, because the row is locked',
      ],
      answer: 1,
      explain: 'Writes from transactions with a later ID are ignored even after they commit: 12 cannot see 13’s deletion of the $500 version or its new $400 version, and reads take no locks.',
      facts: ['f18', 'f21', 'f23'],
    },
    {
      q: 'On a single-leader database, two clients each read a counter of 42 and write back 43. Which of these does NOT reliably prevent the lost update?',
      options: [
        "UPDATE counters SET value = value + 1 WHERE key = 'foo'",
        'SELECT … FOR UPDATE inside the transaction that then writes',
        'Last write wins between replicas',
        'Atomic compare-and-set against the current version number',
      ],
      answer: 2,
      explain: 'Last write wins discards one of the concurrent writes, so it is prone to lost updates. The atomic increment and the FOR UPDATE lock make the cycles take turns; a correct compare-and-set has no effect if the version moved on, so that client retries.',
      facts: ['f27', 'f29', 'f31', 'f32', 'f33', 'f37'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Concurrency issues (race conditions) arise only when one transaction reads data that another is concurrently modifying, or when two transactions try to modify the same data at the same time; transactions that touch different data can safely run in parallel.", cite: "DDIA p.246" },
    { id: 'f2', claim: "Concurrency bugs are hard to find by testing because they only appear when the timing is unlucky, which may be rare and hard to reproduce.", cite: "DDIA p.246" },
    { id: 'f3', claim: "Serializable isolation has a performance cost that many databases do not want to pay, so systems commonly use weaker isolation levels that protect against some concurrency issues but not all.", cite: "DDIA p.246" },
    { id: 'f4', claim: "Bugs caused by weak isolation have caused substantial loss of money and corrupted customer data, and even many popular relational databases usually called \"ACID\" use weak isolation, so they would not necessarily have prevented these bugs.", cite: "DDIA p.247" },
    { id: 'f5', claim: "Read committed is the most basic isolation level and makes two guarantees: reads see only committed data (no dirty reads), and writes overwrite only committed data (no dirty writes).", cite: "DDIA p.247" },
    { id: 'f6', claim: "Some databases offer an even weaker level called read uncommitted, which prevents dirty writes but not dirty reads.", cite: "DDIA p.247" },
    { id: 'f7', claim: "Under read committed, a transaction's writes become visible to others only when it commits, and then all at once; in DDIA's example user 1 sets x = 3, but user 2 still reads the old value 2 until user 1 commits.", cite: "DDIA p.248" },
    { id: 'f8', claim: "Dirty reads are harmful because another transaction may see some of a multi-object update but not the rest, and may see data that is later rolled back and was never really committed.", cite: "DDIA p.248" },
    { id: 'f9', claim: "A dirty write is a later write overwriting a value written by a transaction that has not yet committed; read committed prevents it, usually by delaying the second write until the first transaction commits or aborts.", cite: "DDIA p.248" },
    { id: 'f10', claim: "In DDIA's used-car example, Alice and Bob buy the same car at once; with dirty writes the listing ends up awarded to Bob while the invoice goes to Alice.", cite: "DDIA p.249" },
    { id: 'f11', claim: "Read committed does not prevent the race between two concurrent counter increments, because the second write happens after the first transaction has committed, so it is not a dirty write.", cite: "DDIA p.249" },
    { id: 'f12', claim: "Read committed is the default in Oracle 11g, PostgreSQL, SQL Server 2012, MemSQL and many other databases; most databases prevent dirty writes with row-level locks held until the transaction commits or aborts.", cite: "DDIA p.249" },
    { id: 'f13', claim: "Requiring read locks to prevent dirty reads works badly in practice, because one long write transaction can force many read-only transactions to wait; so most databases instead remember the old committed value and give it to readers until the new value commits, though IBM DB2 and SQL Server with read_committed_snapshot=off do use locks for read committed.", cite: "DDIA p.250" },
    { id: 'f14', claim: "In DDIA's read-skew example, Alice has $500 in each of two accounts while $100 moves between them; she reads one balance before the transfer and the other after, so she sees $500 and $400, a total of $900.", cite: "DDIA pp.250–251" },
    { id: 'f15', claim: "This anomaly is called a non-repeatable read or read skew, and it is considered acceptable under read committed, because each balance Alice saw was committed when she read it; if she reloads a few seconds later the $100 will most likely reappear.", cite: "DDIA p.251" },
    { id: 'f16', claim: "Read skew cannot be tolerated by backups, which copy the database over hours while writes continue and can make inconsistencies permanent on restore, or by analytic queries and integrity checks that scan large parts of the database.", cite: "DDIA p.251" },
    { id: 'f17', claim: "Snapshot isolation, the most common fix for read skew, has each transaction read from a consistent snapshot: all data committed at one point in time, even if the data changes later.", cite: "DDIA p.252" },
    { id: 'f18', claim: "Snapshot isolation is supported by PostgreSQL, MySQL with InnoDB, Oracle, SQL Server and more; implementations typically use write locks to prevent dirty writes, but locks are not required for reads: a key principle is that readers never block writers, and writers never block readers.", cite: "DDIA p.252" },
    { id: 'f19', claim: "Preventing dirty reads needs at most two versions of an object, but snapshot isolation may need several committed versions at once, because different in-progress transactions see the database at different points in time; hence it is called multi-version concurrency control (MVCC).", cite: "DDIA p.252" },
    { id: 'f20', claim: "In the PostgreSQL-style implementation DDIA describes, each transaction gets a unique, always-increasing transaction ID (in PostgreSQL these are 32-bit integers that overflow after about 4 billion transactions, handled by vacuum); each row has a created by and a deleted by field, a delete only marks the row, garbage collection later removes it, and an update becomes a delete plus a create.", cite: "DDIA pp.252–253" },
    { id: 'f21', claim: "In DDIA's example transaction 13 changes account 2 from $500 to $400, so the table holds a $500 row (created by transaction 5) deleted by 13 and a $400 row created by 13, and transaction 12, reading concurrently, still sees $500.", cite: "DDIA pp.253–254" },
    { id: 'f22', claim: "An object is visible to a reader if the transaction that created it had already committed when the reader started, and it is not marked for deletion, or the deleting transaction had not committed when the reader started.", cite: "DDIA p.254" },
    { id: 'f23', claim: "Writes by transactions still in progress when the reader started, by aborted transactions, and by transactions with a later transaction ID are all ignored.", cite: "DDIA p.254" },
    { id: 'f24', claim: "Snapshot isolation is called serializable in Oracle and repeatable read in PostgreSQL and MySQL, because the SQL standard predates snapshot isolation; IBM DB2 uses repeatable read to mean serializability, so nobody really knows what repeatable read means.", cite: "DDIA p.255" },
    { id: 'f25', claim: "CouchDB, Datomic and LMDB use append-only, copy-on-write B-trees, where every write transaction (or batch of transactions) creates a new root, and each root is a consistent snapshot of the database at the time it was created.", cite: "DDIA pp.254–255" },
    { id: 'f26', claim: "The lost update problem occurs when two transactions run a read-modify-write cycle concurrently and the second write does not include the first change, for example incrementing a counter, adding to a list in a JSON document, or two users saving a whole wiki page.", cite: "DDIA p.256" },
    { id: 'f27', claim: "Atomic update operations such as UPDATE counters SET value = value + 1 avoid the read-modify-write cycle in application code, and are usually the best solution where they fit; MongoDB and Redis offer similar atomic operations.", cite: "DDIA p.256" },
    { id: 'f28', claim: "Atomic operations are usually implemented with an exclusive lock on the object from when it is read until the update is applied (sometimes called cursor stability), or by running them all on one thread; ORMs make it easy to write unsafe read-modify-write cycles by accident.", cite: "DDIA pp.256–257" },
    { id: 'f29', claim: "An application can explicitly lock the rows it will update: inside the transaction, SELECT … FOR UPDATE takes a lock on all returned rows, then the application checks its logic (for example whether a game move is valid) and updates them before COMMIT, so a concurrent read of the same object must wait; it is easy to forget a lock somewhere and reintroduce a race.", cite: "DDIA p.257" },
    { id: 'f30', claim: "Instead of forcing read-modify-write cycles to run in sequence, a database can let them run in parallel, detect a lost update and abort the offending transaction so it retries; PostgreSQL's repeatable read, Oracle's serializable and SQL Server's snapshot isolation do this, MySQL/InnoDB's repeatable read does not.", cite: "DDIA p.258" },
    { id: 'f31', claim: "Compare-and-set lets an update happen only if the value has not changed since it was read; if it no longer matches, the update has no effect and the read-modify-write cycle must be retried; but if the database lets the WHERE clause read an old snapshot, it may not prevent lost updates.", cite: "DDIA p.258" },
    { id: 'f32', claim: "In replicated databases with multi-leader or leaderless replication there is no single up-to-date copy, so locks and compare-and-set do not apply; instead concurrent writes can create sibling versions to be merged, commutative atomic operations work well, and last write wins, the default in many replicated databases, is prone to lost updates.", cite: "DDIA p.259" },
    { id: 'f33', claim: "A common form of optimistic concurrency control at the object level gives each object a version number; a transaction updates the object only if the version has not changed, using compare-and-swap, so a transaction that read version 42 writes version 43 or aborts and restarts.", cite: "UDS p.137" },
    { id: 'f34', claim: "MVCC lets a read-only transaction read an immutable, consistent snapshot without blocking or aborting due to a write transaction; because most transactions are read-only, it is the most widely used concurrency control scheme today.", cite: "UDS p.136" },
    { id: 'f35', claim: "Data stores let developers choose weaker isolation levels; you must choose one consciously or the data store will choose for you, for example PostgreSQL's default is read committed.", cite: "UDS p.133" },
    { id: 'f36', claim: "In DDIA's summary, read committed and stronger levels prevent dirty reads; almost all transaction implementations prevent dirty writes; snapshot isolation, usually implemented with MVCC, prevents read skew; and some snapshot isolation implementations prevent lost updates.", cite: "DDIA p.280" },
    { id: 'f37', claim: "In DDIA's Figure 7-1, two clients increment a counter that starts at 42; each reads 42, adds 1 and writes 43, so it should have reached 44 but only reached 43 because of the race condition.", cite: "DDIA pp.239–240" },
  ],
}

export default lesson
