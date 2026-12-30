/** Short, plain definitions in our own words. No numbers: anything quantitative belongs in a cited lesson. */
export interface GlossaryTerm {
  id: string
  term: string
  aliases?: string[]
  definition: string
  /** Curriculum slug of the lesson that teaches it. */
  lesson: string
}

export const glossary: GlossaryTerm[] = [
  { id: 'acid', term: 'ACID', definition: 'Atomicity, consistency, isolation and durability: the usual guarantees of a database transaction.', lesson: 'acid-transaction-boundaries' },
  { id: 'availability', term: 'Availability', definition: 'The share of time, or of requests, for which a system does its job.', lesson: 'the-three-goals' },
  { id: 'backpressure', term: 'Backpressure', definition: 'A consumer signalling a producer to slow down, so work does not pile up without limit.', lesson: 'backpressure-bounded-queues' },
  { id: 'bloom-filter', term: 'Bloom filter', definition: 'A compact set that can wrongly say an item is present, but never misses one that was added.', lesson: 'bloom-filters-sketches' },
  { id: 'cache', term: 'Cache', definition: 'A fast store holding copies of data so that repeat reads skip the slower source.', lesson: 'caching-patterns' },
  { id: 'cap-theorem', term: 'CAP theorem', definition: 'During a network partition, a replicated system has to give up either linearizable consistency or availability.', lesson: 'cap-theorem' },
  { id: 'cdn', term: 'CDN', aliases: ['content delivery network'], definition: 'Servers spread across many places that serve cached content from close to the user.', lesson: 'cdns' },
  { id: 'consensus', term: 'Consensus', definition: 'Getting a group of nodes to agree on a value even when some of them fail.', lesson: 'consensus-leader-election' },
  { id: 'consistent-hashing', term: 'Consistent hashing', definition: 'A way of assigning keys to nodes so that adding or removing a node moves only some of the keys.', lesson: 'consistent-hashing' },
  { id: 'dns', term: 'DNS', aliases: ['domain name system'], definition: 'The system that translates a domain name into records such as an IP address.', lesson: 'dns-deep-dive' },
  { id: 'idempotency', term: 'Idempotency', definition: 'Doing an operation again has the same effect as doing it once, which makes retries safe.', lesson: 'idempotency-keys-safe-retries' },
  { id: 'index', term: 'Index', definition: 'An extra structure that speeds up lookups at the cost of more work on every write.', lesson: 'indexes' },
  { id: 'latency', term: 'Latency', definition: 'How long one request takes, as seen by whoever is waiting for it.', lesson: 'latency-throughput' },
  { id: 'load-balancer', term: 'Load balancer', definition: 'A component that spreads incoming requests over several servers and avoids unhealthy ones.', lesson: 'load-balancing' },
  { id: 'message-queue', term: 'Message queue', definition: 'A buffer that lets a producer hand work to a consumer without waiting for it to be done.', lesson: 'message-queues' },
  { id: 'percentile', term: 'Percentile', aliases: ['tail latency'], definition: 'The value that a given share of measurements fall at or below; high percentiles describe the slowest requests.', lesson: 'latency-throughput' },
  { id: 'quorum', term: 'Quorum', definition: 'The minimum number of replicas that must respond before a read or write counts.', lesson: 'leaderless-replication-quorums' },
  { id: 'rate-limiting', term: 'Rate limiting', definition: 'Capping how many requests a client may make in a period of time.', lesson: 'rate-limiting-algorithms' },
  { id: 'replication', term: 'Replication', definition: 'Keeping copies of the same data on more than one machine.', lesson: 'leader-follower-replication' },
  { id: 'saga', term: 'Saga', definition: 'A long transaction split into local steps, each with an action that undoes it if a later step fails.', lesson: 'sagas' },
  { id: 'sharding', term: 'Sharding', aliases: ['partitioning'], definition: 'Splitting a dataset so that each machine holds only part of it.', lesson: 'sharding' },
  { id: 'throughput', term: 'Throughput', definition: 'How much work a system completes in a unit of time.', lesson: 'latency-throughput' },
  { id: 'tls', term: 'TLS', aliases: ['https', 'transport layer security'], definition: 'The protocol that encrypts a connection and lets the client verify who it is talking to.', lesson: 'secure-links' },
  { id: 'ttl', term: 'TTL', aliases: ['time to live'], definition: 'How long a cached entry may be used before it has to be fetched again.', lesson: 'caching-patterns' },
  { id: 'websocket', term: 'WebSocket', definition: 'A long-lived connection over which client and server can both send messages at any time.', lesson: 'real-time-updates' },
]
