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

// The store follows FoSA's catalog checkout example (f8–f11); team names and service splits are illustrative.
const ui = (extra: Partial<DNode> = {}) => node('ui', 'client', 'Store UI', 0, 4, extra)
const svc = (id: string, label: string, y: number, extra: Partial<DNode> = {}) => node(id, 'service', label, 5, y, extra)
const coarse = (extra: Partial<Record<'order' | 'catalog' | 'account', Partial<DNode>>> = {}) => [
  svc('order', 'Order', 1, { sub: 'domain service', ...extra.order }),
  svc('catalog', 'Catalog', 4, { sub: 'domain service', ...extra.catalog }),
  svc('account', 'Account', 7, { sub: 'domain service', ...extra.account }),
]
const toCoarse = (extra: (id: string) => Partial<DEdge> = () => ({})) =>
  ['order', 'catalog', 'account'].map((id) => edge(`ui-${id}`, 'ui', id, extra(id)))
const toShared = (extra: (id: string) => Partial<DEdge> = () => ({})) =>
  ['order', 'catalog', 'account'].map((id) => edge(`${id}-db`, id, 'db', extra(id)))
const sharedDb = (extra: Partial<DNode> = {}) => node('db', 'database', 'Shared DB', 10, 4, extra)

const lesson: Lesson = {
  num: 73,
  slug: 'service-based-microservices',
  title: 'Service-based & microservices: boundaries and data ownership',
  summary: 'Compare two ways to split a growing monolith: a few coarse domain services, usually on one shared database, or microservices that each own their data. Learn where the boundaries and transactions belong.',
  level: 'Intermediate',
  minutes: 14,
  prereqs: ['monolithic-styles', 'modularity-coupling'],
  learn: [
    'Why teams split a monolith, and why many shouldn’t',
    'Service-based: a few domain services on one database',
    'Microservices: bounded contexts that own their data',
    'Drawing boundaries around transactions and purpose',
    'Distributed monoliths, sagas and the cost of the network',
  ],
  steps: [
    step({
      id: 'contention',
      short: 'Teams collide',
      kind: 'problem',
      title: 'Three teams, one deployment',
      body: [
        'An online store started as one app. Now three teams work on it: orders, catalog and accounts. They edit the same code, wait on each other’s releases, and argue about who owns what. BM calls this **delivery contention**.',
        'Everything still ships together, which makes it a monolith. That is not wrong in itself; BM calls the monolith the sensible default. But here the teams want to release on their own.',
      ],
      callouts: [
        callout('good-to-know', 'Monoliths are a valid choice', 'Single-process and modular monoliths have a simpler deployment topology and are easier to test and monitor.', ['f3']),
      ],
      facts: ['f1', 'f2', 'f3'],
      scene: scene(
        'The store UI calls one app that holds orders, catalog and accounts code; three teams push changes into the same deployment. The store and teams are illustrative.',
        [ui({ state: 'active' }), node('mono', 'server', 'Store app', 5, 4, { state: 'slow', badge: '3 teams, 1 release' }), sharedDb()],
        [edge('ui-mono', 'ui', 'mono', { active: true }), edge('mono-db', 'mono', 'db', { active: true })],
        [packet('ui-mono'), packet('mono-db', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'split-shared-db',
      short: 'Split, share the DB',
      kind: 'naive',
      title: 'First try: many small services, one database',
      body: [
        'Split the code into many small services; this sketch shows five: Order, Payment, Inventory, Catalog and Account. Keep one database so nothing has to change in the data layer.',
        'Each service reads and writes whichever tables it needs, and calls other services whenever it needs their data. It looks like microservices.',
      ],
      whatChanged: ['+ Many fine-grained services', 'Same shared database'],
      metrics: [metric('svcs', 'Services', '5')],
      facts: [],
      scene: scene(
        'Five small services all read and write the same database and call each other. The service list is illustrative.',
        [
          ui({ state: 'active' }),
          node('ord', 'service', 'Order', 4, 1, { state: 'active' }),
          node('pay', 'service', 'Payment', 4, 4, { state: 'active' }),
          node('inv', 'service', 'Inventory', 4, 7, { state: 'active' }),
          node('cat', 'service', 'Catalog', 7, 1),
          node('acc', 'service', 'Account', 7, 7),
          node('db', 'database', 'Shared DB', 11, 4),
        ],
        [
          edge('ui-ord', 'ui', 'ord', { active: true }),
          edge('ord-pay', 'ord', 'pay', { active: true }),
          edge('pay-inv', 'pay', 'inv', { active: true }),
          ...['ord', 'pay', 'inv', 'cat', 'acc'].map((id) => edge(`${id}-db`, id, 'db', { active: true })),
        ],
        [packet('ui-ord'), packet('ord-pay', { delayMs: 700 }), packet('pay-inv', { delayMs: 1400 }), packet('ord-db', { delayMs: 300 }), packet('inv-db', { delayMs: 2100 })],
        ['request'],
      ),
    }),
    step({
      id: 'distributed-monolith',
      short: 'Distributed monolith',
      kind: 'break',
      title: 'Now you have the worst of both worlds',
      body: [
        'Someone renames a column in the orders table, a backward-incompatible change. Every service that reads that table has to change and ship with it, and if all five share one library of table classes, all five must rebuild and redeploy. Library versioning helps, but it is still hard to tell who is affected. And a checkout now hops between services over the network; if the payment call fails after the order row is written, the data is left half done.',
        'BM calls this a **distributed monolith**: many services that still have to deploy together. In BM’s experience it has the downsides of a distributed system and of a monolith, without enough of the upsides of either.',
      ],
      callouts: [
        callout('anti-pattern', 'Shared tables couple everything', 'Sharing databases is especially problematic for independent deployability. BM: don’t share databases unless you really need to.', ['f35', 'f36']),
      ],
      facts: ['f4', 'f10', 'f12', 'f24', 'f35', 'f36'],
      scene: scene(
        'A backward-incompatible change to the orders table forces Order and Inventory, which read it, to change and redeploy with it, and the payment call in a checkout fails midway. Which services read which tables is illustrative.',
        [
          ui(),
          node('ord', 'service', 'Order', 4, 1, { state: 'failed', badge: 'order saved…' }),
          node('pay', 'service', 'Payment', 4, 4, { state: 'failed', badge: 'card expired' }),
          node('inv', 'service', 'Inventory', 4, 7, { state: 'slow', badge: 'must redeploy' }),
          node('cat', 'service', 'Catalog', 7, 1),
          node('acc', 'service', 'Account', 7, 7),
          node('db', 'database', 'Shared DB', 11, 4, { state: 'slow', badge: 'orders column renamed' }),
        ],
        [
          edge('ui-ord', 'ui', 'ord', { active: true }),
          edge('ord-pay', 'ord', 'pay', { style: 'error', active: true }),
          edge('pay-inv', 'pay', 'inv', { broken: true }),
          ...['ord', 'pay', 'inv', 'cat', 'acc'].map((id) => edge(`${id}-db`, id, 'db', id === 'ord' || id === 'inv' ? { style: 'error', active: true } : {})),
        ],
        [packet('ui-ord'), packet('ord-pay', { style: 'error', delayMs: 900, dropAt: 0.6 }), packet('ord-db', { style: 'error', reverse: true }), packet('inv-db', { style: 'error', reverse: true, delayMs: 400 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'service-based',
      short: 'Service-based style',
      kind: 'technique',
      title: 'Option A: a few coarse domain services',
      body: [
        'Service-based architecture is a style in its own right, which FoSA calls one of the most pragmatic. Split by **domain**, not by table, into a handful of coarse services: usually 4 to 12, about 7 on average. They are deployed separately but typically still share one database.',
        'A domain service typically handles a whole business request itself. In FoSA’s example, Order places the order, generates the ID, applies payment and updates inventory in one request. If the card has expired, one ACID database transaction rolls back the order and inventory rows it wrote. That rollback covers only this service’s database; the card provider sits outside it.',
      ],
      callouts: [
        callout('key-idea', 'Few services, real transactions', 'Coarse services keep database commits and rollbacks inside one service. FoSA says this style preserves ACID transactions better than any other distributed style.', ['f9', 'f20']),
      ],
      whatChanged: ['Merge into 3 domain services (illustrative)', 'Checkout inside Order, one local database transaction'],
      metrics: [metric('svcs', 'Typical service count', '4–12', ['f6'], true)],
      facts: ['f5', 'f6', 'f7', 'f8', 'f9', 'f20'],
      scene: scene(
        'The UI calls Order, which asks the card provider to apply payment and writes the order and inventory rows in one local transaction against the shared database; the provider is outside that transaction. Catalog and Account stay independent. Three services and the provider node are illustrative.',
        [ui({ state: 'active' }), ...coarse({ order: { state: 'active', badge: 'order + stock rows, 1 local txn' } }), sharedDb(), node('cardco', 'gateway', 'Card provider', 10, 1, { sub: 'outside the transaction' })],
        [...toCoarse((id) => ({ active: id === 'order' })), ...toShared((id) => ({ active: id === 'order', bidirectional: id === 'order' })), edge('order-cardco', 'order', 'cardco', { active: true, bidirectional: true, label: 'apply payment' })],
        [packet('ui-order'), packet('order-cardco', { delayMs: 600 }), packet('order-db', { delayMs: 900 }), packet('order-cardco', { style: 'response', reverse: true, delayMs: 1300 }), packet('order-db', { style: 'response', reverse: true, delayMs: 1800 })],
      ),
    }),
    step({
      id: 'partition-db',
      short: 'Partition the schema',
      kind: 'technique',
      title: 'Tame the shared database',
      body: [
        'The shared database is still a risk: a table change can hit every service. The least effective setup is one shared library of entity classes for all services, because any table change forces every service to rebuild and redeploy.',
        'FoSA’s fix: partition the database logically by domain, with one library per domain. An invoicing table change then touches only services that use the invoicing library. You can go further and split databases per domain, as long as no other service needs that data.',
      ],
      callouts: [
        callout('warning', 'Common tables still need care', 'Tables every service uses still need coordination across all services when they change.', ['f13']),
      ],
      whatChanged: ['Schema split into domain partitions', 'One entity library per domain'],
      facts: ['f12', 'f13', 'f14'],
      scene: scene(
        'The shared database is divided into order, catalog and account partitions; a change to the order partition touches only the Order service.',
        [
          ui(),
          ...coarse({ order: { state: 'active', badge: 'only one affected' } }),
          node('db', 'database', 'Shared DB', 10, 4, { sub: 'order | catalog | account', badge: 'order tables changed' }),
        ],
        [...toCoarse(), ...toShared((id) => ({ active: id === 'order' }))],
        [packet('order-db', { reverse: true, style: 'response' })],
      ),
    }),
    step({
      id: 'own-your-data',
      short: 'Own your data',
      kind: 'technique',
      title: 'Option B: microservices that own their data',
      body: [
        'Microservices are the other choice. Each one is a **bounded context**: its code and schema are coupled inside, but never to another context’s database or classes. Services still depend on each other through explicit, stable published contracts, such as an API or events on a topic. Each runs in its own process, encapsulates its own database where it needs one, and can be changed, deployed and released without deploying anything else.',
        'Need a customer’s name in the Order service? Ask the Account service for it, or keep a replicated or cached copy; don’t read its tables. The owner decides what to share and what to hide, and can even switch to a more suitable database without affecting other teams.',
      ],
      callouts: [
        callout('key-idea', 'Duplication over coupling', 'Reuse costs coupling. Microservices aim for high decoupling, so they prefer duplicating a small class to sharing it.', ['f22']),
      ],
      whatChanged: ['+ Database per service where needed', 'Private internals, data shared through published contracts'],
      facts: ['f21', 'f22', 'f23', 'f28', 'f29', 'f33', 'f34', 'f35', 'f36'],
      scene: scene(
        'Order, Catalog and Account each have their own database; Order asks Account for a customer name through its API instead of reading Account’s tables.',
        [
          ui({ state: 'active' }),
          svc('order', 'Order', 1, { state: 'active' }),
          svc('catalog', 'Catalog', 4),
          svc('account', 'Account', 7, { state: 'active', badge: 'owns customer data' }),
          node('odb', 'database', 'Order DB', 10, 1),
          node('cdb', 'database', 'Catalog DB', 10, 4),
          node('adb', 'database', 'Account DB', 10, 7),
        ],
        [
          ...toCoarse((id) => ({ active: id === 'order' })),
          edge('order-odb', 'order', 'odb', { active: true }),
          edge('catalog-cdb', 'catalog', 'cdb'),
          edge('account-adb', 'account', 'adb', { active: true }),
          edge('order-account', 'order', 'account', { active: true, bidirectional: true, label: 'GET customer name' }),
        ],
        [packet('ui-order'), packet('order-account', { delayMs: 900 }), packet('account-adb', { delayMs: 1800 }), packet('order-account', { style: 'response', reverse: true, delayMs: 2700 })],
      ),
    }),
    step({
      id: 'boundaries',
      short: 'Draw the boundaries',
      kind: 'technique',
      title: 'Where to cut: purpose, transactions, chatter',
      body: [
        'The classic mistake is going too small, then wiring the pieces back together with calls. "Microservice" is a label, not a size target. FoSA gives three checks for a boundary:',
        '**Purpose**: each service does one significant, cohesive job. **Transactions**: entities that must cooperate in a transaction are a clue to the service size. **Choreography**: services that constantly talk to do their work may belong back in one bigger service.',
      ],
      callouts: [
        callout('key-idea', 'Slices, not layers', 'Changes usually cut across UI, logic and data, so draw services as end-to-end slices of one business capability.', ['f37']),
      ],
      whatChanged: ['Order + Payment + Inventory → one Checkout service (illustrative)'],
      facts: ['f26', 'f27', 'f37'],
      scene: scene(
        'Order, Payment and Inventory merge into one Checkout service with its own database, so the order and inventory writes commit in one local transaction; an external card charge would still sit outside it. The merge is illustrative.',
        [
          ui({ state: 'active' }),
          svc('order', 'Checkout', 1, { state: 'new', sub: 'order + pay + stock' }),
          svc('catalog', 'Catalog', 4),
          svc('account', 'Account', 7),
          node('odb', 'database', 'Checkout DB', 10, 1, { state: 'active', badge: 'local writes, one transaction' }),
          node('cdb', 'database', 'Catalog DB', 10, 4),
          node('adb', 'database', 'Account DB', 10, 7),
        ],
        [...toCoarse((id) => ({ active: id === 'order' })), edge('order-odb', 'order', 'odb', { active: true, bidirectional: true }), edge('catalog-cdb', 'catalog', 'cdb'), edge('account-adb', 'account', 'adb')],
        [packet('ui-order'), packet('order-odb', { delayMs: 900 }), packet('order-odb', { style: 'response', reverse: true, delayMs: 1800 })],
      ),
    }),
    step({
      id: 'transactions',
      short: 'No cross-service txn',
      kind: 'tradeoff',
      title: 'Data ownership costs you the easy transaction',
      body: [
        'With a database per service, a local database transaction no longer covers the whole change, and similar safety is hard to get. BM finds distributed transactions highly problematic in most cases. FoSA’s advice: don’t do transactions across services; fix the granularity instead.',
        'When you truly must, FoSA shows an orchestrated **saga**: a mediator calls each service and, if a step fails, asks the steps that succeeded to undo their work. That undo is not a rollback. It is a new compensating operation, such as cancelling an order that was already committed, and it can fail too. Holding each step pending until the mediator confirms adds coordination traffic; building a do and an undo for every operation means undo steps tend to be significantly more complex. Exceptions exist, but FoSA says to use sagas sparingly.',
      ],
      callouts: [
        callout('warning', 'If sagas are everywhere…', 'A few cross-service transactions are sometimes necessary. If they dominate the design, the services are probably too fine-grained.', ['f30']),
      ],
      facts: ['f25', 'f30', 'f31', 'f38'],
      scene: scene(
        'An orchestrated saga: the mediator has Order commit an order, then calls Payment; Payment fails, so the mediator sends Order a compensating cancel-order request, a new operation rather than a rollback.',
        [
          node('saga', 'service', 'Saga mediator', 1, 4, { state: 'active' }),
          node('ord', 'service', 'Order', 6, 1, { state: 'active', badge: 'compensate: cancel order' }),
          node('pay', 'service', 'Payment', 6, 7, { state: 'failed', badge: 'failed' }),
          node('odb', 'database', 'Order DB', 11, 1, { badge: 'order committed → cancelled' }),
          node('pdb', 'database', 'Payment DB', 11, 7),
        ],
        [
          edge('s-o', 'saga', 'ord', { active: true, bidirectional: true }),
          edge('s-p', 'saga', 'pay', { style: 'error', active: true }),
          edge('o-db', 'ord', 'odb', { active: true }),
          edge('p-db', 'pay', 'pdb'),
        ],
        [packet('s-o'), packet('s-p', { style: 'error', delayMs: 900, dropAt: 0.7 }), packet('s-o', { style: 'error', delayMs: 1800 }), packet('o-db', { delayMs: 2700 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'compare',
      short: 'Compare the two',
      kind: 'tradeoff',
      title: 'Service-based vs microservices',
      body: [
        '**Service-based**: few coarse services, usually one shared database, ACID inside each service, simpler and cheaper. But a change to order placement means testing the whole Order service, payment included, and scaling replicates more functionality than finer-grained services would.',
        '**Microservices**: small services that each own their data. FoSA rates them five stars for scalability, elasticity and evolutionary change, with 1 to many quanta and the most distinct quanta of any modern style. The price: many network calls and security checks often hurt performance, and keeping data consistent across services gets harder.',
      ],
      metrics: [
        metric('sb-quanta', 'Service-based quanta', '1 if DB shared', ['f17'], true),
        metric('ms-quanta', 'Microservices quanta', '1 to many', ['f32'], true),
      ],
      facts: ['f5', 'f6', 'f9', 'f11', 'f17', 'f19', 'f24', 'f32', 'f38'],
      scene: scene(
        'On the left, three domain services share one database; on the right, three microservices each own a database. The service names are illustrative.',
        [
          node('a1', 'service', 'Order', 1, 1, { sub: 'coarse' }),
          node('a2', 'service', 'Catalog', 1, 4, { sub: 'coarse' }),
          node('a3', 'service', 'Account', 1, 7, { sub: 'coarse' }),
          node('adb', 'database', 'Shared DB', 4, 4, { badge: 'one quantum' }),
          node('b1', 'service', 'Checkout', 8, 1, { state: 'active' }),
          node('b2', 'service', 'Catalog', 8, 4, { state: 'active' }),
          node('b3', 'service', 'Account', 8, 7, { state: 'active' }),
          node('bdb1', 'database', 'DB', 11, 1),
          node('bdb2', 'database', 'DB', 11, 4),
          node('bdb3', 'database', 'DB', 11, 7),
        ],
        [
          edge('a1-db', 'a1', 'adb', { active: true }), edge('a2-db', 'a2', 'adb', { active: true }), edge('a3-db', 'a3', 'adb', { active: true }),
          edge('b1-db', 'b1', 'bdb1', { active: true }), edge('b2-db', 'b2', 'bdb2', { active: true }), edge('b3-db', 'b3', 'bdb3', { active: true }),
        ],
        [packet('a1-db'), packet('a2-db', { delayMs: 300 }), packet('b1-db', { delayMs: 600 }), packet('b3-db', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'recycling',
      short: 'Recycling example',
      kind: 'case',
      title: 'Case: scale only the busy services',
      body: [
        'FoSA’s electronics recycling system is service-based: quoting, receiving, assessment, accounting, item status, recycling and reporting are separate domain services. Only the customer-facing Quoting and ItemStatus services need more instances.',
        'Assessment changes constantly as new devices arrive, but that change stays inside one service. Because the services are usually self-contained and don’t call each other, FoSA notes that if the Receiving service goes down, the other six keep working. That is about one service process failing; services that share a database still depend on it. With a customer-facing quantum (its own UI, a database shared by Quoting and ItemStatus) and an internal quantum on a shared internal database, the example has two quanta.',
      ],
      metrics: [metric('quanta', 'Quanta in the example', '2', ['f17'], true)],
      facts: ['f15', 'f16', 'f17', 'f18'],
      scene: scene(
        'Customer-facing Quoting runs three instances (an illustrative count) on the customer-facing database it shares with ItemStatus, while internal Assessment and Receiving share an internal database; the Receiving service process is down without affecting the others. Other services are omitted.',
        [
          node('cust', 'user', 'Customers', 0, 2),
          node('quote', 'service', 'Quoting', 4, 0, { state: 'active', badge: '×3 instances' }),
          node('status', 'service', 'ItemStatus', 4, 3),
          node('cdb', 'database', 'Customer-facing DB', 8, 2, { sub: 'shared by Quoting + ItemStatus' }),
          node('staff', 'user', 'Staff', 0, 6),
          node('assess', 'service', 'Assessment', 4, 5, { state: 'active', badge: 'changes often' }),
          node('recv', 'service', 'Receiving', 4, 8, { state: 'failed', badge: 'process down' }),
          node('idb', 'database', 'Internal DB', 8, 6),
        ],
        [
          edge('c-q', 'cust', 'quote', { active: true }),
          edge('q-db', 'quote', 'cdb', { active: true }),
          edge('c-st', 'cust', 'status'),
          edge('st-db', 'status', 'cdb'),
          edge('s-a', 'staff', 'assess', { active: true }),
          edge('s-r', 'staff', 'recv', { broken: true, style: 'error' }),
          edge('a-db', 'assess', 'idb', { active: true }),
          edge('r-db', 'recv', 'idb', { broken: true }),
        ],
        [packet('c-q', { count: 3, durationMs: 700 }), packet('q-db', { delayMs: 700 }), packet('s-a', { delayMs: 300 }), packet('a-db', { delayMs: 1200 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Recap: draw boundaries around data',
      body: [
        'Services that must still be deployed in lockstep are a distributed monolith, and a shared database is a common source of that pressure. Service-based architecture is a pragmatic choice in its own right: a few coarse domain services, usually on one shared database that you can partition logically by domain, with ACID inside each one.',
        'Microservices are the other choice: bounded contexts that keep their internals private, own their persisted data where needed, share it through stable published contracts such as APIs and events, and deploy independently. Draw boundaries around purpose and transactions, avoid cross-service transactions, and remember BM’s warning that brand-new products and small teams are often better off with a monolith first.',
      ],
      facts: ['f3', 'f4', 'f5', 'f6', 'f9', 'f13', 'f27', 'f28', 'f30', 'f34', 'f35', 'f36', 'f39'],
      scene: scene(
        'Three services, each with its own database, talking only through published contracts. The services are illustrative.',
        [
          ui({ state: 'active' }),
          svc('order', 'Checkout', 1, { state: 'active' }),
          svc('catalog', 'Catalog', 4, { state: 'active' }),
          svc('account', 'Account', 7, { state: 'active' }),
          node('odb', 'database', 'Checkout DB', 10, 1),
          node('cdb', 'database', 'Catalog DB', 10, 4),
          node('adb', 'database', 'Account DB', 10, 7),
        ],
        [...toCoarse(() => ({ active: true })), edge('order-odb', 'order', 'odb', { active: true }), edge('catalog-cdb', 'catalog', 'cdb', { active: true }), edge('account-adb', 'account', 'adb', { active: true })],
        [packet('ui-order'), packet('ui-catalog', { delayMs: 300 }), packet('ui-account', { delayMs: 600 })],
        ['request'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Separate deployments let teams change and release their part without waiting on everyone else.',
      'Hiding data behind a stable published contract is what makes independent deployment real; a shared schema can push services into deploying together when a table changes incompatibly.',
    ],
    when: [
      'Service-based: you want domain-level separation and separate deploys without the cost and complexity of microservices, and you still want ACID transactions.',
      'Microservices: parts need very different scale or elasticity, many teams must release independently, and the domain is stable enough to draw lasting boundaries.',
    ],
    whenNot: [
      'Often, microservices for brand-new products, startups or very small teams: boundaries tend to keep moving and the "microservice tax" weighs heavily; BM suggests moving later, once the domain settles.',
      'Any split that keeps services coupled through shared tables and lock-step releases; that is a distributed monolith.',
      'When most business operations need transactions across many services; fix the granularity instead.',
    ],
    how: [
      'Start from domains: a few coarse services (often 4 to 12), each running whole business requests inside itself.',
      'If you keep one database, partition it by domain with one entity library per domain.',
      'For microservices, keep internals private, give each service its own database where it needs persisted data, and share data through stable published contracts (APIs, events) or replicated and cached copies.',
      'Check boundaries for purpose, transactions and chattiness; use sagas only for the rare cross-service transaction.',
    ],
    tradeoffs: [
      'Service-based: simpler, cheaper and transactional, but changes and tests cover a larger service, and scaling replicates more code.',
      'Microservices: FoSA rates them highest for scalability, elasticity and evolution, but network calls and per-endpoint security checks can cost performance, and consistency across databases gets harder.',
      'Duplication over reuse buys decoupling at the cost of repeated code.',
    ],
    facts: ['f2', 'f3', 'f5', 'f6', 'f9', 'f11', 'f13', 'f19', 'f20', 'f24', 'f27', 'f28', 'f30', 'f31', 'f32', 'f34', 'f35', 'f36', 'f38', 'f39', 'f4', 'f22'],
  },
  quiz: [
    {
      q: 'Ten services were split out of a monolith, but they all share one database and must be released together. What is this?',
      options: ['A microservice architecture', 'A distributed monolith', 'A microkernel', 'A modular monolith'],
      answer: 1,
      explain: 'Multiple services that must still deploy together form a distributed monolith, with the downsides of both a distributed system and a monolith.',
      facts: ['f4'],
    },
    {
      q: 'Why can a service-based Order service roll back a checkout when the card has expired?',
      options: [
        'It uses a saga mediator',
        'Its order and inventory writes run inside one coarse service with a local ACID transaction',
        'It retries the payment until it succeeds',
        'Each step has its own database',
      ],
      answer: 1,
      explain: 'Domain services are coarse-grained, so the checkout’s database writes happen in one service and one local transaction that can be rolled back. The rollback covers only those database changes, not an external card charge.',
      facts: ['f8', 'f9'],
    },
    {
      q: 'Your microservices keep needing transactions across services. What does FoSA advise?',
      options: [
        'Add a distributed transaction coordinator everywhere',
        'Share one database between them',
        'Fix the granularity; needing them often means services are too fine-grained',
        'Use more choreography',
      ],
      answer: 2,
      explain: 'FoSA’s best advice is not to do transactions across microservices but to fix the granularity; when they keep appearing, revisit the service size. Transaction boundaries are a common indicator of granularity. Exceptions exist, so sagas remain an option, used sparingly.',
      facts: ['f30', 'f31'],
    },
  ],
  sources: [
    { id: 'f1', claim: "BM defines a monolith as a unit of deployment: when all functionality in a system must be deployed together, it is a monolith.", cite: "BM p.32" },
    { id: 'f2', claim: "As more people work in one place they get in each other's way: developers want to change the same code, teams want to release at different times, and ownership is confused; BM calls this delivery contention, and a microservice architecture gives more concrete boundaries for ownership lines, though it does not guarantee the problem goes away.", cite: "BM p.36" },
    { id: 'f3', claim: "In BM's view, single-process and modular monoliths have real advantages, such as a simpler deployment topology and simpler testing and monitoring, and a monolithic architecture is a valid choice and, in the author's opinion, the sensible default.", cite: "BM pp.36–37" },
    { id: 'f4', claim: "A distributed monolith is a system of multiple services that must still be deployed together; in BM's experience it has the disadvantages of both a distributed system and a single-process monolith, and it typically emerges when changes ripple across tightly coupled service boundaries.", cite: "BM pp.35–36" },
    { id: 'f5', claim: "FoSA describes service-based architecture as a hybrid of the microservices style and one of the most pragmatic styles: it is distributed, but without the same level of complexity and cost as microservices or event-driven architecture.", cite: "FoSA p.133" },
    { id: 'f6', claim: "Its basic topology is a separately deployed user interface, separately deployed remote coarse-grained domain services, and a monolithic database; because the services typically share one database, there are generally 4 to 12 services in an application context, about 7 on average.", cite: "FoSA p.133" },
    { id: 'f7', claim: "Services in a service-based architecture are usually accessed from the user interface over a remote protocol, typically REST, and the style typically uses a centrally shared database so services can use SQL queries and joins like a traditional monolith.", cite: "FoSA pp.133–134" },
    { id: 'f8', claim: "A domain service's API facade orchestrates a request internally; FoSA's OrderService places an order, generates an order ID, applies the payment, and updates inventory in one request, where microservices would likely orchestrate many separate services.", cite: "FoSA p.138" },
    { id: 'f9', claim: "Because domain services are coarse-grained, they use regular ACID database transactions with commit and rollback to ensure database integrity within a single domain service; if a customer's credit card has expired, everything added to the database can be removed with a rollback and the customer told the payment cannot be applied.", cite: "FoSA p.139" },
    { id: 'f10', claim: "In the same checkout split across fine-grained microservices, the order may already be inserted when the remote payment call fails, leaving data inconsistent and raising questions such as what happens to the reserved inventory.", cite: "FoSA p.139" },
    { id: 'f11', claim: "The trade-off of coarse services: a change to order placement in a service-based OrderService means testing the whole service, including payment processing, and deploying more code with more risk, whereas in microservices the change would touch only a small OrderPlacement service.", cite: "FoSA p.139" },
    { id: 'f12', claim: "With one shared database, a table schema change can, if not done properly, potentially affect every service; a single shared library of entity objects for all services is the least effective approach, because any table change forces a change and redeploy of every service, whether or not it uses the changed table; shared library versioning can help, but it is still hard to know which services a change actually affects.", cite: "FoSA pp.139–140" },
    { id: 'f13', claim: "FoSA suggests logically partitioning the shared database into domains with one shared library per domain, so a change to an invoicing table affects only the services that use the invoicing library; common tables used by all services still need coordination.", cite: "FoSA pp.140–141" },
    { id: 'f14', claim: "The database can also be split into separate databases, even one per domain service; it is important that the data in each one is not needed by another domain service, to avoid interservice communication and duplicated data.", cite: "FoSA p.135" },
    { id: 'f15', claim: "In FoSA's electronics recycling example, each domain (quoting, receiving, assessment, accounting, item status, recycling, reporting) is a separately deployed service, and only the customer-facing Quoting and ItemStatus services need to scale.", cite: "FoSA pp.141–142" },
    { id: 'f16', claim: "The frequently changed Assessment service in that example isolates its changes to a single domain service, which supports agility, testability, and deployability.", cite: "FoSA p.143" },
    { id: 'f17', claim: "In a service-based architecture, services that all share the same database or user interface form a single quantum; federating the user interface and database can create multiple quanta, and FoSA's recycling example has two: a customer-facing quantum with its own user interface, database, and the Quoting and ItemStatus services, and an internal-operations quantum whose services share one database.", cite: "FoSA pp.144–145" },
    { id: 'f18', claim: "Service-based fault tolerance rates high (four stars) because services are usually self-contained and do not use interservice communication; in FoSA's recycling example, if the Receiving service goes down, it doesn't impact any of the other six services.", cite: "FoSA pp.145–146" },
    { id: 'f19', claim: "Service-based scalability rates three stars and elasticity two because the coarse services replicate more functionality than finer-grained ones, making scaling less efficient in machine resources and cost.", cite: "FoSA p.146" },
    { id: 'f20', claim: "Service-based architecture preserves ACID transactions better than any other distributed architecture, although when the UI or gateway orchestrates two or more domain services the transaction must rely on sagas and BASE transactions.", cite: "FoSA p.146" },
    { id: 'f21', claim: "Microservices were popularized by Martin Fowler and James Lewis's \"Microservices\" blog post of March 2014 and are heavily inspired by domain-driven design's bounded context, in which internal parts such as code and data schemas are coupled together but never to anything outside the context, such as a database or class definition from another bounded context.", cite: "FoSA p.208" },
    { id: 'f22', claim: "The negative trade-off of reuse is coupling; when the goal is high decoupling, architects favor duplication over reuse, and the primary goal of microservices is high decoupling.", cite: "FoSA p.208" },
    { id: 'f23', claim: "Each microservice runs in its own process and is expected to include all the parts it needs to operate independently, including its database.", cite: "FoSA p.209" },
    { id: 'f24', claim: "Microservices often pay a performance cost: network calls take much longer than method calls, and security checks at every endpoint add processing time.", cite: "FoSA pp.209–210" },
    { id: 'f25', claim: "Because microservices is a distributed architecture, experienced architects advise against transactions across service boundaries, which makes service granularity the key to success.", cite: "FoSA p.210" },
    { id: 'f26', claim: "A common mistake is making microservices too small, which forces architects to build communication links back between them; Fowler is quoted as saying \"microservice\" is a label, not a description.", cite: "FoSA p.210" },
    { id: 'f27', claim: "FoSA's guidelines for service boundaries: purpose (each service is functionally cohesive around one significant behavior), transactions (entities that must cooperate in a transaction suggest a boundary), and choreography (services that need extensive communication may be bundled back into a larger service).", cite: "FoSA pp.210–211" },
    { id: 'f28', claim: "Microservices require data isolation and try to avoid shared schemas and databases used as integration points; architects must then either pick one domain as the source of truth for a fact and ask it, or distribute information with replication or caching.", cite: "FoSA p.211" },
    { id: 'f29', claim: "Data isolation also lets each service choose the most suitable database and change its mind without affecting other teams.", cite: "FoSA p.211" },
    { id: 'f30', claim: "The best advice for transactions across microservices is not to do them but to fix the granularity; needing them often means services are too fine-grained, and transaction boundaries are a common indicator of service granularity.", cite: "FoSA pp.220–221" },
    { id: 'f31', claim: "When cross-service transactions are truly needed, FoSA illustrates the saga pattern with a mediator that calls each part and, if one part fails, sends requests telling the parts that succeeded to undo their work, a compensating transaction framework; one implementation holds requests pending until the mediator confirms, creating a lot of coordination traffic, another builds a do and an undo for each operation, where undo operations tend to be significantly more complex; exceptions exist, but FoSA advises using sagas sparingly.", cite: "FoSA pp.221–222" },
    { id: 'f32', claim: "FoSA's ratings give microservices 1 to many quanta and five stars for scalability, elasticity, and evolutionary change, its high points, and say it has the most distinct quanta of any modern architecture; performance is often an issue because of the many network calls and security checks.", cite: "FoSA pp.224–225" },
    { id: 'f33', claim: "BM defines microservices as independently releasable services modeled around a business domain; they are a type of service-oriented architecture in which independent deployability is key.", cite: "BM p.18" },
    { id: 'f34', claim: "Microservices hide internal details such as technology and data storage, so they avoid shared databases in most circumstances and each one encapsulates its own database where required; BM's example microservice exposes its functionality over a REST API and a topic.", cite: "BM p.19" },
    { id: 'f35', claim: "Independent deployability means you can change, deploy, and release one microservice without deploying any others; achieving it requires loosely coupled services with explicit, stable contracts, and sharing databases is especially problematic.", cite: "BM pp.21–22" },
    { id: 'f36', claim: "If a microservice wants data held by another, it should ask that microservice for it; this lets the owner decide what to share and what to hide. BM's advice: don't share databases unless you really need to.", cite: "BM pp.24–25" },
    { id: 'f37', claim: "In BM's experience, changes in functionality typically span multiple layers of a three-tiered architecture, so microservices are drawn as end-to-end slices of business functionality, prioritizing cohesion of business functionality over technical functionality.", cite: "BM p.23" },
    { id: 'f38', claim: "Moving from one database to many makes data consistency harder: database transactions cannot easily give the same safety, distributed transactions are in most cases highly problematic, and teams may need sagas and eventual consistency.", cite: "BM p.52" },
    { id: 'f39', claim: "BM considers microservices often a bad choice for brand-new products or startups, because the domain is still changing and moving service boundaries is expensive; small teams also pay a \"microservice tax\" just to deploy and manage the services.", cite: "BM pp.52–53" },
  ],
}

export default lesson
