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

// SDI1's three-replica key-value store (n1, n2, n3; f4–f7). The balance values and client names are illustrative.
const n1 = (extra: Partial<DNode> = {}) => node('n1', 'database', 'n1', 3, 2, extra)
const n2 = (extra: Partial<DNode> = {}) => node('n2', 'database', 'n2', 3, 6, extra)
const n3 = (extra: Partial<DNode> = {}) => node('n3', 'database', 'n3', 8, 4, extra)
const userA = (extra: Partial<DNode> = {}) => node('ua', 'client', 'Client A', 0, 4, { sub: 'talks to n1', ...extra })
const userB = (extra: Partial<DNode> = {}) => node('ub', 'client', 'Client B', 11, 4, { sub: 'talks to n3', ...extra })
const nodes = (o: { n1?: Partial<DNode>; n2?: Partial<DNode>; n3?: Partial<DNode>; ua?: Partial<DNode>; ub?: Partial<DNode> } = {}) =>
  [n1(o.n1), n2(o.n2), n3(o.n3), userA(o.ua), userB(o.ub)]
/** Replication links between the three replicas; `cut` breaks the two links that reach n3. */
const links = (cut: boolean, active = !cut) => [
  edge('n1-n2', 'n1', 'n2', { style: 'replication', bidirectional: true, active }),
  edge('n1-n3', 'n1', 'n3', { style: cut ? 'error' : 'replication', bidirectional: true, active: !cut && active, broken: cut, label: cut ? 'partition' : undefined }),
  edge('n2-n3', 'n2', 'n3', { style: cut ? 'error' : 'replication', bidirectional: true, active: !cut && active, broken: cut }),
]
const toA = (extra: Partial<DEdge> = {}) => edge('a-n1', 'ua', 'n1', { active: true, ...extra })
const toB = (extra: Partial<DEdge> = {}) => edge('b-n3', 'ub', 'n3', { active: true, ...extra })
const healthyPackets = [packet('a-n1'), packet('n1-n2', { style: 'replication', delayMs: 900 }), packet('n1-n3', { style: 'replication', delayMs: 900 })]
const cutPackets = [packet('n1-n3', { style: 'error', delayMs: 900, dropAt: 0.5 }), packet('n2-n3', { style: 'error', delayMs: 1100, dropAt: 0.5 })]

const lesson: Lesson = {
  num: 52,
  slug: 'cap-theorem',
  title: 'CAP theorem: a flagship lesson with a live partition demo',
  summary: 'Cut the network between replicas and watch the store face a forced choice: refuse requests to stay consistent, or keep answering and risk stale data.',
  level: 'Intermediate',
  minutes: 12,
  prereqs: ['consistency-spectrum', 'leader-follower-replication'],
  learn: [
    'What C, A and P mean in CAP',
    'Ask what happens during a partition',
    'CP: the cut-off side refuses requests',
    'AP: every side answers, maybe stale',
    'Where CAP stops being useful',
  ],
  steps: [
    step({
      id: 'three-copies',
      short: 'Three healthy copies',
      kind: 'problem',
      title: 'A key-value store with three copies',
      body: [
        'Your store keeps every key on three replicas: n1, n2 and n3. This demo’s rules (illustrative): n1 coordinates writes. Client A writes a bank balance to n1, n1 copies it to n2 and n3, and says “ok” once a majority (two of the three) has it. A replica answers a read only after checking with a majority that its copy is current.',
        'While the network works, the copies agree, so every client sees the same data and every request gets an answer. A healthy network *allows* consistency and availability together. The design still has to say what each replica does when messages stop arriving.',
      ],
      callouts: [
        callout('key-idea', 'The three letters', '**C**onsistency: every client sees the same data, whichever node it asks. **A**vailability: every request gets a response, even if some nodes are down. **P**artition tolerance: the system keeps working when nodes can’t talk to each other.', ['f1']),
        callout('good-to-know', 'The formal version', 'In the theorem, C means linearizability, and A means every request eventually gets a response. An error or an endless wait counts as unavailable.', ['f10', 'f12', 'f16']),
      ],
      metrics: [metric('balance', 'Balance on n1, n2, n3', '$100 · $100 · $100')],
      facts: ['f1', 'f4', 'f10', 'f16', 'f17'],
      scene: scene(
        'Client A writes to n1, which copies the value to n2 and n3 before acknowledging. All three agree. The coordinator role and the balance are illustrative.',
        nodes({ n1: { state: 'active', badge: '$100', sub: 'coordinates writes' }, n2: { badge: '$100' }, n3: { badge: '$100' } }),
        [toA({ label: 'balance = $100', bidirectional: true }), ...links(false), toB({ active: false })],
        [...healthyPackets, packet('a-n1', { style: 'response', reverse: true, delayMs: 1900 })],
      ),
    }),
    step({
      id: 'pick-two',
      short: 'Just pick two',
      kind: 'naive',
      title: 'First try: “we’ll choose C and A, and skip P”',
      body: [
        'You read the slogan: *consistency, availability, partition tolerance — pick two*. Stores get sorted into CP, AP and CA.',
        'CA sounds best. You want correct data and you want it always on. Partitions sound rare, so you plan for C and A and move on.',
      ],
      whatChanged: ['Design goal: CA (no plan for partitions)'],
      facts: ['f2'],
      scene: scene(
        'The same three replicas, labelled with the plan to be consistent and available with no plan for a network split.',
        nodes({ n1: { tag: 'C + A' }, n2: { tag: 'C + A' }, n3: { tag: 'C + A' } }),
        [toA(), ...links(false), toB()],
        [...healthyPackets, packet('b-n3', { delayMs: 300 })],
      ),
    }),
    step({
      id: 'partition',
      short: 'The network splits',
      kind: 'break',
      title: 'Live demo: the link to n3 goes down',
      body: [
        'A switch fails. n1 and n2 can still talk, and n3 is still running, but it can’t reach either of them. Replication messages to n3 are lost.',
        'Client A writes $70 to n1. It reaches n2 but never n3. Client B is still connected to n3, which still says $100. You did not choose this: network failure is unavoidable, so the plan has to cover it.',
      ],
      callouts: [
        callout('warning', 'The question “pick two” hides', 'The useful question is not which two letters you keep. It is what each replica does *while* it can’t reach the others. A design can give C and A while connected, but it must spell out its behaviour when communication fails.', ['f3', 'f9', 'f17']),
      ],
      metrics: [metric('balance', 'Balance on n1, n2, n3', '$70 · $70 · $100', [], true)],
      facts: ['f3', 'f5', 'f9', 'f13', 'f17'],
      scene: scene(
        'The links from n1 and n2 to n3 are broken. Client A’s new $70 balance reaches n2 but its copy to n3 is dropped. Values are illustrative.',
        nodes({ n1: { state: 'active', badge: '$70' }, n2: { badge: '$70' }, n3: { state: 'slow', badge: '$100 (stale)', sub: 'cut off' }, ub: { tag: 'reads n3' } }),
        [toA({ label: 'balance = $70' }), ...links(true), toB({ label: 'balance?' })],
        [packet('a-n1'), packet('n1-n2', { style: 'replication', delayMs: 900 }), ...cutPackets, packet('b-n3', { delayMs: 1800 })],
        ['request', 'replication', 'error'],
      ),
    }),
    step({
      id: 'forced-choice',
      short: 'The real choice',
      kind: 'technique',
      title: 'During a partition you get C or A, not both',
      body: [
        'n3 has to answer Client B somehow. It can reply with the value it has, staying available but possibly wrong. Or it can refuse until it hears from the others, staying consistent but unavailable.',
        'There is no third option. That is the core of the CAP theorem: if you need linearizable data and some replicas are cut off, some replicas must wait or return an error, so they become unavailable. A better phrasing than “pick 2 of 3” is **either Consistent or Available when Partitioned**.',
      ],
      callouts: [
        callout('key-idea', 'P is not a choice', 'A partition is a fault: it happens or it doesn’t. When the network is fine, you can have both C and A. The choice only appears when it breaks.', ['f9', 'f17']),
      ],
      facts: ['f8', 'f9', 'f12', 'f17'],
      scene: scene(
        'Client B’s read waits at n3, which must either answer with its stale value or refuse.',
        nodes({ n1: { badge: '$70' }, n2: { badge: '$70' }, n3: { state: 'slow', badge: 'answer or refuse?' }, ub: { tag: 'waiting' } }),
        [toA({ active: false }), ...links(true), toB({ label: 'balance?' })],
        [packet('b-n3'), ...cutPackets],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'choose-cp',
      short: 'Choose CP',
      kind: 'technique',
      title: 'Choose consistency: the cut-off side refuses',
      body: [
        'A **CP** design keeps every answer linearizable, so only *some* replicas have to stop. Under this demo’s majority rules, the n1–n2 side still forms a majority, so it keeps working: it accepts the $70 write and serves up-to-date reads. n3 can’t reach a majority and can’t know what it has missed, so it waits or returns an error.',
        'Refusing doesn’t make the copies agree: n3 is still behind. It stops anyone from *reading* the stale copy. SDI1’s stricter version also blocks writes on n1 and n2, like a bank that returns an error until the inconsistency is resolved.',
      ],
      whatChanged: ['n1 + n2 keep serving', 'n3 returns errors'],
      metrics: [metric('served', 'Who answers (this demo)', 'n1, n2 ok · n3 error')],
      facts: ['f6', 'f12', 'f20', 'f25'],
      scene: scene(
        'CP mode: n1 and n2 accept Client A’s write and stay current, while the cut-off n3 returns an error to Client B rather than its stale value.',
        nodes({ n1: { state: 'active', badge: '$70' }, n2: { state: 'active', badge: '$70' }, n3: { state: 'failed', badge: 'error', sub: 'cut off' }, ua: { tag: 'ok' }, ub: { tag: 'error' } }),
        [toA({ bidirectional: true, label: 'write $70' }), ...links(true), toB({ style: 'error', bidirectional: true, label: 'balance?' })],
        [packet('a-n1'), packet('n1-n2', { style: 'replication', delayMs: 900 }), packet('a-n1', { style: 'response', reverse: true, delayMs: 1800 }), packet('b-n3', { delayMs: 300 }), packet('b-n3', { style: 'error', reverse: true, delayMs: 1200 })],
        ['request', 'response', 'replication', 'error'],
      ),
    }),
    step({
      id: 'choose-ap',
      short: 'Choose AP',
      kind: 'technique',
      title: 'Choose availability: keep answering, sync later',
      body: [
        'An **AP** store keeps serving. n1 and n2 accept Client A’s write and say “ok”. *After* that write has completed, Client B reads from n3, which answers with what it has: the old $100.',
        'When the link comes back, the replicas sync and n3 catches up. Neither of these two requests got an error, but Client B was shown $100 after the balance had become $70. If n3 also accepted writes while cut off, those could clash with n1’s and would need reconciling later.',
      ],
      whatChanged: ['Every replica keeps serving', 'Sync when the partition heals'],
      metrics: [metric('served', 'This write + this read', 'both answered, read stale', ['f7'], true)],
      facts: ['f7', 'f12'],
      scene: scene(
        'AP mode: Client A’s write is acknowledged by n1 and n2 first. Then n3 answers Client B’s read with the old $100. Values are illustrative.',
        nodes({ n1: { state: 'active', badge: '$70' }, n2: { state: 'active', badge: '$70' }, n3: { state: 'active', badge: '$100 (stale)' }, ua: { tag: 'ok' }, ub: { tag: 'sees $100' } }),
        [toA({ bidirectional: true, label: 'write $70' }), ...links(true), toB({ bidirectional: true, label: 'balance?' })],
        [packet('a-n1'), packet('a-n1', { style: 'response', reverse: true, delayMs: 900 }), packet('b-n3', { delayMs: 1900 }), packet('b-n3', { style: 'response', reverse: true, delayMs: 2800 }), ...cutPackets],
        ['request', 'response', 'error'],
      ),
    }),
    step({
      id: 'two-datacenters',
      short: 'Two data centers',
      kind: 'case',
      title: 'Same choice, bigger scale: two data centers',
      body: [
        'Now put the leader in one data center and a follower in another. Each site’s internal network works and each site is still reachable by its own clients, but the link between the sites fails.',
        'With **single-leader** replication, clients at the follower’s site can’t write or make linearizable reads. They can still read from the follower, but those reads may be stale, so an app that needs linearizable data goes down there, while the leader’s site keeps working normally. With **multi-leader** replication, each site keeps working and queues its writes to swap when the link is back.',
      ],
      callouts: [
        callout('good-to-know', 'Not just across oceans', 'This applies to any linearizable database, however it is built, and to any unreliable network, even inside one data center.', ['f13']),
      ],
      facts: ['f13', 'f19', 'f20', 'f21', 'f25'],
      scene: scene(
        'The link between data center 1 (with the leader) and data center 2 (with a follower) is broken. Clients in data center 1 carry on; clients in data center 2 can only make possibly stale reads.',
        [
          node('dc1', 'region', 'Data center 1', 3, 4),
          node('dc2', 'region', 'Data center 2', 9, 4),
          node('lead', 'database', 'Leader', 3, 3, { parent: 'dc1', state: 'active' }),
          node('c1', 'client', 'Clients', 3, 6, { parent: 'dc1' }),
          node('fol', 'replica', 'Follower', 9, 3, { parent: 'dc2', state: 'slow', badge: 'possibly stale reads' }),
          node('c2', 'client', 'Clients', 9, 6, { parent: 'dc2', tag: 'can’t write' }),
        ],
        [
          edge('c1-l', 'c1', 'lead', { active: true, bidirectional: true }),
          edge('c2-f', 'c2', 'fol', { active: true, label: 'not linearizable' }),
          edge('l-f', 'lead', 'fol', { style: 'error', broken: true, label: 'link down' }),
        ],
        [packet('c1-l'), packet('c2-f', { delayMs: 400 }), packet('l-f', { style: 'error', dropAt: 0.5, delayMs: 900 })],
        ['request', 'replication', 'error'],
      ),
    }),
    step({
      id: 'ap-cleanup',
      short: 'AP needs cleanup',
      kind: 'tradeoff',
      title: 'AP is not free: you clean up afterwards',
      body: [
        'If both sides keep accepting writes, they can clash. Ana books seat 12A through n1, and Ben books the same seat through n3. Both bookings are accepted.',
        'Suppose this theatre decides that is acceptable. When the link comes back, the replicas exchange their writes and spot the clash. One booking is reversed, and that person gets an apology and is asked to choose again. That fix-up is called a **compensating transaction**.',
      ],
      callouts: [
        callout('anti-pattern', 'Treating CP and AP as labels', 'DDIA warns that the CP/AP classification has several flaws and is best avoided. Ask what each operation does during a partition instead.', ['f15']),
      ],
      facts: ['f15', 'f22'],
      scene: scene(
        'Both sides of the partition accepted a booking for seat 12A. After the link heals, the replicas detect the clash, Ben’s booking is reversed and he gets an apology. The seat, names and choice of booking are illustrative.',
        nodes({ n1: { state: 'active', badge: '12A → Ana' }, n2: { badge: '12A → Ana' }, n3: { state: 'slow', badge: '12A → Ana (Ben reversed)', sub: 'clash found' }, ua: { label: 'Ana', sub: 'booked 12A' }, ub: { label: 'Ben', sub: 'booked 12A', tag: 'sorry email' } }),
        [toA({ label: 'book 12A' }), ...links(false), toB({ label: 'book 12A' })],
        [packet('a-n1'), packet('b-n3', { delayMs: 300 }), packet('n1-n3', { style: 'replication', delayMs: 1200 }), packet('b-n3', { style: 'error', reverse: true, delayMs: 2400 })],
        ['request', 'replication', 'error'],
      ),
    }),
    step({
      id: 'small-print',
      short: 'CAP’s small print',
      kind: 'tradeoff',
      title: 'CAP is narrower than it sounds',
      body: [
        'Formally, CAP is about one consistency model, linearizability, and one fault: nodes that are alive but can’t reach each other. It says nothing about slow networks or crashed nodes.',
        'Its “availability” means every request a live replica receives eventually gets a real answer, so an error doesn’t count. Real systems can’t promise that, and a very slow reply is as bad as none. Many systems sold as “highly available” don’t meet CAP’s definition, so it’s more useful to think of a spectrum between consistency and availability.',
      ],
      facts: ['f10', 'f11', 'f16', 'f18'],
      scene: scene(
        'The partitioned store again, annotated with what CAP covers (a network partition) and what it ignores (slow links, dead nodes).',
        nodes({ n1: { tag: 'covered: partition' }, n2: { state: 'slow', tag: 'not covered: slow' }, n3: { state: 'dimmed', tag: 'not covered: crashed' } }),
        [toA({ active: false }), ...links(true), toB({ active: false })],
        cutPackets,
        ['replication', 'error'],
      ),
    }),
    step({
      id: 'causal-escape',
      short: 'A way out: causal',
      kind: 'case',
      title: 'Weaker models escape CAP',
      body: [
        'CAP only forbids *linearizable* data plus availability during a partition. Drop to a weaker model and the trade-off can change.',
        'Causal consistency keeps cause before effect without being linearizable, and CAP doesn’t apply to it. A causal design can keep serving requests locally on each side and hold any remote update until the updates it depends on have arrived. Built that way, it can stay available during the partition. It is the strongest model that allows this.',
      ],
      callouts: [
        callout('key-idea', 'Old idea, new name', 'Eric Brewer named the CAP theorem in 2000, but database designers had known this trade-off since the 1970s.', ['f14']),
      ],
      facts: ['f14', 'f23', 'f24'],
      scene: scene(
        'During the partition, each side serves its own clients locally. Remote updates are buffered until their prerequisites arrive.',
        nodes({ n1: { state: 'active', badge: 'serves locally' }, n2: { state: 'active', badge: 'serves locally' }, n3: { state: 'active', badge: 'buffers remote updates' } }),
        [toA({ bidirectional: true }), ...links(true), toB({ bidirectional: true })],
        [packet('a-n1'), packet('a-n1', { style: 'response', reverse: true, delayMs: 900 }), packet('b-n3', { delayMs: 300 }), packet('b-n3', { style: 'response', reverse: true, delayMs: 1200 }), ...cutPackets],
        ['request', 'response', 'error'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'When the network splits, decide per operation',
      body: [
        'Partitions are not optional. When one happens, a replica that is cut off either refuses (CP: the answers you get are linearizable, but some replicas are unavailable) or answers with what it has (AP: available but maybe stale). A CP design can keep the side that still holds authority working.',
        'When the network is healthy, a design can give you both. Decide per data item or rule: a balance check may refuse, a seat booking may accept and apologise later. And remember CAP’s narrow scope: it is a starting point, not a full design tool.',
      ],
      facts: ['f3', 'f6', 'f7', 'f12', 'f16', 'f17', 'f22', 'f25'],
      scene: scene(
        'The three replicas reconnected and in sync after the partition heals.',
        nodes({ n1: { state: 'active', badge: '$70' }, n2: { badge: '$70' }, n3: { badge: '$70', sub: 'caught up' } }),
        [toA(), ...links(false), toB({ active: false })],
        healthyPackets,
      ),
    }),
  ],
  wwh: {
    why: [
      'Networks fail, so replicas will sometimes be cut off from each other while still running.',
      'A replica that is cut off cannot both serve requests and promise it has the latest data, so you need to decide ahead of time what it does.',
    ],
    when: [
      'Prefer refusing (CP) where a wrong answer is worse than no answer, such as showing a bank balance.',
      'Prefer answering (AP) where staying up matters more and conflicts can be fixed later, such as with a compensating transaction.',
    ],
    whenNot: [
      'Don’t use CAP to describe a healthy network: then a system can be designed to be both consistent and fully available.',
      'Don’t rely on CP/AP labels to explain slow networks or crashed nodes; CAP covers only partitions and linearizability.',
    ],
    how: [
      'CP: the side that keeps authority (in this demo, the majority with n1) carries on; cut-off replicas wait or return errors rather than stale reads. Stricter designs block all writes.',
      'AP: let every replica keep serving, then sync the replicas and reconcile clashes when the partition heals.',
      'With multiple data centers, multi-leader replication keeps each site writable for its own clients during a split; with single-leader replication the follower site can’t write and its reads may be stale.',
    ],
    tradeoffs: [
      'CP: correct answers, but some clients get errors during the split.',
      'AP: replicas keep answering, but reads can be stale and conflicting writes need cleanup.',
      'Weaker models such as causal consistency can stay available without giving up all ordering.',
    ],
    facts: ['f3', 'f6', 'f7', 'f12', 'f16', 'f17', 'f20', 'f21', 'f22', 'f23', 'f25'],
  },
  quiz: [
    {
      q: 'A team says their store is “CA, so we don’t need a partition plan.” What is the problem?',
      options: [
        'Consistency and availability can never coexist',
        'Network failures will happen, so the design must say what replicas do during a partition',
        'CA stores are always too slow',
        'CAP only applies to single-node databases',
      ],
      answer: 1,
      explain: 'Network failure is unavoidable. While the network is fine, a design can give C and A together. The real question is how it behaves when replicas can’t reach each other.',
      facts: ['f3', 'f17'],
    },
    {
      q: 'n3 is cut off from n1 and n2. n3 returns an error to its clients rather than risk serving stale data. Which choice is this?',
      options: ['AP', 'CP', 'CA', 'Eventual consistency'],
      answer: 1,
      explain: 'Refusing requests so no client reads stale data gives up availability on the cut-off side to keep answers consistent. That is the CP choice, as in SDI1’s bank example.',
      facts: ['f6', 'f12'],
    },
    {
      q: 'Which statement about the CAP theorem is accurate?',
      options: [
        'It covers slow networks and crashed nodes as well as partitions',
        'It only considers linearizability and network partitions',
        'It says partition tolerance is optional for most systems',
        'It was first discovered in 2010',
      ],
      answer: 1,
      explain: 'Formally CAP is narrow: one consistency model (linearizability) and one fault (a network partition). It says nothing about network delays or dead nodes.',
      facts: ['f16'],
    },
  ],
  sources: [
    { id: 'f1', claim: "SDI1 defines the three CAP properties: consistency means all clients see the same data at the same time whichever node they connect to; availability means any client that requests data gets a response even if some nodes are down; partition tolerance means the system keeps operating despite a communication break between nodes.", cite: "SDI1 p.90" },
    { id: 'f2', claim: "CAP is often stated as: a distributed system cannot provide more than two of consistency, availability and partition tolerance at the same time, and stores are classified as CP, AP or CA.", cite: "SDI1 p.90" },
    { id: 'f3', claim: "Because network failure is unavoidable, a distributed system must tolerate network partitions, so a CA system cannot exist in real-world applications.", cite: "SDI1 p.91" },
    { id: 'f4', claim: "In SDI1's example, data is replicated on three nodes n1, n2 and n3; in the ideal case with no partition, a write to n1 is replicated to n2 and n3 and both consistency and availability are achieved.", cite: "SDI1 p.91" },
    { id: 'f5', claim: "When n3 is cut off from n1 and n2, writes to n1 or n2 cannot reach n3, and writes to n3 that have not yet propagated leave n1 and n2 with stale data.", cite: "SDI1 p.91" },
    { id: 'f6', claim: "A CP choice blocks all writes to n1 and n2 to avoid inconsistency, which makes the system unavailable; a bank that must show an up-to-date balance returns an error until the inconsistency is resolved.", cite: "SDI1 p.92" },
    { id: 'f7', claim: "An AP choice keeps accepting reads even though they may be stale, n1 and n2 keep accepting writes, and the data is synced to n3 when the partition heals.", cite: "SDI1 p.92" },
    { id: 'f8', claim: "During a partition some clients may not reach the leader; the system can stay available by letting them query reachable followers, giving up strong consistency, or keep strong consistency by failing reads that cannot reach the leader.", cite: "UDS p.106" },
    { id: 'f9', claim: "UDS notes that \"pick two out of three\" is misleading: network faults are a given and cannot be avoided, so the real choice is only between strong consistency and availability.", cite: "UDS p.106" },
    { id: 'f10', claim: "CAP's definition of availability requires every request to eventually get a response, but perfect availability is impossible in real systems and a very slow response is as bad as none, so many highly available systems do not count as available under CAP.", cite: "UDS pp.106–107" },
    { id: 'f11', claim: "CAP's definitions are so precise that its practical use is limited; it is more useful to treat availability and consistency as a spectrum, in which a CAP \"consistent and partition-tolerant\" system is just one point.", cite: "UDS p.107" },
    { id: 'f12', claim: "If an application requires linearizability and some replicas are disconnected from the others, some replicas cannot process requests while disconnected: they must wait until the network is fixed or return an error, and either way they become unavailable; if it does not require linearizability, each replica can process requests independently and stay available, but its behaviour is not linearizable.", cite: "DDIA p.349" },
    { id: 'f13', claim: "This problem applies to any linearizable database however it is implemented, and to any unreliable network, even inside one datacenter.", cite: "DDIA p.349" },
    { id: 'f14', claim: "The insight is popularly called the CAP theorem, named by Eric Brewer in 2000, although designers of distributed databases had known the trade-off since the 1970s.", cite: "DDIA p.349" },
    { id: 'f15', claim: "The CP and AP labels have several flaws, so DDIA advises avoiding that classification.", cite: "DDIA p.349" },
    { id: 'f16', claim: "Formally, CAP has a narrow scope: it covers one consistency model (linearizability) and one kind of fault (a network partition, where nodes are alive but disconnected), and says nothing about network delays or dead nodes.", cite: "DDIA pp.349–350" },
    { id: 'f17', claim: "\"Pick 2 of 3\" is misleading because a partition is a fault that happens or not, not a choice; while the network works a system can be both consistent and fully available, so a better phrasing is \"either Consistent or Available when Partitioned\".", cite: "DDIA p.350" },
    { id: 'f18', claim: "Discussions of CAP use contradictory definitions of availability, and many systems called highly available do not meet CAP's own definition of availability.", cite: "DDIA p.350" },
    { id: 'f19', claim: "In DDIA's two-datacenter example, the network inside each datacenter and from clients still works, but the link between the datacenters is interrupted.", cite: "DDIA p.348" },
    { id: 'f20', claim: "With single-leader replication, clients of the follower datacenter cannot reach the leader during the interruption, so they cannot write or make linearizable reads, only stale reads from the follower; an application that needs linearizable reads and writes becomes unavailable there.", cite: "DDIA p.348" },
    { id: 'f21', claim: "With multi-leader replication each datacenter keeps operating normally: writes are queued and exchanged when connectivity is restored.", cite: "DDIA p.348" },
    { id: 'f22', claim: "If two people concurrently register the same username or book the same seat, you can send one of them an apology and ask them to choose again; this kind of correction is called a compensating transaction.", cite: "DDIA p.343" },
    { id: 'f23', claim: "Causal consistency can be achieved without the cost of linearizability, and the CAP theorem does not apply to it; it is the strongest model that stays available during network failures.", cite: "DDIA p.355" },
    { id: 'f24', claim: "To maintain causality, a replica must have processed all causally preceding operations before processing a later one; if a preceding operation is missing, the later one waits until it has been processed.", cite: "DDIA p.355" },
    { id: 'f25', claim: "If clients can connect directly to the leader datacenter, the application keeps working normally there; only clients that can reach nothing but a follower datacenter see an outage until the link is repaired.", cite: "DDIA pp.348–349" },
  ],
}

export default lesson
