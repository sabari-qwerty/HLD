import type { DEdge, DNode, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

const client: DNode = { id: 'client', kind: 'client', label: 'App server', x: 1, y: 1, state: 'active' }

function node(n: number, x: number, sub: string, extra: Partial<DNode> = {}): DNode {
  return { id: `n${n}`, kind: 'shard', label: `Node ${n}`, sub, x, y: 5, state: 'idle', ...extra }
}

function edge(from: string, to: string, label: string, options: Partial<DEdge> = {}): DEdge {
  return { id: label, from, to, label, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edge: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

// Figure 6-6 layout (DDIA p.225): 20 partitions on 4 nodes, then node 4 joins.
const before = [
  node(0, 1, 'p0 p4 p8 p12 p16'),
  node(1, 4, 'p1 p5 p9 p13 p17'),
  node(2, 7, 'p2 p6 p10 p14 p18'),
  node(3, 10, 'p3 p7 p11 p15 p19'),
]
const after = [
  node(0, 1, 'p0 p8 p12 p16'),
  node(1, 3.5, 'p1 p5 p13 p17'),
  node(2, 6, 'p2 p6 p10 p18'),
  node(3, 8.5, 'p3 p7 p11 p15'),
  node(4, 11, 'p4 p9 p14 p19', { state: 'new' }),
]

const lesson: Lesson = {
  num: 46,
  slug: 'rebalancing-request-routing',
  title: 'Rebalancing & request routing',
  summary: 'Add a node to a sharded database without moving most of the data, and make sure every request still finds the node that owns its key.',
  level: 'Intermediate',
  minutes: 12,
  prereqs: ['sharding', 'consistent-hashing'],
  learn: [
    'Say why hash mod N rebalances badly',
    'Move whole partitions, not single keys',
    'Pick fixed or dynamic partitioning',
    'Weigh automatic vs manual rebalancing',
    'Route a request to the owning node',
  ],
  steps: [
    {
      id: 'cluster-grows', short: 'The cluster grows', kind: 'problem', title: 'Sooner or later, data has to move',
      body: [
        'Your sharded database runs on four nodes. Traffic grows and needs more CPU. The data grows and needs more disk and RAM. Or a machine dies and others must take over its work. A single partition can also become too hot or too big.',
        'Each case means moving data from one node to another. That is called **rebalancing**. It should end with a fair share of load per node, keep serving reads and writes while it runs, and move no more data than it must.',
      ],
      facts: ['f1', 'f2', 'f10', 'f28'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [client, ...before.map((n) => ({ ...n, sub: undefined, state: 'active' as const, badge: 'Busy' })), { id: 'new', kind: 'shard', label: 'Node 4', sub: 'empty', x: 11, y: 1, state: 'new', tag: 'joining' }],
        edges: [edge('client', 'n0', 'reads + writes')],
        packets: [packet('reads + writes', 'request', { count: 3 })],
        legend: ['request'],
        caption: 'Four busy nodes serve traffic while a fifth, empty node waits to join.',
      },
    },
    {
      id: 'hash-mod-n', short: 'Try hash mod N', kind: 'naive', title: 'First try: node = hash(key) mod N',
      body: [
        'A beginner picks a node by taking the key\'s hash modulo the number of nodes. With 10 nodes, `hash mod 10` gives a number from 0 to 9. It looks neat.',
        'Take a key whose hash is 123456. With 10 nodes it lives on node 6.',
      ],
      facts: ['f3', 'f4'],
      callouts: [], whatChanged: ['+ Rule: node = hash(key) mod N'],
      metrics: [{ id: 'node', label: '123456 mod 10', value: 'node 6', illustrative: false, facts: ['f4'] }],
      scene: {
        nodes: [{ ...client, badge: 'hash = 123456' }, { id: 'n6', kind: 'shard', label: 'Node 6', sub: 'of 10', x: 6, y: 5, state: 'active', badge: '123456 mod 10 = 6' }],
        edges: [edge('client', 'n6', 'key → node 6')],
        packets: [packet('key → node 6', 'request')],
        legend: ['request'],
        caption: 'The key with hash 123456 goes to node 6 when there are 10 nodes.',
      },
    },
    {
      id: 'everything-moves', short: 'Most keys move', kind: 'break', title: 'Change N and most keys change node',
      body: [
        'Add an 11th node. Now 123456 mod 11 = 3, so the key must move to node 3. Add a 12th and it moves again, to node 0.',
        'This happens to most keys, not just this one. Moving data uses network bandwidth and other resources, so rebalancing this way is far too expensive. For comparison, when adding a partition, the ideal is to move only about K/N keys, where K is the number of keys and N is the number of partitions.',
      ],
      facts: ['f3', 'f4', 'f14'],
      callouts: [{ kind: 'anti-pattern', body: 'Plain `hash mod N` ties every key to the node count. Changing the node count typically moves most keys to different nodes.', facts: ['f3'] }],
      whatChanged: ['N changes from 10 to 11 to 12'],
      metrics: [
        { id: 'n10', label: 'N = 10', value: 'node 6', illustrative: false, facts: ['f4'] },
        { id: 'n11', label: 'N = 11', value: 'node 3', illustrative: false, facts: ['f4'] },
        { id: 'n12', label: 'N = 12', value: 'node 0', illustrative: false, facts: ['f4'], emphasis: true },
      ],
      scene: {
        nodes: [
          { id: 'n6', kind: 'shard', label: 'Node 6', sub: 'N = 10', x: 2, y: 5, state: 'dimmed' },
          { id: 'n3', kind: 'shard', label: 'Node 3', sub: 'N = 11', x: 6, y: 5, state: 'failed', badge: 'moved' },
          { id: 'n0', kind: 'shard', label: 'Node 0', sub: 'N = 12', x: 10, y: 5, state: 'failed', badge: 'moved again' },
        ],
        edges: [edge('n6', 'n3', 'move 1', { style: 'error' }), edge('n3', 'n0', 'move 2', { style: 'error' })],
        packets: [packet('move 1', 'error'), packet('move 2', 'error', { delayMs: 900 })],
        legend: ['error'],
        caption: 'The same key hops from node 6 to node 3 to node 0 as the cluster grows from 10 to 12 nodes.',
      },
    },
    {
      id: 'many-partitions', short: 'Many partitions', kind: 'technique', title: 'Fix: make many more partitions than nodes',
      body: [
        'Split the keys into a fixed number of partitions up front, many more than you have nodes. Each node holds several. The book\'s example runs 1,000 partitions on 10 nodes, about 100 each.',
        'The key-to-partition rule never changes. Only the list of which node holds which partition changes.',
      ],
      facts: ['f5', 'f7', 'f10'],
      callouts: [{ kind: 'key-idea', body: 'Separate two maps: key → partition (fixed) and partition → node (can change).', facts: ['f7'] }],
      whatChanged: ['+ 20 fixed partitions, 5 per node'],
      metrics: [{ id: 'parts', label: 'Partitions', value: '20 on 4 nodes', illustrative: false, facts: ['f10'] }],
      scene: {
        nodes: [client, ...before],
        edges: [edge('client', 'n1', 'key → p9 → Node 1')],
        packets: [packet('key → p9 → Node 1', 'request')],
        legend: ['request'],
        caption: 'Twenty partitions, p0 to p19, are spread five per node across four nodes, as in DDIA Figure 6-6.',
      },
    },
    {
      id: 'steal-partitions', short: 'New node steals', kind: 'technique', title: 'A new node takes over some partitions',
      body: [
        'Node 4 joins. It takes one partition from each existing node: p4, p9, p14 and p19. The other 16 partitions stay where they are.',
        'Copying takes time, so the old assignment keeps serving reads and writes until each transfer finishes. If a node leaves, the same happens in reverse.',
      ],
      facts: ['f6', 'f8', 'f10'],
      callouts: [], whatChanged: ['+ Node 4 with p4, p9, p14, p19'],
      metrics: [{ id: 'moved', label: 'Partitions moved', value: '4 of 20', illustrative: false, facts: ['f10'] }],
      scene: {
        nodes: [client, ...after],
        edges: [
          edge('n0', 'n4', 'p4', { style: 'replication' }), edge('n1', 'n4', 'p9', { style: 'replication' }),
          edge('n2', 'n4', 'p14', { style: 'replication' }), edge('n3', 'n4', 'p19', { style: 'replication' }),
        ],
        packets: [packet('p4', 'replication'), packet('p9', 'replication', { delayMs: 200 }), packet('p14', 'replication', { delayMs: 400 }), packet('p19', 'replication', { delayMs: 600 })],
        legend: ['replication'],
        caption: 'Node 4 receives p4, p9, p14 and p19, one partition from each of the four existing nodes.',
      },
    },
    {
      id: 'how-many', short: 'How many partitions?', kind: 'tradeoff', title: 'Fixed count or split as you grow?',
      body: [
        'With a fixed count, the number you pick on day one is the most nodes you can ever have. Too few limits growth. Too many adds overhead per partition.',
        'Fixed counts suit hash partitioning. For key ranges, the alternative is **dynamic partitioning**: the number of partitions follows the data size. HBase splits a partition into two once it passes a size limit (10 GB by default) and can merge small neighbours. The catch: an empty database starts with one partition, so one node takes every write until the first split. Pre-splitting helps.',
      ],
      facts: ['f9', 'f11', 'f12', 'f13', 'f29', 'f30'],
      callouts: [], whatChanged: ['A partition splits after it grows'],
      metrics: [{ id: 'split', label: 'HBase default split size', value: '10 GB', illustrative: false, facts: ['f11'] }],
      scene: {
        nodes: [
          { id: 'big', kind: 'shard', label: 'Partition A', sub: 'grew too big', x: 2, y: 4, state: 'slow', badge: 'split' },
          { id: 'a1', kind: 'shard', label: 'Partition A1', sub: '≈ half the data', x: 8, y: 2, state: 'new' },
          { id: 'a2', kind: 'shard', label: 'Partition A2', sub: '≈ half the data', x: 8, y: 6, state: 'new', tag: 'can move to another node' },
        ],
        edges: [edge('big', 'a1', 'first half', { style: 'replication' }), edge('big', 'a2', 'second half', { style: 'replication' })],
        packets: [packet('first half', 'replication'), packet('second half', 'replication')],
        legend: ['replication'],
        caption: 'A partition that grew past its size limit splits into two parts with roughly half the data each. One part can move to another node.',
      },
    },
    {
      id: 'auto-or-manual', short: 'Who presses go?', kind: 'tradeoff', title: 'Automatic rebalancing can make things worse',
      body: [
        'Rebalancing is expensive: it moves lots of data and re-routes requests. Done carelessly, it can overload the network and nodes.',
        'Now mix it with automatic failure detection. In this example, node 1 is overloaded and slow. Others decide it is dead and move its load onto themselves. They overload too, and the failure cascades.',
        'Some databases, such as Couchbase, Riak and Voldemort, suggest a new assignment automatically but wait for an administrator to commit it.',
      ],
      facts: ['f15', 'f16', 'f17', 'f18'],
      callouts: [{ kind: 'warning', body: 'A human in the loop is slower, but it can prevent operational surprises.', facts: ['f18'] }],
      whatChanged: ['Automatic move overloads more nodes'], metrics: [],
      scene: {
        nodes: [
          { ...before[0], sub: undefined, state: 'slow', badge: 'now overloaded' },
          { ...before[1], sub: undefined, state: 'slow', badge: 'slow, not dead' },
          { ...before[2], sub: undefined, state: 'failed', badge: 'overloaded' },
          { ...before[3], sub: undefined, state: 'idle' },
        ],
        edges: [edge('n1', 'n0', 'move load', { style: 'error' }), edge('n1', 'n2', 'move load ', { style: 'error' })],
        packets: [packet('move load', 'error', { count: 2 }), packet('move load ', 'error', { count: 2, delayMs: 300 })],
        legend: ['error'],
        caption: 'Illustrative cascade: other nodes mistake slow node 1 for a dead node. They take on its load and become overloaded.',
      },
    },
    {
      id: 'where-is-foo', short: 'Where is "foo"?', kind: 'problem', title: 'After a move, who knows where a key lives?',
      body: [
        'Partitions now move between nodes. A client that wants key "foo" still has to pick an IP address and port. This is a form of **service discovery**.',
        'There are three ways to route: (1) contact any node, and it forwards the request if needed; (2) send everything through a **routing tier** that acts as a partition-aware load balancer; (3) make the client itself partition-aware so it connects directly.',
      ],
      facts: ['f19', 'f20', 'f21', 'f22'],
      callouts: [], whatChanged: ['+ Routing tier (option 2)'], metrics: [],
      scene: {
        nodes: [
          client,
          { id: 'router', kind: 'loadbalancer', label: 'Routing tier', sub: 'partition-aware', x: 6, y: 1, state: 'active', badge: '"foo" → Node 2' },
          { ...before[0], sub: undefined }, { ...before[1], sub: undefined }, { ...before[2], sub: 'owns "foo"', state: 'active' }, { ...before[3], sub: undefined },
        ],
        edges: [edge('client', 'router', 'get "foo"'), edge('router', 'n2', 'forward')],
        packets: [packet('get "foo"', 'request'), packet('forward', 'request', { delayMs: 900 }), packet('forward', 'response', { reverse: true, delayMs: 1800 }), packet('get "foo"', 'response', { reverse: true, delayMs: 2700 })],
        legend: ['request', 'response'],
        caption: 'Illustrative routing example: the client asks for key foo, and the routing tier forwards the request to node 2, which owns it.',
      },
    },
    {
      id: 'stale-map', short: 'Stale map', kind: 'break', title: 'A stale map sends requests to the wrong node',
      body: [
        'Whoever routes, client, node or routing tier, must hear about every change of ownership. If they disagree, requests reach nodes that no longer hold the key.',
        'Here p9 just moved from node 1 to node 4, but the router still has the old map.',
      ],
      facts: ['f23', 'f10'],
      callouts: [], whatChanged: ['Router still has the old map'], metrics: [],
      scene: {
        nodes: [
          client,
          { id: 'router', kind: 'loadbalancer', label: 'Routing tier', sub: 'old map', x: 6, y: 1, state: 'failed', badge: 'p9 → Node 1 ✗' },
          ...after.map((n) => (n.id === 'n1' ? { ...n, state: 'failed' as const, badge: 'no p9 here' } : n.id === 'n4' ? { ...n, state: 'active' as const, badge: 'has p9' } : n)),
        ],
        edges: [edge('client', 'router', 'key in p9'), edge('router', 'n1', 'wrong node', { style: 'error', broken: true })],
        packets: [packet('key in p9', 'request'), packet('wrong node', 'error', { delayMs: 900, dropAt: 0.8 })],
        legend: ['request', 'error'],
        caption: 'The router still sends p9 requests to node 1, but p9 now lives on node 4.',
      },
    },
    {
      id: 'coordinator', short: 'Coordination service', kind: 'technique', title: 'Keep the map in a coordination service',
      body: [
        'Many systems keep the partition map in a coordination service such as **ZooKeeper**. Each node registers itself there. ZooKeeper holds the official partition-to-node map.',
        'The routing tier subscribes. When a partition changes owner or a node joins or leaves, ZooKeeper tells it, so its map stays current. DDIA gives HBase, SolrCloud and Kafka as examples of systems that use ZooKeeper to track partition assignments. MongoDB uses its own config servers, with `mongos` as the routing tier.',
      ],
      facts: ['f10', 'f24', 'f25'],
      callouts: [], whatChanged: ['+ ZooKeeper holds the map', 'Router updates when told'], metrics: [],
      scene: {
        nodes: [
          client,
          { id: 'router', kind: 'loadbalancer', label: 'Routing tier', sub: 'fresh map', x: 5, y: 1, state: 'active', badge: 'p9 → Node 4' },
          { id: 'zk', kind: 'service', label: 'ZooKeeper', sub: 'partition → node', x: 10, y: 1, state: 'new' },
          ...after.map((n) => (n.id === 'n4' ? { ...n, state: 'active' as const } : n)),
        ],
        edges: [
          edge('n4', 'zk', 'register', { style: 'async' }),
          edge('zk', 'router', 'p9 moved', { style: 'async' }),
          edge('client', 'router', 'key in p9'), edge('router', 'n4', 'forward'),
        ],
        packets: [packet('register', 'async'), packet('p9 moved', 'async', { delayMs: 900 }), packet('key in p9', 'request', { delayMs: 1800 }), packet('forward', 'request', { delayMs: 2700 })],
        legend: ['request', 'async'],
        caption: 'Node 4 registers with ZooKeeper, ZooKeeper notifies the routing tier, and requests for p9 now go to node 4.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Move little, and tell everyone where it went',
      body: [
        'Don\'t tie keys to the node count. Use many partitions (fixed or split as they grow) and move whole partitions.',
        'Rebalance carefully, often with a human approving. Keep one authoritative partition map, and make every router hear about changes.',
        'The same idea applies beyond databases: scaling out a cache or a partitioned message channel also costs data movement, so move as little as possible.',
      ],
      facts: ['f3', 'f5', 'f7', 'f10', 'f11', 'f18', 'f23', 'f24', 'f26', 'f27'],
      callouts: [], whatChanged: [], metrics: [],
      scene: {
        nodes: [
          client,
          { id: 'router', kind: 'loadbalancer', label: 'Routing tier', x: 5, y: 1, state: 'active' },
          { id: 'zk', kind: 'service', label: 'ZooKeeper', sub: 'partition → node', x: 10, y: 1, state: 'idle' },
          ...after,
        ],
        edges: [edge('zk', 'router', 'map updates', { style: 'async' }), edge('client', 'router', 'request'), edge('router', 'n2', 'to owner')],
        packets: [packet('map updates', 'async'), packet('request', 'request'), packet('to owner', 'request', { delayMs: 900 })],
        legend: ['request', 'async'],
        caption: 'Five nodes share 20 partitions, ZooKeeper keeps the map, and the routing tier sends each request to the owner.',
      },
    },
  ],
  wwh: {
    why: [
      'Load grows, data grows, and machines fail, so data must move between nodes.',
      'After it moves, every request still has to reach the node that now owns the key.',
    ],
    when: [
      'Rebalance when adding capacity or replacing a failed node.',
      'Use a fixed number of partitions with hash partitioning; use dynamic splitting with key-range partitioning, especially when you need range queries.',
    ],
    whenNot: [
      'Avoid `hash mod N` for placing keys on nodes: changing N moves most keys.',
      'Avoid fully automatic rebalancing triggered by failure detection alone: a slow node can be mistaken for a dead one.',
    ],
    how: [
      'Create many partitions, assign several per node, and move whole partitions when nodes join or leave.',
      'Keep the authoritative partition map in a coordination service such as ZooKeeper, and have the routing tier or clients subscribe to changes.',
    ],
    tradeoffs: [
      'A fixed partition count caps the number of nodes; too many partitions adds overhead.',
      'Dynamic partitioning adapts to data size but starts with one partition and one busy node unless pre-split.',
      'Human approval slows rebalancing and can help prevent operational surprises.',
    ],
    facts: ['f1', 'f3', 'f5', 'f6', 'f7', 'f9', 'f11', 'f12', 'f13', 'f17', 'f18', 'f23', 'f24', 'f29', 'f30'],
  },
  quiz: [
    {
      q: 'Keys are placed with hash(key) mod N. What happens when you add one node?',
      options: ['Only the new node\'s keys move', 'Most keys move to a different node', 'No keys move'],
      answer: 1,
      explain: 'Changing N changes the result of the modulo for most keys, so most of them must move.',
      facts: ['f3'],
    },
    {
      q: 'With a fixed number of partitions, what changes when a node joins?',
      options: ['The number of partitions', 'Which partition each key belongs to', 'Which node each partition is assigned to'],
      answer: 2,
      explain: 'Only whole partitions move between nodes; the partition count and key-to-partition mapping stay the same.',
      facts: ['f7'],
    },
    {
      q: 'Why can automatic rebalancing plus automatic failure detection cause a cascading failure?',
      options: [
        'A slow, overloaded node may be declared dead and its load moved onto other nodes, overloading them',
        'ZooKeeper deletes the partition map',
        'Clients stop sending requests during rebalancing',
      ],
      answer: 0,
      explain: 'Moving load away from a merely slow node adds work to the others and the network, which can overload more nodes.',
      facts: ['f17'],
    },
  ],
  sources: [
    { id: 'f1', claim: "Over time a database needs data moved between nodes: throughput grows and needs more CPUs, the dataset grows and needs more disk and RAM, or a machine fails and others must take over its work; moving data between nodes is called rebalancing.", cite: "DDIA p.223" },
    { id: 'f2', claim: "Rebalancing should leave load shared fairly between nodes, let the database keep accepting reads and writes while it runs, and move no more data than necessary so the network is not overloaded.", cite: "DDIA p.223" },
    { id: 'f3', claim: "With hash(key) mod N, if the number of nodes N changes, most keys must move to a different node.", cite: "DDIA p.223" },
    { id: 'f4', claim: "For example, a key with hash 123456 sits on node 6 with 10 nodes, must move to node 3 with 11 nodes, and to node 0 with 12 nodes, which makes rebalancing excessively expensive.", cite: "DDIA p.224" },
    { id: 'f5', claim: "A fixed number of partitions means creating many more partitions than nodes and giving each node several, for example 1,000 partitions on a 10-node cluster, about 100 per node.", cite: "DDIA p.224" },
    { id: 'f6', claim: "When a node joins, it can take partitions from existing nodes until partitions are fairly spread again. When a node leaves, its partitions can be redistributed to the remaining nodes.", cite: "DDIA p.224" },
    { id: 'f7', claim: "Only whole partitions move: the number of partitions and the mapping of keys to partitions stay the same, and only the assignment of partitions to nodes changes.", cite: "DDIA p.224" },
    { id: 'f8', claim: "Moving a partition takes time because data crosses the network, so the old partition assignment keeps serving reads and writes during the transfer.", cite: "DDIA p.224" },
    { id: 'f9', claim: "With a fixed partition count, the count chosen at setup is the most nodes you can ever have, so it must allow for growth, but each partition has management overhead, so too high a number is counterproductive.", cite: "DDIA p.224" },
    { id: 'f10', claim: "In Figure 6-6, a cluster of 4 nodes holds 20 partitions (p0 to p19), and when node 4 joins it takes over p4, p9, p14 and p19 while all other partitions stay where they were.", cite: "DDIA p.225" },
    { id: 'f11', claim: "Key-range-partitioned databases such as HBase and RethinkDB create partitions dynamically: a partition that grows past a configured size (10 GB by default on HBase) is split into two parts with approximately half the data on each side, and one that shrinks below a threshold can be merged with a neighbor. One of the split parts can move to another node.", cite: "DDIA p.225" },
    { id: 'f12', claim: "With dynamic partitioning, an empty database starts with a single partition, so until the first split all writes go to one node while the others sit idle; HBase and MongoDB allow pre-splitting to configure initial partitions.", cite: "DDIA p.226" },
    { id: 'f13', claim: "Static partitioning makes the partition count hard to change, and getting it right is hard: too many partitions add overhead, too few limit scalability.", cite: "UDS p.176" },
    { id: 'f14', claim: "Moving keys between partitions consumes network bandwidth and other resources and is extremely expensive; ideally adding a partition moves only about K/N keys, where K is the number of keys and N the number of partitions.", cite: "UDS p.177" },
    { id: 'f15', claim: "Rebalancing can be fully automatic, fully manual, or in between; Couchbase, Riak and Voldemort suggest a partition assignment automatically but need an administrator to commit it.", cite: "DDIA pp.226–227" },
    { id: 'f16', claim: "Rebalancing is expensive because it re-routes requests and moves a large amount of data; done carelessly it can overload the network or nodes and hurt other systems.", cite: "DDIA p.227" },
    { id: 'f17', claim: "Automatic rebalancing combined with automatic failure detection can be dangerous: an overloaded, slow node may be declared dead, its load moved to others, which overloads more nodes and can cause a cascading failure.", cite: "DDIA p.227" },
    { id: 'f18', claim: "Having a human in the loop for rebalancing is slower than full automation but can help prevent operational surprises.", cite: "DDIA p.227" },
    { id: 'f19', claim: "As partitions are rebalanced, their assignment to nodes changes, so a client needs a way to learn which IP address and port to contact for a given key; this is a case of the more general service discovery problem.", cite: "DDIA p.227" },
    { id: 'f20', claim: "One routing approach lets clients contact any node, for example through a round-robin load balancer; if that node does not own the partition, it forwards the request to the node that does.", cite: "DDIA p.227" },
    { id: 'f21', claim: "A second approach sends all requests to a routing tier that only decides which node should handle each request and forwards it, acting as a partition-aware load balancer.", cite: "DDIA p.227" },
    { id: 'f22', claim: "A third approach makes clients aware of the partitions and their assignment to nodes, so they connect directly to the right node without an intermediary.", cite: "DDIA p.228" },
    { id: 'f23', claim: "Whoever makes the routing decision must learn about changes in partition assignment, and all participants must agree, otherwise requests go to the wrong nodes.", cite: "DDIA p.228" },
    { id: 'f24', claim: "Many systems use a coordination service such as ZooKeeper: each node registers itself, ZooKeeper keeps the authoritative partition-to-node mapping, and it notifies the routing tier or clients that subscribe whenever ownership changes or a node is added or removed.", cite: "DDIA p.228" },
    { id: 'f25', claim: "LinkedIn's Espresso uses Helix (built on ZooKeeper) with a routing tier; MongoDB uses its own config servers with mongos daemons as the routing tier; HBase, SolrCloud and Kafka also use ZooKeeper to track partition assignment.", cite: "DDIA p.228" },
    { id: 'f26', claim: "When an external cache is scaled out, as little data as possible should be moved or dropped, so the hit ratio does not drop sharply; consistent hashing or a similar technique reduces how much data is shuffled.", cite: "UDS p.213" },
    { id: 'f27', claim: "Adding partitions to a partitioned message channel to handle a hot partition can degrade the broker while messages are shuffled between partitions.", cite: "UDS p.240" },
    { id: 'f28', claim: "Partitioning at the application layer means deciding how to split data among database instances and rebalancing it when a partition becomes too hot or too big.", cite: "UDS p.202" },
    { id: 'f29', claim: "A fixed number of partitions works well with hash partitioning, because the hash spreads keys evenly; with key-range partitioning, fixed boundaries are inconvenient because wrong boundaries can put all data in one partition.", cite: "DDIA p.225" },
    { id: 'f30', claim: "With dynamic partitioning the number of partitions adapts to the total data volume; in practice the most widely used models are hashing with a fixed number of partitions, or dynamic partitioning by key range when range queries are needed.", cite: "DDIA p.226" },
  ],
}

export default lesson
