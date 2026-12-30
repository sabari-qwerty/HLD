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

// The trip-booking scenario (travel, flight and hotel services) comes from UDS §13.2 (f1, f10).
// Service placement, labels and the state metrics are illustrative.
const user = (extra: Partial<DNode> = {}) => node('user', 'user', 'Traveller', 0, 4, extra)
const travel = (extra: Partial<DNode> = {}) => node('travel', 'service', 'Travel service', 3, 4, { state: 'active', ...extra })
const flight = (extra: Partial<DNode> = {}) => node('flight', 'service', 'Flight service', 7, 2, extra)
const hotel = (extra: Partial<DNode> = {}) => node('hotel', 'service', 'Hotel service', 7, 6, extra)
const flightDb = (extra: Partial<DNode> = {}) => node('fdb', 'database', 'Flights DB', 11, 2, extra)
const hotelDb = (extra: Partial<DNode> = {}) => node('hdb', 'database', 'Hotels DB', 11, 6, extra)
const services = (f: Partial<DNode> = {}, h: Partial<DNode> = {}, fd: Partial<DNode> = {}, hd: Partial<DNode> = {}) =>
  [flight(f), hotel(h), flightDb(fd), hotelDb(hd)]

const userEdge = (extra: Partial<DEdge> = {}) => edge('u-t', 'user', 'travel', { label: 'book trip', active: true, ...extra })
const toFlight = (extra: Partial<DEdge> = {}) => edge('t-f', 'travel', 'flight', extra)
const toHotel = (extra: Partial<DEdge> = {}) => edge('t-h', 'travel', 'hotel', extra)
const flightLocal = (extra: Partial<DEdge> = {}) => edge('f-db', 'flight', 'fdb', extra)
const hotelLocal = (extra: Partial<DEdge> = {}) => edge('h-db', 'hotel', 'hdb', extra)

const lesson: Lesson = {
  num: 64,
  slug: 'sagas',
  title: 'Sagas: compensation, orchestration vs choreography',
  summary: 'Book a flight and a hotel in two services without holding locks across the whole workflow: split the work into local transactions, reverse finished steps with compensations, and choose who drives the flow.',
  level: 'Advanced',
  minutes: 14,
  prereqs: ['distributed-transactions', 'transactional-outbox', 'idempotency-keys-safe-retries'],
  learn: [
    'Why one business action can span many databases',
    'Why 2PC locks are a poor fit for long workflows',
    'Sagas: local steps plus compensating steps',
    'Orchestration: one coordinator drives the flow',
    'Choreography: services react to each other’s events',
  ],
  steps: [
    step({
      id: 'two-bookings',
      short: 'One trip, two services',
      kind: 'problem',
      title: 'One trip needs two bookings in two services',
      body: [
        'A traveller books a trip. The travel service has to book a flight through the flight service and a hotel through the hotel service. Each service owns its own database.',
        'The traveller wants both or neither. A flight with no hotel is not the trip they paid for.',
      ],
      callouts: [
        callout('key-idea', 'Both or neither', 'Either booking can fail. If one succeeds and the other fails, the successful one has to be canceled. A saga makes all its steps succeed, or runs compensations so the partial work is undone.', ['f1', 'f6']),
      ],
      metrics: [metric('dbs', 'Databases involved', '2')],
      facts: ['f1', 'f6'],
      scene: scene(
        'The travel service sits between the traveller and two services, flight and hotel, each with its own database.',
        [user(), travel(), ...services()],
        [userEdge(), toFlight(), toHotel(), flightLocal(), hotelLocal()],
        [packet('u-t')],
      ),
    }),
    step({
      id: 'just-call-both',
      short: 'Just call both',
      kind: 'naive',
      title: 'First try: call one service, then the other',
      body: [
        'The obvious code: call the flight service, wait for “booked”, then call the hotel service. Each service writes its booking in its own local transaction.',
        'On a good day this works. Both bookings are written and the trip is booked. (Here each booking is one row in its service’s database, an illustrative detail.)',
      ],
      whatChanged: ['Two calls in a row', 'Each service commits locally'],
      metrics: [metric('flight', 'Flight', 'booked'), metric('hotel', 'Hotel', 'booked')],
      facts: ['f1'],
      scene: scene(
        'The travel service books the flight, then the hotel; both local writes succeed. Rows per booking are illustrative.',
        [user(), travel(), ...services({ state: 'active', badge: 'booked' }, { state: 'active', badge: 'booked' }, { state: 'active' }, { state: 'active' })],
        [userEdge(), toFlight({ label: 'book flight', active: true }), toHotel({ label: 'book hotel', active: true }), flightLocal({ active: true }), hotelLocal({ active: true })],
        [packet('t-f'), packet('f-db', { delayMs: 900 }), packet('t-h', { delayMs: 1800 }), packet('h-db', { delayMs: 2700 })],
      ),
    }),
    step({
      id: 'hotel-fails',
      short: 'Hotel says no',
      kind: 'break',
      title: 'The hotel fails after the flight is committed',
      body: [
        'Now the hotel rejects the booking; say it is full, an illustrative reason. Only the flight booking has committed, in the flight service’s own database, and nothing ties it to the hotel. The traveller has a flight to a city with no room.',
        'There is no single rollback to press. The flight booking committed in its own local transaction, and no transaction spans both services.',
      ],
      callouts: [
        callout('warning', 'Half a trip', 'Without a step that cancels the flight, the trip is left in an inconsistent state: half booked, half not.', ['f10']),
      ],
      metrics: [metric('flight', 'Flight', 'booked'), metric('hotel', 'Hotel', 'failed', [], true)],
      facts: ['f1', 'f10'],
      scene: scene(
        'The flight booking is committed, but the hotel rejects its booking, leaving half a trip. The full-hotel reason is illustrative.',
        [user(), travel({ state: 'slow' }), ...services({ state: 'active', badge: 'booked' }, { state: 'failed', badge: 'no rooms' }, { state: 'active' }, {})],
        [userEdge(), toFlight({ label: 'book flight', active: true }), toHotel({ label: 'book hotel', style: 'error', active: true, broken: true }), flightLocal({ active: true }), hotelLocal()],
        [packet('t-f'), packet('t-h', { style: 'error', delayMs: 900, dropAt: 0.8 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'try-2pc',
      short: 'Lock both with 2PC',
      kind: 'break',
      title: 'Second try: wrap both in two-phase commit',
      body: [
        'Two-phase commit (2PC) would make both bookings commit or abort together. Both services must implement the protocol to take part; you cannot plug in any two data stores. A service that votes “yes” promises it can commit later, so it will likely lock the booking it prepared until the coordinator says commit or abort.',
        '2PC is blocking: here the flight service has voted yes, the hotel’s answer is unknown, and the flight stays locked and stuck until the coordinator decides. That is tolerable for short operations, but a workflow that takes hours or days cannot hold locks that long. Services owned by other companies may refuse to be blocked at all.',
      ],
      callouts: [
        callout('anti-pattern', 'More nodes, less uptime', 'In most distributed transaction systems one failed node stalls the commit, so the bigger the system, the more likely it is to be stuck.', ['f5']),
      ],
      metrics: [metric('locks', 'Flight seat locked while waiting', 'yes')],
      facts: ['f2', 'f3', 'f4', 'f5', 'f35', 'f36'],
      scene: scene(
        'The flight service has prepared and holds a lock on the seat while the hotel’s vote is unknown, so the booking waits.',
        [user(), travel({ state: 'slow', sub: '2PC coordinator' }), ...services({ state: 'slow', badge: 'voted yes, waiting' }, { state: 'failed', badge: 'vote unknown' }, { state: 'slow', badge: 'seat locked' }, {})],
        [userEdge({ label: 'waiting…' }), toFlight({ label: 'prepare? → yes', active: true, bidirectional: true }), toHotel({ label: 'prepare?', active: true, broken: true }), flightLocal({ active: true }), hotelLocal()],
        [packet('t-f'), packet('t-f', { style: 'response', reverse: true, delayMs: 900 }), packet('t-h', { style: 'error', dropAt: 0.6 })],
        ['request', 'response', 'error'],
      ),
    }),
    step({
      id: 'saga-idea',
      short: 'Steps plus undo',
      kind: 'technique',
      title: 'A saga: local steps, each with an undo',
      body: [
        'A **saga** splits the trip into local transactions: T1 books the flight, T2 books the hotel. Each step that might need undoing gets a **compensating transaction**: C1 cancels the flight.',
        'Every step commits right away in its own database, so no lock is held across the whole workflow. Either all steps succeed, or the compensations reverse the steps that already ran. Until then, other requests can see the in-between state.',
      ],
      callouts: [
        callout('key-idea', 'An optimistic guess', 'Each step assumes the rest will succeed. When the guess is wrong, the saga issues an “apology” in the form of compensations, like an airline handling an overbooked flight.', ['f9']),
        callout('good-to-know', 'Where it came from', 'Sagas were first proposed for long-lived transactions inside one database: break one long transaction into shorter ones so locks are held briefly.', ['f7']),
      ],
      whatChanged: ['T1 book flight · T2 book hotel', '+ C1 cancel flight'],
      facts: ['f6', 'f7', 'f8', 'f9'],
      scene: scene(
        'The trip is now two local steps, T1 and T2, with a compensating step C1 ready to cancel the flight.',
        [user(), travel({ sub: 'runs the saga' }), ...services({ state: 'active', sub: 'T1 book · C1 cancel' }, { state: 'active', sub: 'T2 book' }, { state: 'active' }, { state: 'active' })],
        [userEdge(), toFlight({ label: 'T1', active: true }), toHotel({ label: 'T2', active: true }), flightLocal({ active: true }), hotelLocal({ active: true })],
        [packet('t-f'), packet('f-db', { delayMs: 900 }), packet('t-h', { delayMs: 1800 }), packet('h-db', { delayMs: 2700 })],
      ),
    }),
    step({
      id: 'compensate',
      short: 'Compensate',
      kind: 'technique',
      title: 'When T2 fails, run C1',
      body: [
        'Replay the rejected hotel. T1 commits, T2 fails. The saga is now **compensating**: it sends C1 to the flight service, which cancels the booking in a new local transaction. Only when C1 succeeds is the trip back in a consistent state, with neither booking held.',
        'C1 is a request like any other, so it can fail too. The saga keeps retrying it, and escalates to a person if it still cannot cancel. If T1 had failed instead, nothing would need undoing: the saga is simply marked aborted.',
      ],
      callouts: [
        callout('key-idea', 'Not a real rollback', 'A database rollback happens before commit, as if nothing happened. A compensation runs after the original step committed, which other requests may already have seen. It is a *semantic* rollback: a new transaction that reverses the effect, sometimes imperfectly.', ['f8', 'f11']),
      ],
      whatChanged: ['Saga state: compensating', '+ C1 sent (retried until it succeeds)', 'Saga ends as aborted once C1 succeeds'],
      metrics: [metric('state', 'Saga state', 'compensating', [], true), metric('flight', 'Flight', 'canceling'), metric('hotel', 'Hotel', 'rejected')],
      facts: ['f8', 'f10', 'f11', 'f15'],
      scene: scene(
        'The hotel step fails, so the travel service enters a compensating state and sends a cancel request (C1) to the flight service until it succeeds.',
        [user(), travel({ sub: 'compensating: C1' }), ...services({ state: 'slow', badge: 'C1: canceling' }, { state: 'failed', badge: 'T2 rejected' }, { state: 'active' }, {})],
        [userEdge({ label: 'trip not booked' }), toFlight({ label: 'C1 cancel flight', style: 'error', active: true }), toHotel({ label: 'T2', style: 'error', active: true, broken: true }), flightLocal({ active: true }), hotelLocal()],
        [packet('t-h', { style: 'error', dropAt: 0.8 }), packet('t-f', { style: 'error', delayMs: 1000 }), packet('f-db', { style: 'error', delayMs: 1900 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'design-the-undo',
      short: 'Design the undo',
      kind: 'technique',
      title: 'Plan for steps you cannot take back',
      body: [
        'Some steps cannot be undone. Newman’s example: an email that is already sent cannot be unsent, so the compensation sends a second email saying the order was canceled, and the aborted order stays on record. In our trip, picture a “your trip is confirmed” email (an illustrative adaptation).',
        'Order the steps to need fewer undos. Put the steps most likely to fail first: if they fail, later steps never ran, so there is nothing to compensate. Moving a step later *may* mean it never needs undoing. Not every failure should roll back either. In Newman’s order example, once payment is taken and the item packed, a failed dispatch is better retried, perhaps the next day, with a human stepping in if retries fail: **fail forward**.',
      ],
      callouts: [
        callout('good-to-know', 'Backward or forward', 'Backward recovery compensates committed steps. Forward recovery retries from the point of failure, which needs enough saved state. One saga can mix both.', ['f15']),
      ],
      whatChanged: ['Risky steps first', 'Confirmation email last (illustrative)'],
      facts: ['f12', 'f13', 'f14', 'f15', 'f16'],
      scene: scene(
        'An illustrative reordered saga: book the hotel (most likely to fail) first, then the flight, and send the email only after both succeed.',
        [
          travel({ sub: 'saga plan' }),
          node('hotel', 'service', 'Hotel service', 7, 1, { state: 'active', tag: '1 · riskiest first' }),
          node('flight', 'service', 'Flight service', 7, 4, { state: 'active', tag: '2' }),
          node('mail', 'service', 'Email service', 7, 7, { tag: '3 · hard to undo, last' }),
          node('record', 'database', 'Saga record', 11, 4, { sub: 'keeps aborted trips' }),
        ],
        [
          edge('t-h', 'travel', 'hotel', { label: 'step 1', active: true }),
          edge('t-f', 'travel', 'flight', { label: 'step 2', active: true }),
          edge('t-m', 'travel', 'mail', { label: 'step 3', style: 'async' }),
          edge('f-r', 'flight', 'record', { style: 'async', label: 'outcome' }),
        ],
        [packet('t-h'), packet('t-f', { delayMs: 1000 }), packet('t-m', { style: 'async', delayMs: 2000 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'orchestration',
      short: 'Orchestration',
      kind: 'technique',
      title: 'Orchestration: one coordinator drives every step',
      body: [
        'In an **orchestrated** saga, the travel service is the coordinator. It sends each request, waits for the reply, and decides whether to continue or compensate. The whole process is written down in one place.',
        'The coordinator can crash mid-saga, so it treats the saga as a state machine and checkpoints each transition to a store. A restarted coordinator reads the last checkpoint and carries on.',
      ],
      callouts: [
        callout('warning', 'Duplicates will happen', 'If the coordinator crashes after sending but before saving, or retries after a timeout, a service can get the same request twice. Participants must de-duplicate so each step is idempotent.', ['f26']),
        callout('good-to-know', 'Don’t build the engine', 'Managed workflow services such as AWS Step Functions or Azure Durable Functions provide this kind of orchestration.', ['f27']),
      ],
      whatChanged: ['+ Saga log (checkpoints)', 'Coordinator sends T1, T2, C1'],
      facts: ['f10', 'f18', 'f19', 'f25', 'f26', 'f27'],
      scene: scene(
        'The travel service orchestrates: it checkpoints saga state to a log and exchanges request and reply with each service.',
        [user(), travel({ sub: 'orchestrator' }), node('log', 'database', 'Saga log', 3, 7, { state: 'new', sub: 'state + step' }), ...services({ state: 'active' }, { state: 'active' }, { state: 'active' }, { state: 'active' })],
        [
          userEdge(),
          edge('t-log', 'travel', 'log', { style: 'async', label: 'checkpoint', active: true }),
          toFlight({ label: 'T1 → ok', active: true, bidirectional: true }),
          toHotel({ label: 'T2 → ok', active: true, bidirectional: true }),
          flightLocal({ active: true }),
          hotelLocal({ active: true }),
        ],
        [
          packet('t-f'), packet('t-f', { style: 'response', reverse: true, delayMs: 900 }), packet('t-log', { style: 'async', delayMs: 1800 }),
          packet('t-h', { delayMs: 2400 }), packet('t-h', { style: 'response', reverse: true, delayMs: 3300 }),
        ],
        ['request', 'response', 'async'],
      ),
    }),
    step({
      id: 'choreography',
      short: 'Choreography',
      kind: 'technique',
      title: 'Choreography: services react to events',
      body: [
        'In a **choreographed** saga, nobody is in charge. The travel service publishes “trip requested” to a topic on a message broker. The flight service reacts and publishes “flight booked”. The hotel service reacts to that, and so on. A “hotel failed” event makes the flight service cancel.',
        'No service knows about the others directly; each one only knows what to do when it receives a certain event. They still depend on those events and what they mean. The catch is that there is no explicit model of the process: you have to reconstruct it from each service, and no single place shows where a given trip has got to.',
      ],
      callouts: [
        callout('key-idea', 'Correlation ID', 'Give each saga a unique ID and put it on every event. A separate tracker service can collect those events and project the state of each trip.', ['f23']),
      ],
      whatChanged: ['+ Event broker (topic)', '− Central coordinator', '+ Correlation ID on events'],
      facts: ['f21', 'f22', 'f23'],
      scene: scene(
        'Services publish and consume events on a shared topic; a tracker collects events by correlation ID. The event names and flow are an illustrative adaptation of the trip example.',
        [
          node('travel', 'service', 'Travel service', 1, 4, { state: 'active' }),
          node('topic', 'topic', 'Trip events', 5, 4, { state: 'new', sub: 'saga id on each event' }),
          node('flight', 'service', 'Flight service', 9, 1, { state: 'active', sub: 'on trip requested' }),
          node('hotel', 'service', 'Hotel service', 9, 7, { state: 'active', sub: 'on flight booked' }),
          node('tracker', 'service', 'Saga tracker', 11, 4, { sub: 'state by saga id' }),
        ],
        [
          edge('t-topic', 'travel', 'topic', { style: 'async', label: 'trip requested', active: true }),
          edge('f-topic', 'flight', 'topic', { style: 'async', label: 'flight booked', active: true, bidirectional: true }),
          edge('h-topic', 'hotel', 'topic', { style: 'async', label: 'hotel booked / failed', active: true, bidirectional: true }),
          edge('topic-tr', 'topic', 'tracker', { style: 'async', label: 'all events' }),
        ],
        [
          packet('t-topic', { style: 'async' }), packet('f-topic', { style: 'async', reverse: true, delayMs: 900 }),
          packet('f-topic', { style: 'async', delayMs: 1800 }), packet('h-topic', { style: 'async', reverse: true, delayMs: 2700 }),
          packet('topic-tr', { style: 'async', delayMs: 3200 }),
        ],
        ['async'],
      ),
    }),
    step({
      id: 'which-style',
      short: 'Pick a style',
      kind: 'tradeoff',
      title: 'Orchestration vs choreography',
      body: [
        '**Orchestration** puts the process in one readable place and makes it easy to see each saga’s state. The coordinator must know every service, though, and logic tends to drift into it, leaving thin services that just take orders.',
        '**Choreography** keeps services loosely coupled, but error handling gets harder and you must reconstruct the process from many services. Newman’s rule of thumb: orchestration is fine when one team owns the whole saga; with several teams, prefer choreography. You can also mix the two.',
      ],
      callouts: [
        callout('anti-pattern', 'The god orchestrator', 'If logic has a place where it can be centralized, it will become centralized. Newman suggests different services act as orchestrator for different flows.', ['f20']),
      ],
      facts: ['f19', 'f20', 'f22', 'f24', 'f32', 'f33'],
      scene: scene(
        'Side by side: an orchestrator calling two services on the left, and two services exchanging events through a topic on the right.',
        [
          node('orch', 'service', 'Orchestrator', 1, 4, { state: 'active', tag: 'one team' }),
          node('oa', 'service', 'Flight', 4, 1),
          node('ob', 'service', 'Hotel', 4, 7),
          node('topic', 'topic', 'Events', 9, 4, { state: 'active', tag: 'many teams' }),
          node('ca', 'service', 'Flight', 7, 1),
          node('cb', 'service', 'Hotel', 11, 1),
        ],
        [
          edge('o-a', 'orch', 'oa', { label: 'command', active: true, bidirectional: true }),
          edge('o-b', 'orch', 'ob', { label: 'command', active: true, bidirectional: true }),
          edge('a-t', 'ca', 'topic', { style: 'async', label: 'event', active: true }),
          edge('t-b', 'topic', 'cb', { style: 'async', label: 'event', active: true }),
        ],
        [packet('o-a'), packet('o-b', { delayMs: 600 }), packet('a-t', { style: 'async' }), packet('t-b', { style: 'async', delayMs: 900 })],
        ['request', 'async'],
      ),
    }),
    step({
      id: 'no-isolation',
      short: 'What sagas give up',
      kind: 'tradeoff',
      title: 'What sagas give up: isolation',
      body: [
        'A saga is not an ACID transaction. Each step is atomic on its own, but without extra measures other requests can see the in-between state: a flight that is booked now and canceled a moment later. One workaround is a **semantic lock**: mark changed data with a dirty flag until the saga ends, so other transactions that touch it either fail or wait, a cost they pay for not seeing provisional data.',
        'Sagas handle *business* failures, like a full hotel or insufficient funds. Technical failures, like a timeout or a 500 error, need retries and other resilience techniques underneath.',
      ],
      callouts: [
        callout('warning', 'The undo is the hard part', 'Writing a do and an undo for every step can more than double the design, implementation and debugging work, because undos are usually much harder than dos.', ['f30']),
        callout('good-to-know', 'Use sparingly', 'FoSA advises fixing service boundaries first; Newman notes that data needing truly atomic changes can stay in one service’s database.', ['f31', 'f34']),
      ],
      facts: ['f8', 'f17', 'f28', 'f30', 'f31', 'f34'],
      scene: scene(
        'Mid-saga, one request with no semantic lock reads the provisional flight booking; a second request hits the dirty flag and must wait or fail. The saga id is illustrative.',
        [
          travel({ sub: 'saga in progress' }),
          node('reader', 'client', 'Request A', 0, 1, { tag: 'no lock: sees provisional booking' }),
          node('reader2', 'client', 'Request B', 0, 7, { state: 'slow', tag: 'semantic lock: waits or fails' }),
          flight({ state: 'slow', badge: 'dirty: saga 42' }),
          hotel({ state: 'failed', badge: 'T2 failed' }),
          flightDb({ state: 'slow' }),
          hotelDb(),
        ],
        [
          edge('r-f', 'reader', 'flight', { label: 'read seat', active: true, style: 'error' }),
          edge('r2-f', 'reader2', 'flight', { label: 'blocked by dirty flag', active: true, broken: true }),
          toFlight({ label: 'C1 pending', style: 'error', active: true }),
          toHotel({ style: 'error', broken: true }),
          flightLocal({ active: true }),
          hotelLocal(),
        ],
        [packet('r-f', { style: 'error' }), packet('r2-f', { dropAt: 0.7, delayMs: 400 }), packet('t-f', { style: 'error', delayMs: 900 })],
        ['request', 'error'],
      ),
    }),
    step({
      id: 'recap',
      short: 'Recap',
      kind: 'recap',
      title: 'Commit locally, compensate on failure',
      body: [
        'When one business action spans services, a saga runs it as local transactions T1…Tn, each with a compensation Ci. No lock is held across the whole workflow. If a step fails, the saga compensates, and once the compensations succeed the business outcome is consistent again. Along the way you give up isolation, other requests can see intermediate commits, and you have to design every undo, knowing some cannot be perfect.',
        'Orchestration puts one coordinator in charge, with durable checkpoints and idempotent participants. Choreography spreads the flow across events and needs a correlation ID to track it. Use sagas sparingly, and keep data that must change atomically in one service where you can.',
      ],
      facts: ['f6', 'f7', 'f8', 'f11', 'f18', 'f21', 'f23', 'f25', 'f26', 'f28', 'f31', 'f34'],
      scene: scene(
        'The travel service runs T1 and T2, with C1 ready to cancel the flight if the hotel fails.',
        [user(), travel({ sub: 'saga: T1, T2 · C1' }), ...services({ state: 'active', sub: 'T1 · C1' }, { state: 'active', sub: 'T2' }, { state: 'active' }, { state: 'active' })],
        [userEdge(), toFlight({ label: 'T1 / C1', active: true }), toHotel({ label: 'T2', active: true }), flightLocal({ active: true }), hotelLocal({ active: true })],
        [packet('t-f'), packet('t-h', { delayMs: 900 })],
      ),
    }),
  ],
  wwh: {
    why: [
      'One business action, like booking a flight and a hotel, can span services that each own a database, and a failure halfway leaves the business outcome inconsistent.',
      '2PC, usually combined with locking, blocks with locks held while it waits, which does not work for long-running workflows or across organizations.',
    ],
    when: [
      'When a workflow must update several services and finished steps can be undone or retried.',
      'For long-lived processes (minutes to days) where holding locks across the whole workflow is not an option.',
      'Orchestration when one team owns the flow; choreography when several teams share it.',
    ],
    whenNot: [
      'When the data truly needs atomic, isolated changes: keep it in one service’s database instead.',
      'When you could fix service boundaries so the transaction stays inside one service.',
      'For technical failures such as timeouts, which need retries and resilience, not compensation.',
    ],
    how: [
      'Split the action into local transactions T1…Tn and write a compensating transaction Ci for each step that may need undoing.',
      'On a business failure, run the compensations for the steps that already committed (retrying them, and escalating if they keep failing), or fail forward by retrying.',
      'Orchestrate with a coordinator that checkpoints its state machine, or choreograph with events carrying a correlation ID.',
      'Make participants de-duplicate requests, because retries and coordinator restarts cause duplicates.',
    ],
    tradeoffs: [
      'No isolation: other requests can see in-between states; semantic locks hide them but make other transactions wait or fail.',
      'Compensations are semantic and sometimes imperfect (an email cannot be unsent), and undo code can more than double the work.',
      'Orchestration: clear and visible, but coupled and prone to logic piling up in the coordinator.',
      'Choreography: loosely coupled, but harder to follow and needs a correlation ID to track state.',
    ],
    facts: ['f1', 'f2', 'f3', 'f6', 'f7', 'f8', 'f11', 'f12', 'f15', 'f17', 'f20', 'f22', 'f23', 'f24', 'f25', 'f26', 'f28', 'f30', 'f31', 'f34', 'f35'],
  },
  quiz: [
    {
      q: 'In a trip saga, T1 (book flight) succeeds. The hotel service then answers definitively: no rooms, T2 is rejected. What should happen next?',
      options: [
        'Nothing; the flight booking is enough',
        'Run C1, a compensating transaction that cancels the flight',
        'Roll back the flight database to before T1, as if it never happened',
        'Retry T1 until the hotel has space',
      ],
      answer: 1,
      explain: 'A definite rejection is a business failure, which the saga handles by compensating: the coordinator sends C1 to cancel the flight. It is a new transaction that reverses T1, not a rollback that erases it, and the trip is consistent again only once C1 succeeds.',
      facts: ['f8', 'f10', 'f11', 'f17'],
    },
    {
      q: 'An orchestrator crashes after sending “book hotel” but before checkpointing. It restarts and sends the request again. What must the hotel service do?',
      options: [
        'Book a second room',
        'Reject every retried message',
        'De-duplicate the message so the booking happens only once',
        'Start a 2PC transaction',
      ],
      answer: 2,
      explain: 'Restarts and timeouts make participants receive the same request twice, so they must de-duplicate to make each step idempotent.',
      facts: ['f26'],
    },
    {
      q: 'Several teams own the services in a saga and want to work independently. Which style does Newman prefer here?',
      options: [
        'Orchestration, because one service sees the whole flow',
        'Choreography, because responsibility is easier to distribute and services stay loosely coupled',
        'Two-phase commit across all services',
        'No saga; merge all teams into one',
      ],
      answer: 1,
      explain: 'Newman is relaxed about orchestration when one team owns the saga, but prefers choreography with multiple teams so each can work more in isolation.',
      facts: ['f24'],
    },
  ],
  sources: [
    { id: 'f1', claim: "UDS's travel example: to book a trip, a travel service must book a flight through one service and a hotel through another, and either request can fail; if one booking succeeds and the other fails, the successful one has to be canceled to keep the trip atomic.", cite: "UDS p.148" },
    { id: 'f2', claim: "2PC is a synchronous, blocking protocol: if the coordinator or any participant is slow or unavailable the transaction cannot make progress, and because it is generally combined with a blocking concurrency control protocol such as 2PL, participants hold locks while they wait for the coordinator.", cite: "UDS p.145" },
    { id: 'f3', claim: "2PC assumes the transaction is short-lived; for transactions that take hours or days blocking is not an option, and participants from different organizations may refuse to let others block their systems.", cite: "UDS p.145" },
    { id: 'f4', claim: "In 2PC a worker that votes yes is promising it can make the change later, so it will likely have to lock the record; a commit or a rollback message lets workers release their locks, and the longer the operation takes, the longer resources stay locked, which is why 2PC is typically used only for very short-lived operations.", cite: "BM pp.228, 230" },
    { id: 'f5', claim: "In most distributed transaction systems the failure of a single node stalls the commit, so the bigger the system gets the more likely it is to be down (Pat Helland, quoted by Newman).", cite: "BM pp.247–248" },
    { id: 'f6', claim: "A saga is a distributed transaction made of local transactions T1…Tn, where each Ti has a compensating local transaction Ci that undoes its changes; either all local transactions succeed or the compensations undo the partial work.", cite: "UDS p.148" },
    { id: 'f7', claim: "Sagas were first described by Garcia-Molina and Salem for long-lived transactions (minutes, hours or days); mapping one onto a single database transaction could lock rows or whole tables for the whole time, so the paper breaks it into a sequence of shorter transactions.", cite: "BM pp.231–232" },
    { id: 'f8', claim: "A saga does not give ACID atomicity at the level of the whole saga; each step can be its own local ACID transaction, and the saga gives you enough information to reason about which state it is in.", cite: "BM p.232" },
    { id: 'f9', claim: "Each local transaction in a saga assumes the others will succeed; when that guess is wrong, an \"apology\" is issued in the form of compensating transactions, as happens in the real world when a flight is overbooked.", cite: "UDS p.149" },
    { id: 'f10', claim: "In UDS's orchestrated workflow the coordinator first sends T1 (book flight); if that fails it marks the saga aborted. If it succeeds it sends T2 (book hotel); if T2 fails it sends C1 to cancel the flight, because without that cancellation the transaction would be left inconsistent.", cite: "UDS p.149" },
    { id: 'f11', claim: "A compensating transaction is a new operation that undoes a previously committed transaction; unlike a database rollback, which happens before commit, the original transaction did happen, so compensations are semantic rollbacks.", cite: "BM pp.236–237" },
    { id: 'f12', claim: "Some steps cannot be cleanly undone: an email that was already sent cannot be unsent, so the compensation might send a second email saying the order was canceled.", cite: "BM p.238" },
    { id: 'f13', claim: "It is appropriate to keep a record of an aborted saga, such as the aborted order and what happened, in the system.", cite: "BM p.238" },
    { id: 'f14', claim: "Reordering steps can reduce rollbacks: pulling the steps most likely to fail earlier means later steps, and their compensations, never run; moving a step later, such as awarding loyalty points only at dispatch, may mean it never needs to be rolled back.", cite: "BM pp.238–240" },
    { id: 'f15', claim: "The original saga paper describes backward recovery (compensate committed steps, a rollback) and forward recovery (pick up where it failed and retry, which needs enough persisted state); one saga can mix both.", cite: "BM pp.234, 240" },
    { id: 'f16', claim: "Newman's fail-forward example: once payment is taken and the item packaged, a failed dispatch is better retried (perhaps the next day), with human intervention if retries fail, rather than rolling back the order.", cite: "BM p.240" },
    { id: 'f17', claim: "A saga is meant to recover from business failures such as insufficient funds, not technical failures such as a payment gateway timeout or a 500 error, which must be handled separately; the saga assumes the underlying components are reliable.", cite: "BM p.234" },
    { id: 'f18', claim: "An orchestrated saga uses a central coordinator (orchestrator) that defines the order of execution and triggers compensating actions; it is a command-and-control approach that gives good visibility into each saga's progress.", cite: "BM p.240" },
    { id: 'f19', claim: "Orchestrated sagas tend to use request-response calls; having the whole business process modeled in one place makes it easy to understand and helps onboarding.", cite: "BM pp.241–242" },
    { id: 'f20', claim: "Downsides of orchestration: the orchestrator must know about all the services (domain coupling), and logic can drift into it, leaving anemic services; Newman warns that if logic has a place where it can be centralized, it will become centralized, and suggests different services act as orchestrator for different flows.", cite: "BM p.242" },
    { id: 'f21', claim: "A choreographed saga distributes responsibility among the services; it is a trust-but-verify approach that relies heavily on events broadcast through a message broker (topics), so no service knows about any other, only what to do when it receives a certain event.", cite: "BM pp.243–245" },
    { id: 'f22', claim: "With choreography it is harder to see what is going on: there is no explicit model of the process, you must reconstruct it from each service's behavior, and there is no central place to ask what state a saga is in, which can block compensating actions.", cite: "BM p.245" },
    { id: 'f23', claim: "For choreographed sagas Newman generates a unique correlation ID for each saga, puts it in every event, and lets a service collect those events to project the state of each saga; he considers a correlation ID essential.", cite: "BM p.246" },
    { id: 'f24', claim: "Newman's guidance: orchestration is fine when one team owns the whole saga; with multiple teams he prefers choreography because responsibility is easier to distribute and teams can work more in isolation. Styles can be mixed.", cite: "BM pp.246–247" },
    { id: 'f25', claim: "The orchestrating coordinator can fail at any time, so it models the transaction as a state machine and durably checkpoints its state at each transition, letting a restarted or newly elected coordinator resume from the last checkpoint.", cite: "UDS pp.149–150" },
    { id: 'f26', claim: "If the coordinator crashes after sending a request but before saving its state, or a request times out and is retried, a participant can receive the same message twice, so participants must de-duplicate messages to make them idempotent.", cite: "UDS p.150" },
    { id: 'f27', claim: "Managed workflow services such as AWS Step Functions or Azure Durable Functions mean you do not need to build an orchestration engine from scratch.", cite: "UDS pp.150–151" },
    { id: 'f28', claim: "Sagas give up the isolation of ACID transactions; one workaround is semantic locks, where a dirty flag marks data a saga changed until it ends, and other transactions either fail or wait.", cite: "UDS p.151" },
    { id: 'f29', claim: "FoSA calls the mediator-driven undo approach a compensating transaction framework: if one part fails, the mediator tells every part that succeeded to undo its request. Making requests pending until overall success gets complex and adds network coordination traffic.", cite: "FoSA p.222" },
    { id: 'f30', claim: "Building a do and an undo for every transactional operation needs less coordination, but undo operations tend to be much more complex than do operations, more than doubling design, implementation and debugging work.", cite: "FoSA p.222" },
    { id: 'f31', claim: "FoSA advises fixing service granularity instead of doing transactions across microservices, and using the saga pattern sparingly.", cite: "FoSA pp.221–222" },
    { id: 'f32', claim: "Orchestration coordinates services through a separate mediator (like a conductor); choreography has services talk to each other without a central mediator (like dancers).", cite: "FoSA p.147" },
    { id: 'f33', claim: "In choreography error handling and coordination become more complex; in orchestration a mediator concentrates coordination in one service and creates coupling.", cite: "FoSA pp.218–220" },
    { id: 'f34', claim: "Newman's first option is not to split the data at all: state that truly needs atomic, consistent changes can stay in one database managed by one service.", cite: "BM p.230" },
    { id: 'f35', claim: "Participants must implement the 2PC protocol themselves; you cannot take two different data stores and expect them to cooperate in it.", cite: "UDS pp.139–140" },
    { id: 'f36', claim: "A participant that replied it is ready to commit cannot make progress until the coordinator tells it to commit or abort, so if the coordinator crashes the participant is stuck.", cite: "UDS pp.138–139" },
  ],
}

export default lesson
