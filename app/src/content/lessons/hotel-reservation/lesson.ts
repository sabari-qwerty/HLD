import type { DNode, DEdge, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

const guest: DNode = { id: 'guest', kind: 'mobile', label: 'Guest', sub: 'web or app', x: 1, y: 4, state: 'active' }
const gateway: DNode = { id: 'gw', kind: 'gateway', label: 'API gateway', x: 4, y: 4, state: 'active' }
const resv: DNode = { id: 'resv', kind: 'service', label: 'Reservation service', x: 7, y: 4, state: 'active' }
const db: DNode = { id: 'db', kind: 'database', label: 'Reservation DB', sub: 'room_type_inventory', x: 10, y: 4, state: 'idle' }
const userA: DNode = { id: 'a', kind: 'user', label: 'Guest A', x: 1, y: 1, state: 'active' }
const userB: DNode = { id: 'b', kind: 'user', label: 'Guest B', x: 1, y: 7, state: 'active' }

function edge(id: string, from: string, to: string, label?: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, label, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edgeId: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge: edgeId, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 110,
  slug: 'hotel-reservation',
  title: 'Hotel reservation',
  summary: 'Sell the last room exactly once: model inventory by room type and date, stop double clicks with an idempotency key, and pick a concurrency control that fits low but bursty booking traffic.',
  level: 'Advanced',
  minutes: 15,
  prereqs: ['write-skew-phantoms-serializability', 'sagas', 'idempotency-keys-safe-retries', 'sharding'],
  learn: [
    'Model inventory as one row per hotel, room type and date',
    'Stop double clicks with an idempotency key and a unique constraint',
    'Prevent two guests from booking the last room',
    'Compare pessimistic locking, optimistic locking and constraints',
    'Scale with hotel_id shards and an inventory cache',
  ],
  steps: [
    {
      id: 'scenario', short: 'Book a room', kind: 'problem', title: 'A hotel chain wants online booking',
      body: [
        'The book\'s scenario is a hotel chain with 5,000 hotels and 1 million rooms. Guests pay in full when they book, and they can cancel. The hotel also allows **10% overbooking**, because some guests will cancel.',
        'Average traffic is low: the book estimates about 3 reservations per second. But at peak season or during a big event, many guests may try to book the same popular hotel at once. The design has to handle that burst.',
        'Requests enter through an API gateway, which routes them by endpoint. A booking is a `POST /v1/reservations` call, and the gateway sends it to the reservation service.',
      ],
      facts: ['f1', 'f2', 'f3', 'f4', 'f7', 'f27'],
      callouts: [
        { kind: 'good-to-know', body: 'Most visitors only browse. In the book\'s funnel, about 10% of users move on at each step, so the detail page gets about 300 QPS and reservations about 3.', facts: ['f5'] },
      ],
      whatChanged: [],
      metrics: [
        { id: 'tps', label: 'Estimated reservations/s', value: '~3', illustrative: false, facts: ['f4'] },
        { id: 'detail', label: 'Estimated detail-page QPS', value: '~300', illustrative: false, facts: ['f5'] },
      ],
      scene: {
        nodes: [guest, gateway, resv, db],
        edges: [edge('g1', 'guest', 'gw', 'POST /v1/reservations'), edge('g2', 'gw', 'resv'), edge('g3', 'resv', 'db', undefined, { active: false })],
        packets: [packet('g1', 'request'), packet('g2', 'request', { delayMs: 900 })],
        legend: ['request'],
        caption: 'A guest sends a reservation request through the API gateway to the reservation service.',
      },
    },
    {
      id: 'check-then-reserve', short: 'Check, then reserve', kind: 'naive', title: 'First try: read the count, then add one',
      body: [
        'Guests book a **room type** (say, king room), not a specific room number; room numbers are handed out at check-in. So the reservation service keeps a `room_type_inventory` table with one row per hotel, room type and date, holding `total_inventory` and `total_reserved`.',
        'To book, it reads the rows for the stay and checks `total_reserved + rooms <= cap` on every date. The **booking cap** is `total_inventory`, or 110% of it when overbooking is on. If the check passes, it adds the rooms to `total_reserved`.',
        'To keep the numbers simple, the race and locking examples below turn overbooking off, as the book\'s race example does: 100 rooms means a cap of 100. With 10% overbooking, the same 100 rooms would have a cap of 110.',
      ],
      facts: ['f2', 'f6', 'f9', 'f10', 'f12', 'f16', 'f29'],
      callouts: [
        { kind: 'key-idea', body: 'One row per date turns "is a king room free?" into a simple range query. The book\'s query uses `date BETWEEN startDate AND endDate`, which counts both ends: July 1 to July 3 returns three inventory rows (the 1st, 2nd and 3rd). If the end date is the checkout day, only two nights are actually used, so a real system would stop at the day before checkout.', facts: ['f10', 'f28'] },
      ],
      whatChanged: ['+ room_type_inventory table', '+ Check, then update'],
      metrics: [],
      scene: {
        nodes: [guest, gateway, resv, { ...db, state: 'active' }],
        edges: [edge('g1', 'guest', 'gw', 'king room, Jul 1 to Jul 3'), edge('g2', 'gw', 'resv'), edge('g3', 'resv', 'db', '1. SELECT  2. UPDATE')],
        packets: [packet('g1', 'request'), packet('g2', 'request', { delayMs: 900 }), packet('g3', 'request', { delayMs: 1800 }), packet('g3', 'response', { reverse: true, delayMs: 2700 })],
        legend: ['request', 'response'],
        caption: 'The reservation service reads the inventory rows for the stay, checks the count against the booking cap, then updates total_reserved. The dates follow the book\'s example; the king-room type is illustrative.',
      },
    },
    {
      id: 'race', short: 'Last room, twice', kind: 'break', title: 'Two guests both get the last room',
      body: [
        'In the book\'s example, overbooking is off, so the cap is the 100 rooms themselves, and 99 are reserved. The isolation level is not serializable. Guest A and guest B check at the same moment. Each sees 1 room left.',
        'A commits first, but B still sees `total_reserved` as 99. Each transaction computes 99 + 1 and writes `total_reserved = 100`, and both commit. The hotel sold the last room twice. A second, smaller problem: one guest double-clicks **Book** and creates two identical reservations.',
        'This lost update needs each write to store a value computed from its stale read. If the write instead adds 1 to the **current** count, the second write makes 101, which is over the cap. That is the case the database constraint in option 3 catches.',
      ],
      facts: ['f14', 'f16', 'f20', 'f29'],
      callouts: [
        { kind: 'anti-pattern', body: 'Read, decide in the application, then write: without some form of locking, another transaction can slip in between the read and the write.', facts: ['f16'] },
      ],
      whatChanged: ['Two commits for one room'],
      metrics: [
        { id: 'left', label: 'Rooms left (book example)', value: '1', illustrative: false, facts: ['f16'] },
        { id: 'sold', label: 'Bookings that succeed', value: '2', illustrative: false, facts: ['f16'] },
      ],
      scene: {
        nodes: [
          userA,
          userB,
          { ...resv, x: 5, state: 'slow' },
          { ...db, x: 10, state: 'failed', badge: 'reserved 100 of 100, twice' },
        ],
        edges: [
          edge('ea', 'a', 'resv', 'sees 1 left'),
          edge('eb', 'b', 'resv', 'sees 1 left'),
          edge('ew', 'resv', 'db', 'both SET reserved = 100', { style: 'error' }),
        ],
        packets: [packet('ea', 'request'), packet('eb', 'request'), packet('ew', 'error', { delayMs: 900, count: 2 })],
        legend: ['request', 'error'],
        caption: 'Both guests see one room left. Both transactions write the stale result 100 and commit, so one room is sold twice.',
      },
    },
    {
      id: 'idempotency', short: 'Idempotency key', kind: 'technique', title: 'Stop double clicks with an idempotency key',
      body: [
        'Greying out the button helps most of the time, but it is not reliable: a user can turn off JavaScript. The server needs its own guard.',
        'When the guest reviews the order, the service hands out a globally unique `reservation_id`. That id is the reservation table\'s **primary key**. A second click submits the same id, the insert violates the unique constraint, and no duplicate booking is created.',
      ],
      facts: ['f14', 'f15'],
      callouts: [
        { kind: 'good-to-know', body: 'The idempotency key does not have to be the reservation id. The book uses it because it already exists. See the idempotency-keys lesson for the general pattern.', facts: ['f15'] },
      ],
      whatChanged: ['+ reservation_id issued before submit', '+ Unique constraint rejects repeats'],
      metrics: [],
      scene: {
        nodes: [guest, { ...resv, x: 6 }, { ...db, label: 'reservation table', sub: 'PK reservation_id', state: 'active' }],
        edges: [
          edge('s1', 'guest', 'resv', 'submit #121'),
          edge('s2', 'resv', 'db', 'INSERT'),
        ],
        packets: [
          packet('s1', 'request'),
          packet('s2', 'request', { delayMs: 900 }),
          packet('s1', 'request', { delayMs: 1800 }),
          packet('s2', 'error', { delayMs: 2700, dropAt: 0.85 }),
        ],
        legend: ['request', 'error'],
        caption: 'The first submit inserts the reservation. The repeat submit carries the same reservation_id (121, as in the book\'s Figure 10) and is rejected by the unique constraint.',
      },
    },
    {
      id: 'pessimistic', short: 'Pessimistic lock', kind: 'technique', title: 'Option 1: lock the rows while you decide',
      body: [
        'Pessimistic locking takes the lock during the availability check, not later at the write. In MySQL, the check itself is a `SELECT ... FOR UPDATE`, which locks the inventory rows it returns until the transaction ends.',
        'Guest B\'s transaction runs the same locking read, so it waits. When guest A commits, `total_reserved` is 100, so B\'s check fails and B rolls back. The lock stops other transactions that want to lock or update those rows; it is not aimed at plain reads. It is easy to build, but deadlocks may occur when several resources are locked, and long-held locks can significantly hurt database performance. The book does not recommend it here.',
      ],
      facts: ['f17'],
      callouts: [
        { kind: 'warning', body: 'Pessimistic locking serializes the bookings for those rows. That helps under heavy contention, but if one transaction holds its locks too long, every other booking that needs those rows must wait.', facts: ['f17'] },
      ],
      whatChanged: ['+ SELECT ... FOR UPDATE'],
      metrics: [],
      scene: {
        nodes: [userA, { ...userB, state: 'slow', tag: 'waiting' }, { ...resv, x: 5 }, { ...db, badge: 'rows locked by A', state: 'active' }],
        edges: [
          edge('ea', 'a', 'resv', 'holds lock'),
          edge('eb', 'b', 'resv', 'waits', { style: 'async' }),
          edge('ew', 'resv', 'db', 'check: SELECT ... FOR UPDATE'),
        ],
        packets: [packet('ea', 'request'), packet('ew', 'request', { delayMs: 900 }), packet('eb', 'async', { durationMs: 2400 })],
        legend: ['request', 'async'],
        caption: 'Guest A\'s availability check locks the rows. Guest B\'s locking read waits, then finds no room left and rolls back.',
      },
    },
    {
      id: 'optimistic', short: 'Optimistic lock', kind: 'technique', title: 'Option 2: check a version number on write',
      body: [
        'Optimistic locking adds a `version` column and skips the locking read. The application reads the row and its version normally. One common way to apply the book\'s version check is a conditional update: `UPDATE ... SET total_reserved = ..., version = 2 WHERE ... AND version = 1`.',
        'If another booking already moved the version, that update changes **zero rows**. The application treats this as a conflict and retries from a fresh read. A conflict is not the same as "sold out": the fresh read may still show a room, or it may show none left, and only then does the guest get "no rooms available".',
        'The book says there is no locking from the database\'s point of view. More precisely, nothing is locked between the read and the decision; the short write itself is still an ordinary database update. With no lock held while deciding, it is usually faster. But if many guests chase the same room, only one wins each round and the rest retry, so performance drops sharply under high concurrency. Reservation QPS is usually not high, so the book calls it a good fit.',
      ],
      facts: ['f12', 'f18', 'f19'],
      callouts: [
        { kind: 'good-to-know', body: 'Use a version number rather than a timestamp: server clocks can drift.', facts: ['f18'] },
      ],
      whatChanged: ['+ version column', '+ Retry on conflict'],
      metrics: [],
      scene: {
        nodes: [userA, { ...userB, state: 'failed', tag: 'retry' }, { ...resv, x: 5 }, { ...db, sub: 'version v1 → v2', state: 'active' }],
        edges: [
          edge('ea', 'a', 'resv', 'write v2'),
          edge('eb', 'b', 'resv', 'write v2: 0 rows', { style: 'error' }),
          edge('ew', 'resv', 'db', 'UPDATE ... WHERE version = 1'),
        ],
        packets: [packet('ea', 'request'), packet('ew', 'request', { delayMs: 900 }), packet('eb', 'error', { delayMs: 300, dropAt: 0.8 }), packet('eb', 'request', { delayMs: 2100 })],
        legend: ['request', 'error'],
        caption: 'Both guests read version 1. Guest A\'s conditional update matches and writes version 2. Guest B\'s update finds version 2, changes zero rows, and B retries from a fresh read.',
      },
    },
    {
      id: 'constraint', short: 'DB constraint', kind: 'technique', title: 'Option 3: let the database refuse a negative count',
      body: [
        'Add `CHECK (total_inventory - total_reserved >= 0)` to the inventory table. (This check caps bookings at `total_inventory`, so it assumes overbooking is off.) The reserve step must add to the **current** count, `SET total_reserved = total_reserved + 1`, in the same transaction as the reservation insert.',
        'Guest B\'s increment lands after A\'s, so it pushes `total_reserved` to 101. The constraint fails and B\'s whole transaction rolls back, reservation row included. If the code instead wrote a precomputed `total_reserved = 100`, both writes would pass the check, so the increment matters.',
        'It is easy to build and works well when contention is minimal. Under heavy contention, many guests see a free room and then get "no rooms available". Constraints are also hard to version-control, and not every database supports them.',
      ],
      facts: ['f20', 'f24', 'f29'],
      callouts: [
        { kind: 'key-idea', body: 'The constraint moves the final "is there a room?" decision into the database. Because each write adds to the current count, two concurrent bookings of the last room cannot both stay under the cap.', facts: ['f20', 'f29'] },
      ],
      whatChanged: ['+ CHECK constraint on inventory'],
      metrics: [],
      scene: {
        nodes: [userA, { ...userB, state: 'failed', tag: 'no rooms' }, { ...resv, x: 5 }, { ...db, badge: 'CHECK ≥ 0', state: 'active' }],
        edges: [
          edge('ea', 'a', 'resv', '+1 → 100'),
          edge('eb', 'b', 'resv', '+1 → 101', { style: 'error' }),
          edge('ew', 'resv', 'db', 'SET reserved = reserved + 1'),
        ],
        packets: [packet('ea', 'request'), packet('ew', 'request', { delayMs: 900 }), packet('eb', 'error', { delayMs: 300, dropAt: 0.8 })],
        legend: ['request', 'error'],
        caption: 'Guest A\'s increment succeeds. Guest B\'s increment adds to the current count, would make total_reserved 101, and violates the check constraint.',
      },
    },
    {
      id: 'choose-lock', short: 'Which lock?', kind: 'tradeoff', title: 'Match the lock to the contention',
      body: [
        '**Pessimistic locking** suits heavy contention but risks deadlocks and slow, blocked transactions.',
        '**Optimistic locking** and **database constraints** avoid holding a lock while deciding and shine when conflicts are rare. Because hotel booking QPS is usually low, the book picks either of these two.',
        'Low average QPS is not the whole story, though. What matters is how many guests compete for the **same hotel, room type and date** at once, and the book also warns of bursts on popular hotels at peak times. Under that kind of contention, both turn into many failures.',
        'The failures differ. An optimistic version conflict means "try again", and the retry may still get a room. A constraint failure, or a fresh read with no rooms left, means the inventory is gone, and the guest gets "no rooms available".',
      ],
      facts: ['f3', 'f17', 'f18', 'f19', 'f20'],
      callouts: [],
      whatChanged: [],
      metrics: [],
      scene: {
        nodes: [
          { id: 'pes', kind: 'note', label: 'Pessimistic: heavy contention', x: 2, y: 1, state: 'idle' },
          { id: 'opt', kind: 'note', label: 'Optimistic: few conflicts, retry on conflict', x: 6, y: 4, state: 'idle' },
          { id: 'con', kind: 'note', label: 'Constraint: few conflicts, reject when full', x: 10, y: 7, state: 'idle' },
        ],
        edges: [],
        packets: [],
        legend: ['request'],
        caption: 'Judge contention per hotel, room type and date. Pessimistic locking fits heavy contention; optimistic locking and constraints fit rare conflicts.',
      },
    },
    {
      id: 'shard', short: 'Shard by hotel', kind: 'technique', title: 'When traffic grows, shard by hotel_id',
      body: [
        'For a big travel site the book says QPS could be 1,000 times higher. The services are stateless, so you add servers. The database holds the state, so it is the bottleneck.',
        'Most queries pick a hotel first, so shard by `hotel_id`. In the book\'s example, an assumed 30,000 QPS spread evenly over 16 shards averages 1,875 QPS per shard, which it says one MySQL server can handle. A hot hotel would push its own shard above that average. Old reservations can be archived to keep each shard small.',
      ],
      facts: ['f13', 'f21'],
      callouts: [
        { kind: 'good-to-know', body: 'Pick the shard key your queries already filter on. Here the most frequent queries name a hotel first, so a request that carries a hotel_id can be routed to a single shard. A query without one may have to ask every shard.', facts: ['f13', 'f21'] },
      ],
      whatChanged: ['+ 16 shards keyed by hotel_id'],
      metrics: [
        { id: 'per-shard', label: 'Book example: average QPS per shard', value: '1,875', illustrative: false, facts: ['f21'] },
      ],
      scene: {
        nodes: [
          { ...resv, x: 2, y: 4 },
          { id: 's0', kind: 'shard', label: 'Shard 0', x: 7, y: 0, state: 'active' },
          { id: 's1', kind: 'shard', label: 'Shard 1', x: 10, y: 2, state: 'active' },
          { id: 's2', kind: 'shard', label: '…', x: 10, y: 6, state: 'idle' },
          { id: 's15', kind: 'shard', label: 'Shard 15', x: 7, y: 8, state: 'active' },
        ],
        edges: [
          edge('r0', 'resv', 's0', 'hotel_id % 16'),
          edge('r1', 'resv', 's1'),
          edge('r2', 'resv', 's2', undefined, { active: false }),
          edge('r15', 'resv', 's15'),
        ],
        packets: [packet('r0', 'request'), packet('r1', 'request', { delayMs: 300 }), packet('r15', 'request', { delayMs: 600 })],
        legend: ['request'],
        caption: 'The reservation service routes each request that carries a hotel_id to one of 16 shards by hotel_id % 16.',
      },
    },
    {
      id: 'cache', short: 'Inventory cache', kind: 'technique', title: 'Answer most availability checks from a cache',
      body: [
        'Availability checks outnumber bookings by an order of magnitude. An inventory cache (Redis) can hold `hotelID_roomTypeID_{date}` → rooms available, and most checks stop there. Only current and future dates matter, so a TTL can expire old ones, and LRU eviction helps use memory well.',
        'Bookings update the database first; the cache is updated asynchronously, from application code or change data capture. So the cache can be stale, in either direction.',
        'If the cache shows a room that is already gone, the **database stays the source of truth**: it rechecks the booking and rejects it, and the unlucky guest gets "someone just booked the last room". If the cache shows no rooms when one is free, the guest may never try, so that room stays hidden until the cache catches up.',
      ],
      facts: ['f22', 'f23'],
      callouts: [
        { kind: 'warning', body: 'Keeping the cache and the database consistent is the cost. Think through what a stale count means for the user. See the cache-invalidation lesson.', facts: ['f23'] },
      ],
      whatChanged: ['+ Inventory cache', '+ Async cache update'],
      metrics: [],
      scene: {
        nodes: [
          guest,
          { ...resv, x: 5 },
          { id: 'cache', kind: 'cache', label: 'Inventory cache', sub: 'rooms left per date', x: 9, y: 1, state: 'new' },
          { ...db, x: 9, y: 7, label: 'Inventory DB', sub: 'source of truth', state: 'active' },
        ],
        edges: [
          edge('q', 'guest', 'resv', 'any king rooms?'),
          edge('c', 'resv', 'cache', 'query inventory'),
          edge('w', 'resv', 'db', 'reserve + recheck'),
          edge('sync', 'db', 'cache', 'async update', { style: 'async' }),
        ],
        packets: [packet('q', 'request'), packet('c', 'request', { delayMs: 900 }), packet('w', 'request', { delayMs: 1800 }), packet('sync', 'async', { delayMs: 2700 })],
        legend: ['request', 'async'],
        caption: 'Availability queries hit the inventory cache. Bookings write to the inventory database, which updates the cache asynchronously.',
      },
    },
    {
      id: 'one-db', short: 'One DB or many?', kind: 'case', title: 'Keep reservations and inventory in one database',
      body: [
        'A strict microservice design gives each service its own database. Then "reserve the room" spans the inventory database and the reservation database, and one transaction cannot cover both. If the reservation write fails, you must undo the inventory change yourself.',
        'The book gives two examples of fixes. **Two-phase commit** makes the commit atomic, but the book calls it blocking: a node that has prepared but cannot learn the commit decision, for example because another node failed, can be stuck until that decision is available again. A **saga** runs local transactions and, if a step fails, runs compensating transactions to undo earlier ones, with eventual consistency.',
        'The book judged that complexity not worth it, and keeps both tables in the reservation service\'s one relational database.',
      ],
      facts: ['f24', 'f25'],
      callouts: [
        { kind: 'key-idea', body: 'Putting the tables that must change together in one database lets ACID do the hard work.', facts: ['f24'] },
      ],
      whatChanged: [],
      metrics: [],
      scene: {
        nodes: [
          { id: 'inv', kind: 'service', label: 'Inventory service', x: 2, y: 2, state: 'active' },
          { id: 'res2', kind: 'service', label: 'Reservation service', x: 2, y: 6, state: 'active' },
          { id: 'invdb', kind: 'database', label: 'Inventory DB', x: 7, y: 2, state: 'active' },
          { id: 'resdb', kind: 'database', label: 'Reservation DB', x: 7, y: 6, state: 'failed', badge: 'write failed' },
        ],
        edges: [
          edge('i1', 'inv', 'invdb', 'reserved + 1 (committed)'),
          edge('r1', 'res2', 'resdb', 'insert', { style: 'error' }),
          edge('u1', 'res2', 'inv', 'compensate', { style: 'async' }),
          edge('u2', 'inv', 'invdb', 'reserved - 1', { style: 'async' }),
        ],
        packets: [packet('i1', 'request'), packet('r1', 'error', { delayMs: 900, dropAt: 0.7 }), packet('u1', 'async', { delayMs: 1800 }), packet('u2', 'async', { delayMs: 2700 })],
        legend: ['request', 'error', 'async'],
        caption: 'With a database per service, the inventory update has already committed when the reservation write fails, so the reservation service asks the inventory service to run a compensating update.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Enforce the booking cap',
      body: [
        'Model inventory as one row per hotel, room type and date. Block double clicks with an idempotency key backed by a unique constraint.',
        'Stop the last-room race in the database: optimistic locking (a version check) or a check constraint on an increment of the current count when conflicts are rare, pessimistic locking (`SELECT ... FOR UPDATE`) when contention is heavy. Shard by `hotel_id` and cache availability when traffic grows, but let the database make the final call.',
      ],
      facts: ['f10', 'f12', 'f15', 'f16', 'f17', 'f18', 'f19', 'f20', 'f21', 'f22', 'f23', 'f29'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [guest, gateway, resv, { ...db, state: 'active', badge: 'final check' }],
        edges: [edge('g1', 'guest', 'gw', 'reservation_id'), edge('g2', 'gw', 'resv'), edge('g3', 'resv', 'db', 'reserve if rooms left')],
        packets: [packet('g1', 'request'), packet('g2', 'request', { delayMs: 900 }), packet('g3', 'request', { delayMs: 1800 }), packet('g3', 'response', { reverse: true, delayMs: 2700 }), packet('g1', 'response', { reverse: true, delayMs: 3600 })],
        legend: ['request', 'response'],
        caption: 'The guest\'s request carries an idempotency key, and the database makes the final inventory check before confirming.',
      },
    },
  ],
  wwh: {
    why: [
      'Read-then-write booking lets two concurrent transactions both reserve the last room unless some form of locking stops them.',
      'Users double-click, and client-side guards are not reliable, so the server must reject duplicate submissions.',
    ],
    when: [
      'The book says the same techniques apply to other booking problems, such as flight reservations and movie tickets.',
      'Optimistic locking or a check constraint fits when few bookings compete for the same hotel, room type and date at once; the book points to low reservation QPS.',
    ],
    whenNot: [
      'Avoid optimistic locking and constraints when many guests chase the same hotel, room type and date at once: version conflicts force retries, and constraint failures show "no rooms available" after a room looked free.',
      'Avoid splitting inventory and reservations into separate databases unless you accept a cross-database technique such as the book\'s examples, 2PC or sagas.',
    ],
    how: [
      'Store one inventory row per hotel, room type and date; check reserved + requested against the inventory (or 110% for overbooking).',
      'Issue a unique reservation_id before submit and make it the primary key.',
      'Guard the booking with a conditional version update, a CHECK constraint on an increment of the current count, or SELECT ... FOR UPDATE during the check.',
      'Shard by hotel_id and put an inventory cache in front, rechecking in the database.',
    ],
    tradeoffs: [
      'Pessimistic locks are simple but risk deadlocks and slow, blocked transactions.',
      'Optimistic locks are fast when conflicts are rare but cause retries under contention; constraints turn the same contention into "no rooms available" failures.',
      'An inventory cache cuts database load but can be stale both ways: it can show a room that is gone, or hide one that is free.',
    ],
    facts: ['f2', 'f3', 'f10', 'f12', 'f14', 'f15', 'f16', 'f17', 'f18', 'f19', 'f20', 'f21', 'f22', 'f23', 'f24', 'f25', 'f26'],
  },
  quiz: [
    {
      q: 'A guest double-clicks "Complete my booking". What prevents a second reservation in the book\'s design?',
      options: ['Greying out the button is enough', 'The reservation_id is the primary key, so the repeat insert violates the unique constraint', 'The cache drops the second request'],
      answer: 1,
      explain: 'The reservation_id is issued before submit and is the table\'s primary key, so a second submit with the same id is rejected. Client-side button disabling is not reliable.',
      facts: ['f14', 'f15'],
    },
    {
      q: 'Why does the book consider optimistic locking a good option for hotel reservations?',
      options: ['It never needs retries', 'Reservation QPS is usually not high, so few bookings usually compete for the same rows', 'It locks rows so others wait'],
      answer: 1,
      explain: 'The book points to low reservation QPS. What really matters is contention on the same hotel, room type and date: optimistic locking is fast when such conflicts are rare, but in a burst on one popular hotel many writers fail the version check and must retry.',
      facts: ['f3', 'f19'],
    },
    {
      q: 'The inventory cache says a room is free, but the database says it is gone. What happens?',
      options: ['The room is double-booked', 'The database does the final check, and the guest gets an error that someone just booked it', 'The cache overrides the database'],
      answer: 1,
      explain: 'The database is the source of truth and validates every booking, so a stale "room free" only causes a failed attempt, not a double booking. The opposite case, a stale "sold out", can hide a free room until the cache catches up.',
      facts: ['f22', 'f23'],
    },
  ],
  sources: [
    { id: 'f1', claim: 'In the book\'s scenario, the system is a website for a hotel chain assumed to have 5,000 hotels and 1 million rooms in total; customers pay in full when they reserve and can cancel reservations.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System)' },
    { id: 'f2', claim: 'The scenario allows 10% overbooking, meaning the hotel sells more rooms than it actually has, in anticipation that some customers will cancel.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System)' },
    { id: 'f3', claim: 'The non-functional requirements are high concurrency (during peak season or big events, some popular hotels may have many customers trying to book the same room) and moderate latency (a fast response is ideal, but taking a few seconds to process a reservation is acceptable).', cite: 'SDI2 p.23 (ch23 Hotel Reservation System)' },
    { id: 'f4', claim: 'Assuming 70% of rooms are occupied and an average stay of 3 days, the book estimates about 240,000 reservations per day (rounded up from 233,333) and roughly 3 reservations per second on average, which it calls not high.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System)' },
    { id: 'f5', claim: 'Assuming about 10% of users move on to each next step and no prefetching, Figure 1 estimates roughly 300 QPS for the hotel/room detail page, 30 QPS for the booking page and 3 QPS for reserving rooms.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System), Fig. 1' },
    { id: 'f6', claim: 'The book chooses a relational database because the workload is read-heavy (visitors outnumber people who book by a few orders of magnitude), because ACID guarantees help prevent problems such as double charges and double reservations, and because the hotel, room and room-type data model is clear and stable.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System)' },
    { id: 'f7', claim: 'The high-level design uses microservices behind a public API gateway (rate limiting, authentication, routing by endpoint): a hotel service whose generally static data can be easily cached, a rate service for prices on future dates, a reservation service that takes reservations and tracks room inventory, a payment service, and a hotel management service for staff via internal APIs.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System), Fig. 4' },
    { id: 'f8', claim: 'The reservation status can be pending, paid, refunded, canceled or rejected; the payment service sets it to paid when payment succeeds or rejected when it fails.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System), Fig. 3' },
    { id: 'f9', claim: 'The first, straightforward schema has the guest reserve a specific room_id. That does not fit hotels: a user actually reserves a type of room in a hotel, and room numbers are given at check-in, so the improved API replaces roomID with roomTypeID.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System)' },
    { id: 'f10', claim: 'The room_type_inventory table has one row per hotel_id, room_type_id and date (the composite primary key), with total_inventory (total rooms minus those temporarily taken off, for example for maintenance) and total_reserved; one row per date makes date-range reservations and queries easy.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System), Fig. 6' },
    { id: 'f11', claim: 'Inventory rows are pre-populated for all future dates within 2 years, and a daily scheduled job adds dates as time advances. Assuming 20 room types per hotel, the book estimates 73 million rows, which a single database can store, though replicas across regions or availability zones are suggested for high availability.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System)' },
    { id: 'f12', claim: 'To check availability, the service selects the inventory rows for the date range and checks that total_reserved plus the rooms requested is at most total_inventory for every date; with 10% overbooking the limit becomes 110% of total_inventory.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System)' },
    { id: 'f13', claim: 'If reservation data grows too large for one database, the book suggests archiving reservation history (some can go to cold storage) and sharding by hash(hotel_id), because the most frequent queries choose a hotel first.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System)' },
    { id: 'f14', claim: 'Double booking has two causes: the same user clicking the book button several times, and several users trying to book the same room at the same time. Disabling the submit button on the client prevents double clicks most of the time but is not very reliable, since users can disable JavaScript.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System), Fig. 7' },
    { id: 'f15', claim: 'With an idempotent API, a globally unique reservation_id is generated when the reservation order is created and returned for the customer to review. It is the reservation table\'s primary key, so a second submission with the same id violates the unique constraint; Fig. 10 shows a second insert with reservation_id 121 failing with a unique constraint violation. The idempotency key does not have to be the reservation_id.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System), Figs. 8 and 10' },
    { id: 'f16', claim: 'In the book\'s race example, assuming the isolation level is not serializable, 100 rooms exist and 99 are reserved; two transactions each see 1 room left, transaction 2 still sees total_reserved as 99, so each transaction updates total_reserved to 100 and both commit, so both users book the last room. The fix generally requires some form of locking.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System), Fig. 11' },
    { id: 'f17', claim: 'Pessimistic locking (for example MySQL SELECT ... FOR UPDATE) is run during the room-inventory check and locks the rows it returns, so the second transaction\'s SELECT ... FOR UPDATE waits for the first transaction to finish. It is easy to implement and useful when contention is heavy, but deadlocks may occur when multiple resources are locked, and if a transaction holds its locks too long other transactions cannot access the rows, which can significantly hurt database performance; the book does not recommend it for this system.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System), Fig. 12' },
    { id: 'f18', claim: 'Optimistic locking adds a version column: the application reads the version, writes back version + 1, and a validation check aborts the transaction (so the user retries from the read) if the new version is not exactly one higher. The book says there is no locking from the database point of view; the version logic is up to the application. A version number is generally considered better than a timestamp because server clocks can drift.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System), Fig. 13' },
    { id: 'f19', claim: 'Optimistic locking is usually faster than pessimistic locking, but its performance drops dramatically when concurrency is high, because only one of many concurrent writers succeeds and the rest must retry. The book calls it a good option here since reservation QPS is usually not high.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System)' },
    { id: 'f20', claim: 'A database constraint such as CHECK (total_inventory - total_reserved >= 0) rolls back the second booking of the last room, because total_reserved would become 101. It is easy to implement and works well when contention is minimal, but heavy contention causes many failures, where users see rooms available and then get a "no rooms available" response; constraints are hard to version-control, and not all databases support them.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System), Fig. 14' },
    { id: 'f21', claim: 'For a popular travel site the QPS could be 1,000 times higher. The services are stateless and scale by adding servers, but the database holds the state; sharding by hotel_id spreads the load among 16 shards, and at an assumed 30,000 QPS each shard handles 30,000 / 16 = 1,875 QPS, which the book says is within a single MySQL server\'s capacity.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System), Fig. 15' },
    { id: 'f22', claim: 'Only current and future inventory matters, so the book wants a TTL to expire old data and suggests Redis, whose TTL and LRU eviction help use memory well. The inventory cache can hold keys like hotelID_roomTypeID_{date} with the number of available rooms. Inventory checks outnumber writes by an order of magnitude, so most reads are answered by the cache, but the database remains the source of truth and inventory is rechecked there.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System), Fig. 16' },
    { id: 'f23', claim: 'When a room is booked, the inventory database is updated first and the change reaches the cache asynchronously (from application code or change data capture such as Debezium), so the cache can be stale: it may report an empty room when the database says none is left, or vice versa. This is acceptable as long as the database does the final validation; the user then gets an error saying someone else just booked the last room.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System)' },
    { id: 'f24', claim: 'The book takes a hybrid approach: the reservation service handles both reservation and inventory APIs so both tables live in one relational database and ACID can handle concurrency. With a database per service, one logical operation spans services and cannot use a single transaction, so a failure in one database means rolling back the other.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System), Figs. 17–19' },
    { id: 'f25', claim: 'As high-level examples of industry-proven techniques, the book gives two-phase commit and sagas. Two-phase commit guarantees an atomic commit across nodes, but the book calls it a blocking protocol in which a single node failure blocks progress until the node recovers, and says it is not performant. A saga is a sequence of local transactions, each triggering the next by message, with compensating transactions to undo earlier steps on failure; it relies on eventual consistency. The book judged this extra complexity not worth it here.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System)' },
    { id: 'f26', claim: 'The book says the design and techniques in this chapter also apply to other booking-related problems, such as designing a vacation-rental site, a flight reservation system or a movie ticket booking system.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System)' },
    { id: 'f27', claim: 'Table 3 lists POST /v1/reservations to make a new reservation; its example request includes a reservationID (13422445), which the book says is used as the idempotency key to prevent double booking.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System), Table 3' },
    { id: 'f28', claim: 'In the book\'s availability example, the input is startDate 2021-07-01 and endDate 2021-07-03, and the query selects rows WHERE date BETWEEN startDate AND endDate, so Table 5 returns three rows, one each for 2021-07-01, 2021-07-02 and 2021-07-03.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System), Table 5' },
    { id: 'f29', claim: 'The book\'s reserve-room pseudo-code first selects the inventory rows for the date range and rolls back if total_reserved plus the rooms requested exceeds 110% of total_inventory for any entry; it then runs UPDATE room_type_inventory SET total_reserved = total_reserved + the rooms requested for the date range, and commits.', cite: 'SDI2 p.23 (ch23 Hotel Reservation System)' },
  ],
}

export default lesson
