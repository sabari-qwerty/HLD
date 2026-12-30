import type { Callout, Lesson, Step } from '@/content/schema/lesson'
import type { DEdge, DNode, Packet } from '@/content/schema/diagram'

const node = (id: string, kind: DNode['kind'], label: string, x: number, y: number, extra: Partial<DNode> = {}): DNode =>
  ({ id, kind, label, x, y, state: 'idle', ...extra })
const edge = (id: string, from: string, to: string, extra: Partial<DEdge> = {}): DEdge =>
  ({ id, from, to, style: 'request', bidirectional: false, active: false, broken: false, ...extra })
const packet = (id: string, extra: Partial<Packet> = {}): Packet =>
  ({ edge: id, style: 'request', reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...extra })
const callout = (kind: Callout['kind'], body: string, facts: string[], title?: string): Callout =>
  ({ kind, title, body, facts })
const step = (s: Omit<Step, 'callouts' | 'whatChanged' | 'metrics'> & Partial<Step>): Step =>
  ({ callouts: [], whatChanged: [], metrics: [], ...s })

const web = (extra: Partial<DNode> = {}) => node('web', 'client', 'Web app', 1, 2, extra)
const phone = (extra: Partial<DNode> = {}) => node('phone', 'mobile', 'Mobile app', 1, 6, extra)
const api = (extra: Partial<DNode> = {}) => node('api', 'server', 'Catalog server', 9, 4, extra)

const lesson: Lesson = {
  num: 9,
  slug: 'api-styles',
  title: 'API styles: REST vs RPC/gRPC vs GraphQL',
  summary: 'Three ways for programs to ask each other for things, and how to choose between them.',
  level: 'Intermediate',
  minutes: 14,
  learn: [
    'What an API and request-response are',
    'Why a network call is not a function call',
    'REST: resources and HTTP methods',
    'Where gRPC and GraphQL fit',
    'How to change an API without breaking clients',
  ],
  steps: [
    step({
      id: 'problem',
      short: 'Apps need data',
      kind: 'problem',
      title: 'Your apps need the product catalog',
      body: [
        'You run an online shop. A web app and a mobile app both need products from your server.',
        'The server exposes an **API**: a doorway that turns messages from the network into calls to your business code. The client sends a **request**, the server sends back a **response**.',
        'What should those messages look like?',
      ],
      scene: {
        nodes: [web(), phone(), api({ badge: 'API' })],
        edges: [
          edge('w-a', 'web', 'api', { label: 'products?', active: true }),
          edge('p-a', 'phone', 'api', { label: 'products?', active: true }),
        ],
        packets: [packet('w-a'), packet('p-a', { delayMs: 300 })],
        legend: ['request'],
        caption: 'Two apps send requests to one catalog server.',
      },
      facts: ['f1', 'f2'],
    }),
    step({
      id: 'naive',
      short: 'Pretend it is local',
      kind: 'naive',
      title: 'First idea: make it look like a local call',
      body: [
        'You write `product = catalog.getProduct(42)` and let a library send it over the network behind your back.',
        'This idea is called **RPC** (remote procedure call). Hiding the network completely feels very convenient.',
      ],
      scene: {
        nodes: [web({ badge: 'getProduct(42)' }), api()],
        edges: [edge('w-a', 'web', 'api', { label: 'getProduct(42)', active: true })],
        packets: [packet('w-a'), packet('w-a', { style: 'response', reverse: true, delayMs: 900 })],
        legend: ['request', 'response'],
        caption: 'A remote call written as if it were a local function.',
      },
      facts: ['f13'],
    }),
    step({
      id: 'break-network',
      short: 'The network bites',
      kind: 'break',
      title: 'A network is not a function call',
      body: [
        'A local call takes about the same time each run. A network call can be fast, very slow, or **never answer**.',
        'After a **timeout** you do not know: did the server get the request or not?',
        'Say the call was `createOrder`. The order was saved but the reply got lost. If you simply retry, you may create **two orders**.',
      ],
      callouts: [callout('anti-pattern', 'Do not hide the network. Your code must expect slowness, failure and unknown results.', ['f13', 'f14'])],
      scene: {
        nodes: [web({ badge: 'timeout… retry?', state: 'active' }), api({ badge: 'order saved' })],
        edges: [
          edge('w-a', 'web', 'api', { label: 'createOrder', active: true }),
          edge('a-w', 'api', 'web', { style: 'error', label: 'reply lost', broken: true }),
        ],
        packets: [packet('w-a'), packet('a-w', { style: 'error', delayMs: 900, dropAt: 0.5 })],
        legend: ['request', 'error'],
        caption: 'The server saves the order but its reply is lost on the way back.',
      },
      facts: ['f13', 'f14', 'f15', 'f16'],
    }),
    step({
      id: 'rest',
      short: 'REST resources',
      kind: 'technique',
      title: 'REST: be honest that it is the web',
      body: [
        '**REST** is a design style built on HTTP, not a protocol. It does not pretend the network is invisible.',
        'Everything is a **resource** with a URL: `/products` is the collection, `/products/42` is one product.',
        'HTTP methods say what to do: `POST` create, `GET` read, `PUT` update, `DELETE` remove.',
        'Each request carries everything the server needs (**stateless**), and responses are marked as cacheable or not.',
      ],
      whatChanged: ['- getProduct(42)', '+ GET /products/42'],
      scene: {
        nodes: [web(), phone(), api({ state: 'active' })],
        edges: [
          edge('w-a', 'web', 'api', { label: 'GET /products/42', active: true }),
          edge('p-a', 'phone', 'api', { label: 'GET /products', active: true }),
        ],
        packets: [
          packet('w-a'),
          packet('w-a', { style: 'response', reverse: true, delayMs: 900 }),
          packet('p-a', { delayMs: 300 }),
        ],
        legend: ['request', 'response'],
        caption: 'Apps fetch resources from the server using URLs and HTTP methods.',
      },
      facts: ['f6', 'f7', 'f8', 'f9', 'f32'],
    }),
    step({
      id: 'methods',
      short: 'Safe and idempotent',
      kind: 'technique',
      title: 'The method tells you what a retry does',
      body: [
        '**Safe** means no visible side effects. **Idempotent** means doing it twice ends the same as doing it once.',
        '`GET` is safe and idempotent. `PUT` and `DELETE` change things but are idempotent. `POST` is **neither**, so retrying it blindly is the two-orders problem.',
      ],
      callouts: [
        callout('good-to-know', '**OpenAPI** lets you describe a REST API in one file and generate docs and client libraries from it.', ['f12']),
      ],
      scene: {
        nodes: [web(), phone(), api({ badge: '2 copies from POST' })],
        edges: [
          edge('put', 'web', 'api', { label: 'PUT /products/42 ×2', active: true }),
          edge('post', 'phone', 'api', { style: 'error', label: 'POST /products ×2', active: true }),
        ],
        packets: [packet('put', { count: 2 }), packet('post', { style: 'error', count: 2 })],
        legend: ['request', 'error'],
        caption: 'Repeating a PUT is harmless; repeating a POST can create duplicates.',
      },
      facts: ['f10', 'f11', 'f12', 'f15'],
    }),
    step({
      id: 'grpc',
      short: 'gRPC between services',
      kind: 'technique',
      title: 'RPC, grown up: gRPC',
      body: [
        'RPC did not go away. Modern frameworks **admit** the call is remote, for example by handing you a *future* that may fail.',
        '**gRPC** uses **Protocol Buffers**, a compact binary format with a schema, and can **stream** many requests and responses.',
        'Binary RPC can be faster than JSON over REST. It is typically used **between your own services**.',
      ],
      scene: {
        nodes: [
          node('order', 'service', 'Order service', 2, 4),
          node('stock', 'service', 'Stock service', 10, 4, { state: 'active' }),
        ],
        edges: [edge('o-s', 'order', 'stock', { label: 'gRPC (binary)', bidirectional: true, active: true })],
        packets: [packet('o-s', { count: 3, durationMs: 700 }), packet('o-s', { style: 'response', reverse: true, delayMs: 700, count: 3, durationMs: 700 })],
        legend: ['request', 'response'],
        caption: 'Two internal services exchange a stream of compact binary messages.',
      },
      facts: ['f3', 'f4', 'f17', 'f18', 'f19', 'f33'],
    }),
    step({
      id: 'break-clients',
      short: 'Clients differ',
      kind: 'break',
      title: 'Every client wants a different shape',
      body: [
        'The desktop web page has room for a lot of detail. The phone screen does not, and network calls cost it more.',
        'With fixed endpoints you are tempted to build **a separate API for each client**, and keep all of them working.',
      ],
      scene: {
        nodes: [
          web({ badge: 'wants everything' }),
          phone({ badge: 'wants name + price' }),
          node('api-w', 'server', 'API for web', 8, 2, { state: 'slow' }),
          node('api-m', 'server', 'API for mobile', 8, 6, { state: 'slow' }),
        ],
        edges: [
          edge('w-aw', 'web', 'api-w', { active: true }),
          edge('p-am', 'phone', 'api-m', { active: true }),
        ],
        packets: [packet('w-aw'), packet('p-am', { delayMs: 300 })],
        legend: ['request'],
        caption: 'Two separate APIs are built to serve two kinds of client.',
      },
      facts: ['f29', 'f31'],
    }),
    step({
      id: 'graphql',
      short: 'GraphQL',
      kind: 'technique',
      title: 'GraphQL: the client asks for exactly what it needs',
      body: [
        'With a **graph-based API** such as **GraphQL**, the server publishes a **schema**: types, fields and how they connect.',
        'Each client sends a **query** listing the data it wants. One API now serves them all.',
        'The work moves to the server side: a gateway must turn each query into calls to the services behind it.',
      ],
      whatChanged: ['- one API per client', '+ one graph schema'],
      scene: {
        nodes: [
          web({ badge: '{ name price reviews }' }),
          phone({ badge: '{ name price }' }),
          node('gw', 'gateway', 'GraphQL gateway', 6, 4, { state: 'new' }),
          node('cat', 'service', 'Catalog service', 11, 2),
          node('rev', 'service', 'Review service', 11, 6),
        ],
        edges: [
          edge('w-g', 'web', 'gw', { label: 'query', active: true }),
          edge('p-g', 'phone', 'gw', { label: 'query', active: true }),
          edge('g-c', 'gw', 'cat', { active: true }),
          edge('g-r', 'gw', 'rev', { active: true }),
        ],
        packets: [packet('w-g'), packet('p-g', { delayMs: 300 }), packet('g-c', { delayMs: 900 }), packet('g-r', { delayMs: 900 })],
        legend: ['request'],
        caption: 'One gateway takes queries from both apps and calls the services behind it.',
      },
      facts: ['f30', 'f31'],
    }),
    step({
      id: 'case',
      short: 'Case: mix them',
      kind: 'case',
      title: 'You can use more than one',
      body: [
        'A common shape: **REST for the outside world**, because browsers speak HTTP easily, and **gRPC inside**.',
        'An **API gateway** sits between and translates a public HTTP request into internal gRPC calls.',
      ],
      scene: {
        nodes: [
          web(),
          node('partner', 'user', 'Partner developer', 1, 6),
          node('gw', 'gateway', 'API gateway', 6, 4, { state: 'active' }),
          node('cat', 'service', 'Catalog service', 11, 2),
          node('stock', 'service', 'Stock service', 11, 6),
        ],
        edges: [
          edge('w-g', 'web', 'gw', { label: 'REST', active: true }),
          edge('p-g', 'partner', 'gw', { label: 'REST', active: true }),
          edge('g-c', 'gw', 'cat', { label: 'gRPC', active: true }),
          edge('g-s', 'gw', 'stock', { label: 'gRPC', active: true }),
        ],
        packets: [packet('w-g'), packet('p-g', { delayMs: 300 }), packet('g-c', { delayMs: 900 }), packet('g-s', { delayMs: 900 })],
        legend: ['request'],
        caption: 'Public REST requests are translated by a gateway into internal gRPC calls.',
      },
      facts: ['f4', 'f5', 'f28'],
    }),
    step({
      id: 'evolve',
      short: 'Change it safely',
      kind: 'technique',
      title: 'Whatever you pick, old clients stay around',
      body: [
        'With a public API you often **cannot force** anyone to upgrade.',
        '**Usually safe**: add an optional request parameter or a new response field.',
        '**Breaking**: rename an endpoint, make an optional parameter required, or change a field from text to number.',
        'For an unavoidable break, ship a **new version** next to the old one, for example `/v2/products`.',
      ],
      callouts: [
        callout('good-to-know', 'Inside your own system, if you always upgrade servers first, new servers must read old requests and old clients must read new responses.', ['f22']),
      ],
      scene: {
        nodes: [
          node('oldc', 'mobile', 'Old app', 1, 2, { badge: 'still on v1' }),
          node('newc', 'mobile', 'New app', 1, 6, { state: 'new' }),
          node('v1', 'server', '/v1/products', 9, 2),
          node('v2', 'server', '/v2/products', 9, 6, { state: 'new' }),
        ],
        edges: [
          edge('o-v1', 'oldc', 'v1', { active: true }),
          edge('n-v2', 'newc', 'v2', { active: true }),
        ],
        packets: [packet('o-v1'), packet('n-v2', { delayMs: 300 })],
        legend: ['request'],
        caption: 'Version 1 and version 2 of the API run side by side.',
      },
      facts: ['f22', 'f23', 'f24', 'f25', 'f26', 'f27'],
    }),
    step({
      id: 'tradeoff',
      short: 'How to choose',
      kind: 'tradeoff',
      title: 'Which one should you choose?',
      body: [
        '**REST**: easy to try with a browser or `curl`, works with every mainstream language, huge set of tools. The usual choice for **public** APIs.',
        '**gRPC**: leaner and faster binary messages, but not readable by eye. Best **between your own services**.',
        '**GraphQL**: helps when clients need **different data**, but you must run the layer that turns queries into internal calls.',
      ],
      scene: {
        nodes: [
          node('public', 'note', 'Public API', 2, 2, { sub: 'REST' }),
          node('internal', 'note', 'Internal calls', 6, 6, { sub: 'gRPC' }),
          node('many', 'note', 'Varied clients', 10, 2, { sub: 'GraphQL' }),
        ],
        caption: 'Three situations and the style that usually fits each.',
        edges: [],
        packets: [],
        legend: [],
      },
      facts: ['f3', 'f19', 'f20', 'f21', 'f30', 'f31'],
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'What you now know',
      body: [
        'A network call is **not** a local call: it can time out with an unknown result.',
        '**REST** models resources over HTTP, **gRPC** is compact RPC for services, **GraphQL** lets clients choose fields.',
        'Keep changes backward compatible. Version only when you have to.',
      ],
      scene: {
        nodes: [
          web(),
          phone(),
          node('gw', 'gateway', 'API gateway', 6, 4),
          node('svc', 'service', 'Services', 11, 4, { sub: 'gRPC inside' }),
        ],
        edges: [
          edge('w-g', 'web', 'gw', { label: 'REST', bidirectional: true, active: true }),
          edge('p-g', 'phone', 'gw', { label: 'GraphQL', bidirectional: true, active: true }),
          edge('g-s', 'gw', 'svc', { label: 'gRPC', bidirectional: true, active: true }),
        ],
        packets: [packet('w-g'), packet('p-g', { delayMs: 300 }), packet('g-s', { delayMs: 900 })],
        legend: ['request'],
        caption: 'REST and GraphQL at the edge, gRPC between the gateway and services.',
      },
      facts: ['f14', 'f7', 'f17', 'f30', 'f27'],
    }),
  ],
  wwh: {
    why: [
      'Programs on different machines need an agreed way to ask for things and get answers.',
      'The network adds delay, failure and unknown outcomes that a good API style must not hide.',
    ],
    when: [
      'REST: public APIs and anything you want to be easy to try and debug.',
      'gRPC: calls between services you own, typically in one datacenter.',
      'GraphQL: several clients that need different slices of the same data.',
    ],
    whenNot: [
      'Do not treat a remote call like a local function.',
      'Do not choose a binary format when outside developers need to read and try requests by hand.',
      'Do not add a graph layer if you cannot run the translation it needs.',
    ],
    how: [
      'REST: name resources with URLs and use HTTP methods for actions.',
      'gRPC: define messages with Protocol Buffers and call them through the framework.',
      'GraphQL: publish a schema of types; clients send queries.',
      'Evolve in a backward-compatible way; version when you truly must break something.',
    ],
    tradeoffs: [
      'Readable text is easy to debug but heavier than binary.',
      'Hiding the network is convenient until a timeout leaves you guessing.',
      'Client-chosen queries save separate APIs but add translation work behind them.',
    ],
    facts: ['f2', 'f3', 'f7', 'f8', 'f9', 'f13', 'f14', 'f17', 'f19', 'f20', 'f21', 'f27', 'f30', 'f31'],
  },
  quiz: [
    {
      q: 'A POST that creates an order times out. What is true?',
      options: [
        'The server definitely did not receive it',
        'You cannot know whether it got through, and a blind retry may create a second order',
        'Retrying is always harmless because POST is idempotent',
        'The order was definitely created',
      ],
      answer: 1,
      explain: 'A timeout leaves the outcome unknown, and POST is not idempotent.',
      facts: ['f10', 'f14', 'f15'],
    },
    {
      q: 'Which fits best for fast calls between two services your own team runs?',
      options: ['gRPC', 'SOAP with hand-written XML', 'A CSV file sent by email', 'An HTML page to scrape'],
      answer: 0,
      explain: 'Calls between your own servers usually use a fast RPC framework such as gRPC.',
      facts: ['f4', 'f21'],
    },
    {
      q: 'Which change to a public REST API is most likely to break existing clients?',
      options: [
        'Adding an optional query parameter',
        'Adding a new field to the response',
        'Changing the type of a response field from string to number',
        'Publishing an OpenAPI description',
      ],
      answer: 2,
      explain: 'Old client code expects a string and fails to decode a number.',
      facts: ['f23', 'f26'],
    },
  ],
  sources: [
    { id: 'f1', claim: 'A server\'s API is an adapter that translates messages received over the network into calls to its business logic.', cite: 'UDS p.53' },
    { id: 'f2', claim: 'In request-response communication the client sends a request message and the server replies with a response message, like a function call across process boundaries.', cite: 'UDS p.54' },
    { id: 'f3', claim: 'A textual format like JSON is self-describing and human-readable but verbose to parse; a binary format like Protocol Buffers is leaner and faster but not human-readable.', cite: 'UDS p.54' },
    { id: 'f4', claim: 'For calls between servers inside one organization, teams usually pick a fast RPC framework such as gRPC.', cite: 'UDS p.54' },
    { id: 'f5', claim: 'Public APIs tend to be based on HTTP, since web browsers can easily make HTTP requests from JavaScript.', cite: 'UDS pp.54–55' },
    { id: 'f6', claim: 'REST is a set of design principles for HTTP APIs, including stateless requests that carry everything needed and responses marked cacheable or not.', cite: 'UDS p.55' },
    { id: 'f7', claim: 'REST is a design philosophy rather than a protocol: it uses URLs to identify resources and HTTP features for caching, authentication and content type negotiation.', cite: 'DDIA p.151' },
    { id: 'f8', claim: 'A URL identifies a resource, such as /products for a collection or /products/42 for one product.', cite: 'UDS p.58' },
    { id: 'f9', claim: 'HTTP APIs usually use POST to create, GET to read, PUT to update and DELETE to delete resources.', cite: 'UDS p.59' },
    { id: 'f10', claim: 'A safe method has no visible side effects; an idempotent method gives the same end result whether run once or many times. GET is safe and idempotent; POST is neither.', cite: 'UDS p.59' },
    { id: 'f11', claim: 'PUT and DELETE are not safe but are idempotent.', cite: 'UDS pp.59–60' },
    { id: 'f12', claim: 'OpenAPI is a popular interface definition language for REST APIs that can generate documentation, server boilerplate and client SDKs.', cite: 'UDS pp.62–63' },
    { id: 'f13', claim: 'RPC tries to make a network request look like a local function call (location transparency), and that idea is fundamentally flawed.', cite: 'DDIA p.152' },
    { id: 'f14', claim: 'A network request can be lost or the remote machine can be slow or unavailable, and after a timeout you cannot know whether the request got through.', cite: 'DDIA p.152' },
    { id: 'f15', claim: 'Retrying a request whose response was lost can perform the action more than once unless the protocol deduplicates it.', cite: 'DDIA p.152' },
    { id: 'f16', claim: 'A local call takes about the same time every time and can pass references to objects; a network request has wildly variable latency and must encode its parameters into bytes.', cite: 'DDIA p.152' },
    { id: 'f17', claim: 'gRPC is an RPC implementation that uses Protocol Buffers, and it supports streams of requests and responses over time.', cite: 'DDIA p.153' },
    { id: 'f18', claim: 'Newer RPC frameworks are more explicit that a remote request differs from a local call, for example by using futures for asynchronous calls that may fail.', cite: 'DDIA p.153' },
    { id: 'f19', claim: 'Custom binary RPC protocols can perform better than JSON over REST.', cite: 'DDIA p.153' },
    { id: 'f20', claim: 'A REST API is easy to experiment with and debug using a browser or curl, is supported by mainstream languages and has a vast ecosystem of tools.', cite: 'DDIA p.153' },
    { id: 'f21', claim: 'Most public APIs appear to use REST, while RPC frameworks are aimed mainly at calls among one organization\'s own services, often within a single datacenter.', cite: 'DDIA p.153' },
    { id: 'f22', claim: 'If all servers are updated before all clients, an RPC scheme only needs backward compatibility on requests and forward compatibility on responses.', cite: 'DDIA p.154' },
    { id: 'f23', claim: 'In REST APIs, adding optional request parameters or new response fields is usually considered a compatible change.', cite: 'DDIA p.154' },
    { id: 'f24', claim: 'A public API provider often cannot force clients to upgrade, so compatibility may be needed for a very long time, or several versions run side by side.', cite: 'DDIA p.154' },
    { id: 'f25', claim: 'There is no agreed way to do API versioning; common REST approaches put a version number in the URL or in the HTTP Accept header.', cite: 'DDIA p.154' },
    { id: 'f26', claim: 'Renaming an endpoint, making an optional parameter mandatory or changing a field\'s type from string to number breaks existing clients.', cite: 'UDS p.64' },
    { id: 'f27', claim: 'Unless there is a strong reason to break clients, change an API in a way that old clients can keep using.', cite: 'UDS p.64' },
    { id: 'f28', claim: 'An API gateway can translate between protocols, for example turning a RESTful HTTP request into an internal gRPC call.', cite: 'UDS p.222' },
    { id: 'f29', claim: 'Different clients need different data: a desktop app can show more than a mobile app, and network calls are more expensive for mobile clients.', cite: 'UDS p.222' },
    { id: 'f30', claim: 'In a graph-based API such as GraphQL, the server exposes a schema of types, fields and relationships, and clients send queries declaring exactly what data they need.', cite: 'UDS p.222' },
    { id: 'f31', claim: 'With a graph API the gateway has to work out how to turn each query into internal API calls; it saves building a separate API for each use case.', cite: 'UDS p.222' },
    { id: 'f32', claim: 'REST makes no attempt to disguise that it works over a network, unlike RPC\'s effort to look like a local function call.', cite: 'DDIA p.153' },
    { id: 'f33', claim: 'Nothing can be encoded with Protocol Buffers until its shape has been described in a schema.', cite: 'DDIA p.135' },
  ],
  prereqs: ['request-lifecycle', 'encoding-schema-evolution'],
}

export default lesson
