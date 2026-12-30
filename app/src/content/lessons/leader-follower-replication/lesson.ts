import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

// The shop app and its three database nodes are an illustrative example.
const app: DNode = { id: 'app', kind: 'server', label: 'Shop app', sub: 'illustrative', x: 1, y: 4, state: 'active' }
const a: DNode = { id: 'a', kind: 'database', label: 'DB A', x: 6, y: 4, state: 'active' }
const b: DNode = { id: 'b', kind: 'replica', label: 'DB B', x: 11, y: 1, state: 'idle' }
const c: DNode = { id: 'c', kind: 'replica', label: 'DB C', x: 11, y: 7, state: 'idle' }

const leaderA: DNode = { ...a, sub: 'leader', tag: 'writes' }
const followerB: DNode = { ...b, sub: 'follower' }
const followerC: DNode = { ...c, sub: 'follower' }

function edge(id: string, from: string, to: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edgeId: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge: edgeId, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 34,
  slug: 'leader-follower-replication',
  title: 'Leader–follower replication',
  summary: 'Keep copies of a database on several nodes, choose sync or async, and fail over without split brain.',
  level: 'Intermediate',
  minutes: 14,
  prereqs: ['why-distributed-is-hard'],
  learn: [
    'Explain how a leader sends changes to followers',
    'Compare synchronous and asynchronous replication',
    'Walk through the steps of a failover',
    'Recognize lost writes and split brain',
    'Use epochs and majorities to pick one leader',
  ],
  steps: [
    {
      id: 'one-copy', short: 'One copy only', kind: 'problem', title: 'One database node, one point of failure',
      body: [
        'An illustrative shop keeps all its orders on one database node. Any node can go down, from a fault or just a planned reboot for a security patch.',
        'When that one node is down, the shop cannot save or read orders. The goal is to keep the system running when single nodes fail.',
        'So we keep copies of the data on several nodes. Each node with a copy is called a **replica**.',
      ],
      facts: ['f1', 'f30'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [app, { ...a, state: 'failed', badge: 'Rebooting' }],
        edges: [edge('app-a', 'app', 'a', { label: 'save order', style: 'error', broken: true })],
        packets: [packet('app-a', 'request', { dropAt: 0.6 })],
        legend: ['request', 'error'],
        caption: 'The shop app cannot reach its only database node while that node reboots.',
      },
    },
    {
      id: 'leader', short: 'Leader and followers', kind: 'technique', title: 'One leader takes writes, followers copy them',
      body: [
        'Every write has to reach every replica, or the copies stop matching. The common answer is **leader-based replication**.',
        'One replica, DB A, is the **leader**. All writes go to it first. It sends each change to the **followers**, DB B and DB C, in a replication log. Each follower applies the changes in the same order.',
        'Reads can go to any replica. Only the leader accepts writes. PostgreSQL, MySQL and Kafka all work this way.',
      ],
      facts: ['f1', 'f2', 'f3', 'f4', 'f5'],
      callouts: [], whatChanged: ['+ Two followers that copy the leader'], metrics: [],
      scene: {
        nodes: [app, leaderA, followerB, followerC],
        edges: [
          edge('app-a', 'app', 'a', { label: 'write' }),
          edge('a-b', 'a', 'b', { style: 'replication', label: 'replication log' }),
          edge('a-c', 'a', 'c', { style: 'replication' }),
        ],
        packets: [packet('app-a', 'request'), packet('a-b', 'replication', { delayMs: 900 }), packet('a-c', 'replication', { delayMs: 900 })],
        legend: ['request', 'replication'],
        caption: 'The app writes to leader A, and A streams the change to followers B and C.',
      },
    },
    {
      id: 'wait-all', short: 'Wait for everyone', kind: 'naive', title: 'Beginner plan: wait for every follower',
      body: [
        'To be safe, a beginner makes every follower **synchronous**. The leader waits until each follower confirms the write before telling the user it worked.',
        'Now every confirmed write is on all three nodes.',
      ],
      facts: ['f6'],
      callouts: [], whatChanged: ['Both followers are now synchronous.'], metrics: [],
      scene: {
        nodes: [{ ...app, badge: 'Waiting for ok' }, leaderA, { ...followerB, tag: 'sync' }, { ...followerC, tag: 'sync' }],
        edges: [
          edge('app-a', 'app', 'a', { label: 'write' }),
          edge('a-b', 'a', 'b', { style: 'replication', bidirectional: true }),
          edge('a-c', 'a', 'c', { style: 'replication', bidirectional: true }),
        ],
        packets: [
          packet('app-a', 'request'),
          packet('a-b', 'replication', { delayMs: 900 }), packet('a-c', 'replication', { delayMs: 900 }),
          packet('a-b', 'response', { reverse: true, delayMs: 1800 }), packet('a-c', 'response', { reverse: true, delayMs: 1800 }),
          packet('app-a', 'response', { reverse: true, delayMs: 2700 }),
        ],
        legend: ['request', 'replication', 'response'],
        caption: 'Leader A waits for confirmations from both followers before replying to the app.',
      },
    },
    {
      id: 'one-blocks', short: 'One node blocks all', kind: 'break', title: 'One stuck follower stops every write',
      body: [
        'If a synchronous follower crashes or its network fails, the leader must block all writes until it is back.',
        'With every follower synchronous, one replica outage blocks writes. One slow replica delays write acknowledgments, and adding followers makes it more likely that one is slow or down.',
      ],
      facts: ['f8', 'f9', 'f27'],
      callouts: [], whatChanged: ['DB C fails and writes stop.'], metrics: [],
      scene: {
        nodes: [{ ...app, state: 'slow', badge: 'Writes blocked' }, { ...leaderA, state: 'slow' }, { ...followerB, tag: 'sync' }, { ...followerC, tag: 'sync', state: 'failed' }],
        edges: [
          edge('app-a', 'app', 'a', { label: 'write' }),
          edge('a-b', 'a', 'b', { style: 'replication' }),
          edge('a-c', 'a', 'c', { style: 'error', broken: true, label: 'no ok' }),
        ],
        packets: [packet('app-a', 'request'), packet('a-b', 'replication', { delayMs: 900 }), packet('a-c', 'replication', { delayMs: 900, dropAt: 0.5 })],
        legend: ['request', 'replication', 'error'],
        caption: 'Follower C is down, so leader A cannot confirm the write and the app waits.',
      },
    },
    {
      id: 'semi-sync', short: 'Sync one, async rest', kind: 'technique', title: 'Make one follower synchronous, the rest async',
      body: [
        'A common setup is **semi-synchronous**: one follower is synchronous and the others are asynchronous. If the sync follower goes slow, an async one takes its place.',
        'Now a confirmed write is on at least two nodes: the leader and the sync follower. If the leader fails, you can fail over to that follower without losing data.',
        'An async follower is usually less than a second behind, but there is no guarantee. It can fall minutes behind during recovery, heavy load or network trouble.',
      ],
      facts: ['f7', 'f9', 'f28'],
      callouts: [{ kind: 'good-to-know', body: 'Fully async replication gives the fastest reply, and the leader keeps taking writes even if every follower falls behind.', facts: ['f10', 'f26'] }],
      whatChanged: ['DB B is synchronous; DB C is asynchronous.'],
      metrics: [{ id: 'lag', label: 'Async lag (usual)', value: '< 1 s', illustrative: false, facts: ['f7'] }],
      scene: {
        nodes: [app, leaderA, { ...followerB, tag: 'sync' }, { ...followerC, tag: 'async' }],
        edges: [
          edge('app-a', 'app', 'a', { label: 'write' }),
          edge('a-b', 'a', 'b', { style: 'replication', bidirectional: true, label: 'wait for ok' }),
          edge('a-c', 'a', 'c', { style: 'async', label: 'no wait' }),
        ],
        packets: [
          packet('app-a', 'request'),
          packet('a-b', 'replication', { delayMs: 900 }), packet('a-b', 'response', { reverse: true, delayMs: 1800 }),
          packet('app-a', 'response', { reverse: true, delayMs: 2700 }),
          packet('a-c', 'async', { delayMs: 2000, durationMs: 1600 }),
        ],
        legend: ['request', 'replication', 'async', 'response'],
        caption: 'Leader A waits only for sync follower B; async follower C receives the change later.',
      },
    },
    {
      id: 'catch-up', short: 'Follower catch-up', kind: 'technique', title: 'A failed follower catches up from its log',
      body: [
        'Each follower keeps a log of the changes it has received. If DB C crashes and restarts, it knows the last change it applied.',
        'It asks the leader for every change since then. Once it has applied them, it has caught up and keeps receiving changes as before.',
      ],
      facts: ['f11'],
      callouts: [], whatChanged: ['DB C restarts and replays the missed changes.'], metrics: [],
      scene: {
        nodes: [app, leaderA, { ...followerB, tag: 'sync' }, { ...followerC, tag: 'async', state: 'new', badge: 'Catching up' }],
        edges: [
          edge('c-a', 'c', 'a', { label: 'changes since #N?' }),
          edge('a-c', 'a', 'c', { style: 'replication', label: 'missed changes' }),
        ],
        packets: [packet('c-a', 'request'), packet('a-c', 'replication', { delayMs: 900, count: 3 })],
        legend: ['request', 'replication'],
        caption: 'Follower C asks leader A for the changes it missed and replays them.',
      },
    },
    {
      id: 'failover', short: 'Failover', kind: 'technique', title: 'When the leader dies, promote a follower',
      body: [
        'Losing the leader is harder. A follower must become the new leader, clients must send writes to it, and the other followers must copy from it. This is **failover**.',
        'Most systems use a timeout to suspect leader failure. If the leader has not replied after a period such as 30 seconds, they treat it as unavailable.',
        'Then a new leader is chosen, for example by a majority vote of the remaining replicas. The best choice is usually the most up-to-date replica, here sync follower B.',
      ],
      facts: ['f12', 'f13', 'f14'],
      callouts: [], whatChanged: ['DB B becomes the leader; DB C follows it.'],
      metrics: [{ id: 'timeout', label: 'Leader timeout', value: '30 s', illustrative: false, facts: ['f13'] }],
      scene: {
        nodes: [app, { ...a, state: 'failed', badge: 'No reply 30 s' }, { ...b, sub: 'new leader', tag: 'writes', state: 'new' }, followerC],
        edges: [
          edge('app-b', 'app', 'b', { label: 'writes now here' }),
          edge('b-c', 'b', 'c', { style: 'replication' }),
          edge('app-a', 'app', 'a', { style: 'error', broken: true }),
        ],
        packets: [packet('app-b', 'request'), packet('b-c', 'replication', { delayMs: 900 })],
        legend: ['request', 'replication', 'error'],
        caption: 'Leader A has failed; follower B is promoted, the app writes to B, and C now copies from B.',
      },
    },
    {
      id: 'lost-writes', short: 'Lost writes', kind: 'break', title: 'An async follower can be missing writes',
      body: [
        'Suppose C, an async follower, had been promoted instead. It may lack the last writes A confirmed. The common fix is to throw those writes away, even though clients were told they were saved.',
        'This gets worse when other systems depend on the data. At GitHub, an out-of-date MySQL follower became leader and reused primary keys the old leader had already given out. Those keys were also in Redis, and some private data was shown to the wrong users.',
      ],
      facts: ['f10', 'f16', 'f17'],
      callouts: [{ kind: 'warning', body: 'An asynchronous write that was confirmed to the client is still not guaranteed to be durable.', facts: ['f10'] }],
      whatChanged: ['Writes #41–#42 never reached C and are discarded.'], metrics: [],
      scene: {
        nodes: [app, { ...a, state: 'failed', sub: 'had #41–#42' }, { ...followerB, state: 'dimmed' }, { ...c, sub: 'new leader', tag: 'writes', state: 'new', badge: 'Only up to #40' }],
        edges: [
          edge('app-c', 'app', 'c', { label: 'writes now here' }),
          edge('a-c', 'a', 'c', { style: 'error', broken: true, label: '#41–#42 never reached C' }),
        ],
        packets: [packet('app-c', 'request'), packet('a-c', 'replication', { dropAt: 0.5 })],
        legend: ['request', 'replication', 'error'],
        caption: 'Async follower C becomes leader without the last two writes from A, which are then lost. Write numbers are illustrative.',
      },
    },
    {
      id: 'split-brain', short: 'Split brain', kind: 'break', title: 'The old leader comes back: two leaders',
      body: [
        'A was only cut off, not dead. When it comes back it may still think it is the leader. The system has to make it step down.',
        'If it does not, two nodes both believe they lead. This is **split brain**. If both accept writes and nothing resolves the conflicts, data is likely lost or corrupted.',
        'Some systems shut one node down when they see two leaders. This is called fencing, or STONITH. If unlucky, both nodes end up shut down.',
      ],
      facts: ['f15', 'f18', 'f19'],
      callouts: [], whatChanged: ['A and B both accept writes.'], metrics: [],
      scene: {
        nodes: [
          { ...app, badge: 'Writes to both' },
          { ...a, sub: 'thinks: leader', tag: 'writes', state: 'active', badge: 'Leader?' },
          { ...b, sub: 'leader', tag: 'writes', state: 'active', badge: 'Leader?' },
          followerC,
        ],
        edges: [
          edge('app-a', 'app', 'a', { label: 'mark order paid' }),
          edge('app-b', 'app', 'b', { label: 'cancel same order' }),
          edge('a-b', 'a', 'b', { style: 'error', broken: true, label: 'conflict' }),
        ],
        packets: [packet('app-a', 'request'), packet('app-b', 'request', { delayMs: 450 })],
        legend: ['request', 'error'],
        caption: 'Old leader A returns believing it still leads, so A and B both accept conflicting writes.',
      },
    },
    {
      id: 'epochs', short: 'Epochs and majority', kind: 'technique', title: 'Number the leaders and require a majority',
      body: [
        'Consensus protocols such as Raft give each election a higher **epoch** number, called a term in Raft. There is at most one leader per term. If two leaders clash, the higher term wins.',
        'A leader cannot trust its own belief. Before each decision it needs yes votes from a majority, and a node votes yes only if it knows of no leader with a higher term. Old leader A, from term 1, cannot get that majority.',
        'Raft also refuses to elect a node whose log is missing committed entries, so an out-of-date replica cannot win.',
      ],
      facts: ['f22', 'f23', 'f24', 'f25'],
      callouts: [], whatChanged: ['A sees term 2 and steps down to follower.'], metrics: [],
      scene: {
        nodes: [
          app,
          { ...a, sub: 'follower', badge: 'term 1 → steps down' },
          { ...b, sub: 'leader', tag: 'writes', badge: 'term 2', state: 'active' },
          { ...followerC, badge: 'votes term 2' },
        ],
        edges: [
          edge('app-b', 'app', 'b', { label: 'writes' }),
          edge('b-a', 'b', 'a', { style: 'replication', label: 'term 2' }),
          edge('b-c', 'b', 'c', { style: 'replication', label: 'term 2' }),
        ],
        packets: [packet('app-b', 'request'), packet('b-a', 'replication', { delayMs: 900 }), packet('b-c', 'replication', { delayMs: 900 })],
        legend: ['request', 'replication'],
        caption: 'In this illustrative election, B wins a majority in term 2. A sees the higher term and becomes a follower.',
      },
    },
    {
      id: 'tradeoffs', short: 'Timeouts and limits', kind: 'tradeoff', title: 'Failover is a trade-off, not a switch',
      body: [
        'A long leader timeout means slow recovery when the leader really dies. A short timeout can trigger a needless failover after a load spike and make an already strained system worse. Some teams fail over by hand for this reason.',
        'Replication also has limits. It helps scale reads, not writes, and the whole database must still fit on one machine.',
      ],
      facts: ['f20', 'f21', 'f29'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [app, { ...leaderA, state: 'slow', badge: 'Load spike' }, { ...followerB, badge: 'Fail over?' }, followerC],
        edges: [
          edge('app-a', 'app', 'a', { label: 'all writes' }),
          edge('a-b', 'a', 'b', { style: 'replication' }),
          edge('a-c', 'a', 'c', { style: 'async' }),
        ],
        packets: [packet('app-a', 'request', { count: 3 }), packet('a-b', 'replication', { delayMs: 900 }), packet('a-c', 'async', { delayMs: 1500 })],
        legend: ['request', 'replication', 'async'],
        caption: 'Leader A is slow from a load spike; a short timeout could trigger a needless failover. Every write still goes through one leader.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'One leader, copies that follow, careful failover',
      body: [
        'Writes go to one leader, which streams changes to followers. A synchronous follower can preserve confirmed writes if the leader fails. The leader waits for that follower’s acknowledgment and can confirm writes while asynchronous followers lag.',
        'On failover, the most up-to-date follower is usually the best candidate. Make sure the old leader steps down. Epochs allow at most one leader per epoch, and a leader needs majority approval to commit a decision.',
      ],
      facts: ['f2', 'f3', 'f6', 'f8', 'f9', 'f14', 'f15', 'f22', 'f23', 'f28'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [app, leaderA, { ...followerB, tag: 'sync' }, { ...followerC, tag: 'async' }],
        edges: [
          edge('app-a', 'app', 'a', { label: 'write' }),
          edge('a-b', 'a', 'b', { style: 'replication', bidirectional: true }),
          edge('a-c', 'a', 'c', { style: 'async' }),
        ],
        packets: [packet('app-a', 'request'), packet('a-b', 'replication', { delayMs: 900 }), packet('a-c', 'async', { delayMs: 1500 })],
        legend: ['request', 'replication', 'async'],
        caption: 'The app writes to leader A, which replicates synchronously to B and asynchronously to C.',
      },
    },
  ],
  wwh: {
    why: [
      'Any single node can go down, so keeping copies on several replicas keeps the data available.',
      'One leader orders all writes, so every follower applies the same changes in the same order.',
    ],
    when: [
      'When a database must survive node failures or planned reboots.',
      'When reads far outnumber writes, so read requests can be spread across many followers.',
    ],
    whenNot: [
      'When writes are the bottleneck: replication scales reads, not writes, and the data must still fit on one machine.',
    ],
    how: [
      'Send writes to the leader, which streams changes to followers in a replication log.',
      'Keep one synchronous follower as an up-to-date backup and the rest asynchronous.',
      'On failover, detect with a timeout, promote the most up-to-date follower, and make the old leader step down.',
      'Use epoch numbers and majority votes so only one leader can act at a time.',
    ],
    tradeoffs: [
      'Waiting for a synchronous follower protects confirmed writes and can block new writes if it stalls. An async follower can lag without blocking writes, and promoting it can leave confirmed writes behind.',
      'Short failover timeouts can speed recovery after a real failure and can trigger needless failovers. Long timeouts delay recovery.',
    ],
    facts: ['f2', 'f3', 'f8', 'f9', 'f10', 'f13', 'f14', 'f15', 'f16', 'f20', 'f22', 'f23', 'f28', 'f29', 'f30', 'f31'],
  },
  quiz: [
    {
      q: 'Why do databases rarely make every follower synchronous?',
      options: ['Synchronous followers cannot serve reads', 'Any one follower outage would block all writes', 'Synchronous replication loses confirmed writes', 'Followers would apply writes out of order'],
      answer: 1,
      explain: 'The leader must wait for each synchronous follower, so if any of them stalls, every write stops.',
      facts: ['f8', 'f9'],
    },
    {
      q: 'An async follower is promoted after the leader crashes. What can happen to the old leader\'s last writes?',
      options: ['They are always copied over first', 'They may be missing and are usually discarded', 'They become a second leader', 'Nothing; async writes are durable once confirmed'],
      answer: 1,
      explain: 'The new leader may never have received them, and the common fix is to discard them, breaking durability expectations.',
      facts: ['f10', 'f16'],
    },
    {
      q: 'Old leader A (term 1) comes back after B was elected in term 2. What stops split brain?',
      options: ['A has the most data, so it wins', 'A needs a majority for each decision, and the nodes that elected B know of term 2', 'Both accept writes and merge later', 'Clients pick whichever leader replies first'],
      answer: 1,
      explain: 'A needs a majority to commit a decision. The majority that elected B knows about term 2, so A cannot get enough votes for a term-1 proposal.',
      facts: ['f22', 'f23'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Each node that stores a copy of the database is called a replica, and every write must be processed by every replica or the copies stop matching.", cite: "DDIA p.168" },
    { id: 'f2', claim: "In leader-based replication, one replica is the leader: clients send writes to it, and it first writes the new data to its own storage.", cite: "DDIA p.168" },
    { id: 'f3', claim: "The other replicas are followers; the leader sends each data change to them in a replication log, and each follower applies the writes in the same order the leader processed them.", cite: "DDIA pp.168–169" },
    { id: 'f4', claim: "Clients can read from the leader or from any follower, but only the leader accepts writes.", cite: "DDIA p.169" },
    { id: 'f5', claim: "Leader-based replication is built into many relational databases such as PostgreSQL and MySQL, and is also used by message brokers such as Kafka.", cite: "DDIA p.169" },
    { id: 'f6', claim: "With synchronous replication to a follower, the leader waits for that follower to confirm it received the write before reporting success to the user; with asynchronous replication it does not wait.", cite: "DDIA pp.169–170" },
    { id: 'f7', claim: "Replication is normally fast, usually under a second, but there is no guarantee; a follower can fall several minutes or more behind, for example while recovering from a failure, near maximum capacity, or during network problems.", cite: "DDIA p.170" },
    { id: 'f8', claim: "A synchronous follower is guaranteed to have an up-to-date copy, so the data survives if the leader suddenly fails; but if that follower does not respond, the leader must block all writes until it is back.", cite: "DDIA p.170" },
    { id: 'f9', claim: "Making every follower synchronous is impractical because any one replica outage would block writes; a common setup has one synchronous follower and the rest asynchronous, called semi-synchronous; if the synchronous follower becomes unavailable or slow, an asynchronous one is made synchronous.", cite: "DDIA pp.170, 177" },
    { id: 'f10', claim: "In a fully asynchronous setup, if the leader fails and cannot be recovered, writes not yet replicated are lost even though they were confirmed to the client; in exchange, the leader can keep processing writes even if all followers fall behind.", cite: "DDIA p.171" },
    { id: 'f11', claim: "A follower that crashes and restarts, or loses its network for a while, recovers by asking the leader for all changes since the last transaction in its local log, and catches up after applying those changes.", cite: "DDIA p.172" },
    { id: 'f12', claim: "Failover means promoting a follower to be the new leader, reconfiguring clients to send writes to it, and having the other followers consume changes from it; it can be done manually or automatically.", cite: "DDIA p.172" },
    { id: 'f13', claim: "Most systems detect a failed leader with a timeout: if a node does not respond for some period, such as 30 seconds, it is assumed dead.", cite: "DDIA p.172" },
    { id: 'f14', claim: "The new leader can be chosen by a majority of the remaining replicas, and the best candidate is usually the replica with the most up-to-date data, to minimize data loss.", cite: "DDIA pp.172–173" },
    { id: 'f15', claim: "If the old leader comes back it may still believe it is the leader, so the system must make it step down to become a follower.", cite: "DDIA p.173" },
    { id: 'f16', claim: "With asynchronous replication the new leader may be missing some writes from the old leader; the most common fix is to discard those unreplicated writes, which may break clients' durability expectations.", cite: "DDIA p.173" },
    { id: 'f17', claim: "At GitHub, an out-of-date MySQL follower was promoted to leader and reused auto-increment primary keys that the old leader had already assigned; those keys were also used in Redis, and the mismatch exposed some private data to the wrong users.", cite: "DDIA p.173" },
    { id: 'f18', claim: "Split brain is when two nodes both believe they are the leader; if both accept writes with no way to resolve conflicts, data is likely to be lost or corrupted.", cite: "DDIA p.173" },
    { id: 'f19', claim: "As a safety catch, some systems shut one node down when two leaders are detected, known as fencing or STONITH; if unlucky, both nodes can end up shut down.", cite: "DDIA p.173" },
    { id: 'f20', claim: "A longer leader timeout means slower recovery when the leader really fails, while a too-short one causes unnecessary failovers, for example after a load spike; on a system already under strain, an unnecessary failover is likely to make things worse.", cite: "DDIA pp.173–174" },
    { id: 'f21', claim: "Because failover has no easy solutions, some operations teams prefer to fail over manually even when the software supports automatic failover.", cite: "DDIA p.174" },
    { id: 'f22', claim: "Leader-based consensus protocols such as Raft give each election an increasing epoch number (called a term in Raft) and allow at most one leader within each epoch; if two leaders conflict, the one with the higher epoch wins.", cite: "DDIA p.380" },
    { id: 'f23', claim: "A node cannot trust its own belief that it is leader; before each decision a leader collects votes from a majority of nodes, and a node votes yes only if it knows of no leader with a higher epoch.", cite: "DDIA p.380" },
    { id: 'f24', claim: "In Raft, a follower that receives no heartbeat from the leader within a period starts an election; a candidate wins with a majority of votes, and since each process votes for at most one candidate per term, at most one candidate can win a term.", cite: "UDS p.90" },
    { id: 'f25', claim: "In Raft replication, a process cannot win an election unless its log contains all committed entries, which stops an out-of-date process from becoming leader.", cite: "UDS p.98" },
    { id: 'f26', claim: "With fully asynchronous replication the client gets the fastest response, but the leader could crash right after acknowledging a write and before sending it to the followers, losing the data.", cite: "UDS pp.200–201" },
    { id: 'f27', claim: "With fully synchronous replication, one slow replica slows every request and any unreachable replica makes the data store unavailable, and the more followers there are, the more likely one is slow or down.", cite: "UDS p.201" },
    { id: 'f28', claim: "One synchronous follower can act as an up-to-date backup, so failing over to it loses no data; managed services such as AWS RDS offer read replicas and automated failover.", cite: "UDS p.201" },
    { id: 'f29', claim: "Replication only helps scale reads, not writes, and the whole database still has to fit on one machine.", cite: "UDS p.201" },
    { id: 'f30', claim: "Any node can go down, from a fault or from planned maintenance such as a reboot for a security patch, and the goal is to keep the whole system running despite individual failed nodes.", cite: "DDIA p.172" },
    { id: 'f31', claim: "For workloads that are mostly reads with a small share of writes, you can create many followers and spread read requests across them, taking load off the leader.", cite: "DDIA p.177" },
  ],
}

export default lesson
