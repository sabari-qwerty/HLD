import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

const client: DNode = { id: 'client', kind: 'client', label: 'Shopper', x: 1, y: 4, state: 'active' }
const app: DNode = { id: 'app', kind: 'server', label: 'Product API', x: 5, y: 4, state: 'active' }
const cache: DNode = { id: 'cache', kind: 'cache', label: 'Cache', x: 8, y: 1, state: 'new' }
const db: DNode = { id: 'db', kind: 'database', label: 'Product DB', sub: 'origin', x: 11, y: 4, state: 'idle' }

function edge(id: string, from: string, to: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edge: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 19,
  slug: 'caching-patterns',
  title: 'Caching patterns: cache-aside, read/write-through, write-back, eviction (LRU/LFU)',
  summary: 'Put a fast copy of hot data in front of the database, then choose how it is read, written, evicted, refreshed and layered.',
  level: 'Intermediate',
  minutes: 14,
  prereqs: ['stateless-services-session-storage'],
  learn: [
    'Say when a cache is worth adding',
    'Compare cache-aside and read-through',
    'Compare write-through and write-behind',
    'Pick an eviction policy and a TTL',
    'Place caches at client, app and DB layers',
  ],
  steps: [
    {
      id: 'hot-reads', short: 'Same rows again', kind: 'problem', title: 'The database answers the same question all day',
      body: [
        'Every product page runs database queries. Many shoppers open the same few popular products, so the database does the same work over and over, and performance suffers.',
        'This data is read often and changed rarely. That is exactly the shape of data a cache helps with.',
      ],
      facts: ['f1', 'f7'],
      callouts: [], whatChanged: [],
      metrics: [{ id: 'db-reads', label: 'DB reads per page', value: '3', illustrative: true, facts: [] }],
      scene: {
        nodes: [client, app, { ...db, state: 'slow', badge: 'same query again' }],
        edges: [edge('c-app', 'client', 'app', { label: 'GET /product/42' }), edge('app-db', 'app', 'db', { label: 'SELECT …' })],
        packets: [packet('c-app', 'request', { count: 3 }), packet('app-db', 'request', { delayMs: 900, count: 3 })],
        legend: ['request'],
        caption: 'Each request for product 42 repeats the same database work. The product ID is illustrative.',
      },
    },
    {
      id: 'local-map', short: 'A map per server', kind: 'naive', title: 'Keep a hash map inside each server',
      body: [
        'The first idea: keep results in an in-memory map inside the API process. It is the simplest cache there is.',
        'With one server this works. With three servers, each one fills its own map from the database.',
      ],
      facts: ['f24'],
      callouts: [], whatChanged: ['+ In-process cache in each server'], metrics: [],
      scene: {
        nodes: [
          client,
          { ...app, x: 5, y: 1, label: 'API 1', badge: 'local map' },
          { id: 'app2', kind: 'server', label: 'API 2', x: 5, y: 4, state: 'active', badge: 'local map' },
          { id: 'app3', kind: 'server', label: 'API 3', x: 5, y: 7, state: 'active', badge: 'local map' },
          db,
        ],
        edges: [edge('a1-db', 'app', 'db'), edge('a2-db', 'app2', 'db'), edge('a3-db', 'app3', 'db')],
        packets: [packet('a1-db', 'request'), packet('a2-db', 'request', { delayMs: 300 }), packet('a3-db', 'request', { delayMs: 600 })],
        legend: ['request'],
        caption: 'In this illustrative layout, three API servers each keep a private map and load the same products from the database.',
      },
    },
    {
      id: 'copies-drift', short: 'Copies drift apart', kind: 'break', title: 'Private copies disagree and waste memory',
      body: [
        'Each private cache is independent, so the same objects are duplicated in every server. Worse, two servers can hold different versions of the same product.',
        'A shopper refreshes, lands on another server, and sees the old price come back.',
      ],
      facts: ['f24'],
      callouts: [], whatChanged: ['API 1 and API 2 hold different prices for product 42.'], metrics: [],
      scene: {
        nodes: [
          client,
          { ...app, x: 5, y: 1, label: 'API 1', badge: 'price $10', state: 'failed' },
          { id: 'app2', kind: 'server', label: 'API 2', x: 5, y: 4, state: 'active', badge: 'price $12' },
          { id: 'app3', kind: 'server', label: 'API 3', x: 5, y: 7, state: 'idle', badge: 'price $12' },
          { ...db, badge: 'price $12' },
        ],
        edges: [edge('c-a1', 'client', 'app', { style: 'error', label: 'old price' }), edge('c-a2', 'client', 'app2', { label: 'new price' })],
        packets: [packet('c-a1', 'error', { reverse: true }), packet('c-a2', 'response', { reverse: true, delayMs: 900 })],
        legend: ['response', 'error'],
        caption: 'The same shopper gets $10 from API 1 and $12 from API 2, because the two local copies disagree. The prices and product ID are illustrative.',
      },
    },
    {
      id: 'cache-aside', short: 'Cache-aside', kind: 'technique', title: 'Cache-aside: the app checks, then fills',
      body: [
        'Move the cache into a shared service such as Redis or Memcached. With a single, unreplicated cache, the API servers share one cached version of each object.',
        'In **cache-aside** (a side cache), the app asks the cache first. On a miss it reads the database itself and writes the result into the cache. A later request for the same object can hit while the entry is still cached.',
        'Keeping that cache in sync with the database is the application code\'s job.',
      ],
      facts: ['f8', 'f11', 'f25'],
      callouts: [], whatChanged: ['+ Shared external cache', 'The app fills the cache after a miss.'], metrics: [],
      scene: {
        nodes: [client, app, { ...cache, badge: 'miss → fill' }, db],
        edges: [
          edge('c-app', 'client', 'app'),
          edge('app-cache', 'app', 'cache', { label: '1. get / 3. set' }),
          edge('app-db', 'app', 'db', { label: '2. read on miss' }),
        ],
        packets: [
          packet('c-app', 'request'),
          packet('app-cache', 'request', { delayMs: 900 }),
          packet('app-db', 'request', { delayMs: 1800 }),
          packet('app-db', 'response', { reverse: true, delayMs: 2700 }),
          packet('app-cache', 'request', { delayMs: 3600 }),
        ],
        legend: ['request', 'response'],
        caption: 'The API asks the cache, misses, reads the database, then stores the result in the cache.',
      },
    },
    {
      id: 'read-through', short: 'Read-through', kind: 'technique', title: 'Read-through: the cache fetches for you',
      body: [
        'In an **inline** cache, the app only ever talks to the cache. On a miss, the cache itself fetches the object from the origin.',
        'Names vary between books. *System Design Interview* calls the app-driven check-then-fill flow "read-through" too, so ask which side does the fetching.',
      ],
      facts: ['f9', 'f10'],
      callouts: [{ kind: 'good-to-know', body: 'Side cache = the app fetches on a miss. Inline cache = the cache fetches on a miss.', facts: ['f8', 'f9'] }],
      whatChanged: ['The cache, not the app, reads the database on a miss.'], metrics: [],
      scene: {
        nodes: [client, app, { ...cache, badge: 'inline' }, db],
        edges: [edge('c-app', 'client', 'app'), edge('app-cache', 'app', 'cache', { label: 'get' }), edge('cache-db', 'cache', 'db', { label: 'fetch on miss' })],
        packets: [
          packet('c-app', 'request'),
          packet('app-cache', 'request', { delayMs: 900 }),
          packet('cache-db', 'request', { delayMs: 1800 }),
          packet('cache-db', 'response', { reverse: true, delayMs: 2700 }),
          packet('app-cache', 'response', { reverse: true, delayMs: 3600 }),
        ],
        legend: ['request', 'response'],
        caption: 'The API only talks to the cache, and the cache reads the database when it misses.',
      },
    },
    {
      id: 'write-paths', short: 'Write paths', kind: 'technique', title: 'Write-through vs write-behind',
      body: [
        '**Write-through:** update the cache at the same time as the database. Updating both together can make the stale window very small. It is easiest when the cache sits next to the database and both change in one transaction.',
        '**Write-behind** (write-back): write to the cache first and update the database later. Writes are fast, but if the cache is not durable, unwritten data can be lost, and it gets unclear which copy is the truth.',
      ],
      facts: ['f12', 'f13', 'f14', 'f15'],
      callouts: [{ kind: 'warning', body: 'With write-behind, pending writes live in the cache. A failure can lose them before they reach the origin if the cache is volatile.', facts: ['f14', 'f29'] }],
      whatChanged: ['Writes now touch the cache as well as the database.'], metrics: [],
      scene: {
        nodes: [{ ...client, label: 'Admin' }, app, { ...cache, badge: 'write first (behind)' }, { ...db, badge: 'write later' }],
        edges: [
          edge('c-app', 'client', 'app', { label: 'PUT price' }),
          edge('app-cache', 'app', 'cache', { label: 'write' }),
          edge('cache-db', 'cache', 'db', { style: 'async', label: 'flush later' }),
        ],
        packets: [packet('c-app', 'request'), packet('app-cache', 'request', { delayMs: 900 }), packet('cache-db', 'async', { delayMs: 2400 })],
        legend: ['request', 'async'],
        caption: 'In write-behind, the price lands in the cache first and is flushed to the database afterwards.',
      },
    },
    {
      id: 'eviction', short: 'Evict LRU / LFU', kind: 'technique', title: 'When the cache is full, something must go',
      body: [
        'A cache has limited memory. When it is full, adding an entry evicts an old one.',
        '**LRU** evicts the least recently used entry and is the most common choice. **LFU** evicts the least frequently used entry. **FIFO** evicts the entry that was inserted first.',
        'A bigger cache and more repeated access both raise the **hit ratio**, the share of requests the cache answers.',
      ],
      facts: ['f5', 'f6', 'f16', 'f17'],
      callouts: [], whatChanged: ['The least recently used product leaves the cache.'],
      metrics: [{ id: 'hit', label: 'Hit ratio', value: '90%', illustrative: true, facts: [] }],
      scene: {
        nodes: [app, { ...cache, state: 'active', badge: 'full: evict LRU' }, db, { id: 'evicted', kind: 'note', label: 'product 7 evicted', sub: 'unused longest', x: 11, y: 1, state: 'dimmed' }],
        edges: [edge('app-cache', 'app', 'cache', { label: 'set product 42' }), edge('cache-out', 'cache', 'evicted', { style: 'error', label: 'evict' })],
        packets: [packet('app-cache', 'request'), packet('cache-out', 'error', { delayMs: 900 })],
        legend: ['request', 'error'],
        caption: 'Adding product 42 to a full cache pushes out product 7, the entry unused for the longest time. The product numbers are illustrative.',
      },
    },
    {
      id: 'ttl', short: 'Expire with a TTL', kind: 'technique', title: 'A TTL sets when a cached entry expires',
      body: [
        'Give each entry a **time to live**. Once it has been cached longer than its TTL, it expires.',
        'Too short, and the app reloads from the database too often. Too long, and shoppers see stale data. A longer TTL means a higher hit ratio and a higher chance of stale reads.',
        'Expiry can wait until the next request. If the database is down then, returning the expired copy can be better than an error.',
      ],
      facts: ['f18', 'f19', 'f20'],
      callouts: [], whatChanged: ['Each entry carries an expiry time.'],
      metrics: [{ id: 'ttl', label: 'TTL', value: '5 min', illustrative: true, facts: [] }],
      scene: {
        nodes: [client, app, { ...cache, badge: 'TTL 5 min' }, db],
        edges: [edge('c-app', 'client', 'app'), edge('app-cache', 'app', 'cache', { label: 'fresh? serve' })],
        packets: [packet('c-app', 'request'), packet('app-cache', 'request', { delayMs: 900 }), packet('app-cache', 'response', { reverse: true, delayMs: 1800 })],
        legend: ['request', 'response'],
        caption: 'The cached entry is still inside its TTL, so the cache answers without touching the database. The TTL value is illustrative.',
      },
    },
    {
      id: 'refresh-ahead', short: 'Refresh ahead', kind: 'technique', title: 'Refresh ahead instead of waiting for a miss',
      body: [
        'Cache-aside only reloads after a miss, so some shopper pays the slow trip. A scheduled refresh is one way to reload data ahead of a miss.',
        'One book pattern does this in bulk: a reader periodically pulls a full dump and refreshes its local copy, whether or not anything changed. The work stays the same however many items change.',
      ],
      facts: ['f8', 'f21'],
      callouts: [{ kind: 'good-to-know', body: 'The books describe periodic bulk refresh rather than a named refresh-ahead policy. Treat the name as roadmap vocabulary for "reload before it is needed".', facts: ['f21'] }],
      whatChanged: ['+ Background refresher reloads hot data on a schedule.'], metrics: [],
      scene: {
        nodes: [client, app, { ...cache, badge: 'kept warm' }, db, { id: 'refresher', kind: 'worker', label: 'Refresher', sub: 'on a schedule', x: 11, y: 7, state: 'active' }],
        edges: [
          edge('c-app', 'client', 'app'), edge('app-cache', 'app', 'cache', { label: 'hit' }),
          edge('ref-db', 'refresher', 'db', { style: 'async', label: 'read all' }),
          edge('ref-cache', 'refresher', 'cache', { style: 'async', label: 'reload' }),
        ],
        packets: [packet('c-app', 'request'), packet('app-cache', 'request', { delayMs: 900 }), packet('ref-db', 'async', { delayMs: 300 }), packet('ref-cache', 'async', { delayMs: 1500 })],
        legend: ['request', 'async'],
        caption: 'This example applies scheduled refresh to product data. The refresher reloads entries from the database so later API reads can hit the cache.',
      },
    },
    {
      id: 'layers', short: 'Cache layers', kind: 'technique', title: 'Client, app and database caches',
      body: [
        '**Client:** the browser can keep responses. In the book\'s Google autocomplete example, the browser can cache the suggestions for an hour with `Cache-Control: private, max-age=3600`. The higher up the stack you cache, the more work you save downstream.',
        '**App:** an in-process map or a shared cache such as Redis. A news feed design splits this tier into five caches: feed IDs, content, social graph, actions and counters.',
        '**Database:** the operating system keeps recently used disk blocks in memory, so even a disk-based database may answer from RAM.',
      ],
      facts: ['f22', 'f23', 'f24', 'f25', 'f26', 'f27'],
      callouts: [], whatChanged: ['+ Browser cache', '+ OS page cache under the database'],
      metrics: [{ id: 'max-age', label: 'Browser max-age', value: '3600 s', illustrative: false, facts: ['f23'] }],
      scene: {
        nodes: [{ ...client, badge: 'browser cache' }, app, { ...cache, label: 'App cache', badge: 'Redis' }, { ...db, badge: 'OS page cache' }],
        edges: [edge('c-app', 'client', 'app', { label: 'only on browser miss' }), edge('app-cache', 'app', 'cache'), edge('app-db', 'app', 'db', { active: false })],
        packets: [packet('c-app', 'request'), packet('app-cache', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'Caches sit at three layers: in the browser, beside the API, and in memory under the database.',
      },
    },
    {
      id: 'tradeoffs', short: 'Costs of caching', kind: 'tradeoff', title: 'A cache is an optimization, not a foundation',
      body: [
        'The cache holds disposable copies in volatile memory. It must not be the only home for data you need.',
        'The system has to survive without the cache, just more slowly. And every extra layer of caching makes it harder to know how fresh an answer is.',
      ],
      facts: ['f3', 'f28', 'f29', 'f30'],
      callouts: [{ kind: 'anti-pattern', title: 'Caching everywhere', body: 'Stacking caches with their own TTLs can increase staleness and make freshness harder to reason about.', facts: ['f30'] }],
      whatChanged: [], metrics: [],
      scene: {
        nodes: [client, app, { ...cache, state: 'failed', badge: 'down' }, { ...db, state: 'slow', badge: 'slower, still up' }],
        edges: [edge('c-app', 'client', 'app'), edge('app-cache', 'app', 'cache', { style: 'error', broken: true }), edge('app-db', 'app', 'db')],
        packets: [packet('c-app', 'request'), packet('app-cache', 'request', { delayMs: 900, dropAt: 0.5 }), packet('app-db', 'request', { delayMs: 1500 })],
        legend: ['request', 'error'],
        caption: 'The cache is down. Requests fall back to the database, which is slower but still serves them.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Choose a read path, a write path and an exit',
      body: [
        'Cache data that is read often and changed rarely. Read with cache-aside or an inline (read-through) cache. Write with write-through for freshness or write-behind for speed at the risk of loss.',
        'Evict with LRU or LFU, set an expiry threshold with a TTL, and consider scheduled refresh for local copies. Caching higher in the stack can save more downstream work. With cache-aside reads, the database remains the source of truth.',
      ],
      facts: ['f4', 'f7', 'f8', 'f9', 'f12', 'f13', 'f14', 'f16', 'f17', 'f18', 'f21', 'f22'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [client, app, cache, db],
        edges: [edge('c-app', 'client', 'app'), edge('app-cache', 'app', 'cache', { label: 'hit' }), edge('app-db', 'app', 'db', { label: 'miss', active: false })],
        packets: [packet('c-app', 'request'), packet('app-cache', 'request', { delayMs: 900 }), packet('app-cache', 'response', { reverse: true, delayMs: 1800 }), packet('c-app', 'response', { reverse: true, delayMs: 2700 })],
        legend: ['request', 'response'],
        caption: 'The API answers from the cache on a hit and goes to the database only on a miss.',
      },
    },
  ],
  wwh: {
    why: [
      'Repeated database calls for the same data slow every page. A cache serves later requests from fast memory.',
      'A cache tier also cuts database load and can be scaled on its own.',
    ],
    when: [
      'Use a cache when data is read frequently and modified infrequently, and the hit ratio can be high.',
    ],
    whenNot: [
      'Do not rely on a cache as the only copy of important data; it lives in volatile memory.',
      'Avoid cache layers whose freshness you cannot reason about. Extra layers can increase staleness.',
    ],
    how: [
      'Read with cache-aside (the app fills on a miss) or an inline cache (the cache fetches on a miss).',
      'Use write-through to reduce the stale window. Write-behind can speed up writes, with a risk of losing pending data if the cache is volatile.',
      'Evict with LRU, LFU or FIFO, set expiry with a TTL, and consider a scheduled refresh for local copies.',
    ],
    tradeoffs: [
      'A longer TTL raises the hit ratio and the chance of stale data.',
      'Local caches avoid a network call and can duplicate data or serve different versions. External shared caches add a network call and another service to run.',
    ],
    facts: ['f1', 'f31', 'f5', 'f6', 'f7', 'f8', 'f9', 'f12', 'f13', 'f14', 'f16', 'f17', 'f18', 'f21', 'f24', 'f25', 'f29', 'f30'],
  },
  quiz: [
    {
      q: 'In cache-aside, who reads the database after a cache miss?',
      options: ['The cache', 'The application', 'The browser'],
      answer: 1,
      explain: 'With a side cache, the app gets "not found", reads the origin itself, and writes the result to the cache.',
      facts: ['f8'],
    },
    {
      q: 'What is the main risk of a write-behind cache?',
      options: ['Writes become slower', 'Data can be lost if the cache is not durable', 'Reads always miss'],
      answer: 1,
      explain: 'Write-behind updates the cache first and the origin later, so a non-durable cache can lose unwritten data.',
      facts: ['f14'],
    },
    {
      q: 'What trade-off can come from lengthening a cache entry\'s TTL?',
      options: ['The hit ratio and the chance of stale reads can both rise', 'Hit ratio falls and data gets fresher', 'Nothing changes until the cache is full'],
      answer: 0,
      explain: 'A longer TTL gives repeat requests more time to hit the cached entry and gives the origin more time to change before the entry expires.',
      facts: ['f18'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Every page load can run one or more database calls, and calling the database repeatedly hurts application performance.", cite: "SDI1 p.15" },
    { id: 'f2', claim: "A cache is a fast storage layer that temporarily keeps responses from an origin, such as a data store, so later requests can be served from it.", cite: "UDS p.209" },
    { id: 'f3', claim: "A cache gives only best-effort guarantees because its state is disposable and can be rebuilt from the origin.", cite: "UDS p.209" },
    { id: 'f4', claim: "A cache is a classic derived data system: if it lacks the data, you can fall back to the underlying database, and lost derived data can be re-created from the source.", cite: "DDIA p.398" },
    { id: 'f5', claim: "The hit ratio is the share of requests served straight from the cache, and it should be high for the cache to be cost-effective.", cite: "UDS p.209" },
    { id: 'f6', claim: "The hit ratio is higher with fewer cachable objects, more repeated access to the same objects, and a larger cache.", cite: "UDS p.209" },
    { id: 'f7', claim: "A cache is worth considering when data is read frequently but modified infrequently.", cite: "SDI1 p.15" },
    { id: 'f8', claim: "With a side cache, the application gets an object-not-found reply from the cache, requests the object from the origin, and updates the cache itself.", cite: "UDS p.210" },
    { id: 'f9', claim: "With an inline cache, the application only talks to the cache, and the cache fetches missing objects from the origin on its behalf.", cite: "UDS p.210" },
    { id: 'f10', claim: "SDI1 describes the web server checking the cache, querying the database on a miss, storing the response in the cache and returning it, and calls this a read-through cache.", cite: "SDI1 p.15" },
    { id: 'f11', claim: "With an application-managed cache layer such as memcached, keeping the cache in sync with the main database is normally the application code's job.", cite: "DDIA pp.24–25" },
    { id: 'f12', claim: "With a write-through cache, the cache is updated at the same time as the origin; this is simpler on the server side, where a database and an in-memory cache can be updated in one transaction.", cite: "BM p.552" },
    { id: 'f13', claim: "A write-through cache can practically eliminate the window in which a client sees stale data.", cite: "BM p.552" },
    { id: 'f14', claim: "With a write-behind cache, the cache is updated first and the origin later, which makes writes faster but risks losing data if the cache is not durable.", cite: "BM pp.552–553" },
    { id: 'f15', claim: "Write-behind also blurs which copy is the source of truth.", cite: "BM p.553" },
    { id: 'f16', claim: "When a cache reaches capacity it evicts entries to make room, and least recently used (LRU) is a commonly used eviction policy.", cite: "UDS p.210" },
    { id: 'f17', claim: "SDI1 calls LRU the most popular eviction policy and names Least Frequently Used (LFU) and First In First Out (FIFO) as alternatives for other use cases.", cite: "SDI1 p.16" },
    { id: 'f18', claim: "Once an object has been cached longer than its TTL, it expires and can be evicted. A longer TTL can improve the hit ratio and increase the chance of serving stale data.", cite: "UDS p.210" },
    { id: 'f19', claim: "An expiration time that is too short reloads data from the database too often, and one that is too long lets data go stale.", cite: "SDI1 p.15" },
    { id: 'f20', claim: "Expiry can be deferred to the next request, and returning an expired object can be more resilient than an error when the origin is unavailable.", cite: "UDS p.210" },
    { id: 'f21', claim: "A periodic refresh pattern has the data plane read a full dump of settings in bulk on a schedule and refresh its local view, no matter how many settings changed.", cite: "UDS pp.288–289" },
    { id: 'f22', claim: "As a rule of thumb, the higher up the call stack caching happens, the more downstream resources it saves; client-side HTTP caching is the highest example.", cite: "UDS p.209" },
    { id: 'f23', claim: "Autocomplete suggestions in many applications may change little over short periods, so a browser can cache them. The Google response shown sets Cache-Control private, max-age=3600 (one hour).", cite: "SDI1 pp.214–215" },
    { id: 'f24', claim: "A local in-process cache is the simplest kind, but each client's copy is independent, so objects are duplicated and two clients can see different versions.", cite: "UDS pp.211–212" },
    { id: 'f25', claim: "An external cache such as Redis or Memcached is shared by clients, keeps one version of each object (if not replicated), and costs a network call plus another service to run.", cite: "UDS pp.212–213" },
    { id: 'f26', claim: "A disk-based database may never need to read from disk if there is enough memory, because the operating system caches recently used disk blocks in memory.", cite: "DDIA p.108" },
    { id: 'f27', claim: "SDI1's news feed design splits its cache tier into five layers: news feed IDs, content, social graph, actions, and counters.", cite: "SDI1 p.175" },
    { id: 'f28', claim: "Caching is an optimization: the system has to survive without the cache, at the cost of being slower.", cite: "UDS p.214" },
    { id: 'f29', claim: "Cached data lives in volatile memory, so a cache server is not ideal for persisting data.", cite: "SDI1 p.15" },
    { id: 'f30', claim: "The more caches sit between a client and the source of fresh data, the staler the data can be and the harder its freshness is to reason about.", cite: "BM p.553" },
    { id: 'f31', claim: "A separate cache tier is much faster than the database and brings better performance, lower database load, and the ability to scale the cache tier independently.", cite: "SDI1 p.15" },
  ],
}

export default lesson
