import type { DNode, DEdge, Packet } from '@/content/schema/diagram'
import type { Lesson } from '@/content/schema/lesson'

const player: DNode = { id: 'player', kind: 'mobile', label: 'Player', sub: 'mobile game', x: 1, y: 4, state: 'active' }
const game: DNode = { id: 'game', kind: 'service', label: 'Game service', sub: 'validates wins', x: 4, y: 1, state: 'idle' }
const lbs: DNode = { id: 'lbs', kind: 'server', label: 'Leaderboard service', x: 6, y: 4, state: 'active' }
const sqlDb: DNode = { id: 'sql', kind: 'database', label: 'Leaderboard table', sub: 'user_id, score', x: 10, y: 4, state: 'idle' }
const redis: DNode = { id: 'redis', kind: 'cache', label: 'Redis sorted set', sub: 'leaderboard_feb_2021', x: 10, y: 4, state: 'new' }

function edge(id: string, from: string, to: string, label?: string, options: Partial<DEdge> = {}): DEdge {
  return { id, from, to, label, style: 'request', active: true, bidirectional: false, broken: false, ...options }
}

function packet(edgeId: string, style: Packet['style'], options: Partial<Packet> = {}): Packet {
  return { edge: edgeId, style, reverse: false, delayMs: 0, durationMs: 900, count: 1, once: false, ...options }
}

const lesson: Lesson = {
  num: 113,
  slug: 'real-time-gaming-leaderboard',
  title: 'Real-time gaming leaderboard',
  summary: 'Show the top 10 and every player\'s own rank as scores change, by keeping the monthly ranking in a sorted set instead of sorting a table on every request.',
  level: 'Advanced',
  minutes: 14,
  prereqs: ['caching-patterns', 'cache-invalidation-failure-modes'],
  learn: [
    'Explain why the book\'s naive ORDER BY design cannot give real-time ranks for millions of players',
    'Model a monthly leaderboard as a Redis sorted set, and tell a list position from a shared rank',
    'Size the store from the book\'s estimates and keep a MySQL record for recovery',
    'Compare fixed (score-range) and hash partitions when one node is not enough',
    'Know the NoSQL alternative: a sorted index, write sharding and scatter-gather',
  ],
  steps: [
    {
      id: 'problem', short: 'Top 10 and my rank', kind: 'problem', title: 'Rank millions of players while they play',
      body: [
        'A mobile game shows a leaderboard: the leading players, plus where *you* stand. In the book\'s scenario a win earns one point, every player is on the board, and a new board starts each month.',
        'The book never reconciles "every player" with its own designs, which add a player at their first win. In this lesson the ranked list holds players with at least one win; a player with no wins yet has score 0 and sits below all of them.',
        'The screen needs two answers: the **top 10** players and **one player\'s rank**. Showing four players above and below you is a bonus. Results should be real-time, or as close as possible.',
        'The book assumes 5 million daily active users who each play about 10 matches a day. It counts one score update per match played, about 500 per second on average, and assumes a peak of 5 times that: about 2,500 per second.',
      ],
      facts: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f8', 'f10', 'f20'],
      callouts: [
        { kind: 'good-to-know', body: 'Only game servers may call `POST /v1/scores`. If the client could set its own score, a player could put in a proxy and change it.', facts: ['f7', 'f8'] },
      ],
      whatChanged: [],
      metrics: [
        { id: 'dau', label: 'Daily active users (book\'s assumption)', value: '5 million', illustrative: false, facts: ['f5'] },
        { id: 'peak', label: 'Peak score updates (book\'s assumption)', value: '~2,500/s', illustrative: false, facts: ['f6'] },
      ],
      scene: {
        nodes: [player, game, lbs, { ...sqlDb, label: 'Leaderboard store', sub: '?', state: 'dimmed' }],
        edges: [
          edge('win', 'player', 'game', 'win a game'),
          edge('upd', 'game', 'lbs', 'update score'),
          edge('read', 'player', 'lbs', 'top 10 + my rank'),
          edge('store', 'lbs', 'sql', 'update score', { active: false }),
        ],
        packets: [
          packet('win', 'request'),
          packet('upd', 'request', { delayMs: 900 }),
          packet('read', 'request', { delayMs: 400 }),
          packet('read', 'response', { reverse: true, delayMs: 1300 }),
        ],
        legend: ['request', 'response'],
        caption: 'The player reports a win to the game service, which validates it and updates the leaderboard service. The player reads the top 10 and their own rank from the leaderboard service.',
      },
    },
    {
      id: 'naive', short: 'A score table', kind: 'naive', title: 'First try: a table, sorted on demand',
      body: [
        'The simplest store is one relational table per month with `user_id` and `score`. A win runs `INSERT ... VALUES (user, 1)` for a new player, or `UPDATE ... SET score = score + 1`.',
        'To show the board, the book sorts the whole table with `ORDER BY score DESC` and numbers the rows. That row number is a **list position**, not a shared rank: two players with equal scores get different numbers. With a few users this is fine.',
      ],
      facts: ['f4', 'f10', 'f11'],
      callouts: [],
      whatChanged: ['+ Leaderboard table (user_id, score)'],
      metrics: [],
      scene: {
        nodes: [player, game, lbs, { ...sqlDb, state: 'active' }],
        edges: [
          edge('upd', 'game', 'lbs', '+1 point'),
          edge('write', 'lbs', 'sql', 'INSERT or UPDATE'),
          edge('read', 'player', 'lbs', 'top 10 + my rank'),
          edge('sort', 'lbs', 'sql', 'ORDER BY score DESC', { style: 'response', active: false }),
        ],
        packets: [
          packet('upd', 'request'),
          packet('write', 'request', { delayMs: 900 }),
          packet('read', 'request', { delayMs: 300 }),
        ],
        legend: ['request', 'response'],
        caption: 'Each win inserts or increments a row in the leaderboard table. Each read sorts the table by score.',
      },
    },
    {
      id: 'break', short: 'Sorting millions', kind: 'break', title: 'The naive design sorts everyone',
      body: [
        'In the naive design, finding one player\'s rank means sorting **every** player into place. Equal scores share a rank, so a rank is not just a row position either. The book estimates that a rank operation over millions of rows is going to take tens of seconds.',
        'An index plus `LIMIT 10` helps the top-10 query. But the book says finding the rank of a player far from the top still essentially needs a table scan, so this does not scale well.',
        'A better SQL rank query, which the book shows later, skips the sort and counts the players whose score is at least yours. It still has to count every one of those rows, which is costly for a player far down a board of millions.',
      ],
      facts: ['f4', 'f11', 'f12', 'f16'],
      callouts: [
        { kind: 'anti-pattern', title: 'Cache the sorted result?', body: 'A cache pays off when the same answer is read many times (see *Caching patterns*). The book says caching is not feasible here because the scores constantly change.', facts: ['f11'] },
        { kind: 'warning', body: 'A batch job could rank everyone, but the book rules out a batched history: ranks must be real-time.', facts: ['f4', 'f12'] },
      ],
      whatChanged: ['Naive rank query sorts the whole table'],
      metrics: [
        { id: 'rank-time', label: 'Rank over millions of rows (book\'s estimate)', value: '10s of seconds', illustrative: false, facts: ['f11'] },
      ],
      scene: {
        nodes: [
          { ...player, state: 'slow' },
          game,
          { ...lbs, state: 'slow' },
          { ...sqlDb, state: 'failed', badge: 'sort every row' },
        ],
        edges: [
          edge('upd', 'game', 'lbs', '+1 point'),
          edge('read', 'player', 'lbs', 'my rank?', { style: 'error' }),
          edge('sort', 'lbs', 'sql', 'sort every row', { style: 'error' }),
        ],
        packets: [
          packet('upd', 'request', { count: 3 }),
          packet('sort', 'error', { durationMs: 2000, count: 2 }),
          packet('read', 'error', { delayMs: 500, durationMs: 2400 }),
        ],
        legend: ['request', 'error'],
        caption: 'In the naive design, each rank request makes the database sort every row while updates keep arriving, so ranks come back slowly.',
      },
    },
    {
      id: 'sorted-set', short: 'Sorted set', kind: 'technique', title: 'Keep the scores sorted all the time',
      body: [
        'Instead of sorting on every read, keep the data in order on every write. Redis is an in-memory key-value store with a **sorted set** type: each unique member (a user) has a score, and scores may repeat.',
        'Inside, the book says a sorted set pairs a **hash table** (user to score) with a **skip list** (ordered by score). The hash table answers "what is this user\'s score?" directly, in `O(1)`. The skip list keeps the order, which ordered updates and rank lookups need.',
        'A skip list is a sorted linked list plus index levels, so a search can jump ahead like a binary search. The book\'s picture is a teaching example in which each level skips exactly every other node. Real skip lists usually pick each node\'s height at random, so each level holds only roughly a fraction of the one below.',
      ],
      facts: ['f13', 'f14', 'f15', 'f16', 'f40', 'f41'],
      callouts: [
        { kind: 'key-idea', body: 'Each insert or update puts the element in the right place in the skip list, so adding or finding by order is `O(log n)`. Reading a rank no longer means sorting everyone. Reading one user\'s score is a hash lookup (`ZSCORE`, `O(1)`).', facts: ['f16', 'f41'] },
      ],
      whatChanged: ['- Leaderboard table', '+ Redis sorted set'],
      metrics: [
        { id: 'skip', label: 'Nodes visited in the book\'s skip-list example', value: '11 vs 62', illustrative: false, facts: ['f15'] },
      ],
      scene: {
        nodes: [
          player,
          lbs,
          redis,
          { id: 'hash', kind: 'note', label: 'Hash table: user → score (O(1))', x: 10, y: 1, state: 'idle' },
          { id: 'skiplist', kind: 'note', label: 'Skip list: kept in score order', x: 10, y: 7, state: 'idle' },
        ],
        edges: [
          edge('read', 'player', 'lbs', 'top 10 + my rank'),
          edge('zset', 'lbs', 'redis', 'O(log n)'),
        ],
        packets: [
          packet('read', 'request'),
          packet('zset', 'request', { delayMs: 900, durationMs: 500 }),
          packet('zset', 'response', { reverse: true, delayMs: 1400, durationMs: 500 }),
          packet('read', 'response', { reverse: true, delayMs: 1900 }),
        ],
        legend: ['request', 'response'],
        caption: 'The leaderboard service reads from a Redis sorted set, which pairs a hash table for score lookups with a skip list for order. The book\'s evenly spaced skip-list levels are illustrative; real levels are random.',
      },
    },
    {
      id: 'commands', short: 'Three commands', kind: 'technique', title: 'One key per month, three commands',
      body: [
        'Each month gets a new sorted set, such as `leaderboard_feb_2021`, and older ones move to historical storage. A win runs `ZINCRBY leaderboard_feb_2021 1 user`, which treats a new user\'s score as 0 before adding 1.',
        'The top 10 is `ZREVRANGE leaderboard_feb_2021 0 9 WITHSCORES` (the "rev" commands order high to low). One player\'s position is `ZREVRANK leaderboard_feb_2021 user`. It counts from **0**, so the leader gets 0.',
        'For the bonus, the book shows a player at 361 and runs `ZREVRANGE ... 357 365`. Both ends are included, so the slice holds the player plus four on each side. That range is right if 361 is the index `ZREVRANK` returned. If 361 is a 1-based display rank, the index is 360 and the range is `356 364`. Near the top, clamp the start at 0.',
        'A position is still not a shared rank. Redis orders equal scores by member name, so tied players get different positions. For the book\'s rule that equal scores share a rank, read the player\'s score with `ZSCORE`, then rank = 1 + `ZCOUNT key (score +inf`, the number of players with a strictly higher score.',
      ],
      facts: ['f4', 'f17', 'f18', 'f19', 'f37', 'f38', 'f39', 'f41'],
      callouts: [
        { kind: 'good-to-know', body: '`ZINCRBY` and `ZADD` take `O(log n)`. `ZREVRANGE` takes `O(log n + m)` for m entries, and `ZREVRANK` runs in logarithmic time.', facts: ['f17'] },
      ],
      whatChanged: ['+ Monthly key leaderboard_feb_2021', '+ ZINCRBY on every win'],
      metrics: [],
      scene: {
        nodes: [
          player,
          game,
          lbs,
          redis,
          { id: 'top', kind: 'note', label: 'ZREVRANGE key 0 9', x: 10, y: 1, state: 'idle' },
          { id: 'rank', kind: 'note', label: 'ZREVRANK = 0-based position', x: 10, y: 7, state: 'idle' },
          { id: 'shared', kind: 'note', label: 'Shared rank = 1 + ZCOUNT higher', x: 6, y: 7, state: 'idle' },
        ],
        edges: [
          edge('upd', 'game', 'lbs', '+1 point'),
          edge('incr', 'lbs', 'redis', 'ZINCRBY key 1 user'),
          edge('read', 'player', 'lbs', 'top 10 + my rank'),
        ],
        packets: [
          packet('upd', 'request'),
          packet('incr', 'request', { delayMs: 900 }),
          packet('read', 'request', { delayMs: 300 }),
          packet('read', 'response', { reverse: true, delayMs: 1400 }),
        ],
        legend: ['request', 'response'],
        caption: 'A win becomes ZINCRBY on this month\'s key. Reads use ZREVRANGE for the top 10 and ZREVRANK for a 0-based position; a shared rank counts the players with strictly higher scores.',
      },
    },
    {
      id: 'sizing', short: 'Fits on one node', kind: 'technique', title: 'Size it, then protect it with a replica',
      body: [
        'Worst case, all 25 million monthly users in the book\'s scenario have an entry. With a 24-character id and a 2-byte score, the book estimates 26 bytes each, about 650 MB. That is a **payload estimate**: Redis actually stores each score as an 8-byte double and adds per-member overhead. The book doubles the figure for skip-list and hash overhead and says one modern Redis server is more than enough.',
        'The book also calls its estimated peak of 2,500 updates per second well within one Redis server\'s performance envelope. Treat the peak rate, the single-node capacity and the memory headroom as assumptions to check on your own hardware, for example with redis-benchmark.',
        'Redis can persist to disk, but restarting a large instance from disk is slow. So it is usually configured with a read replica. If the main instance fails, the replica is promoted and a new replica is attached.',
      ],
      facts: ['f5', 'f6', 'f20', 'f21', 'f22', 'f31', 'f41'],
      callouts: [
        { kind: 'good-to-know', body: 'For write-heavy use, the book suggests allocating twice the memory so writes fit while a snapshot is made, and measuring the setup with Redis-benchmark.', facts: ['f31'] },
      ],
      whatChanged: ['+ Read replica'],
      metrics: [
        { id: 'mem', label: 'Worst-case payload (book\'s estimate)', value: '~650 MB', illustrative: false, facts: ['f20'] },
        { id: 'peak2', label: 'Peak updates (book\'s assumption)', value: '~2,500/s', illustrative: false, facts: ['f6', 'f21'] },
      ],
      scene: {
        nodes: [
          player,
          lbs,
          { ...redis, label: 'Redis primary', y: 2, state: 'active', badge: '~650 MB payload est.' },
          { id: 'replica', kind: 'replica', label: 'Read replica', sub: 'promoted on failure', x: 10, y: 6, state: 'new' },
        ],
        edges: [
          edge('read', 'player', 'lbs', 'top 10 + my rank'),
          edge('zset', 'lbs', 'redis', 'ZINCRBY / ZREVRANK'),
          edge('repl', 'redis', 'replica', 'replicate', { style: 'replication' }),
        ],
        packets: [
          packet('read', 'request'),
          packet('zset', 'request', { delayMs: 900 }),
          packet('repl', 'replication', { delayMs: 1500 }),
        ],
        legend: ['request', 'replication'],
        caption: 'One Redis primary holds the leaderboard (an estimated 650 MB of payload, plus Redis overhead) and replicates to a read replica that can take over.',
      },
    },
    {
      id: 'profiles', short: 'Profiles and points', kind: 'technique', title: 'MySQL keeps names and every win',
      body: [
        'The sorted set holds only user ids and scores. Names and profile images live in MySQL: a **user** table, and a **point** table with the user id, score and timestamp of each win.',
        'To display the board, API servers look up the top players\' details in MySQL. If that becomes too inefficient, a **user profile cache** for the top 10, who are read most often, saves the trips.',
        'The point table is also the safety net, because every validated win is recorded there with its timestamp. After a large-scale Redis failure, a script can replay each recorded win exactly once, with one `ZINCRBY` on the key for the month it was won in, and rebuild the leaderboard offline.',
      ],
      facts: ['f8', 'f18', 'f23', 'f24', 'f25'],
      callouts: [
        { kind: 'good-to-know', title: 'Link back', body: 'The top-10 profile cache is a read-heavy cache in front of MySQL. *Caching patterns* covers how to fill it, and *Cache invalidation & failure modes* covers stale entries and hot keys.', facts: ['f24'] },
      ],
      whatChanged: ['+ MySQL user and point tables', '+ Profile cache for the top 10', '+ Rebuild script'],
      metrics: [],
      scene: {
        nodes: [
          player,
          { ...game, x: 3, y: 1 },
          { ...lbs, x: 5, y: 4 },
          { ...redis, label: 'Redis sorted set', x: 9, y: 1, state: 'active' },
          { id: 'pcache', kind: 'cache', label: 'Profile cache', sub: 'top 10 details', x: 9, y: 4, state: 'new' },
          { id: 'mysql', kind: 'database', label: 'MySQL', sub: 'user + point tables', x: 9, y: 7, state: 'new' },
          { id: 'rebuild', kind: 'worker', label: 'Rebuild script', sub: 'on large failure', x: 12, y: 4, state: 'dimmed' },
        ],
        edges: [
          edge('win', 'player', 'game', 'win'),
          edge('upd', 'game', 'lbs', '+1 point'),
          edge('zset', 'lbs', 'redis', 'win: ZINCRBY · read: ZREVRANGE'),
          edge('pts', 'lbs', 'mysql', 'win: insert point'),
          edge('read', 'player', 'lbs', 'top 10'),
          edge('prof', 'lbs', 'pcache', 'read: names, images'),
          edge('replay', 'mysql', 'rebuild', 'read recorded wins', { style: 'async', active: false }),
          edge('refill', 'rebuild', 'redis', 'ZINCRBY once per win', { style: 'async', active: false }),
        ],
        packets: [
          packet('win', 'request'),
          packet('upd', 'request', { delayMs: 900 }),
          packet('zset', 'request', { delayMs: 1800 }),
          packet('pts', 'request', { delayMs: 1800 }),
          packet('read', 'request', { delayMs: 3000 }),
          packet('zset', 'request', { delayMs: 3900 }),
          packet('prof', 'request', { delayMs: 3900 }),
          packet('read', 'response', { reverse: true, delayMs: 4900 }),
        ],
        legend: ['request', 'response', 'async'],
        caption: 'Two separate paths. A validated win runs ZINCRBY in Redis and inserts a point row in MySQL. A top-10 read uses ZREVRANGE and the profile cache. After a large failure, a rebuild script replays each recorded win once into that month\'s key.',
      },
    },
    {
      id: 'ties', short: 'Breaking ties', kind: 'technique', title: 'Equal scores: who got there first?',
      body: [
        'In the book\'s requirements, players with the same score share a rank. Redis positions do not: `ZREVRANK` gives tied players different positions, ordered by member name. So a shared rank counts the players with a strictly higher score and adds 1.',
        'If time allows, the book suggests breaking ties by who reached the score first. When a win increments a score, also store the user\'s latest win time in a Redis **hash** (user id to timestamp). On a tie, the older timestamp ranks higher. A second hash can map user id to the display object, for faster reads than the database.',
      ],
      facts: ['f4', 'f36', 'f37', 'f38', 'f39'],
      callouts: [
        { kind: 'warning', title: 'The hash does not reorder the set', body: 'The sorted set still orders tied members by name. To rank by time, the service must read the tied players\' timestamps and order them itself, or build the time into the order (a secondary sort key) explicitly.', facts: ['f36', 'f38'] },
      ],
      whatChanged: ['+ Hash: user → last win time'],
      metrics: [],
      scene: {
        nodes: [
          player,
          lbs,
          { ...redis, state: 'active' },
          { id: 'tshash', kind: 'cache', label: 'Last-win hash', sub: 'user → timestamp', x: 10, y: 1, state: 'new' },
          { id: 'tie', kind: 'note', label: 'Tie: service orders by older timestamp', x: 10, y: 7, state: 'idle' },
        ],
        edges: [
          edge('incr', 'lbs', 'redis', 'ZINCRBY'),
          edge('ts', 'lbs', 'tshash', 'set win time'),
          edge('read', 'player', 'lbs', 'my rank'),
        ],
        packets: [
          packet('incr', 'request'),
          packet('ts', 'request', { delayMs: 200 }),
          packet('read', 'request', { delayMs: 900 }),
        ],
        legend: ['request'],
        caption: 'Each win updates the score and records the win time. The service then uses those times to order equal scores by who reached them first.',
      },
    },
    {
      id: 'fixed', short: 'Fixed partitions', kind: 'technique', title: 'At 100× scale: shard by score range',
      body: [
        'The book then imagines 500 million daily users, 100 times the original scale. Its worst-case estimates grow to 65 GB and 250,000 queries per second, which calls for sharding.',
        'A **fixed partition** splits by score range. In the book\'s example, monthly scores run from 1 to 1000 across 10 shards of 100 scores each. A player with no wins has score 0, so either widen the lowest range to include 0 or list only players with a win. The application routes each user, using a secondary cache of user id to score.',
        'When a score crosses a range, the user must move: a remove from the old shard and an add to the new one. These are two writes on two shards, so the application must order or guard them so that a reader never counts the player twice or misses them during the move.',
        'The top 10 comes from the highest-score shard, as the book\'s figure shows, provided it holds at least 10 players; if not, continue into the next range down. A rank is the local rank in the user\'s shard plus the player counts of all **strictly higher** shards. The book reads a shard\'s size with `info keyspace`, but that counts keys in a database; the member count of one sorted set is `ZCARD`, also `O(1)`.',
      ],
      facts: ['f2', 'f26', 'f27', 'f28', 'f42'],
      callouts: [
        { kind: 'warning', body: 'This needs scores spread fairly evenly. Otherwise the ranges must be adjusted to keep shards balanced.', facts: ['f27'] },
      ],
      whatChanged: ['+ Score-range shards', '+ User → score cache'],
      metrics: [
        { id: 'scale', label: 'Worst-case payload at 500M DAU (book\'s estimate)', value: '65 GB', illustrative: false, facts: ['f26'] },
        { id: 'qps100', label: 'QPS at 500M DAU (book\'s estimate)', value: '250,000', illustrative: false, facts: ['f26'] },
      ],
      scene: {
        nodes: [
          player,
          { ...lbs, x: 5, y: 4 },
          { id: 'map', kind: 'cache', label: 'User → score cache', sub: 'which shard?', x: 5, y: 7, state: 'new' },
          { id: 's-low', kind: 'shard', label: 'Scores [0, 100]', sub: 'your shard', x: 10, y: 7, state: 'active' },
          { id: 's-mid', kind: 'shard', label: 'Scores [101, 200] …', sub: 'higher shard', x: 10, y: 4, state: 'idle' },
          { id: 's-top', kind: 'shard', label: 'Scores [901, 1000]', sub: 'holds the top 10', x: 10, y: 1, state: 'active' },
        ],
        edges: [
          edge('read', 'player', 'lbs', 'top 10 + my rank'),
          edge('route', 'lbs', 'map', 'current score'),
          edge('top10', 'lbs', 's-top', 'ZREVRANGE 0 9'),
          edge('local', 'lbs', 's-low', 'local rank'),
          edge('count', 'lbs', 's-mid', 'ZCARD'),
        ],
        packets: [
          packet('read', 'request'),
          packet('route', 'request', { delayMs: 700 }),
          packet('top10', 'request', { delayMs: 1100 }),
          packet('local', 'request', { delayMs: 1100 }),
          packet('count', 'request', { delayMs: 1100 }),
        ],
        legend: ['request'],
        caption: 'Shards hold score ranges. The top 10 comes from the highest range; a rank adds the local rank to the ZCARD sizes of strictly higher shards. The book\'s example uses 10 shards starting at 1; three are drawn, and the lowest range is widened to include 0 (illustrative).',
      },
    },
    {
      id: 'hash', short: 'Hash partitions', kind: 'tradeoff', title: 'Hash partitions make reads scatter',
      body: [
        'The other option is Redis cluster. Each **key** maps to one of 16384 hash slots by `CRC16(key) % 16384`, so nodes can be added or removed without moving every key. The book says this is desirable when scores are very clustered.',
        'A whole sorted set is one key, so it lives in one slot on one node. The book skips a step here: to spread one month\'s players, the application first hashes each user id into a bucket and writes to a key per month and bucket, such as `leaderboard_feb_2021:b7`. The cluster then places those bucket keys on different nodes.',
        'Updates stay simple: change the score in the user\'s bucket key. But the top 10 now needs the top 10 from **every** bucket key, merged and sorted by the application (**scatter-gather**). The queries can run in parallel, yet the answer waits for the slowest shard, a large top K is slow, and there is no straightforward way to get one user\'s rank.',
        'So the book leans toward fixed partitions for this leaderboard.',
      ],
      facts: ['f28', 'f29', 'f30', 'f43'],
      callouts: [
        { kind: 'key-idea', body: 'Fixed partitions keep **rank** cheap because shards are ordered by score. Hash partitions spread writes but lose that order.', facts: ['f28', 'f30'] },
      ],
      whatChanged: ['+ App-side user → bucket key', '+ Proxy routing by hash slot', 'Top 10 = scatter-gather'],
      metrics: [],
      scene: {
        nodes: [
          { ...lbs, label: 'Leaderboard service', x: 1, y: 4, badge: 'merge + sort' },
          { id: 'bucket', kind: 'note', label: 'App: hash(user) → month:bucket key', x: 3, y: 7, state: 'idle' },
          { id: 'proxy', kind: 'gateway', label: 'Proxy', sub: 'CRC16(key) % 16384', x: 5, y: 4, state: 'active' },
          { id: 'h1', kind: 'shard', label: 'Shard 1', sub: 'slots 0–5500', x: 9, y: 1, state: 'active' },
          { id: 'h2', kind: 'shard', label: 'Shard 2', sub: 'slots 5501–11000', x: 9, y: 4, state: 'slow', badge: 'slowest' },
          { id: 'h3', kind: 'shard', label: 'Shard 3', sub: 'slots 11001–16383', x: 9, y: 7, state: 'active' },
        ],
        edges: [
          edge('ask', 'lbs', 'proxy', 'top 10?'),
          edge('g1', 'proxy', 'h1', 'top 10'),
          edge('g2', 'proxy', 'h2', 'top 10', { style: 'error' }),
          edge('g3', 'proxy', 'h3', 'top 10'),
        ],
        packets: [
          packet('ask', 'request'),
          packet('g1', 'request', { delayMs: 900 }),
          packet('g2', 'request', { delayMs: 900 }),
          packet('g3', 'request', { delayMs: 900 }),
          packet('g1', 'response', { reverse: true, delayMs: 1800 }),
          packet('g3', 'response', { reverse: true, delayMs: 1800 }),
          packet('g2', 'error', { reverse: true, delayMs: 1800, durationMs: 2400 }),
        ],
        legend: ['request', 'response', 'error'],
        caption: 'The application writes each user to a month-and-bucket key; the cluster maps each key to a slot. The top 10 must be gathered from every bucket key and merged, so the answer waits for the slowest shard. Slot ranges follow the book\'s Fig. 19 example; the bucket key name is illustrative.',
      },
    },
    {
      id: 'nosql', short: 'NoSQL variant', kind: 'case', title: 'Variation: a sorted NoSQL index',
      body: [
        'The book also sketches a NoSQL design: a store optimized for writes that sorts items by score within a partition. Its example uses DynamoDB with a **global secondary index**: partition key `game_name#{year-month}`, sort key `score`.',
        'That avoids scanning the whole table, but at high load every write for the current month lands under **one** logical index key, so the load concentrates there: a hot partition. **Write sharding** appends a number (`user_id % partitions`) to the key, such as `#p0`, `#p1`, `#p2`. A string user id must be hashed to a number before taking the modulo.',
        'Writes now spread out. One user\'s writes still go to one partition, but a month-wide read such as the top 10 must query every partition and merge, and the number of partitions may need careful benchmarking. Index reads can also lag writes, so a score that was just written may not show up yet.',
        'Exact rank again has no straightforward answer, so the book suggests a percentile ("top 10–20%") from a cron job that caches each shard\'s score distribution, assuming the shards\' distributions are roughly the same.',
      ],
      facts: ['f32', 'f33', 'f34', 'f35', 'f44'],
      callouts: [
        { kind: 'good-to-know', body: 'More partitions mean less load on each but more partitions to scatter across for every month-wide read.', facts: ['f34'] },
      ],
      whatChanged: ['- Redis and MySQL', '+ NoSQL index sharded by month + partition number'],
      metrics: [],
      scene: {
        nodes: [
          { ...lbs, x: 2, y: 4, badge: 'gather top 10' },
          { id: 'hot', kind: 'note', label: 'One index key per month = hot', x: 5, y: 1, state: 'idle' },
          { id: 'p0', kind: 'shard', label: 'game#2020-02#p0', sub: 'sorted by score', x: 9, y: 1, state: 'active' },
          { id: 'p1', kind: 'shard', label: 'game#2020-02#p1', sub: 'sorted by score', x: 9, y: 4, state: 'active' },
          { id: 'p2', kind: 'shard', label: 'game#2020-02#p2', sub: 'sorted by score', x: 9, y: 7, state: 'active' },
        ],
        edges: [
          edge('q0', 'lbs', 'p0', 'top 10'),
          edge('q1', 'lbs', 'p1', 'top 10'),
          edge('q2', 'lbs', 'p2', 'top 10'),
        ],
        packets: [
          packet('q0', 'request'),
          packet('q1', 'request'),
          packet('q2', 'request'),
          packet('q0', 'response', { reverse: true, delayMs: 900 }),
          packet('q1', 'response', { reverse: true, delayMs: 900 }),
          packet('q2', 'response', { reverse: true, delayMs: 900 }),
        ],
        legend: ['request', 'response'],
        caption: 'Write sharding splits one month across partitions sorted by score. Reads scatter to each partition and gather the top results. The three partitions and the game#2020-02 key names are illustrative.',
      },
    },
    {
      id: 'recap', short: 'Recap', kind: 'recap', title: 'Keep ranks sorted, keep wins on record',
      body: [
        'The book\'s naive design sorts a relational table to answer "what is my rank?", and the book rejects it for millions of players.',
        'Game servers validate wins. A Redis sorted set per month keeps scores ordered on every write: `ZINCRBY` for wins, `ZREVRANGE` for the top 10, `ZREVRANK` for a position. A shared rank is 1 + the count of strictly higher scores. A read replica takes over if the primary fails.',
        'MySQL keeps user details and every validated win, which can rebuild Redis; a profile cache serves the top 10\'s details.',
        'At the book\'s imagined 100× scale, shard by score range so rank stays cheap: local rank plus the sizes of higher shards. Hash partitions and the NoSQL variant spread writes but turn month-wide reads into scatter-gather.',
      ],
      facts: ['f8', 'f11', 'f17', 'f22', 'f23', 'f24', 'f25', 'f26', 'f28', 'f30', 'f34', 'f39'],
      callouts: [],
      whatChanged: [],
      metrics: [],
      scene: {
        nodes: [
          { ...player, x: 0, y: 4 },
          { ...game, x: 3, y: 1 },
          { ...lbs, x: 4, y: 5 },
          { ...redis, label: 'Redis sorted set', x: 8, y: 2, state: 'active' },
          { id: 'replica', kind: 'replica', label: 'Read replica', x: 11, y: 2, state: 'idle' },
          { id: 'mysql', kind: 'database', label: 'MySQL', sub: 'user + point tables', x: 8, y: 7, state: 'active' },
          { id: 'pcache', kind: 'cache', label: 'Profile cache', sub: 'top 10 details', x: 11, y: 6, state: 'active' },
        ],
        edges: [
          edge('win', 'player', 'game', 'win'),
          edge('upd', 'game', 'lbs', '+1 point'),
          edge('read', 'player', 'lbs', 'top 10 + my rank'),
          edge('zset', 'lbs', 'redis', 'win: ZINCRBY · read: ZREVRANGE'),
          edge('repl', 'redis', 'replica', undefined, { style: 'replication' }),
          edge('pts', 'lbs', 'mysql', 'win: insert point'),
          edge('prof', 'lbs', 'pcache', 'read: names'),
        ],
        packets: [
          packet('win', 'request'),
          packet('upd', 'request', { delayMs: 900 }),
          packet('zset', 'request', { delayMs: 1800 }),
          packet('pts', 'request', { delayMs: 1800 }),
          packet('repl', 'replication', { delayMs: 2600 }),
          packet('read', 'request', { delayMs: 3200 }),
          packet('zset', 'request', { delayMs: 4100 }),
          packet('prof', 'request', { delayMs: 4100 }),
          packet('read', 'response', { reverse: true, delayMs: 5100 }),
        ],
        legend: ['request', 'response', 'replication'],
        caption: 'The full design: first a validated win updates the monthly Redis sorted set and the MySQL point table; then, as a separate path, a read gets the top 10, ranks and profile details.',
      },
    },
  ],
  wwh: {
    why: [
      'The book\'s naive relational design sorts every player to find one rank, which the book estimates takes tens of seconds over millions of rows.',
      'A sorted set keeps scores in order on every write, so updates and rank lookups are logarithmic and a top-10 read is O(log n + m).',
    ],
    when: [
      'Use it when scores change constantly and players expect the top 10 and their own rank in real time.',
      'Use one sorted set per period (for example, per month) when the board resets on a schedule.',
    ],
    whenNot: [
      'Skip it when a batched ranking is acceptable; the book notes a relational database could work as a batch job.',
      'With only a few users, the book starts from a plain table sorted by score, which works for a small data set.',
    ],
    how: [
      'Game servers validate wins and call the leaderboard service, which runs ZINCRBY on the month\'s key.',
      'Read the top 10 with ZREVRANGE 0 9 WITHSCORES and a 0-based position with ZREVRANK; for a shared rank, count the strictly higher scores with ZCOUNT and add 1. Fetch names from MySQL or a top-10 profile cache.',
      'Record every win in a MySQL point table so the board can be rebuilt, and run a read replica for failover.',
      'Past one node, shard by score range so a rank is local rank plus the ZCARD sizes of strictly higher shards.',
    ],
    tradeoffs: [
      'Fixed partitions keep top 10 and rank cheap but need scores spread evenly and users moved between shards.',
      'Hash partitions keep updates simple, but reads wait for the slowest shard and exact rank is not straightforward.',
      'A write-sharded NoSQL index spreads write load, but every month-wide read scatters, index reads can lag writes, and exact rank may give way to a percentile.',
    ],
    facts: ['f8', 'f10', 'f11', 'f12', 'f16', 'f17', 'f18', 'f19', 'f22', 'f23', 'f24', 'f27', 'f28', 'f30', 'f34', 'f35', 'f37', 'f39', 'f42', 'f44'],
  },
  quiz: [
    {
      q: 'In the book\'s naive design, why does `ORDER BY score DESC` on a relational table fail as a real-time rank lookup for millions of players?',
      options: [
        'Relational databases cannot store integer scores',
        'It sorts every player to know one rank, which the book estimates takes tens of seconds; caching fails because scores keep changing',
        'The ORDER BY clause only works on the first 10 rows',
      ],
      answer: 1,
      explain: 'The naive query puts every player in order to find one rank. Over millions of rows the book estimates this takes tens of seconds, and constantly changing data makes caching the result infeasible.',
      facts: ['f11'],
    },
    {
      q: 'In the fixed-partition design, how is one user\'s overall rank computed?',
      options: [
        'Ask every shard for its top 10 and merge them',
        'Their local rank in their score-range shard plus the number of players in all strictly higher-score shards',
        'Hash the user id with CRC16 and read the slot number',
      ],
      answer: 1,
      explain: 'Shards are ordered by score range, so the book adds the local rank to the player counts of higher shards. The book reads those counts with `info keyspace`, but for one sorted set\'s member count `ZCARD` is the right O(1) command.',
      facts: ['f28', 'f42'],
    },
    {
      q: 'Two players have the same score. Using the book\'s tie-break idea, who ranks higher?',
      options: [
        'The player whose latest win has the older timestamp',
        'The player with the alphabetically smaller user id',
        'The player who has played more matches',
      ],
      answer: 0,
      explain: 'Store each user\'s latest win time in a Redis hash. On a tie, the older timestamp ranks higher, because that player reached the score first. The service applies this order itself; the hash does not change the sorted set\'s order.',
      facts: ['f36', 'f38'],
    },
  ],
  sources: [
    { id: 'f1', claim: 'The chapter designs a leaderboard for an online mobile game. A leaderboard shows the ranking of the leading competitors and also shows the user\'s own position on it.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard), Fig. 1' },
    { id: 'f2', claim: 'In the book\'s interview scenario, a user earns one point for each match they win, all players are on the leaderboard, and each month a new tournament starts a new leaderboard.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard)' },
    { id: 'f3', claim: 'The functional requirements are to display the top 10 players and to show a specific user\'s rank. Showing the players four places above and below a user is listed as a bonus.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard)' },
    { id: 'f4', claim: 'The interviewer wants real-time results, or as close as possible, and says a batched history of results is not okay. If two players have the same score, their ranks are the same, and tie-breaking can be discussed if time allows.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard)' },
    { id: 'f5', claim: 'The scenario assumes an average of 5 million daily active users and 25 million monthly active users, with each player playing 10 matches per day on average.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard)' },
    { id: 'f6', claim: 'The book estimates about 500 average score-update QPS (about 50 users per second times 10 games) and assumes the peak is 5 times the average, about 2,500 QPS. It estimates about 50 QPS for fetching the top 10, assuming it loads only when a user first opens the game each day.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard)' },
    { id: 'f7', claim: 'The API has POST /v1/scores to update a score, which should be internal and callable only by game servers, GET /v1/scores to fetch the top 10, and GET /v1/scores/{:user_id} to fetch one user\'s rank.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard), Tables 1–3' },
    { id: 'f8', claim: 'In the high-level design the client tells the game service it won, the game service checks the win is valid and calls the leaderboard service, and the client reads the top 10 and its rank from the leaderboard service. Letting the client set its own score is described as insecure because players could put in a proxy and change scores.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard), Figs. 2–3' },
    { id: 'f9', claim: 'The book leaves out a message queue such as Kafka between the game and leaderboard services because multiple consumers are not an explicit requirement, though a queue might make sense if several services such as analytics or push notifications use the scores.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard), Fig. 4' },
    { id: 'f10', claim: 'The simplest solution stores the monthly leaderboard as a relational table with user_id and score columns. A win inserts the user with 1 point or adds 1 to their score, and ranking sorts the table by score in descending order.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard), Figs. 5–7' },
    { id: 'f11', claim: 'This works for a small data set but becomes very slow with millions of rows, because every player must be sorted into place to know a rank, and duplicate scores mean the rank is not just the user\'s position in the list. The book says a rank operation over millions of rows is going to take tens of seconds, and that caching is also not feasible because the data constantly changes.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard)' },
    { id: 'f12', claim: 'One optimization adds an index and LIMIT 10 to limit how much is scanned, but the book says this does not scale well: finding one user\'s rank still essentially needs a table scan, and there is no straightforward way to rank a user who is not near the top. The book notes a relational database could work as a batch job, which would not meet the real-time requirement.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard)' },
    { id: 'f13', claim: 'Redis is an in-memory key-value store, so reads and writes are fast, and the book calls its sorted set type ideal for leaderboards. Each member has a score, members must be unique, and scores may repeat.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard)' },
    { id: 'f14', claim: 'Internally a sorted set uses two structures: a hash table that maps users to scores and a skip list that maps scores to users.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard), Fig. 8' },
    { id: 'f15', claim: 'The book explains a skip list with a teaching example: a sorted linked list plus levels of indexes, where in its Fig. 9 each new level skips every other node of the level below. In its 5-level example, a search traverses 11 nodes instead of 62 nodes in the base list.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard), Figs. 9–10' },
    { id: 'f16', claim: 'The book says sorted sets beat a relational database here because each element is put in the right order during insert or update and add or find is O(log n), while getting one user\'s rank in SQL needs a nested query that counts the rows whose score is greater than or equal to the user\'s score.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard)' },
    { id: 'f17', claim: 'ZADD inserts or updates a member in O(log n). ZINCRBY adds an increment to a user\'s score, assuming 0 if the user is new, in O(log n). ZRANGE and ZREVRANGE fetch a range in O(log n + m), where m is the number of entries fetched. ZRANK and ZREVRANK return a user\'s position in logarithmic time.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard)' },
    { id: 'f18', claim: 'Every month a new leaderboard sorted set is created, such as leaderboard_feb_2021, and previous ones are moved to historical storage. A win calls ZINCRBY on that month\'s key with an increment of 1.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard), Fig. 11' },
    { id: 'f19', claim: 'The top 10 comes from ZREVRANGE on the month\'s key from 0 to 9 WITHSCORES, and a user\'s position from ZREVRANK. To show 4 players above and below a user ranked 361, the book runs ZREVRANGE from 357 to 365.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard), Figs. 12–14' },
    { id: 'f20', claim: 'In the worst case all 25 million monthly users have won at least one game and so have an entry. Assuming a 24-character id and a 2-byte score, that is 26 bytes per entry and about 650 MB, and the book says one modern Redis server is more than enough even if memory is doubled for skip list and hash overhead.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard)' },
    { id: 'f21', claim: 'The book describes its estimated peak of 2,500 updates per second as well within the performance envelope of a single Redis server.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard)' },
    { id: 'f22', claim: 'Redis supports persistence, but restarting a large instance from disk is slow. Usually Redis is configured with a read replica that is promoted when the main instance fails, and a new read replica is then attached.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard)' },
    { id: 'f23', claim: 'The design also keeps two tables in a relational database like MySQL: a user table with the user ID and display name, and a point table with the user id, score and the timestamp of each win. The point table can support play history and can be used to recreate the Redis leaderboard after an infrastructure failure.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard)' },
    { id: 'f24', claim: 'User names and profile images live in MySQL, and API servers query them to display the leaderboard. If that becomes too inefficient, a user profile cache can hold details for the top 10 players, who are retrieved most frequently.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard), Fig. 15' },
    { id: 'f25', claim: 'After a large-scale Redis cluster failure, a script could go through each user\'s timestamped win entries in MySQL and call ZINCRBY once per entry to recreate the leaderboard offline.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard)' },
    { id: 'f26', claim: 'With 5 million DAU, one Redis cache is enough for storage and QPS. The book then imagines 500 million DAU, 100 times the original scale, where worst-case storage grows to 65 GB and QPS to 250,000, which calls for sharding.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard)' },
    { id: 'f27', claim: 'A fixed partition splits by score range; in the book\'s example, scores run from 1 to 1000 across 10 shards of 100 scores each. Scores should be spread evenly or the ranges adjusted, the application does the sharding, a secondary cache of user ID to score can find a user\'s shard, and a user whose score crosses a range must be moved to the new shard.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard), Fig. 18' },
    { id: 'f28', claim: 'With fixed partitions, the top 10 comes from the shard with the highest scores. A user\'s rank is their local rank in their shard plus the number of players with higher scores in all shards, and a shard\'s player count can be read with the info keyspace command in O(1).', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard)' },
    { id: 'f29', claim: 'A hash partition uses Redis cluster, which is desirable if scores are very clustered. Every key belongs to one of 16384 hash slots, computed as CRC16(key) % 16384, which lets nodes be added or removed without redistributing all the keys. The book\'s Fig. 19 example has 3 nodes holding slots [0, 5500], [5501, 11000] and [11001, 16383].', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard), Fig. 19' },
    { id: 'f30', claim: 'With hash partitions, an update just changes the user\'s score on its shard, but the top 10 needs the top 10 from every shard sorted by the application (scatter-gather), which can be parallelized. Limits: high latency for a very large top K, latency waits for the slowest partition, and no straightforward way to get one user\'s rank. The book leans toward fixed partitions.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard), Fig. 20' },
    { id: 'f31', claim: 'Write-heavy applications need much more memory so writes can be accommodated while a snapshot is created, and the book suggests allocating twice the memory to be safe. Redis-benchmark can measure requests per second on given hardware.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard)' },
    { id: 'f32', claim: 'For a NoSQL alternative, the book wants a store optimized for writes that can efficiently sort items in the same partition by score, and says DynamoDB, Cassandra or MongoDB can be a good fit. Its example uses DynamoDB with a global secondary index, which organizes selected attributes under a different primary key.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard), Fig. 21' },
    { id: 'f33', claim: 'A global secondary index with game_name#{year-month} as the partition key and score as the sort key avoids scanning the whole table, but at high load all of the most recent month\'s data sits in one partition, which becomes a hot partition.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard), Figs. 22–23' },
    { id: 'f34', claim: 'Write sharding appends a partition number (user_id % number_of_partitions) to the partition key. Each partition gets a lighter load, but reading a month means querying all partitions and merging the results, so the book says the partition count, based on write volume or DAU, may need careful benchmarking.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard), Figs. 24–25' },
    { id: 'f35', claim: 'Like the Redis hash partition, the sharded NoSQL design gives no straightforward relative rank, but a percentile could be good enough; the book suggests telling a player they are in the top 10–20% might be better than an exact rank. If score distributions are roughly the same across shards, a cron job could analyze each shard\'s score distribution and cache it.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard)' },
    { id: 'f36', claim: 'A Redis hash can map a user id to the user object shown on the leaderboard, for faster retrieval than the database. Another hash can map a user id to the timestamp of their most recent win, so in a tie the user with the older timestamp ranks higher.', cite: 'SDI2 p.26 (ch26 Real-time Gaming Leaderboard)' },
    { id: 'f37', claim: 'ZREVRANK returns a member\'s rank counting from 0, so the member with the highest score has rank 0. ZRANGE and ZREVRANGE take zero-based start and stop indexes, and both ends are included.', cite: 'Docs: Redis commands ZREVRANK, ZRANGE and ZREVRANGE' },
    { id: 'f38', claim: 'In a Redis sorted set, members with the same score are ordered lexicographically by member name, so tied members still get different positions.', cite: 'Docs: Redis sorted sets (data types guide); Redis ZRANGE' },
    { id: 'f39', claim: 'ZCOUNT returns the number of members whose score is between min and max in O(log n); putting "(" before a bound makes it exclusive, and +inf means no upper limit.', cite: 'Docs: Redis ZCOUNT' },
    { id: 'f40', claim: 'In a typical skip list, each element\'s height is chosen at random: an element in one layer also appears in the next layer up with a fixed probability p, often 1/2 or 1/4, so levels are only roughly halved.', cite: 'Wikipedia: Skip list' },
    { id: 'f41', claim: 'ZSCORE returns a member\'s score in O(1), and Redis sorted-set scores are double-precision floating-point numbers.', cite: 'Docs: Redis ZSCORE; Redis ZADD' },
    { id: 'f42', claim: 'The keyspace section of INFO reports the number of keys in each database, while ZCARD returns the number of members in one sorted set in O(1).', cite: 'Docs: Redis INFO; Redis ZCARD' },
    { id: 'f43', claim: 'Redis Cluster maps each whole key to one hash slot, so a single sorted-set key and all of its members are served by one node.', cite: 'Docs: Redis cluster specification § Key distribution model' },
    { id: 'f44', claim: 'A DynamoDB global secondary index is updated asynchronously from its base table and supports only eventually consistent reads, so a query on the index can miss very recent writes.', cite: 'Docs: Amazon DynamoDB Developer Guide, Using Global Secondary Indexes' },
  ],
}

export default lesson
