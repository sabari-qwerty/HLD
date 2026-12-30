import type { DNode, DEdge, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

const client: DNode = { id: 'client', kind: 'client', label: 'Seller app', x: 2, y: 3, state: 'active' }
const api: DNode = { id: 'api', kind: 'server', label: 'Catalog API', x: 7, y: 3, state: 'active' }
const store: DNode = { id: 'store', kind: 'database', label: 'Catalog DB', x: 10, y: 7, state: 'idle' }

function edge(from: string, to: string, label: string, options: Partial<DEdge> = {}): DEdge {
  return { id: label, from, to, label, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edge: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 11,
  slug: 'idempotency-keys-safe-retries',
  title: 'Idempotency keys & safe retries',
  summary: 'Retry a product creation request after a lost reply without creating a second product.',
  level: 'Beginner',
  minutes: 10,
  prereqs: ['api-styles', 'api-contracts'],
  learn: [
    'Explain what a timeout tells the client',
    'Reuse an idempotency key across retries',
    'Commit the key and the change together',
    'Recognize the limits of duplicate detection',
  ],
  steps: [
    {
      id: 'lost-reply', short: 'Where is the reply?', kind: 'problem', title: 'A timeout leaves the result unknown',
      body: ['A seller adds a mug. The API writes the new product to the catalog, but the reply never reaches the app.', 'The app sees a timeout. The write may already have succeeded.'],
      facts: ['f1'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [{ ...client, state: 'slow', badge: 'Timed out' }, api, { ...store, sub: 'Mug saved', state: 'active' }],
        edges: [edge('api', 'store', 'Save mug'), edge('api', 'client', 'Reply lost', { style: 'error', broken: true })],
        packets: [packet('Save mug', 'request'), packet('Reply lost', 'response', { delayMs: 900, dropAt: 0.55 })],
        legend: ['request', 'response', 'error'],
        caption: 'The save reaches the database and the reply disappears before reaching the seller app.',
      },
    },
    {
      id: 'repeat-post', short: 'Retry the POST', kind: 'naive', title: 'Send the same POST again',
      body: ['The app tries the same `POST /products` after the timeout. The API treats it as another request to add a mug.'],
      facts: ['f1', 'f2'],
      callouts: [], whatChanged: ['The retry reaches the API as a new create request.'], metrics: [],
      scene: {
        nodes: [client, api, { ...store, sub: 'Original mug saved' }],
        edges: [edge('client', 'api', 'POST /products'), edge('api', 'store', 'Insert mug')],
        packets: [packet('POST /products', 'request'), packet('Insert mug', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'The repeated POST asks the database to insert another mug.',
      },
    },
    {
      id: 'duplicate', short: 'Two listings', kind: 'break', title: 'One click creates two products',
      body: ['Both writes succeed. The seller now has two mug listings from one intended action.', 'An idempotent operation leaves the same intended effect when repeated. This plain POST creates a new row every time it runs.'],
      facts: ['f2', 'f3'],
      callouts: [], whatChanged: ['The database has two mug rows.'],
      metrics: [{ id: 'rows', label: 'Mug rows', value: '2', illustrative: true, facts: [] }],
      scene: {
        nodes: [client, api, { ...store, sub: 'Mug A and Mug B', state: 'failed' }],
        edges: [edge('api', 'client', 'Second product created', { style: 'response' })],
        packets: [packet('Second product created', 'response')],
        legend: ['response'],
        caption: 'The app gets a successful reply for a second mug while both products exist in the database.',
      },
    },
    {
      id: 'mark-operation', short: 'Name the operation', kind: 'technique', title: 'Send one key for one intended create',
      body: ['The app generates a unique key when the seller starts a create. It sends the key with the original request and reuses it on retries of that action.', 'A deliberate second create gets a fresh key, even if the other fields happen to match.'],
      facts: ['f4'],
      callouts: [], whatChanged: ['The API can now identify retries of the same operation.'], metrics: [],
      scene: {
        nodes: [{ ...client, badge: 'Key K on each attempt' }, api, store],
        edges: [edge('client', 'api', 'Idempotency-Key: K')],
        packets: [packet('Idempotency-Key: K', 'request', { count: 2 })],
        legend: ['request'],
        caption: 'Both attempts carry key K, which identifies one intended product creation.',
      },
    },
    {
      id: 'atomic-write', short: 'Commit both together', kind: 'technique', title: 'Record the key and write the product together',
      body: ['If the API saves the key first and then crashes, a retry could find the key and skip a product that was never created.', 'Put the key and the new product in one database transaction. Make the key unique in the database so overlapping attempts cannot both commit using that key.'],
      facts: ['f5', 'f6', 'f11'],
      callouts: [{ kind: 'warning', body: 'The existence of a key should reflect a committed change in this design.', facts: ['f5', 'f6'] }],
      whatChanged: ['The catalog uses one commit for the key and the product.'], metrics: [],
      scene: {
        nodes: [api, { ...store, badge: 'One transaction', sub: 'Key K + mug row', state: 'new' }],
        edges: [edge('api', 'store', 'Commit both')],
        packets: [packet('Commit both', 'request'), packet('Commit both', 'response', { reverse: true, delayMs: 900 })],
        legend: ['request', 'response'],
        caption: 'The API commits the request key and the product row in the same database transaction.',
      },
    },
    {
      id: 'replay', short: 'Return the result', kind: 'technique', title: 'A recognized retry gets the original result',
      body: ['Run the timeout scenario again with key K. The retry finds the committed key. The API returns the original `201 Created` and the same product ID.', 'The app can handle that reply as an ordinary creation success.'],
      facts: ['f4', 'f6', 'f7'],
      callouts: [], whatChanged: ['A repeated key returns the original result.'],
      metrics: [{ id: 'rows', label: 'Mug rows', value: '1', illustrative: true, facts: [] }],
      scene: {
        nodes: [client, api, { ...store, sub: 'Key K → Mug A', state: 'active' }],
        edges: [edge('client', 'api', 'Retry with key K'), edge('api', 'store', 'Find original result')],
        packets: [
          packet('Retry with key K', 'request'),
          packet('Find original result', 'request', { delayMs: 900 }),
          packet('Find original result', 'response', { reverse: true, delayMs: 1800 }),
          packet('Retry with key K', 'response', { reverse: true, delayMs: 2700 }),
        ],
        legend: ['request', 'response'],
        caption: 'The database finds the first result, and the API sends that result back to the app.',
      },
    },
    {
      id: 'boundary', short: 'Where keys stop', kind: 'tradeoff', title: 'Decide how long deduplication lasts',
      body: ['The server needs to keep keys and enough information to send back the original results. Once K expires, this store can no longer recognize K as a retry.', 'If a request also changes another service, the catalog transaction covers only the local changes. The other side effect needs coordination.'],
      facts: ['f6', 'f7', 'f8', 'f9'],
      callouts: [], whatChanged: ['The catalog defines a key retention window and a transaction boundary.'], metrics: [],
      scene: {
        nodes: [
          { ...api, x: 3 },
          { ...store, x: 9, y: 1, sub: 'Stored keys can expire' },
          { id: 'external', kind: 'service', label: 'Other service', x: 9, y: 6, state: 'idle' },
        ],
        edges: [edge('api', 'store', 'Local transaction'), edge('api', 'external', 'Separate side effect', { style: 'async', active: false })],
        packets: [packet('Local transaction', 'request')],
        legend: ['request', 'async'],
        caption: 'The catalog transaction reaches its own database. Another service sits outside that transaction.',
      },
    },
    {
      id: 'recap', short: 'Retry the same intent', kind: 'recap', title: 'Make the effect safe to repeat',
      body: ['Setting the same fixed value is already idempotent. For a create, name the operation with a key, commit the key with the write, and return the original result on retries while the key is retained.'],
      facts: ['f3', 'f4', 'f6', 'f7', 'f8', 'f10'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [client, api, { ...store, sub: 'One committed product' }],
        edges: [edge('client', 'api', 'Same operation key'), edge('api', 'store', 'Key and product')],
        packets: [packet('Same operation key', 'request'), packet('Same operation key', 'response', { reverse: true, delayMs: 900 })],
        legend: ['request', 'response'],
        caption: 'The app can repeat the request with the same key and get the result for the single committed product.',
      },
    },
  ],
  wwh: {
    why: ['After a timeout the first attempt may already have changed the database. Duplicate detection protects the intended effect.'],
    when: ['Use a key for operations such as creating a product when the client may retry after transient failures.'],
    whenNot: ['A fixed-value update is already safe to repeat when idempotence is the only requirement.'],
    how: ['Assign one unique key per intended create and reuse it across retries.', 'Commit the key and the write together and replay the original result for a recognized duplicate.'],
    tradeoffs: ['Retaining keys uses storage and bounds which old retries the API can recognize.', 'Effects in another service require coordination beyond the local transaction.'],
    facts: ['f1', 'f2', 'f3', 'f4', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11'],
  },
  quiz: [
    {
      q: 'The app times out after it sends an ordinary create request. What can it infer about the write?',
      options: ['The server certainly rolled it back', 'The write may already have succeeded', 'The server never received the request'],
      answer: 1,
      explain: 'The write may commit before the app gets a reply. A timeout leaves the outcome unknown.',
      facts: ['f1'],
    },
    {
      q: 'Which design prevents a crash from recording a key without creating its product?',
      options: ['Write the key first and insert the product later', 'Add a new key when the app retries', 'Commit the key and the product in the same transaction'],
      answer: 2,
      explain: 'A shared transaction either commits both records or leaves both uncommitted.',
      facts: ['f5', 'f6'],
    },
    {
      q: 'The API recognizes a retry of a successfully completed create. Which response keeps retries simple?',
      options: ['Return the original success and product ID', 'Report a duplicate as an unrelated failure', 'Start a fresh product creation'],
      answer: 0,
      explain: 'Reusing the original result lets the app follow its normal success path.',
      facts: ['f7'],
    },
  ],
  sources: [
    { id: 'f1', claim: "An API request can time out after the server has already applied it.", cite: "UDS p.64" },
    { id: 'f2', claim: "Retrying an unprotected POST to add a product can create a duplicate after the original request succeeds.", cite: "UDS p.65" },
    { id: 'f3', claim: "An idempotent operation has the same intended effect when repeated as when performed once.", cite: "UDS p.64" },
    { id: 'f4', claim: "A client can identify retries of one operation by sending the same unique idempotency key with each attempt.", cite: "UDS p.65" },
    { id: 'f5', claim: "Storing the key before applying the request can cause a crash to leave a key that suppresses work that never happened.", cite: "UDS p.65" },
    { id: 'f6', claim: "When the key and the product live in the same database, a transaction can commit them together.", cite: "UDS p.66" },
    { id: 'f7', claim: "Returning the original response on a duplicate lets the client handle a retry like the successful first attempt.", cite: "UDS p.66" },
    { id: 'f8', claim: "The server can expire stored keys, which limits how long it can recognize an old retry by that key.", cite: "UDS p.65" },
    { id: 'f9', claim: "External side effects complicate an atomic operation because the handler has to coordinate with other services.", cite: "UDS p.66" },
    { id: 'f10', claim: "Replacing a value with the same fixed value is idempotent, while repeating an increment applies the increment again.", cite: "DDIA p.483" },
    { id: 'f11', claim: "With a unique constraint, when two transactions try to claim the same value at once (such as a username), the second one is aborted.", cite: "DDIA p.263" },
  ],
}

export default lesson
