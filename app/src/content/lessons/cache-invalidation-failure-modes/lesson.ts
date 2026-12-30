import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

const users: DNode = { id: 'users', kind: 'user', label: 'Shoppers', x: 1, y: 4, state: 'active' }
const app: DNode = { id: 'app', kind: 'server', label: 'Product API', x: 4, y: 4, state: 'active' }
const cache: DNode = { id: 'cache', kind: 'cache', label: 'Cache', x: 8, y: 1, state: 'idle' }
const db: DNode = { id: 'db', kind: 'database', label: 'Product DB', sub: 'origin', x: 11, y: 5, state: 'idle' }

function edge(id: string, from: string, to: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edge: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 20,
  slug: 'cache-invalidation-failure-modes',
  title: 'Cache invalidation & failure modes: stampede/thundering herd, hot keys, penetration, avalanche',
  summary: 'Keep cached data fresh, reduce stampedes, spread hot-key writes, and protect the origin during cache outages.',
  level: 'Intermediate',
  minutes: 14,
  prereqs: ['caching-patterns'],
  learn: [
    'Compare TTL and event-based invalidation',
    'Explain a cache stampede and how to stop it',
    'Split a hot key across sub-keys',
    'Filter lookups for keys that do not exist',
    'Survive a cache outage or a cold start',
  ],
  steps: [
    {
      id: 'stale-price', short: 'A stale price', kind: 'problem', title: 'The database changed; the cache did not',
      body: [
        'An admin lowers a price. The database now holds the new price, but the cache still holds the old one.',
        'The write to the database and the write to the cache are not one transaction, so for a while they disagree.',
      ],
      facts: ['f6'],
      callouts: [], whatChanged: ['The database and the cache hold different prices.'], metrics: [],
      scene: {
        nodes: [users, app, { ...cache, state: 'failed', badge: 'old price' }, { ...db, badge: 'new price', state: 'active' }],
        edges: [edge('u-app', 'users', 'app'), edge('app-cache', 'app', 'cache', { label: 'hit (stale)' })],
        packets: [packet('u-app', 'request'), packet('app-cache', 'request', { delayMs: 900 }), packet('app-cache', 'response', { reverse: true, delayMs: 1800 })],
        legend: ['request', 'response'],
        caption: 'The database has the new price, but the API answers from a cache entry that still holds the old one.',
      },
    },
    {
      id: 'ttl-only', short: 'Just add a TTL', kind: 'naive', title: 'Let entries expire on a timer',
      body: [
        'The first fix: give every entry a TTL. Exact invalidation is very hard; a cached query result would need clearing whenever any record it touched changes.',
        'A TTL is simple, but blunt. With a five-minute TTL, a change one second after a fetch stays invisible for the remaining four minutes and 59 seconds.',
      ],
      facts: ['f1', 'f2'],
      callouts: [], whatChanged: ['Every entry gets a TTL.'],
      metrics: [{ id: 'ttl', label: 'TTL', value: '5 min', illustrative: false, facts: ['f2'] }],
      scene: {
        nodes: [users, app, { ...cache, badge: 'TTL 5 min' }, { ...db, badge: 'changed 1 s after fetch' }],
        edges: [edge('u-app', 'users', 'app'), edge('app-cache', 'app', 'cache', { label: 'stale until expiry' })],
        packets: [packet('u-app', 'request'), packet('app-cache', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'The entry keeps serving the old price until its five-minute TTL runs out.',
      },
    },
    {
      id: 'notify', short: 'Invalidate on change', kind: 'technique', title: 'Tell the cache when data changes',
      body: [
        'With **notification-based invalidation**, the origin publishes an event, such as "price changed", and the subscriber invalidates that entry. The stale window includes the time to send and process the event.',
        'The origin must emit events and subscribers must handle them. A broker can carry the events. If events stop, send a heartbeat so subscribers can tell "nothing changed" from "the pipe is broken".',
      ],
      facts: ['f3', 'f4', 'f5'],
      callouts: [], whatChanged: ['+ Change events from the origin to the cache'], metrics: [],
      scene: {
        nodes: [users, app, { ...cache, state: 'active', badge: 'entry dropped' }, db, { id: 'broker', kind: 'topic', label: 'Change events', x: 11, y: 1, state: 'new' }],
        edges: [edge('db-broker', 'db', 'broker', { style: 'async', label: 'price changed' }), edge('broker-cache', 'broker', 'cache', { style: 'async', label: 'invalidate' })],
        packets: [packet('db-broker', 'async'), packet('broker-cache', 'async', { delayMs: 900 })],
        legend: ['async'],
        caption: 'The database publishes a change event, and the cache drops the stale entry when it arrives.',
      },
    },
    {
      id: 'stampede', short: 'Stampede', kind: 'break', title: 'One expiry, many rebuilds',
      body: [
        'Now a very popular entry expires. Every request that arrives before it is rebuilt misses, and each one recomputes it at the same time.',
        'If a rebuild takes 3 seconds and the page gets 10 requests a second, 30 processes rebuild it at once. They can exhaust the database, time out, and never re-cache the entry. That is a **cache stampede**, a form of the thundering herd problem.',
      ],
      facts: ['f7', 'f8', 'f9', 'f16'],
      callouts: [], whatChanged: ['A hot entry expires and every request goes to the database.'],
      metrics: [{ id: 'rebuilds', label: 'Parallel rebuilds', value: '30', illustrative: false, facts: ['f9'] }],
      scene: {
        nodes: [users, { ...app, state: 'slow' }, { ...cache, state: 'failed', badge: 'expired' }, { ...db, state: 'failed', badge: 'overloaded' }],
        edges: [edge('u-app', 'users', 'app'), edge('app-cache', 'app', 'cache', { style: 'error', label: 'miss' }), edge('app-db', 'app', 'db', { label: 'rebuild ×30' })],
        packets: [packet('u-app', 'request', { count: 4 }), packet('app-cache', 'error', { delayMs: 600, count: 3 }), packet('app-db', 'request', { delayMs: 900, count: 5, dropAt: 0.8 })],
        legend: ['request', 'error'],
        caption: 'A popular entry has expired. Many requests miss at once and all hit the database, which falls over.',
      },
    },
    {
      id: 'one-rebuild', short: 'One rebuild at once', kind: 'technique', title: 'Let only one request rebuild',
      body: [
        '**Lock or coalesce:** the request that acquires the per-key lock rebuilds. Other requests can wait or receive the stale copy. Client-side coalescing limits each client to one fetch in flight per object.',
        '**Expire early, at random:** each request may refresh the entry a little before it expires, more likely as expiry nears, so rebuilds spread out.',
        '**Refresh in the background:** a separate process rebuilds hot entries on a schedule.',
      ],
      facts: ['f10', 'f11', 'f12', 'f13', 'f15'],
      callouts: [{ kind: 'warning', body: 'A lock has its own edge cases: what if the lock holder dies, and how long should the lock live?', facts: ['f11'] }],
      whatChanged: ['+ Per-key rebuild lock', 'Other requests get the stale copy.'], metrics: [],
      scene: {
        nodes: [users, app, { ...cache, state: 'active', badge: 'lock: 1 rebuild' }, { ...db, state: 'active' }],
        edges: [edge('u-app', 'users', 'app'), edge('app-cache', 'app', 'cache', { label: 'stale copy' }), edge('app-db', 'app', 'db', { label: 'one rebuild' })],
        packets: [packet('u-app', 'request', { count: 4 }), packet('app-cache', 'response', { reverse: true, delayMs: 900, count: 3 }), packet('app-db', 'request', { delayMs: 900 })],
        legend: ['request', 'response'],
        caption: 'One request holds the lock and rebuilds from the database; the others are served the stale copy meanwhile.',
      },
    },
    {
      id: 'hot-key', short: 'Hot key', kind: 'technique', title: 'Split a hot key',
      body: [
        'Even with a good hash, one key read or written far more than others can overload the node that holds it. A celebrity\'s post can draw a storm of activity on a single key.',
        'Split writes into sub-keys with a random prefix or suffix. A two-digit suffix gives 100 possible keys that can be distributed across partitions. Reads must gather all the pieces, and you must track which keys are split.',
      ],
      facts: ['f17', 'f18', 'f19', 'f30'],
      callouts: [], whatChanged: ['+ Writes split across sub-keys post:42#00 … post:42#99'], metrics: [],
      scene: {
        nodes: [
          users, app,
          { id: 'n1', kind: 'cache', label: 'Cache node 1', sub: 'post:42#07', x: 8, y: 1, state: 'active' },
          { id: 'n2', kind: 'cache', label: 'Cache node 2', sub: 'post:42#53', x: 8, y: 4, state: 'active' },
          { id: 'n3', kind: 'cache', label: 'Cache node 3', sub: 'post:42#91', x: 8, y: 7, state: 'active' },
        ],
        edges: [edge('u-app', 'users', 'app'), edge('app-n1', 'app', 'n1'), edge('app-n2', 'app', 'n2'), edge('app-n3', 'app', 'n3')],
        packets: [packet('u-app', 'request', { count: 3 }), packet('app-n1', 'request', { delayMs: 900 }), packet('app-n2', 'request', { delayMs: 1100 }), packet('app-n3', 'request', { delayMs: 1300 })],
        legend: ['request'],
        caption: 'Writes for one hot post are spread across sub-keys. The key names and three-node layout are illustrative.',
      },
    },
    {
      id: 'missing-keys', short: 'Keys that never exist', kind: 'technique', title: 'Penetration: lookups for keys that do not exist',
      body: [
        'If this cache stores only successful lookups, requests for a nonexistent product ID keep missing and reaching the database. This lesson calls a flood of those lookups **cache penetration**.',
        'LevelDB uses **Bloom filters** to rule out some missing keys and avoid unnecessary disk reads. An API can apply the same idea by checking a filter built from the product IDs before querying the database.',
      ],
      facts: ['f28'],
      callouts: [{ kind: 'good-to-know', body: 'This lesson uses "cache penetration" for repeated misses on nonexistent keys and "cache avalanche" for the load surge after a cache outage.', facts: ['f20', 'f28'] }],
      whatChanged: ['+ Bloom filter skips lookups for IDs it rules out'], metrics: [],
      scene: {
        nodes: [
          users, app, cache, db,
          { id: 'bloom', kind: 'note', label: 'Bloom filter', sub: 'id 999999? no', x: 8, y: 7, state: 'new' },
        ],
        edges: [edge('u-app', 'users', 'app', { label: 'GET /product/999999' }), edge('app-bloom', 'app', 'bloom', { label: 'exists?' }), edge('app-db', 'app', 'db', { active: false })],
        packets: [packet('u-app', 'request'), packet('app-bloom', 'request', { delayMs: 900 }), packet('app-bloom', 'response', { reverse: true, delayMs: 1800 })],
        legend: ['request', 'response'],
        caption: 'The Bloom filter reports that the requested ID does not exist, so the database is never queried. The ID is illustrative.',
      },
    },
    {
      id: 'avalanche', short: 'Cache goes down', kind: 'break', title: 'Avalanche: the whole cache disappears',
      body: [
        'Now the shared cache itself crashes. Bypassing it sounds fine, but the database may not survive the sudden surge, and it can fail too. This lesson uses **cache avalanche** for that cascading failure.',
        'A single cache server is a single point of failure in the first place.',
      ],
      facts: ['f20', 'f22'],
      callouts: [], whatChanged: ['The cache is down and all traffic lands on the database.'], metrics: [],
      scene: {
        nodes: [users, app, { ...cache, state: 'failed', badge: 'down' }, { ...db, state: 'failed', badge: 'surge' }],
        edges: [edge('u-app', 'users', 'app'), edge('app-cache', 'app', 'cache', { style: 'error', broken: true }), edge('app-db', 'app', 'db', { style: 'error', label: 'all traffic' })],
        packets: [packet('u-app', 'request', { count: 4 }), packet('app-cache', 'request', { delayMs: 600, dropAt: 0.5 }), packet('app-db', 'request', { delayMs: 900, count: 5, dropAt: 0.85 })],
        legend: ['request', 'error'],
        caption: 'With the cache down, every request goes to the database, which is overwhelmed and fails.',
      },
    },
    {
      id: 'survive', short: 'Survive the outage', kind: 'technique', title: 'Plan for the cache to be gone',
      body: [
        'Run several cache servers across data centers and overprovision memory. Keep a small in-process cache in each client as a fallback, and let the database shed requests it cannot handle.',
        'If the origin is briefly down, serving an expired copy can beat returning an error.',
      ],
      facts: ['f21', 'f22', 'f29'],
      callouts: [], whatChanged: ['+ Cache server in another data center', '+ In-process fallback cache', 'The database sheds excess load.'], metrics: [],
      scene: {
        nodes: [
          users, { ...app, badge: 'local fallback' },
          { ...cache, state: 'failed', badge: 'down' },
          { id: 'cache2', kind: 'cache', label: 'Cache server', sub: 'other DC', x: 8, y: 7, state: 'active' },
          { ...db, badge: 'sheds excess' },
        ],
        edges: [edge('u-app', 'users', 'app'), edge('app-cache', 'app', 'cache', { style: 'error', broken: true, active: false }), edge('app-c2', 'app', 'cache2'), edge('app-db', 'app', 'db', { active: false })],
        packets: [packet('u-app', 'request'), packet('app-c2', 'request', { delayMs: 900 }), packet('app-c2', 'response', { reverse: true, delayMs: 1800 })],
        legend: ['request', 'response', 'error'],
        caption: 'The main cache is down. The API sends this request to a cache server in another data center and keeps an in-process cache as a fallback.',
      },
    },
    {
      id: 'cold-start', short: 'Cold caches', kind: 'tradeoff', title: 'Warm it up, and know what kind of cache you have',
      body: [
        'A warm cache misses rarely. An empty one misses on every request. New clusters, clusters back from maintenance, and restarted tasks can start with cold or stale caches. Restarting many clients together can send a thundering herd to the origin.',
        'Ask: if this cache were empty, could the service still carry its load? If yes, it is a **latency cache**. If not, it is a **capacity cache**, a hard dependency. Ramp traffic slowly so the cache warms first.',
      ],
      facts: ['f14', 'f23', 'f24', 'f25', 'f26', 'f27'],
      callouts: [{ kind: 'anti-pattern', body: 'Adding a cache "for speed" that the service secretly cannot live without.', facts: ['f25'] }],
      whatChanged: ['Traffic ramps up slowly to a new cluster.'],
      metrics: [{ id: 'miss', label: 'Miss rate with a completely empty cache', value: '100%', illustrative: false, facts: ['f23'] }],
      scene: {
        nodes: [
          users,
          { ...app, label: 'New cluster', badge: 'ramping up' },
          { ...cache, state: 'new', badge: 'empty → warming' },
          db,
        ],
        edges: [edge('u-app', 'users', 'app', { label: 'small share first' }), edge('app-cache', 'app', 'cache', { label: 'miss, fill' }), edge('app-db', 'app', 'db')],
        packets: [packet('u-app', 'request'), packet('app-cache', 'request', { delayMs: 900 }), packet('app-db', 'request', { delayMs: 1500 })],
        legend: ['request'],
        caption: 'A new cluster starts with an empty cache, so it receives a small share of traffic while the cache fills.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Fresh enough, and safe when it fails',
      body: [
        'Invalidate with a TTL for simplicity or with change events for a smaller stale window.',
        'Reduce stampedes with a per-key lock, randomized early refresh or background refresh. Split hot-key writes and filter keys a Bloom filter rules out. Prepare the database for traffic when the cache goes down or starts cold.',
      ],
      facts: ['f2', 'f3', 'f10', 'f12', 'f13', 'f18', 'f19', 'f20', 'f24', 'f25', 'f28'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [users, app, { ...cache, state: 'active' }, db, { id: 'broker', kind: 'topic', label: 'Change events', x: 11, y: 1, state: 'idle' }],
        edges: [edge('u-app', 'users', 'app'), edge('app-cache', 'app', 'cache', { label: 'hit' }), edge('app-db', 'app', 'db', { active: false, label: 'one rebuild' }), edge('db-broker', 'db', 'broker', { style: 'async' }), edge('broker-cache', 'broker', 'cache', { style: 'async' })],
        packets: [packet('u-app', 'request'), packet('app-cache', 'request', { delayMs: 900 }), packet('db-broker', 'async', { delayMs: 300 }), packet('broker-cache', 'async', { delayMs: 1200 })],
        legend: ['request', 'async'],
        caption: 'The API reads from the cache, and change events from the database keep the cache entries fresh.',
      },
    },
  ],
  wwh: {
    why: [
      'Cache and database writes are not one transaction, so caches go stale; exact invalidation is very hard.',
      'A popular entry expiring can trigger a stampede, a hot key can overload one partition, and a cache outage can overwhelm the origin.',
    ],
    when: [
      'Use TTLs when some staleness is acceptable; add change events when the stale window must be short.',
      'Add stampede protection for popular entries that are expensive to rebuild.',
    ],
    whenNot: [
      'Skip notification-based invalidation if you have no broker and TTL staleness is tolerable; it adds real complexity.',
      'Only split keys that are actually hot; splitting every key adds overhead for no gain.',
    ],
    how: [
      'Expire with a TTL, or invalidate on change events with a heartbeat to detect a broken channel.',
      'Use a per-key lock to allow one rebuild at a time, or coalesce duplicate fetches within each client. Random early refresh and background refresh can also reduce stampedes.',
      'Split writes to hot keys with a random suffix. Use a Bloom filter to skip lookups for IDs it rules out.',
      'Run cache servers across data centers, keep a local fallback, shed load at the origin, and warm cold caches slowly.',
    ],
    tradeoffs: [
      'A TTL is simple but leaves a stale window as long as the TTL.',
      'Locks add a write per lock and edge cases; split keys make reads gather many pieces.',
    ],
    facts: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f10', 'f11', 'f12', 'f13', 'f15', 'f17', 'f18', 'f19', 'f20', 'f21', 'f22', 'f25', 'f26', 'f28'],
  },
  quiz: [
    {
      q: 'A page takes 3 s to rebuild and gets 10 requests per second. Its cache entry expires. Without protection, about how many rebuilds run at once?',
      options: ['1', '10', '30'],
      answer: 2,
      explain: 'Every request during the 3-second rebuild misses and rebuilds too: 3 s × 10 requests/s = 30.',
      facts: ['f9'],
    },
    {
      q: 'The external cache goes down. Why is "just send everything to the database" risky?',
      options: ['The database may not survive the surge and fail too', 'The database returns stale data', 'Cache keys are lost forever'],
      answer: 0,
      explain: 'An origin that relied on the cache may be overwhelmed by the sudden load, causing a cascading failure.',
      facts: ['f20'],
    },
    {
      q: 'In the latency-versus-capacity classification, what kind of cache does a service use if it cannot carry its expected load with an empty cache?',
      options: ['A latency cache', 'A capacity cache', 'A write-through cache'],
      answer: 1,
      explain: 'A service that needs a warm cache to sustain its expected load is using a capacity cache.',
      facts: ['f25'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A TTL-based expiry policy is a workaround for cache invalidation, which is very hard to do in practice; a cached query result would need invalidating whenever any of the possibly thousands of records it touched changed.", cite: "UDS p.211" },
    { id: 'f2', claim: "TTL invalidation is simple but blunt: with a five-minute TTL, if the origin changes one second after a fetch, the cache serves out-of-date data for the remaining four minutes and 59 seconds.", cite: "BM pp.548–549" },
    { id: 'f3', claim: "With notification-based invalidation, the origin emits events such as a stock change so subscribers can invalidate their cached entries, which shrinks the stale window to the time it takes to send and process the notification.", cite: "BM pp.550–551" },
    { id: 'f4', claim: "Notification-based invalidation is more complex than TTLs because the origin must emit events and subscribers must handle them. A message broker is one option for carrying the events.", cite: "BM p.551" },
    { id: 'f5', claim: "If no notifications arrive, a subscriber cannot tell whether nothing changed or the mechanism is broken; a heartbeat event sent through the same channel tells subscribers it is still working.", cite: "BM pp.551–552" },
    { id: 'f6', claim: "Cache inconsistency can happen because the operations that modify the data store and the cache are not in a single transaction.", cite: "SDI1 p.15" },
    { id: 'f7', claim: "A cache stampede is a cascading failure under very high load: when a popular entry expires, many requests try to recompute it at the same time.", cite: "Wikipedia: Cache stampede" },
    { id: 'f8', claim: "In a stampede, the parallel recomputations can exhaust shared resources so that each attempt times out, the entry is never re-cached, and the hit rate can drop to zero while the load lasts.", cite: "Wikipedia: Cache stampede" },
    { id: 'f9', claim: "The article's example: a page that takes 3 seconds to render, requested 10 times a second, has 30 processes recomputing it at once after it expires.", cite: "Wikipedia: Cache stampede" },
    { id: 'f10', claim: "With locking, only the process that wins a per-key lock recomputes the entry; the others can wait, return a not-found response, or serve the stale copy until the new value is ready.", cite: "Wikipedia: Cache stampede" },
    { id: 'f11', claim: "Locking adds an extra write per lock and edge cases such as a lock holder failing and choosing the lock's TTL.", cite: "Wikipedia: Cache stampede" },
    { id: 'f12', claim: "With probabilistic early expiration, each process may recompute the entry shortly before it expires, with the chance rising as expiry approaches, so fewer processes recompute at the same moment.", cite: "Wikipedia: Cache stampede" },
    { id: 'f13', claim: "External recomputation moves recomputing into a separate process, for example on a schedule or when an entry nears expiry, at the cost of another component to run.", cite: "Wikipedia: Cache stampede" },
    { id: 'f14', claim: "When clients restart or come online with empty caches, or an object suddenly becomes popular, the origin can be hit with a spike of requests known as a thundering herd.", cite: "UDS p.212" },
    { id: 'f15', claim: "Clients can reduce a thundering herd by coalescing requests, so that each client has at most one outstanding request to fetch a given object.", cite: "UDS p.212" },
    { id: 'f16', claim: "When a cache stampede happens during cache access, it is a form of the thundering herd problem.", cite: "Wikipedia: Thundering herd problem" },
    { id: 'f17', claim: "Even with a uniform hash, a single key accessed much more often than others can overload the node hosting its partition.", cite: "UDS p.177" },
    { id: 'f18', claim: "A hot key can be split into sub-keys, for example by prepending a random prefix.", cite: "UDS p.177" },
    { id: 'f19', claim: "Adding a two-digit random number to a hot key spreads its writes across 100 keys, but reads must then fetch and combine all 100, and you must track which keys are split.", cite: "DDIA p.219" },
    { id: 'f20', claim: "If an external cache goes down, bypassing it and hitting the origin directly can overwhelm an origin not prepared for the surge, causing a cascading failure.", cite: "UDS pp.213–214" },
    { id: 'f21', claim: "Clients can keep an in-process cache as a defense against the external cache failing, and the origin should be ready to shed requests.", cite: "UDS p.214" },
    { id: 'f22', claim: "A single cache server is a single point of failure, so multiple cache servers across data centers are recommended, along with overprovisioning memory.", cite: "SDI1 p.16" },
    { id: 'f23', claim: "With a warm cache only a few requests miss, but when the cache is empty, every request is a costly miss.", cite: "SRE ch \"Addressing Cascading Failures\" § Slow Startup and Cold Caching" },
    { id: 'f24', claim: "A new cluster, a cluster returning from maintenance, and a restarted task can all start with a cold or stale cache.", cite: "SRE ch \"Addressing Cascading Failures\" § Slow Startup and Cold Caching" },
    { id: 'f25', claim: "A service with a latency cache can sustain its expected load with an empty cache. A service with a capacity cache cannot, so a cache added for speed can become a hard dependency.", cite: "SRE ch \"Addressing Cascading Failures\" § Slow Startup and Cold Caching" },
    { id: 'f26', claim: "When bringing load onto a cluster, increase it slowly so the small initial request rate warms the cache before more traffic arrives.", cite: "SRE ch \"Addressing Cascading Failures\" § Slow Startup and Cold Caching" },
    { id: 'f27', claim: "Less RAM can lower cache hit rates, sending more requests to backends and possibly overloading them.", cite: "SRE ch \"Addressing Cascading Failures\" § Memory" },
    { id: 'f28', claim: "LevelDB keeps Bloom filters because a Bloom filter can tell that a key does not exist, which saves many unnecessary disk reads for non-existent keys.", cite: "DDIA p.99" },
    { id: 'f29', claim: "If the origin is temporarily unavailable, returning an object with an expired TTL can be more resilient than returning an error.", cite: "UDS p.210" },
    { id: 'f30', claim: "A celebrity user with millions of followers can cause a storm of activity on a single key, and hashing does not help because identical keys hash the same.", cite: "DDIA p.219" },
  ],
}

export default lesson
