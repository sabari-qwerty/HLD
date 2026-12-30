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

// The book's design (SDI2 ch27). Amounts like $10 and the order IDs shown in labels are illustrative.
const buyer = (extra: Partial<DNode> = {}) => node('buyer', 'user', 'Buyer', 0, 4, { tag: 'places order', ...extra })
const paySvc = (extra: Partial<DNode> = {}) => node('pay', 'service', 'Payment service', 3, 4, extra)
const payDb = (extra: Partial<DNode> = {}) => node('paydb', 'database', 'Payment DB', 3, 1, { sub: 'events + orders', ...extra })
const executor = (extra: Partial<DNode> = {}) => node('exec', 'worker', 'Payment executor', 6, 4, extra)
const psp = (extra: Partial<DNode> = {}) => node('psp', 'gateway', 'PSP', 9, 4, { sub: 'external', ...extra })
const cards = (extra: Partial<DNode> = {}) => node('cards', 'service', 'Card schemes', 12, 4, { sub: 'Visa, MasterCard', ...extra })
const wallet = (extra: Partial<DNode> = {}) => node('wallet', 'database', 'Wallet', 2, 7, { sub: 'seller balance', ...extra })
const ledger = (extra: Partial<DNode> = {}) => node('ledger', 'database', 'Ledger', 5, 7, { sub: 'double-entry', ...extra })
const recon = (extra: Partial<DNode> = {}) => node('recon', 'worker', 'Reconciliation', 9, 7, extra)
const settle = (extra: Partial<DNode> = {}) => node('settle', 'storage', 'Settlement file', 12, 7, { sub: 'nightly', ...extra })

const coreNodes = (o: Partial<Record<string, Partial<DNode>>> = {}) => [
  buyer(o.buyer), paySvc(o.pay), payDb(o.paydb), executor(o.exec), psp(o.psp), cards(o.cards), wallet(o.wallet), ledger(o.ledger),
]
const coreEdges = (o: Partial<Record<string, Partial<DEdge>>> = {}) => [
  edge('b-p', 'buyer', 'pay', { label: 'payment event', ...o['b-p'] }),
  edge('p-db', 'pay', 'paydb', o['p-db']),
  edge('p-e', 'pay', 'exec', { label: 'payment order', ...o['p-e'] }),
  edge('e-psp', 'exec', 'psp', { label: 'charge card', ...o['e-psp'] }),
  edge('psp-c', 'psp', 'cards', o['psp-c']),
  edge('p-w', 'pay', 'wallet', { label: '1. balance', ...o['p-w'] }),
  edge('p-l', 'pay', 'ledger', { label: '2. entries', ...o['p-l'] }),
]

const lesson: Lesson = {
  num: 114,
  slug: 'payment-system',
  title: 'Payment system',
  summary: 'Design the money path behind a checkout: pay-in and pay-out, a payment state you can trust, idempotent retries, a double-entry ledger, and nightly reconciliation against the payment provider.',
  level: 'Advanced',
  minutes: 16,
  prereqs: ['idempotency-keys-safe-retries', 'delivery-guarantees', 'transactional-outbox', 'sagas'],
  learn: [
    'Why payments care about correctness more than raw throughput',
    'How the pay-in flow splits work across service, executor, PSP, wallet and ledger',
    'Stop double charges with payment states and idempotency keys',
    'Keep books balanced with double-entry and reconciliation',
    'Route failures through retry and dead letter queues',
  ],
  steps: [
    step({
      id: 'checkout-money',
      short: 'Money must not slip',
      kind: 'problem',
      title: 'A checkout has to move real money',
      body: [
        'A buyer clicks “place order” on a big e-commerce site. Behind that button, money leaves the buyer’s card, lands in the site’s bank account, and later reaches the seller.',
        'The book’s scenario is 1 million payments a day. That is only about **10 transactions per second**, which the book says is not a big number for a typical database. So the hard part is not speed. It is never charging twice, never losing a cent, and always knowing what happened.',
      ],
      callouts: [
        callout('key-idea', 'Correctness first', 'At 10 TPS the interview focus is on handling every payment correctly, not on high throughput.', ['f2']),
      ],
      metrics: [metric('tps', 'Average load', '10 TPS', ['f2'], true)],
      facts: ['f1', 'f2', 'f3', 'f4', 'f36'],
      scene: scene(
        'A buyer pays the site, the money sits in the site’s bank account, and later flows to the seller. Based on the book’s pay-in and pay-out figure.',
        [
          buyer({ state: 'active' }),
          node('site', 'service', 'Site bank account', 6, 4, { sub: 'custodian' }),
          node('seller', 'user', 'Seller', 12, 4, { tag: 'gets paid later' }),
        ],
        [
          edge('b-s', 'buyer', 'site', { label: 'pay-in', active: true }),
          edge('s-sel', 'site', 'seller', { label: 'pay-out' }),
        ],
        [packet('b-s', { count: 2 })],
        ['request'],
      ),
    }),
    step({
      id: 'one-call',
      short: 'One call to charge',
      kind: 'naive',
      title: 'First try: the order server charges the card itself',
      body: [
        'A beginner’s version: the order server calls the payment provider (PSP) once, waits for “OK”, then adds the amount to the seller’s balance with a single update. If the call times out, it simply tries again.',
        'It works in a demo. Nothing is written down about the payment except the final balance.',
      ],
      whatChanged: ['+ One synchronous PSP call', 'Retry on timeout'],
      metrics: [metric('records', 'Payment records kept', '0')],
      facts: [],
      scene: scene(
        'An illustrative beginner design: the order server calls the PSP and then bumps the seller balance.',
        [
          buyer({ state: 'active' }),
          node('order', 'server', 'Order server', 4, 4, { state: 'active' }),
          psp({ state: 'active' }),
          wallet({ x: 4, y: 7, sub: 'seller balance' }),
        ],
        [
          edge('b-o', 'buyer', 'order', { label: 'place order', active: true }),
          edge('o-psp', 'order', 'psp', { label: 'charge $10', active: true }),
          edge('o-w', 'order', 'wallet', { label: 'balance += 10' }),
        ],
        [packet('b-o'), packet('o-psp', { delayMs: 900 }), packet('o-psp', { style: 'response', reverse: true, delayMs: 1800 })],
      ),
    }),
    step({
      id: 'double-charge',
      short: 'Retry charges twice',
      kind: 'break',
      title: 'The reply gets lost, so the retry charges again',
      body: [
        'The PSP charges the card, but the reply never makes it back because of a network error. The order server sees a timeout and retries. The PSP has no way to tell this is the same payment, so the buyer pays twice.',
        'The same thing happens when an impatient user clicks “pay” twice. And because no payment state was recorded, nobody can tell afterwards which charge was the real one.',
      ],
      callouts: [
        callout('warning', 'Retries are not free', 'Retrying aims for at-least-once, and the book’s example succeeds once the network recovers. Without a check that spots repeats of the same payment, a retry can also charge twice.', ['f26', 'f28']),
      ],
      metrics: [metric('charges', 'Charges for one order', '2', [], true)],
      facts: ['f28'],
      scene: scene(
        'The PSP’s success reply is dropped on the way back; the order server retries and the card is charged a second time.',
        [
          buyer({ state: 'failed', badge: 'charged twice' }),
          node('order', 'server', 'Order server', 4, 4, { state: 'slow', badge: 'timeout → retry' }),
          psp({ state: 'active' }),
          wallet({ x: 4, y: 7 }),
        ],
        [
          edge('b-o', 'buyer', 'order', { label: 'place order' }),
          edge('o-psp', 'order', 'psp', { label: 'charge $10 (again)', active: true, broken: true }),
          edge('o-w', 'order', 'wallet'),
        ],
        [
          packet('o-psp'),
          packet('o-psp', { style: 'response', reverse: true, delayMs: 900, dropAt: 0.5 }),
          packet('o-psp', { delayMs: 2000 }),
        ],
        ['request', 'response', 'error'],
      ),
    }),
    step({
      id: 'pay-in-flow',
      short: 'The pay-in flow',
      kind: 'technique',
      title: 'Split the work: service, executor, PSP, wallet, ledger',
      body: [
        'The book’s design gives each job its own component. The **payment service** takes the payment event, usually runs a risk check first, and stores the event. A checkout with products from several sellers may be split into several **payment orders**. The payment service then calls the **payment executor** for each order. The executor stores the order and sends it to the **PSP**, which talks to the card schemes.',
        'After a successful charge, the payment service updates the **wallet** (how much each seller has) and then the **ledger**, which appends a financial record of the payment.',
      ],
      callouts: [
        callout('good-to-know', 'Why not talk to Visa directly?', 'Direct connections to banks or card schemes are uncommon and usually reserved for very large companies. Most companies use a PSP, which connects to the banks or card schemes for them.', ['f7', 'f35']),
      ],
      whatChanged: ['+ Payment service and DB', '+ Payment executor', '+ Wallet and ledger'],
      facts: ['f4', 'f5', 'f6', 'f7', 'f8', 'f9'],
      scene: scene(
        'The book’s pay-in flow: the payment service stores the event, the executor records the order and then calls the PSP, and finally the wallet and ledger are updated.',
        [...coreNodes({ pay: { state: 'active' }, exec: { state: 'active', badge: 'stores order' }, psp: { state: 'active' }, wallet: { state: 'new' }, ledger: { state: 'new' }, paydb: { state: 'new' } })],
        [
          ...coreEdges({ 'b-p': { active: true }, 'p-db': { active: true, label: 'event' }, 'p-e': { active: true }, 'e-psp': { active: true }, 'p-w': { active: true }, 'p-l': { active: true } }),
          edge('e-db', 'exec', 'paydb', { label: 'order', active: true }),
        ],
        [
          packet('b-p'), packet('p-db', { delayMs: 700 }), packet('p-e', { delayMs: 1400 }), packet('e-db', { delayMs: 2100 }),
          packet('e-psp', { delayMs: 2800 }), packet('psp-c', { delayMs: 3500 }), packet('p-w', { delayMs: 4300 }), packet('p-l', { delayMs: 5100 }),
        ],
      ),
    }),
    step({
      id: 'state-and-keys',
      short: 'State + idempotency',
      kind: 'technique',
      title: 'Write the state down, and give every payment one key',
      body: [
        'Each payment order gets a status: **NOT_STARTED → EXECUTING → SUCCESS or FAILED**, plus flags for whether the wallet and ledger were updated. When a failure happens, the recorded state is your starting point for deciding whether to retry or refund. It is not the whole truth: the PSP may know more, so webhooks and reconciliation still matter.',
        'There are two kinds of keys. Between the client and the payment system, the client sends its own idempotency key, usually a UUID that **expires after a while**. If the first request was already processed, a retry with the same key gets back the latest status of that request instead of being processed again. If two requests with the same key arrive **at the same time**, only one is processed and the others get **429 Too Many Requests**. A unique-key constraint in the database can enforce this.',
        'Between the executor and the PSP, the globally unique **payment_order_id** is the idempotency key. Each key only deduplicates the operation it names.',
      ],
      callouts: [
        callout('key-idea', 'Exactly-once = retry + dedupe', 'Retrying gives at-least-once, as long as some attempt eventually succeeds. The idempotency check gives at-most-once. One successful attempt plus working deduplication means one charge. Retries can still be abandoned, and repeated failures end up in a dead letter queue. See lesson 11 on idempotency keys.', ['f25', 'f26', 'f29']),
      ],
      whatChanged: ['+ payment_order_status', '+ Idempotency key per order'],
      metrics: [metric('charges', 'Charges for one order', '1', [], true)],
      facts: ['f10', 'f13', 'f18', 'f24', 'f25', 'f26', 'f29', 'f31', 'f37'],
      scene: scene(
        'A retried payment order carries the same payment_order_id; the PSP recognizes it and returns the earlier result instead of charging again. The order ID is illustrative.',
        coreNodes({ exec: { state: 'active', badge: 'retry, same key' }, psp: { state: 'active', badge: 'seen key → old result' }, paydb: { badge: 'EXECUTING → SUCCESS' } }),
        coreEdges({ 'e-psp': { active: true, label: 'key: order-42', bidirectional: true }, 'p-db': { active: true } }),
        [packet('e-psp'), packet('e-psp', { style: 'response', reverse: true, delayMs: 900 }), packet('p-db', { delayMs: 1800 })],
      ),
    }),
    step({
      id: 'hosted-page',
      short: 'Hosted payment page',
      kind: 'technique',
      title: 'Let the PSP hold the card number',
      body: [
        'Storing card data internally means dealing with rules such as PCI DSS, so most companies use a **PSP-hosted payment page** to keep card data out of their own flow. The payment service first registers the payment with the PSP, sending a UUID **nonce** (usually the payment order ID). The PSP returns a **token**, which the payment service stores.',
        'The buyer types the card into the PSP’s page, so in the book’s Stripe example the sensitive card data never reaches your payment system. When the payment finishes, the browser is redirected back, and separately the PSP calls your **webhook** with the result.',
      ],
      callouts: [
        callout('good-to-know', 'A double click is now harmless', 'The nonce maps to one payment order and the token maps to the nonce. A second click on the same order sends the same token, so the PSP spots the repeat and returns the earlier status. The token only protects that one payment order.', ['f30']),
        callout('good-to-know', 'Tokens beat card numbers', 'Against card theft, the book suggests tokenization: store and use tokens instead of real card numbers.', ['f33']),
      ],
      whatChanged: ['+ Nonce → token registration', '+ PSP webhook'],
      facts: ['f16', 'f17', 'f18', 'f30', 'f33'],
      scene: scene(
        'The payment service registers a nonce with the PSP, receives a token, and later gets the result through a webhook.',
        [
          buyer({ state: 'active', tag: 'types card on PSP page' }),
          paySvc({ state: 'active' }),
          payDb({ badge: 'token stored' }),
          psp({ state: 'active', sub: 'hosted page' }),
        ],
        [
          edge('b-psp', 'buyer', 'psp', { label: 'card details', active: true }),
          edge('p-psp', 'pay', 'psp', { label: 'nonce → token', active: true, bidirectional: true }),
          edge('p-db', 'pay', 'paydb', { active: true }),
          edge('psp-hook', 'psp', 'pay', { label: 'webhook: result', style: 'async', active: true }),
        ],
        [
          packet('p-psp'), packet('p-psp', { style: 'response', reverse: true, delayMs: 900 }), packet('p-db', { delayMs: 1800 }),
          packet('b-psp', { delayMs: 2400 }), packet('psp-hook', { style: 'async', delayMs: 3400 }),
        ],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'double-entry',
      short: 'Double-entry ledger',
      kind: 'technique',
      title: 'Every payment is written twice, and the books sum to zero',
      body: [
        'The ledger follows the **double-entry** principle. The book records each payment in two accounts with the same amount. In its example, the buyer is debited $1 and the seller is credited $1.',
        'The book says the sum of all entries must be **0**: if one cent goes missing, someone else gained a cent. Put another way, in each posting the debits equal the credits. Real postings can touch more than two accounts, and the same rule holds. The zero sum catches an unbalanced entry, but not a balanced posting that is missing or written twice. That is why the ledger is also checked against outside records in reconciliation.',
      ],
      callouts: [
        callout('key-idea', 'Append, don’t edit', 'The ledger service appends new ledger information, and the book suggests persisting payment state in an append-only table too.', ['f9', 'f24']),
      ],
      whatChanged: ['Ledger: debit + credit per payment'],
      metrics: [
        metric('debit', 'Buyer debit', '$1', ['f8', 'f15']),
        metric('credit', 'Seller credit', '$1', ['f8', 'f15']),
        metric('sum', 'Sum of entries', '0', ['f15'], true),
      ],
      facts: ['f8', 'f15', 'f20'],
      scene: scene(
        'One payment becomes two ledger entries of equal size, a debit for the buyer and a credit for the seller, using the book’s $1 example.',
        coreNodes({ ledger: { state: 'active', badge: 'debit $1 / credit $1' }, pay: { state: 'active' } }),
        coreEdges({ 'p-l': { active: true, label: 'buyer −1, seller +1' } }),
        [packet('p-l', { count: 2 })],
      ),
    }),
    step({
      id: 'states-drift',
      short: 'Systems drift apart',
      kind: 'break',
      title: 'A webhook gets lost, and nobody agrees anymore',
      body: [
        'The PSP reports the result through an asynchronous webhook, and the book notes that with asynchronous communication there is no guarantee a message is delivered. **Case 1:** the webhook never arrives. The PSP has SUCCESS while your payment order still says EXECUTING, and the wallet and ledger have not been touched.',
        '**Case 2:** a different payment did reach SUCCESS, and the wallet was updated, but the ledger write failed. Now wallet_updated is set while ledger_updated is not. Idempotency stops double charges, but it cannot tell you that two systems disagree.',
      ],
      metrics: [metric('views', 'Stores that disagree in case 1', '2 (PSP vs payment DB)', [], true)],
      facts: ['f13', 'f18', 'f19', 'f20', 'f31'],
      scene: scene(
        'Two separate failures. Case 1: the PSP’s webhook is dropped, so the PSP says SUCCESS and the payment DB says EXECUTING. Case 2: another order succeeded and updated the wallet, but its ledger write failed.',
        coreNodes({ psp: { badge: 'case 1: SUCCESS' }, paydb: { state: 'slow', badge: 'case 1: EXECUTING' }, wallet: { badge: 'case 2: updated' }, ledger: { state: 'failed', badge: 'case 2: missing entry' } }),
        [...coreEdges({ 'p-l': { broken: true, style: 'error', label: 'case 2: write fails' } }), edge('psp-hook', 'psp', 'pay', { label: 'case 1: webhook', style: 'async', broken: true })],
        [packet('psp-hook', { style: 'async', dropAt: 0.5 }), packet('p-w', { delayMs: 1800 }), packet('p-l', { style: 'error', delayMs: 2700, dropAt: 0.6 })],
        ['request', 'async', 'error'],
      ),
    }),
    step({
      id: 'reconciliation',
      short: 'Nightly reconciliation',
      kind: 'technique',
      title: 'Reconcile: compare your books with the bank’s every night',
      body: [
        '**Reconciliation** regularly compares the states of related systems to check that they agree. It is usually the last line of defense. Every night the PSP or bank sends a **settlement file** with the balance and the day’s transactions, and the reconciliation system compares it with the ledger. It can also compare internal systems, like ledger against wallet.',
        'Mismatches go one of three ways. If the cause is known and a fix is cheap to automate, a program fixes it. If the cause is known but automating is too costly, it goes into a job queue for the finance team to fix. If the cause is unknown, it goes into a special queue for the finance team to investigate.',
      ],
      callouts: [
        callout('warning', 'Don’t trust the other side blindly', 'Even when the PSP supports idempotent APIs, reconciliation is still needed: the external system is not always right.', ['f31']),
      ],
      whatChanged: ['+ Reconciliation job', '+ Nightly settlement file'],
      facts: ['f19', 'f20', 'f21', 'f31'],
      scene: scene(
        'The PSP’s nightly settlement file is compared with the ledger by a reconciliation job.',
        [...coreNodes({ ledger: { state: 'active' } }), recon({ state: 'new' }), settle({ state: 'new' })],
        [
          ...coreEdges(),
          edge('psp-s', 'psp', 'settle', { label: 'every night', style: 'async', active: true }),
          edge('s-r', 'settle', 'recon', { active: true }),
          edge('r-l', 'recon', 'ledger', { label: 'compare', active: true, bidirectional: true }),
        ],
        [packet('psp-s', { style: 'async' }), packet('s-r', { delayMs: 900 }), packet('r-l', { delayMs: 1800 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'failure-queues',
      short: 'Retry and dead letters',
      kind: 'technique',
      title: 'Failures go to queues, not into thin air',
      body: [
        'When a payment fails, first ask: is it retryable? Transient errors go to a **retry queue** and are tried again. Errors like invalid input are not retryable and are stored in a database. A payment that keeps failing past a retry limit lands in a **dead letter queue** for people to inspect.',
        'Space the retries out, for example with exponential backoff (wait 1, then 2, then 4 seconds). Overly aggressive retries waste resources and can overload a service. Some payments are just slow: a manual risk review or 3D Secure can sometimes take hours or days, so the PSP returns “pending” and calls the webhook later.',
      ],
      callouts: [
        callout('good-to-know', 'Spot stuck payments', 'A scheduled job usually checks in-flight payment orders at a fixed interval and alerts when one runs past a threshold.', ['f14']),
      ],
      whatChanged: ['+ Retry queue', '+ Dead letter queue'],
      facts: ['f14', 'f22', 'f25', 'f27'],
      scene: scene(
        'A retryable failure goes to the retry queue and, after too many attempts, to the dead letter queue. A non-retryable failure such as invalid input is stored in a database.',
        [
          paySvc({ state: 'active' }),
          executor({ state: 'failed', badge: 'PSP error' }),
          psp(),
          node('retry', 'queue', 'Retry queue', 6, 1, { state: 'new' }),
          node('dlq', 'queue', 'Dead letter queue', 9, 1, { state: 'new', sub: 'for people' }),
          node('errdb', 'database', 'Error log DB', 6, 7, { sub: 'not retryable' }),
        ],
        [
          edge('p-e', 'pay', 'exec', { label: 'payment order' }),
          edge('e-psp', 'exec', 'psp', { broken: true, style: 'error' }),
          edge('e-r', 'exec', 'retry', { label: 'retryable', active: true }),
          edge('r-p', 'retry', 'pay', { label: 'try again', active: true }),
          edge('r-d', 'retry', 'dlq', { label: 'over the limit', style: 'error', active: true }),
          edge('e-err', 'exec', 'errdb', { label: 'invalid input' }),
        ],
        [packet('e-r'), packet('r-p', { delayMs: 900 }), packet('r-d', { style: 'error', delayMs: 1800 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'tradeoffs',
      short: 'Trade-offs',
      kind: 'tradeoff',
      title: 'What this design costs you',
      body: [
        '**Async over sync.** Synchronous calls across many services are slow, isolate failures poorly, couple services tightly, and are hard to scale. The book prefers asynchronous messaging for a large payment system, but it costs design simplicity and consistency, which is why you need reconciliation.',
        '**Boring storage.** Performance is usually not the deciding factor. The book usually prefers a proven relational database with ACID transactions. **Replicas** can lag: either read and write only from the primary (simple, but replicas then serve no traffic), or keep replicas in sync with consensus, such as Raft or a consensus-based database. Consensus alone is not the whole answer: the read path must also give the consistency you need, for example by reading committed data from the leader or a quorum.',
      ],
      callouts: [
        callout('anti-pattern', 'Money as a double', 'Floating-point amounts can round differently across systems. The book keeps amounts as strings during transmission and storage, and parses them only for display or calculation.', ['f11']),
      ],
      facts: ['f11', 'f12', 'f19', 'f23', 'f32'],
      scene: scene(
        'Payment events flow asynchronously between services, backed by a relational payment database.',
        [...coreNodes({ paydb: { state: 'active', sub: 'relational, ACID' } }), recon()],
        [...coreEdges({ 'p-db': { active: true } }), edge('r-l', 'recon', 'ledger', { style: 'async', label: 'later check' })],
        [packet('p-db'), packet('r-l', { style: 'async', delayMs: 900 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Recap: a payment you can always explain',
      body: [
        'Pay-in moves money from the buyer’s card into the site’s account through the payment service, executor and PSP. Pay-out later sends it on to the seller through a third-party pay-out provider.',
        'Every payment order has a recorded state and a unique key. A retry of a request that was already processed gets back the earlier status instead of a second charge, while concurrent duplicates are turned away. The ledger writes every payment as matching debits and credits. Reconciliation against the nightly settlement file is the last line of defense for anything the rest missed.',
      ],
      whatChanged: ['Idempotent orders', 'Double-entry ledger', 'Reconciliation', 'Retry + DLQ'],
      facts: ['f4', 'f13', 'f15', 'f19', 'f20', 'f29', 'f34', 'f37'],
      scene: scene(
        'The full design: pay-in path, wallet and ledger, plus nightly reconciliation against the PSP’s settlement file.',
        [...coreNodes({ pay: { state: 'active' }, ledger: { state: 'active' } }), recon({ state: 'active' }), settle()],
        [
          ...coreEdges({ 'b-p': { active: true }, 'p-e': { active: true }, 'e-psp': { active: true } }),
          edge('psp-s', 'psp', 'settle', { style: 'async' }),
          edge('s-r', 'settle', 'recon'),
          edge('r-l', 'recon', 'ledger', { label: 'compare', bidirectional: true }),
        ],
        [packet('b-p'), packet('p-e', { delayMs: 900 }), packet('e-psp', { delayMs: 1800 }), packet('r-l', { delayMs: 2700 })],
        ['request', 'async'],
      ),
    }),
  ],
  wwh: {
    why: [
      'A small slip can cause significant revenue loss and damage users’ trust, and a retry without protection can charge a buyer twice.',
      'Many services hold part of the truth (payment service, wallet, ledger, PSP), and the messages between them can be lost.',
    ],
    when: [
      'When your system moves money on behalf of users, like the book’s marketplace checkout that takes card payments and later pays sellers.',
      'When you rely on an external PSP and must stay consistent with its records.',
    ],
    whenNot: [
      'Do not build a direct connection to banks or card schemes unless you are a very large company that can justify it; the book says most integrate with a PSP.',
      'Do not store card data yourself unless you are ready for rules such as PCI DSS; a hosted payment page keeps card data out of your payment flow.',
    ],
    how: [
      'Split pay-in into a payment service, a payment executor, a PSP, a wallet and a ledger; the service calls the executor for each payment order.',
      'Track each payment order’s status and give it a unique idempotency key that you reuse on every retry.',
      'Record every payment in an append-only ledger whose debits equal its credits, and check it against outside records.',
      'Reconcile nightly against the PSP’s settlement file, and route failures through retry and dead letter queues.',
    ],
    tradeoffs: [
      'Asynchronous messaging scales and isolates failures, but costs simplicity and consistency, so reconciliation becomes mandatory.',
      'The book picks a traditional relational ACID database for proven stability, tooling and DBA availability rather than for raw performance.',
      'Reading only from the primary avoids replica lag but wastes replicas; consensus replication keeps replicas in sync, but reads still need a protocol that gives the consistency you require.',
    ],
    facts: ['f1', 'f3', 'f6', 'f9', 'f12', 'f13', 'f15', 'f16', 'f20', 'f23', 'f25', 'f28', 'f29', 'f32', 'f35', 'f36'],
  },
  quiz: [
    {
      q: 'In the hosted payment page flow, the PSP charged the card, but its reply was lost. The buyer clicks pay again for the same payment order. What stops a second charge?',
      options: [
        'A longer timeout on the PSP call',
        'The same payment order sends the same token, which the PSP uses as its idempotency key and returns the earlier status',
        'The ledger rejects the second debit because the sum would not be 0',
        'Reconciliation refunds it the next night, so nothing is needed',
      ],
      answer: 1,
      explain: 'In the hosted flow the token maps to one payment order and acts as the PSP’s idempotency key, so a repeat of that order gets the previous status instead of a new charge.',
      facts: ['f17', 'f30'],
    },
    {
      q: 'Why does the book send the amount field as a string instead of a double?',
      options: [
        'Strings are faster to parse',
        'Different systems may use different numeric precision, causing rounding errors, and amounts can be extremely large or small',
        'PSPs only accept text',
        'Doubles cannot be stored in a relational database',
      ],
      answer: 1,
      explain: 'Precision can differ across protocols, software and hardware, and amounts range from huge to tiny, so the book keeps numbers as strings until display or calculation.',
      facts: ['f11'],
    },
    {
      q: 'Reconciliation finds a mismatch. You know the cause and how to fix it, but writing an automatic fix would cost too much. What happens?',
      options: [
        'It is ignored until the next settlement file',
        'Engineers write the auto-adjustment anyway',
        'It goes into a job queue and the finance team fixes it manually',
        'The payment is retried through the retry queue',
      ],
      answer: 2,
      explain: 'Classifiable but too costly to automate means a job queue and a manual fix by the finance team.',
      facts: ['f21'],
    },
  ],
  sources: [
    { id: 'f1', claim: "In the book's interview the payment backend is for an e-commerce site like Amazon, uses card payment as the example, relies on third-party payment processors such as Stripe, and does not store card numbers directly.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f2', claim: "The book's scenario assumes 1 million transactions per day, which it estimates as 1,000,000 / 10^5 seconds = 10 transactions per second; it says 10 TPS is not a big number for a typical database, so the focus is on handling payments correctly rather than on high throughput.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f3', claim: "The book's non-functional requirements are reliability and fault tolerance (failed payments need careful handling) and a reconciliation process that asynchronously checks that payment information is consistent between internal services and external payment service providers.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f4', claim: "In pay-in, the buyer's money first goes into the e-commerce site's bank account, where the site acts as custodian for a fee; in pay-out, after the products are delivered, the balance after fees flows from the site's bank account to the seller's bank account.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f5', claim: "The payment service accepts payment events and coordinates the payment; it usually first runs a risk check (for example for AML/CFT compliance), often through a third-party provider, and only processes payments that pass it.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f6', claim: "The payment executor executes a single payment order via a payment service provider (PSP); a payment event may contain several payment orders, for example when products from several sellers are bought in one checkout, and if the site splits the checkout into multiple payment orders, the payment service calls the payment executor for each payment order.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f7', claim: "A PSP moves money from one account to another (in the example, out of the buyer's card account), and card schemes such as Visa and MasterCard are the organizations that process credit card operations.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f8', claim: "The ledger keeps a financial record of each payment (for example, a $1 payment is recorded as a $1 debit from the user and a $1 credit to the seller), and the wallet keeps the merchant's account balance.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f9', claim: "In the book's typical pay-in flow, the payment service stores the payment event, calls the executor for each payment order, the executor stores the order and calls the PSP, and after success the payment service updates the wallet and then the ledger, which appends the new entry.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f10', claim: "The payment_order_id is globally unique, and the PSP uses it as the deduplication ID, also called the idempotency key.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f11', claim: "The book keeps the amount field as a string rather than a double, because different protocols, software and hardware may support different numeric precisions and cause rounding errors, and because amounts can be extremely large or extremely small.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f12', claim: "When choosing storage for a payment system, performance is usually not the most important factor; the book weighs proven stability, rich supporting tools and the availability of experienced DBAs, and usually prefers a traditional relational database with ACID transactions over NoSQL/NewSQL.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f13', claim: "A payment order's status moves from NOT_STARTED to EXECUTING when it is sent to the executor, then to SUCCESS or FAILED depending on the executor's response; on success the payment service updates the wallet and sets wallet_updated, then updates the ledger and sets ledger_updated.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f14', claim: "A scheduled job usually runs at a fixed interval to monitor in-flight payment orders and sends an alert when one does not finish within a threshold.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f15', claim: "The double-entry principle records every payment transaction in two separate ledger accounts with the same amount, one debited and one credited; the sum of all transaction entries must be 0, so one cent lost means someone else gains a cent, and it gives end-to-end traceability.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f16', claim: "Most companies prefer not to store card data because of regulations such as PCI DSS; with a PSP-hosted payment page (a widget, iframe or SDK page), the PSP captures card details directly, and the book says this is the approach most companies take; in its Stripe example, sensitive payment information never reaches the payment system.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f17', claim: "In the hosted payment flow, the payment service registers the payment with the PSP using a UUID nonce (usually the payment order ID) to ensure exactly-once registration; the PSP returns a token that uniquely identifies the registration, and the payment service stores it before the PSP page is shown.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f18', claim: "After the user pays on the PSP's page, the browser is redirected to a redirect URL, and asynchronously the PSP calls the payment service's registered webhook with the payment status, which updates payment_order_status.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f19', claim: "Reconciliation periodically compares the states of related services to check that they agree, and it is usually the last line of defense; with asynchronous communication there is no guarantee that a message is delivered or a response returned.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f20', claim: "Every night the PSP or banks send a settlement file with the account balance and the day's transactions, and the reconciliation system parses it and compares it with the ledger; reconciliation can also detect divergence between internal services such as the ledger and the wallet.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f21', claim: "The book sorts mismatches into three categories: classifiable and cost-effective to fix automatically; classifiable but too costly to automate (put in a job queue for the finance team to fix manually); and unclassifiable (put in a special job queue for the finance team to investigate).", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f22', claim: "A payment can take hours or days, for example when the PSP needs a human risk review or 3D Secure asks the card holder for extra details; the PSP returns a pending status and later notifies the payment service through the webhook, or some PSPs make the payment service poll.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f23', claim: "The book lists drawbacks of synchronous calls between services at scale (low performance, poor failure isolation, tight coupling, hard to scale), says asynchronous communication trades design simplicity and consistency for scalability and failure resilience, and calls it a better choice for a large payment system with complex logic and many third-party dependencies.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f24', claim: "Having a definitive payment state at every stage lets the system decide after a failure whether to retry or refund, and the state can be persisted in an append-only table.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f25', claim: "Retryable failures go to a retry queue; non-retryable ones (such as invalid input) are stored in a database; an event that keeps failing past a retry threshold goes to a dead letter queue for investigation.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f26', claim: "The book divides exactly-once into at-least-once (done with retries) plus at-most-once (done with an idempotency check), and in its example a $10 payment succeeds on the fourth attempt after network failures.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f27', claim: "The book's retry strategies include immediate retry, fixed intervals, incremental intervals, exponential backoff (for example waits of 1, 2 then 4 seconds) and cancel; it warns that overly aggressive retries waste resources and can overload a service.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f28', claim: "A retry can cause a double payment, for example when the user clicks pay twice, or when the PSP processed the payment but the response was lost and the user or client retries.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f29', claim: "An idempotency key is usually a client-generated unique value (commonly a UUID) that expires after a certain period of time and is sent in an HTTP header; when a request repeats a key the payment system has already seen, it returns the latest status of the previous request instead of processing it again, and it can enforce this with the database's unique key constraint.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f30', claim: "Because the nonce maps to one payment order and the token maps to the nonce, a second click on the same payment order sends the same token, which the PSP uses as its idempotency key to spot the double payment and return the status of the previous execution.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f31', claim: "Even if an external service supports idempotent APIs, reconciliation is still needed because the book says we should not assume the external system is always right.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f32', claim: "To avoid replication lag inconsistency, the book offers serving reads and writes from the primary only (simple but wasteful), or keeping replicas in sync with consensus such as Paxos or Raft, or a consensus-based database such as YugabyteDB or CockroachDB.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f33', claim: "For card theft the book suggests tokenization, storing and using tokens instead of real card numbers.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f34', claim: "In the book's pay-out flow, a third-party pay-out provider (an accounts payable provider such as Tipalti) moves money from the site's bank account to the seller's bank account.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f35', claim: "Direct connections to banks or card schemes are uncommon and highly specialized, usually reserved for really large companies that can justify the investment; most companies integrate with a PSP instead, and the PSP is responsible for connecting to banks or card schemes.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f36', claim: "The book says a payment system is easy to understand on the surface but intimidating to work on, and that a small slip could cause significant revenue loss and destroy credibility among users.", cite: "SDI2 p.27 (ch27 Payment System)" },
    { id: 'f37', claim: "If multiple concurrent requests with the same idempotency key are detected, only one request is processed and the others receive the \"429 Too Many Requests\" status code.", cite: "SDI2 p.27 (ch27 Payment System)" },
  ],
}

export default lesson
