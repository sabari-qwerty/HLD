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

// Layout follows the book's high-level design (SDI2 ch19, Figures 7, 10, 15, 17). Positions are not meaningful.
const phone = (extra: Partial<DNode> = {}) => node('phone', 'mobile', 'Phone', 1, 4, { state: 'active', ...extra })
const lb = (extra: Partial<DNode> = {}) => node('lb', 'loadbalancer', 'Load balancer', 4, 4, extra)
const cdn = (extra: Partial<DNode> = {}) => node('cdn', 'cdn', 'CDN', 4, 1, extra)
const tiles = (extra: Partial<DNode> = {}) => node('tiles', 'storage', 'Map tiles', 8, 1, { sub: 'precomputed', ...extra })
const loc = (extra: Partial<DNode> = {}) => node('loc', 'service', 'Location service', 7, 4, extra)
const locdb = (extra: Partial<DNode> = {}) => node('locdb', 'database', 'Location DB', 10, 4, { sub: 'Cassandra-style', ...extra })
const nav = (extra: Partial<DNode> = {}) => node('nav', 'service', 'Navigation', 7, 7, extra)

const lesson: Lesson = {
  num: 106,
  slug: 'google-maps',
  title: 'Google Maps',
  summary: 'Design a maps and navigation backend: precomputed map tiles on a CDN, batched location updates into a write-heavy store, and routing over tiled road graphs.',
  level: 'Advanced',
  minutes: 16,
  prereqs: ['cdns', 'geospatial-indexes', 'sharding'],
  learn: [
    'Why map images are precomputed tiles on a CDN',
    'Batch location updates to cut write load',
    'Fan one location stream out to many services',
    'Split the road graph into routing tiles',
    'Route, estimate ETA, rank, then push updates',
  ],
  steps: [
    step({
      id: 'scope',
      short: 'Scope the problem',
      kind: 'problem',
      title: 'A map app for a billion daily users',
      body: [
        'In the book’s interview, the system has **1 billion daily active users**, mostly on phones. It needs three features: report the user’s location, give directions with an arrival time (ETA), and draw the map.',
        'Directions must be accurate, the map must scroll smoothly, and the app should use as little mobile data and battery as possible.',
      ],
      callouts: [
        callout('key-idea', 'Three paths, three designs', 'The book’s high-level design gives each feature its own path. Location updates turn out to be a heavy write problem, map drawing a problem of serving lots of images, and navigation a problem of searching a huge road graph.', ['f31', 'f11', 'f15', 'f22']),
      ],
      metrics: [metric('dau', 'Daily users (book scope)', '1 billion', ['f1'], true)],
      facts: ['f1', 'f2', 'f31'],
      scene: scene(
        'A phone talks to a load balancer, which sends work to a location service and a navigation service. This follows the book’s high-level design (Figure 7).',
        [phone(), lb({ state: 'active' }), loc(), nav()],
        [edge('p-lb', 'phone', 'lb', { active: true }), edge('lb-loc', 'lb', 'loc', { label: 'location' }), edge('lb-nav', 'lb', 'nav', { label: 'directions' })],
        [packet('p-lb'), packet('lb-loc', { delayMs: 900 }), packet('lb-nav', { delayMs: 900 })],
        ['request'],
      ),
    }),
    step({
      id: 'render-on-demand',
      short: 'Draw each map live',
      kind: 'naive',
      title: 'First try: draw the map image when asked',
      body: [
        'The phone sends its location and zoom level. A server looks up the nearby roads, draws a picture of that area, and sends it back.',
        'It is simple. Every request gets exactly the picture it asked for.',
      ],
      whatChanged: ['+ Map render server (builds images on the fly)'],
      facts: ['f15'],
      scene: scene(
        'Every map request goes to a render server that builds the image on the spot. The zoom level shown is illustrative.',
        [phone(), lb({ state: 'active' }), node('render', 'server', 'Render server', 8, 4, { state: 'active', sub: 'draws on demand' })],
        [edge('p-lb', 'phone', 'lb', { label: 'map at my spot, zoom 15', active: true }), edge('lb-r', 'lb', 'render', { active: true, bidirectional: true })],
        [packet('p-lb'), packet('lb-r', { delayMs: 900 }), packet('lb-r', { style: 'response', reverse: true, delayMs: 1800 })],
      ),
    }),
    step({
      id: 'render-breaks',
      short: 'Render farm melts',
      kind: 'break',
      title: 'Endless combinations, nothing cached',
      body: [
        'There is an endless number of location and zoom combinations. Drawing each one live puts a huge load on the servers, and because every image is built fresh, it is hard to cache anything.',
        'The data is also enormous. In the book’s estimate, the most detailed zoom level alone has about 4.4 trillion tiles. All levels together come to roughly **100 PB** of images.',
      ],
      callouts: [
        callout('good-to-know', 'Where 100 PB comes from', 'About 100 KB per tile times 4.4 trillion tiles is about 440 PB. Oceans and deserts compress well, which conservatively cuts that to 44–88 PB (the book picks 50 PB). The lower zoom levels bring the total to about 67 PB, and the book plans for roughly 100 PB.', ['f6', 'f7']),
      ],
      metrics: [metric('size', 'All map tiles (book est.)', '~100 PB', ['f7'], true)],
      facts: ['f6', 'f7', 'f15'],
      scene: scene(
        'The render server turns red under load while requests pile up.',
        [phone(), lb({ state: 'active' }), node('render', 'server', 'Render server', 8, 4, { state: 'failed', badge: 'overloaded' })],
        [edge('p-lb', 'phone', 'lb', { active: true }), edge('lb-r', 'lb', 'render', { active: true, style: 'error' })],
        [packet('p-lb', { count: 3 }), packet('lb-r', { delayMs: 900, style: 'error', dropAt: 0.8, count: 3 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'tiles-cdn',
      short: 'Precomputed tiles',
      kind: 'technique',
      title: 'Cut the world into tiles, once, and put them on a CDN',
      body: [
        'Split the world into small square **tiles**, with a separate set for each zoom level. Zoom level 0 is the whole world in one 256×256 image. Each level up doubles the tiles in both directions. The book’s table runs from zoom level 0 through 21.',
        'Draw every tile ahead of time. Each tile covers a fixed grid square named by its **geohash**. The phone works out which tiles cover its screen, downloads only those, and stitches them together. A CDN serves them. When a CDN point of presence (POP) gets a request for a tile it does not have, it fetches the tile from the origin, then serves later requests from its own copy while that copy stays cached.',
      ],
      callouts: [
        callout('key-idea', 'Static means cacheable', 'Precomputed tiles never change per request, so the nearest CDN point of presence can serve them. The book’s figure shows 300 ms from the origin versus 10 ms from a nearby POP.', ['f16', 'f17']),
        callout('good-to-know', 'Cache on the phone too', 'Keeping mobile data low is a goal. People often drive similar routes each day, so caching tiles on the phone would likely cut the data used a lot.', ['f2', 'f18']),
      ],
      whatChanged: ['− Render server', '+ Precomputed tile store (origin)', '+ CDN in front of it'],
      metrics: [
        metric('far', 'From origin (book figure)', '300 ms', ['f17']),
        metric('near', 'From nearby POP (book figure)', '10 ms', ['f17'], true),
      ],
      facts: ['f3', 'f4', 'f5', 'f16', 'f17', 'f18'],
      scene: scene(
        'The phone fetches tiles from the CDN. On a cache miss, the POP pulls the tile from the precomputed tile store and keeps a copy for later requests.',
        [phone(), cdn({ state: 'active', badge: 'cached tiles' }), tiles(), lb(), loc({ state: 'dimmed' }), nav({ state: 'dimmed' })],
        [
          edge('p-cdn', 'phone', 'cdn', { label: 'tile 9q9hvu.png', active: true, bidirectional: true }),
          edge('cdn-t', 'cdn', 'tiles', { label: 'on cache miss', style: 'async' }),
          edge('p-lb', 'phone', 'lb'),
        ],
        [packet('p-cdn'), packet('p-cdn', { style: 'response', reverse: true, delayMs: 900 }), packet('cdn-t', { style: 'async', delayMs: 300, once: true })],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'tile-urls',
      short: 'Who builds tile URLs?',
      kind: 'tradeoff',
      title: 'Compute tile URLs on the phone, or ask a tile service?',
      body: [
        'Turning a location and zoom level into a geohash is cheap, so the phone can build tile URLs itself. But then the encoding is hardcoded in every app on every platform. Changing it means shipping a mobile release, which is slow and somewhat risky.',
        'The alternative is a small **map tile service**. It takes the location and zoom level and returns 9 URLs: the tile under the user plus its eight neighbours. It adds one hop but makes the encoding easy to change.',
      ],
      callouts: [
        callout('good-to-know', 'Vector tiles', 'A possible improvement is to send paths and polygons instead of images. Vector data compresses much better, and it zooms smoothly instead of turning pixelated.', ['f21']),
      ],
      whatChanged: ['+ Map tile service (optional)'],
      facts: ['f20', 'f21'],
      scene: scene(
        'The phone asks the tile service for 9 tile URLs, then downloads those tiles from the CDN.',
        [phone(), cdn({ state: 'active' }), tiles(), lb({ state: 'active' }), node('tilesvc', 'service', 'Map tile service', 7, 4, { state: 'new', sub: 'builds URLs' }), nav({ state: 'dimmed' })],
        [
          edge('p-lb', 'phone', 'lb', { label: '① where + zoom', active: true }),
          edge('lb-ts', 'lb', 'tilesvc', { active: true, bidirectional: true }),
          edge('p-cdn', 'phone', 'cdn', { label: '② 9 tiles', active: true }),
          edge('cdn-t', 'cdn', 'tiles', { style: 'async' }),
        ],
        [packet('p-lb'), packet('lb-ts', { delayMs: 900 }), packet('lb-ts', { style: 'response', reverse: true, delayMs: 1800 }), packet('p-cdn', { delayMs: 2700, count: 3 })],
      ),
    }),
    step({
      id: 'batch-locations',
      short: 'Batch location updates',
      kind: 'technique',
      title: '3 million update requests a second? Send them in batches',
      body: [
        'In the book’s estimate, 1 billion users each navigating 35 minutes a week gives 5 billion navigation minutes a day. If every phone sent its GPS position every second, that would be about **3 million location update requests per second**.',
        'Phones don’t need to send every point right away. They can record a point every second and send a batch every 15 seconds, so each request carries 15 points. With that, the book gets 200,000 update requests per second on average and about 1 million at peak. The book says the write volume is still very high, so the store must be built for heavy writes and scale out, such as Cassandra.',
      ],
      callouts: [
        callout('key-idea', 'Pick availability for location', 'A position is stale the moment the next one arrives, so the book favours availability over consistency. The key is (user_id, timestamp): user_id picks the partition, and timestamp sorts rows inside it, so the latest position and a time range for one user are both cheap to read.', ['f12', 'f13']),
      ],
      whatChanged: ['+ Client-side batching (every 15 s in the book)', '+ Write-heavy location DB'],
      metrics: [
        metric('raw', 'Requests, every second (book est.)', '3 M QPS', ['f8']),
        metric('batched', 'Batched requests, avg / peak (book est.)', '200 k / 1 M QPS', ['f9'], true),
      ],
      facts: ['f8', 'f9', 'f10', 'f11', 'f12', 'f13'],
      scene: scene(
        'The phone sends one batch of locations through the load balancer to the location service, which writes them to the location database.',
        [phone({ badge: 'batch of 15 points' }), lb({ state: 'active' }), loc({ state: 'active' }), locdb({ state: 'active' })],
        [
          edge('p-lb', 'phone', 'lb', { label: 'POST /v1/locations', active: true }),
          edge('lb-loc', 'lb', 'loc', { active: true }),
          edge('loc-db', 'loc', 'locdb', { label: 'append', active: true }),
        ],
        [packet('p-lb', { delayMs: 0, once: false }), packet('lb-loc', { delayMs: 900 }), packet('loc-db', { delayMs: 1800 })],
        ['request'],
      ),
    }),
    step({
      id: 'location-stream',
      short: 'One stream, many uses',
      kind: 'technique',
      title: 'Publish every location to a stream',
      body: [
        'Location data has many uses beyond “where am I”. It shows live traffic, reveals new or closed roads, and improves the map over time.',
        'So the location service also writes each update to a message queue such as Kafka. A traffic service keeps a live traffic database up to date. A routing tile processor updates road data when roads open or close. Other services, such as analytics, can read the same stream.',
      ],
      whatChanged: ['+ Kafka-style location stream', '+ Traffic updater', '+ Routing tile processor'],
      facts: ['f14'],
      scene: scene(
        'The location service writes to the database and also to a stream. A traffic updater and a routing tile processor read the stream.',
        [
          phone({ state: 'idle' }), loc({ x: 4, state: 'active' }), locdb({ x: 4, y: 7 }),
          node('stream', 'topic', 'Location stream', 7, 4, { state: 'new' }),
          node('traffic', 'worker', 'Traffic updater', 10, 2, { state: 'active' }),
          node('rtp', 'worker', 'Routing tile processor', 10, 6, { state: 'active' }),
        ],
        [
          edge('p-loc', 'phone', 'loc', { active: true }),
          edge('loc-db', 'loc', 'locdb'),
          edge('loc-s', 'loc', 'stream', { style: 'async', active: true }),
          edge('s-t', 'stream', 'traffic', { style: 'async', active: true, label: 'live traffic' }),
          edge('s-r', 'stream', 'rtp', { style: 'async', active: true, label: 'new / closed roads' }),
        ],
        [packet('p-loc'), packet('loc-s', { style: 'async', delayMs: 900 }), packet('s-t', { style: 'async', delayMs: 1800 }), packet('s-r', { style: 'async', delayMs: 1800 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'world-graph',
      short: 'One giant road graph',
      kind: 'break',
      title: 'Routing over the whole planet at once doesn’t fit',
      body: [
        'Most routing algorithms are variations of Dijkstra’s algorithm or A*. They run on a graph where intersections are nodes and roads are edges.',
        'Their speed is extremely sensitive to the size of the graph. Loading every road on Earth as one graph would use too much memory and would likely be too large to search efficiently.',
      ],
      facts: ['f22'],
      scene: scene(
        'A route planner tries to load the whole world road graph into one server and runs out of memory.',
        [nav({ x: 2, y: 4, state: 'active' }), node('planner', 'server', 'Route planner', 6, 4, { state: 'failed', badge: 'out of memory' }), node('graph', 'database', 'World road graph', 10, 4, { sub: 'every road on Earth' })],
        [edge('n-p', 'nav', 'planner', { active: true }), edge('p-g', 'planner', 'graph', { label: 'load everything', style: 'error', active: true })],
        [packet('n-p'), packet('p-g', { style: 'error', delayMs: 900, dropAt: 0.6 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'routing-tiles',
      short: 'Routing tiles',
      kind: 'technique',
      title: 'Tile the road graph too, in three levels',
      body: [
        'Use the same grid trick as map tiles. Each small grid square becomes a **routing tile**: a small graph of the intersections and roads inside it, plus references to the tiles it connects to. The router loads tiles on demand as its search grows, so it uses far less memory and runs faster.',
        'There are typically three levels. Small tiles hold local roads, bigger tiles hold arterial roads between districts, and large tiles hold only highways between cities. Links between levels, such as a freeway entrance, let a long route jump up to the highway tiles.',
      ],
      callouts: [
        callout('good-to-know', 'Where tiles live', 'An offline job turns raw road data into routing tiles. They are stored in object storage, organized by geohash so a lat/lng finds its tile fast, and cached aggressively on the routing servers. A database would only be an expensive place to keep the bytes.', ['f25']),
      ],
      whatChanged: ['+ Routing tiles in object storage', '+ 3 levels: local, arterial, highway'],
      facts: ['f23', 'f24', 'f25', 'f26'],
      scene: scene(
        'The shortest-path service runs an A* variant. It loads the origin routing tile, then neighbouring tiles, then a highway tile as needed, from object storage or its local cache. The three tile levels follow the book; the specific tiles are illustrative.',
        [
          node('sp', 'service', 'Shortest path', 2, 4, { state: 'active', sub: 'A* variant' }),
          node('t-local', 'storage', 'Local tiles', 7, 1, { state: 'active', sub: 'small' }),
          node('t-art', 'storage', 'Arterial tiles', 7, 4, { sub: 'bigger' }),
          node('t-hwy', 'storage', 'Highway tiles', 7, 7, { state: 'active', sub: 'large' }),
          node('cache', 'cache', 'Tile cache', 11, 4, { sub: 'on routing hosts' }),
        ],
        [
          edge('sp-l', 'sp', 't-local', { label: 'origin tile', active: true }),
          edge('sp-a', 'sp', 't-art'),
          edge('sp-h', 'sp', 't-hwy', { label: 'jump to highway', active: true }),
          edge('l-c', 't-local', 'cache', { style: 'async' }),
          edge('h-c', 't-hwy', 'cache', { style: 'async' }),
        ],
        [packet('sp-l'), packet('sp-h', { delayMs: 1000 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'navigation-pipeline',
      short: 'Route, ETA, rank',
      kind: 'technique',
      title: 'The navigation pipeline',
      body: [
        'The navigation service first **geocodes** the origin and destination, turning addresses into lat/lng pairs. A geocoding service looks them up in a geocoding database, which is read often and written rarely, so a key-value store such as Redis fits.',
        'The route planner asks the shortest-path service for the top-k paths. These ignore traffic, and the road graph rarely changes, so caching them could help. The ETA service predicts a time for each path from live and historical traffic. The ranker applies filters such as “avoid tolls” and returns the fastest few.',
      ],
      whatChanged: ['+ Geocoding service', '+ Route planner → shortest path, ETA, ranker'],
      facts: ['f26', 'f27', 'f28', 'f32'],
      scene: scene(
        'The phone sends a GET /v1/nav request with origin and destination. The navigation service asks the geocoding service to turn the addresses into lat/lng, then the route planner calls shortest path, ETA and the ranker in turn.',
        [
          phone({ x: 1, y: 1 }),
          node('nav', 'service', 'Navigation', 4, 1, { state: 'active' }),
          node('geosvc', 'service', 'Geocoding service', 8, 1),
          node('geo', 'cache', 'Geocoding DB', 11, 1, { sub: 'key-value' }),
          node('planner', 'service', 'Route planner', 4, 4, { state: 'active' }),
          node('sp', 'service', 'Shortest path', 1, 7),
          node('eta', 'service', 'ETA', 4, 7, { sub: 'ML on traffic' }),
          node('rank', 'service', 'Ranker', 8, 7, { sub: 'filters' }),
          node('tdb', 'database', 'Traffic DB', 11, 4),
        ],
        [
          edge('p-n', 'phone', 'nav', { label: 'GET /v1/nav', active: true }),
          edge('n-gs', 'nav', 'geosvc', { label: 'address → lat/lng', active: true }),
          edge('gs-g', 'geosvc', 'geo', { active: true }),
          edge('n-p', 'nav', 'planner', { active: true }),
          edge('p-sp', 'planner', 'sp', { label: 'top-k paths' }),
          edge('p-eta', 'planner', 'eta'),
          edge('p-r', 'planner', 'rank'),
          edge('eta-t', 'eta', 'tdb', { style: 'async' }),
        ],
        [
          packet('p-n'), packet('n-gs', { delayMs: 700 }), packet('gs-g', { delayMs: 1050 }), packet('n-p', { delayMs: 1400 }),
          packet('p-sp', { delayMs: 2100 }), packet('p-eta', { delayMs: 2800 }), packet('p-r', { delayMs: 3500 }),
        ],
      ),
    }),
    step({
      id: 'adaptive-eta',
      short: 'Adaptive ETA',
      kind: 'case',
      title: 'Traffic changed: who needs a new route?',
      body: [
        'An accident blocks one routing tile. A naive check scans every active user’s list of tiles, which costs O(n×m) for n users with routes m tiles long.',
        'Instead, store each user’s current tile plus the bigger tile that contains it, then the next bigger one, until the tile also contains the destination. If the incident is not inside a user’s last, biggest tile, that user is not affected. This quickly filters out many users. It is only a first filter: a tile inside that big tile may still be off the user’s route, so the remaining users are then checked against their actual routes. The server pushes new ETAs over a **WebSocket**.',
      ],
      callouts: [
        callout('warning', 'Why not mobile push notifications?', 'Native mobile push notifications carry a small payload (4,096 bytes on iOS) and do not reach web apps. WebSocket beats long polling because it is light on servers. Between WebSocket and SSE, both can work; the book leans toward WebSocket because it works in both directions.', ['f30']),
      ],
      whatChanged: ['+ Adaptive ETA service', '+ Active-users store', '+ WebSocket push'],
      facts: ['f29', 'f30'],
      scene: scene(
        'The traffic updater flags an incident. The adaptive ETA service uses each user’s biggest tile as a first filter, checks the remaining users’ routes, and pushes a new ETA to an affected phone over a WebSocket. The +6 min delay is illustrative.',
        [
          phone({ x: 1, y: 4, badge: 'new ETA +6 min' }),
          node('ws', 'gateway', 'WebSocket', 4, 4, { state: 'active' }),
          node('adaptive', 'service', 'Adaptive ETA', 7, 4, { state: 'new' }),
          node('active', 'database', 'Active users', 7, 7, { sub: 'tile chain per user' }),
          node('traffic', 'worker', 'Traffic updater', 10, 1, { state: 'active', badge: 'incident in tile r_2' }),
        ],
        [
          edge('t-a', 'traffic', 'adaptive', { style: 'async', active: true }),
          edge('a-db', 'adaptive', 'active', { label: 'inside last tile? then on route?', active: true, bidirectional: true }),
          edge('a-ws', 'adaptive', 'ws', { style: 'response', active: true }),
          edge('ws-p', 'ws', 'phone', { style: 'response', active: true, bidirectional: true }),
        ],
        [packet('t-a', { style: 'async' }), packet('a-db', { delayMs: 900 }), packet('a-ws', { style: 'response', delayMs: 1800 }), packet('ws-p', { style: 'response', delayMs: 2700 })],
        ['request', 'response', 'async'],
      ),
      metrics: [metric('eta', 'Delay pushed', '+6 min')],
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'The whole design',
      body: [
        '**Map rendering:** precomputed tiles per zoom level, named by geohash, served from a CDN.',
        '**Location:** phones batch points, a write-heavy store keeps them by (user, time), and a stream feeds traffic and road updates.',
        '**Navigation:** geocode, search hierarchical routing tiles, predict ETA, rank, and push changes over a WebSocket.',
      ],
      facts: ['f10', 'f11', 'f13', 'f14', 'f16', 'f23', 'f24', 'f26', 'f27', 'f28', 'f30'],
      scene: scene(
        'The final design: CDN tiles, the location path with its stream, and the navigation path.',
        [
          phone(), cdn({ state: 'active' }), tiles(), lb({ state: 'active' }), loc({ state: 'active' }), locdb(),
          node('stream', 'topic', 'Location stream', 10, 7),
          nav({ state: 'active' }),
        ],
        [
          edge('p-cdn', 'phone', 'cdn', { active: true }),
          edge('cdn-t', 'cdn', 'tiles', { style: 'async' }),
          edge('p-lb', 'phone', 'lb', { active: true }),
          edge('lb-loc', 'lb', 'loc', { active: true }),
          edge('loc-db', 'loc', 'locdb'),
          edge('loc-s', 'loc', 'stream', { style: 'async' }),
          edge('lb-nav', 'lb', 'nav', { active: true }),
        ],
        [packet('p-cdn'), packet('p-lb', { delayMs: 300 }), packet('lb-loc', { delayMs: 1200 }), packet('lb-nav', { delayMs: 1200 }), packet('loc-s', { style: 'async', delayMs: 2100 })],
        ['request', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'Precomputed, static tiles can be cached on a CDN; tiles drawn on demand overload servers and are hard to cache.',
      'Location writes are huge even after batching, so they need a write-optimized, horizontally scalable store.',
      'Routing algorithms slow down sharply as the graph grows, so the book’s approach is to split the road graph into routing tiles loaded on demand, keeping the graph in memory small.',
    ],
    when: [
      'Content that is the same for every user, such as the book’s map tiles, fits precompute-and-cache on a CDN.',
      'High-volume, quickly stale data such as live positions fits an availability-first, write-heavy store.',
      'When one event stream has many consumers (traffic, road updates, analytics), publish it to a log-based queue.',
    ],
    whenNot: [
      'Don’t hardcode the tile-URL algorithm in clients if you might change it; a small tile service keeps that flexible.',
      'Don’t store routing tiles as database rows when you need none of the database features; object storage is cheaper.',
    ],
    how: [
      'Generate tiles per zoom level, key them by geohash, and serve them through a CDN.',
      'Batch GPS points on the phone and write them under a (user_id, timestamp) key.',
      'Publish locations to a stream so traffic and routing-tile updaters can read them.',
      'Run an A* variant over hierarchical routing tiles, then ETA and rank the candidates.',
    ],
    tradeoffs: [
      'Client-side batching cuts location update requests a lot (about 3 M → 200 k QPS at 15 s in the book’s estimate), though each request now carries many points; the interval can depend on how fast the user moves.',
      'Client-side tile URLs save a hop; a tile service costs a hop but is easier to change.',
      'The book favours availability over consistency for location data, because a position goes stale as soon as the next update arrives.',
    ],
    facts: ['f8', 'f9', 'f10', 'f11', 'f12', 'f13', 'f14', 'f15', 'f16', 'f20', 'f22', 'f23', 'f24', 'f25', 'f26', 'f27'],
  },
  quiz: [
    {
      q: 'Why does the book precompute map tiles instead of drawing them per request?',
      options: [
        'Drawing per request is less accurate',
        'Precomputed tiles are static, so a CDN can cache and serve them; live drawing overloads servers and is hard to cache',
        'Phones cannot display images drawn by servers',
        'Precomputed tiles need less total storage',
      ],
      answer: 1,
      explain: 'Endless location and zoom combinations put a huge load on render servers, and freshly drawn images are hard to cache. Static tiles can be served from the nearest CDN POP.',
      facts: ['f15', 'f16', 'f17'],
    },
    {
      q: 'In the book’s estimate, what happens to location update requests per second when phones batch updates every 15 seconds instead of sending every second?',
      options: [
        'It stays at about 3 million',
        'It drops from about 3 million to about 200,000 on average',
        'It drops to about 15,000',
        'It rises because batches are larger',
      ],
      answer: 1,
      explain: 'Each request now carries 15 points, so 3 million requests per second divided by 15 is 200,000 on average. Assuming peak is five times average, the book gets about 1 million requests per second at peak.',
      facts: ['f8', 'f9'],
    },
    {
      q: 'What are routing tiles?',
      options: [
        'PNG images of roads at each zoom level',
        'Small road graphs for grid squares that reference neighbouring tiles and load on demand',
        'Cached copies of popular routes',
        'Rows in the location table',
      ],
      answer: 1,
      explain: 'Each routing tile holds the intersections and roads in its square, plus links to the tiles it connects to, so the router loads only what its search needs.',
      facts: ['f23'],
    },
  ],
  sources: [
    { id: 'f1', claim: "In the book's interview the maps system is scoped to 1 billion daily active users and three features (user location update, navigation including ETA, and map rendering), with mobile phones as the main devices.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f2', claim: "The non-functional requirements are accuracy (no wrong directions), very smooth map rendering on the client, using as little mobile data and battery as possible, and general availability and scalability.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f3', claim: "Map rendering is built on tiling: instead of one large image, the world is split into small tiles; the client downloads only the tiles for the user's area and stitches them together like a mosaic, and there is a distinct set of tiles for each zoom level so the client picks the set that matches its viewport.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f4', claim: "Zoomed all the way out, the client would download a single tile at the lowest zoom level, the whole world in one 256x256 pixel image, rather than hundreds of thousands of tiles from a very high zoom level.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f5', claim: "Level 0 is one 256x256 tile; each zoom increment doubles the number of tiles both north-south and east-west while each tile stays 256x256 pixels. The book says the design uses 21 zoom levels, and its Table 1 lists levels 0 through 21, with level 21 the highest.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f6', claim: "In the book's estimate, zoom level 21 has about 4.4 trillion tiles (Table 1 lists 4,398,046,511,104); assuming about 100 KB per compressed 256x256 PNG tile, that one level needs about 440 PB.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f7', claim: "Because about 90% of the world's surface is natural, mostly uninhabited and highly compressible as images, the estimate is conservatively cut by 80–90% to 44–88 PB (rounded to 50 PB); adding the lower zoom levels, each about 4x smaller, gives roughly 67 PB, so the book plans for roughly 100 PB of map tiles.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f8', claim: "Assuming 1 billion DAU who each navigate 35 minutes per week gives 5 billion navigation minutes per day; sending a GPS update every second would mean 300 billion requests per day, or about 3 million QPS.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f9', claim: "The client may not need to send a GPS update every second; it can batch updates and send them much less often (for example every 15 or 30 seconds, possibly depending on how fast the user moves). With a 15-second batch the book gets 200,000 location update requests per second, and assuming peak is five times average, 1 million peak QPS.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f10', claim: "In the book's example (Figure 9) the client records a location every second but sends them to the server as a batch every 15 seconds, which significantly reduces the total update traffic.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f11', claim: "Even with batching the write volume is still very high, so the location store needs a database optimized for high write volume and highly scalable, such as Cassandra; HTTP with keep-alive is suggested, for example POST /v1/locations with a JSON array of (latitude, longitude, timestamp) tuples.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f12', claim: "A user's location becomes stale as soon as a new update arrives, so the book prioritizes availability over consistency (choosing availability and partition tolerance under CAP), and suggests Cassandra as a good fit.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f13', claim: "The location table key is (user_id, timestamp) with user_id as the partition key and timestamp as the clustering key, so a user's latest position can be read quickly and one user's locations within a time range are retrieved efficiently.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f14', claim: "Besides writing current locations to the database, the location service logs them into a message queue such as Kafka; for instance the live traffic service updates the traffic database, the routing tile processing service detects new or closed roads and updates routing tiles, and other services can tap the same stream.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f15', claim: "Option 1, having the server build each map tile on the fly from the client's location and zoom level, has severe disadvantages: it puts a huge load on the server cluster, and dynamically generated tiles are hard to cache.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f16', claim: "Option 2 serves a pre-generated, static set of tiles per zoom level, each covering a fixed grid from a subdivision scheme like geohashing and identified by its geohash; a CDN serves them: if the CDN has not yet served a tile, it fetches a copy from the origin, caches it locally and returns it, and on later requests, even from different users, it returns its cached copy without contacting the origin.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f17', claim: "Serving tiles from the nearest CDN point of presence is more scalable and performant, and the static tiles are highly cacheable; the book's Figure 11 illustrates this as 300 ms without a CDN versus 10 ms with one.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f18', claim: "In the book's data-usage estimate (no client-side caching), a user moving at 30 km/h with 100 KB images each covering 200m x 200m needs 25 images (2.5 MB) per square km, which the book turns into about 75 MB per hour or 1.25 MB per minute without stating how wide an area around the route is fetched; because a user's routes are often similar each day, client-side caching would likely lower this a lot.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f19', claim: "For CDN traffic, 5 billion navigation minutes x 1.25 MB is 6.25 billion MB per day, or about 62,500 MB per second (rounding a day to 10^5 seconds); assuming 200 POPs and traffic spread evenly, each would serve a few hundred MB per second on average.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f20', claim: "The client can compute a tile's geohash URL from its lat/lng and zoom level, but that hardcodes the algorithm in every client, and shipping mobile app changes is time-consuming and somewhat risky; the alternative is a simple map tile service that returns 9 tile URLs (the tile plus its eight neighbours), trading a service hop for operational flexibility.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f21', claim: "One potential improvement is sending vector data (paths and polygons) instead of images: vector data compresses much better than images, saving substantial bandwidth, and it zooms smoothly instead of looking stretched and pixelated.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f22', claim: "Most routing algorithms are variations of Dijkstra's or A* and run on a graph where intersections are nodes and roads are edges; their performance is extremely sensitive to graph size, and the whole world's roads as one graph would consume too much memory and likely be too large to run efficiently.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f23', claim: "Using a geohash-like subdivision, the world is split into small grids whose roads become small graphs called routing tiles; each tile references the tiles it connects to, and loading tiles on demand significantly reduces memory use and improves pathfinding performance.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f24', claim: "There are typically three sets of routing tiles: small tiles with only local roads, bigger tiles with arterial roads connecting districts, and large tiles with only major highways connecting cities and states, with edges that can link a node in one level to a node in another (such as a freeway entrance).", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f25', claim: "A periodic offline routing tile processing service turns the raw road data into routing tiles; the book stores them in object storage like S3, cached aggressively on the routing service, because a database would just be an expensive store whose features are not needed, and organizing tiles by geohash gives a fast lookup by lat/lng.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f26', claim: "The shortest-path service returns the top-k shortest paths without considering traffic, so caching routes could be beneficial because the road graph rarely changes; it runs an A* variant that starts at the origin tile and loads neighbouring tiles (or tiles at other levels) from object storage or its local cache as the search expands.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f27', claim: "The route planner calls the ETA service, which uses machine learning on current traffic and historical data, for each candidate route; the ranker then applies user filters such as avoiding tolls or freeways, ranks routes from fastest to slowest and returns the top-k.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f28', claim: "Geocoding converts an address into a latitude/longitude pair; the geocoding database can be a key-value store such as Redis because reads are frequent and writes infrequent, and the navigation service geocodes the origin and destination before routing.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f29', claim: "For adaptive ETA, scanning every active user's list of routing tiles to find who is affected by an incident costs O(n*m); instead, for each user the book stores the current routing tile and, recursively, the containing tile at the next level until the destination is also inside, so checking whether the incident tile is inside the row's last tile quickly filters out many users.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f30', claim: "To push updates to navigating clients, mobile push notifications have a very limited payload (4,096 bytes on iOS) and no web support, WebSocket is generally considered better than long polling because it has a light server footprint, and the book leans toward WebSocket over SSE because it supports bi-directional communication.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f31', claim: "The book's high-level design (Figure 7) has a mobile user, a CDN in front of precomputed map images (origin), and a load balancer in front of a location service (writing to a user location DB) and a navigation service (using a geocoding DB and routing tiles in object storage); it supports three features: location service, navigation service and map rendering.", cite: "SDI2 p.19 (ch19 Google Maps)" },
    { id: 'f32', claim: "In the navigation service passage, the user sends an HTTP request through a load balancer to the navigation service with origin and destination as parameters, for example GET /v1/nav?origin=1355+market+street,SF&destination=Disneyland; the route does not have to be the fastest, but accuracy is critical.", cite: "SDI2 p.19 (ch19 Google Maps)" },
  ],
}

export default lesson
