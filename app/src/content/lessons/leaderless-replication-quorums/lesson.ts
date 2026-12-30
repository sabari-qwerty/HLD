import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

function node(id: string, kind: DNode['kind'], label: string, x: number, y: number, options: Partial<DNode> = {}): DNode {
  return { id, kind, label, x, y, state: 'idle', ...options }
}

function edge(id: string, from: string, to: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edge: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

// The DDIA Figure 5-10 scenario: user 1234 updates a profile picture URL on three replicas.
const writer = node('writer', 'user', 'User 1234', 1, 4, { state: 'active' })
const reader = node('reader', 'user', 'User 2345', 1, 4, { state: 'active' })
const r1 = node('r1', 'replica', 'Replica 1', 8, 1)
const r2 = node('r2', 'replica', 'Replica 2', 8, 4)
const r3 = node('r3', 'replica', 'Replica 3', 8, 7)

const lesson: Lesson = {
  num: 38,
  slug: 'leaderless-replication-quorums',
  title: 'Leaderless replication & quorums (N/R/W) and their limits',
  summary: 'Send every write and read to several replicas, wait for enough of them, and learn where the w + r > n rule stops protecting you.',
  level: 'Intermediate',
  minutes: 14,
  prereqs: ['multi-leader-replication', 'replication-lag'],
  learn: [
    'Write to replicas with no leader',
    'Catch stale replicas with read repair',
    'Use w + r > n to choose quorum sizes',
    'Tune n, w, r for latency and failures',
    'Name the cases where quorums still fail',
  ],
  steps: [
    {
      id: 'node-down', short: 'A replica is down', kind: 'problem', title: 'A write arrives while a replica is rebooting',
      body: [
        'Your data lives on three replicas. Replica 3 is rebooting. User 1234 wants to change their profile picture right now.',
        'With a leader, you might need a failover before writes can continue. A **leaderless** database has no leader, so there is nothing to fail over. Any replica can take writes straight from clients.',
      ],
      facts: ['f1', 'f3', 'f4'],
      callouts: [{ kind: 'good-to-know', title: 'Dynamo-style', body: 'Amazon\'s Dynamo brought this design back. Riak, Cassandra and Voldemort follow it.', facts: ['f1'] }],
      whatChanged: [], metrics: [],
      scene: {
        nodes: [{ ...writer, badge: 'new picture' }, r1, r2, { ...r3, state: 'failed', sub: 'rebooting' }],
        edges: [],
        packets: [],
        legend: [],
        caption: 'Three replicas hold the data. Replica 3 is offline while user 1234 wants to write.',
      },
    },
    {
      id: 'write-all', short: 'Write to all three', kind: 'naive', title: 'Send the write everywhere and wait for two',
      body: [
        'The client sends the write to all three replicas at once. Replicas 1 and 2 reply **ok**. Replica 3 misses it.',
        'Two out of three is enough, so the write counts as a success. The client simply ignores the replica that missed it.',
      ],
      facts: ['f2', 'f4', 'f7'],
      callouts: [], whatChanged: ['Writes go to every replica in parallel.'],
      metrics: [{ id: 'acks', label: 'Write acks', value: '2 of 3', illustrative: false, facts: ['f4'] }],
      scene: {
        nodes: [writer, { ...r1, state: 'active', badge: 'v7 me-new.jpg' }, { ...r2, state: 'active', badge: 'v7 me-new.jpg' }, { ...r3, state: 'failed', badge: 'missed it' }],
        edges: [
          edge('w-r1', 'writer', 'r1', { label: 'set picture' }),
          edge('w-r2', 'writer', 'r2', { label: 'set picture' }),
          edge('w-r3', 'writer', 'r3', { style: 'error', broken: true }),
        ],
        packets: [
          packet('w-r1', 'request'), packet('w-r2', 'request'), packet('w-r3', 'error', { dropAt: 0.6 }),
          packet('w-r1', 'response', { reverse: true, delayMs: 900 }), packet('w-r2', 'response', { reverse: true, delayMs: 900 }),
        ],
        legend: ['request', 'response', 'error'],
        caption: 'The write reaches replicas 1 and 2, which store version 7 and reply ok. Replica 3 is offline and misses it.',
      },
    },
    {
      id: 'stale-read', short: 'Read the stale one', kind: 'break', title: 'Reading one replica can return old data',
      body: [
        'Replica 3 comes back online. It never got the new picture, so it still holds version 6.',
        'If a reader asks only replica 3, they get the **old** picture. Nothing in that one answer says it is stale.',
      ],
      facts: ['f4', 'f5', 'f7'],
      callouts: [], whatChanged: ['Replica 3 is back but still on version 6.'], metrics: [],
      scene: {
        nodes: [reader, { ...r1, badge: 'v7' }, { ...r2, badge: 'v7' }, { ...r3, state: 'slow', badge: 'v6 me-old.jpg' }],
        edges: [edge('rd-r3', 'reader', 'r3', { label: 'get picture' })],
        packets: [packet('rd-r3', 'request'), packet('rd-r3', 'response', { reverse: true, delayMs: 900 })],
        legend: ['request', 'response'],
        caption: 'The reader asks only replica 3, which returns the old version 6 picture.',
      },
    },
    {
      id: 'read-several', short: 'Read several, repair', kind: 'technique', title: 'Read from several replicas and fix the stale one',
      body: [
        'Send reads to several replicas at once too. User 2345 gets version 7 from replicas 1 and 2 and version 6 from replica 3. The version number shows which value is newer.',
        'The client then writes version 7 back to replica 3. This is **read repair**. It works well for values that are read often.',
      ],
      facts: ['f6', 'f7'],
      callouts: [{
        kind: 'good-to-know', title: 'Anti-entropy',
        body: 'Some stores also run a background process that copies missing data between replicas. Without one, rarely read values can stay missing on some replicas.',
        facts: ['f8'],
      }],
      whatChanged: ['+ Parallel reads', '+ Read repair writes back the newer value'],
      metrics: [],
      scene: {
        nodes: [reader, { ...r1, badge: 'v7' }, { ...r2, badge: 'v7' }, { ...r3, state: 'new', badge: 'v6 → v7' }],
        edges: [
          edge('rd-r1', 'reader', 'r1', { label: 'get' }),
          edge('rd-r2', 'reader', 'r2', { label: 'get' }),
          edge('rd-r3', 'reader', 'r3', { label: 'get, then repair' }),
        ],
        packets: [
          packet('rd-r1', 'request'), packet('rd-r2', 'request'), packet('rd-r3', 'request'),
          packet('rd-r1', 'response', { reverse: true, delayMs: 900 }),
          packet('rd-r2', 'response', { reverse: true, delayMs: 900 }),
          packet('rd-r3', 'response', { reverse: true, delayMs: 900 }),
          packet('rd-r3', 'request', { delayMs: 1800 }),
        ],
        legend: ['request', 'response'],
        caption: 'The reader queries all three replicas, sees version 6 on replica 3, and writes version 7 back to it.',
      },
    },
    {
      id: 'quorum-rule', short: 'w + r > n', kind: 'technique', title: 'Make the read set and write set overlap',
      body: [
        'Name the numbers. **n** replicas hold the value. A write must be confirmed by **w** of them. A read must receive successful replies from at least **r** of them.',
        'For strict quorums drawn from the same n replicas, **w + r > n** guarantees that the successful write and read sets overlap. Here n = 3, w = 2, r = 2, so 2 + 2 > 3.',
      ],
      facts: ['f9'],
      callouts: [{ kind: 'key-idea', body: 'Think of w and r as the minimum number of votes a write or read needs to count.', facts: ['f9'] }],
      whatChanged: [],
      metrics: [
        { id: 'n', label: 'n (replicas)', value: '3', illustrative: false, facts: ['f9'] },
        { id: 'w', label: 'w (write acks)', value: '2', illustrative: false, facts: ['f9'] },
        { id: 'r', label: 'r (read replies)', value: '2', illustrative: false, facts: ['f9'] },
      ],
      scene: {
        nodes: [
          node('client', 'client', 'Client', 1, 4, { state: 'active' }),
          { ...r1, state: 'active', badge: 'written' },
          { ...r2, state: 'active', badge: 'written + read' },
          { ...r3, badge: 'read' },
        ],
        edges: [
          edge('c-r1', 'client', 'r1', { label: 'write' }),
          edge('c-r2', 'client', 'r2', { label: 'write + read', bidirectional: true }),
          edge('c-r3', 'client', 'r3', { style: 'response', label: 'read' }),
        ],
        packets: [packet('c-r1', 'request'), packet('c-r2', 'request'), packet('c-r2', 'response', { reverse: true, delayMs: 900 }), packet('c-r3', 'response', { reverse: true, delayMs: 900 })],
        legend: ['request', 'response'],
        caption: 'In this illustrative run, replicas 1 and 2 acknowledge the write, and replicas 2 and 3 answer the read. Replica 2 is in both sets and returns the new value.',
      },
    },
    {
      id: 'tune', short: 'Tune n, w and r', kind: 'tradeoff', title: 'Choose n, w and r for your workload',
      body: [
        'A common choice is an odd n, usually 3 or 5, with w = r = (n + 1) / 2 rounded up. n = 3 with w = r = 2 survives one unavailable node. n = 5 with w = r = 3 survives two.',
        'A read-heavy app might pick w = n and r = 1. Reads get faster, but a single failed node then makes every write fail.',
        'Requests normally go to all n replicas. A write needs w successful acknowledgments, and a read needs r successful replies. The operation returns an error if it cannot get enough successful responses.',
      ],
      facts: ['f10', 'f11', 'f12'],
      callouts: [], whatChanged: ['n = 5, w = 3, r = 3'],
      metrics: [
        { id: 'n', label: 'n (replicas)', value: '5', illustrative: false, facts: ['f11'] },
        { id: 'wr', label: 'w = r', value: '3', illustrative: false, facts: ['f11'] },
        { id: 'down', label: 'Nodes it survives', value: '2', illustrative: false, facts: ['f11'] },
      ],
      scene: {
        nodes: [
          node('client', 'client', 'Client', 1, 4, { state: 'active' }),
          node('a', 'replica', 'Replica 1', 7, 0, { state: 'active' }),
          node('b', 'replica', 'Replica 2', 10, 2, { state: 'active' }),
          node('c', 'replica', 'Replica 3', 7, 4, { state: 'active' }),
          node('d', 'replica', 'Replica 4', 10, 6, { state: 'failed', sub: 'down' }),
          node('e', 'replica', 'Replica 5', 7, 8, { state: 'failed', sub: 'down' }),
        ],
        edges: [
          edge('c-a', 'client', 'a'), edge('c-b', 'client', 'b'), edge('c-c', 'client', 'c'),
          edge('c-d', 'client', 'd', { style: 'error', broken: true }),
          edge('c-e', 'client', 'e', { style: 'error', broken: true }),
        ],
        packets: [
          packet('c-a', 'request'), packet('c-b', 'request'), packet('c-c', 'request'),
          packet('c-d', 'error', { dropAt: 0.6 }), packet('c-e', 'error', { dropAt: 0.6 }),
        ],
        legend: ['request', 'error'],
        caption: 'With five replicas and w = r = 3, any two can be down and the remaining three can still form a quorum. This illustration uses replicas 4 and 5 as the unavailable pair.',
      },
    },
    {
      id: 'smaller-quorums', short: 'Smaller quorums', kind: 'tradeoff', title: 'Trade freshness for speed with w + r ≤ n',
      body: [
        'You can also pick smaller numbers, so that w + r ≤ n. Then a read may miss every replica that has the latest value, so stale reads become more likely.',
        'In return you get lower latency and higher availability. The database keeps working until fewer than w or r replicas can be reached.',
      ],
      facts: ['f13', 'f19'],
      callouts: [], whatChanged: ['w = 1, r = 1 in this illustrative run'],
      metrics: [
        { id: 'w', label: 'w', value: '1', illustrative: true, facts: [] },
        { id: 'r', label: 'r', value: '1', illustrative: true, facts: [] },
      ],
      scene: {
        nodes: [
          node('client', 'client', 'Client', 1, 4, { state: 'active' }),
          { ...r1, state: 'active', badge: 'has new value' },
          r2,
          { ...r3, state: 'slow', badge: 'read here: stale' },
        ],
        edges: [
          edge('c-r1', 'client', 'r1', { label: 'write acknowledged, w = 1' }),
          edge('c-r3', 'client', 'r3', { style: 'response', label: 'read reply, r = 1' }),
        ],
        packets: [packet('c-r1', 'request'), packet('c-r3', 'response', { reverse: true, delayMs: 900 })],
        legend: ['request', 'response'],
        caption: 'In this illustrative run, requests go to all three replicas. Replica 1 supplies the first successful write acknowledgment, and replica 3 supplies the first successful read reply. The read returns replica 3’s stale value.',
      },
    },
    {
      id: 'race', short: 'Quorum, still stale', kind: 'break', title: 'w + r > n and a read still goes back in time',
      body: [
        'x starts at 0. A writer sends x = 1 to all three replicas (n = 3, w = 3). Both reads finish while the write is still in progress and only replica 3 has the new value.',
        'Reader A asks two replicas and sees 1 on one of them. Reader B starts **after** A finishes, asks a different pair of replicas, and gets 0 from both. The quorum rule held, yet B saw older data than A.',
      ],
      facts: ['f20', 'f22'],
      callouts: [{
        kind: 'warning',
        body: 'Quorums alone do not guarantee linearizability in a Dynamo-style system.',
        facts: ['f21'],
      }],
      whatChanged: [],
      metrics: [
        { id: 'w', label: 'w', value: '3', illustrative: false, facts: ['f20'] },
        { id: 'r', label: 'r', value: '2', illustrative: false, facts: ['f20'] },
      ],
      scene: {
        nodes: [
          node('readerA', 'client', 'Reader A', 1, 1, { state: 'active', badge: 'sees 1' }),
          node('readerB', 'client', 'Reader B', 1, 7, { state: 'active', badge: 'later, sees 0' }),
          { ...r1, badge: 'x = 0' },
          { ...r2, badge: 'x = 0' },
          { ...r3, state: 'new', badge: 'x = 1' },
        ],
        edges: [
          edge('a-r3', 'readerA', 'r3', { style: 'response', label: 'x = 1' }),
          edge('a-r2', 'readerA', 'r2', { style: 'response', label: 'x = 0' }),
          edge('b-r1', 'readerB', 'r1', { style: 'response', label: 'x = 0' }),
          edge('b-r2', 'readerB', 'r2', { style: 'response', label: 'x = 0' }),
        ],
        packets: [
          packet('a-r3', 'response', { reverse: true }), packet('a-r2', 'response', { reverse: true }),
          packet('b-r1', 'response', { reverse: true, delayMs: 1200 }), packet('b-r2', 'response', { reverse: true, delayMs: 1200 }),
        ],
        legend: ['response'],
        caption: 'Reader A receives x = 1 from replica 3 and x = 0 from replica 2. After A finishes, reader B receives x = 0 from replicas 1 and 2. Both reads reach quorum before the write finishes.',
      },
    },
    {
      id: 'edge-cases', short: 'More edge cases', kind: 'tradeoff', title: 'The rule is a probability dial, not a promise',
      body: [
        'Other cases can yield stale or unexpected values even when the configured quorums overlap. Two concurrent writes leave no clear winner, and last write wins can lose one to clock skew. A write that reached fewer than w replicas (say, because disks were full) is reported as failed but is not rolled back, so later reads may still see it. A replica restored from an old copy can push the new value below w copies.',
        'So treat w and r as a way to make stale reads less likely, not as a guarantee. Read-your-writes and monotonic reads are usually not provided either.',
      ],
      facts: ['f14', 'f15', 'f16', 'f17', 'f18'],
      callouts: [{ kind: 'anti-pattern', body: 'Choosing w + r > n and assuming every read now returns the latest write.', facts: ['f14', 'f17'] }],
      whatChanged: [], metrics: [],
      scene: {
        nodes: [
          node('client', 'client', 'Client', 1, 4, { state: 'active', badge: 'write reported failed' }),
          { ...r1, state: 'active', badge: 'kept the write' },
          { ...r2, state: 'failed', badge: 'disk full' },
          { ...r3, state: 'failed', badge: 'disk full' },
        ],
        edges: [
          edge('c-r1', 'client', 'r1', { label: 'ok' }),
          edge('c-r2', 'client', 'r2', { style: 'error', broken: true }),
          edge('c-r3', 'client', 'r3', { style: 'error', broken: true }),
        ],
        packets: [packet('c-r1', 'request'), packet('c-r2', 'error', { dropAt: 0.7 }), packet('c-r3', 'error', { dropAt: 0.7 })],
        legend: ['request', 'error'],
        caption: 'Illustrative run with w = 2: a write succeeds only on replica 1, so it is reported as failed, yet replica 1 keeps it and later reads may return it.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Overlap the quorums, but don\'t trust them blindly',
      body: [
        'Leaderless databases normally send writes and reads to all n designated replicas and wait for w successful write acknowledgments or r successful read replies. If enough replicas respond, operations can continue without failover. Read repair updates stale replicas, and some stores also use a background anti-entropy process.',
        'Strict quorums overlap when w + r > n. Concurrency, failed writes, and timing can still yield stale or unexpected results. Use leaderless quorums where occasional stale reads are acceptable.',
      ],
      facts: ['f7', 'f8', 'f9', 'f12', 'f14', 'f15', 'f17', 'f19', 'f20'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [{ ...writer, y: 2 }, { ...reader, y: 6 }, { ...r1, badge: 'v7' }, { ...r2, badge: 'v7' }, { ...r3, badge: 'v7' }],
        edges: [
          edge('w-r1', 'writer', 'r1', { label: 'quorum' }),
          edge('w-r2', 'writer', 'r2', { label: 'quorum' }),
          edge('w-r3', 'reader', 'r3', { label: 'read repair' }),
        ],
        packets: [packet('w-r1', 'request'), packet('w-r2', 'request'), packet('w-r3', 'request', { delayMs: 600 })],
        legend: ['request'],
        caption: 'All three replicas end up with version 7 after quorum writes and read repair.',
      },
    },
  ],
  wwh: {
    why: [
      'Writes and reads can continue without failover while individual replicas are down or slow, provided enough replicas respond successfully.',
    ],
    when: [
      'High-availability, low-latency workloads that can tolerate occasional stale reads.',
    ],
    whenNot: [
      'When you need linearizability, read-your-writes or monotonic reads; these usually need transactions or consensus.',
    ],
    how: [
      'Normally send each write and read to all n designated replicas. Wait for w successful write acknowledgments or r successful read replies.',
      'For strict quorums, choose w + r > n so the successful read and write sets overlap. Use version numbers to compare returned values.',
      'Repair stale replicas with read repair and, where available, an anti-entropy process.',
    ],
    tradeoffs: [
      'Larger w or r can reduce stale reads, but operations need more replicas to respond. In a strict quorum with w = n, one unavailable replica blocks all writes.',
      'w + r ≤ n gives lower latency and higher availability but more stale reads.',
      'Even with w + r > n, concurrent writes, partial failures and timing can return stale values.',
    ],
    facts: ['f3', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12', 'f13', 'f14', 'f15', 'f17', 'f18', 'f19', 'f20', 'f21'],
  },
  quiz: [
    {
      q: 'For strict quorums on the same three replicas, which setting guarantees that the successful read and write sets overlap?',
      options: ['w = 1, r = 1', 'w = 2, r = 1', 'w = 2, r = 2'],
      answer: 2,
      explain: 'For sets drawn from the same n replicas, w + r > n guarantees overlap. Only 2 + 2 = 4 is greater than 3.',
      facts: ['f9'],
    },
    {
      q: 'A read-heavy workload uses n = 3, w = 3, r = 1. What happens when one replica fails?',
      options: ['Reads start failing', 'All writes fail', 'Nothing changes'],
      answer: 1,
      explain: 'Every write needs all three replicas to acknowledge, so a single failed node makes all writes fail.',
      facts: ['f10'],
    },
    {
      q: 'With n = 3, w = 3, r = 2, reader A finishes and returns the new value. Reader B then starts and returns the old value. Both reads got two successful replies while the write was still in progress. What does this show?',
      options: ['The quorum condition was violated', 'w + r > n does not make the system linearizable', 'Reader B must have used r = 1'],
      answer: 1,
      explain: '3 + 2 > 3 holds, yet a concurrent write let B read older data than A. Quorums alone do not give linearizability.',
      facts: ['f20', 'f21'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Leaderless systems drop the leader and let any replica accept writes directly from clients; Amazon's Dynamo revived the idea, and Riak, Cassandra and Voldemort are open-source Dynamo-style datastores.", cite: "DDIA p.193" },
    { id: 'f2', claim: "In some leaderless implementations the client sends writes to several replicas itself, in others a coordinator node does it, but unlike a leader the coordinator does not enforce an order of writes.", cite: "DDIA p.193" },
    { id: 'f3', claim: "In a leader-based configuration, continuing to write while a replica is down may require a failover; in a leaderless configuration failover does not exist; DDIA's example is a replica that is unavailable while it reboots to install an update.", cite: "DDIA p.193" },
    { id: 'f4', claim: "In DDIA Figure 5-10, user 1234 sends the picture URL update to all three replicas in parallel. Replicas 1 and 2 store me-new.jpg as version 7 and acknowledge it, which makes the write successful. Replica 3 is offline and misses it.", cite: "DDIA pp.193–194" },
    { id: 'f5', claim: "When replica 3 returns, it is missing the picture update and still has me-old.jpg at version 6. Reading only from that replica can return the stale picture.", cite: "DDIA p.194" },
    { id: 'f6', claim: "To avoid this, reads are also sent to several nodes in parallel, and version numbers are used to decide which of the returned values is newer.", cite: "DDIA p.194" },
    { id: 'f7', claim: "With read repair, a client that sees a stale value from one replica writes the newer value back to it, as when user 2345 gets version 6 from replica 3 and version 7 from replicas 1 and 2.", cite: "DDIA p.194" },
    { id: 'f8', claim: "Some datastores also run an anti-entropy background process that copies missing data between replicas, not in any particular order and possibly with a significant delay; without one, rarely read values may be missing from some replicas.", cite: "DDIA p.195" },
    { id: 'f9', claim: "In a strict quorum for a value stored on n designated replicas, a successful write gets at least w acknowledgments and a successful read gets at least r replies. If w + r > n, those two sets must intersect. The three-replica example uses n = 3, w = 2, r = 2.", cite: "DDIA pp.195–197" },
    { id: 'f10', claim: "A common choice is an odd n (typically 3 or 5) with w = r = (n + 1) / 2 rounded up; a read-heavy workload might use w = n and r = 1, which makes reads faster but lets one failed node make all writes fail.", cite: "DDIA p.195" },
    { id: 'f11', claim: "If w < n writes still work with a node unavailable, and if r < n reads do; n = 3, w = r = 2 tolerates one unavailable node and n = 5, w = r = 3 tolerates two.", cite: "DDIA p.196" },
    { id: 'f12', claim: "Reads and writes are normally sent to all n replicas in parallel; w and r set how many successful responses to wait for, and if fewer than w or r nodes are available the operation returns an error.", cite: "DDIA p.196" },
    { id: 'f13', claim: "Choosing w + r ≤ n makes stale reads more likely but gives lower latency and higher availability, because the database stays available until fewer than w or r replicas are reachable.", cite: "DDIA p.197" },
    { id: 'f14', claim: "Even with w + r > n stale values can be returned in edge cases, for example with a sloppy quorum, with concurrent writes where last write wins can lose writes to clock skew, or with a write concurrent with a read.", cite: "DDIA p.197" },
    { id: 'f15', claim: "A write that succeeded on some replicas but failed on others (for example because some disks are full), and so on fewer than w replicas overall, is not rolled back where it did succeed, so later reads may or may not return a write that was reported as failed.", cite: "DDIA p.197" },
    { id: 'f16', claim: "If a node with a new value fails and is restored from a replica with an old value, the number of replicas with the new value can fall below w.", cite: "DDIA p.197" },
    { id: 'f17', claim: "w and r adjust the probability of reading stale values but should not be taken as absolute guarantees; Dynamo-style databases are generally optimized for use cases that tolerate eventual consistency.", cite: "DDIA p.198" },
    { id: 'f18', claim: "Leaderless quorums usually do not give read-your-writes, monotonic reads or consistent prefix reads; stronger guarantees generally require transactions or consensus.", cite: "DDIA p.198" },
    { id: 'f19', claim: "With appropriately configured quorums, requests can return once w or r nodes respond successfully, so the system can tolerate failed or slow individual nodes without failover, which suits high-availability, low-latency use cases that can tolerate occasional stale reads.", cite: "DDIA p.199" },
    { id: 'f20', claim: "In DDIA Figure 9-6, with n = 3, w = 3 and r = 2, both reads overlap the unfinished write. Reader A receives 1 from replica 3 and 0 from replica 2. Reader B starts after A finishes and receives 0 from both replicas 1 and 2, so the quorum condition holds but the execution is not linearizable.", cite: "DDIA pp.346–347" },
    { id: 'f21', claim: "Dynamo-style quorums can be made linearizable, at a performance cost, if readers do read repair synchronously and writers read a quorum's latest state before writing; it is safest to assume a Dynamo-style system is not linearizable.", cite: "DDIA p.347" },
    { id: 'f22', claim: "Claims that quorum reads and writes (w + r > n) give \"strong consistency\" are not quite true, depending on the quorum configuration and the definition of strong consistency.", cite: "DDIA p.346" },
  ],
}

export default lesson
