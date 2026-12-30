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

// DDIA's on-call example (shift 1234: Alice, Bob, Carol). Alice's transaction is on top, Bob's at the bottom.
const alice = (extra: Partial<DNode> = {}) => node('alice', 'user', 'Alice (txn)', 1, 2, { state: 'active', ...extra })
const bob = (extra: Partial<DNode> = {}) => node('bob', 'user', 'Bob (txn)', 1, 6, { state: 'active', ...extra })
const db = (extra: Partial<DNode> = {}) => node('db', 'database', 'Doctors DB', 6, 4, extra)
const roster = (sub: string, extra: Partial<DNode> = {}) => node('roster', 'note', 'Shift 1234', 11, 4, { sub, ...extra })
const ea = (label: string, extra: Partial<DEdge> = {}) => edge('a-db', 'alice', 'db', { label, active: true, ...extra })
const eb = (label: string, extra: Partial<DEdge> = {}) => edge('b-db', 'bob', 'db', { label, active: true, ...extra })
const er = (extra: Partial<DEdge> = {}) => edge('db-r', 'db', 'roster', extra)

const lesson: Lesson = {
  num: 50,
  slug: 'write-skew-phantoms-serializability',
  title: 'Write skew, phantoms & serializability (serial execution, 2PL, SSI)',
  summary: 'Find the race that snapshot isolation misses, see why phantom rows can’t be locked by a plain row lock, and compare the three common ways databases provide serializability.',
  level: 'Advanced',
  minutes: 16,
  prereqs: ['weak-isolation'],
  learn: [
    'Write skew: two safe-looking checks that break a rule',
    'Phantoms: when a row lock has nothing to lock',
    'Serial execution: one thread, stored procedures',
    'Two-phase locking and index-range locks',
    'SSI: run optimistically, abort on a risky conflict',
  ],
  steps: [
    step({
      id: 'on-call',
      short: 'One must stay on call',
      kind: 'problem',
      title: 'The hospital rule: at least one doctor on call',
      body: [
        'A hospital app tracks on-call shifts. The rule: there must always be **at least one** doctor on call. A doctor may go off call only if a colleague stays on.',
        'For shift 1234, Alice and Bob are on call and Carol is not. Both Alice and Bob feel unwell and tap “go off call” at almost the same moment.',
      ],
      metrics: [metric('oncall', 'Doctors on call', '2', ['f2'])],
      facts: ['f1', 'f2'],
      scene: scene(
        'DDIA’s Figure 7-8 roster: Alice and Bob are on call for shift 1234, Carol is not, and both Alice and Bob ask to go off call.',
        [alice(), bob(), db({ state: 'active' }), roster('Alice ✓ · Bob ✓ · Carol ✗')],
        [ea('go off call'), eb('go off call'), er()],
        [packet('a-db'), packet('b-db', { delayMs: 150 })],
        ['request'],
      ),
    }),
    step({
      id: 'check-then-write',
      short: 'Check, then update',
      kind: 'naive',
      title: 'First try: check the count, then update your own row',
      body: [
        'Each request runs in a transaction under snapshot isolation: count the doctors on call; if the count is 2 or more, set **my own** `on_call = false`; commit.',
        'Alone, this is correct. Each transaction updates only its own row, so there is no dirty write and no lost update for the database to catch.',
      ],
      whatChanged: ['SELECT count(*) … then UPDATE my row'],
      metrics: [metric('seen', 'Count each one sees', '2', ['f2'])],
      facts: ['f2'],
      scene: scene(
        'Before either commits, both transactions read the count of on-call doctors for shift 1234 from their snapshots and both see 2.',
        [alice({ badge: 'count = 2 ✓' }), bob({ badge: 'count = 2 ✓' }), db({ state: 'active', sub: 'snapshot isolation' }), roster('Alice ✓ · Bob ✓ · Carol ✗')],
        [ea('count on call', { bidirectional: true }), eb('count on call', { bidirectional: true }), er({ active: true })],
        [packet('a-db'), packet('b-db', { delayMs: 150 }), packet('a-db', { style: 'response', reverse: true, delayMs: 1000 }), packet('b-db', { style: 'response', reverse: true, delayMs: 1150 })],
      ),
    }),
    step({
      id: 'write-skew',
      short: 'Nobody on call',
      kind: 'break',
      title: 'Both commit, and nobody is on call',
      body: [
        'Both saw 2, so both went ahead. Alice removed herself, Bob removed himself, both commits succeeded, and the shift now has **zero** doctors on call.',
        'This is **write skew**. The two transactions updated *different* rows, so it is neither a dirty write nor a lost update (those happen when both update the *same* row). If they had run one after the other, the second would have seen a count of 1 and stopped.',
      ],
      callouts: [
        callout('warning', 'Weak isolation does not catch it', 'None of these levels detects write skew automatically: PostgreSQL’s and MySQL/InnoDB’s repeatable read, Oracle’s serializable, SQL Server’s snapshot isolation. (Separately, MySQL/InnoDB’s repeatable read does not even detect lost updates.)', ['f5']),
      ],
      metrics: [metric('oncall', 'Doctors on call', '0', ['f2'], true)],
      facts: ['f2', 'f3', 'f4', 'f5'],
      scene: scene(
        'Each transaction updates only its own row of the Figure 7-8 roster and commits, leaving no doctor on call.',
        [alice({ badge: 'Alice → off' }), bob({ badge: 'Bob → off' }), db(), roster('Alice ✗ · Bob ✗ · Carol ✗', { state: 'failed', badge: '0 on call' })],
        [ea('UPDATE Alice'), eb('UPDATE Bob'), er({ active: true, style: 'error' })],
        [packet('a-db'), packet('b-db', { delayMs: 150 }), packet('db-r', { style: 'error', delayMs: 1000 }), packet('db-r', { style: 'error', delayMs: 1200 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'lock-rows',
      short: 'Lock what you read',
      kind: 'technique',
      title: 'A fix for this case: lock the rows you checked',
      body: [
        'The rule spans several rows, and most databases cannot express a constraint like that. Atomic single-row operations do not help either.',
        'If serializable isolation is not available, the next-best fix is to lock the rows the decision depends on, with a locking read: `SELECT … WHERE on_call AND shift_id = 1234 FOR UPDATE`, then count those rows. Bob’s locking read waits for Alice’s transaction to commit, then reads the current committed rows and finds only one doctor on call. This works because the rows already **exist**; the next step shows when they do not.',
      ],
      whatChanged: ['+ FOR UPDATE on the on-call rows'],
      metrics: [metric('oncall', 'Doctors on call', '1', [], true)],
      facts: ['f2', 'f5', 'f6', 'f7'],
      scene: scene(
        'Alice’s locking read locks the existing on-call rows of the Figure 7-8 roster, so Bob waits and then counts only one doctor on call.',
        [alice({ badge: 'locks on-call rows' }), bob({ state: 'slow', badge: 'waits, then count = 1' }), db({ state: 'active', badge: 'FOR UPDATE' }), roster('Alice ✗ · Bob ✓ · Carol ✗', { state: 'active' })],
        [ea('SELECT … FOR UPDATE'), eb('FOR UPDATE (waits)'), er({ active: true })],
        [packet('a-db'), packet('db-r', { delayMs: 900 }), packet('b-db', { delayMs: 1800 })],
      ),
    }),
    step({
      id: 'phantom',
      short: 'Phantoms',
      kind: 'break',
      title: 'Phantoms: when there is no row to lock',
      body: [
        'Now book meeting room 123 for noon to 1pm. The check is: “are there **zero** overlapping bookings?” If yes, insert one. Two users do this at once, both find nothing, and both insert. The room is double-booked.',
        'The check looked for rows that do *not* exist yet, so a row lock from `FOR UPDATE` had nothing to attach to. A write in one transaction that changes another transaction’s search result is a **phantom**. Usernames and double-spending fail the same way. What can protect the condition itself: a unique constraint where it fits, a range lock on an index (shown below), or pre-created lock rows.',
      ],
      callouts: [
        callout('key-idea', 'The pattern', 'A common pattern: search for rows that meet a condition, decide, then write. The write changes what that search would now return. The steps can come in a different order, as with double-spending.', ['f11']),
        callout('good-to-know', 'Sometimes a constraint is enough', 'For a unique username, a unique constraint makes the second insert fail.', ['f10']),
      ],
      whatChanged: ['Check for absence, then INSERT'],
      metrics: [metric('book', 'Bookings at noon', '2', [], true)],
      facts: ['f8', 'f9', 'f10', 'f11', 'f12', 'f13', 'f14', 'f30'],
      scene: scene(
        'Two users each find no booking for room 123 at noon and each insert one, so the room is double-booked.',
        [
          node('u1', 'user', 'User 1', 1, 2, { state: 'active', badge: '0 found → insert' }),
          node('u2', 'user', 'User 2', 1, 6, { state: 'active', badge: '0 found → insert' }),
          node('bk', 'database', 'Bookings DB', 6, 4),
          node('room', 'note', 'Room 123, 12–1pm', 11, 4, { state: 'failed', sub: '2 bookings', badge: 'double-booked' }),
        ],
        [edge('u1-bk', 'u1', 'bk', { label: 'none? insert', active: true }), edge('u2-bk', 'u2', 'bk', { label: 'none? insert', active: true }), edge('bk-room', 'bk', 'room', { active: true, style: 'error' })],
        [packet('u1-bk'), packet('u2-bk', { delayMs: 150 }), packet('bk-room', { style: 'error', delayMs: 1000 }), packet('bk-room', { style: 'error', delayMs: 1200 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'serializable',
      short: 'Serializable',
      kind: 'technique',
      title: 'The real fix: serializable isolation',
      body: [
        'You could pre-create a lock row for every room and 15-minute slot and lock those (**materializing conflicts**), but that is error-prone and leaks locking into your data model. Treat it as a last resort.',
        '**Serializable** isolation is the clean answer: even if transactions run in parallel, the result is as if they ran one at a time. If each transaction is correct alone, it stays correct together, so the database prevents race conditions between transactions. Snapshot isolation is not enough: it hides phantoms from a read-only repeat of a query, but still allows this predicate-based write skew. Most databases build serializability in one of three common ways.',
      ],
      callouts: [
        callout('key-idea', 'Three common implementations', 'Actually run transactions one at a time, use two-phase locking, or use an optimistic method such as serializable snapshot isolation (SSI).', ['f16']),
      ],
      facts: ['f2', 'f13', 'f14', 'f15', 'f16'],
      scene: scene(
        'Under serializable isolation the two doctors’ transactions on the Figure 7-8 roster behave as if one ran after the other.',
        [alice({ badge: '1st: off call' }), bob({ badge: '2nd: count = 1, stays' }), db({ state: 'active', badge: 'serializable' }), roster('Alice ✗ · Bob ✓ · Carol ✗', { state: 'active' })],
        [ea('transaction'), eb('transaction'), er({ active: true })],
        [packet('a-db'), packet('db-r', { delayMs: 900 }), packet('b-db', { delayMs: 1800 }), packet('db-r', { delayMs: 2700 })],
      ),
    }),
    step({
      id: 'serial',
      short: 'Serial execution',
      kind: 'technique',
      title: 'Way 1: literally run one transaction at a time',
      body: [
        'Remove concurrency: a single thread runs transactions one after another, so the result is serializable by definition. It became practical (around 2007) once RAM was cheap enough to keep active data in memory and OLTP transactions were known to be short.',
        'The app cannot chat back and forth mid-transaction. It sends the whole transaction up front as a **stored procedure**. VoltDB/H-Store, Redis and Datomic work this way.',
      ],
      callouts: [
        callout('warning', 'One core, one slow transaction', 'An unpartitioned serial executor is capped at one CPU core, one slow transaction stalls everything, and data must fit in memory. Partitioning gives each partition its own thread, but VoltDB reports only about 1,000 cross-partition writes per second.', ['f19', 'f21', 'f22']),
      ],
      whatChanged: ['+ Single-threaded executor', '+ Stored procedures'],
      metrics: [metric('xp', 'VoltDB cross-partition writes/s', '≈1,000', ['f21'])],
      facts: ['f2', 'f17', 'f18', 'f19', 'f20', 'f21', 'f22'],
      scene: scene(
        'Both doctors’ stored procedures enter one queue and a single thread runs them in order on the Figure 7-8 roster.',
        [alice({ badge: 'stored procedure' }), bob({ badge: 'stored procedure' }), node('q', 'queue', 'One thread', 6, 4, { state: 'active', sub: 'per partition' }), roster('Alice ✗ · Bob ✓ · Carol ✗', { state: 'active' })],
        [edge('a-q', 'alice', 'q', { active: true }), edge('b-q', 'bob', 'q', { active: true }), edge('q-r', 'q', 'roster', { active: true })],
        [packet('a-q'), packet('b-q', { delayMs: 150 }), packet('q-r', { delayMs: 900 }), packet('q-r', { delayMs: 1800 })],
      ),
    }),
    step({
      id: 'two-phase-locking',
      short: 'Two-phase locking',
      kind: 'technique',
      title: 'Way 2: two-phase locking (2PL)',
      body: [
        'The variant databases use is sometimes called **strong strict 2PL**. Every object has a lock. Reading takes it in **shared** mode, so many readers can proceed together; writing needs it in **exclusive** mode. A writer waits for earlier readers, and a reader waits for an earlier writer. Locks are held until commit or abort: acquired while running, all released at the end, hence “two-phase”.',
        'To stop phantoms, the lock must cover rows that do not exist yet. A shared **predicate lock** covers “room 123, noon–1pm”; several transactions can hold it to search, but an insert that matches must wait. Most 2PL databases approximate it with an **index-range lock**, for example on all of room 123, which is coarser but much cheaper. Here User 2’s insert waits; when User 1 commits, User 2 can only insert after a fresh check finds the new booking.',
      ],
      callouts: [
        callout('good-to-know', '2PL is not 2PC', 'Two-phase locking is about isolation. Two-phase commit is a different protocol for atomic commit across multiple processes.', ['f23']),
      ],
      whatChanged: ['+ Shared/exclusive locks held to commit', '+ Index-range lock on room 123'],
      facts: ['f23', 'f24', 'f25', 'f29', 'f30'],
      scene: scene(
        'User 1 holds a range lock on room 123’s index entry, so User 2’s insert for the same room waits; after User 1 commits, User 2’s fresh check sees the booking.',
        [
          node('u1', 'user', 'User 1', 1, 2, { state: 'active', badge: 'holds range lock' }),
          node('u2', 'user', 'User 2', 1, 6, { state: 'slow', badge: 'waits, re-checks' }),
          node('bk', 'database', 'Bookings DB', 6, 4, { state: 'active', sub: 'index on room_id' }),
          node('room', 'note', 'Room 123, 12–1pm', 11, 4, { state: 'active', sub: '1 booking', badge: 'locked: room 123' }),
        ],
        [edge('u1-bk', 'u1', 'bk', { label: 'search + insert', active: true }), edge('u2-bk', 'u2', 'bk', { label: 'insert (blocked)', style: 'error' }), edge('bk-room', 'bk', 'room', { active: true })],
        [packet('u1-bk'), packet('bk-room', { delayMs: 900 }), packet('u2-bk', { style: 'error', delayMs: 400, dropAt: 0.8 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'cost-of-2pl',
      short: 'The cost of waiting',
      kind: 'tradeoff',
      title: 'Why 2PL is not the default everywhere',
      body: [
        'Throughput and response times are significantly worse than under weak isolation, mostly because transactions that might race must wait for each other. Queues form behind busy objects, and latency becomes unstable at high percentiles. One slow transaction holding many locks can make the rest grind to a halt.',
        'Deadlocks are much more frequent than under lock-based read committed: A waits for B while B waits for A. The database aborts one, and your app must retry it from the start.',
      ],
      callouts: [
        callout('anti-pattern', 'Table-lock fallback', 'With no suitable index for a range lock, the database may lock the entire table: safe, but it stops all other writers.', ['f30']),
      ],
      facts: ['f26', 'f27', 'f28', 'f30'],
      scene: scene(
        'Two transactions each wait for a lock the other holds; the database detects the deadlock and aborts one.',
        [
          node('ta', 'client', 'Txn A', 1, 2, { state: 'slow', badge: 'waits for B' }),
          node('tb', 'client', 'Txn B', 1, 6, { state: 'failed', badge: 'aborted, retry' }),
          node('l1', 'note', 'Row 1', 7, 2, { sub: 'locked by A' }),
          node('l2', 'note', 'Row 2', 7, 6, { sub: 'locked by B' }),
        ],
        [
          edge('ta-l1', 'ta', 'l1', { label: 'holds' }),
          edge('tb-l2', 'tb', 'l2', { label: 'holds' }),
          edge('ta-l2', 'ta', 'l2', { label: 'wants', style: 'error', active: true }),
          edge('tb-l1', 'tb', 'l1', { label: 'wants', style: 'error', active: true }),
        ],
        [packet('ta-l2', { style: 'error', dropAt: 0.7 }), packet('tb-l1', { style: 'error', dropAt: 0.7, delayMs: 200 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'ssi',
      short: 'SSI: check at commit',
      kind: 'technique',
      title: 'Way 3: serializable snapshot isolation (SSI)',
      body: [
        'SSI is **optimistic**. Snapshot reads take no blocking locks, and SSI’s read tracking does not block either. The database tracks what each transaction read, and at commit asks: “could this execution break serializability?” If so, it aborts. Not every overwritten read forces an abort; sometimes the result still fits a serial order. Writes to the same object can still conflict as usual.',
        'In DDIA’s doctor example, both transactions read the index entry for shift 1234, so there are two dependencies: 42’s update to Alice affects 43’s read, and 43’s update to Bob affects 42’s read. Each write notifies the other transaction like a tripwire. 42 commits first, which is fine because 43’s write is not committed yet. When 43 tries to commit, 42’s conflicting write has committed, so 43’s premise “two are on call” is stale: 43 aborts and retries.',
      ],
      callouts: [
        callout('good-to-know', 'Where it runs', 'SSI was first described in 2008. It is PostgreSQL’s serializable level since 9.1, and FoundationDB uses a similar algorithm.', ['f31']),
      ],
      whatChanged: ['+ Read tracking on shift 1234', '+ Both dependencies flagged', '+ Commit-time check'],
      facts: ['f2', 'f31', 'f33', 'f34', 'f35', 'f36', 'f37'],
      scene: scene(
        'Transactions 42 and 43 each affect the other’s read of shift 1234; 42 commits first, so 43’s commit is aborted and retried.',
        [alice({ label: 'Txn 42 (Alice)', badge: 'commit ✓' }), bob({ label: 'Txn 43 (Bob)', state: 'failed', badge: 'ABORT → retry' }), db({ state: 'active', sub: 'tracks reads of 1234' }), roster('Alice ✗ · Bob ✓ · Carol ✗', { state: 'active' })],
        [ea('commit', { bidirectional: true, style: 'response' }), eb('commit', { bidirectional: true, style: 'error' }), er({ active: true })],
        [packet('a-db'), packet('a-db', { style: 'response', reverse: true, delayMs: 900 }), packet('b-db', { delayMs: 1200 }), packet('b-db', { style: 'error', reverse: true, delayMs: 2100 })],
        ['request', 'response', 'error'],
      ),
    }),
    step({
      id: 'compare',
      short: 'Pick your method',
      kind: 'tradeoff',
      title: 'Pessimistic or optimistic?',
      body: [
        '2PL and serial execution are **pessimistic**: if anything might go wrong, wait. SSI is **optimistic**: carry on, then check. Optimistic control tends to win when there is spare capacity and contention is low. Under heavy contention many transactions abort, and near maximum throughput the retries make it worse, so pessimistic can do better.',
        'Under SSI a transaction does not wait for another’s locks, and readers and writers do not block each other, so latency is more predictable than under 2PL. It is not capped at one core either. But its abort rate matters, so read-write transactions must stay fairly short. 2PL’s shared locks still let many readers run at once; it is not one-at-a-time execution.',
      ],
      callouts: [
        callout('key-idea', 'Precision costs bookkeeping', 'Detailed tracking can be precise about which transactions must abort, but costs bookkeeping; coarser tracking is faster but may abort more than strictly necessary.', ['f37']),
      ],
      facts: ['f24', 'f32', 'f33', 'f37', 'f38', 'f39', 'f41'],
      scene: scene(
        'Pessimistic methods make conflicting transactions wait; the optimistic method lets them run and may abort one at commit.',
        [
          node('pes', 'queue', 'Pessimistic', 3, 2, { sub: 'serial / 2PL: waits' }),
          node('opt', 'service', 'Optimistic', 3, 6, { sub: 'SSI: run, then check', state: 'active' }),
          node('db2', 'database', 'Database', 9, 4, { state: 'active' }),
        ],
        [edge('p-db', 'pes', 'db2', { label: 'waits on conflict', active: true }), edge('o-db', 'opt', 'db2', { label: 'in parallel', active: true })],
        [packet('p-db'), packet('p-db', { delayMs: 1200 }), packet('o-db'), packet('o-db', { delayMs: 150 }), packet('o-db', { style: 'error', delayMs: 300, dropAt: 0.9 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'When the decision depends on a read',
      body: [
        'Write skew happens when a transaction reads, decides, and writes, but its premise changes before it commits. Phantoms make it worse because a plain row lock has nothing to attach to. Snapshot isolation does not stop them; serializable isolation is the only level that protects against all of these anomalies.',
        'Run transactions serially if they are tiny, in memory and fit one core per executor (or partition cleanly). Use 2PL with index-range locks if you can tolerate waiting and deadlocks. Use SSI for optimistic serializability with predictable reads, if your read-write transactions are short and contention is low.',
      ],
      callouts: [
        callout('good-to-know', 'Serializability is not free', 'It needs coordination, so a transaction may wait or abort. Strict serializability adds real-time order: once a transaction completes, every later one sees it. Even so, UDS advises: if in doubt, choose strict serializability.', ['f42']),
      ],
      facts: ['f2', 'f11', 'f13', 'f15', 'f22', 'f27', 'f36', 'f39', 'f40', 'f42'],
      scene: scene(
        'The rule holds on the Figure 7-8 roster: at least one doctor stays on call because the database serializes the two decisions. Here Bob’s transaction was retried, as in the SSI example.',
        [alice({ badge: 'off call' }), bob({ badge: 'stays on call' }), db({ state: 'active', badge: 'serializable' }), roster('Alice ✗ · Bob ✓ · Carol ✗', { state: 'active', badge: '1 on call' })],
        [ea('transaction'), eb('retried (SSI example)'), er({ active: true })],
        [packet('a-db'), packet('db-r', { delayMs: 900 }), packet('b-db', { delayMs: 1500 })],
      ),
    }),
  ],
  wwh: {
    why: [
      'Write skew and phantoms slip past read committed and snapshot isolation, so a rule that spans several rows can silently break.',
      'Snapshot isolation hides phantoms only from read-only repeats of a query; serializable isolation makes concurrent database transactions behave as if run one at a time, and is the only level that protects against all these anomalies.',
    ],
    when: [
      'When a transaction reads, checks a condition and writes based on it: on-call rotas, room bookings, usernames, balances.',
      'Serial execution: tiny transactions, data in memory, write load within one CPU core or cleanly partitioned.',
      'SSI: read-heavy work with short read-write transactions and low contention.',
    ],
    whenNot: [
      'A full serializable level is not needed for a rule a unique constraint already enforces, like unique usernames.',
      'Avoid 2PL where you need stable tail latency under contention.',
      'Avoid optimistic methods under heavy contention, where aborts and retries pile up.',
    ],
    how: [
      'Without serializable: lock existing rows you depend on with a locking read (SELECT … FOR UPDATE); for a condition on absent rows use a unique constraint where it fits, or, as a last resort, materialize conflicts as lock rows.',
      'Serial execution: one thread running whole transactions submitted as stored procedures.',
      '2PL (strong strict): shared and exclusive locks held until commit or abort, plus index-range locks to cover phantoms.',
      'SSI: read from a snapshot, track read/write dependencies, and abort at commit when the execution risks breaking serializability.',
    ],
    tradeoffs: [
      'Serial execution: no locking overhead, but each executor is capped at one core, any slow transaction stalls it, and VoltDB reports only about 1,000 cross-partition writes per second.',
      '2PL: the long-standing standard, but readers and writers block each other, tail latency spikes, and deadlocks force retries.',
      'SSI: no waiting for locks and more predictable latency, but aborts waste work under contention.',
    ],
    facts: ['f5', 'f7', 'f8', 'f10', 'f12', 'f13', 'f14', 'f15', 'f19', 'f20', 'f21', 'f22', 'f23', 'f24', 'f25', 'f26', 'f27', 'f28', 'f30', 'f33', 'f35', 'f36', 'f38', 'f39', 'f40', 'f41'],
  },
  quiz: [
    {
      q: 'Under snapshot isolation, Alice and Bob each check “2 doctors on call” before either commits, then each takes only themselves off call. What happens?',
      options: [
        'The database detects a lost update and aborts one',
        'Both commit and no doctor is on call: write skew',
        'The second update is a dirty write and is blocked',
        'Bob’s transaction sees Alice’s change and stops',
      ],
      answer: 1,
      explain: 'They update different rows, so it is neither a dirty write nor a lost update. Even databases whose snapshot isolation detects lost updates do not detect write skew automatically.',
      facts: ['f2', 'f3', 'f5'],
    },
    {
      q: 'A booking check looks for overlapping bookings, finds none, and inserts. If the database only locks the rows a query returns, why doesn’t SELECT … FOR UPDATE prevent a double booking?',
      options: [
        'FOR UPDATE only works under read committed',
        'The query returned no rows, so there is nothing to lock',
        'FOR UPDATE locks the whole table',
        'Bookings are append-only',
      ],
      answer: 1,
      explain: 'The conflict is a phantom: a row that does not exist yet. Protecting the condition needs a predicate or index-range lock, a materialized lock row, or serializable isolation.',
      facts: ['f12', 'f13', 'f14', 'f29', 'f30'],
    },
    {
      q: 'How does serializable snapshot isolation (SSI) differ from two-phase locking?',
      options: [
        'SSI blocks readers while a writer holds a lock',
        'SSI runs all transactions on one thread',
        'SSI lets transactions run without waiting for locks and may abort one at commit if the execution risks breaking serializability',
        'SSI only prevents dirty reads',
      ],
      answer: 2,
      explain: 'SSI is optimistic: reads come from a snapshot, and the database checks read/write dependencies at commit, as when transaction 43 aborts on a stale premise. 2PL is pessimistic and makes conflicting transactions wait.',
      facts: ['f32', 'f33', 'f34', 'f36', 'f38'],
    },
  ],
  sources: [
    { id: 'f1', claim: "In DDIA's on-call example a hospital must always have at least one doctor on call, and a doctor may give up a shift only if at least one colleague stays on call.", cite: "DDIA pp.259–260" },
    { id: 'f2', claim: "In DDIA's Figure 7-8, shift 1234 has three doctors: Alice and Bob on call and Carol not on call. Alice and Bob request leave at about the same time; under snapshot isolation each transaction counts the doctors on call for shift 1234 before either commits, both see 2, each updates only its own record to go off call, both commit, and no doctor is left on call.", cite: "DDIA p.260" },
    { id: 'f3', claim: "This anomaly is write skew: it is neither a dirty write nor a lost update, because the two transactions update two different objects; it is a race condition, since run one after the other the second doctor would have been stopped.", cite: "DDIA pp.260–261" },
    { id: 'f4', claim: "Write skew can occur when two transactions read the same objects and then update some of them (possibly different ones); it generalizes the lost update: in the special case where both update the same object, you get a dirty write or a lost update, depending on the timing.", cite: "DDIA p.261" },
    { id: 'f5', claim: "Atomic single-object operations do not prevent write skew, and the automatic lost-update detection found in some snapshot isolation implementations does not help either: write skew is not automatically detected in PostgreSQL's repeatable read, MySQL/InnoDB's repeatable read, Oracle's serializable or SQL Server's snapshot isolation; preventing it automatically requires true serializable isolation.", cite: "DDIA p.261" },
    { id: 'f6', claim: "Most databases have no built-in constraint that spans multiple objects, such as \"at least one doctor on call\"; triggers or materialized views can approximate one but the result can be hacky.", cite: "DDIA p.261" },
    { id: 'f7', claim: "If serializable isolation is not available, the second-best option is to explicitly lock the rows the transaction depends on, for example SELECT * FROM doctors WHERE on_call = true AND shift_id = 1234 FOR UPDATE.", cite: "DDIA p.261" },
    { id: 'f8', claim: "Other write-skew examples are a meeting-room booking that checks for overlapping bookings before inserting, two figures moved to the same board position in a multiplayer game, two users claiming the same username, and double-spending, where two spending items inserted concurrently push a balance negative.", cite: "DDIA pp.262–263" },
    { id: 'f9', claim: "Snapshot isolation does not prevent another user from concurrently inserting a conflicting meeting-room booking; guaranteeing no scheduling conflicts again needs serializable isolation.", cite: "DDIA p.262" },
    { id: 'f10', claim: "For claiming a username, a unique constraint is a simple solution: the second transaction to register the name aborts for violating the constraint.", cite: "DDIA p.263" },
    { id: 'f11', claim: "The write-skew examples follow a similar pattern, although the steps may occur in a different order: a SELECT checks a requirement by searching for matching rows, the application decides based on the result, it writes (INSERT, UPDATE or DELETE) and commits, and that write changes the result the SELECT would now return.", cite: "DDIA p.263" },
    { id: 'f12', claim: "When a transaction checks for the absence of rows and then adds a matching row, SELECT FOR UPDATE has nothing to lock, because the query returned no rows.", cite: "DDIA p.264" },
    { id: 'f13', claim: "A phantom is a write in one transaction that changes the result of a search query in another; snapshot isolation avoids phantoms in read-only queries, but in read-write transactions like the write-skew examples, phantoms can lead to tricky cases of write skew.", cite: "DDIA p.264" },
    { id: 'f14', claim: "Materializing conflicts turns a phantom into a lock conflict on concrete rows, for example by creating a row for every room and 15-minute slot for the next 6 months and locking the slots before booking; it is hard and error-prone and leaks concurrency control into the data model, so it should be a last resort, and serializable isolation is much preferable.", cite: "DDIA p.264" },
    { id: 'f15', claim: "Serializable isolation is usually regarded as the strongest level: even if transactions run in parallel, the result is the same as running them one at a time, so if each transaction is correct alone it stays correct concurrently, and the database prevents all possible race conditions.", cite: "DDIA p.265" },
    { id: 'f16', claim: "Most databases that provide serializability use one of three techniques: literally executing transactions in serial order, two-phase locking, or optimistic concurrency control such as serializable snapshot isolation (SSI).", cite: "DDIA p.265" },
    { id: 'f17', claim: "Actual serial execution removes concurrency by running one transaction at a time on a single thread, which is serializable by definition; designers decided around 2007 that this was feasible.", cite: "DDIA pp.265–266" },
    { id: 'f18', claim: "Serial execution became feasible because RAM became cheap enough to keep the active dataset in memory, and because OLTP transactions are usually short with few reads and writes, while long analytic queries can run on a snapshot outside the serial loop.", cite: "DDIA p.266" },
    { id: 'f19', claim: "Serial transaction execution is used in VoltDB/H-Store, Redis and Datomic; it can beat a concurrent system by avoiding locking overhead, but its throughput is limited to one CPU core.", cite: "DDIA p.266" },
    { id: 'f20', claim: "Systems with single-threaded serial execution do not allow interactive multi-statement transactions; the application submits the whole transaction ahead of time as a stored procedure, which runs fast if its data is in memory.", cite: "DDIA p.267" },
    { id: 'f21', claim: "Partitioning can give each partition its own transaction thread, so throughput can scale linearly with CPU cores, but transactions that touch several partitions must run in lock-step across them; VoltDB reports about 1,000 cross-partition writes per second, orders of magnitude below its single-partition throughput, and adding machines does not increase it.", cite: "DDIA p.269" },
    { id: 'f22', claim: "Serial execution works only if every transaction is small and fast (one slow transaction stalls all processing), the active dataset fits in memory, and write throughput fits on one CPU core or transactions can be partitioned without cross-partition coordination.", cite: "DDIA p.269" },
    { id: 'f23', claim: "For around 30 years two-phase locking (2PL) was the only widely used algorithm for serializability in databases; despite the similar name, 2PL is completely different from two-phase commit (2PC), which UDS describes as a protocol for atomic transaction commits across multiple processes.", cite: "DDIA p.270; UDS p.138" },
    { id: 'f24', claim: "In 2PL, several transactions can read the same object concurrently as long as nobody writes it, but writing needs exclusive access: a writer waits for transactions that have read the object to commit or abort, and a reader waits for a transaction that has written it, so readers and writers block each other, unlike snapshot isolation.", cite: "DDIA p.270" },
    { id: 'f25', claim: "The 2PL DDIA describes is sometimes called strong strict two-phase locking (SS2PL): a lock per object in shared mode for reads or exclusive mode for writes, with every lock held until the transaction commits or aborts, so locks are acquired while it runs and all released at the end, hence \"two-phase\"; it is used by serializable in MySQL (InnoDB) and SQL Server and repeatable read in DB2.", cite: "DDIA pp.270–271" },
    { id: 'f26', claim: "Under 2PL two transactions can each wait for the other's lock (deadlock); the database detects this and aborts one of them, which the application must retry.", cite: "DDIA p.271" },
    { id: 'f27', claim: "The big downside of 2PL is performance: throughput and response times are significantly worse than under weak isolation, partly from lock overhead but mostly from reduced concurrency, since any two transactions that might race must wait for each other.", cite: "DDIA p.271" },
    { id: 'f28', claim: "Under 2PL a queue may form when several transactions want the same object, and databases running 2PL can have unstable latencies and be very slow at high percentiles under contention; one slow transaction, or one that takes many locks, can make the rest of the system grind to a halt, and deadlocks are much more frequent than under lock-based read committed.", cite: "DDIA p.272" },
    { id: 'f29', claim: "A serializable database must prevent phantoms; a predicate lock belongs to all objects matching a search condition, including objects that do not exist yet; a reader takes it in shared mode, and a transaction that wants to insert, update or delete a matching object must wait for the holder to commit or abort; 2PL with predicate locks prevents all forms of write skew.", cite: "DDIA pp.272–273" },
    { id: 'f30', claim: "Predicate locks perform poorly, so most 2PL databases use index-range (next-key) locking, which safely approximates the predicate by locking a bigger set, for example all bookings for room 123 or all rooms from noon to 1pm, via a lock on an index entry or range; with no suitable index the database can fall back to a shared lock on the whole table.", cite: "DDIA pp.273–274" },
    { id: 'f31', claim: "Serializable snapshot isolation (SSI) provides full serializability with only a small performance penalty compared to snapshot isolation; it was first described in 2008, is the serializable level in PostgreSQL since 9.1, and FoundationDB uses a similar algorithm.", cite: "DDIA p.274" },
    { id: 'f32', claim: "2PL is pessimistic: it waits whenever something might go wrong; serial execution is pessimistic to the extreme, like an exclusive lock on the whole database or partition, offset by very fast transactions.", cite: "DDIA p.274" },
    { id: 'f33', claim: "SSI is optimistic: transactions continue instead of blocking, and at commit the database checks whether isolation was violated and aborts the transaction if so; optimistic control performs badly under high contention and near maximum throughput the load from retried transactions makes it worse, but it tends to beat pessimistic control with spare capacity and low contention.", cite: "DDIA p.275" },
    { id: 'f34', claim: "Under snapshot isolation a transaction may act on a premise, such as \"two doctors are on call\", that is no longer true when it commits, so SSI must detect when a transaction may have acted on an outdated premise and abort it.", cite: "DDIA pp.275–276" },
    { id: 'f35', claim: "SSI detects stale MVCC reads by tracking when a transaction ignores another's uncommitted writes and aborting it at commit if those writes have since committed; it waits until commit because a read-only transaction need not be aborted.", cite: "DDIA p.276" },
    { id: 'f36', claim: "SSI also detects writes that affect prior reads: it records which transactions read an index entry such as shift_id 1234, and a writer notifies those readers like a tripwire rather than blocking; in DDIA's Figure 7-11, transaction 43 notifies 42 that its read is outdated and vice versa, 42 commits first, and when 43 tries to commit, 42's conflicting write has committed, so 43 must abort.", cite: "DDIA pp.277–278" },
    { id: 'f37', claim: "SSI trades precision for overhead: tracking each transaction's reads and writes in detail lets the database be precise about which transactions need to abort but the bookkeeping can become significant, while less detailed tracking is faster but may abort more transactions than strictly necessary; sometimes reading overwritten data can still be proven serializable, which PostgreSQL uses to reduce unnecessary aborts.", cite: "DDIA p.278" },
    { id: 'f38', claim: "Compared to 2PL, under SSI a transaction does not block waiting for locks held by another, and as under snapshot isolation writers don't block readers and vice versa, so query latency is more predictable; compared to serial execution, SSI is not limited to one CPU core, and FoundationDB distributes conflict detection across machines.", cite: "DDIA pp.278–279" },
    { id: 'f39', claim: "The abort rate significantly affects SSI's performance, so read-write transactions must be fairly short, though SSI is probably less sensitive to slow transactions than 2PL or serial execution.", cite: "DDIA p.279" },
    { id: 'f40', claim: "In DDIA's summary, only serializable isolation prevents write skew, phantoms in write skew need special treatment such as index-range locks, and only serializable isolation protects against all the anomalies discussed.", cite: "DDIA p.280" },
    { id: 'f41', claim: "An optimistic protocol suits read-heavy workloads or writes that rarely conflict, while a pessimistic protocol is more efficient for conflict-heavy workloads because it avoids wasted work.", cite: "UDS p.135" },
    { id: 'f42', claim: "Serializability guarantees that transactions have the same effect as running serially in some order; strict serializability adds the real-time guarantee of linearizability, so a completed transaction's effects are immediately visible to all later transactions; (strict) serializability is slow because it needs coordination, which creates contention: a transaction may have to wait for others or even abort; if in doubt, UDS advises choosing strict serializability.", cite: "UDS p.133" },
  ],
}

export default lesson
