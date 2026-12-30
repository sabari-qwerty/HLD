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

// The services follow FoSA's Going, Going, Gone (GGG) auction kata (f13, f14, f26); the diagrams are simplified views. The new-engineer story in the
// "why gets lost" step is an illustrative scenario built on Nygard's blind-change warning (f21).
const bidder = (extra: Partial<DNode> = {}) => node('bidder', 'user', 'Bidders', 1, 2, { sub: 'many, online', ...extra })
const auctioneer = (extra: Partial<DNode> = {}) => node('auctioneer', 'user', 'Auctioneer', 1, 6, { sub: 'one per auction', ...extra })
const bidCapture = (extra: Partial<DNode> = {}) => node('bidcap', 'service', 'Bid Capture', 4, 2, extra)
const aucCapture = (extra: Partial<DNode> = {}) => node('auccap', 'service', 'Auctioneer Capture', 4, 6, extra)
const tracker = (extra: Partial<DNode> = {}) => node('tracker', 'service', 'Bid Tracker', 7, 4, extra)
const session = (extra: Partial<DNode> = {}) => node('session', 'service', 'Auction Session', 7, 7, { sub: 'runs each auction', ...extra })
const queue = (extra: Partial<DNode> = {}) => node('q', 'queue', 'Payment queue', 9, 4, extra)
const payment = (extra: Partial<DNode> = {}) => node('pay', 'service', 'Payment', 11, 4, { sub: 'FoSA example: 1 / 500 ms', ...extra })
const adr = (label: string, extra: Partial<DNode> = {}) => node('adr', 'note', label, 9, 1, extra)

const front = (active = true) => [
  edge('b-bc', 'bidder', 'bidcap', { active }),
  edge('a-ac', 'auctioneer', 'auccap', { active }),
  edge('bc-t', 'bidcap', 'tracker', { style: 'async', active }),
  edge('ac-t', 'auccap', 'tracker', { style: 'async', active }),
]
const ggg = (extra: { pay?: Partial<DNode>; q?: Partial<DNode>; tracker?: Partial<DNode> } = {}) => [
  bidder(), auctioneer(), bidCapture({ state: 'active' }), aucCapture({ state: 'active' }),
  tracker({ state: 'active', ...extra.tracker }), session({ state: 'active' }), queue(extra.q), payment(extra.pay),
]

const lesson: Lesson = {
  num: 78,
  slug: 'choosing-a-style-adrs',
  title: 'Choosing a style + Architecture Decision Records',
  summary: 'Pick an architecture style from the problem’s needs rather than from fashion, then write down why in a short Architecture Decision Record so the reasoning survives.',
  level: 'Intermediate',
  minutes: 12,
  prereqs: ['architecture-characteristics', 'monolithic-styles', 'service-based-microservices', 'event-driven-space-based-architecture'],
  learn: [
    'Why “it depends” is the honest answer',
    'The inputs to gather before choosing a style',
    'Monolith or distributed, data, sync or async',
    'Write an ADR: context, decision, consequences',
    'Aim for the least worst set of trade-offs',
  ],
  steps: [
    step({
      id: 'which-style',
      short: 'Which style?',
      kind: 'problem',
      title: 'An online auction needs an architecture',
      body: [
        'Your team is building **Going, Going, Gone**, an auction site from FoSA’s practice katas. Many bidders bid online, one auctioneer runs each auction, and a third-party payment provider handles payment once an auction ends.',
        'Layered, microkernel, microservices, event-driven... which one is right? FoSA’s honest answer is *it depends*. The choice comes from weighing architecture characteristics, the domain, strategic goals and more.',
      ],
      callouts: [
        callout('key-idea', 'The First Law', 'In FoSA’s words, everything in software architecture is a trade-off.', ['f2']),
      ],
      facts: ['f1', 'f2', 'f13', 'f26'],
      scene: scene(
        'Simplified view: bidders and an auctioneer on the left, a payment provider on the right, and an empty middle where the architecture should go.',
        [bidder(), auctioneer(), node('unknown', 'note', 'Which style?', 6, 4, { sub: 'it depends' }), payment({ sub: 'third party' })],
        [edge('b-u', 'bidder', 'unknown'), edge('a-u', 'auctioneer', 'unknown'), edge('u-p', 'unknown', 'pay')],
        [],
        ['request'],
      ),
    }),
    step({
      id: 'follow-fashion',
      short: 'Follow the fashion',
      kind: 'naive',
      title: 'First try: pick what everyone is talking about',
      body: [
        'A beginner picks the style that is popular this year, draws the boxes, and moves on. The diagram is the only thing that gets saved.',
        'Fashions do shift: styles change as teams learn from past pain and as new tools appear. FoSA says to understand the trends so you know when to follow them and when to make an exception, not to adopt them blindly.',
      ],
      callouts: [
        callout('anti-pattern', 'Chasing every “-ility”', 'Trying to support too many characteristics at once leads to generic designs that become unwieldy.', ['f16']),
      ],
      whatChanged: ['+ A style chosen by popularity', 'Only the diagram is kept'],
      facts: ['f4', 'f16'],
      scene: scene(
        'The team picks the trending style and saves only the box diagram.',
        [bidder(), auctioneer(), node('trend', 'note', 'Trending style', 6, 4, { state: 'slow', sub: 'chosen because popular' }), payment({ sub: 'third party' })],
        [edge('b-t', 'bidder', 'trend', { active: true }), edge('a-t', 'auctioneer', 'trend', { active: true }), edge('t-p', 'trend', 'pay', { active: true })],
        [packet('b-t'), packet('t-p', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'gather-inputs',
      short: 'Gather the inputs',
      kind: 'technique',
      title: 'Know what you are designing for',
      body: [
        'Before choosing, FoSA lists what to understand: the **domain**, the **architecture characteristics** that shape the structure, the **data architecture**, **organizational factors** such as a cloud vendor’s cost, and how the **teams, process and operations** work.',
        'There is no one-size-fits-all scalable architecture. A design for large scale is usually specific to its application.',
      ],
      whatChanged: ['+ Domain, characteristics, data, org, teams'],
      facts: ['f5', 'f18'],
      scene: scene(
        'The five inputs shown here feed the decision: domain, characteristics, data, organization and teams.',
        [
          node('dom', 'note', 'Domain', 1, 1),
          node('char', 'note', 'Characteristics', 1, 4, { sub: 'scale, availability…' }),
          node('data', 'database', 'Data architecture', 1, 7),
          node('org', 'note', 'Organization', 11, 2, { sub: 'budget, vendors' }),
          node('team', 'note', 'Teams & ops', 11, 6),
          node('choice', 'service', 'Style decision', 6, 4, { state: 'active' }),
        ],
        ['dom', 'char', 'data', 'org', 'team'].map((id) => edge(`${id}-c`, id, 'choice', { active: true })),
        ['dom', 'char', 'data', 'org', 'team'].map((id, i) => packet(`${id}-c`, { delayMs: i * 250 })),
        ['request'],
      ),
    }),
    step({
      id: 'match-shape',
      short: 'Match the shape',
      kind: 'technique',
      title: 'Let the domain’s shape suggest the style',
      body: [
        'Some problems already look like a style. A system that needs **customization** maps onto a **microkernel**: a core plus one plug-in per customization. FoSA uses this for its Silicon Sandwiches kata.',
        'Some problems clash with a style. An insurance app of multipage forms, where each page depends on the last, is tightly coupled, and FoSA says it would be hard to model in microservices, which spread work across many small, separate services. FoSA suggests service-based architecture instead. Its fewer, coarser services can keep the dependent steps together.',
      ],
      callouts: [
        callout('good-to-know', 'Domain/architecture isomorphism', 'FoSA’s name for a problem domain whose structure matches an architecture’s topology.', ['f6']),
      ],
      whatChanged: ['+ Core system', '+ Plug-ins for customizations'],
      facts: ['f6', 'f12', 'f27'],
      scene: scene(
        'A microkernel: one core system with separate plug-ins for each customization, as in FoSA’s Silicon Sandwiches example.',
        [
          node('core', 'server', 'Core system', 6, 4, { state: 'active', sub: 'domain components' }),
          node('coredb', 'database', 'Core DB', 6, 7),
          node('p1', 'service', 'Plug-in A', 2, 1, { state: 'new', sub: 'customization' }),
          node('p2', 'service', 'Plug-in B', 10, 1, { state: 'new', sub: 'customization' }),
          node('p3', 'service', 'Plug-in C', 2, 7, { state: 'new', sub: 'customization' }),
        ],
        [
          edge('c-db', 'core', 'coredb', { active: true }),
          edge('c-p1', 'core', 'p1', { active: true }),
          edge('c-p2', 'core', 'p2', { active: true }),
          edge('c-p3', 'core', 'p3', { active: true }),
        ],
        [packet('c-p1'), packet('c-p2', { delayMs: 300 }), packet('c-p3', { delayMs: 600 })],
        ['request'],
      ),
    }),
    step({
      id: 'one-or-many',
      short: 'Monolith or not',
      kind: 'technique',
      title: 'One set of characteristics, or several?',
      body: [
        'Ask whether one set of characteristics fits the whole system. If it does, a monolith is suitable, though other factors may still push you toward distribution. Silicon Sandwiches needed only one set and had no big budget, so a monolith appealed.',
        'GGG is different. Bidders and the auctioneer need different availability and scale. Parts with differing characteristics point to a distributed design, and FoSA judges that microservices supports that difference better than a purely event-driven design.',
      ],
      whatChanged: ['+ Bid Capture, Auctioneer Capture, Bid Tracker', '+ Auction Session → Payment'],
      facts: ['f7', 'f11', 'f13', 'f26'],
      scene: scene(
        'First sketch, simplified (FoSA’s design also has bid and video streaming): separate capture services for bidders and the auctioneer feed a Bid Tracker, and in this sketch the Auction Session calls Payment directly.',
        [
          bidder(), auctioneer(),
          bidCapture({ state: 'new', badge: 'high scale' }), aucCapture({ state: 'new', badge: 'different needs' }),
          tracker({ state: 'new' }), session({ state: 'new' }), payment({ sub: 'third party' }),
        ],
        [...front(), edge('t-p', 'session', 'pay', { active: true })],
        [packet('b-bc', { count: 3 }), packet('a-ac'), packet('bc-t', { style: 'async', delayMs: 900 }), packet('ac-t', { style: 'async', delayMs: 900 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'data-and-calls',
      short: 'Data and calls',
      kind: 'technique',
      title: 'Decide where data lives and how services talk',
      body: [
        'In a distributed design, decide which services keep data and how data flows to build each workflow.',
        'Then choose communication. FoSA’s rule is **synchronous by default, asynchronous when necessary**. GGG has a case where it is necessary. FoSA’s example assumes Payment can take only one payment every 500 ms. If many auctions end together, synchronous calls would time out. FoSA puts a message queue in front of Payment to add reliability at that fragile point.',
      ],
      callouts: [
        callout('warning', 'Async has a price', 'Asynchronous calls can help performance and scale, but they bring data synchronization problems, deadlocks, race conditions and harder debugging.', ['f9']),
      ],
      whatChanged: ['+ Payment queue (async)'],
      metrics: [metric('pay-rate', 'Assumed Payment rate (FoSA example)', '1 per 500 ms', ['f14'], true)],
      facts: ['f8', 'f9', 'f14', 'f26'],
      scene: scene(
        'Simplified view: bids reach the Bid Tracker asynchronously, and a queue between Auction Session and Payment buffers the burst when many auctions end at once.',
        ggg({ q: { state: 'new', badge: 'buffers the burst' }, pay: { state: 'active' } }),
        [...front(), edge('t-q', 'session', 'q', { style: 'async', active: true }), edge('q-p', 'q', 'pay', { style: 'async', active: true })],
        [packet('t-q', { style: 'async', count: 4 }), packet('q-p', { style: 'async', delayMs: 900, durationMs: 1400 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'why-lost',
      short: 'The why gets lost',
      kind: 'break',
      title: 'A year later, nobody remembers why the queue is there',
      body: [
        'Only the diagram was saved. A new engineer sees a queue between Auction Session and Payment, thinks it is needless complexity, and replaces it with a direct call. In this illustrative story, the next time many auctions close together, payment calls start timing out.',
        'Without the reasoning, a newcomer can only blindly accept a past decision or blindly change it. Changing it can quietly break a requirement nobody tested.',
      ],
      callouts: [
        callout('key-idea', 'The Second Law', 'Why is more important than how. An architect can work out how an unfamiliar system is built from its structure, but will struggle to explain why. The why is what gets lost.', ['f3']),
      ],
      whatChanged: ['− Payment queue (removed)'],
      facts: ['f3', 'f14', 'f17', 'f21'],
      scene: scene(
        'Illustrative: the queue was removed, so a burst of synchronous payment calls times out at the Payment service.',
        [bidder(), auctioneer(), bidCapture({ state: 'active' }), aucCapture({ state: 'active' }), tracker({ state: 'active' }), session({ state: 'slow', tag: 'calls directly now' }), payment({ state: 'failed', badge: 'timeouts' })],
        [...front(), edge('t-p', 'session', 'pay', { style: 'error', active: true })],
        [packet('t-p', { style: 'error', count: 4, dropAt: 0.85 })],
        ['request', 'async', 'error'],
      ),
    }),
    step({
      id: 'write-adr',
      short: 'Write an ADR',
      kind: 'technique',
      title: 'Write the why down: an Architecture Decision Record',
      body: [
        'An **ADR** is a short text file, kept close to the code, that records one significant decision and its reasoning. Write one for decisions that affect structure, non-functional characteristics, dependencies, interfaces or construction techniques.',
        'Nygard’s format has a title and four parts. **Context**: the forces at play, as neutral facts. **Decision**: “We will …”. **Status**. **Consequences**: everything that follows, good and bad.',
      ],
      callouts: [
        callout('good-to-know', 'Part of the output', 'FoSA lists ADRs for the hardest parts of the design as one output of choosing a style, alongside the topology and fitness functions.', ['f10']),
      ],
      whatChanged: ['+ ADR 7: Queue in front of Payment (illustrative number)'],
      facts: ['f10', 'f19', 'f20', 'f22', 'f23'],
      scene: scene(
        'An ADR note sits beside the queue: context, decision, status and consequences. The ADR number is illustrative.',
        ggg({ q: { state: 'active', tag: 'see ADR 7' }, pay: { state: 'active' } }).concat(
          adr('ADR 7: Queue before Payment', { state: 'new', sub: 'Context · Decision · Status · Consequences' }),
        ),
        [...front(), edge('t-q', 'session', 'q', { style: 'async', active: true }), edge('q-p', 'q', 'pay', { style: 'async', active: true }), edge('adr-q', 'adr', 'q', { style: 'async', label: 'why' })],
        [packet('t-q', { style: 'async', count: 3 }), packet('q-p', { style: 'async', delayMs: 900 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'adr-lifecycle',
      short: 'Supersede, don’t erase',
      kind: 'technique',
      title: 'Decisions change. Keep the history.',
      body: [
        'In Nygard’s convention, an ADR may be **proposed** while stakeholders have not agreed yet, and **accepted** once they do. A later ADR that changes it may mark it **deprecated** or **superseded**, with a pointer to the new one. If the decision is reversed, the old record stays, marked superseded: it still matters that it *was* the decision. ADRs are numbered in order, and numbers are not reused.',
        'Keep each one to a page or two, written as a conversation with a future developer. One record’s consequences often become the next record’s context.',
      ],
      whatChanged: ['ADR 7 → superseded by ADR 12 (illustrative)'],
      facts: ['f20', 'f24', 'f25'],
      scene: scene(
        'Illustrative ADR history: an accepted record is later superseded by a newer one, and both remain in the repository.',
        [
          node('a3', 'note', 'ADR 3: Microservices', 2, 2, { tag: 'accepted' }),
          node('a7', 'note', 'ADR 7: Payment queue', 6, 2, { state: 'dimmed', tag: 'superseded' }),
          node('a12', 'note', 'ADR 12: New payment flow', 10, 2, { state: 'new', tag: 'accepted' }),
          node('repo', 'storage', 'Repository', 6, 6, { sub: 'doc/adr/' }),
        ],
        [
          edge('a3-a7', 'a3', 'a7', { style: 'async', label: 'context for', active: true }),
          edge('a7-a12', 'a7', 'a12', { style: 'async', label: 'superseded by', active: true }),
          edge('a3-r', 'a3', 'repo'), edge('a7-r', 'a7', 'repo'), edge('a12-r', 'a12', 'repo'),
        ],
        [packet('a3-a7', { style: 'async' }), packet('a7-a12', { style: 'async', delayMs: 900 })],
        ['async', 'request'],
      ),
    }),
    step({
      id: 'least-worst',
      short: 'Least worst',
      kind: 'tradeoff',
      title: 'There is no correct design, only the least worst',
      body: [
        'FoSA says its own GGG design is not the “correct” one or the only one. It just seems to have the least worst set of trade-offs. The queue adds reliability where Payment is fragile, but asynchronous messaging brings its own synchronization and debugging headaches.',
        'An ADR is how you show your trade-offs. When FoSA’s authors kept only the diagrams from student exercises, they lost the trade-offs, and those were the more interesting half.',
      ],
      facts: ['f9', 'f14', 'f15', 'f16', 'f17', 'f26'],
      scene: scene(
        'A simplified view of the GGG design (FoSA’s also has bid and video streaming) with its ADRs: every box and queue is a trade-off someone chose on purpose.',
        ggg({ q: { state: 'active' }, pay: { state: 'active' } }).concat(adr('ADRs: why each box', { state: 'active' })),
        [...front(), edge('t-q', 'session', 'q', { style: 'async', active: true }), edge('q-p', 'q', 'pay', { style: 'async', active: true }), edge('adr-q', 'adr', 'q', { style: 'async' })],
        [packet('b-bc'), packet('bc-t', { style: 'async', delayMs: 900 }), packet('t-q', { style: 'async', delayMs: 1800 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Choose on purpose, then write down why',
      body: [
        'Start from the problem, not the fashion: domain, characteristics, data, organization and teams. Use FoSA’s heuristic: one set of characteristics that fits everything suggests a monolith, and parts that need different ones suggest a distributed design. Then decide where data lives, and default to synchronous calls unless you need asynchronous ones.',
        'Record each hard decision in an ADR. If a later decision reverses it, keep the old record and mark it superseded instead of erasing it. Aim for the least worst set of trade-offs, and leave the why where the next engineer will find it.',
      ],
      facts: ['f5', 'f7', 'f8', 'f9', 'f10', 'f15', 'f16', 'f20', 'f24'],
      scene: scene(
        'Inputs lead to a style, the style leads to a design, and ADRs record why.',
        [
          node('in', 'note', 'Inputs', 1, 4, { sub: 'domain, -ilities, data, org' }),
          node('style', 'service', 'Style', 4, 4, { state: 'active', sub: 'monolith or distributed' }),
          node('design', 'server', 'Design', 7, 4, { state: 'active', sub: 'data + sync/async' }),
          node('rec', 'note', 'ADRs', 10, 4, { state: 'new', sub: 'the why' }),
        ],
        [edge('i-s', 'in', 'style', { active: true }), edge('s-d', 'style', 'design', { active: true }), edge('d-r', 'design', 'rec', { style: 'async', active: true })],
        [packet('i-s'), packet('s-d', { delayMs: 900 }), packet('d-r', { style: 'async', delayMs: 1800 })],
        ['request', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Choosing a style is contextual: it depends on architecture characteristics, the domain, strategic goals and more, and every choice is a trade-off.',
      'An architect can work out how a system is built from its structure; the why is what gets lost, and without it newcomers can only blindly accept or blindly change a decision.',
    ],
    when: [
      'Choose a style once you understand the system’s domain, characteristics, data, organization and teams, and revisit it as those change: teams often migrate from one style to another.',
      'Write an ADR for architecturally significant decisions: those that affect structure, non-functional characteristics, dependencies, interfaces or construction techniques.',
    ],
    whenNot: [
      'Do not pick a style because it is fashionable; understand trends so you know when to follow them and when to make an exception.',
      'Do not reach for asynchronous communication by default; FoSA advises synchronous unless asynchronous is necessary.',
    ],
    how: [
      'Ask whether one set of characteristics fits the whole system (monolith) or parts need different ones (distributed).',
      'Look for a domain whose shape matches a style, such as customization mapping to microkernel plug-ins.',
      'Decide where data lives and how services communicate.',
      'Record each hard decision as a short ADR with Context, Decision, Status and Consequences, and when a decision is reversed, keep the old record and mark it superseded.',
    ],
    tradeoffs: [
      'There is no best design, only a least worst set of trade-offs.',
      'Async messaging can protect a fragile service and help scale, but adds synchronization problems, race conditions and harder debugging.',
      'ADRs cost writing time, but they preserve the reasoning that diagrams alone lose.',
    ],
    facts: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f14', 'f15', 'f16', 'f17', 'f21', 'f22', 'f23', 'f24', 'f28'],
  },
  quiz: [
    {
      q: 'Bidders and the auctioneer in an auction system need very different availability and scale. What does that suggest?',
      options: [
        'A single monolith, because one deployment is simpler',
        'A distributed architecture, because parts need differing characteristics',
        'No architecture decision is needed yet',
        'A layered architecture with one database',
      ],
      answer: 1,
      explain: 'FoSA’s heuristic: if one set of characteristics fits the whole system, a monolith is suitable. Parts that need different characteristics point to a distributed architecture.',
      facts: ['f7', 'f13'],
    },
    {
      q: 'Which section of Nygard’s ADR format lists every result of the decision, both good and bad?',
      options: ['Context', 'Decision', 'Status', 'Consequences'],
      answer: 3,
      explain: 'Consequences describe the resulting context after the decision, including positive, negative and neutral effects. Context describes the forces before it.',
      facts: ['f23'],
    },
    {
      q: 'A decision recorded in ADR 7 is reversed by a new decision. What should happen to ADR 7?',
      options: [
        'Delete it so nobody follows the old advice',
        'Edit it in place to describe the new decision',
        'Keep it, mark it superseded, and point to the new ADR',
        'Give the new decision the number 7',
      ],
      answer: 2,
      explain: 'The original record is kept unchanged except for its status, which becomes superseded with a reference to the replacement. Numbers are not reused.',
      facts: ['f20', 'f24'],
    },
  ],
  sources: [
    { id: 'f1', claim: "FoSA's answer to \"which architecture style should I use?\" is \"it depends\": the choice is highly contextual and comes after analysing trade-offs among architecture characteristics, domain considerations, strategic goals and other factors.", cite: "FoSA p.226" },
    { id: 'f2', claim: "FoSA's First Law of Software Architecture is that everything in software architecture is a trade-off.", cite: "FoSA p.17" },
    { id: 'f3', claim: "FoSA's Second Law is that why is more important than how: an architect looking at an unfamiliar system can work out how its structure works but will struggle to explain why certain choices were made.", cite: "FoSA p.18" },
    { id: 'f4', claim: "Preferred architecture styles shift over time, driven by lessons from past systems, a constantly changing ecosystem, new capabilities and an accelerating rate of change; FoSA says architects should understand current trends so they can decide when to follow them and when to make exceptions.", cite: "FoSA pp.226–227" },
    { id: 'f5', claim: "FoSA lists what an architect should understand before choosing a style: the domain, the architecture characteristics that affect structure, the data architecture, organizational factors (for example the cost of a cloud vendor), knowledge of the process, teams and operations, and domain/architecture isomorphism.", cite: "FoSA pp.227–228" },
    { id: 'f6', claim: "Some domains match an architecture's topology: microkernel suits a system that needs customizability, because customizations can be plug-ins; a domain with heavy semantic coupling, such as an insurance application of multipage forms that each depend on earlier pages, would be hard to model in microservices, and a less coupled style such as service-based architecture would suit it better.", cite: "FoSA p.228" },
    { id: 'f7', claim: "An architect must decide monolith versus distributed: if a single set of architecture characteristics is enough, a monolith is suitable (although other factors may still push toward distributed), whereas parts that need differing characteristics imply a distributed architecture.", cite: "FoSA p.228" },
    { id: 'f8', claim: "In a monolith, architects commonly assume a single relational database or a few; in a distributed architecture the architect must decide which services persist data and how data flows through the architecture to build workflows.", cite: "FoSA p.228" },
    { id: 'f9', claim: "Synchronous communication is more convenient in most cases but can lead to scalability, reliability and other problems; asynchronous communication can help performance and scale but brings data synchronization, deadlocks, race conditions and harder debugging, so FoSA advises synchronous by default and asynchronous when necessary.", cite: "FoSA pp.228–229" },
    { id: 'f10', claim: "FoSA says the output of the style-selection process is the architecture topology (the chosen style and hybrids), architecture decision records about the parts of the design that took the most effort, and fitness functions that protect important principles and operational characteristics.", cite: "FoSA p.229" },
    { id: 'f11', claim: "In the Silicon Sandwiches kata, the analysis found a single quantum was sufficient, and because it is a simple application without a huge budget, a monolith appeals.", cite: "FoSA p.229" },
    { id: 'f12', claim: "Because Silicon Sandwiches needs customizability, domain/architecture isomorphism suggests a microkernel design in which each customization is a plug-in.", cite: "FoSA pp.230–231" },
    { id: 'f13', claim: "The Going, Going, Gone (GGG) auction kata needs differing architecture characteristics for different parts, for example availability and scalability differ between auctioneer and bidder; of the candidate styles, FoSA judges that microservices better supports differing operational characteristics than a purely event-driven design.", cite: "FoSA p.232" },
    { id: 'f14', claim: "In FoSA's GGG design, if the Payment service can only process a new payment every 500 ms and many auctions end at the same time, synchronous calls between services would cause timeouts and other reliability problems; using message queues adds reliability to that fragile part.", cite: "FoSA p.234" },
    { id: 'f15', claim: "FoSA says its GGG design is not the \"correct\" design or the only one, but it seems to have the least worst set of trade-offs.", cite: "FoSA p.235" },
    { id: 'f16', claim: "FoSA advises never aiming for the best architecture but for the least worst one, and warns that trying to support too many architecture characteristics leads to generic, unwieldy designs.", cite: "FoSA p.54" },
    { id: 'f17', claim: "When FoSA's authors kept only the diagrams from timed kata exercises, they had captured how teams solved the problem but not the architecture decision records; the why was more interesting because it holds the trade-offs considered, so keeping only the how is half the story.", cite: "FoSA pp.18, 258" },
    { id: 'f18', claim: "There is no generic, one-size-fits-all scalable architecture; the architecture of systems that operate at large scale is usually highly specific to the application.", cite: "DDIA p.38" },
    { id: 'f19', claim: "Architectural decisions are design decisions that address architecturally significant requirements; they are perceived as hard to make and/or costly to change.", cite: "Wikipedia: Architectural decision (lead)" },
    { id: 'f20', claim: "An Architecture Decision Record (ADR) is a lightweight file kept as close to the code as possible that summarizes a decision and the reasoning behind it; if the decision changes, the original ADR is kept unchanged and a new ADR is written.", cite: "Wikipedia: Architectural decision § Decision documentation" },
    { id: 'f21', claim: "Nygard notes that a newcomer who does not understand the rationale or consequences of a past decision can only blindly accept it or blindly change it, and blindly changing it can damage the project, for example when the decision supported a non-functional requirement that has not been tested yet.", cite: "Paper: Nygard, \"Documenting Architecture Decisions\" (Cognitect blog, 2011), cited by Wikipedia: Architectural decision" },
    { id: 'f22', claim: "Nygard proposes keeping records for \"architecturally significant\" decisions, those that affect the structure, non-functional characteristics, dependencies, interfaces or construction techniques, as short text files in the project repository.", cite: "Paper: Nygard, \"Documenting Architecture Decisions\" (Cognitect blog, 2011), cited by Wikipedia: Architectural decision" },
    { id: 'f23', claim: "Nygard's ADR format has a title (a short noun phrase), Context (the forces at play, stated as neutral facts), Decision (the response, in active voice: \"We will …\"), Status and Consequences; consequences list everything that follows from the decision, not just the positive effects.", cite: "Paper: Nygard, \"Documenting Architecture Decisions\" (Cognitect blog, 2011), cited by Wikipedia: Architectural decision" },
    { id: 'f24', claim: "In Nygard's convention a decision may be \"proposed\" if stakeholders have not agreed with it yet, or \"accepted\" once it is agreed; if a later ADR changes or reverses a decision, it may be marked \"deprecated\" or \"superseded\" with a reference to its replacement; ADRs are numbered sequentially and monotonically, numbers are not reused, and a reversed decision is kept but marked superseded, because it is still relevant to know that it was the decision.", cite: "Paper: Nygard, \"Documenting Architecture Decisions\" (Cognitect blog, 2011), cited by Wikipedia: Architectural decision" },
    { id: 'f25', claim: "Nygard suggests each ADR be one or two pages long, written as a conversation with a future developer, and notes that the consequences of one ADR are very likely to become the context for later ones.", cite: "Paper: Nygard, \"Documenting Architecture Decisions\" (Cognitect blog, 2011), cited by Wikipedia: Architectural decision" },
    { id: 'f26', claim: "In FoSA's microservices design for GGG there are three user interfaces (numerous online bidders, one auctioneer per auction, and a read-only video and bid streamer); its services are Bid Capture (sends bids asynchronously to Bid Tracker), Bid Streamer, Bid Tracker (both inbound connections asynchronous), Auctioneer Capture, Auction Session (manages the workflow of individual auctions), Payment (a third-party payment provider that handles payment after Auction Session completes the auction), Video Capture and Video Streamer.", cite: "FoSA pp.233–234" },
    { id: 'f27', claim: "Service-based architecture is a distributed hybrid whose services are typically coarse-grained, independently deployed \"portions of an application\" called domain services, usually sharing one monolithic database.", cite: "FoSA p.133" },
    { id: 'f28', claim: "Teams often find they need to migrate their architecture from one pattern to another, for example from a monolith that was easy and fast to bootstrap to a more modern architecture; Agile methods support such restructuring through tight feedback loops and techniques like the Strangler Pattern and feature toggles.", cite: "FoSA p.17" },
  ],
}

export default lesson
