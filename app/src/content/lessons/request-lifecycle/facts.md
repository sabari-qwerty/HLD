# The life of a web request: facts

- f1: A client can use DNS to look up the IP address for a web host before downloading the page. — SDI1 p.137
- f2: TCP opens a new connection with a three-way handshake: the sender sends a SYN, the receiver answers with a SYN/ACK, and the sender replies with an ACK, which can already carry application data. — UDS pp.36–37
- f3: TCP retransmits a segment if its acknowledgment is missing when the timer expires. — UDS p.36
- f4: UDP sends discrete datagrams without requiring a connection. — UDS p.41
- f5: UDP does not acknowledge datagrams or guarantee their delivery. — UDS p.41
- f6: TCP can carry a web page as a block of data whose transfer rate adapts to available network capacity. — DDIA pp.298–299
- f7: A DNS cache can save repeated lookups for a host by keeping the name-to-address mapping. — SDI1 p.146
- f8: Shorter round-trip times help TCP make better use of the available network bandwidth. — UDS p.41
- f9: The delay on a network round trip can vary. — DDIA p.298
- f10: Some protocols are built on top of UDP to win back part of TCP's stability and reliability without taking all of it. — UDS p.41
