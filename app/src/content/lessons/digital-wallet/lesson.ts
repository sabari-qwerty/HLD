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

// The book's running example (SDI2 ch28) moves $1 from account A to account C. The starting balances (A: $1, C: $0)
// come from the book's TC/C example (f13, f16) and are borrowed for the Redis steps as illustrative values.
const client = (extra: Partial<DNode> = {}) => node('client', 'user', 'User A', 0, 4, { tag: 'send $1 to C', ...extra })
const walletSvc = (extra: Partial<DNode> = {}) => node('wallet', 'service', 'Wallet service', 3, 4, { sub: 'stateless', ...extra })
const zk = (extra: Partial<DNode> = {}) => node('zk', 'note', 'ZooKeeper', 3, 1, { sub: 'partition map', ...extra })
const storeA = (kind: DNode['kind'], extra: Partial<DNode> = {}) => node('a', kind, 'Account A', 8, 2, extra)
const storeC = (kind: DNode['kind'], extra: Partial<DNode> = {}) => node('c', kind, 'Account C', 8, 6, extra)
const toA = (extra: Partial<DEdge> = {}) => edge('w-a', 'wallet', 'a', extra)
const toC = (extra: Partial<DEdge> = {}) => edge('w-c', 'wallet', 'c', extra)
const submit = (extra: Partial<DEdge> = {}) => edge('cl-w', 'client', 'wallet', { label: 'balance_transfer', ...extra })

// Event sourcing pipeline nodes.
const cmdQ = (extra: Partial<DNode> = {}) => node('cmdq', 'queue', 'Command queue', 3, 4, { sub: 'FIFO', ...extra })
const sm = (extra: Partial<DNode> = {}) => node('sm', 'worker', 'State machine', 6, 4, { sub: 'deterministic', ...extra })
const evQ = (extra: Partial<DNode> = {}) => node('evq', 'topic', 'Event list', 9, 2, { sub: 'immutable', ...extra })
const state = (extra: Partial<DNode> = {}) => node('state', 'database', 'State', 9, 6, { sub: 'balances', ...extra })
const esEdges = (o: Partial<Record<string, Partial<DEdge>>> = {}) => [
  edge('cl-q', 'client', 'cmdq', { label: 'command', ...o['cl-q'] }),
  edge('q-sm', 'cmdq', 'sm', o['q-sm']),
  edge('sm-ev', 'sm', 'evq', { label: 'events', ...o['sm-ev'] }),
  edge('sm-st', 'sm', 'state', { label: 'apply', ...o['sm-st'] }),
]

const lesson: Lesson = {
  num: 115,
  slug: 'digital-wallet',
  title: 'Digital wallet',
  summary: 'Move money between wallets, with a design target of a million transfers a second, without losing a cent: from sharded Redis to distributed transactions (2PC, TC/C, Saga) to event sourcing that can replay every balance for an auditor.',
  level: 'Advanced',
  minutes: 18,
  prereqs: ['write-skew-phantoms-serializability', 'event-sourcing-replay', 'sagas', 'consensus-leader-election', 'payment-system'],
  learn: [
    'Why one transfer touching two shards breaks naive designs',
    'How 2PC commits atomically, and how TC/C and Saga compensate',
    'Event sourcing: commands, events, state and replay',
    'CQRS read views, snapshots and Raft replication',
    'The trade-offs between auditability, latency and complexity',
  ],
  steps: [
    step({
      id: 'wallet-transfers',
      short: 'Wallet to wallet',
      kind: 'problem',
      title: 'Send $1 from one wallet to another, with a target of a million a second',
      body: [
        'Payment platforms usually give each user a wallet. On a platform like PayPal you can send money straight to another user’s wallet, which is faster than a bank-to-bank transfer and usually has no extra fee.',
        'The book’s interview sets design targets of **1,000,000 transfers per second** and at least 99.99% reliability, plus transactional guarantees. If you assume one database node handles 1,000 TPS, and each transfer is two operations (take from A, add to C), you need around **2,000 nodes**.',
      ],
      callouts: [
        callout('key-idea', 'Prove it, don’t just do it', 'Reconciliation only shows that numbers differ, not why. So the book also asks for reproducibility: rebuild any past balance by replaying data from the very beginning.', ['f3']),
      ],
      metrics: [
        metric('tps', 'Target transfers/s', '1,000,000', ['f2']),
        metric('nodes', 'DB nodes at 1,000 TPS each', '2,000', ['f4'], true),
      ],
      facts: ['f1', 'f2', 'f3', 'f4', 'f5', 'f13'],
      scene: scene(
        'Two wallets on one payment platform; user A sends $1 to account C. Starting balances A: $1, C: $0 come from the book’s TC/C example.',
        [client({ state: 'active' }), walletSvc({ state: 'active' }), storeA('database', { badge: 'A: $1' }), storeC('database', { badge: 'C: $0' })],
        [submit({ active: true }), toA({ label: 'A − $1' }), toC({ label: 'C + $1' })],
        [packet('cl-w'), packet('w-a', { delayMs: 900 }), packet('w-c', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'redis-shards',
      short: 'Sharded Redis',
      kind: 'naive',
      title: 'First try: balances in a sharded Redis cluster',
      body: [
        'Keep a map of user → balance in memory. One Redis node can’t take a million TPS, so spread accounts over many nodes by hashing the account ID modulo the number of partitions. ZooKeeper stores the partition map.',
        'A stateless wallet service validates each transfer and issues two commands: subtract $1 on A’s node and add $1 on C’s node. Wallet servers scale out easily.',
      ],
      whatChanged: ['+ Redis cluster, hashed by account', '+ ZooKeeper partition map'],
      facts: ['f6', 'f7', 'f13'],
      scene: scene(
        'A stateless wallet service looks up the partition map and updates A and C on two different Redis nodes. Balances are illustrative, borrowed from the book’s TC/C example.',
        [client({ state: 'active' }), walletSvc({ state: 'active' }), zk(), storeA('cache', { sub: 'Redis node 1', badge: 'A: $1' }), storeC('cache', { sub: 'Redis node 2', badge: 'C: $0' })],
        [submit({ active: true }), edge('w-zk', 'wallet', 'zk', { label: 'which node?' }), toA({ label: 'A − $1', active: true }), toC({ label: 'C + $1', active: true })],
        [packet('cl-w'), packet('w-zk', { delayMs: 900 }), packet('w-a', { delayMs: 1500 }), packet('w-c', { delayMs: 1900 })],
        ['request'],
      ),
    }),
    step({
      id: 'half-transfer',
      short: 'Crash mid-transfer',
      kind: 'break',
      title: 'The service crashes between the two updates',
      body: [
        'Nothing ties the two updates together. If the wallet service crashes after taking $1 from A but before adding it to C, the transfer is left incomplete: $1 has left A but never reached C.',
        'Switching each Redis node for a relational database helps only partly. Each database is transactional on its own, but a transfer still touches two different databases with no guarantee that both updates happen.',
      ],
      callouts: [
        callout('warning', 'Two nodes, one transaction', 'The book’s interviewer’s verdict: the two updates need to be in a single atomic transaction.', ['f8']),
      ],
      metrics: [metric('sum', 'A + C after crash (illustrative)', '$0', [], true)],
      facts: ['f8', 'f9'],
      scene: scene(
        'The wallet service fails after debiting A; the credit to C never happens. Balances are illustrative, borrowed from the book’s TC/C example.',
        [client(), walletSvc({ state: 'failed', badge: 'crashed' }), zk(), storeA('cache', { sub: 'Redis node 1', badge: 'A: $0' }), storeC('cache', { sub: 'Redis node 2', badge: 'C: $0' })],
        [submit(), edge('w-zk', 'wallet', 'zk'), toA({ label: 'A − $1 ✓' }), toC({ label: 'C + $1 ✗', broken: true, style: 'error' })],
        [packet('w-a'), packet('w-c', { style: 'error', delayMs: 900, dropAt: 0.4 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'two-phase-commit',
      short: 'Two-phase commit',
      kind: 'technique',
      title: 'Two-phase commit: everyone prepares, then everyone commits',
      body: [
        'Put balances in relational databases and let the wallet service act as **coordinator**. It writes to both databases, which lock the rows. Then it asks both to **prepare**. If both say yes, it tells both to **commit**. If either says no, both **abort**.',
        'This is the low-level fix: the database does the work, but it needs special prepare support (such as the X/Open XA standard).',
      ],
      callouts: [
        callout('anti-pattern', 'Locks held for a long time', 'The book says 2PC’s biggest problem is performance: locks can be held for a very long time while waiting for other nodes. And if the coordinator crashes, it can be a single point of failure.', ['f11']),
      ],
      whatChanged: ['Redis → relational DBs', '+ Coordinator: prepare → commit'],
      facts: ['f9', 'f10', 'f11'],
      scene: scene(
        'The wallet service coordinates a two-phase commit across the databases holding A and C; both hold locks until commit.',
        [client(), walletSvc({ state: 'active', sub: 'coordinator' }), storeA('database', { state: 'slow', badge: 'locked' }), storeC('database', { state: 'slow', badge: 'locked' })],
        [submit(), toA({ label: 'prepare / commit', active: true, bidirectional: true }), toC({ label: 'prepare / commit', active: true, bidirectional: true })],
        [packet('w-a'), packet('w-c'), packet('w-a', { style: 'response', reverse: true, delayMs: 900 }), packet('w-c', { style: 'response', reverse: true, delayMs: 900 })],
      ),
    }),
    step({
      id: 'try-confirm-cancel',
      short: 'Try-Confirm/Cancel',
      kind: 'technique',
      title: 'TC/C: reserve first, then confirm or undo',
      body: [
        '**Try-Confirm/Cancel** splits the transfer into separate local transactions that the application drives. **Try** takes $1 from A and sends C a no-op. If both reply yes, **Confirm** adds $1 to C. If Try fails, **Cancel** adds the $1 back to A if the debit happened, and sends C a no-op. A committed transaction can’t be undone, only reversed by a new one.',
        'Order matters. The book tests three Try choices for this transfer, and only “take from A first” is valid: adding to C first could let someone spend that dollar before a Cancel can take it back. The progress of each transfer goes into a **phase status table**, usually in the database of the account being debited. In this lesson’s reading, that lets a restarted wallet service see that Confirm was decided and retry it, rather than cancel.',
      ],
      callouts: [
        callout('good-to-know', 'The books look wrong for a moment', 'After Try, A + C is $0: the dollar is in flight. TC/C lets the application see this unbalanced state, and Confirm restores it.', ['f16']),
        callout('warning', 'Cancel can beat Try', 'A delayed network can deliver Cancel before Try. The fix is that Cancel leaves an out-of-order flag, and a later Try sees it and fails.', ['f18']),
      ],
      whatChanged: ['+ Try / Confirm / Cancel', '+ Phase status table'],
      metrics: [metric('after-try', 'A + C after Try', '$0', ['f16'])],
      facts: ['f12', 'f13', 'f14', 'f15', 'f16', 'f17', 'f18'],
      scene: scene(
        'Try debits A and sends a no-op to C; Confirm then credits C. Each phase is its own local transaction, tracked in a phase status table.',
        [client(), walletSvc({ state: 'active', sub: 'TC/C coordinator' }), node('phase', 'database', 'Phase status', 3, 1, { state: 'new', sub: 'on A’s database' }), storeA('database', { state: 'active', badge: 'Try: A − $1' }), storeC('database', { state: 'active', badge: 'Confirm: C + $1' })],
        [submit(), edge('w-ph', 'wallet', 'phase', { label: 'record phase', active: true }), toA({ label: '1. Try', active: true }), toC({ label: '2. Confirm', active: true })],
        [packet('w-ph'), packet('w-a', { delayMs: 700 }), packet('w-c', { delayMs: 1800 })],
        ['request'],
      ),
    }),
    step({
      id: 'saga',
      short: 'Saga',
      kind: 'technique',
      title: 'Saga: run steps in order, compensate backwards on failure',
      body: [
        'A **Saga** runs the steps in a fixed order, each as its own local transaction: first A − $1, then C + $1. If a step fails, it rolls back in reverse order, running a compensating transaction for each step that already committed. So n steps need 2n operations ready.',
        'A single **orchestrator** can drive the steps, or services can react to each other’s events (**choreography**). The book says orchestration handles complexity well and is usually preferred for a wallet. See lesson 64 on sagas.',
      ],
      callouts: [
        callout('key-idea', 'TC/C or Saga?', 'Saga steps run one after another, while TC/C can run them in parallel. For a two-step transfer either works. For a latency-sensitive system with many services, TC/C might be the better option.', ['f21']),
      ],
      whatChanged: ['+ Saga orchestrator', 'Compensations: A + $1, C − $1'],
      facts: ['f19', 'f20', 'f21'],
      scene: scene(
        'A saga orchestrator runs A − $1, then C + $1; on an error it runs the compensations in reverse.',
        [client(), walletSvc({ state: 'active', label: 'Saga orchestrator', sub: 'linear order' }), storeA('database', { state: 'active', badge: 'A − $1 (undo: A + $1)' }), storeC('database', { state: 'active', badge: 'C + $1 (undo: C − $1)' })],
        [submit(), toA({ label: 'step 1', active: true }), toC({ label: 'step 2', active: true })],
        [packet('w-a'), packet('w-a', { style: 'response', reverse: true, delayMs: 900 }), packet('w-c', { delayMs: 1800 })],
      ),
    }),
    step({
      id: 'auditor-questions',
      short: 'The auditor calls',
      kind: 'break',
      title: 'Consistent, yes. But can you explain a balance from last March?',
      body: [
        'Transfers now reach a consistent outcome, but each one saves the updated balance in place. It is hard to tell why a balance changed, and its history is lost on every update.',
        'Auditors may ask: what was the balance at any given time? How do you know past and current balances are right? How do you prove the logic is still right after a code change? A table of current balances can’t answer any of these.',
      ],
      metrics: [metric('history', 'Past balances kept', 'none', [], true)],
      facts: ['f22', 'f38', 'f40'],
      scene: scene(
        'An auditor asks for a past balance, but the databases only hold the latest numbers.',
        [node('auditor', 'user', 'Auditor', 0, 4, { tag: 'balance on 1 March?' }), walletSvc({ state: 'slow', badge: 'no history' }), storeA('database', { badge: 'A: $0 (now)' }), storeC('database', { badge: 'C: $1 (now)' })],
        [edge('au-w', 'auditor', 'wallet', { label: 'why is A $0?', active: true }), toA({ broken: true }), toC({ broken: true })],
        [packet('au-w'), packet('au-w', { style: 'error', reverse: true, delayMs: 900 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'event-sourcing',
      short: 'Event sourcing',
      kind: 'technique',
      title: 'Event sourcing: store what happened, derive the balance',
      body: [
        'A **command** is a request from outside, like “send $1 from A to C”. It goes into a FIFO queue. It is not yet a fact, because it might be invalid, for example if it would make A’s balance negative.',
        'A **state machine** validates each command in order, reading the current balances to do so. Handling a command may use outside inputs, but its result is recorded as **events**, facts in the past tense: “A:−$1” and “C:+$1”. In this lesson’s design, both events of one transfer go into the immutable list in a single durable append, so the list never holds half a transfer. Applying events to the **state** (the balances) is deterministic. Lesson 68 covers event sourcing and replay in depth.',
      ],
      callouts: [
        callout('key-idea', 'Replay gives the same answer', 'The event list is immutable and applying events is deterministic, so replaying from the start rebuilds exactly the same balances every time. Replay reproduces what was recorded, mistakes included, so it is a check, not a repair.', ['f27']),
      ],
      whatChanged: ['+ Command queue', '+ State machine', '+ Immutable event list'],
      facts: ['f23', 'f24', 'f25', 'f26', 'f27'],
      scene: scene(
        'A transfer command is validated by the state machine into two events, stored together in one append and then applied to the balances.',
        [client({ x: 0 }), cmdQ({ state: 'new' }), sm({ state: 'active' }), evQ({ state: 'new', badge: 'A:−$1, C:+$1' }), state()],
        esEdges({ 'cl-q': { active: true }, 'q-sm': { active: true }, 'sm-ev': { active: true }, 'sm-st': { active: true } }),
        [packet('cl-q'), packet('q-sm', { delayMs: 900 }), packet('sm-ev', { delayMs: 1800 }), packet('sm-st', { delayMs: 2700 })],
      ),
    }),
    step({
      id: 'cqrs-replay',
      short: 'CQRS, replay, snapshot',
      kind: 'technique',
      title: 'Publish events, let read views rebuild state',
      body: [
        'Replay answers the auditor. Replay up to a date to get the balance then. Recompute balances from the events to check them. Run old and new code over the same events and compare. Because of this, the book says event sourcing is often the de facto choice for wallets.',
        'With **CQRS**, one state machine owns writes, and many **read-only state machines** consume the published events to build their own views, such as a balance-query database. They lag a little and catch up as long as they keep consuming the events, so reads are eventually consistent. A periodic **snapshot**, often at 00:00 for finance, means replay can start from the snapshot instead of from the beginning.',
      ],
      whatChanged: ['+ Read-only state machines', '+ Daily snapshot'],
      facts: ['f28', 'f29', 'f32'],
      scene: scene(
        'Events are published to a read-only state machine that builds a balance view; a nightly snapshot speeds up replay.',
        [client({ x: 0 }), cmdQ(), sm({ state: 'active', sub: 'write side' }), evQ({ state: 'active' }), state(), node('read', 'replica', 'Read view', 12, 2, { state: 'new', sub: 'balance queries' }), node('snap', 'storage', 'Snapshot', 12, 6, { state: 'new', sub: '00:00 daily' })],
        [...esEdges(), edge('ev-r', 'evq', 'read', { label: 'publish events', style: 'async', active: true }), edge('st-sn', 'state', 'snap', { label: 'snapshot', style: 'async' })],
        [packet('ev-r', { style: 'async', count: 2 }), packet('st-sn', { style: 'async', delayMs: 1200 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'files-and-raft',
      short: 'Local files + Raft',
      kind: 'technique',
      title: 'Go local for speed, replicate the events for safety',
      body: [
        'To speed things up, keep commands and events in separate **files on local disk** instead of a remote queue. The event list is **append-only**, and sequential writes are generally very fast. mmap also keeps recent entries in memory. State can live locally too, in RocksDB.',
        'Now each server is stateful and a single point of failure. But state and snapshots can be rebuilt from events, so **only the event list needs strong reliability**. Replicate it with **Raft**: as long as more than half the nodes are up and can talk to each other, the group makes progress and the lists agree, so a 3-node group survives 1 failure. Each node applies events after they are replicated, so a follower can briefly be behind. If the leader dies, a new one is elected. A client that times out can’t tell whether its command made it, so it resends the same command with the same transaction ID, which the API uses for deduplication.',
      ],
      callouts: [
        callout('good-to-know', 'Why not protect commands instead?', 'Handling a command may use random numbers or external I/O, so re-running commands won’t reliably produce the same events. The recorded events are the source of truth, and applying them is deterministic. Lesson 54 covers Raft.', ['f33']),
      ],
      whatChanged: ['+ Local event file (mmap)', '+ 3-node Raft group'],
      metrics: [metric('tolerate', 'Failures a 3-node group survives', '1', ['f34'], true)],
      facts: ['f6', 'f30', 'f31', 'f33', 'f34', 'f35'],
      scene: scene(
        'A Raft leader turns commands into events and replicates the event list to two followers; all three apply events to their own state.',
        [
          client({ x: 0 }),
          node('leader', 'server', 'Leader', 5, 4, { state: 'active', sub: 'commands → events' }),
          node('f1', 'replica', 'Follower 1', 10, 1, { sub: 'same events' }),
          node('f2', 'replica', 'Follower 2', 10, 7, { sub: 'same events' }),
        ],
        [
          edge('cl-l', 'client', 'leader', { label: 'command', active: true }),
          edge('l-f1', 'leader', 'f1', { label: 'Raft', style: 'replication', active: true }),
          edge('l-f2', 'leader', 'f2', { label: 'Raft', style: 'replication', active: true }),
        ],
        [packet('cl-l'), packet('l-f1', { style: 'replication', delayMs: 900 }), packet('l-f2', { style: 'replication', delayMs: 900 })],
        ['request', 'replication'],
      ),
    }),
    step({
      id: 'distributed-es',
      short: 'Partitions + saga',
      kind: 'case',
      title: 'The final design: Raft groups per partition, a saga across them',
      body: [
        'One Raft group can only handle so much, so shard accounts into partitions (the book’s example uses 2), each its own Raft group. A transfer between partitions reuses TC/C or Saga. In the book’s walkthrough, a **Saga coordinator** sends A − $1 to partition 1, waits for success, records it in a phase status table, then sends C + $1 to partition 2.',
        'Clients shouldn’t have to poll for results: polling isn’t real-time, and if the polling frequency is too high it may overload the wallet service. So a **reverse proxy** sits in front. After a partition applies the replicated event, its read side rebuilds the status and pushes it back to the caller, which in the walkthrough is the Saga coordinator.',
      ],
      whatChanged: ['+ Partitions (Raft groups)', '+ Saga coordinator', '+ Reverse proxy, push status'],
      facts: ['f36', 'f37', 'f38', 'f41'],
      scene: scene(
        'A saga coordinator sends A − $1 to partition 1, then C + $1 to partition 2; each partition pushes its status back through a reverse proxy.',
        [
          client({ x: 0 }),
          node('saga', 'service', 'Saga coordinator', 3, 4, { state: 'active' }),
          node('phase', 'database', 'Phase status', 3, 7),
          node('proxy', 'gateway', 'Reverse proxy', 6, 4, { sub: 'push status' }),
          node('p1', 'shard', 'Partition 1', 10, 2, { state: 'active', sub: 'Raft group, account A' }),
          node('p2', 'shard', 'Partition 2', 10, 6, { sub: 'Raft group, account C' }),
        ],
        [
          edge('cl-s', 'client', 'saga', { label: 'A − $1, C + $1', active: true }),
          edge('s-ph', 'saga', 'phase', { label: 'record step' }),
          edge('s-px', 'saga', 'proxy', { active: true }),
          edge('px-p1', 'proxy', 'p1', { label: '1. A − $1', active: true, bidirectional: true }),
          edge('px-p2', 'proxy', 'p2', { label: '2. C + $1', bidirectional: true }),
        ],
        [packet('cl-s'), packet('s-px', { delayMs: 700 }), packet('px-p1', { delayMs: 1300 }), packet('px-p1', { style: 'response', reverse: true, delayMs: 2200 }), packet('s-ph', { delayMs: 3000 }), packet('px-p2', { delayMs: 3500 })],
      ),
    }),
    step({
      id: 'tradeoffs',
      short: 'Trade-offs',
      kind: 'tradeoff',
      title: 'Each design fixes one problem and adds another',
      body: [
        '**Sharded Redis**, kept in memory as shown, is simple but not durable, and transfers aren’t atomic. **2PC** coordinates an atomic commit but can hold locks for a very long time and needs database support. **TC/C and Saga** commit locally and use compensation to reach a consistent outcome. They are database-agnostic, but the complexity moves into your application code, and you can briefly see partial, inconsistent states.',
        '**Event sourcing** makes every balance replayable and auditable. In return, the read views are eventually consistent, and you take on Raft groups, snapshots and a reverse proxy to make it fast and reliable.',
      ],
      callouts: [
        callout('anti-pattern', 'Treating money as a double', 'The amount field is a string in the book’s API. Many teams still use floating-point numbers; the book says that is fine only if you understand the risk of losing precision.', ['f6']),
      ],
      facts: ['f8', 'f11', 'f14', 'f16', 'f27', 'f29', 'f38', 'f39'],
      scene: scene(
        'The three designs side by side: in-memory shards, distributed transactions, and event sourcing.',
        [
          node('redis', 'cache', 'Redis shards', 2, 4, { state: 'failed', sub: 'in-memory, not durable' }),
          node('dtx', 'database', '2PC / TC/C / Saga', 6, 4, { state: 'slow', sub: 'hard to audit' }),
          node('es', 'topic', 'Event sourcing', 10, 4, { state: 'active', sub: 'replayable' }),
        ],
        [edge('r-d', 'redis', 'dtx', { label: 'add coordination' }), edge('d-e', 'dtx', 'es', { label: 'add history', active: true })],
        [packet('d-e')],
        ['request'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Recap: consistent transfers you can replay',
      body: [
        'A wallet transfer touches two accounts that may live on different nodes, so it needs a distributed transaction. 2PC coordinates an atomic commit inside the databases. TC/C and Saga use local commits and compensations in your application to reach a consistent outcome.',
        'Event sourcing keeps an immutable event list, so any balance can be rebuilt and checked. Raft replicates the events, CQRS read views serve balances, and a saga coordinates transfers across partitions.',
      ],
      whatChanged: ['Distributed transactions', 'Event sourcing + CQRS', 'Raft per partition'],
      facts: ['f10', 'f12', 'f19', 'f27', 'f34', 'f37'],
      scene: scene(
        'The final wallet: commands become events in replicated partitions, read views serve balances, and a saga spans partitions.',
        [
          client({ x: 0 }),
          node('saga', 'service', 'Saga coordinator', 3, 4, { state: 'active' }),
          node('p1', 'shard', 'Partition 1', 7, 2, { state: 'active', sub: 'events + Raft' }),
          node('p2', 'shard', 'Partition 2', 7, 6, { state: 'active', sub: 'events + Raft' }),
          node('read', 'replica', 'Read views', 11, 4, { sub: 'CQRS' }),
        ],
        [
          edge('cl-s', 'client', 'saga', { active: true }),
          edge('s-p1', 'saga', 'p1', { label: 'A − $1', active: true }),
          edge('s-p2', 'saga', 'p2', { label: 'C + $1', active: true }),
          edge('p1-r', 'p1', 'read', { style: 'async' }),
          edge('p2-r', 'p2', 'read', { style: 'async' }),
        ],
        [packet('cl-s'), packet('s-p1', { delayMs: 900 }), packet('s-p2', { delayMs: 1800 }), packet('p1-r', { style: 'async', delayMs: 2400 })],
        ['request', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'A transfer updates two accounts that can sit on different nodes; without a distributed transaction a crash can leave it incomplete.',
      'Reconciliation alone shows that numbers differ but not why, so a wallet also needs a history it can replay.',
    ],
    when: [
      'Moving balances between accounts that are sharded across databases.',
      'When auditors or finance need past balances, proof of correctness, or to check new code against old data.',
    ],
    whenNot: [
      '2PC is a poor fit when you cannot afford locks held a long time, or your databases lack prepare support such as X/Open XA.',
      'Saga is a weaker fit for latency-sensitive systems with many services, where TC/C can run steps in parallel.',
    ],
    how: [
      'Coordinate cross-shard transfers with 2PC (an atomic commit), or with TC/C (debit first in the book’s example) or an orchestrated Saga, which use local commits and compensation; track progress in a phase status table.',
      'Turn transfer commands into immutable events with a deterministic state machine, and derive balances from them.',
      'Publish events to read-only state machines (CQRS), take periodic snapshots, and replicate the event list with Raft.',
      'Shard into Raft groups and coordinate cross-partition transfers with a saga; each partition pushes status back through a reverse proxy after applying the event.',
    ],
    tradeoffs: [
      '2PC keeps atomicity inside the database but can hold locks a long time, and its coordinator can be a single point of failure.',
      'TC/C and Saga are database-agnostic but move complexity into application code and expose temporary unbalanced states.',
      'Event sourcing gives reproducibility and audits, at the cost of eventual consistency on the read side and more moving parts.',
    ],
    facts: ['f3', 'f8', 'f10', 'f11', 'f12', 'f14', 'f15', 'f16', 'f19', 'f20', 'f21', 'f27', 'f28', 'f29', 'f32', 'f34', 'f36', 'f37', 'f39', 'f41'],
  },
  quiz: [
    {
      q: 'In the book’s TC/C example moving $1 from A to C, why must Try take $1 from A first rather than add $1 to C first?',
      options: [
        'Adding is slower than subtracting',
        'If C is credited first, someone could spend that dollar before a Cancel takes it back',
        'The phase status table only lives on C’s database',
        'Raft requires debits before credits',
      ],
      answer: 1,
      explain: 'Credited money on C is spendable, so a later Cancel might find it already moved away, breaking the transaction guarantee. Of the three Try choices the book tests for this transfer, only debit-first is valid.',
      facts: ['f17'],
    },
    {
      q: 'In the event-sourced wallet, which data needs the strongest reliability guarantee?',
      options: [
        'The command list, because events come from commands',
        'The state (balances), because users read it',
        'The event list, because state and snapshots can be rebuilt from it and commands may not reproduce the same events',
        'The snapshots, because they are taken daily',
      ],
      answer: 2,
      explain: 'Events are the immutable facts. State and snapshots can be regenerated by replay, while handling a command can use randomness or external I/O, so it may not produce the same events twice.',
      facts: ['f33'],
    },
    {
      q: 'A wallet’s event list is replicated with Raft across 5 nodes. How many nodes can fail while the group keeps working?',
      options: ['1', '2', '3', '4'],
      answer: 1,
      explain: 'Raft makes progress while a majority of nodes are up and can communicate; with 5 nodes, 3 form a majority, so 2 can fail.',
      facts: ['f34'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Payment platforms usually offer a digital wallet so clients can store money and spend it later; on a platform like PayPal you can also transfer money directly to someone else's wallet, which compared with a bank-to-bank transfer is faster and usually has no extra fee.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f2', claim: "The book's interview focuses only on balance transfers between two wallets, assumes 1,000,000 TPS and at least 99.99% reliability, requires transactional guarantees and reproducibility, and leaves foreign exchange out of scope.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f3', claim: "In the book, correctness is usually only verifiable after a transaction is complete; comparing internal records with bank statements (reconciliation) only shows discrepancies and cannot tell how a difference was generated, so the design should be reproducible, meaning historical balances can be reconstructed by replaying data from the very beginning.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f4', claim: "The book says a relational database on a typical data center node can support a few thousand transactions per second, assumes 1,000 TPS per node, and notes each transfer is two operations (a deduction and a deposit), so 1 million transfers per second needs up to 2 million TPS and 2,000 nodes.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f5', claim: "The book's table maps per-node TPS to node count: 100 TPS needs 20,000 nodes, 1,000 needs 2,000, and 10,000 needs 200; so one design goal is to raise the transactions a single node can handle.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f6', claim: "The book's only API is POST /v1/wallet/balance_transfer with from_account, to_account, amount (a string), currency, and a transaction_id used for deduplication; the book adds that in practice many people still choose float or double, which it calls a proper choice as long as the risk of losing precision is understood.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f7', claim: "The first design keeps <user, balance> in a map; because one Redis node is not enough for 1 million TPS, the map is spread across a cluster of Redis nodes by hashing the account ID modulo the number of partitions, with partition info stored in ZooKeeper and a stateless wallet service, easy to scale horizontally, that validates transfers and updates both balances.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f8', claim: "The book's interviewer rejects the Redis design: the wallet service updates two Redis nodes per transfer with no guarantee that both succeed, so a crash after the first update leaves an incomplete transfer; the two updates need to be in a single atomic transaction.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f9', claim: "Replacing each Redis node with a transactional relational database only solves part of the problem, because one transfer very likely updates two accounts in two different databases, with no guarantee both updates happen.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f10', claim: "In two-phase commit the coordinator (here the wallet service) writes to multiple databases, which hold locks, then asks all of them to prepare; if all say yes it asks them to commit, and if any says no it asks them all to abort.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f11', claim: "2PC is a low-level solution because the prepare step needs special support in the database (for example the X/Open XA standard); its biggest problem is performance, as locks can be held for a very long time, and the coordinator can be a single point of failure.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f12', claim: "Try-Confirm/Cancel (TC/C) is a compensating transaction: in phase one the coordinator asks all databases to reserve resources; if all reply yes it asks them to confirm, otherwise it asks them to cancel; unlike 2PC, each phase is a separate transaction.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f13', claim: "In the book's TC/C example moving $1 from A to C, Try deducts $1 from A and sends C a no-op, Confirm adds $1 to C, and Cancel adds the $1 back to A, because a completed local transaction cannot be undone, only reversed by a new one.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f14', claim: "TC/C is a high-level solution whose compensation (the \"undo\") lives in business logic; it is database-agnostic as long as the database supports transactions, but the application has to manage the complexity of distributed transactions.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f15', claim: "To survive a wallet service restart in the middle of TC/C, the progress is stored as phase status in a transactional database, including the transaction ID and content, the Try status per database, the second-phase name and status, and an out-of-order flag; it is usually kept in the database of the account money is deducted from.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f16', claim: "At the end of the Try phase in the book's example, $1 has left A but not reached C, so A + C is $0, less than at the start; this unbalanced state is visible to the application because TC/C is driven by the application.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f17', claim: "Of the three Try choices, only deducting from A first (with a no-op on C) is valid: adding to C first risks someone spending that money before a Cancel, and doing both at once creates complications when one side fails.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f18', claim: "Because of network delays a database can receive a Cancel before the Try; the fix is that an out-of-order Cancel leaves a flag, and a later Try checks the flag and returns a failure.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f19', claim: "A Saga runs operations in order, each as an independent transaction on its own database; on failure it rolls back from the current operation to the first in reverse order using compensating transactions, so n operations need 2n operations prepared.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f20', claim: "Saga can be coordinated by choreography (services react to each other's events, fully decentralized) or orchestration (one coordinator); the book says orchestration handles complexity well and is usually preferred in a digital wallet.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f21', claim: "Saga executes operations in linear order while TC/C can run them in parallel; with no latency requirement or very few services either works, but for latency-sensitive systems with many services TC/C might be the better option.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f22', claim: "The book says a wallet provider may be audited with questions like: do we know the balance at any given time, how do we know historical and current balances are correct, and how do we prove logic is correct after a code change; event sourcing, from Domain-Driven Design, systematically answers them.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f23', claim: "In event sourcing a command is an intended action from the outside world (such as a transfer request) and is usually put in a FIFO queue; it is not a fact, because some commands are invalid, for example a transfer that would make a balance negative.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f24', claim: "A validated command must be fulfilled, and its result is an event, a historical fact usually named in the past tense; one command may produce zero or more events, events must be deterministic, and events keep the order of commands in a FIFO queue.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f25', claim: "State is what an event changes (in the wallet, every account balance, often stored as a key-value map); a state machine validates commands into events (in the book's example it reads balances from the database to validate) and applies events to state; the book says event generation may involve randomness or external I/O, but applying an event to state must always give the same result.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f26', claim: "In the book's wallet example, for a command \"A -> $1 -> C\" the state machine checks A has enough balance and generates two events, \"A:-$1\" and \"C:+$1\".", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f27', claim: "The book calls reproducibility the most important advantage of event sourcing: because the event list is immutable and the state machine is deterministic, replaying events from the beginning always rebuilds the same historical balances.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f28', claim: "Replay answers the auditors: replay up to a point in time to get the balance then, recalculate balances from the event list to verify them, and run different code versions against the events to check they give identical results; the book says event sourcing is often chosen as the de facto solution for the wallet service because of this audit capability.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f29', claim: "With CQRS, event sourcing publishes all events rather than the state; one state machine owns writes, while many read-only state machines build views (such as a balance query database), lag behind somewhat but always catch up, making the design eventually consistent.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f30', claim: "For speed, the book moves commands and events from remote Kafka to separate command and event files on local disk; the event list uses an append-only data structure (sequential writes are generally very fast), and mmap both writes to disk and caches recent entries in memory.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f31', claim: "State can also be kept on local disk, for example in SQLite or in RocksDB, which the book chooses because its LSM tree is optimized for writes.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f32', claim: "A snapshot is an immutable saved view of a historical state, so the state machine can resume from it instead of replaying from the beginning; finance teams often want one at 00:00, and a snapshot is a giant binary file that the book suggests saving in a store such as HDFS.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f33', claim: "Keeping data on a local disk makes the server stateful and a single point of failure; state and snapshots can be regenerated from events, and commands cannot guarantee reproducible events, so the event list is the only data that needs a high-reliability guarantee.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f34', claim: "The book replicates the event list with Raft: as long as more than half the nodes are up the lists agree, so a 3-node group tolerates 1 failure and a 5-node group tolerates 2; the leader turns commands into events and appends them, Raft replicates new events to followers, and every node processes the event list to update its state.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f35', claim: "If the leader crashes, Raft elects a new one from the healthy nodes; if the crash happened before a command became an event, the client notices by timeout or error and must resend the command to the new leader.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f36', claim: "Polling the read side for results is not real-time and can overload the wallet service; the book adds a reverse proxy and has the read-only state machine push execution status back to it as soon as it receives the event.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f37', claim: "Because a single Raft group's capacity is limited, the book shards the data (its example splits by hash of the key into 2 partitions, each a Raft group) and reuses TC/C or Saga across partitions, with a Saga coordinator recording each step in a phase status table.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f38', claim: "The book's wrap-up says the in-memory Redis design is not durable, the transaction-based designs (2PC, TC/C, Saga) make data audits hard, and the final design uses event sourcing, local files, Raft replication, CQRS with a reverse proxy, and TC/C or Saga across node groups.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f39', claim: "The book's comparison table says both TC/C and Saga are application-level distributed transactions in which the partial inconsistent status could be seen.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f40', claim: "In the book, the distributed transaction solutions save the updated balance into the database, which makes it difficult to know why a balance changed and loses historical balance information during the update; in event sourcing, all changes are first saved as immutable history.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
    { id: 'f41', claim: "In the book's final walkthrough, each partition's Raft leader stores the command, validates it, turns it into an event, synchronizes it with Raft, and executes the event after synchronization; the read path then rebuilds the state and execution status and pushes the status back to the caller of the event sourcing framework, which is the Saga coordinator.", cite: "SDI2 p.28 (ch28 Digital Wallet)" },
  ],
}

export default lesson
