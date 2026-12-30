# Source Map & Accuracy Rules

This is the reference document for building every lesson. Before writing a lesson, read the pages listed for it here. Every fact in a lesson must trace back to one of those pages.

## 1. Source priority (which source to trust first)
1. **The 5 books.** Use the pages listed in the table below.
2. **Supplementary books** for topics marked 🔴 or 🟡 (see §4). Already added:
   - **SRE** = *Site Reliability Engineering* (Beyer et al., 2016). Free online at sre.google/sre-book; local text in `review/sre/book/<chapter>.md`.
   - **SREW** = *The Site Reliability Workbook* (Beyer et al., 2018). Free online at sre.google/workbook; local text in `review/sre/workbook/<chapter>.md`.
   - Cite these as `SRE ch "Handling Overload" § Load Shedding`. The online edition has no page numbers.
   - **BSRS** = *Building Secure & Reliable Systems* (Adkins et al., Google, 2020). Free online; local text in `review/bsrs/chNN.md` (22 chapters, ~172k words).
   - **BM** = *Building Microservices* 2e (Sam Newman, 2021). Local text in `review/books/BM.txt`; cite PDF page numbers.
   - **APISEC** = *API Security in Action* (Neil Madden, 2020). Local text in `review/books/APISEC.txt`; cite PDF page numbers.
   - ⚠️ **Not citable:** `Database Internals PDF.pdf` and `Streaming Systems PDF.pdf` in ~/Downloads are **Bookey summaries** (~23k and ~15k words), not the real books. Use them only as orientation. The real books are still wanted for lessons 25, 39, 40, 66 and 69.
   - `system-design.pdf` is the roadmap.sh System Design poster. It's used as a coverage checklist only (see BUILD_PLAN §5).
3. **Wikipedia, plus the primary source that Wikipedia cites** (an RFC, paper or official docs). Use these only when the books don't cover the topic, and always say which source you used.
4. **Never** use general memory alone for a number, algorithm step or definition.

## 2. Per-lesson build and test checklist
For each lesson:
- [ ] Read the primary pages. Write `lessons/<id>/facts.md`: each claim gets a citation such as `DDIA p.349`.
- [ ] Beginner's first attempt + the failure that breaks it. Both must come from a scenario in the book wherever possible.
- [ ] Why / When / How + trade-offs. Every bullet in this section needs a citation in `facts.md`.
- [ ] The diagram's numbers (latency, QPS, sizes) are either cited or labelled "illustrative".
- [ ] The quiz answers can be checked against `facts.md`.
- [ ] **Independent fact check.** A reviewer agent reads only the cited pages and the lesson, then flags any claim it can't find in those pages. Fix the lesson before it's marked done.
- [ ] **UI test.** Every step plays forward and replays, the quiz scores correctly, and the page works at mobile width.

## 3. Lesson → source table
Page numbers are **PDF page numbers**, so you can open them directly in a PDF viewer.
- DDIA: printed page ≈ PDF page − 22
- UDS: printed page ≈ PDF page − 18
- SDI1: there are no printed page numbers; use the PDF page.

Coverage key:
- 🟢 The books have a dedicated chapter or section.
- 🟡 The books cover it partially, so use the supplement as well.
- 🔴 The books are thin here; a reference book is needed (see §4).

| # | Lesson | Book coverage | Primary pages (PDF page numbers) | Supplement |
|---|---|---|---|---|
| 1 | 4-step framework | 🟢 strong (SDI1 ch3) | **SDI1** pp. 34, 44, 111, 134; **DDIA** pp. 336, 352, 398, 458 |  |
| 2 | Reliability/scalability/maintain. | 🟢 strong | **FoSA** pp. 59, 80, 115, 178; **DDIA** pp. 18, 26, 30, 42; **UDS** pp. 5, 41, 288, 323; **SDI1** pp. 149, 160, 246, 267 |  |
| 3 | Estimation | 🟢 strong | **SDI1** pp. 34, 39, 40, 247 |  |
| 4 | Request lifecycle | 🟢 strong | **UDS** pp. 36, 41, 192, 193; **DDIA** pp. 298, 299, 384, 449; **SDI1** pp. 23, 137, 146, 218 |  |
| 5 | DNS deep dive | 🟡 partial | **UDS** pp. 50, 51, 52, 192; **SDI1** pp. 52, 64, 137, 146; **DDIA** pp. 52, 143, 384, 404; **FoSA** pp. 29, 132, 177, 252 | Wikipedia: Domain Name System, Anycast; RFC 1034/1035 |
| 6 | Latency/percentiles | 🟢 strong | **DDIA** pp. 35, 36, 104, 269; **UDS** pp. 22, 111, 321, 329; **FoSA** pp. 103, 196, 245, 249 | SRE: monitoring-distributed-systems (§ Worrying About Your Tail) |
| 7 | TLS | 🟢 strong | **UDS** pp. 43, 44, 47, 50; **SDI1** pp. 198, 221, 239, 262 | BSRS ch11 (publicly trusted CA) |
| 8 | Encoding/schema evo | 🟢 strong | **DDIA** pp. 143, 144, 145, 159 |  |
| 9 | REST/RPC/GraphQL | 🟢 strong | **DDIA** pp. 106, 151, 153, 154; **FoSA** pp. 8, 111, 153, 258; **UDS** pp. 54, 55, 191, 222; **SDI1** pp. 198, 262, 265, 267 |  |
| 10 | API contracts/pagination | 🟡 partial | **UDS** pp. 60, 61, 62, 190; **SDI1** pp. 18, 53, 96, 97; **DDIA** pp. 132, 154, 160; **FoSA** pp. 107, 139, 232 |  |
| 11 | Idempotency | 🟢 strong (UDS §5.7) | **UDS** pp. 59, 64, 65, 66; **DDIA** pp. 483, 484, 486, 491 |  |
| 12 | Polling/WebSocket/SSE | 🟢 strong (SDI1 ch12 (polling/WebSocket); SSE → Wikipedia) | **SDI1** pp. 180, 182, 183, 259 | Wikipedia: Server-sent events, WebSocket; MDN EventSource; RFC 6455 |
| 13 | AuthN/AuthZ | 🟢 strong (+APISEC) | **SDI1** pp. 54, 55, 57, 169; **DDIA** pp. 316, 317, 322, 362; **UDS** pp. 44, 46, 223, 224; **FoSA** pp. 51, 156, 200, 250 | Wikipedia: OAuth, OpenID Connect, JSON Web Token; RFC 6749/7519; APISEC ch4 session cookies, ch5–6 tokens/JWT, ch7 OAuth2/OIDC, ch8 access control |
| 14 | Single server -> tiers | 🟢 strong | **SDI1** pp. 6, 10, 20, 89 |  |
| 15 | Vertical vs horizontal | 🟢 strong | **SDI1** pp. 9, 28, 176, 265; **UDS** pp. 159, 187, 269, 337; **DDIA** pp. 37, 164, 167, 378; **FoSA** pp. 78, 177, 178 |  |
| 16 | Load balancing | 🟢 strong | **UDS** pp. 190, 191, 194, 196; **SDI1** pp. 10, 250, 253, 260 | SRE: load-balancing-frontend, load-balancing-datacenter |
| 17 | Service discovery | 🟢 strong (UDS ch4) | **FoSA** pp. 128, 136, 214, 223; **DDIA** pp. 227, 233, 327, 384; **SDI1** pp. 185, 190, 194, 198; **UDS** pp. 51, 52, 189, 190 |  |
| 18 | Stateless services | 🟢 strong | **SDI1** pp. 20, 21, 67, 184; **UDS** pp. 187, 196, 223, 266; **DDIA** pp. 383, 417, 478, 479; **FoSA** pp. 234, 242, 250, 255 |  |
| 19 | Caching patterns | 🟢 strong | **SDI1** pp. 15, 16, 175, 214; **FoSA** pp. 189, 193, 194, 195; **UDS** pp. 210, 211, 212, 213; **DDIA** pp. 25, 118, 350, 398 |  |
| 20 | Cache failure modes | 🟢 strong (+SRE) | **UDS** pp. 176, 177, 197, 212; **DDIA** pp. 219, 310, 328 | Wikipedia: Cache stampede, Thundering herd problem; SRE: addressing-cascading-failures § Slow Startup and Cold Caching |
| 21 | HTTP caching/reverse proxy | 🟢 strong (UDS ch14) | **UDS** pp. 163, 164, 166, 167 |  |
| 22 | CDN | 🟢 strong | **SDI1** pp. 17, 18, 222, 223; **UDS** pp. 169, 170, 171, 172 |  |
| 23 | Data models SQL/NoSQL | 🟢 strong | **DDIA** pp. 49, 63, 70, 434; **UDS** pp. 203, 204, 206, 222; **SDI1** pp. 8, 22, 33, 256 |  |
| 24 | Data modeling | 🟢 strong | **DDIA** pp. 419, 420, 479, 481 |  |
| 25 | Storage engines | 🟢 strong | **DDIA** pp. 99, 102, 103, 104 |  |
| 26 | Indexes | 🟢 strong | **DDIA** pp. 105, 106, 222, 421 |  |
| 27 | Bloom/HLL/CMS | 🟢 strong (SDI1 ch6/ch9 (Bloom); HLL/CMS → Wikipedia) | **SDI1** pp. 106, 126, 131, 138; **DDIA** pp. 99, 472 | Wikipedia: Bloom filter, HyperLogLog, Count–min sketch |
| 28 | Inverted index/FTS | 🟡 partial | **DDIA** pp. 99, 421, 460, 461 | Wikipedia: Inverted index, tf–idf, Okapi BM25 |
| 29 | Trie | 🟢 strong (SDI1 ch13) | **SDI1** pp. 206, 209, 212, 215; **DDIA** pp. 78, 80, 182, 352 | Wikipedia: Trie |
| 30 | Geospatial | 🟡 partial | **DDIA** pp. 106, 446 | SDI2 ch17 Proximity Service (OCR) + Wikipedia: Geohash, Quadtree, S2 Geometry |
| 31 | OLTP vs OLAP | 🟢 strong | **DDIA** pp. 110, 111, 112, 120 |  |
| 32 | Blob storage | 🟢 strong | **SDI1** pp. 223, 250, 260, 263; **UDS** pp. 181, 182, 185, 303 |  |
| 33 | Partial failure | 🟢 strong | **DDIA** pp. 289, 293, 295, 324; **UDS** pp. 79, 271, 272, 273 |  |
| 34 | Leader-follower/split brain | 🟢 strong | **DDIA** pp. 170, 172, 173, 380; **UDS** pp. 90, 98, 104, 201 |  |
| 35 | Replication lag | 🟢 strong | **DDIA** pp. 178, 180, 181, 209 |  |
| 36 | Clocks | 🟢 strong | **DDIA** pp. 302, 303, 358, 359; **UDS** pp. 82, 83, 85, 86; **SDI1** pp. 97, 98, 99 |  |
| 37 | Multi-leader | 🟢 strong | **DDIA** pp. 185, 186, 189, 346 |  |
| 38 | Leaderless/quorum | 🟢 strong | **DDIA** pp. 195, 199, 346, 347 |  |
| 39 | Dynamo repair | 🟢 strong | **DDIA** pp. 194, 195, 199, 200; **SDI1** pp. 101, 102, 103, 109; **UDS** pp. 119, 122, 123 |  |
| 40 | Gossip/failure detection | 🟢 strong (UDS ch7, SDI1 ch6) | **DDIA** pp. 289, 327, 404, 423; **UDS** pp. 79, 80, 91, 115; **FoSA** pp. 199, 208, 211, 216; **SDI1** pp. 100, 101, 195, 260 | Wikipedia: Gossip protocol; Hayashibara et al. 'The φ Accrual Failure Detector' (2004) |
| 41 | Multi-region | 🟢 strong | **DDIA** pp. 184, 185, 200, 348; **SDI1** pp. 23, 24, 103, 114; **UDS** pp. 170, 172, 263, 316 |  |
| 42 | Sharding | 🟢 strong | **DDIA** pp. 215, 222, 225, 226; **UDS** pp. 174, 176, 177, 266; **FoSA** pp. 84, 86, 87, 88; **SDI1** pp. 28, 29, 30, 90 |  |
| 43 | Hot partition/celebrity | 🟢 strong | **DDIA** pp. 219, 261, 417, 418; **SDI1** pp. 30, 172, 173, 196 |  |
| 44 | Consistent hashing | 🟢 strong | **SDI1** pp. 75, 80, 82, 93; **DDIA** pp. 218, 226, 231, 232 |  |
| 45 | Secondary idx across shards | 🟢 strong | **DDIA** pp. 220, 221, 222, 231 |  |
| 46 | Rebalancing/routing | 🟢 strong | **DDIA** pp. 9, 223, 226, 227; **UDS** pp. 176, 202, 213, 240 |  |
| 47 | Unique IDs | 🟢 strong | **SDI1** pp. 112, 114, 117, 128; **DDIA** pp. 113, 188, 308, 356 |  |
| 48 | ACID | 🟢 strong | **DDIA** pp. 237, 238, 239, 240; **UDS** pp. 130, 137, 148, 151 |  |
| 49 | Weak isolation/MVCC | 🟢 strong | **DDIA** pp. 252, 255, 258, 280 |  |
| 50 | Write skew/SSI | 🟢 strong | **DDIA** pp. 264, 265, 274, 280 |  |
| 51 | Consistency spectrum | 🟢 strong | **DDIA** pp. 342, 345, 354, 364; **UDS** pp. 104, 105, 125, 126 |  |
| 52 | CAP | 🟢 strong (DDIA ch9 'The CAP theorem', UDS §10.3) | **DDIA** pp. 349, 355, 390, 443; **UDS** pp. 106, 107, 113; **SDI1** pp. 90 |  |
| 53 | PACELC | 🔴 thin | **UDS** pp. 74, 107 | Wikipedia: PACELC theorem; Abadi, 'Consistency Tradeoffs in Modern Distributed Database System Design' (2012) |
| 54 | Consensus/Raft | 🟢 strong | **DDIA** pp. 378, 379, 382, 384; **UDS** pp. 95, 100, 113, 140 |  |
| 55 | Locks/leases/fencing | 🟢 strong | **DDIA** pp. 3, 309, 316, 317; **UDS** pp. 93, 134, 307, 311 |  |
| 56 | CRDT/causal/CALM | 🟢 strong (UDS ch11) | **UDS** pp. 118, 123, 124, 154; **DDIA** pp. 189, 207, 211 |  |
| 57 | 2PC | 🟢 strong | **DDIA** pp. 368, 369, 370, 371; **UDS** pp. 138, 139, 145, 149 |  |
| 58 | Message queues | 🟢 strong | **DDIA** pp. 155, 344, 451, 452; **FoSA** pp. 28, 149, 169, 172; **SDI1** pp. 25, 142, 159, 234; **UDS** pp. 239, 240, 241, 242 |  |
| 59 | Pub/sub & logs | 🟢 strong | **DDIA** pp. 464, 473, 487, 488; **FoSA** pp. 28, 118, 248, 262; **SDI1** pp. 25, 168, 171, 196; **UDS** pp. 148, 237, 238, 318 |  |
| 60 | Delivery guarantees | 🟢 strong (UDS §23.1–23.2) | **DDIA** pp. 373, 482, 483, 491; **UDS** pp. 8, 240, 241 |  |
| 61 | DLQ/poison | 🟡 partial | **UDS** pp. 242, 243, 265, 266 | Wikipedia: Dead letter queue; AWS SQS dead-letter queue docs |
| 62 | Backpressure | 🟢 strong (UDS §23.4, DDIA ch11) | **UDS** pp. 38, 242, 243, 280; **DDIA** pp. 449, 451, 475, 476; **FoSA** pp. 154, 163, 245, 262 | SRE: addressing-cascading-failures § Queue Management |
| 63 | Outbox | 🟢 strong (UDS §13.1) | **UDS** pp. 146, 147, 148, 238 |  |
| 64 | Sagas | 🟢 strong | **FoSA** pp. 147, 201, 216, 222; **UDS** pp. 148, 149, 154, 330 | BM ch6 Workflow (sagas: orchestration vs choreography) |
| 65 | Batch/MapReduce | 🟢 strong | **DDIA** pp. 400, 421, 426, 429 | SRE: data-processing-pipelines |
| 66 | Stream windows | 🟢 strong | **DDIA** pp. 476, 477, 478, 482; **SDI1** pp. 58, 60, 61, 69; **UDS** pp. 40, 284, 285, 325 |  |
| 67 | CDC/MV/CQRS | 🟢 strong | **DDIA** pp. 120, 462, 473, 489 |  |
| 68 | Event sourcing | 🟢 strong (DDIA ch11) | **DDIA** pp. 464, 465, 469, 488 |  |
| 69 | Lambda/Kappa/unbundling | 🔴 thin | — | Wikipedia: Lambda architecture; Kreps, 'Questioning the Lambda Architecture' (2014) |
| 70 | Arch characteristics | 🟢 strong | **FoSA** pp. 48, 62, 63, 64 |  |
| 71 | Modularity/coupling | 🟢 strong | **FoSA** pp. 41, 43, 44, 76 |  |
| 72 | Layered/pipeline/microkernel | 🟢 strong | **FoSA** pp. 125, 127, 128, 261 |  |
| 73 | Service-based/microservices | 🟢 strong | **FoSA** pp. 139, 210, 216, 263 | BM ch1–2 (what/model microservices) |
| 74 | Gateway/mesh | 🟢 strong (+BM) | **UDS** pp. 197, 220, 225, 235; **FoSA** pp. 212, 213, 214, 250; **SDI1** pp. 54 | Wikipedia: Service mesh; microservices.io API gateway / BFF patterns; BM ch5 (API gateway), ch14 (BFF), service mesh sections |
| 75 | Event-driven/space-based | 🟢 strong | **FoSA** pp. 149, 163, 174, 262 |  |
| 76 | Strangler fig | 🟢 strong (+BM) | **DDIA** pp. 82, 330, 391, 468; **FoSA** pp. 17, 89, 229, 231; **UDS** pp. 184, 304 | Martin Fowler, 'StranglerFigApplication' (bliki); Wikipedia: Strangler fig pattern; BM ch3 Splitting the Monolith (strangler fig) |
| 77 | Multi-tenancy | 🔴 thin | **DDIA** pp. 289, 297, 299, 429 | Wikipedia: Multitenancy; AWS SaaS Lens (silo/pool/bridge) |
| 78 | Choosing style/ADR | 🟢 strong | **FoSA** pp. 173, 226, 256, 264; **DDIA** pp. 385, 391, 441, 443 |  |
| 79 | Failure causes/cascade | 🟢 strong (+SRE) | **UDS** pp. 8, 255, 256, 271; **SDI1** pp. 16, 114, 185, 251; **DDIA** pp. 29, 191, 295 | SRE: addressing-cascading-failures (causes, triggering conditions) |
| 80 | Redundancy/failover | 🟢 strong | **DDIA** pp. 28, 172, 174, 387; **UDS** pp. 250, 261, 262, 265; **SDI1** pp. 9, 11, 147, 260 |  |
| 81 | Backup/DR | 🟢 strong (+SRE) | **DDIA** pp. 241, 251, 442, 449; **FoSA** pp. 49, 72, 76, 210; **UDS** pp. 11, 184, 201, 346 | Wikipedia: Disaster recovery, Recovery point objective, Recovery time objective; SRE: data-integrity (backups vs restores, RPO/RTO); BSRS ch9 Design for Recovery, ch16 Disaster Planning |
| 82 | Bulkhead/shuffle/cells | 🟢 strong (UDS ch26) | **UDS** pp. 266, 268, 269, 289; **DDIA** pp. 121, 179, 298 |  |
| 83 | Timeout/retry/breaker | 🟢 strong | **UDS** pp. 272, 273, 274, 275; **DDIA** pp. 173, 246, 295, 298; **SDI1** pp. 163, 182, 240, 241 | SRE: addressing-cascading-failures § Retries, § Latency and Deadlines; BM ch12 Resiliency |
| 84 | Rate limit algos | 🟢 strong | **SDI1** pp. 52, 54, 64, 69 | APISEC §3 rate limiting |
| 85 | Load shedding/leveling | 🟢 strong (+SRE) | **UDS** pp. 8, 280, 288, 289 | SRE: handling-overload; SREW: managing-load, overload; BSRS ch10 Mitigating DoS |
| 86 | Control/data plane | 🟢 strong | **UDS** pp. 228, 229, 230, 232 |  |
| 87 | Security deep dive | 🟢 strong (+APISEC, BSRS) | **DDIA** pp. 304, 319, 320, 422; **UDS** pp. 171, 197, 256, 282; **FoSA** pp. 100, 104, 106, 142 | Wikipedia: Mutual authentication (mTLS), Key management, Web application firewall, DDoS; OWASP Top 10; APISEC ch7–11 (OAuth, capabilities, mTLS in k8s); BSRS ch5 least privilege, ch10 DoS mitigation, ch11 CA |
| 88 | Testing/chaos | 🟢 strong | **UDS** pp. 298, 299, 301, 324; **FoSA** pp. 16, 68, 73, 74 | SRE: testing-reliability; addressing-cascading-failures § Testing; BM ch9 Testing; BSRS ch13 Testing Code |
| 89 | CI/CD | 🟢 strong (UDS ch30) | **UDS** pp. 307, 308, 311, 312; **FoSA** pp. 15, 107, 139, 147; **DDIA** pp. 236, 365, 375 | SRE: release-engineering; SREW: canarying-releases; BM ch7–8 Build/Deployment; BSRS ch14 Deploying Code |
| 90 | Monitoring/SLO | 🟢 strong | **UDS** pp. 319, 322, 325, 326; **DDIA** pp. 35, 36, 199, 450; **FoSA** pp. 35, 36, 37, 65; **SDI1** pp. 26, 61, 161, 172 | SRE: service-level-objectives, monitoring-distributed-systems, practical-alerting, embracing-risk (error budgets); SREW: implementing-slos, alerting-on-slos, error-budget-policy, on-call |
| 91 | Observability | 🟢 strong | **UDS** pp. 334, 337, 338, 339 | SREW: monitoring; BM ch10 From Monitoring to Observability; BSRS ch15 Investigating Systems |
| 92 | Cost/FinOps | 🟡 partial | **FoSA** pp. 56, 106, 146, 245; **DDIA** pp. 30, 300, 427, 428; **UDS** pp. 195, 202, 282, 337; **SDI1** pp. 51, 222, 239, 243 | Wikipedia: FinOps; cloud provider pricing pages (illustrative only) |
| 117 | Presenting design | 🟢 strong | **FoSA** pp. 236, 237, 240, 242; **DDIA** pp. 18, 50, 131, 428 | SREW: non-abstract-design (NALSD) |

### Case studies (lessons 93–116)
These come straight from the case-study chapters, so they need no keyword mapping.

| # | Case | Source |
|---|---|---|
| 93 | URL shortener | SDI1 ch8 (PDF p.119–131) |
| 94 | Rate limiter | SDI1 ch4 (p.51–70) |
| 95 | Unique ID | SDI1 ch7 (p.110–118) |
| 96 | Notification | SDI1 ch10 (p.151–165) |
| 97 | Key-value store | SDI1 ch6 (p.87–109) |
| 98 | Web crawler | SDI1 ch9 (p.132–150) |
| 99 | News feed | SDI1 ch11 (p.166–177) |
| 100 | Chat | SDI1 ch12 (p.178–199) |
| 101 | Autocomplete | SDI1 ch13 (p.200–219) |
| 104 | YouTube | SDI1 ch14 (p.220–243) |
| 105 | Google Drive | SDI1 ch15 (p.244–263) |
| 102, 103, 106–116 | Vol 2 cases | **SDI2**: in the scanned PDF, page *N* is chapter *N*. Proximity 17 · Nearby friends 18 · Maps 19 · Message queue 20 · Metrics 21 · Ad click 22 · Hotel 23 · Email 24 · S3 25 · Leaderboard 26 · Payment 27 · Wallet 28 · Stock exchange 29 |

**SDI2 note:** this PDF is images only. OCR text for every chapter is in `review/sdi2-ocr/chNN.txt` (about 110k words). A spot check against the page images found that the words come out accurate but **some lines go missing and spaces get dropped**. Use the OCR only to find the right passage, then read the page image itself before citing a fact. To get the images: `pdfimages -j -f N -l N <vol2.pdf> out`.

Lesson 117 (presenting your design): FoSA ch20–21, plus SDI1 ch3.

## 4. Gaps: topics where a reference book helps
These lessons are 🔴 or 🟡 in the books. Until a book is supplied, they fall back to Wikipedia plus the primary source it cites.

| Lessons | Topic | Suggested reference (any one) |
|---|---|---|
| 13, 87 | Security (OAuth/OIDC, JWT, mTLS, KMS, WAF) | ✅ **Added**: APISEC + BSRS |
| 28 | Search / inverted index / ranking | *Introduction to Information Retrieval* (Manning; free online), or *Relevant Search* |
| 20, 79, 81, 90 | Cascades, cache storms, DR, SLOs, error budgets | ✅ **Added**: SRE + SREW, free online versions (`review/sre/`) |
| 74, 76, 77 | API gateway, service mesh, strangler fig, multi-tenancy | ✅ **Added**: BM covers 74 and 76. Multi-tenancy (77) is still thin; use UDS ch26 + AWS SaaS Lens |
| 66, 69 | Windows, watermarks, Lambda/Kappa | ⚠️ Only a Bookey summary was supplied. Need the real *Streaming Systems*; until then use DDIA ch11 + SDI2 ch22 + Akidau's free articles 'Streaming 101/102' (O'Reilly Radar) |
| 25, 40 | Storage internals, gossip, failure detectors | ⚠️ Only a Bookey summary was supplied. Optional: DDIA ch3 + UDS ch7 + SDI1 ch6 are enough |
| 30 | Geospatial (geohash, quadtree, S2) | ✅ Covered by SDI2 ch17–19 (geohash, quadtree); no book needed |
| 92 | Cost / FinOps | *Cloud FinOps* (Storment & Fuller) |
