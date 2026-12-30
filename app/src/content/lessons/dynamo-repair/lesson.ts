import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson, Metric } from '@/content/schema/lesson'

function node(id: string, kind: DNode['kind'], label: string, x: number, y: number, options: Partial<DNode> = {}): DNode {
  return { id, kind, label, x, y, state: 'idle', ...options }
}

function edge(id: string, from: string, to: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edgeId: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge: edgeId, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const client = (options: Partial<DNode> = {}) => node('client', 'client', 'Client', 1, 4, { state: 'active', ...options })
const r1 = (options: Partial<DNode> = {}) => node('r1', 'replica', 'Replica 1', 6, 1, { sub: 'home node', ...options })
const r2 = (options: Partial<DNode> = {}) => node('r2', 'replica', 'Replica 2', 6, 4, { sub: 'home node', ...options })
const r3 = (options: Partial<DNode> = {}) => node('r3', 'replica', 'Replica 3', 6, 7, { sub: 'home node', ...options })
const n4 = (options: Partial<DNode> = {}) => node('n4', 'replica', 'Node 4', 10, 4, { sub: 'not a home node', ...options })

const quorum: Metric[] = [
  { id: 'n', label: 'Replicas (n)', value: '3', illustrative: false, facts: ['f7'] },
  { id: 'w', label: 'Write acks (w)', value: '2', illustrative: false, facts: ['f7'] },
  { id: 'r', label: 'Replicas read (r)', value: '2', illustrative: false, facts: ['f7'] },
]

const lesson: Lesson = {
  num: 39,
  slug: 'dynamo-repair',
  title: 'Dynamo repair: sloppy quorum, hinted handoff, read repair, Merkle-tree anti-entropy',
  summary: 'Leaderless replicas drift apart when nodes go down or get cut off. Four repair tools bring them back in line.',
  level: 'Advanced',
  minutes: 14,
  prereqs: ['leaderless-replication-quorums'],
  learn: [
    'Fix stale replicas during reads with read repair',
    'Explain why rarely read keys need anti-entropy',
    'Compare replicas cheaply with a Merkle tree',
    'Keep accepting writes with a sloppy quorum',
    'Return borrowed writes with hinted handoff',
  ],
  steps: [
    {
      id: 'stale-return', short: 'A replica returns', kind: 'problem', title: 'A replica comes back behind',
      body: [
        'A key lives on three home replicas. Replica 3 goes offline for a while. Meanwhile, a user updates their profile photo, and replicas 1 and 2 store version 7.',
        'Replica 3 comes back online. It never saw that write, so it still holds version 6. Any read served from it returns the old photo.',
      ],
      facts: ['f1', 'f3'],
      callouts: [], whatChanged: ['Replica 3 is back online, one version behind.'], metrics: quorum,
      scene: {
        nodes: [client(), r1({ badge: 'v7' }), r2({ badge: 'v7' }), r3({ badge: 'v6', state: 'slow' })],
        edges: [edge('w1', 'client', 'r1', { label: 'write v7' }), edge('w2', 'client', 'r2', { label: 'write v7' }), edge('w3', 'client', 'r3', { label: 'missed', style: 'error', broken: true, active: false })],
        packets: [packet('w1', 'request'), packet('w2', 'request'), packet('w3', 'request', { dropAt: 0.5 })],
        legend: ['request', 'error'],
        caption: 'The write of version 7 reaches replicas 1 and 2 but not replica 3, which still holds version 6.',
      },
    },
    {
      id: 'read-one', short: 'Read any one replica', kind: 'naive', title: 'First idea: read from whichever replica answers',
      body: [
        'A beginner might send each read to one replica and trust the answer. All three replicas look healthy now, so any of them should do.',
        'If the read lands on replica 3, the user sees version 6. Nothing in that single answer says it is stale.',
      ],
      facts: ['f1', 'f3'],
      callouts: [], whatChanged: ['Reads go to a single replica.'], metrics: [],
      scene: {
        nodes: [client({ badge: 'got v6' }), r1({ badge: 'v7', state: 'dimmed' }), r2({ badge: 'v7', state: 'dimmed' }), r3({ badge: 'v6', state: 'active' })],
        edges: [edge('read3', 'client', 'r3', { label: 'get photo' })],
        packets: [packet('read3', 'request'), packet('read3', 'response', { reverse: true, delayMs: 900 })],
        legend: ['request', 'response'],
        caption: 'The client reads only from replica 3 and receives the stale version 6.',
      },
    },
    {
      id: 'read-repair', short: 'Read repair', kind: 'technique', title: 'Read several replicas and fix the stale one',
      body: [
        'Instead, the client sends the read to several replicas in parallel. Each answer carries a version number, so the client can tell which value is newer.',
        'Replicas 1 and 2 say version 7. Replica 3 says version 6. The client returns version 7 and writes it back to replica 3. That write-back is **read repair**.',
      ],
      facts: ['f2', 'f3'],
      callouts: [{ kind: 'key-idea', body: 'The read itself finds the stale copy. The client repairs it while it is there.', facts: ['f3'] }],
      whatChanged: ['+ Parallel reads with version numbers', '+ Write-back to the stale replica'], metrics: [],
      scene: {
        nodes: [client({ badge: 'newest: v7' }), r1({ badge: 'v7' }), r2({ badge: 'v7' }), r3({ badge: 'v6 → v7', state: 'new' })],
        edges: [
          edge('q1', 'client', 'r1', { label: 'read' }),
          edge('q2', 'client', 'r2', { label: 'read' }),
          edge('q3', 'client', 'r3', { label: 'read, then repair', style: 'replication' }),
        ],
        packets: [
          packet('q1', 'request'), packet('q2', 'request'), packet('q3', 'request'),
          packet('q1', 'response', { reverse: true, delayMs: 900 }),
          packet('q2', 'response', { reverse: true, delayMs: 900 }),
          packet('q3', 'response', { reverse: true, delayMs: 900 }),
          packet('q3', 'replication', { delayMs: 1900 }),
        ],
        legend: ['request', 'response', 'replication'],
        caption: 'The client reads all three replicas, sees version 6 from replica 3, and writes version 7 back to it.',
      },
    },
    {
      id: 'cold-keys', short: 'Cold keys stay stale', kind: 'break', title: 'Read repair only fixes what gets read',
      body: [
        'Read repair runs only when the application reads a value. A popular key gets fixed quickly. A key nobody reads can stay missing on a replica for a long time.',
        'Some writes never arrive at a replica at all. That replica will not catch up by waiting. If the other copies are later lost, the data is less durable than you thought.',
      ],
      facts: ['f4', 'f5', 'f23'],
      callouts: [{ kind: 'warning', body: 'Read repair alone does not guarantee that every replica eventually converges.', facts: ['f4'] }],
      whatChanged: ['A rarely read key stays missing on replica 3.'], metrics: [],
      scene: {
        nodes: [client({ state: 'dimmed' }), r1({ badge: 'cold key: has it' }), r2({ badge: 'cold key: has it' }), r3({ badge: 'cold key: missing', state: 'failed' })],
        edges: [edge('lost', 'client', 'r3', { label: 'write never arrived', style: 'error', broken: true, active: false })],
        packets: [packet('lost', 'request', { dropAt: 0.5 })],
        legend: ['error'],
        caption: 'A rarely read key never reaches replica 3, and no read comes along to repair it.',
      },
    },
    {
      id: 'anti-entropy', short: 'Background sync', kind: 'technique', title: 'Anti-entropy: a background process compares replicas',
      body: [
        'So many stores also run an **anti-entropy** process. It runs in the background, looks for differences between replicas, and copies missing data across.',
        'It works whether or not anyone reads the key. It copies writes in no particular order, and the copy can arrive with a significant delay.',
      ],
      facts: ['f6', 'f22'],
      callouts: [{ kind: 'good-to-know', body: 'Not every system runs both tools. DDIA notes that Voldemort had no anti-entropy process.', facts: ['f26'] }],
      whatChanged: ['+ Background replica sync'], metrics: [],
      scene: {
        nodes: [r1({ badge: 'cold key: has it' }), r2({ badge: 'cold key: has it' }), r3({ badge: 'cold key: copied in', state: 'new' })],
        edges: [
          edge('ae13', 'r1', 'r3', { label: 'find and copy differences', style: 'async', bidirectional: true }),
          edge('ae12', 'r1', 'r2', { label: 'compare', style: 'async', bidirectional: true }),
        ],
        packets: [packet('ae12', 'async'), packet('ae13', 'async', { delayMs: 600 }), packet('ae13', 'replication', { delayMs: 1600 })],
        legend: ['async', 'replication'],
        caption: 'Replicas compare their data in the background, and replica 3 receives the key it was missing.',
      },
    },
    {
      id: 'merkle', short: 'Merkle tree compare', kind: 'technique', title: 'Compare hash trees, not every key',
      body: [
        'Comparing every key between two replicas would move a lot of data. A **Merkle tree** avoids that. Split the key space into buckets. Hash the keys and their stored contents, combine those hashes into one per bucket, then hash upward until one root hash remains.',
        'Two replicas compare root hashes first. Equal roots mean the same data. If the roots differ, they compare the children and walk down to the buckets that differ. Only those buckets are synced.',
        'So the data sent is proportional to the differences, not to the size of the data set. SDI1 gives one possible setup: one million buckets for one billion keys, so 1,000 keys per bucket.',
      ],
      facts: ['f16', 'f17', 'f18', 'f19', 'f20', 'f21'],
      callouts: [], whatChanged: ['+ Merkle tree per replica'],
      metrics: [{ id: 'bucket', label: 'Keys per bucket', value: '1,000', illustrative: false, facts: ['f21'] }],
      scene: {
        nodes: [
          node('ra', 'replica', 'Replica 1', 2, 6, { state: 'active' }),
          node('rb', 'replica', 'Replica 3', 10, 6, { state: 'active' }),
          node('root', 'note', 'Root hashes differ', 6, 1, { sub: 'walk down the tree' }),
          node('bucket', 'note', 'One bucket differs', 6, 4, { sub: 'sync only this bucket' }),
        ],
        edges: [
          edge('cmp', 'ra', 'rb', { label: 'compare hashes', style: 'async', bidirectional: true }),
          edge('sync', 'ra', 'bucket', { label: 'send bucket', style: 'replication' }),
          edge('sync2', 'bucket', 'rb', { style: 'replication' }),
        ],
        packets: [packet('cmp', 'async'), packet('sync', 'replication', { delayMs: 1000 }), packet('sync2', 'replication', { delayMs: 1900 })],
        legend: ['async', 'replication'],
        caption: 'Two replicas compare Merkle tree hashes and send only the bucket whose hash differs.',
      },
    },
    {
      id: 'cut-off', short: 'Cut off from quorum', kind: 'break', title: 'A network cut blocks quorum writes',
      body: [
        'Now consider an illustrative network cut. With n = 3 and w = 2, a write needs two home replicas to confirm it. A network interruption cuts the client off from replicas 2 and 3.',
        'Those replicas are alive, but to this client they might as well be dead. Only one home replica is reachable, so a strict quorum blocks the write.',
      ],
      facts: ['f7', 'f8', 'f14'],
      callouts: [], whatChanged: ['The client can reach only one home replica.'], metrics: quorum,
      scene: {
        nodes: [client({ badge: 'write blocked', state: 'failed' }), r1({ badge: 'ack' }), r2({ state: 'dimmed' }), r3({ state: 'dimmed' }), n4({ state: 'idle' })],
        edges: [
          edge('ok1', 'client', 'r1', { label: 'write' }),
          edge('cut2', 'client', 'r2', { style: 'error', broken: true, active: false }),
          edge('cut3', 'client', 'r3', { style: 'error', broken: true, active: false }),
        ],
        packets: [packet('ok1', 'request'), packet('cut2', 'request', { dropAt: 0.4 }), packet('cut3', 'request', { dropAt: 0.4 })],
        legend: ['request', 'error'],
        caption: 'The client reaches replica 1 but its writes to replicas 2 and 3 are lost in the network cut.',
      },
    },
    {
      id: 'sloppy', short: 'Sloppy quorum', kind: 'technique', title: 'Sloppy quorum: borrow a reachable node',
      body: [
        'The database has two choices: return errors, or accept the write on reachable nodes that are not home nodes for this key.',
        'A **sloppy quorum** takes the second path. It still needs w = 2 acknowledgements, but node 4 can count as one of them. The client writes to replica 1 and node 4, and the write succeeds.',
        'In SDI1’s version, the system picks the first W healthy servers on the hash ring and skips the offline ones.',
      ],
      facts: ['f7', 'f9', 'f10', 'f11', 'f13', 'f14'],
      callouts: [{ kind: 'key-idea', body: 'As long as any w nodes are up, writes keep working.', facts: ['f13'] }],
      whatChanged: ['+ Node 4 holds the write temporarily'], metrics: quorum,
      scene: {
        nodes: [client({ badge: 'write ok' }), r1({ badge: 'ack' }), r2({ state: 'dimmed' }), r3({ state: 'dimmed' }), n4({ badge: 'ack + hint for R3', state: 'new' })],
        edges: [
          edge('ok1', 'client', 'r1', { label: 'write' }),
          edge('cut2', 'client', 'r2', { style: 'error', broken: true, active: false }),
          edge('cut3', 'client', 'r3', { style: 'error', broken: true, active: false }),
          edge('borrow', 'client', 'n4', { label: 'write (stand-in)' }),
        ],
        packets: [packet('ok1', 'request'), packet('borrow', 'request'), packet('ok1', 'response', { reverse: true, delayMs: 900 }), packet('borrow', 'response', { reverse: true, delayMs: 900 })],
        legend: ['request', 'response', 'error'],
        caption: 'The write is acknowledged by replica 1 and by node 4, which stands in for an unreachable home replica.',
      },
    },
    {
      id: 'handoff', short: 'Hinted handoff', kind: 'technique', title: 'Hinted handoff: give the write back',
      body: [
        'Node 4 accepted the write on behalf of replica 3. When the network heals, node 4 sends that write on to replica 3, its home node. This is **hinted handoff**.',
        'SDI1 tells the same story with servers s2 and s3: s3 handles s2’s reads and writes while s2 is down, then hands the data back when s2 returns.',
      ],
      facts: ['f11', 'f15'],
      callouts: [{ kind: 'good-to-know', body: 'Hinted handoff covers temporary failures. After a permanent replica loss, anti-entropy keeps the available replicas in sync.', facts: ['f16'] }],
      whatChanged: ['Node 4 hands the write to replica 3.'], metrics: [],
      scene: {
        nodes: [client({ state: 'dimmed' }), r1({ badge: 'has write' }), r2(), r3({ badge: 'received', state: 'new' }), n4({ badge: 'hint delivered' })],
        edges: [edge('hand', 'n4', 'r3', { label: 'hinted handoff', style: 'replication' })],
        packets: [packet('hand', 'replication')],
        legend: ['replication'],
        caption: 'After the network heals, node 4 forwards the write it held to its home node, replica 3.',
      },
    },
    {
      id: 'tradeoff', short: 'What you give up', kind: 'tradeoff', title: 'Sloppy is not a real quorum',
      body: [
        'A sloppy quorum promises durability: the write sits on w nodes somewhere. It does not promise fresh reads. Even with w + r > n, a read of r home nodes can miss the latest value while it still sits on node 4, until hinted handoff completes.',
        'Repairs can also surface conflicts. Concurrent writes may meet during read repair or hinted handoff and must be resolved.',
        'DDIA reports that sloppy quorums were optional in common Dynamo implementations. It lists Riak as enabling them by default and Cassandra and Voldemort as disabling them by default.',
      ],
      facts: ['f12', 'f24', 'f25'],
      callouts: [{ kind: 'warning', body: 'During handoff, w + r > n no longer guarantees you read the newest value.', facts: ['f12'] }],
      whatChanged: [], metrics: [],
      scene: {
        nodes: [client({ badge: 'got old value' }), r1({ state: 'dimmed' }), r2({ badge: 'old', state: 'active' }), r3({ badge: 'old', state: 'active' }), n4({ badge: 'newest (not yet handed off)', state: 'slow' })],
        edges: [edge('rd2', 'client', 'r2', { label: 'read' }), edge('rd3', 'client', 'r3', { label: 'read' })],
        packets: [packet('rd2', 'request'), packet('rd3', 'request'), packet('rd2', 'response', { reverse: true, delayMs: 900 }), packet('rd3', 'response', { reverse: true, delayMs: 900 })],
        legend: ['request', 'response'],
        caption: 'A read of two home replicas misses the newest value, which is still waiting on node 4.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Four tools, four failure shapes',
      body: [
        '**Read repair** fixes stale copies of keys that get read. **Anti-entropy** with **Merkle trees** finds and copies the rest in the background, moving only the buckets that differ.',
        '**Sloppy quorum** keeps writes working when home nodes are unreachable. **Hinted handoff** returns those writes home afterward.',
      ],
      facts: ['f3', 'f6', 'f10', 'f11', 'f19'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [client(), r1({ badge: 'in sync' }), r2({ badge: 'in sync' }), r3({ badge: 'in sync' }), n4({ state: 'dimmed' })],
        edges: [
          edge('q1', 'client', 'r1', { label: 'read repair' }),
          edge('ae', 'r2', 'r3', { label: 'anti-entropy', style: 'async', bidirectional: true }),
          edge('hand', 'n4', 'r3', { label: 'hinted handoff', style: 'replication', active: false }),
        ],
        packets: [packet('q1', 'request'), packet('ae', 'async', { delayMs: 500 })],
        legend: ['request', 'async', 'replication'],
        caption: 'All three home replicas are back in sync, with each repair path shown.',
      },
    },
  ],
  wwh: {
    why: [
      'In a leaderless store, replicas miss writes when they are down or cut off. Every write still has to reach every replica eventually.',
      'Strict quorums block writes when too few home nodes are reachable.',
    ],
    when: [
      'Use read repair for values that are read often.',
      'Add anti-entropy so rarely read values do not stay missing on some replicas.',
      'Use a sloppy quorum when write availability matters more than always reading the newest value.',
    ],
    whenNot: [
      'Skip sloppy quorums if a client must read the latest value whenever w + r > n.',
    ],
    how: [
      'Read from several replicas, compare version numbers, and write the newest value back to stale ones.',
      'Build a Merkle tree over key buckets on each replica; compare roots, then walk down to the buckets that differ and sync only those.',
      'Accept writes on the first healthy nodes, keep a hint, and hand the writes to the home node when it returns.',
    ],
    tradeoffs: [
      'Anti-entropy copies data in no particular order and can lag significantly.',
      'A sloppy quorum guarantees the write is stored on w nodes, not that a read will see it before handoff.',
      'Read repair and hinted handoff can surface conflicting concurrent writes.',
    ],
    facts: ['f1', 'f27', 'f2', 'f3', 'f4', 'f5', 'f6', 'f8', 'f9', 'f10', 'f11', 'f12', 'f13', 'f14', 'f18', 'f19', 'f20', 'f25'],
  },
  quiz: [
    {
      q: 'Why is read repair not enough on its own?',
      options: [
        'It only runs when a value is read, so rarely read values can stay missing',
        'It needs a single leader to choose the newest value',
        'It deletes the stale replica instead of updating it',
      ],
      answer: 0,
      explain: 'Read repair happens during reads. A value nobody reads can stay missing unless another mechanism, such as background anti-entropy, repairs it.',
      facts: ['f5'],
    },
    {
      q: 'Two replicas have different Merkle root hashes. What do they do next?',
      options: [
        'Copy every key from one replica to the other',
        'Compare child hashes and walk down to the buckets that differ, then sync only those',
        'Declare one replica dead and rebuild it',
      ],
      answer: 1,
      explain: 'Different roots mean some data differs. Walking down the tree finds the out-of-sync buckets, so only they are synced.',
      facts: ['f19'],
    },
    {
      q: 'A sloppy quorum accepted a write on a stand-in node. Before hinted handoff finishes, what can a read of r home nodes return?',
      options: [
        'Always the newest value, because w + r > n',
        'An error, because sloppy quorums block reads',
        'An older value, because the newest one may still be outside the home nodes',
      ],
      answer: 2,
      explain: 'The latest write may sit on nodes outside n. Until hinted handoff completes, a read of r home nodes may not see it.',
      facts: ['f12'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A replica that comes back online after an outage is missing the writes made while it was down, so reading from it can return stale values.", cite: "DDIA p.194" },
    { id: 'f2', claim: "In a Dynamo-style store the client sends a read to several replicas in parallel, may get different answers, and uses a version number to decide which value is newer.", cite: "DDIA p.194" },
    { id: 'f3', claim: "Read repair: when a parallel read shows that one replica returned an older version, the client writes the newer value back to that replica; in DDIA's example (a user's profile picture URL) replica 3 returns version 6 while replicas 1 and 2 return version 7.", cite: "DDIA p.194" },
    { id: 'f4', claim: "Read repair works well for values that are read frequently, but on its own it does not guarantee that all replicas eventually converge.", cite: "UDS pp.122–123" },
    { id: 'f5', claim: "Without an anti-entropy process, values that are rarely read may be missing from some replicas and have reduced durability, because read repair runs only when the application reads a value.", cite: "DDIA p.195" },
    { id: 'f6', claim: "An anti-entropy process runs in the background, looks for differences between replicas and copies missing data; it copies writes in no particular order, and there may be a significant delay before data is copied.", cite: "DDIA p.195" },
    { id: 'f7', claim: "In a strict quorum over n home replicas, if w + r > n, the r read responders include at least one of the w replicas that acknowledged the write. DDIA's example uses n = 3, w = 2, r = 2.", cite: "DDIA pp.195, 199" },
    { id: 'f8', claim: "A network interruption can cut a client off from many database nodes; the nodes are alive, but to that client they might as well be dead, and fewer than w or r reachable nodes may remain.", cite: "DDIA p.199" },
    { id: 'f9', claim: "When a quorum cannot be reached, designers choose between returning errors and accepting writes on reachable nodes that are not among the n nodes where the value usually lives.", cite: "DDIA p.199" },
    { id: 'f10', claim: "A sloppy quorum still requires w and r successful responses, but they may come from nodes outside the value's n designated \"home\" nodes.", cite: "DDIA p.199" },
    { id: 'f11', claim: "Hinted handoff: once the network interruption is fixed, writes that a node accepted temporarily on behalf of another node are sent on to the appropriate home nodes.", cite: "DDIA p.199" },
    { id: 'f12', claim: "With a sloppy quorum, even when w + r > n a read of r nodes is not sure to see the latest value, because it may sit on nodes outside n until hinted handoff has completed; it only assures durability, meaning the data is stored on w nodes somewhere.", cite: "DDIA pp.199–200" },
    { id: 'f13', claim: "Sloppy quorums increase write availability: as long as any w nodes are available, the database can accept writes.", cite: "DDIA p.199" },
    { id: 'f14', claim: "In the strict quorum approach, reads and writes can be blocked after a failure; a sloppy quorum instead uses the first W healthy servers for writes and the first R healthy servers for reads on the hash ring, ignoring offline servers.", cite: "SDI1 p.101" },
    { id: 'f15', claim: "In SDI1's example, while server s2 is unavailable, server s3 handles its reads and writes temporarily, and hands the data back to s2 when s2 comes back online.", cite: "SDI1 p.101" },
    { id: 'f16', claim: "Hinted handoff is for temporary failures; for a replica that is permanently unavailable, an anti-entropy protocol compares data on replicas and updates each one to the newest version, using a Merkle tree to detect differences and transfer less data.", cite: "SDI1 p.102" },
    { id: 'f17', claim: "In a Merkle tree, every non-leaf node is labelled with the hash of its children's labels or values.", cite: "SDI1 p.102" },
    { id: 'f18', claim: "SDI1 builds a Merkle tree with four buckets for keys 1–12 and hashes upward from the buckets to one root. Its example detects a missing key. To detect a different value under an existing key, the hashes must also cover the stored contents.", cite: "SDI1 pp.102–103; UDS p.123" },
    { id: 'f19', claim: "To compare two Merkle trees, compare the root hashes first; equal roots mean the same data, otherwise compare the child hashes and walk down to find the out-of-sync buckets and sync only those.", cite: "SDI1 p.103" },
    { id: 'f20', claim: "With Merkle trees, the data that must be synchronized is proportional to the differences between two replicas, not to how much data they hold.", cite: "SDI1 p.103" },
    { id: 'f21', claim: "A possible real-world configuration is one million buckets for one billion keys, so each bucket holds 1,000 keys.", cite: "SDI1 p.103" },
    { id: 'f22', claim: "Replica synchronization runs continuously in the background on every replica and periodically talks to other replicas; replicas can exchange Merkle tree hashes using a gossip protocol.", cite: "UDS p.123" },
    { id: 'f23', claim: "A write sent to a replica might never arrive, in which case that replica will not converge however long it waits.", cite: "UDS p.122" },
    { id: 'f24', claim: "Sloppy quorums are optional in common Dynamo implementations: Riak enables them by default, while Cassandra and Voldemort disable them by default.", cite: "DDIA p.200" },
    { id: 'f25', claim: "In Dynamo-style databases, write conflicts can also arise during read repair or hinted handoff.", cite: "DDIA p.200" },
    { id: 'f26', claim: "Not every system implements both read repair and anti-entropy; DDIA notes Voldemort had no anti-entropy process.", cite: "DDIA p.195" },
    { id: 'f27', claim: "The replication scheme should ensure that eventually all the data is copied to every replica, including a node that comes back after being unavailable.", cite: "DDIA p.194" },
  ],
}

export default lesson
