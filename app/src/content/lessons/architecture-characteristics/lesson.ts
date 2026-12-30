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

// The scenario is FoSA's Silicon Sandwiches kata (f19). Node names and badges are an illustrative sketch of it.
const users = (extra: Partial<DNode> = {}) => node('users', 'user', 'Customers', 0, 4, extra)
const site = (extra: Partial<DNode> = {}) => node('site', 'client', 'Order site', 3, 4, { sub: 'web + mobile', ...extra })
const app = (extra: Partial<DNode> = {}) => node('app', 'server', 'Ordering app', 6, 4, extra)
const maps = (extra: Partial<DNode> = {}) => node('maps', 'service', 'Mapping API', 10, 1, { sub: 'external, traffic', ...extra })
const pay = (extra: Partial<DNode> = {}) => node('pay', 'service', 'Payments', 10, 4, extra)
const db = (extra: Partial<DNode> = {}) => node('db', 'database', 'Orders DB', 10, 7, extra)
const shop = (o: { users?: Partial<DNode>; site?: Partial<DNode>; app?: Partial<DNode>; maps?: Partial<DNode>; pay?: Partial<DNode>; db?: Partial<DNode> } = {}) =>
  [users(o.users), site(o.site), app(o.app), maps(o.maps), pay(o.pay), db(o.db)]
const wires = (extra: (id: string) => Partial<DEdge> = () => ({})) => [
  edge('u-s', 'users', 'site', extra('u-s')),
  edge('s-a', 'site', 'app', extra('s-a')),
  edge('a-m', 'app', 'maps', extra('a-m')),
  edge('a-p', 'app', 'pay', extra('a-p')),
  edge('a-d', 'app', 'db', extra('a-d')),
]

const lesson: Lesson = {
  num: 70,
  slug: 'architecture-characteristics',
  title: 'Architecture characteristics (the "-ilities") & trade-off thinking',
  summary: 'Turn a business request into the few "-ilities" that shape the structure, find the hidden ones, and accept that every choice trades against another.',
  level: 'Intermediate',
  minutes: 12,
  prereqs: ['the-three-goals', 'hld-framework'],
  learn: [
    'What makes something an architecture characteristic',
    'Spot implicit "-ilities" the requirements never mention',
    'Translate business concerns into characteristics',
    'Keep the list short and aim for the least worst design',
    'Measure characteristics and scope them per part of the system',
  ],
  steps: [
    step({
      id: 'sandwich-brief',
      short: 'The sandwich brief',
      kind: 'problem',
      title: 'A sandwich shop wants to sell online',
      body: [
        'A national sandwich chain wants online ordering next to its phone orders. Users: thousands today, perhaps millions one day. Customers get a pickup time and directions from external mapping services with traffic data. There are national and local daily specials, and people can pay online, in person, or on delivery.',
        'That list says *what* the system must do. It says almost nothing about *how well* it must do it. That second list is your job as the architect.',
      ],
      callouts: [
        callout('key-idea', 'Two kinds of requirement', 'Domain requirements say what the app does. **Architecture characteristics** give the operational and design criteria for success, such as a required level of performance, which often does not appear in a requirements document.', ['f1', 'f3']),
      ],
      facts: ['f1', 'f3', 'f19'],
      scene: scene(
        'Customers order through a site backed by one ordering app that calls an external mapping API, a payment service and an orders database. This is FoSA’s Silicon Sandwiches kata; the boxes are an illustrative sketch.',
        shop({ app: { state: 'active' } }),
        wires((id) => ({ active: id === 'u-s' || id === 's-a' })),
        [packet('u-s'), packet('s-a', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'want-everything',
      short: 'Want every -ility',
      kind: 'naive',
      title: 'First try: make it great at everything',
      body: [
        'A beginner opens a list of "-ilities" and ticks them all: scalable, elastic, secure, available, customizable, portable, extensible, and more. More boxes ticked must mean a better system.',
        'Nobody can argue against any single item. Who wants an insecure, unavailable shop?',
      ],
      whatChanged: ['+ Every characteristic on the list'],
      metrics: [metric('ilities', 'Characteristics targeted', '12')],
      facts: ['f8', 'f13'],
      scene: scene(
        'Every part of the shop is tagged with several demanding characteristics at once. The tags and the count of 12 are illustrative.',
        shop({
          site: { badge: 'accessible, portable' },
          app: { state: 'active', badge: 'scalable, elastic, extensible…' },
          maps: { badge: 'interoperable' },
          pay: { badge: 'max security' },
          db: { badge: 'archivable, recoverable' },
        }),
        wires(() => ({ active: true })),
        [packet('s-a'), packet('a-p', { delayMs: 900 }), packet('a-d', { delayMs: 1200 })],
        ['request'],
      ),
    }),
    step({
      id: 'vasa',
      short: 'Too heavy to float',
      kind: 'break',
      title: 'Every "-ility" you add makes the design heavier',
      body: [
        'Each characteristic you support adds design work and complexity. Worse, they push on each other. FoSA’s example: improving security will almost certainly cost some performance, because the app does extra on-the-fly encryption and indirection for hiding secrets on each request. So keep the set of structural priorities small.',
        'Support too many and you get a generic design that tries to solve every problem and becomes unwieldy before anyone has started on the sandwich domain itself.',
      ],
      callouts: [
        callout('anti-pattern', 'The Vasa', 'A Swedish warship built from 1626 to 1628 was meant to be both troop transport and gunship, with two decks and cannons twice the usual size. When it sailed into the harbor and fired a salute, it was top-heavy and capsized.', ['f14']),
      ],
      metrics: [metric('ilities', 'Characteristics targeted', '12')],
      facts: ['f5', 'f10', 'f11', 'f13', 'f14'],
      scene: scene(
        'The ordering app turns red under the weight of all the characteristics; the calls to payments slow down as security work piles up.',
        shop({
          app: { state: 'failed', badge: 'too complex' },
          pay: { state: 'slow', badge: 'security ↑ speed ↓' },
          site: { state: 'slow' },
        }),
        wires((id) => ({ active: id === 's-a' || id === 'a-p', style: id === 'a-p' ? 'error' : 'request' })),
        [packet('s-a', { count: 2 }), packet('a-p', { style: 'error', delayMs: 900, durationMs: 1800 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'three-tests',
      short: 'Three-part test',
      kind: 'technique',
      title: 'A characteristic must pass three tests',
      body: [
        'FoSA’s definition: an architecture characteristic (1) is a nondomain design consideration, (2) influences some structural part of the design, and (3) is critical or important to success.',
        'Take payments. If a third party processes cards, normal security hygiene such as encryption and hashing should be enough, so no special structure is needed. If the shop processes payments itself, the architect may isolate that work in its own module or service, and security starts to shape the architecture. FoSA adds that these two cases rarely settle it alone: past security incidents and the nature of the integration can still call for structural controls.',
      ],
      callouts: [
        callout('key-idea', 'Structure is the filter', 'Security matters in every system. It becomes an *architecture* characteristic when it needs something special in the structure.', ['f2', 'f4']),
      ],
      whatChanged: ['Payments: third party, standard hygiene'],
      facts: ['f2', 'f4', 'f24'],
      scene: scene(
        'Payments sit behind an external processor, so in this example standard hygiene on that call may be enough. The layout is illustrative.',
        shop({
          app: { state: 'active' },
          pay: { label: 'Payment processor', sub: 'third party', state: 'active', badge: 'standard hygiene' },
        }),
        wires((id) => ({ active: id === 'a-p', bidirectional: id === 'a-p' })),
        [packet('a-p'), packet('a-p', { style: 'response', reverse: true, delayMs: 900 })],
      ),
    }),
    step({
      id: 'read-between-lines',
      short: 'Read between lines',
      kind: 'technique',
      title: 'Decode the domain: explicit and implicit',
      body: [
        '"Thousands, perhaps millions of users" never says *scalability*, yet that is what it means. That one is **explicit**: it sits in the brief, in domain language.',
        'Now ask how a sandwich shop’s traffic behaves. Almost certainly it spikes around mealtimes. That calls for **elasticity**, the ability to handle bursts, which no requirement mentions. Availability, reliability and security are **implicit** too: they rarely appear in requirements but nearly every system needs them.',
      ],
      callouts: [
        callout('good-to-know', 'Scalable is not elastic', 'A hotel booking site may see steady traffic: scalable, not very elastic. A concert ticket site is flooded the moment tickets go on sale.', ['f22']),
      ],
      whatChanged: ['+ Scalability (explicit)', '+ Elasticity (implicit)', '+ Availability, reliability (implicit)'],
      metrics: [metric('users', 'Users in the brief', 'Thousands today, potentially millions', ['f19'])],
      facts: ['f6', 'f20', 'f21', 'f22'],
      scene: scene(
        'A lunchtime burst of customers hits the order site at once. The ordering app is tagged elastic and scalable. The burst size is illustrative.',
        shop({
          users: { state: 'active', tag: 'lunch rush' },
          site: { state: 'active' },
          app: { state: 'active', badge: 'scalable + elastic' },
        }),
        wires((id) => ({ active: id === 'u-s' || id === 's-a' })),
        [packet('u-s', { count: 4, durationMs: 700 }), packet('s-a', { count: 4, delayMs: 500, durationMs: 700 })],
        ['request'],
      ),
    }),
    step({
      id: 'translate',
      short: 'Translate the asks',
      kind: 'technique',
      title: 'Translate business words into "-ilities"',
      body: [
        'Stakeholders say "time to market" or "user satisfaction". Architects say "deployability" or "fault tolerance". The two sides easily get lost in translation.',
        'FoSA gives a translation table. Time to market maps to agility, testability and deployability. User satisfaction maps to performance, availability, fault tolerance, testability, deployability, agility and security.',
      ],
      callouts: [
        callout('warning', 'Don’t keep only one ingredient', 'Agility alone is not time to market. You need agility **and** testability **and** deployability; dropping one is like forgetting the flour in a cake.', ['f17']),
      ],
      facts: ['f16', 'f17'],
      scene: scene(
        'The business asks for fast feature delivery; the architect writes down agility, testability and deployability next to the ordering app. The labels follow FoSA’s Table 5-1.',
        [
          node('biz', 'user', 'Stakeholder', 1, 2, { tag: '"time to market"' }),
          node('arch', 'user', 'Architect', 1, 6, { tag: 'translates' }),
          app({ state: 'active', x: 6, y: 4, badge: 'agility + testability + deployability' }),
          node('note', 'note', 'Table 5-1', 10, 4, { sub: 'domain concern → characteristics' }),
        ],
        [edge('b-a', 'biz', 'arch', { label: 'what we want', active: true }), edge('ar-app', 'arch', 'app', { label: 'what to build for', active: true })],
        [packet('b-a'), packet('ar-app', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'top-three',
      short: 'Pick the top three',
      kind: 'technique',
      title: 'Keep the list short: three priorities, then a cutting exercise',
      body: [
        'Ranking a whole list rarely works: stakeholders hardly ever agree on every position. FoSA suggests asking them to pick the **top three** from the final list, in any order. That is easier to agree on and starts the right conversation.',
        'The full list stays; the three are the stakeholders’ priorities, not a hard cap. Separately, once you have a first pass, try a thought exercise: which characteristic would you drop if you had to? For the sandwich shop, the book says customizability or performance could go. Customizability can live in the application design instead.',
      ],
      whatChanged: ['Stakeholder priorities: scalability, elasticity, availability (an illustrative pick)', 'Cutting exercise: − Customizability → handled in code design'],
      metrics: [metric('ilities', 'Stakeholder priorities', '3', ['f15'], true)],
      facts: ['f15', 'f26'],
      scene: scene(
        'The ordering app is tagged with the stakeholders’ three priorities from the final list; the other parts rely on standard design. The chosen three are illustrative.',
        shop({ app: { state: 'active', badge: '3 priorities' }, users: { state: 'active' }, site: { state: 'active' } }),
        wires((id) => ({ active: id !== 'a-m' })),
        [packet('u-s'), packet('s-a', { delayMs: 900 }), packet('a-d', { delayMs: 1800 })],
        ['request'],
      ),
    }),
    step({
      id: 'least-worst',
      short: 'The least worst',
      kind: 'tradeoff',
      title: 'Aim for the least worst, not the best',
      body: [
        'Every option costs something. Local specials could be built as a plug-in (microkernel) architecture, or with the Template Method pattern inside the code. Neither is free, so you weigh them.',
        'The mapping integration is another trade-off. If its traffic information is unavailable, should the whole site fail? Another option is to keep taking orders and offer slightly less efficiency: directions and pickup times without traffic information. Architects should guard against building unnecessary brittleness into the design.',
      ],
      callouts: [
        callout('key-idea', 'Least worst', 'FoSA: never aim for the best architecture, aim for the least worst collection of trade-offs. There are no wrong answers in architecture, only expensive ones.', ['f11', 'f27']),
        callout('good-to-know', 'Make it easy to change', 'The easier the architecture is to change, the less you need to get it exactly right the first time.', ['f12']),
      ],
      facts: ['f7', 'f11', 'f12', 'f23', 'f25', 'f27'],
      scene: scene(
        'The traffic feed of the mapping service is down, but orders still go through to payments and the database; the app falls back to directions and pickup times without traffic data. The outage and the fallback are illustrative.',
        shop({
          app: { state: 'active', badge: 'no traffic data: fallback' },
          maps: { label: 'Traffic feed', state: 'failed', badge: 'traffic down' },
        }),
        wires((id) => ({ active: id !== 'a-m', broken: id === 'a-m', style: id === 'a-m' ? 'error' : 'request' })),
        [packet('a-m', { style: 'error', dropAt: 0.5 }), packet('a-p', { delayMs: 600 }), packet('a-d', { delayMs: 1200 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'measure-it',
      short: 'Make it measurable',
      kind: 'technique',
      title: 'Turn vague words into numbers',
      body: [
        '"Fast" means different things to different teams. Some characteristics are composites, too: agility breaks down into modularity, deployability and testability. Agreeing on objective definitions fixes both problems.',
        'Even a clear metric can mislead. The average can mask a slow tail: in FoSA’s hypothetical, some boundary condition makes 1% of requests take 10 times longer, and with enough traffic those outliers may not even show up in the average. FoSA suggests also measuring the maximum response time.',
      ],
      callouts: [
        callout('good-to-know', 'Peak load is a design input', 'FoSA’s registration example: 1,000 students and 10 hours to register (round numbers for easy math). Do you design for an even spread, or for everyone in the last 10 minutes?', ['f18']),
      ],
      metrics: [
        metric('avg', 'Average response', 'looks fine'),
        metric('slow', 'Requests 10× slower', '1%', ['f28'], true),
      ],
      facts: ['f18', 'f28', 'f29'],
      scene: scene(
        'Most orders return quickly but a small share of requests from the ordering app is much slower. The slow share stands for FoSA’s hypothetical 1%; the animation is not to scale.',
        shop({ app: { state: 'active', badge: 'track avg + max' }, db: { state: 'slow', badge: 'some slow queries' } }),
        wires((id) => ({ active: id === 's-a' || id === 'a-d', bidirectional: id === 'a-d' })),
        [packet('a-d', { count: 3, durationMs: 600 }), packet('a-d', { style: 'response', reverse: true, delayMs: 2400, durationMs: 2400 })],
      ),
    }),
    step({
      id: 'per-quantum',
      short: 'Scope per part',
      kind: 'case',
      title: 'Different parts need different "-ilities"',
      body: [
        'FoSA’s online auction kata shows that characteristics are not uniform across a system. If the auctioneer cannot reach the site, nobody can bid online, so the auctioneer matters more than any single bidder out of hundreds.',
        'So the book scopes characteristics to each **architecture quantum**, an independently deployable part with high functional cohesion and synchronous connascence, rather than to the whole system. The auctioneer part gets availability, reliability, scalability, elasticity, performance and security. The bid-feedback stream gets availability, scalability and performance.',
      ],
      facts: ['f30', 'f31'],
      scene: scene(
        'An auction system split into three parts: bidder feedback, the auctioneer and online bidding, each tagged with its own characteristics from FoSA’s kata. The layout is illustrative.',
        [
          node('auctioneer', 'user', 'Auctioneer', 1, 1),
          node('bidders', 'user', 'Bidders', 1, 7, { tag: 'hundreds' }),
          node('auc', 'service', 'Auctioneer', 6, 1, { state: 'active', badge: 'avail, reliable, elastic, secure…' }),
          node('bid', 'service', 'Bidding', 6, 7, { state: 'active', badge: 'reliable, avail, scalable, elastic' }),
          node('feed', 'topic', 'Bid feedback', 10, 4, { badge: 'avail, scalable, fast' }),
        ],
        [
          edge('au-auc', 'auctioneer', 'auc', { active: true }),
          edge('bi-bid', 'bidders', 'bid', { active: true }),
          edge('auc-feed', 'auc', 'feed', { style: 'async', active: true }),
          edge('bid-feed', 'bid', 'feed', { style: 'async', active: true }),
        ],
        [packet('au-auc'), packet('bi-bid', { count: 3, durationMs: 700 }), packet('auc-feed', { style: 'async', delayMs: 900 }), packet('bid-feed', { style: 'async', delayMs: 1200 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Recap: few, structural, traded off',
      body: [
        'An architecture characteristic is a nondomain concern that shapes the structure and matters to success. Find the explicit ones in the brief, and the implicit ones such as elasticity, availability and security in your domain knowledge.',
        'Translate business concerns carefully, keep the list short (stakeholders pick three priorities; separately, try cutting the least important one), make each characteristic measurable, and scope it to the part of the system that needs it. The goal is the least worst set of trade-offs.',
      ],
      facts: ['f2', 'f6', 'f11', 'f15', 'f16', 'f21', 'f26', 'f29', 'f30'],
      scene: scene(
        'The sandwich shop with a short list of characteristics on the ordering app and standard design elsewhere. The tags are illustrative.',
        shop({ users: { state: 'active' }, site: { state: 'active' }, app: { state: 'active', badge: 'scalable, elastic, available' } }),
        wires((id) => ({ active: id === 'u-s' || id === 's-a' || id === 'a-d' })),
        [packet('u-s'), packet('s-a', { delayMs: 900 }), packet('a-d', { delayMs: 1800 })],
        ['request'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Requirements say what the system does; characteristics such as performance or elasticity decide whether it succeeds, and they are often never written down.',
      'Each characteristic adds complexity and pushes on others, so choosing them is how you control the cost of the design.',
    ],
    when: [
      'At the start of a design, and whenever you judge whether an existing architecture still fits.',
      'When stakeholders state goals in business terms (time to market, user satisfaction) that need translating.',
      'When parts of one system clearly need different levels of availability or scale.',
    ],
    whenNot: [
      'Don’t promote a concern to an architecture characteristic when ordinary design and coding hygiene can handle it, such as card security with a third-party payment processor in FoSA’s example (unless the integration or past incidents call for structural controls).',
      'Don’t chase a complete ranked list; stakeholders rarely agree, and too many characteristics make the design unwieldy.',
    ],
    how: [
      'Test each candidate against the three criteria: nondomain, structural, critical or important to success.',
      'Pull explicit characteristics from the requirements and implicit ones from domain knowledge (bursts, availability, security).',
      'Have stakeholders pick their top three priorities from the final list; separately, try removing the least important one as a thought exercise.',
      'Agree on objective, measurable definitions, and scope characteristics to each architecture quantum.',
    ],
    tradeoffs: [
      'Security vs performance: extra per-request encryption and indirection for hiding secrets can raise latency.',
      'Under-specifying misses real needs; over-specifying is just as damaging because it overcomplicates the design.',
      'Structural support (a plug-in architecture) vs design-level support (Template Method) for the same need.',
    ],
    facts: ['f2', 'f3', 'f4', 'f5', 'f6', 'f10', 'f11', 'f13', 'f15', 'f16', 'f21', 'f24', 'f25', 'f26', 'f29', 'f30', 'f32'],
  },
  quiz: [
    {
      q: 'Which of these is NOT one of FoSA’s three criteria for an architecture characteristic?',
      options: [
        'It specifies a nondomain design consideration',
        'It influences some structural aspect of the design',
        'It appears explicitly in the requirements document',
        'It is critical or important to application success',
      ],
      answer: 2,
      explain: 'The three criteria are nondomain, structural and critical or important to success. Many important characteristics are implicit and never appear in the requirements.',
      facts: ['f2', 'f6'],
    },
    {
      q: 'The sandwich shop brief never mentions bursts of traffic. What should the architect conclude?',
      options: [
        'Ignore it; only explicit requirements count',
        'Elasticity is likely an implicit characteristic, because traffic spikes around mealtimes',
        'Scalability and elasticity are the same thing, so nothing changes',
        'Add maximum security to cope with the bursts',
      ],
      answer: 1,
      explain: 'Elasticity is the ability to handle bursts. A sandwich shop almost certainly has mealtime spikes, so a good architect identifies elasticity even though no requirement mentions it.',
      facts: ['f21'],
    },
    {
      q: 'Stakeholders cannot agree how to rank fifteen characteristics. What does FoSA suggest?',
      options: [
        'Keep debating until every position is agreed',
        'Support all fifteen to be safe',
        'Have them pick the top three from the final list, in any order',
        'Let the architect rank them alone',
      ],
      answer: 2,
      explain: 'Full ranking is usually a fool’s errand. Picking the top three, in any order, is easier to agree on and helps the architect analyze trade-offs.',
      facts: ['f15'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Besides the domain requirements, an architect must define and analyze what the software must do that is not directly domain functionality; FoSA calls these architecture characteristics and prefers that name to \"nonfunctional requirements\" or \"quality attributes\".", cite: "FoSA p.46" },
    { id: 'f2', claim: "In FoSA's definition, an architecture characteristic meets three criteria: it specifies a nondomain design consideration, it influences some structural aspect of the design, and it is critical or important to application success.", cite: "FoSA p.46" },
    { id: 'f3', claim: "Requirements say what the application should do, while architecture characteristics give the operational and design criteria for success; for example, a required level of performance often does not appear in a requirements document.", cite: "FoSA p.47" },
    { id: 'f4', claim: "Security rises to an architecture characteristic when it needs special structure: if a third-party processor handles payments, standard hygiene such as encryption and hashing should be enough, but if the application processes payments itself, the architect may isolate that work in its own module, component, or service; these two cases often are not sufficient on their own, since past security incidents and the nature of the third-party integration can also bear on the decision.", cite: "FoSA pp.47–48" },
    { id: 'f5', claim: "Each supported architecture characteristic adds complexity to the design, so a critical job for architects is choosing the fewest characteristics rather than the most possible.", cite: "FoSA p.48" },
    { id: 'f6', claim: "Implicit characteristics rarely appear in requirements yet are necessary for success (availability, reliability, and security underpin virtually all applications), while explicit characteristics appear in requirements documents or other specific instructions.", cite: "FoSA p.48" },
    { id: 'f7', claim: "Architecture characteristics often interact with one another, which is why architects use the term trade-off so much.", cite: "FoSA p.48" },
    { id: 'f8', claim: "FoSA sorts characteristics into broad categories: operational ones such as performance, scalability, elasticity, availability, and reliability; structural ones about code quality such as modularity, extensibility, and maintainability; and cross-cutting ones such as accessibility, security, legal, and privacy.", cite: "FoSA pp.48–51" },
    { id: 'f9', claim: "No true universal standard list of architecture characteristics exists, and each organization creates its own interpretation of the terms.", cite: "FoSA p.48" },
    { id: 'f10', claim: "Applications can support only a few architecture characteristics, partly because each one often affects others; for example, improving security will almost certainly hurt performance through extra on-the-fly encryption and indirection for hiding secrets.", cite: "FoSA p.54" },
    { id: 'f11', claim: "Architects rarely get to maximize every characteristic; FoSA advises aiming for the least worst architecture rather than the best, and warns that too many characteristics lead to generic solutions that rarely work because the design becomes unwieldy.", cite: "FoSA p.54" },
    { id: 'f12', claim: "FoSA suggests making the architecture as iterative as possible: if the architecture is easier to change, there is less pressure to discover exactly the right thing on the first attempt.", cite: "FoSA p.54" },
    { id: 'f13', claim: "A common anti-pattern is trying to design a generic architecture that supports all the characteristics; supporting too many adds complexity before the team has even started on the domain problem.", cite: "FoSA p.55" },
    { id: 'f14', claim: "FoSA's Vasa case study: a Swedish warship built between 1626 and 1628 was meant to be both troop transport and gunship, with two decks and cannons twice the usual size; when it sailed into the harbor and fired a salute, it was top-heavy and capsized.", cite: "FoSA p.55" },
    { id: 'f15', claim: "Ranking the whole list of characteristics is in most cases a fool's errand because stakeholders rarely agree; FoSA suggests having the domain stakeholders pick the top three from the final list, in any order.", cite: "FoSA pp.55–56" },
    { id: 'f16', claim: "Stakeholders talk in domain concerns; FoSA's Table 5-1 maps, for example, time to market to agility, testability, and deployability, and user satisfaction to performance, availability, fault tolerance, testability, deployability, agility, and security.", cite: "FoSA p.56" },
    { id: 'f17', claim: "Agility does not equal time to market; in FoSA's translation time to market needs agility plus testability plus deployability, and focusing on only one ingredient is a trap many architects fall into.", cite: "FoSA p.56" },
    { id: 'f18', claim: "In FoSA's university registration example, the school has 1,000 students and 10 hours for registration (numbers chosen to make the math easy), and the architect should ask whether to design for all 1,000 students trying to register in the last 10 minutes.", cite: "FoSA p.57" },
    { id: 'f19', claim: "FoSA's Silicon Sandwiches kata: a national sandwich shop wants online ordering; users are thousands, perhaps one day millions; requirements include a pickup time and directions using external mapping services with traffic information, dispatching a driver if the shop offers delivery, mobile access, national and local daily promotions, and payment online, in person, or on delivery.", cite: "FoSA p.58" },
    { id: 'f20', claim: "The kata's expected number of users implies scalability even though the problem statement never asks for scalability; architects must often decode domain language into engineering equivalents.", cite: "FoSA p.59" },
    { id: 'f21', claim: "Elasticity is the ability to handle bursts of requests, which is different from scalability; a sandwich shop almost certainly sees bursts around mealtimes, so the architect should identify elasticity even though no requirement mentions it.", cite: "FoSA pp.59–60" },
    { id: 'f22', claim: "Some systems are scalable but not elastic: a hotel reservation system probably has a consistent number of users, while a concert ticket system is flooded by fans when new tickets go on sale.", cite: "FoSA p.60" },
    { id: 'f23', claim: "An external mapping service is an integration point that can affect reliability, but rather than fail when the traffic service is down, the site might offer slightly less efficiency without traffic information; architects should guard against unnecessary brittleness.", cite: "FoSA pp.60–61" },
    { id: 'f24', claim: "For Silicon Sandwiches, if payments are handled by a third party, general security hygiene should suffice without special structure; over-specifying architecture characteristics is just as damaging as under-specifying them because it overcomplicates the design.", cite: "FoSA p.62" },
    { id: 'f25', claim: "Customizability in Silicon Sandwiches (local promotions, locally overridden directions) could be supported structurally with a microkernel (plug-in) architecture, or in the application design with the Template Method pattern; choosing between them is a trade-off analysis.", cite: "FoSA pp.61–63" },
    { id: 'f26', claim: "After a first pass, a useful exercise is to find the least important characteristic, the one you would eliminate if you had to; for Silicon Sandwiches the book says either customizability or performance could go.", cite: "FoSA p.63" },
    { id: 'f27', claim: "FoSA stresses that there is no best design in architecture, only a least worst collection of trade-offs, and quotes Mark Richards: there are no wrong answers in architecture, only expensive ones.", cite: "FoSA pp.62–63" },
    { id: 'f28', claim: "If a team measures only average response time and some boundary condition makes 1% of requests take 10 times longer, the outliers may not show up when traffic is high, so a team may also measure maximum response times.", cite: "FoSA p.64" },
    { id: 'f29', claim: "Characteristics can have vague meanings, differ between departments of one organization, or be composites (agility decomposes into modularity, deployability, and testability); agreeing on objective, organization-wide definitions addresses all three problems.", cite: "FoSA p.64" },
    { id: 'f30', claim: "In FoSA's Going, Going, Gone auction kata, availability is not uniform: if the auctioneer cannot access the site, nobody can bid online, so the auctioneer matters more than any one of hundreds of bidders; architects scope characteristics per architecture quantum (an independently deployable artifact with high functional cohesion and synchronous connascence) rather than for the whole system.", cite: "FoSA pp.76–77, 80" },
    { id: 'f31', claim: "For Going, Going, Gone, FoSA lists different characteristics per quantum: bidder feedback (availability, scalability, performance), the auctioneer (availability, reliability, scalability, elasticity, performance, security), and online bidders (reliability, availability, scalability, elasticity).", cite: "FoSA pp.80–81" },
    { id: 'f32', claim: "Identifying the driving architecture characteristics is one of the first steps in creating an architecture or in determining the validity of an existing architecture.", cite: "FoSA p.55" },
  ],
}

export default lesson
