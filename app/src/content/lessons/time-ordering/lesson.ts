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

// The DDIA Figure 8-3 scenario: client A writes on node 1, client B increments on node 3,
// and both writes replicate to node 2.
const clientA = node('clientA', 'client', 'Client A', 1, 1, { state: 'active' })
const clientB = node('clientB', 'client', 'Client B', 1, 7, { state: 'active' })
const node1 = node('n1', 'database', 'Node 1', 5, 1)
const node3 = node('n3', 'database', 'Node 3', 5, 7)
const node2 = node('n2', 'database', 'Node 2', 10, 4)

// Two generic processes for the logical clock steps.
const p1 = node('p1', 'server', 'Process P1', 2, 4, { state: 'active' })
const p2 = node('p2', 'server', 'Process P2', 10, 4, { state: 'active' })

const lesson: Lesson = {
  num: 36,
  slug: 'time-ordering',
  title: 'Time & ordering: physical, Lamport, vector clocks',
  summary: 'Why wall-clock timestamps can put writes in the wrong order, and how Lamport and vector clocks order events by cause instead.',
  level: 'Intermediate',
  minutes: 14,
  prereqs: ['leader-follower-replication', 'replication-lag'],
  learn: [
    'Explain clock drift, skew and NTP jumps',
    'See how wall-clock timestamps lose a write',
    'Run the Lamport clock rules by hand',
    'Compare vector clocks to spot concurrency',
    'Pick the right clock for the job',
  ],
  steps: [
    {
      id: 'who-was-last', short: 'Who wrote last?', kind: 'problem', title: 'Two nodes, two clocks, one question',
      body: [
        'Client A sets `x = 1` on node 1. That write is copied to node 3, and client B then adds 1 to x on node 3. Both writes later reach node 2.',
        'Node 2 has to decide which write is newer. The obvious tool is a clock. But each machine has its own hardware clock, usually quartz, and it may run slightly fast or slow.',
      ],
      facts: ['f1', 'f7'],
      callouts: [{
        kind: 'key-idea', title: 'Drift vs skew',
        body: '**Drift** is how fast a clock gains or loses time. **Skew** is how far apart two clocks are at one moment.',
        facts: ['f2'],
      }],
      whatChanged: [], metrics: [],
      scene: {
        nodes: [clientA, clientB, { ...node1, badge: 'own clock' }, { ...node3, badge: 'own clock' }, { ...node2, sub: 'which write is newer?', state: 'active' }],
        edges: [
          edge('a-n1', 'clientA', 'n1', { label: 'set x = 1' }),
          edge('b-n3', 'clientB', 'n3', { label: 'x += 1' }),
          edge('n1-n2', 'n1', 'n2', { style: 'replication', active: false }),
          edge('n3-n2', 'n3', 'n2', { style: 'replication', active: false }),
        ],
        packets: [packet('a-n1', 'request'), packet('b-n3', 'request', { delayMs: 600 })],
        legend: ['request', 'replication'],
        caption: 'Client A writes to node 1, client B writes to node 3, and both nodes will replicate to node 2. Each node has its own clock.',
      },
    },
    {
      id: 'stamp-wall-clock', short: 'Stamp with the clock', kind: 'naive', title: 'Tag each write with the local time',
      body: [
        'The beginner plan: when a node accepts a write, it stamps it with its own time-of-day clock. When writes collide, keep the one with the bigger timestamp. This rule is called **last write wins** (LWW).',
        'NTP lets each machine adjust its wall clock using time reports from a group of servers. In this example the skew between node 1 and node 3 is under 3 ms.',
      ],
      facts: ['f3', 'f7', 'f8'],
      callouts: [], whatChanged: ['Every replicated write now carries a wall-clock timestamp.'],
      metrics: [{ id: 'skew', label: 'Skew node 1 ↔ node 3', value: '< 3 ms', illustrative: false, facts: ['f7'] }],
      scene: {
        nodes: [clientA, clientB, { ...node1, badge: 'ts 42.004' }, { ...node3, badge: 'ts 42.003' }, node2],
        edges: [
          edge('n1-n2', 'n1', 'n2', { style: 'replication', label: 'x = 1 @ 42.004' }),
          edge('n3-n2', 'n3', 'n2', { style: 'replication', label: 'x = 2 @ 42.003' }),
        ],
        packets: [packet('n1-n2', 'replication'), packet('n3-n2', 'replication', { delayMs: 500 })],
        legend: ['replication'],
        caption: 'Node 1 replicates x = 1 stamped 42.004 seconds. Node 3 replicates x = 2 stamped 42.003 seconds.',
      },
    },
    {
      id: 'lost-increment', short: 'The increment vanishes', kind: 'break', title: 'The later write gets the smaller timestamp',
      body: [
        'Client B\'s increment clearly came after A\'s write, because it added 1 to the value A wrote. Yet node 3\'s clock was a little behind, so the increment got `42.003` and A\'s write got `42.004`.',
        'Node 2 keeps the bigger timestamp, `x = 1`, and throws away `x = 2`. The increment is gone, and no error is reported to anyone.',
      ],
      facts: ['f7', 'f8'],
      callouts: [{ kind: 'warning', body: 'With timestamp-based last write wins, clock skew can silently drop a write.', facts: ['f8'] }],
      whatChanged: ['Node 2 keeps x = 1 and drops the increment.'],
      metrics: [
        { id: 'a-ts', label: 'A: set x = 1', value: '42.004 s', illustrative: false, facts: ['f7'] },
        { id: 'b-ts', label: 'B: x += 1 (later)', value: '42.003 s', illustrative: false, facts: ['f7'] },
      ],
      scene: {
        nodes: [clientA, clientB, node1, { ...node3, state: 'slow', sub: 'clock slightly behind' }, { ...node2, state: 'failed', badge: 'keeps x = 1' }],
        edges: [
          edge('n1-n2', 'n1', 'n2', { style: 'replication', label: 'x = 1 wins' }),
          edge('n3-n2', 'n3', 'n2', { style: 'error', label: 'x = 2 dropped', broken: true }),
        ],
        packets: [packet('n1-n2', 'replication'), packet('n3-n2', 'error', { dropAt: 0.8 })],
        legend: ['replication', 'error'],
        caption: 'Node 2 keeps the write stamped 42.004 and drops the later increment stamped 42.003.',
      },
    },
    {
      id: 'clocks-cannot-agree', short: 'Why clocks disagree', kind: 'break', title: 'Better syncing does not fix it',
      body: [
        'Quartz drifts. Google assumes 200 parts per million for its servers. That is about 6 ms of drift between syncs every 30 seconds, and about 17 seconds if a clock syncs once a day.',
        'When NTP corrects a clock, the clock can jump forward or backward. Then an operation that runs later can get an earlier timestamp.',
        'A **monotonic clock** never jumps back, so it is fine for timing a request on one machine. But its value means nothing on another computer, so it cannot order events across nodes.',
      ],
      facts: ['f1', 'f3', 'f4', 'f5', 'f6'],
      callouts: [], whatChanged: [],
      metrics: [
        { id: 'drift', label: 'Assumed drift', value: '200 ppm', illustrative: false, facts: ['f5'] },
        { id: 'drift-30s', label: 'Sync every 30 s', value: '≈ 6 ms', illustrative: false, facts: ['f5'] },
        { id: 'drift-day', label: 'Sync once a day', value: '≈ 17 s', illustrative: false, facts: ['f5'] },
      ],
      scene: {
        nodes: [
          node('ntp', 'server', 'NTP servers', 6, 1, { state: 'active' }),
          { ...node1, x: 2, y: 6, state: 'slow', badge: 'drifts', sub: 'quartz clock' },
          { ...node3, x: 10, y: 6, state: 'slow', badge: 'jumps back', sub: 'reset by NTP' },
        ],
        edges: [
          edge('ntp-n1', 'ntp', 'n1', { style: 'response', label: 'time report' }),
          edge('ntp-n3', 'ntp', 'n3', { style: 'response', label: 'time report' }),
        ],
        packets: [packet('ntp-n1', 'response'), packet('ntp-n3', 'response', { delayMs: 450 })],
        legend: ['response'],
        caption: 'The NTP servers report the time to both nodes. One wall clock drifts between syncs. The other jumps back when its node corrects it.',
      },
    },
    {
      id: 'happened-before', short: 'Order by cause', kind: 'technique', title: 'Track what could have caused what',
      body: [
        'Stop asking "what time was it?" and ask "could this event have known about that one?" Operation 1 **happened before** operation 2 if both ran in that order on one process, or if 1 ran before a message was sent and 2 ran after it arrived.',
        'A **logical clock** uses counters to track event order without reading the time of day.',
      ],
      facts: ['f9', 'f10'],
      callouts: [], whatChanged: ['+ Logical counters on each process'], metrics: [],
      scene: {
        nodes: [{ ...p1, badge: 'op 1, then send' }, { ...p2, badge: 'receive, then op 2' }],
        edges: [edge('msg', 'p1', 'p2', { label: 'message' })],
        packets: [packet('msg', 'request')],
        legend: ['request'],
        caption: 'P1 runs operation 1 and sends a message. P2 receives it and runs operation 2, so operation 1 happened before operation 2.',
      },
    },
    {
      id: 'lamport-rules', short: 'Lamport clock rules', kind: 'technique', title: 'A Lamport clock is one counter per process',
      body: [
        'Every process keeps a counter that starts at 0. It adds 1 before each operation. When it sends a message it adds 1 and puts the counter in the message.',
        'When a process receives a message, it takes the larger of its own counter and the one in the message, then adds 1.',
        'Walk it through: P1 does an operation (1), then sends (2). P2 is still at 0, so on receipt it computes max(0, 2) + 1 = 3.',
      ],
      facts: ['f11'],
      callouts: [{ kind: 'good-to-know', body: 'The worked numbers here follow directly from the rules; they are not from a real trace.', facts: ['f11'] }],
      whatChanged: ['P2 jumps its counter forward when it hears from P1.'],
      metrics: [
        { id: 'p1-counter', label: 'P1 counter', value: '2', illustrative: true, facts: [] },
        { id: 'p2-counter', label: 'P2 counter', value: '3', illustrative: true, facts: [] },
      ],
      scene: {
        nodes: [{ ...p1, badge: 'counter 1 → 2' }, { ...p2, badge: 'max(0, 2) + 1 = 3' }],
        edges: [edge('msg', 'p1', 'p2', { label: 'message, counter 2' })],
        packets: [packet('msg', 'request')],
        legend: ['request'],
        caption: 'P1 sends a message carrying counter 2. P2, at 0, sets its counter to the maximum, 2, then adds 1 to get 3.',
      },
    },
    {
      id: 'lamport-fixes-order', short: 'Cause gets the lower', kind: 'technique', title: 'If A caused B, A gets the smaller number',
      body: [
        'Lamport clocks promise one thing: if operation 1 happened before operation 2, then 1 has the smaller timestamp. The clock speed of each machine no longer matters.',
        'Two unrelated operations can end up with the same counter. Break the tie with the process ID and every operation gets a place in one total order.',
      ],
      facts: ['f9', 'f12', 'f13'],
      callouts: [{
        kind: 'key-idea',
        body: 'Every message carries its sender\'s counter, so anything that depends on a write is stamped higher than that write.',
        facts: ['f11', 'f12'],
      }],
      whatChanged: ['Ties are broken by process ID.'], metrics: [],
      scene: {
        nodes: [
          { ...p1, badge: '(1, P1)', sub: 'illustrative' },
          { ...p2, badge: '(3, P2)', sub: 'illustrative' },
          node('tie', 'note', 'Tie (1, P1) vs (1, P2)', 6, 7, { sub: 'illustrative' }),
        ],
        edges: [edge('msg', 'p1', 'p2', { label: 'causes' })],
        packets: [packet('msg', 'request')],
        legend: ['request'],
        caption: 'P1’s operation happened before P2 received the message, so P1’s operation has the smaller Lamport timestamp. Process IDs break ties between equal counters.',
      },
    },
    {
      id: 'lamport-limit', short: 'Lamport\'s blind spot', kind: 'break', title: 'A smaller number does not mean "came first"',
      body: [
        'P1 and P2 can each write without knowing about the other and both get counter 1. The process ID puts P1 first in the total order, even though the writes are concurrent. A smaller Lamport timestamp alone does not establish causality.',
        'For replication that matters. Concurrent writes are a conflict to resolve; a causally later write should simply replace the earlier one.',
      ],
      facts: ['f13', 'f14', 'f20'],
      callouts: [], whatChanged: [],
      metrics: [
        { id: 'p1-ts', label: 'P1 write', value: '(1, P1)', illustrative: true, facts: [] },
        { id: 'p2-ts', label: 'P2 write', value: '(1, P2)', illustrative: true, facts: [] },
      ],
      scene: {
        nodes: [{ ...p1, badge: '(1, P1)', sub: 'unaware of P2' }, { ...p2, badge: '(1, P2)', sub: 'unaware of P1' }],
        edges: [edge('no-msg', 'p1', 'p2', { style: 'error', label: 'no message', broken: true, active: false })],
        packets: [],
        legend: ['error'],
        caption: 'P1 and P2 each write without exchanging a message. Their Lamport timestamps are ordered, but the writes were concurrent.',
      },
    },
    {
      id: 'vector-clocks', short: 'Vector clocks', kind: 'technique', title: 'Keep one counter per process',
      body: [
        'A **vector clock** keeps an array with one counter for each process. A process adds 1 to its own slot for each operation and each send. On receipt it takes the larger value in every slot, then adds 1 to its own.',
        'T1 happened before T2 when every slot in T1 is ≤ the same slot in T2 and at least one is smaller. If neither is before the other, the events are concurrent.',
        'Try it: P1 writes, giving [1, 0]. P2 writes, giving [0, 1]. Neither is ≤ the other, so they are **concurrent**. Then P1 sends at [2, 0]; P2 receives and gets [2, 2], which is after [1, 0].',
      ],
      facts: ['f15', 'f16'],
      callouts: [{ kind: 'good-to-know', body: 'The worked vectors follow directly from the rules; they are not from a real trace.', facts: ['f15'] }],
      whatChanged: ['+ One counter per process in every timestamp'],
      metrics: [
        { id: 'p1-vc', label: 'P1 first write', value: '[1, 0]', illustrative: true, facts: [] },
        { id: 'p2-vc', label: 'P2 first write', value: '[0, 1]', illustrative: true, facts: [] },
        { id: 'p2-after', label: 'P2 after receive', value: '[2, 2]', illustrative: true, facts: [] },
      ],
      scene: {
        nodes: [{ ...p1, badge: '[1, 0] → send [2, 0]' }, { ...p2, badge: '[0, 1] → [2, 2]' }],
        edges: [edge('msg', 'p1', 'p2', { label: 'message, [2, 0]' })],
        packets: [packet('msg', 'request')],
        legend: ['request'],
        caption: 'P1 at [1, 0] and P2 at [0, 1] are concurrent. P1 sends [2, 0]; P2 merges to [2, 1] and increments its own slot to [2, 2].',
      },
    },
    {
      id: 'tradeoffs', short: 'Choose the clock', kind: 'tradeoff', title: 'Each clock answers a different question',
      body: [
        'A vector clock needs one slot per process, so its size grows with the number of processes. With many clients, that adds up.',
        'Physical timestamps are still fine for things like debug logs. If your system does rely on synced clocks, monitor the offsets between machines and remove nodes that drift too far.',
      ],
      facts: ['f9', 'f13', 'f16', 'f17', 'f18', 'f19'],
      callouts: [{
        kind: 'anti-pattern',
        body: 'Using wall-clock timestamps to decide which replicated write wins.',
        facts: ['f7', 'f8'],
      }],
      whatChanged: [], metrics: [],
      scene: {
        nodes: [
          node('wall', 'note', 'Wall clock', 2, 2, { sub: 'time of day, debug logs' }),
          node('lamport', 'note', 'Lamport', 6, 5, { sub: 'one total order' }),
          node('vector', 'note', 'Vector', 10, 2, { sub: 'detects concurrency, grows per process' }),
        ],
        edges: [], packets: [], legend: [],
        caption: 'Three clocks side by side: wall clocks give time of day, Lamport clocks give a total order, vector clocks detect concurrency at a size cost.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Order events by cause, not by clock',
      body: [
        'Quartz clocks drift and NTP can make them jump, so wall-clock timestamps can order writes wrongly and LWW silently drops data. Lamport clocks give the cause the smaller number. Vector clocks also tell you when two events were concurrent.',
      ],
      facts: ['f1', 'f4', 'f7', 'f8', 'f12', 'f15', 'f16', 'f20'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [clientA, clientB, { ...node1, badge: '[1, 0, 0]', sub: 'illustrative' }, { ...node3, badge: '[2, 0, 2]', sub: 'illustrative' }, { ...node2, sub: 'x = 2 is later', state: 'active' }],
        edges: [
          edge('n1-n2', 'n1', 'n2', { style: 'replication', label: 'x = 1' }),
          edge('n3-n2', 'n3', 'n2', { style: 'replication', label: 'x = 2' }),
        ],
        packets: [packet('n1-n2', 'replication'), packet('n3-n2', 'replication', { delayMs: 500 })],
        legend: ['replication'],
        caption: 'These illustrative vectors list replica counters in node order 1, 2, 3. Node 1 writes x = 1 and sends it to node 3. Node 3 receives it, then writes x = 2. Node 2 compares the write timestamps and keeps the causally later value.',
      },
    },
  ],
  wwh: {
    why: [
      'Machines do not share a clock, and quartz clocks drift and get corrected in jumps, so wall-clock timestamps can put a later write before an earlier one.',
      'Last write wins on such timestamps can drop a write without any error.',
    ],
    when: [
      'Use logical clocks when replicas must agree on the order of writes or detect conflicting writes.',
      'Use vector clocks when you must tell a causally later write apart from a concurrent one.',
    ],
    whenNot: [
      'Physical timestamps are fine for debug logs.',
      'Use a monotonic clock, not a logical one, to time a request on a single machine.',
    ],
    how: [
      'Lamport: increment before each operation and send; on receipt take the max and add 1; break ties by process ID.',
      'Vector: keep one counter per process. Increment your own slot before an operation or send, and attach the vector on send. On receipt, take the element-wise maximum and then increment your own slot. Compare timestamps slot by slot.',
    ],
    tradeoffs: [
      'Lamport timestamps give one total order but cannot reveal concurrency.',
      'Vector clocks reveal concurrency but grow with the number of processes.',
      'Systems that do depend on synced clocks need clock-offset monitoring.',
    ],
    facts: ['f1', 'f4', 'f6', 'f7', 'f8', 'f9', 'f11', 'f13', 'f14', 'f15', 'f16', 'f17', 'f18', 'f19', 'f20'],
  },
  quiz: [
    {
      q: 'Node 1 stamps a write 42.004 s. A causally later write on node 3 is stamped 42.003 s. Node 2 uses last write wins. What happens?',
      options: ['Node 2 keeps the later write', 'Node 2 keeps the earlier write and silently drops the later one', 'Node 2 reports a conflict error'],
      answer: 1,
      explain: 'LWW keeps the bigger timestamp, 42.004, so the causally later write is dropped without an error.',
      facts: ['f7', 'f8'],
    },
    {
      q: 'P2\'s Lamport counter is 0. It receives a message carrying counter 2. What is P2\'s counter afterward?',
      options: ['1', '2', '3'],
      answer: 2,
      explain: 'On receipt a process takes the max of the two counters (2) and then adds 1, giving 3.',
      facts: ['f11'],
    },
    {
      q: 'Two writes have vector timestamps [2, 1] and [1, 3]. How are they related?',
      options: ['[2, 1] happened before [1, 3]', '[1, 3] happened before [2, 1]', 'They are concurrent'],
      answer: 2,
      explain: 'Slot 1 is larger in the first and slot 2 is larger in the second, so neither is ≤ the other everywhere. They are concurrent.',
      facts: ['f16'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Each machine has its own hardware clock, usually a quartz crystal oscillator, and because these are not perfectly accurate each machine's clock can run slightly faster or slower than the others.", cite: "DDIA p.301" },
    { id: 'f2', claim: "Clock drift is the rate at which a clock runs faster or slower; clock skew is the difference between two clocks at one moment.", cite: "UDS p.82" },
    { id: 'f3', claim: "NTP lets a computer adjust its clock to the time reported by a group of time servers.", cite: "DDIA p.301" },
    { id: 'f4', claim: "When NTP corrects a clock it can make the clock jump forward or back, so an operation that runs later can receive an earlier timestamp.", cite: "UDS p.82" },
    { id: 'f5', claim: "Google assumes 200 ppm of clock drift for its servers, which is about 6 ms of drift if a clock is resynchronized every 30 seconds and 17 seconds if it is resynchronized once a day.", cite: "DDIA p.303" },
    { id: 'f6', claim: "A monotonic clock only moves forward and suits measuring a duration such as a timeout on one machine, but comparing monotonic clock values from two different computers is meaningless.", cite: "DDIA p.302" },
    { id: 'f7', claim: "In DDIA Figure 8-3, client A writes x = 1 on node 1, the write is replicated to node 3, client B then increments x on node 3, and both writes replicate to node 2; with less than 3 ms of skew between nodes 1 and 3, A's write is stamped 42.004 s and B's causally later write 42.003 s.", cite: "DDIA p.305" },
    { id: 'f8', claim: "Keeping the write with the higher timestamp (last write wins) makes node 2 keep x = 1 and drop x = 2, so B's increment is lost, and LWW can drop data silently without reporting an error.", cite: "DDIA p.306" },
    { id: 'f9', claim: "Logical clocks are built on incrementing counters rather than a quartz oscillator, and they record only the relative order of events, not the time of day.", cite: "DDIA p.306" },
    { id: 'f10', claim: "Operation 1 happened before operation 2 if, for example, both ran on one process in that order, or the sender did 1 before sending a message and the receiver did 2 after receiving it.", cite: "UDS p.83" },
    { id: 'f11', claim: "A Lamport clock is a per-process counter that starts at 0, is incremented by 1 before each operation, is incremented and attached to each message sent, and on receipt is set to the maximum of the received and local counters and then incremented by 1.", cite: "UDS pp.83–84" },
    { id: 'f12', claim: "With Lamport clocks, if operation O1 happened before O2, then O1's logical timestamp is less than O2's.", cite: "UDS p.84" },
    { id: 'f13', claim: "Two unrelated operations can get the same Lamport timestamp, and ties can be broken by process ID to produce a total order.", cite: "UDS p.84" },
    { id: 'f14', claim: "The order of Lamport timestamps does not imply a causal relationship: from Lamport timestamps alone you cannot tell whether two operations were concurrent or causally dependent.", cite: "UDS p.84, DDIA p.359" },
    { id: 'f15', claim: "A vector clock keeps one counter per process; a process increments its own entry on each operation and on each send (sending a copy of the array), and on receipt takes the element-wise maximum and then increments its own entry.", cite: "UDS p.85" },
    { id: 'f16', claim: "Timestamp T1 happened before T2 if every counter in T1 is less than or equal to the matching counter in T2 and at least one is strictly less; if neither happened before the other, the operations are concurrent.", cite: "UDS p.86" },
    { id: 'f17', claim: "A vector clock's storage on each process grows linearly with the number of processes, which becomes a problem for applications with many clients.", cite: "UDS p.86" },
    { id: 'f18', claim: "Physical clock timestamps can be good enough for logs that are used only for debugging.", cite: "UDS p.87" },
    { id: 'f19', claim: "Software that relies on synchronized clocks should monitor clock offsets between machines and remove nodes whose clocks drift too far.", cite: "DDIA p.305" },
    { id: 'f20', claim: "If one operation happened before another, the later one should overwrite the earlier one; if they are concurrent, there is a conflict that needs resolving.", cite: "DDIA p.203" },
  ],
}

export default lesson
