import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

// Running example: the grocery retailer from DDIA ch3 (fact_sales, dim_product, dim_store).
const till: DNode = { id: 'till', kind: 'client', label: 'Store checkout', x: 1, y: 2, state: 'active' }
const sales: DNode = { id: 'sales', kind: 'database', label: 'Sales DB', sub: 'OLTP', x: 5, y: 2, state: 'active' }
const analyst: DNode = { id: 'analyst', kind: 'user', label: 'Business analyst', x: 1, y: 6, state: 'idle' }
const etl: DNode = { id: 'etl', kind: 'worker', label: 'ETL job', sub: 'extract · transform · load', x: 8, y: 2, state: 'idle' }
const warehouse: DNode = { id: 'dw', kind: 'database', label: 'Data warehouse', sub: 'OLAP', x: 8, y: 6, state: 'idle' }

function edge(id: string, from: string, to: string, label: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, label, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edgeId: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge: edgeId, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const checkoutWrite = edge('checkout-write', 'till', 'sales', 'Save one sale')
const extract = edge('extract', 'sales', 'etl', 'Extract changes', { style: 'async' })
const load = edge('load', 'etl', 'dw', 'Transform + load', { style: 'async' })
const ask = edge('ask', 'analyst', 'dw', 'Revenue per store, Jan?')

const lesson: Lesson = {
  num: 31,
  slug: 'oltp-vs-olap',
  title: 'OLTP vs OLAP, warehouses, star schema, column storage',
  summary: 'Keep checkout fast while analysts scan years of sales: split transaction and analytic workloads, model facts in a star schema, and store them by column.',
  level: 'Intermediate',
  minutes: 12,
  prereqs: ['storage-engines', 'indexes'],
  learn: [
    'Tell an OLTP access pattern from an OLAP one',
    'Explain why analysts get their own warehouse',
    'Read a star schema: facts and dimensions',
    'See why column storage speeds up scans',
    'Name what column stores make harder',
  ],
  steps: [
    {
      id: 'two-questions', short: 'Two kinds of question', kind: 'problem',
      title: 'One database, two very different questions',
      body: [
        'A grocery chain records every sale. At the till, the app saves one sale and looks up a few rows by key. That is **online transaction processing (OLTP)**.',
        'Then a business analyst asks: “What was each store’s total revenue in January?” That question is different. It scans a huge number of sales and adds them up. That is an **analytic (OLAP)** query.',
      ],
      facts: ['f1', 'f2'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [till, sales, analyst],
        edges: [checkoutWrite, edge('ask-sales', 'analyst', 'sales', 'Revenue per store, Jan?', { active: false })],
        packets: [packet('checkout-write', 'request')],
        legend: ['request'],
        caption: 'The checkout writes one sale to the Sales database. An analyst also wants the January revenue total for each store.',
      },
    },
    {
      id: 'same-db', short: 'Query the live DB', kind: 'naive',
      title: 'First idea: run the report on the sales database',
      body: [
        'The data is already there, and SQL handles both kinds of query. So the analyst points the report straight at the live Sales DB.',
        'Early on, that is exactly what companies did: the same databases served transactions and analytics.',
      ],
      facts: ['f2', 'f4'],
      callouts: [], whatChanged: ['The analyst queries the OLTP database directly.'], metrics: [],
      scene: {
        nodes: [till, sales, analyst],
        edges: [checkoutWrite, edge('ask-sales', 'analyst', 'sales', 'SUM(revenue) … GROUP BY store')],
        packets: [packet('checkout-write', 'request'), packet('ask-sales', 'request', { delayMs: 400 })],
        legend: ['request'],
        caption: 'Checkout writes and the analyst’s report both hit the same Sales database.',
      },
    },
    {
      id: 'scan-hurts', short: 'Checkout slows down', kind: 'break',
      title: 'A big scan competes with every checkout',
      body: [
        'Checkout needs low latency and high availability. It is often critical to the operation of the business.',
        'An ad-hoc analytic query often scans large parts of the dataset. While it runs, it can drag down the transactions running at the same time. That is why database admins guard their OLTP databases from analysts.',
      ],
      facts: ['f2', 'f5', 'f6'],
      callouts: [{
        kind: 'anti-pattern', title: 'Reports on the primary',
        body: 'Running heavy, unplanned scans on the database that serves customers puts their latency at the mercy of the report.',
        facts: ['f6'],
      }],
      whatChanged: ['The live database is shared by short writes and long scans.'], metrics: [],
      scene: {
        nodes: [{ ...till, state: 'slow', badge: 'Checkout waiting' }, { ...sales, state: 'slow', badge: 'Scanning…' }, { ...analyst, state: 'active' }],
        edges: [
          checkoutWrite,
          edge('ask-sales', 'analyst', 'sales', 'Scan all January sales'),
        ],
        packets: [packet('ask-sales', 'request', { count: 3, durationMs: 1400 }), packet('checkout-write', 'request', { durationMs: 2200 })],
        legend: ['request'],
        caption: 'The analyst’s long scan keeps the Sales database busy, and the checkout write slows down.',
      },
    },
    {
      id: 'warehouse', short: 'Add a warehouse', kind: 'technique',
      title: 'Give analysts their own copy: the data warehouse',
      body: [
        'Big companies run many OLTP systems: the website, store checkouts, warehouse inventory, and more.',
        'A **data warehouse** is a separate database holding a read-only copy of their data. Analysts can query it as hard as they like without touching OLTP.',
        'The copy arrives by **ETL**: extract from each OLTP database (a periodic dump or a stream of changes), transform it into an analysis-friendly shape, clean it, then load it.',
      ],
      facts: ['f2', 'f7', 'f8', 'f22'],
      callouts: [{
        kind: 'key-idea', body: 'Separate the workloads, not just the tables. Each side can then be tuned for its own access pattern.',
        facts: ['f7', 'f10'],
      }],
      whatChanged: ['+ ETL job', '+ Data warehouse', 'The analyst moves off the Sales DB.'], metrics: [],
      scene: {
        nodes: [till, sales, { ...etl, state: 'new' }, { ...warehouse, state: 'new' }, analyst],
        edges: [checkoutWrite, extract, load, ask],
        packets: [
          packet('checkout-write', 'request'),
          packet('extract', 'async', { delayMs: 600 }),
          packet('load', 'async', { delayMs: 1500 }),
          packet('ask', 'request', { delayMs: 300 }),
        ],
        legend: ['request', 'async'],
        caption: 'Sales flow from the Sales DB through an ETL job into the warehouse. The analyst queries only the warehouse.',
      },
    },
    {
      id: 'star', short: 'Star schema', kind: 'technique',
      title: 'Shape the warehouse as a star',
      body: [
        'Many warehouses use a **star schema**. In the middle sits a **fact table**, `fact_sales`. Each row is one event: one product bought at one time.',
        'Some columns hold values like the price. Others are keys into **dimension tables**: which product, which store, which date. Dimensions answer who, what, where and when.',
        'Fact tables grow huge. A big retailer can hold tens of petabytes of history, mostly in fact tables.',
      ],
      facts: ['f12', 'f13', 'f14'],
      callouts: [], whatChanged: ['The warehouse holds one fact table and several dimension tables.'], metrics: [],
      scene: {
        nodes: [
          { id: 'fact', kind: 'database', label: 'fact_sales', sub: 'one row per product purchased', x: 6, y: 4, state: 'active' },
          { id: 'dim-product', kind: 'database', label: 'dim_product', sub: 'what', x: 2, y: 1, state: 'idle' },
          { id: 'dim-store', kind: 'database', label: 'dim_store', sub: 'where', x: 10, y: 1, state: 'idle' },
          { id: 'dim-date', kind: 'database', label: 'dim_date', sub: 'when', x: 2, y: 7, state: 'idle' },
          { id: 'dim-customer', kind: 'database', label: 'dim_customer', sub: 'who', x: 10, y: 7, state: 'idle' },
        ],
        edges: [
          edge('fk-product', 'fact', 'dim-product', 'product_sk'),
          edge('fk-store', 'fact', 'dim-store', 'store_sk'),
          edge('fk-date', 'fact', 'dim-date', 'date_key'),
          edge('fk-customer', 'fact', 'dim-customer', 'customer_sk'),
        ],
        packets: [],
        legend: ['request'],
        caption: 'The fact table sits in the center with foreign keys pointing out to four dimension tables, like the rays of a star.',
      },
    },
    {
      id: 'rows-waste', short: 'Rows read too much', kind: 'break',
      title: 'Row storage reads columns the query never uses',
      body: [
        '`fact_sales` can have over 100 columns, but a typical analytic query touches only 4 or 5. The book’s “fruit or candy by weekday” query needs just three columns from `fact_sales`: `date_key`, `product_sk` and `quantity`.',
        'Most OLTP databases store a whole row together on disk. In the book’s example, the row store loads all 100+ values of each candidate row before parsing and filtering it. That can take a long time.',
      ],
      facts: ['f14', 'f15'],
      callouts: [],
      whatChanged: ['The scan reads every column of each candidate row.'],
      metrics: [
        { id: 'cols-needed', label: 'Columns needed', value: '3', illustrative: false, facts: ['f14'] },
        { id: 'cols-in-row', label: 'Columns per row', value: '100+', illustrative: false, facts: ['f14'] },
      ],
      scene: {
        nodes: [
          { id: 'rowstore', kind: 'storage', label: 'Row-oriented file', sub: 'row 1 | row 2 | row 3 …', x: 2, y: 4, state: 'slow' },
          { id: 'engine', kind: 'server', label: 'Query engine', x: 7, y: 4, state: 'active', badge: 'Needs 3 columns' },
          { ...analyst, x: 11, y: 4 },
        ],
        edges: [
          edge('read-rows', 'rowstore', 'engine', 'Whole rows (100+ cols)', { style: 'response' }),
          edge('answer', 'engine', 'analyst', 'Result', { style: 'response' }),
        ],
        packets: [packet('read-rows', 'response', { count: 4, durationMs: 1600 }), packet('answer', 'response', { delayMs: 1800 })],
        legend: ['response'],
        caption: 'The engine pulls whole rows from a row-oriented file even though the query uses only three columns.',
      },
    },
    {
      id: 'columns', short: 'Store by column', kind: 'technique',
      title: 'Store each column on its own',
      body: [
        '**Column-oriented storage** flips the layout. All values of one column are stored together, say one file per column.',
        'From `fact_sales`, the query reads only the `date_key`, `product_sk` and `quantity` files. It also reads the date and product dimensions.',
        'Every column file keeps rows in the same order. To rebuild row k, take the kth entry from each file.',
      ],
      facts: ['f14', 'f16', 'f17'],
      callouts: [],
      whatChanged: ['+ One file per column', 'The engine reads 3 column files instead of whole rows.'],
      metrics: [
        { id: 'cols-needed', label: 'Columns read', value: '3', illustrative: false, facts: ['f14', 'f16'] },
      ],
      scene: {
        nodes: [
          { id: 'col-date', kind: 'storage', label: 'date_key', x: 1, y: 1, state: 'active' },
          { id: 'col-product', kind: 'storage', label: 'product_sk', x: 1, y: 4, state: 'active' },
          { id: 'col-qty', kind: 'storage', label: 'quantity', x: 1, y: 7, state: 'active' },
          { id: 'col-other', kind: 'storage', label: 'Other columns', sub: 'not read', x: 4, y: 7, state: 'dimmed' },
          { id: 'engine', kind: 'server', label: 'Query engine', x: 7, y: 4, state: 'active' },
          { ...analyst, x: 11, y: 4 },
        ],
        edges: [
          edge('read-date', 'col-date', 'engine', 'date_key', { style: 'response' }),
          edge('read-product', 'col-product', 'engine', 'product_sk', { style: 'response' }),
          edge('read-qty', 'col-qty', 'engine', 'quantity', { style: 'response' }),
          edge('answer', 'engine', 'analyst', 'Result', { style: 'response' }),
        ],
        packets: [
          packet('read-date', 'response'),
          packet('read-product', 'response'),
          packet('read-qty', 'response'),
          packet('answer', 'response', { delayMs: 1000 }),
        ],
        legend: ['response'],
        caption: 'The diagram shows the fact-table reads. The engine reads three fact columns and skips the rest of the fact table.',
      },
    },
    {
      id: 'compress', short: 'Compress columns', kind: 'technique',
      title: 'Columns compress well',
      body: [
        'Values inside one column often repeat, like the same product ID many times. Repetition is good news for compression.',
        'One trick is a **bitmap** per distinct value, one bit per row, which can then be run-length encoded. The column ends up remarkably small, so there is even less to read from disk.',
      ],
      facts: ['f18'],
      callouts: [{
        kind: 'good-to-know', body: 'Analytic scans are often limited by disk **bandwidth**, while OLTP lookups are often limited by disk **seek time**. Reading fewer, smaller columns attacks the bandwidth problem.',
        facts: ['f21'],
      }],
      whatChanged: ['Each column file is stored compressed.'], metrics: [],
      scene: {
        nodes: [
          { id: 'col-product', kind: 'storage', label: 'product_sk', sub: '69 69 69 69 74 31 31 …', x: 2, y: 4, state: 'active' },
          { id: 'bitmap', kind: 'storage', label: 'Bitmaps + RLE', sub: 'e.g. “=69: 0, 4, 12, 2”', x: 8, y: 4, state: 'new' },
        ],
        edges: [edge('encode', 'col-product', 'bitmap', 'Encode')],
        packets: [packet('encode', 'request')],
        legend: ['request'],
        caption: 'A repetitive product_sk column is encoded into compact run-length-encoded bitmaps. Values are from the book’s Figure 3-11.',
      },
    },
    {
      id: 'tradeoffs', short: 'What it costs', kind: 'tradeoff',
      title: 'Fast reads, harder writes, and less flexible shortcuts',
      body: [
        'Sorted, compressed columns make writes harder. Inserting a row in the middle would most likely mean rewriting every column file. One fix is to buffer new writes in memory and merge them into fresh column files in bulk.',
        'Precomputed totals (a **data cube**) make some queries very fast. But you can only ask what the cube was built for, so most warehouses keep the raw facts too.',
        'And a warehouse is extra machinery. Small companies rarely need one: their data often fits a normal SQL database, or even a spreadsheet.',
      ],
      facts: ['f19', 'f20', 'f9'],
      callouts: [],
      whatChanged: ['New sales land in an in-memory buffer, then merge in bulk.'], metrics: [],
      scene: {
        nodes: [
          { ...etl, x: 1, y: 4, state: 'active' },
          { id: 'buffer', kind: 'cache', label: 'In-memory buffer', sub: 'recent writes', x: 5, y: 4, state: 'new' },
          { id: 'colfiles', kind: 'storage', label: 'Column files', sub: 'rewritten in bulk', x: 10, y: 4, state: 'idle' },
        ],
        edges: [
          edge('buffer-write', 'etl', 'buffer', 'New sales'),
          edge('merge', 'buffer', 'colfiles', 'Merge in bulk', { style: 'async' }),
        ],
        packets: [packet('buffer-write', 'request', { count: 3 }), packet('merge', 'async', { delayMs: 1800, durationMs: 1400 })],
        legend: ['request', 'async'],
        caption: 'New rows collect in an in-memory buffer and are periodically merged into new column files.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap',
      title: 'Two workloads, two kinds of storage',
      body: [
        '**OLTP**: users, many small requests, a few rows by key, latest state. **OLAP**: analysts, fewer but huge queries, aggregates over history.',
        'Keep them apart with a warehouse fed by ETL. Model it as a star schema. Store facts by column so scans read only what they need.',
      ],
      facts: ['f2', 'f3', 'f7', 'f8', 'f12', 'f16', 'f21'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [till, { ...sales, state: 'active' }, { ...etl, state: 'active' }, { ...warehouse, state: 'active', sub: 'OLAP · star schema · columns' }, { ...analyst, state: 'active' }],
        edges: [checkoutWrite, extract, load, ask],
        packets: [
          packet('checkout-write', 'request'),
          packet('extract', 'async', { delayMs: 600 }),
          packet('load', 'async', { delayMs: 1500 }),
          packet('ask', 'request', { delayMs: 300 }),
          packet('ask', 'response', { reverse: true, delayMs: 1300 }),
        ],
        legend: ['request', 'response', 'async'],
        caption: 'Checkout stays on the OLTP database. ETL copies sales into a columnar, star-schema warehouse that serves the analyst.',
      },
    },
  ],
  wwh: {
    why: [
      'Analytic queries scan large parts of the data and can slow the transactions that customers are waiting on.',
      'The OLTP indexing techniques covered in the book are less suited to analytic queries.',
    ],
    when: [
      'You have several OLTP systems and analysts who need ad-hoc queries over their combined history.',
      'Queries aggregate millions of rows but touch only a handful of columns.',
    ],
    whenNot: [
      'A small company with few systems and little data can often query a normal SQL database, or a spreadsheet, instead.',
    ],
    how: [
      'Copy OLTP data into a separate warehouse with ETL (extract, transform, load).',
      'Model it as a star schema: a fact table of events plus dimension tables.',
      'Store facts by column, and compress each column.',
    ],
    tradeoffs: [
      'Sorted, compressed column stores make writes harder. One option is to buffer inserts in memory and merge them in bulk.',
      'Data cubes speed up known queries but lose the flexibility of the raw facts.',
    ],
    facts: ['f3', 'f6', 'f7', 'f8', 'f9', 'f10', 'f12', 'f14', 'f16', 'f18', 'f19', 'f20', 'f21', 'f22'],
  },
  quiz: [
    {
      q: 'Why do database admins usually keep analysts off the OLTP database?',
      options: [
        'SQL cannot express analytic queries',
        'Big analytic scans can slow the transactions running at the same time',
        'OLTP databases hold no history at all',
      ],
      answer: 1,
      explain: 'Ad-hoc analytic queries often scan large parts of the data, which can hurt concurrent transactions. SQL itself works for both kinds of query.',
      facts: ['f4', 'f6'],
    },
    {
      q: 'A query reads 3 columns of a 100-column fact table. Why does column storage help?',
      options: [
        'It reads only the files for those 3 columns',
        'It keeps each whole row together on disk',
        'It skips rows that have no index',
      ],
      answer: 0,
      explain: 'With one file per column, the query loads only the columns it uses. In the row-store example, the engine loads whole candidate rows before filtering.',
      facts: ['f15', 'f16'],
    },
    {
      q: 'What becomes harder in a sorted, compressed column store?',
      options: [
        'Reading a few columns',
        'Inserting a row in the middle of the table',
        'Compressing repetitive values',
      ],
      answer: 1,
      explain: 'An in-place insert would most likely mean rewriting all the column files. One way to avoid that rewrite for each insert is to buffer writes in memory and merge them in bulk.',
      facts: ['f19'],
    },
  ],
  sources: [
    { id: 'f1', claim: "In online transaction processing (OLTP), an application usually looks up a small number of records by key through an index, and inserts or updates records based on user input.", cite: "DDIA p.109" },
    { id: 'f2', claim: "An analytic query usually scans a huge number of records and computes aggregates such as a count, sum or average, instead of returning raw records; an example is the total revenue of each store in January.", cite: "DDIA p.109" },
    { id: 'f3', claim: "OLTP reads a few records by key, writes with low latency from user input, serves end users, and holds the latest state; OLAP aggregates over many records, loads data in bulk (ETL) or from an event stream, serves internal analysts, and holds a history of events.", cite: "DDIA p.110" },
    { id: 'f4', claim: "At first the same databases served both transaction processing and analytic queries, and SQL works well for both kinds of query.", cite: "DDIA p.110" },
    { id: 'f5', claim: "OLTP systems are usually expected to be highly available and to process transactions with low latency, since they are often critical to the operation of the business.", cite: "DDIA p.110" },
    { id: 'f6', claim: "Database administrators are reluctant to let analysts run ad-hoc analytic queries on an OLTP database, because those queries often scan large parts of the dataset and can hurt the performance of transactions running at the same time.", cite: "DDIA p.110" },
    { id: 'f7', claim: "A data warehouse is a separate database that analysts can query without affecting OLTP operations; it holds a read-only copy of the data from the company's OLTP systems.", cite: "DDIA p.110" },
    { id: 'f8', claim: "In ETL, data is extracted from OLTP databases by a periodic dump or a continuous stream of updates, transformed into an analysis-friendly schema, cleaned up, and loaded into the warehouse.", cite: "DDIA pp.110–111" },
    { id: 'f9', claim: "Small companies rarely have a data warehouse, because they have few OLTP systems and their data is often small enough to query in a conventional SQL database or even a spreadsheet.", cite: "DDIA p.111" },
    { id: 'f10', claim: "A separate warehouse can be optimized for analytic access patterns; the indexing algorithms discussed earlier in the chapter work well for OLTP but are less suited to analytic queries.", cite: "DDIA p.111" },
    { id: 'f11', claim: "A data warehouse and an OLTP database can both offer a SQL interface while having very different internals, because each is optimized for a different query pattern.", cite: "DDIA p.112" },
    { id: 'f12', claim: "In a star schema, a fact table sits at the center and each of its rows is an event, such as one product bought by a customer; some columns are attributes like the price, and others are foreign keys to dimension tables that describe the who, what, where, when, how and why of the event; the book's example has fact_sales with dimension tables dim_product, dim_store, dim_date and dim_customer, joined via keys such as product_sk, store_sk, date_key and customer_sk.", cite: "DDIA pp.112–114" },
    { id: 'f13', claim: "Fact tables can become extremely large; a big enterprise may hold tens of petabytes of transaction history in its warehouse, mostly in fact tables.", cite: "DDIA p.112" },
    { id: 'f14', claim: "Fact tables often have over 100 columns, yet a typical warehouse query touches only 4 or 5 of them; the book's fruit-or-candy query reads just three columns of fact_sales (date_key, product_sk and quantity).", cite: "DDIA pp.114–115" },
    { id: 'f15', claim: "Most OLTP databases store data row by row, keeping all values of a row next to each other; in the book's example, a row-oriented engine loads whole candidate rows from disk and parses them before filtering, even when indexes identify those candidates.", cite: "DDIA p.115" },
    { id: 'f16', claim: "Column-oriented storage keeps all the values of each column together; if each column is a separate file, a query reads and parses only the columns it uses.", cite: "DDIA pp.115–116" },
    { id: 'f17', claim: "Every column file stores the rows in the same order, so taking the kth entry from each column file rebuilds the kth row.", cite: "DDIA p.116" },
    { id: 'f18', claim: "Compressing columns further cuts the disk throughput a query needs; column values are often repetitive, which suits compression, and bitmap encoding (one bitmap per distinct value, one bit per row), optionally run-length encoded, can make a column very compact.", cite: "DDIA pp.116–117" },
    { id: 'f19', claim: "Compressed, sorted columns make writes harder: inserting a row in the middle would most likely mean rewriting all the column files; one solution buffers writes in memory and merges them into new column files in bulk.", cite: "DDIA p.120" },
    { id: 'f20', claim: "A data cube precomputes aggregates so some queries become very fast, but it is less flexible than querying raw data, so most warehouses keep as much raw data as possible and use cubes only as a performance boost.", cite: "DDIA pp.121–122" },
    { id: 'f21', claim: "OLTP systems are user-facing, see many requests, and touch few records per query, so disk seek time is often the bottleneck; analytic systems get fewer queries, but each may scan millions of records, so disk bandwidth is often the bottleneck and column storage is a popular fix.", cite: "DDIA p.122" },
    { id: 'f22', claim: "A large company may run many separate OLTP systems, for example a customer-facing website, point-of-sale (checkout) systems in stores, and inventory tracking in warehouses.", cite: "DDIA p.110" },
  ],
}

export default lesson
