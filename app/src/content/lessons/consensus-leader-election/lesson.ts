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

// The three-node job scheduler, node names and term numbers are an illustrative scenario.
const client = (extra: Partial<DNode> = {}) => node('client', 'client', 'Clients', 1, 1, { ...extra })
const n1 = (extra: Partial<DNode> = {}) => node('n1', 'server', 'Node A', 6, 1, extra)
const n2 = (extra: Partial<DNode> = {}) => node('n2', 'server', 'Node B', 2, 6, extra)
const n3 = (extra: Partial<DNode> = {}) => node('n3', 'server', 'Node C', 10, 6, extra)
const ab = (extra: Partial<DEdge> = {}) => edge('ab', 'n1', 'n2', extra)
const ac = (extra: Partial<DEdge> = {}) => edge('ac', 'n1', 'n3', extra)
const bc = (extra: Partial<DEdge> = {}) => edge('bc', 'n2', 'n3', extra)
const ca = (extra: Partial<DEdge> = {}) => edge('ca', 'client', 'n1', extra)

const lesson: Lesson = {
  num: 54,
  slug: 'consensus-leader-election',
  title: 'Consensus & leader election (Raft), total-order broadcast, ZooKeeper/etcd',
  summary: 'Elect at most one leader per term, even through crashes and pauses: majority votes, numbered terms, a replicated log, and why you normally rent this from etcd or ZooKeeper.',
  level: 'Advanced',
  minutes: 14,
  prereqs: ['leader-follower-replication', 'why-distributed-is-hard', 'time-ordering'],
  learn: [
    'Why a hand-picked or self-promoted leader fails',
    'How Raft elects one leader per term by majority vote',
    'Why a stale leader from an old term cannot commit',
    'Consensus as a replicated, totally ordered log',
    'When to use etcd or ZooKeeper instead of building it',
  ],
  steps: [
    step({
      id: 'need-one-leader',
      short: 'One node in charge',
      kind: 'problem',
      title: 'Some jobs need exactly one node in charge',
      body: [
        'Three nodes run a job scheduler. Only one of them may hand out work at a time, or two nodes would hand out the same job. That node is the **leader**.',
        'Two goals follow. There should never be two leaders at once (**safety**). And if the leader dies, the others must eventually pick a new one (**liveness**). Later we will see that a real protocol can only promise the first goal per numbered term: an old leader may still *believe* it leads, but it can no longer get anything decided.',
      ],
      metrics: [metric('leaders', 'Goal: leaders at a time', 'at most 1', ['f2'], true)],
      facts: ['f1', 'f2'],
      scene: scene(
        'Clients send work to Node A, the leader, while Nodes B and C wait as followers. The scheduler scenario is illustrative.',
        [client(), n1({ state: 'active', tag: 'leader' }), n2({ tag: 'follower' }), n3({ tag: 'follower' })],
        [ca({ label: 'schedule job', active: true }), ab(), ac()],
        [packet('ca')],
        ['request'],
      ),
    }),
    step({
      id: 'hand-picked',
      short: 'Pick one by hand',
      kind: 'naive',
      title: 'First try: an operator names the leader in a config file',
      body: [
        'The simplest plan is to write `leader = Node A` in the config. Only Node A accepts writes. Everyone agrees, because a human decided.',
        'This is consensus of the dictator kind: one fixed node makes every decision. It is easy, and it works until that node fails.',
      ],
      whatChanged: ['+ leader = Node A (fixed in config)'],
      facts: ['f9', 'f10'],
      scene: scene(
        'A config file names Node A as the only node that accepts writes.',
        [client(), n1({ state: 'active', tag: 'leader (config)' }), n2({ state: 'dimmed', tag: 'follower' }), n3({ state: 'dimmed', tag: 'follower' })],
        [ca({ label: 'write', active: true }), ab({ style: 'replication', active: true }), ac({ style: 'replication', active: true })],
        [packet('ca'), packet('ab', { style: 'replication', delayMs: 900 }), packet('ac', { style: 'replication', delayMs: 900 })],
        ['request', 'replication'],
      ),
    }),
    step({
      id: 'leader-dies',
      short: 'Leader dies',
      kind: 'break',
      title: 'The leader crashes and nothing moves',
      body: [
        'Node A crashes at 3 a.m. Nodes B and C are healthy, but neither is allowed to lead. Writes fail until someone wakes up and edits the config.',
        'A system that needs a human to make progress does not meet the **termination** rule of consensus: every working node must eventually decide on its own.',
      ],
      metrics: [metric('writes', 'Writes accepted', '0', [], true)],
      facts: ['f9', 'f10', 'f15'],
      scene: scene(
        'Node A has failed. Client writes are dropped, and Nodes B and C wait for an operator. The 3 a.m. outage is illustrative.',
        [client(), n1({ state: 'failed', badge: 'crashed' }), n2({ state: 'slow', tag: 'waiting for a human' }), n3({ state: 'slow', tag: 'waiting for a human' })],
        [ca({ label: 'write', active: true, broken: true, style: 'error' }), ab({ broken: true }), ac({ broken: true })],
        [packet('ca', { style: 'error', dropAt: 0.7 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'split-brain',
      short: 'Two leaders',
      kind: 'break',
      title: 'Second try: promote yourself on timeout, and get two leaders',
      body: [
        'Fix it with automatic failover: if a follower stops hearing from the leader, it promotes itself. Now suppose Node A is not dead but frozen in a long garbage-collection pause. Node B times out and takes over.',
        'The pause ends. Node A carries on as if nothing happened. Both nodes now think they are the leader and both accept writes. This is **split brain**, and it can leave the data inconsistent.',
      ],
      callouts: [
        callout('warning', 'A node cannot trust itself', 'A paused node does not know it was paused, or that the others declared it dead.', ['f12']),
      ],
      metrics: [metric('leaders', 'Nodes acting as leader', '2', [], true)],
      facts: ['f11', 'f12'],
      scene: scene(
        'Node A wakes up from a pause and keeps writing while Node B has also promoted itself. Both act as leader.',
        [
          client(),
          n1({ state: 'failed', badge: 'back from GC pause', tag: 'still thinks: leader' }),
          n2({ state: 'failed', badge: 'promoted itself', tag: 'leader?' }),
          n3({ state: 'slow', tag: 'which one?' }),
        ],
        [
          ca({ label: 'write x=1', active: true }),
          edge('cb', 'client', 'n2', { label: 'write x=2', active: true, style: 'error' }),
          ac({ style: 'error', active: true }),
          bc({ style: 'error', active: true }),
        ],
        [packet('ca'), packet('cb', { style: 'error', delayMs: 300 }), packet('ac', { style: 'error', delayMs: 900 }), packet('bc', { style: 'error', delayMs: 1100 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'majority-vote',
      short: 'Vote by majority',
      kind: 'technique',
      title: 'Raft: win a majority vote for a numbered term',
      body: [
        'Raft numbers time in **terms**: 1, 2, 3, and so on. Every node is a follower, a candidate or the leader. The leader sends regular heartbeats.',
        'When a follower misses heartbeats for too long, it adds one to the term, becomes a candidate, votes for itself and asks the others for their vote. Each node votes for at most one candidate per term, roughly first come, first served, and only for a candidate whose log is at least as up to date as its own (more on that below). A candidate needs a **majority** to win.',
        'Any two majorities of the same three nodes share at least one node, and that node votes only once per term. So two candidates cannot both win the same term: there is at most one leader **per term**. Electing a new leader also needs a majority that is up and can talk to each other.',
      ],
      callouts: [
        callout('key-idea', 'The truth is the majority', 'Decisions such as "the leader is dead" are made by a quorum (2 of 3, or 3 of 5). Two majorities of the same nodes always overlap, so they cannot make conflicting decisions.', ['f13', 'f20']),
      ],
      whatChanged: ['+ Terms', '+ Heartbeats with a timeout', '+ Majority vote'],
      metrics: [metric('term', 'Term', '7'), metric('votes', 'Votes to win', '2 of 3', ['f6', 'f22'], true)],
      facts: ['f3', 'f4', 'f5', 'f6', 'f13', 'f20', 'f22', 'f28'],
      scene: scene(
        'Node B misses heartbeats, starts term 7, votes for itself and gets Node C’s vote: 2 of 3, a majority. Term numbers are illustrative.',
        [client({ state: 'dimmed' }), n1({ state: 'dimmed', tag: 'silent' }), n2({ state: 'new', badge: 'candidate, term 7', tag: 'votes: B, C' }), n3({ state: 'active', tag: 'votes for B' })],
        [ab({ label: 'vote for me? (term 7)', active: true }), bc({ label: 'vote for me? (term 7)', active: true, bidirectional: true })],
        [packet('ab', { reverse: true, dropAt: 0.6 }), packet('bc'), packet('bc', { style: 'response', reverse: true, delayMs: 900 })],
        ['request', 'response'],
      ),
    }),
    step({
      id: 'higher-term-wins',
      short: 'Higher term wins',
      kind: 'technique',
      title: 'The old leader is outvoted by the term number',
      body: [
        'Node A wakes up still believing it leads. It can append a write stamped with term 6 to its own log, but it cannot **commit** it: committing needs a majority, and Node C has already seen term 7, so it refuses. A node only agrees with a leader if it knows of no leader with a higher term.',
        'Any majority Node A could reach overlaps the majority that elected the term-7 leader, and one overlapping node that knows about term 7 is enough to block it. When Node A sees a heartbeat with a higher term, it steps down and becomes a follower.',
      ],
      callouts: [
        callout('good-to-know', 'Same idea, different names', 'Paxos calls it a ballot number, Viewstamped Replication a view number, and Raft a term. All guarantee one leader per number.', ['f19']),
      ],
      whatChanged: ['Node A steps down to follower'],
      metrics: [metric('term', 'Term', '7')],
      facts: ['f7', 'f19', 'f20'],
      scene: scene(
        'Node A sends a term-6 write. Node C rejects it because it has seen term 7, and Node B’s term-7 heartbeat makes Node A step down. Term numbers are illustrative.',
        [client({ state: 'dimmed' }), n1({ state: 'slow', badge: 'term 6 → steps down', tag: 'follower' }), n2({ state: 'active', tag: 'leader, term 7' }), n3({ state: 'active', tag: 'follower' })],
        [ac({ label: 'append (term 6)', active: true, style: 'error' }), ab({ label: 'heartbeat (term 7)', active: true, style: 'response' }), bc({ style: 'response', active: true })],
        [packet('ac', { style: 'error', dropAt: 0.85 }), packet('ab', { style: 'response', reverse: true, delayMs: 600 }), packet('bc', { style: 'response', delayMs: 600 })],
        ['request', 'response', 'error'],
      ),
    }),
    step({
      id: 'split-vote',
      short: 'Random timeouts',
      kind: 'technique',
      title: 'Split votes: nobody wins, so try again at random',
      body: [
        'Node A is down. Nodes B and C time out at the same moment, and each becomes a candidate and votes for itself. Each has now used its one vote for the term, so each ends up with only its own vote. Nobody reaches a majority, so that term has no winner. This is a **split vote**.',
        'Both candidates time out and start a new election. Raft picks each election timeout at random from a fixed range, so next time one node will usually start first and collect the votes before the other wakes up.',
      ],
      metrics: [metric('tB', 'Node B timeout', '180 ms'), metric('tC', 'Node C timeout', '260 ms')],
      facts: ['f8'],
      scene: scene(
        'With Node A down, Nodes B and C both start term 8 and each holds only its own vote. Their next timeouts are random, so one will go first. The term number and timeouts are illustrative.',
        [client({ state: 'dimmed' }), n1({ state: 'failed', badge: 'down' }), n2({ state: 'slow', badge: 'candidate, term 8', tag: '1 vote' }), n3({ state: 'slow', badge: 'candidate, term 8', tag: '1 vote' })],
        [bc({ label: 'vote for me?', active: true, bidirectional: true }), ab({ broken: true }), ac({ broken: true })],
        [packet('bc'), packet('bc', { reverse: true })],
        ['request'],
      ),
    }),
    step({
      id: 'replicated-log',
      short: 'Replicate a log',
      kind: 'technique',
      title: 'Consensus is a log every node applies in the same order',
      body: [
        'A leader is useful because it orders the writes. It appends each operation to its **log** and sends it to the followers, which store it without running it yet. In this 3-node example, one follower’s acknowledgement plus the leader’s own copy makes 2 of 3 nodes, a majority, so the leader treats the entry as **committed** and applies it. Followers apply an entry once they learn it is committed.',
        'The operations must be deterministic. Then replicas that apply the same committed entries in the same order end up in the same state. This is **total order broadcast**: everyone delivers the same messages, in the same order, with none lost or duplicated. It is the same as running consensus once per log slot. Raft, Zab and Viewstamped Replication do this directly; for Paxos the optimized version is called Multi-Paxos.',
        'Safety for elections: a node will not vote for a candidate whose log is behind its own, so a new leader always has every committed entry. (This is a simplified walk-through of the books’ description, not the full Raft rule set.)',
      ],
      callouts: [
        callout('key-idea', 'Only a majority has to answer', 'The leader does not wait for everyone. With 3 nodes it keeps committing while 1 is down; with 5, while 2 are down.', ['f22']),
      ],
      whatChanged: ['+ Replicated log', 'Entry committed at majority'],
      metrics: [metric('acks', 'Copies to commit (leader + 1)', '2 of 3 nodes', ['f22', 'f26'], true)],
      facts: ['f17', 'f18', 'f20', 'f22', 'f25', 'f26', 'f28'],
      scene: scene(
        'The leader appends “set x=3” to its log and Node C acknowledges; the leader’s copy plus Node C’s make 2 of 3 nodes, so the entry is committed even though Node A is still down. Entry values are illustrative.',
        [client(), n1({ state: 'failed', badge: 'down' }), n2({ state: 'active', tag: 'leader', badge: 'log: … x=3 ✓' }), n3({ state: 'active', badge: 'log: … x=3' })],
        [edge('cb', 'client', 'n2', { label: 'set x=3', active: true }), bc({ style: 'replication', label: 'AppendEntries', active: true, bidirectional: true }), ab({ broken: true, style: 'replication' })],
        [packet('cb'), packet('bc', { style: 'replication', delayMs: 900 }), packet('bc', { style: 'response', reverse: true, delayMs: 1800 })],
        ['request', 'replication', 'response'],
      ),
    }),
    step({
      id: 'cost-of-consensus',
      short: 'Price of a majority',
      kind: 'tradeoff',
      title: 'What consensus costs',
      body: [
        'To commit new decisions you need a strict majority that is working and can reach each other. That means at least 3 nodes to tolerate 1 failure, and at least 5 to tolerate 2. If the network cuts the cluster in two, only the majority side keeps working. The minority side blocks.',
        'Voting is synchronous replication, so writes wait for round trips. Failure detection uses timeouts, and on a jittery network nodes wrongly suspect the leader and call elections again and again. In a known Raft edge case, one flaky link can keep leadership bouncing between two nodes so the system never makes progress.',
        'The good news: even when a majority is down, safety holds. The system can stop, but it will not decide two different things.',
      ],
      callouts: [
        callout('anti-pattern', 'One leader for everything', 'When one leader orders every write for a group, it is a throughput bottleneck and a big blast radius. Many data stores run one leader per partition instead, at the cost of more complexity.', ['f35', 'f36']),
      ],
      metrics: [
        metric('n3', 'Min nodes to tolerate 1 failure', '3', ['f22']),
        metric('n5', 'Min nodes to tolerate 2 failures', '5', ['f22'], true),
      ],
      facts: ['f16', 'f22', 'f23', 'f24', 'f35'],
      scene: scene(
        'A network partition cuts a five-node cluster into 3 and 2. The three-node side elects a leader and keeps going; the two-node side blocks.',
        [
          node('m1', 'server', 'Node A', 1, 2, { state: 'active', tag: 'leader' }),
          node('m2', 'server', 'Node B', 1, 6, { state: 'active' }),
          node('m3', 'server', 'Node C', 5, 4, { state: 'active' }),
          node('m4', 'server', 'Node D', 10, 2, { state: 'slow', tag: 'blocked' }),
          node('m5', 'server', 'Node E', 10, 6, { state: 'slow', tag: 'blocked' }),
        ],
        [
          edge('m1m2', 'm1', 'm2', { style: 'replication', active: true }),
          edge('m1m3', 'm1', 'm3', { style: 'replication', active: true }),
          edge('m3m4', 'm3', 'm4', { broken: true, label: 'partition' }),
          edge('m3m5', 'm3', 'm5', { broken: true }),
          edge('m4m5', 'm4', 'm5', { label: 'only 2 of 5', bidirectional: true }),
        ],
        [packet('m1m2', { style: 'replication' }), packet('m1m3', { style: 'replication' }), packet('m3m4', { dropAt: 0.5 })],
        ['replication', 'request'],
      ),
    }),
    step({
      id: 'use-etcd',
      short: 'Rent it: etcd/ZK',
      kind: 'case',
      title: 'In practice: let etcd or ZooKeeper run the vote',
      body: [
        'You will rarely write Raft yourself. Getting consensus right is hard. Instead, run a small coordination service such as etcd or ZooKeeper and let your many app nodes use it. ZooKeeper typically runs on a fixed ensemble of 3 or 5 nodes.',
        'Leader election becomes a lease. The generic recipe works on any fault-tolerant key-value store with a linearizable compare-and-swap and a time-to-live: every scheduler tries to create the key `/scheduler/leader` with a TTL. The first one wins and keeps renewing the key. If it stops renewing, the key expires and another node takes over. etcd and ZooKeeper also let others watch the key to learn who leads.',
        'ZooKeeper data is meant to be small and slow-changing, such as “Node B leads partition 7”. It is not a database for state that changes thousands of times a second.',
      ],
      callouts: [
        callout('good-to-know', 'What ZooKeeper adds', 'A monotonically increasing transaction ID (zxid), sessions with heartbeats whose ephemeral keys vanish on timeout, and change notifications.', ['f32']),
      ],
      whatChanged: ['+ Coordination service (3 nodes, illustrative)', 'Leader = holder of a TTL key'],
      metrics: [metric('zk', 'Typical ZooKeeper ensemble', '3 or 5 nodes', ['f31'])],
      facts: ['f29', 'f30', 'f31', 'f32', 'f33', 'f34'],
      scene: scene(
        'Three app nodes race to create one TTL key in a three-node etcd cluster. App B wins and becomes leader; the others watch the key. App names and the cluster size are illustrative.',
        [
          node('a1', 'server', 'App A', 1, 1, { tag: 'watching' }),
          node('a2', 'server', 'App B', 1, 4, { state: 'active', tag: 'leader (holds key)' }),
          node('a3', 'server', 'App C', 1, 7, { tag: 'watching' }),
          node('e1', 'service', 'etcd 1', 7, 1, { state: 'active', sub: 'leader' }),
          node('e2', 'service', 'etcd 2', 11, 4, { sub: 'follower' }),
          node('e3', 'service', 'etcd 3', 7, 7, { sub: 'follower' }),
        ],
        [
          edge('a1e', 'a1', 'e1', { label: 'create key: exists ✗', style: 'error' }),
          edge('a2e', 'a2', 'e1', { label: 'create key, TTL', active: true, bidirectional: true }),
          edge('a3e', 'a3', 'e3', { style: 'async', label: 'watch' }),
          edge('e12', 'e1', 'e2', { style: 'replication', active: true }),
          edge('e13', 'e1', 'e3', { style: 'replication', active: true }),
        ],
        [packet('a2e'), packet('e12', { style: 'replication', delayMs: 900 }), packet('e13', { style: 'replication', delayMs: 900 }), packet('a2e', { style: 'response', reverse: true, delayMs: 1800 }), packet('a1e', { style: 'error', delayMs: 300, dropAt: 0.9 })],
        ['request', 'response', 'replication', 'error', 'async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'One leader per term, chosen by a majority',
      body: [
        'A fixed leader stops the system when it dies. Self-promotion on timeout gives you two leaders after a pause. Consensus fixes both: a candidate needs a majority for a numbered term, and a leader from an older term cannot get a majority to commit anything.',
        'The same majority rule replicates a log in one total order. Pay for it with at least 3 nodes to tolerate one failure, round trips on every write, and a blocked minority during a partition. Usually you get it from etcd or ZooKeeper instead of writing it.',
      ],
      facts: ['f2', 'f6', 'f9', 'f11', 'f18', 'f19', 'f20', 'f22', 'f23', 'f29', 'f34'],
      scene: scene(
        'Node B leads term 7 and replicates its log to Nodes A and C. The term number is illustrative.',
        [client(), n1({ state: 'active', tag: 'follower' }), n2({ state: 'active', tag: 'leader, term 7' }), n3({ state: 'active', tag: 'follower' })],
        [edge('cb', 'client', 'n2', { label: 'write', active: true }), ab({ style: 'replication', active: true }), bc({ style: 'replication', active: true })],
        [packet('cb'), packet('ab', { style: 'replication', reverse: true, delayMs: 900 }), packet('bc', { style: 'replication', delayMs: 900 })],
        ['request', 'replication'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Some work needs exactly one node in charge, and that role must move to another node when the leader fails, without a human.',
      'Nodes cannot trust their own view after a pause or network fault, so agreeing on who leads needs a majority vote, otherwise you get split brain. A new leader can be elected only while a majority is up and reachable.',
    ],
    when: [
      'Electing a leader for a database partition, a job scheduler or any single-owner role.',
      'Replicating a small, critical piece of state (config, leader identity, partition ownership) so every node applies changes in the same order.',
    ],
    whenNot: [
      'Not for fast-changing application data that updates thousands of times a second; coordination stores such as ZooKeeper are built for small, slow-changing data.',
      'Do not write your own consensus algorithm; it is hard to get right. Use etcd, ZooKeeper or a database that has it built in.',
    ],
    how: [
      'Followers expect heartbeats; on a timeout, one becomes a candidate for a new, higher term and asks for votes.',
      'Each node votes once per term and never for a candidate whose log is behind its own; a majority elects the leader.',
      'The leader appends deterministic operations to a log and treats an entry as committed once a majority of nodes (counting its own copy) store it; nodes refuse a leader from a lower term.',
      'In practice, take a lease: create a TTL key with compare-and-swap in a fault-tolerant store such as etcd and keep renewing it (ZooKeeper offers sessions and ephemeral nodes for the same job).',
    ],
    tradeoffs: [
      'Needs a working, reachable strict majority to commit: at least 3 nodes to tolerate 1 failure, 5 to tolerate 2, and a partitioned minority stops making progress.',
      'Voting is synchronous replication, so writes wait for round trips.',
      'Timeouts on jittery networks cause false suspicions and repeated elections.',
      'When one leader orders every write for a group, it is a bottleneck and a big blast radius; one leader per partition helps but adds complexity.',
    ],
    facts: ['f1', 'f2', 'f5', 'f6', 'f11', 'f12', 'f13', 'f19', 'f20', 'f22', 'f23', 'f25', 'f26', 'f28', 'f29', 'f30', 'f32', 'f33', 'f34', 'f35', 'f36'],
  },
  quiz: [
    {
      q: 'In a 3-node Raft cluster, Nodes B and C both become candidates in term 8 at once. Each votes for itself and Node A is down. What happens?',
      options: [
        'Both become leader for term 8',
        'The node with the lower ID wins automatically',
        'Nobody wins; both time out after random delays and a new election starts',
        'Node A is elected because it was the last leader',
      ],
      answer: 2,
      explain: 'This is a split vote. Neither has a majority, so they time out and try again; randomized timeouts make another tie unlikely.',
      facts: ['f8'],
    },
    {
      q: 'A leader from term 6 wakes up from a long GC pause and tries to replicate a write. A majority has already elected a term-7 leader. Why can the old leader not commit the write?',
      options: [
        'Its clock is out of sync with the others',
        'Committing needs a majority, and any majority includes a node that knows of term 7 and refuses',
        'Writes are only accepted during the first second of a term',
        'The write is committed, then rolled back later',
      ],
      answer: 1,
      explain: 'A node agrees to a proposal only if it knows of no leader with a higher epoch (term). Any majority the old leader asks overlaps the majority that elected the new leader, so at least one voter refuses.',
      facts: ['f19', 'f20'],
    },
    {
      q: 'How many consensus nodes do you need to keep working while 2 of them are down?',
      options: ['2', '3', '4', '5'],
      answer: 3,
      explain: 'A strict majority must remain: with 5 nodes, the remaining 3 still form a majority.',
      facts: ['f22'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Sometimes one process needs special powers, such as accessing a shared resource or handing out work; the system elects a leader from a set of candidates, it stays in charge until it gives up the role or becomes unavailable, and then the others elect a new leader among themselves.", cite: "UDS p.89" },
    { id: 'f2', claim: "A leader election algorithm must guarantee that there is at most one leader at any time (safety) and that an election eventually completes even when there are failures (liveness).", cite: "UDS p.89" },
    { id: 'f3', claim: "In Raft's leader election every process is in one of three states: follower (it recognizes another process as leader), candidate (it has started an election and proposes itself) or leader.", cite: "UDS p.90" },
    { id: 'f4', claim: "Raft divides time into election terms numbered with consecutive integers; each term begins with an election, and the algorithm guarantees at most one leader per term.", cite: "UDS p.90" },
    { id: 'f5', claim: "A follower expects a periodic heartbeat from the leader; if none arrives within a timeout, it presumes the leader is dead, increments the term, becomes a candidate, votes for itself and asks every process to vote for it.", cite: "UDS p.90" },
    { id: 'f6', claim: "A candidate wins if a majority of processes vote for it; each process votes for at most one candidate per term, first come first served, so at most one candidate can win a term.", cite: "UDS p.90" },
    { id: 'f7', claim: "If a candidate receives a heartbeat from a leader whose term is greater than or equal to its own, it accepts that leader and goes back to being a follower (a leader that receives a heartbeat with a greater term does the same); this can happen if the candidate was stopped for a while, for example by a long garbage-collection pause.", cite: "UDS p.91" },
    { id: 'f8', claim: "If several followers become candidates at the same moment and none gets a majority (a split vote), they time out and start a new election; the election timeout is picked at random from a fixed interval to make another split vote less likely.", cite: "UDS p.91" },
    { id: 'f9', claim: "If operators choose the leader by hand, only that node accepts writes, and if it goes down the system cannot take writes until operators configure another leader; because this needs human intervention, it does not satisfy the termination property of consensus.", cite: "DDIA p.379" },
    { id: 'f10', claim: "Ignoring fault tolerance, agreement is easy: hard-code one \"dictator\" node to make every decision; but if that node fails, the system can no longer decide anything.", cite: "DDIA p.377" },
    { id: 'f11', claim: "All nodes need to agree who the leader is; otherwise two nodes could each believe they are the leader (split brain) and get the database into an inconsistent state, so electing a leader needs consensus.", cite: "DDIA p.380" },
    { id: 'f12', claim: "A node whose threads are frozen by a long stop-the-world GC pause stops responding; the other nodes declare it dead, and when the pause ends the node carries on as if nothing happened, unaware that it was declared dead.", cite: "DDIA p.314" },
    { id: 'f13', claim: "A node cannot trust its own judgment of the situation, so many distributed algorithms let a majority (a quorum, such as 2 out of 3 or 3 out of 5) make decisions, including declaring a node dead; there can only be one majority at a time, so two majorities cannot make conflicting decisions.", cite: "DDIA pp.314–315" },
    { id: 'f14', claim: "Consensus means getting several nodes to agree on something: one or more nodes propose values and the algorithm decides on one of them, for example which of several customers gets the last seat on a plane.", cite: "DDIA p.377" },
    { id: 'f15', claim: "A consensus algorithm must satisfy uniform agreement (no two nodes decide differently), integrity (no node decides twice), validity (a decided value was proposed by some node) and termination (every node that does not crash eventually decides).", cite: "DDIA p.377" },
    { id: 'f16', claim: "Termination needs at least a majority of nodes to be working, but most implementations keep the safety properties (agreement, integrity, validity) even if a majority fails, so a large outage can stop progress but cannot make the system decide wrongly.", cite: "DDIA p.378" },
    { id: 'f17', claim: "The best-known fault-tolerant consensus algorithms are Viewstamped Replication, Paxos, Raft and Zab; most of them decide on a sequence of values, which makes them total order broadcast algorithms.", cite: "DDIA pp.378–379" },
    { id: 'f18', claim: "Total order broadcast is equivalent to repeated rounds of consensus: every node delivers the same messages in the same order, and messages are not duplicated, corrupted, invented or lost.", cite: "DDIA p.379" },
    { id: 'f19', claim: "Consensus protocols use an epoch number (ballot number in Paxos, view number in Viewstamped Replication, term number in Raft) and guarantee a unique leader within each epoch; if leaders from two epochs conflict, the one with the higher epoch wins.", cite: "DDIA p.380" },
    { id: 'f20', claim: "Before deciding anything, a leader sends its proposal to the other nodes and waits for a majority to agree; a node agrees only if it knows of no leader with a higher epoch, and because the election and the proposal both need a majority, at least one voter will have seen any newer election.", cite: "DDIA p.380" },
    { id: 'f21', claim: "Unlike 2-phase commit, which needs a \"yes\" from every participant, consensus needs votes from only a majority of nodes, and it defines a recovery process that brings nodes into a consistent state after a new leader is elected.", cite: "DDIA p.381" },
    { id: 'f22', claim: "Consensus always needs a strict majority: at least three nodes to tolerate one failure and five to tolerate two; if the network splits the nodes, only the side with the majority can make progress.", cite: "DDIA p.381" },
    { id: 'f23', claim: "Voting on proposals is a kind of synchronous replication; consensus relies on timeouts to detect failed nodes, and where network delays vary a lot, false suspicions of leader failure cause frequent elections and terrible performance.", cite: "DDIA p.381" },
    { id: 'f24', claim: "Raft has unpleasant edge cases: if one network link is consistently unreliable, leadership can bounce between two nodes, or the leader can keep being forced to resign, so the system effectively never makes progress.", cite: "DDIA p.382" },
    { id: 'f25', claim: "Raft uses state machine replication: the leader broadcasts the operations that change its state to the followers, and deterministic state machines that receive the same operations in the same order end up in the same state; each logged operation must be deterministic so all followers reach the same state.", cite: "UDS pp.95–97" },
    { id: 'f26', claim: "The leader appends each operation to its log and sends an AppendEntries request to the followers (also sent periodically as a heartbeat); followers append the entry without executing it and acknowledge, and once the leader hears back from a majority (UDS's wording is \"a majority of followers\") it considers the entry committed and applies it, while followers apply an entry only after learning the leader has committed it.", cite: "UDS pp.97–98" },
    { id: 'f27', claim: "UDS states that because the leader waits only for a majority (quorum), it can make progress while some followers are down, and puts it as: with 2f + 1 followers the system can tolerate up to f failures.", cite: "UDS p.98" },
    { id: 'f28', claim: "A process will not vote for a candidate whose log is less up to date than its own (compared by the term and index of the last entries), so a process cannot win an election unless it holds every committed entry.", cite: "UDS pp.98–99" },
    { id: 'f29', claim: "You will rarely implement leader election yourself: a fault-tolerant key-value store with a linearizable compare-and-swap and an expiration time (TTL) is enough; each process tries to create a key, and the first to succeed is leader until it stops renewing its lease.", cite: "UDS pp.91–92" },
    { id: 'f30', claim: "etcd and ZooKeeper are widely used coordination services that replicate their state with consensus; they expose a hierarchical key-value store, let clients watch keys for changes, and can implement a lease as a key created with a TTL that fails if the key already exists.", cite: "UDS pp.100–101" },
    { id: 'f31', claim: "ZooKeeper and etcd hold small amounts of data that fit in memory, replicated across all their nodes with fault-tolerant total order broadcast; ZooKeeper runs on a fixed number of nodes (usually 3 or 5) while serving a potentially large number of clients.", cite: "DDIA pp.382, 384" },
    { id: 'f32', claim: "ZooKeeper also offers total ordering of operations (a monotonically increasing transaction ID, zxid), failure detection through client sessions with heartbeats and ephemeral nodes, and change notifications; of these features only the linearizable atomic operations truly need consensus.", cite: "DDIA p.383" },
    { id: 'f33', claim: "ZooKeeper data changes slowly, such as \"the node running on 10.1.1.23 is the leader for partition 7\", on a timescale of minutes or hours; it is not meant for application state that changes thousands or millions of times per second.", cite: "DDIA p.384" },
    { id: 'f34', claim: "Implementing a consensus system yourself is hard and probably not advisable; libraries such as Apache Curator provide higher-level tools on top of the ZooKeeper client.", cite: "DDIA pp.378, 384" },
    { id: 'f35', claim: "Total order broadcast makes updates go through one process in sequence (for example Raft's leader), which is a scalability bottleneck, and it is not available during a network partition.", cite: "UDS p.113" },
    { id: 'f36', claim: "A leader can become a scalability bottleneck and is a single point of failure with a large blast radius; using partitions with a different leader per partition reduces this, at the cost of more complexity.", cite: "UDS p.94" },
  ],
}

export default lesson
