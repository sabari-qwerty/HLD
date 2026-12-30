import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

const userA: DNode = { id: 'userA', kind: 'client', label: 'User A', x: 1, y: 2, state: 'active' }
const userB: DNode = { id: 'userB', kind: 'client', label: 'User B', x: 1, y: 6, state: 'idle' }
const lb: DNode = { id: 'lb', kind: 'loadbalancer', label: 'Load balancer', x: 4, y: 4, state: 'active' }
const s1: DNode = { id: 's1', kind: 'server', label: 'Server 1', x: 7, y: 1, state: 'idle' }
const s2: DNode = { id: 's2', kind: 'server', label: 'Server 2', x: 7, y: 4, state: 'idle' }
const s3: DNode = { id: 's3', kind: 'server', label: 'Server 3', x: 7, y: 7, state: 'idle' }
const store: DNode = { id: 'store', kind: 'database', label: 'Session store', sub: 'shared', x: 11, y: 4, state: 'new' }

function edge(id: string, from: string, to: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edge: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 18,
  slug: 'stateless-services-session-storage',
  title: 'Stateless services & session storage',
  summary: 'Move session data out of the web servers so any server can handle any request, and see what that costs.',
  level: 'Beginner',
  minutes: 10,
  prereqs: ['vertical-vs-horizontal-scaling', 'load-balancing'],
  learn: [
    'Tell a stateful server from a stateless one',
    'Explain why in-server sessions break scaling',
    'Weigh sticky sessions against a shared store',
    'Follow a session cookie through a request',
    'Name the costs of a shared session store',
  ],
  steps: [
    {
      id: 'login', short: 'Log in once', kind: 'problem', title: 'A login has to be remembered',
      body: [
        'HTTP is stateless. Each request arrives on its own, so the app needs a way to link a request to the login that came before it.',
        'One approach is a **session**, an object with an ID. Server 1 creates User A\'s session on their first request and records who they are after a successful login.',
      ],
      facts: ['f8', 'f10'],
      callouts: [], whatChanged: ['Server 1 holds a session for User A.'], metrics: [],
      scene: {
        nodes: [userA, lb, { ...s1, state: 'active', badge: 'session A' }],
        edges: [edge('a-lb', 'userA', 'lb', { label: 'POST /login' }), edge('lb-s1', 'lb', 's1')],
        packets: [packet('a-lb', 'request'), packet('lb-s1', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'User A\'s first request reaches Server 1 through the load balancer. Server 1 creates the session and records their identity after login.',
      },
    },
    {
      id: 'keep-in-memory', short: 'Keep it in memory', kind: 'naive', title: 'Keep each session on the server that made it',
      body: [
        'The first idea: each server keeps its own sessions in memory. That makes it a **stateful** server. It remembers client data from one request to the next.',
        'With three servers, User A\'s session sits on Server 1 and User B\'s on Server 2. Nothing is shared.',
      ],
      facts: ['f1', 'f2'],
      callouts: [], whatChanged: ['Each server has its own private sessions.'], metrics: [],
      scene: {
        nodes: [userA, { ...userB, state: 'active' }, lb, { ...s1, badge: 'session A' }, { ...s2, badge: 'session B' }, s3],
        edges: [edge('lb-s1', 'lb', 's1', { active: false }), edge('lb-s2', 'lb', 's2', { active: false }), edge('lb-s3', 'lb', 's3', { active: false })],
        packets: [],
        legend: ['request'],
        caption: 'Three web servers behind a load balancer. Server 1 holds session A and Server 2 holds session B.',
      },
    },
    {
      id: 'wrong-server', short: 'Wrong server', kind: 'break', title: 'The next request lands somewhere else',
      body: [
        'User A clicks again. The load balancer sends this request to Server 2. Server 2 has no session for User A, so authentication fails.',
        'For this design to work, **every** request from a client must reach the same server.',
      ],
      facts: ['f2', 'f3'],
      callouts: [], whatChanged: ['A request for User A reaches Server 2 and is rejected.'], metrics: [],
      scene: {
        nodes: [userA, lb, { ...s1, badge: 'session A' }, { ...s2, state: 'failed', badge: 'no session A' }, s3],
        edges: [edge('a-lb', 'userA', 'lb', { label: 'GET /profile' }), edge('lb-s2', 'lb', 's2'), edge('s2-a', 's2', 'userA', { style: 'error', label: 'not logged in' })],
        packets: [packet('a-lb', 'request'), packet('lb-s2', 'request', { delayMs: 900 }), packet('s2-a', 'error', { delayMs: 1800 })],
        legend: ['request', 'error'],
        caption: 'User A\'s request goes to Server 2, which has no session for them and returns an error.',
      },
    },
    {
      id: 'sticky', short: 'Sticky sessions', kind: 'naive', title: 'Pin each user to one server',
      body: [
        'Most load balancers can do **sticky sessions**. The balancer can identify User A\'s session from a cookie and map it to Server 1.',
        'This works, and it lets a server keep session data in memory instead of fetching it each time.',
      ],
      facts: ['f4', 'f13'],
      callouts: [], whatChanged: ['The load balancer pins User A to Server 1.'], metrics: [],
      scene: {
        nodes: [userA, { ...lb, badge: 'A → Server 1' }, { ...s1, state: 'active', badge: 'session A' }, s2, s3],
        edges: [edge('a-lb', 'userA', 'lb', { label: 'cookie' }), edge('lb-s1', 'lb', 's1')],
        packets: [packet('a-lb', 'request', { count: 2 }), packet('lb-s1', 'request', { delayMs: 900, count: 2 })],
        legend: ['request'],
        caption: 'The load balancer reads User A\'s cookie and sends these requests to Server 1.',
      },
    },
    {
      id: 'sticky-breaks', short: 'When pins fail', kind: 'break', title: 'Pinned users are stuck with their server',
      body: [
        'Now Server 1 crashes. Sessions kept in memory are lost when a server restarts, so every user pinned there must log in again.',
        'Pinning also makes adding or removing servers harder. And some sessions cost far more than others, so one server can become a hotspot.',
      ],
      facts: ['f4', 'f14', 'f16'],
      callouts: [{ kind: 'warning', body: 'Sticky sessions add overhead to the load balancer and make server failures harder to handle.', facts: ['f4'] }],
      whatChanged: ['Server 1 fails and takes session A with it.'], metrics: [],
      scene: {
        nodes: [userA, lb, { ...s1, state: 'failed', badge: 'session A lost' }, s2, s3],
        edges: [edge('a-lb', 'userA', 'lb'), edge('lb-s1', 'lb', 's1', { style: 'error', broken: true })],
        packets: [packet('a-lb', 'request'), packet('lb-s1', 'request', { delayMs: 900, dropAt: 0.6 })],
        legend: ['request', 'error'],
        caption: 'Server 1 is down. The request for User A cannot reach it, and the session it held is gone.',
      },
    },
    {
      id: 'shared-store', short: 'Move state out', kind: 'technique', title: 'Keep sessions in a shared store',
      body: [
        'Take the state out of the web tier. Store session data in a shared data store, such as a relational database or a NoSQL store, that every web server can read.',
        'Now the servers are **stateless**. Any server can take User A\'s request, because it fetches the session from the store.',
      ],
      facts: ['f5', 'f6'],
      callouts: [{ kind: 'key-idea', body: 'A stateless server keeps no client state between requests. The state still exists, it just lives somewhere shared.', facts: ['f1', 'f6'] }],
      whatChanged: ['+ Shared session store', 'Servers no longer hold sessions.'], metrics: [],
      scene: {
        nodes: [userA, lb, s1, { ...s2, state: 'active' }, s3, { ...store, badge: 'session A, session B' }],
        edges: [
          edge('a-lb', 'userA', 'lb'), edge('lb-s2', 'lb', 's2'),
          edge('s1-store', 's1', 'store', { active: false }), edge('s2-store', 's2', 'store', { label: 'load session A' }), edge('s3-store', 's3', 'store', { active: false }),
        ],
        packets: [packet('a-lb', 'request'), packet('lb-s2', 'request', { delayMs: 900 }), packet('s2-store', 'request', { delayMs: 1800 }), packet('s2-store', 'response', { reverse: true, delayMs: 2700 })],
        legend: ['request', 'response'],
        caption: 'Server 2 handles User A by loading session A from the shared session store.',
      },
    },
    {
      id: 'cookie', short: 'Follow the cookie', kind: 'technique', title: 'The cookie carries only the ID',
      body: [
        'On the first request, the app creates a session object with a hard-to-guess ID, such as a cryptographically strong random number, and saves it in the store.',
        'The ID goes back in a cookie. The browser sends it with every later request, and whichever server gets the request looks the session up by that ID.',
        'The session holds the user\'s ID and roles, so the server can decide whether to allow the request.',
      ],
      facts: ['f6', 'f8', 'f9', 'f10'],
      callouts: [], whatChanged: ['The client stores a session ID cookie; the store holds the session object.'], metrics: [],
      scene: {
        nodes: [{ ...userA, badge: 'cookie: session ID' }, lb, s1, s2, { ...s3, state: 'active' }, { ...store, badge: 'ID → user, roles' }],
        edges: [edge('a-lb', 'userA', 'lb', { label: 'cookie' }), edge('lb-s3', 'lb', 's3'), edge('s3-store', 's3', 'store', { label: 'look up ID' })],
        packets: [packet('a-lb', 'request'), packet('lb-s3', 'request', { delayMs: 900 }), packet('s3-store', 'request', { delayMs: 1800 }), packet('s3-store', 'response', { reverse: true, delayMs: 2700 })],
        legend: ['request', 'response'],
        caption: 'User A\'s cookie carries a session ID. Server 3 uses it to fetch the user and roles from the store.',
      },
    },
    {
      id: 'scale-out', short: 'Add servers freely', kind: 'technique', title: 'Scaling out becomes easy',
      body: [
        'Because the state lives in dedicated services, you can add web servers behind the load balancer whenever load grows. If one fails, the others carry on.',
        'Scaling a stateless app takes little effort, as long as what it depends on can scale too.',
      ],
      facts: ['f6', 'f7', 'f11', 'f12'],
      callouts: [], whatChanged: ['Server 1 is down, yet every user keeps their session.'], metrics: [],
      scene: {
        nodes: [userA, { ...userB, state: 'active' }, lb, { ...s1, state: 'failed' }, { ...s2, state: 'active' }, { ...s3, state: 'active' }, store],
        edges: [
          edge('a-lb', 'userA', 'lb'), edge('b-lb', 'userB', 'lb'),
          edge('lb-s1', 'lb', 's1', { style: 'error', broken: true, active: false }), edge('lb-s2', 'lb', 's2'), edge('lb-s3', 'lb', 's3'),
          edge('s2-store', 's2', 'store'), edge('s3-store', 's3', 'store'),
        ],
        packets: [packet('a-lb', 'request'), packet('b-lb', 'request', { delayMs: 300 }), packet('lb-s2', 'request', { delayMs: 900 }), packet('lb-s3', 'request', { delayMs: 1200 })],
        legend: ['request', 'error'],
        caption: 'Server 1 has failed. The load balancer sends both users to Servers 2 and 3, which read sessions from the shared store.',
      },
    },
    {
      id: 'costs', short: 'What it costs', kind: 'tradeoff', title: 'The state moved; it did not disappear',
      body: [
        'A request that needs session data makes a network call to the shared store in this design. An external cache is slower to reach than memory on the same server.',
        'The store is now the stateful part, and stateful services are the hard ones to scale. An external cache such as Redis can grow by partitioning and replicating.',
        'If the only copy of a session is in a cache server\'s volatile memory, restarting that cache server loses the session. Keep data you cannot lose in a persistent store.',
      ],
      facts: ['f6', 'f12', 'f16', 'f17', 'f18'],
      callouts: [{ kind: 'good-to-know', title: 'Choosing the store', body: 'One source suggests a database or NoSQL store for sessions; another allows an in-memory cache or an external data store.', facts: ['f5', 'f8'] }],
      whatChanged: ['The session store becomes the part that must scale and survive failures.'], metrics: [],
      scene: {
        nodes: [lb, s1, s2, s3, { ...store, state: 'slow', badge: 'network hop per session lookup' }],
        edges: [edge('s1-store', 's1', 'store'), edge('s2-store', 's2', 'store'), edge('s3-store', 's3', 'store')],
        packets: [packet('s1-store', 'request'), packet('s2-store', 'request', { delayMs: 300 }), packet('s3-store', 'request', { delayMs: 600 })],
        legend: ['request'],
        caption: 'All three servers call the shared session store, which now carries the load and the state.',
      },
    },
    {
      id: 'rate-limiter', short: 'Same idea elsewhere', kind: 'case', title: 'Shared counters for a rate limiter',
      body: [
        'A rate limiter also needs per-client state. If each limiter counts independently, a request can reach a limiter that lacks the client\'s earlier requests.',
        'Pinning clients with sticky sessions is not advisable here either. A centralized store such as Redis holds the counters for every limiter.',
      ],
      facts: ['f15'],
      callouts: [], whatChanged: ['+ Central counter store for the rate limiters'], metrics: [],
      scene: {
        nodes: [
          userA,
          { id: 'rl1', kind: 'gateway', label: 'Rate limiter 1', x: 5, y: 2, state: 'active' },
          { id: 'rl2', kind: 'gateway', label: 'Rate limiter 2', x: 5, y: 6, state: 'active' },
          { id: 'redis', kind: 'cache', label: 'Redis', sub: 'shared counters', x: 10, y: 4, state: 'new' },
        ],
        edges: [
          edge('a-rl1', 'userA', 'rl1'), edge('a-rl2', 'userA', 'rl2'),
          edge('rl1-redis', 'rl1', 'redis', { label: 'count' }), edge('rl2-redis', 'rl2', 'redis', { label: 'count' }),
        ],
        packets: [packet('a-rl1', 'request'), packet('a-rl2', 'request', { delayMs: 450 }), packet('rl1-redis', 'request', { delayMs: 900 }), packet('rl2-redis', 'request', { delayMs: 1350 })],
        legend: ['request'],
        caption: 'One client\'s requests hit two rate limiters, and both update the same counter in Redis.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Push state to a place built for it',
      body: [
        'Sessions kept in server memory tie each user to one server. Sticky sessions make that work, but they make failures and resizing harder.',
        'Move the state into a shared store and the web tier becomes stateless: any server can serve any request, and scaling out is mostly adding servers. The price is a network hop and a store that must scale and stay up.',
      ],
      facts: ['f3', 'f4', 'f6', 'f7', 'f11', 'f12', 'f17'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [userA, userB, lb, s1, s2, s3, store],
        edges: [
          edge('a-lb', 'userA', 'lb'), edge('b-lb', 'userB', 'lb'),
          edge('lb-s1', 'lb', 's1'), edge('lb-s2', 'lb', 's2'), edge('lb-s3', 'lb', 's3'),
          edge('s1-store', 's1', 'store'), edge('s2-store', 's2', 'store'), edge('s3-store', 's3', 'store'),
        ],
        packets: [packet('a-lb', 'request'), packet('b-lb', 'request', { delayMs: 450 })],
        legend: ['request'],
        caption: 'In this illustrative layout, two users reach three stateless servers that all read sessions from one shared store.',
      },
    },
  ],
  wwh: {
    why: [
      'If sessions live in one server\'s memory, a request routed to any other server fails, so every user must be pinned.',
      'A stateless web tier lets any server take any request, which the book calls simpler, more robust and more scalable.',
    ],
    when: [
      'Use it when you need to scale the web tier horizontally behind a load balancer.',
      'Use it for any per-client state that many instances must agree on, such as rate-limit counters.',
    ],
    whenNot: [
      'Sticky sessions can be a deliberate choice when servers should cache session data in memory, but expect hotspots and harder failover.',
    ],
    how: [
      'Create a session with a strong random ID on the first request and save it in a shared store. Record the user\'s ID and roles after a successful login.',
      'Return the ID in a cookie and use it to look up the session when a request needs it.',
      'Keep the web servers free of client state so you can add or remove them at will.',
    ],
    tradeoffs: [
      'Each session lookup pays for a network call to the shared store.',
      'The store is now the stateful component, so it must scale (partitioning, replication) and must not lose data you need.',
    ],
    facts: ['f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12', 'f13', 'f14', 'f15', 'f16', 'f17', 'f18'],
  },
  quiz: [
    {
      q: 'User A\'s session is in Server 1\'s memory. The load balancer sends their next request to Server 2. What happens?',
      options: ['Server 2 copies the session from Server 1', 'Authentication fails on Server 2', 'The load balancer replays the login'],
      answer: 1,
      explain: 'Server 2 has no session data for User A, so it cannot authenticate the request.',
      facts: ['f2'],
    },
    {
      q: 'Which is a drawback of sticky sessions?',
      options: ['They make adding or removing servers harder', 'They stop cookies from working', 'They force all sessions into a database'],
      answer: 0,
      explain: 'Pinning users to servers adds overhead and makes resizing the pool and handling server failures harder.',
      facts: ['f4'],
    },
    {
      q: 'In the shared session-store design shown here, what does the session cookie carry?',
      options: ['The whole session with roles', 'The ID of a session kept on the server side', 'The address of the server that owns the session'],
      answer: 1,
      explain: 'The cookie holds the session ID; any server uses it to look up the session object in the store.',
      facts: ['f6', 'f8', 'f9'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A stateful server remembers client data from one request to the next, while a stateless server keeps no state information.", cite: "SDI1 p.20" },
    { id: 'f2', claim: "When a user's session data lives on Server 1, a request routed to Server 2 fails authentication because Server 2 lacks that session data.", cite: "SDI1 p.20" },
    { id: 'f3', claim: "When a session exists only on one web server, requests that need that session must reach that server.", cite: "SDI1 p.20" },
    { id: 'f4', claim: "Sticky sessions in a load balancer can pin a client to one server, but they add overhead, make adding or removing servers harder, and make server failures harder to handle.", cite: "SDI1 p.20" },
    { id: 'f5', claim: "To scale the web tier horizontally, move session state out of the web servers. The book recommends shared persistent storage, such as a relational or NoSQL database, that every web server can read.", cite: "SDI1 p.20" },
    { id: 'f6', claim: "In a stateless architecture, any web server can take a user's request because the servers fetch state from a shared data store.", cite: "SDI1 p.21" },
    { id: 'f7', claim: "The book calls a stateless system simpler, more robust and more scalable than a stateful one.", cite: "SDI1 p.21" },
    { id: 'f8', claim: "Because HTTP is stateless, an application that uses sessions creates a session object with an ID, such as a cryptographically strong random number, and keeps it in an in-memory cache or an external data store.", cite: "UDS p.223" },
    { id: 'f9', claim: "The session ID goes back to the client in an HTTP cookie, the client includes it in later requests, and the application uses it to look up the session object.", cite: "UDS p.223" },
    { id: 'f10', claim: "After a successful login, the principal's ID and roles are stored in the session object and later read to decide whether to allow a request.", cite: "UDS p.223" },
    { id: 'f11', claim: "An application can be scaled out by adding servers behind a load balancer because its state has been pushed to dedicated services such as the database and a managed file store.", cite: "UDS p.187" },
    { id: 'f12', claim: "Scaling out a stateless application takes little effort if its dependencies can also scale, while scaling a stateful service is harder because it must replicate state and coordinate.", cite: "UDS p.187" },
    { id: 'f13', claim: "An L7 load balancer can use a cookie to map a session to one backend with consistent hashing, which lets servers cache session data in memory instead of fetching it on every request.", cite: "UDS pp.196–197" },
    { id: 'f14', claim: "Sticky sessions can create hotspots, because some sessions cost much more to handle than others.", cite: "UDS p.197" },
    { id: 'f15', claim: "When rate limiters keep independent state, a request can reach a limiter that lacks the client's data. The book recommends centralized storage such as Redis because sticky sessions are neither scalable nor flexible here.", cite: "SDI1 p.67" },
    { id: 'f16', claim: "Data in a cache server's memory is lost if the server restarts, so important data should be kept in persistent data stores.", cite: "SDI1 p.15" },
    { id: 'f17', claim: "Reaching an external cache needs a network call, so its latency is higher than a local cache's.", cite: "UDS p.213" },
    { id: 'f18', claim: "An external cache such as Redis can grow its throughput and size with partitioning and replication.", cite: "UDS p.212" },
  ],
}

export default lesson
