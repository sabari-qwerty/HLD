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

// Three regional replicas of a shopping app. Regions, users and values are illustrative.
const us = (extra: Partial<DNode> = {}) => node('us', 'replica', 'US replica', 2, 3, extra)
const eu = (extra: Partial<DNode> = {}) => node('eu', 'replica', 'EU replica', 10, 3, extra)
const ap = (extra: Partial<DNode> = {}) => node('ap', 'replica', 'Asia replica', 6, 7, extra)
const ua = (extra: Partial<DNode> = {}) => node('ua', 'user', 'Ana', 2, 0, { tag: 'near US', ...extra })
const ub = (extra: Partial<DNode> = {}) => node('ub', 'user', 'Ben', 10, 0, { tag: 'near EU', ...extra })
const ue = (extra: Partial<DEdge> = {}) => edge('ue', 'us', 'eu', { style: 'replication', ...extra })
const ua2 = (extra: Partial<DEdge> = {}) => edge('ua2', 'us', 'ap', { style: 'replication', ...extra })
const ea = (extra: Partial<DEdge> = {}) => edge('ea', 'eu', 'ap', { style: 'replication', ...extra })
const aw = (extra: Partial<DEdge> = {}) => edge('aw', 'ua', 'us', extra)
const bw = (extra: Partial<DEdge> = {}) => edge('bw', 'ub', 'eu', extra)

const lesson: Lesson = {
  num: 56,
  slug: 'coordination-avoidance',
  title: 'Coordination avoidance: CRDTs, causal consistency, CALM',
  summary: 'Let every replica accept writes without a leader or consensus, and still converge: deterministic merges, CRDTs, the CALM test for when you can skip coordination, and causal consistency for cause-before-effect.',
  level: 'Advanced',
  minutes: 14,
  prereqs: ['consensus-leader-election', 'multi-leader-replication', 'time-ordering', 'consistency-spectrum'],
  learn: [
    'Why a single total order limits scale and availability',
    'How deterministic merges make replicas converge',
    'CRDTs: merges that are order- and duplicate-proof',
    'CALM: monotonic programs need no coordination',
    'Causal consistency: effects never show before causes',
  ],
  steps: [
    step({
      id: 'leader-bottleneck',
      short: 'Every write, one line',
      kind: 'problem',
      title: 'One global order means one bottleneck',
      body: [
        'A shopping app has replicas in the US, the EU and Asia. Say the three run as one Raft-style group: every write goes through the group’s leader so all replicas apply writes in the same order. That works, but it costs.',
        'One process has to handle the updates one by one, so it caps throughput. And total order broadcast is not available during a network partition: the majority side can keep going, but a region that is cut off loses access to it.',
      ],
      metrics: [metric('rtt', 'Ana → EU leader → back', '150 ms')],
      facts: ['f1', 'f2', 'f34'],
      scene: scene(
        'Ana is near the US replica, but her write must travel to the EU leader first. The latency figure is illustrative.',
        [ua({ state: 'active' }), ub(), us({ tag: 'follower' }), eu({ state: 'slow', tag: 'leader: orders everything' }), ap({ tag: 'follower' })],
        [aw({ label: 'add to cart', active: true }), ue({ label: 'forward to leader', active: true, style: 'request' }), ea({ active: true })],
        [packet('aw'), packet('ue', { delayMs: 900 }), packet('ea', { style: 'replication', delayMs: 1800 })],
        ['request', 'replication'],
      ),
    }),
    step({
      id: 'write-anywhere',
      short: 'Write anywhere',
      kind: 'naive',
      title: 'First try: let every replica accept writes and overwrite',
      body: [
        'Drop the leader. Each user writes to the nearest replica, which applies the new value locally, acknowledges it, and sends it to the others. Nobody waits for a far-away leader, and each region keeps accepting writes on its own.',
        'The catch: replicas now receive the same updates in different orders, and with plain overwrites a different order means a different final value. So we need the divergence to be temporary: every update must eventually reach every replica, and replicas with the same updates must end up in the same state. That is **eventual consistency**.',
      ],
      whatChanged: ['− Leader', '+ Any replica accepts writes'],
      facts: ['f3', 'f4', 'f8'],
      scene: scene(
        'Ana writes to the US replica and Ben writes to the EU replica at the same time; each replica applies its write locally and forwards it to the others.',
        [ua({ state: 'active' }), ub({ state: 'active' }), us({ state: 'active' }), eu({ state: 'active' }), ap()],
        [aw({ label: 'write', active: true }), bw({ label: 'write', active: true }), ue({ active: true, bidirectional: true }), ua2({ active: true }), ea({ active: true })],
        [packet('aw'), packet('bw'), packet('ue', { style: 'replication', delayMs: 900 }), packet('ue', { style: 'replication', reverse: true, delayMs: 900 }), packet('ua2', { style: 'replication', delayMs: 900 }), packet('ea', { style: 'replication', delayMs: 900 })],
        ['request', 'replication'],
      ),
    }),
    step({
      id: 'order-matters',
      short: 'Order changes result',
      kind: 'break',
      title: 'Overwrites in a different order give a different answer',
      body: [
        'Three writes set a value: `write(1)`, `write(2)`, `write(3)`. One replica gets them in that order and ends at **3**. Another gets `write(3)`, `write(1)`, `write(2)` and ends at **2**.',
        'Both replicas applied the same updates. They still disagree, and nothing will ever fix it, because plain overwrites depend on order.',
      ],
      metrics: [metric('usv', 'US replica', '3', ['f23']), metric('euv', 'EU replica', '2', ['f23'], true)],
      facts: ['f23', 'f3'],
      scene: scene(
        'The US replica applies writes 1, 2, 3 and holds 3; the EU replica applies 3, 1, 2 and holds 2. The replicas have diverged.',
        [ua({ state: 'dimmed' }), ub({ state: 'dimmed' }), us({ state: 'failed', badge: '1 → 2 → 3 = 3' }), eu({ state: 'failed', badge: '3 → 1 → 2 = 2' }), ap({ state: 'slow', tag: 'which is right?' })],
        [ue({ style: 'error', active: true, bidirectional: true, label: 'diverged' }), ua2(), ea()],
        [packet('ue', { style: 'error' })],
        ['replication', 'error'],
      ),
    }),
    step({
      id: 'lww',
      short: 'Last writer wins',
      kind: 'technique',
      title: 'Give every conflict a fixed winner: last writer wins',
      body: [
        'If every possible conflict has one deterministic outcome, there is nothing to agree on. A **last-writer-wins register** stamps each write with a timestamp (a Lamport timestamp plus a replica ID to break ties). On merge, keep the bigger timestamp and drop the other.',
        'Two things together now give convergence: every update eventually reaches every replica (eventual delivery), and replicas that have applied the same updates have the same state, in any order (strong convergence). That is **strong eventual consistency**, and it needs no consensus.',
      ],
      callouts: [
        callout('warning', 'Last writer wins loses writes', 'Two concurrent writes do not both survive; the smaller timestamp is silently thrown away. A multi-value register instead keeps every concurrent value for the app to resolve.', ['f13', 'f15']),
      ],
      whatChanged: ['+ Timestamp on every write', 'Merge: keep the larger'],
      facts: ['f4', 'f6', 'f7', 'f12', 'f13'],
      scene: scene(
        'Both replicas compare the timestamps of the two writes and keep the one stamped later. Timestamps are illustrative.',
        [ua({ state: 'dimmed' }), ub({ state: 'dimmed' }), us({ state: 'active', badge: 'keep (t=9, EU)' }), eu({ state: 'active', badge: 'keep (t=9, EU)' }), ap({ state: 'active', badge: 'keep (t=9, EU)' })],
        [ue({ active: true, bidirectional: true, label: '(t=7) vs (t=9)' }), ua2({ active: true }), ea({ active: true })],
        [packet('ue', { style: 'replication' }), packet('ue', { style: 'replication', reverse: true }), packet('ea', { style: 'replication', delayMs: 900 })],
        ['replication'],
      ),
    }),
    step({
      id: 'crdt',
      short: 'CRDT merge',
      kind: 'technique',
      title: 'CRDTs: merges that ignore order and duplicates',
      body: [
        'Generalize the idea. Each replica answers reads from its local copy, applies an update locally, then broadcasts its state. When it receives another state, it **merges** it in.',
        'For this state-based kind of CRDT (a *convergent* replicated data type), the possible states must form a semilattice, so updates only move a state forward, and the merge must return the least upper bound of two states. That makes the merge idempotent, commutative and associative. As long as every state eventually reaches every replica, even through periodic state swaps after lost messages, replicas converge whatever order messages arrive in and however often they repeat. Merging integers by taking the maximum is the simplest example.',
        'Ana and Ben share one cart and edit it on different replicas, leaving two versions. Merge by **union**: `[milk, flour, eggs, bacon]` and `[eggs, milk, ham]` become `[milk, flour, eggs, bacon, ham]`. As long as people only add items, no item is lost.',
      ],
      callouts: [
        callout('good-to-know', 'Composable and forgiving', 'CRDTs compose (a map of registers is a key-value store, as Dynamo-style stores do), and replicas can even use a lossy broadcast if they regularly swap and merge state.', ['f11', 'f14']),
      ],
      whatChanged: ['Value → CRDT (merge = union)'],
      facts: ['f8', 'f9', 'f10', 'f11', 'f14', 'f15'],
      scene: scene(
        'Ana and Ben edit one shared cart on the US and EU replicas; the two versions are merged by union, and all replicas end with the same five items. Cart contents come from DDIA’s example.',
        [ua({ state: 'active', badge: 'cart: milk, flour, eggs, bacon' }), ub({ state: 'active', badge: 'same cart: eggs, milk, ham' }), us({ state: 'active', badge: '∪ → 5 items' }), eu({ state: 'active', badge: '∪ → 5 items' }), ap({ state: 'active', badge: '∪ → 5 items' })],
        [aw({ active: true }), bw({ active: true }), ue({ active: true, bidirectional: true, label: 'merge = union' }), ua2({ active: true }), ea({ active: true })],
        [packet('aw'), packet('bw'), packet('ue', { style: 'replication', delayMs: 900 }), packet('ue', { style: 'replication', reverse: true, delayMs: 900 }), packet('ua2', { style: 'replication', delayMs: 1500 }), packet('ea', { style: 'replication', delayMs: 1500 })],
        ['request', 'replication'],
      ),
    }),
    step({
      id: 'zombie-items',
      short: 'Removed items return',
      kind: 'break',
      title: 'Union brings deleted items back',
      body: [
        'Union only works for additions. Ben removes ham from the shared cart on the EU replica, while the US replica’s version still has ham. Merge by union, and ham is back in the cart.',
        'Amazon really shipped this: for a while its cart merge kept items that were added but not removals, and customers saw deleted items reappear.',
        'The fix is to remember the delete. Instead of simply erasing ham, leave a **tombstone**: a marker with a version number that says “removed”, so a merge knows the item was deleted. CRDT datatypes such as Riak’s can merge versions automatically, including preserving deletions.',
      ],
      whatChanged: ['+ Tombstones for removals'],
      facts: ['f16', 'f17', 'f18', 'f19'],
      scene: scene(
        'Ben’s removal of ham from the shared cart on the EU replica is undone when the US replica’s version, which still contains ham, is merged by union.',
        [ua({ state: 'dimmed' }), ub({ state: 'active', tag: 'removed ham' }), us({ badge: '…, ham' }), eu({ state: 'failed', badge: 'ham is back!' }), ap({ badge: '…, ham' })],
        [bw({ label: 'remove ham', active: true }), ue({ label: 'union', active: true, style: 'error' }), ua2(), ea()],
        [packet('bw'), packet('ue', { style: 'error', delayMs: 900 })],
        ['request', 'replication', 'error'],
      ),
    }),
    step({
      id: 'calm',
      short: 'CALM: monotonic?',
      kind: 'technique',
      title: 'CALM: when can you skip coordination entirely?',
      body: [
        'The **CALM theorem** gives the test: a program can be made consistent without coordination if and only if it is **monotonic**. Monotonic means new input only adds to the output and never takes earlier output back.',
        'Set union is monotonic. Plain assignment is not, because it wipes the old value. So redesign the operation: UDS’s counter with `increment(1)` three times gives 3, and increments can be reordered any way without changing the result, while three plain `write`s did not. In the picture, three different increments, +1, +2 and +3 from zero, reach 6 in every order. (Reordering is safe; duplicates are not: applying the same raw increment twice would count it twice, so each must be applied once.)',
        'You can also make assignment monotonic by pairing it with a logical clock, which is exactly what LWW and multi-value registers do. The value a reader sees can still change, but the stored state (value plus timestamp) only moves forward.',
      ],
      callouts: [
        callout('key-idea', 'Different “consistent”', 'CALM means the program’s output is the same in any input order. It is not linearizability, the C in CAP, which is about reads and writes.', ['f22']),
      ],
      whatChanged: ['write(n) → increment(n)'],
      metrics: [metric('inc', 'increment(1) × 3 (UDS)', '3', ['f23'], true), metric('sum', '+1, +2, +3 in any order', '6')],
      facts: ['f20', 'f21', 'f22', 'f23', 'f24'],
      scene: scene(
        'Starting from zero, each replica applies the increments +1, +2 and +3 in a different order, and every replica ends at 6. The values are illustrative.',
        [ua({ state: 'active' }), ub({ state: 'active' }), us({ state: 'active', badge: '+1 +2 +3 = 6' }), eu({ state: 'active', badge: '+3 +1 +2 = 6' }), ap({ state: 'active', badge: '+2 +3 +1 = 6' })],
        [aw({ label: 'increment(1)', active: true }), bw({ label: 'increment(3)', active: true }), ue({ active: true, bidirectional: true }), ua2({ active: true }), ea({ active: true })],
        [packet('aw'), packet('bw', { delayMs: 300 }), packet('ue', { style: 'replication', delayMs: 900 }), packet('ea', { style: 'replication', delayMs: 1200 }), packet('ua2', { style: 'replication', delayMs: 1500 })],
        ['request', 'replication'],
      ),
    }),
    step({
      id: 'effect-before-cause',
      short: 'Effect before cause',
      kind: 'break',
      title: 'Eventual consistency can show the effect before the cause',
      body: [
        'Ana uploads a photo, then adds it to a gallery. Two updates, and the second depends on the first.',
        'Eventual consistency promises that every update is eventually applied at every replica, but not in which order. The Asia replica might apply “add to gallery” before the photo itself, and a visitor sees a broken-image placeholder.',
      ],
      facts: ['f25'],
      scene: scene(
        'The Asia replica receives “add photo to gallery” before the photo upload, so a visitor there sees a missing image.',
        [ua({ state: 'active', tag: '1. upload 2. add to gallery' }), ub({ state: 'dimmed' }), us({ state: 'active', badge: 'photo ✓ gallery ✓' }), eu(), ap({ state: 'failed', badge: 'gallery ✓ photo ✗', tag: 'broken image' })],
        [aw({ active: true, label: 'upload, then add' }), ua2({ active: true, style: 'error', label: '2 arrives before 1' }), ue()],
        [packet('aw'), packet('ua2', { style: 'error', delayMs: 900 }), packet('ua2', { style: 'replication', delayMs: 2000, durationMs: 1600 })],
        ['request', 'replication', 'error'],
      ),
    }),
    step({
      id: 'causal',
      short: 'Causal consistency',
      kind: 'technique',
      title: 'Causal consistency: wait for what you depend on',
      body: [
        '**Causal consistency** keeps cause before effect, without a global order. If one operation happened before another, every replica sees them in that order. Unrelated, concurrent operations may appear in any order.',
        'The COPS store shows how. A client remembers the versions it has read and sends them with each write as **dependencies**. Here Ana reads photo v1, then writes the gallery entry, which carries “depends on photo v1”. Her local replica applies the write at once, acknowledges it and replicates it in the background. A remote replica holds the write until all its dependencies are committed locally, then applies it.',
        'It is weaker than strong consistency, but it is the strongest model that still stays available during a partition, and for many apps it is consistent enough.',
      ],
      whatChanged: ['+ Dependencies on each write', 'Remote replicas wait for them'],
      facts: ['f26', 'f27', 'f28', 'f29'],
      scene: scene(
        'Ana reads photo v1, then writes the gallery entry with a dependency on it. The Asia replica holds the gallery write until photo v1 is committed locally, then applies it. Versions are illustrative.',
        [ua({ state: 'active', tag: 'read photo v1, then write' }), ub({ state: 'dimmed' }), us({ state: 'active', badge: 'photo v1, gallery v2' }), eu(), ap({ state: 'active', badge: 'hold gallery until photo v1' })],
        [aw({ active: true, label: 'add (depends on photo v1)' }), ua2({ active: true, label: 'gallery v2 → needs photo v1' }), ue()],
        [packet('aw'), packet('ua2', { style: 'replication', delayMs: 900 }), packet('ua2', { style: 'replication', delayMs: 1800 })],
        ['request', 'replication'],
      ),
    }),
    step({
      id: 'cost',
      short: 'What you give up',
      kind: 'tradeoff',
      title: 'What avoiding coordination costs',
      body: [
        'You trade a single global truth for availability and speed. Last writer wins drops concurrent writes. Not every operation is monotonic: deciding right away which of several conflicting requests wins, such as the last seat or a username, needs coordination, and consensus is one way to do it.',
        'Acknowledging writes locally has a price too: if a COPS replica commits a write and fails before broadcasting it, that write can be lost. COPS accepts this to avoid waiting on far-away replicas before acknowledging.',
        'Some systems expose the trade-off as a dial. UDS’s example is Azure Cosmos DB, which offers 5 consistency models from eventual to strong, with weaker ones giving higher throughput.',
      ],
      callouts: [
        callout('key-idea', 'Coordination is expensive', 'Reduce it where you can: keep it off the critical path, apologize afterwards like sagas do, or use data types like CRDTs that need none.', ['f32']),
      ],
      metrics: [metric('cosmos', 'Cosmos DB consistency models', '5', ['f31'])],
      facts: ['f13', 'f20', 'f21', 'f30', 'f31', 'f33'],
      scene: scene(
        'The US replica acknowledged a write and crashed before replicating it, so the other replicas never receive that write unless the US replica’s copy is recovered.',
        [ua({ state: 'active', tag: 'got “ok”' }), ub(), us({ state: 'failed', badge: 'crashed before sending' }), eu({ tag: 'never got it' }), ap({ tag: 'never got it' })],
        [aw({ active: true, label: 'write → ok', bidirectional: true }), ue({ broken: true }), ua2({ broken: true }), ea()],
        [packet('aw'), packet('aw', { style: 'response', reverse: true, delayMs: 900 }), packet('ue', { style: 'replication', delayMs: 1400, dropAt: 0.3 })],
        ['request', 'response', 'replication'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Agree on the merge, not on the order',
      body: [
        'A total order needs consensus, funnels updates through one leader, and is not available to replicas cut off by a partition. If replicas instead accept writes anywhere, every update eventually reaches every replica, and merges are deterministic, they converge without consensus.',
        'State-based CRDTs make merges order- and duplicate-proof. CALM says monotonic programs can skip coordination. Causal consistency adds cause-before-effect while staying available. Use coordination only where the program truly needs it.',
      ],
      facts: ['f2', 'f4', 'f6', 'f9', 'f20', 'f26', 'f32'],
      scene: scene(
        'All three regional replicas accept writes and exchange states; each merges what it receives and they converge.',
        [ua({ state: 'active' }), ub({ state: 'active' }), us({ state: 'active', badge: 'merged' }), eu({ state: 'active', badge: 'merged' }), ap({ state: 'active', badge: 'merged' })],
        [aw({ active: true }), bw({ active: true }), ue({ active: true, bidirectional: true }), ua2({ active: true, bidirectional: true }), ea({ active: true, bidirectional: true })],
        [packet('ue', { style: 'replication' }), packet('ua2', { style: 'replication', delayMs: 300 }), packet('ea', { style: 'replication', delayMs: 600 })],
        ['request', 'replication'],
      ),
    }),
  ],
  wwh: {
    why: [
      'A total order of writes needs consensus, funnels updates through one process (such as a Raft leader), and is not available to replicas cut off by a partition.',
      'Minimizing coordination is how you build systems that scale and stay available.',
    ],
    when: [
      'Geographically spread replicas that must each accept writes, for data such as shopping carts, counters and concurrently edited documents.',
      'Operations that can be made monotonic (adding to sets, incrementing counters) are good candidates under CALM.',
      'Causal consistency when users must see causes before effects but you still want availability under partitions.',
    ],
    whenNot: [
      'Not for immediate global uniqueness or exclusive allocation, such as a username or the last seat; those non-monotonic decisions need coordination, for example consensus.',
      'Avoid last writer wins when losing a concurrent write is unacceptable.',
    ],
    how: [
      'Let any replica accept writes, apply them locally and broadcast state.',
      'For a state-based CRDT, merge with a least-upper-bound function that is idempotent, commutative and associative, such as max, union, or LWW by timestamp, and make sure state eventually reaches every replica (anti-entropy covers lost messages).',
      'Prefer operations that commute, like increments, over plain overwrites.',
      'Use tombstones so removals survive merges.',
      'For causal consistency, attach the versions a client has read as dependencies and delay remote application until they are committed locally.',
    ],
    tradeoffs: [
      'Last writer wins silently drops concurrent writes; multi-value registers push resolution onto the app.',
      'Acknowledging locally means a write can be lost if the replica fails before replicating it.',
      'In UDS’s Cosmos DB example, weaker consistency models give higher throughput but fewer guarantees.',
    ],
    facts: ['f1', 'f2', 'f4', 'f6', 'f9', 'f11', 'f13', 'f15', 'f18', 'f19', 'f20', 'f21', 'f23', 'f26', 'f28', 'f29', 'f30', 'f31', 'f32', 'f33'],
  },
  quiz: [
    {
      q: 'In a state-based CRDT, which properties of the state merge let replicas converge even when states arrive out of order or twice?',
      options: [
        'A single leader orders all updates',
        'The merge is idempotent, commutative and associative',
        'Every replica uses a perfectly synchronized clock',
        'Clients retry until all replicas acknowledge',
      ],
      answer: 1,
      explain: 'A merge that returns the least upper bound is idempotent, commutative and associative, so the order and duplication of merged states do not matter.',
      facts: ['f9', 'f10'],
    },
    {
      q: 'Under the CALM theorem, which of these can run consistently without coordination?',
      options: [
        'Overwriting a variable with whichever write arrives',
        'Adding elements to a set (set union)',
        'Rejecting a second registration for the same username',
        'Deleting a row only if nobody else changed it',
      ],
      answer: 1,
      explain: 'CALM: a program has a coordination-free consistent implementation if and only if it is monotonic. Set union only grows; assignment overwrites earlier output.',
      facts: ['f20', 'f21'],
    },
    {
      q: 'Ana uploads a photo, then adds it to her gallery. What does causal consistency guarantee that eventual consistency does not?',
      options: [
        'Every replica sees both updates instantly',
        'No replica shows the gallery entry before the photo it depends on',
        'All replicas see all operations in one global order',
        'The write can never be lost',
      ],
      answer: 1,
      explain: 'Causal consistency preserves happened-before order; eventual consistency can show the gallery reference before the image exists.',
      facts: ['f25', 'f26'],
    },
  ],
  sources: [
    { id: 'f1', claim: "State machine replication needs fault-tolerant total order broadcast (every replica gets the same updates in the same order) plus a deterministic update function, and the total order broadcast is the hard part because it requires consensus.", cite: "UDS p.113" },
    { id: 'f2', claim: "Needing a total order is a scalability bottleneck, because updates must be processed one after another by a single process such as the Raft leader, and total order broadcast is not available during network partitions because the CAP theorem applies to it too.", cite: "UDS p.113" },
    { id: 'f3', claim: "Without a total order, any replica could accept writes instead of sending them through one leader, but replicas that receive messages in different orders will diverge, so the divergence must be temporary and replicas must eventually converge; that is the essence of eventual consistency.", cite: "UDS p.116" },
    { id: 'f4', claim: "Eventual consistency requires eventual delivery (every update applied at one replica is eventually applied at all) and convergence (replicas that applied the same updates eventually reach the same state).", cite: "UDS p.116" },
    { id: 'f5', claim: "Conflicting writes could be reconciled with consensus off the critical path, which has better availability and performance than total order broadcast, but getting the reconciliation logic right is not trivial.", cite: "UDS p.117" },
    { id: 'f6', claim: "If every possible conflict has a deterministic outcome (for example the write with the greatest timestamp always wins), there are no conflicts by design and no consensus is needed; adding strong convergence (replicas that executed the same updates have the same state) gives strong eventual consistency.", cite: "UDS pp.117–118" },
    { id: 'f7', claim: "With strong eventual consistency you can build systems that are available, (strongly eventual) consistent and partition tolerant.", cite: "UDS p.118" },
    { id: 'f8', claim: "In the replication scheme UDS describes, a replica answers queries from its local copy, applies an update locally and then broadcasts the updated object, and merges any object it receives with its own.", cite: "UDS p.118" },
    { id: 'f9', claim: "Replicas converge if the object's states form a semilattice and the merge returns the least upper bound of two states, which makes merge idempotent, commutative and associative; such a type is a convergent replicated data type, part of the CRDT family.", cite: "UDS p.118" },
    { id: 'f10', claim: "For example, with integers and a merge that takes the maximum, replicas converge to the global maximum even if updates arrive out of order or more than once.", cite: "UDS p.118" },
    { id: 'f11', claim: "Replicas can even use an unreliable broadcast if they periodically exchange and merge their states (anti-entropy), although naive periodic state exchanges can be expensive.", cite: "UDS p.119" },
    { id: 'f12', claim: "A last-writer-wins (LWW) register tags each update with a timestamp, such as a Lamport timestamp plus a replica ID to break ties, and a merge keeps the state with the greater timestamp and discards the other.", cite: "UDS p.119" },
    { id: 'f13', claim: "The main issue with LWW registers is that concurrent conflicting updates are resolved by taking the one with the greater timestamp, which may not make sense; a multi-value (MV) register instead tags updates with vector clocks and keeps all concurrent updates for the application to resolve.", cite: "UDS pp.119–120" },
    { id: 'f14', claim: "CRDTs compose: a dictionary of LWW or MV registers gives a convergent key-value store, which is the approach Dynamo-style data stores follow.", cite: "UDS p.120" },
    { id: 'f15', claim: "Picking one sibling value by timestamp (last write wins) loses data, while merging shopping-cart siblings by taking the union keeps everything: [milk, flour, eggs, bacon] and [eggs, milk, ham] merge into [milk, flour, eggs, bacon, ham].", cite: "DDIA p.206" },
    { id: 'f16', claim: "If people can also remove items, the union of siblings may be wrong: an item removed in only one sibling reappears after the merge.", cite: "DDIA p.206" },
    { id: 'f17', claim: "For a time, Amazon's shopping-cart conflict resolution preserved items added to the cart but not items removed, so customers sometimes saw removed items reappear.", cite: "DDIA p.189" },
    { id: 'f18', claim: "To handle removals, the system cannot simply delete an item; it must leave a marker with a version number, called a tombstone, so merges know the item was removed.", cite: "DDIA p.207" },
    { id: 'f19', claim: "CRDTs are a family of data structures for sets, maps, ordered lists, counters and more that can be edited concurrently and resolve conflicts automatically in sensible ways; Riak's CRDT datatypes can merge siblings automatically, including preserving deletions.", cite: "DDIA pp.189, 207" },
    { id: 'f20', claim: "The CALM theorem states that a program has a consistent, coordination-free distributed implementation if and only if it is monotonic.", cite: "UDS p.123" },
    { id: 'f21', claim: "A program is monotonic if new inputs only refine its output and never take back earlier output, like computing a set union; CRDTs are monotonic, while variable assignment is not because it overwrites the prior value.", cite: "UDS p.123" },
    { id: 'f22', claim: "Consistency in CALM is not linearizability: a CALM-consistent program produces the same output whatever order the inputs arrive in, and says nothing about the consistency of reads and writes.", cite: "UDS pp.123–124" },
    { id: 'f23', claim: "With plain writes the order matters: write(1), write(2), write(3) gives 3 but write(3), write(1), write(2) gives 2; with an increment operation, increment(1) three times gives 3 in any order.", cite: "UDS p.124" },
    { id: 'f24', claim: "A plain register assignment is not monotonic, but combining it with a logical clock, as LWW and MV registers do, gives a monotonic implementation.", cite: "UDS p.124" },
    { id: 'f25', claim: "Eventual consistency does not preserve happened-before order: if you upload a picture and then add it to a gallery, the gallery may reference the image before it is available and show a missing-image placeholder.", cite: "UDS p.125" },
    { id: 'f26', claim: "Causal consistency preserves happened-before order without strong consistency; it is weaker than strong consistency but stronger than eventual, is \"consistent enough\" for many applications, and is provably the strongest model that still allows systems that are available and partition tolerant.", cite: "UDS p.125" },
    { id: 'f27', claim: "Causal consistency is a partial order: processes must agree on the order of causally related operations but may disagree on the order of concurrent ones.", cite: "UDS pp.125–126" },
    { id: 'f28', claim: "In COPS, any replica accepts reads and writes, clients talk to their closest replica, each client records the versions it has read as dependencies, and a write carries those dependencies; the local replica applies it, acknowledges the client and broadcasts it asynchronously.", cite: "UDS pp.126–127" },
    { id: 'f29', claim: "A COPS replica receiving a replicated write first checks that all its dependencies are committed locally and waits until they are before applying it, which guarantees causal consistency.", cite: "UDS p.127" },
    { id: 'f30', claim: "A COPS replica could fail after committing an update locally but before broadcasting it, which can result in data loss; COPS considers this trade-off acceptable to avoid waiting on long-distance replicas before acknowledging a client write.", cite: "UDS pp.127–128" },
    { id: 'f31', claim: "There is a trade-off between consistency and availability/performance, so building scalable and available systems means minimizing coordination; Azure Cosmos DB, for example, lets developers pick among 5 consistency models, with weaker ones giving higher throughput.", cite: "UDS p.128" },
    { id: 'f32', claim: "Coordination is expensive and hurts scalability and performance, so reduce it where possible, for example by keeping it off the critical path, apologizing for inconsistencies afterwards as sagas do, or using protocols such as CRDTs that guarantee consistency without coordination.", cite: "UDS pp.153–154" },
    { id: 'f33', claim: "Deciding which of several mutually incompatible concurrent operations wins, such as several customers booking the last seat or registering the same username, is something a consensus algorithm could be used to decide.", cite: "DDIA p.377" },
    { id: 'f34', claim: "Consensus needs a strict majority; if a network failure cuts some nodes off from the rest, only the majority portion can make progress and the rest is blocked.", cite: "DDIA p.381" },
  ],
}

export default lesson
