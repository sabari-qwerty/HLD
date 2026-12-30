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

// Shared layout for the full design (SDI2 ch17, Figures 2 and 21).
const user = (extra: Partial<DNode> = {}) => node('user', 'mobile', 'Diner', 0, 4, { sub: 'lat, lng, radius', state: 'active', ...extra })
const lb = (extra: Partial<DNode> = {}) => node('lb', 'loadbalancer', 'Load balancer', 3, 4, { sub: 'routes by path', ...extra })
const lbs = (extra: Partial<DNode> = {}) => node('lbs', 'server', 'Location service', 6, 2, { sub: 'LBS, stateless', ...extra })
const biz = (extra: Partial<DNode> = {}) => node('biz', 'service', 'Business service', 6, 6, { sub: 'view / edit', ...extra })
const replica = (extra: Partial<DNode> = {}) => node('replica', 'replica', 'Read replicas', 11, 2, { sub: 'geo index + businesses', ...extra })
const primary = (extra: Partial<DNode> = {}) => node('primary', 'database', 'Primary DB', 11, 6, { sub: 'all writes', ...extra })
const geoCache = (extra: Partial<DNode> = {}) => node('geo', 'cache', 'Geohash cache', 9, 0, { sub: 'geohash → IDs', ...extra })
const bizCache = (extra: Partial<DNode> = {}) => node('bizc', 'cache', 'Business cache', 9, 4, { sub: 'id → business', ...extra })

const lesson: Lesson = {
  num: 102,
  slug: 'proximity-service',
  title: 'Proximity service',
  summary: 'Design a “what’s near me?” search: route reads and edits to separate services, look businesses up through a geohash index, scale reads with replicas, and cache by grid cell.',
  level: 'Intermediate',
  minutes: 14,
  prereqs: ['geospatial-indexes', 'sharding', 'leader-follower-replication'],
  learn: [
    'Scope a read-heavy location search and size it',
    'Split a stateless search service from business edits',
    'Find candidates through a geohash index and its neighbors',
    'Choose read replicas over sharding for a small index',
    'Cache by geohash, not by raw coordinates',
  ],
  steps: [
    step({
      id: 'near-me',
      short: 'What is near me?',
      kind: 'problem',
      title: 'Return the businesses within a radius',
      body: [
        'A diner opens the app and asks for restaurants nearby. The phone sends a latitude, a longitude and a radius. In this chapter’s scope, the radius options are 0.5, 1, 2, 5 and 20 km.',
        'Owners can also add, edit or delete their business, and none of those changes has to show up in real time. The upfront business agreement says new and updated businesses take effect the next day.',
        'The book sizes it with 100 million daily users and 200 million businesses. At 5 searches per user per day, that is about 5,000 searches per second.',
      ],
      callouts: [
        callout('key-idea', 'Reads dominate', 'Searching and viewing businesses are very common. Adding, removing and editing them are infrequent. That shape drives every choice in this lesson.', ['f8']),
      ],
      metrics: [
        metric('qps', 'Search QPS (estimate)', '~5,000', ['f6']),
        metric('biz', 'Businesses (assumed)', '200 million', ['f6']),
      ],
      facts: ['f1', 'f2', 'f3', 'f4', 'f6', 'f7', 'f8'],
      scene: scene(
        'A diner sends a location and radius to the backend. The numbers are the book’s estimates.',
        [user(), node('backend', 'server', 'Backend', 6, 4, { sub: 'GET /v1/search/nearby', state: 'active' })],
        [edge('u-b', 'user', 'backend', { label: 'lat, lng, radius', active: true })],
        [packet('u-b'), packet('u-b', { style: 'response', reverse: true, delayMs: 1000 })],
      ),
    }),
    step({
      id: 'one-table',
      short: 'One table, two ranges',
      kind: 'naive',
      title: 'First try: query latitude and longitude ranges',
      body: [
        'The beginner’s version is one server and one `business` table with `latitude` and `longitude` columns. To search, draw a circle around the diner and filter both columns with `BETWEEN`.',
        'Two `BETWEEN` ranges select a box, not a circle, so some rows in the box’s corners are farther away than the radius. Treat the box as a candidate filter and still check each candidate’s real distance.',
        'Adding an index on each column feels like it should fix the speed. The geospatial lesson explains why it doesn’t.',
      ],
      whatChanged: ['+ Business table with lat/lng', '+ Range filter per column (a bounding box)', '+ Distance check on candidates'],
      facts: ['f7', 'f12', 'f13'],
      scene: scene(
        'One server runs a latitude and longitude range query against the business table.',
        [user(), node('app', 'server', 'App server', 5, 4, { state: 'active' }), node('db', 'database', 'Business table', 9, 4, { sub: 'latitude, longitude' })],
        [edge('u-a', 'user', 'app', { label: 'search nearby', active: true }), edge('a-db', 'app', 'db', { label: 'lat BETWEEN … AND lng BETWEEN …', active: true })],
        [packet('u-a'), packet('a-db', { delayMs: 900 }), packet('a-db', { style: 'response', reverse: true, delayMs: 1900 })],
      ),
    }),
    step({
      id: 'scan-at-peak',
      short: 'Scans at peak hour',
      kind: 'break',
      title: 'Every search scans a huge slice of the table',
      body: [
        'Without any index, the book’s example query scans the whole table. With an index on each column, each one can still return a huge strip of the map, and intersecting the two strips is not efficient.',
        'Load is not even either. The book expects traffic spikes at peak hours in densely populated areas, which is exactly when the slow query runs most.',
      ],
      callouts: [
        callout('warning', 'Two 1D indexes ≠ one 2D index', 'An index on latitude finds a band around the world. An index on longitude finds another band. You want the small box where they cross, and neither index can find it alone.', ['f13']),
      ],
      metrics: [metric('rows', 'Rows touched per search', 'millions', [], true)],
      facts: ['f5', 'f12', 'f13'],
      scene: scene(
        'Many diners at peak hour send searches; in the unindexed example, the database is red because every query scans the whole table. Row counts are illustrative.',
        [user({ badge: 'peak hour' }), node('app', 'server', 'App server', 5, 4, { state: 'slow' }), node('db', 'database', 'Business table', 9, 4, { state: 'failed', badge: 'full scan' })],
        [edge('u-a', 'user', 'app', { label: 'search × many', active: true }), edge('a-db', 'app', 'db', { style: 'error', active: true, label: 'scan' })],
        [packet('u-a', { count: 3 }), packet('a-db', { style: 'error', delayMs: 900, count: 3 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'split-services',
      short: 'Search vs edits',
      kind: 'technique',
      title: 'Route search and business edits to different services',
      body: [
        'Put a load balancer in front and route by URL path. `/search/nearby` goes to a **location-based service (LBS)**. `/businesses/{id}` goes to a **business service**.',
        'The LBS only reads and has no write requests. It is stateless, so it is easy to add servers at peak and remove them off-peak. The business service handles owner edits (low QPS) and detail views (high QPS at peak).',
        'The database uses a primary for writes and replicas for reads. Replication delay can make the LBS see slightly old data. The book calls this usually not an issue, because business information doesn’t need to be updated in real time.',
      ],
      callouts: [
        callout('good-to-know', 'Links back', 'Primary/replica setup and replication lag are covered in the replication lessons. Here the lag is acceptable as long as new and updated businesses still appear by the next-day deadline.', ['f4', 'f11']),
      ],
      whatChanged: ['+ Load balancer (path routing)', '+ Location service (read-only)', '+ Business service', '+ Primary + read replicas'],
      facts: ['f4', 'f9', 'f10', 'f11', 'f28'],
      scene: scene(
        'The load balancer sends searches to the location service, which reads from replicas, and edits to the business service, which writes to the primary.',
        [user(), lb({ state: 'active' }), lbs({ state: 'active' }), biz(), replica({ state: 'active' }), primary()],
        [
          edge('u-lb', 'user', 'lb', { active: true }),
          edge('lb-lbs', 'lb', 'lbs', { label: '/search/nearby', active: true }),
          edge('lb-biz', 'lb', 'biz', { label: '/businesses/{id}' }),
          edge('lbs-rep', 'lbs', 'replica', { label: 'read', active: true }),
          edge('biz-pri', 'biz', 'primary', { label: 'write' }),
          edge('pri-rep', 'primary', 'replica', { style: 'replication', label: 'replicate' }),
        ],
        [packet('u-lb'), packet('lb-lbs', { delayMs: 800 }), packet('lbs-rep', { delayMs: 1600 }), packet('pri-rep', { style: 'replication', delayMs: 400 })],
        ['request', 'replication'],
      ),
    }),
    step({
      id: 'geohash-index',
      short: 'Geohash index',
      kind: 'technique',
      title: 'Look businesses up by geohash cell',
      body: [
        'Add a geospatial index table. The book uses geohash as its example because it is simple. Each row is one `(geohash, business_id)` pair.',
        'For a search, the LBS picks the shortest geohash length whose cells cover the search circle. In the book’s 500 m example, that is length 6 (cells about 1.2 km × 609 m). It then adds the 8 neighboring cells (the geospatial lesson explains the boundary problem this solves) and fetches the IDs in those 9 cells.',
        'Nine cells are the book’s worked example, not a rule for every radius. A 20 km search maps to length 4, whose cells are only about 19.5 km tall, so from near a cell edge the circle can reach past the immediate neighbors. In general, fetch every cell the circle touches, or pick a coarser length that covers it.',
        'The cells are a candidate filter. The LBS calculates the real distance to each candidate, drops any outside the radius, ranks the rest and returns the list.',
      ],
      callouts: [
        callout('key-idea', 'One row per business', 'With a compound key of (geohash, business_id), adding or removing a business is a simple insert or delete of its own row, so no change has to lock the whole cell’s list. (The database may still take its usual row or index locks.) Packing all IDs into one JSON array per cell would mean scanning the array and locking that row on every change.', ['f15']),
      ],
      whatChanged: ['+ geospatial_index(geohash, business_id)', 'Search = cells covering the circle, then distance check'],
      metrics: [metric('cells', 'Cells per 500 m search (book example)', '9', ['f26'])],
      facts: ['f11', 'f14', 'f15', 'f26', 'f29'],
      scene: scene(
        'The location service asks the replicas for the business IDs in its own geohash cell and the 8 neighbors.',
        [user(), lb(), lbs({ state: 'active', badge: 'radius 500 m → length 6' }), biz({ state: 'dimmed' }), replica({ state: 'active', sub: 'geohash, business_id' }), primary({ state: 'dimmed' })],
        [
          edge('u-lb', 'user', 'lb', { active: true }),
          edge('lb-lbs', 'lb', 'lbs', { active: true }),
          edge('lbs-rep', 'lbs', 'replica', { label: '9 geohash cells', active: true, bidirectional: true }),
          edge('pri-rep', 'primary', 'replica', { style: 'replication' }),
        ],
        [packet('u-lb'), packet('lb-lbs', { delayMs: 800 }), packet('lbs-rep', { delayMs: 1600 }), packet('lbs-rep', { style: 'response', reverse: true, delayMs: 2500 })],
      ),
    }),
    step({
      id: 'replicas-not-shards',
      short: 'Replicas, not shards',
      kind: 'technique',
      title: 'Scale the index with replicas, not shards',
      body: [
        'A common mistake is to jump to sharding the geospatial index without checking its size. In the book’s estimate, the whole index is small: a quadtree takes about 1.71 GB, and a geohash index is similar. That fits in the working set of a modern database server.',
        'Depending on read volume, though, one server might not have enough CPU or network bandwidth. Sharding is complicated, because routing logic moves into the application. A series of read replicas is simpler to build and run, so the book recommends replicas here.',
        'The business table is different. It may not fit on one server, so it is a good candidate for sharding, most easily by business ID.',
      ],
      callouts: [
        callout('anti-pattern', 'Sharding by reflex', 'Size the data first. If it fits on one server and the problem is read load, add replicas before you add shard routing.', ['f17', 'f18']),
      ],
      whatChanged: ['+ More read replicas for the index', 'Business table sharded by business_id'],
      metrics: [metric('index', 'Quadtree index size (book estimate; geohash similar)', '~1.71 GB', ['f17'])],
      facts: ['f16', 'f17', 'f18'],
      scene: scene(
        'Separate searches are spread across several read replicas, each answering a whole search; the primary replicates business writes to every replica.',
        [
          lbs({ state: 'active' }),
          node('r1', 'replica', 'Replica 1', 10, 0, { state: 'active' }),
          node('r2', 'replica', 'Replica 2', 10, 3, { state: 'active' }),
          node('r3', 'replica', 'Replica 3', 10, 6, { state: 'active' }),
          node('pri', 'database', 'Primary DB', 6, 6, { sub: 'writes only' }),
          biz({ x: 2, y: 6 }),
        ],
        [
          edge('l-r1', 'lbs', 'r1', { active: true }),
          edge('l-r2', 'lbs', 'r2', { active: true }),
          edge('l-r3', 'lbs', 'r3', { active: true }),
          edge('b-p', 'biz', 'pri', { label: 'write' }),
          edge('p-r1', 'pri', 'r1', { style: 'replication' }),
          edge('p-r2', 'pri', 'r2', { style: 'replication' }),
          edge('p-r3', 'pri', 'r3', { style: 'replication' }),
        ],
        [
          packet('l-r1', { durationMs: 900 }),
          packet('l-r2', { delayMs: 1200 }),
          packet('l-r3', { delayMs: 2400 }),
          packet('b-p', { delayMs: 300 }),
          packet('p-r1', { style: 'replication', delayMs: 1100 }),
          packet('p-r2', { style: 'replication', delayMs: 1100 }),
          packet('p-r3', { style: 'replication', delayMs: 1100 }),
        ],
        ['request', 'replication'],
      ),
    }),
    step({
      id: 'cache-or-not',
      short: 'Do we need a cache?',
      kind: 'tradeoff',
      title: 'A cache is not an automatic win here',
      body: [
        'Before adding a cache, ask whether you need it. The dataset is small and read-heavy, so it fits in a database server’s working set. Queries are then not I/O bound and can run almost as fast as an in-memory cache. Replicas can add read throughput too.',
        'If benchmarks and cost analysis do show a cache helps, the key matters. Raw coordinates make a poor key: a phone’s position is only an estimate, and it shifts slightly as you move. A geohash makes a good key, because every location in a grid cell maps to the same one.',
      ],
      callouts: [
        callout('warning', 'Bad key, empty cache', 'Key by exact coordinates, and two lookups a few meters apart become two different keys. Key by geohash, and they share one cached entry.', ['f20']),
      ],
      facts: ['f19', 'f20'],
      scene: scene(
        'Two nearby positions with different coordinates map to the same geohash cell key. The coordinates shown are illustrative.',
        [
          node('p1', 'mobile', 'Diner, 9:00', 1, 1, { sub: '37.77672, -122.41673' }),
          node('p2', 'mobile', 'Diner, 9:01', 1, 6, { sub: '37.77675, -122.41670' }),
          node('key', 'note', 'Same geohash key', 6, 4, { sub: 'one grid cell' }),
          node('cache', 'cache', 'Geohash cache', 10, 4, { state: 'active' }),
        ],
        [
          edge('p1-k', 'p1', 'key', { active: true }),
          edge('p2-k', 'p2', 'key', { active: true }),
          edge('k-c', 'key', 'cache', { label: 'one lookup', active: true }),
        ],
        [packet('p1-k'), packet('p2-k', { delayMs: 400 }), packet('k-c', { delayMs: 1000 })],
        ['request'],
      ),
    }),
    step({
      id: 'two-caches',
      short: 'Two small caches',
      kind: 'technique',
      title: 'Cache cell lists and business objects',
      body: [
        'The design caches two kinds of data. One maps a geohash to the list of business IDs in that cell. The other maps a business ID to the business object used to render pages.',
        'Business data is fairly stable, so the cell lists can be precomputed. In the book’s example, a cache miss runs the SQL query and stores the result for a day. An edit updates the database and invalidates the cached entry.',
        'The book’s cache section lists radii of 500 m, 1 km, 2 km and 5 km (it leaves out 20 km) and caches three geohash lengths: 4, 5 and 6. Storing 8-byte business IDs for 200 million businesses at those three lengths takes about 5 GB. That counts only the ID payload, so size a real cache for the lengths you actually use and its per-entry overhead. One modern server could hold it, but the cache is deployed around the world for availability and lower cross-continent latency.',
      ],
      whatChanged: ['+ Geohash cache: geohash → IDs', '+ Business cache: id → object', 'Nightly job refreshes business data'],
      metrics: [metric('mem', 'Cell-list ID payload (book estimate)', '~5 GB', ['f23'])],
      facts: ['f21', 'f22', 'f23', 'f27'],
      scene: scene(
        'The location service reads cell lists from the geohash cache and business objects from the business cache. Business writes go to the primary, which replicates to the replicas; the database cluster syncs into the caches.',
        [user(), lb(), lbs({ state: 'active' }), biz(), geoCache({ state: 'active' }), bizCache({ state: 'active' }), replica({ y: 7, x: 12 })],
        [
          edge('u-lb', 'user', 'lb', { active: true }),
          edge('lb-lbs', 'lb', 'lbs', { active: true }),
          edge('lb-biz', 'lb', 'biz'),
          edge('lbs-geo', 'lbs', 'geo', { label: 'IDs per cell', active: true }),
          edge('lbs-bc', 'lbs', 'bizc', { label: 'hydrate', active: true }),
          edge('biz-bc', 'biz', 'bizc', { label: 'read-through' }),
          edge('rep-bc', 'replica', 'bizc', { style: 'async', label: 'sync' }),
        ],
        [packet('u-lb'), packet('lb-lbs', { delayMs: 800 }), packet('lbs-geo', { delayMs: 1600 }), packet('lbs-bc', { delayMs: 2400 }), packet('rep-bc', { style: 'async', delayMs: 300 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'regions',
      short: 'Regions near diners',
      kind: 'technique',
      title: 'Deploy the location service in several regions',
      body: [
        'Run the location service in multiple regions and availability zones. Diners connect to a nearby region, so their requests travel less far.',
        'Dense areas can get their own region or several zones to spread the load. Some countries require user data to be used and stored locally. The book’s proposal is a region in that country plus DNS routing that points that country’s requests at it. DNS only picks the endpoint, though: keeping the data stored and processed in-country is a separate requirement on the region’s storage and services.',
      ],
      whatChanged: ['+ Regions and availability zones', '+ DNS endpoint selection by country (when required)', '+ In-country storage and processing (separate requirement)'],
      metrics: [metric('lat', 'Round trip to a near region', 'tens of ms', [], true)],
      facts: ['f5', 'f24'],
      scene: scene(
        'DNS answers each diner with the endpoint of their own region, and the request then goes straight to that region. DNS selects the endpoint; it does not by itself keep data in a country. Latencies are illustrative.',
        [
          node('dw', 'mobile', 'Diner, west', 0, 1, { state: 'active' }),
          node('de', 'mobile', 'Diner, east', 0, 6, { state: 'active' }),
          node('dns', 'dns', 'DNS', 4, 4, { sub: 'picks endpoint' }),
          node('rw', 'server', 'LBS, region A', 9, 1, { state: 'active' }),
          node('re', 'server', 'LBS, region B', 9, 6, { state: 'active' }),
        ],
        [
          edge('dw-d', 'dw', 'dns', { active: true }),
          edge('de-d', 'de', 'dns', { active: true }),
          edge('dw-rw', 'dw', 'rw', { active: true, label: 'west → A' }),
          edge('de-re', 'de', 're', { active: true, label: 'east → B' }),
        ],
        [
          packet('dw-d'),
          packet('dw-d', { style: 'response', reverse: true, delayMs: 700 }),
          packet('de-d', { delayMs: 300 }),
          packet('de-d', { style: 'response', reverse: true, delayMs: 1000 }),
          packet('dw-rw', { delayMs: 1500 }),
          packet('de-re', { delayMs: 1800 }),
        ],
        ['request', 'response'],
      ),
    }),
    step({
      id: 'end-to-end',
      short: 'One search, end to end',
      kind: 'case',
      title: 'Follow one 500 m search through the design',
      body: [
        '1) The diner sends location and a 500 m radius. 2) The load balancer forwards it to the LBS. 3) The LBS maps 500 m to geohash length 6. 4) It lists its own cell plus 8 neighbors, which covers a 500 m circle in the book’s example.',
        '5) It asks the geohash cache for each cell’s IDs, in parallel to cut latency. 6) It hydrates the businesses from the business cache, calculates distances, drops candidates outside 500 m, ranks the rest and returns them.',
        'Need “open now” or “restaurants only”? A few grid cells return a fairly small set, so you can fetch the IDs, hydrate them, then filter on fields stored in the business table.',
      ],
      callouts: [
        callout('good-to-know', 'Edits take the slow path', 'Business APIs are separate from the LBS. Because changes take effect the next day, a nightly job refreshes the cached business data.', ['f27']),
      ],
      facts: ['f9', 'f11', 'f21', 'f25', 'f26', 'f27', 'f29'],
      scene: scene(
        'The full design: load balancer, location service, business service, two caches, and a primary with replicas. The numbered search path is animated; business writes go to the primary, which replicates to the replicas, and the database cluster syncs into the caches.',
        [user(), lb({ state: 'active' }), lbs({ state: 'active', badge: '3–4: length 6 + 8 neighbors' }), biz(), geoCache({ state: 'active', badge: '5: parallel' }), bizCache({ state: 'active', badge: '6: hydrate' }), replica({ y: 3, x: 12 }), primary({ y: 7, x: 12 })],
        [
          edge('u-lb', 'user', 'lb', { active: true, label: '1' }),
          edge('lb-lbs', 'lb', 'lbs', { active: true, label: '2' }),
          edge('lb-biz', 'lb', 'biz'),
          edge('lbs-geo', 'lbs', 'geo', { active: true, bidirectional: true }),
          edge('lbs-bc', 'lbs', 'bizc', { active: true, bidirectional: true }),
          edge('biz-bc', 'biz', 'bizc'),
          edge('biz-pri', 'biz', 'primary', { label: 'write' }),
          edge('pri-rep', 'primary', 'replica', { style: 'replication' }),
          edge('rep-geo', 'replica', 'geo', { style: 'async', label: 'sync' }),
          edge('rep-bc', 'replica', 'bizc', { style: 'async', label: 'nightly sync' }),
        ],
        [
          packet('u-lb', { once: true }),
          packet('lb-lbs', { delayMs: 800, once: true }),
          packet('lbs-geo', { delayMs: 1600, once: true }),
          packet('lbs-bc', { delayMs: 2400, once: true }),
          packet('u-lb', { style: 'response', reverse: true, delayMs: 3400, once: true }),
        ],
        ['request', 'response', 'replication', 'async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Small index, many reads',
      body: [
        'A proximity service is read-heavy with rare, non-urgent edits. That lets a stateless location service scale horizontally and read from replicas, while a separate business service handles edits.',
        'A geohash index turns “near me” into a lookup of the cells covering the circle (9 in the book’s 500 m example) plus a distance check that drops anything outside the radius. In this design the index is small, so the book adds replicas rather than sharding it. If you add a cache, key it by geohash, not raw coordinates, and deploy regionally for latency and local privacy rules.',
      ],
      facts: ['f8', 'f9', 'f10', 'f11', 'f18', 'f20', 'f21', 'f24', 'f26', 'f29'],
      scene: scene(
        'The final proximity service design: searches read the caches, business writes go to the primary, the primary replicates to the replicas, and the database cluster syncs into the caches.',
        [user(), lb({ state: 'active' }), lbs({ state: 'active' }), biz({ state: 'active' }), geoCache({ state: 'active' }), bizCache({ state: 'active' }), replica({ y: 3, x: 12, state: 'active' }), primary({ y: 7, x: 12, state: 'active' })],
        [
          edge('u-lb', 'user', 'lb', { active: true }),
          edge('lb-lbs', 'lb', 'lbs', { active: true }),
          edge('lb-biz', 'lb', 'biz', { active: true }),
          edge('lbs-geo', 'lbs', 'geo', { active: true }),
          edge('lbs-bc', 'lbs', 'bizc', { active: true }),
          edge('biz-bc', 'biz', 'bizc'),
          edge('biz-pri', 'biz', 'primary', { active: true, label: 'write' }),
          edge('pri-rep', 'primary', 'replica', { style: 'replication' }),
          edge('rep-geo', 'replica', 'geo', { style: 'async' }),
          edge('rep-bc', 'replica', 'bizc', { style: 'async' }),
        ],
        [packet('u-lb'), packet('lb-lbs', { delayMs: 800 }), packet('lbs-geo', { delayMs: 1600 }), packet('biz-pri', { delayMs: 400 }), packet('pri-rep', { style: 'replication', delayMs: 1300 })],
        ['request', 'replication', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Searching and viewing businesses vastly outnumber edits, so the design optimizes the read path.',
      'Latitude and longitude ranges only select a bounding box: unindexed they scan the table, and separate indexes can return huge sets to intersect. A geospatial index narrows the candidates to a few cells, and a distance check removes those outside the radius.',
    ],
    when: [
      'Any “find places near a point within a radius” feature where the places rarely move.',
      'When edits can tolerate delay (here, new and updated businesses take effect the next day), so replica and cache lag is acceptable as long as changes still land by that deadline.',
    ],
    whenNot: [
      'When results must reflect changes in real time: this design leans on next-day updates for new and updated businesses, which is why lagging replicas and day-long cache entries are acceptable here. Live, moving locations need a push design (see the Nearby friends lesson).',
      'Don’t shard the geospatial index by default if it fits in one server’s working set; replicas are simpler.',
    ],
    how: [
      'Route `/search/nearby` to a stateless location service and `/businesses` to a business service.',
      'Store a `(geohash, business_id)` index; fetch every cell that covers the search circle (the matching cell plus its 8 neighbors in the 500 m example), then calculate distances and drop candidates outside the radius.',
      'Scale index reads with replicas; shard the business table by business ID if it outgrows one server.',
      'If benchmarks justify a cache, cache geohash → IDs and id → business, and deploy across regions.',
    ],
    tradeoffs: [
      'Replicas are simple but serve slightly stale data; that is usually acceptable here because updates need not be real-time, provided they still meet the next-day deadline.',
      'Caching adds memory, invalidation and cost; for a small in-memory dataset it may barely beat the database.',
      'Multiple regions bring users closer and help with local privacy laws, but you run and route between several deployments.',
    ],
    facts: ['f2', 'f4', 'f8', 'f9', 'f11', 'f12', 'f13', 'f15', 'f16', 'f18', 'f19', 'f21', 'f24', 'f26', 'f29'],
  },
  quiz: [
    {
      q: 'The book estimates a quadtree index at about 1.71 GB (a geohash index is similar), but one database server runs out of CPU under search traffic. What does the book recommend?',
      options: [
        'Shard the index by geohash across many servers',
        'Add read replicas to spread the read load',
        'Move the index to the client',
        'Rebuild the index every hour',
      ],
      answer: 1,
      explain: 'The index fits in a modern server’s working set, so there is no strong reason to shard it. Read replicas are simpler to build and maintain.',
      facts: ['f17', 'f18'],
    },
    {
      q: 'Why is a geohash a better cache key than the diner’s exact latitude and longitude?',
      options: [
        'Geohashes are always shorter strings',
        'Coordinates are encrypted on the phone',
        'Small movements change the coordinates, but nearby positions in one cell share a geohash',
        'The database cannot store coordinates',
      ],
      answer: 2,
      explain: 'Phone coordinates are estimates that shift slightly as you move. Every location within a grid cell maps to the same geohash, so lookups share one key.',
      facts: ['f20'],
    },
    {
      q: 'Why does the geo index store one row per (geohash, business_id) instead of one JSON array of IDs per geohash?',
      options: [
        'Inserts and deletes touch only their own row, so no change locks the whole cell’s list',
        'It uses less storage than an array',
        'It makes distance calculation unnecessary',
        'It removes the need for neighboring cells',
      ],
      answer: 0,
      explain: 'With an array, every change scans the array and locks the cell’s row. With a compound key, adding or removing a business is a simple insert or delete of its own row, with no lock on the shared list.',
      facts: ['f15'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A proximity service discovers nearby places such as restaurants, hotels, theaters and museums, for example finding the best restaurants nearby or the k nearest gas stations.", cite: "SDI2 ch17" },
    { id: 'f2', claim: "The chapter's functional scope: return all businesses for a user's location (latitude and longitude) and radius; let owners add, delete or update a business without real-time reflection; and let customers view a business's details.", cite: "SDI2 ch17" },
    { id: 'f3', claim: "In the chapter's scope discussion, the maximum radius is assumed to be 20 km, and the UI offers 0.5, 1, 2, 5 and 20 km.", cite: "SDI2 ch17" },
    { id: 'f4', claim: "In the chapter's scope discussion, an upfront business agreement makes newly added or updated businesses effective the next day.", cite: "SDI2 ch17" },
    { id: 'f5', claim: "Non-functional requirements: low latency, data privacy for sensitive location data (laws such as GDPR and CCPA), and high availability and scalability to handle traffic spikes at peak hours in dense areas.", cite: "SDI2 ch17" },
    { id: 'f6', claim: "The estimate assumes 100 million daily active users and 200 million businesses; at 5 searches per user per day and 10^5 seconds per day, search QPS is 100 million × 5 / 10^5 = 5,000.", cite: "SDI2 ch17" },
    { id: 'f7', claim: "The search endpoint is GET /v1/search/nearby with latitude, longitude and an optional radius (default 5,000 meters); real-life search results are usually paginated.", cite: "SDI2 ch17" },
    { id: 'f8', claim: "Read volume is high because searching nearby and viewing business details are very common, while adding, removing and editing businesses are infrequent; for a read-heavy system, a relational database such as MySQL can be a good fit.", cite: "SDI2 ch17" },
    { id: 'f9', claim: "The high-level design has a load balancer that routes by URL path to two parts: a location-based service (LBS) for /search/nearby and a business service for /businesses/{:id}.", cite: "SDI2 ch17" },
    { id: 'f10', claim: "The LBS is read-heavy with no write requests, has high QPS especially at peak hours in dense areas, and is stateless, so it is easy to scale horizontally; stateless services make it easy to add servers for peak traffic (e.g. mealtime) and remove them off-peak.", cite: "SDI2 ch17" },
    { id: 'f11', claim: "The database cluster can use a primary-secondary setup: the primary handles writes and replicas serve reads. Replication delay can make LBS reads differ from the primary, which is usually not an issue because business data need not be updated in real time.", cite: "SDI2 ch17" },
    { id: 'f12', claim: "The most intuitive but naive search draws a circle of the given radius and finds businesses inside it; the book's pseudo-SQL filters latitude BETWEEN my_lat ± radius AND longitude BETWEEN my_long ± radius, and that query is not efficient because it scans the whole table.", cite: "SDI2 ch17" },
    { id: 'f13', claim: "Indexes on the latitude and longitude columns do not help much: each dimension can still return a huge dataset, and intersecting the two datasets is not efficient.", cite: "SDI2 ch17" },
    { id: 'f14', claim: "The book uses geohash as its example index because of its simplicity, and suggests geohash or quadtree in an interview because S2 is more complicated to explain clearly.", cite: "SDI2 ch17" },
    { id: 'f15', claim: "The geospatial index table can store one row per (geohash, business_id). With a compound key of (geohash, business_id), adding and removing a business is very simple (the book says there is no need to lock anything), unlike a single row holding a JSON array of IDs, where an update or insert scans the whole array and locks the row to prevent concurrent updates.", cite: "SDI2 ch17" },
    { id: 'f16', claim: "The business table may not all fit on one server, so it is a good candidate for sharding; the easiest approach is to shard by business ID, which spreads load evenly and is easy to maintain.", cite: "SDI2 ch17" },
    { id: 'f17', claim: "The whole geospatial index is not large (the quadtree takes about 1.71 GB and a geohash index is similar), so it can fit in the working set of a modern database server. Depending on read volume, though, a single database server might not have enough CPU or network bandwidth for all reads.", cite: "SDI2 ch17" },
    { id: 'f18', claim: "A common mistake is to jump to sharding the geospatial index without considering its size. Sharding is complicated (logic moves into the application layer), so in this case a series of read replicas is recommended to spread the read load.", cite: "SDI2 ch17" },
    { id: 'f19', claim: "Caching is not an obvious win here: the read-heavy dataset is relatively small and fits in the working set of a modern database server, so queries are not I/O bound, and read replicas can add throughput. It needs careful benchmarking and cost analysis.", cite: "SDI2 ch17" },
    { id: 'f20', claim: "Raw location coordinates make a poor cache key because phone coordinates are estimates and small movements change them; a geohash works well as the key because all businesses within a grid map to the same geohash.", cite: "SDI2 ch17" },
    { id: 'f21', claim: "Two kinds of data are cached: geohash → list of business IDs in the grid, and business_id → business object. The ID lists are precomputed because business data is relatively stable.", cite: "SDI2 ch17" },
    { id: 'f22', claim: "In the cache example, a miss runs the SQL query and stores the result with a \"1d\" expiry; when a business is added, edited or deleted, the database is updated and the cache invalidated.", cite: "SDI2 ch17" },
    { id: 'f23', claim: "The cache section lists four client radii (500 m, 1 km, 2 km and 5 km) and caches ID lists at three geohash precisions (lengths 4, 5 and 6); for 200 million businesses at 8 bytes per ID, the Redis values need about 5 GB (keys negligible), which one modern Redis server could hold from a memory perspective; a Redis cluster is still deployed globally for availability and lower cross-continent latency.", cite: "SDI2 ch17" },
    { id: 'f24', claim: "Deploying the LBS in multiple regions and availability zones brings users physically closer and spreads traffic in dense regions. For privacy laws, some countries may require user data to be used and stored locally; then a region can be set up in that country, with DNS routing restricting all requests from the country to that region.", cite: "SDI2 ch17" },
    { id: 'f25', claim: "To filter by opening time or business type, the result from a small grid is relatively small, so it is acceptable to fetch business IDs first, hydrate the business objects, then filter them.", cite: "SDI2 ch17" },
    { id: 'f26', claim: "Search flow in the final design: the LBS maps the radius to a geohash length (500 m → 6), adds the 8 neighboring geohashes, fetches business IDs for each geohash from the \"Geohash\" Redis cache (in parallel to reduce latency), hydrates them from the \"Business info\" cache, then calculates distances, ranks and returns results.", cite: "SDI2 ch17" },
    { id: 'f27', claim: "Business-related APIs are separate from the LBS. The business service reads through the \"Business info\" cache and fills it from the database on a miss; because changes take effect the next day, cached business data is updated by a nightly job.", cite: "SDI2 ch17" },
    { id: 'f28', claim: "The business service handles two kinds of requests: owners creating, updating or deleting businesses (mainly writes, with low QPS) and customers viewing business details (high QPS at peak hours).", cite: "SDI2 ch17" },
    { id: 'f29', claim: "Table 5 maps the radius to the minimal geohash length that covers the whole search circle: 0.5 km → 6, 1 km and 2 km → 5, 5 km and 20 km → 4. Table 4 gives grid sizes of about 39.1 km × 19.5 km at length 4, 4.9 km × 4.9 km at length 5 and 1.2 km × 609.4 m at length 6. The book notes edge cases at geohash boundaries.", cite: "SDI2 ch17" },
  ],
}

export default lesson
