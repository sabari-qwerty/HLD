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

// The notes app, its link-preview service and the attacker path are an illustrative scenario
// modelled on APISEC's link-preview / SSRF example (f6–f8). Service names and counts are illustrative.
const you = (extra: Partial<DNode> = {}) => node('you', 'client', 'You', 1, 2, { state: 'active', ...extra })
const attacker = (extra: Partial<DNode> = {}) => node('atk', 'user', 'Attacker', 1, 6, extra)
const firewall = (extra: Partial<DNode> = {}) => node('fw', 'gateway', 'Firewall', 4, 4, { sub: 'ports 80/443 only', ...extra })
const api = (extra: Partial<DNode> = {}) => node('api', 'service', 'Notes API', 7, 2, extra)
const preview = (extra: Partial<DNode> = {}) => node('prev', 'service', 'Link preview', 7, 6, { sub: 'fetches any URL', ...extra })
const db = (extra: Partial<DNode> = {}) => node('db', 'database', 'Notes DB', 11, 2, extra)
const meta = (extra: Partial<DNode> = {}) => node('meta', 'server', 'Metadata service', 11, 6, { sub: 'cloud credentials', ...extra })

const appNodes = (o: { you?: Partial<DNode>; atk?: Partial<DNode>; fw?: Partial<DNode>; api?: Partial<DNode>; prev?: Partial<DNode>; db?: Partial<DNode>; meta?: Partial<DNode> } = {}) => [
  you(o.you), attacker(o.atk), firewall(o.fw), api(o.api), preview(o.prev), db(o.db), meta(o.meta),
]

const lesson: Lesson = {
  num: 87,
  slug: 'security-deep-dive',
  title: 'Security deep dive: OAuth/OIDC/JWT, mTLS, secrets/KMS, encryption at rest, WAF/DDoS',
  summary: 'Go beyond a firewall at the edge: authenticate service connections with mTLS and authorize them with explicit policy, delegate login with OAuth2 and OIDC, keep keys in a KMS, and layer defenses against attack traffic.',
  level: 'Advanced',
  minutes: 15,
  prereqs: ['authentication-authorization-basics', 'secure-links', 'api-gateway-service-mesh'],
  learn: [
    'Why a firewall at the edge is not enough',
    'Zero trust and mutual TLS between services',
    'OAuth2 code flow, PKCE, and OIDC ID tokens',
    'Secrets managers, KMS and envelope encryption',
    'Layered defenses: WAF, anycast and DDoS',
  ],
  steps: [
    step({
      id: 'many-doors',
      short: 'Many doors now',
      kind: 'problem',
      title: 'Splitting the app into services multiplies the doors',
      body: [
        'A notes app used to be one program. Now it is several services that call each other over the network: a Notes API, a link-preview service, a database, and the cloud’s own internal services.',
        'One of the classic fallacies of distributed computing is that the network is secure. It is not. Every endpoint of every service has to be secured, including calls between your own services, and the surface an attacker can aim at grows substantially compared with a single program.',
      ],
      callouts: [
        callout('good-to-know', 'Clever protocols will not save you', 'When nodes run the same software, an attacker who compromises one can probably compromise them all, so no clever replication protocol stops them. Authentication, access control, encryption and firewalls remain the main protection.', ['f3']),
      ],
      metrics: [metric('endpoints', 'Endpoints to secure', '4')],
      facts: ['f1', 'f3'],
      scene: scene(
        'A user and an attacker both reach a set of services. Every service and every link between them is a possible target. The services are illustrative.',
        appNodes({ atk: { state: 'failed' }, api: { state: 'active' }, prev: { state: 'active' } }),
        [
          edge('you-fw', 'you', 'fw', { active: true }),
          edge('atk-fw', 'atk', 'fw', { style: 'error', active: true }),
          edge('fw-api', 'fw', 'api', { active: true }),
          edge('fw-prev', 'fw', 'prev', { active: true }),
          edge('api-db', 'api', 'db', { active: true }),
          edge('prev-meta', 'prev', 'meta'),
        ],
        [packet('you-fw'), packet('atk-fw', { style: 'error', delayMs: 400 }), packet('fw-api', { delayMs: 900 }), packet('api-db', { delayMs: 1800 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'hard-shell',
      short: 'Firewall at the edge',
      kind: 'naive',
      title: 'First try: a strong firewall outside, trust everything inside',
      body: [
        'The beginner’s plan: put a firewall in front that blocks every port except 80 and 443, and treat anything already inside the network as friendly. Internal services skip authentication because “only our own code can reach them”.',
        'This used to be a very common assumption for applications behind a corporate firewall. Even critical internal systems, such as the etcd database that stores Kubernetes configuration and service credentials, can sometimes be reached with unauthenticated HTTP requests.',
      ],
      whatChanged: ['+ Edge firewall (ports 80/443)', 'Inside the network: no auth'],
      facts: ['f4', 'f8'],
      scene: scene(
        'The firewall blocks the attacker’s traffic on other ports, while services inside the firewall call each other without any authentication.',
        appNodes({ fw: { state: 'active', badge: 'blocks other ports' }, api: { tag: 'trusted' }, prev: { tag: 'trusted' }, db: { tag: 'no auth' }, meta: { tag: 'no auth' } }),
        [
          edge('you-fw', 'you', 'fw', { label: 'HTTPS :443', active: true }),
          edge('atk-fw', 'atk', 'fw', { style: 'error', label: 'other port', active: true }),
          edge('fw-api', 'fw', 'api', { active: true }),
          edge('fw-prev', 'fw', 'prev'),
          edge('api-db', 'api', 'db', { label: 'no credentials', active: true }),
          edge('prev-meta', 'prev', 'meta'),
        ],
        [packet('you-fw'), packet('fw-api', { delayMs: 900 }), packet('api-db', { delayMs: 1800 }), packet('atk-fw', { style: 'error', delayMs: 300, dropAt: 0.85 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'ssrf',
      short: 'Inside via SSRF',
      kind: 'break',
      title: 'The attacker gets in through a door you opened',
      body: [
        'The link-preview service fetches any URL a user posts. The attacker posts a link to an *internal* address. The request passes the firewall, because it is ordinary HTTPS. Then the preview service, from inside the trusted network, fetches the internal URL for them. This is **server-side request forgery (SSRF)**.',
        'The preview service hands back whatever the internal service returned, which can include credentials. From there the attacker can probe internal services, and how far they get depends on what those stolen credentials are allowed to do. Using them to move from system to system is called **lateral movement**. In the 2019 Capital One breach, APISEC reports that the attacker exploited an SSRF flaw in a web application firewall to pull credentials from the AWS metadata service and then read storage buckets with customer data.',
      ],
      callouts: [
        callout('anti-pattern', 'Trust by location', 'Once one service inside the wall is fooled, every internal service that trusts callers by location is exposed, because nothing checks who is really calling.', ['f8', 'f9']),
      ],
      facts: ['f6', 'f7', 'f9', 'f46'],
      scene: scene(
        'The attacker’s request passes the firewall, the link-preview service fetches an internal URL on the metadata service, and the credentials it returns flow back through the preview service to the attacker.',
        appNodes({ atk: { state: 'failed', badge: 'gets credentials' }, fw: { badge: 'looks like normal HTTPS' }, prev: { state: 'failed', badge: 'fetches http://internal/…' }, meta: { state: 'failed', badge: 'returns credentials' } }),
        [
          edge('you-fw', 'you', 'fw'),
          edge('atk-fw', 'atk', 'fw', { style: 'error', label: 'post link to internal URL', active: true, bidirectional: true }),
          edge('fw-api', 'fw', 'api'),
          edge('fw-prev', 'fw', 'prev', { style: 'error', active: true, bidirectional: true }),
          edge('api-db', 'api', 'db'),
          edge('prev-meta', 'prev', 'meta', { style: 'error', label: 'GET credentials', active: true, bidirectional: true }),
        ],
        [
          packet('atk-fw', { style: 'error' }),
          packet('fw-prev', { style: 'error', delayMs: 900 }),
          packet('prev-meta', { style: 'error', delayMs: 1800 }),
          packet('prev-meta', { style: 'error', reverse: true, delayMs: 2700 }),
          packet('fw-prev', { style: 'error', reverse: true, delayMs: 3600 }),
          packet('atk-fw', { style: 'error', reverse: true, delayMs: 4500 }),
        ],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'zero-trust-mtls',
      short: 'Zero trust + mTLS',
      kind: 'technique',
      title: 'Zero trust: every call proves who it is, with mutual TLS',
      body: [
        'Stop trusting the network. In a **zero trust** design, a request is not trusted just because it came from inside; every API request is actively authenticated, and access depends on user and device credentials, not location. Pair that with **least privilege**: each caller gets only the access its task needs.',
        'Between services, **mutual TLS (mTLS)** does the proving. In normal TLS only the server shows a certificate. With mTLS the server also asks for the client’s certificate; in the TLS 1.3 handshake the client sends its certificate chain and signs the handshake transcript to prove it holds the matching private key. That *authenticates* the connection. A separate access policy then *authorizes* the proven identity: the database admits only the Notes API, and the metadata service has an explicit rule denying the link-preview service.',
      ],
      callouts: [
        callout('good-to-know', 'Let the mesh do it', 'Most service mesh implementations already distribute certificates to their sidecar proxies and transparently upgrade service-to-service calls to mTLS.', ['f16']),
      ],
      whatChanged: ['+ mTLS on every internal connection', '+ Least-privilege access policies'],
      facts: ['f10', 'f11', 'f12', 'f13', 'f14', 'f49'],
      scene: scene(
        'Each internal connection now uses mutual TLS. The Notes API proves its identity to the database, whose policy allows only notes-api; the metadata service’s policy explicitly denies the link-preview service, and so does the database’s.',
        appNodes({ atk: { state: 'dimmed' }, api: { state: 'active', tag: 'cert: notes-api' }, prev: { state: 'active', tag: 'cert: link-preview' }, db: { state: 'active', badge: 'policy: allow notes-api' }, meta: { badge: 'policy: deny link-preview' } }),
        [
          edge('you-fw', 'you', 'fw', { active: true }),
          edge('fw-api', 'fw', 'api', { style: 'handshake', active: true }),
          edge('fw-prev', 'fw', 'prev', { style: 'handshake' }),
          edge('api-db', 'api', 'db', { style: 'handshake', label: 'mTLS: both show certs', active: true, bidirectional: true }),
          edge('prev-meta', 'prev', 'meta', { style: 'error', label: 'denied by policy', broken: true }),
          edge('prev-db', 'prev', 'db', { style: 'error', broken: true }),
        ],
        [
          packet('you-fw'),
          packet('fw-api', { style: 'handshake', delayMs: 900 }),
          packet('api-db', { style: 'handshake', delayMs: 1800 }),
          packet('api-db', { style: 'handshake', reverse: true, delayMs: 2400 }),
          packet('prev-meta', { style: 'error', delayMs: 600, dropAt: 0.5 }),
        ],
        ['request', 'handshake', 'error'],
      ),
    }),
    step({
      id: 'password-sharing',
      short: 'Sharing passwords',
      kind: 'break',
      title: 'A calendar app wants to read your notes',
      body: [
        'A third-party calendar app wants to show your notes next to your meetings. The old way: you type your notes password into the calendar app. Now it can do *everything* you can, and it has to store your password in a form it can recover.',
        'Some services really did misuse passwords handed over like this. Even an honest one becomes a place your password can leak from.',
      ],
      callouts: [
        callout('anti-pattern', 'Full access for a small job', 'The calendar only needed to read notes, but your password lets it delete them too.', ['f17']),
      ],
      facts: ['f17'],
      scene: scene(
        'You give your password to a third-party calendar app, which logs in to the Notes API as you with full access. The calendar app is illustrative.',
        [
          you({ x: 1, y: 4 }),
          node('cal', 'server', 'Calendar app', 5, 6, { state: 'slow', badge: 'stores your password', sub: 'third party' }),
          node('api', 'service', 'Notes API', 10, 4, { state: 'active', badge: 'full access' }),
        ],
        [
          edge('you-cal', 'you', 'cal', { style: 'error', label: 'your password', active: true }),
          edge('cal-api', 'cal', 'api', { style: 'error', label: 'logs in as you', active: true }),
        ],
        [packet('you-cal', { style: 'error' }), packet('cal-api', { style: 'error', delayMs: 900 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'oauth-code-flow',
      short: 'OAuth2 code + PKCE',
      kind: 'technique',
      title: 'OAuth2: hand out a scoped token, not your password',
      body: [
        'With OAuth2 the calendar app never sees your password. In the **authorization code grant**, it sends your browser to an **authorization server**. You log in there and approve a **scope** such as `notes:read`. The server redirects your browser back to the app with an authorization code, and the app swaps that code for an **access token** that can only read notes.',
        'Apps running in a browser, on a phone, or on a desktop cannot keep a secret, so they are *public* clients. To stop a stolen code from being redeemed by someone else, use **PKCE**: before the redirect the app invents a random code verifier and sends its SHA-256 hash as a code challenge in the authorization request. When it exchanges the code it sends the verifier, and the authorization server checks that it matches the challenge, so whoever intercepts only the code cannot redeem it. APISEC recommends PKCE for all types of clients.',
      ],
      callouts: [
        callout('key-idea', 'Scope it down', 'A scoped token limits what it can be used for, and your password never changed hands. Where the token can be revoked, revoke it when you stop using the app to cut off any further access.', ['f18', 'f45']),
      ],
      whatChanged: ['+ Authorization server', '+ Scoped access token (notes:read)'],
      facts: ['f18', 'f19', 'f20', 'f21', 'f22', 'f45'],
      scene: scene(
        'The calendar app redirects your browser to the authorization server with a PKCE code challenge. You log in and approve a read-only scope, and the code comes back to the app through a browser redirect. The app exchanges the code and its verifier, the server checks the verifier against the challenge, and the app calls the Notes API with the scoped token.',
        [
          you({ x: 1, y: 4, sub: 'browser' }),
          node('as', 'service', 'Authorization server', 7, 1, { state: 'active', sub: 'checks verifier vs challenge' }),
          node('cal', 'server', 'Calendar app', 5, 7, { state: 'active', sub: 'public client + PKCE' }),
          node('api', 'service', 'Notes API', 11, 5, { state: 'active', badge: 'scope: notes:read' }),
        ],
        [
          edge('cal-you', 'cal', 'you', { label: '1. redirect + code challenge', active: true }),
          edge('you-as', 'you', 'as', { label: '2. log in, approve notes:read', active: true, bidirectional: true }),
          edge('you-cal', 'you', 'cal', { style: 'response', label: '3. redirect back with code' }),
          edge('cal-as', 'cal', 'as', { label: '4. code + verifier', active: true, bidirectional: true }),
          edge('cal-api', 'cal', 'api', { label: '5. access token', active: true }),
        ],
        [
          packet('cal-you'),
          packet('you-as', { delayMs: 900 }),
          packet('you-as', { style: 'response', reverse: true, delayMs: 1800 }),
          packet('you-cal', { style: 'response', delayMs: 2700 }),
          packet('cal-as', { delayMs: 3600 }),
          packet('cal-as', { style: 'response', reverse: true, delayMs: 4500 }),
          packet('cal-api', { delayMs: 5400 }),
        ],
      ),
    }),
    step({
      id: 'oidc-login',
      short: 'OIDC for login',
      kind: 'technique',
      title: 'OpenID Connect: OAuth2 plus a real answer to “who is this?”',
      body: [
        'OAuth2 is mainly about *delegated access*. A token says what an app may do, not reliably who the user is or whether they just logged in. When a client needs to positively authenticate a user, use **OpenID Connect (OIDC)**, the authentication protocol built on top of OAuth2. “Log in with Google” is OIDC.',
        'The identity provider can also return an **ID token**: a signed, optionally encrypted JWT with claims about the user. Before trusting it, the client checks that it uses the algorithms registered with the provider, verifies the signature, then the standard claims such as expiry, issuer and audience, and then the applicable OIDC claims, for example that the `nonce` matches the one it sent.',
        'Freshness is not automatic. If the app needs a recent login, it asks for one in the authentication request (for example with `prompt=login`) and then checks the `auth_time` claim in the ID token, because request parameters travel in a redirect and can be altered.',
      ],
      callouts: [
        callout('warning', 'Check every claim', 'A validly signed ID token issued for a different app, or one that has expired, must still be rejected. That is why the audience and expiry checks matter.', ['f26']),
      ],
      whatChanged: ['+ ID token (signed JWT)'],
      facts: ['f23', 'f24', 'f25', 'f26', 'f47'],
      scene: scene(
        'The notes web app delegates login to an OpenID provider, receives a signed ID token, and runs checks that include the algorithm and signature, issuer, audience, expiry, nonce and, when freshness matters, auth_time.',
        [
          you({ x: 1, y: 4, sub: 'browser' }),
          node('op', 'service', 'Identity provider', 5, 1, { state: 'active', sub: 'OpenID provider' }),
          node('web', 'server', 'Notes web app', 9, 4, { state: 'active', badge: 'checks incl. alg, sig, iss, aud, exp, nonce…' }),
        ],
        [
          edge('you-op', 'you', 'op', { label: 'log in', active: true }),
          edge('op-web', 'op', 'web', { style: 'response', label: 'ID token (JWT)', active: true }),
          edge('you-web', 'you', 'web', { label: 'signed in', active: true }),
        ],
        [packet('you-op'), packet('op-web', { style: 'response', delayMs: 900 }), packet('you-web', { delayMs: 1800 })],
      ),
    }),
    step({
      id: 'secrets-and-kms',
      short: 'Secrets and KMS',
      kind: 'technique',
      title: 'Keep secrets out of code, and keys inside a KMS',
      body: [
        'Each service now holds credentials: certificates, client secrets, database passwords. Do not commit them to the repository: every developer with access can read them, and a leaked secret is hard to completely erase from a distributed version control history. Secrets should also differ per environment, unlike the code.',
        'A **secrets manager** stores credentials encrypted and can rotate them automatically, limit which service may read which secret, and log every access. For encryption keys, a **Key Management Service (KMS)** goes further: you send it the operation to perform, and the keys it holds never leave it. To encrypt lots of data at rest, use **envelope encryption**: the application encrypts the data locally with a random data encryption key (DEK), a separate key it does hold and use itself. It asks the KMS to wrap that DEK with a key encryption key (KEK), which in this design stays inside the KMS, and stores the wrapped DEK next to the data.',
      ],
      callouts: [
        callout('good-to-know', 'At rest vs in transit', 'TLS protects data moving over the network. Encryption at rest protects against anyone who gets at the disks where the data is stored.', ['f33']),
        callout('warning', 'Check where Kubernetes keeps secrets', 'Kubernetes stores its secrets in etcd, which is not encrypted by default. APISEC recommends its kms option, because the other modes keep the key next to the data.', ['f34']),
      ],
      whatChanged: ['+ Secrets manager', '+ KMS holds the key-encryption key', '+ Notes encrypted at rest'],
      facts: ['f27', 'f28', 'f29', 'f30', 'f31', 'f32'],
      scene: scene(
        'The Notes API fetches its database password from a secrets manager, encrypts a note with a data key, has the KMS wrap that key, and stores both in the database.',
        [
          node('api', 'service', 'Notes API', 2, 4, { state: 'active', sub: 'encrypts with DEK' }),
          node('sm', 'service', 'Secrets manager', 6, 1, { state: 'new', sub: 'rotates + audits' }),
          node('kms', 'service', 'KMS', 10, 1, { state: 'new', sub: 'KEK never leaves' }),
          node('db', 'database', 'Notes DB', 10, 6, { state: 'active', badge: 'ciphertext + wrapped DEK' }),
        ],
        [
          edge('api-sm', 'api', 'sm', { label: 'DB password?', active: true, bidirectional: true }),
          edge('api-kms', 'api', 'kms', { label: 'wrap my DEK', active: true, bidirectional: true }),
          edge('api-db', 'api', 'db', { label: 'store encrypted note', active: true }),
        ],
        [
          packet('api-sm'),
          packet('api-sm', { style: 'response', reverse: true, delayMs: 900 }),
          packet('api-kms', { delayMs: 1500 }),
          packet('api-kms', { style: 'response', reverse: true, delayMs: 2400 }),
          packet('api-db', { delayMs: 3000 }),
        ],
      ),
    }),
    step({
      id: 'layered-edge',
      short: 'Layered edge defense',
      kind: 'technique',
      title: 'Stop attack traffic as early, and as cheaply, as possible',
      body: [
        'A **distributed denial-of-service (DDoS)** attack uses many machines: a botnet, or an amplification attack that bounces small spoofed requests off open servers such as DNS or NTP so they send big replies to you. The deeper attack traffic gets, the more focused and expensive it is to stop, so defend in layers, each one protecting the next.',
        '**Anycast** announces one IP address from many locations, spreading a flood across the world so no single datacenter takes all of it. Edge routers can throttle high-bandwidth floods, network (L4) load balancers can throttle packet floods such as SYN floods, and application (L7) load balancers can throttle application-level attacks. A **WAF** inspects HTTP traffic and can detect and block many common web attacks, including exploit attempts against a known bug while developers prepare a patch.',
      ],
      callouts: [
        callout('warning', 'Rate limits are not a DDoS shield', 'Throttled clients can keep sending, and rate-limited requests can still consume connection and parsing work: to check an API key, the service may first open a TLS connection and read part of the request. Rate limiting reduces impact. Shared capacity, such as one large gateway in front of many services that rejects attack traffic upstream, is one part of a layered defense.', ['f40', 'f35']),
        callout('good-to-know', 'Borrow someone’s scale', 'A CDN can be the front door for an application and shield it from DDoS attacks.', ['f42']),
      ],
      whatChanged: ['+ Anycast edge', '+ L4 load balancer', '+ L7 load balancer with WAF'],
      facts: ['f5', 'f35', 'f36', 'f37', 'f38', 'f39', 'f41'],
      scene: scene(
        'Anycast spreads the botnet flood across many edge locations, the L4 load balancer throttles the packet flood, the WAF stops a malicious HTTP request, and real user traffic reaches the Notes API.',
        [
          node('bots', 'user', 'Botnet', 0, 2, { state: 'failed' }),
          node('you', 'client', 'Real users', 0, 6, { state: 'active' }),
          node('edge', 'cdn', 'Anycast edge', 3, 4, { state: 'active', sub: 'spreads traffic by location' }),
          node('l4', 'loadbalancer', 'L4 balancer', 6, 4, { state: 'active', sub: 'packet floods' }),
          node('waf', 'gateway', 'L7 + WAF', 9, 4, { state: 'active', sub: 'web attacks' }),
          node('api', 'service', 'Notes API', 12, 4, { state: 'active' }),
        ],
        [
          edge('b-e', 'bots', 'edge', { style: 'error', label: 'flood', active: true }),
          edge('u-e', 'you', 'edge', { active: true }),
          edge('e-l4', 'edge', 'l4', { active: true }),
          edge('l4-w', 'l4', 'waf', { active: true }),
          edge('w-a', 'waf', 'api', { active: true }),
        ],
        [
          packet('b-e', { style: 'error', count: 3, durationMs: 700 }),
          packet('u-e', { delayMs: 300 }),
          packet('e-l4', { style: 'error', count: 2, delayMs: 900, dropAt: 0.9 }),
          packet('e-l4', { delayMs: 1200 }),
          packet('l4-w', { delayMs: 2100 }),
          packet('l4-w', { style: 'error', delayMs: 2400, dropAt: 0.9 }),
          packet('w-a', { delayMs: 3000 }),
        ],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'costs',
      short: 'What security costs',
      kind: 'tradeoff',
      title: 'Security has a price in speed, effort and complexity',
      body: [
        'Securing every endpoint adds work to service-to-service calls. It is one reason synchronous, highly distributed systems such as microservices tend to be slower. With mTLS the handshake authenticates the whole session, so a client can reuse one connection for many requests instead of paying for a handshake on every call. Certificates have to be issued, distributed, renewed before they expire, and revoked, or kept short-lived, if a key may have leaked.',
        'A fine-grained least-privilege setup is powerful but hard to manage. You need tooling to define, analyze, push and debug the policies, and extra approval steps can slow people down.',
      ],
      callouts: [
        callout('good-to-know', 'Zones still help', 'In FoSA’s example, customer-facing and internal databases sit in separate network zones, with one-way access through a firewall: internal services can update customer-facing data, but not the reverse.', ['f44']),
      ],
      facts: ['f2', 'f15', 'f43', 'f44', 'f48'],
      scene: scene(
        'Each internal connection performs one mutual TLS handshake and is then reused for many requests, and certificates must be renewed before they expire.',
        [
          node('fw', 'gateway', 'Gateway', 1, 4, { state: 'active' }),
          node('api', 'service', 'Notes API', 5, 2, { state: 'active', badge: 'cert renews soon' }),
          node('prev', 'service', 'Link preview', 5, 6, { state: 'active' }),
          node('db', 'database', 'Notes DB', 10, 2, { state: 'active' }),
          node('ca', 'service', 'Certificate authority', 10, 6, { sub: 'issue, renew, revoke' }),
        ],
        [
          edge('fw-api', 'fw', 'api', { style: 'handshake', active: true }),
          edge('fw-prev', 'fw', 'prev', { style: 'handshake', active: true }),
          edge('api-db', 'api', 'db', { style: 'handshake', label: 'one handshake, many requests', active: true }),
          edge('ca-api', 'ca', 'api', { style: 'async', label: 'new cert', active: true }),
          edge('ca-prev', 'ca', 'prev', { style: 'async' }),
        ],
        [
          packet('fw-api', { style: 'handshake', once: true }),
          packet('fw-prev', { style: 'handshake', delayMs: 300, once: true }),
          packet('api-db', { style: 'handshake', delayMs: 900, once: true }),
          packet('fw-api', { delayMs: 1200, count: 3 }),
          packet('api-db', { delayMs: 1800, count: 3 }),
          packet('ca-api', { style: 'async', delayMs: 1500 }),
        ],
        ['handshake', 'request', 'async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Defense in depth, from the edge to the disk',
      body: [
        'Do not trust the network: authenticate every request, inside or out, and give each caller the least privilege it needs. Use mTLS to authenticate services and explicit policy to authorize them, OAuth2 scoped tokens with the code flow and PKCE for delegated access, and OIDC ID tokens when you need to know who the user is.',
        'Keep secrets in a secrets manager and keys in a KMS, encrypt data at rest with envelope encryption, and stop attack traffic in layers at the edge.',
      ],
      facts: ['f5', 'f10', 'f12', 'f13', 'f18', 'f19', 'f22', 'f23', 'f30', 'f32', 'f35', 'f49'],
      scene: scene(
        'Recap: layered edge defenses, mutual TLS between services, and keys kept in a KMS.',
        [
          node('you', 'client', 'Users', 0, 4, { state: 'active' }),
          node('waf', 'gateway', 'Edge + WAF', 3, 4, { state: 'active' }),
          node('api', 'service', 'Notes API', 6, 2, { state: 'active', tag: 'mTLS' }),
          node('prev', 'service', 'Link preview', 6, 6, { tag: 'mTLS' }),
          node('db', 'database', 'Notes DB', 10, 2, { badge: 'encrypted at rest' }),
          node('kms', 'service', 'KMS', 10, 6),
        ],
        [
          edge('u-w', 'you', 'waf', { active: true }),
          edge('w-a', 'waf', 'api', { style: 'handshake', active: true }),
          edge('w-p', 'waf', 'prev', { style: 'handshake' }),
          edge('a-d', 'api', 'db', { style: 'handshake', active: true }),
          edge('a-k', 'api', 'kms', { style: 'async' }),
        ],
        [packet('u-w'), packet('w-a', { style: 'handshake', delayMs: 900 }), packet('a-d', { style: 'handshake', delayMs: 1800 })],
        ['request', 'handshake', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'In a distributed system the network is not secure, every endpoint must be protected, and the attack surface is far larger than in a monolith.',
      'Trusting requests because they come from inside lets one fooled service (for example through SSRF) open up the rest of the network.',
    ],
    when: [
      'mTLS for service-to-service calls, especially when a service mesh can issue and rotate the certificates for you.',
      'OAuth2 when a third-party or first-party app needs limited access to an API on a user’s behalf, which can be revoked where the setup supports it; OIDC when the app also needs to know who the user is.',
      'A secrets manager and KMS whenever services hold credentials or encrypt stored data.',
    ],
    whenNot: [
      'Do not rely on rate limiting alone to survive a DDoS attack; it only reduces the impact.',
      'Do not treat a token from plain OAuth2 as proof of who the user is or that they just logged in; use OIDC for that.',
    ],
    how: [
      'Authenticate every request regardless of network location, and grant least privilege.',
      'Use mutual TLS so both sides of each internal connection prove their identity, and authorize the proven service with explicit policy.',
      'Use the authorization code grant with PKCE for apps, and validate ID tokens: registered algorithm and signature, issuer, audience, expiry, and applicable OIDC claims such as nonce.',
      'Store secrets in a secrets manager, keys in a KMS, and encrypt data at rest with envelope encryption.',
      'Filter attack traffic in layers: anycast edge, L4 and L7 load balancers, and a WAF.',
    ],
    tradeoffs: [
      'Securing every call adds latency and is one reason microservices tend to be slower.',
      'Certificates must be issued, renewed, and revoked or kept short-lived if a key may be compromised, which needs automation.',
      'Fine-grained least privilege is complex to manage and can slow users down.',
    ],
    facts: ['f1', 'f2', 'f6', 'f10', 'f12', 'f13', 'f15', 'f16', 'f18', 'f19', 'f22', 'f23', 'f26', 'f30', 'f31', 'f32', 'f35', 'f36', 'f38', 'f40', 'f43', 'f45', 'f47', 'f49'],
  },
  quiz: [
    {
      q: 'An internal service accepts any request that comes from inside the company network. What does zero trust change?',
      options: [
        'Nothing; the firewall already checks those requests',
        'Requests must be actively authenticated no matter where on the network they come from',
        'Internal requests must use port 443',
        'Only external users need to log in',
      ],
      answer: 1,
      explain: 'In a zero trust architecture, requests are not trusted just because they come from an internal network. All API requests are actively authenticated.',
      facts: ['f10'],
    },
    {
      q: 'A mobile app needs your users’ permission to call your API. Which OAuth2 approach fits best?',
      options: [
        'Ask the user for their password and store it in the app',
        'Embed a client secret in the app and use it on every request',
        'Authorization code grant as a public client, with PKCE',
        'The implicit grant, because it is simpler',
      ],
      answer: 2,
      explain: 'Mobile apps should be public clients because any embedded secret can be extracted. The authorization code grant is preferred, and PKCE is recommended for all types of clients.',
      facts: ['f19', 'f21', 'f22'],
    },
    {
      q: 'In envelope encryption, what is stored next to the encrypted data?',
      options: [
        'The plaintext data key',
        'The KMS’s key-encryption key',
        'The data key, wrapped (encrypted) by the KMS',
        'Nothing; the KMS stores all the data',
      ],
      answer: 2,
      explain: 'Data is encrypted locally with a data encryption key, that key is wrapped with a key-encryption key held in the KMS, and the wrapped key is stored alongside the data.',
      facts: ['f32'],
    },
  ],
  sources: [
    // SOURCES-START
    { id: 'f1', claim: "The network is not secure: in a distributed architecture every endpoint of every deployment unit must be secured, and the surface area for threats and attacks grows substantially when moving from a monolithic to a distributed architecture.", cite: "FoSA p.104" },
    { id: 'f2', claim: "Having to secure every endpoint, including service-to-service calls, is another reason synchronous, highly distributed architectures such as microservices tend to be slower.", cite: "FoSA p.104" },
    { id: 'f3', claim: "In most systems, an attacker who compromises one node can probably compromise all of them, because the nodes are probably running the same software, so a protocol cannot protect against this and traditional mechanisms such as authentication, access control, encryption and firewalls remain the main protection against attackers.", cite: "DDIA p.319" },
    { id: 'f4', claim: "In a typical API deployment, requests pass through one or more firewalls that inspect traffic at a relatively low level and block unexpected traffic, for example any port other than 80 and 443.", cite: "APISEC p.32" },
    { id: 'f5', claim: "A web application firewall (WAF) inspects traffic at a higher level than a traditional firewall and can detect and block many common attacks against HTTP web services.", cite: "APISEC p.32" },
    { id: 'f6', claim: "In a server-side request forgery (SSRF) attack, an attacker submits URLs to an API that are then loaded from inside a trusted network, letting them probe internal services or even cause side effects.", cite: "APISEC p.383" },
    { id: 'f7', claim: "APISEC describes the 2019 Capital One breach: analysis showed the attacker exploited an SSRF vulnerability in a web application firewall to extract credentials from the AWS metadata service and then used them to access storage buckets with user data.", cite: "APISEC p.383" },
    { id: 'f8', claim: "Assuming that requests from inside an internal network are safe used to be common for applications behind a corporate firewall, and even etcd, which stores Kubernetes cluster configuration and service credentials, can sometimes be reached with unauthenticated HTTP requests.", cite: "APISEC p.383" },
    { id: 'f9', claim: "Lateral movement is an attacker moving from system to system inside a network after an initial compromise, and it is a common tactic.", cite: "APISEC p.397" },
    { id: 'f10', claim: "In a zero trust network architecture, requests are not trusted just because they come from an internal network; all API requests should be actively authenticated.", cite: "APISEC p.384" },
    { id: 'f11', claim: "In zero trust networking, a user's network location grants no privileged access; access is granted based on a combination of user credentials and device credentials.", cite: "BSRS ch5 § Zero Trust Networking" },
    { id: 'f12', claim: "Least privilege means granting only the privilege needed for a given task, applied to humans, automated tasks and machines, and through all authentication and authorization layers of a system.", cite: "BSRS ch5 § Least Privilege" },
    { id: 'f13', claim: "In normal TLS only the server presents a certificate; TLS also lets the client authenticate with a client certificate, and when both sides authenticate it is called mutual TLS (mTLS).", cite: "APISEC p.419" },
    { id: 'f14', claim: "In the (simplified) TLS 1.3 handshake for client-certificate authentication, the server sends a CertificateRequest, and the client replies with its certificate chain plus a CertificateVerify that signs the handshake transcript, proving it holds the private key and tying the signature to that one session.", cite: "APISEC p.420" },
    { id: 'f15', claim: "Client certificates must be generated, distributed, renewed when they expire, and revoked or kept short-lived if a key may be compromised.", cite: "APISEC p.428" },
    { id: 'f16', claim: "Most service mesh implementations already implement mutual TLS: they distribute server and client certificates to the mesh proxies and transparently upgrade requests between services to mTLS.", cite: "APISEC pp.428–429" },
    { id: 'f17', claim: "Before scoped tokens, using a third-party app with your email or bank account often meant handing over your username and password, which some services misused and which had to be stored in recoverable form.", cite: "APISEC p.240" },
    { id: 'f18', claim: "A scoped token limits which operations can be performed with it; the scope is given by one or more labels such as transactions:read.", cite: "APISEC p.241" },
    { id: 'f19', claim: "With the implicit grant discouraged, the authorization code grant is the preferred OAuth2 grant for most clients, including server-side web apps, single-page apps and mobile or desktop apps.", cite: "APISEC p.252" },
    { id: 'f20', claim: "In the authorization code grant, the client redirects the user's browser to the authorization server, which authenticates the user and asks for consent, redirects back with an authorization code, and the client then exchanges that code for an access token at the token endpoint.", cite: "APISEC p.253" },
    { id: 'f21', claim: "Browser single-page apps, mobile, desktop and command-line apps should be public clients, because they have no safe place to keep a client secret; server-side apps should be confidential clients with credentials.", cite: "APISEC p.252" },
    { id: 'f22', claim: "PKCE (Proof Key for Code Exchange) was developed to stop authorization code interception, and it is recommended that all types of clients use it: before redirecting, the client creates a random high-entropy code verifier and sends its SHA-256 hash, as a code challenge in the authorization request, and later sends the verifier when exchanging the code; the authorization server checks that the verifier's hash matches the challenge and rejects the request if not, so an attacker who intercepts the code cannot redeem it.", cite: "APISEC pp.258–259" },
    { id: 'f23', claim: "OAuth2 is primarily a delegated access protocol, and getting an access token does not guarantee the user was present when it was issued or say how recently they logged in; OpenID Connect (OIDC) is a full authentication protocol, and if a client needs to positively authenticate a user, OIDC should be used.", cite: "APISEC p.282" },
    { id: 'f24', claim: "The most common use of OIDC is letting a website or app delegate authentication to a third-party identity provider, as when you log in with a Google or Facebook account.", cite: "APISEC p.282" },
    { id: 'f25', claim: "An OIDC ID token is a signed and optionally encrypted JWT with identity and authentication claims about a user.", cite: "APISEC p.283" },
    { id: 'f26', claim: "To validate an ID token, a client verifies the JWT signature and then the standard claims such as expiry, issuer and audience.", cite: "APISEC pp.283–284" },
    { id: 'f27', claim: "Secrets management is creating, distributing, rotating and revoking the credentials services need to access other services; when the secrets are cryptographic keys it is called key management.", cite: "APISEC p.437" },
    { id: 'f28', claim: "Storing secrets in a source code repository exposes them to every developer with access, and a leaked secret is hard to completely delete from a distributed version control system.", cite: "APISEC p.441" },
    { id: 'f29', claim: "Secrets should differ in each environment a service is deployed to, which is the opposite of source code, which should be (nearly) identical across environments.", cite: "APISEC p.441" },
    { id: 'f30', claim: "Secrets management services store credentials in an encrypted database, can generate and rotate secrets automatically, apply fine-grained access controls, and log every access as an audit trail.", cite: "APISEC p.442" },
    { id: 'f31', claim: "A Key Management Service (KMS) stores keys on behalf of applications: clients send it cryptographic operations to perform instead of asking for the key material, which ensures that the sensitive keys it holds never leave the KMS.", cite: "APISEC pp.442–443" },
    { id: 'f32', claim: "In envelope encryption, an application encrypts data locally with a random data encryption key (DEK), encrypts (wraps) the DEK with a key encryption key (KEK) held in a KMS, and stores the wrapped DEK alongside the data; this reduces the overhead of calling the KMS for large volumes of data.", cite: "APISEC p.443" },
    { id: 'f33', claim: "Encrypting data in transit protects requests and responses travelling over networks, and encrypting data at rest protects against people with access to the disk storage used for persistence.", cite: "APISEC p.42" },
    { id: 'f34', claim: "Kubernetes secrets are stored in etcd, which is not encrypted by default; APISEC recommends the kms encryption option because the other modes store the encryption key alongside the encrypted data.", cite: "APISEC p.441" },
    { id: 'f35', claim: "As attack traffic moves deeper into a system it becomes more focused and more expensive to mitigate, so layered defenses, where each layer protects the one behind it, are an essential design feature.", cite: "BSRS ch10 § Designing for Defense" },
    { id: 'f36', claim: "In shared infrastructure, edge routers can throttle high-bandwidth attacks, network load balancers can throttle packet floods, and application load balancers can throttle application-specific attacks before they reach service frontends.", cite: "BSRS ch10 § Defendable Architecture" },
    { id: 'f37', claim: "A DDoS attacker harnesses many machines, either a botnet of compromised machines or an amplification attack that reflects small spoofed requests off open servers (for example DNS, NTP or memcache) into larger responses.", cite: "BSRS ch10 § Attacker's Strategy" },
    { id: 'f38', claim: "With anycast, one IP address is announced from multiple locations, so a distributed attack is spread across locations worldwide instead of focusing on a single datacenter.", cite: "BSRS ch10 § Defendable Architecture" },
    { id: 'f39', claim: "Filtering known malicious requests with a WAF lets the security team focus on novel threats, and if an application vulnerability is discovered, the same system can block exploit attempts while developers prepare a patch.", cite: "BSRS ch10 § Conclusion" },
    { id: 'f40', claim: "Rate limiting only partially protects against DDoS: throttled clients can keep sending, and rate-limited requests are not free, for example rate-limiting by API key means paying to open a TLS connection and download part of the request; UDS argues that economies of scale, such as many services behind one large gateway that rejects attack traffic upstream, are the only true protection.", cite: "UDS p.282" },
    { id: 'f41', claim: "L4 load balancers have higher throughput than L7 ones, which makes them better suited to protect against certain DDoS attacks such as SYN floods.", cite: "UDS p.197" },
    { id: 'f42', claim: "A CDN can act as the frontend for an application, shielding it against DDoS attacks.", cite: "UDS p.171" },
    { id: 'f43', claim: "A highly granular least-privilege posture is powerful but complex to manage, and it needs tooling to define, analyze, push and debug policies; extra authorization steps can also hurt user productivity.", cite: "BSRS ch5 § Tradeoffs and Tensions" },
    { id: 'f44', claim: "FoSA's example separates customer-facing and internal databases into different network zones, with one-way access through a firewall so internal services can update customer-facing data but not the other way round.", cite: "FoSA p.142" },
    { id: 'f45', claim: "With token-based authentication you can give a third-party service a long-lived token instead of your password, and when you stop using the service you can revoke the token to prevent any further access.", cite: "APISEC p.240" },
    { id: 'f46', claim: "SSRF may allow an attacker to probe internal services for vulnerabilities, steal credentials returned from those internal endpoints, or directly cause actions via vulnerable APIs.", cite: "APISEC p.384" },
    { id: 'f47', claim: "When validating an ID token the client should ensure it uses the signing algorithms registered with the provider, and verify OIDC claims such as nonce (which must match the value the client sent, to prevent replay); auth_time gives when the user authenticated, and because requested authentication constraints such as prompt=login can be altered, the client should always check the ID token's claims to make sure they were satisfied.", cite: "APISEC pp.283–284" },
    { id: 'f48', claim: "Because TLS certificate authentication effectively authenticates every request sent in the same TLS session, a client can reuse the same TLS session for many HTTP API requests.", cite: "APISEC p.428" },
    { id: 'f49', claim: "A client certificate lets the server be assured of the identity of the client and use this identity for access control decisions.", cite: "APISEC p.419" },
    // SOURCES-END
  ],
}

export default lesson
