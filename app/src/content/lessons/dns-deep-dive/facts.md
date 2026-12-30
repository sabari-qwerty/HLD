# DNS deep dive: facts

- f1: A recursive DNS service resolves a query for the client and returns an answer or an error rather than a referral. — RFC 1034 §4.3.1
- f2: On a full cache miss, a root name server can refer the resolver to the name servers for the top-level domain. — UDS p.50
- f3: A top-level domain name server can refer the resolver to the authoritative name servers for a domain. — UDS p.50
- f4: An authoritative server for a domain can return the address record for a host in that domain. — UDS p.50
- f5: An A record holds a 32-bit Internet address (IPv4). — RFC 1035 §3.4.1
- f6: A resolver can answer from its cache and avoid contacting upstream name servers for that query. — UDS p.50
- f7: A DNS record’s time to live (TTL) tells a cache how long it may keep the answer for normal reuse. — UDS p.51
- f8: Shorter TTLs generally increase lookup traffic because caches need to refresh more often. — UDS p.51
- f9: Longer TTLs can delay when clients see DNS record changes. — UDS p.51
- f10: Anycast lets multiple sites share an IP address, with network routing selecting the site that receives each packet. — Wikipedia: Anycast
- f11: A DNS record can list several servers' addresses, and can be reconfigured to remove the address of a failed server; the change takes time to reach clients because DNS entries are cached. — UDS pp.192–193
- f12: Clients that cannot resolve a service name during a DNS outage may be unable to connect to the service. — UDS p.52
- f13: A DNS resolver can cache referrals and use them to choose which servers to ask on a later lookup. — RFC 1034 §5.3.3
