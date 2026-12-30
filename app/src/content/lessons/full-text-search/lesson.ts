import type { DNode, DEdge, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

const user: DNode = { id: 'user', kind: 'client', label: 'Shopper', x: 1, y: 4, state: 'active' }
const api: DNode = { id: 'api', kind: 'server', label: 'Search API', x: 4, y: 4, state: 'active' }
const db: DNode = { id: 'db', kind: 'database', label: 'Product DB', sub: 'system of record', x: 8, y: 6, state: 'idle' }
const index: DNode = { id: 'index', kind: 'storage', label: 'Inverted index', sub: 'term → postings', x: 8, y: 2, state: 'new' }

function edge(id: string, from: string, to: string, label?: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, label, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edgeId: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge: edgeId, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 28,
  slug: 'full-text-search',
  title: 'Full-text search & inverted indexes',
  summary: 'Find every product that mentions a word without reading every product, then put the best match first.',
  level: 'Intermediate',
  minutes: 12,
  prereqs: ['indexes'],
  learn: [
    'Explain why scanning every document gets slower as data grows',
    'Build an inverted index from terms to postings lists',
    'Rank matches with tf–idf and BM25 ideas',
    'Keep a search index in step with the database',
    'Choose between document- and term-partitioned indexes',
  ],
  steps: [
    {
      id: 'search-box', short: 'A search box', kind: 'problem', title: 'Find every product that mentions a word',
      body: [
        'A shop has a search box. A shopper types **garlic** and expects every product whose description mentions that word.',
        'This is full-text search: given a word in a query, find all the documents that contain it. Here each product description is one document.',
      ],
      facts: ['f4', 'f19'],
      callouts: [{ kind: 'good-to-know', body: 'Full-text search is often used alongside a main database, not instead of it.', facts: ['f19'] }],
      whatChanged: [], metrics: [],
      scene: {
        nodes: [user, api, db],
        edges: [edge('q', 'user', 'api', 'search "garlic"')],
        packets: [packet('q', 'request')],
        legend: ['request'],
        caption: 'A shopper sends the word garlic to the search API, which only has the product database to work with.',
      },
    },
    {
      id: 'scan-all', short: 'Read every row', kind: 'naive', title: 'First try: read every description',
      body: [
        'The quick fix is to read every description, split it into words, and check whether one of those words is garlic.',
        'This works on day one. The shop has a few hundred products, and each search finishes quickly.',
      ],
      facts: ['f1'],
      callouts: [], whatChanged: ['+ The API scans every product on each search'],
      metrics: [{ id: 'rows', label: 'Rows read per search', value: '500', illustrative: true, facts: [] }],
      scene: {
        nodes: [user, api, { ...db, state: 'active', badge: 'scan all rows' }],
        edges: [edge('q', 'user', 'api', 'search "garlic"'), edge('scan', 'api', 'db', 'read every description')],
        packets: [packet('q', 'request'), packet('scan', 'request', { delayMs: 900, count: 3 })],
        legend: ['request'],
        caption: 'For each search, the API reads every product description from the database.',
      },
    },
    {
      id: 'scan-grows', short: 'Scans grow', kind: 'break', title: 'Twice the products, twice the wait',
      body: [
        'A lookup that has to read everything costs O(n). Double the number of records and each lookup takes about twice as long.',
        'The catalog grows to millions of products. Every search now reads all of them, even when only three products mention garlic.',
      ],
      facts: ['f1'],
      callouts: [{ kind: 'anti-pattern', body: 'Reading the whole dataset for each query does not stay fast as the data grows.', facts: ['f1'] }],
      whatChanged: ['The database is busy with scans'],
      metrics: [{ id: 'rows', label: 'Rows read per search', value: '2,000,000', illustrative: true, facts: [] }],
      scene: {
        nodes: [{ ...user, state: 'slow', badge: 'still waiting' }, { ...api, state: 'slow' }, { ...db, state: 'failed', badge: 'scan all rows' }],
        edges: [edge('q', 'user', 'api', 'search "garlic"'), edge('scan', 'api', 'db', 'read 2M descriptions', { style: 'error' })],
        packets: [packet('scan', 'error', { count: 4, durationMs: 1600 })],
        legend: ['request', 'error'],
        caption: 'In this illustrative example, repeated scans of millions of rows overload the database and the shopper waits longer.',
      },
    },
    {
      id: 'invert', short: 'Invert the data', kind: 'technique', title: 'Index words, not documents',
      body: [
        'Turn the data around. For each word (a **term**), keep the IDs of every document that contains it. That list is the **postings list**.',
        'Building the index means splitting each description into its words and adding the document ID under each one. A search then jumps straight to the word instead of reading every product.',
      ],
      facts: ['f3', 'f14', 'f20'],
      callouts: [{ kind: 'key-idea', title: 'Inverted index', body: '`garlic → [12, 40, 77]`: the key is a term and the value is the list of documents that mention it.', facts: ['f3'] }],
      whatChanged: ['+ Inverted index: term → postings list'],
      metrics: [],
      scene: {
        nodes: [
          { ...db, state: 'active' },
          index,
          { id: 'n1', kind: 'note', label: 'garlic → 12, 40, 77', x: 2, y: 1, state: 'idle' },
          { id: 'n2', kind: 'note', label: 'soup → 40, 51', x: 2, y: 4, state: 'idle' },
          { id: 'n3', kind: 'note', label: 'tomato → 51, 77', x: 2, y: 7, state: 'idle' },
        ],
        edges: [edge('build', 'db', 'index', 'split into words', { style: 'async' })],
        packets: [packet('build', 'async', { count: 3 })],
        legend: ['async'],
        caption: 'Each product description is split into words, and each word points to the IDs of the products that contain it. The IDs are illustrative.',
      },
    },
    {
      id: 'lookup', short: 'Look up terms', kind: 'technique', title: 'A query reads only its own postings',
      body: [
        'Now the query **garlic soup** reads two short lists: `garlic → 12, 40, 77` and `soup → 40, 51`.',
        'In this illustrative example the search keeps products found in both lists, so product 40 matches. It never touched the other millions of products.',
      ],
      facts: ['f3', 'f4', 'f14'],
      callouts: [], whatChanged: ['Search finds matching IDs in the index, then fetches the matching product from the database.'],
      metrics: [{ id: 'rows', label: 'Postings read', value: '5', illustrative: true, facts: [] }],
      scene: {
        nodes: [user, api, { ...index, state: 'active' }, { ...db, state: 'idle' }],
        edges: [
          edge('q', 'user', 'api', 'search "garlic soup"'),
          edge('look', 'api', 'index', 'garlic? soup?'),
          edge('fetch', 'api', 'db', 'get product 40', { active: false }),
        ],
        packets: [
          packet('q', 'request'),
          packet('look', 'request', { delayMs: 900 }),
          packet('look', 'response', { reverse: true, delayMs: 1800 }),
          packet('fetch', 'request', { delayMs: 2700 }),
        ],
        legend: ['request', 'response'],
        caption: 'The API reads the postings for two words from the index, then fetches the one product that appears in both.',
      },
    },
    {
      id: 'rank', short: 'Rank the matches', kind: 'technique', title: 'Put the most relevant match first',
      body: [
        'A popular word can match many products. A real index stores extra data so it can rank results by relevance.',
        '**tf–idf** gives a word a high weight in a document when it appears often in that document but in few documents overall, so common words count for little. **BM25** is a widely used ranking function built on the same idea. It also uses each document\'s length compared to the average.',
      ],
      facts: ['f6', 'f16', 'f17', 'f18'],
      callouts: [{ kind: 'good-to-know', body: 'BM25 treats a document as a bag of words. It does not care how close the query words are to each other.', facts: ['f18'] }],
      whatChanged: ['+ Relevance score per result'],
      metrics: [],
      scene: {
        nodes: [
          api,
          { ...index, state: 'active', sub: 'postings + counts' },
          { id: 'r1', kind: 'note', label: '#40 garlic ×3 → high', x: 1, y: 1, state: 'idle' },
          { id: 'r2', kind: 'note', label: '#77 garlic ×1 → lower', x: 1, y: 7, state: 'idle' },
        ],
        edges: [edge('score', 'api', 'index', 'score each match')],
        packets: [packet('score', 'request'), packet('score', 'response', { reverse: true, delayMs: 900 })],
        legend: ['request', 'response'],
        caption: 'In this illustrative BM25 example, garlic is the only query term, its inverse document frequency is positive, and the descriptions have equal length. The description with more garlic mentions scores higher.',
      },
    },
    {
      id: 'phrases-typos', short: 'Phrases & typos', kind: 'technique', title: 'Store positions for phrases, use edit distance for typos',
      body: [
        'A basic postings list only says *which* documents contain a word. If it also stores *where* each word appears, the index can answer phrase searches such as "garlic bread". That costs more space and more work to build.',
        'Typos need fuzzy search. Lucene can find words within an **edit distance**: a distance of 1 means one letter was added, removed or replaced, so "garlik" can still find "garlic".',
      ],
      facts: ['f9', 'f15', 'f6'],
      callouts: [], whatChanged: ['+ Word positions', '+ Fuzzy matching'],
      metrics: [],
      scene: {
        nodes: [
          user, api, { ...index, state: 'active' },
          { id: 'p1', kind: 'note', label: 'garlic → #40 @ word 3', x: 4, y: 1, state: 'idle' },
          { id: 'p2', kind: 'note', label: 'garlik ≈ garlic (1 edit)', x: 4, y: 7, state: 'idle' },
        ],
        edges: [edge('q', 'user', 'api', 'search "garlik"'), edge('fuzzy', 'api', 'index', 'within 1 edit')],
        packets: [packet('q', 'request'), packet('fuzzy', 'request', { delayMs: 900 }), packet('fuzzy', 'response', { reverse: true, delayMs: 1800 })],
        legend: ['request', 'response'],
        caption: 'The index keeps word positions for phrase search and finds garlic for the misspelled garlik. The product ID and word position are illustrative.',
      },
    },
    {
      id: 'keep-fresh', short: 'Keep it in sync', kind: 'technique', title: 'Feed the index from the database\'s change log',
      body: [
        'If the app writes to the database and then to the index itself, two racing writes can arrive in different orders. The two systems stay out of step, and no error tells you.',
        'Instead, capture the database\'s changes and apply them to the index in the same order (change data capture). Inside, Lucene writes new segment files and merges them in the background.',
      ],
      facts: ['f5', 'f7', 'f10', 'f11'],
      callouts: [{ kind: 'warning', title: 'Dual writes', body: 'Writing to the database and the index separately can leave them permanently different.', facts: ['f10'] }],
      whatChanged: ['+ Change stream from the database to the index'],
      metrics: [],
      scene: {
        nodes: [
          { id: 'seller', kind: 'client', label: 'Seller app', x: 1, y: 6, state: 'active' },
          { ...db, x: 5, y: 6, state: 'active' },
          { id: 'log', kind: 'queue', label: 'Change log', x: 9, y: 6, state: 'new' },
          { ...index, x: 9, y: 2, state: 'active', sub: 'segments merge in background' },
        ],
        edges: [
          edge('write', 'seller', 'db', 'update product'),
          edge('cdc', 'db', 'log', 'changes in order', { style: 'async' }),
          edge('apply', 'log', 'index', 'apply in order', { style: 'async' }),
        ],
        packets: [packet('write', 'request'), packet('cdc', 'async', { delayMs: 900 }), packet('apply', 'async', { delayMs: 1800 })],
        legend: ['request', 'async'],
        caption: 'The seller writes only to the database. Its change log feeds the search index in the same order.',
      },
    },
    {
      id: 'costs', short: 'What it costs', kind: 'tradeoff', title: 'Faster reads, more write work, harder scaling',
      body: [
        'Every index slows writes, because it has to be updated on each write. An inverted index makes searches fast but adds work each time a product is added.',
        'When the index outgrows one machine, you pick how to split it. **By document**: each shard indexes its own products, so a search has to ask every shard (scatter/gather). Elasticsearch works this way. **By term**: each query term goes to the shard holding that term. A single product can contain terms on several shards, so indexing it can require several writes.',
      ],
      facts: ['f2', 'f12', 'f13', 'f14'],
      callouts: [{ kind: 'good-to-know', body: 'Scatter/gather is prone to tail latency amplification, because the query has to wait for every shard.', facts: ['f12'] }],
      whatChanged: ['Index split across shards'],
      metrics: [],
      scene: {
        nodes: [
          api,
          { id: 's1', kind: 'shard', label: 'Shard A', sub: 'docs 1–1M', x: 9, y: 1, state: 'active' },
          { id: 's2', kind: 'shard', label: 'Shard B', sub: 'docs 1,000,001–2,000,000', x: 9, y: 4, state: 'active' },
          { id: 's3', kind: 'shard', label: 'Shard C', sub: 'docs 2,000,001+', x: 9, y: 7, state: 'slow' },
        ],
        edges: [edge('a', 'api', 's1', 'garlic?'), edge('b', 'api', 's2', 'garlic?'), edge('c', 'api', 's3', 'garlic?')],
        packets: [packet('a', 'request'), packet('b', 'request'), packet('c', 'request', { durationMs: 1800 })],
        legend: ['request'],
        caption: 'With a document-partitioned index the API sends the query to every shard and waits for the slowest. Shard ranges are illustrative.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Search the index, not the documents',
      body: [
        'Scanning every document costs time in proportion to the data. An inverted index maps each term to its postings list, so a query reads only the lists for its words.',
        'Rank matches with tf–idf or BM25, keep positions for phrases, and feed the index from the database\'s change log. Each index you add is extra write work.',
      ],
      facts: ['f1', 'f2', 'f3', 'f11', 'f15', 'f16', 'f17'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [user, api, { ...index, state: 'active' }, db],
        edges: [
          edge('q', 'user', 'api', 'search'),
          edge('look', 'api', 'index', 'postings + scores'),
          edge('cdc', 'db', 'index', 'change log', { style: 'async' }),
        ],
        packets: [packet('q', 'request'), packet('look', 'request', { delayMs: 900 }), packet('look', 'response', { reverse: true, delayMs: 1800 }), packet('cdc', 'async')],
        legend: ['request', 'response', 'async'],
        caption: 'Searches go to the inverted index, which the database keeps up to date through its change log.',
      },
    },
  ],
  wwh: {
    why: [
      'Scanning every document costs time in proportion to the data. An inverted index lets a query read only the postings for its words.',
      'Users expect the best match first. A real search index stores extra data so it can rank results by relevance.',
    ],
    when: [
      'Use it when users search free text in many documents, such as product descriptions or web pages.',
      'Use a search index with support for relevance ranking, fuzzy matching or synonyms when the query needs those features.',
    ],
    whenNot: [
      'Use an ordinary key index when the task is an exact-key lookup.',
    ],
    how: [
      'Split each document into words and append its ID to each word\'s postings list.',
      'At query time, read the postings for each query word, combine them, and score the matches (tf–idf or BM25).',
      'Feed the index from the database\'s change log so both apply changes in the same order.',
    ],
    tradeoffs: [
      'Every index slows writes, because each new document has to be added to it.',
      'Word positions allow phrase search but take more space and work to build.',
      'Document-partitioned indexes generally scatter searches across shards. Term-partitioned indexes route each term to its shard, and a document write may touch several shards.',
    ],
    facts: ['f1', 'f2', 'f3', 'f4', 'f6', 'f9', 'f11', 'f12', 'f13', 'f14', 'f15', 'f16', 'f17'],
  },
  quiz: [
    {
      q: 'In an inverted index, what does the key `garlic` point to?',
      options: ['The words that appear next to garlic', 'The IDs of all documents that contain garlic', 'The full text of the first document with garlic'],
      answer: 1,
      explain: 'The key is a term and the value is its postings list: the IDs of all documents that contain the term.',
      facts: ['f3'],
    },
    {
      q: 'For terms with the same term frequency in this document, which one gets the highest tf–idf weight?',
      options: ['The word that appears in the most documents', 'The word that appears in the fewest documents', 'All words get the same weight'],
      answer: 1,
      explain: 'tf–idf is high when a term is frequent in the document and rare across the collection. With equal term frequency, the rarest term gets the highest weight.',
      facts: ['f16'],
    },
    {
      q: 'The app writes each change to the database and then to the search index itself. What can go wrong?',
      options: ['Nothing, as long as both writes succeed', 'Racing writes can arrive in different orders and leave the two permanently different', 'The index will reject the second write'],
      answer: 1,
      explain: 'With dual writes, two clients\' writes can interleave differently at each system, so the values silently differ. Change data capture applies changes in one order.',
      facts: ['f10', 'f11'],
    },
  ],
  sources: [
    { id: 'f1', claim: 'If a lookup has to scan the whole database file, its cost is O(n): doubling the number of records doubles the lookup time.', cite: 'DDIA p.91' },
    { id: 'f2', claim: 'Well-chosen indexes speed up reads, but every index slows down writes because it must be updated on each write. An ordinary key index can locate the value for a particular key.', cite: 'DDIA p.91' },
    { id: 'f3', claim: 'A full-text index is a key-value structure where the key is a word (a term) and the value is the IDs of all documents containing it (the postings list).', cite: 'DDIA p.99' },
    { id: 'f4', claim: 'At its core, full-text search takes a word from a query and finds all documents (such as web pages or product descriptions) that mention it.', cite: 'DDIA p.99' },
    { id: 'f5', claim: 'Lucene, used by Elasticsearch and Solr, keeps its term-to-postings mapping in SSTable-like sorted files that are merged in the background.', cite: 'DDIA p.99' },
    { id: 'f6', claim: 'A real search index needs more than term dictionary and postings: extra data to rank results by relevance, correct misspellings and resolve synonyms.', cite: 'DDIA p.421' },
    { id: 'f7', claim: 'To add, remove or update documents, Lucene writes new segment files and merges and compacts them asynchronously in the background.', cite: 'DDIA pp.421–422' },
    { id: 'f9', claim: 'Lucene can search for words within an edit distance; a distance of 1 means one letter was added, removed or replaced.', cite: 'DDIA p.107' },
    { id: 'f10', claim: 'With dual writes to a database and a search index, concurrent writes can be applied in different orders, leaving the two permanently inconsistent without any error.', cite: 'DDIA p.460' },
    { id: 'f11', claim: 'Change data capture can apply a database\'s changes to a search index in the same order they were written, so the index matches the database.', cite: 'DDIA p.461' },
    { id: 'f12', claim: 'A document-partitioned (local) index generally sends a search to all partitions unless it can route the query to a subset. Scatter/gather is prone to tail latency amplification, and Elasticsearch uses document-partitioned indexes.', cite: 'DDIA p.221' },
    { id: 'f13', claim: 'A term-partitioned (global) index routes a single-term lookup to the partition holding that term. A multi-term query can contact several partitions, and a single document write may update several partitions.', cite: 'DDIA p.222' },
    { id: 'f14', claim: 'An inverted index enables fast full-text searches at the cost of extra processing when a document is added.', cite: 'Wikipedia: Inverted index' },
    { id: 'f15', claim: 'A word-level inverted index also stores the positions of each word in a document, which supports phrase searches but needs more space and processing to build.', cite: 'Wikipedia: Inverted index' },
    { id: 'f16', claim: 'A tf–idf weight is high when a term is frequent in the document and rare across the collection, so the weights tend to filter out common terms.', cite: 'Wikipedia: Tf–idf' },
    { id: 'f17', claim: 'BM25 is a tf–idf-like ranking function used by search engines; it scores a document using how often each query term appears in it, the document\'s length compared to the average length, and each term\'s inverse document frequency.', cite: 'Wikipedia: Okapi BM25' },
    { id: 'f18', claim: 'BM25 is a bag-of-words function: it ignores how close the query terms are to each other in the document.', cite: 'Wikipedia: Okapi BM25' },
    { id: 'f19', claim: 'Full-text search is a kind of data model that is often used alongside databases.', cite: 'DDIA p.85' },
    { id: 'f20', claim: 'The name "term" comes from full-text indexes, where the terms are all the words that occur in a document.', cite: 'DDIA p.222' },
  ],
}

export default lesson
