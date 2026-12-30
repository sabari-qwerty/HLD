import type { DNode, DEdge, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

const app: DNode = { id: 'app', kind: 'mobile', label: 'Catalog app', x: 2, y: 3, state: 'active' }
const api: DNode = { id: 'api', kind: 'service', label: 'Catalog API', x: 8, y: 3, state: 'active' }
const products: DNode = { id: 'products', kind: 'database', label: 'Products', x: 10, y: 7, state: 'idle' }

function edge(from: string, to: string, label: string, style: DEdge['style'] = 'request'): DEdge {
  return { id: label, from, to, label, style, active: true, bidirectional: false, broken: false }
}

function packet(edge: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 10,
  slug: 'api-contracts',
  title: 'API contracts: errors, versioning, cursor vs offset pagination',
  summary: 'Keep a catalog app working as the API changes, and make the next page predictable.',
  level: 'Beginner',
  minutes: 10,
  prereqs: ['encoding-schema-evolution', 'api-styles'],
  learn: [
    'Distinguish bad input from a temporary outage',
    'Document the shape of requests and responses',
    'Evolve an API while old apps are still in use',
    'Choose between offsets and cursors',
  ],
  steps: [
    {
      id: 'catalog', short: 'Catalog app', kind: 'problem', title: 'Give the app a promise it can use',
      body: ['A catalog app asks an API for products. Its developer needs to know what to send, what comes back, and how to get the next page.', 'That agreement is the API contract.'],
      facts: ['f1', 'f4', 'f9'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [app, api, products],
        edges: [edge('app', 'api', 'GET /products'), edge('api', 'products', 'Read products')],
        packets: [packet('GET /products', 'request'), packet('Read products', 'request', { delayMs: 900 })],
        legend: ['request', 'response'],
        caption: 'The app asks the catalog API for products, and the API reads the product store.',
      },
    },
    {
      id: 'defaults', short: 'Guess the format', kind: 'naive', title: 'Ship with whatever the server returns',
      body: ['The first app expects one big list. Its developers also teach it to show “Please try again” whenever the API sends the same generic error.', 'The client has to guess what a failure means.'],
      facts: ['f1', 'f2', 'f3'],
      callouts: [],
      whatChanged: ['The initial API gives callers one generic error.'], metrics: [],
      scene: {
        nodes: [app, { ...api, sub: 'One generic error' }],
        edges: [edge('api', 'app', 'Something went wrong', 'error')],
        packets: [packet('Something went wrong', 'error')],
        legend: ['error'],
        caption: 'The app receives a generic error with no useful distinction between failures.',
      },
    },
    {
      id: 'failure', short: 'Same reply, two causes', kind: 'break', title: 'The app retries an invalid request',
      body: ['A customer picks a sort option the API does not accept. The app retries with the same sort option and gets the same error.', 'Later the catalog API goes down briefly. The app sees the same error even though waiting could help this time.'],
      facts: ['f2', 'f3'],
      callouts: [], whatChanged: ['The same reply hides two different next steps.'], metrics: [],
      scene: {
        nodes: [{ ...app, badge: 'Retries unchanged' }, { ...api, state: 'slow', sub: 'Sort rejected' }],
        edges: [edge('app', 'api', 'Retry bad sort')],
        packets: [
          packet('Retry bad sort', 'request'),
          packet('Retry bad sort', 'error', { reverse: true, delayMs: 900 }),
        ],
        legend: ['request', 'error'],
        caption: 'The app repeats the same invalid sort request, and the API returns another error.',
      },
    },
    {
      id: 'errors', short: 'Explain errors', kind: 'technique', title: 'Make the next action clear',
      body: ['Use **400** for the invalid sort. The app can correct its request. Use **503** for temporary service unavailability. For this catalog read, the app can offer to try again later.', 'Write the method, status codes, and expected JSON shapes in an OpenAPI contract.'],
      facts: ['f2', 'f3', 'f4'],
      callouts: [], whatChanged: ['The API reports bad input separately from a temporary outage.'], metrics: [],
      scene: {
        nodes: [app, api, { id: 'contract', kind: 'note', label: 'OpenAPI', sub: 'Methods, status codes, JSON', x: 8, y: 7, state: 'new' }],
        edges: [edge('api', 'app', '400 · invalid sort', 'error')],
        packets: [packet('400 · invalid sort', 'error')],
        legend: ['error'],
        caption: 'The API gives the app a specific bad-input status that the contract documents.',
      },
    },
    {
      id: 'versions', short: 'Evolve the contract', kind: 'technique', title: 'Keep older clients working',
      body: ['Adding an optional `thumbnail` field can work if older apps ignore unknown fields. Changing `price` from a number to an object breaks an app that expects a number.', 'If the breaking change is needed, let the old app use `/v1/products` while updated apps opt into `/v2/products`.'],
      facts: ['f5', 'f6', 'f12'],
      callouts: [], whatChanged: ['Clients choose the version they understand.'], metrics: [],
      scene: {
        nodes: [
          { ...app, label: 'Older app', y: 1 },
          { ...app, id: 'updated', label: 'Updated app', y: 6 },
          { ...api, label: 'Catalog API', badge: 'Both versions' },
        ],
        edges: [edge('app', 'api', '/v1/products'), edge('updated', 'api', '/v2/products')],
        packets: [packet('/v1/products', 'request'), packet('/v2/products', 'request', { delayMs: 400 })],
        legend: ['request'],
        caption: 'An older app stays on version one while an updated app asks for version two.',
      },
    },
    {
      id: 'offset', short: 'Count with an offset', kind: 'technique', title: 'An offset counts rows to skip',
      body: ['Suppose the list is ordered newest first. The app reads A and B, then sends `offset=2` for its next page.', 'If X arrives before A between reads, the new order starts X, A, B, C. Skipping X and A returns B again.'],
      facts: ['f7'],
      callouts: [], whatChanged: ['A new product shifts the positions between requests.'],
      metrics: [{ id: 'offset', label: 'Rows to skip', value: '2', illustrative: true, facts: [] }],
      scene: {
        nodes: [{ ...app, sub: 'Already saw A, B' }, { ...api, sub: 'Sends B, C' }, { ...products, sub: 'X, A, B, C' }],
        edges: [edge('app', 'api', 'offset=2'), edge('api', 'products', 'Skip X and A')],
        packets: [
          packet('offset=2', 'request'),
          packet('Skip X and A', 'request', { delayMs: 900 }),
          packet('offset=2', 'response', { reverse: true, delayMs: 1800 }),
        ],
        legend: ['request', 'response'],
        caption: 'The offset skips the new first two rows, so the response repeats product B.',
      },
    },
    {
      id: 'cursor', short: 'Resume with a cursor', kind: 'technique', title: 'Return a bookmark for the next page',
      body: ['For this API, the cursor marks the last row in a stable order. The app saves the cursor it got with B and sends it back on the next request.', 'The API resumes after B and returns C. The new product X sits before the bookmark.'],
      facts: ['f9', 'f11'],
      callouts: [{ kind: 'key-idea', body: 'Pass the cursor back as supplied. Let the server decide how to represent the bookmark.', facts: ['f9'] }],
      whatChanged: ['The continuation starts after B even after X arrives.'], metrics: [],
      scene: {
        nodes: [{ ...app, sub: 'Has a cursor for B' }, { ...api, sub: 'Sends C' }, { ...products, sub: 'X, A, B, C' }],
        edges: [edge('app', 'api', 'Send cursor'), edge('api', 'products', 'Read after B')],
        packets: [
          packet('Send cursor', 'request'),
          packet('Read after B', 'request', { delayMs: 900 }),
          packet('Send cursor', 'response', { reverse: true, delayMs: 1800 }),
        ],
        legend: ['request', 'response'],
        caption: 'The app returns its cursor, and the API resumes after B in the ordered list.',
      },
    },
    {
      id: 'choose-page', short: 'Choose a paging style', kind: 'tradeoff', title: 'Match pagination to the way people browse',
      body: ['An offset lets readers jump directly to a page, but large offsets can make the database do extra work. So a small, mostly stable catalog with numbered pages can reasonably use offsets.', 'A cursor resumes after the last row seen. So a changing catalog that people browse from top to bottom is a good fit for a cursor. In this design the next request needs the cursor from the preceding page.'],
      facts: ['f7', 'f8', 'f9', 'f10', 'f11'],
      callouts: [], whatChanged: ['The product experience drives the choice of pagination.'], metrics: [],
      scene: {
        nodes: [
          { ...app, label: 'Numbered pages', y: 1 },
          { ...app, id: 'feed', label: 'Scrolling list', y: 6 },
          api,
        ],
        edges: [edge('app', 'api', 'Jump by offset'), edge('feed', 'api', 'Continue by cursor')],
        packets: [packet('Jump by offset', 'request'), packet('Continue by cursor', 'request', { delayMs: 400 })],
        legend: ['request'],
        caption: 'Numbered pages request an offset, and the scrolling list supplies its cursor.',
      },
    },
    {
      id: 'recap', short: 'The full promise', kind: 'recap', title: 'Write down what the client can count on',
      body: ['Specify inputs, success and error responses, and the next-page rule. Keep compatible changes in the current version and give breaking changes a separate version while old clients still need the old one.'],
      facts: ['f4', 'f5', 'f6', 'f9'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [app, api],
        edges: [edge('app', 'api', 'Version + page request')],
        packets: [packet('Version + page request', 'request'), packet('Version + page request', 'response', { reverse: true, delayMs: 900 })],
        legend: ['request', 'response'],
        caption: 'The app requests a version and page, and the API sends the documented response.',
      },
    },
  ],
  wwh: {
    why: ['Clients use the contract to parse results and decide what to do after an error.'],
    when: ['An offset can jump straight to a page, so consider it for numbered pages over a small, stable list.', 'A cursor resumes after the last row seen, so consider it for reading a changing catalog from top to bottom.'],
    whenNot: ['Keep an additive response change in the current version when clients can ignore the new field.'],
    how: ['Document inputs, status codes, and JSON shapes with OpenAPI.', 'For breaking changes, run both API versions while clients move over.', 'For cursor pagination, return a continuation token and accept it on the next request.'],
    tradeoffs: ['Supporting versions side by side makes older clients usable but means maintaining both contracts.', 'Deep offsets can cost extra database work. A next-page cursor requires the preceding page in this design.'],
    facts: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12'],
  },
  quiz: [
    {
      q: 'The catalog rejects an invalid sort parameter. What should the app do after a 400?',
      options: ['Correct the input before trying again', 'Repeat the same request until it works', 'Switch to the next page'],
      answer: 0,
      explain: 'The request itself has invalid input. Correcting it gives the server a usable request.',
      facts: ['f2'],
    },
    {
      q: 'An older app expects price to be a number. What lets new apps read price as an object?',
      options: ['Return the object from the same version', 'Hide the new type from the documentation', 'Offer a new API version alongside the old one'],
      answer: 2,
      explain: 'Separate versions let each app receive the format it supports.',
      facts: ['f6', 'f12'],
    },
    {
      q: 'What should the app send to continue a cursor-based list?',
      options: ['A count of the results on screen', 'The continuation token returned by the API', 'The current time on the device'],
      answer: 1,
      explain: 'The continuation token tells the API where to resume.',
      facts: ['f9'],
    },
  ],
  sources: [
    { id: 'f1', claim: "An API contract specifies the behavior and data that a service and its client agree on.", cite: "FoSA p.107" },
    { id: 'f2', claim: "HTTP 400 can indicate that the server rejected invalid client input. Because the fault lies in the request, sending it again unchanged usually fails the same way, so it should not be retried.", cite: "UDS p.60" },
    { id: 'f3', claim: "HTTP 503 can indicate that a service is temporarily unable to handle a request.", cite: "UDS p.61" },
    { id: 'f4', claim: "OpenAPI can document endpoints, methods, response status codes, and resource schemas.", cite: "UDS p.62" },
    { id: 'f5', claim: "Adding a field to a JSON response usually preserves compatibility when existing clients can ignore the new field.", cite: "DDIA p.154" },
    { id: 'f6', claim: "A provider can run incompatible API versions side by side and put the version in the request URL.", cite: "DDIA p.154" },
    { id: 'f7', claim: "An offset selects the start of a page by skipping that many rows in the ordered results.", cite: "Wikipedia: Select (SQL) § Limiting result rows; PostgreSQL SELECT documentation § LIMIT Clause" },
    { id: 'f8', claim: "An offset in a page link can let a reader jump directly to another page.", cite: "Wikipedia: Pagination § Pagination in electronic display" },
    { id: 'f9', claim: "A continuation-based API returns a value the client sends back to ask for the next batch; the client should not change that value or depend on what is inside it.", cite: "Docs: MediaWiki Action API, API:Continue (lead, § Example 1: Continuing allcategories and § Example 3)" },
    { id: 'f10', claim: "A large offset may be inefficient in PostgreSQL because it still computes the skipped rows.", cite: "Docs: PostgreSQL § 7.6 LIMIT and OFFSET" },
    { id: 'f11', claim: "A page query can resume by comparing a unique sort key with the last row on the previous page.", cite: "Wikipedia: Select (SQL) § Rows Pagination, Method with filter" },
    { id: 'f12', claim: "Changing a field's type in a message schema, for example from string to number, is a breaking change that makes clients' old deserialization fail.", cite: "UDS p.64" },
  ],
}

export default lesson
