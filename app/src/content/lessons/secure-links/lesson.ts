import type { Callout, Lesson, Metric, Step } from '@/content/schema/lesson'
import type { DEdge, DNode, Packet } from '@/content/schema/diagram'

const node = (id: string, kind: DNode['kind'], label: string, x: number, y: number, extra: Partial<DNode> = {}): DNode =>
  ({ id, kind, label, x, y, state: 'idle', ...extra })
const edge = (id: string, from: string, to: string, extra: Partial<DEdge> = {}): DEdge =>
  ({ id, from, to, style: 'request', bidirectional: false, active: false, broken: false, ...extra })
const packet = (id: string, extra: Partial<Packet> = {}): Packet =>
  ({ edge: id, style: 'request', reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...extra })
const callout = (kind: Callout['kind'], body: string, facts: string[], title?: string): Callout =>
  ({ kind, title, body, facts })
const metric = (id: string, label: string, value: string, facts: string[]): Metric =>
  ({ id, label, value, illustrative: false, facts })
const step = (s: Omit<Step, 'callouts' | 'whatChanged' | 'metrics'> & Partial<Step>): Step =>
  ({ callouts: [], whatChanged: [], metrics: [], ...s })

const you = (extra: Partial<DNode> = {}) => node('client', 'client', 'Your laptop', 1, 5, { tag: 'you', ...extra })
const bank = (extra: Partial<DNode> = {}) => node('server', 'server', 'bank.com', 11, 5, extra)
const spy = (extra: Partial<DNode> = {}) => node('spy', 'user', 'Middleman', 6, 2, { sub: 'on the path', ...extra })

const lesson: Lesson = {
  num: 7,
  slug: 'secure-links',
  title: 'Secure links: TLS/HTTPS',
  summary: 'How HTTPS stops people on the network from reading or changing your data, and how your browser knows who it is talking to.',
  level: 'Beginner',
  minutes: 12,
  learn: [
    'Why plain network traffic is not private',
    'The three things TLS gives you',
    'How two strangers agree on a secret key',
    'How certificates prove who a server is',
    'What HTTPS costs and what can go wrong',
  ],
  steps: [
    step({
      id: 'problem',
      short: 'Data in the open',
      kind: 'problem',
      title: 'Your password is travelling in the open',
      body: [
        'You type a password and press **Log in**. The bytes travel across networks you do not control.',
        'On a plain link, those bytes are **not hidden**. Anyone in the middle of the path can intercept them.',
      ],
      scene: {
        nodes: [you(), spy({ state: 'active', badge: 'password=hunter2' }), bank()],
        edges: [
          edge('c-s1', 'client', 'spy', { label: 'password=hunter2', active: true }),
          edge('c-s2', 'spy', 'server', { active: true }),
        ],
        packets: [packet('c-s1'), packet('c-s2', { delayMs: 900 })],
        legend: ['request'],
        caption: 'A login request passes a middleman who can read the password.',
      },
      facts: ['f1'],
    }),
    step({
      id: 'naive',
      short: 'Send a key first',
      kind: 'naive',
      title: 'First idea: scramble it with a secret key',
      body: [
        'A natural first attempt: pick a secret key, **send it to the server**, then scramble everything with it.',
        'Both sides have the key, so both can lock and unlock messages. It looks safe.',
      ],
      scene: {
        nodes: [you({ badge: 'key = K' }), bank({ badge: 'key = K' })],
        edges: [edge('c-s', 'client', 'server', { label: '1. here is key K', style: 'handshake', active: true })],
        packets: [packet('c-s', { style: 'handshake' })],
        legend: ['handshake'],
        caption: 'The laptop sends the secret key straight to the server over the plain link.',
      },
      facts: ['f1'],
    }),
    step({
      id: 'break-key',
      short: 'The key gets stolen',
      kind: 'break',
      title: 'The key crossed the same open wire',
      body: [
        'The middleman saw the key go past. Now they can unscramble **every** later message.',
        'We need a way to agree on a secret **without ever sending it**.',
      ],
      scene: {
        nodes: [you({ badge: 'key = K' }), spy({ state: 'active', badge: 'copied key K' }), bank({ badge: 'key = K' })],
        edges: [
          edge('c-s1', 'client', 'spy', { label: 'key K', style: 'error', active: true }),
          edge('c-s2', 'spy', 'server', { style: 'error', active: true }),
        ],
        packets: [packet('c-s1', { style: 'error' }), packet('c-s2', { style: 'error', delayMs: 900 })],
        legend: ['error'],
        caption: 'The middleman copies the key as it passes and can read everything afterwards.',
      },
      facts: ['f1'],
    }),
    step({
      id: 'tls',
      short: 'Meet TLS',
      kind: 'technique',
      title: 'TLS: a secure channel on top of TCP',
      body: [
        '**TLS** (Transport Layer Security) runs on top of TCP and encrypts the connection. HTTP over TLS is what you know as **HTTPS**.',
        'It gives you three things: **encryption** (only the two ends can read), **authentication** (you know who is on the other end) and **integrity** (nobody changed the data).',
        'We will build them one at a time.',
      ],
      whatChanged: ['+ TLS between laptop and server'],
      scene: {
        nodes: [you(), spy({ state: 'dimmed', badge: 'sees only noise' }), bank()],
        edges: [
          edge('c-s1', 'client', 'spy', { label: 'x9#qL…', style: 'handshake', bidirectional: true, active: true }),
          edge('c-s2', 'spy', 'server', { style: 'handshake', bidirectional: true, active: true }),
        ],
        packets: [packet('c-s1', { style: 'handshake' }), packet('c-s2', { style: 'handshake', delayMs: 900 })],
        legend: ['handshake'],
        caption: 'With TLS the middleman sees only scrambled bytes.',
      },
      facts: ['f2', 'f3', 'f26'],
    }),
    step({
      id: 'key-exchange',
      short: 'Agree on a secret',
      kind: 'technique',
      title: 'Swap public keys, never the secret',
      body: [
        'Each side makes a **key pair**: a *private* key it keeps, and a *public* key it can show anyone.',
        'They swap public keys. With some clever maths, both now compute the **same shared secret**. The secret itself never crosses the wire.',
        'This public-key maths is slow. So it is used only to set up the secret. After that, TLS switches to fast **symmetric encryption**, where one shared key locks and unlocks.',
      ],
      callouts: [callout('good-to-know', 'The shared key is changed from time to time. If one key leaks, less data can be read with it.', ['f7'])],
      whatChanged: ['+ key pair on each side', '+ shared secret, never sent'],
      scene: {
        nodes: [
          you({ state: 'active', badge: 'computes secret S' }),
          spy({ badge: 'sees public keys only' }),
          bank({ state: 'active', badge: 'computes secret S' }),
        ],
        edges: [
          edge('c-s1', 'client', 'spy', { label: 'my public key', style: 'handshake', bidirectional: true, active: true }),
          edge('c-s2', 'spy', 'server', { label: 'my public key', style: 'handshake', bidirectional: true, active: true }),
        ],
        packets: [
          packet('c-s1', { style: 'handshake' }),
          packet('c-s2', { style: 'handshake', reverse: true }),
        ],
        legend: ['handshake'],
        caption: 'Public keys cross the wire. Each end computes the shared secret on its own.',
      },
      facts: ['f4', 'f5', 'f6', 'f7'],
    }),
    step({
      id: 'break-identity',
      short: 'Whose key is it?',
      kind: 'break',
      title: 'But whose public key did you get?',
      body: [
        'A public key is just a number. It does not say who owns it.',
        'Imagine the middleman hands you **their own** public key and says "I am bank.com". You would build a perfectly encrypted channel to the wrong computer.',
        'Encryption alone is not enough. You must **authenticate** the server.',
      ],
      scene: {
        nodes: [you(), spy({ state: 'active', badge: '"I am bank.com"' }), bank({ state: 'dimmed' })],
        edges: [
          edge('s-c', 'spy', 'client', { label: 'fake public key', style: 'error', active: true }),
          edge('c-s2', 'spy', 'server', { broken: true, style: 'error' }),
        ],
        packets: [packet('s-c', { style: 'error' })],
        legend: ['error'],
        caption: 'The middleman pretends to be the bank by offering their own public key.',
      },
      facts: ['f10'],
    }),
    step({
      id: 'certificates',
      short: 'Certificates and CAs',
      kind: 'technique',
      title: 'A certificate is a signed ID card',
      body: [
        'A **certificate** holds the owner, an expiry date, the public key, and a **digital signature** from whoever issued it.',
        'The issuer is a **certificate authority (CA)**. A CA has its own certificate, signed by another CA, up to a **root CA** that signs itself. This is the *chain*.',
        'The server sends the whole chain. Your browser finds a certificate it already trusts in its **trusted store**, then checks each link below it: dates and signatures.',
        'The server also **signs** its messages with its private key. You check that signature with the public key in the certificate, which shows the sender holds the matching private key.',
      ],
      callouts: [
        callout(
          'good-to-know',
          'Most organisations get public certificates from someone else instead of running their own public CA. A careful CA keeps its **root key offline** and signs everyday certificates with *intermediate* keys.',
          ['f22', 'f23', 'f24'],
          'Who runs CAs?',
        ),
      ],
      whatChanged: ['+ certificate chain from the server', '+ trusted store on the laptop'],
      scene: {
        nodes: [
          node('store', 'storage', 'Trusted store', 1, 1, { sub: 'on your laptop' }),
          node('root', 'note', 'Root CA', 6, 1, { sub: 'signs itself' }),
          node('inter', 'note', 'Intermediate CA', 6, 3, { sub: 'signed by root' }),
          node('leaf', 'note', 'bank.com cert', 9, 3, { sub: 'signed by intermediate', state: 'new' }),
          you({ state: 'active', badge: 'checks chain' }),
          bank(),
        ],
        edges: [
          edge('root-inter', 'root', 'inter', { label: 'signs', style: 'handshake' }),
          edge('inter-leaf', 'inter', 'leaf', { label: 'signs', style: 'handshake' }),
          edge('root-store', 'root', 'store', { label: 'already trusted', style: 'handshake' }),
          edge('s-c', 'server', 'client', { label: 'certificate chain', style: 'response', active: true }),
        ],
        packets: [packet('s-c', { style: 'response' })],
        legend: ['response', 'handshake'],
        caption: 'The server sends its certificate chain. The laptop checks it up to a root in its trusted store.',
      },
      facts: ['f9', 'f10', 'f11', 'f12', 'f13', 'f14', 'f15'],
    }),
    step({
      id: 'handshake',
      short: 'The TLS handshake',
      kind: 'technique',
      title: 'Putting it together: the handshake',
      body: [
        'When a new connection opens, both sides first do a **handshake**:',
        '1. Agree on a **cipher suite** (which algorithms to use). 2. Create the shared secret. 3. Check the server certificate. The server *can* also check a client certificate.',
        'Real software overlaps these to save time. **TLS 1.2** typically needs 2 round trips. **TLS 1.3** needs just 1.',
      ],
      metrics: [
        metric('tls12', 'TLS 1.2 handshake', '2 round trips', ['f20']),
        metric('tls13', 'TLS 1.3 handshake', '1 round trip', ['f20']),
      ],
      scene: {
        nodes: [you(), bank()],
        edges: [
          edge('c-s', 'client', 'server', { label: 'hello + public key', style: 'handshake', bidirectional: true, active: true }),
        ],
        packets: [
          packet('c-s', { style: 'handshake' }),
          packet('c-s', { style: 'handshake', reverse: true, delayMs: 900 }),
          packet('c-s', { style: 'request', delayMs: 1800 }),
        ],
        legend: ['handshake', 'request'],
        caption: 'With TLS 1.3, one round trip of handshake, then encrypted data flows.',
      },
      facts: ['f4', 'f19', 'f20'],
    }),
    step({
      id: 'integrity',
      short: 'Catch tampering',
      kind: 'technique',
      title: 'Integrity: notice if anything changed',
      body: [
        'Even scrambled data can be damaged or edited on the way.',
        'TLS attaches a **message authentication code** (HMAC), a kind of fingerprint of the message. The receiver computes it again. If the two differ, the message is **thrown away**.',
      ],
      callouts: [
        callout(
          'good-to-know',
          'TCP has its own checksum, but it misses errors in roughly 1 in 16 million to 10 billion packets. The TLS check catches accidental corruption too.',
          ['f18'],
        ),
      ],
      scene: {
        nodes: [you(), spy({ state: 'active', badge: 'flips some bits' }), bank({ badge: 'code mismatch: drop' })],
        edges: [
          edge('c-s1', 'client', 'spy', { label: 'data + code', active: true }),
          edge('c-s2', 'spy', 'server', { label: 'changed data', style: 'error', active: true }),
        ],
        packets: [packet('c-s1'), packet('c-s2', { style: 'error', delayMs: 900, dropAt: 0.9 })],
        legend: ['request', 'error'],
        caption: 'A changed message fails the integrity check and is dropped by the server.',
      },
      facts: ['f17', 'f18'],
    }),
    step({
      id: 'tradeoff',
      short: 'Costs and risks',
      kind: 'tradeoff',
      title: 'What HTTPS costs you',
      body: [
        '**CPU** cost is tiny on modern processors, so use TLS everywhere, even between your own servers.',
        '**Set-up time** is real: a new connection needs a handshake. Put servers near users and **reuse connections**.',
        '**Expiry** is the classic outage. When a certificate expires, clients can no longer connect. Monitor expiry dates and renew automatically.',
      ],
      callouts: [callout('warning', 'One forgotten certificate can take your whole application down.', ['f16'])],
      scene: {
        nodes: [you(), bank({ state: 'failed', badge: 'certificate expired' })],
        edges: [edge('c-s', 'client', 'server', { label: 'cannot verify', style: 'error', broken: true })],
        packets: [packet('c-s', { style: 'error', dropAt: 0.85 })],
        legend: ['error'],
        caption: 'The server certificate expired, so the client refuses the connection.',
      },
      facts: ['f8', 'f16', 'f21'],
    }),
    step({
      id: 'case',
      short: 'Case: chat apps',
      kind: 'case',
      title: 'TLS protects the link, not the whole journey',
      body: [
        'TLS keeps data private **between the two ends of one connection**. In a chat app, your connection ends at the **chat server**, so that server is one of the ends and can read the message.',
        '**End-to-end encryption**, as used by WhatsApp, goes further: only the sender and the final recipient can read the message.',
      ],
      scene: {
        nodes: [
          node('alice', 'mobile', 'Asha', 1, 4),
          node('chat', 'server', 'Chat server', 6, 4, { badge: 'can read with TLS only', state: 'active' }),
          node('bob', 'mobile', 'Ben', 11, 4),
        ],
        edges: [
          edge('a-s', 'alice', 'chat', { label: 'TLS link 1', style: 'handshake', active: true }),
          edge('s-b', 'chat', 'bob', { label: 'TLS link 2', style: 'handshake', active: true }),
        ],
        packets: [packet('a-s', { style: 'handshake' }), packet('s-b', { style: 'handshake', delayMs: 900 })],
        legend: ['handshake'],
        caption: 'Two separate TLS links meet at the chat server, which can read the message unless it is end-to-end encrypted.',
      },
      facts: ['f3', 'f25'],
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'What you now know',
      body: [
        '**Encryption**: public keys set up a shared secret, then fast symmetric encryption does the work.',
        '**Authentication**: a certificate chain ties the public key to the server, ending at a root you already trust.',
        '**Integrity**: a message authentication code exposes any change.',
        'Watch out for expiry, and reuse connections.',
      ],
      scene: {
        nodes: [you(), node('root', 'note', 'Trusted root CA', 6, 2, { sub: 'vouches for bank.com' }), bank()],
        edges: [edge('c-s', 'client', 'server', { label: 'HTTPS', style: 'handshake', bidirectional: true, active: true })],
        packets: [packet('c-s'), packet('c-s', { style: 'response', reverse: true, delayMs: 900 })],
        legend: ['request', 'response', 'handshake'],
        caption: 'A secure HTTPS connection between the laptop and the bank.',
      },
      facts: ['f2', 'f6', 'f15', 'f16', 'f17', 'f21'],
    }),
  ],
  wwh: {
    why: [
      'Plain traffic can be intercepted by anyone on the path.',
      'TLS gives encryption, authentication and integrity, and your application protocol (such as HTTP) runs on top of it.',
    ],
    when: [
      'On all communication, including traffic that never leaves your own network. The CPU cost is negligible.',
      'Add a client certificate check when the server also needs to know who the client is.',
    ],
    whenNot: [
      'TLS alone is not enough when the server in the middle must not read the data. That needs end-to-end encryption.',
    ],
    how: [
      'Agree on algorithms (the cipher suite).',
      'Swap public keys and derive a shared secret that is never sent.',
      'Verify the server certificate chain up to a trusted root.',
      'Encrypt with the shared key and attach a message authentication code.',
    ],
    tradeoffs: [
      'A new connection costs a handshake: 2 round trips with TLS 1.2, 1 with TLS 1.3.',
      'Certificates expire. You must monitor and renew them, ideally automatically.',
    ],
    facts: ['f1', 'f2', 'f4', 'f5', 'f8', 'f12', 'f16', 'f17', 'f19', 'f20', 'f25'],
  },
  quiz: [
    {
      q: 'Why does TLS switch to symmetric encryption after the handshake?',
      options: [
        'Symmetric encryption does not need any key',
        'Asymmetric encryption is slow and expensive, symmetric is fast and cheap',
        'Certificates stop working after the handshake',
        'TCP cannot carry asymmetric data',
      ],
      answer: 1,
      explain: 'Public-key maths is only used to create the shared key. The bulk of the data uses the cheaper symmetric kind.',
      facts: ['f6'],
    },
    {
      q: 'What does a certificate chain let your browser do?',
      options: [
        'Compress the data before sending it',
        'Skip the handshake on new connections',
        'Check that the public key really belongs to the server, starting from a CA it already trusts',
        'Hide the server IP address',
      ],
      answer: 2,
      explain: 'The browser looks for a trusted certificate in the chain and verifies each signature and date from there down.',
      facts: ['f10', 'f13', 'f15'],
    },
    {
      q: 'A site worked yesterday. Today no client can open a secure connection, and nothing was deployed. What is a classic cause?',
      options: [
        'The server certificate expired',
        'The shared key from yesterday was deleted by the client',
        'HTTPS only works for one day per connection',
        'The CPU is too slow to encrypt',
      ],
      answer: 0,
      explain: 'An expired certificate cannot be verified, so new connections fail. Automate renewal.',
      facts: ['f16'],
    },
  ],
  sources: [
    { id: 'f1', claim: 'Bytes sent over a plain network link travel in the clear, so a middleman can intercept them.', cite: 'UDS p.43' },
    { id: 'f2', claim: 'TLS runs on top of TCP and encrypts the channel, so application protocols like HTTP can communicate securely; it provides encryption, authentication and integrity.', cite: 'UDS p.43' },
    { id: 'f3', claim: 'Encryption means data between client and server can only be read by the two communicating processes.', cite: 'UDS p.43' },
    { id: 'f4', claim: 'When a TLS connection opens, client and server each generate a public/private key pair, exchange public keys and derive a shared secret using asymmetric cryptography.', cite: 'UDS p.43' },
    { id: 'f5', claim: 'The shared secret is never sent over the wire.', cite: 'UDS p.44' },
    { id: 'f6', claim: 'Asymmetric encryption is slow and expensive, so it is only used to create the shared key; after that, fast and cheap symmetric encryption is used.', cite: 'UDS p.44' },
    { id: 'f7', claim: 'The shared key is renegotiated periodically to limit how much data can be decrypted if it leaks.', cite: 'UDS p.44' },
    { id: 'f8', claim: 'The CPU cost of encrypting data in flight is negligible on modern processors, so TLS should be used for all communication, even inside a private network.', cite: 'UDS p.44' },
    { id: 'f9', claim: 'The server signs messages with its private key, and the client checks the signature with the server\'s public key.', cite: 'UDS p.44' },
    { id: 'f10', claim: 'A client cannot tell from a public key alone whether it really belongs to the server, so TLS uses certificates to prove who owns a public key.', cite: 'UDS p.44' },
    { id: 'f11', claim: 'A certificate holds information about the owner, an expiry date, a public key and the digital signature of the third party that issued it.', cite: 'UDS p.44' },
    { id: 'f12', claim: 'The issuer is a certificate authority (CA), which has its own certificate; this forms a chain that ends at a self-signed root CA certificate.', cite: 'UDS p.45' },
    { id: 'f13', claim: 'A certificate is trusted only if it, or one of its ancestors, is in the client\'s trusted store; operating system vendors typically include trusted root CAs there by default.', cite: 'UDS p.45' },
    { id: 'f14', claim: 'When a TLS connection opens, the server sends its full certificate chain, from its own certificate up to the root.', cite: 'UDS pp.45–46' },
    { id: 'f15', claim: 'The client looks up the chain for a certificate it trusts, then verifies downwards, checking things like expiry dates and that each signature really came from the issuing CA.', cite: 'UDS p.46' },
    { id: 'f16', claim: 'An expired certificate makes new connections fail and can take a whole application down, so automating expiry monitoring and renewal is well worth it.', cite: 'UDS p.46' },
    { id: 'f17', claim: 'TLS detects tampering with a message authentication code (HMAC): the receiver recomputes it and drops the message if it does not match.', cite: 'UDS p.46' },
    { id: 'f18', claim: 'TCP\'s checksum is not fully reliable: it misses errors in roughly 1 in 16 million to 10 billion packets, and the TLS HMAC also protects against that corruption.', cite: 'UDS pp.46–47' },
    { id: 'f19', claim: 'In the handshake the two sides agree on a cipher suite (key exchange, signature, symmetric encryption and HMAC algorithms), create a shared secret and verify the server\'s certificate; the server can optionally verify a client certificate.', cite: 'UDS p.47' },
    { id: 'f20', claim: 'The handshake typically takes 2 round trips with TLS 1.2 and 1 round trip with TLS 1.3.', cite: 'UDS p.47' },
    { id: 'f21', claim: 'Opening a new secure connection is not free, which is a reason to place servers closer to clients and to reuse connections.', cite: 'UDS p.47' },
    { id: 'f22', claim: 'A CA is called publicly trusted when common browsers, operating systems and devices accept its certificates out of the box.', cite: 'BSRS ch11 § Background on Publicly Trusted Certificate Authorities' },
    { id: 'f23', claim: 'Most organizations get public TLS certificates from third parties instead of running their own publicly trusted CA.', cite: 'BSRS ch11 § Background on Publicly Trusted Certificate Authorities' },
    { id: 'f24', claim: 'Google\'s CA keeps its root key offline behind layers of physical protection and issues day-to-day certificates with online intermediate keys, which is standard industry practice.', cite: 'BSRS ch11 § Resiliency for the CA Key Material' },
    { id: 'f25', claim: 'With end-to-end encryption, as in WhatsApp, only the sender and the recipient can read a message.', cite: 'SDI1 p.198' },
    { id: 'f26', claim: 'HTTP running on top of TLS is referred to as HTTPS.', cite: 'UDS p.56' },
  ],
  prereqs: ['request-lifecycle'],
}

export default lesson
