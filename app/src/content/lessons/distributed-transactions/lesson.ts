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

// A money transfer between two banks' databases, after UDS's example. The amounts and names are illustrative.
const app = (extra: Partial<DNode> = {}) => node('app', 'server', 'Transfer service', 1, 4, extra)
const coord = (extra: Partial<DNode> = {}) => node('coord', 'service', 'Coordinator', 5, 4, { sub: 'transaction log', ...extra })
const dbA = (extra: Partial<DNode> = {}) => node('dbA', 'database', 'Bank A DB', 10, 1, { sub: 'withdraw $100', ...extra })
const dbB = (extra: Partial<DNode> = {}) => node('dbB', 'database', 'Bank B DB', 10, 7, { sub: 'deposit $100', ...extra })
const toA = (extra: Partial<DEdge> = {}) => edge('cA', 'coord', 'dbA', extra)
const toB = (extra: Partial<DEdge> = {}) => edge('cB', 'coord', 'dbB', extra)
const appA = (extra: Partial<DEdge> = {}) => edge('aA', 'app', 'dbA', extra)
const appB = (extra: Partial<DEdge> = {}) => edge('aB', 'app', 'dbB', extra)
const appC = (extra: Partial<DEdge> = {}) => edge('aC', 'app', 'coord', extra)

const lesson: Lesson = {
  num: 57,
  slug: 'distributed-transactions',
  title: 'Distributed transactions: 2PC',
  summary: 'Commit a change across two databases so that both commit or both abort. Walk through two-phase commit, its points of no return, and why a crashed coordinator can freeze everything.',
  level: 'Advanced',
  minutes: 13,
  prereqs: ['acid-transaction-boundaries', 'consensus-leader-election'],
  learn: [
    'Why “commit on each database” is not atomic',
    'The prepare and commit phases of 2PC',
    'The two promises that make 2PC atomic',
    'Why a coordinator crash leaves data locked in doubt',
    'When to avoid 2PC, and what to use instead',
  ],
  steps: [
    step({
      id: 'two-banks',
      short: 'Money in two DBs',
      kind: 'problem',
      title: 'One transfer, two databases',
      body: [
        'Move $100 from an account at Bank A to an account at Bank B. Each bank has its own database. Inside one database, a transaction and its log make the change all-or-nothing.',
        'Across two databases there is no shared log. If the withdraw succeeds and the deposit fails, $100 has vanished. We need both to commit, or neither.',
      ],
      metrics: [metric('amount', 'Transfer', '$100')],
      facts: ['f1', 'f2', 'f3'],
      scene: scene(
        'The transfer service must withdraw from Bank A’s database and deposit into Bank B’s, which are separate data stores. Amounts are illustrative.',
        [app({ state: 'active' }), dbA(), dbB()],
        [appA({ label: 'withdraw', active: true }), appB({ label: 'deposit', active: true })],
        [packet('aA'), packet('aB', { delayMs: 300 })],
        ['request'],
      ),
    }),
    step({
      id: 'commit-each',
      short: 'Commit each one',
      kind: 'naive',
      title: 'First try: send “commit” to each database',
      body: [
        'Do the withdraw on A and the deposit on B, then send each database a commit. Each one commits its own part independently.',
        'When nothing goes wrong, both commit and the money moves. It looks atomic. It is not.',
      ],
      facts: ['f4'],
      scene: scene(
        'The transfer service sends “commit” to both databases independently.',
        [app({ state: 'active' }), dbA({ state: 'active', badge: 'committed' }), dbB({ state: 'active', badge: 'committed' })],
        [appA({ label: 'commit', active: true }), appB({ label: 'commit', active: true })],
        [packet('aA'), packet('aB', { delayMs: 200 }), packet('aA', { style: 'response', reverse: true, delayMs: 900 }), packet('aB', { style: 'response', reverse: true, delayMs: 1100 })],
      ),
    }),
    step({
      id: 'half-commit',
      short: 'Half committed',
      kind: 'break',
      title: 'One commits, the other aborts',
      body: [
        'Bank A commits the withdraw. The commit request to Bank B is lost in the network and never arrives, so Bank B eventually times out and aborts its uncommitted deposit. (It could just as well have hit a constraint violation, or crashed before writing its commit record.)',
        'Bank A’s commit cannot be retracted. Once it committed, other transactions could see the new balance and act on it. You could run a separate, compensating transaction later, but to the database that is a new transaction, not an undo. Right now the money has left A and never reached B.',
      ],
      metrics: [metric('lost', 'Money in limbo', '$100', [], true)],
      facts: ['f4', 'f5', 'f39'],
      scene: scene(
        'Bank A has committed the withdraw, but the commit request to Bank B never arrived, so Bank B aborts its uncommitted deposit.',
        [app({ state: 'slow' }), dbA({ state: 'active', badge: 'committed −$100' }), dbB({ state: 'failed', badge: 'rolled back' })],
        [appA({ label: 'commit', active: true }), appB({ label: 'commit', active: true, broken: true, style: 'error' })],
        [packet('aA'), packet('aB', { style: 'error', dropAt: 0.6 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'coordinator',
      short: 'Add a coordinator',
      kind: 'technique',
      title: 'Two-phase commit: add a coordinator',
      body: [
        '**Two-phase commit (2PC)** splits the commit into two rounds run by a new component, the **coordinator** (or transaction manager). The databases are the **participants**.',
        'First the app gets a global transaction ID from the coordinator and does its reads and writes on each participant, tagged with that ID. Up to this point, the coordinator or any participant can still abort. Here the coordinator is drawn as its own box; often it is a library inside the app process.',
      ],
      callouts: [
        callout('warning', '2PC is not 2PL', 'Two-phase commit gives atomic commit across nodes. Two-phase locking gives serializable isolation. Different things, similar names.', ['f38']),
      ],
      whatChanged: ['+ Coordinator', '+ Global transaction ID'],
      facts: ['f6', 'f7', 'f9'],
      scene: scene(
        'The transfer service asks the coordinator for transaction ID tx-42, then writes to both databases itself under that ID. The ID is illustrative.',
        [app({ state: 'active', tag: 'tx-42' }), coord({ state: 'new', badge: 'tx-42' }), dbA({ badge: 'tx-42: −$100' }), dbB({ badge: 'tx-42: +$100' })],
        [appC({ label: 'begin → tx-42', active: true, bidirectional: true }), appA({ label: 'write (tx-42)', active: true }), appB({ label: 'write (tx-42)', active: true })],
        [packet('aC'), packet('aC', { style: 'response', reverse: true, delayMs: 700 }), packet('aA', { delayMs: 1300 }), packet('aB', { delayMs: 1300 })],
      ),
    }),
    step({
      id: 'prepare',
      short: 'Phase 1: prepare',
      kind: 'technique',
      title: 'Phase 1: “Can you definitely commit?”',
      body: [
        'The coordinator sends **prepare** to every participant. Before answering yes, a participant writes all the transaction’s data to disk and checks for conflicts and constraint violations, so nothing can stop it committing later.',
        'Saying **yes** is a promise. The participant gives up its right to abort *on its own*, but it has not committed yet, and the coordinator may still tell it to abort. If any participant says no, or a prepare request fails or times out, the coordinator can decide to abort right away.',
      ],
      callouts: [
        callout('good-to-know', 'Like a wedding', 'The minister asks each partner separately. Only after both say “I do” are they pronounced married. If either says no, the ceremony is off.', ['f14']),
      ],
      metrics: [metric('votes', 'Yes votes needed', 'all participants', ['f8', 'f30'], true)],
      facts: ['f8', 'f10'],
      scene: scene(
        'The coordinator sends prepare to both databases. Each writes its changes to disk and votes yes.',
        [app({ state: 'dimmed' }), coord({ state: 'active', badge: 'phase 1' }), dbA({ state: 'active', badge: 'durable, votes yes' }), dbB({ state: 'active', badge: 'durable, votes yes' })],
        [toA({ label: 'prepare?', active: true, bidirectional: true }), toB({ label: 'prepare?', active: true, bidirectional: true })],
        [packet('cA'), packet('cB'), packet('cA', { style: 'response', reverse: true, delayMs: 1000 }), packet('cB', { style: 'response', reverse: true, delayMs: 1100 })],
      ),
    }),
    step({
      id: 'commit-point',
      short: 'Phase 2: commit',
      kind: 'technique',
      title: 'Phase 2: decide, write it down, then tell everyone',
      body: [
        'Once it has every vote, the coordinator decides: commit only if everyone said yes, otherwise abort. It writes that decision to its own transaction log on disk first. For a commit, that durable commit record is the **commit point**.',
        'Then it sends the decision to every participant. If a commit or abort request fails or times out, the coordinator retries forever. A participant that crashed follows the logged decision when it comes back; if the decision was commit, it cannot refuse, because it already voted yes.',
        'Two points of no return make this atomic: a yes voter can no longer abort on its own, and the coordinator’s decision cannot be changed.',
      ],
      whatChanged: ['+ Decision in coordinator log', 'Retries until every participant commits'],
      facts: ['f11', 'f12', 'f13'],
      scene: scene(
        'The coordinator records “commit tx-42” in its log, then sends commit to both databases, retrying Bank B until it answers.',
        [app({ state: 'dimmed' }), coord({ state: 'active', badge: 'log: commit tx-42' }), dbA({ state: 'active', badge: 'committed' }), dbB({ state: 'active', badge: 'committed (after retry)' })],
        [toA({ label: 'commit', active: true, bidirectional: true }), toB({ label: 'commit (retry)', active: true, bidirectional: true })],
        [packet('cA'), packet('cB', { dropAt: 0.5 }), packet('cB', { delayMs: 1200 }), packet('cA', { style: 'response', reverse: true, delayMs: 900 }), packet('cB', { style: 'response', reverse: true, delayMs: 2100 })],
      ),
    }),
    step({
      id: 'in-doubt',
      short: 'Coordinator crashes',
      kind: 'break',
      title: 'The coordinator dies after the votes: participants are stuck',
      body: [
        'Both databases voted yes. The coordinator decides to commit, tells Bank B, then crashes before telling Bank A.',
        'Bank A is now **in doubt**. It promised not to abort on its own, and it cannot commit on its own either, because for all it knows the decision was abort. A timeout does not help. All Bank A can do is wait for the coordinator to recover and read its log.',
        'That is why 2PC is called a **blocking** protocol. Three-phase commit tries to fix this, but it assumes bounded network delay and bounded response times from nodes, which most real systems, with their unbounded delays and process pauses, do not have.',
      ],
      facts: ['f15', 'f16', 'f17', 'f18'],
      scene: scene(
        'The coordinator crashed after Bank B committed. Bank A voted yes but never heard the decision, so it is stuck in the prepared state, following DDIA Figure 9-10.',
        [app({ state: 'dimmed' }), coord({ state: 'failed', badge: 'crashed' }), dbA({ state: 'slow', badge: 'in doubt: prepared' }), dbB({ state: 'active', badge: 'committed' })],
        [toA({ broken: true, label: 'commit never arrives' }), toB({ label: 'commit', style: 'response' })],
        [packet('cA', { style: 'error', dropAt: 0.3 })],
        ['request', 'response', 'error'],
      ),
    }),
    step({
      id: 'locks-held',
      short: 'Locks held',
      kind: 'break',
      title: 'In-doubt rows stay locked',
      body: [
        'The real damage is locking. Bank A’s transaction holds a lock on the account row and must keep it until it knows the outcome. In DDIA’s example, if the coordinator takes 20 minutes to restart, the row is locked for 20 minutes. Other transfers on that account wait.',
        'If the coordinator’s log is lost or corrupted, the transaction is orphaned. Rebooting the database will not release it. An administrator has to inspect every participant and decide by hand.',
      ],
      callouts: [
        callout('anti-pattern', '“Heuristic decisions”', 'Some XA systems let a participant commit or abort alone to escape. It is an emergency hatch that probably breaks atomicity.', ['f22']),
      ],
      metrics: [metric('locked', 'Locks held (DDIA example restart)', '20 min', ['f19'], true)],
      facts: ['f19', 'f20', 'f21'],
      scene: scene(
        'Other transfers to the in-doubt account on Bank A are blocked by its held lock while the coordinator is down.',
        [
          app({ state: 'slow', tag: 'other transfers wait' }),
          coord({ state: 'failed', badge: 'restarting…' }),
          dbA({ state: 'failed', badge: 'row locked (in doubt)' }),
          dbB({ state: 'dimmed' }),
        ],
        [appA({ label: 'update account', active: true, style: 'error' }), toA({ broken: true })],
        [packet('aA', { style: 'error', dropAt: 0.85, count: 3 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'price',
      short: 'The price of 2PC',
      kind: 'tradeoff',
      title: 'What 2PC costs in practice',
      body: [
        '**Slow.** Extra round trips and extra disk flushes for crash recovery. MySQL’s distributed transactions are reported to be over 10 times slower than single-node ones.',
        '**Fragile.** To commit, every participant must respond. A participant that fails before voting forces an abort; a coordinator or participant failure after the votes leaves others blocked in doubt, and a logged decision must be retried until it lands. 2PC tends to amplify failures. An unreplicated coordinator is a single point of failure, and if it runs inside your app server with its log on local disk, that server is no longer stateless.',
        '**Hard across vendors.** Inside one database, such as VoltDB or FoundationDB, 2PC can work well. Across different systems, XA (a C API for talking to a transaction coordinator, not a network protocol) lets many databases and brokers take part, but every affected system must participate in the same atomic commit protocol. An email server that does not could send an email twice.',
      ],
      callouts: [
        callout('key-idea', '2PC vs consensus', 'Consensus needs only a majority and keeps going if a minority fails. 2PC needs a yes from every participant and waits for a crashed node to come back.', ['f30', 'f31']),
      ],
      metrics: [metric('slow', 'MySQL distributed vs local (reported)', '>10× slower', ['f23'], true)],
      facts: ['f23', 'f24', 'f25', 'f26', 'f27', 'f28', 'f29'],
      scene: scene(
        'A third participant, a message broker, is down, so the coordinator must abort the whole transaction even though both databases are healthy.',
        [
          app({ state: 'dimmed' }),
          coord({ state: 'slow', badge: 'abort tx-42' }),
          dbA({ state: 'active' }),
          dbB({ state: 'active' }),
          node('mq', 'queue', 'Message broker', 10, 4, { state: 'failed', badge: 'no answer' }),
        ],
        [toA({ label: 'abort', active: true }), toB({ label: 'abort', active: true }), edge('cM', 'coord', 'mq', { label: 'prepare?', active: true, broken: true, style: 'error' })],
        [packet('cM', { style: 'error', dropAt: 0.7 }), packet('cA', { delayMs: 1200 }), packet('cB', { delayMs: 1200 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'replicated-coordinator',
      short: 'Replicate coordinator',
      kind: 'case',
      title: 'Making it survivable: replicate the coordinator (Spanner)',
      body: [
        'The blocking problem is a crashed coordinator, so do not let it be one machine. Replicate the coordinator’s log with a consensus protocol such as Raft or Paxos. If the coordinator dies, the surviving replicas, as long as a quorum of them is up and reachable, elect a new leader that resumes the transaction. Participants can be replicated the same way.',
        'Google Spanner does this. Each partition is a Paxos group. For a transaction across partitions, one group’s leader coordinates 2PC and the other group leaders are participants, with every log replicated.',
        'For long-running work across services or organizations, blocking is not acceptable at all. There, a **saga** runs local transactions and, if a later step fails, runs separate compensating transactions, such as cancelling a flight that was already booked.',
      ],
      whatChanged: ['Coordinator log replicated with consensus'],
      facts: ['f34', 'f35', 'f36', 'f37'],
      scene: scene(
        'The coordinator is a replicated group (three replicas, illustrative). Its leader crashes, the two survivors still form a quorum and elect a new leader with the same log, which sends the pending commit to Bank A.',
        [
          app({ state: 'dimmed' }),
          node('c1', 'service', 'Coordinator 1', 5, 1, { state: 'failed', badge: 'crashed' }),
          node('c2', 'service', 'Coordinator 2', 5, 4, { state: 'active', badge: 'new leader, same log' }),
          node('c3', 'service', 'Coordinator 3', 5, 7, { sub: 'replica' }),
          dbA({ state: 'active', badge: 'committed' }),
          dbB({ state: 'active', badge: 'committed' }),
        ],
        [
          edge('c2A', 'c2', 'dbA', { label: 'commit tx-42', active: true }),
          edge('c23', 'c2', 'c3', { style: 'replication', active: true }),
          edge('c12', 'c1', 'c2', { style: 'replication', broken: true }),
        ],
        [packet('c23', { style: 'replication' }), packet('c2A', { delayMs: 900 })],
        ['request', 'replication'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'All commit or all abort, at a price',
      body: [
        'Committing on each database separately can leave half a transaction. 2PC fixes that with a coordinator: phase 1 collects votes (a yes gives up the right to abort alone), the coordinator commits only on a unanimous yes and logs its decision, and phase 2 delivers that commit or abort no matter how many retries it takes.',
        'The cost is blocking. A crashed coordinator leaves participants in doubt and holding locks. Use 2PC for short transactions, preferably inside one database or with a replicated coordinator. For long or cross-organization work, look at sagas and their compensating transactions.',
      ],
      facts: ['f4', 'f8', 'f10', 'f11', 'f12', 'f13', 'f15', 'f19', 'f34', 'f36', 'f37'],
      scene: scene(
        'Round 1: the coordinator sends prepare and both databases vote yes. Round 2: it logs commit, sends the decision, and both acknowledge.',
        [app({ state: 'active' }), coord({ state: 'active', badge: 'log: commit tx-42' }), dbA({ state: 'active', badge: 'yes → committed' }), dbB({ state: 'active', badge: 'yes → committed' })],
        [appC({ label: 'commit tx-42?', active: true }), toA({ label: 'prepare / commit', active: true, bidirectional: true }), toB({ label: 'prepare / commit', active: true, bidirectional: true })],
        [packet('aC'), packet('cA', { delayMs: 900 }), packet('cB', { delayMs: 900 }), packet('cA', { style: 'response', reverse: true, delayMs: 1800 }), packet('cB', { style: 'response', reverse: true, delayMs: 1800 }), packet('cA', { delayMs: 2700 }), packet('cB', { delayMs: 2700 }), packet('cA', { style: 'response', reverse: true, delayMs: 3600 }), packet('cB', { style: 'response', reverse: true, delayMs: 3600 })],
      ),
    }),
  ],
  wwh: {
    why: [
      'A single database makes a commit atomic with its own log, but nothing does that across two stores.',
      'Committing on each node independently can leave some committed and others aborted, and a commit cannot be retracted once others may have seen it.',
    ],
    when: [
      'Short transactions that must change several partitions or databases atomically, especially inside one distributed database that supports it.',
      'Atomically acknowledging a message together with the database writes it caused, when every affected system takes part in the same atomic commit protocol (for example through XA).',
    ],
    whenNot: [
      'Long-running transactions (hours or days), or ones across organizations that will not let others block their systems; use sagas.',
      'Heterogeneous systems that cannot all speak the same atomic commit protocol.',
      'Hot paths where the extra round trips, disk flushes and locking are too slow.',
    ],
    how: [
      'Get a global transaction ID and do the writes on each participant under it.',
      'Phase 1: the coordinator sends prepare; each participant makes its changes durable, checks constraints and votes yes or no. A yes gives up only the right to abort unilaterally.',
      'The coordinator decides commit only if all voted yes; a no or a failed or timed-out prepare means abort. It writes the decision to its log (for a commit, the commit point).',
      'Phase 2: send the commit or abort decision to all participants and retry until each one has it.',
      'Replicate the coordinator with consensus, so that while a quorum of its replicas survives, its crash does not block the participants.',
    ],
    tradeoffs: [
      'Blocking: a coordinator crash leaves participants in doubt, holding locks.',
      'Every participant must respond to commit: an early failure forces an abort, a later one leaves others blocked, so failures are amplified.',
      'Slower than local transactions because of extra round trips and fsyncs.',
      'An unreplicated coordinator is a single point of failure, and hosting it with its log inside the app server makes that server stateful.',
    ],
    facts: ['f3', 'f4', 'f5', 'f8', 'f9', 'f10', 'f11', 'f12', 'f15', 'f19', 'f23', 'f25', 'f26', 'f27', 'f28', 'f29', 'f34', 'f35', 'f36', 'f37'],
  },
  quiz: [
    {
      q: 'A participant has voted “yes” in phase 1, then loses contact with the coordinator. What may it do?',
      options: [
        'Abort after a timeout',
        'Commit after a timeout',
        'Nothing: it must wait for the coordinator’s decision',
        'Ask a majority of participants and follow them',
      ],
      answer: 2,
      explain: 'After voting yes it is in doubt. Aborting or committing alone could disagree with another participant, so it waits until it can learn the decision from the coordinator, whether the coordinator crashed or only the network failed.',
      facts: ['f15', 'f16'],
    },
    {
      q: 'In two-phase commit, when does the decision to commit become durable (the commit point)?',
      options: [
        'When the application sends its first write',
        'When the last participant votes yes',
        'When the coordinator writes the commit record to its transaction log on disk',
        'When every participant has acknowledged the commit',
      ],
      answer: 2,
      explain: 'After every participant votes yes, the coordinator writes a commit record to its transaction log on disk before sending the decision. That durable write is the commit point.',
      facts: ['f11'],
    },
    {
      q: 'Why is an in-doubt transaction so harmful to the rest of the application?',
      options: [
        'It deletes the rows it touched',
        'It keeps holding row locks, blocking other transactions until it is resolved',
        'It forces every database to restart',
        'It silently commits on half the nodes',
      ],
      answer: 1,
      explain: 'Participants must keep the transaction’s locks while it is in doubt, so other transactions that need those rows are blocked.',
      facts: ['f19', 'f20'],
    },
  ],
  sources: [
    { id: 'f1', claim: "If a system has to update data in several data stores atomically, the operations must be wrapped in a distributed transaction, which is much harder to implement; this is common in microservices where each service has its own data store.", cite: "UDS p.129" },
    { id: 'f2', claim: "A write-ahead log gives atomicity only within a single data store: if two bank accounts live in different banks' data stores, running separate withdraw and deposit transactions leaves the system inconsistent if the second one fails.", cite: "UDS p.138" },
    { id: 'f3', claim: "On a single node, commit depends on writing the data durably and then appending a commit record to the log; the moment the disk finishes writing the commit record decides commit or abort, so one disk on one node makes the commit atomic.", cite: "DDIA p.367" },
    { id: 'f4', claim: "Simply sending a commit request to every node and committing independently can succeed on some nodes and fail on others: a node may find a constraint violation or conflict, a commit request may be lost and time out, or a node may crash before writing the commit record.", cite: "DDIA p.367" },
    { id: 'f5', claim: "Once a transaction is committed on one node it cannot be retracted if it later turns out to have been aborted on another, because committed data becomes visible and other clients may start relying on it.", cite: "DDIA pp.367–368" },
    { id: 'f6', claim: "Two-phase commit (2PC) is an algorithm for atomic commit across multiple nodes, ensuring that either all nodes commit or all nodes abort; it is used inside some databases and offered to applications as XA transactions.", cite: "DDIA p.368" },
    { id: 'f7', claim: "2PC adds a coordinator (transaction manager), often a library inside the application process but sometimes a separate service; the database nodes in the transaction are called participants.", cite: "DDIA pp.368–369" },
    { id: 'f8', claim: "In phase 1 the coordinator sends a prepare request asking each participant whether it can commit; if all reply \"yes\" it sends commit in phase 2, and if any replies \"no\" (or a prepare request fails or times out) it sends abort to all.", cite: "DDIA p.369" },
    { id: 'f9', claim: "The application first gets a globally unique transaction ID from the coordinator and runs a single-node transaction tagged with it on each participant; if anything goes wrong at this stage, the coordinator or any participant can abort.", cite: "DDIA p.369" },
    { id: 'f10', claim: "When a participant votes \"yes\" it has made sure it can commit in all circumstances, including writing the transaction data to disk and checking for conflicts or constraint violations; it gives up the right to abort without actually committing.", cite: "DDIA p.370" },
    { id: 'f11', claim: "After all votes are in, the coordinator decides and writes the decision to its transaction log on disk before sending it; this is the commit point.", cite: "DDIA p.370" },
    { id: 'f12', claim: "After the decision is on disk, if a commit or abort request fails or times out the coordinator must retry forever; if the decision was commit, a participant that crashed meanwhile commits when it recovers, because it voted \"yes\" and cannot refuse.", cite: "DDIA p.370" },
    { id: 'f13', claim: "2PC has two points of no return: a participant that votes \"yes\" promises it can commit later, and once the coordinator decides, that decision is final; these promises give 2PC its atomicity.", cite: "DDIA p.370" },
    { id: 'f14', claim: "DDIA compares 2PC to a wedding: the minister asks each partner individually and pronounces them married only after both say \"I do\"; if either says no, the ceremony is aborted.", cite: "DDIA pp.369–370" },
    { id: 'f15', claim: "Once a participant has voted \"yes\", it can no longer abort unilaterally; if the coordinator crashes or the network fails at that point, it can only wait to hear the decision; its transaction is in doubt (uncertain), and timing out does not help because another participant may already have committed (and committing alone is unsafe because another may have aborted).", cite: "DDIA p.371" },
    { id: 'f16', claim: "The only way 2PC can complete after a coordinator crash is for the coordinator to recover and read its transaction log; transactions without a commit record in the log are aborted.", cite: "DDIA p.371" },
    { id: 'f17', claim: "2PC is called a blocking atomic commit protocol because it can get stuck waiting for the coordinator to recover.", cite: "DDIA p.372" },
    { id: 'f18', claim: "Three-phase commit (3PC) assumes bounded network delay and bounded response times, so in most practical systems with unbounded delays and process pauses it cannot guarantee atomicity; non-blocking atomic commit needs a perfect failure detector.", cite: "DDIA p.372" },
    { id: 'f19', claim: "While a transaction is in doubt, its participants must keep holding its row locks, so if the coordinator takes 20 minutes to restart the locks are held for 20 minutes, and if its log is lost they are held until an administrator steps in.", cite: "DDIA p.375" },
    { id: 'f20', claim: "While those locks are held, other transactions cannot write those rows (and may not even read them), which can make large parts of the application unavailable until the in-doubt transaction is resolved.", cite: "DDIA p.375" },
    { id: 'f21', claim: "Orphaned in-doubt transactions, whose outcome the coordinator cannot determine (for example because its log is lost or corrupted), hold locks forever, survive database reboots, and must be resolved manually by an administrator.", cite: "DDIA p.375" },
    { id: 'f22', claim: "Many XA implementations have \"heuristic decisions\" that let a participant decide unilaterally to commit or abort an in-doubt transaction, which is a euphemism for probably breaking atomicity and is meant only for catastrophes.", cite: "DDIA p.375" },
    { id: 'f23', claim: "Distributed transactions in MySQL are reported to be over 10 times slower than single-node transactions; much of 2PC's cost comes from extra disk forcing (fsync) for crash recovery and extra network round trips.", cite: "DDIA p.372" },
    { id: 'f24', claim: "Many cloud services choose not to implement distributed transactions because of the operational problems they cause.", cite: "DDIA p.372" },
    { id: 'f25', claim: "Database-internal distributed transactions (all participants run the same database, such as VoltDB or FoundationDB) can use optimized protocols and often work well; heterogeneous transactions across different technologies, such as two vendors' databases or a message broker, are much more challenging.", cite: "DDIA pp.372–373" },
    { id: 'f26', claim: "With a heterogeneous distributed transaction, a message can be acknowledged if and only if the database transaction that processed it commits, giving effectively exactly-once processing, but only if every affected system supports the same atomic commit protocol; an email server without 2PC could send an email twice on retry.", cite: "DDIA p.373" },
    { id: 'f27', claim: "X/Open XA, introduced in 1991, is a standard for 2PC across heterogeneous technologies and is supported by many relational databases (including PostgreSQL, MySQL, DB2, SQL Server and Oracle) and message brokers; it is a C API, not a network protocol.", cite: "DDIA p.374" },
    { id: 'f28', claim: "If the coordinator is not replicated it is a single point of failure for the whole system, and when it lives in the application server its logs become critical durable state, so that application server is no longer stateless.", cite: "DDIA p.376" },
    { id: 'f29', claim: "For 2PC to commit, every participant must respond, so if any part of the system is broken the transaction fails; distributed transactions therefore tend to amplify failures.", cite: "DDIA p.376" },
    { id: 'f30', claim: "Consensus needs votes from only a majority of nodes, while 2PC needs a \"yes\" from every participant.", cite: "DDIA p.381" },
    { id: 'f31', claim: "2PC does not meet the termination requirement of consensus, because it has to wait for a crashed node to recover.", cite: "DDIA p.378" },
    { id: 'f32', claim: "In UDS's description of 2PC, a participant that replies it is ready cannot make progress until the coordinator tells it to commit or abort, so if the coordinator crashes the participant is stuck; once the coordinator decides it keeps retrying until the participants respond.", cite: "UDS pp.138–139" },
    { id: 'f33', claim: "2PC is slow because it needs several round trips, and if the coordinator or a participant fails, every process in the transaction is blocked until it comes back; the participants must also implement the protocol.", cite: "UDS p.139" },
    { id: 'f34', claim: "Replicating the coordinator (and participants) with a consensus protocol such as Raft makes 2PC resilient to coordinator failures.", cite: "UDS p.140" },
    { id: 'f35', claim: "Spanner splits data into partitions, replicates each partition with Paxos, and implements 2PC across partitions with a group leader as coordinator; because the coordinator's log is replicated, another replica can be elected and resume the transaction if it crashes.", cite: "UDS pp.140–141" },
    { id: 'f36', claim: "Because 2PC blocks, it is generally combined with a blocking concurrency control protocol such as 2PL, so participants hold locks while waiting for the coordinator; it assumes available participants and short transactions, so it does not fit transactions that take hours or days, or organizations unwilling to let others block their systems.", cite: "UDS p.145" },
    { id: 'f37', claim: "A saga instead runs local transactions and, if a later step fails, issues separate compensating transactions, such as cancelling a flight booking when the hotel booking fails.", cite: "UDS p.149" },
    { id: 'f38', claim: "2PC (two-phase commit) and 2PL (two-phase locking) are very different things: 2PC provides atomic commit across nodes, 2PL provides serializable isolation.", cite: "DDIA p.368" },
    { id: 'f39', claim: "A committed transaction cannot be retroactively aborted; its effects can later be undone by a separate, compensating transaction, but from the database's point of view that is a separate transaction.", cite: "DDIA p.368" },
  ],
}

export default lesson
