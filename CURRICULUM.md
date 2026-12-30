# Interactive HLD Learning Platform: Curriculum (v2)

Path: start with one request to one server, end by designing a stock exchange.
This is 117 lessons in 12 modules. v2 merges a gap review by four models: Opus, GPT‑6.2 Sol, Sonnet 5.5 and Gemini Helium. See the decision log at the bottom.

Every lesson uses the same template:
1. **Scenario.** A concrete problem.
2. **Beginner's first attempt.** The naive design.
3. **Where it breaks.** A step-through diagram (Next / Replay).
4. **Why / When / How.** Why it exists, when to use it (and when not), how it fixes the problem.
5. **Trade-offs.**
6. **Quick check.** 2 or 3 questions.

Sources:
- SDI1 = System Design Interview Vol 1
- SDI2 = System Design Interview Vol 2
- DDIA = Designing Data-Intensive Applications
- UDS = Understanding Distributed Systems 2e
- FoSA = Fundamentals of Software Architecture
- ind. = industry-standard topic, not in the books

`★` marks a lesson that is new in v2.

---

## Module 0: How to Think About Design
| # | Lesson | Sources |
|---|---|---|
| 1 | What is HLD + a 4-step framework (requirements, constraints, design, deep dive) | SDI1 ch3, FoSA ch2 |
| 2 | The three goals: reliability, scalability, maintainability + availability in numbers (nines, series vs parallel) | DDIA ch1, UDS ch1, SRE "Embracing Risk" |
| 3 | Back-of-the-envelope estimation (QPS, storage, bandwidth) | SDI1 ch2 |

## Module 1: The Life of One Request
| # | Lesson | Sources |
|---|---|---|
| 4 | Life of a web request: DNS → TCP (vs UDP) → HTTP → response | UDS ch2, ch4–5; SDI1 ch1 |
| 5 ★ | DNS deep dive: recursive resolution, TTL, caching, anycast, DNS failover | UDS ch4, ch15, ch18 |
| 6 | Latency vs throughput, percentiles, tail latency | DDIA ch1 |
| 7 | Secure links: TLS/HTTPS | UDS ch3 |
| 8 | Encoding & schema evolution (JSON, Protobuf, Avro). Moved before APIs | DDIA ch4 |
| 9 | API styles: REST vs RPC/gRPC vs GraphQL | UDS ch5, DDIA ch4 |
| 10 ★ | API contracts: errors, versioning, cursor vs offset pagination | UDS ch5, ind. |
| 11 ★ | Idempotency keys & safe retries | UDS ch5.7, ch13, ch23 |
| 12 | Real-time updates: polling, long polling, SSE, WebSocket. Moved earlier | SDI1 ch12 |
| 13 ★ | Authentication & authorization basics (sessions, tokens, permissions) | ind., UDS ch3 |

## Module 2: Scaling the App Tier (Zero → Millions)
| # | Lesson | Sources |
|---|---|---|
| 14 | Single server → separate web tier and DB | SDI1 ch1 |
| 15 | Vertical vs horizontal scaling | SDI1 ch1, DDIA ch1 |
| 16 | Load balancing: DNS / L4 / L7, health checks | UDS ch18 |
| 17 | Service discovery. Moved next to load balancing | UDS ch4 |
| 18 | Stateless services & session storage | SDI1 ch1 |
| 19 | Caching patterns: cache-aside, read/write-through, write-back, eviction (LRU/LFU) | UDS ch20, SDI1 ch1 |
| 20 ★ | Cache invalidation & failure modes: stampede/thundering herd, hot keys, penetration, avalanche | UDS ch20, SDI1 ch11, ind. |
| 21 | HTTP caching & reverse proxies | UDS ch14 |
| 22 | CDNs (push vs pull) | UDS ch15, SDI1 ch1 |

## Module 3: Storing Data
| # | Lesson | Sources |
|---|---|---|
| 23 | Data models: relational vs document vs graph (SQL vs NoSQL) | DDIA ch2, UDS ch19 |
| 24 ★ | Data modeling from access patterns: normalize vs denormalize, N+1, schema migrations | DDIA ch2, ind. |
| 25 | Storage engines: WAL, hash index, LSM-tree/SSTable + compaction, B-tree | DDIA ch3 |
| 26 | Indexes (single node) | DDIA ch3 |
| 27 ★ | Probabilistic structures: Bloom filter, HyperLogLog, count-min sketch | DDIA ch3, SDI1 ch6, ch9 |
| 28 ★ | Full-text search & inverted indexes | DDIA ch3 (Lucene), ind. |
| 29 ★ | Tries & top-K prefix search | SDI1 ch13 |
| 30 ★ | Geospatial indexes: geohash, quadtree, S2 | SDI2 Proximity, DDIA ch3 |
| 31 | OLTP vs OLAP, warehouses, star schema, column storage | DDIA ch3 |
| 32 | Blob / object storage | UDS ch17, SDI2 S3 |

## Module 4: Replication
| # | Lesson | Sources |
|---|---|---|
| 33 | Why distributed is hard: partial failure, unreliable networks, timeouts. Moved earlier | DDIA ch8, UDS ch6 |
| 34 | Leader–follower replication, sync vs async, failover & **split brain** | DDIA ch5, UDS ch10 |
| 35 | Replication lag: read-your-writes, monotonic reads, consistent prefix | DDIA ch5 |
| 36 | Time & ordering: physical, Lamport, vector clocks. Moved earlier | UDS ch8, DDIA ch8 |
| 37 | Multi-leader replication & conflict resolution (LWW, merge) | DDIA ch5 |
| 38 | Leaderless replication & quorums (N/R/W) and their limits | DDIA ch5, UDS ch11.3 |
| 39 ★ | Dynamo repair: sloppy quorum, hinted handoff, read repair, Merkle-tree anti-entropy | DDIA ch5, UDS ch11, SDI1 ch6 |
| 40 ★ | Gossip, membership & failure detection (heartbeats, phi-accrual) | UDS ch7, ch11, SDI1 ch6 |
| 41 | Multi-region / multi-data-center & geo-routing. Moved after replication | SDI1 ch1, DDIA ch5 |

## Module 5: Partitioning
| # | Lesson | Sources |
|---|---|---|
| 42 | Sharding: range vs hash | DDIA ch6, UDS ch16 |
| 43 ★ | Hot partitions & the celebrity problem (fan-out on write vs read) | DDIA ch6, SDI1 ch11 |
| 44 | Consistent hashing & virtual nodes | SDI1 ch5 |
| 45 ★ | Secondary indexes across shards (local/scatter-gather vs global) | DDIA ch6 |
| 46 | Rebalancing & request routing | DDIA ch6 |
| 47 | Unique ID generation (UUID, ticket server, Snowflake). Comes after clocks | SDI1 ch7 |

## Module 6: Transactions & Consistency (Advanced)
| # | Lesson | Sources |
|---|---|---|
| 48 | ACID & transaction boundaries | DDIA ch7, UDS ch12 |
| 49 ★ | Weak isolation: read committed, snapshot isolation/MVCC, lost updates | DDIA ch7 |
| 50 ★ | Write skew, phantoms & serializability (serial execution, 2PL, SSI) | DDIA ch7 |
| 51 | Consistency spectrum: linearizable → sequential → causal → eventual | DDIA ch9, UDS ch10.3 |
| 52 ★ | **CAP theorem**: a flagship lesson with a live partition demo | DDIA ch9, UDS ch10, SDI1 ch6 |
| 53 ★ | **PACELC**: latency vs consistency when there is no partition | UDS ch10 |
| 54 | Consensus & leader election (Raft), total-order broadcast, ZooKeeper/etcd | UDS ch9–10, DDIA ch9 |
| 55 ★ | Distributed locks, leases & fencing tokens (GC pauses, stale leaders) | DDIA ch8–9 |
| 56 | Coordination avoidance: CRDTs, causal consistency, CALM | UDS ch11 |
| 57 | Distributed transactions: 2PC | DDIA ch9, UDS ch12 |

## Module 7: Async Messaging & Data Processing
| # | Lesson | Sources |
|---|---|---|
| 58 | Message queues: why decouple | UDS ch23, SDI2 MQ |
| 59 | Pub/sub & log-based streaming (Kafka-style) | DDIA ch11 |
| 60 | Delivery guarantees: at-most / at-least / exactly-once | UDS ch23, DDIA ch11 |
| 61 ★ | Poison messages, visibility timeouts & dead-letter queues | UDS ch23 |
| 62 ★ | Backpressure & bounded queues | DDIA ch11, UDS ch23, ch28 |
| 63 | Transactional outbox. Moved after delivery guarantees | UDS ch13.1 |
| 64 | Sagas: compensation, orchestration vs choreography | UDS ch13.2, FoSA ch14 |
| 65 | Batch processing (MapReduce, dataflow engines) | DDIA ch10 |
| 66 ★ | Stream processing: event time, windows, watermarks, late data | DDIA ch11 |
| 67 ★ | CDC, materialized views & CQRS | DDIA ch11–12 |
| 68 ★ | Event sourcing & replay | DDIA ch11 |
| 69 | Lambda vs Kappa, unbundling the database | DDIA ch12 |

## Module 8: Architecture Styles (moved before resiliency)
| # | Lesson | Sources |
|---|---|---|
| 70 | Architecture characteristics (the "-ilities") & trade-off thinking | FoSA ch4–7 |
| 71 | Modularity, coupling, architecture quantum, fitness functions | FoSA ch3, ch6, ch8 |
| 72 | Monolithic styles: layered, pipeline, microkernel | FoSA ch10–12 |
| 73 | Service-based & microservices: boundaries and data ownership | FoSA ch13, ch17; UDS ch21 |
| 74 ★ | API gateway, BFF, sidecars & service mesh | UDS ch21, ch18.3; FoSA ch17 |
| 75 | Event-driven & space-based architecture | FoSA ch14–15 |
| 76 ★ | Migrating a monolith: the strangler fig | FoSA, ind. |
| 77 ★ | Multi-tenancy & noisy neighbors (silo / pool / bridge) | UDS ch26, ind. |
| 78 | Choosing a style + Architecture Decision Records | FoSA ch18–19 |

## Module 9: Resiliency
| # | Lesson | Sources |
|---|---|---|
| 79 | Common failure causes & cascading failures | UDS ch24 |
| 80 | Redundancy & failover | UDS ch25 |
| 81 ★ | Backups & disaster recovery: RPO/RTO, point-in-time restore | DDIA ch7, ind. |
| 82 | Fault isolation: bulkheads, shuffle sharding, cells | UDS ch26 |
| 83 | Timeouts, retries (backoff + jitter), circuit breakers | UDS ch27 |
| 84 ★ | Rate-limiting algorithms: token/leaky bucket, fixed/sliding window | SDI1 ch4, UDS ch28.3 |
| 85 | Load shedding, load leveling, constant work | UDS ch28 |
| 86 | Control plane vs data plane & static stability | UDS ch22 |

## Module 10: Security & Operations
| # | Lesson | Sources |
|---|---|---|
| 87 ★ | Security deep dive: OAuth/OIDC/JWT, mTLS, secrets/KMS, encryption at rest, WAF/DDoS | ind., UDS ch3 |
| 88 | Testing strategies + chaos engineering | UDS ch29, FoSA |
| 89 | CI/CD, safe rollouts & rollbacks | UDS ch30 |
| 90 | Monitoring: metrics, SLIs/SLOs, error budgets, alerting, on-call | UDS ch31 |
| 91 | Observability: logs, traces | UDS ch32 |
| 92 ★ | Cost & capacity modeling (FinOps, storage tiering, egress) | ind. |

## Module 11: Case Studies, Beginner → Advanced
In each case study you sketch your own design first, then step through the book's design. The **Builds on** column lists the earlier lessons each one uses.

**Tier A: Beginner**
| # | Case | Builds on |
|---|---|---|
| 93 | URL shortener | 3, 19, 27, 47 |
| 94 | Rate limiter | 84, 19 |
| 95 | Unique ID generator | 36, 47 |
| 96 | Notification system | 58, 11, 61, 83 |

**Tier B: Intermediate**
| # | Case | Builds on |
|---|---|---|
| 97 | Key-value store (moved up from Tier A) | 38, 39, 40, 44, 52 |
| 98 | Web crawler | 58, 27, 42 |
| 99 | News feed | 19, 43, 59 |
| 100 | Chat system | 12, 34, 17 |
| 101 | Search autocomplete | 29, 19, 65 |
| 102 | Proximity service | 30, 42 |
| 103 | Nearby friends | 12, 59, 30 |

**Tier C: Advanced**
| # | Case | Builds on |
|---|---|---|
| 104 | YouTube | 22, 32 |
| 105 | Google Drive | 32, 35 |
| 106 | Google Maps | 22, 30, 42 |
| 107 | Distributed message queue | 58–62 |
| 108 | Metrics monitoring & alerting | 31, 90 |
| 109 | Ad click event aggregation | 66, 69, 27 |
| 110 | Hotel reservation | 50, 64 |
| 111 | Distributed email service | 32, 12, 28 |
| 112 | S3-like object storage | 32, 39, 44 |
| 113 | Real-time gaming leaderboard | 19, 20 |
| 114 | Payment system (+ double-entry ledger, reconciliation) | 11, 60, 63, 64 |
| 115 | Digital wallet | 50, 68 |
| 116 | Stock exchange | 36, 54, 6 |

## Finale
| # | Lesson | Sources |
|---|---|---|
| 117 | Presenting & defending your design: diagramming, risk analysis | FoSA ch20–21, SDI1 ch3 |

---

## Backlog (nice to have, not in v1 of the platform)
- Connection pooling & HTTP/2–3 (QUIC), webhooks
- Chain replication, NewSQL/Spanner TrueTime
- Time-series DBs
- Data lake / ETL vs ELT
- Data lifecycle & GDPR
- Erasure coding
- Formal verification (TLA+)
- Incident postmortems
- Workflow engines (Temporal)
- Extra case studies: Pastebin, Ticketmaster, Twitter/Instagram, ride-sharing, video conferencing, Google Docs (OT/CRDT), distributed job scheduler

## Decision log: v1 → v2 gap review (2026-12-24)
Reviewers: Opus 5.5 (orchestrator), GPT-6.2 Sol (high), Sonnet 5.5 (medium), Gemini Helium (high). Each read the book text and v1 of this file independently.

- **All 4 agreed, so these were added:**
  - CAP as a standalone lesson
  - Bloom filter / probabilistic structures
  - Dynamo repair (hinted handoff, read repair, Merkle trees)
  - Gossip
  - Distributed locks & fencing
  - Full-text search
  - Tries
  - Geospatial indexes
  - Cache failure modes
  - DLQ & backpressure
  - Idempotency keys
  - Data modeling
  - DNS deep dive
  - Security expansion
- **3 of 4 agreed, so these were added:**
  - PACELC as its own lesson
  - Write skew / SSI split
  - Multi-tenancy
  - Disaster recovery
  - Cost / FinOps
  - API contracts & pagination
  - Hot partitions / celebrity problem
  - Cross-shard secondary indexes
- **Splits:** caching, consistency/CAP, transactions (3 lessons), leaderless replication, stream processing, rate limiting, sagas/outbox, microservices.
- **Reorders:**
  - Failure basics and clocks come before replication and IDs (GPT, Gemini).
  - Secondary indexes come after sharding (all).
  - Service discovery sits next to load balancing (all).
  - Multi-region comes after replication (Sonnet).
  - Outbox comes after delivery guarantees (GPT).
  - Architecture comes before resiliency (Gemini).
  - The KV store case moves to Tier B (Sonnet, Gemini).
  - Encoding comes before APIs (Gemini).
- **Rejected or deferred:**
  - Moving single-node transactions ahead of replication (Gemini). The scaling story reads better first, so transactions stay at the start of Module 6.
  - Cost in Module 0. It was placed in Module 10 so beginners aren't overloaded.
