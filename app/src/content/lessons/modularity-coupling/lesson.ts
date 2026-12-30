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

// The online-shop code base and its four modules are an illustrative scenario.
type Mod = 'orders' | 'catalog' | 'payments' | 'shipping'
const pos: Record<Mod, [number, number, string]> = {
  orders: [2, 2, 'Orders'],
  catalog: [10, 2, 'Catalog'],
  payments: [2, 6, 'Payments'],
  shipping: [10, 6, 'Shipping'],
}
const mod = (id: Mod, extra: Partial<DNode> = {}) => node(id, 'service', pos[id][2], pos[id][0], pos[id][1], { sub: 'module', ...extra })
const mods = (extra: Partial<Record<Mod, Partial<DNode>>> = {}) =>
  (Object.keys(pos) as Mod[]).map((id) => mod(id, extra[id]))
const dep = (from: Mod, to: Mod, extra: Partial<DEdge> = {}) => edge(`${from}-${to}`, from, to, extra)

const lesson: Lesson = {
  num: 71,
  slug: 'modularity-coupling',
  title: 'Modularity, coupling, architecture quantum, fitness functions',
  summary: 'See how a tidy code base rots into a ball of mud, measure cohesion, coupling and connascence, guard the structure with fitness functions, and find the real deployable unit: the architecture quantum.',
  level: 'Intermediate',
  minutes: 13,
  prereqs: ['architecture-characteristics'],
  learn: [
    'What a module is and why structure decays by default',
    'Cohesion, afferent/efferent coupling and instability',
    'Connascence: how strongly two pieces are tied',
    'Fitness functions that fail the build on bad structure',
    'The architecture quantum and synchronous coupling',
  ],
  steps: [
    step({
      id: 'four-modules',
      short: 'Four tidy modules',
      kind: 'problem',
      title: 'A shop code base starts out tidy',
      body: [
        'An online shop has four modules: Orders, Catalog, Payments and Shipping. A **module** is just a logical grouping of related code, such as a Java package or a .NET namespace.',
        'Virtually no project writes "keep the modules clean" into its requirements. Yet structure tends toward disorder, so somebody has to keep spending effort to keep it.',
      ],
      callouts: [
        callout('key-idea', 'Implicit, but essential', 'Modularity is an implicit architecture characteristic: almost no project asks for it, but sustainable code bases need it.', ['f3']),
      ],
      metrics: [metric('deps', 'Dependencies', '2')],
      facts: ['f1', 'f2', 'f3'],
      scene: scene(
        'Four modules with only two one-way dependencies: Orders uses Catalog and Payments. The shop and its modules are illustrative.',
        mods({ orders: { state: 'active' } }),
        [dep('orders', 'catalog', { active: true }), dep('orders', 'payments', { active: true })],
        [packet('orders-catalog'), packet('orders-payments', { delayMs: 600 })],
        ['request'],
      ),
    }),
    step({
      id: 'auto-import',
      short: 'Just import it',
      kind: 'naive',
      title: 'First try: import whatever you need',
      body: [
        'A developer in Shipping needs an order total. The IDE offers to auto-import the Orders class, and they click yes by reflex. Someone in Catalog needs a price rule from Payments. Click. Payments needs a shipping fee. Click.',
        'Each import is small and saves time today. Nobody sees a problem.',
      ],
      whatChanged: ['+ Shipping → Orders', '+ Catalog → Payments', '+ Payments → Shipping'],
      metrics: [metric('deps', 'Dependencies', '5')],
      facts: ['f20'],
      scene: scene(
        'New imports appear between the modules one after another. The specific imports are illustrative.',
        mods({ shipping: { state: 'new' }, catalog: { state: 'new' }, payments: { state: 'new' } }),
        [
          dep('orders', 'catalog'), dep('orders', 'payments'),
          dep('shipping', 'orders', { active: true, label: 'auto-import' }),
          dep('catalog', 'payments', { active: true }),
          dep('payments', 'shipping', { active: true }),
        ],
        [packet('shipping-orders'), packet('catalog-payments', { delayMs: 600 }), packet('payments-shipping', { delayMs: 1200 })],
        ['request'],
      ),
    }),
    step({
      id: 'ball-of-mud',
      short: 'Ball of mud',
      kind: 'break',
      title: 'Now nothing can move alone',
      body: [
        'Orders uses Payments, Payments uses Shipping, and Shipping uses Orders. That is a **cycle**, and Orders → Catalog → Payments closes a second one, so all four modules are caught. You cannot reuse any one of them alone; it brings the others along.',
        'Keep going and you get a **Big Ball of Mud**: no visible structure, and a change to one class has side effects you cannot predict. Code review helps but comes late: if the team imports freely for a week before the review, serious damage is already done.',
      ],
      callouts: [
        callout('anti-pattern', 'Cyclic dependencies', 'Each component references something in the others. Reusing one means bringing the others along, and the design drifts toward a Big Ball of Mud.', ['f21', 'f22']),
      ],
      metrics: [metric('deps', 'Dependencies', '5'), metric('cycle', 'Modules in a cycle', '4 of 4', [], true)],
      facts: ['f4', 'f21', 'f22'],
      scene: scene(
        'Two loops light up red: Orders → Payments → Shipping → Orders and Orders → Catalog → Payments → Shipping → Orders. A breaking change in Payments can ripple to every module in them.',
        mods({ orders: { state: 'failed' }, catalog: { state: 'failed' }, payments: { state: 'failed', badge: 'breaking change…' }, shipping: { state: 'failed', badge: '…breaks here' } }),
        [
          dep('orders', 'catalog', { style: 'error', active: true }),
          dep('orders', 'payments', { style: 'error', active: true }),
          dep('payments', 'shipping', { style: 'error', active: true }),
          dep('shipping', 'orders', { style: 'error', active: true }),
          dep('catalog', 'payments', { style: 'error', active: true }),
        ],
        [packet('payments-shipping', { style: 'error' }), packet('shipping-orders', { style: 'error', delayMs: 900 }), packet('orders-payments', { style: 'error', delayMs: 1800 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'cohesion',
      short: 'Cohesion first',
      kind: 'technique',
      title: 'Measure 1: does this code belong together?',
      body: [
        '**Cohesion** asks how related the parts of a module are. The best kind is *functional*: every part is related and the module holds everything it needs. The worst is *coincidental*: things share a file and nothing else.',
        'Does "cancel customer orders" belong in Customer or in a separate Orders module? It depends: how much will each module grow, and how much customer knowledge do the order operations need? Splitting a truly cohesive module only adds coupling.',
      ],
      facts: ['f6', 'f7', 'f8'],
      scene: scene(
        'The shipping-fee logic moves from Payments into Shipping, which sets the fee on the order through its existing Orders link. Orders passes the amount to Payments, so the Payments → Shipping import disappears. The move is illustrative.',
        mods({ shipping: { state: 'active', badge: 'fees live here now' }, payments: { state: 'active', badge: 'gets fee as an amount' } }),
        [dep('orders', 'catalog'), dep('orders', 'payments', { active: true, label: 'amount' }), dep('shipping', 'orders', { active: true, label: 'set fee' }), dep('catalog', 'payments')],
        [packet('shipping-orders'), packet('orders-payments', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'in-and-out',
      short: 'Count in and out',
      kind: 'technique',
      title: 'Measure 2: count incoming and outgoing links',
      body: [
        '**Afferent** coupling (Ca) counts incoming connections. **Efferent** coupling (Ce) counts outgoing ones. Instability is I = Ce / (Ce + Ca). A high I means the dependencies skew outward, and such code breaks more easily when what it calls changes. I is only a ratio, though: one outgoing link and no incoming ones also gives I = 1, so look at the raw counts too.',
        'In this sketch Orders has 2 outgoing links and 1 incoming, so I = 2 / 3 ≈ 0.67. Payments has only incoming links, so I = 0. Tools exist for virtually every platform, but read the numbers with care: these metrics are blunt and need interpretation.',
      ],
      callouts: [
        callout('good-to-know', 'Zones to avoid', 'Distance from the main sequence, D = |A + I − 1|, plots abstractness against instability. High abstractness with high instability lands in the *zone of uselessness*; low abstractness with low instability lands in the *zone of pain*, brittle and hard to maintain.', ['f11']),
      ],
      metrics: [
        metric('ca', 'Orders: incoming (Ca)', '1'),
        metric('ce', 'Orders: outgoing (Ce)', '2'),
        metric('i', 'Orders: instability', '0.67', [], true),
      ],
      facts: ['f9', 'f10', 'f11', 'f12'],
      scene: scene(
        'Orders is highlighted with two arrows out and one arrow in. The counts come from this illustrative module graph.',
        mods({ orders: { state: 'active', badge: 'Ce 2 · Ca 1' }, payments: { badge: 'Ce 0 · Ca 2' } }),
        [dep('orders', 'catalog', { active: true }), dep('orders', 'payments', { active: true }), dep('shipping', 'orders', { active: true, style: 'response' }), dep('catalog', 'payments')],
        [packet('orders-catalog'), packet('orders-payments', { delayMs: 300 }), packet('shipping-orders', { style: 'response', delayMs: 900 })],
      ),
    }),
    step({
      id: 'connascence',
      short: 'Connascence',
      kind: 'technique',
      title: 'Measure 3: how are they tied together?',
      body: [
        'Counting links is not enough. **Connascence** asks *how* two pieces are tied: they are connascent if changing one forces a change in the other to keep the system correct.',
        'Static forms show up in source code: agreeing on a name, a type, a meaning, a position or an algorithm. Position is sneaky: `updateSeat("14D", "Ford, N")` compiles fine but swaps the name and the seat. Prefer static forms over runtime (dynamic) ones, and refactor toward weaker forms: a magic value (meaning) becomes a named constant (name).',
      ],
      whatChanged: ['Magic value → named constant', 'Positional args → named fields'],
      facts: ['f13', 'f14', 'f15', 'f17'],
      scene: scene(
        'Shipping calls Orders with a named field instead of a positional argument, a weaker and safer form of connascence. The call is illustrative.',
        mods({ shipping: { state: 'active' }, orders: { state: 'active', badge: 'getTotal(orderId=…)' } }),
        [dep('orders', 'catalog'), dep('orders', 'payments'), dep('shipping', 'orders', { active: true, label: 'by name, not position', bidirectional: true }), dep('catalog', 'payments')],
        [packet('shipping-orders'), packet('shipping-orders', { style: 'response', reverse: true, delayMs: 900 })],
      ),
    }),
    step({
      id: 'locality',
      short: 'Near vs far',
      kind: 'technique',
      title: 'Strong ties are fine up close, not far apart',
      body: [
        '**Locality** matters. Strong connascence inside one module does less harm than the same tie between two distant modules. **Degree** matters too: a tie that touches a few classes is less damaging than one that touches many.',
        'Jim Weirich’s two rules sum it up. Rule of Degree: turn strong forms into weaker ones. Rule of Locality: the further apart two pieces are, the weaker their connascence should be.',
      ],
      callouts: [
        callout('warning', 'A strong runtime tie', 'Connascence of values: with separate databases, a value that must be updated everywhere has to change in all of them or in none.', ['f16']),
      ],
      facts: ['f16', 'f18', 'f19'],
      scene: scene(
        'Inside each module the parts can be tightly tied; across module boundaries only thin, named calls remain. The layout is illustrative.',
        mods({
          orders: { state: 'active', badge: 'strong ties inside: OK' },
          shipping: { badge: 'weak tie across' },
        }),
        [dep('orders', 'catalog'), dep('orders', 'payments'), dep('shipping', 'orders', { active: true, label: 'weak, named' }), dep('catalog', 'payments')],
        [packet('shipping-orders')],
        ['request'],
      ),
    }),
    step({
      id: 'fitness-function',
      short: 'Fitness function',
      kind: 'technique',
      title: 'Let the build guard the structure',
      body: [
        'An **architecture fitness function** is any mechanism that objectively checks an architecture characteristic. For modularity it can be a plain unit test: FoSA’s example uses JDepend to fail the build if any package cycle exists.',
        'ArchUnit can encode layer rules too, such as "Persistence may only be accessed by Service". Wired into continuous integration, these checks flag a bad import whenever the build runs, and a required check keeps it out of the merged code instead of waiting for a later review.',
      ],
      callouts: [
        callout('good-to-know', 'Explain before you enforce', 'Make sure developers understand why a fitness function exists before you impose it. It is not an ivory-tower rulebook.', ['f26']),
      ],
      whatChanged: ['+ CI check: no package cycles', '+ CI check: layer access rules'],
      facts: ['f23', 'f24', 'f25', 'f26'],
      scene: scene(
        'A new Payments → Shipping import reaches the CI fitness function, which rejects it because it would create a cycle. The import is illustrative.',
        [
          ...mods({ payments: { state: 'active', badge: 'new import?' } }),
          node('ci', 'worker', 'CI build', 6, 4, { state: 'active', sub: 'fitness function', badge: 'cycle → fail' }),
        ],
        [
          dep('orders', 'catalog'), dep('orders', 'payments'), dep('shipping', 'orders'), dep('catalog', 'payments'),
          edge('payments-ci', 'payments', 'ci', { active: true, label: 'push', style: 'request' }),
          edge('ci-shipping', 'ci', 'shipping', { broken: true, style: 'error', label: 'blocked' }),
        ],
        [packet('payments-ci'), packet('ci-shipping', { style: 'error', delayMs: 900, dropAt: 0.3 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'quantum',
      short: 'Architecture quantum',
      kind: 'technique',
      title: 'Zoom out: what really deploys together?',
      body: [
        'Code metrics cannot see the database, yet the database shapes performance and scale. FoSA’s **architecture quantum** is an independently deployable artifact with high functional cohesion and synchronous connascence. The database it needs is part of it.',
        'So a modular code base that ships as one app on one shared database is still a quantum of one. Split it into services that each own a database and can be deployed and run independently, and you get several quanta, each of which can have its own characteristics.',
      ],
      callouts: [
        callout('key-idea', 'Synchronous calls glue quanta', 'If one service waits on another, both need similar operational characteristics for that call. A caller much more scalable than its callee runs into timeouts and other reliability problems.', ['f29']),
      ],
      metrics: [metric('quanta', 'Architecture quanta', '1', ['f28'], true)],
      facts: ['f27', 'f28', 'f29'],
      scene: scene(
        'All four modules deploy as one app on one shared database, so the whole thing is a single quantum.',
        [
          node('app', 'region', 'One deployment', 6, 2),
          node('m1', 'service', 'Orders', 2, 2, { parent: 'app' }),
          node('m2', 'service', 'Catalog', 5, 2, { parent: 'app' }),
          node('m3', 'service', 'Payments', 8, 2, { parent: 'app' }),
          node('m4', 'service', 'Shipping', 11, 2, { parent: 'app' }),
          node('db', 'database', 'Shared DB', 6, 6, { state: 'active', badge: 'quantum = 1' }),
        ],
        [edge('m1-db', 'm1', 'db', { active: true }), edge('m2-db', 'm2', 'db', { active: true }), edge('m3-db', 'm3', 'db', { active: true }), edge('m4-db', 'm4', 'db', { active: true })],
        [packet('m1-db'), packet('m2-db', { delayMs: 300 }), packet('m3-db', { delayMs: 600 }), packet('m4-db', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'async-buffer',
      short: 'Sync vs async',
      kind: 'tradeoff',
      title: 'Synchronous links pass on the slowest speed',
      body: [
        'FoSA’s auction example: a Payment service can handle one payment every 500 ms. When many auctions end at once, a poorly designed synchronous link from Auction lets the first call through and the rest time out.',
        'An asynchronous link through a message queue can temporarily buffer the difference, so a burst no longer has to match the Payment service’s pace. A queue only absorbs a temporary burst: if payments keep arriving faster than one per 500 ms, the backlog keeps growing and still needs handling.',
      ],
      metrics: [metric('rate', 'Payment capacity', '1 per 500 ms', ['f30'], true)],
      facts: ['f29', 'f30'],
      scene: scene(
        'Auction ends many auctions at once; the queue holds the payments and the Payment service drains them at its own pace. The burst size is illustrative.',
        [
          node('auction', 'service', 'Auction', 1, 4, { state: 'active', badge: 'many auctions end' }),
          node('q', 'queue', 'Queue', 6, 4, { state: 'active', badge: 'buffers the burst' }),
          node('pay', 'service', 'Payment', 11, 4, { state: 'slow', badge: '1 per 500 ms' }),
        ],
        [edge('a-q', 'auction', 'q', { style: 'async', active: true }), edge('q-p', 'q', 'pay', { style: 'async', active: true })],
        [packet('a-q', { style: 'async', count: 4, durationMs: 500 }), packet('q-p', { style: 'async', delayMs: 900, durationMs: 1500 })],
        ['async'],
      ),
    }),
    step({
      id: 'shared-table',
      short: 'Shared data coupling',
      kind: 'case',
      title: 'Across services, writing into another service’s data is the worst glue',
      body: [
        'BM ranks coupling between services. **Common coupling**: several services share data, such as a database, so a backward-incompatible schema change forces a change in every consumer. Static, read-only reference data is relatively benign; it gets worse when the structure changes often or several services write the same data. **Content coupling** is worse still: the Warehouse writes straight into the Order service’s table and skips its checks.',
        'The fix is the same idea as in code: hide the internals. The Warehouse asks the Order service to change the order, and the Order service checks the request.',
      ],
      callouts: [
        callout('key-idea', 'Constantine’s law', 'A structure is stable if cohesion is strong and coupling is low. Some coupling is unavoidable; the goal is to reduce it.', ['f31', 'f32']),
      ],
      facts: ['f31', 'f32', 'f33', 'f34', 'f35'],
      scene: scene(
        'The Warehouse’s direct write to the Order table is shown broken; instead it sends a request to the Order service, which updates its own table.',
        [
          node('wh', 'service', 'Warehouse', 1, 2, { state: 'active' }),
          node('ord', 'service', 'Order service', 6, 2, { state: 'active', badge: 'checks the change' }),
          node('tbl', 'database', 'Order table', 6, 6, { sub: 'owned by Order' }),
        ],
        [
          edge('wh-tbl', 'wh', 'tbl', { broken: true, style: 'error', label: 'direct write' }),
          edge('wh-ord', 'wh', 'ord', { active: true, label: 'mark shipped' }),
          edge('ord-tbl', 'ord', 'tbl', { active: true }),
        ],
        [packet('wh-tbl', { style: 'error', dropAt: 0.4 }), packet('wh-ord', { delayMs: 900 }), packet('ord-tbl', { delayMs: 1800 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Recap: measure it, guard it, scope it',
      body: [
        'Structure decays unless you spend effort on it. Measure it with cohesion, coupling (Ca, Ce, instability) and connascence, and keep strong ties local and weak ties between distant parts.',
        'Guard the rules with fitness functions in the build. Then zoom out to the architecture quantum: what deploys together, including its database, and which parts are tied by synchronous calls.',
      ],
      facts: ['f2', 'f6', 'f10', 'f19', 'f23', 'f28'],
      scene: scene(
        'The four modules again, with a CI fitness function watching their dependencies and no cycles left. The layout is illustrative.',
        [
          ...mods({ orders: { state: 'active' } }),
          node('ci', 'worker', 'CI build', 6, 4, { sub: 'fitness functions', badge: 'no cycles' }),
        ],
        [dep('orders', 'catalog', { active: true }), dep('orders', 'payments', { active: true }), dep('shipping', 'orders', { active: true }), dep('catalog', 'payments')],
        [packet('orders-catalog'), packet('orders-payments', { delayMs: 300 }), packet('shipping-orders', { delayMs: 600 })],
        ['request'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Structure decays unless someone spends effort to keep it, and tightly coupled modules are hard to reuse or change.',
      'Code-level metrics miss the database and runtime calls; the architecture quantum shows what really deploys and scales together.',
    ],
    when: [
      'Track cohesion, coupling and connascence when a code base grows, or before moving it to another architecture style.',
      'Add fitness functions for rules that matter but are not urgent day to day, such as "no cycles" or layer access.',
      'Think in quanta when parts of the system need different scalability or availability.',
    ],
    whenNot: [
      'Don’t split a truly cohesive module just to make modules smaller; it only adds coupling.',
      'Don’t treat a metric as a verdict; code metrics are blunt and need interpretation.',
    ],
    how: [
      'Group related code into modules and check cohesion: keep together what changes together.',
      'Watch afferent and efferent coupling and instability, and refactor connascence toward weaker forms, especially across distance.',
      'Encode structural rules as tests (JDepend cycles, ArchUnit layers) in continuous integration.',
      'Use asynchronous links where two parts need different operational characteristics.',
    ],
    tradeoffs: [
      'Synchronous calls tie the caller to the callee’s limits for the length of the call; an asynchronous queue can buffer the difference.',
      'Fitness functions catch erosion early but need buy-in; imposed without explanation, they feel like ivory-tower rules.',
      'Sharing a database couples its consumers to the schema: a backward-incompatible change forces a change in each of them. Writing directly into another service’s tables is worse.',
    ],
    facts: ['f2', 'f4', 'f6', 'f9', 'f10', 'f12', 'f17', 'f19', 'f23', 'f24', 'f25', 'f26', 'f27', 'f28', 'f29', 'f30', 'f33', 'f34'],
  },
  quiz: [
    {
      q: 'A module has 3 outgoing dependencies (Ce) and 1 incoming (Ca). What is its instability?',
      options: ['0.25', '0.33', '0.75', '3'],
      answer: 2,
      explain: 'Instability is Ce / (Ce + Ca) = 3 / (3 + 1) = 0.75. A high value means its dependencies skew outward, so changes in what it calls are more likely to break it. The ratio alone does not say how many dependencies there are; check the raw counts too.',
      facts: ['f10'],
    },
    {
      q: 'Four well-separated modules ship as one app and share one database. How many architecture quanta is that?',
      options: ['Four, one per module', 'One, because they deploy together with one database', 'Zero, quanta only exist in microservices', 'Two, the app and the database'],
      answer: 1,
      explain: 'A quantum is an independently deployable artifact, and the database it needs is part of it. This app deploys as one unit with one database, so it forms a quantum of one.',
      facts: ['f28'],
    },
    {
      q: 'A developer passes a magic number that two modules must interpret the same way. What does connascence advice suggest?',
      options: [
        'Nothing; static connascence is always fine',
        'Refactor to a named constant, turning connascence of meaning into connascence of name',
        'Move both modules into separate databases',
        'Replace the call with a runtime check of timing',
      ],
      answer: 1,
      explain: 'Refactor toward weaker forms. A named constant replaces connascence of meaning with connascence of name, which tools make easy to change.',
      facts: ['f17', 'f19'],
    },
  ],
  sources: [
    { id: 'f1', claim: "FoSA uses modularity to mean a logical grouping of related code, such as a group of classes or functions; most languages provide a mechanism for it, such as packages in Java or namespaces in .NET.", cite: "FoSA p.31" },
    { id: 'f2', claim: "Modularity is an organizing principle: software systems tend toward entropy, so architects must constantly spend energy to keep good structure, which won't happen by accident.", cite: "FoSA p.31" },
    { id: 'f3', claim: "Good modularity is an implicit architecture characteristic: virtually no project lists it as a requirement, yet sustainable code bases need order and consistency.", cite: "FoSA p.31" },
    { id: 'f4', claim: "If several packages are tightly coupled together, reusing one of them for related work becomes more difficult.", cite: "FoSA p.31" },
    { id: 'f5', claim: "FoSA measures modularity with three key concepts: cohesion, coupling, and connascence.", cite: "FoSA p.33" },
    { id: 'f6', claim: "Cohesion measures how related the parts of a module are to one another; quoting Larry Constantine, trying to divide a cohesive module would only increase coupling and decrease readability.", cite: "FoSA p.33" },
    { id: 'f7', claim: "Cohesion measures run from best to worst, starting with functional cohesion (every part is related and the module contains everything essential to function) and ending with coincidental cohesion (elements related only by being in the same source file).", cite: "FoSA pp.33–34" },
    { id: 'f8', claim: "FoSA's Customer Maintenance example asks whether \"get customer orders\" and \"cancel customer orders\" belong there or in a separate Order Maintenance module; the answer depends on how big each module will grow and how much customer knowledge the order operations need.", cite: "FoSA pp.34–35" },
    { id: 'f9', claim: "Afferent coupling measures the number of incoming connections to a code artifact, and efferent coupling measures the outgoing connections to other artifacts; tools exist on virtually every platform to analyze them.", cite: "FoSA p.36" },
    { id: 'f10', claim: "Instability is efferent coupling divided by the sum of efferent and afferent coupling, I = Ce / (Ce + Ca); a code base with high instability breaks more easily when changed, for example a class that delegates work to many other classes.", cite: "FoSA p.37" },
    { id: 'f11', claim: "Distance from the main sequence, D = |A + I − 1|, measures how far a class falls from the ideal line on a graph of abstractness against instability; classes too far into the upper-right corner (high abstractness and high instability) are in the \"zone of uselessness\", too abstract to use, and classes in the lower-left corner (low abstractness and low instability) are in the \"zone of pain\", with too much implementation and too little abstraction, brittle and hard to maintain.", cite: "FoSA pp.37–39" },
    { id: 'f12', claim: "Code-level metrics are blunt and require interpretation; cyclomatic complexity, for example, cannot tell essential complexity (a hard problem) from accidental complexity (code more complex than it should be).", cite: "FoSA p.40" },
    { id: 'f13', claim: "Meilir Page-Jones defined connascence: two components are connascent if a change in one would require the other to be modified to keep the overall system correct.", cite: "FoSA p.41" },
    { id: 'f14', claim: "Static connascence is source-level coupling and includes connascence of name, type, meaning (convention), position, and algorithm.", cite: "FoSA pp.41–42" },
    { id: 'f15', claim: "Connascence of position means entities must agree on the order of values: calling updateSeat(String name, String seatLocation) as updateSeat(\"14D\", \"Ford, N\") is semantically wrong even though the types are correct.", cite: "FoSA p.41" },
    { id: 'f16', claim: "Dynamic connascence concerns calls at runtime and includes connascence of execution, timing, values, and identity; for example, with separate databases, a value that must be updated in all of them must change everywhere or nowhere.", cite: "FoSA p.42" },
    { id: 'f17', claim: "Architects should prefer static connascence to dynamic because simple source analysis can find it and tools make it easy to improve; for example, connascence of meaning (a magic value) can be refactored to connascence of name by creating a named constant.", cite: "FoSA p.43" },
    { id: 'f18', claim: "Locality matters: forms of connascence that indicate poor coupling between distant modules are less damaging inside the same module, and degree matters too, since connascence that affects a few classes does less damage than connascence that affects many.", cite: "FoSA pp.43–44" },
    { id: 'f19', claim: "Jim Weirich's two rules: the Rule of Degree, convert strong forms of connascence into weaker forms; and the Rule of Locality, as the distance between software elements increases, use weaker forms of connascence.", cite: "FoSA p.44" },
    { id: 'f20', claim: "In common IDEs a developer who references a class not already imported is offered an auto-import, and many programmers accept it by reflex; importing classes or components arbitrarily between one another spells disaster for modularity.", cite: "FoSA p.69" },
    { id: 'f21', claim: "With cyclic dependencies, where each component references something in the others, a developer cannot reuse a single component without bringing the others along, and the architecture tends toward the Big Ball of Mud; code reviews help but happen too late in the cycle to be effective.", cite: "FoSA p.70" },
    { id: 'f22', claim: "A Big Ball of Mud is the absence of any discernible architecture structure; the lack of structure makes change increasingly difficult, and in one real code base FoSA describes, any change to a class made rippling side effects hard to predict.", cite: "FoSA pp.98–99" },
    { id: 'f23', claim: "An architecture fitness function is any mechanism that provides an objective integrity assessment of some architecture characteristic or combination of them; fitness functions overlap existing mechanisms such as metrics, monitors, unit testing libraries, and chaos engineering.", cite: "FoSA p.68" },
    { id: 'f24', claim: "FoSA's cycle fitness function uses JDepend to analyze package dependencies and fails a test if any cycles exist; wired into the continuous build, it stops cycles from being added by accident.", cite: "FoSA pp.70–71" },
    { id: 'f25', claim: "ArchUnit lets an architect codify a layered architecture as a test, for example that the Service layer may only be accessed by the Controller layer and the Persistence layer only by the Service layer.", cite: "FoSA pp.72–73" },
    { id: 'f26', claim: "Architects must make sure developers understand the purpose of a fitness function before imposing it; the intent is not for architects in an ivory tower to write esoteric checks developers cannot understand.", cite: "FoSA pp.71–72" },
    { id: 'f27', claim: "Code-level coupling metrics cannot evaluate dependent components outside the code base, such as databases, that still affect operational characteristics; this led to the term architecture quantum.", cite: "FoSA p.75" },
    { id: 'f28', claim: "An architecture quantum is an independently deployable artifact with high functional cohesion and synchronous connascence; a database the application needs is part of its quantum, so virtually all legacy systems deployed with a single database form a quantum of one, while microservices that each own a database create multiple quanta.", cite: "FoSA p.76" },
    { id: 'f29', claim: "When one service calls another synchronously, they cannot have extreme differences in operational characteristics for the duration of the call; if the caller is much more scalable than the callee, timeouts and other reliability problems will occur.", cite: "FoSA p.76" },
    { id: 'f30', claim: "In FoSA's example, if a Payment service can handle only one payment every 500 ms and many auctions end at once, a poor design lets the first call through and the others time out; an asynchronous link through a message queue can buffer the difference.", cite: "FoSA p.77" },
    { id: 'f31', claim: "Constantine's law, quoted in BM: a structure is stable if cohesion is strong and coupling is low; cohesion applies to things inside a boundary and coupling to things across a boundary.", cite: "BM p.61" },
    { id: 'f32', claim: "Some coupling in a system is unavoidable; BM's goal is to reduce how much coupling there is.", cite: "BM p.62" },
    { id: 'f33', claim: "Common coupling is when two or more microservices use a common set of data, such as a shared database; changes to the data's structure can affect several services at once, and a backward-incompatible schema change requires changes to each consumer; sharing static, read-only reference data is relatively benign, but common coupling becomes more problematic when the structure changes often or several services read and write the same data.", cite: "BM pp.70–71" },
    { id: 'f34', claim: "Content coupling is when an upstream service reaches into a downstream service's internals and changes its state, most commonly by changing another microservice's database directly; in BM's example the Warehouse updates the Order table and bypasses the Order service's checks.", cite: "BM p.75" },
    { id: 'f35', claim: "BM's fix for that content coupling is to have the Warehouse send requests to the Order service, which can vet the request and hide its internal details.", cite: "BM p.76" },
  ],
}

export default lesson
