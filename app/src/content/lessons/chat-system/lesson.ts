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
/** Book-scenario numbers cite a fact but stay labelled illustrative, because they are the book's assumptions. */
const metric = (id: string, label: string, value: string, facts: string[] = [], opts: { emphasis?: boolean; illustrative?: boolean } = {}): Metric =>
  ({ id, label, value, emphasis: opts.emphasis ?? false, illustrative: opts.illustrative ?? facts.length === 0, facts })
const step = (s: Pick<Step, 'id' | 'short' | 'kind' | 'title' | 'body' | 'scene' | 'facts'> & Partial<Step>): Step =>
  ({ callouts: [], whatChanged: [], metrics: [], ...s })

// User names, server counts and timings in the scenes are illustrative unless a step says otherwise. Flows follow SDI1 Figures 12-7 to 12-19.
const userA = (extra: Partial<DNode> = {}) => node('a', 'mobile', 'User A', 0, 2, { tag: 'sender', ...extra })
const userB = (extra: Partial<DNode> = {}) => node('b', 'mobile', 'User B', 12, 2, { tag: 'receiver', ...extra })
const chat1 = (extra: Partial<DNode> = {}) => node('cs1', 'server', 'Chat server 1', 3, 2, extra)
const chat2 = (extra: Partial<DNode> = {}) => node('cs2', 'server', 'Chat server 2', 9, 2, extra)

const lesson: Lesson = {
  num: 100,
  slug: 'chat-system',
  title: 'Chat system',
  summary: 'Design one-on-one and small-group chat for the book’s 50-million-daily-user scenario: WebSockets to push messages, service discovery to pick a chat server, a key-value store for history, and heartbeats for the green online dot.',
  level: 'Intermediate',
  minutes: 14,
  prereqs: ['real-time-updates', 'service-discovery', 'leader-follower-replication', 'unique-id-generation'],
  learn: [
    'Why the receiver side needs a server push',
    'Split stateless API servers from stateful chat servers',
    'Store history in a key-value store, ordered by message ID',
    'Route 1-on-1, group and multi-device messages',
    'Keep the online dot stable with heartbeats',
  ],
  steps: [
    step({
      id: 'chat-app',
      short: 'Build a chat app',
      kind: 'problem',
      title: 'Deliver chat messages fast, at scale',
      body: [
        'First agree on what kind of chat. One-on-one apps, office group chat and game chat each stress different things.',
        'In the book’s scenario: 1-on-1 and group chat, web and mobile, 50 million daily active users, groups of at most 100 people, an online indicator, text only, and history kept forever. One account can be signed in on several devices.',
        'In the book’s design, clients do not talk to each other directly. Each one connects to a chat service that receives each message, finds the recipients, relays it, and holds it for anyone who is offline.',
      ],
      metrics: [
        metric('dau', 'Daily active users', '50 million', ['f2'], { illustrative: true }),
        metric('group', 'Max group size', '100', ['f2'], { illustrative: true, emphasis: true }),
      ],
      facts: ['f1', 'f2', 'f3', 'f4'],
      scene: scene(
        'User A sends a message to the chat service, which relays it to User B. The chat service holds messages for offline users.',
        [
          userA({ y: 4, state: 'active' }),
          node('chat', 'service', 'Chat service', 6, 4, { state: 'active', sub: 'receive, route, hold' }),
          userB({ y: 4 }),
        ],
        [
          edge('a-chat', 'a', 'chat', { label: '“hi B”', active: true }),
          edge('chat-b', 'chat', 'b', { style: 'response', label: 'relay', active: true }),
        ],
        [packet('a-chat'), packet('chat-b', { style: 'response', delayMs: 900 })],
      ),
    }),
    step({
      id: 'http-poll',
      short: 'HTTP and polling',
      kind: 'naive',
      title: 'First try: send over HTTP, and poll to receive',
      body: [
        'Sending is easy with HTTP. User A opens a connection and posts the message; keep-alive keeps the connection open and saves TCP handshakes. Facebook, among other popular chat apps, first used HTTP to send messages.',
        'Receiving is the hard part. HTTP is started by the client, so the server cannot simply send B a message. The beginner’s answer is **polling**: B asks “anything new?” every few seconds (see the real-time updates lesson).',
      ],
      whatChanged: ['Sender: HTTP POST with keep-alive', 'Receiver: polls on a timer'],
      metrics: [metric('poll', 'Poll interval', '3 s')],
      facts: ['f5', 'f6', 'f7'],
      scene: scene(
        'User A posts a message over HTTP; User B asks the server for new messages on a timer. The 3-second interval is illustrative.',
        [
          userA({ y: 4, state: 'active' }),
          node('chat', 'server', 'Chat server', 6, 4, { state: 'active' }),
          userB({ y: 4, state: 'active', badge: 'every 3 s' }),
        ],
        [
          edge('a-chat', 'a', 'chat', { label: 'POST message', active: true }),
          edge('b-chat', 'b', 'chat', { label: 'anything new?', active: true, bidirectional: true }),
        ],
        [packet('a-chat'), packet('b-chat', { count: 3, durationMs: 700 }), packet('b-chat', { style: 'response', reverse: true, delayMs: 800 })],
      ),
    }),
    step({
      id: 'poll-breaks',
      short: 'Polls mostly say no',
      kind: 'break',
      title: 'Polling wastes work, and long polling has its own gaps',
      body: [
        'Most polls get the answer “no”, yet each one uses server resources. Depending on how often clients poll, that can be costly.',
        '**Long polling** holds each request open until a message arrives or a timeout hits. It still has gaps. HTTP servers are usually stateless, so with round-robin load balancing the server that receives A’s message may not be the one holding B’s open request. In a naive setup with no forwarding between servers and no shared inbox, that server cannot hand the message to B. The server also cannot tell well if B has gone away, and quiet users still reconnect after every timeout.',
      ],
      callouts: [
        callout('anti-pattern', 'Wrong server', 'Round robin sends A’s message to server 1 while B’s long poll waits on server 2. With no forwarding between servers and no shared inbox, server 1 cannot reach B directly.', ['f9']),
      ],
      facts: ['f7', 'f8', 'f9'],
      scene: scene(
        'Round robin sends A’s message to chat server 1 and B’s long poll to chat server 2. In this naive setup the servers do not forward to each other or share an inbox, so server 1 cannot deliver the message.',
        [
          userA({ state: 'active' }),
          node('lb', 'loadbalancer', 'Load balancer', 6, 0, { sub: 'round robin' }),
          chat1({ state: 'failed', badge: 'B is not here' }),
          chat2({ state: 'slow', badge: 'B waiting…' }),
          userB({ state: 'slow' }),
        ],
        [
          edge('a-lb', 'a', 'lb', { label: 'message for B', active: true }),
          edge('lb-cs1', 'lb', 'cs1', { label: 'round robin', active: true }),
          edge('b-lb', 'b', 'lb', { label: 'long poll', active: true }),
          edge('lb-cs2', 'lb', 'cs2', { label: 'round robin', active: true }),
          edge('cs1-b', 'cs1', 'b', { style: 'error', broken: true, label: 'no connection to B' }),
        ],
        [
          packet('b-lb', { durationMs: 700 }), packet('lb-cs2', { delayMs: 700, durationMs: 2400 }),
          packet('a-lb', { delayMs: 300 }), packet('lb-cs1', { delayMs: 1100 }),
          packet('cs1-b', { style: 'error', delayMs: 2000, dropAt: 0.4 }),
        ],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'websocket',
      short: 'Switch to WebSocket',
      kind: 'technique',
      title: 'WebSocket: one persistent, two-way connection',
      body: [
        'The client opens a **WebSocket**. It starts as an HTTP connection and is upgraded by a handshake. After that it stays open and works in both directions, so the server can push a message over it without waiting for the client to poll again.',
        'WebSockets usually run on ports 80 and 443, the same as HTTP and HTTPS, so the book says they generally work even with a firewall in place, though that is not guaranteed for every network. Using them for sending too keeps client and server simpler.',
        'Not everything needs one. For sign-up, login and profiles, ordinary HTTP request and response is enough.',
      ],
      callouts: [
        callout('warning', 'Connections are state', 'Persistent connections make connection management on the server critical: each client normally stays connected to one chat server while that server is available.', ['f12', 'f15']),
      ],
      whatChanged: ['+ WebSocket for send and receive', 'HTTP kept for login, profile'],
      facts: ['f10', 'f11', 'f12', 'f13'],
      scene: scene(
        'Both users hold a WebSocket to the chat server; after the upgrade handshake the server pushes A’s message straight to B.',
        [
          userA({ y: 4, state: 'active' }),
          node('chat', 'server', 'Chat server', 6, 4, { state: 'active', sub: 'holds open sockets' }),
          userB({ y: 4, state: 'active' }),
        ],
        [
          edge('a-chat', 'a', 'chat', { style: 'handshake', bidirectional: true, label: 'ws', active: true }),
          edge('chat-b', 'chat', 'b', { style: 'handshake', bidirectional: true, label: 'ws', active: true }),
        ],
        [
          packet('a-chat', { style: 'handshake', once: true, durationMs: 600 }),
          packet('a-chat', { delayMs: 800 }),
          packet('chat-b', { style: 'response', delayMs: 1700 }),
        ],
        ['request', 'response', 'handshake'],
      ),
    }),
    step({
      id: 'stateful-split',
      short: 'Stateless vs stateful',
      kind: 'technique',
      title: 'Split stateless API servers from stateful chat servers',
      body: [
        'Under the book’s very rough estimate, 1 million concurrent connections at about 10K each would fit in roughly 10GB on one box. But one server is a single point of failure, so a one-box design is only a starting point.',
        'The book splits the services in three. **Stateless** API servers handle login, sign-up and profiles behind a load balancer. The **chat service** is the stateful service in that split, because chat servers own the live messaging connections: each client stays connected to one chat server. **Third-party** push notifications reach users whose app is closed.',
        'Alongside them, **presence servers** track who is online and keep their own state, and a **key-value store** keeps chat history.',
      ],
      whatChanged: ['+ API servers (stateless)', '+ Chat servers (stateful)', '+ Presence servers', '+ Push notifications', '+ Key-value store'],
      metrics: [
        metric('conns', 'Concurrent users', '1M', ['f17'], { illustrative: true }),
        metric('mem', 'Memory for connections', '~10GB', ['f17'], { illustrative: true, emphasis: true }),
      ],
      facts: ['f14', 'f15', 'f16', 'f17', 'f18', 'f19'],
      scene: scene(
        'Clients reach stateless API servers over HTTP and keep a WebSocket to a chat server; presence servers, push notifications and a key-value store sit behind them.',
        [
          node('user', 'mobile', 'User', 0, 4, { state: 'active' }),
          node('lb', 'loadbalancer', 'Load balancer', 3, 1),
          node('api', 'server', 'API servers', 6, 1, { sub: 'stateless' }),
          node('chat', 'server', 'Chat servers', 6, 4, { state: 'active', sub: 'stateful' }),
          node('presence', 'server', 'Presence servers', 6, 7),
          node('kv', 'database', 'Key-value store', 10, 4, { sub: 'chat history' }),
          node('pn', 'service', 'Push notifications', 10, 1, { sub: 'third party' }),
        ],
        [
          edge('u-lb', 'user', 'lb', { label: 'HTTP: login', active: true }),
          edge('lb-api', 'lb', 'api', { active: true }),
          edge('u-chat', 'user', 'chat', { style: 'handshake', bidirectional: true, label: 'WebSocket', active: true }),
          edge('u-pres', 'user', 'presence', { style: 'handshake', bidirectional: true }),
          edge('chat-kv', 'chat', 'kv', { style: 'async', active: true }),
          edge('chat-pn', 'chat', 'pn', { style: 'async' }),
        ],
        [packet('u-lb'), packet('lb-api', { delayMs: 900 }), packet('u-chat', { style: 'handshake', delayMs: 400 }), packet('chat-kv', { style: 'async', delayMs: 1400 })],
        ['request', 'handshake', 'async'],
      ),
    }),
    step({
      id: 'discovery',
      short: 'Pick a chat server',
      kind: 'technique',
      title: 'Service discovery picks the chat server',
      body: [
        'Which chat server should a client connect to? **Service discovery** answers that, recommending a server by criteria such as location and capacity. The book uses Apache ZooKeeper as a popular open-source option: it keeps the registry of available chat servers. The selection rules themselves are criteria you define for your application (see the service discovery lesson).',
        'The flow: User A logs in through the load balancer to the API servers. After authentication, service discovery chooses a chat server (server 2 in the book’s example) and returns it. A then opens a WebSocket to chat server 2.',
      ],
      callouts: [
        callout('good-to-know', 'When a chat server dies', 'A chat server may hold hundreds of thousands of connections or more. If it goes offline, service discovery gives its clients a new server to connect to.', ['f36']),
      ],
      whatChanged: ['+ Service discovery (ZooKeeper)'],
      facts: ['f15', 'f26', 'f36'],
      scene: scene(
        'User A logs in via the API servers; service discovery, backed by a ZooKeeper registry of chat servers, applies the selection rules and picks chat server 2, and A opens a WebSocket to it.',
        [
          node('a', 'mobile', 'User A', 0, 4, { state: 'active' }),
          node('lb', 'loadbalancer', 'Load balancer', 3, 1),
          node('api', 'server', 'API servers', 6, 1, { state: 'active' }),
          node('zk', 'service', 'Service discovery', 9, 1, { sub: 'ZooKeeper registry + your rules', state: 'active' }),
          node('cs1', 'server', 'Chat server 1', 6, 7, { state: 'dimmed' }),
          node('cs2', 'server', 'Chat server 2', 9, 5, { state: 'new', badge: 'chosen' }),
          node('cs3', 'server', 'Chat server 3', 12, 7, { state: 'dimmed' }),
        ],
        [
          edge('a-lb', 'a', 'lb', { label: '1. login', active: true }),
          edge('lb-api', 'lb', 'api', { label: '2', active: true }),
          edge('api-zk', 'api', 'zk', { label: '3. best server?', bidirectional: true, active: true }),
          edge('zk-cs1', 'zk', 'cs1', { style: 'async' }), edge('zk-cs2', 'zk', 'cs2', { style: 'async' }), edge('zk-cs3', 'zk', 'cs3', { style: 'async' }),
          edge('a-cs2', 'a', 'cs2', { style: 'handshake', bidirectional: true, label: '4. WebSocket', active: true }),
        ],
        [packet('a-lb'), packet('lb-api', { delayMs: 800 }), packet('api-zk', { delayMs: 1600 }), packet('a-lb', { style: 'response', reverse: true, delayMs: 2600 }), packet('a-cs2', { style: 'handshake', delayMs: 3400 })],
        ['request', 'response', 'handshake', 'async'],
      ),
    }),
    step({
      id: 'storage',
      short: 'Key-value history',
      kind: 'technique',
      title: 'Store chat history in a key-value store',
      body: [
        'Profiles, settings and friend lists go in relational databases with replication and sharding. Chat history is different: there is an enormous amount of it, recent chats are read most, search and jump-to-message need random access, and reads roughly equal writes in 1-on-1 chat.',
        'The book picks a **key-value store**. It scales out easily and gives very low latency. The book’s reason against a relational database here is this access pattern: once indexes grow large, random access to old messages gets expensive. As examples of proven chat apps, the book notes that Facebook Messenger used HBase and Discord used Cassandra.',
        'Order comes from `message_id`, not `created_at`, because two messages can share a timestamp. Group messages use the key (`channel_id`, `message_id`), with `channel_id` as the partition key. IDs must be unique and sortable by time. The book offers two options: a global Snowflake-style generator, or a simpler sequence that is unique only within one channel (see the unique ID lesson). Local IDs only order messages inside one conversation, so they cannot be compared across conversations.',
      ],
      metrics: [metric('msgs', 'Messages a day, Messenger + WhatsApp (study cited by the book)', '60 billion', ['f21'], { emphasis: true })],
      facts: ['f20', 'f21', 'f22', 'f23', 'f24', 'f25'],
      scene: scene(
        'Chat servers write messages to a key-value store partitioned by channel_id; profiles stay in a relational database.',
        [
          node('chat', 'server', 'Chat servers', 1, 4, { state: 'active' }),
          node('idgen', 'service', 'ID generator', 1, 1, { sub: 'sortable IDs' }),
          node('p1', 'shard', 'KV partition', 6, 1, { sub: 'channel 7', state: 'active' }),
          node('p2', 'shard', 'KV partition', 6, 4, { sub: 'channel 12' }),
          node('p3', 'shard', 'KV partition', 6, 7, { sub: 'channel 40' }),
          node('rdb', 'database', 'Relational DB', 11, 4, { sub: 'profiles, friends' }),
          node('api', 'server', 'API servers', 11, 1),
        ],
        [
          edge('chat-id', 'chat', 'idgen', { bidirectional: true, active: true, label: 'next message_id' }),
          edge('chat-p1', 'chat', 'p1', { active: true, label: '(channel_id, message_id)' }),
          edge('chat-p2', 'chat', 'p2'), edge('chat-p3', 'chat', 'p3'),
          edge('api-rdb', 'api', 'rdb', { bidirectional: true }),
        ],
        [packet('chat-id'), packet('chat-p1', { delayMs: 900 }), packet('api-rdb', { delayMs: 400 })],
        ['request'],
      ),
    }),
    step({
      id: 'one-on-one',
      short: 'Follow one message',
      kind: 'technique',
      title: 'A 1-on-1 message, end to end',
      body: [
        'User A sends a message to chat server 1. Server 1 gets a message ID from the ID generator and puts the message on the **message sync queue**. The message is stored in the key-value store.',
        'If B is online, the message is forwarded to chat server 2, where B is connected, and server 2 pushes it down B’s WebSocket. If B is offline, push notification servers alert B instead.',
        'With several devices, the book has each one remember its own `cur_max_message_id` and fetch messages for its user with a higher ID, so phone and laptop catch up independently. One number per device only works if IDs are comparable across all of the user’s conversations, such as global IDs, and new messages become visible in ID order. With per-conversation sequences, keep one cursor per conversation instead.',
      ],
      whatChanged: ['+ ID generator', '+ Message sync queue', '+ Per-device cur_max_message_id'],
      facts: ['f25', 'f27', 'f28'],
      scene: scene(
        'A’s message goes from chat server 1 to the sync queue and key-value store, then to chat server 2 and down B’s WebSocket; a push notification is the offline path.',
        [
          userA({ state: 'active' }),
          chat1({ state: 'active' }),
          node('idgen', 'service', 'ID generator', 3, 6),
          node('mq', 'queue', 'Message sync queue', 6, 2, { state: 'active' }),
          node('kv', 'database', 'Key-value store', 6, 6),
          chat2({ state: 'active' }),
          userB({ state: 'active', tag: 'online' }),
          node('pn', 'service', 'Push notifications', 11, 6, { sub: 'if B is offline' }),
        ],
        [
          edge('a-cs1', 'a', 'cs1', { style: 'handshake', active: true }),
          edge('cs1-id', 'cs1', 'idgen', { bidirectional: true, active: true }),
          edge('cs1-mq', 'cs1', 'mq', { style: 'async', active: true }),
          edge('mq-kv', 'mq', 'kv', { style: 'async', active: true, label: 'store' }),
          edge('mq-cs2', 'mq', 'cs2', { style: 'async', active: true }),
          edge('cs2-b', 'cs2', 'b', { style: 'handshake', active: true, label: 'push' }),
          edge('mq-pn', 'mq', 'pn', { style: 'async' }),
        ],
        [
          packet('a-cs1', { style: 'handshake' }), packet('cs1-id', { delayMs: 900 }), packet('cs1-mq', { style: 'async', delayMs: 1800 }),
          packet('mq-kv', { style: 'async', delayMs: 2700 }), packet('mq-cs2', { style: 'async', delayMs: 2700 }), packet('cs2-b', { style: 'handshake', delayMs: 3600 }),
        ],
        ['request', 'handshake', 'async'],
      ),
    }),
    step({
      id: 'group-inbox',
      short: 'An inbox per member',
      kind: 'technique',
      title: 'Small groups: copy the message into each inbox',
      body: [
        'For a group, the book copies each message into every other member’s **message sync queue**, one inbox entry per recipient. In a group of A, B and C, a message from A goes to B’s and C’s inboxes. Each client only ever reads its own inbox, which keeps syncing simple.',
        'A copy per recipient is affordable when groups are small. WeChat does something similar and caps groups at 500. For very large groups, the book says a copy for every member is not acceptable.',
      ],
      facts: ['f29', 'f30'],
      scene: scene(
        'A message from User A in a three-person group is copied into User B’s and User C’s sync queues.',
        [
          node('a', 'mobile', 'User A', 0, 4, { state: 'active', tag: 'sends' }),
          node('chat', 'server', 'Chat server', 3, 4, { state: 'active' }),
          node('qb', 'queue', 'Inbox: B', 7, 1, { state: 'new' }),
          node('qc', 'queue', 'Inbox: C', 7, 7, { state: 'new' }),
          node('b', 'mobile', 'User B', 11, 1),
          node('c', 'client', 'User C', 11, 7),
        ],
        [
          edge('a-chat', 'a', 'chat', { style: 'handshake', active: true }),
          edge('chat-qb', 'chat', 'qb', { style: 'async', active: true, label: 'copy' }),
          edge('chat-qc', 'chat', 'qc', { style: 'async', active: true, label: 'copy' }),
          edge('qb-b', 'qb', 'b', { style: 'response', active: true }),
          edge('qc-c', 'qc', 'c', { style: 'response', active: true }),
        ],
        [packet('a-chat', { style: 'handshake' }), packet('chat-qb', { style: 'async', delayMs: 900 }), packet('chat-qc', { style: 'async', delayMs: 900 }), packet('qb-b', { style: 'response', delayMs: 1800 }), packet('qc-c', { style: 'response', delayMs: 1800 })],
        ['handshake', 'async', 'response'],
      ),
    }),
    step({
      id: 'presence',
      short: 'Heartbeat presence',
      kind: 'technique',
      title: 'Presence: heartbeats, not raw disconnects',
      body: [
        'The naive rule, “offline when the connection drops”, flickers. People often disconnect and reconnect within a short time, for example in a tunnel, and the indicator would change too often.',
        'Instead the client sends a **heartbeat** to the presence servers on a timer. After a disconnection, the user stays online as long as the next heartbeat arrives within *x* seconds of the last one received. In the book’s example the client beats every 5 seconds and is marked offline after not reconnecting within 30 seconds, a number the book chose arbitrarily. An explicit logout is a separate flow that sets the status to offline straight away.',
        'Only a real status change is announced. Presence servers use **publish-subscribe** with a channel per friend pair (see the pub/sub lesson). For large groups, one possible fix the book gives is to fetch status only when a user opens the group or refreshes the friend list.',
      ],
      metrics: [
        metric('beat', 'Heartbeat every', '5 s', ['f33'], { illustrative: true }),
        metric('timeout', 'Offline after', '30 s', ['f33'], { illustrative: true, emphasis: true }),
      ],
      whatChanged: ['+ Heartbeats to presence servers', '+ Pub/sub channel per friend pair'],
      facts: ['f31', 'f32', 'f33', 'f34', 'f35'],
      scene: scene(
        'User A’s heartbeats survive a short drop in signal, so nothing is published. Later the heartbeats stop for longer than x seconds, A becomes offline, and that change is published to the channels for friends B, C and D.',
        [
          node('a', 'mobile', 'User A', 0, 4, { state: 'active', badge: 'in a tunnel' }),
          node('pres', 'server', 'Presence servers', 4, 4, { state: 'active', sub: 'offline if no beat for x s' }),
          node('kv', 'database', 'KV store', 4, 7, { sub: 'status, last_active_at' }),
          node('ab', 'topic', 'Channel A-B', 8, 1),
          node('ac', 'topic', 'Channel A-C', 8, 4),
          node('ad', 'topic', 'Channel A-D', 8, 7),
          node('b', 'mobile', 'User B', 12, 1),
          node('c', 'client', 'User C', 12, 4),
          node('d', 'mobile', 'User D', 12, 7),
        ],
        [
          edge('a-pres', 'a', 'pres', { style: 'handshake', label: 'heartbeat', active: true }),
          edge('pres-kv', 'pres', 'kv', { style: 'async' }),
          edge('pres-ab', 'pres', 'ab', { style: 'async', label: 'offline' }), edge('pres-ac', 'pres', 'ac', { style: 'async' }), edge('pres-ad', 'pres', 'ad', { style: 'async' }),
          edge('ab-b', 'ab', 'b', { style: 'response' }), edge('ac-c', 'ac', 'c', { style: 'response' }), edge('ad-d', 'ad', 'd', { style: 'response' }),
        ],
        [
          // Short drop: one beat is lost, beats resume within x seconds, nothing is published.
          packet('a-pres', { style: 'handshake', durationMs: 700 }),
          packet('a-pres', { style: 'handshake', delayMs: 1200, durationMs: 700, dropAt: 0.5 }),
          packet('a-pres', { style: 'handshake', delayMs: 2400, durationMs: 700 }),
          // Then beats stop for longer than x seconds: offline is stored and published.
          packet('pres-kv', { style: 'async', delayMs: 5600 }),
          packet('pres-ab', { style: 'async', delayMs: 5600 }), packet('pres-ac', { style: 'async', delayMs: 5600 }), packet('pres-ad', { style: 'async', delayMs: 5600 }),
          packet('ab-b', { style: 'response', delayMs: 6500 }), packet('ac-c', { style: 'response', delayMs: 6500 }), packet('ad-d', { style: 'response', delayMs: 6500 }),
        ],
        ['handshake', 'async', 'response'],
      ),
    }),
    step({
      id: 'tradeoffs',
      short: 'What it costs',
      kind: 'tradeoff',
      title: 'What these choices cost',
      body: [
        '**WebSockets** let the server push without waiting for another poll, but each client is tied to one stateful chat server, so connection management and failover matter. If a chat server goes down, service discovery gives its clients a new one.',
        '**Per-member inboxes** keep group sync simple, but store a copy per recipient, which only works for small groups.',
        '**Heartbeats** stop the dot from flickering, because after a disconnection a user is marked offline only when no heartbeat has arrived for *x* seconds since the last one; the price is that a dropped connection is not shown as offline instantly. **Per-pair presence channels** work well for small groups and become expensive for large ones.',
      ],
      callouts: [
        callout('anti-pattern', 'Everything on one box', 'It may even fit, but a single chat server is a single point of failure. The book calls that a deal breaker beyond a first sketch.', ['f18']),
      ],
      facts: ['f12', 'f15', 'f18', 'f29', 'f30', 'f33', 'f35', 'f36'],
      scene: scene(
        'A failed chat server drops its WebSockets, and service discovery points the clients to a healthy server.',
        [
          node('u1', 'mobile', 'Clients', 0, 4, { state: 'active' }),
          node('cs1', 'server', 'Chat server 1', 5, 1, { state: 'failed', badge: 'down' }),
          node('zk', 'service', 'Service discovery', 5, 7, { state: 'active' }),
          node('cs2', 'server', 'Chat server 2', 10, 4, { state: 'new' }),
        ],
        [
          edge('u-cs1', 'u1', 'cs1', { style: 'error', broken: true, label: 'socket lost' }),
          edge('u-zk', 'u1', 'zk', { bidirectional: true, active: true, label: 'new server?' }),
          edge('u-cs2', 'u1', 'cs2', { style: 'handshake', bidirectional: true, active: true, label: 'reconnect' }),
        ],
        [packet('u-cs1', { style: 'error', dropAt: 0.5 }), packet('u-zk', { delayMs: 900 }), packet('u-cs2', { style: 'handshake', delayMs: 1800 })],
        ['request', 'handshake', 'error'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Persistent sockets, durable history, stable presence',
      body: [
        'Clients keep a WebSocket to a chat server chosen by service discovery. Logins and profiles stay on stateless HTTP API servers.',
        'Messages get a time-sortable ID, go through a sync queue into a key-value store, and are pushed to online recipients or announced by push notification. Small groups get one inbox entry per recipient. Heartbeats and pub/sub keep presence steady.',
      ],
      facts: ['f10', 'f14', 'f19', 'f25', 'f26', 'f27', 'f29', 'f33', 'f34'],
      scene: scene(
        'The full design: API servers and service discovery, chat servers with WebSockets, presence servers, push notifications and a key-value store.',
        [
          node('user', 'mobile', 'User', 0, 4, { state: 'active' }),
          node('lb', 'loadbalancer', 'Load balancer', 3, 0),
          node('api', 'server', 'API servers', 6, 0),
          node('zk', 'service', 'Service discovery', 9, 0),
          node('chat', 'server', 'Chat servers', 5, 4, { state: 'active' }),
          node('pres', 'server', 'Presence servers', 5, 8),
          node('mq', 'queue', 'Sync queues', 9, 4),
          node('kv', 'database', 'Key-value store', 12, 4),
          node('pn', 'service', 'Push notifications', 12, 8),
        ],
        [
          edge('u-lb', 'user', 'lb'), edge('lb-api', 'lb', 'api'), edge('api-zk', 'api', 'zk', { bidirectional: true }),
          edge('u-chat', 'user', 'chat', { style: 'handshake', bidirectional: true, active: true }),
          edge('u-pres', 'user', 'pres', { style: 'handshake', bidirectional: true }),
          edge('chat-mq', 'chat', 'mq', { style: 'async', active: true }),
          edge('mq-kv', 'mq', 'kv', { style: 'async', active: true }),
          edge('mq-pn', 'mq', 'pn', { style: 'async' }),
        ],
        [packet('u-chat', { style: 'handshake' }), packet('chat-mq', { style: 'async', delayMs: 900 }), packet('mq-kv', { style: 'async', delayMs: 1800 })],
        ['request', 'handshake', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'HTTP is client-initiated, so the server needs a way to push a message to the receiver as soon as it arrives.',
      'Chat history is huge, read mostly when recent, and needs a strict per-conversation order.',
    ],
    when: [
      'Use WebSockets when the server must push updates to clients with low latency, as in chat.',
      'Use per-recipient inboxes for small groups, where one inbox entry per recipient is cheap.',
    ],
    whenNot: [
      'You do not need WebSockets for sign-up, login or profile features; plain HTTP request and response is enough for them.',
      'Do not copy each message into every member’s inbox for very large groups, or push every presence change to large groups.',
    ],
    how: [
      'Log in over HTTP, let service discovery pick a chat server, then hold a WebSocket to it.',
      'Give each message a unique, time-sortable ID, pass it through a sync queue, store it in a key-value store, and forward it or send a push notification. Keep a sync cursor that matches your IDs: one per device for global IDs, one per conversation for local ones.',
      'Track presence with periodic heartbeats and fan status changes out over pub/sub channels.',
    ],
    tradeoffs: [
      'Persistent connections make chat servers stateful, so connection management and failover need care; service discovery hands clients a new server when one fails.',
      'Inbox copies trade storage for simple sync and stop scaling as groups grow.',
      'A heartbeat timeout smooths flicker but delays showing that someone left.',
    ],
    facts: ['f6', 'f10', 'f12', 'f13', 'f15', 'f21', 'f25', 'f26', 'f27', 'f28', 'f29', 'f30', 'f33', 'f34', 'f35', 'f36'],
  },
  quiz: [
    {
      q: 'In a naive long-polling setup with round-robin load balancing and no forwarding between servers, why can a message fail to reach the receiver?',
      options: [
        'Long polling cannot carry text',
        'The server that receives the message may not be the one holding the receiver’s open request',
        'Firewalls block long polling',
        'The message ID is not unique',
      ],
      answer: 1,
      explain: 'HTTP servers are usually stateless, so round robin can put the sender and receiver on different servers. Without forwarding or a shared inbox, the server that got the message cannot deliver it.',
      facts: ['f9'],
    },
    {
      q: 'Why does the book order messages by message_id instead of created_at?',
      options: [
        'created_at takes more storage',
        'Two messages can be created at the same time',
        'Key-value stores cannot store timestamps',
        'message_id is encrypted',
      ],
      answer: 1,
      explain: 'Timestamps can tie, so a unique, time-sortable message_id decides the order.',
      facts: ['f23', 'f25'],
    },
    {
      q: 'A user’s phone loses signal for a few seconds in a tunnel (an illustrative case) and then reconnects. With the book’s heartbeat example, what does their friend see?',
      options: [
        'Offline, then online again',
        'Still online, because heartbeats resume within 30 seconds of the last one received',
        'A push notification',
        'Nothing changes because presence is never tracked',
      ],
      answer: 1,
      explain: 'After a disconnection, the user is marked offline only if no heartbeat arrives within x seconds of the last one (30 in the example). Here heartbeats resume in time, so the status never changes and nothing is published.',
      facts: ['f32', 'f33'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Chat apps differ: one-on-one apps such as Facebook Messenger, WeChat and WhatsApp, office apps focused on group chat such as Slack, and game chat apps such as Discord focused on large groups and low voice latency, so it is vital to agree on the type of chat app first.", cite: "SDI1 pp.178–179" },
    { id: 'f2', claim: "In the book's interview scenario the app supports 1-on-1 and group chat on mobile and web, 50 million DAU, groups of at most 100 people, an online indicator, text-only messages under 100,000 characters, chat history stored forever, and no end-to-end encryption for now.", cite: "SDI1 p.179" },
    { id: 'f3', claim: "The book's design emphasizes one-on-one chat with low delivery latency, small group chat (max 100 people), online presence, multiple-device support and push notifications.", cite: "SDI1 p.179" },
    { id: 'f4', claim: "Clients do not talk to each other directly; each connects to a chat service that receives messages, finds the right recipients and relays the message, and holds messages on the server for a recipient who is not online.", cite: "SDI1 p.180" },
    { id: 'f5', claim: "On the sender side, a client can open an HTTP connection to send a message; the keep-alive header lets it keep a persistent connection and reduces TCP handshakes, and many popular chat apps such as Facebook used HTTP to send messages initially.", cite: "SDI1 p.180" },
    { id: 'f6', claim: "The receiver side is harder because HTTP is client-initiated, so it is not trivial for the server to send messages; techniques used to simulate server-initiated connections include polling, long polling and WebSocket.", cite: "SDI1 p.180" },
    { id: 'f7', claim: "With polling, the client periodically asks the server whether there are new messages; depending on the frequency it could be costly, using server resources to answer a question whose answer is no most of the time.", cite: "SDI1 p.180" },
    { id: 'f8', claim: "In long polling, the client holds the connection open until new messages are available or a timeout is reached, then immediately sends another request.", cite: "SDI1 p.182" },
    { id: 'f9', claim: "Long polling's drawbacks: sender and receiver may not be connected to the same chat server, because HTTP servers are usually stateless and with round-robin load balancing the server that receives a message might not hold the receiver's long-poll connection; a server has no good way to tell if a client disconnected; and it is inefficient for users who do not chat much, who still reconnect periodically after timeouts.", cite: "SDI1 p.182" },
    { id: 'f10', claim: "WebSocket is the most common solution for sending asynchronous updates from server to client: the client initiates it, it is bi-directional and persistent, and it starts as an HTTP connection that is upgraded through a handshake.", cite: "SDI1 pp.182–183" },
    { id: 'f11', claim: "The book says WebSocket connections generally work even if a firewall is in place, because they use port 80 or 443, the same ports as HTTP and HTTPS.", cite: "SDI1 p.183" },
    { id: 'f12', claim: "Using WebSocket for both sending and receiving simplifies the design and the client and server implementation; because the connections are persistent, efficient connection management is critical on the server side.", cite: "SDI1 p.183" },
    { id: 'f13', claim: "Not everything has to be WebSocket: most features of a chat app, such as sign-up, login and user profile, can use traditional request/response over HTTP.", cite: "SDI1 p.184" },
    { id: 'f14', claim: "The book splits the chat system into stateless services (login, sign-up, profile, behind a load balancer), stateful services, and third-party integration.", cite: "SDI1 p.184" },
    { id: 'f15', claim: "The chat service is the only stateful service, because each client keeps a persistent network connection to one chat server and normally does not switch servers while that server is available; service discovery gives the client a list of chat-server host names and coordinates with the chat service to avoid overloading servers.", cite: "SDI1 p.185" },
    { id: 'f16', claim: "Push notification is the most important third-party integration for a chat app, because it informs users of new messages even when the app is not running.", cite: "SDI1 p.185" },
    { id: 'f17', claim: "The book estimates that at 1M concurrent users, with a very rough 10K of memory per connection, about 10GB of memory would hold all connections on one box; it says the number of concurrent connections a server can handle will most likely be the limiting factor.", cite: "SDI1 p.185" },
    { id: 'f18', claim: "The book says a single-server chat design is a deal breaker, mainly because of the single point of failure, though it is fine to start with a single-server design as long as the interviewer knows it is a starting point.", cite: "SDI1 p.185" },
    { id: 'f19', claim: "In the adjusted design, chat servers handle sending and receiving messages, presence servers manage online/offline status, API servers handle login, sign-up and profile changes, notification servers send push notifications, and a key-value store holds chat history so a user who comes online can see previous messages.", cite: "SDI1 p.186" },
    { id: 'f20', claim: "Generic data such as profiles, settings and friend lists is stored in relational databases with replication and sharding; chat history is the data unique to chat systems.", cite: "SDI1 p.187" },
    { id: 'f21', claim: "Chat history's access pattern: the volume is enormous (a cited study says Facebook Messenger and WhatsApp process 60 billion messages a day), recent chats are accessed most often, features such as search and jumping to a message need random access, and the read-to-write ratio is about 1:1 for 1-on-1 chat apps.", cite: "SDI1 p.187" },
    { id: 'f22', claim: "The book recommends key-value stores for chat history because they scale horizontally easily and give very low access latency, relational databases do not handle the long tail of data well as indexes grow large, and proven chat apps use them: Facebook Messenger uses HBase and Discord uses Cassandra.", cite: "SDI1 p.187" },
    { id: 'f23', claim: "In the 1-on-1 message table the primary key is message_id, which decides message order; created_at cannot be relied on because two messages can be created at the same time.", cite: "SDI1 p.187" },
    { id: 'f24', claim: "In the group message table the composite primary key is (channel_id, message_id), and channel_id is the partition key because all queries in a group chat operate within one channel.", cite: "SDI1 p.188" },
    { id: 'f25', claim: "message_id must be unique and sortable by time; NoSQL databases usually do not provide auto_increment, so options are a global 64-bit generator like Snowflake or a local sequence number generator unique within one channel, which is enough to order messages within a conversation and is easier to implement.", cite: "SDI1 p.189" },
    { id: 'f26', claim: "Service discovery recommends the best chat server for a client based on criteria such as geographical location and server capacity; Apache ZooKeeper is a popular open-source solution for it, registering all available chat servers and picking one based on predefined criteria. After login, service discovery finds the best chat server (server 2 in the book's example), and the client then connects to it over WebSocket.", cite: "SDI1 p.190" },
    { id: 'f27', claim: "In the 1-on-1 flow, User A's chat server obtains a message ID from an ID generator and sends the message to the message sync queue; the message is stored in a key-value store; if User B is online it is forwarded to the chat server B is connected to, which pushes it over B's WebSocket; if B is offline, push notification servers send a notification.", cite: "SDI1 p.191" },
    { id: 'f28', claim: "For multiple devices, each device keeps a cur_max_message_id; new messages for a device are those whose recipient is the logged-in user and whose ID in the key-value store is larger than that device's cur_max_message_id.", cite: "SDI1 p.192" },
    { id: 'f29', claim: "In the book's small group chat flow, a sender's message is copied into each recipient's message sync queue (in a three-member group, one for User B and one for User C), which acts as that recipient's inbox; this simplifies sync because each client checks only its own inbox, and storing a copy per recipient is not too expensive when the group is small.", cite: "SDI1 p.193" },
    { id: 'f30', claim: "WeChat uses a similar per-recipient approach and limits groups to 500 members; the book says storing a copy for each member is not acceptable for groups with a lot of users.", cite: "SDI1 p.193" },
    { id: 'f31', claim: "Presence servers manage online status and talk to clients over WebSocket; after login the user's online status and last_active_at timestamp are saved in the key-value store, and on logout the status is changed to offline.", cite: "SDI1 pp.194–195" },
    { id: 'f32', claim: "Marking a user offline on every disconnect is a naive approach with a major flaw: users often disconnect and reconnect within a short time, for example in a tunnel, so the indicator would change too often and give a poor user experience.", cite: "SDI1 p.195" },
    { id: 'f33', claim: "With a heartbeat, an online client periodically sends an event to presence servers, and the user counts as online if one arrives within x seconds; in the book's example the client sends a heartbeat every 5 seconds and is marked offline after not reconnecting within x = 30 seconds, a number the book says was chosen arbitrarily.", cite: "SDI1 p.195" },
    { id: 'f34', claim: "Presence servers fan out status changes with publish-subscribe, keeping a channel per friend pair; when User A's status changes it is published to channels A-B, A-C and A-D, which B, C and D subscribe to.", cite: "SDI1 p.196" },
    { id: 'f35', claim: "The per-pair presence fanout is effective for small groups, but for large groups it is expensive: a 100,000-member group would generate 100,000 events per status change, so a possible fix is to fetch online status only when a user enters a group or refreshes the friend list.", cite: "SDI1 p.197" },
    { id: 'f36', claim: "A chat server can hold hundreds of thousands of persistent connections or more; if it goes offline, service discovery (ZooKeeper) provides a new chat server for clients to connect to, and retry and queueing are common techniques for resending messages.", cite: "SDI1 p.198" },
  ],
}

export default lesson
