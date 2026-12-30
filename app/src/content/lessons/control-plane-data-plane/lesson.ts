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

// The gateway and its API-key management endpoint come from UDS ch22 (f1–f4).
// Instance counts and the "rate-limit config" wording in the diagrams are illustrative.
const clients = (extra: Partial<DNode> = {}) => node('clients', 'client', 'Clients', 1, 4, { state: 'active', ...extra })
const services = (extra: Partial<DNode> = {}) => node('svc', 'service', 'Internal services', 10, 5, extra)
const dpA = (extra: Partial<DNode> = {}) => node('dpa', 'gateway', 'Gateway A', 5, 3, { sub: 'data plane', ...extra })
const dpB = (extra: Partial<DNode> = {}) => node('dpb', 'gateway', 'Gateway B', 5, 6, { sub: 'data plane', ...extra })
const cp = (extra: Partial<DNode> = {}) => node('cp', 'service', 'Control plane', 9, 1, { sub: 'API keys, config', ...extra })
const operator = (extra: Partial<DNode> = {}) => node('ops', 'user', 'Operator', 12, 1, extra)
const store = (extra: Partial<DNode> = {}) => node('store', 'storage', 'Config store', 5, 0, { sub: 'e.g. S3', ...extra })

const traffic = (extra: Partial<DEdge> = {}) => [
  edge('c-a', 'clients', 'dpa', { active: true, ...extra }),
  edge('c-b', 'clients', 'dpb', { active: true, ...extra }),
  edge('a-s', 'dpa', 'svc', { active: true, ...extra }),
  edge('b-s', 'dpb', 'svc', { active: true, ...extra }),
]
const trafficPackets = (delay = 0) => [
  packet('c-a', { delayMs: delay }),
  packet('c-b', { delayMs: delay + 300 }),
  packet('a-s', { delayMs: delay + 900 }),
  packet('b-s', { delayMs: delay + 1200 }),
]
const opsEdge = (extra: Partial<DEdge> = {}) => edge('o-cp', 'ops', 'cp', { label: 'add API key', active: true, ...extra })

const lesson: Lesson = {
  num: 86,
  slug: 'control-plane-data-plane',
  title: 'Control plane vs data plane & static stability',
  summary: 'Split a gateway into a fast data plane and a consistent control plane, keep serving when the control plane is down, and stop the data plane from overloading it.',
  level: 'Advanced',
  minutes: 12,
  prereqs: ['api-gateway-service-mesh', 'redundancy-failover', 'load-shedding'],
  learn: [
    'Tell the data plane from the control plane',
    'Why a hard dependency caps availability',
    'Static stability: keep serving with stale config',
    'Stop restarts from stampeding the control plane',
    'Close the loop: monitor, compare, act',
  ],
  steps: [
    step({
      id: 'two-jobs',
      short: 'One gateway, two jobs',
      kind: 'problem',
      title: 'One gateway is doing two very different jobs',
      body: [
        'Every external request goes through an API gateway. If the gateway goes down, the whole product goes down with it, so it has to be highly available and it has to scale.',
        'The same gateway also has a management endpoint where operators add, remove and configure the API keys used for rate limiting. That endpoint gets far less traffic. It also wants something different: routing user requests should favour availability and speed, while changing API keys should favour consistency.',
      ],
      callouts: [
        callout('key-idea', 'Different needs, one box', 'High-volume routing wants availability and performance. Low-volume configuration wants consistency. The two paths have different requirements, which is why UDS proposes splitting them.', ['f2', 'f3', 'f4']),
      ],
      facts: ['f1', 'f2', 'f3'],
      scene: scene(
        'Clients and an operator both talk to one gateway, which routes user traffic to internal services and also stores API keys.',
        [
          clients(),
          node('gw', 'gateway', 'API gateway', 5, 4, { state: 'active', sub: 'routing + key admin' }),
          services(),
          operator({ x: 9, y: 1 }),
        ],
        [
          edge('c-gw', 'clients', 'gw', { label: 'every request', active: true }),
          edge('gw-s', 'gw', 'svc', { active: true }),
          edge('o-gw', 'ops', 'gw', { label: 'add API key', active: true }),
        ],
        [packet('c-gw', { count: 3 }), packet('gw-s', { delayMs: 900, count: 2 }), packet('o-gw', { delayMs: 1500 })],
        ['request'],
      ),
    }),
    step({
      id: 'split-ask-every-time',
      short: 'Split, but lean on it',
      kind: 'naive',
      title: 'First try: split it, and ask the control plane whenever config is needed',
      body: [
        'Split the gateway in two. The **data plane** is everything on the critical path of a client request: here, the gateway instances that route traffic. The **control plane** manages their metadata and configuration, such as API keys.',
        'A natural first design: whenever a gateway instance needs its configuration, it asks the control plane, and it will not serve traffic without an answer. The two planes are now separate services, but the data plane cannot work alone.',
      ],
      callouts: [
        callout('good-to-know', 'A common pattern', 'Chain replication keeps its chain configuration in a control plane, and Azure Storage uses stream and partition managers as control planes.', ['f5']),
      ],
      whatChanged: ['+ Data plane (gateways)', '+ Control plane (config)'],
      facts: ['f4', 'f6', 'f7', 'f8'],
      scene: scene(
        'Two data plane gateways route client traffic and each one asks the control plane for its configuration before serving.',
        [clients(), dpA({ state: 'active' }), dpB({ state: 'active' }), services(), cp({ state: 'active' }), operator()],
        [
          ...traffic(),
          edge('a-cp', 'dpa', 'cp', { label: 'config?', active: true, bidirectional: true }),
          edge('b-cp', 'dpb', 'cp', { active: true, bidirectional: true }),
          opsEdge(),
        ],
        [
          packet('a-cp'),
          packet('b-cp', { delayMs: 300 }),
          packet('a-cp', { style: 'response', reverse: true, delayMs: 900 }),
          packet('b-cp', { style: 'response', reverse: true, delayMs: 1200 }),
          ...trafficPackets(1800),
        ],
      ),
    }),
    step({
      id: 'hard-dependency',
      short: 'Hard dependency',
      kind: 'break',
      title: 'The control plane fails, and takes the data plane with it',
      body: [
        'The control plane goes down. The gateways cannot get their configuration, so they stop serving. Clients see an outage even though every gateway is healthy.',
        'When the data plane stops whenever the control plane is unavailable, it has a **hard dependency** on it. For a chain of components that depend on each other, UDS models the theoretical availability as the product of their availabilities, which assumes they fail independently. Under that model, a data plane at 99.99% that depends on a control plane at 99% comes to about 98.99%. If their outages overlapped, the result could be a little higher, but never above the weaker 99%.',
      ],
      callouts: [
        callout('warning', 'The weakest link sets the ceiling', 'A system can at best be only as available as its least available hard dependency.', ['f13']),
      ],
      metrics: [
        metric('dp', 'Data plane', '99.99%', ['f12']),
        metric('cp', 'Control plane', '99%', ['f12']),
        metric('total', 'Estimated combined availability', '≈98.99%', ['f12'], true),
      ],
      facts: ['f10', 'f11', 'f12', 'f13'],
      scene: scene(
        'The control plane is down, the links to it are broken, and both gateways stop serving client requests.',
        [clients(), dpA({ state: 'failed', badge: 'no config, not serving' }), dpB({ state: 'failed' }), services({ state: 'dimmed' }), cp({ state: 'failed' }), operator()],
        [
          edge('c-a', 'clients', 'dpa', { style: 'error', broken: true }),
          edge('c-b', 'clients', 'dpb', { style: 'error', broken: true }),
          edge('a-s', 'dpa', 'svc'),
          edge('b-s', 'dpb', 'svc'),
          edge('a-cp', 'dpa', 'cp', { style: 'error', label: 'config?', broken: true }),
          edge('b-cp', 'dpb', 'cp', { style: 'error', broken: true }),
          opsEdge({ broken: true, style: 'error' }),
        ],
        [packet('a-cp', { dropAt: 0.6 }), packet('b-cp', { delayMs: 300, dropAt: 0.6 }), packet('c-a', { delayMs: 900, dropAt: 0.7 }), packet('c-b', { delayMs: 1200, dropAt: 0.7 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'static-stability',
      short: 'Static stability',
      kind: 'technique',
      title: 'Keep serving with the last configuration you had',
      body: [
        'The bigger win is not a more reliable control plane. It is a data plane that survives control plane failures. Each gateway keeps the last configuration it received. If the control plane is temporarily unavailable, the gateway keeps running with that **stale** configuration instead of stopping.',
        'This is called **static stability**. While the control plane is down, nothing new can be configured, but client traffic keeps flowing. The price is a stale key policy: a key an operator adds is not accepted yet, and a key an operator removes can keep working at the gateways until they receive the new configuration.',
      ],
      callouts: [
        callout('good-to-know', 'Fail static', 'Google’s DoS mitigation system does the same: if its central controller fails, the current policy simply stays in place. Because of that, the controller does not need to be as highly available as the frontends.', ['f29']),
      ],
      whatChanged: ['+ Each gateway keeps its last known config'],
      facts: ['f2', 'f13', 'f14', 'f29', 'f30'],
      scene: scene(
        'The control plane is still down, but both gateways keep routing client traffic using their last known configuration.',
        [clients(), dpA({ state: 'active', badge: 'last known config' }), dpB({ state: 'active', badge: 'last known config' }), services(), cp({ state: 'failed' }), operator()],
        [
          ...traffic(),
          edge('a-cp', 'dpa', 'cp', { style: 'error', broken: true }),
          edge('b-cp', 'dpb', 'cp', { style: 'error', broken: true }),
          opsEdge({ broken: true, style: 'error', label: 'changes must wait' }),
        ],
        trafficPackets(),
        ['request', 'error'],
      ),
    }),
    step({
      id: 'restart-stampede',
      short: 'Restart stampede',
      kind: 'break',
      title: 'All gateways restart at once and flood the control plane',
      body: [
        'The two planes usually run at very different scales, so the data plane can overload the control plane. Normally its config requests are spread out over time. But if every gateway instance restarts at the same moment, their requests cluster within a short interval.',
        'The control plane slows down and then becomes unavailable. A gateway that is starting up and cannot reach it has no configuration at all, so it cannot come online. Static stability does not help an instance that has no usable copy of its configuration to fall back on.',
      ],
      facts: ['f15', 'f16', 'f17'],
      scene: scene(
        'Many restarting gateways send configuration requests to the control plane at the same moment and it is overloaded. The two gateways shown stand for the whole fleet.',
        [
          clients({ state: 'idle' }),
          dpA({ state: 'slow', badge: 'starting…', sub: 'one of many' }),
          dpB({ state: 'failed', badge: 'cannot come online' }),
          services({ state: 'dimmed' }),
          cp({ state: 'slow', badge: 'overloaded' }),
          operator(),
        ],
        [
          edge('c-a', 'clients', 'dpa'),
          edge('c-b', 'clients', 'dpb', { style: 'error', broken: true }),
          edge('a-s', 'dpa', 'svc'),
          edge('b-s', 'dpb', 'svc'),
          edge('a-cp', 'dpa', 'cp', { label: 'full config, now!', active: true }),
          edge('b-cp', 'dpb', 'cp', { style: 'error', active: true }),
        ],
        [packet('a-cp', { count: 4, durationMs: 700 }), packet('b-cp', { count: 4, durationMs: 700, delayMs: 200, dropAt: 0.8 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'file-store',
      short: 'A store in between',
      kind: 'technique',
      title: 'Put a scalable file store between the planes',
      body: [
        'Let the control plane periodically dump its whole state to a scalable file store such as S3 or Azure Storage, whether or not anything changed. Each gateway periodically reads the state from that store and never calls the control plane directly.',
        'The store absorbs the read load, so a restart storm hits S3 instead of the control plane. Gateways can also start, and keep running, while the control plane is down. It sounds naive and expensive, but UDS notes that it tends to be reliable and robust in practice, and depending on the size of the state it can be cheap too.',
      ],
      callouts: [
        callout('warning', 'The price: slower, staler changes', 'A new API key now waits for the next dump and the next read, so changes take longer to arrive and the data plane sees a weaker, less up-to-date view.', ['f20']),
      ],
      whatChanged: ['+ Config store between the planes', '− Gateways no longer call the control plane'],
      facts: ['f18', 'f19', 'f20'],
      scene: scene(
        'The control plane writes its full state to a config store, and both gateways read their configuration from that store.',
        [clients(), dpA({ state: 'active' }), dpB({ state: 'active' }), services(), cp({ state: 'active' }), operator(), store({ state: 'new' })],
        [
          ...traffic(),
          edge('cp-st', 'cp', 'store', { style: 'async', label: 'dump full state', active: true }),
          edge('st-a', 'store', 'dpa', { style: 'async', label: 'periodic read', active: true }),
          edge('st-b', 'store', 'dpb', { style: 'async', active: true }),
          opsEdge(),
        ],
        [packet('cp-st', { style: 'async' }), packet('st-a', { style: 'async', delayMs: 900 }), packet('st-b', { style: 'async', delayMs: 1200 }), ...trafficPackets(1800)],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'push-deltas',
      short: 'Push the changes',
      kind: 'technique',
      title: 'For faster changes, let the control plane push them',
      body: [
        'To make changes arrive faster, remove the middleman. Gateways connect to the control plane, but instead of polling it, the control plane **pushes** the configuration whenever it changes. Because the control plane sets the pace, it slows down when it cannot keep up instead of falling over.',
        'It can go further: version each change and push only the **delta**. This is more complex to build, but it cuts propagation time significantly when the state is very large.',
      ],
      callouts: [
        callout('warning', 'Connections still cost', 'A push-based control plane can still be overloaded if it has to juggle too many connections.', ['f22']),
      ],
      whatChanged: ['+ Control plane pushes versioned deltas', '− Store removed for now'],
      facts: ['f21', 'f22', 'f23'],
      scene: scene(
        'When an operator adds an API key, the control plane pushes a small versioned change to each connected gateway, at a pace the control plane sets.',
        [clients(), dpA({ state: 'active', badge: 'v42' }), dpB({ state: 'active', badge: 'v42' }), services(), cp({ state: 'active', badge: 'push v41 → v42' }), operator()],
        [
          ...traffic(),
          edge('cp-a', 'cp', 'dpa', { style: 'async', label: 'delta v42', active: true }),
          edge('cp-b', 'cp', 'dpb', { style: 'async', active: true }),
          opsEdge(),
        ],
        [packet('o-cp'), packet('cp-a', { style: 'async', delayMs: 900 }), packet('cp-b', { style: 'async', delayMs: 1100 }), ...trafficPackets(1800)],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'snapshot-plus-delta',
      short: 'Snapshot + delta',
      kind: 'technique',
      title: 'Read a snapshot at startup, then ask only for what changed',
      body: [
        'Pushing deltas still leaves one gap. When many gateways start around the same time, during a big scale-out or a restart, each one needs the full configuration for the first time, and they can hammer the control plane again.',
        'So bring the store back for bulk reads. It holds a recent snapshot of the control plane’s state. A starting gateway reads the snapshot from the store, then asks the control plane only for the small delta since that snapshot. After that, it receives pushed changes.',
        'UDS does not say what a starting gateway should do if the control plane is unreachable after the snapshot read. A statically stable choice is to let it serve from a usable snapshot alone and accept that the configuration is a little stale. Here, the starting gateway takes traffic only once it has loaded the snapshot.',
      ],
      callouts: [
        callout('key-idea', 'Each path does what it is good at', 'The store absorbs the heavy, bursty bulk reads. The control plane sends only small, frequent deltas.', ['f24']),
      ],
      whatChanged: ['+ Snapshot in the store for startup', 'Control plane sends only deltas'],
      facts: ['f24'],
      scene: scene(
        'A starting gateway loads a snapshot from the config store and then gets a small delta from the control plane before it takes traffic, while a running gateway serves clients and receives pushed changes.',
        [
          clients(),
          dpA({ state: 'new', badge: 'starting' }),
          dpB({ state: 'active' }),
          services(),
          cp({ state: 'active' }),
          operator(),
          store({ state: 'active', sub: 'recent snapshot' }),
        ],
        [
          edge('c-a', 'clients', 'dpa', { label: 'after snapshot loads' }),
          edge('c-b', 'clients', 'dpb', { active: true }),
          edge('a-s', 'dpa', 'svc'),
          edge('b-s', 'dpb', 'svc', { active: true }),
          edge('cp-st', 'cp', 'store', { style: 'async', label: 'snapshot', active: true }),
          edge('st-a', 'store', 'dpa', { style: 'async', label: '1. bulk read', active: true }),
          edge('cp-a', 'cp', 'dpa', { style: 'async', label: '2. small delta', active: true }),
          edge('cp-b', 'cp', 'dpb', { style: 'async', active: true }),
        ],
        [packet('st-a', { style: 'async' }), packet('cp-a', { style: 'async', delayMs: 1000 }), packet('cp-b', { style: 'async', delayMs: 1300 }), packet('c-b', { delayMs: 2000 }), packet('b-s', { delayMs: 2900 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'close-the-loop',
      short: 'Close the loop',
      kind: 'case',
      title: 'A control plane should check that its changes landed',
      body: [
        'Control theory gives another view. A controller **monitors** a system, **compares** its state to the desired state, and **acts** to correct it. The control plane is the controller and the data plane is the system. Without all three steps, the loop is not closed. Monitoring is the step most often missing.',
        'So the control plane should not just push configuration. It should check that each gateway actually applied it within a reasonable time, and if one did not, act: in UDS’s chain-replication example, by rebooting a node with stale configuration or excluding it from any chain.',
      ],
      callouts: [
        callout('good-to-know', 'Your CI/CD pipeline is a control plane', 'Instead of releasing a build blindly, a pipeline should release it step by step while monitoring the service, stop when something is clearly wrong, and possibly roll back automatically.', ['f28']),
      ],
      whatChanged: ['+ Control plane watches applied versions'],
      facts: ['f25', 'f26', 'f27', 'f28'],
      scene: scene(
        'The control plane sees that Gateway B still runs an old configuration version and takes it out of rotation, while Gateway A reports the current version.',
        [
          clients(),
          dpA({ state: 'active', badge: 'applied v42' }),
          dpB({ state: 'failed', badge: 'stuck on v40' }),
          services(),
          cp({ state: 'active', badge: 'want v42' }),
          operator(),
        ],
        [
          edge('c-a', 'clients', 'dpa', { active: true }),
          edge('c-b', 'clients', 'dpb', { style: 'error', broken: true }),
          edge('a-s', 'dpa', 'svc', { active: true }),
          edge('b-s', 'dpb', 'svc'),
          edge('a-cp', 'dpa', 'cp', { style: 'response', label: 'monitor', active: true }),
          edge('cp-b', 'cp', 'dpb', { style: 'error', label: 'act: restart', active: true }),
        ],
        [packet('a-cp', { style: 'response' }), packet('cp-b', { style: 'error', delayMs: 900 }), packet('c-a', { delayMs: 300 }), packet('a-s', { delayMs: 1200 })],
        ['request', 'response', 'error'],
      ),
    }),
    step({
      id: 'costs',
      short: 'What the split costs',
      kind: 'tradeoff',
      title: 'What you pay for two planes',
      body: [
        'Splitting the planes adds complexity, and it only makes things more robust if the data plane is built to survive control plane failures. Otherwise you have just added a second thing that can take you down.',
        'Each way of moving configuration trades something. A store in between is robust, but changes are slower and staler. Pushing is faster, but the control plane must hold many connections. Deltas cut propagation time significantly when the state is very large, but are more complex to build.',
      ],
      callouts: [
        callout('good-to-know', 'Service meshes', 'In a service mesh, a sidecar proxy next to each client does its load balancing. That removes the dedicated load balancer but makes the system a lot more complex, because a control plane must manage all the sidecars.', ['f31']),
      ],
      facts: ['f20', 'f21', 'f22', 'f23', 'f30', 'f31'],
      scene: scene(
        'The final design: gateways serve traffic, a config store holds a snapshot, and the control plane pushes deltas and monitors what was applied.',
        [clients(), dpA({ state: 'active' }), dpB({ state: 'active' }), services(), cp({ state: 'active' }), operator(), store({ sub: 'recent snapshot' })],
        [
          ...traffic(),
          edge('cp-st', 'cp', 'store', { style: 'async' }),
          edge('st-a', 'store', 'dpa', { style: 'async' }),
          edge('cp-a', 'cp', 'dpa', { style: 'async', active: true }),
          edge('cp-b', 'cp', 'dpb', { style: 'async', active: true }),
          opsEdge(),
        ],
        [packet('o-cp'), packet('cp-a', { style: 'async', delayMs: 900 }), packet('cp-b', { style: 'async', delayMs: 1100 }), ...trafficPackets(1800)],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Keep the critical path independent',
      body: [
        'The data plane runs for every request, so it must be fast, highly available and scalable. The control plane manages configuration, coordinates infrequent operations, and generally favours consistency because it needs to give the data plane a consistent view of its state.',
        'Design the data plane to keep working on stale configuration when the control plane is down, accepting that key changes, including removals, wait until it is back. Protect the control plane from the data plane’s scale with a store for bulk reads and pushed deltas for changes. Then close the loop: check that changes were actually applied.',
      ],
      facts: ['f6', 'f7', 'f8', 'f14', 'f24', 'f25'],
      scene: scene(
        'Recap: the data plane serves every request; the control plane configures it through a snapshot store and pushed deltas.',
        [clients(), dpA({ state: 'active' }), dpB({ state: 'active' }), services(), cp(), operator(), store({ sub: 'recent snapshot' })],
        [
          ...traffic(),
          edge('cp-st', 'cp', 'store', { style: 'async' }),
          edge('st-a', 'store', 'dpa', { style: 'async' }),
          edge('cp-a', 'cp', 'dpa', { style: 'async' }),
          edge('cp-b', 'cp', 'dpb', { style: 'async' }),
        ],
        trafficPackets(),
        ['request', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Request routing and configuration management have competing needs: one wants availability and speed at high volume, the other wants consistency at low volume.',
      'A data plane with a hard dependency on its control plane can be at most as available as that control plane.',
    ],
    when: [
      'When a component on every request’s critical path also needs metadata or configuration managed somewhere, such as an API gateway, a replication chain or a sidecar mesh.',
      'When you can accept configuration changes arriving a little later in exchange for a data plane that keeps serving.',
    ],
    whenNot: [
      'When the data plane cannot be made to tolerate control plane failures; then the split adds complexity without making the system more robust.',
    ],
    how: [
      'Put everything that runs per request in the data plane, and everything that manages metadata or coordinates rare operations in the control plane.',
      'Make the data plane statically stable: keep running with the last known configuration.',
      'Use a scalable store for bulk snapshot reads and let the control plane push versioned deltas.',
      'Close the loop: monitor what the data plane actually applied, compare it with the desired state, and correct it.',
    ],
    tradeoffs: [
      'A store between the planes is robust and protects the control plane, but changes propagate more slowly and consistency is weaker.',
      'Pushing changes cuts latency, but the control plane can be overloaded by too many connections.',
      'Delta updates are faster for large state but more complex to implement.',
    ],
    facts: ['f2', 'f3', 'f5', 'f6', 'f7', 'f13', 'f14', 'f20', 'f21', 'f22', 'f23', 'f24', 'f25', 'f30', 'f31'],
  },
  quiz: [
    {
      q: 'A data plane has 99.99% availability and a hard dependency on a control plane with 99%. Assuming they fail independently, what is the combined availability under the product model?',
      options: ['99.99%', '99.5%', 'About 98.99%', '100%, because there are two planes'],
      answer: 2,
      explain: 'For components that depend on each other, availabilities multiply: 0.9999 × 0.99 ≈ 0.9899, so the system ends up below its weakest hard dependency.',
      facts: ['f11', 'f12'],
    },
    {
      q: 'The control plane is temporarily down. What should a statically stable gateway do?',
      options: [
        'Stop serving until it can fetch a fresh configuration',
        'Keep serving requests with the last configuration it received',
        'Reject every request that needs an API key check',
        'Become a control plane itself',
      ],
      answer: 1,
      explain: 'Static stability means the data plane keeps running with a stale configuration rather than stopping when the control plane is temporarily unavailable.',
      facts: ['f14'],
    },
    {
      q: 'Many gateway instances restart at once and each needs the full configuration. Which design best protects the control plane?',
      options: [
        'Each instance retries the control plane until it answers',
        'Instances read a recent snapshot from a scalable store, then ask the control plane only for a small delta',
        'Make the control plane favour availability over consistency',
        'Merge the control plane back into every gateway',
      ],
      answer: 1,
      explain: 'The intermediate store absorbs the bulk startup reads, so the control plane only has to serve small deltas.',
      facts: ['f24'],
    },
  ],
  sources: [
    // SOURCES-START
    { id: 'f1', claim: "An API gateway that every external request passes through is a single point of failure, so it needs to be highly available and scalable.", cite: "UDS p.227" },
    { id: 'f2', claim: "In UDS's example, a gateway management endpoint for adding, removing and configuring API keys gets far less traffic than the main endpoints, and a lower scale would be enough for it.", cite: "UDS p.227" },
    { id: 'f3', claim: "For routing external requests the gateway should prefer availability and performance over consistency, while for management requests it should prefer consistency over availability.", cite: "UDS p.227" },
    { id: 'f4', claim: "Because of these competing requirements, the gateway can be split into a data plane service that serves external requests and a control plane service that manages the gateway's metadata and configuration.", cite: "UDS p.227" },
    { id: 'f5', claim: "The control/data plane split is a common pattern; for example, the control plane holds the chain configuration in chain replication, and Azure Storage's stream and partition managers are control planes.", cite: "UDS p.228" },
    { id: 'f6', claim: "A data plane includes any functionality on the critical path that runs for each client request, so it must be highly available, fast, and scale with the number of requests.", cite: "UDS p.228" },
    { id: 'f7', claim: "A control plane is not on the critical path and has less strict scaling requirements; its main job is to help the data plane by managing metadata or configuration and coordinating complex, infrequent operations.", cite: "UDS p.228" },
    { id: 'f8', claim: "Because a control plane generally needs to offer the data plane a consistent view of its state, it favors consistency over availability.", cite: "UDS p.228" },
    { id: 'f9', claim: "An application can have multiple independent control and data planes, for example one control plane that scales a service with load and another that manages its configuration.", cite: "UDS p.228" },
    { id: 'f10', claim: "If the data plane stops serving requests when the control plane is unavailable, it has a hard dependency on the control plane, and the whole system becomes unavailable if either one fails.", cite: "UDS p.228" },
    { id: 'f11', claim: "For a chain of components that depend on each other, UDS models the system's theoretical availability as the product of the components' availabilities, which treats their failures as independent.", cite: "UDS p.228" },
    { id: 'f12', claim: "In UDS's example, a data plane at 99.99% with a control plane at 99% gives a theoretical combined availability of about 98.99% under this product model (0.9999 × 0.99 ≈ 0.9899).", cite: "UDS pp.228–229" },
    { id: 'f13', claim: "A system can at best be only as available as its least available hard dependency, so more important than making the control plane more reliable is making sure the data plane can withstand control plane failures.", cite: "UDS p.229" },
    { id: 'f14', claim: "If the control plane is temporarily unavailable, the data plane should keep running with a stale configuration rather than stop; this is called static stability.", cite: "UDS p.229" },
    { id: 'f15', claim: "Data planes and control planes tend to have very different scale requirements, which creates a risk that the data plane overloads the control plane.", cite: "UDS p.229" },
    { id: 'f16', claim: "If data plane processes all restart at the same time and must fetch their configuration from the control plane, the requests can cluster in a short interval and overload it.", cite: "UDS p.229" },
    { id: 'f17', claim: "An overloaded or partitioned control plane can take the data plane down with it; a data plane instance that is starting and cannot reach the control plane will not be able to come online.", cite: "UDS p.229" },
    { id: 'f18', claim: "One fix is a scalable file store (such as Azure Storage or S3) between the planes: the control plane periodically dumps its entire state to it whether or not it changed, and the data plane periodically reads the state from it.", cite: "UDS p.230" },
    { id: 'f19', claim: "UDS notes that the file-store approach sounds naive and expensive but tends to be reliable and robust in practice, and depending on the size of the state it might be cheap too.", cite: "UDS p.230" },
    { id: 'f20', claim: "The intermediate store decouples the planes, protects the control plane from overload and lets the data plane keep operating or start while the control plane is unavailable, at the cost of higher propagation latency and weaker consistency.", cite: "UDS p.230" },
    { id: 'f21', claim: "To cut propagation latency, the control plane can push the configuration to connected data plane instances whenever it changes; because it controls the pace, it slows down rather than falls over when it cannot keep up.", cite: "UDS pp.230–231" },
    { id: 'f22', claim: "The control plane can still be overloaded if it has to juggle too many connections.", cite: "UDS p.231" },
    { id: 'f23', claim: "The control plane can version changes and push only deltas; this is more complex but significantly reduces propagation time when the state is very large.", cite: "UDS p.231" },
    { id: 'f24', claim: "Many data plane instances starting at once (a massive scale-out or restart) can still hammer the control plane, so an intermediate store with a recent snapshot can be reintroduced: the data plane reads the snapshot at startup and then asks the control plane only for a small delta.", cite: "UDS p.231" },
    { id: 'f25', claim: "In control theory terms, the control plane is a controller that monitors the data plane, compares its state to the desired one and applies corrective action; without all three (monitor, compare, act) the loop is not closed.", cite: "UDS p.232" },
    { id: 'f26', claim: "Monitoring is the most commonly missing ingredient in closing the loop, and a closed loop is a prerequisite for reaching the desired state but does not guarantee it.", cite: "UDS p.232" },
    { id: 'f27', claim: "In chain replication the control plane should also check whether the data plane applied the configuration in reasonable time, and if not, take corrective action such as rebooting nodes with stale configuration or excluding them from chains.", cite: "UDS p.232" },
    { id: 'f28', claim: "A CI/CD pipeline is a mundane control plane: rather than releasing a build blindly, it should release incrementally while monitoring the service, stop the rollout when something is clearly off, and potentially roll back automatically.", cite: "UDS pp.232–233" },
    { id: 'f29', claim: "Google's DoS mitigation system fails static when its central controller fails: the policy stays unchanged rather than blocking all traffic or letting the attack through, so the DoS engine does not need to be as highly available as the frontend.", cite: "BSRS ch10 § A DoS Mitigation System" },
    { id: 'f30', claim: "Separating the control plane from the data plane introduces complexity, and the split is only robust if the data plane is designed to withstand control plane failures.", cite: "UDS p.228" },
    { id: 'f31', claim: "In a service mesh, a sidecar proxy next to each client acts as its load balancer, which removes the dedicated load balancer but makes the system a lot more complex because a control plane is needed to manage all the sidecars.", cite: "UDS p.197" },
    // SOURCES-END
  ],
}

export default lesson
