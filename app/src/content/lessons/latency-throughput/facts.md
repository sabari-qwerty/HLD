# Latency and throughput: facts

- f1: Throughput measures how many requests an application processes per unit of time. — UDS p.22
- f2: Client response time measures the elapsed time from sending a request to receiving its reply. — UDS p.22
- f3: A mean response time can hide how slow the tail of the distribution is. — SRE ch "Monitoring Distributed Systems" § Worrying About Your Tail
- f4: The median (p50) is the midpoint of response times ordered from fastest to slowest. — DDIA pp.34–35
- f5: A response-time percentile gives a threshold at or below which at least that percentage of the measured requests finish. — UDS p.321
- f6: When processing capacity is limited, slow requests can make later requests spend longer waiting in the queue. — DDIA pp.35–36
- f7: A request that needs all of its parallel backend calls to finish has to wait for the slowest one. — DDIA p.36
- f8: Measuring response time at the client captures waiting that a timer around server processing can miss. — DDIA p.36
- f9: Averaging percentiles from separate machines or time windows does not give the combined percentile; combine the data by adding the histograms instead. — DDIA p.36
- f10: A histogram records counts of requests in ranges of response times so the spread of the distribution can be seen. — SRE ch "Monitoring Distributed Systems" § Worrying About Your Tail
- f11: The response time a client measures covers processing, network delays and queueing; in the strict sense, latency is just the part where a request sits waiting to be handled. — DDIA p.34
