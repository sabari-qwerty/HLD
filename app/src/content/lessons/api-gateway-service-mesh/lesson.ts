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

// The shop, its three services and every call count below are an illustrative scenario.
const mobile = (extra: Partial<DNode> = {}) => node('mobile', 'mobile', 'Mobile app', 1, 2, { state: 'active', ...extra })
const web = (extra: Partial<DNode> = {}) => node('web', 'client', 'Web app', 1, 6, extra)
const svc = (id: string, label: string, y: number, extra: Partial<DNode> = {}) => node(id, 'service', label, 10, y, extra)
const services = (extra: (id: string) => Partial<DNode> = () => ({})) => [
  svc('orders', 'Orders', 1, extra('orders')),
  svc('catalog', 'Catalog', 4, extra('catalog')),
  svc('users', 'Users', 7, extra('users')),
]
const gateway = (extra: Partial<DNode> = {}) => node('gw', 'gateway', 'API gateway', 5, 4, { state: 'active', ...extra })
const gwTo = (extra: (id: string) => Partial<DEdge> = () => ({})) =>
  ['orders', 'catalog', 'users'].map((id) => edge(`gw-${id}`, 'gw', id, { active: true, ...extra(id) }))

const lesson: Lesson = {
  num: 74,
  slug: 'api-gateway-service-mesh',
  title: 'API gateway, BFF, sidecars & service mesh',
  summary: 'Put one front door in front of your services, give each user interface its own backend, and move service-to-service plumbing into sidecar proxies, and learn what each layer costs.',
  level: 'Intermediate',
  minutes: 14,
  prereqs: ['load-balancing', 'service-discovery'],
  learn: [
    'Why clients should not call internal services directly',
    'What an API gateway does: routing, composition, auth',
    'Why a gateway full of logic slows teams down',
    'Backends for frontends: one backend per UI',
    'Sidecars and a service mesh for east-west calls',
  ],
  steps: [
    step({
      id: 'many-calls',
      short: 'Many services',
      kind: 'problem',
      title: 'One screen now needs three services',
      body: [
        'Your shop was split into services: Orders, Catalog and Users. The mobile app’s home screen needs a little from each.',
        'So one screen now costs several network requests. On a phone, each request uses battery.',
      ],
      metrics: [metric('calls', 'Requests per screen', '3')],
      facts: ['f1'],
      scene: scene(
        'A mobile app sends three separate requests, one to each service. The shop and its services are illustrative.',
        [mobile(), ...services(() => ({ state: 'active' }))],
        [
          edge('m-orders', 'mobile', 'orders', { active: true }),
          edge('m-catalog', 'mobile', 'catalog', { active: true }),
          edge('m-users', 'mobile', 'users', { active: true }),
        ],
        [packet('m-orders'), packet('m-catalog', { delayMs: 300 }), packet('m-users', { delayMs: 600 })],
        ['request'],
      ),
    }),
    step({
      id: 'call-directly',
      short: 'Call them directly',
      kind: 'naive',
      title: 'First try: let clients call services directly',
      body: [
        'The easy path: publish each service’s address and let the web and mobile apps call them by DNS name.',
        'It works on day one. But now every client knows how your backend is cut up: which services exist and where they live.',
      ],
      whatChanged: ['Clients hold internal DNS names'],
      facts: ['f2'],
      scene: scene(
        'Each client holds the internal addresses of the services it needs and calls them directly.',
        [mobile(), web({ state: 'active' }), ...services(() => ({ state: 'active' }))],
        [
          edge('m-orders', 'mobile', 'orders', { active: true, label: 'orders.internal' }),
          edge('m-catalog', 'mobile', 'catalog', { active: true }),
          edge('w-catalog', 'web', 'catalog', { active: true }),
          edge('w-users', 'web', 'users', { active: true, label: 'users.internal' }),
        ],
        [packet('m-orders'), packet('m-catalog', { delayMs: 300 }), packet('w-catalog', { delayMs: 150 }), packet('w-users', { delayMs: 450 })],
        ['request'],
      ),
    }),
    step({
      id: 'cant-change',
      short: 'Backend is frozen',
      kind: 'break',
      title: 'Now you cannot change the backend',
      body: [
        'You want to split Catalog into two services and retire the old `catalog.internal` endpoint. Every client that calls that endpoint must change too.',
        'Phones in your users’ pockets update when they choose to, not when you ship. Clients you don’t control make the backend hard to change.',
      ],
      callouts: [
        callout('warning', 'Public APIs live a long time', 'Once a public API is out there, plan to support it for a very long time.', ['f2']),
      ],
      facts: ['f2'],
      scene: scene(
        'The old Catalog endpoint has been removed, so both clients’ direct calls to it fail.',
        [mobile({ state: 'failed' }), web({ state: 'failed' }), svc('orders', 'Orders', 1), svc('catalog', 'Catalog v2', 4, { state: 'new', badge: 'old endpoint removed' }), svc('users', 'Users', 7)],
        [
          edge('m-catalog', 'mobile', 'catalog', { style: 'error', broken: true, label: 'old address' }),
          edge('w-catalog', 'web', 'catalog', { style: 'error', broken: true }),
        ],
        [packet('m-catalog', { style: 'error', dropAt: 0.6 }), packet('w-catalog', { style: 'error', dropAt: 0.6, delayMs: 300 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'gateway',
      short: 'One front door',
      kind: 'technique',
      title: 'Hide the services behind an API gateway',
      body: [
        'Add a layer of indirection. The **API gateway** is a reverse proxy that offers one public API and stands in front of the internal ones.',
        'A routing map says which public endpoint goes to which internal one. When Catalog moves, you update the map. Clients keep calling the same public URL.',
        'Speaking generally, the gateway sits on the edge of your system and handles **north-south** traffic: calls coming in from the outside world.',
      ],
      whatChanged: ['+ API gateway', '+ Routing map: public → internal'],
      metrics: [metric('addr', 'Addresses a client knows', '1')],
      facts: ['f3', 'f4', 'f13'],
      scene: scene(
        'Clients call one gateway, and the gateway routes each call to the right internal service.',
        [mobile(), web({ state: 'active' }), gateway({ sub: 'routing map' }), ...services(() => ({ state: 'active' }))],
        [
          edge('m-gw', 'mobile', 'gw', { active: true, label: '/home' }),
          edge('w-gw', 'web', 'gw', { active: true }),
          ...gwTo((id) => ({ active: id === 'catalog' })),
        ],
        [packet('m-gw'), packet('gw-catalog', { delayMs: 900 }), packet('w-gw', { delayMs: 400 })],
        ['request'],
      ),
    }),
    step({
      id: 'gateway-jobs',
      short: 'Gateway jobs',
      kind: 'technique',
      title: 'What else the gateway can do',
      body: [
        '**Composition:** offer one higher-level call that asks several services and merges the answers, so the client makes fewer requests. **Translation:** turn a public REST call into an internal gRPC call.',
        '**Cross-cutting concerns:** as a reverse proxy it can cache popular responses and rate-limit callers. In UDS’s approach, it authenticates external requests and passes a security token along to internal services. In UDS’s JWT example, the token is signed with a certificate the services trust, so each service can validate it locally.',
      ],
      callouts: [
        callout('key-idea', 'Authenticate at the edge, authorize inside', 'Checking *who* is calling can live in one place at the gateway. UDS says deciding *what they may do* is best left to each service, so the gateway stays free of domain logic.', ['f9']),
        callout('warning', 'Composition has a price', 'Each internal call the response depends on can fail, so a composed API gets less available as it fans out. The services may also disagree if an update has not reached all of them yet.', ['f6']),
      ],
      whatChanged: ['+ Composition', '+ Auth token (e.g. JWT)', '+ Rate limits and caching'],
      metrics: [metric('calls', 'Requests per screen', '1')],
      facts: ['f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f33'],
      scene: scene(
        'One call reaches the gateway, which authenticates it and fans out to all three services with a token. The flow is illustrative.',
        [mobile(), gateway({ sub: 'auth · compose · limit', badge: 'token attached' }), ...services(() => ({ state: 'active' }))],
        [edge('m-gw', 'mobile', 'gw', { active: true, label: 'GET /home', bidirectional: true }), ...gwTo(() => ({ bidirectional: true }))],
        [
          packet('m-gw'),
          packet('gw-orders', { delayMs: 900 }),
          packet('gw-catalog', { delayMs: 900 }),
          packet('gw-users', { delayMs: 900 }),
          packet('m-gw', { style: 'response', reverse: true, delayMs: 2000 }),
        ],
      ),
    }),
    step({
      id: 'fat-gateway',
      short: 'The gateway bloats',
      kind: 'break',
      title: 'Everyone’s logic piles into one gateway',
      body: [
        'The web team wants a rich summary screen. The mobile team wants a smaller one. Both aggregations land in the shared gateway, then conditional logic, then a business process.',
        'Gateway changes are often tightly controlled, so teams may need to file a ticket for the gateway team. Many teams changing one deployable unit means coordination, and delivery slows.',
      ],
      callouts: [
        callout('anti-pattern', 'Smart pipes', 'Newman names call aggregation and protocol rewriting as key misuses. Keep the pipes dumb and the endpoints smart: business logic belongs in services, not in the proxy.', ['f15', 'f16']),
      ],
      metrics: [metric('teams', 'Teams changing the gateway', '3')],
      facts: ['f11', 'f15', 'f16', 'f18'],
      scene: scene(
        'Web and mobile changes both queue up behind one shared gateway, so delivery slows. The team count is illustrative.',
        [mobile(), web({ state: 'active' }), gateway({ sub: 'web + mobile + rules', badge: 'change tickets queued' }), ...services(() => ({ state: 'dimmed' }))],
        [
          edge('m-gw', 'mobile', 'gw', { active: true, label: 'mobile team change' }),
          edge('w-gw', 'web', 'gw', { active: true, label: 'web team change' }),
          ...gwTo(() => ({ active: false })),
        ],
        [packet('m-gw', { count: 2 }), packet('w-gw', { count: 2, delayMs: 300 })],
        ['request'],
      ),
    }),
    step({
      id: 'bff',
      short: 'Backend per UI',
      kind: 'technique',
      title: 'Give each user interface its own backend (BFF)',
      body: [
        'A **backend for frontend** is built for one specific user interface, or one user experience shared by similar clients, and is typically owned by the same team as that UI. The mobile app can make fewer calls and get back less data, which suits limited screens, batteries and data plans. The web BFF returns richer data.',
        'A team that owns its BFF can change it without queueing behind the others. Separately, a thin, generic gateway product can still handle things like API keys and authentication.',
      ],
      callouts: [
        callout('good-to-know', 'How many BFFs?', 'Newman prefers one per type of client: REA ran separate iOS and Android BFFs. SoundCloud shared one for its iOS and Android Listener apps. REA’s rule of thumb: “one experience, one BFF.”', ['f20']),
      ],
      whatChanged: ['+ Mobile BFF', '+ Web BFF', 'Aggregation moves out of the shared gateway'],
      facts: ['f19', 'f20', 'f21', 'f34'],
      scene: scene(
        'The mobile app and web app each call their own backend, and each backend calls the services it needs.',
        [
          mobile(),
          web({ state: 'active' }),
          node('mbff', 'server', 'Mobile BFF', 5, 2, { state: 'new', tag: 'mobile team' }),
          node('wbff', 'server', 'Web BFF', 5, 6, { state: 'new', tag: 'web team' }),
          ...services(() => ({ state: 'active' })),
        ],
        [
          edge('m-mb', 'mobile', 'mbff', { active: true }),
          edge('w-wb', 'web', 'wbff', { active: true }),
          edge('mb-orders', 'mbff', 'orders', { active: true }),
          edge('mb-catalog', 'mbff', 'catalog', { active: true }),
          edge('wb-catalog', 'wbff', 'catalog', { active: true }),
          edge('wb-users', 'wbff', 'users', { active: true }),
        ],
        [packet('m-mb'), packet('mb-orders', { delayMs: 900 }), packet('mb-catalog', { delayMs: 900 }), packet('w-wb', { delayMs: 300 }), packet('wb-users', { delayMs: 1200 })],
        ['request'],
      ),
    }),
    step({
      id: 'east-west-hop',
      short: 'Inside traffic',
      kind: 'break',
      title: 'Routing internal calls through the gateway adds hops',
      body: [
        'Services also call each other: placing an order could trigger several **east-west** calls inside the system. Newman expects more east-west traffic than north-south.',
        'If every internal call goes through the gateway, a call from Orders to Payments normally takes at least one extra network hop, plus whatever work the proxy does.',
      ],
      metrics: [metric('hops', 'Network hops Orders → Payments', '2')],
      facts: ['f17', 'f32'],
      scene: scene(
        'Orders reaches Payments only by going through the central gateway, which adds a network hop. The services are illustrative.',
        [
          node('orders', 'service', 'Orders', 2, 4, { state: 'active' }),
          gateway({ state: 'slow', sub: 'every internal call' }),
          node('payments', 'service', 'Payments', 10, 4, { state: 'active' }),
        ],
        [
          edge('o-gw', 'orders', 'gw', { active: true, label: 'hop 1' }),
          edge('gw-p', 'gw', 'payments', { active: true, label: 'hop 2' }),
        ],
        [packet('o-gw'), packet('gw-p', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'sidecar-mesh',
      short: 'Sidecars and mesh',
      kind: 'technique',
      title: 'Put a small proxy next to every service',
      body: [
        'With the **sidecar** pattern, a service instance’s traffic goes through a proxy process on the same machine. The call to it is local, which is much faster than a remote hop. In a mesh deployed on Kubernetes, each service instance runs in a pod with its own local proxy.',
        'Connect the sidecars and you have a **service mesh**. Common mesh features include mutual TLS, correlation IDs, service discovery and load balancing. A **control plane** configures the proxies and collects data from them. Many meshes build on the Envoy proxy.',
      ],
      callouts: [
        callout('key-idea', 'Why not a shared library?', 'With a library, a change means every service takes the new version and redeploys, and the library must support every runtime your services use. A mesh can roll out communication changes without a rebuild and redeploy.', ['f24', 'f26']),
      ],
      whatChanged: ['+ Sidecar proxy per instance', '+ Control plane', '− Central hop for internal calls'],
      facts: ['f22', 'f24', 'f25', 'f26', 'f27', 'f30'],
      scene: scene(
        'Orders talks to its local sidecar, the sidecar talks to the Payments sidecar, and a control plane configures both.',
        [
          node('orders', 'service', 'Orders', 1, 5, { state: 'active' }),
          node('sc1', 'gateway', 'Sidecar', 4, 5, { state: 'new', sub: 'same machine' }),
          node('sc2', 'gateway', 'Sidecar', 8, 5, { state: 'new', sub: 'same machine' }),
          node('payments', 'service', 'Payments', 11, 5, { state: 'active' }),
          node('cp', 'server', 'Control plane', 6, 1, { state: 'new', sub: 'config · mTLS certs · metrics' }),
        ],
        [
          edge('o-sc1', 'orders', 'sc1', { active: true, label: 'local' }),
          edge('sc1-sc2', 'sc1', 'sc2', { active: true, label: 'mTLS' }),
          edge('sc2-p', 'sc2', 'payments', { active: true, label: 'local' }),
          edge('cp-sc1', 'cp', 'sc1', { style: 'async', active: true }),
          edge('cp-sc2', 'cp', 'sc2', { style: 'async', active: true }),
        ],
        [packet('o-sc1', { durationMs: 400 }), packet('sc1-sc2', { delayMs: 400 }), packet('sc2-p', { delayMs: 1300, durationMs: 400 }), packet('cp-sc1', { style: 'async' }), packet('cp-sc2', { style: 'async' })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'mesh-cost',
      short: 'What a mesh costs',
      kind: 'tradeoff',
      title: 'A mesh is powerful, and it is not free',
      body: [
        'You now run a control plane plus a local proxy beside each service instance, which makes the system a lot more complex. Newman says he can’t easily justify a mesh for five microservices, options are limited off Kubernetes, and switching meshes later is painful.',
        'Meshes mainly handle HTTP-style calls such as REST and gRPC. Traffic through a broker such as Kafka typically bypasses the mesh.',
      ],
      callouts: [
        callout('warning', 'Keep it generic', 'Whatever a gateway or mesh does for every service must be totally generic. Request timeouts and mutual TLS are fine. Business rules are not.', ['f14', 'f24', 'f37']),
      ],
      facts: ['f14', 'f23', 'f24', 'f28', 'f29', 'f37'],
      scene: scene(
        'The mesh carries HTTP calls between sidecars, while a call through Kafka goes around it.',
        [
          node('sc1', 'gateway', 'Orders + sidecar', 2, 2, { state: 'active' }),
          node('sc2', 'gateway', 'Payments + sidecar', 10, 2, { state: 'active' }),
          node('kafka', 'topic', 'Kafka topic', 6, 6, { tag: 'not in the mesh' }),
          node('cp', 'server', 'Control plane', 6, 0, { state: 'slow', sub: 'one more system to run' }),
        ],
        [
          edge('sc1-sc2', 'sc1', 'sc2', { active: true, label: 'HTTP via mesh' }),
          edge('sc1-k', 'sc1', 'kafka', { style: 'async', active: true, label: 'bypasses mesh' }),
          edge('k-sc2', 'kafka', 'sc2', { style: 'async', active: true }),
        ],
        [packet('sc1-sc2'), packet('sc1-k', { style: 'async', delayMs: 400 }), packet('k-sc2', { style: 'async', delayMs: 1300 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'gateway-per-user',
      short: 'Gateway per user type',
      kind: 'case',
      title: 'Case: one gateway for each kind of user',
      body: [
        'In a FoSA case study, a medical system sent admin staff, self-service patients and nurses through one API gateway. The team rated that gateway a high security risk because every kind of caller went through it, and only nurses should reach the medical records exchange interface.',
        'They agreed on a separate gateway per user type. Only the nurses’ gateway has a route to the medical records exchange interface, so admin and self-service calls could never reach it. Newman also sees more than one gateway as sensible in many situations, at the cost of more complexity and network hops.',
      ],
      facts: ['f31', 'f35'],
      scene: scene(
        'Only the nurses’ gateway has a route to the medical records exchange interface. Admin and self-service gateways have none. Other routes are simplified.',
        [
          node('admin', 'client', 'Admin UI', 1, 1),
          node('self', 'client', 'Self-service UI', 1, 4),
          node('nurse', 'client', 'Nurse UI', 1, 7, { state: 'active' }),
          node('gwA', 'gateway', 'Admin gateway', 5, 1),
          node('gwS', 'gateway', 'Self-service gateway', 5, 4),
          node('gwN', 'gateway', 'Nurse gateway', 5, 7, { state: 'active' }),
          node('records', 'service', 'Medical records exchange', 10, 7, { state: 'active', sub: 'interface', tag: 'nurses only' }),
          node('diag', 'service', 'Diagnostics', 10, 2),
        ],
        [
          edge('a-gA', 'admin', 'gwA'),
          edge('s-gS', 'self', 'gwS'),
          edge('n-gN', 'nurse', 'gwN', { active: true }),
          edge('gA-d', 'gwA', 'diag'),
          edge('gS-d', 'gwS', 'diag'),
          edge('gN-r', 'gwN', 'records', { active: true }),
        ],
        [packet('n-gN'), packet('gN-r', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Edge, per-UI backend, mesh',
      body: [
        'Put an **API gateway** at the edge so clients see one stable public API, and keep it thin: routing, authentication, rate limits. Use a **BFF** when one user interface needs its own shaping of the data.',
        'Inside, a **service mesh** of sidecar proxies can handle mTLS, discovery and load balancing for east-west calls. Adopt it when you have enough services to pay for the extra complexity.',
      ],
      facts: ['f3', 'f4', 'f8', 'f9', 'f12', 'f13', 'f14', 'f19', 'f24', 'f28'],
      scene: scene(
        'Clients reach a thin gateway, per-UI backends shape the data, and sidecars carry service-to-service calls.',
        [
          mobile(),
          node('gw', 'gateway', 'Gateway', 4, 4, { state: 'active', sub: 'route · auth' }),
          node('mbff', 'server', 'Mobile BFF', 7, 2, { state: 'active' }),
          node('orders', 'service', 'Orders + sidecar', 11, 2, { state: 'active' }),
          node('payments', 'service', 'Payments + sidecar', 11, 6, { state: 'active' }),
        ],
        [
          edge('m-gw', 'mobile', 'gw', { active: true, label: 'north-south' }),
          edge('gw-mb', 'gw', 'mbff', { active: true }),
          edge('mb-o', 'mbff', 'orders', { active: true }),
          edge('o-p', 'orders', 'payments', { active: true, label: 'east-west (mesh)' }),
        ],
        [packet('m-gw'), packet('gw-mb', { delayMs: 900 }), packet('mb-o', { delayMs: 1800 }), packet('o-p', { delayMs: 2700 })],
        ['request'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Clients that call internal services directly need many requests and must know internal names, so the backend becomes hard to change.',
      'A gateway hides internal APIs behind one public API, and a routing map lets internal APIs change without breaking clients.',
      'Generic communication concerns such as mTLS, discovery and load balancing can be shared by a mesh instead of a library in each language.',
    ],
    when: [
      'An API gateway: when outside clients reach many services; UDS calls it generally worthwhile when there are many services and APIs.',
      'A BFF: when different user interfaces need different calls and data; each BFF is typically owned by its UI’s team.',
      'A service mesh: Newman suggests it is well worth a look with many microservices, especially ones in several languages.',
    ],
    whenNot: [
      'Don’t put call aggregation, protocol rewriting or business processes into a shared gateway product.',
      'Don’t route every internal call through the gateway; that adds at least one extra hop per call.',
      'With only about five microservices, Newman finds a service mesh hard to justify.',
    ],
    how: [
      'Gateway: a reverse proxy with a routing map; it can authenticate requests and pass a token, while services keep authorization.',
      'BFF: one backend per user experience, typically owned by the team that owns that UI.',
      'Mesh: a sidecar proxy beside each service instance, managed by a control plane that sets config and, when the mesh implements mTLS, distributes certificates.',
    ],
    tradeoffs: [
      'Gateway: one more service to run and scale, tightly coupled to internal APIs, and a possible development bottleneck.',
      'BFF: teams move independently, but aggregation and client code can end up duplicated across BFFs.',
      'Mesh: consistent behavior without redeploys, but a lot more operational complexity, and broker traffic typically bypasses it.',
    ],
    facts: ['f1', 'f2', 'f3', 'f4', 'f9', 'f10', 'f11', 'f12', 'f15', 'f16', 'f17', 'f18', 'f19', 'f23', 'f24', 'f25', 'f26', 'f27', 'f28', 'f29', 'f36'],
  },
  quiz: [
    {
      q: 'Where does UDS suggest each concern should usually live when an API gateway fronts your services?',
      options: [
        'The gateway both authenticates and authorizes every request',
        'The gateway authenticates; each service decides authorization',
        'Each service authenticates; the gateway authorizes',
        'Neither; clients must call an auth service first',
      ],
      answer: 1,
      explain: 'Authenticating at the entry point centralizes it. Authorization is best left to the services so the gateway does not get coupled to domain logic.',
      facts: ['f9'],
    },
    {
      q: 'The web and mobile teams both keep adding aggregation logic to one shared gateway. What does Newman suggest?',
      options: [
        'Buy a bigger gateway product',
        'Give each user interface its own backend for frontend',
        'Let the clients call the services directly again',
        'Move the logic into the service mesh',
      ],
      answer: 1,
      explain: 'A BFF is single purpose, built for one user interface and typically owned by its team, so it avoids the shared-gateway bottleneck.',
      facts: ['f18', 'f19'],
    },
    {
      q: 'Why do service meshes typically run proxy processes on the same machines as the service instances?',
      options: [
        'To store each service’s data locally',
        'To limit remote network calls, since the hop to a local proxy is much faster',
        'To replace the control plane',
        'Because brokers like Kafka require it',
      ],
      answer: 1,
      explain: 'Putting the proxy beside each instance keeps the extra hop local. A central proxy for every internal call would add at least one remote hop.',
      facts: ['f17', 'f25'],
    },
  ],
  sources: [
    { id: 'f1', claim: "After an application is split into services, a client may need several requests to different services to complete one operation, which can be expensive on mobile devices where every network request uses battery.", cite: "UDS p.220" },
    { id: 'f2', claim: "If clients call internal services directly, they must know implementation details such as the services' DNS names, so changing the architecture means changing the clients, which is hard when you don't control them.", cite: "UDS p.220" },
    { id: 'f3', claim: "The internal APIs can be hidden behind a public API that acts as a facade or proxy for them; the service exposing it is the API gateway, a reverse proxy.", cite: "UDS p.220" },
    { id: 'f4', claim: "Routing can use a routing map that defines how the public API maps to the internal APIs, which allows internal APIs to change without breaking external clients.", cite: "UDS p.220" },
    { id: 'f5', claim: "The gateway can offer a higher-level API that queries several services and composes their responses, so the client needs fewer requests and does not need to know which services to query.", cite: "UDS p.221" },
    { id: 'f6', claim: "A composed API's availability decreases as the number of internal calls grows, since each call has a non-zero chance of failing, and the data may be inconsistent if updates have not reached every service yet.", cite: "UDS p.221" },
    { id: 'f7', claim: "The gateway can translate from one IPC mechanism to another, for example a RESTful HTTP request into an internal gRPC call, and can expose different APIs to different clients, such as a desktop API that returns more data than a mobile one.", cite: "UDS p.222" },
    { id: 'f8', claim: "As a reverse proxy, the gateway can implement cross-cutting functionality that would otherwise be part of each service, for example caching frequently accessed resources or rate-limiting requests to protect internal services.", cite: "UDS p.222" },
    { id: 'f9', claim: "One approach is to have the API gateway authenticate external requests, centralizing authentication in one component, while authorizing requests is best left to individual services to avoid coupling the gateway with domain logic.", cite: "UDS p.223" },
    { id: 'f10', claim: "After authenticating a request, the gateway creates a security token that is passed with the request to internal services and on to their dependencies; in UDS's JWT example the payload is signed with a certificate trusted by the internal services, so they can validate it without an external call, though transparent tokens are harder to revoke.", cite: "UDS p.224" },
    { id: 'f11', claim: "Drawbacks of an API gateway: it is tightly coupled with the internal APIs, so it can become a development bottleneck; it is one more service to maintain; and it must scale to the request rate of all the services behind it.", cite: "UDS pp.224–225" },
    { id: 'f12', claim: "UDS says that if an application has many services and APIs, the pros of a gateway outweigh the cons and it is generally a worthwhile investment; you can build one from a reverse proxy such as NGINX or use a managed product.", cite: "UDS p.225" },
    { id: 'f13', claim: "Speaking generally, an API gateway sits on the perimeter and deals with north-south traffic from the outside world, while a service mesh deals narrowly with communication between microservices inside the perimeter, the east-west traffic.", cite: "BM p.208" },
    { id: 'f14', claim: "If an API gateway or service mesh implements shared behavior for microservices, Newman says it is essential that the behavior is totally generic and bears no relation to the specific behavior of any one microservice.", cite: "BM p.209" },
    { id: 'f15', claim: "Newman names call aggregation and protocol rewriting as two key misuses of API gateways; aggregation can start with combining a couple of calls and grow until core business processes are baked into a third-party tool.", cite: "BM p.211" },
    { id: 'f16', claim: "Pushing such logic into gateways violates \"keep the pipes dumb and the endpoints smart\"; because gateway changes are often tightly controlled, teams may have to ask a gateway team to make changes, adding handoffs and slowing delivery.", cite: "BM p.212" },
    { id: 'f17', claim: "Inserting an API gateway or network proxy between two microservices normally adds at least one network hop plus the proxy's overhead; Newman says service meshes are much better placed for inter-microservice calls.", cite: "BM p.212" },
    { id: 'f18', claim: "A central aggregating gateway shared by many user interfaces can become bloated and a bottleneck, because many teams' changes go into the same deployable unit and need coordination.", cite: "BM pp.587–588" },
    { id: 'f19', claim: "The main distinction of a backend for frontend (BFF) is that it is single purpose, developed for a specific user interface, and it is typically maintained by the same team as that user interface.", cite: "BM pp.590–591" },
    { id: 'f20', claim: "Newman prefers one BFF per type of client (REA had separate BFFs for iOS and Android); SoundCloud shared one BFF for its iOS and Android Listener apps; REA's guideline is \"one experience, one BFF\".", cite: "BM pp.592–593" },
    { id: 'f21', claim: "Mobile devices have less screen space, and opening many connections can drain battery life and limited data plans, so mobile clients will typically want different and fewer calls than desktop clients.", cite: "BM p.587" },
    { id: 'f22', claim: "With the sidecar pattern, a client's network traffic is proxied through a process on the same machine; the sidecar acts as an L7 load balancer and, as a reverse proxy, can also do rate-limiting, authentication and monitoring.", cite: "UDS p.197" },
    { id: 'f23', claim: "The sidecar approach, also called a service mesh, removes the need for a dedicated load balancer, but it makes the system a lot more complex because a control plane is needed to manage all the sidecars.", cite: "UDS p.197" },
    { id: 'f24', claim: "Common service-mesh features include mutual TLS, correlation IDs, service discovery and load balancing; doing the same with shared libraries raises problems when services run different library versions or different runtimes.", cite: "BM p.212" },
    { id: 'f25', claim: "Service meshes limit the impact of calls to and from the proxy primarily by running proxy processes on the same physical machines as the microservice instances; when deploying a mesh on Kubernetes, each microservice instance would be deployed in a pod with its own local proxy; a control plane changes the proxies' behavior and collects information from them.", cite: "BM pp.213–214" },
    { id: 'f26', claim: "With shared libraries, changing common behavior requires every microservice to take a new library version and redeploy; a service mesh gives more flexibility to roll out changes to inter-microservice communication without a rebuild and redeploy.", cite: "BM p.213" },
    { id: 'f27', claim: "Many service mesh implementations use the Envoy proxy for their local processes; when a mesh implements mutual TLS, the control plane would distribute the client and server certificates.", cite: "BM p.215" },
    { id: 'f28', claim: "Newman says service meshes add complexity and are hard to justify for five microservices, options are limited off Kubernetes, they are well worth a look for organizations with more microservices (especially in several languages), and switching meshes is painful.", cite: "BM p.216" },
    { id: 'f29', claim: "API gateways and service meshes are primarily used for HTTP-related calls; communication through a broker such as Kafka typically bypasses the service mesh.", cite: "BM p.216" },
    { id: 'f30', claim: "In FoSA, a sidecar holds common operational concerns such as monitoring, so a shared infrastructure team can upgrade it once for every service, and connecting the sidecars forms a service mesh with unified control over concerns like logging and monitoring.", cite: "FoSA pp.212–214" },
    { id: 'f31', claim: "In a FoSA risk-storming case study, participants rated the Diagnostics System API gateway a high security risk because admin, self-service and nurse calls all went through the same gateway; they agreed that separate API gateways for each type of user would prevent calls from the admin or self-service web user interfaces from ever reaching the medical records exchange interface.", cite: "FoSA p.250" },
    { id: 'f32', claim: "Newman expects less north-south than east-west traffic in a microservice architecture, since a single north-south call such as placing an order could result in multiple east-west calls.", cite: "BM p.213" },
    { id: 'f33', claim: "SDI1 says rate limiting is usually implemented in an API gateway, a managed service that supports rate limiting, SSL termination, authentication, IP whitelisting and serving static content.", cite: "SDI1 p.54" },
    { id: 'f34', claim: "Generic concerns such as API key management, user authentication or call routing can often be handled by API gateway products; Newman says to go ahead and use them, but strongly consider keeping filtering and aggregation logic elsewhere.", cite: "BM pp.588–589" },
    { id: 'f35', claim: "Newman says you may end up with more than one gateway to better handle separation of concerns, which he can see being sensible in many situations, though it adds system complexity and network hops.", cite: "BM p.210" },
    { id: 'f36', claim: "A concern with one BFF per user interface is duplication among the BFFs, for example the same aggregation or similar code for calling downstream services.", cite: "BM p.594" },
    { id: 'f37', claim: "Newman says the common behavior put into a service mesh is not specific to any one microservice, so no business functionality leaks out; it configures generic things such as how request time-outs are handled.", cite: "BM p.215" },
  ],
}

export default lesson
