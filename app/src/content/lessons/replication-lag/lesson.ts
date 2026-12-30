import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

// The forum, its users and the log positions in the scenes are an illustrative example.
const ana: DNode = { id: 'ana', kind: 'client', label: 'Ana', sub: 'illustrative', x: 1, y: 2, state: 'active' }
const ben: DNode = { id: 'ben', kind: 'client', label: 'Ben', sub: 'illustrative', x: 1, y: 6, state: 'idle' }
const leader: DNode = { id: 'leader', kind: 'database', label: 'Leader', sub: 'takes writes', x: 6, y: 4, state: 'active' }
const fol1: DNode = { id: 'r1', kind: 'replica', label: 'Follower 1', sub: 'little lag', x: 11, y: 1, state: 'idle' }
const fol2: DNode = { id: 'r2', kind: 'replica', label: 'Follower 2', sub: 'more lag', x: 11, y: 7, state: 'idle' }

function edge(id: string, from: string, to: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edgeId: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge: edgeId, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const replicate: DEdge[] = [
  edge('l-r1', 'leader', 'r1', { style: 'async' }),
  edge('l-r2', 'leader', 'r2', { style: 'async' }),
]

const lesson: Lesson = {
  num: 35,
  slug: 'replication-lag',
  title: 'Replication lag',
  summary: 'Reads from lagging followers can hide your own writes, move back in time or show answers before questions.',
  level: 'Intermediate',
  minutes: 13,
  prereqs: ['leader-follower-replication'],
  learn: [
    'Explain replication lag and eventual consistency',
    'Give users read-your-writes',
    'Stop time going backwards with monotonic reads',
    'Keep causal order with consistent prefix reads',
    'Decide which guarantee your app needs',
  ],
  steps: [
    {
      id: 'read-scale', short: 'Spread the reads', kind: 'problem', title: 'Many readers, one leader',
      body: [
        'An illustrative forum gets far more reads than writes. So it adds followers and spreads reads across them. That takes load off the leader.',
        'This only really works with **asynchronous** replication. If the leader waited for every follower, one failed node would stop all writes.',
      ],
      facts: ['f1', 'f2'],
      callouts: [], whatChanged: ['+ Two async followers serve reads'], metrics: [],
      scene: {
        nodes: [ana, ben, leader, fol1, fol2],
        edges: [...replicate, edge('ben-r1', 'ben', 'r1', { label: 'read' })],
        packets: [packet('l-r1', 'async'), packet('l-r2', 'async', { durationMs: 1800 }), packet('ben-r1', 'request', { delayMs: 400 })],
        legend: ['request', 'async'],
        caption: 'The leader replicates asynchronously to two followers, and readers query the followers.',
      },
    },
    {
      id: 'any-follower', short: 'Read anywhere', kind: 'naive', title: 'Beginner plan: send each read to any follower',
      body: [
        'The simple plan: every read goes to a random follower. They all hold the same data, right?',
        'Not quite. An async follower may be behind. The same query on the leader and on a follower at the same moment can return different answers.',
      ],
      facts: ['f3'],
      callouts: [], whatChanged: ['Reads are routed to a random follower.'], metrics: [],
      scene: {
        nodes: [ana, ben, { ...leader, badge: 'up to #42' }, { ...fol1, badge: 'up to #42' }, { ...fol2, badge: 'up to #39' }],
        edges: [...replicate, edge('ben-r1', 'ben', 'r1', { label: 'random' }), edge('ana-r2', 'ana', 'r2', { label: 'random' })],
        packets: [packet('ben-r1', 'request'), packet('ana-r2', 'request')],
        legend: ['request', 'async'],
        caption: 'Two readers hit different followers, one of which is three writes behind. Log positions are illustrative.',
      },
    },
    {
      id: 'lag', short: 'How far behind?', kind: 'break', title: 'Lag can be brief or grow without bound',
      body: [
        '**Replication lag** is the delay between a write on the leader and when it appears in the follower’s data. In normal operation it can be a fraction of a second.',
        'Near capacity or during network trouble, it can grow to seconds or minutes. Followers catch up if writes stop, which is called **eventual consistency**. But "eventually" has no limit on how far behind a replica can be.',
      ],
      facts: ['f4', 'f5', 'f6'],
      callouts: [], whatChanged: [],
      metrics: [
        { id: 'normal', label: 'Possible lag in normal operation', value: '< 1 s', illustrative: false, facts: ['f6'] },
        { id: 'bad', label: 'Under strain', value: 'seconds–minutes', illustrative: false, facts: ['f6'] },
      ],
      scene: {
        nodes: [ana, ben, leader, { ...fol1, badge: 'lag < 1 s' }, { ...fol2, state: 'slow', badge: 'lag: minutes' }],
        edges: replicate,
        packets: [packet('l-r1', 'async'), packet('l-r2', 'async', { durationMs: 4000 })],
        legend: ['async'],
        caption: 'Changes reach follower 1 quickly and follower 2 very slowly.',
      },
    },
    {
      id: 'own-write', short: 'My post vanished', kind: 'break', title: 'You post a comment, then it is gone',
      body: [
        'Ana posts a comment. The write goes to the leader. She reloads the page, and the read goes to follower 2, which has not received it yet.',
        'To Ana, it looks as though her comment was lost.',
      ],
      facts: ['f7'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [{ ...ana, badge: 'Where is my comment?' }, ben, { ...leader, badge: 'has comment' }, fol1, { ...fol2, state: 'slow', badge: 'no comment yet' }],
        edges: [
          edge('ana-l', 'ana', 'leader', { label: 'post comment' }),
          edge('ana-r2', 'ana', 'r2', { label: 'reload' }),
          ...replicate,
        ],
        packets: [packet('ana-l', 'request'), packet('ana-r2', 'request', { delayMs: 900 }), packet('ana-r2', 'response', { reverse: true, delayMs: 1800 }), packet('l-r2', 'async', { delayMs: 900, durationMs: 4000 })],
        legend: ['request', 'response', 'async'],
        caption: 'Ana writes to the leader, then reads from a lagging follower that does not have her comment yet.',
      },
    },
    {
      id: 'ryw-leader', short: 'Read your writes', kind: 'technique', title: 'Read your own data from the leader',
      body: [
        '**Read-your-writes** (read-after-write) consistency promises that after a reload, you always see what you submitted yourself. It says nothing about other users.',
        'A simple rule: read things the user may have changed from the leader, and the rest from followers. For example, read your own profile from the leader and other people\'s from followers.',
        'If users can edit almost everything, that sends most reads to the leader and cancels the read scaling. One example is to use the leader for one minute after the last update. After that, check whether a follower has caught up to the user’s last write before letting it serve the read.',
      ],
      facts: ['f5', 'f8', 'f9', 'f10', 'f11', 'f12'],
      callouts: [], whatChanged: ['Ana\'s own data is read from the leader.'],
      metrics: [{ id: 'window', label: 'Example leader-read window', value: '1 min', illustrative: false, facts: ['f11'] }],
      scene: {
        nodes: [{ ...ana, badge: 'Sees her comment' }, ben, { ...leader, badge: 'has comment' }, fol1, { ...fol2, state: 'slow' }],
        edges: [edge('ana-l', 'ana', 'leader', { label: 'my own data' }), edge('ben-r1', 'ben', 'r1', { label: 'other data' }), ...replicate],
        packets: [packet('ana-l', 'request'), packet('ana-l', 'response', { reverse: true, delayMs: 900 }), packet('ben-r1', 'request')],
        legend: ['request', 'response', 'async'],
        caption: 'Ana reads her own data from the leader, while Ben\'s read of other data still goes to a follower.',
      },
    },
    {
      id: 'ryw-position', short: 'Remember position', kind: 'technique', title: 'Remember where your last write landed',
      body: [
        'Another way: the client remembers the position of its latest write, say log position #42. Only a replica that has caught up to #42 may serve Ana\'s reads. Otherwise another replica answers, or the read waits.',
        'The position can be a log sequence number or a clock time. With clock time, the clocks must be in sync.',
      ],
      facts: ['f12', 'f13'],
      callouts: [{ kind: 'good-to-know', title: 'Several devices', body: 'If Ana posts from her laptop and reads on her phone, the phone does not know the laptop\'s last write. For this position-based approach to work across devices, store the position centrally.', facts: ['f14'] }],
      whatChanged: ['+ Ana\'s client sends "at least #42" with each read'], metrics: [],
      scene: {
        nodes: [{ ...ana, badge: 'last write #42' }, ben, leader, { ...fol1, badge: 'at #42 ✓' }, { ...fol2, state: 'slow', badge: 'at #39 ✗' }],
        edges: [edge('ana-r1', 'ana', 'r1', { label: 'read, need #42' }), edge('ana-r2', 'ana', 'r2', { label: 'too far behind', style: 'error', broken: true }), ...replicate],
        packets: [packet('ana-r1', 'request'), packet('ana-r1', 'response', { reverse: true, delayMs: 900 })],
        legend: ['request', 'response', 'async', 'error'],
        caption: 'Ana\'s read needs position 42, so it skips follower 2 and is served by follower 1. Positions are illustrative.',
      },
    },
    {
      id: 'backwards', short: 'Time runs backwards', kind: 'break', title: 'Refresh, and a comment disappears',
      body: [
        'Ben refreshes the thread twice. The first read hits follower 1 and shows Ana\'s comment. The second goes to follower 2, which is behind, and the comment is gone.',
        'For Ben, time just moved backwards. This is likely when every refresh goes to a random server.',
      ],
      facts: ['f15'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [ana, { ...ben, state: 'active', badge: 'Seen, then gone?' }, leader, { ...fol1, badge: '1 comment' }, { ...fol2, state: 'slow', badge: 'no comments' }],
        edges: [edge('ben-r1', 'ben', 'r1', { label: 'read 1' }), edge('ben-r2', 'ben', 'r2', { label: 'read 2' }), ...replicate],
        packets: [packet('ben-r1', 'request'), packet('ben-r1', 'response', { reverse: true, delayMs: 900 }), packet('ben-r2', 'request', { delayMs: 1800 }), packet('ben-r2', 'response', { reverse: true, delayMs: 2700 })],
        legend: ['request', 'response', 'async'],
        caption: 'Ben\'s first read shows the comment from follower 1, and his second read from follower 2 does not.',
      },
    },
    {
      id: 'monotonic', short: 'Monotonic reads', kind: 'technique', title: 'Send each user to the same follower',
      body: [
        '**Monotonic reads** promise that once you have seen newer data, you will not later see older data. You may still see stale data. It is weaker than strong consistency but stronger than eventual consistency.',
        'One way: each user always reads from the same replica, picked by a hash of the user ID instead of at random.',
      ],
      facts: ['f16', 'f17'],
      callouts: [], whatChanged: ['+ hash(user ID) picks Ben\'s follower'], metrics: [],
      scene: {
        nodes: [ana, { ...ben, state: 'active', badge: 'hash → Follower 1' }, leader, { ...fol1, badge: '1 comment' }, { ...fol2, state: 'slow' }],
        edges: [edge('ben-r1', 'ben', 'r1', { label: 'every read' }), ...replicate],
        packets: [packet('ben-r1', 'request', { count: 2 }), packet('ben-r1', 'response', { reverse: true, delayMs: 900, count: 2 })],
        legend: ['request', 'response', 'async'],
        caption: 'All of Ben\'s reads go to follower 1, so what he sees never moves backwards.',
      },
    },
    {
      id: 'prefix', short: 'Answer before question', kind: 'break', title: 'The answer shows up before the question',
      body: [
        'In this illustrative thread, Ana asks "Is the meetup on Friday?" Ben replies "Yes, 6 pm." Ben\'s reply is stored on a partition that replicates fast. Ana\'s question is on a partition that replicates slowly.',
        'A reader sees the answer before the question. **Consistent prefix reads** promise that writes made in an order are read in that same order.',
      ],
      facts: ['f18', 'f19'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [
          { ...ana, label: 'Ana', badge: 'Q: Friday?' },
          { ...ben, label: 'Reader', sub: 'illustrative', state: 'active', badge: 'Sees A before Q' },
          { ...leader, label: 'Partitions', sub: 'leaders' },
          { ...fol1, label: 'Partition 2', sub: 'fast follower', badge: 'A: yes, 6 pm' },
          { ...fol2, label: 'Partition 1', sub: 'slow follower', state: 'slow', badge: 'Q not here yet' },
        ],
        edges: [edge('ben-r1', 'ben', 'r1', { label: 'answer' }), edge('ben-r2', 'ben', 'r2', { label: 'question?' }), ...replicate],
        packets: [packet('l-r1', 'async'), packet('l-r2', 'async', { durationMs: 4000 }), packet('ben-r1', 'response', { reverse: true, delayMs: 900 })],
        legend: ['request', 'response', 'async'],
        caption: 'The answer reaches a reader through a fast partition follower while the question is still stuck on a slow one.',
      },
    },
    {
      id: 'same-partition', short: 'Keep order together', kind: 'technique', title: 'Put related writes in one partition',
      body: [
        'This is a particular problem in sharded databases. If partitions run independently, there may be no single order for all writes. A database that applies all writes in one order always gives consistent prefixes.',
        'One fix: write causally related data, like a thread\'s question and replies, to the same partition. Some apps cannot do that efficiently.',
      ],
      facts: ['f20', 'f21'],
      callouts: [], whatChanged: ['The whole thread lives in one partition.'], metrics: [],
      scene: {
        nodes: [
          { ...ana, label: 'Ana and Ben' },
          { ...ben, label: 'Reader', sub: 'illustrative', state: 'active', badge: 'Q, then A' },
          { ...leader, label: 'Partition 1', sub: 'leader', badge: 'question and reply' },
          { ...fol1, label: 'P1 follower', sub: 'same order' },
          { ...fol2, label: 'Partition 2', sub: 'other threads', state: 'dimmed' },
        ],
        edges: [edge('ana-l', 'ana', 'leader', { label: 'Q then A' }), edge('l-r1', 'leader', 'r1', { style: 'async', label: 'in order' }), edge('ben-r1', 'ben', 'r1', { label: 'read thread' })],
        packets: [packet('ana-l', 'request', { count: 2 }), packet('l-r1', 'async', { delayMs: 900, count: 2 }), packet('ben-r1', 'request', { delayMs: 1800 })],
        legend: ['request', 'async'],
        caption: 'The question and answer go to one partition, which replicates them in order to its follower.',
      },
    },
    {
      id: 'tradeoff', short: 'Pick a guarantee', kind: 'tradeoff', title: 'Ask what happens if lag hits an hour',
      body: [
        'For each feature, ask: what if lag grows to minutes or hours? If users get a bad experience, design for a stronger guarantee such as read-your-writes.',
        'Do not pretend async replication is synchronous; that causes problems later. Doing the fix in the app, like reading from the leader, adds complexity and is easy to get wrong.',
        'Sticky followers have a cost too: if a user\'s follower goes down, that user loses access to the store.',
      ],
      facts: ['f22', 'f23', 'f24', 'f26'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [ana, { ...ben, state: 'slow', badge: 'Pinned follower down' }, leader, { ...fol1, state: 'failed' }, fol2],
        edges: [edge('ben-r1', 'ben', 'r1', { style: 'error', broken: true }), ...replicate],
        packets: [packet('ben-r1', 'request', { dropAt: 0.6 })],
        legend: ['request', 'async', 'error'],
        caption: 'Ben is pinned to follower 1, so when it fails his reads fail too.',
      },
    },
    {
      id: 'recap', short: 'Three guarantees', kind: 'recap', title: 'Three guarantees for lagging followers',
      body: [
        '**Read-your-writes**: you always see what you submitted. **Monotonic reads**: you never see an older state after a newer one. **Consistent prefix**: you see writes in an order that makes sense, the question before its reply.',
        'Get them with leader reads or write positions, sticky followers, and keeping related writes in one partition.',
      ],
      facts: ['f9', 'f12', 'f17', 'f21', 'f25'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [{ ...ana, badge: 'reads own writes' }, { ...ben, badge: 'same follower' }, leader, fol1, fol2],
        edges: [edge('ana-l', 'ana', 'leader', { label: 'own data' }), edge('ben-r1', 'ben', 'r1', { label: 'sticky' }), ...replicate],
        packets: [packet('ana-l', 'request'), packet('ben-r1', 'request'), packet('l-r1', 'async', { delayMs: 900 }), packet('l-r2', 'async', { delayMs: 900, durationMs: 1800 })],
        legend: ['request', 'async'],
        caption: 'Ana reads her own data from the leader and Ben always reads from the same follower.',
      },
    },
  ],
  wwh: {
    why: [
      'Async followers can be behind, with no limit on how far, so a read may return stale data.',
      'Without these guarantees, users may think their own posts were lost, see time move backwards, or see answers before questions.',
    ],
    when: [
      'When reads are spread across asynchronous followers.',
      'When a bad experience would follow if lag grew to minutes.',
    ],
    whenNot: [
      'When the app behaves fine even if lag grows to minutes or hours; then plain eventual consistency is enough.',
    ],
    how: [
      'Read-your-writes: read the user\'s own data from the leader, or only from replicas that have reached their last write position.',
      'Monotonic reads: route each user to one replica by a hash of the user ID.',
      'Consistent prefix: write causally related data to the same partition.',
    ],
    tradeoffs: [
      'Sending more reads to the leader cuts the benefit of read scaling.',
      'App-level guarantees add complexity and are easy to get wrong.',
      'Pinning a user to one follower means losing access if it goes down.',
    ],
    facts: ['f1', 'f3', 'f5', 'f7', 'f9', 'f10', 'f12', 'f15', 'f17', 'f18', 'f21', 'f22', 'f24', 'f26'],
  },
  quiz: [
    {
      q: 'The leader confirms Ana’s comment. She reloads from a follower that has not received it yet. Which guarantee would prevent the comment from being missing?',
      options: ['Monotonic reads', 'Read-your-writes', 'Consistent prefix reads', 'Strong durability'],
      answer: 1,
      explain: 'Read-your-writes promises that a user always sees the updates they submitted themselves after reloading.',
      facts: ['f7', 'f8'],
    },
    {
      q: 'Ben sees a comment, refreshes, and it disappears. Which fix keeps reads distributed across followers while preventing this for Ben?',
      options: ['Read every query from the leader', 'Route each user to the same replica using a hash of their user ID', 'Add more followers', 'Use a shorter timeout'],
      answer: 1,
      explain: 'Reading from one replica every time means a user never reads older data after newer data: monotonic reads.',
      facts: ['f16', 'f17'],
    },
    {
      q: 'Readers see an answer before the question it replies to. Where is this a particular problem?',
      options: ['In a single-node database', 'In partitioned databases with no global write order', 'Only with synchronous replication', 'Only on mobile clients'],
      answer: 1,
      explain: 'Independently ordered partitions can expose the answer before the question. Applying writes in the same order across replicas preserves consistent prefixes.',
      facts: ['f19', 'f20'],
    },
  ],
  sources: [
    { id: 'f1', claim: "For mostly-read workloads you can create many followers and spread reads across them, which takes load off the leader and lets a nearby replica serve reads.", cite: "DDIA p.177" },
    { id: 'f2', claim: "This read-scaling setup only realistically works with asynchronous replication, because synchronously replicating to all followers would let a single node failure or network outage stop all writes.", cite: "DDIA p.177" },
    { id: 'f3', claim: "Reading from an asynchronous follower that has fallen behind can return outdated data, so the same query on the leader and on a follower at the same time may give different results.", cite: "DDIA p.177" },
    { id: 'f4', claim: "If you stop writing and wait, followers eventually catch up with the leader; this effect is called eventual consistency.", cite: "DDIA p.177" },
    { id: 'f5', claim: "\"Eventually\" is deliberately vague: there is no limit to how far a replica can fall behind.", cite: "DDIA p.177" },
    { id: 'f6', claim: "Replication lag is the delay between a write on the leader and its appearance on a follower; normally it may be a fraction of a second, but near capacity or during network problems it can grow to several seconds or minutes.", cite: "DDIA p.177" },
    { id: 'f7', claim: "If a user views data shortly after writing it, and the read goes to a follower the write has not reached yet, it looks to the user as if their data was lost.", cite: "DDIA p.178" },
    { id: 'f8', claim: "Read-after-write consistency, also called read-your-writes, guarantees that a user who reloads the page always sees the updates they submitted themselves; it promises nothing about other users' updates.", cite: "DDIA p.178" },
    { id: 'f9', claim: "One way to get read-your-writes is to read anything the user may have modified from the leader, for example always reading the user's own profile from the leader and other users' profiles from followers.", cite: "DDIA pp.178–179" },
    { id: 'f10', claim: "If most things are editable by the user, reading them all from the leader would cancel the benefit of read scaling.", cite: "DDIA p.179" },
    { id: 'f11', claim: "Other rules are possible: read from the leader for one minute after the user's last update, or stop sending queries to any follower more than one minute behind the leader.", cite: "DDIA p.179" },
    { id: 'f12', claim: "The client can remember the timestamp of its latest write, and the system makes sure the replica serving that user's reads has caught up at least to that point; otherwise another replica serves the read or the query waits.", cite: "DDIA p.179" },
    { id: 'f13', claim: "That timestamp can be a logical one, such as a log sequence number, or the system clock, in which case clock synchronization becomes critical.", cite: "DDIA p.179" },
    { id: 'f14', claim: "For cross-device read-your-writes based on the last write position, centralize that position so one device can account for writes made on another.", cite: "DDIA p.179" },
    { id: 'f15', claim: "If a user makes the same query twice, first to a follower with little lag and then to one with more lag, a comment can appear and then disappear, so time seems to go backwards; this is likely when each page refresh goes to a random server.", cite: "DDIA p.180" },
    { id: 'f16', claim: "Monotonic reads guarantee that a user who makes several reads in sequence will not read older data after having read newer data, although they may still see an old value; it is weaker than strong consistency but stronger than eventual consistency.", cite: "DDIA p.180" },
    { id: 'f17', claim: "One way to get monotonic reads is to have each user always read from the same replica, for example chosen by a hash of the user ID instead of at random.", cite: "DDIA p.180" },
    { id: 'f18', claim: "If two writes are causally related, such as a question and its answer, and they travel through followers with different lag, an observer can see the answer before the question.", cite: "DDIA pp.181–182" },
    { id: 'f19', claim: "Consistent prefix reads guarantee that if a sequence of writes happens in a certain order, anyone reading them sees them in that same order.", cite: "DDIA p.182" },
    { id: 'f20', claim: "This is a particular problem in partitioned (sharded) databases, when partitions operate independently and there is no global write order; a database that applies all writes in one order always gives consistent prefixes.", cite: "DDIA p.182" },
    { id: 'f21', claim: "One fix is to write causally related writes to the same partition, though some applications cannot do that efficiently.", cite: "DDIA p.182" },
    { id: 'f22', claim: "With an eventually consistent system, ask how the application behaves if lag grows to minutes or hours; if that is a bad experience, design for a stronger guarantee such as read-after-write.", cite: "DDIA pp.182–183" },
    { id: 'f23', claim: "Pretending replication is synchronous when it is actually asynchronous leads to problems later.", cite: "DDIA p.183" },
    { id: 'f24', claim: "An application can offer a stronger guarantee than the database, for example by doing some reads on the leader, but this adds complexity and is easy to get wrong.", cite: "DDIA p.183" },
    { id: 'f25', claim: "Summary of the three guarantees: read-after-write means users always see data they submitted; monotonic reads means they never see an earlier state after a later one; consistent prefix means they see data in a causally sensible order, such as a question before its reply.", cite: "DDIA p.209" },
    { id: 'f26', claim: "If a follower becomes unavailable, a client pinned to it loses access to the store.", cite: "UDS p.105" },
  ],
}

export default lesson
