import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

// The shop, its services and every timing value in the scenes are an illustrative example.
const shop: DNode = { id: 'shop', kind: 'server', label: 'Checkout', sub: 'illustrative', x: 2, y: 4, state: 'active' }
const pay: DNode = { id: 'pay', kind: 'service', label: 'Payments', sub: 'illustrative', x: 9, y: 2, state: 'idle' }
const stock: DNode = { id: 'stock', kind: 'service', label: 'Stock', sub: 'illustrative', x: 9, y: 6, state: 'idle' }
const net: DNode = { id: 'net', kind: 'note', label: 'Network', sub: 'illustrative', x: 6, y: 0, state: 'idle' }

function edge(id: string, from: string, to: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edgeId: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge: edgeId, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 33,
  slug: 'why-distributed-is-hard',
  title: 'Why distributed is hard',
  summary: 'Partial failure, an unreliable network and timeouts: why a missing reply tells you almost nothing.',
  level: 'Intermediate',
  minutes: 12,
  prereqs: ['request-lifecycle', 'latency-throughput', 'idempotency-keys-safe-retries'],
  learn: [
    'Explain what a partial failure is',
    'List why a request can get no reply',
    'Set a timeout on every network call',
    'Pick a timeout from a percentile',
    'Weigh short against long timeouts',
  ],
  steps: [
    {
      id: 'partial', short: 'Some parts break', kind: 'problem', title: 'One part breaks, the rest keep going',
      body: [
        'Picture an illustrative shop. A checkout service calls a payments service and a stock service over the network.',
        'A kernel panic can crash an entire machine. Here, stock can be down while payments works fine. That is a **partial failure**.',
        'Partial failures are unpredictable. A call that touches several machines may work one time and fail the next.',
      ],
      facts: ['f1', 'f2', 'f3'],
      callouts: [{ kind: 'key-idea', body: 'This unpredictability is what makes distributed systems hard to work with.', facts: ['f2'] }],
      whatChanged: [], metrics: [],
      scene: {
        nodes: [shop, { ...pay, state: 'active' }, { ...stock, state: 'failed', badge: 'Down' }],
        edges: [edge('to-pay', 'shop', 'pay', { label: 'charge' }), edge('to-stock', 'shop', 'stock', { label: 'reserve', style: 'error', broken: true })],
        packets: [packet('to-pay', 'request'), packet('to-pay', 'response', { reverse: true, delayMs: 900 }), packet('to-stock', 'request', { dropAt: 0.6 })],
        legend: ['request', 'response', 'error'],
        caption: 'Checkout reaches payments and gets a reply, while its call to the failed stock service is lost.',
      },
    },
    {
      id: 'stop-all', short: 'Stop everything?', kind: 'naive', title: 'Why not stop everything on any fault?',
      body: [
        'A supercomputer often does this. When one node fails, it stops the whole job and restarts from a saved checkpoint. A partial failure becomes a total failure.',
        'A web shop cannot do that. Online services must answer users at any time. With thousands of machines, something is always broken, so "stop on any fault" would mean never running.',
      ],
      facts: ['f3', 'f4', 'f5'],
      callouts: [], whatChanged: ['The whole shop goes offline because one service failed.'], metrics: [],
      scene: {
        nodes: [{ ...shop, state: 'failed', badge: 'Stopped' }, { ...pay, state: 'dimmed' }, { ...stock, state: 'failed' }],
        edges: [],
        packets: [],
        legend: ['request'],
        caption: 'Stopping everything on the first fault takes checkout and payments offline along with stock.',
      },
    },
    {
      id: 'wait-forever', short: 'Just wait for it', kind: 'naive', title: 'The beginner call: send and wait',
      body: [
        'The next idea is to keep the services running and simply wait for each reply.',
        'Some HTTP clients make this easy by accident. A browser `XMLHttpRequest` has a timeout of zero, which means none. Python\'s `requests` library has no timeout by default.',
      ],
      facts: ['f17'],
      callouts: [], whatChanged: ['Checkout calls payments with no timeout.'], metrics: [],
      scene: {
        nodes: [{ ...shop, badge: 'Waiting…' }, net, { ...pay, state: 'active' }],
        edges: [edge('to-pay', 'shop', 'pay', { label: 'charge, no timeout' })],
        packets: [packet('to-pay', 'request')],
        legend: ['request'],
        caption: 'Checkout sends a charge request to payments and waits with no time limit.',
      },
    },
    {
      id: 'no-reply', short: 'Silence', kind: 'break', title: 'No reply, and no way to know why',
      body: [
        'The network makes no promise about when a message arrives, or whether it arrives at all.',
        'So when no reply comes, many things could have happened. The request was lost or is stuck in a queue. Payments crashed, or is paused and will come back. Or payments did the work and the reply was lost or delayed.',
        'Checkout cannot tell these apart. All it knows is that nothing has come back yet.',
      ],
      facts: ['f6', 'f7', 'f8'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [{ ...shop, state: 'slow', badge: 'No reply yet' }, net, { ...pay, badge: '???' }],
        edges: [edge('to-pay', 'shop', 'pay', { label: 'charge', style: 'error', broken: true })],
        packets: [packet('to-pay', 'request', { dropAt: 0.5 })],
        legend: ['request', 'error'],
        caption: 'The charge request disappears on the way, and checkout sees only silence.',
      },
    },
    {
      id: 'lost-reply', short: 'Done, reply lost', kind: 'break', title: 'The work happened, but the reply did not',
      body: [
        'The worst case looks just like the others. Payments charged the card, then the reply was lost on the way back.',
        'Even a TCP acknowledgement does not prove the work was done; the app may have crashed after the packet arrived. A success response from the app itself confirms that the request succeeded.',
        'A call with no timeout may never return at all, and calls that never return leak resources.',
      ],
      facts: ['f7', 'f16', 'f22'],
      callouts: [{ kind: 'warning', body: 'Silence is not the same as "it did not happen". The work may already be done.', facts: ['f7', 'f8'] }],
      whatChanged: ['The card is charged, but checkout does not know.'], metrics: [],
      scene: {
        nodes: [{ ...shop, state: 'slow', badge: 'Still waiting' }, net, { ...pay, state: 'active', badge: 'Charged' }],
        edges: [edge('to-pay', 'shop', 'pay', { label: 'charge' }), edge('reply', 'pay', 'shop', { label: 'ok', style: 'error', broken: true })],
        packets: [packet('to-pay', 'request'), packet('reply', 'response', { delayMs: 900, dropAt: 0.55 })],
        legend: ['request', 'response', 'error'],
        caption: 'Payments receives and handles the charge, and its reply is lost before reaching checkout.',
      },
    },
    {
      id: 'timeout', short: 'Add a timeout', kind: 'technique', title: 'Give up after a set time',
      body: [
        'The usual fix is a **timeout**. After a set time, checkout stops waiting and treats payments as unavailable. Then it returns an error or retries.',
        'A rule of thumb: always set a timeout on a network call. It stops one stuck call from spreading the problem.',
        'A timeout only ends the wait. When it fires, checkout still does not know whether payments got the request.',
      ],
      facts: ['f9', 'f16', 'f18', 'f20'],
      callouts: [], whatChanged: ['+ Timeout on the charge call'],
      metrics: [{ id: 'limit', label: 'Timeout', value: '1 s', illustrative: true, facts: [] }],
      scene: {
        nodes: [{ ...shop, badge: 'Timed out → error or retry' }, net, { ...pay, badge: '???' }],
        edges: [edge('to-pay', 'shop', 'pay', { label: 'charge, 1 s limit', style: 'error', broken: true })],
        packets: [packet('to-pay', 'request', { dropAt: 0.5 })],
        legend: ['request', 'error'],
        caption: 'Checkout gives up after an illustrative one-second limit and decides what to do next.',
      },
    },
    {
      id: 'late-arrival', short: 'Late arrivals', kind: 'technique', title: 'A request can arrive after you give up',
      body: [
        'Delays on these networks have no upper limit. Most of the variation comes from queues, for example at a busy switch or on a server whose CPU cores are all busy.',
        'So a request that checkout already gave up on may still be sitting in a queue. It can still be delivered to payments later.',
      ],
      facts: ['f10', 'f14', 'f15'],
      callouts: [], whatChanged: ['The old request is delivered after the timeout.'], metrics: [],
      scene: {
        nodes: [{ ...shop, badge: 'Gave up' }, { ...net, label: 'Switch queue', state: 'slow' }, { ...pay, state: 'active', badge: 'Got it late' }],
        edges: [edge('to-q', 'shop', 'net', { label: 'queued' }), edge('q-pay', 'net', 'pay', { label: 'delivered late' })],
        packets: [packet('to-q', 'request'), packet('q-pay', 'request', { delayMs: 2200, durationMs: 900 })],
        legend: ['request'],
        caption: 'The request waits in a switch queue and reaches payments long after checkout timed out.',
      },
    },
    {
      id: 'pick-value', short: 'Pick the number', kind: 'technique', title: 'Choose the timeout from a percentile',
      body: [
        'How long should the timeout be? One method starts from the false timeouts you can accept.',
        'To target a 0.1% false-timeout rate, use the 99.9th percentile of payments response times for calls that would eventually return a response.',
      ],
      facts: ['f19'],
      callouts: [], whatChanged: ['The timeout now follows measured response times.'],
      metrics: [
        { id: 'p999', label: 'Payments p99.9', value: '800 ms', illustrative: true, facts: [] },
        { id: 'false', label: 'Target false-timeout rate', value: '0.1%', illustrative: false, facts: ['f19'] },
        { id: 'limit', label: 'Timeout', value: '800 ms', illustrative: true, emphasis: true, facts: [] },
      ],
      scene: {
        nodes: [{ ...shop, badge: 'Timeout = p99.9' }, net, { ...pay, state: 'active' }],
        edges: [edge('to-pay', 'shop', 'pay', { label: 'charge' })],
        packets: [packet('to-pay', 'request'), packet('to-pay', 'response', { reverse: true, delayMs: 900 })],
        legend: ['request', 'response'],
        caption: 'Checkout sets its timeout to the illustrative 99.9th-percentile response time of payments.',
      },
    },
    {
      id: 'too-short', short: 'Short or long?', kind: 'tradeoff', title: 'Too short or too long both hurt',
      body: [
        'A long timeout delays detection and may leave users waiting. A short one notices faults sooner but may call a node dead when it was only briefly slow.',
        'Declaring a node dead too early moves its work onto other nodes. If the system is already overloaded, that can make things worse and even cause a cascading failure.',
        'There is no perfect failure detector. Every timeout is an educated guess.',
      ],
      facts: ['f12', 'f13', 'f21'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [shop, net, { ...pay, state: 'slow', badge: 'Busy, not dead' }, { ...stock, state: 'slow', badge: 'Takes extra load' }],
        edges: [edge('to-pay', 'shop', 'pay', { label: 'too-short timeout', style: 'error', broken: true }), edge('to-stock', 'shop', 'stock', { label: 'shifted work' })],
        packets: [packet('to-pay', 'request', { dropAt: 0.7 }), packet('to-stock', 'request', { count: 3 })],
        legend: ['request', 'error'],
        caption: 'A short timeout wrongly marks busy payments as dead, and the shifted work slows another service.',
      },
    },
    {
      id: 'limping', short: 'Faults are normal', kind: 'case', title: 'Faults are common, and some nodes limp',
      body: [
        'Network faults are not rare. One study of a medium-sized datacenter counted about 12 network faults a month. Half cut off one machine and half cut off a whole rack.',
        'Some nodes are not dead but **limping**. In one case a Gigabit network card dropped to 1 kbit/s because of a driver bug. A limping node can be harder to handle than one that fails cleanly.',
      ],
      facts: ['f11', 'f27'],
      callouts: [], whatChanged: [],
      metrics: [{ id: 'faults', label: 'Network faults', value: '~12 / month', illustrative: false, facts: ['f11'] }],
      scene: {
        nodes: [shop, net, { ...pay, state: 'slow', badge: '1 kbit/s' }, { ...stock, state: 'failed', badge: 'Rack cut off' }],
        edges: [edge('to-pay', 'shop', 'pay', { label: 'very slow' }), edge('to-stock', 'shop', 'stock', { style: 'error', broken: true })],
        packets: [packet('to-pay', 'request', { durationMs: 3000 }), packet('to-stock', 'request', { dropAt: 0.5 })],
        legend: ['request', 'error'],
        caption: 'Payments is limping on a slow link while stock is cut off with its rack.',
      },
    },
    {
      id: 'recap', short: 'Design for it', kind: 'recap', title: 'Expect partial failure and test for it',
      body: [
        'Accept that parts will fail, and build fault tolerance into the software. Put a timeout on every network call and pick its value from measurements.',
        'Decide what happens when a fault hits. On a fairly reliable network, an error message can be a valid answer if the system recovers. Untested fault handling can do arbitrarily bad things, so trigger faults on purpose to see what happens.',
      ],
      facts: ['f18', 'f19', 'f20', 'f23', 'f24', 'f25', 'f26'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [{ ...shop, badge: 'Timeout + plan' }, net, { ...pay, state: 'active' }, { ...stock, state: 'failed', tag: 'fault test' }],
        edges: [edge('to-pay', 'shop', 'pay', { label: 'charge' }), edge('to-stock', 'shop', 'stock', { label: 'times out → error', style: 'error', broken: true })],
        packets: [packet('to-pay', 'request'), packet('to-pay', 'response', { reverse: true, delayMs: 900 }), packet('to-stock', 'request', { dropAt: 0.6 })],
        legend: ['request', 'response', 'error'],
        caption: 'Checkout keeps working: payments answers, and the deliberately failed stock call times out into a planned error.',
      },
    },
  ],
  wwh: {
    why: [
      'Parts of a distributed system fail while others keep working, and the failures are unpredictable.',
      'A missing reply cannot tell you whether the request was lost, the node failed, or the reply was lost.',
    ],
    when: [
      'Whenever one machine talks to another over a network. Even a system of a few nodes will see some part fail sooner or later.',
      'Set a timeout on every network call.',
    ],
    whenNot: ['Stopping everything on a fault fits offline batch jobs, not online services that must stay up.'],
    how: [
      'Put a timeout on each call, then return an error or retry when it fires.',
      'Use the response-time percentile that matches your target false-timeout rate. For a 0.1% target, use p99.9.',
      'Test fault handling by triggering faults on purpose.',
    ],
    tradeoffs: [
      'Long timeouts delay detection. Short ones can mistake slow nodes for dead ones and trigger cascading failures.',
      'A timeout ends the wait but never tells you whether the request was processed.',
    ],
    facts: ['f1', 'f2', 'f3', 'f4', 'f7', 'f8', 'f9', 'f12', 'f13', 'f18', 'f19', 'f20', 'f23', 'f26', 'f28'],
  },
  quiz: [
    {
      q: 'Checkout sent a charge request and got no reply. What can it conclude?',
      options: ['Payments is down', 'The request was lost on the network', 'Only that no reply has arrived yet', 'The card was not charged'],
      answer: 2,
      explain: 'A lost request, a crashed node and a lost reply all look the same to the sender. It only knows the reply has not arrived.',
      facts: ['f7', 'f8'],
    },
    {
      q: 'You are targeting a 0.1% false-timeout rate among calls that would eventually return a response. Which response-time percentile do you use?',
      options: ['At the median response time', 'At the 99.9th-percentile response time', 'At zero, meaning no timeout', 'At ten times the average'],
      answer: 1,
      explain: 'The 99.9th percentile is the cutoff for targeting the slowest 0.1% of calls that would eventually return a response.',
      facts: ['f19'],
    },
    {
      q: 'What is the risk of a very short timeout on an already overloaded system?',
      options: ['Users wait longer for dead nodes', 'Slow nodes are declared dead and their work moves onto others, which can cascade', 'Requests can no longer be lost', 'Nothing; shorter is always safer'],
      answer: 1,
      explain: 'Wrongly declaring nodes dead shifts load onto other nodes and the network, which can make overload worse.',
      facts: ['f12', 'f13'],
    },
  ],
  sources: [
    { id: 'f1', claim: "In a distributed system some parts can break in unpredictable ways while the other parts keep working; this is called a partial failure.", cite: "DDIA p.289" },
    { id: 'f2', claim: "Partial failures are non-deterministic: an action that involves several nodes and the network may sometimes work and sometimes fail, and you may not even know whether it succeeded; this non-determinism is what makes distributed systems hard to work with.", cite: "DDIA p.289" },
    { id: 'f3', claim: "A common way for a supercomputer to handle a failed node is to stop the whole job and restart it from the last checkpoint, which turns a partial failure into a total failure, much like a kernel panic crashes a single machine.", cite: "DDIA p.289" },
    { id: 'f4', claim: "Online internet services must serve users with low latency at any time, so stopping the whole cluster for a repair is not acceptable, unlike offline batch jobs, which can be stopped and restarted with fairly low impact.", cite: "DDIA p.290" },
    { id: 'f5', claim: "In a system with thousands of nodes it is reasonable to assume that something is always broken, so an error-handling strategy of simply giving up would mean the system never works.", cite: "DDIA p.290" },
    { id: 'f6', claim: "In an asynchronous packet network, such as the internet or most datacenter networks, the network does not guarantee when a message will arrive or whether it will arrive at all.", cite: "DDIA p.292" },
    { id: 'f7', claim: "When a request gets no response, the request may have been lost or may still be queued, the remote node may have crashed or paused, or the node may have processed the request while the response was lost or delayed.", cite: "DDIA p.292" },
    { id: 'f8', claim: "The sender cannot tell these cases apart; the only thing it knows is that no response has arrived yet.", cite: "DDIA p.292" },
    { id: 'f9', claim: "The usual way to handle a missing response is a timeout, but when the timeout fires you still do not know whether the remote node received the request.", cite: "DDIA p.293" },
    { id: 'f10', claim: "A request that is still waiting in a queue somewhere may be delivered to the recipient even after the sender has given up on it.", cite: "DDIA p.293" },
    { id: 'f11', claim: "One study of a medium-sized datacenter found about 12 network faults per month; half cut off a single machine and half cut off a whole rack.", cite: "DDIA p.293" },
    { id: 'f12', claim: "A long timeout means a long wait before a node is declared dead, while a short timeout finds faults sooner but is more likely to declare a node dead when it was only briefly slow.", cite: "DDIA p.295" },
    { id: 'f13', claim: "Declaring a node dead too early moves its work onto other nodes and the network; on an already overloaded system this can make things worse and even cause a cascading failure.", cite: "DDIA p.295" },
    { id: 'f14', claim: "Asynchronous networks have unbounded delays: they try to deliver packets quickly, but there is no upper limit on how long a packet may take.", cite: "DDIA p.295" },
    { id: 'f15', claim: "Most of the variation in network packet delay comes from queueing, for example at a busy switch or in the operating system while all CPU cores are busy.", cite: "DDIA p.296" },
    { id: 'f16', claim: "A network call made without a timeout may never return, and calls that never return leak resources; timeouts detect connectivity faults and stop them from spreading between components.", cite: "UDS p.271" },
    { id: 'f17', claim: "Some HTTP clients have no timeout by default: the XMLHttpRequest default of zero means no timeout, and Python's requests library defaults to an infinite timeout.", cite: "UDS p.272" },
    { id: 'f18', claim: "As a rule of thumb, always set a timeout when making a network call.", cite: "UDS p.272" },
    { id: 'f19', claim: "A timeout can be based on a target false-timeout rate. To target 0.1% among requests that would eventually return a response, use the downstream service's 99.9th-percentile response time.", cite: "UDS p.273" },
    { id: 'f20', claim: "When the timeout fires, the client treats the server as unavailable and either returns an error or retries the request.", cite: "UDS p.79" },
    { id: 'f21', claim: "If the timeout is too short the client may wrongly decide the server is unavailable, and if it is too long the client wastes time waiting; the best the client can do is an educated guess, and it is not possible to build a perfect failure detector.", cite: "UDS p.79" },
    { id: 'f22', claim: "Even when TCP confirms a packet was delivered, the application may have crashed before handling it; only a positive response from the application itself shows the request succeeded.", cite: "DDIA p.295" },
    { id: 'f23', claim: "To make distributed systems work, we must accept partial failure and build fault tolerance into the software, building a reliable system from unreliable parts.", cite: "DDIA p.290" },
    { id: 'f24', claim: "If the handling of network faults is not defined and tested, arbitrarily bad things can happen, such as a cluster that stays deadlocked after the network recovers.", cite: "DDIA p.294" },
    { id: 'f25', claim: "Handling a network fault does not always mean tolerating it; on a fairly reliable network, showing users an error message during the problem can be a valid choice, as long as the system recovers.", cite: "DDIA p.294" },
    { id: 'f26', claim: "It can make sense to trigger network problems deliberately to test how the system responds.", cite: "DDIA p.294" },
    { id: 'f27', claim: "A node can be degraded rather than dead, for example a Gigabit network interface dropping to 1 kbit/s because of a driver bug, and such a limping node can be harder to handle than one that failed cleanly.", cite: "DDIA p.324" },
    { id: 'f28', claim: "Even a small system of only a few nodes needs to plan for partial failure, because sooner or later some part will become faulty.", cite: "DDIA p.290" },
  ],
}

export default lesson
