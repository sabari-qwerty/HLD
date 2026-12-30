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

// A ring of six servers, s0 at the top and numbered clockwise. The book's Figure 6-4 uses eight;
// six keeps the diagram readable, so the ring size and key position are illustrative.
const ringPos: [number, number][] = [
  [6, 0.5], [10.3, 2.25], [10.3, 5.75], [6, 7.5], [1.7, 5.75], [1.7, 2.25],
]
const ring = (state: (i: number) => Partial<DNode> = () => ({})) =>
  ringPos.map(([x, y], i) => node(`s${i}`, 'database', `s${i}`, x, y, state(i)))
const ringEdges = (extra: (i: number) => Partial<DEdge> = () => ({})) =>
  ringPos.map((_, i) => edge(`ring${i}`, `s${i}`, `s${(i + 1) % ringPos.length}`, { style: 'replication', ...extra(i) }))
const key0 = (extra: Partial<DNode> = {}) => node('key0', 'note', 'key0', 8.5, 1, { sub: 'hash(key0)', ...extra })
const client = (extra: Partial<DNode> = {}) => node('client', 'client', 'Client', 3.8, 4, { state: 'active', ...extra })
const coord = (extra: Partial<DNode> = {}) => node('coord', 'service', 'Coordinator', 7.3, 4, { state: 'active', sub: 'any node', ...extra })

const lesson: Lesson = {
  num: 97,
  slug: 'key-value-store',
  title: 'Key-value store',
  summary: 'Build a Dynamo-style key-value store from one hash table up: partition with a hash ring, replicate N times, tune W and R, resolve conflicts with vector clocks, survive failures, and trace a write and a read.',
  level: 'Intermediate',
  minutes: 16,
  prereqs: ['consistent-hashing', 'leaderless-replication-quorums', 'dynamo-repair', 'gossip-membership-failure-detection', 'cap-theorem'],
  learn: [
    'Why one hash table stops being enough',
    'Partition on a ring and replicate N times',
    'Choose CP or AP, then tune N, W and R',
    'Detect and resolve conflicts with vector clocks',
    'Handle failures and trace the write and read paths',
  ],
  steps: [
    step({
      id: 'put-get',
      short: 'Just put and get',
      kind: 'problem',
      title: 'A database with two commands',
      body: [
        'A key-value store keeps each unique key with a value. The store usually treats the value as opaque: a string, a list, an object. Clients only call `put(key, value)` and `get(key)`.',
        'The goals for this design: pairs under 10 KB, room for **big data**, **high availability** even during failures, automatic scaling, **tunable consistency** and low latency.',
      ],
      callouts: [
        callout('key-idea', 'No perfect design', 'Each design balances reads, writes and memory, and also consistency against availability.', ['f4']),
      ],
      metrics: [metric('size', 'Pair size', '< 10 KB', ['f3'])],
      facts: ['f1', 'f2', 'f3', 'f4'],
      scene: scene(
        'A client sends put and get calls to a key-value store.',
        [
          node('client', 'client', 'Client', 1, 4, { state: 'active' }),
          node('kv', 'database', 'Key-value store', 8, 4, { state: 'new', sub: 'put / get', badge: 'design?' }),
        ],
        [edge('c-kv', 'client', 'kv', { active: true, bidirectional: true, label: 'put(name, john)' })],
        [packet('c-kv'), packet('c-kv', { style: 'response', reverse: true, delayMs: 900 })],
      ),
    }),
    step({
      id: 'hash-table',
      short: 'One hash table',
      kind: 'naive',
      title: 'First try: a hash table on one server',
      body: [
        'Keep every pair in an in-memory **hash table** on one machine. It is easy to build and memory is fast.',
        'When memory gets tight you can compress the data and keep only frequently used keys in memory, with the rest on disk.',
      ],
      whatChanged: ['+ One server, in-memory hash table'],
      facts: ['f5'],
      scene: scene(
        'All keys live in one server’s in-memory hash table.',
        [
          node('client', 'client', 'Client', 1, 4, { state: 'active' }),
          node('kv', 'server', 'KV server', 7, 4, { state: 'active', sub: 'hash table in RAM' }),
          node('disk', 'storage', 'Disk', 11, 4, { sub: 'cold keys' }),
        ],
        [
          edge('c-kv', 'client', 'kv', { active: true, bidirectional: true }),
          edge('kv-disk', 'kv', 'disk', { style: 'async', label: 'rarely used' }),
        ],
        [packet('c-kv'), packet('c-kv', { style: 'response', reverse: true, delayMs: 900 })],
      ),
    }),
    step({
      id: 'full',
      short: 'One server is full',
      kind: 'break',
      title: 'The data outgrows the box',
      body: [
        'Even with compression and disk, a single server can reach its capacity very quickly. Big data has to be spread across many machines.',
        'That turns the store into a **distributed hash table**. Now you have to decide where each key lives, how many copies to keep, and what happens when machines disagree or fail.',
      ],
      facts: ['f5', 'f6'],
      scene: scene(
        'The single server is full, and new writes fail.',
        [
          node('client', 'client', 'Client', 1, 4, { state: 'active' }),
          node('kv', 'server', 'KV server', 7, 4, { state: 'failed', badge: 'memory and disk full' }),
        ],
        [edge('c-kv', 'client', 'kv', { active: true, style: 'error', label: 'put(…)' })],
        [packet('c-kv', { style: 'error', count: 3, dropAt: 0.85 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'ring',
      short: 'Hash ring',
      kind: 'technique',
      title: 'Partition the keys on a hash ring',
      body: [
        'Place the servers on a **hash ring**, hash each key onto the same ring, and store the key on the first server you meet going clockwise. Here `key0` lands on **s1**.',
        'This is consistent hashing from lesson 44. Its two goals are spreading keys evenly and moving few of them when servers join or leave. The spread is not guaranteed to be even; more virtual nodes per server make it more balanced, and servers with more capacity can take more virtual nodes.',
      ],
      callouts: [
        callout('good-to-know', 'Built on three systems', 'The chapter’s design is largely based on Dynamo, Cassandra and BigTable.', ['f10']),
      ],
      whatChanged: ['+ Six servers on a ring (illustrative)', 'Key → first server clockwise'],
      facts: ['f10', 'f11', 'f12', 'f43'],
      scene: scene(
        'Six servers on a ring. key0 hashes to a point between s0 and s1 and is stored on s1, the next server clockwise.',
        [...ring((i) => (i === 1 ? { state: 'active', badge: 'stores key0' } : {})), key0({ state: 'active' })],
        [...ringEdges(), edge('k-s1', 'key0', 's1', { active: true, label: 'clockwise' })],
        [packet('k-s1')],
        ['request', 'replication'],
      ),
    }),
    step({
      id: 'replicate',
      short: 'Copy to N servers',
      kind: 'technique',
      title: 'Keep N copies on the next servers clockwise',
      body: [
        'For high availability, copy every key **asynchronously** to N servers. Walk clockwise from the key and take the first N. With N = 3, `key0` lives on s1, s2 and s3.',
        'With virtual nodes, skip positions owned by a physical server you already picked. Servers in one data center often fail together, so put replicas in **distinct data centers**.',
      ],
      whatChanged: ['+ N = 3 replicas per key'],
      metrics: [metric('n', 'Replicas (N)', '3', ['f13'])],
      facts: ['f13', 'f14'],
      scene: scene(
        'Walking clockwise from key0 picks the first three servers, s1, s2 and s3, to hold its copies. The walk only chooses placement; the coordinator then writes to all three.',
        [...ring((i) => (i >= 1 && i <= 3 ? { state: 'active', tag: i === 1 ? 'copy 1' : i === 2 ? 'copy 2' : 'copy 3' } : {})), key0()],
        [
          ...ringEdges((i) => (i === 1 || i === 2 ? { active: true, label: 'walk' } : {})),
          edge('k-s1', 'key0', 's1', { active: true, label: '1st' }),
          edge('k-s2', 'key0', 's2', { style: 'replication', active: true, label: '2nd' }),
          edge('k-s3', 'key0', 's3', { style: 'replication', active: true, label: '3rd' }),
        ],
        [packet('k-s1'), packet('k-s2', { style: 'replication', delayMs: 600 }), packet('k-s3', { style: 'replication', delayMs: 1200 })],
        ['request', 'replication'],
      ),
    }),
    step({
      id: 'cp-or-ap',
      short: 'CP or AP?',
      kind: 'tradeoff',
      title: 'A replica is cut off: block, or keep serving?',
      body: [
        'Networks fail, so a real distributed store must tolerate partitions, and while one lasts you choose between consistency and availability (lesson 52). In the book’s three-replica example, n3 is cut off from n1 and n2. **CP**: block writes on n1 and n2 so nothing diverges, which makes this small system unavailable. A bank showing balances may return an error instead.',
        'That is the book’s toy case, not a rule for every CP system. A consistency-first system only has to refuse requests on replicas that cannot safely coordinate; clients that can still reach the leader, or enough replicas, keep working.',
        '**AP**: keep accepting reads, which might return stale data, and keep accepting writes on n1 and n2, then sync n3 once the network heals. This design recommends **eventual consistency**, the model Dynamo and Cassandra adopt, so it leans toward staying available. Eventual consistency only promises that replicas converge given enough time; it is not the same as CAP’s strict definition of availability.',
      ],
      callouts: [
        callout('warning', 'No CA in practice', 'Since network failure is unavoidable, a system that drops partition tolerance cannot exist in real-world applications.', ['f7']),
        callout('good-to-know', 'Consistent or available, when partitioned', 'A clearer way to say CAP: during a network partition, choose consistency or availability. Many systems called highly available do not meet CAP’s strict definition of availability.', ['f37']),
      ],
      facts: ['f7', 'f8', 'f9', 'f18', 'f35', 'f36', 'f37'],
      scene: scene(
        'n3 is cut off from n1 and n2. In the AP choice shown, n1 and n2 keep accepting writes and will sync n3 later.',
        [
          node('client', 'client', 'Client', 0, 4, { state: 'active' }),
          node('n1', 'database', 'n1', 5, 1.5, { state: 'active', badge: 'accepts writes' }),
          node('n2', 'database', 'n2', 5, 6.5, { state: 'active', badge: 'accepts writes' }),
          node('n3', 'database', 'n3', 11, 4, { state: 'failed', badge: 'cut off, stale' }),
        ],
        [
          edge('c-n1', 'client', 'n1', { active: true }),
          edge('c-n2', 'client', 'n2', { active: true }),
          edge('n1-n2', 'n1', 'n2', { style: 'replication', bidirectional: true, active: true }),
          edge('n1-n3', 'n1', 'n3', { style: 'error', broken: true, label: 'sync later' }),
          edge('n2-n3', 'n2', 'n3', { style: 'error', broken: true }),
        ],
        [packet('c-n1'), packet('n1-n2', { style: 'replication', delayMs: 900 }), packet('n1-n3', { style: 'error', delayMs: 900, dropAt: 0.5 })],
        ['request', 'replication', 'error'],
      ),
    }),
    step({
      id: 'quorum',
      short: 'Tune N, W, R',
      kind: 'technique',
      title: 'Tune consistency with W and R',
      body: [
        'A **coordinator** sits between client and replicas and normally sends each request to all N replicas in parallel. A write succeeds once **W** replicas acknowledge it, and a read once **R** replicas reply. W = 1 does not mean the data goes to only one replica; the coordinator just stops waiting after the first acknowledgment.',
        'If **W + R > N**, the replicas that acknowledged a completed write and the replicas a later read hears from must overlap, so with a strict quorum the read includes at least one replica holding that write. A common choice is N = 3, W = R = 2. R = 1, W = N favors fast reads; W = 1, R = N favors fast writes.',
        'Overlap is not the same as strong consistency. A sloppy quorum loses the guaranteed overlap, concurrent writes still need merging, and timing races can return stale values even with strict quorums, so it is safest to assume a Dynamo-style store is not linearizable (lesson 38).',
      ],
      callouts: [
        callout('key-idea', 'Latency vs consistency', 'Small W or R returns fast. Larger W or R is more consistent but slower: the coordinator waits for the first W or R responses, not for every replica.', ['f16', 'f40']),
      ],
      whatChanged: ['+ Coordinator', 'W = 2, R = 2 with N = 3'],
      metrics: [
        metric('n', 'N', '3', ['f17']),
        metric('w', 'W', '2', ['f17']),
        metric('r', 'R', '2', ['f17'], true),
      ],
      facts: ['f15', 'f16', 'f17', 'f38', 'f39', 'f40'],
      scene: scene(
        'The coordinator sends a write to s0, s1 and s2 and returns success after two acknowledgments.',
        [
          node('client', 'client', 'Client', 0, 4, { state: 'active' }),
          coord({ x: 4, sub: 'waits for W = 2' }),
          node('s0', 'database', 's0', 10, 1, { state: 'active', badge: 'ack' }),
          node('s1', 'database', 's1', 10, 4, { state: 'active', badge: 'ack' }),
          node('s2', 'database', 's2', 10, 7, { state: 'slow', badge: 'still writing' }),
        ],
        [
          edge('c-co', 'client', 'coord', { active: true, bidirectional: true, label: 'put' }),
          edge('co-s0', 'coord', 's0', { active: true, bidirectional: true }),
          edge('co-s1', 'coord', 's1', { active: true, bidirectional: true }),
          edge('co-s2', 'coord', 's2', { active: true }),
        ],
        [
          packet('c-co'),
          packet('co-s0', { delayMs: 900 }), packet('co-s1', { delayMs: 900 }), packet('co-s2', { delayMs: 900, durationMs: 2000 }),
          packet('co-s0', { style: 'response', reverse: true, delayMs: 1800 }), packet('co-s1', { style: 'response', reverse: true, delayMs: 1900 }),
          packet('c-co', { style: 'response', reverse: true, delayMs: 2800 }),
        ],
      ),
    }),
    step({
      id: 'conflict',
      short: 'Two writes collide',
      kind: 'break',
      title: 'Two replicas accept different values',
      body: [
        'Eventual consistency promises that replicas converge given enough time, but with concurrent writes it lets conflicting values into the system. Two servers read the same `name`. At the same moment, one sets it to `johnSanFrancisco` on n1 and the other sets it to `johnNewYork` on n2.',
        'Both new versions are based on the original, so the original can be dropped. But between v1 and v2 there is no clear winner. The store needs a way to **detect** the conflict; in this design, the client then **reconciles** it.',
      ],
      facts: ['f18', 'f19'],
      scene: scene(
        'Server 1 writes johnSanFrancisco to n1 while server 2 writes johnNewYork to n2, leaving two conflicting versions.',
        [
          node('a', 'server', 'Server 1', 1, 1.5, { state: 'active' }),
          node('b', 'server', 'Server 2', 1, 6.5, { state: 'active' }),
          node('n1', 'database', 'n1', 8, 1.5, { state: 'slow', badge: 'v1: johnSanFrancisco' }),
          node('n2', 'database', 'n2', 8, 6.5, { state: 'slow', badge: 'v2: johnNewYork' }),
        ],
        [
          edge('a-n1', 'a', 'n1', { active: true, label: 'put(name, …SanFrancisco)' }),
          edge('b-n2', 'b', 'n2', { active: true, label: 'put(name, …NewYork)' }),
          edge('n1-n2', 'n1', 'n2', { style: 'error', bidirectional: true, active: true, label: 'conflict' }),
        ],
        [packet('a-n1'), packet('b-n2'), packet('n1-n2', { style: 'error', delayMs: 1000 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'vector-clock',
      short: 'Vector clocks',
      kind: 'technique',
      title: 'Tag each version with a vector clock',
      body: [
        'Attach a **vector clock** to each version: a list of `[server, counter]` pairs. A write on server Si increments Si’s counter, or adds `[Si, 1]` if it is missing (lesson 36).',
        'In the book’s example, D2 is `[Sx, 2]`. Sy updates it to D3 `[Sx, 2], [Sy, 1]`. Separately, Sz updates it to D4 `[Sx, 2], [Sz, 1]`. A client resolves the conflict, and Sx writes D5 `[Sx, 3], [Sy, 1], [Sz, 1]`.',
        'To compare two clocks, treat a missing entry as 0 and check both directions. If every counter in Y is greater than or equal to the matching one in X, X is an **ancestor** of Y and Y can replace it; a single counter being lower does not by itself mean a conflict. Only when each clock is higher in one entry and lower in another does neither know about the other: they are concurrent **siblings**, a conflict. D3 has Sy = 1, Sz = 0 and D4 has Sy = 0, Sz = 1, so they are siblings.',
      ],
      callouts: [
        callout('warning', 'The cost', 'The client must implement conflict resolution, and the pairs can grow. Trimming the oldest pairs makes ancestry less exact, though the Dynamo paper reports Amazon had not yet hit this in production.', ['f23']),
      ],
      whatChanged: ['+ Vector clock on every version', 'Conflicts reconciled by the client'],
      facts: ['f20', 'f21', 'f22', 'f23', 'f41'],
      scene: scene(
        'D3 on Sy and D4 on Sz both descend from D2. A client reads both, merges them, and Sx stores D5.',
        [
          node('sy', 'database', 'Sy', 2, 1.5, { state: 'active', badge: 'D3 [Sx,2] [Sy,1]' }),
          node('sz', 'database', 'Sz', 2, 6.5, { state: 'active', badge: 'D4 [Sx,2] [Sz,1]' }),
          node('client', 'client', 'Client', 6, 4, { state: 'active', sub: 'merges D3 + D4' }),
          node('sx', 'database', 'Sx', 10.5, 4, { state: 'new', badge: 'D5 [Sx,3] [Sy,1] [Sz,1]' }),
        ],
        [
          edge('sy-c', 'sy', 'client', { style: 'response', active: true, label: 'D3' }),
          edge('sz-c', 'sz', 'client', { style: 'response', active: true, label: 'D4' }),
          edge('c-sx', 'client', 'sx', { active: true, label: 'write D5' }),
        ],
        [packet('sy-c', { style: 'response' }), packet('sz-c', { style: 'response', delayMs: 200 }), packet('c-sx', { delayMs: 1100 })],
      ),
    }),
    step({
      id: 'node-down',
      short: 'A node goes down',
      kind: 'technique',
      title: 'Spot the failure, then route around it',
      body: [
        'One server claiming another is down is not enough; usually it takes at least two independent sources. With **gossip** (lesson 40), each node bumps its heartbeat counter and sends heartbeats to random nodes. A member whose counter stops rising for too long is marked offline.',
        'A strict quorum could block reads and writes now. A **sloppy quorum** uses the first W healthy servers for writes and the first R for reads on the ring, skipping offline ones. In the book’s example, the coordinator writes `key1` to s0, s1 and s2. s2 is down, so s3 takes its reads and writes for now, then hands the data back when s2 returns: **hinted handoff** (lesson 39).',
        'Because s3 is not one of key1’s home replicas, a sloppy quorum no longer guarantees that a read overlaps the latest write. It trades that guarantee for availability.',
      ],
      whatChanged: ['+ Gossip heartbeats', 's3 holds key1’s writes for s2 with a hint'],
      facts: ['f24', 'f25', 'f26', 'f27', 'f38'],
      scene: scene(
        'The coordinator writes key1 to s0, s1 and s2, as in the book’s Figure 6-12. s2 is down, so s3 accepts its share with a hint and hands it back when s2 recovers. Gossip spreads the news.',
        [
          ...ring((i) => (i === 2 ? { state: 'failed', badge: 'down' } : i === 0 || i === 1 ? { state: 'active', badge: 'ack' } : i === 3 ? { state: 'active', badge: 'stands in for s2', tag: 'hint: for s2' } : {})),
          coord({ x: 6, y: 4, sub: 'put(key1)' }),
        ],
        [
          ...ringEdges((i) => (i === 1 || i === 2 ? { broken: true, style: 'error' } : {})),
          edge('co-s0', 'coord', 's0', { active: true, bidirectional: true }),
          edge('co-s1', 'coord', 's1', { active: true, bidirectional: true }),
          edge('co-s2', 'coord', 's2', { style: 'error', broken: true }),
          edge('co-s3', 'coord', 's3', { style: 'replication', active: true, bidirectional: true, label: 'sloppy quorum' }),
          edge('s3-s2', 's3', 's2', { style: 'async', label: 'hand back later' }),
          edge('g0', 's0', 's4', { style: 'handshake', active: true, label: 'gossip' }),
        ],
        [
          packet('g0', { style: 'handshake' }),
          packet('co-s0', { delayMs: 300 }), packet('co-s1', { delayMs: 300 }), packet('co-s2', { style: 'error', delayMs: 300, dropAt: 0.7 }),
          packet('co-s3', { style: 'replication', delayMs: 1200 }),
          packet('s3-s2', { style: 'async', delayMs: 2400 }),
        ],
        ['request', 'replication', 'handshake', 'async', 'error'],
      ),
    }),
    step({
      id: 'merkle-dc',
      short: 'Merkle trees, DCs',
      kind: 'technique',
      title: 'Repair lost replicas and whole-site outages',
      body: [
        'A replica that is gone for good cannot be synced; its data has to be rebuilt on a replacement from the surviving replicas. **Anti-entropy** does this: compare the data on replicas and copy what is missing or out of date. **Merkle trees** make the comparison cheap. Compare root hashes; if they match, the data matches. If not, walk down to find the buckets that differ and sync only those. A bucket can hold many unchanged keys (1000 in the book’s example setup), so the cost tracks the differing buckets.',
        'Whole data centers fail too, from power or network outages or natural disasters. Placing replicas in distinct data centers lets users keep reaching the data through the others, as long as enough surviving copies are reachable to meet the required W or R.',
      ],
      callouts: [
        callout('key-idea', 'Pay for differences', 'With Merkle trees, the data synchronized is proportional to the differences between replicas, not the amount they hold. The unit synced is a whole differing bucket.', ['f29']),
      ],
      whatChanged: ['+ Merkle-tree anti-entropy', '+ Each replica in a distinct data center'],
      facts: ['f14', 'f28', 'f29', 'f30', 'f40', 'f42'],
      scene: scene(
        'Illustrative: replica B is being repaired. It compares Merkle roots with surviving replica A, finds one differing bucket and syncs only that bucket. Each replica sits in a distinct data center. The bucket number is illustrative.',
        [
          node('ra', 'database', 'Replica A', 1, 2, { state: 'active', sub: 'data center 1' }),
          node('rb', 'database', 'Replica B', 7, 2, { state: 'slow', sub: 'data center 2', badge: 'bucket 3 differs' }),
          node('rc', 'database', 'Replica C', 11, 6, { state: 'active', sub: 'data center 3' }),
          node('tree', 'note', 'Merkle tree', 4, 6, { sub: 'root → children → buckets' }),
        ],
        [
          edge('ra-rb', 'ra', 'rb', { style: 'handshake', bidirectional: true, active: true, label: 'compare roots' }),
          edge('ra-rc', 'ra', 'rc', { style: 'replication', active: true, label: 'cross-DC copy' }),
        ],
        [packet('ra-rb', { style: 'handshake' }), packet('ra-rb', { style: 'replication', delayMs: 1000 }), packet('ra-rc', { style: 'replication', delayMs: 500 })],
        ['handshake', 'replication'],
      ),
    }),
    step({
      id: 'write-read-path',
      short: 'Write and read path',
      kind: 'case',
      title: 'Inside one node: the write path and the read path',
      body: [
        '**Write** (based on Cassandra): 1. append to a **commit log** on disk; 2. save in a **memory cache**; 3. when the cache is full or hits a threshold, flush it to an **SSTable**, a sorted list of key-value pairs on disk (lesson 25).',
        '**Read**: check the memory cache first. On a miss, ask a **Bloom filter** which SSTables might contain the key (lesson 27), then read only those.',
      ],
      whatChanged: ['+ Commit log → memory cache → SSTables', '+ Bloom filter on reads'],
      facts: ['f32', 'f33'],
      scene: scene(
        'A write goes to the commit log, then the memory cache, then is flushed to SSTables. A read checks the cache, then the Bloom filter, then the candidate SSTables it points to.',
        [
          node('client', 'client', 'Client', 0, 4, { state: 'active' }),
          node('log', 'storage', 'Commit log', 4, 1, { state: 'active', sub: 'step 1' }),
          node('mem', 'cache', 'Memory cache', 4, 4, { state: 'active', sub: 'step 2' }),
          node('sst', 'database', 'SSTables', 11, 4, { sub: 'sorted, on disk' }),
          node('bloom', 'service', 'Bloom filter', 8, 7, { sub: 'which SSTables might?' }),
        ],
        [
          edge('c-log', 'client', 'log', { active: true, label: 'put' }),
          edge('log-mem', 'log', 'mem', { active: true }),
          edge('mem-sst', 'mem', 'sst', { style: 'async', active: true, label: 'flush when full' }),
          edge('c-mem', 'client', 'mem', { style: 'response', label: 'get: cache first' }),
          edge('mem-bloom', 'mem', 'bloom', { label: 'miss' }),
          edge('bloom-sst', 'bloom', 'sst', { label: 'maybe here' }),
        ],
        [
          packet('c-log'), packet('log-mem', { delayMs: 900 }), packet('mem-sst', { style: 'async', delayMs: 1800 }),
          packet('mem-bloom', { delayMs: 2700 }), packet('bloom-sst', { delayMs: 3600 }),
        ],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Every node does every job',
      body: [
        'Clients call `get` and `put` through a coordinator. Nodes sit on a consistent-hashing ring, data is replicated to N of them, and the system is fully decentralized. Every node has the same responsibilities, so there is no single point of failure.',
        'Each goal has its tool: the ring for scale, quorums for tunable consistency, vector clocks for conflicting writes, sloppy quorum and hinted handoff for short failures, Merkle trees for permanent ones, and cross-data-center copies for site outages.',
      ],
      facts: ['f13', 'f31', 'f34'],
      scene: scene(
        'A client talks to a coordinator, which reads and writes key0’s three replicas on the ring.',
        [
          ...ring((i) => (i >= 1 && i <= 3 ? { state: 'active' } : {})),
          client(),
          coord(),
        ],
        [
          ...ringEdges(),
          edge('c-co', 'client', 'coord', { active: true, bidirectional: true, label: 'get / put' }),
          edge('co-s1', 'coord', 's1', { active: true }),
          edge('co-s2', 'coord', 's2', { active: true }),
          edge('co-s3', 'coord', 's3', { active: true }),
        ],
        [packet('c-co'), packet('co-s1', { delayMs: 900 }), packet('co-s2', { delayMs: 900 }), packet('co-s3', { delayMs: 900 })],
        ['request', 'replication'],
      ),
    }),
  ],
  wwh: {
    why: [
      'A single-server hash table can reach its capacity quickly, so big data needs a distributed key-value store.',
      'Partitions are unavoidable, so the store must choose between consistency and availability when one happens.',
    ],
    when: [
      'When you need simple get/put access to small key-value pairs (under 10 KB in this design) at big-data scale.',
      'When high availability matters more than every read being up to date, as in Dynamo and Cassandra.',
    ],
    whenNot: [
      'When every read must show the latest value, such as a bank balance: a CP choice that returns errors during a partition fits better.',
      'When clients cannot take on conflict resolution, vector clocks add real complexity.',
    ],
    how: [
      'Partition keys with consistent hashing and replicate each one to the next N distinct servers clockwise.',
      'Tune W and R against N; W + R > N makes strict read and write quorums overlap (not full linearizability), smaller values favor speed.',
      'Version writes with vector clocks so conflicts can be detected and reconciled.',
      'Detect failures with gossip, cover them with sloppy quorum and hinted handoff, and repair with Merkle trees.',
      'On each node, write to a commit log and memory cache, flush to SSTables, and use Bloom filters on reads.',
    ],
    tradeoffs: [
      'AP keeps serving during a partition but can return stale data; CP stays consistent by refusing requests on replicas that cannot safely coordinate, so some clients get errors.',
      'Larger W or R is more consistent but waits for more replica responses.',
      'Vector clocks catch conflicts but push resolution work to the client and can grow long.',
    ],
    facts: ['f2', 'f3', 'f5', 'f7', 'f8', 'f9', 'f11', 'f13', 'f16', 'f17', 'f18', 'f20', 'f23', 'f25', 'f26', 'f27', 'f28', 'f32', 'f33', 'f35', 'f38', 'f39', 'f40'],
  },
  quiz: [
    {
      q: 'N = 3 with a strict quorum. Which setting guarantees that every successful read hears from at least one replica that acknowledged the latest completed write?',
      options: ['W = 1, R = 1', 'W = 2, R = 1', 'W = 2, R = 2', 'W = 1, R = 2'],
      answer: 2,
      explain: 'The read and write sets must intersect when W + R > N, and only W = 2, R = 2 gives 4 > 3. Intersection alone does not make the store linearizable.',
      facts: ['f17', 'f39'],
    },
    {
      q: 'Two versions carry vector clocks D([s0, 1], [s1, 2]) and D([s0, 2], [s1, 1]). What are they?',
      options: [
        'The first is an ancestor of the second',
        'The second is an ancestor of the first',
        'Siblings: a conflict that must be reconciled',
        'Identical versions',
      ],
      answer: 2,
      explain: 'The first is higher in s1 but lower in s0; the second is the reverse. Neither descends from the other, so they are concurrent siblings. The book uses this exact pair as a conflict.',
      facts: ['f22', 'f41'],
    },
    {
      q: 'key1’s replica s2 is temporarily down. s3 accepts s2’s reads and writes and hands the data back when s2 comes back. What is this called?',
      options: ['Anti-entropy with Merkle trees', 'Hinted handoff', 'Read repair', 'Gossip protocol'],
      answer: 1,
      explain: 'Another server temporarily handles the down server’s requests and pushes the changes back when it returns: hinted handoff.',
      facts: ['f27'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A key-value store is a non-relational database in which each unique key is stored with its associated value; the value can be strings, lists or objects and is usually treated as opaque, as in Amazon Dynamo, Memcached and Redis.", cite: "SDI1 p.87" },
    { id: 'f2', claim: "The store to design supports two operations: put(key, value) and get(key).", cite: "SDI1 p.87" },
    { id: 'f3', claim: "The chapter's target characteristics are: key-value pairs smaller than 10 KB, the ability to store big data, high availability (responds quickly even during failures), high scalability, automatic scaling as servers are added or removed, tunable consistency and low latency.", cite: "SDI1 p.88" },
    { id: 'f4', claim: "There is no perfect design: each one balances read, write and memory usage, and another trade-off is between consistency and availability.", cite: "SDI1 p.88" },
    { id: 'f5', claim: "A single-server key-value store is easy to build with an in-memory hash table, but fitting everything in memory may be impossible; compression and keeping only frequently used data in memory help, yet a single server can reach its capacity very quickly, so big data needs a distributed key-value store.", cite: "SDI1 p.89" },
    { id: 'f6', claim: "A distributed key-value store, also called a distributed hash table, spreads key-value pairs across many servers.", cite: "SDI1 p.90" },
    { id: 'f7', claim: "Because network failure is unavoidable, a distributed system must tolerate network partitions, so a CA (consistency and availability without partition tolerance) system cannot exist in real-world applications.", cite: "SDI1 pp.90–91" },
    { id: 'f8', claim: "In the book's three-replica example, if n3 goes down and cannot talk to n1 and n2, a CP choice blocks writes to n1 and n2 to avoid inconsistency, making the system unavailable; a bank that must show the up-to-date balance may return an error until the inconsistency is resolved.", cite: "SDI1 pp.91–92" },
    { id: 'f9', claim: "An AP choice keeps accepting reads even though they might return stale data, keeps accepting writes on n1 and n2, and syncs the data to n3 when the partition is resolved.", cite: "SDI1 p.92" },
    { id: 'f10', claim: "The chapter's design is largely based on three popular key-value stores: Dynamo, Cassandra and BigTable.", cite: "SDI1 p.93" },
    { id: 'f11', claim: "Partitioning has two challenges, spreading data evenly across servers and minimizing data movement when nodes are added or removed, and consistent hashing is a great technique to solve both: servers and keys are hashed onto a ring and a key is stored on the first server found moving clockwise.", cite: "SDI1 p.93" },
    { id: 'f12', claim: "Consistent hashing allows automatic scaling (servers added and removed depending on load) and heterogeneity (servers with higher capacity get more virtual nodes).", cite: "SDI1 pp.93–94" },
    { id: 'f13', claim: "For high availability and reliability, data is replicated asynchronously over N servers (N is configurable), chosen by walking clockwise from the key's position and taking the first N servers; with N = 3, key0 is replicated at s1, s2 and s3. With virtual nodes, only unique physical servers are chosen.", cite: "SDI1 p.94" },
    { id: 'f14', claim: "Nodes in the same data center often fail together because of power outages, network issues or natural disasters, so for better reliability replicas are placed in distinct data centers.", cite: "SDI1 p.94" },
    { id: 'f15', claim: "With N replicas, a write counts as successful after W replicas acknowledge it and a read after R replicas respond; a coordinator acts as a proxy between the client and the nodes. W = 1 does not mean the data is written to one server, only that the coordinator waits for one acknowledgment.", cite: "SDI1 p.95" },
    { id: 'f16', claim: "W, R and N trade latency against consistency: with W = 1 or R = 1 an operation returns quickly because the coordinator only needs a response from any one replica, while W or R greater than 1 gives better consistency but makes the query slower.", cite: "SDI1 p.95" },
    { id: 'f17', claim: "If W + R > N, at least one node overlaps between the write set and the read set and has the latest data (usually N = 3, W = R = 2); R = 1 with W = N optimizes for fast reads, W = 1 with R = N for fast writes, and W + R ≤ N does not guarantee strong consistency.", cite: "SDI1 pp.95–96" },
    { id: 'f18', claim: "Eventual consistency means that, given enough time, all updates propagate and all replicas become consistent; blocking new reads and writes to keep strong consistency is not ideal for highly available systems, so the chapter recommends eventual consistency, which Dynamo and Cassandra adopt; with concurrent writes it lets inconsistent values into the system, and the client reads them and reconciles.", cite: "SDI1 p.96" },
    { id: 'f19', claim: "In the book's example, two servers simultaneously change the same name to \"johnSanFrancisco\" and \"johnNewYork\", producing conflicting versions v1 and v2 with no clear way to choose between them.", cite: "SDI1 p.97" },
    { id: 'f20', claim: "A vector clock is a list of [server, version] pairs attached to a data item; when an item is written to server Si, the system increments vi if [Si, vi] exists and otherwise creates [Si, 1].", cite: "SDI1 p.98" },
    { id: 'f21', claim: "In the book's example, D2 is updated on Sy to D3([Sx, 2], [Sy, 1]) and separately on Sz to D4([Sx, 2], [Sz, 1]); a client that reads both sees a conflict, resolves it, and the write handled by Sx becomes D5([Sx, 3], [Sy, 1], [Sz, 1]).", cite: "SDI1 pp.98–99" },
    { id: 'f22', claim: "Version X is an ancestor of Y (no conflict) if every participant's counter in Y's vector clock is greater than or equal to its counter in X, for example D([s0, 1], [s1, 1]) is an ancestor of D([s0, 1], [s1, 2]); the book's example of a conflict is D([s0, 1], [s1, 2]) and D([s0, 2], [s1, 1]).", cite: "SDI1 p.99" },
    { id: 'f23', claim: "Vector clocks have two downsides: they add complexity to the client, which must implement conflict resolution, and the [server, version] pairs can grow rapidly; a length threshold that drops the oldest pairs can make reconciliation inefficient, though the Dynamo paper reports Amazon had not yet hit this in production.", cite: "SDI1 p.99" },
    { id: 'f24', claim: "It is insufficient to believe a server is down because one other server says so; usually at least two independent sources are required. All-to-all multicasting works but is inefficient when there are many servers.", cite: "SDI1 p.99" },
    { id: 'f25', claim: "In a gossip protocol, each node keeps a membership list of member IDs and heartbeat counters, periodically increments its own heartbeat and sends heartbeats to a set of random nodes, which propagate them further; a member whose heartbeat has not increased for more than a predefined period is considered offline.", cite: "SDI1 p.100" },
    { id: 'f26', claim: "With a strict quorum, reads and writes could be blocked; a sloppy quorum improves availability by choosing the first W healthy servers for writes and the first R healthy servers for reads on the ring, ignoring offline servers.", cite: "SDI1 p.101" },
    { id: 'f27', claim: "In hinted handoff, another server temporarily processes requests for an unavailable server and pushes the changes back when it returns; in the book's Figure 6-12, the coordinator writes key1 to s0, s1 and s2, and since s2 is unavailable, s3 handles reads and writes temporarily, then hands the data back to s2.", cite: "SDI1 p.101" },
    { id: 'f28', claim: "For a permanently unavailable replica, an anti-entropy protocol keeps replicas in sync by comparing the data on replicas and updating out-of-date replicas, using a Merkle tree to detect inconsistencies and minimize the data transferred.", cite: "SDI1 p.102" },
    { id: 'f29', claim: "Comparing two Merkle trees starts at the root hashes; if they match, the servers have the same data, and if not, the children are compared to find which buckets are out of sync, and only those buckets are synchronized, so the data synchronized is proportional to the differences between the replicas, not the data they hold; real buckets are big, for example one million buckets for one billion keys, so each bucket holds 1000 keys.", cite: "SDI1 p.103" },
    { id: 'f30', claim: "To survive a data center outage (from power or network outages or natural disasters), data is replicated across multiple data centers, so users can still reach it through the others if one is completely offline.", cite: "SDI1 p.103" },
    { id: 'f31', claim: "In the architecture, clients use get(key) and put(key, value); a coordinator node proxies between client and store; nodes sit on a consistent-hashing ring; the system is completely decentralized so adding and moving nodes can be automatic; data is replicated at multiple nodes; and there is no single point of failure because every node has the same set of responsibilities.", cite: "SDI1 p.104" },
    { id: 'f32', claim: "In the write path, which the book bases primarily on Cassandra, a write is first persisted to a commit log file, then saved in a memory cache, and when the cache is full or reaches a threshold the data is flushed to an SSTable (a sorted list of key-value pairs) on disk.", cite: "SDI1 pp.105–106" },
    { id: 'f33', claim: "In the read path, a node first checks the memory cache; if the data is not there, a Bloom filter is used to find which SSTables might contain the key, and those SSTables return the result.", cite: "SDI1 pp.106–107" },
    { id: 'f34', claim: "Table 6-2 maps goals to techniques: consistent hashing for big data, partitioning, incremental scalability and heterogeneity; replication and multi-data-center setup for highly available reads; versioning and vector clocks for highly available writes; quorum consensus for tunable consistency; sloppy quorum and hinted handoff for temporary failures; Merkle trees for permanent failures; and cross-data-center replication for data center outages.", cite: "SDI1 p.108" },
    { id: 'f35', claim: "If an application requires linearizability and some replicas are disconnected from the others by a network problem, those replicas cannot process requests while disconnected (they wait or return an error); if it does not require linearizability, each replica can process requests independently and stay available, but its behavior is not linearizable.", cite: "DDIA p.349" },
    { id: 'f36', claim: "In a single-leader setup split by a network interruption, clients that can still reach the leader's datacenter keep working normally, while linearizable reads and writes become unavailable only in the datacenters that cannot contact the leader.", cite: "DDIA pp.348–349" },
    { id: 'f37', claim: "A better phrasing of CAP is \"either Consistent or Available when Partitioned\"; CAP's formal availability does not match its usual meaning, and many so-called highly available systems do not meet CAP's definition of availability.", cite: "DDIA p.350" },
    { id: 'f38', claim: "Even with w + r > n, stale values can be returned in edge cases: with a sloppy quorum the w writes may land on different nodes than the r reads, so overlap is no longer guaranteed; concurrent writes must be merged; a read concurrent with a write may see either value; and a write that failed overall is not rolled back on the replicas where it succeeded.", cite: "DDIA p.197" },
    { id: 'f39', claim: "Even with strict quorums, non-linearizable behavior is possible because of variable network delays, so it is safest to assume that a leaderless system with Dynamo-style replication does not provide linearizability.", cite: "DDIA pp.346–347" },
    { id: 'f40', claim: "Reads and writes are normally sent to all n replicas in parallel, and w and r determine how many responses to wait for, so requests can return once w or r nodes have responded; if fewer than the required w or r nodes are available, writes or reads return an error.", cite: "DDIA pp.196, 199" },
    { id: 'f41', claim: "Two operations are concurrent if neither happens before the other, that is, neither knows about the other.", cite: "DDIA p.202" },
    { id: 'f42', claim: "An anti-entropy process is a background process that looks for differences in the data between replicas and copies any missing data from one replica to another.", cite: "DDIA p.195" },
    { id: 'f43', claim: "As the number of virtual nodes increases, the distribution of keys becomes more balanced, because the standard deviation gets smaller, though more space is needed to store data about virtual nodes.", cite: "SDI1 p.82" },
  ],
}

export default lesson
