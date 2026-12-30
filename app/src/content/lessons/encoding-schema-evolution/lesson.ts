import type { Callout, Lesson, Metric, Step } from '@/content/schema/lesson'
import type { DEdge, DNode, Packet } from '@/content/schema/diagram'

const node = (id: string, kind: DNode['kind'], label: string, x: number, y: number, extra: Partial<DNode> = {}): DNode =>
  ({ id, kind, label, x, y, state: 'idle', ...extra })
const edge = (id: string, from: string, to: string, extra: Partial<DEdge> = {}): DEdge =>
  ({ id, from, to, style: 'request', bidirectional: false, active: false, broken: false, ...extra })
const packet = (id: string, extra: Partial<Packet> = {}): Packet =>
  ({ edge: id, style: 'request', reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...extra })
const callout = (kind: Callout['kind'], body: string, facts: string[], title?: string): Callout =>
  ({ kind, title, body, facts })
const metric = (id: string, label: string, value: string, facts: string[], emphasis?: boolean): Metric =>
  ({ id, label, value, emphasis, illustrative: false, facts })
const step = (s: Omit<Step, 'callouts' | 'whatChanged' | 'metrics'> & Partial<Step>): Step =>
  ({ callouts: [], whatChanged: [], metrics: [], ...s })

const newApp = (extra: Partial<DNode> = {}) => node('new', 'server', 'App v2', 2, 2, { sub: 'new code', ...extra })
const oldApp = (extra: Partial<DNode> = {}) => node('old', 'server', 'App v1', 2, 6, { sub: 'old code', ...extra })
const db = (extra: Partial<DNode> = {}) => node('db', 'database', 'Database', 9, 4, extra)

const lesson: Lesson = {
  num: 8,
  slug: 'encoding-schema-evolution',
  title: 'Encoding & schema evolution (JSON, Protobuf, Avro)',
  summary: 'How data becomes bytes, and how to change its shape without breaking the old code that is still running.',
  level: 'Intermediate',
  minutes: 14,
  learn: [
    'What encoding and decoding mean',
    'Where JSON works well and where it bites',
    'How field tags make binary formats small',
    'Backward and forward compatibility',
    'How Avro uses two schemas at once',
  ],
  steps: [
    step({
      id: 'problem',
      short: 'Two versions at once',
      kind: 'problem',
      title: 'You add one field. Old code is still running.',
      body: [
        'Your user record gets a new field, `photoURL`. You deploy with a **rolling upgrade**: a few servers at a time.',
        'For a while, **old and new code run side by side**, reading and writing the same data. Mobile users may not update their app for a long time either.',
      ],
      scene: {
        nodes: [newApp({ state: 'new', badge: 'writes photoURL' }), oldApp({ badge: 'never heard of it' }), db()],
        edges: [
          edge('n-db', 'new', 'db', { bidirectional: true, active: true }),
          edge('o-db', 'old', 'db', { bidirectional: true, active: true }),
        ],
        packets: [packet('n-db'), packet('o-db', { style: 'response', reverse: true, delayMs: 700 })],
        legend: ['request', 'response'],
        caption: 'A new and an old version of the app share one database during a rolling upgrade.',
      },
      facts: ['f2'],
    }),
    step({
      id: 'naive',
      short: 'Just dump the object',
      kind: 'naive',
      title: 'First idea: save the object as it is',
      body: [
        'In memory your data is objects and lists. A file or a network only takes a **sequence of bytes**. Turning one into the other is **encoding**; the reverse is **decoding**.',
        'The easy route: use your language\'s built-in tool, such as Python `pickle` or Java `Serializable`. One line and done.',
      ],
      scene: {
        nodes: [newApp({ badge: 'object in memory' }), db({ badge: 'pickle bytes' })],
        edges: [edge('n-db', 'new', 'db', { label: 'pickle.dumps(user)', active: true })],
        packets: [packet('n-db')],
        legend: ['request'],
        caption: 'The app saves a language-specific byte dump into the database.',
      },
      facts: ['f1', 'f5'],
    }),
    step({
      id: 'break-language',
      short: 'Only one language',
      kind: 'break',
      title: 'The bytes are locked to one language',
      body: [
        'A service written in another language cannot easily read them. You are stuck with today\'s language for as long as the data lives.',
        'Worse, decoding can create **any class** in your program. Feed it bytes from an attacker and they may be able to run their own code.',
        'Versioning and speed are often afterthoughts too. Keep these tools for very short-lived data only.',
      ],
      callouts: [callout('anti-pattern', 'Never decode untrusted bytes with a language-specific serializer.', ['f6'])],
      scene: {
        nodes: [
          node('py', 'server', 'Python app', 2, 2),
          node('go', 'server', 'Go service', 2, 6, { state: 'failed', badge: 'cannot decode' }),
          db({ badge: 'pickle bytes' }),
        ],
        edges: [
          edge('p-db', 'py', 'db', { active: true }),
          edge('g-db', 'db', 'go', { style: 'error', label: '???', active: true }),
        ],
        packets: [packet('g-db', { style: 'error', dropAt: 0.85 })],
        legend: ['request', 'error'],
        caption: 'A service in another language cannot read the pickled bytes.',
      },
      facts: ['f5', 'f6', 'f7'],
    }),
    step({
      id: 'json',
      short: 'Use JSON',
      kind: 'technique',
      title: 'Better: a standard text format',
      body: [
        '**JSON**, **XML** and **CSV** can be read from many languages, and a person can open them and read them.',
        'For many jobs they are good enough, especially when sending data to **another organisation**: agreeing on the format matters more than how neat it is.',
      ],
      whatChanged: ['- language-specific dump', '+ JSON'],
      scene: {
        nodes: [
          node('py', 'server', 'Python app', 2, 2),
          node('go', 'server', 'Go service', 2, 6, { state: 'active', badge: 'decodes fine' }),
          db({ badge: '{"userName":"Martin"}' }),
        ],
        edges: [
          edge('p-db', 'py', 'db', { label: 'JSON', active: true }),
          edge('g-db', 'db', 'go', { style: 'response', label: 'JSON', active: true }),
        ],
        packets: [packet('p-db'), packet('g-db', { style: 'response', delayMs: 900 })],
        legend: ['request', 'response'],
        caption: 'Both services exchange JSON through the database.',
      },
      facts: ['f8', 'f12'],
    }),
    step({
      id: 'break-json',
      short: 'JSON blind spots',
      kind: 'break',
      title: 'JSON is vague and wordy',
      body: [
        '**Numbers**: JSON does not say "integer" or "decimal". An ID bigger than 2^53 can arrive **wrong** in JavaScript.',
        '**Binary data** has no type, so people wrap it in Base64 text.',
        '**Size**: every record repeats every field name. Binary versions of JSON without a schema have to do the same.',
      ],
      callouts: [
        callout('good-to-know', 'JSON has optional schema languages. Without one, your code may need extra rules to decode values correctly.', ['f11']),
      ],
      metrics: [
        metric('json', 'Sample record, JSON', '81 bytes', ['f14']),
        metric('msgpack', 'MessagePack', '66 bytes', ['f14']),
      ],
      scene: {
        nodes: [
          node('api', 'server', 'API server', 2, 4, { badge: 'id = 2^53 + 1' }),
          node('web', 'client', 'JavaScript app', 9, 4, { state: 'failed', badge: 'id is now off' }),
        ],
        edges: [edge('a-w', 'api', 'web', { label: '{"id": 9007199254740993}', style: 'response', active: true })],
        packets: [packet('a-w', { style: 'response' })],
        legend: ['response'],
        caption: 'A very large ID loses precision when JavaScript parses the JSON.',
      },
      facts: ['f9', 'f10', 'f11', 'f13', 'f14'],
    }),
    step({
      id: 'protobuf',
      short: 'Schema and field tags',
      kind: 'technique',
      title: 'Protocol Buffers: write the shape down once',
      body: [
        'With **Protocol Buffers** (or Thrift) you first write a **schema**: every field gets a type and a number, the **field tag**.',
        '`string user_name = 1; int64 favorite_number = 2;`',
        'The bytes carry the **number**, not the name. A tool generates code from the schema to encode and decode.',
      ],
      metrics: [
        metric('json', 'JSON', '81 bytes', ['f14']),
        metric('proto', 'Protocol Buffers', '33 bytes', ['f17'], true),
      ],
      whatChanged: ['- field names in every record', '+ schema with numbered fields'],
      scene: {
        nodes: [
          node('schema', 'note', 'Schema', 6, 1, { sub: '1 = user_name' }),
          node('a', 'server', 'Writer', 2, 4),
          node('b', 'server', 'Reader', 10, 4),
        ],
        edges: [
          edge('s-a', 'schema', 'a', { style: 'async', label: 'generates code' }),
          edge('s-b', 'schema', 'b', { style: 'async', label: 'generates code' }),
          edge('a-b', 'a', 'b', { label: 'tag 1: "Martin"', active: true }),
        ],
        packets: [packet('a-b')],
        legend: ['request', 'async'],
        caption: 'Writer and reader are generated from the same schema; only tags and values are sent.',
      },
      facts: ['f15', 'f16', 'f17'],
    }),
    step({
      id: 'compatibility',
      short: 'Both directions',
      kind: 'technique',
      title: 'Compatibility has two directions',
      body: [
        '**Backward compatible**: *new* code can read *old* data.',
        '**Forward compatible**: *old* code can read *new* data. This is the harder one, because old code must skip things it has never seen.',
        'With tags it works: add `photoURL` with a **new tag number**. Old code meets an unknown tag and skips it. And any new field must be **optional or have a default**, so new code can still read old records.',
      ],
      whatChanged: ['+ photo_url = 4 (optional)'],
      scene: {
        nodes: [newApp({ badge: 'knows tag 4', state: 'active' }), oldApp({ badge: 'skips tag 4', state: 'active' }), db({ badge: 'tags 1,2,3,4' })],
        edges: [
          edge('n-db', 'new', 'db', { label: 'writes tag 4', active: true }),
          edge('db-o', 'db', 'old', { style: 'response', label: 'reads 1,2,3', active: true }),
        ],
        packets: [packet('n-db'), packet('db-o', { style: 'response', delayMs: 900 })],
        legend: ['request', 'response'],
        caption: 'New code writes a new tag. Old code ignores it and reads the rest.',
      },
      facts: ['f3', 'f4', 'f19', 'f20'],
    }),
    step({
      id: 'rules',
      short: 'Rules for changes',
      kind: 'technique',
      title: 'Safe and unsafe schema changes',
      body: [
        'These rules are for tagged formats (Protocol Buffers and Thrift).',
        '**Safe**: rename a field. The bytes never contain the name.',
        '**Never**: change a field\'s tag number. Old data would stop making sense.',
        '**Removing**: only remove optional fields, and **never reuse** the old number.',
        '**Changing a type**: risky. Widen a 32-bit number to 64-bit and old code may cut off large values.',
      ],
      callouts: [callout('warning', 'A retired tag number is retired forever. Old data may still contain it.', ['f21'])],
      scene: {
        nodes: [
          node('before', 'note', 'Old schema', 2, 2, { sub: '2 = favorite_number' }),
          node('after', 'note', 'New schema', 8, 2, { sub: '2 = shoe_size', state: 'failed' }),
          db({ x: 5, y: 6, badge: 'old tag 2 data' }),
        ],
        edges: [
          edge('db-before', 'db', 'before', { style: 'response', label: 'favorite number' }),
          edge('db-after', 'db', 'after', { style: 'error', label: 'read as shoe size!', active: true }),
        ],
        packets: [packet('db-after', { style: 'error' })],
        legend: ['response', 'error'],
        caption: 'Reusing tag 2 for a new meaning makes old data read wrongly.',
      },
      facts: ['f18', 'f21', 'f22'],
    }),
    step({
      id: 'break-rewrite',
      short: 'The lost field',
      kind: 'break',
      title: 'Old code can quietly erase new data',
      body: [
        'Old code reads a record, loads it into its own `User` object (which has no `photoURL`), changes one value and saves it back.',
        'The photo is **gone**, even though the format could have kept it. Make sure your code **preserves unknown fields**.',
        'This matters because **data outlives code**: records written years ago stay in their old shape unless someone rewrites them.',
      ],
      scene: {
        nodes: [
          newApp({ state: 'dimmed', badge: 'wrote photoURL' }),
          oldApp({ state: 'active', badge: 'rebuilds object' }),
          db({ state: 'failed', badge: 'photoURL lost' }),
        ],
        edges: [
          edge('db-o', 'db', 'old', { style: 'response', label: '1. read (4 fields)', active: true }),
          edge('o-db', 'old', 'db', { style: 'error', label: '2. write (3 fields)', active: true }),
        ],
        packets: [packet('db-o', { style: 'response' }), packet('o-db', { style: 'error', delayMs: 1000 })],
        legend: ['response', 'error'],
        caption: 'Old code reads four fields and writes back only three.',
      },
      facts: ['f30', 'f31', 'f34'],
    }),
    step({
      id: 'avro',
      short: 'Avro: two schemas',
      kind: 'technique',
      title: 'Avro: no tags, match by name',
      body: [
        '**Avro** puts **no tags** in the schema. The bytes are just values glued together, so you can only decode them if you know the schema that wrote them.',
        'It decodes with two schemas: the **writer\'s** and the **reader\'s**. It matches fields by name, ignores extra ones and fills missing ones with the **default**. So only add or remove fields that have a default.',
        'The reader finds the writer\'s schema once at the top of a big file, through a version number on each database record, or by agreeing when a connection opens.',
      ],
      callouts: [
        callout(
          'good-to-know',
          'No tag numbers to hand out means Avro suits schemas made by a program, for example when exporting a database table whose columns change.',
          ['f28'],
        ),
      ],
      metrics: [metric('avro', 'Sample record, Avro', '32 bytes', ['f23'], true)],
      scene: {
        nodes: [
          node('registry', 'database', 'Schema versions', 6, 1),
          node('w', 'server', 'Writer', 2, 5, { sub: 'schema v2' }),
          node('r', 'server', 'Reader', 10, 5, { sub: 'schema v1', state: 'active' }),
        ],
        edges: [
          edge('w-r', 'w', 'r', { label: 'v2 + values', active: true }),
          edge('r-reg', 'r', 'registry', { style: 'async', label: 'give me v2' }),
        ],
        packets: [packet('w-r'), packet('r-reg', { style: 'async', delayMs: 900 })],
        legend: ['request', 'async'],
        caption: 'The reader looks up the writer schema version, then translates into its own schema.',
      },
      facts: ['f23', 'f24', 'f25', 'f26', 'f27', 'f28'],
    }),
    step({
      id: 'tradeoff',
      short: 'Text or binary?',
      kind: 'tradeoff',
      title: 'Which format should you pick?',
      body: [
        '**Binary with a schema** is compact, the schema documents your data, you can check compatibility **before** deploying, and typed languages get generated code.',
        'The price: you cannot read the bytes by eye. You must decode them first.',
        '**JSON** stays a sensible choice for data exchange between organisations.',
      ],
      scene: {
        nodes: [
          node('partner', 'user', 'Partner company', 1, 2),
          node('api', 'gateway', 'Your API', 5, 4),
          node('svc', 'service', 'Internal service', 10, 4),
        ],
        edges: [
          edge('p-a', 'partner', 'api', { label: 'JSON', bidirectional: true, active: true }),
          edge('a-s', 'api', 'svc', { label: 'binary + schema', bidirectional: true, active: true }),
        ],
        packets: [packet('p-a'), packet('a-s', { delayMs: 900 })],
        legend: ['request'],
        caption: 'Readable JSON at the public edge, compact binary between your own services.',
      },
      facts: ['f12', 'f29', 'f32', 'f33'],
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'What you now know',
      body: [
        'Assume **old and new versions run together**. Keep both backward and forward compatibility.',
        'Avoid language-specific serializers. JSON is readable but vague about types.',
        'Protocol Buffers and Thrift use **tag numbers**; Avro uses **writer and reader schemas**.',
        'New fields need a default or must be optional. Never reuse a tag. Keep unknown fields when you rewrite.',
      ],
      scene: {
        nodes: [newApp(), oldApp(), db({ badge: 'one compatible format' })],
        edges: [
          edge('n-db', 'new', 'db', { bidirectional: true, active: true }),
          edge('o-db', 'old', 'db', { bidirectional: true, active: true }),
        ],
        packets: [packet('n-db'), packet('o-db', { delayMs: 500 })],
        legend: ['request'],
        caption: 'Old and new code safely share the same data.',
      },
      facts: ['f2', 'f7', 'f9', 'f16', 'f20', 'f21', 'f25', 'f30'],
    }),
  ],
  wwh: {
    why: [
      'Data has to become bytes to be stored or sent, and it often outlives the code that wrote it.',
      'During rolling upgrades, old and new code must understand each other.',
    ],
    when: [
      'Think about schema changes whenever data is stored or sent between separately deployed programs.',
      'Schema-based binary formats suit internal data where size and clear compatibility rules matter.',
      'JSON suits exchange with other organisations.',
    ],
    whenNot: [
      'Do not use language-specific serializers for anything but very short-lived data.',
      'Skip binary formats when people need to read the raw data by eye.',
    ],
    how: [
      'Describe records with a schema.',
      'Add fields only as optional or with a default.',
      'In Protocol Buffers and Thrift, never change or reuse a tag number.',
      'In Avro, make the writer schema available to every reader.',
      'Preserve unknown fields when old code rewrites a record.',
    ],
    tradeoffs: [
      'Text is readable but larger and vague about types.',
      'Binary is compact and checkable but must be decoded before you can read it.',
    ],
    facts: ['f1', 'f2', 'f7', 'f9', 'f12', 'f15', 'f18', 'f20', 'f21', 'f27', 'f29', 'f30', 'f31', 'f32', 'f33', 'f34'],
  },
  quiz: [
    {
      q: 'Old code reads a record that new code wrote. Which property makes this work?',
      options: ['Backward compatibility', 'Forward compatibility', 'Base64 encoding', 'Code generation'],
      answer: 1,
      explain: 'Forward compatibility: older code can read data written by newer code.',
      facts: ['f4'],
    },
    {
      q: 'You delete an optional Protobuf field with tag 2. What must you never do later?',
      options: [
        'Rename any other field',
        'Add a new optional field with tag 7',
        'Give a new field tag number 2',
        'Regenerate the code from the schema',
      ],
      answer: 2,
      explain: 'Stored data may still contain tag 2 with its old meaning, so new code has to keep ignoring it.',
      facts: ['f21'],
    },
    {
      q: 'How does an Avro reader cope when its schema differs from the writer\'s?',
      options: [
        'It compares both schemas, matches fields by name and uses defaults for missing ones',
        'It matches fields by tag number',
        'It rejects any record that is not from the exact same schema',
        'It reads field names stored inside every record',
      ],
      answer: 0,
      explain: 'Writer and reader schemas only need to be compatible; Avro translates from one to the other.',
      facts: ['f24', 'f25'],
    },
  ],
  sources: [
    { id: 'f1', claim: 'Programs keep data in memory as objects and structures, but to write it to a file or send it over a network they must encode it into a self-contained sequence of bytes; the reverse is decoding.', cite: 'DDIA pp.130–131' },
    { id: 'f2', claim: 'A rolling upgrade deploys a new version to a few nodes at a time, and users of client-side apps may not install updates for a while, so old and new code and data formats can coexist.', cite: 'DDIA p.130' },
    { id: 'f3', claim: 'Backward compatibility means newer code can read data written by older code.', cite: 'DDIA p.130' },
    { id: 'f4', claim: 'Forward compatibility means older code can read data written by newer code; it is often harder, because old code must ignore additions it does not know.', cite: 'DDIA p.130' },
    { id: 'f5', claim: 'Built-in language serializers such as Java Serializable, Ruby Marshal or Python pickle tie the data to one language.', cite: 'DDIA p.131' },
    { id: 'f6', claim: 'Decoding with a language-specific serializer can create arbitrary classes, so untrusted bytes can lead to remote code execution.', cite: 'DDIA p.131' },
    { id: 'f7', claim: 'Language-specific serializers often treat versioning and efficiency as afterthoughts, so they are a bad idea for anything but very temporary use.', cite: 'DDIA p.132' },
    { id: 'f8', claim: 'JSON, XML and CSV are textual, language-independent and somewhat human-readable.', cite: 'DDIA p.132' },
    { id: 'f9', claim: 'JSON does not tell integers from floating-point numbers or specify precision; integers above 2^53 become inaccurate in languages such as JavaScript.', cite: 'DDIA p.132' },
    { id: 'f10', claim: 'JSON and XML do not support binary strings, so binary data is usually Base64-encoded.', cite: 'DDIA p.132' },
    { id: 'f11', claim: 'JSON and XML have optional schema languages; applications that skip schemas may need extra code to decode values correctly.', cite: 'DDIA p.133' },
    { id: 'f12', claim: 'The text formats JSON, XML and CSV serve many jobs well, above all for passing data between separate organizations, where getting everyone to agree on a format counts for more than how elegant or efficient it is.', cite: 'DDIA p.133' },
    { id: 'f13', claim: 'Binary JSON variants without a schema still have to store every field name inside the encoded data.', cite: 'DDIA p.133' },
    { id: 'f14', claim: 'The sample record (a name, a favorite number and two interests) takes 81 bytes as JSON with whitespace removed, and 66 bytes in MessagePack.', cite: 'DDIA p.134' },
    { id: 'f15', claim: 'Protocol Buffers and Thrift are binary encodings that require a schema, and their tools generate code from it.', cite: 'DDIA pp.135–136' },
    { id: 'f16', claim: 'The encoded bytes of Protocol Buffers and Thrift carry numeric field tags from the schema instead of field names.', cite: 'DDIA pp.137–138' },
    { id: 'f17', claim: 'Protocol Buffers encodes the sample record in 33 bytes.', cite: 'DDIA p.138' },
    { id: 'f18', claim: 'You can rename a field in the schema, but you cannot change its tag number, because existing data would become invalid.', cite: 'DDIA p.138' },
    { id: 'f19', claim: 'You can add a field with a new tag number; old code skips tags it does not recognize, which keeps forward compatibility.', cite: 'DDIA pp.138–139' },
    { id: 'f20', claim: 'To stay backward compatible, every field added after the first deployment must be optional or have a default value.', cite: 'DDIA p.139' },
    { id: 'f21', claim: 'Only optional fields can be removed, and a removed tag number must never be reused.', cite: 'DDIA p.139' },
    { id: 'f22', claim: 'Changing a field\'s datatype can lose precision or truncate values, for example when old code reads a 64-bit number into a 32-bit variable.', cite: 'DDIA p.139' },
    { id: 'f23', claim: 'Avro\'s schema has no tag numbers, and Avro encodes the sample record in 32 bytes.', cite: 'DDIA p.140' },
    { id: 'f24', claim: 'Avro\'s bytes are only values joined together, with nothing to identify fields or types, so decoding needs the schema they were written with.', cite: 'DDIA p.141' },
    { id: 'f25', claim: 'Avro decodes using both the writer\'s schema and the reader\'s schema, which need only be compatible; fields are matched by name, unknown writer fields are ignored and missing fields get the reader\'s default.', cite: 'DDIA p.142' },
    { id: 'f26', claim: 'Avro schemas stay compatible only if every field that gets added or deleted has a declared default.', cite: 'DDIA p.142' },
    { id: 'f27', claim: 'An Avro reader gets the writer\'s schema from context: once at the start of a large file, from a version number stored with each database record, or negotiated when a connection is set up.', cite: 'DDIA pp.143–144' },
    { id: 'f28', claim: 'Because Avro has no tag numbers, it works well for schemas generated automatically, such as dumping a relational database whose columns change.', cite: 'DDIA p.144' },
    { id: 'f29', claim: 'Schema-based binary encodings are compact, document the data, let you check compatibility before deploying and allow code generation in statically typed languages.', cite: 'DDIA p.146' },
    { id: 'f30', claim: 'If old code reads a record containing a new field, decodes it into its own objects and writes it back, the unknown field can be lost.', cite: 'DDIA p.148' },
    { id: 'f31', claim: 'Data outlives code: years-old records stay in their original encoding unless they are explicitly rewritten.', cite: 'DDIA p.148' },
    { id: 'f32', claim: 'Binary data has to be decoded before a human can read it.', cite: 'DDIA p.157' },
    { id: 'f33', claim: 'When only your own organization reads the data, you are freer to pick a denser or quicker-to-parse format than the widely shared ones; this hardly matters for small data but matters a lot at terabytes.', cite: 'DDIA p.133' },
    { id: 'f34', claim: 'These encoding formats support preserving unknown fields, but application code sometimes has to take care not to drop them.', cite: 'DDIA p.147' },
  ],
  prereqs: ['request-lifecycle'],
}

export default lesson
