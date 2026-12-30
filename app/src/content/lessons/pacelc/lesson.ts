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

// A shop with a master copy in Europe and a replica in Asia. Regions, item names and millisecond figures are illustrative.
const eu = (extra: Partial<DNode> = {}) => node('eu', 'region', 'Europe', 3, 4, extra)
const asia = (extra: Partial<DNode> = {}) => node('asia', 'region', 'Asia', 9, 4, extra)
const master = (extra: Partial<DNode> = {}) => node('master', 'database', 'Master', 3, 3, { parent: 'eu', ...extra })
const replica = (extra: Partial<DNode> = {}) => node('replica', 'replica', 'Replica', 9, 3, { parent: 'asia', ...extra })
const euUser = (extra: Partial<DNode> = {}) => node('euu', 'client', 'Shopper (EU)', 3, 6, { parent: 'eu', ...extra })
const asiaUser = (extra: Partial<DNode> = {}) => node('asu', 'mobile', 'Shopper (Asia)', 9, 6, { parent: 'asia', ...extra })
const world = (o: { master?: Partial<DNode>; replica?: Partial<DNode>; euu?: Partial<DNode>; asu?: Partial<DNode> } = {}) =>
  [eu(), asia(), master(o.master), replica(o.replica), euUser(o.euu), asiaUser(o.asu)]
const wan = (extra: Partial<DEdge> = {}) => edge('wan', 'master', 'replica', { style: 'replication', active: true, label: 'WAN link', ...extra })
const euWrite = (extra: Partial<DEdge> = {}) => edge('euu-m', 'euu', 'master', { active: true, ...extra })
const asiaLocal = (extra: Partial<DEdge> = {}) => edge('asu-r', 'asu', 'replica', { active: true, ...extra })
const asiaToMaster = (extra: Partial<DEdge> = {}) => edge('asu-m', 'asu', 'master', { active: true, ...extra })

const lesson: Lesson = {
  num: 53,
  slug: 'pacelc',
  title: 'PACELC: latency vs consistency when there is no partition',
  summary: 'CAP only covers the moment the network splits. PACELC adds the trade-off that shapes normal operation: once you replicate for safety, you choose between speed and consistency.',
  level: 'Advanced',
  minutes: 11,
  prereqs: ['cap-theorem', 'consistency-spectrum'],
  learn: [
    'Why CAP is silent when the network works',
    'Why replication forces a speed vs. consistency trade-off',
    'Sync, async and quorum replication compared',
    'Read PA/EL, PC/EC, PA/EC and PC/EL',
    'Use settings to pick a point on the spectrum',
  ],
  steps: [
    step({
      id: 'global-shop',
      short: 'Shop on two continents',
      kind: 'problem',
      title: 'A shop with shoppers in Europe and Asia',
      body: [
        'Your store keeps a master copy of the product data in Europe and a replica in Asia. The copies are there so the data stays reachable when some machine fails.',
        'Every page view reads this data, and shoppers notice slow pages. Studies cited by Abadi found that an extra 100 ms can sharply reduce the chance that a customer keeps interacting or comes back.',
      ],
      callouts: [
        callout('key-idea', 'Why replicate at all?', 'High availability means copying data during normal operation. Sooner or later some component fails, and the data it held becomes unavailable unless a copy already exists.', ['f9']),
      ],
      metrics: [metric('lat', 'Cited example: extra latency', '+100 ms', ['f8'], true)],
      facts: ['f8', 'f9'],
      scene: scene(
        'A master database in Europe replicates over a WAN link to a replica in Asia. Each region has its own shoppers. The regions are illustrative.',
        world({ master: { state: 'active' }, replica: { state: 'active' } }),
        [wan(), euWrite({ label: 'browse' }), asiaLocal({ label: 'browse' })],
        [packet('euu-m'), packet('asu-r', { delayMs: 300 }), packet('wan', { style: 'replication', delayMs: 900 })],
      ),
    }),
    step({
      id: 'cap-is-quiet',
      short: 'CAP says: all clear',
      kind: 'naive',
      title: 'First try: “no partition, so no trade-off”',
      body: [
        'You know CAP: it only forces a choice while the network is partitioned. How often that happens depends on the deployment, but partitions are generally somewhat rare. So most of the time you should get everything at once.',
        'So you make the store fully consistent all the time. Every shopper always sees the latest price, wherever they are.',
      ],
      callouts: [
        callout('good-to-know', 'Half right', 'Without a partition, CAP does allow full consistency and high availability together. It just doesn’t mention what that costs in speed.', ['f6', 'f7']),
      ],
      whatChanged: ['Goal: fully consistent, always'],
      facts: ['f6', 'f7'],
      scene: scene(
        'The healthy two-region store with no partition, labelled with the goal of being fully consistent at all times.',
        world({ master: { tag: 'always consistent' }, replica: { tag: 'always consistent' } }),
        [wan(), euWrite(), asiaLocal()],
        [packet('euu-m'), packet('wan', { style: 'replication', delayMs: 900 })],
      ),
    }),
    step({
      id: 'sync-is-slow',
      short: 'Every write waits',
      kind: 'break',
      title: 'Synchronous replication makes every write cross the ocean',
      body: [
        'To keep the copies identical, the master replicates synchronously: it only says “done” once both copies have the write. Now every write waits for a trip across the WAN and is only as fast as the slowest copy.',
        'No partition happened. The network is perfectly healthy, and you are still paying. CAP places no limits on normal operation, so it never mentions this cost.',
      ],
      metrics: [
        metric('local', 'Local write (illustrative)', '≈ 5 ms'),
        metric('sync', 'Sync write over WAN (illustrative)', '≈ 200 ms', [], true),
      ],
      facts: ['f6', 'f11', 'f15'],
      scene: scene(
        'A European shopper’s write waits at the master until the replica in Asia acknowledges it across the WAN. The timings are illustrative.',
        world({ master: { state: 'slow', badge: 'waiting for Asia' }, replica: { state: 'active' }, euu: { tag: 'waiting…' } }),
        [euWrite({ label: 'update price' }), wan({ bidirectional: true, label: 'wait for ack' }), asiaLocal({ active: false })],
        [packet('euu-m'), packet('wan', { style: 'replication', delayMs: 900, durationMs: 1800 }), packet('wan', { style: 'response', reverse: true, delayMs: 2700, durationMs: 1800 })],
      ),
    }),
    step({
      id: 'reads-travel',
      short: 'Reads go to the master',
      kind: 'break',
      title: 'Consistent reads skip the replica next door',
      body: [
        'Say you replicate asynchronously instead, and keep reads consistent by sending every read to the master, the one authoritative copy in this design. The Asian shopper’s read now flies to Europe, even though a replica sits nearby.',
        'And in this design, if the master is overloaded or down, no other copy is allowed to answer. Reads just wait.',
      ],
      metrics: [metric('read', 'Asia read via Europe (illustrative)', '≈ 200 ms', [], true)],
      facts: ['f12'],
      scene: scene(
        'The Asian shopper’s read bypasses the nearby replica and travels to the master in Europe.',
        world({ master: { state: 'slow', badge: 'all reads here' }, replica: { state: 'dimmed', sub: 'unused for reads' }, asu: { tag: 'slow page' } }),
        [wan(), asiaToMaster({ label: 'read price', bidirectional: true }), euWrite({ active: false })],
        [packet('asu-m', { durationMs: 1800 }), packet('asu-m', { style: 'response', reverse: true, delayMs: 1800, durationMs: 1800 }), packet('wan', { style: 'replication', delayMs: 600 })],
      ),
    }),
    step({
      id: 'pacelc',
      short: 'PACELC',
      kind: 'technique',
      title: 'PACELC: a second question for normal days',
      body: [
        'Daniel Abadi’s **PACELC** (“pass-elk”) adds the missing half. **If** there is a **P**artition, trade **A**vailability against **C**onsistency, as CAP says. **E**lse, when everything is normal, trade **L**atency against **C**onsistency.',
        'The ELC half applies to any system that replicates data, and it shapes normal operation, not just rare failures. UDS puts it simply: the stronger the consistency guarantee, the higher the latency of individual operations. Depending on the design, the cost can land on reads, on writes or on both.',
      ],
      callouts: [
        callout('key-idea', 'Always on', 'Abadi argues that CAP only matters during the arguably rare partition, while the consistency/latency trade-off is present at all times while a replicated system runs.', ['f19']),
      ],
      whatChanged: ['+ Question 2: on a normal day, latency or consistency?'],
      facts: ['f2', 'f3', 'f10', 'f19', 'f20'],
      scene: scene(
        'Two notes over the two-region store: during a partition, choose A or C; else, choose L or C.',
        [
          ...world({ master: { state: 'active' }, replica: { state: 'active' } }),
          node('pac', 'note', 'If Partition', 6, 1, { sub: 'Availability or Consistency?' }),
          node('elc', 'note', 'Else', 6, 7, { sub: 'Latency or Consistency?', state: 'new' }),
        ],
        [wan(), euWrite(), asiaLocal()],
        [packet('euu-m'), packet('asu-r', { delayMs: 300 }), packet('wan', { style: 'replication', delayMs: 900 })],
      ),
    }),
    step({
      id: 'choose-el',
      short: 'EL: read nearby',
      kind: 'technique',
      title: 'Choose latency: let the nearby replica answer',
      body: [
        'Replicate asynchronously and let any copy serve reads. The Asian shopper reads from the replica next door, and reads get much faster.',
        'The price: while an update is still crossing the WAN, the two copies hold different versions, so a read can return an older price. You chose **L** over **C**.',
      ],
      whatChanged: ['Async replication', 'Reads served by the nearest copy'],
      metrics: [metric('read', 'Asia read, local (illustrative)', '≈ 5 ms', [], true)],
      facts: ['f13'],
      scene: scene(
        'The price update is still on its way to Asia, so the replica serves the Asian shopper the old price quickly. The prices are illustrative.',
        world({ master: { state: 'active', badge: '$25 new' }, replica: { state: 'active', badge: '$20 old' }, asu: { tag: 'fast, maybe old' } }),
        [wan({ label: 'async, catching up' }), euWrite({ label: 'price $25' }), asiaLocal({ bidirectional: true })],
        [packet('euu-m'), packet('wan', { style: 'replication', delayMs: 900, durationMs: 1800 }), packet('asu-r', { delayMs: 300 }), packet('asu-r', { style: 'response', reverse: true, delayMs: 800 })],
      ),
    }),
    step({
      id: 'quorum-dial',
      short: 'The quorum dial',
      kind: 'technique',
      title: 'Turn a dial instead of flipping a switch',
      body: [
        'Some stores expose consistency settings. In quorum-style stores, with **N** copies a write waits for **W** of them and a read asks **R** of them. If R + W > N, the read set and the set the completed write reached always *overlap*, so every read reaches at least one copy that has the write. That costs latency, and returning the newest version still needs extra protocol rules. If R + W ≤ N, the sets can miss each other: reads may be faster, but they can be stale.',
        'Cassandra and Cosmos DB, for example, have settings that trade performance for consistency. In one Cassandra study, quorum reads took four or more times as long as weak reads from any replica.',
      ],
      callouts: [
        callout('good-to-know', 'A spectrum, not a binary', 'In practice, latency versus consistency is a range of settings rather than a yes-or-no choice.', ['f3']),
        callout('warning', 'Overlap is not the whole story', 'Abadi notes that a quorum alone does not give full linearizability, even with R + W > N. Extra protocol rules are needed.', ['f14']),
      ],
      metrics: [
        metric('weak', 'Cassandra study: weak read', '1× (baseline)', ['f16']),
        metric('quorum', 'Cassandra study: quorum read', '≥ 4× weak-read latency', ['f16'], true),
      ],
      facts: ['f4', 'f14', 'f16', 'f17'],
      scene: scene(
        'With three replicas, the last write reached two, and a read asks two, so the sets must overlap on at least one copy. The replica count is illustrative.',
        [
          node('cl', 'client', 'Client', 1, 4, { state: 'active', tag: 'R = 2' }),
          node('r1', 'replica', 'Replica 1', 7, 1, { state: 'active', badge: 'v2' }),
          node('r2', 'replica', 'Replica 2', 7, 4, { state: 'active', badge: 'v2' }),
          node('r3', 'replica', 'Replica 3', 7, 7, { badge: 'v1' }),
          node('dial', 'note', 'N = 3, W = 2', 11, 4, { sub: 'read/write sets overlap' }),
        ],
        [
          edge('c-r1', 'cl', 'r1', { active: true, bidirectional: true }),
          edge('c-r2', 'cl', 'r2', { active: true, bidirectional: true }),
          edge('c-r3', 'cl', 'r3'),
        ],
        [packet('c-r1'), packet('c-r2'), packet('c-r1', { style: 'response', reverse: true, delayMs: 900 }), packet('c-r2', { style: 'response', reverse: true, delayMs: 1100 })],
      ),
    }),
    step({
      id: 'four-boxes',
      short: 'The four labels',
      kind: 'technique',
      title: 'Read a system’s PACELC label',
      body: [
        'Each system answers both questions. In Abadi’s 2012 classification, **PA/EL**: default Dynamo, Cassandra and Riak gave up consistency both during a partition and on normal days. **PC/EC**: VoltDB/H-Store, Megastore and BigTable/HBase refused to give it up, and paid in availability and latency.',
        'The mixed ones: Abadi filed MongoDB under **PA/EC**, consistent normally but not during a partition. Strictly, its minority side is unavailable in the CAP sense, but a partition caused it more consistency problems than availability problems. PNUTS was **PC/EL**: fast but loose normally, and it refuses updates rather than loosen further during a partition.',
      ],
      callouts: [
        callout('good-to-know', 'Reusing the reconciliation code', 'Dynamo, Cassandra and Riak already had code to reconcile diverged replicas after a partition. Once that existed, it was convenient to reuse it to give up consistency for lower latency too, which makes the design simpler.', ['f22', 'f27']),
        callout('warning', 'Conditional promises', 'PA/EC and PC/EL give only conditional consistency guarantees, so application code must still handle the cases where the guarantee does not hold.', ['f24']),
      ],
      facts: ['f18', 'f21', 'f22', 'f23', 'f24', 'f27', 'f28'],
      scene: scene(
        'Four notes in a grid, one per PACELC label, each listing the systems Abadi’s 2012 paper puts there.',
        [
          node('pael', 'note', 'PA / EL', 2, 2, { sub: 'Dynamo, Cassandra, Riak', state: 'active' }),
          node('pcec', 'note', 'PC / EC', 10, 2, { sub: 'VoltDB, Megastore, HBase', state: 'active' }),
          node('paec', 'note', 'PA / EC', 2, 6, { sub: 'MongoDB' }),
          node('pcel', 'note', 'PC / EL', 10, 6, { sub: 'PNUTS' }),
        ],
        [],
        [],
        [],
      ),
    }),
    step({
      id: 'pnuts',
      short: 'PNUTS: speed, not CAP',
      kind: 'case',
      title: 'Case: PNUTS loosens consistency for speed, not for CAP',
      body: [
        'Yahoo’s PNUTS gives every item a master, copies changes to other regions asynchronously, and lets any replica answer reads. Normal days: fast, loosely consistent reads.',
        'Now a partition traps an item’s master inside a minority partition. By default, PNUTS makes that item unavailable for updates, while the other replicas keep serving reads. That is CP during a partition, so Abadi argues its loose consistency on normal days is about latency, not CAP. The “PC” means it doesn’t drop *below* its usual consistency level; it doesn’t become fully consistent.',
      ],
      facts: ['f18', 'f23'],
      scene: scene(
        'Europe, holding the item’s master, is now a minority partition cut off from the rest. The Asian replica still serves reads, but updates to that item are refused.',
        [
          eu({ label: 'Europe (minority side)' }), asia(),
          master({ state: 'dimmed', sub: 'master, cut off' }), replica({ state: 'active', badge: 'reads ok, updates refused' }),
          euUser({ state: 'dimmed' }), asiaUser({ tag: 'can read, can’t update' }),
        ],
        [wan({ style: 'error', broken: true, active: false, label: 'partition' }), asiaLocal({ bidirectional: true, label: 'read ✓  update ✕' }), euWrite({ active: false })],
        [packet('asu-r'), packet('asu-r', { style: 'response', reverse: true, delayMs: 900 }), packet('wan', { style: 'error', dropAt: 0.5, delayMs: 300 })],
        ['request', 'response', 'error'],
      ),
    }),
    step({
      id: 'coordination-tax',
      short: 'The coordination tax',
      kind: 'tradeoff',
      title: 'Coordination costs time',
      body: [
        'Another way to read PACELC: it’s a trade-off between how much the replicas must coordinate and performance. In the protocol shown here, a strongly consistent read where the leader checks with a majority pays that coordination tax on every read. One way around it is to move coordination off the critical path.',
        'Many distributed databases that skip linearizability do so mainly for speed, not fault tolerance: it is slow all the time, not just during a network fault. Short distances inside one data center keep the tax small. For replication across a WAN, Abadi says there’s no way around it.',
      ],
      callouts: [
        callout('anti-pattern', 'Blaming CAP', 'Abadi argues that a system weakening consistency when no partition exists isn’t doing so because of CAP. PNUTS is his example of relaxing consistency for latency.', ['f7', 'f18']),
      ],
      facts: ['f5', 'f15', 'f26'],
      scene: scene(
        'In this protocol, a read from Asia waits while the leader confirms with the other replicas across the WAN before answering.',
        world({ master: { state: 'slow', badge: 'checking majority' }, replica: { state: 'active' }, asu: { tag: 'waiting' } }),
        [asiaToMaster({ label: 'strong read' }), wan({ style: 'handshake', bidirectional: true, label: 'confirm' }), euWrite({ active: false })],
        [packet('asu-m', { durationMs: 1800 }), packet('wan', { style: 'handshake', delayMs: 1800 }), packet('wan', { style: 'handshake', reverse: true, delayMs: 2700 })],
        ['request', 'handshake', 'replication'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Ask both questions',
      body: [
        '**If Partitioned:** availability or consistency? **Else:** latency or consistency? CAP only answers the first, and partitions are generally somewhat rare. The second question shapes the normal operation of any replicated system.',
        'Name your system’s point, like PA/EL or PC/EC, and use the settings your store offers to choose per feature: synchronous replication (consistent, slow writes), asynchronous with reads from any copy (fast, maybe stale), or, in quorum-style stores, R and W. Abadi described the idea in a 2010 blog post and a 2012 paper, and it was formally proved in 2018.',
      ],
      facts: ['f1', 'f3', 'f7', 'f11', 'f12', 'f13', 'f14', 'f17', 'f19', 'f20', 'f25'],
      scene: scene(
        'The two-region store working normally, with both PACELC questions as notes.',
        [
          ...world({ master: { state: 'active' }, replica: { state: 'active' } }),
          node('pac', 'note', 'If P: A or C?', 6, 1),
          node('elc', 'note', 'Else: L or C?', 6, 7, { state: 'active' }),
        ],
        [wan(), euWrite(), asiaLocal()],
        [packet('euu-m'), packet('asu-r', { delayMs: 300 }), packet('wan', { style: 'replication', delayMs: 900 })],
      ),
    }),
  ],
  wwh: {
    why: [
      'CAP only describes what happens during a network partition; it places no limits on normal operation, so it says nothing about the cost of consistency then.',
      'Any replicated system trades latency against consistency during normal operation, and Abadi argues that trade-off has arguably shaped real databases more than CAP has.',
    ],
    when: [
      'Use PACELC to compare databases or settings for a replicated or multi-region system.',
      'Choose EL (fast, possibly stale) for latency-sensitive pages; choose EC for data that must never be stale.',
    ],
    whenNot: [
      'The ELC half does not apply to a system that does not replicate data.',
      'Inside one data center over short distances, synchronous options can be cheap enough that the trade-off barely shows.',
    ],
    how: [
      'Synchronous replication keeps copies consistent but makes writes wait for the slowest copy.',
      'Asynchronous replication with reads from any copy is fast but can return stale data.',
      'In quorum-style stores, R + W > N makes read and write sets overlap at a latency cost; R + W ≤ N allows disjoint sets, possibly faster but stale.',
    ],
    tradeoffs: [
      'PA/EL: prioritizes availability and low latency over consistency.',
      'PC/EC: refuses to give up consistency, and pays in latency and availability.',
      'PA/EC and PC/EL: conditional guarantees that application code must handle.',
    ],
    facts: ['f2', 'f6', 'f11', 'f13', 'f14', 'f15', 'f19', 'f20', 'f21', 'f24'],
  },
  quiz: [
    {
      q: 'The network is healthy, with no partition. Which trade-off does PACELC say a replicated store still faces?',
      options: ['Availability vs. consistency', 'Latency vs. consistency', 'Durability vs. throughput', 'None; CAP covers it all'],
      answer: 1,
      explain: 'The “E” half of PACELC: else, when running normally, a replicated system trades latency against consistency.',
      facts: ['f3', 'f20'],
    },
    {
      q: 'In Abadi’s 2012 paper, Cassandra’s default configuration gave up consistency during a partition and also on normal days for lower latency. Which label did he give it?',
      options: ['PC/EC', 'PA/EC', 'PA/EL', 'PC/EL'],
      answer: 2,
      explain: 'Abadi classifies the default Dynamo, Cassandra and Riak as PA/EL: availability over consistency during a partition, latency over consistency otherwise.',
      facts: ['f21'],
    },
    {
      q: 'In a quorum store with N = 3, which setting guarantees that every read set overlaps every completed write set?',
      options: ['R = 1, W = 1', 'R = 1, W = 2', 'R = 2, W = 2', 'Any setting; quorum sets always overlap'],
      answer: 2,
      explain: 'With R + W > N (2 + 2 > 3), every read reaches at least one copy that a completed write reached. R + W ≤ N allows the sets to miss each other, so reads can be stale. Overlap alone still isn’t full linearizability.',
      facts: ['f14'],
    },
  ],
  sources: [
    { id: 'f1', claim: "UDS's chapter on replication covers the implications of the CAP and PACELC theorems: the trade-off between consistency and availability or performance.", cite: "UDS p.74" },
    { id: 'f2', claim: "Network partitions are usually rare inside a data center, but even without a partition there is a trade-off between consistency and latency: the stronger the consistency guarantee, the higher the latency of individual operations.", cite: "UDS p.107" },
    { id: 'f3', claim: "PACELC extends CAP: if there is a partition (P), choose between availability (A) and consistency (C); else (E), when running normally, choose between latency (L) and consistency (C); in practice the latency/consistency choice is a spectrum, not a binary.", cite: "UDS p.107" },
    { id: 'f4', claim: "Some data stores have knobs that let you choose better performance or stronger consistency, for example Azure Cosmos DB and Cassandra.", cite: "UDS p.107" },
    { id: 'f5', claim: "PACELC can also be read as a trade-off between the amount of coordination and performance; one way around it is to move coordination off the critical path, because a strongly consistent read where the leader contacts a majority pays that coordination tax on every read.", cite: "UDS pp.107–108" },
    { id: 'f6', claim: "Abadi argues that many designers wrongly conclude CAP restricts a distributed database during normal operation; CAP only sets limits in the face of certain failures.", cite: "Paper: Abadi 2012, \"Consistency Tradeoffs in Modern Distributed Database System Design\", IEEE Computer p.37" },
    { id: 'f7', claim: "How likely a network partition is depends heavily on the deployment (a WAN or a local cluster, hardware quality, change processes, redundancy); in general partitions are somewhat rare, often rarer than other serious failures, and when there is no partition CAP allows full ACID guarantees together with high availability.", cite: "Paper: Abadi 2012, \"Consistency Tradeoffs in Modern Distributed Database System Design\", IEEE Computer p.38" },
    { id: 'f8', claim: "Abadi cites studies showing latency is critical in online interactions: an increase as small as 100 ms can sharply reduce the chance that a customer keeps interacting or returns.", cite: "Paper: Abadi 2012, \"Consistency Tradeoffs in Modern Distributed Database System Design\", IEEE Computer p.38" },
    { id: 'f9', claim: "High availability requires replicating data during normal operation: any component will eventually fail, and the data it controlled becomes unavailable unless another copy already exists; so the mere possibility of failure, not a failure itself, creates the consistency/latency trade-off.", cite: "Paper: Abadi 2012, \"Consistency Tradeoffs in Modern Distributed Database System Design\", IEEE Computer pp.38–39" },
    { id: 'f10', claim: "As soon as a distributed database replicates data, a consistency/latency trade-off appears, whether updates go to all replicas at once, to an agreed master node first, or to an arbitrary node first.", cite: "Paper: Abadi 2012, \"Consistency Tradeoffs in Modern Distributed Database System Design\", IEEE Computer p.39" },
    { id: 'f11', claim: "With synchronous replication the master waits until the update reaches the replicas: they stay consistent, but messaging between independent machines, especially over a WAN, adds latency, and the write is only as fast as the slowest one.", cite: "Paper: Abadi 2012, \"Consistency Tradeoffs in Modern Distributed Database System Design\", IEEE Computer p.39" },
    { id: 'f12', claim: "With asynchronous replication and all reads routed to the master, consistency is not reduced, but a read may travel to a far-away master even when a replica is close, and if the master is overloaded or down the read must wait.", cite: "Paper: Abadi 2012, \"Consistency Tradeoffs in Modern Distributed Database System Design\", IEEE Computer p.39" },
    { id: 'f13', claim: "With asynchronous replication and reads served by any node, read latency is much better, but reads can be inconsistent because different replicas hold different versions while updates propagate.", cite: "Paper: Abadi 2012, \"Consistency Tradeoffs in Modern Distributed Database System Design\", IEEE Computer p.40" },
    { id: 'f14', claim: "In a quorum protocol with N replicas, W synchronous writes and R synchronous reads, R + W > N makes every read reach at least one synchronously updated node, which Abadi says can preserve consistency at a latency cost, while R + W ≤ N lets reads hit only nodes that were not updated; technically, a quorum alone is not enough for full Gilbert–Lynch consistency, even with R + W > N.", cite: "Paper: Abadi 2012, \"Consistency Tradeoffs in Modern Distributed Database System Design\", IEEE Computer pp.40, 42" },
    { id: 'f15', claim: "Over short distances inside a local datacenter network latency is small, so synchronous options are reasonable; for replication over a WAN there is no way around the consistency/latency trade-off.", cite: "Paper: Abadi 2012, \"Consistency Tradeoffs in Modern Distributed Database System Design\", IEEE Computer p.40" },
    { id: 'f16', claim: "A study of Cassandra found that quorum reads, which check replicas for inconsistency, can be a factor of four or more slower than weak reads served by any replica.", cite: "Paper: Abadi 2012, \"Consistency Tradeoffs in Modern Distributed Database System Design\", IEEE Computer pp.40–41" },
    { id: 'f17', claim: "Dynamo, Cassandra, PNUTS and Riak let users change their defaults to trade more consistency for worse latency, for example by making R + W greater than N.", cite: "Paper: Abadi 2012, \"Consistency Tradeoffs in Modern Distributed Database System Design\", IEEE Computer p.41" },
    { id: 'f18', claim: "PNUTS gives each item a master, replicates asynchronously over a WAN and serves reads from any replica, yet when a partition leaves an item's master unavailable inside a minority partition, by default it makes that item unavailable for updates; so its reduced consistency in normal operation comes from the consistency/latency trade-off, not CAP.", cite: "Paper: Abadi 2012, \"Consistency Tradeoffs in Modern Distributed Database System Design\", IEEE Computer p.41" },
    { id: 'f19', claim: "The consistency/latency trade-off is present at all times while a replicated system runs, whereas CAP only matters in the arguably rare case of a network partition.", cite: "Paper: Abadi 2012, \"Consistency Tradeoffs in Modern Distributed Database System Design\", IEEE Computer p.41" },
    { id: 'f20', claim: "Abadi's PACELC (pronounced \"pass-elk\") asks: if there is a partition, how does the system trade availability against consistency; else, how does it trade latency against consistency; the ELC part only applies to systems that replicate data.", cite: "Paper: Abadi 2012, \"Consistency Tradeoffs in Modern Distributed Database System Design\", IEEE Computer p.41" },
    { id: 'f21', claim: "Abadi classifies the default Dynamo, Cassandra and Riak as PA/EL, VoltDB/H-Store, Megastore and BigTable/HBase as PC/EC, MongoDB as PA/EC, and PNUTS as PC/EL.", cite: "Paper: Abadi 2012, \"Consistency Tradeoffs in Modern Distributed Database System Design\", IEEE Computer p.42" },
    { id: 'f22', claim: "Giving up both Cs makes a design simpler: once a system is built to handle inconsistencies, it makes sense to give up consistency for both availability and lower latency.", cite: "Paper: Abadi 2012, \"Consistency Tradeoffs in Modern Distributed Database System Design\", IEEE Computer p.42" },
    { id: 'f23', claim: "PC in PC/EL does not mean the system becomes fully consistent during a partition; it means the system does not drop below its normal consistency level and reduces availability instead.", cite: "Paper: Abadi 2012, \"Consistency Tradeoffs in Modern Distributed Database System Design\", IEEE Computer p.42" },
    { id: 'f24', claim: "PACELC has four configurations, PA/EL, PA/EC, PC/EL and PC/EC; PC/EC and PA/EL are the natural mental models, while PA/EC and PC/EL give only conditional consistency guarantees, so developers still need code for the cases where the guarantee does not hold.", cite: "Wikipedia: PACELC theorem" },
    { id: 'f25', claim: "Abadi first described PACELC in a 2010 blog post, clarified it in a 2012 paper, and it was formally proved in 2018.", cite: "Wikipedia: PACELC theorem" },
    { id: 'f26', claim: "Many distributed databases that choose not to provide linearizability do so primarily to increase performance rather than fault tolerance, because linearizability is slow all the time, not only during a network fault; separately, Attiya and Welch prove its response time is at least proportional to the uncertainty of network delays.", cite: "DDIA p.351" },
    { id: 'f27', claim: "Dynamo, Cassandra and Riak were built with reconciliation code for replica divergence during partitions; once that code existed, it was convenient to reuse the same flexibility to pick a point on the normal-operation consistency/latency trade-off.", cite: "Paper: Abadi 2012, \"Consistency Tradeoffs in Modern Distributed Database System Design\", IEEE Computer p.41" },
    { id: 'f28', claim: "Abadi notes that, technically, MongoDB is not available in the CAP sense during a partition because the minority side is unavailable, but he classifies it as PA/EC because a partition causes it more consistency problems than availability problems.", cite: "Paper: Abadi 2012, \"Consistency Tradeoffs in Modern Distributed Database System Design\", IEEE Computer p.42" },
  ],
}

export default lesson
