import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

// Scenario: a résumé-style profile page (DDIA ch2 example), plus a feed (DDIA ch1 Twitter example).
const browser: DNode = { id: 'browser', kind: 'client', label: 'Profile page', x: 1, y: 4, state: 'active' }
const api: DNode = { id: 'api', kind: 'server', label: 'Profile API', x: 5, y: 4, state: 'active' }
const db: DNode = { id: 'db', kind: 'database', label: 'Main database', x: 10, y: 4, state: 'idle' }

function edge(id: string, from: string, to: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, label: id, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edge: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 24,
  slug: 'data-modeling-from-access-patterns',
  title: 'Data modeling from access patterns: normalize vs denormalize, N+1, schema migrations',
  summary: 'Design tables around the reads and writes your app really does, fix the N+1 query trap, and avoid an up-front backfill when adding a column.',
  level: 'Intermediate',
  minutes: 13,
  prereqs: ['data-models', 'indexes'],
  learn: [
    'List access patterns before drawing tables',
    'Spot the N+1 query pattern',
    'Decide when to normalize or denormalize',
    'Run a schema change without long downtime',
    'Take load off a busy database',
  ],
  steps: [
    {
      id: 'profile-page', short: 'One page, many parts', kind: 'problem', title: 'Render a whole profile in one go',
      body: [
        'A profile page shows a user’s name, every job, every school and their contact links. One user has many jobs and many schools.',
        'List how the app reads and writes profiles. These are its **access patterns**, and the common queries help you choose indexes.',
      ],
      facts: ['f1', 'f21'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [browser, api, { ...db, sub: 'users, positions, education' }],
        edges: [edge('GET /profile/251', 'browser', 'api')],
        packets: [packet('GET /profile/251', 'request')],
        legend: ['request'],
        caption: 'In this example, the profile page asks the API for user 251’s full profile. The user ID is illustrative.',
      },
    },
    {
      id: 'one-query-each', short: 'A query per item', kind: 'naive', title: 'Normalize, then query piece by piece',
      body: [
        'The textbook schema puts users, positions, education and contact info in separate tables linked by `user_id`.',
        'Suppose the first query returns a list of related record IDs, and the app then runs one query per ID to load the details. That is the **N+1** pattern. The app is doing the join itself.',
      ],
      facts: ['f1', 'f2', 'f6', 'f8'],
      callouts: [], whatChanged: ['+ One query per related row'],
      metrics: [{ id: 'queries', label: 'Queries per page', value: '1 + N', illustrative: true, facts: [] }],
      scene: {
        nodes: [browser, api, { ...db, sub: '4 normalized tables' }],
        edges: [edge('GET /profile/251', 'browser', 'api'), edge('SELECT … one row at a time', 'api', 'db')],
        packets: [packet('GET /profile/251', 'request'), packet('SELECT … one row at a time', 'request', { delayMs: 900, count: 5, durationMs: 700 })],
        legend: ['request'],
        caption: 'The API sends a separate query to the database for each related row.',
      },
    },
    {
      id: 'round-trips', short: 'Round trips pile up', kind: 'break', title: 'Round trips pile up, and the database chokes',
      body: [
        'Each query waits a full network round trip. Looping over records and querying a remote database for each one is likely to be very slow.',
        'Run many of these loops at once and the flood of small queries can overwhelm the database.',
      ],
      facts: ['f8', 'f9'],
      callouts: [{
        kind: 'anti-pattern', title: 'Busy database',
        body: 'A database is often shared by many app servers, which can make it more performance-sensitive than an individual app server. Heavy work pushed into it, such as stored code that burns CPU or memory, causes much more trouble than the same code on an app server.',
        facts: ['f20'],
      }],
      whatChanged: ['Database load grows with every item on every page.'], metrics: [],
      scene: {
        nodes: [
          { ...api, y: 1, label: 'API server 1' },
          { id: 'api2', kind: 'server', label: 'API server 2', x: 5, y: 7, state: 'active' },
          { ...db, state: 'failed', badge: 'overloaded' },
        ],
        edges: [edge('many small queries', 'api', 'db', { style: 'error' }), edge('many more', 'api2', 'db', { style: 'error' })],
        packets: [packet('many small queries', 'request', { count: 4, durationMs: 700 }), packet('many more', 'request', { count: 4, durationMs: 700, delayMs: 200 })],
        legend: ['request', 'error'],
        caption: 'In this example, two API servers send enough small queries to overload their shared database.',
      },
    },
    {
      id: 'read-together', short: 'Fetch it together', kind: 'technique', title: 'Shape data for how it is read',
      body: [
        'The page always needs the whole profile. So fetch it together: one join, or one JSON document that holds the jobs and schools inside it.',
        'A document keeps related data in one place on disk, so one lookup is enough. Split tables need several index lookups.',
      ],
      facts: ['f2', 'f3'],
      callouts: [{ kind: 'warning', body: 'Locality helps when you read large parts of the document together. The database typically loads the whole document and usually rewrites it on update, so keep documents fairly small.', facts: ['f4'] }],
      whatChanged: ['+ One query per page'],
      metrics: [{ id: 'queries', label: 'Queries per page', value: '1', illustrative: true, facts: [] }],
      scene: {
        nodes: [browser, api, { ...db, state: 'active', sub: 'profile document' }],
        edges: [edge('GET /profile/251', 'browser', 'api'), edge('one query', 'api', 'db')],
        packets: [packet('GET /profile/251', 'request'), packet('one query', 'request', { delayMs: 900 }), packet('one query', 'response', { reverse: true, delayMs: 1800 })],
        legend: ['request', 'response'],
        caption: 'The API fetches the whole profile with a single query.',
      },
    },
    {
      id: 'normalize', short: 'Normalize shared data', kind: 'technique', title: 'Keep shared, changing facts in one place',
      body: [
        'Not everything belongs inside the profile. A region name like “Greater Seattle Area” is shared by many users. Store it once and refer to it by ID.',
        'If you copy the name into every profile, a rename means updating every copy. Miss one and the data disagrees. Removing that duplication is **normalization**.',
      ],
      facts: ['f5', 'f7'],
      callouts: [{ kind: 'good-to-know', body: 'Data tends to get more connected as features grow. A recommendation must show its author’s *current* photo, so it needs a reference and a join.', facts: ['f7'] }],
      whatChanged: ['+ regions table referenced by ID'], metrics: [],
      scene: {
        nodes: [
          { id: 'p1', kind: 'database', label: 'Profile 251', sub: 'region_id: us:91', x: 1, y: 2, state: 'active' },
          { id: 'p2', kind: 'database', label: 'Profile 467', sub: 'region_id: us:91', tag: 'illustrative', x: 1, y: 6, state: 'active' },
          { id: 'regions', kind: 'database', label: 'regions', sub: 'us:91 → Greater Seattle Area', x: 8, y: 4, state: 'new' },
        ],
        edges: [edge('refers to', 'p1', 'regions'), edge('refers to ', 'p2', 'regions')],
        packets: [packet('refers to', 'request'), packet('refers to ', 'request', { delayMs: 300 })],
        legend: ['request'],
        caption: 'Two profiles refer to the same region row. The profile and region IDs are illustrative.',
      },
    },
    {
      id: 'denormalize', short: 'Precompute hot reads', kind: 'technique', title: 'Denormalize when reads vastly outnumber writes',
      body: [
        'Computing a home timeline on demand meant finding and merging recent tweets from the accounts the user followed. Twitter struggled to keep up with those reads.',
        'So Twitter switched: when someone tweets, copy it into each follower’s timeline cache. Tweets were posted almost two orders of magnitude less often than timelines were read, so doing the work at write time paid off.',
      ],
      facts: ['f10', 'f11', 'f13', 'f14'],
      callouts: [{ kind: 'key-idea', body: 'A precomputed timeline is a **materialized view** of the join. It is updated whenever the tables underneath change.', facts: ['f13'] }],
      whatChanged: ['+ Per-user timeline caches'], metrics: [],
      scene: {
        nodes: [
          { id: 'poster', kind: 'user', label: 'Author', x: 1, y: 4, state: 'active' },
          { id: 'fanout', kind: 'worker', label: 'Fan-out on write', x: 5, y: 4, state: 'active' },
          { id: 't1', kind: 'cache', label: 'Timeline A', x: 10, y: 1, state: 'new' },
          { id: 't2', kind: 'cache', label: 'Timeline B', x: 10, y: 7, state: 'new' },
        ],
        edges: [edge('new tweet', 'poster', 'fanout'), edge('copy', 'fanout', 't1'), edge('copy ', 'fanout', 't2')],
        packets: [packet('new tweet', 'request'), packet('copy', 'request', { delayMs: 900 }), packet('copy ', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'A new tweet is copied into each follower’s precomputed timeline.',
      },
    },
    {
      id: 'copies-drift', short: 'Copies can drift', kind: 'tradeoff', title: 'Every copy is a write you now owe',
      body: [
        'Denormalized reads are cheap, but writes multiply. With about 75 followers each, 4.6k tweets per second became 345k timeline writes per second.',
        'Deletes and unfollows must update the copies too. A crash halfway can leave copies out of sync, so update related copies in a transaction where you can.',
      ],
      facts: ['f12', 'f14', 'f15', 'f16'],
      callouts: [],
      whatChanged: ['Writes fan out to many copies.'],
      metrics: [
        { id: 'in', label: 'Tweets posted', value: '4.6k/s', illustrative: false, facts: ['f12'] },
        { id: 'out', label: 'Timeline writes', value: '345k/s', illustrative: false, facts: ['f12'], emphasis: true },
      ],
      scene: {
        nodes: [
          { id: 'fanout', kind: 'worker', label: 'Fan-out on write', x: 2, y: 4, state: 'slow' },
          { id: 't1', kind: 'cache', label: 'Timeline A', sub: 'updated', x: 9, y: 1, state: 'active' },
          { id: 't2', kind: 'cache', label: 'Timeline B', sub: 'stale after crash', x: 9, y: 7, state: 'failed' },
        ],
        edges: [edge('delete tweet', 'fanout', 't1'), edge('delete lost', 'fanout', 't2', { style: 'error', broken: true })],
        packets: [packet('delete tweet', 'request'), packet('delete lost', 'request', { dropAt: 0.5 })],
        legend: ['request', 'error'],
        caption: 'A delete reaches one timeline copy but is lost before the other, leaving it stale.',
      },
    },
    {
      id: 'migrate', short: 'Change the schema', kind: 'technique', title: 'Change the schema without a long outage',
      body: [
        'Access patterns change, so the schema must too. Say you split `name` into `first_name` and `last_name`.',
        'In DDIA’s example, `ALTER TABLE ADD COLUMN` is fast on most relational databases, but the MySQL operation described there copies the table. A separate `UPDATE` that rewrites every row of a large table is likely to be slow.',
        'Instead, add the column empty and let the app fill it in when it reads old rows. Document databases work this way already: new writes carry new fields, and code handles old ones (**schema-on-read**).',
      ],
      facts: ['f17', 'f18', 'f19'],
      callouts: [], whatChanged: ['+ first_name column, filled at read time'], metrics: [],
      scene: {
        nodes: [
          api,
          { id: 'old', kind: 'database', label: 'Old rows', sub: 'name only', x: 10, y: 1, state: 'idle' },
          { id: 'new', kind: 'database', label: 'New rows', sub: 'name + first_name', x: 10, y: 7, state: 'new' },
        ],
        edges: [edge('read, fill first_name', 'api', 'old', { style: 'response' }), edge('write new shape', 'api', 'new')],
        packets: [packet('read, fill first_name', 'response', { reverse: true }), packet('write new shape', 'request', { delayMs: 600 })],
        legend: ['request', 'response'],
        caption: 'The API writes rows in the new shape and fills the new field when it reads old rows.',
      },
    },
    {
      id: 'tune-and-split', short: 'Tune and split', kind: 'technique', title: 'Tune queries and split by function',
      body: [
        '**SQL tuning:** add indexes for your real queries. The optimizer can use a suitable index without SQL changes. Every index slows writes, so add only the ones you use.',
        '**Functional decomposition** gives components separate responsibilities. Giving the database its own machine lets it stop competing with the app for resources. Moving a feature to a separate store can reduce the main database’s load.',
      ],
      facts: ['f21', 'f22', 'f23', 'f24'],
      callouts: [{ kind: 'warning', body: 'After you shard, joins across shards get hard. A common fix is to denormalize so a query reads a single table.', facts: ['f25'] }],
      whatChanged: ['+ Index for the profile query', '+ Separate store for one feature'], metrics: [],
      scene: {
        nodes: [
          { ...api, x: 1 },
          { id: 'users-db', kind: 'database', label: 'Profiles DB', sub: 'indexed on user_id', x: 7, y: 1, state: 'active' },
          { id: 'feed-db', kind: 'database', label: 'Feed store', sub: 'split out', tag: 'illustrative', x: 7, y: 7, state: 'new' },
        ],
        edges: [edge('profile reads', 'api', 'users-db'), edge('feed reads', 'api', 'feed-db')],
        packets: [packet('profile reads', 'request'), packet('feed reads', 'request', { delayMs: 300 })],
        legend: ['request'],
        caption: 'Profile and feed traffic now go to two separate data stores.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Model the reads and writes, not the nouns',
      body: [
        'List the app’s access patterns. Fetch the whole profile in one query when the page needs it. Normalize shared, changing values. Consider denormalizing for frequent reads and account for the extra writes. Derive new fields at read time when a full backfill would be costly.',
      ],
      facts: ['f2', 'f5', 'f11', 'f12', 'f19', 'f21'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [browser, api, { ...db, state: 'active', sub: 'shaped for its queries' }],
        edges: [edge('one request', 'browser', 'api'), edge('one query', 'api', 'db')],
        packets: [packet('one request', 'request'), packet('one query', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'One page request becomes one well-shaped database query.',
      },
    },
  ],
  wwh: {
    why: [
      'One query per related row costs a network round trip each, and many of them at once can overwhelm a shared database.',
      'The right shape depends on how data is read and written, not only on what it is.',
    ],
    when: [
      'Fetch together (join or document) when a page always needs the whole thing.',
      'Normalize facts that many records share and that may change.',
      'Denormalize when reads vastly outnumber writes, as with a home timeline.',
    ],
    whenNot: [
      'Avoid large documents when you only read a small part of them.',
      'Avoid denormalizing when you cannot keep the copies in sync.',
    ],
    how: [
      'Write the access patterns down, then design tables, documents and indexes to serve them.',
      'Replace loops of small queries with one join or one document read.',
      'Add new columns empty and fill them at read time instead of rewriting every row.',
      'Choose indexes for common queries. To reduce load on the main database, consider moving a separate function to its own store.',
    ],
    tradeoffs: [
      'Denormalized data makes reads cheap but multiplies writes and can drift out of sync.',
      'Every index speeds some reads and slows every write.',
    ],
    facts: ['f2', 'f3', 'f4', 'f5', 'f8', 'f9', 'f10', 'f11', 'f12', 'f15', 'f16', 'f19', 'f21', 'f23', 'f24'],
  },
  quiz: [
    {
      q: 'An API loads a list of 20 items, then runs one more database query for each item. What is the main problem?',
      options: ['It returns wrong data', 'Each query costs a round trip, and many at once can overwhelm the database', 'The database cannot index the list'],
      answer: 1,
      explain: 'Per-record queries are limited by round-trip time, and running many in parallel can overload the database.',
      facts: ['f8', 'f9'],
    },
    {
      q: 'Why did Twitter fan tweets out into per-user timeline caches?',
      options: ['Timeline reads far outnumbered tweet writes', 'Joins were not supported by its database', 'It removed the need to store tweets'],
      answer: 0,
      explain: 'Tweets were posted almost two orders of magnitude less often than timelines were read, so moving work to write time was better.',
      facts: ['f10', 'f11'],
    },
    {
      q: 'You need to add first_name to a huge table. Which plan avoids a separate up-front UPDATE of every row?',
      options: ['Run UPDATE on every row right away', 'Add the column empty and fill it in at read time', 'Copy the table to a new one'],
      answer: 1,
      explain: 'Leave the new column NULL for old rows and derive its value when reading them. This avoids a separate UPDATE of every row.',
      facts: ['f18', 'f19'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A résumé profile has one-to-many relationships to positions, education and contact info; the normalized SQL design puts each in its own table with a foreign key to the users table.", cite: "DDIA p.50" },
    { id: 'f2', claim: "To fetch a whole profile from that multi-table schema you need multiple queries (one per table by user_id) or a multi-way join, while a JSON document keeps it in one place and one query is enough.", cite: "DDIA p.51" },
    { id: 'f3', claim: "If an application often needs a whole document, for example to render a web page, storage locality is a performance advantage; data split across tables needs multiple index lookups, which may need more disk seeks.", cite: "DDIA p.62" },
    { id: 'f4', claim: "Locality only helps when you need large parts of the document, because the database usually loads the whole document and rewrites it on update; the advice is to keep documents fairly small.", cite: "DDIA p.62" },
    { id: 'f5', claim: "Referring to a region by ID keeps its human-readable name in one place; duplicated copies must all be updated, which costs extra writes and risks inconsistencies, and removing such duplication is the key idea of normalization.", cite: "DDIA p.54" },
    { id: 'f6', claim: "If the database does not support joins, the application has to emulate the join by making multiple queries to the database.", cite: "DDIA p.54" },
    { id: 'f7', claim: "Data tends to become more interconnected as features are added, such as recommendations that must show the author's current photo, which needs references and joins.", cite: "DDIA p.55" },
    { id: 'f8', claim: "Going over records one by one and querying a remote database for each one would most likely perform very poorly, because throughput is limited by the round-trip time to the database server.", cite: "DDIA p.414" },
    { id: 'f9', claim: "Running a large number of such per-record queries in parallel could easily overwhelm the database.", cite: "DDIA p.415" },
    { id: 'f10', claim: "Twitter’s first timeline implementation struggled to keep up with reads, so it switched to per-user timeline caches filled when tweets were posted, making reads cheap.", cite: "DDIA p.32" },
    { id: 'f11', claim: "Twitter's published tweet rate was almost two orders of magnitude lower than its timeline read rate, so doing more work at write time and less at read time was preferable.", cite: "DDIA p.32" },
    { id: 'f12', claim: "The cost moves to writes: with about 75 followers on average, 4.6k tweets per second became 345k writes per second to timeline caches.", cite: "DDIA p.32" },
    { id: 'f13', claim: "A timeline cache is effectively a materialized view of a join between tweets and follows, updated every time the underlying tables change.", cite: "DDIA p.481" },
    { id: 'f14', claim: "Maintaining the timeline cache requires handling tweets being sent and deleted, and users following and unfollowing.", cite: "DDIA p.480" },
    { id: 'f15', claim: "When denormalized information changes, several documents need to be updated in one go, and transactions help prevent denormalized data from going out of sync.", cite: "DDIA p.245" },
    { id: 'f16', claim: "Without transactions, crashes, network interruptions and similar faults can leave denormalized data out of sync with the source data.", cite: "DDIA p.279" },
    { id: 'f17', claim: "In a document database you can change the format by writing new documents with new fields and having application code handle old documents when they are read (schema-on-read).", cite: "DDIA p.61" },
    { id: 'f18', claim: "DDIA’s migration example describes ALTER TABLE ADD COLUMN as taking a few milliseconds on most relational databases and describes a MySQL table-copy operation that could cause minutes or hours of downtime on a large table.", cite: "DDIA p.62" },
    { id: 'f19', claim: "An UPDATE that rewrites every row of a large table is likely to be slow on any database; instead the application can leave the new column NULL and fill it in at read time.", cite: "DDIA p.62" },
    { id: 'f20', claim: "A database is often more performance-sensitive than an application server because one database instance is often shared by many application servers, so badly written code using a lot of CPU or memory inside the database causes more trouble.", cite: "DDIA p.268" },
    { id: 'f21', claim: "Indexes should be chosen from the application's typical query patterns: well-chosen indexes speed up reads, but every index slows down writes.", cite: "DDIA p.91" },
    { id: 'f22', claim: "The relational query optimizer decides which indexes to use, so existing queries can use a suitable new index without being changed.", cite: "DDIA p.59" },
    { id: 'f23', claim: "Moving the database to its own machine is an example of functional decomposition: the server and the database no longer compete for resources.", cite: "UDS p.159" },
    { id: 'f24', claim: "Moving some non-relational functionality out to a separate NoSQL store reduces the load on the main database.", cite: "SDI1 p.30" },
    { id: 'f25', claim: "Once a database is sharded, joins across shards are hard, and a common workaround is to denormalize so a query can be served from a single table.", cite: "SDI1 p.30" },
  ],
}

export default lesson
