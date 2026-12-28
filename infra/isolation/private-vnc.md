# Private VNC on asus-rogzephyrus

Proposal only. Apply after approval during the maintenance window. The Dec 28 inspection found 12 endpoints on kompyutah-prod (10.0.7.0/24), including unrelated services. Docker occupied 10.0.0.0/21 and 172.17.0.0/16. Tailscale table 52 carried both ranges. Neither proposed subnet overlapped a listed route or Docker network. Repeat the checks before cutover and abort on overlap, unexpected port owners or changed routing.

## Network

Use two IPv4-only internal Docker bridges. Keep their normal gateway addresses. The Docker isolated gateway mode removes the host address needed for VNC. Do not publish any ports. These commands are for the approved rollout only.

```sh
docker network create --internal --driver bridge --subnet 172.30.240.0/30 --gateway 172.30.240.1 --opt com.docker.network.bridge.name=br-kj-vnc kj-vnc
docker network create --internal --driver bridge --subnet 172.30.240.8/29 --gateway 172.30.240.9 --opt com.docker.network.bridge.name=br-kj-front kj-vnc-front
```

| Component | Back bridge | Front bridge |
|---|---|---|
| Native guest listener | 172.30.240.1 | None |
| HAProxy TCP relay | 172.30.240.2 | 172.30.240.10 |
| Web HTTP proxy | None | 172.30.240.11 |
| Realtime WebSocket proxy | None | 172.30.240.12 |

Declare both networks external in the deployment and persist the static assignments across redeploys. Keep web and realtime on their existing application network too. Use stop-before-start replacement for fixed IPs. Attach the relay only to these two bridges. Run HAProxy 3.2 Alpine as non-root with all capabilities dropped, no-new-privileges, read-only filesystem, no Docker socket, no published ports, and vnc-relay.cfg mounted read-only as /usr/local/etc/haproxy/haproxy.cfg. Pin the tested image digest sha256:b0277d2d1dd31051fc74fe5f81b3ed1c9df10046b43a5ec3cf7eb3ce1e7a7d62. Allow at least 8192 open files. The relay accepts only web and realtime and preserves the destination port. Both still authorize the user before dialing.

Load host-agent.env in the native agent. Publish 172.30.240.10 as the VNC host and set VNC_PROXY_HOSTS=172.30.240.10 on web and realtime. Bind guest listeners only to 172.30.240.1. Keep REALTIME_VNC=dial. Check the native agent via its local health endpoint and NATS heartbeat. The legacy prove-vnc-host script assumes port 3010 shares the display address and does not apply to this topology.

## Host firewall

Host-bound traffic uses INPUT. The existing DOCKER-USER LAN drop applies to forwarding. Leave it and all route, mark, NAT and split-tunnel settings untouched. Local lookup at priority 0 handles .1 and the connected /30 in main handles replies via priority 5206, ahead of Tailscale 5270. The UID 65532 rule at 5200 stays intact. Cloudflared owns wildcard TCP 20241. Reserve it even if temporarily free.

Before binding any listener, install the following once using the existing iptables-nft backend. Abort if the chain already exists. The two jumps must precede ts-input and UFW accepts. They block other interfaces, local loopback and other host services on the back bridge. The frontend gateway also rejects container access to host services.

```sh
iptables -w -N KJ_VNC_IN
iptables -w -A KJ_VNC_IN -i br-kj-vnc -s 172.30.240.2/32 -d 172.30.240.1/32 -p tcp -m multiport --dports 20000:20240,20242:20999 -m conntrack --ctstate NEW,ESTABLISHED -j ACCEPT
iptables -w -A KJ_VNC_IN -j DROP
iptables -w -I INPUT 1 -i br-kj-front -j DROP
iptables -w -I INPUT 1 -i br-kj-vnc -j KJ_VNC_IN
iptables -w -I INPUT 1 -d 172.30.240.1/32 -j KJ_VNC_IN
```

Persist these scoped rules through a root-owned pre-start unit ordered after Docker, UFW and Tailscale and before agent admission. Verify rule order and counters after restart or firewall reload. Fail closed by keeping listeners stopped until the checks pass. Restrict Docker network attach privileges to administrators. Host root and Docker administrators remain trusted.

## Canary and reversal

Check bridge membership, listener addresses, relay configuration and INPUT order. From a canary owner verify HTTP 200 and RFB before and after restore. Verify anonymous 401, stranger 403, rejected targets 409, and that only the relay can open a canary listener. Confirm no relay socket on 20241 and no change to the tunnel, policy rules or LAN block. Stop and delete the canary. Stop on any failed check.

For rollback stop admission, guests, agent and relay first. Remove the new network attachments and disable the scoped pre-start unit. With listeners closed, remove only the added rules and empty networks, then follow the database and volume reversal in README.md.

```sh
iptables -w -D INPUT -d 172.30.240.1/32 -j KJ_VNC_IN
iptables -w -D INPUT -i br-kj-vnc -j KJ_VNC_IN
iptables -w -D INPUT -i br-kj-front -j DROP
iptables -w -F KJ_VNC_IN
iptables -w -X KJ_VNC_IN
docker network rm kj-vnc-front kj-vnc
```
