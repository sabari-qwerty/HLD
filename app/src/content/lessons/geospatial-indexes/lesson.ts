import type { DNode, DEdge, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

const user: DNode = { id: 'user', kind: 'mobile', label: 'Diner', sub: 'lat, lng', x: 1, y: 4, state: 'active' }
const lbs: DNode = { id: 'lbs', kind: 'server', label: 'Location service', x: 4, y: 4, state: 'active' }
const db: DNode = { id: 'db', kind: 'database', label: 'Business table', sub: 'latitude, longitude', x: 9, y: 4, state: 'idle' }

function edge(id: string, from: string, to: string, label?: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, label, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edgeId: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge: edgeId, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 30,
  slug: 'geospatial-indexes',
  title: 'Geospatial indexes: geohash, quadtree, S2',
  summary: 'Find the restaurants near a point without scanning the planet, by turning 2D locations into something an index can search.',
  level: 'Intermediate',
  minutes: 14,
  prereqs: ['indexes', 'tries-autocomplete'],
  learn: [
    'Explain why separate latitude and longitude indexes are not enough',
    'Encode a location as a geohash and search by prefix',
    'Handle geohash boundary cases with neighbor cells',
    'Build a quadtree that splits dense areas into smaller cells',
    'Choose between geohash, quadtree and S2',
  ],
  steps: [
    {
      id: 'nearby', short: 'What is nearby?', kind: 'problem', title: 'Return the businesses within a radius',
      body: [
        'A diner opens the app and asks for restaurants near them. The request carries their latitude, longitude and a radius, for example 0.5, 1, 2, 5 or 20 km.',
        'Reads dominate this service. People search for nearby places all day, while business owners rarely add or edit a listing.',
      ],
      facts: ['f1', 'f2', 'f3'],
      callouts: [],
      whatChanged: [],
      metrics: [
        { id: 'qps', label: 'Estimated average search QPS', value: '~5,000', illustrative: false, facts: ['f4'] },
      ],
      scene: {
        nodes: [user, lbs, db],
        edges: [edge('q', 'user', 'lbs', 'GET /v1/search/nearby')],
        packets: [packet('q', 'request')],
        legend: ['request'],
        caption: 'A diner sends their location and a radius to the location service.',
      },
    },
    {
      id: 'two-ranges', short: 'Two range filters', kind: 'naive', title: 'First try: filter latitude and longitude',
      body: [
        'Get candidates from a box around the diner using `latitude BETWEEN :south AND :north AND longitude BETWEEN :west AND :east`. Check their distances to enforce the circular radius.',
        'Without an index, this scans the whole table. So the next idea is to add one index on latitude and another on longitude.',
      ],
      facts: ['f2', 'f5', 'f6'],
      callouts: [], whatChanged: ['+ Index on latitude', '+ Index on longitude'],
      metrics: [],
      scene: {
        nodes: [user, lbs, { ...db, state: 'active' }],
        edges: [edge('q', 'user', 'lbs', 'near me, 1 km'), edge('sql', 'lbs', 'db', 'lat and lng range filters')],
        packets: [packet('q', 'request'), packet('sql', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'The location service asks the database for businesses inside a latitude range and a longitude range.',
      },
    },
    {
      id: 'stripes', short: 'Two huge stripes', kind: 'break', title: 'Each index returns a stripe around the planet',
      body: [
        'A B-tree index can find all places in a latitude range at **any** longitude, or all places in a longitude range at **any** latitude, but not both at once.',
        'So the database pulls two huge sets, a band around the globe and a band from pole to pole, and then intersects them to find the few places inside the box.',
      ],
      facts: ['f6', 'f7'],
      callouts: [{ kind: 'anti-pattern', body: 'A one-dimensional index only speeds up one dimension. Intersecting two big result sets is still slow.', facts: ['f6', 'f8'] }],
      whatChanged: ['Two large result sets to intersect'],
      metrics: [],
      scene: {
        nodes: [
          { ...user, state: 'slow' },
          { ...lbs, state: 'slow' },
          { ...db, state: 'failed', badge: 'intersect 2 big sets' },
          { id: 'set1', kind: 'note', label: 'Dataset 1: latitude band', x: 7, y: 0, state: 'idle' },
          { id: 'set2', kind: 'note', label: 'Dataset 2: longitude band', x: 7, y: 8, state: 'idle' },
        ],
        edges: [edge('sql', 'lbs', 'db', 'intersect', { style: 'error' })],
        packets: [packet('sql', 'error', { count: 3, durationMs: 1600 })],
        legend: ['request', 'error'],
        caption: 'One index returns a latitude band and the other a longitude band. The database must intersect both large sets.',
      },
    },
    {
      id: 'idea', short: 'Map 2D to 1D', kind: 'technique', title: 'Divide the map into cells and index the cells',
      body: [
        'Geospatial indexes organize the map into smaller areas for fast search. A geohash encodes an area as a key, and a spatial tree organizes areas into branches.',
        'Hash-style indexes (even grid, geohash) give each fixed cell a key. Tree-style indexes (quadtree, S2, R-tree) split space as a tree. An even grid is the simplest, but businesses are not spread evenly. A downtown cell can hold lots of them while an ocean cell holds none.',
      ],
      facts: ['f7', 'f8', 'f9', 'f10', 'f11', 'f12'],
      callouts: [{ kind: 'key-idea', body: 'Geohash gives a location a string key that an ordinary index can search.', facts: ['f7', 'f12'] }],
      whatChanged: ['Locations become cell keys'],
      metrics: [],
      scene: {
        nodes: [
          { id: 'hash', kind: 'note', label: 'Hash: even grid, geohash', x: 2, y: 2, state: 'idle' },
          { id: 'tree', kind: 'note', label: 'Tree: quadtree, S2, R-tree', x: 8, y: 2, state: 'idle' },
          { id: 'dense', kind: 'note', label: 'Downtown cell: crowded', x: 2, y: 6, state: 'idle' },
          { id: 'empty', kind: 'note', label: 'Ocean cell: empty', x: 8, y: 6, state: 'idle' },
        ],
        edges: [],
        packets: [],
        legend: ['request'],
        caption: 'Two families of geospatial index: hash-style cells and trees. An even grid has crowded cells and empty ones.',
      },
    },
    {
      id: 'geohash', short: 'Geohash', kind: 'technique', title: 'Geohash: halve the world, again and again',
      body: [
        'Split the planet at the equator and the prime meridian. Each half gets a bit (latitude above or below 0, longitude east or west). Split each cell again, alternating longitude and latitude bits, until cells are small enough. Then write the bits in base32.',
        'Google\'s headquarters becomes `9q9hvu` and Facebook\'s becomes `9q9jhr`. Each extra character means a smaller cell. Length 4 is about 39 × 20 km, length 5 about 5 × 5 km, and length 6 about 1.2 km × 0.6 km.',
      ],
      facts: ['f2', 'f7', 'f12', 'f13', 'f14', 'f18'],
      callouts: [{ kind: 'good-to-know', body: 'Start with length 6 for 0.5 km, 5 for 1–2 km and 4 for 5–20 km. Include all cells the search circle reaches and check candidate distances.', facts: ['f1', 'f15', 'f18'] }],
      whatChanged: ['+ geohash column with an ordinary index'],
      metrics: [
        { id: 'g6', label: 'Length-6 cell', value: '~1.2 km × 609 m', illustrative: false, facts: ['f14'] },
      ],
      scene: {
        nodes: [
          user,
          lbs,
          { ...db, label: 'Geo index', sub: 'geohash → business_id', state: 'new' },
          { id: 'cell', kind: 'note', label: '9q8zn ⊃ 9q8zn9', x: 6, y: 1, state: 'idle' },
        ],
        edges: [edge('q', 'user', 'lbs', 'near me, 0.5 km'), edge('look', 'lbs', 'db', "geohash LIKE '9q8zn9%'")],
        packets: [packet('q', 'request'), packet('look', 'request', { delayMs: 900 }), packet('look', 'response', { reverse: true, delayMs: 1800 })],
        legend: ['request', 'response'],
        caption: 'The service converts the diner\'s location to a geohash and looks up that cell in an ordinary index.',
      },
    },
    {
      id: 'boundaries', short: 'Boundary cases', kind: 'technique', title: 'Close places can have different prefixes',
      body: [
        'A longer shared prefix puts both places in a smaller common cell. Nearby places can still fall on opposite sides of a cell boundary. La Roche-Chalais (`u000`) is only 30 km from Pomerol (`ezzz`), but they share no prefix because they sit on opposite sides of a big split.',
        'Two points can also share a long prefix and still sit in neighboring cells. So the fix is to search the diner\'s cell **and its neighbors**. Neighbor geohashes can be computed in constant time.',
      ],
      facts: ['f1', 'f15', 'f16', 'f17', 'f18', 'f26'],
      callouts: [{ kind: 'warning', body: 'A single `LIKE \'9q8zn%\'` query misses nearby businesses that fall in the next cell over.', facts: ['f17'] }],
      whatChanged: ['+ Query the cell plus its neighbors'],
      metrics: [],
      scene: {
        nodes: [
          { id: 'nw', kind: 'note', label: '9q8zn6', x: 2, y: 1, state: 'idle' },
          { id: 'n', kind: 'note', label: '9q8znd', x: 6, y: 1, state: 'idle' },
          { id: 'ne', kind: 'note', label: '9q8znf', x: 10, y: 1, state: 'idle' },
          { id: 'w', kind: 'note', label: '9q8zn3', x: 2, y: 4, state: 'idle' },
          { id: 'c', kind: 'user', label: '9q8zn9', sub: 'diner', x: 6, y: 4, state: 'active' },
          { id: 'e', kind: 'note', label: '9q8znc', x: 10, y: 4, state: 'idle' },
          { id: 'sw', kind: 'note', label: '9q8zn2', x: 2, y: 7, state: 'idle' },
          { id: 's', kind: 'note', label: '9q8zn8', x: 6, y: 7, state: 'idle' },
          { id: 'se', kind: 'note', label: '9q8znb', x: 10, y: 7, state: 'idle' },
        ],
        edges: [
          edge('to-n', 'c', 'n', undefined, { style: 'async' }),
          edge('to-w', 'c', 'w', undefined, { style: 'async' }),
          edge('to-e', 'c', 'e', undefined, { style: 'async' }),
          edge('to-s', 'c', 's', undefined, { style: 'async' }),
        ],
        packets: [packet('to-n', 'async'), packet('to-w', 'async'), packet('to-e', 'async'), packet('to-s', 'async')],
        legend: ['async'],
        caption: 'This search checks cell 9q8zn9 and its eight neighbors for candidates, then checks candidate distances. Search any additional cells the circle reaches.',
      },
    },
    {
      id: 'quadtree', short: 'Quadtree', kind: 'technique', title: 'Quadtree: split only where it is crowded',
      body: [
        'A quadtree starts with the whole world as the root and splits a cell into four quadrants while it holds more than 100 businesses. Downtown gets many small cells; the desert stays one big cell.',
        'For 200 million businesses, the book assumes roughly 100 per leaf and estimates about 2 million leaves and 1.71 GB, small enough for one server\'s memory. It is an in-memory structure, built when each location server starts, not a database.',
      ],
      facts: ['f19', 'f20', 'f21', 'f28'],
      callouts: [{ kind: 'warning', body: 'Building the tree for 200 million businesses can take a few minutes, and the server cannot serve traffic until it is done. Roll out new versions a few servers at a time.', facts: ['f22'] }],
      whatChanged: ['+ In-memory quadtree on each location server'],
      metrics: [
        { id: 'mem', label: 'Estimated quadtree memory', value: '~1.71 GB', illustrative: false, facts: ['f21'] },
      ],
      scene: {
        nodes: [
          { id: 'root', kind: 'note', label: 'World: 200m', x: 6, y: 0, state: 'idle' },
          { id: 'q1', kind: 'note', label: 'NW 40m', x: 1, y: 3, state: 'idle' },
          { id: 'q2', kind: 'note', label: 'NE 30m', x: 4, y: 3, state: 'idle' },
          { id: 'q3', kind: 'note', label: 'SW 70m', x: 8, y: 3, state: 'idle' },
          { id: 'q4', kind: 'note', label: 'SE 60m', x: 11, y: 3, state: 'idle' },
          { id: 'leaf', kind: 'note', label: 'Leaf: ≤ 100', x: 4, y: 7, state: 'idle' },
        ],
        edges: [
          edge('r1', 'root', 'q1', undefined, { style: 'async', active: false }),
          edge('r2', 'root', 'q2', undefined, { style: 'async' }),
          edge('r3', 'root', 'q3', undefined, { style: 'async', active: false }),
          edge('r4', 'root', 'q4', undefined, { style: 'async', active: false }),
          edge('r5', 'q2', 'leaf', 'keep splitting', { style: 'async' }),
        ],
        packets: [packet('r2', 'async'), packet('r5', 'async', { delayMs: 900 })],
        legend: ['async'],
        caption: 'Figures 13–14 illustrate a world node with 200 million businesses. Its quadrants keep splitting until each leaf holds at most 100.',
      },
    },
    {
      id: 's2', short: 'Google S2', kind: 'technique', title: 'S2: a space-filling curve on the sphere',
      body: [
        'Google S2 is also an in-memory option. It uses traversal order along a **Hilbert curve** to assign a one-dimensional index to cells on the sphere.',
        'S2 can cover any shape with cells of different sizes (useful for geofences), and its region cover lets you set minimum level, maximum level and maximum cells instead of one fixed precision. It is harder to explain, so geohash or quadtree is the usual interview answer.',
      ],
      facts: ['f23', 'f24', 'f25'],
      callouts: [{ kind: 'good-to-know', body: 'DDIA notes a related trick: turn a 2D location into one number with a space-filling curve, then use a regular B-tree. R-trees are another common choice.', facts: ['f7'] }],
      whatChanged: [],
      metrics: [],
      scene: {
        nodes: [
          { id: 'sphere', kind: 'note', label: 'Sphere (2D)', x: 1, y: 4, state: 'idle' },
          { id: 'curve', kind: 'service', label: 'Hilbert curve', x: 5, y: 4, state: 'active' },
          { id: 'line', kind: 'note', label: '1D cell order', x: 10, y: 4, state: 'idle' },
          { id: 'fence', kind: 'note', label: 'Geofence: mixed cell sizes', x: 5, y: 8, state: 'idle' },
        ],
        edges: [edge('in', 'sphere', 'curve', 'map'), edge('out', 'curve', 'line', 'order cells')],
        packets: [packet('in', 'request'), packet('out', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'S2 orders cells along a Hilbert curve to create a one-dimensional index.',
      },
    },
    {
      id: 'choose', short: 'Geohash vs quadtree', kind: 'tradeoff', title: 'Choose by query shape and update pattern',
      body: [
        '**Geohash** is easy: no tree to build, it handles "within this radius" well, and removing a business deletes one row. At a fixed precision, the angular grid stays the same across dense and sparse areas.',
        '**Quadtree** adapts cell size to density and handles "the k nearest" (the nearest gas stations, however far). Updates walk from the root to a leaf. Concurrent access can require locking, and rebalancing adds work.',
      ],
      facts: ['f27', 'f28'],
      callouts: [{ kind: 'good-to-know', body: 'In use: geohash in Bing Maps, Redis, MongoDB and Lyft; quadtree at Yext; both in Elasticsearch; S2 in Google Maps and Tinder.', facts: ['f29'] }],
      whatChanged: [],
      metrics: [],
      scene: {
        nodes: [
          lbs,
          { id: 'gh', kind: 'database', label: 'Geohash index', sub: 'radius queries', x: 9, y: 1, state: 'active' },
          { id: 'qt', kind: 'cache', label: 'Quadtree (memory)', sub: 'k-nearest', x: 9, y: 7, state: 'active' },
        ],
        edges: [edge('a', 'lbs', 'gh', 'within 2 km'), edge('b', 'lbs', 'qt', 'nearest 5')],
        packets: [packet('a', 'request'), packet('b', 'request', { delayMs: 450 })],
        legend: ['request'],
        caption: 'A geohash index supports radius queries, and an in-memory quadtree supports k-nearest queries. The 2 km radius and five results are illustrative.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Turn 2D into a searchable key',
      body: [
        'Separate latitude and longitude indexes can return large bands. Geospatial indexes organize the map into areas that can be searched together.',
        'Geohash queries use cell prefixes and check neighboring cells as needed. A quadtree splits crowded cells and lives in memory. S2 orders cells along a Hilbert curve and covers regions with cells of different sizes.',
      ],
      facts: ['f1', 'f6', 'f11', 'f12', 'f17', 'f18', 'f19', 'f23', 'f24'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [user, lbs, { ...db, label: 'Geo index', sub: 'cell → businesses', state: 'active' }],
        edges: [edge('q', 'user', 'lbs', 'near me'), edge('look', 'lbs', 'db', 'cell + neighbors')],
        packets: [packet('q', 'request'), packet('look', 'request', { delayMs: 900 }), packet('look', 'response', { reverse: true, delayMs: 1800 }), packet('q', 'response', { reverse: true, delayMs: 2700 })],
        legend: ['request', 'response'],
        caption: 'The service reads the relevant cells from the geo index, checks candidate distances, and returns the businesses within the requested radius.',
      },
    },
  ],
  wwh: {
    why: [
      'Separate latitude and longitude indexes each narrow one dimension. A two-range query may still have two large sets to intersect.',
      'Geohash encodes map cells as keys. Spatial trees organize smaller areas into branches for search.',
    ],
    when: [
      'Use it for "near me" searches, map viewports and k-nearest queries.',
      'Use geohash for radius searches with simple updates, and a quadtree when density varies a lot or you need the k nearest.',
    ],
    whenNot: [
      'Skip the quadtree if the index must change constantly from many threads: updates need locking and rebalancing.',
    ],
    how: [
      'Geohash: interleave longitude and latitude bits, encode in base32, use the radius to pick a starting precision, query the cells the circle reaches, and check distances.',
      'Quadtree: split any cell holding more than 100 businesses into four, keep the tree in memory, and walk to the diner\'s leaf.',
      'S2: map the sphere along a Hilbert curve and cover regions with cells of mixed sizes.',
    ],
    tradeoffs: [
      'At each geohash precision, the angular grid stays the same across dense and sparse areas.',
      'A quadtree adapts to density but takes minutes to build at startup and is harder to update.',
      'S2 is flexible but complicated to explain.',
    ],
    facts: ['f1', 'f6', 'f7', 'f11', 'f12', 'f15', 'f18', 'f19', 'f22', 'f23', 'f24', 'f25', 'f27', 'f28'],
  },
  quiz: [
    {
      q: 'Why don\'t separate indexes on latitude and on longitude solve "find places near me"?',
      options: ['Indexes cannot store decimal numbers', 'Each index returns a large set for its own dimension, and intersecting them is slow', 'Latitude and longitude change too often to index'],
      answer: 1,
      explain: 'Each index only narrows one dimension, so you get a big latitude band and a big longitude band to intersect.',
      facts: ['f6'],
    },
    {
      q: 'Two restaurants are 30 km apart, but their geohashes share no prefix. Why?',
      options: ['Geohash only works within one country', 'They sit on opposite sides of a big split, such as the equator or prime meridian', 'One of the geohashes is wrong'],
      answer: 1,
      explain: 'A longer shared prefix identifies a smaller common cell. Close places across a major split may share no prefix, so a radius search checks neighboring cells as needed.',
      facts: ['f16', 'f18'],
    },
    {
      q: 'Which index does the chapter recommend for finding the nearest gas stations by expanding a tree search without a preset radius?',
      options: ['Quadtree', 'Fixed-length geohash', 'Separate latitude and longitude indexes'],
      answer: 0,
      explain: 'A quadtree can expand the search into neighboring cells and compare distances. For an exact result, keep searching while an unchecked cell could contain a closer station.',
      facts: ['f28'],
    },
  ],
  sources: [
    { id: 'f1', claim: 'A proximity service returns businesses near a user\'s location (latitude and longitude) within a radius. The example endpoint is GET /v1/search/nearby.', cite: 'SDI2 ch17' },
    { id: 'f2', claim: 'In the proximity-service example, users can pick a search radius of 0.5, 1, 2, 5 or 20 km.', cite: 'SDI2 ch17' },
    { id: 'f3', claim: 'Proximity search is read-heavy: searching and viewing businesses are very common, while adding, removing and editing businesses is infrequent.', cite: 'SDI2 ch17' },
    { id: 'f4', claim: 'The book estimates about 5,000 average search QPS from 100 million daily users making 5 searches each, rounding seconds per day to 100,000.', cite: 'SDI2 ch17' },
    { id: 'f5', claim: 'The naive query applies a latitude range and a longitude range for a bounding box. Without an index it scans the whole table. A distance check is needed to enforce a circular radius.', cite: 'SDI2 ch17' },
    { id: 'f6', claim: 'Separate indexes on latitude and longitude help little: each returns a large dataset and the two must be intersected, which is not efficient.', cite: 'SDI2 ch17' },
    { id: 'f7', claim: 'A map viewport needs a two-dimensional range query. A standard B-tree or LSM-tree efficiently narrows one coordinate at a time. Options include a space-filling curve with a B-tree and specialized R-trees.', cite: 'DDIA p.106' },
    { id: 'f8', claim: 'The separate latitude and longitude indexes each narrow one coordinate. One geospatial approach maps two-dimensional locations to a one-dimensional key.', cite: 'SDI2 ch17' },
    { id: 'f9', claim: 'Geospatial indexes fall into two families: hash (even grid, geohash, cartesian tiers) and tree (quadtree, Google S2, R-tree).', cite: 'SDI2 ch17' },
    { id: 'f10', claim: 'An evenly divided grid gives very uneven data: downtown cells hold many businesses while desert or ocean cells hold none.', cite: 'SDI2 ch17' },
    { id: 'f11', claim: 'All these approaches share one high-level idea: divide the map into smaller areas and build indexes for fast search.', cite: 'SDI2 ch17' },
    { id: 'f12', claim: 'Geohash recursively halves the world, alternating longitude and latitude bits, reduces a location to a one-dimensional string, and usually uses base32.', cite: 'SDI2 ch17' },
    { id: 'f13', claim: 'Geohash examples: Google headquarters is 9q9hvu and Facebook headquarters is 9q9jhr (length 6).', cite: 'SDI2 ch17' },
    { id: 'f14', claim: 'Approximate cell dimensions in the book\'s Table 4: length 4 is 39.1 km × 19.5 km, length 5 is 4.9 km × 4.9 km, length 6 is 1.2 km × 609.4 m; lengths 4 to 6 suit proximity search.', cite: 'SDI2 ch17' },
    { id: 'f15', claim: 'The book\'s starting precisions are 0.5 km → 6, 1–2 km → 5 and 5–20 km → 4. The query must cover every cell that intersects the search circle.', cite: 'SDI2 ch17' },
    { id: 'f16', claim: 'A longer shared prefix places both locations in a smaller common cell. Nearby places can still share no prefix, as with La Roche-Chalais (u000) and Pomerol (ezzz), about 30 km apart.', cite: 'SDI2 ch17' },
    { id: 'f17', claim: 'Because of boundary issues, a single geohash prefix query would fail to fetch all nearby businesses.', cite: 'SDI2 ch17' },
    { id: 'f18', claim: 'Figure 11 shows cell 9q8zn9 and its eight neighbors. The proximity service fetches candidates from the center and neighboring cells, then calculates actual distances. At a fixed precision, the neighbor lookups take constant time.', cite: 'SDI2 ch17' },
    { id: 'f19', claim: 'A quadtree recursively splits a 2D space into four quadrants until each meets a criterion, for example no more than 100 businesses; it is in memory and built at server start-up. A query walks from the root to the leaf containing the search location.', cite: 'SDI2 ch17' },
    { id: 'f20', claim: 'For 200 million businesses, the book assumes approximately 100 businesses per leaf and estimates 2 million leaves and 0.67 million internal nodes. Figures 13–14 illustrate first-level quadrant counts of NW 40m, NE 30m, SW 70m and SE 60m.', cite: 'SDI2 ch17' },
    { id: 'f21', claim: 'Under the book\'s node-size and leaf-occupancy assumptions, the quadtree for 200 million businesses is estimated at about 1.71 GB, small enough to fit in one server\'s memory.', cite: 'SDI2 ch17' },
    { id: 'f22', claim: 'Building a quadtree for 200 million businesses can take a few minutes, during which the server cannot serve traffic, so new releases should roll out to a few servers at a time.', cite: 'SDI2 ch17' },
    { id: 'f23', claim: 'Google S2 is an in-memory solution that orders cells on a sphere using a Hilbert curve to create a one-dimensional index.', cite: 'SDI2 ch17' },
    { id: 'f24', claim: 'S2 suits geofencing because it can cover arbitrary areas with cells of varying levels, and its region cover takes min level, max level and max cells instead of a fixed precision.', cite: 'SDI2 ch17' },
    { id: 'f25', claim: 'The book suggests geohash or quadtree in an interview, because S2 is more complicated to explain clearly.', cite: 'SDI2 ch17' },
    { id: 'f26', claim: 'A geohash index supports a quick proximity search because the closest points are often among the closest geohashes.', cite: 'Wikipedia: Geohash' },
    { id: 'f27', claim: 'Geohash supports radius queries without building a tree. At a fixed precision, grid cells have fixed angular dimensions and do not adapt to density. In the one-row-per-business schema, deleting a business removes its geohash and business-ID row.', cite: 'SDI2 ch17, Fig. 18 and Tables 9–10; Wikipedia: Geohash, Non-linearity' },
    { id: 'f28', claim: 'A quadtree supports k-nearest queries and adapts cell size to density. Updates walk from the root to a leaf and can require locking for concurrent access and rebalancing.', cite: 'SDI2 ch17' },
    { id: 'f29', claim: 'Geohash is used by Bing Maps, Redis, MongoDB and Lyft; quadtree by Yext; both by Elasticsearch; S2 by Google Maps and Tinder.', cite: 'SDI2 ch17' },
  ],
}

export default lesson
