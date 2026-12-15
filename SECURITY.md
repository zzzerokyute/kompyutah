# Security

kompyutah is a public preview. This file is how to report a vulnerability. It is not a security audit.

## Supported versions

Fixes go to the live service at https://kompyutah.com and to the latest `main` branch. Older tags and preview releases are not supported.

## Reporting

Use either private channel:

- email [security@kompyutah.com](mailto:security@kompyutah.com)
- GitHub private vulnerability reporting: open the repository's [Security tab](https://github.com/zzzerokyute/kompyutah/security) and choose "Report a vulnerability"

Please do not open a public issue, pull request, or social post for a vulnerability.

Include:

- the affected URL or component
- steps to reproduce
- the impact
- a proof of concept
- a contact address for follow-up
- whether you want credit

## Response

We aim to acknowledge a report within 72 hours, give an initial assessment within 7 days, and send updates as a fix progresses.

Please wait to publish until a fix ships or 90 days have passed, whichever comes first, unless we agree on a different time.

There is no paid bug bounty. If you ask for credit, we will name you in the release notes.

## In scope

- https://kompyutah.com and subdomains run by the project
- the MCP endpoint at https://kompyutah.com/mcp and its OAuth flow
- per-user cloud desktops, including isolation from each other and from the host
- authentication and session handling
- the code in this repository

## Out of scope

- social engineering or phishing of the team or users
- physical attacks
- denial of service, volumetric attacks, or load testing
- spam
- findings in third-party services or providers (report those to the vendor)
- missing best-practice headers without a demonstrated impact
- self-XSS
- clickjacking on pages that have no sensitive actions
- anything that needs a compromised device or account

## Testing

Use only accounts you own. Do not access, modify, or delete another person's data or desktop. If you reach one, stop and report it.

Do not run automated scans that degrade the service. Do not move from a desktop into the host or other infrastructure beyond showing that the boundary was crossed.

## Safe harbor

Good-faith research that follows this policy is authorized. We will not pursue legal action for that research, and we will treat it as authorized under anti-hacking laws to the extent we can.
