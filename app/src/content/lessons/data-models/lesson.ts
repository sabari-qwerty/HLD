import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

const app: DNode = { id: 'app', kind: 'server', label: 'Profile page', sub: 'app server', x: 1, y: 4, state: 'active' }

function edge(id: string, from: string, to: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edge: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const tables: DNode[] = [
  { id: 'users', kind: 'database', label: 'users', x: 7, y: 1, state: 'active' },
  { id: 'positions', kind: 'database', label: 'positions', sub: 'user_id →', x: 10, y: 3, state: 'active' },
  { id: 'education', kind: 'database', label: 'education', sub: 'user_id →', x: 10, y: 6, state: 'active' },
  { id: 'contact', kind: 'database', label: 'contact_info', sub: 'user_id →', x: 7, y: 8, state: 'active' },
]

const lesson: Lesson = {
  num: 23,
  slug: 'data-models',
  title: 'Data models: relational vs document vs graph (SQL vs NoSQL)',
  summary: 'Store a job-profile site’s résumés, watch the data grow connections, and pick the model that fits each shape of data.',
  level: 'Beginner',
  minutes: 12,
  prereqs: ['single-server-to-tiers'],
  learn: [
    'Spot one-to-many, many-to-one and many-to-many data',
    'Know when a document model fits and when it hurts',
    'Explain what joins and a query optimizer buy you',
    'Recognize when a graph model is the natural fit',
    'Compare SQL and NoSQL on joins, consistency and flexibility',
  ],
  steps: [
    {
      id: 'profile', short: 'A résumé to store', kind: 'problem', title: 'A profile is one user with many parts',
      body: [
        'A job-profile site shows résumés. Each user has a name and a summary once, but **many** jobs, schools and contact links. That is a **one-to-many** relationship.',
        'Every profile view loads all of it. How should the data be stored?',
      ],
      facts: ['f1', 'f28'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [
          { id: 'user', kind: 'user', label: 'User 251', x: 6, y: 4, state: 'active' },
          { id: 'jobs', kind: 'note', label: '2 jobs', x: 10, y: 1, state: 'idle' },
          { id: 'schools', kind: 'note', label: '2 schools', x: 10, y: 4, state: 'idle' },
          { id: 'links', kind: 'note', label: '2 contact links', x: 10, y: 7, state: 'idle' },
        ],
        edges: [
          edge('u-j', 'user', 'jobs', { style: 'async', active: false, label: 'has many' }),
          edge('u-s', 'user', 'schools', { style: 'async', active: false }),
          edge('u-l', 'user', 'links', { style: 'async', active: false }),
        ],
        packets: [],
        legend: ['async'],
        caption: 'One user owns several jobs, schools and contact links: a small tree of data.',
      },
    },
    {
      id: 'shred', short: 'Split into tables', kind: 'naive', title: 'First try: one table per part',
      body: [
        'The classic SQL design puts positions, education and contact info in separate tables, each with a `user_id` foreign key back to `users`.',
        'To show one profile, the page now runs a query per table, or one large multi-way join. Splitting a tree into tables like this can make the schema and the code more complicated than the data needs.',
      ],
      facts: ['f1', 'f2', 'f3'],
      callouts: [], whatChanged: ['+ 4 tables linked by user_id'],
      metrics: [{ id: 'queries', label: 'Queries per profile view', value: '4', illustrative: true, facts: [] }],
      scene: {
        nodes: [app, ...tables],
        edges: [
          edge('q-users', 'app', 'users', { bidirectional: true }),
          edge('q-pos', 'app', 'positions', { bidirectional: true }),
          edge('q-edu', 'app', 'education', { bidirectional: true }),
          edge('q-con', 'app', 'contact', { bidirectional: true }),
        ],
        packets: [
          packet('q-users', 'request'), packet('q-pos', 'request', { delayMs: 300 }),
          packet('q-edu', 'request', { delayMs: 600 }), packet('q-con', 'request', { delayMs: 900 }),
        ],
        legend: ['request'],
        caption: 'The profile page queries four separate tables to build one résumé.',
      },
    },
    {
      id: 'document', short: 'One document', kind: 'technique', title: 'A document keeps the tree together',
      body: [
        'A **document database** can store the whole résumé as one document, represented here as JSON. The jobs and schools sit inside it.',
        'All the profile lives in one place, so **one query** loads it. When data is a tree that is usually read all at once, a document model is probably a good fit.',
      ],
      facts: ['f2', 'f4', 'f5', 'f17', 'f28'],
      callouts: [{ kind: 'good-to-know', body: 'The database usually loads the whole document even if you read one field, so keep documents fairly small.', facts: ['f17'] }],
      whatChanged: ['- 4 tables', '+ 1 profile document'],
      metrics: [{ id: 'queries', label: 'Queries per profile view', value: '1', illustrative: true, facts: [] }],
      scene: {
        nodes: [app, { id: 'doc', kind: 'database', label: 'Profiles', sub: '{ name, positions[], education[] }', x: 8, y: 4, state: 'new' }],
        edges: [edge('get-doc', 'app', 'doc', { label: 'get profile 251', bidirectional: true })],
        packets: [packet('get-doc', 'request'), packet('get-doc', 'response', { reverse: true, delayMs: 900 })],
        legend: ['request', 'response'],
        caption: 'The profile page fetches the whole résumé as one document in a single query.',
      },
    },
    {
      id: 'connections', short: 'Data gets connected', kind: 'break', title: 'New features add links between documents',
      body: [
        'The product grows. Companies and schools become pages of their own, with logos. Users write recommendations that show the author’s **current** photo. Now many users point at one company, and users point at each other: **many-to-one** and **many-to-many**.',
        'Document databases often have weak join support. Copy the company name into every résumé, and the app must keep all copies in sync. Look it up instead, and the app runs extra queries to do the join itself, usually slower than a join inside the database.',
      ],
      facts: ['f6', 'f7', 'f8', 'f10'],
      callouts: [{ kind: 'warning', body: 'Data tends to get more connected as features are added, even if it started as a neat tree.', facts: ['f8'] }],
      whatChanged: ['+ Company pages', '+ Recommendations between users'],
      metrics: [{ id: 'queries', label: 'Queries per profile view', value: '1 + N', illustrative: true, facts: [] }],
      scene: {
        nodes: [
          app,
          { id: 'doc', kind: 'database', label: 'Profiles', x: 6, y: 2, state: 'failed', badge: 'copies drift' },
          { id: 'org', kind: 'database', label: 'Companies', x: 11, y: 2, state: 'active' },
          { id: 'rec', kind: 'database', label: 'Recommender', sub: 'another profile', x: 6, y: 7, state: 'active' },
        ],
        edges: [
          edge('get-doc', 'app', 'doc', { bidirectional: true }),
          edge('get-org', 'app', 'org', { label: 'extra query', bidirectional: true }),
          edge('get-rec', 'app', 'rec', { label: 'extra query', bidirectional: true }),
        ],
        packets: [
          packet('get-doc', 'request'), packet('get-org', 'request', { delayMs: 900 }), packet('get-rec', 'request', { delayMs: 1800 }),
        ],
        legend: ['request'],
        caption: 'The app now has to make extra queries to companies and other profiles to finish one résumé.',
      },
    },
    {
      id: 'relational', short: 'Refer by ID, join', kind: 'technique', title: 'The relational model is built for references',
      body: [
        'In a relational database you store each company once and refer to it by ID. Joins are easy, so many-to-one and many-to-many links are routine.',
        'You also don’t choose how the query runs. The **query optimizer** picks the order and the indexes. To query in a new way, add an index, and your existing queries can use it without being rewritten.',
      ],
      facts: ['f6', 'f9', 'f11', 'f18'],
      callouts: [], whatChanged: ['Companies referenced by ID', 'The database does the join'], metrics: [],
      scene: {
        nodes: [
          app,
          { id: 'sql', kind: 'database', label: 'Relational DB', sub: 'users · positions · companies', x: 7, y: 4, state: 'new', badge: 'JOIN' },
        ],
        edges: [edge('join', 'app', 'sql', { label: 'one SQL query with joins', bidirectional: true })],
        packets: [packet('join', 'request'), packet('join', 'response', { reverse: true, delayMs: 900 })],
        legend: ['request', 'response'],
        caption: 'The app sends one SQL query, and the database joins users, positions and companies itself.',
      },
    },
    {
      id: 'graph', short: 'Graph for webs', kind: 'technique', title: 'When everything links to everything, use a graph',
      body: [
        'Some data is mostly connections: who knows whom, which page links to which, which roads meet where. A **graph** stores **vertices** (things) and **edges** (relationships between them).',
        'For highly interconnected data, documents are very awkward, relational is acceptable, and a graph is the most natural model. One graph can even mix types, as Facebook’s does with people, places, events and comments.',
      ],
      facts: ['f12', 'f13', 'f14'],
      callouts: [], whatChanged: ['+ Graph of people and companies'], metrics: [],
      scene: {
        nodes: [
          { id: 'ana', kind: 'user', label: 'Ana', x: 2, y: 2, state: 'active', tag: 'example' },
          { id: 'ben', kind: 'user', label: 'Ben', x: 2, y: 7, state: 'active', tag: 'example' },
          { id: 'cho', kind: 'user', label: 'Cho', x: 7, y: 7, state: 'active', tag: 'example' },
          { id: 'acme', kind: 'service', label: 'Acme Corp', sub: 'company', x: 7, y: 2, state: 'active' },
          { id: 'uni', kind: 'service', label: 'City Uni', sub: 'school', x: 11, y: 4, state: 'active' },
        ],
        edges: [
          edge('ana-ben', 'ana', 'ben', { style: 'async', label: 'knows', bidirectional: true }),
          edge('ana-acme', 'ana', 'acme', { style: 'async', label: 'works at' }),
          edge('cho-acme', 'cho', 'acme', { style: 'async', label: 'works at' }),
          edge('ben-cho', 'ben', 'cho', { style: 'async', label: 'recommends' }),
          edge('cho-uni', 'cho', 'uni', { style: 'async', label: 'studied at' }),
        ],
        packets: [packet('ana-ben', 'async'), packet('ben-cho', 'async', { delayMs: 900 }), packet('cho-acme', 'async', { delayMs: 1800 })],
        legend: ['async'],
        caption: 'People, a company and a school are vertices; knows, works at, recommends and studied at are edges.',
      },
    },
    {
      id: 'schema', short: 'Schema: read or write', kind: 'technique', title: 'Who checks the shape of the data?',
      body: [
        'With **schema-on-read**, the reading code interprets the document’s implicit structure. In traditional relational **schema-on-write**, the database checks that rows conform to a declared schema.',
        'Schema-on-read helps when records really differ, like many object types or data shaped by outside systems. When every record has the same shape, an enforced schema documents it and keeps it honest.',
      ],
      facts: ['f15', 'f16'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [
          { id: 'writer', kind: 'server', label: 'Writer', x: 1, y: 4, state: 'active' },
          { id: 'sqlw', kind: 'database', label: 'Relational DB', sub: 'checks on write', x: 6, y: 1, state: 'active', badge: 'schema-on-write' },
          { id: 'docw', kind: 'database', label: 'Document DB', sub: 'implicit schema', x: 6, y: 7, state: 'active', badge: 'schema-on-read' },
          { id: 'reader', kind: 'server', label: 'Reader code', sub: 'interprets fields', x: 11, y: 7, state: 'active' },
        ],
        edges: [
          edge('w-sql', 'writer', 'sqlw', { label: 'row must fit' }),
          edge('w-doc', 'writer', 'docw', { label: 'any fields' }),
          edge('doc-r', 'docw', 'reader', { style: 'response', label: 'fields interpreted here' }),
        ],
        packets: [packet('w-sql', 'request'), packet('w-doc', 'request', { delayMs: 300 }), packet('doc-r', 'response', { delayMs: 1200 })],
        legend: ['request', 'response'],
        caption: 'The relational database enforces the row schema on write. In the document example, the reading code interprets the fields.',
      },
    },
    {
      id: 'sql-vs-nosql', short: 'SQL vs NoSQL', kind: 'tradeoff', title: 'SQL vs NoSQL: what you give and get',
      body: [
        '**Relational (SQL)**: tables and rows, joins, and native support for ACID transactions. Relational databases can support strong consistency and are flexible when new queries show up.',
        '**NoSQL** (key-value, document, column and graph stores): usually no joins and unnormalized data. Many trade consistency for availability and partition natively, with limited transactions.',
        'NoSQL is not the “flexible” choice. You must know your access patterns upfront and shape the data around them, which makes these stores much less flexible than relational databases when patterns change.',
      ],
      facts: ['f11', 'f18', 'f20', 'f21', 'f22', 'f24', 'f25'],
      callouts: [{ kind: 'anti-pattern', body: 'Picking NoSQL because it seems to need no data modelling. It needs more modelling, done upfront.', facts: ['f22', 'f24'] }],
      whatChanged: [], metrics: [],
      scene: {
        nodes: [
          { id: 'sql', kind: 'database', label: 'Relational', sub: 'joins · ACID support', x: 2, y: 4, state: 'active' },
          { id: 'kv', kind: 'cache', label: 'Key-value', x: 8, y: 1, state: 'active' },
          { id: 'docs', kind: 'database', label: 'Document', x: 11, y: 4, state: 'active' },
          { id: 'g', kind: 'service', label: 'Graph', x: 8, y: 7, state: 'active' },
        ],
        edges: [],
        packets: [],
        legend: [],
        caption: 'A relational database on one side; key-value, document and graph stores, which are kinds of NoSQL, on the other.',
      },
    },
    {
      id: 'dynamo', short: 'Case: keys for queries', kind: 'case', title: 'Case: shape a NoSQL table around its query',
      body: [
        'A DynamoDB table uses a **partition key** to distribute items across nodes. Its primary key can also include a **sort key** that orders items sharing a partition-key value.',
        'Say the main query is “a customer and their orders”. Use the customer ID as the partition key for both the customer item and its order items. One query on that key returns everything, with no join. A relational design would join an orders table with a customers table.',
      ],
      facts: ['f22', 'f23'],
      callouts: [], whatChanged: ['Customer and orders share a partition key'], metrics: [],
      scene: {
        nodes: [
          { id: 'api', kind: 'server', label: 'Orders page', x: 1, y: 4, state: 'active' },
          { id: 'p1', kind: 'shard', label: 'Partition key: jonsnow', sub: 'customer + orders', x: 7, y: 2, state: 'active', badge: 'one query' },
          { id: 'p2', kind: 'shard', label: 'Partition key: aryastark', sub: 'customer + orders', x: 7, y: 6, state: 'idle' },
        ],
        edges: [edge('q', 'api', 'p1', { label: 'partition key = jonsnow', bidirectional: true }), edge('q2', 'api', 'p2', { active: false })],
        packets: [packet('q', 'request'), packet('q', 'response', { reverse: true, delayMs: 900 })],
        legend: ['request', 'response'],
        caption: 'One query for the partition-key value jonsnow returns the customer and their orders together.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Let the relationships pick the model',
      body: [
        'Trees read all at once fit **documents**. References and joins fit **relational**. Dense webs of links fit **graphs**. For most apps, a relational database is the safe default, and NoSQL fits needs like very low latency, unstructured data or huge volumes.',
        'You don’t have to pick only one. Relational databases are likely to keep running alongside other kinds of store, and relational and document databases are growing more alike.',
      ],
      facts: ['f4', 'f9', 'f12', 'f13', 'f19', 'f26', 'f27'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [
          app,
          { id: 'sql', kind: 'database', label: 'Relational', sub: 'users, companies', x: 7, y: 1, state: 'active' },
          { id: 'doc', kind: 'database', label: 'Document', sub: 'self-contained records', x: 10, y: 4, state: 'active' },
          { id: 'g', kind: 'service', label: 'Graph', sub: 'who knows whom', x: 7, y: 7, state: 'active' },
        ],
        edges: [
          edge('a-sql', 'app', 'sql', { bidirectional: true }),
          edge('a-doc', 'app', 'doc', { bidirectional: true }),
          edge('a-g', 'app', 'g', { bidirectional: true }),
        ],
        packets: [packet('a-sql', 'request'), packet('a-doc', 'request', { delayMs: 300 }), packet('a-g', 'request', { delayMs: 600 })],
        legend: ['request'],
        caption: 'One app can use a relational, a document and a graph store, each for the data shape it fits.',
      },
    },
  ],
  wwh: {
    why: [
      'The way data is related decides which model keeps the code simple: documents are awkward for highly connected data, and graphs are the most natural fit for it.',
      'Joins inside the database are usually faster and simpler than joins written in application code.',
    ],
    when: [
      'Document: a self-contained tree of one-to-many data that is usually loaded whole, like a résumé.',
      'Relational: many-to-one and many-to-many references, or when you need ACID transactions and strong consistency.',
      'Graph: highly interconnected data such as social or road networks.',
    ],
    whenNot: [
      'Avoid a document model when the app relies on many-to-many links; you end up keeping duplicates in sync or emulating joins.',
      'Avoid NoSQL when you cannot name your access patterns upfront; it is tightly coupled to them.',
    ],
    how: [
      'List the entities and how they relate (one-to-many, many-to-one, many-to-many).',
      'Default to a relational database unless a need such as very low latency, unstructured data or huge volume points elsewhere.',
      'For a NoSQL store, design keys around the queries, for example a shared partition key for a customer and their orders.',
    ],
    tradeoffs: [
      'Documents give locality and schema flexibility; relational gives joins and references.',
      'Schema-on-read handles mixed records; schema-on-write documents and enforces one shape.',
      'NoSQL stores often relax consistency and limit transactions to scale and stay available.',
    ],
    facts: ['f1', 'f4', 'f6', 'f7', 'f9', 'f10', 'f12', 'f13', 'f15', 'f16', 'f19', 'f21', 'f22', 'f23', 'f24', 'f25'],
  },
  quiz: [
    {
      q: 'A résumé is one user with many jobs and schools, and the page always loads all of it. Which model fits best?',
      options: ['Document', 'Graph', 'A separate table per field'],
      answer: 0,
      explain: 'A tree of one-to-many data that is loaded at once is a good fit for a document model, and one query loads it.',
      facts: ['f2', 'f4'],
    },
    {
      q: 'Your data is a dense web of people, companies and recommendations that all link to each other. Which model is the most natural?',
      options: ['Document', 'Key-value', 'Graph'],
      answer: 2,
      explain: 'For highly interconnected data, the document model is very awkward, relational is acceptable, and graph models are the most natural.',
      facts: ['f12'],
    },
    {
      q: 'What does a NoSQL store like DynamoDB require to be used well?',
      options: ['Nothing; it scales without upfront modelling', 'Knowing the access patterns upfront and modelling data for them', 'A join across every table'],
      answer: 1,
      explain: 'NoSQL stores are tightly coupled to access patterns, so you must identify them first and shape the keys around them.',
      facts: ['f22', 'f24'],
    },
  ],
  sources: [
    { id: 'f1', claim: "A résumé (a LinkedIn profile) has one-to-many relationships from the user to positions, education and contact info; the common normalized SQL representation puts each in a separate table with a foreign key to the users table.", cite: "DDIA p.50" },
    { id: 'f2', claim: "In the relational version, fetching a profile takes multiple queries (one per table by user_id) or a messy multi-way join; the JSON document keeps all of it in one place, so one query is enough.", cite: "DDIA p.51" },
    { id: 'f3', claim: "Splitting a document-like structure into multiple tables (shredding) can lead to cumbersome schemas and unnecessarily complicated application code.", cite: "DDIA p.60" },
    { id: 'f4', claim: "If the data is a tree of one-to-many relationships where the whole tree is usually loaded at once, a document model is probably a good idea.", cite: "DDIA p.60" },
    { id: 'f5', claim: "Document databases such as MongoDB, RethinkDB, CouchDB and Espresso support the document model illustrated by the JSON résumé.", cite: "DDIA pp.50–51" },
    { id: 'f6', claim: "In the profile example, normalizing shared values such as region and industry creates many-to-one references by ID. Relational databases can resolve them with joins, while document databases often have weaker join support.", cite: "DDIA p.54" },
    { id: 'f7', claim: "If the database doesn't support joins, the application has to emulate the join by making multiple queries, moving that work from the database into application code.", cite: "DDIA p.54" },
    { id: 'f8', claim: "Data tends to become more interconnected as features are added; making organizations and schools entities, or adding recommendations that show the author's current photo, requires many-to-many relationships and references that need joins.", cite: "DDIA pp.54–55" },
    { id: 'f9', claim: "The case for documents is schema flexibility, better performance from locality, and being closer to the application's data structures for some apps; the relational model counters with better support for joins, many-to-one and many-to-many relationships.", cite: "DDIA p.60" },
    { id: 'f10', claim: "With many-to-many relationships, denormalizing in a document model makes the application keep copies consistent, and emulating joins in application code is usually slower than a join inside the database.", cite: "DDIA p.60" },
    { id: 'f11', claim: "In a relational database the query optimizer decides execution order and which indexes to use; to query in new ways you declare a new index and do not need to change your queries.", cite: "DDIA p.59" },
    { id: 'f12', claim: "For highly interconnected data, the document model is very awkward, the relational model is acceptable, and graph models are the most natural.", cite: "DDIA p.61" },
    { id: 'f13', claim: "A graph has vertices (nodes) and edges (relationships); examples include social graphs where people are vertices and edges show who knows whom, the web graph, and road or rail networks.", cite: "DDIA p.70" },
    { id: 'f14', claim: "Graphs can also store completely different types of objects in one data store; Facebook keeps a single graph whose vertices include people, locations, events, check-ins and comments.", cite: "DDIA p.70" },
    { id: 'f15', claim: "Document databases are not truly schemaless: reading code assumes an implicit structure (schema-on-read), while relational databases traditionally enforce an explicit schema on write.", cite: "DDIA p.61" },
    { id: 'f16', claim: "Schema-on-read helps when items are heterogeneous, such as many object types or structure set by external systems you don't control; when all records have the same structure, a schema is useful for documenting and enforcing it.", cite: "DDIA p.62" },
    { id: 'f17', claim: "A document is usually stored as one continuous string, which helps when the app needs the entire document at once, but the database typically loads the whole document even to read a small part, so documents should be kept fairly small.", cite: "DDIA p.62" },
    { id: 'f18', claim: "Relational databases store data in tables and rows and support joins across tables with SQL; NoSQL databases come in four groups (key-value, graph, column and document stores) and generally do not support joins.", cite: "SDI1 p.8" },
    { id: 'f19', claim: "Relational databases are the best option for most developers because they have been around for over 40 years and have historically worked well; a non-relational database may fit if you need super-low latency, have unstructured or non-relational data, only serialize and deserialize data, or store a massive amount of data.", cite: "SDI1 p.8" },
    { id: 'f20', claim: "NoSQL stores generally don't provide joins and rely on unnormalized data; a key-value store maps opaque keys to opaque values, while a document store maps a key to a document whose structure is indexed and can be queried.", cite: "UDS p.203" },
    { id: 'f21', claim: "Relational databases support stronger consistency models such as strict serializability, while NoSQL stores embrace relaxed models like eventual and causal consistency to support high availability; because NoSQL stores natively support partitioning, they have limited support for transactions.", cite: "UDS p.203" },
    { id: 'f22', claim: "Using a NoSQL store well requires knowing the access patterns upfront and modelling the data for them; in DynamoDB, a partition key decides how data is spread across nodes and a sort key orders data within a partition.", cite: "UDS p.204" },
    { id: 'f23', claim: "Storing a customer and that customer's orders under the same partition key lets one query fetch them all without a join. A normalized relational design would usually join a customers table with an orders table.", cite: "UDS pp.205–206" },
    { id: 'f24', claim: "Because NoSQL stores are tightly coupled to their access patterns, they are much less flexible than relational databases; the idea that they scale without upfront data modelling is a misconception.", cite: "UDS p.206" },
    { id: 'f25', claim: "Relational databases provide ACID properties natively, while NoSQL databases do not support ACID by default; the file-sync design picks a relational database for its strong consistency requirement for that reason.", cite: "SDI1 p.256" },
    { id: 'f26', claim: "Relational databases will likely keep being used alongside many non-relational stores, an idea sometimes called polyglot persistence.", cite: "DDIA p.49" },
    { id: 'f27', claim: "Relational and document databases are becoming more similar over time (for example, PostgreSQL supports JSON documents and RethinkDB supports joins), and a hybrid of the two models is a good route for databases.", cite: "DDIA p.63" },
    { id: 'f28', claim: "DDIA's example profile has user ID 251, two positions, two education entries and two contact links.", cite: "DDIA p.52" },
  ],
}

export default lesson
