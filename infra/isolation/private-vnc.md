# Private desktop display deployment

Keep the inventory for `<PROD_HOST>` outside version control. Render [the agent environment](host-agent.env.example) and [the TCP relay configuration](vnc-relay.cfg.example) into private files. Reject unresolved placeholders before installation.

| Setting | Source |
|---|---|
| `<MSB_HOME>` | Dedicated capped filesystem shared by agent and supervisor |
| `<VNC_BRIDGE_CIDR>` | Unused internal backend network |
| `<VNC_GATEWAY>` | Backend gateway and guest listener bind address |
| `<RELAY_BACKEND_IP>` | Sole relay address on the backend |
| `<FRONTEND_CIDR>` | Separate internal network for the application proxies |
| `<RELAY_IP>` | Relay frontend advertised to both proxies |
| `<WEB_IP>`, `<REALTIME_IP>` | Fixed application proxy addresses |

Before cutover, check all route tables, bridge memberships, existing listeners and policy rules for conflicts. Use two internal bridges and publish no host ports. Attach only the relay to the backend. Give the relay no Docker socket or elevated capabilities. Validate the rendered configuration with HAProxy before starting it.

Set `VNC_PROXY_HOSTS` on both proxies to the exact relay frontend. Set `REALTIME_VNC=dial`. Allow host input to the backend listener only from the relay backend address on its dedicated interface and only on the configured display ports. Deny other sources, local connections and unrelated host services on those bridges. Preserve existing forwarding and routing policies.

Check authorization, denied destinations, restore and listener teardown with a canary. On failure stop admission and listeners before removing the scoped firewall rules and bridges. Follow the [reversal checklist](README.md).
