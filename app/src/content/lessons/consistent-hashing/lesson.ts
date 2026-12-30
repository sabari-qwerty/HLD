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

// Part 1: a cache cluster addressed with hash(key) % N. Key placements are illustrative, following SDI1's example shape (f1–f3).
const client = node('client', 'server', 'Web server', 1, 4, { state: 'active', sub: 'cache client' })
const cacheServer = (n: number, extra: Partial<DNode> = {}) => node(`c${n}`, 'cache', `Cache ${n}`, 9, 1 + n * 2, extra)
const toCache = (n: number, extra: Partial<DEdge> = {}) => edge(`cl-c${n}`, 'client', `c${n}`, extra)

// Part 2: the hash ring. Slot i sits at 30° × i clockwise from the top of an ellipse on the grid.
// Ring positions are a drawing, not real hash values.
const slot = (i: number) => {
  const a = (i * Math.PI) / 6
  return { x: Math.round((6 + 5.2 * Math.sin(a)) * 100) / 100, y: Math.round((4 - 3.8 * Math.cos(a)) * 100) / 100 }
}
const ringServer = (id: string, label: string, i: number, extra: Partial<DNode> = {}) =>
  node(id, 'cache', label, slot(i).x, slot(i).y, { state: 'active', ...extra })
const ringKey = (id: string, label: string, i: number, extra: Partial<DNode> = {}) =>
  node(id, 'note', label, slot(i).x, slot(i).y, extra)
const owns = (key: string, server: string, extra: Partial<DEdge> = {}) =>
  edge(`${key}-${server}`, key, server, { style: 'async', label: 'clockwise', active: true, ...extra })

// Basic ring (shaped like SDI1 figs 5-7 to 5-9): servers at slots 0, 3, 6, 9; each key sits just before its owner clockwise.
const s0 = (extra: Partial<DNode> = {}) => ringServer('s0', 'Server 0', 0, extra)
const s1 = (extra: Partial<DNode> = {}) => ringServer('s1', 'Server 1', 3, extra)
const s2 = (extra: Partial<DNode> = {}) => ringServer('s2', 'Server 2', 6, extra)
const s3 = (extra: Partial<DNode> = {}) => ringServer('s3', 'Server 3', 9, extra)
const k0 = (extra: Partial<DNode> = {}) => ringKey('k0', 'key0', 10, extra)
const k1 = (extra: Partial<DNode> = {}) => ringKey('k1', 'key1', 1, extra)
const k2 = (extra: Partial<DNode> = {}) => ringKey('k2', 'key2', 4, extra)
const k3 = (extra: Partial<DNode> = {}) => ringKey('k3', 'key3', 7, extra)
const basicEdges = () => [owns('k0', 's0'), owns('k1', 's1'), owns('k2', 's2'), owns('k3', 's3')]
const basicPackets = () => ['k0-s0', 'k1-s1', 'k2-s2', 'k3-s3'].map((e, i) => packet(e, { style: 'async', delayMs: i * 200 }))

const lesson: Lesson = {
  num: 44,
  slug: 'consistent-hashing',
  title: 'Consistent hashing & virtual nodes',
  summary: 'Why changing the server pool can remap most keys under hash(key) % N, how a hash ring limits key movement, and how virtual nodes even out the load.',
  level: 'Intermediate',
  minutes: 12,
  prereqs: ['sharding', 'hot-partitions-the-celebrity-problem'],
  learn: [
    'Why hash % N breaks when N changes',
    'Place servers and keys on a hash ring',
    'Only a fraction of keys move on add or remove',
    'Virtual nodes even out the ring',
    'The fixed-partition alternative databases use',
  ],
  steps: [
    step({
      id: 'cache-cluster',
      short: 'Four cache servers',
      kind: 'problem',
      title: 'Which cache server holds this key?',
      body: [
        'A web server spreads cached data over four cache servers. For every lookup it must know, instantly and without asking around, which server holds the key.',
        'The servers will change. One may crash, and more will be added as traffic grows. Whatever rule we pick has to survive that.',
      ],
      facts: ['f1'],
      scene: scene(
        'A web server in front of four cache servers. The cluster size is illustrative.',
        [client, ...[0, 1, 2, 3].map((n) => cacheServer(n, { state: 'active' }))],
        [0, 1, 2, 3].map((n) => toCache(n)),
        [],
        ['request'],
      ),
    }),
    step({
      id: 'hash-mod-n',
      short: 'hash(key) % N',
      kind: 'naive',
      title: 'First try: hash the key, then take it mod N',
      body: [
        'The classic rule: `server = hash(key) % N`, where N is the number of servers. With 4 servers, a key whose hash leaves remainder 1 lives on Cache 1.',
        'The rule computes the server index directly. An even hash distribution spreads keys across the servers, and keeping N fixed keeps the assignments stable.',
      ],
      metrics: [metric('n', 'Servers (N)', '4')],
      facts: ['f1', 'f2'],
      scene: scene(
        'The web server computes hash % 4 and sends the lookup straight to Cache 1.',
        [client, ...[0, 1, 2, 3].map((n) => cacheServer(n, { state: n === 1 ? 'active' : 'idle', badge: n === 1 ? 'hash % 4 = 1' : undefined }))],
        [0, 1, 2, 3].map((n) => toCache(n, { active: n === 1, bidirectional: n === 1, label: n === 1 ? 'get key0' : undefined })),
        [packet('cl-c1'), packet('cl-c1', { style: 'response', reverse: true, delayMs: 900 })],
      ),
    }),
    step({
      id: 'server-leaves',
      short: 'N changes: chaos',
      kind: 'break',
      title: 'One server fails and most keys are remapped',
      body: [
        'Cache 1 goes offline. The client renumbers the three surviving servers for lookups and sets N to 3. The hashes are the same, but `% 3` gives different answers from `% 4`. Most keys now point at a different server, not just the ones that lived on Cache 1.',
        'Those servers do not have the data, so clients get a storm of cache misses. In DDIA’s example, a key with hash 123456 sits on node 6 of 10 nodes, node 3 of 11 and node 0 of 12. It moves every time.',
      ],
      callouts: [
        callout('key-idea', 'The ideal', 'When a partition is added, only about K/N of the K keys should have to move. Moving data costs network bandwidth.', ['f5']),
      ],
      metrics: [
        metric('m10', '123456 mod 10', '6', ['f4']),
        metric('m11', '123456 mod 11', '3', ['f4']),
        metric('m12', '123456 mod 12', '0', ['f4']),
      ],
      facts: ['f2', 'f3', 'f4', 'f5'],
      scene: scene(
        'Cache 1 has failed; lookups for most keys now go to servers that do not hold them and miss.',
        [client, ...[0, 1, 2, 3].map((n) => cacheServer(n, n === 1 ? { state: 'failed', badge: 'offline' } : { state: 'slow', badge: 'miss' }))],
        [0, 1, 2, 3].map((n) => toCache(n, n === 1 ? { broken: true, style: 'error' } : { active: true, style: 'error', label: n === 0 ? 'hash % 3' : undefined })),
        [packet('cl-c0', { style: 'error' }), packet('cl-c2', { style: 'error', delayMs: 300 }), packet('cl-c3', { style: 'error', delayMs: 600 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'ring',
      short: 'Bend it into a ring',
      kind: 'technique',
      title: 'Put servers and keys on a hash ring',
      body: [
        'Take the full range of a hash function and join its two ends, so it forms a **ring**. Hash each server’s name or IP to a point on the ring. Hash each key to a point on the same ring, with no `% N` at all.',
        'To find a key’s server, walk **clockwise** from the key until you hit a server. key0 belongs to Server 0, key1 to Server 1, and so on.',
      ],
      whatChanged: ['No more % N', 'Servers and keys share one ring'],
      facts: ['f7', 'f8'],
      scene: scene(
        'Four servers and four keys sit on a ring; each key points clockwise to the next server. Positions are illustrative.',
        [s0(), s1(), s2(), s3(), k0(), k1(), k2(), k3()],
        basicEdges(),
        basicPackets(),
        ['async'],
      ),
    }),
    step({
      id: 'add-server',
      short: 'Add a server',
      kind: 'technique',
      title: 'Adding a server moves only its neighbour’s keys',
      body: [
        'Add Server 4 just after key0 on the ring. Walking clockwise, key0 now hits Server 4 first, so key0 moves. key1, key2 and key3 do not move at all.',
        'Only the keys between the new server and the server before it (going anticlockwise) are affected. On average about k/n keys move instead of nearly all of them.',
      ],
      whatChanged: ['+ Server 4', 'key0 → Server 4'],
      metrics: [metric('moved', 'Keys moved', '1 of 4', [], true)],
      facts: ['f6', 'f9', 'f11'],
      scene: scene(
        'Server 4 is inserted on the ring between key0 and Server 0; only key0 now points to the new server.',
        [s0(), s1(), s2(), s3(), ringServer('s4', 'Server 4', 11, { state: 'new' }), k0({ badge: 'moves' }), k1(), k2(), k3()],
        [owns('k0', 's4', { label: 'now here' }), owns('k1', 's1'), owns('k2', 's2'), owns('k3', 's3')],
        [packet('k0-s4', { style: 'async' })],
        ['async'],
      ),
    }),
    step({
      id: 'remove-server',
      short: 'Remove a server',
      kind: 'technique',
      title: 'Removing a server moves only its own keys',
      body: [
        'Now Server 1 fails. key1 keeps walking clockwise past the gap and lands on Server 2. Every other key stays exactly where it was.',
        'Compare that with `% N`, where losing one cache sent most lookups to the wrong server.',
      ],
      whatChanged: ['− Server 1', 'key1 → Server 2'],
      metrics: [metric('moved', 'Keys moved', '1 of 4', [], true)],
      facts: ['f3', 'f10'],
      scene: scene(
        'Server 1 has failed; key1 now points clockwise to Server 2 while the other keys keep their servers.',
        [s0(), s1({ state: 'failed', badge: 'offline' }), s2(), s3(), k0(), k1({ badge: 'moves' }), k2(), k3()],
        [owns('k0', 's0'), owns('k1', 's2', { label: 'now here' }), owns('k2', 's2'), owns('k3', 's3')],
        [packet('k1-s2', { style: 'async' })],
        ['async'],
      ),
    }),
    step({
      id: 'lumpy-ring',
      short: 'A lumpy ring',
      kind: 'break',
      title: 'With one point per server, the ring gets lumpy',
      body: [
        'Each server owns the arc of the ring before it. Those arcs cannot stay the same size as servers come and go. When Server 1 left, Server 2’s arc doubled.',
        'Worse, servers can land close together by chance. Here most keys walk to Server 0, while Server 1 and Server 2 hold nothing.',
      ],
      metrics: [metric('s0load', 'Keys on Server 0', '3 of 4', [], true)],
      facts: ['f12', 'f13'],
      scene: scene(
        'Three servers are bunched at the top of the ring; three of four keys fall to Server 0 and two servers own no keys. Positions are illustrative.',
        [
          ringServer('s0', 'Server 0', 0, { state: 'slow', badge: 'overloaded' }),
          ringServer('s1', 'Server 1', 1, { state: 'dimmed', sub: 'empty' }),
          ringServer('s2', 'Server 2', 2, { state: 'dimmed', sub: 'empty' }),
          ringServer('s3', 'Server 3', 6),
          ringKey('ka', 'key0', 4), ringKey('kb', 'key1', 7), ringKey('kc', 'key2', 8), ringKey('kd', 'key3', 10),
        ],
        [owns('ka', 's3'), owns('kb', 's0'), owns('kc', 's0'), owns('kd', 's0')],
        [packet('kb-s0', { style: 'async' }), packet('kc-s0', { style: 'async', delayMs: 200 }), packet('kd-s0', { style: 'async', delayMs: 400 })],
        ['async'],
      ),
    }),
    step({
      id: 'virtual-nodes',
      short: 'Virtual nodes',
      kind: 'technique',
      title: 'Give each server many points: virtual nodes',
      body: [
        'Instead of one point, place each server on the ring several times. Server 0 appears as `s0_0`, `s0_1`, `s0_2`, and Server 1 likewise. Each **virtual node** stands for its real server, so each server owns many small arcs.',
        'Lookup is the same: walk clockwise to the first virtual node, then use its real server. Here k0 reaches `s1_1`, so k0 lives on Server 1. Real systems use far more than 3 per server.',
      ],
      callouts: [
        callout('good-to-know', 'How even?', 'In an experiment SDI1 cites, the spread (standard deviation) of keys per server was about 10% of the mean with 100 virtual nodes, and about 5% with 200.', ['f16']),
      ],
      metrics: [metric('sd100', 'Spread, 100 vnodes', '~10% of mean', ['f16']), metric('sd200', 'Spread, 200 vnodes', '~5% of mean', ['f16'])],
      whatChanged: ['Each server → 3 virtual nodes'],
      facts: ['f14', 'f15', 'f16'],
      scene: scene(
        'Two servers appear three times each on the ring, alternating; key k0 walks clockwise to s1_1, which belongs to Server 1.',
        [
          ringServer('v00', 's0_0', 0, { sub: 'Server 0' }), ringServer('v10', 's1_0', 2, { sub: 'Server 1', state: 'new' }),
          ringServer('v01', 's0_1', 4, { sub: 'Server 0' }), ringServer('v11', 's1_1', 6, { sub: 'Server 1', state: 'new' }),
          ringServer('v02', 's0_2', 8, { sub: 'Server 0' }), ringServer('v12', 's1_2', 10, { sub: 'Server 1', state: 'new' }),
          ringKey('kk', 'k0', 5),
        ],
        [owns('kk', 'v11', { label: '→ Server 1' })],
        [packet('kk-v11', { style: 'async' })],
        ['async'],
      ),
    }),
    step({
      id: 'tuning',
      short: 'Tuning the ring',
      kind: 'tradeoff',
      title: 'Virtual nodes are a dial, not a free lunch',
      body: [
        'More virtual nodes give a smoother spread, but the ring map grows, so you tune the count to your needs. You can also give a bigger server more virtual nodes so it takes a bigger share.',
        'Replication works on the same ring: walk clockwise and pick the first N servers. With virtual nodes, skip repeats so the N copies sit on N different physical servers.',
      ],
      callouts: [
        callout('warning', 'Duplicate owners', 'Without the skip rule, the next three virtual nodes could all belong to one machine, and one crash would take every copy.', ['f19']),
      ],
      facts: ['f17', 'f18', 'f19'],
      scene: scene(
        'A key is copied clockwise to three virtual nodes, skipping one that belongs to a server already chosen. The replica count and positions are illustrative.',
        [
          ringServer('a', 'Server A', 0, { sub: 'copy 1', state: 'new' }),
          ringServer('a2', 'Server A', 2, { sub: 'skipped', state: 'dimmed' }),
          ringServer('b', 'Server B', 4, { sub: 'copy 2', state: 'new' }),
          ringServer('c', 'Server C', 7, { sub: 'copy 3', state: 'new' }),
          ringServer('c2', 'Server C', 9, { sub: 'another virtual node' }),
          ringKey('kr', 'key', 10),
        ],
        [
          owns('kr', 'a', { label: 'copy 1' }),
          edge('a-b', 'a', 'b', { style: 'replication', active: true, label: 'skip A again' }),
          edge('b-c', 'b', 'c', { style: 'replication', active: true }),
        ],
        [packet('kr-a', { style: 'async' }), packet('a-b', { style: 'replication', delayMs: 900 }), packet('b-c', { style: 'replication', delayMs: 1800 })],
        ['async', 'replication'],
      ),
    }),
    step({
      id: 'databases',
      short: 'What databases do',
      kind: 'case',
      title: 'Databases often use fixed partitions instead',
      body: [
        'The term is used loosely. DDIA notes that the original random-boundary approach does not work very well for databases. Before version 1.2, Cassandra used one big ring range per node and suffered poor load spread and painful node additions.',
        'The common fix: create many more partitions than nodes, say 1,000 on 10 nodes. A new node takes a few whole partitions from each existing node, and keys never change partition. Cassandra and Riak even call these partitions *vnodes*.',
      ],
      metrics: [metric('parts', 'Partitions per node', '~100', ['f21'])],
      facts: ['f20', 'f21', 'f22', 'f23'],
      scene: scene(
        'A new node takes a few whole partitions from each existing node. The partition labels are illustrative.',
        [
          node('n0', 'database', 'Node 0', 2, 2, { sub: 'p0 p4 p8 …', state: 'active' }),
          node('n1', 'database', 'Node 1', 6, 2, { sub: 'p1 p5 p9 …', state: 'active' }),
          node('n2', 'database', 'Node 2', 10, 2, { sub: 'p2 p6 p10 …', state: 'active' }),
          node('n3', 'database', 'New node', 6, 6, { sub: 'takes p4, p5, p6', state: 'new' }),
        ],
        [
          edge('0-3', 'n0', 'n3', { style: 'replication', active: true, label: 'p4' }),
          edge('1-3', 'n1', 'n3', { style: 'replication', active: true, label: 'p5' }),
          edge('2-3', 'n2', 'n3', { style: 'replication', active: true, label: 'p6' }),
        ],
        [packet('0-3', { style: 'replication' }), packet('1-3', { style: 'replication', delayMs: 300 }), packet('2-3', { style: 'replication', delayMs: 600 })],
        ['replication'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Move a few keys, not all of them',
      body: [
        '`hash % N` reshuffles most keys whenever N changes. A hash ring sends each key clockwise to the next server. A joining server takes the keys in the arc just before it. When a server leaves, only its former keys move to the next server. On average, about k/n keys are remapped per change.',
        'One point per server makes a lumpy ring. Virtual nodes smooth it, and their count trades balance against metadata. Many hash-partitioned databases fix the total partition count and assign several partitions to each node.',
      ],
      facts: ['f3', 'f6', 'f8', 'f9', 'f10', 'f11', 'f12', 'f13', 'f14', 'f16', 'f17', 'f21'],
      scene: scene(
        'The basic ring again: four keys, each pointing clockwise to its server.',
        [s0(), s1(), s2(), s3(), k0(), k1(), k2(), k3()],
        basicEdges(),
        basicPackets(),
        ['async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'With hash % N, changing N remaps most keys, which causes a storm of cache misses and expensive data movement.',
      'Consistent hashing remaps only about k/n keys on average when servers are added or removed.',
    ],
    when: [
      'When servers join and leave a cache or key-value cluster and you want few keys to move.',
      'When servers differ in size: give bigger servers more virtual nodes.',
    ],
    whenNot: [
      'The plain random-boundary version can balance poorly in databases. Many systems fix the total partition count and rebalance by moving whole partitions between nodes.',
    ],
    how: [
      'Hash servers and keys onto one ring; a key belongs to the first server clockwise.',
      'Represent each server by many virtual nodes so arcs and load even out.',
      'Replicate to the first N distinct physical servers clockwise.',
    ],
    tradeoffs: [
      'More virtual nodes: smoother balance, but more metadata to store.',
      'A server joining or leaving still moves data, just much less of it.',
    ],
    facts: ['f3', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f14', 'f16', 'f17', 'f18', 'f19', 'f20', 'f21', 'f22'],
  },
  quiz: [
    {
      q: 'A cache uses hash(key) % N to select a server. It starts with four servers, then renumbers the three survivors and sets N to 3 after one fails. What happens to the keys?',
      options: [
        'Only that server’s keys move',
        'Most keys map to a different server, causing many cache misses',
        'No keys move, because the hashes are unchanged',
        'The client stops working until the server returns',
      ],
      answer: 1,
      explain: 'The hashes stay the same. Applying % 3 to the renumbered pool remaps most keys to servers that do not have them.',
      facts: ['f2', 'f3'],
    },
    {
      q: 'On a hash ring, a new server is added. Which keys move to it?',
      options: [
        'Every key on the ring',
        'Keys between the new server and the previous server going anticlockwise',
        'Keys on the server directly opposite on the ring',
        'A random half of all keys',
      ],
      answer: 1,
      explain: 'Keys in the arc just before the new server now reach it first when walking clockwise; all others stay.',
      facts: ['f9', 'f11'],
    },
    {
      q: 'What does raising the number of virtual nodes per server do?',
      options: [
        'Makes the key spread more even, at the cost of more metadata',
        'Removes the need to replicate data',
        'Makes every lookup ask all servers',
        'Stops any key from moving when a server is added',
      ],
      answer: 0,
      explain: 'More virtual nodes lower the spread of keys per server, but there is more data about virtual nodes to store.',
      facts: ['f16', 'f17'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A common way to balance keys across n cache servers is serverIndex = hash(key) % N, where N is the size of the server pool.", cite: "SDI1 p.72" },
    { id: 'f2', claim: "hash % N works well while the pool size is fixed and data is spread evenly, but when a server is added or removed the same hash gives different server indexes.", cite: "SDI1 p.73" },
    { id: 'f3', claim: "When one cache server goes offline under hash % N, most keys are redistributed, not just the offline server's keys, so most clients go to the wrong servers and cause a storm of cache misses.", cite: "SDI1 p.74" },
    { id: 'f4', claim: "With hash(key) = 123456, the key is on node 6 with 10 nodes (123456 mod 10), must move to node 3 with 11 nodes, and to node 0 with 12 nodes, which makes rebalancing excessively expensive.", cite: "DDIA pp.223–224" },
    { id: 'f5', claim: "Moving (shuffling) data between partitions is extremely expensive because it uses network bandwidth and other resources; ideally adding a partition moves only K/N keys, where K is the number of keys and N the number of partitions.", cite: "UDS p.177" },
    { id: 'f6', claim: "Consistent hashing remaps only k/n keys on average when the table is resized, where k is the number of keys and n the number of slots, while in most traditional hash tables nearly all keys are remapped.", cite: "SDI1 p.75" },
    { id: 'f7', claim: "Joining the two ends of the hash space (for SHA-1, 0 to 2^160 − 1) forms a hash ring, and servers are placed on the ring by hashing their IP or name with the same function.", cite: "SDI1 p.75" },
    { id: 'f8', claim: "Keys are hashed onto the same ring without any modulo, and a key is stored on the first server found by going clockwise from the key's position.", cite: "SDI1 pp.76–77" },
    { id: 'f9', claim: "When a server is added, only a fraction of keys move: in SDI1's example only key0 moves to the new server 4 and the other keys stay where they were.", cite: "SDI1 p.77" },
    { id: 'f10', claim: "When a server is removed, only a small fraction of keys are remapped: in SDI1's example only key1 moves, to server 2.", cite: "SDI1 p.78" },
    { id: 'f11', claim: "When a server is added, the keys that move lie between the new server and the first server found going anticlockwise from it; those keys move to the new server.", cite: "SDI1 p.82" },
    { id: 'f12', claim: "In the basic ring, partitions (the hash space between adjacent servers) cannot stay the same size as servers come and go; in SDI1's example removing s1 leaves s2 with a partition twice as large as s0's and s3's.", cite: "SDI1 p.79" },
    { id: 'f13', claim: "Keys can also be spread unevenly on the basic ring: depending on server positions, most keys can land on one server while others hold none.", cite: "SDI1 p.80" },
    { id: 'f14', claim: "Virtual nodes fix these problems: each real server appears on the ring as several virtual nodes (for example s0_0, s0_1, s0_2), so each server is responsible for several partitions; SDI1's figure uses 3, and real systems use many more.", cite: "SDI1 pp.80–81" },
    { id: 'f15', claim: "To look up a key with virtual nodes, go clockwise to the first virtual node, and the key belongs to the real server that virtual node stands for.", cite: "SDI1 p.81" },
    { id: 'f16', claim: "More virtual nodes give a more balanced distribution; in an experiment SDI1 cites, the standard deviation was about 10% of the mean with 100 virtual nodes and about 5% with 200.", cite: "SDI1 p.82" },
    { id: 'f17', claim: "More virtual nodes need more space to store data about them, so the count is a tunable trade-off.", cite: "SDI1 p.82" },
    { id: 'f18', claim: "Consistent hashing lets servers be added and removed automatically with the load, and a server's virtual-node count can be set in proportion to its capacity so bigger servers get more.", cite: "SDI1 pp.93–94" },
    { id: 'f19', claim: "For replication, walk clockwise from the key's position and choose the first N servers; with virtual nodes, skip duplicates so the N copies sit on N distinct physical servers.", cite: "SDI1 p.94" },
    { id: 'f20', claim: "DDIA warns that \"consistent hashing\" is used confusingly, that its random-boundary approach does not work very well for databases and is rarely used in practice, and suggests calling it hash partitioning.", cite: "DDIA p.218" },
    { id: 'f21', claim: "A fixed number of partitions creates many more partitions than nodes (for example 1,000 partitions on 10 nodes, about 100 each); a new node takes a few partitions from every existing node, and only whole partitions move, never key-to-partition assignments.", cite: "DDIA p.224" },
    { id: 'f22', claim: "Before version 1.2, Cassandra used consistent hashing with one big range per node; it had poor load distribution and made adding nodes hard, so it was replaced by the fixed-number-of-partitions approach.", cite: "DDIA p.226" },
    { id: 'f23', claim: "Cassandra and Riak call a partition a vnode.", cite: "DDIA p.213" },
  ],
}

export default lesson
