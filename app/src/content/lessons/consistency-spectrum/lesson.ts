import type { DEdge, DiagramScene, DNode, Packet } from '@/content/schema/diagram'
import type { Callout, Lesson, Metric, Step } from '@/content/schema/lesson'

const node = (id: string, kind: DNode['kind'], label: string, x: number, y: number, extra: Partial<DNode> = {}): DNode =>
  ({ id, kind, label, x, y, state: 'idle', ...extra })
const edge = (id: string, from: string, to: string, extra: Partial<DEdge> = {}): DEdge =>
  ({ id, from, to, style: 'request', bidirectional: false, active: false, broken: false, ...extra })
const packet = (on: string, extra: Partial<Packet> = {}): Packet =>
  ({ edge: on, style: 'request', reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...extra })
const scene = (caption: string, nodes: DNode[], edges: DEdge[] = [], packets: Packet[] = [], legend: DiagramScene['legend'] = ['request', 'response', 'replication']): DiagramScene =>
  ({ nodes, edges, packets, legend, caption })
const callout = (kind: Callout['kind'], title: string, body: string, facts: string[]): Callout =>
  ({ kind, title, body, facts })
const metric = (id: string, label: string, value: string, facts: string[] = [], emphasis = false): Metric =>
  ({ id, label, value, emphasis, illustrative: facts.length === 0, facts })
const step = (s: Pick<Step, 'id' | 'short' | 'kind' | 'title' | 'body' | 'scene' | 'facts'> & Partial<Step>): Step =>
  ({ callouts: [], whatChanged: [], metrics: [], ...s })

// The match-score scenario follows DDIA's Alice-and-Bob example (f4). Node names and lag labels are illustrative.
const referee = (extra: Partial<DNode> = {}) => node('ref', 'client', 'Score desk', 1, 1, { sub: 'writes the score', ...extra })
const leader = (extra: Partial<DNode> = {}) => node('leader', 'database', 'Leader', 6, 1, extra)
const f1 = (extra: Partial<DNode> = {}) => node('f1', 'replica', 'Follower 1', 3, 5, { sub: 'up to date', ...extra })
const f2 = (extra: Partial<DNode> = {}) => node('f2', 'replica', 'Follower 2', 9, 5, { sub: 'lagging', ...extra })
const alice = (extra: Partial<DNode> = {}) => node('alice', 'mobile', 'Alice', 1, 8, extra)
const bob = (extra: Partial<DNode> = {}) => node('bob', 'mobile', 'Bob', 11, 8, extra)
const cluster = (o: { leader?: Partial<DNode>; f1?: Partial<DNode>; f2?: Partial<DNode>; alice?: Partial<DNode>; bob?: Partial<DNode> } = {}) =>
  [referee(), leader(o.leader), f1(o.f1), f2(o.f2), alice(o.alice), bob(o.bob)]
const write = (label = 'score 1–0') => edge('ref-l', 'ref', 'leader', { label, active: true })
const repl = (lagging = true) => [
  edge('l-f1', 'leader', 'f1', { style: 'replication', active: true }),
  edge('l-f2', 'leader', 'f2', { style: 'replication', active: true, label: lagging ? 'behind' : undefined }),
]
const replPackets = (slowF2 = true) => [
  packet('l-f1', { style: 'replication', delayMs: 600 }),
  packet('l-f2', { style: 'replication', delayMs: slowF2 ? 2400 : 600, durationMs: slowF2 ? 1800 : 900 }),
]

const lesson: Lesson = {
  num: 51,
  slug: 'consistency-spectrum',
  title: 'Consistency spectrum: linearizable → sequential → causal → eventual',
  summary: 'Replicas lag, so readers can disagree. Walk down the ladder of consistency models, from “one copy of the data” to “it will settle eventually”, and see what each rung costs.',
  level: 'Intermediate',
  minutes: 13,
  prereqs: ['leader-follower-replication', 'replication-lag'],
  learn: [
    'Why two readers can get two different answers',
    'Linearizable: act like one copy, at a cost',
    'Sequential: same order, no promise of when',
    'Eventual: copies converge if writes stop',
    'Causal: cause before effect, can stay available',
  ],
  steps: [
    step({
      id: 'two-answers',
      short: 'Two fans, two answers',
      kind: 'problem',
      title: 'Two fans in one room get two different scores',
      body: [
        'A sports site keeps the match score in a database with one leader and two followers. The final whistle blows and the score desk writes the result to the leader.',
        'Alice reloads, hits Follower 1, sees the final score and shouts it out. Bob reloads *after* hearing her, but his read lands on Follower 2, which has not caught up. His phone says the game is still on.',
      ],
      callouts: [
        callout('key-idea', 'Why this feels wrong', 'Bob started his read after Alice finished hers, so he expects an answer at least as new as hers. A stale answer breaks that expectation.', ['f4']),
      ],
      facts: ['f1', 'f4', 'f24'],
      scene: scene(
        'The leader replicates the final score to both followers, but Follower 2 is behind. Alice reads the final 1–0 from Follower 1 while Bob’s read from Follower 2 says the game is still on.',
        cluster({ f1: { state: 'active', badge: '1–0 final' }, f2: { state: 'slow', badge: 'game still on' }, alice: { tag: 'sees 1–0' }, bob: { tag: 'game still on' } }),
        [write(), ...repl(), edge('a-f1', 'alice', 'f1', { active: true, bidirectional: true }), edge('b-f2', 'bob', 'f2', { active: true, bidirectional: true })],
        [packet('ref-l'), ...replPackets(), packet('a-f1', { delayMs: 1500 }), packet('b-f2', { delayMs: 1800 })],
      ),
    }),
    step({
      id: 'any-replica',
      short: 'Read from any copy',
      kind: 'naive',
      title: 'First try: let any follower answer reads',
      body: [
        'Reads don’t change anything, so why send them all to the leader? Spread them over the followers and the site can serve more readers.',
        'That is a real gain. If every read had to go through the leader, read throughput would be capped at what one process can do.',
      ],
      whatChanged: ['Reads go to whichever follower is free'],
      metrics: [metric('readers', 'Copies serving reads', '2 of 3')],
      facts: ['f5'],
      scene: scene(
        'Alice and Bob each read from whichever follower a load balancer picks, so the leader only handles writes.',
        cluster({ f1: { state: 'active' }, f2: { state: 'active' } }),
        [write(), ...repl(false), edge('a-f1', 'alice', 'f1', { active: true }), edge('b-f2', 'bob', 'f2', { active: true })],
        [packet('ref-l'), ...replPackets(false), packet('a-f1', { delayMs: 300 }), packet('b-f2', { delayMs: 600 })],
      ),
    }),
    step({
      id: 'time-travel',
      short: 'Reads go back in time',
      kind: 'break',
      title: 'One reader can even watch time run backwards',
      body: [
        'Followers lag the leader by different amounts. If Alice’s first reload hits Follower 1 and her second hits Follower 2, she sees the final score and then the game “un-ends”.',
        'Nothing crashed, and Follower 2 answers successfully, just with an older state. The copies are at different points in the history, and a reader that hops between them sees the jumps.',
      ],
      callouts: [
        callout('warning', 'The rule we broke', 'Readers expected the system to behave as if there were one copy of the data. Spreading reads over lagging copies gave up that illusion.', ['f2', 'f13']),
      ],
      facts: ['f5', 'f13'],
      scene: scene(
        'Alice reads the final score from Follower 1, then her next read goes to the lagging Follower 2, which successfully returns the older “still playing” state.',
        cluster({ f1: { badge: '1–0 final' }, f2: { state: 'slow', badge: 'still playing (behind)' }, alice: { tag: 'final, then still on?!', state: 'active' }, bob: { state: 'dimmed' } }),
        [...repl(), edge('a-f1', 'alice', 'f1', { label: 'read 1', active: true, bidirectional: true }), edge('a-f2', 'alice', 'f2', { label: 'read 2', active: true, bidirectional: true })],
        [packet('a-f1'), packet('a-f1', { style: 'response', reverse: true, delayMs: 900 }), packet('a-f2', { delayMs: 1800 }), packet('a-f2', { style: 'response', reverse: true, delayMs: 2700 })],
      ),
    }),
    step({
      id: 'linearizable',
      short: 'Linearizable',
      kind: 'technique',
      title: 'Top rung: linearizable (strong) consistency',
      body: [
        'Send every read and write to the leader, and before answering, have the leader confirm with a majority of replicas that it is still the leader. A replaced leader that doesn’t know it yet would otherwise serve old data. Now each request seems to take effect at one instant, as if there were a single copy of the data.',
        'That is **linearizability**. Once a write finishes, every read that starts afterwards returns that value or a newer one. It is a promise about *recency*: no answers from a stale cache or replica.',
      ],
      callouts: [
        callout('good-to-know', 'Many names, one idea', 'Linearizability is also called atomic, strong, immediate or external consistency.', ['f2']),
      ],
      whatChanged: ['All reads and writes go to the leader', '+ Leader confirms with a majority'],
      facts: ['f2', 'f3', 'f7', 'f8'],
      scene: scene(
        'Alice and Bob both read from the leader, so both see the final score as soon as the write completes.',
        cluster({ leader: { state: 'active', badge: '1–0 final' }, f1: { state: 'dimmed' }, f2: { state: 'dimmed' }, alice: { tag: 'sees 1–0' }, bob: { tag: 'sees 1–0' } }),
        [write(), ...repl(), edge('a-l', 'alice', 'leader', { active: true, bidirectional: true }), edge('b-l', 'bob', 'leader', { active: true, bidirectional: true })],
        [packet('ref-l'), packet('a-l', { delayMs: 900 }), packet('b-l', { delayMs: 1100 }), packet('a-l', { style: 'response', reverse: true, delayMs: 1800 }), packet('b-l', { style: 'response', reverse: true, delayMs: 2000 })],
      ),
    }),
    step({
      id: 'linearizable-cost',
      short: 'The price of the top',
      kind: 'tradeoff',
      title: 'In this design, the leader becomes a bottleneck',
      body: [
        'In this leader-based design, the leader can’t answer a read from its own memory alone. The majority check comes first, and that round trip considerably increases the time to serve each read.',
        'Every reader also queues at one machine, and that single chokepoint limits throughput. More generally, making a system linearizable can hurt performance and availability, especially when network delays are large, such as with copies spread across continents.',
      ],
      metrics: [metric('hops', 'Leadership confirmation', 'Quorum round trip', ['f8'], true)],
      facts: ['f8', 'f9', 'f21'],
      scene: scene(
        'Before answering Alice, the leader asks the followers to confirm it is still leader, while Bob waits in line.',
        cluster({ leader: { state: 'slow', badge: 'still leader?' }, f1: { state: 'active' }, f2: { state: 'active' }, alice: { tag: 'waiting' }, bob: { tag: 'queued' } }),
        [
          edge('a-l', 'alice', 'leader', { active: true }),
          edge('b-l', 'bob', 'leader', { active: true }),
          edge('l-f1', 'leader', 'f1', { label: 'confirm', active: true, bidirectional: true, style: 'handshake' }),
          edge('l-f2', 'leader', 'f2', { active: true, bidirectional: true, style: 'handshake' }),
        ],
        [packet('a-l'), packet('b-l', { delayMs: 200 }), packet('l-f1', { style: 'handshake', delayMs: 900 }), packet('l-f2', { style: 'handshake', delayMs: 900 }), packet('l-f1', { style: 'handshake', reverse: true, delayMs: 1800 })],
        ['request', 'handshake'],
      ),
    }),
    step({
      id: 'sequential',
      short: 'Sequential',
      kind: 'technique',
      title: 'One rung down: sequential consistency',
      body: [
        'Let followers serve reads again, but pin each reader to one follower. Every follower applies the leader’s updates in the same order. They can lag, but they never reorder.',
        'Alice and Bob only read, so they may see the score change at different moments, but never in a different order. This is **sequential consistency**: all observers see operations in the same order, with no promise about *when* a change shows up.',
      ],
      callouts: [
        callout('key-idea', 'Like a queue', 'A producer and a consumer sharing a queue see items in the same order, but the consumer can lag behind the producer.', ['f12']),
        callout('warning', 'This demo is read-only', 'Alice and Bob never write. A client that writes through the leader and then reads from a lagging pinned follower may not see its own write yet, so this simple setup only covers readers watching one ordered stream of updates.', ['f10']),
      ],
      whatChanged: ['Alice pinned to Follower 1', 'Bob pinned to Follower 2'],
      facts: ['f10', 'f11', 'f12'],
      scene: scene(
        'Both followers apply the same updates in the same order. Bob, pinned to the slower follower, sees each one a little later than Alice.',
        cluster({ f1: { state: 'active', badge: 'playing → 1–0' }, f2: { state: 'active', sub: 'same order, later', badge: 'playing → …' }, alice: { tag: 'pinned' }, bob: { tag: 'pinned' } }),
        [write(), ...repl(), edge('a-f1', 'alice', 'f1', { active: true, bidirectional: true }), edge('b-f2', 'bob', 'f2', { active: true, bidirectional: true })],
        [packet('ref-l'), ...replPackets(), packet('a-f1', { delayMs: 1500 }), packet('b-f2', { delayMs: 1500 })],
      ),
    }),
    step({
      id: 'pinned-down',
      short: 'Pinned follower dies',
      kind: 'break',
      title: 'When your follower goes down, so do you',
      body: [
        'Pinning has a cost. If Follower 2 crashes, Bob cannot read at all, even though the leader and Follower 1 are fine.',
        'One fallback is to let Bob read from any follower that is reachable. That raises availability, but it takes us back to the time-travel problem.',
      ],
      facts: ['f13'],
      scene: scene(
        'Follower 2 has failed. Bob’s reads, pinned to it, are dropped even though Follower 1 is healthy.',
        cluster({ f1: { state: 'active' }, f2: { state: 'failed', badge: 'down', sub: 'crashed' }, bob: { tag: 'no answer', state: 'failed' } }),
        [write(), edge('l-f1', 'leader', 'f1', { style: 'replication', active: true }), edge('l-f2', 'leader', 'f2', { style: 'replication', broken: true }), edge('a-f1', 'alice', 'f1', { active: true }), edge('b-f2', 'bob', 'f2', { style: 'error', broken: true })],
        [packet('ref-l'), packet('l-f1', { style: 'replication', delayMs: 600 }), packet('a-f1', { delayMs: 900 }), packet('b-f2', { style: 'error', dropAt: 0.6, delayMs: 900 })],
        ['request', 'replication', 'error'],
      ),
    }),
    step({
      id: 'eventual',
      short: 'Eventual',
      kind: 'technique',
      title: 'Bottom rung: eventual consistency',
      body: [
        'Let every reader use any follower that answers. The only promise left: if writes stop, the copies converge to the same final state as the updates finish propagating.',
        'That is **eventual consistency**. It is easy to keep available, but hard to program against, because subtle bugs creep in that are hard to reproduce. It is perfectly fine when a slightly stale value does no harm, like a count of site visitors.',
      ],
      callouts: [
        callout('good-to-know', 'Where it fits', 'A visitor counter that is a few hits behind hurts no one. A bank balance that jumps around would.', ['f15']),
      ],
      whatChanged: ['Any reader → any follower'],
      metrics: [metric('promise', 'Read-order promise', 'none', ['f14', 'f16'], true)],
      facts: ['f14', 'f15', 'f16'],
      scene: scene(
        'Readers use whichever follower answers. The followers differ for a while and converge once the score stops changing.',
        cluster({ f1: { state: 'active', badge: '1–0' }, f2: { state: 'active', badge: 'playing → 1–0', sub: 'catching up' }, alice: { tag: 'any copy' }, bob: { tag: 'any copy' } }),
        [write(), ...repl(), edge('a-f1', 'alice', 'f1', { active: true }), edge('a-f2', 'alice', 'f2', { active: true }), edge('b-f2', 'bob', 'f2', { active: true })],
        [packet('ref-l'), ...replPackets(), packet('a-f1', { delayMs: 300 }), packet('a-f2', { delayMs: 1200 }), packet('b-f2', { delayMs: 700 })],
      ),
    }),
    step({
      id: 'missing-photo',
      short: 'Effect before cause',
      kind: 'break',
      title: 'Eventual consistency can show the effect before the cause',
      body: [
        'Alice uploads a photo of the match, then adds it to her gallery. Two writes, one caused by the other.',
        'Eventual consistency doesn’t make the two updates travel in order. Here the photo takes a slow path through Follower 1 while the gallery update goes straight to Follower 2. Bob opens the gallery and sees a broken-image placeholder, because the photo it points to has not arrived yet.',
      ],
      facts: ['f16'],
      scene: scene(
        'The photo and the gallery update travel on separate paths. The gallery update reaches Follower 2 first, so Bob sees a gallery entry with a missing image. The paths are illustrative.',
        cluster({ leader: { badge: 'gallery update' }, f1: { badge: 'photo', sub: 'forwards photo' }, f2: { state: 'failed', badge: 'gallery, no photo' }, alice: { tag: 'photo, then gallery' }, bob: { tag: 'broken image' } }),
        [
          edge('a-f1', 'alice', 'f1', { label: '1. photo', active: true }),
          edge('a-l', 'alice', 'leader', { label: '2. gallery', active: true }),
          edge('f1-f2', 'f1', 'f2', { style: 'replication', active: true, label: 'slow' }),
          edge('l-f2', 'leader', 'f2', { style: 'replication', active: true }),
          edge('b-f2', 'bob', 'f2', { active: true, bidirectional: true, style: 'error' }),
        ],
        [packet('a-f1'), packet('a-l', { delayMs: 400 }), packet('f1-f2', { style: 'replication', delayMs: 900, durationMs: 2400 }), packet('l-f2', { style: 'replication', delayMs: 1300 }), packet('b-f2', { style: 'error', delayMs: 2400 })],
        ['request', 'replication', 'error'],
      ),
    }),
    step({
      id: 'causal',
      short: 'Causal',
      kind: 'technique',
      title: 'A middle rung: causal consistency',
      body: [
        '**Causal consistency** keeps the happened-before order: if one write happened before another, every replica must process them in that order. If the photo hasn’t arrived, the gallery update waits, so the entry only becomes visible after its photo.',
        'Writes with no link between them, say two strangers posting at once, may show up in different orders on different replicas. It is a *partial* order. Linearizability, by contrast, puts every operation on one timeline.',
      ],
      callouts: [
        callout('key-idea', 'Strong enough, can stay available', 'Causal consistency is provably the strongest model that still allows building systems that are available and partition tolerant. It is the strongest model that does not have to slow down because of network delays.', ['f17', 'f22']),
      ],
      whatChanged: ['Replicas apply a write only after the writes it depends on'],
      facts: ['f17', 'f18', 'f19', 'f22', 'f25'],
      scene: scene(
        'The same separate paths, but Follower 2 holds the gallery update until the photo it depends on has arrived, so Bob sees the entry only after its photo.',
        cluster({ leader: { badge: 'gallery update' }, f1: { badge: 'photo', sub: 'forwards photo' }, f2: { state: 'active', badge: 'gallery waits for photo' }, alice: { tag: 'photo, then gallery' }, bob: { tag: 'photo, then entry' } }),
        [
          edge('a-f1', 'alice', 'f1', { label: '1. photo', active: true }),
          edge('a-l', 'alice', 'leader', { label: '2. gallery', active: true }),
          edge('f1-f2', 'f1', 'f2', { style: 'replication', active: true, label: 'slow' }),
          edge('l-f2', 'leader', 'f2', { style: 'replication', active: true, label: 'held' }),
          edge('b-f2', 'bob', 'f2', { active: true, bidirectional: true }),
        ],
        [packet('a-f1'), packet('a-l', { delayMs: 400 }), packet('f1-f2', { style: 'replication', delayMs: 900, durationMs: 2400 }), packet('l-f2', { style: 'replication', delayMs: 1300 }), packet('b-f2', { style: 'response', reverse: true, delayMs: 3600 })],
      ),
    }),
    step({
      id: 'pick-per-feature',
      short: 'Pick per feature',
      kind: 'case',
      title: 'Choose the rung for each piece of data',
      body: [
        'You don’t pick one model for the whole product. Ask what goes wrong if this value is a little stale or out of order.',
        'A leader-election lock, or claiming a username, needs linearizability: every node has to agree on one current value. The name must be claimed atomically as the data is written (“claim it if it’s free”), so that if two people try at once, one of them gets an error. A separate “is it taken?” check followed by a write can race. A gallery needs cause before effect, so causal is enough. A visitor counter can be eventual.',
      ],
      callouts: [
        callout('anti-pattern', 'Strong everywhere', 'Many systems that seem to need linearizability really only need causal consistency, which can be implemented more efficiently.', ['f22']),
      ],
      facts: ['f15', 'f17', 'f22', 'f23'],
      scene: scene(
        'Three kinds of data, each matched to the weakest model that still keeps it correct.',
        [
          node('lock', 'note', 'Claim username if free', 2, 2, { sub: 'linearizable, atomic', state: 'active' }),
          node('gallery', 'note', 'Photo + gallery', 6, 4, { sub: 'causal', state: 'active' }),
          node('counter', 'note', 'Visitor count', 10, 6, { sub: 'eventual', state: 'active' }),
        ],
        [],
        [],
        [],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'The ladder, top to bottom',
      body: [
        '**Linearizable:** acts like one copy; a read sees the latest completed write or a newer one. The leader-based version pays a majority check per read and funnels everything through one machine. **Sequential:** everyone sees the same order, but some see it later. **Causal:** cause always comes before effect; unrelated writes may differ. **Eventual:** if writes stop, the copies converge; no promise about read order.',
        'A consistency model defines which views of the data a reader is allowed to see. Weaker models allow more views and, in return, can allow better performance and availability. Linearizability is a total order that also preserves causality, which is why it is the easiest to reason about.',
      ],
      facts: ['f2', 'f3', 'f6', 'f8', 'f9', 'f11', 'f14', 'f18', 'f19', 'f20', 'f21'],
      scene: scene(
        'The leader and two followers again, with each rung of the ladder shown as a note from strongest to weakest.',
        [
          leader({ state: 'active' }),
          f1({ sub: undefined }),
          f2({ sub: undefined }),
          node('r1', 'note', 'Linearizable', 1, 2, { sub: 'one copy, latest value' }),
          node('r2', 'note', 'Sequential', 11, 2, { sub: 'same order, maybe late' }),
          node('r3', 'note', 'Causal', 1, 8, { sub: 'cause before effect' }),
          node('r4', 'note', 'Eventual', 11, 8, { sub: 'converge if writes stop' }),
        ],
        [...repl(false)],
        [...replPackets(false)],
        ['replication'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Replicas lag behind the leader, so two readers asking two copies at the same moment can get different answers.',
      'A consistency model spells out exactly which views a reader may see, so you can reason about stale or out-of-order data instead of being surprised by it.',
    ],
    when: [
      'Linearizable when every node must agree on one current value, such as a lock or atomically claiming a unique username.',
      'Causal when cause must come before effect, as with a photo and the gallery that points to it.',
      'Eventual when slightly stale data does no harm, such as a visitor counter.',
    ],
    whenNot: [
      'Don’t pay for linearizability where the data doesn’t need it: in the leader-based design, each read waits for a majority check and one machine caps throughput.',
      'Avoid eventual consistency for data where readers act on what they see in order; subtle, hard-to-reproduce bugs follow.',
    ],
    how: [
      'Linearizable: send reads and writes to the leader, which confirms its leadership with a majority before answering.',
      'Sequential (for read-only clients, as shown here): pin each reader to one follower; all followers apply the leader’s updates in the same order.',
      'Causal: a replica holds a write until the writes it depends on have been processed.',
      'Eventual: let any follower answer; copies converge if writes stop.',
    ],
    tradeoffs: [
      'Stronger models are easier to program against; weaker ones buy throughput, latency and availability.',
      'Pinning clients to followers adds read capacity but loses access when that follower fails.',
      'Causal consistency is the strongest model that still allows a system to stay available during network failures.',
    ],
    facts: ['f1', 'f6', 'f8', 'f9', 'f10', 'f11', 'f13', 'f14', 'f15', 'f16', 'f17', 'f18', 'f21', 'f22', 'f23', 'f25'],
  },
  quiz: [
    {
      q: 'Alice reads the final score, tells Bob, and Bob then reads the old score from a lagging replica. Which guarantee was violated?',
      options: ['Eventual consistency', 'Linearizability', 'Partition tolerance', 'Durability'],
      answer: 1,
      explain: 'Bob’s read started after Alice’s finished, so a linearizable system must show him a value at least as new. Eventual consistency allows the stale read; it only promises that the copies converge if writes stop.',
      facts: ['f3', 'f4', 'f14'],
    },
    {
      q: 'Two read-only clients are each pinned to one follower, and every follower applies the leader’s updates in the same order. What do they get?',
      options: [
        'Everyone sees the latest write immediately',
        'Everyone sees updates in the same order, but maybe at different times',
        'No ordering promise at all',
        'Only that the leader is still the leader',
      ],
      answer: 1,
      explain: 'That is sequential consistency: the same order for all observers, with no real-time promise about when an update becomes visible.',
      facts: ['f10', 'f11'],
    },
    {
      q: 'You need a gallery entry to never appear before its photo, and you also want the store to stay available when the network splits. What is the strongest model you can have?',
      options: ['Linearizable', 'Causal', 'Eventual', 'Sequential with pinning'],
      answer: 1,
      explain: 'Causal consistency keeps happened-before order, and it is provably the strongest model that still allows building a system that is available and partition tolerant.',
      facts: ['f16', 'f17', 'f25'],
    },
  ],
  sources: [
    { id: 'f1', claim: "In an eventually consistent database, two different replicas asked the same question at the same time may give two different answers.", cite: "DDIA p.336" },
    { id: 'f2', claim: "Linearizability (also called atomic, strong, immediate or external consistency) makes a system appear as if there were only one copy of the data and every operation on it were atomic.", cite: "DDIA p.336" },
    { id: 'f3', claim: "In a linearizable system, once a client's write completes, every read that starts afterwards must return that value or a value from a later write; linearizability is a recency guarantee, so reads never come from a stale cache or replica.", cite: "DDIA pp.336, 340" },
    { id: 'f4', claim: "In DDIA's example, Alice sees the final score and tells Bob; Bob then reloads, his request hits a lagging replica that says the game is still on, and because he started his read after Alice's finished, that stale answer violates linearizability.", cite: "DDIA p.337" },
    { id: 'f5', claim: "If reads can be served by any follower, two clients can see different views of the state because followers lag the leader; if all reads go through the leader, read throughput is limited to a single process.", cite: "UDS p.102" },
    { id: 'f6', claim: "Consistency models formally define which views of the system's state observers can have, and there is a trade-off between how consistent those views are and the system's performance and availability.", cite: "UDS pp.102–103" },
    { id: 'f7', claim: "If clients send all reads and writes to the leader, each request appears to take effect atomically at one point in time, as if there were a single copy of the data; UDS calls this strong consistency (linearizability).", cite: "UDS pp.103–104" },
    { id: 'f8', claim: "A leader cannot serve a strongly consistent read from its local state alone, because it may no longer be the leader; it first contacts a majority of replicas to confirm, which considerably increases read time.", cite: "UDS p.104" },
    { id: 'f9', claim: "Serializing every read through the leader creates a single chokepoint that limits the system's throughput.", cite: "UDS p.104" },
    { id: 'f10', claim: "Followers may lag the leader but receive updates in the same order, so two clients each pinned to a different follower see the state evolve at different times.", cite: "UDS p.104" },
    { id: 'f11', claim: "Sequential consistency guarantees that all observers see operations in the same order but gives no real-time guarantee about when an operation becomes visible; that missing real-time guarantee is what separates it from linearizability.", cite: "UDS pp.104–105" },
    { id: 'f12', claim: "A producer and consumer synchronized through a queue are an example of sequential consistency: both see the items in the same order, but the consumer lags behind the producer.", cite: "UDS p.105" },
    { id: 'f13', claim: "Pinning a client to one follower means the client loses access if that follower goes down; letting it query any follower raises availability, but reading from a fresher follower and then a lagging one shows it an earlier state.", cite: "UDS p.105" },
    { id: 'f14', claim: "Under eventual consistency the only guarantee is that all followers converge to the final state if writes stop.", cite: "UDS pp.105–106" },
    { id: 'f15', claim: "Applications on an eventually consistent store are hard to build because subtle, hard-to-reproduce bugs creep in, yet it is fine for something like counting website visitors, where a slightly stale number does not matter.", cite: "UDS p.106" },
    { id: 'f16', claim: "Eventual consistency does not guarantee that replicas observe operations in happened-before order: after uploading a picture and adding it to a gallery, the gallery can reference the picture before it is available and show a missing-image placeholder.", cite: "UDS p.125" },
    { id: 'f17', claim: "Causal consistency preserves happened-before order without strong consistency; it is weaker than strong but stronger than eventual consistency, is \"consistent enough\" for many applications, and is provably the strongest model that still allows systems that are available and partition tolerant.", cite: "UDS p.125" },
    { id: 'f18', claim: "Causal consistency is a partial order: processes must agree on the order of causally related operations (A is read by B, which then writes C, so A happened before C), but concurrent operations may be seen in different orders by different processes.", cite: "UDS pp.125–126" },
    { id: 'f19', claim: "A linearizable system has a total order, so for any two operations you can say which came first; causality defines only a partial order, in which concurrent operations are incomparable.", cite: "DDIA p.354" },
    { id: 'f20', claim: "Linearizability implies causality: any linearizable system preserves causality correctly, which makes such systems simple to understand.", cite: "DDIA p.354" },
    { id: 'f21', claim: "Making a system linearizable can harm its performance and availability, especially when network delays are significant, as in geographically distributed systems.", cite: "DDIA pp.354–355" },
    { id: 'f22', claim: "Causal consistency is the strongest consistency model that does not slow down because of network delays and stays available during network failures, and many systems that seem to need linearizability really only need causal consistency.", cite: "DDIA p.355" },
    { id: 'f23', claim: "Linearizability is needed for a leader-election lock, because all nodes must agree who holds it, and for enforcing a uniqueness constraint such as a username as the data is written, so that if two people try to claim the same name at once, one of them gets an error.", cite: "DDIA pp.342–343" },
    { id: 'f24', claim: "In DDIA's Figure 9-1 the referee records the final score Germany 1, Argentina 0, while Bob's lagging replica still shows the match as being played.", cite: "DDIA p.336" },
    { id: 'f25', claim: "To maintain causality, if one operation happened before another, every replica must process them in that order: a replica must have processed all causally preceding operations first, and if one is missing, the later operation waits until it has been processed.", cite: "DDIA p.355" },
  ],
}

export default lesson
