# Security Policy

## Supported versions

MRP is currently experimental and pre-1.0. Security fixes are applied to the latest revision
of the default branch; older commits and unpublished package versions are not maintained.

## Reporting a vulnerability

Report suspected vulnerabilities privately through GitHub's **Security → Report a
vulnerability** flow. Do not open a public issue for an unpatched vulnerability or include
credentials, access tokens, personal data, or exploit details in public discussions.

Include the affected component, reproduction conditions, potential impact, and any suggested
mitigation. Reports will be acknowledged when reviewed; response and remediation timelines
depend on severity and maintainer availability.

## Security boundaries

- The local relay and MCP HTTP transports bind to loopback by default. Do not expose them to
  another network without authentication and transport security.
- Keep producer, consumer, and administrator credentials separate.
- Never store secrets in app profiles, automation prompts, scene payloads, logs, or repository
  files.
- Treat producer content, links, interaction payloads, and imported configuration as
  untrusted input.

See the [local security baseline](./docs/planning/2026-11-12-road-map.md#local-security-baseline)
and setup documentation for current operational constraints.
