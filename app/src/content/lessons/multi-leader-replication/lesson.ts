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

// Two datacenters and the DDIA Figure 5-7 wiki-title conflict. Datacenter names are illustrative.
const user1 = node('user1', 'user', 'User 1', 1, 1, { state: 'active' })
const user2 = node('user2', 'user', 'User 2', 11, 1, { state: 'active' })
const leader1 = node('l1', 'database', 'Leader 1', 3, 5, { sub: 'datacenter 1' })
const leader2 = node('l2', 'database', 'Leader 2', 9, 5, { sub: 'datacenter 2' })
const follower2 = node('f2', 'replica', 'Follower', 9, 5, { sub: 'datacenter 2' })

const replicate = (options: Partial<DEdge> = {}) =>
  edge('l1-l2', 'l1', 'l2', { style: 'replication', bidirectional: true, label: 'async replication', ...options })

const lesson: Lesson = {
  num: 37,
  slug: 'multi-leader-replication',
  title: 'Multi-leader replication & conflict resolution (LWW, merge)',
  summary: 'Let every datacenter accept writes, then deal with the conflicts that creates: avoid them, pick a winner, or merge.',
  level: 'Intermediate',
  minutes: 14,
  prereqs: ['leader-follower-replication', 'time-ordering'],
  learn: [
    'Say when a leader per datacenter helps',
    'See how two leaders create write conflicts',
    'Avoid conflicts with a home datacenter',
    'Weigh last write wins against merging',
    'Spot why merges need tombstones',
  ],
  steps: [
    {
      id: 'one-leader', short: 'One leader, far away', kind: 'problem', title: 'Every write travels to one datacenter',
      body: [
        'A wiki runs in two datacenters, but only datacenter 1 has the leader. Every write from user 2 must cross the internet to reach it.',
        'That adds latency to each write. Worse, if the link between the datacenters breaks, user 2 cannot write at all.',
      ],
      facts: ['f1', 'f5'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [user1, user2, { ...leader1, state: 'active', badge: 'only leader' }, follower2],
        edges: [
          edge('u2-l1', 'user2', 'l1', { label: 'write crosses the internet', style: 'error', broken: true }),
          edge('u1-l1', 'user1', 'l1', { label: 'write' }),
          edge('l1-f2', 'l1', 'f2', { style: 'replication', active: false }),
        ],
        packets: [packet('u1-l1', 'request'), packet('u2-l1', 'request', { dropAt: 0.5, delayMs: 400 })],
        legend: ['request', 'replication', 'error'],
        caption: 'User 2 must send writes to the only leader in datacenter 1. When the cross-datacenter link breaks, the request cannot reach the leader.',
      },
    },
    {
      id: 'leader-per-dc', short: 'Leader per datacenter', kind: 'naive', title: 'Let each datacenter accept writes',
      body: [
        'The tempting fix: put a leader in each datacenter. Each user writes locally, and the leaders copy their changes to each other in the background.',
        'Writes feel fast because the cross-datacenter delay is hidden. If one datacenter fails, the other keeps going, and a short link outage does not stop writes.',
      ],
      facts: ['f2', 'f4', 'f5', 'f6'],
      callouts: [{ kind: 'good-to-know', body: 'An offline calendar app is the same idea taken to the extreme: each device accepts writes locally and syncs when it reconnects, which can be hours or days later.', facts: ['f7'] }],
      whatChanged: ['+ Leader 2 in datacenter 2', 'Leaders replicate to each other asynchronously.'],
      metrics: [],
      scene: {
        nodes: [user1, user2, { ...leader1, state: 'active' }, { ...leader2, state: 'new' }],
        edges: [
          edge('u1-l1', 'user1', 'l1', { label: 'local write' }),
          edge('u2-l2', 'user2', 'l2', { label: 'local write' }),
          replicate(),
        ],
        packets: [
          packet('u1-l1', 'request'),
          packet('u2-l2', 'request'),
          packet('l1-l2', 'replication', { delayMs: 900 }),
          packet('l1-l2', 'replication', { delayMs: 900, reverse: true }),
        ],
        legend: ['request', 'replication'],
        caption: 'Each user writes to the leader in their own datacenter, and the two leaders replicate to each other.',
      },
    },
    {
      id: 'both-succeed', short: 'Both edits succeed', kind: 'break', title: 'Two users change the same title at once',
      body: [
        'User 1 changes the page title from A to B. At the same moment, user 2 changes it from A to C. Each leader says **ok**.',
        'With one leader, the second writer would have waited or been rejected. Here the conflict only shows up later, when the changes replicate. By then it may be too late to ask the users which title they meant.',
      ],
      facts: ['f8', 'f10', 'f11'],
      callouts: [], whatChanged: [],
      metrics: [],
      scene: {
        nodes: [
          { ...user1, badge: 'title A → B' },
          { ...user2, badge: 'title A → C' },
          { ...leader1, state: 'active', badge: 'title = B' },
          { ...leader2, state: 'active', badge: 'title = C' },
        ],
        edges: [
          edge('u1-l1', 'user1', 'l1', { label: 'set title B' }),
          edge('u2-l2', 'user2', 'l2', { label: 'set title C' }),
          replicate({ style: 'error', label: 'conflict!' }),
        ],
        packets: [
          packet('u1-l1', 'request'),
          packet('u2-l2', 'request'),
          packet('l1-l2', 'error', { delayMs: 900 }),
          packet('l1-l2', 'error', { delayMs: 900, reverse: true }),
        ],
        legend: ['request', 'error'],
        caption: 'Leader 1 accepts title B and leader 2 accepts title C. The conflict is found only when the two changes replicate.',
      },
    },
    {
      id: 'diverge', short: 'Replicas disagree', kind: 'break', title: 'Applying writes in arrival order splits the data',
      body: [
        'Suppose each leader just applies writes in the order they arrive. Leader 1 sees B then C, so it ends with **C**. Leader 2 sees C then B, so it ends with **B**.',
        'Now the two copies disagree for good. Every replication scheme has to make all copies end up the same, so the conflict must be resolved the same way everywhere.',
      ],
      facts: ['f15'],
      callouts: [{ kind: 'key-idea', title: 'Convergence', body: 'Every replica must reach the same final value once all changes have been replicated.', facts: ['f15'] }],
      whatChanged: ['Leader 1 ends at C, leader 2 ends at B.'], metrics: [],
      scene: {
        nodes: [user1, user2, { ...leader1, state: 'failed', badge: 'B, then C → C' }, { ...leader2, state: 'failed', badge: 'C, then B → B' }],
        edges: [replicate({ style: 'error', label: 'copies differ' })],
        packets: [],
        legend: ['error'],
        caption: 'Leader 1 finishes with title C and leader 2 finishes with title B, so the replicas no longer match.',
      },
    },
    {
      id: 'avoid', short: 'Give each user a home', kind: 'technique', title: 'Avoid conflicts: one home leader per record',
      body: [
        'The simplest fix is to never let two leaders write the same record. Route each user\'s writes to one home datacenter. For that user, it is single-leader again.',
        'This breaks down when the home must change, for example when a datacenter fails or the user moves. Then two leaders may write the same record after all.',
      ],
      facts: ['f13', 'f14'],
      callouts: [], whatChanged: ['Each record has one designated leader.'], metrics: [],
      scene: {
        nodes: [
          { ...user1, badge: 'home: datacenter 1' },
          { ...user2, badge: 'home: datacenter 2' },
          { ...leader1, state: 'active' },
          { ...leader2, state: 'active' },
        ],
        edges: [
          edge('u1-l1', 'user1', 'l1', { label: 'own data' }),
          edge('u2-l2', 'user2', 'l2', { label: 'own data' }),
          replicate(),
        ],
        packets: [packet('u1-l1', 'request'), packet('u2-l2', 'request'), packet('l1-l2', 'replication', { delayMs: 900 })],
        legend: ['request', 'replication'],
        caption: 'Each user writes their own data only through their home leader, so no record is written on two leaders.',
      },
    },
    {
      id: 'lww', short: 'Last write wins', kind: 'technique', title: 'Pick a winner: last write wins',
      body: [
        'Give every write a unique ID, such as a timestamp, and keep the write with the highest one everywhere. With timestamps this is called **last write wins** (LWW). Both leaders end with the same title, so they converge. In this run, say B has the higher ID.',
        'The price: the losing write is thrown away, even though its user was told **ok**. Nothing reports the loss.',
      ],
      facts: ['f16', 'f17', 'f18'],
      callouts: [{
        kind: 'warning',
        body: 'LWW is fine where losing a write is acceptable, such as a cache. If data loss is not acceptable, it is a poor choice.',
        facts: ['f19'],
      }],
      whatChanged: ['Both leaders keep the highest-ID write, here B.'],
      metrics: [],
      scene: {
        nodes: [
          { ...user1, badge: 'B kept' },
          { ...user2, state: 'failed', badge: 'C silently lost' },
          { ...leader1, badge: 'title = B' },
          { ...leader2, badge: 'title = B' },
        ],
        edges: [replicate({ label: 'keep highest ID' })],
        packets: [packet('l1-l2', 'replication'), packet('l1-l2', 'replication', { reverse: true })],
        legend: ['replication'],
        caption: 'Both leaders keep title B because it has the higher ID in this illustrative run, and user 2’s edit to C is discarded.',
      },
    },
    {
      id: 'merge', short: 'Merge or keep both', kind: 'technique', title: 'Keep the information: merge the values',
      body: [
        'Another option is to combine the values, for example sorting them and joining them into a title like **"B/C"**.',
        'Or keep both versions and let code decide. An **on-write** handler typically runs in the background without asking the user. With **on-read** resolution, the database stores all conflicting versions and returns them to the app. The app can resolve them automatically or ask the user, then write back the result.',
      ],
      facts: ['f16', 'f20'],
      callouts: [{
        kind: 'good-to-know', title: 'CRDTs',
        body: 'Some data types, called CRDTs, are designed so concurrent edits merge automatically in sensible ways.',
        facts: ['f23'],
      }],
      whatChanged: ['+ Conflict handler', 'On-read resolution keeps both versions until the app resolves the conflict.'],
      metrics: [],
      scene: {
        nodes: [
          user1, user2,
          { ...leader1, badge: 'title = "B/C"' },
          { ...leader2, badge: 'title = "B/C"' },
          node('handler', 'service', 'Conflict handler', 6, 2, { state: 'new', sub: 'on write or on read' }),
        ],
        edges: [
          replicate({ label: 'B and C kept' }),
          edge('l1-h', 'l1', 'handler', { style: 'async', label: 'both versions' }),
          edge('h-l2', 'handler', 'l2', { style: 'async', label: 'merged value' }),
        ],
        packets: [packet('l1-h', 'async'), packet('h-l2', 'async', { delayMs: 900 })],
        legend: ['replication', 'async'],
        caption: 'A conflict handler receives both versions of the title and writes back the merged value "B/C" so every leader converges.',
      },
    },
    {
      id: 'cart', short: 'Merges can resurrect', kind: 'tradeoff', title: 'Custom merges are easy to get wrong',
      body: [
        'For a shopping cart, a natural merge is the union of both versions. If one version removed an item and the other still contains it, plain union brings it back.',
        'Amazon\'s cart once had a similar problem: its conflict handler kept added items but not removals, so removed items sometimes came back. For union merges, the fix is to record a removal as a **tombstone** instead of just deleting it.',
      ],
      facts: ['f21', 'f22'],
      callouts: [{ kind: 'anti-pattern', body: 'Merging by plain union when users can also delete things.', facts: ['f22'] }],
      whatChanged: ['+ Tombstone for removed items'],
      metrics: [],
      scene: {
        nodes: [
          node('cart1', 'database', 'Cart version 1', 2, 2, { badge: 'milk, eggs', sub: 'illustrative' }),
          node('cart2', 'database', 'Cart version 2', 2, 6, { badge: 'milk (eggs removed)', sub: 'illustrative' }),
          node('union', 'service', 'Union merge', 7, 4, { state: 'active' }),
          node('result', 'note', 'milk, eggs', 11, 4, { sub: 'eggs came back', state: 'failed' }),
        ],
        edges: [
          edge('c1-u', 'cart1', 'union', { style: 'async' }),
          edge('c2-u', 'cart2', 'union', { style: 'async' }),
          edge('u-r', 'union', 'result', { style: 'error', label: 'removed item returns' }),
        ],
        packets: [packet('c1-u', 'async'), packet('c2-u', 'async'), packet('u-r', 'error', { delayMs: 900 })],
        legend: ['async', 'error'],
        caption: 'An illustrative cart: one version still has eggs, the other removed them. The union merge brings eggs back.',
      },
    },
    {
      id: 'topologies', short: 'Many leaders, paths', kind: 'case', title: 'With three or more leaders, order gets tricky',
      body: [
        'With more leaders you choose how changes travel: in a circle, through a star, or all-to-all. In a circle or star, one failed node can block replication for the others.',
        'All-to-all avoids that, but some messages can overtake others. A leader may receive an update before the insert it depends on. Wall-clock timestamps alone cannot reliably establish that order. Version vectors can track the dependency.',
      ],
      facts: ['f24', 'f25'],
      callouts: [], whatChanged: ['+ Leader 3'], metrics: [],
      scene: {
        nodes: [
          node('a', 'database', 'Leader 1', 2, 2, { state: 'active', badge: 'insert x' }),
          node('b', 'database', 'Leader 3', 10, 2, { state: 'active', badge: 'update x' }),
          node('c', 'database', 'Leader 2', 6, 7, { state: 'slow', badge: 'update before insert' }),
        ],
        edges: [
          edge('a-b', 'a', 'b', { style: 'replication', label: 'insert' }),
          edge('a-c', 'a', 'c', { style: 'replication', label: 'insert (slow link)' }),
          edge('b-c', 'b', 'c', { style: 'replication', label: 'update' }),
        ],
        packets: [
          packet('a-b', 'replication'),
          packet('b-c', 'replication', { delayMs: 900 }),
          packet('a-c', 'replication', { durationMs: 2400 }),
        ],
        legend: ['replication'],
        caption: 'In an all-to-all topology, leader 2 receives leader 3’s update before leader 1’s insert, because the insert took a slower link.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'More leaders, more conflicts to plan for',
      body: [
        'A leader per datacenter lets each datacenter accept local writes during an outage elsewhere. Concurrent writes to the same data on different leaders can conflict. Use a home leader where possible. When conflicts occur, replicas must converge. LWW discards the losing write. An application-specific merge can combine information from both versions.',
        'Multi-leader rarely pays off inside one datacenter, and it is often called dangerous territory to avoid if possible.',
      ],
      facts: ['f3', 'f4', 'f5', 'f6', 'f8', 'f9', 'f13', 'f15', 'f16', 'f17', 'f20'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [user1, user2, { ...leader1, badge: 'same value' }, { ...leader2, badge: 'same value' }],
        edges: [
          edge('u1-l1', 'user1', 'l1', { label: 'local write' }),
          edge('u2-l2', 'user2', 'l2', { label: 'local write' }),
          replicate({ label: 'resolve, converge' }),
        ],
        packets: [packet('u1-l1', 'request'), packet('u2-l2', 'request'), packet('l1-l2', 'replication', { delayMs: 900 })],
        legend: ['request', 'replication'],
        caption: 'Two leaders take local writes and resolve conflicts the same way so both end with the same value.',
      },
    },
  ],
  wwh: {
    why: [
      'With one leader, distant users pay cross-datacenter latency on every write and cannot write when the link fails.',
      'A leader per datacenter keeps writes local and lets each datacenter keep working on its own.',
    ],
    when: [
      'Several datacenters, or offline-capable clients such as calendar apps, that must accept writes on their own.',
    ],
    whenNot: [
      'Inside a single datacenter, where the benefits rarely outweigh the complexity.',
      'When you need linearizable reads and writes; multi-leader systems generally do not provide them.',
    ],
    how: [
      'Route each record\'s writes to one home leader where possible.',
      'Otherwise resolve conflicts convergently. Pick the highest unique ID, called LWW when the ID is a timestamp, merge the values, or keep the conflicting versions for later resolution.',
    ],
    tradeoffs: [
      'LWW converges but silently drops concurrent writes.',
      'A plain union of shopping-cart versions can bring back removed items. A merge can use tombstones to preserve those removals.',
      'Conflicts surface only after both writes have succeeded.',
    ],
    facts: ['f1', 'f3', 'f5', 'f6', 'f7', 'f11', 'f13', 'f16', 'f18', 'f21', 'f22', 'f26'],
  },
  quiz: [
    {
      q: 'User 1 sets a title to B on leader 1 while user 2 sets it to C on leader 2. What happens first?',
      options: ['The second write blocks until the first finishes', 'Both writes succeed, and the conflict is found later during replication', 'Leader 2 rejects the write at once'],
      answer: 1,
      explain: 'In a multi-leader setup each leader accepts its write. The conflict is detected asynchronously when the changes replicate.',
      facts: ['f10', 'f11'],
    },
    {
      q: 'Two concurrent writes were both reported as successful. The database resolves them with last write wins. What happens to the other write?',
      options: ['It is silently discarded', 'It is returned to the user to merge', 'It is retried until it wins'],
      answer: 0,
      explain: 'LWW keeps only the write with the highest timestamp; the rest are dropped without an error.',
      facts: ['f16', 'f18'],
    },
    {
      q: 'One cart version still contains eggs and the other removed them. What happens when the app merges the two item lists by plain union?',
      options: ['The merge fails with an error', 'Both versions are deleted', 'The eggs reappear in the cart'],
      answer: 2,
      explain: 'Eggs are still present in one version, so plain union includes them. The merge can preserve the removal if it consults a tombstone with the appropriate version.',
      facts: ['f21', 'f22'],
    },
  ],
  sources: [
    { id: 'f1', claim: "With single-leader replication every write must go through the one leader, so if you cannot reach the leader, for example because of a network interruption, you cannot write.", cite: "DDIA p.183" },
    { id: 'f2', claim: "In a multi-leader configuration more than one node accepts writes, each forwards its changes to the others, and each leader also acts as a follower of the other leaders.", cite: "DDIA p.183" },
    { id: 'f3', claim: "Multi-leader replication rarely makes sense inside a single datacenter because the benefits rarely outweigh the added complexity.", cite: "DDIA p.183" },
    { id: 'f4', claim: "With replicas in several datacenters you can run a leader in each datacenter, using ordinary leader-follower replication inside each one and leader-to-leader replication between them.", cite: "DDIA p.184" },
    { id: 'f5', claim: "In single-leader multi-datacenter setups every write crosses the internet to the leader's datacenter, which can add significant latency, while with multi-leader each write is processed locally and replicated asynchronously, hiding the inter-datacenter delay from users.", cite: "DDIA p.184" },
    { id: 'f6', claim: "With multi-leader, each datacenter can keep operating if another fails, and asynchronous replication tolerates inter-datacenter network problems better because a temporary interruption does not stop writes.", cite: "DDIA p.185" },
    { id: 'f7', claim: "An offline-capable app, such as a calendar on phone and laptop, works like multi-leader replication: each device's local database accepts writes and syncs later, with replication lag that may be hours or days.", cite: "DDIA p.185" },
    { id: 'f8', claim: "The big downside of multi-leader replication is that the same data can be modified concurrently in two places, creating write conflicts that must be resolved.", cite: "DDIA p.185" },
    { id: 'f9', claim: "Multi-leader is often a retrofitted feature with pitfalls such as auto-incrementing keys, triggers and integrity constraints, so it is often treated as dangerous territory to avoid if possible.", cite: "DDIA p.185" },
    { id: 'f10', claim: "In DDIA Figure 5-7, user 1 changes a wiki page title from A to B and user 2 changes it from A to C at the same time; each change succeeds on its local leader and the conflict is detected only when the changes replicate.", cite: "DDIA pp.186–187" },
    { id: 'f11', claim: "In a single-leader database the second writer blocks or is aborted, but in a multi-leader setup both writes succeed and the conflict is found asynchronously later, when it may be too late to ask the user.", cite: "DDIA p.187" },
    { id: 'f12', claim: "Making conflict detection synchronous would lose the main advantage of multi-leader replication, letting each replica accept writes independently.", cite: "DDIA p.187" },
    { id: 'f13', claim: "The simplest strategy is to avoid conflicts by routing all writes for a record through the same leader, for example giving each user a home datacenter.", cite: "DDIA pp.187–188" },
    { id: 'f14', claim: "Conflict avoidance breaks down when a record's designated leader must change, for example because a datacenter fails or a user moves.", cite: "DDIA p.188" },
    { id: 'f15', claim: "If each replica applied writes in the order it saw them, leader 1 would end with title C and leader 2 with title B; every replication scheme must make the data eventually the same, so conflicts must be resolved convergently.", cite: "DDIA p.188" },
    { id: 'f16', claim: "Convergent resolution options include picking the write with the highest unique ID (called last write wins when the ID is a timestamp), letting a higher-numbered replica win, merging the values (e.g. ordering them alphabetically and concatenating them, giving a title like \"B/C\"), or recording the conflict for application code or the user to resolve later.", cite: "DDIA p.188" },
    { id: 'f17', claim: "Last write wins is popular but dangerously prone to data loss, and letting a higher-numbered replica win also implies data loss.", cite: "DDIA p.188" },
    { id: 'f18', claim: "With LWW, if several concurrent writes to the same key were all reported as successful, only one survives and the others are silently discarded.", cite: "DDIA p.202" },
    { id: 'f19', claim: "LWW may be acceptable in situations such as caching where lost writes are tolerable; if losing data is not acceptable, LWW is a poor choice.", cite: "DDIA p.202" },
    { id: 'f20', claim: "Custom conflict handlers can run on write, in a background process that typically cannot prompt the user, or on read, where all conflicting versions are stored and returned to the application to resolve and write back.", cite: "DDIA p.189" },
    { id: 'f21', claim: "Amazon's shopping cart conflict handler for some time kept items added to the cart but not removals, so removed items sometimes reappeared.", cite: "DDIA p.189" },
    { id: 'f22', claim: "For a shopping cart, a reasonable merge is the union of the sibling values without duplicates, but a removed item would reappear unless deletions are recorded as tombstones.", cite: "DDIA pp.206–207" },
    { id: 'f23', claim: "CRDTs are data structures for sets, maps, lists, counters and more that can be edited concurrently and resolve conflicts automatically in sensible ways.", cite: "DDIA p.189" },
    { id: 'f24', claim: "With more than two leaders, replication can be arranged as circular, star or all-to-all topologies; in circular and star topologies one failed node can interrupt replication between others.", cite: "DDIA pp.190–191" },
    { id: 'f25', claim: "In an all-to-all topology some replication messages can overtake others, so a replica may receive an update before the insert it depends on; wall-clock timestamps cannot reliably establish their causal order, and version vectors can be used to establish it.", cite: "DDIA pp.191–192" },
    { id: 'f26', claim: "Systems with multi-leader replication are generally not linearizable because they process writes concurrently on several nodes and replicate them asynchronously.", cite: "DDIA p.346" },
  ],
}

export default lesson
