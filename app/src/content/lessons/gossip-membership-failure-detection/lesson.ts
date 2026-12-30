import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

function node(id: string, kind: DNode['kind'], label: string, x: number, y: number, options: Partial<DNode> = {}): DNode {
  return { id, kind, label, x, y, state: 'idle', ...options }
}

function edge(id: string, from: string, to: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edgeId: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge: edgeId, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const s0 = (o: Partial<DNode> = {}) => node('s0', 'server', 's0', 2, 2, o)
const s1 = (o: Partial<DNode> = {}) => node('s1', 'server', 's1', 10, 2, o)
const s2 = (o: Partial<DNode> = {}) => node('s2', 'server', 's2', 10, 7, o)
const s3 = (o: Partial<DNode> = {}) => node('s3', 'server', 's3', 2, 7, o)
const s4 = (o: Partial<DNode> = {}) => node('s4', 'server', 's4', 6, 4.5, o)

const lesson: Lesson = {
  num: 40,
  slug: 'gossip-membership-failure-detection',
  title: 'Gossip, membership & failure detection (heartbeats, phi-accrual)',
  summary: 'Servers in a cluster need to agree on who is alive. Heartbeats, gossip and adaptive timeouts make that guess cheap and less error-prone.',
  level: 'Advanced',
  minutes: 13,
  prereqs: ['why-distributed-is-hard', 'dynamo-repair'],
  learn: [
    'Explain why no failure detector is perfect',
    'Detect failures with heartbeats and pings',
    'Spread membership news with gossip',
    'Require more than one witness before marking a node down',
    'Adapt timeouts with a phi-accrual detector',
  ],
  steps: [
    {
      id: 'silence', short: 'Silence is ambiguous', kind: 'problem', title: 'No reply: slow, crashed, or lost?',
      body: [
        'Server s0 sends a request to s2 and hears nothing back. Maybe s2 crashed. Maybe it is just very slow. Maybe the network lost the message.',
        'From s0’s side, all three look the same. Some parts of a distributed system can break while the rest keeps working, so s0 has to guess.',
      ],
      facts: ['f1', 'f24'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [s0({ state: 'active', badge: 'waiting…' }), s2({ state: 'slow', badge: 'crashed? slow?' })],
        edges: [edge('ask', 's0', 's2', { label: 'request' })],
        packets: [packet('ask', 'request', { dropAt: 0.6 })],
        legend: ['request'],
        caption: 'No reply comes back from s2, and s0 cannot tell why.',
      },
    },
    {
      id: 'fixed-timeout', short: 'Pick a timeout', kind: 'naive', title: 'First idea: one fixed timeout',
      body: [
        'The simple fix is a timeout. If no reply comes within it, s0 treats s2 as unavailable and returns an error or retries.',
        'But how long should it wait? Too long, and s0 wastes time on a node that will never answer. Too short, and it calls a healthy node dead.',
      ],
      facts: ['f2', 'f3'],
      callouts: [{ kind: 'key-idea', body: 'Because of this trade-off, a perfect failure detector cannot be built. You can only make better guesses.', facts: ['f3'] }],
      whatChanged: ['+ Fixed timeout on s0'], metrics: [],
      scene: {
        nodes: [s0({ state: 'active', badge: 'timeout fired' }), s2({ state: 'failed', badge: 'marked down' })],
        edges: [edge('ask', 's0', 's2', { label: 'no reply in time', style: 'error', broken: true })],
        packets: [packet('ask', 'request', { dropAt: 0.6 })],
        legend: ['request', 'error'],
        caption: 'The timeout fires and s0 marks s2 as down.',
      },
    },
    {
      id: 'false-dead', short: 'Wrongly declared dead', kind: 'break', title: 'A short timeout can mark healthy nodes down',
      body: [
        'Say s2 was only slow because of a load spike. A short timeout declares it dead anyway.',
        'Its work moves to the other servers, which adds load to them. If they are already busy, they slow down too, and get declared dead in turn. In the extreme, the whole cluster declares itself dead.',
      ],
      facts: ['f4', 'f5'],
      callouts: [{ kind: 'warning', title: 'Cascading failure', body: 'Declaring nodes dead too early can turn a slowdown into an outage.', facts: ['f5'] }],
      whatChanged: ['s2’s work moves to s1 and s3.'], metrics: [],
      scene: {
        nodes: [s0({ state: 'active' }), s1({ state: 'slow', badge: 'extra load' }), s2({ state: 'failed', badge: 'only slow' }), s3({ state: 'slow', badge: 'extra load' })],
        edges: [
          edge('move1', 's2', 's1', { label: 'work moved', style: 'async' }),
          edge('move3', 's2', 's3', { label: 'work moved', style: 'async' }),
        ],
        packets: [packet('move1', 'async', { count: 2 }), packet('move3', 'async', { count: 2 })],
        legend: ['async'],
        caption: 'After s2 is wrongly marked dead, its work moves to s1 and s3, which start to slow down.',
      },
    },
    {
      id: 'heartbeats', short: 'Heartbeats', kind: 'technique', title: 'Heartbeats: check before you need the node',
      body: [
        'A process does not have to wait for a request to fail. It can keep track of which processes are up ahead of time. A **heartbeat** is a message a process sends at regular intervals. If none arrives within a set time, the receiver treats the sender as unavailable. When heartbeats resume, it is available again.',
        'A **ping** works the other way round: the checker asks and waits for a reply, and keeps asking after a timeout so it notices recovery.',
        'These suit processes that talk often and must react fast when one disappears.',
      ],
      facts: ['f25', 'f6', 'f7', 'f8'],
      callouts: [], whatChanged: ['+ Periodic heartbeats'], metrics: [],
      scene: {
        nodes: [s0({ state: 'active', badge: 's2: alive' }), s2({ state: 'active' })],
        edges: [edge('hb', 's2', 's0', { label: 'heartbeat', style: 'async' })],
        packets: [packet('hb', 'async', { count: 3, durationMs: 700 })],
        legend: ['async'],
        caption: 's2 sends regular heartbeats to s0, and s0 keeps it marked alive.',
      },
    },
    {
      id: 'all-to-all', short: 'Everyone to everyone', kind: 'break', title: 'Every node heartbeating every node does not scale',
      body: [
        'In a cluster, every server wants to know about every other server. The direct way is all-to-all: each node sends heartbeats to all the others.',
        'That is simple, but inefficient when there are many servers. A related broadcast scheme, where each process resends a message to the whole group, needs N² messages for N processes.',
        'One node’s view is also not enough. Usually you want at least two independent sources before marking a server down.',
      ],
      facts: ['f9', 'f10', 'f14'],
      callouts: [], whatChanged: ['Every pair of servers is connected.'], metrics: [],
      scene: {
        nodes: [s0(), s1(), s2(), s3(), s4()],
        edges: [
          edge('a01', 's0', 's1', { style: 'async', bidirectional: true }),
          edge('a02', 's0', 's2', { style: 'async', bidirectional: true }),
          edge('a03', 's0', 's3', { style: 'async', bidirectional: true }),
          edge('a04', 's0', 's4', { style: 'async', bidirectional: true }),
          edge('a12', 's1', 's2', { style: 'async', bidirectional: true }),
          edge('a13', 's1', 's3', { style: 'async', bidirectional: true }),
          edge('a14', 's1', 's4', { style: 'async', bidirectional: true }),
          edge('a23', 's2', 's3', { style: 'async', bidirectional: true }),
          edge('a24', 's2', 's4', { style: 'async', bidirectional: true }),
          edge('a34', 's3', 's4', { style: 'async', bidirectional: true }),
        ],
        packets: [packet('a01', 'async'), packet('a12', 'async'), packet('a23', 'async'), packet('a34', 'async'), packet('a04', 'async'), packet('a13', 'async', { delayMs: 400 }), packet('a02', 'async', { delayMs: 400 })],
        legend: ['async'],
        caption: 'Illustrative example: five servers exchange heartbeats, with a link between every pair.',
      },
    },
    {
      id: 'gossip', short: 'Gossip', kind: 'technique', title: 'Gossip: tell a few random peers',
      body: [
        'With **gossip**, each node keeps a **membership list**: every member’s ID and its heartbeat counter. Each node bumps its own counter regularly and sends heartbeat information to a few random nodes. Those nodes pass it on.',
        'When a node receives heartbeat information, it updates its membership list with the latest counters. News spreads like a rumor in an office: at each round people pair off at random, so the number who have heard it roughly doubles.',
      ],
      facts: ['f11', 'f12', 'f17'],
      callouts: [{ kind: 'good-to-know', body: 'Gossip is probabilistic, so it does not guarantee every node gets the message. Tuning its parameters can make a miss very unlikely.', facts: ['f15'] }],
      whatChanged: ['+ Membership list on every node', '+ Random peer exchange'], metrics: [],
      scene: {
        nodes: [s0({ state: 'active', badge: 'list: s0..s4' }), s1(), s2(), s3(), s4({ state: 'active' })],
        edges: [
          edge('g04', 's0', 's4', { label: 'heartbeat updates', style: 'async' }),
          edge('g41', 's4', 's1', { label: 'pass on', style: 'async' }),
          edge('g43', 's4', 's3', { label: 'pass on', style: 'async' }),
          edge('g12', 's1', 's2', { style: 'async' }),
        ],
        packets: [packet('g04', 'async'), packet('g41', 'async', { delayMs: 900 }), packet('g43', 'async', { delayMs: 900 }), packet('g12', 'async', { delayMs: 1800 })],
        legend: ['async'],
        caption: 'In this example, s0 sends heartbeat information to s4. It reaches s1 and s3 next, then s1 passes it to s2.',
      },
    },
    {
      id: 'mark-down', short: 'Confirm, mark down', kind: 'technique', title: 'A stuck counter, confirmed by others',
      body: [
        'If a member’s heartbeat counter has not gone up for longer than a set period, it is considered offline.',
        'In SDI1’s example, s0 notices s2’s counter has been stuck for a long time. It gossips that to random nodes. Once others confirm it, s2 is marked down and the news spreads.',
        'That gives the cluster more than one witness, without every node talking to every other node.',
      ],
      facts: ['f9', 'f12', 'f13'],
      callouts: [], whatChanged: ['s2 is marked down across the cluster.'],
      metrics: [
        { id: 's2-counter', label: 's2 heartbeat counter', value: '42 (stuck)', illustrative: true, facts: [] },
      ],
      scene: {
        nodes: [s0({ state: 'active', badge: 's2 stuck at 42' }), s1({ badge: 'agrees' }), s2({ state: 'failed', badge: 'down' }), s3({ badge: 'agrees' }), s4({ state: 'active', badge: 'agrees' })],
        edges: [
          edge('n04', 's0', 's4', { label: 's2 stale?', style: 'async' }),
          edge('n01', 's0', 's1', { label: 's2 stale?', style: 'async' }),
          edge('n43', 's4', 's3', { label: 's2 is down', style: 'async' }),
        ],
        packets: [packet('n04', 'async'), packet('n01', 'async'), packet('n43', 'async', { delayMs: 1000 })],
        legend: ['async'],
        caption: 's0 tells other nodes that s2’s counter is stuck; they agree, and s2 is marked down. The counter value 42 is illustrative.',
      },
    },
    {
      id: 'phi', short: 'Phi-accrual', kind: 'technique', title: 'Adaptive timeouts: phi-accrual',
      body: [
        'How long is “stuck for too long”? On an asynchronous network, delays have no guaranteed upper bound. To pick a fixed timeout, measure round-trip times and decide how much detection delay and false alarms the application can tolerate.',
        'A better option is to keep measuring. The system tracks recent response times and how much they vary (jitter), and adjusts the timeout automatically. A **Phi Accrual failure detector** does this. Akka and Cassandra use one.',
      ],
      facts: ['f18', 'f19', 'f20'],
      callouts: [{ kind: 'key-idea', body: 'The timeout follows the response times the system actually observes, instead of a number fixed in advance.', facts: ['f19'] }],
      whatChanged: ['+ Timeout tuned from observed response times'],
      metrics: [
        { id: 'base', label: 'Typical gap', value: '1 s', illustrative: true, facts: [] },
        { id: 'jitter', label: 'Observed jitter', value: '±0.3 s', illustrative: true, facts: [] },
      ],
      scene: {
        nodes: [s0({ state: 'active', badge: 'tracks gaps + jitter' }), s2({ state: 'slow', badge: 'late, not yet suspected' })],
        edges: [edge('hb', 's2', 's0', { label: 'heartbeats (uneven gaps)', style: 'async' })],
        packets: [packet('hb', 'async'), packet('hb', 'async', { delayMs: 700 }), packet('hb', 'async', { delayMs: 1900 })],
        legend: ['async'],
        caption: 's0 records how uneven s2’s heartbeat gaps are and adjusts how long it waits. The timing numbers are illustrative.',
      },
    },
    {
      id: 'presence', short: 'Case: chat presence', kind: 'case', title: 'Case: online status in a chat app',
      body: [
        'Chat apps face the same question for users. Marking someone offline on every disconnect makes their status flicker, because users often disconnect and reconnect within a short time, for example in a tunnel.',
        'SDI1 uses heartbeats instead. The client sends one every 5 seconds. The user stays online as long as a heartbeat arrives within x = 30 seconds. The book says it chose 30 arbitrarily to show the idea.',
      ],
      facts: ['f21', 'f22', 'f23'],
      callouts: [], whatChanged: ['+ Presence server tracking client heartbeats'],
      metrics: [
        { id: 'interval', label: 'Heartbeat interval', value: '5 s', illustrative: false, facts: ['f22'] },
        { id: 'x', label: 'Offline after (x)', value: '30 s', illustrative: false, facts: ['f22'] },
      ],
      scene: {
        nodes: [node('phone', 'mobile', 'Chat app', 2, 4, { state: 'active', badge: 'in a tunnel' }), node('presence', 'server', 'Presence server', 9, 4, { state: 'active', badge: 'still online' })],
        edges: [edge('hb', 'phone', 'presence', { label: 'heartbeat', style: 'async' })],
        packets: [packet('hb', 'async'), packet('hb', 'async', { delayMs: 1200, dropAt: 0.5 }), packet('hb', 'async', { delayMs: 2400 })],
        legend: ['async'],
        caption: 'Illustrative example: the phone misses one heartbeat, then sends another before the timeout, so the user stays online.',
      },
    },
    {
      id: 'tradeoff', short: 'Speed vs. mistakes', kind: 'tradeoff', title: 'Every detector trades speed for false alarms',
      body: [
        'A tighter timeout notices real crashes sooner, but it also produces more false alarms on slow nodes. A looser one is calmer but leaves users waiting on dead nodes.',
        'Sending updates to a random subset reduces the message count and makes delivery probabilistic. Periodic event gossip can delay delivery. Heartbeats are especially useful when processes talk often and need to react quickly to a failure.',
      ],
      facts: ['f4', 'f8', 'f15', 'f18', 'f26'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [
          node('fast', 'note', 'Short timeout', 3, 3, { sub: 'fast detection, more false alarms' }),
          node('slow', 'note', 'Long timeout', 9, 3, { sub: 'fewer false alarms, slow detection' }),
          node('gossip', 'note', 'Gossip', 6, 7, { sub: 'cheap, but probabilistic' }),
        ],
        edges: [], packets: [], legend: [],
        caption: 'The two ends of the timeout trade-off, plus the trade-off that gossip makes.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Guess well, confirm, and spread the news',
      body: [
        'No detector is perfect, because silence is ambiguous. **Heartbeats** check liveness ahead of time. **Gossip** spreads membership updates with fewer messages. In SDI1’s example, other nodes confirm the stalled counter before the member is marked down. **Phi-accrual** sets the timeout from what the network is actually doing.',
      ],
      facts: ['f1', 'f3', 'f6', 'f9', 'f11', 'f13', 'f15', 'f19', 'f25'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [s0({ state: 'active' }), s1(), s2({ state: 'failed', badge: 'down' }), s3(), s4({ state: 'active' })],
        edges: [
          edge('g04', 's0', 's4', { style: 'async' }),
          edge('g41', 's4', 's1', { style: 'async' }),
          edge('g43', 's4', 's3', { style: 'async' }),
        ],
        packets: [packet('g04', 'async'), packet('g41', 'async', { delayMs: 900 }), packet('g43', 'async', { delayMs: 900 })],
        legend: ['async'],
        caption: 'The live servers keep exchanging membership updates after s2 is marked down.',
      },
    },
  ],
  wwh: {
    why: [
      'A missing reply could mean a crash, a slow node, or a lost message, so a system has to guess which nodes are alive.',
      'Guessing wrong in either direction costs something: waiting on dead nodes, or moving work off healthy ones.',
    ],
    when: [
      'Use heartbeats or pings when processes interact often and must react quickly when one is unreachable.',
      'Use gossip when many processes need membership news and all-to-all messages would not scale.',
    ],
    whenNot: [
      'If nothing needs to react quickly, detecting failures when you next communicate can be good enough.',
    ],
    how: [
      'Each node keeps a membership list with heartbeat counters, increments its own counter, and sends heartbeat information to random peers.',
      'Treat a member as offline when its counter stops rising for a set period, and mark it down once other nodes confirm.',
      'Instead of a fixed timeout, measure response times and jitter and adapt the timeout, as a phi-accrual detector does.',
    ],
    tradeoffs: [
      'Short timeouts detect faster but declare more healthy nodes dead; long timeouts make users wait.',
      'Premature failure declarations shift load and can cascade.',
      'Gossip is cheap but probabilistic.',
    ],
    facts: ['f1', 'f3', 'f4', 'f5', 'f8', 'f9', 'f10', 'f11', 'f12', 'f13', 'f15', 'f16', 'f19'],
  },
  quiz: [
    {
      q: 'A server gets no reply before its timeout fires. What does it actually know?',
      options: [
        'The other server has crashed',
        'The network dropped the message',
        'Only that no reply came in time; the server may be slow, crashed, or unreachable',
      ],
      answer: 2,
      explain: 'A slow server, a crashed server and a lost message all look the same from outside, so a timeout is only a guess.',
      facts: ['f1', 'f3'],
    },
    {
      q: 'Why do large clusters use gossip instead of all-to-all heartbeats?',
      options: [
        'Gossip guarantees that every node receives every update',
        'All-to-all becomes inefficient with many servers, while gossip only sends to random peers',
        'Gossip removes the need for heartbeat counters',
      ],
      answer: 1,
      explain: 'All-to-all is inefficient when there are many servers. Gossip sends each message to a random subset, which scales, though it is probabilistic.',
      facts: ['f10', 'f15', 'f16'],
    },
    {
      q: 'What does a phi-accrual failure detector do differently from a fixed timeout?',
      options: [
        'It adjusts the timeout based on measured response times and their jitter',
        'It waits forever so it never declares a healthy node dead',
        'It asks every node in the cluster to vote on each request',
      ],
      answer: 0,
      explain: 'It keeps measuring response times and their variability and adapts the timeout automatically.',
      facts: ['f19'],
    },
  ],
  sources: [
    { id: 'f1', claim: "When a request gets no response, the client cannot tell whether the server is very slow, has crashed, or the message was lost in the network.", cite: "UDS p.79" },
    { id: 'f2', claim: "A client can set a timeout; when it fires, the client treats the server as unavailable and throws an error or retries.", cite: "UDS p.79" },
    { id: 'f3', claim: "If the timeout is too short the client may wrongly decide the server is unavailable; if it is too long the client wastes time waiting; so a perfect failure detector cannot be built.", cite: "UDS p.79" },
    { id: 'f4', claim: "A long timeout means a long wait before a node is declared dead; a short timeout detects faults faster but more often declares a node dead when it only had a temporary slowdown, such as a load spike.", cite: "DDIA p.295" },
    { id: 'f5', claim: "Declaring a node dead too early moves its responsibilities to other nodes, adding load; under high load this can make things worse and even cause a cascading failure in which nodes declare each other dead.", cite: "DDIA p.295" },
    { id: 'f6', claim: "A heartbeat is a message a process sends to another at regular intervals; if none arrives within a set time, the receiver times out and treats the sender as unavailable, and treats it as available again once heartbeats resume.", cite: "UDS p.80" },
    { id: 'f7', claim: "A ping is a periodic request to check whether another process is still available; the sender keeps pinging after a timeout so it can notice when the process comes back.", cite: "UDS p.80" },
    { id: 'f8', claim: "Pings and heartbeats suit processes that interact often and need to act as soon as one becomes unreachable; otherwise detecting failures at communication time can be good enough.", cite: "UDS p.80" },
    { id: 'f9', claim: "It is not enough to believe a server is down because one other server says so; usually at least two independent sources are required to mark it down.", cite: "SDI1 p.99" },
    { id: 'f10', claim: "All-to-all multicasting of heartbeats is straightforward but inefficient when there are many servers.", cite: "SDI1 p.99" },
    { id: 'f11', claim: "In SDI1's gossip protocol, each node keeps a membership list of member IDs and heartbeat counters, increments its own counter periodically, and sends heartbeats to a set of random nodes, which pass them on to others.", cite: "SDI1 p.100" },
    { id: 'f12', claim: "When a node receives heartbeats it updates its membership list; a member whose heartbeat counter has not increased for longer than a set period is considered offline.", cite: "SDI1 p.100" },
    { id: 'f13', claim: "In SDI1's example, node s0 notices that s2's heartbeat counter has not increased for a long time and gossips s2's info to random nodes; once other nodes confirm it, s2 is marked down and that news spreads to other nodes.", cite: "SDI1 p.101" },
    { id: 'f14', claim: "Eager reliable broadcast, where each process retransmits a message to the whole group, needs N² messages for a group of N processes.", cite: "UDS p.115" },
    { id: 'f15', claim: "A gossip broadcast protocol retransmits a message only to a random subset of processes; it is probabilistic, so delivery to every process is not guaranteed, but the chance of a miss can be made negligible by tuning its parameters.", cite: "UDS p.115" },
    { id: 'f16', claim: "Gossip protocols are particularly useful for broadcasting to a large number of processes, where a deterministic protocol would not scale.", cite: "UDS p.115" },
    { id: 'f17', claim: "In the one-peer gossip variant, each machine periodically picks one random peer and shares its rumors. In the office analogy, the number of people who have heard the rumor roughly doubles per round when exchanges reach new people.", cite: "Wikipedia: Gossip protocol" },
    { id: 'f18', claim: "Without bounded network delays, timeouts can only be chosen experimentally by measuring round-trip time distributions, trading failure-detection delay against the risk of premature timeouts.", cite: "DDIA pp.295–298" },
    { id: 'f19', claim: "Instead of a fixed timeout, a system can continually measure response times and their variability (jitter) and adjust timeouts automatically; a Phi Accrual failure detector does this and is used, for example, in Akka and Cassandra.", cite: "DDIA p.298" },
    { id: 'f20', claim: "The Phi Accrual failure detector was described by Hayashibara, Défago, Yared and Katayama in a 2004 JAIST technical report.", cite: "DDIA p.327" },
    { id: 'f21', claim: "In SDI1's chat presence design, an online client sends a heartbeat to the presence servers periodically, and the user is online only while heartbeats keep arriving within x seconds.", cite: "SDI1 p.195" },
    { id: 'f22', claim: "SDI1's example sends a heartbeat every 5 seconds and uses x = 30 seconds, a number it says was chosen arbitrarily to show the logic.", cite: "SDI1 p.195" },
    { id: 'f23', claim: "Marking a user offline on every disconnect makes the presence indicator flicker, because users often drop and reconnect quickly, for example while going through a tunnel.", cite: "SDI1 p.195" },
    { id: 'f24', claim: "In a partial failure, some parts of a distributed system are broken in unpredictable ways while other parts keep working.", cite: "DDIA p.289" },
    { id: 'f25', claim: "A process does not have to wait until it sends a message to learn that a destination is unreachable; it can proactively keep a list of available processes using pings or heartbeats.", cite: "UDS p.79" },
    { id: 'f26', claim: "In event dissemination gossip, the gossip happens periodically rather than being triggered by events, so there can be high latency between an event and its delivery.", cite: "Wikipedia: Gossip protocol" },
  ],
}

export default lesson
