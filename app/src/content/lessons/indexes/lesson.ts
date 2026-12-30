import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

// Scenario (illustrative): a shop's orders table on a single database node.
const app: DNode = { id: 'app', kind: 'server', label: 'Shop API', x: 1, y: 4, state: 'active' }
const table: DNode = { id: 'table', kind: 'database', label: 'orders table', sub: 'heap file', x: 10, y: 4, state: 'idle' }

function edge(id: string, from: string, to: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, label: id, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edge: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 26,
  slug: 'indexes',
  title: 'Indexes (single node)',
  summary: 'Turn a slow full-table scan into a quick lookup, and learn what each extra index costs.',
  level: 'Intermediate',
  minutes: 11,
  prereqs: ['storage-engines'],
  learn: [
    'Explain why a query without an index scans everything',
    'Add a secondary index for a common query',
    'Compare heap, clustered and covering indexes',
    'Order the columns of a multi-column index',
    'Weigh faster reads against slower writes',
  ],
  steps: [
    {
      id: 'my-orders', short: 'Show my orders', kind: 'problem', title: 'Find one customer’s orders',
      body: [
        'A shop stores every order in one `orders` table. The “My orders” page asks for all rows where `customer_id = 42`.',
        'The table is keyed by `order_id`. That primary key finds one order quickly, but it does not help with customers. The shop and its numbers are illustrative.',
      ],
      facts: ['f4'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [app, { ...table, sub: 'keyed by order_id' }],
        edges: [edge('WHERE customer_id = 42', 'app', 'table')],
        packets: [packet('WHERE customer_id = 42', 'request')],
        legend: ['request'],
        caption: 'The shop API asks the orders table for one customer’s orders.',
      },
    },
    {
      id: 'scan', short: 'Scan every row', kind: 'naive', title: 'Read every row and filter',
      body: [
        'With no index on `customer_id`, the database checks each row in turn. It works, and on a small table nobody notices.',
      ],
      facts: ['f1'],
      callouts: [], whatChanged: ['The query reads the full table.'],
      metrics: [{ id: 'rows', label: 'Rows read', value: 'all of them', illustrative: true, facts: [] }],
      scene: {
        nodes: [app, { ...table, state: 'active', badge: 'check row 1, 2, 3…' }],
        edges: [edge('full scan', 'app', 'table')],
        packets: [packet('full scan', 'request', { durationMs: 1800 })],
        legend: ['request'],
        caption: 'The database reads every row of the orders table to answer one query.',
      },
    },
    {
      id: 'scan-slows', short: 'Scans get slower', kind: 'break', title: 'Twice the orders, twice the rows to scan',
      body: [
        'A full scan costs O(n). If the table doubles, the database checks twice as many rows for “My orders,” even if the customer still has only a few orders.',
      ],
      facts: ['f1'],
      callouts: [], whatChanged: ['Lookup time grows with the table.'],
      metrics: [{ id: 'cost', label: 'Lookup cost', value: 'O(n)', illustrative: false, facts: ['f1'] }],
      scene: {
        nodes: [{ ...app, state: 'slow', badge: 'waiting' }, { ...table, state: 'slow', badge: 'table doubled' }],
        edges: [edge('full scan', 'app', 'table', { style: 'error' })],
        packets: [packet('full scan', 'request', { durationMs: 3200 })],
        legend: ['request', 'error'],
        caption: 'The same scan now takes much longer because the table is bigger.',
      },
    },
    {
      id: 'secondary', short: 'Secondary index', kind: 'technique', title: 'Add an index on customer_id',
      body: [
        '`CREATE INDEX` on `customer_id` builds a separate, sorted structure (often a B-tree) from the table’s data. A lookup walks the tree to key 42 and gets the matching row IDs.',
        'Many orders share one customer, so the keys are not unique. The index stores a list of row IDs per key, or appends the row ID to each key.',
      ],
      facts: ['f2', 'f5', 'f6', 'f7', 'f16'],
      callouts: [{ kind: 'key-idea', body: 'An index is derived from the data. Adding or dropping it changes how fast queries run, not what they return.', facts: ['f2'] }],
      whatChanged: ['+ Index on customer_id'], metrics: [],
      scene: {
        nodes: [
          app,
          { id: 'idx', kind: 'database', label: 'customer_id index', sub: 'B-tree', x: 5, y: 1, state: 'new', badge: '42 → rows 7, 19', tag: 'illustrative IDs' },
          table,
        ],
        edges: [edge('find 42', 'app', 'idx'), edge('fetch rows 7, 19', 'idx', 'table')],
        packets: [packet('find 42', 'request'), packet('fetch rows 7, 19', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'The query looks up customer 42 in the index, then fetches only the matching rows.',
      },
    },
    {
      id: 'optimizer', short: 'Planner picks it', kind: 'technique', title: 'The query does not change',
      body: [
        'The SQL stays the same. The query optimizer decides whether using the new index is worthwhile.',
      ],
      facts: ['f17'],
      callouts: [], whatChanged: ['The optimizer can choose the new index.'], metrics: [],
      scene: {
        nodes: [
          app,
          { id: 'planner', kind: 'service', label: 'Query optimizer', x: 5, y: 4, state: 'active' },
          { id: 'idx', kind: 'database', label: 'customer_id index', x: 10, y: 1, state: 'active' },
          { ...table, y: 7, state: 'dimmed' },
        ],
        edges: [edge('same SQL', 'app', 'planner'), edge('use index', 'planner', 'idx'), edge('skip scan', 'planner', 'table', { style: 'async', active: false })],
        packets: [packet('same SQL', 'request'), packet('use index', 'request', { delayMs: 900 })],
        legend: ['request', 'async'],
        caption: 'In this example, the optimizer uses the index for the unchanged query.',
      },
    },
    {
      id: 'where-row-lives', short: 'Heap vs clustered', kind: 'technique', title: 'Where does the row itself live?',
      body: [
        'Often the index holds only a pointer into a **heap file**, where rows are kept once. That way several indexes don’t copy the data.',
        'A **clustered index** stores the full row inside the index and skips that extra hop. In MySQL’s InnoDB the primary key is clustered, and secondary indexes point to the primary key.',
      ],
      facts: ['f8', 'f9', 'f10'],
      callouts: [{ kind: 'good-to-know', title: 'Covering index', body: 'A covering index stores a few extra columns, such as `total`, so some queries are answered from the index alone.', facts: ['f10'] }],
      whatChanged: [], metrics: [],
      scene: {
        nodes: [
          { id: 'idx', kind: 'database', label: 'Secondary index', sub: 'key → pointer', x: 1, y: 2, state: 'active' },
          { id: 'heap', kind: 'storage', label: 'Heap file', sub: 'rows stored once', x: 6, y: 2, state: 'active' },
          { id: 'clustered', kind: 'database', label: 'Clustered index', sub: 'key → full row', x: 1, y: 6, state: 'new' },
          { id: 'covering', kind: 'database', label: 'Covering index', sub: 'key → some columns', x: 6, y: 6, state: 'new' },
        ],
        edges: [edge('extra hop', 'idx', 'heap')],
        packets: [packet('extra hop', 'request')],
        legend: ['request'],
        caption: 'In the heap example, the secondary index points to a separate row. The clustered index stores the whole row, and the covering index stores the columns needed by some queries.',
      },
    },
    {
      id: 'column-order', short: 'Column order', kind: 'technique', title: 'Multi-column indexes follow their order',
      body: [
        'A **concatenated index** on `(customer_id, created_at)` is like a phone book sorted by last name, then first name.',
        'It answers “orders for customer 42” and “orders for customer 42 last week”. It is useless for “all orders last week”, just as a phone book can’t find everyone named Ana.',
      ],
      facts: ['f12'],
      callouts: [{ kind: 'warning', body: 'A standard B-tree on latitude and longitude cannot efficiently narrow both ranges at once. An R-tree can help, or you can map locations to one key with a space-filling curve and index that key with a B-tree.', facts: ['f13', 'f14'] }],
      whatChanged: ['+ Index on (customer_id, created_at)'], metrics: [],
      scene: {
        nodes: [
          { id: 'q1', kind: 'client', label: 'customer 42', x: 1, y: 1, state: 'active' },
          { id: 'q2', kind: 'client', label: 'customer 42, last week', x: 1, y: 4, state: 'active' },
          { id: 'q3', kind: 'client', label: 'all orders last week', x: 1, y: 7, state: 'failed' },
          { id: 'idx', kind: 'database', label: '(customer_id, created_at)', x: 8, y: 4, state: 'active' },
        ],
        edges: [
          edge('uses index', 'q1', 'idx'),
          edge('uses index ', 'q2', 'idx'),
          edge('no leading-key lookup', 'q3', 'idx', { style: 'error', broken: true }),
        ],
        packets: [packet('uses index', 'request'), packet('uses index ', 'request', { delayMs: 300 }), packet('no leading-key lookup', 'request', { dropAt: 0.6 })],
        legend: ['request', 'error'],
        caption: 'Filtering on customer_id lets the query narrow the index range. Filtering on created_at alone cannot use that leading sort order.',
      },
    },
    {
      id: 'write-cost', short: 'Indexes cost writes', kind: 'tradeoff', title: 'Every index slows every write',
      body: [
        'Each new order must now update the table *and* every index on it. Clustered and covering indexes also take extra storage.',
        'That’s why databases don’t index everything by default. You choose indexes from the queries your app really runs.',
      ],
      facts: ['f3', 'f11'],
      callouts: [], whatChanged: ['The insert also updates both secondary indexes shown.'],
      metrics: [{ id: 'writes', label: 'Secondary index updates shown', value: '2', illustrative: true, facts: [] }],
      scene: {
        nodes: [
          app,
          { id: 'idx1', kind: 'database', label: 'customer_id index', x: 6, y: 1, state: 'slow' },
          { id: 'idx2', kind: 'database', label: '(customer_id, created_at)', x: 6, y: 7, state: 'slow' },
          { ...table, state: 'active' },
        ],
        edges: [edge('insert row', 'app', 'table'), edge('update index 1', 'app', 'idx1'), edge('update index 2', 'app', 'idx2')],
        packets: [packet('insert row', 'request'), packet('update index 1', 'request', { delayMs: 200 }), packet('update index 2', 'request', { delayMs: 400 })],
        legend: ['request'],
        caption: 'The diagram shows the table insert and the updates to both secondary indexes.',
      },
    },
    {
      id: 'case-search', short: 'Words, not values', kind: 'case', title: 'A full-text index is an index too',
      body: [
        'Product search asks “which products mention *mug*?”. A full-text index maps each word in a **term dictionary** to a **postings list** of document IDs.',
        'Same idea, different key: here the key is a word, not a column value.',
      ],
      facts: ['f15'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [
          { id: 'search', kind: 'client', label: 'Search box', badge: '“mug”', x: 1, y: 4, state: 'active' },
          { id: 'terms', kind: 'database', label: 'Term dictionary', sub: 'mug → postings', x: 5, y: 4, state: 'active' },
          { id: 'docs', kind: 'storage', label: 'Products', sub: 'docs 3, 8, 12', tag: 'illustrative IDs', x: 10, y: 4, state: 'idle' },
        ],
        edges: [edge('look up mug', 'search', 'terms'), edge('doc IDs', 'terms', 'docs')],
        packets: [packet('look up mug', 'request'), packet('doc IDs', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'The search term is looked up in the term dictionary, which lists the matching product IDs.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Index for the queries you run',
      body: [
        'Without an index, a query scans every row. A secondary index finds matching rows fast. A clustered index stores the row inline. A covering index skips the extra lookup when it contains every column the query needs. Column order decides which queries a multi-column index serves. Every index makes writes slower.',
      ],
      facts: ['f1', 'f3', 'f5', 'f9', 'f10', 'f12'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [app, { id: 'idx', kind: 'database', label: 'Chosen indexes', x: 5, y: 1, state: 'active' }, table],
        edges: [edge('lookup', 'app', 'idx'), edge('fetch rows', 'idx', 'table')],
        packets: [packet('lookup', 'request'), packet('fetch rows', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'Queries go through a small set of chosen indexes to the rows they need.',
      },
    },
  ],
  wwh: {
    why: ['Without an index every lookup scans the table, so its cost grows with the data.'],
    when: [
      'Add an index for a frequent query that filters or joins on a column, such as user_id.',
      'Use a covering index when a hot query needs only a few columns.',
    ],
    whenNot: [
      'Avoid indexes nobody queries: each one slows every write.',
      'A filter on the second column alone cannot use the first column’s sort order to narrow the search.',
    ],
    how: [
      'Run CREATE INDEX on the column. The optimizer can use it without query changes.',
      'Store row pointers into a heap file, or keep the row in a clustered index to skip the extra hop.',
      'Put the column you always filter on first in a multi-column index.',
    ],
    tradeoffs: [
      'Faster reads cost slower writes and more storage.',
      'Clustered and covering indexes duplicate data, which takes extra effort to keep consistent.',
    ],
    facts: ['f1', 'f3', 'f5', 'f8', 'f9', 'f10', 'f11', 'f12', 'f17'],
  },
  quiz: [
    {
      q: 'You add an index on customer_id. What happens to the results of existing queries?',
      options: ['They stay the same, though they may run faster', 'They may now return duplicate rows', 'They must be rewritten to use the index'],
      answer: 0,
      explain: 'An index is derived from the data. It can change query speed, and the optimizer can use it without any SQL changes.',
      facts: ['f2', 'f17'],
    },
    {
      q: 'An index on (lastname, firstname) exists. Which query can it NOT serve efficiently?',
      options: ['Everyone with last name Kim', 'Everyone named Kim Ana', 'Everyone with first name Ana'],
      answer: 2,
      explain: 'The phone book groups entries by last name first, so a first-name filter alone does not identify a range to search.',
      facts: ['f12'],
    },
    {
      q: 'Why don’t databases index every column by default?',
      options: ['Indexes change query results', 'Every index must be updated on each write, slowing writes', 'Only one index is allowed per table'],
      answer: 1,
      explain: 'Each index speeds some reads but adds work to every write.',
      facts: ['f3'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Without an index, finding a key means scanning the whole data file, so lookup cost is O(n) and doubling the records doubles the lookup time.", cite: "DDIA p.91" },
    { id: 'f2', claim: "An index is an additional structure derived from the primary data; adding or removing an index does not change the data, only the performance of queries.", cite: "DDIA p.91" },
    { id: 'f3', claim: "Every index slows down writes because it must be updated on every write, so databases do not index everything by default; the developer or administrator picks indexes from the application's typical query patterns.", cite: "DDIA p.91" },
    { id: 'f4', claim: "A primary key uniquely identifies one row, and the primary key index is used to resolve references to that row.", cite: "DDIA p.104" },
    { id: 'f5', claim: "Secondary indexes are created with the CREATE INDEX command and are often crucial for efficient joins; for example, an index on the user_id columns finds all rows belonging to the same user.", cite: "DDIA p.104" },
    { id: 'f6', claim: "A secondary index can have multiple rows for the same key. It can store a list of matching row identifiers for each key or append a row identifier to each key.", cite: "DDIA p.105" },
    { id: 'f7', claim: "Both B-trees and log-structured indexes can be used as secondary indexes.", cite: "DDIA p.105" },
    { id: 'f8', claim: "An index value can be the row itself or a reference to a row stored elsewhere in a heap file; the heap file keeps the data in one place, so several secondary indexes do not duplicate it.", cite: "DDIA p.105" },
    { id: 'f9', claim: "A clustered index stores the row directly inside the index to avoid the extra hop to the heap file; in MySQL's InnoDB the primary key is always a clustered index and secondary indexes refer to the primary key.", cite: "DDIA p.105" },
    { id: 'f10', claim: "A covering index stores some of a table's columns inside the index, so some queries can be answered from the index alone.", cite: "DDIA p.105" },
    { id: 'f11', claim: "Clustered and covering indexes can speed up reads, but they need additional storage, can add overhead on writes, and need extra effort to keep the duplicated data consistent.", cite: "DDIA p.105" },
    { id: 'f12', claim: "A concatenated index combines several fields into one key in a defined order; like a phone book indexed by (lastname, firstname), it finds people by last name or by last and first name, but is useless for first name alone.", cite: "DDIA p.106" },
    { id: 'f13', claim: "A standard B-tree or LSM-tree index cannot efficiently answer a two-dimensional range query such as restaurants inside a map rectangle: it can narrow latitude or longitude, but not both at once.", cite: "DDIA p.106" },
    { id: 'f14', claim: "Such queries can map a location to one number with a space-filling curve and use a regular B-tree, or more commonly use a spatial index such as an R-tree, as PostGIS does.", cite: "DDIA p.106" },
    { id: 'f15', claim: "A full-text search index lets you look up a keyword in a term dictionary and find the postings list of all document IDs that contain it.", cite: "DDIA p.421" },
    { id: 'f16', claim: "A B-tree with n keys has a height of O(log n), so even a very large tree needs only a few page references to find a key.", cite: "DDIA p.101" },
    { id: 'f17', claim: "In a relational database the query optimizer decides which indexes to use. Existing queries can use a suitable new index without being rewritten.", cite: "DDIA p.59" },
  ],
}

export default lesson
